import type { StorageScope } from './model.ts';

export interface LegacyDatabaseDescriptor {
  readonly ownerAppId: string;
  readonly databaseName: string;
  readonly version: number;
  readonly stores: readonly string[];
  /** Historical stores that exist in the source schema but must never be read or copied. */
  readonly nonPortableStores?: readonly string[];
  readonly portable: boolean;
  readonly note?: string;
}

export const CURIOID_LEGACY_DATABASES: readonly LegacyDatabaseDescriptor[] = Object.freeze([
  { ownerAppId: 'curioid-kernel', databaseName: 'curioid-kernel-v1', version: 6, stores: ['artifacts', 'permissions', 'artifact-index', 'local-records', 'host-operations', 'local-data-transfers'], portable: true },
  { ownerAppId: 'doors98', databaseName: 'Doors98_C_Memory', version: 2, stores: ['items', 'restoreJournal'], nonPortableStores: ['handles'], portable: true, note: 'The historical handles store contains browser-bound filesystem handles. It is not a portable data store and the legacy upgrade path clears it; only items and restoreJournal are approved for preflight reads.' },
  { ownerAppId: 'doors98', databaseName: 'curioid-user-desktops-v1', version: 1, stores: ['files'], portable: true, note: 'File handles inside records require explicit reconnection after restore.' },
  { ownerAppId: 'sandbox', databaseName: 'curioid-user-worlds-v1', version: 1, stores: ['packages', 'kv'], portable: true },
  { ownerAppId: 'sandbox', databaseName: 'curioid-os-studio-drafts-v1', version: 1, stores: ['drafts'], portable: true },
  { ownerAppId: 'browser-vault', databaseName: 'curioid-browser-vault-v1', version: 2, stores: ['artifacts', 'quotas'], portable: true },
  { ownerAppId: 'downloads-connection', databaseName: 'curioid-downloads-connection-v1', version: 1, stores: ['connections'], portable: false, note: 'Contains browser-bound directory handles. Never import or export these handles.' },
  { ownerAppId: 'umbra-os', databaseName: 'curioid-umbra-studio-v1', version: 1, stores: ['documents'], portable: true },
  { ownerAppId: 'aether-os', databaseName: 'aether-os-local-v1', version: 1, stores: ['workspaces', 'assets'], portable: true },
  { ownerAppId: 'curioid-exchange', databaseName: 'curioid-exchange-v1', version: 3, stores: ['items'], portable: true },
  { ownerAppId: 'hypnograft', databaseName: 'hypnograft.workspace', version: 1, stores: ['records', 'meta'], portable: true },
  { ownerAppId: 'hypnograft', databaseName: 'dreamforger.workspace', version: 1, stores: ['records', 'meta'], portable: true, note: 'Historical fallback. Read only; never delete or upgrade.' },
]);

export const CURIOID_LEGACY_LOCAL_STORAGE_KEYS: readonly string[] = Object.freeze([
  'hypnograft.archive.v1',
  'hypnograft.studio.v1',
  'hypnograft.career-suite.v1',
  'hypnograft.shell-preferences.v1',
  'dreamforge.archive.v1',
  'dreamforge.studio.v1',
  'dreamforger.career-suite.v1',
  'dreamforge.shell-preferences.v1',
  'aether-os-workspace-index-v1',
  'aura-synthesis-standing-v2',
  'aura-synthesis-palettes-v1',
  'aura-synthesis-personas-v1',
  'aura-synthesis-curioid-inbox-v1',
  'aura-recreation-record-v1',
  'aura-stratoladder-permanent-graveyard-v1',
  'curioid-pocket-universe-best-v2',
  'curioid-ritual-best-chain-v4',
  'curioid-borrowed-gravity-best',
  'curioid-room-remembers-best',
  'curioid-moth-census-best',
  'curioid-idea-seeds-v1',
  'curioid-duo-profile-v1',
  'duo-ultra-v2',
  'curioid-sandbox-assistant-persona-v1',
  'curioid-motion-enabled',
  'curioid-motion-fps-v1',
  'curioid-motion-fps-choice-v2',
  'curioid-app-display-scale-v1',
  'curioid-master-volume',
  'curioids_save_v4',
  'curioid-egg-hunt-enabled-v1',
  'curioid-egghunt-unlocked-v1',
  'curioids-egg-hunt-guide-seen-v1',
  'curioid-important-notes-seen-v1',
  'curioid-echonoise-state-v1',
  'curioid-echonoise-songbook-v1',
  'curioid-echonoise-lexicon-studies-v1',
  'curioid-echonoise-arcade-stats-v1',
  'curioid-echonoise-imported-sound-palettes-v1',
  'curioid-echonoise-theme-v1',
  'curioid-echonoise-master-muted-v1',
  'curioid-echonoise-master-volume-v1',
  'curioid-echonoise-audio-preference-set-v1',
  'curioid-echo-cabinet-pattern-v1',
  'curioid-noise-choir-voices-v2',
  'curioid-umbra-appearance-v1',
  'curioid-umbra-arcade-scores-v1',
  'curioid-museum-favorites-v2',
  'curioid-dream-index-fragments-v3',
  'curioid-dream-index-fragments-v2',
  'curioid-atlas-claims-v1',
  'curioid-missing-minutes',
  'curioid-unreturned-doors',
  'curioid-anomaly-state-v1',
  'curioid-face-specimens-v2',
  'curioid-face-settings-v1',
  'kineta-hyperion-champions-v1',
  'kineta-hyperion-stride-record',
  'curioid-food-foundry-v2',
  'curioid-food-foundry-v1',
  'curioid-nourish-os-theme-v1',
  'curioid-nourish-icon-layout-v1',
  // Shared kernel metadata and historical shared-desktop records.
  'curioid-kernel-audit-history-v1',
  'curioid-app-imported-manifests-v1',
  'curioid-sandbox-arcade-recipes-v1',
  'clipboard-board-v1',
  'desktop-shell-v1',
  'desktop-window-session-v1',
  // Doors98 app records, companion state, editor history and game progress.
  'curioid-doors98-expert-mode-v1',
  'curioid-doors98-notes-v1',
  'curioid-doors98-bella-mode-v2',
  'curioid-doors98-simon-best-v1',
  'curioid-doors98-reaction-best-v1',
  'curioid-doors98-bella-enabled-v1',
  'curioid-doors98-bella-chat-v1',
  'curioid-doors98-bella-personality-v1',
  'curioid-doors98-bella-voice-v1',
  'curioid-doors98-bella-memory-v1',
  'curioid-doors98-bella-learning-v1',
  'curioid-doors98-bella-position-v1',
  'curioid-doors98-bubble-best-v1',
  'curioid-doors98-time-log-v1',
  'curioid-doors98-world-clocks-v1',
  'curioid-doors98-snippets-v1',
  'curioid-doors98-layout-free-v9',
  'curioid-doors98-layout-free-v8',
  'curioid-doors98-layout-grid-v7',
  'curioid-doors98-oracle-v1',
  'curioid-doors98-minute-offset',
  'curioid-doors98-lost-property-v1',
  'curioid-doors98-signal-post-v1',
  'curioid-doors98-weather-ledger-v1',
  'curioid-doors98-census-v1',
  'curioid-doors98-frequency-locks-v1',
  'curioid-doors98-moth-observations-v1',
  'curioid-doors98-task-board-v1',
  'curioid-doors98-budget-v1',
  'curioid-doors98-focus-tasks-v1',
  'curioid-doors98-registry-v1',
  'curioid-doors98-clipboard-v1',
  'curioid-doors98-archive-v1',
  'curioid-doors98-atlas-visited-v1',
  'curioid-doors98-snake-best-v1',
  'curioid-doors98-2048-best-v1',
  'curioid-doors98-tetris-best-v1',
  'curioid-doors98-flappy-best-v1',
  'curioid-doors98-sliding-best-v1',
  'curioid-doors98-maze-best-v1',
  'curioid-doors98-hop-best-v1',
  // Additional source-backed shared, operating-system and app-owned records.
  'curioid-internal-clipboard-v1',
  'curioid-shared-os-sounds-v1',
  'curioid-exchange-handoff-history-v1',
  'curioid-site-expedition-v2',
  'curioid-egg-collection-v1',
  'curioid-site-favorites-v1',
  'curioid-site-recents-v1',
  'curioid-site-window-session-v1',
  'curioid-user-mode-v1',
  // Workflow Studio saved definitions and execution history.
  'curioid-workflows-v1',
  'curioid-workflow-run-history-v1',
  // Site Sparks wallet and separate Spark Palace user-owned state.
  'curioid-spark-wallet-v1',
  'curioid-spark-palace-profile-v1',
  'curioid-spark-palace-run-v1',
  'curioid-spark-palace-bankroll-v1',
  'curioid-site-memory-enabled-v1',
  'curioid-user-collections-v1',
  'curioid-ui-sounds:v1',
  'curioid-universal-app-library-v1',
  'curioid-app-packages-v1',
  'curioid-doors98-sound-preference-set-v1',
  'curioid-doors98-sound-enabled-v1',
  'curioid-doors98-sound-volume-v1',
  'curioid-doors98-files-v1',
  'curioid-doors98-recycle-v1',
  'curioid-doors98-user-rooms-v1',
  'curioid-doors98-restore-points-v1',
  'curioid-doors98-startup-apps-v1',
  'curioid-doors98-confirm-actions',
  'curioid-doors98-app-favorites-v1',
  'curioid-doors98-app-recent-v1',
  'curioid-doors98-clock-format',
  'curioid-doors98-window-bounds-v1',
  'curioid-doors98-appointments-v1',
  'curioid-doors98-sticky-v9',
  'curioid-doors98-habits-v1',
  'curioid-doors98-slide-draft-v1',
  'curioid-doors98-budget-currency-v1',
  'curioid-doors98-form-config-v1',
  'curioid-doors98-form-responses-v1',
  'curioid-doors98-bella-mode-v3',
  'curioid-doors98-info-collapsed',
  'curioid-doors98-dock-collapsed',
  'curioid-doors98-wallpaper',
  'curioid-doors98-accent',
  'curioid-doors98-scale',
  'curioid-doors98-labels',
  'curioid-doors98-icon-scale',
  'curioid-doors98-font-style',
  'curioid-doors98-texture',
  'curioid-doors98-window-shape',
  'curioid-doors98-titlebar',
  'curioid-doors98-dock-scale',
  'curioid-doors98-taskbar-tone',
  'curioid-doors98-taskbar-size',
  'curioid-doors98-window-alpha',
  'curioid-doors98-window-shadow',
  'curioid-doors98-motion',
  'curioid-doors98-compact-dock',
  'curioid-doors98-high-contrast',
  'curioid-doors98-large-text',
  'curioid-color-alchemist-palette-v1',
  'curioids_audio_v1',
  'curioid.toolbox.notes.v1',
  'curioid.toolbox.tasks.v1',
  'curioid.toolbox.tickets.v1',
  'curioid.toolbox.drafts.v1',
  'curioid.toolbox.bookmarks.v1',
  // Current 2.1 app/game save values retained as exact-key recovery sources.
  'curioid-frequency-garden-v2',
  'liminal_vault_v3',
  'pale_canopy_save_v10',
  'pale_canopy_save_v10_backup',
  'quiet_wing_v2_save',
  'curioid_resonance_progress_v1',
  'stillwater_archive_v1',
  'until_0559_save_v2',
  'curioid-last-corridor-progress-v2',
]);

/**
 * Source-verified dynamic localStorage key families. A caller must still supply
 * each complete key explicitly; these patterns never enumerate storage.
 */
export interface LegacyLocalStorageKeyPatternDescriptor {
  readonly ownerAppId: string;
  readonly pattern: RegExp;
  readonly note: string;
}

export const CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS: readonly LegacyLocalStorageKeyPatternDescriptor[] = Object.freeze([
  {
    ownerAppId: 'curioid-core',
    pattern: /^curioid-project-preferences-v2:[a-z0-9][a-z0-9-]{0,95}$/,
    note: 'Per-experience control preferences; source uses the exact stable experience ID.',
  },
  {
    ownerAppId: 'curioid-core',
    pattern: /^curioid-assistant-mode-v1:[a-z0-9][a-z0-9-]{0,95}$/,
    note: 'Per-experience assistant presentation mode; source uses the exact stable experience ID.',
  },
  {
    ownerAppId: 'curioid-core',
    pattern: /^curioid-assistant-voice-v1:[a-z0-9][a-z0-9-]{0,95}$/,
    note: 'Per-experience automatic assistant voice preference; source uses the exact stable experience ID.',
  },
  {
    ownerAppId: 'curioid-exchange',
    pattern: /^curioid-exchange-seen-[a-z0-9][a-z0-9-]{0,63}-[a-z0-9][a-z0-9-]{0,63}$/,
    note: 'Per-experience/per-folder last-seen timestamp; the exact key must be supplied by Exchange.',
  },
  {
    ownerAppId: 'curioid-core',
    pattern: /^curioid-user-desktop-v1:[a-z0-9][a-z0-9-]{0,95}$/i,
    note: 'Per-experience desktop shortcut/layout records; only a complete validated experience ID is accepted.',
  },
  {
    ownerAppId: 'curioid-core',
    pattern: /^curioid-local-service-v1:[a-z0-9][a-z0-9._-]{0,95}::(?:personal-items|schedule|collections|asset-library|notifications|search-index)::[a-z0-9](?:(?!::)[a-z0-9._:-]){0,95}$/i,
    note: 'Owner/service/record-key localStorage mirror; service IDs are limited to the six source-declared local services.',
  },
  {
    ownerAppId: 'curioid-core',
    pattern: /^curioid-local-service-delete-v1:[a-z0-9][a-z0-9._-]{0,95}::(?:personal-items|schedule|collections|asset-library|notifications|search-index)::[a-z0-9](?:(?!::)[a-z0-9._:-]){0,95}$/i,
    note: 'Owner/service/record-key deletion and revision fence; must accompany the exact matching local-service record.',
  },

  {
    ownerAppId: 'curioid-app-packages',
    pattern: /^curioid-app-package-data-v1:[a-z][a-z0-9-]{2,39}$/i,
    note: 'One installed declarative app package record set. The app ID matches the source package validator and the caller supplies the complete key.',
  },
  {
    ownerAppId: 'doors98',
    pattern: /^curioid-doors98-ide-draft-(?:javascript|html|css|json)$/,
    note: 'Language Studio drafts for its four runnable built-in formats; the exact language key must be supplied.',
  },
  {
    ownerAppId: 'doors98',
    pattern: /^curioid-doors98-ide-source-only-[a-z0-9]{1,10}$/,
    note: 'Language Studio source-only draft keyed by the bounded filename extension; caller supplies the full key and no files or keys are enumerated.',
  },
  {
    ownerAppId: 'doors98',
    pattern: /^curioid-doors98-(?:wallpaper|accent|scale|clock-format|labels|confirm-actions|icon-scale|font-style|window-alpha|window-shadow|motion|compact-dock|high-contrast|large-text|texture|window-shape|titlebar|dock-scale|taskbar-tone|taskbar-size|expert-mode|sound-enabled|sound-volume)$/,
    note: 'The exact 23 Doors98 settings slugs enumerated by persistSettingsBatch; no arbitrary setting name is accepted.',
  },
  {
    ownerAppId: 'curioid-core',
    pattern: /^curioid-workspace-mode-v1:[a-z0-9][a-z0-9-]{0,95}$/i,
    note: 'Per-experience active creative workspace mode; the exact stable experience ID must be supplied by the caller.',
  },
]);

interface IndexedDbInfo {
  readonly name?: string;
  readonly version?: number;
}

export interface EnumeratingIdbFactory extends Pick<IDBFactory, 'open'> {
  databases?: () => Promise<readonly IndexedDbInfo[]>;
}

export interface LegacyStoreRequest {
  readonly storeName: string;
  /** Exact primary keys requested by the owning app. Whole-store scans are not implicit. */
  readonly keys: readonly (string | number)[];
}

export interface LegacyRecordValue {
  readonly storeName: string;
  readonly key: string | number;
  readonly found: boolean;
  readonly value?: unknown;
}

export interface LegacyDatabaseSnapshot {
  readonly databaseName: string;
  readonly databaseVersion: number;
  readonly ownerAppId: string;
  readonly readAt: string;
  readonly records: readonly LegacyRecordValue[];
}

const MAX_REQUESTED_STORES = 12;
const MAX_REQUESTED_KEYS = 500;
const MAX_LEGACY_PRIMARY_KEYS = 2000;

const MAX_LOCAL_STORAGE_KEYS = 100;
const MAX_LOCAL_STORAGE_VALUE_BYTES = 2 * 1024 * 1024;
const MAX_LOCAL_STORAGE_TOTAL_BYTES = 4 * 1024 * 1024;

function knownDescriptor(databaseName: string): LegacyDatabaseDescriptor {
  const descriptor = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === databaseName);
  if (!descriptor) throw new Error(`Legacy database ${databaseName} is not in the CURIOID 2.0 read-only allowlist.`);
  if (!descriptor.portable) {
    throw new Error(`Legacy database ${databaseName} contains non-portable browser capabilities and is excluded from migration.`);
  }
  return descriptor;
}

/**
 * Checks the browser's database inventory before calling open(). This prevents
 * IndexedDB.open() from silently creating an empty database when a legacy DB is
 * missing. Browsers without database enumeration fail closed.
 */
export async function inspectLegacyDatabase(
  factory: EnumeratingIdbFactory | undefined,
  databaseName: string,
): Promise<LegacyDatabaseDescriptor> {
  if (!factory || typeof factory.open !== 'function') throw new Error('IndexedDB is unavailable in this browser.');
  const descriptor = knownDescriptor(databaseName);
  if (typeof factory.databases !== 'function') {
    throw new Error('This browser cannot safely enumerate existing IndexedDB databases. Export the legacy app data from its own interface instead.');
  }
  const inventory = await factory.databases();
  const existing = inventory.find(item => item.name === descriptor.databaseName);
  if (!existing) {
    throw new Error(`Legacy database ${descriptor.databaseName} does not exist in this browser profile. Refusing to create it.`);
  }
  if (existing.version !== descriptor.version) {
    throw new Error(`Legacy database ${descriptor.databaseName} has version ${String(existing.version)}; expected ${descriptor.version}. No upgrade or write was attempted.`);
  }
  return descriptor;
}


/**
 * Enumerates bounded primary keys from one explicitly allowlisted legacy
 * object store. The database is opened without a version and the transaction
 * is readonly; a missing/raced database is aborted instead of being created.
 */
export async function listLegacyDatabasePrimaryKeys(
  factory: EnumeratingIdbFactory | undefined,
  databaseName: string,
  storeName: string,
  maximum = 2000,
): Promise<readonly (string | number)[]> {
  const descriptor = await inspectLegacyDatabase(factory, databaseName);
  if (descriptor.nonPortableStores?.includes(storeName)) {
    throw new Error(`Legacy store ${databaseName}/${storeName} contains browser-bound capabilities and cannot be enumerated for migration.`);
  }
  if (!descriptor.stores.includes(storeName)) {
    throw new Error(`Store ${storeName} is not declared for legacy database ${databaseName}.`);
  }
  if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > MAX_LEGACY_PRIMARY_KEYS) {
    throw new RangeError('Legacy primary-key enumeration is limited to 1–2,000 records.');
  }
  if (!factory || typeof factory.open !== 'function') throw new Error('IndexedDB is unavailable in this browser.');

  return new Promise<readonly (string | number)[]>((resolve, reject) => {
    let settled = false;
    let database: IDBDatabase | undefined;
    let transaction: IDBTransaction | undefined;
    const keys: (string | number)[] = [];
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true;
      try { database?.close(); } catch { /* the browser may already have closed it */ }
      if (error) reject(error instanceof Error ? error : new Error('Legacy primary-key enumeration failed.'));
      else resolve(Object.freeze([...keys]));
    };

    let openRequest: IDBOpenDBRequest;
    try {
      // No version argument: never request a legacy schema upgrade.
      openRequest = factory.open(descriptor.databaseName);
    } catch (error) {
      finish(error);
      return;
    }
    openRequest.onupgradeneeded = () => {
      try { openRequest.transaction?.abort(); } catch { /* already aborting */ }
      finish(new Error(`Legacy database ${descriptor.databaseName} changed after preflight. Refusing to create or upgrade it.`));
    };
    openRequest.onblocked = () => finish(new Error(`Legacy database ${descriptor.databaseName} is blocked by another tab.`));
    openRequest.onerror = () => finish(openRequest.error || new Error(`Could not open legacy database ${descriptor.databaseName}.`));
    openRequest.onsuccess = () => {
      const opened = openRequest.result;
      if (settled) {
        try { opened.close(); } catch { /* late success after a failed preflight */ }
        return;
      }
      database = opened;
      if (database.version !== descriptor.version || !database.objectStoreNames.contains(storeName)) {
        finish(new Error(`Legacy database ${descriptor.databaseName} no longer matches its inspected schema.`));
        return;
      }
      try {
        transaction = database.transaction(storeName, 'readonly');
        const request = transaction.objectStore(storeName).openKeyCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor || settled) return;
          const key = cursor.primaryKey;
          if (typeof key !== 'string' && typeof key !== 'number') {
            try { transaction?.abort(); } catch { /* already aborting */ }
            finish(new Error(`Legacy store ${storeName} contains a primary key type unsupported by the owner migration.`));
            return;
          }
          if (keys.length >= maximum) {
            try { transaction?.abort(); } catch { /* already aborting */ }
            finish(new RangeError(`Legacy store ${storeName} contains more than ${maximum.toLocaleString()} records. No partial migration list was returned.`));
            return;
          }
          keys.push(key);
          cursor.continue();
        };
        request.onerror = () => {
          try { transaction?.abort(); } catch { /* already aborting */ }
          finish(request.error || new Error(`Could not enumerate legacy keys from ${storeName}.`));
        };
        transaction.oncomplete = () => finish();
        transaction.onerror = () => finish(transaction?.error || new Error(`Legacy key enumeration for ${storeName} failed.`));
        transaction.onabort = () => finish(transaction?.error || new Error(`Legacy key enumeration for ${storeName} was aborted.`));
      } catch (error) {
        try { transaction?.abort(); } catch { /* no transaction to abort */ }
        finish(error);
      }
    };
  });
}

/**
 * Reads only caller-selected primary keys, from explicitly allowlisted stores,
 * inside one readonly transaction. Missing databases are never created and
 * schema mismatches are never upgraded.
 */
export async function readLegacyDatabaseRecords(
  factory: EnumeratingIdbFactory | undefined,
  databaseName: string,
  requests: readonly LegacyStoreRequest[],
): Promise<LegacyDatabaseSnapshot> {
  const descriptor = await inspectLegacyDatabase(factory, databaseName);
  if (requests.length < 1 || requests.length > MAX_REQUESTED_STORES) {
    throw new RangeError(`Request between 1 and ${MAX_REQUESTED_STORES} legacy stores.`);
  }
  const seenStores = new Set<string>();
  const seenKeys = new Set<string>();
  let totalKeys = 0;
  for (const request of requests) {
    if (descriptor.nonPortableStores?.includes(request.storeName)) {
      throw new Error(`Legacy store ${databaseName}/${request.storeName} contains browser-bound capabilities and is explicitly excluded from read-back and migration.`);
    }
    if (!descriptor.stores.includes(request.storeName)) {
      throw new Error(`Store ${request.storeName} is not declared for legacy database ${databaseName}.`);
    }
    if (seenStores.has(request.storeName)) throw new Error(`Legacy store ${request.storeName} was requested more than once.`);
    seenStores.add(request.storeName);
    if (!Array.isArray(request.keys) || request.keys.length < 1) throw new Error('Legacy reads require exact primary keys.');
    totalKeys += request.keys.length;
    if (request.keys.some(key => typeof key === 'number' ? !Number.isFinite(key) : typeof key !== 'string' || key.length > 512)) {
      throw new TypeError('Legacy record keys must be bounded strings or finite numbers.');
    }
    for (const key of request.keys) {
      const identity = `${request.storeName}/${typeof key}:${String(key)}`;
      if (seenKeys.has(identity)) throw new Error(`Legacy key ${String(key)} was requested more than once from ${request.storeName}.`);
      seenKeys.add(identity);
    }
  }
  if (totalKeys > MAX_REQUESTED_KEYS) throw new RangeError(`Legacy reads are limited to ${MAX_REQUESTED_KEYS} exact keys per request.`);

  return new Promise<LegacyDatabaseSnapshot>((resolve, reject) => {
    let settled = false;
    let database: IDBDatabase | undefined;
    const finish = (error?: unknown, snapshot?: LegacyDatabaseSnapshot) => {
      if (settled) return;
      settled = true;
      try { database?.close(); } catch { /* the browser may already have closed it */ }
      if (error) reject(error instanceof Error ? error : new Error('Legacy read-only snapshot failed.'));
      else resolve(snapshot!);
    };
    let openRequest: IDBOpenDBRequest;
    try {
      // No version argument: this can never request a schema upgrade.
      openRequest = factory!.open(descriptor.databaseName);
    } catch (error) {
      finish(error);
      return;
    }
    openRequest.onupgradeneeded = () => {
      // The inventory may have changed between databases() and open(). Abort
      // the initial version transaction rather than creating a replacement DB.
      try { openRequest.transaction?.abort(); } catch { /* transaction is already aborting */ }
      finish(new Error(`Legacy database ${descriptor.databaseName} changed after preflight. Refusing to create or upgrade it.`));
    };
    openRequest.onblocked = () => finish(new Error(`Legacy database ${descriptor.databaseName} is blocked by another tab. Close that tab and retry.`));
    openRequest.onerror = () => finish(openRequest.error ?? new Error(`Could not open legacy database ${descriptor.databaseName}.`));
    openRequest.onsuccess = () => {
      const openedDatabase = openRequest.result;
      if (settled) {
        try { openedDatabase.close(); } catch { /* late success after a rejected preflight */ }
        return;
      }
      database = openedDatabase;
      if (database.version !== descriptor.version) {
        finish(new Error(`Legacy database ${descriptor.databaseName} changed version after preflight. No data was read.`));
        return;
      }
      const missing = requests.flatMap(request => database!.objectStoreNames.contains(request.storeName) ? [] : [request.storeName]);
      if (missing.length) {
        finish(new Error(`Legacy database ${descriptor.databaseName} is missing declared store(s): ${missing.join(', ')}.`));
        return;
      }
      let transaction: IDBTransaction;
      const records: LegacyRecordValue[] = [];
      try {
        transaction = database.transaction(requests.map(request => request.storeName), 'readonly');
      } catch (error) {
        finish(error);
        return;
      }
      transaction.oncomplete = () => finish(undefined, Object.freeze({
        databaseName: descriptor.databaseName,
        databaseVersion: descriptor.version,
        ownerAppId: descriptor.ownerAppId,
        readAt: new Date().toISOString(),
        records: Object.freeze(records),
      }));
      transaction.onerror = () => finish(transaction.error ?? new Error(`Legacy read of ${descriptor.databaseName} failed.`));
      transaction.onabort = () => finish(transaction.error ?? new Error(`Legacy read of ${descriptor.databaseName} was aborted.`));
      for (const request of requests) {
        const store = transaction.objectStore(request.storeName);
        for (const key of request.keys) {
          const read = store.get(key);
          read.onsuccess = () => records.push(Object.freeze({
            storeName: request.storeName,
            key,
            found: read.result !== undefined,
            ...(read.result !== undefined ? { value: read.result } : {}),
          }));
          read.onerror = () => {
            try { transaction.abort(); } catch { /* transaction is already aborting */ }
          };
        }
      }
    };
  });
}

export interface ReadOnlyStringStorage {
  getItem(key: string): string | null;
}

export interface LegacyLocalStorageValue {
  readonly key: string;
  readonly value: string | null;
}

/** Reads only exact, source-verified localStorage keys. No key enumeration or writes are exposed. */
export interface LegacyLocalStorageReadLimits {
  readonly maxValueBytes?: number;
  readonly maxTotalBytes?: number;
}

const MAX_CONFIGURED_LOCAL_STORAGE_VALUE_BYTES = 8 * 1024 * 1024;
const MAX_CONFIGURED_LOCAL_STORAGE_TOTAL_BYTES = 12 * 1024 * 1024;

export function readLegacyLocalStorageKeys(
  storage: ReadOnlyStringStorage,
  keys: readonly string[],
  limits: LegacyLocalStorageReadLimits = {},
): readonly LegacyLocalStorageValue[] {
  if (!storage || typeof storage.getItem !== 'function') throw new Error('The caller did not provide a readable legacy storage object.');
  if (keys.length < 1 || keys.length > MAX_LOCAL_STORAGE_KEYS) {
    throw new RangeError(`Request between 1 and ${MAX_LOCAL_STORAGE_KEYS} exact localStorage keys.`);
  }
  const maxValueBytes = limits.maxValueBytes ?? MAX_LOCAL_STORAGE_VALUE_BYTES;
  const maxTotalBytes = limits.maxTotalBytes ?? MAX_LOCAL_STORAGE_TOTAL_BYTES;
  if (!Number.isSafeInteger(maxValueBytes) || maxValueBytes < 1 || maxValueBytes > MAX_CONFIGURED_LOCAL_STORAGE_VALUE_BYTES ||
      !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1 || maxTotalBytes > MAX_CONFIGURED_LOCAL_STORAGE_TOTAL_BYTES || maxValueBytes > maxTotalBytes) {
    throw new RangeError('Legacy localStorage read limits are outside the approved safety bounds.');
  }
  const seen = new Set<string>();
  let totalBytes = 0;
  const results: LegacyLocalStorageValue[] = [];
  for (const key of keys) {
    if (typeof key !== 'string' || key.length < 1 || key.length > 256) {
      throw new TypeError('Legacy localStorage keys must be non-empty strings no longer than 256 characters.');
    }
    const exactKeyAllowed = CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key);
    const patternedKeyAllowed = CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(({ pattern }) => pattern.test(key));
    if (!exactKeyAllowed && !patternedKeyAllowed) {
      throw new Error(`localStorage key ${key} is not in the CURIOID 2.0 read-only allowlist.`);
    }
    if (seen.has(key)) throw new Error(`localStorage key ${key} was requested more than once.`);
    seen.add(key);
    const value = storage.getItem(key);
    const bytes = new TextEncoder().encode(key).byteLength + (value === null ? 0 : new TextEncoder().encode(value).byteLength);
    if (bytes > maxValueBytes) throw new RangeError(`localStorage key ${key} exceeds its ${Math.floor(maxValueBytes / 1048576)} MiB per-value read limit.`);
    totalBytes += bytes;
    if (totalBytes > maxTotalBytes) throw new RangeError(`The selected legacy localStorage values exceed the ${Math.floor(maxTotalBytes / 1048576)} MiB read limit.`);
    results.push(Object.freeze({ key, value }));
  }
  return Object.freeze(results);
}


/**
 * A binary value found inside a legacy structured-clone record.
 * Binary content is portable only after its owning app routes it through a
 * verified byte-preserving asset transfer; it must never be JSON-stringified.
 */
export interface LegacyBinaryValueDescriptor {
  readonly path: string;
  readonly kind: 'blob' | 'file' | 'array-buffer' | 'typed-array' | 'data-view';
  readonly sizeBytes: number;
  readonly mimeType?: string;
}

/** A browser filesystem capability is origin/device-bound and must be reconnected. */
export interface LegacyFileSystemHandleDescriptor {
  readonly path: string;
  readonly kind: 'file' | 'directory' | 'unknown';
}

/**
 * Read-only classification of a structured-clone value before an owner-specific
 * transform. A truncated scan is not a portability approval.
 */
export interface LegacyValueInspection {
  readonly portable: boolean;
  readonly truncated: boolean;
  readonly visitedNodes: number;
  readonly binaryValues: readonly LegacyBinaryValueDescriptor[];
  readonly fileSystemHandles: readonly LegacyFileSystemHandleDescriptor[];
}

export interface LegacyValueInspectionLimits {
  readonly maxNodes?: number;
  readonly maxDepth?: number;
}

const MAX_LEGACY_INSPECTION_NODES = 100_000;
const MAX_LEGACY_INSPECTION_DEPTH = 128;

function legacyPrototypeDescriptor(value: object, key: PropertyKey): PropertyDescriptor | undefined {
  let current: object | null = value;
  while (current && current !== Object.prototype) {
    let descriptor: PropertyDescriptor | undefined;
    try { descriptor = Object.getOwnPropertyDescriptor(current, key); }
    catch { return undefined; }
    if (descriptor) return descriptor;
    try { current = Object.getPrototypeOf(current) as object | null; }
    catch { return undefined; }
  }
  return undefined;
}

function legacyPrototypeConstructorName(value: object): string {
  let prototype: object | null;
  try { prototype = Object.getPrototypeOf(value) as object | null; }
  catch { return ''; }
  if (!prototype) return '';
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'constructor');
  const constructor = descriptor?.value;
  return typeof constructor?.name === 'string' ? constructor.name : '';
}

function legacyHasMethod(value: object, name: string): boolean {
  return typeof legacyPrototypeDescriptor(value, name)?.value === 'function';
}

function legacyFileSystemHandleKind(value: object): 'file' | 'directory' | 'unknown' | null {
  const constructorName = legacyPrototypeConstructorName(value);
  if (constructorName === 'FileSystemFileHandle') return 'file';
  if (constructorName === 'FileSystemDirectoryHandle') return 'directory';
  if (constructorName.startsWith('FileSystem') && constructorName.endsWith('Handle')) return 'unknown';

  // Cross-realm and test-double fallback. Only classify the familiar
  // FileSystemHandle permission/identity surface plus its kind-specific API.
  const kindDescriptor = legacyPrototypeDescriptor(value, 'kind');
  const kind = kindDescriptor && Object.prototype.hasOwnProperty.call(kindDescriptor, 'value')
    ? kindDescriptor.value
    : undefined;
  const permissionSurface = legacyHasMethod(value, 'queryPermission') &&
    legacyHasMethod(value, 'requestPermission') &&
    legacyHasMethod(value, 'isSameEntry');
  if (permissionSurface && kind === 'file' &&
      legacyHasMethod(value, 'getFile') && legacyHasMethod(value, 'createWritable')) return 'file';
  if (permissionSurface && kind === 'directory' &&
      legacyHasMethod(value, 'getDirectoryHandle') && legacyHasMethod(value, 'getFileHandle') &&
      legacyHasMethod(value, 'removeEntry')) return 'directory';
  return null;
}

function legacyBinaryDescriptor(value: object, path: string): LegacyBinaryValueDescriptor | null {
  try {
    // Blob/File checks use native brand checks. Do not call Object#toString:
    // an arbitrary Symbol.toStringTag getter could execute during inspection.
    if (typeof Blob !== 'undefined' && value instanceof Blob) {
      const file = typeof File !== 'undefined' && value instanceof File;
      return Object.freeze({
        path,
        kind: file ? 'file' : 'blob',
        sizeBytes: value.size,
        mimeType: value.type || 'application/octet-stream',
      });
    }
    if (ArrayBuffer.isView(value)) {
      const view = value as ArrayBufferView;
      const constructorName = legacyPrototypeConstructorName(value);
      return Object.freeze({
        path,
        kind: constructorName === 'DataView' ? 'data-view' : 'typed-array',
        sizeBytes: view.byteLength,
      });
    }
    if (value instanceof ArrayBuffer) {
      return Object.freeze({ path, kind: 'array-buffer', sizeBytes: value.byteLength });
    }
  } catch { /* a detached or host buffer is reported as uninspectable */ }
  return null;
}

/**
 * Finds nested FileSystemFileHandle / FileSystemDirectoryHandle values without
 * requesting permissions, opening files, reading Blob bytes or changing data.
 * Blob/File and typed-array values are reported separately for owner-approved
 * binary transfer. Any getter/proxy/limit that prevents a complete scan marks
 * the result non-portable so callers fail closed.
 */
export function inspectLegacyValuePortability(
  input: unknown,
  limits: LegacyValueInspectionLimits = {},
): LegacyValueInspection {
  const maxNodes = limits.maxNodes ?? 20_000;
  const maxDepth = limits.maxDepth ?? 64;
  if (!Number.isSafeInteger(maxNodes) || maxNodes < 1 || maxNodes > MAX_LEGACY_INSPECTION_NODES ||
      !Number.isSafeInteger(maxDepth) || maxDepth < 1 || maxDepth > MAX_LEGACY_INSPECTION_DEPTH) {
    throw new RangeError('Legacy value inspection limits are outside the approved bounds.');
  }

  const binaryValues: LegacyBinaryValueDescriptor[] = [];
  const fileSystemHandles: LegacyFileSystemHandleDescriptor[] = [];
  const seen = new WeakSet<object>();
  let visitedNodes = 0;
  let truncated = false;

  const visit = (value: unknown, path: string, depth: number): void => {
    if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return;
    if (typeof value === 'function') { truncated = true; return; }
    if (depth > maxDepth || visitedNodes >= maxNodes) { truncated = true; return; }
    visitedNodes += 1;

    const handleKind = legacyFileSystemHandleKind(value);
    if (handleKind) {
      fileSystemHandles.push(Object.freeze({ path, kind: handleKind }));
      return;
    }
    const binary = legacyBinaryDescriptor(value, path);
    if (binary) { binaryValues.push(binary); return; }
    if (seen.has(value)) return;
    seen.add(value);

    try {
      if (value instanceof Map) {
        let index = 0;
        for (const [key, child] of Map.prototype.entries.call(value) as IterableIterator<[unknown, unknown]>) {
          visit(key, path + `[map:${index}:key]`, depth + 1);
          visit(child, path + `[map:${index}:value]`, depth + 1);
          index += 1;
          if (truncated) break;
        }
        return;
      }
      if (value instanceof Set) {
        let index = 0;
        for (const child of Set.prototype.values.call(value) as IterableIterator<unknown>) {
          visit(child, path + `[set:${index}]`, depth + 1);
          index += 1;
          if (truncated) break;
        }
        return;
      }

      let keys: PropertyKey[];
      try { keys = Reflect.ownKeys(value); }
      catch { truncated = true; return; }
      for (const key of keys) {
        let descriptor: PropertyDescriptor | undefined;
        try { descriptor = Object.getOwnPropertyDescriptor(value, key); }
        catch { truncated = true; return; }
        if (!descriptor) { truncated = true; return; }
        if (descriptor.get || descriptor.set) { truncated = true; continue; }
        const childPath = typeof key === 'symbol'
          ? path + `[${String(key)}]`
          : Array.isArray(value) && /^(0|[1-9][0-9]*)$/.test(String(key))
            ? path + '[' + key + ']'
            : /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(String(key))
              ? path + '.' + key
              : path + '[' + JSON.stringify(key) + ']';
        visit(descriptor.value, childPath, depth + 1);
        if (truncated) break;
      }
    } catch { truncated = true; }
  };

  visit(input, '$', 0);
  return Object.freeze({
    portable: fileSystemHandles.length === 0 && !truncated,
    truncated,
    visitedNodes,
    binaryValues: Object.freeze(binaryValues),
    fileSystemHandles: Object.freeze(fileSystemHandles),
  });
}
