#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const distRoot = path.resolve(process.argv[2] || 'dist');
const bundlePath = path.join(distRoot, 'generated', 'doors98.js');
if (!fs.existsSync(bundlePath)) {
  throw new Error('Production Doors98 bundle is missing: ' + bundlePath);
}

const before = 'return "/curioid/" + dep;';
const after = 'return "/curioid/generated/" + dep;';
const source = fs.readFileSync(bundlePath, 'utf8');
const occurrences = source.split(before).length - 1;

if (occurrences === 0) {
  if (source.includes(after)) {
    console.log('Doors98 lazy chunk preloads already resolve from /curioid/generated/.');
    process.exit(0);
  }
  throw new Error('Expected Doors98 Vite preload base was not found. Refusing to rewrite an unknown bundle.');
}
if (occurrences !== 1) {
  throw new Error('Expected one Doors98 preload base, found ' + occurrences + '. Refusing an ambiguous rewrite.');
}

const corrected = source.replace(before, after);
fs.writeFileSync(bundlePath, corrected);
console.log('Patched Doors98 preload base so lazy chunks resolve from /curioid/generated/chunks/.');
