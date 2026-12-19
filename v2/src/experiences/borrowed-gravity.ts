import type { ExperienceContext, ExperienceManifest, ExperienceModule, MountedExperience } from '../lib/app-contract.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import { applyBorrowedGravityScannerHit, collectBorrowedGravityFragment, createBorrowedGravityRun, createDefaultBorrowedGravityWorkspace, isBorrowedGravityComplete, parseBorrowedGravityLegacyBest, updateBorrowedGravityWorkspace, validateBorrowedGravityWorkspace, type BorrowedGravityWorkspace } from './borrowed-gravity-core.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';

export const BORROWED_GRAVITY_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'borrowed-gravity',
  title: 'Borrowed Gravity',
  summary: 'Collect five signal fragments, turn gravity and outrun the moving scanner.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'games',
  entry: 'borrowed-gravity',
  routeAliases: ['borrowed-gravity', 'original.html#curioid=borrowed-gravity'],
  capabilities: ['storage', 'graphics'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'borrowed-gravity',
    namespace: 'borrowed-gravity/workspace',
    schemaVersion: 1,
    migrationIds: ['borrowed-gravity-best-v1'],
    legacySources: [{
      kind: 'local-storage',
      name: 'curioid-borrowed-gravity-best',
      access: 'read-only',
      notes: 'Legacy best-fragment score. Read only; never overwritten or deleted.',
    }] as const,
  },
  nestedModeIds: [] as const,
});

const RECORD_ID = 'profile';
const BEST_KEY = 'curioid-borrowed-gravity-best';

function asJson(value: BorrowedGravityWorkspace): JsonValue {
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}

function downloadRecovery(raw: string): void {
  const blob = new Blob([raw], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'borrowed-gravity-recovery.json';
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
    const parsed = parseBorrowedGravityLegacyBest(rawValue);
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

function createBorrowedGravityMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: BORROWED_GRAVITY_MANIFEST.storage.owner,
    sourceId: `localStorage:${BEST_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: RECORD_ID,
    transformId: 'borrowed-gravity-best.v1-to-profile.v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('The Borrowed Gravity legacy snapshot must be an exact key/value object.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (source.key !== BEST_KEY || (source.rawValue !== null && typeof source.rawValue !== 'string')) {
        throw new Error('The Borrowed Gravity legacy snapshot does not match the declared source key.');
      }
      const best = parseBorrowedGravityLegacyBest(source.rawValue as string | null);
      if (best === null || best < 1) {
        throw new Error('The Borrowed Gravity legacy score is invalid or does not contain a score to import.');
      }
      return asJson({ ...createDefaultBorrowedGravityWorkspace(best), migrationSource: BEST_KEY });
    },
    validate(destinationPayload: JsonValue): void {
      const validated = validateBorrowedGravityWorkspace(destinationPayload);
      if (!validated || validated.best < 1 || validated.migrationSource !== BEST_KEY) {
        throw new Error('The Borrowed Gravity migration did not produce a valid v1 workspace.');
      }
    },
  };
}

interface GameCallbacks {
  onRunStart(): void;
  onScannerHit(): void;
  onWin(score: number): void;
}

function createBorrowedGravityGame(root: HTMLElement, callbacks: GameCallbacks): MountedExperience {
  const need = <T extends HTMLElement>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error('Borrowed Gravity is missing ' + selector + '.');
    return element;
  };
  const canvas = need<HTMLCanvasElement>('[data-borrowed-canvas]');
  const status = need<HTMLElement>('[data-borrowed-status]');
  const scoreOutput = need<HTMLElement>('[data-borrowed-score]');
  const startButton = need<HTMLButtonElement>('[data-borrowed-action="start"]');
  const flipButton = need<HTMLButtonElement>('[data-borrowed-action="flip"]');
  const pauseButton = need<HTMLButtonElement>('[data-borrowed-action="pause"]');
  const leftButton = need<HTMLButtonElement>('[data-borrowed-action="left"]');
  const rightButton = need<HTMLButtonElement>('[data-borrowed-action="right"]');
  const drawingContext = canvas.getContext('2d', { alpha: false });
  if (!drawingContext) throw new Error('Borrowed Gravity could not create its canvas ctx.');
  const ctx: CanvasRenderingContext2D = drawingContext;

  const width = 900;
  const height = 500;
  const keys = { left: false, right: false };
  const cleanup: Array<() => void> = [];
  let run = createBorrowedGravityRun();
  let player = { x: 54, y: 430, vy: 0, radius: 13 };
  let gravity = 1;
  let running = false;
  let manualPaused = false;
  let hostPaused = false;
  let disposed = false;
  let won = false;
  let elapsed = 0;
  let lastFrameAt = 0;
  let lastScannerHitAt = -10;
  let frameId = 0;
  let resizeObserver: ResizeObserver | null = null;

  const setStatus = (message: string): void => { status.textContent = message; };
  const currentScore = (): number => run.collected.length;
  const isPaused = (): boolean => manualPaused || hostPaused || document.hidden;

  function setGameState(): void {
    root.dataset.borrowedState = won ? 'won' : (running ? (isPaused() ? 'paused' : 'running') : 'idle');
    canvas.dataset.playerX = String(Math.round(player.x));
    canvas.dataset.fragmentsRemaining = String(run.fragments.length);
    canvas.dataset.gravity = gravity > 0 ? 'floor' : 'ceiling';
    canvas.dataset.scannerHits = String(run.scannerHits);
    scoreOutput.textContent = currentScore() + ' / 5';
    pauseButton.textContent = manualPaused ? 'Resume run' : 'Pause run';
    pauseButton.setAttribute('aria-pressed', String(manualPaused));
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(1, Math.min(1.75, window.devicePixelRatio || 1));
    const backingWidth = Math.max(1, Math.round(width * ratio));
    const backingHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    canvas.dataset.renderWidth = String(Math.round(rect.width));
  }

  function scannerPosition(time: number): { x: number; y: number } {
    return {
      x: (time * 92) % (width + 80) - 40,
      y: height * 0.5 + Math.sin(time * 1.2) * height * 0.08,
    };
  }

  function draw(): void {
    ctx.fillStyle = '#10151c';
    ctx.fillRect(0, 0, width, height);
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#1c2533');
    gradient.addColorStop(1, '#12151d');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(214,255,105,.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = 0; y < height; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }

    ctx.fillStyle = '#313c48';
    ctx.fillRect(0, 14, width, 18);
    ctx.fillRect(0, height - 32, width, 18);
    ctx.fillStyle = '#d6ff69';
    ctx.fillRect(width - 57, height * 0.34, 11, height * 0.32);
    ctx.fillStyle = 'rgba(214,255,105,.1)';
    ctx.fillRect(width - 70, height * 0.34, 32, height * 0.32);

    const scanner = scannerPosition(elapsed);
    ctx.fillStyle = 'rgba(255,156,186,.18)';
    ctx.fillRect(0, scanner.y - 3, width, 6);
    ctx.fillStyle = 'rgba(255,156,186,.8)';
    ctx.fillRect(scanner.x - 40, scanner.y - 7, 80, 14);

    for (const fragment of run.fragments) {
      ctx.fillStyle = '#d6ff69';
      ctx.shadowColor = '#d6ff69';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(fragment.x, fragment.y, 7 + Math.sin(elapsed * 3 + fragment.x) * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.fillStyle = gravity > 0 ? '#85e6da' : '#baa7ff';
    ctx.beginPath(); ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f4f0e8'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#11151b';
    ctx.beginPath(); ctx.arc(player.x + 4, player.y - 2, 3, 0, Math.PI * 2); ctx.fill();

    if (!running || isPaused()) {
      ctx.fillStyle = 'rgba(5,8,13,.58)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#e8e7e1';
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px system-ui';
      ctx.fillText(won ? 'DOOR OPEN' : (running ? 'RUN PAUSED' : 'BORROWED GRAVITY'), width / 2, height / 2 - 10);
      ctx.fillStyle = '#a7a4b0';
      ctx.font = '12px monospace';
      ctx.fillText(won ? 'The courier is gone.' : (running ? 'Resume when ready' : 'Press Start / restart run'), width / 2, height / 2 + 18);
      ctx.textAlign = 'left';
    }
  }

  function render(): void {
    setGameState();
    draw();
  }

  function cancelFrame(): void {
    if (frameId) window.cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrameAt = 0;
  }

  function frame(timestamp: number): void {
    frameId = 0;
    if (disposed || !running || isPaused()) {
      render();
      return;
    }
    const dt = lastFrameAt ? Math.min(0.04, Math.max(0, (timestamp - lastFrameAt) / 1000)) : 0;
    lastFrameAt = timestamp;
    elapsed += dt;

    player.x += ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 230 * dt;
    player.x = Math.max(player.radius + 12, Math.min(width - player.radius - 16, player.x));
    player.vy += gravity * 690 * dt;
    player.y += player.vy * dt;
    if (gravity > 0 && player.y > height - 45 - player.radius) {
      player.y = height - 45 - player.radius;
      player.vy = 0;
    }
    if (gravity < 0 && player.y < 45 + player.radius) {
      player.y = 45 + player.radius;
      player.vy = 0;
    }

    const scanner = scannerPosition(elapsed);
    if (Math.abs(player.y - scanner.y) < 22
      && Math.abs(player.x - scanner.x) < 42
      && elapsed - lastScannerHitAt > 1.3) {
      lastScannerHitAt = elapsed;
      const previousScore = currentScore();
      run = applyBorrowedGravityScannerHit(run);
      player.x = 54;
      player.y = gravity > 0 ? height - 50 : 50;
      player.vy = 0;
      callbacks.onScannerHit();
      setStatus(previousScore > 0
        ? 'The scanner caught the courier. Your last fragment returned to the chamber.'
        : 'The scanner caught the courier. Keep moving and watch the beam.');
    }

    for (const fragment of [...run.fragments]) {
      if (Math.hypot(player.x - fragment.x, player.y - fragment.y) < player.radius + 13) {
        run = collectBorrowedGravityFragment(run, fragment.id);
        setStatus('Fragment secured. ' + currentScore() + ' of 5 collected.');
      }
    }

    if (isBorrowedGravityComplete(run, player.x, width)) {
      running = false;
      won = true;
      callbacks.onWin(currentScore());
      setStatus('The door opened. All five signal fragments are delivered.');
      cancelFrame();
      render();
      return;
    }

    render();
    frameId = window.requestAnimationFrame(frame);
  }

  function requestFrame(): void {
    if (disposed || !running || isPaused() || frameId) return;
    frameId = window.requestAnimationFrame(frame);
  }

  function reset(): void {
    run = createBorrowedGravityRun();
    player = { x: 54, y: 430, vy: 0, radius: 13 };
    gravity = 1;
    elapsed = 0;
    lastScannerHitAt = -10;
    won = false;
    manualPaused = false;
    keys.left = false;
    keys.right = false;
    setStatus('Find all five fragments, then reach the door.');
    render();
  }

  function start(): void {
    cancelFrame();
    reset();
    running = true;
    callbacks.onRunStart();
    canvas.focus({ preventScroll: true });
    render();
    requestFrame();
  }

  function flip(): void {
    if (!running || isPaused()) return;
    gravity *= -1;
    player.vy = gravity * 90;
    setStatus(gravity > 0 ? 'Gravity: floor.' : 'Gravity: ceiling.');
    render();
  }

  function togglePause(): void {
    if (!running) return;
    manualPaused = !manualPaused;
    if (manualPaused) cancelFrame();
    else requestFrame();
    render();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!root.contains(document.activeElement) || !running || isPaused()) return;
    const key = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'a', 'd', ' ', 'spacebar'].includes(key)) event.preventDefault();
    if (key === 'arrowleft' || key === 'a') keys.left = true;
    if (key === 'arrowright' || key === 'd') keys.right = true;
    if ((key === ' ' || key === 'spacebar') && !event.repeat) flip();
  }

  function onKeyUp(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') keys.left = false;
    if (key === 'arrowright' || key === 'd') keys.right = false;
  }

  function bindHoldButton(button: HTMLButtonElement, direction: 'left' | 'right'): void {
    const down = (event: PointerEvent) => {
      event.preventDefault();
      if (!running || isPaused()) return;
      keys[direction] = true;
      try { button.setPointerCapture(event.pointerId); } catch { /* Optional browser capability. */ }
    };
    const up = () => { keys[direction] = false; };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointerleave', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', up);
    cleanup.push(() => {
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('pointerup', up);
      button.removeEventListener('pointerleave', up);
      button.removeEventListener('pointercancel', up);
      button.removeEventListener('lostpointercapture', up);
    });
  }

  const startHandler = () => start();
  const flipHandler = () => flip();
  const pauseHandler = () => togglePause();
  startButton.addEventListener('click', startHandler);
  flipButton.addEventListener('click', flipHandler);
  pauseButton.addEventListener('click', pauseHandler);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  cleanup.push(() => startButton.removeEventListener('click', startHandler));
  cleanup.push(() => flipButton.removeEventListener('click', flipHandler));
  cleanup.push(() => pauseButton.removeEventListener('click', pauseHandler));
  cleanup.push(() => document.removeEventListener('keydown', onKeyDown));
  cleanup.push(() => document.removeEventListener('keyup', onKeyUp));
  bindHoldButton(leftButton, 'left');
  bindHoldButton(rightButton, 'right');

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
  } else {
    window.addEventListener('resize', resize);
    cleanup.push(() => window.removeEventListener('resize', resize));
  }

  function pause(): void {
    hostPaused = true;
    cancelFrame();
    render();
  }

  function resume(): void {
    hostPaused = false;
    render();
    requestFrame();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    running = false;
    cancelFrame();
    resizeObserver?.disconnect();
    resizeObserver = null;
    cleanup.splice(0).reverse().forEach(fn => fn());
    keys.left = false;
    keys.right = false;
  }

  resize();
  reset();
  return { pause, resume, dispose };
}

export function createBorrowedGravityModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const status = root.querySelector<HTMLElement>('[data-borrowed-storage-status]');
      const recoveryPanel = root.querySelector<HTMLElement>('[data-borrowed-recovery]');
      const recoveryMessage = root.querySelector<HTMLElement>('[data-borrowed-recovery-message]');
      const recoveryButton = root.querySelector<HTMLButtonElement>('[data-borrowed-recovery-download]');
      const migrationPanel = root.querySelector<HTMLElement>('[data-borrowed-migration]');
      const migrationMessage = root.querySelector<HTMLElement>('[data-borrowed-migration-message]');
      const migrationImportButton = root.querySelector<HTMLButtonElement>('[data-borrowed-migration-import]');
      const migrationFreshButton = root.querySelector<HTMLButtonElement>('[data-borrowed-migration-fresh]');
      const startButton = root.querySelector<HTMLButtonElement>('[data-borrowed-action="start"]');
      const bestOutput = root.querySelector<HTMLElement>('[data-borrowed-best]');
      if (!status || !recoveryPanel || !recoveryMessage || !recoveryButton ||
          !migrationPanel || !migrationMessage || !migrationImportButton || !migrationFreshButton ||
          !startButton || !bestOutput) {
        throw new Error('Borrowed Gravity recovery, migration and score controls are missing.');
      }

      let payload = createDefaultBorrowedGravityWorkspace();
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

      const setStorageStatus = (message: string, tone: 'good' | 'bad' | 'notice' = 'notice'): void => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      const recoveryEnvelope = (raw: string): string => JSON.stringify({
        format: 'curioid-borrowed-gravity-recovery',
        version: 1,
        ownerAppId: BORROWED_GRAVITY_MANIFEST.storage.owner,
        namespace: BORROWED_GRAVITY_MANIFEST.storage.namespace,
        record: raw,
      }, null, 2);
      const setReadOnly = (message: string, raw: string | null): void => {
        readOnly = true;
        recoveryRaw = raw === null ? null : recoveryEnvelope(raw);
        recoveryPanel.hidden = false;
        recoveryMessage.textContent = message;
        recoveryButton.disabled = recoveryRaw === null;
        root.dataset.borrowedReadOnly = 'true';
        setStorageStatus(message, 'bad');
      };
      const updateBest = (): void => { bestOutput.textContent = String(payload.best); };
      const markSaveSoon = (delay = 280): void => {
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
        const matchesSafetySnapshot = (payload: JsonValue): boolean => {
          if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
          const saved = payload as { [key: string]: JsonValue };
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
        const saved = await storage.compareAndPut(id, null, json);
        if (!saved) {
          const existing = await storage.getRecord(id);
          if (!existing || !matchesSafetySnapshot(existing.payload)) {
            throw new Error('The Borrowed Gravity safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack ||
            readBack.ownerAppId !== BORROWED_GRAVITY_MANIFEST.storage.owner ||
            readBack.namespace !== BORROWED_GRAVITY_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== BORROWED_GRAVITY_MANIFEST.storage.schemaVersion ||
            !matchesSafetySnapshot(readBack.payload)) {
          throw new Error('The Borrowed Gravity safety snapshot failed owner/schema/payload read-back.');
        }
      };

      const finishProfileSelection = (nextRecord: StoredRecord, nextPayload: BorrowedGravityWorkspace, message: string): void => {
        record = nextRecord;
        payload = nextPayload;
        savedRevision = revision;
        migrationPending = false;
        migrationPanel.hidden = true;
        startButton.disabled = false;
        migrationImportButton.disabled = false;
        migrationFreshButton.disabled = false;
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
          const loaded = validateBorrowedGravityWorkspace(result.record.payload);
          if (!loaded) throw new Error('The imported Borrowed Gravity profile failed its app-specific validator.');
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
          console.error('[CURIOID] Borrowed Gravity migration:', error);
        }
      };

      const startFreshProfile = async (): Promise<void> => {
        if (disposed || !migrationPending) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        try {
          const fresh = createDefaultBorrowedGravityWorkspace();
          const created = await storage.compareAndPut(RECORD_ID, null, asJson(fresh));
          if (created) {
            finishProfileSelection(created, fresh, 'A fresh local Borrowed Gravity profile is ready. The original legacy score remains untouched.');
            return;
          }
          const existing = await storage.getRecord(RECORD_ID);
          const loaded = existing ? validateBorrowedGravityWorkspace(existing.payload) : null;
          if (existing && loaded) {
            finishProfileSelection(existing, loaded, 'A profile created in another tab was preserved and loaded.');
          } else {
            setReadOnly('Borrowed Gravity could not safely create a fresh profile. Existing data was not overwritten.', existing ? JSON.stringify(existing.payload) : null);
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
          const loaded = validateBorrowedGravityWorkspace(record.payload);
          if (!loaded) {
            setReadOnly('The saved Borrowed Gravity profile is invalid. The game remains playable, but this record will not be overwritten. Export a recovery copy before replacing anything.', JSON.stringify(record.payload));
          } else {
            payload = loaded;
            setStorageStatus('Your Borrowed Gravity record is ready on this device.', 'good');
          }
        } else {
          const legacy = readLegacyBest();
          if (!legacy.invalid && legacy.best > 0) {
            migrationPlan = createBorrowedGravityMigrationPlan(storage);
            const sourceSnapshot = legacyBestSnapshot(legacy.rawValue);
            migrationPreview = await previewOwnerMigration(migrationPlan, sourceSnapshot);
            if (migrationPreview.destinationSnapshot) {
              const concurrentProfile = validateBorrowedGravityWorkspace(migrationPreview.destinationSnapshot.payload);
              if (concurrentProfile) {
                record = migrationPreview.destinationSnapshot;
                payload = concurrentProfile;
                savedRevision = revision;
                migrationPlan = null;
                migrationPreview = null;
                setStorageStatus('A profile created in another tab was preserved and loaded. The previous score remains untouched.', 'good');
              } else {
                setReadOnly(
                  'Another tab created a Borrowed Gravity profile while this page was opening. It was not overwritten. Export a recovery copy before replacing anything.',
                  JSON.stringify(migrationPreview.destinationSnapshot.payload),
                );
              }
            } else {
              migrationPending = true;
              startButton.disabled = true;
              migrationMessage.textContent = `A previous best of ${legacy.best} fragments was found. Choose whether to import it into this workspace or start fresh. The original score will not be changed, and an owner-scoped rollback copy will be saved before import.`;
              migrationPanel.hidden = false;
              setStorageStatus('Previous best found. Review the import choice before starting a new run.', 'notice');
            }
          } else {
            payload = createDefaultBorrowedGravityWorkspace();
            const created = await storage.compareAndPut(RECORD_ID, null, asJson(payload));
            if (created) {
              record = created;
              savedRevision = revision;
              setStorageStatus(legacy.invalid
                ? 'A new local record is ready. The invalid legacy score was left untouched.'
                : 'A new local Borrowed Gravity record is ready.', 'good');
            } else {
              record = await storage.getRecord(RECORD_ID);
              const other = record ? validateBorrowedGravityWorkspace(record.payload) : null;
              if (other) {
                payload = other;
                savedRevision = revision;
                setStorageStatus('A record created in another tab was preserved and loaded.', 'good');
              } else {
                setReadOnly('Borrowed Gravity could not safely initialise its local record. No existing data was changed.', record ? JSON.stringify(record.payload) : null);
              }
            }
          }
        }
      } catch (error) {
        setReadOnly('Local storage is unavailable. The game remains playable, but progress cannot be saved in this session.', JSON.stringify(payload));
        console.error('[CURIOID] Borrowed Gravity storage:', error);
      }
      updateBest();

      async function persistSnapshot(): Promise<void> {
        if (disposed || readOnly || revision <= savedRevision) return;
        const snapshot = asJson(payload);
        const snapshotRevision = revision;
        const saved = await storage.compareAndPut(RECORD_ID, record?.updatedAt ?? null, snapshot);
        if (!saved) {
          const latest = await storage.getRecord(RECORD_ID).catch(() => null);
          setReadOnly('Your Borrowed Gravity record changed in another tab. The newer record is preserved and this copy is read-only.', latest ? JSON.stringify(latest.payload) : JSON.stringify(snapshot));
          return;
        }
        record = saved;
        savedRevision = snapshotRevision;
        if (revision === savedRevision) setStorageStatus('Progress saved on this device.', 'good');
        else markSaveSoon(80);
      }

      async function save(): Promise<void> {
        if (saveTimer !== null) {
          window.clearTimeout(saveTimer);
          saveTimer = null;
        }
        const task = queue.then(() => persistSnapshot());
        queue = task.catch(error => {
          setReadOnly('Borrowed Gravity could not save this session. The last confirmed record was not replaced. Export a recovery copy before continuing.', JSON.stringify(payload));
          console.error('[CURIOID] Borrowed Gravity save:', error);
        });
        await queue;
      }

      const mutate = (event: 'run-start' | 'scanner-hit' | 'win', score = 0): void => {
        if (readOnly || migrationPending) return;
        payload = updateBorrowedGravityWorkspace(payload, event, score);
        updateBest();
        markSaveSoon();
      };

      const game = createBorrowedGravityGame(root, {
        onRunStart: () => mutate('run-start'),
        onScannerHit: () => mutate('scanner-hit'),
        onWin: score => {
          mutate('win', score);
          void save();
        },
      });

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
        game.dispose();
      };
      if (context.signal.aborted) {
        dispose();
        return { dispose };
      }
      context.registerCleanup(dispose, 'Borrowed Gravity canvas, input and resize observer');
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
