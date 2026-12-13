import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import {
  createIdeaCollection, createIdeaSeed, ideaByteLength, ideaSeedCopyText,
  parseLegacyIdeaSeeds, validateIdeaCollection, IDEA_METHODS,
  type IdeaCollection, type IdeaMethod, type IdeaSeed,
} from './idea-tumbler-engine.ts';

const LEGACY_KEY = 'curioid-idea-seeds-v1';
const RECORD_ID = 'saved-seeds';
const MAX_SEEDS = 30;
const MAX_BYTES = 65536;
export const IDEA_TUMBLER_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'idea-tumbler', title: 'Idea Tumbler',
  summary: 'A creative seed laboratory for collisions, transformations and useful first prototypes.',
  version: '2.1.0', coreApiVersion: '2.0', category: 'creative-workspaces', entry: 'idea-tumbler',
  routeAliases: ['idea-tumbler', 'original.html#curioid=idea-tumbler'],
  capabilities: ['storage', 'clipboard'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'idea-tumbler', namespace: 'idea-tumbler/seeds', schemaVersion: 1,
    migrationIds: ['idea-tumbler-legacy-seeds-v1'],
    legacySources: [{ kind: 'local-storage', name: LEGACY_KEY, access: 'read-only',
      notes: 'The original seed array is a read-only migration source. It is never written, cleared or removed.' }] as const,
  },
  nestedModeIds: [] as const,
});
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; link.hidden = true;
  document.body.append(link);
  try { link.click(); } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
}
function downloadJson(value: unknown, filename: string): void {
  downloadBlob(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), filename);
}
function makeId(): string {
  try { return 'idea-' + crypto.randomUUID(); }
  catch { return 'idea-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
}
function safeError(error: unknown): string {
  return String(error instanceof Error ? error.message : error).slice(0, 220);
}
export function createIdeaTumblerModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector);
      const titleOut = find<HTMLElement>('[data-idea-title]');
      const pitchOut = find<HTMLElement>('[data-idea-pitch]');
      const numberOut = find<HTMLElement>('[data-idea-number]');
      const formatOut = find<HTMLElement>('[data-idea-format]');
      const limitOut = find<HTMLElement>('[data-idea-limit]');
      const firstOut = find<HTMLElement>('[data-idea-first]');
      const bridgeOut = find<HTMLElement>('[data-idea-bridge]');
      const testOut = find<HTMLElement>('[data-idea-test]');
      const twistOut = find<HTMLElement>('[data-idea-twist]');
      const methodLabelOut = find<HTMLElement>('[data-idea-method-label]');
      const methodSelect = find<HTMLSelectElement>('[data-idea-method]');
      const directionSelect = find<HTMLSelectElement>('[data-idea-direction]');
      const anchorInput = find<HTMLInputElement>('[data-idea-anchor]');
      const strangeInput = find<HTMLInputElement>('[data-idea-strange]');
      const strangeOutput = find<HTMLOutputElement>('[data-idea-strange-value]');
      const savedList = find<HTMLElement>('[data-idea-saved]');
      const status = find<HTMLElement>('[data-idea-status]');
      const recovery = find<HTMLElement>('[data-idea-recovery]');
      const recoveryMessage = find<HTMLElement>('[data-idea-recovery-message]');
      const recoveryButton = find<HTMLButtonElement>('[data-idea-recovery-download]');
      const tumbleButton = find<HTMLButtonElement>('[data-action="idea-tumble"]');
      const remixButton = find<HTMLButtonElement>('[data-action="idea-remix"]');
      const saveButton = find<HTMLButtonElement>('[data-action="idea-save"]');
      const copyButton = find<HTMLButtonElement>('[data-action="idea-copy"]');
      const exportButton = find<HTMLButtonElement>('[data-action="idea-export"]');
      const exportAllButton = find<HTMLButtonElement>('[data-action="idea-export-all"]');
      const soundButton = find<HTMLButtonElement>('[data-action="idea-sound"]');
      const required = [titleOut,pitchOut,numberOut,formatOut,limitOut,firstOut,bridgeOut,testOut,twistOut,
        methodLabelOut,methodSelect,directionSelect,anchorInput,strangeInput,strangeOutput,savedList,status,
        recovery,recoveryMessage,recoveryButton,tumbleButton,remixButton,saveButton,copyButton,exportButton,exportAllButton,soundButton];
      if (required.some(value => !value)) throw new Error('Idea Tumbler is missing a required interface element.');

      let collection = createIdeaCollection();
      let record: StoredRecord | null = null;
      let current: IdeaSeed | null = null;
      let readOnly = false, disposed = false, savePending = false, soundPending = false;
      let recoveryRaw: string | null = null, recoverySource = LEGACY_KEY, counter = 1, soundRevision = 0;
      const listeners = new AbortController();
      const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('curioid:idea-tumbler:seeds:v1') : null;
      const stale = () => disposed || context.signal.aborted;
      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status!.textContent = message;
        status!.dataset.tone = tone;
      };
      const setReadOnly = (message: string, raw: string | null) => {
        readOnly = true; recoveryRaw = raw; recovery!.hidden = false;
        recoveryMessage!.textContent = message; recoveryButton!.disabled = raw === null;
        root.dataset.ideaReadOnly = 'true'; saveButton!.disabled = true;
        setStatus(message, 'bad');
      };
      const currentNumber = () => Math.max(counter, ...collection.seeds.map(seed => seed.n + 1), 1);
      const renderSeed = (seed: IdeaSeed) => {
        current = seed;
        numberOut!.textContent = String(seed.n).padStart(3, '0');
        titleOut!.textContent = seed.title;
        pitchOut!.textContent = seed.pitch;
        formatOut!.textContent = seed.format;
        limitOut!.textContent = seed.limit.replace(/^using\s+/i, '');
        firstOut!.textContent = seed.first;
        bridgeOut!.textContent = seed.bridge;
        testOut!.textContent = seed.test;
        twistOut!.textContent = seed.twist;
        methodLabelOut!.textContent = seed.method.toUpperCase();
        copyButton!.disabled = false; exportButton!.disabled = false;
        saveButton!.disabled = readOnly || savePending;
      };
      const renderSaved = () => {
        savedList!.replaceChildren();
        const header = document.createElement('div'); header.className = 'idea-saved-heading';
        const label = document.createElement('strong'); label.textContent = 'SAVED SEEDS';
        const count = document.createElement('span'); count.textContent = collection.seeds.length + ' / ' + MAX_SEEDS;
        header.append(label, count); savedList!.append(header);
        if (!collection.seeds.length) {
          const empty = document.createElement('p'); empty.className = 'idea-empty';
          empty.textContent = 'Nothing saved yet. Keep the ideas that make you curious.';
          savedList!.append(empty);
        }
        collection.seeds.forEach(seed => {
          const card = document.createElement('article'); card.className = 'idea-saved-card';
          const body = document.createElement('div'); body.className = 'idea-saved-copy';
          const name = document.createElement('strong'); name.textContent = seed.title;
          const detail = document.createElement('span'); detail.textContent = seed.format + ' · ' + seed.first;
          body.append(name, detail);
          const actions = document.createElement('div'); actions.className = 'idea-saved-actions';
          const load = document.createElement('button'); load.type = 'button'; load.textContent = 'Load';
          load.dataset.seedLoad = seed.id; load.setAttribute('aria-label', 'Load ' + seed.title);
          load.addEventListener('click', () => { renderSeed(seed); setStatus('Loaded “' + seed.title + '” into the workspace.', 'good'); }, { signal: listeners.signal });
          const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
          remove.dataset.seedRemove = seed.id; remove.setAttribute('aria-label', 'Remove ' + seed.title);
          remove.disabled = readOnly || savePending;
          remove.addEventListener('click', () => { void removeSeed(seed.id); }, { signal: listeners.signal });
          actions.append(load, remove); card.append(body, actions); savedList!.append(card);
        });
        exportAllButton!.disabled = collection.seeds.length === 0;
        savedList!.dataset.seedCount = String(collection.seeds.length);
      };
      const recoveryExport = () => {
        if (recoveryRaw === null) return;
        downloadJson({ source: recoverySource, recoveredAt: new Date().toISOString(), raw: recoveryRaw }, 'idea-tumbler-recovery.json');
      };
      const readCollection = async (): Promise<IdeaCollection> => {
        const latest = await storage.getRecord(RECORD_ID);
        if (!latest) return createIdeaCollection();
        record = latest;
        return validateIdeaCollection(latest.payload);
      };
      const commitCollection = async (next: IdeaCollection): Promise<void> => {
        if (readOnly) throw new Error('The saved collection is read-only. Export its recovery copy before editing.');
        if (ideaByteLength(JSON.stringify(next)) > MAX_BYTES) throw new RangeError('The saved collection would exceed 64 KB.');
        const latest = await storage.getRecord(RECORD_ID);
        const expectedRevision = record?.updatedAt ?? null;
        if ((latest?.updatedAt ?? null) !== expectedRevision) {
          if (latest) {
            record = latest;
            collection = validateIdeaCollection(latest.payload);
            renderSaved();
          }
          throw new Error('The collection changed in another tab. Its newer version was loaded. Review it and retry your change.');
        }
        const saved = await storage.compareAndPut(RECORD_ID, expectedRevision, next as unknown as JsonValue);
        if (!saved) throw new Error('The collection changed while saving. No newer data was overwritten. Reload and retry.');
        record = saved; collection = next;
        try { channel?.postMessage({ type: 'updated', collection: next }); } catch { /* IndexedDB is authoritative. */ }
      };
      const migrate = async (): Promise<void> => {
        const existing = await storage.getRecord(RECORD_ID);
        if (existing) {
          record = existing;
          try { collection = validateIdeaCollection(existing.payload); }
          catch (error) {
            recoverySource = 'idea-tumbler/saved-seeds';
            setReadOnly('The new saved collection needs recovery. Its contents were preserved and no write was attempted: ' + safeError(error), JSON.stringify(existing.payload));
            return;
          }
          counter = currentNumber();
          setStatus('Your saved ideas are ready on this device.', 'good');
          return;
        }
        const legacy = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_KEY], {
          maxValueBytes: MAX_BYTES, maxTotalBytes: MAX_BYTES + 128,
        })[0]?.value ?? null;
        let seeds: IdeaSeed[];
        try { seeds = parseLegacyIdeaSeeds(legacy); }
        catch (error) {
          setReadOnly('Your original saved ideas need recovery. The legacy data was not changed and new saves are paused: ' + safeError(error), legacy);
          return;
        }
        const initial = createIdeaCollection(seeds);
        if (ideaByteLength(JSON.stringify(initial)) > MAX_BYTES) {
          setReadOnly('Your original saved collection exceeds the safe 64 KB limit. The old save remains unchanged.', legacy);
          return;
        }
        const migrated = await storage.compareAndPut(RECORD_ID, null, initial as unknown as JsonValue);
        if (migrated) {
          record = migrated; collection = initial;
          setStatus(seeds.length ? 'Your saved seeds were copied into the new workspace. The original remains untouched.' : 'Your local idea workspace is ready.', 'good');
          return;
        }
        const winner = await storage.getRecord(RECORD_ID);
        if (!winner) throw new Error('The workspace changed during first-use migration. Reload before saving.');
        record = winner; collection = validateIdeaCollection(winner.payload);
        setStatus('Another tab completed the migration first. Your saved ideas are ready.', 'good');
      };
      const generate = (override?: IdeaMethod) => {
        if (stale()) return;
        const method = override ?? methodSelect!.value as IdeaMethod;
        const seed = createIdeaSeed({
          number: currentNumber(), anchor: anchorInput!.value, direction: directionSelect!.value,
          method, strangeness: Number(strangeInput!.value) / 100,
        });
        counter = seed.n + 1; renderSeed(seed);
        setStatus('A new seed is ready. Keep the useful rule and ignore anything that does not fit.', 'good');
      };
      const copyCurrent = async () => {
        if (!current) return;
        const contents = ideaSeedCopyText(current);
        try {
          if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
          await navigator.clipboard.writeText(contents);
          setStatus('Copied the complete seed, including its first prototype and test question.', 'good');
        } catch {
          downloadBlob(new Blob([contents], { type: 'text/plain;charset=utf-8' }), 'idea-tumbler-project-seed.txt');
          setStatus('Clipboard is unavailable, so a text copy was exported instead.', 'good');
        }
      };
      const saveCurrent = async () => {
        if (!current || savePending || readOnly) return;
        savePending = true; saveButton!.disabled = true; renderSaved();
        try {
          if (collection.seeds.some(seed => seed.title === current!.title && seed.pitch === current!.pitch)) {
            setStatus('This seed is already in your collection.', 'good');
            return;
          }
          if (collection.seeds.length >= MAX_SEEDS) throw new RangeError('Your shelf is full. Export the collection or remove a seed before saving another.');
          const seed: IdeaSeed = { ...current, id: makeId(), n: Math.max(current.n, currentNumber() - 1) };
          await commitCollection(createIdeaCollection([seed, ...collection.seeds]));
          renderSeed(seed); renderSaved(); counter = Math.max(counter, seed.n + 1);
          setStatus('Seed saved to your local collection.', 'good');
        } catch (error) { setStatus('Seed was not saved: ' + safeError(error), 'bad'); }
        finally { savePending = false; saveButton!.disabled = readOnly || !current; renderSaved(); }
      };
      async function removeSeed(id: string): Promise<void> {
        if (readOnly || savePending) return;
        savePending = true; renderSaved();
        try {
          const next = createIdeaCollection(collection.seeds.filter(seed => seed.id !== id));
          if (next.seeds.length === collection.seeds.length) return;
          await commitCollection(next); renderSaved();
          setStatus('Seed removed from the new collection. The original save remains unchanged.', 'good');
        } catch (error) { setStatus('Seed was not removed: ' + safeError(error), 'bad'); }
        finally { savePending = false; renderSaved(); }
      }
      const exportCurrent = () => {
        if (!current) return;
        downloadJson({ format: 'curioid-idea-seed', version: 2, exportedAt: new Date().toISOString(), seed: current, brief: ideaSeedCopyText(current) }, 'idea-tumbler-seed.json');
        setStatus('Current seed exported as JSON.', 'good');
      };
      const exportAll = () => {
        downloadJson({ format: 'curioid-idea-tumbler', version: 2, exportedAt: new Date().toISOString(), collection }, 'curioid-idea-seeds.json');
        setStatus('Your saved seed collection was exported as JSON.', 'good');
      };
      const findSound = async () => {
        if (!current || soundPending) return;
        const revision = ++soundRevision;
        const target = (current.subject.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) ?? []).at(-1)?.toLowerCase();
        if (!target) { setStatus('This seed has no usable subject word for sound discovery.', 'bad'); return; }
        soundPending = true; soundButton!.disabled = true; setStatus('Looking for local sound companions…');
        try {
          const services = (window as unknown as { CurioidWordServices?: { ensure?: () => Promise<{
            lookup: (word: string) => { syllables: number; stress?: string } | null;
            rhymes: (word: string, count: number) => Promise<string[]>;
            alliterations: (word: string, count: number) => Promise<string[]>;
          }> } }).CurioidWordServices;
          if (!services?.ensure) throw new Error('The local word service is not available on this route.');
          const service = await services.ensure();
          if (stale() || revision !== soundRevision) return;
          const info = service.lookup(target);
          if (!info) throw new Error('That word is not in the local pronunciation register.');
          const values = await Promise.all([service.rhymes(target, 6), service.alliterations(target, 6)]);
          if (stale() || revision !== soundRevision) return;
          const parts = [target + ' · ' + info.syllables + ' syllable(s)'];
          if (values[0].length) parts.push('Rhymes: ' + values[0].join(', '));
          if (values[1].length) parts.push('Shared opening sound: ' + values[1].join(', '));
          setStatus(parts.join('  |  '), 'good');
        } catch (error) {
          if (!stale() && revision === soundRevision) setStatus('Sound companions unavailable: ' + safeError(error), 'bad');
        } finally {
          if (!stale() && revision === soundRevision) { soundPending = false; soundButton!.disabled = false; }
        }
      };
      try { await migrate(); }
      catch (error) {
        setReadOnly('The saved workspace could not be opened safely. Your original data was not changed: ' + safeError(error), null);
      }
      counter = Math.max(1, ...collection.seeds.map(seed => seed.n + 1));
      renderSaved();
      if (!current) generate();
      saveButton!.disabled = readOnly || !current;
      copyButton!.disabled = !current; exportButton!.disabled = !current;
      strangeOutput!.value = strangeInput!.value + '%';
      recoveryButton!.addEventListener('click', recoveryExport, { signal: listeners.signal });
      tumbleButton!.addEventListener('click', () => generate(), { signal: listeners.signal });
      remixButton!.addEventListener('click', () => generate(), { signal: listeners.signal });
      methodSelect!.addEventListener('change', () => generate(), { signal: listeners.signal });
      directionSelect!.addEventListener('change', () => generate(), { signal: listeners.signal });
      strangeInput!.addEventListener('input', () => { strangeOutput!.value = strangeInput!.value + '%'; }, { signal: listeners.signal });
      saveButton!.addEventListener('click', () => { void saveCurrent(); }, { signal: listeners.signal });
      copyButton!.addEventListener('click', () => { void copyCurrent(); }, { signal: listeners.signal });
      exportButton!.addEventListener('click', exportCurrent, { signal: listeners.signal });
      exportAllButton!.addEventListener('click', exportAll, { signal: listeners.signal });
      soundButton!.addEventListener('click', () => { void findSound(); }, { signal: listeners.signal });
      channel?.addEventListener('message', event => {
        const data = event.data as { type?: string; collection?: unknown } | null;
        if (!data || data.type !== 'updated' || savePending) return;
        try {
          const incoming = validateIdeaCollection(data.collection);
          if (ideaByteLength(JSON.stringify(incoming)) <= MAX_BYTES) { collection = incoming; renderSaved(); }
        } catch { /* Malformed cross-tab notices do not replace saved data. */ }
      });
      context.signal.addEventListener('abort', () => listeners.abort(), { once: true });
      root.dataset.ideaReady = 'true';
      return {
        pause() { soundRevision += 1; },
        resume() { /* No timers or audio run in the background. */ },
        async save() { /* Every mutation commits immediately. */ },
        dispose() {
          disposed = true; soundRevision += 1; listeners.abort(); channel?.close();
          delete root.dataset.ideaReady;
        },
      };
    },
  };
}
