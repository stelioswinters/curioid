import type { ExperienceContext, ExperienceModule } from '../lib/app-contract';
import type { AppStorage } from '../lib/storage/app-storage';
import type { StoredRecord } from '../lib/storage/model';
import type { BinaryAssetStore } from '../lib/storage/opfs-assets';
import { createEspenProProjectService, ESPEN_PRO_PROJECT_CONTRACT, importLegacyEspenProject, validateEspenProProject } from './espen-pro-project';
import type { EspenProProjectV1 } from './espen-pro-project';
interface LocalMedia { readonly sourceId: string; readonly fileName: string; readonly file: Blob }
interface EditorApi { getProject(): Record<string, unknown>; getMediaSources(): LocalMedia[]; loadProject(payload: unknown, filename?: string): Promise<unknown>; relinkMedia(files: readonly File[]): Promise<unknown>; pause(): void; resume(): void; dispose(): void }
declare global { interface Window { CurioidEspenProEditor?: EditorApi } }
const ENGINE_SRC = '/curioid/espen-pro/espen-pro-engine.js';
const EDITOR_SRC = '/curioid/espen-pro/espen-pro-app.js';
const ENGINE_SRI = 'sha384-kEt/hbchrPqzAFBB+XrXZqBry53Pkr0FBeKtrAZhL5+HHs0p0vFclwD5bkU1FvAu';
// Refresh this pin in the same commit as every Espen Pro editor asset change.
const EDITOR_SRI = 'sha384-O0xZKqYFjOLbrcZKxT7jAiRTZtofMh3YxA2+2u9QsOoDbl0ElA4K+nBB6zptjMNd';
function loadScript(id: string, src: string, integrity: string): Promise<void> {
  const existing = document.getElementById(id) as HTMLScriptElement | null;
  if (existing?.dataset.loaded === 'true') return Promise.resolve();
  const script = existing ?? document.createElement('script');
  script.id = id; script.src = src; script.integrity = integrity; script.crossOrigin = 'anonymous'; script.referrerPolicy = 'strict-origin-when-cross-origin'; script.async = false;
  return new Promise((resolve,reject) => {
    script.addEventListener('load', () => { script.dataset.loaded = 'true'; resolve(); }, { once: true });
    script.addEventListener('error', () => reject(new Error('Espen Pro editor script failed its integrity or network check.')), { once: true });
    if (!script.isConnected) document.head.append(script);
  });
}
function status(root: HTMLElement, message: string, tone: 'normal'|'good'|'bad' = 'normal'): void {
  const node = root.querySelector<HTMLElement>('[data-espen-project-status]');
  if (node) { node.textContent = message; node.dataset.tone = tone; }
}
export function createEspenProModule(storage: AppStorage, assets: BinaryAssetStore): ExperienceModule {
  if (storage.ownerAppId !== ESPEN_PRO_PROJECT_CONTRACT.appId || storage.namespace !== ESPEN_PRO_PROJECT_CONTRACT.namespace) throw new Error('Espen Pro must use its dedicated project storage contract.');
  const projects = createEspenProProjectService(storage, assets);
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      if (window.top !== window.self) throw new Error('Espen Pro screen and webcam capture require a top-level first-party page.');
      document.body.classList.add('minimal-mode');
      await loadScript('curioid-espen-pro-engine', ENGINE_SRC, ENGINE_SRI);
      const engine = (window as Window & {
        EspenProEngine?: { EFFECTS: readonly { id: string; name: string; group: string; description: string }[]; clamp: (value: number, min?: number, max?: number) => number };
      }).EspenProEngine;
      if (!engine || !Array.isArray(engine.EFFECTS) || engine.EFFECTS.length !== 61) {
        throw new Error('Espen Pro motion engine did not expose its complete 61-effect library.');
      }
      // The preserved editor expects these legacy globals. Rebuild them from the
      // versioned engine API instead of relying on undeclared host-page variables.
      const effectById = new Map<string, (typeof engine.EFFECTS)[number]>();
      for (const effect of engine.EFFECTS) effectById.set(effect.id, effect);
      Object.assign(window, { FX: engine.EFFECTS, FX_BY_ID: effectById, clamp: engine.clamp });
      await loadScript('curioid-espen-pro-editor', EDITOR_SRC, EDITOR_SRI);
      const editor = window.CurioidEspenProEditor;
      if (!editor) throw new Error('Espen Pro editor did not expose its CURIOID lifecycle adapter.');
      const titleInput = root.querySelector<HTMLInputElement>('[data-espen-project-title]');
      const picker = root.querySelector<HTMLSelectElement>('[data-espen-project-picker]');
      const saveButton = root.querySelector<HTMLButtonElement>('[data-espen-project-save]');
      const openButton = root.querySelector<HTMLButtonElement>('[data-espen-project-open]');
      const newButton = root.querySelector<HTMLButtonElement>('[data-espen-project-new]');
      let currentId: string | null = null, busy = false, disposed = false;
      const refresh = async (selected = currentId) => {
        if (!picker) return;
        const records: Array<{ record: StoredRecord; project: EspenProProjectV1 }> = [];
        for (const record of await storage.list()) {
          const payload = record.payload;
          if (validateEspenProProject(payload)) records.push({ record, project: payload });
        }
        records.sort((a, b) => b.record.updatedAt.localeCompare(a.record.updatedAt));
        picker.replaceChildren();
        const empty = document.createElement('option'); empty.value = ''; empty.textContent = records.length ? 'Choose a saved project...' : 'No saved projects yet'; picker.append(empty);
        for (const { record, project } of records) { const option = document.createElement('option'); option.value = record.id; option.textContent = project.title; picker.append(option); }
        picker.value = selected && records.some(({ record }) => record.id === selected) ? selected : '';
      };
      const save = async () => {
        if (busy || disposed) return; busy = true; if (saveButton) saveButton.disabled = true;
        try {
          const name = String(titleInput?.value || 'Untitled project').trim().slice(0,180) || 'Untitled project';
          const legacy = editor.getProject(); const id = currentId || ('project-' + crypto.randomUUID());
          const previous = await projects.load(id); let record: StoredRecord | null;
          if (!previous) record = await projects.createFromLegacy(legacy, { id, title: name });
          else {
            const imported = importLegacyEspenProject(legacy, { id, title: name });
            const active = new Set(imported.project.clips.filter(clip => ['media','audio'].includes(clip.track)).map(clip => clip.mediaSourceId));
            const kept = previous.project.mediaAssets.filter(asset => active.has(asset.sourceId));
            const keptIds = new Set(kept.map(asset => asset.sourceId));
            const updated = { ...imported, sourceVersion: previous.project.sourceVersion, createdAt: previous.project.createdAt, mediaAssets: kept,
              project: { ...imported.project, clips: imported.project.clips.map(clip => ({ ...clip, requiresMediaRelink: ['media','audio'].includes(clip.track) && !keptIds.has(clip.mediaSourceId) })) } };
            record = await projects.save(updated, previous.record.updatedAt);
            if (!record) throw new Error('This project changed in another tab. Open the latest copy before replacing it.');
          }
          let current = await projects.load(id); if (!current) throw new Error('Saved project read-back failed.'); record = current.record;
          for (const media of editor.getMediaSources()) {
            const saved = await projects.attachMedia(id, media.sourceId, media.fileName, media.file, record.updatedAt);
            if (!saved) throw new Error('A newer revision appeared during media save. Reopen the project and retry.');
            record = saved;
          }
          current = await projects.load(id); if (!current) throw new Error('Project could not be reopened after media save.');
          currentId = id; if (titleInput) titleInput.value = current.project.title; await refresh(id);
          status(root, 'Saved ' + current.project.title + ' in this browser. ' + current.project.mediaAssets.length + ' local media source(s) verified in OPFS. Nothing was uploaded.', 'good');
        } catch (error) {
          status(root, 'Save failed: ' + String(error instanceof Error ? error.message : error).slice(0,220) + ' Existing project data was preserved.', 'bad');
          throw error;
        } finally { busy = false; if (saveButton) saveButton.disabled = false; }
      };
      const open = async () => {
        if (busy || disposed) return; const id = picker?.value || currentId;
        if (!id) { status(root, 'Choose a saved project first.'); return; }
        busy = true; if (openButton) openButton.disabled = true;
        try {
          const loaded = await projects.load(id); if (!loaded) throw new Error('The selected project no longer exists.');
          await editor.loadProject(await projects.exportLegacy(id), loaded.project.title);
          const files: File[] = []; let missing = 0;
          for (const asset of loaded.project.mediaAssets) {
            try { const blob = await projects.readMedia(id, asset.sourceId); files.push(new File([blob], asset.fileName, { type: asset.reference.mimeType })); }
            catch { missing++; }
          }
          const relinked: any = files.length ? await editor.relinkMedia(files) : { linked:0, failed:0 };
          currentId = id; if (titleInput) titleInput.value = loaded.project.title; await refresh(id);
          const segments = loaded.project.project.clips.filter(clip => ['media','audio'].includes(clip.track)).length;
          status(root, 'Opened ' + loaded.project.title + '. ' + relinked.linked + ' media clip segment(s) restored, ' + (missing + relinked.failed) + ' source file(s) need relinking.', segments > relinked.linked ? 'bad' : 'good');
        } catch (error) {
          status(root, 'Open failed: ' + String(error instanceof Error ? error.message : error).slice(0,220) + ' The saved project was not deleted.', 'bad');
          throw error;
        } finally { busy = false; if (openButton) openButton.disabled = false; }
      };
      const createNew = () => {
        if (busy || disposed) return;
        const blank = { app:'Espen Pro', version:4, duration:20, canvasSize:{width:1280,height:720},
          frame:{bg:'midnight',pad:34,rad:16,zoom:1,panX:0,panY:0,audioOffset:0}, color:{lut:'none',exp:100,con:100,sat:100}, audio:{gain:100,fade:0.5,voiceEq:true},
          clips:[
            {id:'welcome-callout',track:'overlay',kind:'callout',title:'Callout',text:'Your story, with a little motion.',start:1,end:5,x:110,y:95,w:390,h:76,fontSize:24,behavior:'wordBounce'},
            {id:'welcome-caption',track:'caption',kind:'caption',title:'Caption',text:'Import a clip, or record your screen to begin.',start:0.4,end:4.5,behavior:'typewriterWords'},
          ] };
        void editor.loadProject(blank, 'New project'); currentId = null; if (titleInput) titleInput.value='Untitled project'; if (picker) picker.value='';
        status(root, 'New project ready. Save in CURIOID to keep it in this browser.');
      };
      const onSave = () => { void save().catch(() => {}); };
      const onOpen = () => { void open().catch(() => {}); };
      const onNew = () => createNew();
      saveButton?.addEventListener('click', onSave); openButton?.addEventListener('click', onOpen); newButton?.addEventListener('click', onNew);
      await refresh(); status(root, 'Ready. Projects and media remain in this browser unless you explicitly export them.', 'good'); root.dataset.state='ready';
      return {
        pause() { editor.pause(); }, resume() { editor.resume(); },
        async save() { /* project and media writes remain explicit user actions */ },
        async dispose() {
          if (disposed) return; disposed = true;
          saveButton?.removeEventListener('click', onSave); openButton?.removeEventListener('click', onOpen); newButton?.removeEventListener('click', onNew);
          editor.dispose(); if (window.CurioidEspenProEditor === editor) delete window.CurioidEspenProEditor;
        },
      };
    },
  };
}