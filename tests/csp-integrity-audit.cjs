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
assert.match(runtime, /"dreamforger": \{ title: "DREAMFORGER"/, 'DREAMFORGER catalogue title was not restored.');
assert.match(runtime, /Object\.freeze\(\{ id: 'dreamforger', name: 'DREAMFORGER'/, 'DREAMFORGER universe-list title was not restored.');
assert.match(runtime, /"umbra-os": \{ title: "Sovereign Photographic Editor"/, 'UMBRA catchphrase is missing from the project title.');
assert.match(runtime, /Object\.freeze\(\{ id: 'umbra-os', name: 'Sovereign Photographic Editor'/, 'UMBRA universe-list title still contains the studio brand.');
assert.match(runtime, /"aether-os": \{ title: "Cognitive Field"/, 'AETHER catchphrase is missing from the project title.');
assert.match(runtime, /Object\.freeze\(\{ id: 'aether-os', name: 'Cognitive Field'/, 'AETHER universe-list title still contains the old brand phrase.');
assert.doesNotMatch(runtime, /Object\.freeze\(\{ id: 'umbra-os', name: 'Umbra Studio|Object\.freeze\(\{ id: 'aether-os', name: 'Aether \/ Cognitive Field|Object\.freeze\(\{ id: 'dreamforger', name: 'Visions Shaper Deluxe'/,
  'Legacy branded OS catalogue names remain in the project listing.');

const worker = fs.readFileSync('service-worker-current.js','utf8');
const footerRelease = index.match(/<small class="site-version">(v1\.\d+)<\/small>/)?.[1];
const pageRelease = index.match(/<meta name="curioid-release" content="(v1\.\d+)"/)?.[1];
const workerRelease = worker.match(/const RELEASE_ID = '(v1\.\d+)';/)?.[1];
assert.ok(footerRelease, 'Homepage footer release marker is missing.');
assert.equal(pageRelease, footerRelease, 'Homepage meta release and footer release differ.');
assert.equal(workerRelease, footerRelease, 'Service-worker release and homepage footer release differ.');
for (const file of htmlFiles) {
  const source = fs.readFileSync(file, 'utf8');
  const marker = source.match(/<meta name="curioid-release" content="(v1\.\d+)"/);
  assert.ok(marker, file + ' is missing its release marker.');
  assert.equal(marker[1], footerRelease, file + ' release marker differs from the homepage footer.');
  const appBuild = source.match(/<meta\b(?=[^>]*name="curioids-build")[^>]*\bcontent="(v1\.\d+)"/i);
  if (appBuild) assert.equal(appBuild[1], footerRelease, file + ' legacy app build marker differs from the homepage footer.');
}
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
assert.match(osCategory, /<iframe title="DREAMFORGER creative studio inside CURIOID"[^>]*data-curioid-embedded-frame[^>]*data-dreamforger-frame>/, 'The DREAMFORGER frame must use CURIOID’s explicit trusted-frame contract.');
const applicationsToolsBootstrap = fs.readFileSync('applications-tools-bootstrap.js','utf8');
const applicationsToolsHtml = fs.readFileSync('applications-tools-apps.html','utf8');
const applicationsToolsBootstrapTag = applicationsToolsHtml.match(/<script\b[^>]*src="applications-tools-bootstrap\.js"[^>]*>/i)?.[0] || '';
const applicationsToolsBootstrapSri = applicationsToolsBootstrapTag.match(/\bintegrity="(sha384-[^"]+)"/i)?.[1];
const fileSri = file => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(file)).digest('base64');
assert.ok(applicationsToolsBootstrapSri, 'Applications & Tools bootstrap must be loaded with an SRI pin.');
assert.equal(applicationsToolsBootstrapSri, fileSri('applications-tools-bootstrap.js'), 'Applications & Tools bootstrap SRI is stale.');
const vantaDeckSri = applicationsToolsBootstrap.match(/['"]vanta-deck-app\.js['"]\s*:\s*'(sha384-[^']+)'/)?.[1];
const glitchyardSri = applicationsToolsBootstrap.match(/['"]glitchyard-app\.js['"]\s*:\s*'(sha384-[^']+)'/)?.[1];
assert.equal(vantaDeckSri, fileSri('vanta-deck-app.js'), 'VANTA DECK dynamic loader SRI is stale.');
assert.equal(glitchyardSri, fileSri('glitchyard-app.js'), 'GLITCHYARD dynamic loader SRI is stale.');

// Curioids keeps storage recovery guards in its separately loaded, integrity-pinned application module.
const curioidsArena = fs.readFileSync('curioids-app.js','utf8');
const curioidsDocument = fs.readFileSync('curioids.html','utf8');
const curioidsAppTag = curioidsDocument.match(/<script\b[^>]*src="curioids-app\.js"[^>]*>/i)?.[0] || '';
assert.ok(curioidsAppTag, 'Curioids must load its separated application module.');
assert.match(curioidsAppTag, /\bintegrity="sha384-[A-Za-z0-9+/=]+"/i, 'Curioids application script must use a SHA-384 integrity pin.');
assert.match(curioidsAppTag, /\bcrossorigin="anonymous"/i, 'Curioids application script must request anonymous CORS for integrity verification.');
assert.ok(curioidsArena.indexOf('let stateStorageReadOnly = false;') < curioidsArena.indexOf('let state = loadState();'),
  'Curioids arena storage guards must initialize before the first loadState call.');
const studioHtml = fs.readFileSync('dreamforger/index.html','utf8');
assert.match(studioHtml, /<title>VISIONS SHAPER DELUXE — CURIOID<\/title>/, 'The standalone browser tab title must remain VISIONS SHAPER DELUXE.');
const studioVisibleHtml=studioHtml.replace(/<title>[\s\S]*?<\/title>/i,'');
assert.match(studioVisibleHtml, /DREAMFORGER/, 'The visible studio identity was not restored to DREAMFORGER.');
assert.doesNotMatch(studioVisibleHtml, /VISIONS SHAPER DELUXE|KNIGHTMARE/i, 'The old tab label or obsolete product branding remains visible inside the app.');
const engine = fs.readFileSync('dreamforger/engine.mjs','utf8');
assert.match(engine, /DREAMFORGER\s*\//, 'Generated artwork must carry the restored DREAMFORGER identity.');
assert.doesNotMatch(engine, /VISIONS SHAPER DELUXE/i, 'Generated artwork must not use the standalone tab title as its product name.');
const studioApp = fs.readFileSync('dreamforger/app.js','utf8');
assert.doesNotMatch(studioApp, /visions-shaper/i, 'A visible studio export/download filename still uses the former product label.');
const careerSuite = fs.readFileSync('dreamforger/career-suite.js','utf8');
assert.doesNotMatch(careerSuite, /visions-shaper/i, 'A Career Suite export/download filename still uses the former product label.');
assert.doesNotMatch(studioApp, /KNIGHTMARE FIELD DOSSIER|dreamforge-archive\.dreamforge|dreamforger-studio-workspace-backup\.json|dreamforger-project'\)\}\.dreamforge-project\.json/i, 'A visible studio heading or exported file still uses an obsolete identifier.');
assert.match(studioApp, /dreamforger-archive\.json/, 'The archive export filename must use DREAMFORGER.');
assert.match(studioApp, /dreamforger-raw-recovery\.json/, 'The raw recovery filename must use DREAMFORGER.');
assert.match(studioApp, /dreamforger-studio-workspace\.json/, 'The workspace export filename must use DREAMFORGER.');
assert.match(studioApp, /\.dreamforger-project\.json/, 'The project export extension must use DREAMFORGER.');
assert.match(careerSuite, /dreamforger-career-recovery\.json/, 'The Career Suite recovery export filename must use DREAMFORGER.');
assert.match(careerSuite, /dreamforger-career-dossier\.txt/, 'The Career Suite dossier filename must use DREAMFORGER.');
const integration = fs.readFileSync('dreamforger/os-integration.mjs','utf8');
assert.match(integration, /name:'DREAMFORGER'/, 'The native OS adapter must identify the product as DREAMFORGER.');
assert.doesNotMatch(integration, /Visions Shaper Deluxe|creator:'KNIGHTMARE'|KNIGHTMARE FIELD DOSSIER/i, 'A native adapter label or artifact prompt still exposes obsolete branding.');
assert.match(runtime, /DREAMFORGER is a project-centred/, 'The runtime-facing project description must use the restored DREAMFORGER identity.');
assert.doesNotMatch(runtime, /Visions Shaper Deluxe/i, 'The runtime catalogue must not use the standalone tab title as the product name.');

console.log('CSP, release and branding audit passed: inline executable scripts authorized; footer, worker and dynamic Health Check agree; visible creative-studio copy is CURIOID-native.');
