import type { ExperienceContext, ExperienceManifest, ExperienceModule, MountedExperience } from '../lib/app-contract.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import {
  advanceRoomRemembersRound,
  createDefaultRoomRemembersWorkspace,
  createRoomRemembersRun,
  masterRoomRemembersBuilding,
  parseRoomRemembersLegacyBest,
  replayRoomRemembersSequence,
  startRoomRemembersRun,
  submitRoomRemembersAnswer,
  updateRoomRemembersWorkspace,
  validateRoomRemembersWorkspace,
  type RoomRemembersEvent,
  type RoomRemembersWorkspace,
} from './room-remembers-core.ts';

export const ROOM_REMEMBERS_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'room-remembers',
  title: 'The Room Remembers',
  summary: 'A strange building flashes a growing sequence of rooms. Remember the route, survive three mistakes and reach each new floor.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'games',
  entry: 'room-remembers',
  routeAliases: ['room-remembers', 'original.html#curioid=room-remembers'],
  capabilities: ['storage'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'room-remembers',
    namespace: 'room-remembers/workspace',
    schemaVersion: 1,
    migrationIds: ['room-remembers-best-v1'],
    legacySources: [{
      kind: 'local-storage',
      name: 'curioid-room-remembers-best',
      access: 'read-only',
      notes: 'Legacy best round. Read only; never overwritten or deleted.',
    }] as const,
  },
  nestedModeIds: [] as const,
});

const RECORD_ID = 'profile';
const BEST_KEY = 'curioid-room-remembers-best';

function asJson(value: RoomRemembersWorkspace): JsonValue {
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}

function downloadRecovery(raw: string): void {
  const blob = new Blob([raw], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'the-room-remembers-recovery.json';
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function readLegacyBest(): { readonly best: number; readonly invalid: boolean } {
  try {
    const values = readLegacyLocalStorageKeys(window.localStorage, [BEST_KEY]);
    const parsed = parseRoomRemembersLegacyBest(values[0]?.value ?? null);
    return parsed === null ? { best: 0, invalid: true } : { best: parsed, invalid: false };
  } catch {
    return { best: 0, invalid: false };
  }
}

interface GameCallbacks {
  onRunStart(): void;
  onRoundComplete(round: number): void;
  onMistake(count: number): void;
  onRunFinish(round: number): void;
}

function createRoomRemembersGame(
  root: HTMLElement,
  callbacks: GameCallbacks,
  initialTarget = 20,
  initialBest = 0,
): MountedExperience {
  const need = <T extends HTMLElement>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error('The Room Remembers is missing ' + selector + '.');
    return element;
  };
  const grid = need<HTMLElement>('[data-room-grid]');
  const tiles = [...grid.querySelectorAll<HTMLButtonElement>('[data-room-tile]')];
  const status = need<HTMLElement>('[data-room-status]');
  const roundOutput = need<HTMLElement>('[data-room-round]');
  const bestOutput = need<HTMLElement>('[data-room-best]');
  const livesOutput = need<HTMLElement>('[data-room-lives]');
  const startButton = need<HTMLButtonElement>('[data-room-action="start"]');
  const replayButton = need<HTMLButtonElement>('[data-room-action="replay"]');
  const resetButton = need<HTMLButtonElement>('[data-room-action="reset"]');
  if (tiles.length !== 16) throw new Error('The Room Remembers needs exactly sixteen rooms.');

  const cleanup: Array<() => void> = [];
  const timers = new Set<number>();
  let run = createRoomRemembersRun(initialTarget);
  let hostPaused = false;
  let disposed = false;
  let best = Math.max(0, initialBest);

  const setStatus = (message: string): void => { status.textContent = message; };

  function clearTimers(): void {
    for (const timer of timers) window.clearTimeout(timer);
    timers.clear();
  }

  function later(action: () => void, delay: number): void {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!disposed && !hostPaused && !document.hidden) action();
    }, delay);
    timers.add(timer);
  }

  function render(): void {
    const phase = hostPaused || document.hidden ? 'paused' : run.phase;
    root.dataset.roomRemembersState = phase;
    grid.dataset.sequenceLength = String(run.sequence.length);
    grid.dataset.inputProgress = String(run.inputIndex);
    roundOutput.textContent = phase === 'mastered'
      ? 'BUILDING MASTERED'
      : 'ROUND ' + run.round + ' / ' + run.targetRound;
    livesOutput.textContent = String(run.lives);
    bestOutput.textContent = String(best);
    replayButton.disabled = !['showing', 'input', 'replaying'].includes(run.phase);
    const startLabel = phase === 'mastered' ? 'Begin next building' : (phase === 'game-over' ? 'Try another building' : 'Start / restart');
    startButton.textContent = startLabel;
    startButton.setAttribute('aria-label', startLabel);
    grid.setAttribute('aria-busy', String(run.phase === 'showing' || run.phase === 'replaying'));
  }

  function flashSequence(): void {
    clearTimers();
    run = replayRoomRemembersSequence(run);
    render();
    setStatus('WATCH THE ROOMS');
    let position = 0;
    let previous: HTMLButtonElement | undefined;
    const step = (): void => {
      previous?.classList.remove('is-lit');
      previous = undefined;
      if (position >= run.sequence.length) {
        run = { ...run, phase: 'input', inputIndex: 0 };
        render();
        setStatus('YOUR TURN. REPEAT THE ORDER.');
        return;
      }
      const room = run.sequence[position];
      if (room === undefined || room < 0 || room >= tiles.length) {
        setStatus('The room plan is damaged. Start a new building to continue.');
        run = { ...run, phase: 'game-over' };
        render();
        return;
      }
      const tile = tiles[room];
      if (!tile) {
        setStatus('The room plan is damaged. Start a new building to continue.');
        run = { ...run, phase: 'game-over' };
        render();
        return;
      }
      tile.classList.add('is-lit');
      previous = tile;
      position += 1;
      later(step, position === 1 ? 420 : 500);
    };
    later(step, 340);
  }

  function randomRoom(): number {
    return Math.floor(Math.random() * 16);
  }

  function begin(): void {
    clearTimers();
    for (const tile of tiles) tile.classList.remove('is-lit', 'is-pressed', 'is-wrong');
    const target = run.targetRound;
    run = startRoomRemembersRun(createRoomRemembersRun(target), randomRoom());
    callbacks.onRunStart();
    render();
    flashSequence();
  }

  function markBest(round: number): void {
    best = Math.max(best, round);
    bestOutput.textContent = String(best);
  }

  function advance(): void {
    if (run.round >= run.targetRound) {
      const completedRound = run.round;
      run = masterRoomRemembersBuilding(run);
      markBest(completedRound);
      render();
      setStatus('BUILDING MASTERED AT ROUND ' + completedRound + '. The next building adds five rooms to the target.');
      return;
    }
    run = advanceRoomRemembersRound(run, randomRoom());
    render();
    flashSequence();
  }

  function pressRoom(index: number): void {
    if (disposed || hostPaused || document.hidden || run.phase !== 'input') return;
    const tile = tiles[index];
    if (!tile) return;
    tile.classList.add('is-pressed');
    later(() => tile.classList.remove('is-pressed'), 120);
    const answer = submitRoomRemembersAnswer(run, index);
    if (answer.result === 'ignored') return;
    run = answer.run;
    if (answer.result === 'mistake' || answer.result === 'game-over') {
      tile.classList.add('is-wrong');
      later(() => tile.classList.remove('is-wrong'), 300);
      callbacks.onMistake(1);
      setStatus(answer.result === 'game-over'
        ? 'BUILDING CLOSED AT ROUND ' + run.round + '. Your best route remains saved.'
        : 'THE ROOM CHANGED ITS MIND. Watch the route again.');
      render();
      if (answer.result === 'game-over') {
        callbacks.onRunFinish(run.round);
        return;
      }
      later(flashSequence, 640);
      return;
    }
    if (answer.result === 'round-complete') {
      callbacks.onRoundComplete(run.round);
      markBest(run.round);
      setStatus('THAT IS CORRECT. FOR NOW.');
      render();
      later(advance, 760);
      return;
    }
    setStatus('ROOM ' + run.inputIndex + ' OF ' + run.sequence.length + '. Keep the order.');
    render();
  }

  function reset(): void {
    clearTimers();
    for (const tile of tiles) tile.classList.remove('is-lit', 'is-pressed', 'is-wrong');
    run = createRoomRemembersRun(run.targetRound);
    render();
    setStatus('WAITING FOR THE FIRST ROOM');
  }

  const handlers = tiles.map((tile, index) => {
    const handler = () => pressRoom(index);
    tile.addEventListener('click', handler);
    return () => tile.removeEventListener('click', handler);
  });
  const startHandler = () => begin();
  const replayHandler = () => {
    if (!['showing', 'input', 'replaying'].includes(run.phase)) return;
    flashSequence();
  };
  const resetHandler = () => reset();
  startButton.addEventListener('click', startHandler);
  replayButton.addEventListener('click', replayHandler);
  resetButton.addEventListener('click', resetHandler);
  cleanup.push(...handlers);
  cleanup.push(() => startButton.removeEventListener('click', startHandler));
  cleanup.push(() => replayButton.removeEventListener('click', replayHandler));
  cleanup.push(() => resetButton.removeEventListener('click', resetHandler));

  function pause(): void {
    if (hostPaused) return;
    hostPaused = true;
    const shouldReplay = run.phase === 'showing' || run.phase === 'replaying';
    clearTimers();
    for (const tile of tiles) tile.classList.remove('is-lit', 'is-pressed', 'is-wrong');
    if (shouldReplay) run = { ...run, phase: 'replaying', inputIndex: 0 };
    render();
  }

  function resume(): void {
    if (!hostPaused) return;
    hostPaused = false;
    render();
    if (run.phase === 'replaying') flashSequence();
    else if (run.phase === 'round-complete') later(advance, 180);
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    clearTimers();
    cleanup.splice(0).reverse().forEach(fn => fn());
    for (const tile of tiles) tile.classList.remove('is-lit', 'is-pressed', 'is-wrong');
  }

  render();
  setStatus('WAITING FOR THE FIRST ROOM');
  return { pause, resume, dispose };
}

export function createRoomRemembersModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const storageStatus = root.querySelector<HTMLElement>('[data-room-storage-status]');
      const recoveryPanel = root.querySelector<HTMLElement>('[data-room-recovery]');
      const recoveryMessage = root.querySelector<HTMLElement>('[data-room-recovery-message]');
      const recoveryButton = root.querySelector<HTMLButtonElement>('[data-room-recovery-download]');
      const bestOutput = root.querySelector<HTMLElement>('[data-room-best]');
      if (!storageStatus || !recoveryPanel || !recoveryMessage || !recoveryButton || !bestOutput) {
        throw new Error('The Room Remembers recovery and score controls are missing.');
      }

      let payload = createDefaultRoomRemembersWorkspace();
      let record: StoredRecord | null = null;
      let readOnly = false;
      let recoveryRaw: string | null = null;
      let revision = 0;
      let savedRevision = 0;
      let saveTimer: number | null = null;
      let queue: Promise<void> = Promise.resolve();
      let disposed = false;

      const setStorageStatus = (message: string, tone: 'good' | 'bad' | 'notice' = 'notice'): void => {
        storageStatus.textContent = message;
        storageStatus.dataset.tone = tone;
      };
      const recoveryEnvelope = (raw: string): string => JSON.stringify({
        format: 'curioid-room-remembers-recovery',
        version: 1,
        ownerAppId: ROOM_REMEMBERS_MANIFEST.storage.owner,
        namespace: ROOM_REMEMBERS_MANIFEST.storage.namespace,
        record: raw,
      }, null, 2);
      const setReadOnly = (message: string, raw: string | null): void => {
        readOnly = true;
        recoveryRaw = raw === null ? null : recoveryEnvelope(raw);
        recoveryPanel.hidden = false;
        recoveryMessage.textContent = message;
        recoveryButton.disabled = recoveryRaw === null;
        root.dataset.roomReadOnly = 'true';
        setStorageStatus(message, 'bad');
      };
      const updateBest = (): void => { bestOutput.textContent = String(payload.best); };
      const scheduleSave = (delay = 260): void => {
        revision += 1;
        if (saveTimer !== null) window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
          saveTimer = null;
          void save();
        }, delay);
      };
      const recoveryClick = (): void => {
        if (recoveryRaw !== null) downloadRecovery(recoveryRaw);
      };
      recoveryButton.addEventListener('click', recoveryClick);

      try {
        record = await storage.getRecord(RECORD_ID);
        if (record) {
          const loaded = validateRoomRemembersWorkspace(record.payload);
          if (!loaded) {
            setReadOnly('The saved Room Remembers profile is invalid. The game remains playable, but this record will not be overwritten. Export a recovery copy before replacing anything.', JSON.stringify(record.payload));
          } else {
            payload = loaded;
            setStorageStatus('Your Room Remembers record is ready on this device.', 'good');
          }
        } else {
          const legacy = readLegacyBest();
          payload = createDefaultRoomRemembersWorkspace(legacy.best);
          if (legacy.best > 0) payload = { ...payload, migrationSource: BEST_KEY };
          const created = await storage.compareAndPut(RECORD_ID, null, asJson(payload));
          if (created) {
            record = created;
            savedRevision = revision;
            setStorageStatus(legacy.invalid
              ? 'A new local record is ready. The invalid legacy score was left untouched.'
              : (legacy.best > 0
                ? 'Your previous best round was copied into the new local record. The original remains untouched.'
                : 'A new local Room Remembers record is ready.'), 'good');
          } else {
            record = await storage.getRecord(RECORD_ID);
            const other = record ? validateRoomRemembersWorkspace(record.payload) : null;
            if (other) {
              payload = other;
              savedRevision = revision;
              setStorageStatus('A record created in another tab was preserved and loaded.', 'good');
            } else {
              setReadOnly('The Room Remembers profile could not safely initialise. No existing data was changed.', record ? JSON.stringify(record.payload) : null);
            }
          }
        }
      } catch (error) {
        setReadOnly('Local storage is unavailable. The game remains playable, but progress cannot be saved in this session.', JSON.stringify(payload));
        console.error('[CURIOID] Room Remembers storage:', error);
      }
      updateBest();

      async function persistSnapshot(): Promise<void> {
        if (disposed || readOnly || revision <= savedRevision) return;
        const snapshot = asJson(payload);
        const snapshotRevision = revision;
        const saved = await storage.compareAndPut(RECORD_ID, record?.updatedAt ?? null, snapshot);
        if (!saved) {
          const latest = await storage.getRecord(RECORD_ID).catch(() => null);
          setReadOnly('Your Room Remembers record changed in another tab. The newer record is preserved and this copy is read-only.', latest ? JSON.stringify(latest.payload) : JSON.stringify(snapshot));
          return;
        }
        record = saved;
        savedRevision = snapshotRevision;
        if (revision !== savedRevision) scheduleSave(80);
        else setStorageStatus('Progress saved on this device.', 'good');
      }

      async function save(): Promise<void> {
        if (saveTimer !== null) {
          window.clearTimeout(saveTimer);
          saveTimer = null;
        }
        const task = queue.then(() => persistSnapshot());
        queue = task.catch(error => {
          setReadOnly('The Room Remembers could not save this session. The last confirmed record was not replaced. Export a recovery copy before continuing.', JSON.stringify(payload));
          console.error('[CURIOID] Room Remembers save:', error);
        });
        await queue;
      }

      const mutate = (event: RoomRemembersEvent, round = 0, mistakes = 0): void => {
        if (readOnly) return;
        payload = updateRoomRemembersWorkspace(payload, event, round, mistakes);
        updateBest();
        scheduleSave();
      };

      const game = createRoomRemembersGame(root, {
        onRunStart: () => mutate('run-start'),
        onRoundComplete: round => {
          mutate('round-complete', round);
          void save();
        },
        onMistake: count => mutate('mistake', 0, count),
        onRunFinish: round => {
          mutate('run-finish', round);
          void save();
        },
      }, createRoomRemembersRun().targetRound, payload.best);

      const dispose = (): void => {
        if (disposed) return;
        disposed = true;
        if (saveTimer !== null) {
          window.clearTimeout(saveTimer);
          saveTimer = null;
        }
        recoveryButton.removeEventListener('click', recoveryClick);
        game.dispose();
      };
      if (context.signal.aborted) {
        dispose();
        return { dispose };
      }
      context.registerCleanup(dispose, 'Room Remembers timers and room controls');
      context.signal.addEventListener('abort', dispose, { once: true });
      return {
        pause: () => game.pause?.(),
        resume: () => game.resume?.(),
        save: () => save(),
        dispose,
      };
    },
  };
}
