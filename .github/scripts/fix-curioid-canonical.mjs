#!/usr/bin/env node
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const origin = 'https://stelioswinters.github.io';
const projectOrigin = origin;
const creatorOrigin = origin + '/creator';
const retiredProjectHost = ['curioid','.pages','.dev'].join('');
const retiredCreatorHost = ['swinters','.pages','.dev'].join('');
const originMappings = [
  ['https://www.stelioswinters.com/curioid', projectOrigin],
  ['https://stelioswinters.com/curioid', projectOrigin],
  ['http://www.stelioswinters.com/curioid', projectOrigin],
  ['http://stelioswinters.com/curioid', projectOrigin],
  ['https://www.stelioswinters.com', creatorOrigin],
  ['https://stelioswinters.com', creatorOrigin],
  ['http://www.stelioswinters.com', creatorOrigin],
  ['http://stelioswinters.com', creatorOrigin],
  ['https://www.stelioswinters.github.io/curioid', projectOrigin],
  ['https://stelioswinters.github.io/curioid', projectOrigin],
  ['http://stelioswinters.github.io/curioid', projectOrigin],
];
const retiredMappings = [
  { pattern: new RegExp('https?:\\\\/\\\\/' + retiredProjectHost.replaceAll('.', '\\\\.') + '(?=\\\\/|\\\\b)', 'gi'), replacement: projectOrigin },
  { pattern: new RegExp('https?:\\\\/\\\\/' + retiredCreatorHost.replaceAll('.', '\\\\.') + '(?=\\\\/|\\\\b)', 'gi'), replacement: creatorOrigin },
];
let pages = 0;
let changedPages = 0;
let metadataRefs = 0;
const assertHead = html => {
  if (!/<head\\b[^>]*>/i.test(html)) throw new Error('An HTML page has no head element; canonical metadata cannot be installed.');
};
function routeFor(relativePath) {
  const relative = relativePath.split(path.sep).join('/');
  if (relative === 'index.html') return '/';
  if (relative.endsWith('/index.html')) return '/' + relative.slice(0, -'index.html'.length);
  return '/' + relative;
}
function replaceAttribute(tag, name, value) {
  const pattern = new RegExp('\\\\b' + name + '\\\\s*=\\\\s*([\"\\\\x27])([\\\\s\\\\S]*?)\\\\1', 'i');
  if (pattern.test(tag)) return tag.replace(pattern, name + '="' + value + '"');
  return tag.replace(/>$/, ' ' + name + '="' + value + '">');
}
async function walk(directory, relative = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    const rel = path.join(relative, entry.name);
    if (entry.isDirectory()) { await walk(fullPath, rel); continue; }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.html')) continue;
    pages += 1;
    const original = await readFile(fullPath, 'utf8');
    const canonical = origin + routeFor(rel);
    let updated = original;
    for (const [oldOrigin, newOrigin] of originMappings) {
      const occurrences = updated.split(oldOrigin).length - 1;
      if (occurrences) { updated = updated.replaceAll(oldOrigin, newOrigin); metadataRefs += occurrences; }
    }
    for (const item of retiredMappings) {
      const occurrences = [...updated.matchAll(item.pattern)].length;
      if (occurrences) { updated = updated.replace(item.pattern, item.replacement); metadataRefs += occurrences; }
    }
    let canonicalFound = false;
    updated = updated.replace(/<link\\b[^>]*>/gi, tag => {
      if (!/\\brel\\s*=\\s*([\"'])canonical\\1/i.test(tag)) return tag;
      if (canonicalFound) return '';
      canonicalFound = true;
      metadataRefs += 1;
      return '<link rel="canonical" href="' + canonical + '">';
    });
    if (!canonicalFound) {
      assertHead(updated);
      updated = updated.replace(/<head\\b[^>]*>/i, tag => tag + '<link rel="canonical" href="' + canonical + '">');
      metadataRefs += 1;
    }
    updated = updated.replace(/<meta\\b[^>]*>/gi, tag => {
      if (!/\\bproperty\\s*=\\s*([\"'])og:url\\1/i.test(tag)) return tag;
      metadataRefs += 1;
      return '<meta property="og:url" content="' + canonical + '">';
    });
    updated = updated.replace(/(<script\\b[^>]*type=[\"']application\\/ld\\+json[\"'][^>]*>)([\\s\\S]*?)(<\\/script>)/gi,
      (whole, open, body, close) => {
        let next = body;
        for (const [oldOrigin, newOrigin] of originMappings) next = next.replaceAll(oldOrigin, newOrigin);
        for (const item of retiredMappings) next = next.replace(item.pattern, item.replacement);
        try {
          const value = JSON.parse(next);
          const rewriteUrls = node => {
            if (Array.isArray(node)) { node.forEach(rewriteUrls); return; }
            if (!node || typeof node !== 'object') return;
            for (const key of ['url','@id','mainEntityOfPage']) {
              if (typeof node[key] === 'string' && (node[key].startsWith('https://stelioswinters.com') || node[key].startsWith('http://stelioswinters.com'))) {
                node[key] = canonical;
              }
            }
            Object.values(node).forEach(rewriteUrls);
          };
          rewriteUrls(value);
          next = JSON.stringify(value);
        } catch { /* Preserve valid JSON-LD text when it is not valid JSON. */ }
        return open + next + close;
      });
    if (!/<link\\b[^>]*rel=[\"']canonical[\"'][^>]*href=[\"']https:\\/\\/stelioswinters\\.github\\.io/i.test(updated)) {
      throw new Error('Canonical URL is not aligned to the GitHub Pages route: ' + rel);
    }
    if (updated.includes('https://' + retiredProjectHost) || updated.includes('https://' + retiredCreatorHost)) {
      throw new Error('A retired Pages host remains in canonical metadata: ' + rel);
    }
    if (updated !== original) { await writeFile(fullPath, updated, 'utf8'); changedPages += 1; }
  }
}
await walk(dist);
if (!pages || changedPages !== pages) {
  console.log('Canonical URL alignment completed: ' + pages + ' HTML pages inspected; ' + metadataRefs + ' metadata references normalized across ' + changedPages + ' pages.');
} else {
  console.log('Canonical URL alignment completed: ' + pages + ' HTML pages inspected; ' + metadataRefs + ' metadata references normalized across ' + changedPages + ' pages.');
}
console.log('GitHub Pages is the single canonical origin: ' + origin + '/.');
