#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const packagePath = path.resolve(dist, '..', 'package.json');
if (!fs.existsSync(packagePath)) throw new Error('Production package.json is missing beside dist/.');
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const version = String(pkg.version || '');
assert.match(version, /^\d+\.\d+\.\d+$/, 'Production package version must be semantic.');
const currentPageLabel = 'CURIOID v' + version;
const currentControlLabel = 'CURIOID / WEBSITE CONTROL v' + version;

// Match the version token across any markup or whitespace between the brand and version.
const releaseLabelPattern = /CURIOID[\s\S]{0,4096}?v(\d+\.\d+\.\d+)/gi;
const visibleLabelPattern = /CURIOID\s*\/\s*WEBSITE CONTROL\s+v\d+\.\d+\.\d+|CURIOID v\d+\.\d+\.\d+/gi;
const currentVisibleLabelPattern = new RegExp(
  'CURIOID\\s*(?:/\\s*WEBSITE\\s+CONTROL)?\\s+v' +
    version.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&'),
  'i',
);

function collectHtml(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      // HYPNOGRAFT is a separate offline app whose worker pins its exact index bytes.
      // Keep its application-owned release marker and hash-protected shell untouched.
      if (path.resolve(directory) === dist && entry.name === 'hypnograft') continue;
      collectHtml(absolute, files);
    }
    else if (entry.isFile() && /\.html?$/i.test(entry.name)) {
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

// Some legacy page footers are injected independently of the Astro layout.
// Stamp the visible homepage footer when it is genuinely absent, but do not
// duplicate a label merely because its text is split across nested spans.
const homepagePath = path.join(dist, 'index.html');
let homepage = fs.readFileSync(homepagePath, 'utf8');
visibleLabelPattern.lastIndex = 0;
const homepageHasAnyReleaseLabel = visibleLabelPattern.test(visibleText(homepage));
visibleLabelPattern.lastIndex = 0;
if (!homepageHasAnyReleaseLabel) {
  const footerClose = homepage.lastIndexOf('</footer>');
  assert.ok(footerClose >= 0, 'Homepage footer is missing; cannot stamp the current visible release label.');
  const labelMarkup = '<small class="site-footer-version">' + currentControlLabel + '</small>';
  homepage = homepage.slice(0, footerClose) + labelMarkup + homepage.slice(footerClose);
  fs.writeFileSync(homepagePath, homepage, 'utf8');
  updatedFiles += 1;
  updatedLabels += 1;
}

for (const file of files) {
  const original = fs.readFileSync(file, 'utf8');
  let localUpdates = 0;
  const updated = original.replace(releaseLabelPattern, (whole, oldVersion) => {
    if (oldVersion === version) return whole;
    const normalized = whole.replace(/v\d+\.\d+\.\d+/i, 'v' + version);
    if (normalized === whole) {
      throw new Error('Matched stale release label but could not replace its version token in ' +
        path.relative(dist, file).split(path.sep).join('/') + ': ' + whole);
    }
    localUpdates += 1;
    return normalized;
  });
  if (localUpdates > 0 && updated === original) {
    throw new Error('Release-label scan counted stale labels but did not change file contents: ' +
      path.relative(dist, file).split(path.sep).join('/'));
  }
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
  assert.ok(
    currentVisibleLabelPattern.test(visibleText(html)),
    'Required production page does not visibly display the current release label: ' + relative,
  );
}
assert.deepEqual(stale, [], 'Stale release labels remain in compiled HTML: ' + stale.join('; '));
console.log('Compiled release labels normalized: ' + updatedLabels + ' stale labels updated in ' +
  updatedFiles + '/' + files.length + ' HTML pages to ' + version +
  '; homepage, D4RK L00P3R, Sound Garden and standalone STRATUM V are mandatory.');
