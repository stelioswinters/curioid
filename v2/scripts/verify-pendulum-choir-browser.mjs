import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const response = await page.goto(base + 'apps/pendulum-choir/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Pendulum Choir route must return HTTP 200.');
  const canvas = page.locator('[data-pendulum-canvas]');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && Number(document.querySelector('[data-pendulum-canvas]')?.dataset.frameCount) > 0, null, { timeout: 15000 });

  assert.equal(await page.title(), 'Pendulum Choir | CURIOID');
  assert.match((await page.locator('h1').textContent()) || '', /Pendulum\s+Choir/);
  assert.equal(await page.locator('[data-pendulum-range="count"]').inputValue(), '19');
  assert.equal(await canvas.getAttribute('data-pendulum-count'), '19');
  assert.equal(await page.locator('[data-pendulum-color]').inputValue(), 'mineral');
  assert.equal(await page.locator('[data-pendulum-action="pause"]').getAttribute('aria-pressed'), 'false');

  const changeRange = async (name, value, output, expected) => {
    await page.locator(`[data-pendulum-range="${name}"]`).evaluate((element, next) => {
      element.value = String(next);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    assert.equal(await page.locator(`[data-pendulum-value="${output}"]`).textContent(), expected);
  };
  await changeRange('count', 36, 'count', '36');
  await page.waitForFunction(() => document.querySelector('[data-pendulum-canvas]')?.dataset.pendulumCount === '36');
  await changeRange('tempo', 72, 'tempo', '72%');
  await changeRange('drift', 88, 'drift', '88%');
  await changeRange('coupling', 42, 'coupling', '42%');
  await changeRange('trail', 30, 'trail', '30%');
  await page.locator('[data-pendulum-color]').selectOption('violet');

  await page.locator('[data-pendulum-action="pause"]').click();
  assert.equal(await page.locator('[data-pendulum-action="pause"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-pendulum-field-state]').textContent(), 'FIELD HELD');
  await page.waitForTimeout(100);
  const pausedFrame = await canvas.getAttribute('data-frame-count');
  await page.waitForTimeout(180);
  assert.equal(await canvas.getAttribute('data-frame-count'), pausedFrame, 'Paused motion must stop painting frames.');

  await canvas.focus();
  await canvas.press('Space');
  await page.waitForFunction(previous => Number(document.querySelector('[data-pendulum-canvas]')?.dataset.frameCount) > Number(previous), pausedFrame);
  assert.equal(await page.locator('[data-pendulum-action="pause"]').getAttribute('aria-pressed'), 'false');

  await page.locator('[data-pendulum-action="pause"]').click();
  await page.locator('[data-pendulum-action="reset"]').click();
  assert.equal(await canvas.getAttribute('data-elapsed'), '0.000');
  assert.equal(await canvas.getAttribute('data-trace-points'), '0');
  assert.equal(await page.locator('[data-pendulum-phase]').textContent(), 'FIELD HELD');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('[data-pendulum-action="export"]').click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'curioid-pendulum-choir.png');
  const downloadPath = await download.path();
  assert.ok(downloadPath, 'PNG export must create a downloaded file.');
  const png = await readFile(downloadPath);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'Exported trace must have a PNG signature.');

  assert.equal(await page.locator('a.pendulum-original').getAttribute('href'), '/curioid/original.html#curioid=pendulum-choir');
  await context.close();

  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const phone = await phoneContext.newPage();
  phone.on('pageerror', error => errors.push(error.message));
  phone.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await phone.goto(base + 'apps/pendulum-choir/', { waitUntil: 'domcontentloaded' });
  await phone.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && Number(document.querySelector('[data-pendulum-canvas]')?.dataset.frameCount) > 0, null, { timeout: 15000 });
  const dimensions = await phone.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
    canvas: document.querySelector('[data-pendulum-canvas]')?.getBoundingClientRect().width,
  }));
  assert.ok(dimensions.page <= dimensions.viewport, `Phone layout overflows: ${JSON.stringify(dimensions)}`);
  assert.ok(Number(dimensions.canvas) > 0 && Number(dimensions.canvas) <= 390);
  assert.equal(await phone.locator('[data-pendulum-range="count"]').isVisible(), true);
  await phone.locator('[data-pendulum-action="pause"]').tap();
  assert.equal(await phone.locator('[data-pendulum-action="pause"]').getAttribute('aria-pressed'), 'true');
  await phoneContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const reduced = await reducedContext.newPage();
  reduced.on('pageerror', error => errors.push(error.message));
  reduced.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await reduced.goto(base + 'apps/pendulum-choir/', { waitUntil: 'domcontentloaded' });
  await reduced.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && Number(document.querySelector('[data-pendulum-canvas]')?.dataset.frameCount) > 0, null, { timeout: 15000 });
  assert.equal(await reduced.locator('[data-pendulum-action="pause"]').getAttribute('aria-pressed'), 'true');
  const reducedFrame = await reduced.locator('[data-pendulum-canvas]').getAttribute('data-frame-count');
  await reduced.waitForTimeout(180);
  assert.equal(await reduced.locator('[data-pendulum-canvas]').getAttribute('data-frame-count'), reducedFrame);
  await reduced.locator('[data-pendulum-action="pause"]').click();
  await reduced.waitForFunction(previous => Number(document.querySelector('[data-pendulum-canvas]')?.dataset.frameCount) > Number(previous), reducedFrame);
  await reducedContext.close();

  assert.deepEqual(errors, [], `Browser diagnostics must remain empty: ${errors.join('; ')}`);
  console.log('Pendulum Choir browser acceptance passed: desktop controls, 36 pendulums, pause/resume, keyboard shortcuts, phase reset, PNG export, phone layout, reduced-motion startup and zero browser errors.');
} finally {
  await browser.close();
}