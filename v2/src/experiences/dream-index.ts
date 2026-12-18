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
import { DREAM_LOCATIONS } from './dream-index-data.ts';
import {
  emptyDreamNotebook,
  mergeLegacyDreamNotebooks,
  normalizeDreamNotebook,
  parseLegacyDreamNotebook,
  type DreamNotebook,
} from './dream-index-state.ts';

const LEGACY_CURRENT_KEY = 'curioid-dream-index-fragments-v3';
const LEGACY_PREVIOUS_KEY = 'curioid-dream-index-fragments-v2';
const SAVE_LOCK = 'curioid:dream-index:notebook:v1';
const RECORD_ID = 'notebook';

export const DREAM_INDEX_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'dream-index',
  title: 'Dream Index',
  summary: 'An atlas of places you almost remember. Follow small clues, collect fragments, and move through an atmosphere that changes with every location.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'web-experiments',
  entry: 'dream-index',
  routeAliases: ['dream-index', 'original.html#curioid=dream-index'],
  capabilities: ['storage', 'audio'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'dream-index',
    namespace: 'dream-index/notebook',
    schemaVersion: 1,
    migrationIds: ['dream-index-fragments-v3', 'dream-index-fragments-v2'],
    legacySources: [
      { kind: 'local-storage', name: LEGACY_CURRENT_KEY, access: 'read-only', notes: 'Current legacy notebook. Import only after explicit owner approval; never overwrite or remove.' },
      { kind: 'local-storage', name: LEGACY_PREVIOUS_KEY, access: 'read-only', notes: 'Previous notebook fallback used only when the current legacy notebook has no saved fragments. Import only after explicit owner approval.' },
    ] as const,
  },
  nestedModeIds: [] as const,
} satisfies ExperienceManifest);

interface DreamStoredPayload {
  readonly notebook: DreamNotebook;
  readonly source: string;
}

function dreamLegacySnapshot(currentRaw: string | null, previousRaw: string | null): JsonValue {
  return {
    keys: [LEGACY_CURRENT_KEY, LEGACY_PREVIOUS_KEY],
    currentRaw,
    previousRaw,
  };
}

function createDreamIndexMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: DREAM_INDEX_MANIFEST.storage.owner,
    sourceId: `localStorage:${LEGACY_CURRENT_KEY}|${LEGACY_PREVIOUS_KEY}`,
    sourceSchemaVersion: 3,
    destination: storage,
    destinationRecordId: RECORD_ID,
    transformId: 'dream-index-notebook.v3-v2-to-v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('The Dream Index legacy snapshot must be an exact two-key record.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (!Array.isArray(source.keys) || source.keys.length !== 2 ||
          source.keys[0] !== LEGACY_CURRENT_KEY || source.keys[1] !== LEGACY_PREVIOUS_KEY ||
          (source.currentRaw !== null && typeof source.currentRaw !== 'string') ||
          (source.previousRaw !== null && typeof source.previousRaw !== 'string')) {
        throw new Error('The Dream Index snapshot does not match the declared v3/v2 source keys.');
      }
      const currentRaw = source.currentRaw as string | null;
      const previousRaw = source.previousRaw as string | null;
      let notebook: DreamNotebook;
      let sourceVersion: string;
      if (currentRaw !== null) {
        const current = parseLegacyDreamNotebook(currentRaw, DREAM_LOCATIONS.length);
        notebook = current;
        sourceVersion = 'legacy-read-only-migration-v3';
        if (current.kept.length === 0 && previousRaw !== null) {
          notebook = mergeLegacyDreamNotebooks(currentRaw, previousRaw, DREAM_LOCATIONS.length);
        }
      } else {
        notebook = parseLegacyDreamNotebook(previousRaw, DREAM_LOCATIONS.length);
        sourceVersion = 'legacy-read-only-migration-v2';
      }
      return JSON.parse(JSON.stringify({ notebook, source: sourceVersion })) as JsonValue;
    },
    validate(destinationPayload: JsonValue): void {
      if (!destinationPayload || typeof destinationPayload !== 'object' || Array.isArray(destinationPayload)) {
        throw new TypeError('The imported Dream Index notebook must be an object.');
      }
      const payload = destinationPayload as { [key: string]: JsonValue };
      if (!['legacy-read-only-migration-v3', 'legacy-read-only-migration-v2'].includes(String(payload.source))) {
        throw new Error('The Dream Index migration source marker is invalid.');
      }
      normalizeDreamNotebook(payload.notebook, DREAM_LOCATIONS.length);
    },
  };
}

export function createDreamIndexModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const need = <T extends HTMLElement>(selector: string): T => {
        const node = root.querySelector<T>(selector);
        if (!node) throw new Error('Dream Index is missing ' + selector + '.');
        return node;
      };

      const art = need<HTMLElement>('[data-dream-art]');
      const captionIndex = need<HTMLElement>('[data-dream-index]');
      const captionTitle = need<HTMLElement>('[data-dream-title]');
      const copy = need<HTMLElement>('[data-dream-copy]');
      const fragment = need<HTMLElement>('[data-dream-fragment]');
      const hotspots = need<HTMLElement>('[data-dream-hotspots]');
      const map = need<HTMLElement>('[data-dream-map]');
      const keptReadout = need<HTMLElement>('[data-dream-kept]');
      const visitedReadout = need<HTMLElement>('[data-dream-visited]');
      const stateReadout = need<HTMLElement>('[data-dream-state]');
      const layout = need<HTMLElement>('[data-dream-layout]');
      const migrationPanel = need<HTMLElement>('[data-dream-migration]');
      const migrationMessage = need<HTMLElement>('[data-dream-migration-message]');
      const migrationImportButton = need<HTMLButtonElement>('[data-dream-migration-import]');
      const migrationFreshButton = need<HTMLButtonElement>('[data-dream-migration-fresh]');
      const soundButton = need<HTMLButtonElement>('[data-action="dream-sound"]');
      const soundStatus = need<HTMLElement>('[data-dream-audio-status]');
      const keepButton = need<HTMLButtonElement>('[data-action="dream-keep"]');
      const exportButton = need<HTMLButtonElement>('[data-action="dream-export"]');
      const clearButton = need<HTMLButtonElement>('[data-action="dream-clear"]');
      const haze = need<HTMLInputElement>('[data-range="dream-haze"]');
      const drift = need<HTMLInputElement>('[data-range="dream-drift"]');
      const grain = need<HTMLInputElement>('[data-range="dream-grain"]');

      let notebook = emptyDreamNotebook();
      let currentIndex = 0;
      let currentFragment = '';
      let currentRevision: string | null = null;
      let canWrite = true;
      let disposed = false;
      let pendingSave: Promise<boolean> = Promise.resolve(true);
      let recoveryRaw: string | null = null;
      let recoveryKey = '';
      let migrationSource = 'native-2.1';
      let migrationPending = false;
      let migrationPlan: OwnerMigrationPlan | null = null;
      let migrationPreview: OwnerMigrationPreview | null = null;
      let audioContext: AudioContext | null = null;
      let audioMaster: GainNode | null = null;
      let audioNodes: Array<OscillatorNode | AudioBufferSourceNode> = [];
      let audioCloseTimer = 0;

      const setState = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        stateReadout.textContent = message;
        stateReadout.dataset.tone = tone;
      };
      const updateRecord = () => {
        keptReadout.textContent = String(notebook.kept.length);
        visitedReadout.textContent = notebook.visited.length + ' / ' + DREAM_LOCATIONS.length;
      };
      const download = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.hidden = true;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      };
      const snapshot = (): DreamNotebook => ({
        kept: notebook.kept.map(item => [item[0], item[1], item[2]]),
        visited: [...notebook.visited],
        lastIndex: currentIndex,
      });
      const storedPayload = (): DreamStoredPayload => ({
        notebook: snapshot(),
        source: migrationSource,
      });

      const loadAppRecord = async (): Promise<boolean> => {
        const record = await storage.getRecord(RECORD_ID);
        if (!record) return false;
        const payload = record.payload as unknown as { notebook?: unknown; source?: unknown };
        if (!payload || typeof payload !== 'object' || !('notebook' in payload) || typeof payload.source !== 'string') {
          throw new Error('The Dream Index 2.1 notebook record is malformed. Its original bytes remain in local storage.');
        }
        notebook = normalizeDreamNotebook(payload.notebook, DREAM_LOCATIONS.length);
        currentIndex = notebook.lastIndex;
        currentRevision = record.updatedAt;
        migrationSource = typeof payload.source === 'string' ? payload.source : 'native-2.1';
        setState('Your 2.1 notebook is ready. The original notebook keys remain untouched.', 'good');
        return true;
      };

      const persist = (): Promise<boolean> => {
        if (!canWrite || migrationPending || disposed) return Promise.resolve(false);
        const payload = storedPayload();
        pendingSave = pendingSave.then(async () => {
          const commit = async (): Promise<boolean> => {
            const saved = await storage.compareAndPut(RECORD_ID, currentRevision, payload as unknown as import('../lib/storage/model.ts').JsonValue);
            if (!saved) {
              const latest = await storage.getRecord(RECORD_ID);
              if (latest) {
                currentRevision = latest.updatedAt;
                canWrite = false;
                setState('Another tab saved a newer notebook. This tab is now read-only. Export local notes before leaving.', 'bad');
              } else {
                canWrite = false;
                setState('The notebook save lost a storage race. The original record was preserved; export your notes.', 'bad');
              }
              return false;
            }
            currentRevision = saved.updatedAt;
            return true;
          };
          try {
            const locks = window.navigator.locks;
            return locks?.request
              ? await locks.request(SAVE_LOCK, { mode: 'exclusive' }, commit)
              : await commit();
          } catch (error) {
            canWrite = false;
            setState('The notebook could not be saved safely. Your previous record was preserved. Export your notes.', 'bad');
            console.error('[CURIOID] Dream Index save failed:', error);
            return false;
          }
        });
        return pendingSave;
      };

      const readDreamLegacySnapshot = (): { readonly currentRaw: string | null; readonly previousRaw: string | null } => {
        const values = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_CURRENT_KEY, LEGACY_PREVIOUS_KEY]);
        return {
          currentRaw: values.find(item => item.key === LEGACY_CURRENT_KEY)?.value ?? null,
          previousRaw: values.find(item => item.key === LEGACY_PREVIOUS_KEY)?.value ?? null,
        };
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
            throw new Error('The Dream Index safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack || readBack.ownerAppId !== DREAM_INDEX_MANIFEST.storage.owner ||
            readBack.namespace !== DREAM_INDEX_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== DREAM_INDEX_MANIFEST.storage.schemaVersion ||
            !matches(readBack.payload)) {
          throw new Error('The Dream Index safety snapshot failed owner/schema/payload read-back.');
        }
      };

      const finishNotebookSelection = (record: StoredRecord, message: string): void => {
        const payload = record.payload as unknown as DreamStoredPayload;
        if (!payload || typeof payload !== 'object' || typeof payload.source !== 'string') {
          throw new Error('The selected Dream Index notebook has an invalid source marker.');
        }
        notebook = normalizeDreamNotebook(payload.notebook, DREAM_LOCATIONS.length);
        currentIndex = notebook.lastIndex;
        currentRevision = record.updatedAt;
        migrationSource = payload.source;
        canWrite = true;
        migrationPending = false;
        layout.inert = false;
        migrationPanel.hidden = true;
        migrationImportButton.disabled = false;
        migrationFreshButton.disabled = false;
        setState(message, 'good');
        render();
      };

      const importLegacyNotebook = async (): Promise<void> => {
        if (disposed || !migrationPending || !migrationPlan || !migrationPreview) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        setState('Checking both original notebooks and saving a recovery snapshot...', 'normal');
        try {
          const result = await executeOwnerMigration(migrationPlan, migrationPreview, {
            approved: true,
            readSourceSnapshot: async () => {
              const values = readDreamLegacySnapshot();
              return dreamLegacySnapshot(values.currentRaw, values.previousRaw);
            },
            persistSafetySnapshot: saveMigrationSafetySnapshot,
          });
          const payload = result.record.payload as unknown as DreamStoredPayload;
          const verified = normalizeDreamNotebook(payload.notebook, DREAM_LOCATIONS.length);
          if (!['legacy-read-only-migration-v3', 'legacy-read-only-migration-v2'].includes(payload.source)) {
            throw new Error('The imported Dream Index notebook failed its owner-specific source validator.');
          }
          notebook = verified;
          currentIndex = verified.lastIndex;
          finishNotebookSelection(
            result.record,
            'Previous notebook imported and verified. A same-owner rollback copy was saved; both original keys are unchanged.',
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown migration error.';
          const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
          if (stalePreview) {
            migrationImportButton.disabled = true;
            migrationFreshButton.disabled = false;
            setState('The original notebook or new profile changed after review. Reload to review current data, or start fresh; nothing was overwritten.', 'bad');
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setState('Import did not complete. Both original notebooks were left untouched. You can retry or start fresh. ' + message, 'bad');
          }
          console.error('[CURIOID] Dream Index migration:', error);
        }
      };

      const startFreshNotebook = async (): Promise<void> => {
        if (disposed || !migrationPending) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        try {
          const freshPayload: DreamStoredPayload = {
            notebook: emptyDreamNotebook(),
            source: 'native-2.1-fresh',
          };
          const created = await storage.compareAndPut(
            RECORD_ID,
            null,
            JSON.parse(JSON.stringify(freshPayload)) as JsonValue,
          );
          if (created) {
            const readBack = await storage.getRecord(RECORD_ID);
            if (!readBack || readBack.updatedAt !== created.updatedAt ||
                readBack.ownerAppId !== DREAM_INDEX_MANIFEST.storage.owner ||
                readBack.namespace !== DREAM_INDEX_MANIFEST.storage.namespace ||
                readBack.schemaVersion !== DREAM_INDEX_MANIFEST.storage.schemaVersion) {
              throw new Error('The fresh Dream Index notebook failed owner/schema/revision read-back.');
            }
            finishNotebookSelection(readBack, 'A fresh Dream Index notebook is ready. Both original notebooks remain untouched.');
            return;
          }
          const existing = await storage.getRecord(RECORD_ID);
          if (existing) {
            const payload = existing.payload as unknown as { notebook?: unknown; source?: unknown };
            try {
              if (!payload || typeof payload !== 'object' || !('notebook' in payload) || typeof payload.source !== 'string') {
                throw new Error('The concurrent notebook source marker is invalid.');
              }
              normalizeDreamNotebook(payload.notebook, DREAM_LOCATIONS.length);
              finishNotebookSelection(existing, 'A notebook created in another tab was preserved and loaded.');
            } catch {
              canWrite = false;
              migrationPending = false;
              layout.inert = false;
              migrationPanel.hidden = true;
              setState('A notebook created in another tab is invalid. Its contents were preserved and no replacement was attempted.', 'bad');
            }
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setState('A fresh notebook could not be created. Both original notebooks remain untouched.', 'bad');
          }
        } catch (error) {
          migrationImportButton.disabled = false;
          migrationFreshButton.disabled = false;
          setState('A fresh notebook could not be created. The original notebooks remain untouched. ' + (error instanceof Error ? error.message : 'Unknown storage error.'), 'bad');
        }
      };

      migrationImportButton.addEventListener('click', () => { void importLegacyNotebook(); }, { signal: context.signal });
      migrationFreshButton.addEventListener('click', () => { void startFreshNotebook(); }, { signal: context.signal });

      const restore = async () => {
        let storageUnavailable = '';
        try {
          if (await loadAppRecord()) return;
        } catch (error) {
          canWrite = false;
          storageUnavailable = String(error instanceof Error ? error.message : error);
          console.warn('[CURIOID] Dream Index 2.1 storage is unavailable:', error);
        }

        let values: { readonly currentRaw: string | null; readonly previousRaw: string | null };
        try {
          values = readDreamLegacySnapshot();
        } catch (error) {
          canWrite = false;
          setState('Legacy notebook access is unavailable. The atlas is open in read-only mode.', 'bad');
          console.warn('[CURIOID] Dream Index legacy read was unavailable:', error);
          return;
        }
        const { currentRaw, previousRaw } = values;
        try {
          if (currentRaw !== null) {
            const currentNotebook = parseLegacyDreamNotebook(currentRaw, DREAM_LOCATIONS.length);
            notebook = currentNotebook;
            migrationSource = 'legacy-read-only-migration-v3';
            if (currentNotebook.kept.length === 0 && previousRaw !== null) {
              try {
                notebook = mergeLegacyDreamNotebooks(currentRaw, previousRaw, DREAM_LOCATIONS.length);
              } catch (error) {
                canWrite = false;
                recoveryRaw = previousRaw;
                recoveryKey = LEGACY_PREVIOUS_KEY;
                setState('The previous notebook needs recovery. Its original contents have not been changed. Export the raw record before editing.', 'bad');
                console.warn('[CURIOID] Previous Dream Index notebook needs recovery:', error);
                return;
              }
            }
          } else {
            notebook = parseLegacyDreamNotebook(previousRaw, DREAM_LOCATIONS.length);
            migrationSource = previousRaw === null ? 'native-2.1' : 'legacy-read-only-migration-v2';
          }
          currentIndex = notebook.lastIndex;
        } catch (error) {
          canWrite = false;
          recoveryRaw = currentRaw ?? previousRaw;
          recoveryKey = currentRaw !== null ? LEGACY_CURRENT_KEY : LEGACY_PREVIOUS_KEY;
          notebook = emptyDreamNotebook();
          currentIndex = 0;
          setState('A saved notebook needs recovery. Its original contents have not been changed. Export the raw record before editing.', 'bad');
          console.warn('[CURIOID] Dream Index legacy notebook needs recovery:', error);
          return;
        }

        if (storageUnavailable) {
          canWrite = false;
          setState('Your original notebook is readable, but CURIOID 2.1 storage is unavailable. Export notes before leaving. ' + storageUnavailable, 'bad');
          return;
        }
        if (!canWrite) return;
        const hasLegacy = currentRaw !== null || previousRaw !== null;
        if (hasLegacy) {
          try {
            migrationPlan = createDreamIndexMigrationPlan(storage);
            const sourceSnapshot = dreamLegacySnapshot(currentRaw, previousRaw);
            migrationPreview = await previewOwnerMigration(migrationPlan, sourceSnapshot);
            if (migrationPreview.destinationSnapshot) {
              if (await loadAppRecord()) return;
              migrationPreview = await previewOwnerMigration(migrationPlan, sourceSnapshot);
              if (migrationPreview.destinationSnapshot) {
                canWrite = false;
                setState('The Dream Index destination changed while opening. Reload to review the saved notebook; no data was written.', 'bad');
                return;
              }
            }
            const previewPayload = migrationPreview.destinationPayload as unknown as DreamStoredPayload;
            notebook = normalizeDreamNotebook(previewPayload.notebook, DREAM_LOCATIONS.length);
            currentIndex = notebook.lastIndex;
            migrationSource = previewPayload.source;
            canWrite = false;
            migrationPending = true;
            layout.inert = true;
            migrationMessage.textContent = `A previous notebook with ${notebook.kept.length} saved fragment${notebook.kept.length === 1 ? '' : 's'} and ${notebook.visited.length} visited place${notebook.visited.length === 1 ? '' : 's'} was found. Choose whether to import it into CURIOID 2.1 or start fresh. Both original keys will remain unchanged, and an owner-scoped rollback copy will be saved before import.`;
            migrationPanel.hidden = false;
            setState('Previous notebook found. Review the import choice before continuing.', 'normal');
          } catch (error) {
            canWrite = false;
            recoveryRaw = currentRaw ?? previousRaw;
            recoveryKey = currentRaw !== null ? LEGACY_CURRENT_KEY : LEGACY_PREVIOUS_KEY;
            setState('The original notebook could not be prepared safely for migration. Its contents remain unchanged. Export the raw record before editing. ' + (error instanceof Error ? error.message : 'Unknown migration error.'), 'bad');
            console.warn('[CURIOID] Dream Index migration preview failed:', error);
          }
        } else {
          setState('28 places are ready. Fragments are saved only in your browser.', 'normal');
        }
      };
      const makeGeometry = (scene: string): HTMLElement => {
        const geometry = document.createElement('div');
        geometry.className = 'dream-geometry geom-' + scene;
        const shapes: string[][] = [
          ['dream-sun'], ['dream-ground'], ['dream-arch'], ['dream-window'], ['dream-door'],
          ['dream-dust', 'd1'], ['dream-dust', 'd2'], ['dream-building', 'b1'],
          ['dream-building', 'b2'], ['dream-stair'], ['dream-reflection'], ['dream-figure'],
          ['dream-geometry-grain'],
        ];
        for (const names of shapes) {
          const shape = document.createElement('span');
          shape.classList.add(...names);
          shape.setAttribute('aria-hidden', 'true');
          geometry.append(shape);
        }
        return geometry;
      };

      const renderMap = () => {
        const stops = document.createDocumentFragment();
        DREAM_LOCATIONS.forEach((location, index) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'dream-map-stop';
          button.dataset.dreamGo = String(index);
          button.classList.toggle('active', index === currentIndex);
          button.classList.toggle('visited', notebook.visited.includes(index));
          button.setAttribute('aria-label', 'Visit location ' + (index + 1) + ': ' + location.title);
          button.setAttribute('aria-current', index === currentIndex ? 'location' : 'false');
          button.setAttribute('aria-pressed', String(index === currentIndex));
          button.title = location.title;
          const number = document.createElement('span');
          number.textContent = String(index + 1).padStart(2, '0');
          button.append(number);
          stops.append(button);
        });
        map.replaceChildren(stops);
      };

      const applyAtmosphere = () => {
        const h = Number(haze.value) / 100;
        const d = Number(drift.value) / 100;
        const g = Number(grain.value) / 100;
        art.style.setProperty('--dream-haze', String(h));
        art.style.setProperty('--dream-drift-duration', String(14 - d * 10) + 's');
        art.style.setProperty('--dream-grain-opacity', String(0.025 + g * 0.3));
        art.style.setProperty('--dream-dust-speed', String(18 - d * 13) + 's');
        const output = root.querySelector<HTMLOutputElement>('[data-dream-value="haze"]');
        if (output) output.value = Math.round(h * 100) + '%';
        const driftOutput = root.querySelector<HTMLOutputElement>('[data-dream-value="drift"]');
        if (driftOutput) driftOutput.value = Math.round(d * 100) + '%';
        const grainOutput = root.querySelector<HTMLOutputElement>('[data-dream-value="grain"]');
        if (grainOutput) grainOutput.value = Math.round(g * 100) + '%';
      };

      const render = () => {
        const location = DREAM_LOCATIONS[currentIndex];
        if (!location) return;
        if (!notebook.visited.includes(currentIndex)) notebook.visited.push(currentIndex);
        notebook.lastIndex = currentIndex;
        currentFragment = location.fragment;
        captionIndex.textContent = 'LOCATION ' + String(currentIndex + 1).padStart(2, '0') + ' / ' + String(DREAM_LOCATIONS.length).padStart(2, '0');
        captionTitle.textContent = location.title;
        copy.textContent = location.copy;
        fragment.textContent = currentFragment;
        art.replaceChildren(makeGeometry(location.scene));
        art.dataset.scene = location.scene;
        art.classList.remove('inspect-1', 'inspect-2', 'inspect-3');

        const hotspotButtons = document.createDocumentFragment();
        const hotspotLabels = ['Inspect the near detail', 'Inspect the middle distance', 'Inspect the far detail'];
        location.spots.forEach((_spot, index) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'dream-hotspot';
          button.dataset.hot = String(index);
          button.setAttribute('aria-pressed', 'false');
          const label = document.createElement('span');
          label.className = 'dream-hotspot-label';
          label.textContent = hotspotLabels[index] ?? ('Inspect detail ' + (index + 1));
          const number = document.createElement('strong');
          number.textContent = String(index + 1).padStart(2, '0');
          button.append(label, number);
          hotspotButtons.append(button);
        });
        hotspots.replaceChildren(hotspotButtons);
        renderMap();
        updateRecord();
        void persist();
      };

      map.addEventListener('click', event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest<HTMLButtonElement>('[data-dream-go]');
        if (!button || !map.contains(button)) return;
        const next = Number(button.dataset.dreamGo);
        if (!Number.isInteger(next) || next < 0 || next >= DREAM_LOCATIONS.length) return;
        currentIndex = next;
        render();
      });
      hotspots.addEventListener('click', event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest<HTMLButtonElement>('[data-hot]');
        if (!button || !hotspots.contains(button)) return;
        const index = Number(button.dataset.hot);
        const location = DREAM_LOCATIONS[currentIndex];
        if (!location || !Number.isInteger(index) || index < 0 || index >= location.spots.length) return;
        currentFragment = location.spots[index] ?? location.fragment;
        fragment.textContent = currentFragment;
        hotspots.querySelectorAll<HTMLButtonElement>('[data-hot]').forEach((item, itemIndex) => {
          const selected = itemIndex === index;
          item.classList.toggle('selected', selected);
          item.setAttribute('aria-pressed', String(selected));
        });
        art.classList.remove('inspect-1', 'inspect-2', 'inspect-3');
        art.classList.add('inspect-' + (index + 1));
        const geometry = art.querySelector<HTMLElement>('.dream-geometry');
        if (geometry) geometry.style.setProperty('--inspection', String(index + 1));
      });

      root.querySelector('[data-action="dream-prev"]')?.addEventListener('click', () => {
        currentIndex = (currentIndex - 1 + DREAM_LOCATIONS.length) % DREAM_LOCATIONS.length;
        render();
      });
      root.querySelector('[data-action="dream-next"]')?.addEventListener('click', () => {
        currentIndex = (currentIndex + 1) % DREAM_LOCATIONS.length;
        render();
      });
      root.querySelector('[data-action="dream-random"]')?.addEventListener('click', () => {
        if (DREAM_LOCATIONS.length < 2) return;
        let next = currentIndex;
        while (next === currentIndex) next = Math.floor(Math.random() * DREAM_LOCATIONS.length);
        currentIndex = next;
        render();
      });
      keepButton.addEventListener('click', async () => {
        if (!canWrite) {
          setState('Notebook is read-only. Export the local notes or raw recovery record before leaving.', 'bad');
          return;
        }
        const location = DREAM_LOCATIONS[currentIndex];
        if (!location) return;
        if (notebook.kept.some(item => item[0] === location.title && item[2] === currentFragment)) {
          setState('That exact fragment is already in your notebook.', 'normal');
          return;
        }
        const previous = snapshot();
        notebook.kept.push([location.title, location.copy, currentFragment]);
        notebook.kept = notebook.kept.slice(-80);
        updateRecord();
        const saved = await persist();
        if (saved) setState('Fragment saved to your browser notebook.', 'good');
        else {
          notebook = {
            kept: previous.kept,
            visited: previous.visited,
            lastIndex: currentIndex,
          };
          updateRecord();
        }
      });

      exportButton.addEventListener('click', () => {
        if (recoveryRaw !== null) {
          const recovery = JSON.stringify({ key: recoveryKey, raw: recoveryRaw, currentNotebook: snapshot() }, null, 2);
          download(new Blob([recovery], { type: 'application/json' }),
            'dream-index-raw-recovery-' + new Date().toISOString().slice(0, 10) + '.json');
          setState('The original raw record and any readable notes were exported without changing them.', 'good');
          return;
        }
        const body = notebook.kept.length
          ? notebook.kept.map((item, index) => String(index + 1).padStart(2, '0') + ' · ' + item[0] + '\n' + item[1] + '\n\n' + item[2]).join('\n\n')
          : 'No fragments collected yet.';
        download(new Blob(['CURIOID / DREAM INDEX NOTEBOOK\n' + new Date().toLocaleDateString() + '\n\n' + body], {
          type: 'text/plain;charset=utf-8',
        }), 'dream-index-notes.txt');
      });

      clearButton.addEventListener('click', async () => {
        if (!canWrite) {
          setState('Notebook is read-only. Its previous contents were preserved.', 'bad');
          return;
        }
        if (!notebook.kept.length) {
          setState('Your notebook is already empty.', 'normal');
          return;
        }
        if (!window.confirm('Clear saved dream fragments from the CURIOID 2.0 notebook? Original legacy records are never changed.')) return;
        const previous = snapshot();
        notebook.kept = [];
        updateRecord();
        clearButton.disabled = true;
        const saved = await persist();
        clearButton.disabled = false;
        if (saved) setState('Notebook cleared. The 28-place atlas remains unchanged.', 'good');
        else {
          notebook = { kept: previous.kept, visited: previous.visited, lastIndex: currentIndex };
          updateRecord();
        }
      });

      const setAudioStatus = (message: string) => { soundStatus.textContent = message; };
      const stopRoomTone = async () => {
        if (audioCloseTimer) {
          window.clearTimeout(audioCloseTimer);
          audioCloseTimer = 0;
        }
        const contextToClose = audioContext;
        const master = audioMaster;
        const nodes = audioNodes.slice();
        audioContext = null;
        audioMaster = null;
        audioNodes = [];
        soundButton.textContent = '♫ Follow a sound';
        soundButton.setAttribute('aria-pressed', 'false');
        setAudioStatus('ROOM TONE / OFF');
        if (!contextToClose) return;
        try {
          const now = contextToClose.currentTime;
          if (master) {
            master.gain.cancelScheduledValues(now);
            master.gain.setValueAtTime(master.gain.value, now);
            master.gain.linearRampToValueAtTime(0, now + 0.22);
          }
          nodes.forEach(node => {
            try { node.stop(now + 0.25); } catch { /* a source may already have stopped */ }
          });
          audioCloseTimer = window.setTimeout(() => {
            void contextToClose.close().catch(() => undefined);
            audioCloseTimer = 0;
          }, 320);
        } catch {
          try { await contextToClose.close(); } catch { /* context already closed */ }
        }
      };

      const startRoomTone = async () => {
        if (audioContext) {
          await stopRoomTone();
          return;
        }
        const prefixedAudioContext = Reflect.get(window, 'webkitAudioContext') as typeof AudioContext | undefined;
        const AC = window.AudioContext || prefixedAudioContext;
        if (!AC) {
          setAudioStatus('AUDIO UNAVAILABLE IN THIS BROWSER');
          setState('This browser does not support local room tone.', 'bad');
          return;
        }
        soundButton.disabled = true;
        setAudioStatus('ROOM TONE / STARTING');
        try {
          const ctx = new AC({ latencyHint: 'interactive' });
          audioContext = ctx;
          audioNodes = [];
          const master = ctx.createGain();
          audioMaster = master;
          master.gain.value = 0.0001;
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.value = -22;
          compressor.knee.value = 18;
          compressor.ratio.value = 3;
          compressor.attack.value = 0.02;
          compressor.release.value = 0.35;
          master.connect(compressor);
          compressor.connect(ctx.destination);

          const location = DREAM_LOCATIONS[currentIndex];
          const rootHz = 135 + (currentIndex % 7) * 13;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 1250;
          filter.Q.value = 0.6;
          filter.connect(master);
          const partials = [1, 1.498, 2.003, 2.97];
          const oscillatorTypes: OscillatorType[] = ['sine', 'triangle', 'sine', 'triangle'];
          partials.forEach((ratio, index) => {
            const oscillator = ctx.createOscillator();
            const gain = ctx.createGain();
            oscillator.type = oscillatorTypes[index] ?? 'sine';
            oscillator.frequency.value = rootHz * ratio;
            oscillator.detune.value = [-4, 3, -7, 5][index] ?? 0;
            gain.gain.value = [0.095, 0.05, 0.025, 0.012][index] ?? 0.01;
            oscillator.connect(gain);
            gain.connect(filter);
            oscillator.start();
            audioNodes.push(oscillator);
          });
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.type = 'sine';
          lfo.frequency.value = 0.075;
          lfoGain.gain.value = 430;
          lfo.connect(lfoGain);
          lfoGain.connect(filter.frequency);
          lfo.start();
          audioNodes.push(lfo);

          const noiseBuffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 2)), ctx.sampleRate);
          const samples = noiseBuffer.getChannelData(0);
          for (let index = 0; index < samples.length; index += 1) samples[index] = (Math.random() * 2 - 1) * 0.24;
          const noise = ctx.createBufferSource();
          const noiseFilter = ctx.createBiquadFilter();
          const noiseGain = ctx.createGain();
          noise.buffer = noiseBuffer;
          noise.loop = true;
          noiseFilter.type = 'bandpass';
          noiseFilter.frequency.value = 510 + (currentIndex % 5) * 85;
          noiseFilter.Q.value = 0.45;
          noiseGain.gain.value = 0.018;
          noise.connect(noiseFilter);
          noiseFilter.connect(noiseGain);
          noiseGain.connect(master);
          noise.start();
          audioNodes.push(noise);

          const resumed = ctx.state === 'suspended' ? ctx.resume() : Promise.resolve();
          const now = ctx.currentTime;
          master.gain.setValueAtTime(0.0001, now);
          master.gain.linearRampToValueAtTime(0.42, now + 0.45);
          await resumed;
          if (disposed || audioContext !== ctx) {
            try { await ctx.close(); } catch { /* closed during mount disposal */ }
            return;
          }
          if (ctx.state !== 'running') throw new Error('The browser kept audio suspended.');
          soundButton.textContent = '■ Stop room tone';
          soundButton.setAttribute('aria-pressed', 'true');
          setAudioStatus('ROOM TONE / PLAYING · ' + (location?.title ?? 'DREAM INDEX').toUpperCase());
        } catch (error) {
          if (audioContext) {
            try { await audioContext.close(); } catch { /* close is best-effort */ }
          }
          audioContext = null;
          audioMaster = null;
          audioNodes = [];
          soundButton.textContent = '♫ Follow a sound';
          soundButton.setAttribute('aria-pressed', 'false');
          setAudioStatus('ROOM TONE / UNAVAILABLE');
          setState('Room tone could not start. Check the browser tab volume and try again.', 'bad');
          console.warn('[CURIOID] Dream Index room tone unavailable:', error);
        } finally {
          soundButton.disabled = false;
        }
      };

      soundButton.addEventListener('click', () => { void startRoomTone(); });
      [haze, drift, grain].forEach(input => input.addEventListener('input', applyAtmosphere));
      applyAtmosphere();
      await restore();
      render();

      context.signal.addEventListener('abort', () => { void stopRoomTone(); }, { once: true });
      context.registerCleanup(() => stopRoomTone(), 'Dream Index local room tone');
      return {
        pause: async () => { root.dataset.paused = 'true'; await stopRoomTone(); await pendingSave; },
        resume: async () => { root.dataset.paused = 'false'; },
        save: async () => { await pendingSave; },
        dispose: async () => { disposed = true; await pendingSave; await stopRoomTone(); },
      };
    },
  };
}
