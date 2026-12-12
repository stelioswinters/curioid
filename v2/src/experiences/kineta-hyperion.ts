import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import { bindKineta } from './kineta-hyperion-engine.js';

export const KINETA_HYPERION_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'kineta-hyperion',
  title: 'KINETA // HYPERION',
  summary: 'A six-mode artificial-life laboratory for evolving creatures, physics, cellular patterns, particle interactions and living ecosystems.',
  version: '2.1.0', coreApiVersion: '2.0', category: 'web-experiments', entry: 'kineta-hyperion',
  routeAliases: ['kineta-hyperion', 'original.html#curioid=kineta-hyperion'],
  capabilities: ['storage', 'graphics', 'files'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'kineta-hyperion', namespace: 'kineta-hyperion/workspace', schemaVersion: 1,
    migrationIds: ['kineta-hyperion-local-storage-v1'],
    legacySources: [
      { kind: 'local-storage', name: 'kineta-hyperion-champions-v1', access: 'read-only' },
      { kind: 'local-storage', name: 'kineta-hyperion-stride-record', access: 'read-only' },
    ] as const,
  },
  nestedModeIds: [] as const,
});

export interface KinetaGenome {
  hue: number;
  nodes: Array<{ ox: number; oy: number; mass: number; r: number; grip: number }>;
  springs: Array<{ a: number; b: number; rest: number; [key: string]: unknown }>;
}
export interface KinetaChampion { name: string; savedAt: string; genome: KinetaGenome; }
export interface KinetaWorkspace {
  format: 'curioid-kineta-hyperion'; version: 1; champions: KinetaChampion[];
  bestStrideRecord: number; migrationSource: string;
}

const CHAMPIONS_KEY = 'kineta-hyperion-champions-v1';
const STRIDE_KEY = 'kineta-hyperion-stride-record';
const WORKSPACE_RECORD_ID = 'workspace';
const MAX_CHAMPIONS = 8;
const MAX_CHAMPION_BYTES = 256 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function validGenome(value: unknown): value is KinetaGenome {
  if (!isPlainRecord(value)) return false;
  const nodes = value.nodes;
  const springs = value.springs;
  if (!Array.isArray(nodes) || !Array.isArray(springs)) return false;
  if (typeof value.hue !== 'number' || !Number.isFinite(value.hue) ||
      nodes.length < 3 || nodes.length > 10 || springs.length < 2 || springs.length > 18) return false;
  if (!nodes.every(node => isPlainRecord(node) &&
    ['ox', 'oy', 'mass', 'r', 'grip'].every(key => Number.isFinite(Number(node[key]))) &&
    Number(node.mass) > 0 && Number(node.r) > 0)) return false;
  return springs.every(spring => isPlainRecord(spring) &&
    Number.isInteger(Number(spring.a)) && Number.isInteger(Number(spring.b)) &&
    Number(spring.a) >= 0 && Number(spring.b) >= 0 &&
    Number(spring.a) < nodes.length && Number(spring.b) < nodes.length &&
    spring.a !== spring.b && Number.isFinite(Number(spring.rest)) && Number(spring.rest) > 0);
}
function cleanChampions(value: unknown): KinetaChampion[] | null {
  if (!Array.isArray(value) || value.length > MAX_CHAMPIONS) return null;
  const result: KinetaChampion[] = [];
  for (const [index, item] of value.entries()) {
    if (!isPlainRecord(item) || !validGenome(item.genome)) return null;
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 80) : 'Champion ' + (index + 1);
    const savedAt = typeof item.savedAt === 'string' && Number.isFinite(Date.parse(item.savedAt)) ? item.savedAt : new Date(0).toISOString();
    result.push({ name, savedAt, genome: JSON.parse(JSON.stringify(item.genome)) as KinetaGenome });
  }
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > MAX_CHAMPION_BYTES) return null;
  return result;
}
export function parseKinetaLegacyChampions(raw: string | null): KinetaChampion[] | null {
  if (raw === null) return [];
  if (raw.length > MAX_CHAMPION_BYTES) return null;
  try { return cleanChampions(JSON.parse(raw)); } catch { return null; }
}
export function parseKinetaLegacyStrideRecord(raw: string | null): number | null {
  if (raw === null) return 0;
  if (raw.length > 256) return null;
  let candidate: unknown = raw.trim();
  try { candidate = JSON.parse(raw); } catch { /* Older builds stored a plain numeric string. */ }
  if (isPlainRecord(candidate)) candidate = candidate.best ?? candidate.bestDistance ?? candidate.distance ?? candidate.record;
  if (typeof candidate === 'string' && candidate.trim() !== '') candidate = Number(candidate);
  if (typeof candidate !== 'number' || !Number.isFinite(candidate) || candidate < 0 || candidate > 10000000) return null;
  return candidate;
}
export function validateKinetaWorkspace(value: unknown): KinetaWorkspace | null {
  if (!isPlainRecord(value) || value.format !== 'curioid-kineta-hyperion' || value.version !== 1) return null;
  const champions = cleanChampions(value.champions);
  if (!champions || typeof value.bestStrideRecord !== 'number' || !Number.isFinite(value.bestStrideRecord) ||
      value.bestStrideRecord < 0 || value.bestStrideRecord > 10000000 || typeof value.migrationSource !== 'string') return null;
  return { format: 'curioid-kineta-hyperion', version: 1, champions, bestStrideRecord: value.bestStrideRecord,
    migrationSource: value.migrationSource.slice(0, 80) };
}
function asJson(value: KinetaWorkspace): JsonValue { return JSON.parse(JSON.stringify(value)) as JsonValue; }
function downloadRecovery(raw: string): void {
  const blob = new Blob([raw], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'kineta-hyperion-recovery.json'; link.hidden = true;
  document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function createKinetaHyperionModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const status = root.querySelector<HTMLElement>('[data-kstatus]');
      const recoveryPanel = root.querySelector<HTMLElement>('[data-kineta-recovery]');
      const recoveryMessage = root.querySelector<HTMLElement>('[data-kineta-recovery-message]');
      const recoveryDownload = root.querySelector<HTMLButtonElement>('[data-kineta-recovery-download]');
      const saveButton = root.querySelector<HTMLButtonElement>('[data-kact="kineta-save"]');
      let payload: KinetaWorkspace = {
        format: 'curioid-kineta-hyperion', version: 1, champions: [], bestStrideRecord: 0, migrationSource: 'new-local-session',
      };
      let storedRecord: StoredRecord | null = null;
      let readOnly = false;
      let recoveryRaw: string | null = null;
      let writeQueue: Promise<void> = Promise.resolve();
      const setStatus = (message: string, tone: 'good' | 'bad' | 'notice' = 'notice') => {
        if (status) { status.textContent = message; status.dataset.tone = tone; }
      };
      const setReadOnly = (message: string, raw: string | null) => {
        readOnly = true; recoveryRaw = raw;
        if (recoveryPanel) recoveryPanel.hidden = false;
        if (recoveryMessage) recoveryMessage.textContent = message;
        if (saveButton) saveButton.disabled = true;
        root.dataset.kinetaReadOnly = 'true'; setStatus(message, 'bad');
      };
      recoveryDownload?.addEventListener('click', () => { if (recoveryRaw !== null) downloadRecovery(recoveryRaw); });
      try {
        storedRecord = await storage.getRecord(WORKSPACE_RECORD_ID);
        if (storedRecord) {
          const loaded = validateKinetaWorkspace(storedRecord.payload);
          if (!loaded) setReadOnly('The saved KINETA workspace is invalid. Download a recovery copy before making changes.', JSON.stringify(storedRecord.payload));
          else { payload = loaded; setStatus('Your KINETA workspace is ready.', 'good'); }
        } else {
          const legacy = readLegacyLocalStorageKeys(window.localStorage, [CHAMPIONS_KEY, STRIDE_KEY]);
          const championsRaw = legacy.find(item => item.key === CHAMPIONS_KEY)?.value ?? null;
          const strideRaw = legacy.find(item => item.key === STRIDE_KEY)?.value ?? null;
          const champions = parseKinetaLegacyChampions(championsRaw);
          const stride = parseKinetaLegacyStrideRecord(strideRaw);
          if (!champions || stride === null) {
            setReadOnly('Legacy KINETA data could not be validated. The original browser records are untouched. Download a recovery copy to continue safely.',
              JSON.stringify({ champions: championsRaw, bestStrideRecord: strideRaw }));
          } else {
            payload = { format: 'curioid-kineta-hyperion', version: 1, champions, bestStrideRecord: stride,
              migrationSource: championsRaw !== null || strideRaw !== null ? 'legacy-read-only-migration-v1' : 'new-local-session' };
            if (championsRaw !== null || strideRaw !== null) {
              const migrated = await storage.compareAndPut(WORKSPACE_RECORD_ID, null, asJson(payload));
              if (!migrated) {
                storedRecord = await storage.getRecord(WORKSPACE_RECORD_ID);
                const concurrent = storedRecord ? validateKinetaWorkspace(storedRecord.payload) : null;
                if (concurrent) { payload = concurrent; setStatus('A newer KINETA workspace was already saved in another tab. It was kept.', 'good'); }
                else setReadOnly('KINETA data changed during first-use migration. Original records remain untouched.',
                  JSON.stringify({ champions: championsRaw, bestStrideRecord: strideRaw }));
              } else {
                storedRecord = migrated;
                setStatus('Your legacy champions and Stride Trial record were copied into the CURIOID workspace. Original records remain untouched.', 'good');
              }
            } else setStatus('A new local KINETA workspace is ready.', 'good');
          }
        }
      } catch (error) {
        setReadOnly('KINETA could not safely read the current workspace. Original data was not changed. Download a recovery copy if its bytes are available.', recoveryRaw);
        console.error('[CURIOID] KINETA storage recovery:', error);
      }
      const persist = <T>(update: (current: KinetaWorkspace) => { payload: KinetaWorkspace; result: T }): Promise<T> => {
        const operation = writeQueue.then(async () => {
          if (readOnly) throw new Error('This KINETA workspace is read-only until its saved data is recovered.');
          const updated = update(payload);
          const saved = await storage.compareAndPut(WORKSPACE_RECORD_ID, storedRecord?.updatedAt ?? null, asJson(updated.payload));
          if (!saved) {
            const latest = await storage.getRecord(WORKSPACE_RECORD_ID).catch(() => null);
            setReadOnly('The KINETA workspace changed in another tab. The newer record was preserved and this copy is read-only.',
              latest ? JSON.stringify(latest.payload) : JSON.stringify(payload));
            throw new Error('The saved KINETA workspace changed. The newer record was preserved.');
          }
          payload = updated.payload; storedRecord = saved; setStatus('KINETA workspace saved locally.', 'good');
          return updated.result;
        });
        writeQueue = operation.then(() => undefined, () => undefined);
        return operation;
      };
      const api = {
        get champions() { return payload.champions; },
        get bestStrideRecord() { return payload.bestStrideRecord; },
        isReadOnly: () => readOnly,
        toast(message: string) { setStatus(message, 'notice'); },
        saveArtifact(blob: Blob, filename: string) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a'); link.href = url; link.download = filename; link.hidden = true;
          document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1200);
        },
        async saveChampions(champions: KinetaChampion[]): Promise<boolean> {
          const clean = cleanChampions(champions);
          if (!clean) return false;
          return persist(current => ({ payload: { ...current, champions: clean, migrationSource: 'curioid-2.1' }, result: true }));
        },
        async updateStrideRecord(metres: number): Promise<{ best: number; isNewRecord: boolean }> {
          if (!Number.isFinite(metres) || metres < 0 || metres > 10000000) throw new TypeError('Stride distance is invalid.');
          return persist(current => {
            const best = Math.max(current.bestStrideRecord, metres);
            return { payload: { ...current, bestStrideRecord: best, migrationSource: 'curioid-2.1' },
              result: { best, isNewRecord: metres > current.bestStrideRecord } };
          });
        },
      };
      const runtime = bindKineta(root, api);
      if (!runtime || typeof runtime !== 'object') throw new Error('KINETA simulation did not return its lifecycle controller.');
      if (!readOnly) setStatus(payload.migrationSource === 'legacy-read-only-migration-v1'
        ? 'Legacy KINETA champions and Stride Trial record are ready.'
        : 'Your KINETA workspace is ready.', 'good');
      let disposed = false;
      const dispose = () => { if (disposed) return; disposed = true; runtime.dispose?.(); };
      context.registerCleanup(dispose, 'KINETA simulation, observers and input listeners');
      context.signal.addEventListener('abort', dispose, { once: true });
      return { pause: () => runtime.pause?.(), resume: () => runtime.resume?.(), save: async () => { await writeQueue; }, dispose };
    },
  };
}
