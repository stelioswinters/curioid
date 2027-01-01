#!/usr/bin/env node
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
const require = createRequire(path.resolve(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
const baseUrl = (process.argv[2] || 'http://127.0.0.1:4321/curioid/').replace(/\/?$/, '/');
const manifestCandidates = [
  path.resolve(process.cwd(), 'dist/app-thumbnails/manifest.json'),
  path.resolve(process.cwd(), 'website/v2/dist/app-thumbnails/manifest.json'),
];
const appManifestPath = manifestCandidates.find(existsSync);
if (!appManifestPath) throw new Error('The generated app-thumbnails/manifest.json is missing from the browser-acceptance workspace.');
const appManifest = JSON.parse(readFileSync(appManifestPath, 'utf8'));
if (!Array.isArray(appManifest) || appManifest.length === 0 ||
    appManifest.some(item => typeof item?.id !== 'string' || typeof item?.route !== 'string') ||
    new Set(appManifest.map(item => item.id)).size !== appManifest.length) {
  throw new Error('The generated app manifest is empty, malformed or contains duplicate app IDs.');
}
const expectedCatalogueApps = appManifest.length;
console.log('PANEL TEST: validating all ' + expectedCatalogueApps + ' app routes from the generated manifest.');
const browser = await chromium.launch({ headless: true });
const failures = [];
const errors = [];
let homepageLoaded = false;
let diagnosticsStarted = false;
let mainDocumentNavigationPending = false;
let mainDocumentNavigationGraceUntil = 0;
function assert(condition, message) { if (!condition) throw new Error(message); }
async function openExpertPanel(page) {
  console.log('PANEL TEST: navigate homepage');
  const homepageResponse = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  assert(homepageResponse?.ok(), 'Homepage navigation failed: HTTP ' + (homepageResponse?.status() ?? 'no response'));
  homepageLoaded = true;
  console.log('PANEL TEST: open Settings');
  await page.locator('#homepage-settings > summary').click({timeout:15000});
  const entry = page.locator('#open-site-control');
  assert(await entry.isHidden(), 'Site Control Panel entry is visible in Basic mode.');
  const developerUtilities = page.locator('section[aria-labelledby="subgroup-developer-utilities"]');
  assert(await developerUtilities.count() === 1, 'Developer & Utilities must exist exactly once in the full catalogue.');
  assert(await developerUtilities.isHidden(), 'Developer & Utilities is exposed in Basic mode.');

  assert(await page.locator('script[data-curioid-panel-module]').count() === 0, 'Expert Control Panel module loaded during a Basic-mode visit.');
  const homepageQuality = await page.evaluate(() => {
    const title = document.querySelector('#stories-title');
    const visibleLinks = [...document.querySelectorAll('.mode-list a, .workshop-links a')].filter(element => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
    const undersized = visibleLinks.filter(element => { const rect = element.getBoundingClientRect(); return rect.width < 24 || rect.height < 24; }).map(element => (element.textContent || '').trim());
    return { titleOverflow: Boolean(title && title.scrollWidth > title.clientWidth + 1), undersized };
  });
  assert(!homepageQuality.titleOverflow, 'Stories heading is still clipped.');
  assert(homepageQuality.undersized.length === 0, 'Homepage has interactive card links below 24x24 CSS px: ' + homepageQuality.undersized.join(', '));
  console.log('PANEL TEST: Basic mode keeps the Expert module unloaded; homepage target sizes and Stories heading pass.');
  console.log('PANEL TEST: switch Basic to Expert');
  await page.locator('#homepage-settings-mode-toggle').click({timeout:15000});
  await page.waitForFunction(() => document.querySelector('#homepage-settings-mode-toggle')?.getAttribute('aria-checked') === 'true' && document.querySelector('#open-site-control')?.hidden === false, null, { timeout: 6000 });
  await page.waitForFunction(() => {
    const section = document.querySelector('section[aria-labelledby="subgroup-developer-utilities"]');
    return Boolean(section && !section.hidden && section.getClientRects().length &&
      getComputedStyle(section).visibility !== 'hidden');
  }, null, { timeout: 6000 });
  assert(await developerUtilities.isVisible(), 'Developer & Utilities did not appear when Expert mode was enabled.');

  await page.waitForFunction(() => document.querySelector('script[data-curioid-panel-module]')?.dataset.curioidPanelReady === 'true', null, { timeout: 12000 });
  const lazyPanelScript = page.locator('script[data-curioid-panel-module]').first();
  const panelScriptInfo = await lazyPanelScript.evaluate(script => ({ src: script.src, integrity: script.integrity, crossOrigin: script.crossOrigin }));
  assert(panelScriptInfo.crossOrigin === 'anonymous', 'Lazy Control Panel module must use anonymous CORS for SRI.');
  const panelResponse = await page.request.get(panelScriptInfo.src);
  assert(panelResponse.ok(), 'Lazy Control Panel module request failed: HTTP ' + panelResponse.status());
  const panelResponseSri = 'sha384-' + createHash('sha384').update(await panelResponse.body()).digest('base64');
  assert(panelScriptInfo.integrity === panelResponseSri, 'Lazy Control Panel SRI does not match the module response bytes.');
  const settings = page.locator('#homepage-settings');
  assert(await settings.evaluate(element => element.open), 'Settings must remain open after the mode changes.');
  assert(await page.locator('[data-settings-mode-label="expert"]').evaluate(element => element.classList.contains('is-active')), 'Expert mode label did not update immediately.');
  await page.mouse.click(4, 4);
  await page.waitForFunction(() => !document.querySelector('#homepage-settings')?.open, null, { timeout: 5000 });
  await settings.locator('summary').click();
  await entry.waitFor({ state: 'visible', timeout: 5000 });
  console.log('PANEL TEST: open Site Control Panel');
  await entry.click({timeout:15000});
  await page.locator('#siteControlCenter[open]').waitFor({ state: 'visible', timeout: 5000 });
  return page.locator('#siteControlCenter');
}
try {
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'allow' });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  // Retain a diagnostic snapshot if the lazy loader removes its temporary
  // script element immediately after the module has evaluated.
  await page.addInitScript(() => {
    const audit = [];
    Object.defineProperty(window, '__CURIOID_HEALTH_SCRIPT_AUDIT', {
      value: audit, configurable: true
    });
    const inspect = node => {
      if (!(node instanceof Element)) return;
      const scripts = node instanceof HTMLScriptElement
        ? [node]
        : node.querySelectorAll ? [...node.querySelectorAll('script')] : [];
      for (const script of scripts) {
        try {
          const url = new URL(script.src || script.getAttribute('src') || '', location.href);
          if (!url.pathname.endsWith('/runtime/diagnostics/health-check.js')) continue;
          audit.push({
            src: script.src || url.href,
            integrity: script.integrity || '',
            crossOrigin: script.crossOrigin || '',
            type: script.type || '',
            addedAt: performance.now()
          });
        } catch { }
      }
    };
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) inspect(node);
    }).observe(document, { childList: true, subtree: true });
  });
  page.on('pageerror', error => errors.push(String(error?.message || error).slice(0, 400)));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const value = message.text();
    if (/Refused to execute inline script|Content Security Policy.*script-src/i.test(value)) {
      errors.push('CSP script execution was blocked: ' + value.slice(0, 700));
    }
  });
  page.on('request', request => {
    if (!request.isNavigationRequest()) return;
    try {
      if (request.frame() === page.mainFrame()) {
        mainDocumentNavigationPending = true;
        mainDocumentNavigationGraceUntil = Date.now() + 10000;
      }
    } catch { }
  });
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) {
      mainDocumentNavigationPending = false;
      // Subresource cancellations can arrive just after the new document
      // commits, so keep a short grace window for ERR_ABORTED cleanup events.
      mainDocumentNavigationGraceUntil = Date.now() + 30000;
    }
  });
  page.on('requestfailed', request => {
    try {
      const url = new URL(request.url());
      if (url.origin !== new URL(baseUrl).origin) return;
      // The Health Check reads a bounded HTML prefix, then intentionally
      // cancels the remaining response body. Range values may change with its
      // probe budget, so recognize same-origin app-prefix checks generically.
      const headers = request.headers();
      const failure = request.failure()?.errorText || 'unknown';
      // When the acceptance suite intentionally leaves one app page for
      // another, Chromium cancels outstanding scripts/styles/images from the
      // old document. Those ERR_ABORTED events are lifecycle cancellations,
      // not failed asset deliveries. Keep failed document navigations and
      // every non-aborted resource error visible.
      const cancelledByMainNavigation = failure.includes('net::ERR_ABORTED') &&
        (mainDocumentNavigationPending || Date.now() <= mainDocumentNavigationGraceUntil) &&
        !request.isNavigationRequest();
      if (cancelledByMainNavigation) {
        console.log('PANEL TEST: ignored resource cancelled by main-document navigation (' +
          request.resourceType() + '): ' + request.url());
        return;
      }
      const boundedAppProbe = /^bytes=0-\d+$/.test(headers.range || '') && url.pathname.includes('/apps/');
      // A duplicate homepage GET can be cancelled by browser navigation
      // speculation or a superseding document navigation. The real homepage
      // document is loaded and asserted independently at test start; keep all
      // other same-origin request failures visible.
      const expectedHome = new URL(baseUrl);
      const normalizePath = value => value.replace(/\/+$/, '') || '/';
      // Only suppress a cancelled duplicate homepage GET after the primary
      // homepage document has already loaded successfully. This keeps the
      // initial navigation and all other same-origin failures actionable.
      const abortedDuplicateHomepage = homepageLoaded &&
        failure.includes('net::ERR_ABORTED') &&
        request.method() === 'GET' &&
        url.origin === expectedHome.origin &&
        normalizePath(url.pathname) === normalizePath(expectedHome.pathname);
      // The diagnostic's own HEAD header probe may be cancelled by its
      // fallback/retry path. The diagnostics run records its own result; do
      // not double-count that exact aborted fetch as a page navigation failure.
      const abortedDiagnosticHeadProbe = diagnosticsStarted &&
        failure.includes('net::ERR_ABORTED') &&
        request.method() === 'HEAD' &&
        request.resourceType() === 'fetch' &&
        url.origin === expectedHome.origin &&
        normalizePath(url.pathname) === normalizePath(expectedHome.pathname);
      // App routes are opened in the same tab during this acceptance test.
      // Fetch/XHR requests belonging to the previous app document may be
      // cancelled by that deliberate navigation. They are not HTTP failures;
      // failed documents, scripts, styles, images and non-aborted requests
      // remain visible in the failure report.
      const abortedAppRouteFetch = failure.includes('net::ERR_ABORTED') &&
        request.method() === 'GET' &&
        ['fetch', 'xhr'].includes(request.resourceType()) &&
        url.origin === expectedHome.origin &&
        url.pathname.includes('/apps/') &&
        !headers.range;
      if (boundedAppProbe) return;
      if (abortedAppRouteFetch) {
        console.log('PANEL TEST: ignored navigation-cancelled app fetch (' + request.resourceType() + '): ' + request.url());
        return;
      }
      if (abortedDuplicateHomepage || abortedDiagnosticHeadProbe) {
        console.log('PANEL TEST: ignored superseded homepage probe (' + request.method() + '; ' + request.resourceType() + '): ' + request.url());
        return;
      }
      let frameUrl = 'unknown';
      try { frameUrl = request.frame()?.url() || 'no-frame'; } catch { }
      failures.push('request failed (' + failure + '; method=' + request.method() +
        '; type=' + request.resourceType() + '; navigation=' + request.isNavigationRequest() +
        '; frame=' + frameUrl + '; range=' + (headers.range || 'none') +
        '): ' + request.url());
    } catch {}
  });
  console.log('PANEL TEST: desktop setup');
  const dialog = await openExpertPanel(page);
  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) return true;
    const registration = await navigator.serviceWorker.getRegistration(new URL('.', location.href).pathname);
    return Boolean(registration?.active);
  }, null, { timeout: 20000 });
  console.log('PANEL TEST: desktop dialog opened');
  const overviewExperienceCount = dialog.locator('[data-control-app-count]');
  assert(await overviewExperienceCount.count() === 1, 'Control Panel Overview must contain exactly one experience count.');
  assert(await overviewExperienceCount.isVisible(), 'Control Panel Overview experience count is not visible.');
  const overviewCount = await overviewExperienceCount.evaluate(element => ({
    text: (element.textContent || '').trim(),
    manifestCount: element.getAttribute('data-catalogue-count'),
    source: element.getAttribute('data-catalogue-count-source')
  }));
  assert(overviewCount.manifestCount === String(expectedCatalogueApps) &&
    overviewCount.text === String(expectedCatalogueApps) &&
    overviewCount.source === 'build-manifest',
    'Control Panel count is not the synchronous, unique manifest total: ' + JSON.stringify(overviewCount));
  console.log('PANEL TEST: Control Panel Overview shows the exact ' + expectedCatalogueApps + '-experience manifest count.');
  assert(await dialog.locator('[data-control-jump]').count() === 11, 'Expected exactly 11 Control Panel navigation sections.');
  assert(await dialog.locator('.site-control-section:visible').count() === 1, 'Panel should open with Overview only.');

  const search = dialog.locator('[data-control-search]');
  console.log('PANEL TEST: Quick Find storage');
  await search.fill('storage');
  assert(await dialog.locator('[data-control-jump]:visible').count() > 0, 'Quick Find failed to filter the section navigation.');
  assert(await dialog.locator('.site-control-section:visible').count() > 0, 'Quick Find failed to reveal matching section content.');
  console.log('PANEL TEST: clear Quick Find');
  await dialog.locator('[data-control-search-clear]').click({timeout:15000});
  console.log('PANEL TEST: navigate Diagnostics');
  await dialog.locator('[data-control-jump="site-control-diagnostics"]').click({timeout:15000});
  assert(await dialog.locator('#site-control-diagnostics').isVisible(), 'Diagnostics section did not open.');
  assert(await page.locator('script[src*="runtime/diagnostics/health-check.js"]').count() === 0, 'Health Check must remain lazy until Run full diagnostics is pressed.');

  console.log('PANEL TEST: run full Diagnostics');
  diagnosticsStarted = true;
  const healthModuleResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname.endsWith('/runtime/diagnostics/health-check.js') && url.searchParams.has('v');
  }, { timeout: 20000 });
  await dialog.locator('[data-health-run]').click({timeout:15000});
  const healthModuleResponse = await healthModuleResponsePromise;
  assert(healthModuleResponse.ok(), 'Versioned Health Check module request failed: HTTP ' + healthModuleResponse.status());
  const healthModuleBytes = await healthModuleResponse.body();
  const actualHealthSha256 = createHash('sha256').update(healthModuleBytes).digest('hex');
  const actualHealthSha384 = 'sha384-' + createHash('sha384').update(healthModuleBytes).digest('base64');
  const healthScriptInfo = await page.evaluate(() => {
    const captured = window.__CURIOID_HEALTH_SCRIPT_AUDIT || [];
    const script = document.querySelector('script[src*="runtime/diagnostics/health-check.js"]');
    const saved = captured[captured.length - 1];
    if (script) return {
      src: script.src,
      integrity: script.integrity,
      crossOrigin: script.crossOrigin,
      captured: false
    };
    return saved ? { ...saved, captured: true } : null;
  });
  assert(healthScriptInfo, 'The lazy Health Check loader fetched the module but did not expose a script element with auditable SRI attributes.');
  const healthUrl = new URL(healthScriptInfo.src);
  assert(healthScriptInfo.integrity === actualHealthSha384, 'Health Check script SRI does not match the response bytes.');
  assert(healthScriptInfo.crossOrigin === 'anonymous', 'Health Check script must use anonymous CORS for SRI.');
  assert(healthUrl.searchParams.get('v') === actualHealthSha256.slice(0, 16), 'Health Check module cache key does not identify the fetched response bytes.');

  const panelScript = page.locator('script[src*="site-control-panel.js"]').first();
  const panelScriptInfo = await panelScript.evaluate(script => ({
    src: script.src,
    integrity: script.integrity,
    crossOrigin: script.crossOrigin,
  }));
  const panelResponse = await context.request.get(panelScriptInfo.src, { headers: { 'Cache-Control': 'no-store' } });
  assert(panelResponse.ok(), 'Control Panel loader could not be independently fetched: HTTP ' + panelResponse.status());
  const panelBytes = await panelResponse.body();
  const actualPanelSha384 = 'sha384-' + createHash('sha384').update(panelBytes).digest('base64');
  assert(panelScriptInfo.integrity === actualPanelSha384, 'Homepage Control Panel SRI does not match the response bytes.');
  assert(panelScriptInfo.crossOrigin === 'anonymous', 'Homepage Control Panel script must use anonymous CORS for SRI.');
  console.log('PANEL TEST: Health Check SHA-256/SHA-384 and Control Panel SHA-384 integrity matched downloaded bytes.');
  await page.waitForFunction(() => !!window.CurioidHealthCheck, null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-health-state]');
    const button = document.querySelector('[data-health-run]');
    return !!state && !!button && !button.disabled && !/RUNNING|LOADING/i.test(state.textContent || '');
  }, null, { timeout: 150000 });
  const report = await page.evaluate(() => {
    const health = window.__CURIOID_HEALTH_V2_LAST_REPORT || null;
    const checks = health?.checks || [];
    return {
      rows: document.querySelectorAll('[data-health-results] li').length,
      visibleGroups: document.querySelectorAll('[data-health-results] > .health-result-group').length,
      controlKinds: health?.controlAudit?.groups?.length || 0,
      controlDetails: health?.controlAudit?.controls?.length || 0,
      capabilityGroups: health?.browserCapabilities?.length || 0,
      downloadVisible: !!document.querySelector('[data-health-download]') && !document.querySelector('[data-health-download]').hidden,
      state: document.querySelector('[data-health-state]')?.textContent || '',
      routeSummary: window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY || null,
      checkLabels: checks.map(item => item.label),
      diagnosticsLoaderIntegrity: checks.find(item => item.label === 'Control Panel and Health Check loader integrity') || null,
      summary: health?.summary || null,
      failedChecks: checks.filter(item => !item.ok && !item.warning).slice(0, 20).map(item => ({label:item.label,detail:item.detail})),
      warningChecks: checks.filter(item => !item.ok && item.warning).slice(0, 12).map(item => ({label:item.label,detail:item.detail})),
      performanceEvidence: checks.filter(item => ['Current-session paint and interaction signals','Resource transfer and duplicate-load budget','Image decode and layout stability'].includes(item.label)).map(item => ({label:item.label,ok:item.ok,warning:item.warning,detail:item.detail})),
    };
  });
  assert(report.summary && report.summary.total >= 80 && report.summary.total <= 180, 'Full diagnostics did not retain the expected detailed check inventory: ' + JSON.stringify(report.summary));
  assert(report.rows >= report.summary.total && report.rows <= report.summary.total + 35, 'Visible result list is not compactly grouped: ' + report.rows + ' list items for ' + report.summary.total + ' checks.');
  assert(report.visibleGroups >= 10 && report.visibleGroups <= 30, 'Health Check results were not grouped into a compact category list: ' + report.visibleGroups);
  assert(report.controlKinds === 6 && report.controlDetails >= 200, 'Grouped button/link/input/select/textarea inventory is incomplete: ' + report.controlKinds + ' groups, ' + report.controlDetails + ' controls.');
  assert(report.capabilityGroups === 4, 'Browser capability groups are missing: ' + report.capabilityGroups);
  assert(report.summary && report.summary.failures === 0, 'Full diagnostics reported real issues: ' + JSON.stringify(report.failedChecks));
  assert(report.diagnosticsLoaderIntegrity?.ok === true, 'Health Check could not independently verify its own Control Panel/module integrity chain: ' + JSON.stringify(report.diagnosticsLoaderIntegrity));
  assert(report.downloadVisible, 'The completed Health Check did not offer a TXT report.');
  assert(report.routeSummary && report.routeSummary.expected === expectedCatalogueApps, 'Full diagnostics did not verify all ' + expectedCatalogueApps + ' catalogue routes.');
  assert(report.routeSummary.safeRoutesOk === expectedCatalogueApps, 'Health Check found unsafe catalogue routes: ' + JSON.stringify(report.routeSummary.failures || []));
  assert(report.routeSummary.routeResponsesOk === expectedCatalogueApps, 'Health Check found failed app routes: ' + JSON.stringify(report.routeSummary.failures || []));
  assert(report.routeSummary.htmlResponsesOk === expectedCatalogueApps, 'Health Check found non-HTML app routes: ' + JSON.stringify(report.routeSummary.failures || []));
  assert(report.routeSummary.titlesOk === expectedCatalogueApps, 'Health Check found app routes without document titles: ' + JSON.stringify(report.routeSummary.failures || []));
  assert(report.routeSummary.thumbnailResponsesOk === expectedCatalogueApps, 'Health Check found missing app thumbnails: ' + JSON.stringify(report.routeSummary.failures || []));
  assert(report.routeSummary.routeFailures === 0 && report.routeSummary.routeInconclusive === 0, 'Route matrix contains confirmed failures or unverified probes: ' + JSON.stringify({failures:report.routeSummary.failures,inconclusive:report.routeSummary.inconclusive}));
  assert(report.routeSummary.thumbnailFailures === 0 && report.routeSummary.thumbnailInconclusive === 0, 'Thumbnail matrix contains confirmed failures or unverified probes: ' + JSON.stringify({failures:report.routeSummary.failures,inconclusive:report.routeSummary.inconclusive}));
  for (const label of ['Image decode and layout stability','Control Panel and Health Check loader integrity','Dangerous executable URL schemes','HTTPS mixed-content resource references','Form submission and password transport safety','Third-party stylesheet integrity','CSP directive strength and risky allowances','Observed Content Security Policy violations','Browser storage sensitive-key names','Service worker registration inventory','Service worker script and scope safety','Service worker cache-policy static review','Web app manifest and install metadata','PWA raster icon integrity','Cross-origin isolation and embedder policy','SEO and social metadata integrity','Robots and sitemap integrity','Current-session paint and interaction signals','Resource transfer and duplicate-load budget','Back-forward cache eligibility evidence','Published release and service-worker alignment','Retry-backed critical asset delivery','Full catalogue route and thumbnail delivery','Network phase attribution and transfer efficiency','Interaction phase attribution and responsiveness','WCAG text contrast candidates']) {
    assert(report.checkLabels.includes(label), 'Missing advanced Health Check: ' + label);
  }
  // This suite uses the uncompressed localhost static preview. It does not
  // emulate the production Cloudflare compression layer, and it may not install
  // the production-scoped offline worker in a short-lived test context. Keep the
  // raw warnings visible, but do not label those preview-only limitations as
  // live-site problems. Production health is independently audited on the real
  // custom domain after deployment.
  const previewHost = new URL(baseUrl).hostname;
  const isLocalPreview = ['127.0.0.1', 'localhost', '::1'].includes(previewHost);
  const previewServiceWorkerLabels = new Set([
    'Service worker registration inventory',
    'Service worker page scope',
    'Service worker script and scope safety',
    'Published release and service-worker alignment',
    'Service worker lifecycle',
  ]);
  const expectedPreviewWarnings = isLocalPreview ? report.warningChecks.filter(item => {
    const detail = String(item.detail || '');
    if (item.label === 'Same-origin resource compression evidence') {
      return /network-transferred same-origin compressible text resource\(s\)/i.test(detail) &&
        (/0\/\d+/.test(detail) || /0%/.test(detail));
    }
    if (previewServiceWorkerLabels.has(item.label)) {
      return /registrations=\[\]|No service[- ]worker registration|controller=none|active=none|0 registration\(s\)/i.test(detail);
    }
    return false;
  }) : [];
  const expectedPreviewWarningSet = new Set(expectedPreviewWarnings);
  const unexpectedWarnings = report.warningChecks.filter(item => !expectedPreviewWarningSet.has(item));
  const qaStatus = report.summary?.failures === 0 && unexpectedWarnings.length === 0
    ? (expectedPreviewWarnings.length ? 'PASS (LOCAL PREVIEW LIMITATIONS ISOLATED)' : 'PASS')
    : report.state;
  console.log('Health Check browser run: ' + report.rows + ' detailed checks in ' + report.visibleGroups + ' visible groups; ' + report.controlDetails + ' controls grouped into ' + report.controlKinds + ' kinds; ' + qaStatus + ' (raw health state=' + report.state + '); summary=' +
    JSON.stringify(report.summary) + '; failed=' + JSON.stringify(report.failedChecks) +
    '; unexpectedWarnings=' + JSON.stringify(unexpectedWarnings) +
    '; expectedLocalPreviewLimitations=' + JSON.stringify(expectedPreviewWarnings) + '; performance=' + JSON.stringify(report.performanceEvidence) + '; ' +
    report.routeSummary.routeResponsesOk + '/' + report.routeSummary.expected + ' app routes and ' +
    report.routeSummary.thumbnailResponsesOk + '/' + report.routeSummary.expected + ' thumbnails passed; TXT report available.');

  console.log('PANEL TEST: close desktop dialog');
  await dialog.locator('[data-control-close]').click({timeout:15000});
  await page.waitForFunction(() => {
    const panel = document.querySelector('#siteControlCenter');
    const settings = document.querySelector('#homepage-settings');
    return !panel?.open && !settings?.open;
  }, null, { timeout: 7000 });
  console.log('PANEL TEST: both the Control Panel and Settings closed');
  assert(await page.locator('#homepage-settings').evaluate(element => !element.open), 'Closing the Control Panel must leave Settings closed.');
  console.log('PANEL TEST: switch Expert back to Basic');
  await page.locator('#homepage-settings > summary').click({timeout:15000});
  await page.locator('#homepage-settings-mode-toggle').click({timeout:15000});
  await page.waitForFunction(() => document.querySelector('#homepage-settings-mode-toggle')?.getAttribute('aria-checked') === 'false' && document.querySelector('#open-site-control')?.hidden === true, null, { timeout: 6000 });
  assert(await page.locator('#homepage-settings').evaluate(element => element.open), 'Settings closed before the user could see the Basic mode change.');
  assert(await page.locator('[data-advanced-section]:visible').count() === 0, 'Advanced homepage surfaces remained visible after switching back to Basic.');
  await page.mouse.click(4, 4);
  await page.waitForFunction(() => !document.querySelector('#homepage-settings')?.open, null, { timeout: 5000 });

  console.log('PANEL TEST: Control Panel backdrop dismissal');
  await page.locator('#homepage-settings > summary').click();
  await page.locator('#homepage-settings-mode-toggle').click();
  await page.waitForFunction(() => document.querySelector('#open-site-control')?.hidden === false, null, { timeout: 5000 });
  console.log('PANEL TEST: Expert entry visible');
  await page.locator('#open-site-control').click();
  await page.locator('#siteControlCenter[open]').waitFor({ state: 'visible', timeout: 5000 });
  console.log('PANEL TEST: Control Panel opened, inspect dismissal surface');
  const dialogGeometry = await page.locator('#siteControlCenter').evaluate(dialog => {
    const r = dialog.getBoundingClientRect();
    return {left:Math.round(r.left),top:Math.round(r.top),right:Math.round(r.right),bottom:Math.round(r.bottom),width:Math.round(r.width),height:Math.round(r.height),tag:dialog.tagName,className:String(dialog.className||'')};
  });
  console.log('PANEL TEST: outside-click geometry ' + JSON.stringify(dialogGeometry));
  await page.mouse.click(4, 4);
  await page.waitForFunction(() => !document.querySelector('#siteControlCenter')?.open, null, { timeout: 5000 });
  assert(await page.locator('#homepage-settings').evaluate(element => !element.open), 'Clicking outside the Control Panel must not reopen Settings.');

  console.log('PANEL TEST: outside click closes disclosure menus on another app route');
  await page.goto(new URL('apps/dream-index/', baseUrl).href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__CURIOID_INTERACTION_DISMISSALS_V1__ === true, null, { timeout: 10000 });
  const companionDetails = page.locator('details.companion-details').first();
  await companionDetails.waitFor({ state: 'attached', timeout: 7000 });
  await companionDetails.locator('summary').click();
  assert(await companionDetails.evaluate(element => element.open), 'Dream Index details did not open.');
  await page.locator('h1').first().click();
  await page.waitForFunction(() => !document.querySelector('details.companion-details')?.open, null, { timeout: 5000 });
  console.log('PANEL TEST: outside click closes a dropdown on another app');
  await page.goto(new URL('apps/duo/', baseUrl).href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const duoMenu = page.locator('#headerTools');
  await duoMenu.locator('summary').click();
  assert(await duoMenu.evaluate(element => element.open), 'DUO header menu did not open.');
  await page.locator('h1').first().click();
  await page.waitForFunction(() => !document.querySelector('#headerTools')?.open, null, { timeout: 5000 });

  console.log('PANEL TEST: outside click closes HYPNOGRAFT Start menu');
  await page.goto(new URL('hypnograft/', baseUrl).href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('#startButton').click();
  await page.waitForFunction(() => document.querySelector('#startMenu')?.hidden === false, null, { timeout: 5000 });
  await page.mouse.click(4, 4);
  await page.waitForFunction(() => document.querySelector('#startMenu')?.hidden === true, null, { timeout: 5000 });

  console.log('PANEL TEST: outside click closes a game modal overlay');
  const stillwaterUrl = new URL('games/stillwater.html', baseUrl);
  assert(stillwaterUrl.pathname.startsWith(new URL(baseUrl).pathname), 'Stillwater modal test must remain inside the deployment base path.');
  const stillwaterResponse = await page.goto(stillwaterUrl.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  assert(stillwaterResponse?.status() === 200, 'Stillwater modal route returned HTTP ' + (stillwaterResponse?.status() ?? 'no response') + ': ' + stillwaterUrl.href);
  await page.locator('#startModal.open').waitFor({ state: 'visible', timeout: 10000 });
  await page.mouse.click(4, 4);
  await page.waitForFunction(() => !document.querySelector('#startModal')?.classList.contains('open'), null, { timeout: 5000 });

  assert(errors.length === 0, 'Browser page errors: ' + errors.join(' | '));
  assert(failures.length === 0, 'Same-origin failed requests: ' + failures.join(' | '));
  await context.close();

  const failureContext = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const failurePage = await failureContext.newPage();
  failurePage.setDefaultTimeout(7000);
  await failurePage.route(/\/runtime\/diagnostics\/health-check\.js(?:\?|$)/, route => route.fulfill({
    status: 503,
    contentType: 'text/javascript; charset=utf-8',
    headers: { 'Cache-Control': 'no-store' },
    body: '/* deliberate Health Check load failure canary */',
  }));
  console.log('PANEL TEST: verify diagnostics failure fallback');
  const failureDialog = await openExpertPanel(failurePage);
  await failureDialog.locator('[data-control-jump="site-control-diagnostics"]').click({timeout:15000});
  assert(await failurePage.locator('script[src*="runtime/diagnostics/health-check.js"]').count() === 0, 'Failure-path test must begin with the lazy Health Check module unloaded.');
  await failureDialog.locator('[data-health-run]').click({timeout:15000});
  await failurePage.waitForFunction(() => {
    const state = document.querySelector('[data-health-state]');
    const status = document.querySelector('[data-health-status]');
    return (state?.textContent || '').toUpperCase().includes('UNAVAILABLE')
      && /health check module|diagnostics could not start|could not load/i.test(status?.textContent || '');
  }, null, { timeout: 12000 });
  const fallbackLink = failurePage.locator('[data-health-download]');
  const fallbackInfo = await fallbackLink.evaluate(anchor => ({
    visible: !anchor.hidden && getComputedStyle(anchor).display !== 'none',
    href: anchor.getAttribute('href') || '',
    download: anchor.getAttribute('download') || '',
    label: anchor.getAttribute('aria-label') || anchor.textContent || '',
  }));
  assert(fallbackInfo.visible && fallbackInfo.href.startsWith('blob:') && /\.txt$/i.test(fallbackInfo.download),
    'A failed Health Check load must expose a downloadable local TXT fallback report: ' + JSON.stringify(fallbackInfo));
  const fallbackText = await failurePage.evaluate(async () => {
    const anchor = document.querySelector('[data-health-download]');
    if (!anchor?.href?.startsWith('blob:')) return '';
    const response = await fetch(anchor.href);
    return response.ok ? response.text() : '';
  });
  assert(fallbackText.includes('CURIOID HEALTH CHECK MODULE FAILURE')
    && fallbackText.includes('FULL TECHNICAL DETAILS')
    && fallbackText.includes('PRIVACY'),
    'The fallback report must include the load error, technical evidence and privacy note.');
  console.log('PANEL TEST: failed module request retained a visible error and downloadable fallback report.');
  await failureContext.close();

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const mobile = await mobileContext.newPage();
  console.log('PANEL TEST: mobile setup');
  const mobileDialog = await openExpertPanel(mobile);
  console.log('PANEL TEST: mobile dialog opened');
  const metrics = await mobile.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    dialog: Math.round(document.querySelector('#siteControlCenter').getBoundingClientRect().width),
  }));
  assert(metrics.document <= metrics.viewport + 1, 'Mobile homepage has horizontal overflow: ' + JSON.stringify(metrics));
  assert(metrics.dialog <= metrics.viewport - 8, 'Mobile Control Panel exceeds the viewport: ' + JSON.stringify(metrics));
  console.log('PANEL TEST: close mobile dialog');
  await mobileDialog.locator('[data-control-close]').click({timeout:15000});
  await mobileContext.close();
  console.log('Site Control Panel browser acceptance passed: Basic/Expert gating, 11 sections, Overview-first, Quick Find, lazy diagnostics, report download, Basic reset and 390px mobile layout.');
} catch (error) {
  console.error('SITE CONTROL PANEL BROWSER ACCEPTANCE FAILED: ' + String(error?.message || error));
  process.exitCode = 1;
} finally {
  await browser.close();
}
