#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const canonicalOrigin = 'https://curioid.pages.dev';
const canonicalHost = 'curioid.pages.dev';
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  throw new Error('Production Pages output is missing index.html: ' + dist);
}

const textExtensions = new Set([
  '.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.css', '.txt', '.xml',
  '.svg', '.webmanifest', '.map', '.md', '.yaml', '.yml', '.toml', '.webmanifest',
]);
const isText = file => textExtensions.has(path.extname(file).toLowerCase()) ||
  ['_headers', '_redirects', '_routes.json'].includes(path.basename(file));
const walk = (directory, output = []) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute, output);
    else if (entry.isFile() && isText(absolute)) output.push(absolute);
  }
  return output;
};
const relative = file => path.relative(dist, file).split(path.sep).join('/');

const forbidden = [
  { label: 'retired custom domain', pattern: /(?:^|[^A-Za-z0-9.-])(?:www\.)?stelioswinters\.com(?:$|[^A-Za-z0-9.-])/gi },
  { label: 'GitHub Pages fallback', pattern: /(?:^|[^A-Za-z0-9.-])stelioswinters\.github\.io(?:$|[^A-Za-z0-9.-])/gi },
];
const violations = [];
const files = walk(dist);
for (const file of files) {
  const contents = fs.readFileSync(file, 'utf8');
  for (const item of forbidden) {
    item.pattern.lastIndex = 0;
    const matches = [...contents.matchAll(item.pattern)];
    if (matches.length) {
      violations.push({
        file: relative(file),
        host: item.label,
        count: matches.length,
        lineNumbers: [...new Set(matches.map(match =>
          contents.slice(0, match.index).split('\n').length
        ))].slice(0, 12),
      });
    }
  }
}
if (violations.length) {
  throw new Error('Published Pages output contains retired/non-canonical origins: ' + JSON.stringify(violations));
}

const homepage = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
assert.ok(
  new RegExp('<link\\s+rel=["\\']canonical["\\']\\s+href=["\\']' + canonicalOrigin.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&') + '/["\\']', 'i').test(homepage),
  'Homepage canonical URL must point to ' + canonicalOrigin + '/',
);
assert.ok(homepage.includes('og:url') && homepage.includes(canonicalOrigin + '/'),
  'Homepage social canonical URL must use the Pages origin.');

for (const required of [
  'robots.txt',
  'sitemap.xml',
  'manifest.webmanifest',
  'service-worker-current.js',
  'curioid-release.json',
  '.well-known/curioid-release.json',
  'apps/duo/index.html',
  'games/spark-palace.html',
  'generated/chunks',
]) {
  const target = path.join(dist, required);
  if (!fs.existsSync(target)) throw new Error('Required canonical Pages asset is missing: ' + required);
}
const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'));
assert.equal(manifest.start_url, '/', 'PWA start_url must use the Pages root.');
assert.equal(manifest.scope, '/', 'PWA scope must use the Pages root.');

for (const [file, selector] of [
  ['apps/duo/index.html', /const trusted = new Set\(\[([^\]]*)\]\);/],
  ['games/spark-palace.html', /const trusted = new Set\(\[([^\]]*)\]\);/],
]) {
  const source = fs.readFileSync(path.join(dist, file), 'utf8');
  const match = source.match(selector);
  assert.ok(match, file + ' is missing its parent-origin allowlist.');
  assert.equal(match[1].trim(), '"' + canonicalOrigin + '"',
    file + ' must trust only ' + canonicalOrigin + '.');
}

console.log(
  'Pages-only origin closure passed: ' + files.length +
  ' published text assets scanned; no retired .com hostname or GitHub Pages fallback remains; ' +
  'canonical, social metadata, sitemap, manifest, service worker, release markers, DUO and Spark Palace all use ' +
  canonicalHost + '.',
);
