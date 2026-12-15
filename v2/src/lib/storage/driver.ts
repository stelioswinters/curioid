import {
  type StorageScope,
  type StoredRecord,
  validateStoredRecord,
} from './model.ts';

export type RestoreConflictPolicy = 'keep-existing' | 'replace-existing';
export interface RestoreWriteResult {
  readonly inserted: number;
  readonly replaced: number;
  readonly skipped: number;
  readonly removed: number;
}

export interface RecordStorageDriver {
  get(storageKey: string): Promise<StoredRecord | null>;
  put(record: StoredRecord): Promise<StoredRecord>;
  /**
   * Atomically replace one record only when its previous updatedAt still matches.
   * Passing null asserts that the record does not exist yet.
   */
  compareAndPut(record: StoredRecord, expectedUpdatedAt: string | null): Promise<StoredRecord | null>;
  /** Atomically delete only the expected record revision inside its declared owner scope. */
  compareAndDelete(storageKey: string, expectedUpdatedAt: string, scope: StorageScope): Promise<boolean>;
  delete(storageKey: string): Promise<boolean>;
  list(scope: StorageScope): Promise<StoredRecord[]>;
  listAll(): Promise<StoredRecord[]>;
  applyRestore(
    records: readonly StoredRecord[],
    scopes: readonly StorageScope[],
    options: { readonly replaceScopes: boolean; readonly conflictPolicy: RestoreConflictPolicy },
  ): Promise<RestoreWriteResult>;
}

export const STORAGE_DATABASE_NAME = 'curioid-v2-storage-v1';
export const STORAGE_DATABASE_VERSION = 1;
const RECORD_STORE = 'records';
const OWNER_NAMESPACE_INDEX = 'byOwnerNamespace';
const OWNER_INDEX = 'byOwner';

/**
 * A single new database owned by CURIOID 2.0. It never opens a legacy database.
 * The composite owner/namespace index enforces logical isolation at the API boundary.
 */
export class IndexedDbRecordStorageDriver implements RecordStorageDriver {
  private databasePromise: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly factory: IDBFactory | undefined = globalThis.indexedDB,
  ) {}

  private open(): Promise<IDBDatabase> {
    if (!this.factory) return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
    if (this.databasePromise) return this.databasePromise;
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      let settled = false;
      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        reject(error instanceof Error ? error : new Error('CURIOID 2.0 storage could not be opened.'));
      };
      try {
        request = this.factory!.open(STORAGE_DATABASE_NAME, STORAGE_DATABASE_VERSION);
      } catch (error) {
        fail(error);
        return;
      }
      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(RECORD_STORE)) {
            const store = db.createObjectStore(RECORD_STORE, { keyPath: 'storageKey' });
            store.createIndex(OWNER_NAMESPACE_INDEX, ['ownerAppId', 'namespace'], { unique: false });
            store.createIndex(OWNER_INDEX, 'ownerAppId', { unique: false });
            store.createIndex('byUpdatedAt', 'updatedAt', { unique: false });
          }
        } catch (error) {
          try { request.transaction?.abort(); } catch { /* transaction is already aborting */ }
          fail(error);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (settled) {
          db.close();
          return;
        }
        settled = true;
        db.onversionchange = () => {
          db.close();
          if (this.databasePromise === opening) this.databasePromise = null;
        };
        resolve(db);
      };
      request.onerror = () => fail(request.error ?? new Error('CURIOID 2.0 storage could not be opened.'));
      request.onblocked = () => fail(new Error('CURIOID 2.0 storage upgrade is blocked by another tab. Close older 2.0 tabs and retry.'));
    });
    this.databasePromise = opening;
    opening.catch(() => {
      if (this.databasePromise === opening) this.databasePromise = null;
    });
    return opening;
  }

  private async transact<T>(
    mode: IDBTransactionMode,
    schedule: (store: IDBObjectStore, transaction: IDBTransaction, setResult: (value: T) => void) => void,
  ): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      let transaction: IDBTransaction | undefined;
      let result: T | undefined;
      let settled = false;
      const finish = (error?: unknown) => {
        if (settled) return;
        settled = true;
        if (error) reject(error instanceof Error ? error : new Error('CURIOID 2.0 storage transaction failed.'));
        else resolve(result as T);
      };
      try {
        const activeTransaction = db.transaction(RECORD_STORE, mode);
        transaction = activeTransaction;
        activeTransaction.oncomplete = () => finish();
        activeTransaction.onerror = () => finish(activeTransaction.error ?? new Error('CURIOID 2.0 storage transaction failed.'));
        activeTransaction.onabort = () => finish(activeTransaction.error ?? new Error('CURIOID 2.0 storage transaction was aborted.'));
        schedule(activeTransaction.objectStore(RECORD_STORE), activeTransaction, value => { result = value; });
      } catch (error) {
        try { transaction?.abort(); } catch { /* transaction may not have been created */ }
        finish(error);
      }
    });
  }

  async get(storageKey: string): Promise<StoredRecord | null> {
    return this.transact('readonly', (store, _transaction, setResult) => {
      const request = store.get(storageKey);
      request.onsuccess = () => setResult((request.result as StoredRecord | undefined) ?? null);
    });
  }

  async put(record: StoredRecord): Promise<StoredRecord> {
    validateStoredRecord(record);
    return this.transact('readwrite', (store, transaction, setResult) => {
      // Preserve createdAt atomically. A separate get-then-put can race across tabs.
      const request = store.get(record.storageKey);
      request.onsuccess = () => {
        const previous = request.result as StoredRecord | undefined;
        if (previous && (previous.ownerAppId !== record.ownerAppId || previous.namespace !== record.namespace)) {
          try { transaction.abort(); } catch { /* transaction is already aborting */ }
          return;
        }
        const saved = previous ? { ...record, createdAt: previous.createdAt } : record;
        store.put(saved);
        setResult(saved);
      };
      request.onerror = () => {
        try { transaction.abort(); } catch { /* transaction is already aborting */ }
      };
    });
  }

  async compareAndPut(record: StoredRecord, expectedUpdatedAt: string | null): Promise<StoredRecord | null> {
    validateStoredRecord(record);
    if (expectedUpdatedAt !== null && !Number.isFinite(Date.parse(expectedUpdatedAt))) {
      throw new TypeError('The expected storage revision must be a valid ISO timestamp or null.');
    }
    return this.transact('readwrite', (store, transaction, setResult) => {
      const request = store.get(record.storageKey);
      request.onerror = () => {
        try { transaction.abort(); } catch { /* transaction is already aborting */ }
      };
      request.onsuccess = () => {
        const previous = request.result as StoredRecord | undefined;
        if ((previous?.updatedAt ?? null) !== expectedUpdatedAt) {
          setResult(null);
          return;
        }
        if (previous && (previous.ownerAppId !== record.ownerAppId || previous.namespace !== record.namespace)) {
          try { transaction.abort(); } catch { /* transaction is already aborting */ }
          return;
        }
        if (previous && previous.schemaVersion !== record.schemaVersion) {
          try { transaction.abort(); } catch { /* transaction is already aborting */ }
          return;
        }
        const updatedAt = previous && Date.parse(record.updatedAt) <= Date.parse(previous.updatedAt)
          ? new Date(Date.parse(previous.updatedAt) + 1).toISOString()
          : record.updatedAt;
        const saved = previous ? { ...record, createdAt: previous.createdAt, updatedAt } : record;
        const write = store.put(saved);
        write.onerror = () => {
          try { transaction.abort(); } catch { /* transaction is already aborting */ }
        };
        write.onsuccess = () => setResult(saved);
      };
    });
  }

  async compareAndDelete(storageKey: string, expectedUpdatedAt: string, scope: StorageScope): Promise<boolean> {
    if (!Number.isFinite(Date.parse(expectedUpdatedAt))) {
      throw new TypeError('The expected storage revision must be a valid ISO timestamp.');
    }
    return this.transact('readwrite', (store, transaction, setResult) => {
      const request = store.get(storageKey);
      request.onerror = () => {
        try { transaction.abort(); } catch { /* transaction is already aborting */ }
      };
      request.onsuccess = () => {
        const previous = request.result as StoredRecord | undefined;
        if (!previous ||
            previous.ownerAppId !== scope.ownerAppId ||
            previous.namespace !== scope.namespace ||
            previous.updatedAt !== expectedUpdatedAt) {
          setResult(false);
          return;
        }
        const removal = store.delete(storageKey);
        removal.onsuccess = () => setResult(true);
        removal.onerror = () => {
          try { transaction.abort(); } catch { /* transaction is already aborting */ }
        };
      };
    });
  }

  async delete(storageKey: string): Promise<boolean> {
    return this.transact('readwrite', (store, _transaction, setResult) => {
      const request = store.getKey(storageKey);
      request.onsuccess = () => {
        const existed = request.result !== undefined;
        if (existed) store.delete(storageKey);
        setResult(existed);
      };
    });
  }

  async list(scope: StorageScope): Promise<StoredRecord[]> {
    return this.transact('readonly', (store, _transaction, setResult) => {
      const request = store.index(OWNER_NAMESPACE_INDEX).getAll([scope.ownerAppId, scope.namespace]);
      request.onsuccess = () => setResult(request.result as StoredRecord[]);
    });
  }

  async listAll(): Promise<StoredRecord[]> {
    return this.transact('readonly', (store, _transaction, setResult) => {
      const request = store.getAll();
      request.onsuccess = () => setResult(request.result as StoredRecord[]);
    });
  }

  async applyRestore(
    records: readonly StoredRecord[],
    scopes: readonly StorageScope[],
    options: { readonly replaceScopes: boolean; readonly conflictPolicy: RestoreConflictPolicy },
  ): Promise<RestoreWriteResult> {
    records.forEach(validateStoredRecord);
    const incomingKeys = new Set<string>();
    const incomingScopes = new Set<string>();
    for (const record of records) {
      if (incomingKeys.has(record.storageKey)) throw new Error(`Restore contains duplicate record key ${record.storageKey}.`);
      incomingKeys.add(record.storageKey);
      incomingScopes.add(JSON.stringify([record.ownerAppId, record.namespace]));
    }
    const scopeKeys = new Set<string>();
    for (const scope of scopes) {
      const key = JSON.stringify([scope.ownerAppId, scope.namespace]);
      if (scopeKeys.has(key)) throw new Error('Restore contains a duplicate app namespace.');
      scopeKeys.add(key);
    }
    if (scopeKeys.size !== incomingScopes.size || [...incomingScopes].some(key => !scopeKeys.has(key))) {
      throw new Error('Restore scopes must exactly match the namespaces represented by the incoming records.');
    }
    return this.transact('readwrite', (store, _transaction, setResult) => {
      const request = store.getAll();
      request.onsuccess = () => {
        try {
          const existing = request.result as StoredRecord[];
          const existingByKey = new Map(existing.map(record => [record.storageKey, record]));
          let removed = 0;
          if (options.replaceScopes) {
            for (const record of existing) {
              if (scopeKeys.has(JSON.stringify([record.ownerAppId, record.namespace]))) {
                store.delete(record.storageKey);
                existingByKey.delete(record.storageKey);
                removed += 1;
              }
            }
          }
          let inserted = 0;
          let replaced = 0;
          let skipped = 0;
          for (const record of records) {
            const previous = existingByKey.get(record.storageKey);
            if (previous && options.conflictPolicy === 'keep-existing') {
              skipped += 1;
              continue;
            }
            store.put(record);
            if (previous) replaced += 1;
            else inserted += 1;
          }
          setResult({ inserted, replaced, skipped, removed });
        } catch (error) {
          try { _transaction.abort(); } catch { /* transaction is already aborting */ }
          throw error;
        }
      };
      request.onerror = () => {
        try { _transaction.abort(); } catch { /* transaction is already aborting */ }
      };
    });
  }
}
