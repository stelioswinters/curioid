import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  advanceMothPopulation, createMothPopulation, inspectMothsAt, mothAccuracyPercent,
  MOTH_CENSUS_MANIFEST, parseMothLegacyBest,
} from '../src/experiences/moth-census.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS, readLegacyLocalStorageKeys } from '../src/lib/storage/legacy-readers.ts';

const fixed = createMothPopulation(8, () => 0.5);
assert.equal(fixed.length, 12);
assert.equal(fixed.filter(moth => moth.isMoth).length, 8);
assert.equal(fixed.filter(moth => !moth.isMoth).length, 4);
assert.ok(fixed.every(moth => moth.x === 0.5 && moth.y === 0.5 && moth.vx === 0 && moth.vy === 0));
assert.throws(() => createMothPopulation(7), /between 8 and 36/);
assert.throws(() => createMothPopulation(37), /between 8 and 36/);
for (let index = 0; index < 8; index += 1) {
  const result = inspectMothsAt(fixed, 0.5, 0.5, 800, 450);
  assert.equal(result.found, true); assert.equal(result.correct, true); assert.equal(result.target?.hit, true);
}
for (let index = 0; index < 4; index += 1) {
  const result = inspectMothsAt(fixed, 0.5, 0.5, 800, 450);
  assert.equal(result.found, true); assert.equal(result.correct, false);
}
assert.equal(inspectMothsAt(fixed, 0.5, 0.5, 800, 450).found, false);
assert.equal(mothAccuracyPercent(8, 0), 100);
assert.equal(mothAccuracyPercent(8, 2), 80);
assert.equal(mothAccuracyPercent(0, 0), null);
assert.throws(() => mothAccuracyPercent(-1, 0), /non-negative/);
for (const condition of ['calm', 'wind', 'wrong']) {
  const population = createMothPopulation(12, () => 0.25);
  advanceMothPopulation(population, 0.04, 0.62, condition, 2.5);
  assert.ok(population.every(moth => Number.isFinite(moth.x) && moth.x >= 0.04 && moth.x <= 0.96));
  assert.ok(population.every(moth => Number.isFinite(moth.y) && moth.y >= 0.08 && moth.y <= 0.94));
}
const stationary = createMothPopulation(8, () => 0.5);
advanceMothPopulation(stationary, 2, 0.62, 'calm', 1);
assert.ok(stationary.every(moth => moth.x === 0.5 && moth.y === 0.5));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-moth-census-best'));
assert.equal(MOTH_CENSUS_MANIFEST.storage.owner, 'moth-census');
assert.equal(MOTH_CENSUS_MANIFEST.storage.namespace, 'moth-census/records');
assert.equal(MOTH_CENSUS_MANIFEST.storage.legacySources?.[0]?.name, 'curioid-moth-census-best');
assert.equal(MOTH_CENSUS_MANIFEST.storage.legacySources?.[0]?.access, 'read-only');
assert.equal(parseMothLegacyBest(null), 0);
assert.equal(parseMothLegacyBest('3'), 3);
assert.equal(parseMothLegacyBest('0'), 0);
assert.equal(parseMothLegacyBest('-1'), null);
assert.equal(parseMothLegacyBest('3.5'), null);
assert.equal(parseMothLegacyBest('03'), null);
assert.equal(parseMothLegacyBest('not-a-score'), null);
assert.deepEqual(
  readLegacyLocalStorageKeys({ getItem: key => key === 'curioid-moth-census-best' ? '3' : null }, ['curioid-moth-census-best']),
  [{ key: 'curioid-moth-census-best', value: '3' }],
);
const experienceSource = await readFile(new URL('../src/experiences/moth-census.ts', import.meta.url), 'utf8');
const pageSource = await readFile(new URL('../src/pages/apps/moth-census/index.astro', import.meta.url), 'utf8');
assert.ok(experienceSource.includes('previewOwnerMigration') && experienceSource.includes('executeOwnerMigration'));
assert.ok(experienceSource.includes('saveMigrationSafetySnapshot'));
assert.ok(experienceSource.includes('migrationPending'));
assert.ok(!experienceSource.includes('readLegacyBestScore()'));
assert.ok(pageSource.includes('data-moth-migration-import') && pageSource.includes('data-moth-migration-fresh'));
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
assert.ok(packageJson.scripts['build:moth-census']);
assert.ok(packageJson.scripts['check:moth-census']);
assert.ok(packageJson.scripts['check:moth-census-browser']);
for (const path of ['../src/experiences/moth-census.ts','../src/pages/apps/moth-census/index.astro']) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  assert.ok(!source.includes('\u2014'), path + ' must not contain em dashes.');
}
console.log('Moth Census core rules passed: game rules, strict legacy score parsing, explicit import/fresh choice and owner-scoped migration safeguards.');
