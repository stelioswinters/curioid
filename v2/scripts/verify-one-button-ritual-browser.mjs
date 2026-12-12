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
  const context = await browser.newContext({ viewport:{ width:1280, height:900 }, serviceWorkers:'block' });
  await context.addInitScript(() => localStorage.setItem('curioid-ritual-best-chain-v4', '0'));
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const response = await page.goto(baseUrl + 'apps/one-button-ritual/', { waitUntil:'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The 2.0 pilot route did not return HTTP 200.');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  await page.waitForFunction(() => (document.querySelector('[data-ritual-status]')?.textContent || '').includes('copied into 2.0'));
  assert.equal(await page.locator('[data-ritual-best]').textContent(), '0');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '0',
    'The original best-chain key must remain unchanged after read-only migration.');

  await page.locator('[data-ritual-start]').click();
  await page.waitForFunction(() => document.querySelector('[data-ritual-hit]')?.disabled === false);
  const aligned = await page.evaluate(() => new Promise(resolve => {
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
  await page.waitForFunction(() => document.querySelector('[data-ritual-score]')?.textContent === '1', null, { timeout:5000 });
  await page.waitForFunction(async () => {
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

  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '0',
    'The 2.0 app wrote to the original legacy score key.');
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-ritual-best]')?.textContent === '1');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-ritual-best-chain-v4')), '0',
    'Reload changed the original legacy score.');

  await page.goto(baseUrl, { waitUntil:'domcontentloaded' });
  await page.locator('#homepage-settings').locator('summary').click();
  await page.locator('#homepage-mode-advanced').click();
  await page.locator('#catalogue-search').fill('One-Button Ritual');
  const pilotHref = await page.locator('[data-experience-card] .catalogue-card-main').filter({ hasText:'One-Button Ritual' }).getAttribute('href');
  assert.equal(pilotHref, '/curioid/apps/one-button-ritual/', 'The homepage catalogue did not launch the migrated 2.0 route.');
  assert.deepEqual(pageErrors, [], 'The One-Button Ritual browser path raised uncaught errors.');

  console.log('One-Button Ritual browser acceptance passed: route launch, app host, legacy read-only import, live timing hit, IndexedDB save, reload persistence and homepage routing.');
  await context.close();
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
