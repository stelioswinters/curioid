#!/usr/bin/env node
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const origin = 'https://stelioswinters.github.io';
const retiredProjectHost = ['curioid', '.pages', '.dev'].join('');
const retiredCreatorHost = ['swinters', '.pages', '.dev'].join('');
const retiredProjectPattern = new RegExp('https?:\\/\\/' + retiredProjectHost.replaceAll('.', '\\.') + '(?=\\/|\\b)', 'gi');
const retiredCreatorPattern = new RegExp('https?:\\/\\/' + retiredCreatorHost.replaceAll('.', '\\.') + '(?=\\/|\\b)', 'gi');
const retiredProjectOrigin = 'https://' + retiredProjectHost;
const retiredCreatorOrigin = 'https://' + retiredCreatorHost;
const originMappings = [
  [retiredProjectOrigin + '/curioid', origin],
  [retiredProjectOrigin, origin],
  [retiredCreatorOrigin, origin + '/creator'],
  ['https://www.stelioswinters.com/curioid', origin],
  ['https://stelioswinters.com/curioid', origin],
  ['http://www.stelioswinters.com/curioid', origin],
  ['http://stelioswinters.com/curioid', origin],
  ['https://www.stelioswinters.com', origin + '/creator'],
  ['https://stelioswinters.com', origin + '/creator'],
  ['http://www.stelioswinters.com', origin + '/creator'],
  ['http://stelioswinters.com', origin + '/creator'],
  ['https://www.stelioswinters.github.io/curioid', origin],
  ['https://stelioswinters.github.io/curioid', origin],
  ['http://stelioswinters.github.io/curioid', origin],
];
let pages = 0;
let changedPages = 0;
let metadataRefs = 0;

function routeFor(relativePath) {
  const relative = relativePath.split(path.sep).join('/');
  if (relative === 'index.html') return '/';
  if (relative.endsWith('/index.html')) return '/' + relative.slice(0, -'index.html'.length);
  return '/' + relative;
}
function replaceCanonicalTag(html, canonical) {
  let found = false;
  const updated = html.replace(/<link\b[^>]*>/gi, tag => {
    if (!/\brel\s*=\s*(["'])canonical\1/i.test(tag)) return tag;
    if (found) return '';
    found = true;
    metadataRefs += 1;
    return '<link rel="canonical" href="' + canonical + '">';
  });
  if (found) return updated;
  if (!/<head\b[^>]*>/i.test(updated)) throw new Error('HTML page has no head element for canonical metadata.');
  metadataRefs += 1;
  return updated.replace(/<head\b[^>]*>/i, tag => tag + '<link rel="canonical" href="' + canonical + '">');
}
async function walk(directory, relativeDirectory = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    const relative = path.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) { await walk(absolute, relative); continue; }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.html')) continue;
    pages += 1;
    const canonical = origin + routeFor(relative);
    const original = await readFile(absolute, 'utf8');
    let updated = original;
    for (const [oldOrigin, newOrigin] of originMappings) {
      const count = updated.split(oldOrigin).length - 1;
      if (count) { updated = updated.replaceAll(oldOrigin, newOrigin); metadataRefs += count; }
    }
    const beforeRetired = updated;
    updated = updated.replace(retiredProjectPattern, origin).replace(retiredCreatorPattern, origin + '/creator');
    if (updated !== beforeRetired) metadataRefs += 1;
    updated = replaceCanonicalTag(updated, canonical);
    updated = updated.replace(/<meta\b[^>]*>/gi, tag => {
      if (!/\bproperty\s*=\s*(["'])og:url\1/i.test(tag)) return tag;
      metadataRefs += 1;
      return '<meta property="og:url" content="' + canonical + '">';
    });
    updated = updated.replace(
      /(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
      (whole, open, body, close) => {
        let next = body;
        for (const [oldOrigin, newOrigin] of originMappings) next = next.replaceAll(oldOrigin, newOrigin);
        next = next.replace(retiredProjectPattern, origin).replace(retiredCreatorPattern, origin + '/creator');
        try {
          const value = JSON.parse(next);
          const rewrite = node => {
            if (Array.isArray(node)) { node.forEach(rewrite); return; }
            if (!node || typeof node !== 'object') return;
            for (const key of ['url', '@id', 'mainEntityOfPage']) {
              if (typeof node[key] === 'string') {
                try {
                  const parsed = new URL(node[key]);
                  if (parsed.hostname === 'stelioswinters.com' || parsed.hostname === 'www.stelioswinters.com') node[key] = canonical;
                  if (parsed.hostname === retiredProjectHost) node[key] = origin;
                  if (parsed.hostname === retiredCreatorHost) node[key] = origin + '/creator';
                } catch {}
              }
            }
            Object.values(node).forEach(rewrite);
          };
          rewrite(value);
          next = JSON.stringify(value);
        } catch { /* Leave non-JSON script bodies untouched. */ }
        return open + next + close;
      });
    const canonicalTag = [...updated.matchAll(/<link\b[^>]*>/gi)]
      .map(match => match[0])
      .find(tag => /\brel\s*=\s*(["'])canonical\1/i.test(tag));
    const canonicalHref = canonicalTag?.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
    if (canonicalHref !== canonical) throw new Error('Canonical URL is not aligned to the GitHub Pages route: ' + relative + ' expected ' + canonical);
    if (retiredProjectPattern.test(updated) || retiredCreatorPattern.test(updated)) {
      throw new Error('A retired Pages host remains in HTML: ' + relative);
    }
    if (updated !== original) { await writeFile(absolute, updated, 'utf8'); changedPages += 1; }
  }
}

await walk(dist);
if (!pages) throw new Error('No HTML pages were found for canonical URL validation.');
console.log('GitHub Pages canonical URL alignment passed: ' + pages + ' HTML pages inspected; ' +
  metadataRefs + ' metadata references normalized across ' + changedPages + ' pages.');
