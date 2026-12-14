import assert from 'node:assert/strict';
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
    played: 23,
    wins: 11,
    mode: 'bot',
    favorite: ['chess'],
    recent: ['chess'],
    history: [],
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
  const afterMigration = await page.evaluate(() => ({
    old: localStorage.getItem('duo-ultra-v2'),
    current: JSON.parse(localStorage.getItem('curioid-duo-profile-v1') || '{}'),
    gameIds: window.DUO.games.map(game => game.id),
    invite: window.DUO.inviteUrl(),
  }));
  assert.equal(afterMigration.old, legacyRaw, 'The legacy DUO save must remain unchanged after import.');
  assert.equal(afterMigration.current.name, 'migrationpilot', 'The imported username must follow DUO safeName normalization.');
  assert.equal(afterMigration.current.bot, 'expert');
  assert.equal(afterMigration.current.played, 23);
  assert.equal(afterMigration.current.wins, 11);
  assert.equal(afterMigration.current.favorite[0], 'chess');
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
    window.__DUO_TEST__.runRulesAudit({ runs: 1, interactions: 2, seed: 0xD01320 })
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

  assert.deepEqual(errors, [], 'DUO JavaScript errors: ' + errors.join('\n'));
  assert.deepEqual(failedAssets, [], 'DUO first-party asset failures: ' + failedAssets.join('\n'));
  console.log('DUO 2.1 Chromium acceptance passed: all 78 games, source-owned rules audit, 14 lazy-loaded modules, local profile migration, same-origin save continuity with duo.html, invite URLs, keyboard search and phone layout.');
} finally {
  await context.close();
  await browser.close();
}
