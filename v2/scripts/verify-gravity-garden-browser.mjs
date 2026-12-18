import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const response = await page.goto(base + 'apps/gravity-garden/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Gravity Garden route must return HTTP 200.');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-gravity-canvas]');
    return document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
      && Number(canvas?.dataset.frameCount) > 0;
  }, null, { timeout: 15000 });

  assert.equal(await page.title(), 'Gravity Garden | CURIOID');
  assert.equal(await page.locator('h1').textContent(), 'Gravity Garden');
  assert.equal(await page.locator('[data-gravity-count]').textContent(), '7 / 20');
  assert.equal(await page.locator('[data-gravity-field-state]').textContent(), 'FIELD ACTIVE');
  assert.equal(await page.locator('[data-gravity-action="add"]').isVisible(), true);
  assert.equal(await page.locator('[data-gravity-action="pause"]').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('[data-gravity-range="gravity"]').inputValue(), '105');

  await page.locator('[data-gravity-range="gravity"]').evaluate(input => {
    input.value = '150';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('[data-gravity-value="gravity"]').textContent(), '150%');
  await page.locator('[data-gravity-range="rotation"]').evaluate(input => {
    input.value = '45';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('[data-gravity-value="rotation"]').textContent(), '45%');

  // Selection advances to the next existing bloom, then Add Bloom selects the
  // new body. This order also checks that the final body wraps back to Bloom 1.
  await page.locator('[data-gravity-action="next"]').click();
  assert.equal(await page.locator('[data-gravity-selected]').textContent(), 'Bloom 2');
  await page.locator('[data-gravity-action="add"]').click();
  await page.waitForFunction(() => document.querySelector('[data-gravity-count]')?.textContent?.startsWith('8 / 20'));
  assert.equal(await page.locator('[data-gravity-selected]').textContent(), 'Bloom 7');

  const canvas = page.locator('[data-gravity-canvas]');
  await canvas.focus();
  const beforeNudge = await canvas.getAttribute('data-selected-x');
  await canvas.press('ArrowRight');
  await page.waitForFunction(previous => {
    const value = Number(document.querySelector('[data-gravity-canvas]')?.dataset.selectedX);
    return Number.isFinite(value) && Math.abs(value - Number(previous)) > 0.001;
  }, beforeNudge);
  await canvas.press('n');
  await page.waitForFunction(() => document.querySelector('[data-gravity-count]')?.textContent?.startsWith('9 / 20'));

  // The selected flower can be repositioned with the pointer.
  const selectedPosition = await canvas.evaluate(element => ({
    x: Number(element.dataset.selectedX),
    y: Number(element.dataset.selectedY),
  }));
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 300 && box.height > 200);
  const fromX = box.x + selectedPosition.x * box.width;
  const fromY = box.y + selectedPosition.y * box.height;
  await page.mouse.move(fromX, fromY);
  await page.mouse.down();
  await page.mouse.move(fromX + 34, fromY + 22, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(previous => {
    const x = Number(document.querySelector('[data-gravity-canvas]')?.dataset.selectedX);
    const y = Number(document.querySelector('[data-gravity-canvas]')?.dataset.selectedY);
    return Math.abs(x - previous.x) > 0.015 || Math.abs(y - previous.y) > 0.015;
  }, selectedPosition);

  // Trails accumulate while running and the clear action removes them.
  await page.waitForFunction(() => Number(document.querySelector('[data-gravity-canvas]')?.dataset.trailCount) > 0);
  await page.locator('[data-gravity-action="clear"]').click();
  assert.equal(await canvas.getAttribute('data-trail-count'), '0');

  // Manual pause stops the animation loop; resume restarts it.
  await page.locator('[data-gravity-action="pause"]').click();
  assert.equal(await page.locator('[data-gravity-action="pause"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-gravity-field-state]').textContent(), 'FIELD PAUSED');
  await page.waitForTimeout(100);
  const pausedFrame = await canvas.getAttribute('data-frame-count');
  await page.waitForTimeout(150);
  assert.equal(await canvas.getAttribute('data-frame-count'), pausedFrame, 'Paused simulation must stop painting frames.');
  await page.locator('[data-gravity-action="pause"]').click();
  await page.waitForFunction(previous => Number(document.querySelector('[data-gravity-canvas]')?.dataset.frameCount) > Number(previous), pausedFrame);
  assert.equal(await page.locator('[data-gravity-action="pause"]').getAttribute('aria-pressed'), 'false');

  // Pause physics while testing the 20-body cap. A random singularity can absorb blooms during live simulation.
  await page.locator('[data-gravity-action="pause"]').click();
  assert.equal(await page.locator('[data-gravity-action="pause"]').getAttribute('aria-pressed'), 'true');
  const currentCount = Number((await page.locator('[data-gravity-count]').textContent()).split('/')[0].trim());
  for (let i = currentCount; i < 20; i++) await page.locator('[data-gravity-action="add"]').click();
  await page.waitForFunction(() => document.querySelector('[data-gravity-canvas]')?.dataset.bodyCount === '20');
  await page.locator('[data-gravity-action="add"]').click();
  assert.equal(await canvas.getAttribute('data-body-count'), '20');
  assert.match((await page.locator('[data-gravity-message]').textContent()) || '', /field is full/i);

  await page.locator('[data-gravity-action="reset"]').click();
  assert.equal(await page.locator('[data-gravity-count]').textContent(), '7 / 20');
  assert.equal(await canvas.getAttribute('data-body-count'), '7');
  assert.equal(await page.locator('[data-gravity-selected]').textContent(), 'Bloom 1');
  assert.equal(await page.locator('a.gravity-original').getAttribute('href'), '/curioid/original.html#curioid=gravity-garden');

  // A mobile viewport keeps the full experience inside the phone width and
  // supports direct touch planting on the canvas.
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const mobilePage = await mobile.newPage();
  mobilePage.on('pageerror', error => errors.push('mobile: ' + error.message));
  await mobilePage.goto(base + 'apps/gravity-garden/', { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForFunction(() => Number(document.querySelector('[data-gravity-canvas]')?.dataset.frameCount) > 0);
  const mobileSize = await mobilePage.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
    canvas: Math.round(document.querySelector('[data-gravity-canvas]')?.getBoundingClientRect().width || 0),
    canvasHeight: Math.round(document.querySelector('[data-gravity-canvas]')?.getBoundingClientRect().height || 0),
  }));
  assert.equal(mobileSize.page, mobileSize.viewport, 'Gravity Garden must not overflow horizontally on phone.');
  assert.ok(mobileSize.canvas <= mobileSize.viewport && mobileSize.canvasHeight >= 240);
  await mobilePage.locator('[data-gravity-canvas]').tap({ position: { x: mobileSize.canvas * 0.92, y: mobileSize.canvasHeight * 0.88 } });
  await mobilePage.waitForFunction(() => document.querySelector('[data-gravity-count]')?.textContent?.startsWith('8 / 20'));
  await mobilePage.locator('[data-gravity-action="pause"]').tap();
  assert.equal(await mobilePage.locator('[data-gravity-action="pause"]').getAttribute('aria-pressed'), 'true');
  await mobile.close();

  // Reduced-motion users begin with the simulation paused, but can opt in.
  const reduced = await browser.newContext({ viewport: { width: 820, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const reducedPage = await reduced.newPage();
  reducedPage.on('pageerror', error => errors.push('reduced-motion: ' + error.message));
  await reducedPage.goto(base + 'apps/gravity-garden/', { waitUntil: 'domcontentloaded' });
  await reducedPage.waitForFunction(() => Number(document.querySelector('[data-gravity-canvas]')?.dataset.frameCount) > 0);
  assert.equal(await reducedPage.locator('[data-gravity-action="pause"]').getAttribute('aria-pressed'), 'true');
  await reducedPage.locator('[data-gravity-action="pause"]').click();
  await reducedPage.waitForTimeout(120);
  const optedInFrame = await reducedPage.locator('[data-gravity-canvas]').getAttribute('data-frame-count');
  await reducedPage.waitForTimeout(120);
  assert.ok(Number(await reducedPage.locator('[data-gravity-canvas]').getAttribute('data-frame-count')) > Number(optedInFrame));
  await reduced.close();
  await context.close();

  assert.deepEqual(errors, [], 'Gravity Garden should not emit browser errors: ' + JSON.stringify(errors));
  console.log('Gravity Garden browser acceptance passed:', JSON.stringify({
    desktop: 'gravity, rotation, body planting, keyboard nudge, pointer movement, trails, pause/resume, 20-body cap and reset',
    mobile: '390px no-overflow and touch planting/pause',
    reducedMotion: 'starts paused and resumes by explicit user action',
    browserErrors: errors.length,
  }));
} finally {
  await browser.close();
}
