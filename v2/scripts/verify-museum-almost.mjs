import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  MUSEUM_ARTIFACTS, MUSEUM_ARTIFACT_COUNT, MUSEUM_MANIFEST, MUSEUM_ARTWORK_KEYS,
  museumRecordId, parseMuseumLegacyFavorites,
} from '../src/experiences/museum-almost.ts';

assert.equal(MUSEUM_ARTIFACT_COUNT, 54, 'The Museum must preserve the complete 54-object collection.');
assert.equal(MUSEUM_ARTIFACTS.length, 54);
assert.equal(new Set(MUSEUM_ARTIFACTS.map((_, index) => museumRecordId(index))).size, 54);
assert.equal(MUSEUM_ARTIFACTS[0][0], 'The Third-Tine Spoon');
assert.equal(MUSEUM_ARTIFACTS[53][0], 'The Last Page of a Blank Notebook');
assert.ok(MUSEUM_ARTIFACTS.every(item => item.length === 7 && MUSEUM_ARTWORK_KEYS.includes(item[5])));
assert.equal(MUSEUM_MANIFEST.id, 'museum-almost');
assert.equal(MUSEUM_MANIFEST.category, 'stories');
assert.equal(MUSEUM_MANIFEST.storage.owner, 'museum-almost');
assert.equal(MUSEUM_MANIFEST.storage.namespace, 'museum-almost/collection');
assert.deepEqual(MUSEUM_MANIFEST.storage.legacySources?.map(item => item.name), ['curioid-museum-favorites-v2']);
assert.equal(MUSEUM_MANIFEST.storage.legacySources?.[0]?.access, 'read-only');
assert.deepEqual(parseMuseumLegacyFavorites('[0,2,5]').favoriteIds, ['museum-object-001','museum-object-003','museum-object-006']);
assert.deepEqual(parseMuseumLegacyFavorites('[2,2,5]').favoriteIds, ['museum-object-003','museum-object-006']);
assert.deepEqual(parseMuseumLegacyFavorites(null).favoriteIds, []);
assert.equal(parseMuseumLegacyFavorites('[54]').valid, false);
assert.equal(parseMuseumLegacyFavorites('{"favorites":[]}').valid, false);
assert.equal(parseMuseumLegacyFavorites('not-json').valid, false);

const here = dirname(fileURLToPath(import.meta.url));
const stories = JSON.parse(await readFile(resolve(here, '../src/data/experiences/stories.json'), 'utf8'));
const museum = stories.find(item => item.id === 'museum-almost');
assert.equal(museum?.v2Path, 'apps/museum-almost/');
for (const id of ['atlas-unclaimed','missing-minutes','unreturned-doors','unbuilt-tomorrow']) {
  assert.ok(stories.some(item => item.id === id), id + ' must remain a distinct story experience.');
}
const legacyReaders = await readFile(resolve(here, '../src/lib/storage/legacy-readers.ts'), 'utf8');
assert.match(legacyReaders, /'curioid-museum-favorites-v2'/);
const moduleSource = await readFile(resolve(here, '../src/experiences/museum-almost.ts'), 'utf8');
const pageSource = await readFile(resolve(here, '../src/pages/apps/museum-almost/index.astro'), 'utf8');
assert.ok(moduleSource.includes('previewOwnerMigration') && moduleSource.includes('executeOwnerMigration'),
  'Museum favorites must use an owner-approved migration transaction.');
assert.ok(moduleSource.includes('saveMigrationSafetySnapshot'),
  'Museum import must persist and read back a same-owner rollback snapshot before destination write.');
assert.ok(moduleSource.includes('legacyFavoritesSnapshot') && moduleSource.includes(\"localStorage:${LEGACY_FAVORITES_KEY}\"),
  'Museum migration must snapshot the exact legacy favorites key.');
assert.ok(!moduleSource.includes('copied into CURIOID 2.0'),
  'Museum legacy favorites must not be copied silently on first use.');
assert.ok(pageSource.includes('data-museum-migration-import') && pageSource.includes('data-museum-migration-fresh'),
  'Museum must offer explicit import and start-fresh choices.');

const legacyCore = await readFile(resolve(here, '../../runtime/projects/projects-core.js'), 'utf8');
assert.match(legacyCore, /const artifacts=\[/);
assert.match(legacyCore, /The Last Page of a Blank Notebook/);
console.log('Museum Story Archive contracts passed: 54 records, artwork, stable owner, route and read-only favorites migration.');
