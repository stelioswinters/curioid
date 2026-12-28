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
const cacheMatches = source.match(cacheNamePattern) || [];
if (cacheMatches.length !== 1) throw new Error('Expected exactly one generated service-worker cache name; found ' + cacheMatches.length + '.');
if (source.includes(marker)) {
  if (!source.includes(cacheName) || !source.includes(newBranch)) throw new Error('Existing network-first patch does not match the current release.');
  console.log('Service worker cache policy already matches release ' + version + '.');
  process.exit(0);
}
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
source = source.replace(cacheNamePattern, "const CACHE_NAME = '" + cacheName + "';");
if (!source.includes(marker) || !source.includes(newBranch) || !source.includes(cacheName)) throw new Error('Service-worker cache repair failed its post-write assertions.');
if (source.includes(oldBranch)) throw new Error('Legacy unversioned cache-first branch remains.');
fs.writeFileSync(workerPath, source, 'utf8');
console.log('Service worker repaired for ' + version + ': unique release cache ' + cacheName + '; unversioned scripts use network-first with offline cache fallback.');
