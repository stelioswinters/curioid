import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
let context;
const errors = [];
try {
  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('curioid-room-remembers-best', '1');
  });
  const response = await page.goto('http://127.0.0.1:4321/curioid/apps/room-remembers/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The Room Remembers route failed.');
  await page.waitForFunction(() =>
    document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-room-migration]')?.hidden === false,
  null, { timeout: 15000 });

  assert.equal(await page.title(), 'The Room Remembers | CURIOID');
  assert.equal((await page.locator('h1').first().textContent())?.trim(), 'The Room Remembers');
  assert.equal(await page.locator('[data-room-best]').textContent(), '0',
    'The old best round must not be copied before the owner confirms the migration.');
  assert.equal(await page.getByRole('button', { name: 'Start / restart' }).isEnabled(), false,
    'The memory game must wait for an explicit import-or-fresh choice.');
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
    return rows.filter(row => row.ownerAppId === 'room-remembers' && row.namespace === 'room-remembers/workspace');
  });
  assert.equal(beforeChoice.length, 0,
    'Opening the migration choice must not write either a profile or a backup.');
  await page.getByRole('button', { name: 'Import previous best' }).click();
  await page.waitForFunction(() =>
    document.querySelector('[data-room-migration]')?.hidden === true
    && document.querySelector('[data-room-storage-status]')?.textContent?.includes('Previous best imported and verified'),
  null, { timeout: 15000 });
  assert.equal(await page.locator('[data-room-best]').textContent(), '1',
    'The live game score must be updated after importing the legacy best round.');
  assert.equal(await page.getByRole('button', { name: 'Start / restart' }).isEnabled(), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-room-remembers-best')), '1',
    'The original legacy best key must remain byte-identical after explicit migration.');

  await page.evaluate(() => {
    const grid = document.querySelector('[data-room-grid]');
    window.__roomLitTrace = [];
    const observer = new MutationObserver(records => {
      for (const record of records) {
        const tile = record.target;
        const wasLit = String(record.oldValue || '').split(/\s+/).includes('is-lit');
        if (!wasLit && tile.classList.contains('is-lit') && grid.getAttribute('aria-busy') === 'true') window.__roomLitTrace.push(Number(tile.getAttribute('data-room-tile')));
      }
    });
    for (const tile of grid.querySelectorAll('[data-room-tile]')) {
      observer.observe(tile, { attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
    }
  });

  await page.getByRole('button', { name: 'Start / restart' }).click();
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.roomRemembersState === 'input');
  const firstTrace = await page.evaluate(() => window.__roomLitTrace.slice());
  assert.equal(firstTrace.length, 1, 'Round one must show one room.');
  const firstRoom = firstTrace[0];
  const wrongRoom = (firstRoom + 1) % 16;
  await page.locator('[data-room-tile="' + wrongRoom + '"]').click();
  await page.waitForFunction(() => document.querySelector('[data-room-lives]')?.textContent === '2');
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.roomRemembersState === 'input'
    && document.querySelector('[data-room-status]')?.textContent === 'YOUR TURN. REPEAT THE ORDER.');

  await page.evaluate(() => { window.__roomLitTrace = []; });
  await page.locator('[data-room-tile="' + firstRoom + '"]').click();
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.roomRemembersState === 'input'
    && document.querySelector('[data-room-grid]')?.dataset.sequenceLength === '2',
  null, { timeout: 12000 });
  const secondTrace = await page.evaluate(() => window.__roomLitTrace.slice());
  assert.equal(secondTrace.length, 2, 'Round two must add exactly one room.');
  await page.locator('[data-room-tile="' + secondTrace[0] + '"]').click();
  await page.locator('[data-room-tile="' + secondTrace[1] + '"]').click();

  await page.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const key = JSON.stringify(['room-remembers', 'room-remembers/workspace', 'profile']);
    const result = await new Promise((resolve, reject) => {
      const query = transaction.objectStore('records').get(key);
      query.onsuccess = () => resolve(query.result || null);
      query.onerror = () => reject(query.error);
    });
    db.close();
    if (result?.payload?.best !== 2 || result?.payload?.runsStarted !== 1 || result?.payload?.roundsCompleted !== 2) return false;
    window.__roomRemembersSavedRecord = result;
    return true;
  }, null, { timeout: 15000 });

  const savedAndSafety = await page.evaluate(async () => {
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
      profile: rows.find(row => row.ownerAppId === 'room-remembers' && row.namespace === 'room-remembers/workspace' && row.id === 'profile') || null,
      safety: rows.find(row => row.ownerAppId === 'room-remembers' && row.namespace === 'room-remembers/workspace' && row.id.startsWith('migration-safety-')) || null,
    };
  });
  assert.equal(savedAndSafety.profile.ownerAppId, 'room-remembers');
  assert.equal(savedAndSafety.profile.namespace, 'room-remembers/workspace');
  assert.equal(savedAndSafety.profile.payload.best, 2);
  assert.ok(savedAndSafety.safety, 'An owner-scoped durable migration safety record must exist.');
  assert.equal(savedAndSafety.safety.payload.format, 'curioid-owner-migration-safety');
  assert.equal(savedAndSafety.safety.payload.ownerAppId, 'room-remembers');
  assert.equal(savedAndSafety.safety.payload.destinationRecordId, 'profile');
  assert.equal(savedAndSafety.safety.payload.previousDestinationRecord, null);
  assert.equal(savedAndSafety.safety.payload.sourceSnapshot.key, 'curioid-room-remembers-best');
  assert.equal(savedAndSafety.safety.payload.sourceSnapshot.rawValue, '1');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-room-remembers-best')), '1');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() =>
    document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-room-storage-status]')?.textContent?.includes('record is ready on this device')
    && document.querySelector('[data-room-best]')?.textContent === '2',
  null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-room-remembers-best')), '1',
    'Reload must not modify the original legacy best-score key.');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'The Room Remembers page must not overflow horizontally on a phone.');
  assert.ok(await page.getByRole('button', { name: 'Room 1', exact: true }).isVisible());
  await page.getByRole('button', { name: 'Reset rooms' }).click();
  assert.equal(await page.locator('[data-experience-root]').getAttribute('data-room-remembers-state'), 'idle');
  assert.deepEqual(errors, [], 'The Room Remembers browser errors: ' + errors.join('\n'));

  await context.close();

  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  const freshPage = await context.newPage();
  freshPage.on('pageerror', error => errors.push('fresh-profile: ' + error.message));
  await freshPage.addInitScript(() => localStorage.setItem('curioid-room-remembers-best', '2'));
  await freshPage.goto('http://127.0.0.1:4321/curioid/apps/room-remembers/', { waitUntil: 'domcontentloaded' });
  await freshPage.waitForFunction(() => document.querySelector('[data-room-migration]')?.hidden === false);
  await freshPage.getByRole('button', { name: 'Start fresh' }).click();
  await freshPage.waitForFunction(() => document.querySelector('[data-room-storage-status]')?.textContent?.includes('fresh local Room Remembers profile'));
  assert.equal(await freshPage.locator('[data-room-best]').textContent(), '0');
  assert.equal(await freshPage.evaluate(() => localStorage.getItem('curioid-room-remembers-best')), '2',
    'Choosing a fresh profile must preserve the previous legacy best score.');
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
    return rows.filter(row => row.ownerAppId === 'room-remembers' && row.namespace === 'room-remembers/workspace');
  });
  assert.equal(freshRecords.find(row => row.id === 'profile')?.payload.best, 0);
  assert.equal(await freshPage.getByRole('button', { name: 'Start / restart' }).isEnabled(), true,
    'Choosing a fresh profile must re-enable gameplay.');
  assert.equal(freshRecords.some(row => row.id.startsWith('migration-safety-')), false,
    'Start fresh must not persist a legacy-import safety record.');
  await context.close();

  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  const stalePage = await context.newPage();
  stalePage.on('pageerror', error => errors.push('stale-migration: ' + error.message));
  await stalePage.addInitScript(() => localStorage.setItem('curioid-room-remembers-best', '1'));
  await stalePage.goto('http://127.0.0.1:4321/curioid/apps/room-remembers/', { waitUntil: 'domcontentloaded' });
  await stalePage.waitForFunction(() => document.querySelector('[data-room-migration]')?.hidden === false);
  await stalePage.evaluate(() => localStorage.setItem('curioid-room-remembers-best', '3'));
  await stalePage.getByRole('button', { name: 'Import previous best' }).click();
  await stalePage.waitForFunction(() => document.querySelector('[data-room-storage-status]')?.textContent?.includes('changed after review'));
  assert.equal(await stalePage.evaluate(() => localStorage.getItem('curioid-room-remembers-best')), '3');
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
    return rows.filter(row => row.ownerAppId === 'room-remembers' && row.namespace === 'room-remembers/workspace');
  });
  assert.equal(staleRecords.length, 0,
    'A legacy source changed after preview must be rejected before backup or destination writes.');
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
  await mobile.goto('http://127.0.0.1:4321/curioid/apps/room-remembers/', { waitUntil: 'domcontentloaded' });
  await mobile.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true');
  await mobile.getByRole('button', { name: 'Start / restart' }).tap();
  await mobile.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.roomRemembersState === 'input');
  await mobile.getByRole('button', { name: 'Room 1', exact: true }).tap();
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'The Room Remembers must remain within the phone viewport after touch interaction.');
  await context.close();
  assert.deepEqual(errors, [], 'Mobile browser errors: ' + errors.join('\n'));
  console.log('The Room Remembers Chromium acceptance passed: explicit legacy import, pre-write owner-scoped backup, source preservation, fresh-profile choice, stale-source refusal, live score read-back, sequence growth, replay after one mistake, responsive phone layout, touch input and zero browser errors.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
