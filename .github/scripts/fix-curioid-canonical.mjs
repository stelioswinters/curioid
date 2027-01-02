#!/usr/bin/env node
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
let pages = 0;
let changedPages = 0;
let metadataRefs = 0;

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) { await walk(fullPath); continue; }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.html')) continue;
    pages++;
    const original = await readFile(fullPath, 'utf8');
    let changed = false;
    const oldOrigins = ['https://stelioswinters.com/curioid', 'https://stelioswinters.github.io/curioid', 'https://stelioswinters.github.io/curioid'];
    const newOrigin = 'https://stelioswinters.github.io';
    const updateTag = tag => {
      let rewritten = tag;
      for (const oldOrigin of oldOrigins) rewritten = rewritten.replaceAll(oldOrigin, newOrigin);
      if (rewritten !== tag) { changed = true; metadataRefs++; }
      return rewritten;
    };
    let updated = original.replace(/<(?:link|meta)\b[^>]*>/gi, updateTag);
    updated = updated.replace(/(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi, (whole, open, body, close) => {
      let next = body;
      for (const oldOrigin of oldOrigins) next = next.replaceAll(oldOrigin, newOrigin);
      if (next !== body) { changed = true; metadataRefs++; }
      return open + next + close;
    });
    if (changed) { await writeFile(fullPath, updated, 'utf8'); changedPages++; }
  }
}

await walk(dist);
const homepage = await readFile(path.join(dist, 'index.html'), 'utf8');
if (!/rel=["']canonical["']\s+href=["']https:\/\/curioid\.pages\.dev\//i.test(homepage)) {
  throw new Error('Homepage canonical URL is not aligned to https://stelioswinters.github.io/.');
}
if (/<link\b[^>]*rel=["']canonical["'][^>]*href=["']https:\/\/stelioswinters\.github\.io/i.test(homepage)) {
  throw new Error('Stale GitHub Pages canonical URL remains on the homepage.');
}
console.log('Canonical URL alignment passed for https://stelioswinters.github.io/: ' + pages + ' HTML pages inspected; ' + metadataRefs + ' canonical/social metadata references rewritten across ' + changedPages + ' pages.');
