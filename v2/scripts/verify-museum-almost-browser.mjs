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

try {
  await waitForServer();
  browser = await chromium.launch({ headless:true });
  const context = await browser.newContext({ viewport:{ width:1365, height:950 }, serviceWorkers:'block' });
  await context.addInitScript(() => localStorage.setItem('curioid-museum-favorites-v2', '[2,5]'));
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const museumBundleResponses = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('requestfailed', request => failedRequests.push({ url:request.url(), error:request.failure()?.errorText || '' }));
  page.on('response', response => {
    if (response.url().includes('/generated/museum-almost.js')) {
      museumBundleResponses.push({ url:response.url(), status:response.status() });
    }
  });
  const response = await page.goto(route, { waitUntil:'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The Museum 2.0 route did not return HTTP 200.');
  try {
    await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true', null, { timeout:12000 });
  } catch (error) {
    const diagnostic = await page.evaluate(() => {
      const root = document.querySelector('[data-experience-root]');
      return {
        url:location.href,
        title:document.title,
        rootFound:Boolean(root),
        appActive:root?.getAttribute('data-curioid-app-active') || null,
        appId:root?.getAttribute('data-curioid-app-id') || null,
        status:document.querySelector('[data-museum-status]')?.textContent || null,
        bundle:[...document.scripts].map(script => script.src).filter(src => src.includes('museum-almost')),
      };
    });
    throw new Error('Museum app did not activate: ' + JSON.stringify({
      diagnostic, pageErrors, consoleErrors, failedRequests, museumBundleResponses, error:String(error),
    }));
  }
  await page.waitForFunction(() => (document.querySelector('[data-museum-status]')?.textContent || '').includes('copied into CURIOID 2.0'));
  assert.equal(await page.locator('[data-museum-card]').count(), 54);
  assert.equal(await page.locator('[data-museum-count]').textContent(), '54 / 54 OBJECTS');
  assert.equal(await page.locator('[data-museum-saved-count]').textContent(), '2');
  assert.equal(await page.locator('[data-museum-favorites] [data-museum-favorite-record]').count(), 2);
  assert.equal(await page.locator('[data-museum-detail-title]').textContent(), 'The Third-Tine Spoon');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), '[2,5]');

  await page.locator('[data-museum-search]').fill('Motel Key Zero');
  assert.equal(await page.locator('[data-museum-card]').count(), 1);
  await page.locator('[data-museum-card]').click();
  assert.equal(await page.locator('[data-museum-detail-title]').textContent(), 'Motel Key Zero');
  await page.locator('[data-museum-search]').fill('');
  await page.locator('[data-museum-card][data-museum-index="0"]').click();
  await page.locator('[data-museum-favorite-toggle]').click();
  await page.waitForFunction(() => document.querySelector('[data-museum-saved-count]')?.textContent === '3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), '[2,5]');

  const records = await readMuseumRecords(page);
  const owned = records.filter(record => record.ownerAppId === 'museum-almost');
  assert.equal(owned.length, 1, 'The Museum must create one owner-scoped collection record.');
  assert.equal(owned[0].namespace, 'museum-almost/collection');
  assert.deepEqual(owned[0].payload.favoriteIds, ['museum-object-003','museum-object-006','museum-object-001']);

  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  await page.waitForFunction(() => document.querySelector('[data-museum-status]')?.textContent?.includes('2.0 favorites are ready'));
  assert.equal(await page.locator('[data-museum-saved-count]').textContent(), '3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), '[2,5]');
  await page.locator('[data-museum-collection]').selectOption('Housewares');
  assert.ok((await page.locator('[data-museum-card]').count()) > 0);
  await page.locator('[data-museum-random]').click();
  assert.ok(await page.locator('[data-museum-detail-title]').textContent());
  assert.deepEqual(pageErrors, []);
  await context.close();

  const malformedContext = await browser.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' });
  await malformedContext.addInitScript(() => localStorage.setItem('curioid-museum-favorites-v2', '[99]'));
  const malformedPage = await malformedContext.newPage();
  const malformedResponse = await malformedPage.goto(route, { waitUntil:'domcontentloaded' });
  assert.equal(malformedResponse?.status(), 200);
  await malformedPage.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  await malformedPage.waitForFunction(() => (document.querySelector('[data-museum-status]')?.textContent || '').includes('malformed'));
  assert.equal(await malformedPage.locator('[data-museum-favorite-toggle]').isDisabled(), true);
  assert.equal(await malformedPage.evaluate(() => localStorage.getItem('curioid-museum-favorites-v2')), '[99]');
  await malformedContext.close();
  console.log('Museum Story Archive browser checks passed: 54 records, search/filter/random selection, read-only migration, owner save/reload and malformed-source preservation.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server.pid && server.exitCode === null) {
    if (process.platform === 'win32') server.kill();
    else { try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill('SIGTERM'); } }
  }
}
