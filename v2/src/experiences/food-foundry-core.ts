import type { ExperienceManifest } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import { assertJsonValue, type JsonValue } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys, type ReadOnlyStringStorage } from '../lib/storage/legacy-readers.ts';

export const FOOD_FOUNDRY_LEGACY_KEYS = Object.freeze({
  current: 'curioid-food-foundry-v2',
  previous: 'curioid-food-foundry-v1',
  theme: 'curioid-nourish-os-theme-v1',
  iconLayout: 'curioid-nourish-icon-layout-v1',
});

export const FOOD_FOUNDRY_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'food-alchemy',
  title: 'Food Foundry',
  summary: 'An open-ended ingredient discovery game with an optional six-service Expedition.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'games',
  entry: 'food-foundry',
  routeAliases: ['food-foundry', 'original.html#curioid=food-alchemy'],
  capabilities: ['storage'] as const,
  presentations: ['standalone'] as const,
  storage: {
    owner: 'food-alchemy',
    namespace: 'food-alchemy/workspace',
    schemaVersion: 1,
    migrationIds: ['food-foundry-v1-localstorage', 'food-foundry-v2-localstorage'],
    legacySources: [
      { kind: 'local-storage' as const, name: FOOD_FOUNDRY_LEGACY_KEYS.current, access: 'read-only' as const, notes: 'The current Cookbook and Expedition source. Never rewrite or delete the original key.' },
      { kind: 'local-storage' as const, name: FOOD_FOUNDRY_LEGACY_KEYS.previous, access: 'read-only' as const, notes: 'The earlier recipe collection. It remains unchanged after its entries are copied forward.' },
      { kind: 'local-storage' as const, name: FOOD_FOUNDRY_LEGACY_KEYS.theme, access: 'read-only' as const, notes: 'The original Food Foundry appearance preference.' },
      { kind: 'local-storage' as const, name: FOOD_FOUNDRY_LEGACY_KEYS.iconLayout, access: 'read-only' as const, notes: 'The original desktop icon arrangement.' },
    ] as const,
  },
  nestedModeIds: [],
});

const MAX_RAW_CHARS = 8_000_000;
const MAX_RECORDS = 1500;
const MAX_PAIRS = 50_000;
const MAX_TRASH_BATCHES = 100;
const MAX_EXPEDITION_REWARDS = 6000;
const VALID_THEMES = new Set(['aurora', 'solar', 'violet']);
const EMPTY_EXPEDITION = (): Record<string, JsonValue> => ({
  schemaVersion: 1,
  activeRun: null,
  lastResult: null,
  completedRuns: [],
  rewardLedger: [],
  lifetime: { runsStarted: 0, runsCompleted: 0, runsFailed: 0, runsAbandoned: 0, platesServed: 0, bestScore: 0 },
});

type PlainRecord = Record<string, unknown>;
export interface FoodFoundryLegacySnapshot {
  readonly [key: string]: string | null;
}
export interface FoodFoundryMigrationPlan {
  readonly migrationId: string;
  readonly sourceFormat: 'v2' | 'v1' | 'empty';
  readonly sourceKeys: readonly string[];
  readonly sourceBytes: Readonly<Record<string, number>>;
  readonly cookbook: JsonValue;
  readonly expedition: JsonValue;
  readonly preferences: JsonValue;
}
export interface FoodFoundryMigrationResult {
  readonly status: 'committed';
  readonly migrationId: string;
  readonly sourceFormat: 'v2' | 'v1' | 'empty';
  readonly alreadyMigrated: boolean;
}

function isPlainRecord(value: unknown): value is PlainRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function boundedString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max;
}
function boundedArray(value: unknown, max: number, valid: (item: unknown) => boolean, label: string): void {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length > max || !value.every(valid)) throw new Error('Food Foundry ' + label + ' is malformed or exceeds its safe limit.');
}
function cleanSlug(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 52) || 'item';
}
function localDayKey(_now: number): string {
  // The retired daily quest is retained as a compatibility field only. A fixed
  // import date keeps partially completed migrations idempotent across retries.
  return '1970-01-01';
}
function parseJson(raw: string, key: string): unknown {
  if (raw.length > MAX_RAW_CHARS) throw new RangeError('Food Foundry source ' + key + ' exceeds its 8 MB character limit. It was left untouched.');
  try { return JSON.parse(raw) as unknown; }
  catch { throw new Error('Food Foundry source ' + key + ' is malformed JSON. Its original bytes were left untouched.'); }
}
function validateTrash(value: unknown): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_TRASH_BATCHES) throw new Error('Food Foundry Trashcan contains an invalid number of deletion batches.');
  let totalItems = 0;
  for (const batch of value) {
    if (!isPlainRecord(batch) || typeof batch.id !== 'string' || !/^trash-[a-z0-9-]{3,80}$/i.test(batch.id) ||
        !Number.isFinite(Number(batch.removedAt)) || !Array.isArray(batch.items) || batch.items.length < 1 ||
        batch.items.length > MAX_RECORDS || !Array.isArray(batch.pairs) || batch.pairs.length > MAX_PAIRS ||
        !Array.isArray(batch.log) || batch.log.length > 250) throw new Error('A Food Foundry Trashcan batch is malformed.');
    totalItems += batch.items.length;
    if (totalItems > MAX_RECORDS) throw new Error('Food Foundry Trashcan contains too many recoverable items.');
    for (const record of batch.items) {
      if (!isPlainRecord(record) || typeof record.id !== 'string' || !record.id || record.id.length > 128 ||
          typeof record.known !== 'boolean' || typeof record.custom !== 'boolean' ||
          typeof record.pinned !== 'boolean' || typeof record.workspace !== 'boolean' ||
          typeof record.base !== 'boolean' || !isPlainRecord(record.item) ||
          record.item.id !== record.id || typeof record.item.name !== 'string') {
        throw new Error('A Food Foundry Trashcan item is malformed.');
      }
    }
    for (const pair of batch.pairs) {
      if (!Array.isArray(pair) || pair.length !== 2 || !boundedString(pair[0], 260) || !boundedString(pair[1], 128)) {
        throw new Error('A Food Foundry Trashcan discovery link is malformed.');
      }
    }
  }
  return value;
}
function validateExpedition(value: unknown): JsonValue {
  if (value === undefined || value === null) return EMPTY_EXPEDITION();
  if (!isPlainRecord(value) || value.schemaVersion !== 1) throw new Error('Food Foundry Expedition uses an unsupported save format.');
  const completed = value.completedRuns === undefined ? [] : value.completedRuns;
  const rewards = value.rewardLedger === undefined ? [] : value.rewardLedger;
  if (!Array.isArray(completed) || completed.length > 1000 || completed.some(id => !boundedString(id, 64)) ||
      !Array.isArray(rewards) || rewards.length > MAX_EXPEDITION_REWARDS ||
      (value.activeRun !== null && value.activeRun !== undefined && !isPlainRecord(value.activeRun)) ||
      (value.lastResult !== null && value.lastResult !== undefined && !isPlainRecord(value.lastResult)) ||
      (value.lifetime !== undefined && !isPlainRecord(value.lifetime))) {
    throw new Error('Food Foundry Expedition progress is malformed. The original source was preserved.');
  }
  assertJsonValue(value, 'Food Foundry Expedition');
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}
function validateV2State(value: unknown): PlainRecord {
  if (!isPlainRecord(value) || value.version !== 2 || !Array.isArray(value.known) ||
      !isPlainRecord(value.items) || !isPlainRecord(value.pairs)) {
    throw new Error('The saved Food Foundry Cookbook uses an unsupported or incomplete version 2 format.');
  }
  const itemEntries = Object.entries(value.items);
  const pairEntries = Object.entries(value.pairs);
  if (itemEntries.length > MAX_RECORDS || pairEntries.length > MAX_PAIRS || value.known.length > MAX_RECORDS) {
    throw new Error('The saved Food Foundry Cookbook exceeds a supported record limit.');
  }
  for (const [id, item] of itemEntries) {
    if (!id || id.length > 128 || !isPlainRecord(item) || item.id !== id ||
        typeof item.name !== 'string' || item.name.length > 500) throw new Error('A saved Food Foundry item is malformed.');
    if (item.recipeInputs !== undefined && (!Array.isArray(item.recipeInputs) || item.recipeInputs.length > 8 || item.recipeInputs.some(x => typeof x !== 'string'))) {
      throw new Error('A saved Food Foundry recipe has invalid ingredient references.');
    }
    if (item.sourceIngredients !== undefined && (!Array.isArray(item.sourceIngredients) || item.sourceIngredients.length > 30 || item.sourceIngredients.some(x => typeof x !== 'string'))) {
      throw new Error('A saved Food Foundry recipe has invalid source references.');
    }
  }
  boundedArray(value.known, MAX_RECORDS, item => boundedString(item, 120), 'known-item index');
  for (const [key, output] of pairEntries) {
    if (key.length > 260 || !boundedString(output, 128)) throw new Error('The saved Food Foundry discovery graph is malformed.');
  }
  boundedArray(value.log, 250, item => item === undefined || (isPlainRecord(item) && typeof item.result === 'string' && typeof item.a === 'string' && typeof item.b === 'string'), 'activity log');
  boundedArray(value.custom, MAX_RECORDS, item => boundedString(item, 120), 'custom-item index');
  boundedArray(value.pinned, 500, item => boundedString(item, 120), 'pinned-item index');
  boundedArray(value.workspace, 500, item => boundedString(item, 120), 'desktop workspace');
  boundedArray(value.shopping, 500, item => isPlainRecord(item) && boundedString(item.text, 1000), 'shopping list');
  validateTrash(value.trash);
  if (value.xp !== undefined && (!Number.isFinite(Number(value.xp)) || Number(value.xp) < 0)) throw new Error('The saved Food Foundry progress value is invalid.');
  if (value.dailyQuest !== undefined) {
    const quest = value.dailyQuest;
    if (!isPlainRecord(quest) || Object.keys(quest).some(key => !['date', 'progress', 'rewarded'].includes(key)) ||
        typeof quest.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(quest.date) ||
        !Number.isInteger(quest.progress) || Number(quest.progress) < 0 || Number(quest.progress) > 2 ||
        typeof quest.rewarded !== 'boolean' || quest.rewarded !== (quest.progress === 2)) {
      throw new Error('The saved Food Foundry historical daily progress is invalid.');
    }
  }
  if (value.game !== undefined && value.game !== null) {
    const game = value.game;
    if (!isPlainRecord(game) || game.schemaVersion !== 1 ||
        !Number.isFinite(Number(game.flavor)) || Number(game.flavor) < 0 || !Number.isFinite(Number(game.lifetimeFlavor)) || Number(game.lifetimeFlavor) < 0 ||
        !Number.isFinite(Number(game.passiveBase)) || Number(game.passiveBase) < 0 || !Array.isArray(game.paidPairs) || game.paidPairs.length > MAX_PAIRS || game.paidPairs.some(pair => !boundedString(pair, 260)) ||
        !Array.isArray(game.ownedRules) || game.ownedRules.length > 50 || game.ownedRules.some(rule => !boundedString(rule, 80)) ||
        !Array.isArray(game.equippedRules) || game.equippedRules.length > 5 || game.equippedRules.some(rule => !boundedString(rule, 80))) {
      throw new Error('The saved Food Foundry Kitchen Market progress is malformed.');
    }
  }
  validateExpedition(value.expedition);
  assertJsonValue(value, 'Food Foundry Cookbook');
  return JSON.parse(JSON.stringify(value)) as PlainRecord;
}
function validateV1State(value: unknown, now: number): PlainRecord {
  if (!isPlainRecord(value) || !Array.isArray(value.recipes) || value.recipes.length > 200 ||
      !value.recipes.every(recipe => isPlainRecord(recipe) && typeof recipe.name === 'string' && recipe.name.trim().length > 0 && recipe.name.length <= 500 &&
        Array.isArray(recipe.ingredients) && recipe.ingredients.length <= 8 && recipe.ingredients.every(id => typeof id === 'string' && id.length > 0 && id.length <= 128) &&
        String(recipe.id || '').startsWith('found-'))) {
    throw new Error('The earlier Food Foundry cookbook uses an unsupported or damaged recipe format. Its original bytes were left untouched.');
  }
  const items: Record<string, JsonValue> = {};
  const known = ['bacon', 'apple'];
  value.recipes.forEach((recipe, index) => {
    const id = 'legacy-' + index + '-' + cleanSlug(recipe.name as string);
    const item = {
      id,
      name: String(recipe.name).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 70),
      family: 'dish',
      kind: 'dish',
      summary: typeof recipe.summary === 'string' ? recipe.summary.replace(/[<>\u0000-\u001f]/g, '').slice(0, 1000) : 'A recipe carried forward from your earlier cookbook.',
      method: typeof recipe.method === 'string' ? recipe.method.replace(/[<>\u0000-\u001f]/g, '').slice(0, 500) : 'Prepare the ingredients using the method in your earlier discovery.',
      recipeInputs: (recipe.ingredients as string[]).slice(0, 8),
      depth: 1,
      rarity: 'uncommon',
      origin: 'legacy',
      createdAt: 0,
    };
    items[id] = item;
    known.push(id);
  });
  return {
    version: 2,
    known,
    items,
    pairs: {},
    log: [],
    trash: [],
    xp: 0,
    custom: [],
    pinned: [],
    shopping: [],
    workspace: [],
    dailyQuest: { date: localDayKey(now), progress: 0, rewarded: false },
    game: null,
  };
}
function validatePreferences(themeRaw: string | null, layoutRaw: string | null): JsonValue {
  const theme = themeRaw === null ? 'aurora' : themeRaw;
  if (!VALID_THEMES.has(theme)) throw new Error('The saved Food Foundry theme is unsupported. Its original value was left untouched.');
  let layout: PlainRecord = { mode: 'structured', positions: {}, itemPositions: {} };
  if (layoutRaw !== null) {
    if (layoutRaw.length > 160_000) throw new Error('The saved Food Foundry desktop layout exceeds its safe limit.');
    const value = parseJson(layoutRaw, FOOD_FOUNDRY_LEGACY_KEYS.iconLayout);
    if (!isPlainRecord(value) || Object.keys(value).some(key => !['mode', 'positions', 'itemPositions'].includes(key)) ||
        !['free', 'structured'].includes(String(value.mode)) || !isPlainRecord(value.positions) ||
        (value.itemPositions !== undefined && !isPlainRecord(value.itemPositions))) {
      throw new Error('The saved Food Foundry desktop layout is malformed. Its original value was left untouched.');
    }
    const cleanPositions = (entries: [string, unknown][], max: number, upperX: number, upperY: number) => {
      if (entries.length > max) throw new Error('The saved Food Foundry desktop layout contains too many positions.');
      const positions: Record<string, JsonValue> = {};
      for (const [id, point] of entries) {
        if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id) || !isPlainRecord(point) ||
            Object.keys(point).some(key => !['x', 'y'].includes(key)) ||
            !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
            Number(point.x) < 0 || Number(point.x) > upperX || Number(point.y) < 0 || Number(point.y) > upperY) {
          throw new Error('The saved Food Foundry desktop layout contains an invalid position.');
        }
        positions[id] = { x: Number(point.x), y: Number(point.y) };
      }
      return positions;
    };
    layout = {
      mode: value.mode,
      positions: cleanPositions(Object.entries(value.positions), 80, 90, 88),
      itemPositions: cleanPositions(Object.entries(value.itemPositions || {}), MAX_RECORDS, 8000, 50000),
    };
  }
  const output = { theme, iconLayout: layout };
  assertJsonValue(output, 'Food Foundry preferences');
  return output;
}
function byteLength(value: string): number { return new TextEncoder().encode(value).byteLength; }
function fingerprint(values: Readonly<Record<string, string | null>>): string {
  // A 64-bit FNV-1a fingerprint is used only to detect a changed source during
  // a resumable import. It is not a security or authenticity signature.
  let hash = 0xcbf29ce484222325n;
  const mask = 0xffffffffffffffffn;
  for (const key of Object.keys(values).sort()) {
    const source = key + '\u0000' + (values[key] ?? '\u0001') + '\u0000';
    for (const byte of new TextEncoder().encode(source)) {
      hash ^= BigInt(byte);
      hash = (hash * 0x100000001b3n) & mask;
    }
  }
  return hash.toString(16).padStart(16, '0');
}
export function readFoodFoundryLegacySources(storage: ReadOnlyStringStorage): FoodFoundryLegacySnapshot {
  const keys = Object.values(FOOD_FOUNDRY_LEGACY_KEYS);
  const values = readLegacyLocalStorageKeys(storage, keys, {
    maxValueBytes: 8 * 1024 * 1024,
    maxTotalBytes: 12 * 1024 * 1024,
  });
  return Object.freeze(Object.fromEntries(values.map(value => [value.key, value.value])));
}
export function prepareFoodFoundryMigration(snapshot: FoodFoundryLegacySnapshot, now = Date.now()): FoodFoundryMigrationPlan {
  const currentRaw = snapshot[FOOD_FOUNDRY_LEGACY_KEYS.current] ?? null;
  const previousRaw = snapshot[FOOD_FOUNDRY_LEGACY_KEYS.previous] ?? null;
  const themeRaw = snapshot[FOOD_FOUNDRY_LEGACY_KEYS.theme] ?? null;
  const layoutRaw = snapshot[FOOD_FOUNDRY_LEGACY_KEYS.iconLayout] ?? null;
  let sourceFormat: FoodFoundryMigrationPlan['sourceFormat'] = 'empty';
  let sourceState: PlainRecord;
  if (currentRaw !== null) {
    const parsed = parseJson(currentRaw, FOOD_FOUNDRY_LEGACY_KEYS.current);
    sourceState = validateV2State(parsed);
    sourceFormat = 'v2';
  } else if (previousRaw !== null) {
    const parsed = parseJson(previousRaw, FOOD_FOUNDRY_LEGACY_KEYS.previous);
    sourceState = validateV1State(parsed, now);
    sourceFormat = 'v1';
  } else {
    sourceState = validateV2State({
      version: 2, known: ['bacon', 'apple'], items: {}, pairs: {}, log: [], trash: [], xp: 0,
      custom: [], pinned: [], shopping: [], workspace: [], dailyQuest: { date: localDayKey(now), progress: 0, rewarded: false },
      game: null, expedition: EMPTY_EXPEDITION(),
    });
  }
  const expedition = validateExpedition(sourceState.expedition);
  const cookbookState = { ...sourceState };
  delete cookbookState.expedition;
  const preferences = validatePreferences(themeRaw, layoutRaw);
  const sourceKeys = Object.keys(snapshot).filter(key => snapshot[key] !== null).sort();
  const sourceBytes = Object.fromEntries(sourceKeys.map(key => [key, byteLength(snapshot[key] ?? '')]));
  const sourceFingerprint = fingerprint(snapshot);
  const migrationId = 'food-foundry-readonly-' + sourceFingerprint;
  const cookbookPayload = { format: 'curioid-food-foundry-cookbook', version: 1, migrationId, sourceFormat, state: cookbookState } as JsonValue;
  const expeditionPayload = { format: 'curioid-food-foundry-expedition', version: 1, migrationId, store: expedition } as JsonValue;
  const preferencesPayload = { format: 'curioid-food-foundry-preferences', version: 1, migrationId, preferences } as JsonValue;
  assertJsonValue(cookbookPayload, 'Food Foundry Cookbook record');
  assertJsonValue(expeditionPayload, 'Food Foundry Expedition record');
  assertJsonValue(preferencesPayload, 'Food Foundry preferences record');
  return Object.freeze({
    migrationId,
    sourceFormat,
    sourceKeys: Object.freeze(sourceKeys),
    sourceBytes: Object.freeze(sourceBytes),
    cookbook: cookbookPayload,
    expedition: expeditionPayload,
    preferences: preferencesPayload,
  });
}

export interface FoodFoundryBackupImportPlan {
  readonly migrationId: string;
  readonly cookbook: JsonValue;
  readonly expedition: JsonValue;
  readonly preferences: JsonValue;
}

/** Validate a portable Food Foundry 2.1 recovery export before any stored record is changed. */
export function prepareFoodFoundryBackupImport(input: unknown, _now = Date.now()): FoodFoundryBackupImportPlan {
  if (!isPlainRecord(input) || input.format !== 'curioid-food-foundry-workspace-export' ||
      input.version !== 1 || !isPlainRecord(input.cookbook) ||
      !isPlainRecord(input.expedition) || !isPlainRecord(input.preferences) ||
      input.expedition.format !== 'curioid-food-foundry-expedition' || input.expedition.version !== 1 ||
      input.preferences.format !== 'curioid-food-foundry-preferences' || input.preferences.version !== 1 ||
      !isPlainRecord(input.preferences.preferences)) {
    throw new Error('This is not a supported Food Foundry 2.1 recovery file. No saved records were changed.');
  }
  if (input.exportedAt !== undefined && (typeof input.exportedAt !== 'string' || !Number.isFinite(Date.parse(input.exportedAt)))) {
    throw new Error('The Food Foundry recovery file has an invalid export date.');
  }
  const cookbookState = validateV2State(input.cookbook);
  if (Object.prototype.hasOwnProperty.call(cookbookState, 'expedition')) {
    throw new Error('The recovery file mixes Cookbook and Expedition ownership. Its data was not imported.');
  }
  const expeditionStore = validateExpedition(input.expedition.store);
  const preferenceSource = input.preferences.preferences;
  if (typeof preferenceSource.theme !== 'string' || !isPlainRecord(preferenceSource.iconLayout)) {
    throw new Error('The recovery file contains unsupported workspace preferences.');
  }
  const preferences = validatePreferences(preferenceSource.theme, JSON.stringify(preferenceSource.iconLayout));
  const fingerprintInput = {
    cookbook: JSON.stringify(cookbookState),
    expedition: JSON.stringify(expeditionStore),
    preferences: JSON.stringify(preferences),
  };
  const migrationId = 'food-foundry-backup-' + fingerprint(fingerprintInput);
  const cookbookPayload = {
    format: 'curioid-food-foundry-cookbook',
    version: 1,
    migrationId,
    sourceFormat: 'v2',
    state: cookbookState,
  } as JsonValue;
  const expeditionPayload = {
    format: 'curioid-food-foundry-expedition',
    version: 1,
    migrationId,
    store: expeditionStore,
  } as JsonValue;
  const preferencesPayload = {
    format: 'curioid-food-foundry-preferences',
    version: 1,
    migrationId,
    preferences,
  } as JsonValue;
  assertJsonValue(cookbookPayload, 'Imported Food Foundry Cookbook');
  assertJsonValue(expeditionPayload, 'Imported Food Foundry Expedition');
  assertJsonValue(preferencesPayload, 'Imported Food Foundry preferences');
  return Object.freeze({
    migrationId,
    cookbook: cookbookPayload,
    expedition: expeditionPayload,
    preferences: preferencesPayload,
  });
}

function samePayload(a: unknown, b: unknown): boolean {
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
}
async function createIfAbsent(storage: AppStorage, id: string, payload: JsonValue, migrationId: string): Promise<void> {
  const existing = await storage.getRecord(id);
  if (existing) {
    if (isPlainRecord(existing.payload) && existing.payload.migrationId === migrationId && samePayload(existing.payload, payload)) return;
    throw new Error('Food Foundry storage record ' + id + ' already contains a different workspace. It was not overwritten.');
  }
  const created = await storage.compareAndPut(id, null, payload);
  if (created) return;
  const raced = await storage.getRecord(id);
  if (raced && isPlainRecord(raced.payload) && raced.payload.migrationId === migrationId && samePayload(raced.payload, payload)) return;
  throw new Error('Food Foundry storage record ' + id + ' changed during migration. The newer record was preserved.');
}
export async function initializeFoodFoundryMigration(storage: AppStorage, legacyStorage: ReadOnlyStringStorage, now = Date.now()): Promise<FoodFoundryMigrationResult> {
  const existingMarker = await storage.getRecord('migration');
  if (existingMarker) {
    const marker = existingMarker.payload;
    if (!isPlainRecord(marker) || marker.format !== 'curioid-food-foundry-migration' || marker.version !== 1 ||
        typeof marker.migrationId !== 'string' || !/^food-foundry-readonly-[a-f0-9]{16}$/.test(marker.migrationId) ||
        !['v2', 'v1', 'empty'].includes(String(marker.sourceFormat)) || !Array.isArray(marker.sourceKeys) || marker.sourceKeys.length > 4 ||
        marker.sourceKeys.some(key => typeof key !== 'string' || !Object.values(FOOD_FOUNDRY_LEGACY_KEYS).includes(key as typeof FOOD_FOUNDRY_LEGACY_KEYS[keyof typeof FOOD_FOUNDRY_LEGACY_KEYS])) ||
        !isPlainRecord(marker.sourceBytes) || !['preparing', 'committed'].includes(String(marker.status))) {
      throw new Error('Food Foundry has an unsupported migration journal. Existing records were left untouched.');
    }
    if (marker.status === 'committed') {
      const [cookbook, expedition, preferences] = await Promise.all([
        storage.getRecord('cookbook'),
        storage.getRecord('expedition'),
        storage.getRecord('preferences'),
      ]);
      if (cookbook && expedition && preferences &&
          isPlainRecord(cookbook.payload) && cookbook.payload.format === 'curioid-food-foundry-cookbook' &&
          cookbook.payload.version === 1 && isPlainRecord(cookbook.payload.state) &&
          isPlainRecord(expedition.payload) && expedition.payload.format === 'curioid-food-foundry-expedition' &&
          expedition.payload.version === 1 && isPlainRecord(expedition.payload.store) &&
          isPlainRecord(preferences.payload) && preferences.payload.format === 'curioid-food-foundry-preferences' &&
          preferences.payload.version === 1 && isPlainRecord(preferences.payload.preferences) &&
          isPlainRecord(preferences.payload.preferences.iconLayout)) {
        const recordMigrationIds = [
          cookbook.payload.migrationId,
          expedition.payload.migrationId,
          preferences.payload.migrationId,
        ];
        if (recordMigrationIds.every(id => id === marker.migrationId)) {
          validateV2State(cookbook.payload.state);
          validateExpedition(expedition.payload.store);
          validatePreferences(
            String(preferences.payload.preferences.theme),
            JSON.stringify(preferences.payload.preferences.iconLayout) ?? '',
          );
          return { status: 'committed', migrationId: marker.migrationId, sourceFormat: marker.sourceFormat as FoodFoundryMigrationPlan['sourceFormat'], alreadyMigrated: true };
        }
        // A validated 2.1 recovery import replaces these three owner records
        // together but deliberately leaves the original legacy-source marker
        // and its read-only source keys intact.
        const backupMigrationId = recordMigrationIds[0];
        if (typeof backupMigrationId === 'string' &&
            /^food-foundry-backup-[a-f0-9]{16}$/.test(backupMigrationId) &&
            recordMigrationIds.every(id => id === backupMigrationId)) {
          validateV2State(cookbook.payload.state);
          validateExpedition(expedition.payload.store);
          validatePreferences(
            String(preferences.payload.preferences.theme),
            JSON.stringify(preferences.payload.preferences.iconLayout) ?? '',
          );
          return { status: 'committed', migrationId: backupMigrationId, sourceFormat: 'v2', alreadyMigrated: true };
        }
      }
      throw new Error('Food Foundry migration journal is committed but the Cookbook, Expedition or preferences belong to an unsupported import. Existing records were preserved.');
    }
  }
  const snapshot = readFoodFoundryLegacySources(legacyStorage);
  const plan = prepareFoodFoundryMigration(snapshot, now);
  let markerRecord = existingMarker;
  if (markerRecord) {
    if (!isPlainRecord(markerRecord.payload) || markerRecord.payload.migrationId !== plan.migrationId) {
      throw new Error('Food Foundry legacy data changed during an incomplete migration. No newer copy was overwritten.');
    }
  } else {
    const preparing = {
      format:'curioid-food-foundry-migration',version:1,status:'preparing',migrationId:plan.migrationId,
      sourceFormat:plan.sourceFormat,sourceKeys:[...plan.sourceKeys],sourceBytes:{...plan.sourceBytes},
    } satisfies JsonValue;
    markerRecord = await storage.compareAndPut('migration', null, preparing);
    if (!markerRecord) {
      markerRecord = await storage.getRecord('migration');
      if (!markerRecord || !isPlainRecord(markerRecord.payload) || markerRecord.payload.migrationId !== plan.migrationId ||
          markerRecord.payload.status !== 'preparing') {
        throw new Error('Food Foundry migration was started in another tab. The other tab and its original data were preserved.');
      }
    }
  }
  await createIfAbsent(storage, 'cookbook', plan.cookbook, plan.migrationId);
  await createIfAbsent(storage, 'expedition', plan.expedition, plan.migrationId);
  await createIfAbsent(storage, 'preferences', plan.preferences, plan.migrationId);
  const committed = {
    format:'curioid-food-foundry-migration',version:1,status:'committed',migrationId:plan.migrationId,
    sourceFormat:plan.sourceFormat,sourceKeys:[...plan.sourceKeys],sourceBytes:{...plan.sourceBytes},
  } satisfies JsonValue;
  const finalized = await storage.compareAndPut('migration', markerRecord!.updatedAt, committed);
  if (!finalized) {
    const latest = await storage.getRecord('migration');
    if (!latest || !isPlainRecord(latest.payload) || latest.payload.status !== 'committed' || latest.payload.migrationId !== plan.migrationId) {
      throw new Error('Food Foundry could not finalize its migration journal. Its source keys and saved records were preserved for retry.');
    }
  }
  return { status: 'committed', migrationId: plan.migrationId, sourceFormat: plan.sourceFormat, alreadyMigrated: false };
}
