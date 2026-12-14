import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const v2Root = resolve(here, '..');
const repositoryRoot = resolve(v2Root, '..');
const html = await readFile(resolve(repositoryRoot, 'chroma-loom.html'), 'utf8');
const app = await readFile(resolve(repositoryRoot, 'apps/creative/chroma-loom-app.js'), 'utf8');
const route = await readFile(resolve(v2Root, 'src/pages/apps/chroma-loom/index.astro'), 'utf8');
const category = JSON.parse(await readFile(resolve(v2Root, 'src/data/experiences/digital-art.json'), 'utf8'));
const roles = JSON.parse(await readFile(resolve(v2Root, 'src/data/presentation-roles.json'), 'utf8'));
const packageJson = JSON.parse(await readFile(resolve(v2Root, 'package.json'), 'utf8'));
const entry = category.find(item => item.id === 'chroma-loom');
assert.ok(entry, 'Chroma Loom stable catalogue identity is missing.');
assert.equal(entry.v2Path, 'apps/chroma-loom/');
assert.equal(entry.category, 'digital-art');
assert.equal(entry.featured, true);
assert.ok(entry.crossListedCategories?.includes('games'));
assert.equal(roles.experienceRoles['chroma-loom'], 'standalone');
assert.equal(category.filter(item => item.id === 'chroma-loom').length, 1);
assert.match(html, /new URLSearchParams\(window\.location\.search\)\.get\(['"]curioid-embed['"]\)\s*===\s*['"]1['"]/, 'The original same-origin embedding approval contract is missing.');
assert.ok(html.includes('curioid-frame-guard'), 'The original frame guard must remain intact.');
assert.ok(app.includes('function flood('), 'The original colour-flood engine is missing.');
assert.ok(app.includes('function savePNG('), 'The original artwork export is missing.');
assert.ok(app.includes('function dispose('), 'The original lifecycle cleanup is missing.');
assert.ok(!app.includes('localStorage') && !app.includes('indexedDB'), 'The migrated tool should remain session-only.');
assert.match(route, /chroma-loom\.html\?curioid-embed=1/);
assert.match(route, /iframe/);
assert.match(route, /title=/);
for (const key of ['build:chroma-loom', 'check:chroma-loom', 'check:chroma-loom-browser']) {
  assert.ok(packageJson.scripts[key], 'Missing Chroma Loom script: ' + key);
}
assert.ok(packageJson.scripts.dev.includes('build-chroma-loom.mjs'));
assert.ok(packageJson.scripts.build.includes('build-chroma-loom.mjs'));
assert.ok(packageJson.scripts.check.includes('check:chroma-loom'));
const files = [
  'chroma-loom.html',
  'apps/creative/chroma-loom-app.js',
  'assets/curioid-page-content-fit.css',
  'assets/curioid-ui-foundation.css',
  'apps/tools/visitor-toolbox.css',
  'apps/tools/visitor-toolbox.js',
];
for (const path of files) {
  const original = await readFile(resolve(repositoryRoot, path));
  const target = resolve(v2Root, 'public/apps/chroma-loom', path);
  const [packaged, details] = await Promise.all([readFile(target), stat(target)]);
  assert.ok(details.isFile(), 'Chroma Loom package file missing: ' + path);
  assert.ok(original.equals(packaged), 'Chroma Loom package source mismatch: ' + path);
}
for (const path of [
  '../scripts/build-chroma-loom.mjs',
  '../scripts/verify-chroma-loom.mjs',
  '../scripts/verify-chroma-loom-browser.mjs',
  '../src/pages/apps/chroma-loom/index.astro',
]) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  assert.ok(!source.includes('\u2014'), path + ' must not contain em dashes.');
}
console.log('Chroma Loom source contracts passed: stable standalone identity, original game engine, same-origin frame approval, unchanged dependencies and no new persistent data.');
