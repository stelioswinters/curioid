import {
  createStoredRecord,
  makeStorageKey,
  type AppStorageContract,
  type JsonValue,
  type StoredRecord,
  validateStorageContract,
  validateRecordId,
} from './model.ts';
import type { RecordStorageDriver } from './driver.ts';

export interface AppStorage {
  readonly ownerAppId: string;
  readonly namespace: string;
  readonly schemaVersion: number;
  get(id: string): Promise<JsonValue | null>;
  getRecord(id: string): Promise<StoredRecord | null>;
  put(id: string, payload: JsonValue): Promise<StoredRecord>;
  /** Atomically save only if the stored record still has the expected updatedAt. */
  compareAndPut(id: string, expectedUpdatedAt: string | null, payload: JsonValue): Promise<StoredRecord | null>;
  /** Atomically delete only the expected revision within this app's owner namespace. */
  compareAndDelete(id: string, expectedUpdatedAt: string): Promise<boolean>;
  delete(id: string): Promise<boolean>;
  list(): Promise<StoredRecord[]>;
}

/** Bind every call to the manifest's single declared owner and namespace. */
export function createAppStorage(contract: AppStorageContract, driver: RecordStorageDriver): AppStorage {
  validateStorageContract(contract);
  const scope = Object.freeze({ ownerAppId: contract.appId, namespace: contract.namespace });
  return Object.freeze({
    ownerAppId: contract.appId,
    namespace: contract.namespace,
    schemaVersion: contract.schemaVersion,
    async get(id: string): Promise<JsonValue | null> {
      validateRecordId(id);
      const record = await driver.get(makeStorageKey(contract.appId, contract.namespace, id));
      if (!record) return null;
      if (record.ownerAppId !== contract.appId || record.namespace !== contract.namespace) {
        throw new Error('Storage returned a record outside this app-owned namespace.');
      }
      if (record.schemaVersion !== contract.schemaVersion) {
        throw new Error(`Record ${id} uses schema ${record.schemaVersion}; this app currently expects ${contract.schemaVersion}.`);
      }
      return record.payload;
    },
    async getRecord(id: string): Promise<StoredRecord | null> {
      validateRecordId(id);
      const record = await driver.get(makeStorageKey(contract.appId, contract.namespace, id));
      if (!record) return null;
      if (record.ownerAppId !== contract.appId || record.namespace !== contract.namespace) {
        throw new Error('Storage returned a record outside this app-owned namespace.');
      }
      if (record.schemaVersion !== contract.schemaVersion) {
        throw new Error(`Record ${id} uses schema ${record.schemaVersion}; this app currently expects ${contract.schemaVersion}.`);
      }
      return record;
    },
    async put(id: string, payload: JsonValue): Promise<StoredRecord> {
      return driver.put(createStoredRecord(contract, id, payload));
    },
    async compareAndPut(id: string, expectedUpdatedAt: string | null, payload: JsonValue): Promise<StoredRecord | null> {
      validateRecordId(id);
      const record = createStoredRecord(contract, id, payload);
      const saved = await driver.compareAndPut(record, expectedUpdatedAt);
      if (!saved) return null;
      if (saved.ownerAppId !== contract.appId || saved.namespace !== contract.namespace || saved.schemaVersion !== contract.schemaVersion) {
        throw new Error('Atomic storage save returned a record outside this app-owned schema.');
      }
      return saved;
    },
    async compareAndDelete(id: string, expectedUpdatedAt: string): Promise<boolean> {
      validateRecordId(id);
      if (typeof expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(expectedUpdatedAt))) {
        throw new TypeError('The expected storage revision must be a valid ISO timestamp.');
      }
      const storageKey = makeStorageKey(contract.appId, contract.namespace, id);
      const current = await driver.get(storageKey);
      if (!current) return false;
      if (current.ownerAppId !== contract.appId || current.namespace !== contract.namespace) {
        throw new Error('Storage returned a record outside this app-owned namespace.');
      }
      if (current.schemaVersion !== contract.schemaVersion) {
        throw new Error(`Record ${id} uses schema ${current.schemaVersion}; this app currently expects ${contract.schemaVersion}.`);
      }
      return driver.compareAndDelete(storageKey, expectedUpdatedAt, scope);
    },
    async delete(id: string): Promise<boolean> {
      validateRecordId(id);
      return driver.delete(makeStorageKey(contract.appId, contract.namespace, id));
    },
    async list(): Promise<StoredRecord[]> {
      const records = await driver.list(scope);
      for (const record of records) {
        if (record.ownerAppId !== contract.appId || record.namespace !== contract.namespace) {
          throw new Error('Storage returned a record outside this app-owned namespace.');
        }
        if (record.schemaVersion !== contract.schemaVersion) {
          throw new Error(`A record in ${contract.namespace} needs migration from schema ${record.schemaVersion} to ${contract.schemaVersion}.`);
        }
      }
      return records;
    },
  });
}
