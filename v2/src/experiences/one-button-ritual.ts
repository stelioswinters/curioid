import type { ExperienceContext, ExperienceModule, ExperienceManifest } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';
import {
  evaluateRitualHit,
  normalizeRitualAngle,
  ritualRoundDynamics,
} from './one-button-ritual-engine.ts';

const LEGACY_BEST_KEY = 'curioid-ritual-best-chain-v4';
const INITIAL_ROUNDS = 50;
const MAX_ROUNDS = 200;
const SAVE_LOCK = 'curioid:one-button-ritual:best-chain:v1';

export const ONE_BUTTON_RITUAL_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'one-button-ritual',
  title: 'One-Button Ritual',
  summary: 'A moving mark, one precise press, and a machine that gets less forgiving every round.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'games',
  entry: 'one-button-ritual',
  routeAliases: ['one-button-ritual', 'original.html#curioid=one-button-ritual'],
  capabilities: ['storage'] as const,
  presentations: ['standalone'] as const,
  storage: {
    owner: 'one-button-ritual',
    namespace: 'one-button-ritual/records',
    schemaVersion: 1,
    migrationIds: ['legacy-best-chain-v4'],
    legacySources: [{
      kind: 'local-storage',
      name: LEGACY_BEST_KEY,
      access: 'read-only',
      notes: 'Legacy best chain. Read only; never overwritten or deleted.',
    }] as const,
  },
  nestedModeIds: [] as const,
});

function isValidBestChainRecord(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = (value as { bestChain?: unknown }).bestChain;
  return Number.isSafeInteger(candidate) && Number(candidate) >= 0;
}

function readBestChain(value: unknown): number {
  if (!isValidBestChainRecord(value)) return 0;
  return Number((value as { bestChain: number }).bestChain);
}

interface LegacyBestChainRead {
  readonly rawValue: string | null;
  readonly best: number;
  readonly invalid: boolean;
}

function readLegacyBestChain(): LegacyBestChainRead {
  try {
    const rawValue = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_BEST_KEY])[0]?.value ?? null;
    if (rawValue === null) return { rawValue: null, best: 0, invalid: false };
    if (rawValue.trim() === '') return { rawValue, best: 0, invalid: true };
    const value = Number(rawValue);
    const valid = Number.isSafeInteger(value) && value >= 0;
    return { rawValue, best: valid ? value : 0, invalid: !valid };
  } catch {
    return { rawValue: null, best: 0, invalid: true };
  }
}

function legacyBestSnapshot(rawValue: string | null): JsonValue {
  return { key: LEGACY_BEST_KEY, rawValue };
}

function createOneButtonRitualMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: ONE_BUTTON_RITUAL_MANIFEST.storage.owner,
    sourceId: `localStorage:${LEGACY_BEST_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: 'best-chain',
    transformId: 'one-button-ritual-best-chain.v4-to-v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('The One-Button Ritual legacy snapshot must be an exact key/value object.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (source.key !== LEGACY_BEST_KEY || (source.rawValue !== null && typeof source.rawValue !== 'string')) {
        throw new Error('The One-Button Ritual legacy snapshot does not match the declared source key.');
      }
      const rawValue = source.rawValue as string | null;
      const best = rawValue === null || rawValue.trim() === '' ? null : Number(rawValue);
      if (!Number.isSafeInteger(best) || Number(best) < 1) {
        throw new Error('The One-Button Ritual legacy score is invalid or does not contain a best chain to import.');
      }
      return { bestChain: Number(best), source: 'legacy-read-only-migration' };
    },
    validate(destinationPayload: JsonValue): void {
      if (!destinationPayload || typeof destinationPayload !== 'object' || Array.isArray(destinationPayload)) {
        throw new TypeError('The imported One-Button Ritual profile must be an object.');
      }
      const value = destinationPayload as { [key: string]: JsonValue };
      if (!Number.isSafeInteger(value.bestChain) || Number(value.bestChain) < 1 ||
          value.source !== 'legacy-read-only-migration') {
        throw new Error('The One-Button Ritual migration did not produce a valid v1 best-chain record.');
      }
    },
  };
}

export function createOneButtonRitualModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const game = root.querySelector<HTMLElement>('[data-ritual-game]');
      const ring = root.querySelector<HTMLElement>('[data-ritual-ring]');
      const pointer = root.querySelector<HTMLElement>('[data-ritual-pointer]');
      const target = root.querySelector<HTMLElement>('[data-ritual-target]');
      const oppositeTarget = root.querySelector<HTMLElement>('[data-ritual-target-opposite]');
      const status = root.querySelector<HTMLElement>('[data-ritual-status]');
      const roundLabel = root.querySelector<HTMLElement>('[data-ritual-round]');
      const roundReadout = root.querySelector<HTMLElement>('[data-ritual-round-readout]');
      const missesLabel = root.querySelector<HTMLElement>('[data-ritual-misses]');
      const precisionLabel = root.querySelector<HTMLElement>('[data-ritual-precision]');
      const finalLabel = root.querySelector<HTMLElement>('[data-ritual-final]');
      const scoreLabel = root.querySelector<HTMLElement>('[data-ritual-score]');
      const chainLabel = root.querySelector<HTMLElement>('[data-ritual-chain]');
      const bestLabel = root.querySelector<HTMLElement>('[data-ritual-best]');
      const progress = root.querySelector<HTMLElement>('[data-ritual-progress]');
      const startButton = root.querySelector<HTMLButtonElement>('[data-ritual-start]');
      const hitButton = root.querySelector<HTMLButtonElement>('[data-ritual-hit]');
      const migrationPanel = root.querySelector<HTMLElement>('[data-ritual-migration]');
      const migrationMessage = root.querySelector<HTMLElement>('[data-ritual-migration-message]');
      const migrationImportButton = root.querySelector<HTMLButtonElement>('[data-ritual-migration-import]');
      const migrationFreshButton = root.querySelector<HTMLButtonElement>('[data-ritual-migration-fresh]');
      if (!game || !ring || !pointer || !target || !oppositeTarget || !status || !roundLabel || !roundReadout || !missesLabel || !precisionLabel || !finalLabel || !scoreLabel || !chainLabel || !bestLabel || !progress || !startButton || !hitButton || !migrationPanel || !migrationMessage || !migrationImportButton || !migrationFreshButton) {
        throw new Error('One-Button Ritual is missing a required interface element.');
      }

      let disposed = false;
      let paused = false;
      let running = false;
      let completed = false;
      let frameId = 0;
      let lastFrame = 0;
      let roundStartedAt = 0;
      let lastHitAt = 0;
      let totalRounds = INITIAL_ROUNDS;
      let round = 1;
      let score = 0;
      let chain = 0;
      let misses = 0;
      const precisionSamples: number[] = [];
      let pausedAt = 0;
      let best = 0;
      let readOnly = false;
      let pointerAngle = Math.random() * Math.PI * 2;
      let targetAngle = Math.random() * Math.PI * 2;
      let targetOrigin = targetAngle;
      let pendingSave = Promise.resolve();
      let migrationPending = false;
      let migrationPlan: OwnerMigrationPlan | null = null;
      let migrationPreview: OwnerMigrationPreview | null = null;

      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      const paint = () => {
        const dynamics = ritualRoundDynamics(round, totalRounds);
        const spanDegrees = Math.max(8, dynamics.windowWidth * 180 / Math.PI);
        const startDegrees = -spanDegrees / 2;
        const arc = `conic-gradient(from ${startDegrees}deg,#d5ff64 0deg ${spanDegrees}deg,transparent ${spanDegrees}deg 360deg)`;
        target.style.background = arc;
        oppositeTarget.style.background = arc;
        pointer.style.transform = 'rotate(' + pointerAngle + 'rad)';
        target.style.transform = 'rotate(' + targetAngle + 'rad)';
        pointer.dataset.angle = String(pointerAngle);
        target.dataset.angle = String(targetAngle);
        oppositeTarget.hidden = !dynamics.dualLock;
        oppositeTarget.style.transform = 'rotate(' + normalizeRitualAngle(targetAngle + Math.PI) + 'rad)';
        oppositeTarget.dataset.angle = String(normalizeRitualAngle(targetAngle + Math.PI));
        roundLabel.textContent = String(round).padStart(2, '0') + ' / ' + String(totalRounds);
        roundReadout.textContent = round + ' / ' + totalRounds;
        scoreLabel.textContent = String(score);
        chainLabel.textContent = String(chain);
        bestLabel.textContent = String(best);
        missesLabel.textContent = String(misses);
        precisionLabel.textContent = precisionSamples.length
          ? Math.round(precisionSamples.reduce((sum, value) => sum + value, 0) / precisionSamples.length) + '%'
          : 'N/A';
        finalLabel.textContent = dynamics.dualLock ? 'DUAL LOCK ACTIVE' : (round >= Math.ceil(totalRounds * 0.36) ? 'TARGETS ACCELERATING' : 'SINGLE LOCK');
        progress.style.width = (round / totalRounds * 100) + '%';
        ring.dataset.dualLock = dynamics.dualLock ? 'true' : 'false';
        game.dataset.round = String(round);
        game.dataset.dualLock = dynamics.dualLock ? 'true' : 'false';
      };

      const saveBestChain = (candidate: number): Promise<void> => {
        if (candidate <= best || migrationPending || readOnly) return Promise.resolve();
        const locks = window.navigator.locks;
        if (!locks?.request) {
          setStatus('Your run is safe, but this browser cannot confirm a cross-tab best-score save.', 'bad');
          return Promise.resolve();
        }
        pendingSave = pendingSave.then(async () => {
          await locks.request(SAVE_LOCK, async () => {
            const previous = readBestChain(await storage.get('best-chain'));
            const next = Math.max(previous, candidate);
            if (next > previous) {
              await storage.put('best-chain', {
                bestChain: next,
                source: '2.0',
                updatedAt: new Date().toISOString(),
              });
            }
            best = Math.max(best, next);
            bestLabel.textContent = String(best);
          });
        }).catch((error: unknown) => {
          setStatus('The best-score save could not be confirmed. Your previous record was left intact.', 'bad');
          console.error('[CURIOID] One-Button Ritual save failed:', error);
        });
        return pendingSave;
      };

      const saveMigrationSafetySnapshot = async (snapshot: OwnerMigrationSafetySnapshot): Promise<void> => {
        const id = `migration-safety-${snapshot.sourceSnapshotSha256.slice(0, 12)}-${snapshot.destinationPayloadSha256.slice(0, 12)}`;
        const json = JSON.parse(JSON.stringify(snapshot)) as JsonValue;
        const matches = (value: JsonValue): boolean => {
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
          if (!existing || !matches(existing.payload)) {
            throw new Error('The One-Button Ritual safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack ||
            readBack.ownerAppId !== ONE_BUTTON_RITUAL_MANIFEST.storage.owner ||
            readBack.namespace !== ONE_BUTTON_RITUAL_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== ONE_BUTTON_RITUAL_MANIFEST.storage.schemaVersion ||
            !matches(readBack.payload)) {
          throw new Error('The One-Button Ritual safety snapshot failed owner/schema/payload read-back.');
        }
      };

      const finishProfileSelection = (nextBest: number, message: string, tone: 'normal' | 'good' | 'bad' = 'good'): void => {
        best = nextBest;
        bestLabel.textContent = String(best);
        migrationPending = false;
        migrationPanel.hidden = true;
        startButton.disabled = false;
        migrationImportButton.disabled = false;
        migrationFreshButton.disabled = false;
        setStatus(message, tone);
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
          const imported = readBestChain(result.record.payload);
          if (imported < 1) throw new Error('The imported One-Button Ritual best chain failed its app-specific validator.');
          finishProfileSelection(
            imported,
            'Previous best chain imported and verified. A same-owner rollback copy was saved; the original legacy key is unchanged.',
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown migration error.';
          const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
          if (stalePreview) {
            migrationImportButton.disabled = true;
            migrationFreshButton.disabled = false;
            setStatus('The old score or new profile changed after review. Reload to review the current data, or start fresh; nothing was overwritten.', 'bad');
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setStatus('Import did not complete. The original score was left untouched. You can retry or start a fresh profile. ' + message, 'bad');
          }
          console.error('[CURIOID] One-Button Ritual migration:', error);
        }
      };

      const startFreshProfile = async (): Promise<void> => {
        if (disposed || !migrationPending) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        try {
          const fresh = { bestChain: 0, source: '2.1-fresh' };
          const created = await storage.compareAndPut('best-chain', null, fresh);
          if (created) {
            finishProfileSelection(0, 'A fresh One-Button Ritual profile is ready. The original legacy score remains untouched.');
            return;
          }
          const existing = await storage.getRecord('best-chain');
          if (existing && isValidBestChainRecord(existing.payload)) {
            finishProfileSelection(readBestChain(existing.payload), 'A profile created in another tab was preserved and loaded.');
          } else if (existing) {
            readOnly = true;
            finishProfileSelection(0, 'A profile created in another tab contains an invalid record. It was preserved and this session is read-only.', 'bad');
          } else {
            setStatus('A fresh profile could not be created. The original score remains untouched.', 'bad');
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
          }
        } catch (error) {
          migrationImportButton.disabled = false;
          migrationFreshButton.disabled = false;
          setStatus('A fresh profile could not be created. Your previous score remains untouched. ' + (error instanceof Error ? error.message : 'Unknown storage error.'), 'bad');
        }
      };

      const loadAndMigrateBest = async (): Promise<void> => {
        startButton.disabled = true;
        try {
          const saved = await storage.getRecord('best-chain');
          if (saved) {
            if (!isValidBestChainRecord(saved.payload)) {
              readOnly = true;
              finishProfileSelection(0, 'The saved best-chain record is invalid. It was preserved and this session is read-only.', 'bad');
            } else {
              finishProfileSelection(readBestChain(saved.payload), 'Your 2.1 best-chain record is ready on this device.');
            }
            return;
          }
          const legacy = readLegacyBestChain();
          if (!legacy.invalid && legacy.best > 0) {
            migrationPlan = createOneButtonRitualMigrationPlan(storage);
            migrationPreview = await previewOwnerMigration(migrationPlan, legacyBestSnapshot(legacy.rawValue));
            if (migrationPreview.destinationSnapshot) {
              if (isValidBestChainRecord(migrationPreview.destinationSnapshot.payload)) {
                finishProfileSelection(
                  readBestChain(migrationPreview.destinationSnapshot.payload),
                  'A best-chain record created in another tab was preserved and loaded.',
                );
              } else {
                readOnly = true;
                finishProfileSelection(0, 'A best-chain record created in another tab is invalid. It was preserved and this session is read-only.', 'bad');
              }
              migrationPlan = null;
              migrationPreview = null;
              return;
            }
            migrationPending = true;
            migrationMessage.textContent = `A previous best chain of ${legacy.best} was found. Choose whether to import it into this workspace or start fresh. The original score will not be changed, and an owner-scoped rollback copy will be saved before import.`;
            migrationPanel.hidden = false;
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setStatus('Previous best found. Review the import choice before starting a new run.');
            return;
          }
          const fresh = { bestChain: 0, source: '2.1-fresh' };
          const created = await storage.compareAndPut('best-chain', null, fresh);
          if (created) {
            finishProfileSelection(0, legacy.invalid
              ? 'A new local record is ready. The invalid legacy score was left untouched.'
              : 'Ready. Your original edition and its saved data remain available.');
            return;
          }
          const concurrent = await storage.getRecord('best-chain');
          if (concurrent) {
            finishProfileSelection(readBestChain(concurrent.payload), 'A record created in another tab was preserved and loaded.');
          } else {
            setStatus('One-Button Ritual could not safely initialise its local record. No existing data was changed.', 'bad');
          }
        } catch (error) {
          startButton.disabled = true;
          setStatus('Local best-score storage could not be prepared. Existing data was not changed. ' + (error instanceof Error ? error.message : 'Unknown storage error.'), 'bad');
          console.error('[CURIOID] One-Button Ritual storage:', error);
        }
      };

      const stopFrame = () => {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
      };

      const scheduleFrame = () => {
        if (disposed || paused || !running || frameId) return;
        lastFrame = performance.now();
        frameId = requestAnimationFrame(tick);
      };

      const configureRound = () => {
        targetOrigin = Math.random() * Math.PI * 2;
        targetAngle = targetOrigin;
        roundStartedAt = performance.now();
        paint();
      };

      const tick = (now: number) => {
        frameId = 0;
        if (disposed || paused || !running) return;
        const elapsed = Math.min(0.04, Math.max(0.001, (now - lastFrame) / 1000));
        lastFrame = now;
        const dynamics = ritualRoundDynamics(round, totalRounds);
        const direction = round < 20 ? 1 : (Math.sin(now * 0.00055 + round * 0.71) > 0.12 ? 1 : -1);
        pointerAngle = normalizeRitualAngle(pointerAngle + elapsed * dynamics.pointerSpeed * direction);
        const targetElapsed = (now - roundStartedAt) / 1000;
        const targetDirection = round % 2 === 1 ? 1 : -1;
        targetAngle = normalizeRitualAngle(targetOrigin + targetElapsed * dynamics.targetSpeed * targetDirection);
        paint();
        frameId = requestAnimationFrame(tick);
      };

      const begin = (nextRitual = false) => {
        if (migrationPending || startButton.disabled || disposed) return;
        stopFrame();
        if (nextRitual) totalRounds = Math.min(MAX_ROUNDS, totalRounds + 10);
        round = 1;
        pointerAngle = Math.random() * Math.PI * 2;
        score = 0;
        chain = 0;
        misses = 0;
        precisionSamples.length = 0;
        completed = false;
        running = true;
        lastHitAt = 0;
        startButton.hidden = true;
        hitButton.disabled = false;
        setStatus('Follow the moving mark. Press once when the pointer reaches it.');
        configureRound();
        scheduleFrame();
        hitButton.focus({ preventScroll: true });
      };

      const hit = () => {
        if (!running || completed || paused || disposed) return;
        const now = performance.now();
        if (now - lastHitAt < 120) return;
        lastHitAt = now;
        const dynamics = ritualRoundDynamics(round, totalRounds);
        const result = evaluateRitualHit(pointerAngle, targetAngle, dynamics.tolerance);
        if (result.success) {
          score += 1;
          chain += 1;
          precisionSamples.push(Math.round(result.accuracy * 100));
          void saveBestChain(chain);
          setStatus(dynamics.dualLock
            ? (result.accuracy > 0.72 ? 'Both marks aligned. Clean dual lock.' : 'Dual lock confirmed.')
            : (result.accuracy > 0.82 ? 'Clean. Too clean.' : result.accuracy > 0.42 ? 'Accepted.' : 'Barely accepted.'), 'good');
        } else {
          chain = 0;
          misses += 1;
          setStatus(dynamics.dualLock ? 'The two marks missed together.' : 'Missed. Follow the moving mark.', 'bad');
        }
        if (round >= totalRounds) {
          running = false;
          completed = true;
          hitButton.disabled = true;
          startButton.hidden = false;
          startButton.textContent = totalRounds < MAX_ROUNDS ? 'Play again (+10 rounds)' : 'Restart at 200 rounds';
          progress.style.width = '100%';
          setStatus('Ritual complete. ' + score + ' / ' + totalRounds + ' marks, ' + misses + ' misses, and ' + (precisionSamples.length ? Math.round(precisionSamples.reduce((sum, value) => sum + value, 0) / precisionSamples.length) + '% average precision.' : 'no precision score.'), 'good');
          paint();
          return;
        }
        round += 1;
        configureRound();
      };

      const onStart = () => begin(completed);
      const onHit = () => hit();
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.code !== 'Space' || event.repeat || !running || !game.contains(document.activeElement)) return;
        event.preventDefault();
        hit();
      };
      const migrationImportClick = (): void => { void importLegacyBest(); };
      const migrationFreshClick = (): void => { void startFreshProfile(); };
      startButton.addEventListener('click', onStart);
      hitButton.addEventListener('click', onHit);
      game.addEventListener('keydown', onKeyDown);
      migrationImportButton.addEventListener('click', migrationImportClick);
      migrationFreshButton.addEventListener('click', migrationFreshClick);

      context.registerCleanup(() => {
        disposed = true;
        running = false;
        stopFrame();
        startButton.removeEventListener('click', onStart);
        hitButton.removeEventListener('click', onHit);
        game.removeEventListener('keydown', onKeyDown);
        migrationImportButton.removeEventListener('click', migrationImportClick);
        migrationFreshButton.removeEventListener('click', migrationFreshClick);
      }, 'One-Button Ritual controls and animation');

      await loadAndMigrateBest();
      paint();

      return {
        pause() {
          if (paused || disposed) return;
          paused = true;
          pausedAt = performance.now();
          stopFrame();
          setStatus('Paused while this page is in the background.');
        },
        resume() {
          if (!paused || disposed) return;
          paused = false;
          if (pausedAt > 0) {
            roundStartedAt += performance.now() - pausedAt;
            pausedAt = 0;
          }
          if (running) scheduleFrame();
          setStatus('Back in the ritual. Find the moving mark.');
        },
        async save() {
          await pendingSave;
          if (chain > best) await saveBestChain(chain);
        },
        async dispose() {
          disposed = true;
          running = false;
          stopFrame();
          await pendingSave;
        },
      };
    },
  };
}
