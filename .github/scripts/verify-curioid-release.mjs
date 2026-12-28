#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(process.argv[2] ?? 'website/v2');
const distRoot = path.join(projectRoot, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const expected = 'CURIOID v' + pkg.version;
const expectedControl = 'CURIOID / WEBSITE CONTROL v' + pkg.version;
const isCurrentLabel = label => label === expected || label === expectedControl;
const releaseLabelPattern = /CURIOID\s*\/\s*WEBSITE CONTROL\s+v\d+\.\d+\.\d+|CURIOID v\d+\.\d+\.\d+/g;
function visibleText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/\s+/g, ' ');
}
const manifestPath = path.join(projectRoot, '.curioid-release-pages.json');

if (!fs.existsSync(manifestPath)) {
  throw new Error('Release-page verification manifest was not produced by build preparation.');
}

const releasePages = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(releasePages) || !releasePages.length) {
  throw new Error('Release-page verification manifest is empty or invalid.');
}
for (const required of ['apps/dark-looper/index.html', 'apps/sound-garden/index.html', 'games/stratum-v.html']) {
  if (!releasePages.includes(required)) {
    throw new Error('Required versioned app page is absent from verification manifest: ' + required);
  }
}

const requiredVersionedPages = new Set([
  'index.html',
  'apps/dark-looper/index.html',
  'apps/sound-garden/index.html',
  'games/stratum-v.html',
]);
const missing = [];
const stalePages = [];
const unversionedPages = [];
let versionedPageCount = 0;
for (const relativePath of releasePages) {
  if (typeof relativePath !== 'string' || relativePath.startsWith('/') || relativePath.includes('..')) {
    throw new Error('Unsafe path in release verification manifest: ' + String(relativePath));
  }
  const fullPath = path.join(distRoot, relativePath);
  if (!fs.existsSync(fullPath)) {
    if (requiredVersionedPages.has(relativePath)) missing.push(relativePath);
    continue;
  }
  const html = fs.readFileSync(fullPath, 'utf8');
  const renderedText = visibleText(html);
  const visibleLabels = [...renderedText.matchAll(releaseLabelPattern)].map(match => match[0]);
  if (!visibleLabels.length) {
    if (requiredVersionedPages.has(relativePath)) unversionedPages.push(relativePath);
    continue;
  }
  versionedPageCount += 1;
  const mismatchedLabels = visibleLabels.filter(label => !isCurrentLabel(label));
  if (mismatchedLabels.length) stalePages.push(relativePath + ' (' + [...new Set(mismatchedLabels)].join(', ') + ')');
  if (requiredVersionedPages.has(relativePath) && !visibleLabels.some(isCurrentLabel)) {
    unversionedPages.push(relativePath);
  }
}

if (missing.length || stalePages.length || unversionedPages.length) {
  if (missing.length) console.error('Missing versioned pages: ' + missing.join(', '));
  if (stalePages.length) console.error('Stale release labels: ' + stalePages.join(', '));
  if (unversionedPages.length) console.error('Current release label absent: ' + unversionedPages.join(', '));
  process.exit(1);
}

console.log('Release check passed: ' + versionedPageCount + ' compiled pages display only current release labels ' + expected + ' or ' + expectedControl + '; homepage and branded app labels verified.');
