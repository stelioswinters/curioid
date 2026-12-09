/* CURIOID Food Foundry Expedition engine. Pure, deterministic and storage-agnostic. */
(() => {
  'use strict';
  const VERSION=1,MAX_RUNS=1000,MAX_REWARDS=6000,MAX_INGREDIENTS=150;
  const DAY_ACTIONS=6,BASE_ENERGY=4,BASE_MORALE=3;
  const UPGRADES=Object.freeze({
    'pantry-rack':Object.freeze({cost:8,label:'Pantry Rack',description:'Start each day with a second required ingredient.'}),
    'steady-hands':Object.freeze({cost:8,label:'Steady Hands',description:'Increase the daily energy reserve by one.'}),
    'extra-shift':Object.freeze({cost:12,label:'Extra Shift',description:'Gain one additional action each day.'})
  });
  const EVENTS=Object.freeze([
    Object.freeze({id:'harvest-market',name:'Harvest Market',description:'Local growers have extra produce today.',coins:2,reputation:1}),
    Object.freeze({id:'quiet-kitchen',name:'Quiet Kitchen',description:'A calm service helps you work carefully.',coins:1,reputation:0}),
    Object.freeze({id:'good-press',name:'Good Press',description:'A food writer is visiting the dining room.',coins:0,reputation:2}),
    Object.freeze({id:'pantry-delivery',name:'Pantry Delivery',description:'A small supplier delivery arrives before service.',coins:1,reputation:1}),
    Object.freeze({id:'community-table',name:'Community Table',description:'Neighbourhood guests are happy to try something new.',coins:2,reputation:2})
  ]);
  const DISH_WORDS=Object.freeze([
    ['Garden','Bowl'],['Golden','Skillet'],['Herb','Table'],['Market','Medley'],
    ['Sunday','Tray'],['Little','Feast'],['Harvest','Plate'],['Pantry','Special']
  ]);
  function plain(v){if(!v||typeof v!=='object'||Array.isArray(v))return false;try{const p=Object.getPrototypeOf(v);return p===Object.prototype||p===null;}catch(_){return false;}}
  function clean(v,max=64){return String(v??'').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,max);}
  function int(v,fallback,min,max){const n=Number(v);return Number.isInteger(n)?Math.max(min,Math.min(max,n)):fallback;}
  function validRunId(value){return typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,63}$/.test(value);}
  function hashSeed(seed){let h=2166136261;for(const ch of String(seed)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
  function randomFor(seed){let a=hashSeed(seed)||0x6d2b79f5;return function(){a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  function normalizeIngredientPool(input){
    if(!Array.isArray(input)||input.length<2||input.length>MAX_INGREDIENTS)throw new Error('Expedition needs between 2 and 150 known pantry ingredients.');
    const seen=new Set(),pool=[];
    for(const entry of input){
      const item=typeof entry==='string'?{id:entry,name:entry,family:'pantry'}:entry;
      if(!plain(item))continue;
      const id=clean(item.id,48).toLowerCase(),name=clean(item.name||id,40),family=clean(item.family||'pantry',24).toLowerCase();
      if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)||!name||seen.has(id))continue;
      seen.add(id);pool.push({id,name,family});
    }
    if(pool.length<2)throw new Error('Expedition needs at least two valid, distinct pantry ingredients.');
    return pool;
  }
  function createStore(){return{schemaVersion:VERSION,activeRun:null,lastResult:null,completedRuns:[],rewardLedger:[],lifetime:{runsStarted:0,runsCompleted:0,runsFailed:0,runsAbandoned:0,platesServed:0,bestScore:0}};}
  function normalizeRun(input){
    if(!plain(input)||input.schemaVersion!==VERSION||!validRunId(input.runId)||typeof input.seed!=='string'||!clean(input.seed,64)||input.status!=='active'||!Array.isArray(input.orders)||input.orders.length!==6||!Array.isArray(input.ingredientCatalog)||!plain(input.stock)||!plain(input.prepared)||!plain(input.upgrades))throw new Error('The active Expedition run is malformed.');
    const pool=normalizeIngredientPool(input.ingredientCatalog),ids=new Set(pool.map(x=>x.id));
    const orders=input.orders.map((o,i)=>{
      if(!plain(o)||o.id!=='order-'+String(i+1).padStart(2,'0')||!Array.isArray(o.required)||o.required.length<2||o.required.length>3||new Set(o.required).size!==o.required.length||o.required.some(id=>!ids.has(id))||!plain(o.event)||typeof o.event.id!=='string'||!/^[a-z0-9-]{1,40}$/.test(o.event.id))throw new Error('An Expedition order is invalid.');
      return{id:o.id,title:clean(o.title,80),required:o.required.slice(),coins:int(o.coins,5,1,1000),reputation:int(o.reputation,1,0,100),event:{id:clean(o.event.id,40),name:clean(o.event.name,40),description:clean(o.event.description,180),coins:int(o.event.coins,0,0,50),reputation:int(o.event.reputation,0,0,50)}};
    });
    const day=int(input.day,1,1,6),energyMax=int(input.energyMax,BASE_ENERGY,BASE_ENERGY,BASE_ENERGY+1),actionsMax=int(input.actionsMax,DAY_ACTIONS,DAY_ACTIONS,DAY_ACTIONS+1);
    const stock={};for(const [id,count] of Object.entries(input.stock)){if(!ids.has(id))throw new Error('The Expedition stock contains an unknown ingredient.');const n=int(count,0,0,20);if(n)stock[id]=n;}
    const prepared={};for(const [id,value] of Object.entries(input.prepared)){if(!ids.has(id)||typeof value!=='boolean')throw new Error('The Expedition prep list is malformed.');if(value)prepared[id]=true;}
    const rawEvents=input.eventHistory===undefined?[]:input.eventHistory;
    if(!Array.isArray(rawEvents)||rawEvents.length>6||rawEvents.some(x=>typeof x!=='string'||!/^[a-z0-9-]{1,40}$/.test(x))||new Set(rawEvents).size!==rawEvents.length)throw new Error('The Expedition event history is malformed.');
    return{
      schemaVersion:VERSION,runId:input.runId,seed:clean(input.seed,64),status:'active',createdAt:int(input.createdAt,0,0,Number.MAX_SAFE_INTEGER),
      day,maxDays:6,orders,ingredientCatalog:pool,stock,prepared,
      actionsRemaining:int(input.actionsRemaining,actionsMax,0,actionsMax),actionsMax,
      energy:int(input.energy,energyMax,0,energyMax),energyMax,morale:int(input.morale,BASE_MORALE,0,BASE_MORALE),
      coins:int(input.coins,0,0,100000),reputation:int(input.reputation,0,0,100000),score:int(input.score,0,0,1000000),plates:int(input.plates,0,0,6),
      upgrades:{'pantry-rack':input.upgrades['pantry-rack']===true,'steady-hands':input.upgrades['steady-hands']===true,'extra-shift':input.upgrades['extra-shift']===true},
      eventHistory:rawEvents.slice(),
      lastAction:plain(input.lastAction)?{type:clean(input.lastAction.type,24),message:clean(input.lastAction.message,180),rewardKey:typeof input.lastAction.rewardKey==='string'?clean(input.lastAction.rewardKey,140):null}:null
    };
  }
  function normalizeStore(input){
    if(input===undefined||input===null)return createStore();
    if(!plain(input)||input.schemaVersion!==VERSION)throw new Error('The Expedition save uses an unsupported format.');
    const rewards=input.rewardLedger===undefined?[]:input.rewardLedger;
    if(!Array.isArray(rewards))throw new Error('The Expedition reward ledger is malformed.');
    if(rewards.length>MAX_REWARDS)throw new Error('The Expedition reward ledger exceeds its safe limit.');
    const ledger=[],seenKeys=new Set(),seenOrders=new Set();
    for(const r of rewards){
      if(!plain(r)||!validRunId(r.runId)||typeof r.orderId!=='string'||!/^order-0[1-6]$/.test(r.orderId)||r.key!==r.runId+':'+r.orderId||r.itemId!=='expedition-'+r.runId+'-'+r.orderId||!Array.isArray(r.ingredientIds)||r.ingredientIds.length<2||r.ingredientIds.length>3||r.ingredientIds.some(id=>typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id))||new Set(r.ingredientIds).size!==r.ingredientIds.length||seenKeys.has(r.key)||seenOrders.has(r.runId+':'+r.orderId))throw new Error('The Expedition reward ledger contains an invalid or duplicate entry.');
      const ingredientSnapshot=r.ingredients===undefined?[]:r.ingredients;
      if(!Array.isArray(ingredientSnapshot)||ingredientSnapshot.length!==0&&ingredientSnapshot.length!==r.ingredientIds.length||
        ingredientSnapshot.some((item,index)=>!plain(item)||item.id!==r.ingredientIds[index]||!clean(item.name,40)||clean(item.name,40).length>40||
          typeof item.family!=='string'||clean(item.family,24).length===0)||
        (r.cookbookAdded!==undefined&&typeof r.cookbookAdded!=='boolean'))
        throw new Error('The Expedition reward ingredient snapshot or Cookbook status is malformed.');
      const ingredients=ingredientSnapshot.map(item=>({id:item.id,name:clean(item.name,40),family:clean(item.family,24).toLowerCase()}));
      seenKeys.add(r.key);seenOrders.add(r.runId+':'+r.orderId);
      ledger.push({key:r.key,runId:r.runId,orderId:r.orderId,itemId:r.itemId,name:clean(r.name,80),ingredientIds:r.ingredientIds.slice(),ingredients,cookbookAdded:r.cookbookAdded===true,coins:int(r.coins,0,0,10000),reputation:int(r.reputation,0,0,10000),score:int(r.score,0,0,100000),createdAt:int(r.createdAt,0,0,Number.MAX_SAFE_INTEGER)});
    }
    const rawCompleted=input.completedRuns===undefined?[]:input.completedRuns;
    if(!Array.isArray(rawCompleted)||rawCompleted.length>MAX_RUNS||rawCompleted.some(id=>!validRunId(id))||new Set(rawCompleted).size!==rawCompleted.length)throw new Error('The Expedition completed-run history is malformed.');
    const completed=rawCompleted.slice(),completedSet=new Set(completed);
    let activeRun=null;if(input.activeRun!==null&&input.activeRun!==undefined)activeRun=normalizeRun(input.activeRun);
    if(activeRun&&completedSet.has(activeRun.runId))throw new Error('The active Expedition run is already marked complete.');
    if(activeRun){
      for(const reward of ledger){
        if(reward.runId===activeRun.runId&&Number(reward.orderId.slice(-2))>=activeRun.day)throw new Error('The active Expedition contains a reward for its current or a future order.');
      }
    }
    const rawResult=input.lastResult;
    let lastResult=null;
    if(rawResult!==null&&rawResult!==undefined){
      if(!plain(rawResult)||!validRunId(rawResult.runId)||!completedSet.has(rawResult.runId)||!['completed','failed','abandoned'].includes(rawResult.status))throw new Error('The last Expedition result is malformed.');
      lastResult={runId:rawResult.runId,status:rawResult.status,days:int(rawResult.days,0,0,6),score:int(rawResult.score,0,0,1000000),coins:int(rawResult.coins,0,0,1000000),reputation:int(rawResult.reputation,0,0,1000000),plates:int(rawResult.plates,0,0,6),finishedAt:int(rawResult.finishedAt,0,0,Number.MAX_SAFE_INTEGER)};
    }
    const lifetime=input.lifetime===undefined?{}:input.lifetime;
    if(!plain(lifetime))throw new Error('The Expedition lifetime record is malformed.');
    return{schemaVersion:VERSION,activeRun,lastResult,completedRuns:completed,rewardLedger:ledger,lifetime:{
      runsStarted:int(lifetime.runsStarted,0,0,1000000),runsCompleted:int(lifetime.runsCompleted,0,0,1000000),runsFailed:int(lifetime.runsFailed,0,0,1000000),runsAbandoned:int(lifetime.runsAbandoned,0,0,1000000),platesServed:int(lifetime.platesServed,0,0,1000000),bestScore:int(lifetime.bestScore,0,0,100000000)
    }};
  }
  function generateOrders(pool,seed){
    const rand=randomFor(seed),orders=[];
    for(let i=0;i<6;i++){
      const count=Math.min(rand()<0.42?3:2,pool.length),chosen=[];
      while(chosen.length<count){const item=pool[Math.floor(rand()*pool.length)];if(!chosen.some(x=>x.id===item.id))chosen.push(item);}
      const words=DISH_WORDS[Math.floor(rand()*DISH_WORDS.length)],event=EVENTS[Math.floor(rand()*EVENTS.length)];
      orders.push({id:'order-'+String(i+1).padStart(2,'0'),title:words[0]+' '+words[1],required:chosen.map(x=>x.id),coins:5+Math.floor(rand()*4),reputation:1+Math.floor(rand()*2),event:{id:event.id,name:event.name,description:event.description,coins:event.coins,reputation:event.reputation}});
    }
    return orders;
  }
  function beginDay(run){
    const order=run.orders[run.day-1];if(!order)return run;
    run.prepared={};run.actionsMax=DAY_ACTIONS+(run.upgrades['extra-shift']?1:0);run.actionsRemaining=run.actionsMax;
    run.energyMax=BASE_ENERGY+(run.upgrades['steady-hands']?1:0);run.energy=run.energyMax;
    const first=order.required[0];run.stock[first]=(run.stock[first]||0)+1;
    if(run.upgrades['pantry-rack']){const second=order.required[1];run.stock[second]=(run.stock[second]||0)+1;}
    if(!run.eventHistory.includes(order.event.id))run.eventHistory.push(order.event.id);
    return run;
  }
  function startRun(inputStore,options={}){
    const store=normalizeStore(inputStore);if(store.activeRun&&store.activeRun.status==='active')throw new Error('Finish or abandon the current Expedition before starting another.');
    if(!plain(options))throw new Error('Expedition start options are invalid.');
    const runId=clean(options.runId,64),seed=clean(options.seed,64);
    if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,63}$/.test(runId)||!seed)throw new Error('A valid run ID and seed are required.');
    if(store.rewardLedger.some(x=>x.runId===runId)||store.completedRuns.includes(runId))throw new Error('This Expedition run ID has already been used.');
    const pool=normalizeIngredientPool(options.ingredients);
    const run={schemaVersion:VERSION,runId,seed,status:'active',createdAt:int(options.createdAt,Date.now(),0,Number.MAX_SAFE_INTEGER),day:1,maxDays:6,orders:generateOrders(pool,seed),ingredientCatalog:pool,stock:{},prepared:{},actionsRemaining:DAY_ACTIONS,actionsMax:DAY_ACTIONS,energy:BASE_ENERGY,energyMax:BASE_ENERGY,morale:BASE_MORALE,coins:0,reputation:0,score:0,plates:0,upgrades:{'pantry-rack':false,'steady-hands':false,'extra-shift':false},eventHistory:[],lastAction:{type:'start',message:'Your first service is ready.',rewardKey:null}};
    beginDay(run);
    const next=normalizeStore({...store,activeRun:run,lastResult:null,lifetime:{...store.lifetime,runsStarted:store.lifetime.runsStarted+1}});
    return{store:next,run:next.activeRun};
  }
  function requireActive(store){if(!store.activeRun||store.activeRun.status!=='active')throw new Error('There is no active Expedition to continue.');return store.activeRun;}
  function finalize(store,run,status,now){
    run.status=status;
    const result={runId:run.runId,status,days:Math.min(6,run.day),score:run.score,coins:run.coins,reputation:run.reputation,plates:run.plates,finishedAt:int(now,Date.now(),0,Number.MAX_SAFE_INTEGER)};
    const completedRuns=[...store.completedRuns,run.runId].slice(-MAX_RUNS),lifetime={...store.lifetime};
    if(status==='completed')lifetime.runsCompleted++;else if(status==='abandoned')lifetime.runsAbandoned++;else lifetime.runsFailed++;
    lifetime.platesServed=Math.min(1000000,lifetime.platesServed+run.plates);lifetime.bestScore=Math.max(lifetime.bestScore,run.score);
    return normalizeStore({...store,activeRun:null,lastResult:result,completedRuns,lifetime});
  }
  function transition(store,run,receipt){
    run.lastAction={type:receipt.type,message:receipt.message,rewardKey:receipt.reward?.key||null};
    const updated=normalizeStore({...store,activeRun:run});
    return{store:updated,receipt:updated.activeRun.lastAction};
  }
  function applyAction(inputStore,action,now=Date.now()){
    const store=normalizeStore(inputStore),run=requireActive(store);
    if(!plain(action)||typeof action.type!=='string')throw new Error('Expedition action is invalid.');
    if(run.actionsRemaining<1)throw new Error('No actions remain today.');
    const order=run.orders[run.day-1];if(!order)throw new Error('The current Expedition order is missing.');
    if(action.type==='source'){
      const id=clean(action.ingredientId,48);if(!order.required.includes(id))throw new Error('Only ingredients requested by today’s order can be collected.');
      if(run.prepared[id]||(run.stock[id]||0)>0)throw new Error('That ingredient is already ready for today’s order.');
      run.stock[id]=1;run.actionsRemaining--;return transition(store,run,{type:'source',message:'Collected '+run.ingredientCatalog.find(x=>x.id===id).name+'.'});
    }
    if(action.type==='prepare'){
      const id=clean(action.ingredientId,48);if(!order.required.includes(id)||run.prepared[id])throw new Error('That ingredient is not waiting to be prepared.');
      if((run.stock[id]||0)<1)throw new Error('Collect this ingredient before preparing it.');
      if(run.energy<1)throw new Error('Your kitchen energy is low. Rest before preparing more ingredients.');
      run.stock[id]--;if(!run.stock[id])delete run.stock[id];run.prepared[id]=true;run.energy--;run.actionsRemaining--;
      return transition(store,run,{type:'prepare',message:'Prepared '+run.ingredientCatalog.find(x=>x.id===id).name+'.'});
    }
    if(action.type==='rest'){
      if(run.energy>=run.energyMax)throw new Error('Your energy is already full.');
      run.energy=Math.min(run.energyMax,run.energy+1);run.actionsRemaining--;return transition(store,run,{type:'rest',message:'You took a short kitchen break and recovered one energy.'});
    }
    if(action.type==='skip'){
      run.actionsRemaining--;run.morale=Math.max(0,run.morale-1);
      if(run.morale===0||run.day===6){const finished=finalize(store,run,'failed',now);return{store:finished,receipt:{type:'skip',message:'Service ended without enough morale to continue.',reward:null,finished:finished.lastResult}};}
      run.day++;beginDay(run);return transition(store,run,{type:'skip',message:'You moved on to the next service day. Unfinished orders earn no reward.'});
    }
    if(action.type==='cook'){
      const missing=order.required.filter(id=>!run.prepared[id]);if(missing.length)throw new Error('Prepare every ingredient before serving this order.');
      if(run.energy<1)throw new Error('The kitchen needs one energy to plate the order. Rest first.');
      const rewardKey=run.runId+':'+order.id;
      if(store.rewardLedger.some(x=>x.key===rewardKey))throw new Error('This order has already been rewarded. Reload the latest Expedition state before continuing.');
      run.actionsRemaining--;run.energy--;
      const coins=order.coins+order.event.coins+(run.upgrades['steady-hands']?1:0),reputation=order.reputation+order.event.reputation,score=25+run.day*10+reputation*5;
      run.coins=Math.min(100000,run.coins+coins);run.reputation=Math.min(100000,run.reputation+reputation);run.score=Math.min(1000000,run.score+score);run.plates++;
      const reward={key:rewardKey,runId:run.runId,orderId:order.id,itemId:'expedition-'+run.runId+'-'+order.id,name:order.title,ingredientIds:order.required.slice(),ingredients:order.required.map(id=>({...run.ingredientCatalog.find(item=>item.id===id)})),coins,reputation,score,createdAt:int(now,Date.now(),0,Number.MAX_SAFE_INTEGER)};
      const rewardLedger=[...store.rewardLedger,reward].slice(-MAX_REWARDS);
      if(run.day===6){const finished=finalize({...store,rewardLedger},run,'completed',now);return{store:finished,receipt:{type:'cook',message:order.title+' served. Your Expedition is complete!',reward,finished:finished.lastResult}};}
      run.day++;beginDay(run);const updated=normalizeStore({...store,rewardLedger,activeRun:run});
      return{store:updated,receipt:{type:'cook',message:order.title+' served. Next service is ready.',reward,finished:null}};
    }
    throw new Error('Unknown Expedition action.');
  }
  function buyUpgrade(inputStore,upgradeId){
    const store=normalizeStore(inputStore),run=requireActive(store),upgrade=UPGRADES[upgradeId];
    if(!upgrade)throw new Error('This Expedition upgrade is not available.');
    if(run.upgrades[upgradeId])throw new Error('This upgrade is already equipped for this run.');
    if(run.coins<upgrade.cost)throw new Error('You do not have enough service coins for this upgrade.');
    run.coins-=upgrade.cost;run.upgrades[upgradeId]=true;
    if(upgradeId==='steady-hands')run.energyMax=BASE_ENERGY+1;
    if(upgradeId==='extra-shift')run.actionsMax=DAY_ACTIONS+1;
    const next=normalizeStore({...store,activeRun:run});
    return{store:next,receipt:{type:'upgrade',message:upgrade.label+' purchased for this run.',upgrade:upgradeId}};
  }
  function abandonRun(inputStore,now=Date.now()){
    const store=normalizeStore(inputStore),run=requireActive(store),finished=finalize(store,run,'abandoned',now);
    return{store:finished,receipt:{type:'abandon',message:'The Expedition was abandoned. Previously served dishes remain in your reward ledger.',finished:finished.lastResult}};
  }
  function exportMeta(inputStore){
    const store=normalizeStore(inputStore);
    return{
      schemaVersion:VERSION,
      completedRuns:store.completedRuns.slice(),
      // Cookbook status is local to each installation. The recipe snapshot is
      // portable, so a receiver can rebuild its own permanent Cookbook entries.
      rewardLedger:store.rewardLedger.map(reward=>({...reward,cookbookAdded:false,ingredientIds:reward.ingredientIds.slice(),ingredients:(reward.ingredients||[]).map(item=>({...item}))})),
      lastResult:store.lastResult?{...store.lastResult}:null,
      lifetime:{...store.lifetime}
    };
  }
  function mergeMeta(inputStore,inputMeta){
    const store=normalizeStore(inputStore);
    if(!plain(inputMeta)||inputMeta.schemaVersion!==VERSION)throw new Error('The Expedition progress export is unsupported.');
    const incoming=normalizeStore({
      schemaVersion:VERSION,activeRun:null,lastResult:inputMeta.lastResult??null,
      completedRuns:inputMeta.completedRuns??[],rewardLedger:inputMeta.rewardLedger??[],
      lifetime:inputMeta.lifetime??{}
    });
    const completedRuns=[...new Set([...store.completedRuns,...incoming.completedRuns])];
    if(completedRuns.length>MAX_RUNS)throw new Error('The merged Expedition history exceeds its safe limit.');
    const rewards=new Map(store.rewardLedger.map(reward=>[reward.key,reward]));
    const rewardWithoutLocalStatus=reward=>({...reward,cookbookAdded:false});
    for(const reward of incoming.rewardLedger){
      const existing=rewards.get(reward.key);
      if(existing&&JSON.stringify(rewardWithoutLocalStatus(existing))!==JSON.stringify(rewardWithoutLocalStatus(reward)))
        throw new Error('The imported Expedition contains a conflicting reward for an existing order.');
      // This flag describes a local Cookbook mutation, not portable run
      // progress. Never trust a sender to mark a recipient's item as created.
      if(!existing)rewards.set(reward.key,{...reward,cookbookAdded:false});
      else rewards.set(reward.key,{...existing,cookbookAdded:existing.cookbookAdded===true});
    }
    const rewardLedger=[...rewards.values()];
    if(rewardLedger.length>MAX_REWARDS)throw new Error('The merged Expedition reward history exceeds its safe limit.');
    if(store.lastResult&&incoming.lastResult&&store.lastResult.runId===incoming.lastResult.runId&&JSON.stringify(store.lastResult)!==JSON.stringify(incoming.lastResult))
      throw new Error('The imported Expedition result conflicts with an existing run.');
    const lastResult=!store.lastResult?incoming.lastResult:!incoming.lastResult?store.lastResult:
      (incoming.lastResult.finishedAt>store.lastResult.finishedAt?incoming.lastResult:store.lastResult);
    const lifetime={};
    for(const key of ['runsStarted','runsCompleted','runsFailed','runsAbandoned','platesServed','bestScore'])
      lifetime[key]=Math.max(store.lifetime[key]||0,incoming.lifetime[key]||0);
    // Meta imports are idempotent: use monotonic maxima for aggregate counters
    // and unique run/reward keys for durable progress. The active local run is
    // always retained and is never imported or replaced by Connect data.
    return normalizeStore({...store,completedRuns,rewardLedger,lastResult,lifetime});
  }
  function currentOrder(inputStore){const run=normalizeStore(inputStore).activeRun;return run?run.orders[run.day-1]:null;}
  const api=Object.freeze({version:VERSION,upgrades:UPGRADES,createStore,normalizeStore,normalizeIngredientPool,startRun,applyAction,buyUpgrade,abandonRun,currentOrder,exportMeta,mergeMeta});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(typeof window!=='undefined'){
    window.CurioidOperatingSystemBinders ||= Object.create(null);
    window.CurioidOperatingSystemBinders['food-alchemy-expedition-engine']=()=>api;
    window.dispatchEvent?.(new CustomEvent('curioid:os-binder-module-ready',{detail:{id:'food-alchemy-expedition-engine'}}));
  }
})();
