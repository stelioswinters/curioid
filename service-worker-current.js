/* CURIOID v1.427 offline shell. Exact release hashes for every cached deployment asset. */
'use strict';
const RELEASE_ID = 'v1.427';
const SCOPE_URL = new URL(self.registration.scope);
const CACHE_PREFIX = `curioid-shell:${encodeURIComponent(SCOPE_URL.pathname)}:`;
const CACHE_NAME = `${CACHE_PREFIX}${RELEASE_ID}`;
const LEGACY_CACHE_PATTERN = /^curioid-shell-v1\.\d+$/;
const EXPECTED_SHA256 = Object.freeze({
  "applications-tools-bootstrap.js": "71c8cddeb505c90311be1b47e839143187adf636974e32eecd24afc63e641a25",
  "chroma-loom-app.js": "b272ab980dffc7b8a9f1b3b47e00a68087f38cb105f58dcb3b3abbb57cc71aa2",
  "curioids-app.js": "9e81aabfc3194397ae0314aef273338db527387c23703359d6c74876d63b8151",
  "music-audio-bootstrap.js": "81e4a13daf6724a7012361629e536f50bbf805da2edc825c1b910fd1896d9ca3",
  "applications-tools-apps.html": "49438c1c91a31da12102ba09de4d0c9e465d2eb3b3e5e633bd2b0f01cc9ccd84",
  "chroma-loom.html": "8f1c8f6cd3b6a90566470663891c75546707e41864a6ee8758997d3bca68cf5b",
  "curioid-icon-192.png": "32799afd1249c7fdeac1ce46bc12f09a2dcbf9ed4fb104cd80664be64a99c887",
  "curioid-icon-512.png": "f5d307fcb59d1460bde3255c54ed57c281fd8e39cbbd82450250c6771a109086",
  "visitor-toolbox.css": "9c604108a2f31d12ed06a0004b8d7497576dd42089f451149825d4b2537b72cc",
  "visitor-toolbox.js": "7d04b720f653582bfc4ff6820bbd25cd142b584868e36ef87b5fa9426a22e07c",
  "curioid-icon.svg": "d2a0e03abcf6fa43325036af29ff2762c8af2ed039082687e76ef9059f1cfd78",
  "curioids.html": "7bd1d323c042e6a0712afb23b1b08ca3054ad24feaf70f721c5f83949d467f6d",
  "daily-spark.js": "fc2d69fcc50c1a3dbde402562d707306833f54247f27ea4c16ac54a8af85abf9",
  "doors98-v86-frame.html": "dde8974ae12f43e741fd1e7b3e1688093f8090bf45d5ff549380ee4cbdd9b101",
  "dark-looper-app.js": "470251adba5b3f82c4c768b561fdc7490d4f9accda867a2fd7a8282761cd85a5",
  "glitchyard-app.js": "48a243aa8e9c728fe82277f42c3666484068b9bbe1b1c96b1ba6ccac7364ca78",
  "health-check.js": "b23137f07a0247d09df9649ea22da928639c4cc6fa6d4927c8c55669a3f5b884",
  "index.html": "b4de05d46faa247eb7b866d62bfdf4a86f4a4f12be8b9cb67a1e35adc8d0cced",
  "manifest.webmanifest": "e08236505cfa80a962c1f87ee931764aa3eb7891f9345f21ceccecaf4af7afa0",
  "music-audio-apps.html": "e79fb6abdb027671c833e025abca5ab8f8a07bb0032e8f550bf2ea83886bb0fc",
  "projects-category-creative-tools.js": "a3d06ab68123db9fa422f776ea9a76741b61ed97d9a2c23323faaf6176b64fa6",
  "projects-category-digital-art.js": "ad88cbd1d6488934587117c7b47f64bc55ac2ad2b5fd74e9d50c4b0b9b898738",
  "projects-category-operating-systems.js": "2af447d154634196f29c4b8d63d53c5272befce79d4ef798d0b1158613c1c82e",
  "projects-os-food-foundry.js": "1bc1ef645e61367707d2c248adeba6b2d996e04ea7bce6b3c096263354cef4dc",
  "projects-os-aether.js": "d2ee84c674013268aa21ddc03377ec8b2dc6e905c544af4adc851cc2061fbafe",
  "projects-category-sound-motion.js": "15148a302d597237747a14c493574975cd79da87133714e0f998853baceda2a7",
  "projects-category-strange-archives.js": "23a87a7fc7e8e2e82611070415a5cfc2760078b6a64ecd977318e1f93f2aa664",
  "projects-category-tiny-games.js": "2a4e5a029ec6e7d66c1462bc74bf68ef4a0936499f64d19164a135708b9c7981",
  "projects-category-web-experiments.js": "d9d30ce2e5c31e81af0fabe07f75e008433c45fbca17011eda24b3f670acbe3c",
  "projects-core.js": "dc79e16f378659cc7f3b70085db34ead16249902388fa548c43bd6e125458fee",
  "projects-styles.css": "73e6f686a3657deeb6f89f219b9f7887926fe38eabe5a71ae5c8d48ebc872d88",
  "robots.txt": "23877fe9514ab6e1c28495d254d75a56a96b79b0cf1e313102e0a74536c922d4",
  "site-runtime-current.js": "87f7804ccf2a461e3546ffc109b11e62312b7d0c5f3f315e6a997cf5043e66db",
  "sitemap.xml": "f8f04693a025774482ea129c14d24741b83584deb3a69f75f29fb0b8dddb15f3",
  "social-preview.png": "562537c5503eda0ce9958e11fad368fddc93a16475d49695e201df0d6b2f9809",
  "vanta-deck-app.js": "e67da11fd9dfd3e2d9a0883623039d0c0e1784180b74a2cec435dc5c6aa8160a",
  "vocal-lexicon-data.json": "0a9c758a0ca06a83ca318d8bb38e8703518a5a4b705a449be45be0914bfeb5ee",
  "vocal-lexicon.js": "7d9f5ed6e4edbf0abd4251560c757f006ba3dd8a8ee3390b302a38382c587ab6"
});
const RUNTIME_PATH = 'site-runtime-current.js';
const RUNTIME_HASH = EXPECTED_SHA256[RUNTIME_PATH];
const SHELL_PATHS = [
  'index.html',
  `${RUNTIME_PATH}?v=sha256-${RUNTIME_HASH}`,
  'manifest.webmanifest',
  'curioid-icon.svg',
  'curioid-icon-192.png',
  'curioid-icon-512.png',
  'daily-spark.js'
];
const ON_DEMAND_CACHEABLE = new Set([
  'visitor-toolbox.js', 'visitor-toolbox.css', 'projects-core.js', 'projects-category-operating-systems.js', 'projects-os-food-foundry.js', 'projects-os-aether.js', 'projects-category-strange-archives.js',
  'projects-category-web-experiments.js', 'projects-category-tiny-games.js', 'projects-category-digital-art.js',
  'projects-category-sound-motion.js', 'projects-category-creative-tools.js', 'projects-styles.css',
  'health-check.js', 'music-audio-apps.html', 'applications-tools-apps.html', 'vocal-lexicon.js', 'vocal-lexicon-data.json',
  'curioids.html', 'daily-spark.js', 'doors98-v86-frame.html', 'robots.txt', 'sitemap.xml', 'social-preview.png', 'chroma-loom.html', 'dark-looper-app.js', 'glitchyard-app.js', 'vanta-deck-app.js', 'curioids-app.js', 'chroma-loom-app.js', 'music-audio-bootstrap.js', 'applications-tools-bootstrap.js'
]);
const CACHEABLE_DOCUMENTS = new Set(['index.html', 'curioids.html', 'music-audio-apps.html', 'applications-tools-apps.html', 'chroma-loom.html', 'doors98-v86-frame.html']);
// HTML is checked by its release/document/CSP identity, not its raw bytes.
// CDNs may rewrite document bytes while preserving the deployed page contract.
const STRICT_HASHED_ASSETS = new Set(Object.keys(EXPECTED_SHA256).filter(path => !CACHEABLE_DOCUMENTS.has(path)));
const VERIFIED_CACHE_KEYS = new Set();
const PRECACHE_LAST_REQUEST = new Map();
const MAX_DIAGNOSTIC_ASSET_BYTES = 4 * 1024 * 1024;
let precachePromise = null;
const CACHEABLE = new Set([...SHELL_PATHS.map(path => relativePathFor(new URL(path, SCOPE_URL))).filter(Boolean), ...ON_DEMAND_CACHEABLE]);
const absolute = path => new URL(path || './', SCOPE_URL).href;
function relativePathFor(url) {
  const raw = url.pathname.slice(SCOPE_URL.pathname.length).replace(/^\/+/, '');
  if (/%(?:2f|5c)/i.test(raw)) return null;
  let decoded;
  try { decoded = decodeURIComponent(raw); } catch (_) { return null; }
  if (decoded.includes('\0') || decoded.includes('\\') || decoded.split('/').some(part => part === '.' || part === '..')) return null;
  return decoded;
}
async function responseMatchesRelease(path, response) {
  const expected = EXPECTED_SHA256[path];
  if (!expected || !self.crypto?.subtle || !response?.ok || typeof response.clone !== 'function') return false;
  try {
    const bytes = await response.clone().arrayBuffer();
    const digest = await self.crypto.subtle.digest('SHA-256', bytes);
    const actual = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
    return actual === expected;
  } catch (_) { return false; }
}
function textHasCurrentPageIdentity(html, path = 'index.html') {
  if (typeof html !== 'string' || typeof path !== 'string' || !CACHEABLE_DOCUMENTS.has(path)) return false;
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const metaValue = (tag, name) => tag.match(new RegExp('\\b' + name + '\\s*=\\s*["\']([^"\']+)["\']', 'i'))?.[1] || '';
  const marker = tags.some(tag => metaValue(tag, 'name') === 'curioid-release' && metaValue(tag, 'content') === RELEASE_ID);
  const documentMarker = tags.some(tag => metaValue(tag, 'name') === 'curioid-document' && metaValue(tag, 'content') === path);
  const hasPolicy = tags.some(tag => /\bhttp-equiv\s*=\s*["']Content-Security-Policy["']/i.test(tag));
  const runtimeMatches = path !== 'index.html' || html.includes('site-runtime-current.js?v=sha256-' + RUNTIME_HASH);
  return marker && documentMarker && hasPolicy && runtimeMatches;
}
async function responseHasCurrentPageIdentity(response, path = 'index.html') {
  if (!response?.ok || !response.clone || typeof path !== 'string' || !CACHEABLE_DOCUMENTS.has(path)) return false;
  try { return textHasCurrentPageIdentity(await response.clone().text(), path); }
  catch (_) { return false; }
}
async function verifiedPrecacheResponse(path, response) {
  if (!response?.ok || !response.body?.getReader || !self.crypto?.subtle) return null;
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_DIAGNOSTIC_ASSET_BYTES) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const chunk = part.value instanceof Uint8Array ? part.value : new Uint8Array(part.value);
      total += chunk.byteLength;
      if (total > MAX_DIAGNOSTIC_ASSET_BYTES) {
        try { await reader.cancel('Diagnostic asset exceeded its byte limit.'); } catch (_) {}
        return null;
      }
      chunks.push(chunk);
    }
  } catch (_) {
    try { await reader.cancel('Diagnostic asset stream failed.'); } catch (_) {}
    return null;
  } finally { try { reader.releaseLock(); } catch (_) {} }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let valid = false;
  if (CACHEABLE_DOCUMENTS.has(path)) {
    valid = textHasCurrentPageIdentity(new TextDecoder().decode(bytes), path);
  } else {
    const expected = EXPECTED_SHA256[path];
    if (!expected) return null;
    try {
      const digest = await self.crypto.subtle.digest('SHA-256', bytes);
      const actual = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
      valid = actual === expected;
    } catch (_) { return null; }
  }
  if (!valid) return null;
  // The downloaded body is consumed exactly once, then reconstructed from
  // the verified bounded byte buffer for Cache Storage. This avoids cloning
  // a streamed Response after a clone branch has been consumed by a digest.
  return new Response(bytes, {status:response.status,statusText:response.statusText,headers:response.headers});
}
async function responseLooksLikeImage(response, mime) {
  if (!response?.ok) return false;
  const type = response.headers.get('content-type') || '';
  if (!type.toLowerCase().includes(mime)) return false;
  try {
    const bytes = new Uint8Array(await response.clone().arrayBuffer());
    if (mime === 'image/png') return bytes.length > 24 && bytes.slice(0,8).join(',') === '137,80,78,71,13,10,26,10';
    return bytes.length > 64 && new TextDecoder().decode(bytes.slice(0,100)).includes('<svg');
  } catch (_) { return false; }
}
async function installShellIsValid(cache) {
  const page = await cache.match(absolute('index.html'));
  // Cloudflare may transform HTML at the edge, so its byte hash is not a stable deployment identity.
  // The release marker and exact SRI-versioned runtime URL identify the current shell instead.
  if (!await responseHasCurrentPageIdentity(page, 'index.html')) throw new Error('The homepage failed its release marker, document identity or runtime URL check.');
  const runtimeRequest = new URL(SHELL_PATHS[1], SCOPE_URL);
  const runtime = await cache.match(runtimeRequest.href);
  if (!await responseMatchesRelease(RUNTIME_PATH, runtime)) throw new Error('The main runtime failed its exact release hash check.');
  const manifest = await cache.match(absolute('manifest.webmanifest'));
  if (!await responseMatchesRelease('manifest.webmanifest', manifest)) throw new Error('The PWA manifest failed its exact release hash check.');
  try { const parsed = await manifest.clone().json(); if (!parsed?.name || !parsed?.start_url) throw new Error('Manifest identity is incomplete.'); }
  catch (_) { throw new Error('The PWA manifest is not valid JSON.'); }
  const svgIcon = await cache.match(absolute('curioid-icon.svg'));
  const icon192 = await cache.match(absolute('curioid-icon-192.png'));
  const icon512 = await cache.match(absolute('curioid-icon-512.png'));
  if (!await responseMatchesRelease('curioid-icon.svg', svgIcon) || !await responseLooksLikeImage(svgIcon, 'image/svg+xml')) throw new Error('The SVG brand icon failed its release integrity check.');
  if (!await responseMatchesRelease('curioid-icon-192.png', icon192) || !await responseLooksLikeImage(icon192, 'image/png')) throw new Error('The 192px PWA icon failed its release integrity check.');
  if (!await responseMatchesRelease('curioid-icon-512.png', icon512) || !await responseLooksLikeImage(icon512, 'image/png')) throw new Error('The 512px PWA icon failed its release integrity check.');
}
function responseBelongsToScope(response, requestUrl) {
  if (!response?.ok || response.type !== 'basic') return false;
  try {
    const finalUrl = new URL(response.url || requestUrl);
    return finalUrl.origin === SCOPE_URL.origin && finalUrl.pathname.startsWith(SCOPE_URL.pathname);
  } catch (_) { return false; }
}
async function openCacheSafely() { try { return await caches.open(CACHE_NAME); } catch (_) { return null; } }
function safeScopedClient(client) {
  try { const url = new URL(client.url); return url.origin === SCOPE_URL.origin && url.pathname.startsWith(SCOPE_URL.pathname); }
  catch (_) { return false; }
}
async function installCurrentShell(cache) {
  // Bypass the browser's HTTP cache during an update. A previous release can
  // otherwise be returned for a stable URL even though a new worker is being
  // installed. Validate every response before placing it in Cache Storage.
  for (const shellPath of SHELL_PATHS) {
    const url = absolute(shellPath);
    const response = await fetch(new Request(url, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin'
    }));
    if (!responseBelongsToScope(response, url)) {
      throw new Error(`The current release shell request failed or escaped its deployment scope: ${shellPath}`);
    }
    const file = relativePathFor(new URL(url));
    const valid = file === 'index.html'
      ? await responseHasCurrentPageIdentity(response, file)
      : await responseMatchesRelease(file, response);
    if (!valid) throw new Error(`The current release shell failed identity/integrity validation: ${shellPath}`);
    await cache.put(url, response.clone());
  }
  await installShellIsValid(cache);
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      await installCurrentShell(cache);
    } catch (error) {
      try { await caches.delete(CACHE_NAME); } catch (_) {}
      throw error;
    }
    // Wait for explicit visitor approval; do not interrupt active editors.
  })());
});
const DIAGNOSTIC_PRECACHE_PATHS = Object.freeze([
  'projects-core.js', 'projects-styles.css', 'health-check.js', 'daily-spark.js',
  'projects-category-operating-systems.js', 'projects-os-food-foundry.js', 'projects-os-aether.js', 'projects-category-strange-archives.js',
  'projects-category-web-experiments.js', 'projects-category-tiny-games.js',
  'projects-category-digital-art.js', 'projects-category-sound-motion.js',
  'projects-category-creative-tools.js', 'vocal-lexicon.js', 'vocal-lexicon-data.json', 'chroma-loom.html', 'doors98-v86-frame.html', 'dark-looper-app.js',
  'glitchyard-app.js', 'vanta-deck-app.js'
]);
function replyToMessage(event, data) {
  try { if (event.ports?.[0]) event.ports[0].postMessage(data); else event.source?.postMessage(data); } catch (_) {}
}
async function precacheCurrentReleaseAssets() {
  if (precachePromise) return precachePromise;
  precachePromise = (async () => {
  const cache = await caches.open(CACHE_NAME);
  const results = [];
  let cursor = 0;
  // Avoid three simultaneous multi-megabyte response clones/digests on low-RAM
  // phones. The browser still verifies every byte before it enters the cache;
  // this only controls how many independent downloads are in flight.
  const memoryGb = Number(self.navigator?.deviceMemory) || 0;
  const connection = self.navigator?.connection || null;
  const connectionType = String(connection?.effectiveType || '').toLowerCase();
  const limitedDevice = (memoryGb > 0 && memoryGb <= 2) || connection?.saveData || ['slow-2g', '2g'].includes(connectionType);
  const concurrency = limitedDevice ? 1 : 2;
  const worker = async () => {
    while (cursor < DIAGNOSTIC_PRECACHE_PATHS.length) {
      const file = DIAGNOSTIC_PRECACHE_PATHS[cursor++];
      const hash = EXPECTED_SHA256[file];
      if (!hash) { results.push({file,ok:false,error:'No SHA-256 release declaration exists.'}); continue; }
      const url = new URL(file, SCOPE_URL);
      url.searchParams.set('v', `sha256-${hash}`);
      try {
        const response = await fetch(new Request(url.href, {method:'GET', cache:'no-store', credentials:'same-origin'}));
        if (!responseBelongsToScope(response, url.href)) throw new Error('The asset request failed or redirected outside the current deployment scope.');
        const cachedResponse = await verifiedPrecacheResponse(file,response);
        if (!cachedResponse) throw new Error('Downloaded bytes exceeded the bounded precache budget or failed release identity/SHA-256 verification.');
        await cache.put(CACHEABLE_DOCUMENTS.has(file) ? absolute(file) : url.href, cachedResponse);
        results.push({file,ok:true,bytes:Number(cachedResponse.headers.get('content-length'))||null});
      } catch (error) { results.push({file,ok:false,error:String(error?.message||error).slice(0,220)}); }
    }
  };
  await Promise.all(Array.from({length:Math.min(concurrency, DIAGNOSTIC_PRECACHE_PATHS.length)}, () => worker()));
  results.sort((a,b)=>DIAGNOSTIC_PRECACHE_PATHS.indexOf(a.file)-DIAGNOSTIC_PRECACHE_PATHS.indexOf(b.file));
  return {type:'CURIOID_PRECACHE_RESULT',release:RELEASE_ID,ok:results.length===DIAGNOSTIC_PRECACHE_PATHS.length&&results.every(item=>item.ok),cachedCount:results.filter(item=>item.ok).length,expectedCount:DIAGNOSTIC_PRECACHE_PATHS.length,concurrency,results};
  })();
  try { return await precachePromise; } finally { precachePromise = null; }
}
self.addEventListener('message', event => {
  if (!safeScopedClient(event.source)) return;
  const type = event.data?.type;
  if (type === 'CURIOID_CLAIM_CONTROL') {
    event.waitUntil((async () => {
      try { await self.clients.claim(); replyToMessage(event,{type:'CURIOID_CONTROL_RESULT',release:RELEASE_ID,ok:true}); }
      catch (error) { replyToMessage(event,{type:'CURIOID_CONTROL_RESULT',release:RELEASE_ID,ok:false,error:String(error?.message||error)}); }
    })());
    return;
  }
  if (type === 'CURIOID_PRECACHE_CURRENT_RELEASE') {
    if (!precachePromise) {
      const clientId = String(event.source.id || '');
      const now = Date.now();
      const last = PRECACHE_LAST_REQUEST.get(clientId) || 0;
      if (now - last < 3000) { replyToMessage(event,{type:'CURIOID_PRECACHE_RESULT',release:RELEASE_ID,ok:false,cachedCount:0,expectedCount:DIAGNOSTIC_PRECACHE_PATHS.length,results:[],error:'A release precache was run recently. Wait a few seconds before retrying.'}); return; }
      PRECACHE_LAST_REQUEST.set(clientId,now);
      if (PRECACHE_LAST_REQUEST.size > 64) { for (const [id,at] of PRECACHE_LAST_REQUEST) if (now-at > 60000) PRECACHE_LAST_REQUEST.delete(id); while (PRECACHE_LAST_REQUEST.size > 64) { const oldest = PRECACHE_LAST_REQUEST.keys().next().value; if (oldest === undefined) break; PRECACHE_LAST_REQUEST.delete(oldest); } }
    }
    event.waitUntil((async () => {
      try { replyToMessage(event,await precacheCurrentReleaseAssets()); }
      catch (error) { replyToMessage(event,{type:'CURIOID_PRECACHE_RESULT',release:RELEASE_ID,ok:false,cachedCount:0,expectedCount:DIAGNOSTIC_PRECACHE_PATHS.length,results:[],error:String(error?.message||error).slice(0,220)}); }
    })());
    return;
  }
  if (type !== 'CURIOID_ACTIVATE_UPDATE') return;
  event.waitUntil((async () => {
    try {
      const clients = await self.clients.matchAll({type:'window', includeUncontrolled:true});
      const scoped = clients.filter(safeScopedClient);
      if (scoped.length > 1) { replyToMessage(event,{type:'CURIOID_UPDATE_BLOCKED',requestId:String(event.data?.requestId||''),scope:self.registration.scope,openTabs:scoped.length}); return; }
      await self.skipWaiting();
      replyToMessage(event,{type:'CURIOID_UPDATE_ACCEPTED',requestId:String(event.data?.requestId||''),scope:self.registration.scope,release:RELEASE_ID});
    } catch (_) { replyToMessage(event,{type:'CURIOID_UPDATE_BLOCKED',requestId:String(event.data?.requestId||''),scope:self.registration.scope,openTabs:null}); }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    let keys = [];
    try { keys = await caches.keys(); } catch (_) { await self.clients.claim(); return; }
    const deletions = [];
    for (const key of keys) {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) { deletions.push(caches.delete(key)); continue; }
      if (!LEGACY_CACHE_PATTERN.test(key)) continue;
      try {
        const legacy = await caches.open(key), entries = await legacy.keys();
        const belongs = entries.length > 0 && entries.every(entry => safeScopedClient({url:entry.url}));
        if (belongs) deletions.push(caches.delete(key));
      } catch (_) {}
    }
    await Promise.allSettled(deletions);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE_URL.origin || !url.pathname.startsWith(SCOPE_URL.pathname)) return;
  const relativePath = relativePathFor(url);
  if (relativePath === null) return;
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith((async () => {
      const key = relativePath || 'index.html';
      const cache = await openCacheSafely();
      try {
        // Request the current page from the host instead of trusting a stale
        // browser HTTP-cache entry. Some static hosts ignore the packaged
        // _headers rules; Cache Storage remains the separately validated
        // offline source below.
        const response = await fetch(request, { cache: 'no-store' });
        if (CACHEABLE_DOCUMENTS.has(key)) {
          // Never display or cache a different release/document, including one
          // served by an edge cache after the browser HTTP cache was bypassed.
          // CDN HTML rewriting remains supported when the identity markers and
          // pinned runtime URL survive the transformation.
          const responseInScope = responseBelongsToScope(response, request.url);
          const documentValid = responseInScope && await responseHasCurrentPageIdentity(response,key);
          if (!documentValid) {
            if (cache) {
              try {
                const exact = await cache.match(absolute(key), {ignoreSearch:true});
                if (exact?.ok && await responseHasCurrentPageIdentity(exact,key)) return exact;
              } catch (_) {}
            }
            return new Response('The host returned a CURIOID page from a different release or outside this deployment. Keep this tab open and publish the complete matching website files.', {
              status: 502,
              headers: {'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}
            });
          }
          if (cache) { try { await cache.put(absolute(key), response.clone()); } catch (_) {} }
        }
        return response;
      } catch (_) {
        if (cache) {
          try {
            const exact = await cache.match(absolute(key), {ignoreSearch:true});
            const documentValid = !CACHEABLE_DOCUMENTS.has(key) || await responseHasCurrentPageIdentity(exact,key);
            if (exact?.ok && documentValid) return exact;
            if (exact) await cache.delete(absolute(key));
            if (!key.includes('.') || key === 'index.html') {
              const shell = await cache.match(absolute('index.html'));
              if (shell && await responseHasCurrentPageIdentity(shell,'index.html')) return shell;
            }
          } catch (_) {}
        }
        return new Response('CURIOID is offline and this document has not been cached for the current release.', {status:503, headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
      }
    })());
    return;
  }
  if (!CACHEABLE.has(relativePath)) return;
  event.respondWith((async () => {
    const cache = await openCacheSafely();
    const requestedHash = url.searchParams.get('v') || '';
    const releaseHash = /^sha256-([a-f0-9]{64})$/i.exec(requestedHash);
    const releaseQuery = Boolean(releaseHash);
    const documentRequest = CACHEABLE_DOCUMENTS.has(relativePath);
    // Versioned HTML requests share the same identity-checked cache entry as
    // normal navigation. A query-string SHA-256 is not a valid HTML byte check
    // because edge/CDN transformations can legitimately change document bytes.
    const cacheKey = documentRequest ? absolute(relativePath) : (releaseQuery ? request : absolute(relativePath));
    const strict = STRICT_HASHED_ASSETS.has(relativePath);
    // A SHA-256 URL is part of the asset identity, not merely a cache-buster.
    // Reject a URL that claims a different release hash before reading or
    // populating any cache, even when the network is currently available.
    if (strict && releaseQuery && releaseHash[1].toLowerCase() !== EXPECTED_SHA256[relativePath]) {
      return new Response('This asset URL belongs to a different CURIOID release. Reload the current homepage and try again.', {
        status: 409,
        headers: {'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}
      });
    }
    const readCurrentDocumentCache = async () => {
      if (!cache || !documentRequest) return null;
      try {
        const cached = await cache.match(absolute(relativePath));
        if (cached?.ok && await responseHasCurrentPageIdentity(cached, relativePath)) return cached;
        if (cached) await cache.delete(absolute(relativePath));
      } catch (_) {}
      return null;
    };
    if (cache) {
      try {
        const hit = await cache.match(cacheKey, {ignoreSearch: !documentRequest && !releaseQuery});
        // Documents use their release marker, document identity and CSP contract.
        if (hit?.ok && documentRequest && await responseHasCurrentPageIdentity(hit, relativePath)) return hit;
        // Hashed non-document assets are verified once per worker lifetime.
        const verifiedKey = cacheKey.url || String(cacheKey);
        if (hit?.ok && !documentRequest && (!strict || VERIFIED_CACHE_KEYS.has(verifiedKey))) return hit;
        if (hit?.ok && !documentRequest && strict && await responseMatchesRelease(relativePath, hit)) {
          VERIFIED_CACHE_KEYS.add(verifiedKey);
          return hit;
        }
        if (hit) { await cache.delete(cacheKey); VERIFIED_CACHE_KEYS.delete(verifiedKey); }
      } catch (_) {}
    }
    try {
      // Strict assets are digest-pinned. Bypass an intermediary browser HTTP
      // cache so stale unversioned diagnostic requests cannot mask a deploy.
      const networkRequest = strict ? new Request(request, {cache:'no-store'}) : request;
      const response = await fetch(networkRequest);
      if (response?.ok && response.type === 'basic') {
        const valid = documentRequest
          ? await responseHasCurrentPageIdentity(response, relativePath)
          : !strict || await responseMatchesRelease(relativePath, response);
        if (!valid && strict && !documentRequest) return new Response('This CURIOID asset failed its release integrity check. Refresh after the matching deployment is available.', {status:502,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
        if (valid && cache) {
          try { await cache.put(cacheKey, response.clone()); if(strict)VERIFIED_CACHE_KEYS.add(cacheKey.url || String(cacheKey)); } catch (_) {}
        }
      } else if (documentRequest) {
        const cached = await readCurrentDocumentCache();
        if (cached) return cached;
      }
      return response;
    } catch (_) {
      if (documentRequest) {
        const cached = await readCurrentDocumentCache();
        if (cached) return cached;
      }
      return new Response('CURIOID is offline and this resource has not been cached for the current release.', {status:503, headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
    }
  })());
});
