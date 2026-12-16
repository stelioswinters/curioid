import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';

export const DOORS98_SNAKE_SIZE = 16;
export const DOORS98_SNAKE_RECORD_ID = 'native-snake-best';
export const DOORS98_SNAKE_RECORD_FORMAT = 'curioid-doors98-snake-best';
const CELL_COUNT = DOORS98_SNAKE_SIZE * DOORS98_SNAKE_SIZE;
const INITIAL_SPEED_MS = 135;
const MIN_SPEED_MS = 70;

export type Doors98SnakeDirection = 'up' | 'right' | 'down' | 'left';
export type Doors98SnakeStatus = 'ready' | 'running' | 'wall' | 'collision' | 'filled';
export interface Doors98SnakeState {
  readonly body: readonly number[];
  readonly food: number;
  readonly direction: Doors98SnakeDirection;
  readonly score: number;
  readonly status: Doors98SnakeStatus;
}
const DELTAS: Readonly<Record<Doors98SnakeDirection, readonly [number, number]>> = Object.freeze({
  up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0],
});
function isReverse(a: Doors98SnakeDirection, b: Doors98SnakeDirection): boolean {
  return (a === 'up' && b === 'down') || (a === 'down' && b === 'up') ||
    (a === 'left' && b === 'right') || (a === 'right' && b === 'left');
}

export function createDoors98SnakeState(food: number): Doors98SnakeState {
  const row = Math.floor(DOORS98_SNAKE_SIZE / 2);
  return { body: [row * DOORS98_SNAKE_SIZE + 7, row * DOORS98_SNAKE_SIZE + 6, row * DOORS98_SNAKE_SIZE + 5],
    food, direction: 'right', score: 0, status: 'ready' };
}

export function chooseDoors98SnakeFood(body: readonly number[], random: () => number = Math.random): number | null {
  const occupied = new Set(body);
  const free: number[] = [];
  for (let i = 0; i < CELL_COUNT; i += 1) if (!occupied.has(i)) free.push(i);
  if (!free.length) return null;
  const sample = random();
  const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
  return free[Math.floor(normalized * free.length)] ?? free[0] ?? null;
}

export function advanceDoors98Snake(state: Doors98SnakeState, requested: Doors98SnakeDirection, nextFood: number | null): Doors98SnakeState {
  if (state.status !== 'running') return state;
  const direction = isReverse(state.direction, requested) ? state.direction : requested;
  const [dx, dy] = DELTAS[direction];
  const head = state.body[0];
  if (head === undefined) return { ...state, status: 'collision' };
  const x = head % DOORS98_SNAKE_SIZE, y = Math.floor(head / DOORS98_SNAKE_SIZE);
  const nx = x + dx, ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= DOORS98_SNAKE_SIZE || ny >= DOORS98_SNAKE_SIZE) {
    return { ...state, direction, status: 'wall' };
  }
  const nextHead = ny * DOORS98_SNAKE_SIZE + nx;
  const eats = nextHead === state.food;
  if ((eats ? state.body : state.body.slice(0, -1)).includes(nextHead)) {
    return { ...state, direction, status: 'collision' };
  }
  const body = [nextHead, ...state.body];
  if (!eats) body.pop();
  const score = state.score + (eats ? 10 : 0);
  if (eats && body.length >= CELL_COUNT) return { body, food: -1, direction, score, status: 'filled' };
  if (eats && (nextFood === null || !Number.isInteger(nextFood) || nextFood < 0 || nextFood >= CELL_COUNT || body.includes(nextFood))) {
    throw new Error('Snake could not place the next food on a free board cell.');
  }
  return { body, food: eats ? (nextFood as number) : state.food, direction, score, status: 'running' };
}

export function parseDoors98SnakeBest(value: unknown): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (item.format !== DOORS98_SNAKE_RECORD_FORMAT || item.version !== 1 ||
      !Number.isSafeInteger(item.best) || (item.best as number) < 0 || (item.best as number) > 1_000_000_000) return null;
  return item.best as number;
}

export interface Doors98SnakeGame {
  open(): Promise<void>;
  close(): Promise<void>;
  pause(): void;
  resume(): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98SnakeGame(view: HTMLElement, storage: AppStorage): Doors98SnakeGame {
  const board = view.querySelector<HTMLElement>('[data-snake-board]');
  const scoreOut = view.querySelector<HTMLElement>('[data-snake-score]');
  const bestOut = view.querySelector<HTMLElement>('[data-snake-best]');
  const targetOut = view.querySelector<HTMLElement>('[data-snake-target]');
  const statusOut = view.querySelector<HTMLElement>('[data-snake-status]');
  const startButton = view.querySelector<HTMLButtonElement>('[data-snake-action="start"]');
  const pauseButton = view.querySelector<HTMLButtonElement>('[data-snake-action="pause"]');
  if (!board || !scoreOut || !bestOut || !targetOut || !statusOut || !startButton || !pauseButton) {
    throw new Error('Doors98 Snake is missing a required control.');
  }

  const cells = Array.from({ length: CELL_COUNT }, (_, index) => {
    const cell = document.createElement('i');
    cell.className = 'd98-snake-cell';
    cell.dataset.snakeCell = String(index);
    cell.setAttribute('aria-hidden', 'true');
    return cell;
  });
  board.replaceChildren(...cells);

  let state = createDoors98SnakeState(0);
  let requested: Doors98SnakeDirection = 'right';
  let best = 0;
  let record: StoredRecord | null = null;
  let readOnly = false;
  let gameOpen = false;
  let running = false;
  let manualPause = false;
  let lifecyclePause = false;
  let timer: number | undefined;
  let targetScore = 100;
  let speed = INITIAL_SPEED_MS;
  let statusText = 'Press Start to begin a garden shift.';
  let saveQueue: Promise<void> = Promise.resolve();

  const render = () => {
    const body = new Set(state.body);
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (!cell) continue;
      cell.classList.toggle('is-snake-body', body.has(i));
      cell.classList.toggle('is-snake-head', state.body[0] === i);
      cell.classList.toggle('is-snake-food', state.food === i);
    }
    scoreOut.textContent = String(state.score);
    bestOut.textContent = String(best);
    targetOut.textContent = String(targetScore);
    statusOut.textContent = statusText;
    pauseButton.textContent = manualPause ? 'RESUME' : 'PAUSE';
    pauseButton.disabled = !running || state.status !== 'running';
    startButton.textContent = running ? 'RESTART' : 'START';
  };
  const setStatus = (message: string) => { statusText = message; render(); };
  const stopTimer = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };
  const startTimer = () => {
    stopTimer();
    if (gameOpen && running && !manualPause && !lifecyclePause && state.status === 'running') {
      timer = window.setInterval(tick, speed);
    }
  };

  const loading = (async () => {
    try {
      record = await storage.getRecord(DOORS98_SNAKE_RECORD_ID);
      if (record) {
        const value = parseDoors98SnakeBest(record.payload);
        if (value === null) {
          readOnly = true;
          statusText = 'BEST SCORE READ-ONLY / The malformed saved record was preserved.';
        } else {
          best = value;
          statusText = 'BEST SCORE LOADED FROM THIS DOORS98 PROFILE.';
        }
      }
    } catch (error) {
      readOnly = true;
      statusText = 'BEST SCORE COULD NOT BE VERIFIED / ' + String(error).slice(0, 110);
    }
    render();
  })();

  const saveBest = (value: number) => {
    if (value <= best) return;
    best = value;
    render();
    if (readOnly) {
      setStatus('NEW BEST / The saved record is read-only and was left untouched.');
      return;
    }
    const payload = { format: DOORS98_SNAKE_RECORD_FORMAT, version: 1, best: value } as JsonValue;
    saveQueue = saveQueue.then(async () => {
      const saved = await storage.compareAndPut(DOORS98_SNAKE_RECORD_ID, record?.updatedAt ?? null, payload);
      if (!saved) {
        readOnly = true;
        setStatus('BEST SCORE SAVE STOPPED / A newer record in another tab was preserved.');
        return;
      }
      record = saved;
      const verified = await storage.getRecord(DOORS98_SNAKE_RECORD_ID);
      if (!verified || verified.updatedAt !== saved.updatedAt || parseDoors98SnakeBest(verified.payload) !== value) {
        throw new Error('Best score read-back did not match the saved record.');
      }
      record = verified;
      setStatus('NEW BEST SAVED AND VERIFIED IN THIS BROWSER.');
    }).catch(error => {
      readOnly = true;
      setStatus('BEST SCORE SAVE FAILED / ' + String(error).slice(0, 120) + '. The game can continue.');
    });
  };

  const tick = () => {
    if (!gameOpen || !running || manualPause || lifecyclePause || state.status !== 'running') return;
    const direction = isReverse(state.direction, requested) ? state.direction : requested;
    const [dx, dy] = DELTAS[direction];
    const head = state.body[0] ?? 0;
    const nx = head % DOORS98_SNAKE_SIZE + dx;
    const ny = Math.floor(head / DOORS98_SNAKE_SIZE) + dy;
    const nextHead = ny * DOORS98_SNAKE_SIZE + nx;
    const eats = nx >= 0 && ny >= 0 && nx < DOORS98_SNAKE_SIZE && ny < DOORS98_SNAKE_SIZE && nextHead === state.food;
    const projectedBody = [nextHead, ...state.body];
    if (!eats) projectedBody.pop();
    const nextFood = eats ? chooseDoors98SnakeFood(projectedBody) : state.food;
    const previousScore = state.score, previousSpeed = speed;
    state = advanceDoors98Snake(state, requested, nextFood);
    if (state.score > previousScore) saveBest(state.score);

    if (state.status === 'wall') {
      running = false; stopTimer(); setStatus('THE SNAKE MET THE WALL. Press Restart to try again.');
    } else if (state.status === 'collision') {
      running = false; stopTimer(); setStatus('THE SNAKE MET ITSELF. Press Restart to try again.');
    } else if (state.status === 'filled') {
      running = false; stopTimer(); setStatus('PERFECT COVERAGE / THE GARDEN IS FULL.');
    } else {
      if (state.score >= targetScore) {
        targetScore += 50;
        speed = Math.max(MIN_SPEED_MS, speed - 10);
        setStatus('TARGET REACHED / SPEED INCREASED. NEXT TARGET: ' + targetScore + '.');
      }
      if (speed !== previousSpeed) startTimer();
      else render();
    }
  };

  const start = () => {
    if (!gameOpen) return;
    stopTimer();
    const initialBody = createDoors98SnakeState(0).body;
    const food = chooseDoors98SnakeFood(initialBody);
    state = { ...createDoors98SnakeState(food ?? -1), status: 'running' };
    requested = 'right';
    running = true;
    manualPause = false;
    targetScore = 100;
    speed = INITIAL_SPEED_MS;
    setStatus('RUNNING / Collect the dots. Avoid the walls and your tail.');
    startTimer();
  };
  const requestTurn = (direction: Doors98SnakeDirection) => {
    if (!gameOpen || !running || manualPause || lifecyclePause || state.status !== 'running') return;
    if (!isReverse(state.direction, direction)) requested = direction;
  };
  const onClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const direction = target?.closest<HTMLButtonElement>('[data-snake-dir]');
    if (direction && view.contains(direction)) {
      const value = direction.dataset.snakeDir;
      if (value === 'up' || value === 'right' || value === 'down' || value === 'left') requestTurn(value);
      return;
    }
    const action = target?.closest<HTMLButtonElement>('[data-snake-action]');
    if (!action || !view.contains(action) || !gameOpen) return;
    if (action.dataset.snakeAction === 'start') start();
    else if (action.dataset.snakeAction === 'pause' && running && state.status === 'running') {
      manualPause = !manualPause;
      setStatus(manualPause ? 'PAUSED / Press Resume when ready.' : 'RUNNING / Collect the dots.');
      if (manualPause) stopTimer();
      else startTimer();
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!gameOpen || view.hidden || !running || manualPause || lifecyclePause ||
        event.altKey || event.ctrlKey || event.metaKey) return;
    const keys: Record<string, Doors98SnakeDirection> = {
      ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left',
      w: 'up', W: 'up', d: 'right', D: 'right', s: 'down', S: 'down', a: 'left', A: 'left',
    };
    const direction = keys[event.key];
    if (!direction) return;
    event.preventDefault();
    requestTurn(direction);
  };

  view.addEventListener('click', onClick);
  window.addEventListener('keydown', onKeyDown);
  return {
    async open() { await loading; gameOpen = true; lifecyclePause = false; start(); },
    async close() {
      gameOpen = false; running = false; manualPause = false; stopTimer();
      await loading;
      await saveQueue;
      setStatus('GAME CLOSED / BEST SCORE AND PROFILE DATA ARE PRESERVED.');
    },
    pause() {
      lifecyclePause = true; stopTimer();
      if (running && !manualPause && state.status === 'running') setStatus('PAUSED WHILE DOORS98 IS HIDDEN. Resume the page to continue.');
    },
    resume() {
      lifecyclePause = false;
      if (gameOpen && running && !manualPause && state.status === 'running') {
        setStatus('RUNNING / Collect the dots.'); startTimer();
      }
    },
    async save() { await loading; await saveQueue; },
    async dispose() {
      gameOpen = false; running = false; stopTimer();
      view.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown);
      await loading; await saveQueue;
    },
  };
}
