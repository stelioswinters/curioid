import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
let context;
const errors = [];
try {
  context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem('curioid-borrowed-gravity-best', '3');
  });

  const response = await page.goto('http://127.0.0.1:4321/curioid/apps/borrowed-gravity/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Borrowed Gravity route failed.');
  await page.waitForFunction(() =>
    document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-borrowed-migration]')?.hidden === false,
  null, { timeout: 15000 });

  assert.equal(await page.title(), 'Borrowed Gravity | CURIOID');
  assert.equal((await page.locator('h1').first().textContent())?.trim(), 'Borrowed Gravity');
  assert.equal(await page.locator('[data-borrowed-best]').textContent(), '0',
    'The old score must not be copied before the owner confirms the migration.');
  assert.equal(await page.getByRole('button', { name: 'Start / restart run' }).isEnabled(), false,
    'The game must wait for an explicit import-or-fresh choice.');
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
    return rows.filter(row => row.ownerAppId === 'borrowed-gravity' && row.namespace === 'borrowed-gravity/workspace');
  });
  assert.equal(beforeChoice.length, 0,
    'Opening the migration choice must not write either a profile or a backup.');
  await page.getByRole('button', { name: 'Import previous best' }).click();
  await page.waitForFunction(() =>
    document.querySelector('[data-borrowed-migration]')?.hidden === true
    && document.querySelector('[data-borrowed-storage-status]')?.textContent?.includes('Previous best imported and verified'),
  null, { timeout: 15000 });
  assert.equal(await page.locator('[data-borrowed-best]').textContent(), '3');
  assert.equal(await page.getByRole('button', { name: 'Start / restart run' }).isEnabled(), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-borrowed-gravity-best')), '3',
    'The original legacy best key must remain byte-identical after explicit migration.');

  const canvas = page.locator('[data-borrowed-canvas]');
  assert.equal(await canvas.getAttribute('role'), 'application');
  assert.ok(await canvas.getAttribute('aria-label'));
  await page.getByRole('button', { name: 'Start / restart run' }).click();
  assert.equal(await page.locator('[data-experience-root]').getAttribute('data-borrowed-state'), 'running');
  assert.equal(await page.locator('[data-borrowed-score]').textContent(), '0 / 5');

  await canvas.focus();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(260);
  await page.keyboard.up('ArrowRight');
  assert.ok(Number(await canvas.getAttribute('data-player-x')) > 54, 'Keyboard movement did not move the courier.');
  await page.keyboard.press('Space');
  assert.equal(await canvas.getAttribute('data-gravity'), 'ceiling', 'Space must flip gravity.');

  await page.getByRole('button', { name: 'Pause run' }).click();
  assert.equal(await page.locator('[data-experience-root]').getAttribute('data-borrowed-state'), 'paused');
  await page.getByRole('button', { name: 'Resume run' }).click();
  assert.equal(await page.locator('[data-experience-root]').getAttribute('data-borrowed-state'), 'running');

  const saved = await page.evaluate(async () => {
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
    return {
      profile: rows.find(row => row.ownerAppId === 'borrowed-gravity' && row.namespace === 'borrowed-gravity/workspace' && row.id === 'profile') || null,
      safety: rows.find(row => row.ownerAppId === 'borrowed-gravity' && row.namespace === 'borrowed-gravity/workspace' && row.id.startsWith('migration-safety-')) || null,
    };
  });
  assert.equal(saved.profile.ownerAppId, 'borrowed-gravity');
  assert.equal(saved.profile.namespace, 'borrowed-gravity/workspace');
  assert.equal(saved.profile.payload.best, 3);
  assert.equal(saved.profile.payload.runsStarted, 1);
  assert.ok(saved.safety, 'An owner-scoped durable migration safety record must exist.');
  assert.equal(saved.safety.ownerAppId, 'borrowed-gravity');
  assert.equal(saved.safety.namespace, 'borrowed-gravity/workspace');
  assert.equal(saved.safety.payload.format, 'curioid-owner-migration-safety');
  assert.equal(saved.safety.payload.ownerAppId, 'borrowed-gravity');
  assert.equal(saved.safety.payload.destinationRecordId, 'profile');
  assert.equal(saved.safety.payload.previousDestinationRecord, null);
  assert.equal(saved.safety.payload.sourceSnapshot.key, 'curioid-borrowed-gravity-best');
  assert.equal(saved.safety.payload.sourceSnapshot.rawValue, '3');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.ok((await canvas.boundingBox())?.width <= 390, 'Canvas must fit a phone viewport.');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Borrowed Gravity page must not overflow horizontally on phone.');
  assert.ok(await page.getByRole('button', { name: 'Hold to move left' }).isVisible());

  await context.close();
  context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'block',
  });
  const freshPage = await context.newPage();
  freshPage.on('pageerror', error => errors.push('fresh-profile: ' + error.message));
  await freshPage.addInitScript(() => {
    localStorage.setItem('curioid-borrowed-gravity-best', '4');
  });
  await freshPage.goto('http://127.0.0.1:4321/curioid/apps/borrowed-gravity/', { waitUntil: 'domcontentloaded' });
  await freshPage.waitForFunction(() => document.querySelector('[data-borrowed-migration]')?.hidden === false);
  await freshPage.getByRole('button', { name: 'Start fresh' }).click();
  await freshPage.waitForFunction(() =>
    document.querySelector('[data-borrowed-storage-status]')?.textContent?.includes('fresh local Borrowed Gravity profile'),
  null, { timeout: 15000 });
  assert.equal(await freshPage.locator('[data-borrowed-best]').textContent(), '0');
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-borrowed-gravity-best')), '4',
    'Choosing a fresh profile must preserve the previous legacy score.');
  const freshRecords = await freshPage.evaluate(async () => {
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
    return rows.filter(row => row.ownerAppId === 'borrowed-gravity' && row.namespace === 'borrowed-gravity/workspace');
  });
  assert.equal(freshRecords.find(row => row.id === 'profile')?.payload.best, 0);
  assert.equal(freshRecords.some(row => row.id.startsWith('migration-safety-')), false,
    'Choosing a fresh profile must not create an import/rollback record.');
  await context.close();

  context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    serviceWorkers: 'block',
  });
  const stalePage = await context.newPage();
  stalePage.on('pageerror', error => errors.push('stale-migration: ' + error.message));
  await stalePage.addInitScript(() => {
    localStorage.setItem('curioid-borrowed-gravity-best', '3');
  });
  await stalePage.goto('http://127.0.0.1:4321/curioid/apps/borrowed-gravity/', { waitUntil: 'domcontentloaded' });
  await stalePage.waitForFunction(() => document.querySelector('[data-borrowed-migration]')?.hidden === false);
  await stalePage.evaluate(() => localStorage.setItem('curioid-borrowed-gravity-best', '4'));
  await stalePage.getByRole('button', { name: 'Import previous best' }).click();
  await stalePage.waitForFunction(() =>
    document.querySelector('[data-borrowed-storage-status]')?.textContent?.includes('changed after review'),
  null, { timeout: 15000 });
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-borrowed-gravity-best')), '4');
  const staleRecords = await stalePage.evaluate(async () => {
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
    return rows.filter(row => row.ownerAppId === 'borrowed-gravity' && row.namespace === 'borrowed-gravity/workspace');
  });
  assert.equal(staleRecords.length, 0,
    'A source changed after preview must be rejected before either backup or destination writes.');
  await context.close();

  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const mobile = await context.newPage();
  mobile.on('pageerror', error => errors.push('mobile: ' + error.message));
  await mobile.goto('http://127.0.0.1:4321/curioid/apps/borrowed-gravity/', { waitUntil: 'domcontentloaded' });
  await mobile.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  await mobile.getByRole('button', { name: 'Start / restart run' }).tap();
  const mobileCanvas = mobile.locator('[data-borrowed-canvas]');
  await mobileCanvas.focus();
  const right = mobile.getByRole('button', { name: 'Move right' });
  await right.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 60, clientY: 700 });
  await mobile.waitForTimeout(160);
  await right.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 60, clientY: 700 });
  assert.ok(Number(await mobileCanvas.getAttribute('data-player-x')) > 54, 'Touch hold did not move the courier.');
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Borrowed Gravity must not introduce horizontal overflow after touch interaction.');

  await context.close();
  assert.deepEqual(errors, [], 'Borrowed Gravity browser errors: ' + errors.join('\n'));
  console.log('Borrowed Gravity Chromium acceptance passed: explicit legacy import, pre-write owner-scoped backup, source preservation, fresh-profile choice, IndexedDB read-back, keyboard movement, gravity, pause/resume, phone layout, touch controls and no browser errors.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
