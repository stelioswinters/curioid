import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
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
  CURIOID_LEGACY_DATABASES,
  readLegacyDatabaseRecords,
  readLegacyLocalStorageKeys,
} from '../lib/storage/legacy-readers.ts';
import { CURIOID_COLOR_API } from '../lib/color-science.ts';
import { bindOsFullscreen } from '../lib/umbra-fullscreen.ts';
import { UMBRA_RUNTIME_INTEGRITY, UMBRA_STYLES_INTEGRITY } from '../lib/generated/umbra-integrity.ts';

const LEGACY_DATABASE = 'curioid-umbra-studio-v1';
const LEGACY_APPEARANCE_KEY = 'curioid-umbra-appearance-v1';
const LEGACY_ARCADE_KEY = 'curioid-umbra-arcade-scores-v1';
const MAX_PROJECT_BYTES = 48_000_000;
const MAX_BACKUP_BYTES = 24 * 1024 * 1024;
const MAX_AUTO_BACKUPS = 8;
const APPEARANCE_THEMES = new Set(['signal', 'violet', 'ice']);
const PREFERENCE_KEYS = new Set([LEGACY_APPEARANCE_KEY, LEGACY_ARCADE_KEY]);
const RUNTIME_URL = '/curioid/generated/umbra-runtime.js';
const STYLES_URL = '/curioid/generated/umbra-studio.css';

export const UMBRA_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'umbra-os',
  title: 'UMBRA Studio',
  summary: 'A focused, local image studio for layers, masks, painting, selections, transforms, filters and editable project export.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'digital-art',
  entry: 'umbra-studio',
  routeAliases: ['umbra-os', 'original.html#curioid=umbra-os'],
  capabilities: ['storage', 'files', 'graphics'] as const,
  presentations: ['standalone'] as const,
  storage: {
    owner: 'umbra-os',
    namespace: 'umbra-os/workspace',
    schemaVersion: 1,
    migrationIds: [
      'umbra-document.v1-to-v1',
      'umbra-preferences.v1-to-v1',
    ],
    legacySources: [
      { kind: 'indexed-db', name: LEGACY_DATABASE, store: 'documents', access: 'read-only', notes: 'Import the previous active project only after explicit owner approval.' },
      { kind: 'local-storage', name: LEGACY_APPEARANCE_KEY, access: 'read-only', notes: 'Import the previous appearance only after explicit owner approval.' },
      { kind: 'local-storage', name: LEGACY_ARCADE_KEY, access: 'read-only', notes: 'Import the previous arcade scores only after explicit owner approval.' },
    ],
  },
  nestedModeIds: [],
});

interface LegacyUmbraDocument {
  readonly app: 'UMBRA_STUDIO';
  readonly version: 1;
  readonly doc: { readonly width: number; readonly height: number; readonly name?: string };
  readonly layers: readonly { readonly canvas?: unknown; readonly mask?: unknown }[];
  readonly storeRevision?: number;
  readonly [key: string]: unknown;
}

interface AdapterArtifact {
  readonly type: string;
  readonly title: string;
  readonly data: unknown;
  readonly metadata?: Record<string, unknown>;
}
interface UmbraAdapter {
  readonly ownerExperienceId: string;
  readonly name: string;
  readonly exportArtifactTypes: readonly string[];
  exportData(): AdapterArtifact[];
  importArtifact(payload: unknown, meta: { type: string; title?: string }): Promise<unknown>;
  [key: string]: unknown;
}
interface UmbraLifecycle {
  pause(): Promise<void> | void;
  resume(): Promise<void> | void;
  save(): Promise<void> | void;
}
interface UmbraBridge {
  readonly kernel: {
    registerAdapter(adapter: UmbraAdapter): () => void;
    getAdapter(ownerExperienceId: string): UmbraAdapter | null;
  };
  readonly documentStore: {
    read(): Promise<StoredRecord | null>;
    compareAndSwap(expectedUpdatedAt: string | null, payload: JsonValue): Promise<StoredRecord | null>;
  };
  readonly preferences: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
  createAppSDK(): {
    capabilities: { call(id: string, input: unknown): Promise<never> };
    dispose(): void;
  };
  saveAdapterSafetyBackup(ownerExperienceId: string, adapter: UmbraAdapter | null, artifactType: string): Promise<{ id: string; name: string; size: number; createdAt: string } | null>;
  attachLifecycle(lifecycle: UmbraLifecycle): void;
  detachLifecycle(): void;
  getLifecycle(): UmbraLifecycle | null;
}

declare global {
  interface Window {
    CurioidOperatingSystemBinders?: Record<string, ((root: HTMLElement) => () => void) | undefined>;
    CurioidOperatingSystemShared?: { bindOsFullscreen?: typeof bindOsFullscreen; [key: string]: unknown };
    CurioidColor?: typeof CURIOID_COLOR_API;
    CurioidUmbraV2Bridge?: UmbraBridge;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function legacyPngSize(value: unknown): { width: number; height: number } | null {
  if (typeof value !== 'string' || value.length > 70_000_000 || !value.startsWith('data:image/png;base64,')) return null;
  const encoded = value.slice(22);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length < 44) return null;
  try {
    const header = atob(encoded.slice(0, 32));
    if (header.length !== 24) return null;
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    for (let index = 0; index < signature.length; index += 1) {
      if (header.charCodeAt(index) !== signature[index]) return null;
    }
    if (header.slice(12, 16) !== 'IHDR') return null;
    const read32 = (offset: number) => (
      (header.charCodeAt(offset) * 0x1000000) +
      (header.charCodeAt(offset + 1) << 16) +
      (header.charCodeAt(offset + 2) << 8) +
      header.charCodeAt(offset + 3)
    ) >>> 0;
    const width = read32(16), height = read32(20);
    return width > 0 && height > 0 ? { width, height } : null;
  } catch {
    return null;
  }
}

export function validateLegacyUmbraDocument(value: unknown): value is LegacyUmbraDocument {
  if (!isPlainRecord(value) || value.app !== 'UMBRA_STUDIO' || value.version !== 1) return false;
  if (!isPlainRecord(value.doc) || !Number.isInteger(value.doc.width) || !Number.isInteger(value.doc.height)) return false;
  const width = Number(value.doc.width), height = Number(value.doc.height);
  if (width < 64 || height < 64 || width > 2048 || height > 2048 || width * height > 16_000_000) return false;
  if (!Array.isArray(value.layers) || value.layers.length < 1 || value.layers.length > 16) return false;
  let bytes = 0;
  for (const layer of value.layers) {
    if (!isPlainRecord(layer)) return false;
    const canvas = legacyPngSize(layer.canvas);
    if (!canvas || canvas.width !== width || canvas.height !== height) return false;
    bytes += String(layer.canvas).length;
    if (layer.mask !== null && layer.mask !== undefined) {
      const mask = legacyPngSize(layer.mask);
      if (!mask || mask.width !== width || mask.height !== height) return false;
      bytes += String(layer.mask).length;
    }
  }
  if (bytes > MAX_PROJECT_BYTES) return false;
  if (value.storeRevision !== undefined && (!Number.isSafeInteger(value.storeRevision) || Number(value.storeRevision) < 0)) return false;
  return true;
}

function validArcadeScores(raw: string | null): string | null {
  if (raw === null || raw.length > 8192) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return null;
    for (const [key, value] of Object.entries(parsed)) {
      if (!/^[a-z0-9_-]{1,48}$/i.test(key) || typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) return null;
    }
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

interface UmbraMigrationTask {
  readonly plan: OwnerMigrationPlan;
  readonly preview: OwnerMigrationPreview;
  readonly readSourceSnapshot: () => Promise<JsonValue>;
}
interface UmbraMigrationInspection {
  readonly tasks: readonly UmbraMigrationTask[];
  readonly message: string;
  readonly warning?: string;
}

async function readLegacyUmbraDocumentSnapshot(): Promise<JsonValue> {
  try {
    const snapshot = await readLegacyDatabaseRecords(window.indexedDB, LEGACY_DATABASE, [
      { storeName: 'documents', keys: ['active'] },
    ]);
    const active = snapshot.records.find(record =>
      record.storeName === 'documents' && record.key === 'active' && record.found,
    );
    return {
      database: LEGACY_DATABASE,
      storeName: 'documents',
      key: 'active',
      found: Boolean(active),
      value: active ? active.value as JsonValue : null,
    };
  } catch (error) {
    const message = String((error as Error)?.message || error);
    if (/does not exist in this browser profile/i.test(message)) {
      return { database: LEGACY_DATABASE, storeName: 'documents', key: 'active', found: false, value: null };
    }
    throw new Error('The previous UMBRA project could not be inspected read-only. ' + message.slice(0, 180));
  }
}

async function readLegacyUmbraPreferencesSnapshot(): Promise<JsonValue> {
  const values = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_APPEARANCE_KEY, LEGACY_ARCADE_KEY]);
  return {
    keys: [LEGACY_APPEARANCE_KEY, LEGACY_ARCADE_KEY],
    appearance: values.find(item => item.key === LEGACY_APPEARANCE_KEY)?.value ?? null,
    arcade: values.find(item => item.key === LEGACY_ARCADE_KEY)?.value ?? null,
  };
}

function createUmbraDocumentMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: UMBRA_MANIFEST.storage.owner,
    sourceId: `indexed-db:${LEGACY_DATABASE}/documents/active`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: 'active',
    transformId: 'umbra-document.v1-to-v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!isPlainRecord(sourceSnapshot) || sourceSnapshot.database !== LEGACY_DATABASE ||
          sourceSnapshot.storeName !== 'documents' || sourceSnapshot.key !== 'active' ||
          sourceSnapshot.found !== true || !validateLegacyUmbraDocument(sourceSnapshot.value)) {
        throw new Error('The previous UMBRA project does not match the reviewed document schema.');
      }
      const legacy = sourceSnapshot.value as unknown as LegacyUmbraDocument;
      return {
        ...legacy as unknown as Record<string, JsonValue>,
        storeRevision: Number.isSafeInteger(legacy.storeRevision) ? Number(legacy.storeRevision) : 0,
      };
    },
    validate(payload: JsonValue): void {
      if (!validateLegacyUmbraDocument(payload)) {
        throw new Error('The imported UMBRA project failed its owner-specific validator.');
      }
    },
  };
}

function parseUmbraLegacyPreferences(snapshot: JsonValue): Record<string, string> {
  if (!isPlainRecord(snapshot) || !Array.isArray(snapshot.keys) ||
      snapshot.keys.length !== 2 || snapshot.keys[0] !== LEGACY_APPEARANCE_KEY ||
      snapshot.keys[1] !== LEGACY_ARCADE_KEY ||
      (snapshot.appearance !== null && typeof snapshot.appearance !== 'string') ||
      (snapshot.arcade !== null && typeof snapshot.arcade !== 'string')) {
    throw new Error('The UMBRA preferences snapshot does not match the exact legacy keys.');
  }
  const values: Record<string, string> = {};
  if (typeof snapshot.appearance === 'string' && APPEARANCE_THEMES.has(snapshot.appearance)) {
    values[LEGACY_APPEARANCE_KEY] = snapshot.appearance;
  }
  if (typeof snapshot.arcade === 'string') {
    const scores = validArcadeScores(snapshot.arcade);
    if (scores !== null) values[LEGACY_ARCADE_KEY] = scores;
  }
  return values;
}

function createUmbraPreferencesMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: UMBRA_MANIFEST.storage.owner,
    sourceId: `localStorage:${LEGACY_APPEARANCE_KEY}|${LEGACY_ARCADE_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: 'preferences',
    transformId: 'umbra-preferences.v1-to-v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      const values = parseUmbraLegacyPreferences(sourceSnapshot);
      if (!Object.keys(values).length) throw new Error('No valid previous UMBRA preferences were found to import.');
      return { values };
    },
    validate(payload: JsonValue): void {
      if (!isPlainRecord(payload) || !isPlainRecord(payload.values)) {
        throw new Error('The imported UMBRA preferences record is invalid.');
      }
      const values = payload.values;
      for (const [key, value] of Object.entries(values)) {
        if (!PREFERENCE_KEYS.has(key) || typeof value !== 'string') {
          throw new Error('The imported UMBRA preferences contain an unsupported key or value.');
        }
        if (key === LEGACY_APPEARANCE_KEY && !APPEARANCE_THEMES.has(value)) {
          throw new Error('The imported UMBRA appearance is unsupported.');
        }
        if (key === LEGACY_ARCADE_KEY && validArcadeScores(value) === null) {
          throw new Error('The imported UMBRA arcade scores are invalid.');
        }
      }
    },
  };
}

async function persistUmbraMigrationSafetySnapshot(
  storage: AppStorage,
  snapshot: OwnerMigrationSafetySnapshot,
): Promise<void> {
  const id = `migration-safety-${snapshot.sourceSnapshotSha256.slice(0, 12)}-${snapshot.destinationPayloadSha256.slice(0, 12)}`;
  const json = JSON.parse(JSON.stringify(snapshot)) as JsonValue;
  const matches = (value: JsonValue): boolean => {
    if (!isPlainRecord(value)) return false;
    return value.format === snapshot.format &&
      value.formatVersion === snapshot.formatVersion &&
      value.ownerAppId === snapshot.ownerAppId &&
      value.destinationNamespace === snapshot.destinationNamespace &&
      value.destinationRecordId === snapshot.destinationRecordId &&
      value.sourceSnapshotSha256 === snapshot.sourceSnapshotSha256 &&
      value.destinationPayloadSha256 === snapshot.destinationPayloadSha256 &&
      JSON.stringify(value.sourceSnapshot) === JSON.stringify(snapshot.sourceSnapshot) &&
      JSON.stringify(value.previousDestinationRecord) === JSON.stringify(snapshot.previousDestinationRecord);
  };
  const inserted = await storage.compareAndPut(id, null, json);
  if (!inserted) {
    const existing = await storage.getRecord(id);
    if (!existing || !matches(existing.payload)) {
      throw new Error('An UMBRA rollback record already exists with different source or destination content.');
    }
  }
  const readBack = await storage.getRecord(id);
  if (!readBack || readBack.ownerAppId !== UMBRA_MANIFEST.storage.owner ||
      readBack.namespace !== UMBRA_MANIFEST.storage.namespace ||
      readBack.schemaVersion !== UMBRA_MANIFEST.storage.schemaVersion ||
      !matches(readBack.payload)) {
    throw new Error('The UMBRA rollback snapshot failed owner/schema/payload read-back.');
  }
}

async function inspectUmbraMigration(storage: AppStorage): Promise<UmbraMigrationInspection | null> {
  const tasks: UmbraMigrationTask[] = [];
  const warnings: string[] = [];
  const currentDocument = await storage.getRecord('active');
  if (!currentDocument) {
    let source: JsonValue;
    try { source = await readLegacyUmbraDocumentSnapshot(); }
    catch (error) {
      warnings.push('The previous UMBRA project could not be inspected read-only. ' + (error instanceof Error ? error.message : 'Storage access was unavailable.'));
      source = { database: LEGACY_DATABASE, storeName: 'documents', key: 'active', found: false, value: null };
    }
    if (isPlainRecord(source) && source.found === true) {
      if (validateLegacyUmbraDocument(source.value)) {
        const plan = createUmbraDocumentMigrationPlan(storage);
        try {
          tasks.push({
            plan,
            preview: await previewOwnerMigration(plan, source),
            readSourceSnapshot: readLegacyUmbraDocumentSnapshot,
          });
        } catch (error) {
          warnings.push('The previous UMBRA project exceeded the safe owner-migration preview limit or could not be inspected safely. It remains unchanged; export it from the original edition before using a fresh workspace. ' + (error instanceof Error ? error.message : 'Unknown project inspection error.'));
        }
      } else {
        warnings.push('The previous UMBRA project exists but failed the safe import checks. Its original database record was left untouched.');
      }
    }
  }

  const currentPreferences = await storage.getRecord('preferences');
  if (!currentPreferences) {
    let source: JsonValue;
    try { source = await readLegacyUmbraPreferencesSnapshot(); }
    catch (error) {
      warnings.push('The previous UMBRA preferences could not be inspected read-only. ' + (error instanceof Error ? error.message : 'Storage access was unavailable.'));
      source = { keys: [LEGACY_APPEARANCE_KEY, LEGACY_ARCADE_KEY], appearance: null, arcade: null };
    }
    try {
      const values = parseUmbraLegacyPreferences(source);
      if (isPlainRecord(source)) {
        if (typeof source.appearance === 'string' && !APPEARANCE_THEMES.has(source.appearance)) {
          warnings.push('The previous UMBRA appearance is unsupported and remains unchanged in its original key.');
        }
        if (typeof source.arcade === 'string' && validArcadeScores(source.arcade) === null) {
          warnings.push('The previous UMBRA arcade score record is malformed and remains unchanged in its original key.');
        }
      }
      if (Object.keys(values).length) {
        const plan = createUmbraPreferencesMigrationPlan(storage);
        tasks.push({
          plan,
          preview: await previewOwnerMigration(plan, source),
          readSourceSnapshot: readLegacyUmbraPreferencesSnapshot,
        });
      }
      const hasRaw = isPlainRecord(source) && (source.appearance !== null || source.arcade !== null);
      if (hasRaw && !Object.keys(values).length) {
        warnings.push('The previous UMBRA preferences were not recognized and remain unchanged.');
      }
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : 'The previous UMBRA preferences could not be validated.');
    }
  }

  if (!tasks.length) {
    return warnings.length ? { tasks: [], message: '', warning: warnings.join(' ') } : null;
  }
  const parts = tasks.map(task => task.plan.destinationRecordId === 'active' ? 'project' : 'preferences');
  return {
    tasks,
    message: `Previous UMBRA ${parts.join(' and ')} were found. Choose whether to import the valid items into CURIOID 2.1 or start fresh. The original IndexedDB and localStorage sources remain unchanged, and an owner-scoped rollback copy is saved before each import.`,
    ...(warnings.length ? { warning: warnings.join(' ') } : {}),
  };
}

async function loadStoredPreferences(storage: AppStorage): Promise<{
  values: Map<string, string>;
  updatedAt: string | null;
  readOnly: boolean;
  warning?: string;
}> {
  const existing = await storage.getRecord('preferences');
  const values = new Map<string, string>();
  if (!existing) return { values, updatedAt: null, readOnly: false };
  if (!isPlainRecord(existing.payload) || !isPlainRecord(existing.payload.values)) {
    return {
      values,
      updatedAt: existing.updatedAt,
      readOnly: true,
      warning: 'The saved UMBRA preferences have an unknown format. They were preserved and opened read-only.',
    };
  }
  for (const [key, value] of Object.entries(existing.payload.values)) {
    if (!PREFERENCE_KEYS.has(key) || typeof value !== 'string' ||
        (key === LEGACY_APPEARANCE_KEY && !APPEARANCE_THEMES.has(value)) ||
        (key === LEGACY_ARCADE_KEY && validArcadeScores(value) === null)) {
      return {
        values: new Map(),
        updatedAt: existing.updatedAt,
        readOnly: true,
        warning: 'The saved UMBRA preferences contain an unsupported key or value. The record was preserved and opened read-only.',
      };
    }
    values.set(key, value);
  }
  return { values, updatedAt: existing.updatedAt, readOnly: false };
}

function createPreferenceFacade(storage: AppStorage, initial: Map<string, string>, initialUpdatedAt: string | null, readOnly = false) {
  const values = new Map(initial);
  let updatedAt = initialUpdatedAt;
  let writeQueue = Promise.resolve();
  const reportFailure = (error: unknown) => {
    window.dispatchEvent(new CustomEvent('curioid:umbra-storage-warning', {
      detail: { message: String((error as Error)?.message || error).slice(0, 200) },
    }));
  };
  return {
    api: {
      getItem(key: string): string | null { return values.get(key) ?? null; },
      setItem(key: string, value: string): void {
        if (readOnly) { reportFailure(new Error('The previous UMBRA preferences are read-only until their saved format is recovered.')); return; }
        if (!PREFERENCE_KEYS.has(key) || typeof value !== 'string' || value.length > 8192) throw new TypeError('Unsupported or oversized UMBRA preference.');
        if (key === LEGACY_APPEARANCE_KEY && !APPEARANCE_THEMES.has(value)) throw new TypeError('Unsupported UMBRA appearance theme.');
        if (key === LEGACY_ARCADE_KEY && !validArcadeScores(value)) throw new TypeError('Invalid UMBRA arcade scorebook.');
        values.set(key, value);
        writeQueue = writeQueue.catch(() => undefined).then(async () => {
          const saved = await storage.compareAndPut('preferences', updatedAt, { values: Object.fromEntries(values) });
          if (!saved) throw new Error('UMBRA preferences changed in another tab. The newer saved preference was preserved; reload UMBRA before saving again.');
          updatedAt = saved.updatedAt;
          const verified = await storage.getRecord('preferences');
          if (!verified || verified.updatedAt !== updatedAt || JSON.stringify(verified.payload) !== JSON.stringify({ values: Object.fromEntries(values) })) {
            throw new Error('UMBRA preference read-back verification failed.');
          }
        });
        void writeQueue.catch(reportFailure);
      },
    },
    flush: () => writeQueue,
  };
}

function createUmbraBridge(storage: AppStorage, preferences: ReturnType<typeof createPreferenceFacade>['api']): UmbraBridge {
  const adapters = new Map<string, UmbraAdapter>();
  let lifecycle: UmbraLifecycle | null = null;

  const bridge: UmbraBridge = {
    kernel: {
      registerAdapter(adapter) {
        if (adapter.ownerExperienceId !== UMBRA_MANIFEST.id || typeof adapter.exportData !== 'function' || typeof adapter.importArtifact !== 'function') {
          throw new TypeError('UMBRA supplied an invalid local transfer adapter.');
        }
        const previous = adapters.get(adapter.ownerExperienceId);
        if (previous) throw new Error('A UMBRA transfer adapter is already registered for this editor session.');
        adapters.set(adapter.ownerExperienceId, adapter);
        return () => { if (adapters.get(adapter.ownerExperienceId) === adapter) adapters.delete(adapter.ownerExperienceId); };
      },
      getAdapter(ownerExperienceId) { return adapters.get(ownerExperienceId) ?? null; },
    },
    documentStore: {
      read: () => storage.getRecord('active'),
      async compareAndSwap(expectedUpdatedAt, payload) {
        return storage.compareAndPut('active', expectedUpdatedAt, payload);
      },
    },
    preferences,
    createAppSDK() {
      let disposed = false;
      return {
        capabilities: {
          async call(id) {
            if (disposed) throw new Error('The UMBRA editor is closing.');
            if (id === 'echonoise.lexicon.palette') {
              throw new Error('Echonoise phonetic palette transfer is not part of this 2.0 pilot yet. UMBRA image editing and Color Lab remain available.');
            }
            throw new Error(`The CURIOID 2.0 service “${id}” is not registered.`);
          },
        },
        dispose() { disposed = true; },
      };
    },
    async saveAdapterSafetyBackup(ownerExperienceId, adapter, artifactType) {
      if (ownerExperienceId !== UMBRA_MANIFEST.id || !adapter || adapters.get(ownerExperienceId) !== adapter) {
        throw new Error('The UMBRA adapter changed before its recovery export. No project replacement was started.');
      }
      const exported = adapter.exportData();
      const matching = exported.filter(item => item.type === artifactType);
      if (!matching.length) {
        if (!exported.length) return null;
        throw new Error('UMBRA did not provide a matching recovery copy. The project replacement was stopped.');
      }
      const firstMatch = matching[0];
      if (!firstMatch) throw new Error('UMBRA recovery export disappeared before the safety copy could be created.');
      const value = matching.length === 1 ? firstMatch.data : matching.map(item => ({
        type: item.type, title: item.title, data: item.data, metadata: item.metadata ?? {},
      }));
      const serialized = JSON.stringify(value);
      const size = new TextEncoder().encode(serialized).byteLength;
      if (size > MAX_BACKUP_BYTES) throw new Error('This UMBRA project is too large for an automatic pre-import safety copy. Export it manually before replacing the document.');
      const id = `safety-${Date.now()}-${crypto.randomUUID()}`;
      const payload = {
        format: 'curioid-umbra-safety-backup-v1',
        artifactType,
        createdAt: new Date().toISOString(),
        byteLength: size,
        data: JSON.parse(serialized) as JsonValue,
      };
      await storage.put(id, payload);
      const verified = await storage.get(id);
      if (JSON.stringify(verified) !== JSON.stringify(payload)) {
        await storage.delete(id);
        throw new Error('The automatic UMBRA safety copy failed exact read-back verification. The project replacement was stopped.');
      }
      const backups = (await storage.list()).filter(record => record.id.startsWith('safety-')).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      for (const old of backups.slice(MAX_AUTO_BACKUPS)) await storage.delete(old.id);
      return { id, name: `UMBRA ${artifactType} pre-import backup`, size, createdAt: payload.createdAt };
    },
    attachLifecycle(next) { lifecycle = next; },
    detachLifecycle() { lifecycle = null; },
    getLifecycle() { return lifecycle; },
  };
  return bridge;
}

function loadStyles(): Promise<void> {
  const existing = document.getElementById('curioid-umbra-2-styles') as HTMLLinkElement | null;
  if (existing?.dataset.loaded === 'true') return Promise.resolve();
  if (existing?.dataset.loading === 'true') return new Promise((resolve, reject) => {
    existing.addEventListener('load', () => resolve(), { once: true });
    existing.addEventListener('error', () => reject(new Error('The UMBRA editor stylesheet could not be loaded.')), { once: true });
  });
  const link = existing ?? document.createElement('link');
  link.id = 'curioid-umbra-2-styles';
  link.rel = 'stylesheet';
  link.href = STYLES_URL;
  link.integrity = UMBRA_STYLES_INTEGRITY;
  link.crossOrigin = 'anonymous';
  link.dataset.loading = 'true';
  return new Promise((resolve, reject) => {
    link.addEventListener('load', () => { link.dataset.loaded = 'true'; delete link.dataset.loading; resolve(); }, { once: true });
    link.addEventListener('error', () => reject(new Error('The UMBRA editor stylesheet failed its load or integrity check.')), { once: true });
    if (!link.isConnected) document.head.append(link);
  });
}

function loadRuntime(): Promise<void> {
  if (window.CurioidOperatingSystemBinders?.['umbra-os']) return Promise.resolve();
  const existing = document.getElementById('curioid-umbra-2-runtime') as HTMLScriptElement | null;
  if (existing?.dataset.loaded === 'true' && window.CurioidOperatingSystemBinders?.['umbra-os']) return Promise.resolve();
  if (existing?.dataset.loading === 'true') return new Promise((resolve, reject) => {
    existing.addEventListener('load', () => resolve(), { once: true });
    existing.addEventListener('error', () => reject(new Error('The UMBRA editor runtime could not be loaded.')), { once: true });
  });
  const script = existing ?? document.createElement('script');
  script.id = 'curioid-umbra-2-runtime';
  script.src = RUNTIME_URL;
  script.integrity = UMBRA_RUNTIME_INTEGRITY;
  script.crossOrigin = 'anonymous';
  script.referrerPolicy = 'strict-origin-when-cross-origin';
  script.async = true;
  script.dataset.loading = 'true';
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('The UMBRA editor runtime timed out.')), 15_000);
    const finish = (error?: Error) => {
      window.clearTimeout(timeout);
      delete script.dataset.loading;
      if (error) { reject(error); return; }
      script.dataset.loaded = 'true';
      if (!window.CurioidOperatingSystemBinders?.['umbra-os']) { reject(new Error('The UMBRA runtime loaded but did not register its editor binder.')); return; }
      resolve();
    };
    script.addEventListener('load', () => finish(), { once: true });
    script.addEventListener('error', () => finish(new Error('The UMBRA editor runtime failed its load or integrity check.')), { once: true });
    if (!script.isConnected) document.head.append(script);
  });
}

function showUmbraMigrationChoice(
  root: HTMLElement,
  storage: AppStorage,
  migration: UmbraMigrationInspection,
  signal: AbortSignal,
): void {
  if (!migration.tasks.length) return;
  const previousPosition = root.style.position;
  if (!previousPosition) root.style.position = 'relative';
  const inertState = Array.from(root.children).map(element => ({
    element: element as HTMLElement,
    inert: (element as HTMLElement).inert,
  }));
  for (const item of inertState) item.element.inert = true;

  const overlay = document.createElement('section');
  overlay.dataset.umbraMigration = '';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'umbra-migration-title');
  Object.assign(overlay.style, {
    position: 'absolute', inset: '0', zIndex: '10000', display: 'grid',
    placeItems: 'center', padding: '22px', overflow: 'auto',
    background: 'rgba(9, 10, 14, .94)', color: '#f0f1e7',
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
  });
  const panel = document.createElement('div');
  Object.assign(panel.style, {
    width: 'min(100%, 620px)', padding: 'clamp(20px, 4vw, 34px)',
    border: '1px solid rgba(214,255,105,.28)', borderRadius: '12px',
    background: '#171a18', boxShadow: '0 24px 80px rgba(0,0,0,.45)',
  });
  const eyebrow = document.createElement('p');
  eyebrow.textContent = 'PREVIOUS UMBRA DATA FOUND';
  Object.assign(eyebrow.style, {
    margin: '0 0 10px', color: '#c7e77a', font: '800 10px ui-monospace, monospace',
    letterSpacing: '.14em',
  });
  const title = document.createElement('h2');
  title.id = 'umbra-migration-title';
  title.textContent = 'Choose how to open UMBRA';
  Object.assign(title.style, {
    margin: '0', fontSize: 'clamp(24px, 4vw, 36px)', lineHeight: '1.05',
    letterSpacing: '-.04em',
  });
  const message = document.createElement('p');
  message.textContent = migration.message + (migration.warning ? ' ' + migration.warning : '');
  Object.assign(message.style, {
    color: '#c3c6b8', fontSize: '13px', lineHeight: '1.75',
    margin: '15px 0 18px',
  });
  const actions = document.createElement('div');
  Object.assign(actions.style, { display: 'flex', flexWrap: 'wrap', gap: '9px' });
  const makeButton = (text: string, primary: boolean): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    Object.assign(button.style, {
      minHeight: '42px', padding: '0 15px', borderRadius: '7px',
      border: '1px solid ' + (primary ? 'rgba(214,255,105,.4)' : 'rgba(220,226,194,.2)'),
      background: primary ? 'rgba(214,255,105,.13)' : '#202223',
      color: primary ? '#e8f4c3' : '#c2c8b3',
      font: '700 11px system-ui, sans-serif', cursor: 'pointer',
    });
    return button;
  };
  const importButton = makeButton('Import previous project and preferences', true);
  importButton.dataset.umbraMigrationImport = '';
  const freshButton = makeButton('Start fresh', false);
  freshButton.dataset.umbraMigrationFresh = '';
  const status = document.createElement('p');
  status.dataset.umbraMigrationStatus = '';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  Object.assign(status.style, {
    minHeight: '1.5em', margin: '14px 0 0', color: '#aeb69d',
    fontSize: '11px', lineHeight: '1.6',
  });
  actions.append(importButton, freshButton);
  panel.append(eyebrow, title, message, actions, status);
  overlay.append(panel);
  root.append(overlay);
  importButton.focus({ preventScroll: true });

  const restore = (): void => {
    overlay.remove();
    for (const item of inertState) item.element.inert = item.inert;
    root.style.position = previousPosition;
  };
  freshButton.addEventListener('click', () => {
    restore();
    const appStatus = root.querySelector<HTMLElement>('[data-u-status]');
    if (appStatus) appStatus.textContent = 'A fresh UMBRA workspace is ready. The original project and preferences remain untouched.';
  }, { signal });
  importButton.addEventListener('click', () => {
    if (importButton.disabled) return;
    importButton.disabled = true;
    freshButton.disabled = true;
    status.textContent = 'Re-reading the original project and preferences, then saving verified rollback copies...';
    void (async () => {
      const completed: string[] = [];
      try {
        for (const task of migration.tasks) {
          await executeOwnerMigration(task.plan, task.preview, {
            approved: true,
            readSourceSnapshot: task.readSourceSnapshot,
            persistSafetySnapshot: snapshot => persistUmbraMigrationSafetySnapshot(storage, snapshot),
          });
          completed.push(task.plan.destinationRecordId === 'active' ? 'project' : 'preferences');
        }
        status.textContent = 'Previous UMBRA data imported and verified. Reloading the editor...';
        window.location.reload();
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Unknown migration error.';
        const stale = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(detail);
        if (completed.length) {
          status.textContent = 'The UMBRA ' + completed.join(' and ') +
            ' import completed and passed read-back. The remaining item was not imported. Reload to review the current profile and remaining original sources. ' + detail;
        } else {
          status.textContent = stale
            ? 'The original project or preferences changed after review. Reload to review current data, or start fresh; nothing was overwritten.'
            : 'Import did not complete. Original project and preference sources remain unchanged. You can retry or start fresh. ' + detail;
        }
        importButton.disabled = stale || completed.length > 0;
        freshButton.disabled = false;
      }
    })();
  }, { signal });
  signal.addEventListener('abort', restore, { once: true });
}

export function createUmbraModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const migration = await inspectUmbraMigration(storage);
      const preferences = await loadStoredPreferences(storage);
      const preferenceFacade = createPreferenceFacade(storage, preferences.values, preferences.updatedAt, preferences.readOnly);
      const bridge = createUmbraBridge(storage, preferenceFacade.api);

      if (!window.CurioidColor) {
        Object.defineProperty(window, 'CurioidColor', {
          configurable: true, enumerable: false, writable: false, value: CURIOID_COLOR_API,
        });
      }
      const shared = window.CurioidOperatingSystemShared ?? {};
      if (!shared.bindOsFullscreen) shared.bindOsFullscreen = bindOsFullscreen;
      window.CurioidOperatingSystemShared = shared;
      if (window.CurioidUmbraV2Bridge) throw new Error('Another UMBRA 2.0 bridge is already mounted in this page.');
      window.CurioidUmbraV2Bridge = bridge;

      const onStorageWarning = (event: Event) => {
        const warning = (event as CustomEvent<{ message?: string }>).detail?.message;
        if (!warning) return;
        const status = root.querySelector<HTMLElement>('[data-u-status]');
        const saveStatus = root.querySelector<HTMLElement>('[data-u-save-status]');
        if (status) status.textContent = warning;
        if (saveStatus) saveStatus.textContent = 'SAVE CONFLICT';
      };
      window.addEventListener('curioid:umbra-storage-warning', onStorageWarning);
      let binderCleanup: (() => void) | undefined;
      try {
        await loadStyles();
        await loadRuntime();
        const binder = window.CurioidOperatingSystemBinders?.['umbra-os'];
        if (!binder) throw new Error('UMBRA did not register its standalone editor.');
        binderCleanup = binder(root);
      } catch (error) {
        window.removeEventListener('curioid:umbra-storage-warning', onStorageWarning);
        if (window.CurioidUmbraV2Bridge === bridge) delete window.CurioidUmbraV2Bridge;
        throw error;
      }

      if (migration?.tasks.length) showUmbraMigrationChoice(root, storage, migration, context.signal);
      const startupWarning = [migration?.warning, preferences.warning].filter(Boolean).join(' ');
      if (startupWarning) {
        root.dispatchEvent(new CustomEvent('curioid:umbra-migration-warning', { detail: { message: startupWarning } }));
        const status = root.querySelector<HTMLElement>('[data-u-status]');
        if (status) status.textContent = startupWarning;
        console.warn('[CURIOID] UMBRA migration:', startupWarning);
      }
      if (migration?.tasks.length) console.info('[CURIOID] UMBRA is awaiting an explicit owner migration choice.');
      const lifecycle = () => bridge.getLifecycle();

      return {
        async pause() { await lifecycle()?.pause(); },
        async resume() { await lifecycle()?.resume(); },
        async save() { await lifecycle()?.save(); await preferenceFacade.flush(); },
        async dispose() {
          await lifecycle()?.save();
          binderCleanup?.();
          await preferenceFacade.flush();
          window.removeEventListener('curioid:umbra-storage-warning', onStorageWarning);
          if (window.CurioidUmbraV2Bridge === bridge) delete window.CurioidUmbraV2Bridge;
        },
      };
    },
  };
}
