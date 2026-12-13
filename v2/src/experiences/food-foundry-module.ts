import type { ExperienceContext, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import { assertJsonValue, type JsonValue, type StoredRecord } from '../lib/storage/model.ts';
import { FOOD_FOUNDRY_EXPEDITION_ENGINE, type FoodFoundryExpeditionStore, type FoodFoundryExpeditionUpgradeId } from './food-foundry-expedition-engine.js';
import {
  FOOD_FOUNDRY_MANIFEST,
  initializeFoodFoundryMigration,
  prepareFoodFoundryBackupImport,
  readFoodFoundryLegacySources,
  type FoodFoundryBackupImportPlan,
} from './food-foundry-core.ts';
import {
  FOOD_FOUNDRY_INGREDIENTS,
  FOOD_FOUNDRY_KITCHEN_RULES,
  addFoodFoundryCustomIngredient,
  buyFoodFoundryKitchenRule,
  buyFoodFoundryLineCookUpgrade,
  buyFoodFoundryRuleSlot,
  chooseNextFoodFoundryKitchenNote,
  combineFoodFoundryItems,
  createFoodFoundryBaseItems,
  createFoodFoundryDiscoveryState,
  equipFoodFoundryKitchenRule,
  foodFoundryFlavorRate,
  foodFoundryFlavorProfile,
  foodFoundryPantryUnlockCost,
  tickFoodFoundryFlavor,
  unequipFoodFoundryKitchenRule,
  unlockFoodFoundryIngredient,
  type FoodFoundryDiscoveryState,
  type FoodFoundryItem,
  type FoodFoundryShoppingItem,
  type FoodFoundryTrashBatch,
} from './food-foundry-discovery.ts';

type PlainRecord = Record<string, unknown>;
function errorMessage(error:unknown):string { return error instanceof Error ? error.message : String(error); }
function isPlainRecord(value: unknown): value is PlainRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function asJson(value: unknown): JsonValue {
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}
function downloadJson(value: unknown, name: string): void {
  const blob = new Blob([JSON.stringify(value,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=url;anchor.download=name;anchor.hidden=true;document.body.append(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', value = ''): HTMLElementTagNameMap[K] {
  const element=document.createElement(tag);if(className)element.className=className;if(value)element.textContent=value;return element;
}
function formatFlavor(value: number): string {
  const number=Math.max(0,Number(value)||0);
  if(number>=1_000_000)return (number/1_000_000).toFixed(number>=10_000_000?1:2).replace(/\.0+$/,'')+'m';
  if(number>=10_000)return (number/1000).toFixed(number>=100_000?0:1).replace(/\.0$/,'')+'k';
  return Math.floor(number).toLocaleString();
}
function getItem(state: FoodFoundryDiscoveryState, id: string, base: Record<string,FoodFoundryItem>): FoodFoundryItem | null {
  return state.items[id] || base[id] || null;
}
function getPayloadState(record: StoredRecord): FoodFoundryDiscoveryState {
  const payload=record.payload;
  if(!isPlainRecord(payload)||payload.format!=='curioid-food-foundry-cookbook'||payload.version!==1||
      !isPlainRecord(payload.state))throw new Error('The saved Food Foundry Cookbook record has an unsupported format. It was preserved.');
  return createFoodFoundryDiscoveryState(payload.state as Partial<FoodFoundryDiscoveryState>);
}

type FoodFoundryTheme = 'aurora' | 'solar' | 'violet';
interface FoodFoundryWorkspacePreferences {
  theme: FoodFoundryTheme;
  iconLayout: {
    mode: 'free' | 'structured';
    positions: Record<string,{x:number;y:number}>;
    itemPositions: Record<string,{x:number;y:number}>;
  };
}
const DEFAULT_FOOD_FOUNDRY_PREFERENCES: FoodFoundryWorkspacePreferences = {
  theme:'aurora',
  iconLayout:{mode:'structured',positions:{},itemPositions:{}},
};
const DEFAULT_FOOD_ICON_POSITIONS: Record<string,{x:number;y:number}> = {
  discovery:{x:3,y:7},pantry:{x:20,y:7},cookbook:{x:37,y:7},expedition:{x:54,y:7},journal:{x:71,y:7},market:{x:84,y:7},
  shopping:{x:3,y:49},timer:{x:20,y:49},trash:{x:37,y:49},settings:{x:54,y:49},help:{x:71,y:49},
};
function readFoodFoundryWorkspacePreferences(payload:unknown):FoodFoundryWorkspacePreferences|null {
  if(!isPlainRecord(payload)||payload.format!=='curioid-food-foundry-preferences'||payload.version!==1||!isPlainRecord(payload.preferences))return null;
  const source=payload.preferences;
  if(source.theme!=='aurora'&&source.theme!=='solar'&&source.theme!=='violet')return null;
  const layout=source.iconLayout;
  if(!isPlainRecord(layout)||(layout.mode!=='free'&&layout.mode!=='structured')||!isPlainRecord(layout.positions))return null;
  const readPositions=(value:PlainRecord,max:number,limitX:number,limitY:number):Record<string,{x:number;y:number}>|null=>{
    const entries=Object.entries(value);
    if(entries.length>max)return null;
    const positions:Record<string,{x:number;y:number}>={};
    for(const [id,point] of entries){
      if(!/^[a-z0-9][a-z0-9-]{0,59}$/i.test(id)||!isPlainRecord(point)||
         Object.keys(point).some(key=>key!=='x'&&key!=='y')||
         typeof point.x!=='number'||typeof point.y!=='number'||
         !Number.isFinite(point.x)||!Number.isFinite(point.y)||
         point.x<0||point.x>limitX||point.y<0||point.y>limitY)return null;
      positions[id]={x:point.x,y:point.y};
    }
    return positions;
  };
  const positions=readPositions(layout.positions,80,90,88);
  const itemPositions=layout.itemPositions===undefined?{}:
    isPlainRecord(layout.itemPositions)?readPositions(layout.itemPositions,1500,8000,50000):null;
  if(!positions||!itemPositions)return null;
  return {theme:source.theme,iconLayout:{mode:layout.mode,positions,itemPositions}};
}


type FoodFoundryRestoreRecordId = 'cookbook' | 'expedition' | 'preferences';
const FOOD_FOUNDRY_RESTORE_RECORD_IDS: readonly FoodFoundryRestoreRecordId[] = ['cookbook','expedition','preferences'];
interface FoodFoundryRestoreJournal {
  format: 'curioid-food-foundry-restore-journal';
  version: 1;
  transactionId: string;
  status: 'pending';
  startedAt: string;
  before: Record<FoodFoundryRestoreRecordId,{updatedAt:string;payload:JsonValue}>;
  targetHashes: Record<FoodFoundryRestoreRecordId,string>;
}
function foodFoundryPayloadJson(value:unknown):string {
  const serialized=JSON.stringify(value);
  if(typeof serialized!=='string')throw new Error('Food Foundry recovery data could not be serialized safely.');
  return serialized;
}
function foodFoundrySamePayload(a:unknown,b:unknown):boolean {
  try{return foodFoundryPayloadJson(a)===foodFoundryPayloadJson(b);}catch{return false;}
}
function foodFoundryPayloadFingerprint(value:unknown):string {
  let hash=0xcbf29ce484222325n;
  const mask=0xffffffffffffffffn;
  for(const byte of new TextEncoder().encode(foodFoundryPayloadJson(value))){
    hash^=BigInt(byte);
    hash=(hash*0x100000001b3n)&mask;
  }
  return hash.toString(16).padStart(16,'0');
}
async function recoverPendingFoodFoundryRestore(storage:AppStorage):Promise<void> {
  const journalRecord=await storage.getRecord('restore-journal');
  if(!journalRecord)return;
  const journal=journalRecord.payload;
  if(!isPlainRecord(journal)||journal.format!=='curioid-food-foundry-restore-journal'||journal.version!==1||
     typeof journal.transactionId!=='string'||!['pending','committed','rolled-back'].includes(String(journal.status))){
    throw new Error('Food Foundry has an unsupported backup restore journal. Existing records were preserved.');
  }
  if(journal.status!=='pending')return;
  if(!isPlainRecord(journal.before)||!isPlainRecord(journal.targetHashes)){
    throw new Error('Food Foundry has an incomplete backup restore journal. Existing records were preserved.');
  }
  for(const id of FOOD_FOUNDRY_RESTORE_RECORD_IDS){
    const previous=journal.before[id],targetHash=journal.targetHashes[id];
    if(!isPlainRecord(previous)||typeof previous.updatedAt!=='string'||
       typeof targetHash!=='string'||!/^[a-f0-9]{16}$/.test(targetHash)){
      throw new Error('Food Foundry backup restore journal failed validation. Existing records were preserved.');
    }
    const current=await storage.getRecord(id);
    if(!current)throw new Error('Food Foundry cannot recover an interrupted restore because '+id+' is missing.');
    if(foodFoundrySamePayload(current.payload,previous.payload))continue;
    if(foodFoundryPayloadFingerprint(current.payload)!==targetHash){
      throw new Error('Food Foundry found a newer conflicting '+id+' record during restore recovery. It was not overwritten.');
    }
    const restored=await storage.compareAndPut(id,current.updatedAt,previous.payload as JsonValue);
    if(!restored)throw new Error('Food Foundry could not safely roll back '+id+' after an interrupted restore.');
  }
  const finished=await storage.compareAndPut('restore-journal',journalRecord.updatedAt,{
    format:'curioid-food-foundry-restore-journal',version:1,
    transactionId:journal.transactionId,status:'rolled-back',rolledBackAt:new Date().toISOString(),
  });
  if(!finished)throw new Error('Food Foundry restored the previous records but could not finalize its recovery journal.');
}

export function createFoodFoundryModule(storage: AppStorage): ExperienceModule {
  return { async mount(context: ExperienceContext) {
    const root=context.root;
    const status=root.querySelector<HTMLElement>('[data-food-status]');
    const selection=root.querySelector<HTMLElement>('[data-food-selection]');
    const discoveries=root.querySelector<HTMLElement>('[data-food-discovery-items]');
    const pantry=root.querySelector<HTMLElement>('[data-food-pantry-list]');
    const market=root.querySelector<HTMLElement>('[data-food-market-rules]');
    const marketBalance=root.querySelector<HTMLElement>('[data-food-market-balance]');
    const marketRate=root.querySelector<HTMLElement>('[data-food-market-rate]');
    const note=root.querySelector<HTMLElement>('[data-food-kitchen-note]');
    const count=root.querySelector<HTMLElement>('[data-food-known-count]');
    const expedition=root.querySelector<HTMLElement>('[data-food-expedition-summary]');
    const expeditionPanel=root.querySelector<HTMLElement>('[data-food-expedition-panel]');
    const recipes=root.querySelector<HTMLElement>('[data-food-recipes-list]');
    const recipeSearch=root.querySelector<HTMLInputElement>('[data-food-recipe-search]');
    const trash=root.querySelector<HTMLElement>('[data-food-trash-list]');
    const recipeCount=root.querySelector<HTMLElement>('[data-food-recipe-count]');
    const trashCount=root.querySelector<HTMLElement>('[data-food-trash-count]');
    const trashEmpty=root.querySelector<HTMLButtonElement>('[data-food-trash-empty]');
    const journal=root.querySelector<HTMLElement>('[data-food-journal-list]');
    const journalDiscoveries=root.querySelector<HTMLElement>('[data-food-journal-discoveries]');
    const journalDishes=root.querySelector<HTMLElement>('[data-food-journal-dishes]');
    const journalItems=root.querySelector<HTMLElement>('[data-food-journal-items]');
    const journalXp=root.querySelector<HTMLElement>('[data-food-journal-xp]');
    const shopping=root.querySelector<HTMLElement>('[data-food-shopping-list]');
    const shoppingInput=root.querySelector<HTMLInputElement>('[data-food-shopping-input]');
    const shoppingCount=root.querySelector<HTMLElement>('[data-food-shopping-count]');
    const shoppingClear=root.querySelector<HTMLButtonElement>('[data-food-shopping-clear]');
    const timerDisplay=root.querySelector<HTMLOutputElement>('[data-food-timer-display]');
    const timerStatus=root.querySelector<HTMLElement>('[data-food-timer-status]');
    const timerMinutes=root.querySelector<HTMLInputElement>('[data-food-timer-minutes]');
    const combineButton=root.querySelector<HTMLButtonElement>('[data-food-combine]');
    const selectedOutput=root.querySelector<HTMLElement>('[data-food-result]');
    const search=root.querySelector<HTMLInputElement>('[data-food-pantry-search]');
    const customInput=root.querySelector<HTMLInputElement>('[data-food-custom-name]');
    const customStatus=root.querySelector<HTMLElement>('[data-food-custom-status]');
    const desktopShell=root.querySelector<HTMLElement>('[data-food-desktop-shell]');
    const desktopCanvas=root.querySelector<HTMLElement>('[data-food-desktop-canvas]');
    const desktopIcons=root.querySelector<HTMLElement>('[data-food-desktop-icons]');
    const desktopLayoutLabel=root.querySelector<HTMLElement>('[data-food-layout-label]');
    const settingsDialog=root.querySelector<HTMLDialogElement>('[data-food-settings-dialog]');
    const helpDialog=root.querySelector<HTMLDialogElement>('[data-food-help-dialog]');
    const themeSelect=root.querySelector<HTMLSelectElement>('[data-food-theme]');
    const iconLayoutSelect=root.querySelector<HTMLSelectElement>('[data-food-icon-layout]');
    const preferencesStatus=root.querySelector<HTMLElement>('[data-food-prefs-status]');
    const backupFileInput=root.querySelector<HTMLInputElement>('[data-food-import-file]');
    const backupRestoreButton=root.querySelector<HTMLButtonElement>('[data-food-import]');
    const backupStatus=root.querySelector<HTMLElement>('[data-food-import-status]');
    const baseItems=createFoodFoundryBaseItems();
    if(!status||!selection||!discoveries||!pantry||!market||!recipes||!recipeSearch||!trash||!recipeCount||!trashCount||!trashEmpty||!journal||!journalDiscoveries||!journalDishes||!journalItems||!journalXp||!shopping||!shoppingInput||!shoppingCount||!shoppingClear||!timerDisplay||!timerStatus||!timerMinutes||!marketBalance||!marketRate||!note||!count||!expedition||!expeditionPanel||!combineButton||!selectedOutput||!search||!customInput||!customStatus||!desktopShell||!desktopCanvas||!desktopIcons||!desktopLayoutLabel||!settingsDialog||!helpDialog||!themeSelect||!iconLayoutSelect||!preferencesStatus||!backupFileInput||!backupRestoreButton||!backupStatus){
      throw new Error('Food Foundry 2.1 preview is missing a required interface element.');
    }
    if(storage.ownerAppId!==FOOD_FOUNDRY_MANIFEST.storage.owner||storage.namespace!==FOOD_FOUNDRY_MANIFEST.storage.namespace||storage.schemaVersion!==FOOD_FOUNDRY_MANIFEST.storage.schemaVersion){
      throw new Error('Food Foundry storage owner or schema does not match its canonical manifest.');
    }
    let disposed=false,paused=false,readOnly=false,busy=false,preferencesReadOnly=false;
    let state=createFoodFoundryDiscoveryState(),cookbookRecord:StoredRecord|null=null,expeditionRecord:StoredRecord|null=null,preferencesRecord:StoredRecord|null=null,expeditionPayload:unknown=null,expeditionStore=FOOD_FOUNDRY_EXPEDITION_ENGINE.createStore(),preferencesPayload:unknown=null;
    let pendingBackupPlan:FoodFoundryBackupImportPlan|null=null;
    let preferences:FoodFoundryWorkspacePreferences={...DEFAULT_FOOD_FOUNDRY_PREFERENCES,iconLayout:{...DEFAULT_FOOD_FOUNDRY_PREFERENCES.iconLayout,positions:{},itemPositions:{}}};
    let preferencesWriteQueue=Promise.resolve();
    let pendingWorkspacePreferences:FoodFoundryWorkspacePreferences|null=null;
    let activeDesktopDrag:{id:string;pointerId:number;startX:number;startY:number;startPoint:{x:number;y:number};currentPoint:{x:number;y:number};rect:DOMRect;dragged:boolean}|null=null;
    let suppressDesktopClickId:string|null=null;
    let selected:string[]=[];
    let lastEconomyTick=Date.now(),economySeconds=0,timer=0;
    let kitchenTimerInterval=0,kitchenTimerRemaining=300,kitchenTimerEndsAt=0,kitchenTimerRunning=false;
    let queued=Promise.resolve();
    const setStatus=(message:string,tone:'good'|'bad'|'notice'='notice')=>{status.textContent=message;status.dataset.tone=tone;};
    const setPreferencesStatus=(message:string)=>{preferencesStatus.textContent=message;};
    const renderDesktopPreferences=()=>{
      root.dataset.foodTheme=preferences.theme;
      desktopShell.dataset.layoutMode=preferences.iconLayout.mode;
      themeSelect.value=preferences.theme;
      iconLayoutSelect.value=preferences.iconLayout.mode;
      desktopLayoutLabel.textContent=preferences.iconLayout.mode==='free'?'FREE PLACEMENT':'STRUCTURED LAYOUT';
      themeSelect.disabled=preferencesReadOnly;
      iconLayoutSelect.disabled=preferencesReadOnly;
      const reset=root.querySelector<HTMLButtonElement>('[data-food-reset-icons]');
      if(reset)reset.disabled=preferencesReadOnly;
      desktopIcons.querySelectorAll<HTMLButtonElement>('[data-food-desktop-icon]').forEach(icon=>{
        const id=icon.dataset.foodDesktopIcon||'';
        const point=preferences.iconLayout.positions[id]||DEFAULT_FOOD_ICON_POSITIONS[id];
        if(preferences.iconLayout.mode==='free'&&point){
          icon.style.setProperty('--food-x',point.x+'%');
          icon.style.setProperty('--food-y',point.y+'%');
        }else{
          icon.style.removeProperty('--food-x');
          icon.style.removeProperty('--food-y');
        }
      });
    };
    const saveWorkspacePreferences=(next:FoodFoundryWorkspacePreferences):Promise<boolean>=>{
      if(!preferencesReadOnly)pendingWorkspacePreferences=next;
      const operation=preferencesWriteQueue.then(async()=>{
        if(disposed||preferencesReadOnly)return false;
        if(!preferencesRecord||!isPlainRecord(preferencesRecord.payload)||
           preferencesRecord.payload.format!=='curioid-food-foundry-preferences'||preferencesRecord.payload.version!==1){
          preferencesReadOnly=true;
          setPreferencesStatus('Preferences cannot be verified. Your existing settings were left untouched.');
          renderDesktopPreferences();
          return false;
        }
        setPreferencesStatus('Saving workspace preferences...');
        const payload=asJson({...preferencesRecord.payload,preferences:next});
        try{
          const saved=await storage.compareAndPut('preferences',preferencesRecord.updatedAt,payload);
          if(!saved){
            const latest=await storage.getRecord('preferences').catch(()=>null);
            if(latest)preferencesRecord=latest;
            preferencesReadOnly=true;
            setPreferencesStatus('Preferences changed in another tab. The newer settings were preserved. Reload before editing them again.');
            renderDesktopPreferences();
            return false;
          }
          preferencesRecord=saved;preferencesPayload=saved.payload;preferences=next;
          if(pendingWorkspacePreferences===next)pendingWorkspacePreferences=null;
          renderDesktopPreferences();
          setPreferencesStatus('Workspace preferences saved separately from your Cookbook.');
          return true;
        }catch(error){
          if(pendingWorkspacePreferences===next)pendingWorkspacePreferences=null;
          setPreferencesStatus('Preferences could not be saved safely. '+errorMessage(error).slice(0,120));
          renderDesktopPreferences();
          return false;
        }
      });
      preferencesWriteQueue=operation.then(()=>undefined,()=>undefined);
      return operation;
    };
    const openFoodDialog=(dialog:HTMLDialogElement)=>{
      if(!dialog.open)dialog.showModal();
    };
    const getDesktopPosition=(id:string)=>preferences.iconLayout.positions[id]||DEFAULT_FOOD_ICON_POSITIONS[id]||{x:3,y:7};
    const setBusy=(value:boolean)=>{busy=value;root.inert=busy||readOnly;if(busy)root.setAttribute('aria-busy','true');else root.removeAttribute('aria-busy');};
    const setReadOnly=(message:string)=>{readOnly=true;root.inert=true;root.dataset.foodFoundryReadOnly='true';root.querySelectorAll('button,input').forEach(element=>(element as HTMLButtonElement).disabled=true);setStatus(message,'bad');};
    const payloadWithState=(next:FoodFoundryDiscoveryState):JsonValue=>{
      const current=cookbookRecord?.payload;
      if(!isPlainRecord(current))throw new Error('The Food Foundry Cookbook record is unavailable.');
      return asJson({...current,state:next});
    };
    const persistNext=(next:FoodFoundryDiscoveryState):Promise<boolean>=>{
      const operation=queued.then(async()=>{
        if(disposed||readOnly)return false;
        if(!cookbookRecord){setReadOnly('Food Foundry has no verified Cookbook record. Your original legacy saves were preserved.');return false;}
        setBusy(true);
        try{
          const saved=await storage.compareAndPut('cookbook',cookbookRecord.updatedAt,payloadWithState(next));
          if(!saved){
            const latest=await storage.getRecord('cookbook').catch(()=>null);
            setReadOnly('The Food Foundry Cookbook changed in another tab. The newer record was preserved. Export it or reload this preview before editing.');
            if(latest)cookbookRecord=latest;
            return false;
          }
          cookbookRecord=saved;state=next;render();setStatus('Cookbook saved on this device.','good');return true;
        }catch(error){
          setReadOnly('Food Foundry could not confirm its save. The previous stored record was not replaced. '+errorMessage(error).slice(0,140));
          return false;
        }finally{if(!disposed&&!readOnly){setBusy(false);render();}}
      });
      queued=operation.then(()=>undefined,()=>undefined);
      return operation;
    };
    const renderSelection=()=>{
      selection.replaceChildren();
      if(!selected.length){selection.textContent='Choose two different ingredients or discoveries.';}
      else{
        selected.forEach((id,index)=>{
          const item=getItem(state,id,baseItems);
          const chip=node('span','food-selected-chip',(index+1)+'. '+(item?.name||id));
          selection.append(chip);
        });
      }
      combineButton.disabled=selected.length!==2||selected[0]===selected[1]||busy||readOnly;
    };
    const renderDiscoveries=()=>{
      discoveries.replaceChildren();
      const items=state.known.map(id=>getItem(state,id,baseItems)).filter((item):item is FoodFoundryItem=>Boolean(item))
        .sort((a,b)=>a.name.localeCompare(b.name));
      count.textContent=String(items.length);
      if(!items.length){discoveries.append(node('p','food-empty','Your Cookbook is ready for its first discovery.'));return;}
      for(const item of items.slice(-120)){
        const button=node('button','food-item-button');
        button.type='button';button.dataset.foodSelect=item.id;button.setAttribute('aria-pressed',String(selected.includes(item.id)));
        const title=node('b','',item.name),kind=node('small','',item.kind==='experiment'?'OPEN EXPERIMENT':item.kind==='dish'?'RECIPE CONCEPT':item.kind.toUpperCase());
        const description=node('span','',item.summary);
        button.append(title,kind,description);discoveries.append(button);
      }
    };
    const renderPantry=()=>{
      pantry.replaceChildren();
      const query=search.value.trim().toLowerCase();
      const known=new Set(state.known);
      const extras=Object.values(state.items).filter(item=>item.kind==='ingredient'&&!baseItems[item.id]);
      const rows:FoodFoundryItem[]=[
        ...FOOD_FOUNDRY_INGREDIENTS.map(definition=>baseItems[definition.id]).filter((item):item is FoodFoundryItem=>item!==undefined&&item.kind==='ingredient'),
        ...extras,
      ].filter(item=>!query||`${item.name} ${item.family}`.toLowerCase().includes(query))
        .sort((a,b)=>{const order:Record<string,number>={bacon:0,apple:1};return (order[a.id]??2)-(order[b.id]??2)||a.name.localeCompare(b.name);});
      const cost=foodFoundryPantryUnlockCost(state);
      for(const item of rows){
        const article=node('article',`food-pantry-item${known.has(item.id)?' is-known':''}`);
        const title=node('b','',item.name),family=node('small','',item.family.toUpperCase());
        article.append(title,family);
        if(known.has(item.id)){
          const choose=node('button','food-small-button',selected.includes(item.id)?'SELECTED':'USE IN LAB');
          choose.type='button';choose.dataset.foodSelect=item.id;choose.setAttribute('aria-pressed',String(selected.includes(item.id)));article.append(choose);
        }else{
          const unlock=node('button','food-small-button', 'UNLOCK · '+formatFlavor(cost)+' FLAVOR');
          unlock.type='button';unlock.dataset.foodUnlock=item.id;unlock.disabled=state.game!.flavor<cost||busy||readOnly;article.append(unlock);
        }
        pantry.append(article);
      }
      const unlocked=state.known.filter(id=>baseItems[id]?.kind==='ingredient').length;
      const footer=node('p','food-pantry-count',unlocked+' UNLOCKED / '+FOOD_FOUNDRY_INGREDIENTS.filter(item=>item.family!=='process').length+' AVAILABLE');
      pantry.append(footer);
    };
    const readTrashBatches=():FoodFoundryTrashBatch[]=>state.trash??[];
    const renderRecipes=()=>{
      recipes.replaceChildren();
      const allEntries=state.known.map(id=>getItem(state,id,baseItems))
        .filter((item):item is FoodFoundryItem=>Boolean(item&&Array.isArray(item.recipeInputs)&&item.recipeInputs.length>=2))
        .sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
      const query=recipeSearch.value.trim().toLowerCase();
      const entries=query?allEntries.filter(item=>{
        const ingredients=item.recipeInputs!.map(id=>getItem(state,id,baseItems)?.name||id).join(' ');
        return [item.name,item.summary,item.method||'',item.family,item.kind,ingredients].join(' ').toLowerCase().includes(query);
      }):allEntries;
      recipeCount.textContent=query?entries.length+' / '+allEntries.length+' MATCHES':allEntries.length+' DISCOVERIES';
      if(!entries.length){
        recipes.append(node('p','food-empty',query?'No saved discoveries match "'+query+'".':'No saved recipe discoveries yet. Combine two items in the Discovery Lab to start your library.'));
        return;
      }
      for(const item of entries.slice(0,100)){
        const article=node('article','food-recipe-entry');
        const heading=node('div','food-recipe-heading');
        const title=node('b','',item.name);
        const kind=node('small','',item.kind==='experiment'?'UNVERIFIED EXPERIMENT':item.kind==='dish'?'RECIPE CONCEPT':'PREPARED COMPONENT');
        heading.append(title,kind);
        const summary=node('p','food-recipe-copy',item.summary||'A saved Food Foundry discovery.');
        const inputs=node('p','food-recipe-inputs','Made from '+item.recipeInputs!.map(id=>getItem(state,id,baseItems)?.name||id).join(' + '));
        article.append(heading,summary,inputs);
        if(item.method){
          const details=node('details','food-recipe-details');
          details.append(node('summary','','Method / idea'),node('p','food-recipe-copy',item.method));
          article.append(details);
        }
        const actions=node('div','food-recipe-actions');
        const use=node('button','food-small-button','Use in Discovery Lab');
        use.type='button';use.dataset.foodSelect=item.id;use.setAttribute('aria-label','Select '+item.name+' in Discovery Lab');
        const remove=node('button','food-small-button','Move to Trash');
        remove.type='button';remove.dataset.foodTrashItem=item.id;remove.setAttribute('aria-label','Move '+item.name+' to Trash');
        actions.append(use,remove);article.append(actions);recipes.append(article);
      }
    };
    const renderTrash=()=>{
      trash.replaceChildren();
      const batches=readTrashBatches().sort((a,b)=>Number(b.removedAt||0)-Number(a.removedAt||0));
      const total=batches.reduce((sum,batch)=>sum+(Array.isArray(batch.items)?batch.items.length:0),0);
      trashCount.textContent=String(total);
      trashEmpty.disabled=total===0||busy||readOnly;
      if(!batches.length){trash.append(node('p','food-empty','Trash is empty. Removed items will appear here and can be restored.'));return;}
      for(const batch of batches){
        const id=typeof batch.id==='string'?batch.id:'';
        const records=batch.items;
        const firstRecord=records[0];
        const article=node('article','food-trash-batch');
        const heading=node('div','food-trash-heading');
        const title=node('b','',records.length===1&&firstRecord?firstRecord.item.name:records.length+' removed items');
        const date=node('small','',Number.isFinite(batch.removedAt)?new Date(batch.removedAt).toLocaleString():'Saved deletion batch');
        heading.append(title,date);article.append(heading);
        const list=node('ul','food-trash-items');
        for(const record of records)list.append(node('li','',record.item.name||record.id||'Saved item'));
        article.append(list);
        const actions=node('div','food-trash-actions');
        const restore=node('button','food-small-button','Restore batch');restore.type='button';restore.dataset.foodTrashRestore=id;
        const remove=node('button','food-small-button','Delete permanently');remove.type='button';remove.dataset.foodTrashDelete=id;
        actions.append(restore,remove);article.append(actions);trash.append(article);
      }
    };
    const moveItemToTrash=async(id:string)=>{
      const rootItem=getItem(state,id,baseItems);
      if(!rootItem||!state.known.includes(id)){setStatus('That item is no longer in your active Cookbook.');return;}
      const remove=new Set<string>([id]);let changed=true;
      while(changed){
        changed=false;
        for(const [candidate,item] of Object.entries(state.items)){
          if(remove.has(candidate)||baseItems[candidate])continue;
          if(Array.isArray(item.recipeInputs)&&item.recipeInputs.some(input=>remove.has(input))){remove.add(candidate);changed=true;}
        }
      }
      const batches=readTrashBatches();
      const records=[...remove].map(key=>{
        const item=getItem(state,key,baseItems);
        if(!item)throw new Error('A dependent discovery disappeared before it could be archived.');
        return{id:key,item:{...item},known:state.known.includes(key),custom:(state.custom||[]).includes(key),pinned:(state.pinned||[]).includes(key),workspace:(state.workspace||[]).includes(key),base:Boolean(baseItems[key])};
      });
      const total=batches.reduce((sum,batch)=>sum+(Array.isArray(batch.items)?batch.items.length:0),0);
      if(batches.length>=100||total+records.length>1500){setStatus('Trash is full. Restore or permanently delete an older batch before removing more items.','bad');return;}
      const batch={id:'trash-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),removedAt:Date.now(),items:records,
        pairs:Object.entries(state.pairs).filter(([pair,result])=>remove.has(result)||pair.split('::').some(key=>remove.has(key))),
        log:state.log.filter(entry=>remove.has(String(entry.a||''))||remove.has(String(entry.b||''))||remove.has(String(entry.result||'')))};
      const next:FoodFoundryDiscoveryState={
        ...state,
        items:Object.fromEntries(Object.entries(state.items).filter(([key])=>!remove.has(key))),
        known:state.known.filter(key=>!remove.has(key)),
        custom:(state.custom||[]).filter(key=>!remove.has(key)),
        pinned:(state.pinned||[]).filter(key=>!remove.has(key)),
        workspace:(state.workspace||[]).filter(key=>!remove.has(key)),
        pairs:Object.fromEntries(Object.entries(state.pairs).filter(([pair,result])=>!remove.has(result)&&!pair.split('::').some(key=>remove.has(key)))),
        log:state.log.filter(entry=>!remove.has(String(entry.a||''))&&!remove.has(String(entry.b||''))&&!remove.has(String(entry.result||''))),
        trash:[...batches,batch],
      };
      if(await persistNext(next)){
        selected=selected.filter(key=>!remove.has(key));
        setStatus('Moved '+rootItem.name+(remove.size>1?' and '+(remove.size-1)+' dependent discoveries':'')+' to Trash. Restore the batch any time.','good');
      }
    };
    const restoreTrashBatch=async(batchId:string)=>{
      const batches=readTrashBatches(),batch=batches.find(item=>item.id===batchId);
      if(!batch)return;
      const next:FoodFoundryDiscoveryState={...state,items:{...state.items},known:[...state.known],custom:[...(state.custom||[])],pinned:[...(state.pinned||[])],workspace:[...(state.workspace||[])],pairs:{...state.pairs},log:[...state.log],trash:batches.filter(item=>item.id!==batchId)};
      let restored=0,skipped=0;
      for(const value of (Array.isArray(batch.items)?batch.items:[])){
        if(!isPlainRecord(value)||typeof value.id!=='string'||!isPlainRecord(value.item))continue;
        const id=value.id,base=value.base===true;
        if(next.known.includes(id)||(!base&&next.items[id])){skipped++;continue;}
        if(base&&!baseItems[id]){skipped++;continue;}
        if(!base)next.items[id]=value.item as unknown as FoodFoundryItem;
        if(value.known===true&&!next.known.includes(id))next.known.push(id);
        if(value.custom===true&&!next.custom!.includes(id))next.custom!.push(id);
        if(value.pinned===true&&!next.pinned!.includes(id))next.pinned!.push(id);
        if(value.workspace===true&&!next.workspace!.includes(id))next.workspace!.push(id);
        restored++;
      }
      const active=new Set(next.known);
      for(const pair of (Array.isArray(batch.pairs)?batch.pairs:[])){
        if(!Array.isArray(pair)||typeof pair[0]!=='string'||typeof pair[1]!=='string')continue;
        const ids=pair[0].split('::');
        if(ids.length===2&&ids.every(id=>active.has(id))&&active.has(pair[1])&&!Object.prototype.hasOwnProperty.call(next.pairs,pair[0]))next.pairs[pair[0]]=pair[1];
      }
      for(const entry of (Array.isArray(batch.log)?batch.log:[])){
        if(!isPlainRecord(entry)||typeof entry.a!=='string'||typeof entry.b!=='string'||typeof entry.result!=='string')continue;
        if(next.log.length<250&&!next.log.some(item=>item.at===entry.at&&item.a===entry.a&&item.b===entry.b&&item.result===entry.result))next.log.push(entry);
      }
      if(await persistNext(next))setStatus('Restored '+restored+' item'+(restored===1?'':'s')+' from Trash'+(skipped?'; '+skipped+' existing item'+(skipped===1?' was':'s were')+' left unchanged':'')+'.','good');
    };
    const deleteTrashBatch=async(batchId:string)=>{
      const batch=readTrashBatches().find(item=>item.id===batchId);
      if(!batch)return;
      const count=Array.isArray(batch.items)?batch.items.length:0;
      if(!window.confirm('Permanently delete '+count+' trashed item'+(count===1?'':'s')+'? This cannot be undone.'))return;
      const next:FoodFoundryDiscoveryState={...state,trash:readTrashBatches().filter(item=>item.id!==batchId)};
      if(await persistNext(next))setStatus('Trash batch permanently deleted.','good');
    };
    const emptyTrash=async()=>{
      const count=readTrashBatches().reduce((sum,batch)=>sum+(Array.isArray(batch.items)?batch.items.length:0),0);
      if(!count){setStatus('Trash is already empty.');return;}
      if(!window.confirm('Permanently delete all '+count+' trashed item'+(count===1?'':'s')+'? This cannot be undone.'))return;
      const next:FoodFoundryDiscoveryState={...state,trash:[]};
      if(await persistNext(next))setStatus('Trash emptied. '+count+' recoverable item'+(count===1?' was':'s were')+' permanently removed.','good');
    };
    const readShoppingItems=():FoodFoundryShoppingItem[]=>{
      const raw=Array.isArray(state.shopping)?state.shopping:[];
      return raw.filter(isPlainRecord).filter(item=>typeof item.text==='string').slice(0,500).map((item,index)=>({
        id:typeof item.id==='string'&&item.id.trim()?item.id.slice(0,128):'legacy-shopping-'+index,
        text:String(item.text).slice(0,1000),done:item.done===true,
      }));
    };
    const renderJournal=()=>{
      const known=state.known.map(id=>getItem(state,id,baseItems)).filter((item):item is FoodFoundryItem=>item!==null);
      journalDiscoveries.textContent=String(Object.keys(state.pairs).length);
      journalDishes.textContent=String(known.filter(item=>item.kind==='dish').length);
      journalItems.textContent=String(known.filter(item=>item.kind==='ingredient').length);
      journalXp.textContent=String(Math.max(0,Math.floor(Number(state.xp)||0)));
      journal.replaceChildren();
      const entries=state.log.filter(isPlainRecord).slice(-30).reverse();
      if(!entries.length){journal.append(node('p','food-empty','No discoveries recorded yet. Your first combination will start the Journal.'));return;}
      for(const entry of entries){
        const resultId=String(entry.result||''),firstId=String(entry.a||''),secondId=String(entry.b||'');
        const result=getItem(state,resultId,baseItems),first=getItem(state,firstId,baseItems),second=getItem(state,secondId,baseItems);
        const row=node('article','food-journal-entry'),heading=node('div','food-journal-heading');
        heading.append(node('b','',result?.name||resultId||'Saved discovery'));
        heading.append(node('small','',result?.kind==='experiment'?'UNVERIFIED EXPERIMENT':result?.kind==='dish'?'RECIPE CONCEPT':'DISCOVERY'));
        const inputs=node('p','food-journal-inputs',(first?.name||firstId)+' + '+(second?.name||secondId));
        const timestamp=Number(entry.at);
        const date=node('time','food-journal-date',Number.isFinite(timestamp)&&timestamp>0?new Date(timestamp).toLocaleString():'Saved activity');
        row.append(heading,inputs,date);journal.append(row);
      }
    };
    const renderShopping=()=>{
      const items=readShoppingItems();shopping.replaceChildren();
      const remaining=items.filter(item=>!item.done).length;
      shoppingCount.textContent=remaining+' TO BUY / '+items.length+' TOTAL';
      shoppingClear.disabled=!items.some(item=>item.done)||busy||readOnly;
      if(!items.length){shopping.append(node('p','food-empty','Your Shopping List is empty. Add ingredients or anything else you want to remember.'));return;}
      for(const item of items){
        const row=node('div','food-shopping-row'+(item.done?' is-done':''));
        const label=node('label','food-shopping-label'),checkbox=node('input');
        checkbox.type='checkbox';checkbox.checked=item.done;checkbox.dataset.foodShoppingToggle=item.id;
        checkbox.setAttribute('aria-label',(item.done?'Mark as not bought: ':'Mark as bought: ')+item.text);
        label.append(checkbox,node('span','',item.text));
        const remove=node('button','food-small-button','Remove');remove.type='button';remove.dataset.foodShoppingRemove=item.id;
        remove.setAttribute('aria-label','Remove '+item.text+' from Shopping List');
        row.append(label,remove);shopping.append(row);
      }
    };
    const timerFormat=(seconds:number)=>{
      const value=Math.max(0,Math.ceil(seconds));
      return String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
    };
    const stopKitchenTimer=()=>{if(kitchenTimerInterval){window.clearInterval(kitchenTimerInterval);kitchenTimerInterval=0;}};
    const updateKitchenTimer=()=>{
      if(kitchenTimerRunning){
        kitchenTimerRemaining=Math.max(0,Math.ceil((kitchenTimerEndsAt-Date.now())/1000));
        if(kitchenTimerRemaining===0){kitchenTimerRunning=false;stopKitchenTimer();timerStatus.textContent='Time is up. Your kitchen timer has finished.';}
      }
      timerDisplay.textContent=timerFormat(kitchenTimerRemaining);
    };
    const renderTimer=()=>updateKitchenTimer();
    const setKitchenTimerMinutes=()=>{
      const minutes=Math.max(1,Math.min(180,Math.floor(Number(timerMinutes.value)||5)));
      timerMinutes.value=String(minutes);
      if(!kitchenTimerRunning){kitchenTimerRemaining=minutes*60;timerStatus.textContent='Timer ready.';updateKitchenTimer();}
    };
    const startKitchenTimer=()=>{
      if(kitchenTimerRunning)return;
      if(kitchenTimerRemaining<=0)setKitchenTimerMinutes();
      kitchenTimerEndsAt=Date.now()+kitchenTimerRemaining*1000;kitchenTimerRunning=true;timerStatus.textContent='Timer running.';
      if(!kitchenTimerInterval)kitchenTimerInterval=window.setInterval(updateKitchenTimer,250);
      updateKitchenTimer();
    };
    const pauseKitchenTimer=()=>{
      if(!kitchenTimerRunning)return;
      kitchenTimerRemaining=Math.max(0,Math.ceil((kitchenTimerEndsAt-Date.now())/1000));
      kitchenTimerRunning=false;stopKitchenTimer();
      timerStatus.textContent=kitchenTimerRemaining===0?'Time is up. Your kitchen timer has finished.':'Timer paused.';
      updateKitchenTimer();
    };
    const resetKitchenTimer=()=>{
      kitchenTimerRunning=false;stopKitchenTimer();
      kitchenTimerRemaining=Math.max(1,Math.min(180,Math.floor(Number(timerMinutes.value)||5)))*60;
      timerStatus.textContent='Timer reset.';updateKitchenTimer();
    };
    const findTrashedExpeditionIds=(workspace:FoodFoundryDiscoveryState):Set<string>=>{
      const ids=new Set<string>();
      for(const batch of workspace.trash??[])for(const entry of batch.items)ids.add(entry.id);
      return ids;
    };
    const reconcileExpeditionRewards=(workspace:FoodFoundryDiscoveryState,store:FoodFoundryExpeditionStore)=>{
      const nextState:FoodFoundryDiscoveryState={...workspace,items:{...workspace.items},known:[...workspace.known],log:[...workspace.log]};
      const rewardLedger=store.rewardLedger.map(reward=>({...reward}));
      const trashed=findTrashedExpeditionIds(workspace);
      const pending:Array<{index:number;reward:typeof rewardLedger[number];ingredients:Array<{id:string;name:string;family:string}>}>=[];
      let added=0;
      for(let index=0;index<rewardLedger.length;index++){
        const reward=rewardLedger[index];
        if(!reward)continue;
        if(reward.cookbookAdded===true)continue;
        if(!reward.key||!reward.itemId||!Array.isArray(reward.ingredientIds)||reward.ingredientIds.length<2||reward.ingredientIds.length>3)
          throw new Error('An Expedition Cookbook reward is malformed.');
        if(trashed.has(reward.itemId)){reward.cookbookAdded=true;continue;}
        const existing=nextState.items[reward.itemId]||baseItems[reward.itemId]||null;
        if(existing){
          if(existing.origin!=='food-foundry-expedition'||existing.id!==reward.itemId)
            throw new Error('An Expedition reward ID conflicts with an existing Cookbook item. Existing data was preserved.');
          reward.cookbookAdded=true;continue;
        }
        const ingredients=reward.ingredientIds.map((id,position)=>{
          const snapshot=reward.ingredients[position];
          const fallback=getItem(workspace,id,baseItems);
          const item=snapshot&&snapshot.id===id
            ?{id,name:snapshot.name||id,family:snapshot.family||'pantry'}
            :fallback?{id,name:fallback.name,family:fallback.family}:{id,name:id,family:'pantry'};
          if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(item.id)||!item.name||!item.family)throw new Error('An Expedition reward contains an invalid ingredient snapshot.');
          return item;
        });
        pending.push({index,reward,ingredients});
      }
      if(nextState.known.length+pending.length>1500||Object.keys(nextState.items).length+pending.length>1500)
        throw new Error('The Cookbook does not have enough room for every served Expedition dish. Export a backup and clear space before this run can be finalized.');
      for(const entry of pending){
        const {reward,ingredients,index}=entry;
        const id=reward.itemId,ingredientNames=ingredients.map(item=>item.name),day=Number(reward.orderId.slice(-2));
        const firstIngredient=ingredients[0],secondIngredient=ingredients[1];
        if(!firstIngredient||!secondIngredient)throw new Error('An Expedition dish needs at least two verified ingredient snapshots.');
        const item:FoodFoundryItem={
          id,name:reward.name||'Expedition Dish',family:'dish',kind:'dish',
          summary:'A permanent Cookbook discovery earned on Service '+day+' of a Food Foundry Expedition. Ingredients: '+ingredientNames.join(', ')+'. This is a virtual game result, not a tested recipe.',
          method:'Expedition menu concept only. This entry is not a tested recipe or cooking instruction. Use reliable recipes, check allergens and follow food-safety guidance before preparing real food.',
          recipeInputs:ingredients.map(entry=>entry.id).slice(0,8),sourceIngredients:ingredients.map(entry=>entry.id).slice(0,30),
          depth:1,rarity:'uncommon',origin:'food-foundry-expedition',createdAt:reward.createdAt||Date.now(),
        };
        item.flavorProfile=foodFoundryFlavorProfile(nextState,item);
        const rewardEntry=rewardLedger[index];
        if(!rewardEntry)throw new Error('An Expedition reward ledger entry disappeared during reconciliation.');
        nextState.items[id]=item;nextState.known.push(id);rewardEntry.cookbookAdded=true;
        const xpGain=10;nextState.xp=Math.max(0,Number(nextState.xp)||0)+xpGain;
        nextState.log.push({a:firstIngredient.id,b:secondIngredient.id,result:id,at:reward.createdAt||Date.now(),xp:xpGain,baseXp:xpGain,dailyBonus:0,flavor:0,rarity:'uncommon',expeditionRewardKey:reward.key});
        added++;
      }
      if(added){nextState.known=[...new Set(nextState.known)];nextState.log=nextState.log.slice(-250);}
      return {state:nextState,store:{...store,rewardLedger},added};
    };
    const persistExpeditionRecord=async(nextStore:FoodFoundryExpeditionStore):Promise<boolean>=>{
      if(!expeditionRecord||!isPlainRecord(expeditionRecord.payload))throw new Error('The separate Expedition save record is unavailable.');
      const current=expeditionRecord.payload;
      const saved=await storage.compareAndPut('expedition',expeditionRecord.updatedAt,asJson({...current,store:nextStore}));
      if(!saved){
        const latest=await storage.getRecord('expedition').catch(()=>null);
        if(latest)expeditionRecord=latest;
        setReadOnly('The Expedition record changed in another tab. The newer run and reward ledger were preserved.');
        return false;
      }
      expeditionRecord=saved;expeditionPayload=saved.payload;expeditionStore=nextStore;return true;
    };
    const hasExpeditionRewardCapacity=()=>state.known.length+6<=1500&&Object.keys(state.items).length+6<=1500;
    const saveExpeditionState=async(nextStore:FoodFoundryExpeditionStore,message:string):Promise<boolean>=>{
      if(readOnly||disposed)return false;
      setBusy(true);
      try{
        const reconciled=reconcileExpeditionRewards(state,nextStore);
        if(reconciled.added>0){if(!await persistNext(reconciled.state))return false;setBusy(true);}
        if(!await persistExpeditionRecord(reconciled.store))return false;
        render();setStatus(reconciled.added?message+' '+reconciled.added+' permanent Cookbook dish'+(reconciled.added===1?' was':'es were')+' added.':message,'good');
        return true;
      }catch(error){
        setReadOnly('Expedition progress could not be saved safely. Existing Cookbook and run records were preserved. '+errorMessage(error).slice(0,160));
        return false;
      }finally{if(!disposed&&!readOnly){setBusy(false);render();}}
    };
    const renderMarket=()=>{
      const game=state.game!;
      marketBalance.textContent=formatFlavor(game.flavor)+' Flavor';
      const rate=foodFoundryFlavorRate(state);marketRate.textContent='+'+formatFlavor(rate)+'/s';
      note.textContent=game.note.complete?'Complete · '+game.note.families.join(' + '):game.note.families.join(' + ')+' · no deadline';
      market.replaceChildren();
      for(const rule of FOOD_FOUNDRY_KITCHEN_RULES){
        const row=node('article','food-market-rule'),heading=node('b','',rule.name),copy=node('p','',rule.description);
        const bought=game.ownedRules.includes(rule.id),equipped=game.equippedRules.includes(rule.id);
        const action=node('button','food-small-button',bought?(equipped?'UNEQUIP':'EQUIP'):'BUY · '+formatFlavor(rule.cost));
        action.type='button';
        if(!bought){action.dataset.foodMarketBuy=rule.id;action.disabled=game.flavor<rule.cost||busy||readOnly;}
        else if(equipped){action.dataset.foodMarketUnequip=rule.id;}
        else{action.dataset.foodMarketEquip=rule.id;action.disabled=game.equippedRules.length>=game.slots||busy||readOnly;}
        row.append(heading,copy,action);market.append(row);
      }
      const slots=node('p','food-market-slots','Rule slots '+game.equippedRules.length+'/'+game.slots+' · NEXT SLOT '+formatFlavor([0,0,280,1200,4200][game.slots]||0));
      market.append(slots);
    };
    const renderExpedition=()=>{
      expeditionPanel.replaceChildren();
      const store=expeditionStore,run=store.activeRun;
      if(!run){
        if(store.lastResult){
          const result=store.lastResult;
          expedition.textContent='Last Expedition: '+result.status.toUpperCase()+' · '+result.plates+' dishes served · '+result.score+' score. Served Cookbook rewards remain permanent.';
        }else expedition.textContent='Six seeded services. Prepare every required ingredient and serve each order to build permanent Cookbook discoveries.';
        const seedLabel=node('label','food-expedition-label','Optional run seed');
        const seedInput=node('input');seedInput.type='text';seedInput.maxLength=64;seedInput.autocomplete='off';seedInput.placeholder='Leave blank for a new run';seedInput.setAttribute('aria-label','Optional Expedition seed');seedInput.dataset.foodExpeditionSeed='';
        seedLabel.append(seedInput);expeditionPanel.append(seedLabel);
        const start=node('button','foundry-primary','Start six-service Expedition');start.type='button';start.dataset.foodExpeditionStart='';start.disabled=!hasExpeditionRewardCapacity()||busy||readOnly;expeditionPanel.append(start);
        const ingredientCount=state.known.map(id=>getItem(state,id,baseItems)).filter((item):item is FoodFoundryItem=>item!==null&&item.kind==='ingredient').length;
        expeditionPanel.append(node('p','foundry-help',ingredientCount+' known ingredients available. This run uses temporary Service Coins and never spends permanent Kitchen Market Flavor.'));
        if(store.lastResult)expeditionPanel.append(node('p','foundry-help',store.lifetime.runsCompleted+' completed · '+store.lifetime.runsFailed+' failed · '+store.lifetime.runsAbandoned+' abandoned'));
        return;
      }
      const order=FOOD_FOUNDRY_EXPEDITION_ENGINE.currentOrder(store);
      if(!order){expeditionPanel.append(node('p','food-empty','The active run has no valid order. Existing saved data is preserved.'));return;}
      const hero=node('div','food-expedition-order');
      hero.append(node('small','foundry-eyebrow','SERVICE '+run.day+' OF 6'),node('h3','',order.title),node('p','',order.event.name+' · '+order.event.description));
      expeditionPanel.append(hero);
      const stats=node('div','food-expedition-stats');
      for(const [label,value] of [['ACTIONS',run.actionsRemaining+'/'+run.actionsMax],['ENERGY',run.energy+'/'+run.energyMax],['MORALE',run.morale+'/3'],['SERVICE COINS',String(run.coins)],['REPUTATION',String(run.reputation)],['SCORE',String(run.score)]] as Array<[string,string]>){
        const stat=node('div','',value);stat.append(node('small','',label));stats.append(stat);
      }
      expeditionPanel.append(stats);
      const required=node('div','food-expedition-required');
      required.append(node('h3','','Today’s ingredients'),node('p','foundry-help','Collect each requested item, prepare it, then serve the order.'));
      let missing=0;
      for(const id of order.required){
        const item=run.ingredientCatalog.find(entry=>entry.id===id);
        if(!item)continue;
        const prepared=run.prepared[id]===true,stock=Number(run.stock[id]||0);
        const row=node('article','food-expedition-ingredient');
        row.append(node('b','',item.name),node('small','',prepared?'PREPARED':stock>0?'IN PANTRY':'NEEDS COLLECTING'));
        if(!prepared){
          missing++;
          const action=stock>0?'prepare':'source',button=node('button','foundry-secondary',stock>0?'Prepare '+item.name:'Collect '+item.name);
          button.type='button';button.dataset.foodExpeditionAction=action;button.dataset.foodIngredientId=id;button.disabled=run.actionsRemaining<1||(action==='prepare'&&run.energy<1)||busy||readOnly;row.append(button);
        }
        required.append(row);
      }
      expeditionPanel.append(required);
      const controls=node('div','food-expedition-controls');
      const cook=node('button','foundry-primary','Cook and serve order');cook.type='button';cook.dataset.foodExpeditionAction='cook';cook.disabled=missing>0||run.energy<1||run.actionsRemaining<1||busy||readOnly;controls.append(cook);
      const rest=node('button','foundry-secondary','Rest · +1 energy');rest.type='button';rest.dataset.foodExpeditionAction='rest';rest.disabled=run.energy>=run.energyMax||run.actionsRemaining<1||busy||readOnly;controls.append(rest);
      const skip=node('button','foundry-secondary','Skip service');skip.type='button';skip.dataset.foodExpeditionAction='skip';skip.disabled=run.actionsRemaining<1||busy||readOnly;controls.append(skip);
      expeditionPanel.append(controls);
      if(run.lastAction)expeditionPanel.append(node('p','foundry-help',run.lastAction.message));
      const upgrades=node('div','food-expedition-upgrades');
      upgrades.append(node('h3','','Run upgrades'),node('p','foundry-help','Temporary upgrades use Service Coins only.'));
      for(const [id,upgrade] of Object.entries(FOOD_FOUNDRY_EXPEDITION_ENGINE.upgrades) as Array<[FoodFoundryExpeditionUpgradeId,{cost:number;label:string;description:string}]>){
        const card=node('article','food-expedition-ingredient');card.append(node('b','',upgrade.label),node('small','',upgrade.description));
        const bought=run.upgrades[id]===true,button=node('button','foundry-secondary',bought?'Equipped':'Buy · '+upgrade.cost+' coins');
        button.type='button';button.dataset.foodExpeditionUpgrade=id;button.disabled=bought||run.coins<upgrade.cost||busy||readOnly;card.append(button);upgrades.append(card);
      }
      expeditionPanel.append(upgrades);
      const abandon=node('button','foundry-secondary','Abandon Expedition');abandon.type='button';abandon.dataset.foodExpeditionAbandon='';abandon.disabled=busy||readOnly;expeditionPanel.append(abandon);
    };
    const onDesktopPointerDown=(event:PointerEvent)=>{
      if(preferencesReadOnly||preferences.iconLayout.mode!=='free'||event.button!==0||window.matchMedia('(max-width:700px)').matches)return;
      const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-food-desktop-icon]'):null;
      const id=button?.dataset.foodDesktopIcon;
      if(!button||!id)return;
      const point=getDesktopPosition(id),rect=desktopCanvas.getBoundingClientRect();
      activeDesktopDrag={id,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startPoint:{...point},currentPoint:{...point},rect,dragged:false};
      button.classList.add('is-moving');
      try{button.setPointerCapture(event.pointerId);}catch{}
    };
    const onDesktopPointerMove=(event:PointerEvent)=>{
      const drag=activeDesktopDrag;
      if(!drag||event.pointerId!==drag.pointerId)return;
      const deltaX=event.clientX-drag.startX,deltaY=event.clientY-drag.startY;
      if(!drag.dragged&&Math.hypot(deltaX,deltaY)<5)return;
      drag.dragged=true;
      drag.currentPoint={
        x:Math.max(0,Math.min(84,drag.startPoint.x+deltaX/Math.max(1,drag.rect.width)*100)),
        y:Math.max(0,Math.min(72,drag.startPoint.y+deltaY/Math.max(1,drag.rect.height)*100)),
      };
      const button=desktopIcons.querySelector<HTMLButtonElement>('[data-food-desktop-icon="'+drag.id+'"]');
      if(button){
        button.style.setProperty('--food-x',drag.currentPoint.x+'%');
        button.style.setProperty('--food-y',drag.currentPoint.y+'%');
      }
    };
    const onDesktopPointerEnd=(event:PointerEvent)=>{
      const drag=activeDesktopDrag;
      if(!drag||event.pointerId!==drag.pointerId)return;
      activeDesktopDrag=null;
      desktopIcons.querySelector<HTMLButtonElement>('[data-food-desktop-icon="'+drag.id+'"]')?.classList.remove('is-moving');
      if(!drag.dragged)return;
      suppressDesktopClickId=drag.id;
      const base=pendingWorkspacePreferences||preferences;
      const next:FoodFoundryWorkspacePreferences={
        ...base,
        iconLayout:{...base.iconLayout,mode:'free',positions:{...base.iconLayout.positions,[drag.id]:drag.currentPoint}},
      };
      void saveWorkspacePreferences(next).then(saved=>{if(!saved)renderDesktopPreferences();});
    };
    const onDesktopKeyDown=(event:KeyboardEvent)=>{
      const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-food-desktop-icon]'):null;
      const id=button?.dataset.foodDesktopIcon;
      if(!button||!id||preferencesReadOnly)return;
      const delta=event.shiftKey?10:4;
      const point=getDesktopPosition(id);
      let nextPoint:{x:number;y:number}|null=null;
      if(event.key==='ArrowLeft')nextPoint={x:Math.max(0,point.x-delta),y:point.y};
      else if(event.key==='ArrowRight')nextPoint={x:Math.min(84,point.x+delta),y:point.y};
      else if(event.key==='ArrowUp')nextPoint={x:point.x,y:Math.max(0,point.y-delta)};
      else if(event.key==='ArrowDown')nextPoint={x:point.x,y:Math.min(72,point.y+delta)};
      if(!nextPoint)return;
      event.preventDefault();
      const base=pendingWorkspacePreferences||preferences;
      void saveWorkspacePreferences({
        ...base,
        iconLayout:{...base.iconLayout,mode:'free',positions:{...base.iconLayout.positions,[id]:nextPoint}},
      });
    };
    const onPreferencesChange=async(event:Event)=>{
      const target=event.target;
      if(target===backupFileInput){
        pendingBackupPlan=null;backupRestoreButton.disabled=true;
        const file=backupFileInput.files?.[0];
        if(!file){backupStatus.textContent='No recovery file selected.';return;}
        if(file.size>12*1024*1024){backupStatus.textContent='Recovery files must be 12 MB or smaller.';return;}
        try{
          const raw=await file.text();
          if(raw.length>12*1024*1024)throw new Error('This recovery file exceeds the 12 MB safety limit.');
          const parsed:unknown=JSON.parse(raw);
          pendingBackupPlan=prepareFoodFoundryBackupImport(parsed);
          backupRestoreButton.disabled=readOnly||busy;
          backupStatus.textContent='Validated recovery file. Select Restore selected backup to replace the current three Food Foundry records.';
        }catch(error){
          pendingBackupPlan=null;backupStatus.textContent=errorMessage(error).slice(0,260);
        }
        return;
      }
      if(!(target instanceof HTMLSelectElement))return;
      const base=pendingWorkspacePreferences||preferences;
      if(target===themeSelect){
        const theme=target.value as FoodFoundryTheme;
        if(!['aurora','solar','violet'].includes(theme)){renderDesktopPreferences();return;}
        void saveWorkspacePreferences({...base,theme});
      }else if(target===iconLayoutSelect){
        const mode=target.value;
        if(mode!=='free'&&mode!=='structured'){renderDesktopPreferences();return;}
        void saveWorkspacePreferences({...base,iconLayout:{...base.iconLayout,mode}});
      }
    };
    const render=()=>{
      renderDesktopPreferences();
      backupRestoreButton.disabled=!pendingBackupPlan||readOnly||busy;
      renderSelection();renderDiscoveries();renderPantry();renderRecipes();renderTrash();renderJournal();renderShopping();renderMarket();renderTimer();
      const result=selected.length===1&&selected[0]?getItem(state,selected[0],baseItems):null;
      if(result)selectedOutput.textContent=result.name+' selected. Choose another item to combine.';
      else if(!selected.length)selectedOutput.textContent='No recent result selected.';
      const run=expeditionStore.activeRun;
      expedition.textContent=run?'Service '+run.day+' of 6 is in progress. '+run.actionsRemaining+' actions remain today.':expeditionStore.completedRuns.length+' completed Expedition runs are saved separately.';
      renderExpedition();
      const customCount=state.custom?.length||0;
      customStatus.textContent=customCount+' custom ingredient'+(customCount===1?'':'s')+' in your Pantry.';
    };
    const doCombine=async()=>{
      const first=selected[0],second=selected[1];
      if(!first||!second)return;
      const result=combineFoodFoundryItems(state,first,second);
      if(!result.fresh){setStatus('You already discovered '+result.item.name+'. The saved Cookbook entry was kept.','notice');return;}
      if(await persistNext(result.state)){selected=[result.item.id];renderSelection();selectedOutput.textContent=result.item.name+' discovered. '+(result.item.kind==='experiment'?'This remains an unverified experiment.':'Added to your permanent Cookbook.');}
    };
    const doExport=async()=>{
      await queued;await preferencesWriteQueue;
      if(economySeconds>0)await flushEconomy();
      downloadJson({format:'curioid-food-foundry-workspace-export',version:1,exportedAt:new Date().toISOString(),cookbook:state,expedition:expeditionPayload,preferences:preferencesPayload},'food-foundry-2.1-recovery.json');
      setStatus('Your 2.1 Cookbook, Expedition and workspace settings recovery copy is ready. Original legacy save keys remain unchanged.','good');
    };
    const doImportBackup=async()=>{
      if(!pendingBackupPlan||readOnly||busy)return;
      if(!window.confirm('Restore this Food Foundry backup? It will replace the current Cookbook, Expedition and workspace preferences on this device. A recovery journal will protect the existing records.'))return;
      stopEconomy();
      try{
        await queued;await preferencesWriteQueue;
        if(economySeconds>0)await flushEconomy();
        setBusy(true);
        await recoverPendingFoodFoundryRestore(storage);
        const [oldCookbook,oldExpedition,oldPreferences,oldJournal]=await Promise.all([
          storage.getRecord('cookbook'),storage.getRecord('expedition'),storage.getRecord('preferences'),storage.getRecord('restore-journal'),
        ]);
        if(!oldCookbook||!oldExpedition||!oldPreferences)throw new Error('Food Foundry cannot restore because one of the three current records is missing.');
        const plan=pendingBackupPlan;
        const target={
          cookbook:plan.cookbook,
          expedition:plan.expedition,
          preferences:plan.preferences,
        };
        const preparedState=getPayloadState({payload:target.cookbook} as StoredRecord);
        const expeditionPayloadRecord=target.expedition as Record<string,unknown>;
        const preparedExpeditionStore=FOOD_FOUNDRY_EXPEDITION_ENGINE.normalizeStore(expeditionPayloadRecord.store);
        const preparedPreferences=readFoodFoundryWorkspacePreferences(target.preferences);
        if(!preparedPreferences)throw new Error('The selected recovery file contains workspace preferences that failed final validation.');
        const before={
          cookbook:{updatedAt:oldCookbook.updatedAt,payload:oldCookbook.payload},
          expedition:{updatedAt:oldExpedition.updatedAt,payload:oldExpedition.payload},
          preferences:{updatedAt:oldPreferences.updatedAt,payload:oldPreferences.payload},
        };
        const transactionId='restore-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
        const journal:FoodFoundryRestoreJournal={
          format:'curioid-food-foundry-restore-journal',version:1,transactionId,status:'pending',
          startedAt:new Date().toISOString(),before,
          targetHashes:{
            cookbook:foodFoundryPayloadFingerprint(target.cookbook),
            expedition:foodFoundryPayloadFingerprint(target.expedition),
            preferences:foodFoundryPayloadFingerprint(target.preferences),
          },
        };
        assertJsonValue(journal,'Food Foundry restore journal');
        const journalSaved=await storage.compareAndPut('restore-journal',oldJournal?.updatedAt??null,journal as unknown as JsonValue);
        if(!journalSaved)throw new Error('Another Food Foundry restore changed the journal. Reload before trying again.');
        try{
          const nextCookbook=await storage.compareAndPut('cookbook',oldCookbook.updatedAt,target.cookbook);
          if(!nextCookbook)throw new Error('The Cookbook changed in another tab. The newer record was preserved.');
          const nextExpedition=await storage.compareAndPut('expedition',oldExpedition.updatedAt,target.expedition);
          if(!nextExpedition)throw new Error('The Expedition changed in another tab. The newer record was preserved.');
          const nextPreferences=await storage.compareAndPut('preferences',oldPreferences.updatedAt,target.preferences);
          if(!nextPreferences)throw new Error('Workspace preferences changed in another tab. The newer record was preserved.');
          const journalCommitted=await storage.compareAndPut('restore-journal',journalSaved.updatedAt,{
            format:'curioid-food-foundry-restore-journal',version:1,transactionId,status:'committed',committedAt:new Date().toISOString(),
          });
          if(!journalCommitted)throw new Error('The restore journal could not be committed after the three records were saved.');
          cookbookRecord=nextCookbook;state=preparedState;
          expeditionRecord=nextExpedition;expeditionPayload=nextExpedition.payload;expeditionStore=preparedExpeditionStore;
          preferencesRecord=nextPreferences;preferencesPayload=nextPreferences.payload;
          preferences=preparedPreferences;preferencesReadOnly=false;pendingWorkspacePreferences=null;selected=[];
          pendingBackupPlan=null;backupFileInput.value='';backupRestoreButton.disabled=true;
          backupStatus.textContent='Backup restored successfully. Cookbook, Expedition and preferences now match the selected recovery file.';
          render();setStatus('Food Foundry backup restored. All three owner-scoped records were saved and the restore journal was committed.','good');
        }catch(error){
          try{
            await recoverPendingFoodFoundryRestore(storage);
          }catch(rollbackError){
            setReadOnly('Backup restore could not finish and automatic rollback needs attention. No legacy keys were changed. '+errorMessage(rollbackError).slice(0,160));
            throw new Error(errorMessage(error)+' Rollback also reported: '+errorMessage(rollbackError));
          }
          throw new Error('Backup restore was not applied. The previous Cookbook, Expedition and preferences were safely restored. '+errorMessage(error));
        }
      }catch(error){
        backupStatus.textContent=errorMessage(error).slice(0,260);
        setStatus('Food Foundry backup restore stopped safely. '+errorMessage(error).slice(0,180),'bad');
      }finally{
        if(!disposed){
          if(!readOnly)setBusy(false);
          render();
          if(!readOnly)startEconomy();
        }
      }
    };
    const onClick=async(event:Event)=>{
      const target=event.target instanceof Element?event.target:null;if(!target)return;
      const clickedDesktopIcon=target.closest<HTMLButtonElement>('[data-food-desktop-icon]');
      const clickedDesktopIconId=clickedDesktopIcon?.dataset.foodDesktopIcon||'';
      if(clickedDesktopIcon&&suppressDesktopClickId===clickedDesktopIconId){suppressDesktopClickId=null;return;}
      const closeDialog=target.closest<HTMLElement>('[data-food-close-dialog]');
      if(closeDialog?.dataset.foodCloseDialog==='settings'){settingsDialog.close();return;}
      if(closeDialog?.dataset.foodCloseDialog==='help'){helpDialog.close();return;}
      if(target.closest('[data-food-open-settings]')){openFoodDialog(settingsDialog);return;}
      if(target.closest('[data-food-open-help]')){openFoodDialog(helpDialog);return;}
      if(target.closest('[data-food-import]')){await doImportBackup();return;}
      if(target.closest('[data-food-reset-icons]')){
        const base=pendingWorkspacePreferences||preferences;
        await saveWorkspacePreferences({...base,iconLayout:{...base.iconLayout,mode:'structured',positions:{}}});
        return;
      }
      const desktopIcon=clickedDesktopIcon;
      if(desktopIcon){
        const destination=desktopIcon.dataset.foodDesktopTarget;
        if(destination){
          const panel=root.querySelector<HTMLElement>('#'+destination);
          if(panel){
            panel.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
            const heading=panel.querySelector<HTMLElement>('h2');
            if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
          }
        }
        return;
      }
      const shoppingToggle=target.closest<HTMLInputElement>('[data-food-shopping-toggle]');
      if(shoppingToggle?.dataset.foodShoppingToggle){
        const next=readShoppingItems().map(item=>item.id===shoppingToggle.dataset.foodShoppingToggle?{...item,done:shoppingToggle.checked}:item);
        if(await persistNext({...state,shopping:next}))setStatus('Shopping List updated.','good');
        return;
      }
      const shoppingRemove=target.closest<HTMLElement>('[data-food-shopping-remove]');
      if(shoppingRemove?.dataset.foodShoppingRemove){
        const next=readShoppingItems().filter(item=>item.id!==shoppingRemove.dataset.foodShoppingRemove);
        if(await persistNext({...state,shopping:next}))setStatus('Shopping List item removed.','good');
        return;
      }
      if(target.closest('[data-food-shopping-clear]')){
        const next=readShoppingItems().filter(item=>!item.done);
        if(await persistNext({...state,shopping:next}))setStatus('Bought items cleared from your Shopping List.','good');
        return;
      }
      const timerPreset=target.closest<HTMLElement>('[data-food-timer-preset]');
      if(timerPreset?.dataset.foodTimerPreset){
        kitchenTimerRunning=false;stopKitchenTimer();
        timerMinutes.value=String(Math.max(1,Math.min(180,Number(timerPreset.dataset.foodTimerPreset)||5)));
        kitchenTimerRemaining=Number(timerMinutes.value)*60;timerStatus.textContent='Timer ready.';updateKitchenTimer();return;
      }
      if(target.closest('[data-food-timer-start]')){startKitchenTimer();return;}
      if(target.closest('[data-food-timer-pause]')){pauseKitchenTimer();return;}
      if(target.closest('[data-food-timer-reset]')){resetKitchenTimer();return;}
      const restore=target.closest<HTMLElement>('[data-food-trash-restore]');
      if(restore?.dataset.foodTrashRestore){await restoreTrashBatch(restore.dataset.foodTrashRestore);return;}
      const removeBatch=target.closest<HTMLElement>('[data-food-trash-delete]');
      if(removeBatch?.dataset.foodTrashDelete){await deleteTrashBatch(removeBatch.dataset.foodTrashDelete);return;}
      if(target.closest('[data-food-trash-empty]')){await emptyTrash();return;}
      const removeItem=target.closest<HTMLElement>('[data-food-trash-item]');
      if(removeItem?.dataset.foodTrashItem){
        const item=getItem(state,removeItem.dataset.foodTrashItem,baseItems);
        if(item&&window.confirm('Move '+item.name+' and any dependent discoveries to Trash? You can restore the batch later.'))await moveItemToTrash(removeItem.dataset.foodTrashItem);
        return;
      }
      const item=target.closest<HTMLElement>('[data-food-select]');
      if(item){
        const id=item.dataset.foodSelect;if(!id)return;
        if(selected.includes(id))selected=selected.filter(value=>value!==id);
        else selected=[...selected.slice(-1),id];
        render();return;
      }
      if(target.closest('[data-food-combine]')){await doCombine();return;}
      if(target.closest('[data-food-expedition-start]')){await startFoodExpedition();return;}
      const expeditionAction=target.closest<HTMLElement>('[data-food-expedition-action]');
      if(expeditionAction?.dataset.foodExpeditionAction){await runFoodExpeditionAction(expeditionAction.dataset.foodExpeditionAction,expeditionAction.dataset.foodIngredientId);return;}
      const expeditionUpgrade=target.closest<HTMLElement>('[data-food-expedition-upgrade]');
      if(expeditionUpgrade?.dataset.foodExpeditionUpgrade){await buyFoodExpeditionUpgrade(expeditionUpgrade.dataset.foodExpeditionUpgrade as FoodFoundryExpeditionUpgradeId);return;}
      if(target.closest('[data-food-expedition-abandon]')){if(window.confirm('Abandon this Expedition? Previously served Cookbook dishes remain permanent.'))await abandonFoodExpedition();return;}
      if(target.closest('[data-food-surprise]')){
        const options=state.known.filter(id=>Boolean(getItem(state,id,baseItems)));
        if(options.length<2){setStatus('Add or unlock another ingredient before making a surprise pairing.');return;}
        const first=options[Math.floor(Math.random()*options.length)];
        const second=options.filter(id=>id!==first)[Math.floor(Math.random()*(options.length-1))];
        if(first&&second){selected=[first,second];renderSelection();await doCombine();}
        return;
      }
      const unlock=target.closest<HTMLElement>('[data-food-unlock]');
      if(unlock?.dataset.foodUnlock){
        const result=unlockFoodFoundryIngredient(state,unlock.dataset.foodUnlock);
        if(result.status!=='unlocked'){setStatus(result.status==='insufficient-flavor'?'You need '+formatFlavor(result.cost-state.game!.flavor)+' more Flavor. Discover authored dishes or wait for passive Market income.':'That Pantry item could not be unlocked.');return;}
        await persistNext(result.state);return;
      }
      const addCustom=target.closest('[data-food-custom-add]');
      if(addCustom){
        const result=addFoodFoundryCustomIngredient(state,customInput.value);
        if(result.status!=='added'){setStatus(result.status==='duplicate'?'That ingredient is already in your Pantry.':result.status==='too-short'?'Use at least two characters.':'The Pantry is at its safe item limit.');return;}
        if(await persistNext(result.state)){customInput.value='';selected=[result.item!.id];renderSelection();setStatus(result.item!.name+' added to your Pantry.');}
        return;
      }
      const buy=target.closest<HTMLElement>('[data-food-market-buy]');
      if(buy?.dataset.foodMarketBuy){const result=buyFoodFoundryKitchenRule(state,buy.dataset.foodMarketBuy);if(result.status!=='purchased'){setStatus(result.status==='insufficient-flavor'?'Not enough Flavor for that Market rule.':'That Market rule is unavailable.');return;}await persistNext(result.state);return;}
      const equip=target.closest<HTMLElement>('[data-food-market-equip]');
      if(equip?.dataset.foodMarketEquip){const result=equipFoodFoundryKitchenRule(state,equip.dataset.foodMarketEquip);if(result.status!=='equipped'){setStatus(result.status==='slots-full'?'Purchase another rule slot to equip this rule.':'Purchase this rule before equipping it.');return;}await persistNext(result.state);return;}
      const unequip=target.closest<HTMLElement>('[data-food-market-unequip]');
      if(unequip?.dataset.foodMarketUnequip){await persistNext(unequipFoodFoundryKitchenRule(state,unequip.dataset.foodMarketUnequip));return;}
      if(target.closest('[data-food-market-slot]')){
        const result=buyFoodFoundryRuleSlot(state);
        if(result.status!=='purchased'){setStatus(result.status==='insufficient-flavor'?'Not enough Flavor for another rule slot.':'The rule-slot limit has been reached.');return;}
        await persistNext(result.state);return;
      }
      if(target.closest('[data-food-market-line-cook]')){
        const result=buyFoodFoundryLineCookUpgrade(state);
        if(result.status!=='purchased'){setStatus(result.status==='insufficient-flavor'?'Not enough Flavor for the Line Cook upgrade.':'The Line Cook is fully upgraded.');return;}
        await persistNext(result.state);return;
      }
      if(target.closest('[data-food-note-next]')){await persistNext(chooseNextFoodFoundryKitchenNote(state));return;}
      if(target.closest('[data-food-export]')){await doExport();return;}
    };
    const startFoodExpedition=async()=>{
      if(!hasExpeditionRewardCapacity()){setStatus('Your Cookbook needs six free item slots before another Expedition can begin. Export a backup and free space first.','bad');return;}
      const input=root.querySelector<HTMLInputElement>('[data-food-expedition-seed]');
      const seed=input?.value.trim().slice(0,64)||('kitchen-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8));
      const ingredients=[...new Map(state.known.map(id=>getItem(state,id,baseItems)).filter((item):item is FoodFoundryItem=>item!==null&&item.kind==='ingredient').slice(0,150).map(item=>[item.id,{id:item.id,name:item.name,family:item.family}])).values()];
      try{
        const result=FOOD_FOUNDRY_EXPEDITION_ENGINE.startRun(expeditionStore,{runId:'exp-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),seed,ingredients,createdAt:Date.now()});
        await saveExpeditionState(result.store,'Expedition started. Your six service days are ready.');
      }catch(error){setStatus(errorMessage(error).slice(0,180),'bad');}
    };
    const runFoodExpeditionAction=async(type:string,ingredientId?:string)=>{
      try{
        const action={type,...(ingredientId?{ingredientId}:{})} as import('./food-foundry-expedition-engine.js').FoodFoundryExpeditionAction;
        const result=FOOD_FOUNDRY_EXPEDITION_ENGINE.applyAction(expeditionStore,action);
        await saveExpeditionState(result.store,result.receipt?.message||'Expedition progress saved.');
      }catch(error){setStatus(errorMessage(error).slice(0,180),'bad');}
    };
    const buyFoodExpeditionUpgrade=async(id:FoodFoundryExpeditionUpgradeId)=>{
      try{const result=FOOD_FOUNDRY_EXPEDITION_ENGINE.buyUpgrade(expeditionStore,id);await saveExpeditionState(result.store,result.receipt.message);}
      catch(error){setStatus(errorMessage(error).slice(0,180),'bad');}
    };
    const abandonFoodExpedition=async()=>{
      try{const result=FOOD_FOUNDRY_EXPEDITION_ENGINE.abandonRun(expeditionStore);await saveExpeditionState(result.store,result.receipt.message);}
      catch(error){setStatus(errorMessage(error).slice(0,180),'bad');}
    };
    const onSearch=()=>renderPantry();
    const onRecipeSearch=()=>renderRecipes();
    const onCustomKey=(event:KeyboardEvent)=>{if(event.key==='Enter'){event.preventDefault();root.querySelector<HTMLButtonElement>('[data-food-custom-add]')?.click();}};
    const onShoppingSubmit=(event:Event)=>{
      const form=event.target instanceof HTMLFormElement?event.target:null;
      if(!form?.matches('[data-food-shopping-form]'))return;
      event.preventDefault();
      const input=form.querySelector<HTMLInputElement>('[data-food-shopping-input]');
      if(!input)return;
      const text=input.value.trim().slice(0,100);
      if(!text){setStatus('Enter an item for your Shopping List.');return;}
      const items=readShoppingItems();
      if(items.length>=500){setStatus('Your Shopping List reached its 500 item limit. Remove completed items first.','bad');return;}
      if(items.some(item=>item.text.toLowerCase()===text.toLowerCase()&&!item.done)){setStatus('That item is already on your Shopping List.');return;}
      const next=[...items,{id:'shop-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),text,done:false}];
      void persistNext({...state,shopping:next}).then(saved=>{if(saved){input.value='';setStatus('Added '+text+' to your Shopping List.','good');}});
    };
    const onTimerMinutes=()=>setKitchenTimerMinutes();
    const onVisibility=()=>{if(document.hidden){void flushEconomy();stopEconomy();}else{startEconomy();updateKitchenTimer();}};
    const persistEconomy=async(next:FoodFoundryDiscoveryState)=>{
      if(readOnly||disposed)return;
      await persistNext(next);
    };
    const tick=async()=>{
      if(disposed||paused||readOnly||busy||document.hidden)return;
      const now=Date.now(),elapsed=Math.max(0,Math.min(2,(now-lastEconomyTick)/1000));lastEconomyTick=now;
      const next=tickFoodFoundryFlavor(state,elapsed);
      if(next===state)return;
      state=next;economySeconds+=elapsed;renderMarket();
      if(economySeconds>=5){economySeconds=0;await persistEconomy(state);}
    };
    const startEconomy=()=>{if(timer||disposed||paused||readOnly)return;lastEconomyTick=Date.now();timer=window.setInterval(()=>{void tick().catch(error=>setStatus('Passive Market update stopped safely: '+errorMessage(error).slice(0,100),'bad'));},1000);};
    const stopEconomy=()=>{if(timer){window.clearInterval(timer);timer=0;}};
    const flushEconomy=async()=>{if(economySeconds>0&&!readOnly&&!disposed){economySeconds=0;await persistEconomy(state);}};
    const initialize=async()=>{
      try{
        const migration=await initializeFoodFoundryMigration(storage,window.localStorage);
        await recoverPendingFoodFoundryRestore(storage);
        const [cookbook,storedExpeditionRecord,storedPreferencesRecord]=await Promise.all([
          storage.getRecord('cookbook'),storage.getRecord('expedition'),storage.getRecord('preferences'),
        ]);
        if(!cookbook)throw new Error('Food Foundry migration committed without its Cookbook record.');
        if(!storedExpeditionRecord)throw new Error('Food Foundry migration committed without its separate Expedition record.');
        cookbookRecord=cookbook;state=getPayloadState(cookbook);
        expeditionRecord=storedExpeditionRecord;expeditionPayload=storedExpeditionRecord.payload;
        preferencesRecord=storedPreferencesRecord;preferencesPayload=storedPreferencesRecord?.payload||null;
        const restoredPreferences=readFoodFoundryWorkspacePreferences(preferencesPayload);
        if(restoredPreferences)preferences=restoredPreferences;
        else{
          preferencesReadOnly=true;
          setPreferencesStatus('Workspace preferences could not be verified. The stored record was left untouched and the default layout is shown.');
        }
        renderDesktopPreferences();
        if(!isPlainRecord(expeditionPayload)||expeditionPayload.format!=='curioid-food-foundry-expedition'||expeditionPayload.version!==1)throw new Error('The saved Food Foundry Expedition record has an unsupported format.');
        expeditionStore=FOOD_FOUNDRY_EXPEDITION_ENGINE.normalizeStore(expeditionPayload.store);
        const recovered=reconcileExpeditionRewards(state,expeditionStore);
        if(recovered.added>0&&!await persistNext(recovered.state))throw new Error('Previously served Expedition dishes could not be restored to the Cookbook.');
        if(JSON.stringify(recovered.store.rewardLedger)!==JSON.stringify(expeditionStore.rewardLedger)&&!await persistExpeditionRecord(recovered.store))throw new Error('The Expedition reward ledger could not be reconciled with its Cookbook records.');
        expeditionStore=recovered.store;render();setStatus('Food Foundry local Cookbook and six-service Expedition ready. Read-only import '+migration.sourceFormat.toUpperCase()+' has been verified.','good');
        if(migration.alreadyMigrated)setStatus('Food Foundry Cookbook and separate Expedition records restored.','good');
        startEconomy();
      }catch(error){
        let recovery:unknown=null;
        try{recovery={format:'curioid-food-foundry-legacy-recovery',version:1,keys:readFoodFoundryLegacySources(window.localStorage)};}catch(_){}
        setReadOnly('Food Foundry migration could not be verified. No legacy keys were changed and the 2.1 preview is read-only. '+errorMessage(error).slice(0,180));
        if(recovery){const button=root.querySelector<HTMLButtonElement>('[data-food-export]');if(button){button.disabled=false;button.addEventListener('click',()=>downloadJson(recovery,'food-foundry-legacy-recovery.json'),{once:true});}}
      }
    };
    const save=async()=>{await queued;await preferencesWriteQueue;if(economySeconds>0)await flushEconomy();};
    const onClickSafe=(event:Event)=>{void onClick(event).catch(error=>setStatus('Food Foundry action stopped safely: '+errorMessage(error).slice(0,160),'bad'));};
    const dispose=()=>{if(disposed)return;disposed=true;paused=true;stopEconomy();stopKitchenTimer();document.removeEventListener('visibilitychange',onVisibility);root.removeEventListener('click',onClickSafe);root.removeEventListener('submit',onShoppingSubmit);root.removeEventListener('change',onPreferencesChange);recipeSearch.removeEventListener('input',onRecipeSearch);root.removeEventListener('pointerdown',onDesktopPointerDown);root.removeEventListener('pointermove',onDesktopPointerMove);root.removeEventListener('pointerup',onDesktopPointerEnd);root.removeEventListener('pointercancel',onDesktopPointerEnd);root.removeEventListener('keydown',onDesktopKeyDown);search.removeEventListener('input',onSearch);customInput.removeEventListener('keydown',onCustomKey);timerMinutes.removeEventListener('input',onTimerMinutes);};
    root.addEventListener('click',onClickSafe);
    root.addEventListener('submit',onShoppingSubmit);
    root.addEventListener('change',onPreferencesChange);
    root.addEventListener('pointerdown',onDesktopPointerDown);
    root.addEventListener('pointermove',onDesktopPointerMove);
    root.addEventListener('pointerup',onDesktopPointerEnd);
    root.addEventListener('pointercancel',onDesktopPointerEnd);
    root.addEventListener('keydown',onDesktopKeyDown);
    search.addEventListener('input',onSearch);recipeSearch.addEventListener('input',onRecipeSearch);customInput.addEventListener('keydown',onCustomKey);timerMinutes.addEventListener('input',onTimerMinutes);
    document.addEventListener('visibilitychange',onVisibility);
    context.registerCleanup(dispose,'Food Foundry preview listeners and passive Market timer');
    context.signal.addEventListener('abort',dispose,{once:true});
    await initialize();
    return {
      pause:async()=>{paused=true;stopEconomy();await flushEconomy();},
      resume:()=>{paused=false;startEconomy();},
      save,
      dispose,
    };
  }};
}
