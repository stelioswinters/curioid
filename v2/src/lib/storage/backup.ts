import {
  type StorageScope,
  type StoredAssetReference,
  type StoredRecord,
  validateStorageContract,
  validateRecordId,
  validateStoredRecord,
} from './model.ts';
import type { RecordStorageDriver, RestoreConflictPolicy, RestoreWriteResult } from './driver.ts';

export const BACKUP_FORMAT = 'curioid-2.0-backup';
export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_MAX_RECORDS = 20_000;
export const BACKUP_MAX_ASSETS = 2_000;
export const BACKUP_MAX_BYTES = 128 * 1024 * 1024;

export interface BackupAsset {
  readonly reference: StoredAssetReference;
  readonly dataBase64: string;
}

export interface BackupBundle {
  readonly format: typeof BACKUP_FORMAT;
  readonly schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  readonly createdAt: string;
  readonly recordCount: number;
  readonly assetCount: number;
  readonly records: readonly StoredRecord[];
  readonly assets: readonly BackupAsset[];
  readonly integrity: { readonly algorithm: 'SHA-256'; readonly manifestSha256: string };
}

export interface BackupInput {
  readonly records: readonly StoredRecord[];
  readonly assets?: readonly { readonly reference: StoredAssetReference; readonly bytes: Uint8Array }[];
  readonly createdAt?: string;
}

export interface RestorePlan {
  readonly newRecords: readonly StoredRecord[];
  readonly replacements: readonly StoredRecord[];
  readonly unchanged: readonly StoredRecord[];
  readonly schemaConflicts: readonly { readonly incoming: StoredRecord; readonly existing: StoredRecord }[];
  readonly scopes: readonly StorageScope[];
  readonly assetCount: number;
}

function utf8Size(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new TypeError('A backup asset contains invalid Base64 data.');
  }
  const binary = atob(value);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function toOwnedArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

async function digestHex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto SHA-256 is required for verified backups.');
  const digest = await subtle.digest('SHA-256', toOwnedArrayBuffer(bytes));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function manifestText(records: readonly StoredRecord[], assets: readonly BackupAsset[], createdAt: string): string {
  // Include complete record payloads in the digest. Metadata-only hashes would
  // miss corruption or edits to saved project values.
  return JSON.stringify({
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt,
    records,
    assets: assets.map(asset => ({
      reference: asset.reference,
      dataBase64: asset.dataBase64,
    })),
  });
}

function assertCounts(bundle: Partial<BackupBundle>): asserts bundle is BackupBundle {
  if (bundle.format !== BACKUP_FORMAT || bundle.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error('This is not a supported CURIOID 2.0 backup.');
  }
  if (!Array.isArray(bundle.records) || !Array.isArray(bundle.assets) ||
      bundle.recordCount !== bundle.records.length || bundle.assetCount !== bundle.assets.length ||
      bundle.recordCount > BACKUP_MAX_RECORDS || bundle.assetCount > BACKUP_MAX_ASSETS) {
    throw new Error('The CURIOID backup manifest contains invalid or excessive record counts.');
  }
  if (!Number.isFinite(Date.parse(bundle.createdAt ?? ''))) throw new Error('The backup creation date is invalid.');
  if (bundle.integrity?.algorithm !== 'SHA-256' || !/^[a-f0-9]{64}$/.test(bundle.integrity.manifestSha256)) {
    throw new Error('The backup integrity manifest is missing or malformed.');
  }
}

export async function createBackup(input: BackupInput): Promise<BackupBundle> {
  if (!Array.isArray(input.records) || input.records.length > BACKUP_MAX_RECORDS) {
    throw new RangeError(`CURIOID backups support up to ${BACKUP_MAX_RECORDS} records.`);
  }
  if ((input.assets?.length ?? 0) > BACKUP_MAX_ASSETS) {
    throw new RangeError(`CURIOID backups support up to ${BACKUP_MAX_ASSETS} binary assets.`);
  }
  const records = input.records.map(record => {
    validateStoredRecord(record);
    return JSON.parse(JSON.stringify(record)) as StoredRecord;
  });
  const recordKeys = new Set<string>();
  for (const record of records) {
    if (recordKeys.has(record.storageKey)) throw new Error(`Duplicate backup record key: ${record.storageKey}`);
    recordKeys.add(record.storageKey);
  }
  const assets: BackupAsset[] = [];
  const assetIds = new Set<string>();
  for (const entry of input.assets ?? []) {
    const reference = entry.reference;
    validateStorageContract({ appId: reference.ownerAppId, namespace: reference.namespace, schemaVersion: 1 });
    validateRecordId(reference.id);
    if (!/^[a-f0-9]{64}$/.test(reference.sha256) || !Number.isSafeInteger(reference.sizeBytes) || reference.sizeBytes < 0) {
      throw new TypeError(`Binary asset ${reference.id} has invalid integrity metadata.`);
    }
    if (assetIds.has(`${reference.ownerAppId}/${reference.namespace}/${reference.id}`)) {
      throw new Error(`Duplicate backup asset: ${reference.id}`);
    }
    assetIds.add(`${reference.ownerAppId}/${reference.namespace}/${reference.id}`);
    if (entry.bytes.byteLength !== reference.sizeBytes || await digestHex(entry.bytes) !== reference.sha256) {
      throw new Error(`Binary asset ${reference.id} does not match its declared size or SHA-256 hash.`);
    }
    assets.push({ reference: { ...reference }, dataBase64: bytesToBase64(entry.bytes) });
  }
  const createdAt = input.createdAt ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(createdAt))) throw new TypeError('The backup creation date is invalid.');
  const manifestSha256 = await digestHex(new TextEncoder().encode(manifestText(records, assets, createdAt)));
  const bundle: BackupBundle = Object.freeze({
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt,
    recordCount: records.length,
    assetCount: assets.length,
    records,
    assets,
    integrity: { algorithm: 'SHA-256' as const, manifestSha256 },
  });
  if (utf8Size(JSON.stringify(bundle)) > BACKUP_MAX_BYTES) {
    throw new RangeError('The CURIOID backup exceeds the 128 MiB portability limit.');
  }
  return bundle;
}

export async function parseAndValidateBackup(source: string | unknown): Promise<BackupBundle> {
  const value: unknown = typeof source === 'string' ? JSON.parse(source) : source;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('The selected file is not a CURIOID backup object.');
  const bundle = value as Partial<BackupBundle>;
  assertCounts(bundle);
  if (utf8Size(JSON.stringify(bundle)) > BACKUP_MAX_BYTES) throw new RangeError('The selected CURIOID backup exceeds 128 MiB.');
  const keys = new Set<string>();
  for (const record of bundle.records) {
    validateStoredRecord(record);
    if (keys.has(record.storageKey)) throw new Error(`The backup contains duplicate record key ${record.storageKey}.`);
    keys.add(record.storageKey);
  }
  const assetIds = new Set<string>();
  for (const asset of bundle.assets) {
    const reference = asset.reference;
    if (!reference || reference.storage !== 'opfs' || !/^[a-f0-9]{64}$/.test(reference.sha256) ||
        !Number.isSafeInteger(reference.sizeBytes) || reference.sizeBytes < 0 ||
        typeof reference.mimeType !== 'string' || reference.mimeType.length > 160 ||
        typeof asset.dataBase64 !== 'string') {
      throw new Error('The backup contains an invalid binary asset reference.');
    }
    validateStorageContract({ appId: reference.ownerAppId, namespace: reference.namespace, schemaVersion: 1 });
    validateRecordId(reference.id);
    if (!Number.isFinite(Date.parse(reference.createdAt))) throw new Error(`Binary asset ${reference.id} has an invalid creation date.`);
    const identity = `${reference.ownerAppId}/${reference.namespace}/${reference.id}`;
    if (assetIds.has(identity)) throw new Error(`The backup contains duplicate binary asset ${reference.id}.`);
    assetIds.add(identity);
    const bytes = base64ToBytes(asset.dataBase64);
    if (bytes.byteLength !== reference.sizeBytes || await digestHex(bytes) !== reference.sha256) {
      throw new Error(`Binary asset ${reference.id} failed SHA-256 verification.`);
    }
  }
  const expected = await digestHex(new TextEncoder().encode(manifestText(bundle.records, bundle.assets, bundle.createdAt)));
  if (expected !== bundle.integrity.manifestSha256) throw new Error('The CURIOID backup manifest failed SHA-256 verification.');
  return bundle as BackupBundle;
}

export function planRestore(bundle: BackupBundle, currentRecords: readonly StoredRecord[]): RestorePlan {
  const existing = new Map(currentRecords.map(record => [record.storageKey, record]));
  const newRecords: StoredRecord[] = [];
  const replacements: StoredRecord[] = [];
  const unchanged: StoredRecord[] = [];
  const schemaConflicts: { incoming: StoredRecord; existing: StoredRecord }[] = [];
  for (const incoming of bundle.records) {
    const previous = existing.get(incoming.storageKey);
    if (!previous) newRecords.push(incoming);
    else if (previous.schemaVersion !== incoming.schemaVersion) schemaConflicts.push({ incoming, existing: previous });
    else if (JSON.stringify(previous.payload) === JSON.stringify(incoming.payload)) unchanged.push(incoming);
    else replacements.push(incoming);
  }
  const scopesByKey = new Map<string, StorageScope>();
  for (const record of bundle.records) {
    const key = JSON.stringify([record.ownerAppId, record.namespace]);
    scopesByKey.set(key, { ownerAppId: record.ownerAppId, namespace: record.namespace });
  }
  return Object.freeze({
    newRecords,
    replacements,
    unchanged,
    schemaConflicts,
    scopes: [...scopesByKey.values()],
    assetCount: bundle.assets.length,
  });
}

export interface RestoreOptions {
  readonly approved: boolean;
  readonly replaceScopes?: boolean;
  readonly conflictPolicy?: RestoreConflictPolicy;
  readonly driver: RecordStorageDriver;
  /**
   * Builds a complete portable backup of the current data, including any
   * referenced OPFS files collected by the app owner. Must not write CURIOID
   * state. The returned bundle is validated before it is persisted.
   */
  readonly createSafetyBackup: (records: readonly StoredRecord[]) => Promise<BackupBundle>;
  /** Must durably persist the validated safety backup before the first write. */
  readonly saveSafetyBackup: (bundle: BackupBundle) => Promise<void>;
  /** Writes verified content-addressed assets before metadata points at them. */
  readonly storeAsset: (reference: StoredAssetReference, blob: Blob) => Promise<void>;
}

export interface RestoreResult extends RestoreWriteResult {
  readonly safetyBackupCreated: true;
  readonly plan: RestorePlan;
}

export async function restoreBackup(bundle: BackupBundle, options: RestoreOptions): Promise<RestoreResult> {
  if (!options.approved) throw new Error('Restore requires an explicit user-approved confirmation.');
  // Revalidate at the commit boundary. A caller may have changed an archive after preview.
  const validatedBundle = await parseAndValidateBackup(bundle);
  const current = await options.driver.listAll();
  current.forEach(validateStoredRecord);
  const plan = planRestore(validatedBundle, current);
  if (plan.schemaConflicts.length > 0) {
    throw new Error('Restore stopped because one or more records use a different schema version. Export or migrate those records before retrying.');
  }
  const safetyBundle = await options.createSafetyBackup(current.map(record => structuredClone(record)));
  const validatedSafetyBundle = await parseAndValidateBackup(safetyBundle);
  const safetyRecords = new Map(validatedSafetyBundle.records.map(record => [record.storageKey, record]));
  if (safetyRecords.size !== current.length) {
    throw new Error('The pre-restore safety backup must contain exactly the current structured records.');
  }
  for (const record of current) {
    const saved = safetyRecords.get(record.storageKey);
    if (!saved || JSON.stringify(saved) !== JSON.stringify(record)) {
      throw new Error(`The pre-restore safety backup does not exactly preserve current record ${record.storageKey}.`);
    }
  }
  await options.saveSafetyBackup(validatedSafetyBundle);
  for (const asset of validatedBundle.assets) {
    const bytes = base64ToBytes(asset.dataBase64);
    const blob = new Blob([toOwnedArrayBuffer(bytes)], { type: asset.reference.mimeType });
    await options.storeAsset(asset.reference, blob);
  }
  const write = await options.driver.applyRestore(
    validatedBundle.records,
    plan.scopes,
    {
      replaceScopes: options.replaceScopes ?? false,
      conflictPolicy: options.conflictPolicy ?? 'keep-existing',
    },
  );
  return { ...write, safetyBackupCreated: true, plan };
}
