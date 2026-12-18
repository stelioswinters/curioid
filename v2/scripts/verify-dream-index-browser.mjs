import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4337;
const baseUrl = 'http://127.0.0.1:' + port + '/curioid/';
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

async function getNotebook(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const key = JSON.stringify(['dream-index', 'dream-index/notebook', 'notebook']);
    const record = await new Promise((resolve, reject) => {
      const get = transaction.objectStore('records').get(key);
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record;
  });
}

async function getOwnerRecords(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const rows = await new Promise((resolve, reject) => {
      const get = transaction.objectStore('records').getAll();
      get.onsuccess = () => resolve(get.result || []);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return rows.filter(row => row.ownerAppId === 'dream-index' && row.namespace === 'dream-index/notebook');
  });
}

async function startRoute(context) {
  const page = await context.newPage();
  const response = await page.goto(baseUrl + 'apps/dream-index/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Dream Index must return HTTP 200.');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  return page;
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Astro dev server exited early.\n' + serverOutput);
    try {
      const response = await fetch(baseUrl + 'apps/dream-index/', { signal: AbortSignal.timeout(1000) });
      if (response.ok) { ready = true; break; }
    } catch { /* wait for dev server startup */ }
    await delay(500);
  }
  if (!ready) throw new Error('Astro dev server did not become ready.\n' + serverOutput);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const currentRaw = JSON.stringify({ kept: [], visited: [0, 1], lastIndex: 1 });
  const previousRaw = JSON.stringify({
    kept: [['Earlier notebook', 'Original context', 'A recovered fragment.']],
    visited: [2],
    lastIndex: 2,
  });
  await context.addInitScript(({ current, previous }) => {
    localStorage.setItem('curioid-dream-index-fragments-v3', current);
    localStorage.setItem('curioid-dream-index-fragments-v2', previous);
  }, { current: currentRaw, previous: previousRaw });
  const page = await startRoute(context);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.waitForFunction(() => document.querySelector('[data-dream-migration]')?.hidden === false);

  assert.equal(await page.title(), 'Dream Index | CURIOID');
  assert.equal(await page.locator('[data-dream-title]').textContent(), 'Station 0');
  assert.equal(await page.locator('[data-dream-map] [data-dream-go]').count(), 28);
  assert.equal(await page.locator('[data-dream-kept]').textContent(), '1', 'The preview must retain the v3/v2 fallback merge.');
  assert.equal(await page.locator('[data-dream-visited]').textContent(), '3 / 28');
  assert.equal(await page.locator('[data-dream-layout]').evaluate(node => node.inert), true,
    'The notebook must remain read-only until the owner makes an explicit choice.');
  assert.equal(await getNotebook(page), null, 'Opening the migration choice must not write a notebook.');
  assert.equal((await getOwnerRecords(page)).length, 0, 'Opening the migration choice must not create rollback or profile rows.');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v3')), currentRaw);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v2')), previousRaw);

  await page.locator('[data-dream-migration-import]').click();
  await page.waitForFunction(() => document.querySelector('[data-dream-migration]')?.hidden === true
    && (document.querySelector('[data-dream-state]')?.textContent || '').includes('imported and verified'),
  null, { timeout:15000 });
  const importedRows = await getOwnerRecords(page);
  assert.equal(importedRows.length, 2, 'Import should create exactly one notebook and one same-owner safety record.');
  const importedProfile = importedRows.find(row => row.id === 'notebook');
  const importedSafety = importedRows.find(row => row.id.startsWith('migration-safety-'));
  assert.ok(importedSafety, 'A durable owner-scoped rollback snapshot must be stored before import.');
  assert.equal(importedSafety.payload.format, 'curioid-owner-migration-safety');
  assert.equal(importedSafety.payload.ownerAppId, 'dream-index');
  assert.equal(importedSafety.payload.destinationRecordId, 'notebook');
  assert.deepEqual(importedSafety.payload.sourceSnapshot?.keys,
    ['curioid-dream-index-fragments-v3','curioid-dream-index-fragments-v2']);
  assert.equal(importedSafety.payload.sourceSnapshot?.currentRaw, currentRaw);
  assert.equal(importedSafety.payload.sourceSnapshot?.previousRaw, previousRaw);
  assert.equal(importedSafety.payload.previousDestinationRecord, null);
  assert.equal(importedProfile?.payload?.notebook?.kept?.length, 1);
  assert.equal(importedProfile?.payload?.source, 'legacy-read-only-migration-v3');

  await page.locator('[data-hot="0"]').click();
  assert.match(await page.locator('[data-dream-fragment]').textContent(), /departure board lists one train/);
  await page.locator('[data-action="dream-keep"]').click();
  await page.waitForFunction(() => document.querySelector('[data-dream-kept]')?.textContent === '2', null, { timeout: 10000 });
  await page.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const record = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').get(JSON.stringify(['dream-index', 'dream-index/notebook', 'notebook']));
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record?.ownerAppId === 'dream-index'
      && record?.namespace === 'dream-index/notebook'
      && record?.payload?.notebook?.kept?.length === 2;
  }, null, { timeout: 10000 });

  const saved = await getNotebook(page);
  assert.equal(saved.ownerAppId, 'dream-index');
  assert.equal(saved.namespace, 'dream-index/notebook');
  assert.equal(saved.payload.notebook.kept.length, 2);
  assert.equal(saved.payload.source, 'legacy-read-only-migration-v3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v3')), currentRaw,
    'The v3 legacy key must remain byte-for-byte unchanged after migration and new saves.');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v2')), previousRaw,
    'The v2 fallback key must remain byte-for-byte unchanged after migration and new saves.');

  await page.locator('[data-dream-go="27"]').click();
  await page.waitForFunction(() => document.querySelector('[data-dream-title]')?.textContent === 'Waiting Room for Weather');
  assert.equal(await page.locator('[data-dream-visited]').textContent(), '4 / 28');
  await page.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const record = await new Promise((resolve, reject) => {
      const get = transaction.objectStore('records').get(JSON.stringify(['dream-index', 'dream-index/notebook', 'notebook']));
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record?.ownerAppId === 'dream-index'
      && record?.payload?.notebook?.lastIndex === 27
      && record?.payload?.notebook?.visited?.includes(27);
  }, null, { timeout: 10000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-dream-title]')?.textContent === 'Waiting Room for Weather');
  await page.waitForFunction(() => document.querySelector('[data-dream-kept]')?.textContent === '2');
  await page.setViewportSize({ width: 390, height: 844 });
  const phoneFit = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
    mapColumns: getComputedStyle(document.querySelector('[data-dream-map]')).gridTemplateColumns.split(' ').length,
  }));
  assert.ok(phoneFit.page <= phoneFit.viewport, 'Dream Index must not overflow a 390px phone viewport: ' + JSON.stringify(phoneFit));
  assert.equal(phoneFit.mapColumns, 7, 'The 28-place atlas remains a compact seven-column map on phones.');

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.setViewportSize({ width: 1280, height: 900 });
  const settings = page.locator('#homepage-settings');
  if (!(await settings.evaluate(element => element.open))) {
    await settings.locator('summary').click();
  }
  await page.locator('#homepage-mode-advanced').click();
  assert.equal(await settings.evaluate(element => element.open), false,
    'Selecting Expert mode through Settings should close the menu.');
  await page.locator('#catalogue-search').fill('Dream Index');
  const launch = await page.locator('[data-experience-card] .catalogue-card-main')
    .filter({ hasText: 'Dream Index' }).getAttribute('href');
  assert.equal(launch, '/curioid/apps/dream-index/', 'The homepage catalogue must launch the 2.0 route.');
  assert.deepEqual(pageErrors, [], 'Dream Index raised an uncaught browser exception.');
  await context.close();

  const v2Context = await browser.newContext({ viewport: { width: 900, height: 800 }, serviceWorkers: 'block' });
  const v2Raw = JSON.stringify({
    kept: [['Only the old notebook', 'Legacy context', 'Recovered from v2 only.']],
    visited: [4],
    lastIndex: 4,
  });
  await v2Context.addInitScript(raw => {
    localStorage.setItem('curioid-dream-index-fragments-v2', raw);
  }, v2Raw);
  const v2Page = await startRoute(v2Context);
  await v2Page.waitForFunction(() => document.querySelector('[data-dream-migration]')?.hidden === false);
  assert.equal(await getNotebook(v2Page), null, 'The v2-only notebook must not be copied before explicit approval.');
  await v2Page.locator('[data-dream-migration-import]').click();
  await v2Page.waitForFunction(() => document.querySelector('[data-dream-migration]')?.hidden === true
    && (document.querySelector('[data-dream-state]')?.textContent || '').includes('imported and verified'));
  assert.equal(await v2Page.locator('[data-dream-title]').textContent(), 'Museum of Unfinished Sounds');
  assert.equal(await v2Page.locator('[data-dream-kept]').textContent(), '1');
  assert.equal((await getNotebook(v2Page)).payload.source, 'legacy-read-only-migration-v2');
  assert.equal(await v2Page.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v3')), null,
    'A v2-only owner must not receive a newly written legacy v3 key.');
  assert.equal(await v2Page.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v2')), v2Raw);
  await v2Context.close();

  // Fresh path: preserve both source keys and do not create an import rollback snapshot.
  const freshContext = await browser.newContext({ viewport:{ width:900, height:800 }, serviceWorkers:'block' });
  const freshCurrent = JSON.stringify({ kept:[], visited:[2], lastIndex:2 });
  const freshPrevious = JSON.stringify({ kept:[['Old fragment','Old context','Old note']], visited:[3], lastIndex:3 });
  await freshContext.addInitScript(({current,previous}) => {
    localStorage.setItem('curioid-dream-index-fragments-v3', current);
    localStorage.setItem('curioid-dream-index-fragments-v2', previous);
  }, {current:freshCurrent,previous:freshPrevious});
  const freshPage = await startRoute(freshContext);
  await freshPage.waitForFunction(() => document.querySelector('[data-dream-migration]')?.hidden === false);
  await freshPage.locator('[data-dream-migration-fresh]').click();
  await freshPage.waitForFunction(() => document.querySelector('[data-dream-migration]')?.hidden === true);
  await freshPage.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const row = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').get(JSON.stringify(['dream-index','dream-index/notebook','notebook']));
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return row?.payload?.source === 'native-2.1-fresh';
  });
  assert.equal((await getNotebook(freshPage)).payload.notebook.kept.length, 0);
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v3')), freshCurrent);
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v2')), freshPrevious);
  assert.equal((await getOwnerRecords(freshPage)).some(row => row.id.startsWith('migration-safety-')), false,
    'Starting fresh must not create an import rollback record.');
  await freshContext.close();

  // Stale source path: any change after preview must be refused before writes.
  const staleContext = await browser.newContext({ viewport:{ width:900, height:800 }, serviceWorkers:'block' });
  await staleContext.addInitScript(() => localStorage.setItem('curioid-dream-index-fragments-v3',
    JSON.stringify({kept:[['Before','Before','Before']],visited:[0],lastIndex:0})));
  const stalePage = await startRoute(staleContext);
  await stalePage.waitForFunction(() => document.querySelector('[data-dream-migration]')?.hidden === false);
  const staleChanged = JSON.stringify({kept:[['After','After','After']],visited:[1],lastIndex:1});
  await stalePage.evaluate(value => localStorage.setItem('curioid-dream-index-fragments-v3', value), staleChanged);
  await stalePage.locator('[data-dream-migration-import]').click();
  await stalePage.waitForFunction(() =>
    (document.querySelector('[data-dream-state]')?.textContent || '').includes('changed after review'),
  null, {timeout:10000});
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v3')), staleChanged);
  assert.equal((await getOwnerRecords(stalePage)).length, 0,
    'A stale legacy source must be rejected before the notebook or safety record is written.');
  await staleContext.close();

  const recoveryContext = await browser.newContext({ viewport: { width: 900, height: 800 }, serviceWorkers: 'block', acceptDownloads: true });
  const brokenRaw = '{"kept":';
  const fallbackRaw = JSON.stringify({ kept: [['Fallback', 'Context', 'Must not replace corrupt active data.']], visited: [3], lastIndex: 3 });
  await recoveryContext.addInitScript(({ broken, previous }) => {
    localStorage.setItem('curioid-dream-index-fragments-v3', broken);
    localStorage.setItem('curioid-dream-index-fragments-v2', previous);
  }, { broken: brokenRaw, previous: fallbackRaw });
  const recoveryPage = await startRoute(recoveryContext);
  await recoveryPage.waitForFunction(() => (document.querySelector('[data-dream-state]')?.textContent || '').includes('needs recovery'));
  assert.equal(await recoveryPage.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v3')), brokenRaw);
  const rawExport = recoveryPage.waitForEvent('download');
  await recoveryPage.locator('[data-action="dream-export"]').click();
  const download = await rawExport;
  assert.match(download.suggestedFilename(), /^dream-index-raw-recovery-/);
  const recoveryRecord = await getNotebook(recoveryPage);
  assert.equal(recoveryRecord, null, 'A malformed active legacy record must not be overwritten by a blank 2.0 record.');
  await recoveryContext.close();

  const fallbackRecoveryContext = await browser.newContext({ viewport: { width: 900, height: 800 }, serviceWorkers: 'block', acceptDownloads: true });
  const emptyCurrentRaw = JSON.stringify({ kept: [], visited: [0], lastIndex: 0 });
  const malformedPreviousRaw = '{"kept":';
  await fallbackRecoveryContext.addInitScript(({ current, previous }) => {
    localStorage.setItem('curioid-dream-index-fragments-v3', current);
    localStorage.setItem('curioid-dream-index-fragments-v2', previous);
  }, { current: emptyCurrentRaw, previous: malformedPreviousRaw });
  const fallbackRecoveryPage = await startRoute(fallbackRecoveryContext);
  await fallbackRecoveryPage.waitForFunction(() => (document.querySelector('[data-dream-state]')?.textContent || '').includes('previous notebook needs recovery'));
  assert.equal(await fallbackRecoveryPage.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v3')), emptyCurrentRaw,
    'The valid but empty current notebook must remain unchanged.');
  assert.equal(await fallbackRecoveryPage.evaluate(() => localStorage.getItem('curioid-dream-index-fragments-v2')), malformedPreviousRaw,
    'The malformed previous notebook must remain unchanged.');
  assert.equal(await getNotebook(fallbackRecoveryPage), null,
    'A malformed previous notebook must not be replaced by a new empty 2.0 record.');
  const fallbackRawExport = fallbackRecoveryPage.waitForEvent('download');
  await fallbackRecoveryPage.locator('[data-action="dream-export"]').click();
  const fallbackDownload = await fallbackRawExport;
  assert.match(fallbackDownload.suggestedFilename(), /^dream-index-raw-recovery-/);
  await fallbackRecoveryContext.close();

  console.log('Dream Index Chromium acceptance passed: 28 locations, v3/v2 read-only migration, IndexedDB CAS save, reload persistence, phone layout, homepage launch and raw corrupt-record recovery.');
} catch (error) {
  console.error('Dream Index browser verification failed.\n' + serverOutput);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    try {
      if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGTERM');
      else server.kill('SIGTERM');
    } catch { /* process may already be stopped */ }
  }
}
