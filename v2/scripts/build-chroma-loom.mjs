import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const v2Root = resolve(here, '..');
const repositoryRoot = resolve(v2Root, '..');
const outputRoot = resolve(v2Root, 'public/apps/chroma-loom');
const files = [
  'chroma-loom.html',
  'apps/creative/chroma-loom-app.js',
  'assets/curioid-page-content-fit.css',
  'assets/curioid-ui-foundation.css',
  'apps/tools/visitor-toolbox.css',
  'apps/tools/visitor-toolbox.js',
];
const html = await readFile(resolve(repositoryRoot, 'chroma-loom.html'), 'utf8');
const tags = [...html.matchAll(/<(?:script|link)\b[^>]*>/gi)].map(match => match[0]);

function normalizedReference(value) {
  return value.split('?')[0].replace(/^\.?\//, '');
}
function referenceTag(path) {
  return tags.find(tag => {
    const value = tag.match(/(?:src|href)=["']([^"']+)["']/i)?.[1];
    return value && normalizedReference(value) === path;
  });
}
function verifyTag(path, source, tag) {
  if (!tag) throw new Error('No HTML resource reference found for ' + path);
  const integrity = tag.match(/\bintegrity=["']([^"']+)["']/i)?.[1];
  if (!integrity) throw new Error('Missing reviewed SRI for ' + path);
  const split = integrity.indexOf('-');
  const algorithm = integrity.slice(0, split);
  assert.ok(['sha256', 'sha384', 'sha512'].includes(algorithm), 'Unsupported SRI algorithm: ' + path);
  const expected = integrity.slice(split + 1);
  const actual = createHash(algorithm).update(source).digest('base64');
  assert.equal(actual, expected, 'Chroma Loom source integrity mismatch: ' + path);
  const queryHash = tag.match(/[?&]v=sha256-([a-f0-9]{64})/i)?.[1];
  if (queryHash) {
    const actualQuery = createHash('sha256').update(source).digest('hex');
    assert.equal(actualQuery, queryHash, 'Chroma Loom asset cache key mismatch: ' + path);
  }
}
const copied = [];
for (const path of files) {
  const sourcePath = resolve(repositoryRoot, path);
  const targetPath = resolve(outputRoot, path);
  const relativeTarget = relative(outputRoot, targetPath);
  assert.ok(relativeTarget && relativeTarget !== '..' && !relativeTarget.startsWith('..' + sep),
    'Unsafe Chroma Loom output path: ' + path);
  const source = await readFile(sourcePath);
  if (path !== 'chroma-loom.html') verifyTag(path, source, referenceTag(path));
  await mkdir(dirname(targetPath), { recursive: true });
  await copyFile(sourcePath, targetPath);
  const output = await readFile(targetPath);
  assert.ok(source.equals(output), 'Chroma Loom package changed original source bytes: ' + path);
  copied.push({ path, bytes: source.byteLength });
}
for (const tag of tags) {
  const value = tag.match(/(?:src|href)=["']([^"']+)["']/i)?.[1];
  if (!value) continue;
  const path = normalizedReference(value);
  if (!/^(?:https?:|data:|blob:|#)/i.test(path)) {
    assert.ok(files.includes(path), 'Chroma Loom local dependency is not packaged: ' + path);
  }
}
assert.ok(!html.includes('\u2014'), 'The original Chroma Loom HTML contains an em dash.');
console.log('Chroma Loom package verified: ' + copied.length + ' exact-source files, all SRI and cache hashes intact, ' +
  copied.reduce((sum, item) => sum + item.bytes, 0) + ' bytes. The local-only game and original legacy route are preserved.');
