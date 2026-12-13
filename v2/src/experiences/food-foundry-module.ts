import type { ExperienceContext, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import {
  FOOD_FOUNDRY_MANIFEST,
  initializeFoodFoundryMigration,
  readFoodFoundryLegacySources,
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
  foodFoundryPantryUnlockCost,
  tickFoodFoundryFlavor,
  unequipFoodFoundryKitchenRule,
  unlockFoodFoundryIngredient,
  type FoodFoundryDiscoveryState,
  type FoodFoundryItem,
} from './food-foundry-discovery.ts';

type PlainRecord = Record<string, unknown>;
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
    const combineButton=root.querySelector<HTMLButtonElement>('[data-food-combine]');
    const selectedOutput=root.querySelector<HTMLElement>('[data-food-result]');
    const search=root.querySelector<HTMLInputElement>('[data-food-pantry-search]');
    const customInput=root.querySelector<HTMLInputElement>('[data-food-custom-name]');
    const customStatus=root.querySelector<HTMLElement>('[data-food-custom-status]');
    const baseItems=createFoodFoundryBaseItems();
    if(!status||!selection||!discoveries||!pantry||!market||!marketBalance||!marketRate||!note||!count||!expedition||!combineButton||!selectedOutput||!search||!customInput||!customStatus){
      throw new Error('Food Foundry 2.1 preview is missing a required interface element.');
    }
    let disposed=false,paused=false,readOnly=false,busy=false;
    let state=createFoodFoundryDiscoveryState(),cookbookRecord:StoredRecord|null=null,expeditionPayload:unknown=null,preferencesPayload:unknown=null;
    let selected:string[]=[];
    let lastEconomyTick=Date.now(),economySeconds=0,timer=0;
    let queued=Promise.resolve();
    const setStatus=(message:string,tone:'good'|'bad'|'notice'='notice')=>{status.textContent=message;status.dataset.tone=tone;};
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
          setReadOnly('Food Foundry could not confirm its save. The previous stored record was not replaced. '+String(error?.message||error).slice(0,140));
          return false;
        }finally{if(!disposed&&!readOnly)setBusy(false);}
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
        ...FOOD_FOUNDRY_INGREDIENTS.map(definition=>baseItems[definition.id]).filter((item):item is FoodFoundryItem=>Boolean(item)&&item.kind==='ingredient'),
        ...extras,
      ].filter(item=>!query||`${item.name} ${item.family}`.toLowerCase().includes(query))
        .sort((a,b)=>{const order={bacon:0,apple:1};return (order[a.id]??2)-(order[b.id]??2)||a.name.localeCompare(b.name);});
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
    const render=()=>{
      renderSelection();renderDiscoveries();renderPantry();renderMarket();
      const result=selected.length===1?getItem(state,selected[0],baseItems):null;
      if(result)selectedOutput.textContent=result.name+' selected. Choose another item to combine.';
      else if(!selected.length)selectedOutput.textContent='No recent result selected.';
      if(expeditionPayload&&isPlainRecord(expeditionPayload)&&isPlainRecord(expeditionPayload.store)){
        const store=expeditionPayload.store;
        const run=store.activeRun;
        expedition.textContent=run?'Expedition in progress. Your six-service run remains stored separately.':(Array.isArray(store.completedRuns)?store.completedRuns.length:0)+' completed Expedition runs remain in their separate save record.';
      }else expedition.textContent='Expedition progress remains in its separate, preserved save record.';
      const customCount=state.custom?.length||0;
      customStatus.textContent=customCount+' custom ingredient'+(customCount===1?'':'s')+' in your Pantry.';
    };
    const doCombine=async()=>{
      if(selected.length!==2)return;
      const result=combineFoodFoundryItems(state,selected[0],selected[1]);
      if(!result.fresh){setStatus('You already discovered '+result.item.name+'. The saved Cookbook entry was kept.','notice');return;}
      if(await persistNext(result.state)){selected=[result.item.id];selectedOutput.textContent=result.item.name+' discovered. '+(result.item.kind==='experiment'?'This remains an unverified experiment.':'Added to your permanent Cookbook.');}
    };
    const doExport=()=>{
      downloadJson({format:'curioid-food-foundry-workspace-export',version:1,exportedAt:new Date().toISOString(),cookbook:state,expedition:expeditionPayload,preferences:preferencesPayload},'food-foundry-2.1-recovery.json');
      setStatus('Your current 2.1 Food Foundry workspace export is ready. The original legacy source keys remain unchanged.','good');
    };
    const onClick=async(event:Event)=>{
      const target=event.target instanceof Element?event.target:null;if(!target)return;
      const item=target.closest<HTMLElement>('[data-food-select]');
      if(item){
        const id=item.dataset.foodSelect;if(!id)return;
        if(selected.includes(id))selected=selected.filter(value=>value!==id);
        else selected=[...selected.slice(-1),id];
        render();return;
      }
      if(target.closest('[data-food-combine]')){await doCombine();return;}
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
        if(await persistNext(result.state)){customInput.value='';selected=[result.item!.id];setStatus(result.item!.name+' added to your Pantry.');}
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
      if(target.closest('[data-food-export]')){doExport();return;}
    };
    const onSearch=()=>renderPantry();
    const onCustomKey=(event:KeyboardEvent)=>{if(event.key==='Enter'){event.preventDefault();root.querySelector<HTMLButtonElement>('[data-food-custom-add]')?.click();}};
    const onVisibility=()=>{if(document.hidden){void flushEconomy();stopEconomy();}else startEconomy();};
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
    const startEconomy=()=>{if(timer||disposed||paused||readOnly)return;lastEconomyTick=Date.now();timer=window.setInterval(()=>{void tick().catch(error=>setStatus('Passive Market update stopped safely: '+String(error?.message||error).slice(0,100),'bad'));},1000);};
    const stopEconomy=()=>{if(timer){window.clearInterval(timer);timer=0;}};
    const flushEconomy=async()=>{if(economySeconds>0&&!readOnly&&!disposed){economySeconds=0;await persistEconomy(state);}};
    const initialize=async()=>{
      try{
        const migration=await initializeFoodFoundryMigration(storage,window.localStorage);
        const [cookbook,expeditionRecord,preferencesRecord]=await Promise.all([
          storage.getRecord('cookbook'),storage.getRecord('expedition'),storage.getRecord('preferences'),
        ]);
        if(!cookbook)throw new Error('Food Foundry migration committed without its Cookbook record.');
        cookbookRecord=cookbook;state=getPayloadState(cookbook);
        expeditionPayload=expeditionRecord?.payload||null;preferencesPayload=preferencesRecord?.payload||null;
        render();setStatus('Food Foundry local Cookbook ready. Read-only import '+migration.sourceFormat.toUpperCase()+' has been verified.','good');
        if(migration.alreadyMigrated)setStatus('Food Foundry Cookbook and separate Expedition records restored.','good');
        startEconomy();
      }catch(error){
        let recovery:unknown=null;
        try{recovery={format:'curioid-food-foundry-legacy-recovery',version:1,keys:readFoodFoundryLegacySources(window.localStorage)};}catch(_){}
        setReadOnly('Food Foundry migration could not be verified. No legacy keys were changed and the 2.1 preview is read-only. '+String(error?.message||error).slice(0,180));
        if(recovery){const button=root.querySelector<HTMLButtonElement>('[data-food-export]');if(button){button.disabled=false;button.addEventListener('click',()=>downloadJson(recovery,'food-foundry-legacy-recovery.json'),{once:true});}}
      }
    };
    const save=async()=>{await queued;if(economySeconds>0)await flushEconomy();};
    const onClickSafe=(event:Event)=>{void onClick(event).catch(error=>setStatus('Food Foundry action stopped safely: '+String(error?.message||error).slice(0,160),'bad'));};
    const dispose=()=>{if(disposed)return;disposed=true;paused=true;stopEconomy();document.removeEventListener('visibilitychange',onVisibility);root.removeEventListener('click',onClickSafe);search.removeEventListener('input',onSearch);customInput.removeEventListener('keydown',onCustomKey);};
    root.addEventListener('click',onClickSafe);
    search.addEventListener('input',onSearch);customInput.addEventListener('keydown',onCustomKey);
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
