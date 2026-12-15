import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';
import {
  createIdeaCollection, createIdeaSeed, ideaByteLength, ideaSeedCopyText,
  parseLegacyIdeaSeeds, validateIdeaCollection, findIdeaSoundCompanions,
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
function legacyIdeaSnapshot(rawValue: string | null): JsonValue {
  return { key: LEGACY_KEY, rawValue };
}
function createIdeaTumblerMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: IDEA_TUMBLER_MANIFEST.storage.owner,
    sourceId: `localStorage:${LEGACY_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: RECORD_ID,
    transformId: 'idea-tumbler-seeds.v1-to-collection.v2',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('The Idea Tumbler legacy snapshot must be an exact key/value object.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (source.key !== LEGACY_KEY || (source.rawValue !== null && typeof source.rawValue !== 'string')) {
        throw new Error('The Idea Tumbler legacy snapshot does not match the declared source key.');
      }
      const seeds = parseLegacyIdeaSeeds(source.rawValue as string | null);
      if (!seeds.length) throw new Error('The Idea Tumbler legacy collection has no saved seeds to import.');
      const collection = createIdeaCollection(seeds);
      if (ideaByteLength(JSON.stringify(collection)) > MAX_BYTES) {
        throw new RangeError('The imported Idea Tumbler collection exceeds the 64 KB workspace limit.');
      }
      return JSON.parse(JSON.stringify(collection)) as JsonValue;
    },
    validate(destinationPayload: JsonValue): void {
      const collection = validateIdeaCollection(destinationPayload);
      if (!collection.seeds.length || ideaByteLength(JSON.stringify(collection)) > MAX_BYTES) {
        throw new Error('The Idea Tumbler migration did not produce a valid saved collection.');
      }
    },
  };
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
      const migrationPanel = find<HTMLElement>('[data-idea-migration]');
      const migrationMessage = find<HTMLElement>('[data-idea-migration-message]');
      const migrationImportButton = find<HTMLButtonElement>('[data-idea-migration-import]');
      const migrationFreshButton = find<HTMLButtonElement>('[data-idea-migration-fresh]');
      const tumbleButton = find<HTMLButtonElement>('[data-action="idea-tumble"]');
      const remixButton = find<HTMLButtonElement>('[data-action="idea-remix"]');
      const saveButton = find<HTMLButtonElement>('[data-action="idea-save"]');
      const copyButton = find<HTMLButtonElement>('[data-action="idea-copy"]');
      const exportButton = find<HTMLButtonElement>('[data-action="idea-export"]');
      const exportAllButton = find<HTMLButtonElement>('[data-action="idea-export-all"]');
      const soundButton = find<HTMLButtonElement>('[data-action="idea-sound"]');
      const required = [titleOut,pitchOut,numberOut,formatOut,limitOut,firstOut,bridgeOut,testOut,twistOut,
        methodLabelOut,methodSelect,directionSelect,anchorInput,strangeInput,strangeOutput,savedList,status,
        recovery,recoveryMessage,recoveryButton,migrationPanel,migrationMessage,migrationImportButton,migrationFreshButton,
        tumbleButton,remixButton,saveButton,copyButton,exportButton,exportAllButton,soundButton];
      if (required.some(value => !value)) throw new Error('Idea Tumbler is missing a required interface element.');

      let collection = createIdeaCollection();
      let record: StoredRecord | null = null;
      let current: IdeaSeed | null = null;
      let readOnly = false, disposed = false, savePending = false, migrationPending = false;
      let recoveryRaw: string | null = null, recoverySource = LEGACY_KEY, counter = 1;
      let migrationPlan: OwnerMigrationPlan | null = null;
      let migrationPreview: OwnerMigrationPreview | null = null;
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
        migrationPending = false;
        delete root.dataset.ideaMigrationPending;
        migrationPanel!.hidden = true;
        tumbleButton!.disabled = true; remixButton!.disabled = true;
        migrationImportButton!.disabled = true; migrationFreshButton!.disabled = true;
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
        saveButton!.disabled = readOnly || savePending || migrationPending;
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
          remove.disabled = readOnly || savePending || migrationPending;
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
      const commitCollection = async (next: IdeaCollection): Promise<void> => {
        if (readOnly) throw new Error('The saved collection is read-only. Export its recovery copy before editing.');
        if (migrationPending) throw new Error('Choose whether to import the original saved seeds or start a fresh collection first.');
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
        if (seeds.length) {
          migrationPlan = createIdeaTumblerMigrationPlan(storage);
          migrationPreview = await previewOwnerMigration(migrationPlan, legacyIdeaSnapshot(legacy));
          if (migrationPreview.destinationSnapshot) {
            try {
              const concurrent = validateIdeaCollection(migrationPreview.destinationSnapshot.payload);
              record = migrationPreview.destinationSnapshot;
              collection = concurrent;
              migrationPlan = null;
              migrationPreview = null;
              setStatus('A saved collection created in another tab was preserved and loaded. The original seeds remain untouched.', 'good');
            } catch (error) {
              recoverySource = 'idea-tumbler/saved-seeds';
              setReadOnly('A collection created in another tab is invalid. Its contents were preserved and no migration was attempted: ' + safeError(error),
                JSON.stringify(migrationPreview.destinationSnapshot.payload));
            }
            return;
          }
          migrationPending = true;
          collection = initial;
          root.dataset.ideaMigrationPending = 'true';
          migrationMessage!.textContent = `A previous collection of ${seeds.length} saved seed(s) was found. Choose whether to import it into this workspace or start a fresh collection. The original saved-seeds key will remain unchanged, and an owner-scoped rollback copy will be saved before import.`;
          migrationPanel!.hidden = false;
          setStatus('Previous saved seeds found. Review the import choice before editing or saving.', 'good');
          return;
        }
        const created = await storage.compareAndPut(RECORD_ID, null, initial as unknown as JsonValue);
        if (created) {
          record = created; collection = initial;
          setStatus('Your local idea workspace is ready.', 'good');
          return;
        }
        const winner = await storage.getRecord(RECORD_ID);
        if (!winner) throw new Error('The workspace changed during first-use initialization. Reload before saving.');
        record = winner; collection = validateIdeaCollection(winner.payload);
        setStatus('A saved collection created in another tab was preserved and loaded.', 'good');
      };
      const generate = (override?: IdeaMethod) => {
        if (stale() || migrationPending) return;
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
        if (!current || savePending || readOnly || migrationPending) return;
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
        if (readOnly || savePending || migrationPending) return;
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
      const findSound = () => {
        if (!current) return;
        const result = findIdeaSoundCompanions(current.subject);
        if (!result) { setStatus('This seed has no usable subject word for sound discovery.', 'bad'); return; }
        const parts = ['Sound echoes for ' + result.target + ' · about ' + result.syllables + ' syllable(s)'];
        if (result.nearRhymes.length) parts.push('Near-rhymes: ' + result.nearRhymes.join(', '));
        else parts.push('No close ending match in the local word set.');
        if (result.alliterations.length) parts.push('Alliterations: ' + result.alliterations.join(', '));
        setStatus(parts.join('  |  ') + '  |  Approximate creative prompts, not pronunciation results.', 'good');
      };
      const readLegacySnapshot = (): JsonValue => {
        const value = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_KEY], {
          maxValueBytes: MAX_BYTES, maxTotalBytes: MAX_BYTES + 128,
        })[0]?.value ?? null;
        return legacyIdeaSnapshot(value);
      };
      const saveMigrationSafetySnapshot = async (snapshot: OwnerMigrationSafetySnapshot): Promise<void> => {
        const id = `migration-safety-${snapshot.sourceSnapshotSha256.slice(0, 12)}-${snapshot.destinationPayloadSha256.slice(0, 12)}`;
        const json = JSON.parse(JSON.stringify(snapshot)) as JsonValue;
        const matches = (value: JsonValue): boolean => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
          const saved = value as { [key: string]: JsonValue };
          return saved.format === snapshot.format &&
            saved.formatVersion === snapshot.formatVersion &&
            saved.ownerAppId === snapshot.ownerAppId &&
            saved.destinationNamespace === snapshot.destinationNamespace &&
            saved.destinationRecordId === snapshot.destinationRecordId &&
            saved.sourceSnapshotSha256 === snapshot.sourceSnapshotSha256 &&
            saved.destinationPayloadSha256 === snapshot.destinationPayloadSha256 &&
            JSON.stringify(saved.sourceSnapshot) === JSON.stringify(snapshot.sourceSnapshot) &&
            JSON.stringify(saved.previousDestinationRecord) === JSON.stringify(snapshot.previousDestinationRecord);
        };
        const inserted = await storage.compareAndPut(id, null, json);
        if (!inserted) {
          const existing = await storage.getRecord(id);
          if (!existing || !matches(existing.payload)) {
            throw new Error('The Idea Tumbler safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack ||
            readBack.ownerAppId !== IDEA_TUMBLER_MANIFEST.storage.owner ||
            readBack.namespace !== IDEA_TUMBLER_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== IDEA_TUMBLER_MANIFEST.storage.schemaVersion ||
            !matches(readBack.payload)) {
          throw new Error('The Idea Tumbler safety snapshot failed owner/schema/payload read-back.');
        }
      };
      const finishCollectionSelection = (nextRecord: StoredRecord, nextCollection: IdeaCollection, message: string): void => {
        record = nextRecord;
        collection = nextCollection;
        migrationPending = false;
        delete root.dataset.ideaMigrationPending;
        migrationPanel!.hidden = true;
        migrationImportButton!.disabled = false;
        migrationFreshButton!.disabled = false;
        tumbleButton!.disabled = false;
        remixButton!.disabled = false;
        counter = currentNumber();
        renderSaved();
        if (!current) generate();
        saveButton!.disabled = readOnly || savePending || !current;
        setStatus(message, 'good');
      };
      const importLegacySeeds = async (): Promise<void> => {
        if (stale() || !migrationPending || !migrationPlan || !migrationPreview) return;
        migrationImportButton!.disabled = true;
        migrationFreshButton!.disabled = true;
        setStatus('Checking the original collection and saving a recovery snapshot...', 'normal');
        try {
          const result = await executeOwnerMigration(migrationPlan, migrationPreview, {
            approved: true,
            readSourceSnapshot: async () => readLegacySnapshot(),
            persistSafetySnapshot: saveMigrationSafetySnapshot,
          });
          const imported = validateIdeaCollection(result.record.payload);
          if (!imported.seeds.length || ideaByteLength(JSON.stringify(imported)) > MAX_BYTES) {
            throw new Error('The imported collection failed the Idea Tumbler collection validator.');
          }
          finishCollectionSelection(
            result.record,
            imported,
            'Previous saved seeds imported and verified. A same-owner rollback copy was saved; the original key is unchanged.',
          );
        } catch (error) {
          const message = safeError(error);
          const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
          if (stalePreview) {
            migrationImportButton!.disabled = true;
            migrationFreshButton!.disabled = false;
            setStatus('The original collection or new workspace changed after review. Reload to review the current data; nothing was overwritten.', 'bad');
          } else {
            migrationImportButton!.disabled = false;
            migrationFreshButton!.disabled = false;
            setStatus('Import did not complete. The original saved seeds were left untouched. You can retry or start fresh. ' + message, 'bad');
          }
          console.error('[CURIOID] Idea Tumbler migration:', error);
        }
      };
      const startFreshCollection = async (): Promise<void> => {
        if (stale() || !migrationPending) return;
        migrationImportButton!.disabled = true;
        migrationFreshButton!.disabled = true;
        try {
          const fresh = createIdeaCollection();
          const created = await storage.compareAndPut(RECORD_ID, null, fresh as unknown as JsonValue);
          if (created) {
            finishCollectionSelection(created, fresh, 'A fresh Idea Tumbler collection is ready. The original saved seeds remain untouched.');
            return;
          }
          const existing = await storage.getRecord(RECORD_ID);
          if (existing) {
            try {
              const concurrent = validateIdeaCollection(existing.payload);
              finishCollectionSelection(existing, concurrent, 'A collection created in another tab was preserved and loaded.');
            } catch (error) {
              recoverySource = 'idea-tumbler/saved-seeds';
              setReadOnly('A collection created in another tab is invalid. Its contents were preserved and no replacement was attempted: ' + safeError(error),
                JSON.stringify(existing.payload));
            }
          } else {
            throw new Error('The saved-seed destination changed during first-use setup. Reload to review the current data.');
          }
        } catch (error) {
          migrationImportButton!.disabled = false;
          migrationFreshButton!.disabled = false;
          setStatus('A fresh collection could not be created. Your previous seeds remain untouched. ' + safeError(error), 'bad');
        }
      };
      migrationImportButton!.addEventListener('click', () => { void importLegacySeeds(); }, { signal: listeners.signal });
      migrationFreshButton!.addEventListener('click', () => { void startFreshCollection(); }, { signal: listeners.signal });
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
      tumbleButton!.disabled = migrationPending || readOnly;
      remixButton!.disabled = migrationPending || readOnly;
      tumbleButton!.addEventListener('click', () => generate(), { signal: listeners.signal });
      remixButton!.addEventListener('click', () => generate(), { signal: listeners.signal });
      methodSelect!.addEventListener('change', () => generate(), { signal: listeners.signal });
      directionSelect!.addEventListener('change', () => generate(), { signal: listeners.signal });
      strangeInput!.addEventListener('input', () => { strangeOutput!.value = strangeInput!.value + '%'; }, { signal: listeners.signal });
      saveButton!.addEventListener('click', () => { void saveCurrent(); }, { signal: listeners.signal });
      copyButton!.addEventListener('click', () => { void copyCurrent(); }, { signal: listeners.signal });
      exportButton!.addEventListener('click', exportCurrent, { signal: listeners.signal });
      exportAllButton!.addEventListener('click', exportAll, { signal: listeners.signal });
      soundButton!.addEventListener('click', findSound, { signal: listeners.signal });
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
        pause() { /* Sound suggestions are synchronous and local. */ },
        resume() { /* No timers or audio run in the background. */ },
        async save() { /* Every mutation commits immediately. */ },
        dispose() {
          disposed = true; listeners.abort(); channel?.close();
          delete root.dataset.ideaReady;
        },
      };
    },
  };
}
