'use strict';
// Deterministic release synchronizer. Run from the repository root with Node.js 20+.
// Updates only generated hashes/version references; a second run must be a no-op.
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');

const read = file => fs.readFileSync(file);
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const sha384 = bytes => 'sha384-' + crypto.createHash('sha384').update(bytes).digest('base64');
const fileHash = file => sha256(read(file));
const fileSri = file => sha384(read(file));
const exists = file => fs.existsSync(file) && fs.statSync(file).isFile();
const rootFiles = fs.readdirSync('.').filter(file => file.endsWith('.html'));
if (!rootFiles.includes('index.html')) throw new Error('index.html is missing.');
for (const required of ['site-runtime-current.js','service-worker-current.js','health-check.js','projects-core.js','projects-styles.css','applications-tools-bootstrap.js','daily-spark.js']) {
  if (!exists(required)) throw new Error('Required release file is missing: ' + required);
}

let runtime = fs.readFileSync('site-runtime-current.js','utf8');
let worker = fs.readFileSync('service-worker-current.js','utf8');
const html = new Map(rootFiles.map(file => [file, fs.readFileSync(file,'utf8')]));
let changed = false;

// Keep the deferred homepage Toolbox loader's inline SRI aligned with its asset.
// Its integrity declaration is embedded in an inline loader and is not visible to
// the generic external <script src> refresh pass below.
const toolboxLoaderPattern = /(file: 'visitor-toolbox\.js',\s*src: ')(visitor-toolbox\.js\?v=curioid-v1\.\d+)('\s*,\s*integrity: ')(sha384-[^']+)(')/;
let homepageForToolbox = html.get('index.html');
const toolboxLoaderMatch = homepageForToolbox.match(toolboxLoaderPattern);
if (!toolboxLoaderMatch) throw new Error('Missing deferred Visitor Toolbox loader integrity descriptor.');
const nextToolboxLoader = toolboxLoaderMatch[1] + toolboxLoaderMatch[2] + toolboxLoaderMatch[3] +
  fileSri('visitor-toolbox.js') + toolboxLoaderMatch[5];
if (toolboxLoaderMatch[0] !== nextToolboxLoader) {
  homepageForToolbox = homepageForToolbox.replace(toolboxLoaderPattern, nextToolboxLoader);
  html.set('index.html', homepageForToolbox);
  changed = true;
}
let toolsBootstrap = read('applications-tools-bootstrap.js').toString('utf8');
for (const entry of [
  { file: 'vanta-deck-app.js', pattern: /('vanta-deck-app\.js'\s*:\s*')sha384-[^']+(')/ },
  { file: 'glitchyard-app.js', pattern: /('glitchyard-app\.js'\s*:\s*')sha384-[^']+(')/ }
]) {
  const match = toolsBootstrap.match(entry.pattern);
  if (!match) throw new Error('Missing dynamic Applications & Tools SRI declaration for ' + entry.file);
  const nextSri = fileSri(entry.file);
  if (match[0] !== match[1] + nextSri + match[2]) {
    toolsBootstrap = toolsBootstrap.replace(entry.pattern, (_whole, before, after) => before + nextSri + after);
    changed = true;
  }
}

let osCategory = fs.readFileSync('projects-category-operating-systems.js','utf8');
const osModulePattern = /(file:\s*'projects-os-food-foundry\.js',\s*hash:\s*')([a-f0-9]{64})(',\s*integrity:\s*')(sha384-[A-Za-z0-9+/=]+)(')/;
const osModuleMatch = osCategory.match(osModulePattern);
if (!osModuleMatch) throw new Error('Missing on-demand OS module integrity descriptor for projects-os-food-foundry.js');
const osModuleHash = fileHash('projects-os-food-foundry.js');
const osModuleSri = fileSri('projects-os-food-foundry.js');
if (osModuleMatch[2] !== osModuleHash || osModuleMatch[4] !== osModuleSri) {
  osCategory = osCategory.replace(osModulePattern, (_whole, before, _oldHash, middle, _oldSri, after) => before + osModuleHash + middle + osModuleSri + after);
  changed = true;
}
const releaseAssetBytes = file => file === 'applications-tools-bootstrap.js' ? Buffer.from(toolsBootstrap,'utf8') : file === 'projects-category-operating-systems.js' ? Buffer.from(osCategory,'utf8') : read(file);

// Keep each document's CSP meta hash list aligned with its actual inline executable
// scripts. Hashes used by generated srcdoc payloads are intentionally preserved.
for (const [file, original] of html) {
  let source = original;
  const cspTag = source.match(/<meta\b(?=[^>]*http-equiv="Content-Security-Policy")[^>]*>/i)?.[0];
  if (!cspTag) continue;
  const content = cspTag.match(/\bcontent="([^"]*)"/i)?.[1];
  if (content == null) throw new Error('CSP meta tag has no double-quoted content in ' + file);
  const hashes = [];
  for (const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = match[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = attrs.match(/\btype="([^"]+)"/i)?.[1]?.toLowerCase() || '';
    if (type && !['module','text/javascript','application/javascript','text/ecmascript','application/ecmascript'].includes(type)) continue;
    hashes.push(sha256(Buffer.from(match[2], 'utf8')));
  }
  let nextContent = content;
  for (const hash of hashes) {
    const token = "'sha256-" + Buffer.from(hash,'hex').toString('base64') + "'";
    if (nextContent.includes(token)) continue;
    if (!/script-src\s+[^;]*/i.test(nextContent)) throw new Error('CSP has no script-src directive in ' + file);
    nextContent = nextContent.replace(/(script-src\s+[^;]*)/i, '$1 ' + token);
  }
  if (nextContent !== content) {
    source = source.replace(cspTag, cspTag.replace(content, nextContent));
    html.set(file, source);
    changed = true;
  }
}

function replaceRequired(source, pattern, replacement, label) {
  if (!pattern.test(source)) throw new Error('Could not locate release reference: ' + label);
  return source.replace(pattern, (...args) => {
    const next = typeof replacement === 'function' ? replacement(...args) : replacement;
    if (args[0] !== next) changed = true;
    return next;
  });
}
function replaceRuntimeHash(name, algorithm, file) {
  const value = algorithm === 'sha256' ? fileHash(file) : fileSri(file);
  const pattern = new RegExp("(const " + name + " = ')[^']+(')");
  runtime = replaceRequired(runtime, pattern, (_whole, before, after) => before + value + after, name);
}
replaceRuntimeHash('HEALTH_MODULE_HASH','sha256','health-check.js');
replaceRuntimeHash('HEALTH_MODULE_SRI','sha384','health-check.js');
replaceRuntimeHash('PROJECT_STYLES_SHA256','sha256','projects-styles.css');
replaceRuntimeHash('PROJECT_STYLES_SRI','sha384','projects-styles.css');

function updateDescriptor(file, regex) {
  if (!exists(file)) throw new Error('Missing integrity target: ' + file);
  const hash = fileHash(file), sri = fileSri(file);
  let found = false;
  runtime = runtime.replace(regex, (whole, prefix, oldHash, middle, oldSri, suffix) => {
    found = true;
    if (oldHash !== hash || oldSri !== sri) changed = true;
    return prefix + hash + middle + sri + suffix;
  });
  if (!found) throw new Error('Missing runtime SHA-256/SHA-384 descriptor for ' + file);
}
updateDescriptor('projects-core.js', /(file:\s*["']projects-core\.js["'],\s*hash:\s*["'])([a-f0-9]{64})(["'],\s*integrity:\s*["'])(sha384-[A-Za-z0-9+/=]+)(["'])/);

const categoryPattern = /("[^"]+":\s*\{\s*file:\s*")([^"]+\.js)(",\s*hash:\s*")([a-f0-9]{64})(",\s*integrity:\s*")(sha384-[A-Za-z0-9+/=]+)("\s*\})/g;
let categoryCount = 0;
runtime = runtime.replace(categoryPattern, (whole, a, file, b, oldHash, c, oldSri, d) => {
  if (!exists(file)) throw new Error('Missing category bundle: ' + file);
  categoryCount++;
  const bytes = file === 'projects-category-operating-systems.js' ? Buffer.from(osCategory,'utf8') : read(file);
  const hash = sha256(bytes), sri = sha384(bytes);
  if (oldHash !== hash || oldSri !== sri) changed = true;
  return a + file + b + hash + c + sri + d;
});
if (categoryCount !== 7) throw new Error('Expected seven category descriptors; found ' + categoryCount);

// Keep the low-priority prefetch identities aligned with the verified loader.
for (const file of ['projects-core.js','projects-styles.css']) {
  const hash = fileHash(file);
  const descriptor = file === 'projects-core.js'
    ? /(file: "projects-core\.js", hash: ")([a-f0-9]{64})(")/g
    : /(file: "projects-styles\.css", hash: ")([a-f0-9]{64})(")/g;
  let hits = 0;
  runtime = runtime.replace(descriptor, (whole, before, oldHash, after) => {
    hits++;
    if (oldHash !== hash) changed = true;
    return before + hash + after;
  });
  if (!hits) throw new Error('Missing shared prefetch hash for ' + file);
}

const workerTable = worker.match(/const EXPECTED_SHA256 = Object\.freeze\(\{([\s\S]*?)\n\}\);/);
if (!workerTable) throw new Error('Could not locate service-worker hash table.');
const entries = [...workerTable[1].matchAll(/("([^"]+)":\s*")[a-f0-9]{64}("\s*,?)/g)];
if (entries.length < 20) throw new Error('Service-worker hash table is unexpectedly short.');
let updatedTable = workerTable[1];
for (const entry of entries) {
  const file = entry[2];
  if (!exists(file)) throw new Error('Missing service-worker cached asset: ' + file);
  const assetBytes = releaseAssetBytes(file);
  const hash = sha256(assetBytes);
  if (!entry[0].includes(hash)) changed = true;
  updatedTable = updatedTable.replace(entry[0], entry[1] + hash + entry[3]);
}
worker = worker.replace(workerTable[1], updatedTable);

const currentRelease = html.get('index.html').match(/<small class="site-version">(v1\.\d+)<\/small>/)?.[1];
if (!currentRelease) throw new Error('Homepage footer is missing its CURIOID release number.');
const toolboxLoaderRelease = html.get('index.html').match(/file:\s*'visitor-toolbox\.js',\s*src:\s*'visitor-toolbox\.js\?v=curioid-(v1\.\d+)'/)?.[1];
if (!toolboxLoaderRelease) throw new Error('Deferred Visitor Toolbox loader has no release-versioned asset URL.');
if (toolboxLoaderRelease !== currentRelease) changed = true;
const workerRelease = worker.match(/const RELEASE_ID = '(v1\.\d+)';/)?.[1];
if (!workerRelease) throw new Error('Could not read service-worker release ID.');
if (workerRelease !== currentRelease) changed = true;
const healthSource = fs.readFileSync('health-check.js','utf8');
if (!healthSource.includes('const EXPECTED_RELEASE = (() => {') ||
    !healthSource.includes("document.querySelector('.site-footer .site-version')")) {
  throw new Error('Health Check must derive its expected release from the homepage footer.');
}
const currentRuntimeHash = sha256(Buffer.from(runtime));
const currentRuntimeSri = sha384(Buffer.from(runtime));

// Refresh all locally pinned <script>/<link> references in each root document.
function updateHtmlAssetTags(source, runtimeBytes) {
  return source.replace(/<(?:script|link)\b[^>]*>/gi, tag => {
    const tagIsScript = /^<script\b/i.test(tag);
    const attribute = tagIsScript ? 'src' : 'href';
    const match = tag.match(new RegExp('\\b' + attribute + '="([^"]+)"','i'));
    if (!match) return tag;
    const url = match[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(url)) return tag;
    const file = url.split(/[?#]/)[0];
    if (!file || !exists(file)) return tag;
    const bytes = file === 'site-runtime-current.js' ? runtimeBytes : file === 'applications-tools-bootstrap.js' ? Buffer.from(toolsBootstrap, 'utf8') : read(file);
    const hash = sha256(bytes), sri = sha384(bytes);
    let next = tag;
    if (/[?&]v=sha256-[a-f0-9]{64}/.test(next)) {
      next = next.replace(/([?&]v=sha256-)[a-f0-9]{64}/, '$1' + hash);
    }
    if (/\bintegrity="sha384-[^"]+"/.test(next)) {
      next = next.replace(/(\bintegrity=")sha384-[^"]+("?)/, '$1' + sri + '$2');
    }
    if (next !== tag) changed = true;
    return next;
  });
}

// Compute all change conditions before selecting the next release number.
for (const [file, source] of html) {
  const marker = source.match(/<meta[^>]+name="curioid-release"[^>]+content="(v1\.\d+)"/);
  if (marker && marker[1] !== currentRelease) changed = true;
  // Legacy standalone build markers are site-release aliases, not independent versions.
  const buildMarker = source.match(/<meta\b(?=[^>]*name="curioids-build")[^>]*\bcontent="(v1\.\d+)"/i);
  if (buildMarker && buildMarker[1] !== currentRelease) changed = true;
}
const footer = html.get('index.html').match(/<small class="site-version">(v1\.\d+)<\/small>/)?.[1];
if (footer !== currentRelease) changed = true;
const currentRuntimeSriInPage = html.get('index.html').match(/<script[^>]+src="site-runtime-current\.js[^"]*"[^>]+integrity="([^"]+)"/)?.[1];
const currentRuntimePreloadSri = html.get('index.html').match(/<link[^>]+href="site-runtime-current\.js[^"]*"[^>]+integrity="([^"]+)"/)?.[1];
if (currentRuntimeSriInPage !== currentRuntimeSri || currentRuntimePreloadSri !== currentRuntimeSri) changed = true;
if (!html.get('index.html').includes('site-runtime-current.js?v=sha256-' + currentRuntimeHash)) changed = true;

if (!changed) {
  console.log('Release integrity metadata is current; no changes needed.');
  process.exit(0);
}

const releaseNumber = Number(currentRelease.slice('v1.'.length));
if (!Number.isSafeInteger(releaseNumber) || releaseNumber < 0 || releaseNumber >= 999999) {
  throw new Error('Homepage footer release number is invalid or exhausted.');
}
const nextRelease = changed ? 'v1.' + String(releaseNumber + 1) : currentRelease;
worker = worker.replace(/const RELEASE_ID = 'v1\.\d+';/, "const RELEASE_ID = '" + nextRelease + "';");
worker = worker.replace(/CURIOID v1\.\d+ offline shell/, 'CURIOID ' + nextRelease + ' offline shell');

for (const [file, source] of html) {
  let next = source.replace(/(<meta[^>]+name="curioid-release"[^>]+content=")v1\.\d+(")/, '$1' + nextRelease + '$2');
  next = next.replace(/(<meta\b(?=[^>]*name="curioids-build")[^>]*\bcontent=")v1\.\d+(")/i, '$1' + nextRelease + '$2');
  next = next.replace(/(src: 'visitor-toolbox\.js\?v=curioid-)v1\.\d+(')/, '$1' + nextRelease + '$2');
  if (file === 'index.html') next = next.replace(/(<small class="site-version">)v1\.\d+(<\/small>)/, '$1' + nextRelease + '$2');
  html.set(file, next);
}

// Advancing the deferred Toolbox URL changes the contents of the inline loader
// script. Add the final version's inline CSP hash after the release marker update,
// otherwise the next idempotence pass would discover it and advance the release a
// second time.
for (const [file, original] of html) {
  const cspTag = original.match(/<meta\b(?=[^>]*http-equiv="Content-Security-Policy")[^>]*>/i)?.[0];
  if (!cspTag) continue;
  const content = cspTag.match(/\bcontent="([^"]*)"/i)?.[1];
  if (content == null) throw new Error('CSP meta tag has no double-quoted content in ' + file);
  const hashes = [];
  for (const match of original.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = match[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = attrs.match(/\btype="([^"]+)"/i)?.[1]?.toLowerCase() || '';
    if (type && !['module','text/javascript','application/javascript','text/ecmascript','application/ecmascript'].includes(type)) continue;
    hashes.push(sha256(Buffer.from(match[2], 'utf8')));
  }
  let nextContent = content;
  for (const hash of hashes) {
    const token = "'sha256-" + Buffer.from(hash,'hex').toString('base64') + "'";
    if (nextContent.includes(token)) continue;
    if (!/script-src\s+[^;]*/i.test(nextContent)) throw new Error('CSP has no script-src directive in ' + file);
    nextContent = nextContent.replace(/(script-src\s+[^;]*)/i, '$1 ' + token);
  }
  if (nextContent !== content) {
    html.set(file, original.replace(cspTag, cspTag.replace(content, nextContent)));
  }
}

const runtimeBytes = Buffer.from(runtime);
for (const [file, source] of html) html.set(file, updateHtmlAssetTags(source, runtimeBytes));
// Updating runtime release strings changes its final bytes, so refresh its URL/SRI once more.
const finalRuntimeBytes = Buffer.from(runtime);
const finalRuntimeHash = sha256(finalRuntimeBytes);
const finalRuntimeSri = sha384(finalRuntimeBytes);
let homepage = html.get('index.html');
homepage = homepage.replace(/(href="site-runtime-current\.js\?v=sha256-)[a-f0-9]{64}/, '$1' + finalRuntimeHash);
homepage = homepage.replace(/(src="site-runtime-current\.js\?v=sha256-)[a-f0-9]{64}/, '$1' + finalRuntimeHash);
homepage = homepage.replace(/(<link[^>]+href="site-runtime-current\.js\?v=sha256-[^"]+"[^>]+integrity=")sha384-[^"]+/, '$1' + finalRuntimeSri);
homepage = homepage.replace(/(<script[^>]+src="site-runtime-current\.js\?v=sha256-[^"]+"[^>]+integrity=")sha384-[^"]+/, '$1' + finalRuntimeSri);
html.set('index.html', homepage);

// Manifest hashes must describe the final bytes written to disk.
const finalHtmlBytes = new Map([...html].map(([file, source]) => [file, Buffer.from(source)]));
const expectedMatch = worker.match(/const EXPECTED_SHA256 = Object\.freeze\(\{([\s\S]*?)\n\}\);/);
if (!expectedMatch) throw new Error('Service-worker table disappeared during release update.');
const finalTable = expectedMatch[1].replace(/("([^"]+)":\s*")[a-f0-9]{64}("\s*,?)/g, (whole, before, file, after) => {
  const bytes = finalHtmlBytes.get(file) || (file === 'site-runtime-current.js' ? finalRuntimeBytes : file === 'applications-tools-bootstrap.js' ? Buffer.from(toolsBootstrap, 'utf8') : file === 'projects-category-operating-systems.js' ? Buffer.from(osCategory,'utf8') : exists(file) ? read(file) : null);
  if (!bytes) throw new Error('Cannot hash final cached asset: ' + file);
  return before + sha256(bytes) + after;
});
worker = worker.replace(expectedMatch[1], finalTable);

for (const [file, source] of html) fs.writeFileSync(file, source);
fs.writeFileSync('site-runtime-current.js', runtime);
fs.writeFileSync('service-worker-current.js', worker);
fs.writeFileSync('applications-tools-bootstrap.js', toolsBootstrap);
fs.writeFileSync('projects-category-operating-systems.js', osCategory);
console.log(`Aligned runtime SRI, category descriptors, page release markers and service-worker manifest to the homepage footer release. ${currentRelease} -> ${nextRelease}.`);
