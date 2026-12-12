export const THRESHOLD_MAX_SECTOR=12;
export const THRESHOLD_MAX_COHERENCE=4;
export interface ThresholdSectorDeal{readonly hand:number[];readonly alpha:number[];readonly beta:number[];readonly remaining:number[];}
export function isThresholdMoveValid(current:number,value:number):boolean{return Number.isInteger(current)&&Number.isInteger(value)&&current>=0&&current<=100&&value>=1&&value<=100&&value>current;}
export function dealThresholdSector(deck:readonly number[],sector:number):ThresholdSectorDeal{
 if(!Number.isInteger(sector)||sector<1||sector>12)throw new RangeError('Threshold sector must be between 1 and 12.');
 if(deck.length<sector*3)throw new RangeError('The shuffled deck does not contain enough cards for this sector.');
 const available=[...deck],hand=available.splice(0,sector).sort((a,b)=>a-b),alpha=available.splice(0,sector).sort((a,b)=>a-b),beta=available.splice(0,sector).sort((a,b)=>a-b),dealt=[...hand,...alpha,...beta];
 if(dealt.some(v=>!Number.isInteger(v)||v<1||v>100)||new Set(dealt).size!==dealt.length)throw new TypeError('Threshold requires unique integer cards from 1 to 100 in each sector.');
 return {hand,alpha,beta,remaining:available};
}
export interface ThresholdStats{runsStarted:number;wins:number;defeats:number;sectorsCleared:number;totalCardsPlaced:number;bestSector:number;bestCoherence:number;}
export interface ThresholdWorkspace{format:'curioid-threshold-workspace';version:1;preferences:{holdMode:boolean};stats:ThresholdStats;migrationSource:string;}
export type ThresholdEvent={type:'run-start';sector?:number;coherence?:number}|{type:'card'|'sector-clear'|'win'|'defeat';sector:number;coherence:number};
const emptyStats=():ThresholdStats=>({runsStarted:0,wins:0,defeats:0,sectorsCleared:0,totalCardsPlaced:0,bestSector:0,bestCoherence:0});
export function createDefaultThresholdWorkspace():ThresholdWorkspace{return {format:'curioid-threshold-workspace',version:1,preferences:{holdMode:false},stats:emptyStats(),migrationSource:'curioid-2.1'};}
function isPlainRecord(v:unknown):v is Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return false;const p=Object.getPrototypeOf(v);return p===Object.prototype||p===null;}
function boundedCount(v:unknown):v is number{return typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=10000000;}
export function validateThresholdWorkspace(v:unknown):ThresholdWorkspace|null{
 if(!isPlainRecord(v)||v.format!=='curioid-threshold-workspace'||v.version!==1||!isPlainRecord(v.preferences)||typeof v.preferences.holdMode!=='boolean'||!isPlainRecord(v.stats))return null;
 const keys:Array<keyof ThresholdStats>=['runsStarted','wins','defeats','sectorsCleared','totalCardsPlaced','bestSector','bestCoherence'];for(const k of keys)if(!boundedCount(v.stats[k]))return null;
 if(Number(v.stats.bestSector)>12||Number(v.stats.bestCoherence)>4||typeof v.migrationSource!=='string')return null;
 return {format:'curioid-threshold-workspace',version:1,preferences:{holdMode:v.preferences.holdMode},stats:{runsStarted:Number(v.stats.runsStarted),wins:Number(v.stats.wins),defeats:Number(v.stats.defeats),sectorsCleared:Number(v.stats.sectorsCleared),totalCardsPlaced:Number(v.stats.totalCardsPlaced),bestSector:Number(v.stats.bestSector),bestCoherence:Number(v.stats.bestCoherence)},migrationSource:v.migrationSource.slice(0,80)};
}
export function updateThresholdWorkspace(w:ThresholdWorkspace,e:ThresholdEvent):ThresholdWorkspace{
 const n=validateThresholdWorkspace(w);if(!n)throw new TypeError('Threshold workspace is invalid.');
 const sector=Math.min(12,Math.max(0,Number.isFinite(e.sector)?e.sector??0:0)),coherence=Math.min(4,Math.max(0,Number.isFinite(e.coherence)?e.coherence??0:0)),stats={...n.stats};
 stats.bestSector=Math.max(stats.bestSector,sector);stats.bestCoherence=Math.max(stats.bestCoherence,coherence);
 switch(e.type){case 'run-start':stats.runsStarted++;break;case 'card':stats.totalCardsPlaced++;break;case 'sector-clear':stats.sectorsCleared++;break;case 'win':stats.wins++;break;case 'defeat':stats.defeats++;break;}
 return {...n,stats};
}