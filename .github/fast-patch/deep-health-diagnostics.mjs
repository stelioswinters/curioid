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
    "      // The primary route/thumbnail matrix owns the complete catalogue delivery check.",
    "      // Reuse its evidence below rather than issuing another 116 requests.",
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
    "              if (spec.kind === 'catalogue') { curioidDeepCatalogue = parsed; valid = valid && Array.isArray(parsed) && parsed.length > 0; }",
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
    "      /* CURIOID_CATALOGUE_IDENTITY_AUDIT_V1 */",
    "      await run('Catalogue identity and route uniqueness', () => {",
    "        if (!Array.isArray(curioidDeepCatalogue) || !curioidDeepCatalogue.length) return {ok:false,warning:true,detail:'The catalogue manifest was not available for identity validation; this check is inconclusive.'};",
    "        const ids=curioidDeepCatalogue.map(item=>String(item?.id||'').trim());",
    "        const duplicateValues=values=>[...new Set(values.filter(Boolean).filter((value,index)=>values.indexOf(value)!==index))];",
    "        const duplicateIds=duplicateValues(ids);",
    "        const routeRows=curioidDeepCatalogue.map(item=>{try{const url=new URL(String(item?.route||''),deployment);const path='/'+url.pathname.split('/').filter(Boolean).join('/')+'/';const workspace=url.searchParams.get('workspace')||'';const routeKey=path+(workspace?'?workspace='+encodeURIComponent(workspace):'');const unexpectedQuery=[...url.searchParams.keys()].filter(key=>key!=='workspace');return {id:String(item?.id||''),safe:url.origin===location.origin&&url.pathname.startsWith(deployment.pathname),path,routeKey,workspace,unexpectedQuery};}catch{return {id:String(item?.id||''),safe:false,path:'',routeKey:'',workspace:'',unexpectedQuery:[]};}});",
    "        const duplicateRoutes=duplicateValues(routeRows.map(item=>item.routeKey));",
    "        const unsafeRoutes=routeRows.filter(item=>!item.safe).map(item=>item.id||'(missing id)');",
    "        const unexpectedQueryRoutes=routeRows.filter(item=>item.unexpectedQuery.length).map(item=>({id:item.id,keys:item.unexpectedQuery}));",
    "        const pathGroups=new Map();for(const item of routeRows){if(!pathGroups.has(item.path))pathGroups.set(item.path,[]);pathGroups.get(item.path).push(item);}",
    "        const hostedVariants=[...pathGroups].filter(([path,items])=>path&&items.length>1&&new Set(items.map(item=>item.routeKey)).size===items.length&&items.some(item=>item.workspace)&&items.every(item=>item.unexpectedQuery.length===0)).map(([path,items])=>({path,apps:items.map(item=>item.id),workspaces:items.map(item=>item.workspace)}));",
    "        const missingMetadata=curioidDeepCatalogue.filter(item=>!String(item?.id||'').trim()||!String(item?.title||'').trim()||!String(item?.route||'').trim()).length;",
    "        const confirmed=duplicateIds.length+duplicateRoutes.length+unsafeRoutes.length+missingMetadata;",
    "        const detail=curioidDeepCatalogue.length+' catalogue records checked; duplicate IDs='+duplicateIds.length+'; duplicate full route identities='+duplicateRoutes.length+'; unsafe/out-of-scope routes='+unsafeRoutes.length+'; incomplete identity records='+missingMetadata+'; distinct hosted parent/workspace route variants='+hostedVariants.length+'; unexpected query parameters='+unexpectedQueryRoutes.length+'. Workspace IDs are part of route identity, so multiple app workspaces may intentionally share a parent path. '+(confirmed?'Confirmed catalogue identity defects: '+JSON.stringify({duplicateIds,duplicateRoutes,unsafeRoutes:unsafeRoutes.slice(0,12)})+'.':'Every catalogue entry has a unique full route identity and remains inside the active site scope.')+(unexpectedQueryRoutes.length?' Query parameters outside the supported workspace key require review: '+JSON.stringify(unexpectedQueryRoutes.slice(0,8))+'.':'');",
    "        return {ok:confirmed===0,warning:false,detail};",
    "      }, 'Catalogue integrity');",
    "      /* CURIOID_ORIGIN_STORAGE_BUDGET_AUDIT_V1 */",
    "      await run('Origin storage headroom and quota estimate', async () => {",
    "        if (!navigator.storage?.estimate) return {ok:true,detail:'StorageManager.estimate is not exposed by this browser; quota telemetry is unsupported here, not a site failure.'};",
    "        let estimate;",
    "        try {estimate=await navigator.storage.estimate();} catch(error) {return {ok:true,detail:'The browser did not expose a storage quota estimate ('+safeError(error)+'); this is a telemetry limitation, not evidence of failed persistence.'};}",
    "        const usage=Number(estimate?.usage),quota=Number(estimate?.quota);",
    "        if (!Number.isFinite(usage)||!Number.isFinite(quota)||quota<=0) return {ok:true,detail:'The browser returned no usable origin storage usage/quota pair; no storage-health conclusion was drawn.'};",
    "        const ratio=usage/quota,pct=Math.round(ratio*1000)/10;",
    "        const details=estimate.usageDetails&&typeof estimate.usageDetails==='object'?Object.entries(estimate.usageDetails).filter(([,value])=>Number(value)>0).map(([key,value])=>key+': '+Math.round(Number(value)/1024)+' KiB').join(', '):'per-store breakdown not exposed';",
    "        const nearLimit=ratio>=0.98;",
    "        return {ok:!nearLimit,warning:nearLimit,detail:'Browser-reported origin storage usage '+Math.round(usage/1024)+' KiB of '+Math.round(quota/1024)+' KiB ('+pct+'%); '+details+'. This estimate is origin-wide, may be rounded/partitioned by the browser and does not identify which app owns stored data.'+(nearLimit?' Storage is at least 98% of the reported quota; investigate before increasing persistent storage.':' A warning is reserved for >=98% quota; lower percentages remain informational.')};",
    "      }, 'Storage');",
    "      /* CURIOID_APP_DEPENDENCY_AUDIT_V1 */",
    "      /* CURIOID_APP_DEPENDENCY_AUDIT_V2_FULL_SAMPLE */",
    "      await run('Full catalogue route and thumbnail delivery', () => {",
    "        const summary = window.__CURIOID_HEALTH_V2_ROUTE_SUMMARY;",
    "        if (!Array.isArray(curioidDeepCatalogue) || curioidDeepCatalogue.length === 0 || !summary || !Array.isArray(summary.entries) || summary.expected !== curioidDeepCatalogue.length) return { ok:false, warning:true, detail:'The live catalogue matrix did not provide complete evidence for ' + (Array.isArray(curioidDeepCatalogue) ? curioidDeepCatalogue.length : 0) + ' unique app entries. No duplicate route, thumbnail or dependency requests were issued.' };",
    "        const entries = summary.entries;",
    "        const routePassed = entries.filter(item => item.safe && item.routeOk && item.html && item.hasTitle).length;",
    "        const thumbnailPassed = entries.filter(item => item.thumbnailSafe && item.thumbnailOk).length;",
    "        const failures = Number(summary.routeFailures || 0) + Number(summary.thumbnailFailures || 0);",
    "        const inconclusive = Number(summary.routeInconclusive || 0) + Number(summary.thumbnailInconclusive || 0);",
    "        window.__CURIOID_HEALTH_V2_APP_ASSET_SUMMARY = {source:'primary-catalogue-matrix',expected:curioidDeepCatalogue.length,routePassed,thumbnailPassed,failures,inconclusive};",
    "        const detail = 'Reused the primary live catalogue route/thumbnail matrix without re-fetching assets: HTML routes=' + routePassed + '/' + curioidDeepCatalogue.length + '; valid WebP thumbnails=' + thumbnailPassed + '/' + curioidDeepCatalogue.length + '; confirmed failures=' + failures + '; inconclusive probes=' + inconclusive + '. The separate production browser audit verifies each app interaction and dependency chain.';",
    "        return {ok:failures===0 && inconclusive===0,warning:failures===0 && inconclusive>0,detail};",
    "      }, 'Catalogue integrity');",
    "      await run('Per-app script and stylesheet dependency delivery', () => {",
    "        const appResources = resources.filter(item => { try { const url = new URL(item.name, location.href); return url.origin === location.origin && url.pathname.startsWith(deployment.pathname) && /\\.(?:m?js|css)(?:$|\\?)/i.test(url.pathname); } catch { return false; } });",
    "        const unique = new Set(appResources.map(item => item.name));",
    "        return {ok:true,detail:appResources.length + ' same-origin script/stylesheet resource timing entries were observed on this page; ' + unique.size + ' unique URLs and ' + (appResources.length-unique.size) + ' repeat loads. This passive inventory does not perform new network requests.'};",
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
    "      /* CURIOID_INTERACTION_UNIQUE_SAMPLE_V1 */",
    "      await run('Interaction phase attribution and responsiveness', () => {",
    "        const entries=RENDER_SIGNALS.events.filter(item=>item.startTime<started&&item.interactionId>0&&Number.isFinite(item.duration));",
    "        const groups=new Map();",
    "        for(const entry of entries){const id=Number(entry.interactionId);let group=groups.get(id);if(!group){group={id,entryCount:1,largest:entry,names:new Set([entry.name||'event'])};groups.set(id,group);}else{group.entryCount++;group.names.add(entry.name||'event');if((Number(entry.duration)||0)>(Number(group.largest.duration)||0))group.largest=entry;}}",
    "        const rows=[...groups.values()].map(group=>{",
    "          const item=group.largest;",
    "          const input=Number.isFinite(item.processingStart)?Math.max(0,item.processingStart-item.startTime):null;",
    "          const processing=Number.isFinite(item.processingEnd)&&Number.isFinite(item.processingStart)?Math.max(0,item.processingEnd-item.processingStart):null;",
    "          const presentation=input!==null&&processing!==null?Math.max(0,item.duration-input-processing):null;",
    "          const target=item.target?.id?'#'+String(item.target.id).slice(0,48):String(item.target?.tagName||'target').toLowerCase();",
    "          return {id:group.id,name:[...group.names].join('/'),entryCount:group.entryCount,total:Number(item.duration)||0,input,processing,presentation,target};",
    "        }).sort((a,b)=>b.total-a.total);",
    "        const durations=rows.map(item=>item.total).sort((a,b)=>a-b);",
    "        const sampleCount=rows.length,minimumReliableLabSample=3;",
    "        const p75=sampleCount>=minimumReliableLabSample?durations[Math.min(durations.length-1,Math.ceil(durations.length*.75)-1)]:null;",
    "        const severeCandidates=rows.filter(item=>item.total>500);",
    "        const details=rows.slice(0,6).map(item=>item.name+' '+Math.round(item.total)+' ms on '+item.target+' ('+item.entryCount+' event phase(s); input '+(item.input===null?'n/a':Math.round(item.input))+', handler '+(item.processing===null?'n/a':Math.round(item.processing))+', presentation '+(item.presentation===null?'n/a':Math.round(item.presentation))+' ms]');",
    "        const warning=sampleCount>=minimumReliableLabSample&&(p75>200||severeCandidates.length>0);",
    "        const sampleQuality=sampleCount>=minimumReliableLabSample?'minimum scripted sample met':'insufficient unique interaction sample; observational only';",
    "        const detail='Current-session Event Timing only, not field INP: '+sampleCount+' unique interaction(s) from '+entries.length+' raw event entries; '+sampleQuality+'; p75='+(p75===null?'not scored':Math.round(p75)+' ms')+'; thresholds (good <=200 ms, poor >500 ms) are applied only after at least '+minimumReliableLabSample+' unique interactions. '+severeCandidates.length+' single-interaction >500 ms candidate(s) are retained for review, not scored on their own. Slowest: '+(details.join(' | ')||'no qualifying interactions captured')+'.';",
    "        window.__CURIOID_HEALTH_V2_INTERACTION_EVIDENCE={uniqueInteractions:sampleCount,rawEventEntries:entries.length,p75Ms:p75,sampleQuality,minimumReliableLabSample,severeCandidates:severeCandidates.slice(0,5)};",
    "        return {ok:!warning,warning,detail};",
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
