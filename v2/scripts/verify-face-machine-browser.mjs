import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4343;
const baseUrl = 'http://127.0.0.1:' + port + '/curioid/';
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

async function storageRecord(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const key = JSON.stringify(['oddity-lab', 'oddity-lab/workspace', 'workspace']);
    const record = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').get(key);
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record;
  });
}

async function startRoute(context) {
  const page = await context.newPage();
  const response = await page.goto(baseUrl + 'apps/face-machine/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Face Machine must return HTTP 200.');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-face-status]')?.getAttribute('data-initialized') === 'true');
  return page;
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Astro dev server exited early.\n' + serverOutput);
    try {
      const response = await fetch(baseUrl + 'apps/face-machine/', { signal: AbortSignal.timeout(1000) });
      if (response.ok) { ready = true; break; }
    } catch { /* wait for dev server startup */ }
    await delay(500);
  }
  if (!ready) throw new Error('Astro dev server did not become ready.\n' + serverOutput);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1365, height: 940 }, serviceWorkers: 'block', acceptDownloads: true });
  const legacySpecimens = JSON.stringify([{
    seed: 424242, mood: 'terrified', anatomy: 'porcelain', eyeStyle: 'many',
    mouthStyle: 'double', structure: 'angular', weirdness: 73, number: 4, edits: [], name: 'The recovered witness',
  }]);
  const legacySettings = JSON.stringify({
    specimen: {
      seed: 424242, mood: 'terrified', anatomy: 'porcelain', eyeStyle: 'many',
      mouthStyle: 'double', structure: 'angular', weirdness: 73, number: 4, edits: [],
    },
    mood: 'terrified', anatomy: 'porcelain', eyeStyle: 'many', mouthStyle: 'double',
    structure: 'angular', weirdness: 73, eyeBehavior: 'restless', motionPaused: true, motionVersion: 4,
  });
  await context.addInitScript(({ specimens, settings }) => {
    localStorage.setItem('curioid-face-specimens-v2', specimens);
    localStorage.setItem('curioid-face-settings-v1', settings);
  }, { specimens: legacySpecimens, settings: legacySettings });

  const page = await startRoute(context);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  assert.equal(await page.title(), 'Face Machine | CURIOID');
  assert.equal((await page.getByRole('heading', { level: 1, name: 'Face Machine', exact: true }).textContent())?.replace(/\s+/g, ' ').trim(), 'Face Machine');
  assert.equal(await page.locator('[data-face-select="mood"]').inputValue(), 'terrified');
  assert.equal(await page.locator('[data-face-select="anatomy"]').inputValue(), 'porcelain');
  assert.equal(await page.locator('[data-face-range="weirdness"]').inputValue(), '73');
  assert.equal(await page.locator('[data-face-select="eyeBehavior"]').inputValue(), 'restless');
  assert.ok((await page.locator('[data-face-name]').textContent())?.length, 'The recovered seed must produce a visible generated specimen name.');
  assert.ok(await page.locator('[data-face-svg] svg').count());
  assert.ok(await page.locator('[data-face-svg] [data-face-key="eye-0"]').count());
  assert.equal(await page.locator('[data-face-count]').textContent(), '1 / 8 SAVED');
  assert.equal(await page.locator('[data-face-status]').getAttribute('data-tone'), 'good');

  const migrated = await storageRecord(page);
  assert.equal(migrated.ownerAppId, 'oddity-lab');
  assert.equal(migrated.namespace, 'oddity-lab/workspace');
  assert.equal(migrated.schemaVersion, 1);
  assert.equal(migrated.payload.specimens[0].seed, 424242);
  assert.equal(migrated.payload.settings.specimen.seed, 424242);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-face-specimens-v2')), legacySpecimens);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-face-settings-v1')), legacySettings);

  await page.locator('[data-face-action="sculpt"]').click();
  await page.locator('[data-face-part]').selectOption('nose');
  const noseBefore = await page.locator('[data-face-svg] [data-face-key="nose"]').getAttribute('transform');
  await page.locator('[data-edit-range="x"]').evaluate(input => {
    input.value = '36';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const noseAfter = await page.locator('[data-face-svg] [data-face-key="nose"]').getAttribute('transform');
  assert.notEqual(noseAfter, noseBefore, 'Sculptor slider must change the selected nose geometry.');
  assert.match(noseAfter || '', /translate\(36 /);

  await page.locator('[data-face-action="generate"]').click();
  await page.waitForFunction(() => Number(document.querySelector('[data-face-stage]')?.dataset.seed) !== 424242);
  await page.locator('[data-face-action="save"]').click();
  await page.waitForFunction(() => document.querySelector('[data-face-count]')?.textContent === '2 / 8 SAVED');
  await page.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const key = JSON.stringify(['oddity-lab', 'oddity-lab/workspace', 'workspace']);
    const record = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').get(key);
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record?.payload?.specimens?.length === 2;
  });
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-face-specimens-v2')), legacySpecimens);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-face-settings-v1')), legacySettings);

  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-face-action="export"]').click()]);
  assert.match(download.suggestedFilename(), /^curioid-specimen-\d+\.png$/);
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  assert.ok(png.length > 10000);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-face-count]')?.textContent === '2 / 8 SAVED');
  assert.equal(await page.locator('[data-face-select="anatomy"]').inputValue(), 'porcelain');
  assert.equal(await page.locator('[data-face-select="mood"]').inputValue(), 'terrified');
  const mobileSize = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth,
    stage: Math.round(document.querySelector('[data-face-stage]')?.getBoundingClientRect().width || 0),
  }));
  assert.ok(mobileSize.page <= mobileSize.viewport);
  assert.ok(mobileSize.stage <= mobileSize.viewport);
  await page.setViewportSize({ width: 390, height: 844 });
  const phoneFit = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth,
    stage: Math.round(document.querySelector('[data-face-stage]')?.getBoundingClientRect().width || 0),
  }));
  assert.ok(phoneFit.page <= phoneFit.viewport);
  assert.ok(phoneFit.stage <= phoneFit.viewport);

  assert.deepEqual(errors, [], 'Face Machine must complete with no browser or console errors.');
  await context.close();

  const corruptContext = await browser.newContext({ viewport: { width: 900, height: 800 }, serviceWorkers: 'block', acceptDownloads: true });
  const malformedSpecimens = '{"broken":';
  await corruptContext.addInitScript(raw => {
    localStorage.setItem('curioid-face-specimens-v2', raw);
  }, malformedSpecimens);
  const corruptPage = await startRoute(corruptContext);
  await corruptPage.waitForFunction(() => document.querySelector('[data-face-recovery]')?.hidden === false);
  assert.equal(await corruptPage.evaluate(() => localStorage.getItem('curioid-face-specimens-v2')), malformedSpecimens);
  assert.equal(await storageRecord(corruptPage), null, 'Malformed legacy data must not be copied as an empty replacement record.');
  const [recovery] = await Promise.all([
    corruptPage.waitForEvent('download'),
    corruptPage.locator('[data-face-action="recovery"]').click(),
  ]);
  assert.equal(recovery.suggestedFilename(), 'curioid-face-machine-recovery.json');
  assert.equal(await corruptPage.evaluate(() => localStorage.getItem('curioid-face-specimens-v2')), malformedSpecimens);
  await corruptContext.close();

  console.log('Face Machine browser acceptance passed: legacy migration, original-byte preservation, deterministic SVG, feature sculpting, specimen drawer, IndexedDB persistence, PNG export and phone layout.');
} finally {
  if (browser) await browser.close();
  if (process.platform !== 'win32') {
    try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill('SIGTERM'); }
  } else server.kill('SIGTERM');
}
