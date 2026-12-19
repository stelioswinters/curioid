import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let context;
try {
  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(base + 'apps/stillwater/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Stillwater route failed.');
  await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const frame = page.frames().find(item => item.url().endsWith('/games/stillwater.html'));
  assert.ok(frame, 'Stillwater did not load inside GameFrame.');
  assert.equal((await page.locator('.game-frame-meta h1').textContent())?.trim(), 'Stillwater');
  assert.equal(await frame.title(), 'Stillwater | CURIOID');
  await frame.locator('#startBtn').click();
  await frame.locator('#startModal').waitFor({ state: 'hidden' });
  const snapshot = await frame.evaluate(() => window.StillwaterDiagnostics.getSnapshot());
  assert.equal(snapshot.started, true);
  assert.equal(snapshot.paused, false, 'Starting Stillwater should leave the run active.');
  assert.ok(snapshot.timeLeft <= 85 && snapshot.timeLeft > 75, 'The opening run should start with the balanced 85-second clock.');
  await frame.locator('.wave-btn[data-wave="2"]').click();
  assert.equal(await frame.locator('.wave-btn[data-wave="2"]').getAttribute('aria-pressed'), 'true');
  await frame.evaluate(() => {
    document.body.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: 600,
      clientY: 420,
    }));
    document.body.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: 0,
      clientX: 600,
      clientY: 420,
    }));
  });
  await frame.waitForFunction(() => window.StillwaterDiagnostics.getSnapshot().pulsesSent > 0, null, { timeout: 8000 });
  await frame.locator('#pauseBtn').click();
  await frame.locator('#pauseModal').waitFor({ state: 'visible' });
  assert.equal(await frame.evaluate(() => window.StillwaterDiagnostics.getSnapshot().paused), true);
  await frame.locator('#resumeBtn').click();
  await frame.locator('#pauseModal').waitFor({ state: 'hidden' });
  assert.equal(await frame.evaluate(() => window.StillwaterDiagnostics.getSnapshot().paused), false);
  await frame.locator('#optionsMenu > summary').click();
  assert.ok(await frame.locator('#newBtn').isVisible(), 'Restart should remain available in Options.');
  assert.equal(await frame.locator('.advanced-diagnostics').evaluate(element => element.open), false,
    'Performance diagnostics should not clutter the default control surface.');
  await frame.locator('#newBtn').click();
  assert.equal(await frame.evaluate(() => window.StillwaterDiagnostics.getSnapshot().archive), 1);
  await context.close();

  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const mobile = await context.newPage();
  mobile.on('pageerror', error => errors.push('mobile: ' + error.message));
  await mobile.goto(base + 'apps/stillwater/', { waitUntil: 'domcontentloaded' });
  await mobile.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const mobileFrame = mobile.frames().find(item => item.url().endsWith('/games/stillwater.html'));
  assert.ok(mobileFrame, 'Stillwater did not load in the phone viewport.');
  const dimensions = await mobile.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
    frameWidth: Math.round(document.querySelector('iframe')?.getBoundingClientRect().width || 0),
  }));
  assert.equal(dimensions.pageWidth, dimensions.viewportWidth, 'Stillwater host page should not scroll horizontally on phone.');
  assert.ok(dimensions.frameWidth <= 390);
  assert.equal(await mobileFrame.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  await mobileFrame.locator('#startBtn').tap();
  await mobileFrame.locator('#startModal').waitFor({ state: 'hidden' });
  await mobileFrame.locator('body').tap({ position: { x: 180, y: 420 } });
  await mobileFrame.waitForFunction(() => window.StillwaterDiagnostics.getSnapshot().pulsesSent > 0, null, { timeout: 8000 });
  await mobileFrame.locator('#pauseBtn').tap();
  await mobileFrame.locator('#pauseModal').waitFor({ state: 'visible' });
  await context.close();
  context = null;
  assert.deepEqual(errors, [], 'Stillwater should not produce browser runtime errors.');
  console.log('Stillwater Chromium acceptance passed: desktop controls, pulse emission, pause/resume, options, phone layout, touch input and reduced-motion behavior.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
