#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website/v2');
const emDash = String.fromCharCode(0x2014);
const targets = [
  path.join(root, 'public/apps/duo/duo-property-rush.js'),
  path.join(root, 'dist/apps/duo/duo-property-rush.js'),
];
let replacements = 0;
for (const file of targets) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error('Expected DUO output copy is missing: ' + file);
  }
  const original = fs.readFileSync(file, 'utf8');
  const count = original.split(emDash).length - 1;
  if (count === 0) throw new Error('Expected protected DUO display separators were not found in ' + file);
  const updated = original.replaceAll(emDash, '/');
  if (updated.includes(emDash)) throw new Error('DUO output still contains an em dash: ' + file);
  fs.writeFileSync(file, updated, 'utf8');
  replacements += count;
}
console.log('DUO output cleanup complete: ' + replacements + ' protected display separators normalized across ' + targets.length + ' copies.');
