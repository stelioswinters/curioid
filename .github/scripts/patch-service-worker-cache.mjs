#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const packagePath = path.resolve(dist, '..', 'package.json');
const workerPath = path.join(dist, 'service-worker-current.js');
if (!fs.existsSync(packagePath) || !fs.existsSync(workerPath)) throw new Error('Release package or generated service worker is missing.');
const version = String(JSON.parse(fs.readFileSync(packagePath, 'utf8')).version || '');
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Production package version is not semantic: ' + version);
const cacheName = 'curioid-v2-runtime-shell-release-' + version.replace(/\./g, '-');
let source = fs.readFileSync(workerPath, 'utf8');
const marker = 'CURIOID_NETWORK_FIRST_UNVERSIONED_SCRIPTS_V1';
const cacheNamePattern = /^const CACHE_NAME = ['"]curioid-v2-runtime-shell-[^'"]+['"];$/m;
const oldBranch = 'if (CACHE_FIRST_DESTINATIONS.has(request.destination)) {';
const newBranch = 'if (isCacheFirstRequest(request, url)) {';
if (source.split(marker).length - 1 > 1) throw new Error('Network-first service-worker marker is duplicated.');
if (!source.includes(marker)) {
  if (source.split(oldBranch).length - 1 !== 1) throw new Error('Expected exactly one cache-first fetch branch; refusing an ambiguous patch.');
  const helper = [
    '// ' + marker + ': versioned scripts may use cache-first; unversioned application scripts must revalidate online.',
    "const VERSIONED_STATIC_CACHE_KEY = /(?:^|[?&])(?:v|version|release|rev|hash)=/i;",
    'function isCacheFirstRequest(request, url) {',
    '  if (!CACHE_FIRST_DESTINATIONS.has(request.destination)) return false;',
    "  if (request.destination === 'script') return VERSIONED_STATIC_CACHE_KEY.test(url.search);",
    '  return true;',
    '}',
    ''
  ].join('\n');
  const helperAnchor = 'function isCacheableRequest(request, url) {';
  if (source.split(helperAnchor).length - 1 !== 1) throw new Error('Expected one isCacheableRequest helper anchor.');
  source = source.replace(helperAnchor, helper + helperAnchor);
  source = source.replace(oldBranch, newBranch);
}
const cacheMatches = source.match(cacheNamePattern) || [];
if (cacheMatches.length !== 1) throw new Error('Expected exactly one generated service-worker cache name; found ' + cacheMatches.length + '.');
if (source.includes(marker) && !source.includes(newBranch)) throw new Error('Versioned-script cache policy is incomplete.');
source = source.replace(cacheNamePattern, "const CACHE_NAME = '" + cacheName + "';");

const cacheAssetMarker = 'CURIOID_PRECACHE_UNKNOWN_LENGTH_SAFE_V1';
const cacheRetryMarker = 'CURIOID_PRECACHE_RETRY_BACKOFF_V2';
const startToken = 'async function cacheSafeAsset(cache, asset) {';
const endToken = 'function isProtectedCacheEntry(request) {';
const start = source.indexOf(startToken);
const end = source.indexOf(endToken, start);
if (start < 0 || end < 0 || source.indexOf(startToken, start + 1) >= 0) {
  throw new Error('Could not isolate the unique shell asset cache helper.');
}
const safeHelper = [
  'async function cacheSafeAsset(cache, asset) {',
  '  // ' + cacheAssetMarker + ': validate decoded bytes instead of trusting an optional Content-Length header.',
  '  // ' + cacheRetryMarker + ': retry transient origin/edge failures before the new worker install can fail.',
  '  const url = new URL(asset, self.location.origin);',
  "  const cacheRequest = new Request(url.href, { cache: 'no-store' });",
  '  let response = null;',
  '  let lastError = null;',
  '  for (let attempt = 0; attempt < 3; attempt += 1) {',
  "    try { response = await fetch(new Request(url.href, { cache: 'no-store', signal: AbortSignal.timeout(8000) })); lastError = null; }",
  '    catch (error) { lastError = error; response = null; }',
  '    const retryable = !response || response.status === 429 || response.status >= 500;',
  '    if (retryable && attempt < 2) {',
  '      try { await response?.body?.cancel(); } catch { }',
  '      await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));',
  '      response = null;',
  '      continue;',
  '    }',
  '    if (!response || !response.ok || response.type !== "basic") {',
  '      throw lastError || new Error("Shell asset response is not a same-origin success: " + url.pathname + " (" + (response?.status || "no response") + ").");',
  '    }',
  '    break;',
  '  }',
  '  if (!response?.ok) throw lastError || new Error("Shell asset fetch failed after retries: " + url.pathname);',
  "  const policy = String(response.headers.get('Cache-Control') || '').toLowerCase();",
  "  if (/(?:^|,)\\s*(?:private|no-store)\\b/.test(policy) || String(response.headers.get('Vary') || '').trim() === '*') {",
  '    throw new Error("Shell asset response is prohibited from safe caching: " + url.pathname);',
  '  }',
  '  const bodyBytes = await response.clone().arrayBuffer();',
  '  if (!bodyBytes.byteLength || bodyBytes.byteLength > MAX_CACHE_RESPONSE_BYTES) {',
  '    throw new Error("Shell asset body is empty or exceeds the cache size limit: " + url.pathname + " (" + bodyBytes.byteLength + " bytes).");',
  '  }',
  '  await cache.put(cacheRequest, response.clone());',
  '}',
  ''
].join('\n');
source = source.slice(0, start) + safeHelper + source.slice(end);
if (!source.includes(cacheAssetMarker) || !source.includes(cacheRetryMarker) || !source.includes(cacheName) || source.includes(oldBranch)) {
  throw new Error('Service worker release and retry-backed offline-cache verification failed.');
}

const scopeMatch = source.match(/^const SCOPE_PATH = (["'])([^"']+)\1;$/m);
if (!scopeMatch) throw new Error('The service worker has no unique SCOPE_PATH declaration.');
const scopePath = scopeMatch[2];
if (!scopePath.startsWith('/') || !scopePath.endsWith('/')) {
  throw new Error('The service-worker scope must be an absolute path ending in a slash: ' + scopePath);
}

// The release-scoped cache is disposable runtime data only. Retire only old
// CURIOID shell caches after the new worker has installed and activated.
const cleanupMarker = 'CURIOID_RELEASE_CACHE_CLEANUP_V1';
const legacyCleanupMarker = 'CURIOID_LEGACY_SHELL_CACHE_CLEANUP_V1';
if (!source.includes(cleanupMarker)) {
  const oldCleanup = [
    'const names = await caches.keys();',
    '    await Promise.all(names.filter(name => OBSOLETE_CACHE_NAMES.has(name)).map(name => caches.delete(name)));',
  ].join('\n');
  if (source.split(oldCleanup).length === 2) {
    const newCleanup = [
      'const names = await caches.keys();',
      '    // ' + cleanupMarker + ': retire old CURIOID runtime-shell caches only.',
      '    // ' + legacyCleanupMarker + ': remove older CURIOID shell caches after the new worker activates.',
      "    await Promise.all(names.filter(name => name !== CACHE_NAME && (",
      "      OBSOLETE_CACHE_NAMES.has(name) ||",
      "      name.startsWith('curioid-v2-runtime-shell-release-') ||",
      "      name.startsWith('curioid-shell-v1.') ||",
      "      name.startsWith('curioid-shell:%2Fcurioid%2F:')",
      '    )).map(name => caches.delete(name)));',
    ].join('\n');
    source = source.replace(oldCleanup, newCleanup);
  } else {
    const existingCleanup = "    await Promise.all(names.filter(name => name.startsWith('curioid-v2-runtime-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));";
    if (source.split(existingCleanup).length !== 2) {
      throw new Error('Expected a safe CURIOID runtime-shell cache cleanup block.');
    }
    source = source.replace(existingCleanup, '    // ' + cleanupMarker + ': retire old CURIOID runtime-shell caches only.\n' + existingCleanup);
  }
}
if (!source.includes(legacyCleanupMarker)) {
  const existingCleanup = "    await Promise.all(names.filter(name => name.startsWith('curioid-v2-runtime-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));";
  if (source.split(existingCleanup).length !== 2) {
    throw new Error('Expected one existing CURIOID runtime-shell cleanup block for legacy-cache expansion.');
  }
  const expandedCleanup = [
    '    // ' + legacyCleanupMarker + ': remove legacy CURIOID caches after the new worker has activated.',
    '    await Promise.all(names.filter(name =>',
    "      (name.startsWith('curioid-v2-runtime-shell-') && name !== CACHE_NAME) ||",
    "      name.startsWith('curioid-shell-v1.') ||",
    "      name.startsWith('curioid-shell:%2Fcurioid%2F:')",
    '    ).map(name => caches.delete(name)));',
  ].join('\n');
  source = source.replace(existingCleanup, expandedCleanup);
}
// Cache the updater as part of the small offline shell. It contains no app or
// user data, and it is replaced atomically with the release-specific worker.
const shellMarker = "SCOPE_PATH + 'release-update.js?v=" + version + "'";
const shellMatch = source.match(/const SHELL_ASSETS\s*=\s*\[([\s\S]*?)\];/);
if (!shellMatch) throw new Error('The service-worker shell asset list is missing.');
if (!shellMatch[1].includes(shellMarker)) {
  const nextShell = shellMatch[0].replace(/\s*\];$/, "\n  " + shellMarker + ",\n];");
  if (nextShell === shellMatch[0]) throw new Error('Could not add the release updater to the offline shell.');
  source = source.replace(shellMatch[0], nextShell);
}

// The browser checks for a new worker on launch, on tab focus/return, when the
// network comes back, and periodically while visible. updateViaCache:none
// prevents a stale HTTP-cached worker script from masking a deployed release.
const requiredShellMarker = 'CURIOID_REQUIRED_SHELL_ASSETS_V1';
if (!source.includes(requiredShellMarker)) {
  const shellStart = source.indexOf('const SHELL_ASSETS = [');
  const shellEnd = source.indexOf('];', shellStart);
  if (shellStart < 0 || shellEnd < 0) throw new Error('Could not locate the worker shell asset list.');
  const requiredShell = [
    '// ' + requiredShellMarker + ': keep the homepage and automatic release updater required; optional icons/styles cannot strand an update.',
    'const REQUIRED_SHELL_ASSETS = new Set([',
    '  SCOPE_PATH,',
    "  SCOPE_PATH + 'homepage.js',",
    "  SHELL_ASSETS.find(asset => asset.includes('release-update.js?v=')),",
    '].filter(Boolean));',
    ''
  ].join('\n');
  source = source.slice(0, shellEnd + 2) + '\n' + requiredShell + source.slice(shellEnd + 2);
}

const installPrecacheMarker = 'CURIOID_RETRYABLE_SHELL_PRECACHE_V1';
if (!source.includes(installPrecacheMarker)) {
  const oldInstall = '    for (const asset of SHELL_ASSETS) await cacheSafeAsset(cache, asset);';
  const newInstall = [
    '    // ' + installPrecacheMarker + ': transient optional asset failures must not strand the whole release update.',
    '    for (const asset of SHELL_ASSETS) {',
    '      try {',
    '        await cacheSafeAsset(cache, asset);',
    '      } catch (error) {',
    '        if (REQUIRED_SHELL_ASSETS.has(asset)) throw error;',
    '      }',
    '    }'
  ].join('\n');
  if (source.split(oldInstall).length - 1 !== 1) throw new Error('Expected exactly one worker shell install loop.');
  source = source.replace(oldInstall, newInstall);
}

const updaterSource = [
  "/* CURIOID_AUTOMATIC_RELEASE_UPDATES_V1 */",
  "/* CURIOID_AUTHORITATIVE_RELEASE_MIGRATION_V1 */",
  "(() => {",
  "  'use strict';",
  '  const RELEASE = ' + JSON.stringify(version) + ';',
  '  const SCOPE_PATH = ' + JSON.stringify(scopePath) + ';',
  "  let serviceWorkers;",
  "  try { serviceWorkers = navigator.serviceWorker; } catch { return; }",
  "  if (!serviceWorkers) return;",
  "  const marker = '__curioidAutomaticReleaseUpdatesV1';",
  "  if (window[marker]) return;",
  "  window[marker] = true;",
  "  const scopeUrl = new URL(SCOPE_PATH, location.origin);",
  "  const workerUrl = new URL('service-worker-current.js', scopeUrl);",
  "  workerUrl.searchParams.set('release', 'curioid-v' + RELEASE);",
  "  const releaseMarkerUrl = new URL('curioid-release.json', scopeUrl);",
  "  const LEGACY_PATH_PREFIX = '/' + 'curioid';",
  "  const LEGACY_SCOPE_PATH = LEGACY_PATH_PREFIX + '/';",
  "  let registration = null;",
  "  let hadController = Boolean(serviceWorkers.controller);",
  "  let controllerChangePending = false;",
  "  let refreshed = false;",
  "  let lastCheck = 0;",
  "",
  "  function currentSitePath() {",
  "    const pathname = location.pathname || '/';",
  "    if (pathname === LEGACY_PATH_PREFIX) return '/';",
  "    if (pathname.startsWith(LEGACY_SCOPE_PATH)) return pathname.slice(LEGACY_PATH_PREFIX.length) || '/';",
  "    return pathname;",
  "  }",
  "",
  "  function isExperiencePath(pathname) {",
  "    return /^\\/(?:apps|games|workbench)(?:\\/|$)/i.test(pathname);",
  "  }",
  "",
  "  function compareVersions(left, right) {",
  "    const a = String(left || '0.0.0').split('.').map(Number);",
  "    const b = String(right || '0.0.0').split('.').map(Number);",
  "    for (let index = 0; index < 3; index += 1) {",
  "      const difference = (a[index] || 0) - (b[index] || 0);",
  "      if (difference) return difference;",
  "    }",
  "    return 0;",
  "  }",
  "",
  "  function isEditingOrPlaying() {",
  "    const active = document.activeElement;",
  "    if (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) return true;",
  "    if (document.querySelector('[data-curioid-unsaved=\"true\"],[data-curioid-dirty=\"true\"],form[data-dirty=\"true\"]')) return true;",
  "    return Array.from(document.querySelectorAll('audio,video')).some(media => !media.paused && !media.ended);",
  "  }",
  "",
  "  function canRefreshThisPage() {",
  "    if (document.visibilityState !== 'visible' || isEditingOrPlaying()) return false;",
  "    return !isExperiencePath(currentSitePath());",
  "  }",
  "",
  "  async function fetchAuthoritativeRelease() {",
  "    const url = new URL(releaseMarkerUrl.href);",
  "    url.searchParams.set('curioid-release-check', RELEASE + '-' + Date.now());",
  "    const response = await fetch(url.href, {",
  "      method: 'GET',",
  "      cache: 'no-store',",
  "      credentials: 'same-origin',",
  "      headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }",
  "    });",
  "    if (!response.ok) return null;",
  "    const record = await response.json();",
  "    if (",
  "      record?.site !== 'CURIOID' ||",
  "      record.branch !== 'main' ||",
  "      record.environment !== 'production' ||",
  "      !/^\\d+\\.\\d+\\.\\d+$/.test(String(record.version || ''))",
  "    ) return null;",
  "    return record;",
  "  }",
  "",
  "  async function retireLegacyCurioidScope() {",
  "    try {",
  "      const registrations = await serviceWorkers.getRegistrations();",
  "      for (const item of registrations) {",
  "        try {",
  "          const scope = new URL(item.scope);",
  "          if (scope.origin !== location.origin || scope.pathname !== LEGACY_SCOPE_PATH) continue;",
  "          const legacyScriptPattern = /^(?:service-worker(?:-[^/]+)?|sw(?:-[^/]+)?)\\.js$/i;",
  "          const workers = [item.active, item.waiting, item.installing].filter(Boolean);",
  "          const isCurioidWorker = workers.some(worker => {",
  "            try {",
  "              const script = new URL(worker.scriptURL);",
  "              return script.origin === location.origin && script.pathname.startsWith(LEGACY_SCOPE_PATH) &&",
  "                legacyScriptPattern.test(script.pathname.slice(LEGACY_SCOPE_PATH.length));",
  "            } catch { return false; }",
  "          });",
  "          if (isCurioidWorker) await item.unregister().catch(() => false);",
  "        } catch { }",
  "      }",
  "    } catch { }",
  "  }",
  "",
  "  // CURIOID_ALWAYS_RETIRE_STALE_PATH_SCOPE_V1: start retiring the obsolete same-origin /curioid/ registration immediately, without depending on the release endpoint.",
  "  const legacyScopeRetirement = retireLegacyCurioidScope();",
  "",
  "  async function migrateStaleClient() {",
  "    await legacyScopeRetirement;",
  "    if (!navigator.onLine) return null;",
  "    let latest;",
  "    try {",
  "      latest = await fetchAuthoritativeRelease();",
  "    } catch {",
  "      return null;",
  "    }",
  "    if (!latest) return null;",
  "",
  "    const metaVersion = document.querySelector('meta[name=\"curioid-release\"]')?.content?.replace(/^v/i, '') || RELEASE;",
  "    const staleRelease = compareVersions(latest.version, RELEASE) > 0 ||",
  "      compareVersions(latest.version, metaVersion) > 0;",
  "    const legacyPath = location.pathname === LEGACY_PATH_PREFIX || location.pathname.startsWith(LEGACY_SCOPE_PATH);",
  "    if (!staleRelease && !legacyPath) {",
  "      const cleanUrl = new URL(location.href);",
  "      const hadMigrationQuery = cleanUrl.searchParams.has('__curioid_release_migration') ||",
  "        cleanUrl.searchParams.has('__curioid_release_bust');",
  "      if (hadMigrationQuery && history?.replaceState) {",
  "        cleanUrl.searchParams.delete('__curioid_release_migration');",
  "        cleanUrl.searchParams.delete('__curioid_release_bust');",
  "        history.replaceState(history.state, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);",
  "      }",
  "      return latest;",
  "    }",
  "",
  "    // Never interrupt an open app, game, Workbench, unsaved form, or active media session.",
  "    if (!canRefreshThisPage()) return latest;",
  "",
  "    const target = new URL(location.href);",
  "    target.pathname = currentSitePath();",
  "    target.searchParams.set('__curioid_release_migration', latest.version);",
  "    target.searchParams.set('__curioid_release_bust', String(Date.now()));",
  "    if (target.href !== location.href) {",
  "      refreshed = true;",
  "      location.replace(target.href);",
  "    }",
  "    return latest;",
  "  }",
  "",
  "  function refreshWhenSafe() {",
  "    if (!controllerChangePending || refreshed || !canRefreshThisPage()) return;",
  "    window.setTimeout(() => {",
  "      if (!controllerChangePending || refreshed || !canRefreshThisPage()) return;",
  "      refreshed = true;",
  "      location.reload();",
  "    }, 1400);",
  "  }",
  "",
  "  serviceWorkers.addEventListener('controllerchange', () => {",
  "    if (!hadController) {",
  "      hadController = Boolean(serviceWorkers.controller);",
  "      return;",
  "    }",
  "    controllerChangePending = true;",
  "    refreshWhenSafe();",
  "  });",
  "",
  "  async function registerAndCheck() {",
  "    try {",
  "      registration = await serviceWorkers.register(workerUrl.href, {",
  "        scope: scopeUrl.pathname,",
  "        updateViaCache: 'none'",
  "      });",
  "      if (registration && typeof registration.update === 'function') {",
  "        await registration.update().catch(() => {});",
  "      }",
  "      return registration;",
  "    } catch {",
  "      return null;",
  "    }",
  "  }",
  "",
  "  async function checkForRelease() {",
  "    if (document.visibilityState !== 'visible' || !navigator.onLine) return;",
  "    if (Date.now() - lastCheck < 60000) return;",
  "    lastCheck = Date.now();",
  "    await migrateStaleClient();",
  "    try {",
  "      if (registration) await registration.update();",
  "      else await registerAndCheck();",
  "    } catch { /* Retry on the next focus, network or interval event. */ }",
  "  }",
  "",
  "  registerAndCheck();",
  "  migrateStaleClient();",
  "  const interval = window.setInterval(checkForRelease, 5 * 60 * 1000);",
  "  window.addEventListener('focus', checkForRelease, { passive: true });",
  "  window.addEventListener('online', checkForRelease, { passive: true });",
  "  window.addEventListener('focus', refreshWhenSafe, { passive: true });",
  "  document.addEventListener('visibilitychange', () => {",
  "    if (document.visibilityState === 'visible') {",
  "      checkForRelease();",
  "      refreshWhenSafe();",
  "    }",
  "  });",
  "  window.addEventListener('pagehide', () => window.clearInterval(interval), { once: true });",
  "})();",
].join('\n') + '\n';

const updaterPath = path.join(dist, 'release-update.js');
new Script(updaterSource, { filename: updaterPath });
fs.writeFileSync(updaterPath, updaterSource, 'utf8');
const updaterIntegrity = 'sha384-' + createHash('sha384').update(updaterSource, 'utf8').digest('base64');
const updaterTag = '<script src="' + scopePath + 'release-update.js?v=' + version +
  '" defer integrity="' + updaterIntegrity + '" crossorigin="anonymous" data-curioid-auto-update="v1"></script>';

function collectHtml(directory, output = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'hypnograft'].includes(entry.name)) continue;
      collectHtml(file, output);
    } else if (entry.isFile() && /\.html?$/i.test(entry.name)) {
      output.push(file);
    }
  }
  return output;
}
const htmlFiles = collectHtml(dist);
let updaterPages = 0;
for (const file of htmlFiles) {
  const relative = path.relative(dist, file).split(path.sep).join('/');
  const isSiteEntry = relative === 'index.html' ||
    relative === 'workbench/index.html' ||
    /^apps\/[^/]+\/index\.html$/.test(relative) ||
    /^games\/[^/]+\.html$/.test(relative) ||
    /<meta\b[^>]*\bname=["']curioid-release["']/i.test(fs.readFileSync(file, 'utf8'));
  if (!isSiteEntry) continue;
  const before = fs.readFileSync(file, 'utf8');
  let after = before;
  if (relative === 'index.html') {
    const staleUpdateCopy = 'Updates are never activated automatically from this section. Use the Diagnostics section to check for an offline update.';
    const currentUpdateCopy = 'CURIOID checks for new releases automatically in the background. A page refreshes when it is safe; an open app or game is never interrupted.';
    if (after.includes(staleUpdateCopy)) after = after.replace(staleUpdateCopy, currentUpdateCopy);

    // Remove one repeated homepage trail. It duplicates all four cards and their
    // descriptions from the earlier "A SHORT PATH THROUGH CURIOID" section.
    const duplicateHeading = 'FOLLOW A THREAD';
    const duplicateIndex = after.toLowerCase().lastIndexOf(duplicateHeading.toLowerCase());
    if (duplicateIndex >= 0) {
      const sectionStart = after.lastIndexOf('<section', duplicateIndex);
      if (sectionStart >= 0) {
        const sectionTags = /<\/?section\b[^>]*>/gi;
        sectionTags.lastIndex = sectionStart;
        let depth = 0;
        let sectionEnd = -1;
        let tag;
        while ((tag = sectionTags.exec(after))) {
          if (/^<\//.test(tag[0])) depth -= 1;
          else if (!/\/>$/.test(tag[0])) depth += 1;
          if (depth === 0) {
            sectionEnd = sectionTags.lastIndex;
            break;
          }
        }
        if (sectionEnd > sectionStart) {
          const duplicateSection = after.slice(sectionStart, sectionEnd);
          const repeatedTrailLinks = [
            'One-Button Ritual', 'DUO', 'Spark Palace', 'Color Lab',
            'UMBRA Studio', 'Chroma Loom', 'Sound Garden',
            'Echonoise Studio', 'THROAT', 'Dream Index',
            'Atlas of Unclaimed Names', 'Unbuilt Tomorrow',
          ];
          if (repeatedTrailLinks.every(label => duplicateSection.includes(label))) {
            after = after.slice(0, sectionStart) + after.slice(sectionEnd);
            console.log('Removed the duplicate FOLLOW A THREAD homepage section.');
            if (/FOLLOW A THREAD/i.test(after)) throw new Error('Duplicate FOLLOW A THREAD content remains after homepage cleanup.');
          } else {
            throw new Error('The FOLLOW A THREAD section no longer matches the known duplicate trail; refusing an unsafe cleanup.');
          }
        } else {
          throw new Error('Could not safely find the end of the duplicate homepage trail section.');
        }
      }
    }
    if (/FOLLOW A THREAD/i.test(after)) throw new Error('Duplicate FOLLOW A THREAD section remains in generated homepage HTML.');
  }
  const existing = /<script\b(?=[^>]*\bdata-curioid-auto-update=["']v1["'])[^>]*>\s*<\/script\s*>/i;
  if (existing.test(after)) {
    after = after.replace(existing, updaterTag);
  } else {
    const headClose = after.match(/<\/head\s*>/i);
    if (!headClose) throw new Error('Cannot add automatic release updater; missing </head> in ' + relative);
    after = after.replace(headClose[0], updaterTag + headClose[0]);
  }
  if (!after.includes(updaterTag)) throw new Error('Automatic release updater was not installed in ' + relative);
  if (after !== before) fs.writeFileSync(file, after, 'utf8');
  updaterPages += 1;
}
if (updaterPages < 58) {
  throw new Error('Expected the automatic release updater on the homepage and all 58 app routes; found ' + updaterPages + ' eligible page(s).');
}

const activationMarker = 'CURIOID_RELEASE_CACHE_CLEANUP_V1';
if (!source.includes(activationMarker) || !source.includes(shellMarker)) {
  throw new Error('Automatic release activation and versioned offline-shell checks did not pass.');
}
if (!updaterSource.includes('updateViaCache:') || !updaterSource.includes("updateViaCache: 'none'") ||
    !updaterSource.includes('registration.update()') || !updaterSource.includes('navigator.serviceWorker')) {
  throw new Error('Automatic release polling is missing a required update-check safeguard.');
}
const legacyRetirementIndex = updaterSource.indexOf('const legacyScopeRetirement = retireLegacyCurioidScope();');
const retirementAwaitIndex = updaterSource.indexOf('await legacyScopeRetirement;');
const releaseFetchIndex = updaterSource.indexOf('latest = await fetchAuthoritativeRelease();');
if (legacyRetirementIndex < 0 || retirementAwaitIndex < 0 || releaseFetchIndex < 0 ||
    legacyRetirementIndex > retirementAwaitIndex || retirementAwaitIndex > releaseFetchIndex) {
  throw new Error('Legacy /curioid/ service-worker retirement must start immediately and complete before the release endpoint is consulted.');
}
if (!updaterSource.includes('CURIOID_ALWAYS_RETIRE_STALE_PATH_SCOPE_V1')) {
  throw new Error('Always-on legacy service-worker registration retirement marker is missing.');
}

if (!updaterSource.includes('CURIOID_AUTHORITATIVE_RELEASE_MIGRATION_V1') ||
    !updaterSource.includes('curioid-release-check') ||
    !updaterSource.includes('retireLegacyCurioidScope()') ||
    !updaterSource.includes('location.replace(target.href)')) {
  throw new Error('Authoritative release marker or legacy mobile-worker migration is incomplete.');
}
if (!source.includes('CURIOID_LEGACY_SHELL_CACHE_CLEANUP_V1') ||
    !source.includes("name.startsWith('curioid-shell-v1.')") ||
    !source.includes("name.startsWith('curioid-shell:%2Fcurioid%2F:')")) {
  throw new Error('Legacy CURIOID shell caches are not covered by safe post-activation cleanup.');
}

const requiredWorkerMarkers = [
  'CURIOID_PRECACHE_UNKNOWN_LENGTH_SAFE_V1',
  'CURIOID_PRECACHE_RETRY_BACKOFF_V2',
  'CURIOID_REQUIRED_SHELL_ASSETS_V1',
  'CURIOID_RETRYABLE_SHELL_PRECACHE_V1',
];
const missingWorkerMarkers = requiredWorkerMarkers.filter(marker => !source.includes(marker));
if (missingWorkerMarkers.length) throw new Error('Service-worker install resilience markers are missing: ' + missingWorkerMarkers.join(', '));
if (!source.includes('AbortSignal.timeout(8000)') || !source.includes('attempt < 3') || !source.includes('REQUIRED_SHELL_ASSETS.has(asset)')) {
  throw new Error('Service-worker bounded precache retries or required/optional asset classification are incomplete.');
}

fs.writeFileSync(workerPath, source, 'utf8');
console.log('Service worker release ' + version + ' verified: network-first unversioned scripts, complete shell cache, automatic skipWaiting activation, old CURIOID-only cache cleanup, and update checks on ' + updaterPages + ' site/app pages.');
