import type { AppStorage } from './storage/app-storage.ts';
import type { JsonValue } from './storage/model.ts';
import { readLegacyLocalStorageKeys } from './storage/legacy-readers.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from './storage/migration-preflight.ts';

declare global { interface Window { CurioidAnomalies?: FieldNotesApi } }

export const FIELD_NOTES_LEGACY_KEY = 'curioid-anomaly-state-v1';
export type FieldNotesMode = 'off' | 'subtle' | 'curious' | 'deep-explorer';
export type FieldNotesStatus = 'discovered' | 'read' | 'archived';
export type FieldNotesEventId =
  | 'registry:unclaimed-receipt:001'
  | 'registry:extra-room:001'
  | 'signal:unfinished-transmission:001'
  | 'registry:room-00-59:001'
  | 'duo:side-room-sign:001';

export interface FieldNotesEventDefinition {
  readonly eventId: FieldNotesEventId;
  readonly schemaVersion: 1;
  readonly worldId: string;
  readonly sourceProjectId: string;
  readonly eventType: string;
  readonly severity: number;
  readonly modeMin: FieldNotesMode;
  readonly trigger: string;
  readonly cooldownKey: string;
  readonly maxOccurrences: 1;
  readonly ttlDays: 0;
  readonly presentation: string;
  readonly prerequisites?: readonly FieldNotesEventId[];
  readonly title: string;
  readonly fragment: string;
  readonly destinationProjectId: string;
  readonly nextLabel: string;
}

export const FIELD_NOTES_EVENT_REGISTRY: Readonly<Record<FieldNotesEventId, FieldNotesEventDefinition>> = Object.freeze({
  'registry:unclaimed-receipt:001': Object.freeze({
    eventId:'registry:unclaimed-receipt:001',schemaVersion:1,worldId:'the-back-corridor',
    sourceProjectId:'spark-palace',eventType:'artifact-discovered',severity:1,
    modeMin:'subtle',trigger:'run-completed',cooldownKey:'registry:receipt:001',
    maxOccurrences:1,ttlDays:0,presentation:'receipt-margin-note',
    title:'Unclaimed Receipt',
    fragment:'REGISTRY / 00-59. A duplicate receipt lists Room 00-59. The attached floor plan contains 58 rooms. The clerk has underlined the final digit twice.',
    destinationProjectId:'missing-minutes',nextLabel:'Inspect the Office of Missing Minutes',
  }),
  'registry:extra-room:001': Object.freeze({
    eventId:'registry:extra-room:001',schemaVersion:1,worldId:'the-back-corridor',
    sourceProjectId:'spark-palace',eventType:'artifact-discovered',severity:2,
    modeMin:'curious',trigger:'inspect-extra-room',cooldownKey:'registry:extra-room:001',
    maxOccurrences:1,ttlDays:0,presentation:'map-margin-note',
    title:'The Extra Room',
    fragment:'The Palace directory lists a room beyond the final numbered door. Its entry is printed in the same ink as the real rooms. The reverse side is blank.',
    destinationProjectId:'missing-minutes',nextLabel:'Compare the room register',
  }),
  'signal:unfinished-transmission:001': Object.freeze({
    eventId:'signal:unfinished-transmission:001',schemaVersion:1,worldId:'the-signal-layer',
    sourceProjectId:'spark-palace',eventType:'artifact-discovered',severity:3,
    modeMin:'deep-explorer',trigger:'inspect-transmission',cooldownKey:'signal:unfinished-transmission:001',
    maxOccurrences:1,ttlDays:0,presentation:'signal-slip',
    title:'The Unfinished Transmission',
    fragment:'A maintenance slip records a clean 59-second gap in a transmission. No audio is attached. The technician wrote: “The silence appears to have been received.”',
    destinationProjectId:'frequency-garden',nextLabel:'Visit Frequency Garden',
  }),
  'registry:room-00-59:001': Object.freeze({
    eventId:'registry:room-00-59:001',schemaVersion:1,worldId:'the-back-corridor',
    sourceProjectId:'missing-minutes',eventType:'archive-record-opened',severity:2,
    modeMin:'curious',trigger:'archive-opened',cooldownKey:'registry:room-00-59:001',
    maxOccurrences:1,ttlDays:0,presentation:'case-file-margin-note',
    prerequisites:['registry:unclaimed-receipt:001'] as const,
    title:'Room 00-59',
    fragment:'Case MM-0059 is filed under “time discrepancy”, not “building access”. The witness statement says the room was empty. The inventory lists one warm ticket on the desk.',
    destinationProjectId:'duo',nextLabel:'Look at the DUO bulletin board',
  }),
  'duo:side-room-sign:001': Object.freeze({
    eventId:'duo:side-room-sign:001',schemaVersion:1,worldId:'the-arcade',
    sourceProjectId:'duo',eventType:'bulletin-note-discovered',severity:2,
    modeMin:'curious',trigger:'inspect-duo-bulletin',cooldownKey:'duo:side-room-sign:001',
    maxOccurrences:1,ttlDays:0,presentation:'bulletin-board-card',
    prerequisites:['registry:room-00-59:001'] as const,
    title:'Side Room / 00-59',
    fragment:'A small paper sign has been pinned beside the match listings: “Room 00-59 · Please leave the light on.” The attendant has added: “We do not have a room by that number. The sign is welcome to stay.”',
    destinationProjectId:'hypnograft',nextLabel:'Return to HYPNOGRAFT',
  }),
});

export interface FieldNoteRecord {
  readonly eventId: FieldNotesEventId;
  readonly sourceProjectId: string;
  readonly status: FieldNotesStatus;
  readonly discoveredAt: number;
  readonly updatedAt: number;
}
export interface FieldNotesState {
  readonly version: 1;
  readonly mode: FieldNotesMode;
  readonly notes: readonly FieldNoteRecord[];
  readonly updatedAt: number;
}
export interface FieldNotesNote extends FieldNoteRecord, FieldNotesEventDefinition {}
export interface FieldNotesSnapshot {
  readonly available: boolean;
  readonly reason?: string;
  readonly migrationPending?: boolean;
  readonly migrationCount?: number;
  readonly migrationStale?: boolean;
  readonly mode: FieldNotesMode;
  readonly notes: readonly FieldNotesNote[];
  readonly count: number;
}
export interface FieldNotesMutationResult {
  readonly ok: boolean;
  readonly saved: boolean;
  readonly reason?: string;
  readonly duplicate?: boolean;
  readonly eventId?: FieldNotesEventId | '';
}
export interface FieldNotesLegacyParse {
  readonly valid: boolean;
  readonly found: boolean;
  readonly state?: FieldNotesState;
  readonly reason?: string;
}
export interface FieldNotesApi {
  snapshot(): FieldNotesSnapshot;
  subscribe(listener:(snapshot:FieldNotesSnapshot,change?:{type?:string;eventId?:string})=>void):()=>void;
  setMode(mode:FieldNotesMode):Promise<FieldNotesMutationResult>;
  file(eventId:string,context?:Record<string,unknown>):Promise<FieldNotesMutationResult>;
  markRead(eventId:string):Promise<FieldNotesMutationResult>;
  archive(eventId:string):Promise<FieldNotesMutationResult>;
  clearNotes():Promise<FieldNotesMutationResult>;
  hasNote(eventId:string):boolean;
  definition(eventId:string):FieldNotesEventDefinition|null;
  exportData():JsonValue;
  importLegacy():Promise<FieldNotesMutationResult>;
  startFresh():Promise<FieldNotesMutationResult>;
}

const MODES:readonly FieldNotesMode[]=['off','subtle','curious','deep-explorer'];
const MODE_RANK:Readonly<Record<FieldNotesMode,number>>={off:0,subtle:1,curious:2,'deep-explorer':3};
const MAX_NOTES=100;
const MAX_RAW_CHARS=32768;
const maxTimestamp=()=>Date.now()+86400000;
const isPlain=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
const isTimestamp=(value:unknown)=>Number.isSafeInteger(value)&&Number(value)>=0&&Number(value)<=maxTimestamp();
const emptyState=():FieldNotesState=>({version:1,mode:'subtle',notes:[],updatedAt:Date.now()});

function normalizeState(value:unknown):FieldNotesState|null {
  if(!isPlain(value)||value.version!==1||!MODES.includes(value.mode as FieldNotesMode)||!Array.isArray(value.notes)||value.notes.length>MAX_NOTES||!Number.isSafeInteger(value.updatedAt)||Number(value.updatedAt)<0)return null;
  const seen=new Set<string>(),notes:FieldNoteRecord[]=[];
  for(const entry of value.notes){
    if(!isPlain(entry)||typeof entry.eventId!=='string'||!Object.hasOwn(FIELD_NOTES_EVENT_REGISTRY,entry.eventId)||seen.has(entry.eventId))return null;
    const eventId=entry.eventId as FieldNotesEventId,definition=FIELD_NOTES_EVENT_REGISTRY[eventId];
    if(!['discovered','read','archived'].includes(String(entry.status))||!isTimestamp(entry.discoveredAt)||!isTimestamp(entry.updatedAt)||entry.sourceProjectId!==definition.sourceProjectId)return null;
    seen.add(eventId);
    notes.push({eventId,sourceProjectId:definition.sourceProjectId,status:entry.status as FieldNotesStatus,discoveredAt:Number(entry.discoveredAt),updatedAt:Number(entry.updatedAt)});
  }
  return{version:1,mode:value.mode as FieldNotesMode,notes,updatedAt:Number(value.updatedAt)};
}

export function parseLegacyFieldNotes(raw:string|null):FieldNotesLegacyParse {
  if(raw===null)return{valid:true,found:false,state:emptyState()};
  if(typeof raw!=='string'||raw.length>MAX_RAW_CHARS)return{valid:false,found:true,reason:'The original Field Notes file exceeds the supported size limit.'};
  let parsed:unknown;
  try{parsed=JSON.parse(raw);}catch{return{valid:false,found:true,reason:'The original Field Notes file is malformed and has been left untouched.'};}
  const state=normalizeState(parsed);
  return state?{valid:true,found:true,state}:{valid:false,found:true,reason:'The original Field Notes file contains an unknown note, mode or save format. It has been left untouched.'};
}
function parseStoredFieldNotes(value:JsonValue):FieldNotesState|null {
  if(!isPlain(value)||value.version!==1)return null;
  return normalizeState(value);
}
function payloadFor(state:FieldNotesState,source='native-2.1'):JsonValue {
  return{version:1,mode:state.mode,notes:state.notes.map(note=>({...note})),updatedAt:state.updatedAt,source};
}
function legacySnapshot(rawValue:string|null):JsonValue {
  return{key:FIELD_NOTES_LEGACY_KEY,rawValue};
}
function createFieldNotesMigrationPlan(storage:AppStorage):OwnerMigrationPlan {
  return{
    ownerAppId:'field-notes',
    sourceId:`localStorage:${FIELD_NOTES_LEGACY_KEY}`,
    sourceSchemaVersion:1,
    destination:storage,
    destinationRecordId:'state',
    transformId:'field-notes.v1-to-owner-state.v1',
    transform(sourceSnapshot:JsonValue):JsonValue {
      if(!sourceSnapshot||typeof sourceSnapshot!=='object'||Array.isArray(sourceSnapshot)){
        throw new TypeError('The Field Notes legacy snapshot must be an exact key/value object.');
      }
      const source=sourceSnapshot as {[key:string]:JsonValue};
      if(source.key!==FIELD_NOTES_LEGACY_KEY||(source.rawValue!==null&&typeof source.rawValue!=='string')){
        throw new Error('The Field Notes legacy snapshot does not match the declared source key.');
      }
      if(typeof source.rawValue!=='string')throw new Error('There is no Field Notes legacy notebook to import.');
      const parsed=parseLegacyFieldNotes(source.rawValue);
      if(!parsed.valid||!parsed.found||!parsed.state){
        throw new Error(parsed.reason||'The Field Notes legacy notebook failed validation.');
      }
      // Preserve source timestamps and ordering so preview and commit are deterministic.
      return payloadFor(parsed.state,'legacy-read-only-migration-v1');
    },
    validate(destinationPayload:JsonValue):void {
      const parsed=parseStoredFieldNotes(destinationPayload);
      if(!parsed||!destinationPayload||typeof destinationPayload!=='object'||Array.isArray(destinationPayload)||
        (destinationPayload as {[key:string]:JsonValue}).source!=='legacy-read-only-migration-v1'){
        throw new Error('The Field Notes migration did not produce a valid owner-scoped notebook.');
      }
    },
  };
}
function enrich(note:FieldNoteRecord):FieldNotesNote {
  return{...note,...FIELD_NOTES_EVENT_REGISTRY[note.eventId]};
}

export class FieldNotesService {
  private state:FieldNotesState=emptyState();
  private revision:string|null=null;
  private recordSource='native-2.1';
  private readOnlyReason:string|null=null;
  private syncWarning:string|null=null;
  private initialized=false;
  private disposed=false;
  private migrationPending=false;
  private migrationStale=false;
  private migrationPlan:OwnerMigrationPlan|null=null;
  private migrationPreview:OwnerMigrationPreview|null=null;
  private readonly listeners=new Set<(snapshot:FieldNotesSnapshot,change?:{type?:string;eventId?:string})=>void>();
  private channel:BroadcastChannel|null=null;
  private readonly api:FieldNotesApi;
  private globalInstalled=false;
  private readonly handleBroadcast=(event:MessageEvent)=>{
    const value=event.data as {type?:unknown;source?:unknown}|null;
    if(!isPlain(value)||value.type!=='refresh'||typeof value.source!=='string'||value.source===this.instanceId)return;
    void this.refreshFromStore('remote-update');
  };
  private readonly instanceId=typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID():String(Math.random()).slice(2);
  private readonly storage:AppStorage;

  constructor(storage:AppStorage) {
    this.storage=storage;
    const api:FieldNotesApi={
      snapshot:()=>this.snapshot(),
      subscribe:(listener:(snapshot:FieldNotesSnapshot,change?:{type?:string;eventId?:string})=>void)=>this.subscribe(listener),
      setMode:(mode:FieldNotesMode)=>this.setMode(mode),
      file:(eventId:string,context?:Record<string,unknown>)=>this.file(eventId,context),
      markRead:(eventId:string)=>this.updateNote(eventId,'read'),
      archive:(eventId:string)=>this.updateNote(eventId,'archived'),
      clearNotes:()=>this.clearNotes(),
      hasNote:(eventId:string)=>this.snapshot().notes.some(note=>note.eventId===eventId),
      definition:(eventId:string)=>Object.hasOwn(FIELD_NOTES_EVENT_REGISTRY,eventId)?FIELD_NOTES_EVENT_REGISTRY[eventId as FieldNotesEventId]:null,
      exportData:()=>this.exportData(),
      importLegacy:()=>this.importLegacy(),
      startFresh:()=>this.startFresh(),
    };
    this.api=Object.freeze(api);
  }

  get apiObject():FieldNotesApi{return this.api;}

  async initialize():Promise<FieldNotesSnapshot> {
    if(this.initialized)return this.snapshot();
    try{
      const current=await this.storage.getRecord('state');
      if(current){
        const parsed=parseStoredFieldNotes(current.payload);
        if(!parsed)this.readOnlyReason='The saved Field Notes record has an unknown format. It was preserved and opened read-only.';
        else{
          this.state=parsed;
          this.revision=current.updatedAt;
          const source=(current.payload as {[key:string]:JsonValue}).source;
          this.recordSource=typeof source==='string'?source:'2.0-existing';
        }
      }else{
        const raw=readLegacyLocalStorageKeys(window.localStorage,[FIELD_NOTES_LEGACY_KEY])[0]?.value??null;
        const parsed=parseLegacyFieldNotes(raw);
        if(!parsed.valid)this.readOnlyReason=parsed.reason??'The original Field Notes record could not be recovered.';
        else{
          this.state=parsed.state??emptyState();
          if(parsed.found&&raw!==null){
            this.migrationPlan=createFieldNotesMigrationPlan(this.storage);
            this.migrationPreview=await previewOwnerMigration(this.migrationPlan,legacySnapshot(raw));
            const concurrent=this.migrationPreview.destinationSnapshot;
            if(concurrent){
              const latest=parseStoredFieldNotes(concurrent.payload);
              if(latest){
                this.state=latest;
                this.revision=concurrent.updatedAt;
                const source=(concurrent.payload as {[key:string]:JsonValue}).source;
                this.recordSource=typeof source==='string'?source:'2.0-existing';
              }else{
                this.readOnlyReason='A Field Notes notebook created in another tab is invalid. Its contents were preserved and no replacement was attempted.';
              }
              this.migrationPlan=null;
              this.migrationPreview=null;
            }else{
              this.migrationPending=true;
              this.recordSource='legacy-read-only-migration-v1';
            }
          }
        }
      }
    }catch(error){
      this.readOnlyReason='Field Notes could not be prepared safely. The original source was left unchanged. '+String((error as Error)?.message||error).slice(0,120);
    }
    this.initialized=true;
    try{
      if(typeof BroadcastChannel==='function'){
        this.channel=new BroadcastChannel('curioid-field-notes-v2');
        this.channel.addEventListener('message',this.handleBroadcast);
      }
    }catch{this.channel=null;}
    return this.snapshot();
  }

  snapshot():FieldNotesSnapshot {
    const available=this.initialized&&this.readOnlyReason===null&&!this.migrationPending;
    const migrationReason=this.migrationPending
      ? this.migrationStale
        ? 'The original Field Notes record changed after review. Reload to review the latest source, or start a fresh notebook.'
        : `A previous Field Notes notebook with ${this.state.notes.length} saved note${this.state.notes.length===1?'':'s'} was found. Choose whether to import it or start fresh.`
      : null;
    const reason=this.readOnlyReason??migrationReason??this.syncWarning;
    const visibleNotes=this.migrationPending?[]:this.state.notes;
    return Object.freeze({
      available,
      ...(reason?{reason}:{}),
      ...(this.migrationPending?{migrationPending:true,migrationCount:this.state.notes.length,migrationStale:this.migrationStale}:{}),
      mode:this.migrationPending?'off':this.state.mode,
      notes:Object.freeze(visibleNotes.map(enrich)),
      count:visibleNotes.filter(note=>note.status!=='archived').length,
    });
  }
  subscribe(listener:(snapshot:FieldNotesSnapshot,change?:{type?:string;eventId?:string})=>void):()=>void {
    this.listeners.add(listener);return()=>this.listeners.delete(listener);
  }
  installGlobal():void {
    if(typeof window==='undefined'||this.globalInstalled)return;
    try{Object.defineProperty(window,'CurioidAnomalies',{value:this.api,configurable:true,writable:false});this.globalInstalled=true;}catch{this.syncWarning='Field Notes actions are unavailable in this browser session.';}
  }
  private notify(type='updated',eventId=''):void {
    const snapshot=this.snapshot();
    for(const listener of [...this.listeners]){try{listener(snapshot,{type,eventId});}catch{}}
    try{this.channel?.postMessage({type:'refresh',source:this.instanceId,eventId,at:Date.now()});}catch{}
  }
  private async refreshFromStore(type='refresh'):Promise<void> {
    try{
      const current=await this.storage.getRecord('state');if(!current)return;
      const parsed=parseStoredFieldNotes(current.payload);
      if(!parsed){this.readOnlyReason='The shared Field Notes record became unreadable. It was preserved.';this.notify(type);return;}
      this.state=parsed;this.revision=current.updatedAt;
      const source=(current.payload as {[key:string]:JsonValue}).source;
      this.recordSource=typeof source==='string'?source:'2.0-existing';
      this.migrationPending=false;this.migrationStale=false;this.migrationPlan=null;this.migrationPreview=null;
      this.notify(type);
    }catch{this.syncWarning='Field Notes could not refresh from another tab. Your current notes remain visible.';this.notify(type);}
  }
  private async commit(next:FieldNotesState,type:string,eventId:string):Promise<FieldNotesMutationResult> {
    if(this.readOnlyReason||this.migrationPending||this.disposed)return{ok:false,saved:false,reason:this.readOnlyReason??(this.migrationPending?'Choose how to use the previous Field Notes notebook first.':'Field Notes is closed.')};
    try{
      const saved=await this.storage.compareAndPut('state',this.revision,payloadFor(next,this.recordSource));
      if(!saved){
        const latest=await this.storage.getRecord('state'),parsed=latest?parseStoredFieldNotes(latest.payload):null;
        if(latest&&parsed){this.state=parsed;this.revision=latest.updatedAt;}
        this.readOnlyReason='Field Notes changed in another tab. The newer record was preserved. Reload before editing again.';
        this.notify('conflict',eventId);return{ok:false,saved:false,reason:this.readOnlyReason};
      }
      this.state=next;this.revision=saved.updatedAt;this.syncWarning=null;this.notify(type,eventId);
      return{ok:true,saved:true,eventId:eventId as FieldNotesEventId|''};
    }catch(error){return{ok:false,saved:false,reason:'Field Notes could not safely save. The previous record was preserved. '+String((error as Error)?.message||error).slice(0,100)};}
  }
  private async persistMigrationSafetySnapshot(snapshot:OwnerMigrationSafetySnapshot):Promise<void> {
    const id=`migration-safety-${snapshot.sourceSnapshotSha256.slice(0,12)}-${snapshot.destinationPayloadSha256.slice(0,12)}`;
    const json=JSON.parse(JSON.stringify(snapshot)) as JsonValue;
    const matches=(value:JsonValue):boolean=>{
      if(!value||typeof value!=='object'||Array.isArray(value))return false;
      const saved=value as {[key:string]:JsonValue};
      return saved.format===snapshot.format&&saved.formatVersion===snapshot.formatVersion&&
        saved.ownerAppId===snapshot.ownerAppId&&saved.destinationNamespace===snapshot.destinationNamespace&&
        saved.destinationRecordId===snapshot.destinationRecordId&&
        saved.sourceSnapshotSha256===snapshot.sourceSnapshotSha256&&
        saved.destinationPayloadSha256===snapshot.destinationPayloadSha256&&
        JSON.stringify(saved.sourceSnapshot)===JSON.stringify(snapshot.sourceSnapshot)&&
        JSON.stringify(saved.previousDestinationRecord)===JSON.stringify(snapshot.previousDestinationRecord);
    };
    const inserted=await this.storage.compareAndPut(id,null,json);
    if(!inserted){
      const existing=await this.storage.getRecord(id);
      if(!existing||!matches(existing.payload))throw new Error('The Field Notes safety snapshot already exists with different source or destination content.');
    }
    const readBack=await this.storage.getRecord(id);
    if(!readBack||readBack.ownerAppId!=='field-notes'||readBack.namespace!=='field-notes/notes'||
      readBack.schemaVersion!==1||!matches(readBack.payload)){
      throw new Error('The Field Notes safety snapshot failed owner/schema/payload read-back.');
    }
  }

  async importLegacy():Promise<FieldNotesMutationResult> {
    if(this.disposed||!this.migrationPending||!this.migrationPlan||!this.migrationPreview){
      return{ok:false,saved:false,reason:'There is no pending Field Notes legacy import.'};
    }
    try{
      const result=await executeOwnerMigration(this.migrationPlan,this.migrationPreview,{
        approved:true,
        readSourceSnapshot:async()=>{
          const raw=readLegacyLocalStorageKeys(window.localStorage,[FIELD_NOTES_LEGACY_KEY])[0]?.value??null;
          return legacySnapshot(raw);
        },
        persistSafetySnapshot:snapshot=>this.persistMigrationSafetySnapshot(snapshot),
      });
      const parsed=parseStoredFieldNotes(result.record.payload);
      const marker=(result.record.payload as {[key:string]:JsonValue}).source;
      if(!parsed||marker!=='legacy-read-only-migration-v1'){
        throw new Error('The imported Field Notes notebook failed its owner-specific validator.');
      }
      this.state=parsed;
      this.revision=result.record.updatedAt;
      this.recordSource=marker;
      this.migrationPending=false;
      this.migrationStale=false;
      this.migrationPlan=null;
      this.migrationPreview=null;
      this.readOnlyReason=null;
      this.syncWarning=null;
      this.notify('migration-imported');
      return{ok:true,saved:true};
    }catch(error){
      const message=error instanceof Error?error.message:'Unknown migration error.';
      this.migrationStale=/source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
      this.notify(this.migrationStale?'migration-stale':'migration-error');
      return{ok:false,saved:false,reason:this.migrationStale
        ?'The original Field Notes notebook changed after review. Reload to review current data, or start fresh; nothing was overwritten.'
        :'The Field Notes import did not complete. The original notebook was left untouched. You can retry or start fresh. '+message};
    }
  }

  async startFresh():Promise<FieldNotesMutationResult> {
    if(this.disposed||!this.migrationPending)return{ok:false,saved:false,reason:'There is no pending Field Notes choice.'};
    try{
      const fresh=emptyState();
      const created=await this.storage.compareAndPut('state',null,payloadFor(fresh,'2.1-fresh'));
      if(created){
        const readBack=await this.storage.getRecord('state');
        const parsed=readBack?parseStoredFieldNotes(readBack.payload):null;
        if(!readBack||readBack.updatedAt!==created.updatedAt||readBack.ownerAppId!=='field-notes'||
          readBack.namespace!=='field-notes/notes'||readBack.schemaVersion!==1||!parsed||
          (readBack.payload as {[key:string]:JsonValue}).source!=='2.1-fresh'){
          throw new Error('The fresh Field Notes notebook failed owner/schema/revision read-back.');
        }
        this.state=parsed;
        this.revision=readBack.updatedAt;
        this.recordSource='2.1-fresh';
      }else{
        const concurrent=await this.storage.getRecord('state');
        const parsed=concurrent?parseStoredFieldNotes(concurrent.payload):null;
        if(!concurrent||!parsed){
          this.readOnlyReason='A Field Notes notebook created in another tab is invalid. Its contents were preserved and no replacement was attempted.';
          this.migrationPending=false;
          this.notify('migration-error');
          return{ok:false,saved:false,reason:this.readOnlyReason};
        }
        this.state=parsed;
        this.revision=concurrent.updatedAt;
        const source=(concurrent.payload as {[key:string]:JsonValue}).source;
        this.recordSource=typeof source==='string'?source:'2.0-existing';
      }
      this.migrationPending=false;
      this.migrationStale=false;
      this.migrationPlan=null;
      this.migrationPreview=null;
      this.readOnlyReason=null;
      this.syncWarning=null;
      this.notify('migration-fresh');
      return{ok:true,saved:true};
    }catch(error){
      this.syncWarning='A fresh Field Notes notebook could not be created. The original notebook remains untouched. '+String((error as Error)?.message||error).slice(0,120);
      this.notify('migration-error');
      return{ok:false,saved:false,reason:this.syncWarning};
    }
  }

  async setMode(mode:FieldNotesMode):Promise<FieldNotesMutationResult> {
    if(this.migrationPending)return{ok:false,saved:false,reason:'Choose how to use the previous Field Notes notebook first.'};
    if(!MODES.includes(mode))return{ok:false,saved:false,reason:'Unknown discovery mode.'};
    if(mode===this.state.mode)return{ok:true,saved:true};
    return this.commit({...this.state,mode,updatedAt:Date.now()},'mode-changed','');
  }
  async file(eventId:string,context:Record<string,unknown>={}):Promise<FieldNotesMutationResult> {
    if(this.migrationPending)return{ok:false,saved:false,reason:'Choose how to use the previous Field Notes notebook first.'};
    if(!Object.hasOwn(FIELD_NOTES_EVENT_REGISTRY,eventId)||!isPlain(context))return{ok:false,saved:false,reason:'This discovery is not in the reviewed registry.'};
    const id=eventId as FieldNotesEventId,definition=FIELD_NOTES_EVENT_REGISTRY[id];
    if(context.explicit!==true||context.sourceProjectId!==definition.sourceProjectId||context.trigger!==definition.trigger)return{ok:false,saved:false,reason:'The discovery did not come from its approved action.'};
    if(this.state.mode==='off')return{ok:false,saved:false,reason:'Discovery mode is OFF. Your existing notes are unchanged.'};
    if(MODE_RANK[this.state.mode]<MODE_RANK[definition.modeMin])return{ok:false,saved:false,reason:'This detail needs a deeper discovery setting.'};
    if(definition.prerequisites&&!definition.prerequisites.every(required=>this.state.notes.some(note=>note.eventId===required)))return{ok:false,saved:false,reason:'The earlier record has not been filed yet.'};
    if(this.state.notes.some(note=>note.eventId===id))return{ok:true,saved:true,duplicate:true,eventId:id};
    if(this.state.notes.length>=MAX_NOTES)return{ok:false,saved:false,reason:'Field Notes is full. Export or archive old notes before filing another.'};
    const now=Date.now(),notes=[...this.state.notes,{eventId:id,sourceProjectId:definition.sourceProjectId,status:'discovered' as const,discoveredAt:now,updatedAt:now}];
    return this.commit({...this.state,notes,updatedAt:now},'note-filed',id);
  }
  private async updateNote(eventId:string,status:'read'|'archived'):Promise<FieldNotesMutationResult> {
    if(!Object.hasOwn(FIELD_NOTES_EVENT_REGISTRY,eventId))return{ok:false,saved:false,reason:'Invalid Field Notes operation.'};
    const id=eventId as FieldNotesEventId,note=this.state.notes.find(item=>item.eventId===id);
    if(!note)return{ok:false,saved:false,reason:'That note has not been filed.'};
    if(note.status===status||note.status==='archived')return{ok:true,saved:true,duplicate:true,eventId:id};
    const now=Date.now(),notes=this.state.notes.map(item=>item.eventId===id?{...item,status,updatedAt:now}:item);
    return this.commit({...this.state,notes,updatedAt:now},'note-updated',id);
  }
  async clearNotes():Promise<FieldNotesMutationResult> {
    if(this.migrationPending)return{ok:false,saved:false,reason:'Choose how to use the previous Field Notes notebook first.'};
    if(!this.state.notes.length)return{ok:true,saved:true,duplicate:true};
    return this.commit({...this.state,notes:[],updatedAt:Date.now()},'notes-cleared','');
  }
  exportData():JsonValue {
    const snapshot=this.snapshot();
    return{schema:'curioid-field-notes',version:1,exportedAt:new Date().toISOString(),mode:snapshot.mode,notes:snapshot.notes.filter(note=>note.status!=='archived').map(note=>({eventId:note.eventId,sourceProjectId:note.sourceProjectId,status:note.status,discoveredAt:note.discoveredAt,title:note.title,fragment:note.fragment,destinationProjectId:note.destinationProjectId}))};
  }
  dispose():void {
    if(this.disposed)return;this.disposed=true;
    try{this.channel?.close();}catch{}this.channel=null;this.listeners.clear();
    if(this.globalInstalled&&window.CurioidAnomalies===this.api){delete (window as Window&{CurioidAnomalies?:FieldNotesApi}).CurioidAnomalies;}
    this.globalInstalled=false;
  }
}
