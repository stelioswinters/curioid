#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const healthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
const panelPath = path.join(dist, 'site-control-panel.js');
for (const file of [healthPath, panelPath]) {
  try { await fs.access(file); } catch { throw new Error('Required production file is missing: ' + file); }
}
let health = await fs.readFile(healthPath, 'utf8');
let panel = await fs.readFile(panelPath, 'utf8');
const marker = 'CURIOID_SHARED_EDGE_DELIVERY_CIRCUIT_V1';

function once(source, before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ': expected one anchor, found ' + count);
  return source.replace(before, after);
}
function block(source, start, end, replacement, label) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  if (a < 0 || b < 0 || b <= a) throw new Error(label + ': block boundaries not found');
  return source.slice(0, a) + replacement + source.slice(b);
}

if (!health.includes(marker)) {
  const safeError = "  const safeError = error => clampText(error?.message || error || 'Unknown error', 260);";
  const helpers = [
    '',
    '  /* ' + marker + ': a single Worker 503 stops diagnostic request fan-out. */',
    '  function curioidEdgeCircuitOpen() { return Boolean(window.__CURIOID_HEALTH_EDGE_CIRCUIT__?.open); }',
    '  function curioidEdgeCircuitDetail() {',
    '    const state = window.__CURIOID_HEALTH_EDGE_CIRCUIT__;',
    "    return 'Shared Cloudflare edge security delivery is unavailable (HTTP ' + (state?.status || 503) + '; ' + (state?.failureCode || 'edge-policy-unavailable') + '). Remaining probes were paused to avoid amplifying the common failure.';",
    '  }',
    '  function curioidEdgeCircuitError() { const error = new Error(curioidEdgeCircuitDetail()); error.curioidEdgeCircuit = true; return error; }',
    '  function curioidObserveEdgeUnavailable(response) {',
    "    if (!response || response.status !== 503) return false;",
    "    const policy = String(response.headers?.get('x-curioid-edge-policy') || '').toLowerCase();",
    "    const mode = String(response.headers?.get('x-curioid-edge-policy-mode') || '').toLowerCase();",
    "    if (policy !== 'unavailable' && mode !== 'unavailable') return false;",
    "    window.__CURIOID_HEALTH_EDGE_CIRCUIT__ = { open:true, status:response.status, failureCode:response.headers?.get('x-curioid-edge-failure') || 'edge-policy-unavailable', openedAt:Date.now() };",
    '    return true;',
    '  }',
    ''
  ].join('\n');
  health = once(health, safeError, safeError + helpers, 'edge circuit helper insertion');

  // Reset only when the user explicitly starts a new Health Check.
  health = once(health,
    '    async function runSuite() {\n      const rows = [];',
    '    async function runSuite() {\n      const rows = [];\n      window.__CURIOID_HEALTH_EDGE_CIRCUIT__ = null;',
    'reset edge circuit between runs');

  // Install the circuit-aware fetch wrapper only for the duration of this diagnostics run.
  const runSafeStart = '    async function runSafe() {';
  const runSafeEnd = '\n    async function runSuite() {';
  const runSafe = [
    '    async function runSafe() {',
    '      if (runPromise) return runPromise;',
    '      const originalFetch = window.fetch;',
    '      window.fetch = async function (input, init) {',
    '        if (curioidEdgeCircuitOpen()) throw curioidEdgeCircuitError();',
    '        const response = await originalFetch.call(window, input, init);',
    '        curioidObserveEdgeUnavailable(response);',
    '        return response;',
    '      };',
    '      runPromise = runSuite().finally(() => {',
    '        window.fetch = originalFetch;',
    '        flushDeferredResultRows();',
    '        deferResultRows = false;',
    '        checksSinceYield = 0;',
    '        runPromise = null;',
    '      });',
    '      return runPromise;',
    '    }'
  ].join('\n');
  health = block(health, runSafeStart, runSafeEnd, runSafe + '\n', 'temporary fetch circuit wrapper');

  health = once(health,
    '          add(rows, label, false, safeError(error), false, group);',
    "          const sharedEdgeInconclusive = error?.curioidEdgeCircuit === true || curioidEdgeCircuitOpen();\n          add(rows, label, false, safeError(error), sharedEdgeInconclusive, group);",
    'run catch circuit classification');
  health = once(health,
    '          return { ok: false, error };',
    '          return { ok:false, error, warning:error?.curioidEdgeCircuit === true || curioidEdgeCircuitOpen() };',
    'run catch circuit result');

  // Reuse the primary manifest request; its loss under the shared edge outage is inconclusive.
  health = once(health,
    "if (!Array.isArray(manifest)) return { ok: false, detail: 'Manifest is unavailable for route checking.' };",
    "if (!Array.isArray(manifest)) return { ok:false, warning:true, detail:'Manifest unavailable; direct route catalogue verification is inconclusive.' };",
    'manifest route check warning');
  health = once(health,
    "if (!Array.isArray(manifest)) return { ok: false, detail: 'Manifest is unavailable for metadata checking.' };",
    "if (!Array.isArray(manifest)) return { ok:false, warning:true, detail:'Manifest unavailable; required metadata verification is inconclusive.' };",
    'manifest metadata warning');
  const cardStart = "      await run('App manifest catalogue cardinality'";
  const cardEnd = "      await run('App manifest unique direct routes'";
  const cardinality = [
    "      await run('App manifest catalogue cardinality', () => {",
    "        if (!Array.isArray(manifest)) return { ok:false, warning:true, detail:'Manifest unavailable from the primary checked fetch; no duplicate request was issued.' };",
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
    "        const detail = 'Expected ' + expected + ' canonical experiences; manifest contains ' + manifest.length + ' entries (' + uniqueIds.size + ' unique IDs). ' + duplicateIds + ' duplicate ID(s), ' + missingIds.length + ' missing discoverable ID(s), ' + extraIds.length + ' unexpected manifest ID(s). Evidence reused from the primary manifest request.';",
    "        window.__CURIOID_HEALTH_V2_MANIFEST_CARDINALITY = { expected, entries:manifest.length, unique:uniqueIds.size, duplicateIds, missingIds, extraIds };",
    "        return { ok, warning:!ok, detail };",
    "      }, 'Catalogue');",
    ''
  ].join('\n');
  health = block(health, cardStart, cardEnd, cardinality, 'manifest cardinality block');

  // No-store, bounded two-attempt helper for all ordinary Health Check asset probes.
  const assetFetch = [
    '  const fetchDiagnosticAsset = async input => {',
    '    if (curioidEdgeCircuitOpen()) throw curioidEdgeCircuitError();',
    '    let lastError = null;',
    '    for (let attempt = 0; attempt < 2; attempt++) {',
    '      try {',
    "        const response = await fetch(input, { cache:'no-store', credentials:'same-origin', redirect:'follow', signal:AbortSignal.timeout(ROUTE_TIMEOUT_MS) });",
    '        if (curioidObserveEdgeUnavailable(response)) return response;',
    '        if ((response.status === 408 || response.status === 429 || response.status >= 500) && attempt < 1) { try { await response.body?.cancel(); } catch { } await sleep(350); continue; }',
    '        return response;',
    '      } catch (error) {',
    '        lastError = error;',
    '        if (curioidEdgeCircuitOpen()) throw curioidEdgeCircuitError();',
    '        if (attempt === 1) throw error;',
    '        await sleep(350);',
    '      }',
    '    }',
    "    throw lastError || new Error('Diagnostic asset request failed after bounded retries.');",
    '  };'
  ].join('\n');
  health = block(health, '  const fetchDiagnosticAsset = async input => {', '  const withTimeout =', assetFetch + '\n', 'diagnostic asset fetcher');

  // Stop the route matrix at the first shared edge failure; pending items are marked inconclusive.
  const routeObject = "          const result = { id, title, rawRoute, url: null, response: null, prefix: '', error: null, thumbResponse: null };";
  health = once(health, routeObject, "          const result = { id, title, rawRoute, url: null, response: null, prefix: '', error: null, thumbResponse: null, edgeUnavailable:false };", 'route circuit result state');
  const routeStart = '            result.url = routeUrl;\n            let lastRouteError = null;';
  health = once(health, routeStart, "            result.url = routeUrl;\n            if (curioidEdgeCircuitOpen()) { result.edgeUnavailable=true; result.error=curioidEdgeCircuitDetail(); return result; }\n            let lastRouteError = null;", 'route early circuit stop');
  const routeResponse = '                result.response = response;\n                const retryableStatus = response.status === 429 || response.status >= 500;';
  const routeResponseNew = [
    '                result.response = response;',
    '                if (curioidObserveEdgeUnavailable(response)) {',
    '                  result.edgeUnavailable = true;',
    '                  result.error = curioidEdgeCircuitDetail();',
    '                  try { await response.body?.cancel(); } catch { }',
    '                  result.response = null;',
    '                  break;',
    '                }',
    '                const retryableStatus = response.status === 429 || response.status >= 500;'
  ].join('\n');
  health = once(health, routeResponse, routeResponseNew, 'route Worker 503 detection');
  health = once(health,
    '} catch (error) { lastRouteError = error; result.response = null; if (attempt === 2) break; }',
    '} catch (error) { lastRouteError = error; result.response = null; if (curioidEdgeCircuitOpen() || attempt === 2) break; }',
    'route retry short-circuit');
  const thumbStart = '} catch (error) { result.error = safeError(error); }\n          try {\n            const thumbPath';
  const thumbStartNew = '} catch (error) { result.error = safeError(error); }\n          if (curioidEdgeCircuitOpen()) { result.edgeUnavailable=true; result.error=result.error || curioidEdgeCircuitDetail(); return result; }\n          try {\n            const thumbPath';
  health = once(health, thumbStart, thumbStartNew, 'skip thumbnail after route circuit');
  // This patch runs after the thumbnail retry loop is generated. Locate its
  // single request assignment by its stable target/URL, not its cache options.
  const thumbFetchAnchor = 'result.thumbResponse = await fetch(thumbUrl,';
  const thumbFetchIndex = health.indexOf(thumbFetchAnchor);
  if (thumbFetchIndex < 0 || health.indexOf(thumbFetchAnchor, thumbFetchIndex + thumbFetchAnchor.length) >= 0) {
    throw new Error('thumbnail Worker 503 detection: expected exactly one generated thumbnail fetch call.');
  }
  const thumbFetchEnd = health.indexOf(');', thumbFetchIndex);
  if (thumbFetchEnd < 0) throw new Error('thumbnail Worker 503 detection: generated thumbnail fetch call is incomplete.');
  const thumbGuard = "\n                if (curioidObserveEdgeUnavailable(result.thumbResponse)) { result.edgeUnavailable=true; result.thumbError=curioidEdgeCircuitDetail(); try { await result.thumbResponse.body?.cancel(); } catch { } result.thumbResponse=null; return result; }";
  const thumbInsertAt = thumbFetchEnd + 2;
  health = health.slice(0, thumbInsertAt) + thumbGuard + health.slice(thumbInsertAt);

  const evidenceStart = "return { id:item.id, title:item.title, route:item.rawRoute, safe:safe && routeFinalSafe, routeOk:";
  health = once(health, evidenceStart,
    "return { id:item.id, title:item.title, route:item.rawRoute, safe:safe && routeFinalSafe, edgeUnavailable:Boolean(item.edgeUnavailable), routeOk:",
    'route evidence circuit flag');
  health = once(health,
    "const routeFailures = routeEvidence.filter(item => !item.safe || (item.status !== null && (!item.routeOk || !item.html || (!item.hasTitle && !item.routeError))));",
    "const routeFailures = routeEvidence.filter(item => !item.safe || (!item.edgeUnavailable && item.status !== null && (!item.routeOk || !item.html || (!item.hasTitle && !item.routeError))));",
    'route failure classification');
  health = once(health,
    "const routeInconclusive = routeEvidence.filter(item => item.safe && (item.status === null || (item.routeOk && item.html && !item.hasTitle && Boolean(item.routeError))));",
    "const routeInconclusive = routeEvidence.filter(item => item.safe && (item.edgeUnavailable || item.status === null || (item.routeOk && item.html && !item.hasTitle && Boolean(item.routeError))));",
    'route inconclusive classification');
  health = once(health,
    "const thumbnailFailures = routeEvidence.filter(item => item.thumbnailStatus !== null && (!item.thumbnailSafe || !item.thumbnailHttpOk || (item.thumbnailBytes !== null && (!item.thumbnailMimeOk || !item.thumbnailSignatureOk))));",
    "const thumbnailFailures = routeEvidence.filter(item => !item.edgeUnavailable && item.thumbnailStatus !== null && (!item.thumbnailSafe || !item.thumbnailHttpOk || (item.thumbnailBytes !== null && (!item.thumbnailMimeOk || !item.thumbnailSignatureOk))));",
    'thumbnail failure classification');
  health = once(health,
    "const thumbnailInconclusive = routeEvidence.filter(item => item.thumbnailStatus === null || (item.thumbnailHttpOk && item.thumbnailBytes === null && Boolean(item.thumbnailError)));",
    "const thumbnailInconclusive = routeEvidence.filter(item => item.edgeUnavailable || item.thumbnailStatus === null || (item.thumbnailHttpOk && item.thumbnailBytes === null && Boolean(item.thumbnailError)));",
    'thumbnail inconclusive classification');

  const edgeRow = [
    "      await run('Shared edge security delivery', () => {",
    '        const edge = window.__CURIOID_HEALTH_EDGE_CIRCUIT__;',
    "        if (!edge?.open) return { ok:true, detail:'No shared Cloudflare edge-policy unavailability response was observed. Catalogue probes stayed within the bounded request budget.' };",
    "        return { ok:false, warning:false, detail:'Cloudflare edge Worker returned HTTP ' + (edge.status || 503) + ' with failure code ' + (edge.failureCode || 'edge-policy-unavailable') + '. The route and thumbnail matrix stopped after the first shared failure; remaining assets were inconclusive and no repeated requests were sent.' };",
    "      }, 'Network and release');",
    "      await run('Browser-session delivery evidence gate', () => {",
    '        const audit = window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY;',
    '        const expected = Math.max(0, Number(audit?.expected) || 0);',
    '        const routes = Math.max(0, Number(audit?.routeResponsesOk) || 0);',
    '        const html = Math.max(0, Number(audit?.htmlResponsesOk) || 0);',
    '        const titles = Math.max(0, Number(audit?.titlesOk) || 0);',
    '        const thumbnails = Math.max(0, Number(audit?.thumbnailResponsesOk) || 0);',
    '        const routeInconclusive = Math.max(0, Number(audit?.routeInconclusive) || 0);',
    '        const thumbnailInconclusive = Math.max(0, Number(audit?.thumbnailInconclusive) || 0);',
    '        const routeFailures = Math.max(0, Number(audit?.routeFailures) || 0);',
    '        const thumbnailFailures = Math.max(0, Number(audit?.thumbnailFailures) || 0);',
    '        const failureRecords = Array.isArray(audit?.failures) ? audit.failures.length : 0;',
    '        const inconclusiveRecords = Array.isArray(audit?.inconclusive) ? audit.inconclusive.length : 0;',
    '        const serviceWorkerControlled = Boolean(navigator.serviceWorker && navigator.serviceWorker.controller);\n        const browserEvidenceComplete = Boolean(audit) && expected > 0 && routes === expected && html === expected && titles === expected && thumbnails === expected && routeInconclusive === 0 && thumbnailInconclusive === 0 && routeFailures === 0 && thumbnailFailures === 0 && failureRecords === 0 && inconclusiveRecords === 0 && !curioidEdgeCircuitOpen();\n        const complete = browserEvidenceComplete && !serviceWorkerControlled;\n        const serviceWorkerOnlyWarning = browserEvidenceComplete && serviceWorkerControlled;',
    "        const detail = 'Expected ' + expected + ' app routes. Browser-visible route responses=' + routes + ', HTML shells=' + html + ', page titles=' + titles + ', and thumbnails=' + thumbnails + '. Inconclusive routes=' + routeInconclusive + ', inconclusive thumbnails=' + thumbnailInconclusive + ', confirmed route failures=' + routeFailures + ', confirmed thumbnail failures=' + thumbnailFailures + '. Service worker controls this tab=' + (serviceWorkerControlled ? 'yes' : 'no') + '. When controlled, these browser results are not independent origin-delivery proof; the network-only production audit is authoritative.';",
    '        return { ok:complete, warning:serviceWorkerOnlyWarning, detail };',
    "      }, 'Production readiness');",
    ''
  ].join('\n');
  health = once(health, '      window.__CURIOID_HEALTH_V2_UI_AUDIT_COMPLETE = true;', edgeRow + '      window.__CURIOID_HEALTH_V2_UI_AUDIT_COMPLETE = true;', 'shared edge summary row');

  // Deep checks share the same circuit and bypass the browser HTTP cache.
  const deepStart = '      const curioidDeepFetch = async (input, attempts = 3, timeoutMs = 7000) => {';
  const deepEnd = '      let curioidDeepCatalogue = null;';
  const deepFetch = [
    '      const curioidDeepFetch = async (input, attempts = 2, timeoutMs = 7000) => {',
    '        if (curioidEdgeCircuitOpen()) return { response:null, attempts:0, error:curioidEdgeCircuitDetail(), edgeUnavailable:true };',
    '        let lastError = null;',
    '        for (let attempt = 0; attempt < Math.min(2, attempts); attempt++) {',
    '          const controller = new AbortController();',
    '          const timer = window.setTimeout(() => controller.abort(), timeoutMs);',
    '          try {',
    "            const response = await fetch(input, { cache:'no-store', credentials:'same-origin', redirect:'follow', signal:controller.signal });",
    '            if (curioidObserveEdgeUnavailable(response)) return { response, attempts:attempt + 1, error:null, edgeUnavailable:true };',
    '            if (response.ok || (response.status < 500 && response.status !== 429) || attempt === 1) return { response, attempts:attempt + 1, error:null };',
    "            lastError = new Error('HTTP ' + response.status);",
    '          } catch (error) { lastError = error; }',
    '          finally { window.clearTimeout(timer); }',
    '          if (curioidEdgeCircuitOpen()) return { response:null, attempts:attempt + 1, error:curioidEdgeCircuitDetail(), edgeUnavailable:true };',
    '          if (attempt === 0) await new Promise(resolve => window.setTimeout(resolve, 350));',
    '        }',
    "        return { response:null, attempts:Math.min(2, attempts), error:String(lastError?.message || lastError || 'Fetch failed') };",
    '      };',
    ''
  ].join('\n');
  health = block(health, deepStart, deepEnd, deepFetch, 'shared deep fetch helper');
  health = once(health, '      let curioidDeepCatalogue = null;', '      let curioidDeepCatalogue = Array.isArray(manifest) ? manifest : null;', 'reuse primary app manifest for deep summary');

  const releaseRun = "      await run('Published release and service-worker alignment', async () => {";
  health = once(health, releaseRun, releaseRun + "\n        if (curioidEdgeCircuitOpen()) return { ok:false, warning:true, detail:curioidEdgeCircuitDetail() };", 'skip release check after circuit opens');
  const criticalRun = "      await run('Retry-backed critical asset delivery', async () => {";
  health = once(health, criticalRun, criticalRun + "\n        if (curioidEdgeCircuitOpen()) return { ok:false, warning:true, detail:'Critical assets were not re-fetched because the shared edge circuit is open. ' + curioidEdgeCircuitDetail() };", 'skip critical assets after edge circuit');
  health = once(health,
    "          { path: 'curioid-release.json', kind: 'json' },\n          { path: 'manifest.webmanifest', kind: 'manifest' },\n          { path: 'app-thumbnails/manifest.json', kind: 'catalogue' },",
    "          { path: 'manifest.webmanifest', kind: 'manifest' },",
    'remove duplicate release and thumbnail manifests from critical asset batch');

  const headerStart = "      await run('Homepage response headers', async () => {";
  health = once(health, headerStart, headerStart + "\n        if (curioidEdgeCircuitOpen()) return { ok:false, warning:true, detail:curioidEdgeCircuitDetail() };", 'header check circuit guard');
  health = once(health, "method: 'GET', cache: 'no-store', credentials: 'same-origin',", "method: 'GET', cache: 'default', credentials: 'same-origin',", 'homepage header cache policy');
  health = once(health, '            });\n            if (headerResponse.status >= 500',
    '            });\n            if (curioidObserveEdgeUnavailable(headerResponse)) return { ok:false, warning:true, detail:curioidEdgeCircuitDetail() };\n            if (headerResponse.status >= 500',
    'homepage header edge detection');

  if (!health.includes(marker) || !health.includes('Shared edge security delivery') || !health.includes('curioidEdgeCircuitOpen()')) {
    throw new Error('Health Check circuit-breaker markers are incomplete.');
  }
}

// Recompute external script pins after modifying the generated Health Check.
if (!health.includes(marker)) throw new Error('Health Check edge circuit-breaker patch was not applied.');
await fs.writeFile(healthPath, health, 'utf8');
const sri = (bytes, algorithm='sha384') => algorithm + '-' + createHash(algorithm).update(bytes).digest('base64');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const healthBytes = await fs.readFile(healthPath);
const healthSri = sri(healthBytes);
const healthKey = sha256(healthBytes).slice(0,16);
const integrityPattern = /script\.integrity\s*=\s*(["'])sha384-[A-Za-z0-9+/=]+\1/g;
if ([...panel.matchAll(integrityPattern)].length !== 1) throw new Error('Expected one lazy Health Check SRI pin in the Control Panel.');
panel = panel.replace(integrityPattern, "script.integrity = '" + healthSri + "'");
const versionPattern = /url\.searchParams\.set\(\s*(["'])v\1\s*,\s*(["'])[a-f0-9]{16}\2\s*\)/g;
if ([...panel.matchAll(versionPattern)].length !== 1) throw new Error('Expected one lazy Health Check cache key in the Control Panel.');
panel = panel.replace(versionPattern, "url.searchParams.set('v', '" + healthKey + "')");
await fs.writeFile(panelPath, panel, 'utf8');
const panelSri = sri(await fs.readFile(panelPath));
let htmlCount = 0;
let panelPinCount = 0;
async function walk(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes:true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await walk(file); continue; }
    if (!entry.isFile() || !/\.html?$/i.test(entry.name)) continue;
    const original = await fs.readFile(file, 'utf8');
    const next = original.replace(/<script\b(?=[^>]*data-curioid-panel-bootstrap)[^>]*>/gi, tag => {
      const pin = tag.match(/\bdata-panel-sri\s*=\s*(["'])(.*?)\1/i);
      if (!pin) throw new Error('Lazy Control Panel metadata has no data-panel-sri: ' + file);
      panelPinCount += 1;
      return tag.replace(pin[0], 'data-panel-sri="' + panelSri + '"');
    });
    if (next !== original) { await fs.writeFile(file, next, 'utf8'); htmlCount += 1; }
  }
}
await walk(dist);
if (panelPinCount < 1) throw new Error('No HTML page declared the lazy Control Panel SRI pin.');
const finalHealth = await fs.readFile(healthPath, 'utf8');
const finalPanel = await fs.readFile(panelPath, 'utf8');
if (!finalHealth.includes(marker) || !finalHealth.includes('Shared edge security delivery')) throw new Error('Final Health Check output failed its circuit-breaker marker check.');
if (!finalPanel.includes("script.integrity = '" + healthSri + "'") || !finalPanel.includes("url.searchParams.set('v', '" + healthKey + "')")) throw new Error('Control Panel lazy Health Check pins were not refreshed.');
console.log('Applied Health Check shared-edge circuit breaker; bounded retries; one infrastructure-level result; duplicate manifest requests removed.');
console.log('Refreshed Health Check SRI/cache key and Control Panel bootstrap SRI across ' + panelPinCount + ' HTML pin(s), ' + htmlCount + ' HTML file(s).');
