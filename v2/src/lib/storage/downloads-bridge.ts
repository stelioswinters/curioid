export interface DownloadsEntry {
  readonly name: string;
  readonly kind: 'directory' | 'file';
  readonly size: number;
  readonly modified: number;
  readonly type?: string;
  readonly unavailable?: boolean;
}
export interface DownloadsStatus {
  readonly supported: boolean;
  readonly connected: boolean;
  readonly permission: string;
  readonly name?: string;
  readonly label: string;
}
export interface DownloadsBridge {
  readonly version?: string;
  supported(): boolean;
  status(): Promise<DownloadsStatus>;
  connect(): Promise<{ name: string; permission: 'granted' }>;
  reconnect(): Promise<{ name: string; permission: 'granted' }>;
  disconnect(): Promise<boolean>;
  list(path?: readonly string[]): Promise<{ path: string[]; items: DownloadsEntry[]; capped: boolean; directoryName: string }>;
  readFile(name: string, path?: readonly string[], userGesture?: boolean): Promise<File>;
  writeFile(blob: Blob, name: string, options?: { path?: readonly string[]; userGesture?: boolean; overwrite?: boolean }): Promise<{ name: string; size: number; path: string[] }>;
  removeFile(name: string, path?: readonly string[], expected?: { size?: number; modified?: number }): Promise<boolean>;
}

type Permission = 'granted' | 'denied' | 'prompt';
type DirectoryHandle = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: 'readwrite' }): Promise<Permission>;
  requestPermission(options: { mode: 'readwrite' }): Promise<Permission>;
  entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
};
type PickerWindow = Window & {
  showDirectoryPicker?: (options: { id: string; mode: 'readwrite'; startIn: 'downloads' }) => Promise<DirectoryHandle>;
};
type WritableFileHandle = FileSystemFileHandle & {
  createWritable(options?: { keepExistingData?: boolean }): Promise<{
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
};

const DATABASE = 'curioid-downloads-connection-v1';
const STORE = 'connections';
const MAX_ENTRIES = 800;
const MAX_FILE_BYTES = 512 * 1024 * 1024;
const ALLOWED_NAMES = new Set([
  'downloads','download','λήψεις','téléchargements','téléchargement','descargas','scaricati',
  'transferências','transferencias','nedlastinger','pobrane','загрузки','завантаження',
  'baixades','baixados','baixadas','stažené soubory','stazene soubory','stiahnuté súbory',
  'stiahnute subory','letöltések','letoltesek','hämtade filer','hamtade filer','overførsler',
  'overforsler','lataukset','ダウンロード','다운로드','下载','下載','indirilenler',
  'التنزيلات','הורדות','preuzimanja','преузимања','tải xuống','tai xuong','unduhan','डाउनलोड',
].map(value => value.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase()));

function validatePart(value: string): string {
  const part = String(value || '').trim();
  if (!part || part.length > 120 || part === '.' || part === '..' || /[\\/:\\u0000-\\u001f]/.test(part)) {
    throw new Error('Invalid folder or file name. Navigation is limited to the connected Downloads folder.');
  }
  return part;
}
function validatePath(path: readonly string[] = []): string[] {
  if (!Array.isArray(path) || path.length > 32) throw new Error('Downloads paths may contain at most 32 folders.');
  return path.map(validatePart);
}
function safeFileName(value: string): string {
  return String(value || 'CURIOID-FILE').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/[. ]+$/g, '').trim().slice(0, 180) || 'CURIOID-FILE';
}

interface SavedConnection {
  readonly id: 'downloads';
  readonly handle: DirectoryHandle;
  readonly name: string;
  readonly connectedAt: string;
}

export function createDownloadsBridge(): DownloadsBridge {
  let dbPromise: Promise<IDBDatabase> | null = null;
  let mutationChain: Promise<unknown> = Promise.resolve();
  const supported = () => Boolean(window.isSecureContext &&
    typeof (window as PickerWindow).showDirectoryPicker === 'function' &&
    window.indexedDB && navigator.locks && typeof navigator.locks.request === 'function');

  const openDb = (): Promise<IDBDatabase> => {
    if (!window.indexedDB) return Promise.reject(new Error('This browser cannot remember a Downloads connection.'));
    if (!dbPromise) {
      let opening: Promise<IDBDatabase>;
      opening = new Promise((resolve, reject) => {
        let settled = false;
        const fail = (error: unknown) => {
          if (!settled) { settled = true; reject(error instanceof Error ? error : new Error(String(error))); }
        };
        let request: IDBOpenDBRequest;
        try { request = window.indexedDB.open(DATABASE, 1); }
        catch (error) { fail(error); return; }
        request.onupgradeneeded = () => {
          try {
            if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'id' });
          } catch (error) { try { request.transaction?.abort(); } catch { /* no-op */ } fail(error); }
        };
        request.onsuccess = () => {
          const db = request.result;
          if (settled) { db.close(); return; }
          settled = true;
          db.onversionchange = () => { db.close(); if (dbPromise === opening) dbPromise = null; };
          resolve(db);
        };
        request.onerror = () => fail(request.error || new Error('Downloads connection storage failed.'));
        request.onblocked = () => fail(new Error('Downloads connection storage is busy in another CURIOID tab.'));
      });
      dbPromise = opening;
      opening.catch(() => { if (dbPromise === opening) dbPromise = null; });
    }
    return dbPromise;
  };

  async function connection(action: 'get' | 'put' | 'delete', value?: SavedConnection): Promise<SavedConnection | undefined> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction, request: IDBRequest;
      try {
        tx = db.transaction(STORE, action === 'put' || action === 'delete' ? 'readwrite' : 'readonly');
        const store = tx.objectStore(STORE);
        request = action === 'get' ? store.get('downloads') : action === 'put' ? store.put(value as SavedConnection) : store.delete('downloads');
      } catch (error) { reject(error); return; }
      let result: SavedConnection | undefined;
      request.onsuccess = () => { result = request.result as SavedConnection | undefined; };
      request.onerror = () => reject(request.error || new Error('Downloads connection request failed.'));
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('Downloads connection transaction failed.'));
      tx.onabort = () => reject(tx.error || new Error('Downloads connection transaction was aborted.'));
    });
  }

  async function getHandle(): Promise<DirectoryHandle | null> {
    try { return (await connection('get'))?.handle || null; }
    catch (error) { throw new Error('Could not read the saved Downloads connection: ' + String(error)); }
  }
  async function permitted(handle: DirectoryHandle | null, ask = false): Promise<DirectoryHandle> {
    if (!handle) throw new Error('Connect your Downloads folder first.');
    let state: Permission = await handle.queryPermission({ mode: 'readwrite' });
    if (state !== 'granted' && ask) state = await handle.requestPermission({ mode: 'readwrite' });
    if (state !== 'granted') throw new Error('Downloads access needs your approval. Press Reconnect and approve access in the browser.');
    return handle;
  }
  async function directory(handle: DirectoryHandle, path: readonly string[] = []): Promise<DirectoryHandle> {
    let current = handle;
    for (const part of validatePath(path)) current = await current.getDirectoryHandle(part, { create: false }) as DirectoryHandle;
    return current;
  }
  function queueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const run = () => {
      if (!navigator.locks?.request) throw new Error('Safe Downloads writes require browser cross-tab locking. Use Choose PC files or browser downloads instead.');
      return navigator.locks.request('curioid-downloads-folder-write-v1', { mode: 'exclusive' }, operation);
    };
    const result = mutationChain.then(run) as Promise<T>;
    mutationChain = result.catch(() => undefined);
    return result;
  }

  return {
    version: '2.1.0',
    supported,
    async status() {
      if (!supported()) return { supported: false, connected: false, permission: 'unsupported', label: 'Folder connection requires a supported browser on HTTPS.' };
      const handle = await getHandle();
      if (!handle) return { supported: true, connected: false, permission: 'disconnected', label: 'No Downloads folder connected.' };
      let state: Permission = 'prompt';
      try { state = await handle.queryPermission({ mode: 'readwrite' }); } catch { /* remain prompt */ }
      return { supported: true, connected: state === 'granted', permission: state, name: handle.name,
        label: state === 'granted' ? 'Downloads connected' : 'Downloads connection saved; permission needs approval.' };
    },
    async connect() {
      if (!supported()) throw new Error('Folder connection requires a supported Chromium browser on HTTPS. You can still choose files and use browser downloads.');
      const picker = (window as PickerWindow).showDirectoryPicker;
      if (!picker) throw new Error('The browser folder picker is unavailable.');
      const handle = await picker({ id: 'curioid-downloads-folder', mode: 'readwrite', startIn: 'downloads' });
      const folderName = String(handle?.name || '').normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase();
      if (!ALLOWED_NAMES.has(folderName)) throw new Error('Please choose the actual Downloads folder. CURIOID did not save the selected folder.');
      const granted = await permitted(handle, true);
      await connection('put', { id: 'downloads', handle: granted, name: granted.name, connectedAt: new Date().toISOString() });
      return { name: granted.name, permission: 'granted' };
    },
    async reconnect() {
      const handle = await getHandle();
      if (!handle) return this.connect();
      const granted = await permitted(handle, true);
      await connection('put', { id: 'downloads', handle: granted, name: granted.name, connectedAt: new Date().toISOString() });
      return { name: granted.name, permission: 'granted' };
    },
    async disconnect() { await connection('delete'); return true; },
    async list(path = []) {
      const safePath = validatePath(path);
      const handle = await permitted(await getHandle());
      const current = await directory(handle, safePath);
      const items: DownloadsEntry[] = [];
      for await (const [name, entry] of current.entries()) {
        if (items.length >= MAX_ENTRIES) break;
        if (!name || name.startsWith('.')) continue;
        if (entry.kind === 'directory') items.push({ name, kind: 'directory', size: 0, modified: 0 });
        else {
          try {
            const file = await (entry as FileSystemFileHandle).getFile();
            items.push({ name, kind: 'file', size: file.size, modified: file.lastModified || 0, type: file.type || 'application/octet-stream' });
          } catch { items.push({ name, kind: 'file', size: 0, modified: 0, type: 'application/octet-stream', unavailable: true }); }
        }
      }
      items.sort((a, b) => a.kind === b.kind
        ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) : a.kind === 'directory' ? -1 : 1);
      return { path: [...safePath], items, capped: items.length >= MAX_ENTRIES, directoryName: current.name || handle.name };
    },
    async readFile(name, path = [], userGesture = false) {
      if (!userGesture) throw new Error('Reading a PC Downloads file requires a direct user action in the Downloads Room.');
      const handle = await permitted(await getHandle());
      return (await directory(handle, validatePath(path))).getFileHandle(validatePart(name), { create: false }).then(file => file.getFile());
    },
    writeFile(blob, name, options = {}) {
      const safePath = validatePath(options.path || []);
      return queueMutation(async () => {
        if (options.userGesture !== true) throw new Error('Writing to PC Downloads requires a direct user action in CURIOID.');
        if (!(blob instanceof Blob)) throw new TypeError('Only files and blobs can be copied into Downloads.');
        if (blob.size > MAX_FILE_BYTES) throw new Error('Files larger than 512 MB are not copied by CURIOID.');
        const handle = await permitted(await getHandle());
        const current = await directory(handle, safePath);
        let target = safeFileName(name);
        if (!options.overwrite) {
          const dot = target.lastIndexOf('.');
          const base = dot > 0 ? target.slice(0, dot) : target;
          const ext = dot > 0 ? target.slice(dot) : '';
          let suffix = 1;
          while (true) {
            let occupied = false;
            try { await current.getFileHandle(target, { create: false }); occupied = true; }
            catch (error) {
              if ((error as DOMException).name === 'TypeMismatchError') occupied = true;
              else if ((error as DOMException).name === 'NotFoundError') {
                try { await current.getDirectoryHandle(target, { create: false }); occupied = true; }
                catch (nested) { if ((nested as DOMException).name !== 'NotFoundError') throw nested; }
              } else throw error;
            }
            if (!occupied) break;
            if (suffix > 10000) throw new Error('Too many files share this name. Choose a different filename.');
            target = base + ' (' + suffix++ + ')' + ext;
          }
        }
        const file = await current.getFileHandle(target, { create: true }) as WritableFileHandle;
        const writer = await file.createWritable({ keepExistingData: false });
        try { await writer.write(blob); await writer.close(); }
        catch (error) { try { await writer.abort(); } catch { /* best-effort abort */ } throw error; }
        return { name: target, size: blob.size, path: [...safePath] };
      });
    },
    removeFile(name, path = [], expected = {}) {
      const safePath = validatePath(path), safeName = validatePart(name);
      const expectedSize = Number.isFinite(Number(expected.size)) ? Number(expected.size) : null;
      const expectedModified = Number.isFinite(Number(expected.modified)) && Number(expected.modified) > 0 ? Number(expected.modified) : null;
      return queueMutation(async () => {
        const handle = await permitted(await getHandle());
        const current = await directory(handle, safePath);
        const fileHandle = await current.getFileHandle(safeName, { create: false });
        const before = await fileHandle.getFile();
        if ((expectedSize !== null && before.size !== expectedSize) ||
            (expectedModified !== null && before.lastModified !== expectedModified)) {
          throw new Error('This file changed after it was selected. Refresh the Downloads list before deleting it.');
        }
        if (!window.confirm('Delete ' + safeName + ' from your connected Downloads folder? This permanently changes the PC folder.')) return false;
        const after = await fileHandle.getFile();
        if (after.size !== before.size || after.lastModified !== before.lastModified) throw new Error('The file changed during confirmation. Nothing was deleted; refresh and try again.');
        await current.removeEntry(safeName, { recursive: false });
        return true;
      });
    },
  };
}

export function getDownloadsBridge(): DownloadsBridge {
  const host = window as Window & { curioidDownloads?: DownloadsBridge };
  const existing = host.curioidDownloads;
  const bridge = existing && typeof existing.status === 'function' && typeof existing.writeFile === 'function'
    ? existing : createDownloadsBridge();
  host.curioidDownloads = bridge;
  return bridge;
}
