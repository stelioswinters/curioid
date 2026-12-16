import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';

export const DOORS98_ARCADE_CLASSICS_BATCH_IDS = Object.freeze([
  'room-sweep', 'pong', 'breakout', 'minefield', 'sliding-puzzle', 'maze-runner', 'pyramid-solitaire',
] as const);
export type Doors98ArcadeClassicsBatchId = typeof DOORS98_ARCADE_CLASSICS_BATCH_IDS[number];

export interface Doors98ArcadeClassicsGame {
  open(): Promise<void>;
  close(): Promise<void>;
  pause(): void;
  resume(): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

function sampleIndex(random: () => number, maxExclusive: number): number {
  const value = random();
  const normalized = Number.isFinite(value) ? Math.min(0.999999999, Math.max(0, value)) : 0;
  return Math.floor(normalized * maxExclusive);
}

export interface Doors98MineBoard {
  readonly size: number;
  readonly mineCount: number;
  readonly mines: readonly number[];
  readonly adjacent: readonly number[];
}

export function getDoors98MineNeighbors(index: number, size = 8): number[] {
  if (!Number.isInteger(size) || size < 2 || !Number.isInteger(index) || index < 0 || index >= size * size) return [];
  const row = Math.floor(index / size);
  const column = index % size;
  const result: number[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const x = column + dx;
      const y = row + dy;
      if (x >= 0 && x < size && y >= 0 && y < size) result.push(y * size + x);
    }
  }
  return result;
}

export function generateDoors98MineBoard(
  size = 8,
  mineCount = 10,
  safeIndex = -1,
  random: () => number = Math.random,
): Doors98MineBoard {
  if (!Number.isInteger(size) || size < 2 || size > 20 ||
      !Number.isInteger(mineCount) || mineCount < 1 || mineCount >= size * size ||
      !Number.isInteger(safeIndex) || safeIndex < -1 || safeIndex >= size * size) {
    throw new RangeError('Mine boards require a valid size, mine count and optional safe cell.');
  }
  const candidates = Array.from({ length: size * size }, (_, index) => index).filter(index => index !== safeIndex);
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const target = sampleIndex(random, index + 1);
    [candidates[index], candidates[target]] = [candidates[target]!, candidates[index]!];
  }
  const mines = candidates.slice(0, mineCount);
  const mineSet = new Set(mines);
  const adjacent = Array.from({ length: size * size }, (_, index) =>
    getDoors98MineNeighbors(index, size).filter(neighbor => mineSet.has(neighbor)).length,
  );
  return { size, mineCount, mines, adjacent };
}

export function revealDoors98MineArea(
  board: Doors98MineBoard,
  start: number,
  flagged: ReadonlySet<number> = new Set<number>(),
): number[] {
  if (!Number.isInteger(start) || start < 0 || start >= board.size * board.size ||
      board.mines.includes(start) || flagged.has(start)) return [];
  const mineSet = new Set(board.mines);
  const opened = new Set<number>();
  const queue = [start];
  while (queue.length) {
    const index = queue.pop();
    if (index === undefined || opened.has(index) || flagged.has(index) || mineSet.has(index)) continue;
    opened.add(index);
    if ((board.adjacent[index] ?? 0) === 0) {
      for (const neighbor of getDoors98MineNeighbors(index, board.size)) {
        if (!opened.has(neighbor)) queue.push(neighbor);
      }
    }
  }
  return [...opened].sort((a, b) => a - b);
}

const SLIDE_SIZE = 4;
export function getDoors98SlidingNeighbors(index: number): number[] {
  if (!Number.isInteger(index) || index < 0 || index >= SLIDE_SIZE * SLIDE_SIZE) return [];
  const x = index % SLIDE_SIZE;
  const y = Math.floor(index / SLIDE_SIZE);
  return [
    y > 0 ? index - SLIDE_SIZE : -1,
    y < SLIDE_SIZE - 1 ? index + SLIDE_SIZE : -1,
    x > 0 ? index - 1 : -1,
    x < SLIDE_SIZE - 1 ? index + 1 : -1,
  ].filter(value => value >= 0);
}

export function createDoors98SlidingPuzzle(
  random: () => number = Math.random,
  scrambleMoves = 180,
): number[] {
  if (!Number.isInteger(scrambleMoves) || scrambleMoves < 1 || scrambleMoves > 2000) {
    throw new RangeError('Sliding Puzzle scramble must be between one and two thousand moves.');
  }
  const tiles = Array.from({ length: 16 }, (_, index) => (index + 1) % 16);
  let previousEmpty = -1;
  for (let move = 0; move < scrambleMoves; move += 1) {
    const empty = tiles.indexOf(0);
    const options = getDoors98SlidingNeighbors(empty).filter(index => index !== previousEmpty);
    const next = options[sampleIndex(random, options.length)] ?? options[0];
    if (next === undefined) continue;
    [tiles[empty], tiles[next]] = [tiles[next]!, tiles[empty]!];
    previousEmpty = empty;
  }
  if (tiles.every((value, index) => value === (index + 1) % 16)) {
    const empty = tiles.indexOf(0);
    const next = getDoors98SlidingNeighbors(empty)[0];
    if (next !== undefined) [tiles[empty], tiles[next]] = [tiles[next]!, tiles[empty]!];
  }
  return tiles;
}

export function moveDoors98SlidingPuzzle(board: readonly number[], tileIndex: number): number[] | null {
  if (board.length !== 16 || new Set(board).size !== 16 ||
      board.some(value => !Number.isInteger(value) || value < 0 || value > 15)) return null;
  const empty = board.indexOf(0);
  if (!getDoors98SlidingNeighbors(empty).includes(tileIndex)) return null;
  const next = [...board];
  [next[empty], next[tileIndex]] = [next[tileIndex]!, next[empty]!];
  return next;
}

export function isDoors98SlidingPuzzleSolved(board: readonly number[]): boolean {
  return board.length === 16 && board.every((value, index) => value === (index + 1) % 16);
}

export const DOORS98_MAZE_WIDTH = 17;
export const DOORS98_MAZE_HEIGHT = 11;
export function generateDoors98Maze(random: () => number = Math.random): number[][] {
  const width = DOORS98_MAZE_WIDTH;
  const height = DOORS98_MAZE_HEIGHT;
  const maze = Array.from({ length: height }, () => Array<number>(width).fill(1));
  const stack: [number, number][] = [[1, 1]];
  const carveSteps: readonly (readonly [number, number])[] = [
    [2, 0], [-2, 0], [0, 2], [0, -2],
  ];
  maze[1]![1] = 0;
  while (stack.length) {
    const current = stack[stack.length - 1];
    if (!current) break;
    const [x, y] = current;
    const options: [number, number][] = [];
    for (const [dx, dy] of carveSteps) {
      const nextX = x + dx;
      const nextY = y + dy;
      if (nextX > 0 && nextY > 0 && nextX < width - 1 && nextY < height - 1 &&
          maze[nextY]?.[nextX] === 1) options.push([nextX, nextY]);
    }
    if (!options.length) {
      stack.pop();
      continue;
    }
    const next = options[sampleIndex(random, options.length)] ?? options[0];
    if (!next) continue;
    const [nextX, nextY] = next;
    maze[(y + nextY) / 2]![ (x + nextX) / 2 ] = 0;
    maze[nextY]![nextX] = 0;
    stack.push([nextX, nextY]);
  }
  return maze;
}

export function hasDoors98MazePath(maze: readonly (readonly number[])[]): boolean {
  const height = maze.length;
  const width = maze[0]?.length ?? 0;
  if (height < 3 || width < 3 || maze[1]?.[1] !== 0 || maze[height - 2]?.[width - 2] !== 0) return false;
  const queue: number[] = [width + 1];
  const visited = new Set<number>([width + 1]);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const index = queue[cursor];
    if (index === undefined) continue;
    const x = index % width, y = Math.floor(index / width);
    if (x === width - 2 && y === height - 2) return true;
    const neighbors: readonly (readonly [number, number])[] = [
      [x, y - 1], [x, y + 1], [x - 1, y], [x + 1, y],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || nx >= width || ny < 0 || ny >= height || maze[ny]?.[nx] !== 0) continue;
      const next = ny * width + nx;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

export interface Doors98PyramidCard {
  readonly rank: number;
  readonly suit: '♠' | '♥' | '♦' | '♣';
}
export function createDoors98PyramidDeck(random: () => number = Math.random): Doors98PyramidCard[] {
  const suits = ['♠', '♥', '♦', '♣'] as const;
  const deck: Doors98PyramidCard[] = suits.flatMap(suit =>
    Array.from({ length: 13 }, (_, index) => ({ rank: index + 1, suit })),
  );
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const target = sampleIndex(random, index + 1);
    [deck[index], deck[target]] = [deck[target]!, deck[index]!];
  }
  return deck;
}

export function getDoors98PyramidPosition(index: number): { row: number; column: number } {
  const row = Math.floor((Math.sqrt(8 * index + 1) - 1) / 2);
  return { row, column: index - (row * (row + 1)) / 2 };
}

export function getDoors98PyramidFreeIndices(removed: readonly boolean[]): number[] {
  if (removed.length !== 28) return [];
  const free: number[] = [];
  for (let index = 0; index < 28; index += 1) {
    if (removed[index]) continue;
    const { row, column } = getDoors98PyramidPosition(index);
    if (row === 6) {
      free.push(index);
      continue;
    }
    const belowLeft = ((row + 1) * (row + 2)) / 2 + column;
    const belowRight = belowLeft + 1;
    if (removed[belowLeft] && removed[belowRight]) free.push(index);
  }
  return free;
}

export function canDoors98PyramidPair(rankA: number, rankB: number): boolean {
  return Number.isInteger(rankA) && Number.isInteger(rankB) && rankA >= 1 && rankA <= 13 &&
    rankB >= 1 && rankB <= 13 && rankA + rankB === 13;
}

interface BestRecord {
  readonly load: Promise<void>;
  readonly best: number | null;
  save(value: number): Promise<void>;
  flush(): Promise<void>;
}

function createBestRecord(storage: AppStorage, recordId: string, format: string): BestRecord {
  let best: number | null = null;
  let record: StoredRecord | null = null;
  let readOnly = false;
  let queue: Promise<void> = Promise.resolve();
  const load = (async () => {
    try {
      record = await storage.getRecord(recordId);
      if (record) {
        const payload = record.payload;
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          readOnly = true;
          return;
        }
        const data = payload as Record<string, unknown>;
        if (data.format !== format || data.version !== 1 || !Number.isSafeInteger(data.best) ||
            typeof data.best !== 'number' || data.best < 1 || data.best > 1_000_000) readOnly = true;
        else best = data.best;
      }
    } catch { readOnly = true; }
  })();
  const save = async (value: number) => {
    await load;
    if (readOnly || !Number.isSafeInteger(value) || value < 1 || value > 1_000_000 ||
        (best !== null && value >= best)) return;
    best = value;
    const payload = { format, version: 1, best: value } as JsonValue;
    queue = queue.then(async () => {
      const saved = await storage.compareAndPut(recordId, record?.updatedAt ?? null, payload);
      if (!saved) { readOnly = true; return; }
      record = saved;
      const verified = await storage.getRecord(recordId);
      const data = verified?.payload;
      if (!verified || verified.updatedAt !== saved.updatedAt || !data || typeof data !== 'object' ||
          Array.isArray(data) || (data as Record<string, unknown>).best !== value) {
        throw new Error('Best moves read-back did not match.');
      }
      record = verified;
    }).catch(() => { readOnly = true; });
    await queue;
  };
  return { load, get best() { return best; }, save, async flush() { await load; await queue; } };
}

function requireElement<T extends Element>(view: HTMLElement, selector: string): T {
  const element = view.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 Arcade Classics is missing ' + selector + '.');
  return element;
}

function createMineGame(view: HTMLElement, variant: 'sweep' | 'minefield'): Doors98ArcadeClassicsGame {
  const sweep = variant === 'sweep';
  const grid = requireElement<HTMLElement>(view, sweep ? '[data-sweep-grid]' : '[data-mine-grid]');
  const flagsOut = requireElement<HTMLElement>(view, sweep ? '[data-sweep-flags]' : '[data-mine-flags]');
  const status = requireElement<HTMLElement>(view, sweep ? '[data-sweep-status]' : '[data-mine-status]');
  const newButton = requireElement<HTMLButtonElement>(view, sweep ? '[data-sweep-new]' : '[data-mine-new]');
  const flagButton = requireElement<HTMLButtonElement>(view, sweep ? '[data-sweep-flag]' : '[data-mine-mode]');
  const openOut = sweep ? null : requireElement<HTMLElement>(view, '[data-mine-open]');
  const note = sweep ? requireElement<HTMLElement>(view, '[data-sweep-note]') : null;
  const countOut = sweep ? requireElement<HTMLElement>(view, '[data-sweep-count]') : null;
  let board = generateDoors98MineBoard(8, 10);
  let opened = new Set<number>();
  let flags = new Set<number>();
  let first = sweep;
  let lost = false;
  let won = false;
  let flagMode = false;
  let level = 1;
  let mineCount = 10;
  let gameOpen = false;
  let paused = false;

  const reset = () => {
    mineCount = Math.min(sweep ? 22 : 26, 10 + (level - 1) * 2);
    board = generateDoors98MineBoard(8, mineCount);
    opened = new Set<number>();
    flags = new Set<number>();
    first = sweep;
    lost = false;
    won = false;
    flagMode = false;
    flagButton.setAttribute('aria-pressed', 'false');
    flagButton.textContent = 'Flag mode: off';
    status.textContent = sweep ? 'READY' : 'Careful. The floor is listening.';
    if (note) note.textContent = 'First room is safe. Right-click a room to flag it, or turn on Flag mode for touchscreens.';
    if (countOut) countOut.textContent = '64 ROOMS';
    render();
  };

  const render = () => {
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < 64; index += 1) {
      const seen = opened.has(index);
      const flag = flags.has(index);
      const mine = board.mines.includes(index);
      const value = board.adjacent[index] ?? 0;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = sweep
        ? 'd98-sweep-cell' + (seen ? ' is-open' : '') + (flag ? ' is-flag' : '') + (seen && mine ? ' is-mine' : '')
        : 'd98-mine-cell' + (seen ? ' is-open' : '') + (flag ? ' is-flag' : '') + (seen && mine ? ' is-mine' : '');
      button.dataset.mineIndex = String(index);
      button.dataset[sweep ? 'sweepCell' : 'mineCell'] = String(index);
      button.setAttribute('aria-label', seen
        ? (mine ? 'Occupied room' : value ? value + ' nearby mines' : 'Empty room')
        : flag ? 'Flagged room' : 'Covered room');
      button.textContent = flag ? '⚑' : seen ? (mine ? '×' : value ? String(value) : '') : '';
      button.disabled = !gameOpen || paused || seen || lost || won;
      fragment.append(button);
    }
    grid.replaceChildren(fragment);
    flagsOut.textContent = flags.size + ' / ' + mineCount;
    if (openOut) openOut.textContent = String(opened.size);
    if (newButton) newButton.disabled = !gameOpen || paused;
    flagButton.disabled = !gameOpen || paused;
    if (flagButton) {
      flagButton.setAttribute('aria-pressed', String(flagMode));
      flagButton.textContent = 'Flag mode: ' + (flagMode ? 'on' : 'off');
    }
  };

  const toggleFlag = (index: number) => {
    if (!gameOpen || paused || lost || won || opened.has(index)) return;
    if (flags.has(index)) flags.delete(index);
    else if (flags.size < mineCount) flags.add(index);
    render();
  };

  const reveal = (index: number) => {
    if (!gameOpen || paused || lost || won || flags.has(index) || opened.has(index)) return;
    if (first) {
      board = generateDoors98MineBoard(8, mineCount, index);
      first = false;
    }
    if (board.mines.includes(index)) {
      lost = true;
      board.mines.forEach(mine => opened.add(mine));
      status.textContent = sweep ? 'OCCUPIED' : 'FIELD LOST / A mine was found.';
      if (note) note.textContent = 'A room was occupied. Start a new floor to try again.';
      render();
      return;
    }
    const newlyOpened = revealDoors98MineArea(board, index, flags);
    newlyOpened.forEach(cell => opened.add(cell));
    if (opened.size >= 64 - mineCount) {
      won = true;
      status.textContent = sweep ? 'CLEARED' : 'FIELD CLEARED';
      if (note) note.textContent = 'Every quiet room has been checked. The building is clear.';
      render();
      return;
    }
    status.textContent = sweep ? 'SEARCHING' : 'SAFE TILE / KEEP GOING';
    render();
  };

  const onGridClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-mine-index]');
    if (!button || !grid.contains(button)) return;
    const index = Number(button.dataset.mineIndex);
    if (!Number.isInteger(index) || index < 0 || index >= 64) return;
    if (flagMode) toggleFlag(index);
    else reveal(index);
  };
  const onContextMenu = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-mine-index]');
    if (!button || !grid.contains(button)) return;
    event.preventDefault();
    toggleFlag(Number(button.dataset.mineIndex));
  };
  const onNew = () => { if (!gameOpen || paused) return; if (won) level += 1; reset(); };
  const onFlagMode = () => { if (!gameOpen || paused) return; flagMode = !flagMode; render(); };

  grid.addEventListener('click', onGridClick);
  grid.addEventListener('contextmenu', onContextMenu);
  newButton.addEventListener('click', onNew);
  flagButton.addEventListener('click', onFlagMode);

  return {
    async open() { gameOpen = true; paused = false; reset(); },
    async close() { gameOpen = false; render(); },
    pause() { paused = true; render(); },
    resume() { paused = false; render(); },
    async save() {},
    async dispose() {
      gameOpen = false;
      grid.removeEventListener('click', onGridClick);
      grid.removeEventListener('contextmenu', onContextMenu);
      newButton.removeEventListener('click', onNew);
      flagButton.removeEventListener('click', onFlagMode);
    },
  };
}

function createPongGame(view: HTMLElement): Doors98ArcadeClassicsGame {
  const canvas = requireElement<HTMLCanvasElement>(view, '[data-pong-canvas]');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Twin Paddle could not create its canvas context.');
  const playerOut = requireElement<HTMLElement>(view, '[data-pong-player]');
  const cpuOut = requireElement<HTMLElement>(view, '[data-pong-cpu]');
  const status = requireElement<HTMLElement>(view, '[data-pong-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-pong-start]');
  const width = canvas.width;
  const height = canvas.height;
  const paddleHeight = 68;
  const paddleWidth = 10;
  const radius = 7;
  let playerY = height / 2 - paddleHeight / 2;
  let deskY = playerY;
  let ballX = width / 2;
  let ballY = height / 2;
  let velocityX = 3.2;
  let velocityY = 2.3;
  let playerScore = 0;
  let deskScore = 0;
  let targetScore = 5;
  let active = false;
  let gameOpen = false;
  let paused = false;
  let frame = 0;
  const keys = new Set<string>();
  const clampPaddle = (value: number) => Math.min(height - paddleHeight, Math.max(0, value));
  const stop = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; keys.clear(); };
  const resetBall = (direction = 1) => {
    ballX = width / 2;
    ballY = height / 2;
    velocityX = 3.2 * direction;
    velocityY = (Math.random() - 0.5) * 4 || 2;
  };
  const draw = () => {
    context.fillStyle = '#122c2b';
    context.fillRect(0, 0, width, height);
    context.setLineDash([7, 8]);
    context.strokeStyle = 'rgba(235,240,220,.35)';
    context.beginPath();
    context.moveTo(width / 2, 0);
    context.lineTo(width / 2, height);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = '#e7e6cf';
    context.fillRect(18, playerY, paddleWidth, paddleHeight);
    context.fillRect(width - 28, deskY, paddleWidth, paddleHeight);
    context.beginPath();
    context.arc(ballX, ballY, radius, 0, Math.PI * 2);
    context.fill();
    context.font = '24px ui-monospace,monospace';
    context.textAlign = 'center';
    context.fillText(String(playerScore), width * 0.35, 36);
    context.fillText(String(deskScore), width * 0.65, 36);
  };
  const tick = () => {
    if (!active || !gameOpen || paused) { frame = 0; return; }
    if (keys.has('ArrowUp') || keys.has('w')) playerY -= 5;
    if (keys.has('ArrowDown') || keys.has('s')) playerY += 5;
    playerY = clampPaddle(playerY);
    const deskDelta = Math.max(-3.1, Math.min(3.1, (ballY - paddleHeight / 2) - deskY));
    deskY = clampPaddle(deskY + deskDelta * 0.85);
    ballX += velocityX;
    ballY += velocityY;
    if (ballY < radius || ballY > height - radius) velocityY *= -1;
    if (velocityX < 0 && ballX - radius <= 28 && ballX > 18 &&
        ballY >= playerY - radius && ballY <= playerY + paddleHeight + radius) {
      velocityX = Math.min(7.5, Math.abs(velocityX) * 1.04);
      velocityY = Math.max(-5.5, Math.min(5.5, velocityY + (ballY - (playerY + paddleHeight / 2)) * 0.045));
      ballX = 29;
    } else if (velocityX > 0 && ballX + radius >= width - 28 && ballX < width - 18 &&
        ballY >= deskY - radius && ballY <= deskY + paddleHeight + radius) {
      velocityX = -Math.min(7.5, Math.abs(velocityX) * 1.04);
      velocityY = Math.max(-5.5, Math.min(5.5, velocityY + (ballY - (deskY + paddleHeight / 2)) * 0.045));
      ballX = width - 29;
    }
    if (ballX < -radius) {
      deskScore += 1;
      cpuOut.textContent = String(deskScore);
      resetBall(1);
    } else if (ballX > width + radius) {
      playerScore += 1;
      playerOut.textContent = String(playerScore);
      resetBall(-1);
    }
    if (playerScore >= targetScore || deskScore >= targetScore) {
      active = false;
      stop();
      status.textContent = playerScore > deskScore
        ? 'YOU WON / First to ' + targetScore + ' complete. Start the next match.'
        : 'THE DESK WON / First to ' + targetScore + '. Try another match.';
      if (playerScore > deskScore) targetScore += 2;
      draw();
      return;
    }
    draw();
    frame = window.requestAnimationFrame(tick);
  };
  const start = () => {
    if (!gameOpen || paused) return;
    stop();
    playerScore = 0;
    deskScore = 0;
    playerOut.textContent = '0';
    cpuOut.textContent = '0';
    playerY = height / 2 - paddleHeight / 2;
    deskY = playerY;
    resetBall();
    active = true;
    status.textContent = 'FIRST TO ' + targetScore + ' POINTS.';
    draw();
    frame = window.requestAnimationFrame(tick);
    canvas.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!gameOpen || !active || paused || !['ArrowUp', 'ArrowDown', 'w', 's'].includes(event.key)) return;
    if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select')) return;
    keys.add(event.key);
    event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent) => { keys.delete(event.key); };
  const onPointerMove = (event: PointerEvent) => {
    if (!gameOpen || paused) return;
    const rect = canvas.getBoundingClientRect();
    playerY = clampPaddle((event.clientY - rect.top) * height / Math.max(1, rect.height) - paddleHeight / 2);
    if (!active) draw();
  };
  const onCanvasPointerDown = () => canvas.focus();
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  view.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  startButton.addEventListener('click', start);
  draw();
  return {
    async open() { gameOpen = true; paused = false; active = false; draw(); },
    async close() { gameOpen = false; active = false; stop(); draw(); },
    pause() { paused = true; stop(); draw(); },
    resume() { if (!gameOpen) return; paused = false; if (active && !frame) frame = window.requestAnimationFrame(tick); },
    async save() {},
    async dispose() {
      gameOpen = false;
      active = false;
      stop();
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      view.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      startButton.removeEventListener('click', start);
    },
  };
}

interface BreakoutBrick { x: number; y: number; width: number; height: number; active: boolean; }
function createBreakoutGame(view: HTMLElement): Doors98ArcadeClassicsGame {
  const canvas = requireElement<HTMLCanvasElement>(view, '[data-breakout-canvas]');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Wall Sweep could not create its canvas context.');
  const scoreOut = requireElement<HTMLElement>(view, '[data-breakout-score]');
  const livesOut = requireElement<HTMLElement>(view, '[data-breakout-lives]');
  const status = requireElement<HTMLElement>(view, '[data-breakout-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-breakout-start]');
  const width = canvas.width;
  const height = canvas.height;
  const radius = 7;
  const paddleWidth = 88;
  const paddleY = height - 24;
  let level = 1;
  let score = 0;
  let lives = 3;
  let paddleX = width / 2 - paddleWidth / 2;
  let ballX = width / 2;
  let ballY = height - 54;
  let velocityX = 3;
  let velocityY = -3;
  let bricks: BreakoutBrick[] = [];
  let active = false;
  let gameOpen = false;
  let paused = false;
  let frame = 0;
  const keys = new Set<string>();
  const clampPaddle = (value: number) => Math.max(0, Math.min(width - paddleWidth, value));
  const stop = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; keys.clear(); };
  const updateStats = () => { scoreOut.textContent = String(score); livesOut.textContent = String(lives); };
  const resetBall = () => {
    ballX = width / 2;
    ballY = height - 54;
    const speed = 3 + (level - 1) * 0.35;
    velocityX = (Math.random() < 0.5 ? -1 : 1) * speed;
    velocityY = -speed;
  };
  const buildBricks = () => {
    const rows = Math.min(8, 4 + level);
    bricks = Array.from({ length: rows }, (_, row) =>
      Array.from({ length: 9 }, (_, column) => ({
        x: 22 + column * 57, y: 24 + row * 25, width: 49, height: 15, active: true,
      })),
    ).flat();
  };
  const draw = () => {
    context.fillStyle = '#102c2d';
    context.fillRect(0, 0, width, height);
    bricks.forEach((brick, index) => {
      if (!brick.active) return;
      context.fillStyle = ['#7b9d83', '#d0b66f', '#bc8a72', '#75999c', '#c6c9a2'][Math.floor(index / 9) % 5] ?? '#7b9d83';
      context.fillRect(brick.x, brick.y, brick.width, brick.height);
    });
    context.fillStyle = '#f5ebcf';
    context.fillRect(paddleX, paddleY, paddleWidth, 9);
    context.beginPath();
    context.arc(ballX, ballY, radius, 0, Math.PI * 2);
    context.fill();
  };
  const finish = (message: string) => {
    active = false;
    stop();
    status.textContent = message;
    draw();
  };
  const start = () => {
    if (!gameOpen || paused) return;
    stop();
    buildBricks();
    score = 0;
    lives = 3;
    paddleX = width / 2 - paddleWidth / 2;
    resetBall();
    active = true;
    updateStats();
    status.textContent = 'CLEAR EVERY TILE / Keep the ball above your paddle.';
    draw();
    frame = window.requestAnimationFrame(tick);
    canvas.focus();
  };
  const tick = () => {
    if (!active || !gameOpen || paused) { frame = 0; return; }
    if (keys.has('ArrowLeft') || keys.has('a')) paddleX -= 6;
    if (keys.has('ArrowRight') || keys.has('d')) paddleX += 6;
    paddleX = clampPaddle(paddleX);
    const oldX = ballX;
    const oldY = ballY;
    ballX += velocityX;
    ballY += velocityY;
    if (ballX < radius || ballX > width - radius) velocityX *= -1;
    if (ballY < radius) velocityY = Math.abs(velocityY);
    if (velocityY > 0 && oldY + radius <= paddleY + 9 && ballY + radius >= paddleY &&
        ballX >= paddleX - radius && ballX <= paddleX + paddleWidth + radius) {
      velocityY = -Math.abs(velocityY);
      velocityX = Math.max(-6, Math.min(6, velocityX + (ballX - (paddleX + paddleWidth / 2)) * 0.045));
      ballY = paddleY - radius;
    }
    for (const brick of bricks) {
      if (!brick.active || ballX + radius < brick.x || ballX - radius > brick.x + brick.width ||
          ballY + radius < brick.y || ballY - radius > brick.y + brick.height) continue;
      brick.active = false;
      score += 10;
      velocityY = oldY + radius <= brick.y || oldY - radius >= brick.y + brick.height ? -velocityY : velocityY;
      if (oldX + radius <= brick.x || oldX - radius >= brick.x + brick.width) velocityX = -velocityX;
      updateStats();
      break;
    }
    if (ballY > height + radius) {
      lives -= 1;
      updateStats();
      if (lives <= 0) {
        finish('NO LIVES REMAIN / Restart the board to try again.');
        return;
      }
      resetBall();
      status.textContent = 'LIFE LOST / ' + lives + ' left. Keep the next ball in play.';
    }
    if (bricks.every(brick => !brick.active)) {
      level += 1;
      finish('ALL TILES CLEARED / Level ' + level + ' is ready. Start the next rack.');
      return;
    }
    draw();
    frame = window.requestAnimationFrame(tick);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!gameOpen || !active || paused || !['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(event.key)) return;
    if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select')) return;
    keys.add(event.key);
    event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent) => { keys.delete(event.key); };
  const onPointerMove = (event: PointerEvent) => {
    if (!gameOpen || paused) return;
    const rect = canvas.getBoundingClientRect();
    paddleX = clampPaddle((event.clientX - rect.left) * width / Math.max(1, rect.width) - paddleWidth / 2);
    if (!active) draw();
  };
  const onCanvasPointerDown = () => canvas.focus();
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  view.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  startButton.addEventListener('click', start);
  buildBricks();
  draw();
  return {
    async open() { gameOpen = true; paused = false; active = false; buildBricks(); draw(); },
    async close() { gameOpen = false; active = false; stop(); draw(); },
    pause() { paused = true; stop(); draw(); },
    resume() { if (!gameOpen) return; paused = false; if (active && !frame) frame = window.requestAnimationFrame(tick); },
    async save() {},
    async dispose() {
      gameOpen = false;
      active = false;
      stop();
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      view.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      startButton.removeEventListener('click', start);
    },
  };
}

function createSlidingPuzzleGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const grid = requireElement<HTMLElement>(view, '[data-slide-board]');
  const movesOut = requireElement<HTMLElement>(view, '[data-slide-moves]');
  const bestOut = requireElement<HTMLElement>(view, '[data-slide-best]');
  const status = requireElement<HTMLElement>(view, '[data-slide-status]');
  const shuffleButton = requireElement<HTMLButtonElement>(view, '[data-slide-shuffle]');
  const best = createBestRecord(storage, 'native-sliding-puzzle-best', 'curioid-doors98-sliding-best');
  let tiles = createDoors98SlidingPuzzle();
  let moves = 0;
  let open = false;
  let paused = false;
  const render = () => {
    const fragment = document.createDocumentFragment();
    tiles.forEach((value, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'd98-slide-tile' + (value === 0 ? ' empty' : '');
      button.dataset.slideTile = String(index);
      button.textContent = value === 0 ? '' : String(value);
      button.setAttribute('aria-label', value === 0 ? 'Empty space' : 'Move tile ' + value);
      button.disabled = !open || paused || value === 0;
      fragment.append(button);
    });
    grid.replaceChildren(fragment);
    movesOut.textContent = String(moves);
    bestOut.textContent = best.best === null ? '—' : String(best.best);
    shuffleButton.disabled = !open || paused;
  };
  const shuffle = () => {
    if (!open || paused) return;
    tiles = createDoors98SlidingPuzzle();
    moves = 0;
    status.textContent = 'NEW SOLVABLE PUZZLE / Move a tile beside the empty space.';
    render();
  };
  const onGridClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-slide-tile]');
    if (!button || !grid.contains(button) || !open || paused) return;
    const index = Number(button.dataset.slideTile);
    const next = moveDoors98SlidingPuzzle(tiles, index);
    if (!next) return;
    tiles = next;
    moves += 1;
    if (isDoors98SlidingPuzzleSolved(tiles)) {
      status.textContent = 'SOLVED IN ' + moves + ' MOVES / THE NUMBER DOOR OPENS.';
      void best.save(moves);
    } else status.textContent = 'THE EMPTY SPACE HAS MOVED.';
    render();
  };
  grid.addEventListener('click', onGridClick);
  shuffleButton.addEventListener('click', shuffle);
  const loading = best.load.then(render);
  return {
    async open() { await loading; open = true; paused = false; tiles = createDoors98SlidingPuzzle(); moves = 0; render(); },
    async close() { open = false; render(); },
    pause() { paused = true; render(); },
    resume() { paused = false; render(); },
    async save() { await best.flush(); },
    async dispose() {
      open = false;
      grid.removeEventListener('click', onGridClick);
      shuffleButton.removeEventListener('click', shuffle);
      await best.flush();
    },
  };
}

function createMazeRunnerGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsGame {
  const boardOut = requireElement<HTMLElement>(view, '[data-maze-board]');
  const stepsOut = requireElement<HTMLElement>(view, '[data-maze-steps]');
  const bestOut = requireElement<HTMLElement>(view, '[data-maze-best]');
  const status = requireElement<HTMLElement>(view, '[data-maze-status]');
  const newButton = requireElement<HTMLButtonElement>(view, '[data-maze-new]');
  const directionButtons = [...view.querySelectorAll<HTMLButtonElement>('[data-maze-dir]')];
  const best = createBestRecord(storage, 'native-maze-runner-best', 'curioid-doors98-maze-best');
  let maze = generateDoors98Maze();
  let playerX = 1;
  let playerY = 1;
  let steps = 0;
  let floor = 1;
  let won = false;
  let open = false;
  let paused = false;
  const exitX = DOORS98_MAZE_WIDTH - 2;
  const exitY = DOORS98_MAZE_HEIGHT - 2;
  const render = () => {
    const fragment = document.createDocumentFragment();
    maze.forEach((row, y) => row.forEach((wall, x) => {
      const cell = document.createElement('i');
      cell.className = 'd98-maze-cell' + (wall ? ' wall' : '') +
        (x === playerX && y === playerY ? ' player' : '') +
        (x === exitX && y === exitY ? ' exit' : '');
      cell.setAttribute('aria-hidden', 'true');
      fragment.append(cell);
    }));
    boardOut.replaceChildren(fragment);
    stepsOut.textContent = String(steps);
    bestOut.textContent = best.best === null ? '—' : String(best.best);
    newButton.disabled = !open || paused;
    directionButtons.forEach(button => { button.disabled = !open || paused || won; });
  };
  const generate = () => {
    if (!open || paused) return;
    maze = generateDoors98Maze();
    playerX = 1;
    playerY = 1;
    steps = 0;
    won = false;
    status.textContent = 'FLOOR ' + floor + ' / THE EXIT IS IN THE FAR CORNER.';
    render();
  };
  const move = (dx: number, dy: number) => {
    if (!open || paused || won || Math.abs(dx) + Math.abs(dy) !== 1) return;
    const x = playerX + dx;
    const y = playerY + dy;
    if (x < 0 || y < 0 || x >= DOORS98_MAZE_WIDTH || y >= DOORS98_MAZE_HEIGHT || maze[y]?.[x] !== 0) return;
    playerX = x;
    playerY = y;
    steps += 1;
    if (x === exitX && y === exitY) {
      won = true;
      floor += 1;
      status.textContent = 'FLOOR CLEARED IN ' + steps + ' STEPS.';
      void best.save(steps);
    } else status.textContent = 'THE EXIT IS STILL AHEAD.';
    render();
  };
  const directions: Record<string, readonly [number, number]> = {
    up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
  };
  const onDirection = (event: Event) => {
    const target = event.currentTarget as HTMLButtonElement;
    const direction = target.dataset.mazeDir ?? '';
    const delta = directions[direction];
    if (delta) move(delta[0], delta[1]);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open || paused || won || (event.target instanceof HTMLElement && event.target.closest('input,textarea,select'))) return;
    const directionsByKey: Record<string, readonly [number, number]> = {
      ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    };
    const delta = directionsByKey[event.key];
    if (delta) { event.preventDefault(); move(delta[0], delta[1]); }
  };
  const onNew = () => { if (!open || paused) return; generate(); };
  directionButtons.forEach(button => button.addEventListener('click', onDirection));
  newButton.addEventListener('click', onNew);
  view.addEventListener('keydown', onKeyDown);
  const loading = best.load.then(render);
  return {
    async open() { await loading; open = true; paused = false; generate(); },
    async close() { open = false; render(); },
    pause() { paused = true; render(); },
    resume() { paused = false; render(); },
    async save() { await best.flush(); },
    async dispose() {
      open = false;
      directionButtons.forEach(button => button.removeEventListener('click', onDirection));
      newButton.removeEventListener('click', onNew);
      view.removeEventListener('keydown', onKeyDown);
      await best.flush();
    },
  };
}

function createPyramidSolitaireGame(view: HTMLElement): Doors98ArcadeClassicsGame {
  const boardOut = requireElement<HTMLElement>(view, '[data-pyramid-board]');
  const pairsOut = requireElement<HTMLElement>(view, '[data-pyramid-pairs]');
  const stockOut = requireElement<HTMLElement>(view, '[data-pyramid-stock]');
  const currentOut = requireElement<HTMLElement>(view, '[data-pyramid-current]');
  const status = requireElement<HTMLElement>(view, '[data-pyramid-status]');
  const drawButton = requireElement<HTMLButtonElement>(view, '[data-pyramid-draw]');
  const resetButton = requireElement<HTMLButtonElement>(view, '[data-pyramid-reset]');
  let cards: (Doors98PyramidCard & { removed: boolean })[] = [];
  let stock: Doors98PyramidCard[] = [];
  let stockIndex = 0;
  let selected: number | 'stock' | null = null;
  let drawn: Doors98PyramidCard | null = null;
  let removedCount = 0;
  let open = false;
  let paused = false;
  let finished = false;
  const free = (index: number) => getDoors98PyramidFreeIndices(cards.map(card => card.removed)).includes(index);
  const rankLabel = (rank: number) => rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
  const labelCard = (card: Doors98PyramidCard) => rankLabel(card.rank) + card.suit;
  const render = () => {
    const fragment = document.createDocumentFragment();
    cards.forEach((card, index) => {
      const { row, column } = getDoors98PyramidPosition(index);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'd98-pyramid-card' + (card.removed ? ' removed' : '') +
        (selected === index ? ' selected' : '') + ((card.suit === '♥' || card.suit === '♦') ? ' red' : '');
      button.dataset.pyramidCard = String(index);
      button.style.gridRowStart = String(row + 1);
      button.style.gridColumnStart = String(7 - row + column * 2);
      button.textContent = card.removed ? '' : labelCard(card);
      button.setAttribute('aria-label', card.removed ? 'Removed card' : 'Pyramid ' + labelCard(card));
      button.disabled = !open || paused || finished || card.removed || !free(index);
      fragment.append(button);
    });
    boardOut.replaceChildren(fragment);
    pairsOut.textContent = String(removedCount);
    stockOut.textContent = String(stock.length - stockIndex);
    currentOut.textContent = drawn ? 'STOCK / ' + labelCard(drawn) : selected === null ? 'STOCK / READY' : 'TABLEAU CARD SELECTED';
    drawButton.disabled = !open || paused || finished || stockIndex >= stock.length;
    resetButton.disabled = !open || paused;
  };
  const finishIfCleared = () => {
    if (cards.every(card => card.removed)) {
      finished = true;
      selected = null;
      drawn = null;
      status.textContent = 'PYRAMID CLEARED / DEAL ANOTHER ROUND.';
    }
  };
  const deal = () => {
    const allCards = createDoors98PyramidDeck();
    cards = allCards.slice(0, 28).map(card => ({ ...card, removed: false }));
    stock = allCards.slice(28);
    stockIndex = 0;
    selected = null;
    drawn = null;
    removedCount = 0;
    finished = false;
    status.textContent = 'REMOVE FREE PAIRS THAT ADD TO THIRTEEN. KINGS CLEAR ALONE.';
    render();
  };
  const removeTableauPair = (first: number, second: number | null) => {
    const a = cards[first];
    if (!a || a.removed || !free(first)) return;
    if (second !== null) {
      const b = cards[second];
      if (!b || b.removed || !free(second) || !canDoors98PyramidPair(a.rank, b.rank)) return;
      b.removed = true;
    } else if (a.rank !== 13) return;
    a.removed = true;
    removedCount += 1;
    selected = null;
    drawn = null;
    status.textContent = second === null ? 'KING CLEARED / ONE CARD REMOVED.' : 'PAIR REMOVED / THE PYRAMID OPENS.';
    finishIfCleared();
    render();
  };
  const onBoardClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-pyramid-card]');
    if (!button || !boardOut.contains(button) || !open || paused || finished) return;
    const index = Number(button.dataset.pyramidCard);
    const card = cards[index];
    if (!card || card.removed || !free(index)) return;
    if (card.rank === 13) {
      removeTableauPair(index, null);
      return;
    }
    if (selected === 'stock' && drawn) {
      if (canDoors98PyramidPair(drawn.rank, card.rank)) {
        card.removed = true;
        removedCount += 1;
        selected = null;
        drawn = null;
        status.textContent = 'STOCK / TABLEAU PAIR REMOVED.';
        finishIfCleared();
        render();
      } else status.textContent = 'THOSE TWO DO NOT ADD TO THIRTEEN.';
      return;
    }
    if (selected === null) {
      selected = index;
      status.textContent = 'SELECT ANOTHER FREE CARD THAT MAKES THIRTEEN.';
      render();
      return;
    }
    if (selected === index) {
      selected = null;
      render();
      return;
    }
    if (typeof selected === 'number' && canDoors98PyramidPair(cards[selected]?.rank ?? 0, card.rank)) {
      removeTableauPair(selected, index);
    } else {
      selected = index;
      status.textContent = 'CHOOSE A PAIR THAT ADDS TO THIRTEEN.';
      render();
    }
  };
  const onDraw = () => {
    if (!open || paused || finished || stockIndex >= stock.length) return;
    drawn = stock[stockIndex] ?? null;
    stockIndex += 1;
    selected = 'stock';
    if (drawn?.rank === 13) {
      drawn = null;
      selected = null;
      removedCount += 1;
      status.textContent = 'KING FROM STOCK CLEARED.';
      finishIfCleared();
    } else status.textContent = drawn ? 'STOCK / PAIR ' + labelCard(drawn) + ' WITH A FREE TABLE CARD.' : 'STOCK EMPTY.';
    render();
  };
  const onReset = () => { if (open && !paused) deal(); };
  boardOut.addEventListener('click', onBoardClick);
  drawButton.addEventListener('click', onDraw);
  resetButton.addEventListener('click', onReset);
  return {
    async open() { open = true; paused = false; deal(); },
    async close() { open = false; render(); },
    pause() { paused = true; render(); },
    resume() { paused = false; render(); },
    async save() {},
    async dispose() {
      open = false;
      boardOut.removeEventListener('click', onBoardClick);
      drawButton.removeEventListener('click', onDraw);
      resetButton.removeEventListener('click', onReset);
    },
  };
}

function createArcadeClassics(root: HTMLElement, storage: AppStorage): Record<Doors98ArcadeClassicsBatchId, Doors98ArcadeClassicsGame> {
  const views = Object.fromEntries(DOORS98_ARCADE_CLASSICS_BATCH_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Arcade Classics is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98ArcadeClassicsBatchId, HTMLElement>;
  return {
    'room-sweep': createMineGame(views['room-sweep'], 'sweep'),
    'pong': createPongGame(views.pong),
    'breakout': createBreakoutGame(views.breakout),
    'minefield': createMineGame(views.minefield, 'minefield'),
    'sliding-puzzle': createSlidingPuzzleGame(views['sliding-puzzle'], storage),
    'maze-runner': createMazeRunnerGame(views['maze-runner'], storage),
    'pyramid-solitaire': createPyramidSolitaireGame(views['pyramid-solitaire']),
  };
}

export interface Doors98ArcadeClassicsBatch {
  has(programId: string): programId is Doors98ArcadeClassicsBatchId;
  open(programId: Doors98ArcadeClassicsBatchId): Promise<void>;
  close(programId: Doors98ArcadeClassicsBatchId): Promise<void>;
  pause(programId: Doors98ArcadeClassicsBatchId): void;
  resume(programId: Doors98ArcadeClassicsBatchId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98ArcadeClassicsBatch(root: HTMLElement, storage: AppStorage): Doors98ArcadeClassicsBatch {
  const games = createArcadeClassics(root, storage);
  const has = (id: string): id is Doors98ArcadeClassicsBatchId =>
    (DOORS98_ARCADE_CLASSICS_BATCH_IDS as readonly string[]).includes(id);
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
