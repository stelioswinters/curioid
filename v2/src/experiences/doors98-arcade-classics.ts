export const DOORS98_LIGHTS_OUT_SIZE = 5;
export const DOORS98_LIGHTS_OUT_CELLS = DOORS98_LIGHTS_OUT_SIZE * DOORS98_LIGHTS_OUT_SIZE;
export type Doors98LightsOutBoard = readonly boolean[];

export function toggleDoors98LightsOutCell(board: Doors98LightsOutBoard, index: number): boolean[] {
  if (board.length !== DOORS98_LIGHTS_OUT_CELLS || !Number.isInteger(index) || index < 0 || index >= DOORS98_LIGHTS_OUT_CELLS) {
    throw new TypeError('Lights Out requires a valid five by five board and cell index.');
  }
  const next = [...board];
  const x = index % DOORS98_LIGHTS_OUT_SIZE;
  const y = Math.floor(index / DOORS98_LIGHTS_OUT_SIZE);
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nextX = x + dx;
    const nextY = y + dy;
    if (nextX >= 0 && nextY >= 0 && nextX < DOORS98_LIGHTS_OUT_SIZE && nextY < DOORS98_LIGHTS_OUT_SIZE) {
      const target = nextY * DOORS98_LIGHTS_OUT_SIZE + nextX;
      next[target] = !next[target];
    }
  }
  return next;
}

export function countDoors98LightsOutOn(board: Doors98LightsOutBoard): number {
  if (board.length !== DOORS98_LIGHTS_OUT_CELLS) throw new TypeError('Lights Out requires twenty-five cells.');
  return board.filter(Boolean).length;
}

export function createDoors98LightsOutPuzzle(
  random: () => number = Math.random,
  scrambleMoves = 14,
): boolean[] {
  if (!Number.isInteger(scrambleMoves) || scrambleMoves < 1 || scrambleMoves > 22) {
    throw new RangeError('Lights Out scramble must be between one and twenty-two moves.');
  }
  let board = Array<boolean>(DOORS98_LIGHTS_OUT_CELLS).fill(false);
  for (let move = 0; move < scrambleMoves; move += 1) {
    const sample = random();
    const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
    const index = Math.floor(normalized * DOORS98_LIGHTS_OUT_CELLS);
    board = toggleDoors98LightsOutCell(board, index);
  }
  // Repeating a scramble move an even number of times can cancel it. Keep every
  // generated puzzle solvable and non-trivial with one deterministic fallback.
  if (!board.some(Boolean)) board = toggleDoors98LightsOutCell(board, 12);
  return board;
}

export type Doors98TicTacToeMark = 'X' | 'O';
export type Doors98TicTacToeBoard = readonly (Doors98TicTacToeMark | null)[];
const TIC_TAC_TOE_LINES: readonly (readonly number[])[] = Object.freeze([
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
]);

function validateDoors98TicTacToeBoard(board: Doors98TicTacToeBoard): void {
  if (board.length !== 9 || board.some(mark => mark !== null && mark !== 'X' && mark !== 'O')) {
    throw new TypeError('Tic-Tac-Toe requires nine valid cells.');
  }
}

export function getDoors98TicTacToeWinner(board: Doors98TicTacToeBoard): Doors98TicTacToeMark | null {
  validateDoors98TicTacToeBoard(board);
  for (const line of TIC_TAC_TOE_LINES) {
    const [first, second, third] = line;
    const mark = first === undefined ? null : board[first];
    if (mark && second !== undefined && third !== undefined && board[second] === mark && board[third] === mark) return mark;
  }
  return null;
}

export function isDoors98TicTacToeDraw(board: Doors98TicTacToeBoard): boolean {
  validateDoors98TicTacToeBoard(board);
  return board.every(Boolean) && getDoors98TicTacToeWinner(board) === null;
}

export function chooseDoors98TicTacToeComputerMove(
  board: Doors98TicTacToeBoard,
  random: () => number = Math.random,
): number {
  validateDoors98TicTacToeBoard(board);
  if (getDoors98TicTacToeWinner(board) || board.every(Boolean)) return -1;

  for (const mark of ['O', 'X'] as const) {
    for (let index = 0; index < board.length; index += 1) {
      if (board[index] !== null) continue;
      const candidate = [...board];
      candidate[index] = mark;
      if (getDoors98TicTacToeWinner(candidate) === mark) return index;
    }
  }
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter(index => board[index] === null);
  if (corners.length) {
    const sample = random();
    const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
    return corners[Math.floor(normalized * corners.length)] ?? corners[0] ?? -1;
  }
  return board.findIndex(mark => mark === null);
}

export interface Doors98LightsOutGame {
  open(): Promise<void>;
  close(): Promise<void>;
  pause(): void;
  resume(): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98LightsOutGame(view: HTMLElement): Doors98LightsOutGame {
  const grid = view.querySelector<HTMLElement>('[data-lights-grid]');
  const movesOut = view.querySelector<HTMLElement>('[data-lights-moves]');
  const onOut = view.querySelector<HTMLElement>('[data-lights-on]');
  const roundOut = view.querySelector<HTMLElement>('[data-lights-round]');
  const statusOut = view.querySelector<HTMLElement>('[data-lights-status]');
  const newButton = view.querySelector<HTMLButtonElement>('[data-lights-new]');
  if (!grid || !movesOut || !onOut || !roundOut || !statusOut || !newButton) {
    throw new Error('Doors98 Lights Out is missing a required control.');
  }

  let board = createDoors98LightsOutPuzzle();
  let moves = 0;
  let round = 1;
  let won = false;
  let gameOpen = false;
  let paused = false;
  let statusText = 'Every light can be switched off.';
  let started = false;

  const render = () => {
    const fragment = document.createDocumentFragment();
    board.forEach((on, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'd98-light-cell';
      button.classList.toggle('is-on', on);
      button.dataset.lightCell = String(index);
      button.setAttribute('aria-label', 'Light ' + (index + 1) + ', ' + (on ? 'on' : 'off'));
      button.setAttribute('aria-pressed', String(on));
      button.disabled = !gameOpen || paused || won;
      fragment.append(button);
    });
    grid.replaceChildren(fragment);
    movesOut.textContent = String(moves);
    onOut.textContent = String(countDoors98LightsOutOn(board));
    roundOut.textContent = String(round);
    statusOut.textContent = statusText;
    newButton.textContent = won ? 'NEXT CIRCUIT' : 'NEW PUZZLE';
    newButton.disabled = !gameOpen || paused;
  };

  const makePuzzle = (nextRound: number) => {
    round = Math.min(5, Math.max(1, nextRound));
    const scrambleMoves = Math.min(22, 14 + (round - 1) * 2);
    board = createDoors98LightsOutPuzzle(Math.random, scrambleMoves);
    moves = 0;
    won = false;
    statusText = 'CIRCUIT ' + round + ' / Every light can be switched off.';
    render();
  };

  const onGridClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-light-cell]');
    if (!button || !grid.contains(button) || !gameOpen || paused || won) return;
    const index = Number(button.dataset.lightCell);
    if (!Number.isInteger(index) || index < 0 || index >= DOORS98_LIGHTS_OUT_CELLS) return;
    board = toggleDoors98LightsOutCell(board, index);
    moves += 1;
    const onCount = countDoors98LightsOutOn(board);
    if (onCount === 0) {
      won = true;
      statusText = 'LIGHTS OUT IN ' + moves + ' MOVES / CIRCUIT ' + round + ' CLEARED.';
    } else {
      statusText = 'THE CIRCUIT HAS CHANGED / ' + onCount + ' LIGHTS REMAIN.';
    }
    render();
  };

  const onNewPuzzle = () => makePuzzle(won ? Math.min(5, round + 1) : round);
  grid.addEventListener('click', onGridClick);
  newButton.addEventListener('click', onNewPuzzle);

  return {
    async open() {
      gameOpen = true;
      paused = false;
      if (!started) {
        started = true;
        makePuzzle(1);
      } else render();
    },
    async close() { gameOpen = false; render(); },
    pause() { paused = true; render(); },
    resume() { paused = false; render(); },
    async save() {},
    async dispose() {
      gameOpen = false;
      grid.removeEventListener('click', onGridClick);
      newButton.removeEventListener('click', onNewPuzzle);
    },
  };
}

export interface Doors98TicTacToeGame {
  open(): Promise<void>;
  close(): Promise<void>;
  pause(): void;
  resume(): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98TicTacToeGame(view: HTMLElement): Doors98TicTacToeGame {
  const grid = view.querySelector<HTMLElement>('[data-ttt-board]');
  const statusOut = view.querySelector<HTMLElement>('[data-ttt-status]');
  const winsOut = view.querySelector<HTMLElement>('[data-ttt-wins]');
  const lossesOut = view.querySelector<HTMLElement>('[data-ttt-losses]');
  const newButton = view.querySelector<HTMLButtonElement>('[data-ttt-new]');
  if (!grid || !statusOut || !winsOut || !lossesOut || !newButton) {
    throw new Error('Doors98 Tic-Tac-Toe is missing a required control.');
  }

  let board: (Doors98TicTacToeMark | null)[] = Array(9).fill(null);
  let wins = 0;
  let losses = 0;
  let finished = false;
  let gameOpen = false;
  let paused = false;
  let computerPending = false;
  let computerTimer: number | undefined;
  let statusText = 'YOUR MOVE / You are X. The desk plays O.';
  let started = false;

  const stopComputerTimer = () => {
    if (computerTimer !== undefined) window.clearTimeout(computerTimer);
    computerTimer = undefined;
  };

  const render = () => {
    const fragment = document.createDocumentFragment();
    board.forEach((mark, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'd98-ttt-cell';
      if (mark) button.classList.add(mark === 'X' ? 'is-x' : 'is-o');
      button.dataset.tttCell = String(index);
      button.textContent = mark ?? '';
      button.setAttribute('aria-label', 'Cell ' + (index + 1) + (mark ? ', ' + mark : ', empty'));
      button.disabled = !gameOpen || paused || finished || Boolean(mark);
      fragment.append(button);
    });
    grid.replaceChildren(fragment);
    winsOut.textContent = String(wins);
    lossesOut.textContent = String(losses);
    statusOut.textContent = statusText;
    newButton.disabled = !gameOpen || paused;
  };

  const finishRound = () => {
    const winner = getDoors98TicTacToeWinner(board);
    if (winner === 'X') {
      wins += 1;
      finished = true;
      computerPending = false;
      statusText = 'YOU WIN / The desk is pretending not to mind.';
    } else if (winner === 'O') {
      losses += 1;
      finished = true;
      computerPending = false;
      statusText = 'THE DESK WINS THIS ROUND.';
    } else if (isDoors98TicTacToeDraw(board)) {
      finished = true;
      computerPending = false;
      statusText = 'A DRAW / Nobody admits it.';
    }
  };

  const scheduleComputerMove = () => {
    stopComputerTimer();
    if (!gameOpen || paused || !computerPending || finished) return;
    computerTimer = window.setTimeout(() => {
      computerTimer = undefined;
      if (!gameOpen || paused || !computerPending || finished) return;
      computerPending = false;
      const index = chooseDoors98TicTacToeComputerMove(board);
      if (index >= 0) board[index] = 'O';
      finishRound();
      if (!finished) statusText = 'YOUR MOVE / The desk has played O.';
      render();
    }, 260);
  };

  const newRound = () => {
    stopComputerTimer();
    board = Array(9).fill(null);
    finished = false;
    computerPending = false;
    statusText = 'YOUR MOVE / You are X. The desk plays O.';
    render();
  };

  const onGridClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-ttt-cell]');
    if (!button || !grid.contains(button) || !gameOpen || paused || finished) return;
    const index = Number(button.dataset.tttCell);
    if (!Number.isInteger(index) || index < 0 || index >= 9 || board[index] !== null) return;
    board[index] = 'X';
    finishRound();
    if (!finished) {
      computerPending = true;
      statusText = 'THE DESK IS CONSIDERING ITS OPTIONS…';
    }
    render();
    if (computerPending) scheduleComputerMove();
  };

  grid.addEventListener('click', onGridClick);
  newButton.addEventListener('click', newRound);

  return {
    async open() {
      gameOpen = true;
      paused = false;
      if (!started) {
        started = true;
        newRound();
      } else {
        render();
        if (computerPending) scheduleComputerMove();
      }
    },
    async close() {
      gameOpen = false;
      stopComputerTimer();
      render();
    },
    pause() {
      paused = true;
      stopComputerTimer();
      render();
    },
    resume() {
      paused = false;
      render();
      if (computerPending) scheduleComputerMove();
    },
    async save() {},
    async dispose() {
      gameOpen = false;
      stopComputerTimer();
      grid.removeEventListener('click', onGridClick);
      newButton.removeEventListener('click', newRound);
    },
  };
}
