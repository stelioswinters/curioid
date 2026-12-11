import type { ExperienceContext, ExperienceModule, ExperienceManifest } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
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
  version: '2.0.0',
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
  },
  nestedModeIds: [] as const,
});

function readBestChain(value: unknown): number {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 0;
  const candidate = (value as { bestChain?: unknown }).bestChain;
  return Number.isSafeInteger(candidate) && Number(candidate) >= 0 ? Number(candidate) : 0;
}

function readLegacyBestChain(): number | null {
  try {
    const legacy = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_BEST_KEY])[0]?.value;
    if (legacy === null || legacy === undefined || legacy.trim() === '') return null;
    const value = Number(legacy);
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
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
      if (!game || !ring || !pointer || !target || !oppositeTarget || !status || !roundLabel || !roundReadout || !missesLabel || !precisionLabel || !finalLabel || !scoreLabel || !chainLabel || !bestLabel || !progress || !startButton || !hitButton) {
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
      let pointerAngle = Math.random() * Math.PI * 2;
      let targetAngle = Math.random() * Math.PI * 2;
      let targetOrigin = targetAngle;
      let pendingSave = Promise.resolve();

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
        if (candidate <= best) return Promise.resolve();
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

      const loadAndMigrateBest = async (): Promise<void> => {
        const saved = await storage.get('best-chain');
        if (saved !== null) {
          best = readBestChain(saved);
          bestLabel.textContent = String(best);
          setStatus('Your 2.0 best-chain record is ready.');
          return;
        }
        const legacyBest = readLegacyBestChain();
        best = legacyBest ?? 0;
        bestLabel.textContent = String(best);
        if (legacyBest !== null) {
          await storage.put('best-chain', {
            bestChain: legacyBest,
            source: 'legacy-read-only-migration',
            updatedAt: new Date().toISOString(),
          });
          setStatus('Your original best chain was copied into 2.0. The original record was left untouched.', 'good');
        } else {
          setStatus('Ready. Your original edition and its saved data remain available.');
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
      startButton.addEventListener('click', onStart);
      hitButton.addEventListener('click', onHit);
      game.addEventListener('keydown', onKeyDown);

      context.registerCleanup(() => {
        disposed = true;
        running = false;
        stopFrame();
        startButton.removeEventListener('click', onStart);
        hitButton.removeEventListener('click', onHit);
        game.removeEventListener('keydown', onKeyDown);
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
