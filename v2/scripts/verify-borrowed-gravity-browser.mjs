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
    && document.querySelector('[data-borrowed-storage-status]')?.textContent?.includes('copied into the new local record'),
  null, { timeout: 15000 });

  assert.equal(await page.title(), 'Borrowed Gravity | CURIOID');
  assert.equal((await page.locator('h1').first().textContent())?.trim(), 'Borrowed Gravity');
  assert.equal(await page.locator('[data-borrowed-best]').textContent(), '3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-borrowed-gravity-best')), '3',
    'The original legacy best key must remain unchanged after read-only migration.');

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
    const key = JSON.stringify(['borrowed-gravity', 'borrowed-gravity/workspace', 'profile']);
    const result = await new Promise((resolve, reject) => {
      const query = transaction.objectStore('records').get(key);
      query.onsuccess = () => resolve(query.result || null);
      query.onerror = () => reject(query.error);
    });
    db.close();
    return result;
  });
  assert.equal(saved.ownerAppId, 'borrowed-gravity');
  assert.equal(saved.namespace, 'borrowed-gravity/workspace');
  assert.equal(saved.payload.best, 3);
  assert.equal(saved.payload.runsStarted, 1);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.ok((await canvas.boundingBox())?.width <= 390, 'Canvas must fit a phone viewport.');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Borrowed Gravity page must not overflow horizontally on phone.');
  assert.ok(await page.getByRole('button', { name: 'Hold to move left' }).isVisible());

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
  console.log('Borrowed Gravity Chromium acceptance passed: legacy best remains unchanged, owner-scoped migration, keyboard movement, gravity, pause/resume, phone layout, touch controls and no browser errors.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
