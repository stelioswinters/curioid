import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const rawBase = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const ledgerRaw = JSON.stringify({ version: 2, creatures: ['c13'], dust: 7 });

async function dismissFirstVisitGuide(frame) {
  await frame.waitForFunction(() => document.querySelector('#egg-hunt-guide')?.open === true);
  await frame.locator('#egg-hunt-guide-close').click();
  await frame.waitForFunction(() => document.querySelector('#egg-hunt-guide')?.open !== true);
  assert.equal(await frame.evaluate(() => localStorage.getItem('curioids-egg-hunt-guide-seen-v1')), '1',
    'The first-visit guide should retain its original seen preference after dismissal.');
}

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    acceptDownloads: true,
    serviceWorkers: 'block',
  });
  await context.addInitScript((raw) => {
    localStorage.setItem('curioid-egg-collection-v1', raw);
  }, ledgerRaw);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && response.url().includes('/games/')) {
      errors.push('Curioids game asset request failed: ' + response.status() + ' ' + response.url());
    }
  });

  const response = await page.goto(base + 'apps/curioids/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Curioids CURIOID route failed.');
  await page.waitForFunction(() => {
    const frame = document.querySelector('.game-frame-window iframe');
    return Boolean(frame?.contentDocument?.readyState === 'complete');
  });
  let frame = page.frames().find(item => item.url().endsWith('/games/curioids.html'));
  assert.ok(frame, 'Curioids original game did not load from the packaged asset.');
  await frame.waitForFunction(() => Boolean(document.querySelector('#player-board')?.children.length));
  await dismissFirstVisitGuide(frame);
  await frame.evaluate(raw => localStorage.setItem('curioid-egg-collection-v1', raw), ledgerRaw);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('.game-frame-window iframe')?.contentDocument?.readyState === 'complete');
  frame = page.frames().find(item => item.url().endsWith('/games/curioids.html'));
  assert.ok(frame, 'Curioids game frame did not return after applying the seeded website collection.');
  await frame.waitForFunction(() => Boolean(document.querySelector('#player-board')?.children.length));
  assert.equal(await frame.evaluate(() => localStorage.getItem('curioid-egg-collection-v1')), ledgerRaw,
    'The seeded website collection must remain unchanged in the game origin.');
  assert.equal((await page.locator('.game-frame-meta h1').textContent())?.trim(), 'Curioids: The Oddity League');
  assert.ok(await frame.locator('#tab-arena').isVisible(), 'The battle arena did not open by default.');
  assert.equal(await frame.locator('#hud-gold').count(), 1);
  assert.equal(await frame.locator('#player-board .slot').count(), 5, 'The five-slot team board was not preserved.');

  await frame.locator('[data-tab="pool"]').click();
  assert.ok(await frame.locator('#tab-pool').isVisible(), 'The 20-Pool Builder did not open.');
  assert.equal(await frame.locator('#roster-grid .creature-card').count(), 100,
    'The entire 100-creature roster must be available in the pool browser.');
  await frame.locator('#btn-auto-pool').click();
  const poolCount = Number.parseInt((await frame.locator('#pool-count-label').textContent()) || '0', 10);
  assert.ok(poolCount > 0 && poolCount <= 20, 'The pool must stay within its 20-creature cap.');

  await frame.locator('[data-tab="collection"]').click();
  assert.ok(await frame.locator('#tab-collection').isVisible(), 'Creature Collection did not open.');
  await frame.waitForFunction(() => document.querySelector('#collection-grid .collection-card')?.isConnected
    && document.querySelector('#collection-progress')?.textContent?.trim() === '13 / 100 discovered');
  assert.equal(await frame.locator('#collection-grid .collection-card').count(), 100,
    'Collection must retain all 100 creature entries.');
  assert.match((await frame.locator('#collection-progress').textContent()) || '', /^13\s*\/\s*100/,
    'The read-only website egg collection was not merged with the original 12 arena starters.');

  await frame.locator('[data-tab="world"]').click();
  await frame.locator('#btn-feed').click();
  await frame.waitForFunction(() => {
    const raw = localStorage.getItem('curioids_save_v4');
    if (!raw) return false;
    try { return JSON.parse(raw).feedCount === 1; } catch { return false; }
  });
  let saved = await frame.evaluate(() => JSON.parse(localStorage.getItem('curioids_save_v4') || 'null'));
  assert.equal(saved.feedCount, 1, 'Arena progress was not persisted under its original key.');
  assert.equal(await frame.evaluate(() => localStorage.getItem('curioid-egg-collection-v1')), ledgerRaw,
    'The arena save must not overwrite the parent website egg collection.');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('.game-frame-window iframe')?.contentDocument?.readyState === 'complete');
  frame = page.frames().find(item => item.url().endsWith('/games/curioids.html'));
  assert.ok(frame, 'Curioids game frame did not return after reload.');
  assert.equal((await frame.locator('#feed-count').textContent())?.trim(), '1',
    'Arena progress did not survive a browser reload.');
  saved = await frame.evaluate(() => JSON.parse(localStorage.getItem('curioids_save_v4') || 'null'));

  const imported = { ...saved, feedCount: 4 };
  page.once('dialog', dialog => dialog.accept());
  await frame.locator('#save-import-file').setInputFiles({
    name: 'curioids-round-trip.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'curioids-arena-save', version: 1, state: imported })),
  });
  await frame.waitForFunction(() => (document.querySelector('#feed-count')?.textContent || '') === '4');
  const importedSave = await frame.evaluate(() => JSON.parse(localStorage.getItem('curioids_save_v4') || 'null'));
  assert.equal(importedSave.feedCount, 4, 'Validated save import did not commit.');
  assert.equal(await frame.evaluate(() => localStorage.getItem('curioid-egg-collection-v1')), ledgerRaw,
    'Arena save import must leave the parent website egg collection untouched.');

  await frame.locator('[data-tab="arena"]').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    frame.locator('#btn-export-save').click(),
  ]);
  assert.match(download.suggestedFilename(), /^curioids-arena-save-\d{4}-\d{2}-\d{2}\.json$/);
  const downloadPath = await download.path();
  assert.ok(downloadPath, 'Arena save export did not create a file.');
  const exported = JSON.parse(await readFile(downloadPath, 'utf8'));
  assert.equal(exported.format, 'curioids-arena-save');
  assert.equal(exported.state.feedCount, 4);
  assert.equal(Object.hasOwn(exported, 'eggCollection'), false,
    'The parent website egg collection must remain outside the arena backup.');
  await context.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  await mobile.addInitScript((raw) => {
    localStorage.setItem('curioid-egg-collection-v1', raw);
  }, ledgerRaw);
  const mobilePage = await mobile.newPage();
  mobilePage.on('pageerror', error => errors.push('mobile: ' + error.message));
  await mobilePage.goto(base + 'apps/curioids/', { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForFunction(() => document.querySelector('.game-frame-window iframe')?.contentDocument?.readyState === 'complete');
  const mobileFrame = mobilePage.frames().find(item => item.url().endsWith('/games/curioids.html'));
  assert.ok(mobileFrame, 'Curioids did not load on phone.');
  await dismissFirstVisitGuide(mobileFrame);
  const portrait = await mobilePage.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    frame: Math.round(document.querySelector('.game-frame-window iframe')?.getBoundingClientRect().width || 0),
  }));
  assert.equal(portrait.page, portrait.viewport, 'Curioids wrapper overflows horizontally in phone portrait.');
  assert.ok(portrait.frame <= portrait.viewport, 'Curioids game frame exceeds the phone width.');
  await mobileFrame.locator('[data-tab="pool"]').click();
  assert.equal(await mobileFrame.locator('#roster-grid .creature-card').count(), 100,
    'The complete 100-creature pool must remain available on phone.');
  await mobilePage.setViewportSize({ width: 844, height: 390 });
  const landscape = await mobilePage.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  assert.equal(landscape.page, landscape.viewport, 'Curioids wrapper overflows horizontally in phone landscape.');
  await mobilePage.emulateMedia({ reducedMotion: 'reduce' });
  const motion = await mobileFrame.evaluate(() => ({
    preference: matchMedia('(prefers-reduced-motion: reduce)').matches,
    spriteDuration: getComputedStyle(document.querySelector('.curioid-sprite')).animationDuration,
  }));
  assert.equal(motion.preference, true, 'Curioids did not receive reduced-motion preference.');
  assert.ok(parseFloat(motion.spriteDuration) <= 0.00002,
    'Curioids creature motion must be minimized for reduced-motion users.');
  await mobile.close();

  assert.deepEqual(errors, [], 'Curioids raised browser runtime or asset-loading errors.');
  console.log('Curioids Chromium acceptance passed: 100-creature draft and collection, arena save/reload/import/export, isolated website egg ledger, phone portrait/landscape and reduced-motion behavior.');
} finally {
  await browser.close();
}
