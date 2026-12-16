import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const rawBase = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && response.url().includes('/apps/chroma-loom/')) {
      errors.push('Chroma Loom asset request failed: ' + response.status() + ' ' + response.url());
    }
  });
  const response = await page.goto(base + 'apps/chroma-loom/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Chroma Loom 2.1 route failed.');
  const expectedFrameSuffix = '/apps/chroma-loom/chroma-loom.html?curioid-embed=1';
  await page.waitForFunction((suffix) => {
    const iframe = document.querySelector('#chroma-loom-frame');
    if (!(iframe instanceof HTMLIFrameElement)) return false;
    try {
      return iframe.contentWindow?.location.href.endsWith(suffix) === true &&
        iframe.contentDocument?.readyState === 'complete';
    } catch {
      return false;
    }
  }, expectedFrameSuffix);
  const frame = page.frames().find(item => item.url().endsWith(expectedFrameSuffix));
  assert.ok(frame, 'Chroma Loom did not load from its co-located same-origin route.');
  await frame.waitForFunction(() => Boolean(document.querySelector('#canvas') && document.querySelector('#uiSwatches button')));
  assert.equal(await frame.locator('#curioid-frame-warning').count(), 0, 'Chroma Loom rejected the approved CURIOID parent frame.');
  assert.equal((await frame.locator('#uiMoves').textContent())?.trim(), '13');
  assert.equal(await frame.locator('#uiSwatches .swatch').count(), 8, 'The eight-colour flood palette is incomplete.');
  await frame.locator('#uiHints').click();
  assert.ok(await frame.locator('#uiHints').evaluate(node => node.classList.contains('on')));
  const available = frame.locator('#uiSwatches .swatch:not(:disabled)');
  await available.first().click();
  await frame.waitForFunction(() => Number(document.querySelector('#uiMoves')?.textContent) === 12);
  await frame.locator('#uiUndo').click();
  await frame.waitForFunction(() => Number(document.querySelector('#uiMoves')?.textContent) === 13);
  await frame.locator('#uiPalette').selectOption('aurora');
  await frame.locator('#uiWeave').selectOption('rings');
  await frame.locator('#uiGlyphs').click();
  await frame.locator('#uiReset').click();
  await frame.waitForFunction(() => Number(document.querySelector('#uiMoves')?.textContent) === 13);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    frame.locator('#uiSave').click(),
  ]);
  assert.match(download.suggestedFilename(), /^chroma-loom-ring-\d+\.png$/);
  const path = await download.path();
  assert.ok(path, 'Chroma Loom PNG export did not create a file.');
  const png = await readFile(path);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Chroma Loom export is not a valid PNG.');
  await context.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  });
  const phone = await mobile.newPage();
  phone.on('pageerror', error => errors.push('mobile: ' + error.message));
  await phone.goto(base + 'apps/chroma-loom/', { waitUntil: 'domcontentloaded' });
  await phone.waitForFunction(() =>
    document.querySelector('#chroma-loom-frame')?.contentDocument?.readyState === 'complete'
  );
  let mobileFrame = phone.frames().find(item => item.url().endsWith('/apps/chroma-loom/chroma-loom.html?curioid-embed=1'));
  assert.ok(mobileFrame, 'Chroma Loom did not load in phone portrait.');
  await mobileFrame.waitForFunction(() => Boolean(document.querySelector('#uiSwatches button')));
  const portrait = await phone.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    frame: Math.round(document.querySelector('#chroma-loom-frame')?.getBoundingClientRect().width || 0),
  }));
  assert.equal(portrait.page, portrait.viewport, 'Chroma Loom route overflows in phone portrait.');
  assert.ok(portrait.frame <= portrait.viewport);
  await mobileFrame.locator('#uiSwatches .swatch:not(:disabled)').first().tap();
  await mobileFrame.waitForFunction(() => Number(document.querySelector('#uiMoves')?.textContent) <= 12);
  await phone.setViewportSize({ width: 844, height: 390 });
  const landscape = await phone.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  assert.equal(landscape.page, landscape.viewport, 'Chroma Loom route overflows in phone landscape.');
  assert.deepEqual(errors, [], 'Chroma Loom browser errors: ' + errors.join('\n'));
  await mobile.close();
  console.log('Chroma Loom Chromium acceptance passed: same-origin embed, 8-colour flood, undo, hints, palette, weave, glyphs, PNG export and phone portrait/landscape interaction.');
} finally {
  await browser.close();
}
