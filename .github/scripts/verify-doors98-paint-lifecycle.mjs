#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { attachCurioidOriginRateLimitBreaker, createCurioidAuditUserAgent } from './curioid-audit-user-agent.mjs';

const require = createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON || process.cwd() + '/package.json');
const { chromium } = require('playwright');
const origin = new URL((process.argv[2] || 'http://127.0.0.1:4321/').replace(/\/?$/, '/'));
const allowedHost = origin.hostname === 'curioid.pages.dev' ||
  origin.hostname === '127.0.0.1' || origin.hostname === 'localhost';
if (!allowedHost || origin.pathname !== '/') {
  throw new Error('Doors98 Paint lifecycle audit only permits the canonical Pages root or an isolated root preview.');
}

const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage', '--mute-audio'] });
const context = await browser.newContext({
  userAgent: createCurioidAuditUserAgent(browser, 'Doors98-Paint-Lifecycle'),
  viewport: { width: 1365, height: 960 },
  deviceScaleFactor: 1,
  reducedMotion: 'reduce',
  serviceWorkers: 'block',
  acceptDownloads: true,
});
attachCurioidOriginRateLimitBreaker(context, origin.origin);
const page = await context.newPage();
page.setDefaultTimeout(10000);
const runtimeErrors = [];
const consoleErrors = [];
const sameOriginFailures = [];
page.on('pageerror', error => runtimeErrors.push(String(error?.stack || error?.message || error).slice(0, 1000)));
page.on('console', message => {
  if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 500));
});
page.on('requestfailed', request => {
  const failure = request.failure()?.errorText || '';
  if (!/net::ERR_ABORTED/i.test(failure)) {
    try {
      if (new URL(request.url()).origin === origin.origin) {
        sameOriginFailures.push({ url: request.url(), error: failure });
      }
    } catch {}
  }
});

try {
  await page.addInitScript(() => {
    window.__doors98PaintContextCalls = 0;
    window.__doors98PaintIgnoreCanvasMetric = false;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (this.hasAttribute('data-native-paint-canvas') && !window.__doors98PaintIgnoreCanvasMetric) {
        window.__doors98PaintContextCalls += 1;
      }
      return original.apply(this, args);
    };
  });

  const response = await page.goto(new URL('apps/doors98/', origin).href, { waitUntil: 'load', timeout: 45000 });
  assert.ok(response && response.status() === 200, 'Doors98 must load with HTTP 200.');
  await page.waitForFunction(() => {
    const status = document.querySelector('[data-doors98-status]');
    return !!status && /DESKTOP READY|SANDBOX OPEN/.test(status.textContent || '');
  }, null, { timeout: 20000 });

  const canvas = page.locator('[data-native-paint-canvas]');
  assert.equal(await canvas.count(), 0,
    'Paint canvas markup must stay disconnected until the native Paint program is opened.');
  assert.equal(await page.evaluate(() => window.__doors98PaintContextCalls), 0,
    'The parked Paint canvas must not create a 2D context during desktop startup.');

  const openPaint = async () => {
    await page.locator('[data-doors98-action="start"]').click();
    const launch = page.locator('[data-doors98-action="program"][data-program-id="paint"]');
    await launch.waitFor({ state: 'visible', timeout: 8000 });
    await launch.click();
    await page.locator('[data-native-program-view="paint"]').waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-native-paint-canvas]');
      return !!canvas && canvas.width === 960 && canvas.height === 540 &&
        window.__doors98PaintContextCalls > 0;
    }, null, { timeout: 8000 });
  };
  const closePaint = async () => {
    await page.locator('.d98-native-program-header [data-doors98-action="room-home"]').click();
    await page.locator('[data-native-program-view="paint"]').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-native-paint-canvas]');
      return !!canvas && canvas.width === 1 && canvas.height === 1;
    }, null, { timeout: 8000 });
  };

  await openPaint();
  assert.equal(await page.evaluate(() => window.__doors98PaintContextCalls), 1,
    'Opening Paint should create exactly one drawing context.');
  let bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 100 && bounds.height > 100, 'The opened Paint surface must have usable on-screen dimensions.');

  await page.mouse.move(bounds.x + bounds.width * 0.22, bounds.y + bounds.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.48, bounds.y + bounds.height * 0.52, { steps: 8 });
  await page.mouse.move(bounds.x + bounds.width * 0.78, bounds.y + bounds.height * 0.72, { steps: 8 });
  await page.mouse.up();

  const save = page.locator('[data-native-paint-action="save"]');
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-native-paint-action="save"]');
    return !!button && !button.disabled;
  }, null, { timeout: 8000 });
  await save.click();
  await page.waitForFunction(() => /PAINT SAVED LOCALLY/i.test(
    document.querySelector('[data-native-paint-status]')?.textContent || ''
  ), null, { timeout: 8000 });

  assert.equal(await page.locator('[data-native-paint-action="undo"]').isEnabled(), true,
    'A drawn stroke should enable Undo before closing.');
  await closePaint();
  assert.equal(await page.evaluate(() => window.__doors98PaintContextCalls), 1,
    'Closing Paint must release the drawing context without recreating it.');
  await page.locator('[data-doors98-status]').waitFor({ state: 'visible' });

  await openPaint();
  assert.equal(await page.evaluate(() => window.__doors98PaintContextCalls), 2,
    'Reopening Paint must recreate the context only after restoring the full canvas dimensions.');
  await page.waitForFunction(() => /Saved Paint document loaded/i.test(
    document.querySelector('[data-native-paint-status]')?.textContent || ''
  ), null, { timeout: 10000 });
  assert.equal(await page.locator('[data-native-paint-action="undo"]').isEnabled(), true,
    'The saved stroke history must survive close and reopen.');

  const nonBackgroundPixels = await canvas.evaluate(element => {
    window.__doors98PaintIgnoreCanvasMetric = true;
    try {
      const context = element.getContext('2d');
      const pixels = context.getImageData(0, 0, element.width, element.height).data;
      let changed = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index] < 240 || pixels[index + 1] < 238 || pixels[index + 2] < 228) changed += 1;
      }
      return changed;
    } finally {
      window.__doors98PaintIgnoreCanvasMetric = false;
    }
  });
  assert.ok(nonBackgroundPixels > 20, 'The saved drawing must be rendered back onto the full-size canvas after reopening.');

  const undo = page.locator('[data-native-paint-action="undo"]');
  await undo.click();
  assert.equal(await undo.isEnabled(), false, 'Undo must remove the single saved stroke.');
  assert.equal(await page.locator('[data-native-paint-action="redo"]').isEnabled(), true, 'Redo must become available after Undo.');
  await page.locator('[data-native-paint-action="redo"]').click();
  assert.equal(await undo.isEnabled(), true, 'Redo must restore the saved stroke.');
  await page.locator('[data-native-paint-action="save"]').click();
  await page.waitForFunction(() => /PAINT SAVED LOCALLY/i.test(
    document.querySelector('[data-native-paint-status]')?.textContent || ''
  ), null, { timeout: 8000 });

  const downloadPromise = page.waitForEvent('download', { timeout: 10000 });
  await page.locator('[data-native-paint-action="export"]').click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /\.png$/i, 'Paint export must still produce a PNG download.');

  await closePaint();
  assert.equal(await page.evaluate(() => window.__doors98PaintContextCalls), 2,
    'Closing after export must not allocate another Paint context.');
  assert.equal(await canvas.getAttribute('width'), '1');
  assert.equal(await canvas.getAttribute('height'), '1');

  assert.equal(runtimeErrors.length, 0, 'Paint lifecycle produced runtime errors: ' + JSON.stringify(runtimeErrors));
  assert.equal(consoleErrors.length, 0, 'Paint lifecycle produced console errors: ' + JSON.stringify(consoleErrors));
  assert.equal(sameOriginFailures.length, 0, 'Paint lifecycle produced same-origin request failures: ' + JSON.stringify(sameOriginFailures));

  console.log(JSON.stringify({
    status: 'passed',
    route: new URL('apps/doors98/', origin).href,
    initialCanvas: '1x1; no 2D context',
    openCanvas: '960x540; context created on demand',
    closePauseDispose: 'context reference released and canvas reduced to 1x1 after successful save',
    contextCreations: await page.evaluate(() => window.__doors98PaintContextCalls),
    nonBackgroundPixelsAfterReopen: nonBackgroundPixels,
    undoRedo: 'passed',
    pngExport: download.suggestedFilename(),
    runtimeErrors: runtimeErrors.length,
    consoleErrors: consoleErrors.length,
    sameOriginFailures: sameOriginFailures.length,
  }, null, 2));
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
}
