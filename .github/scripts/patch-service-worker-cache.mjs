#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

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
if (!source.includes(cacheAssetMarker)) {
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
    '  const url = new URL(asset, self.location.origin);',
    "  const request = new Request(url.href, { cache: 'no-store' });",
    '  const response = await fetch(request);',
    "  if (!response || !response.ok || response.type !== 'basic') {",
    "    throw new Error('Shell asset response is not a same-origin success: ' + url.pathname + ' (' + (response?.status || 'no response') + ').');",
    '  }',
    "  const policy = String(response.headers.get('Cache-Control') || '').toLowerCase();",
    "  if (/(?:^|,)\\\\s*(?:private|no-store)\\\\b/.test(policy) || String(response.headers.get('Vary') || '').trim() === '*') {",
    "    throw new Error('Shell asset response is prohibited from safe caching: ' + url.pathname);",
    '  }',
    '  const bodyBytes = await response.clone().arrayBuffer();',
    '  if (!bodyBytes.byteLength || bodyBytes.byteLength > MAX_CACHE_RESPONSE_BYTES) {',
    "    throw new Error('Shell asset body is empty or exceeds the cache size limit: ' + url.pathname + ' (' + bodyBytes.byteLength + ' bytes).');",
    '  }',
    '  await cache.put(request, response.clone());',
    '}',
    '',
  ].join('\\n');
  source = source.slice(0, start) + safeHelper + source.slice(end);
}
if (!source.includes(cacheAssetMarker) || !source.includes(cacheName) || source.includes(oldBranch)) {
  throw new Error('Service worker release and offline-cache verification failed.');
}
fs.writeFileSync(workerPath, source, 'utf8');
console.log('Service worker repaired for ' + version + ': unique release cache ' + cacheName + '; unversioned scripts use network-first fallback and the offline shell pre-cache validates measured body bytes when Content-Length is absent.');
