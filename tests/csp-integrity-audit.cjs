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

const worker = fs.readFileSync('service-worker-current.js','utf8');
const footerRelease = index.match(/<small class="site-version">(v1\.\d+)<\/small>/)?.[1];
const pageRelease = index.match(/<meta name="curioid-release" content="(v1\.\d+)"/)?.[1];
const workerRelease = worker.match(/const RELEASE_ID = '(v1\.\d+)';/)?.[1];
assert.ok(footerRelease, 'Homepage footer release marker is missing.');
assert.equal(pageRelease, footerRelease, 'Homepage meta release and footer release differ.');
assert.equal(workerRelease, footerRelease, 'Service-worker release and homepage footer release differ.');
assert.ok(runtime.includes('function readCurioidFooterRelease()'), 'Runtime release reader is missing.');
assert.ok(runtime.includes("document.querySelector('.site-footer .site-version')"), 'Runtime does not read the footer-owned release.');
assert.doesNotMatch(runtime, /v1\.\d{2,}/, 'Runtime contains a hard-coded CURIOID release number.');

const health = fs.readFileSync('health-check.js','utf8');
assert.ok(health.includes('const EXPECTED_RELEASE = (() => {'), 'Health Check release must be computed dynamically.');
assert.ok(health.includes("document.querySelector('.site-footer .site-version')"), 'Health Check must derive its expected release from the main footer.');
assert.ok(health.includes('if (!/^v1\\.\\d+$/.test(release))'), 'Health Check must validate the footer release format.');
const runtimeHash = runtime.match(/const HEALTH_MODULE_HASH = '([a-f0-9]{64})'/)?.[1];
const runtimeSri = runtime.match(/const HEALTH_MODULE_SRI = '(sha384-[^']+)'/)?.[1];
assert.equal(runtimeHash, crypto.createHash('sha256').update(health).digest('hex'), 'Health Check SHA-256 loader pin is stale.');
assert.equal(runtimeSri, 'sha384-' + crypto.createHash('sha384').update(health).digest('base64'), 'Health Check SHA-384 loader pin is stale.');

// Visible product copy is CURIOID-native; internal IDs and storage keys intentionally remain unchanged.
const osCategory = fs.readFileSync('projects-category-operating-systems.js','utf8');
assert.match(osCategory, /<iframe title="Visions Shaper Deluxe creative studio inside CURIOID"[^>]*data-curioid-embedded-frame[^>]*data-dreamforger-frame>/, 'The fixed first-party Visions Shaper frame must use CURIOID’s explicit trusted-frame contract.');
const curioidsArena = fs.readFileSync('curioids.html','utf8');
assert.ok(curioidsArena.indexOf('let stateStorageReadOnly = false;') < curioidsArena.indexOf('let state = loadState();'),
  'Curioids arena storage guards must initialize before the first loadState call.');
const studioHtml = fs.readFileSync('dreamforger/index.html','utf8');
assert.doesNotMatch(studioHtml, /DREAMFORGER|KNIGHTMARE/i, 'Obsolete studio branding remains visible in the studio page.');
assert.match(studioHtml, /VISIONS<span> SHAPER DELUXE<\/span>/, 'The embedded studio brand is missing.');
const engine = fs.readFileSync('dreamforger/engine.mjs','utf8');
assert.doesNotMatch(engine, /DREAMFORGER\s*\//, 'Generated artwork still carries the obsolete product watermark.');
const studioApp = fs.readFileSync('dreamforger/app.js','utf8');
assert.doesNotMatch(studioApp, /KNIGHTMARE FIELD DOSSIER|dreamforge-archive\.dreamforge|dreamforger-raw-recovery\.json|dreamforger-studio-workspace-backup\.json|dreamforger-project'\)\}\.dreamforge-project\.json/i, 'A visible studio heading or exported file still uses the obsolete product label.');
const integration = fs.readFileSync('dreamforger/os-integration.mjs','utf8');
assert.doesNotMatch(integration, /name:'DREAMFORGER'|creator:'KNIGHTMARE'|DREAMFORGER Project|DREAMFORGER Reference & Project Adapter|DREAMFORGER is not connected|select DREAMFORGER|DREAMFORGER · /, 'A native adapter name, Exchange prompt or artifact title still exposes the old brand.');
assert.doesNotMatch(runtime, /DREAMFORGER is a project-centred|DREAMFORGER Native Adapter/, 'A runtime-facing description or adapter name still exposes the old brand.');

console.log('CSP, release and branding audit passed: inline executable scripts authorized; footer, worker and dynamic Health Check agree; visible creative-studio copy is CURIOID-native.');
