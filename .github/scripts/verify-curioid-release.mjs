#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(process.argv[2] ?? 'website/v2');
const distRoot = path.join(projectRoot, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const expected = 'CURIOID v' + pkg.version;
const stale = 'CURIOID v0.3.642';
const requiredPages = [
  'index.html',
  'apps/dark-looper/index.html',
  'apps/sound-garden/index.html',
  'apps/doors98/index.html',
  'apps/duo/index.html',
  'apps/hypnograft/index.html',
  'apps/umbra/index.html',
  'apps/throat-lab/index.html',
  'apps/aether/index.html',
  'apps/echonoise/index.html',
  'apps/spark-palace/index.html',
];

const missing = [];
const stalePages = [];
const unversionedPages = [];
for (const relativePath of requiredPages) {
  const fullPath = path.join(distRoot, relativePath);
  if (!fs.existsSync(fullPath)) {
    missing.push(relativePath);
    continue;
  }
  const html = fs.readFileSync(fullPath, 'utf8');
  if (html.includes(stale)) stalePages.push(relativePath);
  if (!html.includes(expected)) unversionedPages.push(relativePath);
}

if (missing.length || stalePages.length || unversionedPages.length) {
  if (missing.length) console.error('Missing pages: ' + missing.join(', '));
  if (stalePages.length) console.error('Stale release labels: ' + stalePages.join(', '));
  if (unversionedPages.length) console.error('Current release label absent: ' + unversionedPages.join(', '));
  process.exit(1);
}

console.log('Release check passed: ' + requiredPages.length + ' compiled pages carry ' + expected + ' and no stale v0.3.642 label.');
