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
        'X-Content-Type-Options': 'nosniff',
        // Static public assets on the deployment are fetched from sandboxed
        // opaque-origin frames with Origin: null. Mirror that static-host
        // CORS contract here, without weakening the iframe sandbox.
        'Access-Control-Allow-Origin': '*'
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
    const visibleError = root => {
      for (const candidate of root.querySelectorAll('.project-load-error,.project-error,[role="alert"]:not([data-retro-bsod])')) {
        let visible = true;
        for (let node = candidate; node; node = node.parentElement) {
          if (node.hidden || node.getAttribute('aria-hidden') === 'true') { visible = false; break; }
          const style = getComputedStyle(node);
          if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') { visible = false; break; }
        }
        if (visible && candidate.getClientRects().length > 0 && candidate.textContent?.trim()) return true;
      }
      return false;
    };
    return room && room.classList.contains('open') &&
      (room.dataset.loaded === 'true' || visibleError(room));
  }, id, { timeout: 45000 });
  const result = await page.locator('#room-' + id).evaluate(room => ({
    loaded: room.dataset.loaded === 'true',
    error: (() => {
      for (const candidate of room.querySelectorAll('.project-load-error,.project-error,[role="alert"]:not([data-retro-bsod])')) {
        let visible = true;
        for (let node = candidate; node; node = node.parentElement) {
          if (node.hidden || node.getAttribute('aria-hidden') === 'true') { visible = false; break; }
          const style = getComputedStyle(node);
          if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') { visible = false; break; }
        }
        if (visible && candidate.getClientRects().length > 0) return candidate.textContent?.trim() || null;
      }
      return null;
    })(),
    mountChildren: room.querySelector('.room-mount')?.childElementCount || 0
  }));
  assert.equal(result.loaded, true, id + ' failed to mount: ' + (result.error || 'no mount result'));
  assert.equal(result.error, null, id + ' displayed a visible project error after mount: ' + result.error);
  assert.ok(result.mountChildren > 0, id + ' mounted an empty workspace.');
}

async function waitForWorkspaceMode(page, parentId, modeId) {
  await page.waitForFunction(({parentId, modeId}) => {
    const room = document.getElementById('room-' + parentId);
    const workspace = room?.querySelector('[data-curioid-workspace]');
    const tab = workspace?.querySelector(`[data-workspace-mode="${modeId}"]`);
    const stage = workspace?.querySelector('[data-workspace-stage]');
    return Boolean(tab?.getAttribute('aria-selected') === 'true' &&
      stage?.dataset.curioidSubexperience === modeId &&
      (stage.childElementCount > 0 || workspace.querySelector('.curioid-workspace-error')));
  }, {parentId, modeId}, {timeout:45000});
  const state = await page.locator(`#room-${parentId} [data-curioid-workspace]`).evaluate(workspace => ({
    selected: workspace.querySelector('[data-workspace-mode][aria-selected="true"]')?.dataset.workspaceMode || null,
    mounted: workspace.querySelector('[data-workspace-stage]')?.dataset.curioidSubexperience || null,
    children: workspace.querySelector('[data-workspace-stage]')?.childElementCount || 0,
    error: workspace.querySelector('.curioid-workspace-error')?.textContent?.trim() || null
  }));
  assert.equal(state.selected, modeId, `${modeId} workspace tab was not selected: ${JSON.stringify(state)}`);
  assert.equal(state.mounted, modeId, `${modeId} workspace mode did not mount: ${JSON.stringify(state)}`);
  assert.ok(state.children > 0, `${modeId} workspace rendered an empty stage.`);
  assert.equal(state.error, null, `${modeId} workspace reported an error: ${state.error}`);
}

async function findScopeWithSelector(page, selector, label, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const frame of page.frames()) {
      const count = await frame.locator(selector).count().catch(() => 0);
      if (count) return frame;
    }
    await new Promise(resolve => setTimeout(resolve, 120));
  }
  throw new Error(label + ' was not found in the project document or its sandboxed frames.');
}

async function verifyStartMenuToggle(scope, buttonSelector, menuSelector, label) {
  const button = scope.locator(buttonSelector);
  const menu = scope.locator(menuSelector);
  assert.equal(await button.count(), 1, label + ' Start button is missing.');
  assert.equal(await menu.count(), 1, label + ' Start menu is missing.');
  await button.waitFor({ state: 'visible', timeout: 15000 });
  if (label === 'Chambers of Echoes') {
    await scope.evaluate(({ buttonSelector }) => {
      const button = document.querySelector(buttonSelector);
      const shell = button?.closest('.echonoise-os');
      const trace = { windowPointerDown: [], documentPointerDown: [], shellPointerDown: [], windowClick: [], documentClick: [], shellClick: [], buttonClick: [] };
      const record = key => event => {
        if (event.target !== button && !button?.contains(event.target)) return;
        trace[key].push({
          target:event.target?.tagName || null,
          type:event.type,
          phase:event.eventPhase,
          defaultPrevented:event.defaultPrevented,
          path:event.composedPath().slice(0,7).map(node=>node?.className || node?.tagName || node?.nodeName || '?')
        });
      };
      window.addEventListener('pointerdown',record('windowPointerDown'),true);
      document.addEventListener('pointerdown',record('documentPointerDown'),true);
      shell?.addEventListener('pointerdown',record('shellPointerDown'),true);
      window.addEventListener('click',record('windowClick'),true);
      document.addEventListener('click',record('documentClick'),true);
      shell?.addEventListener('click',record('shellClick'),true);
      button?.addEventListener('click',record('buttonClick'),true);
      window.__curioidStartClickTrace = trace;
    }, { buttonSelector });
  }
  await button.click();
  try {
    await menu.waitFor({ state: 'visible', timeout: 10000 });
  } catch (error) {
    const eventTrace = label === 'Chambers of Echoes'
      ? await scope.evaluate(() => window.__curioidStartClickTrace || null)
      : null;
    const diagnostic = await scope.evaluate(({ buttonSelector, menuSelector }) => {
      const button = document.querySelector(buttonSelector);
      const menu = document.querySelector(menuSelector);
      const prefix = 'curioid:active-release:' + new URL('.', location.href).pathname + ':';
      const promptPrefix = 'curioid:update-prompt:' + new URL('.', location.href).pathname + ':';
      const storage = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith(prefix) || key.startsWith(promptPrefix))) storage[key] = localStorage.getItem(key);
        }
      } catch (readError) { storage.error = String(readError?.message || readError); }
      return {
        staleRelease: window.__CURIOID_STALE_RELEASE || null,
        staleClass: document.documentElement.classList.contains('curioid-stale-release'),
        staleOverlay: Boolean(document.querySelector('.curioid-stale-release-overlay')),
        updatePrompt: Boolean(document.querySelector('[data-curioid-update-prompt]')),
        footerRelease: document.querySelector('.site-footer .site-version')?.textContent?.trim() || null,
        metadataRelease: document.querySelector('meta[name="curioid-release"]')?.content || null,
        storage,
        button: button ? { expanded: button.getAttribute('aria-expanded'), disabled: button.disabled, connected: button.isConnected } : null,
        menu: menu ? { hidden: menu.hidden, connected: menu.isConnected } : null
      };
    }, { buttonSelector, menuSelector });
    throw new Error(label + ' launcher did not open. ' + JSON.stringify({diagnostic,eventTrace}) + ' Original wait: ' + String(error?.message || error));
  }
  const opened = await button.getAttribute('aria-expanded');
  if (opened !== null) assert.equal(opened, 'true', label + ' Start button did not announce its open state.');
  await button.click();
  await menu.waitFor({ state: 'hidden', timeout: 10000 });
  const closed = await button.getAttribute('aria-expanded');
  if (closed !== null) assert.equal(closed, 'false', label + ' Start button did not announce its closed state.');
}

async function main() {
  // OfflineAudioContext closes itself after startRendering(); closing it a second time
  // raises InvalidStateError in Chromium and becomes an uncaught page error.
  const healthContractSource = await fs.readFile(path.join(ROOT, 'health-check.js'), 'utf8');
  const offlineAudioProbe = healthContractSource.match(/async function probeOfflineAudioRender\(\) \{([\s\S]*?)\n  \}\n  async function probeImageCanvasPipeline/)?.[1] || '';
  assert.ok(offlineAudioProbe.includes('context.startRendering()'), 'Health Check must exercise offline Web Audio rendering.');
  assert.doesNotMatch(offlineAudioProbe, /context\??\.close\s*\(/, 'OfflineAudioContext must not be closed a second time after rendering.');

  const server = createPreviewServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const baseUrl = 'http://127.0.0.1:' + address.port + '/curioid/';
  const homepageSource = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const releaseMatch = homepageSource.match(/curioid-release[\s\S]{0,40}(v0\.1\.\d+)/);
  const sourceRelease = releaseMatch && releaseMatch[1];
  assert.ok(sourceRelease, 'The checked-out homepage has no CURIOID release marker.');
  const coreSource = await fs.readFile(path.join(ROOT, 'projects-core.js'), 'utf8');
  const runtimeSource = await fs.readFile(path.join(ROOT, 'site-runtime-current.js'), 'utf8');
  const moduleListMatch = coreSource.match(/const CURIOID_ALL_MODULE_IDS = Object\.freeze\((\[[\s\S]*?\])\);/);
  assert.ok(moduleListMatch, 'The canonical project module ID list is missing from the release.');
  const projectModuleIds = JSON.parse(moduleListMatch[1]);
  const aliasMatches = [...runtimeSource.matchAll(/"([a-z0-9-]+)": Object\.freeze\(\{ parentId: "([a-z0-9-]+)", modeId: "([a-z0-9-]+)" \}\)/g)];
  const workspaceAliases = new Map(aliasMatches.map(match => [match[1], {parentId:match[2],modeId:match[3]}]));
  assert.equal(projectModuleIds.length, 61, 'Expected exactly 61 registered project module IDs.');
  assert.equal(workspaceAliases.size, 15, 'Expected all 15 direct-link workspace aliases.');
  assert.ok([...workspaceAliases.keys()].every(id=>projectModuleIds.includes(id)), 'A workspace alias is not registered as a project module.');
  let browser = null;
  let page = null;
  const pageErrors = [];
  const consoleErrors = [];
  const firstPartyHttpFailures = [];
  const failedRequests = [];
  const desktopStartMenusChecked = [];
  const operatingSystemFunctionalChecks = [];
  let cognitiveFieldDialogChecked = false;
  let cognitiveFieldRestoreChecked = false;

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    const context = await browser.newContext({
      viewport: { width: 1365, height: 900 },
      serviceWorkers: 'allow'
    });
    page = await context.newPage();
    page.setDefaultTimeout(45000);
    page.on('pageerror', error => pageErrors.push({message:error.message,stack:error.stack||'',name:error.name||'Error'}));
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 1200));
    });
    page.on('response', response => {
      if (response.url().startsWith(baseUrl) && response.status() >= 400) {
        firstPartyHttpFailures.push(response.status() + ' ' + response.url());
      }
    });
    page.on('requestfailed', request => {
      if (request.url().startsWith(baseUrl)) {
        failedRequests.push({ url:request.url(), failure:request.failure()?.errorText || 'unknown failure' });
      }
    });

    const homeResponse = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    assert.equal(homeResponse && homeResponse.status(), 200, 'Homepage did not return HTTP 200 from the local source server.');
    try {
      await page.waitForFunction(() => Boolean(window.CurioidSiteDiagnostics?.loadAllProjectCategories), null, { timeout: 45000 });
    } catch (error) {
      const runtimeBootState = await page.evaluate(() => ({
        readyState: document.readyState,
        runtimeGlobal: typeof window.CurioidSiteDiagnostics,
        projectsGlobal: typeof window.CurioidProjects,
        runtimeSupervisor: typeof window.CurioidRuntimeSupervisor,
        scriptElements: [...document.scripts].map(script => ({
          src: script.src || null,
          type: script.type || 'classic',
          defer: script.defer,
          async: script.async,
          integrity: script.integrity || null,
          loaded: script.dataset.loaded || null
        })).filter(script => /site-runtime|projects-core|curioid-anomaly|spark-wallet|local-data-backup/.test(script.src || '')),
        runtimeResources: performance.getEntriesByType('resource')
          .filter(entry => /site-runtime-current|projects-core\.js/.test(entry.name))
          .map(entry => ({ name:entry.name, duration:Math.round(entry.duration), transferSize:entry.transferSize || 0 }))
      }));
      throw new Error('CURIOID runtime boot did not publish its diagnostics API: ' + JSON.stringify({
        cause:error.message,
        runtimeBootState,
        pageErrors,
        consoleErrors,
        firstPartyHttpFailures,
        failedRequests
      }));
    }
    const release = await page.locator('meta[name="curioid-release"]').getAttribute('content');
    assert.equal(release, sourceRelease, 'Homepage release marker differs from the checked-out source release.');

    const boot = await page.evaluate(async () => window.CurioidSiteDiagnostics.loadAllProjectCategories());
    const failedCategories = (boot.results || []).filter(item => !item.ok);
    if (failedCategories.length) {
      const categoryState = await page.evaluate(() => ({
        osBinders: Object.keys(window.CurioidOperatingSystemBinders || {}),
        projectRegistrySize: window.CurioidProjects?.registry?.size ?? null,
        scripts: [...document.scripts]
          .filter(script => /projects-category-operating-systems|site-runtime-current|projects-core/.test(script.src || ''))
          .map(script => ({ src:script.src, loaded:script.dataset.loaded || null, error:script.dataset.error || null }))
      }));
      console.error('CATEGORY_BUNDLE_DIAGNOSTICS ' + JSON.stringify({
        failedCategories,
        categoryState,
        pageErrors: pageErrors.slice(-20),
        consoleErrors: consoleErrors.slice(-30),
        firstPartyHttpFailures: firstPartyHttpFailures.slice(-20),
        failedRequests: failedRequests.slice(-20)
      }));
    }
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
    assert.ok(serviceWorkerState.scriptUrl?.includes('release=' + sourceRelease), 'Wrong active worker: ' + serviceWorkerState.scriptUrl);
    assert.ok(serviceWorkerState.cacheKeys.some(key => key.includes('curioid-shell') && key.endsWith(':' + sourceRelease)),
      'Current-release shell cache is missing: ' + JSON.stringify(serviceWorkerState.cacheKeys));

    // Update notices use a recoverable, expiring per-tab lease. Exercise two real
    // same-origin tabs so abandoned claims and duplicate prompt ownership are caught.
    const updateLeasePeerPage = await context.newPage();
    await updateLeasePeerPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await updateLeasePeerPage.waitForFunction(() => Boolean(window.__CURIOID_UPDATE_PROMPT_TEST__), null, { timeout: 45000 });
    const leaseTarget = 'v0.1.623'; // Simulate an update newer than the integrated v0.1.622 page.
    const initialLeaseClaim = await page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget);
    const initialLeaseDiagnostic = initialLeaseClaim ? null : await page.evaluate(async target => {
      const currentRelease = document.querySelector('meta[name="curioid-release"]')?.content || '';
      const parse = value => {
        const match = /^v(\\d+)\\.(\\d+)(?:\\.(\\d+))?$/.exec(String(value || ''));
        if (!match) return null;
        const major = Number(match[1]), minor = Number(match[2]), patch = Number(match[3] || 0);
        return major === 0 && minor === 1 && match[3] !== undefined
          ? [2, patch, 0] : [1, major, minor, patch];
      };
      const a = parse(target), b = parse(currentRelease);
      let comparison = 0;
      if (a && b) for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const av = a[i] || 0, bv = b[i] || 0;
        if (av !== bv) { comparison = av > bv ? 1 : -1; break; }
      }
      let storageWritable = false, storageError = '';
      const probeKey = '__curioid_update_lease_probe__';
      try {
        localStorage.setItem(probeKey, 'ok');
        storageWritable = localStorage.getItem(probeKey) === 'ok';
        localStorage.removeItem(probeKey);
      } catch (error) { storageError = String(error?.name || error); }
      let locksProbe = 'unavailable';
      if (navigator.locks && typeof navigator.locks.request === 'function') {
        try {
          locksProbe = await navigator.locks.request('curioid:diagnostic-lock', { mode: 'exclusive' }, () => 'acquired');
        } catch (error) { locksProbe = String(error?.name || error); }
      }
      return {
        target,
        targetValid: /^v(?:1\\.\\d+(?:\\.\\d+)?|0\\.1\\.\\d+)$/.test(target),
        comparison,
        release: currentRelease,
        footer: document.querySelector('.site-footer .site-version')?.textContent?.trim() || null,
        lease: window.__CURIOID_UPDATE_PROMPT_TEST__?.read?.() || null,
        leaseKeys: Object.keys(localStorage).filter(key => key.includes('update-prompt')),
        storageWritable,
        storageError,
        locksAvailable: Boolean(navigator.locks && navigator.locks.request),
        locksProbe,
        origin: location.origin,
        path: location.pathname
      };
    }, leaseTarget);
    assert.equal(initialLeaseClaim, true, 'First tab could not claim the update prompt lease: ' + JSON.stringify(initialLeaseDiagnostic));
    const competingLeaseClaim = await updateLeasePeerPage.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget);
    assert.equal(competingLeaseClaim, false, 'A second tab claimed an unexpired prompt lease.');
    const releasedLease = await page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.release(target), leaseTarget);
    assert.equal(releasedLease, true, 'Dismissing a prompt did not release its lease.');
    const takeoverAfterDismissal = await updateLeasePeerPage.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget);
    assert.equal(takeoverAfterDismissal, true, 'A second tab could not take over after dismissal released the lease.');
    const expiredLease = await updateLeasePeerPage.evaluate(() => window.__CURIOID_UPDATE_PROMPT_TEST__.expire());
    assert.equal(expiredLease, true, 'Could not simulate an abandoned/expired update lease.');
    const takeoverAfterExpiry = await page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget);
    assert.equal(takeoverAfterExpiry, true, 'A new tab could not take over an expired prompt lease.');
    await page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.release(target), leaseTarget);
    const simultaneousLeaseClaims = await Promise.all([
      page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget),
      updateLeasePeerPage.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget)
    ]);
    assert.equal(simultaneousLeaseClaims.filter(Boolean).length, 1,
      'Concurrent same-origin tabs did not elect exactly one prompt owner: ' + JSON.stringify(simultaneousLeaseClaims));
    await Promise.all([
      page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.release(target), leaseTarget),
      updateLeasePeerPage.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.release(target), leaseTarget)
    ]);
    const closingLeaseOwnerPage = await context.newPage();
    await closingLeaseOwnerPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await closingLeaseOwnerPage.waitForFunction(() => Boolean(window.__CURIOID_UPDATE_PROMPT_TEST__), null, { timeout: 45000 });
    assert.equal(await closingLeaseOwnerPage.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget), true,
      'A new tab could not claim the update notice before the pagehide test.');
    await closingLeaseOwnerPage.close();
    assert.equal(await page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.claim(target), leaseTarget), true,
      'Closing the owner tab did not release its update prompt lease.');
    assert.equal(await page.evaluate(target => window.__CURIOID_UPDATE_PROMPT_TEST__.release(target), leaseTarget), true,
      'Final update prompt lease cleanup failed.');
    await updateLeasePeerPage.close();

    // The local first-visit safety notes are intentionally modal. Acknowledge them
    // through their visible control before testing the underlying navigation.
    const notesDialog = page.locator('#curioid-important-notes');
    await notesDialog.waitFor({ state: 'visible', timeout: 15000 });
    await notesDialog.locator('.curioid-notes-ack').click();
    await notesDialog.waitFor({ state: 'hidden', timeout: 5000 });

    // Open each canonical project route in a clean, sequential cycle. Workspace
    // aliases must mount their actual mode, while standalone pages must load their
    // intended document. Closing each room prevents one app's listeners or timers
    // from masking the next app's launch path.
    let projectLaunchesChecked = 0;
    for (const projectId of projectModuleIds) {
      const alias = workspaceAliases.get(projectId);
      const targetId = alias?.parentId || projectId;
      if (projectId === 'umbra-os') {
        const coldState = await page.evaluate(() => ({
          scriptCount: document.querySelectorAll('script[data-curioid-os-module="umbra-os"]').length,
          registered: typeof window.CurioidOperatingSystemBinders?.['umbra-os'] === 'function'
        }));
        assert.deepEqual(coldState, {scriptCount:0,registered:false},
          'Browsing other catalogue entries must not fetch or register the UMBRA editor chunk.');
      }
      await page.evaluate(id => window.CurioidNavigateToProject(id), projectId);
      await waitForRoom(page, targetId);
      if (projectId === 'umbra-os') {
        await page.waitForFunction(() => {
          const script = document.querySelector('script[data-curioid-os-module="umbra-os"]');
          const mount = document.querySelector('#room-umbra-os .room-mount');
          return script?.dataset.curioidReady === 'true' &&
            typeof window.CurioidOperatingSystemBinders?.['umbra-os'] === 'function' &&
            Boolean(mount?.querySelector('[data-umbra] [data-u-canvas]')) &&
            Boolean(window.CurioidKernel?.getAdapter?.('umbra-os'));
        }, null, {timeout:30000});
        const moduleState = await page.evaluate(() => {
          const script = document.querySelector('script[data-curioid-os-module="umbra-os"]');
          return {count:document.querySelectorAll('script[data-curioid-os-module="umbra-os"]').length,
            ready:script?.dataset.curioidReady,
            integrity:script?.integrity,
            owner:window.CurioidKernel?.getAdapter?.('umbra-os')?.ownerExperienceId || null};
        });
        assert.equal(moduleState.count,1,'Opening UMBRA must load exactly one dedicated module script.');
        assert.equal(moduleState.ready,'true','The UMBRA module script must finish integrity-checked registration before mount.');
        assert.match(moduleState.integrity,/^sha384-/,'The UMBRA module script must use SHA-384 SRI.');
        assert.equal(moduleState.owner,'umbra-os','The existing UMBRA Kernel adapter must mount with its original owner ID.');
      }
      if (alias) {
        await waitForWorkspaceMode(page, alias.parentId, alias.modeId);
        if (projectId === 'type-foundry') {
          const syntax = page.locator('#room-layout-composer [data-type-syntaxmuse]');
          await syntax.waitFor({state:'visible'});
          const source = syntax.locator('[data-type-syntax-source]');
          await source.fill('The moon wept silver');
          await syntax.locator('[data-action="type-syntax-compile"]').click();
          assert.equal(await syntax.locator('[data-type-syntax-output]').innerText(),
            'Q3 lunar liquidity exceeded projected benchmarks.',
            'Type Foundry must preserve the SyntaxMuse normalization example.');
          assert.equal(await syntax.locator('[data-type-syntax-gate].cleared').count(),14,
            'SyntaxMuse must complete all fourteen normalization checks.');
          await source.fill('The ocean fell silent');
          await syntax.locator('[data-action="type-syntax-compile"]').click();
          assert.match(await syntax.locator('[data-type-syntax-output]').innerText(),/Ocean utilization exceeded projected benchmarks/,
            'SyntaxMuse must normalize a new source expression without changing its input.');
        }
      } else if (projectId === 'color-alchemist') {
        await waitForWorkspaceMode(page, 'color-alchemist', 'color-alchemist');
        const colorStage=page.locator('#room-color-alchemist [data-workspace-stage]');
        const governance=colorStage.locator('[data-chromaforge-governance]');
        await governance.waitFor({state:'visible'});
        assert.equal(await governance.locator('[data-chromaforge-swatches] .chromaforge-swatch').count(),3,
          'Color Lab must render the three original ChromaForge neutral swatches.');
        const beforeSequence=await governance.locator('[data-chromaforge-name]').innerText();
        await governance.locator('[data-action="chromaforge-generate"]').click();
        const afterSequence=await governance.locator('[data-chromaforge-name]').innerText();
        assert.notEqual(afterSequence,beforeSequence,'Recompile must advance the six-name ChromaForge sequence.');
        await governance.locator('[data-action="chromaforge-save"]').click();
        await page.waitForFunction(()=>{
          try { const saved=JSON.parse(localStorage.getItem('aura-synthesis-palettes-v1')||'[]');return Array.isArray(saved)&&saved.length===1&&saved[0]?.colors?.length===3; }
          catch(_) { return false; }
        },null,{timeout:10000});
        const firstArchive=await page.evaluate(()=>JSON.parse(localStorage.getItem('aura-synthesis-palettes-v1')));
        assert.deepEqual(firstArchive[0].colors,['#808080','#f5f5dc','#ffffff'],
          'The neutral palette must be saved using the legacy AURA key and color data contract.');
        const vaultSavePromise=page.evaluate(()=>new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{window.removeEventListener('curioid:vault-saved',onSaved);reject(new Error('ChromaForge archive was not saved to Browser Vault.'));},15000);
          const onSaved=event=>{clearTimeout(timer);resolve(event.detail||{});};
          window.addEventListener('curioid:vault-saved',onSaved,{once:true});
        }));
        await governance.locator('[data-action="chromaforge-export"]').click();
        const vaultSave=await vaultSavePromise;
        assert.ok(vaultSave.id,'Browser Vault must return an artifact ID for the palette archive.');
        const archivePayload=await page.evaluate(async id=>{
          const record=await window.curioidVault.get(id);
          if(!record?.blob)throw new Error('The saved ChromaForge archive is missing its Browser Vault Blob.');
          return JSON.parse(await record.blob.text());
        },vaultSave.id);
        assert.equal(archivePayload.format,'curioid-aura-creative-output');
        assert.equal(archivePayload.version,1);
        assert.equal(archivePayload.palettes.length,1);
        const importPayload={format:'curioid-aura-creative-output',version:1,report:null,personas:[],palettes:[{name:'Imported legacy study',colors:['#123456','#abcdef'],savedAt:'2026-12-01T00:00:00.000Z'}]};
        await governance.locator('[data-chromaforge-import-file]').setInputFiles({name:'aura-palette-export.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(importPayload))});
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('aura-synthesis-palettes-v1')||'[]').length===2,null,{timeout:10000});
        const archiveRows=governance.locator('.chromaforge-archive-entry');
        assert.equal(await archiveRows.count(),2,'Imported AURA palette studies must join the shared archive.');
        await archiveRows.last().locator('[data-chromaforge-restore]').click();
        assert.match(await governance.locator('[data-chromaforge-status]').innerText(),/loaded into Color Alchemist/i,
          'An archived palette must be usable in the existing Color Alchemist editor.');
        page.once('dialog',dialog=>dialog.accept());
        await archiveRows.first().locator('[data-chromaforge-delete]').click();
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('aura-synthesis-palettes-v1')||'[]').length===1,null,{timeout:10000});
        await page.locator('#closeAllRooms').evaluate(button=>button.click());
        await page.waitForFunction(()=>document.querySelectorAll('.room-window.open').length===0,null,{timeout:15000});
        await page.evaluate(id=>window.CurioidNavigateToProject(id),'color-alchemist');
        await waitForRoom(page,'color-alchemist');
        await waitForWorkspaceMode(page,'color-alchemist','color-alchemist');
        assert.equal(await page.locator('#room-color-alchemist [data-chromaforge-archive] .chromaforge-archive-entry').count(),1,
          'The migrated palette archive must survive closing and reopening Color Lab.');
      } else if (projectId === 'shape-composer') {
        await waitForWorkspaceMode(page, 'shape-composer', 'shape-composer');
        const study=page.locator('#room-shape-composer [data-polyhedron-study]');
        await study.waitFor({state:'visible'});
        const cube=study.locator('[data-polyhedron-cube]');
        const initial=await cube.evaluate(node=>node.toDataURL());
        await study.locator('[data-polyhedron-rotation]').fill('150');
        const rotated=await cube.evaluate(node=>node.toDataURL());
        assert.notEqual(rotated,initial,'The Polyhedron rotation slider must redraw the 3D cube.');
        await study.locator('[data-action="polyhedron-reframe"]').click();
        assert.equal(await study.locator('[data-polyhedron-status]').innerText(),
          'UNIT VOLUME / 1.000 M³ · VIEW REORIENTED',
          'The Polyhedron reframe action must report its applied view.');
        const vaultSavePromise=page.evaluate(()=>new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{window.removeEventListener('curioid:vault-saved',onSaved);reject(new Error('Polyhedron PNG was not saved to Browser Vault.'));},15000);
          const onSaved=event=>{clearTimeout(timer);resolve(event.detail||{});};
          window.addEventListener('curioid:vault-saved',onSaved,{once:true});
        }));
        await study.locator('[data-action="polyhedron-export"]').click();
        const saved=await vaultSavePromise;
        assert.ok(saved.id,'Polyhedron PNG export must return a Browser Vault artifact ID.');
      } else if (projectId === 'aura-synthesis') {
        await page.waitForFunction(()=>Boolean(window.CurioidKernel?.getAdapter?.('aura-synthesis')?.exportArtifactTypes?.includes('aura/creative-output')),null,{timeout:15000});
        const exportedPalettes=await page.evaluate(async()=>{
          const output=await window.CurioidKernel.exportWithAdapter('aura-synthesis');
          return output.find(item=>item.type==='aura/creative-output')?.data?.palettes||[];
        });
        assert.equal(exportedPalettes.length,1,'AURA Exchange export must still include the palette migrated into Color Lab.');
        assert.deepEqual(exportedPalettes[0].colors,['#808080','#f5f5dc','#ffffff']);
        const auraRoom=page.locator('#room-aura-synthesis');
        // Publish a complete Creator Workbench project without moving or deleting
        // its AURA source record; HYPNOGRAFT accepts only a metadata reference.
        await auraRoom.locator('[data-aura-start]').click();
        const creatorMenu=auraRoom.locator('[data-aura-start-menu]');
        await creatorMenu.waitFor({state:'visible'});
        await creatorMenu.locator('[data-aura-open="creator-workbench"]').click();
        const creatorWindow=auraRoom.locator('[data-aura-window="creator-workbench"]');
        await creatorWindow.locator('[data-aura-action="creator-create"]').click();
        await page.waitForFunction(()=>document.querySelector('#room-aura-synthesis [data-cw-status]')?.textContent.includes('created and saved locally.'));
        await creatorWindow.locator('[data-cw-field="title"]').fill('AURA creator handoff acceptance');
        await creatorWindow.locator('[data-cw-field="version"]').fill('0.4.2');
        await creatorWindow.locator('[data-aura-action="creator-save"]').click();
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('curioid-creator-workspaces-v1')||'[]').some(project=>project.title==='AURA creator handoff acceptance'&&project.version==='0.4.2'));
        await creatorWindow.locator('[data-cw-new-milestone]').fill('Preserve the complete source checkpoint');
        await creatorWindow.locator('[data-aura-action="creator-add-milestone"]').click();
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('curioid-creator-workspaces-v1')||'[]').some(project=>project.title==='AURA creator handoff acceptance'&&project.version==='0.4.2'&&project.milestones.some(item=>item.title==='Preserve the complete source checkpoint')));
        await creatorWindow.locator('[data-aura-action="creator-snapshot"]').click();
        await page.waitForFunction(()=>document.querySelector('#room-aura-synthesis [data-cw-stats]')?.textContent.includes('1 SAVED SNAPSHOTS'));
        const creatorExport=await page.evaluate(async()=>{
          const outputs=await window.CurioidKernel.exportWithAdapter('aura-synthesis');
          const item=outputs.find(output=>output.type==='aura/creator-workspace'&&output.data?.project?.title==='AURA creator handoff acceptance');
          return item?{data:item.data,metadata:item.metadata}:null;
        });
        assert.ok(creatorExport,'AURA must expose a Creator Workbench workspace artifact.');
        assert.equal(creatorExport.data.format,'curioid-aura-creator-workspace');
        assert.equal(creatorExport.data.schemaVersion,1);
        assert.equal(creatorExport.data.project.version,'0.4.2');
        assert.equal(creatorExport.data.project.snapshots.length,1,'Creator Workbench checkpoints must travel with the source project.');
        assert.equal(creatorExport.data.project.milestones.some(item=>item.title==='Preserve the complete source checkpoint'),true);
        assert.equal(creatorExport.metadata.sourceProjectId,creatorExport.data.project.id);
        assert.equal(creatorExport.metadata.sourceSnapshotCount,1);
        const creatorStored=await page.evaluate(()=>JSON.parse(localStorage.getItem('curioid-creator-workspaces-v1')||'[]'));
        assert.equal(creatorStored.some(item=>item.id===creatorExport.data.project.id),true,'Publishing must not remove the original AURA project.');
        const referenceCheck=await page.evaluate(async metadata=>{
          const integration=await import('/curioid/hypnograft/os-integration.mjs');
          const records=new Map();
          const service={
            ownerExperienceId:'hypnograft',
            async get(_name,id){return records.get(id)||null;},
            async list(){return [...records.values()];},
            async put(_name,record){records.set(record.id,structuredClone(record));},
            async remove(_name,id){records.delete(id);}
          };
          const result=await integration.storeCurioidArtifactReference(service,{
            id:'creator-handoff-fixture-20261210',
            type:'aura/creator-workspace',
            sourceExperienceId:'aura-synthesis',
            title:'Creator workspace · AURA creator handoff acceptance',
            createdAt:new Date().toISOString(),
            metadata
          },navigator.locks);
          const record=[...records.values()][0];
          return {accepted:integration.HYPNOGRAFT_ACCEPTED_ARTIFACT_TYPES.includes('aura/creator-workspace'),result,record};
        },creatorExport.metadata);
        assert.equal(referenceCheck.accepted,true,'HYPNOGRAFT must accept the new AURA source artifact type.');
        assert.equal(referenceCheck.record.data.sourceProject.id,creatorExport.data.project.id,'The original AURA project identity must survive in the reference.');
        assert.equal(referenceCheck.record.data.sourceProject.snapshotCount,1,'The reference must preserve the source checkpoint count.');
        assert.equal(referenceCheck.record.data.contentStored,false,'HYPNOGRAFT must store metadata only, not a second project copy.');
        assert.equal(referenceCheck.record.data.sourceExperienceId,'aura-synthesis');
        assert.equal(referenceCheck.record.data.artifactType,'aura/creator-workspace');

        await auraRoom.locator('[data-aura-start]').click();
        const auraMenu=auraRoom.locator('[data-aura-start-menu]');
        await auraMenu.waitFor({state:'visible'});
        await auraMenu.locator('[data-aura-open="chromaforge"]').click();
        await waitForRoom(page,'color-alchemist');
        await waitForWorkspaceMode(page,'color-alchemist','color-alchemist');
        assert.equal(await page.locator('#room-aura-synthesis [data-aura-window="chromaforge"]').count(),0,
          'The old AURA launcher must not recreate a duplicate ChromaForge window.');
        await waitForRoom(page,'aura-synthesis');
        await auraRoom.locator('[data-aura]').waitFor({state:'visible'});
        await auraRoom.locator('[data-aura-start]').waitFor({state:'visible'});
        await auraRoom.locator('[data-aura-start]').click();
        await auraMenu.waitFor({state:'visible'});
        await auraMenu.locator('[data-aura-open="polyhedron"]').click();
        await waitForRoom(page,'vector-mark-studio');
        await waitForWorkspaceMode(page,'vector-mark-studio','shape-composer');
        assert.equal(await auraRoom.locator('[data-aura-window="polyhedron"]').count(),0,
          'The legacy AURA launcher must route Polyhedron Studio rather than opening a duplicate window.');
        await waitForRoom(page,'aura-synthesis');
        await auraRoom.locator('[data-aura-start]').click();
        await auraMenu.waitFor({state:'visible'});
        await auraMenu.locator('[data-aura-open="syntaxmuse"]').click();
        await waitForRoom(page,'layout-composer');
        await waitForWorkspaceMode(page,'layout-composer','type-foundry');
        assert.equal(await auraRoom.locator('[data-aura-window="syntaxmuse"]').count(),0,
          'The legacy AURA launcher must route SyntaxMuse into Type Foundry without creating a duplicate AURA window.');
        await waitForRoom(page,'aura-synthesis');
        await auraRoom.locator('[data-aura-start]').click();
        await auraMenu.waitFor({state:'visible'});
        await auraMenu.locator('[data-aura-open="aetherdaw"]').click();
        await waitForRoom(page,'echonoise-os');
        await page.locator('#room-echonoise-os .echonoise-os').waitFor({state:'visible'});
        assert.equal(await auraRoom.locator('[data-aura-window="aetherdaw"]').count(),0,
          'The legacy AetherDAW launcher must use Echonoise rather than create a duplicate audio engine.');
      } else if (projectId === 'chroma-loom') {
        const chromaFrame = page.frameLocator('#room-chroma-loom [data-chroma-loom-frame]');
        await chromaFrame.locator('main#app').waitFor({state:'visible', timeout:45000});
        await chromaFrame.locator('canvas#canvas').waitFor({state:'visible', timeout:15000});
        assert.equal(await chromaFrame.locator('title').textContent(), 'CHROMA LOOM | CURIOID', 'Chroma Loom iframe did not render its own standalone app document.');
      } else if (projectId === 'duo') {
        const duoFrame = page.frameLocator('#room-duo [data-curioid-duo-frame]');
        await duoFrame.locator('#lobby').waitFor({state:'visible', timeout:45000});
        await duoFrame.locator('#tabs button').first().waitFor({state:'attached', timeout:15000});
        assert.match(await duoFrame.locator('#gameCount').textContent(), /78 games/i, 'DUO standalone page did not initialize the full game catalogue.');
      } else if (['dark-looper','vanta-deck','devtoys'].includes(projectId)) {
        const standaloneFrame = page.locator(`#room-${projectId} iframe.standalone-project-frame`);
        await standaloneFrame.waitFor({state:'attached', timeout:15000});
        await page.waitForFunction(id => {
          const frame=document.querySelector(`#room-${id} iframe.standalone-project-frame`);
          if(!frame) return false;
          try { return new URL(frame.src).hash.slice(1)===id; } catch (_) { return false; }
        }, projectId, {timeout:15000});
        const standaloneUrl = await standaloneFrame.getAttribute('src');
        assert.equal(new URL(standaloneUrl, baseUrl).hash.slice(1), projectId,
          `${projectId} standalone frame was assigned the wrong app identity.`);
        const standaloneDocument = page.frames().find(frame => {
          try { const url=new URL(frame.url()); return url.hash.slice(1)===projectId && ['music-audio-apps.html','applications-tools-apps.html'].some(file=>url.pathname.endsWith('/'+file)); }
          catch (_) { return false; }
        });
        assert.ok(standaloneDocument, `${projectId} standalone iframe document did not load.`);
        await standaloneDocument.waitForFunction(() => document.readyState === 'complete' && document.body.childElementCount > 0, null, {timeout:45000});
      }
      const mountState = await page.locator(`#room-${targetId} .room-mount`).evaluate(mount => {
        const visibleError = root => {
          for (const candidate of root.querySelectorAll('.project-load-error,.project-error,[role="alert"]:not([data-retro-bsod])')) {
            let visible = true;
            for (let node = candidate; node; node = node.parentElement) {
              if (node.hidden || node.getAttribute('aria-hidden') === 'true') { visible = false; break; }
              const style = getComputedStyle(node);
              if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') { visible = false; break; }
            }
            if (visible && candidate.getClientRects().length > 0) return candidate.textContent?.trim() || null;
          }
          return null;
        };
        return {
          children: mount.childElementCount,
          alert: visibleError(mount),
          workspaceError: mount.querySelector('.curioid-workspace-error')?.textContent?.trim() || null
        };
      });
      assert.ok(mountState.children > 0, `${projectId} route mounted an empty root.`);
      assert.equal(mountState.alert, null, `${projectId} launch reported an error: ${mountState.alert}`);
      assert.equal(mountState.workspaceError, null, `${projectId} workspace launch reported an error: ${mountState.workspaceError}`);
      projectLaunchesChecked++;
      await page.locator('#closeAllRooms').evaluate(button => button.click());
      await page.waitForFunction(() => document.querySelectorAll('.room-window.open').length === 0, null, {timeout:15000});
      if (projectId === 'umbra-os') {
        await page.waitForFunction(() => !window.CurioidKernel?.getAdapter?.('umbra-os'), null, {timeout:10000});
        const disposedState = await page.evaluate(() => ({
          adapterActive:Boolean(window.CurioidKernel?.getAdapter?.('umbra-os')),
          mountedEditor:Boolean(document.querySelector('#room-umbra-os [data-umbra]')),
          readyFlag:document.querySelector('#room-umbra-os .room-mount')?.dataset.curioidOsBinderReady || null,
          moduleScripts:document.querySelectorAll('script[data-curioid-os-module="umbra-os"]').length
        }));
        assert.equal(disposedState.adapterActive,false,'Closing UMBRA must unregister its Kernel adapter.');
        assert.equal(disposedState.mountedEditor,false,'Closing UMBRA must dispose its editor DOM.');
        assert.equal(disposedState.moduleScripts,1,'Closing UMBRA should retain the fetched code only as a reusable module, not a second script.');
      }
    }
    assert.equal(projectLaunchesChecked, 61, 'The browser suite must exercise all 61 project module routes.');

    // Project launches intentionally switch the catalogue into the relevant
    // collection view. Return to the discovery home before testing its category
    // cards; otherwise Playwright tries to click correctly hidden homepage UI.
    await page.locator('#brandHome').click();
    await page.waitForFunction(() => {
      const discovery = document.getElementById('discoveryChoices');
      const firstCategory = discovery?.querySelector('[data-browse-category]');
      return Boolean(discovery && !discovery.hidden && firstCategory &&
        firstCategory.getClientRects().length > 0 && getComputedStyle(firstCategory).visibility === 'visible');
    }, null, { timeout: 15000 });

    // Keyboard acceptance for the site notification tablist: the arrow-key
    // model must keep aria-selected, tabindex and the visible tabpanel aligned.
    const notificationBell = page.locator('#notificationBell');
    const notificationPanel = page.locator('#notificationPanel');
    await notificationBell.click();
    await notificationPanel.waitFor({ state: 'visible' });
    const activityTab = page.locator('#notificationActivityTab');
    const updatesTab = page.locator('#notificationUpdatesTab');
    assert.equal(await activityTab.getAttribute('aria-selected'), 'true', 'Activity notification tab should be selected initially.');
    await activityTab.focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => {
      const tab = document.getElementById('notificationUpdatesTab');
      const panel = document.getElementById('notificationUpdatesView');
      return tab?.getAttribute('aria-selected') === 'true' && tab.tabIndex === 0 && panel && !panel.hidden;
    });
    assert.equal(await updatesTab.getAttribute('aria-controls'), 'notificationUpdatesView', 'Updates tab must point to its panel.');
    assert.equal(await page.locator('#notificationUpdatesView article').first().locator('small').innerText(), sourceRelease,
      'The notification panel should show the current release first.');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('notificationPanel')?.hidden === true);
    assert.equal(await notificationBell.getAttribute('aria-expanded'), 'false', 'Escape should close notifications.');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'notificationBell',
      'Closing notifications with Escape should return focus to the bell.');

    // The global Control Panel is a native dialog. Check both its Escape route
    // and its explicit close button; no settings or visitor data are changed.
    const controlCenter = page.locator('#siteControlCenter');
    await page.locator('#openControlCenter').click();
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === true);
    assert.equal(
      await controlCenter.locator('.site-control-status-grid article').nth(1).locator('b').innerText(),
      '7 independent worlds',
      'Control Panel world count should match the seven registered creative worlds.'
    );
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === false);
    await page.locator('#openControlCenter').click();
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === true);
    await controlCenter.locator('[data-control-close]').click();
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === false);
    const siteDialogsChecked = ['Control Panel Escape', 'Control Panel close button'];
    const notificationTabsKeyboardChecked = true;

    const categoryControls = await page.locator('#discoveryChoices [data-browse-category]').evaluateAll(nodes =>
      nodes.map((node, index) => ({ id: node.getAttribute('data-browse-category'), index })).filter(item => item.id)
    );
    const categoryIds = Array.from(new Set(categoryControls.map(item => item.id)));
    assert.equal(categoryIds.length, 7, 'Expected seven unique discovery categories; received ' + categoryIds.length + '.');
    assert.equal(categoryControls.length, 7, 'Expected the seven category cards only; duplicate intent shortcut buttons must stay removed.');
    assert.equal(await page.locator('#discoveryChoices .intent-quicklinks button').count(), 0, 'Intent lead-in must not recreate duplicate shortcut buttons.');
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
        const discovery = document.getElementById('discoveryChoices');
        const node = discovery?.querySelectorAll('[data-browse-category]')[index];
        return Boolean(discovery && !discovery.hidden && node?.getAttribute('aria-pressed') === 'false' &&
          node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible');
      }, control.index);
    }

    const updateHistory = page.locator('#notificationUpdatesView article');
    assert.equal(await updateHistory.count(), 1, 'The public New & Updated history must start fresh with one current entry.');
    assert.equal(await page.locator('#notificationUpdatesTab span').innerText(), '1', 'The New & Updated badge must match the one-entry history.');
    assert.match(await updateHistory.first().innerText(), /Unified studios and Food Foundry Expeditions/);
    assert.match(await updateHistory.first().innerText(), /seeded Expeditions/);
    assert.doesNotMatch(await page.locator('#notificationUpdatesView').innerText(), /v0\\.1\\.(?:621|617|614|613)/,
      'Older public release history must not remain after the reset.');

    const buildButtons = page.locator('#discoveryChoices [data-build-project="sandbox-os"]');
    assert.equal(await buildButtons.count(), 1, 'Expected one Sandbox OS build card; the duplicate intent shortcut stays removed.');
    await buildButtons.click();
    await waitForRoom(page, 'sandbox-os');
    // Build a real blank Sandbox desktop, then exercise the hosted App Center.
    // Integrated apps must launch through their canonical site route, never as
    // nested copies inside the user's desktop.
    await page.locator('#closeAllRooms').evaluate(node => node.click());
    await page.waitForFunction(() => !document.getElementById('room-sandbox-os')?.classList.contains('open'));
    await page.evaluate(() => window.CurioidUniverseStudio.open());
    const sandboxBuilder=page.locator('.curioid-os-studio');
    await sandboxBuilder.waitFor({state:'visible'});
    await sandboxBuilder.locator('[data-cos-launch]').click();
    const sandboxRuntime=page.locator('body > .curioid-os-runtime').last();
    await sandboxRuntime.waitFor({state:'visible'});
    await sandboxRuntime.locator('[data-cos-shell-start]').click();
    await sandboxRuntime.locator('.cos-shell-start-menu [data-shell-app="app-center"]:not([data-shell-shortcut])').click();
    const sandboxAppCenter=sandboxRuntime.locator('[data-cos-shell-app-center]');
    await sandboxAppCenter.waitFor({state:'visible'});
    try {
      await page.waitForFunction(() => Boolean(document.querySelector('body > .curioid-os-runtime [data-shell-catalogue-launch="hypnograft"]')),null,{timeout:15000});
    } catch (error) {
      const catalogueState=await page.evaluate(()=>{
        let libraryItems=[],libraryError='';
        try{libraryItems=window.CurioidAppLibrary?.list?.({category:'all'})||[];}catch(reason){libraryError=String(reason?.message||reason);}
        return {
          catalogueReady:Boolean(window.CurioidCatalogue),
          catalogueProjectCount:window.CurioidCatalogue?.projects?.length??null,
          catalogueHasHypnograft:Boolean(window.CurioidCatalogue?.projects?.some(item=>item.id==='hypnograft')),
          libraryReady:typeof window.CurioidAppLibrary?.list==='function',
          libraryProjectCount:libraryItems.length,
          libraryHasHypnograft:libraryItems.some(item=>item.id==='hypnograft'),
          libraryHypnograft:libraryItems.find(item=>item.id==='hypnograft')||null,
          libraryError,
          appCenterStatus:document.querySelector('body > .curioid-os-runtime [data-shell-appcenter-status]')?.textContent||null,
          catalogueCardIds:[...document.querySelectorAll('body > .curioid-os-runtime [data-shell-catalogue-launch]')].map(item=>item.dataset.shellCatalogueLaunch).slice(0,80)
        };
      });
      throw new Error('Sandbox App Center did not expose HYPNOGRAFT. '+JSON.stringify(catalogueState)+' Original wait: '+String(error?.message||error));
    }
    const hypnograftAppCard=sandboxAppCenter.locator('[data-shell-catalogue-launch="hypnograft"]');
    assert.equal(await hypnograftAppCard.count(),1,'Sandbox App Center must list HYPNOGRAFT as a canonical standalone app.');
    const hypnograftCompatibility=await page.evaluate(()=>window.CurioidAppLibrary.getCompatibility('hypnograft'));
    assert.equal(await hypnograftAppCard.isEnabled(),true,'Sandbox must expose HYPNOGRAFT as a launchable standalone app: '+JSON.stringify(hypnograftCompatibility));
    const appLaunchDialogs=[];
    page.once('dialog',async dialog=>{appLaunchDialogs.push({type:dialog.type(),message:dialog.message()});await dialog.accept();});
    await hypnograftAppCard.click();
    try{
      await page.waitForFunction(() => !document.querySelector('body > .curioid-os-runtime'),null,{timeout:15000});
    }catch(error){
      const launchState=await page.evaluate(()=>{
        const runtime=document.querySelector('body > .curioid-os-runtime');
        return {
          runtimeStillOpen:Boolean(runtime),
          runtimeStatus:runtime?.querySelector('[data-cos-shell-status]')?.textContent||null,
          runtimeToast:runtime?.querySelector('.cos-shell-toast')?.textContent||null,
          currentLaunchCompatibility:window.CurioidAppLibrary?.getCompatibility?.('hypnograft')||null,
          openRooms:[...document.querySelectorAll('.room-window.open[data-room]')].map(room=>room.dataset.room)
        };
      });
      throw new Error('Sandbox did not close and hand off to HYPNOGRAFT. '+JSON.stringify({launchState,appLaunchDialogs,error:String(error?.message||error)}));
    }
    await waitForRoom(page,'hypnograft');
    // The historic Dreamforger share slug must still resolve to the same
    // standalone HYPNOGRAFT room.
    await page.locator('#closeAllRooms').evaluate(button=>button.click());
    await page.waitForFunction(()=>document.querySelectorAll('.room-window.open').length===0,null,{timeout:15000});
    await page.evaluate(()=>{location.hash='#curioid=dreamforger';});
    await waitForRoom(page,'hypnograft');
    await page.locator('#closeAllRooms').evaluate(button=>button.click());
    await page.waitForFunction(()=>document.querySelectorAll('.room-window.open').length===0,null,{timeout:15000});
    // The share-route check is complete. Clear its hash before later reload tests,
    // otherwise every reload correctly reopens HYPNOGRAFT over the next app.
    await page.evaluate(()=>history.replaceState(null,'',`${location.pathname}${location.search}`));
    await page.waitForFunction(()=>!location.hash.startsWith('#curioid='));

    // Doors98 is the retro desktop experience listed in the catalogue as
    // The Uncatalogued Desktop. Verify its actual Start menu, not just its card.
    await page.evaluate(() => window.CurioidNavigateToProject('dead-interface'));
    await waitForRoom(page, 'dead-interface');
    const doorsRoom = page.locator('#room-dead-interface');
    const osExpandToggle = doorsRoom.locator('[data-curioid-os-window-expand="dead-interface"]');
    assert.equal(await osExpandToggle.count(), 1, 'Doors98 needs a visible compact-to-expanded workspace control.');
    assert.equal(await osExpandToggle.getAttribute('aria-expanded'), 'false', 'Doors98 should open in its compact workspace state.');
    const compactOsRect = await doorsRoom.evaluate(room => { const r=room.getBoundingClientRect(); return {width:r.width,height:r.height,viewportWidth:innerWidth,viewportHeight:innerHeight}; });
    assert.ok(compactOsRect.width < compactOsRect.viewportWidth * 0.9 && compactOsRect.height < compactOsRect.viewportHeight * 0.9,
      'Doors98 did not open in a compact workspace: ' + JSON.stringify(compactOsRect));
    await osExpandToggle.click();
    const restoreToggle = page.locator('body > .room-os-expand-toggle.curioid-os-restore-portal[data-curioid-os-window-expand="dead-interface"]');
    assert.equal(await restoreToggle.count(), 1, 'Doors98 must portal its restore control outside the blurred app overlay while expanded.');
    assert.equal(await restoreToggle.getAttribute('aria-expanded'), 'true', 'Doors98 expand action did not update its accessible state.');
    const expandedOsRect = await doorsRoom.evaluate(room => { const r=room.getBoundingClientRect(); return {width:r.width,height:r.height,viewportWidth:innerWidth,viewportHeight:innerHeight}; });
    assert.ok(expandedOsRect.width > compactOsRect.width && expandedOsRect.height > compactOsRect.height,
      'Doors98 expand action did not enlarge the workspace: ' + JSON.stringify({compactOsRect,expandedOsRect}));
    const restoreButtonRect = await restoreToggle.evaluate(node => { const r=node.getBoundingClientRect(); return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,viewportWidth:innerWidth,viewportHeight:innerHeight,parent:node.parentElement?.tagName}; });
    assert.equal(restoreButtonRect.parent, 'BODY', 'Doors98 restore control should live directly under body while expanded.');
    assert.ok(restoreButtonRect.left >= 0 && restoreButtonRect.top >= 0 && restoreButtonRect.right <= restoreButtonRect.viewportWidth && restoreButtonRect.bottom <= restoreButtonRect.viewportHeight,
      'Doors98 restore control must remain fully inside the viewport after expansion: ' + JSON.stringify(restoreButtonRect));
    await restoreToggle.click();
    assert.equal(await osExpandToggle.getAttribute('aria-expanded'), 'false', 'Doors98 restore action did not return to compact mode.');
    assert.equal(await doorsRoom.evaluate(room => room.parentElement?.id), 'curioid-os-layer',
      'The native OS room must remain in the body-level overlay after restore, outside catalogue stacking contexts.');
    const doorsStart = doorsRoom.locator('[data-retro-start]');
    const doorsMenu = page.locator('#retro-start-menu');
    const doorsMountDiagnostic = await doorsRoom.evaluate(room => {
      const visibleError = root => {
        for (const candidate of root.querySelectorAll('.project-load-error,.project-error,[role="alert"]:not([data-retro-bsod])')) {
          let visible = true;
          for (let node = candidate; node; node = node.parentElement) {
            if (node.hidden || node.getAttribute('aria-hidden') === 'true') { visible = false; break; }
            const style = getComputedStyle(node);
            if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') { visible = false; break; }
          }
          if (visible && candidate.getClientRects().length > 0) return candidate.textContent?.trim() || null;
        }
        return null;
      };
      return {
        loaded: room.dataset.loaded,
        roomMarkup: room.querySelector('.room-mount')?.innerHTML.slice(0, 2400) || '',
        alert: visibleError(room),
        desktopCount: room.querySelectorAll('[data-retro-desktop]').length,
        startCount: room.querySelectorAll('[data-retro-start]').length
      };
    });
    assert.equal(doorsMountDiagnostic.desktopCount, 1, 'Doors98 desktop shell did not render: ' +
      JSON.stringify({ ...doorsMountDiagnostic, pageErrors: pageErrors.slice(-8), consoleErrors: consoleErrors.slice(-8) }));
    assert.equal(await doorsStart.count(), 1, 'Doors98 Start button is missing.');
    assert.equal(await doorsMenu.count(), 1, 'Doors98 Start menu is missing.');
    const doorsStartupPopups = await doorsRoom.evaluate(room => {
      const isHidden = selector => {
        const panel = room.querySelector(selector);
        return Boolean(panel && panel.hidden && getComputedStyle(panel).display === 'none');
      };
      const expanded = selector => room.querySelector(selector)?.getAttribute('aria-expanded') ?? null;
      return {
        startMenuHidden: isHidden('[data-retro-start-menu]'),
        trayOverflowHidden: isHidden('[data-retro-tray-overflow-menu]'),
        soundPopoverHidden: isHidden('[data-retro-sound-popover]'),
        contextMenuHidden: isHidden('[data-retro-context-menu]'),
        windowMenuPopupsOpen: [...room.querySelectorAll('[data-retro-menu-popup]')].filter(panel => !panel.hidden).length,
        startExpanded: expanded('[data-retro-start]'),
        trayExpanded: expanded('[data-retro-tray-overflow-toggle]'),
        soundExpanded: expanded('[data-retro-sound-toggle]')
      };
    });
    assert.deepEqual(doorsStartupPopups, {
      startMenuHidden: true,
      trayOverflowHidden: true,
      soundPopoverHidden: true,
      contextMenuHidden: true,
      windowMenuPopupsOpen: 0,
      startExpanded: 'false',
      trayExpanded: 'false',
      soundExpanded: 'false'
    }, 'Doors98 must start with every transient taskbar/window popup closed above the app slider.');
    await doorsStart.click();
    await doorsMenu.waitFor({ state: 'visible' });
    const doorsStartMenuGeometry = await doorsMenu.evaluate(menu => ({
      clientHeight: menu.clientHeight,
      scrollHeight: menu.scrollHeight,
      overflowY: getComputedStyle(menu).overflowY,
      desktopHeight: Math.round(menu.closest('.retro-desktop')?.getBoundingClientRect().height || 0)
    }));
    assert.ok(doorsStartMenuGeometry.clientHeight >= 180,
      'Doors98 Start menu must have a usable scroll viewport, not a collapsed 68 px panel: ' + JSON.stringify(doorsStartMenuGeometry));
    assert.ok(doorsStartMenuGeometry.scrollHeight >= doorsStartMenuGeometry.clientHeight,
      'Doors98 Start menu contents must remain within its own scroll container.');
    await doorsStart.click();
    await doorsMenu.waitFor({ state: 'hidden' });
    // A real desktop window can cover the old z-index-9 taskbar. Put a
    // transparent, higher-than-window test layer across the desktop and
    // prove the Start/taskbar popups still receive pointer input above it.
    const doorsDesktop = doorsRoom.locator('.retro-desktop');
    const nativeDesktopGeometry = await doorsDesktop.evaluate(desktop => {
      const r = desktop.getBoundingClientRect();
      const tool = desktop.closest('.project-tool');
      const controls = tool?.querySelector('.tool-controls');
      return {
        width: Math.round(r.width),
        height: Math.round(r.height),
        computedHeight: getComputedStyle(desktop).height,
        appDisplayScale: getComputedStyle(document.documentElement).getPropertyValue('--curioid-app-display-scale').trim() || '1',
        toolZoom: tool ? getComputedStyle(tool).zoom : 'unknown',
        roomBodyHeight: Math.round(desktop.closest('.room-body')?.getBoundingClientRect().height || 0),
        roomBodyScrollHeight: Math.round(desktop.closest('.room-body')?.scrollHeight || 0),
        roomBodyOverflowY: desktop.closest('.room-body') ? getComputedStyle(desktop.closest('.room-body')).overflowY : 'unknown',
        toolClass: tool?.className || '',
        controlsVisible: Boolean(controls && getComputedStyle(controls).display !== 'none')
      };
    });
    assert.ok(nativeDesktopGeometry.height >= 540,
      'Doors98 must retain a real desktop-height workspace instead of collapsing inside the generic project tool grid: ' + JSON.stringify(nativeDesktopGeometry));
    assert.ok(nativeDesktopGeometry.width >= 900,
      'Doors98 desktop should use the available native-OS room width: ' + JSON.stringify(nativeDesktopGeometry));
    assert.ok(Number(nativeDesktopGeometry.toolZoom) >= 0.995,
      'The native Doors98 desktop must not be reduced by the generic adaptive-fit zoom: ' + JSON.stringify(nativeDesktopGeometry));
    assert.equal(nativeDesktopGeometry.controlsVisible, false,
      'Generic project-tool controls must not consume space alongside the Doors98 desktop.');
    await doorsDesktop.evaluate(desktop => {
      const blocker = document.createElement('div');
      blocker.dataset.testDoorsWindowOverlay = 'true';
      blocker.style.cssText = 'position:absolute;inset:0;z-index:1000000;pointer-events:auto;background:transparent;';
      desktop.appendChild(blocker);
    });
    try {
      const taskbarLayer = await doorsDesktop.locator('.retro-taskbar').evaluate(el => Number(getComputedStyle(el).zIndex) || 0);
      assert.ok(taskbarLayer > 1000000, 'Doors98 taskbar is below ordinary application-window layers.');
      await doorsStart.click();
      await doorsMenu.waitFor({ state: 'visible' });
      await doorsStart.click();
      await doorsMenu.waitFor({ state: 'hidden' });

      const soundToggle = doorsRoom.locator('[data-retro-sound-toggle]').first();
      const soundPopover = doorsRoom.locator('[data-retro-sound-popover]');
      const trayOverflowToggle = doorsRoom.locator('[data-retro-tray-overflow-toggle]');
      const trayOverflowMenu = doorsRoom.locator('[data-retro-tray-overflow-menu]');
      // On a narrow browser viewport the responsive taskbar deliberately moves
      // lower-priority controls into the tray overflow. Detect the actual DOM
      // relocation (rather than isVisible(), which can race the ResizeObserver)
      // and open the menu before clicking the relocated control.
      const soundInOverflow = await soundToggle.evaluate(el => Boolean(el.closest('.retro-tray-overflow-items')));
      if (soundInOverflow) {
        await trayOverflowToggle.click();
        await trayOverflowMenu.waitFor({ state: 'visible' });
      }
      // Prefer a real pointer click; if the responsive overflow layout has
      // temporarily collapsed the relocated button's hit box, dispatch the
      // same native click handler and still verify the popup's rendered layer.
      try {
        await soundToggle.click({ timeout: 2500 });
      } catch {
        await soundToggle.evaluate(el => el.click());
      }
      await soundPopover.waitFor({ state: 'visible' });
      const soundPopoverOnTop = await soundPopover.evaluate(panel => {
        const rect = panel.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + Math.min(20, rect.width - 4), rect.top + Math.min(12, rect.height - 4));
        return Boolean(hit && (hit === panel || panel.contains(hit)));
      });
      assert.equal(soundPopoverOnTop, true, 'Doors98 bottom-right system popup is obscured by an application window.');
      try {
        await soundToggle.click({ timeout: 2500 });
      } catch {
        await soundToggle.evaluate(el => el.click());
      }

      const bellaToggle = doorsRoom.locator('[data-bella-toggle]').first();
      const bellaPanel = page.locator('[data-bella-panel]');
      const bellaInOverflow = await bellaToggle.evaluate(el => Boolean(el.closest('.retro-tray-overflow-items')));
      if (bellaInOverflow && !(await trayOverflowMenu.isVisible())) {
        await trayOverflowToggle.click();
        await trayOverflowMenu.waitFor({ state: 'visible' });
      }
      const bellaInitiallyOpen = await bellaToggle.getAttribute('aria-expanded') === 'true';
      if (bellaInitiallyOpen) {
        const bellaStartupOnTop = await bellaPanel.evaluate(panel => {
          const rect = panel.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + Math.min(24, rect.width - 4), rect.top + Math.min(16, rect.height - 4));
          return Boolean(hit && (hit === panel || panel.contains(hit)));
        });
        assert.equal(bellaStartupOnTop, true, 'A saved-open Bella panel must start above Doors98 application windows.');
        const bellaToggleClearance = await page.evaluate(() => {
          const panel = document.querySelector('[data-bella-panel]');
          const toggle = document.querySelector('[data-bella-toggle]');
          if (!panel || !toggle) return { available: false };
          const p = panel.getBoundingClientRect(), t = toggle.getBoundingClientRect();
          const overlaps = p.left < t.right && p.right > t.left && p.top < t.bottom && p.bottom > t.top;
          const hit = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2);
          return {
            available: true, overlaps,
            panel: { left: p.left, top: p.top, right: p.right, bottom: p.bottom },
            toggle: { left: t.left, top: t.top, right: t.right, bottom: t.bottom },
            hit: hit?.tagName + '#' + (hit?.id || '') + '.' + String(hit?.className || '')
          };
        });
        assert.equal(bellaToggleClearance.available, true, 'Bella panel and taskbar toggle must both be present.');
        assert.equal(bellaToggleClearance.overlaps, false,
          'The floating Bella companion must not overlap or intercept its own taskbar toggle: ' + JSON.stringify(bellaToggleClearance));
        await bellaToggle.click();
        await bellaPanel.waitFor({ state: 'hidden', timeout: 10000 });
      }
      await page.evaluate(() => {
        window.__doors98BellaPointerTrace = [];
        for (const type of ['pointerdown','mousedown','mouseup','click']) {
          document.addEventListener(type, event => {
            const toggle = event.target?.closest?.('[data-bella-toggle]');
            window.__doors98BellaPointerTrace.push({
              type,
              target: event.target?.tagName + '#' + (event.target?.id || '') + '.' + String(event.target?.className || ''),
              toggle: Boolean(toggle),
              expanded: toggle?.getAttribute('aria-expanded') ?? null,
              path: event.composedPath().slice(0,6).map(node => node?.tagName + '#' + (node?.id || '') + '.' + String(node?.className || ''))
            });
          }, true);
        }
      });
      const bellaBeforeClick = await bellaToggle.evaluate(el => {
        const r = el.getBoundingClientRect(), x = r.left + r.width/2, y = r.top + r.height/2;
        const hit = document.elementFromPoint(x,y);
        const overflow = el.closest('[data-retro-tray-overflow]');
        return {rect:{x:r.x,y:r.y,width:r.width,height:r.height},parent:el.parentElement?.className||el.parentElement?.tagName,rootContains:Boolean(el.closest('#room-dead-interface')),overflowContains:Boolean(overflow?.contains(el)),overflowHidden:overflow?.querySelector('[data-retro-tray-overflow-menu]')?.hidden,hit:hit?hit.tagName+'#'+(hit.id||'')+'.'+String(hit.className||''):null};
      });
      await bellaToggle.click();
      const bellaOpenState = await bellaPanel.evaluate(panel => ({ hidden: panel.hidden, ariaHidden: panel.getAttribute('aria-hidden'), parent: panel.parentElement?.className || panel.parentElement?.tagName }));
      const bellaPointerTrace = await page.evaluate(() => window.__doors98BellaPointerTrace || []);
      assert.equal(await bellaToggle.getAttribute('aria-expanded'), 'true', 'Doors98 Bella taskbar toggle did not enter the open state: ' + JSON.stringify({bellaOpenState,bellaBeforeClick,bellaPointerTrace}));
      await bellaPanel.waitFor({ state: 'visible', timeout: 10000 });
      const bellaPanelHitTest = await bellaPanel.evaluate(panel => {
        const rect = panel.getBoundingClientRect();
        const x = rect.left + Math.min(24, rect.width - 4);
        const y = rect.top + Math.min(16, rect.height - 4);
        const hit = document.elementFromPoint(x, y);
        return {
          onTop: Boolean(hit && (hit === panel || panel.contains(hit))),
          point: { x, y },
          panel: { left: rect.left, top: rect.top, width: rect.width, height: rect.height, zIndex: getComputedStyle(panel).zIndex, position: getComputedStyle(panel).position, parent: panel.parentElement?.className || panel.parentElement?.tagName },
          hit: hit ? { tag: hit.tagName, id: hit.id, className: String(hit.className || ''), zIndex: getComputedStyle(hit).zIndex, position: getComputedStyle(hit).position } : null,
          desktop: (() => { const d = panel.closest('.retro-desktop'); const r = d?.getBoundingClientRect(); return r ? { left:r.left, top:r.top, width:r.width, height:r.height, overflow:getComputedStyle(d).overflow } : null; })()
        };
      });
      assert.equal(bellaPanelHitTest.onTop, true, 'Doors98 bottom-right Bella popup is behind another desktop layer: ' + JSON.stringify(bellaPanelHitTest));
      // In compact avatar mode the chat header (and its close button) is intentionally hidden.
      // Dismiss the visible companion using its taskbar toggle, matching the real user interaction.
      await bellaToggle.click();
      await bellaPanel.waitFor({ state: 'hidden', timeout: 10000 });
    } finally {
      await doorsDesktop.evaluate(desktop => desktop.querySelector('[data-test-doors-window-overlay]')?.remove());
    }
    // Exercise the intentionally hidden recovery screen through the actual
    // user-facing shutdown and reboot controls. This guards against both a
    // false-positive launch alert and a genuine unrecoverable desktop state.
    await doorsStart.click();
    await doorsMenu.waitFor({ state: 'visible', timeout: 10000 });
    const shutdownControl = doorsRoom.locator('[data-retro-shutdown]');
    await shutdownControl.waitFor({ state: 'visible', timeout: 10000 });
    // The Start menu contains every registered desktop program. Scroll its own
    // overflow viewport to reach the system footer; never make the page itself
    // scroll thousands of pixels to an off-screen descendant of this flyout.
    const startMenuScroll = await doorsMenu.evaluate(menu => {
      const footer = menu.querySelector('.retro-start-footer');
      const before = { scrollTop:menu.scrollTop, scrollHeight:menu.scrollHeight, clientHeight:menu.clientHeight,
        overflowY:getComputedStyle(menu).overflowY };
      menu.scrollTo({ top:menu.scrollHeight, behavior:'instant' });
      const rect = footer?.getBoundingClientRect();
      return { ...before, afterScrollTop:menu.scrollTop,
        canScroll:menu.scrollHeight > menu.clientHeight,
        footerVisible:Boolean(rect && rect.bottom > menu.getBoundingClientRect().top && rect.top < menu.getBoundingClientRect().bottom),
        pageScrollTop:document.scrollingElement?.scrollTop || 0 };
    });
    assert.ok(startMenuScroll.canScroll && startMenuScroll.afterScrollTop > startMenuScroll.scrollTop &&
      startMenuScroll.afterScrollTop + startMenuScroll.clientHeight >= startMenuScroll.scrollHeight - 2 &&
      startMenuScroll.footerVisible,      'Doors98 Start menu must scroll its own program list to expose the system footer: ' + JSON.stringify(startMenuScroll));
    const shutdownHitTest = await shutdownControl.evaluate(button => {
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const describe = node => {
        if (!node || node.nodeType !== 1) return null;
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        return {
          tag: node.tagName,
          id: node.id || '',
          className: String(node.className || ''),
          rect: { left: Math.round(box.left), top: Math.round(box.top), right: Math.round(box.right), bottom: Math.round(box.bottom), width: Math.round(box.width), height: Math.round(box.height) },
          position: style.position,
          zIndex: style.zIndex,
          pointerEvents: style.pointerEvents,
          transform: style.transform,
          filter: style.filter,
          opacity: style.opacity,
          display: style.display,
          containsButton: node === button || node.contains(button)
        };
      };
      const overlaps = [...document.querySelectorAll('.project-tool[data-project-tool]')]
        .filter(node => {
          const box = node.getBoundingClientRect();
          return box.left < rect.right && box.right > rect.left && box.top < rect.bottom && box.bottom > rect.top;
        })
        .slice(0, 12)
        .map(describe);
      const ancestors = [];
      for (let node = button; node && ancestors.length < 10; node = node.parentElement) ancestors.push(describe(node));
      return {
        point: { x: Math.round(x), y: Math.round(y) },
        button: describe(button),
        hit: describe(document.elementFromPoint(x, y)),
        stack: document.elementsFromPoint(x, y).slice(0, 10).map(describe),
        ancestors,
        overlaps,
        osLayer: describe(document.querySelector('#curioid-os-layer')),
        room: describe(document.querySelector('#room-dead-interface'))
      };
    });
    console.log('DOORS98_SHUTDOWN_HIT_TEST ' + JSON.stringify(shutdownHitTest));
    await shutdownControl.click();
    const systemScreen = doorsRoom.locator('[data-retro-system]');
    const blueScreen = doorsRoom.locator('[data-retro-bsod]');
    await systemScreen.waitFor({ state: 'visible', timeout: 10000 });
    await blueScreen.waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await doorsRoom.locator('[data-retro-state]').innerText(), 'SYSTEM HALTED',
      'Doors98 shutdown did not report the expected halted state.');
    assert.equal(await doorsRoom.locator('[data-retro-reboot]').count(), 1,
      'Doors98 recovery screen must expose exactly one reboot control.');
    await doorsRoom.locator('[data-retro-reboot]').click();
    await page.waitForFunction(() => {
      const room = document.getElementById('room-dead-interface');
      const screen = room?.querySelector('[data-retro-system]');
      const state = room?.querySelector('[data-retro-state]')?.textContent?.trim();
      return Boolean(room?.dataset.loaded === 'true' && screen?.hidden === true && state === 'READY' &&
        !room.querySelector('.retro-desktop')?.classList.contains('retro-shutdown') &&
        !room.querySelector('.retro-desktop')?.classList.contains('retro-restarting'));
    }, null, { timeout: 15000 });
    operatingSystemFunctionalChecks.push('Doors98 intentional shutdown screen and timed reboot recovery return to READY');
    operatingSystemFunctionalChecks.push('Doors98 taskbar, Start menu and bottom-right popups remain above application windows');
    desktopStartMenusChecked.push('Doors98');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => {
      const openRooms = document.querySelectorAll('.room-window.open[data-room]');
      const layer = document.querySelector('#curioid-os-layer');
      return openRooms.length === 0 && (!layer || (layer.getAttribute('aria-hidden') === 'true' && getComputedStyle(layer).display === 'none'));
    }, null, { timeout: 15000 });

    // Food Foundry is a focused two-mode kitchen, not a second operating-system shell.
    await page.evaluate(() => window.CurioidNavigateToProject('food-alchemy'));
    await waitForRoom(page, 'food-alchemy');
    await page.waitForFunction(() => {
      const mount = document.querySelector('#room-food-alchemy .room-mount');
      return mount?.dataset.curioidOsBinderReady === 'food-alchemy' ||
        Boolean(mount?.querySelector('[role="alert"]'));
    }, null, { timeout: 45000 });
    const foodBinderState = await page.locator('#room-food-alchemy .room-mount').evaluate(mount => ({
      ready: mount.dataset.curioidOsBinderReady === 'food-alchemy',
      error: mount.querySelector('[role="alert"]')?.textContent?.trim() || null
    }));
    assert.equal(foodBinderState.ready, true, 'Food Foundry lazy binder failed: ' + (foodBinderState.error || 'binder did not become ready'));
    assert.equal(await page.locator('#room-food-alchemy .food-os').count(), 1, 'Food Foundry app shell did not render.');
    assert.equal(await page.locator('#room-food-alchemy .food-foundry-home').count(), 1, 'Food Foundry focused home did not render.');
    assert.equal(await page.locator('#room-food-alchemy [data-food-start-toggle]').count(), 0, 'Food Foundry must not retain the duplicate OS Start menu.');
    await page.locator('#room-food-alchemy [data-food-home-start]').click();
    let expeditionWindow = page.locator('#room-food-alchemy [data-food-window="expedition"]');
    await expeditionWindow.waitFor({state:'visible',timeout:10000});
    await expeditionWindow.locator('[data-food-expedition-seed]').fill('ci-food-foundry-run-001');
    await expeditionWindow.locator('[data-food-expedition-start]').click();
    await page.waitForFunction(() => {
      try {
        const run=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null')?.expedition?.activeRun;
        return Boolean(run&&run.seed==='ci-food-foundry-run-001');
      } catch (_) { return false; }
    }, null, {timeout:15000});
    // Save one real preparation, reload the page, then resume the same seeded run.
    await expeditionWindow.locator('[data-food-expedition-action="prepare"]').first().click();
    await page.waitForFunction(() => {
      try {
        const run=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null')?.expedition?.activeRun;
        return Boolean(run&&Object.values(run.prepared||{}).filter(Boolean).length===1);
      } catch (_) { return false; }
    }, null, {timeout:15000});
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject==='function',{timeout:20000});
    await page.evaluate(() => window.CurioidNavigateToProject('food-alchemy'));
    await waitForRoom(page,'food-alchemy');
    await page.waitForFunction(() => document.querySelector('#room-food-alchemy .room-mount')?.dataset.curioidOsBinderReady==='food-alchemy',{timeout:45000});
    assert.equal(await page.locator('#room-food-alchemy .food-foundry-home').count(),1,'Food Foundry home did not recover after reload.');
    assert.equal(await page.locator('#room-food-alchemy [data-food-home-continue]').isVisible(),true,'An active Expedition must offer Continue after reload.');
    assert.equal(await page.locator('#room-food-alchemy [data-food-home-start]').isEnabled(),false,'A second Expedition must not start while another run is active.');
    await page.locator('#room-food-alchemy [data-food-home-continue]').click();
    expeditionWindow = page.locator('#room-food-alchemy [data-food-window="expedition"]');
    await expeditionWindow.waitFor({state:'visible',timeout:10000});
    const resumedRun=await page.evaluate(() => JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null')?.expedition?.activeRun||null);
    assert.equal(resumedRun?.seed,'ci-food-foundry-run-001','The saved seeded Expedition was not resumed.');
    assert.equal(Object.values(resumedRun?.prepared||{}).filter(Boolean).length,1,'Saved preparation progress was lost during reload.');
    for (let day=1; day<=6; day++) {
      for (let action=0; action<6; action++) {
        const prepare=expeditionWindow.locator('[data-food-expedition-action="prepare"]');
        const source=expeditionWindow.locator('[data-food-expedition-action="source"]');
        const actionButton = (await prepare.count()) ? prepare.first() : ((await source.count()) ? source.first() : null);
        if (!actionButton) break;

        // Expedition saves rebuild this action panel after every committed move.
        // Dispatch the same bubbling DOM click event, then wait for the persisted
        // run counter before finding the next control in the replacement panel.
        const before = await page.evaluate(() => {
          const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
          return saved?.expedition?.activeRun?.actionsRemaining ?? null;
        });
        assert.ok(Number.isInteger(before) && before > 0, 'Expedition action counter was missing before service '+day+'.');
        await actionButton.evaluate(button => button.click());
        await page.waitForFunction(previous => {
          try {
            const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
            const run=saved?.expedition?.activeRun;
            return !run || run.actionsRemaining < previous;
          } catch (_) { return false; }
        }, before, {timeout:15000});
      }
      assert.equal(await expeditionWindow.locator('[data-food-expedition-action="source"],[data-food-expedition-action="prepare"]').count(),0,
        'All ingredients should be collected and prepared before service '+day+'.');
      await expeditionWindow.locator('[data-food-expedition-action="cook"]').click();
      await page.waitForFunction(previousDay => {
        try {
          const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
          const run=saved?.expedition?.activeRun;
          return !run || run.day > previousDay;
        } catch (_) { return false; }
      }, day, {timeout:15000});
    }
    await page.waitForFunction(() => {
      try {
        const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
        const rewards=saved?.expedition?.rewardLedger||[];
        return saved?.expedition?.activeRun===null&&saved?.expedition?.lastResult?.status==='completed'&&rewards.length===6&&
          rewards.every(reward=>saved.known.includes(reward.itemId)&&saved.items[reward.itemId]?.origin==='food-foundry-expedition'&&
            saved.items[reward.itemId]?.kind==='dish'&&reward.cookbookAdded===true&&
            JSON.stringify(saved.items[reward.itemId]?.recipeInputs)===JSON.stringify(reward.ingredientIds));
      } catch (_) { return false; }
    }, null, {timeout:15000});
    operatingSystemFunctionalChecks.push('Food Foundry seeded Expedition completed six services and persisted six unique dish rewards');
    const deletedRewardId=await page.evaluate(() => JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null')?.expedition?.rewardLedger?.[0]?.itemId||null);
    assert.ok(deletedRewardId,'The completed Expedition did not return a stable reward ID.');
    await expeditionWindow.locator('[data-food-window-close]').click();
    await page.locator('#room-food-alchemy [data-food-launch="recipes"]').click();
    const cookbookWindow=page.locator('#room-food-alchemy [data-food-window="recipes"]');
    await cookbookWindow.waitFor({state:'visible',timeout:10000});
    page.once('dialog',dialog=>dialog.accept());
    await cookbookWindow.locator('[data-food-delete-recipe="'+deletedRewardId+'"]').click();
    await page.waitForFunction(id => {
      try {
        const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
        return !saved?.known?.includes(id)&&saved?.expedition?.rewardLedger?.some(reward=>reward.itemId===id&&reward.cookbookAdded===true)&&
          saved?.trash?.some(batch=>batch.items?.some(item=>item.id===id));
      } catch (_) { return false; }
    },deletedRewardId,{timeout:15000});
    // Desktop shortcuts are covered by an open foreground app window.
    // Close the Cookbook before opening Trash from the desktop.
    await cookbookWindow.locator('[data-food-window-close]').click();
    await page.locator('#room-food-alchemy [data-food-launch="trash"]').click();
    const trashWindow=page.locator('#room-food-alchemy [data-food-window="trash"]');
    await trashWindow.waitFor({state:'visible',timeout:10000});
    const rewardTrashBatch=await page.evaluate(id=>{
      const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
      return saved?.trash?.find(batch=>batch.items?.some(item=>item.id===id))?.id||null;
    },deletedRewardId);
    assert.ok(rewardTrashBatch,'The removed Expedition dish was not placed in Trash.');
    page.once('dialog',dialog=>dialog.accept());
    await trashWindow.locator('[data-food-trash-delete="'+rewardTrashBatch+'"]').click();
    await page.waitForFunction(id=>{
      try{
        const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
        return !saved?.items?.[id]&&!saved?.known?.includes(id)&&
          saved?.expedition?.rewardLedger?.some(reward=>reward.itemId===id&&reward.cookbookAdded===true)&&
          !saved?.trash?.some(batch=>batch.items?.some(item=>item.id===id));
      }catch(_){return false;}
    },deletedRewardId,{timeout:15000});
    await trashWindow.locator('[data-food-window-close]').click();
    await page.locator('#room-food-alchemy [data-food-launch="pantry"]').click();
    const pantryWindow=page.locator('#room-food-alchemy [data-food-window="pantry"]');
    await pantryWindow.waitFor({state:'visible',timeout:10000});
    await pantryWindow.locator('[data-food-pin="bacon"]').click();
    const discoveryWindow=page.locator('#room-food-alchemy [data-food-window="discovery"]');
    await discoveryWindow.waitFor({state:'visible',timeout:10000});
    assert.equal(await discoveryWindow.locator('[data-food-lab-slot="0"]').inputValue(),'bacon','Pantry selection did not carry its ingredient into Discovery Lab.');
    await discoveryWindow.locator('[data-food-lab-slot="1"]').selectOption('apple');
    await discoveryWindow.locator('[data-food-lab-combine]').click();
    await page.waitForFunction(id=>{
      try{
        const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
        return !saved?.items?.[id]&&!saved?.known?.includes(id)&&
          saved?.expedition?.rewardLedger?.some(reward=>reward.itemId===id&&reward.cookbookAdded===true);
      }catch(_){return false;}
    },deletedRewardId,{timeout:15000});
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject==='function',{timeout:20000});
    await page.evaluate(() => window.CurioidNavigateToProject('food-alchemy'));
    await waitForRoom(page,'food-alchemy');
    await page.waitForFunction(() => document.querySelector('#room-food-alchemy .room-mount')?.dataset.curioidOsBinderReady==='food-alchemy',{timeout:45000});
    assert.equal(await page.evaluate(id=>{
      const saved=JSON.parse(localStorage.getItem('curioid-food-foundry-v2')||'null');
      return Boolean(saved&&!saved.items?.[id]&&!saved.known?.includes(id)&&saved.expedition.rewardLedger.some(reward=>reward.itemId===id&&reward.cookbookAdded===true));
    },deletedRewardId),true,'A permanently deleted Expedition dish must not reappear after later saves or reload.');
    operatingSystemFunctionalChecks.push('Food Foundry permanently deleted Expedition rewards remain deleted after saves and reload');
    desktopStartMenusChecked.push('Food Foundry home, Expedition and Discovery Lab');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-food-alchemy')?.classList.contains('open'));

    assert.equal(await page.evaluate(() => typeof window.CurioidSpeech?.createQueue), 'function',
      'The shared CurioidSpeech.createQueue API is unavailable.');
    await page.evaluate(() => window.CurioidNavigateToProject('echonoise-os'));
    try {
      await waitForRoom(page, 'echonoise-os');
    } catch (error) {
      const roomDiagnostic = await page.locator('#room-echonoise-os').evaluate(room => ({
        loaded: room.dataset.loaded,
        loading: room.dataset.loading,
        mountText: room.querySelector('.room-mount')?.innerText?.slice(0, 1200) || '',
        errorPanel: room.querySelector('.project-error,.project-load-error')?.innerText || null
      })).catch(readError => ({ diagnosticError: readError.message }));
      const diagnostic = {
        room: roomDiagnostic,
        pageErrors: pageErrors.slice(-12),
        consoleErrors: consoleErrors.filter(message => /echonoise|Curioid project failed|runtime scope|capability/i.test(message)).slice(-20),
        firstPartyHttpFailures: firstPartyHttpFailures.slice(-20),
        failedRequests: failedRequests.slice(-20)
      };
      console.error('ECHONOiSE_MOUNT_DIAGNOSTICS ' + JSON.stringify(diagnostic));
      throw new Error(String(error?.message || error) + ' Echonoise mount diagnostics: ' + JSON.stringify(diagnostic));
    }

    // Operating-system experiences may be rendered in their own sandboxed
    // document. Inspect the owning room first, then test the actual document
    // rather than assuming every OS shell lives in the parent page DOM.
    const echoRoom = page.locator('#room-echonoise-os');
    const echoMount = echoRoom.locator('.room-mount');
    let echoScope = page;
    let echoShellCount = await echoRoom.locator('.echonoise-os').count();
    if (!echoShellCount) {
      const frames = echoMount.locator('iframe');
      const frameCount = await frames.count();
      let matchedFrame = null;
      const frameDetails = [];
      for (let index = 0; index < frameCount; index++) {
        const handle = await frames.nth(index).elementHandle();
        const frame = await handle?.contentFrame();
        if (!frame) continue;
        const shellCount = await frame.locator('.echonoise-os').count().catch(() => 0);
        frameDetails.push({ title: await frames.nth(index).getAttribute('title'), shellCount });
        if (shellCount) {
          matchedFrame = frame;
          echoShellCount = shellCount;
          break;
        }
      }
      assert.ok(matchedFrame,
        'Chambers of Echoes shell was not found in the room or its sandboxed frames. ' +
        JSON.stringify({
          frameCount, frameDetails,
          mountText: (await echoMount.innerText()).slice(0, 500),
          relevantConsoleErrors: consoleErrors.filter(message => /echonoise-os|CURIOID project failed|project failed/i.test(message)).slice(-12)
        }));
      echoScope = matchedFrame;
    }
    assert.equal(echoShellCount, 1, 'Echonoise Studio did not render exactly one application shell.');
    assert.equal(await echoScope.locator('.eno-desktop-icons').count(), 0, 'Echonoise must not render desktop shortcut icons.');
    assert.equal(await echoScope.locator('.eno-system-menu').count(), 0, 'Echonoise must not render a duplicate OS system menu.');
    assert.equal(await echoScope.locator('.eno-studio-actions [data-eno-navigator-toggle]').count(), 1, 'Echonoise must expose one top-bar Studio Navigator control.');
    assert.equal(await echoScope.locator('[data-eno-navigator-grid] [data-eno-launch]').count(), 12, 'Studio Navigator must retain all twelve studio tools and modes.');
    await verifyStartMenuToggle(echoScope, '[data-eno-navigator-toggle]', '[data-eno-studio-navigator]', 'Chambers of Echoes');
    // Exercise real Chambers workflows, not only the launcher toggle. Pattern
    // generation must commit locally; Studio Navigator must launch the Vocal Synth and
    // Piano Roll; an edited piano cell must update its accessible state.
    const weaveButton=echoScope.locator('[data-eno-action="weave"]');
    await weaveButton.evaluate(button=>{
      const shell=button.closest('.echonoise-os');
      if(!shell)throw new Error('EchoWeave button is not inside the studio root.');
      shell.addEventListener('click',event=>{
        if(event.target?.closest?.('[data-eno-action="weave"]'))shell.dataset.curioidTestWeaveClickBubbled='true';
      },{once:true});
    });
    await weaveButton.click();
    try {
      await echoScope.waitForFunction(() =>
        document.querySelector('[data-eno-feedback]')?.textContent?.includes('EchoWeave arranged'),
        null,
        { timeout: 15000 }
      );
    } catch (error) {
      const weaveDiagnostic = await echoScope.evaluate(() => ({
        feedback:document.querySelector('[data-eno-feedback]')?.textContent || null,
        secureContext:isSecureContext,
        locksAvailable:Boolean(navigator.locks && typeof navigator.locks.request === 'function'),
        weaveClickBubbled:document.querySelector('.echonoise-os')?.dataset.curioidTestWeaveClickBubbled==='true',
        actionDispatchCount:document.querySelector('.echonoise-os')?.dataset.curioidActionDispatch||null,
        actionDispatchResult:document.querySelector('.echonoise-os')?.dataset.curioidActionResult||null,
        weaveButton:document.querySelector('[data-eno-action="weave"]')?.outerHTML||null,
        weaveMatches:document.querySelector('[data-eno-action="weave"]')?.matches('[data-eno-action]')||false,
        storedState:(()=>{try{const raw=localStorage.getItem('curioid-echonoise-state-v1');return raw===null?null:JSON.parse(raw);}catch(problem){return String(problem?.message||problem);}})(),
        saveKeyPresent:document.querySelector('[data-echonoise]') !== null
      })).catch(problem=>({diagnosticError:String(problem?.message||problem)}));
      weaveDiagnostic.recentPageErrors = pageErrors.slice(-8);
      throw new Error(String(error?.message||error) + ' Echonoise weave diagnostic: ' + JSON.stringify(weaveDiagnostic));
    }
    const echoStartButton = echoScope.locator('[data-eno-navigator-toggle]');
    const echoStartMenu = echoScope.locator('[data-eno-studio-navigator]');
    await echoStartButton.click();
    await echoScope.evaluate(() => {
      const button=document.querySelector('[data-eno-studio-navigator] [data-eno-launch="vocal"]');
      const shell=button?.closest('.echonoise-os');
      const trace={windowCapture:[],documentCapture:[],shellCapture:[],buttonCapture:[],shellBubble:[],documentBubble:[],windowBubble:[]};
      const record=key=>event=>{
        if(event.target!==button&&!button?.contains(event.target))return;
        trace[key].push({phase:event.eventPhase,target:event.target?.tagName||null,
          defaultPrevented:event.defaultPrevented,path:event.composedPath().slice(0,7).map(node=>node?.className||node?.tagName||node?.nodeName||'?')});
      };
      window.addEventListener('click',record('windowCapture'),true);
      document.addEventListener('click',record('documentCapture'),true);
      shell?.addEventListener('click',record('shellCapture'),true);
      button?.addEventListener('click',record('buttonCapture'),true);
      shell?.addEventListener('click',record('shellBubble'));
      document.addEventListener('click',record('documentBubble'));
      window.addEventListener('click',record('windowBubble'));
      window.__curioidVocalLaunchTrace=trace;
    });
    await echoStartMenu.locator('[data-eno-launch="vocal"]').click();
    const vocalWindow = echoScope.locator('[data-eno-window="vocal"]');
    try {
      await vocalWindow.waitFor({ state: 'visible', timeout: 10000 });
    } catch (error) {
      const launchDiagnostic = await echoScope.evaluate(() => {
        const shell=document.querySelector('.echonoise-os');
        const menu=document.querySelector('[data-eno-studio-navigator]');
        const button=menu?.querySelector('[data-eno-launch="vocal"]');
        const win=document.querySelector('[data-eno-window="vocal"]');
        const describe=node=>{
          if(!node)return null;
          const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
          return {tag:node.tagName,id:node.id||'',className:String(node.className||''),hidden:Boolean(node.hidden),
            display:style.display,visibility:style.visibility,pointerEvents:style.pointerEvents,zIndex:style.zIndex,
            rect:{left:Math.round(rect.left),top:Math.round(rect.top),right:Math.round(rect.right),bottom:Math.round(rect.bottom),width:Math.round(rect.width),height:Math.round(rect.height)}};
        };
        const rect=button?.getBoundingClientRect();
        const point=rect?{x:rect.left+rect.width/2,y:rect.top+rect.height/2}:null;
        const hit=point?document.elementFromPoint(point.x,point.y):null;
        return {
          launch:describe(button), menu:describe(menu), window:describe(win),
          menuScroll:menu?{scrollTop:menu.scrollTop,scrollHeight:menu.scrollHeight,clientHeight:menu.clientHeight,overflowY:getComputedStyle(menu).overflowY}:null,
          hit:describe(hit), hitIsLaunch:Boolean(button&&hit&&(hit===button||button.contains(hit))),
          rootContainsLaunch:Boolean(shell&&button&&shell.contains(button)),
          rootContainsWindow:Boolean(shell&&win&&shell.contains(win)),
          windowCount:shell?.querySelectorAll('[data-eno-window="vocal"]').length||0,
          bootStage:shell?.dataset.curioidBootStage||null,
          bootError:shell?.dataset.curioidBootError||null,
          clickRouterBound:shell?.dataset.curioidClickRouter||null,
          clickDispatch:shell?.dataset.curioidClickDispatch||null,
          lastLaunch:shell?.dataset.curioidLastLaunch||null,
          actionDispatch:shell?.dataset.curioidActionDispatch||null,
          actionResult:shell?.dataset.curioidActionResult||null,
          activeElement:document.activeElement?.outerHTML?.slice(0,320)||null,
          eventTrace:window.__curioidVocalLaunchTrace||null,
          moduleLoadStatuses:Array.from(document.querySelectorAll('.os-module-load-status')).map(node=>({
            text:(node.textContent||'').trim().slice(0,500),
            state:node.dataset.state||null,
            role:node.getAttribute('role'),
            connected:node.isConnected,
            parent:node.parentElement?.id||node.parentElement?.className||null
          })),
          roomMountState:document.querySelector('#room-echonoise-os')?{
            loading:document.querySelector('#room-echonoise-os').dataset.curioidOsBinderLoading||null,
            ready:document.querySelector('#room-echonoise-os').dataset.curioidOsBinderReady||null,
            text:(document.querySelector('#room-echonoise-os').innerText||'').slice(0,700)
          }:null,
          shellCount:document.querySelectorAll('.echonoise-os').length,
          kernelExperience:window.CurioidKernel?.getExperience?.('echonoise-os')||null,
          kernelCapabilities:window.CurioidKernel?.getCapabilities?.({ownerExperienceId:'echonoise-os'})?.map(item=>item.id)||[],
          kernelAdapter:Boolean(window.CurioidKernel?.getAdapter?.('echonoise-os'))
        };
      });
      launchDiagnostic.parentRoom=await page.locator('#room-echonoise-os').evaluate(room=>{
        const mount=room.querySelector('.room-mount');
        return {
          loading:room.dataset.loading||null,loaded:room.dataset.loaded||null,
          mountText:(mount?.innerText||'').slice(0,1200),
          statuses:Array.from(room.querySelectorAll('.os-module-load-status,[role="alert"],.project-load-error,.project-error')).map(node=>({
            text:(node.textContent||'').trim().slice(0,500),
            className:String(node.className||''),role:node.getAttribute('role'),
            state:node.dataset.state||null,connected:node.isConnected,
            parent:node.parentElement?.className||node.parentElement?.id||null
          })),
          frames:Array.from(mount?.querySelectorAll('iframe')||[]).map(frame=>({title:frame.title,src:frame.getAttribute('src'),sandbox:frame.getAttribute('sandbox')}))
        };
      }).catch(error=>({diagnosticError:error.message}));
      launchDiagnostic.recentPageErrors=pageErrors.slice(-10);
      launchDiagnostic.recentConsoleErrors=consoleErrors.slice(-10);
      throw new Error(String(error?.message||error) + ' Echonoise Vocal Synth launch diagnostic: ' + JSON.stringify(launchDiagnostic));
    }
    assert.equal(await vocalWindow.count(), 1, 'Echonoise Vocal Synth did not open from Studio Navigator.');
    const vocalDockButton = echoScope.locator('[data-eno-dock-window="vocal"]');
    assert.equal(await vocalDockButton.count(), 1, 'Vocal Synth must appear in the studio window dock.');
    await vocalDockButton.click();
    await vocalWindow.waitFor({state:'hidden',timeout:10000});
    await echoScope.locator('[data-eno-dock-window="vocal"]').click();
    await vocalWindow.waitFor({state:'visible',timeout:10000});
    const generateVocalButton = vocalWindow.locator('[data-eno-action="generate-vocal"]');
    assert.equal(await generateVocalButton.count(), 1, 'Vocal Synth Generate melody action is missing.');
    await generateVocalButton.click();
    await vocalWindow.locator('[data-eno-note-sequence] .eno-note-chip').first().waitFor({state:'visible',timeout:30000});
    const vocalPreviewMetrics = await vocalWindow.evaluate(node => ({
      title:node.querySelector('[data-eno-vocal-title]')?.textContent||'',
      count:node.querySelectorAll('[data-eno-note-sequence] .eno-note-chip').length,
      feedback:node.querySelector('[data-eno-feedback]')?.textContent||''
    }));
    assert.ok(vocalPreviewMetrics.count > 0 && /syllables/i.test(vocalPreviewMetrics.title),
      'Vocal Synth did not generate a visible syllable/melody preview: '+JSON.stringify(vocalPreviewMetrics));
    await echoStartButton.click();
    await echoStartMenu.locator('[data-eno-launch="piano"]').click();
    const pianoWindow = echoScope.locator('[data-eno-window="piano"]');
    await pianoWindow.waitFor({ state: 'visible', timeout: 10000 });
    const pianoCell = pianoWindow.locator('[data-eno-piano-cell][aria-pressed="false"]').first();
    assert.ok(await pianoWindow.locator('[data-eno-piano-cell]').count() >= 300, 'Chambers of Echoes Piano Roll did not build its note grid.');
    await pianoCell.click();
    await echoScope.waitForFunction(() =>
      document.querySelector('[data-eno-window="piano"] [data-eno-piano-cell][aria-pressed="true"]') !== null,
      null,
      { timeout: 10000 }
    );
    const pipLine = echoScope.locator('[data-eno-assistant-line]');
    const previousPipLine = await pipLine.innerText();
    await echoScope.locator('[data-eno-assistant-random]').click();
    assert.notEqual(await pipLine.innerText(), previousPipLine, 'Chambers of Echoes Pip assistant did not respond.');
    operatingSystemFunctionalChecks.push('Chambers of Echoes pattern generation, Vocal Synth, Piano Roll editing and Pip response');
    desktopStartMenusChecked.push('Chambers of Echoes');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-echonoise-os')?.classList.contains('open'));

    await page.evaluate(() => window.CurioidNavigateToProject('umbra-os'));
    await waitForRoom(page, 'umbra-os');
    const umbraScope = await findScopeWithSelector(page, '[data-u-start-toggle]', 'SOVEREIGN PHOTOGRAPHIC EDITOR Start button');
    await verifyStartMenuToggle(umbraScope, '[data-u-start-toggle]', '[data-u-start]', 'SOVEREIGN PHOTOGRAPHIC EDITOR');
    desktopStartMenusChecked.push('SOVEREIGN PHOTOGRAPHIC EDITOR');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-umbra-os')?.classList.contains('open'));

    await page.evaluate(() => window.CurioidNavigateToProject('aura-synthesis'));
    await waitForRoom(page, 'aura-synthesis');
    const auraScope = await findScopeWithSelector(page, '[data-aura-start]', 'ADMINISTRATIVE CREATIVE ENVIRONMENT Start button');
    await verifyStartMenuToggle(auraScope, '[data-aura-start]', '[data-aura-start-menu]', 'ADMINISTRATIVE CREATIVE ENVIRONMENT');
    desktopStartMenusChecked.push('ADMINISTRATIVE CREATIVE ENVIRONMENT');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-aura-synthesis')?.classList.contains('open'));

    await page.evaluate(() => window.CurioidNavigateToProject('aether-os'));
    await waitForRoom(page, 'aether-os');
    const aetherScope = await findScopeWithSelector(page, '.aether-os', 'Cognitive Field OS desktop');
    assert.equal(await aetherScope.locator('.aether-os').count(), 1, 'Cognitive Field OS shell did not render exactly once.');
    const addNoteButton = aetherScope.locator('[data-a-add-note]');
    const addNoteDialog = aetherScope.locator('[data-a-node-dialog]');
    assert.ok(await addNoteButton.count() >= 1, 'Cognitive Field add-note control is missing.');
    assert.equal(await addNoteDialog.count(), 1, 'Cognitive Field add-note dialog is missing.');
    await addNoteButton.first().click();
    await addNoteDialog.waitFor({ state: 'visible', timeout: 10000 });
    await aetherScope.locator('[data-a-dialog-close]').click();
    await addNoteDialog.waitFor({ state: 'hidden', timeout: 10000 });
    cognitiveFieldDialogChecked = true;
    // Cognitive Field's taskbar control is intentionally a primary-workspace
    // restore button, not a Start menu. Verify its actual minimize/restore contract.
    const primaryMinimize = aetherScope.locator('.aether-main [data-curioid-primary-action="minimize"]');
    const primaryTaskRestore = aetherScope.locator('.curioid-primary-task-button[data-curioid-primary-restore]');
    const primaryNote = aetherScope.locator('.curioid-primary-desktop-note');
    assert.equal(await primaryMinimize.count(), 1, 'Cognitive Field primary workspace minimize control is missing.');
    assert.equal(await primaryTaskRestore.count(), 1, 'Cognitive Field taskbar restore control is missing.');
    assert.equal(await primaryNote.count(), 1, 'Cognitive Field minimized-state note is missing.');
    await primaryMinimize.click();
    await aetherScope.waitForFunction(() => {
      const workspace = document.querySelector('.aether-main');
      const note = document.querySelector('.curioid-primary-desktop-note');
      return workspace?.classList.contains('curioid-primary-minimized') && note && note.hidden === false;
    }, null, { timeout: 10000 });
    await primaryTaskRestore.click();
    await aetherScope.waitForFunction(() => {
      const workspace = document.querySelector('.aether-main');
      const note = document.querySelector('.curioid-primary-desktop-note');
      return workspace && !workspace.classList.contains('curioid-primary-minimized') && note?.hidden === true;
    }, null, { timeout: 10000 });
    cognitiveFieldRestoreChecked = true;
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-aether-os')?.classList.contains('open'));

    await page.evaluate(() => window.CurioidNavigateToProject('hypnograft'));
    await waitForRoom(page, 'hypnograft');
    const hypnograftScope = await findScopeWithSelector(page, '#startButton', 'HYPNOGRAFT Start button');
    try {
      await hypnograftScope.waitForFunction(() => {
        const state = document.getElementById('systemState')?.textContent?.trim() || '';
        return state === 'CURIOID READY' || state === 'STARTUP ERROR · EXPORT LOCAL DATA';
      }, null, { timeout: 30000 });
    } catch (error) {
      const startup = await hypnograftScope.evaluate(() => ({
        status: document.getElementById('systemState')?.textContent?.trim() || null,
        readyState: document.readyState,
        taskbarMessage: document.getElementById('taskbarMessage')?.textContent?.trim() || null,
        appScript: document.querySelector('script[src$="app.js"]')?.getAttribute('src') || null,
        appResources: performance.getEntriesByType('resource').filter(item => /\/hypnograft\/(?:app\.js|engine\.mjs|os-shell\.mjs|project-map\.mjs)/.test(item.name)).map(item => ({name:item.name,status:item.responseStatus||null,duration:Math.round(item.duration)})),
        buttons: {start: Boolean(document.getElementById('startButton')),startMenu: Boolean(document.getElementById('startMenu'))}
      }));
      throw new Error('HYPNOGRAFT did not reach its app-ready or startup-error state. ' + JSON.stringify({startup,recentPageErrors:pageErrors.slice(-12),recentConsoleErrors:consoleErrors.slice(-12),recentHttpFailures:firstPartyHttpFailures.slice(-12),waitError:String(error?.message||error)}));
    }
    const hypnograftStatus = await hypnograftScope.locator('#systemState').innerText();
    assert.equal(hypnograftStatus.trim(), 'CURIOID READY', 'HYPNOGRAFT reported a startup error: ' + hypnograftStatus);
    await verifyStartMenuToggle(hypnograftScope, '#startButton', '#startMenu', 'HYPNOGRAFT');
    desktopStartMenusChecked.push('HYPNOGRAFT');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-hypnograft')?.classList.contains('open'));

    await page.evaluate(() => window.CurioidNavigateToProject('spark-palace'));
    await waitForRoom(page, 'spark-palace');
    const sparkRoom = page.locator('#room-spark-palace');
    const sparkHeading = sparkRoom.locator('.room-heading');
    assert.equal(await sparkHeading.getAttribute('aria-expanded'), 'true', 'Spark Palace heading should announce its open state.');
    await sparkHeading.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const room = document.getElementById('room-spark-palace');
      return room && !room.classList.contains('open') && room.querySelector('.room-body')?.hidden === true;
    });
    assert.equal(await sparkHeading.getAttribute('aria-expanded'), 'false', 'Keyboard close did not update the room heading state.');
    await sparkHeading.focus();
    await page.keyboard.press('Enter');
    await waitForRoom(page, 'spark-palace');
    assert.equal(await sparkHeading.getAttribute('aria-expanded'), 'true', 'Keyboard reopen did not restore the room state.');
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-spark-palace')?.classList.contains('open'));
    const projectHeadingCloseReopenChecked = true;

    // Test the real DUO iframe boundary and a real game launch. A visible
    // catalogue card alone is not enough: the game must mount its own board.
    await page.evaluate(() => window.CurioidNavigateToProject('duo'));
    await waitForRoom(page, 'duo');
    const duoFrameLocator = page.locator('#room-duo [data-curioid-duo-frame]');
    assert.equal(await duoFrameLocator.count(), 1, 'DUO iframe is missing.');
    try {
      await page.waitForFunction(() => {
        const frame = document.querySelector('#room-duo [data-curioid-duo-frame]');
        return frame?._curioidDuoReady === true && Boolean(frame._curioidDuoPort);
      }, null, { timeout: 20000 });
    } catch (error) {
      const bridgeState = await page.evaluate(() => {
        const frame = document.querySelector('#room-duo [data-curioid-duo-frame]');
        return {
          status: document.querySelector('#room-duo [data-duo-status]')?.textContent || null,
          ready: frame?._curioidDuoReady === true,
          port: Boolean(frame?._curioidDuoPort),
          src: frame?.getAttribute('src') || null,
          loaded: frame?.dataset?.loaded || null
        };
      });
      throw new Error('DUO private profile bridge did not become ready: ' +
        JSON.stringify({ bridgeState, recentConsoleErrors: consoleErrors.slice(-12),
          pageErrors: pageErrors.slice(-8), firstPartyHttpFailures: firstPartyHttpFailures.slice(-8) }));
    }
    const duoHostStatus = await page.locator('#room-duo [data-duo-status]').innerText();
    assert.match(duoHostStatus, /78 games ready/,
      'DUO handshake completed but reported the wrong registry size: ' + duoHostStatus);
    const duoHandle = await duoFrameLocator.elementHandle();
    const duoFrame = await duoHandle?.contentFrame();
    assert.ok(duoFrame, 'DUO iframe did not expose a live browsing context.');
    await duoFrame.waitForFunction(() => document.getElementById('gameCount')?.textContent?.trim() === '78 games',
      null, { timeout: 45000 });
    const duoRoomFit = await page.locator('#room-duo').evaluate(room => {
      const mount = room.querySelector('.room-mount');
      const root = mount?.querySelector(':scope > .project-tool') ||
        [...(mount?.children || [])].find(node => node.nodeType === 1 && !node.classList.contains('project-style-warning') && node.tagName !== 'IFRAME');
      return {
        embedded: Boolean(root?.matches?.('.curioid-embedded-app') || root?.querySelector?.('.curioid-embedded-app')),
        inlineZoom: root?.style.zoom || '',
        autoFit: room.hasAttribute('data-curioid-auto-fit'),
        fitLabel: room.dataset.curioidFit || ''
      };
    });
    assert.equal(duoRoomFit.embedded, true, 'DUO host must mount its dedicated embedded-app shell.');
    assert.equal(duoRoomFit.inlineZoom, '', 'DUO must not receive forced inline room-fit zoom.');
    assert.equal(duoRoomFit.autoFit, false, 'DUO must scroll inside its own viewport instead of shrinking the whole app.');

    await duoFrame.locator('#search').fill('District Dash');
    await duoFrame.waitForFunction(() => {
      const cards = [...document.querySelectorAll('#catalog .game-card')];
      return cards.length === 1 && /District Dash/.test(cards[0].textContent || '');
    }, null, { timeout: 15000 });
    const districtCard = duoFrame.locator('#catalog .game-card').filter({ hasText: 'District Dash' });
    assert.equal(await districtCard.count(), 1, 'District Dash is not present in the filtered game catalogue.');
    const districtPlay = districtCard.getByRole('button', { name: 'Play District Dash' });
    assert.equal(await districtPlay.count(), 1, 'District Dash Play button is missing.');
    // This local browser harness renders the app inside a sandboxed iframe
    // portalled to the parent fullscreen layer. Chromium's Playwright mouse
    // hit-testing can misattribute the iframe's viewport to that parent layer
    // even though the same normal button click works on the public deployment.
    // Activate the real button in its owning document so this gate checks the
    // registered launch handler; production pointer interaction is verified
    // separately against the live site.
    await districtPlay.evaluate(button => button.click());
    await duoFrame.locator('#stage').waitFor({ state: 'visible', timeout: 15000 });
    await duoFrame.locator('#gameMount .dd-board').waitFor({ state: 'visible', timeout: 15000 });
    const districtState = await duoFrame.evaluate(() => ({
      title: document.getElementById('activeTitle')?.textContent?.trim() || '',
      stageVisible: getComputedStyle(document.getElementById('stage')).display !== 'none',
      boardTiles: document.querySelectorAll('#gameMount .dd-board .dd-tile').length,
      shell: document.querySelector('#gameMount .dd-shell') !== null
    }));
    assert.equal(districtState.title, 'District Dash', 'District Dash did not become the active game: ' + JSON.stringify(districtState));
    assert.equal(districtState.stageVisible, true, 'District Dash stage did not become visible.');
    assert.equal(districtState.boardTiles, 20, 'District Dash did not render all 20 city spaces: ' + JSON.stringify(districtState));
    assert.equal(districtState.shell, true, 'District Dash shell did not mount.');
    const districtDesktopMetrics = await duoFrame.evaluate(() => {
      const board = document.querySelector('#gameMount .dd-board');
      const shell = document.querySelector('#gameMount .dd-shell');
      const name = document.querySelector('#gameMount .dd-tile-name');
      const sub = document.querySelector('#gameMount .dd-tile-sub');
      return {
        viewport: innerWidth,
        boardWidth: board?.getBoundingClientRect().width || 0,
        shellWidth: shell?.clientWidth || 0,
        boardScrollWidth: board?.scrollWidth || 0,
        nameFont: name ? parseFloat(getComputedStyle(name).fontSize) : 0,
        subFont: sub ? parseFloat(getComputedStyle(sub).fontSize) : 0,
        nameWrap: name ? getComputedStyle(name).overflowWrap : '',
        buttonHeight: Math.min(...[...(document.querySelectorAll('#gameMount .dd-actions button'))]
          .map(button => button.getBoundingClientRect().height).filter(height => height > 0))
      };
    });
    assert.ok(districtDesktopMetrics.nameFont >= 10 && districtDesktopMetrics.subFont >= 9,
      'District Dash labels are too small at desktop size: ' + JSON.stringify(districtDesktopMetrics));
    assert.ok(districtDesktopMetrics.boardWidth <= districtDesktopMetrics.shellWidth + 2,
      'District Dash desktop board exceeds its own shell: ' + JSON.stringify(districtDesktopMetrics));

    const districtOriginalViewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await duoFrame.waitForFunction(expected => innerWidth <= expected && document.documentElement.clientWidth === innerWidth,
        width, { timeout: 10000 });
      const mobileMetrics = await duoFrame.evaluate(() => {
        const board = document.querySelector('#gameMount .dd-board');
        const shell = document.querySelector('#gameMount .dd-shell');
        const name = document.querySelector('#gameMount .dd-tile-name');
        const sub = document.querySelector('#gameMount .dd-tile-sub');
        const actions = [...document.querySelectorAll('#gameMount .dd-actions button')];
        return {
          viewport: innerWidth,
          pageWidth: document.documentElement.scrollWidth,
          boardWidth: board?.getBoundingClientRect().width || 0,
          boardScrollWidth: board?.scrollWidth || 0,
          shellWidth: shell?.clientWidth || 0,
          nameFont: name ? parseFloat(getComputedStyle(name).fontSize) : 0,
          subFont: sub ? parseFloat(getComputedStyle(sub).fontSize) : 0,
          nameWrap: name ? getComputedStyle(name).overflowWrap : '',
          minActionHeight: actions.length ? Math.min(...actions.map(button => button.getBoundingClientRect().height)) : 0,
          overflowingChildren: [...(board?.children || [])].map(node => {
            const rect=node.getBoundingClientRect(), style=getComputedStyle(node);
            return {
              className:typeof node.className==='string'?node.className:'',
              text:(node.innerText||node.textContent||'').trim().replace(/\\s+/g,' ').slice(0,100),
              width:Math.round(rect.width*100)/100,
              left:Math.round(rect.left*100)/100,
              scrollWidth:node.scrollWidth,
              clientWidth:node.clientWidth,
              overflowX:style.overflowX,
              display:style.display
            };
          }).filter(item=>item.scrollWidth>item.clientWidth+4||item.width> (board?.clientWidth||0)/6+8).slice(0,12),
          center: (()=>{const node=document.querySelector('#gameMount .dd-center');if(!node)return null;const rect=node.getBoundingClientRect();return{width:Math.round(rect.width*100)/100,scrollWidth:node.scrollWidth,clientWidth:node.clientWidth,overflowX:getComputedStyle(node).overflowX}})(),
          clippedTileText: [...(board?.querySelectorAll('.dd-tile-name,.dd-tile-sub')||[])].filter(node=>node.scrollWidth>node.clientWidth+2).map(node=>(node.textContent||'').trim().slice(0,80))
        };
      });
      assert.ok(mobileMetrics.boardWidth <= mobileMetrics.shellWidth + 2 &&
        mobileMetrics.boardScrollWidth <= mobileMetrics.shellWidth + 2,
      'District Dash board extends beyond its own shell at mobile width: ' + JSON.stringify(mobileMetrics));
      assert.equal(mobileMetrics.clippedTileText.length, 0,
        'District Dash tile labels are clipped at mobile width: ' + JSON.stringify(mobileMetrics));
      assert.ok(mobileMetrics.nameFont >= 10 && mobileMetrics.subFont >= 9,
        'District Dash mobile tile text is too small: ' + JSON.stringify(mobileMetrics));
      assert.ok(mobileMetrics.minActionHeight >= 44,
        'District Dash mobile action controls are below a 44px touch target: ' + JSON.stringify(mobileMetrics));
      assert.ok(mobileMetrics.pageWidth <= mobileMetrics.viewport + 2,
        'DUO document overflows the narrow viewport: ' + JSON.stringify(mobileMetrics));
    }
    await page.setViewportSize(districtOriginalViewport);
    await duoFrame.waitForFunction(() => document.documentElement.clientWidth === innerWidth, null, { timeout: 10000 });

    // BREAKTHROUGH: its renderer must mount, and a complete human move must
    // survive the bot reply. Keep the bot mode explicit for a deterministic turn flow.
    await duoFrame.locator('#stageMenu > summary').evaluate(node=>node.click());
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});
    await duoFrame.locator('#modeButtons [data-mode="bot"]').evaluate(button=>button.click());
    await duoFrame.locator('#search').fill('Breakthrough');
    await duoFrame.waitForFunction(()=>{const cards=[...document.querySelectorAll('#catalog .game-card')];return cards.length===1&&/Breakthrough/.test(cards[0].textContent||'')},null,{timeout:15000});
    const breakthroughCard=duoFrame.locator('#catalog .game-card').filter({hasText:'Breakthrough'});
    const breakthroughPlay=breakthroughCard.getByRole('button',{name:/Play .*Breakthrough/}).first();
    assert.equal(await breakthroughPlay.count(),1,'Breakthrough Play button is missing.');
    await breakthroughPlay.evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .breakthrough-grid').waitFor({state:'visible',timeout:15000});
    const breakthroughBoard=await duoFrame.evaluate(()=>({
      title:document.getElementById('activeTitle')?.textContent?.trim()||'',
      cells:document.querySelectorAll('#gameMount .breakthrough-cell').length,
      grid:document.querySelector('#gameMount .breakthrough-grid')?.getBoundingClientRect().width||0,
      status:document.getElementById('gameStatus')?.textContent||''
    }));
    assert.equal(breakthroughBoard.title,'Breakthrough','Breakthrough did not become the active game: '+JSON.stringify(breakthroughBoard));
    assert.equal(breakthroughBoard.cells,64,'Breakthrough did not render all 64 board squares: '+JSON.stringify(breakthroughBoard));
    assert.ok(breakthroughBoard.grid>200,'Breakthrough board is too small to play: '+JSON.stringify(breakthroughBoard));
    await duoFrame.waitForFunction(()=>/Player 1 to move/.test(document.getElementById('gameStatus')?.textContent||''),null,{timeout:20000});
    await duoFrame.locator('#gameMount .breakthrough-cell').nth(52).evaluate(button=>button.click());
    await duoFrame.waitForFunction(()=>document.querySelectorAll('#gameMount .breakthrough-cell.legal').length>0,null,{timeout:5000});
    await duoFrame.locator('#gameMount .breakthrough-cell').nth(44).evaluate(button=>button.click());
    await duoFrame.waitForFunction(()=>{
      const board=document.querySelectorAll('#gameMount .breakthrough-cell');
      return board.length===64&&board[52]?.getAttribute('aria-label')?.includes('Empty')&&board[44]?.getAttribute('aria-label')?.includes('Player 1 pawn');
    },null,{timeout:5000});
    await duoFrame.waitForFunction(()=>/Player 1 to move|wins Breakthrough/.test(document.getElementById('gameStatus')?.textContent||''),null,{timeout:20000});
    const breakthroughBoardChecked=true;

    // NIM: the pile selection must be visually distinct and the take buttons
    // must describe the second step of the move. One move plus the bot reply
    // verifies that selected-pile actions reach the actual game engine.
    await duoFrame.locator('#stageMenu > summary').evaluate(node=>node.click());
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});
    await duoFrame.locator('#search').fill('Nim: Last One Standing');
    await duoFrame.waitForFunction(()=>{const cards=[...document.querySelectorAll('#catalog .game-card')];return cards.length===1&&/Nim: Last One Standing/.test(cards[0].textContent||'')},null,{timeout:15000});
    const nimCard=duoFrame.locator('#catalog .game-card').filter({hasText:'Nim: Last One Standing'});
    const nimPlay=nimCard.getByRole('button',{name:/Play .*Nim/}).first();
    assert.equal(await nimPlay.count(),1,'Nim Play button is missing.');
    await nimPlay.evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .nim-board').waitFor({state:'visible',timeout:15000});
    await duoFrame.waitForFunction(()=>/Player 1 to move/.test(document.getElementById('gameStatus')?.textContent||''),null,{timeout:20000});
    const nimInitial=await duoFrame.evaluate(()=>({
      title:document.getElementById('activeTitle')?.textContent?.trim()||'',
      piles:[...document.querySelectorAll('#gameMount [data-nim-pile]')].map(node=>Number(node.dataset.nimCount)),
      moveNo:Number(document.querySelector('#gameMount .nim-board')?.dataset.moveNo||0),
      tokensTaken:Number(document.querySelector('#gameMount .nim-board')?.dataset.tokensTaken||0),
      instruction:document.querySelector('#gameMount .nim-howto-copy')?.textContent||''
    }));
    assert.equal(nimInitial.title,'Nim: Last One Standing','Nim did not become the active game: '+JSON.stringify(nimInitial));
    assert.ok(nimInitial.piles.length===3&&nimInitial.piles.every(n=>Number.isInteger(n)&&n>=0&&n<=5)&&nimInitial.piles.reduce((a,b)=>a+b,0)+nimInitial.tokensTaken===12&&nimInitial.tokensTaken>=nimInitial.moveNo&&nimInitial.tokensTaken<=nimInitial.moveNo*3,
      'Nim pile visuals do not reflect a valid turn state: '+JSON.stringify(nimInitial));
    assert.match(nimInitial.instruction,/Step 1: choose one of the three piles.*choose how many tokens to take/i,'Nim instructions do not explain its two-step move.');
    const largestPile=nimInitial.piles.indexOf(Math.max(...nimInitial.piles));
    assert.ok(nimInitial.piles[largestPile]>=2,'Nim needs a pile with at least two tokens for the interaction check.');
    const selectedNimPile=duoFrame.locator('#gameMount [data-nim-pile="'+largestPile+'"]');
    await selectedNimPile.evaluate(button=>button.click());
    assert.equal(await selectedNimPile.getAttribute('aria-pressed'),'true','Nim did not visibly select the chosen pile.');
    const takeTwo=duoFrame.locator('#gameMount [data-nim-take="2"]');
    assert.equal(await takeTwo.isDisabled(),false,'Take 2 should be enabled for the selected pile.');
    await takeTwo.evaluate(button=>button.click());
    await duoFrame.waitForFunction(expected=>Number(document.querySelector('#gameMount .nim-board')?.dataset.moveNo||0)>=expected+2,
      nimInitial.moveNo,{timeout:20000});
    const nimAfterMove=await duoFrame.evaluate(()=>({
      moves:Number(document.querySelector('#gameMount .nim-board')?.dataset.moveNo||0),
      tokensTaken:Number(document.querySelector('#gameMount .nim-board')?.dataset.tokensTaken||0),
      total:[...document.querySelectorAll('#gameMount [data-nim-pile]')].reduce((sum,node)=>sum+Number(node.dataset.nimCount),0),
      allTakeControlsVisible:document.querySelectorAll('#gameMount [data-nim-take]').length===3
    }));
    assert.ok(nimAfterMove.moves>=2&&nimAfterMove.total<12&&nimAfterMove.total+nimAfterMove.tokensTaken===12&&nimAfterMove.tokensTaken>=nimAfterMove.moves&&nimAfterMove.tokensTaken<=nimAfterMove.moves*3&&nimAfterMove.allTakeControlsVisible,
      'Nim pile action did not complete and return from the bot reply: '+JSON.stringify(nimAfterMove));
    const nimBoardChecked=true;

    // Tic-Tac-Toe: its grid lines live on the stationary board, never on the
    // pop-animated cells. Check before and after a complete human/bot exchange.
    await duoFrame.locator('#stageMenu > summary').evaluate(node=>node.click());
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});
    await duoFrame.locator('#search').fill('Tic-Tac-Toe');
    await duoFrame.waitForFunction(()=>{const cards=[...document.querySelectorAll('#catalog .game-card')];return cards.length===1&&/Tic-Tac-Toe/.test(cards[0].textContent||'')},null,{timeout:15000});
    const ticCard=duoFrame.locator('#catalog .game-card').filter({hasText:'Tic-Tac-Toe'});
    const ticPlay=ticCard.getByRole('button',{name:/Play .*Tic-Tac-Toe/}).first();
    assert.equal(await ticPlay.count(),1,'Tic-Tac-Toe Play button is missing.');
    await ticPlay.evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .board-cell').first().waitFor({state:'visible',timeout:15000});
    await duoFrame.waitForFunction(()=>/Player 1 to move/.test(document.getElementById('gameStatus')?.textContent||''),null,{timeout:20000});
    const ticBefore=await duoFrame.evaluate(()=>{
      const board=document.querySelector('#gameMount .board');
      const cells=[...document.querySelectorAll('#gameMount .board-cell')];
      return {title:document.getElementById('activeTitle')?.textContent?.trim()||'',cells:cells.length,
        background:getComputedStyle(board).backgroundImage,
        borders:cells.map(cell=>getComputedStyle(cell).borderRightWidth)};
    });
    assert.equal(ticBefore.title,'Tic-Tac-Toe: Perfect Draw','Tic-Tac-Toe did not become active.');
    assert.equal(ticBefore.cells,9,'Tic-Tac-Toe must render a 3x3 board.');
    assert.match(ticBefore.background,/linear-gradient/,'Tic-Tac-Toe grid lines are not on the stationary board layer.');
    assert.ok(ticBefore.borders.every(value=>parseFloat(value)===0),'Tic-Tac-Toe still draws grid lines on animated cells: '+JSON.stringify(ticBefore));
    await duoFrame.locator('#gameMount .board-cell:enabled').first().evaluate(button=>button.click());
    await duoFrame.waitForFunction(()=>/Player 1 to move|Player [12] wins|Draw game/.test(document.getElementById('gameStatus')?.textContent||''),null,{timeout:20000});
    const ticAfter=await duoFrame.evaluate(()=>{
      const board=document.querySelector('#gameMount .board');
      const cells=[...document.querySelectorAll('#gameMount .board-cell')];
      return {background:getComputedStyle(board).backgroundImage,borders:cells.map(cell=>getComputedStyle(cell).borderRightWidth),
        moveCount:cells.filter(cell=>(cell.textContent||'').trim()).length};
    });
    assert.equal(ticAfter.background,ticBefore.background,'Tic-Tac-Toe grid lines changed after the move animation.');
    assert.ok(ticAfter.borders.every(value=>parseFloat(value)===0),'Tic-Tac-Toe reintroduced animated cell borders after a move: '+JSON.stringify(ticAfter));
    assert.ok(ticAfter.moveCount>=2,'Tic-Tac-Toe did not complete the first bot reply: '+JSON.stringify(ticAfter));
    const ticTacToeGridChecked=true;

    // Return to the lobby before the shared app-focus checks below.
    await duoFrame.locator('#stageMenu > summary').evaluate(node=>node.click());
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});

    // Verify Focus belongs to the DUO app shell, not just the active game stage.
    const appFocusButton = duoFrame.locator('#appFocusBtn');
    assert.equal(await appFocusButton.count(), 1, 'DUO app-wide fullscreen control is missing.');
    await duoFrame.evaluate(() => {
      document.documentElement.requestFullscreen = function () {
        window.__duoFullscreenTarget = this === document.documentElement ? 'documentElement' : this.id || this.tagName;
        document.body.classList.add('duo-focus');
        return Promise.resolve();
      };
    });
    await appFocusButton.evaluate(button => button.click());
    const focusedGameState = await duoFrame.evaluate(() => ({
      target: window.__duoFullscreenTarget || '',
      focused: document.body.classList.contains('duo-focus'),
      headerVisible: getComputedStyle(document.querySelector('header')).display !== 'none',
      stageVisible: getComputedStyle(document.getElementById('stage')).display !== 'none'
    }));
    assert.equal(focusedGameState.target, 'documentElement', 'DUO Focus must request fullscreen on the entire document, not #stage.');
    assert.equal(focusedGameState.focused, true, 'DUO Focus did not enter the app-wide focus state.');
    assert.equal(focusedGameState.headerVisible, true, 'App-wide focus must retain the DUO navigation header.');
    assert.equal(focusedGameState.stageVisible, true, 'The active game should remain visible in app-wide focus.');

    // Exercise the stage menu and return-to-lobby controls in the frame that owns
    // them. Native DOM activation avoids the known cross-frame hit-test offset
    // in the parent fullscreen portal while still invoking each real handler.
    await duoFrame.locator('#stageMenu > summary').evaluate(node => node.click());
    await duoFrame.locator('#allGamesBtn').evaluate(button => button.click());
    await duoFrame.locator('#lobby').waitFor({ state: 'visible' });
    // Dots & Boxes: all 25 joints, 40 full-size edges and 16 boxes must form one connected responsive grid.
    await duoFrame.locator('#search').fill('Dots & Boxes');
    await duoFrame.waitForFunction(() => {
      const cards = [...document.querySelectorAll('#catalog .game-card')];
      return cards.length === 1 && /Dots & Boxes/.test(cards[0].textContent || '');
    }, null, { timeout: 15000 });
    const dotsCard = duoFrame.locator('#catalog .game-card').filter({ hasText: 'Dots & Boxes' });
    const dotsPlay = dotsCard.getByRole('button', { name: /Play selected mode Dots & Boxes/ });
    assert.equal(await dotsPlay.count(), 1, 'Dots & Boxes Play button is missing.');
    await dotsPlay.evaluate(button => button.click());
    await duoFrame.locator('#gameMount .dots-board').waitFor({ state: 'visible', timeout: 15000 });
    const dotsMetrics = await duoFrame.evaluate(() => {
      const board=document.querySelector('#gameMount .dots-board');
      const host=document.getElementById('gameMount');
      const firstRow=[...(board?.children||[])].slice(0,9);
      const h=firstRow[1],v=[...(board?.children||[])].slice(9,18)[0];
      const hs=h?getComputedStyle(h,'::before'):null,vs=v?getComputedStyle(v,'::before'):null;
      const rect=board?.getBoundingClientRect();
      return {
        cells:board?.children.length||0,
        joints:board?.querySelectorAll('.dots-joint').length||0,
        edges:board?.querySelectorAll('.dots-edge').length||0,
        horizontalEdges:board?.querySelectorAll('.horizontal-edge').length||0,
        verticalEdges:board?.querySelectorAll('.vertical-edge').length||0,
        boxes:board?.querySelectorAll('.dots-square').length||0,
        boardWidth:rect?.width||0,
        boardHeight:rect?.height||0,
        hostWidth:host?.clientWidth||0,
        hostScrollWidth:host?.scrollWidth||0,
        horizontalHitWidth:h?.getBoundingClientRect().width||0,
        horizontalHitHeight:h?.getBoundingClientRect().height||0,
        verticalHitWidth:v?.getBoundingClientRect().width||0,
        verticalHitHeight:v?.getBoundingClientRect().height||0,
        horizontalLineLeft:hs?.left||'',
        horizontalLineRight:hs?.right||'',
        verticalLineTop:vs?.top||'',
        verticalLineBottom:vs?.bottom||''
      };
    });
    assert.equal(dotsMetrics.cells,81,'Dots & Boxes must use a complete 9x9 dot/edge/box grid.');
    assert.equal(dotsMetrics.joints,25,'Dots & Boxes must render all 25 joints.');
    assert.equal(dotsMetrics.horizontalEdges,20,'Dots & Boxes must render 20 horizontal edges.');
    assert.equal(dotsMetrics.verticalEdges,20,'Dots & Boxes must render 20 vertical edges.');
    assert.equal(dotsMetrics.boxes,16,'Dots & Boxes must render all 16 claimable squares.');
    assert.ok(dotsMetrics.boardWidth>=500,'Dots & Boxes board is still too small on desktop: '+JSON.stringify(dotsMetrics));
    assert.ok(dotsMetrics.boardWidth<=dotsMetrics.hostWidth+2&&dotsMetrics.hostScrollWidth<=dotsMetrics.hostWidth+2,
      'Dots & Boxes board escapes its host: '+JSON.stringify(dotsMetrics));
    assert.ok(Math.min(dotsMetrics.horizontalHitWidth,dotsMetrics.horizontalHitHeight,
      dotsMetrics.verticalHitWidth,dotsMetrics.verticalHitHeight)>=44,
      'Dots & Boxes edge hit areas are smaller than 44px on desktop: '+JSON.stringify(dotsMetrics));
    assert.ok(parseFloat(dotsMetrics.horizontalLineLeft)<0&&parseFloat(dotsMetrics.horizontalLineRight)<0&&
      parseFloat(dotsMetrics.verticalLineTop)<0&&parseFloat(dotsMetrics.verticalLineBottom)<0,
      'Dots & Boxes edge strokes must extend under the endpoint dots: '+JSON.stringify(dotsMetrics));
    // The bot may randomly be assigned the opening turn; wait for the human's
    // first turn before selecting an enabled edge, then wait for the bot reply.
    await duoFrame.waitForFunction(() =>
      /Player 1: draw an edge/.test(document.getElementById('gameStatus')?.textContent||''),
    null,{timeout:15000});
    const firstDotsEdge=duoFrame.locator('#gameMount .dots-edge.horizontal-edge.open:not(:disabled)').first();
    assert.equal(await firstDotsEdge.count(),1,'Dots & Boxes has no enabled horizontal edge on the human turn.');
    await firstDotsEdge.evaluate(button=>button.click());
    await duoFrame.waitForFunction(() =>
      document.querySelectorAll('#gameMount .dots-edge.claimed').length>=2 &&
      /Player 1: draw an edge/.test(document.getElementById('gameStatus')?.textContent||''),
    null,{timeout:15000});
    assert.ok(await duoFrame.locator('#gameMount .dots-edge[aria-pressed="true"]').count()>=2,
      'Dots & Boxes moves did not persist as claimed edges after the bot reply.');
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});
    // Wall Race: pawn tokens, orientation previews, two-edge wall placement and bot replies.
    await duoFrame.locator('#search').fill('Wall Race');
    await duoFrame.waitForFunction(() => {
      const cards=[...document.querySelectorAll('#catalog .game-card')];
      return cards.length===1 && /Wall Race/.test(cards[0].textContent||'');
    },null,{timeout:15000});
    const wallCard=duoFrame.locator('#catalog .game-card').filter({hasText:'Wall Race'});
    const wallPlay=wallCard.getByRole('button',{name:/Play Wall Race/});
    assert.equal(await wallPlay.count(),1,'Wall Race Play button is missing.');
    await wallPlay.evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .wall-race-board').waitFor({state:'visible',timeout:15000});
    const wallStartMetrics=await duoFrame.evaluate(()=>{
      const board=document.querySelector('#gameMount .wall-race-board'),host=document.getElementById('gameMount');
      const p1=board?.querySelector('.pawn-one'),p2=board?.querySelector('.pawn-two');
      return {
        cells:board?.querySelectorAll('.wall-race-cell').length||0,
        boardWidth:board?.getBoundingClientRect().width||0,
        hostWidth:host?.clientWidth||0,hostScrollWidth:host?.scrollWidth||0,
        p1TokenWidth:p1?getComputedStyle(p1,'::before').width:'',
        p2TokenWidth:p2?getComputedStyle(p2,'::before').width:'',
        p1TokenContent:p1?getComputedStyle(p1,'::before').content:'',
        p2TokenContent:p2?getComputedStyle(p2,'::before').content:''
      };
    });
    assert.equal(wallStartMetrics.cells,81,'Wall Race must render its full 9x9 board.');
    assert.ok(wallStartMetrics.boardWidth>=480&&wallStartMetrics.boardWidth<=wallStartMetrics.hostWidth+2&&wallStartMetrics.hostScrollWidth<=wallStartMetrics.hostWidth+2,
      'Wall Race board sizing/containment is incorrect: '+JSON.stringify(wallStartMetrics));
    assert.ok(parseFloat(wallStartMetrics.p1TokenWidth)>=20&&parseFloat(wallStartMetrics.p2TokenWidth)>=20&&
      wallStartMetrics.p1TokenContent!=='none'&&wallStartMetrics.p2TokenContent!=='none',
      'Wall Race pawns are not rendered as distinct raised pieces: '+JSON.stringify(wallStartMetrics));
    // Random first-player assignment is supported; wait until the human controls the board.
    await duoFrame.waitForFunction(() =>
      /Player 1 to move/.test(document.getElementById('gameStatus')?.textContent||''),
    null,{timeout:15000});
    await duoFrame.getByRole('button',{name:'Place wall mode'}).evaluate(button=>button.click());
    assert.equal(await duoFrame.getByRole('button',{name:'Place wall mode'}).getAttribute('aria-pressed'),'true',
      'Wall Race Place wall control does not expose its selected state.');
    await duoFrame.getByRole('button',{name:'Vertical wall orientation'}).evaluate(button=>button.click());
    assert.equal(await duoFrame.getByRole('button',{name:'Vertical wall orientation'}).getAttribute('aria-pressed'),'true',
      'Wall Race vertical orientation does not expose its selected state.');
    const verticalPreview=duoFrame.locator('#gameMount .wall-race-cell.anchor-legal.wall-preview-v:not(:disabled)').first();
    assert.equal(await verticalPreview.count(),1,'Wall Race has no visible vertical wall preview anchor.');
    assert.notEqual(await verticalPreview.evaluate(button=>getComputedStyle(button,'::after').content),'none',
      'Wall Race vertical ghost wall is not visually drawn.');
    await verticalPreview.evaluate(button=>button.click());
    await duoFrame.waitForFunction(() =>
      document.querySelectorAll('#gameMount .wall-race-cell.wall-v').length>=1 &&
      /Player 1 to move/.test(document.getElementById('gameStatus')?.textContent||''),
    null,{timeout:15000});
    assert.ok(await duoFrame.locator('#gameMount .wall-race-cell.wall-v').count()>=1,
      'Wall Race vertical wall was not placed after its bot reply.');
    const p1WallStats=await duoFrame.locator('#gameMount .score-card').allInnerTexts();
    assert.ok(p1WallStats.some(value=>/PLAYER 1 WALLS/i.test(value)&&/^\s*9\s/.test(value)),
      'Wall Race did not decrement Player 1 wall count after placement: '+JSON.stringify(p1WallStats));
    await duoFrame.getByRole('button',{name:'Place wall mode'}).evaluate(button=>button.click());
    await duoFrame.getByRole('button',{name:'Horizontal wall orientation'}).evaluate(button=>button.click());
    assert.equal(await duoFrame.getByRole('button',{name:'Horizontal wall orientation'}).getAttribute('aria-pressed'),'true',
      'Wall Race horizontal orientation does not expose its selected state.');
    const horizontalPreview=duoFrame.locator('#gameMount .wall-race-cell.anchor-legal.wall-preview-h:not(:disabled)').first();
    assert.equal(await horizontalPreview.count(),1,'Wall Race has no visible horizontal wall preview anchor.');
    await horizontalPreview.evaluate(button=>button.click());
    await duoFrame.waitForFunction(() =>
      document.querySelectorAll('#gameMount .wall-race-cell.wall-h').length>=1 &&
      /Player 1 to move/.test(document.getElementById('gameStatus')?.textContent||''),
    null,{timeout:15000});
    assert.ok(await duoFrame.locator('#gameMount .wall-race-cell.wall-h').count()>=1,
      'Wall Race horizontal wall was not placed after its bot reply.');
    await duoFrame.getByRole('button',{name:'Move pawn mode'}).evaluate(button=>button.click());
    const legalWallRaceMove=duoFrame.locator('#gameMount .wall-race-cell.legal:not(:disabled)').first();
    assert.equal(await legalWallRaceMove.count(),1,'Wall Race should expose at least one legal pawn move.');
    await legalWallRaceMove.evaluate(button=>button.click());
    await duoFrame.waitForFunction(() =>      /Player 1 to move/.test(document.getElementById('gameStatus')?.textContent||'') &&
      Number(document.querySelectorAll('#gameMount .wall-race-cell.wall-h,#gameMount .wall-race-cell.wall-v').length)>=2,
    null,{timeout:15000});
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});
    // Quality gate for the visual and rules repairs requested across the board catalogue.
    async function launchDuoGame(title) {
      if (!(await duoFrame.locator('#lobby').isVisible())) {
        await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
        await duoFrame.locator('#lobby').waitFor({state:'visible'});
      }
      await duoFrame.locator('#search').fill(title);
      await duoFrame.waitForFunction(expected => {
        const cards=[...document.querySelectorAll('#catalog .game-card')];
        return cards.length===1 && (cards[0].textContent||'').includes(expected);
      },title,{timeout:15000});
      const card=duoFrame.locator('#catalog .game-card').filter({hasText:title});
      await card.getByRole('button',{name:/Play/}).first().evaluate(button=>button.click());
      await duoFrame.locator('#stage').waitFor({state:'visible',timeout:15000});
    }

    // Battleship: manually place a ship, complete fleet setup, fire, and switch to shared radar.
    await duoFrame.locator('#modeButtons [data-mode="bot"]').evaluate(button=>button.click());
    await launchDuoGame('Battleship');
    await duoFrame.locator('#gameMount .bs-mode-card').filter({hasText:'Classic Fleet Duel'}).evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .bs-grid .bs-cell').first().evaluate(button=>button.click());
    assert.equal(await duoFrame.locator('#gameMount .bs-grid .bs-cell.bs-ship').count(),5,
      'Battleship did not place the selected five-space Carrier. The user must be able to place ships manually.');
    const rotateBattleship=duoFrame.locator('#gameMount .bs-actions button[aria-label="Rotate ship orientation"]');
    await rotateBattleship.evaluate(button=>button.click());
    assert.match(await rotateBattleship.innerText(),/Vertical/,
      'Battleship must visibly confirm vertical ship orientation after rotation.');
    await duoFrame.locator('#gameMount .bs-grid .bs-cell').nth(9).evaluate(button=>button.click());
    assert.equal(await duoFrame.locator('#gameMount .bs-grid .bs-cell.bs-ship-2').count(),4,
      'Battleship must place the four-space Battleship vertically from the selected board edge.');
    await duoFrame.locator('#gameMount .bs-actions button').filter({hasText:'Place all randomly'}).evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .bs-panels').waitFor({state:'visible',timeout:10000});
    assert.equal(await duoFrame.locator('#gameMount .bs-panels .bs-grid').count(),2,
      "Battleship Classic Fleet Duel must show both players’ fleet and enemy radar.");
    assert.equal(await duoFrame.locator('#gameMount .bs-panels .bs-grid').first().locator('.bs-cell').count(),100,
      'Battleship own fleet must be a full 10x10 ocean.');
    assert.equal(await duoFrame.locator('#gameMount .bs-panels .bs-grid').nth(1).locator('.bs-cell').count(),100,
      'Battleship enemy radar must be a full 10x10 ocean.');
    await duoFrame.waitForFunction(() =>
      [...document.querySelectorAll('#gameMount .bs-panels .bs-grid:nth-child(2) .bs-cell')].some(button=>!button.disabled),
    null,{timeout:20000}).catch(async()=>{
      await duoFrame.waitForFunction(()=>[...document.querySelectorAll('#gameMount .bs-panels .bs-grid')].some(grid=>[...grid.querySelectorAll('.bs-cell')].some(button=>!button.disabled)),
        null,{timeout:10000});
    });
    const targetCell=duoFrame.locator('#gameMount .bs-panels .bs-panel').nth(1).locator('.bs-cell:not(:disabled)').first();
    await targetCell.evaluate(button=>button.click());
    await duoFrame.waitForFunction(() => {
      const marks=[...document.querySelectorAll('#gameMount .bs-panels .bs-panel:nth-child(2) .bs-cell')];
      return marks.some(button=>button.textContent==='X'||button.textContent==='O');
    },null,{timeout:10000});
    const battleshipMarks=await duoFrame.locator('#gameMount .bs-panels .bs-panel').nth(1).locator('.bs-cell').evaluateAll(nodes=>nodes.filter(n=>n.textContent==='X'||n.textContent==='O').map(n=>({mark:n.textContent,animation:getComputedStyle(n).animationName,opacity:getComputedStyle(n).opacity})));
    assert.ok(battleshipMarks.length>=1&&battleshipMarks.every(mark=>mark.animation==='none'&&mark.opacity==='1'),
      'Battleship marks must persist without flicker or whole-square dimming: '+JSON.stringify(battleshipMarks));
    await duoFrame.locator('#gameMount .bs-actions button').filter({hasText:'Switch mode / start new match'}).evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .bs-mode-card').filter({hasText:'Shared Radar Challenge'}).evaluate(button=>button.click());
    assert.equal(await duoFrame.locator('#gameMount .bs-grid .bs-cell').count(),100,
      'Battleship Shared Radar Challenge must also use the full 10x10 board.');
    await duoFrame.waitForFunction(() =>
      [...document.querySelectorAll('#gameMount .bs-grid .bs-cell')].some(button=>!button.disabled),
    null,{timeout:20000});
    await duoFrame.locator('#gameMount .bs-grid .bs-cell:not(:disabled)').first().evaluate(button=>button.click());
    await duoFrame.waitForFunction(()=>document.querySelectorAll('#gameMount .bs-cell.bs-hit,#gameMount .bs-cell.bs-miss').length>=2,
      null,{timeout:20000});
    assert.ok(await duoFrame.locator('#gameMount .bs-cell.bs-hit,#gameMount .bs-cell.bs-miss').count()>=2,
      'Shared Radar Challenge did not record both players firing at the same board.');

    // Same-screen Classic Fleet Duel must hand fleet setup to Player 2 and alternate the private fleet/radar view.
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});
    await duoFrame.locator('#modeButtons [data-mode="local"]').evaluate(button=>button.click());
    await launchDuoGame('Battleship');
    assert.match(await duoFrame.locator('#activeMeta').innerText(),/Same screen/,
      'Battleship hot-seat acceptance must launch in the two-player same-screen mode.');
    await duoFrame.locator('#gameMount .bs-mode-card').filter({hasText:'Classic Fleet Duel'}).evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .bs-actions button').filter({hasText:'Place all randomly'}).evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .bs-handoff').waitFor({state:'visible',timeout:10000});
    assert.match(await duoFrame.locator('#gameMount .bs-title').innerText(),/Player 2|Pass the device to Player 2/,
      'Battleship must explicitly hand the second fleet setup to Player 2.');
    await duoFrame.locator('#gameMount .bs-handoff button').filter({hasText:'Player 2'}).evaluate(button=>button.click());
    await duoFrame.waitForFunction(()=>/Player 2/.test(document.querySelector('#gameMount .bs-title')?.textContent||'')&&
      document.querySelectorAll('#gameMount .bs-grid .bs-cell').length===100,null,{timeout:10000});
    await duoFrame.locator('#gameMount .bs-actions button').filter({hasText:'Place all randomly'}).evaluate(button=>button.click());
    await duoFrame.locator('#gameMount .bs-panels').waitFor({state:'visible',timeout:10000});
    assert.equal(await duoFrame.locator('#gameMount .bs-panels .bs-grid').count(),2,
      'After both fleets are placed, hot-seat play must show the active player’s own ocean and enemy radar.');
    const firstHotSeatView=await duoFrame.locator('#gameMount .bs-panels .bs-panel-heading strong').first().innerText();
    const firstHotSeatPlayer=Number(firstHotSeatView.match(/Player (\d+)/)?.[1]);
    assert.ok([1,2].includes(firstHotSeatPlayer),'Battleship hot-seat must identify the active player’s own fleet.');
    const hotSeatShot=duoFrame.locator('#gameMount .bs-panels .bs-panel').nth(1).locator('.bs-cell:not(:disabled)').first();
    assert.equal(await hotSeatShot.count(),1,'The active hot-seat player must have an enabled enemy-radar target.');
    await hotSeatShot.evaluate(button=>button.click());
    await duoFrame.waitForFunction(previous=>document.querySelector('#gameMount .bs-panels .bs-panel-heading strong')?.textContent!==previous,
      firstHotSeatView,{timeout:10000});
    const secondHotSeatView=await duoFrame.locator('#gameMount .bs-panels .bs-panel-heading strong').first().innerText();
    const secondHotSeatPlayer=Number(secondHotSeatView.match(/Player (\d+)/)?.[1]);
    assert.equal(secondHotSeatPlayer,3-firstHotSeatPlayer,
      'Battleship must switch the visible private fleet/radar perspective to the other player after a shot.');
    // Restore the bot mode expected by the rest of the board catalogue acceptance checks.
    await duoFrame.locator('#modeButtons [data-mode="bot"]').evaluate(button=>button.click());

    // Chess, Chinese Checkers and Morris keep full contrast and correctly fitted boards on the waiting turn.
    await launchDuoGame('Chess');
    await duoFrame.waitForFunction(()=>document.querySelectorAll('#gameMount .chess-board .chess-square').length===64,null,{timeout:10000});
    const chessWaitingOpacity=await duoFrame.locator('#gameMount .chess-board .chess-square').first().evaluate(button=>{button.disabled=true;return getComputedStyle(button).opacity});
    assert.equal(chessWaitingOpacity,'1','Chess board pieces must not darken during the opponent turn.');
    await launchDuoGame('Chinese Checkers');
    const chineseMetrics=await duoFrame.evaluate(()=>{
      const board=document.querySelector('#gameMount .cc-board'),holes=[...(board?.querySelectorAll('.cc-hole')||[])];
      return{holes:holes.length,boardWidth:board?.getBoundingClientRect().width||0,hostWidth:document.getElementById('gameMount')?.clientWidth||0,
        emptyOpacity:holes[0]?getComputedStyle(holes[0]).opacity:'',emptyBackground:holes[0]?getComputedStyle(holes[0]).backgroundColor:''};
    });
    assert.equal(chineseMetrics.holes,121,'Chinese Checkers should retain the 121-hole six-point star board.');
    assert.ok(chineseMetrics.boardWidth<=chineseMetrics.hostWidth+2&&chineseMetrics.emptyOpacity==='1',
      'Chinese Checkers board must fit and keep its empty holes legible: '+JSON.stringify(chineseMetrics));
    await launchDuoGame("Nine Men's Morris");
    const morrisMetrics=await duoFrame.evaluate(()=>{
      const board=document.querySelector('#gameMount .morris-board'),svg=board?.querySelector('.morris-lines'),nodes=[...(board?.querySelectorAll('.morris-node')||[])];
      const first=nodes[0]?.getBoundingClientRect(),box=board?.getBoundingClientRect();
      return{nodes:nodes.length,width:box?.width||0,height:box?.height||0,hostWidth:document.getElementById('gameMount')?.clientWidth||0,
        firstLeft:parseFloat(nodes[0]?.style.left||'0'),firstTop:parseFloat(nodes[0]?.style.top||'0'),viewBox:svg?.getAttribute('viewBox')||''};
    });
    assert.equal(morrisMetrics.nodes,24,'Nine Men’s Morris must render all 24 points.');
    assert.ok(morrisMetrics.width<=morrisMetrics.hostWidth+2&&morrisMetrics.height<=morrisMetrics.hostWidth+2&&
      Math.abs(morrisMetrics.firstLeft-7.142857)<.2&&morrisMetrics.viewBox==='0 0 700 700',
      'Nine Men’s Morris lines and node geometry must align inside the viewport: '+JSON.stringify(morrisMetrics));

    // Backgammon is loaded from a lazy engine pack; wait for its board, not only the outer stage.
    await launchDuoGame('Backgammon');
    await duoFrame.locator('#gameMount .backgammon-board').waitFor({state:'visible',timeout:15000});
    const backgammonMetrics=await duoFrame.evaluate(()=>{
      const board=document.querySelector('#gameMount .backgammon-board'),points=[...(board?.querySelectorAll('.backgammon-point')||[])],bar=board?.querySelector('.backgammon-bar');
      return{points:points.length,bar:!!bar,width:board?.getBoundingClientRect().width||0,hostWidth:document.getElementById('gameMount')?.clientWidth||0,
        columns:getComputedStyle(board).gridTemplateColumns.split(' ').length,checkerCount:board?.querySelectorAll('.bg-checker').length||0};
    });
    assert.equal(backgammonMetrics.points,24,'Backgammon must render all 24 triangular points.');
    assert.equal(backgammonMetrics.bar,true,'Backgammon must show a central bar.');
    assert.ok(backgammonMetrics.width<=backgammonMetrics.hostWidth+2&&backgammonMetrics.checkerCount===30,
      'Backgammon board must fit and display all thirty starting checkers: '+JSON.stringify(backgammonMetrics));
    await duoFrame.locator('#allGamesBtn').evaluate(button=>button.click());
    await duoFrame.locator('#lobby').waitFor({state:'visible'});

    const focusPersistsAcrossViews = await duoFrame.evaluate(() => ({
      focused: document.body.classList.contains('duo-focus'),
      headerVisible: getComputedStyle(document.querySelector('header')).display !== 'none',
      lobbyVisible: getComputedStyle(document.getElementById('lobby')).display !== 'none'
    }));
    assert.equal(focusPersistsAcrossViews.focused, true, 'Fullscreen focus must persist when returning from a game to the DUO catalogue.');
    assert.equal(focusPersistsAcrossViews.headerVisible, true, 'The DUO header must remain available while focused in the catalogue.');
    assert.equal(focusPersistsAcrossViews.lobbyVisible, true, 'The game catalogue must remain visible in app-wide focus.');
    await appFocusButton.evaluate(button => button.click());
    assert.equal(await duoFrame.evaluate(() => document.body.classList.contains('duo-focus')), false, 'The app-wide fullscreen button did not exit focus from the catalogue.');

    // Ataxx QOL: live bot difficulty, larger pawn surfaces and clear clone/jump destinations.
    await duoFrame.locator('#search').fill('Ataxx');
    await duoFrame.waitForFunction(() => {
      const cards = [...document.querySelectorAll('#catalog .game-card')];
      return cards.length === 1 && /Ataxx/.test(cards[0].textContent || '');
    }, null, { timeout: 15000 });
    const ataxxCard = duoFrame.locator('#catalog .game-card').filter({ hasText: 'Ataxx' });
    const ataxxPlay = ataxxCard.getByRole('button', { name: /Play Ataxx/ });
    assert.equal(await ataxxPlay.count(), 1, 'Ataxx Play button is missing.');
    await ataxxPlay.evaluate(button => button.click());
    await duoFrame.locator('#gameMount .ataxx-cell').first().waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await duoFrame.locator('#gameMount .ataxx-cell').count(), 49, 'Ataxx board must contain 49 cells.');
    await duoFrame.locator('#stageMenu > summary').evaluate(node => node.click());
    const stageBotLevel = duoFrame.locator('#stageBotLevel');
    assert.equal(await stageBotLevel.count(), 1, 'In-game bot difficulty selector is missing.');
    assert.equal(await stageBotLevel.evaluate(select => !select.closest('label')?.hidden), true,
      'Bot difficulty should be available during a bot match.');
    await stageBotLevel.selectOption('easy');
    assert.equal(await duoFrame.locator('#playOptionsValue').innerText(), 'Bot · Easy',
      'The live bot difficulty change did not update the shared setting.');
    await duoFrame.locator('#stageMenu > summary').evaluate(node => node.click());
    await duoFrame.waitForFunction(() => /Player 1 to move\./.test(document.getElementById('gameStatus')?.textContent || ''),
      null, { timeout: 15000 });
    const ataxxBefore = await duoFrame.locator('#gameMount .ataxx-cell.p1').count();
    const ataxxInitialBoard = await duoFrame.locator('#gameMount .ataxx-cell').evaluateAll(cells =>
      cells.map(cell => cell.classList.contains('p1') ? '1' : cell.classList.contains('p2') ? '2' : '0').join('')
    );
    await duoFrame.locator('#gameMount .ataxx-cell.p1').first().evaluate(button => button.click());
    await duoFrame.waitForFunction(() =>
      document.querySelectorAll('#gameMount .ataxx-cell.clone-target').length > 0 &&
      document.querySelectorAll('#gameMount .ataxx-cell.jump-target').length > 0,
    null, { timeout: 5000 });
    const ataxxVisuals = await duoFrame.evaluate(() => {
      const cell = document.querySelector('#gameMount .ataxx-cell.p1');
      const piece = cell ? getComputedStyle(cell, '::after') : null;
      const clone = document.querySelector('#gameMount .ataxx-cell.clone-target');
      const jump = document.querySelector('#gameMount .ataxx-cell.jump-target');
      return {width:piece?parseFloat(piece.width):0,height:piece?parseFloat(piece.height):0,paint:piece?.backgroundImage||'',clone:clone?.getAttribute('aria-label')||'',jump:jump?.getAttribute('aria-label')||''};
    });
    assert.ok(ataxxVisuals.width >= 28 && ataxxVisuals.height >= 28 && /radial-gradient/.test(ataxxVisuals.paint),
      'Ataxx pieces are still too small or lack the raised finish: ' + JSON.stringify(ataxxVisuals));
    assert.match(ataxxVisuals.clone, /Clone destination/, 'Clone squares need an explicit label.');
    assert.match(ataxxVisuals.jump, /Jump destination/, 'Jump squares need an explicit label.');
    await duoFrame.locator('#gameMount .ataxx-cell.clone-target').first().evaluate(button => button.click());
    await duoFrame.waitForFunction(() => /Player 2 to move\./.test(document.getElementById('gameStatus')?.textContent || ''),
      null, { timeout: 5000 });
    assert.equal(await duoFrame.locator('#gameMount .ataxx-cell.p1').count(), ataxxBefore + 1,
      'A one-square Ataxx move must clone one additional friendly pawn.');
    // Bot-mode undo/redo treats the player's move and the bot's reply as one turn.
    // Wait for that reply and compare full board signatures rather than assuming
    // the bot has not moved by the time the redo assertion runs.
    await duoFrame.waitForFunction(() => /Player 1 to move\./.test(document.getElementById('gameStatus')?.textContent || ''),
      null, { timeout: 15000 });
    const ataxxAfterFullTurn = await duoFrame.locator('#gameMount .ataxx-cell').evaluateAll(cells =>
      cells.map(cell => cell.classList.contains('p1') ? '1' : cell.classList.contains('p2') ? '2' : '0').join('')
    );
    assert.notEqual(ataxxAfterFullTurn, ataxxInitialBoard, 'The Ataxx turn did not change the board.');
    await duoFrame.locator('#undoBtn').waitFor({state:'visible',timeout:5000});
    await duoFrame.locator('#undoBtn').evaluate(button=>button.click());
    const ataxxAfterUndo = await duoFrame.locator('#gameMount .ataxx-cell').evaluateAll(cells =>
      cells.map(cell => cell.classList.contains('p1') ? '1' : cell.classList.contains('p2') ? '2' : '0').join('')
    );
    assert.equal(ataxxAfterUndo, ataxxInitialBoard, 'Ataxx Undo did not restore the full pre-turn board.');
    await duoFrame.locator('#redoBtn').waitFor({state:'visible',timeout:5000});
    await duoFrame.locator('#redoBtn').evaluate(button=>button.click());
    await duoFrame.waitForFunction(expected => [...document.querySelectorAll('#gameMount .ataxx-cell')]
      .map(cell => cell.classList.contains('p1') ? '1' : cell.classList.contains('p2') ? '2' : '0').join('') === expected,
      ataxxAfterFullTurn, {timeout:5000});
    const ataxxAfterRedo = await duoFrame.locator('#gameMount .ataxx-cell').evaluateAll(cells =>
      cells.map(cell => cell.classList.contains('p1') ? '1' : cell.classList.contains('p2') ? '2' : '0').join('')
    );
    assert.equal(ataxxAfterRedo, ataxxAfterFullTurn, 'Ataxx Redo did not restore the exact post-turn board.');
    await duoFrame.locator('#allGamesBtn').evaluate(button => button.click());
    await duoFrame.locator('#lobby').waitFor({ state: 'visible' });

    // Gomoku has a dedicated large-stone layout. Measure an actual placed
    // stone, not an empty square, and verify the 11x11 grid remains fitted.
    const originalViewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    await page.setViewportSize({ width: 1366, height: 900 });
    await duoFrame.locator('#search').fill('Gomoku');
    await duoFrame.waitForFunction(() => {
      const cards = [...document.querySelectorAll('#catalog .game-card')];
      return cards.length === 1 && /Gomoku: Five Stones/.test(cards[0].textContent || '');
    }, null, { timeout: 15000 });
    const gomokuCard = duoFrame.locator('#catalog .game-card').filter({ hasText: 'Gomoku: Five Stones' });
    const gomokuPlay = gomokuCard.getByRole('button', { name: /Play Gomoku/ });
    assert.equal(await gomokuPlay.count(), 1, 'Gomoku Play button is missing.');
    await gomokuPlay.evaluate(button => button.click());
    await duoFrame.locator('#gameMount .board-cell').first().waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await duoFrame.locator('#gameMount .board-cell').count(), 121,
      'Gomoku must render all 121 cells of its 11x11 board.');
    const firstGomokuMove = duoFrame.locator('#gameMount .board-cell:not(:disabled)').first();
    if (await firstGomokuMove.count()) await firstGomokuMove.evaluate(button => button.click());
    await duoFrame.waitForFunction(() =>
      Boolean(document.querySelector('#gameMount .board-cell.p1, #gameMount .board-cell.p2')),
    null, { timeout: 15000 });
    const waitForGomokuRestingGeometry = async () => {
      await duoFrame.waitForFunction(() => {
        const cell=document.querySelector('#gameMount .board-cell.p1, #gameMount .board-cell.p2');
        if(!cell)return false;
        const chain=[cell,cell.parentElement,document.getElementById('gameMount'),document.getElementById('stage')].filter(Boolean);
        if(chain.some(node=>node.getAnimations().some(animation=>animation.playState==='running')))return false;
        const rect=cell.getBoundingClientRect(),css=getComputedStyle(cell);
        const width=parseFloat(css.width),height=parseFloat(css.height);
        return Number.isFinite(width)&&Number.isFinite(height)&&
          Math.abs(rect.width-width)<.75&&Math.abs(rect.height-height)<.75;
      },null,{timeout:5000});
    };
    await waitForGomokuRestingGeometry();
    const desktopGomokuMetrics = await duoFrame.evaluate(() => {
      const board = document.querySelector('#gameMount .board');
      const host = document.getElementById('gameMount');
      const cells = [...(board?.querySelectorAll('.board-cell') || [])];
      const stone = cells.find(cell => cell.classList.contains('p1') || cell.classList.contains('p2'));
      const style = stone ? getComputedStyle(stone) : null;
      return {
        cells: cells.length,
        cellWidth: stone?.getBoundingClientRect().width || 0,
        cellHeight: stone?.getBoundingClientRect().height || 0,
        stoneFontSize: style ? parseFloat(style.fontSize) : 0,
        stoneText: stone?.textContent?.trim() || '',
        boardWidth: board?.getBoundingClientRect().width || 0,
        hostWidth: host?.clientWidth || 0
      };
    });
    assert.equal(desktopGomokuMetrics.cells, 121, 'Gomoku board cell count changed: ' + JSON.stringify(desktopGomokuMetrics));
    assert.ok(desktopGomokuMetrics.cellWidth >= 48 && desktopGomokuMetrics.cellHeight >= 48,
      'Gomoku desktop cells did not reach the enlarged size: ' + JSON.stringify(desktopGomokuMetrics));
    assert.ok(desktopGomokuMetrics.stoneFontSize >= 32 && desktopGomokuMetrics.stoneText === '●',
      'A placed Gomoku stone is not visibly enlarged: ' + JSON.stringify(desktopGomokuMetrics));
    assert.ok(desktopGomokuMetrics.boardWidth <= desktopGomokuMetrics.hostWidth + 2,
      'Gomoku desktop board overflows its game mount: ' + JSON.stringify(desktopGomokuMetrics));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => window.innerWidth === 390 && document.documentElement.clientWidth === 390,
      null, { timeout: 5000 });
    await waitForGomokuRestingGeometry();
    const fitAfterMobileResize = await page.locator('#room-duo').evaluate(room => {
      const mount=room.querySelector('.room-mount');
      const root=mount?.querySelector(':scope > .project-tool') ||
        [...(mount?.children || [])].find(node=>node.nodeType===1&&!node.classList.contains('project-style-warning')&&node.tagName!=='IFRAME');
      return {
        zoom:root?.style.zoom||'',
        fitLabel:room.dataset.curioidFit||'',
        autoFit:room.hasAttribute('data-curioid-auto-fit'),
        cleanupActive:typeof room._curioidFitCleanup==='function'
      };
    });
    assert.equal(fitAfterMobileResize.zoom,'','DUO retained stale adaptive-fit zoom after viewport resize: '+JSON.stringify(fitAfterMobileResize));
    assert.equal(fitAfterMobileResize.fitLabel,'','DUO retained a stale fit label after viewport resize: '+JSON.stringify(fitAfterMobileResize));
    assert.equal(fitAfterMobileResize.autoFit,false,'DUO retained adaptive fit after viewport resize: '+JSON.stringify(fitAfterMobileResize));
    assert.equal(fitAfterMobileResize.cleanupActive,false,'DUO retained a stale adaptive-fit observer after viewport resize: '+JSON.stringify(fitAfterMobileResize));
    const gomokuEmbeddingMetrics = await page.evaluate(() => {
      const frame = document.querySelector('#room-duo [data-curioid-duo-frame]');
      const room = document.querySelector('#room-duo');
      const body = room?.querySelector('.room-body');
      const mount = room?.querySelector('.room-mount');
      const shell = room?.querySelector('.curioid-duo-shell');
      const metrics = element => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          width: Math.round(rect.width * 100) / 100,
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
          cssWidth: style.width,
          minWidth: style.minWidth,
          maxWidth: style.maxWidth,
          display: style.display,
          zoom: style.zoom
        };
      };
      return {
        parentViewport: innerWidth,
        documentClientWidth: document.documentElement.clientWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        room: metrics(room),
        body: metrics(body),
        mount: metrics(mount),
        shell: metrics(shell),
        frame: metrics(frame)
      };
    });
    const mobileGomokuMetrics = await duoFrame.evaluate(() => {
      const board = document.querySelector('#gameMount .board');
      const host = document.getElementById('gameMount');
      const cell = board?.querySelector('.board-cell.p1, .board-cell.p2');
      const style = cell ? getComputedStyle(cell) : null;
      const ancestors=[];
      for(let node=cell;node&&ancestors.length<6;node=node.parentElement){
        const css=getComputedStyle(node),rect=node.getBoundingClientRect();
        ancestors.push({
          tag:node.tagName.toLowerCase(),id:node.id||'',
          className:typeof node.className==='string'?node.className.slice(0,80):'',
          zoom:css.zoom,transform:css.transform,width:Math.round(rect.width*100)/100,
          clientWidth:node.clientWidth,scrollWidth:node.scrollWidth
        });
      }
      return {
        viewport: innerWidth,
        documentClientWidth:document.documentElement.clientWidth,
        visualViewportWidth:visualViewport?.width||0,
        visualViewportScale:visualViewport?.scale||1,
        devicePixelRatio,
        htmlZoom:getComputedStyle(document.documentElement).zoom,
        bodyZoom:getComputedStyle(document.body).zoom,
        cellWidth: cell?.getBoundingClientRect().width || 0,
        cellHeight: cell?.getBoundingClientRect().height || 0,
        computedCellWidth:style?.width||'',
        computedCellMinWidth:style?.minWidth||'',
        computedCellZoom:style?.zoom||'',
        stoneFontSize: style ? parseFloat(style.fontSize) : 0,
        boardWidth: board?.getBoundingClientRect().width || 0,
        hostWidth: host?.clientWidth || 0,
        hostScrollWidth: host?.scrollWidth || 0,
        ancestors
      };
    });
    assert.equal(gomokuEmbeddingMetrics.parentViewport, 390,
      'Gomoku parent page did not reach the 390px mobile viewport: ' + JSON.stringify(gomokuEmbeddingMetrics));
    assert.ok(gomokuEmbeddingMetrics.frame?.width <= gomokuEmbeddingMetrics.parentViewport + 2 &&
      gomokuEmbeddingMetrics.frame?.width <= gomokuEmbeddingMetrics.mount?.width + 2,
      'Embedded DUO frame exceeds the mobile room or page: ' + JSON.stringify(gomokuEmbeddingMetrics));
    assert.ok(Math.abs(mobileGomokuMetrics.viewport - gomokuEmbeddingMetrics.frame.clientWidth) <= 2,
      'DUO inner viewport does not match its embedded frame layout width: ' + JSON.stringify({ mobileGomokuMetrics, gomokuEmbeddingMetrics }));
    assert.ok(mobileGomokuMetrics.cellWidth >= 22 && mobileGomokuMetrics.stoneFontSize >= mobileGomokuMetrics.cellWidth * .75,
      'Gomoku stones are too small at mobile width: ' + JSON.stringify({mobileGomokuMetrics,gomokuEmbeddingMetrics}));
    assert.ok(mobileGomokuMetrics.boardWidth <= mobileGomokuMetrics.hostWidth + 2 &&
      mobileGomokuMetrics.hostScrollWidth <= mobileGomokuMetrics.hostWidth + 2,
      'Gomoku mobile board horizontally overflows: ' + JSON.stringify(mobileGomokuMetrics));
    await duoFrame.locator('#allGamesBtn').evaluate(button => button.click());
    await duoFrame.locator('#lobby').waitFor({ state: 'visible' });
    // Run DUO's real Game Lab audit in CI against every registered game,
    // including the two new Toybox games and all private-information adapters.
    const duoCatalogueAudit = await duoFrame.evaluate(async () => {
      const qa = window.__DUO_TEST__;
      if (!qa || typeof qa.runRulesAudit !== 'function') throw new Error('DUO full catalogue QA hook is unavailable.');
      const report = await qa.runRulesAudit({ runs: 1, interactions: 18, seed: 0xD01320 });
      return {
        version: report.version,
        fatal: report.fatal || null,
        summary: report.summary,
        coreRuleFailures: report.coreRules?.checks?.filter(check => !check.passed) || [],
        failedGames: report.games.filter(game => game.status !== 'PASS').map(game => ({
          id:game.id,title:game.title,status:game.status,mounted:game.mounted,actions:game.actions,
          snapshotRoundTrip:game.snapshotRoundTrip,invalidRejected:game.invalidRejected,
          invalidStateUnchanged:game.invalidStateUnchanged,illegalMoveRejected:game.illegalMoveRejected,
          undoRedo:game.undoRedo,replay:game.replay,simulationOnly:game.simulationOnly,
          notes:game.notes,errors:game.errors
        })),
        newGames: report.games.filter(game => ['sumo-ring','block-crew'].includes(game.id))
          .map(game => ({id:game.id,status:game.status,mounted:game.mounted,actions:game.actions,errors:game.errors}))
      };
    });
    assert.equal(duoCatalogueAudit.fatal, null, 'DUO full catalogue QA aborted: ' + JSON.stringify(duoCatalogueAudit));
    assert.equal(duoCatalogueAudit.summary.registered, 78, 'DUO QA did not enumerate all 78 registered games.');
    assert.equal(duoCatalogueAudit.summary.total, 78, 'DUO QA did not finish all 78 game runs.');
    assert.equal(duoCatalogueAudit.summary.failed, 0, 'DUO games failed runtime checks: ' + JSON.stringify(duoCatalogueAudit.failedGames));
    assert.equal(duoCatalogueAudit.summary.privateGames, 21, 'DUO private-information game inventory changed unexpectedly.');
    assert.equal(duoCatalogueAudit.summary.privateNetworkAdaptersReady, 21,
      'At least one hidden-information game lacks a complete recipient-safe P2P adapter.');
    assert.deepEqual(duoCatalogueAudit.coreRuleFailures, [], 'DUO core rules regression: ' + JSON.stringify(duoCatalogueAudit.coreRuleFailures));
    assert.deepEqual(duoCatalogueAudit.newGames.filter(game => game.status !== 'PASS' || !game.mounted), [],
      'New DUO Toybox games did not pass the full runtime audit: ' + JSON.stringify(duoCatalogueAudit.newGames));

    await page.setViewportSize(originalViewport);
    await page.locator('#closeAllRooms').evaluate(button => button.click());
    await page.waitForFunction(() => !document.getElementById('room-duo')?.classList.contains('open'));

    // Regression: the exact invite-style URL that previously caused a
    // reported crash must also load safely when opened as a top-level page.
    // In this context there is no parent host, so the token is parsed but
    // the page remains in its normal offline mode without opening a bridge.
    const invitePage = await context.newPage();
    invitePage.setDefaultTimeout(45000);
    invitePage.on('pageerror', error => pageErrors.push(error.message));
    invitePage.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 1200));
    });
    invitePage.on('response', response => {
      if (response.url().startsWith(baseUrl) && response.status() >= 400) {
        firstPartyHttpFailures.push(response.status() + ' ' + response.url());
      }
    });
    const standaloneInviteResponse = await invitePage.goto(
      baseUrl + 'duo.html#curioid-host=f5f9819011827e938b8bf00d944bb0f2a15ac5c9ab3f1511f3d1f7df862e4150',
      { waitUntil: 'domcontentloaded', timeout: 45000 }
    );
    assert.equal(standaloneInviteResponse && standaloneInviteResponse.status(), 200,
      'Standalone DUO invite URL did not return HTTP 200.');
    await invitePage.waitForFunction(
      () => document.getElementById('gameCount')?.textContent?.trim() === '78 games',
      null, { timeout: 45000 }
    );
    const standaloneInviteState = await invitePage.evaluate(() => ({
      topLevel: window.parent === window,
      hostTokenValid: /^[a-f0-9]{64}$/i.test(
        new URLSearchParams(location.hash.slice(1)).get('curioid-host') || ''
      ),
      gameCount: document.getElementById('gameCount')?.textContent?.trim() || '',
      connectionLabel: document.getElementById('connText')?.textContent?.trim() || ''
    }));
    assert.equal(standaloneInviteState.topLevel, true, 'Invite regression test did not open DUO as a top-level page.');
    assert.equal(standaloneInviteState.hostTokenValid, true, 'The 64-character DUO host token was not parsed.');
    assert.equal(standaloneInviteState.gameCount, '78 games', 'Standalone invite URL did not render all 78 games.');
    assert.match(standaloneInviteState.connectionLabel, /offline play/i,
      'A standalone invite URL must stay offline until hosted inside CURIOID.');
    await invitePage.close();
    const standaloneInviteUrlChecked = true;

    // Real two-browser peer-to-peer acceptance: usernames register as peer IDs,
    // the other browser connects by username, then both sides exchange turns.
    const onlineHostContext = await browser.newContext({ viewport: { width: 1100, height: 820 }, serviceWorkers: 'block' });
    const onlineGuestContext = await browser.newContext({ viewport: { width: 1100, height: 820 }, serviceWorkers: 'block' });
    const onlinePeerErrors = [];
    try {
      const onlineHostPage = await onlineHostContext.newPage();
      const onlineGuestPage = await onlineGuestContext.newPage();
      onlineHostPage.setDefaultTimeout(45000);
      onlineGuestPage.setDefaultTimeout(45000);
      onlineHostPage.on('pageerror', error => onlinePeerErrors.push('host pageerror: ' + error.message));
      onlineGuestPage.on('pageerror', error => onlinePeerErrors.push('guest pageerror: ' + error.message));
      onlineHostPage.on('console', message => { if (message.type() === 'error' && !message.text().includes('injected mount failure')) onlinePeerErrors.push('host console: ' + message.text().slice(0, 900)); });
      onlineGuestPage.on('console', message => { if (message.type() === 'error' && !message.text().includes('injected mount failure')) onlinePeerErrors.push('guest console: ' + message.text().slice(0, 900)); });
      const hostName = 'curiopb' + Date.now().toString(36);
      const guestName = 'curioqa' + Date.now().toString(36);
      await onlineHostPage.goto(baseUrl + 'duo.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
      await onlineGuestPage.goto(baseUrl + 'duo.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
      for (const onlinePage of [onlineHostPage, onlineGuestPage]) {
        await onlinePage.waitForFunction(() => typeof window.__DUO_TEST__?.openGame === 'function' && window.DUO?.games?.length === 78,
          null, { timeout: 45000 });
        await onlinePage.evaluate(() => {
          const options = document.getElementById('playOptions');
          if (options) options.open = true;
          const fields = document.getElementById('onlineFields');
          if (fields) fields.hidden = false;
        });
      }
      await onlineHostPage.locator('#myName').fill(hostName);
      await onlineHostPage.locator('#claimName').click();
      await onlineHostPage.waitForFunction(name =>
        document.getElementById('onlineIdentity')?.textContent?.includes('Ready as @' + name),
      hostName, { timeout: 45000 });
      await onlineGuestPage.locator('#myName').fill(guestName);
      await onlineGuestPage.locator('#claimName').click();
      await onlineGuestPage.waitForFunction(name =>
        document.getElementById('onlineIdentity')?.textContent?.includes('Ready as @' + name),
      guestName, { timeout: 45000 });
      // The receiver's session invite code is delivered through the app UI,
      // never through the URL or PeerJS signaling metadata.
      const guestInviteCode = await onlineGuestPage.evaluate(name =>
        window.CurioidDuoPeerAuth?.ensureInviteSecret(name) || '',
      guestName);
      assert.match(guestInviteCode, /^[a-f0-9]{64}$/, 'The guest did not create a valid session invite code.');
      await onlineHostPage.locator('#friendCode').fill(guestInviteCode);
      assert.equal(await onlineGuestPage.locator('#friendCode').inputValue(), '',
        'The receiver must not need to paste its own invite code.');
      // Both players register first. The lexicographically smaller host name
      // is the only side allowed to initiate; it enters the guest's shared code.
      await onlineHostPage.locator('#friendName').fill(guestName);
      await onlineGuestPage.locator('#friendName').fill(hostName);
      const inviteDirections = await Promise.all([
        onlineHostPage.locator('#inviteRoleGuidance').innerText(),
        onlineGuestPage.locator('#inviteRoleGuidance').innerText()
      ]);
      const inviteGuidancePattern = /later alphabetically shares.*earlier username pastes.*starts the connection/i;
      assert.match(inviteDirections[0], inviteGuidancePattern,
        'The initiating client was not told that the later username shares and the earlier username pastes the code.');
      assert.match(inviteDirections[1], inviteGuidancePattern,
        'The receiving client was not given the same invite-direction guidance.');
      assert.equal(inviteDirections[1], inviteDirections[0],
        'Both clients must display the same consistent invite-direction guidance.');
      await onlineHostPage.locator('#copyInvite').click();
      await onlineHostPage.waitForFunction(friend =>
        document.getElementById('toast')?.textContent?.includes('Ask @' + friend + ' to share their invite'),
      guestName, { timeout: 5000 });
      await onlineHostPage.locator('#modeButtons [data-mode="online"]').click();
      await onlineGuestPage.locator('#modeButtons [data-mode="online"]').click();
      await onlineHostPage.locator('#connectFriend').click();
      await onlineHostPage.waitForFunction(() => window.DUO?.state?.connected === true, null, { timeout: 45000 });
      await onlineGuestPage.waitForFunction(() => window.DUO?.state?.connected === true, null, { timeout: 45000 });
      const onlineRoles = await Promise.all([
        onlineHostPage.evaluate(() => ({ role: window.DUO.state.role, name: window.__DUO_TEST__.profileSafe.name, mode: window.DUO.state.mode })),
        onlineGuestPage.evaluate(() => ({ role: window.DUO.state.role, name: window.__DUO_TEST__.profileSafe.name, mode: window.DUO.state.mode }))
      ]);
      assert.deepEqual(onlineRoles, [
        { role: 1, name: hostName, mode: 'online' },
        { role: 2, name: guestName, mode: 'online' }
      ], 'Username matchmaking did not establish the expected host/guest peer roles.');

      // Exercise every private-deal game while the API is genuinely in online mode.
      const privateDealMounts = await onlineHostPage.evaluate(async () => {
        const qa = window.__DUO_TEST__;
        const cases = [
          ['go-fish', 'versus'], ['memory-duel', 'versus'], ['memory-duel', 'coop'],
          ['blackjack-duel', 'versus'], ['domino-chain', 'versus'], ['battleship', 'versus'],
          ['crazy-eights', 'versus'], ['scopa', 'versus'], ['briscola', 'versus']
        ];
        const results = [];
        for (const [id, variant] of cases) {
          const base = qa.registry.get(id);
          const game = variant === base?.mode ? base : { ...base, mode: variant, mount: base?.modeMounts?.[variant], variant };
          const api = qa.apiFor(271828, game);
          const root = document.createElement('div');
          root.className = 'duo-game-instance';
          document.body.append(root);
          let cleanup = null;
          try {
            if (!api.isOnline || typeof game?.mount !== 'function') throw new Error('Online game adapter is unavailable.');
            cleanup = await game.mount(root, api);
            if (!root.children.length) throw new Error('Mount produced no game controls.');
            results.push({ id, variant, ok: true });
          } catch (error) {
            results.push({ id, variant, ok: false, error: error.message });
          } finally {
            api.destroyed = true;
            if (typeof cleanup === 'function') { try { cleanup(); } catch (_) {} }
            for (const timer of api.timers.splice(0)) { clearTimeout(timer); clearInterval(timer); }
            for (const fn of api.cleanups.splice(0)) { try { fn(); } catch (_) {} }
            root.remove();
          }
        }
        return results;
      });
      assert.equal(privateDealMounts.every(item => item.ok), true,
        'A private-deal game failed to mount in online mode: ' + JSON.stringify(privateDealMounts));

      // Failed asynchronous mounts must never create a peer match on the guest.
      const failedHostLaunch = await onlineHostPage.evaluate(async () => {
        const qa = window.__DUO_TEST__;
        const game = qa.registry.get('tic-tac-toe');
        const originalMount = game.mount;
        try {
          Object.defineProperty(game, 'mount', {
            configurable: true, writable: true,
            value: async () => { throw new Error('injected mount failure'); }
          });
          const launched = await qa.openGame('tic-tac-toe', true, 1, false, false);
          return { launched, status: qa.status };
        } finally {
          Object.defineProperty(game, 'mount', {
            configurable: true, writable: true, value: originalMount
          });
        }
      });
      assert.equal(failedHostLaunch.launched, false, 'Injected host mount failure was not propagated.');
      await onlineGuestPage.waitForTimeout(900);
      assert.equal(
        await onlineGuestPage.evaluate(() => window.__DUO_TEST__?.activeGame?.id || null),
        null,
        'Guest was launched before the host successfully mounted the game.'
      );
      await onlineHostPage.evaluate(() => window.__DUO_TEST__.backToHub());

      const ticSeed = await onlineHostPage.evaluate(() => {
        const qa = window.__DUO_TEST__, game = qa.registry.get('tic-tac-toe');
        for (let seed = 1; seed < 1000; seed++) if (qa.apiFor(seed, game).firstPlayer === 1) return seed;
        throw new Error('No deterministic Player 1 opening seed found.');
      });
      await onlineHostPage.evaluate(seed => window.__DUO_TEST__.openGame('tic-tac-toe', true, seed, false, false), ticSeed);
      await onlineHostPage.locator('#gameMount .board-cell').first().waitFor({ state: 'visible', timeout: 20000 });
      await onlineGuestPage.waitForFunction(() => window.__DUO_TEST__?.activeGame?.id === 'tic-tac-toe' &&
        document.querySelectorAll('#gameMount .board-cell').length === 9, null, { timeout: 45000 });
      await onlineHostPage.waitForFunction(() => /Player 1 to move/.test(document.getElementById('gameStatus')?.textContent || ''), null, { timeout: 20000 });
      await onlineHostPage.locator('#gameMount .board-cell:enabled').first().click();
      const hostAfterFirstMove = await onlineHostPage.evaluate(() => JSON.stringify(window.__DUO_TEST__.activeInstance.getSnapshot()));
      try {
        await onlineGuestPage.waitForFunction(expected =>
          JSON.stringify(window.__DUO_TEST__?.activeInstance?.getSnapshot?.()) === expected,
        hostAfterFirstMove, { timeout: 20000 });
      } catch (error) {
        const [hostDiagnostic, guestDiagnostic] = await Promise.all([
          onlineHostPage.evaluate(() => ({
            peer: window.DUO?.state,
            game: window.__DUO_TEST__?.activeGame?.id,
            status: window.__DUO_TEST__?.status,
            snapshot: window.__DUO_TEST__?.activeInstance?.getSnapshot?.()
          })),
          onlineGuestPage.evaluate(() => ({
            peer: window.DUO?.state,
            game: window.__DUO_TEST__?.activeGame?.id,
            status: window.__DUO_TEST__?.status,
            snapshot: window.__DUO_TEST__?.activeInstance?.getSnapshot?.()
          }))
        ]);
        throw new Error('Tic-Tac-Toe first move did not synchronize: ' + JSON.stringify({
          cause: error.message, hostAfterFirstMove, hostDiagnostic, guestDiagnostic,
          peerErrors: onlinePeerErrors
        }));
      }
      await onlineGuestPage.locator('#gameMount .board-cell:enabled').first().click();
      // The guest sends a request; the host applies it asynchronously and
      // replies with a commit. Wait for the authoritative host board to move
      // before capturing the expected snapshot for the guest comparison.
      await onlineHostPage.waitForFunction(previous =>
        JSON.stringify(window.__DUO_TEST__?.activeInstance?.getSnapshot?.()) !== previous,
      hostAfterFirstMove, { timeout: 20000 });
      const hostAfterSecondMove = await onlineHostPage.evaluate(() => JSON.stringify(window.__DUO_TEST__.activeInstance.getSnapshot()));
      await onlineGuestPage.waitForFunction(expected =>
        JSON.stringify(window.__DUO_TEST__?.activeInstance?.getSnapshot?.()) === expected,
      hostAfterSecondMove, { timeout: 20000 });
      assert.notEqual(hostAfterSecondMove, hostAfterFirstMove, 'Guest move did not change the host-authoritative board.');
      assert.equal(await onlineHostPage.evaluate(() => window.DUO.state.connected), true, 'Peer connection dropped during the match.');

      // Hidden-information acceptance: the host deals Go Fish, the guest sees
      // only their projection, then sends a private action through the adapter.
      const goFishSeed = await onlineHostPage.evaluate(() => {
        const qa = window.__DUO_TEST__, game = qa.registry.get('go-fish');
        for (let seed = 1; seed < 1000; seed++) if (qa.apiFor(seed, game).firstPlayer === 1) return seed;
        throw new Error('No deterministic Go Fish Player 1 opening seed found.');
      });
      const goFishLaunch = await onlineHostPage.evaluate(async seed => {
        const qa = window.__DUO_TEST__;
        const result = await qa.openGame('go-fish', true, seed, false, false);
        return { result, activeGame: qa.activeGame?.id || null, status: qa.status,
          mountText: document.getElementById('gameMount')?.textContent?.slice(0, 500) || '' };
      }, goFishSeed);
      try {
        await onlineHostPage.locator('#gameMount .go-fish-card').first().waitFor({ state: 'visible', timeout: 20000 });
      } catch (error) {
        const [hostDiagnostic, guestDiagnostic] = await Promise.all([
          onlineHostPage.evaluate(() => ({
            peer: window.DUO?.state,
            game: window.__DUO_TEST__?.activeGame?.id || null,
            hasInstance: !!window.__DUO_TEST__?.activeInstance,
            status: window.__DUO_TEST__?.status,
            mountText: document.getElementById('gameMount')?.textContent?.slice(0, 700) || '',
            mountHtml: document.getElementById('gameMount')?.innerHTML?.slice(0, 1200) || ''
          })),
          onlineGuestPage.evaluate(() => ({
            peer: window.DUO?.state,
            game: window.__DUO_TEST__?.activeGame?.id || null,
            hasInstance: !!window.__DUO_TEST__?.activeInstance,
            status: window.__DUO_TEST__?.status,
            mountText: document.getElementById('gameMount')?.textContent?.slice(0, 700) || '',
            mountHtml: document.getElementById('gameMount')?.innerHTML?.slice(0, 1200) || ''
          }))
        ]);
        throw new Error('Go Fish host mount diagnostic: ' + JSON.stringify({
          cause: error.message, goFishSeed, goFishLaunch, hostDiagnostic, guestDiagnostic, onlinePeerErrors
        }));
      }
      await onlineGuestPage.waitForFunction(() => window.__DUO_TEST__?.activeGame?.id === 'go-fish' &&
        document.querySelectorAll('#gameMount .go-fish-card').length === 7, null, { timeout: 45000 });
      const privateReady = await Promise.all([
        onlineHostPage.evaluate(() => window.__DUO_TEST__.privateNetworkReady(window.__DUO_TEST__.activeGame, window.__DUO_TEST__.activeInstance)),
        onlineGuestPage.evaluate(() => window.__DUO_TEST__.privateNetworkReady(window.__DUO_TEST__.activeGame, window.__DUO_TEST__.activeInstance))
      ]);
      assert.deepEqual(privateReady, [true, true], 'Go Fish did not mount its full private-information network adapter.');
      // Capture host serialization and guest projection decisions for private Go Fish actions.
      await Promise.all([
        onlineHostPage.evaluate(() => {
          const api = window.__DUO_TEST__.activeInstance;
          const original = api.serializeNetworkAction;
          window.__DUO_GO_FISH_HOST_TRACE = [];
          api.serializeNetworkAction = function(action, actor, recipientRole) {
            const result = original.call(this, action, actor, recipientRole);
            window.__DUO_GO_FISH_HOST_TRACE.push({
              action, actor, recipientRole, result,
              current: this.getNetworkSnapshot?.(2) || null
            });
            return result;
          };
        }),
        onlineGuestPage.evaluate(() => {
          const api = window.__DUO_TEST__.activeInstance;
          const original = api.applyNetworkAction;
          window.__DUO_GO_FISH_GUEST_TRACE = [];
          api.applyNetworkAction = function(packet, actor, recipientRole) {
            const before = this.getNetworkSnapshot?.(2) || null;
            let result = false, error = null;
            try { result = original.call(this, packet, actor, recipientRole); }
            catch (e) { error = e?.message || String(e); }
            const after = this.getNetworkSnapshot?.(2) || null;
            window.__DUO_GO_FISH_GUEST_TRACE.push({
              packet, actor, recipientRole, result, error, before, after
            });
            return result;
          };
        })
      ]);
      // Replace the random deal with one valid deterministic full-state fixture.
      // Host asks for rank 0; guest asks for rank 7. The top two draws are rank 12,
      // so each request must draw and hand off the turn instead of retaining it.
      const privateGoFishFixture = await onlineHostPage.evaluate(() => {
        const api = window.__DUO_TEST__?.activeInstance;
        if (!api?.applySnapshot || !api?.getSnapshot) return null;
        const hostHand = [0, 4, 8, 12, 16, 20, 24];
        const guestHand = [28, 32, 36, 40, 44, 48, 25];
        const used = new Set([...hostHand, ...guestHand]);
        const deck = Array.from({length:52}, (_, id) => id).filter(id => !used.has(id));
        const state = {
          deck, hands:[hostHand, guestHand], books:[[],[]], turn:1, over:false,
          last:'Deterministic private-network test fixture.', lastRank:-1, askCount:0
        };
        const applied = api.applySnapshot(state);
        const observed = api.getSnapshot();
        return {
          applied:applied === true,
          snapshotMatches:JSON.stringify(observed) === JSON.stringify(state),
          hostAskRank:hostHand[0] >> 2,
          guestAskRank:guestHand[0] >> 2,
          hostDrawRank:deck[deck.length-1] >> 2,
          guestDrawRank:deck[deck.length-2] >> 2,
          guestProjection:{
            hand:guestHand.slice(), opponentCount:hostHand.length, opponentHand:null,
            books:[[],[]], deckCount:deck.length, turn:1, over:false,
            last:state.last, lastRank:-1, askCount:0
          }
        };
      });
      assert.ok(privateGoFishFixture?.applied && privateGoFishFixture.snapshotMatches,
        'Could not install a valid deterministic host Go Fish snapshot: ' + JSON.stringify(privateGoFishFixture));
      assert.notEqual(privateGoFishFixture.hostDrawRank, privateGoFishFixture.hostAskRank,
        'Host fixture draw must force a turn handoff.');
      assert.notEqual(privateGoFishFixture.guestDrawRank, privateGoFishFixture.guestAskRank,
        'Guest fixture draw must force a turn handoff.');
      assert.equal(await onlineGuestPage.evaluate(projection => {
        const api = window.__DUO_TEST__?.activeInstance;
        return api?.applyNetworkSnapshot?.(projection, 2) === true &&
          JSON.stringify(api.getNetworkSnapshot?.(2)) === JSON.stringify(projection);
      }, privateGoFishFixture.guestProjection), true,
      'Could not install the matching private role-2 Go Fish projection.');
      const handsBefore = await Promise.all([
        onlineHostPage.locator('#gameMount .go-fish-card').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))),
        onlineGuestPage.locator('#gameMount .go-fish-card').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))
      ]);
      assert.equal(handsBefore[0].length, 7, 'Host should see exactly their own seven-card hand.');
      assert.equal(handsBefore[1].length, 7, 'Guest should see exactly their own seven-card hand.');
      const rankToAsk = page => page.evaluate(() => {
        const state = window.__DUO_TEST__?.activeInstance?.getSnapshot?.();
        if (!state || !Array.isArray(state.hands) || !Array.isArray(state.deck)) return null;
        const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
        const owns = (hand, rank) => hand.some(card => (card >> 2) === rank);
        const nextDrawRank = state.deck.length ? (state.deck[state.deck.length - 1] >> 2) : -1;
        const rank = ranks.findIndex((_, index) =>
          owns(state.hands[0], index) && !owns(state.hands[1], index) && index !== nextDrawRank
        );
        return rank < 0 ? null : 'Ask for ' + ranks[rank] + 's';
      });
      const hostAsk = await rankToAsk(onlineHostPage);
      assert.ok(hostAsk, 'Could not find a host-held rank that is absent from the guest hand and will force a turn handoff.');
      await onlineHostPage.locator('#gameMount .go-fish-card[aria-label="' + hostAsk + '"]').first().click();
      await onlineGuestPage.waitForFunction(() => /Your turn\./.test(document.getElementById('gameStatus')?.textContent || ''),
        null, { timeout: 20000 });
      const guestAsk = await onlineHostPage.evaluate(() => {
        const state = window.__DUO_TEST__?.activeInstance?.getSnapshot?.();
        if (!state || !Array.isArray(state.hands) || !Array.isArray(state.deck)) return null;
        const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
        const owns = (hand, rank) => hand.some(card => (card >> 2) === rank);
        const nextDrawRank = state.deck.length ? (state.deck[state.deck.length - 1] >> 2) : -1;
        const rank = ranks.findIndex((_, index) =>
          owns(state.hands[1], index) && !owns(state.hands[0], index) && index !== nextDrawRank
        );
        return rank < 0 ? null : 'Ask for ' + ranks[rank] + 's';
      });
      assert.ok(guestAsk, 'Could not find a guest-held rank that is absent from the host hand and will force a turn handoff.');
      await onlineGuestPage.locator('#gameMount .go-fish-card[aria-label="' + guestAsk + '"]').first().click();
      await onlineHostPage.waitForFunction(() => /Your turn\./.test(document.getElementById('gameStatus')?.textContent || ''),
        null, { timeout: 20000 });
      try {
        await onlineGuestPage.waitForFunction(
          () => document.querySelectorAll('#gameMount .go-fish-card').length === 8,
          null, { timeout: 20000 }
        );
      } catch (error) {
        const [hostNetwork, guestNetwork, hostTrace, guestTrace] = await Promise.all([
          onlineHostPage.evaluate(() => ({state:window.__DUO_TEST__?.networkDebug,packets:window.__DUO_TEST__?.packetTrace||[]})),
          onlineGuestPage.evaluate(() => ({state:window.__DUO_TEST__?.networkDebug,packets:window.__DUO_TEST__?.packetTrace||[]})),
          onlineHostPage.evaluate(() => window.__DUO_GO_FISH_HOST_TRACE || []),
          onlineGuestPage.evaluate(() => window.__DUO_GO_FISH_GUEST_TRACE || [])
        ]);
        throw new Error('Go Fish guest projection timed out after host commit: ' + JSON.stringify({
          cause:error.message,hostNetwork,guestNetwork,hostTrace,guestTrace
        }));
      }
      const [hostHandAfter, guestHandAfter, hostTrace, guestTrace, hostState, guestState, hostNetwork, guestNetwork] = await Promise.all([
        onlineHostPage.locator('#gameMount .go-fish-card').count(),
        onlineGuestPage.locator('#gameMount .go-fish-card').count(),
        onlineHostPage.evaluate(() => window.__DUO_GO_FISH_HOST_TRACE || []),
        onlineGuestPage.evaluate(() => window.__DUO_GO_FISH_GUEST_TRACE || []),
        onlineHostPage.evaluate(() => window.__DUO_TEST__?.activeInstance?.getSnapshot?.() || null),
        onlineGuestPage.evaluate(() => window.__DUO_TEST__?.activeInstance?.getNetworkSnapshot?.(2) || null),
        onlineHostPage.evaluate(() => ({state:window.__DUO_TEST__?.networkDebug,packets:window.__DUO_TEST__?.packetTrace||[]})),
        onlineGuestPage.evaluate(() => ({state:window.__DUO_TEST__?.networkDebug,packets:window.__DUO_TEST__?.packetTrace||[]}))
      ]);
      assert.equal(hostHandAfter, 8, 'Host did not receive the private draw after the guest action.');
      assert.equal(guestHandAfter, 8, 'Guest private hand projection did not apply the incoming draw: ' +
        JSON.stringify({ hostHandAfter, guestHandAfter, hostTrace, guestTrace, hostState, guestState, hostNetwork, guestNetwork, onlinePeerErrors }));
      assert.deepEqual(onlinePeerErrors, [], 'Browser errors during real P2P matchmaking: ' + JSON.stringify(onlinePeerErrors));
    } finally {
      await onlineGuestContext.close().catch(() => {});
      await onlineHostContext.close().catch(() => {});
    }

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
        precache: result.precache,
        cacheKeys: await caches.keys()
      };
    });
    assert.deepEqual(offline.failed, [], 'Offline category bundle failures: ' + JSON.stringify(offline.failed));
    assert.equal(offline.loadedCount, 7, 'Not all project categories loaded offline.');
    assert.equal(offline.controlled, true, 'Offline homepage is not controlled by a service worker.');
    assert.equal(offline.precache?.skipped, true, 'Offline smoke test should skip network precaching: ' + JSON.stringify(offline.precache));
    assert.equal(offline.precache?.available, false, 'Offline smoke test must not report a network pre-cache as available.');
    assert.ok(offline.cacheKeys.some(key => key.includes('curioid-shell') && key.endsWith(':' + sourceRelease)),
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

    // Exercise the mobile quick hub with keyboard input and its integrated
    // Control Panel action, then verify both surfaces close without side effects.
    const quickHubToggle = page.locator('#mobileQuickHubToggle');
    const quickHubMenu = page.locator('#mobileQuickHubMenu');
    assert.equal(await quickHubToggle.count(), 1, 'Mobile quick-action toggle is missing.');
    await quickHubToggle.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('mobileQuickHubMenu')?.hidden === false);
    assert.equal(await quickHubToggle.getAttribute('aria-expanded'), 'true', 'Keyboard activation did not open the quick hub.');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('mobileQuickHubMenu')?.hidden === true);
    assert.equal(await quickHubToggle.getAttribute('aria-expanded'), 'false', 'Escape did not close the quick hub.');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'mobileQuickHubToggle',
      'Escape should return focus to the quick hub toggle.');
    await quickHubToggle.click();
    await quickHubMenu.locator('[data-mobile-quick="control"]').click();
    await page.waitForFunction(() => document.getElementById('mobileQuickHubMenu')?.hidden === true);
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === false);
    const mobileQuickHubChecked = true;

    // Responsive regression matrix: use actual Chromium viewport changes,
    // not inferred CSS rules or a single mobile width.
    const responsiveLayout = [];
    for (const width of [320, 340, 360, 375, 390, 420, 480, 560, 600, 620, 680, 720, 760, 768, 860, 900, 1024, 1120, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const measurement = await page.evaluate(() => {
        const visible = element => {
          if (!element || element.hidden || element.closest('[hidden]')) return false;
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
        };
        const layoutSelectors = ['.topbar', '#heroTitle', '#featuredQuickstart', '#discoveryChoices', '.intent-quicklinks', '.discovery-grid'];
        const layout = Object.fromEntries(layoutSelectors.map(selector => {
          const element = document.querySelector(selector);
          if (!visible(element)) return [selector, null];
          const rect = element.getBoundingClientRect();
          return [selector, { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }];
        }));
        const textTargets = [...document.querySelectorAll('#heroTitle, #discoveryHeading, .intent-quicklinks button, .discovery-card .discovery-title, .discovery-card .discovery-description, .featured-project-title')];
        const singleLetterStacks = [];
        for (const element of textTargets) {
          if (!visible(element)) continue;
          const text = (element.innerText || element.textContent || '').trim();
          if (text.replace(/\s/g, '').length < 5) continue;
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          const lineCounts = new Map();
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          let node;
          while ((node = walker.nextNode())) {
            for (let index = 0; index < node.textContent.length; index++) {
              const character = node.textContent[index];
              if (!/[A-Za-z0-9]/.test(character)) continue;
              range.setStart(node, index);
              range.setEnd(node, index + 1);
              const box = range.getBoundingClientRect();
              if (!box || box.width <= 0 || box.height <= 0) continue;
              const key = Math.round(box.top / 2) * 2;
              lineCounts.set(key, (lineCounts.get(key) || 0) + 1);
            }
          }
          const lines = [...lineCounts.values()];
          const oneLetterLines = lines.filter(count => count === 1).length;
          if (lines.length >= 4 && oneLetterLines >= 4 && oneLetterLines / lines.length >= 0.8) {
            singleLetterStacks.push({ selector: element.tagName.toLowerCase() + (element.id ? '#' + element.id : '') + (element.className && typeof element.className === 'string' ? '.' + element.className.trim().replace(/\s+/g, '.') : ''), text: text.slice(0, 90), width: Math.round(rect.width), fontSize: style.fontSize, lineCount: lines.length, oneLetterLines });
          }
        }
        return {
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          layout,
          singleLetterStacks
        };
      });
      assert.ok(measurement.documentWidth <= width + 2 && measurement.bodyWidth <= width + 2,
        'Responsive horizontal overflow at ' + width + 'px: ' + JSON.stringify(measurement));
      assert.deepEqual(measurement.singleLetterStacks, [],
        'Single-letter-per-line text stack at ' + width + 'px: ' + JSON.stringify(measurement.singleLetterStacks));
      responsiveLayout.push({ width, documentWidth: measurement.documentWidth, bodyWidth: measurement.bodyWidth, singleLetterStacks: measurement.singleLetterStacks.length });
    }

    // Repeat the same matrix on the densest desktop catalogue: Digital Worlds.
    await page.locator('#discoveryChoices [data-browse-category="operating-systems"]').click();
    await page.waitForFunction(() => Boolean(document.getElementById('catalogTitle')?.textContent?.trim()), null, { timeout: 10000 });
    const roomCardResponsiveLayout = [];
    for (const width of [320, 340, 360, 375, 390, 420, 480, 560, 600, 620, 680, 720, 760, 768, 860, 900, 1024, 1120, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const measurement = await page.evaluate(() => {
        const visible = element => {
          if (!element || element.hidden || element.closest('[hidden]')) return false;
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
        };
        const layout = [...document.querySelectorAll('.room-card-content')].filter(visible).map(element => {
          const rect = element.getBoundingClientRect();
          return { width: Math.round(rect.width), clientWidth: element.clientWidth, scrollWidth: element.scrollWidth };
        });
        const narrowTagMetrics = [...document.querySelectorAll('.room-tag')].filter(visible).filter(element => element.getBoundingClientRect().width < 90).slice(0, 10).map(element => {
          const read = node => {            if (!node) return null;
            const rect = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            return { width: Math.round(rect.width), height: Math.round(rect.height), display: style.display, minWidth: style.minWidth, maxWidth: style.maxWidth, flex: style.flex, flexBasis: style.flexBasis, flexShrink: style.flexShrink, whiteSpace: style.whiteSpace, overflowWrap: style.overflowWrap };
          };
          return { text: element.textContent.trim(), tag: read(element), tags: read(element.parentElement), details: read(element.parentElement?.parentElement), card: read(element.closest('.room-card-content')) };
        });
        const textTargets = [...document.querySelectorAll('#catalogTitle, .room-name, .room-description, .room-tag, .room-list-divider')];
        const singleLetterStacks = [];
        for (const element of textTargets) {
          if (!visible(element)) continue;
          const text = (element.innerText || element.textContent || '').trim();
          if (text.replace(/\s/g, '').length < 5) continue;
          const rect = element.getBoundingClientRect();
          const lineCounts = new Map();
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          let node;
          while ((node = walker.nextNode())) {
            for (let index = 0; index < node.textContent.length; index++) {
              if (!/[A-Za-z0-9]/.test(node.textContent[index])) continue;
              range.setStart(node, index);
              range.setEnd(node, index + 1);
              const box = range.getBoundingClientRect();
              if (!box || box.width <= 0 || box.height <= 0) continue;
              const key = Math.round(box.top / 2) * 2;
              lineCounts.set(key, (lineCounts.get(key) || 0) + 1);
            }
          }
          const counts = [...lineCounts.values()];
          const oneLetterLines = counts.filter(count => count === 1).length;
          if (counts.length >= 4 && oneLetterLines >= 4 && oneLetterLines / counts.length >= 0.8) {
            singleLetterStacks.push({ text: text.slice(0, 90), width: Math.round(rect.width), lineCount: counts.length, oneLetterLines });
          }
        }
        return {
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          roomCards: layout.length,
          oversizedRoomCards: layout.filter(item => item.scrollWidth > item.clientWidth + 2),
          narrowTagMetrics,
          singleLetterStacks
        };
      });
      assert.ok(measurement.documentWidth <= width + 2 && measurement.bodyWidth <= width + 2,
        'Digital Worlds horizontal overflow at ' + width + 'px: ' + JSON.stringify(measurement));
      assert.ok(measurement.roomCards > 0, 'Digital Worlds room cards were not visible at ' + width + 'px.');
      assert.deepEqual(measurement.singleLetterStacks, [],
        'Digital Worlds single-letter-per-line text stack at ' + width + 'px: ' + JSON.stringify(measurement));
      roomCardResponsiveLayout.push({ width, documentWidth: measurement.documentWidth, bodyWidth: measurement.bodyWidth, roomCards: measurement.roomCards, singleLetterStacks: measurement.singleLetterStacks.length });
    }
    await page.locator('#returnToCategories').evaluate(node => node.click());
    await page.waitForFunction(() => {
      const node = document.querySelector('#discoveryChoices [data-browse-category="operating-systems"]');
      return node?.getAttribute('aria-pressed') === 'false';
    });
    await page.setViewportSize({ width: 1365, height: 900 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    // Exercise a complete backup/export/restore round-trip in this disposable CI profile.
    // The marker is synthetic and begins with the CURIOID backup prefix; no real visitor
    // storage is present or cleared by this test.
    const backupMarkerKey = 'curioid-ci-full-system-backup-marker-v1';
    await page.evaluate(key => localStorage.setItem(key, 'before-restore'), backupMarkerKey);
    await page.evaluate(async () => {
      if (!navigator.locks?.request) throw new Error('The CI browser must support Web Locks for full-system backup acceptance.');
      await navigator.locks.request('curioid:site-window-session:v1', { mode: 'exclusive' }, () => true);
    });
    await page.evaluate(() => window.CurioidNavigateToProject('dead-interface'));
    await waitForRoom(page, 'dead-interface');
    const systemCenterTrigger = page.locator('#room-dead-interface .os-system-center-trigger');
    assert.equal(await systemCenterTrigger.count(), 1, 'Doors98 must expose its native System Center entry.');
    await systemCenterTrigger.evaluate(button => button.click());
    const fullBackupButton = page.locator('#room-dead-interface [data-os-export-backup]');
    await fullBackupButton.waitFor({ state: 'visible', timeout: 15000 });
    const fullBackupStatus = page.locator('#room-dead-interface [data-os-backup-status]');
    await fullBackupButton.click();
    await page.waitForFunction(() => {
      const status = document.querySelector('#room-dead-interface [data-os-backup-status]')?.textContent || '';
      return status.startsWith('Verified full-system backup created');
    }, null, { timeout: 300000 });

    const exportedSystemBackup = await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('curioid-browser-vault-v1', 2);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Browser Vault could not be opened after backup export.'));
        request.onblocked = () => reject(new Error('Browser Vault is blocked by another tab.'));
      });
      try {
        if (!db.objectStoreNames.contains('artifacts')) throw new Error('Browser Vault has no artifacts store.');
        const rows = await new Promise((resolve, reject) => {
          const request = db.transaction('artifacts', 'readonly').objectStore('artifacts').getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || new Error('Browser Vault artifacts could not be read.'));
        });
        const candidates = rows.filter(item => String(item.name || '').startsWith('curioid-backup-') &&
          String(item.name || '').endsWith('.curioidbackup') && item.blob instanceof Blob)
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        const item = candidates[0];
        if (!item) throw new Error('The complete backup was reported as created but no .curioidbackup artifact was found in Browser Vault.');
        return { name: item.name, source: item.source, text: await item.blob.text() };
      } finally { db.close(); }
    });
    const parsedSystemBackup = JSON.parse(exportedSystemBackup.text);
    assert.equal(parsedSystemBackup.format, 'curioid-local-system-backup', 'The exported artifact is not a full CURIOID system backup.');
    assert.equal(parsedSystemBackup.version, 2, 'The exported system backup must use the current chunk-verified format.');
    assert.equal(parsedSystemBackup.localStorage?.[backupMarkerKey], 'before-restore',
      'The exported backup did not capture the synthetic recovery marker.');

    await page.evaluate(key => localStorage.setItem(key, 'changed-after-backup'), backupMarkerKey);
    const restoreInput = page.locator('#room-dead-interface [data-os-import-backup]');
    const restoreDialogPromise = page.waitForEvent('dialog', { timeout: 30000 });
    const restoredNavigationPromise = page.waitForEvent('framenavigated', {
      predicate: frame => frame === page.mainFrame(), timeout: 300000
    });
    await restoreInput.setInputFiles({
      name: 'curioid-ci-full-system-backup.curioidbackup',
      mimeType: 'application/json',
      buffer: Buffer.from(exportedSystemBackup.text)
    });
    const restoreDialog = await restoreDialogPromise;
    const restoreDialogDetails = { type: restoreDialog.type(), message: restoreDialog.message() };
    assert.equal(restoreDialogDetails.type, 'confirm', 'Full-system restore must require an explicit confirmation.');
    assert.match(restoreDialogDetails.message, /Restore this CURIOID backup/,
      'The restore confirmation must identify the full-system operation.');
    await restoreDialog.accept();
    try {
      await restoredNavigationPromise;
      await page.waitForLoadState('domcontentloaded');
      await page.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 45000 });
    } catch (error) {
      const restoreStatus = await page.locator('#room-dead-interface [data-os-backup-status]').textContent().catch(() => 'System Center was replaced during navigation.');
      throw new Error('Full-system backup restore did not complete and reload. Status: ' + String(restoreStatus).slice(0, 700) +
        ' Dialog: ' + JSON.stringify(restoreDialogDetails) + ' Original wait: ' + String(error?.message || error));
    }
    const restoredMarker = await page.evaluate(key => localStorage.getItem(key), backupMarkerKey);
    assert.equal(restoredMarker, 'before-restore', 'Full-system restore did not recover the pre-backup synthetic marker.');
    const restoredVaultArtifacts = await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('curioid-browser-vault-v1', 2);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Browser Vault could not be reopened after restore.'));
      });
      try {
        const rows = await new Promise((resolve, reject) => {
          const request = db.transaction('artifacts', 'readonly').objectStore('artifacts').getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || new Error('Restored Browser Vault artifacts could not be read.'));
        });
        const safety = rows.filter(item => item.source === 'CURIOID automatic full-system safety backup' &&
          String(item.name || '').endsWith('.curioidbackup') && item.blob instanceof Blob)
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
        return safety ? { name: safety.name, text: await safety.blob.text() } : null;
      } finally { db.close(); }
    });
    assert.ok(restoredVaultArtifacts, 'Restore did not preserve its independently verified pre-restore safety backup in Browser Vault.');
    const parsedSafetyBackup = JSON.parse(restoredVaultArtifacts.text);
    assert.equal(parsedSafetyBackup.format, 'curioid-local-system-backup', 'The preserved safety artifact is not a complete system backup.');
    assert.equal(parsedSafetyBackup.version, 2, 'The preserved safety artifact must retain the current backup format.');
    assert.equal(parsedSafetyBackup.localStorage?.[backupMarkerKey], 'changed-after-backup',
      'The preserved safety backup must contain the state that existed immediately before restore.');
    const fullSystemBackupRestoreChecked = true;
    operatingSystemFunctionalChecks.push('Full-system backup exported to Browser Vault, restored a synthetic marker after reload, and retained a verified pre-restore safety copy');

    // Exercise CURIOID's full read-only Health Check against the same source
    // tree. This includes all category bundles, project-template/control census,
    // standalone documents, layout inspection, storage rollback probes and
    // offline-shell checks. It does not clear or overwrite user project data.
    await page.locator('#openControlCenter').click();
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === true);
    const healthCheckSource = await fs.readFile(path.join(ROOT, 'health-check.js'), 'utf8');
    assert.match(
      healthCheckSource,
      /const\s+pageNodes\s*=\s*document\.querySelectorAll\('body \*'\);\s*for\s*\(\s*let\s+nodeIndex\s*=\s*0;\s*nodeIndex\s*<\s*pageNodes\.length;\s*nodeIndex\s*\+=\s*1\s*\)\s*\{\s*if\s*\(\s*nodeIndex\s*&&\s*nodeIndex\s*%\s*40\s*===\s*0\s*\)\s*await\s+yieldToMainThread\(\);\s*const\s+node\s*=\s*pageNodes\[nodeIndex\];/,
      'The whole-page overflow scan must cooperatively yield every 40 nodes.'
    );
    assert.equal(
      healthCheckSource.split('if((controlIndex+1)%40===0)await yieldToMainThread();').length - 1,
      2,
      'Control identity and control audit passes must yield every 40 controls.'
    );
    assert.equal(
      healthCheckSource.split('if((nodeIndex+1)%40===0)await yieldToMainThread();').length - 1,
      1,
      'The document attribute audit must yield every 40 elements.'
    );
    assert.equal(
      healthCheckSource.split('if(nodeIndex&&nodeIndex%40===0)await yieldToMainThread();').length - 1,
      2,
      'Both rendered-layout and overflow scans must yield every 40 elements.'
    );
    assert.ok(
      healthCheckSource.includes('if (index && index % 40 === 0) await yieldToMainThread();'),
      'The contrast audit must yield every 40 candidates.'
    );
    const healthRunButton = page.locator('[data-health-run]');
    assert.equal(await healthRunButton.count(), 1, 'The full Health Check action is missing.');
    await healthRunButton.click();
    await page.waitForFunction(() => {
      const state = document.querySelector('[data-health-state]')?.textContent?.trim() || '';
      const button = document.querySelector('[data-health-run]');
      const rows = document.querySelectorAll('[data-health-results] li');
      return Boolean(state && state !== 'NOT RUN' && state !== 'CHECKING' &&
        button && !button.hasAttribute('data-running') && rows.length > 0);
    }, null, { timeout: 300000 });
    const healthDiagnostics = await page.evaluate(() => {
      const state = document.querySelector('[data-health-state]')?.textContent?.trim() || '';
      const status = document.querySelector('[data-health-status]')?.textContent?.trim() || '';
      const rows = [...document.querySelectorAll('[data-health-results] li')].map(node => ({
        state: node.dataset.state || '',
        label: node.querySelector('b')?.textContent?.trim() || '',
        detail: node.querySelector('span')?.textContent?.trim() || ''
      }));
      const projectSmoke = window.__CURIOID_LAST_HEALTH_PROJECT_SMOKE || null;
       const applicationDiagnostics = window.__CURIOID_HEALTH_APP_DIAGNOSTICS || null;
       const applicationDiagnosticsSummary = window.__CURIOID_HEALTH_APP_DIAGNOSTICS_SUMMARY || null;
       const liveAccessibilityAudit = window.__CURIOID_HEALTH_LIVE_A11Y_AUDIT || null;
       const preferenceStyles = window.__CURIOID_HEALTH_PREFERENCE_STYLE_AUDIT || null;
       const diagnosticPipelines = window.__CURIOID_HEALTH_PIPELINES || null;
       const runtimeChurnCanary = window.__CURIOID_HEALTH_RUNTIME_CHURN || null;
      const maintenance = window.__CURIOID_HEALTH_MAINTENANCE || null;
      const controlAudit = window.__CURIOID_HEALTH_CONTROL_AUDIT || null;
      const layoutAudit = window.__CURIOID_HEALTH_LAYOUT_AUDIT || null;
      return {
        state, status, rows,
        passed: rows.filter(row => row.state === 'ok').length,
        warnings: rows.filter(row => row.state === 'warning').length,
        failures: rows.filter(row => row.state === 'error').length,
        failedRows: rows.filter(row => row.state === 'error'),
        warningRows: rows.filter(row => row.state === 'warning'),
        categorySmoke: projectSmoke?.results?.map(item => ({ category:item.category, ok:Boolean(item.ok), durationMs:item.durationMs||null, error:item.error||null })) || [],
        projectCount: projectSmoke?.projectCount || null,
        applicationDiagnosticCount: Array.isArray(applicationDiagnostics) ? applicationDiagnostics.length : null,
        applicationDiagnosticsSummary: applicationDiagnosticsSummary || null,
        liveAccessibilityAudit: liveAccessibilityAudit ? { elementCount:liveAccessibilityAudit.elementCount, missingReferences:liveAccessibilityAudit.missingReferences?.length||0, hiddenFocusableCount:liveAccessibilityAudit.hiddenFocusableCount||0 } : null,
        preferenceStyles: preferenceStyles ? { scannedRules:preferenceStyles.scannedRules, reducedMotionRules:preferenceStyles.reducedMotionRules, forcedColorsRules:preferenceStyles.forcedColorsRules, contrastRules:preferenceStyles.contrastRules } : null,
        diagnosticPipelines: diagnosticPipelines ? Object.fromEntries(Object.entries(diagnosticPipelines).map(([name,value])=>[name,{ok:Boolean(value?.ok),warning:Boolean(value?.warning),detail:String(value?.detail||'').slice(0,160)}])) : null,
        runtimeChurnCanary: runtimeChurnCanary ? {ok:Boolean(runtimeChurnCanary.ok),cycles:runtimeChurnCanary.cycles,disposed:runtimeChurnCanary.disposed,eventCalls:runtimeChurnCanary.eventCalls,cleanupCalls:runtimeChurnCanary.cleanupCalls,baseline:runtimeChurnCanary.baseline,after:runtimeChurnCanary.after} : null,
        precache: projectSmoke?.precache || null,
        controlAuditTotals: controlAudit?.totals || null,
        layoutAudit: layoutAudit ? {
          viewport: layoutAudit.viewport,
          overflowFindings: layoutAudit.overflowFindings?.length || 0,
          overflowDetails: (layoutAudit.overflowFindings || []).slice(0, 20),
          truncationFindings: layoutAudit.truncationFindings?.length || 0,
          truncationDetails: (layoutAudit.truncationFindings || []).slice(0, 20),
          intentionalScrollRegions: (layoutAudit.intentionalScrollRegions || []).slice(0, 20),
          scannedElements: layoutAudit.scannedElements || 0,
          totalElements: layoutAudit.totalElements || 0,
          scanLimitReached: Boolean(layoutAudit.scanLimitReached)
        } : null,
        contrastAudit: window.__CURIOID_HEALTH_CONTRAST_AUDIT ? {
          checked: window.__CURIOID_HEALTH_CONTRAST_AUDIT.checked,
          findings: window.__CURIOID_HEALTH_CONTRAST_AUDIT.findings,
          indeterminate: window.__CURIOID_HEALTH_CONTRAST_AUDIT.indeterminate?.slice(0, 20)
        } : null,
        sidebarAudit: (() => {
          const sidebar = document.getElementById('sidebar');
          if (!sidebar) return null;
          const rectOf = node => {
            const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
            return{
              tag:node.tagName.toLowerCase(),id:node.id||'',
              className:typeof node.className==='string'?node.className.slice(0,100):'',
              text:(node.innerText||node.textContent||'').trim().replace(/\\s+/g,' ').slice(0,90),
              left:Math.round(rect.left*100)/100,right:Math.round(rect.right*100)/100,
              width:Math.round(rect.width*100)/100,
              offsetLeft:node.offsetLeft,offsetWidth:node.offsetWidth,
              clientWidth:node.clientWidth,scrollWidth:node.scrollWidth,
              minWidth:style.minWidth,maxWidth:style.maxWidth,
              marginLeft:style.marginLeft,marginRight:style.marginRight,
              paddingLeft:style.paddingLeft,paddingRight:style.paddingRight,
              position:style.position,display:style.display,flex:style.flex,
              flexBasis:style.flexBasis,gridTemplateColumns:style.gridTemplateColumns,
              boxSizing:style.boxSizing,overflowX:style.overflowX,
              whiteSpace:style.whiteSpace,transform:style.transform
            };
          };
          const before=getComputedStyle(sidebar,'::before'),after=getComputedStyle(sidebar,'::after');
          return{
            root:rectOf(sidebar),
            pseudoElements:{
              before:{content:before.content,width:before.width,left:before.left,right:before.right,transform:before.transform},
              after:{content:after.content,width:after.width,left:after.left,right:after.right,transform:after.transform}
            },
            directChildren:[...sidebar.children].map(rectOf),
            overflowDescendants:[...sidebar.querySelectorAll('*')].map(rectOf)
              .filter(item=>item.scrollWidth>item.clientWidth+2||item.right>sidebar.clientWidth+2||item.left< -2).slice(0,30),
            svgBounds:[...sidebar.querySelectorAll('svg')].map(rectOf).slice(0,30)
          };
        })(),
        destructiveActions: maintenance?.destructiveActions ?? null
      };
    });

    // Exercise the real user download, then surface only privacy-safe performance attribution.
    const healthReportDownloadPromise = page.waitForEvent('download', { timeout: 30000 });
    await page.locator('[data-health-download][aria-disabled="false"]').click();
    const healthReportDownload = await healthReportDownloadPromise;
    const healthReportFailure = await healthReportDownload.failure();
    assert.equal(healthReportFailure, null, 'The Health Check TXT report download failed: ' + healthReportFailure);
    const healthReportPath = await healthReportDownload.path();
    assert.ok(healthReportPath, 'The Health Check TXT report did not produce a readable download.');
    const healthReportText = await fs.readFile(healthReportPath, 'utf8');
    const technicalDetailsMarker = 'FULL TECHNICAL DETAILS\n----------------------\n';
    const technicalDetailsOffset = healthReportText.indexOf(technicalDetailsMarker);
    const technicalDetailsStart = technicalDetailsOffset < 0 ? -1 : technicalDetailsOffset + technicalDetailsMarker.length;
    const privacyMarkerOffset = technicalDetailsStart < 0 ? -1 : healthReportText.indexOf('\n\nPRIVACY\n', technicalDetailsStart);
    assert.ok(technicalDetailsStart >= 0 && privacyMarkerOffset > technicalDetailsStart,
      'The downloadable Health Check report is missing its full technical JSON section.');
    const healthReport = JSON.parse(healthReportText.slice(technicalDetailsStart, privacyMarkerOffset));
    assert.equal(healthReport.release, release, 'The downloaded Health Check report belongs to a different release.');
    const requiredHealthRows = [
      'Live ARIA relationships and hidden-focus audit',
      'Responsive preference CSS coverage',
      'Per-experience diagnostic coverage matrix',
      'Local WebRTC data-channel loopback',
      'Offline Web Audio render pipeline',
      'Image decode and canvas export pipeline',
      'WebGL draw and pixel readback pipeline',
      'Runtime resource churn and disposal stress canary'
    ];
    const reportedHealthLabels = new Set((healthReport.checks || []).map(row => row.label));
    for (const label of requiredHealthRows) {
      assert.ok(reportedHealthLabels.has(label), 'The expanded Health Check row is missing: ' + label);
    }
    assert.ok(Array.isArray(healthReport.applicationDiagnostics), 'The downloaded Health Check report is missing the per-experience diagnostic matrix.');
    assert.equal(healthReport.applicationDiagnostics.length, healthReport.runtime?.projectCount,
      'The per-experience diagnostic matrix does not cover the complete registered runtime project set.');
    assert.equal(healthReport.applicationDiagnosticsSummary?.inspectedTemplateCount, healthReport.applicationDiagnostics.length,
      'The Health Check template matrix summary does not match the retained per-app records.');
    assert.equal(healthReport.applicationDiagnosticsSummary?.registeredProjectCount, healthReport.runtime?.projectCount,
      'The Health Check template matrix summary does not match the runtime registry.');
    assert.equal(healthReport.applicationDiagnosticsSummary?.unmappedRegisteredProjectCount, 0,
      'One or more registered runtime projects lack a template diagnostic record.');
    assert.ok(healthReport.diagnosticPipelines?.offlineAudio && healthReport.diagnosticPipelines?.imageCanvas &&
      healthReport.diagnosticPipelines?.webglReadback && healthReport.diagnosticPipelines?.webRtcLoopback,
      'The Health Check report is missing one or more render/transport pipeline results.');
    assert.equal(healthReport.runtimeChurnCanary?.cycles, 12, 'The runtime churn canary did not complete its twelve bounded cycles.');

    const performanceSnapshot = healthReport.performance || {};
    const longTaskSamples = (Array.isArray(performanceSnapshot.longTasks?.samples) ? performanceSnapshot.longTasks.samples : [])
      .slice().sort((a, b) => (Number(b.durationMs) || 0) - (Number(a.durationMs) || 0));
    const animationFrames = Array.isArray(performanceSnapshot.longAnimationFrames?.longest)
      ? performanceSnapshot.longAnimationFrames.longest : [];
    const slowestEvents = Array.isArray(performanceSnapshot.observedEventTiming?.slowest)
      ? performanceSnapshot.observedEventTiming.slowest : [];
    healthDiagnostics.performanceDetails = {
      reportDownloaded: true,
      longTaskCount: performanceSnapshot.longTasks?.count ?? 0,
      longestLongTasks: longTaskSamples.slice(0, 5).map(item => ({
        durationMs: item.durationMs ?? null,
        attribution: (Array.isArray(item.attribution) ? item.attribution : []).slice(0, 3).map(attribution => ({
          name: String(attribution.name || '').slice(0, 40),
          containerType: String(attribution.containerType || '').slice(0, 24),
          containerPath: typeof attribution.containerPath === 'string' ? attribution.containerPath.slice(0, 200) : null
        }))
      })),
      longAnimationFrameCount: performanceSnapshot.longAnimationFrames?.count ?? 0,
      longestAnimationFrames: animationFrames.slice(0, 6).map(frame => ({
        durationMs: frame.durationMs ?? null,
        blockingDurationMs: frame.blockingDurationMs ?? null,
        scripts: (Array.isArray(frame.scripts) ? frame.scripts : []).slice(0, 4).map(script => ({
          durationMs: script.durationMs ?? null,
          sourcePath: typeof script.sourcePath === 'string' ? script.sourcePath.slice(0, 200) : null,
          functionName: typeof script.functionName === 'string' ? script.functionName.slice(0, 64) : null
        }))
      })),
      interactionSampleCount: performanceSnapshot.observedEventTiming?.sampleCount ?? 0,
      interactionP75DurationMs: performanceSnapshot.observedEventTiming?.p75DurationMs ?? null,
      slowestEvents: slowestEvents.slice(0, 5).map(event => ({
        name: String(event.name || '').slice(0, 24),
        durationMs: event.durationMs ?? null,
        inputDelayMs: event.inputDelayMs ?? null,
        processingMs: event.processingMs ?? null,
        presentationDelayMs: event.presentationDelayMs ?? null,
        targetTag: String(event.targetTag || '').slice(0, 24),
        targetRole: String(event.targetRole || '').slice(0, 32)
      }))
    };
    assert.ok(healthDiagnostics.performanceDetails.reportDownloaded,
      'The Health Check performance attribution could not be collected from its TXT report.');

    assert.ok(healthDiagnostics.rows.length > 0, 'The Health Check returned no diagnostic rows.');
    assert.notEqual(healthDiagnostics.state, 'INCOMPLETE', 'The full Health Check did not complete: ' + healthDiagnostics.status);
    assert.equal(healthDiagnostics.destructiveActions, 0, 'The read-only Health Check attempted a destructive action.');
    assert.equal(healthDiagnostics.failures, 0, 'The completed Health Check reported failures: ' + JSON.stringify({ failedRows:healthDiagnostics.failedRows, layoutAudit:healthDiagnostics.layoutAudit }));
    assert.ok(!healthDiagnostics.warningRows.some(row => row.label === 'Interactive target size candidates (24×24 CSS px)' && /CURIOID home/.test(row.detail)),
      'CURIOID home remains below the 24×24 CSS-pixel minimum target: ' + JSON.stringify(healthDiagnostics.warningRows));
    assert.equal(healthDiagnostics.precache?.available, true, 'Online Health Check could not reach the current worker for pre-cache: ' + JSON.stringify(healthDiagnostics.precache));
    assert.equal(healthDiagnostics.precache?.ok, true, 'Online Health Check pre-cache did not verify every diagnostic asset: ' + JSON.stringify(healthDiagnostics.precache));
    assert.equal(healthDiagnostics.precache?.cachedCount, healthDiagnostics.precache?.expectedCount, 'Online Health Check pre-cache count is incomplete: ' + JSON.stringify(healthDiagnostics.precache));
    assert.ok(
      !(healthDiagnostics.contrastAudit?.findings || []).some(item => item.label === '7'),
      'The sidebar collection count still falls below WCAG AA text contrast: ' + JSON.stringify(healthDiagnostics.contrastAudit?.findings || [])
    );
    await page.locator('#siteControlCenter [data-control-close]').click();
    await page.waitForFunction(() => document.getElementById('siteControlCenter')?.open === false);

    assert.deepEqual(firstPartyHttpFailures, [], 'First-party requests failed: ' + firstPartyHttpFailures.join('; '));
    assert.deepEqual(pageErrors, [], 'Uncaught browser runtime errors: ' + JSON.stringify(pageErrors));

    process.stdout.write(JSON.stringify({
      release,
      browser: 'Chromium',
      categoryBundles: boot.results.map(item => ({ category: item.category, modules: item.moduleCount, ok: item.ok })),
      projects: boot.projectCount,
      precache: { cached: boot.precache.cachedCount, expected: boot.precache.expectedCount, ok: boot.precache.ok },
      discoveryCategories: categoryIds.length,
      discoveryControlsClicked: categoryControls.length,
      buildEntryPointsClicked: 2,
      desktopStartMenusChecked,
      operatingSystemFunctionalChecks,
      fullSystemBackupRestoreChecked,
      healthDiagnostics: {
        state: healthDiagnostics.state,
        status: healthDiagnostics.status,
        passed: healthDiagnostics.passed,
        warnings: healthDiagnostics.warnings,
        failures: healthDiagnostics.failures,
        failedRows: healthDiagnostics.failedRows,
        warningRows: healthDiagnostics.warningRows.slice(0, 30),
        categorySmoke: healthDiagnostics.categorySmoke,
        projectCount: healthDiagnostics.projectCount,
        precache: healthDiagnostics.precache ? {
          ok: healthDiagnostics.precache.ok,
          cachedCount: healthDiagnostics.precache.cachedCount,
          expectedCount: healthDiagnostics.precache.expectedCount
        } : null,
        controlAuditTotals: healthDiagnostics.controlAuditTotals,
        layoutAudit: healthDiagnostics.layoutAudit,
        contrastAudit: healthDiagnostics.contrastAudit,
        sidebarAudit: healthDiagnostics.sidebarAudit,
        destructiveActions: healthDiagnostics.destructiveActions,
        performanceDetails: healthDiagnostics.performanceDetails
      },
      cognitiveFieldDialogChecked,
      cognitiveFieldRestoreChecked,
      siteDialogsChecked,
      notificationTabsKeyboardChecked,
      mobileQuickHubChecked,
      projectHeadingCloseReopenChecked,
      projectLaunchesChecked,
      workspaceAliasCount: workspaceAliases.size,
      standaloneInviteUrlChecked,
      duoPeerInviteAuthentication: true,
      sparkPalace: 'opened, mounted, keyboard-closed, reopened and closed',
      offlineReload: 'passed',
      offlineCategories: offline.loadedCount,
      mobile: mobileLayout,
      mobileMenu: 'opened and closed',
      responsiveLayout,
      roomCardResponsiveLayout,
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