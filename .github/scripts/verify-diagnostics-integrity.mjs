#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root = path.resolve(process.argv[2] || 'website/v2');
const distMode = fs.existsSync(path.join(root, 'index.html'))
  && !fs.existsSync(path.join(root, 'src/pages/index.astro'));
const assetRoot = distMode ? root : path.join(root, 'public');
const homepagePath = distMode ? path.join(root, 'index.html') : path.join(root, 'src/pages/index.astro');
const healthPath = path.join(assetRoot, 'runtime/diagnostics/health-check.js');
const panelPath = path.join(assetRoot, 'site-control-panel.js');
const workerPath = path.join(assetRoot, 'service-worker-current.js');

function requireFile(file, label) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error(label + ' is missing: ' + file);
  }
  return fs.readFileSync(file);
}
function mustMatch(source, pattern, label) {
  const match = source.match(pattern);
  if (!match) throw new Error(label + ' was not found.');
  return match;
}
function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
function sri(bytes, algorithm = 'sha384') {
  return algorithm + '-' + createHash(algorithm).update(bytes).digest('base64');
}

const healthBytes = requireFile(healthPath, 'Health Check module');
const panelBytes = requireFile(panelPath, 'Site Control Panel loader');
const workerBytes = requireFile(workerPath, 'Offline service worker');
const pageBytes = requireFile(homepagePath, 'Homepage');
const healthSource = healthBytes.toString('utf8');
const panelSource = panelBytes.toString('utf8');
const workerSource = workerBytes.toString('utf8');
const pageSource = pageBytes.toString('utf8');

const healthHash = sha256(healthBytes);
const healthSri = sri(healthBytes);
const panelSri = sri(panelBytes);

const panelHealthSri = mustMatch(
  panelSource,
  /script\.integrity\s*=\s*['"](sha(?:256|384)-[A-Za-z0-9+/]+={0,2})['"]/i,
  'Health Check SRI assignment in the lazy loader',
)[1];
const panelHealthSriAlgorithm = panelHealthSri.slice(0, panelHealthSri.indexOf('-'));
if (panelHealthSri !== sri(healthBytes, panelHealthSriAlgorithm)) {
  throw new Error('The lazy Health Check loader SRI does not match the final health-check.js bytes. Declared=' + panelHealthSri + '; actual=' + sri(healthBytes, panelHealthSriAlgorithm));
}

const healthVersion = mustMatch(
  panelSource,
  /url\.searchParams\.set\(\s*['"]v['"]\s*,\s*['"]([a-f0-9]{16})['"]\s*\)/i,
  'Health Check version query in the lazy loader',
)[1];
if (healthVersion !== healthHash.slice(0, 16)) {
  throw new Error('The Health Check cache key does not identify the final module bytes. Declared=' + healthVersion + '; expected=' + healthHash.slice(0, 16));
}

if (!/new URL\(\s*['"]runtime\/diagnostics\/health-check\.js['"]\s*,\s*new URL\(\s*['"]\.['"]\s*,\s*location\.href\s*\)\s*\)/i.test(panelSource)) {
  throw new Error('Health Check loader does not resolve its module relative to the active deployment.');
}
if (!/script\.crossOrigin\s*=\s*['"]anonymous['"]/i.test(panelSource)) {
  throw new Error('Health Check lazy script does not use anonymous CORS for SRI.');
}
if (!/Health Check module (?:failed to load|could not be loaded)/i.test(panelSource)) {
  throw new Error('The lazy loader does not provide a diagnostic failure message when the module is blocked.');
}
if (!healthSource.includes('const healthDeclaredSri')
  || !healthSource.includes('version !== healthSha256Hex.slice(0,16)')
  || !healthSource.includes('embeddedHealthSri')
  || !healthSource.includes("const healthDeclaredSri = (healthScript.integrity || '').trim().split(/\\s+/);")
  || !healthSource.includes('const healthSha256Hex')) {
  throw new Error('Health Check module does not independently verify its live SRI declarations, embedded loader SRI and SHA-256 cache key.');
}

const panelScriptTag = mustMatch(
  pageSource,
  /<script\b(?=[^>]*site-control-panel\.js)[^>]*>/i,
  'Homepage Site Control Panel script tag',
)[0];
const pagePanelSri = mustMatch(panelScriptTag, /\bintegrity\s*=\s*['"]([^'"]+)['"]/i, 'Homepage Control Panel SRI attribute')[1];
if (pagePanelSri !== panelSri) {
  throw new Error('Homepage Control Panel SRI does not match the final site-control-panel.js bytes. Declared=' + pagePanelSri + '; actual=' + panelSri);
}
if (!/\bcrossorigin\s*=\s*['"]anonymous['"]/i.test(panelScriptTag)) {
  throw new Error('Homepage Control Panel loader does not declare anonymous CORS for SRI.');
}
if (!/SHELL_ASSETS\s*=\s*\[[\s\S]*?SCOPE_PATH\s*\+\s*['"]site-control-panel\.js['"][\s\S]*?SCOPE_PATH\s*\+\s*['"]runtime\/diagnostics\/health-check\.js['"]/i.test(workerSource)) {
  throw new Error('Offline shell does not pre-cache both Control Panel and Health Check assets.');
}

const healthManifestMatch = workerSource.match(/const EXPECTED_SHA256\s*=\s*Object\.freeze\((\{[\s\S]*?\})\);/);
let manifestStatus = 'no embedded SHA-256 release manifest in this worker';
if (healthManifestMatch) {
  let manifest;
  try { manifest = JSON.parse(healthManifestMatch[1].replace(/,\s*}/g, '}')); }
  catch (error) { throw new Error('Service worker release manifest is not valid JSON: ' + String(error?.message || error)); }
  if (manifest['runtime/diagnostics/health-check.js'] !== healthHash) {
    throw new Error('Service worker Health Check SHA-256 does not match the final module bytes.');
  }
  manifestStatus = 'embedded service-worker SHA-256 matches';
}

console.log(
  'Diagnostics integrity verified (' + (distMode ? 'compiled output' : 'source') + '): ' +
  'health-check.js SHA-256=' + healthHash.slice(0, 16) +
  ', lazy-loader SRI=' + healthSri +
  ', URL cache key=' + healthVersion +
  ', homepage Control Panel SRI=' + panelSri +
  ', offline shell pre-cache verified; ' + manifestStatus + '.'
);
