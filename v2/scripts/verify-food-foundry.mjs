const foodCatalogue = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../src/data/experiences/games.json', import.meta.url), 'utf8'));
const foodFoundryEntry = foodCatalogue.find(item => item.id === 'food-alchemy');
assert.equal(foodFoundryEntry?.v2Path, 'apps/food-foundry/', 'The existing Food Foundry 2.1 preview must be discoverable under its stable ID.');
const foodFoundryPage = await (await import('node:fs/promises')).readFile(new URL('../src/pages/apps/food-foundry/index.astro', import.meta.url), 'utf8');
assert.match(foodFoundryPage, /PRIVATE FEATURE PREVIEW/, 'Food Foundry must remain visibly labelled as a private feature preview.');
assert.match(foodFoundryPage, /Open established edition/, 'The original Food Foundry edition must remain available as a compatibility path.');
assert.equal(FOOD_FOUNDRY_INGREDIENT_COUNT, 141, 'The 141-ingredient discovery set must remain intact.');
assert.equal(FOOD_FOUNDRY_RECIPE_COUNT, 259, 'The 259 authored recipe pair set must remain intact.');
import assert from 'node:assert/strict';
import {
  FOOD_FOUNDRY_LEGACY_KEYS,
  FOOD_FOUNDRY_MANIFEST,
  initializeFoodFoundryMigration,
  prepareFoodFoundryMigration,
  prepareFoodFoundryBackupImport,
  readFoodFoundryLegacySources,
} from '../src/experiences/food-foundry-core.ts';
import { FOOD_FOUNDRY_INGREDIENT_COUNT, FOOD_FOUNDRY_RECIPE_COUNT, addFoodFoundryCustomIngredient, buyFoodFoundryKitchenRule, buyFoodFoundryLineCookUpgrade, buyFoodFoundryRuleSlot, chooseNextFoodFoundryKitchenNote, combineFoodFoundryItems, createFoodFoundryBaseItems, createFoodFoundryDiscoveryState, equipFoodFoundryKitchenRule, foodFoundryAuthoredRecipeForPair, foodFoundryFlavorRate, foodFoundryPantryUnlockCost, tickFoodFoundryFlavor, unlockFoodFoundryIngredient } from '../src/experiences/food-foundry-discovery.ts';
import { FOOD_FOUNDRY_EXPEDITION_ENGINE } from '../src/experiences/food-foundry-expedition-engine.js';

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
const invalidV1 = JSON.stringify({ recipes: [{ id: 'found-broken', name: 'Broken recipe', ingredients: ['apple', {bad: true}] }] });
const layout = JSON.stringify({ mode: 'free', positions: { pantry: { x: 12, y: 18 } }, itemPositions: { flatbread: { x: 40, y: 50 } } });
const sources = new Map([
  [FOOD_FOUNDRY_LEGACY_KEYS.current, rawV2],
  [FOOD_FOUNDRY_LEGACY_KEYS.previous, rawV1],
  [FOOD_FOUNDRY_LEGACY_KEYS.theme, 'solar'],
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout, layout],
]);
const originalSources = [...sources.entries()];
const reads = [];
const readonlyStorage = {
  getItem(key) {
    reads.push(key);
    return sources.get(key) ?? null;
  },
};
function makeStorage() {
  const records = new Map();
  const writes = [];
  let tick = 0;
  const storage = {
    ownerAppId: 'food-alchemy',
    namespace: 'food-alchemy/workspace',
    schemaVersion: 1,
    async getRecord(id) { return records.get(id) ?? null; },
    async get(id) { return records.get(id)?.payload ?? null; },
    async compareAndPut(id, expectedUpdatedAt, payload) {
      const current = records.get(id) ?? null;
      if ((current?.updatedAt ?? null) !== expectedUpdatedAt) return null;
      const timestamp = new Date(1700000000000 + ++tick).toISOString();
      const record = {
        storageKey: JSON.stringify(['food-alchemy', 'food-alchemy/workspace', id]),
        ownerAppId: 'food-alchemy',
        namespace: 'food-alchemy/workspace',
        id,
        schemaVersion: 1,
        createdAt: current?.createdAt ?? timestamp,
        updatedAt: timestamp,
        payload: JSON.parse(JSON.stringify(payload)),
      };
      records.set(id, record);
      writes.push(id);
      return record;
    },
  };
  return { storage, records, writes };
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
assert.deepEqual(plan.cookbook.state.known, v2State.known);
assert.equal(plan.cookbook.state.expedition, undefined, 'Expedition is stored as a separate owner-scoped record.');
assert.deepEqual(plan.expedition.store.completedRuns, ['service-001']);
assert.deepEqual(plan.expedition.store.rewardLedger, v2State.expedition.rewardLedger);
assert.equal(plan.preferences.preferences.theme, 'solar');
assert.deepEqual(plan.preferences.preferences.iconLayout.mode, 'free');

const portableBackup = {
  format:'curioid-food-foundry-workspace-export',
  version:1,
  exportedAt:new Date(1700000000000).toISOString(),
  cookbook:plan.cookbook.state,
  expedition:plan.expedition,
  preferences:plan.preferences,
};
const importedBackup = prepareFoodFoundryBackupImport(portableBackup,1700000000000);
assert.deepEqual(importedBackup.cookbook.state,plan.cookbook.state);
assert.deepEqual(importedBackup.expedition.store,plan.expedition.store);
assert.deepEqual(importedBackup.preferences.preferences,plan.preferences.preferences);
assert.ok(importedBackup.migrationId.startsWith('food-foundry-backup-'));
assert.equal(importedBackup.cookbook.state.expedition,undefined,'Backup import keeps Expedition outside Cookbook ownership.');
assert.throws(()=>prepareFoodFoundryBackupImport({...portableBackup,format:'other-app-export'}),/not a supported Food Foundry/);
assert.throws(()=>prepareFoodFoundryBackupImport({...portableBackup,exportedAt:'not-a-date'}),/invalid export date/);
assert.throws(()=>prepareFoodFoundryBackupImport({...portableBackup,cookbook:{...portableBackup.cookbook,version:99}}),/unsupported or incomplete version 2 format/);
assert.throws(()=>prepareFoodFoundryBackupImport({...portableBackup,expedition:{...portableBackup.expedition,version:99}}),/not a supported Food Foundry/);
assert.throws(()=>prepareFoodFoundryBackupImport({...portableBackup,preferences:{...portableBackup.preferences,preferences:{theme:'solar',iconLayout:{mode:'free',positions:{pantry:{x:120,y:20}}}}}}),/invalid position/);

const {storage, records, writes} = makeStorage();
const migrated = await initializeFoodFoundryMigration(storage, readonlyStorage, 1700000000000);
assert.equal(migrated.status, 'committed');
assert.equal(migrated.sourceFormat, 'v2');
assert.equal(migrated.alreadyMigrated, false);
assert.deepEqual([...records.keys()].sort(), ['cookbook', 'expedition', 'migration', 'preferences']);
assert.deepEqual([...writes].sort(), ['cookbook', 'expedition', 'migration', 'migration', 'preferences']);
for (const record of records.values()) {
  assert.equal(record.ownerAppId, 'food-alchemy');
  assert.equal(record.namespace, 'food-alchemy/workspace');
  assert.equal(record.schemaVersion, 1);
}
assert.equal(records.get('migration')?.payload.status, 'committed');
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.current), rawV2);
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.previous), rawV1);
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.theme), 'solar');
assert.equal(sources.get(FOOD_FOUNDRY_LEGACY_KEYS.iconLayout), layout);
const writesAfterCommit = writes.length;
const noLegacyReads = { getItem() { throw new Error('Committed migration must not reread or rewrite legacy storage.'); } };
const repeated = await initializeFoodFoundryMigration(storage, noLegacyReads, 1800000000000);
assert.equal(repeated.alreadyMigrated, true);
assert.equal(writes.length, writesAfterCommit);

for (const [id, payload] of [
  ['cookbook', importedBackup.cookbook],
  ['expedition', importedBackup.expedition],
  ['preferences', importedBackup.preferences],
]) {
  const current = records.get(id);
  assert.ok(current);
  assert.ok(await storage.compareAndPut(id, current.updatedAt, payload), 'A validated backup record should replace only its matching owner record.');
}
const restoredMigration = await initializeFoodFoundryMigration(storage, noLegacyReads, 2000000000000);
assert.equal(restoredMigration.alreadyMigrated, true);
assert.equal(restoredMigration.migrationId, importedBackup.migrationId);
assert.equal(restoredMigration.sourceFormat, 'v2');
assert.equal(records.get('migration')?.payload.migrationId, migrated.migrationId, 'The original read-only legacy migration journal remains intact after backup restore.');

const previousOnly = prepareFoodFoundryMigration({
  [FOOD_FOUNDRY_LEGACY_KEYS.current]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.previous]: rawV1,
  [FOOD_FOUNDRY_LEGACY_KEYS.theme]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout]: null,
}, 1700000000000);
assert.equal(previousOnly.sourceFormat, 'v1');
assert.throws(() => prepareFoodFoundryMigration({
  [FOOD_FOUNDRY_LEGACY_KEYS.current]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.previous]: invalidV1,
  [FOOD_FOUNDRY_LEGACY_KEYS.theme]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout]: null,
}), /unsupported or damaged recipe format/);
const previousCookbook = previousOnly.cookbook.state;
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
assert.deepEqual(empty.cookbook.state.known, ['bacon', 'apple']);

const damagedStorage = makeStorage();
const damagedSource = { getItem(key) { return key === FOOD_FOUNDRY_LEGACY_KEYS.current ? '{broken-food-foundry' : null; } };
await assert.rejects(() => initializeFoodFoundryMigration(damagedStorage.storage, damagedSource), /malformed JSON/);
assert.equal(damagedStorage.writes.length, 0, 'Malformed legacy data must fail closed before creating new records.');

assert.throws(() => prepareFoodFoundryMigration({
  [FOOD_FOUNDRY_LEGACY_KEYS.current]: '{}',
  [FOOD_FOUNDRY_LEGACY_KEYS.previous]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.theme]: null,
  [FOOD_FOUNDRY_LEGACY_KEYS.iconLayout]: null,
}), /unsupported or incomplete version 2 format/);


assert.equal(FOOD_FOUNDRY_INGREDIENT_COUNT, 141);
assert.equal(FOOD_FOUNDRY_RECIPE_COUNT, 259);
assert.deepEqual(createFoodFoundryBaseItems().flour, {
  id: 'flour', name: 'Flour', family: 'grain', kind: 'ingredient',
  summary: 'A pantry ingredient in the grain family.', depth: 0, rarity: 'common',
});
assert.equal(foodFoundryAuthoredRecipeForPair('flour', 'water')?.id, 'dough');
assert.equal(foodFoundryAuthoredRecipeForPair('water', 'flour')?.id, 'dough', 'Authored pair lookup is order-independent.');

let discovery = createFoodFoundryDiscoveryState();
const dough = combineFoodFoundryItems(discovery, 'flour', 'water', 1700000000000);
assert.equal(dough.item.id, 'dough');
assert.equal(dough.item.kind, 'component');
assert.deepEqual(dough.item.recipeInputs, ['flour', 'water']);
assert.equal(dough.xpGain, 10);
discovery = dough.state;
const doughRepeat = combineFoodFoundryItems(discovery, 'water', 'flour', 1700000001000);
assert.equal(doughRepeat.fresh, false);
assert.equal(doughRepeat.item.id, 'dough');
assert.equal(doughRepeat.state, discovery, 'Repeating an authored pairing is idempotent.');

const flatbread = combineFoodFoundryItems(discovery, 'dough', 'heat', 1700000002000);
assert.equal(flatbread.item.id, 'flatbread');
assert.equal(flatbread.item.kind, 'dish');
assert.deepEqual(flatbread.item.sourceIngredients, ['flour', 'water']);
assert.equal(flatbread.flavorReward.eligible, true);
assert.ok(flatbread.state.game.passiveBase > 0);
assert.ok(flatbread.state.game.paidPairs.includes('dough::heat'));
discovery = flatbread.state;
const yeastDough = combineFoodFoundryItems(discovery, 'yeast', 'dough', 1700000003000);
assert.equal(yeastDough.item.id, 'risen-dough');
const loaf = combineFoodFoundryItems(yeastDough.state, 'heat', 'risen-dough', 1700000004000);
assert.equal(loaf.item.id, 'loaf-bread');
assert.deepEqual(loaf.item.sourceIngredients, ['flour', 'water', 'yeast']);
assert.ok(loaf.state.known.includes('loaf-bread'), 'Multi-step recipe chains become valid next-stage ingredients.');

const marketStart = createFoodFoundryDiscoveryState({
  items: { 'baked-potato': { id:'baked-potato', name:'Baked potato', family:'dish', kind:'dish', recipeInputs:['potato','heat'], sourceIngredients:['potato'], depth:1, rarity:'common' } },
  known: ['bacon','apple','baked-potato'],
  pairs: { 'heat::potato':'baked-potato' },
  game: { schemaVersion:1,flavor:0,lifetimeFlavor:0,passiveBase:0,lineCookLevel:0,slots:3,ownedRules:['garden-glow','balanced-pair','layered-pantry'],equippedRules:['garden-glow','balanced-pair','layered-pantry'],paidPairs:[],claimedMilestones:[],note:{families:['produce','spice'],complete:false},lastPayout:0 },
});
const originalMarket = JSON.parse(JSON.stringify(marketStart.game));
const cheesyPotato = combineFoodFoundryItems(marketStart, 'cheese', 'baked-potato', 1700000005000);
assert.equal(cheesyPotato.item.id, 'cheese-baked-potato');
assert.deepEqual(cheesyPotato.flavorReward.applied, ['Garden Glow','Balanced Pair','Layered Pantry']);
assert.ok(cheesyPotato.flavorReward.payout > cheesyPotato.flavorReward.base);
assert.ok(cheesyPotato.state.game.flavor > 0);
assert.ok(cheesyPotato.state.game.lifetimeFlavor >= cheesyPotato.state.game.flavor);
assert.ok(cheesyPotato.state.game.paidPairs.includes('baked-potato::cheese'));
assert.deepEqual(marketStart.game, originalMarket, 'The pure Discovery engine never mutates the caller’s existing Kitchen Market state.');

const experimentStart = createFoodFoundryDiscoveryState();
const experimentA = combineFoodFoundryItems(experimentStart, 'blueberry', 'bacon', 1700000006000);
const experimentB = combineFoodFoundryItems(experimentStart, 'bacon', 'blueberry', 1700000007000);
assert.equal(experimentA.item.kind, 'experiment');
assert.equal(experimentA.item.family, 'experiment');
assert.match(experimentA.item.name, /^Experiment:/);
assert.match(experimentA.item.summary, /unverified/i);
assert.match(experimentA.item.method, /not.*cooking instructions/i);
assert.equal(experimentA.item.id, experimentB.item.id, 'Unknown pair IDs are deterministic regardless of ingredient order.');
assert.equal(experimentA.xpGain, 2);
assert.equal(experimentA.flavorReward.payout, 0, 'Unknown experiments never mint Kitchen Market Flavor.');
assert.deepEqual(experimentStart.known, ['bacon','apple'], 'The pure engine does not mutate the source workspace.');


const pantryStart = createFoodFoundryDiscoveryState();
assert.equal(foodFoundryPantryUnlockCost(pantryStart), 25);
const insufficient = unlockFoodFoundryIngredient(pantryStart, 'tomato');
assert.equal(insufficient.status, 'insufficient-flavor');
assert.equal(insufficient.state, pantryStart, 'An unaffordable unlock cannot mutate the pantry.');
const pantryFunded = createFoodFoundryDiscoveryState({ game:{...pantryStart.game,flavor:25,lifetimeFlavor:100} });
const tomatoUnlock = unlockFoodFoundryIngredient(pantryFunded, 'tomato');
assert.equal(tomatoUnlock.status, 'unlocked');
assert.equal(tomatoUnlock.cost, 25);
assert.ok(tomatoUnlock.state.known.includes('tomato'));
assert.equal(tomatoUnlock.state.game.flavor, 0);
assert.equal(pantryFunded.game.flavor, 25, 'Pantry unlocks must leave the original workspace unchanged.');
assert.equal(foodFoundryPantryUnlockCost(tomatoUnlock.state), 40);
assert.equal(unlockFoodFoundryIngredient(tomatoUnlock.state, 'tomato').status, 'already-unlocked');
assert.equal(unlockFoodFoundryIngredient(tomatoUnlock.state, 'heat').status, 'tool-item');

const customStart = createFoodFoundryDiscoveryState();
const customA = addFoodFoundryCustomIngredient(customStart, 'Blueberry leaves', 1700000010000);
const customB = addFoodFoundryCustomIngredient(customStart, 'Blueberry leaves', 1700000010000);
assert.equal(customA.status, 'added');
assert.equal(customA.item.family, 'fruit');
assert.equal(customA.item.kind, 'ingredient');
assert.equal(customA.item.id, customB.item.id, 'Custom item identity is stable for the same operation input.');
assert.equal(addFoodFoundryCustomIngredient(customA.state, 'Blueberry leaves').status, 'duplicate');
assert.equal(addFoodFoundryCustomIngredient(customA.state, 'x').status, 'too-short');
assert.deepEqual(customStart.known, ['bacon','apple']);

let market = createFoodFoundryDiscoveryState({game:{...pantryStart.game,flavor:2000,lifetimeFlavor:2400}});
const boughtRule = buyFoodFoundryKitchenRule(market, 'garden-glow');
assert.equal(boughtRule.status, 'purchased');
assert.equal(boughtRule.cost, 55);
assert.ok(boughtRule.state.game.ownedRules.includes('garden-glow'));
assert.equal(market.game.flavor, 2000, 'Market purchases must be immutable.');
const equippedRule = equipFoodFoundryKitchenRule(boughtRule.state, 'garden-glow');
assert.equal(equippedRule.status, 'equipped');
assert.ok(equippedRule.state.game.equippedRules.includes('garden-glow'));
assert.equal(equipFoodFoundryKitchenRule(equippedRule.state, 'garden-glow').status, 'already-equipped');
const marketWithSlots = buyFoodFoundryRuleSlot(equippedRule.state);
assert.equal(marketWithSlots.status, 'purchased');
assert.equal(marketWithSlots.cost, 280);
assert.equal(marketWithSlots.state.game.slots, 3);
const lineCook = buyFoodFoundryLineCookUpgrade(marketWithSlots.state);
assert.equal(lineCook.status, 'purchased');
assert.equal(lineCook.cost, 125);
assert.equal(lineCook.state.game.lineCookLevel, 1);
assert.ok(foodFoundryFlavorRate(lineCook.state) >= 0);
const nextNote = chooseNextFoodFoundryKitchenNote(lineCook.state);
assert.deepEqual(nextNote.game.note.families, ['grain','dairy']);
assert.equal(nextNote.game.note.complete, false);
assert.deepEqual(lineCook.state.game.note.families, ['produce','spice']);

const passiveState = createFoodFoundryDiscoveryState({
  items:{ flatbread:{id:'flatbread',name:'Flatbread',family:'dish',kind:'dish',recipeInputs:['dough','heat'],sourceIngredients:['flour','water'],depth:2,rarity:'common'} },
  known:['bacon','apple','flatbread'],
  pairs:{ 'dough::heat':'flatbread' },
  game:{...pantryStart.game,flavor:10,lifetimeFlavor:10,paidPairs:['dough::heat']},
});
const passiveRate = foodFoundryFlavorRate(passiveState);
assert.ok(passiveRate > 0);
const passiveTick = tickFoodFoundryFlavor(passiveState, 2);
assert.ok(passiveTick.game.flavor > passiveState.game.flavor);
assert.ok(Math.abs((passiveTick.game.flavor - passiveState.game.flavor) - (passiveRate * 2)) < 1e-9, 'Passive earnings should match the calculated two-second rate within floating-point precision.');
assert.equal(passiveState.game.flavor, 10, 'Passive earnings must not mutate the caller state.');

console.log('Food Foundry 2.1 Discovery Lab checks passed: 141 ingredients, 259 authored pairs, stable recipes, multi-step chains, idempotent discoveries, safe experiments and retained Kitchen Market rewards.');


const expeditionIngredients = [
  {id:'tomato',name:'Tomato',family:'produce'},
  {id:'basil',name:'Basil',family:'spice'},
  {id:'flour',name:'Flour',family:'grain'},
  {id:'cheese',name:'Cheese',family:'dairy'},
  {id:'apple',name:'Apple',family:'fruit'},
  {id:'lentil',name:'Lentils',family:'legume'},
];
const expeditionA = FOOD_FOUNDRY_EXPEDITION_ENGINE.startRun(
  FOOD_FOUNDRY_EXPEDITION_ENGINE.createStore(),
  {runId:'exp-food-test-001',seed:'curioid-six-day-regression',ingredients:expeditionIngredients,createdAt:1700000100000},
);
const expeditionB = FOOD_FOUNDRY_EXPEDITION_ENGINE.startRun(
  FOOD_FOUNDRY_EXPEDITION_ENGINE.createStore(),
  {runId:'exp-food-test-001',seed:'curioid-six-day-regression',ingredients:expeditionIngredients,createdAt:1700000100000},
);
assert.deepEqual(expeditionA.run.orders,expeditionB.run.orders,'The same seed and pantry must generate identical six-service orders.');
assert.equal(expeditionA.run.orders.length,6);
assert.equal(expeditionA.run.day,1);
assert.ok(expeditionA.run.actionsRemaining>0);
let completedExpedition = expeditionA.store;
for(let day=1;day<=6;day++){
  const order=FOOD_FOUNDRY_EXPEDITION_ENGINE.currentOrder(completedExpedition);
  assert.ok(order,'Every seeded service day must have an order.');
  for(const id of order.required){
    const active=completedExpedition.activeRun;
    assert.ok(active);
    if(active.prepared[id])continue;
    if((active.stock[id]||0)<1){
      completedExpedition=FOOD_FOUNDRY_EXPEDITION_ENGINE.applyAction(completedExpedition,{type:'source',ingredientId:id},1700000100000+day*100).store;
    }
    completedExpedition=FOOD_FOUNDRY_EXPEDITION_ENGINE.applyAction(completedExpedition,{type:'prepare',ingredientId:id},1700000100000+day*100+10).store;
  }
  completedExpedition=FOOD_FOUNDRY_EXPEDITION_ENGINE.applyAction(completedExpedition,{type:'cook'},1700000100000+day*100+20).store;
}
assert.equal(completedExpedition.activeRun,null);
assert.equal(completedExpedition.lastResult.status,'completed');
assert.equal(completedExpedition.lastResult.days,6);
assert.equal(completedExpedition.lastResult.plates,6);
assert.equal(completedExpedition.rewardLedger.length,6);
assert.equal(completedExpedition.rewardLedger.every(reward=>reward.cookbookAdded===false),true,'Served dishes begin as uncommitted permanent rewards.');
assert.deepEqual(completedExpedition.completedRuns,['exp-food-test-001']);
assert.equal(completedExpedition.lifetime.runsCompleted,1);
const exportedExpeditionMeta=FOOD_FOUNDRY_EXPEDITION_ENGINE.exportMeta(completedExpedition);
const mergedExpeditionMeta=FOOD_FOUNDRY_EXPEDITION_ENGINE.mergeMeta(FOOD_FOUNDRY_EXPEDITION_ENGINE.createStore(),exportedExpeditionMeta);
const mergedAgain=FOOD_FOUNDRY_EXPEDITION_ENGINE.mergeMeta(mergedExpeditionMeta,exportedExpeditionMeta);
assert.deepEqual(mergedAgain,mergedExpeditionMeta,'Expedition permanent meta merge must be idempotent.');
let upgradeRun=FOOD_FOUNDRY_EXPEDITION_ENGINE.startRun(FOOD_FOUNDRY_EXPEDITION_ENGINE.createStore(),{runId:'exp-upgrade-test',seed:'upgrade-seed',ingredients:expeditionIngredients,createdAt:1700000200000}).store;
upgradeRun={...upgradeRun,activeRun:{...upgradeRun.activeRun,coins:20}};
const upgrade=FOOD_FOUNDRY_EXPEDITION_ENGINE.buyUpgrade(upgradeRun,'pantry-rack');
assert.equal(upgrade.store.activeRun.upgrades['pantry-rack'],true);
assert.equal(FOOD_FOUNDRY_EXPEDITION_ENGINE.normalizeStore(upgrade.store).activeRun.upgrades['pantry-rack'],true);

console.log('Food Foundry 2.1 migration contracts passed: canonical owner, read-only v2/v1 sources, bounded validation, separate Expedition and preferences records, resumable idempotent journal and fail-closed recovery.');
