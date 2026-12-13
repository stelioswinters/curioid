import assert from 'node:assert/strict';
import {
  FOOD_FOUNDRY_LEGACY_KEYS,
  FOOD_FOUNDRY_MANIFEST,
  initializeFoodFoundryMigration,
  prepareFoodFoundryMigration,
  readFoodFoundryLegacySources,
} from '../src/experiences/food-foundry-core.ts';
import type { AppStorage } from '../src/lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../src/lib/storage/model.ts';

const v2State = {
  version: 2,
  known: ['bacon', 'apple', 'flatbread'],
  items: {
    flatbread: { id: 'flatbread', name: 'Flatbread', recipeInputs: ['dough', 'heat'], sourceIngredients: ['flour', 'water'] },
  },
  pairs: { 'dough::heat': 'flatbread' },
  log: [{ a: 'dough', b: 'heat', result: 'flatbread', at: 1700000000000, xp: 15 }],
  trash: [],
  xp: 150,
  custom: [],
  pinned: ['flatbread'],
  workspace: ['flatbread'],
  shopping: [{ id: 'shop-flour', text: 'Flour', done: false }],
  dailyQuest: { date: '2026-12-10', progress: 1, rewarded: false },
  game: { schemaVersion: 1, flavor: 24, lifetimeFlavor: 80, passiveBase: 1, paidPairs: ['dough::heat'], ownedRules: ['quiet-simmer'], equippedRules: ['quiet-simmer'] },
  expedition: {
    schemaVersion: 1,
    activeRun: null,
    lastResult: { runId: 'service-001', status: 'completed', days: 6, score: 340, coins: 24, reputation: 12, plates: 6, finishedAt: 1700000000000 },
    completedRuns: ['service-001'],
    rewardLedger: [{ key: 'service-001:order-01', runId: 'service-001', orderId: 'order-01', itemId: 'expedition-service-001-order-01', ingredientIds: ['tomato', 'basil'], ingredients: [], cookbookAdded: true, coins: 4, reputation: 2, score: 45, createdAt: 1700000000000 }],
    lifetime: { runsStarted: 2, runsCompleted: 1, runsFailed: 0, runsAbandoned: 1, platesServed: 6, bestScore: 340 },
  },
};
const rawV2 = JSON.stringify(v2State);
const rawV1 = JSON.stringify({ recipes: [{ id: 'found-apple-pie', name: 'Apple Pie', ingredients: ['apple', 'flour'], summary: 'A carried recipe.' }] });
const layout = JSON.stringify({ mode: 'free', positions: { pantry: { x: 12, y: 18 } }, itemPositions: { flatbread: { x: 40, y: 50 } } });
const sources = new Map([
  [FOOD_FOUNDRY_LEGACY_KEYS.current, rawV2],
  [FOOD_FOUNDRY_LEGACY_KEYS.previous, rawV1],
  [FOOD_FOUNDRY_LEGACY_KEYS.theme, 'solar'],
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout, layout],
]);
const originalSources = [...sources.entries()];
const reads: string[] = [];
const readonlyStorage = {
  getItem(key: string) {
    reads.push(key);
    return sources.get(key) ?? null;
  },
};
function makeStorage() {
  const records = new Map<string, StoredRecord>();
  const writes: string[] = [];
  let tick = 0;
  const storage = {
    ownerAppId: 'food-alchemy',
    namespace: 'food-alchemy/workspace',
    schemaVersion: 1,
    async getRecord(id: string) { return records.get(id) ?? null; },
    async get(id: string) { return records.get(id)?.payload ?? null; },
    async compareAndPut(id: string, expectedUpdatedAt: string | null, payload: JsonValue) {
      const current = records.get(id) ?? null;
      if ((current?.updatedAt ?? null) !== expectedUpdatedAt) return null;
      const timestamp = new Date(1700000000000 + ++tick).toISOString();
      const record: StoredRecord = {
        storageKey: JSON.stringify(['food-alchemy', 'food-alchemy/workspace', id]),
        ownerAppId: 'food-alchemy',
        namespace: 'food-alchemy/workspace',
        id,
        schemaVersion: 1,
        createdAt: current?.createdAt ?? timestamp,
        updatedAt: timestamp,
        payload: JSON.parse(JSON.stringify(payload)) as JsonValue,
      };
      records.set(id, record);
      writes.push(id);
      return record;
    },
  };
  return { storage: storage as AppStorage, records, writes };
}

assert.equal(FOOD_FOUNDRY_MANIFEST.id, 'food-alchemy');
assert.equal(FOOD_FOUNDRY_MANIFEST.storage.owner, 'food-alchemy');
assert.equal(FOOD_FOUNDRY_MANIFEST.storage.namespace, 'food-alchemy/workspace');
assert.deepEqual(FOOD_FOUNDRY_MANIFEST.storage.legacySources?.map(source => source.name), Object.values(FOOD_FOUNDRY_LEGACY_KEYS));

const snapshot = readFoodFoundryLegacySources(readonlyStorage);
assert.deepEqual(reads, Object.values(FOOD_FOUNDRY_LEGACY_KEYS), 'Only the four exact Food Foundry keys may be read.');
assert.deepEqual([...sources.entries()], originalSources, 'The original legacy values remain byte-for-byte unchanged.');
const plan = prepareFoodFoundryMigration(snapshot, 1700000000000);
assert.equal(plan.sourceFormat, 'v2', 'The current v2 save takes precedence when both legacy generations exist.');
assert.ok(plan.migrationId.startsWith('food-foundry-readonly-'));
assert.deepEqual((plan.cookbook as {state:{known:string[]}}).state.known, v2State.known);
assert.equal((plan.cookbook as {state:{expedition?:unknown}}).state.expedition, undefined, 'Expedition is stored as a separate owner-scoped record.');
assert.deepEqual((plan.expedition as {store:{completedRuns:string[]}}).store.completedRuns, ['service-001']);
assert.deepEqual((plan.expedition as {store:{rewardLedger:unknown[]}}).store.rewardLedger, v2State.expedition.rewardLedger);
assert.equal((plan.preferences as {preferences:{theme:string}}).preferences.theme, 'solar');
assert.deepEqual((plan.preferences as {preferences:{iconLayout:{mode:string}}}).preferences.iconLayout.mode, 'free');

const {storage, records, writes} = makeStorage();
const migrated = await initializeFoodFoundryMigration(storage, readonlyStorage, 1700000000000);
assert.equal(migrated.status, 'committed');
assert.equal(migrated.sourceFormat, 'v2');
assert.equal(migrated.alreadyMigrated, false);
assert.deepEqual([...records.keys()].sort(), ['cookbook', 'expedition', 'migration', 'preferences']);
assert.deepEqual([...writes].sort(), ['cookbook', 'expedition', 'migration', 'preferences']);
for (const record of records.values()) {
  assert.equal(record.ownerAppId, 'food-alchemy');
  assert.equal(record.namespace, 'food-alchemy/workspace');
  assert.equal(record.schemaVersion, 1);
}
assert.equal((records.get('migration')?.payload as {status:string}).status, 'committed');
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.current), rawV2);
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.previous), rawV1);
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.theme), 'solar');
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.iconLayout), layout);
const writesAfterCommit = writes.length;
const noLegacyReads = { getItem() { throw new Error('Committed migration must not reread or rewrite legacy storage.'); } };
const repeated = await initializeFoodFoundryMigration(storage, noLegacyReads, 1800000000000);
assert.equal(repeated.alreadyMigrated, true);
assert.equal(writes.length, writesAfterCommit);

const previousOnly = prepareFoodFoundryMigration({
  [FOOD_FOUNDRY_LEGACY_KEYS.current]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.previous]: rawV1,
  [FOOD_FOUNDRY_LEGACY_KEYS.theme]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout]: null,
}, 1700000000000);
assert.equal(previousOnly.sourceFormat, 'v1');
const previousCookbook = (previousOnly.cookbook as {state:{known:string[];items:Record<string,{recipeInputs:string[];name:string}>}}).state;
assert.ok(previousCookbook.known.includes('legacy-0-apple-pie'));
assert.deepEqual(previousCookbook.items['legacy-0-apple-pie'].recipeInputs, ['apple', 'flour']);
assert.equal(prepareFoodFoundryMigration({
  [FOOD_FOUNDRY_LEGACY_KEYS.current]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.previous]: rawV1,
  [FOOD_FOUNDRY_LEGACY_KEYS.theme]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout]: null,
}, 1900000000000).migrationId, previousOnly.migrationId, 'Legacy v1 migration IDs and payloads remain stable across retries.');

const empty = prepareFoodFoundryMigration({
  [FOOD_FOUNDRY_LEGACY_KEYS.current]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.previous]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.theme]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout]: null,
});
assert.equal(empty.sourceFormat, 'empty');
assert.deepEqual((empty.cookbook as {state:{known:string[]}}).state.known, ['bacon', 'apple']);

const damagedStorage = makeStorage();
const damagedSource = { getItem(key: string) { return key === FOOD_FOUNDRY_LEGACY_KEYS.current ? '{broken-food-foundry' : null; } };
await assert.rejects(() => initializeFoodFoundryMigration(damagedStorage.storage, damagedSource), /malformed JSON/);
assert.equal(damagedStorage.writes.length, 0, 'Malformed legacy data must fail closed before creating new records.');

assert.throws(() => prepareFoodFoundryMigration({
  [FOOD_FOUNDRY_LEGACY_KEYS.current]: '{}',
  [FOOD_FOUNDRY_LEGACY_KEYS.previous]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.theme]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout]: null,
}), /unsupported or incomplete version 2 format/);

console.log('Food Foundry 2.1 migration contracts passed: canonical owner, read-only v2/v1 sources, bounded validation, separate Expedition and preferences records, resumable idempotent journal and fail-closed recovery.');
