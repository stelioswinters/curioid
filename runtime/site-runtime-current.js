function isValidCurioidRelease(release) {
  return /^v(?:1\.\d+(?:\.\d+)?|0\.1\.\d+)$/.test(String(release || ''));
}

function readCurioidFooterRelease() {
  const footerMarkers = document.querySelectorAll('.site-footer .site-version');
  if (footerMarkers.length !== 1) throw new Error('CURIOID must have exactly one footer release marker.');
  const release = footerMarkers[0]?.textContent?.trim() || '';
  if (!isValidCurioidRelease(release)) throw new Error('CURIOID footer release marker is missing or malformed.');
  const metadataMarkers = document.querySelectorAll('meta[name="curioid-release"]');
  if (metadataMarkers.length !== 1 || metadataMarkers[0].content.trim() !== release) {
    throw new Error('CURIOID release metadata does not match the footer version. Restore a synchronized release before continuing.');
  }
  return release;
}


    // Bundled Runtime Supervisor (kept first so all app modules share its lifecycle service).
/* CURIOID Runtime Supervisor 1.0.0
 * Explicit, bounded lifecycle scopes for mounted projects and operating-system apps.
 * This manager does not monkey-patch browser APIs or claim to sandbox same-origin code.
 */
(function installCurioidRuntimeSupervisor(root) {
  'use strict';
  const win = root && root.window ? root.window : root;
  const doc = win && win.document;
  if (!win || !doc) return;
  if (win.CurioidRuntimeSupervisor && win.CurioidRuntimeSupervisor.version === '1.0.0') return;

  const VERSION = '1.0.0';
  const MAX_ACTIVE_SCOPES = 256;
  const MAX_CLEANUPS_PER_SCOPE = 1024;
  const MAX_HISTORY = 64;
  const MAX_TIMER_DELAY = 2147483647;
  const activeScopes = new Map();
  const history = [];
  let scopeSequence = 0;
  let cleanupFailureCount = 0;
  let totalScopesCreated = 0;
  let totalScopesDisposed = 0;

  const safeLabel = (value, fallback) => {
    let raw = '';
    try { raw = String(value == null ? '' : value); } catch (_) { raw = ''; }
    const text = raw.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 96);
    return text || fallback;
  };
  const report = (error, context) => {
    try { win.console && win.console.error && win.console.error('CURIOID runtime cleanup issue:', context, error); } catch (_) {}
  };

  function makeStatus() {
    let activeResources = 0;
    let suspendedScopes = 0;
    const owners = [];
    for (const scope of activeScopes.values()) {
      const status = scope.getStatus();
      activeResources += status.activeResources;
      if (status.state === 'suspended') suspendedScopes += 1;
      owners.push({ id: status.id, owner: status.owner, state: status.state, activeResources: status.activeResources, cleanupFailures: status.cleanupFailures });
    }
    return Object.freeze({
      version: VERSION,
      activeScopes: activeScopes.size,
      activeResources,
      suspendedScopes,
      totalScopesCreated,
      totalScopesDisposed,
      cleanupFailures: cleanupFailureCount,
      scopes: owners.slice(0, 64)
    });
  }

  function publishStatus() {
    const status = makeStatus();
    try {
      if (typeof win.CustomEvent === 'function') {
        win.dispatchEvent(new win.CustomEvent('curioid:runtime-change', { detail: status }));
      }
    } catch (_) {}
    renderStatus(status);
  }

  let latestStatus = null;
  let statusRefreshQueued = false;
  function renderStatus(status) {
    latestStatus = status;
    const update = () => {
      statusRefreshQueued = false;
      const current = latestStatus;
      if (!current) return;
      const node = doc.querySelector('[data-control-runtime]');
      if (!node) return;
      node.textContent = `${current.activeScopes} active · ${current.activeResources} tracked`;
      node.title = `${current.cleanupFailures} cleanup issue(s) recorded since this page loaded. Runtime scopes: ${current.activeScopes}.`;
      node.setAttribute('aria-label', `${current.activeScopes} active application runtime scopes and ${current.activeResources} tracked resources`);
    };
    if (doc.readyState === 'loading') {
      // Many resources can register during startup. Keep one pending DOM-ready
      // callback and render the newest status instead of retaining stale closures.
      if (!statusRefreshQueued) {
        statusRefreshQueued = true;
        doc.addEventListener('DOMContentLoaded', update, { once: true });
      }
      return;
    }
    update();
  }

  function createScope(options) {
    const settings = options && typeof options === 'object' ? options : {};
    if (activeScopes.size >= MAX_ACTIVE_SCOPES) {
      throw new RangeError(`CURIOID has reached its ${MAX_ACTIVE_SCOPES}-scope runtime limit. Close an unused project and try again.`);
    }
    const owner = safeLabel(settings.owner || settings.name, 'unnamed-project');
    const requestedId = safeLabel(settings.id, '');
    const id = requestedId || `runtime-${Date.now().toString(36)}-${(++scopeSequence).toString(36)}`;
    if (activeScopes.has(id)) throw new Error(`A runtime scope named “${id}” is already active.`);

    const controller = new win.AbortController();
    const entries = [];
    const cleanupEntries = new WeakMap();
    const createdAt = Date.now();
    let state = 'active';
    let disposedAt = null;
    let cleanupFailures = 0;

    function runEntry(entry) {
      if (!entry || !entry.active) return false;
      entry.active = false;
      try {
        entry.cleanup();
      } catch (error) {
        cleanupFailures += 1;
        cleanupFailureCount += 1;
        report(error, `${owner}/${entry.kind}`);
      }
      if (state === 'active') publishStatus();
      return true;
    }

    function addCleanup(cleanup, kind, lifecycle = null) {
      if (typeof cleanup !== 'function') throw new TypeError('A runtime cleanup must be a function.');
      const previous = cleanupEntries.get(cleanup);
      if (state === 'active' && previous && previous.active) return () => runEntry(previous);
      const entry = { cleanup, kind: safeLabel(kind, 'custom'), active: true, suspend: typeof lifecycle?.suspend === 'function' ? lifecycle.suspend : null, resume: typeof lifecycle?.resume === 'function' ? lifecycle.resume : null };
      if (state === 'disposed' || state === 'disposing') {
        runEntry(entry);
        return () => false;
      }
      // Fired timers and manually released resources must not consume the
      // long-lived scope quota forever. Compact only when the bounded stack
      // reaches its limit, keeping normal registration inexpensive.
      if (entries.length >= MAX_CLEANUPS_PER_SCOPE) {
        for (let index = entries.length - 1; index >= 0; index -= 1) {
          if (!entries[index].active) entries.splice(index, 1);
        }
      }
      if (entries.length >= MAX_CLEANUPS_PER_SCOPE) {
        throw new RangeError(`Runtime scope “${owner}” reached its ${MAX_CLEANUPS_PER_SCOPE}-resource limit.`);
      }
      entries.push(entry);
      cleanupEntries.set(cleanup, entry);
      publishStatus();
      return () => runEntry(entry);
    }

    function listen(target, type, callback, options) {
      if (!target || typeof target.addEventListener !== 'function' || typeof callback !== 'function') {
        throw new TypeError('Runtime listen() requires an EventTarget and a callback.');
      }
      if (state === 'disposed' || state === 'disposing') {
        throw new Error(`Runtime scope “${owner}” is already disposed; it cannot attach new listeners.`);
      }
      const opts = typeof options === 'boolean' ? { capture: options } : (options || {});
      const capture = Boolean(opts.capture);
      let attached = false;
      const listener = function runtimeScopedListener(event) {
        if (state !== 'active' || !attached) return;
        if (opts.once) release();
        return callback.call(this, event);
      };
      // Reserve ownership before touching the external resource. A scope-limit
      // error must never leave an untracked EventTarget listener behind.
      const release = addCleanup(() => {
        if (!attached) return;
        attached = false;
        target.removeEventListener(type, listener, capture);
      }, 'listener');
      try {
        attached = true;
        target.addEventListener(type, listener, { capture, passive: Boolean(opts.passive) });
      } catch (error) {
        release();
        throw error;
      }
      return release;
    }

    function timeout(callback, delay) {
      if (typeof callback !== 'function') throw new TypeError('Runtime timeout() requires a function callback.');
      const numeric = Number(delay);
      const safeDelay = Math.max(0, Math.min(MAX_TIMER_DELAY, Number.isFinite(numeric) ? numeric : 0));
      let timer = null, remaining = safeDelay, startedAt = 0, active = true;
      const clear = () => {
        if (timer !== null) { win.clearTimeout(timer); timer = null; remaining = Math.max(0, remaining - Math.max(0, Date.now() - startedAt)); }
      };
      let release = () => false;
      const start = () => {
        if (!active || timer !== null || state !== 'active') return;
        startedAt = Date.now();
        try {
          timer = win.setTimeout(() => {
            timer = null; remaining = 0;
            if (state === 'suspended') return;
            active = false; release();
            if (state === 'active') { try { callback(); } catch (error) { report(error, `${owner}/timeout callback`); } }
          }, remaining);
        } catch (error) { release(); throw error; }
      };
      release = addCleanup(() => { active = false; clear(); }, 'timeout', { suspend: clear, resume: start });
      start();
      return release;
    }

    function interval(callback, delay) {
      if (typeof callback !== 'function') throw new TypeError('Runtime interval() requires a function callback.');
      const numeric = Number(delay);
      const safeDelay = Math.max(1, Math.min(MAX_TIMER_DELAY, Number.isFinite(numeric) ? numeric : 1));
      let active = true, timer = null;
      const stop = () => { if (timer !== null) { win.clearInterval(timer); timer = null; } };
      const start = () => {
        if (!active || timer !== null || state !== 'active') return;
        try { timer = win.setInterval(() => {
          if (state !== 'active' || !active) return;
          try { callback(); } catch (error) { report(error, `${owner}/interval callback`); }
        }, safeDelay); } catch (error) { release(); throw error; }
      };
      const release = addCleanup(() => { if (!active) return; active = false; stop(); }, 'interval', { suspend: stop, resume: start });
      start();
      return release;
    }

    function animationFrame(callback) {
      if (typeof callback !== 'function') throw new TypeError('Runtime animationFrame() requires a function callback.');
      if (typeof win.requestAnimationFrame !== 'function') return timeout(() => callback(Date.now()), 16);
      let frame = null, active = true;
      const stop = () => { if (frame !== null && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(frame); frame = null; };
      const schedule = () => { if (active && state === 'active' && frame === null) frame = win.requestAnimationFrame(tick); };
      const tick = timestamp => {
        frame = null;
        if (!active || state !== 'active') return;
        try { if (callback(timestamp) !== false && active && state === 'active') schedule(); else release(); }
        catch (error) { report(error, `${owner}/animation frame callback`); release(); }
      };
      const release = addCleanup(() => { active = false; stop(); }, 'animation-frame', { suspend: stop, resume: schedule });
      schedule();
      return release;
    }

    function trackObserver(observer) {
      if (!observer || typeof observer.disconnect !== 'function') throw new TypeError('trackObserver() requires an observer with disconnect().');
      if (state === 'disposed' || state === 'disposing') { try { observer.disconnect(); } catch (_) {} throw new Error(`Runtime scope “${owner}” is already disposed; it cannot track new observers.`); }
      try { addCleanup(() => observer.disconnect(), 'observer'); }
      catch (error) { try { observer.disconnect(); } catch (cleanupError) { report(cleanupError, `${owner}/untracked observer disconnect`); } throw error; }
      return observer;
    }

    function trackObjectURL(url) {
      const value = String(url || '');
      if (!value.startsWith('blob:')) throw new TypeError('Only blob: object URLs can be tracked by a runtime scope.');
      if (state === 'disposed' || state === 'disposing') { try { win.URL.revokeObjectURL(value); } catch (_) {} throw new Error(`Runtime scope “${owner}” is already disposed; it cannot track new object URLs.`); }
      try { addCleanup(() => { try { win.URL.revokeObjectURL(value); } catch (_) {} }, 'object-url'); }
      catch (error) { try { win.URL.revokeObjectURL(value); } catch (cleanupError) { report(cleanupError, `${owner}/untracked object URL revoke`); } throw error; }
      return value;
    }

    function createObjectURL(blob) {
      if (!win.URL || typeof win.URL.createObjectURL !== 'function') throw new Error('Object URLs are unavailable in this browser.');
      return trackObjectURL(win.URL.createObjectURL(blob));
    }

    function trackWorker(worker) {
      if (!worker || typeof worker.terminate !== 'function') throw new TypeError('trackWorker() requires a Worker-like object with terminate().');
      if (state === 'disposed' || state === 'disposing') { try { worker.terminate(); } catch (_) {} throw new Error(`Runtime scope “${owner}” is already disposed; it cannot track new workers.`); }
      try { addCleanup(() => worker.terminate(), 'worker'); }
      catch (error) { try { worker.terminate(); } catch (cleanupError) { report(cleanupError, `${owner}/untracked worker terminate`); } throw error; }
      return worker;
    }

    function trackAudioContext(context) {
      if (!context || typeof context.close !== 'function') throw new TypeError('trackAudioContext() requires an AudioContext-like object.');
      const close = () => {
        try {
          if (context.state !== 'closed') {
            const result = context.close();
            if (result && typeof result.catch === 'function') result.catch(error => report(error, `${owner}/audio-context close`));
          }
        } catch (error) { report(error, `${owner}/audio-context close`); }
      };
      if (state === 'disposed' || state === 'disposing') { close(); throw new Error(`Runtime scope “${owner}” is already disposed; it cannot track new audio contexts.`); }
      let resumeAfterSuspend = false;
      let requestedAudioState = 'running';
      let audioTransition = Promise.resolve();
      const reconcileAudioState = async () => {
        while (context.state !== 'closed') {
          const requested = requestedAudioState;
          if (requested === 'suspended') {
            if (context.state === 'running' && typeof context.suspend === 'function') await context.suspend();
          } else if (resumeAfterSuspend && context.state === 'suspended' && typeof context.resume === 'function') {
            await context.resume();
            if (context.state === 'running' && requestedAudioState === 'running') resumeAfterSuspend = false;
          }
          // A visibility change can arrive while suspend()/resume() is pending.
          // Reconcile again against the latest request before leaving the queue.
          if (requested === requestedAudioState) return;
        }
        resumeAfterSuspend = false;
      };
      const queueAudioReconciliation = action => {
        audioTransition = audioTransition
          .catch(error => report(error, `${owner}/audio-context transition`))
          .then(reconcileAudioState)
          .catch(error => report(error, `${owner}/audio-context ${action}`));
      };
      const suspend = () => {
        if (context.state === 'closed') return;
        if (context.state === 'running') resumeAfterSuspend = true;
        requestedAudioState = 'suspended';
        queueAudioReconciliation('suspend');
      };
      const resume = () => {
        if (context.state === 'closed' || !resumeAfterSuspend) return;
        requestedAudioState = 'running';
        queueAudioReconciliation('resume');
      };
      try { addCleanup(close, 'audio-context', { suspend, resume }); }
      catch (error) { close(); throw error; }
      return context;
    }

    function trackAbortController(childController) {
      const value = childController || new win.AbortController();
      if (!value || typeof value.abort !== 'function') throw new TypeError('trackAbortController() requires an AbortController-like object.');
      const abort = () => { if (!value.signal || !value.signal.aborted) value.abort(); };
      if (state === 'disposed' || state === 'disposing') { try { abort(); } catch (_) {} throw new Error(`Runtime scope “${owner}” is already disposed; it cannot track new abort controllers.`); }
      try { addCleanup(abort, 'abort-controller'); }
      catch (error) { try { abort(); } catch (cleanupError) { report(cleanupError, `${owner}/untracked abort-controller abort`); } throw error; }
      return value;
    }

    function suspend(reason = 'inactive') {
      if (state !== 'active') return false;
      state = 'suspended';
      for (const entry of entries) {
        if (!entry.active || typeof entry.suspend !== 'function') continue;
        try { entry.suspend(reason); } catch (error) { report(error, `${owner}/${entry.kind} suspend`); }
      }
      publishStatus();
      return true;
    }

    function resume(reason = 'active') {
      if (state !== 'suspended') return false;
      state = 'active';
      for (const entry of entries) {
        if (!entry.active || typeof entry.resume !== 'function') continue;
        try { entry.resume(reason); } catch (error) { report(error, `${owner}/${entry.kind} resume`); }
      }
      publishStatus();
      return true;
    }

    function bindHost(host) {
      if (!host || typeof host.addEventListener !== 'function') return () => false;
      const room = typeof host.closest === 'function' ? host.closest('.room-window') : null;
      let priorMedia = new Set(), disposed = false;
      const sync = () => {
        if (disposed) return;
        const hiddenRoom = room && room.classList && !room.classList.contains('open');
        const hidden = doc.visibilityState === 'hidden' || host.isConnected === false || Boolean(host.hidden) || Boolean(hiddenRoom);
        host.classList?.toggle('curioid-runtime-suspended', hidden);
        if (hidden) {
          if (host.querySelectorAll) host.querySelectorAll('audio,video').forEach(media => {
            if (!media.paused) { priorMedia.add(media); try { media.pause(); } catch (_) {} }
          });
          suspend('host-inactive');
        } else {
          resume('host-active');
          for (const media of priorMedia) if (media.isConnected && !media.hidden) { try { const result = media.play(); if (result?.catch) result.catch(() => {}); } catch (_) {} }
          priorMedia.clear();
        }
      };
      let observer = null, listening = false;
      // Reserve cleanup ownership before attaching page-global observers/listeners.
      // addCleanup() throws at the scope limit and runs immediately for disposed scopes.
      const release = addCleanup(() => {
        disposed = true;
        if (listening) { listening = false; doc.removeEventListener('visibilitychange', sync); }
        observer?.disconnect();
        host.classList?.remove('curioid-runtime-suspended'); priorMedia.clear();
      }, 'host-visibility-observer');
      if (disposed || state === 'disposed' || state === 'disposing') return release;
      try {
        observer = typeof win.MutationObserver === 'function' ? new win.MutationObserver(sync) : null;
        doc.addEventListener('visibilitychange', sync); listening = true;
        try { observer?.observe(host, { attributes:true, attributeFilter:['hidden','class','style'], subtree:true }); if (room) observer?.observe(room, { attributes:true, attributeFilter:['class','hidden'] }); } catch (error) { report(error, `${owner}/host observer attach`); }
        sync();
      } catch (error) {
        release();
        throw error;
      }
      return release;
    }

    function dispose(reason) {
      if (state === 'disposed' || state === 'disposing') return false;
      state = 'disposing';
      try { if (!controller.signal.aborted) controller.abort(reason || 'runtime-disposed'); }
      catch (error) { cleanupFailures += 1; cleanupFailureCount += 1; report(error, `${owner}/abort`); }
      for (let index = entries.length - 1; index >= 0; index -= 1) runEntry(entries[index]);
      entries.length = 0;
      state = 'disposed';
      disposedAt = Date.now();
      activeScopes.delete(id);
      totalScopesDisposed += 1;
      history.push(Object.freeze({ id, owner, reason: safeLabel(reason, 'manual'), createdAt, disposedAt, durationMs: Math.max(0, disposedAt - createdAt), cleanupFailures }));
      if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);
      publishStatus();
      return true;
    }

    function getStatus() {
      const kinds = Object.create(null);
      let activeResources = 0;
      for (const entry of entries) {
        if (!entry.active) continue;
        activeResources += 1;
        kinds[entry.kind] = (kinds[entry.kind] || 0) + 1;
      }
      return Object.freeze({ id, owner, state, createdAt, disposedAt, activeResources, resources: Object.freeze(kinds), cleanupFailures });
    }

    const scope = Object.freeze({
      id,
      owner,
      signal: controller.signal,
      addCleanup,
      listen,
      timeout,
      interval,
      animationFrame,
      trackObserver,
      trackObjectURL,
      createObjectURL,
      trackWorker,
      trackAudioContext,
      trackAbortController,
      suspend,
      resume,
      bindHost,
      dispose,
      getStatus
    });
    activeScopes.set(id, { getStatus });
    totalScopesCreated += 1;
    publishStatus();
    return scope;
  }

  function disposeAll(reason) {
    let disposed = 0;
    // Resolve the active scope objects by the public handle retained below.
    for (const scope of [...scopeHandles.values()]) {
      if (scope && ['active', 'suspended'].includes(scope.getStatus().state) && scope.dispose(reason || 'dispose-all')) disposed += 1;
    }
    return disposed;
  }

  const scopeHandles = new Set();
  const originalCreateScope = createScope;
  function managedCreateScope(options) {
    const scope = originalCreateScope(options);
    scopeHandles.add(scope);
    // Prune old disposed handles; the history list contains the lightweight record.
    if (scopeHandles.size > MAX_ACTIVE_SCOPES + MAX_HISTORY) {
      for (const old of [...scopeHandles]) {
        if (old.getStatus().state === 'disposed') scopeHandles.delete(old);
        if (scopeHandles.size <= MAX_ACTIVE_SCOPES + MAX_HISTORY) break;
      }
    }
    return scope;
  }

  const api = Object.freeze({
    version: VERSION,
    limits: Object.freeze({ maxActiveScopes: MAX_ACTIVE_SCOPES, maxCleanupsPerScope: MAX_CLEANUPS_PER_SCOPE, historyEntries: MAX_HISTORY }),
    createScope: managedCreateScope,
    getStatus: makeStatus,
    listScopes: () => Object.freeze([...activeScopes.values()].map(scope => scope.getStatus())),
    getHistory: () => Object.freeze(history.slice()),
    disposeAll
  });
  Object.defineProperty(win, 'CurioidRuntimeSupervisor', { value: api, configurable: false, enumerable: true, writable: false });

  const refresh = () => renderStatus(makeStatus());
  win.addEventListener('curioid:runtime-change', refresh);
  win.addEventListener('pageshow', refresh);
  win.addEventListener('pagehide', event => { if (!event || event.persisted !== true) disposeAll('page-unload'); });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', refresh, { once: true });
  else refresh();
  publishStatus();
})(typeof window !== 'undefined' ? window : null);

    // GitHub Pages cannot set frame-ancestors response headers. Refuse to run
    // interactive CURIOID UI when embedded by another site as a clickjacking fallback.
    if (window.top !== window.self) {
      document.addEventListener("DOMContentLoaded", () => {
        const notice = document.createElement("main");
        notice.setAttribute("role", "alert");
        notice.style.cssText = "max-width:42rem;margin:12vh auto;padding:2rem;border:1px solid #596b3c;border-radius:12px;background:#191920;color:#f1f0ed;font:16px/1.6 system-ui,sans-serif";
        const heading = document.createElement("h1");
        heading.textContent = "Open CURIOID in its own tab";
        const detail = document.createElement("p");
        detail.textContent = "CURIOID disables interactive features when embedded by another website. Use its direct address in a new tab.";
        notice.append(heading, detail);
        document.body.replaceChildren(notice);
      }, { once: true });
    } else {
    document.addEventListener("DOMContentLoaded", () => {
    (() => {
      "use strict";

      // A newer page in another tab announces its release. Older CURIOID tabs
      // freeze interactive mutations instead of continuing with stale storage code.
      const CURIOID_RELEASE_SCOPE = new URL('.', window.location.href).pathname;
      const CURIOID_ACTIVE_RELEASE_KEY = `curioid:active-release:${CURIOID_RELEASE_SCOPE}:v2`;
      const CURIOID_UPDATE_PROMPT_KEY = `curioid:update-prompt:${CURIOID_RELEASE_SCOPE}:v2`;
      // v0.1.NNN replaced the historical v1.NNN numbering. Keep a separate
      // compatibility channel so old tabs receive a monotonically newer v1 tag,
      // while current tabs never mistake that legacy tag for a newer release.
      const CURIOID_LEGACY_ACTIVE_RELEASE_KEY = `curioid:active-release:${CURIOID_RELEASE_SCOPE}:v1`;
      const CURIOID_LEGACY_RELEASE_CHANNEL = 'curioid:release-coordination:v1';
      const currentRelease = readCurioidFooterRelease();
      // Prompt ownership is a recoverable per-tab lease, not a permanent localStorage flag.
      // Expired claims can be taken over after a tab crashes; dismissal/pagehide releases
      // a live claim immediately. The service-worker's separate multi-tab activation
      // guard remains authoritative and is not weakened by this UI coordination.
      const CURIOID_UPDATE_PROMPT_LEASE_MS = 45000;
      const CURIOID_UPDATE_PROMPT_RENEW_MS = 15000;
      const CURIOID_UPDATE_PROMPT_RETRY_MS = 5000;
      const CURIOID_UPDATE_PROMPT_OWNER = (() => {
        try {
          const bytes = new Uint8Array(16);
          crypto.getRandomValues(bytes);
          return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
        } catch (_) {
          return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 18);
        }
      })();
      let updatePromptLeaseTimer = 0;
      let updatePromptLeaseTarget = '';
      let updatePromptLeaseOwned = false;
      const readUpdatePromptLease = rawValue => {
        let raw = rawValue;
        if (rawValue === undefined) {
          try { raw = localStorage.getItem(CURIOID_UPDATE_PROMPT_KEY); }
          catch (_) { return null; }
        }
        if (!raw) return null;
        try {
          const lease = JSON.parse(raw);
          if (lease && typeof lease === 'object' &&
              isValidCurioidRelease(lease.target) &&
              typeof lease.owner === 'string' &&
              Number.isFinite(lease.expiresAt)) return lease;
        } catch (_) {
          // Older candidate builds stored only the release string. Treat it as
          // ownerless/expired so it cannot permanently block the new lease format.
          if (isValidCurioidRelease(raw)) return { target: raw, owner: 'legacy', expiresAt: 0 };
        }
        return null;
      };
      const stopUpdatePromptLeaseTimer = () => {
        if (updatePromptLeaseTimer) window.clearInterval(updatePromptLeaseTimer);
        updatePromptLeaseTimer = 0;
      };
      const loseUpdatePromptLease = () => {
        stopUpdatePromptLeaseTimer();
        updatePromptLeaseOwned = false;
        updatePromptLeaseTarget = '';
        window.dispatchEvent(new CustomEvent('curioid:update-prompt-claim-lost'));
      };
      const renewUpdatePromptLease = () => {
        if (!updatePromptLeaseOwned || !updatePromptLeaseTarget) return;
        try {
          const current = readUpdatePromptLease();
          if (!current || current.owner !== CURIOID_UPDATE_PROMPT_OWNER ||
              current.target !== updatePromptLeaseTarget) {
            loseUpdatePromptLease();
            return;
          }
          localStorage.setItem(CURIOID_UPDATE_PROMPT_KEY, JSON.stringify({
            target: updatePromptLeaseTarget,
            owner: CURIOID_UPDATE_PROMPT_OWNER,
            expiresAt: Date.now() + CURIOID_UPDATE_PROMPT_LEASE_MS
          }));
          const confirmed = readUpdatePromptLease();
          if (!confirmed || confirmed.owner !== CURIOID_UPDATE_PROMPT_OWNER ||
              confirmed.target !== updatePromptLeaseTarget) loseUpdatePromptLease();
        } catch (_) { loseUpdatePromptLease(); }
      };
      const startUpdatePromptLease = target => {
        stopUpdatePromptLeaseTimer();
        updatePromptLeaseOwned = true;
        updatePromptLeaseTarget = target;
        updatePromptLeaseTimer = window.setInterval(renewUpdatePromptLease, CURIOID_UPDATE_PROMPT_RENEW_MS);
      };
      const releaseUpdatePromptClaim = targetRelease => {
        const target = String(targetRelease || updatePromptLeaseTarget || '').slice(0, 24);
        stopUpdatePromptLeaseTimer();
        const current = readUpdatePromptLease();
        const ownsCurrent = updatePromptLeaseOwned && current?.owner === CURIOID_UPDATE_PROMPT_OWNER &&
          (!target || current.target === target);
        updatePromptLeaseOwned = false;
        updatePromptLeaseTarget = '';
        if (!ownsCurrent) return false;
        try {
          localStorage.removeItem(CURIOID_UPDATE_PROMPT_KEY);
          return true;
        } catch (_) { return false; }
      };
      window.addEventListener('storage', event => {
        if (event.key !== CURIOID_UPDATE_PROMPT_KEY || !updatePromptLeaseOwned) return;
        const next = readUpdatePromptLease(event.newValue);
        if (!next || next.owner !== CURIOID_UPDATE_PROMPT_OWNER ||
            next.target !== updatePromptLeaseTarget) loseUpdatePromptLease();
      });
      window.addEventListener('pagehide', event => {
        if (stalePromptRetryTimer) window.clearTimeout(stalePromptRetryTimer);
        stalePromptRetryTimer = 0;
        if (event.persisted) {
          // A BFCache page may resume with its prompt still visible. Let the lease
          // expire while frozen; pageshow will verify ownership before renewing it.
          stopUpdatePromptLeaseTimer();
          return;
        }
        releaseUpdatePromptClaim();
      });
      window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        if (updatePromptLeaseOwned && updatePromptLeaseTarget) {
          const target = updatePromptLeaseTarget;
          renewUpdatePromptLease();
          if (updatePromptLeaseOwned) startUpdatePromptLease(target);
        }
        if (staleRelease && !staleOverlay && !document.querySelector('[data-curioid-update-prompt]')) {
          freezeForNewerRelease(staleRelease);
        }
      });
      const claimUpdatePrompt = async targetRelease => {
        const target = String(targetRelease || '').slice(0, 24);
        if (!isValidCurioidRelease(target) || compareReleaseTags(target, currentRelease) <= 0) return false;
        const claim = () => {
          try {
            const previous = readUpdatePromptLease();
            const now = Date.now();
            if (previous && previous.owner !== CURIOID_UPDATE_PROMPT_OWNER &&
                previous.expiresAt > now && compareReleaseTags(previous.target, target) >= 0) return false;
            localStorage.setItem(CURIOID_UPDATE_PROMPT_KEY, JSON.stringify({
              target,
              owner: CURIOID_UPDATE_PROMPT_OWNER,
              expiresAt: now + CURIOID_UPDATE_PROMPT_LEASE_MS
            }));
            const confirmed = readUpdatePromptLease();
            const won = confirmed?.owner === CURIOID_UPDATE_PROMPT_OWNER && confirmed.target === target;
            if (won) startUpdatePromptLease(target);
            return won;
          } catch (_) { return false; }
        };
        // Web Locks give atomic cross-tab arbitration when available. The jittered
        // storage fallback rechecks and verifies its write in browsers without locks.
        if (navigator.locks && typeof navigator.locks.request === 'function') {
          try {
            return await navigator.locks.request(CURIOID_UPDATE_PROMPT_KEY + ':claim', { mode: 'exclusive' }, claim);
          } catch (_) {}
        }
        await new Promise(resolve => window.setTimeout(resolve, 25 + Math.floor(Math.random() * 76)));
        return claim();
      };
      if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
        window.__CURIOID_UPDATE_PROMPT_TEST__ = Object.freeze({
          claim: claimUpdatePrompt,
          release: releaseUpdatePromptClaim,
          read: () => readUpdatePromptLease(),
          expire: () => {
            const current = readUpdatePromptLease();
            if (!current || current.owner !== CURIOID_UPDATE_PROMPT_OWNER) return false;
            localStorage.setItem(CURIOID_UPDATE_PROMPT_KEY, JSON.stringify({ ...current, expiresAt: 0 }));
            return true;
          }
        });
      }
      const CURIOID_RELEASE_CHANNEL = 'curioid:release-coordination:v2';
      let staleRelease = '', staleOverlay = null, releaseChannel = null, legacyReleaseChannel = null, staleMutationGuardInstalled = false, stalePromptRetryTimer = 0;
      const compareReleaseTags = (left, right) => {
        const parse = value => {
          const match = /^v(\d+)\.(\d+)(?:\.(\d+))?$/.exec(String(value || ''));
          if (!match) return null;
          const major = Number(match[1]), minor = Number(match[2]), patch = Number(match[3] || 0);
          if (![major, minor, patch].every(Number.isSafeInteger)) return null;
          // The v0.1.NNN sequence is a new release epoch, later than every
          // historical v1.NNN tag regardless of their numeric major component.
          return major === 0 && minor === 1 && match[3] !== undefined
            ? [2, patch, 0]
            : [1, major, minor, patch];
        };
        const a = parse(left), b = parse(right);
        if (!a || !b) return 0;
        const width = Math.max(a.length, b.length);
        for (let i = 0; i < width; i++) {
          const av = a[i] || 0, bv = b[i] || 0;
          if (av !== bv) return av > bv ? 1 : -1;
        }
        return 0;
      };
      const toLegacyReleaseTag = release => {
        const match = /^v0\.1\.(\d+)$/.exec(String(release || ''));
        if (!match) return null;
        const build = Number(match[1]);
        if (!Number.isSafeInteger(build) || build < 117) return null;
        return `v1.${build - 116}`;
      };
      const freezeForNewerRelease = announcedRelease => {
        const nextRelease = String(announcedRelease || '').slice(0, 24);
        if (!isValidCurioidRelease(nextRelease) || compareReleaseTags(nextRelease, currentRelease) <= 0) return;
        if (staleRelease && compareReleaseTags(nextRelease, staleRelease) <= 0 &&
            (staleOverlay || document.querySelector('[data-curioid-update-prompt]'))) return;
        const alreadyFrozen = Boolean(staleRelease);
        staleRelease = nextRelease;
        if (alreadyFrozen) {
          const latestDetail = staleOverlay?.querySelector('[data-curioid-stale-release-detail]');
          if (latestDetail) latestDetail.textContent = 'This tab loaded ' + currentRelease + ', but the newest available release is ' + staleRelease + '. Editing remains paused until this tab updates. Your browser storage has not been cleared.';
          const latestNote = staleOverlay?.querySelector('[data-curioid-stale-release-note]');
          if (latestNote) latestNote.textContent = 'This tab will update automatically when it is the only open CURIOID tab and the browser is online. Saved browser data is preserved; unsaved changes held only in memory may be lost.';
          const existingPrompt = document.querySelector('[data-curioid-update-prompt]');
          if (existingPrompt) {
            const existingHeading = existingPrompt.querySelector('b');
            const existingDetail = existingPrompt.querySelector('small');
            if (existingHeading) existingHeading.textContent = 'CURIOID update ' + staleRelease + ' ready';
            if (existingDetail) existingDetail.textContent = 'The newest release is ready. This older tab is paused and will update automatically when it is safe to do so.';
            void claimUpdatePrompt(staleRelease);
            return;
          }
          if (staleOverlay) {
            void claimUpdatePrompt(staleRelease);
            return;
          }
        }
        // Stop resources owned by active project scopes only once. If a previous
        // owner lease expired or its tab closed before creating the notice, the
        // frozen page retries the claim without disposing its project scopes twice.
        let disposedProjectScopes = Number(window.__CURIOID_STALE_RELEASE?.disposedProjectScopes) || 0;
        if (!alreadyFrozen) {
          try {
            disposedProjectScopes = Number(window.CurioidRuntimeSupervisor?.disposeAll?.('stale-release')) || 0;
          } catch (_) { disposedProjectScopes = 0; }
          try {
            window.dispatchEvent(new CustomEvent('curioid:stale-release', {
              detail: Object.freeze({ loaded: currentRelease, current: staleRelease, disposedProjectScopes })
            }));
          } catch (_) {}
        }
        window.__CURIOID_STALE_RELEASE = Object.freeze({
          loaded: currentRelease, current: staleRelease, disposedProjectScopes
        });
        document.documentElement.classList.add('curioid-stale-release');
        // Both discovery paths reuse one notice if a service-worker banner is already visible.
        const existingUpdatePrompt = document.querySelector('[data-curioid-update-prompt]');
        if (existingUpdatePrompt) {
          const existingHeading = existingUpdatePrompt.querySelector('b');
          const existingDetail = existingUpdatePrompt.querySelector('small');
          if (existingHeading) existingHeading.textContent = 'CURIOID update ' + staleRelease + ' ready';
          if (existingDetail) existingDetail.textContent = 'The newest release is ready. This older tab is paused and will update automatically when it is safe to do so.';
        } else {
        // One tab owns the update dialog for this release. Other stale tabs freeze quietly.
        void claimUpdatePrompt(staleRelease).then(claimed => {
          if (!claimed) {
            // A different live tab owns the notice. Retry so an expired/crashed
            // owner cannot leave this frozen tab without an update prompt.
            if (!stalePromptRetryTimer) {
              stalePromptRetryTimer = window.setTimeout(() => {
                stalePromptRetryTimer = 0;
                if (staleRelease && !staleOverlay && !document.querySelector('[data-curioid-update-prompt]')) {
                  freezeForNewerRelease(staleRelease);
                }
              }, CURIOID_UPDATE_PROMPT_RETRY_MS);
            }
            return;
          }
          if (stalePromptRetryTimer) { window.clearTimeout(stalePromptRetryTimer); stalePromptRetryTimer = 0; }
          if (staleOverlay || !document.body) {
            releaseUpdatePromptClaim(staleRelease);
            return;
          }
          const style = document.createElement('style');
          style.textContent = '.curioid-stale-release-overlay{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:rgba(7,9,14,.94);color:#f5f5f5;font:15px/1.6 system-ui,sans-serif}.curioid-stale-release-card{width:min(100%,520px);padding:24px;border:1px solid #6f7d8c;border-radius:12px;background:#171c25;box-shadow:0 20px 70px #0009}.curioid-stale-release-card h1{margin:0 0 12px;font-size:22px}.curioid-stale-release-card p{margin:8px 0 18px}.curioid-stale-release-card button{padding:10px 16px;border:1px solid #aeb9c6;border-radius:7px;background:#e8edf2;color:#111;font:700 14px system-ui;cursor:pointer}';
          const card = document.createElement('section');
          card.className = 'curioid-stale-release-card';
          card.setAttribute('role', 'alertdialog');
          card.setAttribute('aria-modal', 'true');
          card.setAttribute('aria-labelledby', 'curioid-stale-release-title');
          const heading = document.createElement('h1');
          heading.id = 'curioid-stale-release-title';
          heading.textContent = 'This CURIOID tab is out of date';
          const detail = document.createElement('p');
          detail.dataset.curioidStaleReleaseDetail = 'true';
          detail.textContent = 'This tab loaded ' + currentRelease + ', but the newest available release is ' + staleRelease + '. Editing is paused to prevent older code from overwriting data handled by the newer release. Your browser storage has not been cleared.';
          const note = document.createElement('p');
          note.id = 'curioid-stale-release-note';
          note.dataset.curioidStaleReleaseNote = 'true';
          note.textContent = 'Tracked project resources have been stopped (' + disposedProjectScopes + ' active project scope' + (disposedProjectScopes === 1 ? '' : 's') + '). This tab will update automatically when it is the only open CURIOID tab and the browser is online. Saved browser data is preserved; unsaved changes held only in memory may be lost.';
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = 'Check now';
          button.setAttribute('aria-describedby', note.id);
          let staleUpdateRunning = false;
          let staleUpdateReloading = false;
          let staleUpdateRetryTimer = 0;
          const scheduleStaleUpdateRetry = (delay = 5000) => {
            if (staleUpdateRetryTimer || staleUpdateReloading) return;
            staleUpdateRetryTimer = window.setTimeout(() => {
              staleUpdateRetryTimer = 0;
              void attemptStaleReleaseUpdate();
            }, delay);
          };
          const attemptStaleReleaseUpdate = async () => {
            if (staleUpdateRunning || staleUpdateReloading) return;
            if (navigator.onLine === false || document.visibilityState === 'hidden') {
              note.textContent = 'The update will resume automatically when this tab is visible and the browser is online. Close other CURIOID tabs so the newest release can activate safely.';
              button.disabled = false;
              button.textContent = 'Check now';
              scheduleStaleUpdateRetry(5000);
              return;
            }
            staleUpdateRunning = true;
            button.disabled = true;
            button.textContent = 'Updating automatically…';
            note.textContent = 'Checking the newest release and every registered CURIOID offline shell. This tab will reload when the update is safe.';
            try {
              const updater = window.CurioidServiceWorkerUpdater;
              if (!updater || typeof updater.refreshAll !== 'function') throw new Error('The update coordinator is not ready yet.');
              const result = await updater.refreshAll({ targetRelease: staleRelease, timeoutMs: 18000, requireWaiting: false, activateWaiting: true });
              if (result?.activated || result?.waiting === false) {
                staleUpdateReloading = true;
                button.textContent = 'Reloading…';
                note.textContent = 'The newest CURIOID release is active. Reloading this tab now.';
                window.setTimeout(() => window.location.reload(), 180);
                return;
              }
              note.textContent = 'The update is waiting for other CURIOID tabs to close. This tab will retry automatically.';
              button.disabled = false;
              button.textContent = 'Check now';
              scheduleStaleUpdateRetry(5000);
            } catch (error) {
              note.textContent = String(error?.message || error).slice(0, 360) + ' The tab will retry automatically.';
              button.disabled = false;
              button.textContent = 'Check now';
              scheduleStaleUpdateRetry(5000);
            } finally {
              staleUpdateRunning = false;
            }
          };
          button.addEventListener('click', () => {
            if (staleUpdateRetryTimer) { window.clearTimeout(staleUpdateRetryTimer); staleUpdateRetryTimer = 0; }
            void attemptStaleReleaseUpdate();
          });
          window.addEventListener('pagehide', () => {
            if (staleUpdateRetryTimer) window.clearTimeout(staleUpdateRetryTimer);
          }, { once: true });
          const retryStaleUpdateWhenReady = () => {
            if (!staleRelease || staleUpdateReloading) return;
            if (staleUpdateRetryTimer) { window.clearTimeout(staleUpdateRetryTimer); staleUpdateRetryTimer = 0; }
            scheduleStaleUpdateRetry(900);
          };
          window.addEventListener('focus', retryStaleUpdateWhenReady);
          window.addEventListener('online', retryStaleUpdateWhenReady);
          window.addEventListener('pageshow', retryStaleUpdateWhenReady);
          document.addEventListener('visibilitychange', retryStaleUpdateWhenReady);
          card.append(heading, detail, note, button);
          staleOverlay = document.createElement('div');
          staleOverlay.className = 'curioid-stale-release-overlay';
          staleOverlay.appendChild(card);
          document.head.appendChild(style);
          document.body.appendChild(staleOverlay);
          button.focus();
          scheduleStaleUpdateRetry(8000);
        });
        }
        if (!staleMutationGuardInstalled) {
          const blockStaleMutation = event => {
            if (staleOverlay?.contains(event.target) || event.target?.closest?.('[data-curioid-update-prompt]')) return;
            event.preventDefault();
            event.stopImmediatePropagation();
          };
          document.addEventListener('click', blockStaleMutation, true);
          document.addEventListener('pointerdown', blockStaleMutation, true);
          document.addEventListener('pointerup', blockStaleMutation, true);
          document.addEventListener('submit', blockStaleMutation, true);
          document.addEventListener('beforeinput', blockStaleMutation, true);
          document.addEventListener('input', blockStaleMutation, true);
          document.addEventListener('change', blockStaleMutation, true);
          document.addEventListener('drop', blockStaleMutation, true);
          document.addEventListener('keydown', event => {
            if (event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r')) return;
            blockStaleMutation(event);
          }, true);
          staleMutationGuardInstalled = true;
        }
      };
      const connectReleaseChannel = () => {
        if (typeof BroadcastChannel !== 'function') return;
        if (!releaseChannel) {
          try {
            releaseChannel = new BroadcastChannel(CURIOID_RELEASE_CHANNEL);
            releaseChannel.addEventListener('message', event => {
              if (event.data?.type === 'release-active' && event.data.scope === CURIOID_RELEASE_SCOPE && compareReleaseTags(event.data.release, currentRelease) > 0) freezeForNewerRelease(event.data.release);
            });
          } catch (_) { releaseChannel = null; }
        }
        if (!legacyReleaseChannel) {
          try { legacyReleaseChannel = new BroadcastChannel(CURIOID_LEGACY_RELEASE_CHANNEL); }
          catch (_) { legacyReleaseChannel = null; }
        }
      };
      const announceCurrentRelease = () => {
        connectReleaseChannel();
        let stored = null;
        try { stored = localStorage.getItem(CURIOID_ACTIVE_RELEASE_KEY); } catch (_) {}
        if (compareReleaseTags(stored, currentRelease) > 0) { freezeForNewerRelease(stored); return; }
        if (stored !== currentRelease && compareReleaseTags(currentRelease, stored) >= 0) {
          try { localStorage.setItem(CURIOID_ACTIVE_RELEASE_KEY, currentRelease); } catch (_) {}
        }
        try { releaseChannel?.postMessage({ type: 'release-active', scope: CURIOID_RELEASE_SCOPE, release: currentRelease }); } catch (_) {}
        // Older v1.NNN tabs cannot understand v0.1.NNN ordering. Announce the
        // equivalent next legacy tag on their old key/channel so they freeze
        // and offer a reload instead of continuing to mutate shared browser data.
        const legacyRelease = toLegacyReleaseTag(currentRelease);
        if (legacyRelease) {
          try { localStorage.setItem(CURIOID_LEGACY_ACTIVE_RELEASE_KEY, legacyRelease); } catch (_) {}
          try { legacyReleaseChannel?.postMessage({ type: 'release-active', scope: CURIOID_RELEASE_SCOPE, release: legacyRelease }); } catch (_) {}
        }
      };
      const onReleaseStorage = event => {
        if (event.key !== CURIOID_ACTIVE_RELEASE_KEY || !event.newValue) return;
        if (compareReleaseTags(event.newValue, currentRelease) > 0) freezeForNewerRelease(event.newValue);
        else if (compareReleaseTags(currentRelease, event.newValue) > 0) announceCurrentRelease();
      };
      window.addEventListener('storage', onReleaseStorage);
      window.addEventListener('focus', announceCurrentRelease);
      window.addEventListener('pageshow', announceCurrentRelease);
      connectReleaseChannel();
      window.addEventListener('pagehide', () => { try { releaseChannel?.close(); } catch (_) {} try { legacyReleaseChannel?.close(); } catch (_) {} releaseChannel = null; legacyReleaseChannel = null; });
      announceCurrentRelease();

      const scrollBehavior = () => document.documentElement.classList.contains("motion-reduced") ? "auto" : "smooth";
      // Open projects are portalled outside content-visibility sections into one
      // viewport layer. This prevents fixed-position containment bugs and gives
      // every app the same responsive fullscreen workspace.
      const curioidAppLayer = document.createElement('div');
      curioidAppLayer.id = 'curioid-app-layer';
      curioidAppLayer.hidden = true;
      curioidAppLayer.setAttribute('aria-label','Fullscreen project workspace');
      const curioidAppSwitcher = document.createElement('nav');
      curioidAppSwitcher.className = 'curioid-app-switcher';
      curioidAppSwitcher.setAttribute('aria-label','Switch between open experiences');
      curioidAppSwitcher.setAttribute('role','tablist');
      curioidAppLayer.appendChild(curioidAppSwitcher);
      document.body.appendChild(curioidAppLayer);
      // Native OS roots live inside content-visibility/contained catalogue sections.
      // Their z-index cannot escape those ancestors, so mount the real room in a
      // separate body-level overlay. Keep this layer free of transform/filter/
      // backdrop-filter so fixed OS windows remain viewport-relative.
      const curioidOsLayer = document.createElement('div');
      curioidOsLayer.id = 'curioid-os-layer';
      curioidOsLayer.style.cssText = 'position:fixed;inset:0;z-index:2147482000;display:none;background:rgba(7,8,11,.88);overflow:hidden;pointer-events:auto;overscroll-behavior:none;';
      curioidOsLayer.setAttribute('aria-label','Native operating system workspace');
      curioidOsLayer.setAttribute('aria-hidden','true');
      document.body.appendChild(curioidOsLayer);
      let curioidActiveRoomId = '';
      let curioidSavedPageScroll = 0;
      let curioidRoomStackSequence = 0;
      function curioidOpenRooms() { return [...document.querySelectorAll('.room-window.open[data-room]')].filter(room => ROOM_INFO[room.dataset.room]?.category !== 'operating-systems'); }
      function curioidHasNativeOperatingSystemOpen() {
        return [...document.querySelectorAll('.room-window.open[data-room]')].some(room => ROOM_INFO[room.dataset.room]?.category === 'operating-systems');
      }
      function curioidActivateRoom(room) {
        if (!room || !room.classList.contains('open')) return;
        curioidActiveRoomId = room.dataset.room || '';
        for (const item of curioidOpenRooms()) {          const active = item === room;
          item.classList.toggle('curioid-app-active',active);
          item.setAttribute('aria-hidden',String(!active));
          if (active) item.style.zIndex = String(++curioidRoomStackSequence);
        }
        curioidRenderAppSwitcher();
        const heading = room.querySelector('.room-heading');
        if (heading && document.activeElement?.closest?.('#curioid-app-layer')) heading.focus({preventScroll:true});
      }
      function curioidRenderAppSwitcher() {
        const rooms = curioidOpenRooms();
        const nativeOsOpen = curioidHasNativeOperatingSystemOpen();
        // Never strand catalogue apps in a layer hidden behind a native OS.
        // Restore their original DOM positions while any native OS is open;
        // portal them back only after the OS closes.
        if (nativeOsOpen) {
          for (const room of rooms) if (room.dataset.curioidPortalled === 'true') curioidRestoreRoom(room);
        } else {
          for (const room of rooms) if (room.parentElement !== curioidAppLayer) curioidPortalRoom(room);
        }
        curioidAppLayer.hidden = rooms.length === 0 || nativeOsOpen;
        document.documentElement.classList.toggle('curioid-app-open',rooms.length>0 && !nativeOsOpen);
        document.body.classList.toggle('curioid-app-open',rooms.length>0 && !nativeOsOpen);
        if (!rooms.length) {
          curioidActiveRoomId = '';
          curioidAppSwitcher.replaceChildren();
          window.scrollTo({top:curioidSavedPageScroll,behavior:'auto'});
          return;
        }
        if (!curioidActiveRoomId || !rooms.some(room=>room.dataset.room===curioidActiveRoomId)) curioidActiveRoomId = rooms[rooms.length-1].dataset.room;
        const fragment = document.createDocumentFragment();
        const label = document.createElement('span');
        label.className = 'curioid-app-switcher-label';
        label.textContent = rooms.length > 1 ? 'OPEN APPS' : 'CURIOID / APP';
        fragment.appendChild(label);
        for (const room of rooms) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.curioidAppSelect = room.dataset.room;
          button.id = `curioid-app-tab-${String(room.dataset.room||'app').replace(/[^a-z0-9_-]/gi,'-')}`;
          button.setAttribute('role','tab');
          const active = room.dataset.room === curioidActiveRoomId;
          button.setAttribute('aria-selected',String(active));
          button.setAttribute('aria-pressed',String(active));
          room.setAttribute('role','tabpanel');
          room.setAttribute('aria-labelledby',button.id);
          button.setAttribute('aria-controls',room.id);
          button.textContent = room.querySelector('.room-name')?.textContent?.trim() || room.dataset.room;
          button.title = `Show ${button.textContent}`;
          fragment.appendChild(button);
        }
        curioidAppSwitcher.replaceChildren(fragment);
        if (nativeOsOpen) return;
      }
      curioidAppSwitcher.addEventListener('click',event=>{
        const button=event.target.closest('[data-curioid-app-select]');
        if(!button)return;
        const room=document.getElementById(`room-${button.dataset.curioidAppSelect}`);
        if(room)curioidActivateRoom(room);
      });
      function curioidPortalRoom(room) {
        if (!room || curioidHasNativeOperatingSystemOpen() || ROOM_INFO[room.dataset.room]?.category === 'operating-systems' || room.parentElement === curioidAppLayer) return;
        if (!room._curioidPortalOrigin) room._curioidPortalOrigin={parent:room.parentNode,next:room.nextSibling};
        if (!document.body.classList.contains('curioid-app-open')) curioidSavedPageScroll=window.scrollY||window.pageYOffset||0;
        curioidAppLayer.appendChild(room);
        room.classList.add('curioid-fullscreen-window');
        room.dataset.curioidPortalled='true';
      }
      function curioidPortalNativeOsRoom(room) {
        if (!room || room.parentElement === curioidOsLayer) return;
        if (!room._curioidPortalOrigin) room._curioidPortalOrigin={parent:room.parentNode,next:room.nextSibling};
        curioidOsLayer.style.display = 'block';
        curioidOsLayer.setAttribute('aria-hidden','false');
        curioidOsLayer.appendChild(room);
        // Multiple native OS rooms may stay open in the overlay. Raise the newly
        // opened room above older fixed OS windows, including legacy !important rules.
        room.style.setProperty('z-index',String(++curioidRoomStackSequence),'important');
        room.classList.add('curioid-native-os-portalled');
        room.dataset.curioidPortalled='true';
      }
      function curioidRestoreRoom(room) {
        const wasNativeOsPortalled = room.parentElement === curioidOsLayer || room.classList.contains('curioid-native-os-portalled');
        room.classList.remove('curioid-fullscreen-window','curioid-app-active','curioid-native-os-portalled');
        room.removeAttribute('aria-hidden');
        room.removeAttribute('role');
        room.removeAttribute('aria-labelledby');
        room.style.removeProperty('z-index');
        if(room.dataset.curioidPortalled==='true'){
          const origin=room._curioidPortalOrigin;
          if(origin?.parent?.isConnected){
            const before=origin.next?.parentNode===origin.parent?origin.next:null;
            origin.parent.insertBefore(room,before);
          }
          delete room._curioidPortalOrigin;
          delete room.dataset.curioidPortalled;
        }
        if (wasNativeOsPortalled && !curioidOsLayer.querySelector('.room-window.open[data-room]')) {
          curioidOsLayer.style.display = 'none';
          curioidOsLayer.setAttribute('aria-hidden','true');
        }
      }
      const CATEGORIES = [
        { id: "operating-systems", title: "Digital Worlds", kicker: "00 / CREATIVE ENVIRONMENTS", description: "One nostalgic retro computer, one hosted desktop builder and a set of focused creative studios and workspaces. Open the experience that fits what you want to do.", featured: ["dead-interface", "hypnograft"], rooms: ["dead-interface", "food-alchemy", "echonoise-os", "umbra-os", "aether-os", "aura-synthesis", "hypnograft", "sandbox-os"] },
        { id: "strange-archives", title: "Stories", kicker: "01 / THE UNUSUAL", description: "Unusual archives, impossible objects and fragments from other timelines.", featured: ["museum-almost", "unbuilt-tomorrow"], rooms: ["museum-almost", "unbuilt-tomorrow", "missing-minutes", "unreturned-doors", "atlas-unclaimed"] },
        { id: "web-experiments", title: "Web Experiments", kicker: "02 / INTERACTIVE", description: "Curious machines, strange physics and interactive systems that are best explored on their own.", featured: ["kineta-hyperion", "gravity-garden"], rooms: ["kineta-hyperion", "oddity-lab", "gravity-garden", "impossible-objects", "dream-index", "pendulum-choir"] },
        { id: "tiny-games", title: "Games", kicker: "03 / PLAY", description: "Board, card, arcade, puzzle, word, co-op and experimental games, from quick rounds to deeper sessions.", featured: ["duo", "spark-palace"], crossListed: ["chroma-loom"], rooms: ["duo", "spark-palace", "curioids", "pocket-universe", "one-button-ritual", "last-corridor", "borrowed-gravity", "room-remembers", "unreliable-lift", "moth-census"] },
        { id: "digital-art", title: "Digital Art", kicker: "04 / MAKE", description: "Image-making, generative art, motion graphics and video editing, from still compositions to moving stories.", featured: ["chroma-loom", "faultline-portrait"], crossListed: ["espen-pro"], rooms: ["chroma-loom", "chromatic-fossils", "organic-errors", "faultline-portrait", "velvet-weather", "motion-residue", "negative-space"] },
        { id: "sound-motion", title: "Music & Audio", kicker: "05 / LISTEN", description: "A small set of instruments and sound experiences, with related ambient tools gathered in Sound Garden.", featured: ["dark-looper", "frequency-garden"], rooms: ["dark-looper", "frequency-garden"] },
        { id: "creative-tools", title: "Creative Workspaces", kicker: "06 / MAKE SOMETHING", description: "Focused studios for color, image-making, video, motion, composition and practical creative work.", featured: ["color-alchemist", "layout-composer", "espen-pro"], rooms: ["vanta-deck", "devtoys", "color-alchemist", "idea-tumbler", "texture-press", "sprite-sheet-studio", "vector-mark-studio", "layout-composer", "contact-sheet", "espen-pro"] }
      ];


      // Retired standalone cards now resolve into focused workspaces. Their stable
      // module IDs, storage keys and exports remain intact for saved data and links.
      const WORKSPACE_APP_ALIASES = Object.freeze({
        "palette-extractor": Object.freeze({ parentId: "color-alchemist", modeId: "palette-extractor" }),
        "gradient-atlas": Object.freeze({ parentId: "color-alchemist", modeId: "gradient-atlas" }),
        "type-foundry": Object.freeze({ parentId: "layout-composer", modeId: "type-foundry" }),
        "poster-press": Object.freeze({ parentId: "layout-composer", modeId: "poster-press" }),
        "shape-composer": Object.freeze({ parentId: "vector-mark-studio", modeId: "shape-composer" }),
        "icon-set-studio": Object.freeze({ parentId: "vector-mark-studio", modeId: "icon-set-studio" }),
        "strata-loom": Object.freeze({ parentId: "texture-press", modeId: "strata-loom" }),
        "pattern-engine": Object.freeze({ parentId: "texture-press", modeId: "pattern-engine" }),
        "afterimage-studio": Object.freeze({ parentId: "texture-press", modeId: "afterimage-studio" }),
        "pixel-sort-lab": Object.freeze({ parentId: "texture-press", modeId: "pixel-sort-lab" }),
        "print-room": Object.freeze({ parentId: "texture-press", modeId: "print-room" }),
        "pixel-weather": Object.freeze({ parentId: "velvet-weather", modeId: "pixel-weather" }),
        "listening-room": Object.freeze({ parentId: "frequency-garden", modeId: "listening-room" }),
        "orbit-choir": Object.freeze({ parentId: "frequency-garden", modeId: "orbit-choir" }),
        "tide-signal": Object.freeze({ parentId: "frequency-garden", modeId: "tide-signal" })
      });

      const ROOM_INFO = {
        "chroma-loom": { title: "Chroma Loom", mark: "00", icon: "✺", description: "A tactical colour-flood game with procedural woven patterns, special tiles and exportable artwork", copy: "Expand a living colour field with limited moves. Choose palettes and weave styles, discover prism and anchor tiles, and export your completed pattern as a PNG. Runs locally in an isolated game frame.", category: "digital-art" },
        "hypnograft": { title: "HYPNOGRAFT", mark: "07", icon: "✧", description: "A specialist creative-development studio for turning research, visual work, sound and production into coherent projects", copy: "HYPNOGRAFT is a project-centred creative studio for shaping ideas into structured concepts, research plans, prototypes and production-ready work. Its Project Map connects ideas, decisions, experiments and deliverables. Through CURIOID’s native Kernel and Exchange, it can receive selected project artifacts as safe copies and keep metadata-only references to work created in other studios and workspaces. Each source experience retains its own tools, data and identity.", category: "operating-systems" },
        "sandbox-os": { title: "Sandbox", mark: "08", icon: "✳", description: "A configurable desktop builder and app hub hosted inside Doors98", copy: "Sandbox is the configurable workspace hosted inside Doors98, not a second operating system. Start with a blank desktop or a starter recipe, add modules one by one, create private tools, and switch between Basic, Advanced and Hybrid layouts. Your packages and data stay in this browser. Open the workshop to build, test, save, export and manage your personal environment.", category: "operating-systems" },
        "aether-os": { title: "Aether", mark: "06", icon: "✧", description: "A calm workspace to collect notes, links and files, then connect ideas into a visual map", copy: "Start with something practical: save a note, collect a useful link or add a file. Aether helps you connect related material, make a traceable brief from your own sources and see how ideas change over time. Its suggested connections are explainable prompts, not facts or claims of sentience. Work stays on this device; no cloud model or remote service is required.", category: "operating-systems" },
        "kineta-hyperion": { title: "KINETA // HYPERION", mark: "01", icon: "⚙", description: "Evolve creatures, play with ragdoll physics and master a wobbly walking challenge", copy: "A six-mode artificial-life laboratory: evolve creatures, manipulate ragdoll physics, master Stride Trial, design cellular automata, tune inter-species particle forces and intervene in a living micro-biosphere. Start with one creature, edit genetic and simulation rules, save champion DNA and experiment locally without an account or external engine.", category: "web-experiments" },
        "oddity-lab": { title: "Face Machine", mark: "02", icon: "◉", description: "Generate almost-human faces that feel quietly alive", copy: "Generate uncanny faces from adjustable visual rules. Change the expression, anatomy, eye arrangement, mouth and overall weirdness, then create new specimens, save variations in a local archive or export a face as an image.", category: "web-experiments" },
        "aura-synthesis": { title: "Aura Workbench", mark: "01", icon: "◈", description: "An uncanny creative office for planning projects, exploring procedures and shaping unusual ideas", copy: "Aura Workbench is a self-contained creative-production experience with fictional departments, unusual briefs and playful project rituals. Explore its visual, audio and language experiments; keep project notes, palettes, inbox references and release dossiers together. Its in-world meters are narrative elements, not real permissions, finances or behaviour tracking. Aura works only with records inside its own local workspace.", category: "operating-systems" },
        "gravity-garden": { title: "Gravity Garden", mark: "03", icon: "◌", description: "A rotating flower-planet system with a rare singularity", copy: "Build a miniature solar system, drag planets into place, change the speed and watch gravity pull their paths into unexpected orbits." },
        "pattern-engine": { title: "Pattern Engine", mark: "04", icon: "▦", description: "Repeating shapes, broken symmetry and visual noise", copy: "Create repeating geometry, broken symmetry and intricate visual systems. Change the rules, randomize the composition and export a clean image." },
        "impossible-objects": { title: "Impossible Objects", mark: "05", icon: "◇", description: "Objects that should not exist, but somehow do", copy: "Rotate and inspect impossible structures, change their perspective and discover where a convincing object stops making physical sense." },
        "pixel-weather": { title: "Pixel Weather", mark: "06", icon: "☼", description: "Tiny digital climates from places off the map", copy: "Generate miniature climates from imaginary places. Change the atmosphere, shift the weather and export a snapshot of the forecast." },
        "dream-index": { title: "Dream Index", mark: "07", icon: "✳", description: "A visual index of places that never existed", copy: "Explore invented locations, collect fragments and tune the scene with haze, drift and memory-grain controls." },

        "faultline-portrait": { title: "Faultline Portrait", mark: "05", icon: "◍", description: "Portraits assembled from misaligned pieces of memory", copy: "Build a fractured portrait from contour bands, displaced features and geological color layers. Push the face toward abstraction without losing its uneasy likeness, then export a high-resolution image." },
        "velvet-weather": { title: "Weather Studio", mark: "06", icon: "☁", description: "Two distinct ways to invent impossible climates: atmospheric landscapes and pixel forecasts", copy: "Create slow-moving skies and unfamiliar horizons in Velvet Weather, or switch to Pixel Weather for compact climates from imaginary places. Their visual styles stay distinct inside one atmospheric studio." },

        "umbra-os": { title: "UMBRA Studio", mark: "01", icon: "◐", description: "A focused image studio for layers, light, texture and expressive visual composition", copy: "UMBRA is a standalone visual studio. Bring in an image, work with layers and masks, paint, blend, add type, build textures and tune colour, then export your composition. Start with one clear task; the editor stays in this studio rather than hiding inside another desktop. Your work remains in this browser until you export it." },
        "espen-pro": { title: "Espen Pro", mark: "15", icon: "▶", description: "A local-first screen recorder, multi-track video editor and motion-graphics studio", copy: "Record your screen with optional microphone and camera, or import your own video, audio and images. Arrange multi-track footage, trim and split clips, add animated titles, captions, callouts and motion effects, then export video, WAV audio, SRT subtitles or still frames to UMBRA. Espen Pro opens in its own tab because screen and camera capture require a top-level page. Imported media and projects stay in this browser until you explicitly export them.", category: "creative-tools" },
        "chromatic-fossils": { title: "Chromatic Fossils", mark: "02", icon: "◈", description: "Color studies that look excavated from another world", copy: "Layered color fields, strange material studies and abstract compositions with the feeling of found objects. Build layered geological color compositions, adjust the strata and export an original digital artwork." },
        "organic-errors": { title: "Organic Errors", mark: "03", icon: "✣", description: "Beautiful accidents, warped forms and digital growths", copy: "Grow branching forms and cellular structures, mutate their patterns and export the moments when the system almost becomes something familiar." },
        "afterimage-studio": { title: "Afterimage Studio", mark: "04", icon: "▤", description: "Layered images, visual echoes and color ghosts", copy: "Load an image locally and create echoes, offsets, grain and color ghosts. Your source image stays in your browser." },

        "borrowed-gravity": { title: "Borrowed Gravity", mark: "04", icon: "↕", description: "A courier game where the floor keeps changing sides", copy: "Navigate a sealed test chamber by shifting gravity between the floor and ceiling. Collect every light fragment and reach the exit without touching the moving hazards." },
        "room-remembers": { title: "The Room Remembers", mark: "05", icon: "▦", description: "A memory game where the pattern changes its mind", copy: "Watch a sequence of rooms light up, then repeat it. The room grows longer each round, and a familiar tile may not mean the same thing twice." },

        "duo": { title: "DUO", mark: "00", icon: "🎮", description: "A 75-game collection for solo play, bots, same-screen sessions and optional online matches with friends", copy: "DUO brings 75 board, card, arcade, puzzle, word, co-op and party games into one playful library. Play offline, challenge a bot, share one screen or invite a friend online. Your settings, match history, replays and saved games stay private in this browser. Online networking is optional and is only loaded when you choose it.", category: "tiny-games" },
        "spark-palace": { title: "Spark Palace", mark: "01", icon: "✦", description: "A self-contained arcade of card, dice, wheel, scratch and cabinet games with its own free House Chips", copy: "Spark Palace is its own arcade world with an independent House Chips balance, separate from CURIOID's optional site Sparks. New visitors begin with free practice chips; a low-balance practice refill keeps the cabinets approachable. Its optional expedition, The Misfiled Floor, uses temporary Run Chits and Stability instead. House Chips are virtual practice points with no cash value: they cannot be bought, transferred, withdrawn or exchanged for prizes. Everything stays in this browser.", category: "tiny-games" },
        "curioids": { title: "Curioids: The Oddity League", mark: "00", icon: "✹", description: "A full-body creature battler, collection hunt and website-wide expedition", copy: "Recruit a team of strange full-body lifeforms, build synergies, level duplicates, buy food, and battle through escalating rounds. 100 secret activities are distributed across CURIOID: find the shaking eggs before they disappear to add permanent creatures to your collection. The arena shop only recruits for the current restartable run. All creature art, game logic and progress run locally in your browser.", category: "tiny-games" },
        "pocket-universe": { title: "Pocket Universe", mark: "01", icon: "◎", description: "A tiny playable world with its own rules", copy: "Pilot a tiny courier through a miniature gravitational field, collect nine light shards and reach the gate before your hull runs out." },
        "one-button-ritual": { title: "One-Button Ritual", mark: "02", icon: "◉", description: "A game controlled by one button and bad decisions", copy: "A precision timing game with moving targets. Later rounds require one press to align two opposite marks at the same time." },
        "last-corridor": { title: "The Last Corridor", mark: "03", icon: "⌁", description: "A strange little journey through one changing space", copy: "Navigate a corridor with three choices while a watcher slowly becomes clearer and closer. Repeating a decision changes how it follows you." },

        "listening-room": { title: "The Listening Room", mark: "04", icon: "◖", description: "A room that turns synthetic signals into moving architecture", copy: "Explore generated waveforms as an evolving visual instrument. The signal is created entirely inside CURIOID and never uses a microphone or external device." },
        "orbit-choir": { title: "Orbit Choir", mark: "05", icon: "◎", description: "Three voices circling the same note without agreeing", copy: "Build an evolving ambient chord from three orbiting oscillators. Change their paths, tuning and speed, then listen to the harmony almost settle." },

        "echonoise-os": { title: "Echonoise Studio", mark: "01", icon: "♫", description: "A sound-making world with five synthetic voices, lyric-born melodies and a phonetic songwriting lab", copy: "Build a sound world in Echonoise Studio. Program five choir voices across a 16-step sequencer, write lyrics and map them to a generated melody, explore 125,093 US-English headwords and 134,119 pronunciation variants in Lexicon Lab, scan stress and meter, reverse-search phonemes, discover rhyme and sound palettes, shape reflections with EchoWeave effects, and save sessions in your local Songbook." },
        "dark-looper": { title: "D4RK L00P3R", mark: "01", icon: "♫", description: "A dark, browser-native 16-step groove box with live synthesis and recording", copy: "Build a beat with twelve playable pads, shape a sixteen-step pattern, swap between more than thirty synthesized sounds, set the tempo from 40 to 200 BPM, overdub patterns and record a live performance for download. Sounds are generated on this device with the Web Audio API; no samples or music are uploaded." , category: "sound-motion" },
        "frequency-garden": { title: "Sound Garden", mark: "02", icon: "〰", description: "A shared home for four distinct ambient instruments and sound-responsive experiments", copy: "Explore living tone forms, synthetic signal architecture, orbiting oscillator voices and a slow radio-like soundscape. Each instrument keeps its own engine, character, controls and user-initiated audio start." },
        "motion-residue": { title: "Motion Residue", mark: "03", icon: "⌁", description: "Movement that leaves strange traces behind", copy: "Draw with a mouse, finger or pen. Build mirrored trails and motion echoes, then export the resulting composition." },

        "missing-minutes": { title: "The Office of Missing Minutes", mark: "04", icon: "◷", description: "A public records office for time that went missing", copy: "Search reports from people who lost small portions of their day. Claim a record, inspect the circumstances and see what the office has decided to call it." },
        "unreturned-doors": { title: "The Registry of Unreturned Doors", mark: "05", icon: "▯", description: "A building directory where some rooms are not on the plan", copy: "Inspect a directory of unusual doors, open their entries and discover the rooms behind them. The registry remembers which doors you have visited." },

        "museum-almost": { title: "Museum of Almost Real Things", mark: "02", icon: "▣", description: "A collection of objects with invented histories", copy: "Browse eight fictional artifacts with detailed acquisition records, object descriptions and notes from the collection staff." },
        "dead-interface": { title: "Doors98", mark: "01", icon: "▤", description: "A working late-1990s personal computer from a neighbouring timeline", copy: "Explore CURIOID’s one dedicated retro-computer environment: practical programs, miniature games, scientific instruments, saved keys, room-based storage and utilities that do not appear in the manual.", category: "operating-systems" },
        "unbuilt-tomorrow": { title: "Unbuilt Tomorrow", mark: "03", icon: "⌂", description: "Futures imagined, designed, then forgotten", copy: "Browse shelved proposals for transit, housing, civic design and domestic technology from futures that almost arrived." },

        "vanta-deck": { title: "VANTA DECK", mark: "01", icon: "⬡", description: "A private personal and system workbench for diagnostics, focus resets and everyday utilities", copy: "A compact control deck for browser and device diagnostics, display and keyboard checks, a private one-minute reset, breathing and countdown timers, text cleanup, links, encoding, JSON, hashes and password generation. Processing stays in this browser; it does not ask for accounts or send your input to a server.", category: "creative-tools" },
        "devtoys": { title: "GLITCHYARD", mark: "02", icon: "⌘", description: "A vivid local developer lab with 39 tools for formatting, conversion, inspection, testing and generation", copy: "A browser-native developer workbench for JSON, XML, SQL, YAML, URLs, HTTP headers, MIME types, HTTP status codes, encoding, hashing, regular expressions, text analysis, Unicode, mock data, reusable local transform recipes and more. GLITCHYARD processes your input locally in this tab and does not upload it.", category: "creative-tools" },
        "color-alchemist": { title: "Color Lab", mark: "02", icon: "◍", description: "A complete color workspace for harmonies, image palettes and expressive gradients", copy: "Build a color system in one place. Compose and lock harmonies, extract palettes locally from your images, check contrast, shape linear, radial or conic gradients, and export CSS, palette files or PNGs." },
        "type-foundry": { title: "Type Foundry", mark: "03", icon: "Aa", description: "A playground for letters, forms and tiny type tools", copy: "Create a typographic poster with editable phrases, type styles, layout, scale and distortion. Export the composition as PNG." },
        "idea-tumbler": { title: "Idea Tumbler", mark: "04", icon: "✳", description: "Shake unrelated ideas together and see what sticks", copy: "Combine subjects, formats and constraints into original project seeds. Save ideas locally or copy a concept to develop further." },
        "texture-press": { title: "Image Lab", mark: "05", icon: "▧", description: "One local image workspace for materials, patterns, distortion and print finishing", copy: "Generate textures and woven surfaces, create repeating patterns, make afterimage effects, sort pixels and prepare print treatments. Each mode retains its own specialist controls and local export workflow." },
        "sprite-sheet-studio": { title: "Sprite Sheet Studio", mark: "06", icon: "▦", description: "Build small animated game characters and sprite sheets", copy: "Choose a character, motion and palette. Preview its loop, export a sprite sheet and copy a CSS animation snippet." },
        "vector-mark-studio": { title: "Vector Workshop", mark: "07", icon: "◇", description: "One vector workspace for identity marks, modular graphics and icon families", copy: "Move from a compact identity mark to abstract geometry or a consistent family of interface icons. Each specialist mode keeps its own controls and exports SVG or PNG." },
        "layout-composer": { title: "Composition Studio", mark: "08", icon: "▤", description: "A complete graphic-design workspace for layouts, typography and posters", copy: "Build a finished composition from a layout, typography and graphic treatment. Move between the focused Layout Composer, Type Foundry and Poster Press modes, then export clean artwork for further editing." },
        "palette-extractor": { title: "Palette Extractor", mark: "09", icon: "◍", description: "Pull useful color systems from your own images", copy: "Choose an image stored on your device and extract a balanced palette locally. Copy CSS variables or export a palette file; the image is never uploaded." },
        "gradient-atlas": { title: "Gradient Atlas", mark: "10", icon: "◒", description: "Build expressive gradient systems and save CSS", copy: "Mix color stops, choose linear, radial or conic geometry, add grain and export the result as CSS or PNG." },
        "contact-sheet": { title: "Contact Sheet", mark: "11", icon: "▦", description: "Turn a folder of images into a clean visual index", copy: "Select a batch of local images, arrange them into a labelled contact sheet, adjust spacing and export a print-ready PNG." },
        "pixel-sort-lab": { title: "Pixel Sort Lab", mark: "12", icon: "▥", description: "Reorder image pixels into controlled visual distortions", copy: "Sort selected pixel runs by luminance, hue or saturation. Compare vertical and horizontal passes, tune thresholds and export the altered image." },
        "shape-composer": { title: "Shape Composer", mark: "13", icon: "◇", description: "Compose bold abstract graphics from modular geometry", copy: "Build a layered graphic from repeatable shapes, symmetry, palette and controlled chaos. Export crisp large-format artwork." },
        "icon-set-studio": { title: "Icon Set Studio", mark: "14", icon: "⌘", description: "Design a coherent family of tiny interface symbols", copy: "Set a shared stroke, grid and visual language, generate a 12-icon family and export a reusable SVG sprite sheet." },
        "pendulum-choir": { title: "Pendulum Choir", mark: "08", icon: "〰", description: "A field of pendulums that gradually lose agreement", copy: "Tune gravity, coupling and the number of pendulums. Watch their paths braid together, then export a trace of the movement." },
        "strata-loom": { title: "Strata Loom", mark: "07", icon: "▧", description: "Weave a surface from bands, threads and imperfect tension", copy: "Generate woven surfaces with variable warp, weft, knots, slippage and material palettes. Save a seamless-looking visual study as an image." },
        "negative-space": { title: "Negative Space Department", mark: "08", icon: "◩", description: "Make a composition from the parts that are missing", copy: "Cut holes, windows and shifting silhouettes from a layered poster field. Adjust the balance of positive and negative space, then export." },
        "unreliable-lift": { title: "Unreliable Lift", mark: "06", icon: "↕", description: "Deliver passengers through a building with uncertain floors", copy: "Read the destination requests, choose the lift route and try to complete the run before the floor indicators begin to disagree." },
        "moth-census": { title: "Moth Census", mark: "07", icon: "✦", description: "Count the visitors that gather around a very strange lamp", copy: "A short observation game. Identify moths among decoys, build a streak and keep the census alive until the lamp changes its mind." },
        "tide-signal": { title: "Tide Signal", mark: "06", icon: "≈", description: "A small radio that listens to a tide that is not on a map", copy: "Shape a local ambient signal using slow oscillators, filters and modulated noise. It only makes sound after you start it." },
        "atlas-unclaimed": { title: "Atlas of Unclaimed Names", mark: "06", icon: "⌖", description: "A registry of places that have names but no confirmed locations", copy: "Search an archive of invented place names, inspect their notes and claim entries for a local collection." },
        "print-room": { title: "Print Room", mark: "15", icon: "▤", description: "Turn ordinary images into strange print processes", copy: "Apply risograph, overprint, halftone, photocopy and threshold treatments to a sample or local image. Everything happens in your browser." },
        "poster-press": { title: "Poster Press", mark: "16", icon: "▣", description: "Build a finished poster from type, color and a few strong shapes", copy: "Compose a poster with editable copy, layout systems, typography, graphic marks and print texture. Export a high-resolution PNG." },
        "food-alchemy": { title: "Food Foundry", mark: "08", icon: "🥘", description: "An open-ended ingredient discovery game with optional six-service Expeditions.", copy: "Welcome to Food Foundry. Open Discovery Lab to combine any two known items and build new discovery chains. Or start a six-service Expedition with seeded orders, limited actions, run upgrades and permanent Cookbook rewards. Pantry, Cookbook, Journal and Market progress save locally on this device.", category: "operating-systems" },
      };

      const PREVIEW_PALETTE_BY_ID = (() => {
        const hashTitle = (value) => {
          let hash = 2166136261;
          for (const char of String(value || '')) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 16777619) >>> 0; }
          return hash >>> 0;
        };
        const ids = Object.keys(ROOM_INFO).sort((left, right) => {
          const a = hashTitle(`${left} ${ROOM_INFO[left]?.title || left}`);
          const b = hashTitle(`${right} ${ROOM_INFO[right]?.title || right}`);
          return a - b || left.localeCompare(right);
        });
        const palette = new Map();
        ids.forEach((id, index) => {
          const hue = (19 + index * 137.50776405003785) % 360;
          const seed = hashTitle(`${id}:${ROOM_INFO[id]?.title || id}`);
          palette.set(id, Object.freeze({hue, variant:seed % 6, seed}));
        });
        return palette;
      })();
      function projectPreviewBaseTheme(id, info, categoryId) {
        if (id === 'dead-interface') return 'desktop';
        if (id === 'espen-pro') return 'video';
        const text = `${info?.title || id} ${info?.description || ''} ${info?.copy || ''}`.toLowerCase();
        if (/\b(video|editing|motion graphics|screen recording|film|footage|timeline)\b/.test(text)) return 'video';
        if (/\b(audio|sound|music|voice|phoneme|choir|rhythm|waveform|singer)\b/.test(text)) return 'wave';
        if (/\b(orbit|gravity|planet|kineta|physics|particle|ecosystem|creature|lifeform|evolution)\b/.test(text)) return 'orbit';
        if (/\b(archive|museum|story|history|memory|atlas|index|timeline|fragment|unclaimed)\b/.test(text)) return 'archive';
        if (/\b(game|puzzle|ritual|battle|arcade|challenge|runner|corridor|tile|creature battler)\b/.test(text)) return 'game';
        if (/\b(tool|editor|code|utility|builder|generator|type|layout|palette|convert|workbench|studio)\b/.test(text)) return 'tools';
        if (categoryId === 'operating-systems') return 'desktop';
        if (categoryId === 'strange-archives') return 'archive';
        if (categoryId === 'web-experiments') return 'orbit';
        if (categoryId === 'tiny-games') return 'game';
        if (categoryId === 'sound-motion') return 'wave';
        if (categoryId === 'creative-tools') return 'tools';
        return 'art';
      }
      function projectPreviewTheme(id, info, categoryId) {
        const specific = {
          'spark-palace':'arcade','aether-os':'knowledge','sandbox-os':'dashboard','vanta-deck':'dashboard','devtoys':'terminal',
          'food-alchemy':'kitchen','umbra-os':'gallery','echonoise-os':'sequencer','dark-looper':'sequencer','hypnograft':'blueprint',
          'curioids':'creature','duo':'tabletop','espen-pro':'filmstrip','kineta-hyperion':'laboratory','color-alchemist':'palette','chroma-loom':'mosaic',
          'contact-sheet':'contact-sheet','frequency-garden':'garden','museum-almost':'museum','dead-interface':'desktop'
        };
        if (specific[id]) return specific[id];
        const base = projectPreviewBaseTheme(id, info, categoryId);
        const identity = PREVIEW_PALETTE_BY_ID.get(id) || {seed:7};
        // Each semantic family has several distinct compositions, not just another hue.
        const families = {
          desktop: ['desktop','console','editor'],
          video: ['filmstrip','timeline'],
          wave: ['wave','oscilloscope','timeline'],
          orbit: ['orbit','constellation','diagram'],
          archive: ['archive','timeline','poster'],
          game: ['game','maze','mosaic'],
          tools: ['tools','editor','diagram'],
          art: ['art','poster','mosaic']
        };
        const family = families[base] || [base];
        return family[(identity.seed >>> 4) % family.length];
      }

      function projectDisplayTitle(id, title = ROOM_INFO[id]?.title || id) {
        return String(title || id).replace(/^(?:DOORS98(?:\s+OS)?|FOOD\s+FOUNDRY|FOOD\s+FOUNDRY|NOURISH(?:\s+OS)?|ECHONOISE(?:\s+OS)?|UMBRA|AETHER|AURA)\s*-\s*/i, '').trim();
      }

      // The landing strip starts small, while every other featured project remains one click away.
      const FEATURED_STARTER_IDS = Object.freeze([
        "vanta-deck", "duo", "spark-palace", "umbra-os", "echonoise-os", "espen-pro"
      ]);

      // Semantic project marks. These are deliberately chosen by project subject, not by list position.
      const ROOM_ICON_BY_ID = {
        "chroma-loom": "✺",
        "aether-os":"✧", "sandbox-os":"✳", "kineta-hyperion":"⚙", "oddity-lab":"◉", "gravity-garden":"⊙", "pattern-engine":"▦", "impossible-objects":"◇", "pixel-weather":"☼", "dream-index":"☾", "pendulum-choir":"⚖",
        "umbra-os":"◐", "chromatic-fossils":"◈", "organic-errors":"✿", "afterimage-studio":"▤", "faultline-portrait":"◍", "velvet-weather":"☁", "strata-loom":"▧", "negative-space":"◩",
        "duo":"🎮", "spark-palace":"✦", "curioids":"✹", "pocket-universe":"◎", "one-button-ritual":"⦿", "last-corridor":"▭", "borrowed-gravity":"↕", "room-remembers":"▧", "unreliable-lift":"⇅", "moth-census":"✦", "food-alchemy":"♨",
        "echonoise-os":"♫", "dark-looper":"♫", "vanta-deck":"⬡", "frequency-garden":"〰", "motion-residue":"⇢", "listening-room":"◖", "orbit-choir":"◉", "tide-signal":"≈",
        "museum-almost":"▣", "dead-interface":"▤", "unbuilt-tomorrow":"⌂", "missing-minutes":"◷", "unreturned-doors":"▯", "atlas-unclaimed":"⌖",
        "espen-pro":"▶", "aura-synthesis":"◈", "vanta-deck":"⬡", "devtoys":"⌘", "color-alchemist":"◍", "type-foundry":"Aa", "idea-tumbler":"✳", "texture-press":"▨", "sprite-sheet-studio":"▦", "vector-mark-studio":"◇", "layout-composer":"▤", "palette-extractor":"◒", "gradient-atlas":"◓", "contact-sheet":"▩", "pixel-sort-lab":"▥", "shape-composer":"△", "icon-set-studio":"⌘", "print-room":"▱", "poster-press":"▣"
      };

      // CSS-built previews communicate each project's visual family without opening it,
      // fetching screenshots, creating image files or initializing any app runtime.
      function createProjectPreview(roomId, info, categoryId, options = {}) {
        const preview = document.createElement('span');
        preview.className = 'project-preview';
        preview.dataset.previewCategory = categoryId || 'creative-tools';
        preview.dataset.previewId = roomId;
        preview.setAttribute('aria-hidden', 'true');
        const identity = PREVIEW_PALETTE_BY_ID.get(roomId) || {hue:196,variant:0,seed:7};
        const seed = identity.seed;
        const hue = identity.hue;
        const previewTheme = projectPreviewTheme(roomId, info, categoryId);
        preview.dataset.previewVariant = String((identity.seed >>> 12) % 12);
        preview.dataset.previewTheme = previewTheme;
        preview.style.setProperty('--preview-accent', `hsl(${hue.toFixed(2)} 82% 72%)`);
        preview.style.setProperty('--preview-secondary', `hsl(${((hue + 73) % 360).toFixed(2)} 78% 64%)`);
        preview.style.setProperty('--preview-background', `hsl(${((hue + 201) % 360).toFixed(2)} 35% 12%)`);
        preview.style.setProperty('--preview-identity-tilt', `${(seed % 37) - 18}deg`);
        preview.style.setProperty('--preview-identity-scale', (0.78 + ((seed >>> 5) % 39) / 100).toFixed(2));
        preview.style.setProperty('--preview-glow-x', `${12 + (seed % 77)}%`);
        preview.style.setProperty('--preview-glow-y', `${12 + ((seed >>> 4) % 77)}%`);
        preview.style.setProperty('--preview-motif-tilt', `${(seed % 23) - 11}deg`);
        preview.style.setProperty('--preview-motif-scale', (0.88 + ((seed >>> 9) % 25) / 100).toFixed(2));

        const frame = document.createElement('span'); frame.className = 'project-preview-window';
        const screen = document.createElement('span'); screen.className = 'project-preview-screen';
        const motif = document.createElement('span'); motif.className = 'preview-motif';
        const add = (parent, tag, className, value = '') => {
          const node = document.createElement(tag); node.className = className;
          if (value) node.textContent = value;
          parent.appendChild(node); return node;
        };

        if (previewTheme === 'arcade') {
          const arcade=add(motif,'span','preview-arcade');
          for(let i=0;i<3;i++){const cabinet=add(arcade,'span','preview-arcade-cabinet');add(cabinet,'i','');add(cabinet,'b','', ['♠','✦','◉'][i]);add(cabinet,'small','', ['DEAL','ROLL','SPIN'][i]);}
          add(arcade,'span','preview-arcade-chip-stack','HOUSE CHIPS');
        } else if (previewTheme === 'knowledge') {
          const board=add(motif,'span','preview-knowledge');
          for(let i=0;i<4;i++){const note=add(board,'span','preview-knowledge-note');add(note,'b','','0'+(i+1));add(note,'i','');}
          for(let i=0;i<3;i++)add(board,'span',`preview-knowledge-link${i?' link-'+(i+1):''}`);
          add(board,'span','preview-knowledge-core','IDEA');
        } else if (previewTheme === 'dashboard') {
          const dash=add(motif,'span','preview-dashboard');
          const gauge=add(dash,'span','preview-dashboard-gauge');add(gauge,'b','','84');add(gauge,'small','','READY');
          const bars=add(dash,'span','preview-dashboard-bars');for(let i=0;i<5;i++){const bar=add(bars,'i','');bar.style.setProperty('--dashboard-height',`${28+((seed>>i)&63)}%`);}
          add(dash,'span','preview-dashboard-stats','LOCAL · PRIVATE · READY');
        } else if (previewTheme === 'terminal') {
          const terminal=add(motif,'span','preview-terminal');add(terminal,'span','preview-terminal-head','GLITCHYARD / LOCAL LAB');
          for(let i=0;i<5;i++){const line=add(terminal,'span',`preview-terminal-line${i===4?' is-success':''}`);add(line,'i','');add(line,'b','',['$ inspect --local','JSON  /  VALID','URL   /  PARSED','HASH  /  READY','✓ NO UPLOAD'][i]);}
        } else if (previewTheme === 'kitchen') {
          const kitchen=add(motif,'span','preview-kitchen');add(kitchen,'span','preview-kitchen-pot','🥘');
          const ingredients=add(kitchen,'span','preview-kitchen-ingredients');['🍅','🥕','🌿','🍋','🧄'].forEach(g=>add(ingredients,'i','',g));
          add(kitchen,'span','preview-kitchen-recipe','DISCOVERY LAB / 03');
        } else if (previewTheme === 'gallery') {
          const gallery=add(motif,'span','preview-gallery');
          for(let i=0;i<3;i++){const f=add(gallery,'span',`preview-gallery-frame frame-${i+1}`);add(f,'i','');}
        } else if (previewTheme === 'sequencer') {
          const seq=add(motif,'span','preview-sequencer');
          for(let row=0;row<4;row++){const lane=add(seq,'span','preview-sequencer-row');for(let step=0;step<8;step++){const cell=add(lane,'i',((step+row*2+(seed%5))%4===0?'is-on':''));cell.style.setProperty('--step-index',step);}}
          add(seq,'b','preview-studio-play','▶');
        } else if (previewTheme === 'blueprint') {
          const plan=add(motif,'span','preview-blueprint');
          for(let i=0;i<5;i++){const node=add(plan,'span',`preview-blueprint-node node-${i+1}`,'');add(node,'i','');}
          for(let i=0;i<4;i++)add(plan,'span',`preview-blueprint-link link-${i+1}`);
          add(plan,'b','preview-blueprint-label','PROJECT MAP');
        } else if (previewTheme === 'creature') {
          const creatures=add(motif,'span','preview-creature');
          for(let i=0;i<3;i++){const beast=add(creatures,'span',`preview-creature-beast preview-creature-beast-${i+1}`);add(beast,'i','');add(beast,'b','', ['✹','◉','❖'][i]);}
          add(creatures,'small','preview-creature-label','ODDITY LEAGUE');
        } else if (previewTheme === 'tabletop') {
          const table=add(motif,'span','preview-tabletop');
          for(let i=0;i<16;i++)add(table,'i',`preview-tabletop-cell${[1,5,10,14].includes(i)?' is-occupied':''}${[3,12].includes(i)?' is-special':''}`);
          add(table,'b','preview-tabletop-score','01 : 02');
        } else if (previewTheme === 'laboratory') {
          const lab=add(motif,'span','preview-laboratory');add(lab,'span','preview-laboratory-core','K');
          for(let i=0;i<3;i++)add(lab,'i',`preview-laboratory-orbit orbit-${i+1}`);
          add(lab,'b','preview-laboratory-label','KINETA / HYPERION');
        } else if (previewTheme === 'palette') {
          const palette=add(motif,'span','preview-palette');for(let i=0;i<5;i++)add(palette,'i',`preview-palette-swatch preview-palette-swatch-${i+1}`);
          add(palette,'b','preview-palette-label','COLOR SYSTEM');
        } else if (previewTheme === 'contact-sheet') {
          const sheet=add(motif,'span','preview-contact-sheet');for(let i=0;i<12;i++)add(sheet,'i',`preview-contact-tile tile-${i+1}`);
        } else if (previewTheme === 'garden') {
          const garden=add(motif,'span','preview-garden');for(let i=0;i<7;i++){const flower=add(garden,'span','preview-garden-flower');add(flower,'i','');}
          add(garden,'b','preview-garden-label','SOUND GARDEN');
        } else if (previewTheme === 'museum') {
          const museum=add(motif,'span','preview-museum');for(let i=0;i<3;i++){const plinth=add(museum,'span','preview-museum-plinth');add(plinth,'i','');add(plinth,'small','',['ARTIFACT 01','ARTIFACT 02','ARTIFACT 03'][i]);}
        } else if (previewTheme === 'mosaic') {
          const mosaic=add(motif,'span','preview-contact-sheet');for(let i=0;i<12;i++)add(mosaic,'i',`preview-contact-tile tile-${i+1}`);
        } else if (previewTheme === 'desktop') {
          const desktop = add(motif, 'span', 'preview-desktop-grid');
          ['▤','▣','✧','◈','♫','⚙','⌕','▥'].forEach((glyph, i) => {
            const item = add(desktop, 'span', 'preview-desktop-icon', glyph);
            add(item, 'i', '');
          });
          add(motif, 'span', 'preview-taskbar');
          if (roomId === 'dead-interface') {
            const dialog = add(motif, 'span', 'preview-doors98-dialog');
            add(dialog, 'span', 'preview-doors98-dialog-title', 'Welcome to Doors98!');
            add(dialog, 'span', 'preview-doors98-door', '▣');
            add(dialog, 'span', 'preview-doors98-copy', 'Doors98');
            add(dialog, 'span', 'preview-doors98-start', 'Start');
          }
        } else if (previewTheme === 'console') {
          const consoleView = add(motif, 'span', 'preview-console');
          add(consoleView, 'span', 'preview-console-bar', 'CURIOID / DESKTOP');
          const windows = add(consoleView, 'span', 'preview-console-windows');
          for (let i = 0; i < 3; i++) {
            const windowCard = add(windows, 'span', 'preview-console-window');
            add(windowCard, 'i', 'preview-console-window-dot');
            add(windowCard, 'b', '', ['SYSTEM','FILES','MEDIA'][i]);
          }
        } else if (previewTheme === 'filmstrip') {
          const film = add(motif, 'span', 'preview-filmstrip');
          const stage = add(film, 'span', 'preview-filmstrip-stage');
          for (let frameIndex = 0; frameIndex < 4; frameIndex++) {
            const frame = add(stage, 'span', `preview-filmstrip-frame preview-filmstrip-frame-${frameIndex + 1}`);
            add(frame, 'i', 'preview-filmstrip-sun');
            add(frame, 'b', 'preview-filmstrip-frame-mark', String(frameIndex + 1).padStart(2, '0'));
          }
          const tracks = add(film, 'span', 'preview-filmstrip-tracks');
          for (let trackIndex = 0; trackIndex < 3; trackIndex++) {
            const track = add(tracks, 'span', `preview-filmstrip-track preview-filmstrip-track-${trackIndex + 1}`);
            for (let clipIndex = 0; clipIndex < 4; clipIndex++) add(track, 'i', `preview-filmstrip-clip preview-filmstrip-clip-${clipIndex + 1}`);
          }
          add(film, 'span', 'preview-filmstrip-playhead');
        } else if (previewTheme === 'editor') {
          const editor = add(motif, 'span', 'preview-editor');
          const rail = add(editor, 'span', 'preview-editor-rail');
          for (let i = 0; i < 5; i++) add(rail, 'i', '');
          const canvas = add(editor, 'span', 'preview-editor-canvas');
          add(canvas, 'b', 'preview-editor-title', String(info?.title || 'WORKSPACE').toUpperCase().slice(0, 20));
          for (let i = 0; i < 4; i++) {
            const line = add(canvas, 'i', 'preview-editor-line');
            line.style.setProperty('--editor-line-width', `${28 + ((seed >>> (i * 4)) % 66)}%`);
          }
          add(editor, 'span', 'preview-editor-preview');
        } else if (previewTheme === 'poster') {
          const poster = add(motif, 'span', 'preview-poster');
          add(poster, 'span', 'preview-poster-kicker', `FIELD NOTE / ${String(seed % 90 + 10)}`);
          add(poster, 'strong', 'preview-poster-title', String(info?.title || id).toUpperCase().slice(0, 28));
          add(poster, 'span', 'preview-poster-subtitle', 'AN EXPERIMENT IN OTHER POSSIBILITIES');
          add(poster, 'span', 'preview-poster-shape');
        } else if (previewTheme === 'timeline') {
          const timeline = add(motif, 'span', 'preview-timeline');
          for (let lane = 0; lane < 3; lane++) {
            const track = add(timeline, 'span', 'preview-timeline-track');
            track.style.setProperty('--timeline-y', `${24 + lane * 25}%`);
            for (let point = 0; point < 4; point++) {
              const marker = add(track, 'i', 'preview-timeline-node');
              marker.style.left = `${10 + point * 26 + ((seed >>> ((lane + point) % 16)) % 7)}%`;
            }
          }
        } else if (previewTheme === 'oscilloscope') {
          const scope = add(motif, 'span', 'preview-oscilloscope');
          const svgNS = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(svgNS, 'svg');
          svg.setAttribute('viewBox', '0 0 100 54'); svg.setAttribute('preserveAspectRatio', 'none');
          const grid = document.createElementNS(svgNS, 'path');
          grid.setAttribute('d', 'M0 9H100 M0 18H100 M0 27H100 M0 36H100 M0 45H100 M10 0V54 M30 0V54 M50 0V54 M70 0V54 M90 0V54');
          grid.setAttribute('class', 'preview-scope-grid'); svg.appendChild(grid);
          const signal = document.createElementNS(svgNS, 'path');
          const coords = [];
          for (let i = 0; i <= 50; i++) {
            const y = 27 + Math.sin(i * (0.25 + (seed % 7) * .025)) * (7 + ((seed >>> (i % 16)) % 13));
            coords.push(`${i * 2},${y.toFixed(2)}`);
          }
          signal.setAttribute('d', 'M' + coords.join(' L')); signal.setAttribute('class', 'preview-scope-signal'); svg.appendChild(signal);
          scope.appendChild(svg);
          add(scope, 'span', 'preview-scope-readout', `CH ${seed % 4 + 1} / ${40 + seed % 50}.${seed % 10} Hz`);
        } else if (previewTheme === 'constellation' || previewTheme === 'diagram') {
          const network = add(motif, 'span', previewTheme === 'constellation' ? 'preview-network preview-constellation' : 'preview-network preview-diagram');
          const points = previewTheme === 'constellation'
            ? [[13,62],[31,24],[48,52],[68,17],[84,59],[57,82],[27,83]]
            : [[17,22],[51,18],[82,26],[28,72],[67,74]];
          const edges = previewTheme === 'constellation' ? [[0,1],[1,2],[2,3],[3,4],[2,5],[5,6],[6,0],[1,6]] : [[0,1],[1,2],[0,3],[1,3],[1,4],[2,4],[3,4]];
          for (const [from,to] of edges) {
            const [x1,y1] = points[from], [x2,y2] = points[to];
            const line = add(network, 'span', 'preview-network-link');
            const dx=x2-x1, dy=(y2-y1)*1.8;
            line.style.left=`${x1}%`; line.style.top=`${y1}%`;
            line.style.width=`${Math.sqrt(dx*dx+dy*dy)}%`; line.style.transform=`rotate(${Math.atan2(dy,dx)*180/Math.PI}deg)`;
          }
          points.forEach(([x,y],index) => {
            const point=add(network,'span','preview-network-node',previewTheme==='constellation'?'✦':String(index+1));
            point.style.left=`${x}%`; point.style.top=`${y}%`;
          });
        } else if (previewTheme === 'maze') {
          const maze = add(motif, 'span', 'preview-maze');
          for (let i = 0; i < 42; i++) {
            const cell = add(maze, 'span', 'preview-maze-cell');
            const wall = ((i * 17 + (seed % 41) * 7) % 13) < 6 && i !== 0 && i !== 41;
            if (wall) cell.classList.add('is-wall');
            if (i === 0) cell.classList.add('is-start');
            if (i === 41) cell.classList.add('is-exit');
          }
        } else if (previewTheme === 'mosaic') {
          const mosaic = add(motif, 'span', 'preview-mosaic');
          for (let i = 0; i < 9; i++) {
            const tile = add(mosaic, 'span', 'preview-mosaic-tile');
            tile.style.setProperty('--tile-index', i);
            tile.style.setProperty('--tile-turn', `${((seed >>> (i % 16)) % 4) * 90}deg`);
            if ((seed >>> (i % 16)) % 3 === 0) tile.classList.add('is-cutout');
          }
        } else if (previewTheme === 'archive') {
          const archive = add(motif, 'span', 'preview-archive-grid');
          for (let i = 0; i < 3; i++) add(archive, 'span', 'preview-archive-card');
        } else if (previewTheme === 'orbit') {
          const orbit = add(motif, 'span', 'preview-orbit');
          add(orbit, 'span', 'preview-orbit-core');
          add(orbit, 'span', 'preview-orbit-node');
          add(orbit, 'span', 'preview-orbit-node');
        } else if (previewTheme === 'game') {
          const board = add(motif, 'span', 'preview-game-grid');
          for (let i = 0; i < 21; i++) {
            const cell = add(board, 'span', `preview-game-cell${((i * 7 + seed) % 6 < 2 || (i + seed) % 11 === 0) ? ' is-lit' : ''}`);
          }
        } else if (previewTheme === 'art') {
          for (let i = 0; i < 3; i++) add(motif, 'span', `preview-art-shape preview-art-shape-${i + 1}`);
        } else if (previewTheme === 'wave') {
          const wave = add(motif, 'span', 'preview-wave');
          for (let i = 0; i < 15; i++) {
            const bar = add(wave, 'span', 'preview-wave-bar');
            const height = 22 + ((seed >>> (i % 16)) + i * 19) % 72;
            bar.style.setProperty('--wave-height', `${height}%`);
          }
        } else {
          const layout = add(motif, 'span', 'preview-tool-layout');
          const code = add(layout, 'span', 'preview-tool-code');
          for (let i = 0; i < 5; i++) {
            const line = add(code, 'i', '');
            line.style.setProperty('--code-width', `${38 + ((seed >>> (i * 3)) % 55)}%`);
          }
          const swatches = add(layout, 'span', 'preview-tool-swatches');
          for (let i = 0; i < 4; i++) add(swatches, 'i', '');
        }

        const identityMark = add(motif, 'span', 'preview-identity-mark', String(ROOM_ICON_BY_ID[roomId] || info?.icon || '◈'));
        identityMark.setAttribute('aria-hidden', 'true');
        screen.appendChild(motif);
        frame.appendChild(screen);
        preview.appendChild(frame);
        if (typeof options.description === 'string' && options.description.trim()) {
          const description = add(preview, 'span', 'preview-description', options.description.trim());
          description.title = options.description.trim();
        }
        return preview;
      }

      const FEATURED_PAGE_SIZE = 6;
      let featuredPageIndex = 0;

      function getFeaturedPage(items, pageIndex = 0, pageSize = FEATURED_PAGE_SIZE) {
        const total = Array.isArray(items) ? items.length : 0;
        if (!total) return { items: [], pageIndex: 0, pageCount: 0, startIndex: 0, total: 0 };
        const safePageSize = Math.max(1, Math.floor(Number(pageSize) || FEATURED_PAGE_SIZE));
        const pageCount = Math.ceil(total / safePageSize);
        const normalizedPage = ((Math.floor(Number(pageIndex) || 0) % pageCount) + pageCount) % pageCount;
        const visibleCount = Math.min(safePageSize, total);
        const startIndex = normalizedPage * safePageSize;
        const visible = Array.from({ length: visibleCount }, (_, index) => items[(startIndex + index) % total]);
        return { items: visible, pageIndex: normalizedPage, pageCount, startIndex, total };
      }

      function renderFeaturedProjects(pageIndex = featuredPageIndex) {
        const grid = document.getElementById('featuredPreviewGrid');
        const previous = document.getElementById('featuredPrevious');
        const next = document.getElementById('featuredNext');
        const count = document.getElementById('featuredQuickstartCount');
        if (!grid) return;
        const all = [];
        const seenFeaturedIds = new Set();
        for (const category of CATEGORIES) {
          for (const id of category.featured || []) {
            if (seenFeaturedIds.has(id) || !category.rooms.includes(id) || !ROOM_INFO[id]) continue;
            seenFeaturedIds.add(id);
            all.push({ id, category, info: ROOM_INFO[id] });
          }
        }
        const byId = new Map(all.map(item => [item.id, item]));
        const starter = [...new Set(FEATURED_STARTER_IDS)].map(id => byId.get(id)).filter(Boolean);
        const starterIds = new Set(starter.map(item => item.id));
        const ordered = [...starter, ...all.filter(item => !starterIds.has(item.id))];
        const page = getFeaturedPage(ordered, pageIndex, FEATURED_PAGE_SIZE);
        featuredPageIndex = page.pageIndex;
        grid.replaceChildren();
        for (const item of page.items) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'featured-project-card';
          button.dataset.featuredProject = item.id;
          const title = projectDisplayTitle(item.id, item.info.title);
          const description = String(item.info.description || item.category.title || 'Explore this CURIOID project.').trim();
          button.setAttribute('aria-label', `Open featured project: ${title}. ${description}`);
          button.appendChild(createProjectPreview(item.id, item.info, item.category.id, { description }));
          const caption = document.createElement('span');
          caption.className = 'featured-project-title';
          caption.textContent = title;
          button.appendChild(caption);
          grid.appendChild(button);
        }
        const hasMultiplePages = page.pageCount > 1;
        if (previous) previous.hidden = !hasMultiplePages;
        if (next) next.hidden = !hasMultiplePages;
        if (count) {
          count.textContent = `${String(page.pageIndex + 1).padStart(2, '0')} / ${String(page.pageCount).padStart(2, '0')}`;
          count.setAttribute('aria-label', page.pageCount ? `Page ${page.pageIndex + 1} of ${page.pageCount}; ${page.total} featured projects` : 'No featured projects');
        }
        grid.setAttribute('aria-label', `Featured projects, page ${page.pageIndex + 1} of ${page.pageCount || 1}`);
      }

      // One shared phase controls every featured and catalogue preview, avoiding per-card timers.
      const PREVIEW_CYCLE_ARTWORK_MS = 5200;
      const PREVIEW_CYCLE_DESCRIPTION_MS = 6200;
      let previewCyclePhase = 'artwork';
      let previewCyclePaused = false;
      let previewCycleTimer = 0;
      const previewCycleMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
      function syncPreviewCycle() {
        const reduced = Boolean(previewCycleMedia?.matches);
        const phase = previewCyclePhase;
        document.documentElement.dataset.previewPhase = phase;
        document.documentElement.dataset.previewCycleReduced = String(reduced);
        const button = document.getElementById('previewCycleToggle');
        if (button) {
          button.disabled = false;
          button.setAttribute('aria-pressed', String(previewCyclePaused));
          button.setAttribute('aria-label', previewCyclePaused ? 'Resume thumbnail previews' : 'Pause thumbnail previews');
          button.textContent = previewCyclePaused ? 'RESUME PREVIEWS' : 'PAUSE PREVIEWS';
          button.title = reduced ? 'Reduced-motion mode keeps the preview changes still.' : previewCyclePaused ? 'Resume the synchronized thumbnail and description previews' : 'Pause the synchronized thumbnail and description previews';
        }
        if (previewCycleTimer) window.clearTimeout(previewCycleTimer);
        previewCycleTimer = 0;
        const featuredSection = document.getElementById('featuredQuickstart');
        const featuredIsVisible = Boolean(featuredSection && featuredSection.isConnected && featuredSection.getClientRects().length);
        if (!previewCyclePaused && !document.hidden && featuredIsVisible) {
          const delay = phase === 'artwork' ? PREVIEW_CYCLE_ARTWORK_MS : PREVIEW_CYCLE_DESCRIPTION_MS;
          previewCycleTimer = window.setTimeout(() => {
            previewCyclePhase = previewCyclePhase === 'artwork' ? 'description' : 'artwork';
            syncPreviewCycle();
          }, delay);
        }
      }
      function initializePreviewCycle() {
        const button = document.getElementById('previewCycleToggle');
        button?.addEventListener('click', () => {
          previewCyclePaused = !previewCyclePaused;
          syncPreviewCycle();
        });
        document.addEventListener('visibilitychange', syncPreviewCycle);
        previewCycleMedia?.addEventListener?.('change', syncPreviewCycle);
        syncPreviewCycle();
      }

      // Stage 5–7: structured links plus validated, approval-driven workflow support.
      // These profiles describe the connections that really exist today; they do
      // not claim that domain-specific adapters have already been built.
      const CURIOID_WORKSHOP_SERVICES = Object.freeze([
        Object.freeze({ id: 'workshop.inspect-artifact', name: 'Artifact Inspector', description: 'Inspect artifact metadata, provenance and supported previews.', area: 'inspection' }),
        Object.freeze({ id: 'workshop.convert-format', name: 'Format Bench', description: 'Convert JSON, CSV and TSV locally.', area: 'conversion' }),
        Object.freeze({ id: 'workshop.image-thumbnail', name: 'Thumbnail Forge', description: 'Create smaller local WebP or PNG image artifacts.', area: 'image' })
      ]);
      const CURIOID_WORKFLOW_SERVICE = Object.freeze({ id: 'curioid-workflows', name: 'Workflow Engine', description: 'Compose validated .curioidflow sequences with manual approval at every step, including active user-created local OS adapters.', area: 'automation' });
      const CURIOID_UNIVERSE_WORKSHOP_SERVICE = Object.freeze({ id: 'curioid-universe-workshop', name: 'Sandbox', description: 'Build a personal desktop inside Doors98. Keep packages and data local to this browser.', area: 'creation' });
      const CURIOID_LOCAL_DATA_SERVICES = Object.freeze([
        Object.freeze({ id:'personal-items', name:'Personal Items', description:'Private notes, captures, drafts and small records owned by one OS.', area:'data' }),
        Object.freeze({ id:'schedule', name:'Schedule', description:'Private events, plans and reminders owned by one OS.', area:'data' }),
        Object.freeze({ id:'collections', name:'Collections', description:'Private bookmarks, reading lists and user-defined collections.', area:'data' }),
        Object.freeze({ id:'asset-library', name:'Asset Library', description:'Private references and metadata for reusable assets. Binary project files remain in native exports.', area:'data' }),
        Object.freeze({ id:'notifications', name:'Notifications', description:'Private in-world notices and activity records.', area:'data' }),
        Object.freeze({ id:'search-index', name:'Search Index', description:'Private searchable summaries for an OS own records.', area:'data' })
      ]);
      const CURIOID_SHARED_SERVICES = Object.freeze([...CURIOID_LOCAL_DATA_SERVICES, ...CURIOID_WORKSHOP_SERVICES, CURIOID_WORKFLOW_SERVICE, CURIOID_UNIVERSE_WORKSHOP_SERVICE]);
      // A descriptive directory of cross-app resources. This is discovery
      // metadata, not an automatic permission grant: every API keeps its own
      // owner, size, consent and lifecycle checks.
      const makeSharedResource = definition => {
        const resource = { ...definition };
        for (const key of ['capabilities','limitations','consumers']) if (Array.isArray(resource[key])) resource[key] = Object.freeze([...resource[key]]);
        if (resource.limits && typeof resource.limits === 'object') resource.limits = Object.freeze({ ...resource.limits });
        return Object.freeze(resource);
      };
      const CURIOID_SHARED_RESOURCES = Object.freeze([
        makeSharedResource({ id:'browser-speech', name:'Coordinated Device-Local Speech Queue', api:'CurioidSpeech.createQueue(onState)', kind:'shared-runtime', load:'core', privacy:'manual-user-action', capabilities:['chunked-text-to-speech','single-active-queue','cancel','teardown','device-local-voice-filter'], limitations:['no microphone or speech recognition','requires a browser-exposed localService voice','playback starts only after a deliberate user action'], consumers:['Doors98 read-aloud and companions','Visitor Toolbox Text Lab','Type Foundry'] }),
        makeSharedResource({ id:'word-intelligence', name:'English Word & Sound Intelligence', api:'CurioidWordServices.ensure()', kind:'lazy-local-data', estimatedBytes:3040907, load:'on-demand', privacy:'local-only', capabilities:['pronunciation','IPA','syllables','stress','phonetic-rhyme','alliteration','common-headword-index','anagram-index'], limitations:['US-English pronunciation register','not a dictionary of definitions or meanings'], consumers:['Echonoise Studio','Aether','AURA word games','Visitor Toolbox Text Lab','Type Foundry','Idea Tumbler','Frequency Garden'] }),
        makeSharedResource({ id:'perceptual-colour', name:'Perceptual Colour Science', api:'CurioidColor', kind:'shared-core-api', load:'core', privacy:'local-only', capabilities:['RGB↔OKLab','perceptual-distance','bounded-canvas-pixel-sampling','bounded-palette-clustering','HSL','relative-luminance','WCAG-contrast'], consumers:['Color Lab','Palette Extractor','Doors98 image and palette tools','Umbra artifact exports','future Image Lab tools'] }),
        makeSharedResource({ id:'format-bench', name:'Local Format Bench', api:'CurioidWorkshop.convert() / CurioidWorkshop.run()', kind:'kernel-capability', load:'when-requested', privacy:'local-only', capabilities:['JSON-format/minify','JSON↔CSV','CSV↔TSV'], limits:{inputCharacters:1000000,outputBytes:3670016}, consumers:['GLITCHYARD','Visitor Toolbox Text Lab','Image Lab metadata tools','future data utilities'] }),
        makeSharedResource({ id:'thumbnail-forge', name:'Local Thumbnail Forge', api:"CurioidWorkshop.run('workshop.image-thumbnail', input, experienceId)", kind:'kernel-capability', load:'when-requested', privacy:'local-only', capabilities:['decode-image-artifact','resize','WebP-thumbnail'], limits:{sourceBytes:33554432,maxDimension:2048}, consumers:['Image Lab','Poster Press','asset-library workflows'] }),
        makeSharedResource({ id:'artifact-inspector', name:'Artifact Inspector', api:"CurioidWorkshop.run('workshop.inspect-artifact', input, experienceId)", kind:'kernel-capability', load:'when-requested', privacy:'local-only', capabilities:['artifact-metadata','provenance','bounded-text-preview'], consumers:['GLITCHYARD','creative workspaces','Sandbox'] }),
        makeSharedResource({ id:'approved-workflows', name:'Approval-Driven Workflow Engine', api:'CurioidWorkflowEngine', kind:'shared-local-engine', load:'on-demand', privacy:'local-only', capabilities:['validated-steps','manual-approval','history','import-export'], limitations:['never silently runs destructive or unapproved steps'], consumers:['GLITCHYARD','creative workspaces','Sandbox'] }),
        makeSharedResource({ id:'local-data-services', name:'Owner-Scoped Local Data Services', api:'CurioidLocalServices.forExperience(experienceId)', kind:'shared-local-storage', load:'core', privacy:'owner-scoped-local-only', capabilities:['private-records','collections','schedule','asset-metadata','notifications','search','backup-and-restore','change-subscriptions'], limits:{recordsPerOwner:2000,bytesPerOwner:33554432}, limitations:['each client is bound to an active owner runtime and version','data is not automatically shared across experiences'], consumers:['Doors98','HYPNOGRAFT','Aether','Umbra','AURA','food workspace','future local-first apps'] }),
        makeSharedResource({ id:'kernel-artifact-exchange', name:'Kernel Artifact & Approved Exchange', api:'CurioidKernel.createArtifact() / CurioidExchange.getHandoffPlan() / executeHandoff()', kind:'consent-driven-artifact-platform', load:'core', privacy:'explicit-local-handoff', capabilities:['typed-artifacts','provenance','source-and-recipient-tracking','compatibility-plans','idempotent-import','approved-transfer'], limitations:['a receiving app must support the artifact type','cross-app imports require compatible routes and explicit approval','destructive imports require an additional confirmation'], consumers:['creative workspaces','Echonoise Studio','Umbra','Aether','HYPNOGRAFT','Sandbox'] }),
        makeSharedResource({ id:'motion-governor', name:'Shared Motion & Performance Governor', api:'CurioidMotion / CurioidPerformance', kind:'shared-runtime', load:'core', privacy:'local-only', capabilities:['reduced-motion','frame-rate-governor','visibility-aware-scheduling','canvas-lifecycle'], consumers:['canvas-based creative tools','music visualizers','operating-system desktops','games'] }),
        makeSharedResource({ id:'spark-wallet', name:'Persistent Sparks Wallet', api:'CurioidSparks', kind:'shared-economy-bridge', load:'core', privacy:'local-only', capabilities:['wallet-read','approved-reward-bridge'], limitations:['Sparks are persistent platform currency; Run Chits and Stability remain separate and must never be substituted'], consumers:['explicitly approved platform reward surfaces'] })
      ]);
      const CURIOID_WORLD_DEFINITIONS = Object.freeze([
        Object.freeze({ id: 'dead-interface', name: 'Doors98', summary: 'A retro desktop with its own rooms, keys and local C: memory.', mark: '▤' }),
        Object.freeze({ id: 'food-alchemy', name: 'Food Foundry', summary: 'An open-ended discovery kitchen with optional six-service Expeditions.', mark: '🥘' }),
        Object.freeze({ id: 'echonoise-os', name: 'Echonoise Studio', summary: 'A music-making environment for songs, sessions and voice experiments.', mark: '♫' }),
        Object.freeze({ id: 'umbra-os', name: 'Umbra', summary: 'A sovereign photographic editor for layers, light and texture.', mark: '◐' }),
        Object.freeze({ id: 'aether-os', name: 'Aether', summary: 'A spatial canvas for notes, links, files and connected ideas.', mark: '✧' }),
        Object.freeze({ id: 'aura-synthesis', name: 'AURA', summary: 'A managed creative administration environment with structured tasking and local standing records.', mark: '◈' }),
        Object.freeze({ id: 'hypnograft', name: 'HYPNOGRAFT', summary: 'A specialist creative development environment connecting research, visual, sound and production work.', mark: '✧' })
      ]);
      const CURIOID_WORLD_BY_ID = new Map(CURIOID_WORLD_DEFINITIONS.map(world => [world.id, world]));
      const CURIOID_RELATED_PROJECTS = Object.freeze({
        'dead-interface': ["sandbox-os", "hypnograft", "aura-synthesis"],
        'food-alchemy': ["aether-os", "color-alchemist", "echonoise-os"],
        'echonoise-os': ["frequency-garden", "dark-looper", "orbit-choir", "hypnograft"],
        'umbra-os': ["chroma-loom", "afterimage-studio", "poster-press", "hypnograft"],
        'aether-os': ["dream-index", "idea-tumbler", "hypnograft"],
        'aura-synthesis': ["idea-tumbler", "type-foundry", "hypnograft"],
        'hypnograft': ["aether-os", "umbra-os", "echonoise-os", "sandbox-os"],
        'sandbox-os': ["dead-interface", "hypnograft", "aura-synthesis"],
        'museum-almost': ["impossible-objects", "dream-index", "atlas-unclaimed"],
        'unbuilt-tomorrow': ["idea-tumbler", "hypnograft", "pattern-engine"],
        'missing-minutes': ["room-remembers", "pendulum-choir", "dream-index"],
        'unreturned-doors': ["dead-interface", "sandbox-os", "gravity-garden"],
        'atlas-unclaimed': ["dream-index", "gravity-garden", "pixel-weather"],
        'kineta-hyperion': ["gravity-garden", "borrowed-gravity", "organic-errors"],
        'oddity-lab': ["faultline-portrait", "impossible-objects", "organic-errors"],
        'gravity-garden': ["kineta-hyperion", "pendulum-choir", "pixel-weather"],
        'pattern-engine': ["texture-press", "strata-loom", "shape-composer"],
        'impossible-objects': ["museum-almost", "vector-mark-studio", "shape-composer"],
        'pixel-weather': ["velvet-weather", "gradient-atlas", "dream-index"],
        'dream-index': ["atlas-unclaimed", "idea-tumbler", "gravity-garden"],
        'pendulum-choir': ["orbit-choir", "tide-signal", "frequency-garden"],
        'duo': ["curioids", "pocket-universe", "spark-palace"],
        'spark-palace': ["duo", "one-button-ritual", "curioids"],
        'curioids': ["duo", "spark-palace", "pocket-universe"],
        'pocket-universe': ["gravity-garden", "borrowed-gravity", "duo"],
        'one-button-ritual': ["last-corridor", "unreliable-lift", "spark-palace"],
        'last-corridor': ["borrowed-gravity", "room-remembers", "duo"],
        'borrowed-gravity': ["kineta-hyperion", "last-corridor", "gravity-garden"],
        'room-remembers': ["missing-minutes", "moth-census", "pendulum-choir"],
        'unreliable-lift': ["borrowed-gravity", "one-button-ritual", "gravity-garden"],
        'moth-census': ["room-remembers", "pixel-weather", "organic-errors"],
        'chroma-loom': ["color-alchemist", "chromatic-fossils", "pattern-engine", "umbra-os"],
        'chromatic-fossils': ["palette-extractor", "strata-loom", "umbra-os"],
        'organic-errors': ["kineta-hyperion", "pixel-sort-lab", "shape-composer"],
        'afterimage-studio': ["umbra-os", "pixel-sort-lab", "contact-sheet"],
        'faultline-portrait': ["oddity-lab", "negative-space", "vector-mark-studio"],
        'velvet-weather': ["pixel-weather", "gradient-atlas", "motion-residue"],
        'strata-loom': ["chromatic-fossils", "texture-press", "pattern-engine"],
        'motion-residue': ["dark-looper", "orbit-choir", "afterimage-studio"],
        'negative-space': ["faultline-portrait", "layout-composer", "poster-press"],
        'dark-looper': ["frequency-garden", "echonoise-os", "motion-residue"],
        'frequency-garden': ["dark-looper", "listening-room", "orbit-choir"],
        'listening-room': ["frequency-garden", "tide-signal", "echonoise-os"],
        'orbit-choir': ["pendulum-choir", "dark-looper", "motion-residue"],
        'tide-signal': ["listening-room", "pendulum-choir", "echonoise-os"],
        'vanta-deck': ["devtoys", "shape-composer", "hypnograft"],
        'devtoys': ["vanta-deck", "idea-tumbler", "hypnograft"],
        'color-alchemist': ["palette-extractor", "gradient-atlas", "chroma-loom"],
        'type-foundry': ["layout-composer", "poster-press", "icon-set-studio"],
        'idea-tumbler': ["hypnograft", "aether-os", "unbuilt-tomorrow"],
        'texture-press': ["strata-loom", "chromatic-fossils", "organic-errors"],
        'sprite-sheet-studio': ["shape-composer", "icon-set-studio", "duo"],
        'vector-mark-studio': ["icon-set-studio", "layout-composer", "impossible-objects"],
        'layout-composer': ["type-foundry", "poster-press", "negative-space"],
        'palette-extractor': ["color-alchemist", "chromatic-fossils", "umbra-os"],
        'gradient-atlas': ["color-alchemist", "velvet-weather", "pixel-weather"],
        'contact-sheet': ["afterimage-studio", "palette-extractor", "print-room"],
        'pixel-sort-lab': ["organic-errors", "afterimage-studio", "motion-residue"],
        'shape-composer': ["pattern-engine", "sprite-sheet-studio", "kineta-hyperion"],
        'icon-set-studio': ["vector-mark-studio", "type-foundry", "layout-composer"],
        'print-room': ["poster-press", "contact-sheet", "umbra-os"],
        'poster-press': ["type-foundry", "layout-composer", "print-room", "umbra-os"]
      });
      const CURIOID_NATIVE_ADAPTER_PROFILES = Object.freeze({
        'dead-interface': Object.freeze({ id:'doors98-native', name:'Doors98 Native Adapter', artifactTypes:Object.freeze(['doors98/keys','echonoise/lyric-study','echonoise/sound-palette','echonoise/songbook','echonoise/session','nourish/collection','umbra/palette','aether/knowledge-collection','aura/creative-output']), exportArtifactTypes:Object.freeze(['doors98/keys']) }),
        'food-alchemy': Object.freeze({ id:'nourish-native', name:'Food Foundry Native Adapter', artifactTypes:Object.freeze(['nourish/collection','echonoise/lyric-study','echonoise/sound-palette','echonoise/songbook','echonoise/session','umbra/palette','aether/knowledge-collection','doors98/keys','aura/creative-output']), exportArtifactTypes:Object.freeze(['nourish/collection']) }),
        'echonoise-os': Object.freeze({ id:'echonoise-native', name:'Echonoise Native Adapter', artifactTypes:Object.freeze(['echonoise/songbook','echonoise/session','echonoise/lyric-study','echonoise/sound-palette','aether/knowledge-collection','nourish/collection','umbra/palette','doors98/keys','aura/creative-output']), exportArtifactTypes:Object.freeze(['echonoise/session', 'echonoise/songbook', 'echonoise/lyric-study', 'echonoise/sound-palette']) }),
        'umbra-os': Object.freeze({ id:'umbra-native', name:'UMBRA Native Adapter', artifactTypes:Object.freeze(['umbra/project','umbra/palette','echonoise/lyric-study','echonoise/sound-palette','aether/knowledge-collection','nourish/collection','doors98/keys','aura/creative-output']), exportArtifactTypes:Object.freeze(['umbra/project', 'umbra/palette']) }),
        'aether-os': Object.freeze({ id:'aether-native', name:'Aether Native Adapter', artifactTypes:Object.freeze(['aether/knowledge-collection','echonoise/lyric-study','echonoise/sound-palette','echonoise/songbook','echonoise/session','nourish/collection','umbra/project','umbra/palette','doors98/keys','aura/creative-output']), exportArtifactTypes:Object.freeze(['aether/knowledge-collection']) }),
        'aura-synthesis': Object.freeze({ id:'aura-native', name:'AURA Native Adapter', artifactTypes:Object.freeze(['aura/creative-output','aura/release-dossier','echonoise/lyric-study','echonoise/sound-palette','echonoise/songbook','echonoise/session','nourish/collection','umbra/project','umbra/palette','aether/knowledge-collection','doors98/keys']), exportArtifactTypes:Object.freeze(['aura/creative-output', 'aura/release-dossier']) }),
        'hypnograft': Object.freeze({ id:'hypnograft-native', name:'HYPNOGRAFT Native Adapter', artifactTypes:Object.freeze(['hypnograft/project','doors98/keys','nourish/collection','echonoise/session','echonoise/songbook','echonoise/lyric-study','echonoise/sound-palette','umbra/project','umbra/palette','aether/knowledge-collection','aura/creative-output','aura/release-dossier']), exportArtifactTypes:Object.freeze(['hypnograft/project']) })
      });
      const CURIOID_PROJECT_PROFILES = new Map();
      for (const category of CATEGORIES) {
        for (const [order, id] of category.rooms.entries()) {
          const isWorld = CURIOID_WORLD_BY_ID.has(id);
          const isHostedEnvironment = id === 'sandbox-os';
          const adapter = CURIOID_NATIVE_ADAPTER_PROFILES[id] || null;
          const related = CURIOID_RELATED_PROJECTS[id] || category.rooms
            .map((candidate, candidateOrder) => ({ candidate, distance: Math.abs(candidateOrder - order) }))
            .filter(item => item.candidate !== id)
            .sort((a, b) => a.distance - b.distance)
            .slice(0, 2).map(item => item.candidate);
          CURIOID_PROJECT_PROFILES.set(id, Object.freeze({
            role: isWorld ? 'independent-operating-system' : isHostedEnvironment ? 'hosted-environment' : 'independent-project',
            systemKind: isWorld ? 'operating-system' : isHostedEnvironment ? 'environment' : 'experience',
            hostExperienceId: isHostedEnvironment ? 'dead-interface' : null,
            nativeArtifactAdapter: adapter ? adapter.id : null,
            kernel: Object.freeze({
              registeredExperience: true,
              eventBus: true,
              artifactStore: true,
              nativeCapabilities: Object.freeze(adapter ? ['native-artifact-adapter', ...(adapter.exportArtifactTypes || adapter.artifactTypes)] : [])
            }),
            exchange: Object.freeze({
              status: isWorld ? 'taskbar-integrated' : 'not-mounted',
              inboxId: isWorld ? `os:${id}` : null,
              artifactBridge: isWorld ? 'explicit-kernel-grant' : 'not-connected',
              nativeAdapters: Object.freeze(adapter ? [adapter.id] : []),
              nativeAdapterState: adapter ? 'available-on-world-mount' : 'none',
              nativeArtifactTypes: Object.freeze(adapter ? [...(adapter.exportArtifactTypes || adapter.artifactTypes)] : []),
              acceptedArtifactTypes: Object.freeze(adapter ? [...adapter.artifactTypes] : [])
            }),
            nativeAdapter: adapter ? Object.freeze({ id:adapter.id, name:adapter.name, artifactTypes:adapter.artifactTypes, exportArtifactTypes:adapter.exportArtifactTypes || adapter.artifactTypes, artifactTypeVersion:'1.0.0', activation:'registers-when-world-is-open' }) : null,
            workflow: Object.freeze({ available: true, engineId: 'curioid-workflows', approval: 'required-for-every-step', adapterActivation: isWorld ? 'registers-when-world-is-open' : 'not-a-native-os-adapter' }),
            sharedServices: Object.freeze({
              availableThroughKernel: true,
              access: 'public-capability',
              entryPoint: isWorld ? 'System Center' : 'Kernel API',
              serviceIds: Object.freeze(CURIOID_SHARED_SERVICES.map(service => service.id))
            }),
            relatedProjectIds: Object.freeze(
              [...new Set(related
                .map(candidate => WORKSPACE_APP_ALIASES[candidate]?.parentId || candidate)
                .filter(candidate => candidate !== id && (category.rooms.includes(candidate) || CATEGORIES.some(group => group.rooms.includes(candidate) || (group.crossListed || []).includes(candidate)))))].slice(0, 4)
            )
          }));
        }
      }

      // Stable catalogue contract, now versioned with integration metadata.
      // Existing room IDs, ordering and launch behavior remain unchanged.
      const CURIOID_CATALOGUE = Object.freeze({
        schemaVersion: 11,
        applicationLibrary: Object.freeze({ version:'2.1.0', scope:'bundled-local-projects-and-installed-local-packages', personalCollectionStorage:'curioid-universal-app-library-v1', externalPackagePolicy:'declarative-data-only', packageFormat:'curioid-app-package', packageSchemaVersion:1, execution:'bundled-modules-and-safe-built-in-package-runtime' }),
        projectCount: new Set(CATEGORIES.flatMap(category => category.rooms)).size,
        workspaceModeCount: Object.keys(WORKSPACE_APP_ALIASES).length,
        experienceIdentityCount: new Set([...CATEGORIES.flatMap(category => category.rooms), ...Object.keys(WORKSPACE_APP_ALIASES)]).size,
        worlds: CURIOID_WORLD_DEFINITIONS,
        sharedServices: CURIOID_SHARED_SERVICES,
        sharedResources: CURIOID_SHARED_RESOURCES,
        extensionSDK: Object.freeze({ version:'2.0.0', connectProtocol:'curioid-connect', connectVersion:'1.0.0', manifestFormat:'curioid-connect-manifest', manifestSchemaVersion:1, packageFormat:'curioid-os-package', backupFormat:'curioid-os-backup', localWorldsPrivate:true, localServices:CURIOID_LOCAL_DATA_SERVICES, supports:{ html:true, css:true, javascript:true, bundledAssets:true, localStorage:true, kernelCapabilities:true, capabilityContracts:true, typedEvents:true, typedMessages:true, nativeExchangeAdapters:true, workflowParticipation:true, localBackups:true, reviewSubmissions:true }, publication:'manual-human-review' }),
        categories: Object.freeze(CATEGORIES.map(category => Object.freeze({
          id: category.id, title: category.title, description: category.description,
          projectIds: Object.freeze([...new Set([...category.rooms, ...(category.crossListed || [])])])
        }))),
        workspaceModes: Object.freeze(Object.entries(WORKSPACE_APP_ALIASES).map(([id, alias]) => {
          const info = ROOM_INFO[id] || {};
          const parent = ROOM_INFO[alias.parentId] || {};
          const category = CATEGORIES.find(group => group.rooms.includes(alias.parentId));
          return Object.freeze({
            id, title: projectDisplayTitle(id, info.title || id), originalTitle: info.title || id,
            description: info.description || '', details: info.copy || '',
            category: category?.id || 'creative-tools', categoryTitle: category?.title || 'Creative Workspaces',
            parentId: alias.parentId, modeId: alias.modeId, launchType: 'workspace-mode', icon: ROOM_ICON_BY_ID[id] || info.icon || '◈'
          });
        })),
        projects: Object.freeze(CATEGORIES.flatMap(category => category.rooms.map((id, order) => {
          const info = ROOM_INFO[id];
          const profile = CURIOID_PROJECT_PROFILES.get(id);
          return Object.freeze({
            id, title: projectDisplayTitle(id, info.title), originalTitle: info.title, description: info.description || '',
            details: info.copy || '', category: category.id, categoryTitle: category.title,
            collections: Object.freeze(CATEGORIES.filter(group => group.rooms.includes(id) || (group.crossListed || []).includes(id)).map(group => group.id)),
            categoryOrder: CATEGORIES.indexOf(category), order,
            module: id, launchType: 'lazy-room-module',
            icon: ROOM_ICON_BY_ID[id] || info.icon || '◈',
            profile
          });
        })))
      });
      window.CurioidCatalogue = CURIOID_CATALOGUE;

      // One origin-scoped lazy loader for the shared English pronunciation and
      // word-intelligence dataset. Apps request the service only when needed;
      // the 3 MB data payload is never part of ordinary homepage startup.
      let curioidWordLibraryPromise = null;
      const ensureCurioidWordLibrary = () => {
        if (window.CURIOID_WORD_INTELLIGENCE && window.CURIOID_ENGLISH_HEADWORDS && window.ECHONOISE_ARPA) {
          return Promise.resolve(window.CURIOID_WORD_INTELLIGENCE);
        }
        if (curioidWordLibraryPromise) return curioidWordLibraryPromise;
        curioidWordLibraryPromise = new Promise((resolve, reject) => {
          const script = document.createElement('script');
          const base = window.CURIOID_PROJECT_ASSET_BASE_URL || new URL('.', document.baseURI || window.location.href).href;
          const url = new URL('apps/audio/vocal-lexicon.js?v=sha256-db9d1122af1a3f47a106e03592703600b6f8a139a0252b9487abfba103ee9af8', base);
          let settled = false;
          const cleanup = () => { window.clearTimeout(timeout); script.removeEventListener('load', onLoad); script.removeEventListener('error', onError); };
          const finish = error => {
            if (settled) return;
            settled = true; cleanup();
            if (error) { try { window.CURIOID_WORD_DATA_ABORT?.(); } catch (_) {} script.remove(); reject(error); return; }
            resolve(window.CURIOID_WORD_INTELLIGENCE);
          };
          const onLoad = () => {
            const ready = window.CURIOID_WORD_DATA_READY;
            if (!ready?.then) { finish(new Error('The local word loader did not expose a readiness promise.')); return; }
            ready.then(() => window.CURIOID_WORD_INTELLIGENCE && window.CURIOID_ENGLISH_HEADWORDS && window.ECHONOISE_ARPA
              ? finish() : finish(new Error('The local word dataset loaded without its expected services.')))
              .catch(error => finish(error instanceof Error ? error : new Error(String(error))));
          };
          const onError = () => finish(new Error('Could not load the verified local CURIOID word dataset.'));
          const timeout = window.setTimeout(() => finish(new Error('The local word dataset request timed out after 25 seconds. Try again.')), 25000);
          script.crossOrigin = 'anonymous';
          script.integrity = 'sha384-ohMjaKyYZ6yM6IcwPEzTYnCnD12rRxoZkHhqAQ1ZYT7oa5jGgNL32N0l2jrhPR5o';
          script.referrerPolicy = 'strict-origin-when-cross-origin';
          script.setAttribute('data-cfasync', 'false');
          script.src = url.href; script.async = true;
          script.addEventListener('load', onLoad, { once: true });
          script.addEventListener('error', onError, { once: true });
          try { document.head.appendChild(script); } catch (error) { finish(error instanceof Error ? error : new Error(String(error))); }
        }).catch(error => { curioidWordLibraryPromise = null; throw error; });
        return curioidWordLibraryPromise;
      };
      window.CurioidWordServices = Object.freeze({
        version: '1.0.0',
        ensure: ensureCurioidWordLibrary,
        isReady: () => Boolean(window.CURIOID_WORD_INTELLIGENCE && window.CURIOID_ENGLISH_HEADWORDS && window.ECHONOISE_ARPA),
        getMetadata: () => window.ECHONOISE_LEXICON_META || null
      });

      // Either load order is valid: the local Connect adapter may arrive before
      // or after the catalogue. Synchronize only declarative metadata, never grants.
      if (window.CurioidConnect) {
        try { window.CurioidConnect.syncCatalogue(CURIOID_CATALOGUE); }
        catch (error) { console.warn('CURIOID Connect catalogue metadata is pending:', error); }
      }
      window.CURIOID_PUBLISHER_EMAIL = 'ninewinters@hotmail.com'; // Public address for manual human review submissions.
      window.CurioidUniverse = Object.freeze({
        version: '1.6.0',
        connectProtocol: 'curioid-connect',
        connectVersion: '1.0.0',
        catalogue: CURIOID_CATALOGUE,
        getProject(id) { const key=String(id); return CURIOID_CATALOGUE.projects.find(project => project.id === key) || CURIOID_CATALOGUE.workspaceModes.find(mode => mode.id === key) || null; },
        getWorlds() { return CURIOID_WORLD_DEFINITIONS; },
        getSharedServices() { return CURIOID_SHARED_SERVICES; },
        getSharedResources() { return CURIOID_SHARED_RESOURCES; },
        getActivity() { return window.CurioidExchange?.getOverview?.() || Promise.resolve(null); }
      });

      const $ = (selector, root = document) => root.querySelector(selector);
      const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
      if (!window.CurioidSharedResources) {
        Object.defineProperty(window, 'CurioidSharedResources', { configurable:false, enumerable:false, writable:false, value:Object.freeze({
          version:'1.1.0',
          list:() => CURIOID_SHARED_RESOURCES,
          get:id => CURIOID_SHARED_RESOURCES.find(item => item.id === String(id)) || null,
          find(query,limit=8) {
            const terms=String(query||'').toLowerCase().trim().slice(0,160).split(/\s+/).filter(Boolean).slice(0,8);
            if(!terms.length)return[];
            const cap=Math.max(1,Math.min(20,Number(limit)||8));
            return CURIOID_SHARED_RESOURCES.map(item=>{
              const haystack=[item.id,item.name,item.api,item.kind,item.privacy,...(item.capabilities||[]),...(item.consumers||[]),...(item.limitations||[])].join(' ').toLowerCase();
              const score=terms.reduce((sum,term)=>sum+(haystack.includes(term)?(item.id.includes(term)?4:item.name.toLowerCase().includes(term)?3:1):0),0);
              return{item,score};
            }).filter(record=>record.score>0).sort((a,b)=>b.score-a.score||a.item.name.localeCompare(b.item.name)).slice(0,cap).map(record=>record.item);
          }
        }) });
      }
      const settingsToggle = $("#curioidSettingsToggle");
      const settingsMenu = $("#curioidSettingsMenu");
      const setSettingsMenuOpen = open => {
        if (!settingsToggle || !settingsMenu) return;
        const next = Boolean(open);
        settingsMenu.hidden = !next;
        settingsToggle.setAttribute("aria-expanded", String(next));
        settingsToggle.setAttribute("aria-label", next ? "Close site settings" : "Open site settings");
      };
      settingsToggle?.addEventListener("click", () => setSettingsMenuOpen(settingsMenu?.hidden));
      document.addEventListener("pointerdown", event => {
        if (settingsMenu && !settingsMenu.hidden && !event.target?.closest?.(".topbar-settings-wrap")) setSettingsMenuOpen(false);
      }, true);
      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && settingsMenu && !settingsMenu.hidden) {
          setSettingsMenuOpen(false);
          settingsToggle?.focus({preventScroll:true});
        }
      });
      const motionToggle = $("#motionToggle");
      const initialMotionPreference = (() => {
        try { const saved = localStorage.getItem("curioid-motion-enabled"); if (saved === "1") return true; if (saved === "0") return false; } catch (_) {}
        return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      })();
      window.CurioidMotionInitial = initialMotionPreference;
      function syncMotionToggle() {
        const enabled = window.CurioidMotion ? window.CurioidMotion.enabled : Boolean(window.CurioidMotionInitial);
        const text = enabled ? "Motion ON" : "Motion OFF";
        for (const control of [motionToggle, ...$$('[data-motion-toggle-mirror]')].filter(Boolean)) {
          control.textContent = text;
          control.setAttribute("aria-pressed", String(enabled));
          control.setAttribute("aria-label", enabled ? "Pause animated projects" : "Resume animated projects");
          control.title = enabled ? "Pause all decorative and canvas motion" : "Resume all animated projects";
        }
      }
      motionToggle.addEventListener("click", () => {
        const next = window.CurioidMotion ? window.CurioidMotion.toggle() : !Boolean(window.CurioidMotionInitial);
        window.CurioidMotionInitial = next;
        try { localStorage.setItem("curioid-motion-enabled", next ? "1" : "0"); } catch (_) {}
        syncMotionToggle();
        showToast(next ? "Motion is on." : "Motion is paused.");
      });
      $$('[data-motion-toggle-mirror]').forEach(control => control.addEventListener('click', () => motionToggle.click()));
      document.addEventListener("curioid:motionchange", syncMotionToggle);
      syncMotionToggle();

      const toast = $("#toast");
      let toastTimer = 0, lastToastMessage = '', lastToastAt = 0;
      function showToast(message, options = {}) {
        const text = String(message || '').trim().slice(0, 260);
        if (!text || !toast) return false;
        const now = Date.now(), quietMs = Math.max(0, Number(options.quietMs ?? 18000));
        // Repeated read-only / unavailable / permission notices are useful once,
        // not every time a visitor presses the same control.
        if (!options.force && text === lastToastMessage && now - lastToastAt < quietMs) return false;
        lastToastMessage = text; lastToastAt = now;
        toast.textContent = text;
        toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove("show"), 2500);
        return true;
      }
      async function copyProjectLink(roomId) {
        const info = ROOM_INFO[roomId];
        if (!info) { showToast("That project link is unavailable."); return; }
        const url = new URL(window.location.href);
        url.hash = `curioid=${encodeURIComponent(roomId)}`;
        let copied = false;
        try {
          if (navigator.clipboard?.writeText && window.isSecureContext) {
            await navigator.clipboard.writeText(url.href);
            copied = true;
          }
        } catch (_) {}
        if (!copied) {
          const previousFocus = document.activeElement;
          const field = document.createElement("textarea");
          field.value = url.href;
          field.setAttribute("readonly", "");
          field.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
          document.body.appendChild(field);
          field.select();
          try { copied = document.execCommand("copy"); } catch (_) { copied = false; }
          field.remove();
          if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
        }
        showToast(copied ? `Direct link copied for ${info.title}.` : "Could not copy the link. Check your browser permissions.");
      }

      // Site-level notifications stay in memory for this page session. Only
      // meaningful warnings/recovery events are promoted from ordinary toasts.
      const siteNotifications = [];
      let siteNotificationUnread = 0;
      const notificationBell = $("#notificationBell");
      const notificationPanel = $("#notificationPanel");
      const notificationList = $("[data-notification-list]");
      const notificationActivityView = $("#notificationActivityView");
      const notificationUpdatesView = $("#notificationUpdatesView");
      const notificationCount = $("#notificationCount");
      let activeNotificationTab = "activity";
      function setNotificationTab(tab) {
        activeNotificationTab = tab === "updates" ? "updates" : "activity";
        const updates = activeNotificationTab === "updates";
        if (notificationActivityView) notificationActivityView.hidden = updates;
        if (notificationUpdatesView) notificationUpdatesView.hidden = !updates;
        notificationPanel?.querySelectorAll("[data-notification-tab]").forEach(button => {
          const selected = button.dataset.notificationTab === activeNotificationTab;
          button.setAttribute("aria-selected", String(selected));
          button.tabIndex = selected ? 0 : -1;
        });
        const actions = notificationPanel?.querySelector(":scope > header > div:last-child");
        if (actions) actions.hidden = updates;
      }
      function renderSiteNotifications() {
        if (!notificationList) return;
        notificationList.replaceChildren();
        if (!siteNotifications.length) {
          const empty = document.createElement('p'); empty.className = 'site-notification-empty';
          empty.textContent = "You are all caught up."; notificationList.appendChild(empty);
        } else {
          siteNotifications.forEach(item => {
            const button = document.createElement('button'); button.type = 'button';
            button.className = `site-notification-item${item.read ? '' : ' is-unread'}`;
            button.dataset.notificationId = item.id;
            const head = document.createElement('span'); head.className = 'site-notification-item-head';
            const source = document.createElement('b'); source.textContent = item.sourceName;
            const time = document.createElement('time'); time.dateTime = new Date(item.createdAt).toISOString();
            time.textContent = new Date(item.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
            head.append(source,time);
            const message = document.createElement('p'); message.textContent = item.message;
            button.append(head,message); notificationList.appendChild(button);
          });
        }
        const count = siteNotificationUnread;
        if (notificationCount) { notificationCount.hidden = count < 1; notificationCount.textContent = count > 99 ? '99+' : String(count); }
        notificationBell?.setAttribute('aria-label', count ? `Notifications, ${count} unread` : 'Notifications');
      }
      function addSiteNotification(message, sourceId = '', options = {}) {
        const text = String(message ?? '').trim().slice(0, 420);
        const important = options.force === true || /failed|failure|could not|cannot|blocked|corrupt|damaged|recovery|denied|quota|unavailable|needs attention|warning|error|restore/i.test(text);        if (!text || !important) return;
        const source = ROOM_INFO[sourceId];
        const id = (window.crypto?.randomUUID?.() || `notice-${Date.now()}-${Math.random().toString(36).slice(2,8)}`);
        siteNotifications.unshift({ id, message:text, sourceId:ROOM_INFO[sourceId] ? sourceId : '', sourceName: source ? projectDisplayTitle(sourceId, source.title) : 'CURIOID', createdAt:Date.now(), read:false });
        const removed = siteNotifications.splice(40);
        siteNotificationUnread = Math.max(0, siteNotificationUnread - removed.filter(item => !item.read).length);
        siteNotificationUnread = Math.min(99, siteNotificationUnread + 1);
        renderSiteNotifications();
      }
      window.CurioidNotifications = Object.freeze({
        notify(message, options = {}) { addSiteNotification(message, options.sourceId || '', {force:true}); },
        getUnreadCount() { return siteNotificationUnread; }
      });
      function setNotificationPanel(open) {
        if (!notificationPanel || !notificationBell) return;
        notificationPanel.hidden = !open;
        notificationBell.setAttribute('aria-expanded', String(Boolean(open)));
        if (open) renderSiteNotifications();
      }
      setNotificationTab("activity");
      notificationBell?.addEventListener('click', () => setNotificationPanel(notificationPanel.hidden));
      notificationPanel?.addEventListener('click', event => {
        const tab = event.target.closest('[data-notification-tab]');
        if (tab) { setNotificationTab(tab.dataset.notificationTab); return; }
        const action = event.target.closest('[data-notification-read-all],[data-notification-clear],[data-notification-id]');
        if (!action) return;
        if (action.matches('[data-notification-read-all]')) {
          siteNotifications.forEach(item => { item.read = true; }); siteNotificationUnread = 0; renderSiteNotifications(); return;
        }
        if (action.matches('[data-notification-clear]')) { siteNotifications.length = 0; siteNotificationUnread = 0; renderSiteNotifications(); return; }
        const item = siteNotifications.find(entry => entry.id === action.dataset.notificationId);
        if (item) {
          if (!item.read) { item.read = true; siteNotificationUnread = Math.max(0, siteNotificationUnread - 1); }
          renderSiteNotifications(); setNotificationPanel(false);
          if (item.sourceId && typeof openUniverseProject === 'function') openUniverseProject(item.sourceId);
        }
      });
      notificationPanel?.addEventListener('keydown', event => {
        const current = event.target.closest?.('[data-notification-tab]');
        if (!current) return;
        const tabs = [...notificationPanel.querySelectorAll('[data-notification-tab]')];
        const index = tabs.indexOf(current);
        let next = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        setNotificationTab(tabs[next].dataset.notificationTab);
        tabs[next].focus();
      });
      document.addEventListener('pointerdown', event => {
        if (notificationPanel && !notificationPanel.hidden && !event.target?.closest?.('.topbar-notification-wrap')) setNotificationPanel(false);
      }, true);
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && notificationPanel && !notificationPanel.hidden) { setNotificationPanel(false); notificationBell?.focus({preventScroll:true}); }
      });
      window.addEventListener('curioid:notification', event => {
        const detail = event.detail || {};
        addSiteNotification(detail.message, detail.sourceId || '', {force:true});
      });
      window.addEventListener('curioid:vault-notice', event => {
        const message = event.detail?.message;
        if (message) addSiteNotification(message, '', {});
      });
      const controlCenter = $('#siteControlCenter');
      const appDisplayScale = $('[data-app-display-scale]', controlCenter);
      const motionFrameRate = $('[data-motion-frame-rate]', controlCenter);
      const applyAppDisplayScale = value => {
        const allowed = new Set(['0.8','0.9','1','1.1','1.2','1.3']);
        const next = allowed.has(String(value)) ? String(value) : '1';
        document.documentElement.style.setProperty('--curioid-app-display-scale', next);
        if (appDisplayScale) appDisplayScale.value = next;
        return next;
      };
      const applyMotionFrameRate = value => {
        const next = Number(value) === 30 ? '30' : '60';
        if (motionFrameRate) motionFrameRate.value = next;
        try {
          localStorage.setItem('curioid-motion-fps-v1', next);
          localStorage.setItem('curioid-motion-fps-choice-v2', next);
        } catch (_) {}
        window.CurioidMotion?.setFrameRate?.(Number(next));
        return next;
      };
      let savedDisplayScale = '1';
      try { savedDisplayScale = localStorage.getItem('curioid-app-display-scale-v1') || '1'; } catch (_) {}
      applyAppDisplayScale(savedDisplayScale);
      let savedMotionFps = '30';
      try { savedMotionFps = localStorage.getItem('curioid-motion-fps-choice-v2') || '30'; } catch (_) {}
      applyMotionFrameRate(savedMotionFps);
      appDisplayScale?.addEventListener('change', () => {
        const next = applyAppDisplayScale(appDisplayScale.value);
        try { localStorage.setItem('curioid-app-display-scale-v1', next); } catch (_) {}
      });
      motionFrameRate?.addEventListener('change', () => applyMotionFrameRate(motionFrameRate.value));
      document.addEventListener('curioid:motionfpschange', event => {
        if (motionFrameRate) motionFrameRate.value = Number(event.detail?.fps) === 30 ? '30' : '60';
      });
      const controlStorage = $('[data-control-storage]', controlCenter);
      const controlShortcuts = $('[data-control-shortcuts]', controlCenter);
      const storageMeter = $('[data-storage-meter]', controlCenter);
      const storageMeterFill = $('[data-storage-meter-fill]', controlCenter);
      const storageBreakdown = $('[data-storage-breakdown]', controlCenter);
      const storageWarning = $('[data-storage-warning]', controlCenter);
      const backupHealthButton = $('[data-backup-health-check]', controlCenter);
      const backupHealthStatus = $('[data-backup-health-status]', controlCenter);
      const storageProtectionStatus = $('[data-storage-protection-status]', controlCenter);
      const storageProtectionBadge = $('[data-storage-protection-badge]', controlCenter);
      const storagePersistButton = $('[data-storage-persist-request]', controlCenter);
      const formatStorageSize = bytes => {
        if (!Number.isFinite(bytes) || bytes < 0) return ' - ';
        if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
        return `${(bytes / 1048576).toFixed(bytes >= 10 * 1048576 ? 0 : 1)} MB`;
      };
      async function refreshControlCenter() {
        if (controlShortcuts) controlShortcuts.textContent = `${siteFavorites.length} favorites · ${siteRecents.length} recent`;
        const storage = navigator.storage;
        let estimate = null, persisted = false;
        try {
          const values = await Promise.all([
            storage?.estimate ? storage.estimate().catch(() => null) : Promise.resolve(null),
            storage?.persisted ? storage.persisted().catch(() => false) : Promise.resolve(false)
          ]);
          estimate = values[0]; persisted = values[1] === true;
        } catch (_) {}
        const usage = Number.isFinite(estimate?.usage) ? estimate.usage : null;
        const quota = Number.isFinite(estimate?.quota) && estimate.quota > 0 ? estimate.quota : null;
        if (controlStorage) {
          controlStorage.textContent = usage === null ? 'Browser estimate unavailable' : `${formatStorageSize(usage)} used${quota ? ` of ${formatStorageSize(quota)}` : ''}${persisted ? ' · persistent' : ''}`;
        }
        if (storageMeter && storageMeterFill) {
          const percentage = usage !== null && quota ? Math.max(0, Math.min(100, usage / quota * 100)) : 0;
          storageMeter.setAttribute('aria-valuenow', String(Math.round(percentage)));
          storageMeterFill.style.width = `${percentage.toFixed(1)}%`;
          storageMeterFill.style.opacity = usage !== null && quota ? '1' : '.25';
        }
        if (storageBreakdown) {
          const details = estimate?.usageDetails && typeof estimate.usageDetails === 'object'
            ? Object.entries(estimate.usageDetails).filter(([, value]) => Number.isFinite(value) && value > 0).slice(0, 4).map(([key, value]) => `${key.replace(/([A-Z])/g, ' $1').replace(/^./, letter => letter.toUpperCase())}: ${formatStorageSize(value)}`)
            : [];
          storageBreakdown.textContent = usage === null ? 'Storage estimate unavailable in this browser.' : details.length ? details.join(' · ') : 'Estimated usage across this site’s browser-managed storage.';
        }
        if(storageWarning){
          const ratio=usage!==null&&quota?usage/quota:null;
          storageWarning.dataset.state=ratio===null?'unknown':ratio>=.9?'critical':ratio>=.75?'warning':'normal';
          storageWarning.textContent=ratio===null?'Storage headroom cannot be estimated here. Keep separate backups of important work.':ratio>=.9?`High estimated storage use (${Math.round(ratio*100)}% of the browser-reported quota). Export important work and review large local artifacts before importing more.`:ratio>=.75?`Storage use is elevated (${Math.round(ratio*100)}% of the browser-reported quota). Consider exporting or removing unneeded copies after verifying a backup.`:'No high-usage warning from the available estimate. This is a browser-wide estimate, not a guarantee of available space.';
        }
        if (storageProtectionBadge) {
          storageProtectionBadge.textContent = persisted ? 'PROTECTED' : storage?.persist ? 'NOT PROTECTED' : 'UNAVAILABLE';
          storageProtectionBadge.dataset.state = persisted ? 'granted' : 'unprotected';
        }
        if (storageProtectionStatus) {
          storageProtectionStatus.textContent = persisted
            ? 'The browser has granted persistent storage for this domain. Keep regular backups anyway.'
            : storage?.persist
              ? 'Persistent storage has not been granted. The browser may clear inactive domain data under storage pressure.'
              : 'This browser does not support a persistent-storage request. Export backups regularly.';
        }
        if (storagePersistButton) {
          storagePersistButton.disabled = persisted || typeof storage?.persist !== 'function';
          storagePersistButton.textContent = persisted ? 'Protection already granted' : typeof storage?.persist === 'function' ? 'Request storage protection' : 'Request unavailable';
        }
      }
      storagePersistButton?.addEventListener('click', async () => {
        const storage = navigator.storage;
        if (typeof storage?.persist !== 'function' || storagePersistButton.disabled) return;
        storagePersistButton.disabled = true;
        storagePersistButton.textContent = 'Requesting…';
        if (storageProtectionStatus) storageProtectionStatus.textContent = 'Asking the browser to protect this domain’s storage…';
        try {
          const granted = await storage.persist();
          await refreshControlCenter();
          if (storageProtectionStatus && !granted) storageProtectionStatus.textContent = 'The browser did not grant persistent storage. Your local data remains available, but automatic domain cleanup may still occur. Export important work regularly.';
        } catch (_) {
          await refreshControlCenter();
          if (storageProtectionStatus) storageProtectionStatus.textContent = 'The request could not be completed. Export important work regularly and check your browser storage settings.';
        }
      });
      backupHealthButton?.addEventListener('click',async()=>{
        if(backupHealthButton.disabled)return;
        backupHealthButton.disabled=true;backupHealthButton.setAttribute('aria-busy','true');backupHealthButton.textContent='Verifying…';
        if(backupHealthStatus){backupHealthStatus.textContent='Inspecting local Browser Vault backup artifacts. No data will be changed.';backupHealthStatus.dataset.state='checking';}
        try{
          await ensureProjectAssets();
          const inspect=window.CurioidKernel?.inspectBackupArtifacts;
          if(typeof inspect!=='function')throw new Error('The local backup inspector is not available in this build.');
          const result=await inspect({maxBytes:64*1024*1024});
          if(!result||typeof result!=='object'||typeof result.detail!=='string')throw new Error('The backup inspector returned an invalid result.');
          const when=result.verifiedBackupAt?new Date(result.verifiedBackupAt):null;
          const timeText=when&&Number.isFinite(when.getTime())?` Last verified backup: ${when.toLocaleString()}.`:'';
          if(backupHealthStatus){backupHealthStatus.textContent=`${result.detail}${timeText}`;backupHealthStatus.dataset.state=result.verified>0&&!result.warning?'healthy':'warning';}
        }catch(error){if(backupHealthStatus){backupHealthStatus.textContent=`Backup verification could not complete: ${String(error?.message||error).slice(0,220)}. Your stored backup files were not changed.`;backupHealthStatus.dataset.state='error';}}
        finally{if(backupHealthButton.isConnected){backupHealthButton.disabled=false;backupHealthButton.removeAttribute('aria-busy');backupHealthButton.textContent='Verify full-system backup';}}
      });
      const healthRunButton = $('[data-health-run]', controlCenter);
      const healthRepairButton = $('[data-health-repair]', controlCenter);
      const healthStatus = $('[data-health-status]', controlCenter);
      const healthState = $('[data-health-state]', controlCenter);
      const healthResults = $('[data-health-results]', controlCenter);
      const healthDownloadButton = $('[data-health-download]', controlCenter);
      const healthDetails = $('[data-health-details]', controlCenter);
      const healthDetailsSummary = $('[data-health-details-summary]', controlCenter);
      const HEALTH_MODULE_HASH = '86b98cac7ce6808754b5cd2bc260b185277fb98727c3ed36605176720cdf4a50';
      const HEALTH_MODULE_SRI = 'sha256-hrmMrHzmgIdUtc0rwmCxhSd/uYcnw+02YFF2cgzfSlA=';
      let healthApi = null, healthModulePromise = null, healthFailureReportUrl = null, healthFailureReportFilename = ''; 
      window.addEventListener('pagehide',()=>{if(healthFailureReportUrl){try{URL.revokeObjectURL(healthFailureReportUrl);}catch(_){}healthFailureReportUrl=null;}},{once:true});
      const createHealthApi = () => window.CurioidHealthCheck.create({runButton:healthRunButton,repairButton:healthRepairButton,status:healthStatus,state:healthState,results:healthResults,downloadButton:healthDownloadButton,details:healthDetails,detailsSummary:healthDetailsSummary,formatStorageSize,expectedHealthHash:HEALTH_MODULE_HASH});
      let curioidWorkerRepairPromise = null;
      let curioidAllWorkerRefreshPromise = null;
      async function runCurioidAllWorkerUpdate({rootRegistration=null, targetRelease=null, timeoutMs=18000, requireWaiting=false, activateWaiting=true, requestId=''}={}) {
        const sw=navigator.serviceWorker;
        if(!sw)throw new Error('This browser does not support service workers.');
        const siteRoot=new URL('.',window.location.href),rootPath=siteRoot.pathname,release=String(targetRelease||readCurioidFooterRelease()).slice(0,24);
        if(!isValidCurioidRelease(release))throw new Error('The requested CURIOID release identifier is invalid.');
        const rootUrl=new URL('service-worker-current.js',siteRoot);rootUrl.searchParams.set('release',release);
        const hypnograftScope=new URL('hypnograft/',siteRoot).pathname;
        const registrationPath=registration=>{try{const scope=new URL(registration.scope);return scope.origin===siteRoot.origin?scope.pathname:'';}catch(_){return'';}};
        const registrationsBeforeCleanup=await sw.getRegistrations();
        const candidates=[...new Set([...registrationsBeforeCleanup,...(rootRegistration?[rootRegistration]:[])])];
        const hadHypnograftWorker=candidates.some(item=>registrationPath(item)===hypnograftScope);
        const obsoleteScope=new URL('dream'+'forger/',siteRoot).pathname;
        const obsoleteRegistrations=candidates.filter(item=>registrationPath(item)===obsoleteScope);
        // Remove only empty registrations in CURIOID-owned shell scopes. A browser can
        // retain an abandoned registration with no active/installing/waiting worker;
        // calling update() on it produces an Unknown script URL / Not found failure.
        const emptyShellRegistrations=candidates.filter(item=>{
          const scopePath=registrationPath(item);
          return (scopePath===rootPath||scopePath===hypnograftScope)&&!item.installing&&!item.waiting&&!item.active;
        });
        await Promise.all([...new Set([...obsoleteRegistrations,...emptyShellRegistrations])].map(item=>Promise.resolve(item.unregister()).catch(()=>false)));
        // Always refresh the registration set after cleanup, then register the known
        // release-pinned script URLs instead of updating stale registration objects.
        const registrationsAfterCleanup=await sw.getRegistrations();
        const rootReg=await sw.register(rootUrl.href,{scope:rootPath,updateViaCache:'none'});
        const inSiteScope=[rootReg];
        const expectedWorkers=[{registration:rootReg,url:rootUrl,label:'CURIOID root'}];
        if(hadHypnograftWorker||registrationsAfterCleanup.some(item=>registrationPath(item)===hypnograftScope)){
          const nestedUrl=new URL('hypnograft/sw.js',siteRoot);nestedUrl.searchParams.set('release',release);
          const nestedRegistration=await sw.register(nestedUrl.href,{scope:hypnograftScope,updateViaCache:'none'});
          inSiteScope.push(nestedRegistration);
          expectedWorkers.push({registration:nestedRegistration,url:nestedUrl,label:'HYPNOGRAFT'});
        }
        const isExpectedWorkerScript=(worker,expectedUrl)=>{
          if(typeof worker?.scriptURL!=='string'||!worker.scriptURL)return false;
          let actual=null;try{actual=new URL(worker.scriptURL);}catch(_){}
          return !!actual&&actual.origin===expectedUrl.origin&&actual.pathname===expectedUrl.pathname&&actual.searchParams.get('release')===expectedUrl.searchParams.get('release');
        };
        const waitForWorkerScript=(registration,expectedUrl,label)=>new Promise((resolve,reject)=>{
          let settled=false,timer=0;
          const finish=(error,worker)=>{if(settled)return;settled=true;if(timer)clearTimeout(timer);registration.removeEventListener('updatefound',onUpdateFound);error?reject(error):resolve(worker);};
          const inspect=()=>{
            const installing=registration.installing;
            if(installing){
              if(!isExpectedWorkerScript(installing,expectedUrl)){finish(new Error(label+' registration is installing an unexpected worker script: '+String(installing.scriptURL||'unknown')));return true;}
              finish(null,installing);return true;
            }
            const current=[registration.waiting,registration.active].find(worker=>isExpectedWorkerScript(worker,expectedUrl));
            if(current){finish(null,current);return true;}
            return false;
          };
          const onUpdateFound=()=>{inspect();};
          registration.addEventListener('updatefound',onUpdateFound);
          if(inspect())return;
          timer=setTimeout(()=>finish(new Error(label+' did not install the requested release-pinned worker at '+expectedUrl.pathname+'?release='+encodeURIComponent(expectedUrl.searchParams.get('release')||'')+'. Check that the script is reachable and served as JavaScript.')),Math.min(timeoutMs,8000));
        });
        // register() already runs the service-worker update algorithm. A second
        // refresh can target a legacy registration whose stored script URL is unavailable.
        const prepared=await Promise.all(expectedWorkers.map(async item=>({...item,worker:await waitForWorkerScript(item.registration,item.url,item.label)})));
        const waitForWorkerInstall=(registration)=>new Promise((resolve,reject)=>{
          // A registration may have an older waiting worker while the new script
          // is still installing. Never let the old waiting worker short-circuit
          // this wait or be activated as though it were the newest copy.
          const worker=registration.installing;
          if(!worker)return resolve();
          if(worker.state==='installed'||worker.state==='activated')return resolve();
          if(worker.state==='redundant')return reject(new Error('A CURIOID offline shell update failed during installation.'));
          let settled=false;
          const finish=error=>{if(settled)return;settled=true;clearTimeout(timer);worker.removeEventListener('statechange',onState);error?reject(error):resolve();};
          const onState=()=>{if(worker.state==='installed'||worker.state==='activated')finish();else if(worker.state==='redundant')finish(new Error('A CURIOID offline shell update became redundant during installation.'));};
          const timer=setTimeout(()=>finish(new Error('A CURIOID offline shell did not finish installing. No older waiting copy was activated.')),timeoutMs);
          worker.addEventListener('statechange',onState);onState();
        });
        await Promise.all(inSiteScope.map(waitForWorkerInstall));
        const missingReleaseWorkers=prepared.filter(item=>![item.registration.installing,item.registration.waiting,item.registration.active].some(worker=>isExpectedWorkerScript(worker,item.url)));
        if(missingReleaseWorkers.length)throw new Error('A CURIOID offline shell did not retain the requested release worker: '+missingReleaseWorkers.map(item=>new URL(item.registration.scope).pathname).join(', '));
        const waitingWorkers=inSiteScope.filter(item=>item.waiting).map(registration=>({registration,worker:registration.waiting}));
        if(!waitingWorkers.length){if(requireWaiting)throw new Error('No waiting CURIOID updates remain. Reload to check the current release.');return{activated:false,waiting:false,count:0,scopes:[]};}
        if(!activateWaiting)return{activated:false,waiting:true,count:waitingWorkers.length,scopes:waitingWorkers.map(item=>item.registration.scope)};
        const id=requestId||`curioid-update-${release}-${Date.now()}-${Math.random().toString(36).slice(2,9)}`;
        const expectedScopes=new Set(waitingWorkers.map(item=>item.registration.scope)),acceptedScopes=new Set();
        await new Promise((resolve,reject)=>{
          let settled=false;
          const finish=error=>{if(settled)return;settled=true;clearTimeout(timer);sw.removeEventListener('message',onMessage);error?reject(error):resolve();};
          const timer=setTimeout(()=>finish(new Error('Timed out waiting for all CURIOID offline shells to accept the update.')),12000);
          const onMessage=event=>{
            const data=event.data||{};if(data.requestId!==id||!expectedScopes.has(data.scope))return;
            if(data.type==='CURIOID_UPDATE_BLOCKED'){finish(new Error(data.openTabs===null?'An offline shell could not be activated safely. Close other CURIOID tabs and try again.':`Close your other ${Math.max(1,data.openTabs-1)} CURIOID tab(s), then try again.`));return;}
            if(data.type!=='CURIOID_UPDATE_ACCEPTED')return;
            acceptedScopes.add(data.scope);if(acceptedScopes.size===expectedScopes.size)finish();
          };
          sw.addEventListener('message',onMessage);
          for(const item of waitingWorkers){try{item.worker.postMessage({type:'CURIOID_ACTIVATE_UPDATE',requestId:id});}catch(_){finish(new Error('A waiting CURIOID offline shell could not receive the update request.'));break;}}
        });
        await Promise.all(waitingWorkers.map(({worker})=>new Promise((resolve,reject)=>{
          if(worker.state==='activated')return resolve();
          if(worker.state==='redundant')return reject(new Error('A waiting CURIOID worker was replaced before activation.'));
          let settled=false;
          const finish=error=>{if(settled)return;settled=true;clearTimeout(timer);worker.removeEventListener('statechange',onState);error?reject(error):resolve();};
          const onState=()=>{if(worker.state==='activated')finish();else if(worker.state==='redundant')finish(new Error('A waiting CURIOID worker became redundant before activation.'));};
          const timer=setTimeout(()=>finish(new Error('One of the CURIOID offline shells did not finish activating.')),20000);
          worker.addEventListener('statechange',onState);onState();
        })));
        return{activated:true,waiting:false,count:waitingWorkers.length,scopes:waitingWorkers.map(item=>item.registration.scope)};
      }
      window.CurioidServiceWorkerUpdater=Object.freeze({refreshAll(options={}){
        if(curioidAllWorkerRefreshPromise)return curioidAllWorkerRefreshPromise;
        curioidAllWorkerRefreshPromise=runCurioidAllWorkerUpdate(options).finally(()=>{curioidAllWorkerRefreshPromise=null;});
        return curioidAllWorkerRefreshPromise;
      }});
      async function refreshCurioidWorker({targetRelease=readCurioidFooterRelease(), activateWaiting=true, timeoutMs=12000}={}) {
        return window.CurioidServiceWorkerUpdater.refreshAll({targetRelease,timeoutMs,requireWaiting:false,activateWaiting});
      }
      function scheduleWorkerRecoveryReload() {
        try { sessionStorage.setItem('curioid-worker-recovery-' + readCurioidFooterRelease(),'1'); } catch (_) {}
        const error = new Error('A newer CURIOID offline shell was activated. Reloading this page to reopen project assets from the matching release.');
        error.code = 'CURIOID_SW_RECOVERY_RELOAD';
        setTimeout(() => window.location.reload(), 80);
        return error;
      }
      async function recoverStaleWorkerAfterAssetFailure() {
        if (curioidWorkerRepairPromise) return curioidWorkerRepairPromise;
        if (!navigator.serviceWorker?.controller) return false;
        curioidWorkerRepairPromise = (async () => {
          try {
            let attempted = false;
            try { attempted = sessionStorage.getItem('curioid-worker-recovery-' + readCurioidFooterRelease()) === '1'; } catch (_) {}
            if (attempted) return false;
            const result = await refreshCurioidWorker({activateWaiting:true,timeoutMs:12000});
            if (result.activated) throw scheduleWorkerRecoveryReload();
            if (result.blocked) window.__CURIOID_SW_UPDATE_BLOCKED = result.openTabs;
            return false;
          } catch (error) {
            if (error?.code === 'CURIOID_SW_RECOVERY_RELOAD') throw error;
            return false;
          }
        })();
        return curioidWorkerRepairPromise;
      }
      const ensureHealthApi = () => {
        if (healthApi) return Promise.resolve(healthApi);
        if (window.CurioidHealthCheck?.create) { healthApi=createHealthApi(); return Promise.resolve(healthApi); }
        if (!healthModulePromise) {
          healthModulePromise = new Promise((resolve,reject) => {
            const script=document.createElement('script');
            // Load diagnostics from this deployment, never from the SEO canonical
            // host. This keeps local and GitHub preview testing isolated from live.
            const url=new URL('runtime/diagnostics/health-check.js',new URL('.',window.location.href));
            url.searchParams.set('v',`sha256-${HEALTH_MODULE_HASH}`);
            script.async=true; script.crossOrigin='anonymous'; script.integrity=HEALTH_MODULE_SRI;
            try { script.fetchPriority='high'; } catch (_) {}
            script.referrerPolicy='strict-origin-when-cross-origin'; script.setAttribute('data-cfasync','false');
            const timer=window.setTimeout(()=>{script.remove();reject(new Error('Health Check module request timed out'));},12000);
            script.addEventListener('load',()=>{window.clearTimeout(timer);try{if(!window.CurioidHealthCheck?.create)throw new Error('Health Check module did not initialize');healthApi=createHealthApi();resolve(healthApi);}catch(error){reject(error);}},{once:true});
            script.addEventListener('error',()=>{window.clearTimeout(timer);reject(new Error('Health Check module failed to load. Check health-check.js beside index.html and its HTTP/CSP/SRI response.'));},{once:true});
            script.src=url.href; document.head.appendChild(script);
          }).catch(error=>{healthModulePromise=null;throw error;});
        }
        return healthModulePromise;
      };
      const showHealthModuleError = error => {
        let message=String(error?.message||error).slice(0,220);
        if(window.__CURIOID_SW_UPDATE_BLOCKED!==undefined)message+=' A newer offline shell is waiting, but other CURIOID tabs must be closed before it can activate.';
        if(healthStatus)healthStatus.textContent=`Health Check could not load: ${message}`;
        if(healthState){healthState.textContent='UNAVAILABLE';healthState.dataset.state='issues-found';}
        if(healthResults){const item=document.createElement('li');item.dataset.state='error';const label=document.createElement('b');label.textContent='Health Check module';const detail=document.createElement('span');detail.textContent=message;item.replaceChildren(label,detail);healthResults.replaceChildren(item);}
        if(healthDetailsSummary)healthDetailsSummary.textContent='View diagnostic load details (1 issue)';
        // Minimal fallback report generated by the always-loaded site runtime.
        // This remains downloadable even when health-check.js itself is blocked.
        try {
          const report={title:'CURIOID HEALTH CHECK MODULE FAILURE',generatedAt:new Date().toISOString(),release:document.querySelector('meta[name="curioid-release"]')?.content||'unknown',page:location.href,error:message,secureContext:isSecureContext,online:navigator.onLine,serviceWorker:{controller:navigator.serviceWorker?.controller?.scriptURL||null,registration:navigator.serviceWorker?.getRegistration? 'available':'unavailable'},lastAssetFailure:window.__CURIOID_LAST_ASSET_LOAD_FAILURE||null,resourceErrors:performance.getEntriesByType('resource').filter(entry=>entry.name.includes('/curioid/')).slice(-20).map(entry=>({name:new URL(entry.name).pathname,durationMs:Math.round(entry.duration),transferSize:entry.transferSize||null})),privacy:'Fallback report generated locally. No cookies, passwords, form values, storage contents or project data are included.'};
          if(healthFailureReportUrl){try{URL.revokeObjectURL(healthFailureReportUrl);}catch(_){}}
          const generatedAt = new Date().toISOString();
          healthFailureReportFilename = `CURIOID-Health-Module-Failure-${generatedAt.replace(/[:.]/g,'-')}.txt`;
          const textReport = ['CURIOID HEALTH CHECK REPORT','===========================',`Generated: ${generatedAt}`,`Release: ${report.release}`,`Page: ${report.page}`,'','SUMMARY','-------',`FAIL  Health Check module
      ${report.error}`,'','FULL TECHNICAL DETAILS','----------------------',JSON.stringify(report,null,2),'','PRIVACY',report.privacy].join('\n');
          healthFailureReportUrl=URL.createObjectURL(new Blob(['\ufeff',textReport],{type:'text/plain;charset=utf-8'}));
          if(healthDownloadButton instanceof HTMLAnchorElement){
            healthDownloadButton.href=healthFailureReportUrl;
            healthDownloadButton.download=healthFailureReportFilename;
            healthDownloadButton.setAttribute('aria-disabled','false');
            healthDownloadButton.removeAttribute('tabindex');
            healthDownloadButton.setAttribute('aria-label',`Download ${healthFailureReportFilename}`);
            if(healthRunButton===healthDownloadButton){healthReportReady=true;healthRunButton.textContent='Download TXT report';healthRunButton.setAttribute('aria-disabled','false');healthRunButton.removeAttribute('data-running');}
          }
        } catch(_) {}
      };
      let healthReportReady=false;
      healthRunButton?.addEventListener('click',async(event)=>{
        if(healthReportReady){
          // Keep this as a native anchor activation. projects-core explicitly
          // exempts data-health-download from its Browser Vault download router.
          // Do not preventDefault, replace the href, or revoke the Blob URL here.
          if(healthStatus)healthStatus.textContent='Your browser has been asked to download the TXT report. The download control remains available until you run diagnostics again.';
          return;
        }
        event.preventDefault();
        if(healthRunButton.getAttribute('data-running')==='true')return;
        healthRunButton.setAttribute('data-running','true');healthRunButton.setAttribute('aria-disabled','true');
        healthRunButton.textContent='Loading checks…';
        // Request persistent storage synchronously inside the diagnostic button's
        // user gesture, before awaiting the lazy Health Check module import.
        let persistencePromise=null;
        try { persistencePromise=typeof navigator.storage?.persist==='function' ? navigator.storage.persist().catch(()=>null) : Promise.resolve(null); }
        catch(_) { persistencePromise=Promise.resolve(null); }
        try{const api=await ensureHealthApi();await api.run({persistencePromise});}
        catch(error){try{await recoverStaleWorkerAfterAssetFailure();}catch(recoveryError){if(recoveryError?.code==='CURIOID_SW_RECOVERY_RELOAD')return;}showHealthModuleError(error);}
        finally{
          healthRunButton.removeAttribute('data-running');
          const reportReady=healthDownloadButton===healthRunButton&&healthRunButton instanceof HTMLAnchorElement&&Boolean(healthRunButton.href)&&healthRunButton.getAttribute('aria-disabled')==='false'&&Boolean(healthRunButton.download);
          healthReportReady=reportReady;
          healthRunButton.setAttribute('aria-disabled','false');
          healthRunButton.removeAttribute('tabindex');
          healthRunButton.textContent=reportReady?'Download TXT report':'Run diagnostics';
          if(reportReady){
            healthRunButton.title='Click to download the generated plain-text report using your browser';
            if(healthStatus)healthStatus.textContent='Diagnostics complete. The same button is now the TXT download. Click it to download the report.';
          }
        }
      });
      healthRepairButton?.addEventListener('click',async()=>{
        if(!healthRepairButton)return;
        healthRepairButton.disabled=true;healthRepairButton.textContent='Updating CURIOID…';
        if(healthStatus)healthStatus.textContent='Checking and updating CURIOID and every registered offline shell, including HYPNOGRAFT. Saved projects and browser storage will not be cleared.';
        try{
          const result=await refreshCurioidWorker({activateWaiting:true,timeoutMs:18000});
          if(result.activated){if(healthStatus)healthStatus.textContent=`Activated ${result.count} offline shell(s) together. Reloading the complete release…`;setTimeout(()=>window.location.reload(),180);return;}
          if(healthStatus)healthStatus.textContent='CURIOID and every registered offline shell are current. No waiting update needed activation; saved data and caches were not cleared.';
          if(healthState){healthState.textContent='CHECKED';healthState.dataset.state='healthy';}
        }catch(error){
          const message=String(error?.message||error).slice(0,220);
          if(healthStatus)healthStatus.textContent=`The complete offline-shell update could not finish: ${message}`;
          if(healthState){healthState.textContent=/Close your other CURIOID tab/i.test(message)?'UPDATE BLOCKED':'UNAVAILABLE';healthState.dataset.state='issues-found';}
        }finally{if(healthRepairButton.isConnected){healthRepairButton.disabled=false;healthRepairButton.textContent='Update CURIOID';}}
      });
      function openSiteControlCenter() {
        if (!controlCenter) return;
        refreshControlCenter();
        if (typeof controlCenter.showModal === 'function') { if (!controlCenter.open) controlCenter.showModal(); }
        else controlCenter.setAttribute('open','');
      }
      $('#openControlCenter')?.addEventListener('click', openSiteControlCenter);
      const shortcutsDialog = $('#siteShortcutsDialog');
      let shortcutsReturnFocus = null;
      function openKeyboardShortcuts() {
        if (!shortcutsDialog || shortcutsDialog.open) return;
        shortcutsReturnFocus = document.activeElement;
        if (shortcutsReturnFocus?.closest?.('#siteControlCenter')) {
          shortcutsReturnFocus = $('#openControlCenter');
          controlCenter?.close?.();
          controlCenter?.removeAttribute('open');
        }
        if (typeof shortcutsDialog.showModal === 'function') shortcutsDialog.showModal();
        else shortcutsDialog.setAttribute('open', '');
        shortcutsDialog.querySelector('[data-shortcuts-close]')?.focus?.({ preventScroll: true });
      }
      $('#openShortcutsHelp')?.addEventListener('click', openKeyboardShortcuts);
      shortcutsDialog?.querySelector('[data-shortcuts-close]')?.addEventListener('click', () => {
        shortcutsDialog.close?.();
        shortcutsDialog.removeAttribute('open');
      });
      shortcutsDialog?.addEventListener('click', event => {
        if (event.target === shortcutsDialog) { shortcutsDialog.close?.(); shortcutsDialog.removeAttribute('open'); }
      });
      shortcutsDialog?.addEventListener('close', () => {
        const target = shortcutsReturnFocus;
        shortcutsReturnFocus = null;
        if (target?.isConnected) target.focus?.({ preventScroll: true });
      });
      controlCenter?.addEventListener('click', async event => {
        const close = event.target.closest('[data-control-close]');
        if (close || event.target === controlCenter) { controlCenter.close?.(); controlCenter.removeAttribute('open'); return; }
        const launcher = event.target.closest('[data-control-launch]');
        if (launcher) { controlCenter.close?.(); controlCenter.removeAttribute('open'); return; }
        const action = event.target.closest('[data-control-action]')?.dataset.controlAction;
        if (!action) return;
        controlCenter.close?.(); controlCenter.removeAttribute('open');
        if (action === 'connect') $('#openConnectConsole')?.click();
        else if (action === 'sandbox') $('#openUniverseWorkshop')?.click();
        else if (action === 'worlds') $('#openMySandboxWorlds')?.click();
        else if (action === 'vault') $('#openBrowserVault')?.click();
        else if (action === 'library') {
          try {
            await ensureProjectAssets();
            await window.CurioidConnectConsole?.open?.();
            document.querySelector('[data-ccc-tab="library"]')?.click();
          } catch (error) { showToast(error?.message || 'The app library is not ready yet.'); }
        }
        else if (action === 'backup') {
          const openBackupCenter = () => {
            const world = $('[data-room="dead-interface"]');
            const trigger = world?.querySelector('.os-system-center-trigger');
            if (trigger) { trigger.click(); return true; }
            return false;
          };
          if (!openBackupCenter()) {
            const onMounted = event => {
              if (event.detail?.id !== 'dead-interface') return;
              window.removeEventListener('curioid:room-mounted', onMounted);
              setTimeout(openBackupCenter, 0);
            };
            window.addEventListener('curioid:room-mounted', onMounted);
            if (typeof window.CurioidNavigateToProject === 'function') window.CurioidNavigateToProject('dead-interface');
            else { window.removeEventListener('curioid:room-mounted', onMounted); showToast('The OS launcher is not ready yet.'); }
            setTimeout(() => window.removeEventListener('curioid:room-mounted', onMounted), 12000);
          }
        }
      });
      document.addEventListener("curioid:toast", event => {
        const message = event.detail && event.detail.message;
        if (message) { showToast(String(message)); addSiteNotification(String(message), event.detail?.sourceId || ''); }
      });

      function createProjectLoadingStatus(message) {
        const status = document.createElement("div");
        status.className = "project-loading";
        status.setAttribute("role", "status");
        const mark = document.createElement("span");
        mark.className = "loading-mark";
        mark.setAttribute("aria-hidden", "true");
        const label = document.createElement("span");
        label.textContent = message;
        status.append(mark, label);
        return status;
      }

      const ROOM_CARD_BY_ID = new Map();
      const CATEGORY_SECTION_BY_ID = new Map();
      const CATEGORY_NAV_BY_ID = new Map();
      const ROOM_SEARCH_TEXT_BY_ID = new Map();
      let categoriesRendered = false;
      let CATEGORY_SCROLL_SECTIONS = [];
      const SITE_FAVORITES_KEY = 'curioid-site-favorites-v1';
      const SITE_RECENTS_KEY = 'curioid-site-recents-v1';
      // Project slugs can be renamed, but saved sessions, favourites, user
      // collections and old share links must still resolve without losing data.
      const LEGACY_ROOM_ID_ALIASES = Object.freeze({ dreamforger:'hypnograft' });
      function canonicalRoomId(raw){return typeof raw==='string'?(LEGACY_ROOM_ID_ALIASES[raw]||raw):'';}
      function normalizeSiteSessionData(value,knownIds,limit=8){
        if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['version','rooms','activeRoomId'].includes(key))||value.version!==1||!Array.isArray(value.rooms)||value.rooms.length>limit||typeof value.activeRoomId!=='string')return null;
        const rooms=[];
        for(const rawId of value.rooms){const id=canonicalRoomId(rawId);if(!id||!Object.prototype.hasOwnProperty.call(knownIds,id))return null;if(!rooms.includes(id))rooms.push(id);}
        const activeRoomId=canonicalRoomId(value.activeRoomId);
        if(activeRoomId!==''&&!rooms.includes(activeRoomId))return null;
        return {version:1,rooms,activeRoomId};
      }
      function buildSiteSessionData(openRooms,activeRoomId,knownIds,limit=8){
        const unique=[...new Set(openRooms.map(canonicalRoomId).filter(id=>id&&Object.prototype.hasOwnProperty.call(knownIds,id)))];
        let rooms=unique.slice(-limit);
        if(activeRoomId&&unique.includes(activeRoomId)&&!rooms.includes(activeRoomId))rooms=[...rooms.slice(1),activeRoomId];
        const active=activeRoomId&&rooms.includes(activeRoomId)?activeRoomId:(rooms.at(-1)||'');
        return {version:1,rooms,activeRoomId:active};
      }
      const SITE_SESSION_KEY = 'curioid-site-window-session-v1';
      const SITE_SESSION_LIMIT = 8;
      const SITE_SESSION_STATE = { raw:null, hasStored:false, readOnly:false, reason:'', rooms:[], activeRoomId:'' };
      const SITE_ID_STORAGE = new Map();
      // Operations that span site-memory records acquire these locks in this one
      // order. Single-record writers use the same names, so snapshots and opt-in
      // changes cannot interleave with a favorites/recents/session update.
      const SITE_MEMORY_LOCK_ORDER = Object.freeze([
        `curioid:site-shortcuts:v1:${SITE_FAVORITES_KEY}`,
        `curioid:site-shortcuts:v1:${SITE_RECENTS_KEY}`,
        'curioid:site-window-session:v1'
      ]);
      function withSiteStorageLocks(lockNames, callback) {
        const locks=navigator.locks;
        if(!locks||typeof locks.request!=='function')return Promise.reject(new Error('This browser cannot safely coordinate site-memory changes across tabs. No data was changed.'));
        const requested=[...new Set(lockNames)];
        if(requested.some(name=>!SITE_MEMORY_LOCK_ORDER.includes(name)))return Promise.reject(new Error('A site-memory operation requested an unknown storage lock.'));
        const ordered=SITE_MEMORY_LOCK_ORDER.filter(name=>requested.includes(name));
        const run=index=>index>=ordered.length?Promise.resolve().then(callback):locks.request(ordered[index],{mode:'exclusive'},()=>run(index+1));
        return run(0);
      }
      function readSiteSession(){
        SITE_SESSION_STATE.readOnly=false;SITE_SESSION_STATE.reason='';SITE_SESSION_STATE.rooms=[];SITE_SESSION_STATE.activeRoomId='';
        try{
          const raw=localStorage.getItem(SITE_SESSION_KEY);
          SITE_SESSION_STATE.raw=raw;SITE_SESSION_STATE.hasStored=raw!==null;
          if(raw===null)return SITE_SESSION_STATE;
          if(typeof raw!=='string'||raw.length>4096)throw new Error('The saved session exceeds its safe size limit.');
          const value=normalizeSiteSessionData(JSON.parse(raw),ROOM_INFO,SITE_SESSION_LIMIT);
          if(!value)throw new Error('The saved session has invalid project IDs or structure.');
          SITE_SESSION_STATE.rooms=value.rooms;SITE_SESSION_STATE.activeRoomId=value.activeRoomId;
        }catch(error){SITE_SESSION_STATE.readOnly=true;SITE_SESSION_STATE.reason=String(error?.message||error).slice(0,180);}
        return SITE_SESSION_STATE;
      }
      readSiteSession();
      const SITE_MEMORY_PREFERENCE_KEY='curioid-site-memory-enabled-v1';
      function initialSiteMemoryPreference(){
        try{
          const saved=localStorage.getItem(SITE_MEMORY_PREFERENCE_KEY);
          if(saved==='1')return true;
          if(saved==='0')return false;
          // Preserve the previously released behavior for existing visitors who already have
          // recent/session records. New visitors opt in before history is stored.
          return localStorage.getItem(SITE_RECENTS_KEY)!==null||localStorage.getItem(SITE_SESSION_KEY)!==null;
        }catch(_){return false;}
      }
      let siteMemoryEnabled=initialSiteMemoryPreference();
      function updateSiteMemoryControls(){
        const toggle=$('[data-site-memory-toggle]');if(toggle)toggle.checked=siteMemoryEnabled;
        const button=$('[data-restore-site-session]');if(button){const count=SITE_SESSION_STATE.rooms.length;button.disabled=!siteMemoryEnabled||SITE_SESSION_STATE.readOnly||!SITE_SESSION_STATE.hasStored||count===0;button.textContent=count?`Restore last session (${count})`:'Restore last session';button.title=!siteMemoryEnabled?'Enable project memory to save or restore sessions.':SITE_SESSION_STATE.readOnly?`Session restore is read-only: ${SITE_SESSION_STATE.reason}`:count?`Reopen ${count} experience${count===1?'':'s'} from your last saved session`:'No previous project session is saved.';}
        const clear=$('[data-clear-site-session]');if(clear)clear.disabled=!SITE_SESSION_STATE.hasStored||SITE_SESSION_STATE.raw===null;
        const recovery=$('[data-export-site-recovery]');if(recovery)recovery.hidden=!(SITE_SESSION_STATE.readOnly||SITE_SESSION_STATE.hasStored||siteFavorites.length||siteRecents.length||[...SITE_ID_STORAGE.values()].some(item=>item.readOnly));
      }
      function updateSiteSessionButton(){updateSiteMemoryControls();}
      async function saveSiteSession(activeRoomId=''){
        if(!siteMemoryEnabled||SITE_SESSION_STATE.readOnly)return false;
        const locks=navigator.locks;
        if(!locks||typeof locks.request!=='function'){
          SITE_SESSION_STATE.readOnly=true;SITE_SESSION_STATE.reason='This browser cannot provide cross-tab protection for saved sessions.';updateSiteSessionButton();return false;
        }
        try{
          return await locks.request('curioid:site-window-session:v1',{mode:'exclusive'},()=>{
            if(!siteMemoryEnabled||localStorage.getItem(SITE_MEMORY_PREFERENCE_KEY)==='0')return false;
            const previous=localStorage.getItem(SITE_SESSION_KEY);
            if(previous!==null){
              if(typeof previous!=='string'||previous.length>4096)throw new Error('The saved session exceeds its safe size limit.');
              let parsed;try{parsed=JSON.parse(previous);}catch(_){throw new Error('The saved session is malformed. Its original data was left unchanged.');}
              if(!normalizeSiteSessionData(parsed,ROOM_INFO,SITE_SESSION_LIMIT))throw new Error('The saved session has invalid project IDs or structure. Its original data was left unchanged.');
            }
            const openRooms=$$('.room-window.open').map(room=>room.dataset.room).filter(id=>!TOP_LEVEL_PROJECT_ROUTES[id]);
            const session=buildSiteSessionData(openRooms,activeRoomId,ROOM_INFO,SITE_SESSION_LIMIT);
            const {rooms,activeRoomId:active}=session;
            const serialized=JSON.stringify(session);
            if(previous===serialized){SITE_SESSION_STATE.raw=serialized;SITE_SESSION_STATE.hasStored=true;SITE_SESSION_STATE.rooms=rooms;SITE_SESSION_STATE.activeRoomId=active;updateSiteSessionButton();return true;}
            try{
              localStorage.setItem(SITE_SESSION_KEY,serialized);
              if(localStorage.getItem(SITE_SESSION_KEY)!==serialized)throw new Error('The saved session failed read-back verification.');
            }catch(error){
              try{if(localStorage.getItem(SITE_SESSION_KEY)!==previous){if(previous===null)localStorage.removeItem(SITE_SESSION_KEY);else localStorage.setItem(SITE_SESSION_KEY,previous);}if(localStorage.getItem(SITE_SESSION_KEY)!==previous)throw new Error('The previous session could not be verified after rollback.');}
              catch(rollbackError){SITE_SESSION_STATE.readOnly=true;SITE_SESSION_STATE.reason=`Save failed (${String(error?.message||error).slice(0,70)}); rollback could not be verified (${String(rollbackError?.message||rollbackError).slice(0,70)}).`;updateSiteSessionButton();return false;}
              throw error;
            }
            SITE_SESSION_STATE.raw=serialized;SITE_SESSION_STATE.hasStored=true;SITE_SESSION_STATE.rooms=rooms;SITE_SESSION_STATE.activeRoomId=active;SITE_SESSION_STATE.readOnly=false;SITE_SESSION_STATE.reason='';updateSiteSessionButton();return true;
          });
        }catch(error){
          SITE_SESSION_STATE.readOnly=true;SITE_SESSION_STATE.reason=String(error?.message||error).slice(0,180);updateSiteSessionButton();
          if(!SITE_SESSION_STATE.noticeShown){showToast(`Saved session was not changed. ${SITE_SESSION_STATE.reason}`,{quietMs:300000});SITE_SESSION_STATE.noticeShown=true;}
          return false;
        }
      }
      async function restoreSiteSession(){
        if(!siteMemoryEnabled){showToast('Enable project memory first to restore the previous session.');return;}
        if(SITE_SESSION_STATE.readOnly){showToast(`Saved session is read-only. ${SITE_SESSION_STATE.reason}`);return;}
        const ids=[...SITE_SESSION_STATE.rooms].filter(id=>Object.prototype.hasOwnProperty.call(ROOM_INFO,id)&&!TOP_LEVEL_PROJECT_ROUTES[id]);
        if(!ids.length){showToast('There are no saved experiences to restore.');updateSiteSessionButton();return;}
        const activeId=SITE_SESSION_STATE.activeRoomId||ids[ids.length-1];
        showAllProjects({scroll:false});
        let restored=0;
        for(const id of ids){const room=$(`#room-${CSS.escape(id)}`);if(room&&!room.classList.contains('open')){setRoomOpen(room,true,false);restored++;}}
        const activeRoom=$(`#room-${CSS.escape(activeId)}`);
        if(activeRoom){requestAnimationFrame(()=>activeRoom.scrollIntoView({behavior:scrollBehavior(),block:'start'}));}
        const saved=await saveSiteSession(activeId);
        showToast(restored?`${restored} experience${restored===1?'':'s'} restored from your last session.${saved?'':' The session layout could not be updated.'}`:'Your last session is already open.');
      }
      async function clearSiteSession(){
        if(!navigator.locks?.request){showToast('This browser cannot safely coordinate session deletion across tabs. No saved data was changed.');return false;}
        try{return await navigator.locks.request('curioid:site-window-session:v1',{mode:'exclusive'},()=>{localStorage.removeItem(SITE_SESSION_KEY);if(localStorage.getItem(SITE_SESSION_KEY)!==null)throw new Error('The saved session could not be removed and verified.');SITE_SESSION_STATE.raw=null;SITE_SESSION_STATE.hasStored=false;SITE_SESSION_STATE.rooms=[];SITE_SESSION_STATE.activeRoomId='';SITE_SESSION_STATE.readOnly=false;SITE_SESSION_STATE.reason='';SITE_SESSION_STATE.noticeShown=false;updateSiteMemoryControls();showToast('Saved session cleared. Open experiences remain open in this tab.');return true;});}
        catch(error){SITE_SESSION_STATE.readOnly=true;SITE_SESSION_STATE.reason=String(error?.message||error).slice(0,180);updateSiteMemoryControls();showToast(`Could not clear the saved session: ${SITE_SESSION_STATE.reason}`);return false;}
      }
      async function exportSiteRecoveryCopy(){
        const limits=new Map([[SITE_FAVORITES_KEY,16384],[SITE_RECENTS_KEY,16384],[SITE_SESSION_KEY,4096],[SITE_MEMORY_PREFERENCE_KEY,8]]);
        try{
          const records=await withSiteStorageLocks(SITE_MEMORY_LOCK_ORDER,()=>{
            const snapshot={};let total=0;
            for(const [key,limit] of limits){const raw=localStorage.getItem(key);if(raw!==null&&raw.length>limit)throw new Error(`${key} exceeds the safe recovery export limit.`);total+=(raw?.length||0)*2;if(total>65536)throw new Error('The recovery data exceeds the 64 KB export limit.');snapshot[key]=raw;}
            return snapshot;
          });
          const payload={format:'curioid-site-preferences-recovery',version:1,release:document.querySelector('meta[name="curioid-release"]')?.content||'unknown',exportedAt:new Date().toISOString(),encoding:'The records object contains the original localStorage string values without parsing or normalization.',records};
          const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');
          anchor.href=url;anchor.download=`curioid-site-recovery-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;anchor.hidden=true;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
          showToast('A consistent raw site-shortcut/session recovery copy was prepared. Keep it separate from this browser profile.');return true;
        }catch(error){showToast(`Recovery export could not be created: ${String(error?.message||error).slice(0,180)}`);return false;}
      }

      function validateSiteRecoveryPayload(payload){
        const allowed=[SITE_FAVORITES_KEY,SITE_RECENTS_KEY,SITE_SESSION_KEY,SITE_MEMORY_PREFERENCE_KEY];
        if(!payload||typeof payload!=='object'||Array.isArray(payload)||payload.format!=='curioid-site-preferences-recovery'||payload.version!==1)throw new Error('This is not a supported CURIOID site-preferences recovery file.');
        if(!payload.records||typeof payload.records!=='object'||Array.isArray(payload.records))throw new Error('The recovery file has no records object.');
        const keys=Object.keys(payload.records);
        if(keys.length!==allowed.length||keys.some(key=>!allowed.includes(key)))throw new Error('The recovery file must contain exactly the four supported site-preference records.');
        const limits=new Map([[SITE_FAVORITES_KEY,16384],[SITE_RECENTS_KEY,16384],[SITE_SESSION_KEY,4096],[SITE_MEMORY_PREFERENCE_KEY,8]]);
        const records={};
        for(const key of allowed){const raw=payload.records[key];if(raw!==null&&typeof raw!=='string')throw new Error(`The recovery value for ${key} is not a raw string or null.`);if(typeof raw==='string'&&raw.length>limits.get(key))throw new Error(`The recovery value for ${key} exceeds its safe size limit.`);records[key]=raw;}
        if(records[SITE_MEMORY_PREFERENCE_KEY]!==null&&!['0','1'].includes(records[SITE_MEMORY_PREFERENCE_KEY]))throw new Error('The saved project-memory preference must be 0, 1 or null.');
        return {records,exportedAt:typeof payload.exportedAt==='string'?payload.exportedAt:''};
      }
      async function importSiteRecoveryCopy(file){
        if(!file||!Number.isFinite(file.size)||file.size<=0||file.size>65536)throw new Error('Choose a non-empty recovery JSON file no larger than 64 KB.');
        const parsed=JSON.parse(await file.text()),validated=validateSiteRecoveryPayload(parsed),records=validated.records;
        const expected={};for(const key of Object.keys(records))expected[key]=localStorage.getItem(key);
        const count=Object.values(records).filter(value=>value!==null).length;
        const timestamp=validated.exportedAt?new Date(validated.exportedAt):null;
        const dateLabel=timestamp&&Number.isFinite(timestamp.getTime())?timestamp.toLocaleString():'an unknown date';
        if(!confirmDestructive(`Import this CURIOID recovery copy from ${dateLabel}? It replaces Favorites, Recent projects, Saved session and the memory preference in this browser. Current values will be restored automatically if a write fails. Keep a separate copy of the file.`))return false;
        await withSiteStorageLocks(SITE_MEMORY_LOCK_ORDER,async()=>{
          for(const key of Object.keys(records))if(localStorage.getItem(key)!==expected[key])throw new Error('Site preferences changed in another tab while the import was being prepared. No saved values were replaced; export a fresh recovery copy and retry.');
          const applied=[];
          try{
            for(const key of Object.keys(records)){
              const replacement=records[key],previous=expected[key];
              if(replacement===previous)continue;
              applied.push({key,previous,replacement});
              if(replacement===null)localStorage.removeItem(key);else localStorage.setItem(key,replacement);
              if(localStorage.getItem(key)!==replacement)throw new Error(`The imported value for ${key} failed read-back verification.`);
            }
          }catch(commitError){
            const rollbackIssues=[];
            for(const item of applied.reverse()){
              try{
                const current=localStorage.getItem(item.key);
                if(current===item.previous)continue;
                if(current!==item.replacement){rollbackIssues.push(`${item.key} changed after its import write; its current value was preserved`);continue;}
                if(item.previous===null)localStorage.removeItem(item.key);else localStorage.setItem(item.key,item.previous);
                if(localStorage.getItem(item.key)!==item.previous)throw new Error('rollback read-back mismatch');
              }catch(rollbackError){rollbackIssues.push(`${item.key}: ${String(rollbackError?.message||rollbackError).slice(0,100)}`);}
            }
            if(rollbackIssues.length)throw new Error(`Import failed (${String(commitError?.message||commitError).slice(0,140)}). Rollback was incomplete: ${rollbackIssues.join('; ')}. Preserve this browser profile and the recovery file.`);
            throw commitError;
          }
        });
        siteFavorites=readSiteIds(SITE_FAVORITES_KEY,100);
        siteRecents=readSiteIds(SITE_RECENTS_KEY,12);
        readSiteSession();
        const preference=localStorage.getItem(SITE_MEMORY_PREFERENCE_KEY);
        siteMemoryEnabled=preference==='1'?true:preference==='0'?false:initialSiteMemoryPreference();
        renderPersonalShortcuts();updateSiteMemoryControls();
        showToast(`Site-preferences recovery imported and verified (${count} stored records). Saved project windows were not opened.`);
        return true;
      }

      function readSiteIds(key, limit=24) {
        let raw=null;
        try {
          raw=localStorage.getItem(key);
          if(raw===null){SITE_ID_STORAGE.set(key,{raw:null,readOnly:false,reason:''});return [];}
          if(typeof raw!=='string'||raw.length>16384)throw new Error('The saved shortcut list exceeds its safe size limit.');
          const value=JSON.parse(raw);
          if(!Array.isArray(value)||value.length>Math.max(500,limit))throw new Error('The saved shortcut list has an invalid structure or too many entries.');
          const normalized=[];for(const rawId of value){const id=canonicalRoomId(rawId);if(!id||!Object.prototype.hasOwnProperty.call(ROOM_INFO,id))throw new Error('The saved shortcut list contains an unknown project ID.');if(!normalized.includes(id))normalized.push(id);}
          SITE_ID_STORAGE.set(key,{raw,readOnly:false,reason:''});
          return normalized.slice(0,limit);
        } catch(error) {
          SITE_ID_STORAGE.set(key,{raw,readOnly:true,reason:String(error?.message||error).slice(0,180)});
          return [];
        }
      }
      let siteFavorites = readSiteIds(SITE_FAVORITES_KEY, 100);
      let siteRecents = readSiteIds(SITE_RECENTS_KEY, 12);
      const siteMemoryToggle=$('[data-site-memory-toggle]');
      if(siteMemoryToggle)siteMemoryToggle.checked=siteMemoryEnabled;
      siteMemoryToggle?.addEventListener('change',async()=>{
        const next=siteMemoryToggle.checked,previous=siteMemoryEnabled;
        siteMemoryToggle.disabled=true;
        try{
          await withSiteStorageLocks(SITE_MEMORY_LOCK_ORDER.slice(1),()=>{
            const raw=next?'1':'0';localStorage.setItem(SITE_MEMORY_PREFERENCE_KEY,raw);
            if(localStorage.getItem(SITE_MEMORY_PREFERENCE_KEY)!==raw)throw new Error('The preference could not be verified.');
          });
          siteMemoryEnabled=next;updateSiteMemoryControls();
          showToast(next?'Recent projects and the last open session will be remembered on this device.':'Project history saving is paused. Existing saved history was retained.');
        }catch(error){siteMemoryEnabled=previous;siteMemoryToggle.checked=previous;showToast(`Could not save this preference: ${String(error?.message||error).slice(0,140)}`);}
        finally{if(siteMemoryToggle.isConnected)siteMemoryToggle.disabled=false;}
      });
      window.addEventListener('storage',event=>{
        if(event.key===SITE_MEMORY_PREFERENCE_KEY){siteMemoryEnabled=event.newValue==='1'||(event.newValue!== '0'&&initialSiteMemoryPreference());updateSiteMemoryControls();renderPersonalShortcuts();}
        if(event.key===SITE_SESSION_KEY){readSiteSession();updateSiteMemoryControls();}
        if(event.key===SITE_FAVORITES_KEY){siteFavorites=readSiteIds(SITE_FAVORITES_KEY,100);renderPersonalShortcuts();$$('[data-room-favorite]').forEach(button=>syncRoomFavoriteButtons(button.dataset.roomFavorite));}
        if(event.key===SITE_RECENTS_KEY){siteRecents=readSiteIds(SITE_RECENTS_KEY,12);renderPersonalShortcuts();}
      });
      async function storeSiteIds(key, mutate) {
        const state=SITE_ID_STORAGE.get(key),limit=key===SITE_FAVORITES_KEY?100:12;
        if(!state||state.readOnly)throw new Error(state?.reason||'The original shortcut list could not be verified. No data was changed.');
        if(typeof mutate!=='function')throw new TypeError('Shortcut updates require a current-state mutation function.');
        if(!navigator.locks||typeof navigator.locks.request!=='function')throw new Error('This browser cannot safely coordinate shortcut changes across tabs. No data was changed.');
        return navigator.locks.request(`curioid:site-shortcuts:v1:${key}`,{mode:'exclusive'},()=>{
          if(key===SITE_RECENTS_KEY&&localStorage.getItem(SITE_MEMORY_PREFERENCE_KEY)==='0')return readSiteIds(key,limit);
          const previous=localStorage.getItem(key);
          let current=[];
          if(previous!==null){
            if(typeof previous!=='string'||previous.length>16384)throw new Error('The saved shortcut list exceeds its safe size limit.');
            let parsed;try{parsed=JSON.parse(previous);}catch(_){throw new Error('The saved shortcut list is malformed. Its original data was left unchanged.');}
            if(!Array.isArray(parsed)||parsed.length>Math.max(500,limit)||parsed.some(id=>typeof id!=='string'||!Object.prototype.hasOwnProperty.call(ROOM_INFO,id)))throw new Error('The saved shortcut list has an invalid structure. Its original data was left unchanged.');
            current=[...new Set(parsed)].slice(0,limit);
          }
          const next=mutate(current);
          if(!Array.isArray(next)||next.length>limit||next.some(id=>typeof id!=='string'||!Object.prototype.hasOwnProperty.call(ROOM_INFO,id)))throw new Error('CURIOID refused an invalid shortcut update. Existing data was left unchanged.');
          const normalized=[...new Set(next)];
          const serialized=JSON.stringify(normalized);
          if(previous===serialized){state.raw=previous;state.readOnly=false;state.reason='';return normalized;}
          try{
            localStorage.setItem(key,serialized);
            if(localStorage.getItem(key)!==serialized)throw new Error('The shortcut list failed read-back verification.');
          }catch(error){
            try{if(localStorage.getItem(key)!==previous){if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous);}if(localStorage.getItem(key)!==previous)throw new Error('The previous list could not be verified after rollback.');}
            catch(rollbackError){state.readOnly=true;state.reason=`Save failed (${String(error?.message||error).slice(0,70)}); rollback could not be verified (${String(rollbackError?.message||rollbackError).slice(0,70)}).`;throw new Error(`Shortcut storage needs recovery. ${state.reason}`);}
            throw new Error(`The previous shortcut list was verified intact: ${String(error?.message||error).slice(0,140)}`);
          }
          state.raw=serialized;state.readOnly=false;state.reason='';return normalized;
        });
      }
      function syncRoomFavoriteButtons(roomId) {
        const active = siteFavorites.includes(roomId);
        $$(`[data-room-favorite="${CSS.escape(roomId)}"]`).forEach(button => {
          button.classList.toggle('is-favorite', active);
          button.setAttribute('aria-pressed', String(active));
          button.setAttribute('aria-label', active ? `Remove ${ROOM_INFO[roomId].title} from favorites` : `Add ${ROOM_INFO[roomId].title} to favorites`);
          button.title = active ? 'Remove from favorites' : 'Add to favorites';
          button.textContent = active ? '★' : '☆';
        });
      }
      async function toggleSiteFavorite(roomId) {
        try{const next=await storeSiteIds(SITE_FAVORITES_KEY,current=>current.includes(roomId)?current.filter(id=>id!==roomId):[roomId,...current].slice(0,100));siteFavorites=next;syncRoomFavoriteButtons(roomId);renderPersonalShortcuts();}
        catch(error){showToast(`Favorite was not changed. ${String(error?.message||error).slice(0,180)}`);}
      }
      async function recordSiteRecent(roomId) {
        if(!siteMemoryEnabled)return;
        try{const next=await storeSiteIds(SITE_RECENTS_KEY,current=>[roomId,...current.filter(id=>id!==roomId)].slice(0,12));if(siteMemoryEnabled){siteRecents=next;renderPersonalShortcuts();}}
        catch(error){if(!SITE_ID_STORAGE.get(SITE_RECENTS_KEY)?.noticeShown){showToast(`Recent history was not changed. ${String(error?.message||error).slice(0,160)}`,{quietMs:300000});const state=SITE_ID_STORAGE.get(SITE_RECENTS_KEY);if(state)state.noticeShown=true;}}
      }
      function renderShortcutList(host, ids, emptyNode) {
        if (!host) return;
        host.replaceChildren();
        ids.forEach(id => {
          const info = ROOM_INFO[id]; if (!info) return;
          const button = document.createElement('button'); button.type = 'button'; button.className = 'personal-shortcut'; button.dataset.shortcutProject = id;
          button.setAttribute('aria-label', `${projectDisplayTitle(id, info.title)}. ${info.description || 'Open this project'}`);
          const icon = document.createElement('span'); icon.textContent = ROOM_ICON_BY_ID[id] || info.icon || '◈';
          const copy = document.createElement('span'); copy.className = 'personal-shortcut-copy';
          const name = document.createElement('b'); name.textContent = projectDisplayTitle(id, info.title);
          const description = document.createElement('small'); description.textContent = info.description || 'Open this project';
          copy.append(name, description); const arrow = document.createElement('span'); arrow.className = 'personal-shortcut-arrow'; arrow.textContent = '↗';
          button.append(icon, copy, arrow); host.appendChild(button);
        });
        if (emptyNode) emptyNode.hidden = ids.length > 0;
      }
      function renderPersonalShortcuts() {
        renderShortcutList($('[data-site-favorites]'), siteFavorites, $('[data-site-favorites-empty]'));
        renderShortcutList($('[data-site-recents]'), siteRecents, $('[data-site-recents-empty]'));
        const clearFavorites = $('[data-clear-site-favorites]');
        const clearRecent = $('[data-clear-site-recents]');
        if (clearFavorites) clearFavorites.disabled = siteFavorites.length === 0;
        if (clearRecent) clearRecent.disabled = siteRecents.length === 0;
        updateSiteSessionButton();
      }

      const PROJECT_CATEGORY_TAG = Object.freeze({
        "operating-systems": "Desktop", "strange-archives": "Mystery", "web-experiments": "Interactive",
        "tiny-games": "Game", "digital-art": "Visual", "sound-motion": "Audio", "creative-tools": "Tool"
      });
      const PROJECT_TAG_RULES = Object.freeze([
        ["Physics", /\bphysics|gravity|ragdoll|orbit|planet|pendulum|force|motion\b/],
        ["Simulation", /simulat|evolv|ecosystem|cellular|biosphere|particle|artificial life/],
        ["Puzzle", /puzzle|pattern|memory|sequence|logic|challenge|ritual/],
        ["Arcade", /game|battler|creature|collect|runner|corridor|arcade/],
        ["Generative", /generat|procedural|algorithm|randomiz|mutat|evolv|branching/],
        ["Art", /artwork|visual|image|portrait|composition|draw|paint|illustrat/],
        ["Colour", /colou?r|palette|chromatic|gradient|hue/],
        ["Music", /sound|audio|music|rhythm|frequency|looper|listen|choir|signal/],
        ["Code", /code|developer|javascript|html|css|json|regex|api|debug/],
        ["Design", /design|layout|typography|typeface|poster|print|vector|icon/],
        ["Writing", /write|note|idea|story|journal|text|copy|archive/],
        ["Image", /image|photo|pixel|sprite|texture|contact sheet/],
        ["Memory", /memory|dream|remember|missing|time|timeline/]
      ]);
      function projectTagsFor(roomId, info, category) {
        const source = `${info.title || roomId} ${info.description || ""} ${info.copy || ""}`.toLocaleLowerCase();
        const tags = [PROJECT_CATEGORY_TAG[category.id] || "Explore"];
        for (const secondary of CATEGORIES.filter(group => (group.crossListed || []).includes(roomId))) {
          const secondaryTag = PROJECT_CATEGORY_TAG[secondary.id];
          if (secondaryTag && !tags.includes(secondaryTag)) tags.push(secondaryTag);
        }
        for (const [tag, pattern] of PROJECT_TAG_RULES) {
          if (pattern.test(source) && !tags.includes(tag)) tags.push(tag);
          if (tags.length >= 3) break;
        }
        return tags;
      }

      // Personal collections are deliberately local-only. Imported records are
      // normalized against the canonical catalogue, and cross-tab writes use
      // Web Locks when available plus an optimistic revision check as fallback.
      const USER_COLLECTIONS_STORAGE_KEY = 'curioid-user-collections-v1';
      const USER_COLLECTIONS_LOCK_KEY = 'curioid-user-collections-write-v1';
      const USER_COLLECTIONS_MAX = 24;
      const USER_COLLECTIONS_NAME_MAX = 40;
      let userCollections = [];
      let userCollectionsRaw = null;
      let userCollectionsCorrupt = false;
      let userCollectionsStorageError = '';
      let activeUserCollectionId = null;
      function normalizeUserCollections(payload) {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload) || payload.schema !== 1 || !Array.isArray(payload.collections)) throw new Error('This is not a supported CURIOID collections backup.');
        if (payload.collections.length > USER_COLLECTIONS_MAX) throw new RangeError(`A maximum of ${USER_COLLECTIONS_MAX} collections is supported.`);
        const ids = new Set(), names = new Set(), result = [];
        for (const raw of payload.collections) {
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('A collection record is malformed.');
          const id = typeof raw.id === 'string' ? raw.id : '';
          const name = typeof raw.name === 'string' ? raw.name.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, USER_COLLECTIONS_NAME_MAX) : '';
          if (!/^uc-[a-z0-9-]{8,52}$/i.test(id) || !name || ids.has(id) || names.has(name.toLocaleLowerCase())) throw new Error('A collection has an invalid or duplicate ID/name.');
          if (!Array.isArray(raw.projectIds) || raw.projectIds.length > Object.keys(ROOM_INFO).length) throw new Error(`Collection “${name}” has an invalid project list.`);
          const projectIds = [];
          for (const projectId of raw.projectIds) {
            const normalizedProjectId=canonicalRoomId(projectId);
            if (typeof projectId !== 'string' || !Object.prototype.hasOwnProperty.call(ROOM_INFO, normalizedProjectId)) throw new Error(`Collection “${name}” contains an unknown project ID.`);
            if (!projectIds.includes(normalizedProjectId)) projectIds.push(normalizedProjectId);
          }
          ids.add(id); names.add(name.toLocaleLowerCase());
          result.push({ id, name, projectIds });
        }
        return result;
      }
      function readUserCollectionsStorage() {
        try {
          const raw = localStorage.getItem(USER_COLLECTIONS_STORAGE_KEY);
          userCollectionsRaw = raw;
          if (raw === null) { userCollections = []; userCollectionsCorrupt = false; userCollectionsStorageError = ''; return; }
          if (raw.length > 256000) throw new RangeError('The saved collections file exceeds the 256 KB safety limit.');
          const parsed = JSON.parse(raw);
          userCollections = normalizeUserCollections(parsed);
          userCollectionsCorrupt = false; userCollectionsStorageError = '';
        } catch (error) {
          userCollections = []; userCollectionsCorrupt = true;
          userCollectionsStorageError = String(error?.message || 'Browser storage could not be read.').slice(0, 180);
          try { userCollectionsRaw = localStorage.getItem(USER_COLLECTIONS_STORAGE_KEY); } catch (_) { userCollectionsRaw = null; }
        }
      }
      function createUserCollectionId() {
        try { if (typeof crypto?.randomUUID === 'function') return `uc-${crypto.randomUUID().toLowerCase()}`; } catch (_) {}
        let token = '';
        try { const bytes = new Uint8Array(16); crypto.getRandomValues(bytes); token = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join(''); } catch (_) { token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`; }
        return `uc-${token}`;
      }
      async function persistUserCollections(nextCollections, options = {}) {
        const recovering = options.recoverCorrupt === true;
        if (userCollectionsCorrupt && !recovering) throw new Error('Saved collections need recovery first. Export the original file, then import a valid backup.');
        const next = normalizeUserCollections({ schema: 1, collections: nextCollections });
        const commit = () => {
          let current;
          try { current = localStorage.getItem(USER_COLLECTIONS_STORAGE_KEY); }
          catch (_) { throw new Error('Browser storage is unavailable. No collection changes were saved.'); }
          if (current !== userCollectionsRaw) {
            readUserCollectionsStorage();
            renderUserCollections(); renderUserCollectionControls();
            throw new Error('Collections changed in another tab. The newer version was loaded; retry your change.');
          }
          const serialized = JSON.stringify({ schema: 1, collections: next });
          if (serialized.length > 256000) throw new RangeError('The collections backup exceeds the 256 KB storage limit.');
          try { localStorage.setItem(USER_COLLECTIONS_STORAGE_KEY, serialized); }
          catch (_) { throw new Error('Browser storage could not save this change. Your previous collections were kept.'); }
          userCollections = next; userCollectionsRaw = serialized;
          userCollectionsCorrupt = false; userCollectionsStorageError = '';
          renderUserCollections(); renderUserCollectionControls();
          return true;
        };
        if (typeof navigator.locks?.request !== 'function') throw new Error('This browser does not support safe cross-tab locking. Existing collections remain viewable and exportable, but edits are disabled to protect saved data.');
        return navigator.locks.request(USER_COLLECTIONS_LOCK_KEY, { mode: 'exclusive' }, commit);
      }
      function renderUserCollections() {
        const host = $('#projectCollectionsList'), count = $('#myCollectionsCount');
        if (!host || !count) return;
        host.replaceChildren();
        count.textContent = String(userCollections.length);
        if (userCollectionsCorrupt) {
          const notice = document.createElement('p'); notice.className = 'personal-collection-empty';
          notice.textContent = `Collections are read-only until recovered. ${userCollectionsStorageError}`; host.appendChild(notice);
        } else if (!userCollections.length) {
          const empty = document.createElement('p'); empty.className = 'personal-collection-empty';
          empty.textContent = 'Create a list, then save projects from their About panels.'; host.appendChild(empty);
        }
        userCollections.forEach(collection => {
          const row = document.createElement('div'); row.className = 'personal-collection-row';
          const open = document.createElement('button'); open.type = 'button'; open.className = 'personal-collection-open'; open.dataset.openUserCollection = collection.id;
          const isActive = activeUserCollectionId === collection.id;
          open.classList.toggle('is-active', isActive); open.setAttribute('aria-current', isActive ? 'page' : 'false');
          const label = document.createElement('span'); label.textContent = collection.name;
          const meta = document.createElement('small'); meta.textContent = String(collection.projectIds.length);
          open.append(label, meta); open.setAttribute('aria-label', `Open ${collection.name}, ${collection.projectIds.length} projects`);
          const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'personal-collection-delete'; remove.dataset.deleteUserCollection = collection.id; remove.textContent = '×'; remove.title = `Delete ${collection.name}`; remove.setAttribute('aria-label', `Delete ${collection.name}`); remove.disabled = userCollectionsCorrupt || typeof navigator.locks?.request !== 'function';
          row.append(open, remove); host.appendChild(row);
        });
        const create = $('#createProjectCollectionForm button[type="submit"]');
        const name = $('#newProjectCollectionName');
        const canWrite = typeof navigator.locks?.request === 'function';
        if (create) create.disabled = userCollectionsCorrupt || !canWrite || userCollections.length >= USER_COLLECTIONS_MAX;
        if (name) name.disabled = userCollectionsCorrupt || !canWrite || userCollections.length >= USER_COLLECTIONS_MAX;
        const importButton = $('#importProjectCollections');        if (importButton) { importButton.textContent = userCollectionsCorrupt ? 'RESTORE' : 'IMPORT / MERGE'; importButton.disabled = userCollectionsCorrupt ? !canWrite : !canWrite; }
        const lockNotice = $('#userCollectionsLockNotice');
        if (lockNotice) lockNotice.hidden = canWrite;
      }
      function syncUserCollectionControl(select) {
        if (!select) return;
        const roomId = select.dataset.roomCollectionSelect;
        const target = userCollections.find(item => item.id === select.value);
        const button = select.parentElement?.querySelector('[data-room-collection-action]');
        const help = select.parentElement?.querySelector('.room-collection-help');
        const contains = Boolean(target?.projectIds.includes(roomId));
        const canWrite = typeof navigator.locks?.request === 'function';
        select.disabled = userCollectionsCorrupt || !canWrite || userCollections.length === 0;
        if (button) {
          button.disabled = !target || userCollectionsCorrupt || !canWrite;
          button.textContent = contains ? 'REMOVE' : 'SAVE';
          button.setAttribute('aria-label', `${contains ? 'Remove' : 'Save'} ${projectDisplayTitle(roomId)} ${contains ? 'from' : 'to'} ${target?.name || 'collection'}`);
        }
        if (help) help.textContent = userCollectionsCorrupt ? 'Export the original file and import a valid backup to restore this feature.' : userCollections.length ? 'Keep this project in one of your private, local lists.' : 'Create a list in My Collections in the sidebar first.';
      }
      function renderUserCollectionControls() {
        $$('.room-collection-select').forEach(select => {
          const previous = select.value;
          select.replaceChildren();
          const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = userCollections.length ? 'Choose a collection…' : 'Create a collection first'; select.appendChild(placeholder);
          userCollections.forEach(collection => { const option = document.createElement('option'); option.value = collection.id; option.textContent = collection.name; select.appendChild(option); });
          select.value = userCollections.some(item => item.id === previous) ? previous : activeUserCollectionId && userCollections.some(item => item.id === activeUserCollectionId) ? activeUserCollectionId : '';
          syncUserCollectionControl(select);
        });
      }
      function showUserCollection(collectionId, options = {}) {
        const collection = userCollections.find(item => item.id === collectionId); if (!collection) return false;
        ensureCategoriesRendered();
        if (projectSearch?.value) { projectSearch.value = ''; clearProjectSearch.hidden = true; }
        searchResultsStatus.hidden = true; searchEmpty.hidden = true;
        activeUserCollectionId = collectionId;
        const panel = $('#myCollectionsPanel'); if (panel) panel.open = true;
        renderUserCollections();
        setBrowsePresentation('collection', null, { scroll: options.scroll !== false });
        return true;
      }
      async function handleUserCollectionAction(roomId, collectionId) {
        const collection = userCollections.find(item => item.id === collectionId);
        if (!collection || !Object.prototype.hasOwnProperty.call(ROOM_INFO, roomId)) return;
        const exists = collection.projectIds.includes(roomId);
        const next = userCollections.map(item => item.id === collectionId ? { ...item, projectIds: exists ? item.projectIds.filter(id => id !== roomId) : [...item.projectIds, roomId] } : item);
        try { await persistUserCollections(next); showToast(exists ? `Removed ${projectDisplayTitle(roomId)} from ${collection.name}.` : `Saved ${projectDisplayTitle(roomId)} to ${collection.name}.`); }
        catch (error) { showToast(error.message || 'The collection was not changed.'); }
      }
      function exportUserCollections() {
        let text;
        if (userCollectionsCorrupt) { try { text = String(userCollectionsRaw ?? ''); } catch (_) { text = ''; } }
        else text = JSON.stringify({ schema: 1, exportedAt: new Date().toISOString(), collections: userCollections }, null, 2);
        if (!text) { showToast('There is no readable collections data to export.'); return; }
        const blob = new Blob([text], { type: 'application/json;charset=utf-8' }), url = URL.createObjectURL(blob), anchor = document.createElement('a');
        anchor.href = url; anchor.download = userCollectionsCorrupt ? 'CURIOID-collections-original-recovery.json' : 'CURIOID-collections.json';
        document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      async function importUserCollections(file) {
        if (!file || file.size > 256000) throw new RangeError('The collections file is larger than 256 KB.');
        const parsed = JSON.parse(await file.text());
        const incoming = normalizeUserCollections(parsed);
        let merged;
        if (userCollectionsCorrupt) merged = incoming;
        else {
          merged = userCollections.map(item => ({ ...item, projectIds: [...item.projectIds] }));
          let skippedForLimit = 0;
          for (const item of incoming) {
            const existing = merged.find(candidate => candidate.name.toLocaleLowerCase() === item.name.toLocaleLowerCase());
            if (existing) existing.projectIds = [...new Set([...existing.projectIds, ...item.projectIds])];
            else if (merged.length < USER_COLLECTIONS_MAX) merged.push({ ...item, id: createUserCollectionId(), projectIds: [...item.projectIds] });
            else skippedForLimit++;
          }
          if (skippedForLimit) throw new RangeError(`Import contains ${skippedForLimit} extra collection(s). Delete a local collection first; nothing was imported.`);
        }
        // Recovery import replaces only the corrupt collection store after the user
        // explicitly selected a valid backup. The original bytes should be exported first.
        if (userCollectionsCorrupt) {
          // Recovery uses the same cross-tab lock and byte-for-byte compare as
          // normal writes. A concurrent change is never silently overwritten.
          await persistUserCollections(incoming, { recoverCorrupt: true });
          return;
        }
        await persistUserCollections(merged);
      }

      // Load once, then keep the sidebar and card controls synchronized with cross-tab edits.
      readUserCollectionsStorage();
      window.addEventListener('storage', event => {
        if (event.key !== USER_COLLECTIONS_STORAGE_KEY && event.key !== null) return;
        readUserCollectionsStorage(); renderUserCollections(); renderUserCollectionControls();
        if (activeUserCollectionId && !userCollections.some(item => item.id === activeUserCollectionId)) { activeUserCollectionId = null; showAllProjects({ scroll: false }); }
        else if (activeUserCollectionId) setBrowsePresentation('collection', null, { scroll: false });
      });

      function createRoomCard(roomId, index) {
        const info = ROOM_INFO[roomId];
        const projectProfile = CURIOID_PROJECT_PROFILES.get(roomId);
        const isOpen = false; // Project previews stay lightweight until the visitor chooses to enter one.
        const article = document.createElement("article");
        article.className = `room-window${isOpen ? " open" : ""}`;
        article.id = `room-${roomId}`;
        article.dataset.room = roomId;
        // Each dynamically created room is an opt-in expedition surface.
        // Generic Curioids missions count coarse actions here, never user content.
        article.dataset.curioidExperience = "";
        const heading = document.createElement("button");
        heading.className = "room-heading";
        heading.type = "button";
        heading.setAttribute("aria-expanded", String(isOpen));
        heading.setAttribute("aria-controls", `body-${roomId}`);
        heading.setAttribute("aria-label", `${info.title}. ${info.description}. ${TOP_LEVEL_PROJECT_ROUTES[roomId] ? "Opens in a separate tab for screen and camera capture." : "Select to enter this experience."}`);
        const roomIcon = document.createElement("span");
        roomIcon.className = "room-icon";
        roomIcon.setAttribute("aria-hidden", "true");
        roomIcon.textContent = String(ROOM_ICON_BY_ID[roomId] || info.icon || "");
        const roomNumber = document.createElement("span");
        roomNumber.className = "room-number";
        roomNumber.textContent = String(info.mark || "");
        const nameWrap = document.createElement("span");
        nameWrap.className = "room-name-wrap";
        const roomName = document.createElement("span");
        roomName.className = "room-name";
        roomName.textContent = projectDisplayTitle(roomId, info.title);
        const roomDescription = document.createElement("span");
        roomDescription.className = "room-description";
        roomDescription.textContent = info.description;
        nameWrap.append(roomName, roomDescription);
        const roomChevron = document.createElement("span");
        roomChevron.className = "room-chevron";
        roomChevron.setAttribute("aria-hidden", "true");
        roomChevron.textContent = "⌄";
        heading.append(roomIcon, roomNumber, nameWrap, roomChevron);
        const cardHead = document.createElement('div'); cardHead.className = 'room-card-head';
        const favorite = document.createElement('button'); favorite.type = 'button'; favorite.className = 'room-favorite'; favorite.dataset.roomFavorite = roomId; favorite.textContent = '☆'; favorite.setAttribute('aria-pressed', 'false'); favorite.title = 'Add to favorites'; favorite.setAttribute('aria-label', `Add ${info.title} to favorites`);
        const share = document.createElement('button'); share.type = 'button'; share.className = 'room-share'; share.dataset.roomShare = roomId; share.textContent = '↗'; share.title = `Copy a direct link to ${info.title}`; share.setAttribute('aria-label', `Copy a direct link to ${info.title}`);
        const nativeOsWindow = ['dead-interface', 'aura-synthesis', 'aether-os'].includes(roomId);
        let expand = null;
        if (nativeOsWindow) {
          expand = document.createElement('button');
          expand.type = 'button';
          expand.className = 'room-os-expand-toggle';
          expand.dataset.curioidOsWindowExpand = roomId;
          expand.textContent = '⛶';
          expand.title = `Expand ${info.title} workspace`;
          expand.setAttribute('aria-label', `Expand ${info.title} workspace`);
          expand.setAttribute('aria-expanded', 'false');
        }
        const close = document.createElement('button'); close.type = 'button'; close.className = 'room-fullscreen-close'; close.textContent = '×'; close.title = `Close ${info.title}`; close.setAttribute('aria-label', `Close ${info.title}`);
        heading.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(TOP_LEVEL_PROJECT_ROUTES[roomId]){openUniverseProject(roomId);return;}toggleRoom(article);});
        favorite.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();toggleSiteFavorite(roomId);});
        share.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();copyProjectLink(roomId);});
        let expandPortalObserver = null;
        const restoreExpandControlToHeader = () => {
          if (!expand) return;
          expand.classList.remove('curioid-os-restore-portal');
          if (expand.parentElement !== cardHead) cardHead.append(expand);
          if (expandPortalObserver) {
            expandPortalObserver.disconnect();
            expandPortalObserver = null;
          }
        };
        if (expand) expand.addEventListener('click', event => {
          event.preventDefault(); event.stopPropagation();
          const expanded = article.classList.toggle('curioid-os-window-expanded');
          expand.setAttribute('aria-expanded', String(expanded));
          expand.textContent = expanded ? '↙' : '⛶';
          expand.title = `${expanded ? 'Restore' : 'Expand'} ${info.title} workspace`;
          expand.setAttribute('aria-label', `${expanded ? 'Restore' : 'Expand'} ${info.title} workspace`);
          if (expanded) {
            // #curioid-app-layer uses backdrop-filter, which creates a fixed
            // containing block for descendants. Portal the actual control to
            // body so its fixed hit target is measured against the viewport.
            expand.classList.add('curioid-os-restore-portal');
            document.body.append(expand);
            if (!expandPortalObserver && typeof MutationObserver === 'function') {
              expandPortalObserver = new MutationObserver(() => {
                if (!article.classList.contains('open') || !article.classList.contains('curioid-os-window-expanded')) {
                  restoreExpandControlToHeader();
                }
              });
              expandPortalObserver.observe(article, { attributes: true, attributeFilter: ['class'] });
            }
          } else {
            restoreExpandControlToHeader();
          }
        });
        close.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();setRoomOpen(article,false);});
        cardHead.append(heading, favorite, share);
        if (expand) cardHead.append(expand);
        cardHead.append(close);
        const roomTags = document.createElement("div");
        roomTags.className = "room-tags";
        roomTags.setAttribute("aria-label", "Project tags. Select a tag to search the catalogue.");
        const parentCategory = CATEGORIES.find(category => category.rooms.includes(roomId));
        const isFeatured = Boolean(parentCategory?.featured?.includes(roomId));
        if (isFeatured) {
          const featured = document.createElement("span");
          featured.className = "room-tag room-tag-featured";
          featured.textContent = "FEATURED";
          roomTags.appendChild(featured);
        }
        const projectTags = parentCategory ? projectTagsFor(roomId, info, parentCategory) : [];
        projectTags.forEach(tag => {
          const tagButton = document.createElement("button");
          tagButton.type = "button";
          tagButton.className = "room-tag";
          tagButton.dataset.projectTag = tag;
          tagButton.textContent = tag;
          tagButton.setAttribute("aria-label", `Search all projects tagged ${tag}`);
          roomTags.appendChild(tagButton);
        });
        const body = document.createElement("div");
        body.className = "room-body";
        body.id = `body-${roomId}`;
        body.hidden = !isOpen;
        const mount = document.createElement("div");
        mount.className = "room-mount";
        mount.dataset.mount = roomId;
        if (isOpen) {
          article.setAttribute("aria-busy", "true");
          mount.appendChild(createProjectLoadingStatus("Preparing the desktop…"));
        }
        body.appendChild(mount);
        const relatedIds = projectProfile?.relatedProjectIds || [];
        if (relatedIds.length) {
          const related = document.createElement('section');
          related.className = 'room-ecosystem';
          related.setAttribute('aria-label', 'Related CURIOID projects');
          const label = document.createElement('span');
          label.className = 'room-ecosystem-label';
          label.textContent = 'Related paths';
          const links = document.createElement('div');
          links.className = 'room-related-links';
          relatedIds.forEach(relatedId => {
            const relatedInfo = ROOM_INFO[relatedId];
            if (!relatedInfo) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'room-related-link';
            button.dataset.relatedProject = relatedId;
            button.textContent = projectDisplayTitle(relatedId, relatedInfo.title);
            button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();openUniverseProject(relatedId);});
            links.appendChild(button);
          });
          if (links.childElementCount) { related.append(label, links); body.appendChild(related); }
        }
        const about = document.createElement('details');
        about.className = 'room-about-disclosure';
        const aboutSummary = document.createElement('summary');
        aboutSummary.textContent = 'ABOUT THIS EXPERIENCE';
        const aboutBody = document.createElement('div');
        aboutBody.className = 'room-about-body';
        const aboutCopy = document.createElement('p');
        aboutCopy.textContent = String(info.copy || info.description || 'Explore this browser experience.').trim();
        aboutBody.appendChild(aboutCopy);
        const aboutCollections = [
          ...(parentCategory ? [parentCategory.title] : []),
          ...CATEGORIES.filter(category => (category.crossListed || []).includes(roomId)).map(category => category.title)
        ];
        if (aboutCollections.length) {
          const collectionLine = document.createElement('p');
          collectionLine.className = 'room-about-collections';
          const collectionLabel = document.createElement('strong');
          collectionLabel.textContent = aboutCollections.length > 1 ? 'COLLECTIONS' : 'COLLECTION';
          const collectionNames = document.createElement('span');
          collectionNames.textContent = aboutCollections.join(' · ');
          collectionLine.append(collectionLabel, collectionNames);
          aboutBody.appendChild(collectionLine);
        }
        const collectionControl = document.createElement('div'); collectionControl.className = 'room-collection-control';
        const collectionLabel = document.createElement('label'); collectionLabel.textContent = 'MY COLLECTION'; collectionLabel.htmlFor = `room-collection-${roomId}`;
        const collectionSelect = document.createElement('select'); collectionSelect.id = `room-collection-${roomId}`; collectionSelect.className = 'room-collection-select'; collectionSelect.dataset.roomCollectionSelect = roomId; collectionSelect.setAttribute('aria-label', `Choose a personal collection for ${projectDisplayTitle(roomId)}`);
        collectionSelect.addEventListener('change', () => syncUserCollectionControl(collectionSelect));
        const collectionAction = document.createElement('button'); collectionAction.type = 'button'; collectionAction.dataset.roomCollectionAction = roomId; collectionAction.textContent = 'SAVE'; collectionAction.disabled = true;
        collectionAction.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); void handleUserCollectionAction(roomId, collectionSelect.value); });
        const collectionHelp = document.createElement('p'); collectionHelp.id = `room-collection-help-${roomId}`; collectionHelp.className = 'room-collection-help'; collectionHelp.textContent = userCollections.length ? 'Keep this project in one of your private, local lists.' : 'Create a list in My Collections in the sidebar first.';
        collectionSelect.setAttribute('aria-describedby', collectionHelp.id);
        collectionControl.append(collectionLabel, collectionSelect, collectionAction, collectionHelp);
        aboutBody.appendChild(collectionControl);
        about.append(aboutSummary, aboutBody);
        const cardDetails = document.createElement('div');
        cardDetails.className = 'room-card-details';
        cardDetails.append(cardHead, roomTags, about);
        const previewButton = document.createElement('button');
        previewButton.type = 'button';
        previewButton.className = 'room-preview-button';
        previewButton.setAttribute('aria-label', `Enter ${projectDisplayTitle(roomId, info.title)}. ${String(info.description || '').trim()}`.trim());
        previewButton.title = `Enter ${projectDisplayTitle(roomId, info.title)}`;
        previewButton.appendChild(createProjectPreview(roomId, info, parentCategory?.id || info.category || 'creative-tools', { description: info.description || '' }));
        previewButton.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); if (TOP_LEVEL_PROJECT_ROUTES[roomId]) { openUniverseProject(roomId); return; } toggleRoom(article); });
        const cardContent = document.createElement('div');
        cardContent.className = 'room-card-content';
        cardContent.append(cardDetails, previewButton);
        article.append(cardContent, body);
        syncRoomFavoriteButtons(roomId);
        renderUserCollectionControls();
        return article;
      }

      function updateProjectCount() {
        // Count the canonical catalogue records once; secondary collection links are not duplicate projects.
        const allRoomIds = new Set(CATEGORIES.flatMap(category => category.rooms));
        const total = allRoomIds.size;
        const count = $("#projectCount");
        if (count) count.textContent = `${total} Experiences`;
        document.documentElement.dataset.projectCount = String(total);
        document.querySelectorAll('[data-discovery-count]').forEach(node => {
          const category = CATEGORIES.find(item => item.id === node.dataset.discoveryCount);
          if (!category) return;
          if (node.dataset.countMode === 'worlds') {
            const builders = category.rooms.filter(id => id === 'sandbox-os').length;
            const independent = category.rooms.length - builders;
            node.textContent = `${String(independent).padStart(2, '0')} OS + ${String(builders).padStart(2, '0')} BUILDER`;
          } else {
            const secondaryCount = [...new Set(category.crossListed || [])].filter(id => !category.rooms.includes(id)).length;
            node.textContent = String(category.rooms.length + secondaryCount).padStart(2, '0');
          }
        });
        document.documentElement.dataset.projectCount = String(total);
        return total;
      }
      updateProjectCount();

      const STUDIO_TOOL_FILTERS = Object.freeze([
        { id: "all", label: "All", rooms: ["vanta-deck", "devtoys", "color-alchemist", "idea-tumbler", "texture-press", "sprite-sheet-studio", "vector-mark-studio", "layout-composer", "contact-sheet", "espen-pro"] },
        { id: "workbench", label: "Workbench", rooms: ["vanta-deck", "devtoys"] },
        { id: "color", label: "Color", rooms: ["color-alchemist"] },
        { id: "image", label: "Image", rooms: ["texture-press", "sprite-sheet-studio", "contact-sheet"] },
        { id: "vector", label: "Vector", rooms: ["vector-mark-studio"] },
        { id: "layout", label: "Layout", rooms: ["layout-composer"] },
        { id: "ideas", label: "Ideas", rooms: ["idea-tumbler"] },
        { id: "video-motion", label: "Video & Motion", rooms: ["espen-pro", "sprite-sheet-studio"] }
      ]);
      let activeStudioToolFilter = "all";
      const STANDALONE_PROJECT_FILES = Object.freeze({
        "dark-looper": { file: "music-audio-apps.html", app: "dark-looper", title: "D4RK L00P3R" },
        "vanta-deck": { file: "applications-tools-apps.html", app: "vanta-deck", title: "VANTA DECK" },
        "devtoys": { file: "applications-tools-apps.html", app: "devtoys", title: "GLITCHYARD" }
      });
      const STANDALONE_PROJECT_IDS = new Set(["dark-looper", "vanta-deck", "devtoys"]);
      // Espen Pro remains a separately loaded first-party document: screen/camera capture
      // APIs require a top-level browsing context and must not run inside a catalogue iframe.
      const TOP_LEVEL_PROJECT_ROUTES = Object.freeze({ "espen-pro": "espen-pro.html" });
      function openTopLevelProject(projectId) {
        const route = TOP_LEVEL_PROJECT_ROUTES[projectId];
        if (!route) return false;
        const routeUrl = new URL(route, new URL(".", window.location.href));
        if (routeUrl.origin !== window.location.origin) { showToast("This studio route is not on the current CURIOID origin."); return true; }
        const launch = document.createElement("a");
        launch.href = routeUrl.href;
        launch.target = "_blank";
        launch.rel = "noopener noreferrer";
        launch.setAttribute("aria-hidden", "true");
        launch.tabIndex = -1;
        launch.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden";
        document.body.appendChild(launch);
        launch.click();
        launch.remove();
        showToast("Opening Espen Pro in a separate tab for screen and camera capture.");
        return true;
      }
      function renderStudioToolFilters() {
        const wrapper = document.createElement("div");
        wrapper.className = "studio-filter-row";
        wrapper.setAttribute("role", "group");
        wrapper.setAttribute("aria-label", "Filter Applications & Tools by workflow");
        STUDIO_TOOL_FILTERS.forEach(filter => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "studio-filter-button";
          button.dataset.studioFilter = filter.id;
          button.setAttribute("aria-pressed", String(filter.id === activeStudioToolFilter));
          button.textContent = `${filter.label} ${filter.rooms.length}`;
          wrapper.appendChild(button);
        });
        return wrapper;
      }
      function syncStudioToolFilters() {
        document.querySelectorAll("[data-studio-filter]").forEach(button => {
          const selected = button.dataset.studioFilter === activeStudioToolFilter;
          button.classList.toggle("is-active", selected);
          button.setAttribute("aria-pressed", String(selected));
        });
      }

      function renderCategories() {
        if (categoriesRendered) return;
        updateProjectCount();
        const host = $("#categorySections");
        host.replaceChildren();
        ROOM_CARD_BY_ID.clear();
        CATEGORY_SECTION_BY_ID.clear();
        ROOM_SEARCH_TEXT_BY_ID.clear();
        CATEGORY_NAV_BY_ID.clear();
        $$(".nav-item[data-category]", $("#categoryNav")).forEach(button => CATEGORY_NAV_BY_ID.set(button.dataset.category, button));
        CATEGORIES.forEach(category => {
          const section = document.createElement("section");
          section.className = "category-section";
          section.id = `category-${category.id}`;
          section.dataset.categorySection = category.id;
          const heading = document.createElement("header");
          heading.className = "category-heading";
          const copy = document.createElement("div");
          copy.className = "category-heading-copy";
          const kicker = document.createElement("p");
          kicker.className = "category-kicker";
          kicker.textContent = category.kicker;
          const title = document.createElement("h2");
          title.className = "category-title";
          title.textContent = category.title;
          const description = document.createElement("p");
          description.className = "category-description";
          description.textContent = category.description;
          copy.append(kicker, title, description);
          const count = document.createElement("span");
          count.className = "category-count";
          const crossListedCount = [...new Set(category.crossListed || [])].filter(id => !category.rooms.includes(id)).length;
          count.textContent = `${String(category.rooms.length + crossListedCount).padStart(2,"0")} PROJECTS`;
          heading.append(copy, count);
          const crossListedIds = (category.crossListed || []).filter(roomId => ROOM_INFO[roomId]);
          if (crossListedIds.length) {
            const crossList = document.createElement('aside');
            crossList.className = 'category-crosslist';
            const crossLabel = document.createElement('span');
            crossLabel.className = 'category-crosslist-label';
            crossLabel.textContent = 'ALSO IN THIS COLLECTION';
            crossList.appendChild(crossLabel);
            crossListedIds.forEach(roomId => {
              const info = ROOM_INFO[roomId];
              const link = document.createElement('button');
              link.type = 'button';
              link.dataset.crosslistedProject = roomId;
              const crossListHint = roomId === 'chroma-loom' ? 'Colour puzzle' : roomId === 'espen-pro' ? 'Video & motion' : 'Explore';
              link.textContent = `${projectDisplayTitle(roomId, info.title)} · ${crossListHint}`;
              link.setAttribute('aria-label', `Open cross-listed project ${projectDisplayTitle(roomId, info.title)}. ${info.description}`);
              link.addEventListener('click', () => openUniverseProject(roomId));
              crossList.appendChild(link);
            });
            section.appendChild(crossList);
          }
          const list = document.createElement("div");
          list.className = "room-list";
          list.id = `list-${category.id}`;
          list.setAttribute("aria-label", `${category.title} projects`);
          const featuredIds = new Set(category.featured || []);
          const orderedRoomIds = [
            ...category.rooms.filter(roomId => featuredIds.has(roomId)),
            ...category.rooms.filter(roomId => !featuredIds.has(roomId))
          ];
          orderedRoomIds.forEach((roomId,index) => {
            if (index === featuredIds.size && featuredIds.size > 0) {
              const divider = document.createElement("div");
              divider.className = "room-list-divider";
              divider.dataset.categoryMoreDivider = category.id;
              divider.textContent = "MORE TO EXPLORE";
              list.appendChild(divider);
            }
            const card = createRoomCard(roomId,index);
            ROOM_CARD_BY_ID.set(roomId, card);
            const info = ROOM_INFO[roomId];
            const profile = CURIOID_PROJECT_PROFILES.get(roomId);
            const relatedNames = (profile?.relatedProjectIds || []).map(relatedId => projectDisplayTitle(relatedId, ROOM_INFO[relatedId]?.title || relatedId)).join(' ');
            const tags = projectTagsFor(roomId, info, category);
            const crossListedCategoryNames = CATEGORIES.filter(group => (group.crossListed || []).includes(roomId)).map(group => group.title).join(' ');
            const workspaceModeNames = Object.entries(WORKSPACE_APP_ALIASES)
              .filter(([, alias]) => alias.parentId === roomId)
              .map(([modeId]) => ROOM_INFO[modeId]?.title || modeId).join(' ');
            ROOM_SEARCH_TEXT_BY_ID.set(roomId, `${projectDisplayTitle(roomId, info.title)} ${info.title} ${info.description} ${info.copy || ""} ${workspaceModeNames} ${category.title} ${crossListedCategoryNames} ${profile?.role || ''} ${relatedNames} ${tags.join(' ')}`.toLocaleLowerCase());
            list.appendChild(card);
          });
          if (category.id === "creative-tools") section.append(heading, renderStudioToolFilters(), list);
          else section.append(heading,list);
          CATEGORY_SECTION_BY_ID.set(category.id, section);
          host.appendChild(section);
        });
        renderPersonalShortcuts();
        categoriesRendered = true;
        CATEGORY_SCROLL_SECTIONS = CATEGORIES
          .map(category => CATEGORY_SECTION_BY_ID.get(category.id))
          .filter(Boolean);
      }
      function ensureCategoriesRendered() {
        if (!categoriesRendered) renderCategories();
      }

      const markCurioidPerformance = name => { try { performance.mark(name); } catch (_) {} };
      const measureCurioidPerformance = (name, start, end) => { try { performance.measure(name, start, end); } catch (_) {} };
      let curioidAssetTimingSequence = 0;
      const startCurioidAssetTiming = kind => {
        const token = `curioid:${kind}:${++curioidAssetTimingSequence}`;
        markCurioidPerformance(`${token}:start`);
        return token;
      };
      const finishCurioidAssetTiming = token => {
        if (!token) return;
        markCurioidPerformance(`${token}:ready`);
        measureCurioidPerformance(`${token}:load`, `${token}:start`, `${token}:ready`);
      };
      const finishCurioidProjectLaunch = room => {
        const mark = room?._curioidPerfMark;
        if (!mark) return;
        markCurioidPerformance(`${mark}:ready`);
        measureCurioidPerformance(`curioid:project-launch:${room.dataset.room || 'unknown'}`, `${mark}:start`, `${mark}:ready`);
        room._curioidPerfMark = null;
      };
      let projectAssetsPromise = null;
      let projectCssPromise = null;
      let projectCssError = null;
      let retryProjectCss = null;
      // Each category bundle contains only its own project modules. The shared
      // core owns storage, Kernel, navigation and lifecycle APIs; modules are
      // evaluated only after a visitor opens a project in that category.
      const PROJECT_CATEGORY_ASSETS = Object.freeze({
        "operating-systems": { file: "runtime/projects/categories/projects-category-operating-systems.js", hash: "9c5ed9a232cb8e990431bec2033d1889673a3a2ee484b51d8970ab4125d2a8be", integrity: "sha256-nF7ZojLLjpkEMb7CAz0YiWc6Oi7khLUdiXCrQSXSqL4=" },
        "strange-archives": { file: "runtime/projects/categories/projects-category-strange-archives.js", hash: "c46694a55836a7464e63aa81d49c17697652a288864f1eb084391bc8d1663f6b", integrity: "sha384-c+wW/OFI4NgOkOP3S2JPvGOm+pgK1tVjtyRe1B8iJmrO567qn07k4uRo0idzr0JH" },
        "web-experiments": { file: "runtime/projects/categories/projects-category-web-experiments.js", hash: "98dd5e5fef317e039a977461d959480bf4cbec63625c5896740abc0e292257dc", integrity: "sha384-6qWaU6aSIbmexgC/fyiGamOR/Z/vlQMVAdBLaKDCWvzfpLO7dqMQW91DHQ2w5H7F" },
        "tiny-games": { file: "runtime/projects/categories/projects-category-tiny-games.js", hash: "1bee0d778891fd78a7f88ff23016600de870fa48781d95536f41100343657c74", integrity: "sha384-FO3zZlIGWe+WcfqllIXFwXR00PSamx9ZBv1kDMBWI5znmGBEbTNaFGBLeKf2WWWH" },
        "digital-art": { file: "runtime/projects/categories/projects-category-digital-art.js", hash: "cbfe5c6299e92b7b605fcfad16d7834794dcb18e791bcf5b0b4ff6200d84554a", integrity: "sha384-1pkudz01hki1sRL9y+40D3aLbGyC/2BOqOuG58s3ezOnTOtXGnDnE7BMbcyhdZP+" },
        "sound-motion": { file: "runtime/projects/categories/projects-category-sound-motion.js", hash: "fdc181f250db240be5890788bb4305cdfb4d559463f33b9384b4db1e03353dca", integrity: "sha384-1agDKRQc8tJRcQCowYE/dhx6uaC99UDwfFOKFkQPlrPXcT5aN/Ac/+WgSSJuBdNZ" },
        "creative-tools": { file: "runtime/projects/categories/projects-category-creative-tools.js", hash: "bb2df49ef2577a7b9f0525585bb3f6e74aff45c3ea24936d23a2644c23ccd39f", integrity: "sha256-uy30nvJXenufBSVYW7P250r/RcPqJJNtI6JkTCPM058=" }
      });
      function ensureProjectAssets() {
        // A file:// page has an opaque origin in modern browsers. Do not try to
        // mix local files with a remote copy of another release: SRI must reject
        // that mismatch. Serve this folder over localhost or deploy it over HTTPS.
        if (window.location.protocol === "file:") {
          const error = new Error("CURIOID cannot run by double-clicking index.html (file://). Keep all core CURIOID website files together and either run Start-CURIOID-Local.bat in this folder (Python 3 required), or publish the complete folder to an HTTPS static host and open its site address.");
          error.code = "CURIOID_FILE_PROTOCOL_UNSUPPORTED";
          error.attemptedUrls = [];
          return Promise.reject(error);
        }
        if (window.location.protocol !== "http:" && window.location.protocol !== "https:") {
          const error = new Error(`CURIOID requires an HTTP or HTTPS origin; the current protocol is ${window.location.protocol || "unknown"}.`);
          error.code = "CURIOID_UNSUPPORTED_PROTOCOL";
          return Promise.reject(error);
        }
        const cssLoaded = Boolean(document.querySelector('[data-curioid-project-css][data-loaded="true"]'));
        const jsLoaded = Boolean(window.CurioidProjects);
        if (cssLoaded) projectCssError = null;
        if (cssLoaded && jsLoaded) return Promise.resolve(window.CurioidProjects);
        if (projectAssetsPromise) return projectAssetsPromise;
        markCurioidPerformance('curioid:shared-assets:start');

        const getProjectAssetUrls = (file, hash) => {
          const current = new URL(window.location.href);
          const directoryOf = value => {
            const url = new URL(value, current.href);
            return url.pathname.endsWith("/")
              ? url.pathname
              : url.pathname.slice(0, url.pathname.lastIndexOf("/") + 1) || "/";
          };
          const directory = directoryOf(current.href);
          const candidate = new URL(file, `${current.origin}${directory}`);
          candidate.searchParams.set("v", `sha256-${hash}`);
          // Retry with distinct query identities so a transient edge/cache
          // response cannot permanently poison the one-shot lazy loader.
          // The worker still validates the same v=sha256- release identity.
          const retryOne = new URL(candidate.href);
          retryOne.searchParams.set("curioid-retry", "1");
          const retryTwo = new URL(candidate.href);
          retryTwo.searchParams.set("curioid-retry", "2");
          // Never mix in a canonical-host asset from another deployment.
          return [candidate.href, retryOne.href, retryTwo.href];
        };

        const verifiedProjectAssetBytes = async ({ url, type, hash, integrity }) => {
          const sourceUrl = new URL(url, window.location.href);
          if (sourceUrl.origin !== window.location.origin) throw new Error("Verified fallback refused a cross-origin asset URL.");
          if (!/^[a-f0-9]{64}$/i.test(hash || "") || !/^sha384-[A-Za-z0-9+/]+=*$/.test(integrity || "")) {
            throw new Error("The asset is missing a valid SHA-256 or SHA-384 release declaration.");
          }
          if (!window.crypto?.subtle?.digest || typeof AbortController !== "function") {
            throw new Error("Web Crypto or AbortController is unavailable for the verified fallback.");
          }
          const controller = new AbortController();
          const timeout = window.setTimeout(() => controller.abort(), 25000);
          try {
            const response = await fetch(sourceUrl.href, {
              method: "GET", cache: "no-store", credentials: "same-origin",
              redirect: "error", referrerPolicy: "strict-origin-when-cross-origin",
              signal: controller.signal
            });
            if (!response.ok) throw new Error(`Verified fallback fetch returned HTTP ${response.status}.`);
            const finalUrl = new URL(response.url || sourceUrl.href);
            if (finalUrl.origin !== sourceUrl.origin || finalUrl.pathname !== sourceUrl.pathname || response.redirected) {
              throw new Error("Verified fallback refused a redirected or out-of-scope response.");
            }
            const contentType = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
            const acceptableType = type === "script"
              ? ["application/javascript", "text/javascript", "application/ecmascript", "text/ecmascript", "application/x-javascript"].includes(contentType)
              : contentType === "text/css";
            if (!acceptableType) throw new Error(`Verified fallback received unexpected Content-Type ${contentType || "(missing)"}.`);
            const declaredLength = Number(response.headers.get("content-length"));
            const maxBytes = 4 * 1024 * 1024;
            if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new Error("Verified fallback asset exceeds the 4 MiB safety limit.");
            const bytes = await response.arrayBuffer();
            if (!bytes.byteLength || bytes.byteLength > maxBytes) throw new Error("Verified fallback response is empty or exceeds the 4 MiB safety limit.");
            const [sha256, sha384] = await Promise.all([
              window.crypto.subtle.digest("SHA-256", bytes),
              window.crypto.subtle.digest("SHA-384", bytes)
            ]);
            const actualSha256 = Array.from(new Uint8Array(sha256), value => value.toString(16).padStart(2, "0")).join("");
            const actualSha384 = "sha384-" + btoa(Array.from(new Uint8Array(sha384), value => String.fromCharCode(value)).join(""));
            if (actualSha256.toLowerCase() !== hash.toLowerCase()) throw new Error("Verified fallback SHA-256 does not match the current release manifest.");
            if (actualSha384 !== integrity) throw new Error("Verified fallback SHA-384 does not match the script/style integrity declaration.");
            return { bytes, sourceUrl: sourceUrl.href, contentType };
          } catch (error) {
            if (error?.name === "AbortError") throw new Error("Verified fallback request exceeded 25 seconds.");
            throw error instanceof Error ? error : new Error(String(error));
          } finally {
            window.clearTimeout(timeout);
          }
        };

        const loadVerifiedProjectAssetFallback = async ({ type, url, hash, integrity, isReady }) => {
          const verified = await verifiedProjectAssetBytes({ url, type, hash, integrity });
          if (type === "link") {
            const text = new TextDecoder("utf-8", { fatal: true }).decode(verified.bytes);
            const style = document.createElement("style");
            style.dataset.curioidProjectCss = "true";
            style.dataset.curioidVerifiedFallback = "true";
            style.dataset.curioidSourceUrl = verified.sourceUrl;
            style.setAttribute("data-cfasync", "false");
            style.textContent = text;
            document.head.appendChild(style);
            if (!style.sheet || (isReady && !isReady(style))) {
              style.remove();
              throw new Error("The SHA-256/SHA-384-verified stylesheet was fetched, but the page policy did not allow it to be applied.");
            }
            style.dataset.loaded = "true";
            return style;
          }
          if (type !== "script") throw new Error("No verified fallback is available for this asset type.");
          if (typeof URL.createObjectURL !== "function") throw new Error("Blob script fallback is unavailable in this browser.");
          const blob = new Blob([verified.bytes], { type: "text/javascript;charset=utf-8" });
          const blobUrl = URL.createObjectURL(blob);
          return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.async = true;
            script.src = blobUrl;
            script.integrity = integrity;
            script.crossOrigin = "anonymous";
            script.referrerPolicy = "strict-origin-when-cross-origin";
            script.dataset.curioidVerifiedFallback = "true";
            script.dataset.curioidSourceUrl = verified.sourceUrl;
            script.setAttribute("data-cfasync", "false");
            let settled = false;
            const policyFailures = [];
            const onPolicy = event => {
              if (/script-src/i.test(String(event.violatedDirective || "")) || String(event.blockedURI || "").startsWith("blob:")) {
                policyFailures.push(`${event.violatedDirective || "script-src"} blocked ${event.blockedURI || "the verified Blob script"}`);
              }
            };
            const cleanup = () => {
              window.clearTimeout(timer);
              script.removeEventListener("load", onLoad);
              script.removeEventListener("error", onError);
              window.removeEventListener("securitypolicyviolation", onPolicy);
              try { URL.revokeObjectURL(blobUrl); } catch (_) {}
            };
            const finish = error => {
              if (settled) return;
              settled = true;
              cleanup();
              if (error) {
                script.remove();
                reject(error);
                return;
              }
              if (isReady && !isReady(script)) {
                script.remove();
                reject(new Error("The SHA-256/SHA-384-verified script executed but did not register its expected project modules."));
                return;
              }
              resolve(script);
            };
            const onLoad = () => finish();
            const onError = () => finish(new Error(policyFailures.length
              ? `The verified Blob script was blocked by Content Security Policy: ${policyFailures.join("; ")}.`
              : "The verified Blob script could not execute; check the response-header Content Security Policy."));
            const timer = window.setTimeout(() => finish(new Error("The verified Blob script did not finish executing within 15 seconds.")), 15000);
            script.addEventListener("load", onLoad, { once: true });
            script.addEventListener("error", onError, { once: true });
            window.addEventListener("securitypolicyviolation", onPolicy);
            try { document.head.appendChild(script); }
            catch (error) { finish(error instanceof Error ? error : new Error(String(error))); }
          });
        };

        const loadAssetWithFallback = ({ type, file, hash, integrity, expected, isReady, markReady }) => {
          const urls = getProjectAssetUrls(file, hash);
          const failures = [];
          const finishFailure = fallbackError => {
            if (fallbackError) failures.push({ url: urls[urls.length - 1], reason: `cryptographically verified fetch fallback: ${String(fallbackError.message || fallbackError).slice(0, 220)}` });
            const details = failures.map(item => `${item.url}: ${item.reason}`).join("; ");
            const error = new Error(`${expected} could not be loaded. Attempts: ${details || urls.join(", ")}. The loader also tried a same-origin fetch verified against both SHA-256 and SHA-384 before execution. Check the browser's Content Security Policy and the current deployment response, then rerun Health Check → Update CURIOID.`);
            error.code = "CURIOID_PROJECT_ASSET_LOAD_FAILED";
            error.attemptedUrls = urls.slice();
            error.failures = failures.slice();
            window.__CURIOID_LAST_ASSET_LOAD_FAILURE = {
              file, urls: urls.slice(), failures: failures.slice(),
              page: window.location.href, time: new Date().toISOString()
            };
            console.error("CURIOID project asset loading failed", { file, urls, failures, page: window.location.href, canonical: document.querySelector('link[rel="canonical"]')?.href || null });
            return recoverStaleWorkerAfterAssetFailure().then(recovered => {
              if (recovered) throw scheduleWorkerRecoveryReload();
              if (window.__CURIOID_SW_UPDATE_BLOCKED) error.message += ` A newer service worker could not activate because ${window.__CURIOID_SW_UPDATE_BLOCKED === null ? 'the tab count could not be verified' : Math.max(1,Number(window.__CURIOID_SW_UPDATE_BLOCKED)-1)+' other CURIOID tab(s) are open'}.`;
              throw error;
            });
          };
          const attempt = index => {
            if (index >= urls.length) {
              return loadVerifiedProjectAssetFallback({ type, url: urls[urls.length - 1], hash, integrity, isReady })
                .then(element => { if (markReady) markReady(element); return element; })
                .catch(finishFailure);
            }
            return new Promise((resolve, reject) => {
              const element = document.createElement(type);
              if (type === "link") {
                element.rel = "stylesheet";
                element.dataset.curioidProjectCss = "true";
                try { element.fetchPriority = "high"; } catch (_) {}
              } else {
                element.async = true;
                try { element.fetchPriority = "high"; } catch (_) {}
              }
              element.crossOrigin = "anonymous";
              element.setAttribute("data-cfasync", "false");
              element.integrity = integrity;
              element.referrerPolicy = "strict-origin-when-cross-origin";
              element.dataset.curioidSourceUrl = urls[index];
              if (type === "link") element.href = urls[index];
              else element.src = urls[index];
              let settled = false;
              const policyFailures = [];
              const onPolicy = event => {
                if (/script-src|style-src/i.test(String(event.violatedDirective || ""))) {
                  policyFailures.push(`${event.violatedDirective || "CSP"} blocked ${event.blockedURI || urls[index]}`);
                }
              };
              const timeout = window.setTimeout(() => finish(new Error("request timed out after 20 seconds")), 20000);
              const cleanup = () => {
                window.clearTimeout(timeout);
                element.removeEventListener("load", onLoad);
                element.removeEventListener("error", onError);
                window.removeEventListener("securitypolicyviolation", onPolicy);
              };
              const finish = error => {
                if (settled) return;
                settled = true;
                cleanup();
                if (error) {
                  const reason = policyFailures.length ? `${error.message || error}; ${policyFailures.join("; ")}` : error.message || "network, CSP, or integrity failure";
                  failures.push({ url: urls[index], reason });
                  element.remove();
                  attempt(index + 1).then(resolve, reject);
                  return;
                }
                if (isReady && !isReady(element)) {
                  failures.push({ url: urls[index], reason: "resource loaded but did not initialize" });
                  element.remove();
                  attempt(index + 1).then(resolve, reject);
                  return;
                }
                if (markReady) markReady(element);
                resolve(element);
              };
              const onLoad = () => finish();
              const onError = () => finish(new Error("HTTP, Content Security Policy, or Subresource Integrity failure"));
              element.addEventListener("load", onLoad, { once: true });
              element.addEventListener("error", onError, { once: true });
              window.addEventListener("securitypolicyviolation", onPolicy);
              try { document.head.appendChild(element); }
              catch (error) { finish(error instanceof Error ? error : new Error(String(error))); }
            });
          };
          return attempt(0);
        };

        const PROJECT_STYLES_FILE = "runtime/projects/projects-styles.css";
        const PROJECT_STYLES_SHA256 = 'cebf56b5c02b3b1ac72a0c5045e628db6750da31309ec1b8ffecfbe6bd321ed8';
        const PROJECT_STYLES_SRI = 'sha384-WL54jxWia11GbqSsh6XCrZ8n+WcB7c+inITCVkh1zkw86CUhF/CsdjFMja3w2L/g';
        const loadProjectCss = ({ retry = false } = {}) => {
          if (document.querySelector('[data-curioid-project-css][data-loaded="true"]')) {
            projectCssError = null;
            return Promise.resolve(true);
          }
          if (projectCssPromise && !retry) return projectCssPromise;
          if (retry) projectCssPromise = null;
          document.querySelectorAll('[data-curioid-project-css]:not([data-loaded="true"])').forEach(node => node.remove());
          const cssTiming = startCurioidAssetTiming('project-css');
          projectCssPromise = loadAssetWithFallback({
            type: 'link', file: PROJECT_STYLES_FILE,
            hash: PROJECT_STYLES_SHA256, integrity: PROJECT_STYLES_SRI,
            expected: 'Project styles',
            isReady: element => Boolean(element.sheet),
            markReady: element => { element.dataset.loaded = 'true'; }
          }).then(() => {
            finishCurioidAssetTiming(cssTiming);
            projectCssError = null;
            projectCssPromise = Promise.resolve(true);
            document.querySelectorAll('[data-project-style-warning]').forEach(node => node.remove());
            return true;
          }).catch(error => {
            finishCurioidAssetTiming(cssTiming);
            projectCssError = error;
            projectCssPromise = Promise.resolve(false);
            document.querySelectorAll('.room-window.open .room-mount').forEach(mount => {
              const room = mount.closest('.room-window');
              if (room && (room.dataset.loaded === 'true' || room.dataset.loading === 'true')) attachProjectStyleWarning(mount);
            });
            return false;
          });
          return projectCssPromise;
        };
        retryProjectCss = () => loadProjectCss({ retry: true });
        const loadProjectJs = () => {
          if (window.CurioidProjects) return Promise.resolve();
          const jsTiming = startCurioidAssetTiming('project-js');
          return loadAssetWithFallback({
            type: "script",
            file: "runtime/projects/projects-core.js", hash: "0001e02b2739331c064859404473712dd3c93c6ff6adc460f15f0d5fed33b4d6", integrity: "sha384-o7tc+LUdLJZBZMpcdIELgmXnfGypnvIQIYDSpn9G8bz/K02Zj854K48a4kvZ66Ua",
            expected: "Project code",
            isReady: () => Boolean(window.CurioidProjects),
            markReady: element => {
              // Secondary lazy assets follow the exact deployment directory
              // that supplied this runtime; never mix in a canonical-host copy.
              try {
                const loadedUrl = new URL(element.dataset.curioidSourceUrl || element.src, window.location.href);
                loadedUrl.search = "";
                loadedUrl.hash = "";
                window.CURIOID_PROJECT_ASSET_BASE_URL = new URL(".", loadedUrl).href;
              } catch (_) {}
            }
          }).then(value => { finishCurioidAssetTiming(jsTiming); return value; }, error => { finishCurioidAssetTiming(jsTiming); throw error; });
        };

        // Start the stylesheet request before the project script and wait until
        // the stylesheet either loads or reaches its explicit failure/retry state.
        // Project mounts can measure layout during initialization, so mounting
        // against an unstyled DOM is unsafe even when the JavaScript is ready.
        // A stylesheet failure remains non-fatal: loadProjectCss converts it to
        // false, then the runtime starts and each mount receives a retry warning.
        let cssReady;
        try { cssReady = loadProjectCss({retry:Boolean(projectCssError)}); }
        catch (error) { cssReady = Promise.reject(error); }
        cssReady = Promise.resolve(cssReady).catch(error => {
          projectCssError = error;
          projectCssPromise = Promise.resolve(false);
          return false;
        });
        const jsReady = loadProjectJs();
        projectAssetsPromise = Promise.all([cssReady, jsReady])
          .then(([stylesReady]) => {
            if (!stylesReady) {
              const error = projectCssError || new Error('Project styles could not be verified. The app was kept closed to prevent a broken, unstyled interface. Check the deployment assets and use the Refresh control in Health Check if an older service worker is active.');
              error.code = error.code || 'CURIOID_PROJECT_STYLES_UNAVAILABLE';
              throw error;
            }
            const projects = window.CurioidProjects;
            if (!projects) throw new Error("Project core did not initialize.");
            projects.setCategoryLoader(async categoryId => {
              const asset = PROJECT_CATEGORY_ASSETS[categoryId];
              if (!asset) throw new Error(`No category bundle is configured for ${categoryId}.`);
              const started = startCurioidAssetTiming(`project-category-${categoryId}`);
              try {
                await loadAssetWithFallback({
                  type: "script", file: asset.file, hash: asset.hash, integrity: asset.integrity,
                  expected: `${categoryId} project modules`,
                  isReady: () => projects.isCategoryLoaded(categoryId)
                });
                finishCurioidAssetTiming(started);
              } catch (error) {
                finishCurioidAssetTiming(started);
                throw error;
              }
            });
            markCurioidPerformance('curioid:shared-assets:ready');
            measureCurioidPerformance('curioid:shared-assets:load', 'curioid:shared-assets:start', 'curioid:shared-assets:ready');
            return projects;
          })
          .catch(error => { projectAssetsPromise = null; throw error; });
        return projectAssetsPromise;
      }

      // Ask the current release's waiting/active service worker to claim this
      // client when safe, then precache every critical project asset by exact hash.
      // This also works on a first page load before a worker controls the document.
      async function sendCurrentWorkerCommand(type, timeoutMs = 60000) {
        const serviceWorker = navigator.serviceWorker;
        if (!serviceWorker || typeof MessageChannel !== "function") return { available:false, reason:"Service Worker messaging or MessageChannel is unavailable." };
        const serviceRoot = new URL(".", location.href);
        const expectedRelease = readCurioidFooterRelease();
        const expectedUrl = new URL("service-worker-current.js", serviceRoot);
        expectedUrl.searchParams.set("release", expectedRelease);
        let registration = null;
        try {
          // register() starts the update check for this exact release-pinned URL.
          registration = await serviceWorker.register(expectedUrl.href, {scope:serviceRoot.pathname, updateViaCache:"none"});
        } catch (error) {
          try { registration = await serviceWorker.getRegistration(serviceRoot.href); } catch (_) {}
          if (!registration) return { available:false, reason:String(error?.message || error).slice(0,220) };
        }
        const isCurrent = worker => {
          try {
            const url = new URL(worker?.scriptURL || "");
            return url.origin === expectedUrl.origin && url.pathname === expectedUrl.pathname &&
              url.searchParams.get("release") === expectedRelease;
          } catch (_) { return false; }
        };
        const waitForCurrentWorker = (candidate, limit) => new Promise(resolve => {
          let settled = false, timer = 0, watched = null;
          const cleanup = () => {
            candidate.removeEventListener("updatefound", onUpdateFound);
            if (watched) watched.removeEventListener("statechange", onStateChange);
          };
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            cleanup();
            resolve();
          };
          const onStateChange = () => inspect();
          const onUpdateFound = () => inspect();
          const inspect = () => {
            if (isCurrent(candidate.waiting) || isCurrent(candidate.active)) { finish(); return; }
            const installing = candidate.installing;
            if (!isCurrent(installing)) {
              if (watched) { watched.removeEventListener("statechange", onStateChange); watched = null; }
              return;
            }
            if (["installed","activated","redundant"].includes(installing.state)) { finish(); return; }
            if (watched !== installing) {
              if (watched) watched.removeEventListener("statechange", onStateChange);
              watched = installing;
              watched.addEventListener("statechange", onStateChange);
            }
          };
          candidate.addEventListener("updatefound", onUpdateFound);
          timer = setTimeout(finish, Math.min(limit,15000));
          inspect();
        });
        if (registration) {
          await waitForCurrentWorker(registration, timeoutMs);
          try { registration = await serviceWorker.getRegistration(serviceRoot.href) || registration; } catch (_) {}
        }
        const worker = isCurrent(registration?.waiting) ? registration.waiting : isCurrent(registration?.active) ? registration.active : null;
        if (!worker) return { available:false, reason:"No current " + expectedRelease + " worker finished installing. The service-worker update may still be downloading.", active:registration?.active?.scriptURL || null, waiting:registration?.waiting?.scriptURL || null, installing:registration?.installing?.scriptURL || null };
        const send = (command, limit) => new Promise((resolve, reject) => {
          const channel = new MessageChannel();
          let settled = false;
          const finish = (error, value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            channel.port1.onmessage = null;
            try { channel.port1.close(); channel.port2.close(); } catch (_) {}
            error ? reject(error) : resolve(value);
          };
          const timer = setTimeout(() => finish(new Error(`${command} timed out`)), limit);
          channel.port1.onmessage = event => finish(null, event.data || { ok:false, reason:"Worker returned an empty response." });
          channel.port1.onmessageerror = () => finish(new Error(`${command} response could not be decoded`));
          try { worker.postMessage({ type:command, release:expectedRelease }, [channel.port2]); }
          catch (error) { finish(error instanceof Error ? error : new Error(String(error))); }
        });
        if (worker === registration?.active && !serviceWorker.controller) {
          try {
            const claim = await send("CURIOID_CLAIM_CONTROL", Math.min(9000, timeoutMs));
            if (!claim?.ok) return { available:true, controlled:false, claim, precache:null };
          } catch (error) { return { available:true, controlled:false, reason:String(error?.message || error), precache:null }; }
        }
        if (type === "CURIOID_CLAIM_CONTROL") return send(type, timeoutMs);
        const result = await send(type, timeoutMs);
        return { ...result, available:true, controlled:Boolean(serviceWorker.controller), workerScript:worker.scriptURL };
      }

      // Explicit, on-demand deep diagnostics. Each category bundle is loaded
      // directly through the public category API, even when its first catalogue
      // entry is a standalone app that does not live in that bundle.
      // No project is mounted and no project data is written.
      window.CurioidSiteDiagnostics = Object.freeze({
        async loadAllProjectCategories() {
          const projects = await ensureProjectAssets();
          const manifest = projects.getCategoryManifest?.();
          if (!Array.isArray(manifest) || manifest.length !== Object.keys(PROJECT_CATEGORY_ASSETS).length) {
            throw new Error(`Project category manifest is unavailable or incomplete (${Array.isArray(manifest) ? manifest.length : 0} categories).`);
          }
          const results = [];
          for (const entry of manifest) {
            const category = String(entry.category || "");
            const asset = PROJECT_CATEGORY_ASSETS[category];
            const ids = Array.isArray(entry.ids) ? entry.ids : [];
            const startedAt = performance.now();
            try {
              if (!asset) throw new Error(`No verified asset descriptor exists for ${category || "unknown category"}.`);
              if (!ids.length) throw new Error(`The ${category} category has no project IDs to use for its smoke test.`);
              if (!projects.isCategoryLoaded(category)) {
                if (typeof projects.loadCategory === 'function') await projects.loadCategory(category);
                else {
                  const firstBundledProject = ids.find(id => !['dark-looper','vanta-deck','devtoys'].includes(id));
                  if (!firstBundledProject) throw new Error('No bundled project is available to identify this category.');
                  await projects.loadCategoryForId(firstBundledProject);
                }
              }
              const loaded = projects.isCategoryLoaded(category);
              results.push({ category, file:asset.file, ok:loaded,
                moduleCount:ids.length, durationMs:Math.round(performance.now() - startedAt) });
            } catch (error) {
              results.push({ category, file:asset?.file || null, ok:false, error:String(error?.message || error).slice(0,320),
                durationMs:Math.round(performance.now() - startedAt) });
            }
          }
          let precache = null;
          if (navigator.onLine === false) {
            // Category modules already available offline can be smoke-tested without
            // starting network fetches that are guaranteed to fail. The existing
            // verified shell cache is left untouched; the next online Health Check
            // can perform a real current-release precache.
            precache = { available:false, skipped:true, reason:"Skipped while offline; the existing release cache was not modified." };
          } else {
            try { precache = await sendCurrentWorkerCommand("CURIOID_PRECACHE_CURRENT_RELEASE", 60000); }            catch (error) { precache = { available:false, ok:false, reason:String(error?.message || error).slice(0,240) }; }
          }
          return { results, registry:projects.inspectRegistry?.() || null,
            projectCount:projects.ids?.length || 0, loadedCategories:projects.getLoadedCategories?.() || [],
            stylesLoaded:Boolean(document.querySelector('[data-curioid-project-css][data-loaded="true"]')), precache };
        },
        async precacheCurrentReleaseAssets() { return sendCurrentWorkerCommand("CURIOID_PRECACHE_CURRENT_RELEASE", 60000); },
        retryProjectStyles() { return retryProjectCss ? retryProjectCss() : Promise.resolve(false); },
        getProjectStyleStatus() {
          return { loaded: Boolean(document.querySelector('[data-curioid-project-css][data-loaded="true"]')),
            failed: Boolean(projectCssError), error: projectCssError ? String(projectCssError.message || projectCssError).slice(0, 320) : null };
        },
        prepareServiceWorkerUpdate() {
          return typeof refreshCurioidWorker === "function"
            ? refreshCurioidWorker({ activateWaiting: false, timeoutMs: 15000 })
            : Promise.resolve({ available: false });
        }
      });

      // Hint the browser to fetch the shared runtime at low priority after
      // genuine browsing intent. Unlike the old warm-up, this never injects or
      // executes the 1.29 MB bundle while the visitor is only browsing cards.
      // The real app-open path still performs SHA-256/SRI verification before use.
      const SHARED_PREFETCH_ASSETS = Object.freeze([
        { file: "runtime/projects/projects-core.js", hash: "0001e02b2739331c064859404473712dd3c93c6ff6adc460f15f0d5fed33b4d6", as: "script" },
        { file: "runtime/projects/projects-styles.css", hash: "cebf56b5c02b3b1ac72a0c5045e628db6750da31309ec1b8ffecfbe6bd321ed8", as: "style" }
      ]);
      let projectPrefetchScheduled = false;
      const projectPrefetchHints = new Set();
      const projectPrefetchRequestedCategories = new Set();
      function scheduleSharedRuntimePrefetch(categoryId = null) {
        // Category navigation is a stronger signal than general pointer movement:
        // warm only the selected category, never every bundle in the catalogue.
        if (categoryId && PROJECT_CATEGORY_ASSETS[categoryId] &&
            !window.CurioidProjects?.isCategoryLoaded?.(categoryId)) {
          projectPrefetchRequestedCategories.add(categoryId);
        }
        const needsSharedRuntime = !window.CurioidProjects && !projectAssetsPromise &&
          SHARED_PREFETCH_ASSETS.some(asset => !projectPrefetchHints.has(asset.file));
        const needsCategoryBundle = [...projectPrefetchRequestedCategories].some(id => {
          const asset = PROJECT_CATEGORY_ASSETS[id];
          return asset && !projectPrefetchHints.has(asset.file) &&
            !window.CurioidProjects?.isCategoryLoaded?.(id);
        });
        if (projectPrefetchScheduled || document.hidden || (!needsSharedRuntime && !needsCategoryBundle)) return;
        const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        const effectiveType = String(connection?.effectiveType || "").toLowerCase();
        if (connection?.saveData || ["slow-2g", "2g", "3g"].includes(effectiveType) ||
            (Number.isFinite(connection?.downlink) && connection.downlink > 0 && connection.downlink < 2.5) ||
            (Number.isFinite(connection?.rtt) && connection.rtt > 500)) return;
        projectPrefetchScheduled = true;
        const begin = () => {
          projectPrefetchScheduled = false;
          if (document.hidden) return;
          // Prefetch hints must target this deployment too. Canonical URLs are
          // SEO metadata and may resolve to a different site or release.
          const base = new URL(".", location.href);
          const assets = [
            ...(window.CurioidProjects || projectAssetsPromise ? [] : SHARED_PREFETCH_ASSETS),
            ...[...projectPrefetchRequestedCategories]
              .filter(id => !window.CurioidProjects?.isCategoryLoaded?.(id))
              .map(id => PROJECT_CATEGORY_ASSETS[id] ? { ...PROJECT_CATEGORY_ASSETS[id], as: "script" } : null)
              .filter(Boolean)
          ];
          for (const asset of assets) {
            if (projectPrefetchHints.has(asset.file)) continue;
            const url = new URL(asset.file, base);
            if (url.origin !== location.origin) continue;
            url.searchParams.set("v", `sha256-${asset.hash}`);
            const hint = document.createElement("link");
            hint.rel = "prefetch";
            hint.as = asset.as;
            hint.href = url.href;
            hint.crossOrigin = "anonymous";
            hint.referrerPolicy = "strict-origin-when-cross-origin";
            try { hint.fetchPriority = "low"; } catch (_) {}
            hint.dataset.curioidRuntimePrefetch = asset.file;
            hint.addEventListener("error", () => { projectPrefetchHints.delete(asset.file); hint.remove(); }, { once: true });
            document.head.appendChild(hint);
            projectPrefetchHints.add(asset.file);
          }
        };
        if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(begin, { timeout: 2500 });
        else window.setTimeout(begin, 1600);
      }

      function attachProjectStyleWarning(mount) {
        if (!projectCssError || !mount || mount.querySelector('[data-project-style-warning]')) return;
        const warning = document.createElement("aside");
        warning.className = "project-style-warning";
        warning.dataset.projectStyleWarning = "true";
        warning.setAttribute("role", "status");
        const message = document.createElement("p");
        const failedUrls = projectCssError.attemptedUrls?.join("; ") || "the configured projects-styles.css URL";
        message.textContent = `The app runtime loaded, but its visual stylesheet did not. Tried: ${failedUrls}. Check that projects-styles.css is in the same deployment folder as index.html, then retry.`;
        const retry = document.createElement("button");
        retry.type = "button";
        retry.textContent = "Retry styles";
        retry.addEventListener("click", async () => {
          retry.disabled = true;
          retry.textContent = "Retrying…";
          const loaded = await (retryProjectCss ? retryProjectCss() : Promise.resolve(false));
          if (!loaded && warning.isConnected) {
            message.textContent = `Styles still unavailable: ${projectCssError?.message || "unknown loading error"}`;
            retry.disabled = false;
            retry.textContent = "Try again";
          }
        });
        warning.append(message, retry);
        mount.prepend(warning);
      }

      function installAdaptiveProjectFit(room) {
        const body=room.querySelector('.room-body');
        const mount=room.querySelector('.room-mount');
        const root=mount?.querySelector(':scope > .project-tool') || [...(mount?.children||[])].find(node=>node.nodeType===1&&!node.classList.contains('project-style-warning')&&node.tagName!=='IFRAME');
        if(!body||!mount||!root)return;
        // Embedded apps and the dedicated Doors98 native desktop own their
        // viewport. Shrinking a full operating system to fit a popup makes its
        // taskbar and Start menu unusable; let the room body scroll instead.
        const embeddedApp=root.matches?.('.curioid-embedded-app')||root.querySelector?.('.curioid-embedded-app');
        const nativeDesktop=root.matches?.('.doors98-native-os-frame');
        if(embeddedApp||nativeDesktop){
          // A first measurement can happen before a lazy embedded frame is
          // inserted. If the generic fit observer already applied zoom, dispose
          // it now and restore the original scale before handing sizing to the app.
          const priorFitCleanup=room._curioidFitCleanup;
          if(typeof priorFitCleanup==='function'){
            priorFitCleanup();
            room._curioidFitCleanup=null;
          }
          delete room.dataset.curioidFit;
          room.removeAttribute('data-curioid-auto-fit');
          return;
        }
        const disclosure=root.querySelector?.('.tool-controls-disclosure');
        if(disclosure&&!disclosure.dataset.curioidAutoPrepared){
          const groups=disclosure.querySelectorAll('.tool-panel').length;
          const controls=disclosure.querySelectorAll('input,select,textarea,button').length;
          const density=Math.max(groups,Math.ceil(controls/8));
          const viewportHeight=window.visualViewport?.height||window.innerHeight;
          const compact=window.matchMedia('(max-width: 920px)').matches||viewportHeight<760||density>=5;
          disclosure.open=!compact;
          disclosure.dataset.curioidAutoPrepared='true';
          const summary=disclosure.querySelector('summary');
          const updateLabel=()=>{if(summary)summary.textContent=`CONTROLS & OPTIONS · ${groups||density} GROUP${(groups||density)===1?'':'S'} · ${disclosure.open?'OPEN':'COLLAPSED'}`;};
          disclosure.addEventListener('toggle',updateLabel);
          updateLabel();
        }
        if(!window.CSS?.supports?.('zoom','1'))return;
        const originalZoom=root.style.zoom;
        let frame=0,disposed=false,lastZoom=1;
        const update=()=>{
          cancelAnimationFrame(frame);
          frame=requestAnimationFrame(()=>{
            if(disposed||!root.isConnected||!room.classList.contains('open'))return;
            const width=Math.max(260,body.clientWidth-28);
            const height=Math.max(240,body.clientHeight-28);
            const currentZoom=Math.max(.01,Number.parseFloat(root.style.zoom)||1);
            const rect=root.getBoundingClientRect();
            // scrollWidth/scrollHeight can be reported in the element's layout
            // coordinate space while getBoundingClientRect is visually zoomed.
            // Normalize both to the unzoomed coordinate space without toggling
            // zoom back to 1 (which would create a ResizeObserver feedback loop).
            const naturalWidth=Math.max(rect.width/currentZoom,root.scrollWidth);
            const naturalHeight=Math.max(rect.height/currentZoom,root.scrollHeight);
            let next=Math.min(1,width/Math.max(1,naturalWidth),height/Math.max(1,naturalHeight));
            // Shrink dense clusters modestly; preserve readable text and let very
            // long apps scroll instead of becoming microscopic.
            next=Math.max(.68,Math.min(1,next));
            next=Math.round(next*1000)/1000;
            if(Math.abs(next-currentZoom)>.012)root.style.zoom=String(next);
            lastZoom=next;
            if(next<.995){room.dataset.curioidFit=`${Math.round(next*100)}%`;room.setAttribute('data-curioid-auto-fit','true');}
            else{delete room.dataset.curioidFit;room.removeAttribute('data-curioid-auto-fit');}
          });
        };
        const observer=typeof ResizeObserver==='function'?new ResizeObserver(update):null;
        observer?.observe(body);observer?.observe(mount);observer?.observe(root);
        window.addEventListener('resize',update,{passive:true});
        window.visualViewport?.addEventListener('resize',update,{passive:true});
        disclosure?.addEventListener('toggle',update);
        room._curioidFitCleanup=()=>{disposed=true;cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);disclosure?.removeEventListener('toggle',update);root.style.zoom=originalZoom;delete room.dataset.curioidFit;room.removeAttribute('data-curioid-auto-fit');};
        update();
      }

      function mountStandaloneProject(roomId, room, mount) {
        const project = STANDALONE_PROJECT_FILES[roomId];
        if (!project) return false;
        const frame = document.createElement("iframe");
        frame.className = "standalone-project-frame";
        frame.title = project.title;
        frame.loading = "eager";
        frame.setAttribute("sandbox", "allow-scripts allow-downloads");
        frame.referrerPolicy = "strict-origin";
        frame.allow = "autoplay; clipboard-write";
        frame.style.height = "860px";
        frame.setAttribute("allowfullscreen", "");
        let disposed = false;
        const onFrameMessage = event => {
          if (disposed || event.source !== frame.contentWindow || event.origin !== "null" || event.data?.type !== "CURIOID_APP_HEIGHT") return;
          const height = Number(event.data.height);
          if (!Number.isFinite(height) || height < 1 || height > 100000) return;
          const boundedHeight = Math.max(760, Math.min(1900, Math.ceil(height + 16)));
          const fullscreenHeight = room.classList.contains('curioid-fullscreen-window') ? room.querySelector('.room-body')?.clientHeight : 0;
          frame.style.height = fullscreenHeight > 0 ? `${fullscreenHeight}px` : `${boundedHeight}px`;
        };
        window.addEventListener("message", onFrameMessage);
        frame.addEventListener("load", () => { if (disposed || !frame.isConnected || !room.classList.contains("open")) return; finishCurioidProjectLaunch(room); }, { once: true });
        const base = window.CURIOID_PROJECT_ASSET_BASE_URL || new URL(".", window.location.href).href;
        const appUrl = new URL(project.file, base);
        appUrl.hash = project.app;
        frame.src = appUrl.href;
        mount.replaceChildren(frame);
        room._curioidCleanup = () => {
          if (disposed) return;
          disposed = true;
          window.removeEventListener("message", onFrameMessage);
          try { frame.contentWindow?.postMessage({ type: "CURIOID_APP_DISPOSE" }, "*"); } catch (_) {}
          frame.src = "about:blank";
        };
        return true;
      }

      function loadRoom(room) {
        const roomId = room.dataset.room;
        const mount = $(".room-mount", room);
        const launchToken = `${String(roomId).replace(/[^a-z0-9_-]/gi,'-')}:${Math.round(performance.now()*1000)}`;
        room._curioidPerfMark = `curioid:project:${launchToken}`;
        markCurioidPerformance(`${room._curioidPerfMark}:start`);
        if (room.dataset.loaded === "true" || room.dataset.loading === "true") return;
        mount.replaceChildren();
        // Regular projects use the shared module loader; Sandbox is a first-class
        // catalogue application mounted locally through the same room lifecycle.
        const loadToken = (room._loadToken || 0) + 1;
        room._loadToken = loadToken;
        room.dataset.loading = "true";
        room.setAttribute("aria-busy", "true");
        const status = createProjectLoadingStatus("Opening project…");
        mount.appendChild(status);
        if (STANDALONE_PROJECT_IDS.has(roomId)) {
          try {
            if (!room.isConnected || room._loadToken !== loadToken || !room.classList.contains("open")) {
              room.dataset.loading = "false";
              room.setAttribute("aria-busy", "false");
              return;
            }
            mount.replaceChildren();
            if (!mountStandaloneProject(roomId, room, mount)) throw new Error(`No standalone mount is registered for ${roomId}.`);
            room.dataset.loading = "false";
            room.dataset.loaded = "true";
            room.setAttribute("aria-busy", "false");
            window.dispatchEvent(new CustomEvent("curioid:room-mounted", { detail: { id: roomId } }));
          } catch (error) {
            room.dataset.loading = "false";
            room.dataset.loaded = "false";
            room.setAttribute("aria-busy", "false");
            mount.replaceChildren();
            const failure = document.createElement("div");
            failure.className = "project-load-error";
            failure.setAttribute("role", "alert");
            const message = document.createElement("p");
            message.textContent = error?.message || "This standalone project could not be opened.";
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "project-utility-button";
            retry.textContent = "Try again";
            retry.addEventListener("click", () => loadRoom(room), { once: true });
            failure.append(message, retry);
            mount.appendChild(failure);
            console.error("CURIOID standalone project load failed:", roomId, error);
          }
          return;
        }
        ensureProjectAssets().then(async projects => {
          if (!room.isConnected || room._loadToken !== loadToken) return;
          if (!room.classList.contains("open")) {
            room.dataset.loading = "false";
            room.setAttribute("aria-busy", "false");
            return;
          }
          // Load only the selected category's code. The complete catalogue and
          // stable project IDs are already registered in the shared core.
          if (roomId !== "sandbox-os") await projects.loadCategoryForId(roomId);
          if (!room.isConnected || room._loadToken !== loadToken || !room.classList.contains("open")) {
            room.dataset.loading = "false";
            room.setAttribute("aria-busy", "false");
            return;
          }
          mount.replaceChildren();
          if (roomId === "sandbox-os") {
            const feature = document.createElement("section");
            feature.className = "sandbox-os-catalog-feature";
            const copy = document.createElement("div");
            copy.className = "sandbox-os-catalog-copy";
            const kicker = document.createElement("p"); kicker.className = "sandbox-os-catalog-kicker"; kicker.textContent = "YOUR OS / YOUR RULES";
            const title = document.createElement("h3"); title.textContent = "Build a world of your own.";
            const description = document.createElement("p"); description.textContent = "Start simple, go fully custom, or combine both. Build and manage your personal operating systems in one local workshop.";
            const modes = document.createElement("div"); modes.className = "sandbox-os-mode-list";
            for (const [name, detail] of [["Basic","Ready-made modules. No code."],["Advanced","Your own interface and Worker logic."],["Hybrid","Basic tools plus your own additions."]]) {
              const item = document.createElement("span"); item.className = "sandbox-os-mode-pill";
              const strong = document.createElement("b"); strong.textContent = name;
              const small = document.createElement("small"); small.textContent = detail;
              item.append(strong, small); modes.appendChild(item);
            }
            const action = document.createElement("button"); action.type = "button"; action.className = "project-utility-button sandbox-os-open"; action.textContent = "Open Sandbox";
            action.addEventListener("click", async () => {
              action.disabled = true; action.setAttribute("aria-busy", "true");
              try {
                if (!window.CurioidUniverseStudio?.open) throw new Error("Sandbox is still initializing. Try again.");
                await window.CurioidUniverseStudio.open();
              } catch (error) { if (typeof showToast === "function") showToast(error.message || "Sandbox could not open."); }
              finally { if (action.isConnected) { action.disabled = false; action.removeAttribute("aria-busy"); } }
            });
            copy.append(kicker, title, description, modes, action);
            feature.appendChild(copy);
            mount.appendChild(feature);
            room._curioidCleanup = () => { action.disabled = true; };
          } else {
            if (!projects || !projects.ids.includes(roomId)) throw new Error(`No project module is registered for ${roomId}.`);
            room._curioidCleanup = projects.mount(roomId, mount, {
              workspaceMode: room._curioidNextWorkspaceMode || null,
              toast(message, options) {
                if (typeof showToast === "function") showToast(message);
                addSiteNotification(message, roomId, options || {});
              }
            });
            delete room._curioidNextWorkspaceMode;
          }
          attachProjectStyleWarning(mount);
          installAdaptiveProjectFit(room);
          room.dataset.loading = "false";
          room.dataset.loaded = "true";
          room.setAttribute("aria-busy", "false");
          finishCurioidProjectLaunch(room);
          window.dispatchEvent(new CustomEvent('curioid:room-mounted', { detail: { id: roomId } }));
        }).catch(error => {
          if (error?.code === 'CURIOID_SW_RECOVERY_RELOAD') return;
          if (!room.isConnected || room._loadToken !== loadToken) return;
          room.dataset.loading = "false";
          room.setAttribute("aria-busy", "false");
          mount.replaceChildren();
          const failure = document.createElement("div");
          failure.className = "project-load-error";
          failure.setAttribute("role", "alert");
          const message = document.createElement("p");
          message.textContent = error && error.message ? error.message : "This project could not be opened.";
          const retry = document.createElement("button");
          retry.type = "button";
          retry.className = "project-utility-button";
          retry.textContent = "Try again";
          retry.addEventListener("click", async () => {
            retry.disabled = true; retry.textContent = 'Retrying…';
            if (projectCssError && typeof retryProjectCss === 'function') await retryProjectCss();
            loadRoom(room);
          }, { once: true });
          failure.append(message, retry);
          mount.appendChild(failure);
          console.error("CURIOID project load failed:", roomId, error);
        });
      }

      function unloadRoom(room) {
        room._loadToken = (room._loadToken || 0) + 1;
        try { room._curioidFitCleanup?.(); } catch (_) {}
        room._curioidFitCleanup = null;
        room.dataset.loading = "false";
        room.setAttribute("aria-busy", "false");
        if (typeof room._curioidCleanup === "function") {
          try { room._curioidCleanup(); } catch (error) { console.warn("CURIOID cleanup issue:", error); }
          room._curioidCleanup = null;
        }
        const mount = $(".room-mount", room);
        if (mount) mount.replaceChildren();
        room.dataset.loaded = "false";
      }

      function setRoomOpen(room, open, shouldScroll = false) {
        const roomId = room.dataset.room;
        const heading = $(".room-heading", room);
        const body = $(".room-body", room);
        room.classList.toggle("open", open);
        heading.setAttribute("aria-expanded", String(open));
        heading.setAttribute("aria-label", `${ROOM_INFO[roomId]?.title || roomId}. ${ROOM_INFO[roomId]?.description || "Project"}. ${open ? "Collapse this experience." : "Select to enter this experience."}`);
        body.hidden = !open;
        if (open) {
          const nativeOs = ROOM_INFO[roomId]?.category === 'operating-systems';
          if (nativeOs) {
            // The catalogue's content-visibility/containment boundaries create
            // stacking contexts that trap a fixed child below the page. Portal
            // the actual OS room to the body-level overlay; it stays connected
            // and can still request the browser fullscreen top layer itself.
            if (!document.body.classList.contains('curioid-app-open')) {
              curioidSavedPageScroll = window.scrollY || window.pageYOffset || 0;
            }
            curioidPortalNativeOsRoom(room);
            curioidRenderAppSwitcher();
          } else {
            curioidPortalRoom(room);
            curioidActivateRoom(room);
          }
          void recordSiteRecent(roomId);
          loadRoom(room);
          const requestedWorkspaceMode = room._curioidNextWorkspaceMode;
          if (requestedWorkspaceMode && room.dataset.loaded === 'true') {
            window.dispatchEvent(new CustomEvent('curioid:workspace-open-mode', { detail: { parentId: roomId, mode: requestedWorkspaceMode } }));
            delete room._curioidNextWorkspaceMode;
          }
        } else {
          room.classList.remove('curioid-os-window-expanded');
          const osExpand = room.querySelector('[data-curioid-os-window-expand]');
          if (osExpand) {
            osExpand.setAttribute('aria-expanded', 'false');
            osExpand.textContent = '⛶';
            const osTitle = ROOM_INFO[roomId]?.title || roomId;
            osExpand.title = `Expand ${osTitle} workspace`;
            osExpand.setAttribute('aria-label', `Expand ${osTitle} workspace`);
          }
          unloadRoom(room);
          curioidRestoreRoom(room);
          const remainingApps=curioidOpenRooms();
          const stillActive=remainingApps.find(item=>item.dataset.room===curioidActiveRoomId);
          const nextApp=stillActive||remainingApps.reduce((best,item)=>!best||Number(item.style.zIndex||0)>Number(best.style.zIndex||0)?item:best,null);
          if(nextApp)curioidActivateRoom(nextApp);else curioidRenderAppSwitcher();
        }
        updateOpenStatus();
        void saveSiteSession(open?roomId:'');
        if (shouldScroll && room.parentElement !== curioidAppLayer && room.parentElement !== curioidOsLayer) {
          room.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
          if (window.matchMedia("(max-width: 900px)").matches) closeMenu();
        }
      }

      function toggleRoom(room, shouldScroll = false) {
        setRoomOpen(room, !room.classList.contains("open"), shouldScroll);
      }

      function updateOpenStatus() {
        const openCount = $$(".room-window.open").length;
        const activeLabel = openCount === 0 ? '0 experiences open' : `${openCount} experience${openCount === 1 ? '' : 's'} open`;
        $("#topStatus").textContent = activeLabel;
        const statusMirror = $('[data-open-status-mirror]');
        if (statusMirror) statusMirror.textContent = activeLabel;
        const closeAll = $("#closeAllRooms");
        const closeAllMirror = $('[data-close-all-mirror]');
        if (closeAll) closeAll.hidden = openCount < 1;
        if (closeAllMirror) closeAllMirror.hidden = openCount < 1;
      }

      let activeCategoryId = null;
      let browseMode = "home";
      let browseCategoryId = null;
      let browseReturnMode = "home";
      let browseReturnCategoryId = null;
      function setActiveCategory(categoryId) {
        activeCategoryId = categoryId || null;
        let activeButton = null;
        for (const [id, button] of CATEGORY_NAV_BY_ID) {
          const active = id === activeCategoryId;
          button.classList.toggle("active", active);
          if (active) { button.setAttribute("aria-current", "location"); activeButton = button; }
          else button.removeAttribute("aria-current");
        }
        const allButton = $('#categoryNav [data-browse-all]');
        if (allButton) {
          const active = browseMode === "all";
          allButton.classList.toggle("active", active);
          allButton.setAttribute("aria-pressed", String(active));
          if (active) allButton.setAttribute("aria-current", "location");
          else allButton.removeAttribute("aria-current");
        }
        // Keep the selected collection visible inside the scrollable sidebar without moving the page.
        if (activeButton) {
          const sidebar = $("#sidebar");
          const collectionDisclosure = activeButton.closest('details');
          if (!collectionDisclosure || collectionDisclosure.open) {
            const sideRect = sidebar.getBoundingClientRect();
            const itemRect = activeButton.getBoundingClientRect();
            if (itemRect.width && itemRect.height && itemRect.top < sideRect.top + 8) sidebar.scrollTop -= (sideRect.top + 8 - itemRect.top);
            else if (itemRect.width && itemRect.height && itemRect.bottom > sideRect.bottom - 8) sidebar.scrollTop += (itemRect.bottom - (sideRect.bottom - 8));
          }
        }
      }
      function setBrowsePresentation(mode, categoryId = null, options = {}) {
        if (mode !== "home") ensureCategoriesRendered();
        browseMode = mode;
        browseCategoryId = mode === "category" ? categoryId : null;
        const home = mode === "home";
        const searching = mode === "search";
        const host = $("#categorySections");
        const storiesSpotlight = $("#storiesSpotlight");
        if (storiesSpotlight) storiesSpotlight.hidden = !(mode === "category" && categoryId === "strange-archives");
        const discovery = $("#discoveryChoices");
        const featured = $("#featuredQuickstart");
        const label = $("#catalogLabel");
        const categoriesButton = $("#returnToCategories");
        if (categoriesButton) categoriesButton.hidden = mode !== "category" && mode !== "all" && mode !== "collection";
        const collectionEmpty = $('#userCollectionEmptyState');
        host.hidden = home;
        discovery.hidden = !home;
        if (featured) featured.hidden = !home;
        label.hidden = home;
        host.classList.toggle("is-single-category", mode === "category" || mode === "collection");
        const selectedCollection = mode === 'collection' ? userCollections.find(item => item.id === activeUserCollectionId) : null;
        const selectedCollectionIds = new Set(selectedCollection?.projectIds || []);
        if (collectionEmpty) collectionEmpty.hidden = mode !== 'collection' || selectedCollectionIds.size > 0;
        for (const category of CATEGORIES) {
          const section = CATEGORY_SECTION_BY_ID.get(category.id);
          const categoryHasCollectionItems = category.rooms.some(roomId => selectedCollectionIds.has(roomId));
          if (section) section.hidden = mode === "category" ? category.id !== categoryId : mode === 'collection' ? !categoryHasCollectionItems : false;
          for (const roomId of category.rooms) {
            const card = ROOM_CARD_BY_ID.get(roomId);
            if (card) card.hidden = mode === 'collection' && !selectedCollectionIds.has(roomId);
          }
          const crossList = section?.querySelector('.category-crosslist');
          if (crossList) crossList.hidden = mode === 'collection';
          const divider = section?.querySelector('[data-category-more-divider]');
          if (divider) divider.hidden = mode === 'collection' ? true : false;
          const navButton = CATEGORY_NAV_BY_ID.get(category.id);
          if (navButton) navButton.hidden = false;
        }
        if (home) {
          if (collectionEmpty) collectionEmpty.hidden = true;
          setActiveCategory(null);
          if ($('#catalogTitle')) $('#catalogTitle').textContent = 'All projects';
          if ($('#catalogHint')) $('#catalogHint').textContent = 'FEATURED FIRST · BROWSE EVERY COLLECTION';
        } else if (mode === "all") {
          if (collectionEmpty) collectionEmpty.hidden = true;
          setActiveCategory(null);
          if ($('#catalogTitle')) $('#catalogTitle').textContent = 'All projects';
          if ($('#catalogHint')) $('#catalogHint').textContent = 'FEATURED FIRST · BROWSE EVERY COLLECTION';
        } else if (mode === "collection") {
          setActiveCategory(null);
          const collection = selectedCollection;
          if ($('#catalogTitle')) $('#catalogTitle').textContent = collection?.name || 'My collection';
          if ($('#catalogHint')) $('#catalogHint').textContent = `${collection?.projectIds.length || 0} PROJECTS · SAVED ONLY IN THIS BROWSER`;
        } else if (mode === "category") {
          if (collectionEmpty) collectionEmpty.hidden = true;
          setActiveCategory(categoryId);
          const category = CATEGORIES.find(item => item.id === categoryId);
          const discoveryChoice = Array.from(document.querySelectorAll('[data-browse-category]')).find(button => button.dataset.browseCategory === categoryId);
          const pathLabel = discoveryChoice?.querySelector('.discovery-title')?.textContent?.trim();
          if ($('#catalogTitle')) $('#catalogTitle').textContent = pathLabel || category?.title || 'Projects';
          if ($('#catalogHint')) $('#catalogHint').textContent = `${category?.featured?.length || 0} FEATURED · ${category?.rooms?.length || 0} PROJECTS`;
        } else if (searching) {
          if (collectionEmpty) collectionEmpty.hidden = true;
          setActiveCategory(null);
          if ($('#catalogTitle')) $('#catalogTitle').textContent = 'Search results';
          if ($('#catalogHint')) $('#catalogHint').textContent = 'MATCHING NAMES, IDEAS AND PROJECT TAGS';
        }
        document.querySelectorAll('[data-browse-category]').forEach(button => {
          const selected = mode === "category" && button.dataset.browseCategory === categoryId;
          button.classList.toggle("is-selected", selected);
          button.setAttribute("aria-pressed", String(selected));
        });
        document.querySelectorAll('#discoveryChoices [data-browse-all]').forEach(button => {
          const selected = mode === "all";
          button.classList.toggle("is-selected", selected);
          button.setAttribute("aria-pressed", String(selected));
        });
        if (options.scroll && !home) {
          // Keep the category return control visible at the top of the selected collection.
          const target = mode === "category" ? label : host;
          requestAnimationFrame(() => target?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }));
        }
      }
      function showCategory(categoryId, options = {}) {
        activeUserCollectionId = null;
        ensureCategoriesRendered();
        if (!CATEGORY_SECTION_BY_ID.has(categoryId)) return;
        if (projectSearch?.value) {
          projectSearch.value = "";
          clearProjectSearch.hidden = true;
        }
        searchResultsStatus.hidden = true;
        searchEmpty.hidden = true;
        setBrowsePresentation("category", categoryId, { scroll: options.scroll !== false });
        if (!['sound-motion', 'creative-tools'].includes(categoryId)) scheduleSharedRuntimePrefetch(categoryId);
      }
      function showAllProjects(options = {}) {
        activeUserCollectionId = null;
        const browseDisclosure = $('#browseCollections');
        if (browseDisclosure) browseDisclosure.open = true;
        if (projectSearch?.value) projectSearch.value = "";
        if (clearProjectSearch) clearProjectSearch.hidden = true;
        searchResultsStatus.hidden = true;
        searchEmpty.hidden = true;
        setBrowsePresentation("all", null, { scroll: options.scroll !== false });
      }
      function showDiscoveryHome(options = {}) {
        activeUserCollectionId = null;
        if (projectSearch?.value) projectSearch.value = "";
        if (clearProjectSearch) clearProjectSearch.hidden = true;
        searchResultsStatus.hidden = true;
        searchEmpty.hidden = true;
        browseReturnMode = "home";
        browseReturnCategoryId = null;
        setBrowsePresentation("home", null, { scroll: false });
        if (options.scroll !== false) window.scrollTo({ top: 0, behavior: scrollBehavior() });
      }

      function closeMenu(restoreFocus = false) {
        const wasOpen = document.body.classList.contains("menu-open");
        document.body.classList.remove("menu-open");
        $("#menuToggle").setAttribute("aria-expanded", "false");
        $("#menuToggle").setAttribute("aria-label", "Open project menu");
        if (restoreFocus && wasOpen) $("#menuToggle").focus({ preventScroll: true });
      }

      const deepDiscovery = document.getElementById('deeperCatalogue');
      if (document.getElementById('featuredPreviewGrid')) renderFeaturedProjects(0);
      deepDiscovery?.addEventListener('toggle', syncPreviewCycle);
      initializePreviewCycle();
      $("#featuredPreviewGrid")?.addEventListener('click', event => {
        const card = event.target.closest('[data-featured-project]');
        if (card) openUniverseProject(card.dataset.featuredProject);
      });
      $("#featuredPrevious")?.addEventListener('click', () => renderFeaturedProjects(featuredPageIndex - 1));
      $("#featuredNext")?.addEventListener('click', () => renderFeaturedProjects(featuredPageIndex + 1));
      $("#featuredCarousel")?.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
        const restoreProjectFocus = Boolean(event.target.closest?.('[data-featured-project]'));
        event.preventDefault();
        renderFeaturedProjects(featuredPageIndex + (event.key === 'ArrowRight' ? 1 : -1));
        if (restoreProjectFocus) document.querySelector('#featuredPreviewGrid [data-featured-project]')?.focus({ preventScroll: true });
      });

      $("#categoryNav").addEventListener("click", event => {
        const all = event.target.closest("[data-browse-all]");
        if (all) showAllProjects();
        else {
          const nav = event.target.closest(".nav-item[data-category]");
          if (!nav) return;
          showCategory(nav.dataset.category);
        }
        if (window.matchMedia("(max-width: 900px)").matches) closeMenu();
      });
      $("#discoveryChoices").addEventListener("click", event => {
        const all = event.target.closest("[data-browse-all]");
        if (all) { showAllProjects(); return; }
        const workshopProject = event.target.closest("[data-workshop-project]");
        if (workshopProject) { openUniverseProject(workshopProject.dataset.workshopProject); return; }
        const starterProject = event.target.closest("[data-starter-project]");
        if (starterProject) { openUniverseProject(starterProject.dataset.starterProject); return; }
        const storyProject = event.target.closest("[data-story-project]");
        if (storyProject) { openUniverseProject(storyProject.dataset.storyProject); return; }
        const workshopBrowse = event.target.closest("[data-workshop-browse]");
        if (workshopBrowse) { showAllProjects(); return; }
        const build = event.target.closest("[data-build-project]");
        if (build) { openUniverseProject(build.dataset.buildProject); return; }
        const choice = event.target.closest("[data-browse-category]");
        if (choice) showCategory(choice.dataset.browseCategory);
      });
      $("#returnToCategories").addEventListener("click", () => showDiscoveryHome());
      $("#brandHome").addEventListener("click", event => {
        event.preventDefault();
        showDiscoveryHome();
        if (window.matchMedia("(max-width: 900px)").matches) closeMenu();
      });
      $("#menuToggle").addEventListener("click", () => {
        const open = !document.body.classList.contains("menu-open");
        document.body.classList.toggle("menu-open", open);
        $("#menuToggle").setAttribute("aria-expanded", String(open));
        $("#menuToggle").setAttribute("aria-label", open ? "Close project menu" : "Open project menu");
      });
      $("#scrim").addEventListener("click", closeMenu);
      $("#closeAllRooms").addEventListener("click", () => {
        $$(".room-window.open").forEach(room => setRoomOpen(room, false));
        updateOpenStatus();
        showToast("All open experiences are closed.");
      });
      $('[data-close-all-mirror]')?.addEventListener('click', () => $('#closeAllRooms')?.click());
      document.addEventListener("keydown", event => {
        const target = event.target;
        const editing = target && (target.matches?.("input, textarea, select") || target.isContentEditable);
        if (event.key === "Escape") {
          closeMenu(true);
          return;
        }
        if (!editing && !event.altKey && !event.ctrlKey && !event.metaKey && event.key === "?") {
          event.preventDefault();
          openKeyboardShortcuts();
          return;
        }
        if (!editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          openCommandPalette();
        }
      });

      function openUniverseProject(projectId) {
        ensureCategoriesRendered();
        const requestedId = canonicalRoomId(String(projectId || ''));
        if (openTopLevelProject(requestedId)) return;
        const alias = WORKSPACE_APP_ALIASES[requestedId] || null;
        const resolvedId = alias ? alias.parentId : requestedId;
        const target = document.getElementById(`room-${resolvedId}`);
        if (!target) return;
        if (projectSearch && projectSearch.value) { projectSearch.value = ''; applyProjectSearch(); }
        if (alias) target._curioidNextWorkspaceMode = alias.modeId;
        const section = target.closest('[data-category-section]');
        if (section) {
          const categoryId = section.dataset.categorySection;
          if (browseMode !== "all" && browseMode !== 'collection' && !(browseMode === "category" && browseCategoryId === categoryId)) setBrowsePresentation("category", categoryId, { scroll: false });
        }
        setRoomOpen(target, true, false);
        requestAnimationFrame(() => target.querySelector('.room-heading')?.focus({preventScroll:true}));
      }
      window.CurioidNavigateToProject = openUniverseProject;
      const duoGameIndex = Array.isArray(window.CURIOID_DUO_GAME_INDEX) ? window.CURIOID_DUO_GAME_INDEX : [];
      const duoGameById = new Map(duoGameIndex.filter(game => game && typeof game.id === 'string').map(game => [game.id, game]));
      function navigateToDuoGame(gameId) {
        const game = duoGameById.get(String(gameId || ''));
        if (!game) return false;
        window.CurioidPendingDuoGameId = game.id;
        openUniverseProject('duo');
        const frame = document.querySelector('#room-duo [data-curioid-duo-frame]');
        if (frame?._curioidDuoReady && typeof frame._curioidDuoNonce === 'string' && frame._curioidDuoNonce) {
          try {
            if(!frame._curioidDuoPort)throw new Error('DUO private channel is not ready');
            frame._curioidDuoPort.postMessage({ type:'CURIOID_DUO_OPEN_GAME', nonce:frame._curioidDuoNonce, gameId:game.id });
            window.CurioidPendingDuoGameId = null;
          } catch (_) { /* The pending request is retained for the next DUO ready signal. */ }
        }
        return true;
      }
      window.CurioidNavigateToDuoGame = navigateToDuoGame;
      function openProjectFromShareHash() {
        if (!location.hash.startsWith('#curioid=')) return false;
        let projectId = '';
        try { projectId = decodeURIComponent(location.hash.slice('#curioid='.length)); }
        catch (_) { return false; }
        projectId=canonicalRoomId(projectId);
        if (!Object.prototype.hasOwnProperty.call(ROOM_INFO, projectId)) return false;
        openUniverseProject(projectId);
        return true;
      }
      window.addEventListener('hashchange', openProjectFromShareHash);
      if (location.hash.startsWith('#curioid=')) requestAnimationFrame(openProjectFromShareHash);
      $('[data-site-recovery-file]')?.addEventListener('change',async event=>{
        const input=event.currentTarget,file=input.files?.[0];input.value='';if(!file)return;
        try{await importSiteRecoveryCopy(file);}catch(error){showToast(`Recovery import was not completed. ${String(error?.message||error).slice(0,220)}`);}
      });
      $('#personalShortcuts')?.addEventListener('click', async event => {
        const restoreSession = event.target.closest('[data-restore-site-session]');
        if (restoreSession) { await restoreSiteSession(); return; }
        const clearSession=event.target.closest('[data-clear-site-session]');
        if(clearSession){await clearSiteSession();return;}
        const exportRecovery=event.target.closest('[data-export-site-recovery]');
        if(exportRecovery){exportSiteRecoveryCopy();return;}
        const importRecovery=event.target.closest('[data-import-site-recovery]');
        if(importRecovery){const picker=$('[data-site-recovery-file]');if(picker){picker.value='';picker.click();}return;}
        const clearFavorites = event.target.closest('[data-clear-site-favorites]');
        if (clearFavorites) {
          if (!siteFavorites.length) return;
          try{siteFavorites=await storeSiteIds(SITE_FAVORITES_KEY,()=>[]);}catch(error){showToast(`Favorites were not cleared. ${String(error?.message||error).slice(0,160)}`);return;}
          $$('[data-room-favorite]').forEach(button => {
            const roomId = button.dataset.roomFavorite;
            const info = ROOM_INFO[roomId];
            if (!info) return;
            button.classList.remove('is-favorite');
            button.setAttribute('aria-pressed', 'false');
            button.setAttribute('aria-label', `Add ${info.title} to favorites`);
            button.title = 'Add to favorites';
            button.textContent = '☆';
          });
          renderPersonalShortcuts();
          if (!siteFavorites.length) showToast('Favorites cleared.');
          return;
        }
        const clearRecent = event.target.closest('[data-clear-site-recents]');
        if (clearRecent) {
          if (!siteRecents.length) return;
          try{siteRecents=await storeSiteIds(SITE_RECENTS_KEY,()=>[]);}catch(error){showToast(`Recent history was not cleared. ${String(error?.message||error).slice(0,160)}`);return;}
          renderPersonalShortcuts();
          if (!siteRecents.length) showToast('Recent projects cleared.');
          return;
        }
        const button = event.target.closest('[data-shortcut-project]');
        if (button) openUniverseProject(button.dataset.shortcutProject);
      });
      $('#openConnectConsole')?.addEventListener('click', async () => {
        const button = $('#openConnectConsole');
        if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
        try {
          await ensureProjectAssets();
          if (!window.CurioidConnect || !window.CurioidConnectConsole) throw new Error('CURIOID Connect did not initialize.');
          window.CurioidConnect.syncCatalogue(window.CurioidCatalogue);
          window.CurioidConnectConsole.open();
        } catch (error) { showToast(`Connect Console could not open: ${error.message}`); }
        finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
      });
      $('#openBrowserVault')?.addEventListener('click', async () => {
        const button = $('#openBrowserVault');
        if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
        try {
          await ensureProjectAssets();
          window.dispatchEvent(new CustomEvent('curioid:open-vault'));
        } catch (error) { showToast(`Browser Vault could not open: ${error.message}`); }
        finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
      });
      $('#openCreatorWorkshop')?.addEventListener('click', async () => {
        const button = $('#openCreatorWorkshop');
        if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
        let roomListener = null, timeoutId = 0;
        try {
          await ensureProjectAssets();
          if (typeof window.CurioidNavigateToProject !== 'function') throw new Error('The project launcher is not ready.');
          let opened = false;
          const openWorkbench = () => {
            if (opened) return true;
            if (typeof window.CurioidAuraOpenApp !== 'function') return false;
            opened = window.CurioidAuraOpenApp('creator-workbench') === true;
            if (opened) {
              if (roomListener) window.removeEventListener('curioid:room-mounted', roomListener);
              clearTimeout(timeoutId);
            }
            return opened;
          };
          roomListener = event => { if (event.detail?.id === 'aura-synthesis') openWorkbench(); };
          window.addEventListener('curioid:room-mounted', roomListener);
          window.CurioidNavigateToProject('aura-synthesis');
          if (!openWorkbench()) timeoutId = setTimeout(() => {
            if (roomListener) window.removeEventListener('curioid:room-mounted', roomListener);
            if (!opened) showToast('AURA is still initializing. Open its Start menu and choose Creator Workbench.');
          }, 15000);
        } catch (error) { showToast(`Creator Workshop could not open: ${error.message}`); }
        finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
      });
      $('#openWorkflowStudio')?.addEventListener('click', async () => {
        const button = $('#openWorkflowStudio');
        if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
        try {
          await ensureProjectAssets();
          if (window.CurioidWorkflowStudio?.open) window.CurioidWorkflowStudio.open();
          else throw new Error('Workflow Studio did not initialize.');
        } catch (error) { showToast(`Workflow Studio could not open: ${error.message}`); }
        finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
      });
      $('#openUniverseWorkshop')?.addEventListener('click', async () => {
        const button = $('#openUniverseWorkshop');
        if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
        try {
          await ensureProjectAssets();
          if (window.CurioidUniverseStudio?.open) window.CurioidUniverseStudio.open();
          else throw new Error('Sandbox did not initialize.');
        } catch (error) { showToast(`Sandbox could not open: ${error.message}`); }
        finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
      });
      $('#openMySandboxWorlds')?.addEventListener('click', async () => {
        const button = $('#openMySandboxWorlds');
        if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
        try {
          await ensureProjectAssets();
          if (window.CurioidUniverseStudio?.open) window.CurioidUniverseStudio.open({ tab: 'worlds' });
          else throw new Error('Sandbox did not initialize.');
        } catch (error) { showToast(`My Sandbox could not open: ${error.message}`); }
        finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
      });
      const maybeWarmForProjectIntent = event => {
        const heading = event.target.closest?.('.room-heading');
        const room = heading?.closest('.room-window');
        const id = room?.dataset.room;
        if (id && !STANDALONE_PROJECT_IDS.has(id) && !TOP_LEVEL_PROJECT_ROUTES[id]) scheduleSharedRuntimePrefetch();
      };
      $('#categorySections').addEventListener('pointerover', maybeWarmForProjectIntent, { passive: true });
      $('#categorySections').addEventListener('pointerdown', maybeWarmForProjectIntent, { passive: true });
      $('#categorySections').addEventListener('focusin', maybeWarmForProjectIntent);
      $('#categorySections').addEventListener('click', event => {
        const tag = event.target.closest('[data-project-tag]');
        if (tag) {
          if (browseMode !== "search") { browseReturnMode = browseMode; browseReturnCategoryId = browseCategoryId; }
          projectSearch.value = tag.dataset.projectTag || "";
          applyProjectSearch();
          $('#catalogLabel')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
          return;
        }
        const studioFilter = event.target.closest('[data-studio-filter]');
        if (studioFilter) {
          activeStudioToolFilter = STUDIO_TOOL_FILTERS.some(item => item.id === studioFilter.dataset.studioFilter) ? studioFilter.dataset.studioFilter : "all";
          syncStudioToolFilters();
          applyProjectSearch();
          return;
        }
        // Room-card actions have direct listeners so they continue working after
        // an open card is moved into the fullscreen app layer.
      });

      // Personal collections are rendered independently of the large project grid.
      renderUserCollections();
      $('#createProjectCollectionForm')?.addEventListener('submit', async event => {
        event.preventDefault();
        const input = $('#newProjectCollectionName'), name = String(input?.value || '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, USER_COLLECTIONS_NAME_MAX);
        if (!name) { showToast('Give your collection a name first.'); input?.focus(); return; }
        if (userCollections.some(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) { showToast('A collection with that name already exists.'); input?.select(); return; }
        if (userCollections.length >= USER_COLLECTIONS_MAX) { showToast(`You can create up to ${USER_COLLECTIONS_MAX} collections.`); return; }
        try { await persistUserCollections([...userCollections, { id: createUserCollectionId(), name, projectIds: [] }]); input.value = ''; showToast(`Created ${name}.`); }
        catch (error) { showToast(error.message || 'The collection was not created.'); }
      });
      $('#projectCollectionsList')?.addEventListener('click', async event => {
        const open = event.target.closest('[data-open-user-collection]');
        if (open) { showUserCollection(open.dataset.openUserCollection); if (window.matchMedia('(max-width: 900px)').matches) closeMenu(); return; }
        const remove = event.target.closest('[data-delete-user-collection]');
        if (!remove) return;
        const target = userCollections.find(item => item.id === remove.dataset.deleteUserCollection); if (!target) return;
        if (!window.confirm(`Delete the collection “${target.name}”? Its projects will remain in CURIOID.`)) return;
        try { await persistUserCollections(userCollections.filter(item => item.id !== target.id)); if (activeUserCollectionId === target.id) { activeUserCollectionId = null; showAllProjects({ scroll: false }); } showToast(`Deleted ${target.name}.`); }
        catch (error) { showToast(error.message || 'The collection was not deleted.'); }
      });
      $('#exportProjectCollections')?.addEventListener('click', exportUserCollections);
      $('#importProjectCollections')?.addEventListener('click', () => { const picker = $('#importProjectCollectionsFile'); if (picker) { picker.value = ''; picker.click(); } });
      $('#importProjectCollectionsFile')?.addEventListener('change', async event => { const input = event.currentTarget, file = input.files?.[0]; input.value = ''; if (!file) return; try { await importUserCollections(file); showToast('Collections imported.'); } catch (error) { showToast(`Collections were not imported. ${String(error?.message || error).slice(0,180)}`); } });
      // Keep the landing page genuinely lightweight. The full catalogue creates
      // thousands of card nodes and is rendered only after an explicit browse,
      // category, ALL or search action calls ensureCategoriesRendered().
      // Do not turn an idle homepage visit into a multi-thousand-node main-thread task.
      renderPersonalShortcuts();
      // Aether share URLs open the Web Experiments project directly, then the app
      // consumes its compact #aether= state and restores the shared workspace.
      if (location.hash.startsWith("#aether=")) {
        ensureCategoriesRendered();
        const sharedRoom = $("#room-aether-os");
        if (sharedRoom) {
          setBrowsePresentation("category", "operating-systems", { scroll: false });
          setRoomOpen(sharedRoom, true, false);
          requestAnimationFrame(() => sharedRoom.scrollIntoView({ behavior: "auto", block: "start" }));
        }
      }

      // Fast local project finder: filters the already-rendered card list without
      // mounting any project code or changing saved state.
      const projectSearch = $("#projectSearch");
      document.addEventListener("keydown", event => {
        const target = event.target;
        const editing = target && (target.matches?.("input, textarea, select") || target.isContentEditable);
        if (editing || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "/") {
          const search = $("#projectSearch");
          if (search) { event.preventDefault(); search.focus(); search.select(); }
        }
      });
      const clearProjectSearch = $("#clearProjectSearch");
      const searchResultsStatus = $("#searchResultsStatus");
      const searchEmpty = $("#searchEmpty");
      const duoGameSearchResults = $("#duoGameSearchResults");
      function renderDuoGameSearchResults(query) {
        if (!duoGameSearchResults) return 0;
        const tokens = query.split(/\s+/).filter(Boolean);
        const matches = tokens.length ? duoGameIndex.filter(game => {
          const haystack = `${game.title} ${game.genre || ''} ${game.category || ''} ${game.id}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
          return tokens.every(token => haystack.includes(token));
        }).slice(0, 12) : [];
        duoGameSearchResults.replaceChildren();
        duoGameSearchResults.hidden = matches.length === 0;
        if (!matches.length) return 0;
        const heading = document.createElement('p');
        heading.className = 'duo-game-search-heading';
        heading.textContent = `Games & Arcades / Duo / ${matches.length} matching game${matches.length === 1 ? '' : 's'}`;
        duoGameSearchResults.appendChild(heading);
        matches.forEach(game => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'duo-game-search-result';
          const icon = document.createElement('span'); icon.className = 'duo-game-search-icon'; icon.setAttribute('aria-hidden','true'); icon.textContent = game.icon || '◈';
          const copy = document.createElement('span'); copy.className = 'duo-game-search-copy';
          const title = document.createElement('strong'); title.textContent = game.title;
          const meta = document.createElement('small'); meta.textContent = `${game.genre || 'DUO game'} · ${game.category || 'game'} · Games & Arcades → Duo`;
          copy.append(title,meta);
          const open = document.createElement('span'); open.className = 'duo-game-search-open'; open.textContent = 'OPEN ↗';
          button.append(icon,copy,open);
          button.addEventListener('click',()=>navigateToDuoGame(game.id));
          duoGameSearchResults.appendChild(button);
        });
        return matches.length;
      }
      function applyProjectSearch() {
        if ((projectSearch.value || "").trim()) ensureCategoriesRendered();
        const query = (projectSearch.value || "").trim().toLocaleLowerCase();
        if (query) {
          if (browseMode !== "search") {
            browseReturnMode = browseMode;
            browseReturnCategoryId = browseCategoryId;
          }
          if (browseMode !== "search") setBrowsePresentation("search", null, { scroll: false });
        } else if (browseMode === "search") {
          const returnMode = browseReturnMode || "home";
          const returnCategory = browseReturnCategoryId;
          setBrowsePresentation(returnMode, returnCategory, { scroll: false });
        }
        if (query && activeStudioToolFilter !== "all") {
          activeStudioToolFilter = "all";
          syncStudioToolFilters();
        }
        const studioFilter = STUDIO_TOOL_FILTERS.find(item => item.id === activeStudioToolFilter) || STUDIO_TOOL_FILTERS[0];
        const studioIds = new Set(studioFilter.rooms);
        const selectedCollection = browseMode === 'collection' || (browseMode === 'search' && browseReturnMode === 'collection') ? userCollections.find(item => item.id === activeUserCollectionId) : null;
        const collectionFilterIds = selectedCollection ? new Set(selectedCollection.projectIds) : null;
        const collectionModeByParent = new Map();
        if (selectedCollection && collectionFilterIds) {
          for (const savedId of selectedCollection.projectIds) {            const alias = WORKSPACE_APP_ALIASES[savedId];
            if (alias) {
              collectionFilterIds.add(alias.parentId);
              if (!collectionModeByParent.has(alias.parentId)) collectionModeByParent.set(alias.parentId, alias.modeId);
            }
          }
        }
        const searchModeByParent = new Map();
        if (query) {
          for (const [modeId, alias] of Object.entries(WORKSPACE_APP_ALIASES)) {
            const info = ROOM_INFO[modeId];
            const searchable = `${info?.title || modeId} ${info?.description || ''} ${info?.copy || ''} ${modeId}`.toLocaleLowerCase();
            if (searchable.includes(query) && (!collectionFilterIds || collectionFilterIds.has(modeId))) {
              if (!searchModeByParent.has(alias.parentId)) searchModeByParent.set(alias.parentId, alias.modeId);
            }
          }
        }
        let matches = 0;
        CATEGORIES.forEach(category => {
          const section = CATEGORY_SECTION_BY_ID.get(category.id);
          let categoryMatches = 0;
          category.rooms.forEach(roomId => {
            const room = ROOM_CARD_BY_ID.get(roomId);
            if (!room) return;
            const queryMatch = !query || ROOM_SEARCH_TEXT_BY_ID.get(roomId).includes(query);
            const groupMatch = category.id !== "creative-tools" || activeStudioToolFilter === "all" || studioIds.has(roomId);
            const collectionMatch = !collectionFilterIds || collectionFilterIds.has(roomId);
            const match = queryMatch && groupMatch && collectionMatch;
            const preferredMode = match ? (searchModeByParent.get(roomId) || collectionModeByParent.get(roomId)) : null;
            if (preferredMode) room._curioidNextWorkspaceMode = preferredMode;
            else if (!selectedCollection && !query) delete room._curioidNextWorkspaceMode;
            if (!match && room.classList.contains("open")) setRoomOpen(room, false);
            room.hidden = !match;
            if (match) { matches++; categoryMatches++; }
          });
          if (section) section.hidden = query ? categoryMatches === 0 : browseMode === "category" ? category.id !== browseCategoryId : browseMode === 'collection' ? !category.rooms.some(id => collectionFilterIds && collectionFilterIds.has(id)) : false;
          const divider = section?.querySelector('[data-category-more-divider]');
          if (divider) {
            const featuredIds = new Set(category.featured || []);
            divider.hidden = !category.rooms.some(id => !featuredIds.has(id) && !ROOM_CARD_BY_ID.get(id)?.hidden);
          }
          const navButton = CATEGORY_NAV_BY_ID.get(category.id);
          if (navButton) navButton.hidden = false;
        });
        const duoMatches = renderDuoGameSearchResults(query);
        clearProjectSearch.hidden = !query;
        searchEmpty.hidden = !query || matches > 0 || duoMatches > 0;
        searchResultsStatus.hidden = !query;
        searchResultsStatus.textContent = `${matches} project${matches === 1 ? '' : 's'} · ${duoMatches} DUO game${duoMatches === 1 ? '' : 's'} found`;
        if (query && matches) {
          const first = CATEGORIES.find(category => category.rooms.some(id => !ROOM_CARD_BY_ID.get(id)?.hidden));
          if (first) setActiveCategory(first.id);
        } else if (!query) {
          CATEGORIES.forEach(category => {
            const section = CATEGORY_SECTION_BY_ID.get(category.id);
            const divider = section?.querySelector('[data-category-more-divider]');
            if (divider) divider.hidden = false;
          });
          scheduleScrollUIUpdate();
        }
      }
      projectSearch.addEventListener("input", applyProjectSearch);
      clearProjectSearch.addEventListener("click", () => { projectSearch.value = ""; applyProjectSearch(); projectSearch.focus(); });
      projectSearch.addEventListener("keydown", event => { if (event.key === "Escape") { projectSearch.value = ""; applyProjectSearch(); projectSearch.blur(); } });

      // One fast launcher for projects, worlds, saved shortcuts and common site actions.
      // Public catalogue metadata is always searchable. Private app records require both
      // an explicit toggle and a provider-owned Connect grant for this session.
      const commandDialog = document.createElement('dialog');
      commandDialog.className = 'curioid-command-dialog';
      commandDialog.setAttribute('aria-labelledby', 'commandPaletteTitle');
      const commandShell = document.createElement('section');
      commandShell.className = 'command-palette-shell';
      const commandHead = document.createElement('header');
      commandHead.className = 'command-palette-head';
      const commandHeadCopy = document.createElement('div');
      commandHeadCopy.className = 'command-palette-head-copy';
      const commandKicker = document.createElement('small');
      commandKicker.textContent = 'CURIOID / QUICK LAUNCH';
      const commandTitle = document.createElement('strong');
      commandTitle.id = 'commandPaletteTitle';
      commandTitle.textContent = 'Find a project or action';
      commandHeadCopy.append(commandKicker, commandTitle);
      const commandClose = document.createElement('button');
      commandClose.type = 'button';
      commandClose.className = 'command-palette-close';
      commandClose.setAttribute('aria-label', 'Close quick launch');
      commandClose.textContent = '×';
      commandHead.append(commandHeadCopy, commandClose);
      const commandSearchWrap = document.createElement('div');
      commandSearchWrap.className = 'command-palette-search-wrap';
      const commandInput = document.createElement('input');
      commandInput.type = 'search';
      commandInput.className = 'command-palette-search';
      commandInput.placeholder = 'Search projects, worlds and actions…';
      commandInput.autocomplete = 'off';
      commandInput.spellcheck = false;
      commandInput.setAttribute('aria-label', 'Search projects, worlds and actions');
      commandInput.setAttribute('aria-controls', 'commandPaletteResults');
      commandInput.setAttribute('aria-autocomplete', 'list');
      commandSearchWrap.appendChild(commandInput);
      const commandPrivateSearchLabel = document.createElement('label');
      commandPrivateSearchLabel.className = 'command-palette-private-toggle';
      const commandPrivateSearchToggle = document.createElement('input');
      commandPrivateSearchToggle.type = 'checkbox';
      commandPrivateSearchToggle.id = 'commandPaletteSharedRecords';
      commandPrivateSearchToggle.setAttribute('aria-describedby', 'commandPaletteSharedRecordsHelp');
      const commandPrivateSearchCopy = document.createElement('span');
      const commandPrivateSearchTitle = document.createElement('strong');
      commandPrivateSearchTitle.textContent = 'Also search owner-approved app records';
      const commandPrivateSearchHelp = document.createElement('small');
      commandPrivateSearchHelp.id = 'commandPaletteSharedRecordsHelp';
      commandPrivateSearchHelp.textContent = 'Off by default. Only app fields explicitly approved by their owner and granted to CURIOID Global Search are searched. Approvals are tied to this browser session and must be renewed after a reload.';
      commandPrivateSearchCopy.append(commandPrivateSearchTitle, commandPrivateSearchHelp);
      commandPrivateSearchLabel.append(commandPrivateSearchToggle, commandPrivateSearchCopy);
      const commandPrivateSearchStatus = document.createElement('small');
      commandPrivateSearchStatus.className = 'command-palette-private-status';
      commandPrivateSearchStatus.setAttribute('role', 'status');
      commandPrivateSearchStatus.setAttribute('aria-live', 'polite');
      commandSearchWrap.append(commandPrivateSearchLabel, commandPrivateSearchStatus);
      const commandResults = document.createElement('div');
      commandResults.className = 'command-palette-results';
      commandResults.id = 'commandPaletteResults';
      commandResults.setAttribute('role', 'listbox');
      commandResults.setAttribute('aria-label', 'Quick launch results');
      const commandFoot = document.createElement('footer');
      commandFoot.className = 'command-palette-foot';
      const commandHint = document.createElement('span');
      commandHint.textContent = '↑ ↓ Navigate · Enter Open';
      const commandEsc = document.createElement('span');
      commandEsc.append('Close ', Object.assign(document.createElement('kbd'), { textContent: 'Esc' }));
      commandFoot.append(commandHint, commandEsc);
      commandShell.append(commandHead, commandSearchWrap, commandResults, commandFoot);
      commandDialog.appendChild(commandShell);
      document.body.appendChild(commandDialog);

      const commandActions = [
        {id:'workflow',title:'Workflow Studio',description:'Build local workflows with explicit approvals.',icon:'⇄',keywords:'automation connections flow graph',target:'openWorkflowStudio'},
        {id:'creator',title:'Creator Workshop',description:'Open the AURA project planning and creation workspace.',icon:'＋',keywords:'create plan project workbench',target:'openCreatorWorkshop'},
        {id:'sandbox',title:'Sandbox Builder',description:'Design and manage your own browser desktop.',icon:'▣',keywords:'custom desktop personal workspace builder',target:'openUniverseWorkshop'},
        {id:'my-sandbox',title:'My Sandbox',description:'Open your saved custom worlds.',icon:'▦',keywords:'saved worlds custom desktop',target:'openMySandboxWorlds'},
        {id:'connect',title:'Connect Console',description:'Review local components, permissions and connections.',icon:'⌘',keywords:'kernel capabilities grants events components',target:'openConnectConsole'},
        {id:'app-library',title:'Universal App Library',description:'Find, install and manage safe local app packages.',icon:'▦',keywords:'installed custom apps packages templates data',run:()=>{window.CurioidConnectConsole?.open?.();document.querySelector('[data-ccc-tab="library"]')?.click();}},
        {id:'control',title:'Control Panel',description:'Website tools, saved items, settings and recovery.',icon:'⚙',keywords:'settings backup restore health diagnostics',target:'openControlCenter'},
        {id:'keyboard-help',title:'Keyboard shortcuts',description:'Show the quick keyboard guide for navigating CURIOID.',icon:'⌨',keywords:'help hotkeys keys slash question mark',run:openKeyboardShortcuts},
        {id:'vault',title:'Browser Vault',description:'Open locally saved outputs and recovery copies.',icon:'▤',keywords:'files exports backups packages local storage',target:'openBrowserVault'},
        {id:'shortcuts',title:'Favorites and recent projects',description:'Show your saved shortcuts and recently opened worlds.',icon:'★',keywords:'favorite recent history saved projects',run:()=>{const panel=$('#personalShortcuts');if(panel){panel.open=true;panel.scrollIntoView({behavior:scrollBehavior(),block:'nearest'});}}},
        {id:'restore-session',title:'Restore last session',description:'Reopen the experiences saved from your previous visit.',icon:'↶',keywords:'resume reopen restore experiences',run:()=> $('[data-restore-site-session]')?.click(),enabled:()=>!!$('[data-restore-site-session]')&&!$('[data-restore-site-session]').disabled},
        {id:'close-all',title:'Close all open experiences',description:'Close every currently open experience.',icon:'×',keywords:'close quit dismiss experiences',run:()=>$('#closeAllRooms')?.click(),enabled:()=>$$('.room-window.open').length>0},
        {id:'motion',title:'Toggle project motion',description:'Pause or resume animated project backgrounds.',icon:'◌',keywords:'animation movement reduce motion',run:()=>$('#motionToggle')?.click()},
        {id:'home',title:'Back to CURIOID home',description:'Return to the top of the project catalogue.',icon:'⌂',keywords:'home top start',run:()=>{showDiscoveryHome();closeMenu();}}
      ];
      let commandItems = [];
      let commandActiveIndex = -1;
      let commandRenderedItems = [];
      const commandNormalize = value => String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
      function buildCommandItems(){
        const items=[];
        for(const category of CATEGORIES){
          items.push({id:`category:${category.id}`,kind:'category',title:category.title,description:category.description||category.kicker||'Browse this project category',icon:'◈',keywords:`${category.kicker||''} ${category.id}`,categoryId:category.id,search:`${category.title} ${category.description||''} ${category.kicker||''} ${category.id}`,run:()=>{showCategory(category.id);if(window.matchMedia('(max-width: 900px)').matches)closeMenu();}});
          for(const id of category.rooms){
            const info=ROOM_INFO[id];if(!info)continue;
            const profile=CURIOID_PROJECT_PROFILES.get(id);
            items.push({id:`project:${id}`,kind:'project',projectId:id,title:projectDisplayTitle(id,info.title),description:info.description||category.title,icon:ROOM_ICON_BY_ID[id]||info.icon||'◈',categoryTitle:category.title,search:ROOM_SEARCH_TEXT_BY_ID.get(id)||`${info.title} ${info.description||''} ${category.title}`,role:profile?.role||'',run:()=>openUniverseProject(id)});
          }
        }
        for (const [modeId, alias] of Object.entries(WORKSPACE_APP_ALIASES)) {
          const info = ROOM_INFO[modeId], parent = ROOM_INFO[alias.parentId];
          if (!info || !parent) continue;
          items.push({
            id: `workspace-mode:${modeId}`, kind: 'workspace-mode', projectId: modeId,
            title: projectDisplayTitle(modeId, info.title), description: `Open in ${projectDisplayTitle(alias.parentId, parent.title)} · ${info.description || 'Specialist workspace mode'}`,
            icon: ROOM_ICON_BY_ID[modeId] || info.icon || '◈', categoryTitle: parent.title,
            search: `${info.title} ${info.description || ''} ${info.copy || ''} ${parent.title} ${modeId}`.toLocaleLowerCase(),
            run: () => openUniverseProject(modeId)
          });
        }
        for (const game of duoGameIndex) {
          items.push({
            id: `duo-game:${game.id}`, kind: 'duo-game', title: game.title,
            description: `${game.genre || 'DUO game'} · ${game.category || 'game'} · Open directly in DUO`,
            icon: game.icon || '◈', categoryTitle: 'Games & Arcades → Duo',
            search: `${game.title} ${game.genre || ''} ${game.category || ''} ${game.id} Games & Arcades Duo`,
            run: () => navigateToDuoGame(game.id)
          });
        }
        // Installed app packages are searchable by their public manifest metadata only.
        // Private package records are never read by the global launcher.
        try {
          const installedPackages=window.CurioidAppPackages?.list?.({includeCounts:false})||[];
          for(const app of installedPackages){
            const id=String(app?.id||'').trim();
            const manifest=app?.manifest||{};
            const title=String(manifest.name||'Installed local app').trim().slice(0,64);
            if(!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(id)||!title)continue;
            const category=String(manifest.category||'Installed app').trim().slice(0,48);
            const description=String(manifest.description||'Open an installed local app.').trim().slice(0,180);
            const tags=Array.isArray(manifest.tags)?manifest.tags.filter(tag=>typeof tag==='string').slice(0,24).join(' '):'';
            items.push({id:`package:${id}`,kind:'package',packageId:id,title,description,icon:String(manifest.icon||'▦').slice(0,8),categoryTitle:category,search:`${title} ${description} ${category} ${id} ${tags}`,run:()=>window.CurioidAppPackages?.launch?.(id)});
          }
        } catch(error) {
          console.warn('CURIOID could not add installed packages to quick launch:',error);
        }
        for(const action of commandActions){
          items.push({...action,kind:'action',search:`${action.title} ${action.description} ${action.keywords||''}`,run:action.run||(()=>document.getElementById(action.target)?.click())});
        }
        return items;
      }
      const COMMAND_SEARCH_EXPERIENCE_ID = 'curioid-global-search';
      let commandSharedRecordItems = [];
      let commandSharedSearchSequence = 0;
      let commandSharedSearchTimer = 0;
      function ensureCommandSearchExperience(){
        const kernel=window.CurioidKernel;
        if(!kernel?.getExperience||!kernel?.registerExperience)return false;
        if(!kernel.getExperience(COMMAND_SEARCH_EXPERIENCE_ID)){
          kernel.registerExperience({id:COMMAND_SEARCH_EXPERIENCE_ID,name:'CURIOID Global Search',version:'1.0.0',category:'Core service',description:'Permission-aware search over only the app record fields that their owners explicitly approved through Connect.',profile:{localOnly:true,readOnly:true,privateRecordSearch:true}});
        }
        return Boolean(kernel.getExperience(COMMAND_SEARCH_EXPERIENCE_ID));
      }
      async function searchApprovedAppRecords(rawQuery){
        const sequence=++commandSharedSearchSequence;
        commandSharedRecordItems=[];
        const query=String(rawQuery||'').trim().slice(0,160);
        if(!commandPrivateSearchToggle.checked||query.length<2){
          commandPrivateSearchStatus.textContent=commandPrivateSearchToggle.checked?'Type at least two characters to search approved records.':'';
          renderCommandResults();
          return;
        }
        const kernel=window.CurioidKernel,packages=window.CurioidAppPackages;
        if(!ensureCommandSearchExperience()||!kernel?.getCapabilitiesGrantedTo||!kernel?.requestCapability||!packages?.list){
          commandPrivateSearchStatus.textContent='The local permission-aware search service is not available in this session.';
          renderCommandResults();
          return;
        }
        commandPrivateSearchStatus.textContent='Checking Connect approvals…';
        try{
          const [granted,installed]=await Promise.all([
            kernel.getCapabilitiesGrantedTo(COMMAND_SEARCH_EXPERIENCE_ID),
            Promise.resolve(packages.list({includeCounts:false}))
          ]);
          if(sequence!==commandSharedSearchSequence||!commandPrivateSearchToggle.checked)return;
          const grants=new Map(granted.map(capability=>[capability.id,capability]));
          const eligibleAll=installed.filter(app=>{
            const id=String(app?.id||'');
            const capabilityId=`app-package.${id}.records.read`;
            return app?.connectEnabled===true&&Array.isArray(app.sharedFields)&&app.sharedFields.length>0&&grants.has(capabilityId);
          }).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
          const eligible=eligibleAll.slice(0,16);
          if(!eligibleAll.length){
            commandPrivateSearchStatus.textContent='No app has granted Global Search access. In Connect Console, open Permissions, choose an installed-app records capability and grant it to CURIOID Global Search.';
            renderCommandResults();
            return;
          }
          commandPrivateSearchStatus.textContent=eligibleAll.length>eligible.length?`Searching the ${eligible.length} most recently updated of ${eligibleAll.length} approved apps to keep local search bounded…`:`Searching ${eligible.length} app${eligible.length===1?'':'s'} with explicit grants…`;
          const batches=await Promise.allSettled(eligible.map(async app=>{
            const id=String(app.id),capabilityId=`app-package.${id}.records.read`,fields=app.sharedFields.slice(0,12);
            const capability=grants.get(capabilityId);
            if(!capability||capability.access!=='granted')return[];
            const output=await kernel.requestCapability(capabilityId,{fields,query,limit:6},{fromExperienceId:COMMAND_SEARCH_EXPERIENCE_ID});
            const definitions=new Map((output.fields||[]).map(field=>[field.id,field]));
            const manifest=app.manifest||{};
            return (output.records||[]).map(record=>{
              const selected=fields.filter(fieldId=>definitions.has(fieldId)&&Object.hasOwn(record.fields||{},fieldId));
              if(!selected.length)return null;
              const primary=selected.find(fieldId=>String(record.fields[fieldId]??'').trim())||selected[0];
              const titleValue=String(record.fields[primary]??'').trim().slice(0,110)||'Untitled record';
              const details=selected.filter(fieldId=>fieldId!==primary).slice(0,2).map(fieldId=>`${definitions.get(fieldId).label}: ${String(record.fields[fieldId]??'').slice(0,90)}`).join(' · ');
              return {id:`shared-record:${id}:${String(record.id).slice(0,96)}`,kind:'record',packageId:id,recordId:String(record.id).slice(0,96),title:`${String(manifest.name||'App').slice(0,48)}: ${titleValue}`,description:details||`Approved field: ${definitions.get(primary).label}`,icon:String(manifest.icon||'▦').slice(0,8),categoryTitle:'Shared app record',search:`${manifest.name||''} ${titleValue} ${details}`,run:()=>window.CurioidAppPackages?.launch?.(id,{focusRecordId:String(record.id).slice(0,96)})};
            }).filter(Boolean);
          }));
          if(sequence!==commandSharedSearchSequence||!commandPrivateSearchToggle.checked)return;
          commandSharedRecordItems=batches.flatMap(result=>result.status==='fulfilled'?result.value:[]).slice(0,36);
          const errors=batches.filter(result=>result.status==='rejected').length;
          commandPrivateSearchStatus.textContent=`${commandSharedRecordItems.length} matching record${commandSharedRecordItems.length===1?'':'s'} from approved fields across ${eligible.length} of ${eligibleAll.length} granted apps${errors?` · ${errors} app${errors===1?'':'s'} unavailable`:''}.`;
          renderCommandResults();
        }catch(error){
          if(sequence!==commandSharedSearchSequence)return;
          commandSharedRecordItems=[];
          commandPrivateSearchStatus.textContent=`Private record search stopped safely: ${String(error?.message||error).slice(0,180)}`;
          renderCommandResults();
        }
      }
      function scheduleApprovedAppRecordSearch(){
        commandSharedSearchSequence++;
        if(commandSharedSearchTimer)window.clearTimeout(commandSharedSearchTimer);
        commandSharedSearchTimer=0;
        commandSharedRecordItems=[];
        const query=String(commandInput.value||'').trim();
        if(!commandPrivateSearchToggle.checked){commandPrivateSearchStatus.textContent='';renderCommandResults();return;}
        if(query.length<2){commandPrivateSearchStatus.textContent='Type at least two characters to search approved records.';renderCommandResults();return;}
        commandPrivateSearchStatus.textContent='Waiting for typing to pause…';
        renderCommandResults();
        commandSharedSearchTimer=window.setTimeout(()=>{commandSharedSearchTimer=0;searchApprovedAppRecords(query);},240);
      }
      function scoreCommandItem(item,tokens){
        if(!tokens.length){
          if(item.kind==='project'&&siteRecents.includes(item.projectId))return 1300-siteRecents.indexOf(item.projectId)*8;
          if(item.kind==='project'&&siteFavorites.includes(item.projectId))return 1200-siteFavorites.indexOf(item.projectId)*3;
          if(item.kind==='action')return 500;
          if(item.kind==='package')return 460;
          if(item.kind==='record')return 440;
          if(item.kind==='category')return 300;
          return 0;
        }
        const title=commandNormalize(item.title),search=commandNormalize(`${item.search||''} ${item.description||''} ${item.keywords||''}`);
        let score=0;
        for(const token of tokens){
          if(!search.includes(token))return 0;
          if(title===token)score+=140;
          else if(title.startsWith(token))score+=90;
          else if(title.split(/\s+/).some(word=>word.startsWith(token)))score+=60;
          else if(title.includes(token))score+=35;
          else score+=10;
        }
        if(item.kind==='project'&&siteRecents.includes(item.projectId))score+=20-siteRecents.indexOf(item.projectId);
        if(item.kind==='project'&&siteFavorites.includes(item.projectId))score+=12;
        if(item.kind==='action')score+=3;
        if(item.kind==='record')score+=8;
        return score;
      }
      function setCommandActive(index){
        const buttons=[...commandResults.querySelectorAll('[role="option"]')];
        if(!buttons.length){commandActiveIndex=-1;commandInput.removeAttribute('aria-activedescendant');return;}
        commandActiveIndex=Math.max(0,Math.min(index,buttons.length-1));
        buttons.forEach((button,i)=>button.setAttribute('aria-selected',String(i===commandActiveIndex)));
        const active=buttons[commandActiveIndex];
        commandInput.setAttribute('aria-activedescendant',active.id);
        active.scrollIntoView({block:'nearest'});
      }
      function renderCommandResults(){
        const tokens=commandNormalize(commandInput.value.trim()).split(/\s+/).filter(Boolean);
        const ranked=[...commandItems,...commandSharedRecordItems].map(item=>({item,score:scoreCommandItem(item,tokens)})).filter(entry=>entry.score>0&&(!entry.item.enabled||entry.item.enabled())).sort((a,b)=>b.score-a.score||a.item.title.localeCompare(b.item.title)).slice(0,tokens.length?22:14);
        commandResults.replaceChildren();commandRenderedItems=ranked.map(entry=>entry.item);
        if(!ranked.length){const empty=document.createElement('p');empty.className='command-palette-empty';empty.textContent='No matching projects, actions or installed apps. Try a shorter search.';commandResults.appendChild(empty);commandInput.removeAttribute('aria-activedescendant');commandActiveIndex=-1;return;}
        ranked.forEach(({item},index)=>{
          const button=document.createElement('button');button.type='button';button.className='command-palette-result';button.id=`commandPaletteOption${index}`;button.setAttribute('role','option');button.setAttribute('aria-selected','false');
          const icon=document.createElement('span');icon.className='command-palette-result-icon';icon.textContent=item.icon||'◈';
          const copy=document.createElement('span');copy.className='command-palette-result-copy';const title=document.createElement('strong');title.textContent=item.title;const description=document.createElement('small');description.textContent=item.description||item.categoryTitle||'';copy.append(title,description);
          const type=document.createElement('span');type.className='command-palette-result-type';type.textContent=item.kind==='project'?item.categoryTitle:item.kind==='duo-game'?'DUO game':item.kind==='category'?'Category':item.kind==='package'?'Installed app':item.kind==='record'?'Shared record':'Action';
          button.append(icon,copy,type);button.addEventListener('mouseenter',()=>setCommandActive(index));button.addEventListener('click',()=>runCommandItem(index));commandResults.appendChild(button);
        });
        setCommandActive(0);
      }
      function runCommandItem(index){
        const item=commandRenderedItems[index];if(!item)return;
        commandDialog.close();
        try{item.run?.();}catch(error){showToast(`Could not open ${item.title}: ${String(error?.message||error).slice(0,160)}`);}
      }
      function openCommandPalette(){
        if(!commandDialog.isConnected)return;
        ensureCommandSearchExperience();
        commandPrivateSearchToggle.checked=false;commandPrivateSearchStatus.textContent='';commandSharedSearchSequence++;commandSharedRecordItems=[];if(commandSharedSearchTimer)window.clearTimeout(commandSharedSearchTimer);commandSharedSearchTimer=0;
        commandItems=buildCommandItems();
        if(!commandDialog.open){
          if(typeof commandDialog.showModal==='function')commandDialog.showModal();
          else commandDialog.setAttribute('open','');
        }
        commandInput.value='';renderCommandResults();requestAnimationFrame(()=>{commandInput.focus({preventScroll:true});});
      }
      $('#commandPaletteOpen')?.addEventListener('click',openCommandPalette);
      window.addEventListener('curioid:open-search', openCommandPalette);
      commandClose.addEventListener('click',()=>commandDialog.close());
      commandDialog.addEventListener('click',event=>{if(event.target===commandDialog)commandDialog.close();});
      commandDialog.addEventListener('close',()=>{commandSharedSearchSequence++;commandSharedRecordItems=[];commandPrivateSearchToggle.checked=false;commandPrivateSearchStatus.textContent='';if(commandSharedSearchTimer)window.clearTimeout(commandSharedSearchTimer);commandSharedSearchTimer=0;commandInput.value='';commandInput.removeAttribute('aria-activedescendant');commandActiveIndex=-1;});
      commandInput.addEventListener('input',()=>{renderCommandResults();scheduleApprovedAppRecordSearch();});
      commandPrivateSearchToggle.addEventListener('change',scheduleApprovedAppRecordSearch);
      commandInput.addEventListener('keydown',event=>{
        if(event.key==='ArrowDown'){event.preventDefault();setCommandActive(commandActiveIndex+1);}
        else if(event.key==='ArrowUp'){event.preventDefault();setCommandActive(commandActiveIndex-1);}
        else if(event.key==='Home'&&commandRenderedItems.length){event.preventDefault();setCommandActive(0);}
        else if(event.key==='End'&&commandRenderedItems.length){event.preventDefault();setCommandActive(commandRenderedItems.length-1);}
        else if(event.key==='Escape'){event.preventDefault();commandDialog.close();}
        else if(event.key==='Enter'&&commandActiveIndex>=0){event.preventDefault();runCommandItem(commandActiveIndex);}
      });

      // Build the index only after renderCategories() has populated the richer search text.

      // Give the word a small, per-visit print-registration variation without reducing legibility.
      const strange = document.querySelector('.strange-word');
      if (strange) {
        const letters = [...strange.querySelectorAll('span')];
        letters.forEach((letter, index) => {
          const seed = Math.random();
          const cut = seed > .72;
          letter.style.setProperty('--letter-tilt', `${(Math.random() - .5) * 9}deg`);
          letter.style.setProperty('--letter-shift', `${(Math.random() - .5) * 3}px`);
          letter.style.setProperty('--letter-cut', cut ? `${Math.round(18 + Math.random() * 28)}%` : '0%');
          letter.style.setProperty('--letter-index', String(index));
          letter.dataset.letter = letter.textContent || '';
          letter.style.transform = `translateY(${(Math.random() - .5) * 4}px) rotate(${(Math.random() - .5) * 12}deg) scaleX(${.88 + Math.random() * .24})`;
          letter.classList.toggle('print-worn', cut);
          letter.classList.toggle('letter-split', Math.random() > .58);
        });
      }

      // One frame-coalesced scroll pass updates both the active category and
      // back-to-top control. This avoids two independent RAF callbacks per scroll.
      const backToTop = $("#backToTop");
      let scrollUiFrame = 0;
      function updateScrollUI() {
        scrollUiFrame = 0;
        const readingLine = Math.max(105, Math.min(250, window.innerHeight * .34));
        let firstVisible = null;
        let active = null;
        for (const section of CATEGORY_SCROLL_SECTIONS) {
          if (section.hidden) continue;
          if (!firstVisible) firstVisible = section;
          if (section.getBoundingClientRect().top <= readingLine) active = section;
          else break;
        }
        if (firstVisible && browseMode === "all") {
          active ||= firstVisible;
          const atPageBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;
          if (atPageBottom) {
            for (let index = CATEGORY_SCROLL_SECTIONS.length - 1; index >= 0; index--) {
              if (!CATEGORY_SCROLL_SECTIONS[index].hidden) { active = CATEGORY_SCROLL_SECTIONS[index]; break; }
            }
          }
          setActiveCategory(active.dataset.categorySection);
        }
        const visible = window.scrollY > 560;
        backToTop.hidden = false;
        backToTop.classList.toggle("is-visible", visible);
        backToTop.setAttribute("aria-hidden", String(!visible));
        backToTop.tabIndex = visible ? 0 : -1;
      }
      function scheduleScrollUIUpdate() {
        if (!scrollUiFrame) scrollUiFrame = requestAnimationFrame(updateScrollUI);
      }
      window.addEventListener("scroll", scheduleScrollUIUpdate, { passive: true });
      window.addEventListener("resize", scheduleScrollUIUpdate, { passive: true });
      backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: scrollBehavior() }));
      scheduleScrollUIUpdate();

      // Project content is mounted only when its own window is opened.

      // One site-wide master volume, shared by every sound project. Slider movement
      // updates audio immediately; storage is committed once on change, under one
      // same-origin lock so an old tab cannot silently replace a newer preference.
      const MASTER_VOLUME_KEY = "curioid-master-volume";
      function curioidParseMasterVolume(raw) {
        if (raw === null) return 70;
        if (typeof raw !== "string" || !/^(?:0|[1-9]\d?|100)$/.test(raw)) throw new Error("The saved master-volume setting is malformed. Its original value was left unchanged.");
        return Number(raw);
      }
      async function curioidCommitMasterVolume(storage, locks, value) {
        if (!Number.isInteger(value) || value < 0 || value > 100) throw new TypeError("Master volume must be an integer from 0 to 100.");
        if (!locks || typeof locks.request !== "function") throw new Error("This browser cannot safely coordinate master-volume changes across tabs.");
        return locks.request("curioid:master-volume:v1", { mode: "exclusive" }, () => {
          const previous = storage.getItem(MASTER_VOLUME_KEY);
          curioidParseMasterVolume(previous);
          const serialized = String(value);
          if (previous === serialized) return value;
          try { storage.setItem(MASTER_VOLUME_KEY, serialized); }
          catch (error) {
            const after = storage.getItem(MASTER_VOLUME_KEY);
            if (after === serialized) return value;
            if (after !== previous) throw new Error("Master-volume storage changed during a failed save; the newer value was preserved.");
            throw error;
          }
          if (storage.getItem(MASTER_VOLUME_KEY) !== serialized) throw new Error("Master-volume read-back verification failed.");
          return value;
        });
      }
      const globalVolumes = [$("#globalMasterVolume"), ...$$('[data-global-volume-mirror]')].filter(Boolean);
      const globalVolumeOutputs = [$("#globalMasterVolumeValue"), ...$$('[data-global-volume-mirror-value]')].filter(Boolean);
      if (globalVolumes.length) {
        let initialVolume = 70, masterVolumeWritable = true, masterVolumeWriteQueue = Promise.resolve(), masterVolumeGeneration = 0;
        try { initialVolume = curioidParseMasterVolume(localStorage.getItem(MASTER_VOLUME_KEY)); }
        catch (error) { masterVolumeWritable = false; console.warn("CURIOID master-volume preference is read-only:", error); }
        const paintVolume = source => {
          const numeric = Number(source?.value ?? initialVolume);
          const value = Number.isFinite(numeric) ? Math.max(0, Math.min(100, Math.round(numeric))) : initialVolume;
          for (const control of globalVolumes) control.value = String(value);
          for (const output of globalVolumeOutputs) output.textContent = `${value}%`;
          if (window.CurioidSetMasterVolume) window.CurioidSetMasterVolume(value / 100);
          window.CurioidUISound?.setVolume?.(value / 100);
          return value;
        };
        const persistVolume = value => {
          if (!masterVolumeWritable) return;
          const generation = ++masterVolumeGeneration;
          masterVolumeWriteQueue = masterVolumeWriteQueue.then(async () => {
            if (generation !== masterVolumeGeneration) return;
            await curioidCommitMasterVolume(localStorage, navigator?.locks, value);
          }).catch(error => {
            masterVolumeWritable = false;
            console.warn("CURIOID master-volume preference could not be saved; existing data was preserved:", error);
          });
        };
        globalVolumes.forEach(control => {
          control.addEventListener("input", () => paintVolume(control));
          control.addEventListener("change", () => persistVolume(paintVolume(control)));
        });
        window.addEventListener("storage", event => {
          if (event.key !== MASTER_VOLUME_KEY && event.key !== null) return;
          try {
            const value = curioidParseMasterVolume(event.key === null ? null : event.newValue);
            masterVolumeWritable = true;
            initialVolume = value;
            if (!globalVolumes.includes(document.activeElement)) paintVolume({value});
          } catch (error) {
            masterVolumeWritable = false;
            console.warn("CURIOID master-volume preference became read-only:", error);
          }
        });
        paintVolume({value:initialVolume});
      }

      // Optional, quiet sounds belong to CURIOID's website chrome only. Embedded
      // projects keep their own audio engines, mixes and sound preferences.
      // AudioContext is created and resumed only inside a trusted user gesture.
      const UI_SOUND_STORAGE_KEY = "curioid-ui-sounds:v1";
      const soundToggles = [$("#curioidSoundToggle"), ...$$('[data-sfx-toggle-mirror]')].filter(Boolean);
      let uiSoundEnabled = false;
      let uiSoundVolume = Math.max(0, Math.min(1, Number($("#globalMasterVolume")?.value ?? 70) / 100));
      let uiAudioContext = null;
      try {
        const savedSound = localStorage.getItem(UI_SOUND_STORAGE_KEY);
        // Sound is opt-in. A missing key was the old default-on behavior, not consent.
        // Preserve ON only when the visitor previously made an explicit choice.
        uiSoundEnabled = savedSound === "1";
      } catch (_) { uiSoundEnabled = false; }
      function paintUISoundToggle() {
        for (const toggle of soundToggles) {
          toggle.setAttribute("aria-pressed", String(uiSoundEnabled));
          toggle.textContent = toggle.classList.contains("sound-toggle")
            ? (uiSoundEnabled ? "SOUND ON" : "SOUND OFF")
            : (uiSoundEnabled ? "Sound ON" : "Sound OFF");
          toggle.title = "Subtle site and creative-tool interface sounds. Native audio projects remain independently controlled.";
        }
      }
      function setUISoundEnabled(next, persist = true) {
        uiSoundEnabled = Boolean(next);
        paintUISoundToggle();
        if (persist) {
          try { localStorage.setItem(UI_SOUND_STORAGE_KEY, uiSoundEnabled ? "1" : "0"); }
          catch (_) { /* Sound remains a usable session preference if storage is blocked. */ }
        }
      }
      function playCURIOIDUISound(kind = "click") {
        if (!uiSoundEnabled || uiSoundVolume <= 0 || document.hidden) return;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (typeof AudioCtor !== "function") return;
        try {
          if (!uiAudioContext || uiAudioContext.state === "closed") uiAudioContext = new AudioCtor({ latencyHint: "interactive" });
          if (uiAudioContext.state === "suspended") uiAudioContext.resume().catch(() => {});
          const context = uiAudioContext;
          const presets = {
            launch: [523.25, 659.25, 783.99],
            confirm: [587.33, 783.99],
            toggle: [493.88, 659.25],
            back: [440, 349.23],
            click: [587.33]
          };
          const tones = presets[kind] || presets.click;
          const base = context.currentTime + 0.006;
          const peak = Math.min(0.105, 0.105 * uiSoundVolume);
          tones.forEach((frequency, index) => {
            const start = base + index * 0.047;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.type = kind === "launch" ? "sine" : "triangle";
            oscillator.frequency.setValueAtTime(frequency, start);
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak / (tones.length > 1 ? 1.65 : 1.2)), start + 0.009);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + (kind === "launch" ? 0.095 : 0.064));
            oscillator.connect(gain); gain.connect(context.destination);
            oscillator.start(start); oscillator.stop(start + 0.105);
            oscillator.addEventListener("ended", () => { try { oscillator.disconnect(); gain.disconnect(); } catch (_) {} }, { once: true });
          });
        } catch (_) { /* Audio is an enhancement, never a blocker for navigation. */ }
      }
      window.CurioidUISound = Object.freeze({
        play: playCURIOIDUISound,
        setVolume(value) { const n = Number(value); if (Number.isFinite(n)) uiSoundVolume = Math.max(0, Math.min(1, n)); },
        setEnabled: setUISoundEnabled,
        isEnabled() { return uiSoundEnabled; }
      });
      soundToggles.forEach(toggle => toggle.addEventListener("click", () => setUISoundEnabled(!uiSoundEnabled)));
      paintUISoundToggle();
      const nativeAudioProjectIds = new Set([
        "frequency-garden", "listening-room", "orbit-choir", "tide-signal", "dream-index",
        "echonoise-os", "aether-os", "aura-synthesis", "dead-interface"
      ]);
      document.addEventListener("click", event => {
        if (!event.isTrusted || !(event.target instanceof Element)) return;
        const control = event.target.closest(
          "#menuToggle,#openControlCenter,#commandPaletteOpen,#openShortcutsHelp,#curioidSoundToggle,.sidebar-tool,.nav-item,.discovery-card,.featured-project-card,.playground-trail-start,.topbar-action,.topbar-notification-button,.room-heading,.room-favorite,.room-fullscreen-close,.room-related-link,[data-sfx-toggle-mirror],[data-motion-toggle-mirror],[data-sfx],.room-mount .project-tool .tool-button,.room-mount .project-tool .project-utility-button"
        );
        if (!control || control.disabled || control.getAttribute("aria-disabled") === "true") return;
        const projectUiControl = control.matches(".room-mount .project-tool .tool-button,.room-mount .project-tool .project-utility-button");
        const roomMount = control.closest(".room-mount");
        // Embedded apps retain their own sound engines. Visual tools get a quiet
        // interface tick; audio workstations and projects with native ambience do not.
        if (roomMount && (!projectUiControl || nativeAudioProjectIds.has(roomMount.dataset.curioidExperience || ""))) return;
        if (control.closest("[data-sfx-native],iframe")) return;
        const explicit = control.getAttribute("data-sfx");
        const kind = explicit || (control.matches(".discovery-card,.featured-project-card,.playground-trail-start,.room-heading") ? "launch"
          : control.matches(".room-favorite,.motion-toggle,[data-sfx-toggle-mirror],[data-motion-toggle-mirror],#curioidSoundToggle") ? "toggle"
          : control.matches("#menuToggle,.topbar-notification-button,.room-fullscreen-close") ? "back"
          : control.matches(".room-mount .project-tool .tool-button.primary") ? "confirm"
          : "click");
        playCURIOIDUISound(kind);
      }, true);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && uiAudioContext?.state === "running") uiAudioContext.suspend().catch(() => {});
      });
      window.addEventListener("storage", event => {
        if (event.key !== UI_SOUND_STORAGE_KEY && event.key !== null) return;
        if (event.key === null || event.newValue === "1") setUISoundEnabled(true, false);
        else if (event.newValue === "0") setUISoundEnabled(false, false);
      });

      // No OS or app auto-launches on first visit. Visitors choose what to open;
      // this keeps the catalogue calm, fast and predictable on desktop and mobile.
      // Offline-first app shell. Service workers require HTTPS or a secure localhost origin.
      if ("serviceWorker" in navigator) {
        const isSecureSite = location.protocol === "https:" ||
          (location.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname));
        if (isSecureSite) {
          const registerCurioidOfflineShell = () => {
            const siteRoot = new URL("./", document.baseURI);
            let lastUpdateActivityAt = Date.now();
            const noteUpdateActivity = () => { lastUpdateActivityAt = Date.now(); };
            for (const eventName of ['pointerdown','keydown','input','touchstart','scroll']) {
              document.addEventListener(eventName,noteUpdateActivity,{capture:true,passive:true});
            }
            const obsoletePath=new URL('dream'+'forger/',siteRoot).pathname;
            navigator.serviceWorker.getRegistrations().then(registrations=>Promise.all(registrations.filter(item=>{try{return new URL(item.scope).origin===siteRoot.origin&&new URL(item.scope).pathname===obsoletePath;}catch(_){return false;}}).map(item=>item.unregister()))).catch(()=>{});
            navigator.serviceWorker.register(new URL('service-worker-current.js?release=' + readCurioidFooterRelease(), siteRoot).href, {
              scope: siteRoot.pathname,
              updateViaCache: "none"
            }).then(registration => {
              let updateAccepted = false;
              let updateReloadScheduled = false;
              let updateBanner = null;
              let updateBannerStyle = null;
              let updateBannerRelease = '';
              let updateTargetRelease = '';
              let updateDismissedRelease = '';
              let updatePromptPending = false;
              let updateAttemptRunning = false;
              let updateProbeRunning = false;
              let updateRetryTimer = 0;
              const updateIdleDelayMs = 12000;
              const updateRetryDelayMs = 5000;
              const messageHandler = event => {
                if (event.data?.type !== "CURIOID_UPDATE_BLOCKED") return;
                const detail = updateBanner?.querySelector("small");
                const button = updateBanner?.querySelector("[data-curioid-update-apply]");
                if (button) { button.disabled = false; button.textContent = "Check now"; }
                let scopeLabel = "The CURIOID update";
                try { if (event.data.scope && new URL(event.data.scope).pathname !== siteRoot.pathname) scopeLabel = "The embedded HYPNOGRAFT update"; } catch (_) {}
                if (detail) detail.textContent = event.data.openTabs === null
                  ? scopeLabel + " could not activate safely. It will retry automatically when the browser is ready."
                  : "Close your other " + Math.max(1,event.data.openTabs-1) + " CURIOID tab(s). The newest release will activate automatically afterward.";
              };
              window.addEventListener('curioid:update-prompt-claim-lost', () => {
                if (updateBanner) {
                  navigator.serviceWorker.removeEventListener('message',messageHandler);
                  updateBanner.remove();
                  updateBannerStyle?.remove();
                  updateBanner = null;
                  updateBannerStyle = null;
                  updateBannerRelease = '';
                }
                const note = staleOverlay?.querySelector('[data-curioid-stale-release-note]');
                if (note) note.textContent = 'Another CURIOID tab is handling the update notice. This tab remains paused and will keep retrying the safe update process. Saved browser data is preserved.';
              });
              const requestWorkerRelease = worker => new Promise(resolve => {
                if (!worker || typeof MessageChannel !== 'function') { resolve(''); return; }
                let settled = false;
                const channel = new MessageChannel();
                let timer = 0;
                const finish = release => {
                  if (settled) return;
                  settled = true;
                  if (timer) window.clearTimeout(timer);
                  try { channel.port1.close(); } catch (_) {}
                  try { channel.port2.close(); } catch (_) {}
                  resolve(isValidCurioidRelease(release) ? release : '');
                };
                channel.port1.onmessage = event => {
                  const data = event.data || {};
                  finish(data.type === 'CURIOID_RELEASE_INFO' ? data.release : '');
                };
                timer = window.setTimeout(() => finish(''), 1400);
                try { worker.postMessage({type:'CURIOID_GET_RELEASE'}, [channel.port2]); }
                catch (_) { finish(''); }
              });
              const readPublishedRelease = async () => {
                try {
                  const probe = new URL('index.html', siteRoot);
                  probe.searchParams.set('__curioid_update_release', String(Date.now()));
                  const response = await fetch(probe.href, {cache:'no-store',credentials:'same-origin'});
                  if (!response.ok) return '';
                  const markup = await response.text();
                  const meta = markup.match(/<meta\b(?=[^>]*\bname\s*=\s*["']curioid-release["'])[^>]*>/i);
                  const release = meta?.[0]?.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1] || '';
                  return isValidCurioidRelease(release) ? release : '';
                } catch (_) { return ''; }
              };
              const readLatestWaitingRelease = async () => {
                const waiting = registration.waiting;
                if (!waiting) return '';
                const reported = await requestWorkerRelease(waiting);
                if (isValidCurioidRelease(reported) && compareReleaseTags(reported,currentRelease) > 0) return reported;
                const published = await readPublishedRelease();
                if (isValidCurioidRelease(published) && compareReleaseTags(published,currentRelease) > 0) return published;
                return '';
              };
              const canAutomaticallyApplyCurioidUpdate = () => {
                if (document.visibilityState !== 'visible' || navigator.onLine === false) return false;
                if (Date.now() - lastUpdateActivityAt < updateIdleDelayMs) return false;
                if (!staleRelease && document.querySelector('.room-window.open[data-room], #curioid-app-layer:not([hidden]), dialog[open]')) return false;
                const active = document.activeElement;
                if (!staleRelease && (active?.matches?.('input,textarea,select,[contenteditable="true"],[role="textbox"]') || active?.isContentEditable)) return false;
                return true;
              };
              const setUpdateBannerDetail = message => {
                const detail = updateBanner?.querySelector('small');
                if (detail) detail.textContent = message;
              };
              const updateBannerCopy = () => {
                if (!updateBanner) return;
                const heading = updateBanner.querySelector('b');
                if (heading) heading.textContent = 'CURIOID update ' + updateBannerRelease + ' ready';
                setUpdateBannerDetail('This tab will update automatically after open projects are closed and the page has been idle for a few seconds. Saved browser data is preserved; save any unsaved in-memory work.');
              };
              const showUpdateBanner = async targetRelease => {
                if (!isValidCurioidRelease(targetRelease) || compareReleaseTags(targetRelease,currentRelease) <= 0) return false;
                if (staleOverlay || document.querySelector('.curioid-stale-release-overlay')) return false;
                if (updateBanner) {
                  if (compareReleaseTags(targetRelease,updateBannerRelease) > 0) {
                    const claimedLatest = await claimUpdatePrompt(targetRelease);
                    if (!claimedLatest) {
                      updateBanner.remove();
                      updateBannerStyle?.remove();
                      updateBanner = null;
                      updateBannerStyle = null;
                      updateBannerRelease = '';
                      return false;
                    }
                    updateBannerRelease = targetRelease;
                  }
                  updateTargetRelease = targetRelease;
                  updateBannerCopy();
                  return true;
                }
                if (updateDismissedRelease && compareReleaseTags(targetRelease,updateDismissedRelease) <= 0) return false;
                if (document.querySelector('[data-curioid-update-prompt]')) return false;
                if (updatePromptPending) return false;
                updatePromptPending = true;
                let claimed = false;
                try { claimed = await claimUpdatePrompt(targetRelease); }
                finally { updatePromptPending = false; }
                if (!claimed) return false;
                if (updateBanner || staleOverlay || document.querySelector('[data-curioid-update-prompt], .curioid-stale-release-overlay')) {
                  releaseUpdatePromptClaim(targetRelease);
                  return false;
                }
                updateTargetRelease = targetRelease;
                updateBannerRelease = targetRelease;
                const banner = document.createElement('aside');
                banner.dataset.curioidUpdatePrompt = 'true';
                banner.setAttribute('role','status');
                const copy = document.createElement('span');
                const heading = document.createElement('b');
                heading.textContent = 'CURIOID update ' + targetRelease + ' ready';
                const detail = document.createElement('small');
                detail.textContent = 'This tab will update automatically after open projects are closed and the page has been idle for a few seconds. Saved browser data is preserved; save any unsaved in-memory work.';
                copy.append(heading,detail);
                const applyButton = document.createElement('button');
                applyButton.type = 'button';
                applyButton.dataset.curioidUpdateApply = 'true';
                applyButton.textContent = 'Check now';
                const dismissButton = document.createElement('button');
                dismissButton.type = 'button';
                dismissButton.dataset.curioidUpdateDismiss = 'true';
                dismissButton.setAttribute('aria-label','Dismiss update notice');
                dismissButton.textContent = '×';
                banner.append(copy,applyButton,dismissButton);
                const style = document.createElement('style');
                style.textContent = '[data-curioid-update-prompt]{position:fixed;z-index:2147483000;right:16px;bottom:16px;display:grid;grid-template-columns:minmax(0,1fr) max-content max-content;align-items:center;gap:10px;width:min(470px,calc(100vw - 32px));max-width:calc(100vw - 32px);padding:12px 14px;border:1px solid #596b6d;border-radius:12px;background:#121a20;color:#eef4f4;box-shadow:0 12px 40px #0008;font:13px/1.4 system-ui,sans-serif}[data-curioid-update-prompt]>span{display:grid;gap:3px;min-width:0;overflow-wrap:break-word}[data-curioid-update-prompt] small{color:#aebcbd;overflow-wrap:break-word}[data-curioid-update-prompt] button{box-sizing:border-box;justify-self:end;width:max-content;min-width:max-content;max-width:none;white-space:nowrap;overflow-wrap:normal;word-break:normal;border:1px solid #78918d;border-radius:7px;background:#243a37;color:#fff;padding:7px 10px;cursor:pointer}[data-curioid-update-prompt] [data-curioid-update-dismiss]{min-width:28px;width:28px;padding:4px 8px;background:transparent}';
                document.head.append(style);
                document.body.append(banner);
                updateBanner = banner;
                updateBannerStyle = style;
                navigator.serviceWorker.addEventListener('message',messageHandler);
                dismissButton.addEventListener('click',() => {
                  updateDismissedRelease = updateBannerRelease;
                  releaseUpdatePromptClaim(updateBannerRelease);
                  navigator.serviceWorker.removeEventListener('message',messageHandler);
                  banner.remove();
                  style.remove();
                  updateBanner = null;
                  updateBannerStyle = null;
                  updateBannerRelease = '';
                });
                applyButton.addEventListener('click',() => { void attemptCurioidAutomaticUpdate(true); });
                updateBannerCopy();
                return true;
              };
              const scheduleUpdateRetry = (delay = updateRetryDelayMs) => {
                if (updateRetryTimer || updateAccepted || updateReloadScheduled) return;
                updateRetryTimer = window.setTimeout(() => {
                  updateRetryTimer = 0;
                  void attemptCurioidAutomaticUpdate(false);
                },delay);
              };
              const reloadAfterUpdate = () => {
                if (updateReloadScheduled) return;
                updateReloadScheduled = true;
                if (updateRetryTimer) { window.clearTimeout(updateRetryTimer); updateRetryTimer = 0; }
                window.setTimeout(() => window.location.reload(),180);
              };
              const attemptCurioidAutomaticUpdate = async manual => {
                if (updateProbeRunning || updateAttemptRunning || updateAccepted || updateReloadScheduled) return;
                updateProbeRunning = true;
                try {
                  let latestRelease = '';
                  try { latestRelease = await readLatestWaitingRelease(); }
                  catch (_) { scheduleUpdateRetry(); return; }
                  if (!latestRelease) return;
                  if (!updateTargetRelease || compareReleaseTags(latestRelease,updateTargetRelease) > 0) updateTargetRelease = latestRelease;
                  await showUpdateBanner(updateTargetRelease);
                  if (!canAutomaticallyApplyCurioidUpdate()) {
                    setUpdateBannerDetail('CURIOID ' + updateTargetRelease + ' is ready. It will install automatically when no projects or dialogs are open and this page has been idle. You can leave this tab open.');
                    scheduleUpdateRetry();
                    return;
                  }
                } finally {
                  updateProbeRunning = false;
                }
                updateAttemptRunning = true;
                const applyButton = updateBanner?.querySelector('[data-curioid-update-apply]');
                if (applyButton) { applyButton.disabled = true; applyButton.textContent = 'Updating automatically…'; }
                setUpdateBannerDetail('Applying the newest release across the CURIOID and HYPNOGRAFT offline shells…');
                try {
                  const updater = window.CurioidServiceWorkerUpdater;
                  if (!updater || typeof updater.refreshAll !== 'function') throw new Error('The update coordinator is not ready yet.');
                  const requestId = 'curioid-auto-update-' + updateTargetRelease + '-' + Date.now();
                  const result = await updater.refreshAll({
                    rootRegistration: registration,
                    targetRelease: updateTargetRelease,
                    timeoutMs: 18000,
                    requireWaiting: false,
                    activateWaiting: true,
                    requestId
                  });
                  if (result?.activated || result?.waiting === false) {
                    updateAccepted = true;
                    setUpdateBannerDetail('The newest release is active. Reloading CURIOID now…');
                    reloadAfterUpdate();
                  } else {
                    throw new Error('The newest offline shell is not ready to activate yet.');
                  }
                } catch (error) {
                  updateAccepted = false;
                  const message = String(error?.message || error).slice(0,240);
                  setUpdateBannerDetail(message + ' CURIOID will retry automatically.');
                  if (applyButton) { applyButton.disabled = false; applyButton.textContent = 'Check now'; }
                  scheduleUpdateRetry();
                } finally {
                  updateAttemptRunning = false;
                }
              };
              const retryUpdateWhenReady = () => {
                if (updateRetryTimer) { window.clearTimeout(updateRetryTimer); updateRetryTimer = 0; }
                scheduleUpdateRetry(900);
              };
              window.addEventListener('focus',retryUpdateWhenReady);
              window.addEventListener('online',retryUpdateWhenReady);
              window.addEventListener('pageshow',retryUpdateWhenReady);
              document.addEventListener('visibilitychange',retryUpdateWhenReady);
              window.addEventListener('pagehide',() => {
                if (updateRetryTimer) window.clearTimeout(updateRetryTimer);
                navigator.serviceWorker.removeEventListener('message',messageHandler);
              },{once:true});
              navigator.serviceWorker.addEventListener('message',messageHandler);
              navigator.serviceWorker.addEventListener('controllerchange',() => {
                if (updateAccepted) reloadAfterUpdate();
              });
              const monitorWaitingWorker = () => {
                void attemptCurioidAutomaticUpdate(false);
              };
              void monitorWaitingWorker();
              registration.addEventListener('updatefound',() => {
                const installing = registration.installing;
                installing?.addEventListener('statechange',() => {
                  if (installing.state === 'installed') void monitorWaitingWorker();
                });
              });
            }).catch(error => console.info("CURIOID offline shell is unavailable in this browser context.", error));
          };
          if (document.readyState === "complete") registerCurioidOfflineShell();
          else window.addEventListener("load", registerCurioidOfflineShell, { once: true });
        }
      }
      updateOpenStatus();
    })();
    }, { once: true });
    }
  