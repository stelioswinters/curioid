import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const response = await page.goto(base + 'apps/impossible-objects/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Impossible Objects route must return HTTP 200.');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && Number(document.querySelector('[data-io-canvas]')?.dataset.renderCount) > 0, null, { timeout: 15000 });

  assert.equal(await page.title(), 'Impossible Objects | CURIOID');
  assert.equal((await page.locator('h1').textContent())?.replace(/\s+/g, ' ').trim(), 'Impossible Objects');
  assert.equal(await page.locator('[data-io-shape] option').count(), 36);
  assert.equal(await page.locator('[data-io-label]').textContent(), 'PENROSE TRIANGLE');
  assert.equal(await page.locator('[data-io-range="perspective"]').inputValue(), '76');
  assert.equal(await page.locator('[data-io-seams]').isChecked(), true);

  await page.locator('[data-io-shape]').selectOption('mobius');
  assert.equal(await page.locator('[data-io-label]').textContent(), 'MÖBIUS WALKWAY');
  assert.equal(await page.locator('[data-io-canvas]').getAttribute('data-shape'), 'mobius');
  await page.locator('[data-io-range="perspective"]').evaluate(input => {
    input.value = '88'; input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-io-range="edge"]').evaluate(input => {
    input.value = '19'; input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.locator('[data-io-value="perspective"]').textContent(), '88%');
  assert.equal(await page.locator('[data-io-value="edge"]').textContent(), '19 px');
  await page.locator('[data-io-seams]').uncheck();
  assert.equal(await page.locator('[data-io-seams]').isChecked(), false);

  await page.locator('[data-io-action="extreme"]').click();
  for (const [key, expected] of [['perspective', '100'], ['edge', '30'], ['warp', '100'], ['depth', '100']]) {
    assert.equal(await page.locator('[data-io-range="' + key + '"]').inputValue(), expected);
  }
  await page.locator('[data-io-action="next"]').click();
  assert.equal(await page.locator('[data-io-canvas]').getAttribute('data-shape'), 'infiniteframe');
  assert.equal(await page.locator('[data-io-label]').textContent(), 'FRAME WITH NO INSIDE');
  await page.locator('[data-io-action="random"]').click();
  assert.ok(await page.locator('[data-io-shape]').inputValue());

  const canvas = page.locator('[data-io-canvas]');
  await canvas.focus();
  const angleBeforeKey = Number(await canvas.getAttribute('data-angle'));
  await canvas.press('ArrowRight');
  assert.notEqual(Number(await canvas.getAttribute('data-angle')), angleBeforeKey, 'Arrow keys must rotate the drawing.');
  await canvas.press('Home');
  assert.equal(Number(await canvas.getAttribute('data-angle')), 0, 'Home must reset the drawing viewpoint.');

  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 400 && box.height > 300);
  const angleBeforeDrag = Number(await canvas.getAttribute('data-angle'));
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.48);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.48, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(Number(await canvas.getAttribute('data-angle')), angleBeforeDrag, 'Pointer dragging must rotate the drawing.');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-io-action="export"]').click(),
  ]);
  assert.match(download.suggestedFilename(), /^curioid-impossible-object-[a-z]+\.png$/);
  const stream = await download.createReadStream();
  assert.ok(stream, 'PNG export must create a browser download stream.');
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  assert.ok(png.length > 10000, 'PNG export must contain a real rendered image.');
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'Exported file must have a PNG signature.');
  assert.equal(await page.locator('a.impossible-original').getAttribute('href'), '/curioid/original.html#curioid=impossible-objects');

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  const mobilePage = await mobile.newPage();
  mobilePage.on('pageerror', error => errors.push('mobile: ' + error.message));
  await mobilePage.goto(base + 'apps/impossible-objects/', { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForFunction(() => Number(document.querySelector('[data-io-canvas]')?.dataset.renderCount) > 0);
  const mobileSize = await mobilePage.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
    canvas: Math.round(document.querySelector('[data-io-canvas]')?.getBoundingClientRect().width || 0),
    canvasHeight: Math.round(document.querySelector('[data-io-canvas]')?.getBoundingClientRect().height || 0),
  }));
  assert.equal(mobileSize.page, mobileSize.viewport, 'Impossible Objects must not overflow horizontally on phone.');
  assert.ok(mobileSize.canvas <= mobileSize.viewport && mobileSize.canvasHeight >= 260);
  await mobilePage.locator('[data-io-shape]').selectOption('torsion');
  assert.equal(await mobilePage.locator('[data-io-label]').textContent(), 'TWISTED LOAD-BEARING COLUMN');
  await mobilePage.locator('[data-io-canvas]').tap({ position: { x: 90, y: 120 } });
  await mobilePage.locator('[data-io-action="view"]').tap();
  assert.notEqual(Number(await mobilePage.locator('[data-io-canvas]').getAttribute('data-angle')), 0);

  assert.deepEqual(errors, [], 'Browser acceptance must finish without page or console errors.');
  console.log('Impossible Objects browser acceptance passed: 36 structures, controls, seams, keyboard and pointer rotation, PNG download, original fallback and phone layout.');
  await mobile.close();
  await context.close();
} finally {
  await browser.close();
}