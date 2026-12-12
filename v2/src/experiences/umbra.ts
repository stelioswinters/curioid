import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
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
  version: '2.0.0',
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
      'curioid-umbra-studio-v1-read-only',
      'curioid-umbra-appearance-v1-read-only',
      'curioid-umbra-arcade-scores-v1-read-only',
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

async function migrateLegacyDocument(storage: AppStorage): Promise<{ migrated: boolean; warning?: string }> {
  const current = await storage.getRecord('active');
  if (current) return { migrated: false };
  try {
    const snapshot = await readLegacyDatabaseRecords(window.indexedDB, LEGACY_DATABASE, [
      { storeName: 'documents', keys: ['active'] },
    ]);
    const active = snapshot.records.find(record => record.storeName === 'documents' && record.key === 'active' && record.found);
    if (!active || !validateLegacyUmbraDocument(active.value)) {
      return { migrated: false, ...(active ? { warning: 'The previous UMBRA project exists but failed the safe import checks. Its original record was left untouched.' } : {}) };
    }
    const legacy = active.value as unknown as JsonValue;
    const migratedPayload = {
      ...legacy as Record<string, JsonValue>,
      storeRevision: Number.isSafeInteger(active.value.storeRevision) ? Number(active.value.storeRevision) : 0,
    };
    const saved = await storage.compareAndPut('active', null, migratedPayload);
    if (saved) return { migrated: true };
    return { migrated: false };
  } catch (error) {
    const message = String((error as Error)?.message || error);
    if (/does not exist in this browser profile/i.test(message)) return { migrated: false };
    return { migrated: false, warning: `The previous UMBRA project could not be inspected read-only (${message.slice(0, 180)}). The original database was not changed.` };
  }
}

async function loadAndMigratePreferences(storage: AppStorage): Promise<{
  values: Map<string, string>;
  updatedAt: string | null;
}> {
  const existing = await storage.getRecord('preferences');
  const values = new Map<string, string>();
  let updatedAt = existing?.updatedAt ?? null;
  if (existing && isPlainRecord(existing.payload) && isPlainRecord(existing.payload.values)) {
    for (const [key, value] of Object.entries(existing.payload.values)) {
      if (PREFERENCE_KEYS.has(key) && typeof value === 'string') values.set(key, value);
    }
    return { values, updatedAt };
  }

  let legacyValues: readonly { key: string; value: string | null }[] = [];
  try {
    legacyValues = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_APPEARANCE_KEY, LEGACY_ARCADE_KEY]);
  } catch {
    // The editor can still run with default preferences when storage is disabled.
  }
  for (const item of legacyValues) {
    if (item.key === LEGACY_APPEARANCE_KEY && item.value && APPEARANCE_THEMES.has(item.value)) {
      values.set(item.key, item.value);
    } else if (item.key === LEGACY_ARCADE_KEY) {
      const valid = validArcadeScores(item.value);
      if (valid) values.set(item.key, valid);
    }
  }
  if (values.size) {
    const saved = await storage.compareAndPut('preferences', null, { values: Object.fromEntries(values) });
    updatedAt = saved?.updatedAt ?? (await storage.getRecord('preferences'))?.updatedAt ?? null;
    if (!saved) {
      const latest = await storage.getRecord('preferences');
      if (latest && isPlainRecord(latest.payload) && isPlainRecord(latest.payload.values)) {
        values.clear();
        for (const [key, value] of Object.entries(latest.payload.values)) {
          if (PREFERENCE_KEYS.has(key) && typeof value === 'string') values.set(key, value);
        }
      }
    }
  }
  return { values, updatedAt };
}

function createPreferenceFacade(storage: AppStorage, initial: Map<string, string>, initialUpdatedAt: string | null) {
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

export function createUmbraModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const migration = await migrateLegacyDocument(storage);
      const preferences = await loadAndMigratePreferences(storage);
      const preferenceFacade = createPreferenceFacade(storage, preferences.values, preferences.updatedAt);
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

      if (migration.warning) {
        root.dispatchEvent(new CustomEvent('curioid:umbra-migration-warning', { detail: { message: migration.warning } }));
        const status = root.querySelector<HTMLElement>('[data-u-status]');
        if (status) status.textContent = migration.warning;
        console.warn('[CURIOID] UMBRA migration:', migration.warning);
      }
      if (migration.migrated) console.info('[CURIOID] UMBRA legacy document copied read-only into the app-owned 2.0 store.');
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
