#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const packagePath = path.resolve(dist, '..', 'package.json');
if (!fs.existsSync(packagePath)) throw new Error('Production package.json is missing beside dist/.');
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const version = String(pkg.version || '');
assert.match(version, /^\d+\.\d+\.\d+$/, 'Production package version must be semantic.');
const releaseMarkerValue = 'v' + version;
const currentPageLabel = 'CURIOID v' + version;
const currentControlLabel = 'CURIOID / WEBSITE CONTROL v' + version;
const releaseLabelPattern = /CURIOID[\s\S]{0,4096}?v\d+\.\d+\.\d+/gi;
const visibleLabelPattern = /CURIOID\s*\/\s*WEBSITE CONTROL\s+v\d+\.\d+\.\d+|CURIOID v\d+\.\d+\.\d+/gi;

function collectHtml(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (path.resolve(directory) === dist && entry.name === 'hypnograft') continue;
      collectHtml(absolute, files);
    } else if (entry.isFile() && /\.html?$/i.test(entry.name)) {
      if (path.relative(dist, absolute).split(path.sep).join('/') === 'duo.html') continue;
      files.push(absolute);
    }
  }
  return files;
}

function visibleText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/\s+/g, ' ');
}

const files = collectHtml(dist);
let updatedFiles = 0;
let updatedLabels = 0;
const stale = [];
const homepagePath = path.join(dist, 'index.html');
let homepage = fs.readFileSync(homepagePath, 'utf8');
if (!visibleLabelPattern.test(visibleText(homepage))) {
  const footerClose = homepage.lastIndexOf('</footer>');
  assert.ok(footerClose >= 0, 'Homepage footer is missing; cannot stamp the current visible release label.');
  const labelMarkup = '<small class="site-footer-version">' + currentControlLabel + '</small>';
  homepage = homepage.slice(0, footerClose) + labelMarkup + homepage.slice(footerClose);
  fs.writeFileSync(homepagePath, homepage, 'utf8');
  updatedFiles += 1;
  updatedLabels += 1;
}
visibleLabelPattern.lastIndex = 0;

for (const file of files) {
  const original = fs.readFileSync(file, 'utf8');
  let localUpdates = 0;
  const updated = original.replace(releaseLabelPattern, whole => {
    const match = whole.match(/v\d+\.\d+\.\d+/i);
    if (!match || match[0] === 'v' + version) return whole;
    const normalized = whole.replace(/v\d+\.\d+\.\d+/i, 'v' + version);
    localUpdates += 1;
    return normalized;
  });
  if (updated !== original) {
    fs.writeFileSync(file, updated, 'utf8');
    updatedFiles += 1;
    updatedLabels += localUpdates;
  }
  const text = visibleText(updated);
  for (const match of text.matchAll(visibleLabelPattern)) {
    if (match[0] !== currentPageLabel && match[0] !== currentControlLabel) {
      stale.push(path.relative(dist, file).split(path.sep).join('/') + ': ' + match[0]);
    }
  }
}

const appManifestPath = path.join(dist, 'app-thumbnails', 'manifest.json');
const expectedAppAccessibilityPaths = new Set();
if (fs.existsSync(appManifestPath)) {
  const appManifest = JSON.parse(fs.readFileSync(appManifestPath, 'utf8'));
  assert.ok(Array.isArray(appManifest) && appManifest.length > 0,
    'The final app manifest must contain at least one catalogue entry before app release markers are stamped.');
  const manifestIds = appManifest.map(app => app?.id);
  const manifestRoutes = appManifest.map(app => app?.route);
  assert.ok(manifestIds.every(id => typeof id === 'string' && id.length > 0),
    'Every app manifest entry must have a stable non-empty ID.');
  assert.equal(new Set(manifestIds).size, appManifest.length,
    'The final app manifest must not contain duplicate experience IDs.');
  assert.ok(manifestRoutes.every(route => typeof route === 'string' && route.length > 0),
    'Every app manifest entry must have a non-empty route.');
  assert.equal(new Set(manifestRoutes).size, appManifest.length,
    'The final app manifest must not contain duplicate app routes.');

  const appPages = new Map();
  for (const app of appManifest) {
    assert.ok(app && typeof app.id === 'string' && typeof app.route === 'string',
      'Every app manifest entry must contain a stable ID and route.');
    const routePath = app.route.split(/[?#]/, 1)[0].replace(/^\/+/, '');
    assert.match(routePath, /^apps\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/,
      'Unsupported app route in release metadata manifest: ' + app.route);
    const page = path.resolve(dist, routePath, 'index.html');
    const relative = path.relative(dist, page);
    assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative),
      'App release metadata route escaped the production output directory: ' + app.route);
    assert.ok(fs.existsSync(page),
      'App route is missing its compiled HTML shell while stamping release metadata: ' + app.route);
    expectedAppAccessibilityPaths.add(path.relative(dist, page).split(path.sep).join('/'));
    if (!appPages.has(page)) appPages.set(page, []);
    appPages.get(page).push(app.id);
  }

  let appMarkerUpdates = 0;
  for (const page of appPages.keys()) {
    const original = fs.readFileSync(page, 'utf8');
    const markerMatch = original.match(/<meta\b(?=[^>]*\bname\s*=\s*(["'])curioid-release\1)[^>]*>/i);
    const canonicalMarker = '<meta name="curioid-release" content="' + releaseMarkerValue + '">';
    let updated = original;
    if (markerMatch) {
      const contentAttribute = /\bcontent\s*=\s*(["'])[^"']*\1/i;
      const nextTag = contentAttribute.test(markerMatch[0])
        ? markerMatch[0].replace(contentAttribute, (_match, quote) => 'content=' + quote + releaseMarkerValue + quote)
        : markerMatch[0].replace(/\/?>$/, ' content="' + releaseMarkerValue + '">');
      updated = original.replace(markerMatch[0], nextTag);
    } else {
      const head = original.match(/<head\b[^>]*>/i);
      assert.ok(head, 'App HTML shell has no head element for release metadata: ' + path.relative(dist, page));
      updated = original.replace(head[0], head[0] + canonicalMarker);
    }
    const prefix = updated.slice(0, 2048);
    assert.ok(
      /<meta\b(?=[^>]*\bname=["']curioid-release["'])[^>]*>/i.test(prefix)
        && prefix.includes('content="' + releaseMarkerValue + '"'),
      'Current release metadata was not stamped near the head of ' + path.relative(dist, page),
    );
    if (updated !== original) {
      fs.writeFileSync(page, updated, 'utf8');
      appMarkerUpdates += 1;
    }
  }
  console.log('App release metadata verified: ' + appManifest.length + ' catalogue routes mapped to ' +
    appPages.size + ' compiled app HTML shells; ' + appMarkerUpdates + ' marker(s) inserted or refreshed for ' + version + '.');
}

const appAccessibilityCss = [
  '/* CURIOID_APP_ACCESSIBILITY_OVERRIDES_V1: app accessibility repairs verified by the live app audit. */',
  'html body footer > span { color: #b7c2ba !important; }',
  'html body .sandbox-status { color: #40584a !important; }',
  'html body .sandbox-document-picker,',
  'html body .sandbox-document-picker *,',
  'html body .sandbox-title-field,',
  'html body .sandbox-title-field *,',
  'html body .sandbox-editor,',
  'html body .sandbox-editor * { color: #354a38 !important; }',
  'html body .dream-map-heading > small { color: #bcb9c9 !important; }',
  'html body .ritual-hint { color: #b5bdb3 !important; }',
  'html body button[aria-label*=", step "] {',
  '  box-sizing: border-box !important;',
  '  min-height: 28px !important;',
  '  padding-block: 5px !important;',
  '  margin-block: 3px !important;',
  '  touch-action: manipulation;',
  '}',
  '',
].join('\n');

const appAccessibilityCssPath = path.join(dist, 'curioid-accessibility-overrides.css');
fs.writeFileSync(appAccessibilityCssPath, appAccessibilityCss, 'utf8');
const appAccessibilitySri = 'sha384-' + createHash('sha384').update(appAccessibilityCss, 'utf8').digest('base64');
const appAccessibilityVersion = createHash('sha256').update(appAccessibilityCss, 'utf8').digest('hex').slice(0, 16);
const appAccessibilityLink = '<link rel="stylesheet" data-curioid-accessibility-overrides="v1" href="../../curioid-accessibility-overrides.css?v=' +
  appAccessibilityVersion + '" integrity="' + appAccessibilitySri + '" crossorigin="anonymous">';
let appAccessibilityPages = 0;
const coveredAccessibilityPaths = new Set();

for (const file of files) {
  const relative = path.relative(dist, file).split(path.sep).join('/');
  if (!relative.startsWith('apps/') || !relative.endsWith('/index.html')) continue;
  const original = fs.readFileSync(file, 'utf8');
  const existing = original.match(/<link\b(?=[^>]*\bdata-curioid-accessibility-overrides\s*=\s*(["'])v1\1)[^>]*>/i);
  let updated = original;
  if (existing) {
    updated = original.replace(existing[0], appAccessibilityLink);
  } else {
    const head = original.match(/<head\b[^>]*>/i);
    assert.ok(head, 'App HTML page has no head element for accessibility stylesheet: ' + relative);
    updated = original.replace(head[0], head[0] + appAccessibilityLink);
  }
  assert.ok(updated.includes(appAccessibilityLink), 'Accessibility stylesheet was not linked into ' + relative);
  coveredAccessibilityPaths.add(relative);
  if (updated !== original) fs.writeFileSync(file, updated, 'utf8');
  appAccessibilityPages += 1;
}
if (fs.existsSync(appManifestPath)) {
  const missingAccessibilityPages = [...expectedAppAccessibilityPaths].filter(relative => !coveredAccessibilityPaths.has(relative));
  assert.deepEqual(missingAccessibilityPages, [],
    'The shared accessibility stylesheet is missing from catalogue-mapped app pages: ' + missingAccessibilityPages.join(', ') + '.');
}
console.log('App accessibility overrides installed with SRI on ' + appAccessibilityPages +
  ' HTML shells; asset=' + appAccessibilityVersion + '.');

assert.deepEqual(stale, [], 'Stale release labels remain in compiled HTML: ' + stale.join('; '));

const required = [
  'index.html',
  'apps/dark-looper/index.html',
  'apps/sound-garden/index.html',
  'games/stratum-v.html',
];
for (const relative of required) {
  const absolute = path.join(dist, relative);
  assert.ok(fs.existsSync(absolute), 'Required versioned production page is missing: ' + relative);
  const html = fs.readFileSync(absolute, 'utf8');
  const text = visibleText(html);
  assert.ok(
    text.includes(currentPageLabel) || text.includes(currentControlLabel),
    'Required production page does not visibly display the current release label: ' + relative,
  );
}

console.log('Compiled release labels normalized: ' + updatedLabels + ' stale labels updated in ' +
  updatedFiles + '/' + files.length + ' HTML pages to ' + version +
  '; homepage, D4RK L00P3R, Sound Garden and standalone STRATUM V are mandatory.');
