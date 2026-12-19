import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue } from '../lib/storage/model.ts';
import type { ExperienceHost, ExperienceSession } from '../lib/app-host.ts';
import sandboxModulesData from '../data/sandbox-modules.json' with { type: 'json' };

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
  presentationRole: 'hosted',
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
const MODULE_SHELF_RECORD_ID = 'module-shelf-state';
const FIELD_NOTES_MODULE_ID = 'field-notes';
const MODULE_SHELF_FORMAT = 'curioid-sandbox-module-placement';

function parseDocument(value: unknown): SandboxDocument | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.title !== 'string' || typeof record.html !== 'string' || typeof record.css !== 'string') return null;
  if (record.title.length > MAX_TITLE || record.html.length > MAX_HTML || record.css.length > MAX_CSS) return null;
  return { title: record.title, html: record.html, css: record.css };
}

interface ModuleShelfState {
  readonly format: typeof MODULE_SHELF_FORMAT;
  readonly version: 1;
  readonly installedModuleIds: readonly string[];
}
function parseModuleShelfState(value: unknown): ModuleShelfState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.format !== MODULE_SHELF_FORMAT || record.version !== 1 ||
      !Array.isArray(record.installedModuleIds) ||
      record.installedModuleIds.length > 40 ||
      record.installedModuleIds.some(id => typeof id !== 'string' || id !== FIELD_NOTES_MODULE_ID) ||
      new Set(record.installedModuleIds).size !== record.installedModuleIds.length) return null;
  return { format: MODULE_SHELF_FORMAT, version: 1, installedModuleIds: [...record.installedModuleIds] as string[] };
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
      const builderPanel = root.querySelector<HTMLElement>('[data-sandbox-builder-panel]');
      const moduleShelf = root.querySelector<HTMLElement>('[data-sandbox-module-shelf]');
      const moduleView = root.querySelector<HTMLElement>('[data-sandbox-module-view]');
      const moduleMount = root.querySelector<HTMLElement>('[data-sandbox-module-mount]');
      const modulesToggle = root.querySelector<HTMLButtonElement>('[data-sandbox-modules-toggle]');
      const moduleBuilder = root.querySelector<HTMLButtonElement>('[data-sandbox-module-builder]');
      const moduleBack = root.querySelector<HTMLButtonElement>('[data-sandbox-module-back]');
      const moduleInstall = root.querySelector<HTMLButtonElement>('[data-sandbox-module-install]');
      const moduleOpen = root.querySelector<HTMLButtonElement>('[data-sandbox-module-open]');
      const moduleRemove = root.querySelector<HTMLButtonElement>('[data-sandbox-module-remove]');
      const modulePlacement = root.querySelector<HTMLElement>('[data-sandbox-module-placement]');
      const moduleStatus = root.querySelector<HTMLElement>('[data-sandbox-module-status]');
      const requestedModule = root.dataset.requestedModule || '';
      if (!titleInput || !htmlInput || !cssInput || !documentSelect || !preview || !status || !saveButton || !renderButton || !newButton || !exportButton || !importButton || !importInput || !builderPanel || !moduleShelf || !moduleView || !moduleMount || !modulesToggle || !moduleBuilder || !moduleBack || !moduleInstall || !moduleOpen || !moduleRemove || !modulePlacement || !moduleStatus) {
        throw new Error('Sandbox workspace is missing a required control.');
      }

      let activeId = 'workspace-starter';
      let dirty = false;
      let disposed = false;
      let writeQueue = Promise.resolve();
      const objectUrls = new Set<string>();
      let moduleHost: ExperienceHost | undefined;
      let fieldNotesSession: ExperienceSession | undefined;
      let shelfRecord: Awaited<ReturnType<AppStorage['getRecord']>> = null;
      let installedModuleIds = new Set<string>();
      let shelfReadOnly = false;
      let modulePlacementsReady = false;
      let currentView: 'builder' | 'modules' | 'module' = 'builder';

      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      const setModuleStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        moduleStatus.textContent = message;
        moduleStatus.dataset.tone = tone;
      };
      const setView = (view: 'builder' | 'modules' | 'module') => {
        currentView = view;
        builderPanel.hidden = view !== 'builder';
        moduleShelf.hidden = view !== 'modules';
        moduleView.hidden = view !== 'module';
        modulesToggle.hidden = view === 'module';
        modulesToggle.textContent = view === 'builder' ? 'MODULES' : 'BACK TO BUILDER';
        modulesToggle.setAttribute('aria-expanded', String(view !== 'builder'));
        root.querySelectorAll<HTMLElement>('[data-sandbox-builder-control]').forEach(control => { control.hidden = view !== 'builder'; });
      };
      const renderModulePlacement = () => {
        const installed = installedModuleIds.has(FIELD_NOTES_MODULE_ID);
        modulePlacement.dataset.ready = String(modulePlacementsReady);
        modulePlacement.textContent = !modulePlacementsReady
          ? 'LOADING MODULE PLACEMENTS'
          : shelfReadOnly
            ? 'PLACEMENT RECORD READ ONLY'
            : installed ? 'INSTALLED IN THIS SANDBOX' : 'NOT INSTALLED';
        moduleInstall.hidden = !modulePlacementsReady || installed || shelfReadOnly;
        moduleOpen.disabled = !modulePlacementsReady || !installed || shelfReadOnly;
        moduleRemove.hidden = !modulePlacementsReady || !installed;
        moduleRemove.disabled = !modulePlacementsReady || shelfReadOnly;
        moduleInstall.disabled = !modulePlacementsReady || shelfReadOnly;
      };
      const loadModulePlacements = async () => {
        modulePlacementsReady = false;
        renderModulePlacement();
        try {
          shelfRecord = await storage.getRecord(MODULE_SHELF_RECORD_ID);
          if (!shelfRecord) {
            installedModuleIds = new Set();
            shelfReadOnly = false;
            modulePlacementsReady = true;
            renderModulePlacement();
            return;
          }
          const parsed = parseModuleShelfState(shelfRecord.payload);
          if (!parsed) {
            shelfReadOnly = true;
            installedModuleIds = new Set();
            modulePlacementsReady = true;
            renderModulePlacement();
            setModuleStatus('The Sandbox module placement record is invalid. It was preserved and opened read-only.', 'bad');
            return;
          }
          installedModuleIds = new Set(parsed.installedModuleIds);
          shelfReadOnly = false;
          modulePlacementsReady = true;
          renderModulePlacement();
        } catch (error) {
          shelfReadOnly = true;
          installedModuleIds = new Set();
          modulePlacementsReady = true;
          renderModulePlacement();
          setModuleStatus('Could not read the Sandbox module placement. Existing records were left unchanged and module controls are read-only: ' + String(error).slice(0, 120), 'bad');
        }
      };
      const persistModulePlacements = async (nextIds: readonly string[]): Promise<boolean> => {
        if (!modulePlacementsReady || shelfReadOnly) return false;
        const payload = JSON.parse(JSON.stringify({
          format: MODULE_SHELF_FORMAT,
          version: 1,
          installedModuleIds: [...nextIds],
        })) as JsonValue;
        const saved = await storage.compareAndPut(
          MODULE_SHELF_RECORD_ID,
          shelfRecord?.updatedAt ?? null,
          payload,
        );
        if (!saved) {
          shelfReadOnly = true;
          renderModulePlacement();
          setModuleStatus('The module placement changed in another tab. The newer record was preserved; reload Sandbox before editing it.', 'bad');
          return false;
        }
        shelfRecord = saved;
        installedModuleIds = new Set(nextIds);
        renderModulePlacement();
        return true;
      };
      const installFieldNotes = async () => {
        if (!modulePlacementsReady || shelfReadOnly) return;
        if (installedModuleIds.has(FIELD_NOTES_MODULE_ID)) {
          setModuleStatus('Field Notes is already installed in this Sandbox.', 'normal');
          renderModulePlacement();
          return;
        }
        try {
          const saved = await persistModulePlacements([...installedModuleIds, FIELD_NOTES_MODULE_ID]);
          if (saved) setModuleStatus('Field Notes added. Its existing notebook and legacy source remain under the Field Notes owner.', 'good');
        } catch (error) {
          setModuleStatus('Could not install Field Notes: ' + String(error).slice(0, 140), 'bad');
        }
      };
      const openFieldNotes = async () => {
        if (!modulePlacementsReady) {
          setModuleStatus('Sandbox module placements are still loading. Please wait before opening Field Notes.', 'normal');
          setView('modules');
          return;
        }
        if (!installedModuleIds.has(FIELD_NOTES_MODULE_ID)) {
          setModuleStatus('Install Field Notes before opening it. Your notebook has not been changed.', 'normal');
          setView('modules');
          moduleInstall.focus();
          return;
        }
        try {
          if (!fieldNotesSession) {
            const [{ ExperienceHost }, { createAppStorage }, { IndexedDbRecordStorageDriver }] = await Promise.all([
              import('../lib/app-host.ts'),
              import('../lib/storage/app-storage.ts'),
              import('../lib/storage/driver.ts'),
            ]);
            moduleHost ??= new ExperienceHost();
            const { FIELD_NOTES_MANIFEST, createFieldNotesModule } = await import('./field-notes.ts');
            const moduleMetadata = sandboxModulesData.modules.find(item => item.id === FIELD_NOTES_MODULE_ID);
            if (!moduleMetadata ||
                FIELD_NOTES_MANIFEST.id !== moduleMetadata.ownerAppId ||
                FIELD_NOTES_MANIFEST.storage.namespace !== moduleMetadata.ownerNamespace ||
                FIELD_NOTES_MANIFEST.presentationRole !== 'sandbox-module' ||
                FIELD_NOTES_MANIFEST.parentId !== SANDBOX_MANIFEST.id) {
              throw new Error('Field Notes source ownership does not match the Sandbox module registry.');
            }
            const driver = new IndexedDbRecordStorageDriver();
            const notesStorage = createAppStorage({
              appId: FIELD_NOTES_MANIFEST.storage.owner,
              namespace: FIELD_NOTES_MANIFEST.storage.namespace,
              schemaVersion: FIELD_NOTES_MANIFEST.storage.schemaVersion,
              ...(FIELD_NOTES_MANIFEST.storage.legacySources
                ? { legacySources: FIELD_NOTES_MANIFEST.storage.legacySources }
                : {}),
            }, driver);
            fieldNotesSession = await moduleHost.mount(
              FIELD_NOTES_MANIFEST,
              moduleMount,
              createFieldNotesModule(notesStorage),
              'doors98-hosted',
              context.navigate,
            );
          } else if (fieldNotesSession.state === 'paused') {
            await fieldNotesSession.resume();
          }
          setView('module');
          setModuleStatus('Field Notes is open. Its records remain private to the Field Notes owner.', 'good');
        } catch (error) {
          setView('modules');
          setModuleStatus('Field Notes could not open: ' + String(error).slice(0, 150), 'bad');
        }
      };
      const backToModuleShelf = async () => {
        if (fieldNotesSession?.state === 'active') await fieldNotesSession.pause();
        setView('modules');
      };
      const removeFieldNotes = async () => {
        if (!modulePlacementsReady || !installedModuleIds.has(FIELD_NOTES_MODULE_ID) || shelfReadOnly) return;
        try {
          await fieldNotesSession?.save();
          const saved = await persistModulePlacements(installedModuleIds.size > 1
            ? [...installedModuleIds].filter(id => id !== FIELD_NOTES_MODULE_ID)
            : []);
          if (!saved) return;
          await fieldNotesSession?.dispose();
          fieldNotesSession = undefined;
          setView('modules');
          setModuleStatus('Field Notes was removed from this Sandbox. Its notebook records, exports and original source were preserved.', 'good');
        } catch (error) {
          setModuleStatus('Removal stopped. Field Notes data was not deleted: ' + String(error).slice(0, 140), 'bad');
        }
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
          const entry = parseDocument(record.payload);
          if (!entry) continue;
          const option = window.document.createElement('option');
          option.value = record.id;
          option.textContent = entry.title || 'Untitled workspace';
          documentSelect.append(option);
        }
        if (selectId === 'workspace-starter' && !records.some(record => record.id === selectId && parseDocument(record.payload))) {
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
      const onModulesToggle = () => setView(currentView === 'builder' ? 'modules' : 'builder');
      const onModuleBuilder = () => setView('builder');
      const onModuleBack = () => { void backToModuleShelf(); };
      const onModuleInstall = () => { void installFieldNotes(); };
      const onModuleOpen = () => { void openFieldNotes(); };
      const onModuleRemove = () => { void removeFieldNotes(); };
      modulesToggle.addEventListener('click', onModulesToggle);
      moduleBuilder.addEventListener('click', onModuleBuilder);
      moduleBack.addEventListener('click', onModuleBack);
      moduleInstall.addEventListener('click', onModuleInstall);
      moduleOpen.addEventListener('click', onModuleOpen);
      moduleRemove.addEventListener('click', onModuleRemove);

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

      await loadModulePlacements();
      setView('builder');
      if (requestedModule === FIELD_NOTES_MODULE_ID) {
        setView('modules');
        if (installedModuleIds.has(FIELD_NOTES_MODULE_ID)) await openFieldNotes();
        else setModuleStatus('Field Notes is available as an optional module. Install it to open your existing notebook.', 'normal');
      }

      return {
        async pause() {
          root.dataset.paused = 'true';
          if (fieldNotesSession?.state === 'active') await fieldNotesSession.pause();
        },
        async resume() {
          delete root.dataset.paused;
          if (currentView === 'module' && fieldNotesSession?.state === 'paused') await fieldNotesSession.resume();
          setStatus(dirty ? 'UNSAVED CHANGES / SAVE TO SANDBOX' : 'SANDBOX READY.');
        },
        async save() {
          if (dirty) await saveDocument();
          await fieldNotesSession?.save();
          await writeQueue;
        },
        async dispose() {
          disposed = true;
          await writeQueue;
          await fieldNotesSession?.save();
          await fieldNotesSession?.dispose();
          fieldNotesSession = undefined;
          await moduleHost?.disposeAll();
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
          modulesToggle.removeEventListener('click', onModulesToggle);
          moduleBuilder.removeEventListener('click', onModuleBuilder);
          moduleBack.removeEventListener('click', onModuleBack);
          moduleInstall.removeEventListener('click', onModuleInstall);
          moduleOpen.removeEventListener('click', onModuleOpen);
          moduleRemove.removeEventListener('click', onModuleRemove);
          for (const url of objectUrls) URL.revokeObjectURL(url);
          objectUrls.clear();
        },
      };
    },
  };
}
