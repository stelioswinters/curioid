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
  put(record: StoredRecord): Promise<void>;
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

function requestValue<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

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
        transaction = db.transaction(RECORD_STORE, mode);
        transaction.oncomplete = () => finish();
        transaction.onerror = () => finish(transaction.error ?? new Error('CURIOID 2.0 storage transaction failed.'));
        transaction.onabort = () => finish(transaction.error ?? new Error('CURIOID 2.0 storage transaction was aborted.'));
        schedule(transaction.objectStore(RECORD_STORE), transaction, value => { result = value; });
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

  async put(record: StoredRecord): Promise<void> {
    validateStoredRecord(record);
    await this.transact('readwrite', (store, _transaction, setResult) => {
      store.put(record);
      setResult(undefined);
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
    return this.transact('readwrite', (store, _transaction, setResult) => {
      const request = store.getAll();
      request.onsuccess = () => {
        try {
          const existing = request.result as StoredRecord[];
          const scopeKeys = new Set(scopes.map(scope => JSON.stringify([scope.ownerAppId, scope.namespace])));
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
