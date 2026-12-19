import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import { createDoors98MemoryMatchGame } from './doors98-memory-match.ts';

export const DOORS98_ARCADE_BATCH_IDS = Object.freeze([
  'room-code', 'simon-sequence', 'reaction-test', 'whack-a-mole',
  'connect-four', 'word-guess', 'math-rush', 'window-pairs',
] as const);
export type Doors98ArcadeBatchId = typeof DOORS98_ARCADE_BATCH_IDS[number];

export interface Doors98ArcadeGame {
  open(): Promise<void>;
  close(): Promise<void>;
  pause(): void;
  resume(): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function generateDoors98RoomCode(random: () => number = Math.random): string {
  const digits: number[] = [];
  let attempts = 0;
  while (digits.length < 3 && attempts < 30) {
    attempts += 1;
    const sample = random();
    const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
    const digit = Math.floor(normalized * 10);
    if (!digits.includes(digit)) digits.push(digit);
  }
  for (let digit = 0; digits.length < 3; digit += 1) {
    if (!digits.includes(digit)) digits.push(digit);
  }
  return digits.join('');
}

export function scoreDoors98RoomCode(secret: string, guess: string): { exact: number; near: number } | null {
  if (!/^\d{3}$/.test(secret) || new Set(secret).size !== 3 ||
      !/^\d{3}$/.test(guess) || new Set(guess).size !== 3) return null;
  let exact = 0;
  let near = 0;
  for (let index = 0; index < 3; index += 1) {
    if (guess[index] === secret[index]) exact += 1;
    else if (secret.includes(guess[index] ?? '')) near += 1;
  }
  return { exact, near };
}

export function scoreDoors98WordGuess(guess: string, target: string): ('exact' | 'present' | 'absent')[] {
  if (!/^[a-z]{5}$/i.test(guess) || !/^[a-z]{5}$/i.test(target)) {
    throw new TypeError('Word Guess requires two five-letter words.');
  }
  const normalizedGuess = guess.toLowerCase();
  const normalizedTarget = target.toLowerCase();
  const result: ('exact' | 'present' | 'absent')[] = Array(5).fill('absent');
  const remaining = new Map<string, number>();
  for (let index = 0; index < 5; index += 1) {
    const letter = normalizedTarget[index] ?? '';
    if (normalizedGuess[index] === letter) result[index] = 'exact';
    else remaining.set(letter, (remaining.get(letter) ?? 0) + 1);
  }
  for (let index = 0; index < 5; index += 1) {
    if (result[index] === 'exact') continue;
    const letter = normalizedGuess[index] ?? '';
    const count = remaining.get(letter) ?? 0;
    if (count > 0) {
      result[index] = 'present';
      remaining.set(letter, count - 1);
    }
  }
  return result;
}

export type Doors98ConnectFourBoard = readonly number[];
export function createDoors98ConnectFourBoard(): number[] { return Array<number>(42).fill(0); }

export function dropDoors98ConnectFourDisc(board: Doors98ConnectFourBoard, column: number, mark: 1 | 2): number[] | null {
  if (board.length !== 42 || !Number.isInteger(column) || column < 0 || column >= 7 ||
      (mark !== 1 && mark !== 2) || board.some(value => value !== 0 && value !== 1 && value !== 2)) return null;
  const next = [...board];
  for (let row = 5; row >= 0; row -= 1) {
    const index = row * 7 + column;
    if (next[index] === 0) {
      next[index] = mark;
      return next;
    }
  }
  return null;
}

export function getDoors98ConnectFourWinner(board: Doors98ConnectFourBoard): 1 | 2 | null {
  if (board.length !== 42) return null;
  for (let row = 0; row < 6; row += 1) for (let column = 0; column < 7; column += 1) {
    const mark = board[row * 7 + column];
    if (mark !== 1 && mark !== 2) continue;
    for (const [dr, dc] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
      let won = true;
      for (let step = 1; step < 4; step += 1) {
        const r = row + dr * step;
        const c = column + dc * step;
        if (r < 0 || r >= 6 || c < 0 || c >= 7 || board[r * 7 + c] !== mark) { won = false; break; }
      }
      if (won) return mark;
    }
  }
  return null;
}

export function chooseDoors98ConnectFourColumn(board: Doors98ConnectFourBoard): number {
  if (board.length !== 42 || getDoors98ConnectFourWinner(board) !== null) return -1;
  for (const mark of [2, 1] as const) {
    for (let column = 0; column < 7; column += 1) {
      const candidate = dropDoors98ConnectFourDisc(board, column, mark);
      if (candidate && getDoors98ConnectFourWinner(candidate) === mark) return column;
    }
  }
  return [3, 2, 4, 1, 5, 0, 6].find(column => board[column] === 0) ?? -1;
}

export interface Doors98MathQuestion {
  readonly prompt: string;
  readonly answer: number;
  readonly options: readonly number[];
}
export function createDoors98MathQuestion(random: () => number = Math.random): Doors98MathQuestion {
  const sample = () => {
    const value = random();
    return Number.isFinite(value) ? Math.min(0.999999999, Math.max(0, value)) : 0;
  };
  const kind = Math.floor(sample() * 3);
  const a = kind === 2 ? 2 + Math.floor(sample() * 10) : 3 + Math.floor(sample() * 18);
  const b = kind === 2 ? 2 + Math.floor(sample() * 10) : 1 + Math.floor(sample() * 17);
  const answer = kind === 0 ? a + b : kind === 1 ? Math.max(a, b) - Math.min(a, b) : a * b;
  const operator = kind === 0 ? '+' : kind === 1 ? '−' : '×';
  const options = new Set<number>([answer]);
  let attempts = 0;
  while (options.size < 4 && attempts < 80) {
    attempts += 1;
    const offset = Math.floor(sample() * 17) - 8;
    options.add(Math.max(0, answer + offset));
  }
  for (let value = 0; options.size < 4; value += 1) options.add(answer + 9 + value);
  const shuffled = [...options];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(sample() * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target]!, shuffled[index]!];
  }
  return { prompt: a + ' ' + operator + ' ' + b + ' = ?', answer, options: shuffled };
}

interface BestScoreStore {
  readonly load: Promise<void>;
  readonly best: number | null;
  readonly readOnly: boolean;
  save(value: number): void;
  flush(): Promise<void>;
}

function createBestScoreStore(
  storage: AppStorage,
  recordId: string,
  format: string,
  mode: 'higher' | 'lower',
): BestScoreStore {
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
        const value = data.best;
        if (data.format !== format || data.version !== 1 || !Number.isSafeInteger(value) ||
            typeof value !== 'number' || value < (mode === 'lower' ? 1 : 0) || value > 1_000_000) {
          readOnly = true;
        } else best = value;
      }
    } catch {
      readOnly = true;
    }
  })();
  const save = (value: number) => {
    if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000) return;
    if (best !== null && (mode === 'higher' ? value <= best : value >= best)) return;
    best = value;
    if (readOnly) return;
    const payload = { format, version: 1, best: value } as JsonValue;
    queue = queue.then(async () => {
      const saved = await storage.compareAndPut(recordId, record?.updatedAt ?? null, payload);
      if (!saved) { readOnly = true; return; }
      record = saved;
      const verified = await storage.getRecord(recordId);
      if (!verified || verified.updatedAt !== saved.updatedAt ||
          !verified.payload || typeof verified.payload !== 'object' ||
          (verified.payload as Record<string, unknown>).best !== value) {
        throw new Error('Best-score read-back did not match.');
      }
      record = verified;
    }).catch(() => { readOnly = true; });
  };
  return {
    load,
    get best() { return best; },
    get readOnly() { return readOnly; },
    save,
    async flush() { await load; await queue; },
  };
}

function requireElement<T extends Element>(view: HTMLElement, selector: string): T {
  const element = view.querySelector<T>(selector);
  if (!element) throw new Error('Doors98 arcade batch is missing ' + selector + '.');
  return element;
}

function createRoomCodeGame(view: HTMLElement): Doors98ArcadeGame {
  const form = requireElement<HTMLFormElement>(view, '[data-code-form]');
  const input = requireElement<HTMLInputElement>(view, '[data-code-input]');
  const log = requireElement<HTMLOListElement>(view, '[data-code-log]');
  const triesOut = requireElement<HTMLElement>(view, '[data-code-tries]');
  const status = requireElement<HTMLElement>(view, '[data-code-status]');
  const newButton = requireElement<HTMLButtonElement>(view, '[data-code-new]');
  let secret = '';
  let tries = 0;
  let finished = false;
  let open = false;
  let paused = false;
  const makeCode = () => {
    secret = generateDoors98RoomCode();
    tries = 0;
    finished = false;
    input.value = '';
    input.disabled = false;
    log.replaceChildren();
    const row = document.createElement('li');
    row.textContent = 'New access sequence generated.';
    log.append(row);
    triesOut.textContent = '0 / 8';
    status.textContent = 'LOCKED';
  };
  const onSubmit = (event: Event) => {
    event.preventDefault();
    if (!open || paused || finished) return;
    const guess = input.value.trim();
    const result = scoreDoors98RoomCode(secret, guess);
    if (!result) {
      status.textContent = 'THREE UNIQUE DIGITS';
      input.focus();
      return;
    }
    tries += 1;
    const row = document.createElement('li');
    const code = document.createElement('b');
    code.textContent = guess;
    const score = document.createElement('span');
    score.textContent = 'EXACT ' + result.exact + ' · NEAR ' + result.near;
    row.append(code, score);
    log.prepend(row);
    triesOut.textContent = tries + ' / 8';
    input.value = '';
    if (result.exact === 3) {
      finished = true;
      status.textContent = 'ACCESS GRANTED';
      input.disabled = true;
      const done = document.createElement('li');
      done.textContent = 'The lock opens. The room is empty.';
      log.prepend(done);
    } else if (tries >= 8) {
      finished = true;
      status.textContent = 'ACCESS DENIED';
      input.disabled = true;
      const done = document.createElement('li');
      done.textContent = 'The code was ' + secret + '. The lock has changed its mind.';
      log.prepend(done);
    } else status.textContent = 'STILL LOCKED';
  };
  const onNew = () => { if (open && !paused) makeCode(); };
  form.addEventListener('submit', onSubmit);
  newButton.addEventListener('click', onNew);
  return {
    async open() { open = true; paused = false; makeCode(); },
    async close() { open = false; input.disabled = true; },
    pause() { paused = true; input.disabled = true; },
    resume() { paused = false; if (open && !finished) input.disabled = false; },
    async save() {},
    async dispose() { open = false; form.removeEventListener('submit', onSubmit); newButton.removeEventListener('click', onNew); },
  };
}

function createSimonSequenceGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeGame {
  const pads = Array.from(view.querySelectorAll<HTMLButtonElement>('[data-simon-pad]'));
  const roundOut = requireElement<HTMLElement>(view, '[data-simon-round]');
  const bestOut = requireElement<HTMLElement>(view, '[data-simon-best]');
  const status = requireElement<HTMLElement>(view, '[data-simon-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-simon-start]');
  if (pads.length !== 4) throw new Error('Simon Sequence needs four signal pads.');
  const best = createBestScoreStore(storage, 'native-simon-best', 'curioid-doors98-simon-best', 'higher');
  let sequence: number[] = [];
  let inputStep = 0;
  let targetLength = 6;
  let watching = false;
  let open = false;
  let paused = false;
  let timers: number[] = [];
  const clearTimers = () => {
    timers.forEach(id => window.clearTimeout(id));
    timers = [];
    pads.forEach(pad => pad.classList.remove('lit'));
  };
  const schedule = (callback: () => void, delay: number) => {
    timers.push(window.setTimeout(callback, delay));
  };
  const flash = (index: number) => {
    const pad = pads[index];
    if (!pad) return;
    pad.classList.add('lit');
    schedule(() => pad.classList.remove('lit'), 280);
  };
  const render = () => {
    roundOut.textContent = String(sequence.length);
    bestOut.textContent = String(best.best ?? 0);
    pads.forEach(pad => { pad.disabled = !open || paused || watching || !sequence.length; });
    startButton.disabled = !open || paused;
  };
  const showSequence = () => {
    clearTimers();
    watching = true;
    render();
    status.textContent = 'WATCH THE SIGNALS…';
    sequence.forEach((value, index) => schedule(() => {
      if (!open || paused) return;
      flash(value);
      if (index === sequence.length - 1) schedule(() => {
        if (!open || paused) return;
        watching = false;
        inputStep = 0;
        status.textContent = 'YOUR TURN / Repeat the sequence.';
        render();
      }, 360);
    }, 260 + index * 560));
  };
  const nextSignal = () => {
    const random = Math.random();
    sequence.push(Math.min(3, Math.floor(Math.max(0, random) * 4)));
    showSequence();
  };
  const start = () => {
    if (!open || paused) return;
    clearTimers();
    sequence = [];
    inputStep = 0;
    nextSignal();
  };
  const onPad = (event: Event) => {
    const target = event.currentTarget as HTMLButtonElement;
    const index = Number(target.dataset.simonPad);
    if (!open || paused || watching || !sequence.length || !Number.isInteger(index)) return;
    flash(index);
    if (sequence[inputStep] !== index) {
      best.save(Math.max(0, sequence.length - 1));
      status.textContent = 'SEQUENCE LOST / Press Start to try again.';
      sequence = [];
      inputStep = 0;
      render();
      return;
    }
    inputStep += 1;
    if (inputStep === sequence.length) {
      if (sequence.length >= targetLength) {
        targetLength += 1;
        status.textContent = 'SEQUENCE MASTERED / The next round adds another signal.';
      } else status.textContent = 'CORRECT / Next signal…';
      watching = true;
      render();
      schedule(() => { if (open && !paused) nextSignal(); }, 600);
    }
  };
  pads.forEach(pad => pad.addEventListener('click', onPad));
  startButton.addEventListener('click', start);
  const loading = best.load.then(render);
  return {
    async open() { await loading; open = true; paused = false; start(); render(); },
    async close() { open = false; clearTimers(); watching = false; render(); },
    pause() { paused = true; const wasWatching = watching; clearTimers(); watching = wasWatching; render(); status.textContent = 'PAUSED / Resume to replay the current signal sequence.'; },
    resume() { if (!open) return; paused = false; if (watching && sequence.length) showSequence(); else render(); },
    async save() { await best.flush(); },
    async dispose() {
      open = false;
      clearTimers();
      pads.forEach(pad => pad.removeEventListener('click', onPad));
      startButton.removeEventListener('click', start);
      await best.flush();
    },
  };
}

function createReactionTestGame(view: HTMLElement, storage: AppStorage): Doors98ArcadeGame {
  const target = requireElement<HTMLButtonElement>(view, '[data-reaction-target]');
  const status = requireElement<HTMLElement>(view, '[data-reaction-status]');
  const bestOut = requireElement<HTMLElement>(view, '[data-reaction-best]');
  const resetButton = requireElement<HTMLButtonElement>(view, '[data-reaction-reset]');
  const best = createBestScoreStore(storage, 'native-reaction-best', 'curioid-doors98-reaction-best', 'lower');
  let timer: number | undefined;
  let phase: 'idle' | 'wait' | 'go' = 'idle';
  let started = 0;
  let attempts = 0;
  let round = 1;
  let open = false;
  let paused = false;
  const clear = () => { if (timer !== undefined) window.clearTimeout(timer); timer = undefined; };
  const renderBest = () => { bestOut.textContent = best.best === null ? '—' : best.best + ' ms'; };
  const reset = (message = 'Do not click until the panel turns green.') => {
    clear();
    phase = 'idle';
    attempts = 0;
    target.className = 'd98-reaction-target waiting';
    target.textContent = 'PRESS TO BEGIN';
    status.textContent = 'Complete ' + (4 + round) + ' clean reactions. ' + message;
  };
  const onTarget = () => {
    if (!open || paused) return;
    if (phase === 'idle') {
      phase = 'wait';
      target.textContent = 'WAIT FOR GREEN…';
      status.textContent = 'Stay ready. Clicking early restarts the drill.';
      timer = window.setTimeout(() => {
        if (!open || paused || phase !== 'wait') return;
        phase = 'go';
        started = performance.now();
        target.className = 'd98-reaction-target go';
        target.textContent = 'CLICK NOW';
      }, 1100 + Math.random() * 2600);
    } else if (phase === 'wait') {
      reset('TOO EARLY / Wait for the green signal.');
    } else {
      const elapsed = Math.max(1, Math.round(performance.now() - started));
      phase = 'idle';
      target.className = 'd98-reaction-target waiting';
      target.textContent = elapsed + ' ms';
      status.textContent = elapsed < 220 ? 'LIGHTNING FAST.' : elapsed < 320 ? 'NICE REACTION.' : 'TRY ONCE MORE.';
      best.save(elapsed);
      attempts += 1;
      renderBest();
      if (attempts >= 4 + round) {
        round += 1;
        attempts = 0;
        status.textContent += ' / DRILL COMPLETE. Start the next drill when ready.';
      } else status.textContent += ' / ' + (4 + round - attempts) + ' trials remain.';
    }
  };
  const onReset = () => { if (!open || paused) return; round = 1; reset('RESULT RESET.'); };
  target.addEventListener('click', onTarget);
  resetButton.addEventListener('click', onReset);
  const loading = best.load.then(renderBest);
  return {
    async open() { await loading; open = true; paused = false; reset(); renderBest(); },
    async close() { open = false; clear(); phase = 'idle'; },
    pause() {
      paused = true;
      clear();
      if (phase !== 'idle') {
        phase = 'idle';
        target.className = 'd98-reaction-target waiting';
        target.textContent = 'PRESS TO RESUME';
        status.textContent = 'PAUSED / The timed signal was discarded safely.';
      }
    },
    resume() { paused = false; if (open && phase === 'idle') target.textContent = 'PRESS TO BEGIN'; },
    async save() { await best.flush(); },
    async dispose() {
      open = false;
      clear();
      target.removeEventListener('click', onTarget);
      resetButton.removeEventListener('click', onReset);
      await best.flush();
    },
  };
}

function createWhackAMoleGame(view: HTMLElement): Doors98ArcadeGame {
  const grid = requireElement<HTMLElement>(view, '[data-whack-grid]');
  const scoreOut = requireElement<HTMLElement>(view, '[data-whack-score]');
  const timeOut = requireElement<HTMLElement>(view, '[data-whack-time]');
  const status = requireElement<HTMLElement>(view, '[data-whack-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-whack-start]');
  let score = 0;
  let targetScore = 10;
  let remaining = 20;
  let current = -1;
  let timer: number | undefined;
  let turn = 0;
  let roundActive = false;
  let open = false;
  let paused = false;
  const stop = () => { if (timer !== undefined) window.clearInterval(timer); timer = undefined; };
  const render = () => {
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < 9; index += 1) {
      const active = index === current;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.whackHole = String(index);
      button.className = 'd98-whack-hole' + (active ? ' mole-up' : '');
      button.setAttribute('aria-label', 'Hole ' + (index + 1) + (active ? ', visitor' : ', empty'));
      button.textContent = active ? '●' : '';
      button.disabled = !open || paused || timer === undefined;
      fragment.append(button);
    }
    grid.replaceChildren(fragment);
    scoreOut.textContent = String(score);
    timeOut.textContent = String(remaining);
    startButton.disabled = !open || paused;
  };
  const tick = () => {
    turn += 1;
    remaining = Math.max(0, 20 - Math.floor(turn / 2));
    if (turn % 2 === 0) {
      current = Math.floor(Math.random() * 9);
      status.textContent = 'A VISITOR APPEARED / Tap the lit hole.';
    }
    if (remaining <= 0) {
      stop();
      roundActive = false;
      current = -1;
      status.textContent = 'SHIFT COMPLETE / You caught ' + score + '. Target: ' + targetScore + '.';
      if (score >= targetScore) {
        targetScore += 2;
        status.textContent += ' Target increased for the next round.';
      }
    }
    render();
  };
  const start = () => {
    if (!open || paused) return;
    stop();
    score = 0;
    remaining = 20;
    turn = 0;
    current = -1;
    roundActive = true;
    status.textContent = 'CATCH AS MANY VISITORS AS YOU CAN.';
    timer = window.setInterval(tick, 500);
    render();
  };
  const onGridClick = (event: Event) => {
    const targetElement = event.target instanceof Element ? event.target : null;
    const button = targetElement?.closest<HTMLButtonElement>('[data-whack-hole]');
    if (!button || !grid.contains(button) || !open || paused || timer === undefined) return;
    const index = Number(button.dataset.whackHole);
    if (index === current) {
      score += 1;
      current = -1;
      status.textContent = 'CAUGHT / Another visitor may appear.';
      render();
    } else status.textContent = 'EMPTY HOLE / Keep watching.';
  };
  grid.addEventListener('click', onGridClick);
  startButton.addEventListener('click', start);
  return {
    async open() { open = true; paused = false; start(); },
    async close() { open = false; stop(); roundActive = false; current = -1; render(); },
    pause() { paused = true; stop(); render(); status.textContent = 'PAUSED / The shift clock is stopped.'; },
    resume() {
      if (!open) return;
      paused = false;
      if (roundActive && remaining > 0 && timer === undefined) timer = window.setInterval(tick, 500);
      render();
    },
    async save() {},
    async dispose() { open = false; stop(); grid.removeEventListener('click', onGridClick); startButton.removeEventListener('click', start); },
  };
}

function createConnectFourGame(view: HTMLElement): Doors98ArcadeGame {
  const drops = requireElement<HTMLElement>(view, '[data-connect-drops]');
  const grid = requireElement<HTMLElement>(view, '[data-connect-grid]');
  const status = requireElement<HTMLElement>(view, '[data-connect-status]');
  const playerOut = requireElement<HTMLElement>(view, '[data-connect-player]');
  const deskOut = requireElement<HTMLElement>(view, '[data-connect-cpu]');
  const newButton = requireElement<HTMLButtonElement>(view, '[data-connect-new]');
  let board = createDoors98ConnectFourBoard();
  let playerWins = 0;
  let deskWins = 0;
  let finished = false;
  let open = false;
  let paused = false;
  let computerPending = false;
  let timer: number | undefined;
  const stop = () => { if (timer !== undefined) window.clearTimeout(timer); timer = undefined; };
  const render = () => {
    const dropFragment = document.createDocumentFragment();
    for (let column = 0; column < 7; column += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.connectDrop = String(column);
      button.textContent = '↓ ' + (column + 1);
      button.disabled = !open || paused || finished || computerPending || board[column] !== 0;
      dropFragment.append(button);
    }
    const cellFragment = document.createDocumentFragment();
    board.forEach((mark, index) => {
      const cell = document.createElement('i');
      cell.className = 'd98-connect-cell' + (mark === 1 ? ' player' : mark === 2 ? ' desk' : '');
      cell.dataset.connectCell = String(index);
      cell.dataset.connectMark = String(mark);
      cell.setAttribute('aria-label', 'Row ' + (Math.floor(index / 7) + 1) + ', column ' + ((index % 7) + 1) + ', ' + (mark === 1 ? 'your disc' : mark === 2 ? 'desk disc' : 'empty'));
      cellFragment.append(cell);
    });
    drops.replaceChildren(dropFragment);
    grid.replaceChildren(cellFragment);
    playerOut.textContent = String(playerWins);
    deskOut.textContent = String(deskWins);
    newButton.disabled = !open || paused;
  };
  const finish = () => {
    const winner = getDoors98ConnectFourWinner(board);
    if (winner === 1) {
      finished = true;
      playerWins += 1;
      computerPending = false;
      status.textContent = 'FOUR CONNECTED / THE EXCHANGE IS YOURS.';
    } else if (winner === 2) {
      finished = true;
      deskWins += 1;
      computerPending = false;
      status.textContent = 'THE DESK CONNECTED FOUR.';
    } else if (board.slice(0, 7).every(value => value !== 0)) {
      finished = true;
      computerPending = false;
      status.textContent = 'THE BOARD IS FULL / DRAW.';
    }
  };
  const computerMove = () => {
    timer = undefined;
    if (!open || paused || finished || !computerPending) return;
    computerPending = false;
    const column = chooseDoors98ConnectFourColumn(board);
    if (column >= 0) board = dropDoors98ConnectFourDisc(board, column, 2) ?? board;
    finish();
    if (!finished) status.textContent = 'YOUR TURN / The desk has played.';
    render();
  };
  const scheduleComputer = () => {
    stop();
    if (open && !paused && computerPending && !finished) timer = window.setTimeout(computerMove, 260);
  };
  const onDrop = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-connect-drop]');
    if (!button || !drops.contains(button) || !open || paused || finished || computerPending) return;
    const column = Number(button.dataset.connectDrop);
    const next = dropDoors98ConnectFourDisc(board, column, 1);
    if (!next) return;
    board = next;
    finish();
    if (!finished) {
      computerPending = true;
      status.textContent = 'THE DESK IS CHOOSING…';
    }
    render();
    if (computerPending) scheduleComputer();
  };
  const newGame = () => {
    stop();
    board = createDoors98ConnectFourBoard();
    finished = false;
    computerPending = false;
    status.textContent = 'YOUR TURN / Connect four before the desk.';
    render();
  };
  drops.addEventListener('click', onDrop);
  newButton.addEventListener('click', newGame);
  return {
    async open() { open = true; paused = false; newGame(); },
    async close() { open = false; stop(); computerPending = false; render(); },
    pause() { paused = true; stop(); render(); if (computerPending) status.textContent = 'PAUSED / Resume to let the desk move.'; },
    resume() { paused = false; render(); if (computerPending) scheduleComputer(); },
    async save() {},
    async dispose() { open = false; stop(); drops.removeEventListener('click', onDrop); newButton.removeEventListener('click', newGame); },
  };
}

const WORDS = ['doors', 'bells', 'rooms', 'halls', 'clock', 'quiet', 'moths', 'orbit', 'glass', 'brass', 'paper', 'night', 'light', 'plant', 'steam', 'entry'];
function createWordGuessGame(view: HTMLElement): Doors98ArcadeGame {
  const grid = requireElement<HTMLElement>(view, '[data-word-grid]');
  const form = requireElement<HTMLFormElement>(view, '[data-word-form]');
  const input = requireElement<HTMLInputElement>(view, '[data-word-input]');
  const status = requireElement<HTMLElement>(view, '[data-word-status]');
  const roundOut = requireElement<HTMLElement>(view, '[data-word-round]');
  const streakOut = requireElement<HTMLElement>(view, '[data-word-streak]');
  const newButton = requireElement<HTMLButtonElement>(view, '[data-word-new]');
  let target = '';
  let guesses: { word: string; result: ReturnType<typeof scoreDoors98WordGuess> }[] = [];
  let round = 1;
  let streak = 0;
  let done = false;
  let open = false;
  let paused = false;
  const render = () => {
    const fragment = document.createDocumentFragment();
    for (let row = 0; row < 6; row += 1) {
      const record = guesses[row];
      const rowElement = document.createElement('div');
      rowElement.className = 'd98-word-row';
      rowElement.dataset.wordRow = String(row);
      for (let column = 0; column < 5; column += 1) {
        const cell = document.createElement('i');
        const letter = record?.word[column] ?? '';
        const result = record?.result[column];
        if (result) cell.classList.add(result);
        cell.textContent = letter.toUpperCase();
        cell.setAttribute('aria-label', 'Row ' + (row + 1) + ', letter ' + (column + 1) + (letter ? ', ' + letter : ', empty'));
        rowElement.append(cell);
      }
      fragment.append(rowElement);
    }
    grid.replaceChildren(fragment);
    roundOut.textContent = String(round);
    streakOut.textContent = String(streak);
    input.disabled = !open || paused || done;
    newButton.disabled = !open || paused;
  };
  const next = () => {
    target = WORDS[Math.floor(Math.random() * WORDS.length)] ?? WORDS[0] ?? 'doors';
    guesses = [];
    done = false;
    input.value = '';
    status.textContent = 'A FIVE-LETTER WORD / Six attempts.';
    render();
  };
  const submit = (event: Event) => {
    event.preventDefault();
    if (!open || paused || done) return;
    const word = input.value.trim().toLowerCase();
    if (!/^[a-z]{5}$/.test(word)) {
      status.textContent = 'ENTER EXACTLY FIVE LETTERS.';
      input.focus();
      return;
    }
    const result = scoreDoors98WordGuess(word, target);
    guesses.push({ word, result });
    input.value = '';
    if (word === target) {
      done = true;
      streak += 1;
      status.textContent = 'CORRECT / The room is impressed.';
      input.disabled = true;
    } else if (guesses.length >= 6) {
      done = true;
      streak = 0;
      status.textContent = 'NO MORE ATTEMPTS / The word was ' + target.toUpperCase() + '.';
      input.disabled = true;
    } else status.textContent = (6 - guesses.length) + ' ATTEMPTS REMAIN.';
    render();
  };
  const startNew = () => { if (!open || paused) return; round += 1; next(); };
  form.addEventListener('submit', submit);
  newButton.addEventListener('click', startNew);
  return {
    async open() { open = true; paused = false; next(); },
    async close() { open = false; input.disabled = true; },
    pause() { paused = true; render(); },
    resume() { paused = false; render(); },
    async save() {},
    async dispose() { open = false; form.removeEventListener('submit', submit); newButton.removeEventListener('click', startNew); },
  };
}

function createMathRushGame(view: HTMLElement): Doors98ArcadeGame {
  const questionOut = requireElement<HTMLElement>(view, '[data-math-question]');
  const answers = requireElement<HTMLElement>(view, '[data-math-answers]');
  const scoreOut = requireElement<HTMLElement>(view, '[data-math-score]');
  const timeOut = requireElement<HTMLElement>(view, '[data-math-time]');
  const streakOut = requireElement<HTMLElement>(view, '[data-math-streak]');
  const status = requireElement<HTMLElement>(view, '[data-math-status]');
  const startButton = requireElement<HTMLButtonElement>(view, '[data-math-start]');
  const roundOut = requireElement<HTMLElement>(view, '[data-math-round]');
  let score = 0;
  let streak = 0;
  let remaining = 45;
  let targetScore = 200;
  let round = 1;
  let answer = 0;
  let timer: number | undefined;
  let open = false;
  let paused = false;
  let playing = false;
  const stop = () => { if (timer !== undefined) window.clearInterval(timer); timer = undefined; };
  const renderQuestion = () => {
    const question = createDoors98MathQuestion();
    answer = question.answer;
    questionOut.textContent = question.prompt;
    const fragment = document.createDocumentFragment();
    question.options.forEach(value => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.mathAnswer = String(value);
      button.textContent = String(value);
      button.disabled = !playing || paused;
      fragment.append(button);
    });
    answers.replaceChildren(fragment);
    roundOut.textContent = String(round);
  };
  const renderStats = () => {
    scoreOut.textContent = String(score);
    timeOut.textContent = String(remaining);
    streakOut.textContent = String(streak);
    startButton.disabled = !open || paused;
  };
  const finish = () => {
    stop();
    playing = false;
    questionOut.textContent = 'ROUND COMPLETE';
    answers.replaceChildren();
    status.textContent = 'TIME / FINAL SCORE ' + score + ' / TARGET ' + targetScore + '.';
    if (score >= targetScore) {
      targetScore += 50;
      status.textContent += ' TARGET RAISED FOR THE NEXT ROUND.';
    }
    renderStats();
  };
  const tick = () => {
    if (paused || !playing) return;
    remaining = Math.max(0, remaining - 1);
    renderStats();
    if (remaining <= 0) finish();
  };
  const start = () => {
    if (!open || paused) return;
    stop();
    score = 0;
    streak = 0;
    remaining = 45;
    playing = true;
    status.textContent = 'GO / Fast and accurate beats fast and frantic.';
    renderQuestion();
    renderStats();
    answers.querySelectorAll('button').forEach(button => { button.disabled = false; });
    timer = window.setInterval(tick, 1000);
  };
  const onAnswer = (event: Event) => {
    const targetElement = event.target instanceof Element ? event.target : null;
    const button = targetElement?.closest<HTMLButtonElement>('[data-math-answer]');
    if (!button || !answers.contains(button) || !playing || !open || paused) return;
    if (Number(button.dataset.mathAnswer) === answer) {
      streak += 1;
      score += 10 + Math.min(streak, 10) * 2;
      status.textContent = streak >= 5 ? 'A LOVELY STREAK / Keep it moving.' : 'CORRECT.';
    } else {
      streak = 0;
      score = Math.max(0, score - 3);
      status.textContent = 'NOT QUITE / Three points deducted.';
    }
    renderStats();
    renderQuestion();
    answers.querySelectorAll('button').forEach(item => { item.disabled = false; });
  };
  answers.addEventListener('click', onAnswer);
  startButton.addEventListener('click', start);
  return {
    async open() {
      open = true;
      paused = false;
      playing = false;
      remaining = 45;
      status.textContent = 'READY / Start a 45-second round.';
      renderStats();
      renderQuestion();
    },
    async close() { open = false; stop(); playing = false; },
    pause() { paused = true; stop(); renderStats(); answers.querySelectorAll('button').forEach(button => { button.disabled = true; }); },
    resume() {
      if (!open) return;
      paused = false;
      if (playing) timer = window.setInterval(tick, 1000);
      renderStats();
      answers.querySelectorAll('button').forEach(button => { button.disabled = !playing; });
    },
    async save() {},
    async dispose() { open = false; stop(); answers.removeEventListener('click', onAnswer); startButton.removeEventListener('click', start); },
  };
}

function createArcadeBatchGame(root: HTMLElement, storage: AppStorage): Record<Doors98ArcadeBatchId, Doors98ArcadeGame> {
  const views = Object.fromEntries(DOORS98_ARCADE_BATCH_IDS.map(id => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 arcade batch is missing native view ' + id + '.');
    return [id, view];
  })) as Record<Doors98ArcadeBatchId, HTMLElement>;
  return {
    'room-code': createRoomCodeGame(views['room-code']),
    'simon-sequence': createSimonSequenceGame(views['simon-sequence'], storage),
    'reaction-test': createReactionTestGame(views['reaction-test'], storage),
    'whack-a-mole': createWhackAMoleGame(views['whack-a-mole']),
    'connect-four': createConnectFourGame(views['connect-four']),
    'word-guess': createWordGuessGame(views['word-guess']),
    'math-rush': createMathRushGame(views['math-rush']),
    'window-pairs': createDoors98MemoryMatchGame(views['window-pairs'], storage, 'native-window-pairs-best'),
  };
}

export interface Doors98ArcadeBatch {
  has(programId: string): programId is Doors98ArcadeBatchId;
  open(programId: Doors98ArcadeBatchId): Promise<void>;
  close(programId: Doors98ArcadeBatchId): Promise<void>;
  pause(programId: Doors98ArcadeBatchId): void;
  resume(programId: Doors98ArcadeBatchId): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98ArcadeBatch(root: HTMLElement, storage: AppStorage): Doors98ArcadeBatch {
  const games = createArcadeBatchGame(root, storage);
  const has = (id: string): id is Doors98ArcadeBatchId =>
    (DOORS98_ARCADE_BATCH_IDS as readonly string[]).includes(id);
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
