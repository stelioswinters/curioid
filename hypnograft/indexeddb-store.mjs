/**
 * HYPNOGRAFT IndexedDB migration foundation (0.17 preflight).
 * This module is deliberately opt-in: it never changes the active persistence
 * path or deletes localStorage. Migration is a verified shadow copy so the
 * legacy source remains recoverable until a later release explicitly cuts over.
 */
import {HYPNOGRAFT_USER_DATA_KEYS} from './storage-keys.mjs';
import {getSafeLocalStorage} from './storage-access.mjs';

export const HYPNOGRAFT_DB = 'hypnograft.workspace';
export const HYPNOGRAFT_LEGACY_DB = 'dreamforger.workspace';
export const HYPNOGRAFT_DB_VERSION = 1;
const HYPNOGRAFT_DATABASE_ALLOWLIST = new Set([HYPNOGRAFT_DB, HYPNOGRAFT_LEGACY_DB]);
const RECORDS = 'records';
const META = 'meta';

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

function openWorkspaceDatabaseRaw(indexedDB = globalThis.indexedDB, databaseName = HYPNOGRAFT_DB, options = {}) {
  if (!indexedDB?.open) return Promise.reject(new Error('IndexedDB is unavailable in this browser context.'));
  if (typeof databaseName !== 'string' || !databaseName.trim() || databaseName.length > 128) return Promise.reject(new TypeError('Invalid workspace database name.'));
  if (!HYPNOGRAFT_DATABASE_ALLOWLIST.has(databaseName)) return Promise.reject(new Error('Database name is not in the HYPNOGRAFT database allowlist.'));
  options = options && typeof options === 'object' ? options : {};
  const blockedTimeoutMs = Number.isSafeInteger(options.blockedTimeoutMs) ? Math.max(100, Math.min(60_000, options.blockedTimeoutMs)) : 15_000;
  const schedule = typeof options.setTimeoutFn === 'function' ? options.setTimeoutFn : globalThis.setTimeout.bind(globalThis);
  const cancel = typeof options.clearTimeoutFn === 'function' ? options.clearTimeoutFn : globalThis.clearTimeout.bind(globalThis);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, HYPNOGRAFT_DB_VERSION);
    let settled = false;
    let blockedTimer = null;
    const finish = (error, db = null) => {
      if (settled) { try { db?.close(); } catch (_) {} return; }
      settled = true;
      if (blockedTimer !== null) { try { cancel(blockedTimer); } catch (_) {} }
      if (error) reject(error);
      else resolve(db);
    };
    request.onupgradeneeded = () => {
      // The request itself cannot be cancelled after an onblocked timeout. If
      // its upgrade is later unblocked, finish the schema transaction anyway;
      // onsuccess below will close the now-unclaimed connection.
      const db = request.result;
      if (!db.objectStoreNames.contains(RECORDS)) db.createObjectStore(RECORDS, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'key' });
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) { try { db?.close(); } catch (_) {} return; }
      if (!db) { finish(new Error('IndexedDB returned no workspace database connection.')); return; }
      db.onversionchange = () => db.close();
      finish(null, db);
    };
    request.onerror = () => finish(request.error || new Error('Could not open workspace database'));
    request.onblocked = () => {
      // A blocked open request may still succeed after another tab closes.
      // Rejecting immediately without closing a later success leaks a live DB
      // connection and can block future schema upgrades. Bound the wait, then
      // close any connection that arrives after the caller has been rejected.
      if (blockedTimer !== null || settled) return;
      try {
        blockedTimer = schedule(() => finish(new Error('Database upgrade remained blocked by another HYPNOGRAFT tab. Close other tabs and retry.')), blockedTimeoutMs);
      } catch (error) {
        finish(error instanceof Error ? error : new Error('Could not schedule the blocked database timeout.'));
      }
    };
  });
}


async function readAllStore(db, storeName) {
  if (!db?.objectStoreNames?.contains?.(storeName)) return [];
  const transaction = db.transaction(storeName, 'readonly');
  return requestResult(transaction.objectStore(storeName).getAll());
}

function waitForTransaction(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error || new Error('Workspace namespace migration failed'));
    transaction.onabort = () => reject(transaction.error || new Error('Workspace namespace migration was aborted'));
  });
}

/**
 * Copies the old shadow-migration database into the canonical HYPNOGRAFT
 * namespace. This database only mirrors localStorage; the original localStorage
 * values and the old database are retained. The copy is bounded and verified.
 */
export async function migrateLegacyWorkspaceDatabase(indexedDB = globalThis.indexedDB, options = {}) {
  if (!indexedDB?.open || typeof indexedDB.databases !== 'function') return Object.freeze({status:'unsupported',sourcePreserved:true});
  const locks = options.locks ?? globalThis.navigator?.locks;
  if (!locks || typeof locks.request !== 'function') return Object.freeze({status:'lock-unavailable',sourcePreserved:true});
  try {
    return await locks.request('hypnograft:database-namespace-migration:v1', {mode:'exclusive'}, async () => {
      const entries = await indexedDB.databases();
      const hasLegacy = Array.isArray(entries) && entries.some(item => item?.name === HYPNOGRAFT_LEGACY_DB);
      if (!hasLegacy) return Object.freeze({status:'no-legacy-database',sourcePreserved:true});
      const source = await openWorkspaceDatabaseRaw(indexedDB, HYPNOGRAFT_LEGACY_DB, options);
      try {
        const sourceRecords = await readAllStore(source, RECORDS);
        const sourceMeta = await readAllStore(source, META);
        if (sourceRecords.length > 10000 || sourceMeta.length > 10000) return Object.freeze({status:'legacy-limit-exceeded',sourcePreserved:true});
        if (JSON.stringify([sourceRecords,sourceMeta]).length * 2 > 8 * 1024 * 1024) return Object.freeze({status:'legacy-copy-too-large',sourcePreserved:true});
        const destination = await openWorkspaceDatabaseRaw(indexedDB, HYPNOGRAFT_DB, options);
        try {
          const destinationRecords = await readAllStore(destination, RECORDS);
          const destinationMeta = await readAllStore(destination, META);
          // If the new namespace already contains data, it wins. Both copies
          // remain available; merging conflicting drafts would risk corruption.
          if (destinationRecords.length || destinationMeta.length) return Object.freeze({status:'current-database-preferred',sourcePreserved:true});
          const transaction = destination.transaction([RECORDS,META], 'readwrite');
          for (const item of sourceRecords) transaction.objectStore(RECORDS).put(item);
          for (const item of sourceMeta) transaction.objectStore(META).put(item);
          await waitForTransaction(transaction);
          const verifiedRecords = await readAllStore(destination, RECORDS);
          const verifiedMeta = await readAllStore(destination, META);
          const order = rows => [...rows].sort((a,b)=>String(a.key).localeCompare(String(b.key)));
          if (JSON.stringify(order(sourceRecords)) !== JSON.stringify(order(verifiedRecords)) || JSON.stringify(order(sourceMeta)) !== JSON.stringify(order(verifiedMeta))) {
            return Object.freeze({status:'verification-failed',sourcePreserved:true});
          }
          return Object.freeze({status:'migrated-and-verified',records:sourceRecords.length,metadata:sourceMeta.length,sourcePreserved:true});
        } finally { try { destination.close(); } catch {} }
      } finally { try { source.close(); } catch {} }
    });
  } catch (error) {
    return Object.freeze({status:'migration-failed',sourcePreserved:true,error:String(error?.message||error).slice(0,180)});
  }
}

export async function openWorkspaceDatabase(indexedDB = globalThis.indexedDB, databaseName = HYPNOGRAFT_DB, options = {}) {
  if (databaseName === HYPNOGRAFT_DB) {
    const result = await migrateLegacyWorkspaceDatabase(indexedDB, options);
    const fallbackStatuses = new Set(['migration-failed','verification-failed','legacy-limit-exceeded','legacy-copy-too-large']);
    if (result.status === 'lock-unavailable' || fallbackStatuses.has(result.status)) {
      try {
        if (typeof indexedDB?.databases === 'function') {
          const entries = await indexedDB.databases();
          const hasLegacy = entries.some(item => item?.name === HYPNOGRAFT_LEGACY_DB);
          const hasCurrent = entries.some(item => item?.name === HYPNOGRAFT_DB);
          // If the migration failed after it had begun, the old copy is the
          // recovery authority. For a lock-only fallback, use it only when no
          // current namespace has been created; never overwrite a current DB.
          if (hasLegacy && (fallbackStatuses.has(result.status) || !hasCurrent)) databaseName = HYPNOGRAFT_LEGACY_DB;
        }
      } catch {}
    }
  }
  return openWorkspaceDatabaseRaw(indexedDB, databaseName, options);
}

export async function readWorkspaceRecord(db, key) {
  if (!db || typeof key !== 'string' || !key) throw new TypeError('A database and non-empty record key are required.');
  const tx = db.transaction(RECORDS, 'readonly');
  return requestResult(tx.objectStore(RECORDS).get(key)).then(row => row?.value ?? null);
}

export async function writeWorkspaceRecords(db, entries) {
  if (!db || !Array.isArray(entries) || entries.length > 100) throw new TypeError('Invalid workspace write batch.');
  for (const entry of entries) {
    if (!entry || typeof entry.key !== 'string' || !entry.key || entry.key.length > 160 || typeof entry.value !== 'string' || entry.value.length > 12_000_000) {
      throw new TypeError('Workspace record failed key or payload bounds.');
    }
  }
  await new Promise((resolve, reject) => {
    const tx = db.transaction(RECORDS, 'readwrite');
    const store = tx.objectStore(RECORDS);
    for (const entry of entries) store.put({ key: entry.key, value: entry.value, updatedAt: new Date().toISOString() });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Workspace transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('Workspace transaction aborted'));
  });
}

const LEGACY_KEYS = HYPNOGRAFT_USER_DATA_KEYS;

/** Read-only inventory: values are not parsed, normalized, or rewritten. Internal storage-epoch metadata is intentionally excluded. */
export function inspectLegacyWorkspace(storage, globalObject = globalThis) {
  storage = storage === undefined ? getSafeLocalStorage(globalObject) : storage;
  if (!storage?.getItem) throw new Error('Legacy browser storage is unavailable.');
  return LEGACY_KEYS.map(key => {
    const value = storage.getItem(key);
    return { key, present: value !== null, characters: value?.length ?? 0, value };
  });
}


async function sha256Hex(value, cryptoProvider=globalThis.crypto){
  if(!cryptoProvider?.subtle?.digest)throw new Error('Web Crypto SHA-256 is unavailable in this browser context.');
  const bytes=new TextEncoder().encode(value);
  const digest=await cryptoProvider.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

/** Read-only migration preview. It does not parse, rewrite or delete source data. */
export async function previewLegacyWorkspaceMigration(options={}){
  const storage=options.storage===undefined?getSafeLocalStorage(options.globalObject||globalThis):options.storage;
  const cryptoProvider=options.cryptoProvider||globalThis.crypto;
  const inventory=inspectLegacyWorkspace(storage);
  const records=await Promise.all(inventory.map(async item=>({
    key:item.key,present:item.present,characters:item.characters,
    estimatedBytes:item.present?(item.key.length+item.characters)*2:0,
    sha256:item.present?await sha256Hex(item.value,cryptoProvider):null
  })));
  return Object.freeze({status:'preview-only',sourceUnchanged:true,checksumAlgorithm:'SHA-256',recordCount:records.filter(x=>x.present).length,totalCharacters:records.reduce((sum,x)=>sum+x.characters,0),estimatedBytes:records.reduce((sum,x)=>sum+x.estimatedBytes,0),records:Object.freeze(records.map(Object.freeze))});
}

/**
 * Verified shadow migration. Every source string is copied byte-for-byte as a
 * JS string, read back, and compared. The old keys are never removed here.
 */
export async function shadowMigrateLegacyWorkspace(options = {}) {
  const { db, now = () => new Date().toISOString(), cryptoProvider = globalThis.crypto } = options;
  const storage = options.storage === undefined ? getSafeLocalStorage(options.globalObject || globalThis) : options.storage;
  if (!db) throw new TypeError('An opened IndexedDB database is required.');
  const inventory = inspectLegacyWorkspace(storage);
  const entries = await Promise.all(inventory.filter(item => item.present).map(async item => ({ key: `legacy:${item.key}`, value: item.value, sourceKey:item.key, sha256:await sha256Hex(item.value,cryptoProvider) })));
  const manifest = { version: 1, status: 'copying', checksumAlgorithm:'SHA-256', startedAt: now(), keys: entries.map(({ key, value, sourceKey, sha256 }) => ({ key, sourceKey, characters: value.length, estimatedBytes:(sourceKey.length+value.length)*2, sha256 })) };
  await new Promise((resolve, reject) => {
    const tx = db.transaction([RECORDS, META], 'readwrite');
    const records = tx.objectStore(RECORDS);
    const meta = tx.objectStore(META);
    for (const entry of entries) records.put({ key: entry.key, value: entry.value, updatedAt: now() });
    meta.put({ key: 'migration:localStorage:v1', value: manifest });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Migration transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('Migration transaction aborted'));
  });
  for (const entry of entries) {
    const copied = await readWorkspaceRecord(db, entry.key);
    if (copied !== entry.value || await sha256Hex(copied,cryptoProvider)!==entry.sha256) throw new Error(`Migration verification failed for ${entry.key}. Legacy data was not modified.`);
  }
  const complete = { ...manifest, status: 'verified-shadow-copy', verifiedAt: now() };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(META, 'readwrite');
    tx.objectStore(META).put({ key: 'migration:localStorage:v1', value: complete });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error('Could not commit migration verification marker'));
    tx.onabort = () => reject(tx.error || new Error('Migration marker transaction aborted'));
  });
  return { status: complete.status, copiedKeys: entries.length, totalCharacters: entries.reduce((sum, item) => sum + item.value.length, 0), checksumAlgorithm:'SHA-256', legacyRetained: true };
}


const RESUMABLE_MIGRATION_META_KEY = 'migration:localStorage:v2';
const RESUMABLE_MIGRATION_PREFIX = 'legacy:v2:';

function boundedChunkCharacters(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) ? Math.max(2, Math.min(262_144, number)) : 65_536;
}

function boundedBatchChunks(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) ? Math.max(1, Math.min(16, number)) : 8;
}

function splitLegacyValue(value, maximumCharacters) {
  const chunks = [];
  if (value.length === 0) return [''];
  for (let start = 0; start < value.length;) {
    let end = Math.min(value.length, start + maximumCharacters);
    // Do not separate a UTF-16 surrogate pair across two chunks.
    if (end < value.length) {
      const previous = value.charCodeAt(end - 1);
      const next = value.charCodeAt(end);
      if (previous >= 0xD800 && previous <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) end -= 1;
    }
    if (end <= start) end = Math.min(value.length, start + 2);
    chunks.push(value.slice(start, end));
    start = end;
  }
  return chunks;
}

function migrationChunkKey(sourceKey, index) {
  return `${RESUMABLE_MIGRATION_PREFIX}${encodeURIComponent(sourceKey)}:${String(index).padStart(6, '0')}`;
}

function readWorkspaceRow(db, key) {
  if (!db || typeof key !== 'string' || !key) return Promise.reject(new TypeError('A database and non-empty record key are required.'));
  const tx = db.transaction(RECORDS, 'readonly');
  return requestResult(tx.objectStore(RECORDS).get(key));
}

function readMigrationManifest(db) {
  const tx = db.transaction(META, 'readonly');
  return requestResult(tx.objectStore(META).get(RESUMABLE_MIGRATION_META_KEY)).then(row => row?.value ?? null);
}

function createOrReadMigrationManifest(db, proposed) {
  return new Promise((resolve, reject) => {
    let selected = null;
    let failure = null;
    const tx = db.transaction(META, 'readwrite');
    const store = tx.objectStore(META);
    const request = store.get(RESUMABLE_MIGRATION_META_KEY);
    request.onsuccess = () => {
      const existing = request.result?.value;
      if (existing) selected = existing;
      else {
        selected = proposed;
        store.put({ key: RESUMABLE_MIGRATION_META_KEY, value: proposed });
      }
    };
    request.onerror = () => { failure = request.error || new Error('Could not inspect migration state.'); };
    tx.oncomplete = () => failure ? reject(failure) : resolve(selected);
    tx.onerror = () => reject(failure || tx.error || new Error('Could not initialize migration state.'));
    tx.onabort = () => reject(failure || tx.error || new Error('Migration initialization was aborted.'));
  });
}

function commitMigrationChunkBatch(db, runId, sourceIndex, expectedChunk, chunks, chunkHashes, now) {
  return new Promise((resolve, reject) => {
    let failure = null;
    const tx = db.transaction([RECORDS, META], 'readwrite');
    const records = tx.objectStore(RECORDS);
    const meta = tx.objectStore(META);
    const request = meta.get(RESUMABLE_MIGRATION_META_KEY);
    request.onsuccess = () => {
      const current = request.result?.value;
      const source = current?.keys?.[sourceIndex];
      if (!current || current.runId !== runId || current.status !== 'copying'
          || !source || source.nextChunk !== expectedChunk) {
        failure = new Error('Migration progress changed in another tab. Close other HYPNOGRAFT tabs, preview again, then resume.');
        try { tx.abort(); } catch (_) {}
        return;
      }
      const updated = {
        ...current,
        keys: current.keys.map((entry, index) => index === sourceIndex
          ? { ...entry, nextChunk: entry.nextChunk + chunks.length }
          : entry),
        chunksWritten: (Number(current.chunksWritten) || 0) + chunks.length,
        updatedAt: now()
      };
      for (let offset = 0; offset < chunks.length; offset += 1) {
        const index = expectedChunk + offset;
        const value = chunks[offset];
        records.put({
          key: migrationChunkKey(source.sourceKey, index),
          value,
          sourceKey: source.sourceKey,
          chunkIndex: index,
          sha256: chunkHashes[offset],
          updatedAt: now()
        });
      }
      meta.put({ key: RESUMABLE_MIGRATION_META_KEY, value: updated });
    };
    request.onerror = () => { failure = request.error || new Error('Could not read migration progress.'); };
    tx.oncomplete = () => failure ? reject(failure) : resolve();
    tx.onerror = () => reject(failure || tx.error || new Error('Migration batch transaction failed.'));
    tx.onabort = () => reject(failure || tx.error || new Error('Migration batch transaction was aborted.'));
  });
}

function writeMigrationStatus(db, runId, status, now) {
  return new Promise((resolve, reject) => {
    let failure = null;
    const tx = db.transaction(META, 'readwrite');
    const store = tx.objectStore(META);
    const request = store.get(RESUMABLE_MIGRATION_META_KEY);
    request.onsuccess = () => {
      const current = request.result?.value;
      if (!current || current.runId !== runId) {
        failure = new Error('Migration status changed unexpectedly. No active-storage cutover was performed.');
        try { tx.abort(); } catch (_) {}
        return;
      }
      // Two tabs may finish read-back verification at nearly the same time.
      // The first one commits the marker; the second treats that same-run
      // verified marker as success instead of reporting a spurious failure.
      if (current.status === status.status && current.verifiedAt) return;
      if (current.status !== 'copying') {
        failure = new Error('Migration status changed unexpectedly. No active-storage cutover was performed.');
        try { tx.abort(); } catch (_) {}
        return;
      }
      store.put({ key: RESUMABLE_MIGRATION_META_KEY, value: { ...current, ...status, updatedAt: now() } });
    };
    request.onerror = () => { failure = request.error || new Error('Could not read migration status.'); };
    tx.oncomplete = () => failure ? reject(failure) : resolve();
    tx.onerror = () => reject(failure || tx.error || new Error('Could not save migration status.'));
    tx.onabort = () => reject(failure || tx.error || new Error('Saving migration status was aborted.'));
  });
}

function assertLegacySnapshot(storage, manifest, sourceEntries) {
  const current = inspectLegacyWorkspace(storage).filter(item => item.present);
  if (current.length !== manifest.keys.length) throw new Error('Legacy storage changed during migration. The original data is untouched; discard the partial shadow copy and preview again before restarting.');
  for (let index = 0; index < manifest.keys.length; index += 1) {
    const expected = manifest.keys[index], actual = current[index], snapshot = sourceEntries[index];
    if (!actual || actual.key !== expected.sourceKey || actual.value !== snapshot.value || actual.characters !== expected.characters) {
      throw new Error(`Legacy storage key ${expected.sourceKey} changed during migration. The original data is untouched; discard the partial shadow copy and preview again before restarting.`);
    }
  }
}

/**
 * Resumable, checksummed shadow copy for legacy localStorage records.
 * Each batch writes chunk records and its progress marker in one IndexedDB
 * transaction. The old localStorage keys remain authoritative and untouched.
 * This function never performs a storage cutover.
 */
export async function resumeLegacyWorkspaceMigration(options = {}) {
  const { db, now = () => new Date().toISOString(), cryptoProvider = globalThis.crypto } = options;
  const storage = options.storage === undefined ? getSafeLocalStorage(options.globalObject || globalThis) : options.storage;
  if (!db) throw new TypeError('An opened IndexedDB database is required.');
  if (!storage?.getItem) throw new Error('Legacy browser storage is unavailable.');
  const previousManifest = await readMigrationManifest(db);
  const requestedChunkCharacters = options.chunkCharacters === undefined && previousManifest?.version === 2
    ? previousManifest.chunkCharacters : options.chunkCharacters;
  const chunkCharacters = boundedChunkCharacters(requestedChunkCharacters);
  const batchChunks = boundedBatchChunks(options.batchChunks);
  const inventory = inspectLegacyWorkspace(storage).filter(item => item.present);
  const sourceEntries = await Promise.all(inventory.map(async item => ({
    sourceKey: item.key,
    value: item.value,
    characters: item.characters,
    sha256: await sha256Hex(item.value, cryptoProvider),
    chunks: splitLegacyValue(item.value, chunkCharacters)
  })));
  const proposed = {
    version: 2,
    status: 'copying',
    runId: (cryptoProvider?.randomUUID?.() || [...cryptoProvider.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('')),
    checksumAlgorithm: 'SHA-256',
    chunkCharacters,
    batchChunks,
    startedAt: now(),
    updatedAt: now(),
    chunksWritten: 0,
    totalChunks: sourceEntries.reduce((sum, item) => sum + item.chunks.length, 0),
    totalCharacters: sourceEntries.reduce((sum, item) => sum + item.characters, 0),
    estimatedBytes: sourceEntries.reduce((sum, item) => sum + (item.sourceKey.length + item.characters) * 2, 0),
    keys: sourceEntries.map(item => ({
      sourceKey: item.sourceKey,
      characters: item.characters,
      sha256: item.sha256,
      chunkCount: item.chunks.length,
      nextChunk: 0
    }))
  };
  let manifest = await createOrReadMigrationManifest(db, proposed);
  if (manifest.version !== 2 || !['copying', 'verified-shadow-copy-v2'].includes(manifest.status)) {
    throw new Error('An unsupported legacy migration record exists. It was not overwritten.');
  }
  if (manifest.chunkCharacters !== chunkCharacters && manifest.status === 'copying') {
    throw new Error('This migration was started with a different chunk size. Resume using the original chunk size or discard the partial shadow copy first.');
  }
  if (manifest.keys.length !== sourceEntries.length || manifest.keys.some((entry, index) => {
    const source = sourceEntries[index];
    return !source || entry.sourceKey !== source.sourceKey || entry.characters !== source.characters || entry.sha256 !== source.sha256 || entry.chunkCount !== source.chunks.length;
  })) {
    throw new Error('Legacy source data no longer matches the saved migration snapshot. The original data is untouched; discard the partial shadow copy and preview again.');
  }
  if (manifest.status === 'verified-shadow-copy-v2') {
    return { status: manifest.status, copiedKeys: manifest.keys.length, totalChunks: manifest.totalChunks, chunksWritten: manifest.chunksWritten, totalCharacters: manifest.totalCharacters, estimatedBytes: manifest.estimatedBytes, legacyRetained: true, activeStorageChanged: false, resumed: true };
  }
  const activeRunId = manifest.runId;
  let resumed = manifest.chunksWritten > 0;
  for (let sourceIndex = 0; sourceIndex < sourceEntries.length; sourceIndex += 1) {
    const source = sourceEntries[sourceIndex];
    while (true) {
      manifest = await readMigrationManifest(db);
      const entry = manifest?.keys?.[sourceIndex];
      if (!manifest || manifest.runId !== activeRunId || manifest.status !== 'copying') throw new Error('Migration state could not be reconciled.');
      const nextChunk = entry?.nextChunk ?? 0;
      if (nextChunk >= source.chunks.length) break;
      const batch = source.chunks.slice(nextChunk, nextChunk + batchChunks);
      const batchHashes = await Promise.all(batch.map(chunk => sha256Hex(chunk, cryptoProvider)));
      try {
        await commitMigrationChunkBatch(db, activeRunId, sourceIndex, nextChunk, batch, batchHashes, now);
      } catch (error) {
        const latest = await readMigrationManifest(db);
        if (latest?.runId !== activeRunId || (latest.keys?.[sourceIndex]?.nextChunk ?? 0) <= nextChunk) throw error;
        // Another tab committed this batch first. Continue from its durable checkpoint.
      }
      manifest = await readMigrationManifest(db);
      options.onProgress?.({ phase: 'copying', sourceKey: source.sourceKey, chunksWritten: manifest.chunksWritten, totalChunks: manifest.totalChunks, totalCharacters: manifest.totalCharacters });
    }
  }
  assertLegacySnapshot(storage, manifest, sourceEntries);
  // Read every chunk back and reconstruct every original string before marking the copy complete.
  for (const source of sourceEntries) {
    const parts = [];
    for (let index = 0; index < source.chunks.length; index += 1) {
      const row = await readWorkspaceRow(db, migrationChunkKey(source.sourceKey, index));
      const expected = source.chunks[index];
      if (!row || row.sourceKey !== source.sourceKey || row.chunkIndex !== index || row.value !== expected
          || row.sha256 !== await sha256Hex(expected, cryptoProvider)) {
        throw new Error(`Shadow-copy chunk verification failed for ${source.sourceKey} chunk ${index}. The old data remains untouched.`);
      }
      parts.push(row.value);
    }
    const reconstructed = parts.join('');
    if (reconstructed !== source.value || await sha256Hex(reconstructed, cryptoProvider) !== source.sha256) {
      throw new Error(`Shadow-copy checksum verification failed for ${source.sourceKey}. The old data remains untouched.`);
    }
  }
  assertLegacySnapshot(storage, manifest, sourceEntries);
  manifest = await readMigrationManifest(db);
  await writeMigrationStatus(db, manifest.runId, {
    status: 'verified-shadow-copy-v2',
    verifiedAt: now(),
    verifiedKeys: sourceEntries.length,
    verifiedChunks: manifest.totalChunks
  }, now);
  const complete = await readMigrationManifest(db);
  return {
    status: complete.status,
    copiedKeys: complete.verifiedKeys,
    totalChunks: complete.totalChunks,
    chunksWritten: complete.chunksWritten,
    totalCharacters: complete.totalCharacters,
    estimatedBytes: complete.estimatedBytes,
    legacyRetained: true,
    activeStorageChanged: false,
    resumed
  };
}

/** Returns migration metadata only; large copied values are never exposed. */
export async function getLegacyWorkspaceMigrationStatus(db) {
  const manifest = await readMigrationManifest(db);
  if (!manifest) return { status: 'not-started', present: false };
  return {
    present: true,
    version: manifest.version,
    status: manifest.status,
    startedAt: manifest.startedAt || null,
    updatedAt: manifest.updatedAt || null,
    verifiedAt: manifest.verifiedAt || null,
    copiedKeys: manifest.keys?.length || 0,
    chunksWritten: manifest.chunksWritten || 0,
    totalChunks: manifest.totalChunks || 0,
    totalCharacters: manifest.totalCharacters || 0,
    estimatedBytes: manifest.estimatedBytes || 0,
    verifiedKeys: manifest.verifiedKeys || 0,
    verifiedChunks: manifest.verifiedChunks || 0
  };
}

/** Removes only the named HYPNOGRAFT migration shadow records and its manifest. */
export async function clearLegacyWorkspaceMigration(db) {
  if (!db) throw new TypeError('An opened IndexedDB database is required.');
  return new Promise((resolve, reject) => {
    let removed = 0;
    let failure = null;
    const tx = db.transaction([RECORDS, META], 'readwrite');
    const records = tx.objectStore(RECORDS);
    const meta = tx.objectStore(META);
    const request = meta.get(RESUMABLE_MIGRATION_META_KEY);
    request.onsuccess = () => {
      const manifest = request.result?.value;
      if (!manifest || manifest.version !== 2 || !Array.isArray(manifest.keys)) return;
      for (const source of manifest.keys) {
        for (let index = 0; index < Math.min(Number(source.chunkCount) || 0, 100_000); index += 1) {
          records.delete(migrationChunkKey(source.sourceKey, index));
          removed += 1;
        }
      }
      meta.delete(RESUMABLE_MIGRATION_META_KEY);
    };
    request.onerror = () => { failure = request.error || new Error('Could not inspect the migration shadow copy.'); };
    tx.oncomplete = () => failure ? reject(failure) : resolve({ removedChunks: removed, removedManifest: removed > 0 });
    tx.onerror = () => reject(failure || tx.error || new Error('Could not discard the migration shadow copy.'));
    tx.onabort = () => reject(failure || tx.error || new Error('Discarding the migration shadow copy was aborted.'));
  });
}
