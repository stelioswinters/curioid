import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';
import {
  randomSeed, sanitizeFaceConfig, sanitizeFaceLabel, makeFace, specimenName,
  faceSummary, FACE_ENUMS, FACE_DEFAULTS,
} from './face-machine-engine.js';

export const FACE_MACHINE_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'oddity-lab',
  title: 'Face Machine',
  summary: 'Generate almost-human faces that feel quietly alive. Sculpt the features, keep specimens and export your discoveries.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'web-experiments',
  entry: 'face-machine',
  routeAliases: ['oddity-lab', 'original.html#curioid=oddity-lab'],
  capabilities: ['storage', 'graphics', 'files'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'oddity-lab',
    namespace: 'oddity-lab/workspace',
    schemaVersion: 1,
    migrationIds: ['face-machine-local-storage-v1'],
    legacySources: [
      { kind: 'local-storage', name: 'curioid-face-specimens-v2', access: 'read-only' },
      { kind: 'local-storage', name: 'curioid-face-settings-v1', access: 'read-only' },
    ] as const,
  },
  nestedModeIds: [] as const,
});

export interface FaceEdit {
  key: string;
  x: number;
  y: number;
  sx: number;
  sy: number;
  skewX: number;
  skewY: number;
  distort: number;
  rotation: number;
  flipX: boolean;
}

export interface FaceConfig {
  seed: number;
  mood: string;
  anatomy: string;
  eyeStyle: string;
  mouthStyle: string;
  structure: string;
  weirdness: number;
  number: number;
  edits: FaceEdit[];
}

export interface FaceSpecimen extends FaceConfig { name: string; }

interface FaceSettings {
  specimen: FaceConfig;
  mood: string;
  anatomy: string;
  weirdness: number;
  eyeStyle: string;
  mouthStyle: string;
  eyeBehavior: string;
  structure: string;
  motionPaused: boolean;
}

interface FacePayload {
  format: 'curioid-face-machine';
  version: 1;
  specimens: FaceSpecimen[];
  settings: FaceSettings;
  migrationSource: string;
}

const SPECIMENS_KEY = 'curioid-face-specimens-v2';
const SETTINGS_KEY = 'curioid-face-settings-v1';
const MAX_SAVED = 8;
const EYE_BEHAVIORS = new Set(['natural', 'restless', 'staring', 'rare']);
const EDIT_DEFAULT: FaceEdit = {
  key: 'eye-0', x: 0, y: 0, sx: 1, sy: 1, skewX: 0, skewY: 0, distort: 0, rotation: 0, flipX: false,
};

const makeDefaultConfig = (): FaceConfig => sanitizeFaceConfig({
  seed: randomSeed(),
  mood: 'random',
  anatomy: 'random',
  eyeStyle: 'random',
  mouthStyle: 'random',
  structure: 'mixed',
  weirdness: 100,
  number: 1,
  edits: [],
})!;

function cloneConfig(config: FaceConfig): FaceConfig {
  return JSON.parse(JSON.stringify(config)) as FaceConfig;
}

function cleanSpecimens(raw: unknown): FaceSpecimen[] | null {
  if (raw === null) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(String(raw)); } catch { return null; }
  if (!Array.isArray(parsed) || parsed.length > MAX_SAVED) return null;
  const seen = new Set<number>();
  const result: FaceSpecimen[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const value = item as Record<string, unknown>;
    const config = sanitizeFaceConfig(value);
    if (!config || (value.name !== undefined && typeof value.name !== 'string') || seen.has(config.seed)) return null;
    seen.add(config.seed);
    result.push({ ...config, name: sanitizeFaceLabel(value.name, specimenName(config)) });
  }
  return result;
}

function cleanSettings(raw: unknown): FaceSettings | null {
  if (raw === null) {
    const specimen = makeDefaultConfig();
    return {
      specimen, mood: specimen.mood, anatomy: specimen.anatomy, weirdness: specimen.weirdness,
      eyeStyle: specimen.eyeStyle, mouthStyle: specimen.mouthStyle, eyeBehavior: 'natural',
      structure: specimen.structure, motionPaused: false,
    };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(String(raw)); } catch { return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const value = parsed as Record<string, unknown>;
  const allowed = new Set(['seed','number','specimen','mood','anatomy','eyeStyle','mouthStyle','structure','eyeBehavior','weirdness','motionPaused','motionVersion','edits']);
  if (Object.keys(value).some(key => !allowed.has(key))) return null;
  if (value.mood !== undefined && !FACE_ENUMS.mood.has(value.mood as string)) return null;
  if (value.anatomy !== undefined && !FACE_ENUMS.anatomy.has(value.anatomy as string)) return null;
  if (value.eyeStyle !== undefined && !FACE_ENUMS.eyeStyle.has(value.eyeStyle as string)) return null;
  if (value.mouthStyle !== undefined && !FACE_ENUMS.mouthStyle.has(value.mouthStyle as string)) return null;
  if (value.structure !== undefined && !FACE_ENUMS.structure.has(value.structure as string)) return null;
  const eyeBehavior = value.eyeBehavior === 'unblinking' ? 'rare' : value.eyeBehavior ?? 'natural';
  if (!EYE_BEHAVIORS.has(eyeBehavior as string)) return null;
  if (value.weirdness !== undefined && (typeof value.weirdness !== 'number' || !Number.isFinite(value.weirdness) || value.weirdness < 0 || value.weirdness > 100)) return null;
  if (value.motionPaused !== undefined && typeof value.motionPaused !== 'boolean') return null;
  if (value.motionVersion !== undefined && !Number.isSafeInteger(value.motionVersion)) return null;
  const specimenInput = value.specimen && typeof value.specimen === 'object'
    ? value.specimen
    : { ...value, seed: value.seed ?? randomSeed() };
  const specimen = sanitizeFaceConfig(specimenInput);
  if (!specimen) return null;
  return {
    specimen,
    mood: (value.mood as string) ?? specimen.mood,
    anatomy: (value.anatomy as string) ?? specimen.anatomy,
    weirdness: (value.weirdness as number) ?? specimen.weirdness,
    eyeStyle: (value.eyeStyle as string) ?? specimen.eyeStyle,
    mouthStyle: (value.mouthStyle as string) ?? specimen.mouthStyle,
    eyeBehavior: eyeBehavior as string,
    structure: (value.structure as string) ?? specimen.structure,
    motionPaused: value.motionPaused === true && value.motionVersion === 4,
  };
}

function validPayload(value: unknown): FacePayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (raw.format !== 'curioid-face-machine' || raw.version !== 1 || !Array.isArray(raw.specimens) || raw.specimens.length > MAX_SAVED) return null;
  const specimens = cleanSpecimens(JSON.stringify(raw.specimens));
  if (!specimens) return null;
  if (!raw.settings || typeof raw.settings !== 'object' || Array.isArray(raw.settings)) return null;
  const settings = cleanSettings(JSON.stringify(raw.settings));
  if (!settings || typeof raw.migrationSource !== 'string') return null;
  return { format: 'curioid-face-machine', version: 1, specimens, settings, migrationSource: raw.migrationSource };
}

function faceLegacySnapshot(specimensRaw: string | null, settingsRaw: string | null): JsonValue {
  return {
    keys: [SPECIMENS_KEY, SETTINGS_KEY],
    specimensRaw,
    settingsRaw,
  };
}
function createFaceMachineMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: FACE_MACHINE_MANIFEST.storage.owner,
    sourceId: `localStorage:${SPECIMENS_KEY}+${SETTINGS_KEY}`,
    sourceSchemaVersion: 1,
    destination: storage,
    destinationRecordId: 'workspace',
    transformId: 'face-machine-specimens-settings.v1-to-workspace.v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('Face Machine legacy snapshot must be an exact two-key record.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (!Array.isArray(source.keys) || source.keys.length !== 2 ||
          source.keys[0] !== SPECIMENS_KEY || source.keys[1] !== SETTINGS_KEY ||
          (source.specimensRaw !== null && typeof source.specimensRaw !== 'string') ||
          (source.settingsRaw !== null && typeof source.settingsRaw !== 'string')) {
        throw new Error('Face Machine legacy snapshot does not match the declared source keys.');
      }
      const specimens = cleanSpecimens(source.specimensRaw);
      if (specimens === null) throw new Error('Legacy Face Machine specimens failed validation.');
      if (source.specimensRaw === null && source.settingsRaw === null) {
        throw new Error('There is no Face Machine legacy data to import.');
      }
      const settings = source.settingsRaw === null
        ? (() => {
          const specimen = sanitizeFaceConfig(specimens[0] ?? {
            seed: 1, mood: 'random', anatomy: 'random', eyeStyle: 'random',
            mouthStyle: 'random', structure: 'mixed', weirdness: 100, number: 1, edits: [],
          })!;
          return {
            specimen,
            mood: specimen.mood,
            anatomy: specimen.anatomy,
            weirdness: specimen.weirdness,
            eyeStyle: specimen.eyeStyle,
            mouthStyle: specimen.mouthStyle,
            eyeBehavior: 'natural',
            structure: specimen.structure,
            motionPaused: false,
          };
        })()
        : cleanSettings(source.settingsRaw);
      if (settings === null) throw new Error('Legacy Face Machine settings failed validation.');
      const payload: FacePayload = {
        format: 'curioid-face-machine',
        version: 1,
        specimens,
        settings,
        migrationSource: 'legacy-read-only-migration-v1',
      };
      if (!validPayload(payload)) throw new Error('The Face Machine transform did not produce a valid workspace.');
      return JSON.parse(JSON.stringify(payload)) as JsonValue;
    },
    validate(destinationPayload: JsonValue): void {
      const loaded = validPayload(destinationPayload);
      if (!loaded || loaded.migrationSource !== 'legacy-read-only-migration-v1') {
        throw new Error('The Face Machine migration produced an invalid workspace.');
      }
    },
  };
}

function editTransform(edit: FaceEdit, originX: number, originY: number): string {
  const sx = (edit.sx || 1) * (edit.flipX ? -1 : 1);
  const sy = edit.sy || 1;
  return 'translate(' + edit.x + ' ' + edit.y + ') translate(' + originX + ' ' + originY + ') rotate(' + edit.rotation +
    ') skewX(' + edit.skewX + ') skewY(' + edit.skewY + ') scale(' + sx + ' ' + sy + ') translate(' + (-originX) + ' ' + (-originY) + ')';
}

export function createFaceMachineModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const need = <T extends HTMLElement>(selector: string): T => {
        const node = root.querySelector<T>(selector);
        if (!node) throw new Error('Face Machine is missing ' + selector + '.');
        return node;
      };
      const stage = need<HTMLElement>('[data-face-stage]');
      const svgHost = need<HTMLElement>('[data-face-svg]');
      const status = need<HTMLElement>('[data-face-status]');
      const settings = need<HTMLElement>('[data-face-settings]');
      const specimenGrid = need<HTMLElement>('[data-face-specimens]');
      const count = need<HTMLElement>('[data-face-count]');
      const nameOutput = need<HTMLElement>('[data-face-name]');
      const moodOutput = need<HTMLElement>('[data-face-mood]');
      const seedOutput = need<HTMLElement>('[data-face-seed]');
      const readOnlyPanel = need<HTMLElement>('[data-face-recovery]');
      const readOnlyMessage = need<HTMLElement>('[data-face-recovery-message]');
      const migrationPanel = need<HTMLElement>('[data-face-migration]');
      const migrationMessage = need<HTMLElement>('[data-face-migration-message]');
      const migrationImportButton = need<HTMLButtonElement>('[data-face-migration-import]');
      const migrationFreshButton = need<HTMLButtonElement>('[data-face-migration-fresh]');
      const faceLayout = need<HTMLElement>('.face-layout');
      const faceDrawer = need<HTMLElement>('.face-drawer');
      const editPanel = need<HTMLElement>('[data-face-editor]');
      const editToggle = need<HTMLButtonElement>('[data-face-action="sculpt"]');
      const partSelect = need<HTMLSelectElement>('[data-face-part]');
      const undoButton = need<HTMLButtonElement>('[data-face-action="undo"]');
      const redoButton = need<HTMLButtonElement>('[data-face-action="redo"]');
      const eyeBehaviorSelect = need<HTMLSelectElement>('[data-face-select="eyeBehavior"]');
      const motionButton = need<HTMLButtonElement>('[data-face-action="motion"]');
      let payload: FacePayload = {
        format: 'curioid-face-machine', version: 1, specimens: [],
        settings: cleanSettings(null)!, migrationSource: 'new-local-session',
      };
      let storedRecord: StoredRecord | null = null;
      let readOnly = false;
      let recoveryRaw: string | null = null;
      let migrationPending = false;
      let migrationPlan: OwnerMigrationPlan | null = null;
      let migrationPreview: OwnerMigrationPreview | null = null;
      let disposed = false;
      let selectedKey = 'eye-0';
      let editorEnabled = false;
      let dragState: { pointerId: number; key: string; clientX: number; clientY: number; startX: number; startY: number; rect: DOMRect } | null = null;
      let editHistory: FaceEdit[][] = [];
      let editRedo: FaceEdit[][] = [];
      let sliderHistoryCaptured = false;
      let saveQueue: Promise<boolean> = Promise.resolve(true);
      const signal = context.signal;

      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      const cloneEdits = () => JSON.parse(JSON.stringify(payload.settings.specimen.edits)) as FaceEdit[];
      const current = () => payload.settings.specimen;
      const recordHistory = () => {
        editHistory.push(cloneEdits());
        if (editHistory.length > 40) editHistory.shift();
        editRedo = [];
        syncHistory();
      };
      const syncHistory = () => {
        undoButton.disabled = editHistory.length === 0 || readOnly;
        redoButton.disabled = editRedo.length === 0 || readOnly;
      };
      const editFor = (key: string): FaceEdit => cloneEdits().find(item => item.key === key) ?? { ...EDIT_DEFAULT, key };
      const setEdit = (key: string, changes: Partial<FaceEdit>) => {
        const edits = cloneEdits().filter(item => item.key !== key);
        const next = { ...EDIT_DEFAULT, ...editFor(key), ...changes, key };
        if (next.x || next.y || next.sx !== 1 || next.sy !== 1 || next.skewX || next.skewY || next.distort || next.rotation || next.flipX) edits.push(next);
        payload.settings.specimen.edits = sanitizeFaceConfig({ ...current(), edits })?.edits ?? edits;
      };
      const buildPayload = (): FacePayload => ({
        format: 'curioid-face-machine',
        version: 1,
        specimens: payload.specimens.map(item => ({ ...item, edits: item.edits.map(edit => ({ ...edit })) })),
        settings: {
          specimen: cloneConfig(current()),
          mood: payload.settings.mood,
          anatomy: payload.settings.anatomy,
          weirdness: payload.settings.weirdness,
          eyeStyle: payload.settings.eyeStyle,
          mouthStyle: payload.settings.mouthStyle,
          eyeBehavior: payload.settings.eyeBehavior,
          structure: payload.settings.structure,
          motionPaused: payload.settings.motionPaused,
        },
        migrationSource: payload.migrationSource,
      });
      const persist = (): Promise<boolean> => {
        if (readOnly || disposed || migrationPending) return Promise.resolve(false);
        const nextPayload = buildPayload();
        saveQueue = saveQueue.then(async () => {
          if (readOnly || disposed) return false;
          const saved = await storage.compareAndPut('workspace', storedRecord?.updatedAt ?? null, nextPayload as unknown as JsonValue);
          if (!saved) {
            readOnly = true;
            setStatus('This workspace changed in another tab. The newer copy was kept. Reload Face Machine before editing.', 'bad');
            syncHistory();
            return false;
          }
          storedRecord = saved;
          payload.migrationSource = 'curioid-2.0';
          return true;
        }).catch(error => {
          readOnly = true;
          setStatus('Saving failed. The previous stored record was left intact: ' + String(error instanceof Error ? error.message : error), 'bad');
          syncHistory();
          return false;
        });
        return saveQueue;
      };
      const setReadOnly = (message: string, raw: string | null) => {
        readOnly = true;
        migrationPending = false;
        delete root.dataset.faceMigrationPending;
        faceLayout.inert = false;
        faceDrawer.inert = false;
        migrationPanel.hidden = true;
        recoveryRaw = raw;
        readOnlyPanel.hidden = false;
        readOnlyMessage.textContent = message;
        root.dataset.faceReadOnly = 'true';
        setStatus(message, 'bad');
        syncHistory();
      };

      const readFaceLegacySnapshot = (): { readonly specimensRaw: string | null; readonly settingsRaw: string | null } => {
        const legacy = readLegacyLocalStorageKeys(window.localStorage, [SPECIMENS_KEY, SETTINGS_KEY]);
        return {
          specimensRaw: legacy.find(item => item.key === SPECIMENS_KEY)?.value ?? null,
          settingsRaw: legacy.find(item => item.key === SETTINGS_KEY)?.value ?? null,
        };
      };
      try {
        storedRecord = await storage.getRecord('workspace');
        if (storedRecord) {
          const loaded = validPayload(storedRecord.payload);
          if (!loaded) {
            setReadOnly('The saved Face Machine 2.0 record is invalid. Download a recovery copy before making changes.', JSON.stringify(storedRecord.payload));
          } else {
            payload = loaded;
            setStatus('Your Face Machine workspace is ready.', 'good');
          }
        } else {
          const { specimensRaw, settingsRaw } = readFaceLegacySnapshot();
          const specimens = cleanSpecimens(specimensRaw);
          const migratedSettings = cleanSettings(settingsRaw);
          if (specimens === null || migratedSettings === null) {
            const raw = JSON.stringify({ specimens: specimensRaw, settings: settingsRaw });
            setReadOnly('Legacy Face Machine data could not be validated. The original browser records are untouched. Save a recovery copy to continue safely.', raw);
          } else {
            payload = {
              format: 'curioid-face-machine',
              version: 1,
              specimens,
              settings: migratedSettings,
              migrationSource: specimensRaw !== null || settingsRaw !== null ? 'legacy-read-only-migration-v1' : 'new-local-session',
            };
            if (specimensRaw !== null || settingsRaw !== null) {
              migrationPlan = createFaceMachineMigrationPlan(storage);
              migrationPreview = await previewOwnerMigration(migrationPlan, faceLegacySnapshot(specimensRaw, settingsRaw));
              const concurrentRecord = migrationPreview.destinationSnapshot;
              if (concurrentRecord) {
                const concurrent = validPayload(concurrentRecord.payload);
                if (concurrent) {
                  storedRecord = concurrentRecord;
                  payload = concurrent;
                  migrationPlan = null;
                  migrationPreview = null;
                  setStatus('A workspace created in another tab was preserved and loaded. The original specimens and settings remain untouched.', 'good');
                } else {
                  setReadOnly('A workspace created in another tab is invalid. Its contents were preserved and no replacement was attempted.',
                    JSON.stringify(concurrentRecord.payload));
                }
              } else {
                migrationPending = true;
                root.dataset.faceMigrationPending = 'true';
                faceLayout.inert = true;
                faceDrawer.inert = true;
                migrationMessage.textContent = 'Previous specimens or settings were found. Choose whether to import both original records into this workspace or start fresh. The originals will remain unchanged, and an owner-scoped rollback copy will be saved before import.';
                migrationPanel.hidden = false;
                setStatus('Previous Face Machine data found. Review the import choice before editing.', 'good');
              }
            } else {
              setStatus('A new local specimen workspace is ready.', 'good');
            }
          }
        }
      } catch (error) {
        setReadOnly('Face Machine could not safely read the current workspace. Original data was not changed. Download a recovery copy if its bytes are available.', null);
        console.error('[CURIOID] Face Machine storage recovery:', error);
      }

      let recoveryDownloaded = false;
      const downloadBlob = (blob: Blob, filename: string): boolean => {
        try {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          link.hidden = true;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          return true;
        } catch { return false; }
      };
      const renderFace = () => {
        const config = current();
        const summary = faceSummary(config);
        svgHost.innerHTML = makeFace(config);
        stage.dataset.eyeBehavior = payload.settings.eyeBehavior;
        stage.dataset.motionPaused = String(payload.settings.motionPaused);
        nameOutput.textContent = specimenName(config);
        moodOutput.textContent = summary.mood;
        seedOutput.textContent = 'SEED ' + config.seed;
        stage.dataset.seed = String(config.seed);
        stage.dataset.number = String(config.number);
        settings.dataset.seed = String(config.seed);
        syncEditor();
      };
      const readSelects = () => {
        const config = sanitizeFaceConfig({
          ...current(),
          mood: (root.querySelector('[data-face-select="mood"]') as HTMLSelectElement).value,
          anatomy: (root.querySelector('[data-face-select="anatomy"]') as HTMLSelectElement).value,
          weirdness: Number((root.querySelector('[data-face-range="weirdness"]') as HTMLInputElement).value),
          eyeStyle: (root.querySelector('[data-face-select="eyeStyle"]') as HTMLSelectElement).value,
          mouthStyle: (root.querySelector('[data-face-select="mouthStyle"]') as HTMLSelectElement).value,
          structure: (root.querySelector('[data-face-select="structure"]:checked') as HTMLInputElement | null)?.value ?? payload.settings.structure,
        });
        if (config) {
          payload.settings.specimen = config;
          payload.settings.mood = config.mood;
          payload.settings.anatomy = config.anatomy;
          payload.settings.weirdness = config.weirdness;
          payload.settings.eyeStyle = config.eyeStyle;
          payload.settings.mouthStyle = config.mouthStyle;
          payload.settings.structure = config.structure;
        }
      };
      const syncControls = () => {
        (root.querySelector('[data-face-select="mood"]') as HTMLSelectElement).value = payload.settings.mood;
        (root.querySelector('[data-face-select="anatomy"]') as HTMLSelectElement).value = payload.settings.anatomy;
        (root.querySelector('[data-face-range="weirdness"]') as HTMLInputElement).value = String(payload.settings.weirdness);
        (root.querySelector('[data-face-value="weirdness"]') as HTMLOutputElement).textContent = payload.settings.weirdness + '%';
        (root.querySelector('[data-face-select="eyeStyle"]') as HTMLSelectElement).value = payload.settings.eyeStyle;
        (root.querySelector('[data-face-select="mouthStyle"]') as HTMLSelectElement).value = payload.settings.mouthStyle;
        eyeBehaviorSelect.value = payload.settings.eyeBehavior;
        (root.querySelector('[data-face-select="structure"][value="' + payload.settings.structure + '"]') as HTMLInputElement).checked = true;
        motionButton.setAttribute('aria-pressed', String(payload.settings.motionPaused));
        motionButton.textContent = payload.settings.motionPaused ? 'Resume movement' : 'Pause movement';
      };
      const syncEditor = () => {
        const edit = editFor(partSelect.value || selectedKey);
        for (const input of root.querySelectorAll<HTMLInputElement>('[data-edit-range]')) {
          const key = input.dataset.editRange as keyof FaceEdit;
          const value = edit[key];
          input.value = String(key === 'sx' || key === 'sy' ? Math.round(Number(value) * 100) : value);
          const output = root.querySelector<HTMLOutputElement>('[data-edit-value="' + key + '"]');
          if (output) output.textContent = key === 'sx' || key === 'sy' ? input.value + '%' : input.value + (key === 'rotation' || key === 'skewX' || key === 'skewY' ? '°' : '');
        }
        undoButton.disabled = editHistory.length === 0 || readOnly;
        redoButton.disabled = editRedo.length === 0 || readOnly;
      };
      const renderArchive = () => {
        specimenGrid.replaceChildren();
        count.textContent = payload.specimens.length + ' / ' + MAX_SAVED + ' SAVED';
        if (!payload.specimens.length) {
          const empty = document.createElement('p');
          empty.className = 'face-empty';
          empty.textContent = 'The drawer is empty. Save a specimen to keep it here.';
          specimenGrid.append(empty);
          return;
        }
        payload.specimens.forEach((specimen, index) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'face-specimen-card';
          card.dataset.specimenCard = String(index);
          card.title = 'Load ' + specimen.name;
          const image = document.createElement('img');
          image.alt = '';
          image.loading = 'lazy';
          image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(makeFace(specimen));
          const label = document.createElement('span');
          label.textContent = specimen.name;
          card.append(image, label);
          card.addEventListener('click', () => {
            if (readOnly) return;
            payload.settings.specimen = cloneConfig(specimen);
            payload.settings.mood = specimen.mood;
            payload.settings.anatomy = specimen.anatomy;
            payload.settings.weirdness = specimen.weirdness;
            payload.settings.eyeStyle = specimen.eyeStyle;
            payload.settings.mouthStyle = specimen.mouthStyle;
            payload.settings.structure = specimen.structure;
            selectedKey = 'eye-0';
            syncControls();
            renderFace();
            setStatus('Specimen restored from the local drawer.', 'good');
            void persist();
          }, { signal });
          specimenGrid.append(card);
        });
      };
      const updateSettings = () => {
        readSelects();
        renderFace();
        renderArchive();
        void persist();
      };
      const selectPart = (key: string) => {
        if (!/^(eye-\d{1,2}|mouth|mouth-2|nose|ears|appendages|details)$/.test(key)) return;
        selectedKey = key;
        partSelect.value = key;
        syncEditor();
        setStatus('Selected ' + key.replace(/-/g, ' ') + '. Drag it on the face or use the controls.', 'normal');
      };
      const renderSelectedTransform = (key: string) => {
        const node = svgHost.querySelector<SVGGElement>('[data-face-key="' + key + '"]');
        if (!node) return;
        const edit = editFor(key);
        const originX = Number(node.dataset.faceOriginX || 300);
        const originY = Number(node.dataset.faceOriginY || 300);
        node.setAttribute('transform', editTransform(edit, originX, originY));
      };
      const saveEdit = async () => {
        renderFace();
        await persist();
      };
      const mutateEdit = (changes: Partial<FaceEdit>) => {
        setEdit(selectedKey, changes);
        renderSelectedTransform(selectedKey);
        syncEditor();
      };
      const drawPng = () => {
        if (disposed) return;
        const svg = makeFace(current());
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
        const image = new Image();
        image.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 1600;
            canvas.height = 1600;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas is not available.');
            ctx.fillStyle = '#17171e';
            ctx.fillRect(0, 0, 1600, 1600);
            ctx.drawImage(image, 0, 0, 1600, 1600);
            URL.revokeObjectURL(url);
            canvas.toBlob(blob => {
              if (!blob || disposed) return;
              downloadBlob(blob, 'curioid-specimen-' + current().seed + '.png');
              setStatus('PNG exported at 1600 x 1600.', 'good');
            }, 'image/png');
          } catch (error) {
            URL.revokeObjectURL(url);
            setStatus('The specimen could not be exported.', 'bad');
          }
        };
        image.onerror = () => {
          URL.revokeObjectURL(url);
          setStatus('The specimen could not be exported.', 'bad');
        };
        image.src = url;
      };
      const readFaceLegacySnapshotJson = (): JsonValue => {
        const { specimensRaw, settingsRaw } = readFaceLegacySnapshot();
        return faceLegacySnapshot(specimensRaw, settingsRaw);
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
            throw new Error('The Face Machine safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack ||
            readBack.ownerAppId !== FACE_MACHINE_MANIFEST.storage.owner ||
            readBack.namespace !== FACE_MACHINE_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== FACE_MACHINE_MANIFEST.storage.schemaVersion ||
            !matches(readBack.payload)) {
          throw new Error('The Face Machine safety snapshot failed owner/schema/payload read-back.');
        }
      };
      const finishFaceSelection = (nextRecord: StoredRecord, nextPayload: FacePayload, message: string): void => {
        storedRecord = nextRecord;
        payload = nextPayload;
        migrationPending = false;
        delete root.dataset.faceMigrationPending;
        migrationPanel.hidden = true;
        faceLayout.inert = false;
        faceDrawer.inert = false;
        editHistory = [];
        editRedo = [];
        selectedKey = 'eye-0';
        syncControls();
        renderFace();
        renderArchive();
        syncHistory();
        setStatus(message, 'good');
      };
      const importLegacyFaceData = async (): Promise<void> => {
        if (disposed || !migrationPending || !migrationPlan || !migrationPreview) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        setStatus('Checking both original records and saving a recovery snapshot...', 'normal');
        try {
          const result = await executeOwnerMigration(migrationPlan, migrationPreview, {
            approved: true,
            readSourceSnapshot: async () => readFaceLegacySnapshotJson(),
            persistSafetySnapshot: saveMigrationSafetySnapshot,
          });
          const imported = validPayload(result.record.payload);
          if (!imported || imported.migrationSource !== 'legacy-read-only-migration-v1') {
            throw new Error('The imported Face Machine workspace failed its app-specific validator.');
          }
          finishFaceSelection(
            result.record,
            imported,
            'Previous specimens and settings imported and verified. A same-owner rollback copy was saved; both original keys are unchanged.',
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown migration error.';
          const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
          if (stalePreview) {
            migrationImportButton.disabled = true;
            migrationFreshButton.disabled = false;
            setStatus('The original specimens/settings or new workspace changed after review. Reload to review current data; nothing was overwritten.', 'bad');
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setStatus('Import did not complete. Both original records were left untouched. You can retry or start fresh. ' + message, 'bad');
          }
          console.error('[CURIOID] Face Machine migration:', error);
        }
      };
      const startFreshFaceWorkspace = async (): Promise<void> => {
        if (disposed || !migrationPending) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        try {
          const fresh: FacePayload = {
            format: 'curioid-face-machine',
            version: 1,
            specimens: [],
            settings: cleanSettings(null)!,
            migrationSource: 'new-local-session',
          };
          const created = await storage.compareAndPut('workspace', null, fresh as unknown as JsonValue);
          if (created) {
            finishFaceSelection(created, fresh, 'A fresh Face Machine workspace is ready. Both original records remain untouched.');
            return;
          }
          const existing = await storage.getRecord('workspace');
          if (existing) {
            const concurrent = validPayload(existing.payload);
            if (concurrent) {
              finishFaceSelection(existing, concurrent, 'A workspace created in another tab was preserved and loaded.');
            } else {
              setReadOnly('A workspace created in another tab is invalid. Its contents were preserved and no replacement was attempted.',
                JSON.stringify(existing.payload));
            }
          } else {
            throw new Error('The Face Machine destination changed during first-use setup. Reload to review current data.');
          }
        } catch (error) {
          migrationImportButton.disabled = false;
          migrationFreshButton.disabled = false;
          setStatus('A fresh workspace could not be created. Your previous specimens/settings remain untouched. ' + (error instanceof Error ? error.message : 'Unknown storage error.'), 'bad');
        }
      };
      migrationImportButton.addEventListener('click', () => { void importLegacyFaceData(); }, { signal });
      migrationFreshButton.addEventListener('click', () => { void startFreshFaceWorkspace(); }, { signal });

      const setReadOnlyUI = () => {
        if (!readOnly) return;
        for (const button of root.querySelectorAll<HTMLButtonElement>('[data-requires-write]')) button.disabled = true;
        for (const input of root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-requires-write]')) input.disabled = true;
      };
      readOnlyPanel.hidden = !readOnly;
      if (readOnly) {
        readOnlyMessage.textContent = 'The original stored bytes have not been overwritten. Save a recovery copy before replacing anything.';
        setReadOnlyUI();
      }
      root.querySelector('[data-face-action="recovery"]')?.addEventListener('click', () => {
        if (recoveryRaw === null) {
          setStatus('The original bytes could not be read. Reload after browser storage access is restored.', 'bad');
          return;
        }
        recoveryDownloaded = downloadBlob(new Blob([recoveryRaw], { type: 'application/json' }), 'curioid-face-machine-recovery.json');
        setStatus(recoveryDownloaded ? 'Recovery copy downloaded. The original records remain unchanged.' : 'Recovery download could not be started.', recoveryDownloaded ? 'good' : 'bad');
      }, { signal });
      syncControls();
      renderFace();
      renderArchive();
      root.querySelector('[data-face-status]')?.setAttribute('data-initialized', 'true');

      for (const input of root.querySelectorAll<HTMLSelectElement>('[data-face-select]')) {
        input.addEventListener('change', updateSettings, { signal });
      }
      root.querySelector('[data-face-range="weirdness"]')?.addEventListener('input', updateSettings, { signal });
      root.querySelector('[data-face-range="weirdness"]')?.addEventListener('change', () => { void persist(); }, { signal });
      eyeBehaviorSelect.addEventListener('change', () => {
        payload.settings.eyeBehavior = eyeBehaviorSelect.value;
        renderFace();
        void persist();
      }, { signal });
      root.querySelectorAll<HTMLInputElement>('[data-face-select="structure"]').forEach(input => input.addEventListener('change', updateSettings, { signal }));
      root.querySelector('[data-face-action="generate"]')?.addEventListener('click', () => {
        readSelects();
        payload.settings.specimen = sanitizeFaceConfig({ ...current(), seed: randomSeed(), number: current().number + 1, edits: [] })!;
        payload.settings.specimen.edits = [];
        editHistory = []; editRedo = []; selectedKey = 'eye-0';
        renderFace();
        setStatus('A new specimen has been assembled.', 'good');
        void persist();
      }, { signal });
      root.querySelector('[data-face-action="surprise"]')?.addEventListener('click', () => {
        const randomValue = (set: ReadonlySet<string>) => {
          const values = [...set];
          return values[Math.floor(Math.random() * values.length)] ?? values[0] ?? 'random';
        };
        payload.settings.mood = randomValue(FACE_ENUMS.mood);
        payload.settings.anatomy = randomValue(FACE_ENUMS.anatomy);
        payload.settings.eyeStyle = randomValue(FACE_ENUMS.eyeStyle);
        payload.settings.mouthStyle = randomValue(FACE_ENUMS.mouthStyle);
        payload.settings.structure = randomValue(FACE_ENUMS.structure);
        payload.settings.weirdness = 88 + Math.floor(Math.random() * 13);
        payload.settings.specimen = sanitizeFaceConfig({ ...current(), seed: randomSeed(), number: current().number + 1, ...payload.settings, edits: [] })!;
        syncControls(); renderFace(); setStatus('A new configuration has been assembled.', 'good'); void persist();
      }, { signal });
      root.querySelector('[data-face-action="reset"]')?.addEventListener('click', () => {
        payload.settings.mood = FACE_DEFAULTS.mood;
        payload.settings.anatomy = FACE_DEFAULTS.anatomy;
        payload.settings.weirdness = FACE_DEFAULTS.weirdness;
        payload.settings.eyeStyle = FACE_DEFAULTS.eyeStyle;
        payload.settings.mouthStyle = FACE_DEFAULTS.mouthStyle;
        payload.settings.structure = FACE_DEFAULTS.structure;
        payload.settings.eyeBehavior = 'natural';
        payload.settings.motionPaused = false;
        payload.settings.specimen = sanitizeFaceConfig({
          ...current(), seed: randomSeed(), mood: 'random', anatomy: 'random', eyeStyle: 'random',
          mouthStyle: 'random', structure: 'mixed', weirdness: 100, edits: [],
        })!;
        editHistory = []; editRedo = []; selectedKey = 'eye-0';
        syncControls(); renderFace(); setStatus('Machine settings reset. Your saved drawer remains intact.', 'good'); void persist();
      }, { signal });
      root.querySelector('[data-face-action="save"]')?.addEventListener('click', () => {
        if (payload.specimens.some(item => item.seed === current().seed)) {
          setStatus('This specimen is already in your drawer.', 'normal');
          return;
        }
        if (payload.specimens.length >= MAX_SAVED) {
          setStatus('The drawer is full. Remove a specimen before saving another.', 'bad');
          return;
        }
        payload.specimens = [{ ...cloneConfig(current()), name: specimenName(current()) }, ...payload.specimens].slice(0, MAX_SAVED);
        renderArchive(); setStatus('Specimen saved in your local drawer.', 'good'); void persist();
      }, { signal });
      root.querySelector('[data-face-action="clear"]')?.addEventListener('click', () => {
        if (!payload.specimens.length) return;
        if (!window.confirm('Clear every saved Face Machine specimen from this device?')) return;
        payload.specimens = [];
        renderArchive(); setStatus('The local specimen drawer was cleared.', 'good'); void persist();
      }, { signal });
      root.querySelector('[data-face-action="export"]')?.addEventListener('click', drawPng, { signal });
      motionButton.addEventListener('click', () => {
        payload.settings.motionPaused = !payload.settings.motionPaused;
        stage.dataset.motionPaused = String(payload.settings.motionPaused);
        motionButton.setAttribute('aria-pressed', String(payload.settings.motionPaused));
        motionButton.textContent = payload.settings.motionPaused ? 'Resume movement' : 'Pause movement';
        void persist();
      }, { signal });
      editToggle.addEventListener('click', () => {
        editorEnabled = !editorEnabled;
        editPanel.hidden = !editorEnabled;
        editToggle.setAttribute('aria-expanded', String(editorEnabled));
        editToggle.textContent = editorEnabled ? 'Close sculptor' : 'Sculpt features';
        if (editorEnabled) selectPart(partSelect.value || selectedKey);
      }, { signal });
      partSelect.addEventListener('change', () => selectPart(partSelect.value), { signal });

      for (const range of root.querySelectorAll<HTMLInputElement>('[data-edit-range]')) {
        range.addEventListener('pointerdown', () => { if (!sliderHistoryCaptured) { recordHistory(); sliderHistoryCaptured = true; } }, { signal });
        range.addEventListener('keydown', () => { if (!sliderHistoryCaptured) { recordHistory(); sliderHistoryCaptured = true; } }, { signal });
        range.addEventListener('input', () => {
          if (readOnly) return;
          if (!sliderHistoryCaptured) { recordHistory(); sliderHistoryCaptured = true; }
          const key = range.dataset.editRange as keyof FaceEdit;
          const parsed = Number(range.value);
          mutateEdit({ [key]: key === 'sx' || key === 'sy' ? parsed / 100 : parsed } as Partial<FaceEdit>);
        }, { signal });
        range.addEventListener('change', () => { sliderHistoryCaptured = false; void saveEdit(); }, { signal });
      }
      root.querySelector('[data-face-action="center"]')?.addEventListener('click', () => {
        recordHistory(); mutateEdit({ x: 0, y: 0 }); void saveEdit();
      }, { signal });
      root.querySelector('[data-face-action="mirror"]')?.addEventListener('click', () => {
        recordHistory(); mutateEdit({ flipX: !editFor(selectedKey).flipX }); void saveEdit();
      }, { signal });
      root.querySelector('[data-face-action="resetPart"]')?.addEventListener('click', () => {
        recordHistory(); setEdit(selectedKey, { ...EDIT_DEFAULT, key: selectedKey }); renderFace(); void persist();
      }, { signal });
      root.querySelector('[data-face-action="resetAll"]')?.addEventListener('click', () => {
        recordHistory(); payload.settings.specimen.edits = []; selectedKey = 'eye-0'; partSelect.value = selectedKey; renderFace(); void persist();
      }, { signal });
      undoButton.addEventListener('click', () => {
        const previous = editHistory.pop();
        if (!previous) return;
        editRedo.push(cloneEdits());
        payload.settings.specimen.edits = previous;
        renderFace(); void persist();
      }, { signal });
      redoButton.addEventListener('click', () => {
        const next = editRedo.pop();
        if (!next) return;
        editHistory.push(cloneEdits());
        payload.settings.specimen.edits = next;
        renderFace(); void persist();
      }, { signal });

      svgHost.addEventListener('pointerdown', event => {
        if (!editorEnabled || readOnly) return;
        const target = event.target instanceof Element ? event.target.closest<SVGGElement>('[data-face-key]') : null;
        if (!target || !svgHost.contains(target)) return;
        const rect = svgHost.getBoundingClientRect();
        const key = target.dataset.faceKey ?? '';
        if (!key) return;
        selectPart(key);
        recordHistory();
        dragState = { pointerId: event.pointerId, key, clientX: event.clientX, clientY: event.clientY,
          startX: editFor(key).x, startY: editFor(key).y, rect };
        try { svgHost.setPointerCapture(event.pointerId); } catch { /* pointer capture can be unavailable in synthetic automation */ }
        event.preventDefault();
      }, { signal });
      svgHost.addEventListener('pointermove', event => {
        if (!dragState || dragState.pointerId !== event.pointerId) return;
        const dx = (event.clientX - dragState.clientX) * 600 / Math.max(1, dragState.rect.width);
        const dy = (event.clientY - dragState.clientY) * 600 / Math.max(1, dragState.rect.height);
        setEdit(dragState.key, {
          x: Math.max(-180, Math.min(180, dragState.startX + dx)),
          y: Math.max(-180, Math.min(180, dragState.startY + dy)),
        });
        renderSelectedTransform(dragState.key);
        syncEditor();
        event.preventDefault();
      }, { signal });
      const endDrag = () => {
        if (!dragState) return;
        dragState = null;
        void saveEdit();
      };
      svgHost.addEventListener('pointerup', endDrag, { signal });
      svgHost.addEventListener('pointercancel', endDrag, { signal });
      svgHost.addEventListener('keydown', event => {
        if (!editorEnabled || readOnly) return;
        const target = event.target instanceof Element ? event.target.closest<SVGGElement>('[data-face-key]') : null;
        if (target?.dataset.faceKey) selectPart(target.dataset.faceKey);
        const step = event.shiftKey ? 12 : 3;
        const changes: Partial<FaceEdit> = {};
        if (event.key === 'ArrowLeft') changes.x = Math.max(-180, editFor(selectedKey).x - step);
        else if (event.key === 'ArrowRight') changes.x = Math.min(180, editFor(selectedKey).x + step);
        else if (event.key === 'ArrowUp') changes.y = Math.max(-180, editFor(selectedKey).y - step);
        else if (event.key === 'ArrowDown') changes.y = Math.min(180, editFor(selectedKey).y + step);
        else return;
        event.preventDefault();
        recordHistory(); mutateEdit(changes); void saveEdit();
      }, { signal });
      settings.addEventListener('change', () => undefined, { signal });

      context.registerCleanup(() => {
        disposed = true;
        dragState = null;
      }, 'Face Machine local canvas and editing session');

      return {
        async save() { await saveQueue; if (!readOnly) await persist(); },
        pause() { stage.dataset.motionPaused = 'true'; },
        resume() { stage.dataset.motionPaused = String(payload.settings.motionPaused); },
        async dispose() { disposed = true; await saveQueue; },
      };
    },
  };
}
