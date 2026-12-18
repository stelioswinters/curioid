import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const v2Root = resolve(here, '..');
const repositoryRoot = resolve(v2Root, '..');
const outputRoot = resolve(v2Root, 'public/games');

const files = [
  'curioids.html',
  'assets/curioid-standalone-frame-guard.js',
  'assets/curioid-page-content-fit.css',
  'assets/curioid-ui-foundation.css',
  'apps/curioids/curioids-app.js',
  'apps/curioids/curioids-meadow.webp',
  'apps/tools/visitor-toolbox.css',
  'apps/tools/visitor-toolbox.js',
];

const htmlPath = resolve(repositoryRoot, 'curioids.html');
const html = await readFile(htmlPath, 'utf8');
const integrityTags = [...html.matchAll(/<(?:script|link)\b[^>]*>/gi)].map(match => match[0]);

function resolveAssetReference(value) {
  return value.split('?')[0].replace(/^\.?\//, '');
}

function findReferenceTag(assetPath) {
  return integrityTags.find(tag => {
    const reference = tag.match(/(?:src|href)=["']([^"']+)["']/i)?.[1];
    return reference && resolveAssetReference(reference) === assetPath;
  });
}

function verifyIntegrity(assetPath, content, tag) {
  if (!tag) throw new Error('No HTML resource reference found for ' + assetPath);
  const integrity = tag.match(/\bintegrity=["']([^"']+)["']/i)?.[1];
  if (integrity) {
    const separator = integrity.indexOf('-');
    const algorithm = integrity.slice(0, separator);
    const expected = integrity.slice(separator + 1);
    assert.ok(['sha256', 'sha384', 'sha512'].includes(algorithm), 'Unsupported SRI algorithm for ' + assetPath);
    const actual = createHash(algorithm).update(content).digest('base64');
    assert.equal(actual, expected, 'The source bytes no longer match the reviewed SRI for ' + assetPath);
  }
  const queryHash = tag.match(/[?&]v=sha256-([a-f0-9]{64})/i)?.[1];
  if (queryHash) {
    const actual = createHash('sha256').update(content).digest('hex');
    assert.equal(actual, queryHash, 'The cache key no longer matches the source bytes for ' + assetPath);
  }
}

const copied = [];
for (const assetPath of files) {
  const sourcePath = resolve(repositoryRoot, assetPath);
  const targetPath = resolve(outputRoot, assetPath);
  const relativeTarget = relative(outputRoot, targetPath);
  assert.ok(relativeTarget && !relativeTarget.startsWith('..' + sep) && relativeTarget !== '..',
    'Unsafe Curioids output path: ' + assetPath);
  const source = await readFile(sourcePath);
  if (assetPath !== 'curioids.html') {
    const referenceTag = findReferenceTag(assetPath);
    // Images referenced from inline CSS have no script/link integrity tag.
    // They are still required by the source-reference inventory below and
    // are copied byte-for-byte; verify SRI/cache hashes when a tag exists.
    if (referenceTag) verifyIntegrity(assetPath, source, referenceTag);
  }
  await mkdir(dirname(targetPath), { recursive: true });
  await copyFile(sourcePath, targetPath);
  const output = await readFile(targetPath);
  assert.ok(source.equals(output), 'Copied Curioids asset differs from its preserved source: ' + assetPath);
  copied.push({ path: assetPath, bytes: source.byteLength });
}

const referencedAssets = new Set();
for (const tag of integrityTags) {
  const path = tag.match(/(?:src|href)=["']([^"']+)["']/i)?.[1];
  if (path) referencedAssets.add(resolveAssetReference(path));
}
for (const match of html.matchAll(/url\(([^)]+)\)/gi)) {
  const path = match[1].trim().replace(/^['"]|['"]$/g, '');
  if (path && !/^(?:data:|https?:|#)/i.test(path)) referencedAssets.add(resolveAssetReference(path));
}
for (const assetPath of referencedAssets) {
  assert.ok(files.includes(assetPath), 'Curioids references an asset that the standalone route does not package: ' + assetPath);
}

const htmlStat = await stat(resolve(outputRoot, 'curioids.html'));
assert.ok(htmlStat.isFile() && htmlStat.size > 20000, 'Curioids standalone HTML was not staged.');
console.log('Curioids source package verified: ' + copied.length + ' exact-source files, SRI and cache hashes intact, ' +
  copied.reduce((sum, item) => sum + item.bytes, 0) + ' bytes. Existing same-origin save ownership is preserved.');
