#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website');
const roots = [
  path.join(root, 'spark-palace.html'),
  path.join(root, 'v2', 'src'),
  path.join(root, 'v2', 'public'),
];
const allowed = /\.(?:html?|astro|js|mjs|cjs|ts|json)$/i;
const needles = [
  'spark-palace-host-status',
  'spark-palace-game',
  'House Chips',
  'expectedParentOrigin',
  'postMessage',
  'indexedDB',
  'ledger',
  'wallet',
];
const files = new Set();

function collect(target) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    if (allowed.test(target) && stat.size <= 3_000_000) files.add(target);
    return;
  }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.astro' || entry.name === 'dist') continue;
    const child = path.join(target, entry.name);
    if (entry.isDirectory()) collect(child);
    else if (entry.isFile() && allowed.test(entry.name)) {
      const size = fs.statSync(child).size;
      if (size <= 3_000_000) files.add(child);
    }
  }
}

for (const target of roots) collect(target);

let matchingFiles = 0;
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const hits = [];
  for (const needle of needles) {
    let cursor = 0;
    let count = 0;
    while ((cursor = source.indexOf(needle, cursor)) >= 0 && count < 3) {
      hits.push({ needle, index: cursor });
      cursor += needle.length;
      count += 1;
    }
  }
  if (!hits.length) continue;
  matchingFiles += 1;
  const counts = Object.create(null);
  for (const hit of hits) counts[hit.needle] = (counts[hit.needle] || 0) + 1;
  console.log('SPARK PALACE SOURCE ' + path.relative(root, file) + ' (' + source.length + ' chars): ' +
    Object.entries(counts).map(function(entry){return entry[0] + '=' + entry[1];}).join(', '));
  if (process.argv.includes('--verbose')) {
    const unique = [];
    for (const hit of hits.sort((a, b) => a.index - b.index)) {
      if (unique.some(value => Math.abs(value.index - hit.index) < 280)) continue;
      unique.push(hit);
    }
    for (const hit of unique.slice(0, 12)) {
      const before = Math.max(0, hit.index - 420);
      const after = Math.min(source.length, hit.index + 720);
      console.log('\n--- ' + hit.needle + ' @ ' + hit.index + ' ---');
      console.log(source.slice(before, after).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n'));
    }
  }
}

const exactPreviewModules = [...files].filter(file => {
  const name = path.basename(file).toLowerCase();
  return name === 'sandbox-preview-runtime.mjs' || name === 'sandbox-preview-frame.ts';
}).sort((a,b)=>a.localeCompare(b));
if (exactPreviewModules.length !== 2) {
  throw new Error('Expected the two exact extracted Sandbox renderer source modules; found ' + exactPreviewModules.length + '.');
}
for (const file of exactPreviewModules) {
  console.log('\n=== EXACT SANDBOX PREVIEW MODULE ' + path.relative(root,file) + ' ===');
  console.log(fs.readFileSync(file,'utf8'));
  console.log('=== END SANDBOX PREVIEW MODULE ===');
}

if (!matchingFiles) {
  console.error('No Spark Palace host, wallet, ledger, or iframe source markers were found under ' + root);
  process.exitCode = 1;
} else {
  console.log('Spark Palace source inspection complete: ' + matchingFiles + ' files contain host/bridge markers across ' + files.size + ' inspected files.' + (process.argv.includes('--verbose') ? ' Detailed windows printed.' : ' Use --verbose for source windows.'));
}
