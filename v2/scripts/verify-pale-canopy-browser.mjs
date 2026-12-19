import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const rawBase = process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/';
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/';
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, acceptDownloads: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(base + 'apps/pale-canopy/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Pale Canopy CURIOID route failed.');
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe');
    return Boolean(frame?.contentDocument && frame.contentDocument.readyState === 'complete');
  });
  let frame = page.frames().find(item => item.url().endsWith('/games/pale-canopy.html'));
  assert.ok(frame, 'Pale Canopy standalone game asset did not load in GameFrame.');
  assert.equal((await page.locator('.game-frame-meta h1').textContent())?.trim(), 'Pale Canopy');
  const canvas = frame.locator('#world-canvas');
  assert.equal(await canvas.getAttribute('role'), 'application');
  assert.ok(await canvas.getAttribute('aria-label'));
  assert.equal((await frame.locator('#stat-trees').textContent())?.trim(), '1');
  await canvas.click({ position: { x: 720, y: 540 } });
  await frame.waitForFunction(() => Number(document.querySelector('#stat-sap')?.textContent || '0') > 0);
  const sapAfterPointer = Number((await frame.locator('#stat-sap').textContent()) || '0');
  await canvas.focus();
  await canvas.press('Enter');
  await frame.waitForFunction((previous) =>
    Number(document.querySelector('#stat-sap')?.textContent || '0') > previous, sapAfterPointer);
  const [firstExport] = await Promise.all([
    page.waitForEvent('download'),
    frame.locator('#export-btn').click(),
  ]);
  assert.ok(firstExport.suggestedFilename().startsWith('pale-canopy-cycle-'));
  let saved = await frame.evaluate(() => JSON.parse(localStorage.getItem('pale_canopy_save_v10') || 'null'));
  assert.ok(saved && saved.sap > 0, 'Harvest did not save local progress.');

  await frame.locator('#toggle-right-btn').click();
  await frame.locator('#tab-skills').click();
  const skill = frame.locator('#skill-svg .skill-node-group').first();
  assert.equal(await skill.getAttribute('role'), 'button');
  assert.equal(await skill.getAttribute('tabindex'), '0');
  await skill.focus();
  await skill.press('Enter');
  assert.equal(await skill.getAttribute('aria-pressed'), 'true', 'Keyboard skill selection was not reflected accessibly.');

  const savedBeforeImport = await frame.evaluate(() => localStorage.getItem('pale_canopy_save_v10'));
  const modified = { ...saved, sap: saved.sap + 250, totalSapEarned: saved.totalSapEarned + 250 };
  await frame.locator('#import-file').setInputFiles({
    name: 'pale-canopy-test-save.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(modified)),
  });
  await frame.waitForFunction(() => (document.querySelector('#save-status')?.textContent || '').includes('Save imported'));
  assert.equal(await frame.evaluate(() => localStorage.getItem('pale_canopy_save_v10_backup')), savedBeforeImport,
    'Import did not retain the previous progress as a recovery backup.');
  saved = await frame.evaluate(() => JSON.parse(localStorage.getItem('pale_canopy_save_v10') || 'null'));
  assert.equal(saved.sap, modified.sap, 'Imported sap value was not saved.');

  const saveBeforeReset = await frame.evaluate(() => localStorage.getItem('pale_canopy_save_v10'));
  page.once('dialog', dialog => dialog.accept());
  await frame.locator('#reset-btn').click();
  assert.equal(await frame.evaluate(() => localStorage.getItem('pale_canopy_save_v10_backup')), saveBeforeReset,
    'Reset did not retain the previous progress as a recovery backup.');

  await frame.evaluate(() => localStorage.setItem('pale_canopy_save_v10', '{broken-json'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  frame = page.frames().find(item => item.url().endsWith('/games/pale-canopy.html'));
  assert.ok(frame, 'Pale Canopy iframe did not return after reload.');
  assert.ok(await frame.locator('#recovery-export-btn').isVisible(), 'Corrupt save did not expose a recovery export.');
  assert.equal(await frame.evaluate(() => localStorage.getItem('pale_canopy_save_v10')), '{broken-json',
    'Corrupt original data was silently replaced.');
  await frame.locator('#world-canvas').click({ position: { x: 700, y: 500 } });
  assert.equal(await frame.evaluate(() => localStorage.getItem('pale_canopy_save_v10')), '{broken-json',
    'Autosave overwrote corrupt source data instead of preserving it.');
  const [recoveryDownload] = await Promise.all([
    page.waitForEvent('download'),
    frame.locator('#recovery-export-btn').click(),
  ]);
  assert.equal(recoveryDownload.suggestedFilename(), 'pale-canopy-recovery.json');
  await context.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const mobilePage = await mobile.newPage();
  mobilePage.on('pageerror', error => errors.push('mobile: ' + error.message));
  await mobilePage.goto(base + 'apps/pale-canopy/', { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const mobileFrame = mobilePage.frames().find(item => item.url().endsWith('/games/pale-canopy.html'));
  assert.ok(mobileFrame, 'Pale Canopy did not load on phone.');
  const dims = await mobilePage.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    frame: Math.round(document.querySelector('iframe')?.getBoundingClientRect().width || 0),
  }));
  assert.equal(dims.page, dims.viewport, 'Pale Canopy CURIOID wrapper overflows horizontally on phone.');
  assert.ok(dims.frame <= dims.viewport, 'Pale Canopy frame is wider than the phone.');
  await mobileFrame.locator('#world-canvas').tap({ position: { x: 180, y: 260 } });
  await mobileFrame.waitForFunction(() => Number(document.querySelector('#stat-sap')?.textContent || '0') > 0);
  await mobilePage.setViewportSize({ width: 844, height: 390 });
  const landscape = await mobilePage.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    pageHeight: document.documentElement.scrollHeight,
    height: document.documentElement.clientHeight,
  }));
  assert.equal(landscape.page, landscape.viewport, 'Pale Canopy wrapper overflows horizontally in phone landscape.');
  assert.ok(landscape.pageHeight <= landscape.height + 2, 'Pale Canopy wrapper forces vertical scrolling in phone landscape.');
  await mobilePage.emulateMedia({ reducedMotion: 'reduce' });
  const motion = await mobileFrame.evaluate(() => ({
    preference: matchMedia('(prefers-reduced-motion: reduce)').matches,
    transitionDuration: getComputedStyle(document.querySelector('.progress-fill')).transitionDuration,
  }));
  assert.equal(motion.preference, true, 'Pale Canopy did not receive the reduced-motion preference.');
  assert.ok(parseFloat(motion.transitionDuration) <= 0.00002,
    'Pale Canopy decorative transitions must be minimized for reduced-motion users.');
  await mobile.close();
  assert.deepEqual(errors, [], 'Pale Canopy raised browser runtime errors.');
  console.log('Pale Canopy Chromium acceptance passed: CURIOID route, harvesting, save persistence, import/reset backups, corrupt-save recovery, keyboard skill access and phone portrait/landscape interaction.');
} finally {
  await browser.close();
}
