import {
  inspectLegacyValuePortability,
  listLegacyDatabasePrimaryKeys,
  readLegacyDatabaseRecords,
  type EnumeratingIdbFactory,
  type LegacyRecordValue,
} from '../lib/storage/legacy-readers.ts';

const DATABASE = 'Doors98_C_Memory';
const ITEMS_STORE = 'items';
const JOURNAL_STORE = 'restoreJournal';
const JOURNAL_ID = 'active';
const MAX_ITEMS = 2000;
const MAX_BATCH = 50;
const MAX_FILE_BYTES = 250 * 1024 * 1024;
const MAX_TEXT_BYTES = 32 * 1024 * 1024;
const MAX_TOTAL_BYTES = 512 * 1024 * 1024;
const LEGACY_FINGERPRINT_CHUNK_BYTES = 4 * 1024 * 1024;

export interface LegacyKeyImportMetadata {
  readonly id: string;
  readonly roomId: string;
  readonly returned: boolean;
}
export interface LegacyMigrationSummary {
  readonly discovered: number;
  readonly eligible: number;
  readonly excluded: number;
  readonly totalBytes: number;
}
export interface Doors98LegacyMigration {
  inspect(): Promise<LegacyMigrationSummary>;
  dispose(): void;
}
type ImportLegacyKeys = (
  files: readonly File[],
  metadata: readonly LegacyKeyImportMetadata[],
) => Promise<boolean>;

interface LegacyCandidate {
  readonly key: string | number;
  readonly name: string;
  readonly size: number;
  readonly mimeType: string;
  readonly roomId: string;
  readonly returned: boolean;
  readonly sourceFolder: string;
  readonly sourceFingerprint: string;
}

const FOLDER_ROOMS: Readonly<Record<string, string>> = Object.freeze({
  Documents: 'workshop',
  Desktop: 'reception',
  Pictures: 'image-studio',
  System: 'service',
});

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
function isUserCreated(value: Record<string, unknown>): boolean {
  if (value.userCreated === true || value.source === 'Downloads/Doors98' ||
      value.source === 'Browser Vault/Doors98') return true;
  const id = String(value.id || '');
  return id.startsWith('key-') || id.startsWith('receipt-');
}
function cleanName(value: unknown): string {
  return String(value || 'UNTITLED.KEY')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100) || 'UNTITLED.KEY';
}
function recordBlob(value: Record<string, unknown>): Blob | null {
  const blob = value.blob;
  if (typeof Blob !== 'undefined' && blob instanceof Blob) return blob;
  if (typeof value.content === 'string') {
    const mime = typeof value.mime === 'string' ? value.mime : 'text/plain;charset=utf-8';
    return new Blob([value.content], { type: mime });
  }
  if (blob instanceof ArrayBuffer) return new Blob([blob], { type: String(value.mime || 'application/octet-stream') });
  if (ArrayBuffer.isView(blob)) {
    const bytes = new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength);
    const ownedBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(ownedBuffer).set(bytes);
    return new Blob([ownedBuffer], { type: String(value.mime || 'application/octet-stream') });
  }
  return null;
}
function mimeFor(value: Record<string, unknown>, blob: Blob): string {
  if (typeof value.mime === 'string' && value.mime.length <= 160 && value.mime) return value.mime;
  if (blob.type) return blob.type;
  if (typeof value.content === 'string') return 'text/plain;charset=utf-8';
  return 'application/octet-stream';
}
function roomFor(value: Record<string, unknown>): string {
  const sourceRoom = typeof value.room === 'string' ? value.room : '';
  if (/^[a-z0-9][a-z0-9-]{0,40}$/.test(sourceRoom) &&
      ['reception', 'workshop', 'records', 'image-studio', 'observatory', 'signals', 'arcade', 'service', 'annex', 'unnumbered'].includes(sourceRoom)) {
    return sourceRoom;
  }
  const folder = typeof value.folder === 'string' ? value.folder : '';
  return FOLDER_ROOMS[folder] || 'records';
}
function wasReturned(value: Record<string, unknown>): boolean {
  return value._state === 'returned' || typeof value.deletedAt === 'string';
}
function assertRestoreJournalClear(records: readonly LegacyRecordValue[]): void {
  if (records.some(record => record.storeName === JOURNAL_STORE && record.found)) {
    throw new Error('Legacy Doors98 has an unfinished restore journal. Open the original Doors98 desktop and let recovery complete before importing. No source data was changed.');
  }
}
async function inspectJournal(factory: EnumeratingIdbFactory): Promise<void> {
  const result = await readLegacyDatabaseRecords(factory, DATABASE, [
    { storeName: JOURNAL_STORE, keys: [JOURNAL_ID] },
  ]);
  assertRestoreJournalClear(result.records);
}
function legacyKeyIdentity(key: string | number): string {
  return `${typeof key}:${String(key)}`;
}
async function digestSourceKey(key: string | number): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto is required to create stable, duplicate-safe legacy Key IDs.');
  const bytes = new TextEncoder().encode(DATABASE + '\u0000' + ITEMS_STORE + '\u0000' + typeof key + ':' + String(key));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return 'key-' + Array.from(new Uint8Array(digest)).slice(0, 16).map(byte => byte.toString(16).padStart(2, '0')).join('');
}
async function readRecords(
  factory: EnumeratingIdbFactory,
  keys: readonly (string | number)[],
): Promise<LegacyRecordValue[]> {
  const results: LegacyRecordValue[] = [];
  for (let offset = 0; offset < keys.length; offset += 500) {
    const chunk = keys.slice(offset, offset + 500);
    const snapshot = await readLegacyDatabaseRecords(factory, DATABASE, [
      { storeName: ITEMS_STORE, keys: chunk },
    ]);
    results.push(...snapshot.records);
  }
  return results;
}

/**
 * Fingerprints a legacy Blob in bounded 4 MiB chunks. The final digest covers
 * the byte length, chunk size and ordered chunk digests, avoiding a full-file
 * ArrayBuffer allocation for large legacy Keys.
 */
async function fingerprintLegacyBlob(blob: Blob): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto SHA-256 is required to verify the legacy source snapshot.');
  const chunkDigests: Uint8Array[] = [];
  for (let offset = 0; offset < blob.size; offset += LEGACY_FINGERPRINT_CHUNK_BYTES) {
    const chunk = await blob.slice(offset, offset + LEGACY_FINGERPRINT_CHUNK_BYTES).arrayBuffer();
    chunkDigests.push(new Uint8Array(await subtle.digest('SHA-256', chunk)));
  }
  const manifest = new Uint8Array(8 + chunkDigests.length * 32);
  const view = new DataView(manifest.buffer);
  view.setUint32(0, blob.size, false);
  view.setUint32(4, LEGACY_FINGERPRINT_CHUNK_BYTES, false);
  chunkDigests.forEach((digest, index) => manifest.set(digest, 8 + index * 32));
  const result = new Uint8Array(await subtle.digest('SHA-256', manifest));
  return Array.from(result, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function toCandidate(record: LegacyRecordValue): Promise<LegacyCandidate | null> {
  if (!record.found || !isPlainRecord(record.value)) return null;
  const value = record.value;
  if (!isUserCreated(value)) return null;
  const inspected = inspectLegacyValuePortability(value);
  if (!inspected.portable || inspected.truncated || inspected.fileSystemHandles.length) return null;
  const blob = recordBlob(value);
  if (!blob || blob.size > MAX_FILE_BYTES) return null;
  const name = cleanName(value.name);
  const mimeType = mimeFor(value, blob);
  if (/^text\//i.test(mimeType) && blob.size > MAX_TEXT_BYTES) return null;
  const declaredSize = value.size;
  if (declaredSize !== undefined &&
      (!Number.isSafeInteger(declaredSize) || Number(declaredSize) < 0 || Number(declaredSize) !== blob.size)) return null;
  return {
    key: record.key,
    name,
    size: blob.size,
    mimeType,
    roomId: roomFor(value),
    returned: wasReturned(value),
    sourceFolder: typeof value.folder === 'string' ? value.folder.slice(0, 40) : 'C:',
    sourceFingerprint: await fingerprintLegacyBlob(blob),
  };
}
async function toFile(record: LegacyRecordValue): Promise<File> {
  if (!record.found || !isPlainRecord(record.value)) throw new Error('A selected legacy Key no longer exists. Inspect C: again.');
  const value = record.value;
  const inspected = inspectLegacyValuePortability(value);
  if (!inspected.portable || inspected.truncated || inspected.fileSystemHandles.length) {
    throw new Error('A selected legacy Key contains a browser-bound folder capability or an incompletely inspected value. It was not imported.');
  }
  const blob = recordBlob(value);
  if (!blob || blob.size > MAX_FILE_BYTES) throw new Error('A selected legacy Key has no accessible original bytes or exceeds the 250 MiB per-file limit.');
  const name = cleanName(value.name);
  const mimeType = mimeFor(value, blob);
  if (/^text\//i.test(mimeType) && blob.size > MAX_TEXT_BYTES) throw new Error('A selected text Key exceeds the 32 MiB text limit.');
  if (value.size !== undefined &&
      (!Number.isSafeInteger(value.size) || Number(value.size) !== blob.size)) {
    throw new Error('A selected legacy Key has a size mismatch. Refresh the source list; no substitute file was created.');
  }
  return new File([blob], name, { type: mimeType, lastModified: Date.now() });
}

export function createDoors98LegacyMigration(
  root: HTMLElement,
  importKeys: ImportLegacyKeys,
): Doors98LegacyMigration {
  const panel = root.querySelector<HTMLElement>('[data-doors98-legacy-migration]');
  const inspectButton = root.querySelector<HTMLButtonElement>('[data-legacy-inspect]');
  const importButton = root.querySelector<HTMLButtonElement>('[data-legacy-import]');
  const selectAll = root.querySelector<HTMLInputElement>('[data-legacy-select-all]');
  const status = root.querySelector<HTMLElement>('[data-legacy-status]');
  const list = root.querySelector<HTMLElement>('[data-legacy-list]');
  if (!panel || !inspectButton || !importButton || !selectAll || !status || !list) {
    throw new Error('Doors98 legacy migration controls are missing.');
  }

  let candidates: LegacyCandidate[] = [];
  let busy = false;
  let disposed = false;

  const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
    status.textContent = message;
    status.dataset.tone = tone;
  };
  const selectedKeys = (): (string | number)[] => Array.from(
    list.querySelectorAll<HTMLInputElement>('input[data-legacy-key]'),
  ).filter(input => input.checked).map(input => {
    const kind = input.dataset.keyType === 'number' ? 'number' : 'string';
    return kind === 'number' ? Number(input.dataset.legacyKey) : String(input.dataset.legacyKey || '');
  });
  const updateSelectionControls = () => {
    const selectedCount = selectedKeys().length;
    importButton.disabled = busy || selectedCount === 0;
    selectAll.disabled = busy || candidates.length === 0;
    selectAll.checked = candidates.length > 0 && selectedCount === candidates.length;
    selectAll.indeterminate = selectedCount > 0 && selectedCount < candidates.length;
  };
  const setBusy = (value: boolean) => {
    busy = value;
    inspectButton.disabled = busy;
    updateSelectionControls();
  };
  const render = () => {
    list.replaceChildren();
    if (!candidates.length) {
      const empty = document.createElement('p');
      empty.className = 'd98-legacy-empty';
      empty.textContent = 'No eligible user-created legacy Keys were found. System defaults and browser-bound folder handles are not imported.';
      list.append(empty);
    }
    for (const candidate of candidates) {
      const label = document.createElement('label');
      label.className = 'd98-legacy-row';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.legacyKey = String(candidate.key);
      checkbox.dataset.keyType = typeof candidate.key;
      checkbox.addEventListener('change', () => setBusy(false));
      const copy = document.createElement('span');
      copy.className = 'd98-legacy-row-copy';
      const name = document.createElement('strong');
      name.textContent = candidate.name;
      const meta = document.createElement('small');
      meta.textContent = [
        candidate.returned ? 'KEY RETURN' : 'ACTIVE',
        candidate.sourceFolder,
        candidate.size.toLocaleString() + ' bytes',
      ].join(' / ');
      copy.append(name, meta);
      label.append(checkbox, copy);
      list.append(label);
    }
    setBusy(false);
  };
  const inspect = async (): Promise<LegacyMigrationSummary> => {
    if (busy || disposed) return { discovered: 0, eligible: 0, excluded: 0, totalBytes: 0 };
    setBusy(true);
    candidates = [];
    list.replaceChildren();
    try {
      if (!window.indexedDB || typeof (window.indexedDB as unknown as EnumeratingIdbFactory).databases !== 'function') {
        throw new Error('This browser cannot safely verify whether legacy C: exists. Use the original Doors98 export or a browser that supports read-only database inventory.');
      }
      const factory = window.indexedDB as unknown as EnumeratingIdbFactory;
      await inspectJournal(factory);
      const keys = await listLegacyDatabasePrimaryKeys(factory, DATABASE, ITEMS_STORE, MAX_ITEMS);
      const records = await readRecords(factory, keys);
      let excluded = 0;
      const found: LegacyCandidate[] = [];
      let totalBytes = 0;
      for (const record of records) {
        const candidate = await toCandidate(record);
        if (!candidate) { excluded += 1; continue; }
        totalBytes += candidate.size;
        if (!Number.isSafeInteger(totalBytes) || totalBytes > MAX_TOTAL_BYTES) {
          throw new Error('Legacy C: exceeds the 512 MiB inspection limit. Import smaller, owner-selected batches after the source inventory is reduced.');
        }
        found.push(candidate);
      }
      if (disposed) return { discovered: keys.length, eligible: 0, excluded, totalBytes: 0 };
      candidates = found;
      render();
      setStatus(
        `READ-ONLY PREFLIGHT COMPLETE / ${keys.length} SOURCE RECORDS / ${found.length} ELIGIBLE USER KEYS / ${excluded} EXCLUDED / ${totalBytes.toLocaleString()} BYTES. SOURCE RECORDS WERE NOT CHANGED.`,
        'good',
      );
      return { discovered: keys.length, eligible: found.length, excluded, totalBytes };
    } catch (error) {
      candidates = [];
      render();
      setStatus('LEGACY C: PREFLIGHT STOPPED / ' + String(error).slice(0, 220), 'bad');
      throw error;
    } finally {
      setBusy(false);
    }
  };

  const onSelectAll = () => {
    const checked = selectAll.checked;
    list.querySelectorAll<HTMLInputElement>('input[data-legacy-key]').forEach(input => { input.checked = checked; });
    setBusy(false);
  };
  const onListChange = (event: Event) => {
    if (event.target instanceof HTMLInputElement && event.target.matches('input[data-legacy-key]')) {
      const all = Array.from(list.querySelectorAll<HTMLInputElement>('input[data-legacy-key]'));
      selectAll.checked = all.length > 0 && all.every(input => input.checked);
      setBusy(false);
    }
  };
  const onInspect = () => { void inspect().catch(() => undefined); };
  const onImport = async () => {
    if (busy || disposed) return;
    const keys = selectedKeys();
    if (!keys.length) return;
    if (keys.length > MAX_BATCH) {
      setStatus('SELECT NO MORE THAN 50 LEGACY KEYS PER IMPORT / SOURCE WAS NOT CHANGED.', 'bad');
      return;
    }
    if (!window.indexedDB || typeof (window.indexedDB as unknown as EnumeratingIdbFactory).databases !== 'function') {
      setStatus('LEGACY C: COULD NOT BE VERIFIED / NO IMPORT ATTEMPTED.', 'bad');
      return;
    }
    if (!window.confirm(
      `Copy ${keys.length} selected legacy C: Key(s) into the new 2.1 Key Ring?\\n\\nThe original Doors98_C_Memory records will remain untouched. Existing keys are never overwritten. Browser folder permissions and restore journals are excluded.`,
    )) return;

    setBusy(true);
    try {
      const factory = window.indexedDB as unknown as EnumeratingIdbFactory;
      await inspectJournal(factory);
      const exactRecords = await readRecords(factory, keys);
      // IndexedDB string and numeric primary keys are distinct. Preserve the
      // key type when matching the bounded read-back snapshot.
      const byKey = new Map(exactRecords.map(record => [legacyKeyIdentity(record.key), record]));
      const preflightByKey = new Map(candidates.map(candidate => [legacyKeyIdentity(candidate.key), candidate]));
      const files: File[] = [];
      const metadata: LegacyKeyImportMetadata[] = [];
      let totalBytes = 0;
      for (const key of keys) {
        const identity = legacyKeyIdentity(key);
        const record = byKey.get(identity);
        const expected = preflightByKey.get(identity);
        if (!record?.found || !isPlainRecord(record.value) || !isUserCreated(record.value)) {
          throw new Error('A selected legacy source record disappeared or is no longer user-owned. Refresh the preflight list; no records were imported.');
        }
        if (!expected) {
          throw new Error('A selected legacy source record is missing its read-only preflight snapshot. Refresh the list; no records were imported.');
        }
        const current = await toCandidate(record);
        if (!current ||
            current.sourceFingerprint !== expected.sourceFingerprint ||
            current.name !== expected.name ||
            current.size !== expected.size ||
            current.mimeType !== expected.mimeType ||
            current.roomId !== expected.roomId ||
            current.returned !== expected.returned ||
            current.sourceFolder !== expected.sourceFolder) {
          throw new Error('A selected legacy source record changed since the read-only preflight. Refresh the list; no records were imported.');
        }
        const file = await toFile(record);
        totalBytes += file.size;
        if (!Number.isSafeInteger(totalBytes) || totalBytes > MAX_TOTAL_BYTES) {
          throw new Error('The selected legacy batch exceeds the 512 MiB safety limit. No source data was changed.');
        }
        metadata.push({
          id: await digestSourceKey(key),
          roomId: expected.roomId,
          returned: expected.returned,
        });
        files.push(file);
      }
      if (disposed) return;
      if (!await importKeys(files, metadata)) {
        throw new Error('The new Key Ring did not confirm the entire import. The legacy source remains unchanged; inspect the Key Ring status before retrying.');
      }
      setBusy(false);
      await inspect();
      setStatus('RECONCILED ' + files.length + ' SELECTED LEGACY KEY(S) / ALREADY-IMPORTED KEYS ARE SKIPPED / ORIGINAL C: RECORDS LEFT UNCHANGED.', 'good');
    } catch (error) {
      setStatus('LEGACY IMPORT STOPPED / ' + String(error).slice(0, 220) + ' / SOURCE RECORDS WERE NOT CHANGED.', 'bad');
    } finally {
      setBusy(false);
    }
  };

  inspectButton.addEventListener('click', onInspect);
  importButton.addEventListener('click', onImport);
  selectAll.addEventListener('input', onSelectAll);
  selectAll.addEventListener('change', onSelectAll);
  list.addEventListener('input', onListChange);
  list.addEventListener('change', onListChange);
  setStatus('LEGACY C: IS NOT OPENED AUTOMATICALLY. Select Inspect to run a read-only preflight.');
  setBusy(false);

  return {
    inspect,
    dispose() {
      disposed = true;
      inspectButton.removeEventListener('click', onInspect);
      importButton.removeEventListener('click', onImport);
      selectAll.removeEventListener('input', onSelectAll);
      selectAll.removeEventListener('change', onSelectAll);
      list.removeEventListener('input', onListChange);
      list.removeEventListener('change', onListChange);
      list.replaceChildren();
    },
  };
}
