import assert from 'node:assert/strict';
import {
  advanceMothPopulation, createMothPopulation, inspectMothsAt, mothAccuracyPercent,
} from '../src/experiences/moth-census.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS } from '../src/lib/storage/legacy-readers.ts';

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
console.log('Moth Census core rules passed: population bounds, real/decoy classification, one-time counting, accuracy, bounded movement and legacy allowlist.');
