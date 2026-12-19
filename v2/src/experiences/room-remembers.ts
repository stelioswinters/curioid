import type { ExperienceContext, ExperienceManifest, ExperienceModule, MountedExperience } from '../lib/app-contract.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';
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

interface LegacyBestRead {
  readonly rawValue: string | null;
  readonly best: number;
  readonly invalid: boolean;
}

function readLegacyBest(): LegacyBestRead {
  try {
    const values = readLegacyLocalStorageKeys(window.localStorage, [BEST_KEY]);
    const rawValue = values[0]?.value ?? null;
    const parsed = parseRoomRemembersLegacyBest(rawValue);
    return {
      rawValue,
      best: parsed ?? 0,
      invalid: rawValue !== null && parsed === null,
    };
  } catch {
    return { rawValue: null, best: 0, invalid: false };
  }
}

function legacyBestSnapshot(rawValue: string | null): JsonValue {
  return { key: BEST_KEY, rawValue };
}

function createRoomRemembersMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: ROOM_REMEMBERS_MANIFEST.storage.owner,
    sourceId: `localStorage:${BEST_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: RECORD_ID,
    transformId: 'room-remembers-best.v1-to-profile.v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('The Room Remembers legacy snapshot must be an exact key/value object.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (source.key !== BEST_KEY || (source.rawValue !== null && typeof source.rawValue !== 'string')) {
        throw new Error('The Room Remembers legacy snapshot does not match the declared source key.');
      }
      const best = parseRoomRemembersLegacyBest(source.rawValue as string | null);
      if (best === null || best < 1) {
        throw new Error('The Room Remembers legacy score is invalid or does not contain a score to import.');
      }
      return asJson({ ...createDefaultRoomRemembersWorkspace(best), migrationSource: BEST_KEY });
    },
    validate(destinationPayload: JsonValue): void {
      const validated = validateRoomRemembersWorkspace(destinationPayload);
      if (!validated || validated.best < 1 || validated.migrationSource !== BEST_KEY) {
        throw new Error('The Room Remembers migration did not produce a valid v1 workspace.');
      }
    },
  };
}

interface RoomRemembersGame extends MountedExperience {
  setBest(value: number): void;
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
): RoomRemembersGame {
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
  return {
    pause,
    resume,
    dispose,
    setBest(value: number): void {
      best = Number.isSafeInteger(value) ? Math.max(0, Math.min(1_000_000, value)) : 0;
      render();
    },
  };
}

export function createRoomRemembersModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const storageStatus = root.querySelector<HTMLElement>('[data-room-storage-status]');
      const recoveryPanel = root.querySelector<HTMLElement>('[data-room-recovery]');
      const recoveryMessage = root.querySelector<HTMLElement>('[data-room-recovery-message]');
      const recoveryButton = root.querySelector<HTMLButtonElement>('[data-room-recovery-download]');
      const migrationPanel = root.querySelector<HTMLElement>('[data-room-migration]');
      const migrationMessage = root.querySelector<HTMLElement>('[data-room-migration-message]');
      const migrationImportButton = root.querySelector<HTMLButtonElement>('[data-room-migration-import]');
      const migrationFreshButton = root.querySelector<HTMLButtonElement>('[data-room-migration-fresh]');
      const startButton = root.querySelector<HTMLButtonElement>('[data-room-action="start"]');
      const bestOutput = root.querySelector<HTMLElement>('[data-room-best]');
      if (!storageStatus || !recoveryPanel || !recoveryMessage || !recoveryButton ||
          !migrationPanel || !migrationMessage || !migrationImportButton || !migrationFreshButton ||
          !startButton || !bestOutput) {
        throw new Error('The Room Remembers recovery, migration and score controls are missing.');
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
      let migrationPending = false;
      let migrationPlan: OwnerMigrationPlan | null = null;
      let migrationPreview: OwnerMigrationPreview | null = null;
      let game: RoomRemembersGame | null = null;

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

      const saveMigrationSafetySnapshot = async (snapshot: OwnerMigrationSafetySnapshot): Promise<void> => {
        const id = `migration-safety-${snapshot.sourceSnapshotSha256.slice(0, 12)}-${snapshot.destinationPayloadSha256.slice(0, 12)}`;
        const json = JSON.parse(JSON.stringify(snapshot)) as JsonValue;
        const matchesSafetySnapshot = (value: JsonValue): boolean => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
          const saved = value as { [key: string]: JsonValue };
          return saved.format === snapshot.format &&
            saved.formatVersion === snapshot.formatVersion &&
            saved.ownerAppId === snapshot.ownerAppId &&
            saved.destinationNamespace === snapshot.destinationNamespace &&
            saved.destinationRecordId === snapshot.destinationRecordId &&
            saved.sourceSnapshotSha256 === snapshot.sourceSnapshotSha256 &&
            saved.destinationPayloadSha256 === snapshot.destinationPayloadSha256 &&
            JSON.stringify(saved.sourceSnapshot) === JSON.stringify(snapshot.sourceSnapshot) &&
            JSON.stringify(saved.previousDestinationRecord) === JSON.stringify(snapshot.previousDestinationRecord);
        };
        const inserted = await storage.compareAndPut(id, null, json);
        if (!inserted) {
          const existing = await storage.getRecord(id);
          if (!existing || !matchesSafetySnapshot(existing.payload)) {
            throw new Error('The Room Remembers safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack ||
            readBack.ownerAppId !== ROOM_REMEMBERS_MANIFEST.storage.owner ||
            readBack.namespace !== ROOM_REMEMBERS_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== ROOM_REMEMBERS_MANIFEST.storage.schemaVersion ||
            !matchesSafetySnapshot(readBack.payload)) {
          throw new Error('The Room Remembers safety snapshot failed owner/schema/payload read-back.');
        }
      };

      const finishProfileSelection = (nextRecord: StoredRecord, nextPayload: RoomRemembersWorkspace, message: string): void => {
        record = nextRecord;
        payload = nextPayload;
        savedRevision = revision;
        migrationPending = false;
        migrationPanel.hidden = true;
        startButton.disabled = false;
        migrationImportButton.disabled = false;
        migrationFreshButton.disabled = false;
        if (game) game.setBest(nextPayload.best);
        updateBest();
        setStorageStatus(message, 'good');
      };

      const importLegacyBest = async (): Promise<void> => {
        if (disposed || !migrationPending || !migrationPlan || !migrationPreview) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        setStorageStatus('Checking the original score and saving a recovery snapshot...', 'notice');
        try {
          const result = await executeOwnerMigration(migrationPlan, migrationPreview, {
            approved: true,
            readSourceSnapshot: async () => {
              const values = readLegacyLocalStorageKeys(window.localStorage, [BEST_KEY]);
              return legacyBestSnapshot(values[0]?.value ?? null);
            },
            persistSafetySnapshot: saveMigrationSafetySnapshot,
          });
          const loaded = validateRoomRemembersWorkspace(result.record.payload);
          if (!loaded) throw new Error('The imported Room Remembers profile failed its app-specific validator.');
          finishProfileSelection(
            result.record,
            loaded,
            'Previous best imported and verified. A same-owner rollback copy was saved; the original legacy key is unchanged.',
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown migration error.';
          const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
          if (stalePreview) {
            migrationImportButton.disabled = true;
            setStorageStatus('The old score or new profile changed after review. Reload this page to review the current data; nothing was overwritten.', 'bad');
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setStorageStatus('Import did not complete. The original score was left untouched. You can retry or start a fresh profile. ' + message, 'bad');
          }
          console.error('[CURIOID] The Room Remembers migration:', error);
        }
      };

      const startFreshProfile = async (): Promise<void> => {
        if (disposed || !migrationPending) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        try {
          const fresh = createDefaultRoomRemembersWorkspace();
          const created = await storage.compareAndPut(RECORD_ID, null, asJson(fresh));
          if (created) {
            finishProfileSelection(created, fresh, 'A fresh local Room Remembers profile is ready. The original legacy score remains untouched.');
            return;
          }
          const existing = await storage.getRecord(RECORD_ID);
          const loaded = existing ? validateRoomRemembersWorkspace(existing.payload) : null;
          if (existing && loaded) {
            finishProfileSelection(existing, loaded, 'A profile created in another tab was preserved and loaded.');
          } else {
            setReadOnly('The Room Remembers profile could not safely create a fresh record. Existing data was not overwritten.', existing ? JSON.stringify(existing.payload) : null);
          }
        } catch (error) {
          migrationImportButton.disabled = false;
          migrationFreshButton.disabled = false;
          setStorageStatus('A fresh profile could not be created. Your previous score remains untouched. ' + (error instanceof Error ? error.message : 'Unknown storage error.'), 'bad');
        }
      };

      const recoveryImportClick = (): void => { void importLegacyBest(); };
      const migrationFreshClick = (): void => { void startFreshProfile(); };
      recoveryButton.addEventListener('click', recoveryClick);
      migrationImportButton.addEventListener('click', recoveryImportClick);
      migrationFreshButton.addEventListener('click', migrationFreshClick);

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
          if (!legacy.invalid && legacy.best > 0) {
            migrationPlan = createRoomRemembersMigrationPlan(storage);
            migrationPreview = await previewOwnerMigration(migrationPlan, legacyBestSnapshot(legacy.rawValue));
            if (migrationPreview.destinationSnapshot) {
              const concurrentProfile = validateRoomRemembersWorkspace(migrationPreview.destinationSnapshot.payload);
              if (concurrentProfile) {
                record = migrationPreview.destinationSnapshot;
                payload = concurrentProfile;
                savedRevision = revision;
                migrationPlan = null;
                migrationPreview = null;
                setStorageStatus('A profile created in another tab was preserved and loaded. The previous score remains untouched.', 'good');
              } else {
                setReadOnly(
                  'Another tab created a Room Remembers profile while this page was opening. It was not overwritten. Export a recovery copy before replacing anything.',
                  JSON.stringify(migrationPreview.destinationSnapshot.payload),
                );
              }
            } else {
              migrationPending = true;
              startButton.disabled = true;
              migrationMessage.textContent = `A previous best round of ${legacy.best} was found. Choose whether to import it into this workspace or start fresh. The original score will not be changed, and an owner-scoped rollback copy will be saved before import.`;
              migrationPanel.hidden = false;
              setStorageStatus('Previous best found. Review the import choice before starting a new run.', 'notice');
            }
          } else {
            payload = createDefaultRoomRemembersWorkspace();
            const created = await storage.compareAndPut(RECORD_ID, null, asJson(payload));
            if (created) {
              record = created;
              savedRevision = revision;
              setStorageStatus(legacy.invalid
                ? 'A new local record is ready. The invalid legacy score was left untouched.'
                : 'A new local Room Remembers record is ready.', 'good');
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
        if (readOnly || migrationPending) return;
        payload = updateRoomRemembersWorkspace(payload, event, round, mistakes);
        updateBest();
        scheduleSave();
      };

      game = createRoomRemembersGame(root, {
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
        migrationImportButton.removeEventListener('click', recoveryImportClick);
        migrationFreshButton.removeEventListener('click', migrationFreshClick);
        game?.dispose();
      };
      if (context.signal.aborted) {
        dispose();
        return { dispose };
      }
      context.registerCleanup(dispose, 'Room Remembers timers and room controls');
      context.signal.addEventListener('abort', dispose, { once: true });
      return {
        pause: () => game?.pause?.(),
        resume: () => game?.resume?.(),
        save: () => save(),
        dispose,
      };
    },
  };
}
