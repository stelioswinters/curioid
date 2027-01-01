#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';

const projectRoot = path.resolve(process.argv[2] || 'website/v2');
const overlayRoot = path.resolve('.github/overlays/site-control-panel');

function decodeAsset(name) {
  const prefixes = {
    'health-check.js.br.b64': 'health-check.js.br.b64.part-',
    'control-panel.css.gz.b64': 'control-panel.css.gz.b64.part-',
    'site-control-panel.js.gz.b64': 'site-control-panel.js.gz.b64.part-',
    'service-worker-current.js.gz.b64': 'service-worker-current.js.gz.b64.part-',
    'control-panel-dialog.astro.gz.b64': 'control-panel-dialog.astro.gz.b64.part-',
  };
  const prefix = prefixes[name];
  let chunks;
  if (prefix) {
    chunks = fs.readdirSync(overlayRoot)
      .filter(file => file.startsWith(prefix) && /^[0-9][0-9]$/.test(file.slice(-2)))
      .sort()
      .map(file => fs.readFileSync(path.join(overlayRoot, file), 'utf8').trim());
  } else {
    chunks = [fs.readFileSync(path.join(overlayRoot, name), 'utf8').trim()];
  }
  const encoded = chunks.join('');
  if (!encoded || !/^[A-Za-z0-9+/=]+$/.test(encoded)) throw new Error('Invalid compressed overlay payload: ' + name);
  const bytes = Buffer.from(encoded, 'base64');
  try {
    return name === 'health-check.js.br.b64' ? zlib.brotliDecompressSync(bytes) : zlib.gunzipSync(bytes);
  } catch (error) {
    throw new Error('Failed to decompress ' + name + ' (' + chunks.length + ' chunk(s), ' + encoded.length + ' base64 characters): ' + String(error?.message || error));
  }
}
function read(relativePath) { return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8'); }
function write(relativePath, content) { fs.writeFileSync(path.join(projectRoot, relativePath), content); }
function replaceOnce(source, before, after, label) {
  if (source.includes(after)) return source;
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ': expected one insertion anchor, found ' + count);
  return source.replace(before, after);
}

const assets = [
  ['site-control-panel.js.gz.b64', 'public/site-control-panel.js'],
  ['control-panel.css.gz.b64', 'src/styles/control-panel.css'],
  ['health-check.js.br.b64', 'public/runtime/diagnostics/health-check.js'],
  ['service-worker-current.js.gz.b64', 'public/service-worker-current.js'],
];
const rawAssets = new Map();
for (const [payload, destination] of assets) {
  const bytes = decodeAsset(payload);
  fs.mkdirSync(path.dirname(path.join(projectRoot, destination)), { recursive: true });
  fs.writeFileSync(path.join(projectRoot, destination), bytes);
  rawAssets.set(destination, bytes);
}


const healthAssetPath = 'public/runtime/diagnostics/health-check.js';
const originalHealthBytes = rawAssets.get(healthAssetPath);
let healthSource = originalHealthBytes.toString('utf8');
const rollbackBefore = [
  "          const tx = db.transaction('probe', 'readwrite');",
  "          const completion = new Promise((resolve, reject) => {",
  "            tx.onabort = () => resolve('aborted');",
  "            tx.onerror = () => reject(tx.error || new Error('Rollback transaction failed.'));",
  "            tx.oncomplete = () => resolve('committed');",
  "          });",
].join(String.fromCharCode(10));
const rollbackAfter = [
  "          const tx = db.transaction('probe', 'readwrite');",
  "          let unexpectedError = null;",
  "          const completion = new Promise((resolve, reject) => {",
  "            tx.onabort = () => {",
  "              if (unexpectedError) reject(unexpectedError);",
  "              else resolve('aborted');",
  "            };",
  "            // Explicit abort rejects the queued IDBRequest with AbortError. That",
  "            // error bubbles to the transaction and is expected for this canary.",
  "            tx.onerror = event => {",
  "              const error = event?.target?.error || tx.error;",
  "              if (error && error.name !== 'AbortError') unexpectedError = error;",
  "            };",
  "            tx.oncomplete = () => resolve('committed');",
  "          });",
].join(String.fromCharCode(10));
if (healthSource.includes(rollbackBefore)) {
  healthSource = healthSource.replace(rollbackBefore, rollbackAfter);
  console.log('Patched IndexedDB rollback canary: expected AbortError is no longer treated as a failure.');
} else if (healthSource.includes(rollbackAfter)) {
  console.log('IndexedDB rollback canary patch is already present.');
} else {
  throw new Error('Could not locate the exact IndexedDB rollback canary in the restored Health Check source.');
}

const rollbackReadBefore = "          const value = await idbRequest(db.transaction('probe', 'readonly').objectStore('probe').get('sample'));";
const rollbackReadAfter = [
  "          const readTx = db.transaction('probe', 'readonly');",
  "          const readCompletion = new Promise((resolve, reject) => {",
  "            readTx.oncomplete = () => resolve();",
  "            readTx.onabort = () => reject(readTx.error || new Error('Rollback verification read aborted.'));",
  "            readTx.onerror = () => reject(readTx.error || new Error('Rollback verification read failed.'));",
  "          });",
  "          const value = await idbRequest(readTx.objectStore('probe').get('sample'));",
  "          await withTimeout(readCompletion, 2500, 'IndexedDB rollback verification read');",
].join(String.fromCharCode(10));
if (healthSource.includes(rollbackReadBefore)) {
  healthSource = healthSource.replace(rollbackReadBefore, rollbackReadAfter);
  console.log('Added an explicit wait for the rollback verification read transaction to complete before cleanup.');
} else if (healthSource.includes(rollbackReadAfter)) {
  console.log('Rollback verification read completion wait is already present.');
} else {
  throw new Error('Could not locate the rollback verification read request in Health Check source.');
}
const cardinalityMarker = 'CURIOID_APP_MANIFEST_CARDINALITY_DYNAMIC_V1';
if (!healthSource.includes(cardinalityMarker)) {
  const cardinalityLabel = 'App manifest catalogue cardinality';
  const labelIndex = healthSource.indexOf(cardinalityLabel);
  if (labelIndex < 0) throw new Error('The App manifest catalogue cardinality diagnostic was not found in the restored Health Check.');
  const runStart = healthSource.lastIndexOf('await run(', labelIndex);
  const closeStart = healthSource.indexOf("\n      }, '", labelIndex);
  if (runStart < 0 || closeStart < 0) throw new Error('Could not isolate the App manifest catalogue cardinality diagnostic block.');
  const closeMatch = healthSource.slice(closeStart).match(/^\n\s*\},\s*(['"])(.*?)\1\);/);
  if (!closeMatch) throw new Error('Could not identify the original catalogue diagnostic group closing marker.');
  const oldEnd = closeStart + closeMatch[0].length;
  const groupName = closeMatch[2];
  const dynamicCheck = [
    "      await run('App manifest catalogue cardinality', async () => {",
    "        /* " + cardinalityMarker + " */",
    "        const manifestUrl = new URL('app-thumbnails/manifest.json', deployment);",
    "        let response;",
    "        try {",
    "          response = await fetch(manifestUrl, { method:'GET', cache:'no-store', credentials:'same-origin', headers:{Accept:'application/json'}, signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
    "        } catch (error) {",
    "          return { ok:false, warning:true, detail:'App manifest request was inconclusive: ' + safeError(error) };",
    "        }",
    "        if (!response.ok) return { ok:false, warning:true, detail:'App manifest returned HTTP ' + response.status + '; catalogue cardinality could not be verified.' };",
    "        let manifest;",
    "        try { manifest = await response.json(); } catch (error) {",
    "          return { ok:false, warning:true, detail:'App manifest JSON could not be parsed: ' + safeError(error) };",
    "        }",
    "        if (!Array.isArray(manifest)) return { ok:false, warning:true, detail:'App manifest is not a JSON array.' };",
    "        const ids = manifest.map(item => typeof item?.id === 'string' ? item.id.trim() : '').filter(Boolean);",
    "        const uniqueIds = new Set(ids);",
    "        const cardIds = [...new Set([...document.querySelectorAll('[data-experience-card][data-experience-id]')].map(node => (node.getAttribute('data-experience-id') || '').trim()).filter(Boolean))];",
    "        const virtualIds = Array.isArray(window.__CURIOID_VIRTUAL_CATALOGUE_IDS__) ? [...new Set(window.__CURIOID_VIRTUAL_CATALOGUE_IDS__.filter(id => typeof id === 'string' && id.trim()))] : [];",
    "        const discoverableIds = [...new Set([...cardIds, ...virtualIds])];",
    "        const countAttribute = Number(document.querySelector('[data-catalogue-count]')?.getAttribute('data-catalogue-count') || 0);",
    "        const expected = discoverableIds.length ? discoverableIds.length : (countAttribute > 0 ? countAttribute : uniqueIds.size);",
    "        const duplicateIds = ids.length - uniqueIds.size;",
    "        const missingIds = discoverableIds.filter(id => !uniqueIds.has(id));",
    "        const extraIds = discoverableIds.length ? ids.filter(id => !discoverableIds.includes(id)) : [];",
    "        const ok = manifest.length > 0 && manifest.length === expected && duplicateIds === 0 && missingIds.length === 0 && extraIds.length === 0;",
    "        const details = 'Expected ' + expected + ' canonical experiences; manifest contains ' + manifest.length + ' entries (' + uniqueIds.size + ' unique IDs). ' + duplicateIds + ' duplicate ID(s), ' + missingIds.length + ' missing discoverable ID(s), ' + extraIds.length + ' unexpected manifest ID(s); ' + virtualIds.length + ' intentional virtual result(s) included.';",
    "        window.__CURIOID_HEALTH_V2_MANIFEST_CARDINALITY = { expected, entries:manifest.length, unique:uniqueIds.size, duplicateIds, missingIds, extraIds };",
    "        return { ok, warning:!ok, detail:details };",
    "      }, '" + groupName + "');"
  ].join(String.fromCharCode(10));
  healthSource = healthSource.slice(0, runStart) + dynamicCheck + healthSource.slice(oldEnd);
  console.log('Replaced the fixed catalogue cardinality diagnostic with manifest/card-ID reconciliation.');
} else {
  console.log('Manifest-derived catalogue cardinality diagnostic is already present.');
}
const cardinalityCheckAt = healthSource.indexOf(cardinalityMarker);
if (cardinalityCheckAt < 0 || !healthSource.includes('const duplicateIds = ids.length - uniqueIds.size;')) {
  throw new Error('Dynamic catalogue cardinality diagnostic integrity check failed.');
}

const patchedHealthBytes = Buffer.from(healthSource, 'utf8');
rawAssets.set(healthAssetPath, patchedHealthBytes);
write(healthAssetPath, healthSource);

const panelAssetPath = 'public/site-control-panel.js';
let patchedPanelSource = rawAssets.get(panelAssetPath).toString('utf8');

// The Panel's original close handler reopened Settings in Expert mode to return
// focus to its opener. That left two overlay surfaces open after dismissal.
// Always leave Settings closed and restore focus to its summary instead.
const panelCloseBefore = [
  "  dialog.addEventListener('close', () => {",
  "    if (!openButton.hidden && advancedMode()) {",
  "      if (settingsMenu) settingsMenu.open = true;",
  "      openButton.focus({ preventScroll: true });",
  "    } else settingsSummary?.focus({ preventScroll: true });",
  "  });",
].join(String.fromCharCode(10));
const panelCloseAfter = [
  "  dialog.addEventListener('close', () => {",
  "    if (settingsMenu) settingsMenu.open = false;",
  "    settingsSummary?.focus({ preventScroll: true });",
  "  });",
].join(String.fromCharCode(10));
if (patchedPanelSource.includes(panelCloseBefore)) {
  if (patchedPanelSource.split(panelCloseBefore).length - 1 !== 1) throw new Error('Control Panel close handler is ambiguous.');
  patchedPanelSource = patchedPanelSource.replace(panelCloseBefore, panelCloseAfter);
  console.log('Fixed Control Panel close handler: Settings stays closed and focus returns to its summary.');
} else if (!patchedPanelSource.includes(panelCloseAfter)) {
  throw new Error('Could not locate the original Settings-reopening Control Panel close handler.');
}

// Keep diagnostics recovery independent of the lazy Health Check module itself.
const healthLoadFallbackMarker = 'CURIOID_HEALTH_CHECK_LOAD_FALLBACK_V1';
if (!patchedPanelSource.includes(healthLoadFallbackMarker)) {
  patchedPanelSource += String.raw`
;(() => {
  const marker = 'CURIOID_HEALTH_CHECK_LOAD_FALLBACK_V1';
  document.addEventListener('error', (event) => {
    const script = event.target;
    if (!(script instanceof HTMLScriptElement)) return;
    let scriptPath = '';
    try { scriptPath = new URL(script.src).pathname; } catch { return; }
    if (!scriptPath.endsWith('/runtime/diagnostics/health-check.js')) return;
    queueMicrotask(() => {
      const panel = document.querySelector('#siteControlCenter');
      const state = panel?.querySelector('[data-health-state]');
      const status = panel?.querySelector('[data-health-status]');
      const download = panel?.querySelector('[data-health-download]');
      if (state) {
        state.textContent = 'UNAVAILABLE';
        state.dataset.state = 'error';
      }
      if (status) {
        status.textContent = 'Diagnostics could not start because the Health Check module could not be loaded from the current deployment. The standalone fallback report is available below.';
      }
      if (!download) return;
      const scriptUrl = (() => {
        try {
          const url = new URL(script.src);
          return url.origin + url.pathname;
        } catch { return 'unavailable'; }
      })();
      const technicalDetails = [
        'CURIOID HEALTH CHECK MODULE FAILURE',
        'The Site Control Panel loaded, but the lazy Health Check module did not.',
        '',
        'FULL TECHNICAL DETAILS',
        'Failure: Health Check module could not be loaded.',
        'Script: ' + scriptUrl,
        'Document: ' + location.origin + location.pathname,
        'Online: ' + String(navigator.onLine),
        'Service worker controller: ' + (navigator.serviceWorker?.controller?.scriptURL || 'none'),
        'Observed at: ' + new Date().toISOString(),
        'This report records the browser-visible failure. It does not infer an HTTP response code from a script error event.',
        '',
        'PRIVACY',
        'This report is generated locally in your browser. It contains the page and asset paths above, not your saved project contents, passwords, form entries or browsing history.',
        'Review the report before sharing it.'
      ].join(String.fromCharCode(10));
      try {
        const previousUrl = download.getAttribute('href') || '';
        if (previousUrl.startsWith('blob:')) URL.revokeObjectURL(previousUrl);
      } catch { }
      download.href = URL.createObjectURL(new Blob([technicalDetails], { type: 'text/plain;charset=utf-8' }));
      download.download = 'curioid-health-report.txt';
      download.hidden = false;
      download.style.display = 'inline-flex';
      download.removeAttribute('aria-hidden');
      download.setAttribute('aria-label', 'Download health report');
      download.textContent = 'Download health report';
      download.dataset.fallback = marker;
    });
  }, true);
})();
`;
}
// The homepage contains 58 visible cards, while the canonical manifest also includes
// query-addressed experiences such as Sandbox. Keep the Control Panel count manifest-driven.
const catalogueCountMarker = 'CURIOID_CONTROL_PANEL_MANIFEST_COUNT_V1';
if (!patchedPanelSource.includes(catalogueCountMarker)) {
  const countBefore = [
    "    const appCount = new Set(Array.from(document.querySelectorAll('[data-experience-card]')).map(card => card.dataset.experienceId).filter(Boolean)).size;",
    "    const appCountNode = dialog.querySelector('[data-control-app-count]');",
    "    const aboutRelease = dialog.querySelector('[data-control-about-release]');",
    "    const aboutOrigin = dialog.querySelector('[data-control-about-origin]');",
    "    const releaseNode = dialog.querySelector('[data-control-release]');",
    "    if (appCountNode) appCountNode.textContent = String(appCount || 'Unavailable');",
    "    if (aboutRelease) aboutRelease.textContent = release;",
    "    if (releaseNode) releaseNode.textContent = release;",
    "    if (aboutOrigin) aboutOrigin.textContent = `\${location.origin} · \${window.isSecureContext ? 'Secure' : 'Not secure'}`;",
  ].join(String.fromCharCode(10));
  const countAfter = [
    "    const appCountNode = dialog.querySelector('[data-control-app-count]');",
    "    const aboutRelease = dialog.querySelector('[data-control-about-release]');",
    "    const aboutOrigin = dialog.querySelector('[data-control-about-origin]');",
    "    const releaseNode = dialog.querySelector('[data-control-release]');",
    "    const cardCount = new Set(Array.from(document.querySelectorAll('[data-experience-card]')).map(card => card.dataset.experienceId).filter(Boolean)).size;",
    "    if (appCountNode) {",
    "      appCountNode.textContent = String(cardCount || 'Unavailable');",
    "      appCountNode.dataset.catalogueCountSource = 'homepage-fallback';",
    "    }",
    "    // CURIOID_CONTROL_PANEL_MANIFEST_COUNT_V1: the manifest is authoritative, including query-addressed experiences.",
    "    if (appCountNode && !appCountNode.dataset.catalogueCountRefresh) {",
    "      appCountNode.dataset.catalogueCountRefresh = 'pending';",
    "      fetch(new URL('/app-thumbnails/manifest.json', location.origin), { method:'GET', cache:'no-store', credentials:'same-origin', headers:{Accept:'application/json'}, signal:AbortSignal.timeout(8000) })",
    "        .then(response => { if (!response.ok) throw new Error('Catalogue manifest returned HTTP ' + response.status); return response.json(); })",
    "        .then(rows => {",
    "          if (!Array.isArray(rows) || !rows.length) throw new Error('Catalogue manifest is empty or invalid.');",
    "          const ids = rows.map(row => typeof row?.id === 'string' ? row.id.trim() : '').filter(Boolean);",
    "          const uniqueIds = new Set(ids);",
    "          if (uniqueIds.size !== rows.length) throw new Error('Catalogue manifest contains duplicate or invalid experience IDs.');",
    "          if (appCountNode.isConnected) { appCountNode.textContent = String(uniqueIds.size); appCountNode.dataset.catalogueCountSource = 'manifest'; appCountNode.dataset.catalogueCountRefresh = 'complete'; }",
    "        })",
    "        .catch(() => { if (appCountNode.isConnected) { appCountNode.dataset.catalogueCountSource = 'homepage-fallback'; appCountNode.dataset.catalogueCountRefresh = 'unavailable'; } });",
    "    }",
    "    if (aboutRelease) aboutRelease.textContent = release;",
    "    if (releaseNode) releaseNode.textContent = release;",
    "    if (aboutOrigin) aboutOrigin.textContent = `\${location.origin} · \${window.isSecureContext ? 'Secure' : 'Not secure'}`;",
  ].join(String.fromCharCode(10));
  if (patchedPanelSource.includes(countBefore)) {
    patchedPanelSource = patchedPanelSource.replace(countBefore, countAfter);
    console.log('Control Panel catalogue count now resolves from the canonical manifest, including query-addressed apps.');
  } else {
    throw new Error('Could not locate the exact Control Panel app-count block for manifest-based reconciliation.');
  }
}
const favouriteLimitBefore = "const clean = value => Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string'))].slice(0, 58) : [];";
const favouriteLimitAfter = "const clean = value => Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string'))] : [];";
if (patchedPanelSource.includes(favouriteLimitBefore)) {
  patchedPanelSource = patchedPanelSource.replace(favouriteLimitBefore, favouriteLimitAfter);
  console.log('Removed the obsolete 58-item cap from the Control Panel personal library.');
} else if (!patchedPanelSource.includes(favouriteLimitAfter)) {
  throw new Error('Could not locate the Control Panel personal-library limit for removal.');
}
const previousHealthSri = 'sha384-' + createHash('sha384').update(originalHealthBytes).digest('base64');
const updatedHealthSri = 'sha384-' + createHash('sha384').update(patchedHealthBytes).digest('base64');
if (patchedPanelSource.includes(previousHealthSri)) {
  patchedPanelSource = patchedPanelSource.replace(previousHealthSri, updatedHealthSri);
} else if (!patchedPanelSource.includes(updatedHealthSri)) {
  throw new Error('Site Control Panel loader does not contain the expected prior Health Check SRI pin.');
}
if (!patchedPanelSource.includes(panelCloseAfter) || patchedPanelSource.includes(panelCloseBefore)) {
  throw new Error('Control Panel close handler must leave Settings closed and return focus to its summary.');
}
console.log('Verified Panel dismissal does not reopen Settings.');
const patchedPanelBytes = Buffer.from(patchedPanelSource, 'utf8');
rawAssets.set(panelAssetPath, patchedPanelBytes);
write(panelAssetPath, patchedPanelSource);
console.log('Updated Health Check SRI pin in the lazy loader.');

let homepage = read('src/pages/index.astro');
homepage = replaceOnce(
  homepage,
  "import SiteLayout from '../layouts/SiteLayout.astro';",
  "import SiteLayout from '../layouts/SiteLayout.astro';" + String.fromCharCode(10) + "import '../styles/control-panel.css';",
  'Homepage control-panel stylesheet import'
);

const settingsAnchor = '            <button type="button" class="settings-quick-guide-button"';
const buttonMarkup = decodeAsset('control-panel-button.astro.gz.b64').toString('utf8');
homepage = replaceOnce(homepage, settingsAnchor, buttonMarkup + settingsAnchor, 'Expert-only Settings entry');

const dialogMarker = '      <div hidden aria-hidden="true" id="random-app-targets">';
let dialogMarkup = decodeAsset('control-panel-dialog.astro.gz.b64').toString('utf8');
const oldHealthReportLabel = 'Download TXT report';
if (dialogMarkup.split(oldHealthReportLabel).length === 2) {
  dialogMarkup = dialogMarkup.replace(oldHealthReportLabel, 'Download health report');
} else if (!dialogMarkup.includes('Download health report')) {
  throw new Error('The diagnostics report download label could not be updated in the Control Panel dialog.');
}
homepage = replaceOnce(homepage, dialogMarker, dialogMarkup + String.fromCharCode(10) + dialogMarker, '11-section Site Control Panel dialog');

const panelBytes = rawAssets.get('public/site-control-panel.js');
const panelSri = 'sha384-' + createHash('sha384').update(panelBytes).digest('base64');
const panelMeta = '      <script is:inline type="application/json" data-curioid-panel-bootstrap src={`' + '${base}' + 'site-control-panel.js`} data-panel-sri="' + panelSri + '"></script>';
const panelBootstrapBody = [
  "(() => {",
  "  const marker = 'CURIOID_LAZY_CONTROL_PANEL_LOADER_V1';",
  "  if (window.__CURIOID_LAZY_CONTROL_PANEL_LOADER_V1__) return;",
  "  Object.defineProperty(window, '__CURIOID_LAZY_CONTROL_PANEL_LOADER_V1__', { value: true });",
  "  const metadata = document.querySelector('script[data-curioid-panel-bootstrap]');",
  "  const button = document.querySelector('#open-site-control');",
  "  const modeToggle = document.querySelector('#homepage-settings-mode-toggle');",
  "  let loadPromise = null;",
  "  let loaded = false;",
  "  function reportFailure(error) {",
  "    let notice = document.querySelector('[data-control-panel-load-error]');",
  "    if (!notice && button) {",
  "      notice = document.createElement('p');",
  "      notice.className = 'settings-data-note';",
  "      notice.setAttribute('role', 'alert');",
  "      notice.dataset.controlPanelLoadError = 'true';",
  "      button.insertAdjacentElement('afterend', notice);",
  "    }",
  "    if (notice) notice.textContent = 'The Site Control Panel could not load. Check your connection and try again.';",
  "    console.warn('CURIOID Site Control Panel load failed:', error);",
  "  }",
  "  function loadPanel() {",
  "    if (loaded) return Promise.resolve();",
  "    if (loadPromise) return loadPromise;",
  "    const source = metadata?.getAttribute('src') || 'site-control-panel.js';",
  "    const integrity = metadata?.dataset.panelSri || '';",
  "    if (!integrity.startsWith('sha384-')) return Promise.reject(new Error('The Site Control Panel integrity pin is missing.'));",
  "    loadPromise = new Promise((resolve, reject) => {",
  "      const script = document.createElement('script');",
  "      script.type = 'module';",
  "      script.src = new URL(source, location.href).href;",
  "      script.integrity = integrity;",
  "      script.crossOrigin = 'anonymous';",
  "      script.dataset.curioidPanelModule = 'true';",
  "      script.addEventListener('load', () => { loaded = true; script.dataset.curioidPanelReady = 'true'; resolve(); }, { once: true });",
  "      script.addEventListener('error', () => { script.remove(); loadPromise = null; reject(new Error('SRI-verified Site Control Panel module request failed.')); }, { once: true });",
  "      document.head.append(script);",
  "    });",
  "    return loadPromise;",
  "  }",
  "  button?.addEventListener('pointerenter', () => { loadPanel().catch(reportFailure); }, { once: true });",
  "  button?.addEventListener('focus', () => { loadPanel().catch(reportFailure); }, { once: true });",
  "  button?.addEventListener('click', event => { if (loaded) return; event.preventDefault(); event.stopImmediatePropagation(); loadPanel().then(() => button.click()).catch(reportFailure); }, true);",
  "  modeToggle?.addEventListener('click', () => { requestAnimationFrame(() => { if (modeToggle.getAttribute('aria-checked') === 'true') loadPanel().catch(reportFailure); }); });",
  "})();"
].join(String.fromCharCode(10));
const panelBootstrap = '      <script is:inline>' + String.fromCharCode(10) + panelBootstrapBody + String.fromCharCode(10) + '      </script>' + String.fromCharCode(10);
const panelScriptOpen = panelBootstrap.indexOf('>');
const panelScriptClose = panelBootstrap.indexOf('</script>', panelScriptOpen);
if (panelScriptOpen < 0 || panelScriptClose < 0) throw new Error('Generated Control Panel inline bootstrap script tags are malformed.');
const panelBootstrapHtmlText = panelBootstrap.slice(panelScriptOpen + 1, panelScriptClose);
const panelBootstrapHash = "'sha256-" + createHash('sha256').update(panelBootstrapHtmlText, 'utf8').digest('base64') + "'";
for (const policyPath of ['public/_headers', 'src/layouts/SiteLayout.astro']) {
  let policySource = read(policyPath);
  const scriptDirective = policySource.match(/script-src 'self'[^;]*;/);
  if (!scriptDirective) throw new Error('Parent Content-Security-Policy script-src directive is missing from ' + policyPath);
  const existingHashes = new Set(scriptDirective[0].match(/'sha256-[^']+'/g) || []);
  if (!existingHashes.has(panelBootstrapHash)) {
    policySource = policySource.replace(
      scriptDirective[0],
      scriptDirective[0].replace(/;$/, ' ' + panelBootstrapHash + ';')
    );
    write(policyPath, policySource);
  }
  if (!policySource.includes(panelBootstrapHash)) {
    throw new Error('Exact generated Control Panel bootstrap text hash was not retained in ' + policyPath);
  }
}
console.log('Pinned exact generated Control Panel inline script text SHA-256 in global response and document CSP: ' + panelBootstrapHash);
const panelScript = panelMeta + String.fromCharCode(10) + panelBootstrap;
const footerMarker = '      <footer class="site-footer"';
homepage = replaceOnce(homepage, footerMarker, panelScript + footerMarker, 'SRI-pinned Site Control Panel loader');
write('src/pages/index.astro', homepage);

const worker = rawAssets.get('public/service-worker-current.js').toString('utf8');
for (const required of [
  "SCOPE_PATH + 'site-control-panel.js'",
  "SCOPE_PATH + 'runtime/diagnostics/health-check.js'",
]) {
  if (!worker.includes(required)) throw new Error('Offline shell does not pre-cache required diagnostic asset: ' + required);
}
const health = rawAssets.get('public/runtime/diagnostics/health-check.js');
const expectedHealthSri = 'sha384-' + createHash('sha384').update(health).digest('base64');
const panelSource = panelBytes.toString('utf8');
if (!panelSource.includes(expectedHealthSri)) throw new Error('Health Check loader integrity does not match the deployed health-check.js bytes.');

const sectionIds = [...homepage.matchAll(/data-control-jump="([^"]+)"/g)].map(match => match[1]);
if (sectionIds.length !== 11 || new Set(sectionIds).size !== 11) throw new Error('Expected exactly 11 unique Control Panel sections; found ' + sectionIds.length + '.');
if (!homepage.includes('id="open-site-control" data-advanced-section hidden')) throw new Error('Control Panel entry is not hidden by default for Basic mode.');
if (!homepage.includes('id="siteControlCenter"')) throw new Error('Site Control Panel dialog is missing.');
if (!homepage.includes('data-panel-sri="' + panelSri + '"') || !homepage.includes('CURIOID_LAZY_CONTROL_PANEL_LOADER_V1')) throw new Error('Lazy Control Panel loader is not pinned to its exact source bytes.');
if (!panelSource.includes("script.integrity = '" + expectedHealthSri + "'")) throw new Error('Health Check module is not pinned to its exact source bytes.');

console.log('Site Control Panel overlay applied: 11 sections, Expert-only entry, lazy Health Check, exact SRI and offline shell assets.');
