#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const workerPath = path.join(dist, 'service-worker-current.js');
const cssPath = path.join(dist, 'homepage-refinement.css');
const homepageScriptPath = path.join(dist, 'homepage-refinement.js');

function replaceOnce(source, before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ': expected one exact match, found ' + count);
  return source.replace(before, after);
}
function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file, files);
    else if (entry.isFile()) files.push(file);
  }
  return files;
}
for (const file of [workerPath, cssPath, homepageScriptPath]) {
  if (!fs.existsSync(file)) throw new Error('Required live QoL output is missing: ' + file);
}

// Homepage refinements: retire only the obsolete Pages-hosted /curioid/ worker.
// This does not delete Cache Storage or application data.
let homepageScript = fs.readFileSync(homepageScriptPath, 'utf8');
if (!homepageScript.includes('CURIOID_LEGACY_PAGES_SCOPE_CLEANUP_V1')) {
  homepageScript += [
    '',
    ';(() => {',
    "  const marker = 'CURIOID_LEGACY_PAGES_SCOPE_CLEANUP_V1';",
    '  if (window[marker]) return;',
    '  Object.defineProperty(window, marker, { value: true });',
    "  if (location.hostname !== 'curioid.pages.dev' || location.pathname !== '/') return;",
    "  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistrations) return;",
    '  navigator.serviceWorker.getRegistrations().then(registrations => {',
    '    const obsolete = registrations.filter(registration => {',
    '      try {',
    '        const scope = new URL(registration.scope);',
    "        return scope.origin === location.origin && scope.pathname === '/curioid/';",
    '      } catch { return false; }',
    '    });',
    '    return Promise.all(obsolete.map(registration => registration.unregister().catch(() => false)));',
    '  }).catch(() => {});',
    '})();',
    ''
  ].join('\n');
  fs.writeFileSync(homepageScriptPath, homepageScript);
}

// The 17 reported catalogue links were 24px high. Give compact card links a
// 32px minimum while preserving their inline layout and existing typography.
const cssPatch = [
  '/* CURIOID live usability pass: make compact catalogue links comfortably tappable. */',
  '.workshop-links a,',
  '.mode-list a {',
  '  box-sizing: border-box;',
  '  display: inline-flex !important;',
  '  align-items: center;',
  '  justify-content: center;',
  '  min-height: 32px !important;',
  '  padding: 6px 10px !important;',
  '  line-height: 1.35;',
  '}',
  '',
  '/* Prevent the Stories editorial heading from overflowing its grid/flex track. */',
  '.stories-spotlight-heading,',
  '.stories-spotlight-heading > div,',
  '#stories-title {',
  '  min-width: 0;',
  '  max-width: 100%;',
  '}',
  '#stories-title {',
  '  display: block;',
  '  width: 100%;',
  '  white-space: normal;',
  '  overflow: visible;',
  '  overflow-wrap: anywhere;',
  '  line-height: 1.15;',
  '  text-wrap: balance;',
  '}',
  ''
].join('\n');
let css = fs.readFileSync(cssPath, 'utf8');
if (!css.includes('CURIOID live usability pass')) fs.writeFileSync(cssPath, css + '\n' + cssPatch);

// Cache versioned static assets first, while keeping HTML navigations
// network-first. The cache key is derived from all shipped JS/CSS/fonts so a
// future code change invalidates stable filenames automatically.
let worker = fs.readFileSync(workerPath, 'utf8');
if (worker.includes('CURIOID_CACHE_FIRST_STATIC_V1')) throw new Error('Live QoL service-worker patch is already present.');
worker = replaceOnce(
  worker,
  "const CACHEABLE_DESTINATIONS = new Set(['document', 'script', 'style', 'worker', 'sharedworker', 'font', 'image']);",
  "const CACHEABLE_DESTINATIONS = new Set(['document', 'script', 'style', 'worker', 'sharedworker', 'font', 'image']);\nconst CACHE_FIRST_DESTINATIONS = new Set(['script', 'style', 'worker', 'sharedworker', 'font']);",
  'cacheable destination policy'
);
worker = replaceOnce(
  worker,
  "  if (url.search || url.hash || request.headers.has('range')) return false;",
  "  if (url.hash || request.headers.has('range')) return false;\n  if (url.search && (!CACHE_FIRST_DESTINATIONS.has(request.destination) || !/(?:^|[?&])(?:v|version|release|rev|hash)=/i.test(url.search))) return false;",
  'versioned static asset cache policy'
);
worker = replaceOnce(worker, "  SCOPE_PATH + 'site-control-panel.js',\n", "", 'lazy Control Panel shell precache entry');
worker = replaceOnce(worker, "  SCOPE_PATH + 'runtime/diagnostics/health-check.js',\n", "", 'lazy Health Check shell precache entry');
worker = replaceOnce(
  worker,
  "      if (!isInScope(url) || url.search) continue;",
  "      if (!isInScope(url)) continue;",
  'versioned homepage stylesheet precache'
);
const fetchAnchor = "    const cache = await caches.open(CACHE_NAME);\n    try {\n      const response = await fetch(request);";
const cacheFirstFetch = "    const cache = await caches.open(CACHE_NAME);\n    // CURIOID_CACHE_FIRST_STATIC_V1: content-versioned scripts, styles and fonts can be served locally on repeat visits.\n    if (CACHE_FIRST_DESTINATIONS.has(request.destination)) {\n      try { const cached = await cache.match(request); if (cached) return cached; } catch { }\n    }\n    try {\n      const response = await fetch(request);";
worker = replaceOnce(worker, fetchAnchor, cacheFirstFetch, 'cache-first static asset fetch path');

const staticExtensions = new Set(['.js', '.mjs', '.css', '.woff', '.woff2', '.ttf', '.otf']);
const staticFiles = walk(dist)
  .filter(file => staticExtensions.has(path.extname(file).toLowerCase()))
  .filter(file => path.resolve(file) !== path.resolve(workerPath))
  .sort();
const fingerprint = createHash('sha256');
for (const file of staticFiles) {
  fingerprint.update(path.relative(dist, file).split(path.sep).join('/'));
  fingerprint.update('\0');
  fingerprint.update(fs.readFileSync(file));
  fingerprint.update('\0');
}
const revision = fingerprint.digest('hex').slice(0, 16);
const oldCacheMatch = worker.match(/const CACHE_NAME\s*=\s*(['"])curioid-v2-runtime-shell-[^'"]+\1;/);
if (!oldCacheMatch) throw new Error('Could not identify the runtime-shell cache name.');
const cacheName = 'curioid-v2-runtime-shell-' + revision;
worker = worker.replace(oldCacheMatch[0], "const CACHE_NAME = '" + cacheName + "';");
const activationAnchor = "    const names = await caches.keys();\n    await Promise.all(names.filter(name => OBSOLETE_CACHE_NAMES.has(name)).map(name => caches.delete(name)));";
const activationCleanup = "    const names = await caches.keys();\n    await Promise.all(names.filter(name => name.startsWith('curioid-v2-runtime-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));\n    await Promise.all(names.filter(name => OBSOLETE_CACHE_NAMES.has(name) && !name.startsWith('curioid-v2-runtime-shell-')).map(name => caches.delete(name)));";
worker = replaceOnce(worker, activationAnchor, activationCleanup, 'retire only obsolete CURIOID runtime-shell caches');
if (!worker.includes('CACHE_FIRST_DESTINATIONS.has(request.destination)') || !worker.includes(cacheName)) throw new Error('Static cache strategy or content-derived cache version did not apply.');
const shellBlock = worker.match(/const SHELL_ASSETS\s*=\s*\[([\s\S]*?)\];/)?.[0] || '';
if (/site-control-panel\.js|runtime\/diagnostics\/health-check\.js/.test(shellBlock)) throw new Error('Expert-only diagnostic assets remain in the offline shell.');
fs.writeFileSync(workerPath, worker);
console.log('Live QoL service-worker strategy applied; runtime cache revision ' + revision + '.');
