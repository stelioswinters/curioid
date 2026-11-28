'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const htmlFiles = fs.readdirSync('.').filter(file => file.endsWith('.html'));
assert.ok(htmlFiles.includes('index.html'), 'Homepage is missing.');
const digest = value => crypto.createHash('sha256').update(value, 'utf8').digest('base64');
let checkedScripts = 0;
for (const file of htmlFiles) {
  const source = fs.readFileSync(file, 'utf8');
  const meta = source.match(/<meta\b(?=[^>]*http-equiv="Content-Security-Policy")[^>]*>/i)?.[0];
  if (!meta) continue;
  const policy = meta.match(/\bcontent="([^"]*)"/i)?.[1];
  assert.ok(policy, `${file} has a CSP meta tag without content.`);
  const scriptSrc = policy.match(/(?:^|;)\s*script-src\s+([^;]+)/i)?.[1] || '';
  const allowed = new Set([...scriptSrc.matchAll(/'sha256-([^']+)'/g)].map(match => match[1]));
  for (const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = match[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = attrs.match(/\btype="([^"]+)"/i)?.[1]?.toLowerCase() || '';
    if (type && !['module','text/javascript','application/javascript','text/ecmascript','application/ecmascript'].includes(type)) continue;
    const expected = digest(match[2]);
    assert.ok(allowed.has(expected), `${file} inline script hash is missing from script-src: sha256-${expected}`);
    checkedScripts++;
  }
}

// Verify the srcdoc bootstrap hash used by Sandbox OS is retained in the parent CSP.
const core = fs.readFileSync('projects-core.js', 'utf8');
const frame = core.match(/frameScript=`([\s\S]*?)`;if\(!globalThis\.crypto/);
assert.ok(frame, 'Sandbox frame bootstrap template could not be located.');
const sandboxHash = digest(frame[1]);
const index = fs.readFileSync('index.html', 'utf8');
const indexMeta = index.match(/<meta\b(?=[^>]*http-equiv="Content-Security-Policy")[^>]*>/i)?.[0] || '';
const indexPolicy = indexMeta.match(/\bcontent="([^"]*)"/i)?.[1] || '';
assert.ok(indexPolicy.includes(`'sha256-${sandboxHash}'`), 'Homepage CSP does not authorize the exact Sandbox srcdoc bootstrap bytes.');

const runtime = fs.readFileSync('site-runtime-current.js','utf8');
assert.match(runtime, /"dreamforger": \{ title: "Visions Shaper Deluxe"/, 'DREAMFORGER catalogue title was not renamed.');
assert.match(runtime, /Object\.freeze\(\{ id: 'dreamforger', name: 'Visions Shaper Deluxe'/, 'DREAMFORGER universe-list title was not renamed.');
assert.match(runtime, /"umbra-os": \{ title: "Sovereign Photographic Editor"/, 'UMBRA catchphrase is missing from the project title.');
assert.match(runtime, /Object\.freeze\(\{ id: 'umbra-os', name: 'Sovereign Photographic Editor'/, 'UMBRA universe-list title still contains the studio brand.');
assert.match(runtime, /"aether-os": \{ title: "Cognitive Field"/, 'AETHER catchphrase is missing from the project title.');
assert.match(runtime, /Object\.freeze\(\{ id: 'aether-os', name: 'Cognitive Field'/, 'AETHER universe-list title still contains the old brand phrase.');
assert.doesNotMatch(runtime, /Object\.freeze\(\{ id: 'umbra-os', name: 'Umbra Studio|Object\.freeze\(\{ id: 'aether-os', name: 'Aether \/ Cognitive Field|Object\.freeze\(\{ id: 'dreamforger', name: 'DREAMFORGER'/,
  'Old branded OS catalogue names remain in the project listing.');

console.log(`CSP/catalogue/release audit passed: ${checkedScripts} inline executable scripts authorized; Sandbox srcdoc hash matches; project-list names and Health Check release/SRI are aligned.`);

const worker = fs.readFileSync('service-worker-current.js','utf8');
const workerRelease = worker.match(/const RELEASE_ID = '(v1\.\d+)';/)?.[1];
const health = fs.readFileSync('health-check.js','utf8');
const healthRelease = health.match(/const EXPECTED_RELEASE = '(v1\.\d+)';/)?.[1];
const healthCommentRelease = health.match(/^\/\* CURIOID (v1\.\d+) lazy Health Check module/m)?.[1];
assert.ok(workerRelease, 'Service-worker release marker is missing.');
assert.equal(healthRelease, workerRelease, 'Health Check EXPECTED_RELEASE does not match the service worker.');
assert.equal(healthCommentRelease, workerRelease, 'Health Check module header release does not match the service worker.');
const runtimeHash = runtime.match(/const HEALTH_MODULE_HASH = '([a-f0-9]{64})'/)?.[1];
const runtimeSri = runtime.match(/const HEALTH_MODULE_SRI = '(sha384-[^']+)'/)?.[1];
assert.equal(runtimeHash, crypto.createHash('sha256').update(health).digest('hex'), 'Health Check SHA-256 loader pin is stale.');
assert.equal(runtimeSri, 'sha384-' + crypto.createHash('sha384').update(health).digest('base64'), 'Health Check SHA-384 loader pin is stale.');
