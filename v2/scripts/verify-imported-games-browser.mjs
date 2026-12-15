import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({
  viewport: { width: 1440, height: 980 },
  acceptDownloads: true,
  serviceWorkers: 'block',
});
const pageErrors = [];
try {
  for (const [id, file, title] of [
    ['liminal-vault', 'liminal-vault.html', 'The Liminal Vault'],
    ['resonance', 'resonance.html', 'Resonance'],
    ['until-0559', 'until-0559.html', 'Until 05:59'],
    ['quiet-wing', 'quiet-wing.html', 'The Quiet Wing'],
    ['tethered-void', 'tethered-void.html', 'Tethered Void'],
    ['stillwater', 'stillwater.html', 'Stillwater'],
  ]) {
    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(id + ': ' + error.message));
    const response = await page.goto(base + 'apps/' + id + '/', { waitUntil: 'domcontentloaded' });
    assert.equal(response?.status(), 200, id + ' host route failed.');
    await page.waitForFunction(() => {
      const frame = document.querySelector('iframe');
      return Boolean(frame?.contentDocument && frame.contentDocument.readyState === 'complete');
    });
    const frame = page.frames().find(item => item.url().endsWith('/games/' + file));
    assert.ok(frame, id + ' iframe did not load the standalone game asset.');
    assert.equal(await page.locator('.game-frame-brand').textContent(), 'CURIOID.');
    assert.equal((await page.locator('.game-frame-meta h1').textContent())?.trim(), title, id + ' host title is incorrect.');
    assert.ok((await frame.title()).length > 0, id + ' frame title is missing.');
    await page.close();
  }

  const liminalPage = await context.newPage();
  liminalPage.on('pageerror', error => pageErrors.push('liminal-vault: ' + error.message));
  const injectedLiminalSave = JSON.stringify({
    loopCount: 1, anchorPerk: null, cash: 950, lockerNum: 1, rep: 150, paranoia: 0,
    inventory: [{
      id: 'boxes', uid: "bad')><img id=\"liminal-vault-injected\" src=x onerror=\"window.__liminalInjected=1\">",
      name: '<img id=\"liminal-vault-name-injected\" src=x>',
      cat: 'scrap', shape: 'box', val: 65, restVal: 120,
      desc: '<svg id=\"liminal-vault-desc-injected\" onload=\"window.__liminalInjected=2\"></svg>',
      cleaned: false, restored: false
    }],
    equipped: [{
      id: 'loupe', uid: "loupe')><svg id=\"liminal-vault-relic-injected\">",
      name: 'Injected relic', cat: 'relic', shape: 'orb', val: 520, restVal: 520,
      perk: 'free_scan', perkDesc: '<img id=\"liminal-vault-perk-injected\">',
      desc: 'Injected description', cleaned: false, restored: false
    }],
    foundPieces: [], claimedSets: [],
    contracts: [
      { id: 'win2', text: '<img id=\"liminal-vault-contract-injected\">', target: 999, prog: 1, cash: 0, rep: 0, claimed: false },
      { id: 'rest2', text: 'Injected contract', target: 1, prog: 0, cash: 0, rep: 0, claimed: false }
    ],
    tipHidden: false
  });
  await liminalPage.addInitScript(({ save }) => {
    if (location.pathname.endsWith('/games/liminal-vault.html')) {
      localStorage.setItem('liminal_vault_v3', save);
    }
  }, { save: injectedLiminalSave });
  await liminalPage.goto(base + 'apps/liminal-vault/', { waitUntil: 'domcontentloaded' });
  await liminalPage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const liminal = liminalPage.frames().find(frame => frame.url().endsWith('/games/liminal-vault.html'));
  assert.equal(await liminal.evaluate(() => localStorage.getItem('liminal_vault_v3_recovery')), injectedLiminalSave,
    'The original malformed Vault save must be preserved before safe normalization.');
  assert.equal(await liminal.evaluate(() => window.__liminalInjected || 0), 0);
  assert.equal(await liminal.locator('#liminal-vault-injected, #liminal-vault-name-injected, #liminal-vault-desc-injected, #liminal-vault-relic-injected, #liminal-vault-perk-injected, #liminal-vault-contract-injected').count(), 0,
    'Tampered Vault save fields must never create markup.');
  await liminal.locator('#tabWorkbench').click();
  assert.match(await liminal.locator('#wbGrid').textContent() || '', /Transit Cardboard Lot/);
  assert.doesNotMatch(await liminal.locator('#wbGrid').textContent() || '', /Injected/);
  assert.equal(await liminal.locator('#wbGrid [onclick]').count(), 0, 'Workbench actions must not interpolate saved IDs into inline JavaScript.');
  assert.equal(await liminal.locator('#wbGrid img, #wbGrid svg').count(), 0);
  await liminal.locator('#tabContracts').click();
  assert.match(await liminal.locator('#contractsList').textContent() || '', /Win 2 lockers at auction/);
  assert.doesNotMatch(await liminal.locator('#contractsList').textContent() || '', /Injected/);
  assert.equal(await liminal.locator('#contractsList img, #contractsList svg').count(), 0);
  await liminal.locator('#tabRelics').click();
  assert.match(await liminal.locator('#relicsGrid').textContent() || '', /Free EMF Scan on every locker/);
  assert.doesNotMatch(await liminal.locator('#relicsGrid').textContent() || '', /Injected/);
  assert.equal(await liminal.locator('#relicsGrid img, #relicsGrid svg').count(), 0);
  const normalizedLiminal = await liminal.evaluate(() => JSON.parse(localStorage.getItem('liminal_vault_v3') || '{}'));
  assert.equal(normalizedLiminal.inventory?.[0]?.name, 'Transit Cardboard Lot');
  assert.equal(normalizedLiminal.equipped?.[0]?.perkDesc, 'Free EMF Scan on every locker (+6% Paranoia)');
  assert.equal(normalizedLiminal.contracts?.[0]?.text, 'Win 2 lockers at auction');
  assert.equal(normalizedLiminal.inventory?.[0]?.uid?.includes("'"), false);
  await liminal.locator('[data-tab="auction"]').click();
  assert.equal(await liminal.locator('#btnBid150').isVisible(), false, 'The advanced bid must remain locked in locker one.');
  await liminal.locator('#btnOpen').click();
  assert.equal(await liminal.locator('#btnBid50').isVisible(), true, 'Bid controls must appear when the auction opens.');
  assert.equal(await liminal.locator('#btnBid150').isVisible(), false, 'The advanced bid must remain locked until locker two.');
  assert.equal(await liminal.locator('#bayCanvas').getAttribute('role'), 'img');
  assert.ok(await liminal.locator('#bayCanvas').getAttribute('aria-label'));
  assert.equal(await liminal.locator('#btnAudio').getAttribute('aria-pressed'), 'true');
  await liminal.locator('#btnBid50').click();
  assert.equal((await liminal.locator('#bidLeader').textContent())?.trim(), 'YOU', 'The Liminal Vault auction controls did not accept a bid.');
  const cleanStatePage = await context.newPage();
  await cleanStatePage.addInitScript(() => {
    if (location.pathname.endsWith('/games/liminal-vault.html')) localStorage.removeItem('liminal_vault_v3');
  });
  await cleanStatePage.goto(base + 'apps/liminal-vault/', { waitUntil: 'domcontentloaded' });
  await cleanStatePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const cleanStateGame = cleanStatePage.frames().find(frame => frame.url().endsWith('/games/liminal-vault.html'));
  await cleanStateGame.evaluate(() => {
    round.open = true;
    round.ended = false;
    round.leader = 'YOU';
    round.bid = 50;
    round.items = [{ ...ITEM_CATALOG[0], uid: 'array-check', cleaned: false, restored: false }];
    window.concludeAuction();
  });
  assert.equal(await cleanStateGame.evaluate(() => BASE_STATE.inventory.length), 0, 'Live inventory must not mutate the shared base-state array.');
  await cleanStateGame.locator('#btnReset').click();
  assert.equal(await cleanStateGame.evaluate(() => state.inventory.length), 0, 'Reset must create a genuinely empty inventory.');
  assert.equal(await cleanStateGame.evaluate(() => BASE_STATE.inventory.length), 0, 'Reset must leave the canonical base-state array empty.');
  await cleanStatePage.close();
  await liminalPage.close();

  const resonancePage = await context.newPage();
  resonancePage.on('pageerror', error => pageErrors.push('resonance: ' + error.message));
  await resonancePage.goto(base + 'apps/resonance/', { waitUntil: 'domcontentloaded' });
  await resonancePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  let resonance = resonancePage.frames().find(frame => frame.url().endsWith('/games/resonance.html'));
  await resonance.locator('#startBtn').click();
  assert.equal(await resonance.locator('#pitchSlider').getAttribute('aria-labelledby'), 'pitchSliderLabel');
  assert.equal(await resonance.locator('#blendSlider').getAttribute('aria-labelledby'), 'blendSliderLabel');
  assert.equal(await resonance.locator('#phaseSlider').getAttribute('aria-labelledby'), 'phaseSliderLabel');
  assert.equal(await resonance.locator('#statusBox').getAttribute('aria-live'), 'polite');
  await resonance.evaluate(() => {
    for (const [selector, value] of [['#pitchSlider', '225'], ['#blendSlider', '35'], ['#phaseSlider', '0.53']]) {
      const input = document.querySelector(selector);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const canvas = document.querySelector('#canvas');
    const rect = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      clientX: rect.left + rect.width * 0.5,
      clientY: rect.top + rect.height * 0.22,
    }));
  });
  await resonance.waitForFunction(() => document.querySelector('#stagePills .pill')?.classList.contains('solved'), null, { timeout: 10000 });
  const savedRooms = await resonance.evaluate(() => JSON.parse(localStorage.getItem('curioid_resonance_progress_v1') || '{}').solvedRooms);
  assert.deepEqual(savedRooms, [0], 'Resonance did not persist its completed first room.');
  await resonancePage.reload({ waitUntil: 'domcontentloaded' });
  await resonancePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  resonance = resonancePage.frames().find(frame => frame.url().endsWith('/games/resonance.html'));
  assert.ok((await resonance.locator('#stagePills .pill').nth(0).getAttribute('class'))?.includes('solved'), 'Resonance lost its saved solved-room state after reload.');
  assert.equal(await resonance.locator('#stagePills .pill').nth(1).isDisabled(), false, 'Resonance did not unlock the next room after reload.');
  await resonancePage.close();

  const untilPage = await context.newPage();
  untilPage.on('pageerror', error => pageErrors.push('until-0559: ' + error.message));
  const injectedUntilSave = JSON.stringify({
    loopNum: 2,
    persistedClues: [
      {
        id: 'echo_conductor',
        name: '<img id="until-0559-injected" src=x onerror="window.__until0559Injected=1">',
        clue: '<svg id="until-0559-svg-injected" onload="window.__until0559Injected=2"></svg>',
        loop: 2
      },
      { id: '<img id="unknown-figure">', name: 'Unknown', clue: 'Unknown', loop: 2 }
    ]
  });
  await untilPage.addInitScript(({ save }) => {
    if (location.pathname.endsWith('/games/until-0559.html')) {
      localStorage.setItem('until_0559_save_v2', save);
    }
  }, { save: injectedUntilSave });
  await untilPage.goto(base + 'apps/until-0559/', { waitUntil: 'domcontentloaded' });
  await untilPage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const until = untilPage.frames().find(frame => frame.url().endsWith('/games/until-0559.html'));
  const restoredClueText = await until.locator('#tab-clues').textContent() || '';
  assert.match(restoredClueText, /Conductor's Silhouette/);
  assert.match(restoredClueText, /Checks a pocket watch frozen at 05:59/);
  assert.equal(await until.locator('#tab-clues img, #tab-clues svg').count(), 0,
    'Untrusted saved clue fields must never create markup.');
  assert.equal(await until.evaluate(() => window.__until0559Injected || 0), 0);
  assert.equal(await until.evaluate(() => localStorage.getItem('until_0559_save_v2_recovery')), injectedUntilSave,
    'The original malformed save must be preserved before safe normalization.');
  await until.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal((await until.locator('#btnPause').textContent())?.trim(), 'RESUME', 'Until 05:59 did not auto-pause when the tab became hidden.');
  await until.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal((await until.locator('#btnPause').textContent())?.trim(), 'PAUSE', 'Until 05:59 did not resume after the tab became visible.');
  await until.locator('#btnPause').click();
  assert.equal((await until.locator('#btnPause').textContent())?.trim(), 'RESUME', 'Manual pause did not remain available after automatic resume.');
  assert.equal(await until.locator('#stationCanvas').getAttribute('role'), 'button');
  assert.ok(await until.locator('#stationCanvas').getAttribute('aria-label'));
  await until.locator('#btnLog').click();
  const loopSave = await until.evaluate(() => JSON.parse(localStorage.getItem('until_0559_save_v2') || '{}'));
  assert.equal(loopSave.persistedClues?.length, 2, 'Until 05:59 should preserve the known clue and save the current one.');
  assert.ok(loopSave.persistedClues.some(clue => clue.id === 'martha'));
  assert.ok(loopSave.persistedClues.some(clue => clue.id === 'echo_conductor'));
  assert.ok(loopSave.persistedClues.every(clue => !String(clue.name).includes('<') && !String(clue.clue).includes('<')));
  await until.locator('#btnWipeAll').click();
  assert.equal(await until.evaluate(() => localStorage.getItem('until_0559_save_v2')), null, 'WIPE SAVE must clear the active save.');
  assert.equal(await until.evaluate(() => localStorage.getItem('until_0559_save_v2_recovery')), null, 'WIPE SAVE must clear the recovery copy too.');
  assert.equal(await until.evaluate(() => persistentSaveBlocked), false, 'A successful wipe must re-enable safe saving.');
  await until.locator('#btnLog').click();
  const postWipeSave = await until.evaluate(() => JSON.parse(localStorage.getItem('until_0559_save_v2') || '{}'));
  assert.equal(postWipeSave.loopNum, 1);
  assert.equal(postWipeSave.persistedClues?.length, 1, 'Saving must resume after an explicit complete wipe.');
  assert.equal((await until.locator('#btnPause').textContent())?.trim(), 'RESUME');
  await untilPage.close();

  const wingPage = await context.newPage();
  wingPage.on('pageerror', error => pageErrors.push('quiet-wing: ' + error.message));
  await wingPage.goto(base + 'apps/quiet-wing/', { waitUntil: 'domcontentloaded' });
  await wingPage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const wing = wingPage.frames().find(frame => frame.url().endsWith('/games/quiet-wing.html'));
  const keyboardSlot = wing.locator('#wingGrid .slot').first();
  assert.equal(await keyboardSlot.getAttribute('role'), 'button');
  assert.ok(await keyboardSlot.getAttribute('aria-label'));
  await keyboardSlot.focus();
  await keyboardSlot.press('Enter');
  await keyboardSlot.press('Space');
  assert.equal(await wing.locator('#wingGrid .slot').first().getAttribute('aria-pressed'), 'true', 'Keyboard slot pickup was not announced.');
  await wing.locator('#wingGrid .slot').first().press('Enter');
  await wing.locator('#btnResetWing').click();
  await wing.locator('#btnSound').click();
  for (const slot of [3, 8, 4, 5]) await wing.locator('#wingGrid .slot').nth(slot).click();
  assert.equal((await wing.locator('#hudStability').textContent())?.trim(), '85%', 'A correct-but-not-perfect layout should receive a meaningful grade.');
  assert.equal(await wing.locator('#btnNextWing').isDisabled(), false, 'A stable, conflict-free layout should seal without requiring perfection.');
  await wing.locator('#btnNextWing').click();
  assert.equal((await wing.locator('#hudSealed').textContent())?.trim(), '1/4');
  let wingSave = await wing.evaluate(() => JSON.parse(localStorage.getItem('quiet_wing_v2_save') || '{}'));
  assert.equal(wingSave.w1, 85, 'The Quiet Wing should save its real stability grade.');
  await wing.locator('#wingNav button').first().click();
  for (const slot of [0, 8, 3, 5]) await wing.locator('#wingGrid .slot').nth(slot).click();
  assert.equal((await wing.locator('#hudStability').textContent())?.trim(), '100%');
  await wing.locator('#btnNextWing').click();
  wingSave = await wing.evaluate(() => JSON.parse(localStorage.getItem('quiet_wing_v2_save') || '{}'));
  assert.equal(wingSave.w1, 100, 'A perfect Quiet Wing layout should still score 100.');
  await wingPage.close();

  const importedMobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  for (const [id, file] of [
    ['liminal-vault', 'liminal-vault.html'],
    ['resonance', 'resonance.html'],
    ['until-0559', 'until-0559.html'],
    ['quiet-wing', 'quiet-wing.html'],
    ['tethered-void', 'tethered-void.html'],
    ['stillwater', 'stillwater.html'],
  ]) {
    const mobileGamePage = await importedMobileContext.newPage();
    mobileGamePage.on('pageerror', error => pageErrors.push(id + '-mobile: ' + error.message));
    await mobileGamePage.goto(base + 'apps/' + id + '/', { waitUntil: 'domcontentloaded' });
    await mobileGamePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
    const mobileFrame = mobileGamePage.frames().find(frame => frame.url().endsWith('/games/' + file));
    assert.ok(mobileFrame, id + ' did not load inside the mobile CURIOID route.');
    const dimensions = await mobileGamePage.evaluate(() => {
      const frame = document.querySelector('iframe');
      const inner = frame?.contentDocument;
      return {
        viewport: document.documentElement.clientWidth,
        page: document.documentElement.scrollWidth,
        frameWidth: Math.round(frame?.getBoundingClientRect().width || 0),
        innerViewport: inner?.documentElement?.clientWidth || 0,
        innerPage: inner?.documentElement?.scrollWidth || 0,
      };
    });
    assert.equal(dimensions.page, dimensions.viewport, id + ' host page overflows horizontally on phone.');
    assert.ok(dimensions.frameWidth <= dimensions.viewport, id + ' game frame exceeds the phone width.');
    assert.ok(dimensions.innerPage <= dimensions.innerViewport + 2, id + ' game content overflows horizontally inside its frame.');

    if (id === 'liminal-vault') {
      await mobileFrame.locator('#btnOpen').tap();
      await mobileFrame.locator('#btnBid50').tap();
      assert.equal((await mobileFrame.locator('#bidLeader').textContent())?.trim(), 'YOU');
    } else if (id === 'resonance') {
      await mobileFrame.locator('#startBtn').tap();
      await mobileFrame.evaluate(() => {
        for (const [selector, value] of [['#pitchSlider', '225'], ['#blendSlider', '35'], ['#phaseSlider', '0.53']]) {
          const input = document.querySelector(selector);
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      const stage = mobileFrame.locator('#canvas');
      const size = await stage.boundingBox();
      await stage.tap({ position: { x: size.width * 0.5, y: size.height * 0.22 } });
      await mobileFrame.waitForFunction(() => document.querySelector('#stagePills .pill')?.classList.contains('solved'), null, { timeout: 10000 });
      assert.equal(await mobileFrame.locator('#pitchSlider').getAttribute('aria-labelledby'), 'pitchSliderLabel');
    } else if (id === 'until-0559') {
      await mobileFrame.locator('#btnLog').tap();
      const persistent = await mobileFrame.evaluate(() => JSON.parse(localStorage.getItem('until_0559_save_v2') || '{}'));
      assert.equal(persistent.persistedClues?.length, 1, 'Until 05:59 touch action did not save its clue.');
      await mobileFrame.locator('#stationCanvas').press('Enter');
      assert.ok(await mobileFrame.locator('#arrName').textContent());
    } else if (id === 'quiet-wing') {
      const slot = mobileFrame.locator('#wingGrid .slot').first();
      assert.equal(await slot.getAttribute('role'), 'button');
      assert.ok(await slot.getAttribute('aria-label'));
      await slot.tap();
      await mobileFrame.locator('#wingGrid .slot').first().tap();
      await mobileFrame.locator('#btnReturnCart').tap();
      for (const index of [0, 8, 3, 5]) await mobileFrame.locator('#wingGrid .slot').nth(index).tap();
      await mobileFrame.locator('#btnNextWing').tap();
      assert.equal((await mobileFrame.locator('#hudSealed').textContent())?.trim(), '1/4');
    } else if (id === 'stillwater') {
      await mobileFrame.locator('#startBtn').tap();
      await mobileFrame.locator('#startModal').waitFor({ state: 'hidden' });
      await mobileFrame.locator('.wave-btn[data-wave="1"]').tap();
      assert.equal(await mobileFrame.locator('.wave-btn[data-wave="1"]').getAttribute('aria-pressed'), 'true');
      await mobileFrame.locator('body').tap({ position: { x: 180, y: 420 } });
      await mobileFrame.waitForFunction(() => window.StillwaterDiagnostics?.getSnapshot().pulsesSent > 0, null, { timeout: 8000 });
      await mobileFrame.locator('#pauseBtn').tap();
      await mobileFrame.locator('#pauseModal').waitFor({ state: 'visible' });
      await mobileFrame.locator('#resumeBtn').tap();
      await mobileFrame.locator('#pauseModal').waitFor({ state: 'hidden' });
    } else {
      await mobileFrame.locator('#ov-prompt').tap();
      await mobileFrame.locator('#overlay').waitFor({ state: 'hidden' });
      await mobileFrame.locator('[data-control="left"]').tap();
      assert.equal(await mobileFrame.locator('[data-control="left"]').getAttribute('aria-pressed'), 'false');
    }
    await mobileGamePage.setViewportSize({ width: 844, height: 390 });
    const landscape = await mobileGamePage.evaluate(() => {
      const frame = document.querySelector('.game-frame-window');
      return {
        viewport: document.documentElement.clientWidth,
        page: document.documentElement.scrollWidth,
        viewportHeight: document.documentElement.clientHeight,
        pageHeight: document.documentElement.scrollHeight,
        frameHeight: Math.round(frame?.getBoundingClientRect().height || 0),
      };
    });
    assert.equal(landscape.page, landscape.viewport, id + ' host page overflows horizontally in phone landscape.');
    assert.ok(landscape.pageHeight <= landscape.viewportHeight + 2, id + ' host page forces vertical scrolling in phone landscape.');
    assert.ok(landscape.frameHeight >= 220, id + ' game viewport becomes too short in phone landscape.');
    if (id === 'resonance') {
      assert.equal(await mobileFrame.locator('#canvas').getAttribute('role'), 'group');
      assert.ok(await mobileFrame.locator('#canvas').getAttribute('aria-label'));
    }
    await mobileGamePage.close();
  }
  await importedMobileContext.close();

  const voidPage = await context.newPage();
  voidPage.on('pageerror', error => pageErrors.push('tethered-void: ' + error.message));
  await voidPage.goto(base + 'apps/tethered-void/', { waitUntil: 'domcontentloaded' });
  await voidPage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const tetheredVoid = voidPage.frames().find(frame => frame.url().endsWith('/games/tethered-void.html'));
  assert.ok(tetheredVoid, 'Tethered Void did not load its game asset.');
  assert.equal((await tetheredVoid.title()), 'Tethered Void | Uncanny Grappling Platformer');
  await tetheredVoid.locator('#ov-prompt').click();
  await tetheredVoid.locator('#overlay').waitFor({ state: 'hidden' });
  assert.equal((await tetheredVoid.locator('#hud-depth').textContent())?.trim(), 'DEPTH 01');
  await tetheredVoid.locator('#hud-sound').click();
  assert.equal(await tetheredVoid.locator('#hud-sound').getAttribute('aria-pressed'), 'true', 'Tethered Void did not mute audio.');
  assert.equal((await tetheredVoid.locator('#hud-sound').textContent())?.trim(), 'SOUND OFF');
  await tetheredVoid.locator('#hud-sound').click();
  assert.equal(await tetheredVoid.locator('#hud-sound').getAttribute('aria-pressed'), 'false', 'Tethered Void did not restore audio.');
  await tetheredVoid.locator('#shell').press('Enter');
  await tetheredVoid.locator('#ov-title').waitFor({ state: 'visible' });
  assert.equal((await tetheredVoid.locator('#ov-title').textContent())?.trim(), 'SUSPENDED IN THE VOID');
  assert.match((await tetheredVoid.locator('#ov-sub').textContent()) || '', /Depth 01\s+\|\s+STILL FLUORESCENT/);
  await tetheredVoid.locator('#shell').press('Enter');
  await tetheredVoid.locator('#overlay').waitFor({ state: 'hidden' });
  await voidPage.close();

  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const mobilePage = await mobileContext.newPage();
  mobilePage.on('pageerror', error => pageErrors.push('tethered-void-mobile: ' + error.message));
  await mobilePage.goto(base + 'apps/tethered-void/', { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  const mobileVoid = mobilePage.frames().find(frame => frame.url().endsWith('/games/tethered-void.html'));
  assert.ok(mobileVoid, 'Tethered Void did not load on the mobile route.');
  assert.equal(await mobileVoid.evaluate(() => matchMedia('(pointer: coarse)').matches), true, 'Mobile browser did not expose a coarse pointer.');
  assert.ok(await mobileVoid.locator('#touch-controls').isVisible(), 'Tethered Void touch controls are not visible on mobile.');
  await mobileVoid.locator('#ov-prompt').tap();
  await mobileVoid.locator('#overlay').waitFor({ state: 'hidden' });
  const leftTouch = mobileVoid.locator('[data-control="left"]');
  await leftTouch.dispatchEvent('pointerdown', { pointerId: 71, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1, clientX: 20, clientY: 20 });
  assert.equal(await leftTouch.getAttribute('aria-pressed'), 'true', 'Touch movement press was not reflected accessibly.');
  await leftTouch.dispatchEvent('pointerup', { pointerId: 71, pointerType: 'touch', isPrimary: true, button: 0, buttons: 0, clientX: 20, clientY: 20 });
  assert.equal(await leftTouch.getAttribute('aria-pressed'), 'false', 'Touch movement did not release.');
  const touchCanvas = mobileVoid.locator('#game');
  await touchCanvas.dispatchEvent('pointerdown', { pointerId: 72, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1, clientX: 190, clientY: 140 });
  await touchCanvas.dispatchEvent('pointermove', { pointerId: 72, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1, clientX: 210, clientY: 130 });
  await touchCanvas.dispatchEvent('pointerup', { pointerId: 72, pointerType: 'touch', isPrimary: true, button: 0, buttons: 0, clientX: 210, clientY: 130 });
  await mobileVoid.locator('[data-control="pause"]').click();
  await mobileVoid.locator('#ov-title').waitFor({ state: 'visible' });
  assert.equal((await mobileVoid.locator('#ov-title').textContent())?.trim(), 'SUSPENDED IN THE VOID', 'Touch pause control did not pause the game.');
  await mobileContext.close();

  assert.deepEqual(pageErrors, [], 'Imported games raised browser errors.');
  console.log('Imported-games Chromium acceptance passed: six routes load; existing save owners stay intact; graded Quiet Wing, near-target Resonance and Stillwater mobile controls are exercised.');
} finally {
  await context.close();
  await browser.close();
}
