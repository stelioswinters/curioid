import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const browser = await chromium.launch({ headless: true });
let context;
try {
  context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => requests.push(request.url()));

  const response = await page.goto(base + 'apps/vanta-deck/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-experience-root]')?.dataset.vantaDeckReady === 'true'
    && document.querySelector('#zt-app')
    && document.querySelector('[data-zt-action="wipe"]'));
  assert.equal(await page.title(), 'VANTA DECK | CURIOID 2.1');
  assert.equal(await page.locator('#zt-run-pc-btn').isVisible(), true);
  assert.equal(await page.locator('#zt-test-pad').getAttribute('role'), 'group');
  assert.equal(await page.locator('#zt-test-pad').getAttribute('tabindex'), '0');
  const originalHref = await page.getByRole('link', { name: 'Original edition' }).getAttribute('href');
  assert.ok(originalHref?.includes('applications-tools-apps.html#vanta-deck'));

  await page.locator('#zt-run-pc-btn').click();
  await page.waitForFunction(() => {
    const results = document.querySelector('#zt-pc-results');
    const score = document.querySelector('#zt-pc-score')?.textContent?.trim() || '';
    return results && !results.classList.contains('zt-hidden') && /^\d+\s*\/\s*100$/.test(score);
  }, null, { timeout: 35000 });
  const metrics = await page.locator('#zt-pc-metrics .zt-metric').count();
  const report = await page.locator('#zt-pc-recs .zt-rec').count();
  assert.ok(metrics >= 10, 'The real system scan must render capability metrics.');
  assert.ok(report >= 3, 'The real system scan must render findings and recommendations.');
  assert.match((await page.locator('#zt-pc-score').textContent()) || '', /^\s*\d+\s*\/\s*100\s*$/);
  assert.match((await page.locator('#zt-sec-score').textContent()) || '', /^\s*\d+\s*\/\s*100\s*$/);

  await page.locator('#zt-test-pad').click();
  await page.keyboard.press('A');
  assert.match((await page.locator('#zt-key-readout').textContent()) || '', /Key:.*KeyA/);

  await page.locator('[data-zt-bg="#000000"]').click();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#zt-test-pad')).backgroundColor === 'rgb(0, 0, 0)');
  assert.equal(await page.locator('#zt-test-pad').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(0, 0, 0)');
  await page.locator('[data-zt-bg="#ffffff"]').click();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#zt-test-pad')).backgroundColor === 'rgb(255, 255, 255)');
  await page.locator('[data-zt-bg=""]').click();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-zt-action="dl-pc"]').click(),
  ]);
  assert.match(download.suggestedFilename(), /system-security-report\.txt/);

  const dialogPromise = page.waitForEvent('dialog').then(async dialog => {
    assert.equal(dialog.type(), 'confirm');
    await dialog.accept();
    return dialog;
  });
  await page.locator('[data-zt-action="wipe"]').click();
  await dialogPromise;
  await page.waitForFunction(() => document.querySelector('#zt-pc-results')?.classList.contains('zt-hidden')
    && !document.querySelector('#zt-pc-intro')?.classList.contains('zt-hidden'));
  assert.match((await page.locator('#zt-key-readout').textContent()) || '', /Focus this test pad/);
  assert.equal(await page.locator('#zt-test-pad').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(16, 25, 44)');

  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.locator('#zt-run-pc-btn').isVisible(), 'VANTA DECK scan control must remain visible at ' + width + 'px.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'VANTA DECK must not overflow horizontally at ' + width + 'px.');
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-experience-root]')?.dataset.vantaDeckReady === 'true'
    && document.querySelector('#zt-app'));
  await page.locator('#zt-run-pc-btn').click();
  await page.waitForFunction(() => document.querySelector('#zt-pc-results')?.classList.contains('zt-hidden') === false,
    null, { timeout: 35000 });
  const motionMetric = await page.locator('#zt-pc-metrics .zt-metric').filter({ hasText: 'Audio & Motion' }).textContent();
  assert.match(motionMetric || '', /Reduced Motion: On/);

  const localOrigin = new URL(base).origin;
  const remoteRequests = requests.filter(url => /^https?:/i.test(url) && new URL(url).origin !== localOrigin);
  assert.deepEqual(remoteRequests, [], 'VANTA DECK must not contact external HTTP(S) services.');
  assert.deepEqual(errors, [], 'VANTA DECK browser errors: ' + errors.join('\n'));
  console.log('VANTA DECK 2.1 Chromium acceptance passed: standalone launch, real system/security scan, graphics and CPU metrics, display controls, keyboard diagnostics, report download, session reset, reduced motion, phone/tablet widths and no external requests.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
