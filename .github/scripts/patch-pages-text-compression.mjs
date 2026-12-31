#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const headersPath = path.join(dist, '_headers');
if (!fs.existsSync(headersPath)) throw new Error('Production Pages _headers file is missing.');
const original = fs.readFileSync(headersPath, 'utf8');
const lines = original.replace(/\r\n/g, '\n').split('\n');
let activePattern = '';
let rootCacheControlCount = 0;
let removedCount = 0;

for (let index = 0; index < lines.length; index += 1) {
  const line = lines[index];
  if (!line.trim() || line.trimStart().startsWith('#')) continue;
  if (!/^\s/.test(line)) {
    activePattern = line.trim();
    continue;
  }
  if (activePattern !== '/*' && activePattern !== '/') continue;
  const match = line.match(/^(\s*Cache-Control\s*:\s*)(.+)$/i);
  if (!match) continue;
  if (activePattern === '/*') {
    rootCacheControlCount += 1;
    if (rootCacheControlCount > 2) throw new Error('Unexpected duplicate global Cache-Control entries.');
  }
  const directives = match[2].split(',').map(value => value.trim()).filter(Boolean);
  const retained = directives.filter(value => value.toLowerCase() !== 'no-transform');
  removedCount += directives.length - retained.length;
  if (!retained.length) throw new Error('Removing no-transform would leave an empty global Cache-Control policy.');
  lines[index] = match[1] + retained.join(', ');
}

if (!rootCacheControlCount) throw new Error('Global /* Cache-Control header was not found.');
const updated = lines.join('\n');
fs.writeFileSync(headersPath, updated, 'utf8');

const verify = fs.readFileSync(headersPath, 'utf8').replace(/\r\n/g, '\n').split('\n');
activePattern = '';
let verifiedRootCacheControls = 0;
let verifiedHomepageCacheControls = 0;
let serviceWorkerNoStore = false;
for (const line of verify) {
  if (!line.trim() || line.trimStart().startsWith('#')) continue;
  if (!/^\s/.test(line)) {
    activePattern = line.trim();
    continue;
  }
  const match = line.match(/^\s*Cache-Control\s*:\s*(.+)$/i);
  if (!match) continue;
  if (activePattern === '/*' || activePattern === '/') {
    if (activePattern === '/*') verifiedRootCacheControls += 1;
    if (activePattern === '/') verifiedHomepageCacheControls += 1;
    if (/(?:^|,)\s*no-transform\s*(?:,|$)/i.test(match[1])) {
      throw new Error('Homepage/global Cache-Control still contains no-transform on ' + activePattern + '.');
    }
  }
  if (/service-worker-current\.js$/i.test(activePattern)) {
    serviceWorkerNoStore = /(?:^|,)\s*no-store\s*(?:,|$)/i.test(match[1]);
  }
}
if (!verifiedRootCacheControls) throw new Error('Global Cache-Control verification found no root rule.');
if (!verifiedHomepageCacheControls) throw new Error('Homepage exact-route Cache-Control verification found no / rule.');
if (!serviceWorkerNoStore) throw new Error('The service worker no-store policy was not preserved.');
console.log('Edge compression policy verified: removed ' + removedCount +
  ' homepage/global no-transform directive(s); retained no-cache/must-revalidate and the service-worker no-store rule.');
