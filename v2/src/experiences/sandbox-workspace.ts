import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';

const DEFAULT_TITLE = 'A room with a window';
const DEFAULT_HTML = '<main class="card"><p class="eyebrow">SANDBOX / 01</p><h1>A room with a window</h1><p>Change the HTML and CSS, then render a fresh preview.</p><button type="button">Example control</button></main>';
const DEFAULT_CSS = 'body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 2rem; background: #e7e5d8; color: #23352e; font: 16px Georgia, serif; }\n.card { width: min(100%, 34rem); box-sizing: border-box; padding: 2.5rem; background: #f8f6ec; border: 1px solid #aeb8a9; box-shadow: 9px 9px 0 #c5c6b7; }\nh1 { margin: .4rem 0 1rem; font-size: clamp(2rem, 7vw, 4rem); line-height: 1; }\n.eyebrow { color: #627766; font: 700 10px/1.2 system-ui; letter-spacing: .18em; }\nbutton { margin-top: 1rem; padding: .8rem 1rem; border: 1px solid #42594a; background: #42594a; color: white; font: 700 12px system-ui; }';

export const SANDBOX_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'sandbox-os',
  title: 'Sandbox',
  summary: 'A focused HTML and CSS builder hosted inside Doors98, with isolated previews and its own saved workspace.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'creative-workspaces',
  entry: 'sandbox-workspace',
  routeAliases: ['sandbox-os', 'original.html#curioid=sandbox-os'],
  capabilities: ['storage', 'files'] as const,
  presentations: ['doors98-hosted'] as const,
  parentId: 'dead-interface',
  storage: {
    owner: 'sandbox-os',
    namespace: 'sandbox-os/workspaces',
    schemaVersion: 1,
    migrationIds: ['curioid-user-worlds-v1-read-only', 'curioid-os-studio-drafts-v1-read-only'],
  },
  nestedModeIds: [],
});

interface SandboxDocument {
  readonly title: string;
  readonly html: string;
  readonly css: string;
}

const MAX_TITLE = 80;
const MAX_HTML = 100_000;
const MAX_CSS = 100_000;

function parseDocument(value: unknown): SandboxDocument | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.title !== 'string' || typeof record.html !== 'string' || typeof record.css !== 'string') return null;
  if (record.title.length > MAX_TITLE || record.html.length > MAX_HTML || record.css.length > MAX_CSS) return null;
  return { title: record.title, html: record.html, css: record.css };
}

function makeDocumentId(): string {
  return `workspace-${globalThis.crypto.randomUUID()}`;
}

export function createSandboxWorkspaceModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const titleInput = root.querySelector<HTMLInputElement>('[data-sandbox-title]');
      const htmlInput = root.querySelector<HTMLTextAreaElement>('[data-sandbox-html]');
      const cssInput = root.querySelector<HTMLTextAreaElement>('[data-sandbox-css]');
      const documentSelect = root.querySelector<HTMLSelectElement>('[data-sandbox-documents]');
      const preview = root.querySelector<HTMLIFrameElement>('[data-sandbox-preview]');
      const status = root.querySelector<HTMLElement>('[data-sandbox-status]');
      const saveButton = root.querySelector<HTMLButtonElement>('[data-sandbox-save]');
      const renderButton = root.querySelector<HTMLButtonElement>('[data-sandbox-render]');
      const newButton = root.querySelector<HTMLButtonElement>('[data-sandbox-new]');
      const exportButton = root.querySelector<HTMLButtonElement>('[data-sandbox-export]');
      const importButton = root.querySelector<HTMLButtonElement>('[data-sandbox-import]');
      const importInput = root.querySelector<HTMLInputElement>('[data-sandbox-import-file]');
      if (!titleInput || !htmlInput || !cssInput || !documentSelect || !preview || !status || !saveButton || !renderButton || !newButton || !exportButton || !importButton || !importInput) {
        throw new Error('Sandbox workspace is missing a required control.');
      }

      let activeId = 'workspace-starter';
      let dirty = false;
      let paused = false;
      let disposed = false;
      let writeQueue = Promise.resolve();
      const objectUrls = new Set<string>();

      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      const currentDocument = (): SandboxDocument => ({
        title: titleInput.value.trim().slice(0, MAX_TITLE) || 'Untitled workspace',
        html: htmlInput.value,
        css: cssInput.value,
      });
      const markDirty = () => {
        dirty = true;
        root.dataset.dirty = 'true';
        setStatus('UNSAVED CHANGES / SAVE TO SANDBOX');
      };
      const renderPreview = () => {
        const document = currentDocument();
        const safeCss = document.css.replace(/<\/style/gi, '\\3C /style');
        const policy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
        preview.setAttribute('sandbox', '');
        preview.srcdoc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>${safeCss}</style></head><body>${document.html}</body></html>`;
        setStatus('PREVIEW UPDATED / OPAQUE ORIGIN / SCRIPTS AND NETWORK BLOCKED', 'good');
      };
      const refreshDocuments = async (selectId = activeId) => {
        const records = (await storage.list())
          .filter(record => record.id.startsWith('workspace-'))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        documentSelect.replaceChildren();
        for (const record of records) {
          const document = parseDocument(record.payload);
          if (!document) continue;
          const option = document.createElement('option');
          option.value = record.id;
          option.textContent = document.title || 'Untitled workspace';
          documentSelect.append(option);
        }
        if (!records.some(record => record.id === selectId && parseDocument(record.payload))) {
          const first = records.find(record => parseDocument(record.payload));
          if (first) selectId = first.id;
        }
        if (selectId && ![...documentSelect.options].some(option => option.value === selectId)) {
          const unsaved = document.createElement('option');
          unsaved.value = selectId;
          unsaved.textContent = `${titleInput.value || 'Untitled workspace'} (unsaved)`;
          documentSelect.prepend(unsaved);
        }
        if (selectId) documentSelect.value = selectId;
        return records;
      };
      const loadDocument = async (id: string) => {
        const value = await storage.get(id);
        const document = parseDocument(value);
        if (!document) {
          setStatus('THAT SANDBOX DOCUMENT COULD NOT BE OPENED.', 'bad');
          return;
        }
        activeId = id;
        titleInput.value = document.title;
        htmlInput.value = document.html;
        cssInput.value = document.css;
        dirty = false;
        delete root.dataset.dirty;
        await refreshDocuments(id);
        renderPreview();
        setStatus(`OPENED / ${document.title}`, 'good');
      };
      const saveDocument = async () => {
        if (disposed) return;
        const document = currentDocument();
        if (document.html.length > MAX_HTML || document.css.length > MAX_CSS) {
          setStatus('DOCUMENT TOO LARGE / HTML AND CSS ARE LIMITED TO 100 KB EACH.', 'bad');
          throw new RangeError('Sandbox documents are limited to 100 KB of HTML and 100 KB of CSS.');
        }
        const payload = {
          title: document.title,
          html: document.html,
          css: document.css,
          formatVersion: 1,
        };
        const write = writeQueue.catch(() => undefined).then(async () => {
          await storage.put(activeId, payload);
        });
        writeQueue = write.catch(() => undefined);
        await write;
        dirty = false;
        delete root.dataset.dirty;
        await refreshDocuments(activeId);
        setStatus(`SAVED / ${document.title} / PRIVATE TO SANDBOX`, 'good');
      };
      const createDocument = () => {
        activeId = makeDocumentId();
        titleInput.value = 'Untitled workspace';
        htmlInput.value = DEFAULT_HTML;
        cssInput.value = DEFAULT_CSS;
        dirty = true;
        root.dataset.dirty = 'true';
        renderPreview();
        void refreshDocuments(activeId);
        setStatus('NEW WORKSPACE / SAVE TO KEEP IT', 'normal');
      };
      const exportDocument = () => {
        const document = currentDocument();
        const file = new Blob([JSON.stringify({ format: 'curioid-sandbox-v1', ...document }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(file);
        objectUrls.add(url);
        const anchor = window.document.createElement('a');
        anchor.href = url;
        anchor.download = (document.title || 'sandbox-workspace').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.curioid-sandbox.json';
        anchor.click();
        setStatus('WORKSPACE EXPORT CREATED.', 'good');
      };
      const importDocument = async (file?: File) => {
        if (!file) return;
        if (file.size > 256_000) {
          setStatus('IMPORT TOO LARGE / MAXIMUM 256 KB.', 'bad');
          return;
        }
        try {
          const imported = JSON.parse(await file.text()) as unknown;
          if (!imported || typeof imported !== 'object' || Array.isArray(imported) || (imported as { format?: unknown }).format !== 'curioid-sandbox-v1') {
            throw new TypeError('This is not a CURIOID Sandbox workspace export.');
          }
          const document = parseDocument(imported);
          if (!document) throw new RangeError('Imported HTML, CSS or title exceeds the Sandbox limits.');
          activeId = makeDocumentId();
          titleInput.value = document.title;
          htmlInput.value = document.html;
          cssInput.value = document.css;
          dirty = true;
          renderPreview();
          await saveDocument();
          setStatus(`IMPORTED / ${document.title}`, 'good');
        } catch (error) {
          setStatus(`IMPORT FAILED / ${String((error as Error)?.message || error).slice(0, 130)}`, 'bad');
        } finally {
          importInput.value = '';
        }
      };

      const onInput = () => markDirty();
      const onRender = () => renderPreview();
      const onSave = () => { void saveDocument().catch(error => setStatus(`SAVE FAILED / ${String(error).slice(0, 130)}`, 'bad')); };
      const onNew = () => createDocument();
      const onExport = () => exportDocument();
      const onImport = () => importInput.click();
      const onImportChange = () => { void importDocument(importInput.files?.[0]); };
      const onSelect = () => { if (documentSelect.value) void loadDocument(documentSelect.value); };
      titleInput.addEventListener('input', onInput);
      htmlInput.addEventListener('input', onInput);
      cssInput.addEventListener('input', onInput);
      renderButton.addEventListener('click', onRender);
      saveButton.addEventListener('click', onSave);
      newButton.addEventListener('click', onNew);
      exportButton.addEventListener('click', onExport);
      importButton.addEventListener('click', onImport);
      importInput.addEventListener('change', onImportChange);
      documentSelect.addEventListener('change', onSelect);

      const stored = await refreshDocuments();
      const firstStored = stored.find(record => parseDocument(record.payload));
      if (firstStored) await loadDocument(firstStored.id);
      else {
        titleInput.value = DEFAULT_TITLE;
        htmlInput.value = DEFAULT_HTML;
        cssInput.value = DEFAULT_CSS;
        renderPreview();
        setStatus('READY / SAVE YOUR FIRST SANDBOX WORKSPACE.');
      }

      return {
        pause() {
          paused = true;
          root.dataset.paused = 'true';
        },
        resume() {
          paused = false;
          delete root.dataset.paused;
          setStatus(dirty ? 'UNSAVED CHANGES / SAVE TO SANDBOX' : 'SANDBOX READY.');
        },
        async save() {
          if (dirty) await saveDocument();
          await writeQueue;
        },
        async dispose() {
          disposed = true;
          await writeQueue;
          titleInput.removeEventListener('input', onInput);
          htmlInput.removeEventListener('input', onInput);
          cssInput.removeEventListener('input', onInput);
          renderButton.removeEventListener('click', onRender);
          saveButton.removeEventListener('click', onSave);
          newButton.removeEventListener('click', onNew);
          exportButton.removeEventListener('click', onExport);
          importButton.removeEventListener('click', onImport);
          importInput.removeEventListener('change', onImportChange);
          documentSelect.removeEventListener('change', onSelect);
          for (const url of objectUrls) URL.revokeObjectURL(url);
          objectUrls.clear();
        },
      };
    },
  };
}
