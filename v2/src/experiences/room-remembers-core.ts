export const ROOM_REMEMBERS_LEGACY_BEST_KEY = 'curioid-room-remembers-best';
export const ROOM_REMEMBERS_ROOM_COUNT = 16;
export const ROOM_REMEMBERS_MISTAKE_LIMIT = 3;
export const ROOM_REMEMBERS_FIRST_TARGET = 20;

export type RoomRemembersPhase = 'idle' | 'showing' | 'input' | 'replaying' | 'round-complete' | 'mastered' | 'game-over';

export interface RoomRemembersRun {
  readonly sequence: readonly number[];
  readonly round: number;
  readonly targetRound: number;
  readonly lives: number;
  readonly inputIndex: number;
  readonly mistakes: number;
  readonly phase: RoomRemembersPhase;
}

export interface RoomRemembersWorkspace {
  readonly format: 'curioid-room-remembers-workspace';
  readonly version: 1;
  readonly best: number;
  readonly runsStarted: number;
  readonly roundsCompleted: number;
  readonly mistakes: number;
  readonly runsFinished: number;
  readonly migrationSource: string;
}

export type RoomRemembersEvent = 'run-start' | 'round-complete' | 'mistake' | 'run-finish';
export type RoomRemembersAnswer = {
  readonly run: RoomRemembersRun;
  readonly result: 'ignored' | 'mistake' | 'correct' | 'round-complete' | 'game-over';
};

function safeRoom(value: number): number {
  return Number.isInteger(value) && value >= 0 && value < ROOM_REMEMBERS_ROOM_COUNT ? value : -1;
}

export function createRoomRemembersRun(targetRound = ROOM_REMEMBERS_FIRST_TARGET): RoomRemembersRun {
  const safeTarget = Number.isSafeInteger(targetRound)
    ? Math.max(ROOM_REMEMBERS_FIRST_TARGET, Math.min(ROOM_REMEMBERS_FIRST_TARGET + 100, targetRound))
    : ROOM_REMEMBERS_FIRST_TARGET;
  return {
    sequence: [],
    round: 0,
    targetRound: safeTarget,
    lives: ROOM_REMEMBERS_MISTAKE_LIMIT,
    inputIndex: 0,
    mistakes: 0,
    phase: 'idle',
  };
}

export function startRoomRemembersRun(run: RoomRemembersRun, nextRoom: number): RoomRemembersRun {
  return {
    ...run,
    sequence: [safeRoom(nextRoom)],
    round: 1,
    lives: ROOM_REMEMBERS_MISTAKE_LIMIT,
    inputIndex: 0,
    mistakes: 0,
    phase: 'showing',
  };
}

export function replayRoomRemembersSequence(run: RoomRemembersRun): RoomRemembersRun {
  if (run.sequence.length === 0 || run.phase === 'idle' || run.phase === 'mastered' || run.phase === 'game-over') return run;
  return { ...run, inputIndex: 0, phase: 'showing' };
}

export function submitRoomRemembersAnswer(run: RoomRemembersRun, room: number): RoomRemembersAnswer {
  if (run.phase !== 'input' || run.sequence.length === 0) return { run, result: 'ignored' };
  const expected = run.sequence[run.inputIndex];
  if (safeRoom(room) !== expected) {
    const lives = Math.max(0, run.lives - 1);
    const next: RoomRemembersRun = {
      ...run,
      lives,
      inputIndex: 0,
      mistakes: run.mistakes + 1,
      phase: lives === 0 ? 'game-over' : 'replaying',
    };
    return { run: next, result: lives === 0 ? 'game-over' : 'mistake' };
  }

  const inputIndex = run.inputIndex + 1;
  if (inputIndex === run.sequence.length) {
    return { run: { ...run, inputIndex, phase: 'round-complete' }, result: 'round-complete' };
  }
  return { run: { ...run, inputIndex }, result: 'correct' };
}

export function advanceRoomRemembersRound(run: RoomRemembersRun, nextRoom: number): RoomRemembersRun {
  if (run.phase !== 'round-complete') return run;
  return {
    ...run,
    sequence: [...run.sequence, safeRoom(nextRoom)],
    round: run.round + 1,
    inputIndex: 0,
    phase: 'showing',
  };
}

export function masterRoomRemembersBuilding(run: RoomRemembersRun): RoomRemembersRun {
  if (run.phase !== 'round-complete' || run.round < run.targetRound) return run;
  return {
    ...run,
    sequence: [],
    round: 0,
    targetRound: Math.min(ROOM_REMEMBERS_FIRST_TARGET + 100, run.targetRound + 5),
    inputIndex: 0,
    lives: ROOM_REMEMBERS_MISTAKE_LIMIT,
    phase: 'mastered',
  };
}

export function parseRoomRemembersLegacyBest(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return 0;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000) return null;
  return value;
}

export function createDefaultRoomRemembersWorkspace(best = 0): RoomRemembersWorkspace {
  const safeBest = Number.isSafeInteger(best) ? Math.max(0, Math.min(1_000_000, best)) : 0;
  return {
    format: 'curioid-room-remembers-workspace',
    version: 1,
    best: safeBest,
    runsStarted: 0,
    roundsCompleted: 0,
    mistakes: 0,
    runsFinished: 0,
    migrationSource: 'new',
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function boundedCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000;
}

export function validateRoomRemembersWorkspace(value: unknown): RoomRemembersWorkspace | null {
  if (!isPlainRecord(value)
    || value.format !== 'curioid-room-remembers-workspace'
    || value.version !== 1
    || !boundedCount(value.best)
    || !boundedCount(value.runsStarted)
    || !boundedCount(value.roundsCompleted)
    || !boundedCount(value.mistakes)
    || !boundedCount(value.runsFinished)
    || typeof value.migrationSource !== 'string'
    || value.migrationSource.length > 80) return null;
  return {
    format: 'curioid-room-remembers-workspace',
    version: 1,
    best: value.best,
    runsStarted: value.runsStarted,
    roundsCompleted: value.roundsCompleted,
    mistakes: value.mistakes,
    runsFinished: value.runsFinished,
    migrationSource: value.migrationSource,
  };
}

export function updateRoomRemembersWorkspace(
  workspace: RoomRemembersWorkspace,
  event: RoomRemembersEvent,
  round = 0,
  mistakes = 0,
): RoomRemembersWorkspace {
  const validated = validateRoomRemembersWorkspace(workspace);
  if (!validated) throw new TypeError('The Room Remembers workspace is invalid.');
  const safeRound = Number.isSafeInteger(round) ? Math.max(0, Math.min(1_000_000, round)) : 0;
  const safeMistakes = Number.isSafeInteger(mistakes) ? Math.max(0, Math.min(1_000_000, mistakes)) : 0;
  switch (event) {
    case 'run-start':
      return { ...validated, runsStarted: Math.min(1_000_000, validated.runsStarted + 1) };
    case 'round-complete':
      return {
        ...validated,
        best: Math.max(validated.best, safeRound),
        roundsCompleted: Math.min(1_000_000, validated.roundsCompleted + 1),
      };
    case 'mistake':
      return { ...validated, mistakes: Math.min(1_000_000, validated.mistakes + safeMistakes) };
    case 'run-finish':
      return {
        ...validated,
        best: Math.max(validated.best, safeRound),
        runsFinished: Math.min(1_000_000, validated.runsFinished + 1),
      };
  }
}
