import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createStoredRecord, validateStorageContract } from '../src/lib/storage/model.ts';
import { createAppStorage } from '../src/lib/storage/app-storage.ts';
import {
  CURIOID_LEGACY_DATABASES,
  CURIOID_LEGACY_LOCAL_STORAGE_KEYS,
  CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS,
  inspectLegacyDatabase,
  readLegacyDatabaseRecords,
  readLegacyLocalStorageKeys,
  inspectLegacyValuePortability,
} from '../src/lib/storage/legacy-readers.ts';
import {
  createBackup,
  parseAndValidateBackup,
  planRestore,
  restoreBackup,
} from '../src/lib/storage/backup.ts';

assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-duo-profile-v1'),
  'The actual current DUO persistent profile key must be included in the exact-key read-only inventory.');
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('duo-ultra-v2'),
  'The original DUO profile key must remain available as a read-only migration source.');

const legacyRoot = resolve(process.cwd(), '..', 'legacy-reference');
const [
  legacyProjectsCore,
  legacySiteRuntime,
  legacyCurioids,
  legacyOperatingSystems,
  legacyAether,
  legacyUmbra,
  legacyHypnograftStore,
  legacyCreativeTools,
  legacyFoodFoundry,
  legacyVisitorToolbox,
  v2OpfsAssetStore,
  v2EspenProProject,
] = await Promise.all([
  readFile(resolve(legacyRoot, 'runtime/projects/projects-core.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/site-runtime-current.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'apps/curioids/curioids-app.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/categories/projects-category-operating-systems.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-aether.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-umbra.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'hypnograft/indexeddb-store.mjs'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/categories/projects-category-creative-tools.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-food-foundry.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'apps/tools/visitor-toolbox.js'), 'utf8'),
  readFile(resolve(process.cwd(), 'src/lib/storage/opfs-assets.ts'), 'utf8'),
  readFile(resolve(process.cwd(), 'src/experiences/espen-pro-project.ts'), 'utf8'),
]);
const requireLegacyKey = (source, key, owner) => {
  assert.ok(source.includes(key), 'Legacy storage inventory entry has no source evidence in ' + owner + ': ' + key);
};
for (const key of [
  'curioid-sandbox-assistant-persona-v1',
  'curioid-exchange-sync',
  'curioid-motion-enabled',
  'curioid-motion-fps-v1',
  'curioid-master-volume',
  'curioid-project-preferences-v2:${id}',
  'curioid-assistant-mode-v1:${experienceId}',
  'curioid-assistant-voice-v1:${experienceId}',
  'curioid-exchange-seen-${id}-${folder.id}',
  'curioids_save_v4',
  'curioid-egg-hunt-enabled-v1',
  'curioid-egghunt-unlocked-v1',
  'curioid-important-notes-seen-v1',
]) requireLegacyKey(legacyProjectsCore, key, 'runtime/projects/projects-core.js');
for (const key of [
  'curioid-motion-fps-choice-v2',
  'curioid-app-display-scale-v1',
  'curioid-worker-recovery-',
]) requireLegacyKey(legacySiteRuntime, key, 'runtime/site-runtime-current.js');
requireLegacyKey(legacyCurioids, 'curioids-egg-hunt-guide-seen-v1', 'apps/curioids/curioids-app.js');
requireLegacyKey(legacyOperatingSystems, 'curioid.doors98.curioapp-trusted-publishers.v1',
  'runtime/projects/categories/projects-category-operating-systems.js');
requireLegacyKey(legacyAether, 'aether-assets-v1', 'runtime/projects/os/projects-os-aether.js');
requireLegacyKey(legacyUmbra, 'curioid-umbra-studio-v1', 'runtime/projects/os/projects-os-umbra.js');
requireLegacyKey(legacyProjectsCore, "'Doors98_C_Memory': new Set(['items','handles','restoreJournal'])", 'runtime/projects/projects-core.js');
for (const key of [
  'curioid-internal-clipboard-v1',
  'curioid-shared-os-sounds-v1',
  'curioid-exchange-handoff-history-v1',
  'curioid-site-expedition-v2',
  'curioid-egg-collection-v1',
  'curioid-user-desktop-v1:',
  'curioid-local-service-v1:',
  'curioid-local-service-delete-v1:',
  'curioid-universal-app-library-v1',
  'curioid-app-packages-v1',
]) requireLegacyKey(legacyProjectsCore, key, 'runtime/projects/projects-core.js');
for (const key of [
  'curioid-site-favorites-v1',
  'curioid-site-recents-v1',
  'curioid-site-window-session-v1',
  'curioid-site-memory-enabled-v1',
  'curioid-user-collections-v1',
  'curioid-ui-sounds:v1',
]) requireLegacyKey(legacySiteRuntime, key, 'runtime/site-runtime-current.js');
for (const key of [
  'curioid-doors98-notes-v1',
  'curioid-doors98-expert-mode-v1',
  'curioid-doors98-files-v1',
  'curioid-doors98-recycle-v1',
  'curioid-doors98-user-rooms-v1',
  'curioid-doors98-restore-points-v1',
  'curioid-doors98-appointments-v1',
  'curioid-doors98-sticky-v9',
  'curioid-doors98-habits-v1',
  'curioid-doors98-bella-mode-v3',
  'curioid-doors98-info-collapsed',
  'curioid-doors98-dock-collapsed',
]) requireLegacyKey(legacyOperatingSystems, key, 'runtime/projects/categories/projects-category-operating-systems.js');
for (const key of [
  'curioid-doors98-sound-preference-set-v1',
  'curioid-doors98-sound-enabled-v1',
  'curioid-doors98-sound-volume-v1',
  'curioid-doors98-startup-apps-v1',
  'curioid-doors98-confirm-actions',
  'curioid-doors98-clock-format',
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
  'curioid-doors98-app-favorites-v1',
  'curioid-doors98-app-recent-v1',
  'curioid-doors98-window-bounds-v1',
  'curioid-doors98-slide-draft-v1',
  'curioid-doors98-budget-currency-v1',
  'curioid-doors98-form-config-v1',
  'curioid-doors98-form-responses-v1',
]) requireLegacyKey(legacyOperatingSystems, key, 'runtime/projects/categories/projects-category-operating-systems.js');
for (const key of ['curioid-color-alchemist-palette-v1', 'curioid-idea-seeds-v1'])
  requireLegacyKey(legacyCreativeTools, key, 'runtime/projects/categories/projects-category-creative-tools.js');
for (const key of ['curioid-food-foundry-v1', 'curioid-food-foundry-v2', 'curioid-nourish-os-theme-v1', 'curioid-nourish-icon-layout-v1'])
  requireLegacyKey(legacyFoodFoundry, key, 'runtime/projects/os/projects-os-food-foundry.js');
for (const key of ['curioids_save_v4', 'curioid-egg-collection-v1', 'curioids_audio_v1', 'curioids-egg-hunt-guide-seen-v1'])
  requireLegacyKey(legacyCurioids, key, 'apps/curioids/curioids-app.js');
for (const key of ['curioid.toolbox.notes.v1', 'curioid.toolbox.tasks.v1', 'curioid.toolbox.tickets.v1', 'curioid.toolbox.drafts.v1', 'curioid.toolbox.bookmarks.v1'])
  requireLegacyKey(legacyVisitorToolbox, key, 'apps/tools/visitor-toolbox.js');
for (const key of [
  "curioid-kernel-audit-history-v1",
  "curioid-app-imported-manifests-v1",
  "curioid-sandbox-arcade-recipes-v1",
  "clipboard-board-v1",
  "desktop-shell-v1",
  "desktop-window-session-v1"
])
  requireLegacyKey(legacyProjectsCore, key, 'runtime/projects/projects-core.js');
for (const key of [
  "curioid-doors98-simon-best-v1",
  "curioid-doors98-reaction-best-v1",
  "curioid-doors98-bella-enabled-v1",
  "curioid-doors98-bella-chat-v1",
  "curioid-doors98-bella-personality-v1",
  "curioid-doors98-bella-voice-v1",
  "curioid-doors98-bella-memory-v1",
  "curioid-doors98-bella-learning-v1",
  "curioid-doors98-bella-position-v1",
  "curioid-doors98-bubble-best-v1",
  "curioid-doors98-time-log-v1",
  "curioid-doors98-world-clocks-v1",
  "curioid-doors98-snippets-v1",
  "curioid-doors98-layout-free-v9",
  "curioid-doors98-layout-free-v8",
  "curioid-doors98-layout-grid-v7",
  "curioid-doors98-oracle-v1",
  "curioid-doors98-minute-offset",
  "curioid-doors98-lost-property-v1",
  "curioid-doors98-signal-post-v1",
  "curioid-doors98-weather-ledger-v1",
  "curioid-doors98-census-v1",
  "curioid-doors98-frequency-locks-v1",
  "curioid-doors98-moth-observations-v1",
  "curioid-doors98-task-board-v1",
  "curioid-doors98-budget-v1",
  "curioid-doors98-focus-tasks-v1",
  "curioid-doors98-registry-v1",
  "curioid-doors98-clipboard-v1",
  "curioid-doors98-archive-v1",
  "curioid-doors98-atlas-visited-v1",
  "curioid-doors98-snake-best-v1",
  "curioid-doors98-2048-best-v1",
  "curioid-doors98-tetris-best-v1",
  "curioid-doors98-flappy-best-v1",
  "curioid-doors98-sliding-best-v1",
  "curioid-doors98-maze-best-v1",
  "curioid-doors98-hop-best-v1"
])
  requireLegacyKey(legacyOperatingSystems, key, 'runtime/projects/categories/projects-category-operating-systems.js');
requireLegacyKey(legacyProjectsCore, 'curioid-app-package-data-v1:', 'runtime/projects/projects-core.js');
requireLegacyKey(legacyProjectsCore, '/^[a-z][a-z0-9-]{2,39}$/i', 'installed app package ID validator');
requireLegacyKey(legacyOperatingSystems, 'curioid-doors98-ide-draft-', 'Doors98 Language Studio draft key');
requireLegacyKey(legacyOperatingSystems, 'curioid-doors98-ide-source-only-', 'Doors98 Language Studio source-only key');


for (const key of [
  'curioid-internal-clipboard-v1',
  'curioid-shared-os-sounds-v1',
  'curioid-exchange-handoff-history-v1',
  'curioid-site-expedition-v2',
  'curioid-egg-collection-v1',
  'curioid-site-favorites-v1',
  'curioid-site-recents-v1',
  'curioid-site-window-session-v1',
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
]) assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
  'A newly inventoried owner key must be explicitly allowlisted: ' + key);

// Every legacy IndexedDB descriptor must match its immutable source owner,
// schema version, and complete selected store list. Downloads is deliberately
// non-portable because it contains browser-bound directory handles.
const legacyDatabaseContracts = [
  {
    ownerAppId: 'curioid-kernel',
    databaseName: 'curioid-kernel-v1',
    version: 6,
    portable: true,
    stores: ['artifacts', 'permissions', 'artifact-index', 'local-records', 'host-operations', 'local-data-transfers'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_KERNEL_DB = 'curioid-kernel-v1';", 'const CURIOID_KERNEL_DB_VERSION = 6;'],
  },
  {
    ownerAppId: 'doors98',
    databaseName: 'Doors98_C_Memory',
    version: 2,
    portable: true,
    stores: ['items', 'restoreJournal'],
    nonPortableStores: ['handles'],
    source: legacyOperatingSystems,
    evidence: [
      "indexedDB.open('Doors98_C_Memory',2)",
      "createObjectStore('items'",
      "createObjectStore('restoreJournal'",
      "if(db.objectStoreNames.contains('handles'))upgradeTransaction.objectStore('handles').clear()",
    ],
  },
  {
    ownerAppId: 'doors98',
    databaseName: 'curioid-user-desktops-v1',
    version: 1,
    portable: true,
    stores: ['files'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_DESKTOP_DB='curioid-user-desktops-v1';", 'indexedDB.open(CURIOID_DESKTOP_DB,1)', "createObjectStore('files'"],
  },
  {
    ownerAppId: 'sandbox',
    databaseName: 'curioid-user-worlds-v1',
    version: 1,
    portable: true,
    stores: ['packages', 'kv'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_OS_DB='curioid-user-worlds-v1';", 'indexedDB.open(CURIOID_OS_DB,1)', "createObjectStore('packages'", "createObjectStore('kv'"],
  },
  {
    ownerAppId: 'sandbox',
    databaseName: 'curioid-os-studio-drafts-v1',
    version: 1,
    portable: true,
    stores: ['drafts'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_OS_DRAFT_DB='curioid-os-studio-drafts-v1';", 'indexedDB.open(CURIOID_OS_DRAFT_DB,1)', "createObjectStore('drafts'"],
  },
  {
    ownerAppId: 'browser-vault',
    databaseName: 'curioid-browser-vault-v1',
    version: 2,
    portable: true,
    stores: ['artifacts', 'quotas'],
    source: legacyProjectsCore,
    evidence: [
      "const CURIOID_VAULT_DB = 'curioid-browser-vault-v1';",
      'const CURIOID_VAULT_DB_VERSION = 2;',
      "const CURIOID_VAULT_STORE = 'artifacts';",
      "const CURIOID_VAULT_QUOTA_STORE = 'quotas';",
    ],
  },
  {
    ownerAppId: 'downloads-connection',
    databaseName: 'curioid-downloads-connection-v1',
    version: 1,
    portable: false,
    stores: ['connections'],
    source: legacyProjectsCore,
    evidence: [
      "const CURIOID_DOWNLOADS_DB = 'curioid-downloads-connection-v1';",
      "const CURIOID_DOWNLOADS_STORE = 'connections';",
      "const OS_BACKUP_EXCLUDED_DATABASES = new Set(['curioid-downloads-connection-v1']);",
    ],
  },
  {
    ownerAppId: 'umbra-os',
    databaseName: 'curioid-umbra-studio-v1',
    version: 1,
    portable: true,
    stores: ['documents'],
    source: legacyUmbra,
    evidence: ["indexedDB.open('curioid-umbra-studio-v1',1)", "createObjectStore('documents')"],
  },
  {
    ownerAppId: 'aether-os',
    databaseName: 'aether-os-local-v1',
    version: 1,
    portable: true,
    stores: ['workspaces', 'assets'],
    source: legacyAether,
    evidence: [
      "const IDB_NAME='aether-os-local-v1',DB_VERSION=1,",
      "createObjectStore('workspaces'",
      "createObjectStore('assets'",
      "'aether-assets-v1'",
    ],
  },
  {
    ownerAppId: 'curioid-exchange',
    databaseName: 'curioid-exchange-v1',
    version: 3,
    portable: true,
    stores: ['items'],
    source: legacyProjectsCore,
    evidence: [
      "const EXCHANGE_DB_NAME = 'curioid-exchange-v1';",
      'const EXCHANGE_DB_VERSION = 3;',
      'indexedDB.open(EXCHANGE_DB_NAME, EXCHANGE_DB_VERSION)',
    ],
  },
  {
    ownerAppId: 'hypnograft',
    databaseName: 'hypnograft.workspace',
    version: 1,
    portable: true,
    stores: ['records', 'meta'],
    source: legacyHypnograftStore,
    evidence: [
      "export const HYPNOGRAFT_DB = 'hypnograft.workspace';",
      'export const HYPNOGRAFT_DB_VERSION = 1;',
      "const RECORDS = 'records';",
      "const META = 'meta';",
    ],
  },
  {
    ownerAppId: 'hypnograft',
    databaseName: 'dreamforger.workspace',
    version: 1,
    portable: true,
    stores: ['records', 'meta'],
    source: legacyHypnograftStore,
    evidence: [
      "export const HYPNOGRAFT_LEGACY_DB = 'dreamforger.workspace';",
      'export const HYPNOGRAFT_DB_VERSION = 1;',
      "const RECORDS = 'records';",
      "const META = 'meta';",
    ],
  },
];
assert.equal(CURIOID_LEGACY_DATABASES.length, legacyDatabaseContracts.length,
  'The legacy IndexedDB inventory must be complete against every source-owned descriptor in this release.');
assert.equal(new Set(CURIOID_LEGACY_DATABASES.map(item => item.databaseName)).size,
  CURIOID_LEGACY_DATABASES.length, 'Legacy database descriptors must have unique database names.');
for (const contract of legacyDatabaseContracts) {
  const descriptor = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === contract.databaseName);
  assert.ok(descriptor, 'A source-owned legacy IndexedDB database is missing from the read-only inventory: ' + contract.databaseName);
  assert.equal(descriptor.ownerAppId, contract.ownerAppId, 'Legacy database owner mismatch: ' + contract.databaseName);
  assert.equal(descriptor.version, contract.version, 'Legacy database schema version mismatch: ' + contract.databaseName);
  assert.equal(descriptor.portable, contract.portable, 'Legacy database portability mismatch: ' + contract.databaseName);
  assert.deepEqual(descriptor.stores, contract.stores, 'Legacy database store inventory mismatch: ' + contract.databaseName);
  assert.deepEqual(descriptor.nonPortableStores ?? [], contract.nonPortableStores ?? [], 'Non-portable legacy store inventory mismatch: ' + contract.databaseName);
  for (const evidence of contract.evidence) {
    requireLegacyKey(contract.source, evidence, contract.databaseName);
  }
  for (const storeName of contract.stores) {
    assert.ok(contract.source.includes("'" + storeName + "'") || contract.source.includes('"' + storeName + '"'),
      'A declared legacy database store has no source evidence: ' + contract.databaseName + '/' + storeName);
  }
}
assert.match(
  CURIOID_LEGACY_DATABASES.find(item => item.databaseName === 'dreamforger.workspace')?.note || '',
  /Historical fallback/,
  'The historical HYPNOGRAFT database must stay documented as a fallback, not a cutover target.',
);


for (const evidence of [
  "const OPFS_ASSET_DIR='aether-assets-v1';",
  'dir.getFileHandle(`${id}.bin`,{create:true})',
  'handle.getFile()',
  'if(file.size>64*1024*1024)',
]) requireLegacyKey(legacyAether, evidence, 'runtime/projects/os/projects-os-aether.js');
requireLegacyKey(v2OpfsAssetStore, "root.getDirectoryHandle('curioid-v2-assets', { create })",
  'v2/src/lib/storage/opfs-assets.ts');
requireLegacyKey(v2OpfsAssetStore, 'const fileName = `${digest}.blob`;',
  'v2/src/lib/storage/opfs-assets.ts');
requireLegacyKey(v2OpfsAssetStore, 'await sha256(verified) !== digest',
  'v2/src/lib/storage/opfs-assets.ts');
requireLegacyKey(v2EspenProProject, 'ESPEN_PRO_MEDIA_MAX_BYTES = 256 * 1024 * 1024',
  'v2/src/experiences/espen-pro-project.ts');
requireLegacyKey(v2EspenProProject, "assets.put(ESPEN_PRO_MEDIA_CONTRACT, 'media-' + sourceId, blob)",
  'v2/src/experiences/espen-pro-project.ts');

// Aether's OPFS bytes are a separate part of the backup contract; fail closed
// if its owner, filename convention or hard export bounds drift.
for (const evidence of [
  "const OS_AETHER_OPFS_DIRECTORY = 'aether-assets-v1';",
  'const OS_AETHER_OPFS_MAX_FILE = 64 * 1024 * 1024;',
  'const OS_AETHER_OPFS_MAX_TOTAL = 120 * 1024 * 1024;',
  'const OS_AETHER_OPFS_MAX_FILES = 5000;',
  'const OS_AETHER_OPFS_FILE_NAME = /^a_[a-z0-9]{1,20}_[a-z0-9]{4,12}\\.bin$/i;',
]) requireLegacyKey(legacyProjectsCore, evidence, 'Aether OPFS backup contract');


assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid:duo-profile-storage:v1'),
  'The DUO Web Locks lock name must never be treated as a saved-data key.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('duo-turn-servers-v1'),
  'Session-only DUO TURN configuration must not enter portable legacy storage reads.');

for (const key of [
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
]) {
  assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
    'A source-verified legacy localStorage key is missing from the exact-key inventory: ' + key);
}
for (const key of [
  "curioid-kernel-audit-history-v1",
  "curioid-app-imported-manifests-v1",
  "curioid-sandbox-arcade-recipes-v1",
  "clipboard-board-v1",
  "desktop-shell-v1",
  "desktop-window-session-v1",
  "curioid-doors98-simon-best-v1",
  "curioid-doors98-reaction-best-v1",
  "curioid-doors98-bella-enabled-v1",
  "curioid-doors98-bella-chat-v1",
  "curioid-doors98-bella-personality-v1",
  "curioid-doors98-bella-voice-v1",
  "curioid-doors98-bella-memory-v1",
  "curioid-doors98-bella-learning-v1",
  "curioid-doors98-bella-position-v1",
  "curioid-doors98-bubble-best-v1",
  "curioid-doors98-time-log-v1",
  "curioid-doors98-world-clocks-v1",
  "curioid-doors98-snippets-v1",
  "curioid-doors98-layout-free-v9",
  "curioid-doors98-layout-free-v8",
  "curioid-doors98-layout-grid-v7",
  "curioid-doors98-oracle-v1",
  "curioid-doors98-minute-offset",
  "curioid-doors98-lost-property-v1",
  "curioid-doors98-signal-post-v1",
  "curioid-doors98-weather-ledger-v1",
  "curioid-doors98-census-v1",
  "curioid-doors98-frequency-locks-v1",
  "curioid-doors98-moth-observations-v1",
  "curioid-doors98-task-board-v1",
  "curioid-doors98-budget-v1",
  "curioid-doors98-focus-tasks-v1",
  "curioid-doors98-registry-v1",
  "curioid-doors98-clipboard-v1",
  "curioid-doors98-archive-v1",
  "curioid-doors98-atlas-visited-v1",
  "curioid-doors98-snake-best-v1",
  "curioid-doors98-2048-best-v1",
  "curioid-doors98-tetris-best-v1",
  "curioid-doors98-flappy-best-v1",
  "curioid-doors98-sliding-best-v1",
  "curioid-doors98-maze-best-v1",
  "curioid-doors98-hop-best-v1"
]) {
  assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
    'A source-inventoried shared or Doors98 record must remain explicitly allowlisted: ' + key);
}
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid.doors98.curioapp-trusted-publishers.v1'),
  'Code-signing publisher trust must never enter a portable legacy data read.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-exchange-sync'),
  'Cross-tab Exchange change signals are transient coordination data, not portable user records.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid:visitor-toolbox:storage:v1'),
  'The Visitor Toolbox Web Locks name is coordination metadata, not a localStorage value.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid:user-collections-write-v1'),
  'The user-collections Web Locks name must not enter the portable localStorage inventory.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-system-restore-journal-v1'),
  'The full-system crash-recovery journal is operational state, not portable app data.');
for (const key of [
  'curioid-app-package-connect-enabled-v1',
  'curioid-app-package-connect-fields-v1',
  'curioid-app-package-connect-epochs-v1',
  'curioid-doors98-curioapp-publisher-trust-v1',
  'curioid-doors98-curioapp-install-v1',
]) assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
  'Permission, consent, publisher trust and install locks must never migrate as ordinary app records: ' + key);
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-project-preferences-v2:gravity-garden')),
  'Per-experience project preferences must be discoverable only by their complete stable key.');
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-assistant-mode-v1:gravity-garden')));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-assistant-voice-v1:gravity-garden')));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-exchange' && item.pattern.test('curioid-exchange-seen-doors98-inbox')));
assert.equal(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.pattern.test('curioid-project-preferences-v2:../other-owner')), false,
  'Dynamic key patterns must reject traversal and malformed owner identifiers.');
const localServiceRecordKey = 'curioid-local-service-v1:gravity-garden::personal-items::note-001';
const localServiceDeleteKey = 'curioid-local-service-delete-v1:gravity-garden::personal-items::note-001';
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-user-desktop-v1:gravity-garden')));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test(localServiceRecordKey)));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test(localServiceDeleteKey)));

const packageDataKey = 'curioid-app-package-data-v1:my-custom-app';
const ideDraftKey = 'curioid-doors98-ide-draft-javascript';
const ideSourceOnlyKey = 'curioid-doors98-ide-source-only-py';
for (const [ownerAppId, key] of [
  ['curioid-app-packages', packageDataKey],
  ['doors98', ideDraftKey],
  ['doors98', ideSourceOnlyKey],
]) assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === ownerAppId && item.pattern.test(key)),
  'A bounded app-owned legacy key family must accept its complete source-generated key: ' + key);
for (const invalidKey of [
  'curioid-app-package-data-v1:../other-owner',
  'curioid-app-package-data-v1:ab',
  'curioid-doors98-ide-draft-python',
  'curioid-doors98-ide-source-only-verylongextension',
  'curioid-doors98-ide-source-only-py::other',
]) assert.equal(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item => item.pattern.test(invalidKey)), false,
  'App package and IDE key patterns must reject malformed identifiers/formats: ' + invalidKey);

for (const invalidKey of [
  'curioid-user-desktop-v1:../other-owner',
  'curioid-local-service-v1:gravity-garden::unknown-service::note-001',
  'curioid-local-service-v1:gravity-garden::personal-items::note::foreign',
  'curioid-local-service-delete-v1:../owner::personal-items::note-001',
]) assert.equal(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item => item.pattern.test(invalidKey)), false,
  'Owner-scoped key patterns must reject malformed identifiers and service boundaries: ' + invalidKey);



class MemoryRecordDriver {
  records = new Map();
  async get(key) { return this.records.get(key) ?? null; }
  async put(record) {
    const previous = this.records.get(record.storageKey);
    const saved = previous ? { ...record, createdAt: previous.createdAt } : record;
    this.records.set(record.storageKey, structuredClone(saved));
    return structuredClone(saved);
  }
  async compareAndPut(record, expectedUpdatedAt) {
    const previous = this.records.get(record.storageKey) ?? null;
    if ((previous?.updatedAt ?? null) !== expectedUpdatedAt) return null;
    const updatedAt = previous && Date.parse(record.updatedAt) <= Date.parse(previous.updatedAt)
      ? new Date(Date.parse(previous.updatedAt) + 1).toISOString()
      : record.updatedAt;
    const saved = previous ? { ...record, createdAt: previous.createdAt, updatedAt } : record;
    this.records.set(record.storageKey, structuredClone(saved));
    return structuredClone(saved);
  }
  async delete(key) { return this.records.delete(key); }
  async list(scope) {
    return [...this.records.values()].filter(item => item.ownerAppId === scope.ownerAppId && item.namespace === scope.namespace);
  }
  async listAll() { return [...this.records.values()]; }
  async applyRestore(records, scopes, options) {
    const keys = new Set(scopes.map(scope => JSON.stringify([scope.ownerAppId, scope.namespace])));
    let removed = 0;
    if (options.replaceScopes) {
      for (const [key, record] of this.records) {
        if (keys.has(JSON.stringify([record.ownerAppId, record.namespace]))) {
          this.records.delete(key);
          removed += 1;
        }
      }
    }
    let inserted = 0, replaced = 0, skipped = 0;
    for (const record of records) {
      const previous = this.records.get(record.storageKey);
      if (previous && options.conflictPolicy === 'keep-existing') { skipped += 1; continue; }
      this.records.set(record.storageKey, structuredClone(record));
      if (previous) replaced += 1; else inserted += 1;
    }
    return { inserted, replaced, skipped, removed };
  }
}

const duo = { appId: 'duo', namespace: 'duo/projects', schemaVersion: 1 };
const umbra = { appId: 'umbra-os', namespace: 'umbra-os/documents', schemaVersion: 2 };
assert.doesNotThrow(() => validateStorageContract(duo));
assert.throws(() => validateStorageContract({ appId: 'duo', namespace: 'umbra-os/projects', schemaVersion: 1 }), /must remain inside owner/);
assert.throws(() => validateStorageContract({ appId: 'duo', namespace: 'duo/../escape', schemaVersion: 1 }), /invalid/);

const driver = new MemoryRecordDriver();
const duoStorage = createAppStorage(duo, driver);
const umbraStorage = createAppStorage(umbra, driver);
const first = await duoStorage.put('match-001', { rounds: [1, 2, 3], winner: 'left' });
assert.equal(first.ownerAppId, 'duo');
assert.equal((await duoStorage.get('match-001'))?.winner, 'left');
const concurrentSaves = await Promise.all([
  duoStorage.put('match-001', { rounds: [4], winner: 'right' }),
  duoStorage.put('match-001', { rounds: [5], winner: 'left' }),
]);
assert.ok(concurrentSaves.every(record => record.createdAt === first.createdAt));
assert.equal((await duoStorage.getRecord('match-001'))?.createdAt, first.createdAt);
assert.equal((await duoStorage.list()).length, 1);
const casInitial = await duoStorage.put('cas-document', { revision: 1 });
const casSaved = await duoStorage.compareAndPut('cas-document', casInitial.updatedAt, { revision: 2 });
assert.equal(casSaved?.payload.revision, 2);
assert.equal(casSaved?.createdAt, casInitial.createdAt);
assert.ok(casSaved && casSaved.updatedAt > casInitial.updatedAt);
assert.equal(await duoStorage.compareAndPut('cas-document', casInitial.updatedAt, { revision: 3 }), null,
  'A stale compare-and-put must not overwrite a newer document.');
const casCreated = await duoStorage.compareAndPut('cas-new-document', null, { revision: 1 });
assert.equal(casCreated?.payload.revision, 1);
assert.equal(await duoStorage.compareAndPut('cas-new-document', null, { revision: 99 }), null,
  'A null expected timestamp must assert that the record does not already exist.');
await umbraStorage.put('document-001', { title: 'Untitled', layers: [] });
assert.equal((await umbraStorage.list()).length, 1);
assert.equal((await duoStorage.list()).length, 3,
  'The DUO owner should retain its match record plus the two CAS fixtures.');
assert.equal(await duoStorage.delete('match-001'), true);
assert.equal(await duoStorage.get('match-001'), null);

const sourceRecord = createStoredRecord(duo, 'match-restore', { score: 9 }, {
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
});
const existing = createStoredRecord(duo, 'match-existing', { score: 1 });
const backup = await createBackup({ records: [sourceRecord], createdAt: '2026-12-11T12:00:00.000Z' });
const serialized = JSON.stringify(backup);
const decoded = await parseAndValidateBackup(serialized);
assert.equal(decoded.recordCount, 1);
assert.equal(decoded.records[0].id, 'match-restore');
const plan = planRestore(decoded, [existing]);
assert.equal(plan.newRecords.length, 1);
assert.equal(plan.replacements.length, 0);
assert.equal(plan.schemaConflicts.length, 0);

const binary = new Uint8Array([0, 1, 2, 3, 250, 251, 252]);
const crypto = await import('node:crypto');
const hash = crypto.createHash('sha256').update(binary).digest('hex');
const assetRef = {
  id: 'preview-image',
  ownerAppId: 'duo',
  namespace: 'duo/projects',
  mimeType: 'image/png',
  sizeBytes: binary.byteLength,
  sha256: hash,
  storage: 'opfs',
  createdAt: '2026-12-11T12:00:00.000Z',
};
const backupWithAsset = await createBackup({
  records: [sourceRecord],
  assets: [{ reference: assetRef, bytes: binary }],
});
assert.equal((await parseAndValidateBackup(backupWithAsset)).assetCount, 1);
const corrupted = structuredClone(backupWithAsset);
corrupted.assets[0].dataBase64 = 'AAAA';
await assert.rejects(() => parseAndValidateBackup(corrupted), /SHA-256 verification/);


const binaryBlob = new Blob([new Uint8Array([0, 1, 2, 253, 254, 255])], { type: 'application/octet-stream' });
const binaryFile = new File([new Uint8Array([9, 8, 7, 0, 250])], 'capture.bin', {
  type: 'application/octet-stream',
  lastModified: 1_765_737_600_000,
});
const typedBacking = new Uint8Array([99, 0, 1, 2, 3, 88]);
const typedSlice = new Uint16Array(typedBacking.buffer, 2, 2);
const dataViewBytes = new Uint8Array([77, 12, 34, 56, 90]);
const dataView = new DataView(dataViewBytes.buffer, 1, 3);
const fileHandlePrototype = {
  getFile() { throw new Error('portability inspection must not open a file'); },
  createWritable() { throw new Error('portability inspection must not create a writer'); },
  queryPermission() { throw new Error('portability inspection must not request permission'); },
  requestPermission() { throw new Error('portability inspection must not request permission'); },
  isSameEntry() { throw new Error('portability inspection must not compare host entries'); },
};
Object.defineProperty(fileHandlePrototype, 'constructor', { value: { name: 'FileSystemFileHandle' } });
const nestedFileHandle = Object.create(fileHandlePrototype);
Object.defineProperty(nestedFileHandle, 'kind', { value: 'file', enumerable: true });
const directoryHandlePrototype = {
  getDirectoryHandle() { throw new Error('portability inspection must not open a directory'); },
  getFileHandle() { throw new Error('portability inspection must not open a file'); },
  removeEntry() { throw new Error('portability inspection must not remove an entry'); },
  queryPermission() { throw new Error('portability inspection must not request permission'); },
  requestPermission() { throw new Error('portability inspection must not request permission'); },
  isSameEntry() { throw new Error('portability inspection must not compare host entries'); },
};
Object.defineProperty(directoryHandlePrototype, 'constructor', { value: { name: 'FileSystemDirectoryHandle' } });
const nestedDirectoryHandle = Object.create(directoryHandlePrototype);
Object.defineProperty(nestedDirectoryHandle, 'kind', { value: 'directory', enumerable: true });
const nestedLegacyValue = {
  project: { attachment: binaryBlob, originalFile: binaryFile },
  thumbnails: new Map([['preview', typedSlice]]),
  samples: new Set([dataView, new Uint8Array([4, 3, 2, 1])]),
  hostBindings: [{ file: nestedFileHandle }, new Map([['folder', nestedDirectoryHandle]])],
};
const portability = inspectLegacyValuePortability(nestedLegacyValue);
assert.equal(portability.portable, false, 'A nested FileSystemHandle must block portable conversion.');
assert.equal(portability.truncated, false, 'A fully inspected structured-clone record should not be marked incomplete.');
assert.deepEqual(portability.fileSystemHandles, [
  { path: '$.hostBindings[0].file', kind: 'file' },
  { path: '$.hostBindings[1][map:0:value]', kind: 'directory' },
]);
assert.deepEqual(
  portability.binaryValues.map(item => [item.kind, item.sizeBytes]),
  [['blob', 6], ['file', 5], ['typed-array', typedSlice.byteLength], ['data-view', 3], ['typed-array', 4]],
  'Blob, File, typed-array and DataView payloads must be discovered without reading or flattening their bytes.',
);
const binaryGetterState = { calls: 0 };
const getterValue = Object.defineProperty({}, 'hidden', {
  enumerable: true,
  get() { binaryGetterState.calls += 1; return nestedFileHandle; },
});
const getterInspection = inspectLegacyValuePortability(getterValue);
assert.equal(binaryGetterState.calls, 0, 'Portability inspection must never invoke user-defined getters.');
assert.equal(getterInspection.portable, false);
assert.equal(getterInspection.truncated, true, 'An accessor that cannot be inspected must fail closed.');
assert.equal(inspectLegacyValuePortability({ kind: 'file', name: 'ordinary.json' }).portable, true,
  'An ordinary object with a file-like label is not a browser filesystem handle.');
assert.equal(inspectLegacyValuePortability({ nested: { deeper: nestedFileHandle } }, { maxDepth: 1 }).portable, false,
  'A depth-limited scan must never approve an incompletely inspected record.');
assert.throws(() => inspectLegacyValuePortability({}, { maxNodes: 100_001 }), /inspection limits/);

import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createStoredRecord, validateStorageContract } from '../src/lib/storage/model.ts';
import { createAppStorage } from '../src/lib/storage/app-storage.ts';
import {
  CURIOID_LEGACY_DATABASES,
  CURIOID_LEGACY_LOCAL_STORAGE_KEYS,
  CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS,
  inspectLegacyDatabase,
  readLegacyDatabaseRecords,
  readLegacyLocalStorageKeys,
  inspectLegacyValuePortability,
} from '../src/lib/storage/legacy-readers.ts';
import {
  createBackup,
  parseAndValidateBackup,
  planRestore,
  restoreBackup,
} from '../src/lib/storage/backup.ts';

assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-duo-profile-v1'),
  'The actual current DUO persistent profile key must be included in the exact-key read-only inventory.');
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('duo-ultra-v2'),
  'The original DUO profile key must remain available as a read-only migration source.');

const legacyRoot = resolve(process.cwd(), '..', 'legacy-reference');
const [
  legacyProjectsCore,
  legacySiteRuntime,
  legacyCurioids,
  legacyOperatingSystems,
  legacyAether,
  legacyUmbra,
  legacyHypnograftStore,
  legacyCreativeTools,
  legacyFoodFoundry,
  legacyVisitorToolbox,
  v2OpfsAssetStore,
  v2EspenProProject,
] = await Promise.all([
  readFile(resolve(legacyRoot, 'runtime/projects/projects-core.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/site-runtime-current.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'apps/curioids/curioids-app.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/categories/projects-category-operating-systems.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-aether.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-umbra.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'hypnograft/indexeddb-store.mjs'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/categories/projects-category-creative-tools.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-food-foundry.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'apps/tools/visitor-toolbox.js'), 'utf8'),
  readFile(resolve(process.cwd(), 'src/lib/storage/opfs-assets.ts'), 'utf8'),
  readFile(resolve(process.cwd(), 'src/experiences/espen-pro-project.ts'), 'utf8'),
]);
const requireLegacyKey = (source, key, owner) => {
  assert.ok(source.includes(key), 'Legacy storage inventory entry has no source evidence in ' + owner + ': ' + key);
};
for (const key of [
  'curioid-sandbox-assistant-persona-v1',
  'curioid-exchange-sync',
  'curioid-motion-enabled',
  'curioid-motion-fps-v1',
  'curioid-master-volume',
  'curioid-project-preferences-v2:${id}',
  'curioid-assistant-mode-v1:${experienceId}',
  'curioid-assistant-voice-v1:${experienceId}',
  'curioid-exchange-seen-${id}-${folder.id}',
  'curioids_save_v4',
  'curioid-egg-hunt-enabled-v1',
  'curioid-egghunt-unlocked-v1',
  'curioid-important-notes-seen-v1',
]) requireLegacyKey(legacyProjectsCore, key, 'runtime/projects/projects-core.js');
for (const key of [
  'curioid-motion-fps-choice-v2',
  'curioid-app-display-scale-v1',
  'curioid-worker-recovery-',
]) requireLegacyKey(legacySiteRuntime, key, 'runtime/site-runtime-current.js');
requireLegacyKey(legacyCurioids, 'curioids-egg-hunt-guide-seen-v1', 'apps/curioids/curioids-app.js');
requireLegacyKey(legacyOperatingSystems, 'curioid.doors98.curioapp-trusted-publishers.v1',
  'runtime/projects/categories/projects-category-operating-systems.js');
requireLegacyKey(legacyAether, 'aether-assets-v1', 'runtime/projects/os/projects-os-aether.js');
requireLegacyKey(legacyUmbra, 'curioid-umbra-studio-v1', 'runtime/projects/os/projects-os-umbra.js');
requireLegacyKey(legacyProjectsCore, "'Doors98_C_Memory': new Set(['items','handles','restoreJournal'])", 'runtime/projects/projects-core.js');
for (const key of [
  'curioid-internal-clipboard-v1',
  'curioid-shared-os-sounds-v1',
  'curioid-exchange-handoff-history-v1',
  'curioid-site-expedition-v2',
  'curioid-egg-collection-v1',
  'curioid-user-desktop-v1:',
  'curioid-local-service-v1:',
  'curioid-local-service-delete-v1:',
  'curioid-universal-app-library-v1',
  'curioid-app-packages-v1',
]) requireLegacyKey(legacyProjectsCore, key, 'runtime/projects/projects-core.js');
for (const key of [
  'curioid-site-favorites-v1',
  'curioid-site-recents-v1',
  'curioid-site-window-session-v1',
  'curioid-site-memory-enabled-v1',
  'curioid-user-collections-v1',
  'curioid-ui-sounds:v1',
]) requireLegacyKey(legacySiteRuntime, key, 'runtime/site-runtime-current.js');
for (const key of [
  'curioid-doors98-notes-v1',
  'curioid-doors98-expert-mode-v1',
  'curioid-doors98-files-v1',
  'curioid-doors98-recycle-v1',
  'curioid-doors98-user-rooms-v1',
  'curioid-doors98-restore-points-v1',
  'curioid-doors98-appointments-v1',
  'curioid-doors98-sticky-v9',
  'curioid-doors98-habits-v1',
  'curioid-doors98-bella-mode-v3',
  'curioid-doors98-info-collapsed',
  'curioid-doors98-dock-collapsed',
]) requireLegacyKey(legacyOperatingSystems, key, 'runtime/projects/categories/projects-category-operating-systems.js');
for (const key of [
  'curioid-doors98-sound-preference-set-v1',
  'curioid-doors98-sound-enabled-v1',
  'curioid-doors98-sound-volume-v1',
  'curioid-doors98-startup-apps-v1',
  'curioid-doors98-confirm-actions',
  'curioid-doors98-clock-format',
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
  'curioid-doors98-app-favorites-v1',
  'curioid-doors98-app-recent-v1',
  'curioid-doors98-window-bounds-v1',
  'curioid-doors98-slide-draft-v1',
  'curioid-doors98-budget-currency-v1',
  'curioid-doors98-form-config-v1',
  'curioid-doors98-form-responses-v1',
]) requireLegacyKey(legacyOperatingSystems, key, 'runtime/projects/categories/projects-category-operating-systems.js');
for (const key of ['curioid-color-alchemist-palette-v1', 'curioid-idea-seeds-v1'])
  requireLegacyKey(legacyCreativeTools, key, 'runtime/projects/categories/projects-category-creative-tools.js');
for (const key of ['curioid-food-foundry-v1', 'curioid-food-foundry-v2', 'curioid-nourish-os-theme-v1', 'curioid-nourish-icon-layout-v1'])
  requireLegacyKey(legacyFoodFoundry, key, 'runtime/projects/os/projects-os-food-foundry.js');
for (const key of ['curioids_save_v4', 'curioid-egg-collection-v1', 'curioids_audio_v1', 'curioids-egg-hunt-guide-seen-v1'])
  requireLegacyKey(legacyCurioids, key, 'apps/curioids/curioids-app.js');
for (const key of ['curioid.toolbox.notes.v1', 'curioid.toolbox.tasks.v1', 'curioid.toolbox.tickets.v1', 'curioid.toolbox.drafts.v1', 'curioid.toolbox.bookmarks.v1'])
  requireLegacyKey(legacyVisitorToolbox, key, 'apps/tools/visitor-toolbox.js');
for (const key of [
  "curioid-kernel-audit-history-v1",
  "curioid-app-imported-manifests-v1",
  "curioid-sandbox-arcade-recipes-v1",
  "clipboard-board-v1",
  "desktop-shell-v1",
  "desktop-window-session-v1"
])
  requireLegacyKey(legacyProjectsCore, key, 'runtime/projects/projects-core.js');
for (const key of [
  "curioid-doors98-simon-best-v1",
  "curioid-doors98-reaction-best-v1",
  "curioid-doors98-bella-enabled-v1",
  "curioid-doors98-bella-chat-v1",
  "curioid-doors98-bella-personality-v1",
  "curioid-doors98-bella-voice-v1",
  "curioid-doors98-bella-memory-v1",
  "curioid-doors98-bella-learning-v1",
  "curioid-doors98-bella-position-v1",
  "curioid-doors98-bubble-best-v1",
  "curioid-doors98-time-log-v1",
  "curioid-doors98-world-clocks-v1",
  "curioid-doors98-snippets-v1",
  "curioid-doors98-layout-free-v9",
  "curioid-doors98-layout-free-v8",
  "curioid-doors98-layout-grid-v7",
  "curioid-doors98-oracle-v1",
  "curioid-doors98-minute-offset",
  "curioid-doors98-lost-property-v1",
  "curioid-doors98-signal-post-v1",
  "curioid-doors98-weather-ledger-v1",
  "curioid-doors98-census-v1",
  "curioid-doors98-frequency-locks-v1",
  "curioid-doors98-moth-observations-v1",
  "curioid-doors98-task-board-v1",
  "curioid-doors98-budget-v1",
  "curioid-doors98-focus-tasks-v1",
  "curioid-doors98-registry-v1",
  "curioid-doors98-clipboard-v1",
  "curioid-doors98-archive-v1",
  "curioid-doors98-atlas-visited-v1",
  "curioid-doors98-snake-best-v1",
  "curioid-doors98-2048-best-v1",
  "curioid-doors98-tetris-best-v1",
  "curioid-doors98-flappy-best-v1",
  "curioid-doors98-sliding-best-v1",
  "curioid-doors98-maze-best-v1",
  "curioid-doors98-hop-best-v1"
])
  requireLegacyKey(legacyOperatingSystems, key, 'runtime/projects/categories/projects-category-operating-systems.js');
requireLegacyKey(legacyProjectsCore, 'curioid-app-package-data-v1:', 'runtime/projects/projects-core.js');
requireLegacyKey(legacyProjectsCore, '/^[a-z][a-z0-9-]{2,39}$/i', 'installed app package ID validator');
requireLegacyKey(legacyOperatingSystems, 'curioid-doors98-ide-draft-', 'Doors98 Language Studio draft key');
requireLegacyKey(legacyOperatingSystems, 'curioid-doors98-ide-source-only-', 'Doors98 Language Studio source-only key');


for (const key of [
  'curioid-internal-clipboard-v1',
  'curioid-shared-os-sounds-v1',
  'curioid-exchange-handoff-history-v1',
  'curioid-site-expedition-v2',
  'curioid-egg-collection-v1',
  'curioid-site-favorites-v1',
  'curioid-site-recents-v1',
  'curioid-site-window-session-v1',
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
]) assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
  'A newly inventoried owner key must be explicitly allowlisted: ' + key);

// Every legacy IndexedDB descriptor must match its immutable source owner,
// schema version, and complete selected store list. Downloads is deliberately
// non-portable because it contains browser-bound directory handles.
const legacyDatabaseContracts = [
  {
    ownerAppId: 'curioid-kernel',
    databaseName: 'curioid-kernel-v1',
    version: 6,
    portable: true,
    stores: ['artifacts', 'permissions', 'artifact-index', 'local-records', 'host-operations', 'local-data-transfers'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_KERNEL_DB = 'curioid-kernel-v1';", 'const CURIOID_KERNEL_DB_VERSION = 6;'],
  },
  {
    ownerAppId: 'doors98',
    databaseName: 'Doors98_C_Memory',
    version: 2,
    portable: true,
    stores: ['items', 'restoreJournal'],
    nonPortableStores: ['handles'],
    source: legacyOperatingSystems,
    evidence: [
      "indexedDB.open('Doors98_C_Memory',2)",
      "createObjectStore('items'",
      "createObjectStore('restoreJournal'",
      "if(db.objectStoreNames.contains('handles'))upgradeTransaction.objectStore('handles').clear()",
    ],
  },
  {
    ownerAppId: 'doors98',
    databaseName: 'curioid-user-desktops-v1',
    version: 1,
    portable: true,
    stores: ['files'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_DESKTOP_DB='curioid-user-desktops-v1';", 'indexedDB.open(CURIOID_DESKTOP_DB,1)', "createObjectStore('files'"],
  },
  {
    ownerAppId: 'sandbox',
    databaseName: 'curioid-user-worlds-v1',
    version: 1,
    portable: true,
    stores: ['packages', 'kv'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_OS_DB='curioid-user-worlds-v1';", 'indexedDB.open(CURIOID_OS_DB,1)', "createObjectStore('packages'", "createObjectStore('kv'"],
  },
  {
    ownerAppId: 'sandbox',
    databaseName: 'curioid-os-studio-drafts-v1',
    version: 1,
    portable: true,
    stores: ['drafts'],
    source: legacyProjectsCore,
    evidence: ["const CURIOID_OS_DRAFT_DB='curioid-os-studio-drafts-v1';", 'indexedDB.open(CURIOID_OS_DRAFT_DB,1)', "createObjectStore('drafts'"],
  },
  {
    ownerAppId: 'browser-vault',
    databaseName: 'curioid-browser-vault-v1',
    version: 2,
    portable: true,
    stores: ['artifacts', 'quotas'],
    source: legacyProjectsCore,
    evidence: [
      "const CURIOID_VAULT_DB = 'curioid-browser-vault-v1';",
      'const CURIOID_VAULT_DB_VERSION = 2;',
      "const CURIOID_VAULT_STORE = 'artifacts';",
      "const CURIOID_VAULT_QUOTA_STORE = 'quotas';",
    ],
  },
  {
    ownerAppId: 'downloads-connection',
    databaseName: 'curioid-downloads-connection-v1',
    version: 1,
    portable: false,
    stores: ['connections'],
    source: legacyProjectsCore,
    evidence: [
      "const CURIOID_DOWNLOADS_DB = 'curioid-downloads-connection-v1';",
      "const CURIOID_DOWNLOADS_STORE = 'connections';",
      "const OS_BACKUP_EXCLUDED_DATABASES = new Set(['curioid-downloads-connection-v1']);",
    ],
  },
  {
    ownerAppId: 'umbra-os',
    databaseName: 'curioid-umbra-studio-v1',
    version: 1,
    portable: true,
    stores: ['documents'],
    source: legacyUmbra,
    evidence: ["indexedDB.open('curioid-umbra-studio-v1',1)", "createObjectStore('documents')"],
  },
  {
    ownerAppId: 'aether-os',
    databaseName: 'aether-os-local-v1',
    version: 1,
    portable: true,
    stores: ['workspaces', 'assets'],
    source: legacyAether,
    evidence: [
      "const IDB_NAME='aether-os-local-v1',DB_VERSION=1,",
      "createObjectStore('workspaces'",
      "createObjectStore('assets'",
      "'aether-assets-v1'",
    ],
  },
  {
    ownerAppId: 'curioid-exchange',
    databaseName: 'curioid-exchange-v1',
    version: 3,
    portable: true,
    stores: ['items'],
    source: legacyProjectsCore,
    evidence: [
      "const EXCHANGE_DB_NAME = 'curioid-exchange-v1';",
      'const EXCHANGE_DB_VERSION = 3;',
      'indexedDB.open(EXCHANGE_DB_NAME, EXCHANGE_DB_VERSION)',
    ],
  },
  {
    ownerAppId: 'hypnograft',
    databaseName: 'hypnograft.workspace',
    version: 1,
    portable: true,
    stores: ['records', 'meta'],
    source: legacyHypnograftStore,
    evidence: [
      "export const HYPNOGRAFT_DB = 'hypnograft.workspace';",
      'export const HYPNOGRAFT_DB_VERSION = 1;',
      "const RECORDS = 'records';",
      "const META = 'meta';",
    ],
  },
  {
    ownerAppId: 'hypnograft',
    databaseName: 'dreamforger.workspace',
    version: 1,
    portable: true,
    stores: ['records', 'meta'],
    source: legacyHypnograftStore,
    evidence: [
      "export const HYPNOGRAFT_LEGACY_DB = 'dreamforger.workspace';",
      'export const HYPNOGRAFT_DB_VERSION = 1;',
      "const RECORDS = 'records';",
      "const META = 'meta';",
    ],
  },
];
assert.equal(CURIOID_LEGACY_DATABASES.length, legacyDatabaseContracts.length,
  'The legacy IndexedDB inventory must be complete against every source-owned descriptor in this release.');
assert.equal(new Set(CURIOID_LEGACY_DATABASES.map(item => item.databaseName)).size,
  CURIOID_LEGACY_DATABASES.length, 'Legacy database descriptors must have unique database names.');
for (const contract of legacyDatabaseContracts) {
  const descriptor = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === contract.databaseName);
  assert.ok(descriptor, 'A source-owned legacy IndexedDB database is missing from the read-only inventory: ' + contract.databaseName);
  assert.equal(descriptor.ownerAppId, contract.ownerAppId, 'Legacy database owner mismatch: ' + contract.databaseName);
  assert.equal(descriptor.version, contract.version, 'Legacy database schema version mismatch: ' + contract.databaseName);
  assert.equal(descriptor.portable, contract.portable, 'Legacy database portability mismatch: ' + contract.databaseName);
  assert.deepEqual(descriptor.stores, contract.stores, 'Legacy database store inventory mismatch: ' + contract.databaseName);
  assert.deepEqual(descriptor.nonPortableStores ?? [], contract.nonPortableStores ?? [], 'Non-portable legacy store inventory mismatch: ' + contract.databaseName);
  for (const evidence of contract.evidence) {
    requireLegacyKey(contract.source, evidence, contract.databaseName);
  }
  for (const storeName of contract.stores) {
    assert.ok(contract.source.includes("'" + storeName + "'") || contract.source.includes('"' + storeName + '"'),
      'A declared legacy database store has no source evidence: ' + contract.databaseName + '/' + storeName);
  }
}
assert.match(
  CURIOID_LEGACY_DATABASES.find(item => item.databaseName === 'dreamforger.workspace')?.note || '',
  /Historical fallback/,
  'The historical HYPNOGRAFT database must stay documented as a fallback, not a cutover target.',
);


for (const evidence of [
  "const OPFS_ASSET_DIR='aether-assets-v1';",
  'dir.getFileHandle(`${id}.bin`,{create:true})',
  'handle.getFile()',
  'if(file.size>64*1024*1024)',
]) requireLegacyKey(legacyAether, evidence, 'runtime/projects/os/projects-os-aether.js');
requireLegacyKey(v2OpfsAssetStore, "root.getDirectoryHandle('curioid-v2-assets', { create })",
  'v2/src/lib/storage/opfs-assets.ts');
requireLegacyKey(v2OpfsAssetStore, 'const fileName = `${digest}.blob`;',
  'v2/src/lib/storage/opfs-assets.ts');
requireLegacyKey(v2OpfsAssetStore, 'await sha256(verified) !== digest',
  'v2/src/lib/storage/opfs-assets.ts');
requireLegacyKey(v2EspenProProject, 'ESPEN_PRO_MEDIA_MAX_BYTES = 256 * 1024 * 1024',
  'v2/src/experiences/espen-pro-project.ts');
requireLegacyKey(v2EspenProProject, "assets.put(ESPEN_PRO_MEDIA_CONTRACT, 'media-' + sourceId, blob)",
  'v2/src/experiences/espen-pro-project.ts');

// Aether's OPFS bytes are a separate part of the backup contract; fail closed
// if its owner, filename convention or hard export bounds drift.
for (const evidence of [
  "const OS_AETHER_OPFS_DIRECTORY = 'aether-assets-v1';",
  'const OS_AETHER_OPFS_MAX_FILE = 64 * 1024 * 1024;',
  'const OS_AETHER_OPFS_MAX_TOTAL = 120 * 1024 * 1024;',
  'const OS_AETHER_OPFS_MAX_FILES = 5000;',
  'const OS_AETHER_OPFS_FILE_NAME = /^a_[a-z0-9]{1,20}_[a-z0-9]{4,12}\\.bin$/i;',
]) requireLegacyKey(legacyProjectsCore, evidence, 'Aether OPFS backup contract');


assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid:duo-profile-storage:v1'),
  'The DUO Web Locks lock name must never be treated as a saved-data key.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('duo-turn-servers-v1'),
  'Session-only DUO TURN configuration must not enter portable legacy storage reads.');

for (const key of [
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
]) {
  assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
    'A source-verified legacy localStorage key is missing from the exact-key inventory: ' + key);
}
for (const key of [
  "curioid-kernel-audit-history-v1",
  "curioid-app-imported-manifests-v1",
  "curioid-sandbox-arcade-recipes-v1",
  "clipboard-board-v1",
  "desktop-shell-v1",
  "desktop-window-session-v1",
  "curioid-doors98-simon-best-v1",
  "curioid-doors98-reaction-best-v1",
  "curioid-doors98-bella-enabled-v1",
  "curioid-doors98-bella-chat-v1",
  "curioid-doors98-bella-personality-v1",
  "curioid-doors98-bella-voice-v1",
  "curioid-doors98-bella-memory-v1",
  "curioid-doors98-bella-learning-v1",
  "curioid-doors98-bella-position-v1",
  "curioid-doors98-bubble-best-v1",
  "curioid-doors98-time-log-v1",
  "curioid-doors98-world-clocks-v1",
  "curioid-doors98-snippets-v1",
  "curioid-doors98-layout-free-v9",
  "curioid-doors98-layout-free-v8",
  "curioid-doors98-layout-grid-v7",
  "curioid-doors98-oracle-v1",
  "curioid-doors98-minute-offset",
  "curioid-doors98-lost-property-v1",
  "curioid-doors98-signal-post-v1",
  "curioid-doors98-weather-ledger-v1",
  "curioid-doors98-census-v1",
  "curioid-doors98-frequency-locks-v1",
  "curioid-doors98-moth-observations-v1",
  "curioid-doors98-task-board-v1",
  "curioid-doors98-budget-v1",
  "curioid-doors98-focus-tasks-v1",
  "curioid-doors98-registry-v1",
  "curioid-doors98-clipboard-v1",
  "curioid-doors98-archive-v1",
  "curioid-doors98-atlas-visited-v1",
  "curioid-doors98-snake-best-v1",
  "curioid-doors98-2048-best-v1",
  "curioid-doors98-tetris-best-v1",
  "curioid-doors98-flappy-best-v1",
  "curioid-doors98-sliding-best-v1",
  "curioid-doors98-maze-best-v1",
  "curioid-doors98-hop-best-v1"
]) {
  assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
    'A source-inventoried shared or Doors98 record must remain explicitly allowlisted: ' + key);
}
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid.doors98.curioapp-trusted-publishers.v1'),
  'Code-signing publisher trust must never enter a portable legacy data read.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-exchange-sync'),
  'Cross-tab Exchange change signals are transient coordination data, not portable user records.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid:visitor-toolbox:storage:v1'),
  'The Visitor Toolbox Web Locks name is coordination metadata, not a localStorage value.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid:user-collections-write-v1'),
  'The user-collections Web Locks name must not enter the portable localStorage inventory.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-system-restore-journal-v1'),
  'The full-system crash-recovery journal is operational state, not portable app data.');
for (const key of [
  'curioid-app-package-connect-enabled-v1',
  'curioid-app-package-connect-fields-v1',
  'curioid-app-package-connect-epochs-v1',
  'curioid-doors98-curioapp-publisher-trust-v1',
  'curioid-doors98-curioapp-install-v1',
]) assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),
  'Permission, consent, publisher trust and install locks must never migrate as ordinary app records: ' + key);
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-project-preferences-v2:gravity-garden')),
  'Per-experience project preferences must be discoverable only by their complete stable key.');
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-assistant-mode-v1:gravity-garden')));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-assistant-voice-v1:gravity-garden')));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-exchange' && item.pattern.test('curioid-exchange-seen-doors98-inbox')));
assert.equal(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.pattern.test('curioid-project-preferences-v2:../other-owner')), false,
  'Dynamic key patterns must reject traversal and malformed owner identifiers.');
const localServiceRecordKey = 'curioid-local-service-v1:gravity-garden::personal-items::note-001';
const localServiceDeleteKey = 'curioid-local-service-delete-v1:gravity-garden::personal-items::note-001';
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test('curioid-user-desktop-v1:gravity-garden')));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test(localServiceRecordKey)));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === 'curioid-core' && item.pattern.test(localServiceDeleteKey)));

const packageDataKey = 'curioid-app-package-data-v1:my-custom-app';
const ideDraftKey = 'curioid-doors98-ide-draft-javascript';
const ideSourceOnlyKey = 'curioid-doors98-ide-source-only-py';
for (const [ownerAppId, key] of [
  ['curioid-app-packages', packageDataKey],
  ['doors98', ideDraftKey],
  ['doors98', ideSourceOnlyKey],
]) assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item =>
  item.ownerAppId === ownerAppId && item.pattern.test(key)),
  'A bounded app-owned legacy key family must accept its complete source-generated key: ' + key);
for (const invalidKey of [
  'curioid-app-package-data-v1:../other-owner',
  'curioid-app-package-data-v1:ab',
  'curioid-doors98-ide-draft-python',
  'curioid-doors98-ide-source-only-verylongextension',
  'curioid-doors98-ide-source-only-py::other',
]) assert.equal(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item => item.pattern.test(invalidKey)), false,
  'App package and IDE key patterns must reject malformed identifiers/formats: ' + invalidKey);

for (const invalidKey of [
  'curioid-user-desktop-v1:../other-owner',
  'curioid-local-service-v1:gravity-garden::unknown-service::note-001',
  'curioid-local-service-v1:gravity-garden::personal-items::note::foreign',
  'curioid-local-service-delete-v1:../owner::personal-items::note-001',
]) assert.equal(CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.some(item => item.pattern.test(invalidKey)), false,
  'Owner-scoped key patterns must reject malformed identifiers and service boundaries: ' + invalidKey);



class MemoryRecordDriver {
  records = new Map();
  async get(key) { return this.records.get(key) ?? null; }
  async put(record) {
    const previous = this.records.get(record.storageKey);
    const saved = previous ? { ...record, createdAt: previous.createdAt } : record;
    this.records.set(record.storageKey, structuredClone(saved));
    return structuredClone(saved);
  }
  async compareAndPut(record, expectedUpdatedAt) {
    const previous = this.records.get(record.storageKey) ?? null;
    if ((previous?.updatedAt ?? null) !== expectedUpdatedAt) return null;
    const updatedAt = previous && Date.parse(record.updatedAt) <= Date.parse(previous.updatedAt)
      ? new Date(Date.parse(previous.updatedAt) + 1).toISOString()
      : record.updatedAt;
    const saved = previous ? { ...record, createdAt: previous.createdAt, updatedAt } : record;
    this.records.set(record.storageKey, structuredClone(saved));
    return structuredClone(saved);
  }
  async delete(key) { return this.records.delete(key); }
  async list(scope) {
    return [...this.records.values()].filter(item => item.ownerAppId === scope.ownerAppId && item.namespace === scope.namespace);
  }
  async listAll() { return [...this.records.values()]; }
  async applyRestore(records, scopes, options) {
    const keys = new Set(scopes.map(scope => JSON.stringify([scope.ownerAppId, scope.namespace])));
    let removed = 0;
    if (options.replaceScopes) {
      for (const [key, record] of this.records) {
        if (keys.has(JSON.stringify([record.ownerAppId, record.namespace]))) {
          this.records.delete(key);
          removed += 1;
        }
      }
    }
    let inserted = 0, replaced = 0, skipped = 0;
    for (const record of records) {
      const previous = this.records.get(record.storageKey);
      if (previous && options.conflictPolicy === 'keep-existing') { skipped += 1; continue; }
      this.records.set(record.storageKey, structuredClone(record));
      if (previous) replaced += 1; else inserted += 1;
    }
    return { inserted, replaced, skipped, removed };
  }
}

const duo = { appId: 'duo', namespace: 'duo/projects', schemaVersion: 1 };
const umbra = { appId: 'umbra-os', namespace: 'umbra-os/documents', schemaVersion: 2 };
assert.doesNotThrow(() => validateStorageContract(duo));
assert.throws(() => validateStorageContract({ appId: 'duo', namespace: 'umbra-os/projects', schemaVersion: 1 }), /must remain inside owner/);
assert.throws(() => validateStorageContract({ appId: 'duo', namespace: 'duo/../escape', schemaVersion: 1 }), /invalid/);

const driver = new MemoryRecordDriver();
const duoStorage = createAppStorage(duo, driver);
const umbraStorage = createAppStorage(umbra, driver);
const first = await duoStorage.put('match-001', { rounds: [1, 2, 3], winner: 'left' });
assert.equal(first.ownerAppId, 'duo');
assert.equal((await duoStorage.get('match-001'))?.winner, 'left');
const concurrentSaves = await Promise.all([
  duoStorage.put('match-001', { rounds: [4], winner: 'right' }),
  duoStorage.put('match-001', { rounds: [5], winner: 'left' }),
]);
assert.ok(concurrentSaves.every(record => record.createdAt === first.createdAt));
assert.equal((await duoStorage.getRecord('match-001'))?.createdAt, first.createdAt);
assert.equal((await duoStorage.list()).length, 1);
const casInitial = await duoStorage.put('cas-document', { revision: 1 });
const casSaved = await duoStorage.compareAndPut('cas-document', casInitial.updatedAt, { revision: 2 });
assert.equal(casSaved?.payload.revision, 2);
assert.equal(casSaved?.createdAt, casInitial.createdAt);
assert.ok(casSaved && casSaved.updatedAt > casInitial.updatedAt);
assert.equal(await duoStorage.compareAndPut('cas-document', casInitial.updatedAt, { revision: 3 }), null,
  'A stale compare-and-put must not overwrite a newer document.');
const casCreated = await duoStorage.compareAndPut('cas-new-document', null, { revision: 1 });
assert.equal(casCreated?.payload.revision, 1);
assert.equal(await duoStorage.compareAndPut('cas-new-document', null, { revision: 99 }), null,
  'A null expected timestamp must assert that the record does not already exist.');
await umbraStorage.put('document-001', { title: 'Untitled', layers: [] });
assert.equal((await umbraStorage.list()).length, 1);
assert.equal((await duoStorage.list()).length, 3,
  'The DUO owner should retain its match record plus the two CAS fixtures.');
assert.equal(await duoStorage.delete('match-001'), true);
assert.equal(await duoStorage.get('match-001'), null);

const sourceRecord = createStoredRecord(duo, 'match-restore', { score: 9 }, {
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
});
const existing = createStoredRecord(duo, 'match-existing', { score: 1 });
const backup = await createBackup({ records: [sourceRecord], createdAt: '2026-12-11T12:00:00.000Z' });
const serialized = JSON.stringify(backup);
const decoded = await parseAndValidateBackup(serialized);
assert.equal(decoded.recordCount, 1);
assert.equal(decoded.records[0].id, 'match-restore');
const plan = planRestore(decoded, [existing]);
assert.equal(plan.newRecords.length, 1);
assert.equal(plan.replacements.length, 0);
assert.equal(plan.schemaConflicts.length, 0);

const binary = new Uint8Array([0, 1, 2, 3, 250, 251, 252]);
const crypto = await import('node:crypto');
const hash = crypto.createHash('sha256').update(binary).digest('hex');
const assetRef = {
  id: 'preview-image',
  ownerAppId: 'duo',
  namespace: 'duo/projects',
  mimeType: 'image/png',
  sizeBytes: binary.byteLength,
  sha256: hash,
  storage: 'opfs',
  createdAt: '2026-12-11T12:00:00.000Z',
};
const backupWithAsset = await createBackup({
  records: [sourceRecord],
  assets: [{ reference: assetRef, bytes: binary }],
});
assert.equal((await parseAndValidateBackup(backupWithAsset)).assetCount, 1);
const corrupted = structuredClone(backupWithAsset);
corrupted.assets[0].dataBase64 = 'AAAA';
await assert.rejects(() => parseAndValidateBackup(corrupted), /SHA-256 verification/);


const binaryBlob = new Blob([new Uint8Array([0, 1, 2, 253, 254, 255])], { type: 'application/octet-stream' });
const binaryFile = new File([new Uint8Array([9, 8, 7, 0, 250])], 'capture.bin', {
  type: 'application/octet-stream',
  lastModified: 1_765_737_600_000,
});
const typedBacking = new Uint8Array([99, 0, 1, 2, 3, 88]);
const typedSlice = new Uint16Array(typedBacking.buffer, 2, 2);
const dataViewBytes = new Uint8Array([77, 12, 34, 56, 90]);
const dataView = new DataView(dataViewBytes.buffer, 1, 3);
const fileHandlePrototype = {
  getFile() { throw new Error('portability inspection must not open a file'); },
  createWritable() { throw new Error('portability inspection must not create a writer'); },
  queryPermission() { throw new Error('portability inspection must not request permission'); },
  requestPermission() { throw new Error('portability inspection must not request permission'); },
  isSameEntry() { throw new Error('portability inspection must not compare host entries'); },
};
Object.defineProperty(fileHandlePrototype, 'constructor', { value: { name: 'FileSystemFileHandle' } });
const nestedFileHandle = Object.create(fileHandlePrototype);
Object.defineProperty(nestedFileHandle, 'kind', { value: 'file', enumerable: true });
const directoryHandlePrototype = {
  getDirectoryHandle() { throw new Error('portability inspection must not open a directory'); },
  getFileHandle() { throw new Error('portability inspection must not open a file'); },
  removeEntry() { throw new Error('portability inspection must not remove an entry'); },
  queryPermission() { throw new Error('portability inspection must not request permission'); },
  requestPermission() { throw new Error('portability inspection must not request permission'); },
  isSameEntry() { throw new Error('portability inspection must not compare host entries'); },
};
Object.defineProperty(directoryHandlePrototype, 'constructor', { value: { name: 'FileSystemDirectoryHandle' } });
const nestedDirectoryHandle = Object.create(directoryHandlePrototype);
Object.defineProperty(nestedDirectoryHandle, 'kind', { value: 'directory', enumerable: true });
const nestedLegacyValue = {
  project: { attachment: binaryBlob, originalFile: binaryFile },
  thumbnails: new Map([['preview', typedSlice]]),
  samples: new Set([dataView, new Uint8Array([4, 3, 2, 1])]),
  hostBindings: [{ file: nestedFileHandle }, new Map([['folder', nestedDirectoryHandle]])],
};
const portability = inspectLegacyValuePortability(nestedLegacyValue);
assert.equal(portability.portable, false, 'A nested FileSystemHandle must block portable conversion.');
assert.equal(portability.truncated, false, 'A fully inspected structured-clone record should not be marked incomplete.');
assert.deepEqual(portability.fileSystemHandles, [
  { path: '$.hostBindings[0].file', kind: 'file' },
  { path: '$.hostBindings[1][map:0:value]', kind: 'directory' },
]);
assert.deepEqual(
  portability.binaryValues.map(item => [item.kind, item.sizeBytes]),
  [['blob', 6], ['file', 5], ['typed-array', typedSlice.byteLength], ['data-view', 3], ['typed-array', 4]],
  'Blob, File, typed-array and DataView payloads must be discovered without reading or flattening their bytes.',
);
const binaryGetterState = { calls: 0 };
const getterValue = Object.defineProperty({}, 'hidden', {
  enumerable: true,
  get() { binaryGetterState.calls += 1; return nestedFileHandle; },
});
const getterInspection = inspectLegacyValuePortability(getterValue);
assert.equal(binaryGetterState.calls, 0, 'Portability inspection must never invoke user-defined getters.');
assert.equal(getterInspection.portable, false);
assert.equal(getterInspection.truncated, true, 'An accessor that cannot be inspected must fail closed.');
assert.equal(inspectLegacyValuePortability({ kind: 'file', name: 'ordinary.json' }).portable, true,
  'An ordinary object with a file-like label is not a browser filesystem handle.');
assert.equal(inspectLegacyValuePortability({ nested: { deeper: nestedFileHandle } }, { maxDepth: 1 }).portable, false,
  'A depth-limited scan must never approve an incompletely inspected record.');
assert.throws(() => inspectLegacyValuePortability({}, { maxNodes: 100_001 }), /inspection limits/);


const binaryBlob = new Blob([new Uint8Array([0, 1, 2, 253, 254, 255])], { type: 'application/octet-stream' });
const binaryFile = new File([new Uint8Array([9, 8, 7, 0, 250])], 'capture.bin', {
  type: 'application/octet-stream',
  lastModified: 1_765_737_600_000,
});
const typedBacking = new Uint8Array([99, 0, 1, 2, 3, 88]);
const typedSlice = new Uint16Array(typedBacking.buffer, 2, 2);
const dataViewBytes = new Uint8Array([77, 12, 34, 56, 90]);
const dataView = new DataView(dataViewBytes.buffer, 1, 3);
const fileHandlePrototype = {
  getFile() { throw new Error('portability inspection must not open a file'); },
  createWritable() { throw new Error('portability inspection must not create a writer'); },
  queryPermission() { throw new Error('portability inspection must not request permission'); },
  requestPermission() { throw new Error('portability inspection must not request permission'); },
  isSameEntry() { throw new Error('portability inspection must not compare host entries'); },
};
Object.defineProperty(fileHandlePrototype, 'constructor', { value: { name: 'FileSystemFileHandle' } });
const nestedFileHandle = Object.create(fileHandlePrototype);
Object.defineProperty(nestedFileHandle, 'kind', { value: 'file', enumerable: true });
const directoryHandlePrototype = {
  getDirectoryHandle() { throw new Error('portability inspection must not open a directory'); },
  getFileHandle() { throw new Error('portability inspection must not open a file'); },
  removeEntry() { throw new Error('portability inspection must not remove an entry'); },
  queryPermission() { throw new Error('portability inspection must not request permission'); },
  requestPermission() { throw new Error('portability inspection must not request permission'); },
  isSameEntry() { throw new Error('portability inspection must not compare host entries'); },
};
Object.defineProperty(directoryHandlePrototype, 'constructor', { value: { name: 'FileSystemDirectoryHandle' } });
const nestedDirectoryHandle = Object.create(directoryHandlePrototype);
Object.defineProperty(nestedDirectoryHandle, 'kind', { value: 'directory', enumerable: true });
const nestedLegacyValue = {
  project: { attachment: binaryBlob, originalFile: binaryFile },
  thumbnails: new Map([['preview', typedSlice]]),
  samples: new Set([dataView, new Uint8Array([4, 3, 2, 1])]),
  hostBindings: [{ file: nestedFileHandle }, new Map([['folder', nestedDirectoryHandle]])],
};
const portability = inspectLegacyValuePortability(nestedLegacyValue);
assert.equal(portability.portable, false, 'A nested FileSystemHandle must block portable conversion.');
assert.equal(portability.truncated, false, 'A fully inspected structured-clone record should not be marked incomplete.');
assert.deepEqual(portability.fileSystemHandles, [
  { path: '$.hostBindings[0].file', kind: 'file' },
  { path: '$.hostBindings[1][map:0:value]', kind: 'directory' },
]);
assert.deepEqual(
  portability.binaryValues.map(item => [item.kind, item.sizeBytes]),
  [['blob', 6], ['file', 5], ['typed-array', typedSlice.byteLength], ['data-view', 3], ['typed-array', 4]],
  'Blob, File, typed-array and DataView payloads must be discovered without reading or flattening their bytes.',
);
const binaryGetterState = { calls: 0 };
const getterValue = Object.defineProperty({}, 'hidden', {
  enumerable: true,
  get() { binaryGetterState.calls += 1; return nestedFileHandle; },
});
const getterInspection = inspectLegacyValuePortability(getterValue);
assert.equal(binaryGetterState.calls, 0, 'Portability inspection must never invoke user-defined getters.');
assert.equal(getterInspection.portable, false);
assert.equal(getterInspection.truncated, true, 'An accessor that cannot be inspected must fail closed.');
assert.equal(inspectLegacyValuePortability({ kind: 'file', name: 'ordinary.json' }).portable, true,
  'An ordinary object with a file-like label is not a browser filesystem handle.');
assert.equal(inspectLegacyValuePortability({ nested: { deeper: nestedFileHandle } }, { maxDepth: 1 }).portable, false,
  'A depth-limited scan must never approve an incompletely inspected record.');
assert.throws(() => inspectLegacyValuePortability({}, { maxNodes: 100_001 }), /inspection limits/);


const unsafePayload = { title: 'bad' };
unsafePayload.self = unsafePayload;
assert.throws(() => createStoredRecord(duo, 'bad-record', unsafePayload));
const circularBackup = { ...backup, records: [createStoredRecord(duo, 'x', { ok: true }) , createStoredRecord(duo, 'x', { ok: false })] };
await assert.rejects(() => createBackup(circularBackup), /Duplicate backup record key/);

await assert.rejects(() => restoreBackup(decoded, {
  approved: false,
  driver,
  createSafetyBackup: async records => createBackup({ records }),
  saveSafetyBackup: async () => {},
  storeAsset: async () => {},
}), /explicit user-approved confirmation/);

const restoreDriver = new MemoryRecordDriver();
await restoreDriver.put(existing);
await restoreDriver.put(await umbraStorage.getRecord('document-001'));
let safetySaved = false;
const restoreResult = await restoreBackup(decoded, {
  approved: true,
  driver: restoreDriver,
  createSafetyBackup: async records => createBackup({ records }),
  saveSafetyBackup: async safety => {
    assert.equal(safety.records.length, 2);
    safetySaved = true;
  },
  storeAsset: async () => {},
});
assert.equal(restoreResult.safetyBackupCreated, true);
assert.equal(restoreResult.inserted, 1);
assert.equal(safetySaved, true);
assert.equal(await restoreDriver.get(existing.storageKey) !== null, true);
assert.equal((await restoreDriver.list({ ownerAppId: 'umbra-os', namespace: 'umbra-os/documents' })).length, 1);

// The manifest covers complete record payloads, not only record metadata.
const editedPayload = structuredClone(backup);
editedPayload.records[0].payload.score = 10;
await assert.rejects(() => parseAndValidateBackup(editedPayload), /manifest failed SHA-256/);

// A safety backup that omits a current record is rejected before the first write.
const incompleteSafetyDriver = new MemoryRecordDriver();
await incompleteSafetyDriver.put(existing);
let unsafeWriteAttempted = false;
await assert.rejects(() => restoreBackup(decoded, {
  approved: true,
  driver: incompleteSafetyDriver,
  createSafetyBackup: async records => createBackup({ records: records.slice(1) }),
  saveSafetyBackup: async () => {},
  storeAsset: async () => { unsafeWriteAttempted = true; },
}), /pre-restore safety backup must contain exactly the current structured records/);
assert.equal(unsafeWriteAttempted, false);

const alteredSafetyDriver = new MemoryRecordDriver();
await alteredSafetyDriver.put(existing);
let alteredSafetyWriteAttempted = false;
await assert.rejects(() => restoreBackup(decoded, {
  approved: true,
  driver: alteredSafetyDriver,
  createSafetyBackup: async records => createBackup({
    records: records.map(record => ({ ...record, payload: { altered: true } })),
  }),
  saveSafetyBackup: async () => {},
  storeAsset: async () => { alteredSafetyWriteAttempted = true; },
}), /does not exactly preserve current record/);
assert.equal(alteredSafetyWriteAttempted, false);

const tamperedRestore = structuredClone(decoded);
tamperedRestore.records[0].payload.score = 1234;
let tamperedSafetyRequested = false;
await assert.rejects(() => restoreBackup(tamperedRestore, {
  approved: true,
  driver: restoreDriver,
  createSafetyBackup: async records => {
    tamperedSafetyRequested = true;
    return createBackup({ records });
  },
  saveSafetyBackup: async () => {},
  storeAsset: async () => {},
}), /manifest failed SHA-256/);
assert.equal(tamperedSafetyRequested, false);


const kernelDatabase = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === 'curioid-kernel-v1');
assert.ok(kernelDatabase);
const absentLegacyFactory = {
  databases: async () => [],
  open: () => { throw new Error('open must not be called for a missing legacy database'); },
};
await assert.rejects(
  () => inspectLegacyDatabase(absentLegacyFactory, 'curioid-kernel-v1'),
  /does not exist.*Refusing to create/,
);
await assert.rejects(
  () => readLegacyDatabaseRecords(absentLegacyFactory, 'curioid-kernel-v1', [{ storeName: 'artifacts', keys: ['a'] }]),
  /does not exist.*Refusing to create/,
);
const versionMismatchFactory = {
  databases: async () => [{ name: 'curioid-kernel-v1', version: 99 }],
  open: () => { throw new Error('open must not be called for a schema mismatch'); },
};
await assert.rejects(
  () => inspectLegacyDatabase(versionMismatchFactory, 'curioid-kernel-v1'),
  /expected 6/,
);
const supportedExistingLegacyFactory = {
  databases: async () => [{ name: 'curioid-kernel-v1', version: 6 }],
  open: () => { throw new Error('open must not be called for duplicate keys or unknown stores'); },
};
await assert.rejects(
  () => readLegacyDatabaseRecords(supportedExistingLegacyFactory, 'curioid-kernel-v1', [
    { storeName: 'artifacts', keys: ['a', 'a'] },
  ]),
  /requested more than once/,
);
await assert.rejects(
  () => readLegacyDatabaseRecords(supportedExistingLegacyFactory, 'curioid-kernel-v1', [
    { storeName: 'not-a-real-store', keys: ['a'] },
  ]),
  /is not declared/,
);
const unsupportedLegacyFactory = { open: () => { throw new Error('open must not be called without safe enumeration'); } };
await assert.rejects(
  () => inspectLegacyDatabase(unsupportedLegacyFactory, 'curioid-kernel-v1'),
  /cannot safely enumerate/,
);
await assert.rejects(
  () => inspectLegacyDatabase(absentLegacyFactory, 'unlisted-user-database'),
  /not in the CURIOID 2.0 read-only allowlist/,
);
await assert.rejects(
  () => inspectLegacyDatabase(absentLegacyFactory, 'curioid-downloads-connection-v1'),
  /non-portable/,
);
const doors98ExistingLegacyFactory = {
  databases: async () => [{ name: 'Doors98_C_Memory', version: 2 }],
  open: () => { throw new Error('open must not be called for a browser-bound legacy store'); },
};
await assert.rejects(
  () => readLegacyDatabaseRecords(doors98ExistingLegacyFactory, 'Doors98_C_Memory', [
    { storeName: 'handles', keys: ['legacy-directory-handle'] },
  ]),
  /browser-bound capabilities.*excluded/,
);
const storageReads = [];
const sourceValues = new Map([
  ['aura-synthesis-palettes-v1', '{"palette":["#000","#fff"]}'],
  ['hypnograft.archive.v1', '{"archives":[]}'],
  ['curioid-duo-profile-v1', '{"name":"Local player","scores":[]}'],
  ['duo-ultra-v2', '{"name":"Legacy player","scores":[]}'],
  ['curioid-project-preferences-v2:gravity-garden', '{"density":3}'],
  ['curioid-assistant-mode-v1:gravity-garden', 'avatar'],
  ['curioid-assistant-voice-v1:gravity-garden', 'off'],
  ['curioid-exchange-seen-doors98-inbox', '1765737600000'],
  ['curioid-site-favorites-v1', '["gravity-garden"]'],
  ['curioid.toolbox.notes.v1', '[{"id":"note-1","text":"Keep this"}]'],
  ['curioid-local-service-v1:gravity-garden::personal-items::note-001', '{"id":"note-001"}'],
  ['curioid-local-service-delete-v1:gravity-garden::personal-items::note-001', '{"storageRevision":"r1"}'],
  ['curioid-kernel-audit-history-v1', '[{"event":"backup","at":"2026-12-15T00:00:00.000Z"}]'],
  ['curioid-doors98-simon-best-v1', '12'],
  ['curioid-app-package-data-v1:my-custom-app', '[{"id":"entry-1"}]'],
  ['curioid-doors98-ide-draft-javascript', 'console.log("hello")'],
  ['curioid-doors98-ide-source-only-py', 'print("hello")'],
]);
const readonlyStorage = {
  getItem(key) {
    storageReads.push(key);
    return sourceValues.get(key) ?? null;
  },
};
const legacyValues = readLegacyLocalStorageKeys(
  readonlyStorage,
  ['aura-synthesis-palettes-v1', 'hypnograft.archive.v1'],
);
assert.deepEqual(storageReads, ['aura-synthesis-palettes-v1', 'hypnograft.archive.v1']);
assert.equal(legacyValues.length, 2);
const duoLegacyValues = readLegacyLocalStorageKeys(
  readonlyStorage,
  ['curioid-duo-profile-v1', 'duo-ultra-v2'],
);
assert.deepEqual(storageReads.slice(-2), ['curioid-duo-profile-v1', 'duo-ultra-v2']);
assert.equal(duoLegacyValues.length, 2);
const dynamicLegacyValues = readLegacyLocalStorageKeys(readonlyStorage, [
  'curioid-project-preferences-v2:gravity-garden',
  'curioid-assistant-mode-v1:gravity-garden',
  'curioid-assistant-voice-v1:gravity-garden',
  'curioid-exchange-seen-doors98-inbox',
]);
assert.deepEqual(storageReads.slice(-4), [
  'curioid-project-preferences-v2:gravity-garden',
  'curioid-assistant-mode-v1:gravity-garden',
  'curioid-assistant-voice-v1:gravity-garden',
  'curioid-exchange-seen-doors98-inbox',
]);
assert.deepEqual(dynamicLegacyValues.map(item => item.value), [
  '{"density":3}', 'avatar', 'off', '1765737600000',
]);
const additionalLegacyValues = readLegacyLocalStorageKeys(readonlyStorage, [
  'curioid-site-favorites-v1',
  'curioid.toolbox.notes.v1',
  localServiceRecordKey,
  localServiceDeleteKey,
]);
assert.deepEqual(additionalLegacyValues.map(item => item.value), [
  '["gravity-garden"]',
  '[{"id":"note-1","text":"Keep this"}]',
  '{"id":"note-001"}',
  '{"storageRevision":"r1"}',
]);
assert.deepEqual(storageReads.slice(-4), [
  'curioid-site-favorites-v1',
  'curioid.toolbox.notes.v1',
  localServiceRecordKey,
  localServiceDeleteKey,
]);

const secondInventoryValues = readLegacyLocalStorageKeys(readonlyStorage, [
  'curioid-kernel-audit-history-v1',
  'curioid-doors98-simon-best-v1',
  packageDataKey,
  ideDraftKey,
  ideSourceOnlyKey,
]);
assert.deepEqual(secondInventoryValues.map(item => item.value), [
  '[{"event":"backup","at":"2026-12-15T00:00:00.000Z"}]',
  '12',
  '[{"id":"entry-1"}]',
  'console.log("hello")',
  'print("hello")',
]);
assert.deepEqual(storageReads.slice(-5), [
  'curioid-kernel-audit-history-v1',
  'curioid-doors98-simon-best-v1',
  packageDataKey,
  ideDraftKey,
  ideSourceOnlyKey,
]);

for (const excludedKey of [
  'curioid.doors98.curioapp-trusted-publishers.v1',
  'curioid-exchange-sync',
  'curioid-worker-recovery-v0.1.625',
  'curioid-assistant-mode-v1:../foreign-owner',
  'curioid:visitor-toolbox:storage:v1',
  'curioid:user-collections-write-v1',
  'curioid-local-service-v1:gravity-garden::unknown-service::note-001',
  'curioid-system-restore-journal-v1',
  'curioid-app-package-connect-enabled-v1',
  'curioid-app-package-connect-fields-v1',
  'curioid-app-package-connect-epochs-v1',
  'curioid-doors98-curioapp-publisher-trust-v1',
  'curioid-doors98-curioapp-install-v1',
  'curioid-app-package-data-v1:../other-owner',
  'curioid-doors98-ide-draft-python',
]) {
  assert.throws(() => readLegacyLocalStorageKeys(readonlyStorage, [excludedKey]),
    /not in the CURIOID 2.0 read-only allowlist/);
}
assert.throws(
  () => readLegacyLocalStorageKeys(readonlyStorage, ['curioid-toolbox-backup-*']),
  /not in the CURIOID 2.0 read-only allowlist/,
);
assert.throws(
  () => readLegacyLocalStorageKeys(readonlyStorage, ['aura-synthesis-palettes-v1', 'aura-synthesis-palettes-v1']),
  /requested more than once/,
);

await assert.rejects(
  () => readLegacyDatabaseRecords(absentLegacyFactory, 'curioid-kernel-v1', [
    { storeName: 'artifacts', keys: ['a', 'a'] },
  ]),
  /does not exist/,
);

console.log('Storage contract checks passed: owner boundaries, scoped records, checksummed backup, asset integrity, restore preview, safety-backup ordering, legacy read-only preflight and unrelated-data preservation.');

unsafePayload.self = unsafePayload;
assert.throws(() => createStoredRecord(duo, 'bad-record', unsafePayload));
const circularBackup = { ...backup, records: [createStoredRecord(duo, 'x', { ok: true }) , createStoredRecord(duo, 'x', { ok: false })] };
await assert.rejects(() => createBackup(circularBackup), /Duplicate backup record key/);

await assert.rejects(() => restoreBackup(decoded, {
  approved: false,
  driver,
  createSafetyBackup: async records => createBackup({ records }),
  saveSafetyBackup: async () => {},
  storeAsset: async () => {},
}), /explicit user-approved confirmation/);

const restoreDriver = new MemoryRecordDriver();
await restoreDriver.put(existing);
await restoreDriver.put(await umbraStorage.getRecord('document-001'));
let safetySaved = false;
const restoreResult = await restoreBackup(decoded, {
  approved: true,
  driver: restoreDriver,
  createSafetyBackup: async records => createBackup({ records }),
  saveSafetyBackup: async safety => {
    assert.equal(safety.records.length, 2);
    safetySaved = true;
  },
  storeAsset: async () => {},
});
assert.equal(restoreResult.safetyBackupCreated, true);
assert.equal(restoreResult.inserted, 1);
assert.equal(safetySaved, true);
assert.equal(await restoreDriver.get(existing.storageKey) !== null, true);
assert.equal((await restoreDriver.list({ ownerAppId: 'umbra-os', namespace: 'umbra-os/documents' })).length, 1);

// The manifest covers complete record payloads, not only record metadata.
const editedPayload = structuredClone(backup);
editedPayload.records[0].payload.score = 10;
await assert.rejects(() => parseAndValidateBackup(editedPayload), /manifest failed SHA-256/);

// A safety backup that omits a current record is rejected before the first write.
const incompleteSafetyDriver = new MemoryRecordDriver();
await incompleteSafetyDriver.put(existing);
let unsafeWriteAttempted = false;
await assert.rejects(() => restoreBackup(decoded, {
  approved: true,
  driver: incompleteSafetyDriver,
  createSafetyBackup: async records => createBackup({ records: records.slice(1) }),
  saveSafetyBackup: async () => {},
  storeAsset: async () => { unsafeWriteAttempted = true; },
}), /pre-restore safety backup must contain exactly the current structured records/);
assert.equal(unsafeWriteAttempted, false);

const alteredSafetyDriver = new MemoryRecordDriver();
await alteredSafetyDriver.put(existing);
let alteredSafetyWriteAttempted = false;
await assert.rejects(() => restoreBackup(decoded, {
  approved: true,
  driver: alteredSafetyDriver,
  createSafetyBackup: async records => createBackup({
    records: records.map(record => ({ ...record, payload: { altered: true } })),
  }),
  saveSafetyBackup: async () => {},
  storeAsset: async () => { alteredSafetyWriteAttempted = true; },
}), /does not exactly preserve current record/);
assert.equal(alteredSafetyWriteAttempted, false);

const tamperedRestore = structuredClone(decoded);
tamperedRestore.records[0].payload.score = 1234;
let tamperedSafetyRequested = false;
await assert.rejects(() => restoreBackup(tamperedRestore, {
  approved: true,
  driver: restoreDriver,
  createSafetyBackup: async records => {
    tamperedSafetyRequested = true;
    return createBackup({ records });
  },
  saveSafetyBackup: async () => {},
  storeAsset: async () => {},
}), /manifest failed SHA-256/);
assert.equal(tamperedSafetyRequested, false);


const kernelDatabase = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === 'curioid-kernel-v1');
assert.ok(kernelDatabase);
const absentLegacyFactory = {
  databases: async () => [],
  open: () => { throw new Error('open must not be called for a missing legacy database'); },
};
await assert.rejects(
  () => inspectLegacyDatabase(absentLegacyFactory, 'curioid-kernel-v1'),
  /does not exist.*Refusing to create/,
);
await assert.rejects(
  () => readLegacyDatabaseRecords(absentLegacyFactory, 'curioid-kernel-v1', [{ storeName: 'artifacts', keys: ['a'] }]),
  /does not exist.*Refusing to create/,
);
const versionMismatchFactory = {
  databases: async () => [{ name: 'curioid-kernel-v1', version: 99 }],
  open: () => { throw new Error('open must not be called for a schema mismatch'); },
};
await assert.rejects(
  () => inspectLegacyDatabase(versionMismatchFactory, 'curioid-kernel-v1'),
  /expected 6/,
);
const supportedExistingLegacyFactory = {
  databases: async () => [{ name: 'curioid-kernel-v1', version: 6 }],
  open: () => { throw new Error('open must not be called for duplicate keys or unknown stores'); },
};
await assert.rejects(
  () => readLegacyDatabaseRecords(supportedExistingLegacyFactory, 'curioid-kernel-v1', [
    { storeName: 'artifacts', keys: ['a', 'a'] },
  ]),
  /requested more than once/,
);
await assert.rejects(
  () => readLegacyDatabaseRecords(supportedExistingLegacyFactory, 'curioid-kernel-v1', [
    { storeName: 'not-a-real-store', keys: ['a'] },
  ]),
  /is not declared/,
);
const unsupportedLegacyFactory = { open: () => { throw new Error('open must not be called without safe enumeration'); } };
await assert.rejects(
  () => inspectLegacyDatabase(unsupportedLegacyFactory, 'curioid-kernel-v1'),
  /cannot safely enumerate/,
);
await assert.rejects(
  () => inspectLegacyDatabase(absentLegacyFactory, 'unlisted-user-database'),
  /not in the CURIOID 2.0 read-only allowlist/,
);
await assert.rejects(
  () => inspectLegacyDatabase(absentLegacyFactory, 'curioid-downloads-connection-v1'),
  /non-portable/,
);
const doors98ExistingLegacyFactory = {
  databases: async () => [{ name: 'Doors98_C_Memory', version: 2 }],
  open: () => { throw new Error('open must not be called for a browser-bound legacy store'); },
};
await assert.rejects(
  () => readLegacyDatabaseRecords(doors98ExistingLegacyFactory, 'Doors98_C_Memory', [
    { storeName: 'handles', keys: ['legacy-directory-handle'] },
  ]),
  /browser-bound capabilities.*excluded/,
);
const storageReads = [];
const sourceValues = new Map([
  ['aura-synthesis-palettes-v1', '{"palette":["#000","#fff"]}'],
  ['hypnograft.archive.v1', '{"archives":[]}'],
  ['curioid-duo-profile-v1', '{"name":"Local player","scores":[]}'],
  ['duo-ultra-v2', '{"name":"Legacy player","scores":[]}'],
  ['curioid-project-preferences-v2:gravity-garden', '{"density":3}'],
  ['curioid-assistant-mode-v1:gravity-garden', 'avatar'],
  ['curioid-assistant-voice-v1:gravity-garden', 'off'],
  ['curioid-exchange-seen-doors98-inbox', '1765737600000'],
  ['curioid-site-favorites-v1', '["gravity-garden"]'],
  ['curioid.toolbox.notes.v1', '[{"id":"note-1","text":"Keep this"}]'],
  ['curioid-local-service-v1:gravity-garden::personal-items::note-001', '{"id":"note-001"}'],
  ['curioid-local-service-delete-v1:gravity-garden::personal-items::note-001', '{"storageRevision":"r1"}'],
  ['curioid-kernel-audit-history-v1', '[{"event":"backup","at":"2026-12-15T00:00:00.000Z"}]'],
  ['curioid-doors98-simon-best-v1', '12'],
  ['curioid-app-package-data-v1:my-custom-app', '[{"id":"entry-1"}]'],
  ['curioid-doors98-ide-draft-javascript', 'console.log("hello")'],
  ['curioid-doors98-ide-source-only-py', 'print("hello")'],
]);
const readonlyStorage = {
  getItem(key) {
    storageReads.push(key);
    return sourceValues.get(key) ?? null;
  },
};
const legacyValues = readLegacyLocalStorageKeys(
  readonlyStorage,
  ['aura-synthesis-palettes-v1', 'hypnograft.archive.v1'],
);
assert.deepEqual(storageReads, ['aura-synthesis-palettes-v1', 'hypnograft.archive.v1']);
assert.equal(legacyValues.length, 2);
const duoLegacyValues = readLegacyLocalStorageKeys(
  readonlyStorage,
  ['curioid-duo-profile-v1', 'duo-ultra-v2'],
);
assert.deepEqual(storageReads.slice(-2), ['curioid-duo-profile-v1', 'duo-ultra-v2']);
assert.equal(duoLegacyValues.length, 2);
const dynamicLegacyValues = readLegacyLocalStorageKeys(readonlyStorage, [
  'curioid-project-preferences-v2:gravity-garden',
  'curioid-assistant-mode-v1:gravity-garden',
  'curioid-assistant-voice-v1:gravity-garden',
  'curioid-exchange-seen-doors98-inbox',
]);
assert.deepEqual(storageReads.slice(-4), [
  'curioid-project-preferences-v2:gravity-garden',
  'curioid-assistant-mode-v1:gravity-garden',
  'curioid-assistant-voice-v1:gravity-garden',
  'curioid-exchange-seen-doors98-inbox',
]);
assert.deepEqual(dynamicLegacyValues.map(item => item.value), [
  '{"density":3}', 'avatar', 'off', '1765737600000',
]);
const additionalLegacyValues = readLegacyLocalStorageKeys(readonlyStorage, [
  'curioid-site-favorites-v1',
  'curioid.toolbox.notes.v1',
  localServiceRecordKey,
  localServiceDeleteKey,
]);
assert.deepEqual(additionalLegacyValues.map(item => item.value), [
  '["gravity-garden"]',
  '[{"id":"note-1","text":"Keep this"}]',
  '{"id":"note-001"}',
  '{"storageRevision":"r1"}',
]);
assert.deepEqual(storageReads.slice(-4), [
  'curioid-site-favorites-v1',
  'curioid.toolbox.notes.v1',
  localServiceRecordKey,
  localServiceDeleteKey,
]);

const secondInventoryValues = readLegacyLocalStorageKeys(readonlyStorage, [
  'curioid-kernel-audit-history-v1',
  'curioid-doors98-simon-best-v1',
  packageDataKey,
  ideDraftKey,
  ideSourceOnlyKey,
]);
assert.deepEqual(secondInventoryValues.map(item => item.value), [
  '[{"event":"backup","at":"2026-12-15T00:00:00.000Z"}]',
  '12',
  '[{"id":"entry-1"}]',
  'console.log("hello")',
  'print("hello")',
]);
assert.deepEqual(storageReads.slice(-5), [
  'curioid-kernel-audit-history-v1',
  'curioid-doors98-simon-best-v1',
  packageDataKey,
  ideDraftKey,
  ideSourceOnlyKey,
]);

for (const excludedKey of [
  'curioid.doors98.curioapp-trusted-publishers.v1',
  'curioid-exchange-sync',
  'curioid-worker-recovery-v0.1.625',
  'curioid-assistant-mode-v1:../foreign-owner',
  'curioid:visitor-toolbox:storage:v1',
  'curioid:user-collections-write-v1',
  'curioid-local-service-v1:gravity-garden::unknown-service::note-001',
  'curioid-system-restore-journal-v1',
  'curioid-app-package-connect-enabled-v1',
  'curioid-app-package-connect-fields-v1',
  'curioid-app-package-connect-epochs-v1',
  'curioid-doors98-curioapp-publisher-trust-v1',
  'curioid-doors98-curioapp-install-v1',
  'curioid-app-package-data-v1:../other-owner',
  'curioid-doors98-ide-draft-python',
]) {
  assert.throws(() => readLegacyLocalStorageKeys(readonlyStorage, [excludedKey]),
    /not in the CURIOID 2.0 read-only allowlist/);
}
assert.throws(
  () => readLegacyLocalStorageKeys(readonlyStorage, ['curioid-toolbox-backup-*']),
  /not in the CURIOID 2.0 read-only allowlist/,
);
assert.throws(
  () => readLegacyLocalStorageKeys(readonlyStorage, ['aura-synthesis-palettes-v1', 'aura-synthesis-palettes-v1']),
  /requested more than once/,
);

await assert.rejects(
  () => readLegacyDatabaseRecords(absentLegacyFactory, 'curioid-kernel-v1', [
    { storeName: 'artifacts', keys: ['a', 'a'] },
  ]),
  /does not exist/,
);

console.log('Storage contract checks passed: owner boundaries, scoped records, checksummed backup, asset integrity, restore preview, safety-backup ordering, legacy read-only preflight and unrelated-data preservation.');
