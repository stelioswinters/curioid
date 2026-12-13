import ingredientData from '../data/food-foundry-ingredients.json' with { type: 'json' };
import recipeData from '../data/food-foundry-recipes.json' with { type: 'json' };

export type FoodFamily = 'produce' | 'fruit' | 'grain' | 'legume' | 'protein' | 'dairy' | 'pantry' | 'spice' | 'liquid' | 'process';
export type FoodItemKind = 'ingredient' | 'tool' | 'component' | 'dish' | 'experiment';
export type FoodRarity = 'common' | 'uncommon' | 'rare' | 'legendary';
export interface FoodIngredientDefinition { readonly id: string; readonly name: string; readonly family: FoodFamily; }
export interface FoodRecipeDefinition {
  readonly a: string; readonly b: string; readonly pairKey: string; readonly id: string;
  readonly name: string; readonly kind: 'dish' | 'component'; readonly summary: string; readonly method: string;
  readonly rarity: FoodRarity;
}
export interface FoodFoundryItem {
  id: string; name: string; family: string; kind: FoodItemKind; summary: string; method?: string;
  recipeInputs?: string[]; sourceIngredients?: string[]; depth: number; rarity: FoodRarity;
  createdAt?: number; origin?: string; flavorProfile?: Record<string, number>;
}
export interface FoodFoundryKitchenGame {
  schemaVersion: 1; flavor: number; lifetimeFlavor: number; passiveBase: number; lineCookLevel: number;
  slots: number; ownedRules: string[]; equippedRules: string[]; paidPairs: string[]; claimedMilestones: number[];
  note: { families: string[]; complete: boolean }; lastPayout: number;
}
export interface FoodFoundryShoppingItem {
  readonly id: string;
  readonly text: string;
  readonly done: boolean;
}
export interface FoodFoundryTrashItemRecord {
  readonly id: string;
  readonly item: FoodFoundryItem;
  readonly known: boolean;
  readonly custom: boolean;
  readonly pinned: boolean;
  readonly workspace: boolean;
  readonly base: boolean;
}
export interface FoodFoundryTrashBatch {
  readonly id: string;
  readonly removedAt: number;
  readonly items: FoodFoundryTrashItemRecord[];
  readonly pairs: Array<[string,string]>;
  readonly log: Array<Record<string,unknown>>;
}
export interface FoodFoundryDiscoveryState {
  version: 2; known: string[]; items: Record<string, FoodFoundryItem>; pairs: Record<string, string>;
  log: Array<Record<string, unknown>>; xp: number; custom?: string[]; pinned?: string[];
  workspace?: string[]; trash?: FoodFoundryTrashBatch[]; shopping?: FoodFoundryShoppingItem[];
  game?: FoodFoundryKitchenGame | null;
  [key: string]: unknown;
}
export interface FoodFoundryDiscoveryResult {
  readonly state: FoodFoundryDiscoveryState;
  readonly item: FoodFoundryItem;
  readonly pair: string;
  readonly fresh: boolean;
  readonly xpGain: number;
  readonly flavorReward: { payout: number; base: number; applied: string[]; noteBonus: number; milestoneBonus: number; eligible: boolean };
}
type PlainRecord = Record<string, unknown>;
const ingredientRows = ingredientData as readonly FoodIngredientDefinition[];
const recipeRows = recipeData as readonly FoodRecipeDefinition[];
const validFamilies = new Set<FoodFamily>(['produce','fruit','grain','legume','protein','dairy','pantry','spice','liquid','process']);
const ingredientIds = new Set<string>();
for (const item of ingredientRows) {
  if (!item || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(item.id) || !item.name.trim() || !validFamilies.has(item.family) || ingredientIds.has(item.id)) {
    throw new Error('Food Foundry ingredient catalogue contains an invalid or duplicate source entry.');
  }
  ingredientIds.add(item.id);
}
const recipeByPair = new Map<string, FoodRecipeDefinition>();
const recipeOutputIds = new Set<string>();
for (const recipe of recipeRows) {
  if (!recipe || recipe.pairKey !== [recipe.a, recipe.b].sort().join('::') ||
      !/^[a-z0-9][a-z0-9-]{0,47}$/.test(recipe.a) || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(recipe.b) ||
      !/^[a-z0-9][a-z0-9-]{0,63}$/.test(recipe.id) || !recipe.name.trim() ||
      !['dish','component'].includes(recipe.kind) || !recipe.summary.trim() || !recipe.method.trim() ||
      !['common','uncommon','rare','legendary'].includes(recipe.rarity) || recipeByPair.has(recipe.pairKey) || recipeOutputIds.has(recipe.id)) {
    throw new Error('Food Foundry authored recipe graph contains an invalid, duplicate or unstable source entry.');
  }
  recipeByPair.set(recipe.pairKey, Object.freeze({ ...recipe }));
  recipeOutputIds.add(recipe.id);
}
const knownSourceIds = new Set([...ingredientIds, ...recipeOutputIds]);
for (const recipe of recipeRows) {
  if (!knownSourceIds.has(recipe.a) || !knownSourceIds.has(recipe.b)) {
    throw new Error('Food Foundry authored recipe graph references a missing ingredient or intermediate output.');
  }
}
export const FOOD_FOUNDRY_INGREDIENT_COUNT = ingredientRows.length;
export const FOOD_FOUNDRY_RECIPE_COUNT = recipeByPair.size;
export const FOOD_FOUNDRY_INGREDIENTS: readonly FoodIngredientDefinition[] = Object.freeze(ingredientRows.map(item => Object.freeze({ ...item })));
export const FOOD_FOUNDRY_AUTHORED_RECIPES: readonly FoodRecipeDefinition[] = Object.freeze([...recipeByPair.values()]);
export function foodFoundryPairKey(a: string, b: string): string {
  return [String(a), String(b)].sort().join('::');
}
function cleanText(value: unknown, max = 100): string {
  return String(value ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
}
function slug(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 52) || 'item';
}
function hashPair(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619) >>> 0;
  return hash.toString(36);
}
const baseItems: Readonly<Record<string, FoodFoundryItem>> = Object.freeze(Object.fromEntries(ingredientRows.map(item => [item.id, Object.freeze({
  id: item.id, name: item.name, family: item.family, kind: item.id === 'heat' ? 'tool' : 'ingredient',
  summary: item.id === 'heat' ? 'A kitchen tool used to finish prepared items.' : 'A pantry ingredient in the ' + item.family + ' family.',
  depth: 0, rarity: 'common',
})])));
export function createFoodFoundryBaseItems(): Record<string, FoodFoundryItem> {
  return Object.fromEntries(Object.entries(baseItems).map(([id, item]) => [id, { ...item }]));
}
function isPlainRecord(value: unknown): value is PlainRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function itemFor(state: FoodFoundryDiscoveryState, id: string): FoodFoundryItem | null {
  return state.items[id] || baseItems[id] || null;
}
function sourceIngredientIds(state: FoodFoundryDiscoveryState, item: FoodFoundryItem, seen = new Set<string>()): string[] {
  if (!item.id || seen.has(item.id)) return [];
  seen.add(item.id);
  const direct = Array.isArray(item.sourceIngredients) && item.sourceIngredients.length
    ? item.sourceIngredients : Array.isArray(item.recipeInputs) ? item.recipeInputs : [];
  if (!direct.length) return item.kind === 'tool' ? [] : [item.id];
  const result: string[] = [];
  for (const id of direct) {
    const part = itemFor(state, id);
    if (!part || part.kind === 'tool') continue;
    const nested = part.kind === 'ingredient' || baseItems[id] ? [id] : sourceIngredientIds(state, part, seen);
    result.push(...nested);
  }
  return [...new Set(result)].slice(0, 30);
}
function sourceFamily(state: FoodFoundryDiscoveryState, item: FoodFoundryItem): string {
  if (item.family && !['prepared','dish','experiment','shared-reference'].includes(item.family)) return item.family;
  const families = sourceIngredientIds(state, item).map(id => itemFor(state, id)?.family).filter(Boolean);
  return families[0] || 'pantry';
}
const flavorKeys = ['savory','sweet','sour','bitter','salty','umami','spicy','aromatic'] as const;
const familyFlavor: Record<string, Record<string, number>> = {
  produce:{savory:16,sweet:13,sour:8,bitter:8,salty:2,umami:18,spicy:3,aromatic:32},
  fruit:{savory:3,sweet:48,sour:20,bitter:3,salty:1,umami:2,spicy:1,aromatic:22},
  grain:{savory:13,sweet:9,sour:2,bitter:2,salty:5,umami:10,spicy:1,aromatic:58},
  legume:{savory:19,sweet:7,sour:3,bitter:3,salty:4,umami:33,spicy:2,aromatic:29},
  protein:{savory:22,sweet:2,sour:1,bitter:2,salty:8,umami:43,spicy:1,aromatic:21},
  dairy:{savory:14,sweet:20,sour:7,bitter:2,salty:12,umami:22,spicy:1,aromatic:22},
  pantry:{savory:13,sweet:13,sour:12,bitter:6,salty:12,umami:18,spicy:3,aromatic:23},
  spice:{savory:8,sweet:7,sour:9,bitter:9,salty:2,umami:7,spicy:27,aromatic:41},
  liquid:{savory:10,sweet:5,sour:12,bitter:3,salty:13,umami:18,spicy:1,aromatic:48},
};
const ingredientFlavor: Record<string, Record<string, number>> = {
  salt:{salty:88,savory:2,umami:4,aromatic:6},soy:{umami:34,salty:28,savory:22,aromatic:16},miso:{umami:48,salty:18,savory:18,aromatic:18},
  honey:{sweet:76,aromatic:18,savory:3,sour:3},'maple-syrup':{sweet:72,aromatic:22,savory:3,bitter:3},sugar:{sweet:91,aromatic:4,savory:2,sour:3},
  chilli:{spicy:76,aromatic:16,savory:5,sour:3},cocoa:{bitter:36,sweet:22,aromatic:28,savory:8,sour:6},chocolate:{sweet:44,bitter:24,aromatic:24,savory:4,sour:4},
  lemon:{sour:67,aromatic:22,sweet:6,bitter:3,salty:2},lime:{sour:69,aromatic:20,sweet:5,bitter:4,salty:2},vinegar:{sour:78,aromatic:11,salty:4,savory:4,sweet:3},
  'balsamic-vinegar':{sour:46,sweet:27,aromatic:16,umami:7,salty:4},garlic:{savory:31,aromatic:48,umami:15,spicy:4},onion:{savory:26,sweet:20,aromatic:35,umami:16,sour:3},
  ginger:{spicy:30,aromatic:48,sweet:8,savory:10,sour:4},cinnamon:{sweet:34,aromatic:52,bitter:8,spicy:6},vanilla:{sweet:48,aromatic:45,bitter:4,savory:3},
  coffee:{bitter:61,aromatic:27,sour:7,sweet:3},mustard:{spicy:37,sour:22,aromatic:24,savory:12,salty:5},tahini:{savory:24,umami:22,aromatic:31,bitter:12,salty:11},
  'peanut-butter':{savory:28,sweet:17,umami:22,aromatic:23,salty:10},mint:{aromatic:64,sweet:8,sour:8,savory:10,bitter:10},basil:{aromatic:61,savory:17,sweet:7,umami:10,bitter:5},
  rosemary:{aromatic:52,savory:24,bitter:13,umami:8,sour:3},paprika:{aromatic:40,savory:20,spicy:24,sweet:8,umami:8},cumin:{aromatic:38,savory:25,spicy:13,umami:18,bitter:4},
  feta:{salty:28,sour:18,savory:20,umami:22,aromatic:10},parmesan:{umami:42,salty:27,savory:18,aromatic:9,bitter:2},strawberry:{sweet:64,sour:20,aromatic:12,bitter:2,salty:2},
  orange:{sweet:38,sour:34,aromatic:24,bitter:3,salty:1},apple:{sweet:44,sour:27,aromatic:21,bitter:5,salty:3},tomato:{umami:31,savory:20,sour:18,sweet:15,aromatic:13,salty:3},
  mushroom:{umami:48,savory:24,aromatic:20,bitter:5,sour:3},olive:{salty:26,savory:21,umami:17,aromatic:28,bitter:8},
};
function normalizeFlavorProfile(raw: Record<string, number>): Record<string, number> {
  const values=flavorKeys.map(key=>Math.max(0,Number(raw[key])||0));
  const total=values.reduce((sum,value)=>sum+value,0)||1;
  const scaled=values.map(value=>value/total*100);
  const floors=scaled.map(Math.floor);
  const left=100-floors.reduce((sum,value)=>sum+value,0);
  const order=scaled.map((value,index)=>({index,fraction:value-(floors[index]??0)}))
    .sort((a,b)=>b.fraction-a.fraction||a.index-b.index);
  if(order.length){
    for(let i=0;i<left;i++){
      const target=order[i%order.length];
      if(target)floors[target.index]=(floors[target.index]??0)+1;
    }
  }
  return Object.fromEntries(flavorKeys.map((key,index)=>[key,floors[index]??0]));
}
function flavorProfileForItem(state: FoodFoundryDiscoveryState, item: FoodFoundryItem): Record<string, number> {
  const ids=sourceIngredientIds(state,item);
  const sum=Object.fromEntries(flavorKeys.map(key=>[key,0])) as Record<string,number>;
  if(!ids.length)return normalizeFlavorProfile(familyFlavor.pantry??{});
  const roleWeight:Record<string,number>={protein:3,produce:3,grain:2.6,legume:2.7,fruit:2.3,dairy:1.8,liquid:1.5,pantry:.7,spice:.35};
  const ingredientWeight:Record<string,number>={salt:.12,sugar:.35,honey:.55,'maple-syrup':.55,oil:.25,soy:.55,vinegar:.35,'balsamic-vinegar':.35,mustard:.4,chilli:.3,cinnamon:.3,cumin:.3,paprika:.35,ginger:.4,vanilla:.25,mint:.3,basil:.3,rosemary:.3,thyme:.25,oregano:.3,dill:.25,parsley:.3};
  let totalWeight=0;
  for(const id of ids){
    const ingredient=itemFor(state,id),family=ingredient?.family||'pantry';
    const base=familyFlavor[family]??familyFlavor.pantry??{};
    const specific=ingredientFlavor[id];
    const vector=specific?normalizeFlavorProfile(specific):base;
    const weight=ingredientWeight[id]??roleWeight[family]??.7;
    totalWeight+=weight;
    for(const key of flavorKeys)sum[key]=(sum[key]??0)+(vector[key]??0)*weight;
  }
  for(const key of flavorKeys)sum[key]=(sum[key]??0)/Math.max(.01,totalWeight);
  return normalizeFlavorProfile(sum);
}
function foodBaseFlavor(item: FoodFoundryItem): number {
  const depth = Math.max(1, Math.min(20, Math.floor(Number(item.depth) || 1)));
  const rarity = { common:1, uncommon:1.25, rare:1.7, legendary:2.3 }[item.rarity] || 1;
  return Math.max(1, Math.min(100000, Math.floor(12 * depth * Math.pow(1.48, depth - 1) * rarity)));
}
const milestones = [
  { count:5,reward:30 },{ count:15,reward:75 },{ count:35,reward:180 },{ count:75,reward:420 },
  { count:150,reward:900 },{ count:300,reward:1800 },{ count:600,reward:3600 },
] as const;
interface FoodFoundryKitchenRuleContext {
  readonly rarity:FoodRarity;
  readonly output:Pick<FoodFoundryItem,'kind'>;
  readonly depth:number;
  readonly ids:ReadonlySet<string>;
}
const marketRules:Array<{
  id:string;name:string;type:'addRatio'|'addDepth'|'mult';value:number;
  match:(families:Set<string>,left:string,right:string,context:FoodFoundryKitchenRuleContext)=>boolean;
}> = [
  { id:'garden-glow',name:'Garden Glow',type:'addRatio',value:.35,match:families=>families.has('produce')||families.has('fruit') },
  { id:'spice-cabinet',name:'Spice Cabinet',type:'addRatio',value:.3,match:families=>families.has('spice') },
  { id:'layered-pantry',name:'Layered Pantry',type:'addDepth',value:12,match:()=>true },
  { id:'balanced-pair',name:'Balanced Pair',type:'mult',value:1.3,match:(_families,left,right)=>left!==right },
  { id:'rare-table',name:'Rare Table',type:'mult',value:1.55,match:(_families,_left,_right,context)=>context.rarity==='rare'||context.rarity==='legendary' },
  { id:'finished-course',name:'Finished Course',type:'mult',value:1.25,match:(_families,_left,_right,context)=>context.output.kind==='dish' },
  { id:'prepared-layers',name:'Prepared Layers',type:'mult',value:1.2,match:(_families,_left,_right,context)=>context.output.kind==='component' },
  { id:'deep-discovery',name:'Deep Discovery',type:'mult',value:1.4,match:(_families,_left,_right,context)=>context.depth>=4 },
  { id:'bright-breakfast',name:'Bright Breakfast',type:'mult',value:1.25,match:families=>families.has('fruit')&&families.has('grain') },
  { id:'hearth-touch',name:'Hearth Touch',type:'mult',value:1.2,match:(_families,_left,_right,context)=>context.ids.has('heat') },
];
const kitchenNotes = [['produce','spice'],['grain','dairy'],['fruit','dairy'],['protein','produce'],['legume','produce'],['grain','protein'],['pantry','spice'],['fruit','grain']] as const;
const defaultKitchenNote=():string[]=>[...(kitchenNotes[0]??['produce','spice'])];
function createLegacyKitchenGame(pairMap: Record<string,string>, itemMap: Record<string,FoodFoundryItem>): FoodFoundryKitchenGame {
  const eligible = Object.keys(pairMap).filter(pair => recipeByPair.get(pair)?.kind === 'dish').slice(0,50000);
  let passiveBase = 0;
  for(const pair of eligible){
    const outputId=pairMap[pair];
    if(!outputId)continue;
    const item=itemMap[outputId]??baseItems[outputId];
    if(item)passiveBase+=foodBaseFlavor(item)*.006;
  }
  const welcome = Math.min(1800,eligible.length * 14);
  return {
    schemaVersion:1,flavor:welcome,lifetimeFlavor:welcome,passiveBase:Math.min(2500,passiveBase),
    lineCookLevel:0,slots:2,ownedRules:[],equippedRules:[],paidPairs:eligible,
    claimedMilestones:milestones.filter(value => eligible.length >= value.count).map(value => value.count),
    note:{families:defaultKitchenNote(),complete:false},lastPayout:0,
  };
}
function normalizeKitchenGame(raw: unknown, pairMap: Record<string,string>, itemMap: Record<string,FoodFoundryItem>): FoodFoundryKitchenGame {
  const fresh = createLegacyKitchenGame(pairMap,itemMap);
  if (!isPlainRecord(raw)) return fresh;
  const owned = [...new Set((Array.isArray(raw.ownedRules) ? raw.ownedRules : []).filter(id => marketRules.some(rule => rule.id === id)))].slice(0,marketRules.length);
  const slots = Math.max(2,Math.min(5,Math.floor(Number(raw.slots)||2)));
  const equipped = [...new Set((Array.isArray(raw.equippedRules) ? raw.equippedRules : []).filter(id => owned.includes(String(id))))].slice(0,slots);
  const paid = [...new Set([
    ...(Array.isArray(raw.paidPairs) ? raw.paidPairs.filter(pair => typeof pair === 'string' && pair.length <= 300 && recipeByPair.get(pair)?.kind === 'dish') : []),
    ...Object.keys(pairMap).filter(pair => recipeByPair.get(pair)?.kind === 'dish'),
  ])].slice(-50000);
  const noteRaw = isPlainRecord(raw.note) ? raw.note : {};
  const noteNames = new Set(['produce','spice','grain','dairy','fruit','protein','legume','pantry','liquid']);
  const noteFamilies = Array.isArray(noteRaw.families) && noteRaw.families.length === 2 && noteRaw.families.every(family => typeof family === 'string' && noteNames.has(family))
    ? noteRaw.families.slice() as string[] : defaultKitchenNote();
  const claimed = [...new Set((Array.isArray(raw.claimedMilestones) ? raw.claimedMilestones : [])
    .filter(value => milestones.some(item => item.count === Number(value))).map(Number))];
  const eligiblePassive=paid.reduce((sum,pair)=>{
    const outputId=pairMap[pair];
    if(!outputId)return sum;
    const item=itemMap[outputId]??baseItems[outputId];
    return sum+(item?foodBaseFlavor(item)*.006:0);
  },0);
  const finite = (value: unknown, max: number) => Math.max(0,Math.min(max,Number.isFinite(Number(value)) ? Number(value) : 0));
  return {
    schemaVersion:1,
    flavor:finite(raw.flavor,1e12),
    lifetimeFlavor:finite(raw.lifetimeFlavor,1e12),
    passiveBase:Math.min(2500,eligiblePassive),
    lineCookLevel:Math.max(0,Math.min(5,Math.floor(Number(raw.lineCookLevel)||0))),
    slots,ownedRules:owned,equippedRules:equipped,paidPairs:paid,claimedMilestones:claimed,
    note:{families:noteFamilies,complete:Boolean(noteRaw.complete)},
    lastPayout:finite(raw.lastPayout,1e9),
  };
}
export function createFoodFoundryDiscoveryState(migratedState?: Partial<FoodFoundryDiscoveryState>): FoodFoundryDiscoveryState {
  const defaults: FoodFoundryDiscoveryState = {
    version:2,known:['bacon','apple'],items:{},pairs:{},log:[],xp:0,custom:[],shopping:[],
    game:{schemaVersion:1,flavor:0,lifetimeFlavor:0,passiveBase:0,lineCookLevel:0,slots:2,ownedRules:[],equippedRules:[],paidPairs:[],claimedMilestones:[],note:{families:defaultKitchenNote(),complete:false},lastPayout:0},
  };
  const items = { ...defaults.items,...(migratedState?.items || {}) };
  const pairs = { ...defaults.pairs,...(migratedState?.pairs || {}) };
  const game = normalizeKitchenGame(migratedState?.game || null,pairs,items);
  return { ...defaults, ...(migratedState || {}), items,pairs,
    known:[...new Set(['bacon','apple',...(migratedState?.known || [])])],
    log:[...(migratedState?.log || [])].slice(-250),custom:[...new Set(migratedState?.custom || [])],game };
}

const marketRuleDetails = [
  { id:'garden-glow',name:'Garden Glow',cost:55,description:'Add 35% of the base payout when Produce or Fruit is involved.' },
  { id:'spice-cabinet',name:'Spice Cabinet',cost:70,description:'Add 30% of the base payout when a Spice ingredient is involved.' },
  { id:'layered-pantry',name:'Layered Pantry',cost:95,description:'Add 12 Flavor for each level of recipe depth.' },
  { id:'balanced-pair',name:'Balanced Pair',cost:150,description:'1.30× when the two ingredients come from different families.' },
  { id:'rare-table',name:'Rare Table',cost:240,description:'1.55× for Rare or Legendary discoveries.' },
  { id:'finished-course',name:'Finished Course',cost:300,description:'1.25× when the new discovery is a finished dish.' },
  { id:'prepared-layers',name:'Prepared Layers',cost:260,description:'1.20× when the new discovery is a prepared component.' },
  { id:'deep-discovery',name:'Deep Discovery',cost:420,description:'1.40× when a discovery reaches depth 4 or higher.' },
  { id:'bright-breakfast',name:'Bright Breakfast',cost:180,description:'1.25× when Fruit and Grain meet.' },
  { id:'hearth-touch',name:'Hearth Touch',cost:210,description:'1.20× when Heat is part of the combination.' },
] as const;
const slotCosts = [0,0,280,1200,4200] as const;
const lineCookCosts = [125,300,650,1300,2600] as const;
export const FOOD_FOUNDRY_KITCHEN_RULES = Object.freeze(marketRuleDetails.map(rule => Object.freeze({ ...rule })));
export const FOOD_FOUNDRY_NOTE_PAIRS: readonly (readonly string[])[] = Object.freeze(kitchenNotes.map(pair => Object.freeze(pair.slice())));
function cloneKitchenGame(game: FoodFoundryKitchenGame): FoodFoundryKitchenGame {
  return {
    ...game,ownedRules:[...game.ownedRules],equippedRules:[...game.equippedRules],
    paidPairs:[...game.paidPairs],claimedMilestones:[...game.claimedMilestones],
    note:{ ...game.note,families:[...game.note.families] },
  };
}
function copyWithKitchenGame(state: FoodFoundryDiscoveryState, game: FoodFoundryKitchenGame): FoodFoundryDiscoveryState {
  return { ...state,game:cloneKitchenGame(game) };
}
export function foodFoundryPantryUnlockCost(state: FoodFoundryDiscoveryState): number {
  const unlocked = Math.max(0,state.known.filter(id => baseItems[id]?.kind === 'ingredient').length - 2);
  return 25 + unlocked * 15;
}
export function unlockFoodFoundryIngredient(input: FoodFoundryDiscoveryState, ingredientId: string): {
  readonly state: FoodFoundryDiscoveryState; readonly status: 'unlocked'|'already-unlocked'|'not-found'|'tool-item'|'insufficient-flavor';
  readonly cost: number;
} {
  validateDiscoveryState(input);
  const item = baseItems[ingredientId];
  const cost = foodFoundryPantryUnlockCost(input);
  if (!item) return { state:input,status:'not-found',cost };
  if (item.kind === 'tool') return { state:input,status:'tool-item',cost };
  if (input.known.includes(ingredientId)) return { state:input,status:'already-unlocked',cost:0 };
  const game = cloneKitchenGame(input.game || createFoodFoundryDiscoveryState().game!);
  if (game.flavor < cost) return { state:input,status:'insufficient-flavor',cost };
  game.flavor -= cost;
  return { state:copyWithKitchenGame({ ...input,known:[...input.known,ingredientId] },game),status:'unlocked',cost };
}
function inferCustomFamily(name: string): FoodFamily | 'pantry' {
  const value = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'');
  const patterns: Array<[FoodFamily,RegExp]> = [
    ['protein',/\b(egg|eggs|chicken|beef|pork|lamb|turkey|fish|salmon|tuna|sardine|shrimp|prawn|tofu|meat|sausage|bacon|ham)\b/],
    ['dairy',/\b(milk|yogurt|yoghurt|cheese|butter|cream|feta|mozzarella|parmesan|ricotta|halloumi)\b/],
    ['fruit',/\b(apple|pear|banana|orange|lemon|lime|mango|peach|plum|grape|melon|berry|berries|strawberry|blueberry|pineapple|kiwi|date|fig|coconut)\b/],
    ['grain',/\b(rice|pasta|flour|bread|oat|oats|quinoa|couscous|bulgur|barley|wheat|cornmeal|semolina|noodle|noodles|grain)\b/],
    ['legume',/\b(bean|beans|lentil|lentils|chickpea|chickpeas|pea|peas|pulse)\b/],
    ['produce',/\b(tomato|potato|onion|garlic|carrot|spinach|mushroom|eggplant|aubergine|zucchini|courgette|pepper|cabbage|corn|broccoli|pumpkin|beet|cucumber|olive|celery|leek|avocado|kale|lettuce|radish|asparagus|vegetable|vegetables)\b/],
    ['spice',/\b(spice|black pepper|chilli|chili|cinnamon|cumin|paprika|ginger|nutmeg|herb|herbs|basil|mint|thyme|oregano|rosemary|coriander|turmeric|curry|dill|parsley)\b/],
    ['liquid',/\b(water|stock|broth|juice|tea|coffee|vinegar)\b/],
  ];
  for (const [family,pattern] of patterns) if (pattern.test(value)) return family;
  return 'pantry';
}
export function addFoodFoundryCustomIngredient(input: FoodFoundryDiscoveryState, rawName: string, now = Date.now()): {
  readonly state: FoodFoundryDiscoveryState; readonly status: 'added'|'too-short'|'duplicate'|'capacity';
  readonly item?: FoodFoundryItem;
} {
  validateDiscoveryState(input);
  const name = cleanText(rawName,40);
  if (name.length < 2) return { state:input,status:'too-short' };
  const available = [...input.known.map(id => itemFor(input,id)).filter((item): item is FoodFoundryItem => Boolean(item)),...Object.values(input.items)];
  if (available.some(item => item.name.toLowerCase() === name.toLowerCase())) return { state:input,status:'duplicate' };
  if (input.known.length >= 1500 || Object.keys(input.items).length >= 1500) return { state:input,status:'capacity' };
  const family = inferCustomFamily(name);
  const seed = name.toLowerCase().normalize('NFKD') + ':' + now;
  const id = 'custom-' + slug(name) + '-' + hashPair(seed);
  const item: FoodFoundryItem = {
    id,name,family,kind:'ingredient',summary:'A custom ' + family + ' ingredient added by the player.',
    depth:0,rarity:'common',createdAt:now,origin:'player',
  };
  return {
    state:{ ...input,items:{ ...input.items,[id]:item },known:[...input.known,id],custom:[...new Set([...(input.custom || []),id])].slice(-1500) },
    status:'added',item,
  };
}
export function buyFoodFoundryKitchenRule(input: FoodFoundryDiscoveryState, ruleId: string): {
  readonly state: FoodFoundryDiscoveryState; readonly status: 'purchased'|'already-owned'|'not-found'|'insufficient-flavor'; readonly cost: number;
} {
  validateDiscoveryState(input);
  const detail = marketRuleDetails.find(rule => rule.id === ruleId);
  if (!detail) return { state:input,status:'not-found',cost:0 };
  const game = cloneKitchenGame(input.game || createFoodFoundryDiscoveryState().game!);
  if (game.ownedRules.includes(ruleId)) return { state:input,status:'already-owned',cost:detail.cost };
  if (game.flavor < detail.cost) return { state:input,status:'insufficient-flavor',cost:detail.cost };
  game.flavor -= detail.cost;
  game.ownedRules.push(ruleId);
  return { state:copyWithKitchenGame(input,game),status:'purchased',cost:detail.cost };
}
export function equipFoodFoundryKitchenRule(input: FoodFoundryDiscoveryState, ruleId: string): {
  readonly state: FoodFoundryDiscoveryState; readonly status: 'equipped'|'already-equipped'|'not-owned'|'slots-full';
} {
  validateDiscoveryState(input);
  const game = input.game || createFoodFoundryDiscoveryState().game!;
  if (!game.ownedRules.includes(ruleId)) return { state:input,status:'not-owned' };
  if (game.equippedRules.includes(ruleId)) return { state:input,status:'already-equipped' };
  if (game.equippedRules.length >= game.slots) return { state:input,status:'slots-full' };
  const next = cloneKitchenGame(game);next.equippedRules.push(ruleId);
  return { state:copyWithKitchenGame(input,next),status:'equipped' };
}
export function unequipFoodFoundryKitchenRule(input: FoodFoundryDiscoveryState, ruleId: string): FoodFoundryDiscoveryState {
  validateDiscoveryState(input);
  const game = cloneKitchenGame(input.game || createFoodFoundryDiscoveryState().game!);
  game.equippedRules = game.equippedRules.filter(id => id !== ruleId);
  return copyWithKitchenGame(input,game);
}
export function buyFoodFoundryRuleSlot(input: FoodFoundryDiscoveryState): {
  readonly state: FoodFoundryDiscoveryState; readonly status: 'purchased'|'max-slots'|'insufficient-flavor'; readonly cost: number;
} {
  validateDiscoveryState(input);
  const game = cloneKitchenGame(input.game || createFoodFoundryDiscoveryState().game!);
  if (game.slots >= 5) return { state:input,status:'max-slots',cost:0 };
  const cost=slotCosts[game.slots];
  if(cost===undefined)return {state:input,status:'max-slots',cost:0};
  if(game.flavor<cost)return {state:input,status:'insufficient-flavor',cost};
  game.flavor -= cost;game.slots += 1;
  return { state:copyWithKitchenGame(input,game),status:'purchased',cost };
}
export function buyFoodFoundryLineCookUpgrade(input: FoodFoundryDiscoveryState): {
  readonly state: FoodFoundryDiscoveryState; readonly status: 'purchased'|'max-level'|'insufficient-flavor'; readonly cost: number;
} {
  validateDiscoveryState(input);
  const game = cloneKitchenGame(input.game || createFoodFoundryDiscoveryState().game!);
  if (game.lineCookLevel >= lineCookCosts.length) return { state:input,status:'max-level',cost:0 };
  const cost=lineCookCosts[game.lineCookLevel];
  if(cost===undefined)return {state:input,status:'max-level',cost:0};
  if(game.flavor<cost)return {state:input,status:'insufficient-flavor',cost};
  game.flavor -= cost;game.lineCookLevel += 1;
  return { state:copyWithKitchenGame(input,game),status:'purchased',cost };
}
export function chooseNextFoodFoundryKitchenNote(input: FoodFoundryDiscoveryState): FoodFoundryDiscoveryState {
  validateDiscoveryState(input);
  const game = cloneKitchenGame(input.game || createFoodFoundryDiscoveryState().game!);
  const current = game.note.families.join('|');
  const index=kitchenNotes.findIndex(pair=>pair.join('|')===current||pair.slice().reverse().join('|')===current);
  const nextNote=kitchenNotes[(index+1+kitchenNotes.length)%kitchenNotes.length]??defaultKitchenNote();
  game.note={families:[...nextNote],complete:false};
  return copyWithKitchenGame(input,game);
}
export function foodFoundryFlavorRate(input: FoodFoundryDiscoveryState): number {
  const game = input.game || createFoodFoundryDiscoveryState().game!;
  return Math.max(0,Math.min(1e7,game.passiveBase * (1 + .15 * game.lineCookLevel)));
}
export function tickFoodFoundryFlavor(input: FoodFoundryDiscoveryState, elapsedSeconds: number): FoodFoundryDiscoveryState {
  validateDiscoveryState(input);
  const elapsed = Math.max(0,Math.min(2,Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0));
  const earned = foodFoundryFlavorRate(input) * elapsed;
  if (earned <= 0) return input;
  const game = cloneKitchenGame(input.game || createFoodFoundryDiscoveryState().game!);
  game.flavor = Math.min(1e12,game.flavor + earned);
  game.lifetimeFlavor = Math.min(1e12,game.lifetimeFlavor + earned);
  return copyWithKitchenGame(input,game);
}

export function foodFoundryFlavorProfile(state: FoodFoundryDiscoveryState, item: FoodFoundryItem): Record<string,number> {
  return flavorProfileForItem(state,item);
}
export function foodFoundryAuthoredRecipeForPair(a: string, b: string): FoodRecipeDefinition | null {
  return recipeByPair.get(foodFoundryPairKey(a,b)) || null;
}
function rewardKitchenDiscovery(state: FoodFoundryDiscoveryState, a: FoodFoundryItem, b: FoodFoundryItem, output: FoodFoundryItem, pair: string): FoodFoundryDiscoveryResult['flavorReward'] {
  const game = state.game || createFoodFoundryDiscoveryState().game!;
  const base = foodBaseFlavor(output);
  const authored = recipeByPair.get(pair);
  if (!authored || authored.kind !== 'dish' || output.kind !== 'dish' || game.paidPairs.includes(pair)) {
    return { payout:0,base,applied:[],noteBonus:0,milestoneBonus:0,eligible:false };
  }
  const sources = [...new Set([...sourceIngredientIds(state,a),...sourceIngredientIds(state,b)])];
  const families = new Set([sourceFamily(state,a),sourceFamily(state,b),...sources.map(id => itemFor(state,id)?.family).filter(Boolean) as string[]]);
  const ids = new Set([a.id,b.id,...sources]);
  const depth = Math.max(1,Number(output.depth)||1), rarity = output.rarity || 'common';
  const leftFamily=sourceFamily(state,a),rightFamily=sourceFamily(state,b);
  const context:FoodFoundryKitchenRuleContext={output,depth,rarity,ids};
  let additive = base,multiplier = 1;
  const applied: string[] = [];
  for (const ruleId of game.equippedRules || []) {
    const rule = marketRules.find(value => value.id === ruleId);
    if (!rule) continue;
    let matches = false;
    try { matches=rule.match(families,leftFamily,rightFamily,context); } catch { matches=false; }
    if (!matches) continue;
    if (rule.type === 'addRatio') additive += Math.floor(base * rule.value);
    else if (rule.type === 'addDepth') additive += rule.value * depth;
    else if (rule.type === 'mult') multiplier *= rule.value;
    applied.push(rule.name);
  }
  const cardPayout = Math.min(1e8,Math.floor(additive * multiplier));
  game.paidPairs.push(pair);
  game.passiveBase = Math.min(1e7,game.passiveBase + base * .006);
  let noteBonus = 0;
  const requested = game.note?.families || kitchenNotes[0];
  const noteMatch = !game.note?.complete && ((context.leftFamily === requested[0] && context.rightFamily === requested[1]) || (context.leftFamily === requested[1] && context.rightFamily === requested[0]));
  if (noteMatch) { noteBonus = Math.floor(base * .5); game.note = { families:[...requested],complete:true }; }
  let milestoneBonus = 0;
  const count = Object.keys(state.pairs).length;
  for (const milestone of milestones) {
    if (count >= milestone.count && !game.claimedMilestones.includes(milestone.count)) { game.claimedMilestones.push(milestone.count); milestoneBonus += milestone.reward; }
  }
  const payout = Math.min(1e8,cardPayout+noteBonus+milestoneBonus);
  game.flavor = Math.min(1e12,game.flavor+payout);
  game.lifetimeFlavor = Math.min(1e12,game.lifetimeFlavor+payout);
  game.lastPayout = payout;
  return { payout,base,applied,noteBonus,milestoneBonus,eligible:true };
}
function validateDiscoveryState(input: FoodFoundryDiscoveryState): void {
  if (!input || input.version !== 2 || !Array.isArray(input.known) || input.known.length > 1500 ||
      !isPlainRecord(input.items) || !isPlainRecord(input.pairs) || Object.keys(input.items).length > 1500 ||
      Object.keys(input.pairs).length > 50000 || !Array.isArray(input.log) || input.log.length > 250 ||
      !Number.isFinite(input.xp) || input.xp < 0) throw new Error('Food Foundry Discovery Lab state is invalid or exceeds its safe limits.');
  for (const id of input.known) if (typeof id !== 'string' || id.length > 128) throw new Error('Food Foundry known-item index contains an invalid ID.');
  for (const [id,item] of Object.entries(input.items)) if (!isPlainRecord(item) || item.id !== id || !boundedName(item.name)) throw new Error('Food Foundry item record is malformed.');
  for (const [pair,id] of Object.entries(input.pairs)) if (pair.length > 260 || typeof id !== 'string' || id.length > 128) throw new Error('Food Foundry discovery graph contains an invalid reference.');
}
function boundedName(value: unknown): boolean { return typeof value === 'string' && value.length > 0 && value.length <= 100; }
export function combineFoodFoundryItems(input: FoodFoundryDiscoveryState, firstId: string, secondId: string, now = Date.now()): FoodFoundryDiscoveryResult {
  validateDiscoveryState(input);
  if (!firstId || !secondId || firstId === secondId) throw new Error('Choose two different Food Foundry items to combine.');
  const a = itemFor(input,firstId),b = itemFor(input,secondId);
  if (!a || !b) throw new Error('A selected Food Foundry ingredient or discovery is no longer available.');
  const pair = foodFoundryPairKey(firstId,secondId),existingId=input.pairs[pair],existing=existingId?itemFor(input,existingId):null;
  if (existing) return { state:input,item:existing,pair,fresh:false,xpGain:0,flavorReward:{payout:0,base:foodBaseFlavor(existing),applied:[],noteBonus:0,milestoneBonus:0,eligible:false} };
  if (input.known.length >= 1500 || Object.keys(input.items).length >= 1500 || Object.keys(input.pairs).length >= 50000) {
    throw new Error('The local Food Foundry Cookbook has reached its safe record limit. Export a backup before removing older discoveries.');
  }
  const authored = recipeByPair.get(pair);
  const depth = Math.max(Number(a.depth)||0,Number(b.depth)||0)+1;
  const nameParts = [a.name,b.name].sort((x,y)=>x.localeCompare(y));
  const rarity = authored?.rarity || (()=>{let hash=0;for(let i=0;i<pair.length;i++)hash=(hash*31+pair.charCodeAt(i))>>>0;return depth>=4&&hash%100<8?'rare':hash%100<27?'uncommon':'common';})();
  const pairHash = hashPair(pair);
  let id = authored?.id || 'experiment-' + pairHash;
  if (input.items[id] || input.known.includes(id)) id += '-' + slug(pair).slice(0,24);
  const kind: FoodItemKind = authored?.kind || 'experiment';
  const item: FoodFoundryItem = {
    id,
    name: cleanText(authored?.name || 'Experiment: ' + nameParts[0] + ' + ' + nameParts[1],100),
    family: authored ? (kind === 'dish' ? 'dish' : 'prepared') : 'experiment',
    kind,
    summary: authored?.summary || 'An unverified pairing of ' + nameParts[0] + ' and ' + nameParts[1] + '. It is saved as a kitchen experiment, not presented as a tested dish or recipe.',
    method: authored?.method || 'This pairing has no tested recipe in the Foundry yet. Treat it as a discovery only, not as cooking instructions. Check ingredient compatibility, allergens and food-safety guidance before preparing anything.',
    recipeInputs: [firstId,secondId].sort(),
    sourceIngredients: [...new Set([...sourceIngredientIds(input,a),...sourceIngredientIds(input,b)])].sort().slice(0,30),
    depth,
    rarity,
    createdAt: now,
    origin: authored ? 'curated fusion' : 'foundry experiment',
  };
  if (!authored) { item.family='experiment';item.kind='experiment'; }
  if (item.kind==='dish') item.flavorProfile=flavorProfileForItem(input,item);
  const currentGame = input.game || createFoodFoundryDiscoveryState().game!;
  const next: FoodFoundryDiscoveryState = {
    ...input,
    items:{ ...input.items,[id]:item },
    known:[...input.known,id],
    pairs:{ ...input.pairs,[pair]:id },
    log:[...input.log,{ a:firstId,b:secondId,result:id,at:now,xp:authored?(rarity==='rare'?25:rarity==='uncommon'?15:10):2,baseXp:authored?(rarity==='rare'?25:rarity==='uncommon'?15:10):2,dailyBonus:0,flavor:0,rarity }].slice(-250),
    game:{
      ...currentGame,
      ownedRules:[...currentGame.ownedRules],equippedRules:[...currentGame.equippedRules],
      paidPairs:[...currentGame.paidPairs],claimedMilestones:[...currentGame.claimedMilestones],
      note:{ ...currentGame.note, families:[...currentGame.note.families] },
    },
  };
  const xpGain = authored ? (rarity==='rare'?25:rarity==='uncommon'?15:10) : 2;
  next.xp = Math.max(0,Math.min(1_000_000_000,input.xp+xpGain));
  const flavorReward = rewardKitchenDiscovery(next,a,b,item,pair);
  const finalLog = next.log[next.log.length-1];
  if (finalLog) { finalLog.xp=xpGain;finalLog.baseXp=xpGain;finalLog.flavor=flavorReward.payout;finalLog.rarity=rarity; }
  return { state:next,item,pair,fresh:true,xpGain,flavorReward };
}
