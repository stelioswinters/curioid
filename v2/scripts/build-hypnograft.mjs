import assert from 'node:assert/strict';
import { copyFile, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const v2Root = resolve(here, '..');
const repositoryRoot = resolve(v2Root, '..');
const sourceRoot = resolve(repositoryRoot, 'hypnograft');
const outputRoot = resolve(v2Root, 'public/hypnograft');

const files = [
  'app.js',
  'career-data.mjs',
  'career-engine.mjs',
  'career-merge.mjs',
  'career-project-store.mjs',
  'career-storage-reader.mjs',
  'career-suite.js',
  'engine.mjs',
  'index.html',
  'indexeddb-store.mjs',
  'os-integration.mjs',
  'os-shell.mjs',
  'project-context.mjs',
  'project-history.mjs',
  'project-intelligence.mjs',
  'project-map.mjs',
  'project-workflow.mjs',
  'room-0059-card.js',
  'shell-preferences.mjs',
  'storage-access.mjs',
  'storage-budget.mjs',
  'storage-epoch.mjs',
  'storage-health.mjs',
  'storage-keys.mjs',
  'storage-lock.mjs',
  'storage-reconcile.mjs',
  'studio-career-sync.mjs',
  'styles.css',
  'sw.js',
  'window-manager.mjs',
];

const sourceNames = (await readdir(sourceRoot, { withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => entry.name)
  .sort();
assert.deepEqual(sourceNames, [...files].sort(),
  'The protected HYPNOGRAFT source bundle must remain a complete 30-file package.');

const sourceHtml = await readFile(resolve(sourceRoot, 'index.html'), 'utf8');
const sourceWorker = await readFile(resolve(sourceRoot, 'sw.js'), 'utf8');
const release = sourceHtml.match(/<meta\s+name=["']curioid-release["']\s+content=["']([^"']+)["']/i)?.[1];
assert.ok(/^v(?:1\.\d+|0\.1\.\d+)$/.test(release || ''),
  'HYPNOGRAFT must retain a valid source release marker.');
const workerRelease = sourceWorker.match(/new URL\(self\.location\.href\)\.searchParams\.get\('release'\)/);
assert.ok(workerRelease, 'The offline worker must remain release-pinned.');

const manifestBlock = sourceWorker.match(/const EXPECTED_SHA256\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\);/);
assert.ok(manifestBlock, 'The HYPNOGRAFT offline integrity manifest is missing.');
const manifest = new Map(
  [...manifestBlock[1].matchAll(/"([^"]+)"\s*:\s*"([a-f0-9]{64})"/g)]
    .map(match => [match[1], match[2]]),
);
assert.equal(manifest.size, 29, 'All 29 offline shell assets must have integrity pins.');
assert.deepEqual([...manifest.keys()].sort(), files.filter(path => path !== 'sw.js').sort(),
  'The offline cache manifest must cover every app file except its worker source.');

const integrityTags = [...sourceHtml.matchAll(/<(?:script|link)\b[^>]*>/gi)].map(match => match[0]);
const referencedAssets = new Set();
for (const tag of integrityTags) {
  const path = tag.match(/(?:src|href)=["']([^"']+)["']/i)?.[1];
  if (!path) continue;
  assert.ok(!/^(?:https?:|\/\/|data:|blob:)/i.test(path),
    'HYPNOGRAFT must keep its runtime resources local: ' + path);
  const localPath = path.split('?')[0].replace(/^\.?\//, '');
  referencedAssets.add(localPath);
  const integrity = tag.match(/\bintegrity=["']([^"']+)["']/i)?.[1];
  assert.ok(integrity, 'A pinned first-party HTML resource is missing SRI: ' + localPath);
  const separator = integrity.indexOf('-');
  const algorithm = integrity.slice(0, separator);
  assert.ok(['sha256', 'sha384', 'sha512'].includes(algorithm), 'Unsupported SRI algorithm: ' + localPath);
  const bytes = await readFile(resolve(sourceRoot, localPath));
  const actual = createHash(algorithm).update(bytes).digest('base64');
  console.log('HYPNOGRAFT computed SRI:', localPath, algorithm + '-' + actual);
  assert.equal(actual, integrity.slice(separator + 1), 'HYPNOGRAFT HTML SRI mismatch: ' + localPath);
}
for (const path of referencedAssets) {
  assert.ok(files.includes(path), 'HYPNOGRAFT references an unbundled local asset: ' + path);
}

const copied = [];
for (const path of files) {
  const sourcePath = resolve(sourceRoot, path);
  const targetPath = resolve(outputRoot, path);
  const safeRelative = relative(outputRoot, targetPath);
  assert.ok(safeRelative && safeRelative !== '..' && !safeRelative.startsWith('..' + sep),
    'Unsafe HYPNOGRAFT output path: ' + path);
  const bytes = await readFile(sourcePath);
  if (manifest.has(path)) {
    const actual = createHash('sha256').update(bytes).digest('hex');
    if (path === 'index.html') console.log('HYPNOGRAFT computed offline SHA256:', path, actual);
    assert.equal(actual, manifest.get(path), 'The release-pinned offline digest does not match ' + path);
  }
  await mkdir(dirname(targetPath), { recursive: true });
  await copyFile(sourcePath, targetPath);
  const output = await readFile(targetPath);
  assert.ok(bytes.equals(output), 'HYPNOGRAFT packaging changed source bytes: ' + path);
  copied.push({ path, bytes: bytes.byteLength });
}

const indexStat = await stat(resolve(outputRoot, 'index.html'));
assert.ok(indexStat.isFile() && indexStat.size > 20000, 'HYPNOGRAFT entry document was not emitted.');
console.log('HYPNOGRAFT package verified: ' + copied.length + ' exact-source files, 29 offline SHA-256 pins, all HTML SRI tags, ' +
  copied.reduce((sum, item) => sum + item.bytes, 0) + ' bytes. Existing localStorage/IndexedDB owners and worker scope are unchanged.');
