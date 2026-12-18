import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { DREAM_LOCATIONS } from '../src/experiences/dream-index-data.ts';
import { DREAM_INDEX_MANIFEST } from '../src/experiences/dream-index.ts';
import {
  emptyDreamNotebook,
  mergeLegacyDreamNotebooks,
  normalizeDreamNotebook,
  parseLegacyDreamNotebook,
} from '../src/experiences/dream-index-state.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS } from '../src/lib/storage/legacy-readers.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const read = relative => readFile(resolve(root, relative), 'utf8');

assert.equal(DREAM_LOCATIONS.length, 28, 'The original 28 Dream Index locations must remain intact.');
assert.equal(new Set(DREAM_LOCATIONS.map(item => item.title)).size, 28, 'Dream location titles must remain unique.');
for (const location of DREAM_LOCATIONS) {
  assert.ok(location.title && location.copy && location.fragment && location.scene, 'A location is missing source content.');
  assert.equal(location.spots.length, 3, location.title + ' must preserve all three inspection fragments.');
}
assert.equal(DREAM_LOCATIONS[0]?.title, 'The Hotel With No Lobby');
assert.equal(DREAM_LOCATIONS[27]?.title, 'Waiting Room for Weather');

const v3 = JSON.stringify({ kept: [], visited: [0, 1], lastIndex: 1 });
const v2 = JSON.stringify({
  kept: [['Earlier notebook', 'Original context', 'A recovered fragment.']],
  visited: [2],
  lastIndex: 2,
});
const merged = mergeLegacyDreamNotebooks(v3, v2, DREAM_LOCATIONS.length);
assert.equal(merged.kept.length, 1);
assert.deepEqual(merged.visited, [0, 1, 2]);
assert.equal(merged.lastIndex, 1);
assert.equal(parseLegacyDreamNotebook(null).lastIndex, 0);
assert.deepEqual(normalizeDreamNotebook(emptyDreamNotebook()), emptyDreamNotebook());
assert.throws(() => parseLegacyDreamNotebook('{broken'), /valid JSON/);
assert.throws(() => normalizeDreamNotebook({ kept: 'not-an-array' }), /fragment list/);
assert.throws(() => normalizeDreamNotebook({ visited: [28] }), /invalid locations/);
assert.throws(() => normalizeDreamNotebook({ lastIndex: 'one' }), /current location/);
assert.equal(normalizeDreamNotebook({ kept: Array.from({ length: 90 }, (_, i) => ['Place ' + i, 'Context', 'Fragment']) }).kept.length, 80);

assert.equal(DREAM_INDEX_MANIFEST.id, 'dream-index');
assert.equal(DREAM_INDEX_MANIFEST.version, '2.1.0');
assert.equal(DREAM_INDEX_MANIFEST.storage.owner, 'dream-index');
assert.equal(DREAM_INDEX_MANIFEST.storage.namespace, 'dream-index/notebook');
assert.deepEqual(
  DREAM_INDEX_MANIFEST.storage.legacySources?.map(item => item.name),
  ['curioid-dream-index-fragments-v3', 'curioid-dream-index-fragments-v2'],
);
assert.ok(DREAM_INDEX_MANIFEST.storage.legacySources?.every(item => item.access === 'read-only'));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-dream-index-fragments-v3'));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-dream-index-fragments-v2'));

const moduleSource = await read('src/experiences/dream-index.ts');
assert.ok(moduleSource.includes('storage.compareAndPut'), 'Notebook saves must use atomic compare-and-set.');
assert.ok(moduleSource.includes('curioid:dream-index:notebook:v1'), 'The original cross-tab notebook lock must remain stable.');
assert.ok(moduleSource.includes('readLegacyLocalStorageKeys'), 'Legacy notebook migration must use the read-only reader.');
assert.ok(moduleSource.includes('previewOwnerMigration') && moduleSource.includes('executeOwnerMigration'),
  'Dream Index migration must require an explicit owner-approved transaction.');
assert.ok(moduleSource.includes('saveMigrationSafetySnapshot'),
  'Dream Index import must save and verify a same-owner rollback snapshot before writing.');
assert.ok(moduleSource.includes('dreamLegacySnapshot') && moduleSource.includes('dream-index-notebook.v3-v2-to-v1'),
  'The exact v3/v2 source pair must use the versioned owner transform.');
assert.ok(!moduleSource.includes('copied into Dream Index 2.0'),
  'Dream Index must not silently copy legacy notebook data on first launch.');
assert.ok(!moduleSource.includes('localStorage.setItem('), 'The migration must never overwrite legacy localStorage.');
assert.ok(!moduleSource.includes('localStorage.removeItem('), 'The migration must never delete legacy localStorage.');
assert.ok(moduleSource.includes('ROOM TONE / PLAYING'), 'Locally generated room tone must remain available.');
assert.ok(moduleSource.includes('ctx.createBuffer'), 'The original filtered-air audio layer must remain local.');
assert.ok(moduleSource.includes('context.registerCleanup'), 'The audio graph must be owned by app lifecycle cleanup.');

const registry = JSON.parse(await read('src/data/experiences/web-experiments.json'));
const registered = registry.find(item => item.id === 'dream-index');
assert.equal(registered?.v2Path, 'apps/dream-index/');
const page = await read('src/pages/apps/dream-index/index.astro');
assert.ok(page.includes('prefers-reduced-motion'));
assert.ok(page.includes('data-dream-map'));
assert.ok(page.includes('data-dream-hotspots'));
assert.ok(page.includes('data-dream-state'));
assert.ok(page.includes('data-dream-layout') && page.includes('data-dream-migration-import') && page.includes('data-dream-migration-fresh'),
  'Dream Index must block notebook editing until an explicit import-or-fresh choice is made.');
const pkg = JSON.parse(await read('package.json'));
assert.ok(pkg.scripts.build.includes('build-dream-index.mjs'));
assert.ok(pkg.scripts.dev.includes('build-dream-index.mjs'));
assert.equal(pkg.scripts['check:dream-index'], 'node --experimental-strip-types scripts/verify-dream-index.mjs');
assert.equal(pkg.scripts['check:dream-index-browser'], 'node scripts/verify-dream-index-browser.mjs');
const workflow = await read('../.github/workflows/curioid-v2-foundation.yml');
assert.ok(workflow.includes('check:dream-index-browser'), 'Dream Index desktop/phone acceptance must be a required preview step.');

console.log('Dream Index source and storage contract: PASS');
console.log('- 28 original locations and 84 inspectable source fragments');
console.log('- v3 primary and v2 fallback merge, bounds, duplicate-safe ownership and read-only legacy contract');
console.log('- app-owned atomic compare-and-set storage and original cross-tab lock name');
console.log('- original local room-tone synthesis and lifecycle cleanup');
console.log('- 2.0 catalogue, standalone route, reduced-motion layout and CI browser gate');
