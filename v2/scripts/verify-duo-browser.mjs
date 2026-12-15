import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_PREVIEW_URL || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const route = base + 'apps/duo/';
const legacy = base + 'duo.html';
const browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const failedAssets = [];
const context = await browser.newContext({
  viewport: { width: 1440, height: 980 },
  acceptDownloads: true,
  serviceWorkers: 'block',
});
try {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && /\/apps\/audio\/vocal-lexicon\.js|\/data\/audio\/vocal-lexicon-data\.json/.test(response.url())) {
      failedAssets.push(response.status() + ' ' + response.url());
    }
  });
  const home = await page.goto(base, { waitUntil: 'domcontentloaded' });
  assert.equal(home?.status(), 200, 'The CURIOID preview origin is unavailable.');
  const legacyProfile = {
    name: 'Migration Pilot',
    friend: 'Friend Pilot',
    bot: 'expert',
    soundPreferenceSet: true,
    muted: false,
    animations: false,
    volume: 0.31,
    sort: 'wins',
    played: 23,
    wins: 11,
    mode: 'bot',
    favorite: ['chess', 'memory-crew'],
    recent: ['chess', 'memory-crew'],
    history: [
      {
        gameId: 'memory-crew', title: 'Legacy Memory Crew result', variant: 'coop',
        mode: 'local', result: 'win', winner: 1, role: 1, seed: 101,
        at: Date.now() - 60000, actions: [],
      },
      {
        gameId: 'chess', title: 'Legacy Chess result', variant: 'versus',
        mode: 'bot', result: 'loss', winner: 2, role: 1, seed: 102,
        at: Date.now() - 30000, actions: [],
      },
      {
        gameId: 'nim', mode: 'local', result: 'win', winner: 1, role: 1, seed: 103,
        at: Date.now() - 15000,
        actions: [{ moveNo: 1, player: 1, move: { pile: 0, removed: 1 } }],
      },
    ],
    gameStats: {
      'memory-crew': { played: 4, wins: 2, losses: 1, draws: 1, rating: 1300, ratedGames: 4, ratingPeak: 1350, lastBotDifficulty: 'hard' },
      'memory-duel': { played: 3, wins: 1, losses: 2, draws: 0, rating: 1250, ratedGames: 3, ratingPeak: 1280, lastBotDifficulty: 'normal' },
      chess: { played: 10, wins: 6, losses: 3, draws: 1, rating: 1450, ratedGames: 8, ratingPeak: 1510, lastBotDifficulty: 'expert' },
    },
    savedMatch: {
      v: 1, gameId: 'chess', variant: 'versus', seed: 707, mode: 'local',
      snapshot: { turn: 1, board: [] }, savedAt: Date.now() - 10000, actionCount: 4,
    },
    series: {
      kind: 'best-of', gameId: 'chess', bestOf: 3, target: 2, mode: 'bot',
      score: { p1: 1, p2: 0 }, draws: 0, completedGames: 1, round: 2,
      status: 'active', winner: null, createdAt: 1700000000000,
    },
    arcadeNight: {
      kind: 'arcade-night',
      gameIds: ['chess', 'checkers', 'nim', 'tic-tac-toe', 'connect-4'],
      mode: 'bot', index: 1, results: [{ gameId: 'chess', winner: 1 }],
      score: { p1: 1, p2: 0, draws: 0 }, status: 'active', createdAt: 1700000000000,
    },
    challenge: {
      streak: 3, best: 4, wins: 5, lastWinDay: '2026-12-13',
      records: { '2026-12-13': { attempts: 2, completed: true, result: 'win' } },
    },
  };
  const legacyRaw = JSON.stringify(legacyProfile);
  await page.evaluate(raw => localStorage.setItem('duo-ultra-v2', raw), legacyRaw);

  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The new top-level DUO 2.1 route must return HTTP 200.');
  await page.waitForFunction(() => window.DUO?.games?.length === 78 && document.querySelectorAll('#catalog .game-card').length === 78, null, { timeout: 30000 });
  await page.waitForFunction(() =>
    document.querySelector('#qaModal') && document.querySelector('#qaReport'),
    null,
    { timeout: 10000 }
  );
  const qaStyleState = await page.evaluate(() => {
    const backdrop = document.querySelector('#qaModal');
    const report = document.querySelector('#qaReport');
    const backdropStyle = getComputedStyle(backdrop);
    const reportStyle = getComputedStyle(report);
    return {
      bodyMargin: getComputedStyle(document.body).margin,
      backdropPosition: backdropStyle.position,
      backdropDisplay: backdropStyle.display,
      reportWhiteSpace: reportStyle.whiteSpace,
      reportOverflowWrap: reportStyle.overflowWrap,
      stylesheets: [...document.querySelectorAll('link[rel="stylesheet"]')].map(link => ({
        href: link.href,
        loaded: Boolean(link.sheet),
        integrity: link.integrity,
      })).filter(link => /duo-2\.1-/.test(link.href) || link.href.includes('curioid-ui-foundation.css')),
      styleSheetCount: document.styleSheets.length,
    };
  });
  assert.equal(qaStyleState.stylesheets.length, 3, JSON.stringify(qaStyleState));
  assert.ok(qaStyleState.stylesheets.every(sheet => sheet.loaded), JSON.stringify(qaStyleState));
  assert.equal(qaStyleState.bodyMargin, '0px', JSON.stringify(qaStyleState));
  assert.equal(qaStyleState.backdropPosition, 'fixed', JSON.stringify(qaStyleState));
  assert.equal(qaStyleState.backdropDisplay, 'none', JSON.stringify(qaStyleState));
  assert.equal(qaStyleState.reportWhiteSpace, 'pre-wrap', JSON.stringify(qaStyleState));
  assert.equal(qaStyleState.reportOverflowWrap, 'break-word', 'The shared foundation intentionally applies overflow-wrap:break-word!important across the document: ' + JSON.stringify(qaStyleState));
  assert.deepEqual(failedAssets, [], 'DUO assets failed to load: ' + JSON.stringify(failedAssets));
  assert.deepEqual(
    await page.evaluate(() => [...document.styleSheets]
      .map(sheet => sheet.href || '')
      .filter(href => href.includes('duo-2.1-') || href.includes('curioid-ui-foundation.css'))),
    [
      new URL('../../assets/duo-2.1-base.css', route).href,
      new URL('../../assets/curioid-ui-foundation.css', route).href,
      new URL('../../assets/duo-2.1-overrides.css', route).href,
    ],
    'The migrated DUO route must load its ordered, integrity-pinned stylesheets.'
  );

  assert.equal(await page.locator('#gameCount').textContent(), '78 games');
  assert.equal(await page.locator('iframe').count(), 0, 'DUO must own its own top-level browsing context.');
  assert.equal(await page.locator('#botLevel').inputValue(), 'expert', 'The existing DUO bot preference was not migrated.');
  await page.waitForFunction(() => {
    try {
      const profile = JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}');
      return profile.gameStats?.['memory-duel']?.played === 7
        && profile.history?.some(item => item.gameId === 'memory-duel')
        && profile.savedMatch?.gameId === 'chess'
        && profile.series?.kind === 'best-of'
        && profile.arcadeNight?.kind === 'arcade-night'
        && profile.challenge?.records?.['2026-12-13']?.completed === true;
    } catch { return false; }
  }, null, { timeout: 10000 });

  const afterMigration = await page.evaluate(() => ({
    old: localStorage.getItem('duo-ultra-v2'),
    current: JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}'),
    gameIds: window.DUO.games.map(game => game.id),
    invite: window.DUO.inviteUrl(),
  }));
  assert.equal(afterMigration.old, legacyRaw, 'The legacy DUO save must remain unchanged after import.');
  assert.equal(afterMigration.current.name, 'migrationpilot', 'The imported username must follow DUO safeName normalization.');
  assert.equal(afterMigration.current.bot, 'expert');
  assert.equal(afterMigration.current.friend, 'friendpilot');
  assert.equal(afterMigration.current.soundPreferenceSet, true);
  assert.equal(afterMigration.current.muted, false);
  assert.equal(afterMigration.current.animations, false);
  assert.equal(afterMigration.current.volume, 0.31);
  assert.equal(afterMigration.current.sort, 'wins');
  assert.equal(afterMigration.current.played, 23);
  assert.equal(afterMigration.current.wins, 11);
  assert.equal(afterMigration.current.favorite[0], 'chess');
  assert.ok(afterMigration.current.favorite.includes('memory-duel'), 'The legacy memory-crew favorite was not canonicalized.');
  assert.ok(afterMigration.current.recent.includes('memory-duel'), 'The legacy memory-crew recent item was not canonicalized.');
  assert.deepEqual(afterMigration.current.gameStats['memory-duel'], {
    played: 7, wins: 3, losses: 3, draws: 1, rating: 1300,
    ratedGames: 7, ratingPeak: 1350, lastBotDifficulty: 'normal',
  }, 'Game statistics from legacy aliases must merge without losing results.');
  assert.deepEqual(afterMigration.current.gameStats.chess, {
    played: 10, wins: 6, losses: 3, draws: 1, rating: 1450,
    ratedGames: 8, ratingPeak: 1510, lastBotDifficulty: 'expert',
  });
  const memoryHistory = afterMigration.current.history.find(item => item.gameId === 'memory-duel');
  assert.ok(memoryHistory, 'Legacy game history was not retained under the canonical ID.');
  assert.equal(memoryHistory.variant, 'coop');
  assert.equal(memoryHistory.result, 'win');
  assert.equal(memoryHistory.replayUnavailable, true, 'A metadata-only legacy result must not become a fabricated replay.');
  const legacyActionHistory = afterMigration.current.history.find(item => item.gameId === 'nim');
  assert.ok(legacyActionHistory, 'A legacy action-log result must remain in match history.');
  assert.equal(legacyActionHistory.result, 'win', 'Historical result metadata must survive a non-current action-log format.');
  assert.equal(legacyActionHistory.replayUnavailable, true,
    'Legacy move/player logs without current ply/actor/action fields must never be treated as replayable.');
  assert.deepEqual(legacyActionHistory.actions, [],
    'Unsupported legacy actions must be excluded from replay rather than transformed into invented moves.');
  assert.equal(afterMigration.current.savedMatch?.gameId, 'chess');
  assert.equal(afterMigration.current.savedMatch?.variant, 'versus');
  assert.equal(afterMigration.current.savedMatch?.snapshot?.turn, 1);
  assert.equal(afterMigration.current.savedMatch?.actionCount, 4);
  assert.equal(await page.locator('#myName').inputValue(), 'migrationpilot');
  assert.equal(await page.locator('#friendName').inputValue(), 'friendpilot');
  assert.equal(await page.locator('#soundBtn').textContent(), 'ON');
  assert.equal(await page.locator('#soundBtn').getAttribute('aria-checked'), 'true');
  assert.equal(await page.locator('#motionBtn').textContent(), 'MOTION OFF');
  assert.equal(await page.locator('#motionBtn').getAttribute('aria-checked'), 'false');
  assert.equal(await page.locator('#volumeRange').inputValue(), '31');
  assert.equal(await page.locator('#volumeValue').textContent(), '31%');
  assert.equal(await page.locator('#gameSort').inputValue(), 'wins');

  const rejectedSavedMatch = structuredClone(afterMigration.current.savedMatch);
  await page.evaluate(() => window.DUO.resumeSavedMatch());
  await page.waitForFunction(
    () => document.querySelector('#toast')?.textContent?.includes('Saved match preserved for recovery'),
    null,
    { timeout: 15000 },
  );
  const rejectedResumeRecovery = await page.evaluate(() => ({
    profile: JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}'),
    resumeHidden: document.querySelector('#resumeBtn')?.hidden,
    lobbyDisplay: getComputedStyle(document.querySelector('#lobby')).display,
    stageDisplay: getComputedStyle(document.querySelector('#stage')).display,
    activeGame: window.DUO?.state?.activeGame ?? null,
    legacyRaw: localStorage.getItem('duo-ultra-v2'),
  }));
  assert.deepEqual(rejectedResumeRecovery.profile.savedMatch, rejectedSavedMatch,
    'A structurally valid but game-invalid snapshot must remain available for recovery after a rejected resume.');
  assert.equal(rejectedResumeRecovery.resumeHidden, false,
    'The preserved saved match must remain available from the DUO resume control.');
  assert.notEqual(rejectedResumeRecovery.lobbyDisplay, 'none',
    'A rejected resume must return to the game lobby.');
  assert.equal(rejectedResumeRecovery.stageDisplay, 'none',
    'A rejected resume must not leave the failed game mounted.');
  assert.equal(rejectedResumeRecovery.activeGame, null,
    'A rejected resume must clear the failed game instance without clearing its saved match.');
  assert.equal(rejectedResumeRecovery.legacyRaw, legacyRaw,
    'Rejected resume recovery must leave the legacy profile source untouched.');

  // Exercise an actual post-move save across a browser restart and resume.
  // This uses only the synthetic profile and never touches visitor-owned files.
  await page.evaluate(() => window.DUO.setMode('local'));
  assert.equal(await page.evaluate(() => window.DUO.openGame('nim', { seed: 808 })), true,
    'The synthetic Nim save fixture must mount in same-screen mode.');
  const moveResult = await page.evaluate(() => {
    const api = window.__DUO_TEST__?.activeInstance;
    const actor = api?.firstPlayer;
    const accepted = window.__DUO_TEST__?.applyAction({ pile: 0, take: 1 }, actor);
    return {
      actor,
      accepted,
      gameId: window.DUO?.state?.activeGame || null,
      playMode: window.DUO?.state?.mode || null,
      actionCount: api?.actionCount ?? null,
      liveSnapshot: api?.getSnapshot?.() ?? null,
      legacyRaw: localStorage.getItem('duo-ultra-v2'),
    };
  });
  assert.equal(moveResult.accepted, true, 'A legal post-move Nim action must be accepted.');
  assert.equal(moveResult.gameId, 'nim', 'The synthetic Nim fixture must keep Nim active while saving.');
  assert.equal(moveResult.playMode, 'local', 'The synthetic Nim fixture must use same-screen mode.');
  assert.equal(moveResult.actionCount, 1, 'The legal Nim move must increment its action count.');
  assert.deepEqual(moveResult.liveSnapshot, {
    piles: [2, 4, 5],
    turn: 3 - moveResult.actor,
    over: false,
    moveNo: 1,
    tokensTaken: 1,
  }, 'The live Nim game must reflect the legal move before persistence is checked.');
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch;
    return saved?.gameId === 'nim'
      && saved?.mode === 'local'
      && saved?.actionCount === 1
      && saved?.snapshot?.moveNo === 1;
  }, null, { timeout: 10000 });
  const playedSnapshot = {
    actor: moveResult.actor,
    accepted: moveResult.accepted,
    savedMatch: await page.evaluate(() =>
      JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch
    ),
    legacyRaw: moveResult.legacyRaw,
  };
  assert.deepEqual(playedSnapshot.savedMatch?.snapshot, {
    piles: [2, 4, 5],
    turn: 3 - playedSnapshot.actor,
    over: false,
    moveNo: 1,
    tokensTaken: 1,
  }, 'The profile must store the exact post-action game position, not the initial board.');

  const snapshotValidation = await page.evaluate(() => {
    const api = window.__DUO_TEST__.activeInstance;
    const valid = structuredClone(window.__DUO_TEST__.savedMatch.snapshot);
    const roundTrip = api.applySnapshot(valid);
    const afterRoundTrip = api.getSnapshot();
    const rejected = api.applySnapshot({ ...valid, piles: [1, 4, 5] });
    return { roundTrip, afterRoundTrip, rejected, afterRejected: api.getSnapshot() };
  });
  assert.equal(snapshotValidation.roundTrip, true,
    'The game must accept and restore a valid mid-match snapshot.');
  assert.deepEqual(snapshotValidation.afterRoundTrip, playedSnapshot.savedMatch.snapshot,
    'A valid mid-match snapshot must round-trip exactly.');
  assert.equal(snapshotValidation.rejected, false,
    'The game must reject a snapshot whose remaining-token accounting is inconsistent.');
  assert.deepEqual(snapshotValidation.afterRejected, playedSnapshot.savedMatch.snapshot,
    'Rejecting a malformed mid-match snapshot must leave the live game state untouched.');
  assert.equal(playedSnapshot.savedMatch?.gameId, 'nim');
  assert.equal(playedSnapshot.savedMatch?.mode, 'local');
  assert.equal(playedSnapshot.savedMatch?.actionCount, 1);
  assert.equal(playedSnapshot.legacyRaw, legacyRaw,
    'The post-action save must not alter the original legacy profile bytes.');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.DUO?.games?.length === 78
    && window.DUO?.state?.hasSavedMatch === true, null, { timeout: 15000 });
  const persistedSnapshot = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch
  );
  assert.deepEqual(persistedSnapshot, playedSnapshot.savedMatch,
    'A page reload must preserve the exact post-action DUO snapshot and metadata.');
  assert.equal(await page.evaluate(() => window.DUO.resumeSavedMatch()), undefined);
  await page.waitForFunction(() => window.DUO?.state?.activeGame === 'nim'
    && window.__DUO_TEST__?.activeInstance?.getSnapshot?.()?.moveNo === 1,
    null, { timeout: 15000 });
  const resumedSnapshot = await page.evaluate(() => ({
    game: window.DUO.state.activeGame,
    snapshot: window.__DUO_TEST__.activeInstance.getSnapshot(),
    savedMatch: window.__DUO_TEST__.savedMatch,
    legacyRaw: localStorage.getItem('duo-ultra-v2'),
  }));
  assert.equal(resumedSnapshot.game, 'nim');
  assert.deepEqual(resumedSnapshot.snapshot, playedSnapshot.savedMatch.snapshot,
    'Resuming after reload must restore the exact post-action position.');
  assert.equal(resumedSnapshot.savedMatch?.gameId, playedSnapshot.savedMatch.gameId);
  assert.equal(resumedSnapshot.savedMatch?.mode, playedSnapshot.savedMatch.mode);
  assert.equal(resumedSnapshot.savedMatch?.seed, playedSnapshot.savedMatch.seed);
  assert.deepEqual(resumedSnapshot.savedMatch?.snapshot, playedSnapshot.savedMatch.snapshot);
  assert.equal(resumedSnapshot.savedMatch?.actionCount, playedSnapshot.savedMatch.actionCount);
  assert.ok(resumedSnapshot.savedMatch?.savedAt >= playedSnapshot.savedMatch.savedAt,
    'Successful resume may refresh the save timestamp, but must not lose the saved position.');
  assert.equal(resumedSnapshot.legacyRaw, legacyRaw,
    'Post-action persistence and resume must leave the original legacy profile unchanged.');
  await page.evaluate(() => window.DUO.backToHub());

  // Exercise the distinct save/snapshot schemas beyond Nim: flat boards,
  // gravity boards, chess state and Go's repetition/scoring metadata.
  const snapshotFixtures = [
    { gameId: 'tic-tac-toe', seed: 901 },
    { gameId: 'connect-4', seed: 902 },
    { gameId: 'chess', seed: 903 },
    { gameId: 'go', seed: 904 },
  ];
  for (const fixture of snapshotFixtures) {
    const started = await page.evaluate(async ({ gameId, seed }) => {
      window.DUO.setMode('local');
      const opened = await window.DUO.openGame(gameId, { seed });
      const api = window.__DUO_TEST__?.activeInstance;
      if (!opened || !api) return { opened, missingInstance: true };
      const actor = api.firstPlayer;
      const initialSnapshot = api.getSnapshot();
      const action = gameId === 'tic-tac-toe'
        ? { i: 0 }
        : gameId === 'connect-4'
          ? { c: 3 }
          : gameId === 'chess'
            ? (actor === 1 ? { from: 52, to: 36 } : { from: 12, to: 28 })
            : { x: 4, y: 4 };
      const accepted = window.__DUO_TEST__.applyAction(action, actor);
      const liveSnapshot = api.getSnapshot();
      const invalidSnapshot = structuredClone(liveSnapshot);
      if (gameId === 'tic-tac-toe') invalidSnapshot.b[0] = 3;
      else if (gameId === 'connect-4') invalidSnapshot.b[0][0] = 1;
      else if (gameId === 'chess') invalidSnapshot.board[0] = 'wZ';
      else invalidSnapshot.board.pop();
      const invalidAccepted = api.applySnapshot(invalidSnapshot);
      return {
        opened,
        actor,
        accepted,
        actionCount: api.actionCount,
        initialSnapshot,
        liveSnapshot,
        invalidAccepted,
        afterInvalid: api.getSnapshot(),
        legacyRaw: localStorage.getItem('duo-ultra-v2'),
      };
    }, fixture);
    assert.equal(started.opened, true, fixture.gameId + ' must mount for its persistence fixture.');
    assert.notEqual(started.missingInstance, true, fixture.gameId + ' did not expose its game instance.');
    assert.equal(started.accepted, true, fixture.gameId + ' must accept its legal seeded first move.');
    assert.equal(started.actionCount, 1, fixture.gameId + ' must record exactly one action.');
    assert.notDeepEqual(started.liveSnapshot, started.initialSnapshot,
      fixture.gameId + ' must produce a genuinely changed post-action snapshot.');
    assert.notEqual(started.invalidAccepted, true,
      fixture.gameId + ' must reject its game-specific malformed snapshot.');
    assert.deepEqual(started.afterInvalid, started.liveSnapshot,
      fixture.gameId + ' must leave the live position unchanged after rejecting malformed snapshot data.');
    assert.equal(started.legacyRaw, legacyRaw,
      fixture.gameId + ' must not alter the original legacy profile bytes.');

    await page.waitForFunction(gameId => {
      try {
        const saved = JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch;
        return saved?.gameId === gameId && saved?.mode === 'local' && saved?.actionCount === 1;
      } catch { return false; }
    }, fixture.gameId, { timeout: 10000 });
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch
    );
    assert.equal(saved.gameId, fixture.gameId);
    assert.deepEqual(saved.snapshot, started.liveSnapshot,
      fixture.gameId + ' must persist its exact post-action game-specific snapshot.');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(gameId => window.DUO?.games?.length === 78
      && window.DUO?.state?.hasSavedMatch === true
      && JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch?.gameId === gameId,
    fixture.gameId, { timeout: 15000 });
    const afterReload = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch
    );
    assert.deepEqual(afterReload, saved,
      fixture.gameId + ' must preserve its exact snapshot envelope and metadata across reload.');

    const resumed = await page.evaluate(async gameId => {
      await window.DUO.resumeSavedMatch();
      const instance = window.__DUO_TEST__?.activeInstance;
      return {
        gameId: window.DUO?.state?.activeGame ?? null,
        state: window.DUO?.state ?? null,
        instance: instance ? {
          actionCount: instance.actionCount,
          snapshot: instance.getSnapshot?.() ?? null,
          hasApplySnapshot: typeof instance.applySnapshot === 'function',
        } : null,
        savedMatch: JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch ?? null,
        toast: document.querySelector('#toast')?.textContent ?? null,
        legacyRaw: localStorage.getItem('duo-ultra-v2'),
      };
    }, fixture.gameId);
    assert.equal(resumed.gameId, fixture.gameId,
      fixture.gameId + ' resume must activate the saved game. Diagnostic: ' + JSON.stringify(resumed));
    assert.equal(resumed.instance?.actionCount, 1,
      fixture.gameId + ' resume must restore the action count. Diagnostic: ' + JSON.stringify(resumed));
    assert.equal(resumed.gameId, fixture.gameId);
    assert.deepEqual(resumed.instance?.snapshot, saved.snapshot,
      fixture.gameId + ' must reconstruct the exact post-action position after resume.');
    assert.equal(resumed.instance?.actionCount, saved.actionCount);
    assert.equal(resumed.legacyRaw, legacyRaw,
      fixture.gameId + ' resume must leave the original legacy profile bytes unchanged.');
    await page.evaluate(() => window.DUO.backToHub());
  }

  assert.deepEqual(afterMigration.current.series, {
    kind: 'best-of', gameId: 'chess', bestOf: 3, target: 2, mode: 'bot',
    score: { p1: 1, p2: 0 }, draws: 0, completedGames: 1, round: 2,
    status: 'active', winner: null, createdAt: 1700000000000,
  });
  assert.deepEqual(afterMigration.current.arcadeNight, {
    kind: 'arcade-night',
    gameIds: ['chess', 'checkers', 'nim', 'tic-tac-toe', 'connect-4'],
    mode: 'bot', index: 1, results: [{ gameId: 'chess', winner: 1 }],
    score: { p1: 1, p2: 0, draws: 0 }, status: 'active', createdAt: 1700000000000,
  });
  assert.deepEqual(afterMigration.current.challenge, {
    streak: 3, best: 4, wins: 5, lastWinDay: '2026-12-13',
    records: { '2026-12-13': { attempts: 2, completed: true, result: 'win' } },
  });
  assert.equal(new Set(afterMigration.gameIds).size, 78);
  assert.match(afterMigration.invite, /\/apps\/duo\/\?join=/, 'Online invites must resolve to the migrated DUO route.');

  assert.equal(await page.evaluate(() => window.DUO.setBotDifficulty('normal')), true);
  await page.waitForFunction(() => {
    try { return JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').bot === 'normal'; }
    catch { return false; }
  }, null, { timeout: 10000 });
  const newProfileRaw = await page.evaluate(() => localStorage.getItem('curioid-duo-profile-v1'));
  await page.goto(legacy, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.DUO?.games?.length === 78);
  assert.equal(await page.locator('#botLevel').inputValue(), 'normal', 'The original duo.html route must share the same local profile owner.');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-duo-profile-v1')), newProfileRaw);
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.DUO?.games?.length === 78);
  assert.equal(await page.locator('#botLevel').inputValue(), 'normal');

  // Export and restore the whole migrated profile, not only the active match.
  const headerTools = page.locator('#headerTools');
  if (!(await headerTools.evaluate(element => element.open))) {
    await page.locator('#headerTools > summary').click();
  }
  await page.locator('#historyBtn').click();
  await page.locator('#historyModal').waitFor({ state: 'visible' });
  const backupDownloadEvent = page.waitForEvent('download');
  await page.locator('#exportBackup').click();
  const backupDownload = await backupDownloadEvent;
  assert.equal(backupDownload.suggestedFilename(), 'duo-backup.json');
  const backupPath = await backupDownload.path();
  assert.ok(backupPath, 'The DUO backup export must produce a readable file.');
  const exportedBackup = JSON.parse(await readFile(backupPath, 'utf8'));
  const beforeBackup = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}')
  );
  assert.equal(exportedBackup.app, 'DUO');
  assert.equal(exportedBackup.backupVersion, 1);
  assert.deepEqual(exportedBackup.profile, beforeBackup,
    'The backup must include every normalized top-level preference and profile sub-schema.');

  await page.locator('#volumeRange').evaluate(element => {
    element.value = '88';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#closeHistory').click();
  if (!(await headerTools.evaluate(element => element.open))) {
    await page.locator('#headerTools > summary').click();
  }
  await page.locator('#soundBtn').click();
  await page.locator('#motionBtn').click();
  assert.equal(await page.evaluate(() => window.DUO.setBotDifficulty('hard')), true);
  // Close the fixed header popover before opening the library popover below;
  // otherwise its menu surface correctly intercepts clicks outside the header.
  if (await headerTools.evaluate(element => element.open)) {
    await page.locator('#headerTools > summary').click();
  }
  const libraryOptions = page.locator('#libraryOptions');
  if (!(await libraryOptions.evaluate(element => element.open))) {
    await page.locator('#libraryOptions > summary').click();
  }
  await page.locator('#gameSort').selectOption('name');
  await page.waitForFunction(() => {
    const profile = JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}');
    return profile.bot === 'hard' && profile.muted === true && profile.animations === true
      && profile.volume === 0.88 && profile.sort === 'name';
  }, null, { timeout: 10000 });

  if (!(await headerTools.evaluate(element => element.open))) {
    await page.locator('#headerTools > summary').click();
  }
  await page.locator('#historyBtn').click();
  await page.locator('#historyModal').waitFor({ state: 'visible' });
  page.once('dialog', dialog => {
    if (dialog.type() === 'confirm') void dialog.accept();
  });
  await page.locator('#importBackup').click();
  await page.locator('#backupFile').setInputFiles(backupPath);
  await page.waitForFunction(
    () => document.querySelector('#toast')?.textContent?.includes('DUO backup restored'),
    null,
    { timeout: 10000 },
  );
  const restoredBackup = await page.evaluate(() => ({
    profile: JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}'),
    legacyRaw: localStorage.getItem('duo-ultra-v2'),
  }));
  assert.equal(restoredBackup.profile.name, exportedBackup.profile.name);
  assert.equal(restoredBackup.profile.friend, exportedBackup.profile.friend);
  assert.equal(restoredBackup.profile.bot, exportedBackup.profile.bot);
  assert.equal(restoredBackup.profile.played, exportedBackup.profile.played);
  assert.equal(restoredBackup.profile.wins, exportedBackup.profile.wins);
  assert.deepEqual(restoredBackup.profile.favorite, exportedBackup.profile.favorite);
  assert.deepEqual(restoredBackup.profile.recent, exportedBackup.profile.recent);
  assert.equal(restoredBackup.profile.soundPreferenceSet, exportedBackup.profile.soundPreferenceSet);
  assert.equal(restoredBackup.profile.muted, exportedBackup.profile.muted);
  assert.equal(restoredBackup.profile.animations, exportedBackup.profile.animations);
  assert.equal(restoredBackup.profile.volume, exportedBackup.profile.volume);
  assert.equal(restoredBackup.profile.sort, exportedBackup.profile.sort);
  assert.deepEqual(restoredBackup.profile.gameStats, exportedBackup.profile.gameStats);
  assert.deepEqual(restoredBackup.profile.savedMatch, exportedBackup.profile.savedMatch);
  assert.deepEqual(restoredBackup.profile.series, exportedBackup.profile.series);
  assert.deepEqual(restoredBackup.profile.arcadeNight, exportedBackup.profile.arcadeNight);
  assert.deepEqual(restoredBackup.profile.challenge, exportedBackup.profile.challenge);
  assert.equal(restoredBackup.profile.history.length, exportedBackup.profile.history.length,
    'Backup restore must retain every bounded history record.');
  assert.equal(restoredBackup.legacyRaw, legacyRaw,
    'Profile backup and restore must not replace or rewrite the original legacy source key.');
  assert.equal(await page.locator('#botLevel').inputValue(), 'normal');
  assert.equal(await page.locator('#soundBtn').textContent(), 'ON');
  assert.equal(await page.locator('#soundBtn').getAttribute('aria-checked'), 'true');
  assert.equal(await page.locator('#motionBtn').textContent(), 'MOTION OFF');
  assert.equal(await page.locator('#motionBtn').getAttribute('aria-checked'), 'false');
  assert.equal(await page.locator('#volumeRange').inputValue(), '31');
  assert.equal(await page.locator('#volumeValue').textContent(), '31%');
  assert.equal(await page.locator('#gameSort').inputValue(), 'wins');
  await page.locator('#closeHistory').click();
  if (await headerTools.evaluate(element => element.open)) {
    await page.locator('#headerTools > summary').click();
  }
  if (await libraryOptions.evaluate(element => element.open)) {
    await page.locator('#libraryOptions > summary').click();
  }
  await page.keyboard.press('/');
  assert.equal(await page.locator('#search').evaluate(element => element === document.activeElement), true,
    'The original slash-to-search keyboard shortcut must remain available.');
  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const overflows = [...document.querySelectorAll('body *')].map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || '',
        className: typeof element.className === 'string' ? element.className.slice(0, 100) : '',
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        width: Math.round(rect.width),
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
        position: style.position,
        overflowX: style.overflowX,
        display: style.display,
        text: (element.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 70),
      };
    }).filter(element => element.display !== 'none' && element.width > 0 &&
      (element.left < -2 || element.right > viewport + 2 || element.scrollWidth > element.clientWidth + 2))
      .sort((a, b) => b.right - a.right || b.width - a.width).slice(0, 24);
    return {
      viewport,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      cards: document.querySelectorAll('#catalog .game-card').length,
      overflows,
    };
  });
  assert.ok(phone.document <= phone.viewport + 2, 'DUO overflows horizontally on a phone: ' + JSON.stringify(phone));
  assert.equal(phone.cards, 78);

  // The comprehensive source-owned rules harness visits all 78 original games.
  const auditContext = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    serviceWorkers: 'block',
  });
  const auditPage = await auditContext.newPage();
  auditPage.on('pageerror', error => errors.push('QA page error: ' + error.message));
  auditPage.on('console', message => {
    if (message.type() === 'error' && /vocal-lexicon|CURIOID_WORD|integrity|data\/audio/i.test(message.text())) {
      errors.push('QA console: ' + message.text());
    }
  });
  auditPage.on('requestfailed', request => {
    if (/vocal-lexicon|data\/audio/.test(request.url())) {
      failedAssets.push('REQUEST FAILED ' + request.url() + ' ' + (request.failure()?.errorText || 'unknown failure'));
    }
  });
  auditPage.on('response', response => {
    if (response.status() >= 400 && /\/apps\/audio\/vocal-lexicon\.js|\/data\/audio\/vocal-lexicon-data\.json/.test(response.url())) {
      failedAssets.push(response.status() + ' ' + response.url());
    }
  });
  const auditResponse = await auditPage.goto(route + '?duoDebug=1', { waitUntil: 'domcontentloaded' });
  assert.equal(auditResponse?.status(), 200);
  await auditPage.waitForFunction(() => window.__DUO_TEST__?.games?.length === 78, null, { timeout: 30000 });
  const audit = await auditPage.evaluate(async () =>
    window.__DUO_TEST__.runRulesAudit({ runs: 1, interactions: 8, seed: 0xD01320 })
  );
  const wordDiagnostics = await auditPage.evaluate(() => ({
    hasWordIntelligence: !!window.CURIOID_WORD_INTELLIGENCE,
    readyType: typeof window.CURIOID_WORD_DATA_READY,
    dataError: window.CURIOID_WORD_DATA_ERROR || null,
    assetBase: window.CURIOID_PROJECT_ASSET_BASE_URL || null,
    lexiconScripts: [...document.scripts].map(script => script.src).filter(src => /vocal-lexicon/.test(src)),
  }));
  assert.equal(audit.summary.registered, 78, 'The original QA harness did not enumerate all 78 games.');
  assert.equal(audit.summary.total, 78, 'The original QA harness did not test all 78 games.');
  assert.ok(audit.summary.postActionSnapshotEligible > 0,
    'The 78-game audit did not exercise any post-action snapshot-capable game.');
  assert.equal(audit.summary.postActionSnapshotRoundTrips, audit.summary.postActionSnapshotEligible,
    'Every action-producing game with snapshot support must round-trip its post-action state: ' +
    JSON.stringify(audit.games.filter(game => game.postActionSnapshotRoundTrip === false).map(game => ({
      id: game.id, actions: game.actions, errors: game.errors,
    }))));
  assert.ok(audit.summary.postActionSaveEligible > 0,
    'The 78-game audit did not exercise any non-terminal game with the DUO saved-match owner.');
  assert.equal(audit.summary.postActionSaveRoundTrips, audit.summary.postActionSaveEligible,
    'Every eligible DUO game must persist an exact post-action snapshot accepted by the saved-match importer: ' +
    JSON.stringify(audit.games.filter(game => game.postActionSaveEligible && game.postActionSaveRoundTrip !== true).map(game => ({
      id: game.id, actions: game.actions, errors: game.errors,
    }))));
  const resumeFixtures = audit.games.filter(game =>
    game.postActionSaveRoundTrip === true && game.postActionSaveFixture
  );
  assert.equal(resumeFixtures.length, audit.summary.postActionResumeFixtures,
    'The seeded 78-game audit must export every valid post-action save envelope as a resume fixture.');
  assert.equal(resumeFixtures.length, audit.summary.postActionSaveEligible,
    'Every eligible post-action saved match must be available for the reload/resume matrix.');
  const auditProfileRaw = await auditPage.evaluate(() =>
    localStorage.getItem('curioid-duo-profile-v1') || '{}'
  );
  const resumedGameIds = [];
  for (const fixture of resumeFixtures) {
    const savedMatch = fixture.postActionSaveFixture;
    assert.equal(savedMatch.gameId, fixture.id,
      fixture.id + ' saved-match fixture must retain its own game ID.');
    await auditPage.evaluate(({ raw, saved }) => {
      const profile = JSON.parse(raw);
      profile.savedMatch = saved;
      localStorage.setItem('curioid-duo-profile-v1', JSON.stringify(profile));
    }, { raw: auditProfileRaw, saved: savedMatch });
    await auditPage.reload({ waitUntil: 'domcontentloaded' });
    await auditPage.waitForFunction(({ gameId }) => {
      try {
        const profile = JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}');
        return window.DUO?.games?.length === 78
          && window.DUO?.state?.hasSavedMatch === true
          && profile.savedMatch?.gameId === gameId;
      } catch { return false; }
    }, { gameId: fixture.id }, { timeout: 30000 });
    const afterResume = await auditPage.evaluate(async () => {
      const failures = [];
      const originalConsoleError = console.error;
      console.error = (...args) => {
        failures.push(args.map(value => value?.stack || value?.message || String(value)).join(' '));
        originalConsoleError.apply(console, args);
      };
      try {
        await window.DUO.resumeSavedMatch();
      } finally {
        console.error = originalConsoleError;
      }
      return {
        gameId: window.DUO?.state?.activeGame ?? null,
        actionCount: window.__DUO_TEST__?.activeInstance?.actionCount ?? null,
        snapshot: window.__DUO_TEST__?.activeInstance?.getSnapshot?.() ?? null,
        savedMatch: JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}').savedMatch ?? null,
        legacyRaw: localStorage.getItem('duo-ultra-v2'),
        toast: document.querySelector('#toast')?.textContent ?? null,
        failures,
      };
    });
    assert.equal(afterResume.gameId, fixture.id,
      fixture.id + ' resume must activate after reload. Diagnostic: ' + JSON.stringify(afterResume));
    assert.equal(afterResume.actionCount, savedMatch.actionCount,
      fixture.id + ' must preserve its action count. Diagnostic: ' + JSON.stringify(afterResume));
    assert.deepEqual(afterResume.snapshot, savedMatch.snapshot,
      fixture.id + ' must restore the exact game-specific position. Diagnostic: ' + JSON.stringify(afterResume));
    assert.equal(afterResume.gameId, fixture.id,
      fixture.id + ' must resume from its persisted envelope after a full page reload.');
    assert.equal(afterResume.actionCount, savedMatch.actionCount,
      fixture.id + ' must preserve its action count across reload/resume.');
    assert.deepEqual(afterResume.snapshot, savedMatch.snapshot,
      fixture.id + ' must restore the exact game-specific position across reload/resume.');
    assert.equal(afterResume.savedMatch?.gameId, fixture.id);
    assert.deepEqual(afterResume.savedMatch?.snapshot, savedMatch.snapshot);
    assert.equal(afterResume.savedMatch?.actionCount, savedMatch.actionCount);
    assert.equal(afterResume.legacyRaw, null,
      fixture.id + ' synthetic resume must not create or alter the legacy profile source.');
    resumedGameIds.push(fixture.id);
    await auditPage.evaluate(() => window.DUO.backToHub());
    await auditPage.waitForFunction(() => window.DUO?.state?.activeGame === null,
      null, { timeout: 10000 });
  }
  assert.equal(resumedGameIds.length, audit.summary.postActionSaveEligible);
  assert.equal(new Set(resumedGameIds).size, resumedGameIds.length,
    'Each eligible game must contribute one unique persisted reload/resume fixture.');
  assert.equal(audit.summary.failed, 0, 'At least one original DUO game failed its mount/action/snapshot QA: ' +
    JSON.stringify({
      failures: audit.games.filter(game => game.status !== 'PASS').map(game => ({ id: game.id, errors: game.errors })),
      wordDiagnostics,
      failedAssets,
      errors,
    }));
  assert.equal(audit.coreRules.failed, 0, 'DUO core strategy rules failed: ' +
    JSON.stringify(audit.coreRules.checks.filter(check => !check.passed)));
  assert.equal(audit.games.filter(game => game.status === 'PASS').length, 78);
  await auditContext.close();

  // Malformed legacy fields must be bounded and rejected without touching
  // the original source record or manufacturing game history.
  const malformedLegacyProfile = {
    name: ' Sanitization Pilot! ',
    friend: '***',
    bot: 'ultra',
    soundPreferenceSet: false,
    muted: false,
    animations: 'false',
    played: -5,
    wins: 1000000000000,
    mode: 'online',
    favorite: ['chess', 'memory-crew', 'missing-game', 'chess'],
    recent: ['memory-crew', 'memory-crew', 'missing-game', 7],
    history: [
      {
        gameId: 'memory-crew', title: 'Safe legacy result', variant: 'coop',
        mode: 'local', result: 'win', winner: 1, role: 1, seed: 404,
        at: Date.now() - 5000, actions: [],
      },
      {
        gameId: 'missing-game', title: 'Unknown game result', variant: 'versus',
        mode: 'bot', result: 'win', winner: 1, role: 1, seed: 405,
        at: Date.now() - 4000, actions: [],
      },
      {
        gameId: 'chess', title: 'Invalid mode result', variant: 'versus',
        mode: 'server', result: 'win', winner: 1, role: 1, seed: 406,
        at: Date.now() - 3000, actions: [],
      },
    ],
    gameStats: {
      'memory-crew': { played: 2, wins: 1, losses: 1, draws: 0, rating: 1300, ratedGames: 2, ratingPeak: 1320, lastBotDifficulty: 'hard' },
      'memory-duel': { played: 3, wins: 2, losses: 1, draws: 0, rating: 1350, ratedGames: 3, ratingPeak: 1370, lastBotDifficulty: 'normal' },
      'missing-game': { played: 99, wins: 99 },
      chess: [],
    },
    savedMatch: {
      v: 9, gameId: 'chess', variant: 'versus', seed: 999, mode: 'local',
      snapshot: { turn: 1, board: [] }, savedAt: Date.now(), actionCount: 1,
    },
    series: {
      kind: 'best-of', gameId: 'chess', bestOf: 4, target: 2, mode: 'bot',
      score: { p1: 1, p2: 0 }, draws: 0, completedGames: 1, round: 2,
      status: 'active', winner: null, createdAt: 1700000000000,
    },
    arcadeNight: {
      kind: 'arcade-night', gameIds: ['chess', 'chess', 'nim', 'tic-tac-toe', 'connect-4'],
      mode: 'bot', index: 1, results: [{ gameId: 'chess', winner: 1 }],
      score: { p1: 1, p2: 0, draws: 0 }, status: 'active', createdAt: 1700000000000,
    },
    challenge: {
      streak: -3, best: '4', wins: 1000000000000, lastWinDay: '2026-02-31',
      records: {
        '2026-12-13': { attempts: -5, completed: true, result: 'unknown' },
        '2026-02-31': { attempts: 4, completed: true, result: 'win' },
      },
    },
    volume: 1.75,
    sort: 'random',
  };
  const malformedLegacyRaw = JSON.stringify(malformedLegacyProfile);
  const malformedContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const malformedPage = await malformedContext.newPage();
  malformedPage.on('pageerror', error => errors.push('malformed-profile page error: ' + error.message));
  assert.equal((await malformedPage.goto(base, { waitUntil: 'domcontentloaded' }))?.status(), 200);
  await malformedPage.evaluate(raw => localStorage.setItem('duo-ultra-v2', raw), malformedLegacyRaw);
  assert.equal((await malformedPage.goto(route, { waitUntil: 'domcontentloaded' }))?.status(), 200);
  await malformedPage.waitForFunction(() => {
    try {
      const profile = JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}');
      return window.DUO?.games?.length === 78 && profile.gameStats?.['memory-duel']?.played === 5;
    } catch { return false; }
  }, null, { timeout: 30000 });
  const malformedRecovery = await malformedPage.evaluate(() => ({
    legacyRaw: localStorage.getItem('duo-ultra-v2'),
    profile: JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}'),
  }));
  assert.equal(malformedRecovery.legacyRaw, malformedLegacyRaw,
    'Malformed-profile recovery must never rewrite the source record.');
  assert.equal(malformedRecovery.profile.name, 'sanitizationpilot');
  assert.equal(malformedRecovery.profile.friend, '');
  assert.equal(malformedRecovery.profile.bot, 'hard');
  assert.equal(malformedRecovery.profile.played, 0);
  assert.equal(malformedRecovery.profile.wins, 1000000000);
  assert.equal(malformedRecovery.profile.mode, 'bot');
  assert.deepEqual(malformedRecovery.profile.favorite, ['chess', 'memory-duel']);
  assert.deepEqual(malformedRecovery.profile.recent, ['memory-duel']);
  assert.deepEqual(malformedRecovery.profile.gameStats, {
    'memory-duel': {
      played: 5, wins: 3, losses: 2, draws: 0, rating: 1350,
      ratedGames: 5, ratingPeak: 1370, lastBotDifficulty: 'normal',
    },
  });
  assert.equal(malformedRecovery.profile.history.length, 1,
    'Unknown games and unsupported history modes must be discarded.');
  assert.equal(malformedRecovery.profile.history[0].gameId, 'memory-duel');
  assert.equal(malformedRecovery.profile.history[0].replayUnavailable, true,
    'Metadata-only history must remain explicitly non-replayable.');
  assert.equal(malformedRecovery.profile.savedMatch, null);
  assert.equal(malformedRecovery.profile.series, null);
  assert.equal(malformedRecovery.profile.arcadeNight, null);
  assert.deepEqual(malformedRecovery.profile.challenge, {
    streak: 0, best: 4, wins: 1000000000, lastWinDay: null,
    records: { '2026-12-13': { attempts: 0, completed: true, result: null } },
  });
  assert.equal(malformedRecovery.profile.soundPreferenceSet, false);
  assert.equal(malformedRecovery.profile.muted, true,
    'A legacy profile without an explicit sound preference must default to muted.');
  assert.equal(malformedRecovery.profile.animations, false,
    'Invalid animation state must respect the browser reduced-motion preference.');
  assert.equal(malformedRecovery.profile.volume, 1);
  assert.equal(malformedRecovery.profile.sort, 'recommended');
  assert.equal(await malformedPage.locator('#myName').inputValue(), 'sanitizationpilot');
  assert.equal(await malformedPage.locator('#friendName').inputValue(), '');
  assert.equal(await malformedPage.locator('#botLevel').inputValue(), 'hard');
  assert.equal(await malformedPage.locator('#soundBtn').textContent(), 'OFF');
  assert.equal(await malformedPage.locator('#soundBtn').getAttribute('aria-checked'), 'false');
  assert.equal(await malformedPage.locator('#motionBtn').textContent(), 'MOTION OFF');
  assert.equal(await malformedPage.locator('#motionBtn').getAttribute('aria-checked'), 'false');
  assert.equal(await malformedPage.locator('#volumeRange').inputValue(), '100');
  assert.equal(await malformedPage.locator('#volumeValue').textContent(), '100%');
  assert.equal(await malformedPage.locator('#gameSort').inputValue(), 'recommended');
  assert.equal(await malformedPage.locator('#resumeBtn').isHidden(), true,
    'A rejected legacy saved match must not be offered as a resumable game.');
  await malformedContext.close();

  assert.deepEqual(errors, [], 'DUO JavaScript errors: ' + errors.join('\n'));
  assert.deepEqual(failedAssets, [], 'DUO first-party asset failures: ' + failedAssets.join('\n'));
  console.log('DUO 2.1 Chromium acceptance passed: all 78 games, source-owned rules audit, 14 lazy-loaded modules, legacy game-stat alias merging, Nim plus Tic-Tac-Toe/Connect Four/Chess/Go post-action save-reload-resume with failure diagnostics, same-origin save continuity with duo.html, invite URLs, keyboard search and phone layout.');
} finally {
  await context.close();
  await browser.close();
}
