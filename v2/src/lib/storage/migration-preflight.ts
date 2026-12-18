import {
  assertJsonValue,
  cloneJsonValue,
  type JsonValue,
  type StoredRecord,
  validateRecordId,
} from './model.ts';
import type { AppStorage } from './app-storage.ts';
import { inspectLegacyValuePortability } from './legacy-readers.ts';

export const OWNER_MIGRATION_PREVIEW_FORMAT = 'curioid-owner-migration-preview';
export const OWNER_MIGRATION_SAFETY_FORMAT = 'curioid-owner-migration-safety';
export const OWNER_MIGRATION_FORMAT_VERSION = 1;
export const OWNER_MIGRATION_MAX_JSON_BYTES = 4 * 1024 * 1024;

export interface OwnerMigrationPlan {
  /** The source and destination must remain under the same stable owner. */
  readonly ownerAppId: string;
  /** Exact legacy key/database/store/key tuple supplied by the owning app. */
  readonly sourceId: string;
  readonly sourceSchemaVersion: number;
  readonly destination: AppStorage;
  readonly destinationRecordId: string;
  /** Stable identifier for the owner-authored, versioned transform. */
  readonly transformId: string;
  readonly transform: (sourceSnapshot: JsonValue) => JsonValue;
  /** Owner-specific validation; throw when the transformed value is not accepted. */
  readonly validate: (payload: JsonValue) => void;
}

export interface OwnerMigrationPreview {
  readonly format: typeof OWNER_MIGRATION_PREVIEW_FORMAT;
  readonly formatVersion: typeof OWNER_MIGRATION_FORMAT_VERSION;
  readonly ownerAppId: string;
  readonly sourceId: string;
  readonly sourceSchemaVersion: number;
  readonly sourceSnapshot: JsonValue;
  readonly sourceSnapshotSha256: string;
  readonly destinationNamespace: string;
  readonly destinationRecordId: string;
  readonly destinationSchemaVersion: number;
  /** Exact destination state observed during preview; prevents a later import overwriting another tab's work. */
  readonly destinationSnapshot: StoredRecord | null;
  readonly destinationSnapshotSha256: string;
  readonly transformId: string;
  readonly destinationPayload: JsonValue;
  readonly destinationPayloadSha256: string;
  readonly previewedAt: string;
}

export interface OwnerMigrationSafetySnapshot {
  readonly format: typeof OWNER_MIGRATION_SAFETY_FORMAT;
  readonly formatVersion: typeof OWNER_MIGRATION_FORMAT_VERSION;
  readonly capturedAt: string;
  readonly ownerAppId: string;
  readonly destinationNamespace: string;
  readonly destinationRecordId: string;
  /** Exact previous destination value, or null when the record did not exist. */
  readonly previousDestinationRecord: StoredRecord | null;
  /** Raw source values are retained in the backup; source storage is never changed. */
  readonly sourceSnapshot: JsonValue;
  readonly sourceSnapshotSha256: string;
  readonly destinationPayloadSha256: string;
}

export interface ExecuteOwnerMigrationOptions {
  /** Must be set only after an explicit confirmation by the owning user. */
  readonly approved: boolean;
  /** Re-reads the exact source keys selected by the owner; never enumerate storage. */
  readonly readSourceSnapshot: () => Promise<JsonValue>;
  /** Must durably persist the safety snapshot before this function writes anything. */
  readonly persistSafetySnapshot: (snapshot: OwnerMigrationSafetySnapshot) => Promise<void>;
}

export interface ExecuteOwnerMigrationResult {
  readonly status: 'committed';
  readonly record: StoredRecord;
  readonly safetySnapshot: OwnerMigrationSafetySnapshot;
  readonly sourceSnapshotSha256: string;
  readonly destinationPayloadSha256: string;
}

function validatePlan(plan: OwnerMigrationPlan): void {
  if (!plan || typeof plan !== 'object') throw new TypeError('An owner migration plan is required.');
  if (!/^[a-z0-9][a-z0-9._-]{0,95}$/i.test(plan.ownerAppId)) {
    throw new TypeError('The migration owner ID is invalid.');
  }
  if (plan.destination?.ownerAppId !== plan.ownerAppId) {
    throw new Error('A migration may write only inside the original source owner namespace.');
  }
  if (typeof plan.sourceId !== 'string' || !plan.sourceId.trim() || plan.sourceId.length > 512) {
    throw new TypeError('The migration must identify its exact legacy source.');
  }
  if (!Number.isSafeInteger(plan.sourceSchemaVersion) || plan.sourceSchemaVersion < 1) {
    throw new TypeError('The legacy source schema version must be a positive integer.');
  }
  if (typeof plan.transformId !== 'string' ||
      !/^[a-z0-9][a-z0-9._-]{0,95}$/i.test(plan.transformId)) {
    throw new TypeError('The owner transform ID is invalid.');
  }
  if (typeof plan.transform !== 'function' || typeof plan.validate !== 'function') {
    throw new TypeError('An owner transform and validator are both required.');
  }
  validateRecordId(plan.destinationRecordId);
}

function canonicalJson(value: JsonValue): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(item => canonicalJson(item)).join(',') + ']';
  const object = value as { [key: string]: JsonValue };
  return '{' + Object.keys(object).sort().map(key =>
    JSON.stringify(key) + ':' + canonicalJson(object[key]!),
  ).join(',') + '}';
}

async function sha256Json(value: JsonValue): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto SHA-256 is required for owner migration.');
  const bytes = new TextEncoder().encode(canonicalJson(value));
  if (bytes.byteLength > OWNER_MIGRATION_MAX_JSON_BYTES) {
    throw new RangeError('An owner migration snapshot or payload exceeds the 4 MiB safety limit.');
  }
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const digest = await subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function safeJsonClone(value: unknown, label: string): JsonValue {
  const inspection = inspectLegacyValuePortability(value);
  if (!inspection.portable || inspection.fileSystemHandles.length || inspection.truncated) {
    throw new Error(label + ' contains browser-bound capabilities or values that cannot be inspected safely.');
  }
  assertJsonValue(value, label);
  const cloned = cloneJsonValue(value);
  return cloned;
}

function freezeJson<T extends JsonValue>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freezeJson(child);
    Object.freeze(value);
  }
  return value;
}

function freezeRecord(record: StoredRecord | null): StoredRecord | null {
  if (!record) return null;
  const copy = {
    ...record,
    payload: freezeJson(cloneJsonValue(record.payload)),
  };
  return Object.freeze(copy);
}

function storedRecordSnapshot(record: StoredRecord | null): JsonValue {
  if (!record) return null;
  return {
    storageKey: record.storageKey,
    ownerAppId: record.ownerAppId,
    namespace: record.namespace,
    id: record.id,
    schemaVersion: record.schemaVersion,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    payload: cloneJsonValue(record.payload),
  };
}

function assertDestinationRecordMatchesPlan(plan: OwnerMigrationPlan, record: StoredRecord | null): void {
  if (!record) return;
  if (record.ownerAppId !== plan.ownerAppId ||
      record.namespace !== plan.destination.namespace ||
      record.id !== plan.destinationRecordId ||
      record.schemaVersion !== plan.destination.schemaVersion) {
    throw new Error('The destination record does not match the approved owner, namespace, ID and schema.');
  }
}

function assertPlanMatchesPreview(plan: OwnerMigrationPlan, preview: OwnerMigrationPreview): void {
  if (!preview || preview.format !== OWNER_MIGRATION_PREVIEW_FORMAT ||
      preview.formatVersion !== OWNER_MIGRATION_FORMAT_VERSION) {
    throw new Error('The owner migration preview format is unsupported.');
  }
  if (preview.ownerAppId !== plan.ownerAppId ||
      preview.sourceId !== plan.sourceId ||
      preview.sourceSchemaVersion !== plan.sourceSchemaVersion ||
      preview.destinationNamespace !== plan.destination.namespace ||
      preview.destinationRecordId !== plan.destinationRecordId ||
      preview.destinationSchemaVersion !== plan.destination.schemaVersion ||
      preview.transformId !== plan.transformId) {
    throw new Error('The migration plan changed after its preview was created.');
  }
}

function validatePayload(plan: OwnerMigrationPlan, value: unknown): JsonValue {
  const payload = safeJsonClone(value, 'The transformed destination payload');
  plan.validate(payload);
  // A validator is not allowed to mutate the value after it has been checked.
  assertJsonValue(payload, 'The transformed destination payload');
  return payload;
}

/**
 * Builds a bounded, owner-scoped, read-only preview. The snapshot must contain
 * the exact raw source values selected by the app owner; it is never discovered
 * by scanning localStorage, IndexedDB or OPFS.
 */
export async function previewOwnerMigration(
  plan: OwnerMigrationPlan,
  sourceSnapshot: JsonValue,
): Promise<OwnerMigrationPreview> {
  validatePlan(plan);
  const source = safeJsonClone(sourceSnapshot, 'The legacy source snapshot');
  const sourceSnapshotSha256 = await sha256Json(source);
  const transformed = validatePayload(plan, plan.transform(cloneJsonValue(source)));
  const destinationPayloadSha256 = await sha256Json(transformed);
  const destinationRecord = await plan.destination.getRecord(plan.destinationRecordId);
  assertDestinationRecordMatchesPlan(plan, destinationRecord);
  const destinationSnapshot = freezeRecord(destinationRecord);
  const destinationSnapshotSha256 = await sha256Json(storedRecordSnapshot(destinationSnapshot));
  return Object.freeze({
    format: OWNER_MIGRATION_PREVIEW_FORMAT,
    formatVersion: OWNER_MIGRATION_FORMAT_VERSION,
    ownerAppId: plan.ownerAppId,
    sourceId: plan.sourceId,
    sourceSchemaVersion: plan.sourceSchemaVersion,
    sourceSnapshot: freezeJson(source),
    sourceSnapshotSha256,
    destinationNamespace: plan.destination.namespace,
    destinationRecordId: plan.destinationRecordId,
    destinationSchemaVersion: plan.destination.schemaVersion,
    destinationSnapshot,
    destinationSnapshotSha256,
    transformId: plan.transformId,
    destinationPayload: freezeJson(transformed),
    destinationPayloadSha256,
    previewedAt: new Date().toISOString(),
  });
}

/**
 * Commits one explicit owner migration after approval. It re-reads the exact
 * source snapshot, re-runs the versioned transform, persists a destination
 * safety snapshot, writes with compare-and-swap, then verifies both source and
 * destination. A failed read-back triggers a compare-and-swap rollback; a
 * concurrent edit is never overwritten to force that rollback.
 */
export async function executeOwnerMigration(
  plan: OwnerMigrationPlan,
  preview: OwnerMigrationPreview,
  options: ExecuteOwnerMigrationOptions,
): Promise<ExecuteOwnerMigrationResult> {
  validatePlan(plan);
  assertPlanMatchesPreview(plan, preview);
  if (!options?.approved) throw new Error('Owner migration requires an explicit user-approved confirmation.');
  if (typeof options.readSourceSnapshot !== 'function' ||
      typeof options.persistSafetySnapshot !== 'function') {
    throw new TypeError('A source re-read and durable safety-snapshot writer are required.');
  }

  const previewSource = safeJsonClone(preview.sourceSnapshot, 'The migration preview source');
  const previewPayload = validatePayload(plan, preview.destinationPayload);
  if (await sha256Json(previewSource) !== preview.sourceSnapshotSha256 ||
      await sha256Json(previewPayload) !== preview.destinationPayloadSha256 ||
      await sha256Json(storedRecordSnapshot(preview.destinationSnapshot)) !== preview.destinationSnapshotSha256) {
    throw new Error('The migration preview changed after its integrity hashes were created.');
  }
  assertDestinationRecordMatchesPlan(plan, preview.destinationSnapshot);

  const currentSource = safeJsonClone(await options.readSourceSnapshot(), 'The current legacy source snapshot');
  const currentSourceSha256 = await sha256Json(currentSource);
  if (currentSourceSha256 !== preview.sourceSnapshotSha256) {
    throw new Error('The legacy source changed after preview. No destination write was attempted; create a fresh preview.');
  }

  const currentPayload = validatePayload(plan, plan.transform(cloneJsonValue(currentSource)));
  const currentPayloadSha256 = await sha256Json(currentPayload);
  if (currentPayloadSha256 !== preview.destinationPayloadSha256) {
    throw new Error('The owner transform no longer matches the reviewed preview. No destination write was attempted.');
  }

  const previous = await plan.destination.getRecord(plan.destinationRecordId);
  assertDestinationRecordMatchesPlan(plan, previous);
  const currentDestinationSha256 = await sha256Json(storedRecordSnapshot(previous));
  if (currentDestinationSha256 !== preview.destinationSnapshotSha256) {
    throw new Error('The destination changed after preview. No safety snapshot or destination write was attempted; review the current profile and create a fresh preview.');
  }

  const safetySnapshot: OwnerMigrationSafetySnapshot = Object.freeze({
    format: OWNER_MIGRATION_SAFETY_FORMAT,
    formatVersion: OWNER_MIGRATION_FORMAT_VERSION,
    capturedAt: new Date().toISOString(),
    ownerAppId: plan.ownerAppId,
    destinationNamespace: plan.destination.namespace,
    destinationRecordId: plan.destinationRecordId,
    previousDestinationRecord: freezeRecord(previous),
    sourceSnapshot: freezeJson(cloneJsonValue(currentSource)),
    sourceSnapshotSha256: currentSourceSha256,
    destinationPayloadSha256: currentPayloadSha256,
  });
  // Resolve only after the owner-specific backup implementation has durably saved it.
  await options.persistSafetySnapshot(safetySnapshot);

  const saved = await plan.destination.compareAndPut(
    plan.destinationRecordId,
    previous?.updatedAt ?? null,
    cloneJsonValue(currentPayload),
  );
  if (!saved) {
    throw new Error('The destination changed after its safety snapshot was saved. No concurrent record was overwritten; review the new destination and retry.');
  }

  try {
    const readBack = await plan.destination.getRecord(plan.destinationRecordId);
    if (!readBack ||
        readBack.ownerAppId !== plan.ownerAppId ||
        readBack.namespace !== plan.destination.namespace ||
        readBack.schemaVersion !== plan.destination.schemaVersion ||
        readBack.id !== plan.destinationRecordId ||
        await sha256Json(readBack.payload) !== currentPayloadSha256) {
      throw new Error('The destination record did not pass exact owner/schema/payload read-back.');
    }
    const sourceAfterWrite = safeJsonClone(await options.readSourceSnapshot(), 'The legacy source after migration');
    if (await sha256Json(sourceAfterWrite) !== currentSourceSha256) {
      throw new Error('The legacy source changed during migration verification.');
    }
    return Object.freeze({
      status: 'committed',
      record: readBack,
      safetySnapshot,
      sourceSnapshotSha256: currentSourceSha256,
      destinationPayloadSha256: currentPayloadSha256,
    });
  } catch (verificationError) {
    try {
      if (previous) {
        const restored = await plan.destination.compareAndPut(
          plan.destinationRecordId,
          saved.updatedAt,
          cloneJsonValue(previous.payload),
        );
        if (!restored || await sha256Json(restored.payload) !== await sha256Json(previous.payload)) {
          throw new Error('The prior destination payload could not be restored after verification failed.');
        }
        const rollbackReadBack = await plan.destination.getRecord(plan.destinationRecordId);
        if (!rollbackReadBack ||
            await sha256Json(rollbackReadBack.payload) !== await sha256Json(previous.payload)) {
          throw new Error('Destination rollback did not pass read-back verification.');
        }
      } else {
        const removed = await plan.destination.compareAndDelete(plan.destinationRecordId, saved.updatedAt);
        if (!removed || await plan.destination.getRecord(plan.destinationRecordId) !== null) {
          throw new Error('The unverified destination record could not be safely removed during rollback.');
        }
      }
    } catch (rollbackError) {
      throw new AggregateError(
        [verificationError, rollbackError],
        'Owner migration verification failed and rollback could not safely complete. Existing or concurrent data was left untouched where compare-and-swap detected a conflict.',
      );
    }
    throw new Error(
      'Owner migration verification failed; the prior destination was restored and the legacy source was left unchanged.',
      { cause: verificationError },
    );
  }
}
