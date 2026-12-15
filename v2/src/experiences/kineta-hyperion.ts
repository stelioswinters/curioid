import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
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
function kinetaLegacySnapshot(championsRaw: string | null, strideRaw: string | null): JsonValue {
  return { keys: [CHAMPIONS_KEY, STRIDE_KEY], championsRaw, strideRaw };
}
function createKinetaMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: KINETA_HYPERION_MANIFEST.storage.owner,
    sourceId: `localStorage:${CHAMPIONS_KEY}+${STRIDE_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: WORKSPACE_RECORD_ID,
    transformId: 'kineta-champions-stride.v1-to-workspace.v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('KINETA legacy snapshot must be an exact two-key record.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (!Array.isArray(source.keys) || source.keys.length !== 2 ||
          source.keys[0] !== CHAMPIONS_KEY || source.keys[1] !== STRIDE_KEY ||
          (source.championsRaw !== null && typeof source.championsRaw !== 'string') ||
          (source.strideRaw !== null && typeof source.strideRaw !== 'string')) {
        throw new Error('KINETA legacy snapshot does not match the declared source keys.');
      }
      if (source.championsRaw === null && source.strideRaw === null) {
        throw new Error('There is no KINETA legacy data to import.');
      }
      const champions = parseKinetaLegacyChampions(source.championsRaw as string | null);
      const stride = parseKinetaLegacyStrideRecord(source.strideRaw as string | null);
      if (!champions || stride === null) throw new Error('Legacy KINETA champions or Stride Trial record failed validation.');
      const payload: KinetaWorkspace = {
        format: 'curioid-kineta-hyperion',
        version: 1,
        champions,
        bestStrideRecord: stride,
        migrationSource: 'legacy-read-only-migration-v1',
      };
      return asJson(payload);
    },
    validate(destinationPayload: JsonValue): void {
      const loaded = validateKinetaWorkspace(destinationPayload);
      if (!loaded || loaded.migrationSource !== 'legacy-read-only-migration-v1') {
        throw new Error('The KINETA migration produced an invalid workspace.');
      }
    },
  };
}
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
      const migrationPanel = root.querySelector<HTMLElement>('[data-kineta-migration]');
      const migrationMessage = root.querySelector<HTMLElement>('[data-kineta-migration-message]');
      const migrationImportButton = root.querySelector<HTMLButtonElement>('[data-kineta-migration-import]');
      const migrationFreshButton = root.querySelector<HTMLButtonElement>('[data-kineta-migration-fresh]');
      const simulationLayout = root.querySelector<HTMLElement>('.kineta-layout');
      const saveButton = root.querySelector<HTMLButtonElement>('[data-kact="kineta-save"]');
      if (!migrationPanel || !migrationMessage || !migrationImportButton || !migrationFreshButton || !simulationLayout) {
        throw new Error('KINETA migration controls are missing.');
      }
      let payload: KinetaWorkspace = {
        format: 'curioid-kineta-hyperion', version: 1, champions: [], bestStrideRecord: 0, migrationSource: 'new-local-session',
      };
      let storedRecord: StoredRecord | null = null;
      let readOnly = false;
      let recoveryRaw: string | null = null;
      let migrationPending = false;
      let migrationPlan: OwnerMigrationPlan | null = null;
      let migrationPreview: OwnerMigrationPreview | null = null;
      let writeQueue: Promise<void> = Promise.resolve();
      const setStatus = (message: string, tone: 'good' | 'bad' | 'notice' = 'notice') => {
        if (status) { status.textContent = message; status.dataset.tone = tone; }
      };
      const setReadOnly = (message: string, raw: string | null) => {
        readOnly = true; recoveryRaw = raw;
        migrationPending = false;
        delete root.dataset.kinetaMigrationPending;
        simulationLayout.inert = false;
        migrationPanel.hidden = true;
        if (recoveryPanel) recoveryPanel.hidden = false;
        if (recoveryMessage) recoveryMessage.textContent = message;
        if (saveButton) saveButton.disabled = true;
        root.dataset.kinetaReadOnly = 'true'; setStatus(message, 'bad');
      };
      recoveryDownload?.addEventListener('click', () => { if (recoveryRaw !== null) downloadRecovery(recoveryRaw); });
      const readKinetaLegacySnapshot = (): { readonly championsRaw: string | null; readonly strideRaw: string | null } => {
        const legacy = readLegacyLocalStorageKeys(window.localStorage, [CHAMPIONS_KEY, STRIDE_KEY]);
        return {
          championsRaw: legacy.find(item => item.key === CHAMPIONS_KEY)?.value ?? null,
          strideRaw: legacy.find(item => item.key === STRIDE_KEY)?.value ?? null,
        };
      };
      try {
        storedRecord = await storage.getRecord(WORKSPACE_RECORD_ID);
        if (storedRecord) {
          const loaded = validateKinetaWorkspace(storedRecord.payload);
          if (!loaded) setReadOnly('The saved KINETA workspace is invalid. Download a recovery copy before making changes.', JSON.stringify(storedRecord.payload));
          else { payload = loaded; setStatus('Your KINETA workspace is ready.', 'good'); }
        } else {
          const { championsRaw, strideRaw } = readKinetaLegacySnapshot();
          const champions = parseKinetaLegacyChampions(championsRaw);
          const stride = parseKinetaLegacyStrideRecord(strideRaw);
          if (!champions || stride === null) {
            setReadOnly('Legacy KINETA data could not be validated. The original browser records are untouched. Download a recovery copy to continue safely.',
              JSON.stringify({ champions: championsRaw, bestStrideRecord: strideRaw }));
          } else {
            payload = { format: 'curioid-kineta-hyperion', version: 1, champions, bestStrideRecord: stride,
              migrationSource: championsRaw !== null || strideRaw !== null ? 'legacy-read-only-migration-v1' : 'new-local-session' };
            if (championsRaw !== null || strideRaw !== null) {
              migrationPlan = createKinetaMigrationPlan(storage);
              migrationPreview = await previewOwnerMigration(migrationPlan, kinetaLegacySnapshot(championsRaw, strideRaw));
              const concurrentRecord = migrationPreview.destinationSnapshot;
              if (concurrentRecord) {
                const concurrent = validateKinetaWorkspace(concurrentRecord.payload);
                if (concurrent) {
                  storedRecord = concurrentRecord;
                  payload = concurrent;
                  migrationPlan = null;
                  migrationPreview = null;
                  setStatus('A KINETA workspace created in another tab was preserved and loaded. The original records remain untouched.', 'good');
                } else {
                  setReadOnly('A KINETA workspace created in another tab is invalid. Its contents were preserved and no replacement was attempted.',
                    JSON.stringify(concurrentRecord.payload));
                }
              } else {
                migrationPending = true;
                root.dataset.kinetaMigrationPending = 'true';
                simulationLayout.inert = true;
                migrationMessage.textContent = 'Previous champions or a Stride Trial record were found. Choose whether to import both originals into this workspace or start fresh. The original keys will remain unchanged, and an owner-scoped rollback copy will be saved before import.';
                migrationPanel.hidden = false;
                setStatus('Previous KINETA records found. Review the import choice before playing or saving.', 'good');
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
          if (migrationPending) throw new Error('Choose whether to import the original champions and Stride record or start fresh first.');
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
      let runtime: ReturnType<typeof bindKineta> | null = null;
      const finishKinetaSelection = (nextRecord: StoredRecord, nextPayload: KinetaWorkspace, message: string): void => {
        storedRecord = nextRecord;
        payload = nextPayload;
        migrationPending = false;
        delete root.dataset.kinetaMigrationPending;
        migrationPanel.hidden = true;
        simulationLayout.inert = false;
        runtime = bindKineta(root, api);
        if (!runtime || typeof runtime !== 'object') throw new Error('KINETA simulation did not return its lifecycle controller.');
        setStatus(message, 'good');
      };
      const saveKinetaSafetySnapshot = async (snapshot: OwnerMigrationSafetySnapshot): Promise<void> => {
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
            throw new Error('The KINETA safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack ||
            readBack.ownerAppId !== KINETA_HYPERION_MANIFEST.storage.owner ||
            readBack.namespace !== KINETA_HYPERION_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== KINETA_HYPERION_MANIFEST.storage.schemaVersion ||
            !matches(readBack.payload)) {
          throw new Error('The KINETA safety snapshot failed owner/schema/payload read-back.');
        }
      };
      const readKinetaLegacySnapshotJson = (): JsonValue => {
        const { championsRaw, strideRaw } = readKinetaLegacySnapshot();
        return kinetaLegacySnapshot(championsRaw, strideRaw);
      };
      const importLegacyKinetaData = async (): Promise<void> => {
        if (!migrationPending || !migrationPlan || !migrationPreview) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        setStatus('Checking both original records and saving a recovery snapshot...', 'notice');
        try {
          const result = await executeOwnerMigration(migrationPlan, migrationPreview, {
            approved: true,
            readSourceSnapshot: async () => readKinetaLegacySnapshotJson(),
            persistSafetySnapshot: saveKinetaSafetySnapshot,
          });
          const imported = validateKinetaWorkspace(result.record.payload);
          if (!imported || imported.migrationSource !== 'legacy-read-only-migration-v1') {
            throw new Error('The imported KINETA workspace failed its app-specific validator.');
          }
          finishKinetaSelection(
            result.record,
            imported,
            'Legacy KINETA champions and Stride Trial record are ready. A same-owner rollback copy was saved; both original keys are unchanged.',
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown migration error.';
          const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
          if (stalePreview) {
            migrationImportButton.disabled = true;
            migrationFreshButton.disabled = false;
            setStatus('The original KINETA data or new workspace changed after review. Reload to review current data; nothing was overwritten.', 'bad');
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setStatus('Import did not complete. Both original KINETA records were left untouched. You can retry or start fresh. ' + message, 'bad');
          }
          console.error('[CURIOID] KINETA migration:', error);
        }
      };
      const startFreshKinetaWorkspace = async (): Promise<void> => {
        if (!migrationPending) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        try {
          const fresh: KinetaWorkspace = {
            format: 'curioid-kineta-hyperion', version: 1, champions: [], bestStrideRecord: 0, migrationSource: 'new-local-session',
          };
          const created = await storage.compareAndPut(WORKSPACE_RECORD_ID, null, asJson(fresh));
          if (created) {
            finishKinetaSelection(created, fresh, 'A fresh KINETA workspace is ready. Both original records remain untouched.');
            return;
          }
          const existing = await storage.getRecord(WORKSPACE_RECORD_ID);
          if (existing) {
            const concurrent = validateKinetaWorkspace(existing.payload);
            if (concurrent) finishKinetaSelection(existing, concurrent, 'A workspace created in another tab was preserved and loaded.');
            else setReadOnly('A KINETA workspace created in another tab is invalid. Its contents were preserved and no replacement was attempted.',
              JSON.stringify(existing.payload));
          } else throw new Error('The KINETA destination changed during first-use setup. Reload to review current data.');
        } catch (error) {
          migrationImportButton.disabled = false;
          migrationFreshButton.disabled = false;
          setStatus('A fresh KINETA workspace could not be created. Your previous champions and Stride record remain untouched. ' +
            (error instanceof Error ? error.message : 'Unknown storage error.'), 'bad');
        }
      };
      migrationImportButton.addEventListener('click', () => { void importLegacyKinetaData(); }, { signal: context.signal });
      migrationFreshButton.addEventListener('click', () => { void startFreshKinetaWorkspace(); }, { signal: context.signal });
      if (!migrationPending) {
        runtime = bindKineta(root, api);
        if (!runtime || typeof runtime !== 'object') throw new Error('KINETA simulation did not return its lifecycle controller.');
        if (!readOnly) setStatus(payload.migrationSource === 'legacy-read-only-migration-v1'
          ? 'Legacy KINETA champions and Stride Trial record are ready.'
          : 'Your KINETA workspace is ready.', 'good');
      }
      let disposed = false;
      const dispose = () => { if (disposed) return; disposed = true; runtime?.dispose?.(); };
      context.registerCleanup(dispose, 'KINETA simulation, observers and input listeners');
      context.signal.addEventListener('abort', dispose, { once: true });
      return { pause: () => runtime?.pause?.(), resume: () => runtime?.resume?.(), save: async () => { await writeQueue; }, dispose };
    },
  };
}
