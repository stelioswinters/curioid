import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const rawBase = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
const browser = await chromium.launch({ headless: true });
const errors = [];
let context;
try {
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    if (window.top !== window) return;
    const now = new Date();
    const date = String(now.getFullYear()).padStart(4, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    localStorage.setItem('curioid-spark-wallet-v1', JSON.stringify({
      version: 1, balance: 73, earned: 73, spent: 0, gameReturned: 0,
      daily: { date, activityEarned: 0, dailySparkEarned: 0 }, claims: [], queued: [], gameOps: []
    }));
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const gameNavigation = page.waitForEvent('framenavigated', item => item.url().includes('/games/spark-palace.html'));
  const response = await page.goto(base + 'apps/spark-palace/', { waitUntil: 'domcontentloaded' });
  await gameNavigation;
  assert.equal(response?.status(), 200, 'Spark Palace 2.1 route must return HTTP 200.');
  const siteLedgerBefore = await page.evaluate(() => localStorage.getItem('curioid-spark-wallet-v1'));
  await page.waitForFunction(() => {
    const frame = document.querySelector('#spark-palace-game');
    return !!frame && frame.src.includes('/games/spark-palace.html#curioid-host=');
  });
  const frame = page.frames().find(item => item.url().includes('/games/spark-palace.html'));
  assert.ok(frame, 'Spark Palace game document did not load.');
  await frame.waitForFunction(() => document.querySelector('#spark-balance')?.textContent?.trim() === '1,000');
  const daily = frame.locator('#btn-daily-spark');
  await daily.waitFor({ state: 'visible' });
  assert.equal(await daily.isDisabled(), false, 'A fresh Palace profile should have one Daily Spark claim.');
  assert.match(await daily.textContent(), /Daily Spark \+100/);
  await daily.click();
  await frame.waitForFunction(() => document.querySelector('#spark-balance')?.textContent?.trim() === '1,100');
  assert.equal(await daily.isDisabled(), true, 'Daily Spark must become unavailable after its first successful claim.');
  assert.match(await daily.textContent(), /Claimed Today/);
  const ledger = await page.evaluate(() => JSON.parse(localStorage.getItem('curioid-spark-palace-bankroll-v1')));
  const marker = await page.evaluate(() => JSON.parse(localStorage.getItem('curioid-spark-palace-daily-spark-v1')));
  const siteLedgerAfter = await page.evaluate(() => localStorage.getItem('curioid-spark-wallet-v1'));
  assert.equal(ledger.balance, 1100);
  assert.equal(ledger.transactions.filter(item => item.id.startsWith('daily-spark:')).length, 1);
  assert.equal(marker.amount, 100);
  assert.equal(siteLedgerAfter, siteLedgerBefore, 'General site Sparks must remain unchanged.');
  const reloadGameNavigation = page.waitForEvent('framenavigated', item => item.url().includes('/games/spark-palace.html'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await reloadGameNavigation;
  const reloadedFrame = page.frames().find(item => item.url().includes('/games/spark-palace.html'));
  assert.ok(reloadedFrame, 'Spark Palace game should reload after its saved reward.');
  await reloadedFrame.waitForFunction(() => document.querySelector('#spark-balance')?.textContent?.trim() === '1,100');
  const reloadedDaily = reloadedFrame.locator('#btn-daily-spark');
  assert.equal(await reloadedDaily.isDisabled(), true, 'Reloading must not grant a second Daily Spark.');
  assert.match(await reloadedDaily.textContent(), /Claimed Today/);
  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
    frameWidth: Math.round(document.querySelector('#spark-palace-game')?.getBoundingClientRect().width || 0)
  }));
  assert.equal(phone.pageWidth, phone.viewportWidth, 'Spark Palace host route must not overflow on a phone.');
  assert.ok(phone.frameWidth <= 390 && phone.frameWidth > 300, 'Spark Palace game frame must fit the phone viewport.');
  assert.deepEqual(errors, [], 'Spark Palace host route raised browser runtime errors.');
  console.log('Spark Palace 2.1 Chromium acceptance passed: authenticated sandbox wallet connection, House Chips balance, one +100 Daily Spark claim, duplicate prevention after reload, site Sparks isolation and responsive phone frame.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await browser.close();
}
