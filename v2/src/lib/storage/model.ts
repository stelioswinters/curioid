/**
 * CURIOID 2.0 storage contracts.
 *
 * Every record has exactly one owning app. Cross-app access uses an explicit
 * AssetReference, never a second write owner. Legacy sources are read-only
 * migration inputs and are not opened or modified by this module.
 */
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface LegacyStorageSource {
  readonly kind: 'local-storage' | 'indexed-db' | 'opfs';
  readonly name: string;
  readonly store?: string;
  readonly access: 'read-only';
  readonly notes?: string;
}

export interface AppStorageContract {
  readonly appId: string;
  readonly namespace: string;
  readonly schemaVersion: number;
  readonly legacySources?: readonly LegacyStorageSource[];
}

export interface StoredRecord {
  readonly storageKey: string;
  readonly ownerAppId: string;
  readonly namespace: string;
  readonly id: string;
  readonly schemaVersion: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly payload: JsonValue;
}

export interface StorageScope {
  readonly ownerAppId: string;
  readonly namespace: string;
}

export interface StoredAssetReference {
  readonly id: string;
  readonly ownerAppId: string;
  readonly namespace: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly storage: 'opfs';
  readonly createdAt: string;
}

const SAFE_APP_ID = /^[a-z0-9][a-z0-9._-]{0,95}$/i;
const SAFE_RECORD_ID = /^[a-z0-9][a-z0-9._:-]{0,159}$/i;
const SAFE_NAMESPACE = /^[a-z0-9][a-z0-9._/-]{0,159}$/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export function validateStorageContract(contract: AppStorageContract): void {
  if (!contract || typeof contract !== 'object') throw new TypeError('An app storage contract is required.');
  if (!SAFE_APP_ID.test(contract.appId)) throw new TypeError('The storage owner app ID is invalid.');
  if (!SAFE_NAMESPACE.test(contract.namespace) || contract.namespace.includes('..')) {
    throw new TypeError(`The storage namespace for ${contract.appId} is invalid.`);
  }
  if (contract.namespace !== contract.appId && !contract.namespace.startsWith(`${contract.appId}/`)) {
    throw new Error(`Storage namespace ${contract.namespace} must remain inside owner ${contract.appId}.`);
  }
  if (!Number.isSafeInteger(contract.schemaVersion) || contract.schemaVersion < 1) {
    throw new TypeError(`Storage schema version for ${contract.appId} must be a positive integer.`);
  }
  for (const source of contract.legacySources ?? []) {
    if (source.access !== 'read-only' || !source.name.trim()) {
      throw new Error('Legacy storage sources must be explicitly declared read-only and named.');
    }
  }
}

export function validateRecordId(id: string): void {
  if (typeof id !== 'string' || !SAFE_RECORD_ID.test(id)) {
    throw new TypeError('A storage record ID must be a stable, non-empty identifier.');
  }
}

/** JSON-only records keep backups portable and prevent executable or host objects entering storage. */
export function assertJsonValue(value: unknown, label = 'Storage payload'): asserts value is JsonValue {
  const seen = new WeakSet<object>();
  let nodes = 0;
  const visit = (item: unknown, depth: number): void => {
    nodes += 1;
    if (nodes > 100_000) throw new RangeError(`${label} contains too many values.`);
    if (depth > 40) throw new RangeError(`${label} is nested too deeply.`);
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return;
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new TypeError(`${label} contains a non-finite number.`);
      return;
    }
    if (typeof item !== 'object') throw new TypeError(`${label} must contain JSON-compatible values only.`);
    if (seen.has(item)) throw new TypeError(`${label} contains a circular reference.`);
    seen.add(item);
    if (Array.isArray(item)) {
      for (const child of item) visit(child, depth + 1);
    } else {
      const prototype = Object.getPrototypeOf(item);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new TypeError(`${label} contains a non-plain object.`);
      }
      for (const [key, child] of Object.entries(item)) {
        if (FORBIDDEN_KEYS.has(key)) throw new TypeError(`${label} contains a forbidden object key.`);
        visit(child, depth + 1);
      }
    }
    seen.delete(item);
  };
  visit(value, 0);
}

export function cloneJsonValue<T extends JsonValue>(value: T): T {
  assertJsonValue(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

export function makeStorageKey(ownerAppId: string, namespace: string, id: string): string {
  return JSON.stringify([ownerAppId, namespace, id]);
}

export function createStoredRecord(
  contract: AppStorageContract,
  id: string,
  payload: JsonValue,
  options: { readonly createdAt?: string; readonly updatedAt?: string; readonly now?: () => Date } = {},
): StoredRecord {
  validateStorageContract(contract);
  validateRecordId(id);
  assertJsonValue(payload);
  const timestamp = (options.now ?? (() => new Date()))().toISOString();
  const createdAt = options.createdAt ?? timestamp;
  const updatedAt = options.updatedAt ?? timestamp;
  if (!Number.isFinite(Date.parse(createdAt)) || !Number.isFinite(Date.parse(updatedAt))) {
    throw new TypeError('Storage record timestamps must be valid ISO date strings.');
  }
  return Object.freeze({
    storageKey: makeStorageKey(contract.appId, contract.namespace, id),
    ownerAppId: contract.appId,
    namespace: contract.namespace,
    id,
    schemaVersion: contract.schemaVersion,
    createdAt,
    updatedAt,
    payload: cloneJsonValue(payload),
  });
}

export function validateStoredRecord(record: StoredRecord): void {
  validateStorageContract({ appId: record.ownerAppId, namespace: record.namespace, schemaVersion: record.schemaVersion });
  validateRecordId(record.id);
  if (record.storageKey !== makeStorageKey(record.ownerAppId, record.namespace, record.id)) {
    throw new Error('The stored record key does not match its owner, namespace and ID.');
  }
  if (!Number.isFinite(Date.parse(record.createdAt)) || !Number.isFinite(Date.parse(record.updatedAt))) {
    throw new Error('The stored record contains an invalid timestamp.');
  }
  assertJsonValue(record.payload);
}
