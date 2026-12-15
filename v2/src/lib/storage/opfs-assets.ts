import type { AppStorageContract, StoredAssetReference } from './model.ts';
import { validateStorageContract, validateRecordId } from './model.ts';

type OpfsDirectory = FileSystemDirectoryHandle;
type OpfsRootProvider = () => Promise<OpfsDirectory>;
type ExclusiveLockManager = {
  request<T>(name: string, options: { mode: 'exclusive' }, callback: () => Promise<T>): Promise<T>;
};

export interface AssetCollectionPreview {
  readonly filesScanned: number;
  readonly unreferencedFiles: number;
  readonly bytesReclaimable: number;
  readonly invalidFilesPreserved: number;
}

export interface AssetCollectionResult extends AssetCollectionPreview {
  readonly filesRemoved: number;
  readonly bytesReclaimed: number;
  readonly cancelled: boolean;
}

export interface BinaryAssetLease {
  put(contract: AppStorageContract, id: string, blob: Blob): Promise<StoredAssetReference>;
  get(contract: AppStorageContract, reference: StoredAssetReference): Promise<Blob>;
  collectUnreferenced(
    contract: AppStorageContract,
    referencedHashes: readonly string[],
    approve: (preview: AssetCollectionPreview) => boolean | Promise<boolean>,
  ): Promise<AssetCollectionResult>;
}

export interface BinaryAssetStore {
  readonly supported: boolean;
  put(contract: AppStorageContract, id: string, blob: Blob): Promise<StoredAssetReference>;
  get(contract: AppStorageContract, reference: StoredAssetReference): Promise<Blob>;
  withExclusive<T>(contract: AppStorageContract, action: (lease: BinaryAssetLease) => Promise<T>): Promise<T>;
}

async function defaultRootProvider(): Promise<OpfsDirectory> {
  const storage = globalThis.navigator?.storage as (StorageManager & { getDirectory?: () => Promise<OpfsDirectory> }) | undefined;
  if (!storage?.getDirectory) throw new Error('OPFS is unavailable in this browser. Use an app-specific file export instead.');
  return storage.getDirectory();
}

async function sha256(blob: Blob): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto SHA-256 is required to store a verified project asset.');
  const digest = await subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function assertAssetReference(reference: StoredAssetReference, contract: AppStorageContract): void {
  validateStorageContract(contract);
  validateRecordId(reference.id);
  if (reference.ownerAppId !== contract.appId || reference.namespace !== contract.namespace) {
    throw new Error('The binary asset reference does not belong to this app namespace.');
  }
  if (reference.storage !== 'opfs' || !/^[a-f0-9]{64}$/.test(reference.sha256)) {
    throw new TypeError('The binary asset reference is invalid.');
  }
}

function isNotFound(error: unknown): boolean {
  return !!error && typeof error === 'object' &&
    'name' in error && (error as { name?: unknown }).name === 'NotFoundError';
}

/**
 * Content-addressed OPFS storage. Writes, reads and garbage collection share
 * one owner/namespace Web Lock when available. Garbage collection is disabled
 * without Web Locks because an importer in another tab could otherwise race
 * a reference commit.
 */
export class OpfsBinaryAssetStore implements BinaryAssetStore {
  private readonly rootProvider: OpfsRootProvider;

  constructor(rootProvider: OpfsRootProvider = defaultRootProvider) {
    this.rootProvider = rootProvider;
  }

  get supported(): boolean {
    return typeof globalThis.navigator !== 'undefined' &&
      typeof (globalThis.navigator.storage as (StorageManager & { getDirectory?: unknown }) | undefined)?.getDirectory === 'function';
  }

  private get lockManager(): ExclusiveLockManager | undefined {
    return (globalThis.navigator as (Navigator & { locks?: ExclusiveLockManager }) | undefined)?.locks;
  }

  private lockName(contract: AppStorageContract): string {
    return 'curioid-opfs-assets-v1:' + contract.appId + ':' + contract.namespace;
  }

  private lease(contract: AppStorageContract, lockHeld: boolean): BinaryAssetLease {
    return Object.freeze({
      put: (owner: AppStorageContract, id: string, blob: Blob) => {
        if (owner.appId !== contract.appId || owner.namespace !== contract.namespace) {
          throw new Error('An OPFS lease cannot be used outside its locked owner namespace.');
        }
        return this.putUnlocked(contract, id, blob);
      },
      get: (owner: AppStorageContract, reference: StoredAssetReference) => {
        if (owner.appId !== contract.appId || owner.namespace !== contract.namespace) {
          throw new Error('An OPFS lease cannot be used outside its locked owner namespace.');
        }
        return this.getUnlocked(contract, reference);
      },
      collectUnreferenced: (owner: AppStorageContract, hashes: readonly string[], approve: (preview: AssetCollectionPreview) => boolean | Promise<boolean>) => {
        if (owner.appId !== contract.appId || owner.namespace !== contract.namespace) {
          throw new Error('An OPFS lease cannot collect assets outside its locked owner namespace.');
        }
        return this.collectUnreferencedUnlocked(contract, hashes, approve, lockHeld);
      },
    });
  }

  async withExclusive<T>(
    contract: AppStorageContract,
    action: (lease: BinaryAssetLease) => Promise<T>,
  ): Promise<T> {
    validateStorageContract(contract);
    const locks = this.lockManager;
    if (!locks?.request) {
      return action(this.lease(contract, false));
    }
    return locks.request(this.lockName(contract), { mode: 'exclusive' }, () => action(this.lease(contract, true)));
  }

  private async namespaceDirectory(contract: AppStorageContract, create: boolean): Promise<OpfsDirectory> {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) throw new Error('Web Crypto SHA-256 is required to resolve the OPFS namespace.');
    const namespaceBytes = new TextEncoder().encode(contract.namespace);
    const namespaceDigest = await subtle.digest('SHA-256', namespaceBytes);
    const namespaceFolder = Array.from(new Uint8Array(namespaceDigest), byte => byte.toString(16).padStart(2, '0')).join('');
    const root = await this.rootProvider();
    const appRoot = await root.getDirectoryHandle('curioid-v2-assets', { create });
    const ownerRoot = await appRoot.getDirectoryHandle(contract.appId, { create });
    return ownerRoot.getDirectoryHandle(namespaceFolder, { create });
  }

  async put(contract: AppStorageContract, id: string, blob: Blob): Promise<StoredAssetReference> {
    return this.withExclusive(contract, lease => lease.put(contract, id, blob));
  }

  private async putUnlocked(contract: AppStorageContract, id: string, blob: Blob): Promise<StoredAssetReference> {
    validateStorageContract(contract);
    validateRecordId(id);
    if (!(blob instanceof Blob)) throw new TypeError('A project asset must be supplied as a Blob or File.');
    const digest = await sha256(blob);
    const directory = await this.namespaceDirectory(contract, true);
    const fileName = `${digest}.blob`;
    const existing = await directory.getFileHandle(fileName, { create: true });
    const current = await existing.getFile();
    if (current.size !== blob.size || await sha256(current) !== digest) {
      const writable = await existing.createWritable({ keepExistingData: false });
      try {
        await writable.write(blob);
        await writable.close();
      } catch (error) {
        try { await writable.abort(); } catch { /* best-effort cleanup */ }
        throw error;
      }
    }
    const verified = await existing.getFile();
    if (verified.size !== blob.size || await sha256(verified) !== digest) {
      throw new Error('The OPFS project asset failed its write verification.');
    }
    return Object.freeze({
      id,
      ownerAppId: contract.appId,
      namespace: contract.namespace,
      mimeType: blob.type || 'application/octet-stream',
      sizeBytes: blob.size,
      sha256: digest,
      storage: 'opfs',
      createdAt: new Date().toISOString(),
    });
  }

  async get(contract: AppStorageContract, reference: StoredAssetReference): Promise<Blob> {
    return this.withExclusive(contract, lease => lease.get(contract, reference));
  }

  private async getUnlocked(contract: AppStorageContract, reference: StoredAssetReference): Promise<Blob> {
    assertAssetReference(reference, contract);
    const directory = await this.namespaceDirectory(contract, false);
    const file = await directory.getFileHandle(`${reference.sha256}.blob`);
    const blob = await file.getFile();
    if (blob.size !== reference.sizeBytes || await sha256(blob) !== reference.sha256) {
      throw new Error(`Project asset ${reference.id} failed its SHA-256 integrity check.`);
    }
    return blob.type === reference.mimeType ? blob : blob.slice(0, blob.size, reference.mimeType);
  }

  private async collectUnreferencedUnlocked(
    contract: AppStorageContract,
    referencedHashes: readonly string[],
    approve: (preview: AssetCollectionPreview) => boolean | Promise<boolean>,
    lockHeld: boolean,
  ): Promise<AssetCollectionResult> {
    if (!lockHeld) throw new Error('Unused asset cleanup is disabled because this browser does not support cross-tab Web Locks.');
    const referenced = new Set<string>();
    for (const hash of referencedHashes) {
      if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) {
        throw new TypeError('The referenced asset inventory contains an invalid SHA-256 value. Cleanup was cancelled.');
      }
      referenced.add(hash);
    }

    let directory: OpfsDirectory;
    try {
      directory = await this.namespaceDirectory(contract, false);
    } catch (error) {
      if (isNotFound(error)) {
        return {
          filesScanned: 0, unreferencedFiles: 0, bytesReclaimable: 0,
          invalidFilesPreserved: 0, filesRemoved: 0, bytesReclaimed: 0, cancelled: false,
        };
      }
      throw error;
    }

    const candidates: { name: string; sha256: string; sizeBytes: number }[] = [];
    let filesScanned = 0;
    let invalidFilesPreserved = 0;
    for await (const [name, handle] of directory.entries()) {
      if (handle.kind !== 'file') continue;
      const match = /^([a-f0-9]{64})\.blob$/.exec(name);
      if (!match) continue;
      filesScanned += 1;
      const hash = match[1];
      if (!hash || referenced.has(hash)) continue;
      try {
        const file = await (handle as FileSystemFileHandle).getFile();
        if (await sha256(file) !== hash) {
          invalidFilesPreserved += 1;
          continue;
        }
        candidates.push({ name, sha256: hash, sizeBytes: file.size });
      } catch {
        invalidFilesPreserved += 1;
      }
    }

    const preview: AssetCollectionPreview = Object.freeze({
      filesScanned,
      unreferencedFiles: candidates.length,
      bytesReclaimable: candidates.reduce((sum, item) => sum + item.sizeBytes, 0),
      invalidFilesPreserved,
    });
    if (!await approve(preview)) {
      return { ...preview, filesRemoved: 0, bytesReclaimed: 0, cancelled: true };
    }

    let filesRemoved = 0;
    let bytesReclaimed = 0;
    for (const candidate of candidates) {
      try {
        const handle = await directory.getFileHandle(candidate.name);
        const current = await handle.getFile();
        if (current.size !== candidate.sizeBytes || await sha256(current) !== candidate.sha256 ||
            referenced.has(candidate.sha256)) {
          invalidFilesPreserved += 1;
          continue;
        }
        await directory.removeEntry(candidate.name);
        filesRemoved += 1;
        bytesReclaimed += current.size;
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    }
    return {
      filesScanned,
      unreferencedFiles: candidates.length,
      bytesReclaimable: preview.bytesReclaimable,
      invalidFilesPreserved,
      filesRemoved,
      bytesReclaimed,
      cancelled: false,
    };
  }
}
