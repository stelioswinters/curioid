import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
const port = 4349;
const routeUrl = 'http://127.0.0.1:' + port + '/curioid/apps/kineta-hyperion/';
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;
async function workspaceRecords(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const records = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').getAll();
      get.onsuccess = () => resolve(get.result || []);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return records.filter(record => record.ownerAppId === 'kineta-hyperion' && record.namespace === 'kineta-hyperion/workspace');
  });
}
async function workspaceRecord(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const key = JSON.stringify(['kineta-hyperion', 'kineta-hyperion/workspace', 'workspace']);
    const result = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').get(key);
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close(); return result;
  });
}
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Astro dev server exited early.\n' + serverOutput);
    try { const response = await fetch(routeUrl, { signal: AbortSignal.timeout(1000) }); if (response.ok) { ready = true; break; } } catch { /* wait for dev startup */ }
    await delay(500);
  }
  if (!ready) throw new Error('Astro dev server did not become ready.\n' + serverOutput);
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1365, height: 940 }, serviceWorkers: 'block' });
  const legacyChampions = JSON.stringify([{
    name: 'Recovered Hyperion', savedAt: '2026-01-01T00:00:00.000Z',
    genome: { hue: 188, nodes: [
      { ox: 0, oy: 0, mass: 1.5, r: 10, grip: .8 }, { ox: 22, oy: 4, mass: .9, r: 7, grip: .6 }, { ox: -18, oy: 12, mass: 1, r: 6, grip: .7 },
    ], springs: [{ a: 0, b: 1, rest: 24 }, { a: 0, b: 2, rest: 22 }] },
  }]);
  const legacyStride = '42.5';
  await context.addInitScript(({ champions, stride }) => {
    localStorage.setItem('kineta-hyperion-champions-v1', champions);
    localStorage.setItem('kineta-hyperion-stride-record', stride);
  }, { champions: legacyChampions, stride: legacyStride });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const response = await page.goto(routeUrl, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-kineta-migration]')?.hidden === false, { timeout: 15000 });
  assert.equal(await page.locator('.kineta-layout').getAttribute('inert'), '');
  assert.deepEqual(await workspaceRecords(page), [],
    'Showing the KINETA migration choice must not create either a profile or backup.');
  await page.getByRole('button', { name: 'Import champions and record' }).click();
  await page.waitForFunction(() => document.querySelector('[data-kineta-migration]')?.hidden === true
    && document.querySelector('[data-kstatus]')?.textContent?.includes('Legacy KINETA champions and Stride Trial record are ready.'), { timeout: 15000 });
  assert.equal(await page.locator('.kineta-layout').getAttribute('inert'), null);
  assert.equal(await page.title(), 'KINETA // HYPERION | CURIOID');
  assert.equal((await page.locator('h1').first().textContent())?.replace(/\s+/g, ' ').trim(), 'KINETA // HYPERION');
  assert.equal(await page.locator('.kineta-canvas').count(), 1);
  assert.equal(await page.locator('[data-kmode]').count(), 6);
  const migrated = await workspaceRecord(page);
  assert.equal(migrated.ownerAppId, 'kineta-hyperion');
  assert.equal(migrated.namespace, 'kineta-hyperion/workspace');
  assert.equal(migrated.schemaVersion, 1);
  assert.equal(migrated.payload.champions[0].name, 'Recovered Hyperion');
  assert.equal(migrated.payload.bestStrideRecord, 42.5);
  const migrationRecords = await workspaceRecords(page);
  const safetyRecord = migrationRecords.find(record => record.id.startsWith('migration-safety-'));
  assert.ok(safetyRecord, 'Import must persist an owner-scoped durable migration safety record.');
  assert.equal(safetyRecord.payload.format, 'curioid-owner-migration-safety');
  assert.equal(safetyRecord.payload.ownerAppId, 'kineta-hyperion');
  assert.equal(safetyRecord.payload.destinationRecordId, 'workspace');
  assert.equal(safetyRecord.payload.sourceSnapshot.championsRaw, legacyChampions);
  assert.equal(safetyRecord.payload.sourceSnapshot.strideRaw, legacyStride);
  assert.deepEqual(safetyRecord.payload.sourceSnapshot.keys, ['kineta-hyperion-champions-v1', 'kineta-hyperion-stride-record']);
  assert.equal(await page.evaluate(() => localStorage.getItem('kineta-hyperion-champions-v1')), legacyChampions);
  assert.equal(await page.evaluate(() => localStorage.getItem('kineta-hyperion-stride-record')), legacyStride);
  for (const mode of ['evolve', 'sandbox', 'stride', 'life', 'particles', 'ecosystem']) {
    await page.locator('[data-kmode="' + mode + '"]').click();
    assert.equal(await page.locator('[data-kmode="' + mode + '"]').getAttribute('aria-pressed'), 'true');
    if (mode === 'sandbox') assert.match(await page.locator('[data-kstatus]').textContent() ?? '', /SANDBOX \/ PHYSICS LIVE/);
    else assert.equal(await page.locator('[data-ksection="' + mode + '"]').isVisible(), true);
  }
  await page.locator('[data-kmode="evolve"]').click();
  await page.locator('[data-kact="kineta-save"]').click();
  await page.waitForFunction(() => document.querySelector('[data-kstatus]')?.textContent?.includes('saved locally'));
  const saved = await workspaceRecord(page);
  assert.equal(saved.payload.champions.length, 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-kmode="life"]').click();
  const bounds = await page.locator('.kineta-stage').boundingBox();
  assert.ok(bounds && bounds.width <= 390);

  const recoveryContext = await browser.newContext({ viewport: { width: 900, height: 900 }, serviceWorkers: 'block' });
  const badChampions = '{broken legacy data';
  await recoveryContext.addInitScript(raw => {
    localStorage.setItem('kineta-hyperion-champions-v1', raw);
    localStorage.setItem('kineta-hyperion-stride-record', '19');
  }, badChampions);
  const recoveryPage = await recoveryContext.newPage();
  assert.equal((await recoveryPage.goto(routeUrl, { waitUntil: 'domcontentloaded' }))?.status(), 200);
  await recoveryPage.waitForFunction(() => document.querySelector('[data-kineta-recovery]')?.hidden === false);
  assert.equal(await recoveryPage.evaluate(() => localStorage.getItem('kineta-hyperion-champions-v1')), badChampions);
  assert.equal(await recoveryPage.locator('[data-kact="kineta-save"]').isDisabled(), true);
  assert.equal(await workspaceRecord(recoveryPage), null);
  assert.deepEqual(errors, [], 'KINETA should not emit browser errors.\n' + errors.join('\n'));
  await recoveryContext.close(); await context.close();

  const freshContext = await browser.newContext({ viewport: { width: 900, height: 900 }, serviceWorkers: 'block' });
  await freshContext.addInitScript(({ champions, stride }) => {
    localStorage.setItem('kineta-hyperion-champions-v1', champions);
    localStorage.setItem('kineta-hyperion-stride-record', stride);
  }, { champions: legacyChampions, stride: legacyStride });
  const freshPage = await freshContext.newPage();
  assert.equal((await freshPage.goto(routeUrl, { waitUntil: 'domcontentloaded' }))?.status(), 200);
  await freshPage.waitForFunction(() => document.querySelector('[data-kineta-migration]')?.hidden === false);
  await freshPage.getByRole('button', { name: 'Start fresh' }).click();
  await freshPage.waitForFunction(() => document.querySelector('[data-kineta-migration]')?.hidden === true
    && document.querySelector('[data-kstatus]')?.textContent?.includes('fresh KINETA workspace'));
  const freshRecord = await workspaceRecord(freshPage);
  assert.equal(freshRecord.payload.champions.length, 0);
  assert.equal(freshRecord.payload.bestStrideRecord, 0);
  assert.ok(await freshPage.locator('.kineta-canvas').count());
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('kineta-hyperion-champions-v1')), legacyChampions);
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('kineta-hyperion-stride-record')), legacyStride);
  assert.equal((await workspaceRecords(freshPage)).some(record => record.id.startsWith('migration-safety-')), false,
    'Start fresh must not persist a legacy-import safety record.');
  await freshContext.close();

  const staleContext = await browser.newContext({ viewport: { width: 900, height: 900 }, serviceWorkers: 'block' });
  await staleContext.addInitScript(({ champions, stride }) => {
    localStorage.setItem('kineta-hyperion-champions-v1', champions);
    localStorage.setItem('kineta-hyperion-stride-record', stride);
  }, { champions: legacyChampions, stride: legacyStride });
  const stalePage = await staleContext.newPage();
  assert.equal((await stalePage.goto(routeUrl, { waitUntil: 'domcontentloaded' }))?.status(), 200);
  await stalePage.waitForFunction(() => document.querySelector('[data-kineta-migration]')?.hidden === false);
  const changedStride = '44.25';
  await stalePage.evaluate(value => localStorage.setItem('kineta-hyperion-stride-record', value), changedStride);
  await stalePage.getByRole('button', { name: 'Import champions and record' }).click();
  await stalePage.waitForFunction(() => document.querySelector('[data-kstatus]')?.textContent?.includes('changed after review'));
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('kineta-hyperion-champions-v1')), legacyChampions);
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('kineta-hyperion-stride-record')), changedStride);
  assert.deepEqual(await workspaceRecords(stalePage), [],
    'A KINETA source changed after preview must be refused before a safety record or workspace write.');
  await staleContext.close();
  console.log('KINETA Chromium acceptance: PASS');
  console.log('- Explicit backed-up champion/Stride import, source preservation, fresh start, stale-source refusal, all six modes and champion save');
  console.log('- Stride record recovery, malformed-data fail-closed behavior and phone layout');
} catch (error) {
  console.error(error); if (serverOutput) console.error(serverOutput); process.exitCode = 1;
} finally {
  await browser?.close();
  if (server.exitCode === null) { if (process.platform !== 'win32') server.kill('SIGTERM'); else server.kill(); }
}
