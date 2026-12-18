import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';

export type MothNightCondition = 'calm' | 'wind' | 'wrong';
export interface CensusMoth {
  x: number; y: number; vx: number; vy: number; size: number; phase: number;
  readonly isMoth: boolean; hit: boolean;
}
export interface MothInspection {
  readonly found: boolean; readonly correct: boolean; readonly target: CensusMoth | null;
}
export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}
function randomBetween(random: () => number, minimum: number, maximum: number): number {
  const value = random();
  const normalized = Number.isFinite(value) ? clamp(value, 0, 0.999999999) : 0.5;
  return minimum + normalized * (maximum - minimum);
}
export function createMothPopulation(population: number, random: () => number = Math.random): CensusMoth[] {
  if (!Number.isSafeInteger(population) || population < 8 || population > 36) {
    throw new RangeError('Moth Census population must be between 8 and 36.');
  }
  const decoys = Math.round(population * 0.45);
  return Array.from({ length: population + decoys }, (_, index) => ({
    x: randomBetween(random, 0.08, 0.92), y: randomBetween(random, 0.12, 0.88),
    vx: randomBetween(random, -0.12, 0.12), vy: randomBetween(random, -0.12, 0.12),
    size: randomBetween(random, 5, 12), phase: randomBetween(random, 0, Math.PI * 2),
    isMoth: index < population, hit: false,
  }));
}
export function advanceMothPopulation(moths: CensusMoth[], deltaSeconds: number, movement: number, condition: MothNightCondition, elapsedSeconds: number): void {
  const delta = clamp(Number.isFinite(deltaSeconds) ? deltaSeconds : 0, 0, 0.08);
  const speed = clamp(Number.isFinite(movement) ? movement : 0.62, 0.1, 1);
  const wind = condition === 'wind' ? 0.08 : condition === 'wrong' ? 0.15 : 0;
  for (const moth of moths) {
    if (moth.hit) continue;
    moth.x += moth.vx * delta * speed; moth.y += moth.vy * delta * speed;
    moth.vx += Math.sin(elapsedSeconds * 0.7 + moth.phase) * delta * 0.025 + wind * delta * 0.02;
    moth.vy += Math.cos(elapsedSeconds * 0.55 + moth.phase) * delta * 0.02;
    if (moth.x < 0.04 || moth.x > 0.96) moth.vx *= -1;
    if (moth.y < 0.08 || moth.y > 0.94) moth.vy *= -1;
    moth.x = clamp(moth.x, 0.04, 0.96); moth.y = clamp(moth.y, 0.08, 0.94);
  }
}
export function inspectMothsAt(moths: CensusMoth[], x: number, y: number, width: number, height: number): MothInspection {
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new TypeError('Moth Census inspection needs finite coordinates and a positive canvas size.');
  }
  const cursorX = clamp(x, 0, 1), cursorY = clamp(y, 0, 1);
  const radius = Math.max(16, Math.min(width, height) * 0.045);
  let nearest: CensusMoth | null = null, distanceSquared = radius * radius;
  for (const moth of moths) {
    if (moth.hit) continue;
    const dx = (moth.x - cursorX) * width, dy = (moth.y - cursorY) * height;
    const distance = dx * dx + dy * dy;
    if (distance < distanceSquared) { nearest = moth; distanceSquared = distance; }
  }
  if (!nearest) return { found: false, correct: false, target: null };
  nearest.hit = true;
  return { found: true, correct: nearest.isMoth, target: nearest };
}
export function mothAccuracyPercent(correct: number, misses: number): number | null {
  if (!Number.isSafeInteger(correct) || correct < 0 || !Number.isSafeInteger(misses) || misses < 0) {
    throw new RangeError('Moth Census counts must be non-negative safe integers.');
  }
  const attempts = correct + misses;
  return attempts === 0 ? null : Math.round(correct / attempts * 100);
}

const LEGACY_BEST_KEY = 'curioid-moth-census-best';
const RECORD_ID = 'best-score';
const SESSION_SECONDS = 30;
export const MOTH_CENSUS_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'moth-census', title: 'Moth Census',
  summary: 'A tiny night survey. Count the moths around the lamp, avoid the convincing decoys, and beat your best result.',
  version: '2.1.0', coreApiVersion: '2.0', category: 'games', entry: 'moth-census',
  routeAliases: ['moth-census', 'original.html#curioid=moth-census'],
  capabilities: ['storage', 'graphics'] as const, presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'moth-census', namespace: 'moth-census/records', schemaVersion: 1,
    migrationIds: ['moth-census-best-score-v1'],
    legacySources: [{ kind: 'local-storage', name: LEGACY_BEST_KEY, access: 'read-only', notes: 'Best score only. Never write or remove the original key.' }] as const,
  },
  nestedModeIds: [] as const,
});
function parseBestScore(value: unknown): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const score = (value as { bestScore?: unknown }).bestScore;
  return Number.isSafeInteger(score) && Number(score) >= 0 ? Number(score) : null;
}
export function parseMothLegacyBest(rawValue: string | null): number | null {
  if (rawValue === null) return 0;
  if (!/^(?:0|[1-9][0-9]*)$/.test(rawValue)) return null;
  const score = Number(rawValue);
  return Number.isSafeInteger(score) ? score : null;
}
interface LegacyBestRead {
  readonly rawValue: string | null;
  readonly best: number;
  readonly invalid: boolean;
  readonly unavailable: boolean;
}
function readLegacyBest(): LegacyBestRead {
  try {
    const rawValue = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_BEST_KEY])[0]?.value ?? null;
    const parsed = parseMothLegacyBest(rawValue);
    return { rawValue, best: parsed ?? 0, invalid: rawValue !== null && parsed === null, unavailable: false };
  } catch {
    return { rawValue: null, best: 0, invalid: false, unavailable: true };
  }
}
function legacyBestSnapshot(rawValue: string | null): JsonValue {
  return { key: LEGACY_BEST_KEY, rawValue };
}
function downloadRecovery(raw: string): void {
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'moth-census-recovery.json';
  link.hidden = true; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
function bestScoreRecord(score: number, migrationSource?: string): JsonValue {
  return {
    // Storage metadata owns the record timestamp. Keep migration payloads deterministic.
    bestScore: score,
    source: 'moth-census-2.1',
    ...(migrationSource ? { migrationSource } : {}),
  };
}
function createMothCensusMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: MOTH_CENSUS_MANIFEST.storage.owner,
    sourceId: `localStorage:${LEGACY_BEST_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: RECORD_ID,
    transformId: 'moth-census-best-score.v1-to-record.v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('The Moth Census legacy snapshot must be an exact key/value object.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (source.key !== LEGACY_BEST_KEY || (source.rawValue !== null && typeof source.rawValue !== 'string')) {
        throw new Error('The Moth Census legacy snapshot does not match the declared source key.');
      }
      const best = parseMothLegacyBest(source.rawValue as string | null);
      if (best === null || best < 1) {
        throw new Error('The Moth Census legacy score is invalid or does not contain a score to import.');
      }
      return bestScoreRecord(best, LEGACY_BEST_KEY);
    },
    validate(destinationPayload: JsonValue): void {
      const payload = destinationPayload as { [key: string]: JsonValue };
      if (parseBestScore(destinationPayload) === null ||
          payload.bestScore === 0 ||
          payload.source !== 'moth-census-2.1' ||
          payload.migrationSource !== LEGACY_BEST_KEY) {
        throw new Error('The Moth Census migration did not produce a valid best-score record.');
      }
    },
  };
}

export function createMothCensusModule(storage: AppStorage): ExperienceModule {
  return { async mount(context: ExperienceContext) {
    const root = context.root;
    const canvas = root.querySelector<HTMLCanvasElement>('[data-moth-census-canvas]');
    const scoreOut = root.querySelector<HTMLElement>('[data-moth-score]');
    const missesOut = root.querySelector<HTMLElement>('[data-moth-misses]');
    const accuracyOut = root.querySelector<HTMLElement>('[data-moth-accuracy]');
    const timeOut = root.querySelector<HTMLElement>('[data-moth-time]');
    const bestOut = root.querySelector<HTMLElement>('[data-moth-best]');
    const status = root.querySelector<HTMLElement>('[data-moth-status]');
    const overlayStatus = root.querySelector<HTMLElement>('[data-moth-overlay-status]');
    const targetCountOut = root.querySelector<HTMLOutputElement>('[data-moth-target-count]');
    const populationInput = root.querySelector<HTMLInputElement>('[data-moth-population]');
    const movementInput = root.querySelector<HTMLInputElement>('[data-moth-movement]');
    const nightInput = root.querySelector<HTMLSelectElement>('[data-moth-night]');
    const movementValue = root.querySelector<HTMLElement>('[data-moth-movement-value]');
    const startButton = root.querySelector<HTMLButtonElement>('[data-moth-start]');
    const resetButton = root.querySelector<HTMLButtonElement>('[data-moth-reset]');
    const hintButton = root.querySelector<HTMLButtonElement>('[data-moth-hint]');
    const recoveryPanel = root.querySelector<HTMLElement>('[data-moth-recovery]');
    const recoveryMessage = root.querySelector<HTMLElement>('[data-moth-recovery-message]');
    const recoveryButton = root.querySelector<HTMLButtonElement>('[data-moth-recovery-download]');
    const migrationPanel = root.querySelector<HTMLElement>('[data-moth-migration]');
    const migrationMessage = root.querySelector<HTMLElement>('[data-moth-migration-message]');
    const migrationImportButton = root.querySelector<HTMLButtonElement>('[data-moth-migration-import]');
    const migrationFreshButton = root.querySelector<HTMLButtonElement>('[data-moth-migration-fresh]');
    const stage = root.querySelector<HTMLElement>('[data-moth-stage]');
    if (!canvas || !scoreOut || !missesOut || !accuracyOut || !timeOut || !bestOut || !status || !overlayStatus
      || !targetCountOut || !populationInput || !movementInput || !nightInput || !movementValue
      || !startButton || !resetButton || !hintButton || !stage
      || !migrationPanel || !migrationMessage || !migrationImportButton || !migrationFreshButton) {
      throw new Error('Moth Census is missing a required interface element.');
    }

    let moths: CensusMoth[] = [], targetCount = 0, running = false, paused = false, disposed = false;
    let showDecoys = false, score = 0, misses = 0, remaining = SESSION_SECONDS, elapsed = 0;
    let lastFrame = 0, lastReadout = 0, frameId = 0, width = 0, height = 0, best = 0;
    let readOnly = false, storageAvailable = true, recoveryRaw: string | null = null;
    let migrationPending = false;
    let migrationPlan: OwnerMigrationPlan | null = null;
    let migrationPreview: OwnerMigrationPreview | null = null;
    let startupStatusMessage = 'A new local census is ready. Count carefully.';
    let startupStatusTone: 'normal' | 'good' | 'bad' = 'good';
    let saveQueue: Promise<void> = Promise.resolve(), cursor = { x: 0.5, y: 0.5 };
    let observer: ResizeObserver | null = null, resizeFallback = false;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

    const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
      status.textContent = message; overlayStatus.textContent = (message.split(' / ')[0] ?? message).toUpperCase();
      status.dataset.tone = tone;
    };
    const setRecovery = (message: string, raw: string | null) => {
      readOnly = true; recoveryRaw = raw; if (recoveryPanel) recoveryPanel.hidden = false;
      if (recoveryMessage) recoveryMessage.textContent = message;
      if (recoveryButton) recoveryButton.disabled = raw === null;
      root.dataset.mothReadOnly = 'true'; setStatus(message, 'bad');
    };
    const updateReadouts = () => {
      scoreOut.textContent = String(score); missesOut.textContent = String(misses);
      const accuracy = mothAccuracyPercent(score, misses);
      accuracyOut.textContent = accuracy === null ? '--' : accuracy + '%';
      timeOut.textContent = String(Math.max(0, Math.ceil(remaining)));
      bestOut.textContent = 'BEST / ' + String(best);
      targetCountOut.textContent = String(targetCount); movementValue.textContent = movementInput.value + '%';
      root.dataset.mothScore = String(score); stage.dataset.targetCount = String(targetCount);
    };
    const saveMigrationSafetySnapshot = async (snapshot: OwnerMigrationSafetySnapshot): Promise<void> => {
      const id = `migration-safety-${snapshot.sourceSnapshotSha256.slice(0, 12)}-${snapshot.destinationPayloadSha256.slice(0, 12)}`;
      const json = JSON.parse(JSON.stringify(snapshot)) as JsonValue;
      const matchesSnapshot = (value: JsonValue): boolean => {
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
        if (!existing || !matchesSnapshot(existing.payload)) {
          throw new Error('The Moth Census safety snapshot already exists with different source or destination content.');
        }
      }
      const readBack = await storage.getRecord(id);
      if (!readBack ||
          readBack.ownerAppId !== MOTH_CENSUS_MANIFEST.storage.owner ||
          readBack.namespace !== MOTH_CENSUS_MANIFEST.storage.namespace ||
          readBack.schemaVersion !== MOTH_CENSUS_MANIFEST.storage.schemaVersion ||
          readBack.id !== id ||
          !matchesSnapshot(readBack.payload)) {
        throw new Error('The Moth Census safety snapshot failed owner/schema/payload read-back.');
      }
    };
    const finishProfileSelection = (nextBest: number, message: string): void => {
      best = nextBest;
      migrationPending = false;
      migrationPlan = null;
      migrationPreview = null;
      migrationPanel.hidden = true;
      startButton.disabled = false;
      migrationImportButton.disabled = false;
      migrationFreshButton.disabled = false;
      updateReadouts();
      setStatus(message, 'good');
    };
    const importLegacyBest = async (): Promise<void> => {
      if (disposed || !migrationPending || !migrationPlan || !migrationPreview) return;
      migrationImportButton.disabled = true;
      migrationFreshButton.disabled = true;
      setStatus('Checking the original score and saving a recovery snapshot...', 'normal');
      try {
        const result = await executeOwnerMigration(migrationPlan, migrationPreview, {
          approved: true,
          readSourceSnapshot: async () => {
            const values = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_BEST_KEY]);
            return legacyBestSnapshot(values[0]?.value ?? null);
          },
          persistSafetySnapshot: saveMigrationSafetySnapshot,
        });
        const importedBest = parseBestScore(result.record.payload);
        const payload = result.record.payload as { [key: string]: JsonValue };
        if (importedBest === null || importedBest < 1 || payload.migrationSource !== LEGACY_BEST_KEY) {
          throw new Error('The imported Moth Census record failed its owner-specific read-back validation.');
        }
        finishProfileSelection(
          importedBest,
          'Previous best imported and verified. A same-owner rollback copy was saved; the original key is unchanged.',
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown migration error.';
        const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
        if (stalePreview) {
          migrationImportButton.disabled = true;
          setStatus('The original score or new profile changed after review. Reload to review the current data; nothing was overwritten.', 'bad');
          console.warn('[CURIOID] Moth Census migration preview became stale:', message);
        } else {
          migrationImportButton.disabled = false;
          migrationFreshButton.disabled = false;
          setStatus('Import did not complete. The original score was left untouched. You can retry or start fresh. ' + message, 'bad');
          console.error('[CURIOID] Moth Census migration:', error);
        }
      }
    };
    const startFreshProfile = async (): Promise<void> => {
      if (disposed || !migrationPending) return;
      migrationImportButton.disabled = true;
      migrationFreshButton.disabled = true;
      try {
        const created = await storage.compareAndPut(RECORD_ID, null, bestScoreRecord(0));
        if (created) {
          if (created.ownerAppId !== MOTH_CENSUS_MANIFEST.storage.owner ||
              created.namespace !== MOTH_CENSUS_MANIFEST.storage.namespace ||
              created.schemaVersion !== MOTH_CENSUS_MANIFEST.storage.schemaVersion ||
              created.id !== RECORD_ID) {
            setRecovery('A fresh score record failed its owner/schema read-back. Existing data was not overwritten.',
              JSON.stringify(created.payload));
            return;
          }
          finishProfileSelection(0, 'A fresh Moth Census profile is ready. The original best score remains unchanged.');
          return;
        }
        const existing = await storage.getRecord(RECORD_ID);
        const existingBest = existing ? parseBestScore(existing.payload) : null;
        if (existing && existingBest !== null &&
            existing.ownerAppId === MOTH_CENSUS_MANIFEST.storage.owner &&
            existing.namespace === MOTH_CENSUS_MANIFEST.storage.namespace &&
            existing.schemaVersion === MOTH_CENSUS_MANIFEST.storage.schemaVersion) {
          finishProfileSelection(existingBest, 'A profile created in another tab was preserved and loaded.');
        } else {
          setRecovery('A fresh score record could not be created safely. Existing data was preserved; reload to review it.',
            existing ? JSON.stringify(existing.payload) : null);
        }
      } catch (error) {
        migrationImportButton.disabled = false;
        migrationFreshButton.disabled = false;
        setStatus('A fresh profile could not be created. The original best score remains untouched. ' +
          (error instanceof Error ? error.message : 'Unknown storage error.'), 'bad');
        console.error('[CURIOID] Moth Census fresh profile:', error);
      }
    };
    const onMigrationImport = () => { void importLegacyBest(); };
    const onMigrationFresh = () => { void startFreshProfile(); };
    migrationImportButton.addEventListener('click', onMigrationImport);
    migrationFreshButton.addEventListener('click', onMigrationFresh);

    const legacy = readLegacyBest();
    try {
      const current = await storage.getRecord(RECORD_ID);
      if (current) {
        const savedBest = parseBestScore(current.payload);
        if (savedBest === null) {
          setRecovery('The saved Moth Census score is invalid. The game remains playable, but this record will not be overwritten. Download a recovery copy before editing it.',
            JSON.stringify(current.payload));
          startupStatusMessage = 'The saved score is invalid and has been kept intact. Download a recovery copy before editing it.';
          startupStatusTone = 'bad';
        } else {
          best = Math.max(savedBest, legacy.best);
          startupStatusMessage = legacy.invalid
            ? 'Your saved profile is ready. The invalid original score was left unchanged.'
            : legacy.best > savedBest
              ? 'Your previous best remains in the original save. New scores will be saved here.'
              : 'Your Moth Census profile is ready on this device.';
        }
      } else if (!legacy.invalid && !legacy.unavailable && legacy.best > 0) {
        best = legacy.best;
        migrationPlan = createMothCensusMigrationPlan(storage);
        try {
          migrationPreview = await previewOwnerMigration(migrationPlan, legacyBestSnapshot(legacy.rawValue));
          if (migrationPreview.destinationSnapshot) {
            const concurrentBest = parseBestScore(migrationPreview.destinationSnapshot.payload);
            if (concurrentBest !== null) {
              best = Math.max(concurrentBest, legacy.best);
              startupStatusMessage = 'A profile created in another tab was preserved. The original score remains unchanged.';
            } else {
              setRecovery('Another tab created an invalid Moth Census score while this page was opening. Its contents were preserved.',
                JSON.stringify(migrationPreview.destinationSnapshot.payload));
              startupStatusMessage = 'A concurrent profile needs recovery before it can be edited.';
              startupStatusTone = 'bad';
            }
            migrationPlan = null;
            migrationPreview = null;
          } else {
            migrationPending = true;
            startButton.disabled = true;
            migrationMessage.textContent = `A previous best of ${legacy.best} moths was found. Choose whether to import it into this profile or start fresh. The original key will not be changed, and an owner-scoped rollback copy is saved before import.`;
            migrationPanel.hidden = false;
            startupStatusMessage = 'Previous best found. Review the import choice before starting a new census.';
            startupStatusTone = 'normal';
          }
        } catch (error) {
          migrationPlan = null;
          migrationPreview = null;
          startupStatusMessage = 'The previous best could not be safely previewed. Its original value is unchanged; reload to review again.';
          startupStatusTone = 'bad';
          console.warn('[CURIOID] Moth Census migration preview:', error);
        }
      } else {
        best = legacy.best;
        startupStatusMessage = legacy.invalid
          ? 'The original best score is invalid and has been left unchanged. New scores can be saved here.'
          : legacy.unavailable
            ? 'The original score could not be read. No migration was attempted; you can still play.'
            : 'A new local census is ready. Count carefully.';
        startupStatusTone = legacy.invalid || legacy.unavailable ? 'bad' : 'good';
      }
    } catch (error) {
      storageAvailable = false;
      best = legacy.best;
      startupStatusMessage = 'Local score storage is unavailable. You can play, but a new best score cannot be saved.';
      startupStatusTone = 'bad';
      console.error('[CURIOID] Moth Census storage:', error);
    }

    const persistBest = (candidate: number): Promise<void> => {
      if (candidate <= best || readOnly || !storageAvailable || migrationPending) return Promise.resolve();
      const task = saveQueue.then(async () => {
        if (disposed || readOnly || !storageAvailable || migrationPending || candidate <= best) return;
        let current: StoredRecord | null = await storage.getRecord(RECORD_ID);
        let currentBest = current ? parseBestScore(current.payload) : 0;
        if (currentBest === null) {
          setRecovery('The saved Moth Census record changed into an invalid value. Its contents are preserved and this session is read-only.',
            JSON.stringify(current?.payload ?? null)); return;
        }
        const target = Math.max(candidate, best, currentBest);
        if (target <= currentBest) { best = Math.max(best, currentBest); updateReadouts(); return; }
        let saved = await storage.compareAndPut(RECORD_ID, current?.updatedAt ?? null, bestScoreRecord(target));
        if (!saved) {
          current = await storage.getRecord(RECORD_ID);
          currentBest = current ? parseBestScore(current.payload) : 0;
          if (currentBest === null) {
            setRecovery('A concurrent Moth Census score is invalid. The saved record is untouched.', JSON.stringify(current?.payload ?? null)); return;
          }
          if (candidate <= currentBest) { best = Math.max(best, currentBest); updateReadouts(); return; }
          saved = await storage.compareAndPut(RECORD_ID, current?.updatedAt ?? null, bestScoreRecord(Math.max(candidate, currentBest)));
        }
        if (!saved) {
          const latest = await storage.getRecord(RECORD_ID), latestBest = latest ? parseBestScore(latest.payload) : null;
          if (latestBest !== null) { best = Math.max(best, latestBest); updateReadouts(); }
          setStatus('Another tab changed the score. Its saved record was preserved.', 'bad'); return;
        }
        best = Math.max(best, candidate); updateReadouts(); setStatus('NEW BEST / ' + best + ' / SAVED ON THIS DEVICE', 'good');
      });
      saveQueue = task.catch(error => {
        setStatus('The current run is safe, but its best score could not be saved.', 'bad');
        console.error('[CURIOID] Moth Census best-score save:', error);
      });
      return saveQueue;
    };

    const population = () => Number(populationInput.value);
    const movement = () => Number(movementInput.value) / 100;
    const condition = (): MothNightCondition => nightInput.value as MothNightCondition;
    const drawMoth = (context2d: CanvasRenderingContext2D, moth: CensusMoth) => {
      const size = moth.size * Math.max(0.7, Math.min(width, height) / 560);
      const wing = reducedMotion ? 0 : Math.sin(elapsed * 2 + moth.phase) * 0.12;
      context2d.save(); context2d.translate(moth.x * width, moth.y * height);
      context2d.rotate(reducedMotion ? 0 : Math.sin(elapsed * 2 + moth.phase) * 0.07);
      context2d.globalAlpha = moth.hit ? 0.22 : 1;
      context2d.fillStyle = moth.isMoth ? '#d8c6a0' : '#b8a8a0'; context2d.beginPath();
      context2d.ellipse(-size * 0.62, -1, size * 0.72, size * (0.48 + wing), -0.35, 0, Math.PI * 2);
      context2d.ellipse(size * 0.62, -1, size * 0.72, size * (0.48 - wing), 0.35, 0, Math.PI * 2);
      context2d.fill(); context2d.strokeStyle = moth.isMoth ? '#f4e3bf' : '#8e7770';
      context2d.lineWidth = Math.max(1, size * 0.08); context2d.beginPath();
      context2d.moveTo(0, -size * 0.65); context2d.lineTo(0, size * 0.9); context2d.stroke();
      if (moth.isMoth) {
        context2d.fillStyle = 'rgba(69,58,47,.45)'; context2d.beginPath();
        context2d.arc(-size * 0.55, -1, Math.max(1, size * 0.12), 0, Math.PI * 2);
        context2d.arc(size * 0.55, -1, Math.max(1, size * 0.12), 0, Math.PI * 2); context2d.fill();
      } else if (showDecoys) {
        context2d.strokeStyle = '#e2a36f'; context2d.setLineDash([2, 2]);
        context2d.strokeRect(-size * 0.9, -size * 0.75, size * 1.8, size * 1.5); context2d.setLineDash([]);
      }
      context2d.restore();
    };
    const draw = () => {
      const ctx = canvas.getContext('2d'); if (!ctx || width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height); ctx.fillStyle = '#10141d'; ctx.fillRect(0, 0, width, height);
      const glow = ctx.createRadialGradient(width * 0.5, height * 0.42, 3, width * 0.5, height * 0.42, Math.min(width, height) * 0.46);
      glow.addColorStop(0, 'rgba(255,224,158,.27)'); glow.addColorStop(1, 'rgba(255,224,158,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#ecd9ad'; ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.42, Math.max(6, Math.min(width, height) * 0.018), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b89a70'; ctx.fillRect(width * 0.5 - 2, height * 0.42 + 10, 4, height * 0.16);
      moths.forEach(moth => drawMoth(ctx, moth));
      if (document.activeElement === canvas) {
        const x = cursor.x * width, y = cursor.y * height; ctx.save();
        ctx.strokeStyle = '#d6ff69'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.moveTo(x - 20, y); ctx.lineTo(x - 8, y); ctx.moveTo(x + 8, y); ctx.lineTo(x + 20, y);
        ctx.moveTo(x, y - 20); ctx.lineTo(x, y - 8); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 20);
        ctx.stroke(); ctx.restore();
      }
    };
    const resize = () => {
      const bounds = canvas.getBoundingClientRect(); if (bounds.width <= 0 || bounds.height <= 0) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const nextWidth = Math.max(1, Math.round(bounds.width * ratio));
      const nextHeight = Math.max(1, Math.round(bounds.height * ratio));
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) { canvas.width = nextWidth; canvas.height = nextHeight; }
      width = canvas.width; height = canvas.height; draw();
    };
    const stopFrame = () => { if (frameId) window.cancelAnimationFrame(frameId); frameId = 0; };
    const updateStatusDuringRun = () => {
      const message = score + ' OF ' + targetCount + ' MOTHS / ' + misses + ' FALSE COUNTS';
      status.textContent = message; overlayStatus.textContent = message; status.dataset.tone = 'normal';
    };
    const finish = (reason: string) => {
      if (!running) return;
      running = false; remaining = Math.max(0, remaining); updateReadouts();
      const accuracy = mothAccuracyPercent(score, misses) ?? 0;
      setStatus(reason + ' / ' + score + '/' + targetCount + ' / ' + accuracy + '% ACCURACY', 'good');
      void persistBest(score); stopFrame(); draw();
    };
    const reset = () => {
      running = false; stopFrame(); score = 0; misses = 0; remaining = SESSION_SECONDS;
      elapsed = 0; lastFrame = 0; lastReadout = 0; cursor = { x: 0.5, y: 0.5 };
      targetCount = population(); moths = createMothPopulation(targetCount); showDecoys = false;
      hintButton.textContent = 'Show decoys'; hintButton.setAttribute('aria-pressed', 'false');
      updateReadouts(); setStatus('LAMP READY / FOCUS THE SCENE'); draw();
    };
    const inspect = (x: number, y: number) => {
      if (!running || width <= 0 || height <= 0) return;
      cursor = { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
      const result = inspectMothsAt(moths, cursor.x, cursor.y, width, height);
      if (result.found && result.correct) score += 1; else misses += 1;
      updateReadouts();
      if (score >= targetCount) finish('ALL MOTHS COUNTED'); else updateStatusDuringRun();
      draw();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!running) return;
      event.preventDefault(); const bounds = canvas.getBoundingClientRect();
      if (bounds.width > 0 && bounds.height > 0) inspect((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const step = 0.045;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        cursor.x = clamp(cursor.x + (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0), 0, 1);
        cursor.y = clamp(cursor.y + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0), 0, 1);
        draw(); return;
      }
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') { event.preventDefault(); inspect(cursor.x, cursor.y); }
    };
    const onFocus = () => draw(), onBlur = () => draw();
    const onPopulationChange = () => reset();
    const onMovementInput = () => { movementValue.textContent = movementInput.value + '%'; draw(); };
    const onNightChange = () => draw();
    const frame = (timestamp: number) => {
      frameId = 0; if (disposed || paused || !running) return;
      const delta = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.08) : 0;
      lastFrame = timestamp; elapsed += delta; remaining = Math.max(0, remaining - delta);
      if (!reducedMotion) advanceMothPopulation(moths, delta, movement(), condition(), elapsed);
      if (timestamp - lastReadout >= 100) { lastReadout = timestamp; updateReadouts(); }
      if (remaining <= 0) finish('TIME');
      draw(); if (running) ensureFrame();
    };
    const ensureFrame = () => { if (!disposed && !paused && running && frameId === 0) frameId = window.requestAnimationFrame(frame); };
    const onStart = () => {
      if (migrationPending || readOnly || disposed) return;
      reset(); running = true; setStatus('SURVEY ACTIVE / COUNT THE MOTHS'); canvas.focus(); draw(); ensureFrame();
    };
    const onReset = () => reset();
    const onHint = () => {
      showDecoys = !showDecoys; hintButton.textContent = showDecoys ? 'Hide decoys' : 'Show decoys';
      hintButton.setAttribute('aria-pressed', showDecoys ? 'true' : 'false');
      setStatus(showDecoys ? 'OBSERVATION AID / DECOYS MARKED' : 'OBSERVATION AID OFF'); draw();
    };
    const onRecoveryDownload = () => { if (recoveryRaw !== null) downloadRecovery(recoveryRaw); };
    const pause = () => { if (paused || disposed) return; paused = true; stopFrame(); lastFrame = 0; };
    const resume = () => { if (!paused || disposed) return; paused = false; lastFrame = 0; ensureFrame(); };
    const dispose = () => {
      if (disposed) return;
      disposed = true; running = false; stopFrame(); observer?.disconnect();
      if (resizeFallback) window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown); canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('focus', onFocus); canvas.removeEventListener('blur', onBlur);
      startButton.removeEventListener('click', onStart); resetButton.removeEventListener('click', onReset);
      hintButton.removeEventListener('click', onHint); recoveryButton?.removeEventListener('click', onRecoveryDownload);
      migrationImportButton.removeEventListener('click', onMigrationImport);
      migrationFreshButton.removeEventListener('click', onMigrationFresh);
      populationInput.removeEventListener('change', onPopulationChange);
      movementInput.removeEventListener('input', onMovementInput); nightInput.removeEventListener('change', onNightChange);
    };

    canvas.tabIndex = 0; canvas.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space');
    canvas.addEventListener('pointerdown', onPointerDown); canvas.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('focus', onFocus); canvas.addEventListener('blur', onBlur);
    startButton.addEventListener('click', onStart); resetButton.addEventListener('click', onReset);
    hintButton.addEventListener('click', onHint); recoveryButton?.addEventListener('click', onRecoveryDownload);
    populationInput.addEventListener('change', onPopulationChange);
    movementInput.addEventListener('input', onMovementInput); nightInput.addEventListener('change', onNightChange);
    if (typeof ResizeObserver === 'function') { observer = new ResizeObserver(resize); observer.observe(canvas); }
    else { resizeFallback = true; window.addEventListener('resize', resize); }
    resize(); reset(); setStatus(startupStatusMessage, startupStatusTone); root.dataset.mothReady = 'true';
    context.registerCleanup(dispose, 'Moth Census canvas, animation, input and resize resources');
    context.signal.addEventListener('abort', dispose, { once: true });
    return { pause, resume, save: async () => { await saveQueue; }, dispose };
  }};
}
