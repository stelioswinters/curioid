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
const textExtensions = new Set([
  '.astro', '.css', '.html', '.js', '.json', '.map', '.md', '.mjs', '.sh',
  '.svg', '.toml', '.ts', '.tsx', '.txt', '.webmanifest', '.xml', '.yaml', '.yml',
]);
let generatedReplacements = 0;
let generatedFiles = 0;
function normalizeDist(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', '.astro', 'coverage'].includes(entry.name)) normalizeDist(file);
      continue;
    }
    if (!entry.isFile() || !textExtensions.has(path.extname(entry.name).toLowerCase())) continue;
    const source = fs.readFileSync(file, 'utf8');
    if (source.includes(String.fromCharCode(0))) continue;
    const count = source.split(emDash).length - 1;
    if (count === 0) continue;
    fs.writeFileSync(file, source.replaceAll(emDash, '-'), 'utf8');
    generatedReplacements += count;
    generatedFiles += 1;
  }
}
normalizeDist(path.join(root, 'dist'));
console.log('Production copy cleanup complete: ' + replacements + ' protected DUO separators normalized; ' + generatedReplacements + ' generated em dashes removed from ' + generatedFiles + ' output files.');
