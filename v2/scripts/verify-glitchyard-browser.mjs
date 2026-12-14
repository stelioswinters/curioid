import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
let context;
try {
  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  const externalRequests = [];
  const origin = 'http://127.0.0.1:4321';

  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol !== 'blob:' && url.protocol !== 'data:' && url.origin !== origin) externalRequests.push(request.url());
  });

  const response = await page.goto(origin + '/curioid/apps/glitchyard/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-glitchyard-host]')?.dataset.glitchyardReady === 'true');
  assert.equal(await page.title(), 'GLITCHYARD | CURIOID');
  assert.equal((await page.getByRole('heading', { level: 1, name: 'GLITCHYARD' }).textContent())?.trim(), 'GLITCHYARD');
  assert.equal(await page.locator('[data-dt-tool]').count(), 39);
  assert.equal(await page.locator('[data-dt-tool].is-active').getAttribute('data-dt-tool'), 'json');
  assert.equal(await page.locator('[data-dt-status]').textContent(), 'Ready');

  const search = page.locator('[data-dt-search]');
  await search.fill('uuid');
  assert.equal(await page.locator('[data-dt-tool]:visible').count(), 1);
  await page.locator('[data-dt-tool="uuid"]').click();
  assert.equal((await page.locator('[data-dt-title]').textContent())?.trim(), 'UUID & ULID');
  await page.locator('[data-dt-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-dt-status]')?.textContent === 'Complete');
  const generated = (await page.locator('[data-dt-output]').textContent()).trim().split(/\r?\n/);
  assert.ok(generated.length > 0 && generated.every(value => /^[0-9a-f-]{36}$/i.test(value)));

  await search.fill('');
  await page.locator('[data-dt-tool="json"]').click();
  await page.locator('[data-dt-input]').fill('{"hello":"curioid","count":3}');
  await page.locator('[data-dt-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-dt-status]')?.textContent === 'Complete');
  const output = await page.locator('[data-dt-output]').textContent();
  assert.match(output, /"hello"/);
  assert.match(output, /"curioid"/);
  assert.match(output, /"count"/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.ok(await page.locator('.glitchyard-app').isVisible());
  assert.ok(await page.locator('[data-dt-search]').isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'GLITCHYARD must not overflow horizontally on a phone.');
  assert.deepEqual(externalRequests, [], 'GLITCHYARD must not contact external services.');
  assert.deepEqual(errors, [], 'GLITCHYARD browser errors: ' + errors.join('\n'));

  console.log('GLITCHYARD Chromium acceptance passed: 39 tools, search, UUID generation, JSON formatting, local-only requests, phone layout and reduced motion.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
