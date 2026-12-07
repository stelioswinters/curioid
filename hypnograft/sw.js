/* CURIOID embedded HYPNOGRAFT worker: release-pinned shell and cache integrity. */
'use strict';
const RELEASE_ID = new URL(self.location.href).searchParams.get('release') || '';
if (!/^v(?:1\.\d+|0\.1\.\d+)$/.test(RELEASE_ID)) throw new Error('The HYPNOGRAFT workspace requires a valid active CURIOID site release.');
const CACHE = 'curioid-hypnograft-shaper-' + RELEASE_ID;
const SCOPE_URL = new URL(self.registration.scope);
const SCOPE_PATH = SCOPE_URL.pathname;
const MAX_ASSET_BYTES = 1024 * 1024;
const EXPECTED_SHA256 = Object.freeze({ "room-0059-card.js": "64b60891ac872341560e379e2caf4894cf44962a4f7e73e186dc409ec4adbb53",
  "app.js": "0f8e52cc7025aab9b14815dc087860dc00ece13a8f20d5a978fac80d5b5a28f5",
  "career-data.mjs": "9ab784dcdcb301bbf8fccb9b3d2a2adcb91b627c2492e60ae8f8cf22c5c13d0b",
  "career-engine.mjs": "7c9249b9d2b6796820c32cf83a54138c7c701ef3ba265eccd35caa860a3e331b",
  "career-merge.mjs": "3b31261e5b5dcbc993b17ee43fe5ade2841bc0a62324ec31295112025e93589f",
  "career-project-store.mjs": "cdda86f5a9cd0eaf4e738d8096f6e90c9866e7d70d2e442419a66e94046ef03a",
  "career-storage-reader.mjs": "0b27d9d489f44d80da2ed2741494506efebd353673763febcbd21b78eed0c125",
  "career-suite.js": "87cc59b90123aa594b00a4b61abcafc83531bc68818fb30650184a7d6d363ef4",
  "engine.mjs": "66d0fa41038a76656ecf1681bb577b66d9ca4626d127507ccae0d7169f59db4f",
  "index.html": "57106740ab59f82015cf7d8d3e04cd0dbd3cc223c660a1d150a77692a0e9e109",
  "indexeddb-store.mjs": "e93f77dc99b94f0ecb0cacdc29cabaa02df03484fee5a94154e6d344cfdf31dc",
  "os-integration.mjs": "162eeb5ae58c29f8caec9d419fa4d117bdb23c7c59d5ec8838457d119c797fbe",
  "os-shell.mjs": "4e311bf3701d7ae67c19c3d686ff29210d6979d0882239d97bae2e2c62061429",
  "project-context.mjs": "6bf1a063edec3059dbaa073a87ab7d4f075a21630a7843a7ef4a1ab5d6b1b61f",
  "project-history.mjs": "4adcf5da012496a7b0bdfb860188f567fd81fca6a7b9113cc0e5829fb70cb8fd",
  "project-intelligence.mjs": "0baa05dd1ac982b35816b258a385b767fe6d2e52e960b324340eaddc7267b796",
  "project-map.mjs": "5eb64ee4d1d9d289d7cacd96fb5b78322bea632066f442b606e94b536d3212c9",
  "project-workflow.mjs": "722e96234f9a5ef565d178dac35cff11a55998362c377d65d73aa3757154b035",
  "shell-preferences.mjs": "6267cd99f468543503e71bb9ccba0a282553b524e065b7649d508222d2a8b9e6",
  "storage-access.mjs": "e8859e05a71867815785eefc6816a42c17def7e2fc6c050cc08c41addbf8ab9c",
  "storage-budget.mjs": "a93cc6f65351373c6a4ff971bb257f7e326c287d4f876441553cdcd40bade786",
  "storage-epoch.mjs": "99b56f7f793e252290a00aaa3d42599bf4d47c5d33bbad90f3a6eec07ea2ddf5",
  "storage-health.mjs": "9c69fdfc75b25a4dd7b7648a95227f300f5b2e3a7e7d320dffe3a1979d75c34a",
  "storage-keys.mjs": "5132abd2e09e319a85fcfa001745a23be9d55b4ef8d156be5421a4741bf7620b",
  "storage-lock.mjs": "fbd12f4587ca920e073c47dd8d958e900996a1826daecbcfbcf2f7dc4fee1f1e",
  "storage-reconcile.mjs": "22c2c4271a28939e655b70a4e91e2f1a53839e26779086a8de8f3752c4623d15",
  "studio-career-sync.mjs": "242cec60a7330c667aa6955ad3e6f7b46ce0ef17c43dd1e4dc449445f82af899",
  "styles.css": "43866efd88cc0c024b29704bf6b4baeb45feb9e4245c5e4822a3f27a705a9270",
  "window-manager.mjs": "1724e8b8805b404d31a3481b9cdfca6594b6c535f99433b4eeb0ee411bc4958b",});
const ASSETS = Object.freeze(Object.keys(EXPECTED_SHA256).map(path => './' + path));
const ASSET_SET = new Set(ASSETS.map(path => new URL(path, SCOPE_URL).pathname));
const VERIFIED_CACHE_KEYS = new Set();
const INDEX_PATH = new URL('./index.html', SCOPE_URL).pathname;

function safeParentClient(client) {
  try {
    const url = new URL(client.url), scope = new URL(self.registration.scope), parent = new URL('../', scope);
    return url.origin === scope.origin && url.pathname.startsWith(parent.pathname);
  } catch (_) { return false; }
}
function replyToMessage(event, data) {
  try { if (event.ports?.[0]) event.ports[0].postMessage(data); else event.source?.postMessage(data); } catch (_) {}
}
function relativeAssetPath(url) {
  const raw = url.pathname.slice(SCOPE_PATH.length);
  if (!raw || /%(?:2f|5c)/i.test(raw)) return null;
  let decoded;
  try { decoded = decodeURIComponent(raw); } catch (_) { return null; }
  if (decoded.includes('\0') || decoded.includes('\\') || decoded.split('/').some(part => part === '.' || part === '..')) return null;
  return decoded;
}
async function boundedBytes(response) {
  if (!response?.body?.getReader) throw new Error('Asset response has no readable body.');
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_ASSET_BYTES) throw new Error('Asset exceeds the HYPNOGRAFT offline size limit.');
  const reader = response.clone().body.getReader(), chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const bytes = part.value instanceof Uint8Array ? part.value : new Uint8Array(part.value);
      total += bytes.byteLength;
      if (total > MAX_ASSET_BYTES) {
        try { await reader.cancel('Asset exceeded its bounded cache size.'); } catch (_) {}
        throw new Error('Asset exceeds the HYPNOGRAFT offline size limit.');
      }
      chunks.push(bytes);
    }
  } finally { try { reader.releaseLock(); } catch (_) {} }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
async function verifyAsset(path, response, { allowCachedDefault = false } = {}) {
  const validType = response?.type === 'basic' || (allowCachedDefault && response?.type === 'default');
  if (!response?.ok || !validType) throw new Error(`HYPNOGRAFT asset request failed: ${path}`);
  const expected = EXPECTED_SHA256[path];
  if (!expected || !self.crypto?.subtle) throw new Error(`HYPNOGRAFT has no integrity declaration for ${path}.`);
  const bytes = await boundedBytes(response);
  const digest = await self.crypto.subtle.digest('SHA-256', bytes);
  const actual = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
  if (actual !== expected) throw new Error(`HYPNOGRAFT release integrity mismatch: ${path}`);
  if (path === 'index.html') {
    const markup = new TextDecoder().decode(bytes);
    const releaseMarker = /<meta\s+name=["']curioid-release["']\s+content=["']([^"']+)["']/i;
    const documentMarker = /<meta\s+name=["']curioid-document["']\s+content=["']hypnograft\/index\.html["']/i;
    const releaseMatch = markup.match(releaseMarker);
    if (releaseMatch?.[1] !== RELEASE_ID || !documentMarker.test(markup)) throw new Error('HYPNOGRAFT HTML release identity does not match the active CURIOID version.');
  }
  // Fetch exposes decoded body bytes, while Content-Length and
  // Content-Encoding may still describe the transferred representation.
  // Carrying those headers onto a reconstructed response can create an
  // internally inconsistent cached response, so remove transport metadata.
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.delete('transfer-encoding');
  return new Response(bytes, { status: response.status, statusText: response.statusText, headers });
}
async function fetchVerified(path, requestUrl) {
  const url = requestUrl || new URL('./' + path, SCOPE_URL).href;
  const request = new Request(url, { method: 'GET', cache: 'no-store', credentials: 'same-origin' });
  const response = await fetch(request);
  return verifyAsset(path, response);
}
async function installRelease(cache) {
  const paths = Object.keys(EXPECTED_SHA256);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(2, paths.length) }, async () => {
    while (cursor < paths.length) {
      const path = paths[cursor++];
      const url = new URL('./' + path, SCOPE_URL).href;
      const verified = await fetchVerified(path, url);
      await cache.put(url, verified.clone());
      VERIFIED_CACHE_KEYS.add(new URL(url).pathname);
    }
  });
  // Do not delete the release cache while another bounded worker is still
  // writing to it after a sibling has failed integrity validation.
  const results = await Promise.allSettled(workers);
  const failure = results.find(result => result.status === 'rejected');
  if (failure) throw failure.reason;
}

self.addEventListener('message', event => {
  // The host CURIOID page orchestrates all nested workers from one update button.
  // Count every window in the parent CURIOID scope to match the root worker gate.
  if (!safeParentClient(event.source) || event.data?.type !== 'CURIOID_ACTIVATE_UPDATE') return;
  event.waitUntil((async () => {
    try {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const scoped = clients.filter(safeParentClient);
      if (scoped.length > 1) { replyToMessage(event, { type: 'CURIOID_UPDATE_BLOCKED', requestId: String(event.data?.requestId || ''), scope: self.registration.scope, openTabs: scoped.length }); return; }
      await self.skipWaiting();
      replyToMessage(event, { type: 'CURIOID_UPDATE_ACCEPTED', requestId: String(event.data?.requestId || ''), scope: self.registration.scope, release: RELEASE_ID });
    } catch (_) { replyToMessage(event, { type: 'CURIOID_UPDATE_BLOCKED', requestId: String(event.data?.requestId || ''), scope: self.registration.scope, openTabs: null }); }
  })());
});

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try { await installRelease(cache); }
  catch (error) { try { await caches.delete(CACHE); } catch (_) {} throw error; }
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  // Cache cleanup is maintenance, not a prerequisite for control. Storage
  // can be unavailable or an individual legacy cache can reject deletion;
  // neither condition should strand the newly activated worker.
  let keys = [];
  try { keys = await caches.keys(); } catch (_) {}
  const obsolete = keys.filter(key =>
    (key.startsWith('dreamforge-os-') || key.startsWith('dreamforger-os-') || key.startsWith('knightmare-os-dreamforger-') || key.startsWith('curioid-visions-shaper-')) && key !== CACHE
  );
  await Promise.allSettled(obsolete.map(key => Promise.resolve().then(() => caches.delete(key))));
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers?.has?.('range')) return;
  let url;
  try { url = new URL(request.url); } catch (_) { return; }
  if (url.origin !== SCOPE_URL.origin || !url.pathname.startsWith(SCOPE_PATH) || url.search !== '') return;
  const isNavigation = request.mode === 'navigate' && (url.pathname === SCOPE_PATH || url.pathname === INDEX_PATH);
  const path = isNavigation ? 'index.html' : relativeAssetPath(url);
  if (!isNavigation && (!path || !Object.hasOwn(EXPECTED_SHA256, path) || !ASSET_SET.has(url.pathname))) return;
  event.respondWith((async () => {
    // Assets are immutable within a release: install has already verified
    // every byte against this worker's SHA-256 manifest. Serve that release
    // cache first instead of re-downloading 27 modules on every visit. A new
    // release gets a new worker URL and cache name, so update discovery does
    // not depend on network-first app requests.
    let cache = null;
    try { cache = await caches.open(CACHE); } catch (_) {}
    const cacheKey = isNavigation ? new URL('./index.html', SCOPE_URL).href : request;
    const cacheToken = isNavigation ? INDEX_PATH : url.pathname;
    if (cache) {
      try {
        const cached = await cache.match(cacheKey, { ignoreVary: true });
        if (cached) {
          if (VERIFIED_CACHE_KEYS.has(cacheToken)) return cached;
          const verifiedCached = await verifyAsset(path, cached, { allowCachedDefault: true });
          VERIFIED_CACHE_KEYS.add(cacheToken);
          return verifiedCached;
        }
      } catch (_) {
        try { await cache.delete(cacheKey); } catch (_) {}
        VERIFIED_CACHE_KEYS.delete(cacheToken);
      }
    }
    try {
      const verified = await fetchVerified(path, request.url);
      if (cache) {
        try { await cache.put(cacheKey, verified.clone()); VERIFIED_CACHE_KEYS.add(cacheToken); } catch (_) {}
      }
      return verified;
    } catch (_) {
      // Cache Storage is optional for online operation, but without a verified
      // cached response or a verified network response no bytes are served.
      return Response.error();
    }
  })());
});
