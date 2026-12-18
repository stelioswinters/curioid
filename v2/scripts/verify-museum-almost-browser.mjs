import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4341;
const baseUrl = 'http://127.0.0.1:' + port + '/curioid/';
const route = baseUrl + 'apps/museum-almost/';
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Astro dev server exited early.\n' + serverOutput);
    try {
      const response = await fetch(route, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch { /* Wait for the development server. */ }
    await delay(500);
  }
  throw new Error('Astro dev server did not become ready.\n' + serverOutput);
}

async function readMuseumRecords(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('records')) { database.close(); resolve([]); return; }
      const transaction = database.transaction('records', 'readonly');
      const read = transaction.objectStore('records').getAll();
      read.onsuccess = () => { const records = read.result; database.close(); resolve(records); };
      read.onerror = () => { database.close(); reject(read.error); };
    };
  }));
}

async function openMuseum(context) {
  const page = await context.newPage();
  const response = await page.goto(route, { waitUntil:'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The Museum 2.1 route must return HTTP 200.');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  return page;
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless:true });

  // Import path: the old collection must be presented as a choice, not copied during startup.
  const context = await browser.newContext({ viewport:{ width:1365, height:950 }, serviceWorkers:'block' });
  const legacyRaw = '[2,5]';
  await context.addInitScript(raw => localStorage.setItem('curioid-museum-favorites-v2', raw), legacyRaw);
  const page = await openMuseum(context);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.waitForFunction(() => document.querySelector('[data-museum-migration]')?.hidden === false);
  assert.equal(await page.locator('[data-museum-card]').count(), 54);
  assert.equal(await page.locator('[data-museum-count]').textContent(), '54 / 54 OBJECTS');
  assert.equal(await page.locator('[data-museum-saved-count]').textContent(), '0',
    'Legacy favorites must not appear in the new collection before owner approval.');
  assert.equal(await page.locator('[data-museum-favorite-toggle]').isDisabled(), true,
    'New favorites must remain disabled while the migration decision is pending.');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), legacyRaw,
    'The exact legacy source must remain unchanged before import.');
  assert.equal((await readMuseumRecords(page)).filter(record => record.ownerAppId === 'museum-almost').length, 0,
    'Opening the migration choice must not create a profile or rollback record.');

  await page.locator('[data-museum-migration-import]').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-museum-migration]')?.hidden === true
    && (document.querySelector('[data-museum-status]')?.textContent || '').includes('imported and verified'),
  null, { timeout:15000 });
  assert.equal(await page.locator('[data-museum-saved-count]').textContent(), '2');
  assert.equal(await page.locator('[data-museum-favorites] [data-museum-favorite-record]').count(), 2);
  assert.deepEqual(await page.locator('[data-museum-favorites] [data-museum-favorite-record]').evaluateAll(nodes =>
    nodes.map(node => node.textContent)), ['Motel Key Zero','The Unsent Postcard']);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), legacyRaw,
    'Explicit import must leave the exact legacy favorites string unchanged.');

  let records = await readMuseumRecords(page);
  let owned = records.filter(record => record.ownerAppId === 'museum-almost');
  assert.equal(owned.length, 2, 'The import must create one favorites record and one durable safety record.');
  const profile = owned.find(record => record.id === 'favorites');
  const safety = owned.find(record => record.id.startsWith('migration-safety-'));
  assert.equal(profile?.namespace, 'museum-almost/collection');
  assert.deepEqual(profile?.payload?.favoriteIds, ['museum-object-003','museum-object-006']);
  assert.equal(profile?.payload?.source, 'curioid-museum-favorites-v2');
  assert.ok(safety, 'A durable same-owner rollback snapshot must exist before import is accepted.');
  assert.equal(safety.payload.format, 'curioid-owner-migration-safety');
  assert.equal(safety.payload.ownerAppId, 'museum-almost');
  assert.equal(safety.payload.destinationRecordId, 'favorites');
  assert.equal(safety.payload.sourceSnapshot?.key, 'curioid-museum-favorites-v2');
  assert.equal(safety.payload.sourceSnapshot?.rawValue, legacyRaw);
  assert.equal(safety.payload.previousDestinationRecord, null);

  await page.locator('[data-museum-search]').fill('Motel Key Zero');
  assert.equal(await page.locator('[data-museum-card]').count(), 1);
  await page.locator('[data-museum-card]').click();
  assert.equal(await page.locator('[data-museum-detail-title]').textContent(), 'Motel Key Zero');
  await page.locator('[data-museum-search]').fill('');
  await page.locator('[data-museum-card][data-museum-index="0"]').click();
  await page.locator('[data-museum-favorite-toggle]').click();
  await page.waitForFunction(() => document.querySelector('[data-museum-saved-count]')?.textContent === '3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), legacyRaw,
    'Saving a new favorite must not alter the original legacy collection.');
  records = await readMuseumRecords(page);
  profile && assert.deepEqual(
    records.find(record => record.ownerAppId === 'museum-almost' && record.id === 'favorites')?.payload?.favoriteIds,
    ['museum-object-003','museum-object-006','museum-object-001'],
  );

  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  await page.waitForFunction(() => document.querySelector('[data-museum-status]')?.textContent?.includes('saved Museum collection is ready'));
  assert.equal(await page.locator('[data-museum-saved-count]').textContent(), '3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), legacyRaw);
  await page.locator('[data-museum-collection]').selectOption('Housewares');
  assert.ok((await page.locator('[data-museum-card]').count()) > 0);
  await page.locator('[data-museum-random]').click();
  assert.ok(await page.locator('[data-museum-detail-title]').textContent());
  assert.deepEqual(pageErrors, []);
  await page.setViewportSize({ width:390, height:844 });
  const fit = await page.evaluate(() => ({ viewport:document.documentElement.clientWidth, page:document.documentElement.scrollWidth }));
  assert.ok(fit.page <= fit.viewport, 'Museum must not horizontally overflow a 390px viewport: ' + JSON.stringify(fit));
  await context.close();

  // Fresh path: preserve the old source and do not create an import rollback snapshot.
  const freshContext = await browser.newContext({ viewport:{ width:900, height:800 }, serviceWorkers:'block' });
  const freshRaw = '[1,3]';
  await freshContext.addInitScript(raw => localStorage.setItem('curioid-museum-favorites-v2', raw), freshRaw);
  const freshPage = await openMuseum(freshContext);
  await freshPage.waitForFunction(() => document.querySelector('[data-museum-migration]')?.hidden === false);
  await freshPage.locator('[data-museum-migration-fresh]').click();
  await freshPage.waitForFunction(() => document.querySelector('[data-museum-migration]')?.hidden === true);
  assert.equal(await freshPage.locator('[data-museum-saved-count]').textContent(), '0');
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), freshRaw);
  const freshRecords = (await readMuseumRecords(freshPage)).filter(record => record.ownerAppId === 'museum-almost');
  assert.equal(freshRecords.find(record => record.id === 'favorites')?.payload?.source, '2.1-fresh');
  assert.deepEqual(freshRecords.find(record => record.id === 'favorites')?.payload?.favoriteIds, []);
  assert.equal(freshRecords.some(record => record.id.startsWith('migration-safety-')), false,
    'Starting fresh must not create a legacy-import rollback snapshot.');
  await freshContext.close();

  // Stale source path: edits made after preview must be rejected before writes.
  const staleContext = await browser.newContext({ viewport:{ width:900, height:800 }, serviceWorkers:'block' });
  await staleContext.addInitScript(() => localStorage.setItem('curioid-museum-favorites-v2', '[0]'));
  const stalePage = await openMuseum(staleContext);
  await stalePage.waitForFunction(() => document.querySelector('[data-museum-migration]')?.hidden === false);
  await stalePage.evaluate(() => localStorage.setItem('curioid-museum-favorites-v2', '[4]'));
  await stalePage.locator('[data-museum-migration-import]').click();
  await stalePage.waitForFunction(() =>
    (document.querySelector('[data-museum-status]')?.textContent || '').includes('changed after review'),
  null, { timeout:10000 });
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), '[4]');
  assert.equal((await readMuseumRecords(stalePage)).filter(record => record.ownerAppId === 'museum-almost').length, 0,
    'A stale legacy source must be rejected before profile or safety writes.');
  await stalePage.locator('[data-museum-migration-fresh]').click();
  await stalePage.waitForFunction(() => document.querySelector('[data-museum-migration]')?.hidden === true);
  assert.equal(await stalePage.locator('[data-museum-saved-count]').textContent(), '0');
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), '[4]');
  await staleContext.close();

  // Malformed source path: preserve the bytes and keep the collection read-only.
  const malformedContext = await browser.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' });
  const malformedRaw = '[99]';
  await malformedContext.addInitScript(raw => localStorage.setItem('curioid-museum-favorites-v2', raw), malformedRaw);
  const malformedPage = await openMuseum(malformedContext);
  await malformedPage.waitForFunction(() => (document.querySelector('[data-museum-status]')?.textContent || '').includes('malformed'));
  assert.equal(await malformedPage.locator('[data-museum-migration]').isHidden(), true);
  assert.equal(await malformedPage.locator('[data-museum-favorite-toggle]').isDisabled(), true);
  assert.equal(await malformedPage.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), malformedRaw);
  assert.equal((await readMuseumRecords(malformedPage)).filter(record => record.ownerAppId === 'museum-almost').length, 0);
  await malformedContext.close();

  console.log('Museum Chromium acceptance passed: opt-in import, start-fresh, owner-scoped rollback, exact-source preservation, stale-source rejection, malformed-source read-only mode, saved collection reload, search/filter/random selection and phone layout.');
} catch (error) {
  console.error('Museum browser verification failed.\n' + serverOutput);
  throw error;
} finally {
  await browser?.close();
  if (server.pid && server.exitCode === null) {
    try {
      if (process.platform !== 'win32') process.kill(-server.pid, 'SIGTERM');
      else server.kill('SIGTERM');
    } catch { /* process may already be stopped */ }
    const exited = await Promise.race([
      new Promise(resolve => server.once('exit', () => resolve(true))),
      delay(5000).then(() => false),
    ]);
    if (!exited && server.exitCode === null) {
      try {
        if (process.platform !== 'win32') process.kill(-server.pid, 'SIGKILL');
        else server.kill('SIGKILL');
      } catch { /* best-effort cleanup */ }
    }
  }
}
