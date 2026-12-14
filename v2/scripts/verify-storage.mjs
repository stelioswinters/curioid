import assert from 'node:assert/strict';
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
] = await Promise.all([
  readFile(resolve(legacyRoot, 'runtime/projects/projects-core.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/site-runtime-current.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'apps/curioids/curioids-app.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/categories/projects-category-operating-systems.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-aether.js'), 'utf8'),
  readFile(resolve(legacyRoot, 'runtime/projects/os/projects-os-umbra.js'), 'utf8'),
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
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid.doors98.curioapp-trusted-publishers.v1'),
  'Code-signing publisher trust must never enter a portable legacy data read.');
assert.ok(!CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-exchange-sync'),
  'Cross-tab Exchange change signals are transient coordination data, not portable user records.');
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
for (const excludedKey of [
  'curioid.doors98.curioapp-trusted-publishers.v1',
  'curioid-exchange-sync',
  'curioid-worker-recovery-v0.1.625',
  'curioid-assistant-mode-v1:../foreign-owner',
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
