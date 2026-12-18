/* CURIOID v0.1.624 offline shell. Exact release hashes for every cached deployment asset. */
'use strict';
const RELEASE_ID = 'v0.1.625';
const SCOPE_URL = new URL(self.registration.scope);
const CACHE_PREFIX = `curioid-shell:${encodeURIComponent(SCOPE_URL.pathname)}:`;
const CACHE_NAME = `${CACHE_PREFIX}${RELEASE_ID}`;
const LEGACY_CACHE_PATTERN = /^curioid-shell-v1\.\d+$/;
const EXPECTED_SHA256 = Object.freeze({
  "assets/curioid-ui-foundation.css": "b3f668e56043a18c1f3f9269d299ac04583a0bdc8ec0f623919bcd5b1981b656",
  "assets/curioid-page-content-fit.css": "1cbc52189b43bc1b55d1e6de997c1a7754b6409ac7c28982d0c65456060b8b9f",
  "assets/curioid-standalone-frame-guard.js": "bc14cd3aa07408ca2809911c2785fadea90d4fd4f4f8cd7673be7fc07a2a16d7",
  "assets/curioid-embedded-frame-bridge.js": "fe54b79398310eec69c4e323641667c559fa97793ff22cf4a37c6dcee9de4fbf",
  "apps/tools/applications-tools-bootstrap.js": "3c8bb6d09c2fb8dbf9333276831727ce629637153f1807f230d108d46271c47e",
  "runtime/services/curioid-anomaly-engine.js": "d4045a15cb37ddb826326439645aed714866f8d30844ab5a8c4599f9ff0b6524",
  "apps/creative/chroma-loom-app.js": "6fb3266318487be22c2830fb31c2545005d397c6145626c4fc2bc33e9e28e4f8",
  "apps/curioids/curioids-app.js": "78343da37597fce07b83f37b37f9d4ca6869d4494f297684f67418405986d813",
  "apps/curioids/curioids-meadow.webp": "7b0faeecdbe02488d07cc6d8876e555bb68385d5b58cf886ee962b130db93090",
  "apps/audio/music-audio-bootstrap.js": "2c42a9dfe93fb8f60c7ba92d40aa249293c70885d84e32e3efe53fc0a78c6237",
  "applications-tools-apps.html": "8313b1db90e20ae2b1a3c8a7f5bdc19fd506cbb0cc736786706f65837e9ada08",
  "chroma-loom.html": "483d8836b1615e01051ba7578bd46e3521e45e8ffd2547c951752938f9410a76",
  "curioid-icon-192.png": "32799afd1249c7fdeac1ce46bc12f09a2dcbf9ed4fb104cd80664be64a99c887",
  "curioid-icon-512.png": "f5d307fcb59d1460bde3255c54ed57c281fd8e39cbbd82450250c6771a109086",
  "apps/tools/visitor-toolbox.css": "2adb5e144a513b6a973b489603aed34c486a0743b150535d08228518cb76dd24",
  "apps/tools/visitor-toolbox.js": "b4089a23c821a5fe42c3e1361ddb3942025f63d502b0a9b4e7132d503897fa9e",
  "curioid-icon.svg": "d2a0e03abcf6fa43325036af29ff2762c8af2ed039082687e76ef9059f1cfd78",
  "runtime/services/curioid-local-data-backup.js": "c662153a3b11bc5b42654c4075274cb1e90128d55bf5a940f878115935dbab95",
  "curioids.html": "244e24ce99385d485803c3629bf58d6475c8c9f86fb320084cc2e1e386fa7cc8",
  "apps/daily-spark/daily-spark.js": "5c2da00ced4b4dc81e10079026ac1087a48a41c4c14a26d6a3c1897aab37a536",
  "doors98-v86-frame.html": "db8665ff4a4c46d8cf97bb65e6a3b6b0a12db505150f21204a0b82530a9bbfa2",
  "apps/duo/duo-game-search-index.js": "89b0e2a62bd9b7bcf562f58266e133b93ad1ad6c216c4a610a81c45a32081cf2",
  "apps/duo/duo-wave-a-games.js": "827ca1a37427f0f9dacfa76beb2c482d0181e88748a88438f23b69ff0318101c",
  "apps/duo/duo-gin-rummy.js": "771d4717a309f12c29e1caaa6239fcc6f009a271eb0625d4d47a9e5b3db61ed9",
  "apps/duo/duo-liars-dice.js": "2716f1d019fbf4394b4fbd616d5987dc596ce2552d55f4a0a57e90ba42b6f453",
  "apps/duo/duo-speed.js": "91a6110df383a5eb488e575c9ada55c9a403213d1b2ec08cd358d9e22390b58c",
  "apps/duo/duo-cribbage.js": "d7b55e8fe997d349c1fbfd3c363186ca13dcd3671344c4048180c0d82e76a9c4",
  "apps/duo/duo-cuttle.js": "6017863a7af211cf91beb0170bb6447a37cc13c9ec758d6f3ff1643bda50d626",
  "apps/duo/duo-schnapsen.js": "a6f6c9924a861b959caacdc98562df41071c24d9839335a19e6cb8b155ad8763",
  "apps/duo/duo-word-games.js": "0f1a84eedadae794a700ee029ab1a8c7d6cf328dd011064f67b9af22e50d8641",
  "apps/duo/duo-peer-auth.js": "38fb9682e2fa039ceabfaf3d7b0ebb0459442cd0ad24c4edd4b78f97d1189949",
  "apps/duo/duo-peer-transport.js": "a88b25440c661135074403e691ef423e7112ee7b78f61c4b4f4b03877483f146",
  "apps/duo/duo-property-rush.js": "4a59bb2ea2b65857c2fda0d51bdd3d812a1724142495ce281024c91d56d97e2f",
  "apps/duo/duo-german-whist.js": "e8bef0478a8a453a0ce4cba54822bb78fecffd5542c1187e1c2a2f2acc0aeefd",
  "apps/duo/duo-game-rules.js": "d4897fc7228d8ee2b9d9522c415fe74a76e99fcd99bea22621bdda3abf3e0c3c",
  "duo.html": "fcd2d88b0ef71bae75bd2fd6e77fdbd64b890a7c1399a355f10022aa7c022cce",
  "apps/audio/dark-looper-app.js": "68a85e7f2a6e6636e1038d10dd8d895246227d4abd30c819fba68d766dc44370",
  "apps/creative/glitchyard-app.js": "748e982020acac0ab336005f4af2792263f4f48a1717ac92a7ed3bf49d396f35",
  "runtime/diagnostics/health-check.js": "86b98cac7ce6808754b5cd2bc260b185277fb98727c3ed36605176720cdf4a50",
  "index.html": "96f097c0980dc1d7c04d349becbe65ed44807d47eece6e6b80e373a35456b38b",
  "manifest.webmanifest": "0d2cc826918459a57c2aa25bb1452928120767bc321c4bcacd317b98eacfde14",
  "music-audio-apps.html": "3ee2f5f0a29e1ab59a432457e5f04ebc5f382a4bf1d70a8d6448146030714856",
  "runtime/projects/categories/projects-category-creative-tools.js": "bb2df49ef2577a7b9f0525585bb3f6e74aff45c3ea24936d23a2644c23ccd39f",
  "runtime/projects/categories/projects-category-digital-art.js": "cbfe5c6299e92b7b605fcfad16d7834794dcb18e791bcf5b0b4ff6200d84554a",
  "runtime/projects/categories/projects-category-operating-systems.js": "9c5ed9a232cb8e990431bec2033d1889673a3a2ee484b51d8970ab4125d2a8be",
  "runtime/projects/os/projects-os-food-foundry.js": "80687e14de8493085657f68624c2111c59872cac88e1b355272a6d5e74f75784",
  "runtime/projects/os/projects-os-food-foundry-expedition-engine.js": "081e04524b9fe90e20ccc1c7bf1b592f988b506a5a493e8b545cb1034669b7ce",
  "runtime/projects/os/projects-os-aether.js": "7bde161dce5c27d247d4368e435e8abe08ea9ee92e9c28ac8350ff5da50a4315",
  "runtime/projects/os/projects-os-umbra.js": "22ab7c627ec3b1ef9d5aaa3aa0032208fa14723bd621adbe683cd6dfbaff282a",
  "runtime/projects/os/projects-os-echonoise.js": "522479404d36f0bf0a18b6ec572e9a12f94149e09868c7130b5d3494a86a7da3",
  "runtime/projects/categories/projects-category-sound-motion.js": "fdc181f250db240be5890788bb4305cdfb4d559463f33b9384b4db1e03353dca",
  "runtime/projects/categories/projects-category-strange-archives.js": "c46694a55836a7464e63aa81d49c17697652a288864f1eb084391bc8d1663f6b",
  "runtime/projects/categories/projects-category-tiny-games.js": "1bee0d778891fd78a7f88ff23016600de870fa48781d95536f41100343657c74",
  "runtime/projects/categories/projects-category-web-experiments.js": "98dd5e5fef317e039a977461d959480bf4cbec63625c5896740abc0e292257dc",
  "runtime/projects/projects-core.js": "0001e02b2739331c064859404473712dd3c93c6ff6adc460f15f0d5fed33b4d6",
  "runtime/projects/projects-styles.css": "cebf56b5c02b3b1ac72a0c5045e628db6750da31309ec1b8ffecfbe6bd321ed8",
  "robots.txt": "23877fe9514ab6e1c28495d254d75a56a96b79b0cf1e313102e0a74536c922d4",
  "apps/spark-palace/spark-palace-run-adapters.js": "c297ff5fd1d3e505eeefea8fc186f7e42150d4ded88681187bcd4749bcf65855",
  "spark-palace.html": "dd15c3403f0aab7521f8b524716e30b88f1186e63e26212050a7917777a2b721",
  "runtime/services/spark-wallet.js": "b928b0d8f6730d165862696f91162328de3219b896bc1ec785f21274a9fdf040",
  "runtime/site-runtime-current.js": "e66a62eba27a24edf9b8ee6a9ddfcfdbcc8fb3bb2897185306af31a4b65f9362",
  "sitemap.xml": "e586a0934042fce032f1767c619898fb5814770b0d5f8e6eab4c1b58a05e7794",
  "social-preview.png": "562537c5503eda0ce9958e11fad368fddc93a16475d49695e201df0d6b2f9809",
  "apps/creative/vanta-deck-app.js": "725a043c75332b94187a0aeea7cb6ab1c5ccc8e97e36f9733dde4bfa0c189cf2",
  "data/audio/vocal-lexicon-data.json": "0a9c758a0ca06a83ca318d8bb38e8703518a5a4b705a449be45be0914bfeb5ee",
  "apps/audio/vocal-lexicon.js": "db9d1122af1a3f47a106e03592703600b6f8a139a0252b9487abfba103ee9af8",
  "espen-pro.html": "8f3578fecfdcadb9a4f4f2b34519637ac6c842753ac0271d89ab5d2d01ac0db1",
  "apps/video/espen-pro.css": "35338f9b2989ab99a32803330dee20dc6912065bf029089509bbfb6f83cce927",
  "apps/video/espen-pro-engine.js": "2e1c5f3705fdac27d756db59c13ad980c188529058278da1825668a8124f0cd4",
  "apps/video/espen-pro-app.js": "4976494f98532ca924579381c130467b7db3dd8e29ee2185705a5874eae3d91a",
});
const RUNTIME_PATH = 'runtime/site-runtime-current.js';
const RUNTIME_HASH = EXPECTED_SHA256[RUNTIME_PATH];
const SHELL_PATHS = [
  'index.html',
  `${RUNTIME_PATH}?v=sha256-${RUNTIME_HASH}`,
  'apps/duo/duo-game-search-index.js',
  'manifest.webmanifest',
  'curioid-icon.svg',
  'curioid-icon-192.png',
  'curioid-icon-512.png',
  'apps/daily-spark/daily-spark.js',
  'runtime/services/spark-wallet.js',
  'runtime/services/curioid-local-data-backup.js',
  'runtime/services/curioid-anomaly-engine.js',
  'apps/tools/visitor-toolbox.css?v=sha256-2adb5e144a513b6a973b489603aed34c486a0743b150535d08228518cb76dd24',
  'apps/tools/visitor-toolbox.js?v=sha256-b4089a23c821a5fe42c3e1361ddb3942025f63d502b0a9b4e7132d503897fa9e',
];
const ON_DEMAND_CACHEABLE = new Set([
  'assets/curioid-ui-foundation.css', 'assets/curioid-page-content-fit.css', 'assets/curioid-standalone-frame-guard.js', 'assets/curioid-embedded-frame-bridge.js',
  'apps/tools/visitor-toolbox.js', 'apps/tools/visitor-toolbox.css', 'runtime/projects/projects-core.js', 'runtime/projects/categories/projects-category-operating-systems.js', 'runtime/projects/os/projects-os-food-foundry.js', 'runtime/projects/os/projects-os-food-foundry-expedition-engine.js', 'runtime/projects/os/projects-os-aether.js', 'runtime/projects/os/projects-os-umbra.js', 'runtime/projects/os/projects-os-echonoise.js', 'runtime/projects/categories/projects-category-strange-archives.js',
  'runtime/projects/categories/projects-category-web-experiments.js', 'runtime/projects/categories/projects-category-tiny-games.js', 'runtime/projects/categories/projects-category-digital-art.js',
  'runtime/projects/categories/projects-category-sound-motion.js', 'runtime/projects/categories/projects-category-creative-tools.js', 'runtime/projects/projects-styles.css',
  'runtime/diagnostics/health-check.js', 'apps/duo/duo-game-search-index.js', 'music-audio-apps.html', 'applications-tools-apps.html', 'apps/audio/vocal-lexicon.js', 'data/audio/vocal-lexicon-data.json',
  'curioids.html', 'duo.html', 'apps/duo/duo-game-rules.js', 'apps/duo/duo-wave-a-games.js', 'apps/duo/duo-gin-rummy.js', 'apps/duo/duo-liars-dice.js', 'apps/duo/duo-speed.js', 'apps/duo/duo-cribbage.js', 'apps/duo/duo-cuttle.js', 'apps/duo/duo-schnapsen.js', 'apps/duo/duo-german-whist.js', 'apps/duo/duo-word-games.js', 'apps/duo/duo-peer-auth.js', 'apps/duo/duo-peer-transport.js', 'apps/duo/duo-property-rush.js', 'apps/duo/duo-game-search-index.js', 'spark-palace.html', 'apps/spark-palace/spark-palace-run-adapters.js', 'apps/daily-spark/daily-spark.js', 'doors98-v86-frame.html', 'robots.txt', 'sitemap.xml', 'social-preview.png', 'chroma-loom.html', 'apps/audio/dark-looper-app.js', 'apps/creative/glitchyard-app.js', 'apps/creative/vanta-deck-app.js', 'apps/curioids/curioids-app.js', 'apps/curioids/curioids-meadow.webp', 'apps/creative/chroma-loom-app.js', 'apps/audio/music-audio-bootstrap.js', 'apps/tools/applications-tools-bootstrap.js', 'espen-pro.html', 'apps/video/espen-pro.css', 'apps/video/espen-pro-engine.js', 'apps/video/espen-pro-app.js'
]);
const CACHEABLE_DOCUMENTS = new Set(['index.html', 'spark-palace.html', 'curioids.html', 'music-audio-apps.html', 'applications-tools-apps.html', 'chroma-loom.html', 'doors98-v86-frame.html', 'duo.html', 'espen-pro.html']);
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
  if (!expected || !self.crypto?.subtle || !response?.ok || typeof response.clone !== 'function' || !response.body?.getReader) return false;
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > MAX_DIAGNOSTIC_ASSET_BYTES) return false;
  let reader;
  const chunks = [];
  let total = 0;
  try {
    reader = response.clone().body.getReader();
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const chunk = part.value instanceof Uint8Array ? part.value : new Uint8Array(part.value);
      total += chunk.byteLength;
      if (total > MAX_DIAGNOSTIC_ASSET_BYTES) {
        try { await reader.cancel('Asset exceeded the bounded release verification size.'); } catch (_) {}
        return false;
      }
      chunks.push(chunk);
    }
  } catch (_) {
    try { await reader?.cancel('Release verification stream failed.'); } catch (_) {}
    return false;
  } finally { try { reader?.releaseLock(); } catch (_) {} }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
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
  const runtimeMatches = path !== 'index.html' || html.includes('runtime/site-runtime-current.js?v=sha256-' + RUNTIME_HASH);
  return marker && documentMarker && hasPolicy && runtimeMatches;
}
async function responseHasCurrentPageIdentity(response, path = 'index.html') {
  if (!response?.ok || typeof response.clone !== 'function' || typeof path !== 'string' || !CACHEABLE_DOCUMENTS.has(path) || !response.body?.getReader) return false;
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > MAX_DIAGNOSTIC_ASSET_BYTES) return false;
  let reader;
  const chunks = [];
  let total = 0;
  try {
    reader = response.clone().body.getReader();
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      const chunk = part.value instanceof Uint8Array ? part.value : new Uint8Array(part.value);
      total += chunk.byteLength;
      if (total > MAX_DIAGNOSTIC_ASSET_BYTES) {
        try { await reader.cancel('HTML identity response exceeded the bounded page size.'); } catch (_) {}
        return false;
      }
      chunks.push(chunk);
    }
  } catch (_) {
    try { await reader?.cancel('HTML identity stream failed.'); } catch (_) {}
    return false;
  } finally { try { reader?.releaseLock(); } catch (_) {} }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return textHasCurrentPageIdentity(new TextDecoder().decode(bytes), path); }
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
  // The byte stream is decoded by Fetch. Do not copy transfer metadata that
  // may describe the compressed wire representation onto the rebuilt body.
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.delete('transfer-encoding');
  return new Response(bytes, {status:response.status,statusText:response.statusText,headers});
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
  'assets/curioid-ui-foundation.css', 'assets/curioid-page-content-fit.css', 'assets/curioid-standalone-frame-guard.js', 'assets/curioid-embedded-frame-bridge.js',
  'runtime/projects/projects-core.js', 'runtime/projects/projects-styles.css', 'runtime/diagnostics/health-check.js', 'apps/daily-spark/daily-spark.js', 'runtime/services/spark-wallet.js', 'runtime/services/curioid-local-data-backup.js', 'spark-palace.html', 'apps/spark-palace/spark-palace-run-adapters.js',
  'runtime/projects/categories/projects-category-operating-systems.js', 'runtime/projects/os/projects-os-food-foundry.js', 'runtime/projects/os/projects-os-food-foundry-expedition-engine.js', 'runtime/projects/os/projects-os-aether.js', 'runtime/projects/os/projects-os-umbra.js', 'runtime/projects/categories/projects-category-strange-archives.js',
  'runtime/projects/categories/projects-category-web-experiments.js', 'runtime/projects/categories/projects-category-tiny-games.js',
  'runtime/projects/categories/projects-category-digital-art.js', 'runtime/projects/categories/projects-category-sound-motion.js',
  'runtime/services/curioid-anomaly-engine.js',
  'runtime/projects/categories/projects-category-creative-tools.js', 'apps/audio/vocal-lexicon.js', 'data/audio/vocal-lexicon-data.json', 'chroma-loom.html', 'doors98-v86-frame.html', 'apps/audio/dark-looper-app.js',
  'apps/creative/glitchyard-app.js', 'apps/creative/vanta-deck-app.js', 'curioids.html', 'apps/curioids/curioids-app.js', 'apps/curioids/curioids-meadow.webp', 'duo.html', 'apps/duo/duo-game-rules.js', 'apps/duo/duo-wave-a-games.js', 'apps/duo/duo-gin-rummy.js', 'apps/duo/duo-liars-dice.js', 'apps/duo/duo-speed.js', 'apps/duo/duo-cribbage.js', 'apps/duo/duo-cuttle.js', 'apps/duo/duo-schnapsen.js', 'apps/duo/duo-german-whist.js', 'apps/duo/duo-word-games.js', 'apps/duo/duo-game-search-index.js',
  'apps/tools/visitor-toolbox.css', 'apps/tools/visitor-toolbox.js', 'espen-pro.html', 'apps/video/espen-pro.css', 'apps/video/espen-pro-engine.js', 'apps/video/espen-pro-app.js',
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
  if (type === 'CURIOID_GET_RELEASE') {
    replyToMessage(event,{type:'CURIOID_RELEASE_INFO',release:RELEASE_ID});
    return;
  }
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