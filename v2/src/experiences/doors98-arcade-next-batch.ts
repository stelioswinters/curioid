import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import type { Doors98ArcadeClassicsGame } from './doors98-arcade-classics-batch.ts';

export const DOORS98_ARCADE_NEXT_BATCH_IDS = Object.freeze([
  'tetris', 'flappy-bell', 'match-three', 'space-invaders', 'asteroids-mini', 'doodle-hop', 'bubble-pop',
] as const);
export type Doors98ArcadeNextBatchId = typeof DOORS98_ARCADE_NEXT_BATCH_IDS[number];

type Point = readonly [number, number];
type MutablePoint = [number, number];

function sampleIndex(random: () => number, maxExclusive: number): number {
  const sample = random();
  const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
  return Math.floor(normalized * maxExclusive);
}

function requireElement<T extends Element>(view: HTMLElement, selector: string): T {
  const element = view.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 Arcade is missing ' + selector + '.');
  return element;
}

interface HighScoreRecord {
  readonly load: Promise<void>;
  readonly value: number;
  save(value: number): Promise<void>;
  flush(): Promise<void>;
}

interface LegacyHighScoreSource {
  readonly raw: string | null;
  readonly value: number;
}

function readLegacyHighScore(key: string | undefined): LegacyHighScoreSource {
  if (!key || typeof window === 'undefined') return { raw: null, value: 0 };
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null || raw.length > 7 || !/^(?:0|[1-9]\d{0,6})$/.test(raw)) return { raw, value: 0 };
    const score = Number(raw);
    return { raw, value: Number.isSafeInteger(score) && score >= 0 && score <= 1_000_000 ? score : 0 };
  } catch {
    return { raw: null, value: 0 };
  }
}

function createHighScoreRecord(
  view: HTMLElement,
  bestOut: HTMLElement,
  storage: AppStorage,
  recordId: string,
  format: string,
  legacyKey?: string,
): HighScoreRecord {
  let value = 0;
  let record: StoredRecord | null = null;
  let readOnly = false;
  let queue: Promise<void> = Promise.resolve();
  let legacySource: LegacyHighScoreSource = { raw: null, value: 0 };
  const choiceRecordId = recordId + '-legacy-choice-v1';
  const snapshotRecordId = recordId + '-legacy-snapshot-v1';
  const choiceFormat = format + '-legacy-choice';
  const snapshotFormat = format + '-legacy-snapshot';
  const makePayload = (best: number): JsonValue => ({ format, version: 1, best });
  const isValidPayload = (payload: unknown): payload is Record<string, unknown> => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
    const data = payload as Record<string, unknown>;
    const best = data.best;
    return data.format === format && data.version === 1 && typeof best === 'number' &&
      Number.isSafeInteger(best) && best >= 0 && best <= 1_000_000;
  };
  const isChoicePayload = (payload: unknown): payload is Record<string, unknown> => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
    const data = payload as Record<string, unknown>;
    return data.format === choiceFormat && data.version === 1 &&
      (data.decision === 'imported' || data.decision === 'fresh') &&
      data.sourceKey === legacyKey && typeof data.sourceRaw === 'string' &&
      typeof data.sourceBest === 'number' && Number.isSafeInteger(data.sourceBest) &&
      data.sourceBest >= 0 && data.sourceBest <= 1_000_000 &&
      typeof data.chosenAt === 'string' && Number.isFinite(Date.parse(data.chosenAt));
  };
  const isSnapshotPayload = (payload: unknown): payload is Record<string, unknown> => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
    const data = payload as Record<string, unknown>;
    const previous = data.destinationBefore;
    const previousIsValid = previous === null || (
      Boolean(previous) && typeof previous === 'object' && !Array.isArray(previous) &&
      (previous as Record<string, unknown>).storageKey === JSON.stringify(['dead-interface', 'dead-interface/desktop', recordId]) &&
      (previous as Record<string, unknown>).ownerAppId === 'dead-interface' &&
      (previous as Record<string, unknown>).namespace === 'dead-interface/desktop' &&
      (previous as Record<string, unknown>).id === recordId &&
      typeof (previous as Record<string, unknown>).schemaVersion === 'number' &&
      Number.isSafeInteger((previous as Record<string, unknown>).schemaVersion) &&
      Number((previous as Record<string, unknown>).schemaVersion) > 0 &&
      typeof (previous as Record<string, unknown>).createdAt === 'string' &&
      Number.isFinite(Date.parse(String((previous as Record<string, unknown>).createdAt))) &&
      typeof (previous as Record<string, unknown>).updatedAt === 'string' &&
      Number.isFinite(Date.parse(String((previous as Record<string, unknown>).updatedAt))) &&
      Object.prototype.hasOwnProperty.call(previous, 'payload')
    );
    return data.format === snapshotFormat && data.version === 1 &&
      data.sourceKey === legacyKey && typeof data.sourceRaw === 'string' &&
      typeof data.sourceBest === 'number' && Number.isSafeInteger(data.sourceBest) &&
      data.sourceBest >= 0 && data.sourceBest <= 1_000_000 &&
      data.destinationRecordId === recordId && previousIsValid &&
      typeof data.capturedAt === 'string' && Number.isFinite(Date.parse(data.capturedAt));
  };
  const persistSnapshot = async (source: LegacyHighScoreSource, previous: StoredRecord | null) => {
    if (source.raw === null || !legacyKey) throw new Error('The previous score source could not be read. No changes were made.');
    const existing = await storage.getRecord(snapshotRecordId);
    if (existing) {
      if (!isSnapshotPayload(existing.payload) || existing.payload.sourceRaw !== source.raw ||
          existing.payload.sourceBest !== source.value) {
        throw new Error('A different score recovery snapshot already exists. Export or review it before retrying.');
      }
      return;
    }
    const destinationBefore = previous ? {
      storageKey: previous.storageKey,
      ownerAppId: previous.ownerAppId,
      namespace: previous.namespace,
      id: previous.id,
      schemaVersion: previous.schemaVersion,
      createdAt: previous.createdAt,
      updatedAt: previous.updatedAt,
      payload: previous.payload,
    } : null;
    const snapshotPayload = {
      format: snapshotFormat,
      version: 1,
      sourceKey: legacyKey,
      sourceRaw: source.raw,
      sourceBest: source.value,
      destinationRecordId: recordId,
      destinationBefore,
      capturedAt: new Date().toISOString(),
    } as JsonValue;
    await storage.compareAndPut(snapshotRecordId, null, snapshotPayload);
    const verified = await storage.getRecord(snapshotRecordId);
    if (!verified || !isSnapshotPayload(verified.payload) ||
        JSON.stringify(verified.payload) !== JSON.stringify(snapshotPayload)) {
      throw new Error('The score recovery snapshot could not be verified. No score was imported.');
    }
  };
  const persistChoice = async (decision: 'imported' | 'fresh', source: LegacyHighScoreSource) => {
    const existing = await storage.getRecord(choiceRecordId);
    if (existing) {
      if (!isChoicePayload(existing.payload) || existing.payload.decision !== decision) {
        throw new Error('A different score migration choice is already recorded.');
      }
      return;
    }
    const choicePayload = {
      format: choiceFormat,
      version: 1,
      decision,
      sourceKey: legacyKey || '',
      sourceRaw: source.raw || '',
      sourceBest: source.value,
      snapshotRecordId,
      chosenAt: new Date().toISOString(),
    } as JsonValue;
    await storage.compareAndPut(choiceRecordId, null, choicePayload);
    const verified = await storage.getRecord(choiceRecordId);
    if (!verified || !isChoicePayload(verified.payload) ||
        JSON.stringify(verified.payload) !== JSON.stringify(choicePayload)) {
      throw new Error('The score migration choice could not be verified. The original score remains unchanged.');
    }
  };
  const showChoice = (legacyBest: number) => {
    const prompt = document.createElement('div');
    prompt.className = 'd98-classic-toolbar d98-score-migration';
    prompt.dataset.doors98ScoreMigration = recordId;
    prompt.setAttribute('role', 'group');
    prompt.setAttribute('aria-label', 'Previous best score choice');
    const status = document.createElement('span');
    status.dataset.doors98ScoreMigrationStatus = '';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'PREVIOUS BEST ' + String(legacyBest) +
      ' FOUND. IMPORT IT INTO THIS SAVE OR START FRESH. THE ORIGINAL SCORE WILL REMAIN UNCHANGED.';
    const importButton = document.createElement('button');
    importButton.type = 'button';
    importButton.dataset.doors98ScoreImport = '';
    importButton.textContent = 'IMPORT PREVIOUS BEST (' + String(legacyBest) + ')';
    const freshButton = document.createElement('button');
    freshButton.type = 'button';
    freshButton.dataset.doors98ScoreFresh = '';
    freshButton.textContent = 'START FRESH';
    let busy = false;
    const decide = async (decision: 'imported' | 'fresh') => {
      if (busy || readOnly) return;
      busy = true;
      importButton.disabled = true;
      freshButton.disabled = true;
      status.textContent = decision === 'imported' ? 'CREATING RECOVERY SNAPSHOT…' : 'SAVING YOUR START-FRESH CHOICE…';
      try {
        const latestSource = readLegacyHighScore(legacyKey);
        if (latestSource.raw !== legacySource.raw || latestSource.value !== legacySource.value) {
          throw new Error('The previous score changed after this preview. Close and reopen the game to review it again.');
        }
        const latestRecord = await storage.getRecord(recordId);
        if ((latestRecord?.updatedAt ?? null) !== (record?.updatedAt ?? null)) {
          throw new Error('The current best score changed in another tab. Close and reopen the game before choosing.');
        }
        if (latestRecord && !isValidPayload(latestRecord.payload)) {
          throw new Error('The current best score has an unknown format. It was left untouched.');
        }
        const currentBest = latestRecord && isValidPayload(latestRecord.payload)
          ? latestRecord.payload.best as number
          : 0;
        await persistSnapshot(latestSource, latestRecord);
        if (decision === 'imported' && latestSource.value > currentBest) {
          const saved = await storage.compareAndPut(recordId, latestRecord?.updatedAt ?? null, makePayload(latestSource.value));
          if (!saved) throw new Error('The score changed during import. The recovery snapshot is preserved; reopen the game to retry.');
          const verified = await storage.getRecord(recordId);
          if (!verified || verified.updatedAt !== saved.updatedAt || !isValidPayload(verified.payload) ||
              verified.payload.best !== latestSource.value) {
            throw new Error('The imported score failed read-back verification. The original score remains preserved in its snapshot.');
          }
          record = verified;
          value = verified.payload.best as number;
          bestOut.textContent = String(value);
        }
        await persistChoice(decision, latestSource);
        prompt.replaceChildren(status);
        status.textContent = decision === 'imported'
          ? 'PREVIOUS BEST IMPORTED AND VERIFIED. THE ORIGINAL SCORE AND RECOVERY SNAPSHOT REMAIN PRESERVED.'
          : 'STARTING FRESH. THE PREVIOUS SCORE AND RECOVERY SNAPSHOT REMAIN PRESERVED.';
      } catch (error) {
        status.textContent = 'SCORE CHOICE NOT COMPLETED / ' +
          String(error instanceof Error ? error.message : error).slice(0, 180);
        importButton.disabled = false;
        freshButton.disabled = false;
        busy = false;
      }
    };
    importButton.addEventListener('click', () => { void decide('imported'); });
    freshButton.addEventListener('click', () => { void decide('fresh'); });
    const help = view.querySelector('.d98-native-help');
    if (help) view.insertBefore(prompt, help);
    else view.append(prompt);
    prompt.append(status, importButton, freshButton);
  };
  const load = (async () => {
    try {
      legacySource = readLegacyHighScore(legacyKey);
      record = await storage.getRecord(recordId);
      if (record) {
        if (!isValidPayload(record.payload)) {
          readOnly = true;
          return;
        }
        const verified = await storage.getRecord(recordId);
        if (!verified || verified.updatedAt !== record.updatedAt || !isValidPayload(verified.payload)) {
          readOnly = true;
          return;
        }
        record = verified;
        value = verified.payload.best as number;
      }
      const choice = await storage.getRecord(choiceRecordId);
      if (choice) {
        if (!isChoicePayload(choice.payload)) readOnly = true;
        return;
      }
      if (!readOnly && legacySource.raw !== null && legacySource.value > value) showChoice(legacySource.value);
    } catch {
      readOnly = true;
    }
  })();
  const save = async (next: number) => {
    await load;
    if (readOnly || !Number.isSafeInteger(next) || next <= value || next > 1_000_000) return;
    value = next;
    const payload = { format, version: 1, best: next } as JsonValue;
    queue = queue.then(async () => {
      const saved = await storage.compareAndPut(recordId, record?.updatedAt ?? null, payload);
      if (!saved) {
        readOnly = true;
        return;
      }
      record = saved;
      const verified = await storage.getRecord(recordId);
      const data = verified?.payload;
      if (!verified || verified.updatedAt !== saved.updatedAt || !data || typeof data !== 'object' ||
          Array.isArray(data) || (data as Record<string, unknown>).best !== next) {
        throw new Error('Arcade high-score read-back did not match.');
      }
      record = verified;
    }).catch(() => { readOnly = true; });
    await queue;
  };
  return { load, get value() { return value; }, save, async flush() { await load; await queue; } };
}

export const DOORS98_TETRIS_WIDTH = 10;
export const DOORS98_TETRIS_HEIGHT = 18;

export function collidesDoors98Tetris(board: readonly (readonly number[])[], cells: readonly Point[]): boolean {
  return cells.some(([x, y]) => x < 0 || x >= DOORS98_TETRIS_WIDTH || y >= DOORS98_TETRIS_HEIGHT ||
    (y >= 0 && (board[y]?.[x] ?? 0) !== 0));
}

export function rotateDoors98TetrisShape(shape: readonly Point[]): MutablePoint[] {
  return shape.map(([x, y]) => [3 - y, x]);
}

export function findDoors98MatchThreeRuns(board: readonly number[], size = 7): number[] {
  if (!Number.isInteger(size) || size < 3 || board.length !== size * size ||
      board.some(value => !Number.isInteger(value) || value < -1 || value > 5)) return [];
  const found = new Set<number>();
  for (let y = 0; y < size; y += 1) {
    let runStart = 0;
    for (let x = 1; x <= size; x += 1) {
      if (x < size && board[y * size + x] !== -1 &&
          board[y * size + x] === board[y * size + x - 1]) continue;
      if (x - runStart >= 3 && board[y * size + runStart] !== -1) {
        for (let at = runStart; at < x; at += 1) found.add(y * size + at);
      }
      runStart = x;
    }
  }
  for (let x = 0; x < size; x += 1) {
    let runStart = 0;
    for (let y = 1; y <= size; y += 1) {
      if (y < size && board[y * size + x] !== -1 &&
          board[y * size + x] === board[(y - 1) * size + x]) continue;
      if (y - runStart >= 3 && board[runStart * size + x] !== -1) {
        for (let at = runStart; at < y; at += 1) found.add(at * size + x);
      }
      runStart = y;
    }
  }
  return [...found].sort((a, b) => a - b);
}

export function swapDoors98MatchThreeTiles(board: readonly number[], first: number, second: number, size = 7): number[] | null {
  if (board.length !== size * size || !Number.isInteger(first) || !Number.isInteger(second) ||
      first < 0 || second < 0 || first >= board.length || second >= board.length ||
      (Math.abs(first - second) !== size &&
       !(Math.abs(first - second) === 1 && Math.floor(first / size) === Math.floor(second / size)))) return null;
  const next = [...board];
  [next[first], next[second]] = [next[second]!, next[first]!];
  return findDoors98MatchThreeRuns(next, size).length ? next : null;
}

export function getDoors98BubbleGroup(board: readonly number[], start: number, size = 9): number[] {
  if (!Number.isInteger(size) || size < 2 || board.length !== size * size ||
      !Number.isInteger(start) || start < 0 || start >= board.length) return [];
  const color = board[start];
  if (color === undefined || color < 0) return [];
  const found = new Set<number>([start]);
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const index = queue[cursor];
    if (index === undefined) continue;
    const x = index % size;
    const y = Math.floor(index / size);
    const neighbors = [x > 0 ? index - 1 : -1, x < size - 1 ? index + 1 : -1,
      y > 0 ? index - size : -1, y < size - 1 ? index + size : -1];
    for (const neighbor of neighbors) {
      if (neighbor < 0 || found.has(neighbor) || board[neighbor] !== color) continue;
      found.add(neighbor);
      queue.push(neighbor);
    }
  }
  return [...found].sort((a, b) => a - b);
}

export function compactDoors98BubbleColumns(board: readonly number[], size = 9, colorCount = 6, random: () => number = Math.random): number[] {
  if (!Number.isInteger(size) || size < 2 || !Number.isInteger(colorCount) || colorCount < 2 ||
      board.length !== size * size || board.some(value => !Number.isInteger(value) || value < -1 || value >= colorCount)) {
    throw new TypeError('Bubble Pop requires a valid square board and colour count.');
  }
  const next = [...board];
  for (let x = 0; x < size; x += 1) {
    const retained: number[] = [];
    for (let y = size - 1; y >= 0; y -= 1) {
      const value = next[y * size + x];
      if (value !== undefined && value >= 0) retained.push(value);
    }
    for (let y = size - 1; y >= 0; y -= 1) {
      next[y * size + x] = retained[size - 1 - y] ?? sampleIndex(random, colorCount);
    }
  }
  return next;
}

export function wrapDoors98ArcadePosition(value: number, limit: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(limit) || limit <= 0) return 0;
  return ((value % limit) + limit) % limit;
}

export function getDoors98InvaderHitIndex(
  aliens: readonly { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly alive: boolean }[],
  x: number,
  y: number,
): number {
  return aliens.findIndex(alien => alien.alive && x > alien.x - 2 && x < alien.x + alien.width + 2 &&
    y < alien.y + alien.height && y > alien.y - 4);
}

export function getDoors98DoodleLandingIndex(
  oldY: number, nextY: number, playerX: number,
  platforms: readonly { readonly x: number; readonly y: number; readonly width: number }[],
): number {
  if (!Number.isFinite(oldY) || !Number.isFinite(nextY) || !Number.isFinite(playerX) || nextY <= oldY) return -1;
  return platforms.findIndex(platform => oldY + 13 <= platform.y && nextY + 13 >= platform.y &&
    playerX > platform.x - 10 && playerX < platform.x + platform.width + 10);
}

type TetrisPiece = { coords: MutablePoint[]; type: number; x: number; y: number };

function createTetrisGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const boardOut = requireElement<HTMLElement>(view, '[data-tetris-board]');
  const scoreOut = requireElement<HTMLElement>(view, '[data-tetris-score]');
  const linesOut = requireElement<HTMLElement>(view, '[data-tetris-lines]');
  const bestOut = requireElement<HTMLElement>(view, '[data-tetris-best]');
  const stateOut = requireElement<HTMLElement>(view, '[data-tetris-state]');
  const status = requireElement<HTMLElement>(view, '[data-tetris-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-tetris-start]');
  const pauseButton = requireElement<HTMLButtonElement>(view, '[data-tetris-pause]');
  const moveButtons = [...view.querySelectorAll<HTMLButtonElement>('[data-tetris-move]')];
  const high = createHighScoreRecord(view, bestOut, storage, 'native-tetris-best', 'curioid-doors98-tetris-best', 'curioid-doors98-tetris-best-v1');
  const shapes: readonly (readonly Point[])[] = [
    [[0, 1], [1, 1], [2, 1], [3, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[2, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 1]],
  ];
  const fresh = () => Array.from({ length: DOORS98_TETRIS_HEIGHT }, () => Array<number>(DOORS98_TETRIS_WIDTH).fill(0));
  let board = fresh();
  let piece: TetrisPiece | null = null;
  let score = 0, lines = 0, targetLines = 10, timer = 0;
  let playing = false, paused = false, dead = false, opened = false;
  const cells = (): MutablePoint[] => piece ? piece.coords.map(([x, y]) => [piece!.x + x, piece!.y + y]) : [];
  const stop = () => { if (timer) window.clearInterval(timer); timer = 0; };
  const collision = (positions: readonly Point[]) => collidesDoors98Tetris(board, positions);
  const render = () => {
    const fragment = document.createDocumentFragment();
    const moving = new Set(cells().map(([x, y]) => String(x) + ',' + String(y)));
    for (let y = 0; y < DOORS98_TETRIS_HEIGHT; y += 1) {
      for (let x = 0; x < DOORS98_TETRIS_WIDTH; x += 1) {
        const value = board[y]?.[x] ?? 0;
        const falling = moving.has(String(x) + ',' + String(y));
        const cell = document.createElement('i');
        cell.className = 'd98-tetris-cell c' + (value || (falling && piece ? piece.type + 1 : 0));
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', value || falling ? 'Occupied' : 'Empty');
        fragment.append(cell);
      }
    }
    boardOut.replaceChildren(fragment);
    scoreOut.textContent = String(score);
    linesOut.textContent = String(lines);
    bestOut.textContent = String(Math.max(high.value, score));
    stateOut.textContent = dead ? 'GAME OVER' : paused ? 'PAUSED' : playing ? 'RUNNING' : 'READY';
    pauseButton.disabled = !opened || !playing || dead;
    moveButtons.forEach(button => { button.disabled = !opened || !playing || paused || dead; });
    startButton.disabled = !opened;
  };
  const spawn = () => {
    const type = sampleIndex(Math.random, shapes.length);
    piece = { coords: (shapes[type] ?? shapes[0] ?? []).map(([x, y]) => [x, y]), type, x: 3, y: 0 };
    if (collision(cells())) {
      playing = false; dead = true; stop();
      status.textContent = 'The stack reached the ceiling. Start another shift.';
    }
  };
  const lock = () => {
    if (!piece) return;
    const type = piece.type + 1;
    for (const [x, y] of cells()) {
      if (y < 0) {
        dead = true; playing = false; stop();
        status.textContent = 'The stack reached the ceiling. Start another shift.';
        render();
        return;
      }
      const row = board[y];
      if (row) row[x] = type;
    }
    let cleared = 0;
    for (let y = DOORS98_TETRIS_HEIGHT - 1; y >= 0; y -= 1) {
      if (board[y]?.every(Boolean)) {
        board.splice(y, 1);
        board.unshift(Array<number>(DOORS98_TETRIS_WIDTH).fill(0));
        cleared += 1;
        y += 1;
      }
    }
    if (cleared) {
      lines += cleared;
      score += [0, 100, 300, 500, 800][cleared] ?? 1000;
      if (score > high.value) void high.save(score);
      if (lines >= targetLines) {
        status.textContent = String(targetLines) + ' lines cleared. The next shift asks for ' + String(targetLines + 10) + '.';
        targetLines += 10;
      } else status.textContent = String(cleared) + ' row' + (cleared === 1 ? '' : 's') + ' cleared.';
    }
    piece = null;
    spawn();
    if (!dead && !cleared) status.textContent = 'Keep the stack below the ceiling.';
    render();
  };
  const step = () => {
    if (!playing || paused || dead || !piece) return;
    const next = cells().map(([x, y]) => [x, y + 1] as MutablePoint);
    if (collision(next)) lock();
    else { piece.y += 1; render(); }
  };
  const move = (dx: number) => {
    if (!playing || paused || dead || !piece) return;
    const next = cells().map(([x, y]) => [x + dx, y] as MutablePoint);
    if (!collision(next)) { piece.x += dx; render(); }
  };
  const rotate = () => {
    if (!playing || paused || dead || !piece) return;
    const rotated = rotateDoors98TetrisShape(piece.coords);
    for (const kick of [0, -1, 1, -2, 2]) {
      const next = rotated.map(([x, y]) => [piece!.x + x + kick, piece!.y + y] as MutablePoint);
      if (!collision(next)) { piece.coords = rotated; piece.x += kick; render(); return; }
    }
  };
  const drop = () => {
    if (!playing || paused || dead || !piece) return;
    let distance = 0;
    while (!collision(cells().map(([x, y]) => [x, y + 1] as MutablePoint))) {
      piece.y += 1; distance += 1;
    }
    score += distance * 2;
    lock();
  };
  const start = () => {
    if (!opened) return;
    stop(); board = fresh(); piece = null; score = 0; lines = 0; targetLines = 10;
    dead = false; paused = false; playing = true; spawn();
    status.textContent = 'The room is clear. Stack carefully.';
    if (!dead) timer = window.setInterval(step, 470);
    render(); boardOut.focus();
  };
  const togglePause = () => {
    if (!playing || dead || !opened) return;
    paused = !paused;
    if (paused) stop(); else if (!timer) timer = window.setInterval(step, 470);
    status.textContent = paused ? 'The pieces are waiting.' : 'Back to the stack.';
    render();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!opened || !playing || paused || dead ||
        (event.target instanceof HTMLElement && event.target.closest('input,textarea,select'))) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => move(-1), ArrowRight: () => move(1),
      ArrowDown: step, ArrowUp: rotate, ' ': drop,
    };
    const action = actions[event.key];
    if (action) { event.preventDefault(); action(); }
  };
  const onMove = (event: Event) => {
    const button = event.currentTarget as HTMLButtonElement;
    const actions: Record<string, () => void> = { left: () => move(-1), right: () => move(1), rotate, down: step };
    actions[button.dataset.tetrisMove ?? '']?.();
  };
  view.addEventListener('keydown', onKeyDown);
  startButton.addEventListener('click', start);
  pauseButton.addEventListener('click', togglePause);
  moveButtons.forEach(button => button.addEventListener('click', onMove));
  return {
    async open() { await high.load; opened = true; paused = false; render(); },
    async close() { opened = false; playing = false; paused = false; stop(); render(); },
    pause() { if (opened) { paused = true; stop(); render(); } },
    resume() {
      if (!opened) return;
      paused = false;
      if (playing && !dead && !timer) timer = window.setInterval(step, 470);
      render();
    },
    async save() { await high.flush(); },
    async dispose() {
      opened = false; stop();
      view.removeEventListener('keydown', onKeyDown);
      startButton.removeEventListener('click', start);
      pauseButton.removeEventListener('click', togglePause);
      moveButtons.forEach(button => button.removeEventListener('click', onMove));
      await high.flush();
    },
  };
}

interface BirdState { y: number; velocity: number; }
interface PipeState { x: number; top: number; passed: boolean; }

export function advanceDoors98FlappyBird(bird: BirdState, deltaSeconds: number): BirdState {
  const delta = Number.isFinite(deltaSeconds) ? Math.min(0.05, Math.max(0, deltaSeconds)) : 0;
  const velocity = bird.velocity + 860 * delta;
  return { y: bird.y + velocity * delta, velocity };
}

function createFlappyBellGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const canvas = requireElement<HTMLCanvasElement>(view, '[data-flappy-canvas]');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Flappy Bell could not create its canvas context.');
  const scoreOut = requireElement<HTMLElement>(view, '[data-flappy-score]');
  const bestOut = requireElement<HTMLElement>(view, '[data-flappy-best]');
  const status = requireElement<HTMLElement>(view, '[data-flappy-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-flappy-start]');
  const high = createHighScoreRecord(view, bestOut, storage, 'native-flappy-bell-best', 'curioid-doors98-flappy-best', 'curioid-doors98-flappy-best-v1');
  let frame = 0, playing = false, paused = false, opened = false, last = 0, score = 0, target = 10;
  let bird: BirdState = { y: 145, velocity: 0 };
  let pipes: PipeState[] = [];
  const draw = () => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    const gradient = context.createLinearGradient(0, 0, 0, 300);
    gradient.addColorStop(0, '#dce9df'); gradient.addColorStop(1, '#f5efd9');
    context.fillStyle = gradient; context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#b9cbbd'; context.setLineDash([4, 8]);
    for (let y = 20; y < 300; y += 34) { context.beginPath(); context.moveTo(0, y); context.lineTo(520, y); context.stroke(); }
    context.setLineDash([]);
    pipes.forEach(pipe => {
      context.fillStyle = '#607e69'; context.fillRect(pipe.x, 0, 48, pipe.top);
      context.fillRect(pipe.x, pipe.top + 108, 48, 300 - pipe.top - 108);
      context.fillStyle = '#789779'; context.fillRect(pipe.x - 4, pipe.top - 10, 56, 10);
      context.fillRect(pipe.x - 4, pipe.top + 108, 56, 10);
    });
    context.fillStyle = '#c99d55'; context.beginPath(); context.arc(110, bird.y, 13, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#fff8e7'; context.beginPath(); context.arc(115, bird.y - 4, 4.5, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#4a3439'; context.beginPath(); context.arc(116, bird.y - 4, 2, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#b56d65'; context.beginPath(); context.moveTo(121, bird.y);
    context.lineTo(133, bird.y + 4); context.lineTo(121, bird.y + 7); context.fill();
    context.fillStyle = '#8caa8b'; context.fillRect(0, 286, 520, 14);
    scoreOut.textContent = String(score); bestOut.textContent = String(Math.max(high.value, score));
  };
  const stop = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; };
  const end = () => {
    playing = false;
    status.textContent = 'Flight ended. You passed ' + String(score) + ' door' + (score === 1 ? '' : 's') + '.';
    if (score > high.value) void high.save(score);
    stop(); draw();
  };
  const tick = (timestamp: number) => {
    if (!opened || !playing || paused) { frame = 0; return; }
    const delta = Math.min(0.035, Math.max(0, (timestamp - last) / 1000 || 0));
    last = timestamp;
    bird = advanceDoors98FlappyBird(bird, delta);
    if (!pipes.length || pipes[pipes.length - 1]!.x < 330) pipes.push({ x: 540, top: 45 + sampleIndex(Math.random, 131), passed: false });
    pipes.forEach(pipe => {
      pipe.x -= 155 * delta;
      if (!pipe.passed && pipe.x + 48 < 110) { pipe.passed = true; score += 1; }
    });
    pipes = pipes.filter(pipe => pipe.x > -60);
    if (score >= target) {
      end(); status.textContent = 'FLIGHT ' + String(score) + ' / NEXT FLIGHT TARGET ' + String(target + 5) + '.';
      target += 5; return;
    }
    const hit = bird.y < 12 || bird.y > 276 ||
      pipes.some(pipe => 121 > pipe.x && 99 < pipe.x + 48 &&
        (bird.y - 11 < pipe.top || bird.y + 11 > pipe.top + 108));
    draw();
    if (hit) { end(); return; }
    frame = window.requestAnimationFrame(tick);
  };
  const start = () => {
    if (!opened) return;
    stop(); pipes = []; score = 0; bird = { y: 145, velocity: 0 };
    last = performance.now(); playing = true; paused = false;
    status.textContent = 'Little wing, large building.'; draw();
    frame = window.requestAnimationFrame(tick); canvas.focus();
  };
  const flap = () => {
    if (!opened) return;
    if (!playing) { start(); return; }
    if (paused) return;
    bird.velocity = -285; draw();
  };
  const onCanvasPointer = () => flap();
  const onKeyDown = (event: KeyboardEvent) => {
    if (!opened || ![' ', 'ArrowUp', 'w', 'W'].includes(event.key) ||
        (event.target instanceof HTMLElement && event.target.closest('input,textarea,select'))) return;
    event.preventDefault(); flap();
  };
  canvas.addEventListener('pointerdown', onCanvasPointer);
  view.addEventListener('keydown', onKeyDown);
  startButton.addEventListener('click', start);
  return {
    async open() { await high.load; opened = true; paused = false; bestOut.textContent = String(high.value); draw(); },
    async close() { opened = false; paused = false; playing = false; stop(); },
    pause() { if (opened) { paused = true; stop(); } },
    resume() { if (opened) { paused = false; if (playing && !frame) { last = performance.now(); frame = window.requestAnimationFrame(tick); } } },
    async save() { await high.flush(); },
    async dispose() {
      opened = false; playing = false; stop();
      canvas.removeEventListener('pointerdown', onCanvasPointer);
      view.removeEventListener('keydown', onKeyDown);
      startButton.removeEventListener('click', start);
      await high.flush();
    },
  };
}

function createMatchThreeGame(view: HTMLElement): Doors98ArcadeClassicsGame {
  const grid = requireElement<HTMLElement>(view, '[data-match-board]');
  const scoreOut = requireElement<HTMLElement>(view, '[data-match-score]');
  const movesOut = requireElement<HTMLElement>(view, '[data-match-moves]');
  const status = requireElement<HTMLElement>(view, '[data-match-status]');
  const newButton = requireElement<HTMLButtonElement>(view, '[data-match-new]');
  const size = 7, colors = 5;
  let board: number[] = [], score = 0, target = 500, moves = 0, selected = -1, timer = 0;
  let opened = false, paused = false, resolving = false;
  let targetMessage = '';
  const stopTimer = () => { if (timer) window.clearTimeout(timer); timer = 0; };
  const hasMove = (candidate: readonly number[]) => {
    for (let index = 0; index < candidate.length; index += 1) {
      const right = index % size < size - 1 ? index + 1 : -1;
      const down = index + size < candidate.length ? index + size : -1;
      for (const neighbor of [right, down]) {
        if (neighbor < 0) continue;
        const swap = [...candidate];
        [swap[index], swap[neighbor]] = [swap[neighbor]!, swap[index]!];
        if (findDoors98MatchThreeRuns(swap, size).length) return true;
      }
    }
    return false;
  };
  const createBoard = () => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const candidate: number[] = [];
      for (let index = 0; index < size * size; index += 1) {
        const x = index % size, y = Math.floor(index / size);
        const choices = Array.from({ length: colors }, (_, color) => color)
          .filter(color => !(x >= 2 && candidate[index - 1] === color && candidate[index - 2] === color) &&
            !(y >= 2 && candidate[index - size] === color && candidate[index - size * 2] === color));
        candidate.push(choices[sampleIndex(Math.random, choices.length)] ?? 0);
      }
      if (!findDoors98MatchThreeRuns(candidate, size).length && hasMove(candidate)) return candidate;
    }
    return Array.from({ length: size * size }, (_, index) => (index % size + Math.floor(index / size) * 2) % colors);
  };
  const render = () => {
    const fragment = document.createDocumentFragment();
    board.forEach((value, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'd98-match-gem gem-' + value + (index === selected ? ' selected' : '');
      button.dataset.matchGem = String(index);
      button.setAttribute('aria-label', 'Row ' + (Math.floor(index / size) + 1) + ', column ' +
        (index % size + 1) + ', colour ' + (value + 1));
      button.disabled = !opened || paused || resolving;
      fragment.append(button);
    });
    grid.replaceChildren(fragment); scoreOut.textContent = String(score); movesOut.textContent = String(moves);
    newButton.disabled = !opened || paused;
  };
  const cascade = () => {
    if (!opened || paused) { resolving = true; return; }
    const matches = findDoors98MatchThreeRuns(board, size);
    if (!matches.length) {
      resolving = false;
      status.textContent = targetMessage || 'Choose two neighbouring tiles.';
      targetMessage = '';
      if (!hasMove(board)) { board = createBoard(); status.textContent = 'No swaps remained. The board has been reshuffled.'; }
      render(); return;
    }
    score += matches.length * 10;
    if (score >= target) {
      const reached = target;
      while (score >= target) target += 250;
      targetMessage = 'Target ' + String(reached) + ' reached. Next board target: ' + String(target) + '.';
      status.textContent = targetMessage;
    } else {
      status.textContent = String(matches.length) + ' tiles cleared. Cascades score again.';
    }
    matches.forEach(index => { board[index] = -1; });
    for (let x = 0; x < size; x += 1) {
      const retained: number[] = [];
      for (let y = size - 1; y >= 0; y -= 1) {
        const value = board[y * size + x];
        if (value !== undefined && value >= 0) retained.push(value);
      }
      for (let y = size - 1; y >= 0; y -= 1) board[y * size + x] = retained[size - 1 - y] ?? sampleIndex(Math.random, colors);
    }
    render();
    timer = window.setTimeout(() => { timer = 0; cascade(); }, 140);
  };
  const onGridClick = (event: Event) => {
    if (!opened || paused || resolving) return;
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-match-gem]');
    if (!button || !grid.contains(button)) return;
    const index = Number(button.dataset.matchGem);
    if (!Number.isInteger(index) || index < 0 || index >= board.length) return;
    if (selected < 0) { selected = index; render(); return; }
    if (index === selected) { selected = -1; render(); return; }
    const swapped = swapDoors98MatchThreeTiles(board, selected, index, size);
    if (!swapped) { selected = index; status.textContent = 'No line. Choose a neighbouring tile that makes three.'; render(); return; }
    board = swapped; selected = -1; moves += 1; status.textContent = 'A line found. The colours are shifting.';
    resolving = true; render(); cascade();
  };
  const reset = () => {
    stopTimer(); board = createBoard(); score = 0; moves = 0; selected = -1; resolving = false; targetMessage = '';
    status.textContent = 'Find a matching line of three. Target: ' + String(target) + ' points.'; render();
  };
  const onNew = () => { if (opened && !paused) reset(); };
  grid.addEventListener('click', onGridClick);
  newButton.addEventListener('click', onNew);
  return {
    async open() {
      opened = true;
      paused = false;
      if (!board.length) reset();
      else {
        render();
        if (resolving && !timer) timer = window.setTimeout(() => { timer = 0; cascade(); }, 0);
      }
    },
    async close() { opened = false; paused = false; stopTimer(); render(); },
    pause() { paused = true; stopTimer(); render(); },
    resume() { paused = false; if (resolving && !timer) timer = window.setTimeout(() => { timer = 0; cascade(); }, 0); render(); },
    async save() {},
    async dispose() { opened = false; stopTimer(); grid.removeEventListener('click', onGridClick); newButton.removeEventListener('click', onNew); },
  };
}

interface Invader { x: number; y: number; readonly width: number; readonly height: number; alive: boolean; }
interface Shot { x: number; y: number; }

function createSpaceInvadersGame(view: HTMLElement): Doors98ArcadeClassicsGame {
  const canvas = requireElement<HTMLCanvasElement>(view, '[data-invader-canvas]');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Night Patrol could not create its canvas context.');
  const scoreOut = requireElement<HTMLElement>(view, '[data-invader-score]');
  const livesOut = requireElement<HTMLElement>(view, '[data-invader-lives]');
  const waveOut = requireElement<HTMLElement>(view, '[data-invader-wave]');
  const status = requireElement<HTMLElement>(view, '[data-invader-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-invader-start]');
  const leftButton = requireElement<HTMLButtonElement>(view, '[data-invader-left]');
  const rightButton = requireElement<HTMLButtonElement>(view, '[data-invader-right]');
  const fireButton = requireElement<HTMLButtonElement>(view, '[data-invader-fire]');
  let frame = 0, opened = false, playing = false, paused = false, last = 0;
  let score = 0, lives = 3, wave = 1, targetWave = 3, playerX = 260;
  let aliens: Invader[] = [], bullets: Shot[] = [], alienBullets: Shot[] = [];
  let direction = 1, cooldown = 0;
  const keys = new Set<string>();
  const stop = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; };
  const formation = () => {
    aliens = Array.from({ length: 4 }, (_, row) =>
      Array.from({ length: 8 }, (_, column) => ({
        x: 58 + column * 54, y: 38 + row * 31, width: 27, height: 17, alive: true,
      }))).flat();
    bullets = []; alienBullets = []; direction = wave % 2 ? 1 : -1;
  };
  const draw = () => {
    context.fillStyle = '#101c25'; context.fillRect(0, 0, 520, 320);
    context.fillStyle = '#27414a';
    for (let index = 0; index < 42; index += 1) context.fillRect((index * 97) % 520, (index * 53) % 260, 1.4, 1.4);
    context.fillStyle = '#d6ff69'; context.beginPath(); context.moveTo(playerX, 286);
    context.lineTo(playerX - 14, 309); context.lineTo(playerX + 14, 309); context.closePath(); context.fill();
    aliens.forEach((alien, index) => {
      if (!alien.alive) return;
      context.fillStyle = ['#b5d38d', '#d4bd78', '#8fc4bd', '#d59c8c'][Math.floor(index / 8) % 4] ?? '#b5d38d';
      context.fillRect(alien.x, alien.y, alien.width, alien.height);
      context.fillRect(alien.x + 4, alien.y - 4, 5, 4); context.fillRect(alien.x + 18, alien.y - 4, 5, 4);
    });
    context.fillStyle = '#fff6c7'; bullets.forEach(bullet => context.fillRect(bullet.x - 2, bullet.y - 8, 4, 10));
    context.fillStyle = '#e9a18b'; alienBullets.forEach(bullet => context.fillRect(bullet.x - 2, bullet.y - 4, 4, 8));
    scoreOut.textContent = String(score); livesOut.textContent = String(lives); waveOut.textContent = String(wave);
  };
  const end = (message: string) => { playing = false; status.textContent = message; stop(); draw(); };
  const fire = () => {
    if (!opened || !playing || paused || cooldown > 0) return;
    bullets.push({ x: playerX, y: 282 }); cooldown = 0.24;
  };
  const tick = (timestamp: number) => {
    if (!opened || !playing || paused) { frame = 0; return; }
    const delta = Math.min(0.04, Math.max(0, (timestamp - last) / 1000 || 0));
    last = timestamp; cooldown = Math.max(0, cooldown - delta);
    if (keys.has('ArrowLeft') || keys.has('a')) playerX -= 270 * delta;
    if (keys.has('ArrowRight') || keys.has('d')) playerX += 270 * delta;
    playerX = Math.min(504, Math.max(16, playerX));
    if (keys.has(' ')) fire();
    const live = aliens.filter(alien => alien.alive);
    live.forEach(alien => { alien.x += direction * 30 * delta; });
    if (live.some(alien => alien.x < 8 || alien.x + alien.width > 512)) {
      direction *= -1;
      live.forEach(alien => { alien.x = Math.min(512 - alien.width, Math.max(8, alien.x)); alien.y += 13; });
    }
    bullets.forEach(bullet => { bullet.y -= 380 * delta; });
    alienBullets.forEach(bullet => { bullet.y += 210 * delta; });
    for (const bullet of bullets) {
      const hitIndex = getDoors98InvaderHitIndex(live, bullet.x, bullet.y);
      if (hitIndex >= 0) { const hit = live[hitIndex]; if (hit) hit.alive = false; bullet.y = -20; score += 10; }
    }
    bullets = bullets.filter(bullet => bullet.y > -12);
    alienBullets = alienBullets.filter(bullet => bullet.y < 325);
    if (Math.random() < delta * 0.34 && live.length) {
      const shooter = live[sampleIndex(Math.random, live.length)];
      if (shooter) alienBullets.push({ x: shooter.x + shooter.width / 2, y: shooter.y + shooter.height });
    }
    if (alienBullets.some(bullet => Math.abs(bullet.x - playerX) < 13 && bullet.y > 283 && bullet.y < 312)) {
      lives -= 1; alienBullets = [];
      if (lives <= 0) { end('The landing strip is quiet. Start another patrol.'); return; }
    }
    if (live.some(alien => alien.alive && alien.y > 260)) { end('The invaders reached the lower row. Try again.'); return; }
    if (!aliens.some(alien => alien.alive)) {
      wave += 1;
      if (wave >= targetWave) { end('Patrol complete: ' + String(wave - 1) + ' waves cleared.'); targetWave += 1; return; }
      formation(); status.textContent = 'Wave ' + String(wave) + '. They have brought more friends.';
    }
    draw(); frame = window.requestAnimationFrame(tick);
  };
  const start = () => {
    if (!opened) return;
    stop(); score = 0; lives = 3; wave = 1; playerX = 260; cooldown = 0; keys.clear();
    formation(); playing = true; paused = false; last = performance.now();
    status.textContent = 'Patrol active. Keep the landing strip clear.';
    draw(); frame = window.requestAnimationFrame(tick); canvas.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!opened || (event.target instanceof HTMLElement && event.target.closest('input,textarea,select'))) return;
    const key = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', ' ', 'a', 'd'].includes(key)) {
      event.preventDefault(); keys.add(event.key === ' ' ? ' ' : key === 'a' ? 'a' : key === 'd' ? 'd' : event.key);
    }
  };
  const onKeyUp = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase(); keys.delete(event.key === ' ' ? ' ' : key === 'a' ? 'a' : key === 'd' ? 'd' : event.key);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!opened || !playing || paused) return;
    const rect = canvas.getBoundingClientRect();
    playerX = Math.min(504, Math.max(16, (event.clientX - rect.left) * 520 / Math.max(1, rect.width)));
  };
  const onPointerDownLeft = () => keys.add('ArrowLeft'), onPointerDownRight = () => keys.add('ArrowRight');
  const onPointerUpLeft = () => keys.delete('ArrowLeft'), onPointerUpRight = () => keys.delete('ArrowRight');
  canvas.addEventListener('pointermove', onPointerMove);
  view.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
  leftButton.addEventListener('pointerdown', onPointerDownLeft); rightButton.addEventListener('pointerdown', onPointerDownRight);
  leftButton.addEventListener('pointerup', onPointerUpLeft); leftButton.addEventListener('pointerleave', onPointerUpLeft);
  leftButton.addEventListener('pointercancel', onPointerUpLeft);
  rightButton.addEventListener('pointerup', onPointerUpRight); rightButton.addEventListener('pointerleave', onPointerUpRight);
  rightButton.addEventListener('pointercancel', onPointerUpRight);
  startButton.addEventListener('click', start); fireButton.addEventListener('click', fire);
  return {
    async open() { opened = true; paused = false; formation(); draw(); },
    async close() { opened = false; playing = false; paused = false; stop(); keys.clear(); },
    pause() { paused = true; stop(); keys.clear(); },
    resume() { paused = false; if (opened && playing && !frame) { last = performance.now(); frame = window.requestAnimationFrame(tick); } },
    async save() {},
    async dispose() {
      opened = false; playing = false; stop(); keys.clear();
      canvas.removeEventListener('pointermove', onPointerMove);
      view.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
      leftButton.removeEventListener('pointerdown', onPointerDownLeft); rightButton.removeEventListener('pointerdown', onPointerDownRight);
      leftButton.removeEventListener('pointerup', onPointerUpLeft); leftButton.removeEventListener('pointerleave', onPointerUpLeft);
      leftButton.removeEventListener('pointercancel', onPointerUpLeft);
      rightButton.removeEventListener('pointerup', onPointerUpRight); rightButton.removeEventListener('pointerleave', onPointerUpRight);
      rightButton.removeEventListener('pointercancel', onPointerUpRight);
      startButton.removeEventListener('click', start); fireButton.removeEventListener('click', fire);
    },
  };
}

interface ArcadeShip { x: number; y: number; angle: number; vx: number; vy: number; }
interface Asteroid { x: number; y: number; radius: number; angle: number; spin: number; vx: number; vy: number; }
interface AsteroidShot { x: number; y: number; vx: number; vy: number; life: number; }

function createAsteroidsGame(view: HTMLElement): Doors98ArcadeClassicsGame {
  const canvas = requireElement<HTMLCanvasElement>(view, '[data-asteroid-canvas]');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Orbital Cleanup could not create its canvas context.');
  const scoreOut = requireElement<HTMLElement>(view, '[data-asteroid-score]');
  const livesOut = requireElement<HTMLElement>(view, '[data-asteroid-lives]');
  const status = requireElement<HTMLElement>(view, '[data-asteroid-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-asteroid-start]');
  const controls = ['left', 'right', 'thrust', 'fire'].map(name =>
    requireElement<HTMLButtonElement>(view, '[data-asteroid-' + name + ']'));
  let frame = 0, opened = false, playing = false, paused = false, last = 0;
  let score = 0, lives = 3, fields = 0, targetFields = 3;
  let ship: ArcadeShip = { x: 260, y: 160, angle: -Math.PI / 2, vx: 0, vy: 0 };
  let rocks: Asteroid[] = [], shots: AsteroidShot[] = [];
  const keys = new Set<string>();
  let shotCooldown = 0, invulnerable = 0;
  const controlKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', ' '];
  const stop = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; };
  const makeRock = (x = Math.random() * 520, y = Math.random() * 320, radius = 27): Asteroid => ({
    x, y, radius, angle: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 1.7,
    vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80,
  });
  const resetField = () => {
    rocks = Array.from({ length: 5 }, () => makeRock());
    shots = []; ship = { x: 260, y: 160, angle: -Math.PI / 2, vx: 0, vy: 0 }; invulnerable = 2;
  };
  const wrap = (object: { x: number; y: number }) => {
    object.x = wrapDoors98ArcadePosition(object.x, 520);
    object.y = wrapDoors98ArcadePosition(object.y, 320);
  };
  const draw = () => {
    context.fillStyle = '#101d29'; context.fillRect(0, 0, 520, 320);
    context.strokeStyle = '#35525a'; context.lineWidth = 1;
    for (let index = 0; index < 35; index += 1) context.fillRect((index * 83) % 520, (index * 47) % 320, 1, 1);
    context.strokeStyle = '#c1d5c2'; context.lineWidth = 2;
    rocks.forEach(rock => {
      context.beginPath();
      for (let index = 0; index < 9; index += 1) {
        const angle = rock.angle + index * Math.PI * 2 / 9;
        const radius = rock.radius * (0.78 + ((index * 7) % 4) * 0.07);
        const x = rock.x + Math.cos(angle) * radius, y = rock.y + Math.sin(angle) * radius;
        if (index) context.lineTo(x, y); else context.moveTo(x, y);
      }
      context.closePath(); context.stroke();
    });
    context.fillStyle = '#f7e6a8';
    shots.forEach(shot => { context.beginPath(); context.arc(shot.x, shot.y, 2.6, 0, Math.PI * 2); context.fill(); });
    if (invulnerable <= 0 || Math.floor(performance.now() / 130) % 2 === 0) {
      context.save(); context.translate(ship.x, ship.y); context.rotate(ship.angle);
      context.strokeStyle = '#d6ff69'; context.lineWidth = 2; context.beginPath();
      context.moveTo(15, 0); context.lineTo(-11, -10); context.lineTo(-7, 0); context.lineTo(-11, 10);
      context.closePath(); context.stroke(); context.restore();
    }
    scoreOut.textContent = String(score); livesOut.textContent = String(lives);
  };
  const finish = () => { playing = false; status.textContent = 'The field has become still. Launch another cleanup run.'; stop(); draw(); };
  const fire = () => {
    if (!opened || !playing || paused || shotCooldown > 0) return;
    shots.push({
      x: ship.x + Math.cos(ship.angle) * 15, y: ship.y + Math.sin(ship.angle) * 15,
      vx: ship.vx + Math.cos(ship.angle) * 245, vy: ship.vy + Math.sin(ship.angle) * 245, life: 1.3,
    });
    shotCooldown = 0.19;
  };
  const tick = (timestamp: number) => {
    if (!opened || !playing || paused) { frame = 0; return; }
    const delta = Math.min(0.035, Math.max(0, (timestamp - last) / 1000 || 0));
    last = timestamp; shotCooldown = Math.max(0, shotCooldown - delta); invulnerable = Math.max(0, invulnerable - delta);
    if (keys.has('ArrowLeft') || keys.has('a')) ship.angle -= 3.4 * delta;
    if (keys.has('ArrowRight') || keys.has('d')) ship.angle += 3.4 * delta;
    if (keys.has('ArrowUp') || keys.has('w')) {
      ship.vx += Math.cos(ship.angle) * 165 * delta; ship.vy += Math.sin(ship.angle) * 165 * delta;
    }
    if (keys.has(' ')) fire();
    ship.x += ship.vx * delta; ship.y += ship.vy * delta;
    ship.vx *= Math.pow(0.986, delta * 60); ship.vy *= Math.pow(0.986, delta * 60); wrap(ship);
    rocks.forEach(rock => {
      rock.x += rock.vx * delta; rock.y += rock.vy * delta; rock.angle += rock.spin * delta; wrap(rock);
    });
    shots.forEach(shot => {
      shot.x += shot.vx * delta; shot.y += shot.vy * delta; shot.life -= delta; wrap(shot);
    });
    shots = shots.filter(shot => shot.life > 0);
    for (const shot of [...shots]) {
      const index = rocks.findIndex(rock => Math.hypot(rock.x - shot.x, rock.y - shot.y) < rock.radius);
      if (index < 0) continue;
      const rock = rocks.splice(index, 1)[0]; shots.splice(shots.indexOf(shot), 1);
      if (!rock) continue;
      score += rock.radius > 19 ? 20 : 50;
      if (rock.radius > 18) rocks.push(makeRock(rock.x, rock.y, rock.radius * 0.58), makeRock(rock.x, rock.y, rock.radius * 0.58));
    }
    if (invulnerable <= 0 && rocks.some(rock => Math.hypot(rock.x - ship.x, rock.y - ship.y) < rock.radius + 10)) {
      lives -= 1; ship.x = 260; ship.y = 160; ship.vx = 0; ship.vy = 0; invulnerable = 2.1;
      if (lives <= 0) { finish(); return; }
    }
    if (!rocks.length) {
      score += 100; fields += 1;
      if (fields >= targetFields) {
        finish(); status.textContent = 'ORBIT CLEARED / ' + String(fields) + ' FIELDS / NEXT RUN ' + String(targetFields + 1) + '.';
        targetFields += 1; return;
      }
      rocks = Array.from({ length: 4 + fields }, () => makeRock());
      status.textContent = 'Orbit cleared. A new debris field has arrived.';
    }
    draw(); frame = window.requestAnimationFrame(tick);
  };
  const start = () => {
    if (!opened) return;
    stop(); score = 0; lives = 3; fields = 0; keys.clear(); shotCooldown = 0; resetField();
    playing = true; paused = false; last = performance.now(); status.textContent = 'Engines ready. Keep moving.';
    draw(); frame = window.requestAnimationFrame(tick); canvas.focus();
  };
  const normalizeKey = (key: string) => key.length === 1 ? key.toLowerCase() : key;
  const onKeyDown = (event: KeyboardEvent) => {
    if (!opened || (event.target instanceof HTMLElement && event.target.closest('input,textarea,select'))) return;
    const key = normalizeKey(event.key);
    if (controlKeys.includes(event.key) || ['a', 'd', 'w'].includes(key)) { event.preventDefault(); keys.add(key); }
  };
  const onKeyUp = (event: KeyboardEvent) => { keys.delete(normalizeKey(event.key)); };
  const handlers = controls.map((button, index) => {
    const key = controlKeys[index] ?? '';
    const down = () => keys.add(key), up = () => keys.delete(key);
    button.addEventListener('pointerdown', down); button.addEventListener('pointerup', up);
    button.addEventListener('pointerleave', up); button.addEventListener('pointercancel', up);
    return { button, down, up };
  });
  const onCanvasPointer = () => canvas.focus();
  canvas.addEventListener('pointerdown', onCanvasPointer);
  view.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
  startButton.addEventListener('click', start);
  return {
    async open() { opened = true; paused = false; draw(); },
    async close() { opened = false; playing = false; paused = false; stop(); keys.clear(); },
    pause() { paused = true; stop(); keys.clear(); },
    resume() { paused = false; if (opened && playing && !frame) { last = performance.now(); frame = window.requestAnimationFrame(tick); } },
    async save() {},
    async dispose() {
      opened = false; playing = false; stop(); keys.clear(); canvas.removeEventListener('pointerdown', onCanvasPointer);
      view.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
      startButton.removeEventListener('click', start);
      handlers.forEach(({ button, down, up }) => {
        button.removeEventListener('pointerdown', down); button.removeEventListener('pointerup', up);
        button.removeEventListener('pointerleave', up); button.removeEventListener('pointercancel', up);
      });
    },
  };
}

function createDoodleHopGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const canvas = requireElement<HTMLCanvasElement>(view, '[data-hop-canvas]');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Doodle Hop could not create its canvas context.');
  const scoreOut = requireElement<HTMLElement>(view, '[data-hop-score]');
  const bestOut = requireElement<HTMLElement>(view, '[data-hop-best]');
  const status = requireElement<HTMLElement>(view, '[data-hop-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-hop-start]');
  const leftButton = requireElement<HTMLButtonElement>(view, '[data-hop-left]');
  const rightButton = requireElement<HTMLButtonElement>(view, '[data-hop-right]');
  const high = createHighScoreRecord(view, bestOut, storage, 'native-doodle-hop-best', 'curioid-doors98-hop-best', 'curioid-doors98-hop-best-v1');
  type Platform = { x: number; y: number; width: number; };
  type Player = { x: number; y: number; vx: number; vy: number; };
  let frame = 0, opened = false, playing = false, paused = false, last = 0;
  let score = 0, target = 100, best = 0;
  let player: Player = { x: 250, y: 180, vx: 0, vy: 0 };
  let platforms: Platform[] = [], camera = 0;
  const keys = new Set<string>();
  const stop = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; };
  const reset = () => {
    platforms = [
      { x: 215, y: 302, width: 90 }, { x: 55, y: 250, width: 72 },
      { x: 325, y: 207, width: 74 }, { x: 155, y: 156, width: 78 },
      { x: 365, y: 105, width: 68 }, { x: 45, y: 55, width: 70 },
    ];
    player = { x: 255, y: 270, vx: 0, vy: -480 }; camera = 0; score = 0;
  };
  const draw = () => {
    context.fillStyle = '#e7f0e6'; context.fillRect(0, 0, 520, 340);
    context.strokeStyle = '#d0dfd2';
    for (let y = 20; y < 340; y += 28) { context.beginPath(); context.moveTo(0, y); context.lineTo(520, y); context.stroke(); }
    platforms.forEach(platform => {
      context.fillStyle = '#719b77'; context.fillRect(platform.x, platform.y - camera, platform.width, 8);
      context.fillStyle = '#a5c29b'; context.fillRect(platform.x, platform.y - camera, platform.width, 3);
    });
    context.fillStyle = '#d7aa64'; context.beginPath(); context.arc(player.x, player.y - camera, 13, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#fff'; context.beginPath(); context.arc(player.x + 4, player.y - camera - 3, 3, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#485a54'; context.beginPath(); context.arc(player.x + 4, player.y - camera - 3, 1.4, 0, Math.PI * 2); context.fill();
    scoreOut.textContent = String(score); bestOut.textContent = String(Math.max(best, score));
  };
  const end = () => {
    playing = false;
    status.textContent = 'Climb ended at ' + String(score) + ' metres. There is always another staircase.';
    if (score > best) { best = score; void high.save(score); }
    stop(); draw();
  };
  const tick = (timestamp: number) => {
    if (!opened || !playing || paused) { frame = 0; return; }
    const delta = Math.min(0.035, Math.max(0, (timestamp - last) / 1000 || 0));
    last = timestamp;
    if (keys.has('arrowleft') || keys.has('a')) player.vx = -220;
    else if (keys.has('arrowright') || keys.has('d')) player.vx = 220;
    else player.vx *= 0.9;
    const oldY = player.y;
    player.vy += 850 * delta; player.x += player.vx * delta; player.y += player.vy * delta;
    if (player.x < 0) player.x = 520;
    if (player.x > 520) player.x = 0;
    const landed = player.vy > 0 ? getDoors98DoodleLandingIndex(oldY, player.y, player.x, platforms) : -1;
    if (landed >= 0) {
      const platform = platforms[landed];
      if (platform) { player.y = platform.y - 14; player.vy = -480; }
    }
    if (player.y - camera < 130) {
      camera = Math.min(camera, player.y - 130);
      score = Math.max(score, Math.floor(-camera / 10));
      if (score >= target) {
        end(); target += 50;
        status.textContent = 'CLIMB ' + String(score) + 'M / NEXT TARGET ' + String(target) + 'M.';
        return;
      }
      while (platforms[platforms.length - 1]!.y - camera > 45) {
        const previous = platforms[platforms.length - 1]!;
        const width = 56 + Math.random() * 32;
        const previousCenter = previous.x + previous.width / 2;
        const nextCenter = Math.min(520 - width / 2, Math.max(width / 2,
          previousCenter + (Math.random() * 2 - 1) * 130));
        platforms.push({
          x: nextCenter - width / 2,
          y: previous.y - 54 - Math.random() * 30,
          width,
        });
      }
      platforms = platforms.filter(platform => platform.y - camera < 360);
    }
    if (player.y - camera > 350) { end(); return; }
    draw(); frame = window.requestAnimationFrame(tick);
  };
  const start = () => {
    if (!opened) return;
    stop(); reset(); keys.clear(); playing = true; paused = false; last = performance.now();
    status.textContent = 'Up we go. Mind the gaps.'; draw(); frame = window.requestAnimationFrame(tick); canvas.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!opened || !['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(event.key) ||
        (event.target instanceof HTMLElement && event.target.closest('input,textarea,select'))) return;
    event.preventDefault(); keys.add(event.key.toLowerCase());
  };
  const onKeyUp = (event: KeyboardEvent) => { keys.delete(event.key.toLowerCase()); };
  const onLeftDown = () => keys.add('arrowleft'), onLeftUp = () => keys.delete('arrowleft');
  const onRightDown = () => keys.add('arrowright'), onRightUp = () => keys.delete('arrowright');
  leftButton.addEventListener('pointerdown', onLeftDown); leftButton.addEventListener('pointerup', onLeftUp);
  leftButton.addEventListener('pointerleave', onLeftUp); leftButton.addEventListener('pointercancel', onLeftUp);
  rightButton.addEventListener('pointerdown', onRightDown); rightButton.addEventListener('pointerup', onRightUp);
  rightButton.addEventListener('pointerleave', onRightUp); rightButton.addEventListener('pointercancel', onRightUp);
  view.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
  startButton.addEventListener('click', start);
  return {
    async open() { await high.load; best = high.value; opened = true; paused = false; draw(); },
    async close() { opened = false; playing = false; paused = false; stop(); keys.clear(); },
    pause() { paused = true; stop(); keys.clear(); },
    resume() { paused = false; if (opened && playing && !frame) { last = performance.now(); frame = window.requestAnimationFrame(tick); } },
    async save() { await high.flush(); },
    async dispose() {
      opened = false; playing = false; stop(); keys.clear();
      leftButton.removeEventListener('pointerdown', onLeftDown); leftButton.removeEventListener('pointerup', onLeftUp);
      leftButton.removeEventListener('pointerleave', onLeftUp); leftButton.removeEventListener('pointercancel', onLeftUp);
      rightButton.removeEventListener('pointerdown', onRightDown); rightButton.removeEventListener('pointerup', onRightUp);
      rightButton.removeEventListener('pointerleave', onRightUp); rightButton.removeEventListener('pointercancel', onRightUp);
      view.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
      startButton.removeEventListener('click', start); await high.flush();
    },
  };
}

function createBubblePopGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const grid = requireElement<HTMLElement>(view, '[data-bubble-grid]');
  const scoreOut = requireElement<HTMLElement>(view, '[data-bubble-score]');
  const bestOut = requireElement<HTMLElement>(view, '[data-bubble-best]');
  const status = requireElement<HTMLElement>(view, '[data-bubble-status]');
  const newButton = requireElement<HTMLButtonElement>(view, '[data-bubble-new]');
  const size = 9, colorCount = 6;
  let board: number[] = [], score = 0, target = 500, opened = false, paused = false;
  const high = createHighScoreRecord(view, bestOut, storage, 'native-bubble-pop-best', 'curioid-doors98-bubble-best', 'curioid-doors98-bubble-best-v1');
  const render = () => {
    const fragment = document.createDocumentFragment();
    board.forEach((value, index) => {
      const color = Number.isInteger(value) && value >= 0 && value < colorCount ? value : 0;
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'd98-bubble-dot c' + color;
      button.dataset.bubbleIndex = String(index);
      button.setAttribute('aria-label', 'Bubble colour ' + (color + 1) + ', row ' +
        (Math.floor(index / size) + 1) + ', column ' + (index % size + 1));
      button.disabled = !opened || paused;
      fragment.append(button);
    });
    grid.replaceChildren(fragment); scoreOut.textContent = String(score);
    bestOut.textContent = String(Math.max(high.value, score)); newButton.disabled = !opened || paused;
  };
  const newBoard = () => {
    board = Array.from({ length: size * size }, () => sampleIndex(Math.random, colorCount));
    score = 0; status.textContent = 'Find a cluster of two or more connected bubbles.'; render();
  };
  const onGridClick = (event: Event) => {
    if (!opened || paused) return;
    const targetElement = event.target instanceof Element ? event.target : null;
    const button = targetElement?.closest<HTMLButtonElement>('[data-bubble-index]');
    if (!button || !grid.contains(button)) return;
    const group = getDoors98BubbleGroup(board, Number(button.dataset.bubbleIndex), size);
    if (group.length < 2) { status.textContent = 'That bubble is alone. Try a connected group.'; return; }
    group.forEach(cell => { board[cell] = -1; });
    const points = group.length * group.length * 5;
    score += points;
    board = compactDoors98BubbleColumns(board, size, colorCount);
    if (score > high.value) void high.save(score);
    status.textContent = 'Popped ' + String(group.length) + ' bubbles for ' + String(points) + ' points.';
    if (score >= target) { status.textContent += ' NEXT TARGET ' + String(target + 250) + '.'; target += 250; }
    render();
  };
  const onNew = () => { if (opened && !paused) newBoard(); };
  grid.addEventListener('click', onGridClick); newButton.addEventListener('click', onNew);
  return {
    async open() { await high.load; opened = true; paused = false; if (!board.length) newBoard(); else render(); },
    async close() { opened = false; paused = false; render(); },
    pause() { paused = true; render(); }, resume() { paused = false; render(); },
    async save() { await high.flush(); },
    async dispose() {
      opened = false; grid.removeEventListener('click', onGridClick); newButton.removeEventListener('click', onNew);
      await high.flush();
    },
  };
}

export interface Doors98ArcadeNextBatch {
  has(programId: string): programId is Doors98ArcadeNextBatchId;
  open(programId: Doors98ArcadeNextBatchId): Promise<void>;
  close(programId: Doors98ArcadeNextBatchId): Promise<void>;
  pause(programId: Doors98ArcadeNextBatchId): void;
  resume(programId: Doors98ArcadeNextBatchId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

function createGames(root: HTMLElement, storage: AppStorage): Record<Doors98ArcadeNextBatchId, Doors98ArcadeClassicsGame> {
  const views = Object.fromEntries(DOORS98_ARCADE_NEXT_BATCH_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Arcade is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98ArcadeNextBatchId, HTMLElement>;
  return {
    tetris: createTetrisGame(views.tetris, storage),
    'flappy-bell': createFlappyBellGame(views['flappy-bell'], storage),
    'match-three': createMatchThreeGame(views['match-three']),
    'space-invaders': createSpaceInvadersGame(views['space-invaders']),
    'asteroids-mini': createAsteroidsGame(views['asteroids-mini']),
    'doodle-hop': createDoodleHopGame(views['doodle-hop'], storage),
    'bubble-pop': createBubblePopGame(views['bubble-pop'], storage),
  };
}

export function createDoors98ArcadeNextBatch(root: HTMLElement, storage: AppStorage): Doors98ArcadeNextBatch {
  const games = createGames(root, storage);
  const has = (id: string): id is Doors98ArcadeNextBatchId =>
    (DOORS98_ARCADE_NEXT_BATCH_IDS as readonly string[]).includes(id);
  return {
    has,
    async open(id) { await games[id].open(); },
    async close(id) { await games[id].close(); },
    pause(id) { games[id].pause(); },
    resume(id) { games[id].resume(); },
    async save() { await Promise.all(Object.values(games).map(game => game.save())); },
    async dispose() { await Promise.all(Object.values(games).map(game => game.dispose())); },
  };
}
