'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
});

function createPreviewServer() {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url || '/', 'http://127.0.0.1');
      if (url.pathname === '/favicon.ico') {
        response.writeHead(204, { 'Cache-Control': 'no-store' }).end();
        return;
      }
      if (url.pathname === '/curioid') {
        response.writeHead(308, { Location: '/curioid/', 'Cache-Control': 'no-store' }).end();
        return;
      }
      if (!url.pathname.startsWith('/curioid/')) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
        return;
      }
      let relative = decodeURIComponent(url.pathname.slice('/curioid/'.length));
      if (!relative || relative.endsWith('/')) relative += 'index.html';
      const file = path.resolve(ROOT, relative);
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
        response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Forbidden');
        return;
      }
      const stat = await fs.stat(file);
      if (!stat.isFile()) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
        return;
      }
      const body = await fs.readFile(file);
      response.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': body.byteLength,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      if (request.method === 'HEAD') response.end();
      else response.end(body);
    } catch (error) {
      response.writeHead(error && error.code === 'ENOENT' ? 404 : 500, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store'
      }).end(error && error.code === 'ENOENT' ? 'Not found' : 'Preview server error');
    }
  });
}

async function waitForRoom(page, id) {
  await page.waitForFunction(projectId => {
    const room = document.getElementById('room-' + projectId);
    return room && room.classList.contains('open') &&
      (room.dataset.loaded === 'true' || Boolean(room.querySelector('.project-load-error,[role="alert"]')));
  }, id, { timeout: 45000 });
  const result = await page.locator('#room-' + id).evaluate(room => ({
    loaded: room.dataset.loaded === 'true',
    error: room.querySelector('.project-load-error,[role="alert"]')?.textContent?.trim() || null,
    mountChildren: room.querySelector('.room-mount')?.childElementCount || 0
  }));
  assert.equal(result.loaded, true, id + ' failed to mount: ' + (result.error || 'no mount result'));
  assert.ok(result.mountChildren > 0, id + ' mounted an empty workspace.');
}

async function main() {
  const server = createPreviewServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const baseUrl = 'http://127.0.0.1:' + address.port + '/curioid/';
  let browser = null;
  let page = null;
  const pageErrors = [];
  const consoleErrors = [];
  const requestFailures = [];
  const firstPartyHttpFailures = [];

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    const context = await browser.newContext({
      viewport: { width: 1365, height: 900 },
      serviceWorkers: 'allow'
    });
    await context.addInitScript(() => {
      window.__curioidSecurityViolations = [];
      window.addEventListener('securitypolicyviolation', event => {
        try { window.__curioidSecurityViolations.push({ directive: event.violatedDirective, blockedURI: event.blockedURI, sourceFile: event.sourceFile, lineNumber: event.lineNumber, disposition: event.disposition }); } catch (_) {}
      });
    });
    page = await context.newPage();
    page.setDefaultTimeout(45000);
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('requestfailed', request => requestFailures.push({ url: request.url(), error: request.failure()?.errorText || 'unknown' }));
    page.on('response', response => {
      if (response.url().startsWith(baseUrl) && response.status() >= 400) {
        firstPartyHttpFailures.push(response.status() + ' ' + response.url());
      }
    });

    const homeResponse = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    assert.equal(homeResponse && homeResponse.status(), 200, 'Homepage did not return HTTP 200 from the local source server.');
    await page.waitForFunction(() => Boolean(window.CurioidSiteDiagnostics?.loadAllProjectCategories), null, { timeout: 45000 });
    const release = await page.locator('meta[name="curioid-release"]').getAttribute('content');
    assert.equal(release, 'v0.1.601', 'Homepage release marker differs from the checked-out source release.');

    const boot = await page.evaluate(async () => window.CurioidSiteDiagnostics.loadAllProjectCategories());
    const failedCategories = (boot.results || []).filter(item => !item.ok);
    assert.equal(boot.results?.length, 7, 'Expected seven project category bundles, received ' + (boot.results?.length || 0) + '.');
    assert.deepEqual(failedCategories, [], 'Project category bundle failures: ' + JSON.stringify(failedCategories));
    assert.ok(boot.projectCount >= 61, 'Unexpectedly small project registry: ' + boot.projectCount);
    assert.equal(boot.loadedCategories?.length, 7, 'Not all seven project categories became loaded.');
    assert.equal(boot.stylesLoaded, true, 'Shared project stylesheet did not load.');
    assert.equal(boot.precache?.available, true, 'Current service worker is not available for precache: ' + JSON.stringify(boot.precache));
    assert.equal(boot.precache?.ok, true, 'Current-release precache failed: ' + JSON.stringify(boot.precache));
    assert.equal(boot.precache.cachedCount, boot.precache.expectedCount, 'Not every diagnostic offline asset was cached and hash-verified.');

    const serviceWorkerState = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration(new URL('.', location.href).pathname);
      return {
        controlled: Boolean(navigator.serviceWorker.controller),
        scriptUrl: registration?.active?.scriptURL || registration?.waiting?.scriptURL || registration?.installing?.scriptURL || null,
        cacheKeys: await caches.keys()
      };
    });
    assert.equal(serviceWorkerState.controlled, true, 'Homepage is not controlled by the current service worker.');
    assert.ok(serviceWorkerState.scriptUrl?.includes('release=v0.1.601'), 'Wrong active worker: ' + serviceWorkerState.scriptUrl);
    assert.ok(serviceWorkerState.cacheKeys.some(key => key.includes('curioid-shell') && key.endsWith(':v0.1.601')),
      'Current-release shell cache is missing: ' + JSON.stringify(serviceWorkerState.cacheKeys));

    // The local first-visit safety notes are intentionally modal. Acknowledge them
    // through their visible control before testing the underlying navigation.
    const notesDialog = page.locator('#curioid-important-notes');
    await notesDialog.waitFor({ state: 'visible', timeout: 15000 });
    await notesDialog.locator('.curioid-notes-ack').click();
    await notesDialog.waitFor({ state: 'hidden', timeout: 5000 });

    const categoryControls = await page.locator('#discoveryChoices [data-browse-category]').evaluateAll(nodes =>
      nodes.map((node, index) => ({ id: node.getAttribute('data-browse-category'), index })).filter(item => item.id)
    );
    const categoryIds = Array.from(new Set(categoryControls.map(item => item.id)));
    assert.equal(categoryIds.length, 7, 'Expected seven unique discovery categories; received ' + categoryIds.length + '.');
    assert.equal(categoryControls.length, 12, 'Expected 12 category buttons across the quicklinks and discovery cards; received ' + categoryControls.length + '.');
    for (const control of categoryControls) {
      const button = page.locator('#discoveryChoices [data-browse-category]').nth(control.index);
      await button.click();
      await page.waitForFunction(category => {
        const matches = Array.from(document.querySelectorAll('#discoveryChoices [data-browse-category]'));
        return matches.some(node => node.getAttribute('data-browse-category') === category && node.getAttribute('aria-pressed') === 'true') &&
          Boolean(document.getElementById('catalogTitle')?.textContent?.trim());
      }, control.id);
      await page.locator('#returnToCategories').evaluate(node => node.click());
      await page.waitForFunction(index => {
        const node = document.querySelectorAll('#discoveryChoices [data-browse-category]')[index];
        return node?.getAttribute('aria-pressed') === 'false';
      }, control.index);
    }

    const buildButtons = page.locator('#discoveryChoices [data-build-project="sandbox-os"]');
    assert.equal(await buildButtons.count(), 2, 'Expected both Sandbox OS build entry points.');
    let sandboxStartTogglePassed = false;
    for (let index = 0; index < await buildButtons.count(); index++) {
      await buildButtons.nth(index).click();
      await waitForRoom(page, 'sandbox-os');

      // BUILD opens the catalogue card first. The card's real "Open Sandbox OS"
      // action opens the studio; only Save & Launch creates the desktop runtime.
      const openBuilder = page.locator('#room-sandbox-os .sandbox-os-open');
      await openBuilder.waitFor({ state: 'visible' });
      await openBuilder.click();
      const studio = page.locator('.curioid-os-studio');
      await studio.waitFor({ state: 'visible' });

      if (index === 0) {
        await studio.locator('[data-cos-launch]').click();
        const runtime = page.locator('.curioid-os-runtime');
        await runtime.waitFor({ state: 'visible' });
        await page.waitForFunction(() => {
          const status = document.querySelector('.curioid-os-runtime [data-os-runtime-status]')?.textContent || '';
          return status.startsWith('Ready · 100%') || Boolean(document.querySelector('.curioid-os-runtime [data-cos-bootstrap-error]'));
        }, null, { timeout: 43000 });

        const runtimeState = await runtime.evaluate(root => ({
          status: root.querySelector('[data-os-runtime-status]')?.textContent?.trim() || '',
          error: root.querySelector('[data-cos-bootstrap-error]')?.textContent?.trim() || '',
          boot: root.querySelector('[data-cos-boot-panel]')?.textContent?.trim() || ''
        }));
        const frameDiagnostics = await Promise.all(page.frames().filter(frame => frame !== page.mainFrame()).map(async frame => ({
          url: frame.url(),
          state: await frame.evaluate(() => ({
            readyState: document.readyState,
            origin: location.origin,
            hasCurioidOS: typeof window.CurioidOS === 'object',
            workerEnabled: Boolean(window.CurioidOS?.worker?.enabled),
            bootstrapPayloadLength: document.querySelector('meta[name="curioid-script-source"]')?.content?.length || 0,
            cspViolations: Array.isArray(window.__curioidSecurityViolations) ? window.__curioidSecurityViolations : []
          })).catch(error => ({ error: String(error?.message || error) }))
        })));
        assert.ok(runtimeState.status.startsWith('Ready · 100%'),
          'Sandbox OS runtime did not finish its ready handshake: ' + JSON.stringify({
            runtimeState, frameDiagnostics, pageErrors, consoleErrors, requestFailures
          }));

        const shellStart = runtime.locator('[data-cos-shell-start]');
        const shellStartMenu = runtime.locator('[data-cos-start-menu]');
        assert.equal(await shellStart.count(), 1, 'Sandbox OS Start button is missing after launch.');
        assert.equal(await shellStartMenu.count(), 1, 'Sandbox OS Start menu is missing after launch.');
        assert.equal(await shellStartMenu.evaluate(node => node.hidden), true,
          'Sandbox OS Start menu must initialize closed.');
        await shellStart.click();
        await page.waitForFunction(() => {
          const button = document.querySelector('.curioid-os-runtime [data-cos-shell-start]');
          const menu = document.querySelector('.curioid-os-runtime [data-cos-start-menu]');
          return button?.getAttribute('aria-expanded') === 'true' &&
            menu && !menu.hidden && menu.getAttribute('aria-hidden') === 'false' &&
            getComputedStyle(menu).display !== 'none' && getComputedStyle(menu).pointerEvents !== 'none';
        });
        await shellStart.click();
        await page.waitForFunction(() => {
          const button = document.querySelector('.curioid-os-runtime [data-cos-shell-start]');
          const menu = document.querySelector('.curioid-os-runtime [data-cos-start-menu]');
          return button?.getAttribute('aria-expanded') === 'false' && menu?.hidden === true;
        });
        sandboxStartTogglePassed = true;
        await runtime.locator('[data-os-runtime-close]').first().click();
        await page.waitForFunction(() => !document.querySelector('.curioid-os-runtime'));
      } else {
        // Verify the second entry point also opens the actual builder, without
        // launching another desktop or adding extra persistent state.
        await studio.locator('[data-cos-close]').click();
        await studio.waitFor({ state: 'hidden' });
      }

      await page.locator('#closeAllRooms').evaluate(node => node.click());
      await page.waitForFunction(() => !document.getElementById('room-sandbox-os')?.classList.contains('open'));
      if (index === 0) {
        await page.locator('#brandHome').click();
        await page.waitForFunction(() => document.getElementById('discoveryChoices')?.hidden === false);
      }
    }
    assert.equal(sandboxStartTogglePassed, true, 'Sandbox OS was not launched and its Start menu was not verified.');

    await page.setViewportSize({ width: 320, height: 844 });
    await page.evaluate(() => window.CurioidNavigateToProject('dead-interface'));
    await waitForRoom(page, 'dead-interface');
    const doorsStart = page.locator('#room-dead-interface [data-retro-start]');
    const doorsStartMenu = page.locator('[data-retro-start-menu]');
    assert.equal(await doorsStart.count(), 1, 'Doors98 Start button is missing.');
    assert.equal(await doorsStartMenu.count(), 1, 'Doors98 Start menu is missing.');
    assert.equal(await doorsStartMenu.evaluate(node => node.hidden), true,
      'Doors98 Start menu must initialize closed.');
    await doorsStart.click();
    await page.waitForFunction(() => {
      const button = document.querySelector('#room-dead-interface [data-retro-start]');
      const menu = document.querySelector('[data-retro-start-menu]');
      return button?.getAttribute('aria-expanded') === 'true' &&
        menu && !menu.hidden && menu.getAttribute('aria-hidden') === 'false';
    });
    await doorsStart.click();
    await page.waitForFunction(() => {
      const button = document.querySelector('#room-dead-interface [data-retro-start]');
      const menu = document.querySelector('[data-retro-start-menu]');
      return button?.getAttribute('aria-expanded') === 'false' && menu?.hidden === true &&
        menu.getAttribute('aria-hidden') === 'true';
    });
    const overflowButton = page.locator('#room-dead-interface [data-retro-tray-overflow-toggle]');
    const overflowMenu = page.locator('#room-dead-interface [data-retro-tray-overflow-menu]');
    assert.equal(await overflowButton.count(), 1, 'Doors98 taskbar overflow button is missing.');
    assert.equal(await overflowMenu.count(), 1, 'Doors98 taskbar overflow menu is missing.');
    await overflowButton.click({ force: true });
    await page.waitForFunction(() => {
      const button = document.querySelector('#room-dead-interface [data-retro-tray-overflow-toggle]');
      const menu = document.querySelector('#room-dead-interface [data-retro-tray-overflow-menu]');
      return button?.getAttribute('aria-expanded') === 'true' &&
        menu && !menu.hidden && menu.getAttribute('aria-hidden') === 'false';
    });
    await overflowButton.click({ force: true });
    await page.waitForFunction(() => {
      const button = document.querySelector('#room-dead-interface [data-retro-tray-overflow-toggle]');
      const menu = document.querySelector('#room-dead-interface [data-retro-tray-overflow-menu]');
      return button?.getAttribute('aria-expanded') === 'false' && menu?.hidden === true &&
        menu.getAttribute('aria-hidden') === 'true';
    });
    const doorsLayer = await page.locator('#room-dead-interface .retro-taskbar').evaluate(node => {
      const style = getComputedStyle(node);
      return { position: style.position, overflow: style.overflow, zIndex: Number(style.zIndex) };
    });
    assert.equal(doorsLayer.position, 'absolute', 'Doors98 taskbar positioning override is missing.');
    assert.equal(doorsLayer.overflow, 'visible', 'Doors98 taskbar still clips its overflow popup.');
    assert.ok(doorsLayer.zIndex >= 2147483000, 'Doors98 taskbar is still below the desktop window layers.');
    const readableProbe = await page.locator('#room-dead-interface .room-mount').evaluate(mount => {
      const box = document.createElement('div');
      box.style.cssText = 'width:90px;max-width:90px;min-width:0;display:block;';
      const paragraph = document.createElement('p');
      paragraph.textContent = 'A complete sentence must wrap between words instead of collapsing into a narrow vertical column.';
      paragraph.style.cssText = 'margin:0;width:100%;';
      box.appendChild(paragraph);
      mount.appendChild(box);
      const style = getComputedStyle(paragraph);
      const result = {
        minWidth: style.minWidth, wordBreak: style.wordBreak, overflowWrap: style.overflowWrap,
        width: paragraph.getBoundingClientRect().width, height: paragraph.getBoundingClientRect().height,
        text: paragraph.textContent
      };
      box.remove();
      return result;
    });
    assert.equal(readableProbe.minWidth, 'min-content', 'Project prose does not retain its intrinsic word width.');
    assert.equal(readableProbe.wordBreak, 'normal', 'Project prose still breaks at arbitrary characters.');
    assert.equal(readableProbe.overflowWrap, 'break-word', 'Project prose word wrapping guard is missing.');
    assert.ok(readableProbe.width >= 60 && readableProbe.height > 0,
      'Project text layout collapsed at narrow width: ' + JSON.stringify(readableProbe));
    await page.locator('#closeAllRooms').evaluate(node => node.click());
    await page.waitForFunction(() => !document.getElementById('room-dead-interface')?.classList.contains('open'));
    await page.setViewportSize({ width: 1365, height: 900 });

    await page.evaluate(() => window.CurioidNavigateToProject('spark-palace'));
    await waitForRoom(page, 'spark-palace');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-spark-palace')?.classList.contains('open'));

    await context.setOffline(true);
    const offlineResponse = await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    assert.equal(offlineResponse && offlineResponse.status(), 200, 'Offline reload did not return the cached homepage.');
    await page.waitForFunction(() => Boolean(window.CurioidSiteDiagnostics?.loadAllProjectCategories), null, { timeout: 45000 });
    const offline = await page.evaluate(async () => {
      const result = await window.CurioidSiteDiagnostics.loadAllProjectCategories();
      return {
        failed: result.results.filter(item => !item.ok),
        loadedCount: result.loadedCategories.length,
        controlled: Boolean(navigator.serviceWorker.controller),
        cacheKeys: await caches.keys()
      };
    });
    assert.deepEqual(offline.failed, [], 'Offline category bundle failures: ' + JSON.stringify(offline.failed));
    assert.equal(offline.loadedCount, 7, 'Not all project categories loaded offline.');
    assert.equal(offline.controlled, true, 'Offline homepage is not controlled by a service worker.');
    assert.ok(offline.cacheKeys.some(key => key.includes('curioid-shell') && key.endsWith(':v0.1.601')),
      'Offline current-release shell cache disappeared after reload.');

    await context.setOffline(false);
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileLayout = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      menu: Boolean(document.getElementById('menuToggle'))
    }));
    assert.ok(mobileLayout.documentWidth <= mobileLayout.width + 2 &&
      mobileLayout.bodyWidth <= mobileLayout.width + 2,
      'Mobile horizontal overflow: ' + JSON.stringify(mobileLayout));
    assert.equal(mobileLayout.menu, true, 'Mobile navigation toggle is missing.');
    const menuButton = page.locator('#menuToggle');
    await menuButton.click();
    assert.equal(await menuButton.getAttribute('aria-expanded'), 'true', 'Mobile menu did not open.');
    await menuButton.click();
    assert.equal(await menuButton.getAttribute('aria-expanded'), 'false', 'Mobile menu did not close.');

    // Run DUO's own deterministic deep audit in a fresh local browser context.
    // It mounts every registered game, probes malformed actions, snapshots,
    // undo/redo and replay where supported, then restores saved profile state.
    const duoPage = await context.newPage();
    duoPage.setDefaultTimeout(45000);
    const duoBootErrors = [];
    const duoConsoleErrors = [];
    const duoFailedRequests = [];
    duoPage.on('pageerror', error => { duoBootErrors.push(error.message); pageErrors.push('DUO: ' + error.message); });
    duoPage.on('console', message => { if (message.type() === 'error') duoConsoleErrors.push(message.text()); });
    duoPage.on('requestfailed', request => duoFailedRequests.push({
      url: request.url(), error: request.failure()?.errorText || 'unknown'
    }));
    duoPage.on('response', response => {
      if (response.url().startsWith(baseUrl) && response.status() >= 400) {
        firstPartyHttpFailures.push(response.status() + ' ' + response.url());
      }
    });
    const duoResponse = await duoPage.goto(baseUrl + 'duo.html?duoDebug=1', {
      waitUntil: 'load',
      timeout: 45000
    });
    assert.equal(duoResponse && duoResponse.status(), 200, 'DUO page did not return HTTP 200.');
    const duoBoot = await duoPage.evaluate(() => ({
      href: location.href,
      hostname: location.hostname,
      readyState: document.readyState,
      title: document.title,
      versionMarker: document.querySelector('meta[name="curioid-release"]')?.content || null,
      gameCountText: document.getElementById('gameCount')?.textContent || null,
      registeredGames: window.DUO?.games?.length ?? null,
      debugHook: typeof window.__DUO_TEST__?.runRulesAudit === 'function',
      iconCount: document.querySelectorAll('#catalog.duo-icon-library .game-icon.game-symbol').length,
      bodyText: (document.body?.innerText || '').slice(0,700)
    }));
    assert.equal(duoBoot.registeredGames, 76,
      'DUO did not initialize its 76-game API: ' + JSON.stringify({
        boot: duoBoot, pageErrors: duoBootErrors, consoleErrors: duoConsoleErrors,
        failedRequests: duoFailedRequests, httpFailures: firstPartyHttpFailures
      }));
    assert.equal(duoBoot.iconCount, 76, 'Expected one clickable DUO icon for every registered game.');
    const districtIcon = duoPage.locator('#catalog.duo-icon-library .game-icon[title="Play District Dash"]');
    assert.equal(await districtIcon.count(), 1, 'District Dash icon is missing or not unique.');
    await districtIcon.click();
    await duoPage.waitForFunction(() => window.DUO?.state?.activeGame === 'district-dash');
    const districtMount = await duoPage.locator('#gameMount').evaluate(node => ({
      gameId: node.dataset.gameId || null,
      children: node.childElementCount,
      text: (node.innerText || '').slice(0,240)
    }));
    assert.equal(districtMount.gameId, 'district-dash', 'District Dash icon did not mount its own game engine.');
    assert.ok(districtMount.children > 0, 'District Dash opened an empty game surface.');
    await duoPage.evaluate(() => window.DUO.backToHub());
    await duoPage.waitForFunction(() => window.DUO?.state?.activeGame === null);
    assert.equal(duoBoot.debugHook, true,
      'DUO deep-audit hook is unavailable: ' + JSON.stringify({
        boot: duoBoot, pageErrors: duoBootErrors, consoleErrors: duoConsoleErrors,
        failedRequests: duoFailedRequests, httpFailures: firstPartyHttpFailures
      }));
    const duoAudit = await duoPage.evaluate(async () => {
      const before = JSON.parse(JSON.stringify(window.DUO.state));
      const report = await window.__DUO_TEST__.runRulesAudit({
        runs: 1,
        interactions: 18,
        seed: 0xD01320
      });
      const after = JSON.parse(JSON.stringify(window.DUO.state));
      const failedGames = report.games.filter(game => game.status !== 'PASS').map(game => ({
        id: game.id, title: game.title, errors: game.errors, notes: game.notes
      }));
      const failedCoreRules = report.coreRules.checks.filter(check => !check.passed);
      return {
        version: report.version,
        summary: report.summary,
        failedGames,
        failedCoreRules,
        registeredGames: window.DUO.games.length,
        profileRestored: JSON.stringify(before) === JSON.stringify(after),
        activeGameAfterAudit: window.DUO.state.activeGame
      };
    });
    assert.equal(duoAudit.version, '1.59.0', 'Unexpected DUO runtime version.');
    assert.equal(duoAudit.registeredGames, 76, 'Expected 76 DUO game registrations.');
    assert.equal(duoAudit.summary.registered, 76, 'DUO deep audit did not enumerate all 76 games.');
    assert.equal(duoAudit.summary.total, 76, 'DUO deep audit did not produce 76 game results.');
    assert.equal(duoAudit.summary.passed, 76, 'DUO game mount/action audit reported failures: ' + JSON.stringify(duoAudit.failedGames));
    assert.equal(duoAudit.summary.failed, 0, 'DUO game audit reported failing engines: ' + JSON.stringify(duoAudit.failedGames));
    assert.deepEqual(duoAudit.failedCoreRules, [], 'DUO core rules failures: ' + JSON.stringify(duoAudit.failedCoreRules));
    assert.equal(duoAudit.profileRestored, true, 'DUO QA mutated the saved profile or match summary.');
    assert.equal(duoAudit.activeGameAfterAudit, null, 'DUO QA left a game active after the audit.');
    assert.ok(duoAudit.summary.rulesActionTested > 0, 'No DUO turn-action games were exercised.');
    assert.ok(duoAudit.summary.snapshotRoundTrips > 0, 'No DUO snapshot round-trips were exercised.');
    assert.ok(duoAudit.summary.malformedInputsRejected > 0, 'No DUO malformed-action probes were completed.');
    await duoPage.close();

    assert.deepEqual(firstPartyHttpFailures, [], 'First-party requests failed: ' + firstPartyHttpFailures.join('; '));
    assert.deepEqual(pageErrors, [], 'Uncaught browser runtime errors: ' + pageErrors.join('; '));

    process.stdout.write(JSON.stringify({
      release,
      browser: 'Chromium',
      categoryBundles: boot.results.map(item => ({ category: item.category, modules: item.moduleCount, ok: item.ok })),
      projects: boot.projectCount,
      precache: { cached: boot.precache.cachedCount, expected: boot.precache.expectedCount, ok: boot.precache.ok },
      discoveryCategories: categoryIds.length,
      discoveryControlsClicked: categoryControls.length,
      buildEntryPointsClicked: 2,
      sparkPalace: 'opened, mounted and closed',
      offlineReload: 'passed',
      offlineCategories: offline.loadedCount,
      mobile: mobileLayout,
      mobileMenu: 'opened and closed',
      duoRuntimeAudit: {
        registered: duoAudit.registeredGames,
        passed: duoAudit.summary.passed,
        failed: duoAudit.summary.failed,
        actionTested: duoAudit.summary.rulesActionTested,
        snapshotRoundTrips: duoAudit.summary.snapshotRoundTrips,
        malformedInputsRejected: duoAudit.summary.malformedInputsRejected,
        simulationOnly: duoAudit.summary.simulationOnly,
        coreRulesPassed: duoAudit.summary.corePassed,
        profileRestored: duoAudit.profileRestored
      },
      districtDashIconLaunch: { gameId: districtMount.gameId, mountedElements: districtMount.children },
      doors98: {
        startMenu: 'opened and closed',
        overflowMenu: 'opened and closed',
        taskbar: doorsLayer
      },
      readableTextLayout: readableProbe,
      sandboxOsStart: 'opened and closed',
      firstPartyHttpFailures: firstPartyHttpFailures.length,
      uncaughtPageErrors: pageErrors.length
    }, null, 2) + '\n');
    await context.close();
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.stderr.write('\n');
  process.exitCode = 1;
});
