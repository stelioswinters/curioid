import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';

const sourceRoot = resolve(process.cwd(), 'src');
const ignoredDirectories = new Set(['.astro', 'coverage', 'dist', 'node_modules']);
const sourceExtensions = new Set(['.astro', '.js', '.jsx', '.ts', '.tsx']);
const files = [];

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await collect(join(directory, entry.name));
    } else if (entry.isFile() && sourceExtensions.has(extname(entry.name).toLowerCase())) {
      files.push(join(directory, entry.name));
    }
  }
}

await collect(sourceRoot);
assert.ok(files.length >= 150, 'The v2 storage audit must scan the complete application source tree.');

const detectors = [
  ['localStorage', /\b(?:window\s*\.\s*)?localStorage\s*\.\s*(?:getItem|setItem|removeItem|clear)\s*\(/g],
  ['sessionStorage', /\b(?:window\s*\.\s*)?sessionStorage\s*\.\s*(?:getItem|setItem|removeItem|clear)\s*\(/g],
  ['indexedDB.open', /\b(?:(?:window|self|globalThis)\s*\.\s*)?indexedDB\s*\.\s*open\s*\(/g],
  ['indexedDB.factory-open', /\bthis\s*\.\s*factory\s*!\s*\.open\s*\(/g],
  ['opfs.root', /\bstorage\s*\.\s*getDirectory\s*\(/g],
  ['filesystem.picker', /\bshow(?:OpenFile|SaveFile|Directory)Picker\b/g],
  ['filesystem.permission', /\.(?:queryPermission|requestPermission)\s*\(/g],
  ['filesystem.handles', /\.(?:getDirectoryHandle|getFileHandle)\s*\(/g],
  ['filesystem.write', /\.createWritable\s*\(/g],
  ['filesystem.delete', /\.removeEntry\s*\(/g],
];

const expectedOwners = new Map([
  ['experiences/sound-garden.ts', {
    apis: ['localStorage'],
    owner: 'frequency-garden',
    storage: 'curioid-frequency-garden-v2',
    boundary: 'Current app-owned garden save. The app provides a JSON export/recovery action; this key is not part of the central record-store backup.'
  }],
  ['experiences/doors98-arcade-next-batch.ts', {
    apis: ['localStorage'],
    owner: 'doors98',
    storage: 'Four legacy arcade best-score keys',
    boundary: 'Read-only source only. Import Previous Best or Start Fresh is explicit per game; a same-owner snapshot and durable choice precede any new record write. Original keys remain unchanged.'
  }],
  ['experiences/creative-studios-runtime.js', {
    apis: ['indexedDB.open', 'localStorage'],
    owner: 'texture-press and creative workspace preferences',
    storage: 'curioid-creative-studios-v2, read-only curioid-kernel-v1 fallback, and small active-mode preference keys',
    boundary: 'Image Lab originals live in an owner-scoped Blob database. Complete portable archive/export and additive restore are SHA-256 verified. The private Blob database is not part of the central record/OPFS backup. localStorage is used only for the selected creative workspace mode, not project or image content.'
  }],
  ['lib/storage/downloads-bridge.ts', {
    apis: ['indexedDB.open', 'filesystem.picker', 'filesystem.permission', 'filesystem.handles', 'filesystem.write', 'filesystem.delete'],
    owner: 'downloads-bridge',
    storage: 'curioid-downloads-connection-v1',
    boundary: 'Stores browser File System directory handles and reconnection metadata, not a portable copy of file contents. Handles and permissions are browser/device-bound and must be reconnected after migration or browser-profile changes.'
  }],
  ['lib/storage/driver.ts', {
    apis: ['indexedDB.factory-open'],
    owner: 'central-record-store',
    storage: 'curioid-v2-storage-v1',
    boundary: 'Owner/namespace-scoped structured records. Included in the central backup and restore contract.'
  }],
  ['lib/storage/opfs-assets.ts', {
    apis: ['opfs.root', 'filesystem.handles', 'filesystem.write', 'filesystem.delete'],
    owner: 'central-opfs-assets',
    storage: 'curioid-v2-assets',
    boundary: 'Content-addressed binary assets partitioned by app owner and namespace. Included in central backup/restore and integrity checks.'
  }]
]);

const found = new Map();
for (const file of files.sort()) {
  const source = await readFile(file, 'utf8');
  const label = relative(sourceRoot, file).replaceAll('\\', '/');
  for (const [api, pattern] of detectors) {
    const matches = [];
    for (const match of source.matchAll(pattern)) {
      matches.push({
        line: source.slice(0, match.index).split('\n').length,
        snippet: source.split('\n')[source.slice(0, match.index).split('\n').length - 1]?.trim().slice(0, 180) || ''
      });
    }
    if (matches.length) {
      const row = found.get(label) || {};
      row[api] = matches;
      found.set(label, row);
    }
  }
}

const unclassified = [];
for (const [file, apis] of found) {
  const owner = expectedOwners.get(file);
  for (const api of Object.keys(apis)) {
    if (!owner || !owner.apis.includes(api)) {
      unclassified.push({ file, api, examples: apis[api].slice(0, 3) });
    }
  }
}
const missing = [];
for (const [file, owner] of expectedOwners) {
  const actual = found.get(file) || {};
  for (const api of owner.apis) {
    if (!actual[api]?.length) missing.push({ file, api, owner: owner.owner });
  }
}
assert.deepEqual(unclassified, [], 'New direct browser-storage or file-system access requires an owner and backup/migration boundary in this inventory.');
assert.deepEqual(missing, [], 'A documented v2 storage owner no longer matches the source. Review and update this inventory instead of silently dropping the owner.');

const summary = {
  sourceFilesScanned: files.length,
  directStorageOwnerFiles: found.size,
  owners: [...expectedOwners.entries()].map(([file, owner]) => ({
    file,
    owner: owner.owner,
    storage: owner.storage,
    directApis: Object.keys(found.get(file) || {}),
    boundary: owner.boundary
  })),
  unclassifiedDirectAccesses: unclassified.length,
  unobservedOwnerApis: missing.length
};
console.log('CURIOID v2 storage-owner audit passed:', JSON.stringify(summary));
