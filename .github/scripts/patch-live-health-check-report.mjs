#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const homepagePath = path.join(dist, 'index.html');
const healthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
const panelPath = path.join(dist, 'site-control-panel.js');

for (const file of [homepagePath, healthPath, panelPath]) {
  try { await fs.access(file); } catch { throw new Error('Required production file is missing: ' + file); }
}
const sri = (bytes, algorithm='sha384') => algorithm + '-' + createHash(algorithm).update(bytes).digest('base64');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

let homepage = await fs.readFile(homepagePath, 'utf8');
const allButtonPattern = /<button\b(?=[^>]*\bid=["']all-experiences["'])[^>]*>/i;
const allButtonMatch = homepage.match(allButtonPattern);
if (!allButtonMatch) throw new Error('Static ALL shortcut is missing from the built homepage.');
if (!/id=["']catalogue["']/i.test(homepage)) throw new Error('The catalogue target #catalogue is missing from the built homepage.');
const currentButton = allButtonMatch[0];
const ariaMatch = currentButton.match(/\baria-controls\s*=\s*(["'])(.*?)\1/i);
let nextButton;
if (!ariaMatch) {
  nextButton = currentButton.replace(/>$/, ' aria-controls="catalogue">');
} else if (ariaMatch[2] !== 'catalogue') {
  nextButton = currentButton.replace(ariaMatch[0], 'aria-controls="catalogue"');
} else {
  nextButton = currentButton;
}
if (nextButton !== currentButton) {
  homepage = homepage.replace(currentButton, nextButton);
  await fs.writeFile(homepagePath, homepage, 'utf8');
}
const verifiedButton = homepage.match(allButtonPattern)?.[0] || '';
if (!/aria-controls=["']catalogue["']/i.test(verifiedButton)) throw new Error('ALL shortcut is not connected to the catalogue target after patching.');
console.log('ALL shortcut is connected to #catalogue with aria-controls.');

let health = await fs.readFile(healthPath, 'utf8');

// CURIOID_SAFE_FETCH_RETRY_V1: this function is hoisted, so early Health Check
// probes never touch a later const binding in the temporal dead zone.
const safeFetchMarker = 'CURIOID_SAFE_FETCH_RETRY_V1';
const safeFetchPatch = [
  '// ' + safeFetchMarker,
  'async function curioidSafeFetch(url, attempts = 3, timeoutMs = 12000) {',
  '  let lastError = null;',
  '  for (let attempt = 0; attempt < attempts; attempt += 1) {',
  '    const controller = new AbortController();',
  '    const timer = setTimeout(() => controller.abort(), timeoutMs);',
  '    try {',
  "      const response = await fetch(url, { method:'GET', cache:attempt ? 'reload' : 'no-store', credentials:'same-origin', redirect:'follow', signal:controller.signal });",
  '      if (response.ok || (response.status < 500 && response.status !== 429) || attempt + 1 >= attempts) return { response, attempts:attempt + 1, error:null };',
  '      try { await response.body?.cancel(); } catch { }',
  '    } catch (error) {',
  "      lastError = String(error?.message || error);",
  '      if (attempt + 1 >= attempts) return { response:null, attempts:attempt + 1, error:lastError };',
  '    } finally { clearTimeout(timer); }',
  '    await new Promise(resolve => setTimeout(resolve, 180 * (attempt + 1)));',
  '  }',
  "  return { response:null, attempts, error:lastError || 'Request failed.' };",
  '}',
  '',
].join(String.fromCharCode(10));
if (!health.includes(safeFetchMarker)) {
  health = safeFetchPatch + health;
} else if (!health.includes('async function curioidSafeFetch(')) {
  throw new Error('Retry helper marker exists but its hoisted function is missing.');
}
const prefixReaderMarker = 'CURIOID_RESPONSE_PREFIX_READER_V1';
const prefixReaderPatch = `/* ${prefixReaderMarker}: read a bounded HTML prefix, then cancel the stream. */
async function readResponsePrefix(response, maximumBytes = 262144) {
  const limit = Math.max(16384, Math.min(524288, Number(maximumBytes) || 262144));
  const reader = response?.body?.getReader?.();
  if (!reader) return (await response.text()).slice(0, limit);
  const chunks = [];
  let total = 0;
  try {
    while (total < limit) {
      const result = await reader.read();
      if (result.done || !result.value) break;
      const available = Math.min(result.value.byteLength, limit - total);
      chunks.push(result.value.subarray(0, available));
      total += available;
      if (available < result.value.byteLength) break;
    }
  } finally {
    try { await reader.cancel(); } catch { }
    try { reader.releaseLock(); } catch { }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}`;
if (!health.includes(prefixReaderMarker)) {
  health = prefixReaderPatch + String.fromCharCode(10) + health;
} else if (!health.includes('async function readResponsePrefix(')) {
  throw new Error('Bounded response-prefix reader marker exists without its implementation.');
}

const headerStart = health.indexOf("await run('Homepage response headers'");
const headerEndToken = "}, 'Security');";
const headerEnd = health.indexOf(headerEndToken, headerStart);
if (headerStart < 0 || headerEnd < 0) throw new Error('Health Check homepage-header diagnostic was not found.');
let headerBlock = health.slice(headerStart, headerEnd + headerEndToken.length);
const rangeHeader = "headers: { Range: 'bytes=0-0' },";
const rangeCount = headerBlock.split(rangeHeader).length - 1;
if (rangeCount === 1) {
  headerBlock = headerBlock.replace(rangeHeader, '');
} else if (rangeCount !== 0 || !headerBlock.includes('CURIOID_HEADER_PROBE_NO_RANGE_V1')) {
  throw new Error('Expected exactly one one-byte Range header in the homepage diagnostic; found ' + rangeCount + '.');
}
if (!headerBlock.includes('fetch(location.href,') || !headerBlock.includes("method: 'GET'") || headerBlock.includes("method: 'HEAD'")) {
  throw new Error('Homepage security-header probe must use a same-origin GET request.');
}
if (!headerBlock.includes('CURIOID_HEADER_PROBE_NO_RANGE_V1')) {
  headerBlock = headerBlock.replace("await run('Homepage response headers', async () => {",
    "await run('Homepage response headers', async () => {\n        // CURIOID_HEADER_PROBE_NO_RANGE_V1: avoid unreliable one-byte Range probes; read one streamed byte then cancel.");
}
health = health.slice(0, headerStart) + headerBlock + health.slice(headerEnd + headerEndToken.length);
// CURIOID_OFFLINE_UPDATE_CURRENT_RELEASE_V1: explicitly fetch and register the
// current release worker URL. Never unregister the existing worker or clear user
// storage; a new worker may wait for a normal reload while existing tabs finish.
const offlineRefreshMarker = 'CURIOID_OFFLINE_UPDATE_CURRENT_RELEASE_V1';
if (!health.includes(offlineRefreshMarker)) {
  const oldOfflineRefresh = `    async function refreshOfflineUpdates() {
      for (const button of repairButtons) { button.disabled = true; button.textContent = 'Checking updates…'; }
      try {
        if (!('serviceWorker' in navigator)) throw new Error('Service Workers are not available in this browser context.');
        const registration = await getScopedServiceWorkerRegistration(baseUrl());
        if (!registration) throw new Error('No current CURIOID service-worker registration was found.');
        await registration.update();
        const waiting = Boolean(registration.waiting);
        const detail = waiting
          ? 'A new offline shell is waiting. It has not been activated. Reload normally when you are ready; other open tabs and saved data are not changed.'
          : 'The registered offline shell was checked. No waiting update is currently available. No update was activated and no reload was triggered.';
        addRow([], 'Offline shell update check', { ok: true, warning: waiting, detail, group: 'Offline' });
        setStatus(detail);
        if (state) { state.textContent = waiting ? 'UPDATE WAITING' : 'CURRENT'; state.dataset.state = waiting ? 'warning' : 'healthy'; }
      } catch (error) {
        const detail = safeError(error);
        addRow([], 'Offline shell update check', { ok: false, warning: true, detail, group: 'Offline' });
        setStatus(\`Offline update check could not complete: \${detail}. Saved data was not changed.\`);
        setState('WARNINGS');
      } finally {
        for (const button of repairButtons) { button.disabled = false; button.textContent = 'Check offline updates'; }
      }
    }`;
  const newOfflineRefresh = `    async function refreshOfflineUpdates() {\n      // CURIOID_OFFLINE_UPDATE_CURRENT_RELEASE_V1
      for (const button of repairButtons) { button.disabled = true; button.textContent = 'Checking updates…'; }
      try {
        if (!('serviceWorker' in navigator)) throw new Error('Service Workers are not available in this browser context.');
        const scopeUrl = new URL(baseUrl(), location.href);
        if (scopeUrl.origin !== location.origin) throw new Error('The offline update scope is not same-origin.');
        if (!scopeUrl.pathname.endsWith('/')) scopeUrl.pathname += '/';
        const expectedScope = scopeUrl.pathname;
        const markerUrl = new URL('curioid-release.json', scopeUrl);
        const markerResult = await curioidSafeFetch(markerUrl.href, 3, ROUTE_TIMEOUT_MS);
        if (!markerResult.response?.ok) {
          throw new Error('Current release marker could not be fetched after ' + markerResult.attempts + ' attempt(s): ' + (markerResult.error || ('HTTP ' + markerResult.response?.status)) + '.');
        }
        let releaseMarker;
        try { releaseMarker = await markerResult.response.json(); }
        catch { throw new Error('Current release marker did not contain valid JSON.'); }
        if (releaseMarker?.site !== 'CURIOID' || releaseMarker?.branch !== 'main' ||
            releaseMarker?.environment !== 'production' ||
            typeof releaseMarker?.version !== 'string' || !/^\\d+\\.\\d+\\.\\d+$/.test(releaseMarker.version) ||
            typeof releaseMarker?.commit !== 'string' || !/^[a-f0-9]{40,64}$/i.test(releaseMarker.commit)) {
          throw new Error('Current production release marker has an invalid site, branch, environment, version or commit.');
        }
        const release = 'v' + releaseMarker.version;
        const releaseKey = 'curioid-' + release;
        const workerUrl = new URL('service-worker-current.js', scopeUrl);
        workerUrl.searchParams.set('release', releaseKey);

        // Probe the exact script URL before registration so hosting/CDN failures
        // are reported as HTTP/MIME/source diagnostics instead of an opaque SW error.
        const workerResponse = await fetch(workerUrl.href, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          redirect: 'follow',
          signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
        });
        if (!workerResponse.ok) throw new Error('Current service-worker script returned HTTP ' + workerResponse.status + '.');
        const workerType = workerResponse.headers.get('content-type') || '';
        if (!/(?:javascript|ecmascript)/i.test(workerType)) {
          throw new Error('Current service-worker script has an unexpected Content-Type: ' + (workerType || 'missing') + '.');
        }
        const workerSource = await workerResponse.text();
        if (workerSource.length < 4096 || !workerSource.includes('SCOPE_PATH') ||
            !/addEventListener\\s*\\(\\s*['"]install['"]/.test(workerSource) ||
            !/addEventListener\\s*\\(\\s*['"]fetch['"]/.test(workerSource)) {
          throw new Error('Current service-worker response is incomplete or does not contain the expected install/fetch handlers.');
        }

        // register() uses the versioned URL and updateViaCache:none. Existing
        // cache/storage namespaces and app data are intentionally left untouched.
        const registration = await navigator.serviceWorker.register(workerUrl.href, {
          scope: expectedScope,
          updateViaCache: 'none',
        });
        if (registration.scope !== new URL(expectedScope, location.origin).href) {
          throw new Error('The browser registered an unexpected service-worker scope: ' + registration.scope);
        }
        const candidate = registration.installing || registration.waiting;
        if (candidate && candidate.state === 'installing') {
          await Promise.race([
            new Promise(resolve => {
              const onState = () => {
                if (candidate.state !== 'installing') {
                  candidate.removeEventListener('statechange', onState);
                  resolve();
                }
              };
              candidate.addEventListener('statechange', onState);
              onState();
            }),
            new Promise(resolve => setTimeout(resolve, 15000)),
          ]);
        }

        const waiting = Boolean(registration.waiting);
        const installed = Boolean(registration.installing || registration.waiting);
        const activeUrl = registration.active?.scriptURL || '';
        const activeRelease = (() => {
          try { return new URL(activeUrl).searchParams.get('release') || ''; } catch { return ''; }
        })();
        const activeIsCurrent = activeRelease === releaseKey;
        const detail = waiting
          ? 'The current offline shell (' + release + ') is downloaded and waiting. It has not been forced to activate. Reload normally when ready; other tabs and saved data are preserved.'
          : activeIsCurrent
            ? 'The current offline shell (' + release + ') is installed and active. Saved data and existing app caches were not changed.'
            : installed
              ? 'The current offline shell (' + release + ') is installing. Keep using the site; it can finish without clearing saved data.'
              : 'The current release script was fetched and registered, but the browser has not activated it yet. Existing site data was preserved.';
        addRow([], 'Offline shell update check', {
          ok: true,
          warning: !activeIsCurrent,
          detail: detail + ' Script HTTP 200; ' + workerType + '; ' + workerSource.length + ' bytes; active release=' + (activeRelease || 'older/not active') + '.',
          group: 'Offline',
        });
        setStatus(detail);
        if (state) {
          state.textContent = waiting ? 'UPDATE WAITING' : activeIsCurrent ? 'CURRENT' : 'INSTALLING';
          state.dataset.state = waiting || !activeIsCurrent ? 'warning' : 'healthy';
        }
      } catch (error) {
        const detail = safeError(error);
        addRow([], 'Offline shell update check', { ok: false, warning: true, detail, group: 'Offline' });
        setStatus('Offline update check could not complete: ' + detail + '. Saved data was not changed; existing app caches were preserved.');
        setState('WARNINGS');
      } finally {
        for (const button of repairButtons) { button.disabled = false; button.textContent = 'Check offline updates'; }
      }
    }`;
  if (health.split(oldOfflineRefresh).length !== 2) {
    throw new Error('Could not find exactly one original Offline update check function to repair.');
  }
  health = health.replace(oldOfflineRefresh, newOfflineRefresh);
} 
const offlineFunctionStart = health.indexOf('async function refreshOfflineUpdates()');
const offlineFunctionEnd = health.indexOf('    runButton?.addEventListener', offlineFunctionStart);
if (offlineFunctionStart < 0 || offlineFunctionEnd < 0) throw new Error('Offline update function could not be isolated for post-patch validation.');
const offlineFunction = health.slice(offlineFunctionStart, offlineFunctionEnd);
if (!offlineFunction.includes(offlineRefreshMarker) ||
    !offlineFunction.includes('navigator.serviceWorker.register(workerUrl.href') ||
    !offlineFunction.includes("cache: 'no-store'") ||
    offlineFunction.includes('registration.unregister()') ||
    offlineFunction.includes('caches.delete(')) {
  throw new Error('Current-release offline updater is missing required checks or contains a destructive operation.');
}

// Inspect the published current-release worker source rather than trying to
// refetch an obsolete script URL held by an older active registration.
// Inspect the published current-release worker source rather than trying to
// refetch an obsolete script URL held by an older active registration.
const cacheReviewMarker = 'CURIOID_CACHE_POLICY_INSPECT_CURRENT_RELEASE_V1';
const oldWorkerScriptPattern = /        const scriptUrl = registeredScriptUrl \|\| new URL\('service-worker-current\.js\?release=curioid-v[^']+', deployment\)\.href;/;
const newWorkerScriptAssignment = [
  "        // " + cacheReviewMarker + ": review the current release source, not a stale active URL.",
  "        const markerResult = await curioidSafeFetch(new URL('curioid-release.json', deployment).href, 3, ROUTE_TIMEOUT_MS);",
  "        if (!markerResult.response?.ok) return { ok:false, warning:true, detail:'Current production release marker could not be read for the service-worker policy review: ' + (markerResult.error || ('HTTP ' + markerResult.response?.status)) + '.' };",
  "        let releaseMarker;",
  "        try { releaseMarker = await markerResult.response.json(); } catch { return { ok:false, warning:true, detail:'Current production release marker JSON is invalid; service-worker policy review is inconclusive.' }; }",
  "        if (releaseMarker?.site !== 'CURIOID' || releaseMarker?.branch !== 'main' || releaseMarker?.environment !== 'production' || typeof releaseMarker?.version !== 'string' || !/^\\d+\\.\\d+\\.\\d+$/.test(releaseMarker.version)) return { ok:false, warning:true, detail:'Current production release marker is incomplete; service-worker policy review is inconclusive.' };",
  "        const currentRelease = 'v' + releaseMarker.version;",
  "        const currentWorkerUrl = new URL('service-worker-current.js', deployment);",
  "        currentWorkerUrl.searchParams.set('release', 'curioid-' + currentRelease);",
  "        const scriptUrl = currentWorkerUrl.href;",
].join(String.fromCharCode(10));
if (!health.includes(cacheReviewMarker)) {
  if (!oldWorkerScriptPattern.test(health)) throw new Error('Expected the cache-policy review to expose its stale active-worker fallback URL.');
  health = health.replace(oldWorkerScriptPattern, newWorkerScriptAssignment);
} else if (!health.includes("currentWorkerUrl.searchParams.set('release', 'curioid-' + currentRelease)")) {
  throw new Error('Existing current-release service-worker source review is incomplete.');
}
const sourceFetchOld = [
  "        const response = await fetch(url.href, { cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
  "        if (!response.ok) return { ok:false, warning:true, detail:'Worker source could not be inspected: HTTP ' + response.status + '.' };",
  "        const source = await response.text();",
].join(String.fromCharCode(10));
const sourceFetchNew = [
  "        const fetched = await curioidSafeFetch(url.href, 3, ROUTE_TIMEOUT_MS);",
  "        if (!fetched.response?.ok) return { ok:false, warning:true, detail:'Current worker source could not be inspected after ' + fetched.attempts + ' attempt(s): ' + (fetched.error || ('HTTP ' + fetched.response?.status)) + '. This is inconclusive transport evidence, not proof of an unsafe worker.' };",
  "        let source;",
  "        try { source = await fetched.response.text(); } catch (error) { return { ok:false, warning:true, detail:'Current worker source body could not be read: ' + String(error?.message || error) + '.' }; }",
].join(String.fromCharCode(10));
if (health.split(sourceFetchOld).length === 2) health = health.replace(sourceFetchOld, sourceFetchNew);
else if (!health.includes("const fetched = await curioidSafeFetch(url.href, 3, ROUTE_TIMEOUT_MS)")) {
  throw new Error('Could not upgrade the current service-worker source probe to retry-backed fetches.');
}

// Make stale-worker alignment a lifecycle warning rather than a destructive
// storage issue. The explicit update action above installs the current release.
const oldAlignment = 'return { ok: aligned, warning: !aligned && !mismatches.length, detail };';
const newAlignment = 'return { ok: aligned, warning: !aligned, detail };';
if (health.split(oldAlignment).length === 2) health = health.replace(oldAlignment, newAlignment);
else if (!health.includes(newAlignment)) throw new Error('Published release/service-worker alignment result could not be normalized.');

// Count only genuinely requested same-origin images with a currentSrc as broken.
// Lazy images that the browser has not requested yet are reported as deferred.
const oldVisibleImageAudit = [
  "      await run('Visible broken local images', () => {",
  "        const broken = [...document.images].filter(img => isRendered(img) && img.complete && img.naturalWidth === 0 && isSameSite(img.currentSrc || img.src));",
  "        return { ok: broken.length === 0, detail: \`\${broken.length} visible same-origin image(s) have completed with zero natural width.\` };",
  "      }, 'Assets');",
].join(String.fromCharCode(10));
const newVisibleImageAudit = [
  "      await run('Visible broken local images', () => {",
  "        /* CURIOID_HEALTH_LAZY_IMAGE_PROBE_V1 */",
  "        const visible = [...document.images].filter(isRendered);",
  "        const requestedNames = new Set(performance.getEntriesByType('resource').map(item => item.name));",
  "        const requested = visible.filter(img => { const current = String(img.currentSrc || img.src || '').trim(); return Boolean(current && requestedNames.has(current)); });",
  "        const broken = requested.filter(img => img.complete && img.naturalWidth === 0 && isSameSite(img.currentSrc || img.src));",
  "        const deferredLazy = visible.filter(img => img.loading === 'lazy' && !requestedNames.has(String(img.currentSrc || img.src || '').trim()));",
  "        const examples = broken.slice(0, 8).map(img => { try { return new URL(img.currentSrc || img.src).pathname; } catch { return 'unresolved image URL'; } });",
  "        window.__CURIOID_HEALTH_V2_LAZY_IMAGE_AUDIT = {visible:visible.length,requested:requested.length,broken:broken.length,deferredLazy:deferredLazy.length};",
  "        return { ok: broken.length === 0, warning: broken.length > 0, detail: requested.length + ' requested same-origin image(s) inspected; ' + broken.length + ' completed broken image(s); ' + deferredLazy.length + ' visible lazy image(s) deferred and not treated as broken.' + (examples.length ? ' Examples: ' + examples.join(', ') + '.' : ' No requested local image has a broken response.') };",
  "      }, 'Assets');",
].join(String.fromCharCode(10));
const visibleImagePattern = /await run\('Visible broken local images',[\s\S]*?\},\s*'Assets'\);/g;
const visibleImageMatches = [...health.matchAll(visibleImagePattern)];
if (visibleImageMatches.length === 1) {
  health = health.replace(visibleImagePattern, newVisibleImageAudit);
} else if (visibleImageMatches.length !== 0 ||
  !health.includes('CURIOID_HEALTH_LAZY_IMAGE_PROBE_V1') ||
  !health.includes('window.__CURIOID_HEALTH_V2_LAZY_IMAGE_AUDIT')) {
  throw new Error('Expected exactly one final Visible broken local images check or a previously patched check; found ' + visibleImageMatches.length + '.');
}

// Apply the same confirmed-image definition to the image decode/layout summary.
const newDecodeBroken = "const loadedBroken = images.filter(image => isRendered(image) && image.currentSrc && image.complete && image.naturalWidth === 0 && isSameSite(image.currentSrc));";
const oldDecodePattern = /const loadedBroken = images\.filter\([^;]+\);/g;
const oldDecodeMatches = [...health.matchAll(oldDecodePattern)];
if (oldDecodeMatches.length === 1) health = health.replace(oldDecodePattern, newDecodeBroken);
else if (oldDecodeMatches.length !== 0 || !health.includes(newDecodeBroken)) {
  throw new Error('Expected exactly one image decode broken-load filter or a previously patched filter; found ' + oldDecodeMatches.length + '.');
}

// Retry robots/sitemap reads. A transport exception is inconclusive; actual
// HTTP errors and invalid content remain actionable failures.
const oldRobotsFetch = [
  "        const [robotsResponse, sitemapResponse] = await Promise.all([",
  "          fetch(robotsUrl, { cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) }),",
  "          fetch(sitemapUrl, { cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) }),",
  "        ]);",
  "        if (!robotsResponse.ok || !sitemapResponse.ok) return { ok:false, warning:true, detail:'robots.txt HTTP ' + robotsResponse.status + '; sitemap.xml HTTP ' + sitemapResponse.status + '.' };",
  "        const robotsText = await robotsResponse.text();",
  "        const sitemapText = await sitemapResponse.text();",
].join(String.fromCharCode(10));
const newRobotsFetch = [
  "        const [robotsResult, sitemapResult] = await Promise.all([",
  "          curioidSafeFetch(robotsUrl.href, 3, ROUTE_TIMEOUT_MS),",
  "          curioidSafeFetch(sitemapUrl.href, 3, ROUTE_TIMEOUT_MS),",
  "        ]);",
  "        const robotsResponse = robotsResult.response;",
  "        const sitemapResponse = sitemapResult.response;",
  "        if (!robotsResponse || !sitemapResponse) return { ok:false, warning:true, detail:'robots.txt ' + (robotsResponse ? 'HTTP ' + robotsResponse.status : 'transport inconclusive after ' + robotsResult.attempts + ' attempt(s): ' + (robotsResult.error || 'network failure')) + '; sitemap.xml ' + (sitemapResponse ? 'HTTP ' + sitemapResponse.status : 'transport inconclusive after ' + sitemapResult.attempts + ' attempt(s): ' + (sitemapResult.error || 'network failure')) + '. No content-integrity conclusion was drawn.' };",
  "        if (!robotsResponse.ok || !sitemapResponse.ok) return { ok:false, detail:'robots.txt HTTP ' + robotsResponse.status + '; sitemap.xml HTTP ' + sitemapResponse.status + '.' };",
  "        let robotsText, sitemapText;",
  "        try { [robotsText, sitemapText] = await Promise.all([robotsResponse.text(), sitemapResponse.text()]); }",
  "        catch (error) { return { ok:false, warning:true, detail:'robots/sitemap response body read was inconclusive: ' + String(error?.message || error) + '.' }; }",
].join(String.fromCharCode(10));
if (health.split(oldRobotsFetch).length === 2) health = health.replace(oldRobotsFetch, newRobotsFetch);
else if (!health.includes('curioidSafeFetch(robotsUrl.href, 3, ROUTE_TIMEOUT_MS)')) throw new Error('Robots/sitemap checks could not be converted to retry-backed fetches.');

// Bound the 116-request catalogue audit and prevent a body-stream interruption
// from escaping the check as a generic thrown "Failed to fetch" issue.
health = health.replace(
  "const workers = Array.from({ length: 8 }, async () => {",
  "const workers = Array.from({ length: 5 }, async () => {",
);
health = health.replace(
  "const fetched = await curioidSafeFetch(task.url.href, 2, 5500);",
  "const fetched = await curioidSafeFetch(task.url.href, 3, 9000);",
);
const extendedRouteRead = [
  "              const body = new Uint8Array(await response.arrayBuffer());",
  "              const html = new TextDecoder().decode(body);",
].join(String.fromCharCode(10));
const boundedExtendedRouteRead = "              const html = await readResponsePrefix(response, 262144);";
if (health.split(extendedRouteRead).length === 2) {
  health = health.replace(extendedRouteRead, boundedExtendedRouteRead);
} else if (!health.includes(boundedExtendedRouteRead)) {
  throw new Error('The extended 58-app catalogue audit could not switch to bounded HTML reads.');
}

const oldCatalogueBody = [
  "            if (task.kind === 'route') {",
  "              if (!mime.includes('text/html')) { hardFailures.push(task.id + ' route: expected text/html, got ' + (mime || 'unknown MIME')); continue; }",
  "              const body = new Uint8Array(await response.arrayBuffer());",
  "              const html = new TextDecoder().decode(body);",
  "              if (!/<html(?:\\s|>)/i.test(html) || !/<title(?:\\s|>)/i.test(html)) hardFailures.push(task.id + ' route: HTML shell/title not found');",
  "              else routePassed += 1;",
  "            } else {",
  "              if (!mime.includes('image/webp')) { hardFailures.push(task.id + ' thumbnail: expected image/webp, got ' + (mime || 'unknown MIME')); continue; }",
  "              const body = new Uint8Array(await response.arrayBuffer());",
  "              const webp = body.length >= 12 && body[0] === 0x52 && body[1] === 0x49 && body[2] === 0x46 && body[3] === 0x46 && body[8] === 0x57 && body[9] === 0x45 && body[10] === 0x42 && body[11] === 0x50;",
  "              if (webp) thumbnailPassed += 1; else hardFailures.push(task.id + ' thumbnail: WebP RIFF signature is missing');",
  "            }",
].join(String.fromCharCode(10));
const newCatalogueBody = [
  "            if (task.kind === 'route') {",
  "              if (!mime.includes('text/html')) { hardFailures.push(task.id + ' route: expected text/html, got ' + (mime || 'unknown MIME')); continue; }",
  "              try {",
  "                const html = await readResponsePrefix(response, 262144);",
  "                if (!/<html(?:\\s|>)/i.test(html) || !/<title(?:\\s|>)/i.test(html)) hardFailures.push(task.id + ' route: HTML shell/title not found');",
  "                else routePassed += 1;",
  "              } catch (error) { transportFailures += 1; }",
  "            } else {",
  "              if (!mime.includes('image/webp')) { hardFailures.push(task.id + ' thumbnail: expected image/webp, got ' + (mime || 'unknown MIME')); continue; }",
  "              try {",
  "                const body = new Uint8Array(await response.arrayBuffer());",
  "                const webp = body.length >= 12 && body[0] === 0x52 && body[1] === 0x49 && body[2] === 0x46 && body[3] === 0x46 && body[8] === 0x57 && body[9] === 0x45 && body[10] === 0x42 && body[11] === 0x50;",
  "                if (webp) thumbnailPassed += 1; else hardFailures.push(task.id + ' thumbnail: WebP RIFF signature is missing');",
  "              } catch (error) { transportFailures += 1; }",
  "            }",
].join(String.fromCharCode(10));
if (health.split(oldCatalogueBody).length === 2) health = health.replace(oldCatalogueBody, newCatalogueBody);
else if (!health.includes('const html = await readResponsePrefix(response, 262144)') || !health.includes('CURIOID_APP_DEPENDENCY_AUDIT_V1') || !health.includes('CURIOID_APP_DEPENDENCY_AUDIT_V2_FULL_SAMPLE')) throw new Error('Catalogue response-body handling or per-app dependency diagnostics could not be made transport-safe.');
await fs.writeFile(healthPath, health, 'utf8');

const healthBytes = await fs.readFile(healthPath);
const healthSri = sri(healthBytes, 'sha384');
const healthKey = sha256(healthBytes).slice(0, 16);
let panel = await fs.readFile(panelPath, 'utf8');
const integrityPattern = /script\.integrity\s*=\s*(["'])sha384-[A-Za-z0-9+/=]+\1/g;
const integrityMatches = [...panel.matchAll(integrityPattern)];
if (integrityMatches.length !== 1) throw new Error('Expected exactly one lazy Health Check SRI pin in site-control-panel.js; found ' + integrityMatches.length + '.');
const versionPattern = /url\.searchParams\.set\(\s*(["'])v\1\s*,\s*(["'])[a-f0-9]{16}\2\s*\)/g;
const versionMatches = [...panel.matchAll(versionPattern)];
if (versionMatches.length !== 1) throw new Error('Expected exactly one lazy Health Check cache key in site-control-panel.js; found ' + versionMatches.length + '.');
panel = panel.replace(integrityPattern, "script.integrity = '" + healthSri + "'");
panel = panel.replace(versionPattern, "url.searchParams.set('v', '" + healthKey + "')");
await fs.writeFile(panelPath, panel, 'utf8');
const panelSri = sri(await fs.readFile(panelPath), 'sha384');

let htmlCount = 0;
let panelPinCount = 0;
async function walk(directory) {
  for (const entry of await fs.readdir(directory, {withFileTypes:true})) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await walk(file); continue; }
    if (!entry.isFile() || !/\.html?$/i.test(entry.name)) continue;
    let html = await fs.readFile(file, 'utf8');
    const next = html.replace(/<script\b(?=[^>]*data-curioid-panel-bootstrap)[^>]*>/gi, tag => {
      const pin = tag.match(/\bdata-panel-sri\s*=\s*(["'])(.*?)\1/i);
      if (!pin) throw new Error('Lazy Control Panel metadata has no data-panel-sri attribute: ' + file);
      panelPinCount += 1;
      return tag.replace(pin[0], 'data-panel-sri="' + panelSri + '"');
    });
    if (next !== html) {
      await fs.writeFile(file, next, 'utf8');
      htmlCount += 1;
    }
  }
}
await walk(dist);

// Final visible copy pass: the Control Panel dialog is embedded in homepage
// HTML, not in the lazy JavaScript bundle. Patch the actual rendered download
// anchor after all other output rewrites so no later source overlay can restore
// the older label.
homepage = await fs.readFile(homepagePath, 'utf8');
const healthDownloadPattern = /<a\b(?=[^>]*\bdata-health-download\b)[^>]*>[\s\S]*?<\/a>/gi;
const healthDownloadMatches = [...homepage.matchAll(healthDownloadPattern)];
if (healthDownloadMatches.length !== 1) {
  throw new Error('Expected exactly one rendered Health Report download link in the final homepage; found ' + healthDownloadMatches.length + '.');
}
const oldHealthDownloadAnchor = healthDownloadMatches[0][0];
const newHealthDownloadAnchor = oldHealthDownloadAnchor.replace(/>[\s\S]*?<\/a>$/i, '>Download health report</a>');
homepage = homepage.replace(oldHealthDownloadAnchor, newHealthDownloadAnchor);
if (!homepage.includes('data-health-download') || !newHealthDownloadAnchor.endsWith('>Download health report</a>')) {
  throw new Error('The rendered Health Report download link could not be normalized.');
}
if (/data-health-download\b[^>]*>[\s\S]*?Download TXT report/i.test(homepage)) {
  throw new Error('The old Download TXT report label remains on the rendered Health Check link.');
}
await fs.writeFile(homepagePath, homepage, 'utf8');
console.log('Final rendered Control Panel download link label: Download health report.');
if (panelPinCount < 1) throw new Error('No HTML page declared the lazy Control Panel SRI pin.');
const finalPanel = await fs.readFile(panelPath, 'utf8');
if (!finalPanel.includes("script.integrity = '" + healthSri + "'")
  || !finalPanel.includes("url.searchParams.set('v', '" + healthKey + "')")) {
  throw new Error('Health Check SRI/cache key were not refreshed in the lazy loader.');
}
if (!health.includes('CURIOID_HEADER_PROBE_NO_RANGE_V1')) throw new Error('No-Range header probe marker was not written.');
if (headerBlock.includes("headers: { Range: 'bytes=0-0' }")) throw new Error('Homepage header probe still contains a one-byte Range request.');
console.log('Health Check header probe now uses an ordinary same-origin GET; the response body is cancelled after one byte.');
console.log('Refreshed lazy module pins: Health Check ' + healthSri + ' / ' + healthKey + '; Control Panel ' + panelSri + '; ' + panelPinCount + ' HTML pin(s), ' + htmlCount + ' HTML file(s) updated.');
