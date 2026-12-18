import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const LEGACY_KEY = 'curioid-moth-census-best';
const BASE_URL = 'http://127.0.0.1:4321/curioid/apps/moth-census/';

const browser = await chromium.launch({ headless: true });
const contexts = [];
const allErrors = [];
async function openMoth(legacyValue) {
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  contexts.push(context);
  await context.addInitScript(value => {
    Math.random = () => 0.5;
    localStorage.setItem('curioid-moth-census-best', value);
  }, legacyValue);
  const page = await context.newPage();
  page.on('pageerror', error => allErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') allErrors.push(message.text()); });
  const response = await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-experience-root]')?.dataset.mothReady === 'true');
  assert.equal(await page.title(), 'Moth Census | CURIOID');
  assert.equal((await page.getByRole('heading', { level: 1, name: 'Moth Census' }).textContent())?.trim(), 'Moth Census');
  return page;
}
async function readMothRecords(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const rows = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').getAll();
      get.onsuccess = () => resolve(get.result || []);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return rows.filter(row => row.ownerAppId === 'moth-census' && row.namespace === 'moth-census/records');
  });
}
async function playEightMoths(page) {
  await page.locator('[data-moth-population]').evaluate(input => {
    input.value = '8';
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.equal(await page.locator('[data-moth-target-count]').textContent(), '8');
  await page.locator('[data-moth-start]').click();
  const canvas = page.locator('[data-moth-census-canvas]');
  const bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 300 && bounds.height > 200);
  for (let count = 0; count < 8; count += 1) {
    await canvas.click({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
  }
  await page.waitForFunction(() => document.querySelector('[data-moth-status]')?.textContent?.includes('ALL MOTHS COUNTED'));
  await page.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('records', 'readonly');
    const key = JSON.stringify(['moth-census', 'moth-census/records', 'best-score']);
    const record = await new Promise((resolve, reject) => {
      const get = tx.objectStore('records').get(key);
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record?.payload?.bestScore === 8;
  }, { timeout: 5000 });
}
try {
  // The legacy score is previewed, not copied. No destination or backup is written before approval.
  const importPage = await openMoth('3');
  const migration = importPage.locator('[data-moth-migration]');
  await importPage.waitForFunction(() => document.querySelector('[data-moth-migration]')?.hidden === false);
  assert.equal(await importPage.locator('[data-moth-best]').textContent(), 'BEST / 3');
  assert.equal(await importPage.locator('[data-moth-start]').isDisabled(), true);
  assert.match(await importPage.locator('[data-moth-migration-message]').textContent(), /previous best of 3/i);
  assert.equal(await importPage.evaluate(() => localStorage.getItem('curioid-moth-census-best')), '3');
  let rows = await readMothRecords(importPage);
  assert.equal(rows.some(row => row.id === 'best-score'), false, 'Preview must not create the destination profile.');
  assert.equal(rows.some(row => row.id.startsWith('migration-safety-')), false, 'Preview must not write rollback data.');

  await importPage.locator('[data-moth-migration-import]').click();
  await importPage.waitForFunction(() => {
    const panel = document.querySelector('[data-moth-migration]');
    const status = document.querySelector('[data-moth-status]')?.textContent || '';
    return panel?.hidden === true || status.includes('Import did not complete')
      || status.includes('changed after review');
  }, { timeout: 10000 });
  const importState = await importPage.evaluate(() => ({
    panelHidden: document.querySelector('[data-moth-migration]')?.hidden,
    status: document.querySelector('[data-moth-status]')?.textContent || '',
    buttons: [...document.querySelectorAll('[data-moth-migration] button')].map(button => ({
      text: button.textContent?.trim() || '', disabled: button.disabled,
    })),
  }));
  assert.equal(importState.panelHidden, true,
    'Owner-approved import did not finish: ' + JSON.stringify(importState) + '; browser errors: ' + allErrors.join(' | '));
  assert.equal(await importPage.locator('[data-moth-start]').isDisabled(), false);
  assert.equal(await importPage.locator('[data-moth-best]').textContent(), 'BEST / 3');
  assert.match(await importPage.locator('[data-moth-status]').textContent(), /imported and verified/i);
  rows = await readMothRecords(importPage);
  const imported = rows.find(row => row.id === 'best-score');
  const safety = rows.find(row => row.id.startsWith('migration-safety-'));
  assert.ok(imported, 'The owner-approved import must create the app-owned score record.');
  assert.ok(safety, 'An owner-scoped durable rollback snapshot must exist before import.');
  assert.equal(imported.ownerAppId, 'moth-census');
  assert.equal(imported.namespace, 'moth-census/records');
  assert.equal(imported.payload.bestScore, 3);
  assert.equal(imported.payload.migrationSource, LEGACY_KEY);
  assert.equal(safety.payload.format, 'curioid-owner-migration-safety');
  assert.equal(safety.payload.ownerAppId, 'moth-census');
  assert.deepEqual(safety.payload.sourceSnapshot, { key: LEGACY_KEY, rawValue: '3' });
  assert.equal(await importPage.evaluate(() => localStorage.getItem('curioid-moth-census-best')), '3');

  await playEightMoths(importPage);
  rows = await readMothRecords(importPage);
  const saved = rows.find(row => row.id === 'best-score');
  assert.equal(saved.ownerAppId, 'moth-census');
  assert.equal(saved.payload.bestScore, 8);
  assert.equal(await importPage.evaluate(() => localStorage.getItem('curioid-moth-census-best')), '3');
  await importPage.reload({ waitUntil: 'domcontentloaded' });
  await importPage.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.mothReady === 'true');
  assert.equal(await importPage.locator('[data-moth-best]').textContent(), 'BEST / 8');
  await importPage.locator('[data-moth-night]').selectOption('wind');
  await importPage.locator('[data-moth-movement]').evaluate(input => {
    input.value = '75';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await importPage.locator('[data-moth-movement-value]').textContent(), '75%');
  await importPage.setViewportSize({ width: 390, height: 844 });
  await importPage.emulateMedia({ reducedMotion: 'reduce' });
  const canvas = importPage.locator('[data-moth-census-canvas]');
  assert.ok(await canvas.isVisible());
  assert.ok((await canvas.boundingBox())?.width <= 390);
  assert.ok(await importPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await importPage.locator('[data-moth-hint]').click();
  assert.equal(await importPage.locator('[data-moth-hint]').getAttribute('aria-pressed'), 'true');
  await importPage.locator('[data-moth-start]').click();
  await canvas.focus();
  await importPage.keyboard.press('ArrowRight');
  await importPage.keyboard.press('Enter');

  // Start Fresh creates only a zeroed 2.1 record and leaves the old score untouched.
  const freshPage = await openMoth('3');
  await freshPage.waitForFunction(() => document.querySelector('[data-moth-migration]')?.hidden === false);
  await freshPage.locator('[data-moth-migration-fresh]').click();
  await freshPage.waitForFunction(() => document.querySelector('[data-moth-migration]')?.hidden === true);
  assert.equal(await freshPage.locator('[data-moth-best]').textContent(), 'BEST / 0');
  assert.match(await freshPage.locator('[data-moth-status]').textContent(), /fresh.*profile.*ready/i);
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-moth-census-best')), '3');
  rows = await readMothRecords(freshPage);
  assert.equal(rows.find(row => row.id === 'best-score')?.payload?.bestScore, 0);
  assert.equal(rows.some(row => row.id.startsWith('migration-safety-')), false,
    'Start Fresh must not create an import rollback snapshot or import the legacy score.');

  // A changed source invalidates the reviewed preview and cannot be imported.
  const stalePage = await openMoth('3');
  await stalePage.waitForFunction(() => document.querySelector('[data-moth-migration]')?.hidden === false);
  await stalePage.evaluate(() => localStorage.setItem('curioid-moth-census-best', '4'));
  await stalePage.locator('[data-moth-migration-import]').click();
  await stalePage.waitForFunction(() => document.querySelector('[data-moth-status]')?.textContent?.includes('changed after review'));
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-moth-census-best')), '4');
  rows = await readMothRecords(stalePage);
  assert.equal(rows.some(row => row.id === 'best-score'), false);
  assert.equal(rows.some(row => row.id.startsWith('migration-safety-')), false);

  // Invalid raw values remain untouched and do not trigger a lossy migration.
  const invalidPage = await openMoth('not-a-score');
  assert.equal(await invalidPage.locator('[data-moth-migration]').isHidden(), true);
  assert.equal(await invalidPage.locator('[data-moth-best]').textContent(), 'BEST / 0');
  assert.match(await invalidPage.locator('[data-moth-status]').textContent(), /invalid.*left unchanged/i);
  assert.equal(await invalidPage.evaluate(() => localStorage.getItem('curioid-moth-census-best')), 'not-a-score');
  await playEightMoths(invalidPage);
  rows = await readMothRecords(invalidPage);
  assert.equal(rows.find(row => row.id === 'best-score')?.payload?.bestScore, 8);
  assert.equal(await invalidPage.evaluate(() => localStorage.getItem('curioid-moth-census-best')), 'not-a-score');

  assert.deepEqual(allErrors, [], 'Moth Census browser errors: ' + allErrors.join('\n'));
  console.log('Moth Census Chromium acceptance passed: explicit import/fresh choice, durable rollback, stale and malformed source preservation, gameplay, reload, keyboard and phone layout.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
