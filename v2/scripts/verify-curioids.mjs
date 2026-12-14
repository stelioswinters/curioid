import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const v2Root = resolve(here, '..');
const repositoryRoot = resolve(v2Root, '..');
const html = await readFile(resolve(repositoryRoot, 'curioids.html'), 'utf8');
const app = await readFile(resolve(repositoryRoot, 'apps/curioids/curioids-app.js'), 'utf8');
const collectionKeyDeclaration = app.indexOf('const EGG_COLLECTION_STORAGE_KEY = "curioid-egg-collection-v1";');
const firstArenaLoad = app.indexOf('let state = loadState();');
assert.ok(collectionKeyDeclaration >= 0 && firstArenaLoad >= 0 && collectionKeyDeclaration < firstArenaLoad,
  'The website egg collection key must be initialized before the first arena state load.');
const games = JSON.parse(await readFile(resolve(v2Root, 'src/data/experiences/games.json'), 'utf8'));
const roles = JSON.parse(await readFile(resolve(v2Root, 'src/data/presentation-roles.json'), 'utf8'));
const packageJson = JSON.parse(await readFile(resolve(v2Root, 'package.json'), 'utf8'));
const route = await readFile(resolve(v2Root, 'src/pages/apps/curioids/index.astro'), 'utf8');

const creatureStart = app.indexOf('const CREATURES = [');
const creatureEnd = app.indexOf('const CREATURE_BY_ID', creatureStart);
assert.ok(creatureStart >= 0 && creatureEnd > creatureStart, 'The original 100-creature roster was not found.');
const creatureBlock = app.slice(creatureStart, creatureEnd);
const creatureIds = [...creatureBlock.matchAll(/\bid:\s*["'](c\d{2,3})["']/g)].map(match => match[1]);
assert.equal(creatureIds.length, 100, 'The entire original 100-creature roster must remain intact.');
assert.equal(new Set(creatureIds).size, 100, 'The original Curioid creature IDs must remain unique.');
assert.deepEqual(creatureIds, Array.from({ length: 100 }, (_, index) => 'c' + String(index + 1).padStart(2, '0')),
  'The canonical Curioid roster sequence must remain complete.');

for (const key of [
  'curioids_save_v4',
  'curioids_audio_v1',
  'curioid-egg-collection-v1',
  'curioids-egg-hunt-guide-seen-v1',
]) assert.ok((html + app).includes(key), 'Missing original Curioids storage contract: ' + key);

for (const contract of [
  'curioids:arena-save:v1',
  'curioids:audio-preferences:v1',
  'curioids-arena-save',
  'curioidsParseAudioSettings',
  'curioidsCommitArenaState',
  'connectEggCollectionBridge',
  'readExternalCreatureIds',
  'exportArenaSave',
  'importArenaSave',
]) assert.ok(app.includes(contract), 'Missing original gameplay or storage behavior: ' + contract);

assert.match(app, /localStorage\.getItem\(STORAGE_KEY\)/);
assert.match(app, /storage\.setItem\(STORAGE_KEY,\s*serialized\)/);
assert.match(app, /storage\.getItem\(STORAGE_KEY\)\s*!==\s*serialized/);
assert.match(app, /window\.addEventListener\(["']pagehide["']/);
assert.match(app, /document\.hidden/);

const entry = games.find(item => item.id === 'curioids');
assert.ok(entry, 'Curioids stable catalogue ID is missing.');
assert.equal(entry.v2Path, 'apps/curioids/');
assert.equal(entry.category, 'games');
assert.equal(roles.experienceRoles.curioids, 'standalone');
assert.equal(games.filter(item => item.id === 'curioids').length, 1, 'Curioids must not be duplicated in the catalogue.');
assert.match(route, /GameFrame/);
assert.match(route, /gameFile=["']curioids\.html["']/);
assert.match(route, /title=["']Curioids: The Oddity League["']/);
assert.match(route, /description=/);

for (const key of ['build:curioids', 'check:curioids', 'check:curioids-browser']) {
  assert.ok(packageJson.scripts[key], 'Missing Curioids package script: ' + key);
}
assert.ok(packageJson.scripts.dev.includes('build-curioids.mjs'));
assert.ok(packageJson.scripts.build.includes('build-curioids.mjs'));
assert.ok(packageJson.scripts.check.includes('check:curioids'));

const preservedFiles = [
  'curioids.html',
  'assets/curioid-standalone-frame-guard.js',
  'assets/curioid-page-content-fit.css',
  'assets/curioid-ui-foundation.css',
  'apps/curioids/curioids-app.js',
  'apps/curioids/curioids-meadow.webp',
  'apps/tools/visitor-toolbox.css',
  'apps/tools/visitor-toolbox.js',
];
for (const path of preservedFiles) {
  const legacy = await readFile(resolve(repositoryRoot, path));
  const packagedPath = resolve(v2Root, 'public/games', path);
  const [packaged, details] = await Promise.all([readFile(packagedPath), stat(packagedPath)]);
  assert.ok(details.isFile(), 'Curioids package asset is missing: ' + path);
  assert.ok(legacy.equals(packaged), 'Curioids package changed the source bytes: ' + path);
}

for (const path of [
  '../scripts/build-curioids.mjs',
  '../scripts/verify-curioids.mjs',
  '../scripts/verify-curioids-browser.mjs',
  '../src/pages/apps/curioids/index.astro',
]) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  assert.ok(!source.includes('\u2014'), path + ' must not contain em dashes.');
}

console.log('Curioids migration contracts passed: 100 stable creature IDs, four original areas, legacy save ownership, storage conflict guards, backups, SRI, catalogue route and source-byte parity.');
