export const THRESHOLD_START_MAX_VALUE = 100;
export const THRESHOLD_LEVEL_STEP = 10;
export const THRESHOLD_ANOMALY_CYCLE = 12;
export function getThresholdMaxValue(level: number): number {
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError("Threshold level must be a positive safe integer.");
  const maxValue = THRESHOLD_START_MAX_VALUE + (level - 1) * THRESHOLD_LEVEL_STEP;
  if (!Number.isSafeInteger(maxValue)) throw new RangeError("Threshold level exceeds the safe number range.");
  return maxValue;
}
export interface ThresholdLevelDeal { readonly hand: number[]; readonly alpha: number[]; readonly beta: number[]; readonly remaining: number[]; }
export function dealThresholdLevel(deck: readonly number[], level: number): ThresholdLevelDeal {
  const maxValue = getThresholdMaxValue(level), required = level * 3;
  if (!Number.isSafeInteger(required) || deck.length !== maxValue || deck.length < required) throw new RangeError("The shuffled deck does not contain enough cards for this level.");
  const seen = new Set<number>();
  for (const value of deck) {
    if (!Number.isSafeInteger(value) || value < 1 || value > maxValue || seen.has(value)) throw new TypeError("Threshold requires unique integer cards within the current number range.");
    seen.add(value);
  }
  const available = [...deck];
  const hand = available.splice(0, level).sort((a,b)=>a-b);
  const alpha = available.splice(0, level).sort((a,b)=>a-b);
  const beta = available.splice(0, level).sort((a,b)=>a-b);
  return { hand, alpha, beta, remaining: available };
}
export function isThresholdMoveValid(current: number, value: number, maxValue = THRESHOLD_START_MAX_VALUE): boolean {
  return Number.isSafeInteger(current) && Number.isSafeInteger(value) && Number.isSafeInteger(maxValue)
    && maxValue >= THRESHOLD_START_MAX_VALUE && current >= 0 && current <= maxValue
    && value >= 1 && value <= maxValue && value > current;
}
export interface ThresholdStats { runsStarted:number; wins:number; defeats:number; levelsCleared:number; totalCardsPlaced:number; bestLevel:number; bestCoherence:number; }
export interface ThresholdWorkspace { format:"curioid-threshold-workspace"; version:2; preferences:{holdMode:boolean}; stats:ThresholdStats; migrationSource:string; }
export type ThresholdEvent =
  | {type:"run-start";level?:number;coherence?:number}
  | {type:"card"|"level-clear"|"defeat";level:number;coherence:number};
const emptyStats=():ThresholdStats=>({runsStarted:0,wins:0,defeats:0,levelsCleared:0,totalCardsPlaced:0,bestLevel:0,bestCoherence:0});
export function createDefaultThresholdWorkspace():ThresholdWorkspace {
  return {format:"curioid-threshold-workspace",version:2,preferences:{holdMode:false},stats:emptyStats(),migrationSource:"curioid-2.1-infinite"};
}
function isPlainRecord(value:unknown):value is Record<string,unknown> {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const proto=Object.getPrototypeOf(value);return proto===Object.prototype||proto===null;
}
function boundedCount(value:unknown):value is number{return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;}
export function validateThresholdWorkspace(value:unknown):ThresholdWorkspace|null {
  if(!isPlainRecord(value)||value.format!=="curioid-threshold-workspace"||(value.version!==1&&value.version!==2)
    ||!isPlainRecord(value.preferences)||typeof value.preferences.holdMode!=="boolean"
    ||!isPlainRecord(value.stats)||typeof value.migrationSource!=="string")return null;
  const source=value.stats;
  const normalized:Record<keyof ThresholdStats,unknown>={
    runsStarted:source.runsStarted,wins:source.wins??0,defeats:source.defeats,
    levelsCleared:source.levelsCleared??source.sectorsCleared,totalCardsPlaced:source.totalCardsPlaced,
    bestLevel:source.bestLevel??source.bestSector,bestCoherence:source.bestCoherence
  };
  if(Object.values(normalized).some(entry=>!boundedCount(entry)))return null;
  if(Number(normalized.bestCoherence)>4||(value.version===1&&Number(source.bestSector)>12))return null;
  return {format:"curioid-threshold-workspace",version:2,preferences:{holdMode:value.preferences.holdMode},
    stats:{runsStarted:Number(normalized.runsStarted),wins:Number(normalized.wins),defeats:Number(normalized.defeats),
      levelsCleared:Number(normalized.levelsCleared),totalCardsPlaced:Number(normalized.totalCardsPlaced),
      bestLevel:Number(normalized.bestLevel),bestCoherence:Number(normalized.bestCoherence)},
    migrationSource:value.migrationSource.slice(0,80)};
}
export function updateThresholdWorkspace(workspace:ThresholdWorkspace,event:ThresholdEvent):ThresholdWorkspace {
  const normalized=validateThresholdWorkspace(workspace);
  if(!normalized)throw new TypeError("Threshold workspace is invalid.");
  const level=event.level??1;
  if(!Number.isSafeInteger(level)||level<1)throw new RangeError("Threshold event level must be a positive safe integer.");
  const coherence=Number.isFinite(event.coherence)?Math.max(0,Math.min(4,Math.floor(event.coherence??0))):0;
  const stats={...normalized.stats};stats.bestLevel=Math.max(stats.bestLevel,level);stats.bestCoherence=Math.max(stats.bestCoherence,coherence);
  switch(event.type){case"run-start":stats.runsStarted++;break;case"card":stats.totalCardsPlaced++;break;case"level-clear":stats.levelsCleared++;break;case"defeat":stats.defeats++;break;}
  return {...normalized,stats};
}
