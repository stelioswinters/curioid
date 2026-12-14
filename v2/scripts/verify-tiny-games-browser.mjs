import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true });
const errors = [];
async function openGame(context, id) {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(id + ': ' + error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      if (url.origin !== new URL(base).origin) errors.push(id + ': unexpected external request ' + url.href);
    }
  });
  const response = await page.goto(base + 'apps/' + id + '/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, id + ' 2.1 route failed.');
  await page.waitForFunction(() => {
    const frame = document.querySelector('.game-frame-window iframe');
    return Boolean(frame?.contentDocument?.readyState === 'complete');
  });
  const frame = page.frames().find(item => new URL(item.url()).pathname.endsWith('/games/tiny-games/index.html'));
  assert.ok(frame, id + ' did not load from the shared standalone Games runtime.');
  await frame.waitForFunction(() => document.documentElement.dataset.tinyGameState === 'ready');
  assert.equal(await frame.locator('#tiny-game-error:not([hidden])').count(), 0, id + ' displayed a runtime error.');
  return { page, frame };
}

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await desktop.addInitScript(() => {
    localStorage.setItem('curioid-pocket-universe-best-v2', '73');
  });

  const pocket = await openGame(desktop, 'pocket-universe');
  assert.equal(await pocket.frame.locator('.pocket-canvas').count(), 1);
  assert.equal((await pocket.frame.locator('[data-best-delivery]').textContent())?.trim(), '01:13',
    'Pocket Universe legacy best-time record was not preserved.');
  await pocket.frame.locator('[data-action="pocket-start"]').click();
  await pocket.frame.waitForFunction(() => document.querySelector('[data-delivery]')?.textContent === 'IN TRANSIT');
  const pocketCanvas = pocket.frame.locator('.pocket-canvas');
  await pocketCanvas.focus();
  await pocketCanvas.press('Space');
  await pocket.frame.waitForFunction(() => document.querySelector('[data-time]')?.textContent !== '00:00');
  const pocketBest = await pocket.frame.evaluate(() => localStorage.getItem('curioid-pocket-universe-best-v2'));
  assert.equal(pocketBest, '73', 'Pocket Universe changed its legacy best-time key during a non-winning run.');
  await pocket.page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await pocket.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
    'Pocket Universe wrapper overflowed on phone portrait.');
  await pocket.page.close();

  const corridor = await openGame(desktop, 'last-corridor');
  const choices = corridor.frame.locator('[data-choice]');
  await choices.first().waitFor({ state: 'visible' });
  const firstRoom = await corridor.frame.locator('[data-corridor-room]').textContent();
  await choices.first().click();
  await corridor.frame.waitForFunction(() => {
    const text = document.querySelector('[data-corridor-room]')?.textContent || '';
    return !text.startsWith('01');
  });
  await corridor.frame.waitForFunction(() => {
    try {
      const record = JSON.parse(localStorage.getItem('curioid-last-corridor-progress-v2') || 'null');
      return Boolean(record && record.room > 1);
    } catch { return false; }
  });
  const corridorRecord = await corridor.frame.evaluate(() => {
    const raw = localStorage.getItem('curioid-last-corridor-progress-v2');
    return raw ? JSON.parse(raw) : null;
  });
  assert.ok(corridorRecord && corridorRecord.room > 1, 'The Last Corridor did not persist its first decision.');
  await corridor.page.reload({ waitUntil: 'domcontentloaded' });
  await corridor.page.waitForFunction(() => {
    const frame = document.querySelector('.game-frame-window iframe');
    return Boolean(frame?.contentDocument?.readyState === 'complete');
  });
  const restoredCorridorFrame = corridor.page.frames().find(item =>
    new URL(item.url()).pathname.endsWith('/games/tiny-games/index.html')
  );
  assert.ok(restoredCorridorFrame, 'The Last Corridor game frame was not recreated after reload.');
  await restoredCorridorFrame.waitForFunction(() => document.documentElement.dataset.tinyGameState === 'ready');
  assert.ok((await restoredCorridorFrame.locator('[data-corridor-room]').textContent())?.includes(String(corridorRecord.room)),
    'The Last Corridor did not restore saved progress after reload.');
  await corridor.page.close();

  const damagedContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await damagedContext.addInitScript(() => {
    localStorage.setItem('curioid-last-corridor-progress-v2', '{broken');
  });
  const damaged = await openGame(damagedContext, 'last-corridor');
  const originalRaw = await damaged.frame.evaluate(() => localStorage.getItem('curioid-last-corridor-progress-v2'));
  assert.equal(originalRaw, '{broken', 'Malformed corridor progress was overwritten on launch.');
  assert.ok(await damaged.frame.locator('[data-corridor-storage-status]').isVisible(),
    'The Last Corridor must explain its recovery status.');
  await damaged.page.close();
  await damagedContext.close();

  const lift = await openGame(desktop, 'unreliable-lift');
  assert.equal(await lift.frame.locator('[data-floor]').count(), 13, 'Unreliable Lift must retain all thirteen floors.');
  await lift.frame.locator('[data-action="lift-start"]').click();
  const request = (await lift.frame.locator('[data-lift-request]').textContent()) || '';
  const match = request.match(/(\d{2})\s*→\s*(\d{2})/);
  assert.ok(match, 'Unreliable Lift did not create a passenger request.');
  const from = Number(match[1]), to = Number(match[2]);
  if (from === 0) {
    await lift.frame.locator('[data-action="lift-doors"]').click();
  } else {
    await lift.frame.locator('[data-floor="' + from + '"]').click();
    await lift.frame.waitForFunction(expected => document.querySelector('[data-lift-current]')?.textContent === String(expected).padStart(2, '0'), from, { timeout: 8000 });
    await lift.frame.waitForFunction(() => document.querySelector('[data-lift-state]')?.textContent === 'PASSENGER ON BOARD');
  }
  await lift.frame.waitForFunction(() => (document.querySelector('[data-lift-message]')?.textContent || '').includes('Destination:'));
  assert.equal((await lift.frame.locator('[data-lift-request]').textContent())?.trim(),
    'DESTINATION ' + String(to).padStart(2, '0'),
    'Unreliable Lift must show the selected destination after the passenger boards.');
  await lift.frame.locator('[data-floor="' + to + '"]').click();
  await lift.frame.waitForFunction(expected => document.querySelector('[data-lift-current]')?.textContent === String(expected).padStart(2, '0'), to, { timeout: 8000 });
  await lift.frame.waitForFunction(() => document.querySelector('[data-lift-state]')?.textContent === 'READY');
  await lift.frame.waitForFunction(() => document.querySelector('[data-lift-score]')?.textContent === '1');
  await lift.page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await lift.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
    'Unreliable Lift wrapper overflowed on phone portrait.');
  await lift.page.close();

  await desktop.close();
  assert.deepEqual(errors, [], 'Standalone Games browser errors: ' + errors.join('\n'));
  console.log('Pocket Universe, The Last Corridor and Unreliable Lift Chromium acceptance passed: game launch, original controls, score/progress retention, safe corrupt-data recovery, thirteen-floor passenger delivery and phone layout.');
} finally {
  await browser.close();
}
