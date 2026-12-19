import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  applyBorrowedGravityScannerHit,
  BORROWED_GRAVITY_FRAGMENT_POSITIONS,
  BORROWED_GRAVITY_LEGACY_BEST_KEY,
  collectBorrowedGravityFragment,
  createBorrowedGravityRun,
  createDefaultBorrowedGravityWorkspace,
  isBorrowedGravityComplete,
  parseBorrowedGravityLegacyBest,
  updateBorrowedGravityWorkspace,
  validateBorrowedGravityWorkspace,
} from '../src/experiences/borrowed-gravity-core.ts';
import { BORROWED_GRAVITY_MANIFEST } from '../src/experiences/borrowed-gravity.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS, readLegacyLocalStorageKeys } from '../src/lib/storage/legacy-readers.ts';

assert.equal(BORROWED_GRAVITY_MANIFEST.id, 'borrowed-gravity');
assert.equal(BORROWED_GRAVITY_MANIFEST.version, '2.1.0');
assert.equal(BORROWED_GRAVITY_MANIFEST.storage.owner, 'borrowed-gravity');
assert.equal(BORROWED_GRAVITY_MANIFEST.storage.namespace, 'borrowed-gravity/workspace');
assert.equal(BORROWED_GRAVITY_MANIFEST.storage.legacySources?.[0]?.name, BORROWED_GRAVITY_LEGACY_BEST_KEY);
assert.equal(BORROWED_GRAVITY_MANIFEST.storage.legacySources?.[0]?.access, 'read-only');
assert.deepEqual(BORROWED_GRAVITY_MANIFEST.routeAliases, ['borrowed-gravity', 'original.html#curioid=borrowed-gravity']);
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(BORROWED_GRAVITY_LEGACY_BEST_KEY));
assert.deepEqual(
  readLegacyLocalStorageKeys({ getItem: key => key === BORROWED_GRAVITY_LEGACY_BEST_KEY ? '4' : null }, [BORROWED_GRAVITY_LEGACY_BEST_KEY]),
  [{ key: BORROWED_GRAVITY_LEGACY_BEST_KEY, value: '4' }],
);

assert.equal(parseBorrowedGravityLegacyBest(null), 0);
assert.equal(parseBorrowedGravityLegacyBest('3'), 3);
assert.equal(parseBorrowedGravityLegacyBest('5'), 5);
assert.equal(parseBorrowedGravityLegacyBest('-1'), null);
assert.equal(parseBorrowedGravityLegacyBest('6'), null);
assert.equal(parseBorrowedGravityLegacyBest('not-a-score'), null);

const initial = createBorrowedGravityRun();
assert.equal(initial.fragments.length, 5);
assert.equal(initial.collected.length, 0);
let run = collectBorrowedGravityFragment(initial, 'fragment-1');
run = collectBorrowedGravityFragment(run, 'fragment-2');
assert.equal(run.fragments.length, 3);
assert.equal(run.collected.length, 2);

run = applyBorrowedGravityScannerHit(run);
assert.equal(run.scannerHits, 1);
assert.equal(run.collected.length, 1);
assert.equal(run.fragments.length, 4);
assert.ok(run.fragments.some(fragment => fragment.id === 'fragment-2'), 'The latest fragment must return to the field.');
assert.equal(run.collected[0]?.id, 'fragment-1', 'Earlier fragments must remain secured.');
run = applyBorrowedGravityScannerHit(run);
assert.equal(run.scannerHits, 2);
assert.equal(run.collected.length, 0);
assert.equal(run.fragments.length, 5, 'Every original fragment must remain recoverable after repeated hits.');
run = applyBorrowedGravityScannerHit(run);
assert.equal(run.collected.length, 0, 'A scanner hit with no collected fragment must not create a negative score.');
assert.equal(run.fragments.length, 5);
assert.equal(new Set(run.fragments.map(fragment => fragment.id)).size, 5, 'Scanner recovery must never duplicate a fragment.');

let complete = createBorrowedGravityRun();
for (const fragment of [...complete.fragments]) complete = collectBorrowedGravityFragment(complete, fragment.id);
assert.equal(isBorrowedGravityComplete(complete, 822), true);
assert.equal(isBorrowedGravityComplete(complete, 800), false);
assert.equal(isBorrowedGravityComplete(createBorrowedGravityRun(), 900), false);
assert.equal(BORROWED_GRAVITY_FRAGMENT_POSITIONS.length, 5);

const empty = createDefaultBorrowedGravityWorkspace();
assert.equal(empty.best, 0);
assert.equal(validateBorrowedGravityWorkspace(empty)?.version, 1);
assert.equal(validateBorrowedGravityWorkspace({ ...empty, best: 6 }), null);
assert.equal(validateBorrowedGravityWorkspace({ ...empty, scannerHits: -1 }), null);
assert.equal(validateBorrowedGravityWorkspace({ ...empty, wins: 1.5 }), null);
let profile = updateBorrowedGravityWorkspace(empty, 'run-start');
profile = updateBorrowedGravityWorkspace(profile, 'scanner-hit');
profile = updateBorrowedGravityWorkspace(profile, 'win', 5);
assert.deepEqual(
  { best: profile.best, runsStarted: profile.runsStarted, scannerHits: profile.scannerHits, wins: profile.wins },
  { best: 5, runsStarted: 1, scannerHits: 1, wins: 1 },
);

const experienceSource = await readFile(new URL('../src/experiences/borrowed-gravity.ts', import.meta.url), 'utf8');
const pageSource = await readFile(new URL('../src/pages/apps/borrowed-gravity/index.astro', import.meta.url), 'utf8');
assert.ok(experienceSource.includes('previewOwnerMigration') && experienceSource.includes('executeOwnerMigration'),
  'Borrowed Gravity must use the owner-authorized migration transaction.');
assert.ok(experienceSource.includes('saveMigrationSafetySnapshot'),
  'Borrowed Gravity must persist and read back a same-owner migration safety record before import.');
assert.ok(!experienceSource.includes('copied into the new local record'),
  'Borrowed Gravity must not silently copy legacy data without owner approval.');
assert.ok(pageSource.includes('data-borrowed-migration-import') && pageSource.includes('data-borrowed-migration-fresh'),
  'Borrowed Gravity must offer explicit import and start-fresh choices.');
assert.ok(experienceSource.includes('migrationPreview.destinationSnapshot'),
  'Borrowed Gravity must preserve a valid profile created by another tab before presenting migration choices.');
assert.ok(experienceSource.includes('destination changed after preview'),
  'Borrowed Gravity must fail closed when the destination changes after its migration preview.');

const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
assert.ok(packageJson.scripts['build:borrowed-gravity']);
assert.ok(packageJson.scripts['check:borrowed-gravity']);
assert.ok(packageJson.scripts['check:borrowed-gravity-browser']);
const games = JSON.parse(await readFile(new URL('../src/data/experiences/games.json', import.meta.url), 'utf8'));
const entry = games.find(item => item.id === 'borrowed-gravity');
assert.ok(entry, 'Borrowed Gravity stable catalogue identity is missing.');
assert.equal(entry.v2Path, 'apps/borrowed-gravity/');
assert.equal(entry.category, 'games');
assert.equal(entry.featured, false);

for (const path of [
  '../src/experiences/borrowed-gravity-core.ts',
  '../src/experiences/borrowed-gravity.ts',
  '../src/scripts/borrowed-gravity-page.ts',
  '../src/pages/apps/borrowed-gravity/index.astro',
  '../scripts/build-borrowed-gravity.mjs',
]) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  assert.ok(!source.includes('\u2014'), path + ' must not contain em dashes.');
}
console.log('Borrowed Gravity source contracts passed: stable identity, read-only legacy best migration, recoverable scanner penalty, bounded score and local ownership.');
