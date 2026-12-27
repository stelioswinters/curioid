#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website');
const emDash = String.fromCharCode(0x2014);
const textExtensions = new Set([
  '.astro', '.css', '.html', '.js', '.json', '.md', '.mjs', '.sh',
  '.svg', '.toml', '.ts', '.tsx', '.txt', '.webmanifest', '.xml', '.yaml', '.yml',
]);
const specialFile = path.join(root, 'v2/scripts/build-vanta-deck.mjs');
let scanned = 0;
let changedFiles = 0;
let replacedCharacters = 0;

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['.git', 'node_modules', '.astro', 'dist', 'coverage'].includes(entry.name)) walk(file);
      continue;
    }
    if (!entry.isFile() || !textExtensions.has(path.extname(entry.name).toLowerCase())) continue;
    scanned += 1;
    const original = fs.readFileSync(file, 'utf8');
    if (original.includes('\0')) continue;
    let content = original;
    if (file === specialFile) {
      content = content
        .replaceAll(".replaceAll('—', '-')", ".replaceAll(String.fromCharCode(0x2014), '-')")
        .replaceAll("source.includes('—')", "source.includes(String.fromCharCode(0x2014))");
    }
    const matches = content.split(emDash).length - 1;
    if (matches === 0) continue;
    content = content.replaceAll(emDash, '-');
    fs.writeFileSync(file, content, 'utf8');
    changedFiles += 1;
    replacedCharacters += matches;
  }
}

if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  throw new Error('Source directory does not exist: ' + root);
}
walk(root);
console.log('Copy cleanup complete: ' + scanned + ' text files scanned, ' + replacedCharacters + ' em dashes replaced in ' + changedFiles + ' files.');
