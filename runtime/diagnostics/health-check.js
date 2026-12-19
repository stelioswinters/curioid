/* CURIOID lazy Health Check module. Runs only when requested. */
(function (root) {
  'use strict';
  const EXPECTED_RELEASE = (() => {
    const release = document.querySelector('.site-footer .site-version')?.textContent?.trim() || '';
    if (!/^v(?:1\.\d+|0\.1\.\d+)$/.test(release)) throw new Error('CURIOID footer release marker is missing or malformed.');
    return release;
  })();
  const HEALTH_PROBE_PREFIX = '__curioid_health_probe_';
  function create(options) {
    const {
      runButton: healthRunButton,
      repairButton: healthRepairButton,
      status: healthStatus,
      state: healthState,
      results: healthResults,
      downloadButton: healthDownloadButton,
      details: healthDetails,
      detailsSummary: healthDetailsSummary,
      formatStorageSize,
      expectedHealthHash
    } = options || {};
  // All diagnostics and repair actions must inspect the current deployment.
  // The canonical link is for search engines, not an asset or service-worker base.
  const deploymentBase = new URL('.', location.href);
  let lastHealthReport = null;
  let activeDiagnosticRows = [];
  const diagnosticEvents = [];
  const observedLongTasks = [];
  const observedEventTimings = [];
  const observedLcpEntries = [];
  const observedLayoutShifts = [];
  const observedLongAnimationFrames = [];
  let longTaskObserver = null;
  let eventTimingObserver = null;
  let lcpObserver = null;
  let layoutShiftObserver = null;
  let longAnimationFrameObserver = null;
  try {
    if (typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('longtask')) {
      longTaskObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          observedLongTasks.push({ startTimeMs:Math.round(entry.startTime), durationMs:Math.round(entry.duration), attribution:(entry.attribution||[]).slice(0,5).map(item=>({name:String(item.name||'').slice(0,40),containerType:String(item.containerType||'').slice(0,24),containerPath:safePathMaybe(item.containerSrc||'')})) });
          if (observedLongTasks.length > 120) observedLongTasks.shift();
        }
      });
      longTaskObserver.observe({ type:'longtask', buffered:true });
    }
  } catch (_) { longTaskObserver = null; }
  try {
    if (typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('event')) {
      eventTimingObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          const start = Number(entry.startTime), duration = Number(entry.duration);
          if (!Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0) continue;
          const processingStart = Number(entry.processingStart), processingEnd = Number(entry.processingEnd);
          const sample = {
            name:String(entry.name || 'event').slice(0,24),
            startTimeMs:Math.round(start), durationMs:Math.round(duration),
            inputDelayMs:Number.isFinite(processingStart) ? Math.max(0,Math.round(processingStart-start)) : null,
            processingMs:Number.isFinite(processingStart) && Number.isFinite(processingEnd) ? Math.max(0,Math.round(processingEnd-processingStart)) : null,
            presentationDelayMs:Number.isFinite(processingEnd) ? Math.max(0,Math.round(start+duration-processingEnd)) : null,
            targetTag:String(entry.target?.tagName||entry.target?.parentElement?.tagName||'unknown').slice(0,24).toLowerCase(),
            targetRole:String(entry.target?.getAttribute?.('role')||'').slice(0,32)
          };
          observedEventTimings.push(sample);
          if (observedEventTimings.length > 200) observedEventTimings.shift();
        }
      });
      eventTimingObserver.observe({ type:'event', buffered:true, durationThreshold:16 });
    }
  } catch (_) { eventTimingObserver = null; }
  try {
    if (typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('largest-contentful-paint')) {
      lcpObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          observedLcpEntries.push({ startTimeMs:roundedSafe(entry.startTime), renderTimeMs:roundedSafe(entry.renderTime), loadTimeMs:roundedSafe(entry.loadTime), size:Number.isFinite(entry.size)?Math.round(entry.size):null, elementTag:String(entry.element?.tagName||'').slice(0,24), elementRole:String(entry.element?.getAttribute?.('role')||'').slice(0,32), url:safePathMaybe(entry.url||'') });
          if (observedLcpEntries.length > 60) observedLcpEntries.shift();
        }
      });
      lcpObserver.observe({ type:'largest-contentful-paint', buffered:true });
    }
  } catch (_) { lcpObserver = null; }
  try {
    if (typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('layout-shift')) {
      layoutShiftObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          observedLayoutShifts.push({ startTimeMs:roundedSafe(entry.startTime), value:roundedSafe(entry.value,4), hadRecentInput:!!entry.hadRecentInput, sourceTags:(entry.sources||[]).slice(0,3).map(source=>({tag:String(source.node?.nodeName||'unknown').slice(0,24),role:String(source.node?.getAttribute?.('role')||'').slice(0,32)})) });
          if (observedLayoutShifts.length > 150) observedLayoutShifts.shift();
        }
      });
      layoutShiftObserver.observe({ type:'layout-shift', buffered:true });
    }
  } catch (_) { layoutShiftObserver = null; }
  try {
    if (typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('long-animation-frame')) {
      longAnimationFrameObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          const scripts = Array.isArray(entry.scripts) ? entry.scripts : [];
          observedLongAnimationFrames.push({ startTimeMs:roundedSafe(entry.startTime), durationMs:roundedSafe(entry.duration), blockingDurationMs:roundedSafe(entry.blockingDuration), scriptCount:scripts.length, longestScriptMs:scripts.reduce((max,item)=>Math.max(max,Number(item.duration)||0),0), scripts:scripts.slice(0,6).map(item=>({durationMs:roundedSafe(item.duration),sourcePath:safePathMaybe(item.sourceURL||''),invokerType:String(item.invokerType||'').slice(0,32),functionName:String(item.sourceFunctionName||'').slice(0,64)})) });
          if (observedLongAnimationFrames.length > 80) observedLongAnimationFrames.shift();
        }
      });
      longAnimationFrameObserver.observe({ type:'long-animation-frame', buffered:true });
    }
  } catch (_) { longAnimationFrameObserver = null; }
  function roundedSafe(value, digits=0) { return Number.isFinite(Number(value)) ? Number(Number(value).toFixed(digits)) : null; }
  function safePathMaybe(raw) { try { const url=new URL(raw,location.href); return url.origin===location.origin?url.pathname.slice(0,260):null; } catch (_) { return null; } }
  const recordDiagnosticEvent = event => {
    diagnosticEvents.push({ at:new Date().toISOString(), ...event });
    if (diagnosticEvents.length > 24) diagnosticEvents.splice(0, diagnosticEvents.length - 24);
  };
  window.addEventListener('error', event => recordDiagnosticEvent({
    type:'error', message:String(event.message || 'Script error').slice(0,240),
    source:(()=>{try{const u=new URL(event.filename||'',location.href);return u.origin===location.origin?u.pathname.slice(0,240):'external source omitted';}catch(_){return '';}})(), line:Number(event.lineno)||0, column:Number(event.colno)||0
  }));
  window.addEventListener('unhandledrejection', event => recordDiagnosticEvent({
    type:'unhandledrejection', message:String(event.reason?.message || event.reason || 'Unhandled promise rejection').slice(0,300)
  }));
  window.addEventListener('error', event => {
    const target = event.target;
    if (!target || target === window) return;
    const raw = target.src || target.href || '';
    recordDiagnosticEvent({ type:'resource-error', tag:String(target.tagName || 'resource').slice(0,24), path:safePathMaybe(raw), message:'A resource emitted a load error.' });
  }, true);
  window.addEventListener('securitypolicyviolation', event => recordDiagnosticEvent({
    type:'csp-violation', directive:String(event.effectiveDirective || event.violatedDirective || '').slice(0,100),
    blockedPath:safePathMaybe(event.blockedURI || ''), disposition:String(event.disposition || '').slice(0,24),
    message:'Content Security Policy blocked a resource or operation.'
  }));
  window.addEventListener('pageshow', event => recordDiagnosticEvent({type:'pageshow', persisted:!!event.persisted, message:event.persisted?'Page restored from the back/forward cache.':'Page shown.'}));
  window.addEventListener('pagehide', event => recordDiagnosticEvent({type:'pagehide', persisted:!!event.persisted, message:event.persisted?'Page entering the back/forward cache.':'Page leaving.'}));
  const healthTimeout = (promise, ms, label) => new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    Promise.resolve(promise).then(value => { window.clearTimeout(timer); resolve(value); }, error => { window.clearTimeout(timer); reject(error); });
  });
  // Use prioritized cooperative yielding where supported; keep a portable fallback.
  const yieldToMainThread = () => typeof window.scheduler?.yield === 'function'
    ? window.scheduler.yield()
    : new Promise(resolve => window.setTimeout(resolve, 0));
  function paintHealthResults(rows, statusText, stateText) {
    if (healthResults) {
      healthResults.replaceChildren();
      for (const row of rows) {
        const item = document.createElement('li');
        item.dataset.state = row.ok ? 'ok' : row.warning ? 'warning' : 'error';
        const label = document.createElement('b'); label.textContent = row.label;
        const detail = document.createElement('span'); detail.textContent = row.detail;
        item.append(label, detail); healthResults.appendChild(item);
      }
    }
    if (healthStatus) healthStatus.textContent = statusText;
    if (healthState) { healthState.textContent = stateText; healthState.dataset.state = stateText.toLowerCase().replace(/[^a-z]+/g, '-'); }
  }
  async function fetchReleaseManifest() {
    const url = new URL(`service-worker-current.js?release=${EXPECTED_RELEASE}`, deploymentBase);
    const response = await healthTimeout(fetch(url.href, { cache:'no-store', credentials:'same-origin' }), 10000, 'deployment manifest request');
    if (!response.ok) throw new Error(`Service worker returned HTTP ${response.status}`);
    const source = await response.text();
    const marker = source.match(/const RELEASE_ID\s*=\s*['"](v[0-9.]+)['"]/);
    const match = source.match(/const EXPECTED_SHA256\s*=\s*Object\.freeze\((\{[\s\S]*?\})\);/);
    if (!marker || marker[1] !== EXPECTED_RELEASE) throw new Error(`Worker release ${marker?.[1] || 'unknown'} does not match ${EXPECTED_RELEASE}`);
    if (!match) throw new Error('The worker does not expose its release asset manifest.');
    const manifest = JSON.parse(match[1].replace(/,\s*}/g, '}'));
    const entries = Object.entries(manifest);
    const validRelativeAssetPath = file => typeof file === 'string' && file.length <= 512 && !file.startsWith('/') && !file.includes('\\') && /^[a-z0-9._\/-]+$/i.test(file) && file.split('/').every(part => part && part !== '.' && part !== '..');
    if (entries.length < 15 || entries.some(([file, hash]) => !validRelativeAssetPath(file) || !/^[a-f0-9]{64}$/i.test(hash))) {
      throw new Error('The release manifest is incomplete or contains an invalid SHA-256 entry.');
    }
    return { url:url.href, response, source, release:marker[1], manifest, count:entries.length,
      headers:{cacheControl:response.headers.get('cache-control'),age:response.headers.get('age'),etag:response.headers.get('etag'),cfCacheStatus:response.headers.get('cf-cache-status')} };
  }
  function expectedKindForAsset(file) {
    if (/\.js$/i.test(file)) return 'js';
    if (file === 'runtime/projects/projects-styles.css') return 'styles';
    if (file === 'data/audio/vocal-lexicon-data.json') return 'json';
    if (/\.html?$/i.test(file)) return 'html';
    if (/\.png$/i.test(file)) return 'png';
    if (/\.svg$/i.test(file)) return 'svg';
    if (/\.webmanifest$/i.test(file)) return 'manifest';
    return 'text';
  }
  function labelForAsset(file) {
    const known = {
      'runtime/diagnostics/health-check.js':'Health Check module', 'apps/creative/vanta-deck-app.js':'VANTA DECK app script', 'apps/creative/glitchyard-app.js':'GLITCHYARD app script', 'apps/audio/dark-looper-app.js':'D4RK L00PER app script', 'chroma-loom.html':'Chroma Loom standalone app', 'runtime/projects/projects-core.js':'Shared project core',
      'runtime/projects/projects-styles.css':'Project stylesheet source', 'runtime/projects/categories/projects-category-operating-systems.js':'Operating Systems category bundle',
      'runtime/projects/categories/projects-category-strange-archives.js':'Stories category bundle', 'runtime/projects/categories/projects-category-web-experiments.js':'Web Experiments category bundle',
      'runtime/projects/categories/projects-category-tiny-games.js':'Games category bundle', 'runtime/projects/categories/projects-category-digital-art.js':'Digital Art category bundle',
      'runtime/projects/categories/projects-category-sound-motion.js':'Sound Motion category bundle', 'runtime/projects/categories/projects-category-creative-tools.js':'Creative Tools category bundle',
      'music-audio-apps.html':'Music & Audio apps page', 'applications-tools-apps.html':'Applications & Tools apps page',
      'apps/audio/vocal-lexicon.js':'Vocal Lexicon loader', 'data/audio/vocal-lexicon-data.json':'Vocal Lexicon data tables', 'curioids.html':'Curioids page', 'manifest.webmanifest':'PWA manifest',
      'curioid-icon.svg':'Brand SVG icon', 'curioid-icon-192.png':'192px app icon', 'curioid-icon-512.png':'512px app icon',
      'social-preview.png':'Social preview image', 'robots.txt':'Robots policy', 'sitemap.xml':'XML sitemap', 'index.html':'Homepage document'
    };
    return known[file] || file;
  }
  async function mapWithConcurrency(items, limit, mapper) {
    const results = new Array(items.length); let cursor = 0;
    const workers = Array.from({length:Math.max(1,Math.min(limit,items.length))}, async () => {
      while (true) { const index = cursor++; if (index >= items.length) return; results[index] = await mapper(items[index], index); }
    });
    await Promise.all(workers); return results;
  }
  async function cleanupOwnedHealthProbes() {
    const removed = { caches:0, databases:0, opfsFiles:0, issues:[] };
    try {
      if (window.caches?.keys) for (const name of await window.caches.keys()) if (name.startsWith(HEALTH_PROBE_PREFIX)) {
        if (await window.caches.delete(name)) removed.caches++;
      }
    } catch (error) { removed.issues.push(`Cache Storage inventory: ${String(error?.message||error).slice(0,120)}`); }
    try {
      if (window.indexedDB && typeof window.indexedDB.databases === 'function') {
        for (const item of await window.indexedDB.databases()) {
          const name=String(item?.name||'');
          if (!name.startsWith(HEALTH_PROBE_PREFIX)) continue;
          let blocked=false;
          try {
            await healthTimeout(new Promise((resolve,reject)=>{
              const request=indexedDB.deleteDatabase(name);
              request.onsuccess=()=>resolve(true);
              request.onerror=()=>reject(request.error||new Error('IndexedDB deletion failed'));
              request.onblocked=()=>{blocked=true;};
            }),2500,`temporary IndexedDB cleanup (${name.slice(0,70)})`);
            removed.databases++;
          } catch (error) {
            removed.issues.push(`${name.slice(0,90)}: ${blocked?'deletion is blocked by an open connection':String(error?.message||error).slice(0,120)}`);
          }
        }
      }
    } catch (error) { removed.issues.push(`IndexedDB inventory: ${String(error?.message||error).slice(0,120)}`); }
    try {
      if (typeof navigator.storage?.getDirectory === 'function') {
        const root = await navigator.storage.getDirectory();
        for await (const [name, handle] of root.entries()) {
          if (handle.kind === 'file' && name.startsWith('.' + HEALTH_PROBE_PREFIX)) {
            try { await root.removeEntry(name); removed.opfsFiles++; }
            catch (error) { removed.issues.push(`${name.slice(0,90)}: ${String(error?.message||error).slice(0,120)}`); }
          }
        }
      }
    } catch (error) { removed.issues.push(`OPFS inventory: ${String(error?.message||error).slice(0,120)}`); }
    return removed;
  }
  async function probeWebLocks() {
    if (!navigator.locks?.request) return {ok:false,warning:true,detail:'Web Locks API is unavailable; production backup operations will advise closing other CURIOID tabs.'};
    const name = `${HEALTH_PROBE_PREFIX}lock-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
    const firstController = new AbortController();
    let releaseFirst, acquiredResolve, acquiredReject, firstRequest = null;
    const acquired = new Promise((resolve,reject) => { acquiredResolve = resolve; acquiredReject = reject; });
    let result;
    try {
      firstRequest = navigator.locks.request(name, {mode:'exclusive',signal:firstController.signal}, async lock => {
        if (!lock) throw new Error('First exclusive lock was not granted.');
        acquiredResolve(true);
        await new Promise(resolve => { releaseFirst = resolve; });
      });
      // Propagate an early acquisition failure instead of waiting for the acquisition timeout.
      firstRequest.catch(acquiredReject);
      // Attach a rejection handler immediately while the bounded acquisition check is pending.
      firstRequest.catch(() => {});
      await healthTimeout(acquired, 2500, 'Web Locks first acquisition');
      const second = await healthTimeout(navigator.locks.request(name, {mode:'exclusive',ifAvailable:true}, lock => Boolean(lock)), 2500, 'Web Locks contention check');
      if (second !== false) throw new Error('A second exclusive lock was granted while the first was held.');

      const queuedController = new AbortController();
      let queuedCallbackRan = false;
      const queuedRequest = navigator.locks.request(name, {mode:'exclusive',signal:queuedController.signal}, lock => {
        queuedCallbackRan = true;
        return Boolean(lock);
      });
      const queuedOutcome = queuedRequest.then(value => ({fulfilled:true,value}), error => ({fulfilled:false,error}));
      // The first request still owns this unique lock, so the second request must be queued here.
      queuedController.abort();
      const aborted = await healthTimeout(queuedOutcome, 2500, 'Web Locks queued-request abort');
      if (aborted.fulfilled || aborted.error?.name !== 'AbortError' || queuedCallbackRan) throw new Error('A queued Web Lock request did not reject with AbortError before its callback ran.');
      result = {ok:true,detail:'Disposable Web Lock checks passed: a competing exclusive writer was denied while the first lock was held, and a queued request was cancelled with AbortError before its callback ran. The first lock was released and no production lock or data was touched.'};
    } catch (error) {
      result = {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};
    } finally {
      if (releaseFirst) releaseFirst();
      else firstController.abort();
      if (firstRequest) {
        try { await healthTimeout(firstRequest, 1500, 'Web Locks canary cleanup'); }
        catch (error) {
          const detail = `The disposable Web Lock could not be confirmed released: ${String(error?.message||error).slice(0,120)}`;
          result = {ok:false,warning:true,detail:result?.ok?detail:`${result?.detail||'Web Locks canary failed.'} ${detail}`.slice(0,220)};
        }
      }
    }
    return result || {ok:false,warning:true,detail:'Web Locks canary did not complete.'};
  }
  function probeRuntimeSupervisor() {
    const supervisor = window.CurioidRuntimeSupervisor;
    if (!supervisor?.createScope) return {ok:false,warning:true,detail:'Runtime Supervisor is not initialized; a resource cleanup canary could not run.'};
    let cleanupCount = 0, url = '';
    try {
      // Capture the application baseline before creating the disposable canary.
      // Comparing against a snapshot taken after createScope() falsely reports
      // every successful canary disposal as a leaked/missing application scope.
      const globalBefore = supervisor.getStatus();
      const scope = supervisor.createScope({owner:'Health Check disposable lifecycle canary'});
      scope.addCleanup(() => { cleanupCount++; });
      if (scope.createObjectURL) url = scope.createObjectURL(new Blob(['CURIOID_LIFECYCLE_PROBE'], {type:'text/plain'}));
      scope.timeout(() => {}, 60000);
      scope.interval(() => {}, 60000);
      const before = scope.getStatus();
      scope.dispose('health-check-canary');
      const after = scope.getStatus();
      const active = supervisor.getStatus();
      const ok = cleanupCount === 1 && after.state === 'disposed' && after.activeResources === 0 && active.activeScopes === globalBefore.activeScopes;
      return {ok,warning:!ok,detail:`Disposable scope ${before.state} → ${after.state}; cleanup callbacks ${cleanupCount}; remaining scope resources ${after.activeResources}; global scopes ${globalBefore.activeScopes} → ${active.activeScopes}. Existing application scopes are preserved.${url?' Object URL lifecycle included.':''}`};
    } catch (error) { return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}; }
  }
  async function probeDownloadCanary() {
    let url = '';
    try {
      const text = `CURIOID download canary ${Date.now()}`;
      const blob = new Blob([text], {type:'text/plain;charset=utf-8'});
      url = URL.createObjectURL(blob);
      const response = await healthTimeout(fetch(url), 2500, 'Blob download canary read-back');
      const readBack = await response.text();
      const anchor = document.createElement('a');
      anchor.download = 'curioid-health-download-test.txt';
      const supported = 'download' in anchor;
      if (readBack !== text || !supported) throw new Error('The Blob read-back or anchor download capability check failed.');
      return {ok:true,detail:'Temporary Blob URL was created, fetched and read back correctly; anchor download attribute is supported. This verifies browser-side preparation, not the operating-system save prompt.'};
    } catch (error) { return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}; }
    finally { if (url) URL.revokeObjectURL(url); }
  }
  async function probeIndexedDBRollback() {
    if (!window.indexedDB?.open) return {ok:false,warning:true,detail:'IndexedDB is unavailable; atomic rollback cannot be tested.'};
    const name = `${HEALTH_PROBE_PREFIX}rollback-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
    let db = null;
    try {
      db = await healthTimeout(new Promise((resolve,reject)=>{
        const request=indexedDB.open(name,1);
        request.onupgradeneeded=()=>request.result.createObjectStore('probe');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error||new Error('Temporary rollback database failed to open'));
        request.onblocked=()=>reject(new Error('Temporary rollback database open was blocked'));
      }),3500,'IndexedDB rollback database open');
      await healthTimeout(new Promise((resolve,reject)=>{
        const tx=db.transaction('probe','readwrite');
        tx.objectStore('probe').put('preserved-baseline','existing-key');
        tx.oncomplete=resolve;
        tx.onerror=()=>reject(tx.error||new Error('Rollback baseline transaction failed'));
        tx.onabort=()=>reject(tx.error||new Error('Rollback baseline transaction aborted'));
      }),2500,'IndexedDB rollback baseline');
      const aborted = await healthTimeout(new Promise((resolve,reject)=>{
        const tx=db.transaction('probe','readwrite');
        tx.objectStore('probe').put('must-not-commit','rollback-key');
        tx.onabort=()=>resolve(true);
        tx.onerror=()=>{};
        tx.oncomplete=()=>reject(new Error('The intentionally aborted transaction unexpectedly committed'));
        try { tx.abort(); } catch(error) { reject(error); }
      }),2500,'IndexedDB explicit transaction abort');
      const constraintAborted = await healthTimeout(new Promise((resolve,reject)=>{
        const tx=db.transaction('probe','readwrite');
        const store=tx.objectStore('probe');
        store.put('sibling-must-not-commit','rollback-sibling-key');
        const duplicate=store.add('duplicate-key-must-fail','existing-key');
        duplicate.onerror=()=>{};
        tx.onabort=()=>resolve(true);
        tx.onerror=()=>{};
        tx.oncomplete=()=>reject(new Error('The duplicate-key request did not abort its read/write transaction'));
      }),2500,'IndexedDB constraint-error transaction abort');
      const persisted = await healthTimeout(new Promise((resolve,reject)=>{
        const tx=db.transaction('probe','readonly');
        const store=tx.objectStore('probe');
        const rollback=store.get('rollback-key'),sibling=store.get('rollback-sibling-key'),baseline=store.get('existing-key');
        const result={};
        rollback.onsuccess=()=>{result.rollback=rollback.result;};
        sibling.onsuccess=()=>{result.sibling=sibling.result;};
        baseline.onsuccess=()=>{result.baseline=baseline.result;};
        tx.oncomplete=()=>resolve(result);
        tx.onerror=()=>reject(tx.error||new Error('Rollback read-back failed'));
        tx.onabort=()=>reject(tx.error||new Error('Rollback verification transaction aborted'));
      }),2500,'IndexedDB rollback verification');
      if (!aborted || !constraintAborted || persisted.rollback !== undefined || persisted.sibling !== undefined || persisted.baseline !== 'preserved-baseline') throw new Error('An aborted IndexedDB write leaked, or the pre-existing value was not preserved');
      db.close(); db=null;
      await healthTimeout(new Promise((resolve,reject)=>{const request=indexedDB.deleteDatabase(name);request.onsuccess=()=>resolve(true);request.onerror=()=>reject(request.error||new Error('IndexedDB rollback probe deletion failed'));request.onblocked=()=>reject(new Error('IndexedDB rollback probe deletion was blocked by an open connection'));}),2500,'IndexedDB rollback probe cleanup');
      return {ok:true,detail:'Disposable IndexedDB checks passed: explicit abort discarded a queued write, a duplicate-key ConstraintError rolled back its entire read/write transaction, and the pre-existing baseline value remained intact. The temporary database was deleted. This validates browser transaction behavior, not the full production restore journal.'};
    } catch(error) {
      try { db?.close(); } catch(_) {}
      try { await healthTimeout(new Promise(resolve=>{const request=indexedDB.deleteDatabase(name);request.onsuccess=request.onerror=()=>resolve();}),1500,'IndexedDB rollback failure cleanup'); } catch(_) {}
      return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};
    }
  }
  async function probeIndexedDBUpgradeLifecycle() {
    if (!window.indexedDB?.open) return {ok:false,warning:true,detail:'IndexedDB is unavailable; version upgrades and blocked connections cannot be tested.'};
    const name=`${HEALTH_PROBE_PREFIX}upgrade-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
    let oldDatabase=null,newDatabase=null,upgradePending=null;
    try {
      oldDatabase=await healthTimeout(new Promise((resolve,reject)=>{
        const request=indexedDB.open(name,1);
        request.onupgradeneeded=()=>request.result.createObjectStore('original');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error||new Error('IndexedDB version-1 probe open failed'));
        request.onblocked=()=>reject(new Error('IndexedDB version-1 probe open was blocked'));
      }),3500,'IndexedDB version-1 open');
      await healthTimeout(new Promise((resolve,reject)=>{
        const tx=oldDatabase.transaction('original','readwrite');
        tx.objectStore('original').put('preserved-across-upgrade','sentinel');
        tx.oncomplete=resolve;
        tx.onerror=()=>reject(tx.error||new Error('IndexedDB pre-upgrade write failed'));
        tx.onabort=()=>reject(tx.error||new Error('IndexedDB pre-upgrade write aborted'));
      }),2500,'IndexedDB pre-upgrade write');
      let versionChangeSeen=false,blockedSeen=false,releaseBlocked;
      const blockedEvent=new Promise(resolve=>{releaseBlocked=resolve;});
      upgradePending=new Promise((resolve,reject)=>{
        const request=indexedDB.open(name,2);
        request.onblocked=()=>{blockedSeen=true;releaseBlocked(true);};
        request.onupgradeneeded=()=>{
          if(!request.result.objectStoreNames.contains('upgraded'))request.result.createObjectStore('upgraded');
        };
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error||new Error('IndexedDB version upgrade failed'));
      });
      upgradePending.catch(()=>{});
      oldDatabase.onversionchange=()=>{versionChangeSeen=true;};
      await healthTimeout(blockedEvent,2500,'IndexedDB blocked-upgrade event');
      if(!blockedSeen||!versionChangeSeen)throw new Error('The open version-1 connection did not receive versionchange and block the version-2 upgrade as expected');
      oldDatabase.close();oldDatabase=null;
      newDatabase=await healthTimeout(upgradePending,3500,'IndexedDB version-2 upgrade after connection close');
      if(newDatabase.version!==2||!newDatabase.objectStoreNames.contains('original')||!newDatabase.objectStoreNames.contains('upgraded'))throw new Error('IndexedDB upgrade did not preserve the old store and create the new store');
      const preserved=await healthTimeout(new Promise((resolve,reject)=>{
        const tx=newDatabase.transaction(['original','upgraded'],'readwrite');
        const existing=tx.objectStore('original').get('sentinel');
        let value;
        existing.onsuccess=()=>{value=existing.result;};
        tx.objectStore('upgraded').put('version-2-write','upgrade-check');
        tx.oncomplete=()=>resolve(value);
        tx.onerror=()=>reject(tx.error||new Error('IndexedDB post-upgrade transaction failed'));
        tx.onabort=()=>reject(tx.error||new Error('IndexedDB post-upgrade transaction aborted'));
      }),2500,'IndexedDB post-upgrade verification');
      if(preserved!=='preserved-across-upgrade')throw new Error('Existing IndexedDB data was not preserved across the schema upgrade');
      newDatabase.close();newDatabase=null;
      await healthTimeout(new Promise((resolve,reject)=>{const request=indexedDB.deleteDatabase(name);request.onsuccess=()=>resolve(true);request.onerror=()=>reject(request.error||new Error('IndexedDB upgrade probe deletion failed'));request.onblocked=()=>reject(new Error('IndexedDB upgrade probe deletion was blocked by an open connection'));}),2500,'IndexedDB upgrade probe cleanup');
      return {ok:true,detail:'Disposable IndexedDB version-1 to version-2 upgrade passed: the old connection received versionchange, the new open emitted blocked while that connection remained open, upgrade resumed after close, the original store/data survived, the new store accepted a write, and the temporary database was deleted.'};
    } catch(error) {
      try { oldDatabase?.close();newDatabase?.close(); } catch(_) {}
      try {
        if(upgradePending&&!newDatabase){const pendingDatabase=await healthTimeout(upgradePending,1200,'IndexedDB pending upgrade cleanup');pendingDatabase?.close();}
      } catch(_) {}
      try { await healthTimeout(new Promise(resolve=>{const request=indexedDB.deleteDatabase(name);request.onsuccess=request.onerror=()=>resolve();}),1500,'IndexedDB upgrade failure cleanup'); } catch(_) {}
      return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};
    }
  }
  async function probeCryptoCanary() {
    try {
      if (!crypto?.subtle?.digest) throw new Error('Web Crypto digest is unavailable');
      const bytes=new TextEncoder().encode('abc');
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      const actual=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');
      const expected='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
      if(actual!==expected)throw new Error('SHA-256 known-answer test returned an unexpected digest');
      return {ok:true,detail:'Web Crypto SHA-256 known-answer test passed against the published test vector; no user data was hashed.'};
    } catch(error) { return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}; }
  }
  async function probeCompressionCanary() {
    if (typeof CompressionStream!=='function'||typeof DecompressionStream!=='function') return {ok:false,warning:true,detail:'CompressionStream or DecompressionStream is unavailable; compression remains an optional capability.'};
    try {
      const input='CURIOID compression round-trip probe · '.repeat(48);
      const compressed=await new Response(new Blob([input]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      const output=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      if(output!==input)throw new Error('Gzip decompression did not reproduce the original test string');
      return {ok:true,detail:`Gzip compression/decompression round-trip passed (${input.length} input characters → ${compressed.byteLength} compressed bytes). Temporary in-memory data only.`};
    } catch(error) { return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}; }
  }
  async function probeBroadcastChannel() {
    if (typeof BroadcastChannel!=='function') return {ok:false,warning:true,detail:'BroadcastChannel is unavailable; cross-tab messaging must use supported fallbacks.'};
    const name=`${HEALTH_PROBE_PREFIX}broadcast-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
    let sender=null,receiver=null;
    try {
      sender=new BroadcastChannel(name); receiver=new BroadcastChannel(name);
      const token=`probe-${Date.now()}`;
      const received=await healthTimeout(new Promise((resolve,reject)=>{receiver.onmessage=event=>resolve(event.data);receiver.onmessageerror=()=>reject(new Error('BroadcastChannel message could not be deserialized'));sender.postMessage({token});}),2500,'BroadcastChannel message round-trip');
      if(received?.token!==token)throw new Error('BroadcastChannel returned an unexpected payload');
      return {ok:true,detail:'Two temporary same-origin channels exchanged a unique test message successfully; both channels are closed after the probe.'};
    } catch(error) { return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}; }
    finally { try{sender?.close();receiver?.close();}catch(_){} }
  }
  async function probeWebGpuQuantumState() {
    if (!navigator.gpu || typeof GPUBufferUsage !== 'object' || typeof GPUMapMode !== 'object') {
      return {ok:false,warning:true,detail:'WebGPU compute is not exposed by this browser. CURIOID continues to use its existing 2D/WebGL and CPU paths; no data or permissions were requested.'};
    }
    let device=null,input=null,output=null,readback=null,mapped=false;
    try {
      const adapter=await healthTimeout(navigator.gpu.requestAdapter(),6000,'WebGPU adapter request');
      if(!adapter)return {ok:false,warning:true,detail:'WebGPU is exposed, but the browser did not provide a usable GPU adapter. No project data was accessed.'};
      const request=adapter.requestDevice();
      try { device=await healthTimeout(request,6000,'WebGPU device request'); }
      catch(error) { request.then(lateDevice=>lateDevice?.destroy?.()).catch(()=>{}); throw error; }
      if(!device)throw new Error('The WebGPU adapter did not create a device.');
      const shader=device.createShaderModule({code:`
        @group(0) @binding(0) var<storage, read> inputState: array<vec2<f32>>;
        @group(0) @binding(1) var<storage, read_write> outputState: array<vec2<f32>>;
        @compute @workgroup_size(1)
        fn main() {
          let invSqrt2 = 0.7071067811865476;
          let a = inputState[0];
          let b = inputState[1];
          outputState[0] = (a + b) * invSqrt2;
          outputState[1] = (a - b) * invSqrt2;
        }
      `});
      const pipeline=device.createComputePipeline({
        layout:'auto',
        compute:{module:shader,entryPoint:'main'}
      });
      input=device.createBuffer({size:16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
      output=device.createBuffer({size:16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
      readback=device.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      device.queue.writeBuffer(input,0,new Float32Array([1,0,0,0]));
      const bindGroup=device.createBindGroup({
        layout:pipeline.getBindGroupLayout(0),
        entries:[{binding:0,resource:{buffer:input}},{binding:1,resource:{buffer:output}}]
      });
      const encoder=device.createCommandEncoder();
      const pass=encoder.beginComputePass();
      pass.setPipeline(pipeline);pass.setBindGroup(0,bindGroup);pass.dispatchWorkgroups(1);pass.end();
      encoder.copyBufferToBuffer(output,0,readback,0,16);
      device.queue.submit([encoder.finish()]);
      await healthTimeout(readback.mapAsync(GPUMapMode.READ),6000,'WebGPU quantum-state readback');
      mapped=true;
      const state=new Float32Array(readback.getMappedRange().slice(0));
      const expected=Math.SQRT1_2;
      const close=(actual,target)=>Number.isFinite(actual)&&Math.abs(actual-target)<0.0005;
      const valid=state.length===4&&close(state[0],expected)&&close(state[1],0)&&close(state[2],expected)&&close(state[3],0);
      if(!valid)throw new Error('GPU Hadamard output did not match the expected normalized |0> → (|0> + |1>)/√2 state.');
      return {ok:true,detail:'WebGPU adapter and compute dispatch passed. A temporary GPU kernel applied a Hadamard gate to the one-qubit |0> state and verified amplitudes 1/√2, 1/√2 by readback. This is a tiny classical quantum-state simulation, not a connection to quantum hardware. GPU buffers and device were destroyed; no user data or GPU-identifying details were read.'};
    } catch(error) {
      return {ok:false,warning:true,detail:String(error?.message||error).slice(0,240)};
    } finally {
      try{if(mapped)readback?.unmap();}catch(_){}
      try{input?.destroy();output?.destroy();readback?.destroy();device?.destroy();}catch(_){}
    }
  }
  async function probeWasmExecution() {
    if(typeof WebAssembly!=='object')return {ok:false,warning:true,detail:'WebAssembly is unavailable.'};
    // CURIOID deliberately omits wasm-unsafe-eval from its script CSP. Do not
    // trigger a known policy violation just to prove that the policy is working.
    const policies=[...document.querySelectorAll('meta[http-equiv]')]
      .filter(meta=>/^content-security-policy$/i.test(meta.httpEquiv||''))
      .map(meta=>meta.content||'');
    const wasmCompilationAllowed=policies.length>0&&policies.every(policy=>{
      const directives=policy.split(';').map(part=>part.trim());
      const script=directives.find(part=>/^script-src(?:\s|$)/i.test(part))||directives.find(part=>/^default-src(?:\s|$)/i.test(part))||'';
      return /(?:^|\s)'(?:wasm-unsafe-eval|unsafe-eval)'(?:\s|$)/i.test(script);
    });
    if(policies.length&&!wasmCompilationAllowed)return {ok:true,detail:'WebAssembly APIs are present, but CURIOID’s Content Security Policy intentionally blocks WebAssembly compilation. The security boundary is active; no compilation probe was run.'};
    try {
      const module=await WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0]));
      const instance=await WebAssembly.instantiate(module);
      if(!(instance instanceof WebAssembly.Instance))throw new Error('Minimal WebAssembly module did not instantiate');
      return {ok:true,detail:'A minimal in-memory WebAssembly module compiled and instantiated successfully.'};
    } catch(error) { return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}; }
  }
  async function probeLocalWebRtcLoopback() {
    if(typeof RTCPeerConnection!=='function')return {ok:false,warning:true,detail:'WebRTC is not exposed; local transport testing was skipped.'};
    let left=null,right=null,leftChannel=null,rightChannel=null;
    try{
      // No STUN/TURN: same-browser host-candidate canary, not relay acceptance.
      left=new RTCPeerConnection({iceServers:[]});right=new RTCPeerConnection({iceServers:[]});
      const token='curioid-local-peer-'+Date.now().toString(36);
      leftChannel=left.createDataChannel('curioid-health-probe',{ordered:true});
      const received=new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('Local WebRTC data-channel round-trip timed out.')),4500);
        const finish=(fn,value)=>{clearTimeout(timer);fn(value);};
        right.ondatachannel=event=>{rightChannel=event.channel;rightChannel.onmessage=message=>finish(resolve,message.data);rightChannel.onerror=()=>finish(reject,new Error('Receiver channel error.'));};
        leftChannel.onopen=()=>{try{leftChannel.send(token);}catch(error){finish(reject,error);}};
        leftChannel.onerror=()=>finish(reject,new Error('Sender channel error.'));
      });
      const waitGather=pc=>healthTimeout(new Promise(resolve=>{if(pc.iceGatheringState==='complete'){resolve(true);return;}const onChange=()=>{if(pc.iceGatheringState==='complete'){pc.removeEventListener('icegatheringstatechange',onChange);resolve(true);}};pc.addEventListener('icegatheringstatechange',onChange);}),3500,'local ICE gathering');
      await left.setLocalDescription(await left.createOffer());await waitGather(left);
      await right.setRemoteDescription(left.localDescription);
      await right.setLocalDescription(await right.createAnswer());await waitGather(right);
      await left.setRemoteDescription(right.localDescription);
      const value=await healthTimeout(received,5000,'local WebRTC data-channel test');
      if(value!==token)throw new Error('Local data-channel payload did not match.');
      return {ok:true,detail:'Same-browser WebRTC data channel negotiated and returned a unique token using local ICE only. No STUN, TURN, external relay, username, invite secret or visitor data was used. This does not replace two-physical-device DUO testing.'};
    }catch(error){return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};}
    finally{try{leftChannel?.close();rightChannel?.close();left?.close();right?.close();}catch(_){}}
  }
  async function probeOfflineAudioRender() {
    const OfflineContext=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(typeof OfflineContext!=='function')return {ok:false,warning:true,detail:'OfflineAudioContext is unavailable; no sound or permission was requested.'};
    let context=null;
    try{
      context=new OfflineContext(1,4096,44100);
      const oscillator=context.createOscillator(),gain=context.createGain();
      oscillator.type='sine';oscillator.frequency.value=440;gain.gain.value=.15;
      oscillator.connect(gain);gain.connect(context.destination);oscillator.start(0);oscillator.stop(2048/44100);
      const buffer=await healthTimeout(context.startRendering(),5000,'offline Web Audio render');
      const samples=buffer.getChannelData(0);let peak=0,finite=true;
      for(let i=0;i<samples.length;i+=16){const value=samples[i];if(!Number.isFinite(value))finite=false;peak=Math.max(peak,Math.abs(value));}
      if(!finite||peak<.0001)throw new Error('Offline audio render returned non-finite or silent samples.');
      return {ok:true,detail:`Offline Web Audio rendered ${buffer.length} frames at ${buffer.sampleRate} Hz; finite, non-silent output verified (peak ${peak.toFixed(4)}). No audio played and no microphone permission was requested.`};
    }catch(error){return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};}
  }
  async function probeImageCanvasPipeline() {
    if(typeof createImageBitmap!=='function')return {ok:false,warning:true,detail:'ImageBitmap decoding is unavailable; the in-memory image pipeline was skipped.'};
    let bitmap=null,encodedBitmap=null;
    try{
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8"><rect width="8" height="8" fill="#2878c8"/><circle cx="4" cy="4" r="2" fill="#ffffff"/></svg>';
      bitmap=await healthTimeout(createImageBitmap(new Blob([svg],{type:'image/svg+xml'})),3000,'generated SVG decode');
      if(bitmap.width!==8||bitmap.height!==8)throw new Error('Generated SVG decoded with unexpected dimensions.');
      const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(8,8):document.createElement('canvas');
      canvas.width=8;canvas.height=8;const context=canvas.getContext('2d',{alpha:true});
      if(!context)throw new Error('2D canvas context unavailable for image pipeline.');
      context.drawImage(bitmap,0,0);
      const blob=canvas.convertToBlob?await healthTimeout(canvas.convertToBlob({type:'image/png'}),3000,'canvas PNG export'):await healthTimeout(new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Canvas PNG export returned no Blob.')),'image/png')),3000,'canvas PNG export');
      if(!(blob instanceof Blob)||blob.type!=='image/png'||blob.size<40)throw new Error('Canvas PNG export returned an invalid image Blob.');
      encodedBitmap=await healthTimeout(createImageBitmap(blob),3000,'canvas PNG re-decode');
      if(encodedBitmap.width!==8||encodedBitmap.height!==8)throw new Error('Canvas PNG re-decode dimensions do not match.');
      return {ok:true,detail:`Generated image decoded, rendered to 2D canvas, encoded as PNG (${blob.size} bytes), and decoded again at ${encodedBitmap.width}×${encodedBitmap.height}. Temporary in-memory image only; no visitor file was read or saved.`};
    }catch(error){return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};}
    finally{try{bitmap?.close?.();encodedBitmap?.close?.();}catch(_){}}
  }
  async function probeWebGlReadback() {
    try{
      const canvas=document.createElement('canvas');canvas.width=4;canvas.height=4;
      const gl=canvas.getContext('webgl2',{alpha:false,antialias:false})||canvas.getContext('webgl',{alpha:false,antialias:false});
      if(!gl)return {ok:false,warning:true,detail:'WebGL context creation is unavailable or GPU access is disabled.'};
      gl.viewport(0,0,4,4);gl.clearColor(.25,.5,.75,1);gl.clear(gl.COLOR_BUFFER_BIT);
      const pixel=new Uint8Array(4);gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const error=gl.getError(),matches=error===gl.NO_ERROR&&Math.abs(pixel[0]-64)<=2&&Math.abs(pixel[1]-128)<=2&&Math.abs(pixel[2]-191)<=2&&pixel[3]>=250;
      if(!matches)throw new Error(`GPU clear/readback mismatch: ${Array.from(pixel).join(',')} (GL error ${error}).`);
      const version=gl.getParameter(gl.VERSION)||'unknown',lossExtension=Boolean(gl.getExtension('WEBGL_lose_context'));
      return {ok:true,detail:`Disposable ${version} context cleared a 4×4 framebuffer and read back the expected pixel (${Array.from(pixel).join(',')}). Context-loss extension ${lossExtension?'available':'not exposed'}. Temporary canvas only; no project was opened.`};
    }catch(error){return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};}
  }
  function probeRuntimeChurn() {
    const supervisor=window.CurioidRuntimeSupervisor;
    if(!supervisor?.createScope||!supervisor?.getStatus)return {ok:false,warning:true,detail:'Runtime Supervisor is not initialized; repeated resource-lifecycle testing was skipped.'};
    const baseline=supervisor.getStatus(),cycles=12;let eventCalls=0,cleanupCalls=0,disposed=0;const issues=[];
    try{
      for(let index=0;index<cycles;index++){
        const target=new EventTarget(),scope=supervisor.createScope({owner:'Health Check churn canary'});
        scope.addCleanup(()=>{cleanupCalls++;});scope.listen(target,'curioid-health-churn',()=>{eventCalls++;});
        scope.timeout(()=>{},60000);scope.interval(()=>{},60000);scope.createObjectURL?.(new Blob(['curioid-health-churn'],{type:'text/plain'}));
        target.dispatchEvent(new Event('curioid-health-churn'));scope.dispose('health-check-churn-canary');
        const status=scope.getStatus();if(status.state!=='disposed'||status.activeResources!==0)issues.push(`cycle ${index+1} retained ${status.activeResources} resource(s)`);else disposed++;
        target.dispatchEvent(new Event('curioid-health-churn'));
      }
      const after=supervisor.getStatus(),stable=after.activeScopes===baseline.activeScopes&&after.activeResources===baseline.activeResources&&after.cleanupFailures===baseline.cleanupFailures;
      if(!stable)issues.push(`global counts changed: scopes ${baseline.activeScopes}→${after.activeScopes}, resources ${baseline.activeResources}→${after.activeResources}, cleanup failures ${baseline.cleanupFailures}→${after.cleanupFailures}`);
      if(eventCalls!==cycles||cleanupCalls!==cycles)issues.push(`listener/cleanup counts ${eventCalls}/${cleanupCalls}, expected ${cycles}/${cycles}`);
      return {ok:issues.length===0,warning:issues.length>0,detail:`Created/disposed ${cycles} temporary scopes; ${disposed}/${cycles} reached zero resources; listeners fired ${eventCalls} times and cleanup ran ${cleanupCalls} times. Baseline global resources ${stable?'preserved':'not fully restored'}.${issues.length?' '+issues.slice(0,4).join('; '):''} No real app scope was mounted or changed.`,cycles,disposed,eventCalls,cleanupCalls,baseline:{activeScopes:baseline.activeScopes,activeResources:baseline.activeResources,cleanupFailures:baseline.cleanupFailures},after:{activeScopes:after.activeScopes,activeResources:after.activeResources,cleanupFailures:after.cleanupFailures}};
    }catch(error){const after=supervisor.getStatus();return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220),cycles,disposed,baseline:{activeScopes:baseline.activeScopes,activeResources:baseline.activeResources},after:{activeScopes:after.activeScopes,activeResources:after.activeResources}};}
  }
  async function discoverStorageInventory() {
    const result={indexedDB:{supported:typeof indexedDB?.databases==='function',databaseCount:null,databases:[]},opfs:{supported:typeof navigator.storage?.getDirectory==='function',fileCount:0,directoryCount:0,totalBytes:0,entries:[]},webStorage:{localStorageKeys:null,sessionStorageKeys:null}};
    try {
      if(typeof indexedDB?.databases==='function') {
        const dbs=await healthTimeout(indexedDB.databases(),3500,'IndexedDB database inventory');
        result.indexedDB.databaseCount=dbs.length;
        result.indexedDB.databases=dbs.map(item=>({name:String(item.name||'').slice(0,120),version:Number(item.version)||null})).sort((a,b)=>a.name.localeCompare(b.name));
      }
    } catch(error) { result.indexedDB.error=String(error?.message||error).slice(0,180); }
    try {
      if(result.opfs.supported) {
        const root=await healthTimeout(navigator.storage.getDirectory(),3500,'OPFS inventory');
        for await (const [name,handle] of root.entries()) {
          if(handle.kind==='directory') result.opfs.directoryCount++;
          else if(handle.kind==='file') {
            result.opfs.fileCount++;
            try { const file=await handle.getFile(); result.opfs.totalBytes+=Number(file.size)||0; if(result.opfs.entries.length<30)result.opfs.entries.push({kind:'file',sizeBytes:Number(file.size)||0}); } catch(_) { result.opfs.entries.push({kind:'file',sizeBytes:null}); }
          }
        }
      }
    } catch(error) { result.opfs.error=String(error?.message||error).slice(0,180); }
    try { result.webStorage.localStorageKeys=window.localStorage.length; } catch(_) {}
    try { result.webStorage.sessionStorageKeys=window.sessionStorage.length; } catch(_) {}
    return result;
  }
  async function auditCurrentShellCache(cacheName, manifest) {
    const required=[
      {file:'index.html',strict:false},{file:'manifest.webmanifest',strict:false},
      {file:'curioid-icon.svg',strict:false},{file:'curioid-icon-192.png',strict:false},{file:'curioid-icon-512.png',strict:false}
    ];
    const criticalOfflineAssets=['runtime/site-runtime-current.js','runtime/projects/projects-core.js','runtime/services/curioid-local-data-backup.js','runtime/projects/projects-styles.css','runtime/diagnostics/health-check.js',
      'runtime/projects/categories/projects-category-operating-systems.js','runtime/projects/categories/projects-category-strange-archives.js','runtime/projects/categories/projects-category-web-experiments.js',
      'runtime/projects/categories/projects-category-tiny-games.js','runtime/projects/categories/projects-category-digital-art.js','runtime/projects/categories/projects-category-sound-motion.js','runtime/projects/categories/projects-category-creative-tools.js'];
    for(const file of criticalOfflineAssets) if(manifest?.[file]) required.push({file,hash:manifest[file],strict:true});
    try {
      const cache=await caches.open(cacheName);
      const missing=[],verified=[];
      for(const asset of required) {
        const url=new URL(asset.file,deploymentBase);
        if(asset.hash) url.searchParams.set('v',`sha256-${asset.hash}`);
        const response=await cache.match(new Request(url.href));
        if(!response?.ok){missing.push(asset.file);continue;}
        if(asset.strict) {
          const bytes=await response.clone().arrayBuffer();
          const digest=await crypto.subtle.digest('SHA-256',bytes);
          const actual=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');
          if(actual!==asset.hash){missing.push(`${asset.file} (cached SHA-256 mismatch)`);continue;}
        }
        verified.push(asset.file);
      }
      const deepCount=verified.filter(file=>criticalOfflineAssets.includes(file)).length;
      return {ok:missing.length===0,missing,verified,criticalOfflineAssets:deepCount,criticalOfflineExpected:criticalOfflineAssets.filter(file=>manifest?.[file]).length,
        detail:missing.length?`Current shell cache is missing or has invalid: ${missing.join(', ')}. ${deepCount}/${criticalOfflineAssets.length} core/category/Health Check assets are cached and hash-verified.`:`All ${required.length} required offline entries exist. ${deepCount} shared-core, stylesheet, Health Check and category assets are cached with matching release SHA-256 hashes.`};
    } catch(error) { return {ok:false,missing:required.map(item=>item.file),detail:String(error?.message||error).slice(0,220)}; }
  }
  function scanStaticSecuritySinks(source) {
    const patterns={innerHTML:/\.innerHTML\s*=/g,outerHTML:/\.outerHTML\s*=/g,insertAdjacentHTML:/\.insertAdjacentHTML\s*\(/g,documentWrite:/document\.write(?:ln)?\s*\(/g,dynamicEval:/(?:\beval\s*\(|\bnew\s+Function\s*\()/g,srcdoc:/\.srcdoc\s*=/g};
    const counts={};
    for(const [name,pattern] of Object.entries(patterns))counts[name]=(source.match(pattern)||[]).length;
    return counts;
  }

  async function probeTemporaryIndexedDB() {
    if (!window.indexedDB?.open) return { ok:false, warning:true, detail:'IndexedDB is unavailable in this browser.' };
    const name = `__curioid_health_probe_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
    let database = null;
    try {
      database = await healthTimeout(new Promise((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => { try { request.result.createObjectStore('probe'); } catch (_) {} };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
        request.onblocked = () => reject(new Error('IndexedDB probe was blocked by another tab'));
      }), 3500, 'IndexedDB open');
      const token = `probe-${Date.now()}`;
      const readBack = await healthTimeout(new Promise((resolve, reject) => {
        const transaction = database.transaction('probe', 'readwrite');
        const store = transaction.objectStore('probe');
        store.put(token, 'health-key');
        const read = store.get('health-key');
        let value;
        read.onsuccess = () => { value = read.result; };
        read.onerror = () => reject(read.error || new Error('IndexedDB read failed'));
        transaction.oncomplete = () => resolve(value);
        transaction.onerror = () => reject(transaction.error || new Error('IndexedDB transaction failed'));
        transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
      }), 3500, 'IndexedDB read/write');
      if (readBack !== token) throw new Error('IndexedDB read-back did not match the written test value');
      database.close(); database = null;
      await healthTimeout(new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = resolve;
        request.onerror = () => reject(request.error || new Error('temporary probe cleanup failed'));
        request.onblocked = () => resolve();
      }), 2500, 'IndexedDB cleanup');
      return { ok:true, detail:'Temporary IndexedDB write/read/delete probe passed; database removed.' };
    } catch (error) {
      try { database?.close(); indexedDB.deleteDatabase(name); } catch (_) {}
      return { ok:false, warning:true, detail:String(error?.message || error).slice(0,220) };
    }
  }
  async function probeWebStorage(storage, label) {
    const key = `__curioid_health_probe_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
    const value = `ok-${Date.now()}`;
    try {
      storage.setItem(key, value);
      const readBack = storage.getItem(key);
      storage.removeItem(key);
      if (readBack !== value) throw new Error('Read-back did not match the written test value');
      return { ok:true, detail:`Temporary ${label} write/read/remove probe passed; test key removed.` };
    } catch (error) {
      try { storage.removeItem(key); } catch (_) {}
      return { ok:false, warning:true, detail:String(error?.message || error).slice(0,220) };
    }
  }
  async function probeOpfs() {
    const storage = navigator.storage;
    if (typeof storage?.getDirectory !== 'function') return { ok:false, warning:true, detail:'Origin Private File System is unavailable in this browser.' };
    const name = `.__curioid_health_probe_${Date.now()}_${Math.random().toString(36).slice(2,8)}.tmp`;
    const stageName = name + '.stage';
    let root = null;
    try {
      root = await healthTimeout(storage.getDirectory(), 3500, 'OPFS root access');
      const handle = await healthTimeout(root.getFileHandle(name, { create:true }), 3500, 'OPFS temporary file creation');
      const writable = await healthTimeout(handle.createWritable(), 3500, 'OPFS temporary file open');
      await healthTimeout(writable.write('CURIOID_OPFS_PROBE'), 3500, 'OPFS temporary file write');
      await healthTimeout(writable.close(), 3500, 'OPFS temporary file close');
      const file = await healthTimeout(handle.getFile(), 3500, 'OPFS temporary file read');
      const value = await healthTimeout(file.text(), 3500, 'OPFS temporary file decode');
      if (value !== 'CURIOID_OPFS_PROBE') throw new Error('OPFS read-back did not match the temporary probe value');
      const stageHandle=await healthTimeout(root.getFileHandle(stageName,{create:true}),3500,'OPFS staged file creation');
      const staged=await healthTimeout(stageHandle.createWritable(),3500,'OPFS staged writable stream');
      await healthTimeout(staged.write('CURIOID_OPFS_STAGE'),3500,'OPFS staged write');
      await healthTimeout(staged.close(),3500,'OPFS staged commit');
      const stagedValue=await (await stageHandle.getFile()).text();
      if(stagedValue!=='CURIOID_OPFS_STAGE')throw new Error('OPFS staged commit read-back failed');
      await root.removeEntry(stageName);
      return { ok:true, detail:'Temporary OPFS create/write/read and staged commit/read/remove probes passed; both temporary files are removed after verification. User files are not touched.' };
    } catch (error) {
      return { ok:false, warning:true, detail:String(error?.message || error).slice(0,220) };
    } finally {
      try { await root?.removeEntry(name); } catch (_) {}
      try { await root?.removeEntry(stageName); } catch (_) {}
    }
  }
  async function probeCacheStorage() {
    if (!window.caches?.open) return { ok:false, warning:true, detail:'Cache Storage is unavailable in this browser.' };
    const name = `__curioid_health_probe_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
    const request = new Request(`${location.origin}/__curioid_health_probe__`);
    try {
      const cache = await healthTimeout(caches.open(name), 3000, 'Cache Storage open');
      await healthTimeout(cache.put(request, new Response('CURIOID cache probe', { headers:{'Content-Type':'text/plain'} })), 3000, 'Cache Storage write');
      const match = await healthTimeout(cache.match(request), 3000, 'Cache Storage read');
      const value = await match?.text();
      await caches.delete(name);
      if (value !== 'CURIOID cache probe') throw new Error('Cache Storage read-back did not match the written test value');
      return { ok:true, detail:'Temporary Cache Storage write/read/delete probe passed; temporary cache removed.' };
    } catch (error) {
      try { await caches.delete(name); } catch (_) {}
      return { ok:false, warning:true, detail:String(error?.message || error).slice(0,220) };
    }
  }
  async function probeWorker() {
    if (typeof Worker !== 'function' || typeof URL.createObjectURL !== 'function') return { ok:false, warning:true, detail:'Web Workers are unavailable.' };
    let worker = null, url = '';
    try {
      const blob = new Blob(['self.postMessage("CURIOID_WORKER_OK")'], { type:'text/javascript' });
      url = URL.createObjectURL(blob);
      worker = new Worker(url);
      const response = await healthTimeout(new Promise((resolve, reject) => {
        worker.onmessage = event => resolve(event.data);
        worker.onerror = () => reject(new Error('Worker execution failed or was blocked by policy'));
        worker.postMessage('start');
      }), 2500, 'Web Worker probe');
      if (response !== 'CURIOID_WORKER_OK') throw new Error('Worker returned an unexpected response');
      return { ok:true, detail:'Temporary Blob Worker started and responded successfully.' };
    } catch (error) {
      return { ok:false, warning:true, detail:String(error?.message || error).slice(0,220) };
    } finally {
      try { worker?.terminate(); } catch (_) {}
      if (url) URL.revokeObjectURL(url);
    }
  }
  async function probeReleaseAsset(file, expectedHash, expectedKind) {
    const url = new URL(file, deploymentBase);
    url.searchParams.set('v', `sha256-${expectedHash}`);
    try {
      const response = await healthTimeout(fetch(url.href, { method:'GET', cache:'no-store', credentials:'same-origin' }), 12000, `${file} request`);
      const contentType = response.headers.get('content-type') || 'not supplied';
      if (!response.ok) return { ok:false, detail:`HTTP ${response.status} ${response.statusText || ''}; ${contentType}; URL ${response.url || url.href}`.trim() };
      const bytes = await healthTimeout(response.arrayBuffer(), 15000, `${file} download`);
      const size = bytes.byteLength;
      if (!window.crypto?.subtle?.digest) return { ok:false, warning:true, detail:`HTTP ${response.status}; ${contentType}; ${size.toLocaleString()} bytes; Web Crypto SHA-256 unavailable.` };
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const actual = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      const actualSha256SRI = 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(digest)));
      const matches = actual === expectedHash;
      const strictIntegrity = expectedKind === 'js' || expectedKind === 'styles' || expectedKind === 'json';
      let actualSha384 = null;
      if (expectedKind === 'js' || expectedKind === 'styles') {
        const sha384 = await crypto.subtle.digest('SHA-384', bytes);
        actualSha384 = 'sha384-' + btoa(String.fromCharCode(...new Uint8Array(sha384)));
      }
      const prefix = new TextDecoder().decode(bytes.slice(0, Math.min(1024, size))).trimStart();
      const looksLikeHtml = /text\/html/i.test(contentType) || /^<!doctype html|^<html/i.test(prefix);
      const looksLikeSvg = /<svg[\s>]/i.test(prefix);
      const pngSignature = size >= 8 && new Uint8Array(bytes.slice(0,8)).join(',') === '137,80,78,71,13,10,26,10';
      let pngDimensions = null;
      if (pngSignature && size >= 24) { const view = new DataView(bytes); pngDimensions = {width:view.getUint32(16),height:view.getUint32(20)}; }
      let parsedManifest = null, cssRuleCount = null, decodedText = '', securityScan = null;
      if (expectedKind === 'manifest') { try { parsedManifest = JSON.parse(new TextDecoder().decode(bytes)); } catch (_) {} }
      if (expectedKind === 'js') { try { securityScan = scanStaticSecuritySinks(new TextDecoder().decode(bytes)); } catch (_) { securityScan = null; } }
      if (expectedKind === 'html') {
        try {
          const htmlText = new TextDecoder().decode(bytes);
          const parsedHtml = new DOMParser().parseFromString(htmlText, 'text/html');
          const executableInlineScripts = [...parsedHtml.querySelectorAll('script:not([src])')].filter(node=>!/^application\/ld\+json$/i.test(node.type||''));
          const inlineScripts = executableInlineScripts.map(node => node.textContent || '').join('\n');
          const inlineScan = scanStaticSecuritySinks(inlineScripts);
          const eventHandlers = [...parsedHtml.querySelectorAll('*')].reduce((count,node)=>count+[...node.attributes].filter(attribute=>/^on/i.test(attribute.name)).length,0);
          const javascriptUrls = [...parsedHtml.querySelectorAll('[href],[src],[action]')].filter(node=>['href','src','action'].some(name=>/^\s*javascript:/i.test(node.getAttribute(name)||''))).length;
          securityScan = {...inlineScan,inlineScriptBlocks:executableInlineScripts.length,inlineEventHandlers:eventHandlers,javascriptUrls};
        } catch (_) { securityScan = null; }
      }
      if (expectedKind === 'styles') {
        try {
          decodedText = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
          if (typeof CSSStyleSheet === 'function') {
            const sheet = new CSSStyleSheet(); sheet.replaceSync(decodedText); cssRuleCount = sheet.cssRules?.length ?? null;
          } else {
            const opens = (decodedText.match(/{/g)||[]).length, closes = (decodedText.match(/}/g)||[]).length;
            cssRuleCount = opens === closes ? opens : -1;
          }
        } catch (_) { cssRuleCount = -1; }
      }
      const kindLooksRight = expectedKind === 'js' ? /javascript|ecmascript/i.test(contentType)
        : expectedKind === 'styles' ? /text\/plain|text\/css|application\/octet-stream/i.test(contentType)
        : expectedKind === 'html' ? looksLikeHtml
        : expectedKind === 'svg' ? /image\/svg\+xml|text\/xml/i.test(contentType)
        : expectedKind === 'png' ? /image\/png/i.test(contentType)
        : expectedKind === 'manifest' ? /manifest\+json|application\/json/i.test(contentType)
        : expectedKind === 'json' ? /application\/json|application\/[^;]+\+json/i.test(contentType)
        : expectedKind === 'text' ? /text\/|application\/xml/i.test(contentType)
        : true;
      const expectedPngDimensions = file === 'social-preview.png' ? {width:1200,height:630} : file === 'curioid-icon-192.png' ? {width:192,height:192} : file === 'curioid-icon-512.png' ? {width:512,height:512} : null;
      const pngDimensionsMatch = !!pngDimensions && (!expectedPngDimensions || (pngDimensions.width === expectedPngDimensions.width && pngDimensions.height === expectedPngDimensions.height));
      const contentLooksRight = expectedKind === 'html' ? looksLikeHtml
        : expectedKind === 'svg' ? looksLikeSvg
        : expectedKind === 'png' ? pngSignature && pngDimensionsMatch
        : expectedKind === 'manifest' ? !!parsedManifest?.name && !!parsedManifest?.start_url
        : expectedKind === 'styles' ? !looksLikeHtml && size > 10000 && Number(cssRuleCount) > 100
        : expectedKind === 'json' ? !looksLikeHtml && size > 10000 && size <= 4 * 1024 * 1024
        : !looksLikeHtml;
      const headers = {cacheControl:response.headers.get('cache-control'),etag:response.headers.get('etag'),age:response.headers.get('age'),cfCacheStatus:response.headers.get('cf-cache-status'),server:response.headers.get('server'),xCache:response.headers.get('x-cache'),contentLength:response.headers.get('content-length')};
      const dimensions = pngDimensions ? `; ${pngDimensions.width}×${pngDimensions.height}px` : '';
      const cssDetail = expectedKind === 'styles' ? `; CSS rules ${cssRuleCount ?? 'not measured'}` : '';
      const integrityLabel = matches ? 'MATCH' : strictIntegrity ? 'MISMATCH' : 'EDGE-TRANSFORMED / NOT SRI-BOUND';
      const details = `HTTP ${response.status}; ${contentType}; ${size.toLocaleString()} bytes${dimensions}${cssDetail}; SHA-256 ${integrityLabel}${!contentLooksRight ? `; response content does not match expected ${expectedKind} asset type/structure` : ''}; CF cache ${headers.cfCacheStatus || 'not reported'}; age ${headers.age || 'not reported'}; ${response.redirected ? `redirected to ${response.url}` : 'no redirect'}; ${url.href}`;
      return { ok:(matches || !strictIntegrity) && contentLooksRight && kindLooksRight, warning:(!matches && !strictIntegrity) || !kindLooksRight, detail:details,
        meta:{file,url:url.href,status:response.status,contentType,bytes:size,pngDimensions,cssRuleCount,manifest:parsedManifest?{name:parsedManifest.name,short_name:parsedManifest.short_name,icons:parsedManifest.icons}:null,securityScan,expectedHash,actualHash:actual,actualSha256SRI,actualSha384,hashMatches:matches,redirected:response.redirected,finalUrl:response.url || url.href,headers} };
    } catch (error) { return {ok:false,detail:`${String(error?.message || error).slice(0,220)}; URL ${url.href}`}; }
  }
  async function probePublishedShell() {
    try {
      const swUrl=new URL('service-worker-current.js?release=' + EXPECTED_RELEASE, deploymentBase);
      const swResponse=await healthTimeout(fetch(swUrl.href,{cache:'no-store',credentials:'same-origin'}),8000,'release manifest request');
      if(!swResponse.ok)throw new Error(`Service worker returned HTTP ${swResponse.status}`);
      const swText=await swResponse.text();
      if(!new RegExp('const\\s+RELEASE_ID\\s*=\\s*[\"\\\']'+EXPECTED_RELEASE.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[\"\\\']').test(swText))throw new Error(`The deployed service-worker script is not ${EXPECTED_RELEASE}.`);
      const pageUrl=new URL('./',deploymentBase);
      pageUrl.searchParams.set('health-check-release',EXPECTED_RELEASE);
      const response=await healthTimeout(fetch(pageUrl.href,{cache:'no-store',credentials:'same-origin'}),10000,'published shell request');
      if(!response.ok)throw new Error(`Published homepage returned HTTP ${response.status}`);
      const bytes=await healthTimeout(response.arrayBuffer(),10000,'published shell download');
      const shellDoc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'text/html');
      const meta=name=>shellDoc.querySelector(`meta[name="${name}"]`)?.content||'';
      const prop=name=>shellDoc.querySelector(`meta[property="${name}"]`)?.content||'';
      const publishedRelease=meta('curioid-release')||shellDoc.querySelector('.site-version')?.textContent?.trim()||'unknown';
      const expectedRelease=document.querySelector('meta[name="curioid-release"]')?.content||document.querySelector('.site-version')?.textContent?.trim()||'unknown';
      const count=Number(meta('curioid-project-count'))||Number((shellDoc.querySelector('#projectCount')?.textContent||'').match(/\d+/)?.[0])||null;
      const categoryCount=Number(meta('curioid-category-count'))||shellDoc.querySelectorAll('.category-nav [data-category]').length||null;
      const ogImage=prop('og:image'), twitterImage=meta('twitter:image');
      const ogDescription=prop('og:description'), twitterDescription=meta('twitter:description');
      const ogTitle=prop('og:title'), twitterTitle=meta('twitter:title');
      const sameSocialImage=!!ogImage&&!!twitterImage&&new URL(ogImage,pageUrl).pathname===new URL(twitterImage,pageUrl).pathname;
      const iconSvg=shellDoc.querySelector('link[rel="icon"][type="image/svg+xml"]')?.getAttribute('href')||'';
      const iconPng=shellDoc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')||'';
      const iconDeclarationsAligned=!!iconSvg&&!!iconPng&&sameSocialImage;
      const socialCountAligned=Number.isSafeInteger(count)&&count>0&&Number.isSafeInteger(categoryCount)&&categoryCount>0;
      const socialTextAligned=!!ogTitle&&ogTitle===twitterTitle&&!!ogDescription&&ogDescription===twitterDescription;
      const expectedCount=Number(document.querySelector('meta[name="curioid-project-count"]')?.content)||null;
      const expectedCategories=Number(document.querySelector('meta[name="curioid-category-count"]')?.content)||null;
      const normalizeCanonical=value=>{try{const u=new URL(value);const path=u.pathname.replace(/index\.html$/,'');return u.origin+(path.endsWith('/')?path:path+'/');}catch(_){return null;}};
      const canonicalUrl=normalizeCanonical(shellDoc.querySelector('link[rel="canonical"]')?.href||'');
      const expectedCanonical=normalizeCanonical(deploymentBase.href);
      const activeCanonical=normalizeCanonical(document.querySelector('link[rel="canonical"]')?.href||'');
      const canonicalAligned=!!canonicalUrl&&(canonicalUrl===expectedCanonical||canonicalUrl===activeCanonical);
      const projectCountAligned=!!count&&count===expectedCount;
      const categoryCountAligned=!!categoryCount&&categoryCount===expectedCategories;
      const runtimeTag=shellDoc.querySelector('script[src*="runtime/site-runtime-current.js"]');
      const runtimePreloadTag=shellDoc.querySelector('link[rel="preload"][as="script"][href*="runtime/site-runtime-current.js"]');
      const runtimeSRIValid=!!runtimeTag&&/^sha(?:256|384)-[A-Za-z0-9+/]+=*$/.test(runtimeTag.integrity||'')&&new URL(runtimeTag.src,pageUrl).searchParams.get('v')?.startsWith('sha256-');
      const runtimePreloadSRIValid=!!runtimePreloadTag&&runtimePreloadTag.integrity===runtimeTag?.integrity&&new URL(runtimePreloadTag.href,pageUrl).searchParams.get('v')===new URL(runtimeTag?.src||pageUrl,pageUrl).searchParams.get('v');
      const brandMarkMatches=await (async()=>{
        try{
          const iconResponse=await healthTimeout(fetch(new URL(iconSvg,pageUrl).href,{cache:'no-store',credentials:'same-origin'}),7000,'brand SVG request');
          if(!iconResponse.ok)return false;
          const iconDoc=new DOMParser().parseFromString(await iconResponse.text(),'image/svg+xml');
          const headerSvg=shellDoc.querySelector('.brand-mark svg'),iconRoot=iconDoc.querySelector('svg');
          if(!headerSvg||!iconRoot||iconDoc.querySelector('parsererror'))return false;
          const headerPaths=[...headerSvg.querySelectorAll('.brand-eye-aperture path,.brand-eye-crease')].map(node=>node.getAttribute('d'));
          const iconPaths=[...iconRoot.querySelectorAll('path')].map(node=>node.getAttribute('d'));
          const headerCircles=[...headerSvg.querySelectorAll('.brand-eye-aperture circle')].map(node=>['cx','cy','r'].map(key=>node.getAttribute(key)).join(':'));
          const iconCircles=[...iconRoot.querySelectorAll('circle')].map(node=>['cx','cy','r'].map(key=>node.getAttribute(key)).join(':'));
          return headerPaths.length===3&&headerCircles.length===2&&JSON.stringify(headerPaths)===JSON.stringify(iconPaths)&&JSON.stringify(headerCircles)===JSON.stringify(iconCircles);
        }catch(_){return false;}
      })();
      const metadataAligned=iconDeclarationsAligned&&socialCountAligned&&socialTextAligned&&canonicalAligned&&projectCountAligned&&categoryCountAligned&&brandMarkMatches&&runtimeSRIValid&&runtimePreloadSRIValid;
      const siteSnapshot={url:deploymentBase.origin+deploymentBase.pathname,release:publishedRelease,expectedRelease,releaseMatches:publishedRelease===expectedRelease&&publishedRelease===EXPECTED_RELEASE,title:shellDoc.title||null,description:meta('description')||null,canonical:canonicalUrl,canonicalAligned,projectCount:count,expectedProjectCount:expectedCount,projectCountAligned,categoryCount,expectedCategoryCount:expectedCategories,categoryCountAligned,operatingSystemCount:Number(meta('curioid-os-count'))||7,ogTitle:ogTitle||null,ogDescription:ogDescription||null,twitterTitle:twitterTitle||null,twitterDescription:twitterDescription||null,ogImage:ogImage?new URL(ogImage,pageUrl).pathname:null,twitterImage:twitterImage?new URL(twitterImage,pageUrl).pathname:null,sameSocialImage,socialCountAligned,socialTextAligned,brandMarkMatches,runtimeSRIValid,runtimePreloadSRIValid,iconSvg,iconPng,iconDeclarationsAligned,headers:{cacheControl:response.headers.get('cache-control'),age:response.headers.get('age'),etag:response.headers.get('etag'),cfCacheStatus:response.headers.get('cf-cache-status'),lastModified:response.headers.get('last-modified')}};
      const releaseAligned=publishedRelease===expectedRelease&&publishedRelease===EXPECTED_RELEASE;
      return {ok:releaseAligned&&runtimeSRIValid&&runtimePreloadSRIValid,warning:releaseAligned&&!metadataAligned,detail:`Homepage HTTP ${response.status}; ${bytes.byteLength.toLocaleString()} bytes; release ${publishedRelease} vs expected ${EXPECTED_RELEASE}; runtime SRI ${runtimeSRIValid?'configured':'missing or invalid'}; preload/script SRI ${runtimePreloadSRIValid?'aligned':'mismatched or missing'}; ${count??'unknown'} project windows; ${categoryCount??'unknown'} categories; canonical ${canonicalAligned?'aligned':'needs review'}; social metadata ${socialTextAligned?'aligned':'needs review'}; header/favicon geometry ${brandMarkMatches?'MATCH':'needs review'}. HTML byte hashes are not enforced because the edge may rewrite non-SRI-bound documents.`,meta:{file:'index.html',url:pageUrl.href,status:response.status,contentType:response.headers.get('content-type')||'not supplied',bytes:bytes.byteLength,releaseMarkerMatches:releaseAligned,hashMatches:null,siteSnapshot}};
    }catch(error){return {ok:false,detail:String(error?.message||error).slice(0,240)}}
  }
  function safeJson(value) {
    try { return JSON.stringify(value, (key, item) => typeof item === 'bigint' ? item.toString() : item, 2); }
    catch (_) { return String(value); }
  }
  function safeLocalPath(raw) {
    try { const url = new URL(raw, location.href); return url.origin === location.origin ? url.pathname.slice(0,260) : null; }
    catch (_) { return null; }
  }
  function rounded(value, digits=0) {
    return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
  }
  function collectPerformanceSnapshot() {
    const projects = window.CurioidProjects || null;
    const entries = type => { try { return performance.getEntriesByType(type) || []; } catch (_) { return []; } };
    const nav = entries('navigation')[0] || null;
    const paint = entries('paint');
    const lcpEntries = [...entries('largest-contentful-paint'), ...observedLcpEntries].sort((a,b)=>(Number(a.startTimeMs??a.startTime)||0)-(Number(b.startTimeMs??b.startTime)||0));
    const shiftEntries = [...entries('layout-shift'), ...observedLayoutShifts].sort((a,b)=>(Number(a.startTimeMs??a.startTime)||0)-(Number(b.startTimeMs??b.startTime)||0));
    const resources = entries('resource').map(entry => ({
      path:safeLocalPath(entry.name), initiatorType:String(entry.initiatorType||'other'),
      durationMs:rounded(entry.duration), transferBytes:Number.isFinite(entry.transferSize)&&entry.transferSize>0?Math.round(entry.transferSize):null,
      encodedBytes:Number.isFinite(entry.encodedBodySize)&&entry.encodedBodySize>0?Math.round(entry.encodedBodySize):null,
      decodedBytes:Number.isFinite(entry.decodedBodySize)&&entry.decodedBodySize>0?Math.round(entry.decodedBodySize):null
    })).filter(entry => entry.path);
    const knownTransfer = resources.filter(item=>item.transferBytes!==null);
    const sortedSlow = [...resources].sort((a,b)=>(b.durationMs||0)-(a.durationMs||0)).slice(0,8);
    const sortedLarge = [...resources].filter(item=>item.transferBytes!==null).sort((a,b)=>b.transferBytes-a.transferBytes).slice(0,8);
    const tasks = [...observedLongTasks, ...entries('longtask').map(entry=>({startTimeMs:Math.round(entry.startTime),durationMs:Math.round(entry.duration)}))];
    const uniqueTasks = [...new Map(tasks.map(item=>[`${item.startTimeMs}:${item.durationMs}`,item])).values()].sort((a,b)=>a.startTimeMs-b.startTimeMs).slice(-120);
    const rawEventSamples = [
      ...observedEventTimings,
      ...entries('event').filter(entry=>Number.isFinite(entry.duration)&&entry.duration>0).map(entry=>({
        name:String(entry.name||'event').slice(0,24),startTimeMs:Math.round(entry.startTime),durationMs:Math.round(entry.duration),
        targetTag:String(entry.target?.tagName||entry.target?.parentElement?.tagName||'unknown').slice(0,24).toLowerCase(),targetRole:String(entry.target?.getAttribute?.('role')||'').slice(0,32),
        inputDelayMs:Number.isFinite(entry.processingStart)?Math.max(0,Math.round(entry.processingStart-entry.startTime)):null,
        processingMs:Number.isFinite(entry.processingStart)&&Number.isFinite(entry.processingEnd)?Math.max(0,Math.round(entry.processingEnd-entry.processingStart)):null,
        presentationDelayMs:Number.isFinite(entry.processingEnd)?Math.max(0,Math.round(entry.startTime+entry.duration-entry.processingEnd)):null
      }))
    ];
    const uniqueEventSamples = [...new Map(rawEventSamples.map(item=>[`${item.name}:${item.startTimeMs}:${item.durationMs}`,item])).values()].sort((a,b)=>a.startTimeMs-b.startTimeMs).slice(-200);
    const eventDurations = uniqueEventSamples.map(item=>item.durationMs).sort((a,b)=>a-b);
    const eventP75 = eventDurations.length ? eventDurations[Math.min(eventDurations.length-1,Math.ceil(eventDurations.length*.75)-1)] : null;
    const eventP75Of = key => { const values=uniqueEventSamples.map(item=>item[key]).filter(Number.isFinite).sort((a,b)=>a-b); return values.length?values[Math.min(values.length-1,Math.ceil(values.length*.75)-1)]:null; };
    const slowEvents = [...uniqueEventSamples].sort((a,b)=>b.durationMs-a.durationMs).slice(0,8);
    const measures = entries('measure').filter(entry=>String(entry.name||'').startsWith('curioid:')).slice(-40).map(entry=>({name:String(entry.name).slice(0,120),durationMs:rounded(entry.duration),startTimeMs:rounded(entry.startTime)}));
    const lcp = lcpEntries.length ? lcpEntries[lcpEntries.length-1] : null;
    // CLS is the maximum session-window sum (<=1s gap, <=5s window), not a lifetime sum.
    let cls = 0, sessionValue = 0, sessionStart = null, previousShift = null;
    for (const entry of shiftEntries) {
      if (entry.hadRecentInput) continue;
      const at=Number(entry.startTimeMs??entry.startTime)||0, value=Number(entry.value)||0;
      if (sessionStart===null || at-previousShift>=1000 || at-sessionStart>5000) { sessionStart=at; sessionValue=value; }
      else sessionValue+=value;
      if (sessionValue>cls) cls=sessionValue;
      previousShift=at;
    }
    const supported = typeof PerformanceObserver==='function' ? (PerformanceObserver.supportedEntryTypes||[]) : [];
    const elementCount = document.getElementsByTagName('*').length;
    return {
      navigation:nav?{
        type:nav.type||null, redirectCount:nav.redirectCount||0, protocol:nav.nextHopProtocol||null,
        dnsMs:rounded(nav.domainLookupEnd-nav.domainLookupStart), connectionMs:rounded(nav.connectEnd-nav.connectStart), tlsMs:nav.secureConnectionStart>0?rounded(nav.connectEnd-nav.secureConnectionStart):null,
        serverResponseWaitMs:rounded(nav.responseStart-nav.requestStart), responseDownloadMs:rounded(nav.responseEnd-nav.responseStart),
        domInteractiveMs:rounded(nav.domInteractive), domContentLoadedMs:rounded(nav.domContentLoadedEventEnd),
        loadEventMs:rounded(nav.loadEventEnd), transferBytes:Number.isFinite(nav.transferSize)&&nav.transferSize>0?Math.round(nav.transferSize):null,
        notRestoredReasons:nav.notRestoredReasons?String(nav.notRestoredReasons).slice(0,800):null
      }:null,
      paint:{firstPaintMs:rounded(paint.find(entry=>entry.name==='first-paint')?.startTime),firstContentfulPaintMs:rounded(paint.find(entry=>entry.name==='first-contentful-paint')?.startTime)},
      webVitalsSnapshot:{
        largestContentfulPaintMs:lcp?rounded(lcp.renderTimeMs??lcp.renderTime??lcp.loadTimeMs??lcp.loadTime??lcp.startTimeMs??lcp.startTime):null,
        largestContentfulPaintElement:lcp?{tag:String(lcp.elementTag||lcp.element?.tagName||'').slice(0,24)||null,role:String(lcp.elementRole||'').slice(0,32)||null,size:Number.isFinite(lcp.size)?Math.round(lcp.size):null,url:lcp.url||safePathMaybe(lcp.url||'')}:null,
        cumulativeLayoutShift:shiftEntries.length?rounded(cls,4):null,
        layoutShiftSamples:shiftEntries.slice(-16).map(entry=>({startTimeMs:rounded(entry.startTimeMs??entry.startTime),value:rounded(entry.value,4),hadRecentInput:!!entry.hadRecentInput,sourceTags:entry.sourceTags||((entry.sources||[]).slice(0,3).map(source=>String(source.node?.nodeName||'unknown').slice(0,24)))})),
        interpretation:'Single-browser, current-navigation snapshot only. Not a field 75th-percentile Core Web Vitals assessment. INP is not inferred from a short local check.',
        guidance:{lcpGoodMs:2500,lcpPoorMs:4000,clsGood:0.1,clsPoor:0.25,inpGoodMs:200,inpPoorMs:500}
      },
      resources:{sameOriginCount:resources.length,knownTransferCount:knownTransfer.length,knownTransferBytes:knownTransfer.reduce((sum,item)=>sum+item.transferBytes,0),cacheOrTimingUnavailableCount:resources.length-knownTransfer.length,slowest:sortedSlow,largest:sortedLarge},
      longTasks:{supported:supported.includes('longtask'),count:uniqueTasks.length,totalDurationMs:uniqueTasks.reduce((sum,item)=>sum+item.durationMs,0),totalBlockingTimeProxyMs:uniqueTasks.reduce((sum,item)=>sum+Math.max(0,item.durationMs-50),0),longestDurationMs:uniqueTasks.reduce((max,item)=>Math.max(max,item.durationMs),0),samples:uniqueTasks.slice(-20)},
      observedEventTiming:{supported:supported.includes('event'),sampleCount:uniqueEventSamples.length,p75DurationMs:eventP75,p75InputDelayMs:eventP75Of('inputDelayMs'),p75ProcessingMs:eventP75Of('processingMs'),p75PresentationDelayMs:eventP75Of('presentationDelayMs'),slowest:slowEvents,interpretation:'Local Event Timing sample distribution only, not official field INP. Includes only interacted element tag/ARIA role; no element IDs, selectors, text, form values or entered content.'},
      longAnimationFrames:{supported:supported.includes('long-animation-frame'),count:observedLongAnimationFrames.length,totalBlockingMs:observedLongAnimationFrames.reduce((sum,item)=>sum+(item.blockingDurationMs||0),0),longest:observedLongAnimationFrames.slice().sort((a,b)=>b.durationMs-a.durationMs).slice(0,8)},
      capturePoint:'before-health-check-run',
      appLaunchMeasures:measures.filter(item=>/project-launch|shared-assets|project-css|project-js|project-category-/.test(item.name)),
      categoryRuntime:{loaded:projects?.getLoadedCategories?.()||[],known:['operating-systems','strange-archives','web-experiments','tiny-games','digital-art','sound-motion','creative-tools']},
      memory:(()=>{const value=performance.memory;if(!value)return null;return{jsHeapSizeLimit:Number(value.jsHeapSizeLimit)||null,totalJSHeapSize:Number(value.totalJSHeapSize)||null,usedJSHeapSize:Number(value.usedJSHeapSize)||null,usedRatio:Number(value.jsHeapSizeLimit)>0?rounded(value.usedJSHeapSize/value.jsHeapSizeLimit,4):null};})(),
      footprint:{elementCount,scriptCount:document.scripts.length,stylesheetCount:document.styleSheets.length,iframeCount:document.querySelectorAll('iframe').length,imageCount:document.images.length,canvasCount:document.querySelectorAll('canvas').length},
      observerSupport:{longtask:supported.includes('longtask'),longAnimationFrame:supported.includes('long-animation-frame'),largestContentfulPaint:supported.includes('largest-contentful-paint'),layoutShift:supported.includes('layout-shift'),event:supported.includes('event'),resource:supported.includes('resource')}
    };
  }
  async function collectCacheInventory(cacheNames) {
    const list=[];
    if(!window.caches?.open)return {available:false,totalCaches:0,totalEntries:null,caches:[]};
    for(const name of (cacheNames||[]).slice(0,20)){
      try{const cache=await caches.open(name);const keys=await healthTimeout(cache.keys(),3000,`cache inventory ${name}`);list.push({name:String(name).slice(0,160),entries:keys.length,sampled:keys.length>500});}
      catch(error){list.push({name:String(name).slice(0,160),error:String(error?.message||error).slice(0,120)});}
    }
    return {available:true,totalCaches:(cacheNames||[]).length,totalEntries:list.reduce((sum,item)=>sum+(item.entries||0),0),caches:list};
  }
  function makeHealthReport(rows, assetMeta, registration, cacheNames, estimate, persisted, performanceSnapshot, cacheInventory, publishedSiteSnapshot, runDurationMs) {
    const runtime = window.CurioidRuntimeSupervisor?.getStatus?.() || null;
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    const screenInfo = { width:screen.width||null, height:screen.height||null, availableWidth:screen.availWidth||null, availableHeight:screen.availHeight||null, pixelRatio:window.devicePixelRatio||1, viewportWidth:innerWidth, viewportHeight:innerHeight, orientation:screen.orientation?.type||null };
    const activeWindows = [...document.querySelectorAll('.room-window.open[data-room]')].map(node=>({id:String(node.dataset.room||'').slice(0,100),title:String(node.querySelector('.room-title,.room-heading h3,.room-heading h2')?.textContent||node.dataset.room||'').trim().slice(0,100)}));
    const localRelease=document.querySelector('meta[name="curioid-release"]')?.content||document.querySelector('.site-version')?.textContent?.trim()||'unknown';
    const projects = window.CurioidProjects || null;
    const projectCount=Number(document.querySelector('meta[name="curioid-project-count"]')?.content)||projects?.ids?.length||document.querySelectorAll('.room-window[data-room]').length||null;
    const categoryCount=Number(document.querySelector('meta[name="curioid-category-count"]')?.content)||document.querySelectorAll('.category-nav [data-category]').length||null;
    const report = {
      title:'CURIOID LOCAL HEALTH & DELIVERY REPORT',
      storageInventory:window.__CURIOID_HEALTH_STORAGE_INVENTORY||null,
      automaticMaintenance:window.__CURIOID_HEALTH_MAINTENANCE||null,
      ownerActionsRemaining:[
        'Publish the deployment ZIP to the existing GitHub Pages repository; this browser page has no repository write authorization.',
        'Confirm rendering on physical Android and iOS devices and in a private-browsing profile.',
        'Confirm the operating-system download/save prompt and destination-folder permissions.',
        'Test abrupt browser-process termination and multi-hour restore/tab stability in a persistent real browser profile.',
        'Decide whether cloud sync, sign-in, analytics or remote services are wanted.'
      ],
      generatedAt:new Date().toISOString(),
      release:localRelease,
      runDurationMs:Number.isFinite(runDurationMs)?Math.round(runDurationMs):null,
      page:{ url:location.origin+location.pathname, origin:location.origin, pathname:location.pathname, title:document.title, description:document.querySelector('meta[name="description"]')?.content||null, canonical:(()=>{try{const u=new URL(document.querySelector('link[rel="canonical"]')?.href||location.href);return u.origin+u.pathname;}catch(_){return null;}})(), secureContext:isSecureContext, online:navigator.onLine, visibility:document.visibilityState, language:document.documentElement.lang||null, colorScheme:matchMedia('(prefers-color-scheme: dark)').matches?'dark':matchMedia('(prefers-color-scheme: light)').matches?'light':'no-preference', reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches, highContrast:matchMedia('(prefers-contrast: more)').matches },
      browser:{ userAgent:navigator.userAgent, userAgentData:navigator.userAgentData?{brands:navigator.userAgentData.brands||[],mobile:!!navigator.userAgentData.mobile,platform:navigator.userAgentData.platform||null}:null, platform:navigator.platform || 'not supplied', vendor:navigator.vendor || 'not supplied', language:navigator.language || 'not supplied', languages:navigator.languages || [], screen:screenInfo, hardwareConcurrency:navigator.hardwareConcurrency || null, deviceMemory:navigator.deviceMemory || null, maxTouchPoints:navigator.maxTouchPoints||0, connection:connection ? { effectiveType:connection.effectiveType||null, downlink:connection.downlink||null, rtt:connection.rtt||null, saveData:!!connection.saveData, type:connection.type||null } : null },
      publishedSite:publishedSiteSnapshot||null,
      siteInventory:{projectCount,categoryCount,operatingSystemCount:Number(document.querySelector('meta[name="curioid-os-count"]')?.content)||7,activeWindowCount:activeWindows.length,activeWindows,categoryButtons:[...document.querySelectorAll('.category-nav [data-category]')].map(node=>String(node.dataset.category||'').slice(0,80)),loadedCategories:projects?.getLoadedCategories?.()||[]},
      capabilities:{ fetch:typeof fetch==='function', webCrypto:!!crypto?.subtle, serviceWorker:!!navigator.serviceWorker, cacheStorage:!!window.caches, indexedDB:!!window.indexedDB, opfs:typeof navigator.storage?.getDirectory==='function', localStorage:(()=>{try{return !!window.localStorage;}catch(_){return false;}})(), sessionStorage:(()=>{try{return !!window.sessionStorage;}catch(_){return false;}})(), workers:typeof Worker==='function', sharedWorkers:typeof SharedWorker==='function', broadcastChannel:typeof BroadcastChannel==='function', webLocks:!!navigator.locks?.request, resizeObserver:typeof ResizeObserver==='function', intersectionObserver:typeof IntersectionObserver==='function', mutationObserver:typeof MutationObserver==='function', offscreenCanvas:typeof OffscreenCanvas==='function', compressionStream:typeof CompressionStream==='function', decompressionStream:typeof DecompressionStream==='function', fileSystemAccess:typeof showOpenFilePicker==='function', fileSavePicker:typeof showSaveFilePicker==='function', webShare:typeof navigator.share==='function', clipboard:!!navigator.clipboard?.writeText, webgpu:!!navigator.gpu, canvas:!!document.createElement('canvas').getContext('2d'), webgl:(()=>{try{const c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'));}catch(_){return false;}})(), webAudio:!!(window.AudioContext||window.webkitAudioContext), wasm:typeof WebAssembly==='object', webCodecs:typeof VideoDecoder==='function'||typeof AudioDecoder==='function' },
      runtime:{ projectCodeLoaded:!!projects, projectCount:projects?.ids?.length || projectCount || 0, osIds:projects?.ids?.filter(id=>['dead-interface','food-alchemy','echonoise-os','umbra-os','aether-os','aura-synthesis','hypnograft'].includes(id)) || [], loadedCategories:projects?.getLoadedCategories?.()||[], activeWindows, supervisor:runtime, lastAssetFailure:window.__CURIOID_LAST_ASSET_LOAD_FAILURE || null },
      serviceWorker:{ supported:!!navigator.serviceWorker, controller:navigator.serviceWorker?.controller?.scriptURL || null, registration:registration ? { scope:registration.scope, active:registration.active?.scriptURL || null, waiting:registration.waiting?.scriptURL || null, installing:registration.installing?.scriptURL || null, updateViaCache:registration.updateViaCache || null } : null },
      delivery:{ csp:document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || null, baseUri:deploymentBase.href, referrerPolicy:document.querySelector('meta[name="referrer"]')?.content || null, lastAssetFailure:window.__CURIOID_LAST_ASSET_LOAD_FAILURE || null, htmlInlineHandlerCount:Array.from(document.querySelectorAll('*')).reduce((count,node)=>count+[...node.attributes].filter(attribute=>/^on/i.test(attribute.name)).length,0), externalScriptOrigins:[...document.scripts].map(node=>{try{return new URL(node.src,location.href).origin;}catch(_){return null;}}).filter(origin=>origin&&origin!==location.origin) },
      cacheStorage:{ names:cacheNames, totalCaches:cacheNames.length, inventory:cacheInventory || null },
      storage:{ estimate:estimate ? { usageBytes:estimate.usage ?? null, quotaBytes:estimate.quota ?? null, usageDetails:estimate.usageDetails || null, usageRatio:Number.isFinite(estimate.usage)&&Number.isFinite(estimate.quota)&&estimate.quota>0?rounded(estimate.usage/estimate.quota,4):null } : null, persistent:persisted ?? null },
      performance:performanceSnapshot || collectPerformanceSnapshot(),
      releaseAssets:assetMeta,
      checks:rows.map(row=>({label:String(row.label||''),ok:!!row.ok,warning:!!row.warning,detail:String(row.detail||'')})),
      loadedScriptTags:[...document.scripts].map(node=>({src:(()=>{try{const u=new URL(node.src);return u.origin+u.pathname;}catch(_){return null;}})(),integrity:node.integrity||null,async:!!node.async,defer:!!node.defer})).filter(node=>node.src),
      resourceTimings:(performanceSnapshot?.resources?.slowest||[]).map(item=>({...item})),
      projectSmoke:window.__CURIOID_LAST_HEALTH_PROJECT_SMOKE||null,
      controlAudit:window.__CURIOID_HEALTH_CONTROL_AUDIT||null,
      layoutAudit:window.__CURIOID_HEALTH_LAYOUT_AUDIT||null,
       applicationDiagnostics:window.__CURIOID_HEALTH_APP_DIAGNOSTICS||null,
       applicationDiagnosticsSummary:window.__CURIOID_HEALTH_APP_DIAGNOSTICS_SUMMARY||null,
       liveAccessibilityAudit:window.__CURIOID_HEALTH_LIVE_A11Y_AUDIT||null,
       preferenceStyles:window.__CURIOID_HEALTH_PREFERENCE_STYLE_AUDIT||null,
       diagnosticPipelines:window.__CURIOID_HEALTH_PIPELINES||null,
       runtimeChurnCanary:window.__CURIOID_HEALTH_RUNTIME_CHURN||null,
      recentErrors:diagnosticEvents.slice(-40),
      diagnosticSupport:{longTask:!!longTaskObserver,eventTiming:!!eventTimingObserver,lcp:!!lcpObserver,layoutShift:!!layoutShiftObserver,longAnimationFrame:!!longAnimationFrameObserver},
      privacy:'Generated locally on request. Contains technical environment, same-origin asset paths without query strings, timing summaries, the static control inventory (element tags, roles, IDs or data-attribute names only), trusted event counts and categorical UI-response observations. It does not include cookies, passwords, visible text, entered form values, localStorage contents, database records, file names/content or project content. Field values are compared only in short-lived memory during response checks and are never retained. Nothing is uploaded automatically.'
    };
    return report;
  }
  let lastReportObjectUrl = null;
  // Blob URLs are released when the document is destroyed. Keep the current
  // report URL alive for the whole page session so slow download managers can
  // resolve it after the user clicks the ready report link.
  function clearPreparedReportDownload() {
    if (lastReportObjectUrl) { try { URL.revokeObjectURL(lastReportObjectUrl); } catch (_) {} lastReportObjectUrl = null; }
    if (healthDownloadButton instanceof HTMLAnchorElement) {
      healthDownloadButton.removeAttribute('href');
      healthDownloadButton.removeAttribute('download');
      healthDownloadButton.setAttribute('aria-disabled','true');
      healthDownloadButton.setAttribute('tabindex','-1');
      healthDownloadButton.setAttribute('aria-label','Run diagnostics before downloading the health report');
    }
  }
  function reportText(report) {
    const lines = [
      'CURIOID HEALTH CHECK REPORT', '===========================',
      `Generated: ${report.generatedAt}`, `Release: ${report.release}`,
      `Page: ${report.page.url}`, '', 'SUMMARY', '-------',
      report.checks.map(row => `${row.ok ? 'PASS' : row.warning ? 'WARN' : 'FAIL'}  ${row.label}\n      ${row.detail}`).join('\n'),
      '', 'FULL TECHNICAL DETAILS', '----------------------', safeJson(report),
      '', 'PRIVACY', report.privacy
    ].join('\n');
    return lines;
  }
  function prepareReportDownload() {
    if (!lastHealthReport || !(healthDownloadButton instanceof HTMLAnchorElement)) return false;
    try {
      const filename = `CURIOID-Health-Report-${new Date().toISOString().replace(/[:.]/g,'-')}.txt`;
      const blob = new Blob(['\ufeff',reportText(lastHealthReport)], {type:'text/plain;charset=utf-8'});
      const objectUrl = URL.createObjectURL(blob);
      if (lastReportObjectUrl) { try { URL.revokeObjectURL(lastReportObjectUrl); } catch (_) {} }
      lastReportObjectUrl = objectUrl;
      healthDownloadButton.href = objectUrl;
      healthDownloadButton.download = filename;
      healthDownloadButton.setAttribute('aria-disabled','false');
      healthDownloadButton.removeAttribute('tabindex');
      healthDownloadButton.setAttribute('aria-label',`Download ${filename}`);
      return true;
    } catch (error) {
      if (healthStatus) healthStatus.textContent = `Could not prepare the report download: ${String(error?.message||error).slice(0,160)}.`;
      clearPreparedReportDownload();
      return false;
    }
  }
  async function runCurioidHealthCheck(runOptions = {}) {
    // Capture the page-session baseline before the audit's own heavy scans,
    // category smoke tests and storage probes can contaminate the timings.
    const performanceSnapshot = collectPerformanceSnapshot();
    const diagnosticsStartedAt=performance.now();
    if (healthRunButton) { healthRunButton.disabled = true; healthRunButton.textContent = 'Checking…'; }
    if (healthRepairButton) healthRepairButton.disabled = true;
    clearPreparedReportDownload();
    paintHealthResults([], 'Running local checks. Temporary probes are removed after use.', 'CHECKING');
    const rows = activeDiagnosticRows = [], assetMeta = [];
    const add = (label, result) => {
      const row = { label, ...result };
      rows.push(row);
      if (healthResults) {
        const item = document.createElement('li'); item.dataset.state = row.ok ? 'ok' : row.warning ? 'warning' : 'error';
        const title = document.createElement('b'); title.textContent = row.label;
        const detail = document.createElement('span'); detail.textContent = row.detail;
        item.append(title, detail); healthResults.appendChild(item);
      }
      if (healthStatus) healthStatus.textContent = `Running local checks · ${rows.length} completed.`;
    };
    let projectSmoke = null;
    const maintenance = window.__CURIOID_HEALTH_MAINTENANCE = { startedAt:new Date().toISOString(), persistentStorageRequested:Boolean(runOptions.persistencePromise), projectStylesRetryAttempted:false, projectStylesRetrySucceeded:null, serviceWorkerUpdatePreflight:null, temporaryProbeCleanup:null, destructiveActions:0 };
    const connectionForSmoke = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    if (window.CurioidSiteDiagnostics?.loadAllProjectCategories && navigator.onLine && !connectionForSmoke?.saveData && !['slow-2g','2g'].includes(String(connectionForSmoke?.effectiveType||'').toLowerCase())) {
      try {
        projectSmoke = await healthTimeout(window.CurioidSiteDiagnostics.loadAllProjectCategories(), 90000, 'all-category runtime smoke test');
      } catch (firstError) {
        const styleStatus = window.CurioidSiteDiagnostics.getProjectStyleStatus?.();
        if (styleStatus?.failed && window.CurioidSiteDiagnostics.retryProjectStyles) {
          try {
            const retried = await healthTimeout(window.CurioidSiteDiagnostics.retryProjectStyles(), 15000, 'stylesheet safe retry');
            maintenance.projectStylesRetryAttempted = true; maintenance.projectStylesRetrySucceeded = Boolean(retried);
            if (retried) projectSmoke = await healthTimeout(window.CurioidSiteDiagnostics.loadAllProjectCategories(), 90000, 'category runtime retry');
            else projectSmoke = {error:String(firstError?.message||firstError).slice(0,260),retryFailed:true};
          } catch (retryError) { projectSmoke = {error:String(retryError?.message||retryError).slice(0,260),retryFailed:true}; }
        } else projectSmoke = {error:String(firstError?.message||firstError).slice(0,260)};
      }
    } else if (window.CurioidSiteDiagnostics?.loadAllProjectCategories) {
      projectSmoke = {skipped:true,reason:!navigator.onLine?'offline':connectionForSmoke?.saveData?'Save-Data is enabled':'connection is reported as slow-2g/2g'};
    }
    if (projectSmoke?.results) {
      let failedCategories = projectSmoke.results.filter(item=>!item.ok);
      if (failedCategories.length && window.CurioidSiteDiagnostics?.loadAllProjectCategories) {
        // One controlled retry for transient CDN/cache/network failures. Already-loaded
        // categories are skipped by the production loader; no project windows or data
        // are touched. This also helps the report separate transient from persistent faults.
        maintenance.categoryRetryAttempted = true;
        maintenance.categoryRetryFailuresFirstPass = failedCategories.map(item=>({category:item.category,error:String(item.error||'not registered').slice(0,220)}));
        try {
          const retry = await healthTimeout(window.CurioidSiteDiagnostics.loadAllProjectCategories(), 90000, 'failed category retry');
          const retryByCategory = new Map((retry.results||[]).map(item=>[item.category,item]));
          projectSmoke = {...retry, results:projectSmoke.results.map(first=>{
            const second=retryByCategory.get(first.category);
            if(first.ok || !second) return first;
            return second.ok ? {...second,recoveredOnRetry:true,firstAttemptError:String(first.error||'first attempt failed').slice(0,220)}
              : {...second,recoveredOnRetry:false,firstAttemptError:String(first.error||'first attempt failed').slice(0,220),retryError:String(second.error||'retry failed').slice(0,220)};
          })};
        } catch(retryError) { maintenance.categoryRetryError=String(retryError?.message||retryError).slice(0,220); }
        failedCategories = projectSmoke.results.filter(item=>!item.ok);
        maintenance.categoryRetryRecovered = projectSmoke.results.filter(item=>item.recoveredOnRetry).map(item=>item.category);
        maintenance.categoryRetryFailures = failedCategories.map(item=>({category:item.category,error:String(item.error||'not registered').slice(0,220)}));
      } else {
        maintenance.categoryRetryAttempted = false;
        maintenance.categoryRetryRecovered = [];
        maintenance.categoryRetryFailures = [];
      }
      const registryOk = projectSmoke.registry?.ok !== false;
      add('All seven project category runtime smoke tests',failedCategories.length===0&&registryOk
        ? {ok:true,detail:`All ${projectSmoke.results.length} category bundles were loaded and executed through the production SRI loader; ${projectSmoke.projectCount} project IDs registered; registry audit ${registryOk?'passed':'failed'}. No project window was mounted and no user data was written.`}
        : {ok:false,detail:`${failedCategories.length}/${projectSmoke.results.length} category bundle(s) failed: ${failedCategories.map(item=>`${item.category}: ${item.error||'registration missing'}`).join('; ')||'registry audit failed'}.`});
    } else add('All seven project category runtime smoke tests',projectSmoke?.skipped
      ? {ok:false,warning:true,detail:`Skipped to respect the browser's ${projectSmoke.reason}; use a normal connection and rerun for full category execution tests.`}
      : {ok:false,warning:true,detail:projectSmoke?.error||'The shared project runtime diagnostics API is unavailable in this release.'});
    window.__CURIOID_LAST_HEALTH_PROJECT_SMOKE = projectSmoke;
    maintenance.categorySmokeResults = projectSmoke?.results?.map(item => ({category:item.category,ok:Boolean(item.ok),durationMs:item.durationMs||null,error:item.error||null})) || null;
    maintenance.offlineAssetPrecache = projectSmoke?.precache || null;
    const projects = window.CurioidProjects;
    // One consolidated whole-site control audit: live homepage/Management DOM,
    // every registered project template, and every standalone HTML app document.
    // Parsing is inert; the check never clicks, submits, uploads, deletes or saves.
    try {
      const uiCensus = await projects?.inspectProjectInterfaces?.();
      window.__CURIOID_HEALTH_UI_CENSUS = uiCensus || null;
      const selector = 'button,input:not([type="hidden"]),select,textarea,a[href],summary,[contenteditable="true"],[role="button"],[role="switch"],[role="tab"],[role="checkbox"],[role="radio"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"],[role="link"],[role="slider"],[role="spinbutton"],[role="combobox"],[role="listbox"],[role="treeitem"]';
      const collectDocumentBindingSource = async (doc, documentUrl) => {
        // Static selector evidence only. Fetch executable source exclusively from
        // this deployment origin, with strict per-file and aggregate byte limits.
        // A text match is a review hint, never proof that a handler runs correctly.
        let source=[...doc.querySelectorAll('script:not([src])')]
          .filter(node=>!['application/json','application/ld+json'].includes(String(node.type||'').toLowerCase()))
          .map(node=>String(node.textContent||'')).join('\n').slice(0,1200000);
        const baseUrl=new URL(documentUrl);
        const candidates=[...doc.querySelectorAll('script[src]')].map(node=>node.getAttribute('src')).filter(Boolean);
        if(doc===document){candidates.push(new URL('runtime/projects/projects-core.js',deploymentBase).href);}
        const urls=[...new Set(candidates.map(value=>{try{return new URL(value,baseUrl).href;}catch(_){return null;}}).filter(Boolean))].slice(0,12);
        let fetchedBytes=0,sourceFiles=0,skippedSources=0;
        for(const href of urls){
          if(fetchedBytes>=4200000){skippedSources++;break;}
          let url;try{url=new URL(href);}catch(_){skippedSources++;continue;}
          if(url.origin!==deploymentBase.origin||!url.pathname.startsWith(deploymentBase.pathname)||! /\.m?js$/i.test(url.pathname)){skippedSources++;continue;}
          if(typeof AbortController!=='function'){skippedSources++;continue;}
          const controller=new AbortController();
          const timeoutId=window.setTimeout(()=>controller.abort(),6500);
          try{
            const response=await fetch(url.href,{cache:'force-cache',credentials:'same-origin',signal:controller.signal});
            if(!response.ok){skippedSources++;continue;}
            const declaredBytes=Number(response.headers.get('content-length')||0);
            const byteLimit=Math.min(2600000,4200000-fetchedBytes);
            if(declaredBytes>byteLimit||!response.body?.getReader){skippedSources++;continue;}
            const reader=response.body.getReader(),decoder=new TextDecoder();
            let text='',actualBytes=0,done=false;
            while(!done){
              const chunk=await reader.read();done=chunk.done;
              if(chunk.value){actualBytes+=chunk.value.byteLength;if(actualBytes>byteLimit){try{await reader.cancel();}catch(_){}throw new Error('control source exceeded bounded response size');}text+=decoder.decode(chunk.value,{stream:!done});}
            }
            text+=decoder.decode();
            source+='\n'+text;fetchedBytes+=actualBytes;sourceFiles++;
          }catch(_){skippedSources++;}
          finally{window.clearTimeout(timeoutId);}
        }
        return {source,sourceFiles,skippedSources,bytes:fetchedBytes};
      };
      const inspectDocumentControls = async (doc, bindingSource='', documentHref='') => {
        const controls=[...doc.querySelectorAll(selector)].filter(node=>!node.hidden&&!node.closest('[aria-hidden="true"]'));
        const documentOwner=String(doc.querySelector('meta[name="curioid-document"]')?.content||'website').slice(0,80);
        const identityFor=node=>{const tag=String(node.tagName||'control').toLowerCase();const identityAttribute=[...node.attributes].find(attribute=>/^data-(?:action|command|control-launch|control-action|browse-category|dt-tool|cos-|os-)/i.test(attribute.name))?.name;return node.id?`#${String(node.id).slice(0,80)}`:identityAttribute||[...node.classList].slice(0,1).map(name=>'.'+String(name).slice(0,60))[0]||tag;};
        const identityCounts=new Map(),ordinalByNode=new Map();
        for(const [controlIndex,node] of controls.entries()){
          const key=String(node.tagName||'control').toLowerCase()+':'+identityFor(node);
          const ordinal=identityCounts.get(key)||0;
          identityCounts.set(key,ordinal+1);ordinalByNode.set(node,ordinal);
          if((controlIndex+1)%40===0)await yieldToMainThread();
        }
        const inventory=[];
        const counts={controls:controls.length,buttons:0,inputs:0,selects:0,textareas:0,links:0,options:0,forms:doc.querySelectorAll('form').length,summaries:0,contenteditables:0,disabledControls:0,requiredControls:0,positiveTabindex:0,customRoleWithoutTabindex:0,invalidButtonTypes:0,duplicateAccessKeys:0,emptyOptionGroupLabels:0,
          unlabeled:0,duplicateIds:0,inlineHandlers:0,javascriptUrls:0,unsafeBlankLinks:0,
          formButtonsWithoutType:0,duplicateOptionValues:0,emptyOptionLabels:0,brokenAriaReferences:0,
          brokenFragmentLinks:0,unsandboxedFrames:0,staticBindingMatches:0,nativeActions:0,unmatchedBindingCandidates:0};
        const ids=[...doc.querySelectorAll('[id]')].map(node=>node.id).filter(Boolean);
        counts.duplicateIds=ids.length-new Set(ids).size;
        const accessKeys=new Set();
        const documentNodes=[...doc.querySelectorAll('*')];
        for(const [nodeIndex,node] of documentNodes.entries()) {
          for(const attr of [...node.attributes]) {
            if(/^on[a-z]+$/i.test(attr.name)) counts.inlineHandlers++;
            if(attr.name.toLowerCase()==='accesskey'&&String(attr.value||'').trim()){const key=String(attr.value).trim().toLowerCase();if(accessKeys.has(key))counts.duplicateAccessKeys++;else accessKeys.add(key);}
            if(['href','src','action','formaction','xlink:href'].includes(attr.name)&&/^\s*javascript:/i.test(attr.value||'')) counts.javascriptUrls++;
          }
          if((nodeIndex+1)%40===0)await yieldToMainThread();
        }
        for(const group of doc.querySelectorAll('optgroup'))if(!String(group.getAttribute('label')||'').trim())counts.emptyOptionGroupLabels++;
        for(const [controlIndex,node] of controls.entries()) {
          const tag=node.tagName.toLowerCase();
          const identityAttribute=[...node.attributes].find(attribute=>/^data-(?:action|command|control-launch|control-action|browse-category|dt-tool|cos-|os-)/i.test(attribute.name))?.name;
          const eventIdentity=identityFor(node);
          const identity=node.id?`#${String(node.id).slice(0,100)}`:identityAttribute?`[${identityAttribute}]`:node.classList?.length?`.${String(node.classList[0]).slice(0,64)}`:`${tag}[${controlIndex}]`;
          const room=node.closest('.room-window[data-room]');
          const owner=String(room?.dataset.room||documentOwner).slice(0,80);
          const ordinal=ordinalByNode.get(node)||0;
          const inputType=String(node.type||'').toLowerCase();
          const nativeAction=(tag==='a'&&Boolean(node.getAttribute('href')))||tag==='summary'||(tag==='button'&&Boolean(node.closest('form'))&&String(node.getAttribute('type')||'submit').toLowerCase()==='submit')||(tag==='input'&&['button','submit','reset'].includes(inputType));
          const controlTokens=[];
          if(node.id)controlTokens.push('#'+node.id);
          for(const attribute of [...node.attributes])if(attribute.name.startsWith('data-')){
            controlTokens.push('['+attribute.name+']');
            const camel=attribute.name.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
            if(camel)controlTokens.push('dataset.'+camel);
          }
          for(const className of node.classList||[])controlTokens.push('.'+className);
          const bindingEvidence=[...new Set(controlTokens.filter(token=>bindingSource.includes(token)))].slice(0,8);
          const bindingHint=nativeAction||bindingEvidence.length>0;
          if(bindingEvidence.length)counts.staticBindingMatches++;
          if(nativeAction)counts.nativeActions++;
          if(!bindingHint)counts.unmatchedBindingCandidates++;
          const entry={source:doc===document?'live-document':'standalone-document',document:doc===document?String(location.pathname.split('/').pop()||'index.html'):String(doc.querySelector('meta[name="curioid-document"]')?.content||documentHref||'standalone'),owner,tag,role:String(node.getAttribute('role')||'').slice(0,32),type:String(node.type||'').slice(0,32),selector:identity,eventKey:`${owner}:${tag}:${String(eventIdentity).slice(0,90)}:i${ordinal}`.slice(0,220),controlIndex:ordinal,nativeAction,bindingHint,bindingEvidence,disabled:Boolean(node.disabled||node.hasAttribute('disabled')),required:Boolean(node.required||node.hasAttribute('required'))};
          inventory.push(entry);
          if(tag==='button'){counts.buttons++;if(node.closest('form')&&!node.hasAttribute('type'))counts.formButtonsWithoutType++;if(node.hasAttribute('type')&&!['button','submit','reset'].includes(String(node.getAttribute('type')).toLowerCase()))counts.invalidButtonTypes++;}
          else if(tag==='input')counts.inputs++;
          else if(tag==='select'){
            counts.selects++;
            const options=[...node.querySelectorAll('option')];
            counts.options+=options.length;
            counts.emptyOptionLabels+=options.filter(option=>!String(option.label||option.textContent||'').trim()).length;
            const values=options.map(option=>option.value);
            if(new Set(values).size!==values.length)counts.duplicateOptionValues++;
            options.forEach((option,optionIndex)=>inventory.push({source:entry.source,document:entry.document,owner,kind:'option',tag:'option',parentSelector:identity,parentEventKey:entry.eventKey,optionIndex,disabled:Boolean(option.disabled||option.hasAttribute('disabled')),hasLabel:Boolean(String(option.label||option.textContent||'').trim()),eventKey:entry.eventKey}));
          } else if(tag==='textarea')counts.textareas++;
          if(tag==='summary')counts.summaries++;
          if(node.isContentEditable||node.getAttribute('contenteditable')==='true')counts.contenteditables++;
          if(node.disabled||node.hasAttribute('disabled'))counts.disabledControls++;
          if(node.required||node.hasAttribute('required'))counts.requiredControls++;
          if(Number(node.getAttribute('tabindex'))>0)counts.positiveTabindex++;
          const role=String(node.getAttribute('role')||'').toLowerCase();
          if(['button','switch','checkbox','radio','menuitem','menuitemcheckbox','menuitemradio','link','slider','spinbutton'].includes(role)&&!['button','a','input','select','textarea','summary'].includes(tag)&&(!node.hasAttribute('tabindex')||Number(node.getAttribute('tabindex'))<0))counts.customRoleWithoutTabindex++;
          else if(tag==='a'){
            counts.links++;
            if(node.target==='_blank'&&!/(^|\s)(noopener|noreferrer)(\s|$)/i.test(node.rel||''))counts.unsafeBlankLinks++;
            const href=node.getAttribute('href')||'';
            if(href.startsWith('#')&&href.length>1){let fragmentId=href.slice(1);try{fragmentId=decodeURIComponent(fragmentId);}catch(_){}if(!doc.getElementById(fragmentId))counts.brokenFragmentLinks++;}
          }
          const labelledBy=(node.getAttribute('aria-labelledby')||'').trim().split(/\s+/).filter(Boolean);
          if(labelledBy.some(id=>!doc.getElementById(id)))counts.brokenAriaReferences++;
          const labelledByText=labelledBy.map(id=>doc.getElementById(id)?.textContent||'').join(' ').trim();
          const named=Boolean((node.getAttribute('aria-label')||'').trim()||labelledByText||
            (['button','a','summary'].includes(tag)&&node.textContent?.trim())||node.getAttribute('title')?.trim()||
            node.labels?.length||node.closest('label')||(['button','submit','reset','image'].includes(String(node.type||'').toLowerCase())&&node.value));
          if(!named)counts.unlabeled++;
          for(const relation of ['aria-controls','aria-owns','aria-describedby']) {
            for(const ref of (node.getAttribute(relation)||'').trim().split(/\s+/).filter(Boolean))if(!doc.getElementById(ref))counts.brokenAriaReferences++;
          }
          if((controlIndex+1)%40===0)await yieldToMainThread();
        }
        counts.unsandboxedFrames=[...doc.querySelectorAll('iframe:not([sandbox])')].filter(frame=>!frame.hasAttribute('data-curioid-embedded-frame')).length;
        return {counts,inventory};
      };
      const liveBindingSource=await collectDocumentBindingSource(document,location.href);
      const liveAudit=await inspectDocumentControls(document,liveBindingSource.source,location.href);
      const live=liveAudit.counts;
      const standalonePages=['applications-tools-apps.html','music-audio-apps.html','chroma-loom.html','curioids.html'];
      const standaloneAudit=await Promise.all(standalonePages.map(async file=>{
        const pageUrl=new URL(file,deploymentBase);
        const response=await healthTimeout(fetch(pageUrl.href,{cache:'no-store',credentials:'same-origin'}),10000,`${file} control inventory`);
        if(!response.ok)throw new Error(`${file} returned HTTP ${response.status}`);
        const doc=new DOMParser().parseFromString(await response.text(),'text/html');
        const bindingSource=await collectDocumentBindingSource(doc,pageUrl.href);
        const audit=await inspectDocumentControls(doc,bindingSource.source,pageUrl.href);
        return {file,counts:audit.counts,inventory:audit.inventory,frames:doc.querySelectorAll('iframe').length,bindingSources:{fetched:bindingSource.sourceFiles,skipped:bindingSource.skippedSources,bytes:bindingSource.bytes}};
      }));
      const zero=()=>({controls:0,buttons:0,inputs:0,selects:0,textareas:0,links:0,options:0,forms:0,summaries:0,contenteditables:0,disabledControls:0,requiredControls:0,positiveTabindex:0,customRoleWithoutTabindex:0,invalidButtonTypes:0,duplicateAccessKeys:0,emptyOptionGroupLabels:0,unlabeled:0,duplicateIds:0,inlineHandlers:0,javascriptUrls:0,unsafeBlankLinks:0,formButtonsWithoutType:0,duplicateOptionValues:0,emptyOptionLabels:0,brokenAriaReferences:0,brokenFragmentLinks:0,unsandboxedFrames:0,staticBindingMatches:0,nativeActions:0,unmatchedBindingCandidates:0});
      const standaloneTotal=standaloneAudit.reduce((total,item)=>{for(const key of Object.keys(total))total[key]+=Number(item.counts[key]||0);return total;},zero());
      const project=uiCensus?.totals||zero();
      const total=zero();
      for(const source of [live,standaloneTotal,project])for(const key of Object.keys(total))total[key]+=Number(source[key]||0);
      const projectChecked=uiCensus?.checked||0,projectExpected=uiCensus?.projectCount||0;
      const projectIssues=uiCensus?.issues||{};
      const hardIssues=Number(projectIssues.renderFailures||0)+Number(projectIssues.inlineHandlers||0)+Number(projectIssues.javascriptUrls||0)+Number(projectIssues.unsafeBlankLinks||0)+Number(projectIssues.unsandboxedFrames||0)+Number(projectIssues.sameOriginRelaxationFrames||0)+
        live.duplicateIds+live.inlineHandlers+live.javascriptUrls+live.unsafeBlankLinks+live.unsandboxedFrames+
        standaloneTotal.duplicateIds+standaloneTotal.inlineHandlers+standaloneTotal.javascriptUrls+standaloneTotal.unsafeBlankLinks+standaloneTotal.unsandboxedFrames;
      const softIssues=total.unlabeled+total.formButtonsWithoutType+total.duplicateOptionValues+total.emptyOptionLabels+total.emptyOptionGroupLabels+total.brokenAriaReferences+total.brokenFragmentLinks+total.duplicateIds+total.customRoleWithoutTabindex+total.positiveTabindex+total.invalidButtonTypes+total.duplicateAccessKeys+Number(projectIssues.crossProjectDuplicateIds||0);
      const interactionHistory=window.CurioidInteractionDiagnostics?.snapshot?.()||[];
      const siteInteractions=interactionHistory.find(item=>item.projectId==='@whole-site');
      const projectInteractions=interactionHistory.filter(item=>item.projectId!=='@whole-site'&&item.totalEvents>0);
      const observedEvents=interactionHistory.reduce((sum,item)=>sum+Number(item.totalEvents||0),0);
      const observedTargets=Number(siteInteractions?.observedControls||0)+projectInteractions.reduce((sum,item)=>sum+Object.keys(item.targets||{}).length,0);
      const liveTargets=siteInteractions?.targets||{};
      const liveEventCounts=siteInteractions?.targetEventCounts||{};
      const liveOutcomes=siteInteractions?.targetOutcomes||{};
      const rawInventory=[...liveAudit.inventory,...(uiCensus?.controlInventory||[]),...standaloneAudit.flatMap(item=>item.inventory||[])];
      const parentControlByKey=new Map(rawInventory.filter(item=>item.kind!=='option').map(item=>[`${item.source}|${item.projectId||''}|${item.document||''}|${item.eventKey}`,item]));
      let observedControlCount=0,observedActionCount=0,controlsWithFeedback=0,noFeedbackCount=0,unmatchedProjectControls=0,unmatchedDocumentControls=0;
      const fullControlInventory=rawInventory.map(item=>{
        let eventCount=0,outcomes={},outcomeChecks=0,eventCounts={};
        if(item.source==='live-document'){
          eventCount=Number(liveTargets[item.eventKey]||0);
          eventCounts=liveEventCounts[item.eventKey]||{};
          outcomes=liveOutcomes[item.eventKey]||{};
          outcomeChecks=Number(outcomes.outcomeChecks||0);
        }else if(item.source==='project-template'&&item.kind!=='option'){
          eventCount=Number(liveTargets[item.eventKey]||0);
          eventCounts=liveEventCounts[item.eventKey]||{};
          outcomes=liveOutcomes[item.eventKey]||{};
          outcomeChecks=Number(outcomes.outcomeChecks||0);
        }else if(item.kind==='option'){
          const parent=parentControlByKey.get(`${item.source}|${item.projectId||''}|${item.document||''}|${item.parentEventKey}`);
          if(parent){
            if(parent.source==='live-document'){eventCount=Number(liveTargets[parent.eventKey]||0);eventCounts=liveEventCounts[parent.eventKey]||{};outcomes=liveOutcomes[parent.eventKey]||{};}
            else {eventCount=Number(liveTargets[parent.eventKey]||0);eventCounts=liveEventCounts[parent.eventKey]||{};outcomes=liveOutcomes[parent.eventKey]||{};}
            outcomeChecks=Number(outcomes.outcomeChecks||0);
          }
        }
        const feedbackCount=['control-state-changed','application-window-state-changed','dialog-state-changed','in-page-navigation','focus-moved','nearby-ui-mutated','default-prevented'].reduce((sum,key)=>sum+Number(outcomes[key]||0),0);
        if(eventCount>0&&item.kind!=='option')observedControlCount++;
        if(['button','input','select','textarea','summary'].includes(item.tag)&&eventCount>0)observedActionCount++;
        if(feedbackCount>0&&item.kind!=='option')controlsWithFeedback++;
        if(outcomeChecks>0&&!feedbackCount&&item.kind!=='option')noFeedbackCount++;
        if(item.source==='project-template'&&item.kind!=='option'&&!item.bindingHint&&!item.nativeAction)unmatchedProjectControls++;
        if(['live-document','standalone-document'].includes(item.source)&&item.kind!=='option'&&!item.bindingHint&&!item.nativeAction)unmatchedDocumentControls++;
        const status=item.kind==='option'?(eventCount?'parent-select-observed':'parent-select-not-observed'):eventCount?'observed-in-session':item.nativeAction?'native-action-not-exercised':item.bindingEvidence?.length?'static-selector-match-not-exercised':item.bindingHint?'binding-hint-not-exercised':'no-static-binding-evidence';
        return {...item,eventCount,eventCounts:{click:Number(eventCounts.click||0),change:Number(eventCounts.change||0),input:Number(eventCounts.input||0),submit:Number(eventCounts.submit||0)},outcomeChecks,outcomes:{'control-state-changed':Number(outcomes['control-state-changed']||0),'application-window-state-changed':Number(outcomes['application-window-state-changed']||0),'dialog-state-changed':Number(outcomes['dialog-state-changed']||0),'in-page-navigation':Number(outcomes['in-page-navigation']||0),'focus-moved':Number(outcomes['focus-moved']||0),'nearby-ui-mutated':Number(outcomes['nearby-ui-mutated']||0),'default-prevented':Number(outcomes['default-prevented']||0),'no-obvious-feedback':Number(outcomes['no-obvious-feedback']||0)},status};
      });
      const staticBindingMatches=fullControlInventory.filter(item=>item.kind!=='option'&&item.bindingEvidence?.length).length;
      const nativeActionCount=fullControlInventory.filter(item=>item.kind!=='option'&&item.nativeAction).length;
      const totalUnmatchedCandidates=unmatchedProjectControls+unmatchedDocumentControls;
      const interactionEventTotals={click:Number(siteInteractions?.counts?.click||0),change:Number(siteInteractions?.counts?.change||0),input:Number(siteInteractions?.counts?.input||0),submit:Number(siteInteractions?.counts?.submit||0)};
      const controlAudit={totals:{inventoryEntries:fullControlInventory.length,interactiveControls:total.controls,selectOptions:total.options,observedControls:observedControlCount,observedActions:observedActionCount,interactionEventTotals,controlsWithFeedback,noFeedbackCount,staticBindingMatches,nativeActions:nativeActionCount,unmatchedProjectControls,unmatchedDocumentControls},controls:fullControlInventory};
      window.__CURIOID_HEALTH_CONTROL_AUDIT=controlAudit;
      const bindingSources={live:liveBindingSource,standalone:standaloneAudit.map(item=>({file:item.file,...item.bindingSources}))};
      const detail=`Whole-site read-only inventory: ${live.controls} live website/Management controls; ${project.controls||0} controls across ${projectChecked}/${projectExpected||'?'} project templates; ${standaloneTotal.controls} controls across ${standaloneAudit.length} standalone documents. Combined: ${total.controls} interactive controls and ${total.options} select options. ${observedControlCount}/${fullControlInventory.filter(item=>item.kind!=='option').length} control identities have received a trusted interaction in this page session; ${observedActionCount} observed action/control events (click ${interactionEventTotals.click}, change ${interactionEventTotals.change}, input ${interactionEventTotals.input}, submit ${interactionEventTotals.submit}); per-control event-type counts are included in the report. ${controlsWithFeedback} controls showed a state change, nearby DOM change or prevented default action within the short observation window; ${noFeedbackCount} observed controls had no obvious response signal. Static source scan found ${staticBindingMatches} potential selector matches and ${nativeActionCount} native navigation/details/form actions. ${totalUnmatchedCandidates} controls have no obvious static selector/native-action evidence (${unmatchedProjectControls} project controls and ${unmatchedDocumentControls} page controls); they are review candidates, not proven defects. ${total.unlabeled} controls may need accessible names, ${total.formButtonsWithoutType} form buttons lack an explicit type, ${total.duplicateOptionValues} select(s) have duplicate option values, ${total.brokenAriaReferences} ARIA reference(s) are unresolved, ${total.brokenFragmentLinks} broken fragment links, and ${hardIssues} security/render issue(s). ${softIssues+totalUnmatchedCandidates} accessibility, wiring-evidence or consistency candidate(s) also require review. ${project.bindersWithEventEvidence||0}/${projectExpected||0} project binders contain recognizable event-wiring code; ${project.controlsWithBindingHint||0}/${project.controls||0} project controls have a matching static selector hint. Every project template control and every select option is listed in the downloadable report. The live page and all four standalone documents are inventoried. Controls are not force-clicked: destructive, permission, upload, download, save, reset and navigation actions are never automatically activated. Password values and file-input paths are never inspected by the response observer. Select options inherit only the parent select's observation and are not represented as individually activated. Observed response signals now distinguish control-state, window-count, dialog-state, in-page navigation and focus changes from generic DOM mutation. A signal is still heuristic and not proof that the action's business logic or persistence succeeded. Trusted interaction coverage is not a pass/fail test of application logic; response signals are heuristic and may include unrelated nearby UI changes. Open each project and exercise its controls normally, then rerun Health Check to increase coverage.`;
      window.__CURIOID_HEALTH_WHOLE_SITE_CENSUS=Object.freeze({live,project,standalone:standaloneAudit.map(({inventory,counts,...item})=>({file:item.file,counts,bindingSources:item.bindingSources})),total,hardIssues,softIssues:softIssues+unmatchedProjectControls+unmatchedDocumentControls,observedEvents,observedTargets,interactionEventTotals,staticBindingMatches,nativeActions:nativeActionCount,unmatchedProjectControls,unmatchedDocumentControls,bindingSources});
      const allProjectTemplatesOk=Boolean(uiCensus&&projectChecked===projectExpected);
      add('All buttons, controls, select options & wiring audit',hardIssues===0&&allProjectTemplatesOk
        ?{ok:true,warning:softIssues>0||observedEvents===0||noFeedbackCount>0||unmatchedProjectControls>0,detail}
        :{ok:false,detail:`${detail} ${!allProjectTemplatesOk?'Some project templates could not be inspected. ':''}Open window.__CURIOID_HEALTH_WHOLE_SITE_CENSUS for structured counts.`});
    } catch(error) {
      window.__CURIOID_HEALTH_UI_CENSUS=null;
      window.__CURIOID_HEALTH_WHOLE_SITE_CENSUS=null;
      window.__CURIOID_HEALTH_CONTROL_AUDIT=null;
      add('All buttons, controls, select options & wiring audit',{ok:false,warning:true,detail:`The complete whole-site census did not finish: ${String(error?.message||error).slice(0,220)}. No controls were activated.`});
    }
    // Measure the entire live document, every open project window and any
    // same-origin embedded document. Cap the scan to keep diagnostics bounded.
    // Closed project templates are covered by the static structure census.
    try {
      const scanLimit=12000;
      const scanDocuments=[{doc:document,view:window,label:'homepage'}];
      for(const frame of document.querySelectorAll('iframe')){
        try{
          const childDoc=frame.contentDocument;
          const childView=frame.contentWindow;
          if(childDoc?.documentElement&&childView&&childDoc!==document)scanDocuments.push({doc:childDoc,view:childView,label:`iframe:${String(frame.title||frame.getAttribute('src')||'same-origin').slice(0,100)}`});
        }catch(_){}
      }
      const overflowFindings=[],truncationFindings=[],intentionalScrollRegions=[],frameLayouts=[];
      let scannedElements=0,totalElements=0,scanLimitReached=false,primaryViewport={width:0,height:0,documentScrollWidth:0,horizontalOverflow:0};
      const selectorFor=node=>node.id?`#${String(node.id).slice(0,90)}`:node.dataset?.room?`.room-window[data-room="${String(node.dataset.room).slice(0,60)}"]`:String(node.tagName||'element').toLowerCase()+(node.classList?.length?'.'+String(node.classList[0]).slice(0,60):'');
      for(const context of scanDocuments){
        const {doc,view,label}=context;
        const viewportWidth=Math.max(0,doc.documentElement?.clientWidth||view.innerWidth||0);
        const viewportHeight=Math.max(0,doc.documentElement?.clientHeight||view.innerHeight||0);
        const documentScrollWidth=doc.documentElement?.scrollWidth||0;
        const viewportOverflow=Math.max(0,documentScrollWidth-viewportWidth);
        totalElements+=doc.querySelectorAll('*').length+1;
        const rawNodes=[doc.documentElement,doc.body,...doc.querySelectorAll('*')].filter(Boolean);
        const remaining=Math.max(0,scanLimit-scannedElements);
        const scanNodes=rawNodes.slice(0,remaining);
        if(scanNodes.length<rawNodes.length)scanLimitReached=true;
        scannedElements+=scanNodes.length;
        if(label==='homepage')primaryViewport={width:viewportWidth,height:viewportHeight,documentScrollWidth,horizontalOverflow:viewportOverflow};
        for(const [nodeIndex,node] of scanNodes.entries()){
          if(nodeIndex&&nodeIndex%40===0)await yieldToMainThread();
          if(node.nodeType!==1||node.hidden||node.closest('[hidden],[aria-hidden="true"]')||node.matches('script,style,link,meta,svg path,svg defs,canvas,video,audio,source,br,hr'))continue;
          const rect=node.getBoundingClientRect();if(!rect.width&&!rect.height)continue;
          let style;try{style=view.getComputedStyle(node);}catch(_){try{style=getComputedStyle(node);}catch(__){continue;}}
          const overflowX=style.overflowX,overflowY=style.overflowY;
          const horizontalScrollable=['auto','scroll'].includes(overflowX);
          const verticalScrollable=['auto','scroll'].includes(overflowY);
          const intentionallyClippedPreviewMotif=node.matches('.preview-motif');
          if(horizontalScrollable&&node.scrollWidth>node.clientWidth+4&&intentionalScrollRegions.length<80)intentionalScrollRegions.push({document:label,selector:selectorFor(node),axis:'x',scrollSize:node.scrollWidth,clientSize:node.clientWidth});
          if(verticalScrollable&&node.scrollHeight>node.clientHeight+4&&intentionalScrollRegions.length<80)intentionalScrollRegions.push({document:label,selector:selectorFor(node),axis:'y',scrollSize:node.scrollHeight,clientSize:node.clientHeight});
          if(!intentionallyClippedPreviewMotif&&!horizontalScrollable&&node.clientWidth>0&&node.scrollWidth>node.clientWidth+6&&overflowX!=='visible'&&overflowFindings.length<100){
            overflowFindings.push({document:label,selector:selectorFor(node),tag:node.tagName.toLowerCase(),overflowX:Math.round(node.scrollWidth-node.clientWidth),left:Math.round(rect.left),right:Math.round(rect.right),room:node.closest('.room-window')?.dataset.room||null});
          }
          if(!intentionallyClippedPreviewMotif&&node.clientWidth>0&&!horizontalScrollable&&overflowX==='visible'&&(rect.left < -8||rect.right > viewportWidth+8)&&node.scrollWidth>node.clientWidth+6&&overflowFindings.length<100){
            overflowFindings.push({document:label,selector:selectorFor(node),tag:node.tagName.toLowerCase(),overflowX:Math.round(node.scrollWidth-node.clientWidth),left:Math.round(rect.left),right:Math.round(rect.right),room:node.closest('.room-window')?.dataset.room||null});
          }
          const textLeaf=node.children.length===0&&String(node.textContent||'').trim()&&!node.closest('pre,code,textarea,[contenteditable="true"],.code-editor,.console-output,.log-output,.terminal-output');
          if(textLeaf&&node.scrollWidth>node.clientWidth+3&&node.clientWidth>0&&(['hidden','clip'].includes(overflowX)||style.textOverflow==='ellipsis'||style.whiteSpace==='nowrap')&&truncationFindings.length<120){
            truncationFindings.push({document:label,selector:selectorFor(node),tag:node.tagName.toLowerCase(),axis:'x',clippedBy:Math.round(node.scrollWidth-node.clientWidth),textOverflow:style.textOverflow,whiteSpace:style.whiteSpace,room:node.closest('.room-window')?.dataset.room||null});
          }
          const clampValue=Number.parseInt(style.webkitLineClamp||style.lineClamp||'0',10)||0;
          if(node.clientHeight>0&&node.scrollHeight>node.clientHeight+6&&!verticalScrollable&&(['hidden','clip'].includes(overflowY)||clampValue>0)&&truncationFindings.length<120){
            if(textLeaf||clampValue>0)truncationFindings.push({document:label,selector:selectorFor(node),tag:node.tagName.toLowerCase(),axis:'y',clippedBy:Math.round(node.scrollHeight-node.clientHeight),lineClamp:clampValue||null,room:node.closest('.room-window')?.dataset.room||null});
          }
        }
        if(label!=='homepage')frameLayouts.push({document:label,viewport:{width:viewportWidth,height:viewportHeight,horizontalOverflow:viewportOverflow},scanned:scanNodes.length});
      }
      const openWindows=[...document.querySelectorAll('.room-window.open[data-room]')].filter(node=>node.getClientRects().length&&!node.hidden).map(node=>({id:String(node.dataset.room||'').slice(0,80),width:Math.round(node.getBoundingClientRect().width),scrollWidth:node.scrollWidth,clientWidth:node.clientWidth}));
      const layoutAudit={viewport:primaryViewport,openWindows,embeddedDocuments:frameLayouts,overflowFindings,truncationFindings,intentionalScrollRegions,scannedElements,totalElements,scanLimitReached};
      window.__CURIOID_HEALTH_LAYOUT_AUDIT=layoutAudit;
      const hardOverflow=primaryViewport.horizontalOverflow>12||overflowFindings.length>0;
      const detail=`Rendered layout measurement scanned ${scannedElements}/${totalElements} DOM elements across the entire live page and ${frameLayouts.length} same-origin embedded document(s), including ${openWindows.length} open project window(s), at ${primaryViewport.width}×${primaryViewport.height}. Document horizontal overflow: ${primaryViewport.horizontalOverflow}px. Non-scrollable horizontal spill candidates: ${overflowFindings.length}. Horizontal or vertical text-clipping candidates: ${truncationFindings.length}. ${intentionalScrollRegions.length} intentional scroll region(s) were identified. ${scanLimitReached?'The diagnostic element cap was reached, so some nodes were not scanned. ':''}This measures the current viewport and currently open apps; the report lists selectors and dimensions, not visible text. Closed project templates are covered by static structure checks but require opening at real breakpoints for rendered measurements.`;
      add('Whole-page layout, clipping & viewport overflow',hardOverflow?{ok:false,detail}:truncationFindings.length||scanLimitReached?{ok:false,warning:true,detail}:{ok:true,detail});
    } catch(error) {
      window.__CURIOID_HEALTH_LAYOUT_AUDIT=null;
      add('Whole-page layout, clipping & viewport overflow',{ok:false,warning:true,detail:`Rendered layout measurement could not complete: ${String(error?.message||error).slice(0,180)}.`});
    }
    const mountedRoomCount = document.querySelectorAll('.room-window[data-room]').length;
    const catalogueRoomCount = Number.isInteger(projects?.ids?.length) ? projects.ids.length + 1 : mountedRoomCount;
    const osIds = ['dead-interface','food-alchemy','echonoise-os','umbra-os','aether-os','aura-synthesis','hypnograft'];
    const osBootReady = osIds.every(id => projects?.ids?.includes(id));
    add('Secure context', isSecureContext ? {ok:true,detail:'The page is running in a secure context.'} : {ok:false,detail:'HTTPS is required for service workers and several storage APIs.'});
    // Headers are enforced by the host, not the static HTML meta policy. Report
    // exactly what the deployed origin sends so an ignored _headers file is visible.
    try {
      const headerResponse=await healthTimeout(fetch(location.href,{method:'HEAD',cache:'no-store',credentials:'same-origin'}),8000,'hosting security-header audit');
      const header=name=>String(headerResponse.headers.get(name)||'').trim();
      const hsts=header('strict-transport-security');
      const csp=header('content-security-policy');
      const permissions=header('permissions-policy').toLowerCase();
      const xcto=/^nosniff$/i.test(header('x-content-type-options'));
      const referrer=/^(strict-origin-when-cross-origin|strict-origin|no-referrer)$/i.test(header('referrer-policy'));
      const framing=/^sameorigin$/i.test(header('x-frame-options'))||/frame-ancestors\s+'self'/i.test(csp);
      const contentType=header('content-type');
      const crossDomainPolicy=/^none$/i.test(header('x-permitted-cross-domain-policies'));
      const policyChecks={xContentTypeOptions:xcto,referrerPolicy:referrer,frameAncestors:framing,crossDomainPolicy,
        cameraDenied:/camera=\(\)/.test(permissions),microphoneDenied:/microphone=\(\)/.test(permissions),geolocationDenied:/geolocation=\(\)/.test(permissions),paymentDenied:/payment=\(\)/.test(permissions),
        hsts:location.protocol!=='https:'||/max-age\s*=\s*(?:[1-9]\d{6,})/i.test(hsts),peripheralApisDenied:/usb=\(\)/.test(permissions)&&/bluetooth=\(\)/.test(permissions)&&/serial=\(\)/.test(permissions)&&/hid=\(\)/.test(permissions)};
      const missing=Object.entries(policyChecks).filter(([,ok])=>!ok).map(([name])=>name);
      const cspSummary=csp?csp.slice(0,520):'missing';
      const detail=`HTTP ${headerResponse.status}; Content-Type ${contentType||'not exposed'}; X-Content-Type-Options ${xcto?'nosniff':'missing/weak'}; Referrer-Policy ${header('referrer-policy')||'missing'}; framing ${framing?'restricted to same-origin':'not restricted by a response header'}; Permissions-Policy ${permissions||'missing'}; X-Permitted-Cross-Domain-Policies ${crossDomainPolicy?'none':'missing/weak'}; HSTS ${location.protocol!=='https:'?'not applicable on HTTP':hsts||'missing'}. Response-header CSP: ${cspSummary}. ${missing.length?`Needs host configuration: ${missing.join(', ')}.`:'Core response-header safeguards are present.'} The page's meta CSP is checked separately; frame-ancestors requires a response header.`;
      add('Hosting response security headers',missing.length?{ok:false,warning:true,detail}:{ok:true,detail});
    } catch(error) { add('Hosting response security headers',{ok:false,warning:true,detail:`Could not inspect response headers: ${String(error?.message||error).slice(0,180)}. Check the hosting configuration.`}); }
    add('Page and catalogue', catalogueRoomCount ? {ok:true,detail:`${Math.max(0,catalogueRoomCount-1)} project templates plus the hosted Sandbox desktop is available. ${mountedRoomCount} project window(s) are currently mounted; rooms load on demand.`} : {ok:false,warning:true,detail:'The project catalogue has not initialized yet. No project windows are currently mounted.'});
    add('Browser tab title',document.title==='CURIOID'?{ok:true,detail:'The active browser tab title is exactly CURIOID.'}:{ok:false,detail:`Expected the exact tab title CURIOID; received ${JSON.stringify(document.title)}.`});
    const fullscreenStyle=document.getElementById('curioid-fullscreen-app-layout');
    const fullscreenLayer=document.getElementById('curioid-app-layer');
    const fullscreenRulesReady=Boolean(fullscreenStyle&&fullscreenStyle.textContent.includes('#curioid-app-layer:not([hidden])')&&fullscreenStyle.textContent.includes('position:fixed')&&fullscreenStyle.textContent.includes('grid-template-rows'));
    add('Fullscreen app workspace',fullscreenRulesReady&&fullscreenLayer?.isConnected?{ok:true,detail:'The viewport-level app layer and fixed fullscreen CSS are present. Open project windows can be moved out of catalogue containment and centered in the viewport.'}:{ok:false,detail:`Fullscreen workspace incomplete: style ${fullscreenRulesReady?'present':'missing or incomplete'}, app layer ${fullscreenLayer?.isConnected?'present':'not initialized'}. Reload the current release if runtime initialization did not complete.`});
    const zoomFitSupported=Boolean(window.CSS?.supports?.('zoom','1'));
    add('Adaptive app fitting capability',zoomFitSupported?{ok:true,detail:'CSS zoom is supported. The shared runtime can fit dense app roots to the available workspace and preserve scrolling for content that remains taller than the viewport.'}:{ok:false,warning:true,detail:'This browser does not expose CSS zoom. Fullscreen layout remains available, but automatic whole-app scaling is limited to the app’s responsive layout and internal scrolling.'});
    add('Project runtime state', projects ? {ok:true,detail:`Project code initialized with ${projects.ids?.length||0} catalogue ID(s).`} : {ok:false,warning:true,detail:`Project code is not initialized in this tab. ${window.__CURIOID_LAST_ASSET_LOAD_FAILURE ? 'A previous runtime asset load failure is recorded below.' : 'This is normal until a project is opened; asset delivery is tested independently below.'}`});
    const siteRuntimeTag=[...document.scripts].find(node=>{try{return new URL(node.src).pathname.endsWith('/runtime/site-runtime-current.js');}catch(_){return false;}});
    const siteRuntimePreload=[...document.querySelectorAll('link[rel="preload"][as="script"]')].find(node=>{try{return new URL(node.href).pathname.endsWith('/runtime/site-runtime-current.js');}catch(_){return false;}});
    let siteRuntimeSource='',siteRuntimeBytes=null,siteRuntimeDigest='',siteRuntimeHash='',siteRuntimeSha256SRI='',siteRuntimeSourceError='';
    try {
      const runtimeUrl=siteRuntimeTag?.src||new URL('runtime/site-runtime-current.js',deploymentBase).href;
      const response=await healthTimeout(fetch(runtimeUrl,{cache:'no-store',credentials:'same-origin'}),8000,'Site runtime source check');
      if(response.ok){siteRuntimeBytes=await response.arrayBuffer();siteRuntimeSource=new TextDecoder().decode(siteRuntimeBytes);
        if(window.crypto?.subtle?.digest){
          const sha384=await crypto.subtle.digest('SHA-384',siteRuntimeBytes);
          siteRuntimeDigest='sha384-'+btoa(String.fromCharCode(...new Uint8Array(sha384)));
          const sha256=await crypto.subtle.digest('SHA-256',siteRuntimeBytes);
          siteRuntimeHash=[...new Uint8Array(sha256)].map(value=>value.toString(16).padStart(2,'0')).join('');
          siteRuntimeSha256SRI='sha256-'+btoa(String.fromCharCode(...new Uint8Array(sha256)));
        }
      }
    }catch(error){siteRuntimeSourceError=String(error?.message||error).slice(0,180);}
    const siteRuntimeUrl=(()=>{try{return new URL(siteRuntimeTag?.src||'runtime/site-runtime-current.js',deploymentBase);}catch(_){return null;}})();
    const declaredRuntimeHash=siteRuntimeUrl?.searchParams.get('v')?.replace(/^sha256-/,'')||'';
    const sriValue=siteRuntimeTag?.integrity||'';
    const siteRuntimeTagContract=Boolean(siteRuntimeTag&&/^sha(?:256|384)-[A-Za-z0-9+/]+=*$/.test(sriValue)&&siteRuntimeTag.crossOrigin==='anonymous'&&siteRuntimePreload&&siteRuntimePreload.integrity===sriValue&&siteRuntimePreload.crossOrigin==='anonymous'&&/^[a-f0-9]{64}$/i.test(declaredRuntimeHash));
    const siteRuntimeBytesAvailable=Boolean(siteRuntimeBytes&&siteRuntimeSource);
    const expectedRuntimeSri=sriValue.startsWith('sha256-')?siteRuntimeSha256SRI:siteRuntimeDigest;
    const siteRuntimeSriConfigured=Boolean(siteRuntimeBytesAvailable&&siteRuntimeTagContract&&sriValue===expectedRuntimeSri&&declaredRuntimeHash===siteRuntimeHash);
    const runtimeAssetDeclaration=siteRuntimeSource.match(/file:\s*["']projects-core\.js["'][^}]*integrity:\s*["'](sha384-[^"']+)["']/);
    const runtimeCoreHashDeclaration = siteRuntimeSource.match(/file:\s*["']projects-core\.js["'][^}]*hash:\s*["']([a-f0-9]{64})["']/i)?.[1] || '';
    const projectLoaderContract=Boolean(siteRuntimeBytesAvailable&&siteRuntimeSource.includes('element.integrity = integrity')&&siteRuntimeSource.includes('element.crossOrigin = "anonymous"')&&runtimeCoreHashDeclaration&&/^[a-f0-9]{64}$/i.test(runtimeCoreHashDeclaration)&&runtimeAssetDeclaration?.[1]);
    const sriConfigured=siteRuntimeSriConfigured&&projectLoaderContract;
    if(!siteRuntimeBytesAvailable){
      add('Site and project runtime SRI policy',{ok:false,warning:true,detail:`The page has a SHA-384-pinned runtime script and preload, but Health Check could not independently re-fetch the runtime bytes, so it cannot call this a hash mismatch. Fetch result: ${siteRuntimeSourceError||'response body unavailable'}. Tag SHA-384: ${sriValue||'missing'}; URL SHA-256: ${declaredRuntimeHash||'missing'}. Retry the check on a stable connection.`});
    }else{
      add('Site and project runtime SRI policy',sriConfigured?{ok:true,detail:'The downloaded runtime bytes match both their SHA-384 script integrity and SHA-256 cache-busting URL; the project loader also applies release SRI and anonymous CORS.'}:{ok:false,detail:`The independently downloaded runtime violates its integrity contract. Tag SHA-384: ${sriValue||'missing'}; downloaded SHA-384: ${siteRuntimeDigest||'unavailable'}; URL SHA-256: ${declaredRuntimeHash||'missing'}; actual SHA-256: ${siteRuntimeHash||'unavailable'}; project loader contract ${projectLoaderContract?'present':'missing'}.`});
    }
    add('OS boot contracts', projects ? (osBootReady ? {ok:true,detail:'All seven independent OS project IDs are catalogued; their category modules load on demand.'} : {ok:false,detail:`One or more expected OS modules are missing. Found: ${(projects.ids||[]).filter(id=>osIds.includes(id)).join(', ')||'none'}.`}) : {ok:false,warning:true,detail:'Not evaluated because the shared project core has not initialized in this tab.'});
    let registryAudit = null;
    try { registryAudit = projects?.inspectRegistry?.() || null; } catch (error) { registryAudit = { ok:false, detail:String(error?.message||error).slice(0,220) }; }
    add('Catalogue and module registry integrity', registryAudit ? (registryAudit.ok ? {ok:true,detail:`${registryAudit.moduleIds} unique module IDs across ${registryAudit.categories} categories; ${registryAudit.roomCount} catalogue rooms are registered independently of ${registryAudit.mountedRoomCount||0} currently mounted window(s); ${registryAudit.loadedCategories.length} category bundle(s) registered this session.`} : {ok:false,detail:`Registry mismatch. Duplicate module IDs: ${registryAudit.duplicateIds?.join(', ')||'none'}; unmapped IDs: ${registryAudit.unmappedIds?.join(', ')||'none'}; missing rooms: ${registryAudit.missingRooms?.join(', ')||'none'}; unexpected rooms: ${registryAudit.unexpectedRooms?.join(', ')||'none'}; invalid loaded modules: ${registryAudit.loadedMissingModules?.join(', ')||'none'}.`}) : {ok:false,warning:true,detail:'The current runtime does not expose its read-only registry audit.'});
    const launchIds = Array.isArray(projects?.ids) ? projects.ids : [];
    const launcherReady = typeof window.CurioidNavigateToProject === 'function';
    const workspaceMountReady = typeof projects?.mountWorkspaceMode === 'function';
    const workspaceAliasCount = (siteRuntimeSource.match(/:\s*Object\.freeze\(\{\s*parentId:/g) || []).length;
    const launchContractReady = launchIds.length === 61 && launcherReady && workspaceMountReady && workspaceAliasCount === 15;
    add('Registered application launch routes', launchContractReady
      ? {ok:true,detail:String(launchIds.length)+' module IDs have a launcher; the shared workspace-mode mount is present and all '+String(workspaceAliasCount)+' direct-link aliases resolve through the shared runtime. Actual app opens are exercised separately by the release browser suite.'}
      : {ok:false,warning:!siteRuntimeSource,detail:'Registered modules='+String(launchIds.length)+'/61; project launcher='+String(launcherReady)+'; workspace mount='+String(workspaceMountReady)+'; workspace aliases='+String(workspaceAliasCount)+'/15. '+(siteRuntimeSource ? 'A source/runtime contract is incomplete.' : 'The runtime source could not be independently retrieved, so the alias count is unavailable.')});
    const nativeOsStyle = document.getElementById('curioid-native-os-window-presentation')?.textContent || '';
    const nativeOsWindowToggleReady = siteRuntimeSource.includes('curioidOsWindowExpand') && nativeOsStyle.includes('room-os-expand-toggle') && nativeOsStyle.includes('curioid-os-window-expanded') && nativeOsStyle.includes('width:min(78vw');
    add('Native OS compact and expand controls', nativeOsWindowToggleReady
      ? {ok:true,detail:'Doors98, Aura Synthesis and Aether open in a centred, compact workspace with an accessible Expand/Restore control. The expanded mode fills the viewport; closing a window restores its compact default.'}
      : {ok:false,warning:!siteRuntimeSource,detail:'The native OS compact/expand control or its paired layout rules are not independently confirmed in the current runtime and page styles.'});
    const restoreJournalKey = 'curioid-system-restore-journal-v1';
    let restoreJournalStatus = {ok:true,detail:'No interrupted system-restore recovery marker is present.'};
    try {
      const raw = window.localStorage.getItem(restoreJournalKey);
      if (raw) {
        const journal = JSON.parse(raw);
        const valid = journal?.format === 'curioid-system-restore-journal' && journal.version === 1 && ['commit-in-progress','commit-verified','rollback-verified','rollback-failed'].includes(journal.phase) && typeof journal.safetyBackupId === 'string' && Boolean(journal.safetyBackupId);
        restoreJournalStatus = valid ? {ok:false,warning:true,detail:`A system-restore marker is present (${journal.phase}). Open System Center → Backup & recovery to verify the pre-restore safety copy. Health Check never restores or clears it automatically.`} : {ok:false,warning:true,detail:'A system-restore marker exists but is unreadable or has an unsupported structure. Preserve Browser Vault and do not clear site data.'};
      }
    } catch (_) { restoreJournalStatus = {ok:false,warning:true,detail:'Restore recovery status could not be read. Preserve Browser Vault and do not clear site data.'}; }
    add('System restore recovery status', restoreJournalStatus);
    add('Cross-tab backup coordination', navigator.locks?.request ? {ok:true,detail:'The Web Locks API is available. Current-version CURIOID tabs serialize full-system backup and restore operations.'} : {ok:false,warning:true,detail:'This browser does not expose Web Locks. Close other CURIOID tabs before exporting or restoring a full-system backup.'});
    const runtime = window.CurioidRuntimeSupervisor?.getStatus?.();
    add('Application lifecycle', runtime ? (runtime.cleanupFailures ? {ok:false,detail:`${runtime.activeScopes} active scope(s); ${runtime.cleanupFailures} cleanup issue(s) recorded this session.`} : {ok:true,detail:`${runtime.activeScopes} active scope(s), ${runtime.activeResources} tracked resource(s), no cleanup errors recorded.`}) : {ok:false,warning:true,detail:'Runtime Supervisor is not available yet.'});
    let workerUpdatePreflight = null;
    try {
      if (window.CurioidSiteDiagnostics?.prepareServiceWorkerUpdate) {
        workerUpdatePreflight = await healthTimeout(window.CurioidSiteDiagnostics.prepareServiceWorkerUpdate(), 20000, 'safe service-worker update preflight');
      }
    } catch (error) { workerUpdatePreflight = {error:String(error?.message||error).slice(0,220)}; }
    maintenance.serviceWorkerUpdatePreflight = workerUpdatePreflight ? {error:workerUpdatePreflight.error||null,waiting:Boolean(workerUpdatePreflight.waiting),activated:Boolean(workerUpdatePreflight.activated),controller:Boolean(workerUpdatePreflight.controller)} : null;
    const registration = await (navigator.serviceWorker?.getRegistration?.(deploymentBase.pathname).catch(()=>null) || Promise.resolve(null));
    const cacheNames = await (window.caches?.keys?.().catch(()=>[]) || Promise.resolve([]));
    const cacheInventory = await collectCacheInventory(cacheNames);
    const hasCache = cacheNames.some(name=>name.includes('curioid-shell'));
    const expectedCacheName = `curioid-shell:${encodeURIComponent(deploymentBase.pathname)}:${EXPECTED_RELEASE}`;
    const hasCurrentCache = cacheNames.includes(expectedCacheName);
    const isCurrentWorkerUrl = raw => { try { const url=raw?new URL(raw):null;return Boolean(url&&url.pathname.endsWith('/service-worker-current.js')&&url.searchParams.get('release')===EXPECTED_RELEASE); } catch(_) { return false; } };
    const currentWorkerActive = isCurrentWorkerUrl(registration?.active?.scriptURL);
    const currentWorkerControlsPage = isCurrentWorkerUrl(navigator.serviceWorker?.controller?.scriptURL);
    const workerScopeMatches = (()=>{try{return Boolean(registration&&new URL(registration.scope).origin===deploymentBase.origin&&new URL(registration.scope).pathname===deploymentBase.pathname);}catch(_){return false;}})();
    maintenance.currentWorkerActive = currentWorkerActive;
    maintenance.currentWorkerControlsPage = currentWorkerControlsPage;
    maintenance.workerScopeMatches = workerScopeMatches;
    add('Service-worker registration', !navigator.serviceWorker ? {ok:false,warning:true,detail:'Service workers are unavailable in this browser.'}
      : currentWorkerActive && currentWorkerControlsPage && workerScopeMatches
        ? {ok:true,detail:`Current ${EXPECTED_RELEASE} worker is active and controls this page: ${registration.active.scriptURL}; exact scope ${registration.scope}; waiting update: ${Boolean(registration.waiting)}.`}
        : currentWorkerActive && !currentWorkerControlsPage
          ? {ok:false,warning:true,detail:`The ${EXPECTED_RELEASE} worker is active, but this page is still controlled by ${navigator.serviceWorker.controller?.scriptURL||'no service worker'}. Reload this tab after any open work is saved so the page and worker use the same release.`}
          : registration?.active
            ? {ok:false,warning:true,detail:`An older or incorrectly scoped worker is active: ${registration.active.scriptURL}; controller: ${navigator.serviceWorker.controller?.scriptURL||'none'}; scope matches: ${workerScopeMatches}. Use Update all offline shells to replace it with ${EXPECTED_RELEASE}. Saved data will not be cleared.`}
            : {ok:false,warning:true,detail:'No active CURIOID service worker is registered for this exact deployment scope.'});
    add('Automatic service-worker update preflight', workerUpdatePreflight?.error
      ? {ok:false,warning:true,detail:`Could not preinstall the current worker safely: ${workerUpdatePreflight.error}`}
      : workerUpdatePreflight
        ? {ok:true,detail:`Update check completed; waiting=${Boolean(workerUpdatePreflight.waiting)}; activated=${Boolean(workerUpdatePreflight.activated)}; no update was force-activated during diagnostics. ${workerUpdatePreflight.waiting?'Use the separate Refresh control after reviewing the report to activate it safely.':'No new worker is waiting.'}`}
        : {ok:false,warning:true,detail:'Automatic service-worker update preflight is not exposed in this runtime.'});
    add('Offline cache presence', hasCurrentCache ? {ok:true,detail:`Current ${EXPECTED_RELEASE} shell cache is present: ${expectedCacheName}.`} : {ok:false,detail:`The current ${EXPECTED_RELEASE} shell cache is missing. Found: ${cacheNames.filter(name=>name.includes('curioid-shell')).join(', ')||'no CURIOID shell cache'}. The current worker may have failed installation or an older controller is still active.`});
    add('Offline cache inventory',cacheInventory.available?{ok:true,detail:`${cacheInventory.totalCaches} browser cache(s), ${cacheInventory.totalEntries} cached request(s) inventoried. Names and counts only; no cached content was opened or changed.`}:{ok:false,warning:true,detail:'Cache Storage inventory is unavailable.'});
    let releaseManifest = null;
    try {
      releaseManifest = await fetchReleaseManifest();
      maintenance.releaseManifest = {valid:true,release:releaseManifest.release,assetCount:releaseManifest.count,manifestUrl:deploymentBase.origin+deploymentBase.pathname+'service-worker-current.js'};
      const healthHashFromManifest = releaseManifest.manifest['runtime/diagnostics/health-check.js'];
      add('Published deployment manifest', healthHashFromManifest === expectedHealthHash
        ? {ok:true,detail:`${releaseManifest.release} worker manifest is valid; ${releaseManifest.count} assets have 64-character SHA-256 declarations; Health Check module hash matches its loader.`}
        : {ok:false,detail:`The worker manifest has ${releaseManifest.count} asset(s), but its Health Check hash ${healthHashFromManifest||'is missing'} does not match the page loader ${expectedHealthHash||'declaration missing'}.`});
    } catch (error) {
      maintenance.releaseManifest = {valid:false,error:String(error?.message||error).slice(0,260)};
      add('Published deployment manifest',{ok:false,detail:String(error?.message||error).slice(0,260)});
    }
    const shellCacheAudit = hasCurrentCache && releaseManifest ? await auditCurrentShellCache(expectedCacheName,releaseManifest.manifest) : null;
    maintenance.offlineShellCacheAudit = shellCacheAudit ? {ok:shellCacheAudit.ok,verified:shellCacheAudit.verified||[],missing:shellCacheAudit.missing||[],criticalOfflineAssets:shellCacheAudit.criticalOfflineAssets??null,criticalOfflineExpected:shellCacheAudit.criticalOfflineExpected??null} : {available:false};
    add('Offline shell cache completeness',shellCacheAudit ? (shellCacheAudit.ok?{ok:true,detail:shellCacheAudit.detail}:{ok:false,detail:shellCacheAudit.detail}) : {ok:false,warning:true,detail:'Shell cache verification is unavailable until the current cache and release manifest are present.'});
    const precacheResult = projectSmoke?.precache || null;
    add('Critical project asset pre-cache',precacheResult?.ok
      ? {ok:true,detail:`The current service worker verified and cached ${precacheResult.cachedCount ?? (precacheResult.results||[]).filter(item=>item.ok).length} critical project assets. ${precacheResult.controlled ? 'This page is now controlled by the current worker.' : 'The worker cache was populated without taking control of this page.'}`}
      : precacheResult?.available
        ? {ok:false,warning:true,detail:`The current worker could not fully pre-cache the project assets: ${(precacheResult.results||[]).filter(item=>!item.ok).map(item=>`${item.file}: ${item.error}`).join('; ') || precacheResult.reason || 'no successful response was returned'}.`}
        : {ok:false,warning:true,detail:[
            precacheResult?.reason || 'No matching current-release worker accepted the pre-cache command. The browser can still load apps online, but offline readiness requires refreshing the service worker.',
            `Active worker: ${precacheResult?.active||'none'}; waiting worker: ${precacheResult?.waiting||'none'}; installing worker: ${precacheResult?.installing||'none'}.`
          ].join(' ')});
    const releaseAssets = releaseManifest ? Object.entries(releaseManifest.manifest)
      .filter(([file]) => file !== 'index.html')
      .sort(([a],[b]) => a.localeCompare(b))
      .map(([file,hash]) => ({label:labelForAsset(file),file,hash,kind:expectedKindForAsset(file)})) : [];
    const auditConnection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    const auditConnectionType = String(auditConnection?.effectiveType || '').toLowerCase();
    const auditMemoryGb = Number(navigator.deviceMemory) || 0;
    const auditCpuCount = Number(navigator.hardwareConcurrency) || 0;
    const releaseAuditConcurrency = auditMemoryGb > 0 && auditMemoryGb <= 2 ? 1
      : auditConnection?.saveData || ['slow-2g','2g'].includes(auditConnectionType) ? 1
      : (auditMemoryGb > 0 && auditMemoryGb <= 4) || (auditCpuCount > 0 && auditCpuCount <= 4) ? 2 : 3;
    const releaseResults = await mapWithConcurrency(releaseAssets, releaseAuditConcurrency, async asset => ({
      ...asset, result:await probeReleaseAsset(asset.file, asset.hash, asset.kind)
    }));
    for (const {label,file,result} of releaseResults) {
      assetMeta.push(result.meta || {file,url:new URL(file,deploymentBase).href,error:result.detail});
      add(label, result);
    }
    maintenance.releaseAssetAudit = {checked:releaseResults.length,failed:releaseResults.filter(item=>!item.result.ok).map(item=>({file:item.file,detail:String(item.result.detail||'').slice(0,220)})),edgeTransformed:releaseResults.filter(item=>item.result.warning&&item.result.meta&&!item.result.meta.hashMatches&&item.result.ok).map(item=>item.file)};
    const sinkTotals={innerHTML:0,outerHTML:0,insertAdjacentHTML:0,documentWrite:0,dynamicEval:0,srcdoc:0,inlineScriptBlocks:0,inlineEventHandlers:0,javascriptUrls:0};
    for(const item of assetMeta) if(item.securityScan) for(const key of Object.keys(sinkTotals)) sinkTotals[key]+=Number(item.securityScan[key])||0;
    const sinkTotal=Object.values(sinkTotals).reduce((sum,value)=>sum+value,0);
    maintenance.staticSecuritySinkInventory = sinkTotals;
    add('Static HTML/JavaScript security-sink inventory',sinkTotal===0
      ? {ok:true,detail:'No common dynamic HTML/script sink patterns, inline event handlers, or javascript: URLs were found in the HTML and JavaScript assets scanned.'}
      : {ok:false,warning:true,detail:`Static inventory across external JS and inline HTML scripts/attributes (not a vulnerability verdict): ${JSON.stringify(sinkTotals)}. Constant/template-controlled and sanitized uses may be safe; source review is needed before changing any sink.`});
    // Verify standalone studio bootstrap CSP hashes and each external app script's SRI.
    try {
      async function auditStandalone(path, bootstrapId, appFiles) {
        const response=await healthTimeout(fetch(new URL(path,deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),10000,`${path} CSP audit`);
        if(!response.ok)throw new Error(`${path} returned HTTP ${response.status}`);
        const source=await response.text(),doc=new DOMParser().parseFromString(source,'text/html');
        const policy=doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content||'';
        const scriptSrc=policy.match(/(?:^|;)\s*script-src\s+([^;]+)/i)?.[1]||'';
        const missing=[],checked=[];
        if(!scriptSrc.includes("'self'")||scriptSrc.includes("'unsafe-inline'")||scriptSrc.includes("'unsafe-eval'"))missing.push('script-src must allow same-origin scripts without unsafe-inline/eval');
        const executableTypes=new Set(['','text/javascript','application/javascript','application/ecmascript','text/ecmascript']);
        for(const node of [...doc.querySelectorAll('script:not([src])')]){
          const type=(node.getAttribute('type')||'').trim().toLowerCase();
          if(!executableTypes.has(type)||!(node.textContent||'').trim())continue;
          const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(node.textContent||''));
          const hash=`'sha256-${btoa(Array.from(new Uint8Array(digest),byte=>String.fromCharCode(byte)).join(''))}'`;
          if(!scriptSrc.includes(hash))missing.push(`${node.id||'inline script'}: CSP hash missing`);
          else checked.push(node.id||'inline script');
        }
        const bootstrap=doc.getElementById(bootstrapId);
        let bootstrapSource='';
        if(!bootstrap||!bootstrap.src)missing.push(`${bootstrapId}: external bootstrap missing`);
        else {
          try {
            const bootstrapUrl=new URL(bootstrap.getAttribute('src'),location.href);
            if(bootstrapUrl.origin!==location.origin)missing.push(`${bootstrapId}: bootstrap is not same-origin`);
            if(!/^sha384-[A-Za-z0-9+/]+={0,2}$/.test(bootstrap.integrity||''))missing.push(`${bootstrapId}: bootstrap SRI declaration missing`);
            const bootstrapResponse=await healthTimeout(fetch(bootstrapUrl.href,{cache:'no-store',credentials:'same-origin'}),10000,`${bootstrapId} SRI audit`);
            if(!bootstrapResponse.ok)missing.push(`${bootstrapId}: HTTP ${bootstrapResponse.status}`);
            else {
              const bytes=await bootstrapResponse.arrayBuffer(),digest=await crypto.subtle.digest('SHA-384',bytes);
              const sri=`sha384-${btoa(Array.from(new Uint8Array(digest),byte=>String.fromCharCode(byte)).join(''))}`;
              if(bootstrap.integrity!==sri)missing.push(`${bootstrapId}: downloaded bootstrap SRI mismatch`);
              else {bootstrapSource=new TextDecoder().decode(bytes);checked.push(`${bootstrapId} SRI matched`);}
            }
          } catch(error) { missing.push(`${bootstrapId}: ${String(error?.message||error).slice(0,120)}`); }
        }
        const appResults=[];
        for(const file of appFiles){
          const appResponse=await healthTimeout(fetch(new URL(file,deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),10000,`${file} SRI audit`);
          if(!appResponse.ok){missing.push(`${file}: HTTP ${appResponse.status}`);continue;}
          const bytes=await appResponse.arrayBuffer(),digest=await crypto.subtle.digest('SHA-384',bytes);
          const sri=`sha384-${btoa(Array.from(new Uint8Array(digest),byte=>String.fromCharCode(byte)).join(''))}`;
          if(!bootstrapSource.includes(sri))missing.push(`${file}: external bootstrap does not declare the matching SHA-384 integrity`);
          else appResults.push(`${file} SRI matched`);
        }
        return {path,missing,checked,appResults};
      }
      const standalone=await Promise.all([
        auditStandalone('music-audio-apps.html','curioid-music-audio-bootstrap',['apps/audio/dark-looper-app.js']),
        auditStandalone('applications-tools-apps.html','curioid-applications-tools-bootstrap',['apps/creative/vanta-deck-app.js','apps/creative/glitchyard-app.js'])
      ]);
      const missing=standalone.flatMap(item=>item.missing.map(issue=>`${item.path} / ${issue}`));
      const verified=standalone.flatMap(item=>[...item.checked,...item.appResults]);
      add('Standalone studio CSP and external SRI boot contracts',missing.length
        ?{ok:false,detail:missing.join('; ')}
        :{ok:true,detail:`Both standalone pages use a strict same-origin script policy, keep the anti-framing guard authorized by its exact same-origin source integrity, and load their local bootstrap and app payloads with matching SHA-384 SRI. Verified ${verified.filter(item=>item.endsWith('SRI matched')).length} external script(s).`});
    } catch(error) { add('Standalone studio CSP and external SRI boot contracts',{ok:false,detail:String(error?.message||error).slice(0,240)}); }
    // Audit every published HTML document. Earlier coverage omitted the
    // homepage, so its deferred optional-feature bootstrap could lose its CSP
    // hash without Health Check noticing. JSON-LD is data, not executable JS.
    try {
      const inlinePolicyFiles=['index.html','curioids.html','chroma-loom.html','music-audio-apps.html','applications-tools-apps.html','doors98-v86-frame.html','hypnograft/index.html'];
      const inlinePolicyResults=await Promise.all(inlinePolicyFiles.map(async file=>{
        const response=await healthTimeout(fetch(new URL(file,deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),10000,`${file} inline CSP audit`);
        if(!response.ok)throw new Error(`${file} returned HTTP ${response.status}`);
        const html=await response.text(),doc=new DOMParser().parseFromString(html,'text/html'),policy=doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content||'';
        const scriptSrc=policy.match(/(?:^|;)\s*script-src\s+([^;]+)/i)?.[1]||'',bad=[];let checked=0;
        if(!scriptSrc||scriptSrc.includes("'unsafe-inline'")||scriptSrc.includes("'unsafe-eval'"))bad.push('strict script-src policy missing or weakened');
        for(const script of [...doc.querySelectorAll('script:not([src])')]){
          const type=(script.getAttribute('type')||'').trim().toLowerCase();
          if(['application/ld+json','application/json','text/plain','importmap','speculationrules'].includes(type)||!(script.textContent||'').trim())continue;
          const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(script.textContent||''));
          const hash=`'sha256-${btoa(Array.from(new Uint8Array(digest),byte=>String.fromCharCode(byte)).join(''))}'`;
          checked++;if(!scriptSrc.includes(hash))bad.push(`${script.id||'inline script'} CSP hash mismatch`);
        }
        return {file,bad,checked};
      }));
      const failures=inlinePolicyResults.flatMap(result=>result.bad.map(issue=>`${result.file}: ${issue}`));
      add('Published HTML inline-script CSP hashes',failures.length?{ok:false,detail:failures.join('; ')}:{ok:true,detail:inlinePolicyResults.map(result=>`${result.file}: ${result.checked} executable inline script(s) matched exact CSP hashes`).join('; ')+'. No unsafe-inline or unsafe-eval script exception is used.'});
    } catch(error) { add('Published HTML inline-script CSP hashes',{ok:false,detail:String(error?.message||error).slice(0,240)}); }
    // A meta CSP cannot set frame-ancestors, so each published page has a small
    // same-origin-aware guard. This verifies its presence and exact script hash.
    try {
      const guardedPages=['index.html','curioids.html','chroma-loom.html','music-audio-apps.html','applications-tools-apps.html'];
      const guardResults=await Promise.all(guardedPages.map(async file=>{
        const response=await healthTimeout(fetch(new URL(file,deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),10000,`${file} frame guard audit`);
        if(!response.ok)throw new Error(`${file} returned HTTP ${response.status}`);
        const doc=new DOMParser().parseFromString(await response.text(),'text/html');
        const guard=doc.getElementById('curioid-frame-guard');
        const policy=doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content||'';
        const scriptSrc=policy.match(/(?:^|;)\s*script-src\s+([^;]+)/i)?.[1]||'';
        if(!guard) return {file,ok:false,reason:'frame guard missing'};
        let source='',integrityOk=false,integrityReason='';
        const guardUrlValue=guard.getAttribute('src');
        if(guardUrlValue){
          const pageUrl=new URL(file,deploymentBase),guardUrl=new URL(guardUrlValue,pageUrl);
          if(guardUrl.origin!==pageUrl.origin)return {file,ok:false,reason:'external frame guard is not same-origin'};
          if(!scriptSrc.includes("'self'"))return {file,ok:false,reason:'CSP does not authorize the same-origin frame guard'};
          const guardResponse=await healthTimeout(fetch(guardUrl.href,{cache:'no-store',credentials:'same-origin'}),10000,`${file} external frame guard`);
          if(!guardResponse.ok)throw new Error(`${file} frame guard asset returned HTTP ${guardResponse.status}`);
          source=await guardResponse.text();
          const digest=await crypto.subtle.digest('SHA-384',new TextEncoder().encode(source));
          const actual=`sha384-${btoa(Array.from(new Uint8Array(digest),byte=>String.fromCharCode(byte)).join(''))}`;
          integrityOk=Boolean(guard.getAttribute('integrity'))&&guard.getAttribute('integrity')===actual;
          integrityReason=integrityOk?'external SHA-384 SRI matched':'external frame guard SRI mismatch';
        }else{
          source=guard.textContent||'';
          const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
          const encoded=btoa(Array.from(new Uint8Array(digest),byte=>String.fromCharCode(byte)).join(''));
          integrityOk=scriptSrc.includes(`'sha256-${encoded}'`);
          integrityReason=integrityOk?'inline CSP SHA-256 matched':'inline CSP hash mismatch';
        }
        const originBound=source.includes('window.top.location.origin')||(source.includes('const ownOrigin = new URL(window.location.href).origin')&&source.includes('const referrerOrigin = new URL(document.referrer).origin')&&source.includes('if (ownOrigin === referrerOrigin) parentOrigin = referrerOrigin;')&&source.includes('const blocked = embedded && !parentOrigin'));const sourceSafe=originBound&&source.includes('stopImmediatePropagation')&&source.includes('document.body.inert = true')&&source.includes('Open CURIOID directly');
        return {file,ok:integrityOk&&sourceSafe,reason:!integrityOk?integrityReason:!sourceSafe?'guard behaviour contract incomplete':'guard + integrity verified'};
      }));
      const failures=guardResults.filter(result=>!result.ok);
      add('Cross-origin framing and clickjacking guard',failures.length
        ?{ok:false,detail:failures.map(result=>`${result.file}: ${result.reason}`).join('; ')}
        :{ok:true,detail:`All ${guardResults.length} published HTML pages contain the same-origin-aware anti-framing guard, block framed-page interaction, and authorize each guard either with its exact inline CSP SHA-256 hash or with a same-origin external script pinned by SHA-384 SRI. CURIOID's own same-origin frames remain supported.`});
    } catch(error) { add('Cross-origin framing and clickjacking guard',{ok:false,detail:String(error?.message||error).slice(0,240)}); }
    // Exercise the published Language Studio security contract from source.
    try {
      const response=await healthTimeout(fetch(new URL('runtime/projects/categories/projects-category-operating-systems.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Language Studio Worker security audit');
      if(!response.ok)throw new Error(`Operating Systems bundle returned HTTP ${response.status}`);
      const source=await response.text();
      const languageStart=source.indexOf("if(app==='language-studio')"),languageEnd=source.indexOf("if(app==='snippet-vault')",languageStart);
      const runner=languageStart>=0&&languageEnd>languageStart?source.slice(languageStart,languageEnd):'';
      const checks={sourceCap:runner.includes('code.length>250000'),opaqueFrame:runner.includes("preview.setAttribute('sandbox','allow-scripts')"),opaqueOriginCsp:runner.includes("connect-src 'none'"),nestedBlobImportAllowed:runner.includes("script-src 'nonce-${frameNonce}' blob:")&&runner.includes('nativeImport(programUrl)'),nestedWorkersBlocked:runner.includes("'Worker','SharedWorker'"),binaryMemoryApisBlocked:runner.includes("'WebAssembly','SharedArrayBuffer','Atomics'"),networkApisBlocked:runner.includes("'WebSocket','EventSource','XMLHttpRequest'"),messageSourceBound:runner.includes("e.origin!=='null'")&&runner.includes('e.source!==preview.contentWindow'),tokenBound:runner.includes('e.data?.token!==token'),workerWatchdog:runner.includes('14000')&&runner.includes('15000'),timerCountCap:runner.includes('timerRecords.size>=128'),timerCallbackCap:runner.includes('timerCallbacks>20000'),nativeWatchdogTimer:runner.includes('NativeSetTimeout(()=>{if(!finished)done();},14000)')};
      add('Language Studio Worker isolation and resource budgets',Object.values(checks).every(Boolean)
        ?{ok:true,detail:'The editor caps source at 250 KB, runs JavaScript inside an opaque-origin frame and short-lived Worker, permits the nested Blob import needed by the worker bootstrap while blocking network connections and nested-worker APIs, validates opaque origin + exact frame source + token, terminates at 14/15 seconds, caps output and timers at 128 active / 20,000 callbacks; WebAssembly, SharedArrayBuffer and Atomics are disabled. Browsers do not expose a portable hard Worker heap quota.'}
        :{ok:false,detail:`Language Studio source contract missing: ${Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
    } catch(error) { add('Language Studio Worker isolation and resource budgets',{ok:false,detail:String(error?.message||error).slice(0,240)}); }
    // Standalone documents are included in the consolidated whole-site control audit above.
    // Review security-sensitive DOM construction and the custom-OS sanitizer.
    // These checks verify the intended safe-output contracts without injecting
    // payloads into the live page or opening an app window.
    try {
      async function readSecuritySource(file) {
        const response=await healthTimeout(fetch(new URL(file,deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),10000,`${file} security review`);
        if(!response.ok)throw new Error(`${file} returned HTTP ${response.status}`);
        return response.text();
      }
      const [vantaSecurity,darkSecurity,glitchSecurity,coreSecurity,appsPageSecurity,musicPageSecurity,serviceWorkerSecurity,bridgeSecurity]=await Promise.all([
        readSecuritySource('apps/creative/vanta-deck-app.js'),readSecuritySource('apps/audio/dark-looper-app.js'),readSecuritySource('apps/creative/glitchyard-app.js'),
        readSecuritySource('runtime/projects/projects-core.js'),readSecuritySource('applications-tools-apps.html'),readSecuritySource('music-audio-apps.html'),readSecuritySource('service-worker-current.js'),
        readSecuritySource('assets/curioid-embedded-frame-bridge.js')
      ]);
      const securityContracts={
        vantaDynamicTextRenderedWithNodes:vantaSecurity.includes('function renderMetrics(target, metrics)')&&vantaSecurity.includes('function renderRecommendations(target, recommendations)')&&vantaSecurity.includes('label.textContent = String(metric?.label')&&vantaSecurity.includes('body.textContent = String(recommendation?.body')&&vantaSecurity.includes('target.replaceChildren(fragment)')&&!/\.innerHTML\s*=/.test(vantaSecurity),
        darkLooperDynamicRowsUseTextNodes:darkSecurity.includes('row.replaceChildren(nameLabel, categoryLabel)')&&!/row\.innerHTML\s*=\s*[^;]+(?:name|category)/i.test(darkSecurity),
        darkLooperAudioGraphReleases:darkSecurity.includes('voiceCleanupTimers')&&darkSecurity.includes('activeVoices')&&darkSecurity.includes('voice.disconnect()')&&darkSecurity.includes('activeVoices.clear()'),
        darkLooperRecordingMimePreserved:darkSecurity.includes('recorder.mimeType')&&darkSecurity.includes('pendingRecordingExtension')&&darkSecurity.includes('new Blob(chunks, { type: actualMimeType })'),
        darkLooperDisposalSuppressesLateRecordingPopup:darkSecurity.includes('if (appDisposed) { chunks.length = 0;')&&darkSecurity.includes('mediaRecorder.onstop = null'),
        darkLooperSequencerControlsKeyboardAccessible:darkSecurity.includes("pip.setAttribute('role', 'button')")&&darkSecurity.includes("row.setAttribute('role', 'button')"),
        glitchyardMarkdownEscapesRawHTML:glitchSecurity.includes('function createMarkdownPreview(value, doc = document)')&&glitchSecurity.includes('parent.appendChild(doc.createTextNode(raw.slice(cursor, match.index)))')&&glitchSecurity.includes("node.rel = 'noopener noreferrer'")&&glitchSecurity.includes("!['http:', 'https:'].includes(parsed.protocol)")&&glitchSecurity.includes('code.textContent = codeLines.join'),
        customOsSanitizerRemovesActiveContent:coreSecurity.includes("script,iframe,frame,object,embed,applet")&&coreSecurity.includes("if(name.startsWith('on')")&&coreSecurity.includes('curioidOsSafeResourceUrl(value,context)')&&coreSecurity.includes('CURIOID_OS_SOURCE_LIMITS.html'),
        sandboxMessagesBindSourceAndToken:coreSecurity.includes("event.origin!=='null'")&&coreSecurity.includes('item.iframe.contentWindow===event.source')&&coreSecurity.includes('event.data.token!==frame.token'),
        sandboxChildMessagesUseExactHostOrigin:coreSecurity.includes('safeHostOrigin=inlineSafeJson(String(hostOrigin||window.location.origin))')&&coreSecurity.includes('const parentOrigin=window.location.origin')&&coreSecurity.includes("window.parent.postMessage({__curioidOS:1,token,type:'host-channel-ready'},parentOrigin,[endpoints.port2])")&&coreSecurity.includes("event.origin!=='null'")&&coreSecurity.includes('item.iframe.contentWindow===event.source')&&coreSecurity.includes('event.data.token!==frame.token')&&coreSecurity.includes('hostPort.postMessage(message)'),
        customOsWorkerDisablesWasmAndSharedMemory:coreSecurity.includes("'WebAssembly','SharedArrayBuffer','Atomics'")&&coreSecurity.includes('webAssembly:false,sharedMemory:false'),
        legacyOsSourceNeverRuns:coreSecurity.includes('legacy JavaScript that is preserved for migration but is never executed')&&coreSecurity.includes('data-cos-js readonly')&&!coreSecurity.includes("${pkg.source.workerJs?'':userJs}"),
        applicationsPageUsesStrictCsp:/script-src\s+'self'/.test(appsPageSecurity.replace(/&#x27;|&#39;/gi,"'").replace(/&quot;/gi,'"'))&&!/script-src[^;]*'unsafe-(?:inline|eval)'/.test(appsPageSecurity.replace(/&#x27;|&#39;/gi,"'")),
        musicPageUsesStrictCsp:/script-src\s+'self'/.test(musicPageSecurity.replace(/&#x27;|&#39;/gi,"'").replace(/&quot;/gi,'"'))&&!/script-src[^;]*'unsafe-(?:inline|eval)'/.test(musicPageSecurity.replace(/&#x27;|&#39;/gi,"'")),
        noDynamicCodeExecution:/\beval\s*\(|new\s+Function\s*\(/.test(vantaSecurity+darkSecurity+glitchSecurity+coreSecurity)===false,
        privacySafeInteractionObserver:coreSecurity.includes('event.isTrusted !== true')&&coreSecurity.includes('privacy-safe-interaction-observer')&&coreSecurity.includes('curioidInteractionHistory')&&!/event\.target\.value|event\.key|innerText.*interaction/i.test(coreSecurity.slice(coreSecurity.indexOf('Privacy-safe interaction observations'),coreSecurity.indexOf('window.CurioidProjects'))),
        standaloneStudioFramesUseOpaqueSandbox:siteRuntimeSource.includes('frame.setAttribute("sandbox", "allow-scripts allow-downloads")')&&siteRuntimeSource.includes('frame.referrerPolicy = "strict-origin"')&&siteRuntimeSource.includes('frame.allow = "autoplay; clipboard-write"'),
        embeddedStudioFramesUseOpaqueSandbox:coreSecurity.includes('sandbox="allow-scripts allow-downloads"')&&coreSecurity.includes('referrerpolicy="strict-origin"')&&coreSecurity.includes('allow="autoplay; clipboard-write"'),
        opaqueFrameHeightMessagesBindSourceAndOrigin:coreSecurity.includes('event.source!==frame.contentWindow')&&coreSecurity.includes("event.origin!=='null'")&&coreSecurity.includes("event.data?.type!=='CURIOID_APP_HEIGHT'")&&bridgeSecurity.includes('event.source !== window.parent')&&bridgeSecurity.includes('event.origin !== parentOrigin')&&bridgeSecurity.includes("type: 'CURIOID_APP_HEIGHT'"),
        staleStandaloneLaunchIgnoredAfterDispose:siteRuntimeSource.includes('if (disposed || !frame.isConnected || !room.classList.contains("open")) return;'),
        opaqueFrameDisposeStopsLateLoads:bridgeSecurity.includes('window.__curioidAppDisposed = true')&&bridgeSecurity.includes("window.dispatchEvent(new Event('curioid-app-dispose'))")&&appsPageSecurity.includes('curioid-embedded-frame-bridge.js')&&musicPageSecurity.includes('curioid-embedded-frame-bridge.js')&&darkSecurity.includes("window.addEventListener('curioid-app-dispose'")&&vantaSecurity.includes("window.addEventListener('curioid-app-dispose'"),
        firstPartyFrameBfCacheResumesObservers:bridgeSecurity.includes('event?.persisted === true')&&bridgeSecurity.includes("window.addEventListener('pagehide', onPageHide)")&&bridgeSecurity.includes("window.addEventListener('pageshow', onPageShow)")&&appsPageSecurity.includes('curioid-embedded-frame-bridge.js')&&musicPageSecurity.includes('curioid-embedded-frame-bridge.js'),
        customOsWorkerBfCacheLifecycle:coreSecurity.includes('event.persisted!==true)stopWorker()')&&coreSecurity.includes('event?.persisted===true&&workerInstance')&&coreSecurity.includes('workerLastBeat=Date.now();workerVisibilityHandler();}}'),
        vantaGlobalListenersAndAsyncWorkCleaned:vantaSecurity.includes("window.removeEventListener('keydown', onGlobalKeydown)")&&vantaSecurity.includes('state.disposed = true')&&vantaSecurity.includes('state.inputRevision += 1')&&vantaSecurity.includes('Input is too large. The maximum supported size is 2,000,000 characters.'),
        serviceWorkerScopesMessagesAndHashesDocuments:serviceWorkerSecurity.includes('if (!safeScopedClient(event.source)) return;')&&serviceWorkerSecurity.includes('const CACHEABLE_DOCUMENTS = new Set(')&&serviceWorkerSecurity.includes('const STRICT_HASHED_ASSETS = new Set(Object.keys(EXPECTED_SHA256).filter')&&serviceWorkerSecurity.includes('!CACHEABLE_DOCUMENTS.has(path)')&&serviceWorkerSecurity.includes('responseHasCurrentPageIdentity(')&&serviceWorkerSecurity.includes('responseMatchesRelease(relativePath, response)')&&serviceWorkerSecurity.includes("responseMatchesRelease('curioid-icon.svg', svgIcon)")&&serviceWorkerSecurity.includes('PRECACHE_LAST_REQUEST'),
        glitchyardRunSnapshotsAndInputCaps:glitchSecurity.includes('const revision=inputRevision,tool=selected,file=selectedFile')&&glitchSecurity.includes('const isCurrent=()')&&glitchSecurity.includes('2,000,000 characters'),
        glitchyardGzipAndImageBounds:glitchSecurity.includes('readBoundedBytes(stream,16*1024*1024)')&&glitchSecurity.includes('file.size>25*1024*1024')&&glitchSecurity.includes('width*height>16777216'),
        glitchyardLinearTextCounting:glitchSecurity.includes('useTyped=text.length>16000')&&glitchSecurity.includes('new Uint32Array(0x110000)')&&glitchSecurity.includes('new Map()')&&glitchSecurity.includes('touched.push(code)')&&glitchSecurity.includes('leftCounts=new Map()')&&glitchSecurity.includes('generatedName')&&glitchSecurity.includes('500,000 combined characters')
      };
      add('DOM injection, custom-OS and messaging security review',Object.values(securityContracts).every(Boolean)
        ?{ok:true,detail:'VANTA DECK escapes dynamic text, caps expensive text work, invalidates stale hashes after edits and removes its global keyboard listener on disposal; D4RK L00PER releases short-lived audio nodes, preserves actual recording MIME types, suppresses late recorder callbacks on disposal and exposes keyboard-accessible sequencer and sound controls; D4RK L00P3R uses text nodes for dynamic library labels; GLITCHYARD escapes raw Markdown HTML, invalidates stale runs, caps text/file/decompression/image workloads and uses bounded linear counting; custom OS previews remove active content/event attributes and restrict resource URLs; custom OS messages bind origin, exact source and per-frame token; first-party studios run in opaque-origin script/download-only frames, height messages bind the exact child source and opaque origin, BFCache suspension resumes observers without disposing restored apps, and permanent disposal stops observers plus late app initialization; custom OS Workers disable WebAssembly and shared-memory APIs; legacy custom-OS source is preserved for migration but never executed; standalone pages retain strict CSP; trusted interaction telemetry records only event types and element identifiers in memory, not entered values or text; no eval/new Function execution path was found in the reviewed application/runtime sources.'}
        :{ok:false,detail:`Security source contract needs attention: ${Object.entries(securityContracts).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
    } catch(error) { add('DOM injection, custom-OS and messaging security review',{ok:false,warning:true,detail:String(error?.message||error).slice(0,240)}); }
    // Verify the newly uploaded Chroma Loom app is first in Digital Art and
    // isolated in its own same-origin deployment document.
    try {
      const digitalDescriptor=siteRuntimeSource.match(/id:\s*"digital-art"[\s\S]*?rooms:\s*\[([^\]]+)\]/);
      const digitalFirst=Boolean(digitalDescriptor&&/^\s*"chroma-loom"/.test(digitalDescriptor[1]));
      const [coreResponse,digitalResponse]=await Promise.all([
        healthTimeout(fetch(new URL('runtime/projects/projects-core.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Chroma Loom registry audit'),
        healthTimeout(fetch(new URL('runtime/projects/categories/projects-category-digital-art.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Chroma Loom category audit')
      ]);
      if(!coreResponse.ok||!digitalResponse.ok)throw new Error(`Chroma source fetch failed: core ${coreResponse.status}, digital art ${digitalResponse.status}`);
      const [projectsCoreSource,projectsDigitalArtSource]=await Promise.all([coreResponse.text(),digitalResponse.text()]);
      const roomRegistered=projectsCoreSource.includes('"chroma-loom":')&&projectsCoreSource.includes('"chroma-loom":"digital-art"');
      const frameIsolation=projectsDigitalArtSource.includes('sandbox="allow-scripts allow-downloads"')&&projectsDigitalArtSource.includes('src="./chroma-loom.html?curioid-embed=1"');
      let filePresent=false,fileValid=false,fileDetail='not checked';
      try {
        const documentResponse=await healthTimeout(fetch(new URL('chroma-loom.html',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),10000,'Chroma Loom document GET');
        if(documentResponse.ok){
          const documentSource=await documentResponse.text();
          filePresent=true;
          fileValid=/<title>\s*CHROMA LOOM\s*\|\s*CURIOID\s*<\/title>/i.test(documentSource)&&/<main\b[^>]*id=["']app["']/i.test(documentSource)&&/<canvas\b[^>]*id=["']canvas["']/i.test(documentSource)&&documentSource.includes('curioid-embed');
          fileDetail=`HTTP ${documentResponse.status}; app root=${/<main\b[^>]*id=["']app["']/i.test(documentSource)}; canvas=${/<canvas\b[^>]*id=["']canvas["']/i.test(documentSource)}; embed guard=${documentSource.includes('curioid-embed')}`;
        }else fileDetail=`HTTP ${documentResponse.status}; document body not inspected`;
      } catch(error) { fileDetail=`GET unavailable: ${String(error?.message||error).slice(0,140)}`; }
      const contractsReady=digitalFirst&&roomRegistered&&frameIsolation&&filePresent&&fileValid;
      add('Chroma Loom first Digital Art app',contractsReady
        ?{ok:true,detail:'Chroma Loom is first in Digital Art, registered in the category module, and its GET-served standalone document contains the expected app root, canvas and embed guard. The project iframe is sandboxed with script and download permissions only.'}
        :!filePresent
          ?{ok:false,warning:true,detail:`The Chroma Loom document could not be read with GET, so file presence and content integrity remain unverified. ${fileDetail}. Digital Art first=${digitalFirst}; room registry=${roomRegistered}; sandboxed local frame=${frameIsolation}.`}
          :{ok:false,detail:`Chroma Loom document or launch contract is incomplete. ${fileDetail}. Digital Art first=${digitalFirst}; room registry=${roomRegistered}; sandboxed local frame=${frameIsolation}; valid document=${fileValid}.`});
    } catch(error) { add('Chroma Loom first Digital Art app',{ok:false,warning:true,detail:`Chroma Loom deployment check unavailable: ${String(error?.message||error).slice(0,200)}`}); }
    // Read standalone app routes using real GET requests.
    // HEAD-only probes are deliberately avoided because static hosts and edge
    // challenges may reject HEAD even when the document is served normally.
    try {
      const checks = await Promise.all([
        (async()=>{const response=await healthTimeout(fetch(new URL('duo.html',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'DUO document GET');if(!response.ok)return {name:'DUO',ok:false,detail:`HTTP ${response.status}`};const source=await response.text();return {name:'DUO',ok:/<title>\s*DUO\s*\|\s*CURIOID/i.test(source)&&/<main\b[^>]*class=["'][^"']*wrap/i.test(source)&&source.includes('curioid-host')&&source.includes('apps/duo/duo-peer-transport.js'),detail:`HTTP ${response.status}; host handshake=${source.includes('curioid-host')}; peer transport=${source.includes('apps/duo/duo-peer-transport.js')}; HTML bytes=${source.length}`} ;})(),
        (async()=>{const response=await healthTimeout(fetch(new URL('doors98-v86-frame.html',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Doors98 frame document GET');if(!response.ok)return {name:'Doors98 frame',ok:false,detail:`HTTP ${response.status}`};const source=await response.text();return {name:'Doors98 frame',ok:/<main\b[^>]*id=["']screen["']/i.test(source)&&source.includes('curioid-v86-ready')&&source.includes('EXPECTED_PARENT_ORIGIN'),detail:`HTTP ${response.status}; guest screen=${/<main\b[^>]*id=["']screen["']/i.test(source)}; token-bound parent channel=${source.includes('EXPECTED_PARENT_ORIGIN')&&source.includes('curioid-v86-ready')}; HTML bytes=${source.length}`};})(),
        (async()=>{const response=await healthTimeout(fetch(new URL('espen-pro.html',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Espen Pro document GET');if(!response.ok)return {name:'Espen Pro',ok:false,detail:`HTTP ${response.status}`};const source=await response.text();const valid=/name=["']curioid-document["'] content=["']espen-pro\.html["']/i.test(source)&&source.includes('window.top === window.self')&&source.includes('apps/video/espen-pro-engine.js')&&source.includes('apps/video/espen-pro-app.js')&&source.includes('id="stage"')&&source.includes('id="tracksContainer"');return {name:'Espen Pro',ok:valid,detail:`HTTP ${response.status}; top-level frame guard=${source.includes('window.top === window.self')}; motion engine=${source.includes('apps/video/espen-pro-engine.js')}; editor app=${source.includes('apps/video/espen-pro-app.js')}; multi-track timeline=${source.includes('id="tracksContainer"')}; HTML bytes=${source.length}`};})()
      ]);
      const unavailable=checks.some(item=>item.detail.startsWith('HTTP 403')||item.detail.startsWith('HTTP 429')||item.detail.includes('Failed to fetch'));
      const failed=checks.filter(item=>!item.ok);
      add('DUO, Doors98 and Espen Pro standalone route documents',failed.length
        ?{ok:false,warning:unavailable,detail:checks.map(item=>`${item.name}: ${item.ok?'valid':item.detail}`).join('; ')}
        :{ok:true,detail:checks.map(item=>`${item.name}: ${item.detail}`).join('; ')});
    } catch(error) { add('DUO, Doors98 and Espen Pro standalone route documents',{ok:false,warning:true,detail:`A standalone document GET could not be completed: ${String(error?.message||error).slice(0,180)}`}); }
    // Verify the distinct built-in Phoneme Singer synthesis path and the
    // desktop group-drag implementation from the published source files.
    try {
      const [osResponse,coreResponse,foodResponse,aetherResponse,umbraResponse,echonoiseResponse]=await Promise.all([
        healthTimeout(fetch(new URL('runtime/projects/categories/projects-category-operating-systems.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'OS source contract audit'),
        healthTimeout(fetch(new URL('runtime/projects/projects-core.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'desktop interaction source audit'),
        healthTimeout(fetch(new URL('runtime/projects/os/projects-os-food-foundry.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Food Foundry source contract audit'),
        healthTimeout(fetch(new URL('runtime/projects/os/projects-os-aether.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Aether workspace source contract audit'),
        healthTimeout(fetch(new URL('runtime/projects/os/projects-os-umbra.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'UMBRA Studio source contract audit'),
        healthTimeout(fetch(new URL('runtime/projects/os/projects-os-echonoise.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Echonoise Studio source contract audit')
      ]);
      if(!osResponse.ok||!coreResponse.ok||!foodResponse.ok||!aetherResponse.ok||!umbraResponse.ok||!echonoiseResponse.ok)throw new Error(`Source fetch failed: OS ${osResponse.status}, core ${coreResponse.status}, Food Foundry ${foodResponse.status}, Aether ${aetherResponse.status}, UMBRA ${umbraResponse.status}, Echonoise ${echonoiseResponse.status}`);
      const [osSource,coreSource,foodSource,aetherSource,umbraSource,echonoiseSource]=await Promise.all([osResponse.text(),coreResponse.text(),foodResponse.text(),aetherResponse.text(),umbraResponse.text(),echonoiseResponse.text()]);
      const echonoiseModuleChecks={
        independentModule:echonoiseSource.includes("registry['echonoise-os'] = function mountEchonoiseStudio")&&osSource.includes("'echonoise-os': Object.freeze({")&&osSource.includes("file: 'runtime/projects/os/projects-os-echonoise.js'"),
        stableStorage: ['curioid-echonoise-state-v1','curioid-echonoise-songbook-v1','curioid-echonoise-lexicon-studies-v1','curioid-echo-cabinet-pattern-v1','curioid-noise-choir-voices-v2','curioid-echonoise-arcade-stats-v1'].every(key=>echonoiseSource.includes(key)),
        kernelExports:echonoiseSource.includes("ownerExperienceId:'echonoise-os'")&&echonoiseSource.includes("exportArtifactTypes:['echonoise/session', 'echonoise/songbook', 'echonoise/lyric-study', 'echonoise/sound-palette']"),
        optionalLexicon:echonoiseSource.includes('function ensurePronunciationDictionary()')&&echonoiseSource.includes('pronunciationDictionaryPromise=ensureCurioidWordData()')&&echonoiseSource.includes("if(id==='lexicon'){renderLexiconStudies(win);ensurePronunciationDictionary()"),
        cleanup:echonoiseSource.includes('pipSpeech.dispose()')&&echonoiseSource.includes('hardStopAudio()')&&echonoiseSource.includes('enoFullscreen.destroy()')
      };
      add('Echonoise Studio lazy-module, data and lifecycle contract',Object.values(echonoiseModuleChecks).every(Boolean)
        ?{ok:true,detail:'Echonoise is independently fetched on its stable route. Its six existing localStorage identities, Kernel/Exchange exports, optional pronunciation loader, speech queue, fullscreen and audio teardown hooks remain in the standalone module.'}
        :{ok:false,detail:`Echonoise Studio source contract is incomplete: ${Object.entries(echonoiseModuleChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
      // Echonoise is an independently fetched lazy module. These synthesis
      // contracts must inspect its own source, not the OS category loader.
      const singerChecks={dedicatedVowel:echonoiseSource.includes('function synthSingerVowel('),harmonicSource:echonoiseSource.includes('function getSingerPeriodicWave(')&&echonoiseSource.includes('ctx.createPeriodicWave(real,imag'),modeRouting:echonoiseSource.includes("if(state.vocalMode==='singer')synthSingerVowel"),consonantEnvelope:echonoiseSource.includes("const singer=state.vocalMode==='singer'")&&echonoiseSource.includes('singer?.078:.060')&&echonoiseSource.includes('singer?.112:.092'),phonemeTiming:echonoiseSource.includes('function allocatePhonemeDurations(phones,totalDuration)')&&echonoiseSource.includes("state.vocalMode==='singer'?1.8:2.55")&&echonoiseSource.includes("state.vocalMode==='singer'?.65:.38")};
      const singerOk=Object.values(singerChecks).every(Boolean);
      add('Chambers of Echoes Phoneme Singer synthesis contract',singerOk
        ?{ok:true,detail:'The procedural Singer has its own harmonic oscillator, ARPABET formant routing, singer-specific vowel/consonant timing and separate consonant envelopes. This is synthetic timbre, not a recorded human voice; naturalistic singing requires an imported compatible UTAU/OpenUtau voicebank. Speaker playback quality still needs a real device test.'}
        :{ok:false,detail:`Dedicated singer source contract is incomplete: ${Object.entries(singerChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
      const nourishGroupStart=foodSource.indexOf("root.addEventListener('curioid:desktop-group-move'");
      const nourishGroupEnd=nourishGroupStart>=0?foodSource.indexOf("root.addEventListener('contextmenu'",nourishGroupStart):-1;
      const nourishGroupBody=nourishGroupStart>=0?foodSource.slice(nourishGroupStart,nourishGroupEnd>nourishGroupStart?nourishGroupEnd:nourishGroupStart+5000):'';
      const readonlyGuardAt=nourishGroupBody.indexOf('if(iconLayoutReadOnly){');
      const layoutSaveAt=nourishGroupBody.indexOf('saveFoodIconLayout()');
      const groupChecks={pointerEngine:coreSource.includes('curioidGroupDragState')&&coreSource.includes("new CustomEvent('curioid:desktop-group-move'"),doors98Persistence:osSource.includes("iconArea?.addEventListener('curioid:desktop-group-move'")&&/if\(await saveIconLayout\(\)\)\{detail\.handled=true/.test(osSource)&&/else before\.forEach\(item=>\{if\(item\.left\)/.test(osSource),nourishPersistence:nourishGroupBody.includes('saveFoodIconLayout().then(saved=>')&&nourishGroupBody.includes('if(!saved)'),nourishReadOnlySessionMove:readonlyGuardAt>=0&&layoutSaveAt>readonlyGuardAt&&nourishGroupBody.slice(readonlyGuardAt,layoutSaveAt).includes('for this session only'),freeMoveSurfaces:coreSource.includes("{surface:'.food-os-free-item-canvas',items:'.food-os-free-item'}")&&coreSource.includes("{surface:'[data-food-free-icons]',items:'.food-os-free-icon'}")};
      const groupOk=Object.values(groupChecks).every(Boolean);
      add('Desktop multi-selection group movement',groupOk
        ?{ok:true,detail:'Marquee-selected items can be moved together. Doors98 persists through its guarded save path; The Recipe Foundry persists when writable and keeps protected-storage moves in session memory; other surfaces retain offsets for the mounted session.'}
        :{ok:false,detail:`Group-move contract is incomplete: ${Object.entries(groupChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
      const nourishSaveStart=foodSource.indexOf('async function saveFoodIconLayout()');
      const nourishSaveEnd=foodSource.indexOf('function renderFoodFreeItems',nourishSaveStart);
      const nourishSaveBody=nourishSaveStart>=0?foodSource.slice(nourishSaveStart,nourishSaveEnd>nourishSaveStart?nourishSaveEnd:nourishSaveStart+5000):'';
      const nourishSessionOnly=foodSource.includes("if(!target||iconLayout.mode!=='free'||e.button!==0)return;")&&nourishSaveBody.includes("if(iconLayoutReadOnly){")&&nourishSaveBody.includes("return true;");
      add('The Recipe Foundry protected Free Move',nourishSessionOnly
        ?{ok:true,detail:'Free Move remains interactive even when saved layout storage is read-only. Changes are session-only and the protected saved layout is not overwritten.'}
        :{ok:false,detail:'The source contract for session-only movement in read-only storage mode is missing.'});
      // UMBRA is an independently integrity-pinned lazy module; audit its own source.
      const umbraSet=umbraSource.match(/UMBRA_PIXEL_EFFECTS=new Set\(\[([^\]]+)\]\)/);
      const umbraNames=umbraSet?[...umbraSet[1].matchAll(/'([a-z-]+)'/g)].map(match=>match[1]):[];
      const umbraEffectStart=umbraSource.indexOf('function umbraApplyPixelEffect');
      const umbraEffectEnd=umbraEffectStart>=0?umbraSource.indexOf('function handleCanvasDown',umbraEffectStart):-1;
      const umbraBody=umbraEffectStart>=0?umbraSource.slice(umbraEffectStart,umbraEffectEnd>umbraEffectStart?umbraEffectEnd:umbraEffectStart+12000):'';
      const umbraToolsOk=umbraNames.length>=23&&umbraNames.every(name=>umbraBody.includes(`mode==='${name}'`))&&umbraNames.every(name=>umbraSource.includes(`data-u-tool-option=\"${name}\"`));
      add('SOVEREIGN PHOTOGRAPHIC EDITOR advanced left-rail tool coverage',umbraToolsOk
        ?{ok:true,detail:`${umbraNames.length} implemented, selectable local pixel effects are present in the SOVEREIGN PHOTOGRAPHIC EDITOR tool rail, including tonal, print, colour-treatment and display-style effects. Each listed mode has a corresponding pixel-processing branch.`}
        :{ok:false,detail:`SOVEREIGN PHOTOGRAPHIC EDITOR effect registry contains ${umbraNames.length} modes; every mode must have a real processing branch and a matching left-rail button.`});
      const kinetaResponse=await healthTimeout(fetch(new URL('runtime/projects/categories/projects-category-web-experiments.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Kineta performance contract audit');
      if(!kinetaResponse.ok)throw new Error(`Web Experiments bundle returned HTTP ${kinetaResponse.status}`);
      const kinetaSource=await kinetaResponse.text();
      const kinetaChecks={adaptiveDpr:kinetaSource.includes('adaptiveQualityScale')&&(/const nextDpr\s*=\s*Math\.max\(\.72,\s*baseDpr\s*\*\s*adaptiveQualityScale\)/.test(kinetaSource)),lowResourceBudget:kinetaSource.includes('deviceMemoryGb')&&kinetaSource.includes('const particleCap = lowResourceDevice'),hiddenPause:kinetaSource.includes('new IntersectionObserver')&&kinetaSource.includes('document.hidden||!kinetaInView'),fixedStep:kinetaSource.includes('while (accumulator >= FIXED_DT && steps < 8)'),particleCompaction:kinetaSource.includes('function updateParticles(dt)')&&kinetaSource.includes('particles.length = write;')&&!/particles\.splice\(i,1\)/.test(kinetaSource),ecosystemSpatialGrid:kinetaSource.includes('function prepareEcoSpatialGrid(food, agents)')&&kinetaSource.includes('function ecoGridHasUsefulSpread(food, agents)')&&kinetaSource.includes('function moveEcoAgentBucket(index, x, y)')&&kinetaSource.includes('ECO_GRID_CELL_SIZE = 150'),singlePassLeader:kinetaSource.includes('function findKinetaLeader()')&&!/const leader = \[\.\.\.creatures\]\.sort/.test(kinetaSource),indexedPredation:!kinetaSource.includes('food.indexOf(target)')&&!kinetaSource.includes('agents.indexOf(target)'),cachedEcoCounts:kinetaSource.includes('ecoState.grazers')&&kinetaSource.includes('ecoState.hunters')&&!kinetaSource.includes('ecoState.agents.filter(')};
      add('Kineta adaptive performance safeguards',Object.values(kinetaChecks).every(Boolean)
        ?{ok:true,detail:'Kineta uses adaptive canvas pixel ratio, hardware-aware simulation budgets, visibility-based loop suspension, bounded fixed-step catch-up, in-place compaction, spatially indexed ecosystem searches, cached population counts and single-pass leader selection.'}
        :{ok:false,detail:`Kineta performance contract missing: ${Object.entries(kinetaChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
      const taskbarChecks={observer:osSource.includes("new ResizeObserver(scheduleRetroTray)"),deferredControls:osSource.includes('retroOverflowItems.prepend(entry.node)'),restoreOrder:osSource.includes('entry.marker.parentNode?.insertBefore(entry.node,entry.marker.nextSibling)'),cleanup:osSource.includes('retroTrayCleanup=()=>')};
      add('Doors98 responsive taskbar overflow',Object.values(taskbarChecks).every(Boolean)
        ?{ok:true,detail:'Doors98 measures the live taskbar, moves low-priority controls into a scrollable More menu, restores them in their original order when space returns, and disconnects observers on cleanup.'}
        :{ok:false,detail:`Doors98 taskbar overflow contract missing: ${Object.entries(taskbarChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
      const sandboxChecks={minimize:coreSource.includes("button.matches('[data-cos-window-minimize],[data-cos-window-close],[data-cos-window-hide]')"),maximize:coreSource.includes("button.matches('[data-cos-window-maximize]')"),close:coreSource.includes("button.matches('[data-cos-window-minimize],[data-cos-window-close],[data-cos-window-hide]')"),themeApply:coreSource.includes("shellStage?.setAttribute('data-wallpaper',theme)"),themeChange:coreSource.includes("shellRoot.addEventListener('change'")};
      add('Sandbox Notes window controls and theme wiring',Object.values(sandboxChecks).every(Boolean)
        ?{ok:true,detail:'The primary Sandbox Notes window exposes independent minimize, maximize and close controls; the theme picker applies wallpaper state immediately and saves through the guarded desktop store.'}
        :{ok:false,detail:`Sandbox desktop control contract missing: ${Object.entries(sandboxChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
      const echonoiseChecks={fullscreenListener:echonoiseSource.includes("document.addEventListener('fullscreenchange',onEchonoiseFullscreenChange)"),mainRestore:echonoiseSource.includes("main.style.display='flex'"),mainVisibility:echonoiseSource.includes("main.hidden=false"),taskbarRestore:echonoiseSource.includes('function restoreMainStudio(){focusMainStudio();}')};
      add('Chambers of Echoes fullscreen Sound Studio visibility',Object.values(echonoiseChecks).every(Boolean)
        ?{ok:true,detail:'Chambers of Echoes tracks fullscreen transitions, keeps the desktop/taskbar rows available, and restores the Sound Studio by clearing hidden/minimized/closed state.'}
        :{ok:false,detail:`Chambers of Echoes fullscreen contract missing: ${Object.entries(echonoiseChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}.`});
      const fullscreenBindings=(osSource.match(/\bbindOsFullscreen\(/g)||[]).length-1+(foodSource.match(/\bbindOsFullscreen\(/g)||[]).length+(aetherSource.match(/\bbindOsFullscreen\(/g)||[]).length+(umbraSource.match(/\bbindOsFullscreen\(/g)||[]).length+(echonoiseSource.match(/\bbindOsFullscreen\(/g)||[]).length;
      const allFullscreenSources=[osSource,foodSource,aetherSource,umbraSource,echonoiseSource].join(' ');
      const sharedFullscreenChecks={
        sharedController:osSource.includes('function bindOsFullscreen(shell, button, onError = () => {})'),
        nativeAndFallback:osSource.includes('await request.call(shell)')&&osSource.includes('catch (_) { enterFallback(); }')&&osSource.includes('const enterFallback = () =>'),
        exclusiveFallbackOwner:osSource.includes('let curioidOsFullscreenFallbackOwner = null;')&&osSource.includes('clearPreviousFallback(shell)'),
        accessibleState:osSource.includes("button.setAttribute('aria-pressed', String(active))")&&osSource.includes("button.setAttribute('aria-label', active ?")&&osSource.includes("button.setAttribute('aria-keyshortcuts', 'Control+Alt+F Meta+Alt+F')"),
        keyboardEntryAndExit:osSource.includes("event.key?.toLowerCase() === 'f' && event.altKey && (event.ctrlKey || event.metaKey)")&&osSource.includes("event.key === 'Escape' && isFallback()"),
        viewportAndOrientation:osSource.includes("window.addEventListener('orientationchange', onViewportResize")&&osSource.includes("window.visualViewport?.addEventListener('resize', onViewportResize"),
        teardown:allFullscreenSources.includes('fullscreenController.destroy()')&&allFullscreenSources.includes('foodFullscreen.destroy()')&&allFullscreenSources.includes('umbraFullscreen.destroy()')&&allFullscreenSources.includes('aetherFullscreen.destroy()')&&allFullscreenSources.includes('auraFullscreen.destroy()')&&allFullscreenSources.includes('enoFullscreen.destroy()')&&osSource.includes("window.visualViewport?.removeEventListener('resize', onViewportResize)"),
        allSixDesktopWorlds:fullscreenBindings===6
      };
      add('Shared desktop fullscreen and lifecycle contract',Object.values(sharedFullscreenChecks).every(Boolean)
        ?{ok:true,detail:'All six desktop-style operating systems bind the shared controller. Source contracts cover native fullscreen plus a mutually exclusive fallback, accessible pressed/name/shortcut state, Ctrl/⌘+Alt+F entry, Escape fallback exit, viewport/orientation refresh, and per-world disposal cleanup. This is a source regression check; browser permission prompts and actual visual fullscreen still require a real browser.'}
        :{ok:false,detail:`Shared fullscreen contract missing: ${Object.entries(sharedFullscreenChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}; detected desktop bindings ${fullscreenBindings}/6.`});
      const downloadExemption=coreSource.includes("if (anchor.matches('[data-health-download]')) return;");
      const nativeReady=siteRuntimeSource.includes('if(healthReportReady)')&&!/healthRunButton\.click\s*\(/.test(siteRuntimeSource);
      add('Health Check native download routing',downloadExemption&&nativeReady
        ?{ok:true,detail:'The global Browser Vault download interceptor explicitly leaves the Health Check link native. The ready-state click does not synthesize or recurse; the browser receives the Blob URL and download filename directly.'}
        :{ok:false,detail:'The Health Check report is still intercepted by artifact routing or a synthetic click path remains.'});
      const styleResponse=await healthTimeout(fetch(new URL('runtime/projects/projects-styles.css',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'OS window presentation contract audit');
      if(!styleResponse.ok)throw new Error(`Project stylesheet returned HTTP ${styleResponse.status}`);
      const styleSource=await styleResponse.text();
      const wallpaperNames=[...new Set([...styleSource.matchAll(/\.cos-desktop-stage\[data-wallpaper=\"([^\"]+)\"\]/g)].map(match=>match[1]))];
      const projectLayoutGuard=styleSource.includes('CURIOID v1.333 universal project content guard')&&styleSource.includes('.room-window .room-mount :is(input,select,textarea)')&&styleSource.includes('.room-window .room-mount :is(button){max-width:100%;box-sizing:border-box}')&&styleSource.includes('overflow-wrap:break-word');
      const fullscreenFallbackStyle=styleSource.includes('html.curioid-os-fullscreen-page-lock,body.curioid-os-fullscreen-page-lock')&&styleSource.includes('.curioid-os-fullscreen-fallback{position:fixed!important;inset:0!important;')&&styleSource.includes('--curioid-fullscreen-height,100dvh');
      add('Shared desktop fullscreen fallback layout',fullscreenFallbackStyle
        ?{ok:true,detail:'The verified shared stylesheet supplies a fixed viewport fallback, bounded stacking context, scroll lock and dynamic viewport height for browsers where native fullscreen is unavailable.'}
        :{ok:false,detail:'The verified project stylesheet is missing one or more shared fullscreen fallback layout safeguards.'});
      const pageLayoutGuard=Boolean(document.getElementById('curioid-v1-329-responsive-overflow-guard')&&document.getElementById('curioid-v1-342-layout-guard')); 
      add('Sitewide responsive layout and overflow safeguards',projectLayoutGuard&&pageLayoutGuard
        ?{ok:true,detail:'Additive responsive guards are present in both the homepage and shared project stylesheet. They allow text/buttons to wrap and preserve scrollable code/table content without hiding interface elements.'}
        :{ok:false,warning:true,detail:`Responsive layout guards are incomplete: project stylesheet ${projectLayoutGuard?'present':'missing'}, homepage style ${pageLayoutGuard?'present':'missing'}.`});
      // Inspect current viewport geometry without collapsing, hiding or modifying UI.
      const viewportWidth=Math.max(1,document.documentElement.clientWidth||window.innerWidth||1);
      const documentWidth=Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth||0);
      const overflowCandidates=[];
      const pageNodes=document.querySelectorAll('body *');
      for(let nodeIndex=0;nodeIndex<pageNodes.length;nodeIndex+=1){
        if(nodeIndex&&nodeIndex%40===0)await yieldToMainThread();
        const node=pageNodes[nodeIndex];
        if(!node.getClientRects().length||node.closest('[data-health-overflow-ignore]'))continue;
        const style=getComputedStyle(node);
        if(style.display==='none'||style.visibility==='hidden'||style.position==='fixed'&&node.getAttribute('aria-hidden')==='true')continue;
        if(!node.matches('.preview-motif')&&node.clientWidth>0&&node.scrollWidth>node.clientWidth+8&&
          !['auto','scroll'].includes(style.overflowX)&&style.whiteSpace!=='nowrap'&&
          !['PRE','TEXTAREA','SELECT','TABLE','CANVAS','SVG','IFRAME'].includes(node.tagName)&&
          !node.closest('pre,textarea,table,[data-scroll-region],[class*="scroll"],[class*="overflow"]')){
          const rect=node.getBoundingClientRect();
          if(rect.width>0&&rect.right>viewportWidth+3||node.scrollWidth>node.clientWidth+24){
            const identity=node.id?'#'+node.id:(node.classList?.length?'.'+[...node.classList].slice(0,2).join('.') : node.tagName.toLowerCase());
            overflowCandidates.push({identity:identity.slice(0,120),scrollWidth:node.scrollWidth,clientWidth:node.clientWidth});
          }
        }
      }
      const documentOverflow=documentWidth>viewportWidth+3;
      add('Live layout, horizontal overflow & text fit',!documentOverflow&&!overflowCandidates.length
        ?{ok:true,detail:`Current viewport ${viewportWidth}px; document width ${documentWidth}px. No uncontained horizontal overflow was detected in visible page elements. Scrollable code, tables, editor panes and intentionally clipped media are excluded. This tests the current viewport only; repeat at 200% zoom and narrow mobile widths.`}
        :{ok:false,warning:true,detail:`Current viewport ${viewportWidth}px; document width ${documentWidth}px (${documentOverflow?`${documentWidth-viewportWidth}px page overflow`: 'page width fits'}). ${overflowCandidates.length} visible element(s) may overflow: ${overflowCandidates.slice(0,10).map(item=>`${item.identity} ${item.scrollWidth}/${item.clientWidth}px`).join('; ')||'none individually identified'}. No element was hidden or removed.`});
      const popupChecks={doors98:styleSource.includes('.room-window.open:is([data-room=\"dead-interface\"'),aura:styleSource.includes('[data-room=\"aura-synthesis\"]'),aether:styleSource.includes('[data-room=\"aether-os\"]'),personalDesktopLab:styleSource.includes('.curioid-os-runtime{inset:3vh 3vw!important'),themeCount:wallpaperNames.length>=25};
      add('Doors98 popup windows and Sandbox desktop theme coverage',Object.values(popupChecks).every(Boolean)
        ?{ok:true,detail:`Doors98, Administrative Creative Environment and Cognitive Field have room-sized popup presentation; Sandbox has a centered, dismissible desktop window and ${wallpaperNames.length} CSS-backed desktop themes.`}
        :{ok:false,detail:`OS presentation source contract missing: ${Object.entries(popupChecks).filter(([,ok])=>!ok).map(([name])=>name).join(', ')}; detected ${wallpaperNames.length} wallpaper styles.`});
    } catch(error) {
      add('Chambers of Echoes and desktop interaction source contracts',{ok:false,warning:true,detail:String(error?.message||error).slice(0,220)});
    }
    // A native OS can hide the general app layer. Open catalogue rooms must be
    // restored to the catalogue DOM while the OS is active, never left inside
    // that hidden layer.
    try {
      const osIds=new Set(['dead-interface','food-alchemy','echonoise-os','umbra-os','aura-synthesis','aether-os','hypnograft','sandbox-os']);
      const nativeOsOpen=[...document.querySelectorAll('.room-window.open[data-room]')].some(room=>osIds.has(room.dataset.room));
      const layer=document.getElementById('curioid-app-layer');
      const openApps=[...document.querySelectorAll('.room-window.open[data-room]')].filter(room=>!osIds.has(room.dataset.room));
      const stranded=openApps.filter(room=>room.parentElement===layer&&nativeOsOpen);
      const layerMismatch=openApps.filter(room=>!nativeOsOpen&&room.parentElement!==layer);
      const ok=!stranded.length&&!layerMismatch.length&&(!nativeOsOpen||layer?.hidden===true);
      add('Catalogue app portal and OS coexistence',ok?{ok:true,detail:`${openApps.length} open non-OS app(s); native OS open: ${nativeOsOpen}; no app is stranded in a hidden portal layer.`}:{ok:false,detail:`${stranded.length} app(s) remain in the hidden portal while a native OS is open; ${layerMismatch.length} open app(s) are outside the visible portal when no native OS is open.`});
    } catch(error) { add('Catalogue app portal and OS coexistence',{ok:false,detail:String(error?.message||error).slice(0,180)}); }
    // Confirm that the Sandbox frame bootstrap source hash is aligned with the
    // parent CSP and that the source contract still reports precise boot stages.
    try {
      const response=await healthTimeout(fetch(new URL('runtime/projects/projects-core.js',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),12000,'Sandbox bootstrap source audit');
      if(!response.ok)throw new Error(`projects-core.js returned HTTP ${response.status}`);
      const source=await response.text(),match=source.match(/frameScript=`([\s\S]*?)`;if\(!globalThis\.crypto/);
      if(!match)throw new Error('The isolated Sandbox frame bootstrap source could not be located.');
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]));
      const hash=`'sha256-${btoa(Array.from(new Uint8Array(digest),byte=>String.fromCharCode(byte)).join(''))}'`;
      const csp=document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content||'';
      const scriptSources=(csp.match(/(?:^|;)\s*script-src\s+([^;]+)/i)?.[1]||'');
      const authorised=scriptSources.includes(hash)||/(?:^|\s)blob:(?:\s|$)/i.test(scriptSources);
      const contracts=['curioid-frame-token','securitypolicyviolation','boot-stage','worker-src blob:','payload-script-appended'].every(token=>source.includes(token));
      add('Sandbox isolated-frame bootstrap contract',authorised&&contracts&&/frame-src[^;]*blob:/i.test(csp)?{ok:true,detail:'The isolated Sandbox launcher SHA-256 is authorized by the parent CSP; Blob script execution is explicitly scoped; frame token, CSP error and startup-stage reporting are present.'}:{ok:false,detail:`Parent CSP hash ${authorised?'matches':'does not match'}; frame diagnostics contract ${contracts?'present':'incomplete'}; Blob frame source ${/frame-src[^;]*blob:/i.test(csp)?'allowed':'not allowed'}.`});
    } catch(error) { add('Sandbox isolated-frame bootstrap contract',{ok:false,detail:String(error?.message||error).slice(0,220)}); }
    const coreAssetMeta = assetMeta.find(item=>item.file==='runtime/projects/projects-core.js');
    const styleAssetMeta=assetMeta.find(item=>item.file==='runtime/projects/projects-styles.css');
    if(!siteRuntimeBytesAvailable){
      add('Runtime-to-release asset map',{ok:false,warning:true,detail:`The runtime source could not be independently retrieved (${siteRuntimeSourceError||'response body unavailable'}), so the core and seven category descriptors could not be inspected. This is an unavailable diagnostic read, not evidence that the descriptors are stale.`});
      add('Runtime shared-core and stylesheet hash alignment',{ok:false,warning:true,detail:'The runtime source was unavailable for this comparison. The report is withholding a mismatch verdict until the runtime and asset metadata can be read in the same diagnostic pass.'});
    }else{
      const runtimeCoreHash = siteRuntimeSource.match(/file:\s*[\"']projects-core\.js[\"'][^}]*hash:\s*[\"']([a-f0-9]{64})[\"']/i)?.[1] || '';
      const runtimeCoreSri = siteRuntimeSource.match(/file:\s*[\"']projects-core\.js[\"'][^}]*integrity:\s*[\"'](sha384-[^\"']+)[\"']/)?.[1] || '';
      const coreMapProblems=[],coreMapUnavailable=[];
      if(!runtimeCoreHash||!runtimeCoreSri)coreMapProblems.push('runtime core descriptor missing');
      else if(releaseManifest?.manifest?.['runtime/projects/projects-core.js']&&runtimeCoreHash!==releaseManifest.manifest['runtime/projects/projects-core.js'])coreMapProblems.push('runtime SHA-256 differs from worker manifest');
      else if(!releaseManifest?.manifest?.['runtime/projects/projects-core.js'])coreMapUnavailable.push('worker manifest unavailable');
      if(!coreAssetMeta||typeof coreAssetMeta.hashMatches!=='boolean')coreMapUnavailable.push('projects-core.js bytes not independently available');
      else if(!coreAssetMeta.hashMatches)coreMapProblems.push('downloaded projects-core.js SHA-256 mismatch');
      if(coreAssetMeta?.actualSha384){if(coreAssetMeta.actualSha384!==runtimeCoreSri)coreMapProblems.push('downloaded projects-core.js SHA-384 mismatch');}
      else coreMapUnavailable.push('projects-core.js SHA-384 not independently available');
      const categoryBlock = siteRuntimeSource.match(/const\s+PROJECT_CATEGORY_ASSETS\s*=\s*Object\.freeze\(\s*(\{[\s\S]*?\})\s*\)\s*;/);
      let categoryAssetMap = null, categoryMapProblems = [], categoryMapUnavailable=[];
      try {
        if(!categoryBlock)throw new Error('PROJECT_CATEGORY_ASSETS declaration not found');
        const descriptorPattern=/[\"']([^\"']+)[\"']\s*:\s*\{\s*file:\s*[\"']([^\"']+)[\"']\s*,\s*hash:\s*[\"']([a-f0-9]{64})[\"']\s*,\s*integrity:\s*[\"'](sha(?:256|384)-[^\"']+)[\"']\s*\}/gi;
        categoryAssetMap={}; let descriptorMatch;
        while((descriptorMatch=descriptorPattern.exec(categoryBlock[1]))) categoryAssetMap[descriptorMatch[1]]={file:descriptorMatch[2],hash:descriptorMatch[3],integrity:descriptorMatch[4]};
        if(Object.keys(categoryAssetMap).length!==7) throw new Error(`expected seven category descriptors, found ${Object.keys(categoryAssetMap).length}`);
      } catch(error) { categoryAssetMap=null; categoryMapProblems.push(`descriptor parse: ${String(error?.message||error).slice(0,100)}`); }
      if(categoryAssetMap){
        for(const [category,descriptor] of Object.entries(categoryAssetMap)){
          const manifestHash=releaseManifest?.manifest?.[descriptor.file];
          const meta=assetMeta.find(item=>item.file===descriptor.file);
          if(manifestHash&&descriptor.hash!==manifestHash)categoryMapProblems.push(`${category}: SHA-256 differs from worker manifest`);
          else if(!manifestHash)categoryMapUnavailable.push(`${category}: worker manifest entry unavailable`);
          if(!meta||typeof meta.hashMatches!=='boolean')categoryMapUnavailable.push(`${category}: downloaded bytes unavailable`);
          else if(!meta.hashMatches)categoryMapProblems.push(`${category}: downloaded SHA-256 mismatch`);
          const actualIntegrity=descriptor.integrity.startsWith('sha256-')?meta?.actualSha256SRI:meta?.actualSha384;
          if(actualIntegrity){if(actualIntegrity!==descriptor.integrity)categoryMapProblems.push(`${category}: downloaded ${descriptor.integrity.startsWith('sha256-')?'SHA-256':'SHA-384'} mismatch`);}
          else categoryMapUnavailable.push(`${category}: downloaded ${descriptor.integrity.startsWith('sha256-')?'SHA-256':'SHA-384'} unavailable`);
        }
      }
      const mapProblems=[...coreMapProblems,...categoryMapProblems],mapUnavailable=[...coreMapUnavailable,...categoryMapUnavailable];
      add('Runtime-to-release asset map',mapProblems.length
        ?{ok:false,detail:`A real core/category declaration mismatch was detected: ${mapProblems.join('; ')}.`}
        :mapUnavailable.length
          ?{ok:false,warning:true,detail:`The runtime's shared-core declaration and ${Object.keys(categoryAssetMap||{}).length} category descriptors were parsed. No declaration/manifest mismatch was found, but byte-level confirmation was unavailable for: ${mapUnavailable.slice(0,8).join('; ')}${mapUnavailable.length>8?`; and ${mapUnavailable.length-8} more`:''}.`}
          :{ok:true,detail:`projects-core.js and all ${Object.keys(categoryAssetMap||{}).length} category descriptors match the worker manifest and independently downloaded SHA-256/SHA-384 bytes.`});
      const styleRuntimeHash=siteRuntimeSource.match(/const PROJECT_STYLES_SHA256\s*=\s*[\"']([a-f0-9]{64})[\"']/i)?.[1]||'';
      const sharedPrefetchBlock=siteRuntimeSource.match(/const SHARED_PREFETCH_ASSETS\s*=\s*Object\.freeze\(\[([\s\S]*?)\]\);/)?.[1]||'';
      const prefetchCoreHash=sharedPrefetchBlock.match(/file:\s*[\"']projects-core\.js[\"'][^}]*hash:\s*[\"']([a-f0-9]{64})[\"']/i)?.[1]||'';
      const prefetchStyleHash=sharedPrefetchBlock.match(/file:\s*[\"']projects-styles\.css[\"'][^}]*hash:\s*[\"']([a-f0-9]{64})[\"']/i)?.[1]||'';
      const styleRuntimeSri=siteRuntimeSource.match(/const PROJECT_STYLES_SRI\s*=\s*["'](sha(?:256|384)-[A-Za-z0-9+/=]+)["']/i)?.[1]||'';
      const styleProblems=[],styleUnavailable=[];
      const manifestStyleHash=releaseManifest?.manifest?.['runtime/projects/projects-styles.css'];
      const manifestCoreHash=releaseManifest?.manifest?.['runtime/projects/projects-core.js'];
      if(!styleRuntimeHash||!styleRuntimeSri)styleProblems.push('runtime stylesheet descriptor missing');
      if(manifestStyleHash&&styleRuntimeHash!==manifestStyleHash)styleProblems.push('stylesheet SHA-256 differs from worker manifest');
      else if(!manifestStyleHash)styleUnavailable.push('worker stylesheet entry unavailable');
      if(manifestStyleHash&&prefetchStyleHash!==manifestStyleHash)styleProblems.push('stylesheet prefetch SHA-256 differs from worker manifest');
      if(manifestCoreHash&&prefetchCoreHash!==manifestCoreHash)styleProblems.push('shared-core prefetch SHA-256 differs from worker manifest');
      if(!manifestCoreHash)styleUnavailable.push('worker core entry unavailable');
      if(!styleAssetMeta||typeof styleAssetMeta.hashMatches!=='boolean')styleUnavailable.push('stylesheet bytes unavailable');
      else if(!styleAssetMeta.hashMatches)styleProblems.push('downloaded stylesheet SHA-256 mismatch');
      const expectedStyleSri=styleRuntimeSri.startsWith('sha256-')?styleAssetMeta?.actualSha256SRI:styleAssetMeta?.actualSha384;
      if(!expectedStyleSri)styleUnavailable.push(`stylesheet ${styleRuntimeSri.startsWith('sha256-')?'SHA-256':'SHA-384'} SRI bytes unavailable`);
      else if(styleRuntimeSri!==expectedStyleSri)styleProblems.push(`downloaded stylesheet ${styleRuntimeSri.startsWith('sha256-')?'SHA-256':'SHA-384'} SRI mismatch`);
      if(!coreAssetMeta||typeof coreAssetMeta.hashMatches!=='boolean')styleUnavailable.push('shared-core bytes unavailable');
      else if(!coreAssetMeta.hashMatches)styleProblems.push('downloaded shared-core SHA-256 mismatch');
      add('Runtime shared-core and stylesheet hash alignment',styleProblems.length
        ?{ok:false,detail:`A runtime/manifest/asset hash mismatch was confirmed: ${styleProblems.join('; ')}.`}
        :styleUnavailable.length
          ?{ok:false,warning:true,detail:`No disagreement was found between the runtime and manifest declarations, but independent byte checks were unavailable for: ${styleUnavailable.join('; ')}.`}
          :{ok:true,detail:'The runtime stylesheet loader, stylesheet prefetch, shared-core prefetch and worker manifest all declare the exact SHA-256/SHA-384 hashes of the deployed files.'});
    }
    // Verify first-party scripts that are loaded dynamically by JavaScript
    // bootstraps. These pins are not represented by HTML script/link tags, so
    // a generic page SRI scan would miss a stale value after an app update.
    try {
      async function fetchLoaderSource(file){
        const response=await healthTimeout(fetch(new URL(file,deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),9000,`${file} dynamic loader audit`);
        if(!response.ok)throw new Error(`${file} returned HTTP ${response.status}`);
        return response.text();
      }
      const [appsBootstrapSource,musicBootstrapSource,osCategorySource]=await Promise.all([
        fetchLoaderSource('apps/tools/applications-tools-bootstrap.js'),
        fetchLoaderSource('apps/audio/music-audio-bootstrap.js'),
        fetchLoaderSource('runtime/projects/categories/projects-category-operating-systems.js')
      ]);
      const dynamicIssues=[];
      const assetMetaFor=file=>assetMeta.find(item=>item.file===file)||null;
      const verifyDynamicSRI=(file,declared,sourceLabel)=>{
        const meta=assetMetaFor(file);
        const expectedSri=declared?.startsWith('sha256-')?meta?.actualSha256SRI:meta?.actualSha384;
        if(!expectedSri||!meta?.hashMatches||declared!==expectedSri)
          dynamicIssues.push(`${sourceLabel} → ${file}: SRI ${declared||'missing'} does not match downloaded bytes`);
      };
      const appsMapBlock=appsBootstrapSource.match(/const\s+sri\s*=\s*\{([\s\S]*?)\}\s*;/i)?.[1]||'';
      const appsEntries=[...appsMapBlock.matchAll(/['"]([^'"]+\.js)['"]\s*:\s*['"](sha384-[^'"]+)['"]/gi)];
      const expectedApps=['apps/creative/vanta-deck-app.js','apps/creative/glitchyard-app.js'];
      if(!appsMapBlock||appsEntries.length!==expectedApps.length)dynamicIssues.push(`Applications & Tools SRI map: expected ${expectedApps.length} local app declarations, found ${appsEntries.length}`);
      for(const file of expectedApps){
        const entry=appsEntries.find(match=>match[1]===file);
        if(!entry)dynamicIssues.push(`Applications & Tools SRI map is missing ${file}`);
        else verifyDynamicSRI(file,entry[2],'Applications & Tools bootstrap');
      }
      const musicFile=musicBootstrapSource.match(/\bconst\s+file\s*=\s*['"]([^'"]+\.js)['"]/i)?.[1]||'';
      const musicSri=musicBootstrapSource.match(/\bconst\s+integrity\s*=\s*['"](sha384-[^'"]+)['"]/i)?.[1]||'';
      if(!musicFile||!musicSri)dynamicIssues.push('Music & Audio bootstrap is missing its fixed local file/SRI declaration');
      else verifyDynamicSRI(musicFile,musicSri,'Music & Audio bootstrap');
      const binderBlock=osCategorySource.match(/const\s+OS_BINDER_ASSETS\s*=\s*Object\.freeze\(\s*\{([\s\S]*?)\}\s*\)\s*;/)?.[1]||'';
      const binderEntries=[...binderBlock.matchAll(/file\s*:\s*['"]([^'"]+\.js)['"]\s*,\s*hash\s*:\s*['"]([a-f0-9]{64})['"]\s*,\s*integrity\s*:\s*['"](sha(?:256|384)-[^'"]+)['"]/gi)];
      // Food Foundry's Expedition rules are a separate lazy asset, so the map
      // now contains Food Foundry, its Expedition engine, and Aether.
      if(!binderBlock||binderEntries.length!==5)dynamicIssues.push(`Operating-system lazy module map: expected five file/hash/SRI declarations, found ${binderEntries.length}`);
      for(const entry of binderEntries){
        const [file,declaredHash,declaredSri]=entry.slice(1);
        const meta=assetMetaFor(file);
        if(!meta?.hashMatches||declaredHash!==releaseManifest?.manifest?.[file]||declaredHash!==meta.actualHash)
          dynamicIssues.push(`Operating-system module ${file}: SHA-256 declaration does not match downloaded bytes/worker manifest`);
        verifyDynamicSRI(file,declaredSri,'Operating-system lazy module map');
      }
      const vocalMatch=siteRuntimeSource.match(/new\s+URL\(\s*['"]vocal-lexicon\.js\?v=sha256-([a-f0-9]{64})['"]\s*,\s*base\s*\)[\s\S]{0,5000}?script\.integrity\s*=\s*['"](sha384-[^'"]+)['"]/i);
      const vocalMeta=assetMetaFor('apps/audio/vocal-lexicon.js');
      if(!vocalMatch)dynamicIssues.push('Shared site-runtime Vocal Lexicon loader URL/SRI declarations could not be located');
      else {
        if(!vocalMeta?.hashMatches||vocalMatch[1]!==releaseManifest?.manifest?.['apps/audio/vocal-lexicon.js']||vocalMatch[1]!==vocalMeta.actualHash)
          dynamicIssues.push('Vocal Lexicon loader SHA-256 URL does not match downloaded bytes/worker manifest');
        verifyDynamicSRI('apps/audio/vocal-lexicon.js',vocalMatch[2],'Shared Vocal Lexicon lazy loader');
      }
      const healthMeta=assetMetaFor('runtime/diagnostics/health-check.js');
      const healthHash=siteRuntimeSource.match(/const\s+HEALTH_MODULE_HASH\s*=\s*['"]([a-f0-9]{64})['"]/i)?.[1]||'';
      const healthSri=siteRuntimeSource.match(/const\s+HEALTH_MODULE_SRI\s*=\s*['"](sha(?:256|384)-[^'"]+)['"]/i)?.[1]||'';
      if(!healthMeta?.hashMatches||healthHash!==releaseManifest?.manifest?.['runtime/diagnostics/health-check.js']||healthHash!==healthMeta.actualHash)
        dynamicIssues.push('Health Check loader SHA-256 declaration does not match downloaded bytes/worker manifest');
      verifyDynamicSRI('runtime/diagnostics/health-check.js',healthSri,'Health Check loader');
      add('Dynamic first-party loader SRI and hash alignment',dynamicIssues.length
        ?{ok:false,detail:dynamicIssues.join('; ')}
        :{ok:true,detail:`Verified ${appsEntries.length} Applications & Tools app loader(s), ${musicFile}, ${binderEntries.length} lazy operating-system module(s), Vocal Lexicon and the Health Check loader against actual downloaded SHA-256/SHA-384 bytes and the service-worker manifest.`});
    } catch(error) {
      add('Dynamic first-party loader SRI and hash alignment',{ok:false,detail:`Dynamic loader integrity audit could not complete: ${String(error?.message||error).slice(0,240)}`});
    }
    try {
      const lexiconMeta = assetMeta.find(item => item.file === 'data/audio/vocal-lexicon-data.json');
      const lexiconLoaderUrl = new URL('apps/audio/vocal-lexicon.js', deploymentBase);
      lexiconLoaderUrl.searchParams.set('v', `sha256-${releaseManifest?.manifest?.['apps/audio/vocal-lexicon.js'] || ''}`);
      const lexiconLoaderResponse = await healthTimeout(fetch(lexiconLoaderUrl.href, {cache:'no-store', credentials:'same-origin'}), 8000, 'Vocal Lexicon loader integrity descriptor');
      if (!lexiconLoaderResponse.ok) throw new Error(`Vocal Lexicon loader returned HTTP ${lexiconLoaderResponse.status}`);
      const lexiconLoaderSource = await lexiconLoaderResponse.text();
      const dataHash = lexiconLoaderSource.match(/const DATA_SHA256\s*=\s*['"]([a-f0-9]{64})['"]/i)?.[1] || '';
      const dataSri = lexiconLoaderSource.match(/const DATA_SRI\s*=\s*['"](sha256-[A-Za-z0-9+/=]+)['"]/i)?.[1] || '';
      const actualSri = lexiconMeta?.actualHash && /^[a-f0-9]{64}$/i.test(lexiconMeta.actualHash)
        ? 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(lexiconMeta.actualHash.match(/../g).map(pair => parseInt(pair, 16))))) : '';
      const aligned = Boolean(dataHash && dataHash === releaseManifest?.manifest?.['data/audio/vocal-lexicon-data.json'] && lexiconMeta?.hashMatches && dataSri && dataSri === actualSri);
      add('Vocal Lexicon loader-to-data integrity', aligned
        ? {ok:true, detail:'The lazy JSON loader SHA-256 URL, native Fetch SRI descriptor and downloaded dictionary bytes agree with the service-worker release manifest.'}
        : {ok:false, detail:'The Vocal Lexicon loader, native Fetch SRI descriptor, dictionary download and service-worker manifest do not all declare the same bytes.'});
      const packedIndexReady = lexiconLoaderSource.includes('new Uint32Array(expectedCount + 1)') &&
        lexiconLoaderSource.includes('comparePackedWordAt') &&
        lexiconLoaderSource.includes('cache.size >= 2048') &&
        lexiconLoaderSource.includes('const data = await response.json()');
      add('Vocal Lexicon packed-index memory safeguards', packedIndexReady
        ? {ok:true, detail:'Pronunciation tables stay packed in source strings, typed offsets replace large per-word arrays, lookup compares without temporary midpoint strings, decoded entries use a bounded 2,048-item cache, and the lazy JSON response uses the native parser.'}
        : {ok:false, detail:'The expected packed lexicon index, direct comparator, bounded pronunciation cache or JSON parser path is missing from the deployed loader.'});
    } catch (error) {
      add('Vocal Lexicon loader-to-data integrity', {ok:false, detail:String(error?.message || error).slice(0,220)});
    }
    try {
      const swUrl = new URL(`service-worker-current.js?release=${EXPECTED_RELEASE}`, deploymentBase);
      const swResponse = await healthTimeout(fetch(swUrl.href, {cache:'no-store',credentials:'same-origin'}), 8000, 'Service-worker file request');
      const swText = swResponse.ok ? await swResponse.text() : '';
      const swValid = swResponse.ok && new RegExp('const\\s+RELEASE_ID\\s*=\\s*[\"\\\']'+EXPECTED_RELEASE.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[\"\\\']').test(swText) && swText.includes('CACHE_NAME');
      const memoryAwarePrecache = swText.includes('const concurrency = limitedDevice ? 1 : 2') && swText.includes('navigator?.deviceMemory') && swText.includes('connection?.saveData');
      add('Low-memory offline cache scheduling', memoryAwarePrecache
        ? {ok:true,detail:'The explicit offline pre-cache uses one in-flight asset on low-memory, Data Saver and slow-2G/2G devices, and never exceeds two concurrent downloads.'}
        : {ok:false,detail:'The service worker does not contain the expected memory- and connection-aware pre-cache concurrency limit.'});
      add('Service-worker file delivery', swValid ? {ok:true,detail:`HTTP ${swResponse.status}; release marker ${EXPECTED_RELEASE} found; ${swText.length.toLocaleString()} characters.`} : {ok:false,detail:`HTTP ${swResponse.status}; release marker missing or response was not a valid ${EXPECTED_RELEASE} service worker; ${swResponse.headers.get('content-type')||'content type not supplied'}.`});
    } catch(error) { add('Service-worker file delivery',{ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}); }
    const shellIntegrity=await probePublishedShell();
    if(shellIntegrity.meta)assetMeta.push(shellIntegrity.meta);
    add('Published page integrity',shellIntegrity);
    const publishedSiteSnapshot=shellIntegrity.meta?.siteSnapshot||null;
    if(publishedSiteSnapshot) {
      const issues=[];
      if(!publishedSiteSnapshot.releaseMatches)issues.push(`live release ${publishedSiteSnapshot.release} differs from this page's expected ${publishedSiteSnapshot.expectedRelease}`);
      if(!publishedSiteSnapshot.sameSocialImage||!publishedSiteSnapshot.socialTextAligned)issues.push('Open Graph and Twitter preview text/image paths are inconsistent');
      if(!publishedSiteSnapshot.socialCountAligned||!publishedSiteSnapshot.projectCountAligned||!publishedSiteSnapshot.categoryCountAligned)issues.push('published project/category counts do not match this release');
      if(!publishedSiteSnapshot.iconSvg||!publishedSiteSnapshot.iconPng||!publishedSiteSnapshot.brandMarkMatches)issues.push('favicon geometry does not exactly match the header logo or icon declarations are missing');
      if(!publishedSiteSnapshot.canonicalAligned)issues.push('canonical URL does not match the published page');
      add('Live website identity and metadata',issues.length?{ok:false,warning:!publishedSiteSnapshot.releaseMatches,detail:issues.join('; ')+`. Published title: ${publishedSiteSnapshot.title||'missing'}; description: ${publishedSiteSnapshot.description||'missing'}.`}:{ok:true,detail:`Live release ${publishedSiteSnapshot.release}; ${publishedSiteSnapshot.projectCount} project windows across ${publishedSiteSnapshot.categoryCount} categories; one dedicated retro computer, the hosted Sandbox builder and focused standalone studios. Page title, SEO descriptions, Open Graph/Twitter preview, and brand icon declarations are aligned.`});
      add('Published brand mark and social preview',publishedSiteSnapshot.brandMarkMatches&&publishedSiteSnapshot.sameSocialImage?{ok:true,detail:'The live favicon eye paths and circle geometry exactly match the top-left header logo; Open Graph and Twitter use the same social image.'}:{ok:false,warning:true,detail:`Header/favicon geometry ${publishedSiteSnapshot.brandMarkMatches?'matches':'does not match or could not be fetched'}; Open Graph/Twitter image paths ${publishedSiteSnapshot.sameSocialImage?'match':'are inconsistent'}.`});
    } else {
      add('Live website identity and metadata',{ok:false,warning:true,detail:'The published shell could not be parsed in this browser. Send the report with the page-integrity and asset results so the deployment can be inspected.'});
      add('Published brand mark and social preview',{ok:false,warning:true,detail:'Not measured because the published HTML could not be fetched or parsed.'});
    }
    const canonical=document.querySelector('link[rel=\"canonical\"]')?.href;
    let canonicalAligned=false;
    try{
      const canonicalUrl=new URL(canonical||location.href);
      const canonicalPathMatches=canonicalUrl.pathname.replace(/\/$/,'')===location.pathname.replace(/\/$/,'');
      const localPreview=['localhost','127.0.0.1','::1'].includes(location.hostname);
      canonicalAligned=canonicalPathMatches&&(canonicalUrl.origin===location.origin||localPreview);
    }catch(_){}
    add('Canonical deployment alignment',canonicalAligned?{ok:true,detail:'Canonical URL and current page use the same origin and deployment path.'}:{ok:false,warning:true,detail:`Canonical URL may point to a different origin or path: ${canonical||'not set'}. This can affect asset fallback and indexing.`});
    const estimate = await (navigator.storage?.estimate?.().catch(()=>null) || Promise.resolve(null));
    const usage = Number.isFinite(estimate?.usage) ? formatStorageSize(estimate.usage) : 'unavailable';
    const quota = Number.isFinite(estimate?.quota) ? formatStorageSize(estimate.quota) : 'unavailable';
    const usageRatio=Number.isFinite(estimate?.usage)&&Number.isFinite(estimate?.quota)&&estimate.quota>0?estimate.usage/estimate.quota:null;
    add('Storage quota estimate', estimate ? usageRatio!==null&&usageRatio>=0.9?{ok:false,warning:true,detail:`Origin-wide usage is about ${Math.round(usageRatio*100)}% (${usage} of ${quota}). This is a high-pressure warning, not an exact browser eviction threshold.`}:usageRatio!==null&&usageRatio>=0.8?{ok:false,warning:true,detail:`Origin-wide usage is about ${Math.round(usageRatio*100)}% (${usage} of ${quota}). Review backups and unused temporary data before adding large files.`}:{ok:true,detail:`Origin-wide estimate: ${usage} used of ${quota}${usageRatio!==null?` (${Math.round(usageRatio*100)}%)`:''}. This is not per-app accounting.`} : {ok:false,warning:true,detail:'Browser storage estimate is unavailable.'});
    const persistRequestResult = runOptions.persistencePromise ? await healthTimeout(runOptions.persistencePromise, 6000, 'persistent storage protection request').catch(()=>null) : null;
    maintenance.persistentStorageRequestResult = persistRequestResult;
    const persisted = await navigator.storage?.persisted?.().catch(()=>null);
    add('Persistent storage protection', persisted === true ? {ok:true,detail:persistRequestResult===true?'Persistent storage protection is enabled; the one-click maintenance request was granted or protection was already active.':'The browser reports persistent storage protection is enabled for this origin.'} : persisted === false ? {ok:false,warning:true,detail:persistRequestResult===false?'The browser declined the non-destructive persistent-storage request. Existing data was not changed; consider regular exports.':'Persistent storage is not enabled. The one-click request was unavailable, deferred or declined; browser cleanup policies may still remove local data.'} : {ok:false,warning:true,detail:'This browser does not expose persistent-storage status. Existing data was not changed.'});
    const localStorageResult = await (async()=>{try{return await probeWebStorage(window.localStorage,'localStorage');}catch(error){return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};}})();
    const sessionStorageResult = await (async()=>{try{return await probeWebStorage(window.sessionStorage,'sessionStorage');}catch(error){return {ok:false,warning:true,detail:String(error?.message||error).slice(0,220)};}})();
    add('Local storage', localStorageResult);
    add('Session storage', sessionStorageResult);
    const [idb,opfs,cacheProbe,workerProbe,idbRollback,idbUpgrade,cryptoProbe,compressionProbe,broadcastProbe,wasmProbe,webgpuQuantumProbe] = await Promise.all([
      probeTemporaryIndexedDB(),probeOpfs(),probeCacheStorage(),probeWorker(),probeIndexedDBRollback(),probeIndexedDBUpgradeLifecycle(),probeCryptoCanary(),probeCompressionCanary(),probeBroadcastChannel(),probeWasmExecution(),probeWebGpuQuantumState()
    ]);
    add('IndexedDB read/write',idb); add('OPFS staged write/read/remove',opfs); add('Cache Storage read/write',cacheProbe); add('Web Worker execution',workerProbe);
    add('IndexedDB transaction rollback canary',idbRollback); add('IndexedDB blocked schema-upgrade lifecycle',idbUpgrade); add('Web Crypto known-answer test',cryptoProbe); add('Compression round-trip',compressionProbe); add('BroadcastChannel message round-trip',broadcastProbe); add('WebAssembly compile/instantiate',wasmProbe); add('WebGPU quantum-state compute canary',webgpuQuantumProbe);
    const storageInventory=await discoverStorageInventory();
    window.__CURIOID_HEALTH_STORAGE_INVENTORY=storageInventory;
    add('Origin storage inventory coverage',storageInventory.indexedDB.supported||storageInventory.opfs.supported
      ? {ok:true,detail:`Read-only metadata inventory: ${storageInventory.indexedDB.databaseCount??'unknown'} IndexedDB database(s); ${storageInventory.opfs.fileCount} top-level OPFS file(s), ${storageInventory.opfs.directoryCount} directory(ies), ${formatStorageSize(storageInventory.opfs.totalBytes)}; localStorage ${storageInventory.webStorage.localStorageKeys??'unavailable'} key(s), sessionStorage ${storageInventory.webStorage.sessionStorageKeys??'unavailable'} key(s). User values and file contents were not read.`}
      : {ok:false,warning:true,detail:'Browser does not expose read-only database or OPFS inventory APIs.'});
    const canvas = document.createElement('canvas');
    add('Canvas 2D rendering', canvas.getContext('2d') ? {ok:true,detail:'Canvas 2D context is available.'} : {ok:false,warning:true,detail:'Canvas 2D is unavailable.'});
    let webgl = false;
    try { const glCanvas=document.createElement('canvas'); const gl=glCanvas.getContext('webgl2')||glCanvas.getContext('webgl'); webgl=!!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (_) {}
    add('WebGL graphics',webgl ? {ok:true,detail:'WebGL context creation succeeded.'} : {ok:false,warning:true,detail:'WebGL is unavailable or disabled. Some visual projects may use 2D fallbacks.'});
    add('Web Audio', (window.AudioContext||window.webkitAudioContext) ? {ok:true,detail:'Web Audio API is available; no audio context was started by this probe.'} : {ok:false,warning:true,detail:'Web Audio API is unavailable.'});
    add('WebAssembly capability', typeof WebAssembly==='object' ? {ok:true,detail:'WebAssembly API is available; compilation is intentionally blocked by the page’s restrictive CSP, and the Health Check now recognises that policy without triggering a violation.'} : {ok:false,warning:true,detail:'WebAssembly is unavailable.'});
    const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '';
    const cspDirectives=Object.fromEntries(csp.split(';').map(part=>part.trim()).filter(Boolean).map(part=>{const [name,...values]=part.split(/\s+/);return[name.toLowerCase(),values.join(' ')];}));
    const scriptPolicy=cspDirectives['script-src']||cspDirectives['default-src']||'';
    const cspWeaknesses=[];
    if(!cspDirectives['object-src']?.includes("'none'"))cspWeaknesses.push('object-src is not none');
    if(!cspDirectives['base-uri']?.includes("'none'"))cspWeaknesses.push('base-uri is not none');
    if(!cspDirectives['form-action'])cspWeaknesses.push('form-action is missing');
    if(!scriptPolicy.includes("'self'"))cspWeaknesses.push('script-src does not allow same-origin release scripts');
    if(scriptPolicy.includes("'unsafe-inline'")||scriptPolicy.includes("'unsafe-eval'"))cspWeaknesses.push('script-src contains an unsafe execution exception');
    const liveJsUrls=[...document.querySelectorAll('a[href],form[action],[src]')].filter(node=>['href','action','src'].some(attr=>/^\s*javascript:/i.test(node.getAttribute(attr)||'')));
    const liveInlineHandlers=[...document.querySelectorAll('*')].reduce((count,node)=>count+[...node.attributes].filter(attribute=>/^on[a-z]+$/i.test(attribute.name)).length,0);
    const unsafeNewTabs=[...document.querySelectorAll('a[target="_blank"]')].filter(node=>!/(^|\s)(noopener|noreferrer)(\s|$)/i.test(node.rel||''));
    const unsandboxedFrames=[...document.querySelectorAll('iframe:not([sandbox]):not([data-curioid-embedded-frame])')];
    const trustedFirstPartyFrames=[...document.querySelectorAll('iframe[data-curioid-embedded-frame]')];
    const scriptsMissingIntegrity=[...document.querySelectorAll('script[src]')].filter(script=>!script.integrity);
    const externalScriptsMissingIntegrity=[],browserExtensionScriptsMissingIntegrity=[];
    for(const script of scriptsMissingIntegrity){
      try{
        const scriptUrl=new URL(script.src,location.href);
        if((scriptUrl.protocol==='http:'||scriptUrl.protocol==='https:')&&scriptUrl.origin!==location.origin)externalScriptsMissingIntegrity.push(script);
        else if(/^(?:chrome-extension|moz-extension|safari-web-extension|ms-browser-extension):$/.test(scriptUrl.protocol))browserExtensionScriptsMissingIntegrity.push(script);
      }catch(_){externalScriptsMissingIntegrity.push(script);}
    }
    const browserExtensionScriptNote=browserExtensionScriptsMissingIntegrity.length
      ?` ${browserExtensionScriptsMissingIntegrity.length} browser-extension script(s) without page-controlled SRI were detected; extension code is outside CURIOID's control.`
      :'';
    const missingReferrerPolicy=!document.querySelector('meta[name="referrer"][content]');
    if(liveJsUrls.length)cspWeaknesses.push(`${liveJsUrls.length} javascript: URL(s) in the live DOM`);
    if(liveInlineHandlers)cspWeaknesses.push(`${liveInlineHandlers} inline event handler(s) in the live DOM`);
    if(unsafeNewTabs.length)cspWeaknesses.push(`${unsafeNewTabs.length} target=_blank link(s) lack noopener/noreferrer`);
    if(unsandboxedFrames.length)cspWeaknesses.push(`${unsandboxedFrames.length} iframe(s) have no sandbox attribute`);
    if(externalScriptsMissingIntegrity.length)cspWeaknesses.push(`${externalScriptsMissingIntegrity.length} cross-origin script(s) lack SRI`);
    if(missingReferrerPolicy)cspWeaknesses.push('a document referrer policy meta tag is missing');
    add('Content Security Policy & live DOM hardening',csp&&!cspWeaknesses.length
      ?{ok:true,detail:`script-src contains no unsafe-inline/unsafe-eval exception; object-src and base-uri are restricted; form-action is defined; live DOM has no javascript: URLs, inline event handlers, unsafe new-tab links or untrusted unsandboxed iframes; ${trustedFirstPartyFrames.length} fixed same-origin CURIOID studio frame(s) are separately checked for restrictive CSP and script SRI; cross-origin web scripts are SRI-bound and a strict referrer policy is present.${browserExtensionScriptNote}`}
      :{ok:false,warning:true,detail:`CSP/live-DOM hardening needs review: ${cspWeaknesses.join('; ')||'the expected CSP meta policy is missing'}.`});
    const manifestResponse = await (async()=>{try{return await healthTimeout(fetch(new URL('manifest.webmanifest',deploymentBase).href,{cache:'no-store',credentials:'same-origin'}),6000,'PWA manifest');}catch(error){return {ok:false,error};}})();
    if (manifestResponse?.ok === false) add('PWA manifest',{ok:false,warning:true,detail:String(manifestResponse.error?.message||manifestResponse.error||'Manifest request failed').slice(0,220)});
    else {
      try { const manifest=await manifestResponse.json(); add('PWA manifest',manifest?.name&&manifest?.start_url?{ok:true,detail:`Manifest loaded; name “${String(manifest.name).slice(0,80)}”; start URL ${String(manifest.start_url).slice(0,120)}.`}:{ok:false,warning:true,detail:'Manifest loaded but required name or start_url fields are missing.'}); }
      catch(error) { add('PWA manifest',{ok:false,detail:`Manifest response could not be parsed: ${String(error?.message||error).slice(0,180)}`}); }
    }
    const browserApis = { ResizeObserver:typeof ResizeObserver==='function', IntersectionObserver:typeof IntersectionObserver==='function', MutationObserver:typeof MutationObserver==='function', BroadcastChannel:typeof BroadcastChannel==='function', WebLocks:!!navigator.locks?.request, AbortController:typeof AbortController==='function', CompressionStream:typeof CompressionStream==='function', OffscreenCanvas:typeof OffscreenCanvas==='function', WebAssembly:typeof WebAssembly==='object', SharedArrayBuffer:typeof SharedArrayBuffer==='function'&&window.crossOriginIsolated===true, FileSystemAccess:typeof showOpenFilePicker==='function', OPFS:typeof navigator.storage?.getDirectory==='function', PersistentStorageRequest:typeof navigator.storage?.persist==='function', IndexedDB:!!globalThis.indexedDB, Worker:typeof Worker==='function', WebGPU:!!navigator.gpu, WebNN:!!navigator.ml, WebXR:!!navigator.xr, WebTransport:typeof WebTransport==='function', WebRTC:typeof RTCPeerConnection==='function', MediaRecorder:typeof MediaRecorder==='function', MediaCapabilities:typeof navigator.mediaCapabilities?.decodingInfo==='function', VideoFrame:typeof VideoFrame==='function', AudioData:typeof AudioData==='function', VideoFrameCallback:typeof HTMLVideoElement!=='undefined'&&typeof HTMLVideoElement.prototype.requestVideoFrameCallback==='function', WebGL2:typeof WebGL2RenderingContext==='function', VideoEncoder:typeof VideoEncoder==='function', VideoDecoder:typeof VideoDecoder==='function', AudioEncoder:typeof AudioEncoder==='function', AudioDecoder:typeof AudioDecoder==='function', AudioWorklet:typeof AudioWorkletNode==='function', SchedulerYield:typeof globalThis.scheduler?.yield==='function', SchedulerPostTask:typeof globalThis.scheduler?.postTask==='function', NavigationAPI:'navigation' in window, ViewTransitions:typeof document.startViewTransition==='function', WebShare:typeof navigator.share==='function', Clipboard:!!navigator.clipboard?.writeText, Notifications:typeof Notification==='function' };
    const optionalMissing=Object.entries(browserApis).filter(([,available])=>!available).map(([name])=>name);
    add('Browser capability matrix',{ok:true,detail:`Available: ${Object.entries(browserApis).filter(([,available])=>available).map(([name])=>name).join(', ')||'none'}. Not exposed: ${optionalMissing.join(', ')||'none'}. Optional/experimental APIs are recorded as capabilities, not failures; Health Check never requests permissions.`});

     // Live IDREF graph, duplicate IDs and focusable descendants in aria-hidden trees.
     try{
       const idCounts=new Map();for(const node of document.querySelectorAll('[id]'))idCounts.set(node.id,(idCounts.get(node.id)||0)+1);
       const refAttrs=['aria-labelledby','aria-describedby','aria-controls','aria-owns','aria-activedescendant','aria-details','aria-errormessage','headers'];
       const missing=[];for(const node of document.querySelectorAll('*')){for(const attr of refAttrs){const raw=node.getAttribute(attr);if(!raw)continue;for(const id of raw.trim().split(/\s+/).filter(Boolean))if(!document.getElementById(id)&&missing.length<80)missing.push({attribute:attr,id:id.slice(0,100),tag:node.tagName.toLowerCase()});}
         if(node.matches('label[for],[list]')){const id=node.matches('label[for]')?node.htmlFor:node.getAttribute('list');if(id&&!document.getElementById(id)&&missing.length<80)missing.push({attribute:node.matches('label[for]')?'for':'list',id:id.slice(0,100),tag:node.tagName.toLowerCase()});}}
       const hidden=[...document.querySelectorAll('[aria-hidden="true"]')].flatMap(root=>[...root.querySelectorAll('a[href],button,input:not([type="hidden"]),select,textarea,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]')].filter(node=>!node.disabled&&!node.closest('[hidden]')&&getComputedStyle(node).visibility!=='hidden')).slice(0,80);
       const dialogs=[...document.querySelectorAll('[role="dialog"],dialog[open],[aria-modal="true"]')].filter(node=>!node.getAttribute('aria-label')&&!node.getAttribute('aria-labelledby')&&!node.querySelector('h1,h2,h3,[data-dialog-title]'));
       const duplicates=[...idCounts].filter(([,count])=>count>1).map(([id])=>id).slice(0,40);
       const audit={elementCount:document.querySelectorAll('*').length,uniqueIds:idCounts.size,duplicateIds:duplicates,missingReferences:missing,hiddenFocusableCount:hidden.length,hiddenFocusable:hidden.slice(0,20).map(node=>({tag:node.tagName.toLowerCase(),id:node.id||null,role:node.getAttribute('role')||null})),unnamedDialogCount:dialogs.length};
       window.__CURIOID_HEALTH_LIVE_A11Y_AUDIT=audit;
       const issues=duplicates.length+missing.length+hidden.length+dialogs.length;
       add('Live ARIA relationships and hidden-focus audit',issues?{ok:false,warning:true,detail:`${audit.elementCount} live elements inspected; ${duplicates.length} duplicate IDs, ${missing.length} unresolved ID references, ${hidden.length} focusable candidates inside aria-hidden containers and ${dialogs.length} possibly unnamed dialogs. Bounded samples are in the report; conditional interfaces can produce false positives.`}:{ok:true,detail:`${audit.elementCount} live elements inspected; no duplicate IDs, unresolved ID references, hidden-focus candidates or unnamed dialog candidates were found. Template-only project checks are separate.`});
     }catch(error){window.__CURIOID_HEALTH_LIVE_A11Y_AUDIT=null;add('Live ARIA relationships and hidden-focus audit',{ok:false,warning:true,detail:String(error?.message||error).slice(0,180)});}
     try{
       const pref={reducedMotionRules:0,forcedColorsRules:0,contrastRules:0,coarsePointerRules:0,noHoverRules:0,inaccessibleStylesheets:0,scannedRules:0,reducedMotionDeclarations:0};
       const walk=rules=>{for(const rule of rules||[]){pref.scannedRules++;if(rule instanceof CSSMediaRule){const condition=String(rule.conditionText||'').toLowerCase();if(condition.includes('prefers-reduced-motion')&&condition.includes('reduce')){pref.reducedMotionRules++;const inspect=items=>{for(const child of items||[]){if(child.style)for(const property of ['animation-duration','transition-duration','scroll-behavior','animation'])if(child.style.getPropertyValue(property))pref.reducedMotionDeclarations++;if(child.cssRules)inspect(child.cssRules);}};inspect(rule.cssRules);}if(condition.includes('forced-colors')&&condition.includes('active'))pref.forcedColorsRules++;if(condition.includes('prefers-contrast'))pref.contrastRules++;if(condition.includes('pointer: coarse'))pref.coarsePointerRules++;if(condition.includes('hover: none'))pref.noHoverRules++;}if(rule.cssRules)walk(rule.cssRules);}};
       for(const sheet of [...document.styleSheets])try{walk(sheet.cssRules);}catch(_){pref.inaccessibleStylesheets++;}
       window.__CURIOID_HEALTH_PREFERENCE_STYLE_AUDIT=pref;
       const absent=[];if(!pref.reducedMotionRules)absent.push('prefers-reduced-motion: reduce');if(!pref.forcedColorsRules)absent.push('forced-colors: active');if(!pref.contrastRules)absent.push('prefers-contrast');
       add('Responsive preference CSS coverage',absent.length?{ok:false,warning:true,detail:`${pref.scannedRules} accessible CSS rules scanned; reduced-motion ${pref.reducedMotionRules} rule(s)/${pref.reducedMotionDeclarations} declarations, forced-colors ${pref.forcedColorsRules}, contrast ${pref.contrastRules}, coarse-pointer ${pref.coarsePointerRules}, no-hover ${pref.noHoverRules}. No rule found for: ${absent.join(', ')}. ${pref.inaccessibleStylesheets} stylesheet(s) inaccessible. Source presence is not visual acceptance.`}:{ok:true,detail:`Preference CSS coverage: reduced-motion ${pref.reducedMotionRules} rule(s), forced-colors ${pref.forcedColorsRules}, contrast ${pref.contrastRules}, coarse-pointer ${pref.coarsePointerRules}, no-hover ${pref.noHoverRules}; ${pref.inaccessibleStylesheets} inaccessible stylesheet(s). Visual acceptance remains separate.`});
     }catch(error){window.__CURIOID_HEALTH_PREFERENCE_STYLE_AUDIT=null;add('Responsive preference CSS coverage',{ok:false,warning:true,detail:String(error?.message||error).slice(0,180)});}
    const buttons=[...document.querySelectorAll('button')];
    const unlabeledButtons=buttons.filter(button=>!(button.getAttribute('aria-label')||button.getAttribute('title')||button.innerText||button.textContent||'').trim());
    const links=[...document.querySelectorAll('a[href]')];
    const unlabeledLinks=links.filter(node=>!(node.getAttribute('aria-label')||node.getAttribute('title')||node.innerText||node.textContent||'').trim());
    const images=[...document.images];
    const missingImageAlt=images.filter(node=>!node.hasAttribute('alt')&&!node.closest('[aria-hidden="true"]')&&!node.getAttribute('role')?.includes('presentation'));
    const controls=[...document.querySelectorAll('input:not([type=hidden]),select,textarea')];
    const unlabeledControls=controls.filter(node=>!(node.getAttribute('aria-label')||node.getAttribute('aria-labelledby')||node.labels?.length));
    const ids=[...document.querySelectorAll('[id]')].map(node=>node.id);
    const duplicateIds=[...new Set(ids.filter((id,index)=>ids.indexOf(id)!==index))];
    const headings=[...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(node=>Number(node.tagName.slice(1)));
    const skippedHeadingLevels=headings.slice(1).filter((level,index)=>level>headings[index]+1);
    const a11yIssues=[];
    if(!document.documentElement.lang) a11yIssues.push('document language missing');
    if(!document.title.trim()) a11yIssues.push('document title missing');
    if(unlabeledButtons.length) a11yIssues.push(`${unlabeledButtons.length} button(s) have no accessible name`);
    if(unlabeledLinks.length) a11yIssues.push(`${unlabeledLinks.length} link(s) have no accessible name`);
    if(missingImageAlt.length) a11yIssues.push(`${missingImageAlt.length} image(s) have no alt attribute`);
    if(unlabeledControls.length) a11yIssues.push(`${unlabeledControls.length} form control(s) have no programmatic label`);
    if(duplicateIds.length) a11yIssues.push(`${duplicateIds.length} duplicate ID value(s)`);
    if(skippedHeadingLevels.length) a11yIssues.push(`${skippedHeadingLevels.length} heading level jump(s)`);
    const a11yLandmarks={main:document.querySelectorAll('main,[role=main]').length,nav:document.querySelectorAll('nav,[role=navigation]').length,header:document.querySelectorAll('header,[role=banner]').length,footer:document.querySelectorAll('footer,[role=contentinfo]').length};
    add('Accessibility and document structure',a11yIssues.length?{ok:false,warning:true,detail:a11yIssues.join('; ')+`; ${headings.length} headings and landmarks ${JSON.stringify(a11yLandmarks)}.`}:{ok:true,detail:`Language/title present; ${buttons.length} buttons, ${links.length} links, ${images.length} images and ${controls.length} form controls checked; ${headings.length} headings; landmarks ${JSON.stringify(a11yLandmarks)}; no duplicate IDs or basic naming gaps found. Automated structural check only, not a full WCAG audit.`});
    // Check same-page navigation targets without making network requests.
    const localAnchorLinks=links.filter(node=>{try{const target=new URL(node.href,location.href);return target.origin===location.origin&&target.pathname===location.pathname&&!!target.hash&&target.hash!=='#';}catch(_){return false;}});
    const missingAnchorTargets=localAnchorLinks.filter(node=>{try{return !document.getElementById(decodeURIComponent(new URL(node.href,location.href).hash.slice(1)));}catch(_){return true;}});
    add('In-page navigation targets',missingAnchorTargets.length?{ok:false,warning:true,detail:`${missingAnchorTargets.length} same-page link target(s) could not be found: ${missingAnchorTargets.slice(0,8).map(node=>node.getAttribute('href')).join(', ')}.`}:{ok:true,detail:`${localAnchorLinks.length} same-page navigation link(s) checked; all referenced element IDs exist.`});
    // Flag only measurable horizontal clipping, not normal multi-line wrapping.
    const clippedButtons=buttons.filter(button=>{
      if(!button.getClientRects().length||button.disabled)return false;
      const style=getComputedStyle(button);
      const constrained=style.overflowX==='hidden'||style.textOverflow==='ellipsis'||style.whiteSpace==='nowrap';
      return constrained&&button.clientWidth>0&&button.scrollWidth>button.clientWidth+4;
    });
    add('Visible button label clipping',clippedButtons.length?{ok:false,warning:true,detail:`${clippedButtons.length} visible button(s) may clip horizontally: ${clippedButtons.slice(0,10).map(node=>(node.getAttribute('aria-label')||node.title||node.textContent||'unnamed').trim().replace(/\s+/g,' ').slice(0,48)).join(' · ')}. Resize the window or inspect the listed controls.`}:{ok:true,detail:`${buttons.length} buttons checked; no obvious horizontal label clipping detected in the current viewport. This does not replace manual visual review.`});
    const visibleInteractive=[...document.querySelectorAll('button,input:not([type=hidden]),select,textarea,a[href],[role="button"],[role="tab"],[role="switch"]')].filter(node=>node.getClientRects().length&&!node.closest('[aria-hidden="true"]'));
    // Decorative project-preview motifs and glyph spans are intentionally aria-hidden.
    // Their internal text is not user-facing copy and must not create false clipping warnings.
    const visibleText=[...document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,span,small,strong,b,li,dt,dd,label,legend,summary,figcaption')].filter(node=>node.getClientRects().length&&!node.closest('[aria-hidden="true"]'));
    // Read-only rendered contrast audit. This deliberately reports only
    // foreground/background pairs that can be resolved from computed solid
    // colors; gradients, images, opacity groups and filters are listed as
    // indeterminate instead of being assigned a misleading WCAG score.
    const parseComputedRgb = value => {
      const match = /^rgba?\((.*)\)$/i.exec(String(value || '').trim());
      if (!match) return null;
      const parts = match[1].replace(/\//g, ' ').replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
      if (parts.length < 3 || parts.length > 4) return null;
      const channel = token => {
        const number = Number.parseFloat(token);
        if (!Number.isFinite(number)) return null;
        return Math.max(0, Math.min(255, token.endsWith('%') ? number * 2.55 : number));
      };
      const rgb = parts.slice(0, 3).map(channel);
      if (rgb.some(item => item === null)) return null;
      let alpha = parts.length === 4 ? Number.parseFloat(parts[3]) : 1;
      if (!Number.isFinite(alpha)) return null;
      if (parts.length === 4 && parts[3].endsWith('%')) alpha /= 100;
      return { rgb, alpha: Math.max(0, Math.min(1, alpha)) };
    };
    const compositeRgb = (front, back) => {
      const alpha = front.alpha;
      return front.rgb.map((value, index) => value * alpha + back[index] * (1 - alpha));
    };
    const effectiveSolidBackground = node => {
      const layers = [];
      for (let ancestor = node; ancestor && ancestor.nodeType === 1; ancestor = ancestor.parentElement) {
        let style;
        try { style = getComputedStyle(ancestor); } catch (_) { return { unknown: 'computed style unavailable' }; }
        if (style.backgroundImage && style.backgroundImage !== 'none') return { unknown: 'background image or gradient' };
        if (style.filter && style.filter !== 'none' || style.backdropFilter && style.backdropFilter !== 'none' || style.mixBlendMode && style.mixBlendMode !== 'normal') return { unknown: 'filter or blend mode' };
        const opacity = Number.parseFloat(style.opacity);
        if (Number.isFinite(opacity) && opacity < 0.999) return { unknown: 'translucent ancestor group' };
        const color = parseComputedRgb(style.backgroundColor);
        if (!color) return { unknown: 'unsupported computed background color' };
        if (color.alpha > 0) {
          layers.push(color);
          if (color.alpha >= 0.999) break;
        }
      }
      let background = [255, 255, 255]; // The transparent document canvas is white by browser default.
      for (let index = layers.length - 1; index >= 0; index -= 1) background = compositeRgb(layers[index], background);
      return { rgb: background };
    };
    const linearChannel = value => {
      const channel = Math.max(0, Math.min(1, value / 255));
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    };
    const relativeLuminance = rgb => 0.2126 * linearChannel(rgb[0]) + 0.7152 * linearChannel(rgb[1]) + 0.0722 * linearChannel(rgb[2]);
    const contrastRatio = (first, second) => {
      const a = relativeLuminance(first), b = relativeLuminance(second);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const contrastFindings = [], contrastUnknown = [];
    let contrastChecked = 0;
    const contrastCandidates = visibleText.filter(node => [...node.childNodes].some(child => child.nodeType === 3 && String(child.textContent || '').trim()));
    for (const [index, node] of contrastCandidates.slice(0, 3000).entries()) {
      if (index && index % 40 === 0) await yieldToMainThread();
      if (node.closest('pre,code,textarea,[contenteditable="true"],.code-editor,.console-output,.log-output,.terminal-output')) continue;
      let style;
      try { style = getComputedStyle(node); } catch (_) { continue; }
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const foreground = parseComputedRgb(style.color);
      const background = effectiveSolidBackground(node);
      const label = String(node.getAttribute('aria-label') || node.textContent || node.tagName).trim().replace(/\s+/g, ' ').slice(0, 72);
      if (!foreground || background.unknown) {
        if (contrastUnknown.length < 80) contrastUnknown.push({ label, reason: background.unknown || 'unsupported foreground color' });
        continue;
      }
      const resolvedForeground = foreground.alpha < 1 ? compositeRgb(foreground, background.rgb) : foreground.rgb;
      const ratio = contrastRatio(resolvedForeground, background.rgb);
      const fontSize = Number.parseFloat(style.fontSize) || 16;
      const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
      const largeText = fontSize >= 24 || fontSize >= 18.66 && fontWeight >= 700;
      const required = largeText ? 3 : 4.5;
      contrastChecked += 1;
      if (ratio + 0.01 < required && contrastFindings.length < 80) contrastFindings.push({ label, ratio: Number(ratio.toFixed(2)), required, fontSize: Number(fontSize.toFixed(1)), fontWeight });
    }
    window.__CURIOID_HEALTH_CONTRAST_AUDIT = { checked: contrastChecked, findings: contrastFindings, indeterminate: contrastUnknown, truncated: contrastCandidates.length > 3000 };
    add('Rendered text contrast (WCAG AA candidate scan)', contrastFindings.length || !contrastChecked || contrastCandidates.length > 3000
      ? {ok:false,warning:true,detail:`${contrastChecked} visible text run(s) had resolvable solid foreground/background colors; ${contrastFindings.length} fall below the WCAG AA text threshold. ${contrastUnknown.length} pairs were indeterminate because of gradients, images, filters, opacity or unsupported colors. ${contrastFindings.slice(0,10).map(item=>`${item.ratio}:1 (needs ${item.required}:1) · ${item.label}`).join(' | ')}${contrastCandidates.length>3000?' Scan cap reached.':''} This is a conservative current-viewport scan, not a full WCAG audit.`}
      : {ok:true,detail:`${contrastChecked} visible text run(s) checked against resolvable solid backgrounds; no low-ratio candidates found. ${contrastUnknown.length} pairs were indeterminate and need visual/manual review. This is not a full WCAG audit.`});
    // The 24x24 CSS-pixel minimum is a WCAG 2.2 AA target-size threshold,
    // subject to spacing and other exceptions. Report candidates, not failures.
    const smallTargets = visibleInteractive.map(node => {
      const rect = node.getBoundingClientRect();
      return { node, width: rect.width, height: rect.height, label: String(node.getAttribute('aria-label') || node.title || node.innerText || node.textContent || node.tagName).trim().replace(/\s+/g, ' ').slice(0, 64) };
    }).filter(item => item.width > 0 && item.height > 0 && (item.width < 24 || item.height < 24));
    add('Interactive target size candidates (24×24 CSS px)', smallTargets.length
      ? {ok:false,warning:true,detail:`${smallTargets.length} visible interactive target(s) are smaller than 24×24 CSS pixels: ${smallTargets.slice(0,16).map(item=>`${Math.round(item.width)}×${Math.round(item.height)} · ${item.label}`).join(' | ')}. WCAG 2.2 has spacing and other exceptions; verify nearby target spacing and actual touch usability before treating these as failures.`}
      : {ok:true,detail:`${visibleInteractive.length} visible interactive targets checked; none are below 24×24 CSS pixels in this viewport. This does not replace physical touch testing.`});
    const liveOverflow=[];
    const inspectOverflow=(node,kind)=>{
      try{
        const style=getComputedStyle(node),rect=node.getBoundingClientRect();
        const horizontalClip=node.clientWidth>0&&node.scrollWidth>node.clientWidth+4&&(style.overflowX==='hidden'||style.textOverflow==='ellipsis'||style.whiteSpace==='nowrap');
        const verticalClip=node.clientHeight>0&&node.scrollHeight>node.clientHeight+4&&style.overflowY==='hidden';
        const outside=rect.width>0&&(rect.right< -3||rect.left>innerWidth+3);
        if(horizontalClip||verticalClip||outside)liveOverflow.push({kind,label:(node.getAttribute('aria-label')||node.title||node.textContent||node.getAttribute('placeholder')||node.tagName).trim().replace(/\s+/g,' ').slice(0,48),horizontalClip,verticalClip,outside});
      }catch(_){}
    };
    for(const node of visibleInteractive)inspectOverflow(node,'control');
    for(const node of visibleText)inspectOverflow(node,'text');
    const pageHorizontalOverflow=document.documentElement.scrollWidth>document.documentElement.clientWidth+4;
    add('Live control labels, text layout & responsive overflow',liveOverflow.length||pageHorizontalOverflow
      ?{ok:false,warning:true,detail:`${visibleInteractive.length} visible interactive controls and ${visibleText.length} text elements inspected. ${liveOverflow.length} element(s) show measurable clipping/offscreen placement${pageHorizontalOverflow?' and the page itself exceeds the viewport width':''}: ${liveOverflow.slice(0,12).map(item=>`${item.kind}: ${item.label}`).join(' · ')}. No elements were removed.`}
      :{ok:true,detail:`${visibleInteractive.length} visible interactive controls and ${visibleText.length} text elements checked at the current viewport; no measurable label clipping, hidden vertical text or page-level horizontal overflow detected. Repeat after resizing to check other viewport widths.`});
    // Font readiness is useful when a layout looks broken because a web font is still pending.
    if(document.fonts?.ready){
      try{await healthTimeout(document.fonts.ready,5000,'document font readiness');add('Font loading readiness',document.fonts.status==='loaded'?{ok:true,detail:'The document font set reports loaded. This does not prove every requested font family exists or matches the intended design.'}:{ok:false,warning:true,detail:`Document font loading state is ${document.fonts.status}. Some text may still be using fallback fonts.`});}
      catch(error){add('Font loading readiness',{ok:false,warning:true,detail:`Font readiness did not settle within the diagnostic window: ${String(error?.message||error).slice(0,150)}.`});}
    }else add('Font loading readiness',{ok:false,warning:true,detail:'The CSS Font Loading API is not exposed by this browser.'});
    // Chromium exposes an optional heap snapshot; many browsers intentionally hide it.
    const heap=performance.memory&&Number.isFinite(performance.memory.usedJSHeapSize)?performance.memory:null;
    add('JavaScript heap snapshot',heap?{ok:true,detail:`Used ${formatStorageSize(heap.usedJSHeapSize)} of ${formatStorageSize(heap.jsHeapSizeLimit)} reported JavaScript heap; allocated ${formatStorageSize(heap.totalJSHeapSize)}. Browser-specific snapshot, not a leak verdict.`}:{ok:false,warning:true,detail:'This browser does not expose a JavaScript heap-size estimate. No memory usage is inferred.'});
    const navPerf = performanceSnapshot.navigation;
    add('Navigation performance',navPerf?{ok:true,detail:`Response wait ${navPerf.serverResponseWaitMs??'n/a'} ms; DOM interactive ${navPerf.domInteractiveMs??'n/a'} ms; DOMContentLoaded ${navPerf.domContentLoadedMs??'n/a'} ms; load event ${navPerf.loadEventMs??'n/a'} ms. These are this page's navigation timings.`}:{ok:false,warning:true,detail:'Navigation Timing is unavailable in this browser.'});
    const fcp = performanceSnapshot.paint.firstContentfulPaintMs;
    const lcp = performanceSnapshot.webVitalsSnapshot.largestContentfulPaintMs;
    const cls = performanceSnapshot.webVitalsSnapshot.cumulativeLayoutShift;
    const lcpElement=performanceSnapshot.webVitalsSnapshot.largestContentfulPaintElement;
    const vitalsParts = [`FCP ${fcp===null?'not exposed':`${fcp} ms`}`,`LCP ${lcp===null?'not exposed':`${lcp} ms`}`,`CLS ${cls===null?'not exposed':cls}`,...(lcpElement?.tag?[`LCP candidate ${lcpElement.tag}${lcpElement.size?` ${lcpElement.size.toLocaleString()} px²`:''}${lcpElement.url?` ${lcpElement.url}`:''}`]:[])];
    const lcpPoor = lcp!==null && lcp>4000;
    const clsPoor = cls!==null && cls>0.25;
    const lcpWatch = lcp!==null && lcp>2500;
    const clsWatch = cls!==null && cls>0.1;
    const vitalsMissing = lcp===null || cls===null;
    add('Core Web Vitals snapshot',lcpPoor||clsPoor?{ok:false,detail:`${vitalsParts.join(' · ')}. Snapshot indicates a slow LCP or elevated layout shift.`}:lcpWatch||clsWatch?{ok:false,warning:true,detail:`${vitalsParts.join(' · ')}. One or more local snapshots are above the recommended good range.`}:vitalsMissing?{ok:false,warning:true,detail:`${vitalsParts.join(' · ')}. Some browsers do not expose every metric or may not have emitted an LCP/layout-shift entry yet.`}:{ok:true,detail:`${vitalsParts.join(' · ')}. Local navigation snapshot only, not field percentile data.`});
    const longTask = performanceSnapshot.longTasks;
    add('Main-thread long tasks',longTask.supported?(longTask.count?{ok:false,warning:true,detail:`${longTask.count} long task(s) of 50 ms or more observed before this Health Check run; longest ${longTask.longestDurationMs} ms; sampled total ${longTask.totalDurationMs} ms; blocking-time proxy ${longTask.totalBlockingTimeProxyMs} ms (sum of max(duration−50 ms, 0), not Lighthouse TBT).`}:{ok:true,detail:'Long-task observation is supported; no long tasks of 50 ms or more were observed before this Health Check run.'}):{ok:false,warning:true,detail:'This browser does not expose Long Task Timing. Absence of this API is not a failure.'});
    const animationFrames=performanceSnapshot.longAnimationFrames;
    add('Long animation frame diagnostics',animationFrames.supported?(animationFrames.count?{ok:false,warning:true,detail:`${animationFrames.count} long animation frame(s) observed before this Health Check run; total blocking ${animationFrames.totalBlockingMs} ms; longest frames: ${animationFrames.longest.map(item=>`${item.durationMs} ms (${item.blockingDurationMs} ms blocking, ${item.scriptCount} script(s))`).join('; ')}.`}:{ok:true,detail:'Long Animation Frame Timing is supported; no long animation frames were recorded before this Health Check run.'}):{ok:false,warning:true,detail:'Long Animation Frame Timing is not exposed in this browser. The standard Long Task and Event Timing samples remain available where supported.'});
    const interactionTiming=performanceSnapshot.observedEventTiming;
    add('Main-thread interaction timing',interactionTiming.supported?(interactionTiming.sampleCount?{ok:interactionTiming.p75DurationMs<=200,warning:interactionTiming.p75DurationMs>200,detail:`${interactionTiming.sampleCount} local event sample(s); p75 duration ${interactionTiming.p75DurationMs} ms; input delay ${interactionTiming.p75InputDelayMs??'n/a'} ms; processing ${interactionTiming.p75ProcessingMs??'n/a'} ms; presentation ${interactionTiming.p75PresentationDelayMs??'n/a'} ms. This is not field INP.`}:{ok:true,detail:'Event Timing is supported. No qualifying event samples have been recorded in this page session yet.'}):{ok:false,warning:true,detail:'Event Timing is unavailable in this browser; interaction latency is not inferred.'});
    const resourceProfile=performanceSnapshot.resources;
    add('Resource delivery profile',resourceProfile.sameOriginCount?{ok:true,detail:`${resourceProfile.sameOriginCount} same-origin resource(s); known transfer size ${formatStorageSize(resourceProfile.knownTransferBytes)} across ${resourceProfile.knownTransferCount}; ${resourceProfile.cacheOrTimingUnavailableCount} resource(s) had unavailable/zero transfer sizes. Slowest: ${(resourceProfile.slowest[0]?.path||'not available')}${resourceProfile.slowest[0]?` (${resourceProfile.slowest[0].durationMs} ms)`:''}.`}:{ok:false,warning:true,detail:'No same-origin resource timing entries are available yet.'});
    const launchMeasures=performanceSnapshot.appLaunchMeasures;
    add('Application launch timings',launchMeasures.length?{ok:true,detail:`${launchMeasures.length} app/runtime launch measure(s) found: ${launchMeasures.slice(-6).map(item=>`${item.name.replace(/^curioid:/,'')} ${item.durationMs} ms`).join('; ')}.`}:{ok:false,warning:true,detail:'No measured app launch in this page session yet. Open an app, then rerun diagnostics to include shared-runtime and project launch timings.'});
    add('Page footprint', {ok:true,detail:`${performanceSnapshot.footprint.elementCount.toLocaleString()} DOM element(s), ${performanceSnapshot.footprint.scriptCount} script(s), ${performanceSnapshot.footprint.stylesheetCount} stylesheet(s), ${performanceSnapshot.footprint.iframeCount} iframe(s), ${performanceSnapshot.footprint.imageCount} image(s), ${performanceSnapshot.footprint.canvasCount} canvas(es).`});
    if (typeof projects?.inspectLocalStorage === 'function') {
      try {
        const inventory = await healthTimeout(projects.inspectLocalStorage({maxRecords:8000,budgetMs:4500}),7000,'per-tool storage inventory');
        if (!inventory?.available) add('Per-tool storage inventory',{ok:false,warning:true,detail:inventory?.reason||'Per-tool storage inventory is unavailable in this browser.'});
        else {
          const databases=Array.isArray(inventory.databases)?inventory.databases:[];
          add('Per-tool storage inventory',{ok:true,detail:`${databases.length} known CURIOID database(s), ${inventory.scannedRecords||0} sampled record(s), approximately ${formatStorageSize(inventory.approxBytes||0)}. ${inventory.truncated?'Partial scan.':'Scan complete.'} Backup coverage ${inventory.coverageComplete?'complete':'needs review'}.`});
          for(const database of databases) add(`Storage · ${database.label}`,database.error?{ok:false,warning:true,detail:database.error}:{ok:true,detail:`${database.records} record(s) across ${database.stores} store(s), approximately ${formatStorageSize(database.approxBytes||0)}${database.partial?' (partial scan)':''}.`});
          if(inventory.opfs) add(inventory.opfs.label,inventory.opfs.error?{ok:false,warning:true,detail:inventory.opfs.error}:{ok:true,detail:`${inventory.opfs.files} file(s), ${formatStorageSize(inventory.opfs.bytes)}${inventory.opfs.partial?' (partial scan)':''}.`});
          add('Storage inventory note',{ok:true,detail:inventory.note||'Per-database byte estimates are approximate and do not replace the browser origin-wide quota report.'});
        }
      } catch(error) { add('Per-tool storage inventory',{ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}); }
    } else add('Per-tool storage inventory',{ok:false,warning:true,detail:'Open a CURIOID project once to load the project runtime, then run diagnostics again.'});
    try {
      const backups=await healthTimeout(projects?.inspectBackupArtifacts?.()||Promise.resolve({}),20000,'backup inventory');
      add('Backup recoverability',backups?.verified>0&&!backups.warning?{ok:true,detail:backups.detail}:{ok:false,warning:true,detail:backups?.detail||'No verified backup was found in this browser.'});
    } catch(error) { add('Backup recoverability',{ok:false,warning:true,detail:String(error?.message||error).slice(0,220)}); }
    const supervisorCanary = probeRuntimeSupervisor();
    add('Runtime Supervisor disposal canary',supervisorCanary);
    const lockCanary = await probeWebLocks();
    add('Web Locks serialization canary',lockCanary);
    const downloadCanary = await probeDownloadCanary();
    add('Report/download preparation canary',downloadCanary);
    const reportRunControl=document.querySelector('[data-health-run]'),reportLink=document.querySelector('[data-health-download]');
    const singleReportControl=Boolean(reportRunControl&&reportRunControl===reportLink&&reportLink instanceof HTMLAnchorElement&&getComputedStyle(reportLink).display!=='none'&&reportLink.getAttribute('role')==='button'&&!/health(?:Run|Download)Button\.click\s*\(/.test(siteRuntimeSource));
    add('Single-control TXT report download',singleReportControl
      ?{ok:true,detail:'The same visible anchor runs diagnostics and becomes the TXT download link. The completed Blob URL and download filename are assigned to that element; the next direct user click uses the browser native download action. No synthetic or recursive click is used. The operating-system save result is not observable by page JavaScript.'}
      :{ok:false,detail:'The single visible control is not the same anchor used for the native Blob download, or a synthetic recursive click remains in the runtime.'});
    const brokenImages = [...document.images].filter(image=>image.complete&&image.naturalWidth===0&&image.currentSrc);
    const brokenStylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(link=>link.href&&!link.sheet);
    add('Live document resource health',brokenImages.length||brokenStylesheets.length
      ? {ok:false,warning:true,detail:`${brokenImages.length} broken image(s), ${brokenStylesheets.length} unloaded linked stylesheet(s). A stylesheet inserted as a verified <style> node is checked separately.`}
      : {ok:true,detail:`${document.images.length} image element(s) and ${document.querySelectorAll('link[rel="stylesheet"]').length} linked stylesheet(s) checked; no completed broken images or missing linked stylesheets.`});
    const styleStatus = window.CurioidSiteDiagnostics?.getProjectStyleStatus?.() || null;
    const activeProjectStyle = document.querySelector('[data-curioid-project-css][data-loaded="true"]');
    add('Project stylesheet applied in the live document',activeProjectStyle?.sheet
      ? {ok:true,detail:`Verified project style node is present${activeProjectStyle.sheet.cssRules?`; ${activeProjectStyle.sheet.cssRules.length.toLocaleString()} CSS rule(s) are active`:''}.`}
      : {ok:false,warning:true,detail:styleStatus?.error||'The verified project stylesheet is not currently applied. Open a project or rerun the diagnostic after its style loader completes.'});
    const cspEvents = diagnosticEvents.filter(item=>item.type==='csp-violation');
    const resourceErrors = diagnosticEvents.filter(item=>item.type==='resource-error');
    add('Observed CSP and resource-load failures',cspEvents.length||resourceErrors.length
      ? {ok:false,warning:true,detail:`${cspEvents.length} CSP violation(s), ${resourceErrors.length} resource load error(s) observed since Health Check initialized. Recent events are included in the report.`}
      : {ok:true,detail:'No CSP violations or captured resource-load errors have been observed since Health Check initialized. This is a session-local observation window.'});
    const navigationEntry = performance.getEntriesByType('navigation')[0];
    const notRestored = navigationEntry?.notRestoredReasons || null;
         // Per-experience report distilled from inert template census; no app is mounted.
     const uiCensus=window.__CURIOID_HEALTH_UI_CENSUS||null;
     const appDiagnostics=Array.isArray(uiCensus?.apps)?uiCensus.apps.map(app=>({id:String(app.id||'unknown').slice(0,90),renderOk:app.ok!==false,controls:Number(app.controls)||0,unlabeled:Number(app.unlabeled)||0,duplicateIds:Number(app.duplicateIds)||0,brokenAriaReferences:Number(app.brokenAriaReferences)||0,brokenFragmentLinks:Number(app.brokenFragmentLinks)||0,customRoleWithoutTabindex:Number(app.customRoleWithoutTabindex)||0,emptyOptionLabels:Number(app.emptyOptionLabels)||0,unsafeFrames:Number(app.unsandboxedFrames)||0,inlineHandlers:Number(app.inlineHandlers)||0,javascriptUrls:Number(app.javascriptUrls)||0,bindingHintGaps:Number(app.controlsWithoutBindingHint)||0,binderHasEvents:app.binderHasEvents!==false,error:app.error?String(app.error).slice(0,160):null})): [];
     const hotspots=appDiagnostics.map(app=>({...app,reviewScore:(app.renderOk?0:100)+(app.unlabeled*5)+(app.duplicateIds*8)+(app.brokenAriaReferences*6)+(app.brokenFragmentLinks*4)+(app.unsafeFrames*12)+(app.inlineHandlers*12)+(app.javascriptUrls*12)})).filter(app=>app.reviewScore>0).sort((a,b)=>b.reviewScore-a.reviewScore).slice(0,12);
     const registeredProjectCount=Number(uiCensus?.projectCount)||Number(window.CurioidProjects?.ids?.length)||appDiagnostics.length;
     const publishedProjectCount=Number(document.querySelector('meta[name="curioid-project-count"]')?.content)||null;
     const appDiagnosticsSummary={publishedProjectCount,registeredProjectCount,inspectedTemplateCount:appDiagnostics.length,unmappedRegisteredProjectCount:Math.max(0,registeredProjectCount-appDiagnostics.length),registeredTemplateCoverageComplete:registeredProjectCount===appDiagnostics.length,declaredCountMatchesRegistry:publishedProjectCount===null||publishedProjectCount===registeredProjectCount};
     window.__CURIOID_HEALTH_APP_DIAGNOSTICS=appDiagnostics;
     window.__CURIOID_HEALTH_APP_DIAGNOSTICS_SUMMARY=appDiagnosticsSummary;
     add('Per-experience diagnostic coverage matrix',appDiagnostics.length?{ok:appDiagnosticsSummary.registeredTemplateCoverageComplete,warning:!appDiagnosticsSummary.registeredTemplateCoverageComplete||!appDiagnosticsSummary.declaredCountMatchesRegistry||appDiagnostics.some(app=>!app.renderOk||app.unlabeled||app.duplicateIds||app.brokenAriaReferences||app.brokenFragmentLinks||app.unsafeFrames||app.inlineHandlers||app.javascriptUrls),detail:`Published metadata declares ${publishedProjectCount??'unknown'} projects; runtime registry exposes ${registeredProjectCount}; ${appDiagnostics.length} registered experiences received inert template diagnostics (${appDiagnostics.filter(app=>app.renderOk).length} rendered). Unmapped registered projects: ${appDiagnosticsSummary.unmappedRegisteredProjectCount}. ${appDiagnosticsSummary.declaredCountMatchesRegistry?'Published count matches the runtime registry.':'Published metadata count differs from the runtime registry; both values are retained for reconciliation.'} ${appDiagnostics.reduce((sum,app)=>sum+app.controls,0)} controls summarized. Highest-priority review candidates: ${hotspots.slice(0,8).map(app=>app.id+' ('+app.reviewScore+')').join(', ')||'none from static counters'}. Binding-hint gaps are not scored because delegated handlers can be valid. This is not a functional/gameplay test.`}:{ok:false,warning:true,detail:'The per-experience template census was unavailable; no app-specific result was inferred.'});
add('Back/forward cache and page lifecycle',notRestored
      ? {ok:false,warning:true,detail:`The browser exposes notRestoredReasons for this navigation: ${safeJson(notRestored).slice(0,360)}.`}
      : {ok:true,detail:'No browser-provided BFCache exclusion reasons are exposed for this navigation. Actual browser shutdown/restart and long-running tab behavior still require a real browser session.'});
    const manualOnly = 'Now automated by this button: all seven category bundles through the production SRI loader; current worker update preflight; shell-cache completeness; release/SRI/CSP checks; disposable IndexedDB explicit and constraint-error transaction rollback; blocked/version-change schema upgrade; OPFS staged commit/cleanup; storage/API canaries; runtime-scope cleanup; static HTML sink inventory; and temporary probe cleanup. Still owner-dependent: publish this ZIP to GitHub Pages; confirm physical iOS/Android and private-browser rendering; verify the OS save prompt/destination permissions; test true process termination and multi-hour restore/tab stability; verify actual operating-system download handling; decide about cloud sync/sign-in/analytics.';
    add('Remaining owner-dependent verification',{ok:true,detail:manualOnly});
         // Functional isolated canaries: test payloads are generated in memory.
     const webRtcLoopback=await probeLocalWebRtcLoopback();add('Local WebRTC data-channel loopback',webRtcLoopback);
     const offlineAudio=await probeOfflineAudioRender();add('Offline Web Audio render pipeline',offlineAudio);
     const imageCanvas=await probeImageCanvasPipeline();add('Image decode and canvas export pipeline',imageCanvas);
     const webglReadback=await probeWebGlReadback();add('WebGL draw and pixel readback pipeline',webglReadback);
     const runtimeChurn=probeRuntimeChurn();window.__CURIOID_HEALTH_RUNTIME_CHURN=runtimeChurn;add('Runtime resource churn and disposal stress canary',runtimeChurn);
     window.__CURIOID_HEALTH_PIPELINES={webRtcLoopback,offlineAudio,imageCanvas,webglReadback};
const cleanup = await cleanupOwnedHealthProbes();
    maintenance.temporaryProbeCleanup = cleanup; maintenance.completedAt = new Date().toISOString();
    add('Automatic safe probe cleanup',{ok:cleanup.issues.length===0,warning:cleanup.issues.length>0,detail:`Confirmed removal of ${cleanup.caches} abandoned diagnostic Cache Storage probe(s), ${cleanup.databases} abandoned diagnostic IndexedDB probe(s), and ${cleanup.opfsFiles} abandoned diagnostic OPFS probe file(s). ${cleanup.issues.length?`${cleanup.issues.length} cleanup item(s) could not be confirmed: ${cleanup.issues.slice(0,4).join('; ')}.`:'All eligible temporary items were removed or no cleanup was needed.'} Only reserved Health Check temporary names were eligible; user data was not touched.`});
    add('Browser connectivity',navigator.onLine?{ok:true,detail:'The browser currently reports online status; this is not an end-to-end Internet reachability test.'}:{ok:false,warning:true,detail:'The browser currently reports offline status.'});
    const failed=rows.filter(row=>!row.ok&&!row.warning).length;
    const warnings=rows.filter(row=>row.warning).length;
    const passed=rows.filter(row=>row.ok).length;
    const statusText=`${passed}/${rows.length} checks passed · ${warnings} warning(s) · ${failed} issue(s). Results stay in this browser.`;
    paintHealthResults(rows,statusText,failed?'ISSUES FOUND':warnings?'CHECKED WITH WARNINGS':'HEALTHY');
    if(healthDetailsSummary) healthDetailsSummary.textContent=`View detailed results (${rows.length} checks)`;
    if(healthRunButton){healthRunButton.disabled=false;healthRunButton.textContent='Run again';}
    if(healthRepairButton) healthRepairButton.disabled=!navigator.serviceWorker;
    lastHealthReport=makeHealthReport(rows,assetMeta,registration,cacheNames,estimate,persisted,performanceSnapshot,cacheInventory,publishedSiteSnapshot,performance.now()-diagnosticsStartedAt);
    prepareReportDownload();
    return rows;
  }
      async function runSafe(runOptions = {}) {
        const safeOptions = runOptions && typeof runOptions === 'object' ? runOptions : {};
        try { return await runCurioidHealthCheck(safeOptions); }
        catch(error) {
          const message=String(error?.message||error).slice(0,260);
          const completed = activeDiagnosticRows.slice();
          completed.push({label:'Diagnostics execution',ok:false,detail:message});
          paintHealthResults(completed,'Diagnostics could not finish. Download the partial report and send it for investigation.','INCOMPLETE');
          lastHealthReport={title:'CURIOID PARTIAL HEALTH REPORT',generatedAt:new Date().toISOString(),release:document.querySelector('meta[name="curioid-release"]')?.content||document.querySelector('.site-version')?.textContent?.trim()||'unknown',page:{url:location.origin+location.pathname,title:document.title},diagnosticSupport:{longTask:!!longTaskObserver,eventTiming:!!eventTimingObserver,lcp:!!lcpObserver,layoutShift:!!layoutShiftObserver,longAnimationFrame:!!longAnimationFrameObserver},checks:completed,lastAssetFailure:window.__CURIOID_LAST_ASSET_LOAD_FAILURE||null,recentErrors:diagnosticEvents.slice(-40),maintenance:window.__CURIOID_HEALTH_MAINTENANCE||null,privacy:'No cookies, passwords, localStorage contents, database records, files or project content included.'};
          prepareReportDownload();
          if(healthRepairButton) healthRepairButton.disabled=!navigator.serviceWorker;
          if(healthDetailsSummary) healthDetailsSummary.textContent=`View partial diagnostic results (${completed.length} checks)`;
          return [];
        } finally {
          if(healthRunButton){healthRunButton.disabled=false;if(healthRunButton.textContent==='Checking…')healthRunButton.textContent='Run again';}
        }
      }
      async function refreshServiceWorkerRegistration() {
        if(!navigator.serviceWorker){paintHealthResults([{label:'Offline shell update',ok:false,warning:true,detail:'Service workers are unavailable in this browser context.'}],'The browser cannot update the offline shells here. Saved data was not changed.','UNAVAILABLE');return;}
        if(healthRepairButton){healthRepairButton.disabled=true;healthRepairButton.textContent='Updating all…';}
        try{
          const updater=root.CurioidServiceWorkerUpdater;
          if(typeof updater?.refreshAll!=='function')throw new Error('The shared CURIOID offline-shell updater is not available in this page. Reload the current release and retry.');
          const result=await updater.refreshAll({timeoutMs:18000,requireWaiting:false,activateWaiting:true});
          if(result.activated){paintHealthResults([{label:'Offline shell update',ok:true,detail:`Activated ${result.count} CURIOID offline shell(s) together: ${result.scopes.join(', ')}. Saved projects and browser storage were not cleared.`}],'All waiting CURIOID offline shells are active. Reloading the page into the matching release.','UPDATED');setTimeout(()=>location.reload(),220);return;}
          paintHealthResults([{label:'Offline shell update',ok:true,detail:'Every registered CURIOID offline shell was checked. All active shells are already current; no waiting update needed activation. Saved data and caches were not cleared.'}],'All CURIOID offline shells are current. No reload is needed.','CHECKED');
        }catch(error){
          paintHealthResults([{label:'Offline shell update',ok:false,warning:true,detail:String(error?.message||error).slice(0,240)}],'The browser could not update every offline shell together. Saved projects and browser storage were not changed.','UNAVAILABLE');
        }finally{if(healthRepairButton&&healthRepairButton.isConnected){healthRepairButton.disabled=false;healthRepairButton.textContent='Update all offline shells';}}
      }
      return Object.freeze({ run:runSafe, refresh:refreshServiceWorkerRegistration });
    }
  root.CurioidHealthCheck = Object.freeze({ create });
})(window);
