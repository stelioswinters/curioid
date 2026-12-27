#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website');
const emDash = String.fromCharCode(0x2014);
const textExtensions = new Set([
  '.astro', '.css', '.html', '.js', '.json', '.md', '.mjs', '.sh',
  '.map', '.svg', '.toml', '.ts', '.tsx', '.txt', '.webmanifest', '.xml', '.yaml', '.yml',
]);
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
    const normalizedPath = file.split(path.sep).join('/');
    if (normalizedPath.endsWith('/apps/duo/duo-property-rush.js')) continue;
    if (original.includes(String.fromCharCode(0))) continue;
    let content = original;
    if (file.endsWith(path.join('v2', 'scripts', 'build-vanta-deck.mjs'))) {
      let convertedCalls = 0;
      let convertedChecks = 0;
      for (const quote of [String.fromCharCode(39), String.fromCharCode(34)]) {
        const literal = quote + emDash + quote;
        const call = '.replaceAll(' + literal + ', ' + quote + '-' + quote + ')';
        const check = 'source.includes(' + literal + ')';
        const nextContent = content
          .replaceAll(call, ".replaceAll(String.fromCharCode(0x2014), '-')")
          .replaceAll(check, 'source.includes(String.fromCharCode(0x2014))');
        if (nextContent !== content) {
          if (nextContent.includes(".replaceAll(String.fromCharCode(0x2014), '-')")) convertedCalls = 1;
          if (nextContent.includes('source.includes(String.fromCharCode(0x2014))')) convertedChecks = 1;
        }
        content = nextContent;
      }
      if (convertedCalls !== 1 || convertedChecks !== 1) {
        throw new Error('Expected direct em-dash normalization and validation in ' + file);
      }
    }
    const matches = content.split(emDash).length - 1;
    if (matches === 0 && content === original) continue;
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
