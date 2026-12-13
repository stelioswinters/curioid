import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
let context;
try {
  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
  const legacy = [{ n: 4, title: 'The quiet museum', pitch: 'A pocket museum remembers who visited.', format: 'Browser experience', limit: 'using one button', detail: 'The labels change after leaving.' }];
  await context.addInitScript(value => { localStorage.setItem('curioid-idea-seeds-v1', JSON.stringify(value)); }, legacy);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const response = await page.goto('http://127.0.0.1:4321/curioid/apps/idea-tumbler/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-experience-root]')?.dataset.ideaReady === 'true');
  assert.equal(await page.title(), 'Idea Tumbler | CURIOID');
  assert.equal(await page.locator('[data-idea-saved]').getAttribute('data-seed-count'), '1');
  assert.equal(await page.locator('[data-seed-load]').count(), 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-idea-seeds-v1')), JSON.stringify(legacy));
  await page.locator('[data-seed-load]').click();
  assert.equal(await page.locator('[data-idea-title]').textContent(), 'The quiet museum');
  await page.locator('[data-idea-method]').selectOption('scamper');
  await page.locator('[data-idea-anchor]').fill('a pocket-sized museum');
  await page.locator('[data-action="idea-tumble"]').click();
  assert.match((await page.locator('[data-idea-pitch]').textContent()) || '', /pocket-sized museum/i);
  assert.match((await page.locator('[data-idea-method-label]').textContent()) || '', /scamper/i);
  assert.ok(((await page.locator('[data-idea-first]').textContent()) ?? '').length > 8);
  assert.ok(((await page.locator('[data-idea-test]').textContent()) ?? '').length > 8);
  await page.locator('[data-action="idea-sound"]').click();
  assert.match((await page.locator('[data-idea-status]').textContent()) || '', /Sound echoes for/);
  await page.locator('[data-action="idea-save"]').click();
  await page.waitForFunction(() => document.querySelector('[data-idea-saved]')?.getAttribute('data-seed-count') === '2');
  const savedTitle = await page.locator('[data-idea-title]').textContent();
  await page.locator('[data-seed-load]').first().click();
  assert.equal(await page.locator('[data-idea-title]').textContent(), savedTitle);
  const [seedDownload] = await Promise.all([
    page.waitForEvent('download'), page.locator('[data-action="idea-export"]').click(),
  ]);
  assert.equal(seedDownload.suggestedFilename(), 'idea-tumbler-seed.json');
  const [collectionDownload] = await Promise.all([
    page.waitForEvent('download'), page.locator('[data-action="idea-export-all"]').click(),
  ]);
  assert.equal(collectionDownload.suggestedFilename(), 'idea-tumbler-seeds.json');
  await page.locator('[data-seed-remove]').nth(1).click();
  await page.waitForFunction(() => document.querySelector('[data-idea-saved]')?.getAttribute('data-seed-count') === '1');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-idea-seeds-v1')), JSON.stringify(legacy));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.ideaReady === 'true');
  assert.equal(await page.locator('[data-idea-saved]').getAttribute('data-seed-count'), '1');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Idea Tumbler must not overflow on phone.');
  assert.deepEqual(errors, [], 'Idea Tumbler browser errors: ' + errors.join('\n'));
  console.log('Idea Tumbler Chromium acceptance passed: read-only legacy migration, generation, save/load/remove, JSON exports, reload and mobile layout.');
} catch (error) { console.error(error); process.exitCode = 1; }
finally { await context?.close(); await browser.close(); }
