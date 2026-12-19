import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4333;
const baseUrl = `http://127.0.0.1:${port}/curioid/`;
// Launch Astro directly in its own process group. Killing only npm can leave
// the Astro child alive and keep CI stdout pipes open after the test passes.
const astroBin = process.platform === 'win32'
  ? 'node_modules/.bin/astro.cmd'
  : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: process.platform !== 'win32',
  shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Astro dev server exited early.\n${serverOutput}`);
    try {
      const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1000) });
      if (response.ok) { ready = true; break; }
    } catch { /* server is still starting */ }
    await delay(500);
  }
  if (!ready) throw new Error(`Astro dev server did not become ready.\n${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  if (!response?.ok()) throw new Error(`Storage browser test page returned HTTP ${response?.status() ?? 'no status'}.`);

  const result = await page.evaluate(async () => {
    const assert = (condition, message) => { if (!condition) throw new Error(message); };
    const storage = await import('/curioid/src/lib/storage/driver.ts');
    const app = await import('/curioid/src/lib/storage/app-storage.ts');
    const model = await import('/curioid/src/lib/storage/model.ts');
    const backup = await import('/curioid/src/lib/storage/backup.ts');
    const legacy = await import('/curioid/src/lib/storage/legacy-readers.ts');
    const migration = await import('/curioid/src/lib/storage/migration-preflight.ts');
    const opfs = await import('/curioid/src/lib/storage/opfs-assets.ts');
    const driver = new storage.IndexedDbRecordStorageDriver(indexedDB);
    const contract = { appId: 'browser-test-app', namespace: 'browser-test-app/projects', schemaVersion: 1 };
    const store = app.createAppStorage(contract, driver);

    const first = await store.put('project-1', { title: 'First save', revision: 1 });
    const concurrent = await Promise.all([
      store.put('project-1', { title: 'Concurrent A', revision: 2 }),
      store.put('project-1', { title: 'Concurrent B', revision: 3 }),
    ]);
    const current = await store.getRecord('project-1');
    assert(first.createdAt === current.createdAt, 'Concurrent IndexedDB saves changed createdAt.');
    assert(concurrent.every(record => record.createdAt === first.createdAt), 'Concurrent saves did not preserve createdAt.');
    assert((await store.list()).length === 1, 'Owner-scoped list returned an unexpected record count.');
    const compareInitial = await store.put('compare-write', { revision: 1 });
    const compareSaved = await store.compareAndPut('compare-write', compareInitial.updatedAt, { revision: 2 });
    assert(compareSaved?.payload.revision === 2, 'Atomic conditional save did not update the expected record.');
    assert(compareSaved.createdAt === compareInitial.createdAt, 'Atomic conditional save did not preserve createdAt.');
    assert(await store.compareAndPut('compare-write', compareInitial.updatedAt, { revision: 3 }) === null,
      'A stale conditional save overwrote a newer record.');
    assert(await store.compareAndPut('compare-new', null, { revision: 99 }) !== null,
      'A conditional insert did not create an absent record.');
    assert(await store.compareAndPut('compare-new', null, { revision: 100 }) === null,
      'A conditional insert overwrote an existing record.');

    const secondApp = app.createAppStorage(
      { appId: 'browser-test-other', namespace: 'browser-test-other/projects', schemaVersion: 1 }, driver,
    );
    await secondApp.put('other-1', { title: 'Separate owner' });
    assert((await store.list()).length === 3 && (await secondApp.list()).length === 1, 'App namespaces are not isolated.');

    const before = await driver.listAll();
    const archived = await backup.createBackup({ records: before });
    const verified = await backup.parseAndValidateBackup(JSON.stringify(archived));
    assert(verified.recordCount === before.length, 'Backup round-trip changed its record count.');
    const tampered = structuredClone(verified);
    tampered.records[0].payload.tampered = true;
    let safetyCalled = false;
    try {
      await backup.restoreBackup(tampered, {
        approved: true, driver,
        createSafetyBackup: async records => { safetyCalled = true; return backup.createBackup({ records }); },
        saveSafetyBackup: async () => {}, storeAsset: async () => {},
      });
      throw new Error('Restore accepted a payload changed after preview.');
    } catch (error) {
      assert(String(error).includes('manifest failed SHA-256'), 'Tampered restore failed for an unexpected reason.');
    }
    assert(!safetyCalled, 'Tampered archive requested a safety backup before validation.');

    const bytes = new TextEncoder().encode('CURIOID OPFS browser test payload');
    const binaryStore = new opfs.OpfsBinaryAssetStore();
    assert(binaryStore.supported, 'Chromium did not expose OPFS in the local test context.');
    const reference = await binaryStore.put(contract, 'asset-1', new Blob([bytes], { type: 'text/plain' }));
    const archiveWithAsset = await backup.createBackup({ records: before, assets: [{ reference, bytes }] });
    const checkedAssetArchive = await backup.parseAndValidateBackup(archiveWithAsset);
    const readBack = await binaryStore.get(contract, checkedAssetArchive.assets[0].reference);
    assert(await readBack.text() === new TextDecoder().decode(bytes), 'OPFS read-back returned different bytes.');

    const incoming = model.createStoredRecord(contract, 'restored-project', { title: 'Restored project' });
    const incomingBundle = await backup.createBackup({ records: [incoming] });
    let safetyPersisted = false;
    const restoreResult = await backup.restoreBackup(incomingBundle, {
      approved: true, driver,
      createSafetyBackup: async records => backup.createBackup({ records }),
      saveSafetyBackup: async safety => {
        assert(safety.records.length === before.length, 'Pre-restore backup missed current records.');
        safetyPersisted = true;
      },
      storeAsset: async () => {},
    });
    assert(safetyPersisted, 'Restore wrote before persisting its safety backup.');
    assert(restoreResult.inserted === 1, 'Restore did not insert the new record.');
    assert((await store.get('restored-project'))?.title === 'Restored project', 'Restored record could not be read back.');


    const migrationContract = {
      appId: 'browser-migration-test',
      namespace: 'browser-migration-test/workspace',
      schemaVersion: 2,
    };
    const migrationStorage = app.createAppStorage(migrationContract, driver);
    const migrationSource = { key: 'legacy-setting-v1', rawValue: '{"layout":"compact"}' };
    const migrationPlan = {
      ownerAppId: 'browser-migration-test',
      sourceId: 'localStorage:legacy-setting-v1',
      sourceSchemaVersion: 1,
      destination: migrationStorage,
      destinationRecordId: 'preferences',
      transformId: 'browser-migration-test.preferences.v1-to-v2',
      transform(snapshot) {
        const source = JSON.parse(snapshot.rawValue);
        return { display: { density: source.layout }, migrated: true };
      },
      validate(payload) {
        if (payload?.display?.density !== 'compact' || payload.migrated !== true) {
          throw new Error('The browser migration transform returned an invalid payload.');
        }
      },
    };
    const migrationPreview = await migration.previewOwnerMigration(migrationPlan, migrationSource);
    let migrationSafetySaved = false;
    const migrationCommit = await migration.executeOwnerMigration(migrationPlan, migrationPreview, {
      approved: true,
      readSourceSnapshot: async () => structuredClone(migrationSource),
      persistSafetySnapshot: async snapshot => {
        assert(snapshot.previousDestinationRecord === null, 'The fresh destination must be backed up as absent before write.');
        migrationSafetySaved = true;
      },
    });
    assert(migrationSafetySaved, 'Browser migration wrote before the safety snapshot was persisted.');
    assert(migrationCommit.status === 'committed', 'Browser owner migration did not commit.');
    assert((await migrationStorage.get('preferences'))?.display?.density === 'compact',
      'Browser owner migration destination failed immediate IndexedDB read-back.');

    const destinationRacePlan = {
      ...migrationPlan,
      destinationRecordId: 'destination-race',
      transformId: 'browser-migration-test.destination-race',
    };
    const destinationRacePreview = await migration.previewOwnerMigration(destinationRacePlan, migrationSource);
    assert(destinationRacePreview.destinationSnapshot === null,
      'The destination preflight must snapshot an absent record.');
    const concurrentDestination = await migrationStorage.put('destination-race', { openedInAnotherTab: true });
    let raceSafetySaved = false;
    try {
      await migration.executeOwnerMigration(destinationRacePlan, destinationRacePreview, {
        approved: true,
        readSourceSnapshot: async () => structuredClone(migrationSource),
        persistSafetySnapshot: async () => { raceSafetySaved = true; },
      });
      throw new Error('Migration overwrote a destination that changed after preview.');
    } catch (error) {
      assert(String(error).includes('destination changed after preview'),
        'A concurrent destination was rejected for an unexpected reason.');
    }
    assert(!raceSafetySaved, 'Destination race must stop before persisting a safety snapshot.');
    const destinationAfterRace = await migrationStorage.getRecord('destination-race');
    assert(destinationAfterRace?.updatedAt === concurrentDestination.updatedAt,
      'Migration must preserve the concurrently created destination revision.');
    assert(destinationAfterRace?.payload.openedInAnotherTab === true,
      'Migration must preserve concurrent destination payload data.');
    const revisionGuard = await migrationStorage.put('revision-guard', { keep: true });
    assert(await migrationStorage.compareAndDelete('revision-guard', '2000-01-01T00:00:00.000Z') === false,
      'Compare-and-delete must reject a stale revision.');
    assert((await migrationStorage.get('revision-guard'))?.keep === true,
      'A stale compare-and-delete must not remove the owner record.');
    assert(await migrationStorage.compareAndDelete('revision-guard', revisionGuard.updatedAt) === true,
      'Compare-and-delete must remove the exact expected revision.');
    assert(await migrationStorage.get('revision-guard') === null,
      'Compare-and-delete did not remove the expected owner record.');

    const beforeProbe = await indexedDB.databases();
    assert(!beforeProbe.some(item => item.name === 'curioid-kernel-v1'), 'A legacy Kernel database unexpectedly exists in the test origin.');
    try {
      await legacy.inspectLegacyDatabase(indexedDB, 'curioid-kernel-v1');
      throw new Error('Preflight accepted a missing legacy database.');
    } catch (error) {
      assert(String(error).includes('does not exist'), 'Missing legacy database was rejected for an unexpected reason.');
    }
    const afterProbe = await indexedDB.databases();
    assert(!afterProbe.some(item => item.name === 'curioid-kernel-v1'), 'Preflight created a missing legacy database.');

    return {
      indexedDb: 'passed',
      concurrentWrites: 'passed',
      atomicConditionalWrites: 'passed',
      ownerIsolation: 'passed',
      backupTamperDetection: 'passed',
      opfsReadWrite: 'passed',
      restoreSafety: 'passed',
      legacyPreflightNoCreate: 'passed',
      ownerMigrationPreflightCommit: 'passed',
      ownerMigrationDestinationRace: 'passed',
      compareAndDeleteRevisionGuard: 'passed',
    };
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  const afterReload = await page.evaluate(async () => {
    const { IndexedDbRecordStorageDriver } = await import('/curioid/src/lib/storage/driver.ts');
    const { createAppStorage } = await import('/curioid/src/lib/storage/app-storage.ts');
    const driver = new IndexedDbRecordStorageDriver(indexedDB);
    const store = createAppStorage({ appId: 'browser-test-app', namespace: 'browser-test-app/projects', schemaVersion: 1 }, driver);
    if ((await store.get('restored-project'))?.title !== 'Restored project') throw new Error('Record did not persist across reload.');
    return 'passed';
  });
  console.log('CURIOID 2.0 real-browser storage checks passed:', JSON.stringify({ ...result, browserRestart: afterReload }));
  await context.close();
} catch (error) {
  console.error(`Storage browser verification failed.\n${serverOutput}`);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    try {
      if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGTERM');
      else server.kill('SIGTERM');
    } catch { /* the process group may already have exited */ }
    const exited = await Promise.race([
      new Promise(resolve => server.once('exit', () => resolve(true))),
      delay(5000).then(() => false),
    ]);
    if (!exited && server.exitCode === null) {
      try {
        if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGKILL');
        else server.kill('SIGKILL');
      } catch { /* best-effort final cleanup */ }
    }
  }
}
