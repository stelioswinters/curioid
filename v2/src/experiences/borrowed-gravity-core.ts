export const BORROWED_GRAVITY_LEGACY_BEST_KEY = 'curioid-borrowed-gravity-best';
export const BORROWED_GRAVITY_FRAGMENT_POSITIONS = Object.freeze([
  { id: 'fragment-1', x: 175, y: 90 },
  { id: 'fragment-2', x: 315, y: 410 },
  { id: 'fragment-3', x: 470, y: 95 },
  { id: 'fragment-4', x: 630, y: 410 },
  { id: 'fragment-5', x: 770, y: 100 },
] as const);

export interface BorrowedGravityFragment {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface BorrowedGravityRun {
  readonly fragments: readonly BorrowedGravityFragment[];
  readonly collected: readonly BorrowedGravityFragment[];
  readonly scannerHits: number;
}

export interface BorrowedGravityWorkspace {
  readonly format: 'curioid-borrowed-gravity-workspace';
  readonly version: 1;
  readonly best: number;
  readonly runsStarted: number;
  readonly wins: number;
  readonly scannerHits: number;
  readonly migrationSource: string;
}

export type BorrowedGravityEvent = 'run-start' | 'scanner-hit' | 'win';

export function createBorrowedGravityRun(): BorrowedGravityRun {
  return {
    fragments: BORROWED_GRAVITY_FRAGMENT_POSITIONS.map(item => ({ ...item })),
    collected: [],
    scannerHits: 0,
  };
}

export function collectBorrowedGravityFragment(run: BorrowedGravityRun, fragmentId: string): BorrowedGravityRun {
  const index = run.fragments.findIndex(fragment => fragment.id === fragmentId);
  if (index < 0) return run;
  const fragment = run.fragments[index];
  if (!fragment) return run;
  return {
    ...run,
    fragments: run.fragments.filter((_, itemIndex) => itemIndex !== index),
    collected: [...run.collected, fragment],
  };
}

/** A scanner hit returns the last collected fragment to its original position. */
export function applyBorrowedGravityScannerHit(run: BorrowedGravityRun): BorrowedGravityRun {
  const restored = run.collected.at(-1);
  const fragments = restored
    ? [...run.fragments, restored].sort((a, b) => a.id.localeCompare(b.id))
    : [...run.fragments];
  return {
    fragments,
    collected: restored ? run.collected.slice(0, -1) : [...run.collected],
    scannerHits: run.scannerHits + 1,
  };
}

export function isBorrowedGravityComplete(run: BorrowedGravityRun, playerX: number, width = 900): boolean {
  return run.collected.length === BORROWED_GRAVITY_FRAGMENT_POSITIONS.length
    && Number.isFinite(playerX)
    && playerX >= width - 78;
}

export function parseBorrowedGravityLegacyBest(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return 0;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0 || value > BORROWED_GRAVITY_FRAGMENT_POSITIONS.length) return null;
  return value;
}

export function createDefaultBorrowedGravityWorkspace(best = 0): BorrowedGravityWorkspace {
  const safeBest = Number.isSafeInteger(best)
    ? Math.max(0, Math.min(BORROWED_GRAVITY_FRAGMENT_POSITIONS.length, best))
    : 0;
  return {
    format: 'curioid-borrowed-gravity-workspace',
    version: 1,
    best: safeBest,
    runsStarted: 0,
    wins: 0,
    scannerHits: 0,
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

export function validateBorrowedGravityWorkspace(value: unknown): BorrowedGravityWorkspace | null {
  if (!isPlainRecord(value)
    || value.format !== 'curioid-borrowed-gravity-workspace'
    || value.version !== 1
    || !boundedCount(value.best)
    || value.best > BORROWED_GRAVITY_FRAGMENT_POSITIONS.length
    || !boundedCount(value.runsStarted)
    || !boundedCount(value.wins)
    || !boundedCount(value.scannerHits)
    || typeof value.migrationSource !== 'string'
    || value.migrationSource.length > 80) return null;

  return {
    format: 'curioid-borrowed-gravity-workspace',
    version: 1,
    best: value.best,
    runsStarted: value.runsStarted,
    wins: value.wins,
    scannerHits: value.scannerHits,
    migrationSource: value.migrationSource,
  };
}

export function updateBorrowedGravityWorkspace(
  workspace: BorrowedGravityWorkspace,
  event: BorrowedGravityEvent,
  score = 0,
): BorrowedGravityWorkspace {
  const validated = validateBorrowedGravityWorkspace(workspace);
  if (!validated) throw new TypeError('Borrowed Gravity workspace is invalid.');
  const safeScore = Number.isSafeInteger(score)
    ? Math.max(0, Math.min(BORROWED_GRAVITY_FRAGMENT_POSITIONS.length, score))
    : 0;

  switch (event) {
    case 'run-start':
      return { ...validated, runsStarted: Math.min(1_000_000, validated.runsStarted + 1) };
    case 'scanner-hit':
      return { ...validated, scannerHits: Math.min(1_000_000, validated.scannerHits + 1) };
    case 'win':
      return {
        ...validated,
        best: Math.max(validated.best, safeScore),
        wins: Math.min(1_000_000, validated.wins + 1),
      };
  }
}
