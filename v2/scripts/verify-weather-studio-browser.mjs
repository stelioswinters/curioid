import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true });
const errors = [];

function watch(page, label) {
  page.on('pageerror', (error) => errors.push(label + ': ' + error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(label + ': ' + message.text()); });
}
async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((element, next) => {
    element.value = String(next);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}
async function assertFits(page) {
  const size = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
    canvas: Math.round(document.querySelector('[data-ws-canvas]')?.getBoundingClientRect().width || 0),
  }));
  assert.ok(size.canvas > 0 && size.canvas <= size.viewport, 'Canvas must fit viewport: ' + JSON.stringify(size));
  assert.ok(size.page <= size.viewport + 1, 'Weather Studio must not overflow horizontally: ' + JSON.stringify(size));
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, acceptDownloads: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  watch(page, 'desktop');
  await page.addInitScript(() => {
    window.__weatherMicrophoneRequests = 0;
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
      navigator.mediaDevices.getUserMedia = () => { window.__weatherMicrophoneRequests++; return Promise.reject(new Error('Weather Studio must not request microphone access.')); };
    }
  });
  const response = await page.goto(base + 'apps/weather-studio/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => Boolean(document.querySelector('[data-mode-tab="velvet-weather"][aria-selected="true"]')));
  assert.equal(await page.locator('[data-mode-tab]').count(), 2);
  assert.equal(await page.locator('h2').textContent(), 'Velvet Weather');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-ws-canvas]');
    return canvas instanceof HTMLCanvasElement && canvas.width > 100 && canvas.height > 100;
  });
  await assertFits(page);
  await page.locator('[data-control="velvet-climate"]').selectOption('electric');
  await setRange(page, '[data-control="velvet-wind"]', 82);
  await page.locator('[data-action="velvet-impossible"]').click();
  assert.equal(await page.locator('[data-control="velvet-climate"]').inputValue(), 'electric');
  assert.equal(await page.locator('[data-control="velvet-wind"]').inputValue(), '88');
  const velvetCode = await page.locator('[data-velvet-code]').textContent();
  await page.locator('[data-action="velvet-new"]').click();
  assert.notEqual(await page.locator('[data-velvet-code]').textContent(), velvetCode);
  const [velvetPng] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="velvet-export"]').click()]);
  assert.equal(velvetPng.suggestedFilename(), 'curioid-velvet-weather.png');

  await page.locator('[data-mode-tab="pixel-weather"]').click();
  await page.waitForFunction(() => Boolean(document.querySelector('[data-mode-tab="pixel-weather"][aria-selected="true"]')));
  assert.equal(await page.locator('h2').textContent(), 'Pixel Weather');
  assert.match((await page.locator('[data-weather-code]').textContent()) || '', /^WX-\d{6}$/);
  assert.match((await page.locator('[data-weather-brief]').textContent()) || '', /°C/);
  const initialCode = await page.locator('[data-weather-code]').textContent();
  await page.locator('[data-control="pixel-climate"]').selectOption('ember');
  await setRange(page, '[data-control="pixel-wind"]', 82);
  await setRange(page, '[data-control="pixel-cloud"]', 18);
  await setRange(page, '[data-control="pixel-odd"]', 76);
  const brief = (await page.locator('[data-weather-brief]').textContent()) || '';
  assert.match(brief, /strong gusts/);
  assert.match(brief, /clear sky/);
  assert.match(brief, /an anomalous pattern/);
  assert.match((await page.locator('[data-weather-state]').textContent()) || '', /EMBERFALL/);
  await page.locator('[data-action="pixel-new"]').click();
  assert.notEqual(await page.locator('[data-weather-code]').textContent(), initialCode);
  await page.locator('[data-action="pixel-pause"]').click();
  assert.equal(await page.locator('[data-action="pixel-pause"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-action="pixel-pause"]').click();
  assert.equal(await page.locator('[data-action="pixel-pause"]').getAttribute('aria-pressed'), 'false');
  const [pixelPng] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="pixel-export"]').click()]);
  assert.match(pixelPng.suggestedFilename(), /^curioid-pixel-weather-wx-\d{6}\.png$/);
  assert.equal(await page.evaluate(() => window.__weatherMicrophoneRequests), 0);
  await context.close();

  const directContext = await browser.newContext({ viewport: { width: 1280, height: 850 }, serviceWorkers: 'block' });
  const direct = await directContext.newPage();
  watch(direct, 'direct-mode');
  await direct.goto(base + 'apps/weather-studio/?mode=pixel-weather', { waitUntil: 'domcontentloaded' });
  await direct.waitForFunction(() => Boolean(document.querySelector('[data-mode-tab="pixel-weather"][aria-selected="true"]')));
  assert.equal(await direct.locator('h2').textContent(), 'Pixel Weather');
  await directContext.close();

  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const phone = await phoneContext.newPage();
  watch(phone, 'phone');
  await phone.goto(base + 'apps/weather-studio/', { waitUntil: 'domcontentloaded' });
  await phone.waitForFunction(() => Boolean(document.querySelector('[data-ws-canvas]')));
  await assertFits(phone);
  const tabBox = await phone.locator('[data-mode-tab="pixel-weather"]').boundingBox();
  assert.ok(tabBox && tabBox.width > 80);
  await phone.locator('[data-mode-tab="pixel-weather"]').click();
  await assertFits(phone);
  await phone.locator('[data-action="pixel-export"]').click();
  await phoneContext.close();

  const reducedContext = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const reduced = await reducedContext.newPage();
  watch(reduced, 'reduced-motion');
  await reduced.goto(base + 'apps/weather-studio/', { waitUntil: 'domcontentloaded' });
  await reduced.waitForFunction(() => Boolean(document.querySelector('[data-ws-canvas]')));
  assert.ok(await reduced.locator('[data-ws-canvas]').evaluate((canvas) => canvas.width > 100));
  await reduced.locator('[data-mode-tab="pixel-weather"]').click();
  assert.ok(await reduced.locator('[data-ws-canvas]').evaluate((canvas) => canvas.width > 100));
  await reducedContext.close();

  assert.deepEqual(errors, [], 'Weather Studio must not produce browser errors: ' + errors.join(' | '));
  console.log('Weather Studio Chromium acceptance passed: both modes, controls, PNG export, direct mode, phone layout, reduced motion and zero microphone requests.');
} finally {
  await browser.close();
}
