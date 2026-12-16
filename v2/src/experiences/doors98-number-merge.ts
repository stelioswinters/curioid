import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';

export const DOORS98_NUMBER_MERGE_SIZE = 4;
export const DOORS98_NUMBER_MERGE_RECORD_ID = 'native-number-merge-best';
export const DOORS98_NUMBER_MERGE_RECORD_FORMAT = 'curioid-doors98-number-merge-best';
const CELL_COUNT = 16;
export type NumberMergeDirection = 'up' | 'right' | 'down' | 'left';
export type NumberMergeBoard = readonly number[];
export interface NumberMergeResult { readonly board: number[]; readonly changed: boolean; readonly gained: number; }

const validBoard = (board: readonly number[]) => board.length === CELL_COUNT &&
  board.every(value => Number.isSafeInteger(value) && value >= 0 && (value === 0 || Math.log2(value) % 1 === 0));

export function createDoors98NumberMergeBoard(): number[] { return Array<number>(CELL_COUNT).fill(0); }

export function spawnDoors98NumberMergeTile(board: NumberMergeBoard, random: () => number = Math.random): number[] {
  if (!validBoard(board)) throw new TypeError('Number Merge requires a valid sixteen-cell board.');
  const free = board.map((value, index) => value === 0 ? index : -1).filter(index => index >= 0);
  if (!free.length) return [...board];
  const sample = random();
  const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
  const target = free[Math.floor(normalized * free.length)];
  if (target === undefined) return [...board];
  const valueSample = random();
  const next = [...board];
  next[target] = Number.isFinite(valueSample) && valueSample >= 0.9 ? 4 : 2;
  return next;
}

export function moveDoors98NumberMergeBoard(board: NumberMergeBoard, direction: NumberMergeDirection): NumberMergeResult {
  if (!validBoard(board)) throw new TypeError('Number Merge requires a valid sixteen-cell board.');
  if (!['up', 'right', 'down', 'left'].includes(direction)) throw new TypeError('Unknown Number Merge direction.');
  const next = [...board];
  let gained = 0;
  for (let line = 0; line < 4; line += 1) {
    const ids: number[] = [];
    for (let step = 0; step < 4; step += 1) {
      if (direction === 'left') ids.push(line * 4 + step);
      else if (direction === 'right') ids.push(line * 4 + 3 - step);
      else if (direction === 'up') ids.push(step * 4 + line);
      else ids.push((3 - step) * 4 + line);
    }
    const values = ids.map(index => board[index] ?? 0).filter(value => value > 0);
    const merged: number[] = [];
    for (let index = 0; index < values.length; index += 1) {
      const current = values[index] ?? 0;
      if (current === (values[index + 1] ?? -1)) {
        const value = current * 2;
        if (!Number.isSafeInteger(value)) throw new RangeError('Number Merge tile value exceeds the safe integer limit.');
        merged.push(value);
        gained += value;
        index += 1;
      } else merged.push(current);
    }
    ids.forEach((id, index) => { next[id] = merged[index] ?? 0; });
  }
  return { board: next, changed: next.some((value, index) => value !== board[index]), gained };
}

export function hasDoors98NumberMergeMoves(board: NumberMergeBoard): boolean {
  if (!validBoard(board)) return false;
  if (board.includes(0)) return true;
  for (let row = 0; row < 4; row += 1) for (let column = 0; column < 4; column += 1) {
    const value = board[row * 4 + column] ?? 0;
    if (column < 3 && value === board[row * 4 + column + 1]) return true;
    if (row < 3 && value === board[(row + 1) * 4 + column]) return true;
  }
  return false;
}

export function parseDoors98NumberMergeBest(value: unknown): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.format !== DOORS98_NUMBER_MERGE_RECORD_FORMAT || record.version !== 1 ||
      !Number.isSafeInteger(record.best) || (record.best as number) < 0) return null;
  return record.best as number;
}

export interface Doors98NumberMergeGame {
  open(): Promise<void>;
  close(): Promise<void>;
  pause(): void;
  resume(): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98NumberMergeGame(view: HTMLElement, storage: AppStorage): Doors98NumberMergeGame {
  const grid = view.querySelector<HTMLElement>('[data-merge-grid]');
  const scoreOut = view.querySelector<HTMLElement>('[data-merge-score]');
  const bestOut = view.querySelector<HTMLElement>('[data-merge-best]');
  const targetOut = view.querySelector<HTMLElement>('[data-merge-target]');
  const statusOut = view.querySelector<HTMLElement>('[data-merge-status]');
  const newButton = view.querySelector<HTMLButtonElement>('[data-merge-new]');
  if (!grid || !scoreOut || !bestOut || !targetOut || !statusOut || !newButton) throw new Error('Doors98 Number Merge is missing a required control.');

  const cells = Array.from({ length: CELL_COUNT }, (_, index) => {
    const cell = document.createElement('i');
    cell.className = 'd98-merge-cell';
    cell.dataset.mergeCell = String(index);
    cell.setAttribute('role', 'gridcell');
    return cell;
  });
  grid.replaceChildren(...cells);

  let board = createDoors98NumberMergeBoard();
  let score = 0, best = 0, target = 2048;
  let record: StoredRecord | null = null;
  let readOnly = false, open = false, ended = false, lifecyclePaused = false;
  let statusText = 'Loading saved best score…';
  let saveQueue: Promise<void> = Promise.resolve();

  const render = () => {
    cells.forEach((cell, index) => {
      const value = board[index] ?? 0;
      cell.textContent = value ? String(value) : '';
      cell.dataset.value = String(value);
      cell.setAttribute('aria-label', value ? 'Tile ' + value : 'Empty cell');
      cell.classList.toggle('is-empty', value === 0);
      cell.classList.toggle('is-filled', value > 0);
      cell.classList.toggle('is-large', value >= 1024);
    });
    scoreOut.textContent = String(score);
    bestOut.textContent = String(best);
    targetOut.textContent = String(target);
    statusOut.textContent = statusText;
    newButton.disabled = lifecyclePaused || !open;
  };
  const setStatus = (message: string) => { statusText = message; render(); };

  const loading = (async () => {
    try {
      record = await storage.getRecord(DOORS98_NUMBER_MERGE_RECORD_ID);
      if (record) {
        const parsed = parseDoors98NumberMergeBest(record.payload);
        if (parsed === null) {
          readOnly = true;
          statusText = 'BEST SCORE READ-ONLY / The malformed saved record was preserved.';
        } else { best = parsed; statusText = 'BEST SCORE LOADED FROM THIS DOORS98 PROFILE.'; }
      }
    } catch (error) {
      readOnly = true;
      statusText = 'BEST SCORE COULD NOT BE VERIFIED / ' + String(error).slice(0, 110);
    }
    render();
  })();

  const saveBest = (nextBest: number) => {
    if (nextBest <= best) return;
    best = nextBest;
    render();
    if (readOnly) { setStatus('NEW BEST / The saved record is read-only and was left untouched.'); return; }
    const payload = { format: DOORS98_NUMBER_MERGE_RECORD_FORMAT, version: 1, best: nextBest } as JsonValue;
    saveQueue = saveQueue.then(async () => {
      const saved = await storage.compareAndPut(DOORS98_NUMBER_MERGE_RECORD_ID, record?.updatedAt ?? null, payload);
      if (!saved) { readOnly = true; setStatus('BEST SCORE SAVE STOPPED / A newer record in another tab was preserved.'); return; }
      record = saved;
      const verified = await storage.getRecord(DOORS98_NUMBER_MERGE_RECORD_ID);
      if (!verified || verified.updatedAt !== saved.updatedAt || parseDoors98NumberMergeBest(verified.payload) !== nextBest) {
        throw new Error('Best score read-back did not match.');
      }
      record = verified;
      setStatus('NEW BEST SAVED AND VERIFIED IN THIS BROWSER.');
    }).catch(error => {
      readOnly = true;
      setStatus('BEST SCORE SAVE FAILED / ' + String(error).slice(0, 120) + '. The game can continue.');
    });
  };

  const startNewGame = () => {
    if (!open || lifecyclePaused) return;
    board = spawnDoors98NumberMergeTile(spawnDoors98NumberMergeTile(createDoors98NumberMergeBoard()));
    score = 0; target = 2048; ended = false;
    setStatus('NEW BOARD / Slide matching tiles together. Only changed moves spawn a tile.');
  };
  const move = (direction: NumberMergeDirection) => {
    if (!open || lifecyclePaused || ended) return;
    const result = moveDoors98NumberMergeBoard(board, direction);
    if (!result.changed) { setStatus('NO MOVE / The board stays exactly as it was.'); return; }
    board = spawnDoors98NumberMergeTile(result.board);
    score += result.gained;
    if (score > best) saveBest(score);
    if (board.some(value => value >= target)) {
      setStatus('TARGET ' + target.toLocaleString() + ' REACHED / Keep playing for the next tile.');
      target *= 2;
    } else setStatus('MOVED ' + direction.toUpperCase() + '.');
    if (!hasDoors98NumberMergeMoves(board)) {
      ended = true;
      setStatus('NO MOVES REMAIN / Start a new board to play again.');
    } else render();
  };
  const onClick = (event: Event) => {
    const targetElement = event.target instanceof Element ? event.target : null;
    const directionButton = targetElement?.closest<HTMLButtonElement>('[data-merge-dir]');
    if (directionButton && view.contains(directionButton)) {
      const direction = directionButton.dataset.mergeDir;
      if (direction === 'up' || direction === 'right' || direction === 'down' || direction === 'left') move(direction);
      return;
    }
    const newGameButton = targetElement?.closest<HTMLButtonElement>('[data-merge-new]');
    if (newGameButton && view.contains(newGameButton)) startNewGame();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open || view.hidden || lifecyclePaused || ended || event.altKey || event.ctrlKey || event.metaKey) return;
    const directions: Record<string, NumberMergeDirection> = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    move(direction);
  };
  view.addEventListener('click', onClick);
  window.addEventListener('keydown', onKeyDown);

  return {
    async open() { await loading; open = true; lifecyclePaused = false; startNewGame(); },
    async close() { open = false; await loading; await saveQueue; setStatus('GAME CLOSED / BEST SCORE AND PROFILE DATA ARE PRESERVED.'); },
    pause() { lifecyclePaused = true; setStatus('PAUSED WHILE DOORS98 IS HIDDEN. Resume the page to continue.'); },
    resume() { lifecyclePaused = false; if (open) render(); },
    async save() { await loading; await saveQueue; },
    async dispose() {
      open = false;
      view.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown);
      await loading; await saveQueue;
    },
  };
}
