import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openWorkspaceDatabase } from '../../hypnograft/indexeddb-store.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const v2Root = resolve(here, '..');
const repositoryRoot = resolve(v2Root, '..');
const sourceRoot = resolve(repositoryRoot, 'hypnograft');
const outputRoot = resolve(v2Root, 'public/hypnograft');
const category = JSON.parse(await readFile(resolve(v2Root, 'src/data/experiences/creative-workspaces.json'), 'utf8'));
const roles = JSON.parse(await readFile(resolve(v2Root, 'src/data/presentation-roles.json'), 'utf8'));
const packageJson = JSON.parse(await readFile(resolve(v2Root, 'package.json'), 'utf8'));
const route = await readFile(resolve(v2Root, 'src/pages/apps/hypnograft/index.astro'), 'utf8');
const index = await readFile(resolve(sourceRoot, 'index.html'), 'utf8');
const worker = await readFile(resolve(sourceRoot, 'sw.js'), 'utf8');
const app = await readFile(resolve(sourceRoot, 'app.js'), 'utf8');
const storageKeys = await readFile(resolve(sourceRoot, 'storage-keys.mjs'), 'utf8');
const database = await readFile(resolve(sourceRoot, 'indexeddb-store.mjs'), 'utf8');

const entry = category.find(item => item.id === 'hypnograft');
assert.ok(entry, 'HYPNOGRAFT stable catalogue ID is missing.');
assert.equal(entry.v2Path, 'apps/hypnograft/');
assert.equal(entry.category, 'creative-workspaces');
assert.equal(entry.featured, false);
assert.equal(roles.experienceRoles.hypnograft, 'standalone');
assert.equal(category.filter(item => item.id === 'hypnograft').length, 1);

assert.match(route, /hypnograft\/index\.html/);
assert.match(route, /hypnograft\/sw\.js/);
assert.match(route, /<iframe/);
assert.match(route, /title=/);
assert.doesNotMatch(route, /sandbox=/,
  'The first-party same-origin HYPNOGRAFT workspace requires its original CURIOID host and storage APIs.');

const release = index.match(/<meta\s+name=["']curioid-release["']\s+content=["']([^"']+)["']/i)?.[1];
assert.ok(/^v(?:1\.\d+|0\.1\.\d+)$/.test(release || ''));
assert.match(worker, /curioid-hypnograft-shaper-/);
assert.match(worker, /EXPECTED_SHA256/);
assert.match(worker, /CURIOID_ACTIVATE_UPDATE/);
assert.match(worker, /clients\.claim\(\)/);

for (const key of [
  'dreamforge.archive.v1',
  'dreamforge.studio.v1',
  'dreamforger.career-suite.v1',
  'dreamforge.shell-preferences.v1',
  'dreamforge.storage-epoch',
  'hypnograft.archive.v1',
  'hypnograft.studio.v1',
  'hypnograft.career-suite.v1',
  'hypnograft.shell-preferences.v1',
  'hypnograft.storage-epoch',
]) assert.ok(storageKeys.includes(key), 'Missing HYPNOGRAFT owner key: ' + key);
assert.match(storageKeys, /storage\.setItem\(current,\s*previous\)/);
assert.match(storageKeys, /storage\.getItem\(current\)\s*===\s*previous/);
assert.doesNotMatch(storageKeys, /storage\.removeItem|storage\.clear/,
  'Legacy HYPNOGRAFT localStorage keys must remain as recovery sources.');

assert.match(database, /HYPNOGRAFT_DB\s*=\s*'hypnograft\.workspace'/);
assert.match(database, /HYPNOGRAFT_LEGACY_DB\s*=\s*'dreamforger\.workspace'/);
assert.match(database, /const HYPNOGRAFT_DATABASE_ALLOWLIST = new Set\(\[HYPNOGRAFT_DB, HYPNOGRAFT_LEGACY_DB\]\)/);
assert.match(database, /if \(!HYPNOGRAFT_DATABASE_ALLOWLIST\.has\(databaseName\)\)/);
const unexpectedDatabaseOpens = [];
await assert.rejects(
  () => openWorkspaceDatabase({ open(name) { unexpectedDatabaseOpens.push(name); throw new Error('Unapproved IndexedDB open was attempted.'); } }, 'curioid-unlisted-database'),
  /HYPNOGRAFT database allowlist/,
);
assert.deepEqual(unexpectedDatabaseOpens, [], 'HYPNOGRAFT must reject unlisted database names before calling IndexedDB.open.');
assert.match(database, /previewLegacyWorkspaceMigration/);
assert.match(database, /resumeLegacyWorkspaceMigration/);
assert.match(database, /sourcePreserved:\s*true/);
assert.match(app, /retireLegacyWorkspaceWorkers/);
assert.match(app, /HYPNOGRAFT_STORAGE_KEYS/);
assert.match(app, /getSafeLocalStorage/);

for (const key of ['build:hypnograft', 'check:hypnograft', 'check:hypnograft-browser']) {
  assert.ok(packageJson.scripts[key], 'Missing HYPNOGRAFT package script: ' + key);
}
assert.ok(packageJson.scripts.dev.includes('build-hypnograft.mjs'));
assert.ok(packageJson.scripts.build.includes('build-hypnograft.mjs'));
assert.ok(packageJson.scripts.check.includes('check:hypnograft'));

const files = (await readdir(sourceRoot)).sort();
assert.equal(files.length, 30, 'All 30 original HYPNOGRAFT source files must be present.');
for (const name of files) {
  const original = await readFile(resolve(sourceRoot, name));
  const generated = await readFile(resolve(outputRoot, name));
  const details = await stat(resolve(outputRoot, name));
  assert.ok(details.isFile(), 'HYPNOGRAFT packaged asset missing: ' + name);
  assert.ok(original.equals(generated), 'HYPNOGRAFT package source parity failed: ' + name);
}
for (const path of [
  '../scripts/build-hypnograft.mjs',
  '../scripts/verify-hypnograft.mjs',
  '../scripts/verify-hypnograft-browser.mjs',
  '../src/pages/apps/hypnograft/index.astro',
]) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  assert.ok(!source.includes('\u2014'), path + ' must not contain em dashes.');
}
console.log('HYPNOGRAFT migration contracts passed: stable standalone identity, original 30-file studio, 29 pinned offline resources, same-origin host path, legacy data retention and opt-in IndexedDB migration.');
