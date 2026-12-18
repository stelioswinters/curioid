export interface FoodFoundryExpeditionIngredient {
  id: string;
  name: string;
  family: string;
}
export interface FoodFoundryExpeditionOrder {
  id: string;
  title: string;
  required: string[];
  coins: number;
  reputation: number;
  event: { id: string; name: string; description: string; coins: number; reputation: number };
}
export type FoodFoundryExpeditionUpgradeId = 'pantry-rack' | 'steady-hands' | 'extra-shift';
export interface FoodFoundryExpeditionRun {
  schemaVersion: 1;
  runId: string;
  seed: string;
  status: 'active';
  createdAt: number;
  day: number;
  maxDays: 6;
  orders: FoodFoundryExpeditionOrder[];
  ingredientCatalog: FoodFoundryExpeditionIngredient[];
  stock: Record<string, number>;
  prepared: Record<string, boolean>;
  actionsRemaining: number;
  actionsMax: number;
  energy: number;
  energyMax: number;
  morale: number;
  coins: number;
  reputation: number;
  score: number;
  plates: number;
  upgrades: Record<FoodFoundryExpeditionUpgradeId, boolean>;
  eventHistory: string[];
  lastAction: { type: string; message: string; rewardKey: string | null } | null;
}
export interface FoodFoundryExpeditionReward {
  key: string;
  runId: string;
  orderId: string;
  itemId: string;
  name: string;
  ingredientIds: string[];
  ingredients: FoodFoundryExpeditionIngredient[];
  cookbookAdded: boolean;
  coins: number;
  reputation: number;
  score: number;
  createdAt: number;
}
export interface FoodFoundryExpeditionResult {
  runId: string;
  status: 'completed' | 'failed' | 'abandoned';
  days: number;
  score: number;
  coins: number;
  reputation: number;
  plates: number;
  finishedAt: number;
}
export interface FoodFoundryExpeditionStore {
  schemaVersion: 1;
  activeRun: FoodFoundryExpeditionRun | null;
  lastResult: FoodFoundryExpeditionResult | null;
  completedRuns: string[];
  rewardLedger: FoodFoundryExpeditionReward[];
  lifetime: {
    runsStarted: number;
    runsCompleted: number;
    runsFailed: number;
    runsAbandoned: number;
    platesServed: number;
    bestScore: number;
  };
}
export interface FoodFoundryExpeditionReceipt {
  type: string;
  message: string;
  reward?: FoodFoundryExpeditionReward | null;
  finished?: FoodFoundryExpeditionResult | null;
  upgrade?: FoodFoundryExpeditionUpgradeId;
  rewardKey?: string | null;
}
export interface FoodFoundryExpeditionAction {
  type: 'source' | 'prepare' | 'rest' | 'skip' | 'cook';
  ingredientId?: string;
}
export interface FoodFoundryExpeditionEngine {
  readonly version: 1;
  readonly upgrades: Readonly<Record<FoodFoundryExpeditionUpgradeId,{cost:number;label:string;description:string}>>;
  createStore(): FoodFoundryExpeditionStore;
  normalizeStore(input: unknown): FoodFoundryExpeditionStore;
  normalizeIngredientPool(input: unknown): FoodFoundryExpeditionIngredient[];
  startRun(inputStore: unknown, options: {runId:string;seed:string;ingredients:FoodFoundryExpeditionIngredient[];createdAt?:number}): {store:FoodFoundryExpeditionStore;run:FoodFoundryExpeditionRun};
  applyAction(inputStore: unknown, action: FoodFoundryExpeditionAction, now?:number): {store:FoodFoundryExpeditionStore;receipt:FoodFoundryExpeditionReceipt};
  buyUpgrade(inputStore: unknown, upgradeId: FoodFoundryExpeditionUpgradeId): {store:FoodFoundryExpeditionStore;receipt:FoodFoundryExpeditionReceipt};
  abandonRun(inputStore: unknown, now?:number): {store:FoodFoundryExpeditionStore;receipt:FoodFoundryExpeditionReceipt};
  currentOrder(inputStore: unknown): FoodFoundryExpeditionOrder | null;
  exportMeta(inputStore: unknown): unknown;
  mergeMeta(inputStore: unknown, inputMeta: unknown): FoodFoundryExpeditionStore;
}
export const FOOD_FOUNDRY_EXPEDITION_ENGINE: FoodFoundryExpeditionEngine;
