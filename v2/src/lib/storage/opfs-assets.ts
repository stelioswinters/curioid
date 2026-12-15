import type { AppStorageContract, StoredAssetReference } from './model.ts';
import { validateStorageContract, validateRecordId } from './model.ts';

type OpfsDirectory = FileSystemDirectoryHandle;
type OpfsRootProvider = () => Promise<OpfsDirectory>;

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

export interface BinaryAssetStore {
  readonly supported: boolean;
  put(contract: AppStorageContract, id: string, blob: Blob): Promise<StoredAssetReference>;
  get(contract: AppStorageContract, reference: StoredAssetReference): Promise<Blob>;
}

/**
 * Content-addressed OPFS storage. Files are immutable by SHA-256; replacing a
 * project points its new metadata at a new object instead of mutating the old
 * file in place. Unreferenced blobs are intentionally left for a later,
 * reference-counted garbage-collection phase.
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
    assertAssetReference(reference, contract);
    const directory = await this.namespaceDirectory(contract, false);
    const file = await directory.getFileHandle(`${reference.sha256}.blob`);
    const blob = await file.getFile();
    if (blob.size !== reference.sizeBytes || await sha256(blob) !== reference.sha256) {
      throw new Error(`Project asset ${reference.id} failed its SHA-256 integrity check.`);
    }
    return blob.type === reference.mimeType ? blob : blob.slice(0, blob.size, reference.mimeType);
  }
}
