import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';

export const DOORS98_MEMORY_MATCH_RECORD_ID = 'native-memory-match-best';
export const DOORS98_WINDOW_PAIRS_RECORD_ID = 'native-window-pairs-best';
export const DOORS98_MEMORY_MATCH_RECORD_FORMAT = 'curioid-doors98-memory-match-best';
export const DOORS98_MEMORY_MATCH_FACES = Object.freeze(['⌂', '◷', '⚿', '▱', '◈', '▦', '⌁', '◉']);

export function shuffleDoors98MemoryMatchDeck(random: () => number = Math.random): string[] {
  const deck = [...DOORS98_MEMORY_MATCH_FACES, ...DOORS98_MEMORY_MATCH_FACES];
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const sample = random();
    const normalized = Number.isFinite(sample) ? Math.min(0.999999999, Math.max(0, sample)) : 0;
    const target = Math.floor(normalized * (index + 1));
    [deck[index], deck[target]] = [deck[target]!, deck[index]!];
  }
  return deck;
}

export function parseDoors98MemoryMatchBest(value: unknown): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.format !== DOORS98_MEMORY_MATCH_RECORD_FORMAT || record.version !== 1 ||
      !Number.isSafeInteger(record.bestMoves) || (record.bestMoves as number) < 1 ||
      (record.bestMoves as number) > 10000) return null;
  return record.bestMoves as number;
}

export interface Doors98MemoryMatchGame {
  open(): Promise<void>;
  close(): Promise<void>;
  pause(): void;
  resume(): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98MemoryMatchGame(
  view: HTMLElement,
  storage: AppStorage,
  recordId: string = DOORS98_MEMORY_MATCH_RECORD_ID,
): Doors98MemoryMatchGame {
  const grid = view.querySelector<HTMLElement>('[data-memory-grid]');
  const movesOut = view.querySelector<HTMLElement>('[data-memory-moves]');
  const pairsOut = view.querySelector<HTMLElement>('[data-memory-pairs]');
  const bestOut = view.querySelector<HTMLElement>('[data-memory-best]');
  const statusOut = view.querySelector<HTMLElement>('[data-memory-status]');
  const newButton = view.querySelector<HTMLButtonElement>('[data-memory-new]');
  if (!grid || !movesOut || !pairsOut || !bestOut || !statusOut || !newButton) {
    throw new Error('Doors98 Memory Match is missing a required control.');
  }

  let deck: string[] = [];
  let revealed: number[] = [];
  let matched = new Set<number>();
  let moves = 0;
  let bestMoves: number | null = null;
  let record: StoredRecord | null = null;
  let readOnly = false;
  let gameOpen = false;
  let lifecyclePaused = false;
  let inputLocked = false;
  let mismatchPending = false;
  let mismatchTimer: number | undefined;
  let statusText = 'Loading saved best result…';
  let saveQueue: Promise<void> = Promise.resolve();

  const render = () => {
    const fragment = document.createDocumentFragment();
    deck.forEach((face, index) => {
      const shown = revealed.includes(index) || matched.has(index);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'd98-memory-card';
      button.classList.toggle('is-revealed', shown);
      button.classList.toggle('is-matched', matched.has(index));
      button.dataset.memoryCard = String(index);
      button.dataset.memoryFace = face;
      button.setAttribute('aria-label', shown ? 'Key ' + face : 'Hidden key');
      button.disabled = shown || inputLocked || lifecyclePaused || !gameOpen;
      button.textContent = shown ? face : '?';
      fragment.append(button);
    });
    grid.replaceChildren(fragment);
    movesOut.textContent = String(moves);
    pairsOut.textContent = (matched.size / 2) + ' / 8';
    bestOut.textContent = bestMoves === null ? '—' : String(bestMoves);
    statusOut.textContent = statusText;
    newButton.disabled = !gameOpen || lifecyclePaused;
  };
  const setStatus = (message: string) => { statusText = message; render(); };
  const clearMismatchTimer = () => {
    if (mismatchTimer !== undefined) window.clearTimeout(mismatchTimer);
    mismatchTimer = undefined;
  };
  const hideUnmatchedCards = () => {
    clearMismatchTimer();
    revealed = [];
    mismatchPending = false;
    inputLocked = false;
    setStatus('YOUR TURN / Find the remaining matching keys.');
  };
  const scheduleMismatchHide = () => {
    clearMismatchTimer();
    mismatchTimer = window.setTimeout(hideUnmatchedCards, 760);
  };

  const loading = (async () => {
    try {
      record = await storage.getRecord(recordId);
      if (record) {
        bestMoves = parseDoors98MemoryMatchBest(record.payload);
        if (bestMoves === null) {
          readOnly = true;
          statusText = 'BEST RESULT READ-ONLY / The malformed saved record was preserved.';
        } else statusText = 'BEST RESULT LOADED FROM THIS DOORS98 PROFILE.';
      }
    } catch (error) {
      readOnly = true;
      statusText = 'BEST RESULT COULD NOT BE VERIFIED / ' + String(error).slice(0, 110);
    }
    render();
  })();

  const saveBest = (nextBest: number) => {
    if (bestMoves !== null && nextBest >= bestMoves) return;
    bestMoves = nextBest;
    render();
    if (readOnly) {
      setStatus('NEW BEST / The saved record is read-only and was left untouched.');
      return;
    }
    const payload = {
      format: DOORS98_MEMORY_MATCH_RECORD_FORMAT,
      version: 1,
      bestMoves: nextBest,
    } as JsonValue;
    saveQueue = saveQueue.then(async () => {
      const saved = await storage.compareAndPut(
        recordId,
        record?.updatedAt ?? null,
        payload,
      );
      if (!saved) {
        readOnly = true;
        setStatus('BEST RESULT SAVE STOPPED / A newer record in another tab was preserved.');
        return;
      }
      record = saved;
      const verified = await storage.getRecord(recordId);
      if (!verified || verified.updatedAt !== saved.updatedAt || parseDoors98MemoryMatchBest(verified.payload) !== nextBest) {
        throw new Error('Best result read-back did not match.');
      }
      record = verified;
      setStatus('NEW BEST SAVED AND VERIFIED IN THIS BROWSER.');
    }).catch(error => {
      readOnly = true;
      setStatus('BEST RESULT SAVE FAILED / ' + String(error).slice(0, 120) + '. The game can continue.');
    });
  };

  const startNewGame = () => {
    if (!gameOpen || lifecyclePaused) return;
    clearMismatchTimer();
    mismatchPending = false;
    deck = shuffleDoors98MemoryMatchDeck();
    revealed = [];
    matched = new Set<number>();
    moves = 0;
    inputLocked = false;
    setStatus('CABINET SHUFFLED / Find all eight pairs.');
  };

  const onGridClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-memory-card]');
    if (!button || !grid.contains(button) || !gameOpen || lifecyclePaused || inputLocked) return;
    const index = Number(button.dataset.memoryCard);
    if (!Number.isInteger(index) || index < 0 || index >= deck.length ||
        revealed.includes(index) || matched.has(index)) return;

    revealed.push(index);
    render();
    if (revealed.length < 2) return;
    moves += 1;
    const [first, second] = revealed;
    if (first === undefined || second === undefined) return;
    if (deck[first] === deck[second]) {
      matched.add(first);
      matched.add(second);
      revealed = [];
      if (matched.size === deck.length) {
        setStatus('EVERY KEY HAS A PARTNER / Cabinet complete in ' + moves + ' moves.');
        saveBest(moves);
      } else setStatus('PAIR FOUND / ' + (matched.size / 2) + ' of 8 keys matched.');
      render();
    } else {
      inputLocked = true;
      mismatchPending = true;
      setStatus('NOT A PAIR / The two keys will turn over shortly.');
      if (!lifecyclePaused) scheduleMismatchHide();
    }
  };

  const onNewGame = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-memory-new]') && view.contains(target.closest('[data-memory-new]')!)) startNewGame();
  };
  grid.addEventListener('click', onGridClick);
  view.addEventListener('click', onNewGame);

  return {
    async open() { await loading; gameOpen = true; lifecyclePaused = false; startNewGame(); },
    async close() {
      gameOpen = false;
      clearMismatchTimer();
      mismatchPending = false;
      inputLocked = false;
      await loading;
      await saveQueue;
      setStatus('GAME CLOSED / BEST RESULT AND PROFILE DATA ARE PRESERVED.');
    },
    pause() {
      lifecyclePaused = true;
      if (mismatchPending) clearMismatchTimer();
      render();
    },
    resume() {
      lifecyclePaused = false;
      render();
      if (mismatchPending) scheduleMismatchHide();
    },
    async save() { await loading; await saveQueue; },
    async dispose() {
      gameOpen = false;
      clearMismatchTimer();
      grid.removeEventListener('click', onGridClick);
      view.removeEventListener('click', onNewGame);
      await loading;
      await saveQueue;
    },
  };
}
