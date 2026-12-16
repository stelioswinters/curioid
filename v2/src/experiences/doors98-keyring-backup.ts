import {
  createBackup,
  parseAndValidateBackup,
  type BackupBundle,
} from '../lib/storage/backup.ts';
import {
  createStoredRecord,
  makeStorageKey,
  type AppStorageContract,
  type StoredAssetReference,
  type StoredRecord,
} from '../lib/storage/model.ts';

export interface PortableKeyEntry {
  readonly id: string;
  readonly name: string;
  readonly roomId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly asset: StoredAssetReference;
}
export interface PortableKeyRingState {
  readonly files: readonly PortableKeyEntry[];
  readonly returned: readonly PortableKeyEntry[];
}
interface AssetStoreOperations {
  get(contract: AppStorageContract, reference: StoredAssetReference): Promise<Blob>;
  put(contract: AppStorageContract, id: string, blob: Blob): Promise<StoredAssetReference>;
}
interface AssetStore extends AssetStoreOperations {
  withExclusive<T>(contract: AppStorageContract, action: (lease: AssetStoreOperations) => Promise<T>): Promise<T>;
}
export interface KeyRingBackupContext {
  readonly contract: AppStorageContract;
  readonly recordId: string;
  readonly assetStore: AssetStore;
  snapshot(): { readonly record: StoredRecord | null; readonly state: PortableKeyRingState; readonly readOnly: boolean };
  validateState(value: unknown): PortableKeyRingState | null;
  commit(state: PortableKeyRingState, lockAlreadyHeld?: boolean): Promise<boolean>;
}
export interface KeyRingBackupController {
  exportVerifiedBackup(): Promise<boolean>;
  dispose(): void;
}

const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
const MAX_KEY_COUNT = 2000;
const MAX_TOTAL_BYTES = 512 * 1024 * 1024;

function fileName(value: string): string {
  return value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/[. ]+$/g, '').slice(0, 120) || 'CURIOID-KEYRING';
}
function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}
function sameAsset(left: StoredAssetReference, right: StoredAssetReference): boolean {
  return left.id === right.id &&
    left.ownerAppId === right.ownerAppId &&
    left.namespace === right.namespace &&
    left.mimeType === right.mimeType &&
    left.sizeBytes === right.sizeBytes &&
    left.sha256 === right.sha256 &&
    left.storage === right.storage;
}
function makePayload(state: PortableKeyRingState) {
  return {
    format: 'curioid-doors98-key-ring',
    version: 1,
    files: state.files,
    returned: state.returned,
  };
}

export function createDoors98KeyRingBackup(
  root: HTMLElement,
  context: KeyRingBackupContext,
): KeyRingBackupController {
  const exportButton = root.querySelector<HTMLButtonElement>('[data-key-backup-export]');
  const importButton = root.querySelector<HTMLButtonElement>('[data-key-backup-import]');
  const fileInput = root.querySelector<HTMLInputElement>('[data-key-backup-file]');
  const status = root.querySelector<HTMLElement>('[data-key-backup-status]');
  if (!exportButton || !importButton || !fileInput || !status) {
    throw new Error('Doors98 Key Ring backup controls are missing.');
  }

  let busy = false;
  let disposed = false;
  const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
    status.textContent = message;
    status.dataset.tone = tone;
  };
  const updateControls = () => {
    const current = context.snapshot();
    exportButton.disabled = busy || current.readOnly;
    importButton.disabled = busy || current.readOnly;
    fileInput.disabled = busy || current.readOnly;
  };
  const setBusy = (value: boolean) => {
    busy = value;
    updateControls();
  };

  const exportBackup = async (): Promise<boolean> => {
    if (busy || disposed) return false;
    const current = context.snapshot();
    if (current.readOnly) {
      setStatus('KEY RING IS READ ONLY / BACKUP EXPORT IS UNAVAILABLE.', 'bad');
      return false;
    }
    setBusy(true);
    try {
      const currentRecord = current.record ?? createStoredRecord(
        context.contract,
        context.recordId,
        makePayload(current.state) as never,
      );
      const assets: { reference: StoredAssetReference; bytes: Uint8Array }[] = [];
      const entries = [...current.state.files, ...current.state.returned];
      for (const entry of entries) {
        const blob = await context.assetStore.get(context.contract, entry.asset);
        if (blob.size !== entry.sizeBytes) {
          throw new Error('Key ' + entry.name + ' failed its stored size check. No backup file was created.');
        }
        assets.push({ reference: entry.asset, bytes: new Uint8Array(await blob.arrayBuffer()) });
      }
      const after = context.snapshot();
      if (after.record?.updatedAt !== current.record?.updatedAt ||
          JSON.stringify(after.state) !== JSON.stringify(current.state)) {
        throw new Error('The Key Ring changed while the backup was being created. Retry after the current tab is stable.');
      }
      const bundle = await createBackup({ records: [currentRecord], assets });
      const json = JSON.stringify(bundle);
      if (new TextEncoder().encode(json).byteLength > MAX_BACKUP_BYTES) {
        throw new Error('The portable Key Ring backup exceeds 128 MiB. Export smaller sets of Keys.');
      }
      const verified = await parseAndValidateBackup(json);
      if (verified.records.length !== 1 || verified.assets.length !== entries.length) {
        throw new Error('The generated portable backup did not pass its record and binary-asset completeness checks.');
      }
      const afterVerification = context.snapshot();
      if (afterVerification.readOnly ||
          afterVerification.record?.updatedAt !== current.record?.updatedAt ||
          JSON.stringify(afterVerification.state) !== JSON.stringify(current.state)) {
        throw new Error('The Key Ring changed during portable backup verification. Retry before migration.');
      }
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'CURIOID-2.1-KeyRing-' + new Date().toISOString().slice(0, 10) + '.json';
      anchor.hidden = true;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('PORTABLE BACKUP CREATED AND VERIFIED / ' + entries.length + ' KEYS / ' + assets.length + ' SHA-256 VERIFIED BINARY ASSETS.', 'good');
      return true;
    } catch (error) {
      setStatus('BACKUP EXPORT STOPPED / ' + String(error).slice(0, 220), 'bad');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const importBackup = async () => {
    if (busy || disposed) return;
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size < 1 || file.size > MAX_BACKUP_BYTES) {
      setStatus('BACKUP FILE MUST BE BETWEEN 1 BYTE AND 128 MiB. NO DATA WAS CHANGED.', 'bad');
      return;
    }
    if (!window.confirm('Merge the selected portable Key Ring backup into this Doors98 desktop? Existing Keys are never overwritten. Conflicting IDs stop the restore.')) return;
    setBusy(true);
    try {
      const bundle: BackupBundle = await parseAndValidateBackup(await file.text());
      if (bundle.records.length !== 1) throw new Error('This file must contain exactly one Doors98 Key Ring record.');
      const incomingRecord = bundle.records[0];
      if (!incomingRecord) throw new Error('The portable backup record is missing.');
      if (incomingRecord.ownerAppId !== context.contract.appId ||
          incomingRecord.namespace !== context.contract.namespace ||
          incomingRecord.storageKey !== makeStorageKey(context.contract.appId, context.contract.namespace, context.recordId) ||
          incomingRecord.id !== context.recordId ||
          incomingRecord.schemaVersion !== context.contract.schemaVersion) {
        throw new Error('This portable backup does not belong to this Doors98 Key Ring owner and schema.');
      }
      const incomingState = context.validateState(incomingRecord.payload);
      if (!incomingState) throw new Error('The Key Ring payload is malformed. No assets were written.');
      const incomingEntries = [...incomingState.files, ...incomingState.returned];
      if (bundle.assets.length !== incomingEntries.length) {
        throw new Error('The backup must contain exactly one verified binary asset per Key Ring entry.');
      }
      const assetsById = new Map(bundle.assets.map(asset => [asset.reference.id, asset]));
      for (const entry of incomingEntries) {
        const asset = assetsById.get(entry.id);
        if (!asset || !sameAsset(asset.reference, entry.asset)) {
          throw new Error('A Key Ring entry is missing its matching binary attachment or its integrity metadata does not match.');
        }
      }

      const current = context.snapshot();
      if (current.readOnly) throw new Error('The current Key Ring is read-only. No restore was attempted.');
      const existing = new Map(
        [...current.state.files, ...current.state.returned].map(entry => [entry.id, entry]),
      );
      const added: PortableKeyEntry[] = [];
      for (const entry of incomingEntries) {
        const previous = existing.get(entry.id);
        if (previous) {
          if (JSON.stringify(previous) !== JSON.stringify(entry)) {
            throw new Error('Key ID ' + entry.id + ' already exists with different metadata. Nothing was overwritten.');
          }
          continue;
        }
        added.push(entry);
      }
      const totalCount = existing.size + added.length;
      const totalBytes = [...current.state.files, ...current.state.returned, ...added]
        .reduce((sum, entry) => sum + entry.sizeBytes, 0);
      if (totalCount > MAX_KEY_COUNT || totalBytes > MAX_TOTAL_BYTES) {
        throw new Error('The restored Key Ring would exceed the 2,000 Key / 512 MiB destination limit.');
      }
      if (!added.length) {
        setStatus('ALL BACKUP KEYS ARE ALREADY PRESENT / NO DUPLICATES OR REPLACEMENTS CREATED.', 'good');
        return;
      }

      await context.assetStore.withExclusive(context.contract, async lease => {
        const active: PortableKeyEntry[] = [];
        const returned: PortableKeyEntry[] = [];
        for (const entry of added) {
          const asset = assetsById.get(entry.id);
          if (!asset) throw new Error('A binary attachment disappeared during restore.');
          const bytes = decodeBase64(asset.dataBase64);
          const ownedBuffer = new ArrayBuffer(bytes.byteLength);
          new Uint8Array(ownedBuffer).set(bytes);
          const blob = new Blob([ownedBuffer], { type: entry.mimeType });
          const stored = await lease.put(context.contract, entry.id, blob);
          if (!sameAsset(entry.asset, stored)) {
            throw new Error('Restored Key ' + entry.name + ' failed its destination SHA-256 check.');
          }
          // Keep the original creation metadata; the content-addressed bytes were verified on write.
          if (incomingState.returned.some(item => item.id === entry.id)) returned.push(entry);
          else active.push(entry);
        }
        const nextState: PortableKeyRingState = {
          files: [...current.state.files, ...active],
          returned: [...current.state.returned, ...returned],
        };
        if (!await context.commit(nextState, true)) {
          throw new Error('No Key Ring metadata commit was confirmed. Existing records remain unchanged; any unreferenced new blobs can be cleaned safely later.');
        }
      });
      setStatus('RESTORE COMPLETE / ' + added.length + ' NEW KEYS / ' + added.length + ' VERIFIED BINARY ASSETS / EXISTING KEYS PRESERVED.', 'good');
    } catch (error) {
      setStatus('BACKUP RESTORE STOPPED / ' + String(error).slice(0, 240) + ' / EXISTING KEYS WERE NOT OVERWRITTEN.', 'bad');
    } finally {
      setBusy(false);
    }
  };

  const onExport = () => { void exportBackup(); };
  const onImport = () => { fileInput.click(); };
  const onFileChange = () => { void importBackup(); };
  exportButton.addEventListener('click', onExport);
  importButton.addEventListener('click', onImport);
  fileInput.addEventListener('change', onFileChange);
  updateControls();

  return {
    exportVerifiedBackup: exportBackup,
    dispose() {
      disposed = true;
      exportButton.removeEventListener('click', onExport);
      importButton.removeEventListener('click', onImport);
      fileInput.removeEventListener('change', onFileChange);
    },
  };
}
