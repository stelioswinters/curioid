import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  advanceRoomRemembersRound,
  createDefaultRoomRemembersWorkspace,
  createRoomRemembersRun,
  masterRoomRemembersBuilding,
  parseRoomRemembersLegacyBest,
  replayRoomRemembersSequence,
  ROOM_REMEMBERS_FIRST_TARGET,
  ROOM_REMEMBERS_LEGACY_BEST_KEY,
  ROOM_REMEMBERS_MISTAKE_LIMIT,
  ROOM_REMEMBERS_ROOM_COUNT,
  startRoomRemembersRun,
  submitRoomRemembersAnswer,
  updateRoomRemembersWorkspace,
  validateRoomRemembersWorkspace,
} from '../src/experiences/room-remembers-core.ts';
import { ROOM_REMEMBERS_MANIFEST } from '../src/experiences/room-remembers.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS, readLegacyLocalStorageKeys } from '../src/lib/storage/legacy-readers.ts';

assert.equal(ROOM_REMEMBERS_MANIFEST.id, 'room-remembers');
assert.equal(ROOM_REMEMBERS_MANIFEST.version, '2.1.0');
assert.equal(ROOM_REMEMBERS_MANIFEST.storage.owner, 'room-remembers');
assert.equal(ROOM_REMEMBERS_MANIFEST.storage.namespace, 'room-remembers/workspace');
assert.equal(ROOM_REMEMBERS_MANIFEST.storage.legacySources?.[0]?.name, ROOM_REMEMBERS_LEGACY_BEST_KEY);
assert.equal(ROOM_REMEMBERS_MANIFEST.storage.legacySources?.[0]?.access, 'read-only');
assert.deepEqual(ROOM_REMEMBERS_MANIFEST.routeAliases, ['room-remembers', 'original.html#curioid=room-remembers']);
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(ROOM_REMEMBERS_LEGACY_BEST_KEY));
assert.deepEqual(
  readLegacyLocalStorageKeys({ getItem: key => key === ROOM_REMEMBERS_LEGACY_BEST_KEY ? '8' : null }, [ROOM_REMEMBERS_LEGACY_BEST_KEY]),
  [{ key: ROOM_REMEMBERS_LEGACY_BEST_KEY, value: '8' }],
);

assert.equal(ROOM_REMEMBERS_ROOM_COUNT, 16);
assert.equal(ROOM_REMEMBERS_MISTAKE_LIMIT, 3);
assert.equal(parseRoomRemembersLegacyBest(null), 0);
assert.equal(parseRoomRemembersLegacyBest('8'), 8);
assert.equal(parseRoomRemembersLegacyBest('-1'), null);
assert.equal(parseRoomRemembersLegacyBest('not-a-score'), null);

let run = startRoomRemembersRun(createRoomRemembersRun(), 4);
assert.deepEqual(run.sequence, [4]);
assert.equal(run.phase, 'showing');
run = replayRoomRemembersSequence({ ...run, phase: 'input' });
assert.equal(run.phase, 'showing');
assert.equal(run.inputIndex, 0);
let answer = submitRoomRemembersAnswer({ ...run, phase: 'input' }, 4);
assert.equal(answer.result, 'round-complete');
run = advanceRoomRemembersRound(answer.run, 7);
assert.deepEqual(run.sequence, [4, 7]);
assert.equal(run.round, 2);
assert.equal(submitRoomRemembersAnswer({ ...run, phase: 'input' }, 4).result, 'correct');
answer = submitRoomRemembersAnswer({ ...run, phase: 'input', inputIndex: 1 }, 9);
assert.equal(answer.result, 'mistake');
assert.equal(answer.run.lives, 2);
assert.equal(answer.run.phase, 'replaying');
assert.equal(answer.run.sequence.length, 2);
assert.equal(answer.run.mistakes, 1);
assert.equal(submitRoomRemembersAnswer({ ...run, phase: 'input', inputIndex: 0 }, 16).result, 'mistake');

/** @type {import('../src/experiences/room-remembers-core.ts').RoomRemembersRun} */
let failed = { ...createRoomRemembersRun(), sequence: [1], round: 1, phase: 'input' };
for (let i = 0; i < ROOM_REMEMBERS_MISTAKE_LIMIT; i += 1) {
  const result = submitRoomRemembersAnswer({ ...failed, phase: 'input' }, 2);
  failed = result.run;
}
assert.equal(failed.lives, 0);
assert.equal(failed.phase, 'game-over');
assert.equal(failed.sequence.length, 1);

/** @type {import('../src/experiences/room-remembers-core.ts').RoomRemembersRun} */
let mastery = {
  ...createRoomRemembersRun(),
  sequence: [1],
  round: ROOM_REMEMBERS_FIRST_TARGET,
  phase: 'round-complete',
};
mastery = masterRoomRemembersBuilding(mastery);
assert.equal(mastery.phase, 'mastered');
assert.equal(mastery.targetRound, ROOM_REMEMBERS_FIRST_TARGET + 5);
assert.equal(mastery.round, 0);

const initial = createDefaultRoomRemembersWorkspace(8);
assert.equal(initial.best, 8);
assert.equal(validateRoomRemembersWorkspace(initial)?.version, 1);
assert.equal(validateRoomRemembersWorkspace({ ...initial, best: -1 }), null);
assert.equal(validateRoomRemembersWorkspace({ ...initial, mistakes: 1.5 }), null);
let profile = updateRoomRemembersWorkspace(initial, 'run-start');
profile = updateRoomRemembersWorkspace(profile, 'round-complete', 9);
profile = updateRoomRemembersWorkspace(profile, 'mistake', 0, 2);
profile = updateRoomRemembersWorkspace(profile, 'run-finish', 9);
assert.deepEqual(
  { best: profile.best, runsStarted: profile.runsStarted, roundsCompleted: profile.roundsCompleted, mistakes: profile.mistakes, runsFinished: profile.runsFinished },
  { best: 9, runsStarted: 1, roundsCompleted: 1, mistakes: 2, runsFinished: 1 },
);

const experienceSource = await readFile(new URL('../src/experiences/room-remembers.ts', import.meta.url), 'utf8');
const pageSource = await readFile(new URL('../src/pages/apps/room-remembers/index.astro', import.meta.url), 'utf8');
assert.ok(experienceSource.includes('previewOwnerMigration') && experienceSource.includes('executeOwnerMigration'),
  'The Room Remembers must use the owner-authorized migration transaction.');
assert.ok(experienceSource.includes('saveMigrationSafetySnapshot'),
  'The Room Remembers must persist and read back a same-owner migration safety record before import.');
assert.ok(!experienceSource.includes('copied into the new local record'),
  'The Room Remembers must not silently copy legacy data without owner approval.');
assert.ok(experienceSource.includes('migrationPreview.destinationSnapshot'),
  'The Room Remembers must preserve a valid profile created by another tab before presenting migration choices.');
assert.ok(experienceSource.includes('startButton.disabled = false'),
  'The Room Remembers must re-enable gameplay after a successful import or fresh-profile choice.');
assert.ok(pageSource.includes('data-room-migration-import') && pageSource.includes('data-room-migration-fresh'),
  'The Room Remembers must offer explicit import and start-fresh choices.');

const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
assert.ok(packageJson.scripts['build:room-remembers']);
assert.ok(packageJson.scripts['check:room-remembers']);
assert.ok(packageJson.scripts['check:room-remembers-browser']);
const games = JSON.parse(await readFile(new URL('../src/data/experiences/games.json', import.meta.url), 'utf8'));
const entry = games.find(item => item.id === 'room-remembers');
assert.ok(entry, 'The Room Remembers stable catalogue identity is missing.');
assert.equal(entry.v2Path, 'apps/room-remembers/');
assert.equal(entry.category, 'games');
assert.equal(entry.featured, false);

for (const path of [
  '../src/experiences/room-remembers-core.ts',
  '../src/experiences/room-remembers.ts',
  '../src/scripts/room-remembers-page.ts',
  '../src/pages/apps/room-remembers/index.astro',
  '../scripts/build-room-remembers.mjs',
]) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  assert.ok(!source.includes('\u2014'), path + ' must not contain em dashes.');
}
console.log('The Room Remembers source contracts passed: stable identity, read-only score migration, exact memory rules, three-strike game-over and owner-scoped local records.');
