import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
let context;
try {
  context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: 'block' });
  await context.addInitScript(() => { Math.random = () => 0.5; localStorage.setItem('curioid-moth-census-best', '3'); });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const response = await page.goto('http://127.0.0.1:4321/curioid/apps/moth-census/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true'
    && document.querySelector('[data-experience-root]')?.dataset.mothReady === 'true');
  assert.equal(await page.title(), 'Moth Census | CURIOID');
  assert.equal((await page.getByRole('heading', { level: 1, name: 'Moth Census' }).textContent())?.trim(), 'Moth Census');
  assert.equal(await page.locator('[data-moth-best]').textContent(), 'BEST / 3');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-moth-census-best')), '3');
  await page.locator('[data-moth-population]').evaluate(input => { input.value = '8'; input.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.equal(await page.locator('[data-moth-target-count]').textContent(), '8');
  await page.locator('[data-moth-start]').click();
  const canvas = page.locator('[data-moth-census-canvas]'), bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 300 && bounds.height > 200);
  for (let count = 0; count < 8; count += 1) await canvas.click({ position: { x: bounds.width / 2, y: bounds.height / 2 } });
  await page.waitForFunction(() => document.querySelector('[data-moth-status]')?.textContent?.includes('ALL MOTHS COUNTED'));
  await page.waitForFunction(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const tx = db.transaction('records', 'readonly'), key = JSON.stringify(['moth-census', 'moth-census/records', 'best-score']);
    const record = await new Promise((resolve, reject) => { const get = tx.objectStore('records').get(key); get.onsuccess = () => resolve(get.result || null); get.onerror = () => reject(get.error); });
    db.close(); return record?.payload?.bestScore === 8;
  }, { timeout: 5000 });
  const saved = await page.evaluate(async () => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const tx = db.transaction('records', 'readonly'), key = JSON.stringify(['moth-census', 'moth-census/records', 'best-score']);
    const record = await new Promise((resolve, reject) => { const get = tx.objectStore('records').get(key); get.onsuccess = () => resolve(get.result || null); get.onerror = () => reject(get.error); });
    db.close(); return record;
  });
  assert.equal(saved.ownerAppId, 'moth-census'); assert.equal(saved.namespace, 'moth-census/records');
  assert.equal(saved.payload.bestScore, 8);
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-moth-census-best')), '3');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-experience-root]')?.dataset.mothReady === 'true');
  assert.equal(await page.locator('[data-moth-best]').textContent(), 'BEST / 8');
  await page.locator('[data-moth-night]').selectOption('wind');
  await page.locator('[data-moth-movement]').evaluate(input => { input.value = '75'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await page.locator('[data-moth-movement-value]').textContent(), '75%');
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.ok(await canvas.isVisible()); assert.ok((await canvas.boundingBox())?.width <= 390);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('[data-moth-hint]').click();
  assert.equal(await page.locator('[data-moth-hint]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-moth-start]').click(); await canvas.focus();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  assert.deepEqual(errors, [], 'Moth Census browser errors: ' + errors.join('\n'));
  console.log('Moth Census Chromium acceptance passed: read-only legacy score, gameplay, best-score persistence, reload, keyboard and phone layout.');
} catch (error) {
  console.error(error); process.exitCode = 1;
} finally { await context?.close(); await browser.close(); }
