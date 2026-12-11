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
      return record;
    },
    async put(id: string, payload: JsonValue): Promise<StoredRecord> {
      const key = makeStorageKey(contract.appId, contract.namespace, id);
      const previous = await driver.get(key);
      if (previous && (previous.ownerAppId !== contract.appId || previous.namespace !== contract.namespace)) {
        throw new Error('A storage key is already owned by a different app. The original record was not changed.');
      }
      const record = createStoredRecord(contract, id, payload, {
        ...(previous ? { createdAt: previous.createdAt } : {}),
      });
      await driver.put(record);
      return record;
    },
    async delete(id: string): Promise<boolean> {
      validateRecordId(id);
      return driver.delete(makeStorageKey(contract.appId, contract.namespace, id));
    },
    async list(): Promise<StoredRecord[]> {
      return driver.list(scope);
    },
  });
}
