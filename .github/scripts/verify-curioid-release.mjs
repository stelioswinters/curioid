#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(process.argv[2] ?? 'website/v2');
const distRoot = path.join(projectRoot, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const expected = 'CURIOID v' + pkg.version;
const releaseLabelPattern = /CURIOID v\\d+\\.\\d+\\.\\d+/g;
const manifestPath = path.join(projectRoot, '.curioid-release-pages.json');

if (!fs.existsSync(manifestPath)) {
  throw new Error('Release-page verification manifest was not produced by build preparation.');
}

const releasePages = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(releasePages) || !releasePages.length) {
  throw new Error('Release-page verification manifest is empty or invalid.');
}
for (const required of ['apps/dark-looper/index.html', 'apps/sound-garden/index.html']) {
  if (!releasePages.includes(required)) {
    throw new Error('Required versioned app page is absent from verification manifest: ' + required);
  }
}

const missing = [];
const stalePages = [];
const unversionedPages = [];
for (const relativePath of releasePages) {
  if (typeof relativePath !== 'string' || relativePath.startsWith('/') || relativePath.includes('..')) {
    throw new Error('Unsafe path in release verification manifest: ' + String(relativePath));
  }
  const fullPath = path.join(distRoot, relativePath);
  if (!fs.existsSync(fullPath)) {
    missing.push(relativePath);
    continue;
  }
  const html = fs.readFileSync(fullPath, 'utf8');
  const visibleLabels = [...html.matchAll(releaseLabelPattern)].map(match => match[0]);
  const mismatchedLabels = visibleLabels.filter(label => label !== expected);
  if (mismatchedLabels.length) stalePages.push(relativePath + ' (' + [...new Set(mismatchedLabels)].join(', ') + ')');
  if (!visibleLabels.includes(expected)) unversionedPages.push(relativePath);
}

if (missing.length || stalePages.length || unversionedPages.length) {
  if (missing.length) console.error('Missing versioned pages: ' + missing.join(', '));
  if (stalePages.length) console.error('Stale release labels: ' + stalePages.join(', '));
  if (unversionedPages.length) console.error('Current release label absent: ' + unversionedPages.join(', '));
  process.exit(1);
}

console.log('Release check passed: ' + releasePages.length + ' compiled pages carry only the current visible label ' + expected + '.');
