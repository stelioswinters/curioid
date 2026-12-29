import fs from 'node:fs/promises';
import path from 'node:path';

const DEEP_MARKER = 'CURIOID_DEEP_DIAGNOSTICS_V1';

export function applyDeepDiagnosticCoverage(source) {
  if (source.includes(DEEP_MARKER)) return source;
  const anchor = "      await run('Current-session paint and interaction signals', () => {";
  const count = source.split(anchor).length - 1;
  if (count !== 1) throw new Error('Deep diagnostics insertion anchor must be unique; found ' + count + '.');

  const block = [
    "      /* CURIOID_DEEP_DIAGNOSTICS_V1 */",
    "      const curioidDeepFetch = async (input, attempts = 3, timeoutMs = 7000) => {",
    "        let lastError = null;",
    "        for (let attempt = 1; attempt <= attempts; attempt += 1) {",
    "          const controller = new AbortController();",
    "          const timer = window.setTimeout(() => controller.abort(), timeoutMs);",
    "          try {",
    "            const response = await fetch(input, { cache: 'no-store', credentials: 'same-origin', redirect: 'follow', signal: controller.signal });",
    "            if (response.ok || (response.status < 500 && response.status !== 429) || attempt === attempts) return { response, attempts: attempt, error: null };",
    "            lastError = new Error('HTTP ' + response.status);",
    "          } catch (error) { lastError = error; }",
    "          finally { window.clearTimeout(timer); }",
    "          if (attempt < attempts) await new Promise(resolve => window.setTimeout(resolve, 180 * attempt));",
    "        }",
    "        return { response: null, attempts, error: String(lastError?.message || lastError || 'Fetch failed') };",
    "      };",
    "      let curioidDeepCatalogue = null;",
    "      let curioidDeepRelease = null;",
    "      // Shared across the route-inspection and dependency-delivery checks below.",
    "      const appDependencyUrls = new Map();",
    "      const externalDependencyOrigins = new Set();",
    "      let appDependencyReferences = 0, appDependencyTruncated = false;",
    "",
    "      await run('Published release and service-worker alignment', async () => {",
    "        if (!('serviceWorker' in navigator)) return { ok: false, warning: true, detail: 'The Service Worker API is unavailable in this browser.' };",
    "        const markerUrl = new URL('curioid-release.json', deployment);",
    "        const markerResult = await curioidDeepFetch(markerUrl.href, 3, 7000);",
    "        if (!markerResult.response?.ok) return { ok: false, warning: true, detail: 'Release marker unavailable after ' + markerResult.attempts + ' attempt(s): ' + (markerResult.error || ('HTTP ' + markerResult.response?.status)) + '.' };",
    "        let releaseData;",
    "        try { releaseData = await markerResult.response.json(); } catch (error) { return { ok: false, warning: true, detail: 'Release marker returned invalid JSON: ' + String(error?.message || error) + '.' }; }",
    "        curioidDeepRelease = releaseData;",
    "        const expected = String(releaseData.version || '').match(/\\d+\\.\\d+\\.\\d+/)?.[0] || '';",
    "        let registrations = [];",
    "        try { registrations = await navigator.serviceWorker.getRegistrations(); } catch { }",
    "        const registration = registrations.find(item => { try { const scope = new URL(item.scope); return scope.origin === location.origin && deployment.pathname.startsWith(scope.pathname); } catch { return false; } });",
    "        const controllerUrl = navigator.serviceWorker.controller?.scriptURL || '';",
    "        const activeUrl = registration?.active?.scriptURL || '';",
    "        const waitingUrl = registration?.waiting?.scriptURL || '';",
    "        const workerVersion = value => { try { return (new URL(value, location.href).searchParams.get('release') || '').match(/\\d+\\.\\d+\\.\\d+/)?.[0] || ''; } catch { return ''; } };",
    "        const controllerVersion = workerVersion(controllerUrl);",
    "        const activeVersion = workerVersion(activeUrl);",
    "        const waitingVersion = workerVersion(waitingUrl);",
    "        const observed = [controllerVersion, activeVersion, waitingVersion].filter(Boolean);",
    "        const mismatches = observed.filter(value => expected && value !== expected);",
    "        const aligned = Boolean(expected && !mismatches.length && (controllerVersion === expected || activeVersion === expected));",
    "        const detail = 'Published release v' + (expected || 'unknown') + '; commit=' + String(releaseData.commit || 'unknown').slice(0, 12) + '; controller=' + (controllerVersion || 'not controlling') + ' (' + (controllerUrl || 'none') + '); active=' + (activeVersion || 'none') + '; waiting=' + (waitingVersion || 'none') + '; matching registration=' + Boolean(registration) + '; stale version(s)=' + (mismatches.join(', ') || 'none') + '. ' + (mismatches.length ? 'The open page is still controlled by an older worker. Do not clear storage; allow the new worker to install, then reload once.' : 'No release mismatch was observed.');",
    "        return { ok: aligned, warning: !aligned && !mismatches.length, detail };",
    "      }, 'Offline');",
    "",
    "      await run('Retry-backed critical asset delivery', async () => {",
    "        const specs = [",
    "          { path: 'curioid-release.json', kind: 'json' },",
    "          { path: 'manifest.webmanifest', kind: 'manifest' },",
    "          { path: 'app-thumbnails/manifest.json', kind: 'catalogue' },",
    "          { path: 'curioid-icon-192.png', kind: 'png' },",
    "          { path: 'curioid-icon-512.png', kind: 'png' },",
    "          { path: 'site-control-panel.js', kind: 'javascript' },",
    "          { path: 'runtime/diagnostics/health-check.js', kind: 'javascript' },",
    "        ];",
    "        const checks = await Promise.all(specs.map(async (spec, index) => {",
    "          const url = new URL(spec.path, deployment);",
    "          const fetched = await curioidDeepFetch(url.href, 3, 7000);",
    "          if (!fetched.response?.ok) return { ok: false, detail: spec.path + ': HTTP ' + (fetched.response?.status || 'network failure') + ' after ' + fetched.attempts + ' attempt(s)' + (fetched.error ? ' (' + fetched.error + ')' : '') };",
    "          const response = fetched.response;",
    "          const contentType = response.headers.get('content-type') || '';",
    "          const bytes = new Uint8Array(await response.arrayBuffer());",
    "          let valid = bytes.length > 0;",
    "          if (spec.kind === 'json' || spec.kind === 'manifest' || spec.kind === 'catalogue') {",
    "            valid = valid && /(?:json|manifest)/i.test(contentType);",
    "            try {",
    "              const parsed = JSON.parse(new TextDecoder().decode(bytes));",
    "              if (spec.kind === 'catalogue') { curioidDeepCatalogue = parsed; valid = valid && Array.isArray(parsed) && parsed.length === 58; }",
    "              if (spec.kind === 'json') { curioidDeepRelease = parsed; valid = valid && Boolean(parsed.commit && parsed.branch === 'main' && parsed.environment === 'production' && parsed.version); }",
    "              if (spec.kind === 'manifest') valid = valid && Boolean(parsed.name && parsed.short_name && Array.isArray(parsed.icons));",
    "            } catch { valid = false; }",
    "          } else if (spec.kind === 'png') {",
    "            valid = valid && contentType.toLowerCase().includes('image/png') && bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;",
    "            if (valid) { const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); valid = view.getUint32(16) > 0 && view.getUint32(20) > 0; }",
    "          } else if (spec.kind === 'javascript') { valid = valid && /(?:javascript|ecmascript)/i.test(contentType); }",
    "          const cache = [response.headers.get('cf-cache-status') ? 'CF=' + response.headers.get('cf-cache-status') : '', response.headers.get('age') ? 'Age=' + response.headers.get('age') + 's' : '', response.headers.get('content-encoding') ? 'encoding=' + response.headers.get('content-encoding') : '', response.headers.get('cache-control') ? 'cache=' + response.headers.get('cache-control') : ''].filter(Boolean).join(', ');",
    "          return { ok: valid, detail: spec.path + ': HTTP ' + response.status + ', ' + bytes.length + ' bytes, ' + (contentType || 'unknown MIME') + ', attempt ' + fetched.attempts + (cache ? ', ' + cache : '') + (valid ? '' : ', content validation failed') };",
    "        }));",
    "        const failures = checks.filter(item => !item.ok);",
    "        return { ok: failures.length === 0, warning: failures.length > 0, detail: checks.map(item => item.detail).join('; ') + '; ' + (failures.length ? failures.length + ' critical asset(s) failed after retry.' : 'All critical assets and release metadata passed. The catalogue manifest was independently parsed.') };",
    "      }, 'Network and release');",
    "",
    "      await run('Full catalogue route and thumbnail delivery', async () => {",
    "        if (!Array.isArray(curioidDeepCatalogue) || curioidDeepCatalogue.length !== 58) return { ok: false, warning: true, detail: 'The 58-entry manifest could not be recovered; full route and thumbnail probes were skipped to avoid cascading false failures.' };",
    "        const ids = curioidDeepCatalogue.map(item => String(item.id || ''));",
    "        const routes = curioidDeepCatalogue.map(item => String(item.route || ''));",
    "        const issues = [];",
    "        if (new Set(ids).size !== 58) issues.push('catalogue IDs are not unique');",
    "        if (new Set(routes).size !== 58) issues.push('catalogue routes are not unique');",
    "        const tasks = [];",
    "        for (const item of curioidDeepCatalogue) {",
    "          const id = String(item.id || '');",
    "          const route = String(item.route || '');",
    "          const thumbnail = String(item.thumbnail || ('app-thumbnails/' + id + '.webp'));",
    "          try {",
    "            const routeUrl = new URL(route, deployment);",
    "            const thumbUrl = new URL(thumbnail, deployment);",
    "            if (!id || routeUrl.origin !== location.origin || !routeUrl.pathname.startsWith(deployment.pathname) || thumbUrl.origin !== location.origin || !thumbUrl.pathname.startsWith(deployment.pathname)) { issues.push((id || '[unknown app]') + ': route/thumbnail escapes deployment scope'); continue; }",
    "            tasks.push({ id, kind: 'route', url: routeUrl });",
    "            tasks.push({ id, kind: 'thumbnail', url: thumbUrl });",
    "          } catch { issues.push((id || '[unknown app]') + ': invalid route or thumbnail URL'); }",
    "        }",
    "        let cursor = 0, routePassed = 0, thumbnailPassed = 0, transportFailures = 0;",
    "        const hardFailures = [];",
"        /* CURIOID_APP_DEPENDENCY_AUDIT_V1 */",
    "        /* CURIOID_APP_DEPENDENCY_AUDIT_V2_FULL_SAMPLE */",
    "        appDependencyUrls.clear();",
    "        externalDependencyOrigins.clear();",
    "        appDependencyReferences = 0;",
    "        appDependencyTruncated = false;",
    "        const workers = Array.from({ length: 8 }, async () => {",
    "          while (cursor < tasks.length) {",
    "            const task = tasks[cursor++];",
    "            const fetched = await curioidDeepFetch(task.url.href, 2, 5500);",
    "            if (!fetched.response?.ok) {",
    "              const message = task.id + ' ' + task.kind + ': ' + (fetched.response ? 'HTTP ' + fetched.response.status : (fetched.error || 'network failure'));",
    "              if (fetched.response) hardFailures.push(message); else transportFailures += 1;",
    "              continue;",
    "            }",
    "            const response = fetched.response;",
    "            const mime = (response.headers.get('content-type') || '').toLowerCase();",
    "            const finalUrl = new URL(response.url || task.url.href);",
    "            if (finalUrl.origin !== location.origin || !finalUrl.pathname.startsWith(deployment.pathname)) { hardFailures.push(task.id + ' ' + task.kind + ': redirected outside deployment scope'); continue; }",
    "            if (task.kind === 'route') {",
    "              if (!mime.includes('text/html')) { hardFailures.push(task.id + ' route: expected text/html, got ' + (mime || 'unknown MIME')); continue; }",
    "              try {",
    "                const body = new Uint8Array(await response.arrayBuffer());",
    "              const html = new TextDecoder().decode(body);",
    "              if (!/<html(?:\\s|>)/i.test(html) || !/<title(?:\\s|>)/i.test(html)) hardFailures.push(task.id + ' route: HTML shell/title not found');",
    "              else {",
    "                routePassed += 1;",
    "                const parsed = new DOMParser().parseFromString(html, 'text/html');",
    "                const candidates = [",
    "                  ...[...parsed.querySelectorAll('script[src]')].map(node => ({raw:node.getAttribute('src'),kind:'script'})),",
    "                  ...[...parsed.querySelectorAll('link[href]')].filter(node => node.relList.contains('stylesheet') || node.relList.contains('modulepreload') || (node.relList.contains('preload') && ['script','style'].includes(node.as))).map(node => ({raw:node.getAttribute('href'),kind:node.relList.contains('stylesheet') || node.as==='style' ? 'stylesheet' : 'script'})),",
    "                ];",
    "                for (const candidate of candidates) {",
    "                  if (!candidate.raw) continue;",
    "                  appDependencyReferences += 1;",
    "                  try {",
    "                    const dependencyUrl = new URL(candidate.raw, task.url);",
    "                    if (dependencyUrl.origin !== location.origin) { externalDependencyOrigins.add(dependencyUrl.origin); continue; }",
    "                    if (!dependencyUrl.pathname.startsWith(deployment.pathname)) { hardFailures.push(task.id + ' ' + candidate.kind + ': same-origin asset escapes CURIOID scope (' + dependencyUrl.pathname + ')'); continue; }",
    "                    const key = dependencyUrl.href;",
    "                    let record = appDependencyUrls.get(key);",
    "                    if (!record) {",
    "                      if (appDependencyUrls.size >= 640) { appDependencyTruncated = true; continue; }",
    "                      record = {url:dependencyUrl.href,kind:new Set(),apps:new Set()}; appDependencyUrls.set(key,record);",
    "                    }",
    "                    record.kind.add(candidate.kind); record.apps.add(task.id);",
    "                  } catch { hardFailures.push(task.id + ' ' + candidate.kind + ': malformed dependency URL'); }",
    "                }",
    "              }",
    "              } catch { transportFailures += 1; }",
    "            } else {",
    "              if (!mime.includes('image/webp')) { hardFailures.push(task.id + ' thumbnail: expected image/webp, got ' + (mime || 'unknown MIME')); continue; }",
    "              try {",
    "                const body = new Uint8Array(await response.arrayBuffer());",
    "              const webp = body.length >= 12 && body[0] === 0x52 && body[1] === 0x49 && body[2] === 0x46 && body[3] === 0x46 && body[8] === 0x57 && body[9] === 0x45 && body[10] === 0x42 && body[11] === 0x50;",
    "                if (webp) thumbnailPassed += 1; else hardFailures.push(task.id + ' thumbnail: WebP RIFF signature is missing');",
    "              } catch { transportFailures += 1; }",
    "            }",
    "          }",
    "        });",
    "        await Promise.all(workers);",
    "        const detail = 'Manifest=' + curioidDeepCatalogue.length + '/58; unique IDs=' + new Set(ids).size + '/58; unique routes=' + new Set(routes).size + '/58; HTML routes=' + routePassed + '/58; WebP thumbnails=' + thumbnailPassed + '/58; HTTP/content failures=' + hardFailures.length + '; transport failures after retry=' + transportFailures + '. ' + (issues.concat(hardFailures).slice(0, 12).join(' | ') || 'No route or thumbnail failures.');",
    "        return { ok: issues.length === 0 && hardFailures.length === 0 && transportFailures === 0 && routePassed === 58 && thumbnailPassed === 58, warning: transportFailures > 0 && hardFailures.length === 0 && issues.length === 0, detail };",
    "      }, 'Catalogue integrity');",
    "",
    "      await run('Per-app script and stylesheet dependency delivery', async () => {",
    "        const entries = [...appDependencyUrls.values()];",
    "        let cursor = 0, checked = 0, transportInconclusive = 0;",
    "        const confirmedFailures = [];",
    "        const assetWorkers = Array.from({length:16}, async () => {",
    "          while (cursor < entries.length) {",
    "            const item = entries[cursor++];",
    "            const fetched = await curioidDeepFetch(item.url, 2, 2800);",
    "            if (!fetched.response?.ok) {",
    "              if (fetched.response) confirmedFailures.push((safePath(item.url)||item.url) + ' HTTP ' + fetched.response.status + ' (' + [...item.kind].join('/') + ')');",
    "              else transportInconclusive += 1;",
    "              try { await fetched.response?.body?.cancel(); } catch { }",
    "              continue;",
    "            }",
    "            const finalUrl = new URL(fetched.response.url || item.url);",
    "            const mime = (fetched.response.headers.get('content-type') || '').toLowerCase();",
    "            const expectsScript = item.kind.has('script');",
    "            const expectsStyle = item.kind.has('stylesheet');",
    "            if (finalUrl.origin!==location.origin || !finalUrl.pathname.startsWith(deployment.pathname)) confirmedFailures.push((safePath(item.url)||item.url) + ' redirected outside CURIOID scope');",
    "            else if ((expectsScript && !/(?:javascript|ecmascript)/i.test(mime)) || (expectsStyle && !/text\\/css/i.test(mime))) confirmedFailures.push((safePath(item.url)||item.url) + ' unexpected MIME ' + (mime||'missing'));",
    "            else checked += 1;",
    "            try { await fetched.response.body?.cancel(); } catch { }",
    "          }",
    "        });",
    "        await Promise.all(assetWorkers);",
    "        const shared = entries.filter(item => item.apps.size>1).map(item => (safePath(item.url)||item.url) + ' shared by ' + item.apps.size + ' apps');",
    "        const sample = entries.slice(0,10).map(item => (safePath(item.url)||item.url) + ' [' + [...item.kind].join('/') + ']');",
    "        const ok = confirmedFailures.length===0 && transportInconclusive===0 && !appDependencyTruncated && entries.length>0;",
    "        const warning = confirmedFailures.length===0 && (transportInconclusive>0 || appDependencyTruncated || entries.length===0);",
    "        window.__CURIOID_HEALTH_V2_APP_ASSET_SUMMARY = {references:appDependencyReferences,unique:entries.length,checked,confirmedFailures,transportInconclusive,truncated:appDependencyTruncated,shared:shared.slice(0,20),sample,externalOrigins:[...externalDependencyOrigins].slice(0,12)};",
    "        return {ok,warning,detail:appDependencyReferences + ' dependency references found in 58 app HTML pages; ' + entries.length + ' unique same-origin scripts/stylesheets sampled; ' + checked + ' delivered with expected MIME; ' + confirmedFailures.length + ' confirmed HTTP/redirect/MIME failures; ' + transportInconclusive + ' inconclusive transport probes; sample cap reached=' + appDependencyTruncated + '. Shared assets: ' + (shared.slice(0,6).join('; ')||'none recorded') + '. External origins were inventoried separately and not fetched by this check. ' + (sample.length?'Sample: '+sample.join('; '):'No same-origin app dependencies were extracted.')};",
    "      }, 'App assets');",
    "      await run('Network phase attribution and transfer efficiency', () => {",
    "        const entries = resources.filter(item => { try { return new URL(item.name, location.href).origin === location.origin; } catch { return false; } });",
    "        const delta = (end, start) => Number.isFinite(end) && Number.isFinite(start) && end >= start ? end - start : 0;",
    "        const rows = entries.map(item => ({ path: safePath(item.name) || item.name, duration: Number(item.duration) || 0, dns: delta(item.domainLookupEnd, item.domainLookupStart), connect: delta(item.connectEnd, item.connectStart), tls: item.secureConnectionStart > 0 ? delta(item.connectEnd, item.secureConnectionStart) : 0, ttfb: delta(item.responseStart, item.requestStart), download: delta(item.responseEnd, item.responseStart), worker: item.workerStart > 0 ? delta(item.fetchStart, item.workerStart) : 0, bytes: Number(item.transferSize) || 0, encoded: Number(item.encodedBodySize) || 0, decoded: Number(item.decodedBodySize) || 0, protocol: item.nextHopProtocol || 'not exposed', blocking: item.renderBlockingStatus === 'blocking', serverTiming: Array.from(item.serverTiming || []).map(value => value.name + '=' + Math.round(value.duration) + 'ms').join(', ') }));",
    "        const slow = rows.filter(item => item.duration > 1500).sort((a, b) => b.duration - a.duration);",
    "        const blocking = rows.filter(item => item.blocking);",
    "        const cached = rows.filter(item => item.bytes === 0 && item.decoded > 0).length;",
    "        const compressed = rows.filter(item => item.encoded > 0 && item.decoded > item.encoded).length;",
    "        const details = slow.slice(0, 8).map(item => item.path + ' ' + Math.round(item.duration) + ' ms [DNS ' + Math.round(item.dns) + ', connect ' + Math.round(item.connect) + ', TLS ' + Math.round(item.tls) + ', TTFB ' + Math.round(item.ttfb) + ', download ' + Math.round(item.download) + ', SW ' + Math.round(item.worker) + ' ms; ' + item.protocol + (item.serverTiming ? '; server ' + item.serverTiming : '') + ']');",
    "        const protocols = [...new Set(rows.map(item => item.protocol))];",
    "        return { ok: rows.length > 0 && slow.length === 0, warning: rows.length === 0 || slow.length > 0, detail: rows.length + ' same-origin resources; ' + slow.length + ' exceed 1.5 s; ' + blocking.length + ' render-blocking; ' + cached + ' cache-served/zero-transfer candidates; ' + compressed + ' expose encoded-size savings; protocols=' + protocols.join(', ') + '. Slowest phase breakdown: ' + (details.join(' | ') || 'none') + '. Timing fields may be zero when connection reuse or privacy rules hide them.' };",
    "      }, 'Performance');",
    "",
    "      await run('Interaction phase attribution and responsiveness', () => {",
    "        const entries = RENDER_SIGNALS.events.filter(item => item.startTime < started && item.interactionId > 0 && Number.isFinite(item.duration));",
    "        const rows = entries.map(item => {",
    "          const input = Number.isFinite(item.processingStart) ? Math.max(0, item.processingStart - item.startTime) : null;",
    "          const processing = Number.isFinite(item.processingEnd) && Number.isFinite(item.processingStart) ? Math.max(0, item.processingEnd - item.processingStart) : null;",
    "          const presentation = input !== null && processing !== null ? Math.max(0, item.duration - input - processing) : null;",
    "          const target = item.target?.id ? '#' + String(item.target.id).slice(0, 48) : String(item.target?.tagName || 'target').toLowerCase();",
    "          return { name: item.name || 'event', total: Number(item.duration) || 0, input, processing, presentation, target };",
    "        }).sort((a, b) => b.total - a.total);",
    "        const durations = rows.map(item => item.total).sort((a, b) => a - b);",
    "        const p75 = durations.length ? durations[Math.min(durations.length - 1, Math.ceil(durations.length * .75) - 1)] : null;",
    "        const details = rows.slice(0, 6).map(item => item.name + ' ' + Math.round(item.total) + ' ms on ' + item.target + ' [input ' + (item.input === null ? 'n/a' : Math.round(item.input)) + ', handler ' + (item.processing === null ? 'n/a' : Math.round(item.processing)) + ', presentation ' + (item.presentation === null ? 'n/a' : Math.round(item.presentation)) + ' ms]');",
    "        const warning = p75 === null || p75 > 200 || rows.some(item => item.total > 500);",
    "        return { ok: !warning, warning, detail: 'Current-session Event Timing only, not field INP: ' + rows.length + ' events; p75=' + (p75 === null ? 'not sampled' : Math.round(p75) + ' ms') + '; good <=200 ms, poor >500 ms. Input, handler and presentation phases are separated where exposed. Slowest: ' + (details.join(' | ') || 'no qualifying events captured') + '.' };",
    "      }, 'Performance');",
    ""
  ].join('\n');

  return source.replace(anchor, block + anchor);
}

export async function patchWorkerRegistrationRelease(dist) {
  const packagePath = path.resolve(dist, '..', 'package.json');
  const packageData = JSON.parse(await fs.readFile(packagePath, 'utf8'));
  const version = String(packageData.version || '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Cannot pin service-worker registration to invalid release version: ' + version);
  const releaseTag = 'curioid-v' + version;
  let scannedFiles = 0;
  let changedFiles = 0;
  let references = 0;
  let dynamicReferences = 0;

  async function walk(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) { await walk(file); continue; }
      if (!entry.isFile() || !/\.(?:html?|js|mjs)$/i.test(entry.name)) continue;
      const before = await fs.readFile(file, 'utf8');
      if (!before.includes('service-worker-current.js')) continue;
      scannedFiles += 1;
      const after = before.replace(/(service-worker-current\.js)(\?[^"' \t\r\n<>)]*)?/g, (_whole, filename, query = '') => {
        references += 1;
        if (query.includes('$' + '{')) {
          dynamicReferences += 1;
          const expectedTemplate = "const expectedController = release ? `service-worker-current.js?release=curioid-${release}` : '';";
          if (query !== '?release=curioid-${release}`' || !before.includes(expectedTemplate)) {
            throw new Error('Unsupported dynamic service-worker URL in ' + path.relative(dist, file) + '.');
          }
          return filename + query;
        }
        const rawQuery = query.startsWith('?') ? query.slice(1) : '';
        const hashIndex = rawQuery.indexOf('#');
        const search = hashIndex >= 0 ? rawQuery.slice(0, hashIndex) : rawQuery;
        const hash = hashIndex >= 0 ? rawQuery.slice(hashIndex) : '';
        const params = new URLSearchParams(search);
        params.set('release', releaseTag);
        return filename + '?' + params.toString() + hash;
      });
      if (after !== before) { await fs.writeFile(file, after, 'utf8'); changedFiles += 1; }
      const remaining = [...after.matchAll(/service-worker-current\.js\?[^"' \t\r\n<>)]*/g)].filter(match => !match[0].includes('$' + '{')).map(match => new URL(match[0].replace(/^service-worker-current\.js/, 'https://curioid.invalid/service-worker-current.js')).searchParams.get('release'));
      if (remaining.some(value => value !== releaseTag)) throw new Error('Stale service-worker registration release tag remains in ' + path.relative(dist, file) + '.');
    }
  }

  await walk(dist);
  if (!scannedFiles || references <= dynamicReferences) throw new Error('Could not locate a static service-worker registration URL to align with release ' + version + '.');
  console.log('Aligned ' + (references - dynamicReferences) + ' static service-worker registration reference(s) across ' + scannedFiles + ' file(s) to ' + releaseTag + '; preserved ' + dynamicReferences + ' dynamic release-derived template reference(s); changed ' + changedFiles + ' file(s).');
  return { scannedFiles, changedFiles, references, dynamicReferences, releaseTag };
  return { scannedFiles, changedFiles, references, releaseTag };
}
