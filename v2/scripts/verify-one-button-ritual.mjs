import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  evaluateRitualHit,
  normalizeRitualAngle,
  ritualAngularDistance,
  ritualRoundDynamics,
} from '../src/experiences/one-button-ritual-engine.ts';

assert.equal(normalizeRitualAngle(0), 0);
assert.ok(Math.abs(normalizeRitualAngle(Math.PI * 4 + 0.25) - 0.25) < 1e-10);
assert.ok(Math.abs(ritualAngularDistance(0.02, Math.PI * 2 - 0.02) - 0.04) < 1e-10);
assert.throws(() => normalizeRitualAngle(Number.NaN), /finite/);

const first = ritualRoundDynamics(1, 50);
const middle = ritualRoundDynamics(25, 50);
const final = ritualRoundDynamics(50, 50);
assert.equal(first.dualLock, false);
assert.equal(middle.dualLock, true);
assert.equal(final.dualLock, true);
assert.ok(final.pointerSpeed > first.pointerSpeed, 'Pointer should accelerate through the run.');
assert.ok(final.targetSpeed > first.targetSpeed, 'Target should accelerate through the run.');
assert.ok(final.tolerance < first.tolerance, 'The timing window should tighten through the run.');
assert.ok(evaluateRitualHit(0.1, 0.12, first.tolerance).success);
assert.equal(evaluateRitualHit(0, Math.PI, first.tolerance).success, false);
assert.equal(evaluateRitualHit(1, 1, first.tolerance).accuracy, 1);
assert.throws(() => ritualRoundDynamics(0), /outside the run/);
assert.throws(() => ritualRoundDynamics(1, 1), /between 2 and 200/);
assert.equal(ritualRoundDynamics(25, 50).dualLock, true, 'Dual lock must begin at round 25.');
assert.equal(ritualRoundDynamics(30, 60).dualLock, true, 'Extended rituals must keep the original round-25 difficulty transition.');
assert.ok(ritualRoundDynamics(60, 60).pointerSpeed > ritualRoundDynamics(50, 50).pointerSpeed,
  'The next ritual must continue the original acceleration curve beyond the first 50 rounds.');
assert.equal(ritualRoundDynamics(70, 70).tolerance, 0.07,
  'The target timing window must retain its minimum-width clamp in extended rounds.');

const experienceSource = await readFile(new URL('../src/experiences/one-button-ritual.ts', import.meta.url), 'utf8');
const pageSource = await readFile(new URL('../src/pages/apps/one-button-ritual/index.astro', import.meta.url), 'utf8');
const pageEntrySource = await readFile(new URL('../src/scripts/one-button-ritual-page.ts', import.meta.url), 'utf8');
assert.ok(experienceSource.includes('previewOwnerMigration') && experienceSource.includes('executeOwnerMigration'),
  'One-Button Ritual must use the owner-authorized migration transaction.');
assert.ok(experienceSource.includes('saveMigrationSafetySnapshot'),
  'One-Button Ritual must persist and read back a same-owner rollback snapshot before import.');
assert.ok(experienceSource.includes('legacySources:') && experienceSource.includes('curioid-ritual-best-chain-v4'),
  'The exact legacy score key must be declared as read-only by its owner.');
assert.ok(!experienceSource.includes('copied into 2.0'),
  'Legacy score data must not be silently copied on first launch.');
assert.ok(pageSource.includes('data-ritual-migration-import') && pageSource.includes('data-ritual-migration-fresh'),
  'One-Button Ritual must present explicit import and start-fresh choices.');
assert.ok(pageEntrySource.includes('legacySources:') && pageEntrySource.includes('ONE_BUTTON_RITUAL_MANIFEST.storage.legacySources'),
  'The page entry must bind the exact legacy source to the same app owner.');
assert.throws(() => evaluateRitualHit(0, 0, 0), /greater than zero/);

console.log('One-Button Ritual rules passed: angle wrap, source-derived difficulty curve, dual-lock rounds and timing accuracy.');
