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
    && document.querySelector('[data-experience-root]')?.dataset.ideaReady === 'true'
    && document.querySelector('[data-idea-migration]')?.hidden === false);
  assert.equal(await page.title(), 'Idea Tumbler | CURIOID');
  assert.equal(await page.locator('[data-idea-saved]').getAttribute('data-seed-count'), '1');
  assert.equal(await page.locator('[data-seed-load]').count(), 1);
  assert.equal(await page.locator('[data-action="idea-tumble"]').isEnabled(), false,
    'Idea generation and collection editing must wait for an explicit import-or-fresh choice.');
  const beforeChoice = await page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const rows = await new Promise((resolve, reject) => {
      const query = transaction.objectStore('records').getAll();
      query.onsuccess = () => resolve(query.result || []);
      query.onerror = () => reject(query.error);
    });
    db.close();
    return rows.filter(row => row.ownerAppId === 'idea-tumbler' && row.namespace === 'idea-tumbler/seeds');
  });
  assert.equal(beforeChoice.length, 0, 'Showing the migration choice must not create either a profile or backup.');
  await page.getByRole('button', { name: 'Import saved seeds' }).click();
  await page.waitForFunction(() => document.querySelector('[data-idea-migration]')?.hidden === true
    && document.querySelector('[data-idea-status]')?.textContent?.includes('Previous saved seeds imported and verified'),
  null, { timeout: 15000 });
  assert.equal(await page.locator('[data-action="idea-tumble"]').isEnabled(), true);
  assert.equal(await page.locator('[data-seed-load]').count(), 1);
  const recordsAfterImport = await page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const rows = await new Promise((resolve, reject) => {
      const query = transaction.objectStore('records').getAll();
      query.onsuccess = () => resolve(query.result || []);
      query.onerror = () => reject(query.error);
    });
    db.close();
    return rows.filter(row => row.ownerAppId === 'idea-tumbler' && row.namespace === 'idea-tumbler/seeds');
  });
  assert.equal(recordsAfterImport.find(row => row.id === 'saved-seeds')?.payload.seeds.length, 1);
  const safetyRecord = recordsAfterImport.find(row => row.id.startsWith('migration-safety-'));
  assert.ok(safetyRecord, 'Import must persist an owner-scoped durable migration safety record.');
  assert.equal(safetyRecord.payload.format, 'curioid-owner-migration-safety');
  assert.equal(safetyRecord.payload.ownerAppId, 'idea-tumbler');
  assert.equal(safetyRecord.payload.destinationRecordId, 'saved-seeds');
  assert.equal(safetyRecord.payload.sourceSnapshot.key, 'curioid-idea-seeds-v1');
  assert.equal(safetyRecord.payload.sourceSnapshot.rawValue, JSON.stringify(legacy));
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
  assert.equal(collectionDownload.suggestedFilename(), 'curioid-idea-seeds.json');
  await page.locator('[data-seed-remove]').nth(1).click();
  await page.waitForFunction(() => document.querySelector('[data-idea-saved]')?.getAttribute('data-seed-count') === '1');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-idea-seeds-v1')), JSON.stringify(legacy));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.ideaReady === 'true');
  assert.equal(await page.locator('[data-idea-saved]').getAttribute('data-seed-count'), '1');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Idea Tumbler must not overflow on phone.');
  assert.deepEqual(errors, [], 'Idea Tumbler browser errors: ' + errors.join('\\n'));

  await context.close();
  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  const freshLegacy = [{ n: 9, title: 'The paper lighthouse', pitch: 'A lighthouse stores weather as tiny paper maps.', format: 'Browser experience', limit: 'with two colours', detail: 'Keep each map foldable.' }];
  await context.addInitScript(value => localStorage.setItem('curioid-idea-seeds-v1', JSON.stringify(value)), freshLegacy);
  const freshPage = await context.newPage();
  await freshPage.goto('http://127.0.0.1:4321/curioid/apps/idea-tumbler/', { waitUntil: 'domcontentloaded' });
  await freshPage.waitForFunction(() => document.querySelector('[data-idea-migration]')?.hidden === false);
  await freshPage.getByRole('button', { name: 'Start fresh' }).click();
  await freshPage.waitForFunction(() => document.querySelector('[data-idea-migration]')?.hidden === true
    && document.querySelector('[data-idea-status]')?.textContent?.includes('fresh Idea Tumbler collection'));
  assert.equal(await freshPage.locator('[data-idea-saved]').getAttribute('data-seed-count'), '0');
  assert.equal(await freshPage.locator('[data-action="idea-tumble"]').isEnabled(), true);
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-idea-seeds-v1')), JSON.stringify(freshLegacy));
  const freshRows = await freshPage.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const transaction = db.transaction('records', 'readonly');
    const rows = await new Promise((resolve, reject) => { const query = transaction.objectStore('records').getAll(); query.onsuccess = () => resolve(query.result || []); query.onerror = () => reject(query.error); });
    db.close();
    return rows.filter(row => row.ownerAppId === 'idea-tumbler' && row.namespace === 'idea-tumbler/seeds');
  });
  assert.equal(freshRows.find(row => row.id === 'saved-seeds')?.payload.seeds.length, 0);
  assert.equal(freshRows.some(row => row.id.startsWith('migration-safety-')), false,
    'Start fresh must not persist a legacy-import safety record.');
  await context.close();

  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  const stalePage = await context.newPage();
  const staleLegacy = [{ n: 2, title: 'The quiet switchboard', pitch: 'A switchboard connects forgotten rooms.', format: 'Small game', limit: 'with no instructions', detail: 'Every cable has a memory.' }];
  await stalePage.addInitScript(value => localStorage.setItem('curioid-idea-seeds-v1', JSON.stringify(value)), staleLegacy);
  await stalePage.goto('http://127.0.0.1:4321/curioid/apps/idea-tumbler/', { waitUntil: 'domcontentloaded' });
  await stalePage.waitForFunction(() => document.querySelector('[data-idea-migration]')?.hidden === false);
  const changedLegacy = [{ ...staleLegacy[0], title: 'Changed after review' }];
  await stalePage.evaluate(value => localStorage.setItem('curioid-idea-seeds-v1', JSON.stringify(value)), changedLegacy);
  await stalePage.getByRole('button', { name: 'Import saved seeds' }).click();
  await stalePage.waitForFunction(() => document.querySelector('[data-idea-status]')?.textContent?.includes('changed after review'));
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-idea-seeds-v1')), JSON.stringify(changedLegacy));
  const staleRows = await stalePage.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const transaction = db.transaction('records', 'readonly');
    const rows = await new Promise((resolve, reject) => { const query = transaction.objectStore('records').getAll(); query.onsuccess = () => resolve(query.result || []); query.onerror = () => reject(query.error); });
    db.close();
    return rows.filter(row => row.ownerAppId === 'idea-tumbler' && row.namespace === 'idea-tumbler/seeds');
  });
  assert.equal(staleRows.length, 0,
    'A legacy collection changed after preview must be refused before a safety record or destination profile is written.');
  await context.close();
  console.log('Idea Tumbler Chromium acceptance passed: explicit saved-seed import, pre-write same-owner backup, source preservation, fresh start, stale-source refusal, generation/save/load/remove/export, reload and mobile layout.');
} catch (error) { console.error(error); process.exitCode = 1; }
finally { await context?.close(); await browser.close(); }
