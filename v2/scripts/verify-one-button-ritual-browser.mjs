import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4334;
const baseUrl = `http://127.0.0.1:${port}/curioid/`;
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Astro dev server exited early.\n${serverOutput}`);
    try {
      const response = await fetch(baseUrl + 'apps/one-button-ritual/', { signal: AbortSignal.timeout(1000) });
      if (response.ok) { ready = true; break; }
    } catch { /* wait for dev server startup */ }
    await delay(500);
  }
  if (!ready) throw new Error(`Astro dev server did not become ready.\n${serverOutput}`);

  browser = await chromium.launch({ headless:true });
  const readOwnerRecords = async page => page.evaluate(async () => {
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
    return rows.filter(row => row.ownerAppId === 'one-button-ritual' && row.namespace === 'one-button-ritual/records');
  });

  // Import path: the old score is visible as a choice, not copied during startup.
  const context = await browser.newContext({ viewport:{ width:1280, height:900 }, serviceWorkers:'block' });
  await context.addInitScript(() => localStorage.setItem('curioid-ritual-best-chain-v4', '3'));
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const response = await page.goto(baseUrl + 'apps/one-button-ritual/', { waitUntil:'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The One-Button Ritual route did not return HTTP 200.');
  await page.waitForFunction(() =>
    document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-ritual-migration]')?.hidden === false);
  assert.equal(await page.locator('[data-ritual-best]').textContent(), '0',
    'The previous score must not be copied before owner approval.');
  assert.equal(await page.locator('[data-ritual-start]').isDisabled(), true,
    'The game must wait for an explicit import-or-fresh choice.');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '3');
  assert.equal((await readOwnerRecords(page)).length, 0,
    'Opening the migration choice must not create a profile or rollback record.');

  await page.getByRole('button', { name:'Import previous best' }).click();
  await page.waitForFunction(() =>
    document.querySelector('[data-ritual-migration]')?.hidden === true
    && (document.querySelector('[data-ritual-status]')?.textContent || '').includes('imported and verified'),
  null, { timeout:15000 });
  assert.equal(await page.locator('[data-ritual-best]').textContent(), '3',
    'The explicitly imported legacy best chain was not loaded into the live game.');
  assert.equal(await page.locator('[data-ritual-start]').isEnabled(), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '3',
    'The original legacy key must remain byte-identical after import.');
  const importedRecords = await readOwnerRecords(page);
  const importedProfile = importedRecords.find(row => row.id === 'best-chain');
  const importedSafety = importedRecords.find(row => row.id.startsWith('migration-safety-'));
  assert.equal(importedProfile?.payload?.bestChain, 3, 'The app-owned record must contain the imported best chain.');
  assert.ok(importedSafety, 'A durable owner-scoped rollback snapshot must be written before import.');
  assert.equal(importedSafety.payload.format, 'curioid-owner-migration-safety');
  assert.equal(importedSafety.payload.ownerAppId, 'one-button-ritual');
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() =>
    document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-ritual-best]')?.textContent === '3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '3',
    'Reload changed the original legacy score.');

  // Fresh path: starting over preserves the legacy value and creates no migration backup.
  const freshContext = await browser.newContext({ viewport:{ width:1280, height:900 }, serviceWorkers:'block' });
  await freshContext.addInitScript(() => localStorage.setItem('curioid-ritual-best-chain-v4', '4'));
  const freshPage = await freshContext.newPage();
  await freshPage.goto(baseUrl + 'apps/one-button-ritual/', { waitUntil:'domcontentloaded' });
  await freshPage.waitForFunction(() => document.querySelector('[data-ritual-migration]')?.hidden === false);
  await freshPage.getByRole('button', { name:'Start fresh' }).click();
  await freshPage.waitForFunction(() => document.querySelector('[data-ritual-migration]')?.hidden === true);
  assert.equal(await freshPage.locator('[data-ritual-best]').textContent(), '0');
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '4');
  const freshRecords = await readOwnerRecords(freshPage);
  assert.equal(freshRecords.find(row => row.id === 'best-chain')?.payload?.bestChain, 0);
  assert.equal(freshRecords.some(row => row.id.startsWith('migration-safety-')), false,
    'Starting fresh must not create an import/rollback snapshot.');
  await freshContext.close();

  // Stale source path: edits made after preview must be refused before any write.
  const staleContext = await browser.newContext({ viewport:{ width:1280, height:900 }, serviceWorkers:'block' });
  await staleContext.addInitScript(() => localStorage.setItem('curioid-ritual-best-chain-v4', '3'));
  const stalePage = await staleContext.newPage();
  await stalePage.goto(baseUrl + 'apps/one-button-ritual/', { waitUntil:'domcontentloaded' });
  await stalePage.waitForFunction(() => document.querySelector('[data-ritual-migration]')?.hidden === false);
  await stalePage.evaluate(() => localStorage.setItem('curioid-ritual-best-chain-v4', '5'));
  await stalePage.getByRole('button', { name:'Import previous best' }).click();
  await stalePage.waitForFunction(() =>
    (document.querySelector('[data-ritual-status]')?.textContent || '').includes('changed after review'),
  null, { timeout:10000 });
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '5');
  assert.equal((await readOwnerRecords(stalePage)).length, 0,
    'A stale legacy source must be rejected before the profile or safety snapshot is written.');
  await staleContext.close();

  // Normal gameplay path: a fresh profile still records a real timing hit and survives reload.
  const gameContext = await browser.newContext({ viewport:{ width:1280, height:900 }, serviceWorkers:'block' });
  await gameContext.addInitScript(() => localStorage.removeItem('curioid-ritual-best-chain-v4'));
  const gamePage = await gameContext.newPage();
  gamePage.on('pageerror', error => pageErrors.push(error.message));
  const gameResponse = await gamePage.goto(baseUrl + 'apps/one-button-ritual/', { waitUntil:'domcontentloaded' });
  assert.equal(gameResponse?.status(), 200);
  await gamePage.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-ritual-start]')?.disabled === false);
  await gamePage.locator('[data-ritual-start]').click();
  await gamePage.waitForFunction(() => document.querySelector('[data-ritual-hit]')?.disabled === false);
  const aligned = await gamePage.evaluate(() => new Promise(resolve => {
    const pointer = document.querySelector('[data-ritual-pointer]');
    const target = document.querySelector('[data-ritual-target]');
    const button = document.querySelector('[data-ritual-hit]');
    let frames = 0;
    const check = () => {
      const left = Number(pointer?.dataset.angle);
      const right = Number(target?.dataset.angle);
      if (Number.isFinite(left) && Number.isFinite(right)) {
        const distance = Math.abs(Math.atan2(Math.sin(left - right), Math.cos(left - right)));
        if (distance < 0.18) {
          button?.click();
          resolve(true);
          return;
        }
      }
      frames += 1;
      if (frames >= 900) { resolve(false); return; }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }));
  assert.equal(aligned, true, 'The browser did not observe a real pointer/target alignment.');
  await gamePage.waitForFunction(() => document.querySelector('[data-ritual-score]')?.textContent === '1', null, { timeout:5000 });
  await gamePage.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const record = await new Promise((resolve, reject) => {
      const get = transaction.objectStore('records').get(JSON.stringify([
        'one-button-ritual', 'one-button-ritual/records', 'best-chain'
      ]));
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record?.payload?.bestChain === 1;
  }, null, { timeout:10000 });
  assert.equal(await gamePage.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), null,
    'The 2.1 app wrote to the original legacy score key.');
  await gamePage.reload({ waitUntil:'domcontentloaded' });
  await gamePage.waitForFunction(() =>
    document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-ritual-best]')?.textContent === '1');
  assert.equal(await gamePage.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), null,
    'Reload changed or created the original legacy score.');

  await gamePage.goto(baseUrl, { waitUntil:'domcontentloaded' });
  await gamePage.locator('#homepage-settings').locator('summary').click();
  await gamePage.locator('#homepage-mode-advanced').click();
  await gamePage.locator('#catalogue-search').fill('One-Button Ritual');
  const pilotHref = await gamePage.locator('[data-experience-card] .catalogue-card-main').filter({ hasText:'One-Button Ritual' }).getAttribute('href');
  assert.equal(pilotHref, '/curioid/apps/one-button-ritual/', 'The homepage catalogue did not launch the migrated 2.1 route.');
  assert.deepEqual(pageErrors, [], 'The One-Button Ritual browser path raised uncaught errors.');

  console.log('One-Button Ritual Chromium acceptance passed: explicit import/start-fresh, durable owner-scoped rollback, original-source preservation, stale-source rejection, gameplay save/read-back, reload and homepage route.');
  await context.close();
  await gameContext.close();
} catch (error) {
  console.error(`One-Button Ritual browser verification failed.\n${serverOutput}`);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    try {
      if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGTERM');
      else server.kill('SIGTERM');
    } catch { /* process may already be stopped */ }
    const exited = await Promise.race([
      new Promise(resolve => server.once('exit', () => resolve(true))),
      delay(5000).then(() => false),
    ]);
    if (!exited && server.exitCode === null) {
      try {
        if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGKILL');
        else server.kill('SIGKILL');
      } catch { /* best-effort cleanup */ }
    }
  }
}
