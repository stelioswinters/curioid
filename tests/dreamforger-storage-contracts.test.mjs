import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import { DREAMFORGER_STORAGE_KEYS, DREAMFORGER_USER_DATA_KEYS } from '../dreamforger/storage-keys.mjs';
import { getSafeLocalStorage } from '../dreamforger/storage-access.mjs';
import { inspectStorageHealth } from '../dreamforger/storage-health.mjs';
import { inspectLegacyWorkspace, previewLegacyWorkspaceMigration } from '../dreamforger/indexeddb-store.mjs';
import { SHELL_PREFERENCES_KEY, createDefaultShellPreferences, normalizeShellPreferences, writeShellPreferences } from '../dreamforger/shell-preferences.mjs';
import { STORAGE_EPOCH_KEY, readStorageEpoch, isStorageEpochWritable } from '../dreamforger/storage-epoch.mjs';
import { estimateStorageUsage, storageBudgetAllows } from '../dreamforger/storage-budget.mjs';
import { reconcileArchiveRecords, reconcileStudioProjects } from '../dreamforger/storage-reconcile.mjs';
import { withExclusiveStorageLock } from '../dreamforger/storage-lock.mjs';
import { updateCareerProject, readCareerProject } from '../dreamforger/career-project-store.mjs';
import { readCareerWorkspace, readLegacyCareerDraft } from '../dreamforger/career-storage-reader.mjs';
import { createCareerDefaults } from '../dreamforger/career-data.mjs';

class MemoryStorage {
  constructor(entries = []) { this.values = new Map(entries); }
  get length() { return this.values.size; }
  key(index) { return [...this.values.keys()][index] ?? null; }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(String(key), String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test('all DREAMFORGER modules share one canonical storage-key contract', async () => {
  assert.deepEqual(DREAMFORGER_STORAGE_KEYS, {
    archive: 'dreamforge.archive.v1',
    studio: 'dreamforge.studio.v1',
    careerSuite: 'dreamforger.career-suite.v1',
    shellPreferences: 'dreamforge.shell-preferences.v1',
    epoch: 'dreamforge.storage-epoch'
  });
  assert.equal(SHELL_PREFERENCES_KEY, DREAMFORGER_STORAGE_KEYS.shellPreferences);
  assert.equal(STORAGE_EPOCH_KEY, DREAMFORGER_STORAGE_KEYS.epoch);
  assert.deepEqual(DREAMFORGER_USER_DATA_KEYS, [
    DREAMFORGER_STORAGE_KEYS.archive,
    DREAMFORGER_STORAGE_KEYS.studio,
    DREAMFORGER_STORAGE_KEYS.careerSuite,
    DREAMFORGER_STORAGE_KEYS.shellPreferences
  ]);
  assert.ok(!DREAMFORGER_USER_DATA_KEYS.includes(STORAGE_EPOCH_KEY), 'the concurrency epoch is metadata, not migratable user data');
});

test('storage health reports the real career, preference and epoch keys', () => {
  const storage = new MemoryStorage([
    [DREAMFORGER_STORAGE_KEYS.archive, '[{}]'],
    [DREAMFORGER_STORAGE_KEYS.studio, '{"projects":[]}'],
    [DREAMFORGER_STORAGE_KEYS.careerSuite, '{"version":1}'],
    [DREAMFORGER_STORAGE_KEYS.shellPreferences, JSON.stringify(createDefaultShellPreferences())],
    [DREAMFORGER_STORAGE_KEYS.epoch, 'epoch-7']
  ]);
  const report = inspectStorageHealth(storage);
  assert.equal(report.available, true);
  for (const key of Object.values(DREAMFORGER_STORAGE_KEYS)) {
    const record = report.records.find(item => item.key === key);
    assert.ok(record, `storage health must inventory ${key}`);
    assert.equal(record.present, true, `${key} should be visible in the read-only inventory`);
    assert.ok(record.bytes > 0);
  }
  assert.equal(report.usedBytes, estimateStorageUsage(storage));
});

test('clear-all and career persistence refer to canonical keys', async () => {
  const app = await readFile(new URL('../dreamforger/app.js', import.meta.url), 'utf8');
  const career = await readFile(new URL('../dreamforger/career-suite.js', import.meta.url), 'utf8');
  const worker = await readFile(new URL('../dreamforger/sw.js', import.meta.url), 'utf8');
  assert.match(app, /for\s*\(const key of \[STORAGE_KEYS\.archive,STORAGE_KEYS\.studio,STORAGE_KEYS\.careerSuite,STORAGE_KEYS\.shellPreferences\]\)\s*localStorage\.removeItem\(key\)/);
  assert.match(career, /const KEY=STORAGE_KEYS\.careerSuite,STUDIO_KEY=STORAGE_KEYS\.studio/);
  assert.match(worker, /'\.\/storage-keys\.mjs'/, 'the nested DREAMFORGER service worker must precache the new shared key module');
  assert.match(worker, /'\.\/storage-access\.mjs'/, 'the nested DREAMFORGER service worker must precache the guarded storage accessor');
  assert.doesNotMatch(app, /removeItem\('dreamforger\.shell-preferences\.v1'\)/);
  assert.match(app, /clearTimeout\(shellPreferenceSaveTimer\);shellPreferenceSaveTimer=null/,
    'clear-all must cancel a pending same-tab shell-preference write');
  assert.match(app, /writeShellPreferences\(localStorage,shellPreferences,loadedStorageEpoch\)/,
    'shell preference writes must be guarded by the current storage epoch');
  assert.match(app, /isStorageEpochWritable\(transactionEpoch\)/,
    'archive and Studio writes must refuse an interrupted-clear tombstone');
  assert.match(app, /loadedStorageEpoch\.startsWith\('clearing:'\)/,
    'the user must be told how to complete an interrupted clear after reload');
  assert.match(career, /isStorageEpochWritable\(transactionEpoch\)/,
    'Career Suite writes must refuse an interrupted-clear tombstone');
  assert.match(app, /const expectedEpoch=loadedStorageEpoch;[\s\S]{0,800}writeShellPreferences\(localStorage,shellPreferences,expectedEpoch\)/,
    'delayed layout saves must retain the epoch captured when the write was queued');
});

test('legacy migration preview inventories user data only and never mutates its source', async () => {
  const storage = new MemoryStorage(DREAMFORGER_USER_DATA_KEYS.map((key, index) => [key, `value-${index}`]));
  storage.setItem(STORAGE_EPOCH_KEY, 'epoch-9');
  const before = [...storage.values.entries()];
  const inventory = inspectLegacyWorkspace(storage);
  assert.deepEqual(inventory.map(item => item.key), DREAMFORGER_USER_DATA_KEYS);
  assert.ok(!inventory.some(item => item.key === STORAGE_EPOCH_KEY));
  const preview = await previewLegacyWorkspaceMigration({ storage, cryptoProvider: webcrypto });
  assert.equal(preview.status, 'preview-only');
  assert.equal(preview.sourceUnchanged, true);
  assert.equal(preview.recordCount, DREAMFORGER_USER_DATA_KEYS.length);
  assert.ok(preview.records.every(item => /^[a-f0-9]{64}$/.test(item.sha256)));
  assert.deepEqual([...storage.values.entries()], before);
});


test('DREAMFORGER nested service worker precaches every imported entrypoint module', async () => {
  const worker = await readFile(new URL('../dreamforger/sw.js', import.meta.url), 'utf8');
  const assetBlock = worker.match(/const ASSETS=\[([\s\S]*?)\];/)?.[1] || '';
  const workerAssetList = [...assetBlock.matchAll(/'\.\/([^']+)'/g)].map(match => match[1]);
  const workerAssets = new Set(workerAssetList);
  assert.equal(workerAssetList.length, workerAssets.size, 'DREAMFORGER service-worker precache list must not contain duplicate assets');
  const moduleQueue = ['app.js', 'career-suite.js', ...workerAssetList.filter(asset => asset.endsWith('.mjs'))];
  const checked = new Set();
  while (moduleQueue.length) {
    const modulePath = moduleQueue.shift();
    if (checked.has(modulePath)) continue;
    checked.add(modulePath);
    const source = await readFile(new URL('../dreamforger/' + modulePath, import.meta.url), 'utf8');
    const imports = [...source.matchAll(/(?:from\s*|import\s*)['"](\.\/[^'"]+)['"]/g)];
    for (const match of imports) {
      const dependency = match[1].slice(2);
      assert.ok(workerAssets.has(dependency), `${modulePath} dependency ${dependency} must be precached for offline loading`);
      if (dependency.endsWith('.mjs')) moduleQueue.push(dependency);
    }
  }
});

test('Career Suite storage reads tolerate denied access and preserve corrupt source bytes', () => {
  const deniedStorage = { getItem() { throw new Error('storage is blocked'); } };
  assert.deepEqual(readCareerWorkspace(deniedStorage, DREAMFORGER_STORAGE_KEYS.studio), { unavailable: true });
  assert.deepEqual(readCareerWorkspace(null, DREAMFORGER_STORAGE_KEYS.studio), { unavailable: true });
  assert.deepEqual(readCareerWorkspace(null, DREAMFORGER_STORAGE_KEYS.studio), { unavailable: true });
  assert.deepEqual(readLegacyCareerDraft(deniedStorage, DREAMFORGER_STORAGE_KEYS.careerSuite), {
    status: 'unavailable', data: null, raw: null
  });
  assert.deepEqual(readLegacyCareerDraft(null, DREAMFORGER_STORAGE_KEYS.careerSuite), {
    status: 'unavailable', data: null, raw: null
  });
  assert.deepEqual(readLegacyCareerDraft(null, DREAMFORGER_STORAGE_KEYS.careerSuite), {
    status: 'unavailable', data: null, raw: null
  });

  const blockedWorkspace = new MemoryStorage([[DREAMFORGER_STORAGE_KEYS.studio, '{broken']]);
  assert.deepEqual(readCareerWorkspace(blockedWorkspace, DREAMFORGER_STORAGE_KEYS.studio), {
    invalid: true, raw: '{broken'
  });
  const legacyRaw = '{not valid career JSON';
  const blockedLegacy = new MemoryStorage([[DREAMFORGER_STORAGE_KEYS.careerSuite, legacyRaw]]);
  const recovery = readLegacyCareerDraft(blockedLegacy, DREAMFORGER_STORAGE_KEYS.careerSuite);
  assert.equal(recovery.status, 'recovery');
  assert.equal(recovery.raw, legacyRaw);
  assert.equal(recovery.data._recovery, legacyRaw);
});

test('Career Suite reader accepts valid records without returning mutated or aliased defaults', () => {
  const defaults = createCareerDefaults();
  const storage = new MemoryStorage([[DREAMFORGER_STORAGE_KEYS.careerSuite, JSON.stringify(defaults)]]);
  const legacy = readLegacyCareerDraft(storage, DREAMFORGER_STORAGE_KEYS.careerSuite);
  assert.equal(legacy.status, 'ready');
  assert.deepEqual(legacy.data, defaults);
  assert.notEqual(legacy.data, defaults);

  const project = { format: 'dreamforge-studio-library', version: 1, activeId: 'active', projects: [
    { id: 'active', title: 'Active', creation: {} },
    { id: 'other', title: 'Other', creation: {} }
  ] };
  const workspaceStorage = new MemoryStorage([[DREAMFORGER_STORAGE_KEYS.studio, JSON.stringify(project)]]);
  const loaded = readCareerWorkspace(workspaceStorage, DREAMFORGER_STORAGE_KEYS.studio);
  assert.equal(loaded.projectId, 'active');
  assert.equal(loaded.project.title, 'Active');
  assert.equal(loaded.raw.projects.length, 2);
});

test('storage access is guarded when the browser denies the localStorage property itself', () => {
  const deniedHost = Object.defineProperty({}, 'localStorage', {
    get() { throw new Error('Storage access denied by browser policy'); }
  });
  assert.equal(getSafeLocalStorage(deniedHost), null);
  assert.equal(readStorageEpoch(undefined, deniedHost), 'unavailable');
  assert.equal(inspectStorageHealth(undefined, 4096, deniedHost).available, false);
  assert.equal(writeShellPreferences(null, createDefaultShellPreferences()), false);
});

test('storage epoch treats denied storage as unavailable without throwing', () => {
  const blockedStorage = { getItem() { throw new Error('blocked'); } };
  assert.equal(readStorageEpoch(blockedStorage), 'unavailable');
  assert.equal(readStorageEpoch(null), 'unavailable');
  assert.equal(readStorageEpoch(new MemoryStorage()), '0');
  assert.equal(isStorageEpochWritable('0'), true);
  assert.equal(isStorageEpochWritable('epoch-42'), true);
  assert.equal(isStorageEpochWritable('clearing:epoch-43'), false);
  const interruptedClear = new MemoryStorage([[STORAGE_EPOCH_KEY, 'clearing:epoch-43']]);
  assert.equal(readStorageEpoch(interruptedClear), 'clearing:epoch-43');
  assert.equal(isStorageEpochWritable(readStorageEpoch(interruptedClear)), false,
    'an interrupted clear must remain non-writable after a reload');
  assert.equal(isStorageEpochWritable('unavailable'), false);
});

test('storage budget replaces an existing key instead of double-counting it', () => {
  const storage = new MemoryStorage([['alpha', '12345'], ['beta', 'x']]);
  assert.equal(estimateStorageUsage(storage), (5 + 5 + 4 + 1) * 2);
  assert.equal(estimateStorageUsage(storage, 'alpha', 'x'), (5 + 1 + 4 + 1) * 2);
  assert.equal(storageBudgetAllows(storage, 'alpha', 'x', 64), true);
  assert.equal(storageBudgetAllows(storage, 'alpha', 'x', 8), false);
});

test('archive reconciliation merges disjoint edits and blocks same-record conflicts', () => {
  const base = [{ id: 'one', title: 'Original', updatedAt: '2026-01-01' }];
  const local = [...base, { id: 'local', title: 'Local' }];
  const remote = [{ ...base[0], description: 'Remote edit' }];
  const merged = reconcileArchiveRecords(base, local, remote);
  assert.equal(merged.ok, true);
  assert.deepEqual(merged.records.map(item => item.id), ['one', 'local']);
  assert.equal(merged.records[0].description, 'Remote edit');

  const conflict = reconcileArchiveRecords(base,
    [{ ...base[0], title: 'Local title' }],
    [{ ...base[0], title: 'Remote title' }]);
  assert.equal(conflict.ok, false);
  assert.equal(conflict.code, 'same-record-conflict');
  assert.deepEqual(conflict.conflicts, ['one']);
});

test('studio merge ignores timestamp-only drift but preserves conflict safety', () => {
  const base = [{ id: 'project', title: 'Idea', updatedAt: '2026-01-01' }];
  const local = [{ ...base[0], updatedAt: '2026-01-02' }];
  const remote = [{ ...base[0], updatedAt: '2026-01-03' }];
  const merged = reconcileStudioProjects(base, local, remote);
  assert.equal(merged.ok, true);
  assert.equal(merged.records.length, 1);
});

test('Web Locks adapter is explicit and fails closed when unavailable', async () => {
  await assert.rejects(() => withExclusiveStorageLock('test-lock', () => true, null), /Web Locks support/);
  const calls = [];
  const manager = { request: async (name, options, callback) => {
    calls.push({ name, options });
    return callback();
  }};
  assert.equal(await withExclusiveStorageLock('dreamforger:test', async () => 'saved', manager), 'saved');
  assert.deepEqual(calls, [{ name: 'dreamforger:test', options: { mode: 'exclusive' } }]);
});

test('shell preferences normalize safely and preserve user defaults', () => {
  const normalized = normalizeShellPreferences({ version: 1, compact: true, fontScale: 100, windows: { home: { x: 10, y: 20, width: 99999, height: 300, maximized: true }, attacker: { x: 1 } } });
  assert.equal(normalized.version, 2);
  assert.equal(normalized.compact, true);
  assert.equal(normalized.fontScale, 1.25);
  assert.equal(normalized.windows.home.width, 2400);
  assert.equal(normalized.windows.attacker, undefined);
  assert.deepEqual(normalizeShellPreferences({ version: 99 }), createDefaultShellPreferences());

  const storage = new MemoryStorage([[STORAGE_EPOCH_KEY, 'epoch-before-clear']]);
  const valid = { version: 2, compact: true, fontScale: 1.1, windows: {} };
  assert.equal(writeShellPreferences(storage, valid, 'epoch-before-clear'), true);
  storage.setItem(STORAGE_EPOCH_KEY, 'clearing:epoch-next');
  storage.removeItem(SHELL_PREFERENCES_KEY);
  assert.equal(writeShellPreferences(storage, valid, 'epoch-before-clear'), false,
    'a queued preference write must not run while a clear is in progress');
  storage.setItem(STORAGE_EPOCH_KEY, 'epoch-after-clear');
  assert.equal(writeShellPreferences(storage, valid, 'epoch-before-clear'), false,
    'a stale tab must not resurrect shell preferences after a clear');
  assert.equal(storage.getItem(SHELL_PREFERENCES_KEY), null);
  assert.equal(writeShellPreferences(storage, valid, 'epoch-after-clear'), true,
    'the current epoch may save new preferences after reset');
});

test('career project updates clone the workspace and only modify the selected project', () => {
  const original = { format: 'dreamforge-studio-library', version: 1, projects: [
    { id: 'one', title: 'First', career: { brief: { name: 'Old draft' } } },
    { id: 'two', title: 'Second', career: { brief: { name: 'Keep draft' } } }
  ] };
  const updated = updateCareerProject(original, 'one', { brief: { name: 'New draft' } }, '2026-11-29T00:00:00Z');
  assert.notEqual(updated, original);
  assert.equal(original.projects[0].career.brief.name, 'Old draft');
  assert.equal(readCareerProject(updated, 'one').brief.name, 'New draft');
  assert.equal(readCareerProject(updated, 'two').brief.name, 'Keep draft');
  assert.equal(updateCareerProject(original, 'missing', {}), null);
});
