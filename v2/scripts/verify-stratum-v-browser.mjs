import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const rawBase = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let context;
try {
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(base + 'apps/stratum-v/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'STRATUM V CURIOID route must return HTTP 200.');
  await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const frame = page.frames().find(item => item.url().includes('/games/stratum-v.html'));
  assert.ok(frame, 'STRATUM V instrument asset did not load in GameFrame.');
  const canvas = frame.locator('#viewCanvas');
  assert.equal(await canvas.getAttribute('role'), 'application');
  assert.ok(await canvas.getAttribute('aria-label'));
  const voices = frame.locator('#voiceCluster button');
  assert.equal(await voices.count(), 5);
  for (let index = 0; index < 5; index++) {
    assert.ok((await voices.nth(index).getAttribute('aria-label'))?.length > 5);
    assert.ok(['true', 'false'].includes(await voices.nth(index).getAttribute('aria-pressed')));
  }
  await voices.nth(0).click();
  assert.equal(await voices.nth(0).getAttribute('aria-pressed'), 'true');
  await canvas.focus();
  await canvas.press('Enter');
  assert.equal(await voices.nth(0).getAttribute('aria-pressed'), 'false');
  await canvas.press('ArrowRight');
  await canvas.press('Shift+ArrowUp');
  for (const [selector, value] of [
    ['#metaSlider', '0.72'], ['#zSlider', '0.64'],
    ['#spaceSlider', '0.55'], ['#gainSlider', '0.28'],
  ]) await frame.locator(selector).evaluate((element, nextValue) => {
    element.value = nextValue;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await canvas.press('r');
  assert.ok((await frame.locator('#recBtn').textContent())?.includes('REC'));
  await page.waitForTimeout(650);
  await canvas.press('r');
  assert.equal((await frame.locator('#recBtn').textContent())?.includes('REC'), false);
  await frame.locator('#tapeMenu > summary').click();
  await frame.locator('#playLoopBtn').click();
  assert.ok((await frame.locator('#playLoopBtn').textContent())?.includes('ON'));
  await frame.locator('#playLoopBtn').click();
  await frame.locator('#fxMenu > summary').click();
  await frame.locator('#freezeBtn').click();
  assert.ok((await frame.locator('#freezeBtn').textContent())?.includes('ON'));
  await frame.locator('#tapeMenu > summary').click();
  await frame.locator('#mimicBtn').click();
  assert.ok((await frame.locator('#mimicBtn').textContent())?.includes('ON'));
  await frame.locator('#scaleBtn').click();
  assert.ok((await frame.locator('#scaleBtn').textContent())?.includes('OFF'));
  await frame.waitForFunction(() => (document.querySelector('#diagText')?.textContent || '').includes('FPS:'));
  const desktop = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
    frameWidth: Math.round(document.querySelector('iframe')?.getBoundingClientRect().width || 0),
  }));
  assert.equal(desktop.pageWidth, desktop.viewportWidth);
  assert.ok(desktop.frameWidth > 700);
  await context.close();
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const mobilePage = await context.newPage();
  mobilePage.on('pageerror', error => errors.push('mobile: ' + error.message));
  await mobilePage.goto(base + 'apps/stratum-v/', { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const mobileFrame = context.pages()[0].frames().find(item => item.url().includes('/games/stratum-v.html'));
  assert.ok(mobileFrame, 'STRATUM V mobile instrument asset did not load.');
  await mobileFrame.waitForFunction(() => (document.querySelector('#diagText')?.textContent || '').includes('RENDER: 2D-CACHE'));
  const mobile = await mobilePage.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
    frameWidth: Math.round(document.querySelector('iframe')?.getBoundingClientRect().width || 0),
  }));
  assert.equal(mobile.pageWidth, mobile.viewportWidth);
  assert.ok(mobile.frameWidth <= 390);
  assert.equal(await mobileFrame.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  assert.ok(await mobileFrame.locator('#voiceCluster button').first().isVisible());
  await mobilePage.reload({ waitUntil: 'domcontentloaded' });
  await mobilePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  assert.ok(context.pages()[0].frames().some(item => item.url().includes('/games/stratum-v.html')));
  await context.close();
  context = null;
  assert.deepEqual(errors, [], 'STRATUM V raised browser runtime errors.');
  console.log('STRATUM V 2.1 Chromium acceptance passed: standalone route, five voices, accessible mute states, keyboard gestures, Morph/Z/FX, tape record/loop, freeze, mimic, scale, responsive phone and reduced-motion rendering.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
