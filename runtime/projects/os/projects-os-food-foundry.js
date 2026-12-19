/* CURIOID on-demand OS binder: Food Foundry / Food Foundry. */
(() => {
  'use strict';
  const window = globalThis.window;
  const shared = window.CurioidOperatingSystemShared;
  if (!shared || typeof shared.bindOsFullscreen !== 'function' || typeof shared.loadOsBinderModule !== 'function') {
    throw new Error('CURIOID operating-system shared helpers are unavailable. Reload the current release and retry.');
  }
  const { bindOsFullscreen, loadOsBinderModule } = shared;
  const foodIngredients = [
    ['tomato','Tomato','produce'],['potato','Potato','produce'],['onion','Onion','produce'],['garlic','Garlic','produce'],['carrot','Carrot','produce'],['spinach','Spinach','produce'],['mushroom','Mushroom','produce'],['eggplant','Eggplant','produce'],['zucchini','Zucchini','produce'],['pepper','Bell pepper','produce'],['chilli','Chilli','produce'],['lemon','Lemon','produce'],['orange','Orange','fruit'],['apple','Apple','fruit'],['pear','Pear','fruit'],['cabbage','Cabbage','produce'],['corn','Sweet corn','produce'],['peas','Peas','produce'],['broccoli','Broccoli','produce'],['pumpkin','Pumpkin','produce'],['beet','Beetroot','produce'],['cucumber','Cucumber','produce'],['olive','Olives','produce'],['banana','Banana','fruit'],['herbs','Fresh herbs','produce'],
    ['rice','Rice','grain'],['pasta','Pasta','grain'],['flour','Flour','grain'],['bread','Bread','grain'],['oats','Oats','grain'],['lentil','Lentils','legume'],['chickpea','Chickpeas','legume'],['bean','White beans','legume'],['peasplit','Split peas','legume'],
    ['egg','Egg','protein'],['chicken','Chicken','protein'],['fish','White fish','protein'],['sardine','Sardines','protein'],['tuna','Tuna','protein'],['tofu','Tofu','protein'],['yogurt','Yogurt','dairy'],['cheese','Cheese','dairy'],['butter','Butter','dairy'],
    ['oil','Olive oil','pantry'],['soy','Soy sauce','pantry'],['vinegar','Vinegar','pantry'],['honey','Honey','pantry'],['sugar','Sugar','pantry'],['cocoa','Cocoa','pantry'],['nuts','Nuts','pantry'],['sesame','Sesame','pantry'],['coconut','Coconut','pantry'],['cinnamon','Cinnamon','spice'],['cumin','Cumin','spice'],['paprika','Paprika','spice'],['peppercorn','Black pepper','spice'],['salt','Sea salt','spice'],['ginger','Ginger','spice'],['curry','Curry spices','spice'],['thyme','Thyme','spice'],['oregano','Oregano','spice'],['basil','Basil','spice'],['mint','Mint','spice'],['vanilla','Vanilla','spice'],['water','Water','liquid'],['heat','Heat','process'],['milk','Milk','dairy'],['yeast','Yeast','pantry'],['stock','Vegetable stock','liquid'],['tahini','Tahini','pantry'],
    ['celery','Celery','produce'],['leek','Leek','produce'],['avocado','Avocado','produce'],['strawberry','Strawberries','fruit'],['blueberry','Blueberries','fruit'],['grape','Grapes','fruit'],    ['date','Dates','fruit'],['mango','Mango','fruit'],['pineapple','Pineapple','fruit'],['kale','Kale','produce'],['shallot','Shallot','produce'],['chives','Chives','spice'],['cornstarch','Cornstarch','pantry'],['oat-milk','Oat milk','dairy'],['garlic-powder','Garlic powder','spice'],

    ['dill','Dill','spice'],['parsley','Parsley','spice'],['rosemary','Rosemary','spice'],['bay-leaf','Bay leaf','spice'],
    ['feta','Feta','dairy'],['mozzarella','Mozzarella','dairy'],['parmesan','Parmesan','dairy'],['cream','Cream','dairy'],['ricotta','Ricotta','dairy'],
    ['beef','Beef','protein'],['pork','Pork','protein'],['shrimp','Shrimp','protein'],['bacon','Bacon','protein'],['sausage','Sausage','protein'],
    ['breadcrumbs','Breadcrumbs','grain'],['semolina','Semolina','grain'],['tomato-paste','Tomato paste','pantry'],['baking-powder','Baking powder','pantry'],['baking-soda','Baking soda','pantry'],
    ['mustard','Mustard','pantry'],['maple-syrup','Maple syrup','pantry'],['jam','Fruit jam','pantry'],['chocolate','Dark chocolate','pantry'],    ['almond','Almonds','pantry'],['sweet-potato','Sweet potato','produce'],['cauliflower','Cauliflower','produce'],['asparagus','Asparagus','produce'],['green-bean','Green beans','produce'],['lettuce','Lettuce','produce'],['rocket','Rocket / arugula','produce'],['radish','Radish','produce'],['spring-onion','Spring onion','produce'],['black-bean','Black beans','legume'],['kidney-bean','Kidney beans','legume'],['quinoa','Quinoa','grain'],['couscous','Couscous','grain'],['bulgur','Bulgur wheat','grain'],['cornmeal','Cornmeal','grain'],['salmon','Salmon','protein'],['turkey','Turkey','protein'],['lamb','Lamb','protein'],['ham','Ham','protein'],['walnut','Walnuts','pantry'],['pistachio','Pistachios','pantry'],['peanut-butter','Peanut butter','pantry'],['cream-cheese','Cream cheese','dairy'],['halloumi','Halloumi','dairy'],['sour-cream','Sour cream','dairy'],['tea','Tea leaves','pantry'],['coffee','Ground coffee','pantry'],['lime','Lime','fruit'],['coconut-milk','Coconut milk','dairy'],['balsamic-vinegar','Balsamic vinegar','pantry'],['capers','Capers','pantry'],['miso','Miso paste','pantry'],['nutmeg','Nutmeg','spice']
  ];
  function bindFoodFoundry(root){
    const KEY='curioid-food-foundry-v2',OLD_KEY='curioid-food-foundry-v1',THEME_KEY='curioid-nourish-os-theme-v1';
    const ICON_LAYOUT_KEY='curioid-nourish-icon-layout-v1';
    const MAX_FOOD_RECORDS=1500,MAX_FOOD_PAIRS=50000,MAX_SHARED_FOOD_RECORDS=1500;
    const baseItems=Object.fromEntries(foodIngredients.map(([id,name,family])=>[id,{id,name,family,kind:id==='heat'?'tool':'ingredient',summary:id==='heat'?'A kitchen tool used to finish prepared items.':`A pantry ingredient in the ${family} family.`,depth:0,rarity:'common'}]));
        const appDefs=[['expedition','🥘','Expedition'],['discovery','🧪','Discovery Lab'],['pantry','🧺','Pantry'],['recipes','📖','Recipe Library'],['trash','🗑️','Trashcan'],['market','✧','Kitchen Market'],['timer','⏱️','Kitchen Timer'],['shopping','🛒','Shopping List'],['journal','📒','Kitchen Journal'],['settings','⚙️','System Settings'],['help','💡','Help']];
    const foodLocalDayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
    const createEmptyExpeditionStore=()=>({schemaVersion:1,activeRun:null,lastResult:null,completedRuns:[],rewardLedger:[],lifetime:{runsStarted:0,runsCompleted:0,runsFailed:0,runsAbandoned:0,platesServed:0,bestScore:0}});
    let expeditionEngine=null,expeditionModulePromise=null;
    const getExpeditionEngine=()=>{
      if(expeditionEngine)return Promise.resolve(expeditionEngine);
      if(!expeditionModulePromise)expeditionModulePromise=loadOsBinderModule('food-alchemy-expedition-engine').then(createApi=>{
        const api=typeof createApi==='function'?createApi():null;
        if(!api||api.version!==1||typeof api.createStore!=='function'||typeof api.normalizeStore!=='function'||typeof api.startRun!=='function'||typeof api.applyAction!=='function'||typeof api.exportMeta!=='function'||typeof api.mergeMeta!=='function')
          throw new Error('The Expedition engine did not provide its complete version 1 contract.');
        expeditionEngine=api;return api;
      }).catch(error=>{expeditionModulePromise=null;throw error;});
      return expeditionModulePromise;
    };
    let state={version:2,known:['bacon','apple'],items:{},pairs:{},log:[],trash:[],xp:0,custom:[],pinned:[],shopping:[],workspace:[],dailyQuest:{date:foodLocalDayKey(),progress:0,rewarded:false},expedition:createEmptyExpeditionStore(),game:null};
    let selected=[null,null],dragId=null,windowZ=30,windowOffset=0,clockTimer=0,timerInterval=0,economyTimer=0,economySaveSeconds=0,lastEconomyTick=Date.now(),timerRemaining=300000,timerEndsAt=0,timerRunning=false;
    let iconLayout={mode:'structured',positions:{},itemPositions:{}},iconLayoutPersistedState={mode:'structured',positions:{},itemPositions:{}},iconLayoutReadOnly=false,iconLayoutRawSnapshot=null,foodIconDrag=null,lastFoodIconDrag=null;
    const $f=s=>$(s,root),$$f=s=>Array.from(root.querySelectorAll(s));
    const cleanText=(s,max=100)=>String(s??'').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,max);
    const isPlainRecord=value=>{if(!value||typeof value!=='object'||Array.isArray(value))return false;const proto=Object.getPrototypeOf(value);return proto===Object.prototype||proto===null;};
    const slug=s=>String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,52)||'item';
    const keyFor=(a,b)=>foodPairKey(a,b);
    const safeGet=(key,fallback='')=>{try{return localStorage.getItem(key)??fallback;}catch(_){return fallback;}};
    const safeSet=(key,value)=>{const serialized=String(value);try{localStorage.setItem(key,serialized);if(localStorage.getItem(key)!==serialized)throw new Error('Browser storage did not confirm the saved value.');return true;}catch(error){const message=`SETTING NOT SAVED / ${String(error?.message||'browser storage unavailable').slice(0,120)}. Export important work before closing.`;try{const status=$('[data-retro-desktop-message]',root);if(status)status.textContent=message;}catch(_){}return false;}};
    const getItem=id=>state.items[id]||baseItems[id]||null;
    const normalizeSavedItem=(id,item)=>{
      if(!item)return item;
      // Saved and imported records are untrusted data. Rarity is displayed in an
      // HTML template, so normalize it at the data boundary as well as escaping
      // it at the renderer. This closes the crafted-backup persistent-XSS path.
      const safeItem={...item,rarity:['common','uncommon','rare','legendary'].includes(item.rarity)?item.rarity:'common'};
      if(String(id).startsWith('experiment-')||item.origin==='foundry experiment'||item.kind==='experiment'){
        const names=Array.isArray(item.recipeInputs)?item.recipeInputs.map(x=>baseItems[x]?.name||state.items[x]?.name||x):[];
        return {...safeItem,kind:'experiment',family:'experiment',origin:'foundry experiment',name:/^Experiment:/i.test(item.name||'')?item.name:`Experiment: ${item.name||names.join(' + ')||'Unknown pairing'}`,summary:item.summary||'An unverified kitchen experiment, not a tested dish or recipe.',method:'This pairing has no verified recipe in the Foundry. Treat it as an experiment only; do not use it as cooking instructions. Check ingredient compatibility, allergens and food-safety guidance before preparing anything.'};
      }
      return safeItem;
    };
    const allItems=()=>state.known.map(getItem).filter(Boolean);
    const setFeedback=msg=>{const el=$f('[data-food-feedback]');if(el)el.textContent=msg;};
    let lastPersistedState=null,stateRawSnapshot=null,stateStorageReadOnly=false,initialPersistenceNeeded=false;
    let nourishmentReady=false,persistPendingCount=0,persistQueue=Promise.resolve();
    const NOURISH_PANTRY_LOCK='curioid:nourish:pantry:v2';
    const setNourishBusy=()=>{
      const busy=!nourishmentReady||persistPendingCount>0||stateStorageReadOnly;
      root.inert=busy;
      if(busy)root.setAttribute('aria-busy','true');else root.removeAttribute('aria-busy');
    };
    const restoreLastPersistedState=()=>{if(lastPersistedState){try{state=JSON.parse(lastPersistedState);}catch(_){}}};
    const markPantryReadOnly=message=>{stateStorageReadOnly=true;restoreLastPersistedState();setFeedback(message);setNourishBusy();};
    const persist=()=>{
      persistPendingCount++;
      setNourishBusy();
      const operation=persistQueue.then(async()=>{
        if(stateStorageReadOnly){restoreLastPersistedState();setFeedback('Food Foundry storage is read-only because the original pantry data could not be verified. No changes were saved. Preserve browser storage and recover from a known-good backup.');return false;}
        const locks=window.navigator?.locks;
        if(!locks||typeof locks.request!=='function'){
          markPantryReadOnly('This browser cannot safely coordinate Food Foundry pantry saves across tabs. No changes were saved. Use a browser with Web Locks support, or close and reopen the OS in a supported browser.');return false;
        }
        let controller=null,timeout=0,serialized=null;
        try{
          serialized=JSON.stringify({...state,version:2});
          if(typeof serialized!=='string'||serialized.length>8_000_000)throw new Error('The pantry backup exceeds the safe storage limit.');
        }catch(error){markPantryReadOnly(`Food Foundry could not prepare the save (${error.message||'serialization failed'}). The previous saved state was preserved and editing is paused until the data issue is resolved.`);return false;}
        try{
          controller=new window.AbortController();
          timeout=window.setTimeout(()=>controller.abort(),5000);
          const saved=await locks.request(NOURISH_PANTRY_LOCK,{mode:'exclusive',signal:controller.signal},async lock=>{
            if(!lock)throw new Error('The pantry save lock was unavailable.');
            if(stateStorageReadOnly)throw new Error('The pantry changed in another tab.');
            const previousRaw=localStorage.getItem(KEY);
            if(previousRaw!==stateRawSnapshot)throw new Error('The pantry changed in another tab. Reload Food Foundry before editing again.');
            // Commit the current state only after this tab owns the origin-wide lock.
            serialized=JSON.stringify({...state,version:2});
            if(typeof serialized!=='string'||serialized.length>8_000_000)throw new Error('The pantry backup exceeds the safe storage limit.');
            localStorage.setItem(KEY,serialized);
            if(localStorage.getItem(KEY)!==serialized)throw new Error('Saved pantry did not match the verified copy.');
            stateRawSnapshot=serialized;lastPersistedState=serialized;return true;
          });
          if(saved===true)return true;
          throw new Error('The pantry save lock did not complete.');
        }catch(error){
          let currentRaw=null,readVerified=false;
          try{currentRaw=localStorage.getItem(KEY);readVerified=true;}catch(_){ }
          if(readVerified&&typeof serialized==='string'&&currentRaw===serialized){
            try{if(localStorage.getItem(KEY)===serialized){stateRawSnapshot=serialized;lastPersistedState=serialized;return true;}}catch(_){ }
          }
          markPantryReadOnly(`Food Foundry could not safely commit its pantry (${String(error?.message||error).slice(0,160)}). No competing copy was overwritten. Editing is paused; preserve the latest pantry data before reloading.`);
          return false;
        }finally{if(timeout)window.clearTimeout(timeout);}
      });
      persistQueue=operation.then(()=>undefined,()=>undefined);
      return operation.finally(()=>{persistPendingCount=Math.max(0,persistPendingCount-1);setNourishBusy();});
    };
    function handlePantryStorageChange(event){
      const cleared=event.key===null;
      if((cleared||event.key===KEY&&event.newValue!==stateRawSnapshot)&&!stateStorageReadOnly)
        markPantryReadOnly(cleared?'Browser storage was cleared in another tab. Food Foundry is now read-only so this older in-memory copy cannot recreate deleted data.':'The Food Foundry pantry changed in another browser tab. This copy is now read-only to prevent overwriting it. Preserve the newer copy, then reload Food Foundry.');
      if((cleared||event.key===ICON_LAYOUT_KEY&&event.newValue!==iconLayoutRawSnapshot)&&!iconLayoutReadOnly){
        iconLayoutReadOnly=true;iconLayout=JSON.parse(JSON.stringify(iconLayoutPersistedState));
        setFeedback('Food Foundry saved app layout preferences changed in another browser tab. This tab can only make session-only layout changes until reloaded.');
        const control=$f('[data-food-icon-mode]');if(control)control.disabled=true;
      }
    }
    function normalizeTrashArchive(value){
      if(value===undefined)return[];
      if(!Array.isArray(value)||value.length>100)throw new Error('The Trashcan archive is malformed or exceeds 100 deletion batches.');
      let totalItems=0;
      return value.map(batch=>{
        if(!isPlainRecord(batch)||typeof batch.id!=='string'||!/^trash-[a-z0-9-]{3,80}$/i.test(batch.id)||!Number.isFinite(Number(batch.removedAt))||!Array.isArray(batch.items)||batch.items.length<1||batch.items.length>MAX_FOOD_RECORDS||!Array.isArray(batch.pairs)||batch.pairs.length>MAX_FOOD_PAIRS||!Array.isArray(batch.log)||batch.log.length>250)throw new Error('A Trashcan deletion record is invalid.');
        totalItems+=batch.items.length;if(totalItems>MAX_FOOD_RECORDS)throw new Error('The Trashcan contains too many recoverable items. Empty old batches or export a backup first.');
        const seen=new Set();
        const items=batch.items.map(record=>{
          if(!isPlainRecord(record)||typeof record.id!=='string'||!record.id||record.id.length>128||seen.has(record.id)||typeof record.known!=='boolean'||typeof record.custom!=='boolean'||typeof record.pinned!=='boolean'||typeof record.workspace!=='boolean'||typeof record.base!=='boolean'||!isPlainRecord(record.item)||record.item.id!==record.id||typeof record.item.name!=='string')throw new Error('A Trashcan item is malformed.');
          seen.add(record.id);
          const item={...record.item,name:cleanText(record.item.name,100),summary:cleanText(record.item.summary||'',1000),method:cleanText(record.item.method||'',4000),recipeInputs:Array.isArray(record.item.recipeInputs)?record.item.recipeInputs.slice(0,8):[],sourceIngredients:Array.isArray(record.item.sourceIngredients)?record.item.sourceIngredients.slice(0,30):[],flavorProfile:isPlainRecord(record.item.flavorProfile)?normalizeFlavorProfile(record.item.flavorProfile):undefined};
          return{id:record.id,item:record.base?{...baseItems[record.id]}:normalizeSavedItem(record.id,item),known:record.known,custom:record.custom,pinned:record.pinned,workspace:record.workspace,base:record.base};
        });
        const pairs=batch.pairs.map(entry=>{if(!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=='string'||entry[0].length>260||typeof entry[1]!=='string'||entry[1].length>128)throw new Error('A Trashcan discovery link is malformed.');return[entry[0],entry[1]];});
        const log=batch.log.map(entry=>{if(!isPlainRecord(entry)||typeof entry.a!=='string'||typeof entry.b!=='string'||typeof entry.result!=='string')throw new Error('A Trashcan journal record is malformed.');return{...entry};});
        return{id:batch.id,removedAt:Number(batch.removedAt),items,pairs,log};
      });
    }
    function cloneFoodState(){return JSON.parse(JSON.stringify(state));}
    async function restoreTrashBatch(batchId){
      const batch=state.trash.find(item=>item.id===batchId);if(!batch)return false;
      const previous=cloneFoodState();let restored=0,skipped=0;
      for(const record of batch.items){
        const id=record.id;
        if(state.known.includes(id)||(!record.base&&state.items[id])){skipped++;continue;}
        if(record.base){if(!baseItems[id]){skipped++;continue;}}
        else state.items[id]=normalizeSavedItem(id,{...record.item});
        if(record.known&&!state.known.includes(id))state.known.push(id);
        if(record.custom&&!state.custom.includes(id))state.custom.push(id);
        if(record.pinned&&!state.pinned.includes(id))state.pinned.push(id);
        if(record.workspace&&!state.workspace.includes(id))state.workspace.push(id);
        restored++;
      }
      const active=new Set(state.known);
      for(const [pair,result] of batch.pairs){const ids=pair.split('::');if(ids.length===2&&ids.every(id=>active.has(id))&&active.has(result)&&!Object.prototype.hasOwnProperty.call(state.pairs,pair))state.pairs[pair]=result;}
      for(const entry of batch.log){if(state.log.length<250&&!state.log.some(x=>x.at===entry.at&&x.a===entry.a&&x.b===entry.b&&x.result===entry.result))state.log.push(entry);}
      state.trash=state.trash.filter(item=>item.id!==batchId);
      if(!await persist()){state=previous;return false;}
      selected=[null,null];renderDesktop();drawProgress();refreshOpenApps();
      updateStatus(`Restored ${restored} item${restored===1?'':'s'} from Trash${skipped?`; ${skipped} existing item${skipped===1?' was':'s were'} left unchanged`:''}.`);return true;
    }
    async function permanentlyDeleteTrashBatch(batchId){
      const batch=state.trash.find(item=>item.id===batchId);if(!batch)return false;
      if(!window.confirm(`Permanently delete ${batch.items.length} trashed item${batch.items.length===1?'':'s'}? This cannot be undone.`))return false;
      const previous=cloneFoodState();state.trash=state.trash.filter(item=>item.id!==batchId);
      if(!await persist()){state=previous;return false;}
      refreshOpenApps();updateStatus('Trashcan batch permanently deleted.');return true;
    }
    async function emptyFoodTrash(){
      const count=state.trash.reduce((sum,batch)=>sum+batch.items.length,0);if(!count){updateStatus('Trashcan is already empty.');return false;}
      if(!window.confirm(`Permanently delete all ${count} trashed item${count===1?'':'s'}? This cannot be undone.`))return false;
      const previous=cloneFoodState();state.trash=[];if(!await persist()){state=previous;return false;}refreshOpenApps();updateStatus(`Trashcan emptied. ${count} recoverable item${count===1?' was':'s were'} permanently removed.`);return true;
    }
    async function clearFoodDesktopShortcuts(){
      const ingredientIds=state.workspace.filter(id=>getItem(id)?.kind!=='tool');
      if(!ingredientIds.length){updateStatus('The desktop has no ingredient shortcuts to clear. Your pantry and recipes are unchanged.');return false;}
      if(!window.confirm(`Remove all ${ingredientIds.length} ingredient shortcut${ingredientIds.length===1?'':'s'} from the desktop? Your pantry, discoveries, recipes, Flavor and applications will remain untouched.`))return false;
      const previous=cloneFoodState(),removed=new Set(ingredientIds);state.workspace=state.workspace.filter(id=>getItem(id)?.kind==='tool');selected=[null,null];
      if(!await persist()){state=previous;renderDesktop();return false;}
      iconLayout.itemPositions=Object.fromEntries(Object.entries(iconLayout.itemPositions||{}).filter(([id])=>!removed.has(id)));
      const layoutSaved=await saveFoodIconLayout();renderDesktop();drawProgress();refreshOpenApps();
      updateStatus(`Cleared ${ingredientIds.length} ingredient shortcut${ingredientIds.length===1?'':'s'} from the desktop. Pantry ingredients, recipes, discoveries, Flavor and applications were preserved.${layoutSaved?'':' Desktop positions could not be updated; reload before rearranging icons.'}`);return true;
    }
    function restore(){
      let primaryRaw=null;
      try{primaryRaw=localStorage.getItem(KEY);stateRawSnapshot=primaryRaw;}
      catch(error){stateStorageReadOnly=true;setFeedback(`Food Foundry could not read its saved pantry (${error.message||'storage unavailable'}). The existing data was not replaced. Editing is disabled until recovery.`);return;}
      let saved=null;
      if(primaryRaw!==null){
        try{saved=JSON.parse(primaryRaw);}catch(error){stateStorageReadOnly=true;setFeedback(`The saved Food Foundry pantry is damaged (${error.message||'invalid JSON'}). Its original bytes were left untouched. Recover or export browser storage before resetting anything.`);return;}
        if(!isPlainRecord(saved)||saved.version!==2||!Array.isArray(saved.known)||!isPlainRecord(saved.items)||!isPlainRecord(saved.pairs)){
          stateStorageReadOnly=true;setFeedback('The saved Food Foundry pantry uses an unsupported or incomplete format. Its original data was preserved and editing is disabled.');return;
        }
        const boundedArray=(value,max,label,validator)=>{
          if(value===undefined)return[];
          if(!Array.isArray(value)||value.length>max||!value.every(validator))throw new Error(`Invalid ${label} collection.`);
          return value;
        };
        try{
          if(Object.keys(saved.items).length>MAX_FOOD_RECORDS||Object.keys(saved.pairs).length>MAX_FOOD_PAIRS||saved.known.length>MAX_FOOD_RECORDS)throw new Error('The saved pantry exceeds a supported record limit.');
          for(const [id,item] of Object.entries(saved.items)){
            if(!id||!isPlainRecord(item)||item.id!==id||typeof item.name!=='string'||item.name.length>500)throw new Error('A saved pantry item is malformed.');
            if(item.recipeInputs!==undefined&&(!Array.isArray(item.recipeInputs)||item.recipeInputs.length>8||!item.recipeInputs.every(x=>typeof x==='string')))throw new Error('A saved recipe has invalid ingredient references.');
            if(item.sourceIngredients!==undefined&&(!Array.isArray(item.sourceIngredients)||item.sourceIngredients.length>30||!item.sourceIngredients.every(x=>typeof x==='string')))throw new Error('A saved recipe has invalid source references.');
          }
          boundedArray(saved.known,MAX_FOOD_RECORDS,'known item',x=>typeof x==='string'&&x.length<=120);
          boundedArray(saved.log,250,'activity log',x=>isPlainRecord(x)&&typeof x.result==='string'&&typeof x.a==='string'&&typeof x.b==='string');
          boundedArray(saved.custom,MAX_FOOD_RECORDS,'custom item',x=>typeof x==='string'&&x.length<=120);
          boundedArray(saved.pinned,500,'pinned item',x=>typeof x==='string'&&x.length<=120);
          boundedArray(saved.workspace,500,'kitchen item',x=>typeof x==='string'&&x.length<=120);
          boundedArray(saved.shopping,500,'shopping list',x=>isPlainRecord(x)&&typeof x.text==='string'&&x.text.length<=1000);
          normalizeTrashArchive(saved.trash);
          if(saved.xp!==undefined&&(!Number.isFinite(Number(saved.xp))||Number(saved.xp)<0))throw new Error('The saved progress value is invalid.');
          if(saved.dailyQuest!==undefined&&(!isPlainRecord(saved.dailyQuest)||Object.keys(saved.dailyQuest).some(k=>!['date','progress','rewarded'].includes(k))||typeof saved.dailyQuest.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(saved.dailyQuest.date)||!Number.isInteger(saved.dailyQuest.progress)||saved.dailyQuest.progress<0||saved.dailyQuest.progress>2||typeof saved.dailyQuest.rewarded!=='boolean'||(saved.dailyQuest.rewarded!==(saved.dailyQuest.progress===2))))throw new Error('The saved daily experiment progress is invalid.');
          if(saved.game!==undefined&&(!isPlainRecord(saved.game)||(saved.game.schemaVersion!==1)||!Number.isFinite(Number(saved.game.flavor))||!Number.isFinite(Number(saved.game.lifetimeFlavor))||!Number.isFinite(Number(saved.game.passiveBase))||!Array.isArray(saved.game.paidPairs)||saved.game.paidPairs.length>MAX_FOOD_PAIRS||!Array.isArray(saved.game.ownedRules)||saved.game.ownedRules.length>FOOD_KITCHEN_RULES.length||!Array.isArray(saved.game.equippedRules)||saved.game.equippedRules.length>5))throw new Error('The saved Kitchen Market progress is malformed.');
          if(Object.prototype.hasOwnProperty.call(saved,'expedition')&&(!isPlainRecord(saved.expedition)||saved.expedition.schemaVersion!==1))throw new Error('The saved Expedition progress is malformed.');
        }catch(error){stateStorageReadOnly=true;setFeedback(`The saved Food Foundry pantry failed validation (${error.message}). The original bytes were preserved and editing is disabled.`);return;}
        state.items=Object.fromEntries(Object.entries(saved.items).map(([id,item])=>[id,{...item,name:cleanText(item.name,100),summary:cleanText(item.summary||'',1000),method:cleanText(item.method||'',4000),recipeInputs:Array.isArray(item.recipeInputs)?item.recipeInputs.slice(0,8):[],sourceIngredients:Array.isArray(item.sourceIngredients)?item.sourceIngredients.slice(0,30):[],flavorProfile:item.flavorProfile&&typeof item.flavorProfile==='object'?normalizeFlavorProfile(item.flavorProfile):undefined}]));
        state.known=[...new Set(saved.known)];
        for(const [id,item] of Object.entries(state.items))state.items[id]=normalizeSavedItem(id,item);
        state.pairs={...saved.pairs};
        state.log=(saved.log||[]).slice(-250);
        state.xp=Math.max(0,Number(saved.xp)||0);
        state.custom=(saved.custom||[]).slice(-MAX_FOOD_RECORDS);
        state.pinned=(saved.pinned||[]).slice(0,500);
        state.workspace=(saved.workspace||[]).slice(0,500);
        state.shopping=(saved.shopping||[]).slice(0,500).map(x=>({id:cleanText(x.id||uid(),60),text:cleanText(x.text,100),done:Boolean(x.done)}));
        state.trash=normalizeTrashArchive(saved.trash||[]);
        state.dailyQuest=saved.dailyQuest?{date:saved.dailyQuest.date,progress:saved.dailyQuest.progress,rewarded:saved.dailyQuest.rewarded}:{date:foodLocalDayKey(),progress:0,rewarded:false};
        if(Object.prototype.hasOwnProperty.call(saved,'expedition'))state.expedition=saved.expedition;
        else{state.expedition=createEmptyExpeditionStore();initialPersistenceNeeded=true;}
      }else{
        let legacyRaw=null,legacy=null;
        try{legacyRaw=localStorage.getItem(OLD_KEY);}catch(error){stateStorageReadOnly=true;setFeedback(`Food Foundry could not inspect its older cookbook (${error.message||'storage unavailable'}). No new pantry was created.`);return;}
        if(legacyRaw!==null){
          try{legacy=JSON.parse(legacyRaw);}catch(error){stateStorageReadOnly=true;setFeedback(`The older Food Foundry cookbook is damaged (${error.message||'invalid JSON'}). Its original bytes were left untouched.`);return;}
          if(!isPlainRecord(legacy)||!Array.isArray(legacy.recipes)||legacy.recipes.length>200||!legacy.recipes.every(r=>isPlainRecord(r)&&typeof r.name==='string'&&Array.isArray(r.ingredients)&&r.ingredients.length<=8&&String(r.id||'').startsWith('found-'))){stateStorageReadOnly=true;setFeedback('The older Food Foundry cookbook has an unsupported or damaged format. It was preserved without replacement.');return;}
          legacy.recipes.slice(0,200).forEach((r,i)=>{
            const id=`legacy-${i}-${slug(r.name)}`;
            state.items[id]={id,name:cleanText(r.name,70),family:'dish',kind:'dish',summary:cleanText(r.summary||'A recipe carried forward from your earlier cookbook.'),method:cleanText(r.method||'Prepare the ingredients using the method in your earlier discovery.',500),recipeInputs:r.ingredients.slice(0,8),depth:1,rarity:'uncommon',origin:'legacy',createdAt:Date.now()-i};
            state.known.push(id);
          });
          initialPersistenceNeeded=true;
        }else{
          stateRawSnapshot=null;
          initialPersistenceNeeded=true;
        }
      }
      if(!state.dailyQuest)state.dailyQuest={date:foodLocalDayKey(),progress:0,rewarded:false}; // Legacy field only: preserve old data, never reset or use it for daily gameplay.
      state.known=[...new Set(['bacon','apple',...state.known])];
      for(const [k,id] of Object.entries(state.pairs))if(typeof id!=='string'||!getItem(id))delete state.pairs[k];
      const needsKitchenMigration=!isPlainRecord(saved?.game);
      state.game=normalizeKitchenGame(saved?.game,state.pairs,state.items);
      if(needsKitchenMigration&&!stateStorageReadOnly)initialPersistenceNeeded=true;
      if(upgradeKnownExperiments()>0)initialPersistenceNeeded=true;
      state.pinned=state.pinned.filter(id=>Boolean(getItem(id)));
      state.workspace=[...new Set((state.workspace||[]).filter(id=>Boolean(getItem(id))))];
      if(!stateStorageReadOnly&&primaryRaw!==null){try{if(JSON.stringify({...state,version:2})!==primaryRaw)initialPersistenceNeeded=true;}catch(_){stateStorageReadOnly=true;setFeedback('The normalized Food Foundry pantry could not be safely compared with its saved copy. Editing is disabled until recovery.');}}
    }
    function foodEmoji(item){
      const id=item?.id||'';
      const icons={tomato:'🍅',potato:'🥔',onion:'🧅',garlic:'🧄',carrot:'🥕',spinach:'🥬',mushroom:'🍄',eggplant:'🍆',zucchini:'🥒',pepper:'🫑',chilli:'🌶️',lemon:'🍋',orange:'🍊',apple:'🍎',pear:'🍐',cabbage:'🥬',corn:'🌽',peas:'🫛',broccoli:'🥦',pumpkin:'🎃',beet:'🫜',cucumber:'🥒',olive:'🫒',banana:'🍌',herbs:'🌿',rice:'🍚',pasta:'🍝',flour:'🌾',bread:'🍞',oats:'🥣',lentil:'🫘',chickpea:'🫘',bean:'🫘',egg:'🥚',chicken:'🍗',fish:'🐟',sardine:'🐟',tuna:'🐟',tofu:'🧊',yogurt:'🥛',cheese:'🧀',butter:'🧈',oil:'🫒',soy:'🍶',vinegar:'🧪',honey:'🍯',sugar:'🧂',cocoa:'🍫',nuts:'🥜',sesame:'🌱',coconut:'🥥',cinnamon:'🪵',cumin:'🌿',paprika:'🫙',peppercorn:'⚫',salt:'🧂',ginger:'🫚',curry:'🍛',thyme:'🌿',oregano:'🌿',basil:'🌿',mint:'🌿',vanilla:'🌼',water:'💧',heat:'🔥',milk:'🥛',yeast:'🧫',stock:'🍵',tahini:'🥣',celery:'🥬',leek:'🥬',avocado:'🥑',strawberry:'🍓',blueberry:'🫐',mango:'🥭',pineapple:'🍍',kale:'🥬',shallot:'🧅',chives:'🌿',cornstarch:'🥣','oat-milk':'🥛','garlic-powder':'🧄',grape:'🍇',date:'🌴',dill:'🌿',parsley:'🌿',rosemary:'🌿','bay-leaf':'🍃',feta:'🧀',mozzarella:'🧀',parmesan:'🧀',cream:'🥛',ricotta:'🧀',beef:'🥩',pork:'🥩',shrimp:'🦐',bacon:'🥓',sausage:'🌭',breadcrumbs:'🍞',semolina:'🌾','tomato-paste':'🥫','baking-powder':'🧂','baking-soda':'🧂',mustard:'🟡','maple-syrup':'🍁',jam:'🍓',chocolate:'🍫','almond':'🥜','sweet-potato':'🍠',cauliflower:'🥦',asparagus:'🌿','green-bean':'🫛',lettuce:'🥬',rocket:'🥬',radish:'🌶️','spring-onion':'🧅','black-bean':'🫘','kidney-bean':'🫘',quinoa:'🌾',couscous:'🌾',bulgur:'🌾',cornmeal:'🌽',salmon:'🐟',turkey:'🍗',lamb:'🥩',ham:'🥓',walnut:'🌰',pistachio:'🥜','peanut-butter':'🥜','cream-cheese':'🧀',halloumi:'🧀','sour-cream':'🥛',tea:'🍵',coffee:'☕','coconut-milk':'🥥','balsamic-vinegar':'🧪',capers:'🫒',miso:'🥣',nutmeg:'🪵',dough:'🥣',flatbread:'🫓','risen-dough':'🍞','loaf-bread':'🍞',hummus:'🥣',falafel:'🧆'};
      if(icons[id])return icons[id];
      if(item?.kind==='experiment')return '🧪';if(item?.kind==='dish')return '🍲';if(item?.kind==='component')return '🥣';
      if(/fruit/i.test(item?.family||''))return '🍓';if(/protein/i.test(item?.family||''))return '🍗';if(/dairy/i.test(item?.family||''))return '🧀';if(/grain/i.test(item?.family||''))return '🌾';if(/spice/i.test(item?.family||''))return '🌶️';if(/liquid/i.test(item?.family||''))return '💧';return '✧';
    }
    function itemKindLabel(item){return item?.kind==='dish'?'FINISHED DISH':item?.kind==='component'?'PREPARED':item?.kind==='experiment'?'KITCHEN EXPERIMENT':item?.kind==='tool'?'KITCHEN TOOL':'INGREDIENT';}
    function desktopIds(){
      return [...new Set(state.workspace||[])].map(getItem).filter(Boolean);
    }
    async function addWorkspaceItem(id){
      const item=getItem(id);if(!item)return false;
      state.workspace=Array.isArray(state.workspace)?state.workspace:[];
      if(state.workspace.includes(id)){updateStatus(`${item.name} is already on the desktop.`);return false;}
      state.workspace.push(id);state.pinned=[...new Set([...(state.pinned||[]),id])];if(!await persist())return false;renderDesktop();refreshOpenApps();updateStatus(`${item.name} added to the desktop. Place another item beside it to combine.`);return true;
    }
    const flavorKeys=['savory','sweet','sour','bitter','salty','umami','spicy','aromatic'];
    const flavorLabels={savory:'Savory',sweet:'Sweet',sour:'Sour',bitter:'Bitter',salty:'Salty',umami:'Umami',spicy:'Spicy',aromatic:'Aromatic'};
    const familyFlavor={
      produce:{savory:16,sweet:13,sour:8,bitter:8,salty:2,umami:18,spicy:3,aromatic:32},
      fruit:{savory:3,sweet:48,sour:20,bitter:3,salty:1,umami:2,spicy:1,aromatic:22},
      grain:{savory:13,sweet:9,sour:2,bitter:2,salty:5,umami:10,spicy:1,aromatic:58},
      legume:{savory:19,sweet:7,sour:3,bitter:3,salty:4,umami:33,spicy:2,aromatic:29},
      protein:{savory:22,sweet:2,sour:1,bitter:2,salty:8,umami:43,spicy:1,aromatic:21},
      dairy:{savory:14,sweet:20,sour:7,bitter:2,salty:12,umami:22,spicy:1,aromatic:22},
      pantry:{savory:13,sweet:13,sour:12,bitter:6,salty:12,umami:18,spicy:3,aromatic:23},
      spice:{savory:8,sweet:7,sour:9,bitter:9,salty:2,umami:7,spicy:27,aromatic:41},
      liquid:{savory:10,sweet:5,sour:12,bitter:3,salty:13,umami:18,spicy:1,aromatic:48}
    };
    const ingredientFlavor={
      salt:{salty:88,savory:2,umami:4,aromatic:6},soy:{umami:34,salty:28,savory:22,aromatic:16},miso:{umami:48,salty:18,savory:18,aromatic:18},honey:{sweet:76,aromatic:18,savory:3,sour:3},'maple-syrup':{sweet:72,aromatic:22,savory:3,bitter:3},sugar:{sweet:91,aromatic:4,savory:2,sour:3},chilli:{spicy:76,aromatic:16,savory:5,sour:3},cocoa:{bitter:36,sweet:22,aromatic:28,savory:8,sour:6},chocolate:{sweet:44,bitter:24,aromatic:24,savory:4,sour:4},lemon:{sour:67,aromatic:22,sweet:6,bitter:3,salty:2},lime:{sour:69,aromatic:20,sweet:5,bitter:4,salty:2},vinegar:{sour:78,aromatic:11,salty:4,savory:4,sweet:3},'balsamic-vinegar':{sour:46,sweet:27,aromatic:16,umami:7,salty:4},garlic:{savory:31,aromatic:48,umami:15,spicy:4},onion:{savory:26,sweet:20,aromatic:35,umami:16,sour:3},ginger:{spicy:30,aromatic:48,sweet:8,savory:10,sour:4},cinnamon:{sweet:34,aromatic:52,bitter:8,spicy:6},vanilla:{sweet:48,aromatic:45,bitter:4,savory:3},coffee:{bitter:61,aromatic:27,sour:7,sweet:3},mustard:{spicy:37,sour:22,aromatic:24,savory:12,salty:5},tahini:{savory:24,umami:22,aromatic:31,bitter:12,salty:11},'peanut-butter':{savory:28,sweet:17,umami:22,aromatic:23,salty:10},mint:{aromatic:64,sweet:8,sour:8,savory:10,bitter:10},basil:{aromatic:61,savory:17,sweet:7,umami:10,bitter:5},rosemary:{aromatic:52,savory:24,bitter:13,umami:8,sour:3},paprika:{aromatic:40,savory:20,spicy:24,sweet:8,umami:8},cumin:{aromatic:38,savory:25,spicy:13,umami:18,bitter:4},feta:{salty:28,sour:18,savory:20,umami:22,aromatic:10},parmesan:{umami:42,salty:27,savory:18,aromatic:9,bitter:2},strawberry:{sweet:64,sour:20,aromatic:12,bitter:2,salty:2},orange:{sweet:38,sour:34,aromatic:24,bitter:3,salty:1},apple:{sweet:44,sour:27,aromatic:21,bitter:5,salty:3},tomato:{umami:31,savory:20,sour:18,sweet:15,aromatic:13,salty:3},mushroom:{umami:48,savory:24,aromatic:20,bitter:5,sour:3},olive:{salty:26,savory:21,umami:17,aromatic:28,bitter:8}
    };
    function normalizeFlavorProfile(raw){
      const values=flavorKeys.map(key=>Math.max(0,Number(raw?.[key])||0));
      const total=values.reduce((a,b)=>a+b,0)||1;
      const scaled=values.map(v=>v/total*100),floors=scaled.map(Math.floor);
      let left=100-floors.reduce((a,b)=>a+b,0);
      const order=scaled.map((v,i)=>({i,frac:v-floors[i]})).sort((a,b)=>b.frac-a.frac||a.i-b.i);
      for(let i=0;i<left;i++)floors[order[i%order.length].i]++;
      return Object.fromEntries(flavorKeys.map((key,i)=>[key,floors[i]]));
    }
    function sourceIdsForItem(item,seen=new Set()){
      if(!item||!item.id||seen.has(item.id))return[];
      seen.add(item.id);
      const direct=Array.isArray(item.sourceIngredients)&&item.sourceIngredients.length?item.sourceIngredients:(Array.isArray(item.recipeInputs)?item.recipeInputs:[]);
      if(!direct.length)return item.kind==='tool'?[]:[item.id];
      const result=[];
      for(const id of direct){const part=getItem(id);if(part&&part.kind!=='tool'){const nested=(part.kind==='ingredient'||baseItems[id])?[id]:sourceIdsForItem(part,seen);result.push(...nested);}}
      return [...new Set(result)].slice(0,30);
    }
    function flavorProfileForItem(item){
      const ids=sourceIdsForItem(item),sum=Object.fromEntries(flavorKeys.map(key=>[key,0]));
      if(!ids.length)return normalizeFlavorProfile(familyFlavor.pantry);
      const roleWeight={protein:3,produce:3,grain:2.6,legume:2.7,fruit:2.3,dairy:1.8,liquid:1.5,pantry:.7,spice:.35};
      const ingredientWeight={salt:.12,sugar:.35,honey:.55,'maple-syrup':.55,oil:.25,soy:.55,vinegar:.35,'balsamic-vinegar':.35,mustard:.4,chilli:.3,cinnamon:.3,cumin:.3,paprika:.35,ginger:.4,vanilla:.25,mint:.3,basil:.3,rosemary:.3,thyme:.25,oregano:.3,dill:.25,parsley:.3};
      let totalWeight=0;
      ids.forEach(id=>{const ingredient=getItem(id),family=ingredient?.family||'pantry',base=familyFlavor[family]||familyFlavor.pantry,specific=ingredientFlavor[id],vector=specific?normalizeFlavorProfile(specific):base,weight=ingredientWeight[id]??roleWeight[family]??.7;totalWeight+=weight;flavorKeys.forEach(key=>sum[key]+=vector[key]*weight);});
      flavorKeys.forEach(key=>sum[key]/=Math.max(.01,totalWeight));
      return normalizeFlavorProfile(sum);
    }
    function familyOf(item){
      if(!item)return'pantry';
      if(item.family&&!['prepared','dish','experiment','shared-reference'].includes(item.family))return item.family;
      const ids=sourceIdsForItem(item);const families=ids.map(id=>getItem(id)?.family).filter(Boolean);
      return families[0]||'pantry';
    }
    const FOOD_NOTE_PAIRS=[['produce','spice'],['grain','dairy'],['fruit','dairy'],['protein','produce'],['legume','produce'],['grain','protein'],['pantry','spice'],['fruit','grain']];
    const FOOD_NOTE_NAMES={produce:'Produce',spice:'Spice',grain:'Grain',dairy:'Dairy',fruit:'Fruit',protein:'Protein',legume:'Legumes',pantry:'Pantry',liquid:'Liquid'};
    const FOOD_SLOT_COSTS=[0,0,280,1200,4200];
    const FOOD_LINE_COOK_COSTS=[125,300,650,1300,2600];
    const FOOD_MILESTONES=[{count:5,reward:30,label:'First five pairings'},{count:15,reward:75,label:'Curious palate'},{count:35,reward:180,label:'Kitchen explorer'},{count:75,reward:420,label:'Flavour architect'},{count:150,reward:900,label:'Discovery specialist'},{count:300,reward:1800,label:'Master of combinations'},{count:600,reward:3600,label:'The full pantry'}];
    const FOOD_KITCHEN_RULES=[
      {id:'garden-glow',name:'Garden Glow',cost:55,type:'addRatio',value:.35,desc:'Add 35% of the base payout when Produce or Fruit is involved.',test:c=>c.families.has('produce')||c.families.has('fruit')},
      {id:'spice-cabinet',name:'Spice Cabinet',cost:70,type:'addRatio',value:.3,desc:'Add 30% of the base payout when a Spice ingredient is involved.',test:c=>c.families.has('spice')},
      {id:'layered-pantry',name:'Layered Pantry',cost:95,type:'addDepth',value:12,desc:'Add 12 Flavor for each level of recipe depth.',test:c=>true},
      {id:'balanced-pair',name:'Balanced Pair',cost:150,type:'mult',value:1.3,desc:'1.30× when the two ingredients come from different families.',test:c=>c.leftFamily!==c.rightFamily},
      {id:'rare-table',name:'Rare Table',cost:240,type:'mult',value:1.55,desc:'1.55× for Rare or Legendary discoveries.',test:c=>c.rarity==='rare'||c.rarity==='legendary'},
      {id:'finished-course',name:'Finished Course',cost:300,type:'mult',value:1.25,desc:'1.25× when the new discovery is a finished dish.',test:c=>c.output.kind==='dish'},
      {id:'prepared-layers',name:'Prepared Layers',cost:260,type:'mult',value:1.2,desc:'1.20× when the new discovery is a prepared component.',test:c=>c.output.kind==='component'},
      {id:'deep-discovery',name:'Deep Discovery',cost:420,type:'mult',value:1.4,desc:'1.40× when a discovery reaches depth 4 or higher.',test:c=>c.depth>=4},
      {id:'bright-breakfast',name:'Bright Breakfast',cost:180,type:'mult',value:1.25,desc:'1.25× when Fruit and Grain meet.',test:c=>c.families.has('fruit')&&c.families.has('grain')},
      {id:'hearth-touch',name:'Hearth Touch',cost:210,type:'mult',value:1.2,desc:'1.20× when Heat is part of the combination.',test:c=>c.ids.has('heat')}
    ];
    const foodBaseFlavor=item=>{
      const depth=Math.max(1,Math.min(20,Math.floor(Number(item?.depth)||1)));
      const rarity={common:1,uncommon:1.25,rare:1.7,legendary:2.3}[item?.rarity]||1;
      return Math.max(1,Math.min(100000,Math.floor(12*depth*Math.pow(1.48,depth-1)*rarity)));
    };
    function createLegacyKitchenGame(pairMap=state.pairs,itemMap=state.items){
      const keys=Object.keys(pairMap||{}).filter(key=>foodFusionRules[key]?.kind==='dish').slice(0,MAX_FOOD_PAIRS);
      let passiveBase=0;
      for(const key of keys){const item=itemMap?.[pairMap[key]]||baseItems[pairMap[key]];if(item)passiveBase+=foodBaseFlavor(item)*.006;}
      const welcome=Math.min(1800,keys.length*14);
      return{schemaVersion:1,flavor:welcome,lifetimeFlavor:welcome,passiveBase:Math.min(2500,passiveBase),lineCookLevel:0,slots:2,ownedRules:[],equippedRules:[],paidPairs:keys,claimedMilestones:FOOD_MILESTONES.filter(x=>keys.length>=x.count).map(x=>x.count),note:{families:FOOD_NOTE_PAIRS[0].slice(),complete:false},lastPayout:0};
    }
    function normalizeKitchenGame(raw,pairMap=state.pairs,itemMap=state.items){
      const fresh=createLegacyKitchenGame(pairMap,itemMap);
      if(!isPlainRecord(raw))return fresh;
      const owned=[...new Set((Array.isArray(raw.ownedRules)?raw.ownedRules:[]).filter(id=>FOOD_KITCHEN_RULES.some(card=>card.id===id)))].slice(0,FOOD_KITCHEN_RULES.length);
      const slots=Math.max(2,Math.min(5,Math.floor(Number(raw.slots)||2)));
      const equipped=[...new Set((Array.isArray(raw.equippedRules)?raw.equippedRules:[]).filter(id=>owned.includes(id)))].slice(0,slots);
      const paid=[...new Set([...(Array.isArray(raw.paidPairs)?raw.paidPairs.filter(x=>typeof x==='string'&&x.length<=300&&foodFusionRules[x]?.kind==='dish'):[]),...Object.keys(pairMap||{}).filter(x=>foodFusionRules[x]?.kind==='dish')])].slice(-MAX_FOOD_PAIRS);
      const noteRaw=isPlainRecord(raw.note)?raw.note:{};
      const validFamilies=new Set(Object.keys(FOOD_NOTE_NAMES));
      const noteFamilies=Array.isArray(noteRaw.families)&&noteRaw.families.length===2&&noteRaw.families.every(x=>validFamilies.has(x))?noteRaw.families.slice():FOOD_NOTE_PAIRS[0].slice();
      const claimed=[...new Set((Array.isArray(raw.claimedMilestones)?raw.claimedMilestones:[]).filter(x=>FOOD_MILESTONES.some(m=>m.count===Number(x))).map(Number))];
      // Rebuild passive income from eligible authored dishes; never trust legacy pair totals.
      const eligiblePassive=paid.reduce((sum,key)=>{const item=itemMap?.[pairMap?.[key]];return sum+(item?foodBaseFlavor(item)*.006:0);},0);
      return{schemaVersion:1,flavor:Math.max(0,Math.min(1e12,Number(raw.flavor)||0)),lifetimeFlavor:Math.max(0,Math.min(1e12,Number(raw.lifetimeFlavor)||0)),passiveBase:Math.min(2500,eligiblePassive),lineCookLevel:Math.max(0,Math.min(FOOD_LINE_COOK_COSTS.length,Math.floor(Number(raw.lineCookLevel)||0))),slots,ownedRules:owned,equippedRules:equipped,paidPairs:paid,claimedMilestones:claimed,note:{families:noteFamilies,complete:Boolean(noteRaw.complete)},lastPayout:Math.max(0,Math.min(1e9,Number(raw.lastPayout)||0))};
    }
    function foodFlavorRate(){const game=state.game||createLegacyKitchenGame();return Math.max(0,Math.min(1e7,game.passiveBase*(1+.15*game.lineCookLevel)));}
    function foodFormatFlavor(value){const n=Math.max(0,Number(value)||0),compact=(v,d)=>v.toFixed(d).replace(/\.0+$/,'').replace(/(\.\d)0$/,'$1');return n>=1000000?`${compact(n/1000000,n>=10000000?1:2)}m`:n>=10000?`${compact(n/1000,n>=100000?0:1)}k`:Math.floor(n).toLocaleString();}
    function updateFoodEconomyUI(){
      const game=state.game||createLegacyKitchenGame(),rate=foodFlavorRate(),flavor=foodFormatFlavor(game.flavor);
      const value=$f('[data-food-flavor-value]'),rateNode=$f('[data-food-flavor-rate]'),note=$f('[data-food-note-status]');
      if(value)value.textContent=flavor;if(rateNode)rateNode.textContent=`+${rate<10?rate.toFixed(1):foodFormatFlavor(rate)}/s`;
      if(note){const names=game.note.families.map(x=>FOOD_NOTE_NAMES[x]||x);note.textContent=game.note.complete?`Complete · ${names.join(' + ')}`:`${names.join(' + ')} · no deadline`;}
      const market=$f('[data-food-window="market"]');if(market){const f=market.querySelector('[data-food-market-flavor]'),r=market.querySelector('[data-food-market-rate]');if(f)f.textContent=flavor;if(r)r.textContent=`+${rate<10?rate.toFixed(1):foodFormatFlavor(rate)} Flavor / sec`;market.querySelectorAll('[data-food-rule-buy]').forEach(button=>{const card=FOOD_KITCHEN_RULES.find(x=>x.id===button.dataset.foodRuleBuy);button.disabled=!card||game.flavor<card.cost;});const line=market.querySelector('[data-food-buy-line-cook]'),lineCost=FOOD_LINE_COOK_COSTS[game.lineCookLevel];if(line)line.disabled=lineCost===undefined||game.flavor<lineCost;const slot=market.querySelector('[data-food-buy-rule-slot]'),slotCost=FOOD_SLOT_COSTS[game.slots];if(slot)slot.disabled=slotCost===undefined||game.flavor<slotCost;}
    }
    function rewardKitchenDiscovery(a,b,output,pair){
      const game=state.game||createLegacyKitchenGame(),base=foodBaseFlavor(output);
      // Flavor is reserved for explicitly authored, real dish recipes. Components,
      // generated concepts and open experiments remain discoverable but never pay.
      const authoredRecipe=foodFusionRules[pair];
      if(!authoredRecipe||authoredRecipe.kind!=='dish'||output?.kind!=='dish'||game.paidPairs.includes(pair))
        return{payout:0,base,applied:[],noteBonus:0,milestoneBonus:0,eligible:false};
      const sourceIds=[...new Set([...sourceIdsForItem(a),...sourceIdsForItem(b)])],families=new Set([familyOf(a),familyOf(b),...sourceIds.map(id=>getItem(id)?.family).filter(Boolean)]),ids=new Set([a.id,b.id,...sourceIds]);
      const ctx={a,b,output,depth:Math.max(1,Number(output.depth)||1),rarity:output.rarity||'common',families,ids,leftFamily:familyOf(a),rightFamily:familyOf(b)};
      let additive=base,multiplier=1;const applied=[];
      for(const id of game.equippedRules){const card=FOOD_KITCHEN_RULES.find(x=>x.id===id);if(!card)continue;let matches=false;try{matches=Boolean(card.test(ctx));}catch(_){matches=false;}if(!matches)continue;if(card.type==='addRatio')additive+=Math.floor(base*card.value);else if(card.type==='addDepth')additive+=card.value*ctx.depth;else if(card.type==='mult')multiplier*=card.value;applied.push(card.name);}
      const cardPayout=Math.min(1e8,Math.floor(additive*multiplier));
      game.paidPairs.push(pair);game.passiveBase=Math.min(1e7,game.passiveBase+base*.006);
      let noteBonus=0;
      const requested=game.note.families;
      const noteMatch= !game.note.complete&&((ctx.leftFamily===requested[0]&&ctx.rightFamily===requested[1])||(ctx.leftFamily===requested[1]&&ctx.rightFamily===requested[0]));
      if(noteMatch){noteBonus=Math.floor(base*.5);game.note.complete=true;}
      let milestoneBonus=0;const count=Object.keys(state.pairs).length;
      for(const milestone of FOOD_MILESTONES){if(count>=milestone.count&&!game.claimedMilestones.includes(milestone.count)){game.claimedMilestones.push(milestone.count);milestoneBonus+=milestone.reward;}}
      const payout=Math.min(1e8,cardPayout+noteBonus+milestoneBonus);
      game.flavor=Math.min(1e12,game.flavor+payout);game.lifetimeFlavor=Math.min(1e12,game.lifetimeFlavor+payout);game.lastPayout=payout;
      return{payout,base,applied,noteBonus,milestoneBonus};
    }
    let economyTickInFlight=false;
    async function tickKitchenEconomy(){
      if(economyTickInFlight||persistPendingCount>0)return;
      economyTickInFlight=true;
      try{
        const now=Date.now(),elapsed=Math.max(0,Math.min(2,(now-lastEconomyTick)/1000));lastEconomyTick=now;
        if(stateStorageReadOnly){updateFoodEconomyUI();return;}
        if(document.visibilityState!=='hidden'&&elapsed>0){const rate=foodFlavorRate(),earned=rate*elapsed;if(earned>0){state.game.flavor=Math.min(1e12,state.game.flavor+earned);state.game.lifetimeFlavor=Math.min(1e12,state.game.lifetimeFlavor+earned);economySaveSeconds+=elapsed;if(economySaveSeconds>=5){economySaveSeconds=0;if(!await persist())return;}}}
        updateFoodEconomyUI();
      }finally{economyTickInFlight=false;}
    }
    async function flushKitchenEconomy(){if(economySaveSeconds>0&&!stateStorageReadOnly){economySaveSeconds=0;await persist();}}
    function handleKitchenVisibility(){lastEconomyTick=Date.now();if(document.visibilityState==='hidden')void flushKitchenEconomy();}
    function handleKitchenPageHide(){void flushKitchenEconomy();}
    async function chooseNextKitchenNote(){
      const current=state.game.note.families.join('|'),index=FOOD_NOTE_PAIRS.findIndex(pair=>pair.join('|')===current||pair.slice().reverse().join('|')===current);
      const next=FOOD_NOTE_PAIRS[(index+1+FOOD_NOTE_PAIRS.length)%FOOD_NOTE_PAIRS.length];state.game.note={families:next.slice(),complete:false};
      if(await persist()){updateFoodEconomyUI();const market=$f('[data-food-window="market"]');if(market)renderFoodMarket(market);updateStatus(`New Kitchen Note: ${next.map(x=>FOOD_NOTE_NAMES[x]).join(' + ')}. Complete it whenever you like; it has no deadline.`);}
    }
    function generatedFoodRule(a,b){
      const ids=new Set([a.id,b.id]),families=[familyOf(a),familyOf(b)].sort(),has=(...names)=>names.every(name=>ids.has(name));
      const pairFamilies=families.join('+');let name='',summary='',method='',kind='dish',rarity='uncommon';
      const familyName=(item)=>item.name.toLowerCase();
      const protein=[a,b].find(x=>familyOf(x)==='protein');
      const produce=[a,b].find(x=>familyOf(x)==='produce');
      const fruit=[a,b].find(x=>familyOf(x)==='fruit');
      const grain=[a,b].find(x=>familyOf(x)==='grain');
      const legume=[a,b].find(x=>familyOf(x)==='legume');
      const dairy=[a,b].find(x=>familyOf(x)==='dairy');
      const spice=[a,b].find(x=>familyOf(x)==='spice');
      const pantry=[a,b].find(x=>familyOf(x)==='pantry');
      const heat=ids.has('heat');
      if(has('miso','honey')||has('miso','maple-syrup')){name='Miso-sweet glaze';summary='A glossy sweet-savoury glaze with fermented depth, useful on roasted vegetables, tofu or salmon.';method='Whisk miso with a little honey or maple syrup and warm water until brushable. Taste before adding salt; use as a finishing glaze.';kind='component';}
      else if(has('soy','honey')){name='Honey-soy finishing glaze';summary='A quick glossy glaze balancing salt, sweetness and deep savoury notes.';method='Stir soy sauce with honey and a splash of water. Simmer briefly until lightly syrupy, then brush onto cooked vegetables, tofu or thoroughly cooked protein.';kind='component';}
      else if(has('peanut-butter','soy')){name='Peanut-soy noodle sauce';summary='A creamy, salty and nutty sauce that works especially well with noodles or roasted vegetables.';method='Whisk peanut butter with soy sauce and warm water. Add a little lime or vinegar if available, then loosen to a pourable consistency.';kind='component';}
      else if(has('chocolate','chilli')){name='Chilli-dark chocolate sauce';summary='A bittersweet chocolate sauce with a restrained warm chilli finish. The contrast is intentional, not a mistake.';method='Melt dark chocolate gently with a small amount of cream or water. Add a tiny pinch of chilli, taste, and increase gradually. Serve with fruit or a simple dessert.';kind='component';rarity='rare';}
      else if(has('yogurt','mint')||has('yogurt','garlic')||has('yogurt','dill')){name='Herbed yogurt dip';summary='A cool tangy dip with fresh herbal lift, suitable for vegetables, flatbread or grilled dishes.';method='Stir the herbs or finely grated garlic into yogurt. Add a little salt and lemon if available, then chill briefly.';kind='component';}
      else if(has('tahini','lemon')){name='Lemon tahini dressing';summary='A nutty, tangy dressing that becomes creamy when tahini is whisked with citrus and water.';method='Whisk tahini with lemon juice, then add cold water a little at a time until pale and pourable. Season lightly.';kind='component';}
      else if(heat&&protein){name=`${familyName(protein)} with simple ${familyName(protein)==='fish'?'pan':'roasted'} finish`;summary=`A straightforward cooked ${familyName(protein)} concept. The heat step changes the texture and makes it a finished preparation.`;method='Season to suit the ingredient, then cook using a suitable method until safely cooked through. Follow reliable food-safety guidance for the ingredient and thickness; rest briefly before serving.';}
      else if(heat&&produce){name=`Roasted ${familyName(produce)}`;summary=`A simple roasted ${familyName(produce)} preparation that concentrates its natural sweetness and savoury edges.`;method='Cut into even pieces, coat lightly with oil if available, season, and roast until tender with browned edges. Cooking time depends on the cut size and oven.';}
      else if(heat&&fruit){name=`Warm ${familyName(fruit)} compote`;summary='A gently cooked fruit preparation with concentrated sweetness and softened texture.';method='Chop the fruit and cook gently with a splash of water until it softens. Add spice or a little acid to balance the sweetness if desired.';kind='component';}
      else if(heat&&grain){name=`Toasted ${familyName(grain)} base`;summary='A toasted grain preparation that develops a warmer, nuttier aroma before liquid is added.';method='Toast the dry grain briefly in a suitable pan, then continue with the liquid and cooking method required for that grain. Use the package directions for the liquid ratio and time.';kind='component';}
      else if(heat&&legume){name=`Warm ${familyName(legume)} preparation`;summary='A simple cooked legume base that can become a soup, salad or hearty bowl.';method='Use properly soaked or pre-cooked legumes as appropriate. Simmer until fully tender, following package guidance; dried kidney beans require specific thorough boiling before serving.';kind='component';}
      else if(heat&&spice){name=`Toasted ${familyName(spice)} aroma`;summary='A toasted spice preparation that can deepen aroma before the spice is added to a dish.';method='Warm the spice very briefly in a dry pan or a little suitable fat over gentle heat, stirring constantly. Remove it as soon as it smells fragrant; ground spices burn quickly.';kind='component';}
      else if(heat&&dairy){name=`Warm ${familyName(dairy)} preparation`;summary='A gently heated dairy base. The texture depends on the dairy, so avoid aggressive boiling.';method='Warm slowly over low heat, stirring often. Melt cheese gently or heat milk and cream without boiling. Use immediately in a suitable sauce or topping.';kind='component';}
      else if(heat&&pantry&&ids.has('sugar')){name='Light caramel base';summary='A concentrated caramel component made by carefully heating sugar until it melts and turns amber.';method='Melt sugar slowly in a clean, dry, heavy pan without touching or tasting the hot syrup. Remove from heat at a light amber colour. Hot caramel causes severe burns; this is an idea, not a tested method.';kind='component';rarity='rare';}
      else if(heat&&pantry&&ids.has('chocolate')){name='Melted chocolate base';summary='A smooth melted chocolate component for fruit, baking and desserts.';method='Melt gently using a bowl over barely simmering water or short microwave bursts, stirring often. Keep water away from the chocolate to avoid seizing.';kind='component';}
      else if(heat&&pantry){name=`Warm ${familyName(pantry)} finishing base`;summary='A gently warmed condiment or pantry ingredient that can be loosened into a glaze or finishing sauce.';method='Warm over low heat with a small splash of water, stirring until fluid. Avoid scorching concentrated sugars or salty sauces; taste before seasoning.';kind='component';}
      else if(pairFamilies==='dairy+fruit'){name=`${familyName(fruit)} and ${familyName(dairy)} bowl`;summary='A creamy fruit bowl balancing dairy richness with fruit acidity and sweetness.';method='Spoon the dairy into a bowl, add sliced fruit and finish with a small amount of spice or crunch if available. Keep chilled until serving.';}
      else if(pairFamilies==='fruit+grain'){name=`${familyName(fruit)} breakfast crumble`;summary='A fruit-and-grain concept with soft fruit beneath a toasted or baked grain topping.';method='Soften chopped fruit with a little water. Combine the grain with a small amount of fat or sweetener if available, scatter over the fruit and bake until the topping is cooked and lightly golden. Use a suitable grain preparation.';}
      else if(pairFamilies==='fruit+protein'){name=`${familyName(protein)} with ${familyName(fruit)} relish`;summary='A savoury main with a bright fruit relish. Sweetness and acidity can lift richer proteins, especially pork or poultry.';method='Cook the protein separately using appropriate food-safety guidance. Finely chop the fruit and fold with a little acid, salt and herbs if available; use as a fresh topping.';kind='dish';}
      else if(pairFamilies==='fruit+produce'){name=`${familyName(fruit)} and ${familyName(produce)} bright salad`;summary='A sweet-sour produce pairing. Fruit brings lift while the vegetable adds freshness and texture.';method='Slice both ingredients thinly. Balance with a little acid, salt and oil if available; add herbs or seeds for texture. Chill briefly.';}
      else if(pairFamilies==='fruit+spice'){name=`${familyName(fruit)} spiced fruit preserve`;summary='A fruit preparation that uses warm spice to deepen its aroma without hiding the fruit.';method='Simmer chopped fruit with a splash of water and a small pinch of spice until soft and spoonable. Adjust sweetness or acidity to taste.';kind='component';}
      else if(pairFamilies==='grain+legume'){name=`${familyName(grain)} and ${familyName(legume)} power bowl`;summary='A hearty grain-and-legume base with complementary textures and a satisfying savoury profile.';method='Cook the grain and legumes separately according to their package requirements, then combine with seasoning, herbs and a little dressing.';}
      else if(pairFamilies==='grain+protein'){name=`${familyName(grain)} bowl with ${familyName(protein)}`;summary='A practical grain bowl pairing a filling base with a protein topping.';method='Prepare the grain according to its package directions. Cook the protein thoroughly and safely, then arrange over the grain with any available seasoning or dressing.';}
      else if(pairFamilies==='legume+produce'){name=`${familyName(legume)} and ${familyName(produce)} stew`;summary='A hearty plant-based stew concept: legumes provide body while vegetables add sweetness, acidity and texture.';method='Soften the vegetable, add properly prepared legumes and enough stock or water to make a loose stew. Simmer until the vegetables are tender and season to taste.';}
      else if(pairFamilies==='produce+protein'){name=`${familyName(protein)} and ${familyName(produce)} skillet`;summary='A savoury one-pan meal pairing protein with a vegetable that adds texture and freshness.';method='Cook the protein safely in a suitable pan, add evenly cut vegetables and cook until tender. Season and check that the protein is fully cooked.';}
      else if(pairFamilies==='dairy+produce'){name=`Creamy ${familyName(produce)} bowl`;summary='A creamy vegetable preparation that balances the vegetable’s savoury character with dairy richness.';method='Cook or finely grate the vegetable as appropriate, then fold through the dairy with seasoning. For a warm version, heat gently and avoid boiling if using a delicate dairy product.';}
      else if(pairFamilies==='produce+produce'&&[a.id,b.id].some(id=>['potato','sweet-potato','pumpkin','beet','cauliflower'].includes(id))){name=`Roasted ${familyName(a)} and ${familyName(b)}`;summary='A warm vegetable side built around ingredients that benefit from cooking, with browned edges and a tender centre.';method='Cut both vegetables into similar-sized pieces. Coat lightly with oil if available, season, and roast until each piece is tender. Dense vegetables may need a head start; check them separately.';}
      else if(pairFamilies==='produce+produce'){name=`${familyName(a)} and ${familyName(b)} garden salad`;summary='A fresh two-vegetable combination. Their texture and natural sweetness create a simple salad or quick sauté base.';method='Cut both ingredients to similar sizes. Serve raw if suitable, or sauté/roast until tender. Add acid, salt and herbs to balance.';}
      else if(pairFamilies==='pantry+produce'){name=`${familyName(pantry)} ${familyName(produce)} dressing or relish`;summary='A condiment-and-vegetable pairing that can become a quick dressing, relish or seasoning base.';method='Combine a small amount of the pantry ingredient with the vegetable, adjusting texture with water or oil as appropriate. Taste in small increments and keep salt balanced.';kind='component';}
      else if(pairFamilies==='produce+spice'){name=`${familyName(spice)}-seasoned ${familyName(produce)}`;summary='A vegetable seasoning concept where a little spice adds aroma and warmth without dominating the main ingredient.';method='Use a small pinch of spice with the vegetable and a little oil if available. Roast or sauté until tender, tasting and adjusting gradually.';}
      else if(pairFamilies==='protein+spice'){name=`${familyName(spice)}-crusted ${familyName(protein)}`;summary='A simple seasoned protein concept. The spice contributes aromatic top notes while the protein supplies savoury depth.';method='Use a restrained amount of spice as a dry rub. Cook the protein using appropriate food-safety guidance until fully cooked; rest before serving.';}
      else if(pairFamilies==='dairy+grain'){name=`Creamy ${familyName(grain)} porridge`;summary='A mellow grain-and-dairy combination that can become a creamy breakfast or comforting side.';method='Simmer the grain in an appropriate amount of liquid until tender, then fold in the dairy. Follow the grain’s cooking instructions and season or sweeten to suit.';}
      else if(pairFamilies==='dairy+legume'){name=`Creamy ${familyName(legume)} spread`;summary='A smooth legume spread with a creamy finish, suitable as a dip or sandwich filling.';method='Use cooked, drained legumes and blend or mash with the dairy until smooth. Season with salt, acid and herbs if available.';kind='component';}
      else if(pairFamilies==='dairy+protein'){name=`${familyName(protein)} with creamy ${familyName(dairy)} finish`;summary='A richer savoury preparation where dairy softens the protein’s savoury profile.';method='Cook the protein completely and safely. Add the dairy near the end over low heat or serve it as a cool topping, depending on the dairy type.';}
      else if(pairFamilies==='legume+spice'){name=`Spiced ${familyName(legume)} bowl`;summary='A warming legume dish built around aromatic spice and a hearty texture.';method='Use properly cooked legumes. Warm gently with a small amount of spice, water or stock, and adjust seasoning to taste.';}
      else if(pairFamilies==='fruit+pantry'){name=`${familyName(fruit)} sweet-sour preserve`;summary='A fruit condiment balancing natural sweetness with the pantry ingredient’s flavour.';method='Cook or finely chop the fruit, then add the pantry ingredient in small amounts. Balance sweetness, acidity and salt rather than adding everything at once.';kind='component';}
      else if(pairFamilies==='pantry+protein'){name=`${familyName(pantry)}-marinated ${familyName(protein)}`;summary='A savoury marinade concept. The condiment adds a concentrated flavour layer to the protein.';method='Use a small amount of the condiment as a marinade, refrigerate while marinating, discard raw marinade that touched meat or seafood, and cook the protein thoroughly and safely.';}
      else if(pairFamilies==='grain+produce'){name=`${familyName(produce)} grain bowl`;summary='A simple grain bowl with vegetables for freshness, texture and colour.';method='Cook the grain according to its package instructions. Prepare the vegetable raw or cooked as appropriate and combine with a little seasoning or dressing.';}
      else if(pairFamilies==='fruit+fruit'){name=`${familyName(a)} and ${familyName(b)} fruit bowl`;summary='A fresh fruit pairing with layered sweetness and acidity.';method='Cut the fruit into bite-sized pieces and combine. Add citrus, yogurt, nuts or spice if available. Keep chilled until serving.';}
      else if(pairFamilies==='grain+grain'){name=`Mixed ${familyName(a)} and ${familyName(b)} pilaf`;summary='A mixed-grain side with contrasting textures. The grains may need separate cooking times.';method='Check both grain cooking times. Cook separately if their requirements differ, then combine with a little oil, herbs or stock and adjust seasoning.';}
      else if(pairFamilies==='legume+legume'){name=`Mixed ${familyName(a)} and ${familyName(b)} bowl`;summary='A hearty mixed-legume bowl with a dense, savoury texture.';method='Use properly cooked legumes. Combine while warm with a little oil, acid and seasoning. If starting from dried legumes, follow their soaking and cooking instructions.';}
      else if(pairFamilies==='protein+protein'){name=`Mixed ${familyName(a)} and ${familyName(b)} savoury skillet`;summary='A mixed-protein main. The ingredients may need different cooking times, so they should not automatically be cooked together.';method='Prepare each protein separately according to its safe cooking requirements, then combine near the end with a suitable sauce or seasoning. Avoid cross-contamination between raw proteins and ready-to-eat foods.';}
      else if(pairFamilies==='spice+spice'){name=`${familyName(a)} and ${familyName(b)} aromatic seasoning`;summary='A custom spice blend that can add warmth and aroma. Start with the milder spice and add the stronger one gradually.';method='Mix a small pinch of each spice and smell before using. Add gradually to a dish rather than treating this blend as a complete seasoning.';kind='component';}
      else if(pairFamilies==='dairy+spice'){name=`${familyName(spice)}-scented creamy dip`;summary='A cool creamy dip with a warm aromatic note from the spice.';method='Stir a small pinch of spice into the dairy, taste and adjust slowly. Add salt or acid if available, then chill briefly.';kind='component';}
      else if(pairFamilies==='grain+liquid'){name=`${familyName(grain)} soft grain bowl`;summary='A hydrated grain base. The exact liquid ratio and cooking time depend on the grain.';method='Combine the grain with the appropriate liquid and follow the grain package instructions. Season after cooking and adjust the texture with more liquid if needed.';kind='component';}
      else if(pairFamilies==='legume+liquid'){name=`${familyName(legume)} soup base`;summary='A simple soup base built from legumes and liquid. Aromatics and seasoning can turn it into a full soup.';method='Use properly cooked legumes, add stock or water and simmer until the texture is cohesive. Blend part of the mixture for a thicker soup if desired.';kind='component';}
      else if(pairFamilies==='produce+liquid'){name=`${familyName(produce)} quick broth`;summary='A light vegetable broth concept that draws aroma and savoury notes into a liquid base.';method='Simmer the vegetable in the liquid, then strain or keep the pieces depending on the intended texture. Add other aromatics if available.';kind='component';}
      else if(pairFamilies==='fruit+liquid'){name=`${familyName(fruit)} cooler`;summary='A fruit-infused drink concept balancing natural sweetness with a refreshing liquid base.';method='Mash or slice the fruit into cold water, infuse briefly in the refrigerator and strain if desired. Add citrus or herbs if available.';kind='component';}
      else if(pairFamilies==='pantry+pantry'){name=`${familyName(a)} and ${familyName(b)} finishing sauce`;summary='A concentrated condiment blend. Add each element gradually because pantry ingredients can be salty, acidic or sweet.';method='Whisk the two condiments together with a little water to balance texture. Taste in small amounts and adjust before using as a finishing sauce.';kind='component';}
      else if(pairFamilies==='pantry+spice'){name=`${familyName(pantry)} aromatic rub`;summary='A seasoning paste or rub where the pantry ingredient helps carry the spice across a dish.';method='Mix the pantry ingredient with a small pinch of spice. Apply sparingly and keep raw-protein handling separate from ready-to-eat foods.';kind='component';}
      else if(pairFamilies==='grain+pantry'){name=`${familyName(grain)} with ${familyName(pantry)} seasoning`;summary='A grain base with a concentrated seasoning element.';method='Prepare the grain according to its package directions, then fold in a small amount of the pantry ingredient and taste before adding extra salt.';}
      else if(pairFamilies==='legume+pantry'){name=`${familyName(legume)} dressed bowl`;summary='A dressed legume bowl where a condiment adds acidity, salt or sweetness to a hearty base.';method='Use cooked and drained legumes. Fold through a modest amount of the condiment, taste, and add herbs or chopped vegetables if available.';}
      else if(pairFamilies==='dairy+pantry'){name=`${familyName(dairy)} savoury spread`;summary='A creamy spread with a concentrated flavour accent from the pantry ingredient.';method='Fold a small amount of the pantry ingredient into the dairy until evenly mixed. Taste before adding salt and chill briefly.';kind='component';}
      else if(pairFamilies==='fruit+legume'){name=`${familyName(legume)} and ${familyName(fruit)} bright salad`;summary='A sweet-savoury salad pairing a hearty legume with fruit acidity and gentle sweetness. It is an unusual but established flavour direction.';method='Use cooked and cooled legumes. Add finely chopped fruit, a little acid, herbs and a small amount of oil if available. Taste before adding salt; chill briefly.';}
      else if(pairFamilies==='legume+protein'){name=`${familyName(legume)} and ${familyName(protein)} hearty stew`;summary='A substantial stew concept combining a protein with a filling legume base. The ingredients should be prepared separately if their cooking times differ.';method='Use properly cooked legumes. Brown and safely cook the protein separately, then combine with stock or tomato and simmer gently until the flavours come together. Avoid cross-contamination from raw protein.';}
      else if(pairFamilies==='grain+spice'){name=`${familyName(spice)}-scented ${familyName(grain)} pilaf`;summary='A fragrant grain side in which a modest amount of spice perfumes the cooking liquid and grains.';method='Briefly warm the spice in a little oil if appropriate, stir in the grain, then add the liquid ratio and cook time required for that grain. Adjust seasoning after cooking.';}
      else if(pairFamilies==='dairy+dairy'){name=`Creamy ${familyName(a)} and ${familyName(b)} blend`;summary='A richer dairy mixture that can become a spread, dip or sauce. The more fluid dairy should be added gradually.';method='Start with the thicker dairy and fold in the softer or more fluid one a little at a time. Season or sweeten to suit the intended use, then chill if serving cold.';kind='component';}
      else if(pairFamilies==='dairy+liquid'){name=`Light ${familyName(dairy)} broth or sauce base`;summary='A diluted creamy base that can become a gentle soup, sauce or savoury drink depending on the liquid used.';method='Whisk the liquid into the dairy gradually. Warm gently if making a sauce or soup, and avoid boiling delicate dairy. Adjust thickness and seasoning to the intended dish.';kind='component';}
      else if(pairFamilies==='liquid+pantry'){name=`${familyName(pantry)}-seasoned ${familyName(a.family==='liquid'?a:b)} base`;summary='A seasoned liquid base for a broth, dressing or drink. The result depends on whether the liquid is water, stock, tea or juice.';method='Add the pantry ingredient in small amounts to the liquid and taste as you go. Warm for a broth or chill for a drink or dressing. Do not assume this mixture is shelf-stable.';kind='component';}
      else if(pairFamilies==='liquid+protein'){name=`${familyName(protein)} gently poached in liquid`;summary='A gentle poaching concept where the liquid helps carry aroma while the protein cooks. The correct temperature and time depend on the ingredient.';method='Use a suitable stock or water-based poaching liquid. Keep it at a gentle simmer and cook the protein to a safe internal temperature. Avoid reusing liquid that contacted raw protein unless it is thoroughly boiled.';}
      else if(pairFamilies==='liquid+spice'){name=`${familyName(spice)}-infused ${familyName(a.family==='liquid'?a:b)} `;summary='A simple aromatic infusion. The spice adds a top note to a liquid base without needing other ingredients.';method='Add a small amount of the spice to hot or cold liquid as appropriate. Infuse briefly, taste, then strain if needed. Use food-grade ingredients only.';kind='component';}
      else if(pairFamilies==='liquid+liquid'){name=`Blended ${familyName(a)} and ${familyName(b)} base`;summary='A simple liquid blend. Its best use depends on whether the ingredients are water, stock, juice or another liquid.';method='Combine gradually and taste or smell before using. Keep chilled when appropriate, and use promptly unless a separately tested preservation method is followed.';kind='component';}
      else return null;
      return {id:null,name,kind,summary,method,rarity,origin:'generated recipe concept'};
    }
    function upgradeKnownExperiments(){
      let upgraded=0;
      for(const [pair,oldId] of Object.entries(state.pairs)){
        const previous=state.items[oldId];if(!previous||previous.kind!=='experiment')continue;
        const [aId,bId]=pair.split('::');if(!aId||!bId)continue;
        const a=getItem(aId),b=getItem(bId);if(!a||!b)continue;
        const rule=foodFusionRules[pair]||generatedFoodRule(a,b);if(!rule)continue;
        let hash=2166136261;for(let i=0;i<pair.length;i++)hash=Math.imul(hash^pair.charCodeAt(i),16777619)>>>0;
        const suffix=hash.toString(36),preferred=rule.id||`recipe-concept-${suffix}`;
        let newId=preferred;
        if(state.items[newId]&&newId!==oldId)newId=`${preferred}-upgraded-${suffix}`;
        const source=[...new Set([...sourceIdsForItem(a),...sourceIdsForItem(b)])].sort().slice(0,30);
        const next={...previous,id:newId,name:cleanText(rule.name||previous.name,100),kind:rule.kind||'dish',family:rule.kind==='dish'?'dish':'prepared',summary:cleanText(rule.summary||previous.summary,1000),method:cleanText(rule.method||previous.method,4000),recipeInputs:[aId,bId].sort(),sourceIngredients:source,origin:rule.origin||'generated recipe concept',upgradedAt:Date.now()};
        state.items[newId]=next;
        if(next.kind==='dish')state.items[newId]={...next,flavorProfile:flavorProfileForItem(state.items[newId])};
        delete state.items[oldId];
        state.known=state.known.map(id=>id===oldId?newId:id);
        state.custom=state.custom.map(id=>id===oldId?newId:id);
        state.pinned=state.pinned.map(id=>id===oldId?newId:id);
        state.workspace=state.workspace.map(id=>id===oldId?newId:id);
        state.log=state.log.map(entry=>entry.result===oldId?{...entry,result:newId}:entry);
        for(const item of Object.values(state.items)){
          if(Array.isArray(item.recipeInputs))item.recipeInputs=item.recipeInputs.map(id=>id===oldId?newId:id);
          if(Array.isArray(item.sourceIngredients))item.sourceIngredients=item.sourceIngredients.map(id=>id===oldId?newId:id);
        }
        state.pairs[pair]=newId;upgraded++;
      }
      return upgraded;
    }
    async function createFusion(aId,bId){
      const a=getItem(aId),b=getItem(bId);if(!a||!b||aId===bId)return null;
      const pair=keyFor(aId,bId),existingId=state.pairs[pair];
      if(existingId&&getItem(existingId))return{item:getItem(existingId),fresh:false,pair};
      if(state.known.length>=MAX_FOOD_RECORDS||Object.keys(state.items).length>=MAX_FOOD_RECORDS||Object.keys(state.pairs).length>=MAX_FOOD_PAIRS){updateStatus('The local cookbook has reached its safe record limit. Export a backup and remove older discoveries before adding more.');return{failedCapacity:true};}
      const curatedRule=foodFusionRules[pair],rule=curatedRule||generatedFoodRule(a,b),depth=Math.max(Number(a.depth)||0,Number(b.depth)||0)+1;
      const rarity=rule?.rarity||(()=>{let n=0;for(let i=0;i<pair.length;i++)n=(n*31+pair.charCodeAt(i))>>>0;const roll=n%100;return depth>=4&&roll<8?'rare':roll<27?'uncommon':'common';})();
      const pairHash=(()=>{let h=2166136261;for(let i=0;i<pair.length;i++)h=Math.imul(h^pair.charCodeAt(i),16777619)>>>0;return h.toString(36);})();
      const id=rule?.id||`${rule?'recipe-concept-':'experiment-'}${pairHash}`;
      const names=[a.name,b.name].sort((x,y)=>x.localeCompare(y));
      const name=cleanText(rule?.name||`Experiment: ${names[0]} + ${names[1]}`,100);
      const kind=rule?.kind||'experiment',family=rule?(kind==='dish'?'dish':'prepared'):'experiment';
      const summary=rule?.summary||`An unverified pairing of ${names[0]} and ${names[1]}. It is saved as a kitchen experiment, not presented as a tested dish or recipe.`;
      const method=rule?.method||`This combination has no tested recipe in the Foundry yet. Treat it as a discovery only; do not use this entry as cooking instructions. Check ingredient compatibility, allergens and food-safety guidance before preparing anything.`;
      const source=[...new Set([...sourceIdsForItem(a),...sourceIdsForItem(b)])].sort().slice(0,30);
      let output=normalizeSavedItem(id,state.items[id]||{id,name,family,kind,summary,method,recipeInputs:[aId,bId].sort(),sourceIngredients:source,depth,rarity,createdAt:Date.now(),origin:rule?(rule.origin|| (curatedRule?'curated fusion':'generated recipe concept')):'foundry experiment'});
      if(!rule)output={...output,name,kind:'experiment',family:'experiment',summary,method,origin:'foundry experiment'};
      if(output.kind==='dish')output={...output,flavorProfile:output.flavorProfile||flavorProfileForItem(output)};
      if(state.known.includes(id))output={...output,id:`${id}-${slug(pair).slice(0,24)}`};
      state.items[output.id]=output;state.known.push(output.id);state.pairs[pair]=output.id;
      const xpGain=rule?(rarity==='rare'?25:rarity==='uncommon'?15:10):2;
      const flavorReward=rewardKitchenDiscovery(a,b,output,pair);
      state.xp+=xpGain;
      state.log.push({a:aId,b:bId,result:output.id,at:Date.now(),xp:xpGain,baseXp:xpGain,dailyBonus:0,flavor:flavorReward.payout,rarity});if(state.log.length>250)state.log=state.log.slice(-250);
      if(!await persist())return{failedStorage:true};updateFoodEconomyUI();return{item:output,fresh:true,pair,xpGain,flavorReward};
    }
    const foodNode=(tag,className='',text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=String(text);return node;};
    function applyTheme(theme){const valid=['aurora','solar','violet'];const next=valid.includes(theme)?theme:'aurora';$f('.food-os').dataset.theme=next;safeSet(THEME_KEY,next);}
    function updateStatus(msg){setFeedback(msg);}
    function renderDesktop(){
      const q=($f('[data-food-desktop-search]')?.value||'').trim().toLowerCase();
      const items=desktopIds().filter(item=>!q||`${item.name} ${item.family} ${item.kind}`.toLowerCase().includes(q));
      const host=$f('[data-food-desktop-items]');if(!host)return;
      const free=iconLayout.mode==='free';host.hidden=free;host.replaceChildren();
      if(!free){
        if(items.length){
          for(const item of items){
            const button=foodNode('button',`food-os-item${selected.includes(item.id)?' is-selected':''}`);
            button.type='button';button.dataset.foodDesktopItem=String(item.id);button.draggable=true;
            button.setAttribute('aria-label',`${String(item.name)}. Select to combine with another ingredient.`);
            button.append(foodNode('span','food-os-item-emoji',foodEmoji(item)),foodNode('span','food-os-item-name',item.name),foodNode('small','',itemKindLabel(item)));
            host.append(button);
          }
        }else{
          const empty=foodNode('div','food-os-no-items'),icon=foodNode('span','','✣');
          empty.append(icon,foodNode('b','','Your desktop is empty'),foodNode('small','','Open Pantry and drag ingredients here. Combine two items to discover your first recipe.'));
          const open=foodNode('button','','Open Pantry ↗');open.type='button';open.dataset.foodOpenPantry='';empty.append(open);host.append(empty);
        }
      }
      renderFoodFreeItems(items);
      const count=$f('[data-food-os-item-count]');if(count)count.textContent=`${items.length} ITEMS`;
      const a=getItem(selected[0]);
      const selection=$f('[data-food-os-selection]');if(selection)selection.textContent=a?`${a.name.toUpperCase()} SELECTED`:'DESKTOP READY';
      const fuse=$f('[data-food-fuse]');if(fuse)fuse.disabled=!(selected[0]&&selected[1]);
    }
    function readFoodIconLayout(){
      let raw;
      try{raw=localStorage.getItem(ICON_LAYOUT_KEY);iconLayoutRawSnapshot=raw;}
      catch(error){iconLayoutReadOnly=true;setFeedback(`Desktop icon preferences could not be read (${error?.message||'browser storage unavailable'}). They remain unchanged and layout editing is disabled until storage access returns.`);return;}
      if(raw===null){iconLayout={mode:'structured',positions:{},itemPositions:{}};iconLayoutPersistedState={mode:'structured',positions:{},itemPositions:{}};return;}
      try{
        if(typeof raw!=='string'||raw.length>160000)throw new Error('The saved saved layout exceeds its safe size limit.');
        const value=JSON.parse(raw);
        if(!isPlainRecord(value)||Object.keys(value).some(key=>!['mode','positions','itemPositions'].includes(key))||!['free','structured'].includes(value.mode)||!isPlainRecord(value.positions)||(value.itemPositions!==undefined&&!isPlainRecord(value.itemPositions)))throw new Error('The saved icon layout has an unsupported structure.');
        const entries=Object.entries(value.positions);if(entries.length>80)throw new Error('The saved icon layout contains too many positions.');
        const positions={};for(const [id,pos] of entries){if(!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)||!isPlainRecord(pos)||Object.keys(pos).some(key=>!['x','y'].includes(key))||!Number.isFinite(pos.x)||!Number.isFinite(pos.y)||pos.x<0||pos.x>90||pos.y<0||pos.y>88)throw new Error('The saved icon layout contains an invalid position.');positions[id]={x:pos.x,y:pos.y};}
        const itemEntries=Object.entries(value.itemPositions||{});if(itemEntries.length>MAX_FOOD_RECORDS)throw new Error('The saved kitchen-item layout contains too many positions.');const itemPositions={};for(const [id,pos] of itemEntries){if(!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)||!isPlainRecord(pos)||Object.keys(pos).some(key=>!['x','y'].includes(key))||!Number.isFinite(pos.x)||!Number.isFinite(pos.y)||pos.x<0||pos.x>8000||pos.y<0||pos.y>50000)throw new Error('The saved kitchen-item layout contains an invalid position.');itemPositions[id]={x:pos.x,y:pos.y};}iconLayout={mode:value.mode,positions,itemPositions};iconLayoutPersistedState=JSON.parse(JSON.stringify(iconLayout));
      }catch(error){iconLayoutReadOnly=true;iconLayout={mode:'structured',positions:{},itemPositions:{}};iconLayoutPersistedState={mode:'structured',positions:{},itemPositions:{}};setFeedback(`Saved desktop icon preferences need recovery: ${error.message} The original bytes were left untouched and layout editing is disabled.`);}
    }
    let iconLayoutPersistQueue=Promise.resolve();
    async function saveFoodIconLayout(){
      if(iconLayoutReadOnly){setFeedback('Session-only layout mode: this browser tab can arrange the desktop, but the protected saved layout remains unchanged.');return true;}
      const previousState=JSON.parse(JSON.stringify(iconLayoutPersistedState));
      persistPendingCount++;setNourishBusy();
      const operation=iconLayoutPersistQueue.then(async()=>{
        const locks=window.navigator?.locks;
        if(!locks||typeof locks.request!=='function'){
          iconLayoutReadOnly=true;iconLayout=previousState;
          setFeedback('This browser cannot safely coordinate Food Foundry saved layout saves across tabs. Your changes are session-only; the saved layout was not modified.');
          return false;
        }
        let controller=null,timeout=0,serialized=null;
        try{
          serialized=JSON.stringify({mode:iconLayout.mode,positions:iconLayout.positions,itemPositions:iconLayout.itemPositions||{}});
          controller=new window.AbortController();timeout=window.setTimeout(()=>controller.abort(),5000);
          const saved=await locks.request('curioid:nourish:desktop-layout:v1',{mode:'exclusive',signal:controller.signal},async lock=>{
            if(!lock)throw new Error('The saved layout save lock was unavailable.');
            const previousRaw=localStorage.getItem(ICON_LAYOUT_KEY);
            if(previousRaw!==iconLayoutRawSnapshot)throw new Error('Desktop icon preferences changed in another tab. Reload Food Foundry before saving again.');
            serialized=JSON.stringify({mode:iconLayout.mode,positions:iconLayout.positions,itemPositions:iconLayout.itemPositions||{}});
            localStorage.setItem(ICON_LAYOUT_KEY,serialized);
            if(localStorage.getItem(ICON_LAYOUT_KEY)!==serialized)throw new Error('Read-back verification failed.');
            iconLayoutRawSnapshot=serialized;iconLayoutPersistedState=JSON.parse(serialized);return true;
          });
          if(saved===true)return true;
          throw new Error('The saved layout save lock did not complete.');
        }catch(error){
          let current=null,readable=false;try{current=localStorage.getItem(ICON_LAYOUT_KEY);readable=true;}catch(_){ }
          if(readable&&typeof serialized==='string'&&current===serialized){
            try{if(localStorage.getItem(ICON_LAYOUT_KEY)===serialized){iconLayoutRawSnapshot=serialized;iconLayoutPersistedState=JSON.parse(serialized);return true;}}catch(_){ }
          }
          iconLayoutReadOnly=true;iconLayout=previousState;
          setFeedback(`Food Foundry could not safely save desktop icon preferences (${String(error?.message||error).slice(0,140)}). The newer stored layout was not overwritten; this tab is now session-only.`);
          const control=$f('[data-food-icon-mode]');if(control)control.disabled=true;
          return false;
        }finally{if(timeout)window.clearTimeout(timeout);}
      });
      iconLayoutPersistQueue=operation.then(()=>undefined,()=>undefined);
      try{return await operation;}finally{persistPendingCount=Math.max(0,persistPendingCount-1);setNourishBusy();}
    }
    function renderFoodFreeItems(items=desktopIds()){
      const layer=$f('[data-food-free-item-layer]'),canvas=$f('[data-food-free-item-canvas]');if(!layer||!canvas)return;
      const free=iconLayout.mode==='free';layer.hidden=!free;if(!free){canvas.replaceChildren();canvas.style.height='';return;}
      const width=Math.max(240,layer.clientWidth||$f('[data-food-desktop-surface]')?.clientWidth||720),columns=Math.max(1,Math.floor((width-20)/104));
      let canvasHeight=Math.max(layer.clientHeight,112+Math.ceil(Math.max(1,items.length)/columns)*94+16);const fragment=document.createDocumentFragment();
      items.forEach((item,index)=>{
        const saved=iconLayout.itemPositions?.[item.id],x=clamp(Number(saved?.x??(10+(index%columns)*104)),0,Math.max(0,width-94)),y=clamp(Number(saved?.y??(110+Math.floor(index/columns)*94)),0,50000);
        canvasHeight=Math.max(canvasHeight,y+86);
        const button=document.createElement('button');button.type='button';button.className=`food-os-item food-os-free-item${selected.includes(item.id)?' is-selected':''}`;button.dataset.foodDesktopItem=item.id;button.dataset.foodFreeItem=item.id;button.draggable=false;button.style.left=`${x}px`;button.style.top=`${y}px`;button.setAttribute('aria-label',`${item.name}. Drag to move. Select to combine with another kitchen item.`);
        const glyph=document.createElement('span');glyph.className='food-os-item-emoji';glyph.textContent=foodEmoji(item);
        const label=document.createElement('span');label.className='food-os-item-name';label.textContent=item.name;
        const kind=document.createElement('small');kind.textContent=itemKindLabel(item);
        button.append(glyph,label,kind);fragment.append(button);
      });
      canvas.replaceChildren(fragment);canvas.style.height=`${Math.max(180,canvasHeight)}px`;
    }
    function renderFoodIconLayout(){
      const host=$f('[data-food-free-icons]');
      const toggle=$f('[data-food-icon-mode]');
      if(!host||!toggle)return;
      const free=iconLayout.mode==='free';
      root.classList.toggle('food-os-free-icon-layout',free);
      host.hidden=!free;
      toggle.setAttribute('aria-pressed',String(free));
      toggle.textContent=free?'STRUCTURED':'FREE MOVE';
      toggle.disabled=false;
      toggle.title=iconLayoutReadOnly?'Session-only free movement. Storage is protected; changes will not be saved.':free?'Return to the structured saved layout.':'Freely arrange application shortcuts and every ingredient or discovery on the desktop.';
      if(!free){host.replaceChildren();renderFoodFreeItems();return;}
      host.replaceChildren();
      const compact=host.clientWidth<540;
      const columns=compact?3:4;
      appDefs.forEach(([id,icon,name],index)=>{
        const saved=iconLayout.positions[id];
        const initial={x:4+(index%columns)*(compact?32:23),y:4+Math.floor(index/columns)*(compact?27:31)};
        const position=saved&&Number.isFinite(Number(saved.x))&&Number.isFinite(Number(saved.y))?{x:clamp(Number(saved.x),0,90),y:clamp(Number(saved.y),0,88)}:initial;
        iconLayout.positions[id]=position;
        const button=document.createElement('button');
        button.type='button';
        button.className='food-os-desktop-icon food-os-free-icon';
        button.dataset.foodLaunch=id;
        button.dataset.foodFreeIcon=id;
        button.title=`Open ${name}`;
        button.draggable=false;
        button.style.left=`${position.x}%`;
        button.style.top=`${position.y}%`;
        button.setAttribute('aria-label',`Open ${name}`);
        const glyph=document.createElement('span');glyph.textContent=icon;
        const label=document.createElement('b');label.textContent=name;
        button.append(glyph,label);
        host.appendChild(button);
      });
      renderFoodFreeItems();
    }
    function recipeList(){
      return allItems().filter(x=>Array.isArray(x.recipeInputs)&&x.recipeInputs.length>=2).map(x=>({id:x.id,name:x.name,ingredients:x.recipeInputs,method:x.method,summary:x.summary,kind:'discovered',resultKind:x.kind,flavorProfile:x.flavorProfile,rarity:x.rarity,depth:x.depth,createdAt:x.createdAt,origin:x.origin})).sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
    }
    async function deleteFoundryItem(id){
      const rootItem=getItem(id);if(!id||!rootItem||!state.known.includes(id))return false;
      const remove=new Set([id]);let changed=true;
      while(changed){changed=false;for(const [candidate,item] of Object.entries(state.items)){if(remove.has(candidate)||baseItems[candidate])continue;if(Array.isArray(item.recipeInputs)&&item.recipeInputs.some(input=>remove.has(input))){remove.add(candidate);changed=true;}}}
      const names=[...remove].map(key=>getItem(key)?.name||key),previous=cloneFoodState();
      const batch={id:`trash-${uid()}-${Date.now().toString(36)}`,removedAt:Date.now(),items:[...remove].map(key=>({id:key,item:{...(getItem(key)||{id:key,name:key})},known:state.known.includes(key),custom:state.custom.includes(key),pinned:state.pinned.includes(key),workspace:state.workspace.includes(key),base:Boolean(baseItems[key])})),pairs:Object.entries(state.pairs).filter(([pair,result])=>remove.has(result)||pair.split('::').some(key=>remove.has(key))),log:state.log.filter(entry=>remove.has(entry.a)||remove.has(entry.b)||remove.has(entry.result))};
      if(state.trash.length>=100||state.trash.reduce((sum,item)=>sum+item.items.length,0)+batch.items.length>MAX_FOOD_RECORDS){updateStatus('Trashcan is full. Restore or permanently delete an older batch before removing more items.');return false;}
      state.trash.push(batch);
      for(const key of remove)if(!baseItems[key])delete state.items[key];
      state.known=state.known.filter(key=>!remove.has(key));state.custom=state.custom.filter(key=>!remove.has(key));state.pinned=state.pinned.filter(key=>!remove.has(key));state.workspace=(state.workspace||[]).filter(key=>!remove.has(key));
      state.pairs=Object.fromEntries(Object.entries(state.pairs).filter(([pair,result])=>!remove.has(result)&&!pair.split('::').some(key=>remove.has(key))));
      state.log=state.log.filter(entry=>!remove.has(entry.a)&&!remove.has(entry.b)&&!remove.has(entry.result));
      selected=selected.map(key=>remove.has(key)?null:key);
      if(!await persist()){state=previous;return false;}
      renderDesktop();drawProgress();refreshOpenApps();
      updateStatus(`Moved ${names[0]}${remove.size>1?` and ${remove.size-1} dependent discovery${remove.size===2?'':'ies'}`:''} to Trashcan. Restore it any time before permanently deleting the batch.`);return true;
    }
    function showRecipeDetail(target,recipe){
      if(!target||!recipe)return;
      const names=recipe.ingredients.map(id=>getItem(id)?.name||id);
      const saved=getItem(recipe.id),isDish=recipe.resultKind==='dish'||saved?.kind==='dish';
      const profileSource=isDish?(recipe.flavorProfile||saved?.flavorProfile||flavorProfileForItem(saved||recipe)):null;
      const profile=isDish?normalizeFlavorProfile(profileSource||familyFlavor.pantry):null;
      const trialIds=isDish?sourceIdsForItem(saved||recipe).filter(id=>getItem(id)&&getItem(id).kind!=='tool'):[];
      const familyCounts=trialIds.reduce((map,id)=>{const family=familyOf(getItem(id));map[family]=(map[family]||0)+1;return map;},{});
      const trialRows=trialIds.map(id=>{
        const item=getItem(id),family=familyOf(item),groups={protein:['protein',250,'g'],grain:['grain',120,'g dry'],legume:['legume',180,'g cooked'],produce:['produce',200,'g'],fruit:['fruit',120,'g'],dairy:['dairy',120,'g'],spice:['spice',0.5,'tsp'],pantry:['pantry',1,'tbsp'],liquid:['liquid',120,'ml']};
        const group=groups[family]||groups.pantry,rawAmount=group[1]/(familyCounts[family]||1),amount=group[1]<2?rawAmount.toFixed(2).replace(/0+$/,'').replace(/\.$/,''):String(Math.round(rawAmount));
        return {name:item.name,amount,unit:group[2]};
      });
      const panel=foodNode('div','food-os-recipe-detail');
      panel.append(foodNode('span','food-os-eyebrow',recipe.resultKind==='experiment'?'UNVERIFIED EXPERIMENT':recipe.kind==='classic'?'STARTER COOKBOOK':'YOUR DISCOVERY'));
      const hero=foodNode('div','food-os-detail-hero'),heroIcon=foodNode('span','',recipe.kind==='classic'?'📖':'✨'),heroCopy=foodNode('div','');
      heroCopy.append(foodNode('h4','',recipe.name));
      const detailKind=recipe.kind==='classic'?'CLASSIC RECIPE':recipe.resultKind==='dish'?'GENERATED RECIPE CONCEPT':recipe.resultKind==='experiment'?'PAIRING EXPERIMENT':'PREPARED COMPONENT';
      heroCopy.append(foodNode('small','',`${detailKind} · ${String(recipe.rarity||'NEW').toUpperCase()} DISCOVERY · CHAIN ${Number(recipe.depth)||1}`));hero.append(heroIcon,heroCopy);panel.append(hero);
      panel.append(foodNode('p','',recipe.summary||'A culinary idea from your Foundry collection.'));
      panel.append(foodNode('b','food-os-detail-label','FUSION INPUTS'));
      const chips=foodNode('div','food-os-input-chips');for(const name of names)chips.append(foodNode('span','',name));panel.append(chips);
      if(profile){
        const flavor=foodNode('section','food-os-flavor-panel'),heading=foodNode('div','food-os-flavor-heading');
        heading.append(foodNode('b','','FLAVOUR SIGNATURE'),foodNode('strong','','100 POINTS'));
        flavor.append(heading,foodNode('p','','Predicted balance weighted by ingredient roles and typical seasoning use. These are creative estimates, not laboratory measurements or tasting results.'));
        const list=foodNode('div','food-os-flavor-list');
        for(const key of flavorKeys){const row=foodNode('div','food-os-flavor-row'),fill=foodNode('i',''),bar=foodNode('b',''),value=Math.max(0,Math.min(100,Number(profile[key])||0));bar.style.width=`${value}%`;fill.append(bar);row.append(foodNode('span','',flavorLabels[key]),fill,foodNode('strong','',`${value}%`));list.append(row);}
        flavor.append(list);panel.append(flavor);
      }
      panel.append(foodNode('b','food-os-detail-label','METHOD / IDEA'));
      panel.append(foodNode('p','',recipe.method||'This is an open-ended experiment. No tested preparation method is available yet.'));
      if(trialRows.length){
        const details=foodNode('details','food-os-home-trial'),summary=foodNode('summary','','Optional home-trial starting point ');summary.append(foodNode('span','','2 servings'));details.append(summary);
        details.append(foodNode('p','','Only use this when you actually want to test the idea. Amounts are rough proportions generated by ingredient category, not a tested formula. Adjust to taste and check allergens and safe handling.'));
        const list=foodNode('ul','food-os-home-amounts');for(const row of trialRows){const li=foodNode('li','');li.append(foodNode('span','',row.name),foodNode('b','',`${row.amount} ${row.unit}`));list.append(li);}details.append(list);
        details.append(foodNode('small','','For meat, fish and eggs, use reliable food-safety guidance and cook to safe doneness. The virtual experiment itself requires no real ingredients.'));panel.append(details);
      }
      panel.append(foodNode('p','food-os-concept-note','Food Foundry is a virtual discovery game. Concepts are generated from ingredient relationships and have not been physically tested.'));
      target.replaceChildren(panel);
    }
    function drawRecent(){
      const recent=state.log.slice(-6).reverse(),host=$f('[data-food-os-recent]');if(!host)return;
      host.replaceChildren();
      if(!recent.length){host.append(foodNode('p','','Your discoveries will appear here after your first combination.'));return;}
      for(const entry of recent){
        const a=getItem(entry.a),b=getItem(entry.b),result=getItem(entry.result),button=foodNode('button','food-os-recent-row');
        button.type='button';button.dataset.foodRecentOpen=String(entry.result);
        const copy=foodNode('span','');copy.append(foodNode('b','',result?.name||'New discovery'),foodNode('small','',`${a?.name||entry.a} + ${b?.name||entry.b}`));
        button.append(foodNode('span','',foodEmoji(result)),copy);host.append(button);
      }
    }
    function drawProgress(){
      const items=allItems(),discoveries=Object.keys(state.pairs).length,dishes=items.filter(x=>x.kind==='dish'&&x.origin!=='foundry experiment').length,level=Math.floor(state.xp/100)+1,progress=state.xp%100;
      const setText=(selector,value)=>{const node=$f(selector);if(node)node.textContent=value;};
      setText('[data-food-stat="discoveries"]',discoveries);setText('[data-food-stat="dishes"]',dishes);setText('[data-food-stat="xp"]',state.xp);
      setText('[data-food-os-rank]',`${String(level).padStart(2,'0')} / ${level===1?'Curious Cook':level<4?'Pantry Explorer':level<8?'Kitchen Tinkerer':'Foundry Chef'}`);
      setText('[data-food-os-xp]',`${state.xp} XP`);const bar=$f('[data-food-os-xp-bar]');if(bar)bar.style.width=`${progress}%`;
      const latest=$f('[data-food-os-latest]'),entry=state.log[state.log.length-1];if(latest){const r=entry&&getItem(entry.result),a=entry&&getItem(entry.a),b=entry&&getItem(entry.b),copy=foodNode('div','');latest.replaceChildren();copy.append(foodNode('b','',r?.name||'No discoveries yet'),foodNode('small','',r?`${a?.name||entry.a} + ${b?.name||entry.b}`:'Your first combination will appear here.'));latest.append(foodNode('span','',r?foodEmoji(r):'✧'),copy);}
      drawRecent();
    }
    async function showResult(result,aId,bId){
      const item=result.item;selected=[item.id,null];
      renderDesktop();drawProgress();refreshOpenApps();
      const flavorText=result.fresh&&result.flavorReward?` +${foodFormatFlavor(result.flavorReward.payout)} Flavor${result.flavorReward.applied.length?` · ${result.flavorReward.applied.join(', ')}`:''}${result.flavorReward.noteBonus?' · Kitchen Note complete':''}`:'';
      updateStatus(item.kind==='experiment'?`Logged ${item.name} as an unverified kitchen experiment. It is not listed as a tested recipe.${flavorText}`:result.fresh?`Discovered ${item.name}!${flavorText} It has joined your Cookbook. Open Kitchen Journal to see the full discovery record.`:`You already know this combination. ${item.name} is in your Cookbook.`);
    }
    async function combine(aId=selected[0],bId=selected[1]){
      if(!aId||!bId||aId===bId){updateStatus('Choose two different items to create a new discovery.');return;}
      const result=await createFusion(aId,bId);if(!result){updateStatus('Those items could not be combined. Try another pair.');return;}if(result.failedStorage||result.failedCapacity)return;
      selected=[result.item.id,null];await showResult(result,aId,bId);
    }
    function selectDesktopItem(id){
      if(!getItem(id))return;
      if(!selected[0]||selected[0]===id){selected=[id,null];renderDesktop();updateStatus(`${getItem(id).name} selected. Double-click a second ingredient to combine, or drag it onto this one.`);return;}
      selected=[selected[0],id];renderDesktop();updateStatus(`${getItem(selected[0]).name} + ${getItem(id).name} selected. Double-click the second item to discover the combination.`);
    }
    async function randomPair(){
      const pool=allItems();if(pool.length<2){updateStatus('Add more ingredients to begin discovering pairs.');return false;}
      let seen=0,choice=null;
      for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
        const pair=keyFor(pool[i].id,pool[j].id);if(state.pairs[pair]&&getItem(state.pairs[pair]))continue;
        seen++;if(Math.floor(Math.random()*seen)===0)choice=[pool[i],pool[j]];
      }
      if(!choice){updateStatus('You have explored every current pairing. Add a custom ingredient or combine a new discovery to expand the laboratory.');return false;}
      await combine(choice[0].id,choice[1].id);return true;
    }
    function inferCustomFamily(name){
      const value=String(name).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'');
      const patterns=[
        ['protein',/\b(egg|eggs|chicken|beef|pork|lamb|turkey|fish|salmon|tuna|sardine|shrimp|prawn|tofu|meat|sausage|bacon|ham)\b/],
        ['dairy',/\b(milk|yogurt|yoghurt|cheese|butter|cream|feta|mozzarella|parmesan|ricotta|halloumi)\b/],
        ['fruit',/\b(apple|pear|banana|orange|lemon|lime|mango|peach|plum|grape|melon|berry|berries|strawberry|blueberry|pineapple|kiwi|date|fig|coconut)\b/],
        ['grain',/\b(rice|pasta|flour|bread|oat|oats|quinoa|couscous|bulgur|barley|wheat|cornmeal|semolina|noodle|noodles|grain)\b/],
        ['legume',/\b(bean|beans|lentil|lentils|chickpea|chickpeas|pea|peas|pulse)\b/],
        ['produce',/\b(tomato|potato|onion|garlic|carrot|spinach|mushroom|eggplant|aubergine|zucchini|courgette|pepper|cabbage|corn|broccoli|pumpkin|beet|cucumber|olive|celery|leek|avocado|kale|lettuce|radish|asparagus|vegetable|vegetables)\b/],
        ['spice',/\b(spice|black pepper|chilli|chili|cinnamon|cumin|paprika|ginger|nutmeg|herb|herbs|basil|mint|thyme|oregano|rosemary|coriander|turmeric|curry|dill|parsley)\b/],
        ['liquid',/\b(water|stock|broth|juice|tea|coffee|wine|vinegar)\b/]
      ];
      for(const [family,pattern] of patterns)if(pattern.test(value))return family;
      return 'pantry';
    }
    async function addCustomItem(value){
      const name=cleanText(value,40);if(name.length<2){updateStatus('Give your new pantry item at least two characters.');return false;}
      if(allItems().some(x=>x.name.toLowerCase()===name.toLowerCase())){updateStatus(`${name} is already in your pantry.`);return false;}
      if(state.known.length>=MAX_FOOD_RECORDS||Object.keys(state.items).length>=MAX_FOOD_RECORDS){updateStatus('The local cookbook has reached its safe record limit. Export a backup and remove older discoveries before adding more.');return false;}
      const family=inferCustomFamily(name),id=`custom-${slug(name)}-${uid()}`;state.items[id]={id,name,family,kind:'ingredient',summary:`A custom ${family} ingredient added by the player.`,depth:0,rarity:'common',createdAt:Date.now(),origin:'player'};state.known.push(id);state.custom.push(id);if(!await persist())return false;drawProgress();refreshOpenApps();updateStatus(`${name} added to Pantry as ${family}. Open Discovery Lab to use it in a new combination.`);return true;
    }
    function exportBackup(){const payload={format:'curioid-recipe-foundry',version:2,exportedAt:new Date().toISOString(),state:{...state,version:2}};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'food-foundry-cookbook-backup.json');updateStatus('Cookbook backup exported. Keep the JSON file somewhere safe.');}
    async function importBackup(file){
      if(!file)return;if(!window.confirm('Importing this cookbook replaces the current Food Foundry collection in this browser. Export a backup first if you want to keep both. Continue?'))return;try{
        if(file.size>5*1024*1024)throw new Error('That backup is larger than 5 MB.');
        const data=JSON.parse(await file.text());if(!isPlainRecord(data)||data.format!=='curioid-recipe-foundry'||data.version!==2||!isPlainRecord(data.state)||!Array.isArray(data.state.known)||data.state.known.length>MAX_FOOD_RECORDS||!isPlainRecord(data.state.items))throw new Error('That file is not a valid Recipe Foundry version 2 backup.');
        const incoming=data.state,entries=Object.entries(incoming.items);if(entries.length>MAX_FOOD_RECORDS)throw new Error(`The backup contains more than ${MAX_FOOD_RECORDS} saved item records.`);
        if(Object.prototype.hasOwnProperty.call(incoming,'expedition')&&(!isPlainRecord(incoming.expedition)||incoming.expedition.schemaVersion!==1))throw new Error('The backup Expedition progress is malformed.');
        const validItems={};for(const [id,item] of entries){if(typeof id!=='string'||!id||id.length>128||!isPlainRecord(item)||item.id!==id||typeof item.name!=='string')throw new Error('The backup contains an invalid saved item.');if(item.recipeInputs!==undefined&&(!Array.isArray(item.recipeInputs)||item.recipeInputs.length>8||item.recipeInputs.some(x=>typeof x!=='string'||x.length>128)))throw new Error('A saved item has invalid or excessive recipe links.');if(item.sourceIngredients!==undefined&&(!Array.isArray(item.sourceIngredients)||item.sourceIngredients.length>30||item.sourceIngredients.some(x=>typeof x!=='string'||x.length>128)))throw new Error('A saved item has invalid or excessive source links.');validItems[id]=normalizeSavedItem(id,{...item,name:cleanText(item.name,100),summary:cleanText(item.summary||'',1000),method:cleanText(item.method||'',4000),recipeInputs:Array.isArray(item.recipeInputs)?item.recipeInputs.slice():[],sourceIngredients:Array.isArray(item.sourceIngredients)?item.sourceIngredients.slice():[],flavorProfile:isPlainRecord(item.flavorProfile)?normalizeFlavorProfile(item.flavorProfile):undefined});}
        if(!incoming.known.every(id=>typeof id==='string'&&id.length<=128&&(baseItems[id]||validItems[id])))throw new Error('The backup index contains unknown or malformed item references.');
        const validKnown=incoming.known;const mergedKnown=[...new Set([...foodIngredients.map(x=>x[0]),...validKnown])];if(mergedKnown.length>MAX_FOOD_RECORDS)throw new Error('The backup contains more known items than this Food Foundry version can safely restore.');
        if(incoming.pairs!==undefined&&(!isPlainRecord(incoming.pairs)||Object.keys(incoming.pairs).length>MAX_FOOD_PAIRS))throw new Error('The backup discovery graph is malformed or exceeds its safe size limit.');
        if(incoming.custom!==undefined&&(!Array.isArray(incoming.custom)||incoming.custom.length>MAX_FOOD_RECORDS))throw new Error('The backup custom-item index is malformed or too large.');
        if(incoming.pinned!==undefined&&(!Array.isArray(incoming.pinned)||incoming.pinned.length>500))throw new Error('The backup desktop pin list is malformed or too large.');
        if(incoming.workspace!==undefined&&(!Array.isArray(incoming.workspace)||incoming.workspace.length>500))throw new Error('The backup saved layout is malformed or too large.');
        if(incoming.shopping!==undefined&&(!Array.isArray(incoming.shopping)||incoming.shopping.length>500||incoming.shopping.some(x=>!isPlainRecord(x)||typeof x.text!=='string')))throw new Error('The backup shopping list is malformed or too large.');
        const importedTrash=normalizeTrashArchive(incoming.trash||[]);
        if(incoming.dailyQuest!==undefined&&(!isPlainRecord(incoming.dailyQuest)||Object.keys(incoming.dailyQuest).some(k=>!['date','progress','rewarded'].includes(k))||typeof incoming.dailyQuest.date!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(incoming.dailyQuest.date)||!Number.isInteger(incoming.dailyQuest.progress)||incoming.dailyQuest.progress<0||incoming.dailyQuest.progress>2||typeof incoming.dailyQuest.rewarded!=='boolean'||(incoming.dailyQuest.rewarded!==(incoming.dailyQuest.progress===2))))throw new Error('The backup daily experiment progress is malformed.');
        const importedQuest=incoming.dailyQuest?{date:incoming.dailyQuest.date,progress:incoming.dailyQuest.progress,rewarded:incoming.dailyQuest.rewarded}:{date:foodLocalDayKey(),progress:0,rewarded:false}; // Legacy compatibility only; historical progress is preserved without a daily reset.
        const importedPairs=incoming.pairs?{...incoming.pairs}:{};const importedExpedition=incoming.expedition===undefined?expeditionEngine.createStore():expeditionEngine.normalizeStore(incoming.expedition);const nextState={version:2,known:mergedKnown,items:validItems,pairs:importedPairs,log:Array.isArray(incoming.log)?incoming.log.filter(x=>isPlainRecord(x)&&typeof x.result==='string'&&typeof x.a==='string'&&typeof x.b==='string').slice(-250):[],xp:Math.max(0,Math.min(100000000,Number(incoming.xp)||0)),custom:Array.isArray(incoming.custom)?incoming.custom.filter(x=>typeof x==='string'&&validItems[x]):[],pinned:Array.isArray(incoming.pinned)?incoming.pinned.filter(x=>typeof x==='string'&&(baseItems[x]||validItems[x])):[],workspace:Array.isArray(incoming.workspace)?incoming.workspace.filter(x=>typeof x==='string'&&(baseItems[x]||validItems[x])):[],shopping:Array.isArray(incoming.shopping)?incoming.shopping.map(x=>({id:cleanText(x.id||uid(),60),text:cleanText(x.text,100),done:Boolean(x.done)})):[],trash:importedTrash,dailyQuest:importedQuest,expedition:importedExpedition,game:normalizeKitchenGame(incoming.game,importedPairs,validItems)};
        for(const k of Object.keys(nextState.pairs)){const id=nextState.pairs[k];if(typeof id!=='string'||!(baseItems[id]||validItems[id]))delete nextState.pairs[k];}
        nextState.game=normalizeKitchenGame(nextState.game,nextState.pairs,validItems);
        addExpeditionRewardsToCookbook(nextState,nextState.expedition.rewardLedger);
        if(nextState.known.length>MAX_FOOD_RECORDS||Object.keys(nextState.items).length>MAX_FOOD_RECORDS)throw new Error('The backup contains more saved Expedition rewards than the Cookbook can safely restore.');
        const previousState=state;state=nextState;upgradeKnownExperiments(false);state.workspace=[...new Set((state.workspace||[]).filter(id=>Boolean(getItem(id))))];if(!await persist()){state=previousState;throw new Error('The backup could not be saved. Your existing cookbook was kept unchanged. Free browser storage and try again.');}
        selected=[null,null];renderDesktop();drawProgress();refreshOpenApps();updateStatus('Cookbook imported and saved. Your kitchen workspace is ready.');
      }catch(error){updateStatus(error.message||'That backup could not be imported.');}
    }
    function appWindowMarkup(id){
      const info=appDefs.find(x=>x[0]===id)||appDefs[0];let body='';
      if(id==='expedition')body='<div class="food-os-expedition" data-food-expedition></div>';
      if(id==='market')body=`<div class="food-os-market-head"><div><small>YOUR KITCHEN BALANCE</small><b><span data-food-market-flavor>0</span> Flavor</b><p data-food-market-rate>+0 Flavor / sec</p></div><span class="food-os-market-no-reset">LOCAL PROGRESS · NO DEADLINES · NO RESET</span></div><div class="food-os-market-grid"><section class="food-os-market-panel food-os-market-rules"><div class="food-os-market-section-head"><div><small>01 / BUILD YOUR STYLE</small><h3>Kitchen Rules</h3><p>Choose from the full predictable catalogue. Equipped rules evaluate left to right.</p></div></div><div class="food-os-equipped-rules" data-food-equipped-rules></div><div class="food-os-rule-catalogue" data-food-market-rules></div></section><section class="food-os-market-panel"><div class="food-os-market-section-head"><div><small>02 / KITCHEN SYSTEMS</small><h3>Quiet upgrades</h3><p>Small permanent improvements. Nothing buys itself.</p></div></div><div class="food-os-upgrade-card"><div><b>Line Cook</b><p>Increase the passive Flavor your cookbook earns while Food Foundry is open and visible.</p><small data-food-line-cook-level>LEVEL 0 / 5</small></div><button type="button" data-food-buy-line-cook>Upgrade · 125 Flavor</button></div><div class="food-os-upgrade-card"><div><b>Kitchen Rule slots</b><p>Start with two equipped slots. Expand to five whenever you are ready.</p><small data-food-rule-slots>2 / 5 SLOTS</small></div><button type="button" data-food-buy-rule-slot>Unlock slot · 280 Flavor</button></div></section><section class="food-os-market-panel food-os-kitchen-note-panel"><div class="food-os-market-section-head"><div><small>03 / A LITTLE INSPIRATION</small><h3>Kitchen Note</h3><p>A gentle pairing request with no deadline. Finish it when the ingredients naturally come together.</p></div></div><div data-food-market-note></div><button type="button" class="food-os-market-secondary" data-food-note-next>Choose another note</button></section><section class="food-os-market-panel"><div class="food-os-market-section-head"><div><small>04 / COOKBOOK MILESTONES</small><h3>Long-term discoveries</h3><p>Permanent milestones celebrate your collection. Nothing is wiped or reborn.</p></div></div><div class="food-os-milestones" data-food-market-milestones></div><p class="food-os-app-note">Flavor is local to this Food Foundry installation and is included in your cookbook backup. Existing discoveries are carried forward and marked as already rewarded, so they cannot be replayed for duplicate payouts.</p></section></div>`;
      if(id==='discovery')body=`<div class="food-os-lab-hero"><span>✧</span><div><small>INFINITE RECIPE LAB / DISCOVERY ENGINE</small><h3>There are more combinations than you can count.</h3><p>Choose any two items from your pantry and combine them. New discoveries become ingredients for further chains. Nothing here is presented as a tested real-world recipe.</p></div></div><div class="food-os-lab-stats"><div><b data-food-lab-items>0</b><small>KNOWN ITEMS</small></div><div><b data-food-lab-found>0</b><small>PAIRS DISCOVERED</small></div><div><b data-food-lab-remaining>0</b><small>UNTRIED PAIRS</small></div></div><div class="food-os-lab-progress"><i data-food-lab-progress></i></div><section class="food-os-lab-flavor-card"><div><small>YOUR KITCHEN ECONOMY</small><b><span data-food-lab-flavor>0</span> Flavor</b><p><span data-food-lab-rate>+0/s</span> · Earned from first-time pair discoveries and a gentle local passive bonus.</p></div><button type="button" data-food-open-market>Open Kitchen Market ↗</button></section><section class="food-os-market-panel"><div class="food-os-market-section-head"><div><small>01 / CHOOSE A PAIR</small><h3>Experiment with two items</h3><p>Use the same discoveries repeatedly to explore new chains. First-time pairs earn the main discovery rewards.</p></div></div><div class="food-os-lab-combine"><label class="tool-control"><span>First item</span><select data-food-lab-slot="0" aria-label="First item to combine"></select></label><label class="tool-control"><span>Second item</span><select data-food-lab-slot="1" aria-label="Second item to combine"></select></label><button type="button" class="food-os-primary-action" data-food-lab-combine>Combine selected items</button></div></section><div class="food-os-lab-actions"><button type="button" class="food-os-primary-action" data-food-lab-surprise>✧ Discover a new combination</button><button type="button" data-food-open-pantry>Open Pantry</button><button type="button" data-food-open-library>Open Recipe Library</button></div><h4 class="food-os-lab-section-title">RECENT DISCOVERIES</h4><div class="food-os-lab-recent" data-food-lab-recent></div><p class="food-os-app-note">The lab is virtual. Flavor profiles are estimates from ingredient tendencies, not laboratory measurements or food-safety advice.</p>`;

      if(id==='fusion')body=`<div class="food-os-empty-detail"><span>✣</span><b>Use Discovery Lab to combine ingredients.</b><p>Choose two known items in Discovery Lab and create a new discovery.</p></div>`;
      if(id==='pantry')body=`<div class="food-os-app-toolbar"><input type="search" data-food-pantry-search placeholder="Search pantry ingredients…"><span data-food-pantry-count>${allItems().filter(x=>x.kind==='ingredient').length} ITEMS</span></div><div class="food-os-pantry-grid" data-food-pantry-grid></div><form class="food-os-add-form" data-food-custom-form><input type="text" data-food-custom-input maxlength="40" placeholder="Add your own ingredient…" aria-label="New ingredient name"><button type="submit">+ Add item</button></form><p class="food-os-app-note">Start with Bacon and Apple. Discover authored dishes to earn Flavor, then unlock more ingredients. Select any unlocked ingredient to carry it into Discovery Lab and combine it with another item.</p>`;
      if(id==='trash')body=`<div class="food-os-trash-head"><div><small>RECOVERY / REMOVED KITCHEN ITEMS</small><b><span data-food-trash-count>0</span> items in Trash</b><p>Deleted pantry ingredients and discoveries stay here until you restore them or permanently remove them.</p></div><button type="button" data-food-trash-empty>Empty Trash</button></div><div class="food-os-trash-list" data-food-trash-list></div><p class="food-os-app-note">Trash is included in cookbook backups. Built-in ingredients can be unlocked again after permanent deletion; saved discoveries are permanently removed only when their Trash batch is purged.</p>`;
      if(id==='recipes')body=`<div class="food-os-app-toolbar"><input type="search" data-food-recipe-search placeholder="Search recipes and discoveries…"><span data-food-recipe-count>${recipeList().length} DISCOVERIES</span></div><div class="food-os-recipes-layout"><div class="food-os-recipes-list" data-food-recipes-list></div><div class="food-os-recipe-detail-host" data-food-recipe-detail-host><div class="food-os-empty-detail"><span>📖</span><b>Your cookbook</b><p>Select a recipe to inspect its ingredients and method.</p></div></div></div><div class="food-os-backup-actions"><button type="button" data-food-export>Export cookbook backup</button><label>Import backup<input type="file" data-food-import accept="application/json,.json"></label></div>`;
      if(id==='timer')body=`<div class="food-os-timer"><span class="food-os-eyebrow">KITCHEN TIMER / LOCAL</span><div class="food-os-timer-display" data-food-timer-display>05:00</div><div class="food-os-timer-presets"><button type="button" data-food-timer-preset="3">3 min</button><button type="button" data-food-timer-preset="5">5 min</button><button type="button" data-food-timer-preset="10">10 min</button><button type="button" data-food-timer-preset="20">20 min</button></div><label class="food-os-timer-custom">Minutes <input type="number" min="1" max="180" value="5" data-food-timer-minutes></label><div class="food-os-timer-controls"><button type="button" class="food-os-primary-action" data-food-timer-start>Start</button><button type="button" data-food-timer-pause>Pause</button><button type="button" data-food-timer-reset>Reset</button></div><p data-food-timer-status>Timer is ready.</p></div>`;
      if(id==='shopping')body=`<form class="food-os-add-form" data-food-shopping-form><input type="text" data-food-shopping-input maxlength="100" placeholder="Add something to buy…" aria-label="Shopping list item"><button type="submit">+ Add</button></form><div class="food-os-shopping-list" data-food-shopping-list></div><div class="food-os-shopping-footer"><span data-food-shopping-count>0 ITEMS</span><button type="button" data-food-shopping-clear>Clear completed</button></div>`;
      if(id==='journal')body=`<div class="food-os-journal-dashboard"><div class="food-os-journal-stats"><div><b data-food-stat="discoveries">0</b><small>COMBINATIONS</small></div><div><b data-food-stat="dishes">0</b><small>DISHES</small></div><div><b data-food-stat="xp">0</b><small>CHEF XP</small></div><div><b data-food-journal-items>${allItems().filter(x=>x.kind==='ingredient').length}</b><small>PANTRY INGREDIENTS</small></div></div><div class="food-os-rank-card"><div><small>CHEF RANK</small><b data-food-os-rank>01 / Curious Cook</b></div><strong data-food-os-xp>0 XP</strong><div class="food-os-xp-track"><i data-food-os-xp-bar></i></div></div><section class="food-os-latest-card"><span class="food-os-eyebrow">LATEST DISCOVERY</span><div data-food-os-latest><span>✧</span><div><b>No discoveries yet</b><small>Your first combination will appear here.</small></div></div></section></div><div class="food-os-journal-title">RECENT FINDS</div><div class="food-os-recent-list" data-food-os-recent></div><div class="food-os-journal-title">EXPERIMENT HISTORY</div><div class="food-os-journal-list" data-food-journal-list></div><div class="food-os-achievements" data-food-achievements></div>`;
      if(id==='settings')body=`<div class="food-os-settings-block"><h3>Personalize your kitchen</h3><p>Choose a visual atmosphere for Food Foundry.</p><div class="food-os-theme-options"><button type="button" data-food-theme="aurora"><i></i><b>Aurora</b><small>Cool mint / deep blue</small></button><button type="button" data-food-theme="solar"><i></i><b>Solar</b><small>Warm amber / midnight</small></button><button type="button" data-food-theme="violet"><i></i><b>Violet</b><small>Orchid / dark plum</small></button></div></div><div class="food-os-settings-block"><h3>Cookbook data</h3><p>Your discoveries and list stay in this browser. Export a backup before clearing site data or switching devices.</p><button type="button" class="food-os-primary-action" data-food-export>Export cookbook backup</button><label class="food-os-file-action">Import cookbook backup<input type="file" data-food-import accept="application/json,.json"></label></div>`;
      if(id==='help')body=`<div class="food-os-help"><div class="food-os-help-hero"><span>✦</span><h3>A kitchen universe, one combination at a time.</h3><p>Discovery is always open. Expeditions are optional six-service runs, and neither mode erases your permanent Cookbook.</p></div><section><b>01 / DISCOVER</b><p>Open Discovery Lab and choose any two items from the selectors. Combine them to create a new dish, component or clearly labelled experiment.</p></section><section><b>02 / EXPLORE</b><p>Open Pantry to find unlocked ingredients. Use an ingredient’s Discovery Lab button to carry it into the first selector, then choose a second item.</p></section><section><b>03 / BUILD CHAINS</b><p>New discoveries become part of your permanent Cookbook and can be used as inputs for further combinations. Use the surprise button when you want an untried pair.</p></section><section><b>04 / TAKE AN EXPEDITION</b><p>Start a seeded six-service run when you want a challenge. Collect and prepare the requested ingredients, manage energy and actions, and serve each order. Upgrades use run coins only.</p></section><section><b>05 / KEEP YOUR WORK</b><p>Each served Expedition order becomes a permanent Cookbook dish and is saved exactly once. Abandoning or failing a run never removes earlier discoveries.</p></section><section><b>06 / READ THE FLAVOUR</b><p>Flavor profiles are estimates from ingredient tendencies, not laboratory measurements or tasting results. Generated pairings are not tested real-world recipes.</p></section><section><b>07 / TRY AT HOME, ONLY IF YOU LIKE</b><p>Some entries offer rough starting quantities for two servings. These are optional inspiration, not tested formulas. Check allergens and use reliable food-safety guidance.</p></section><section><b>08 / BACK UP</b><p>Your Cookbook and run are saved in this browser. Export a Food Foundry backup before clearing browser data or moving to another device.</p></section></div>`;
      return `<section class="food-os-window" data-food-window="${id}" role="dialog" aria-label="${esc(info[2])}" style="z-index:${++windowZ};left:${100+(windowOffset%3)*22}px;top:${18+(windowOffset%3)*24}px"><header class="food-os-window-titlebar" data-food-window-drag><span class="food-os-window-app-icon">${info[1]}</span><b>${info[2]}</b><div><button type="button" data-food-window-min title="Minimize">-</button><button type="button" data-food-window-max title="Maximize">□</button><button type="button" data-food-window-close title="Close">×</button></div></header><div class="food-os-window-body" data-food-window-body>${body}</div></section>`;
    }
    function fitFoodWindow(win){
      const layer=$f('[data-food-window-layer]');if(!layer||!win||!win.isConnected)return;
      const maxLeft=Math.max(6,layer.clientWidth-win.offsetWidth-6),maxTop=Math.max(6,layer.clientHeight-win.offsetHeight-6);
      const left=Number.parseFloat(win.style.left)||0,top=Number.parseFloat(win.style.top)||0;
      win.style.left=`${clamp(left,6,maxLeft)}px`;win.style.top=`${clamp(top,6,maxTop)}px`;
    }
    function fitFoodWindows(){
      $$f('[data-food-window]').forEach(win=>{if(win.style.display!=='none'&&!win.classList.contains('is-minimized'))fitFoodWindow(win);});
    }
    function openApp(id){
      if(!appDefs.some(x=>x[0]===id))return;
      const layer=$f('[data-food-window-layer]');let win=$f(`[data-food-window="${id}"]`);
      if(win){win.classList.remove('is-minimized');win.style.display='flex';focusWindow(win);renderApp(id,win);updateTaskbar();requestAnimationFrame(()=>fitFoodWindow(win));return;}
      windowOffset++;layer.insertAdjacentHTML('beforeend',appWindowMarkup(id));win=$f(`[data-food-window="${id}"]`);focusWindow(win);renderApp(id,win);updateTaskbar();setFoodStartMenuOpen(false);requestAnimationFrame(()=>fitFoodWindow(win));
    }
    function focusWindow(win){if(!win||win.style.display==='none'||win.classList.contains('is-minimized'))return;win.style.zIndex=String(++windowZ);$$f('[data-food-window]').forEach(w=>w.classList.toggle('is-active',w===win));updateTaskbar();}
    function focusTopFoodWindow(except=null){const next=$$f('[data-food-window]').filter(item=>item!==except&&item.style.display!=='none'&&!item.classList.contains('is-minimized')).sort((a,b)=>(Number(b.style.zIndex)||0)-(Number(a.style.zIndex)||0))[0];if(next)focusWindow(next);else updateTaskbar();}
    function minimizeFoodWindow(win){if(!win)return;win.style.display='none';win.classList.add('is-minimized');win.classList.remove('is-active');focusTopFoodWindow(win);}
    function minimizeAllFoodWindows(){ $$f('[data-food-window]').forEach(w=>{w.style.display='none';w.classList.add('is-minimized');w.classList.remove('is-active');});updateTaskbar();}
    function updateTaskbar(){
      const host=$f('[data-food-task-apps]');if(host){const fragment=document.createDocumentFragment();
        for(const win of $$f('[data-food-window]')){const id=win.dataset.foodWindow,app=appDefs.find(x=>x[0]===id),minimized=win.style.display==='none'||win.classList.contains('is-minimized'),active=win.classList.contains('is-active')&&!minimized,name=app?.[2]||id,button=foodNode('button',`food-os-task-app${minimized?' is-minimized':''}${active?' is-active':''}`);
          button.type='button';button.dataset.foodTaskWindow=id;button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',`${minimized?'Restore':active?'Minimize':'Focus'} ${name}`);button.textContent=`${app?.[1]||'◈'} ${name}`;fragment.append(button);
        }
        host.replaceChildren(fragment);
      }
      updateFoodEconomyUI();
    }
    function closeWindow(win){if(!win)return;const wasActive=win.classList.contains('is-active');win.remove();if(wasActive)focusTopFoodWindow();else updateTaskbar();}
    function renderPantry(win){
      const grid=win?.querySelector('[data-food-pantry-grid]');if(!grid)return;
      const q=(win.querySelector('[data-food-pantry-search]')?.value||'').trim().toLowerCase();
      const unlocked=new Set(state.known),items=[...foodIngredients.map(([id])=>baseItems[id]),...allItems().filter(item=>!baseItems[item.id]&&item.kind==='ingredient')].filter(item=>item&&item.kind==='ingredient'&&`${item.name} ${item.family} ${item.kind}`.toLowerCase().includes(q)).sort((a,b)=>{const order={bacon:0,apple:1};return (order[a.id]??2)-(order[b.id]??2)||a.name.localeCompare(b.name);});
      const unlockedCount=Math.max(0,state.known.filter(id=>baseItems[id]?.kind==='ingredient').length-2),unlockCost=25+unlockedCount*15;
      grid.replaceChildren();
      if(!items.length)grid.append(foodNode('p','food-os-muted','No matching ingredients.'));
      else for(const item of items){
        const isUnlocked=unlocked.has(item.id),article=foodNode('article',`food-os-pantry-item${isUnlocked?'':' is-locked'}`);
        if(isUnlocked){article.dataset.foodItem=item.id;article.draggable=true;article.append(foodNode('span','',foodEmoji(item)),foodNode('b','',item.name),foodNode('small','',itemKindLabel(item)));
          const pin=foodNode('button','','＋ USE IN DISCOVERY LAB');pin.type='button';pin.dataset.foodPin=item.id;
          const remove=foodNode('button','food-os-delete-button','Move to Trash');remove.type='button';remove.dataset.foodDeleteItem=item.id;remove.setAttribute('aria-label',`Move ${item.name} to Trashcan`);article.append(pin,remove);
        }else{article.dataset.foodLocked=item.id;const lock=foodNode('span','','🔒');lock.setAttribute('aria-hidden','true');article.append(lock,foodNode('b','',item.name),foodNode('small','','LOCKED INGREDIENT'));
          const unlock=foodNode('button','',`UNLOCK · ${foodFormatFlavor(unlockCost)} FLAVOR`);unlock.type='button';unlock.dataset.foodUnlock=item.id;unlock.dataset.foodUnlockCost=String(unlockCost);article.append(unlock);
        }
        grid.append(article);
      }
      const count=win.querySelector('[data-food-pantry-count]');if(count)count.textContent=`${state.known.filter(id=>getItem(id)?.kind==='ingredient').length} UNLOCKED / ${foodIngredients.filter(([,n,f])=>f!=='process').length} AVAILABLE`;
    }
    function renderTrash(win){
      const host=win?.querySelector('[data-food-trash-list]');if(!host)return;
      const batches=state.trash.slice().sort((a,b)=>b.removedAt-a.removedAt),count=batches.reduce((sum,batch)=>sum+batch.items.length,0),countNode=win.querySelector('[data-food-trash-count]');if(countNode)countNode.textContent=count.toLocaleString();
      host.replaceChildren();
      if(!batches.length){const emptyState=document.createElement('div'),icon=document.createElement('span'),heading=document.createElement('b'),message=document.createElement('p');emptyState.className='food-os-empty-detail';icon.textContent='🗑️';heading.textContent='Trash is empty.';message.textContent='Items you remove from Pantry or Recipe Library will appear here. You can restore them later.';emptyState.append(icon,heading,message);host.append(emptyState);}
      batches.forEach(batch=>{const article=document.createElement('article'),header=document.createElement('header'),identity=document.createElement('div'),heading=document.createElement('b'),meta=document.createElement('small'),badge=document.createElement('span'),list=document.createElement('ul'),actions=document.createElement('footer');article.className='food-os-trash-batch';heading.textContent=batch.items.length===1?batch.items[0].item.name:`${batch.items.length} removed items`;meta.textContent=`${new Date(batch.removedAt).toLocaleString()} · ${batch.items.length} item${batch.items.length===1?'':'s'}`;badge.textContent='RECOVERABLE';identity.append(heading,meta);header.append(identity,badge);batch.items.forEach(record=>{const itemRow=document.createElement('li'),icon=document.createElement('span'),description=document.createElement('span'),name=document.createElement('b'),kind=document.createElement('small');icon.textContent=foodEmoji(record.item);name.textContent=record.item.name;kind.textContent=record.base?'Built-in pantry item':record.item.kind==='dish'?'Saved recipe concept':record.item.kind==='experiment'?'Experiment':'Saved kitchen item';description.append(name,kind);itemRow.append(icon,description);list.append(itemRow);});const restore=document.createElement('button'),remove=document.createElement('button');restore.type=remove.type='button';restore.dataset.foodTrashRestore=batch.id;restore.textContent='Restore batch';remove.dataset.foodTrashDelete=batch.id;remove.className='food-os-delete-button';remove.textContent='Delete permanently';actions.append(restore,remove);article.append(header,list,actions);host.append(article);});
      const empty=win.querySelector('[data-food-trash-empty]');if(empty)empty.disabled=!count;
    }
    function renderRecipes(win){
      const list=win?.querySelector('[data-food-recipes-list]');if(!list)return;
      const q=(win.querySelector('[data-food-recipe-search]')?.value||'').trim().toLowerCase();
      const recipes=recipeList().filter(r=>`${r.name} ${r.ingredients.map(id=>getItem(id)?.name||id).join(' ')}`.toLowerCase().includes(q));
      list.replaceChildren();
      if(!recipes.length){list.append(foodNode('p','food-os-muted','No matching discoveries yet. Open Discovery Lab and combine two items from your pantry.'));}
      else for(const recipe of recipes){
        const canDelete=Boolean(state.items[recipe.id]&&!baseItems[recipe.id]);
        const article=foodNode('article','food-os-recipe-entry'),open=foodNode('button','food-os-recipe-row');
        open.type='button';open.dataset.foodRecipeOpen=recipe.id;
        const icon=foodNode('span','food-os-recipe-icon','✨'),copy=foodNode('span',''),name=foodNode('b','',recipe.name);
        const kind=recipe.resultKind==='dish'?'RECIPE CONCEPT':recipe.resultKind==='experiment'?'OPEN EXPERIMENT':'PREPARED COMPONENT';
        copy.append(name,foodNode('small','',`${kind} · ${recipe.ingredients.length} INPUTS`));
        open.append(icon,copy,foodNode('i','','›'));article.append(open);
        if(canDelete){const remove=foodNode('button','food-os-delete-button','Delete');remove.type='button';remove.dataset.foodDeleteRecipe=recipe.id;remove.setAttribute('aria-label',`Delete ${recipe.name}`);article.append(remove);}
        list.append(article);
      }
      const count=win.querySelector('[data-food-recipe-count]');if(count)count.textContent=`${recipes.length} DISCOVERIES`;
    }
    function renderShopping(win){
      const list=win?.querySelector('[data-food-shopping-list]');if(!list)return;
      list.replaceChildren();
      if(!state.shopping.length){const empty=foodNode('div','food-os-empty-detail');empty.append(foodNode('span','','🛒'),foodNode('b','','Your list is empty.'),foodNode('p','','Add ingredients or things to pick up next time.'));list.append(empty);}
      else for(const item of state.shopping){
        const row=foodNode('div',`food-os-shopping-row${item.done?' is-done':''}`),label=foodNode('label',''),toggle=foodNode('input','');
        toggle.type='checkbox';toggle.checked=Boolean(item.done);toggle.dataset.foodShoppingToggle=item.id;
        label.append(toggle,foodNode('span','',item.text));
        const remove=foodNode('button','','×');remove.type='button';remove.dataset.foodShoppingRemove=item.id;remove.setAttribute('aria-label',`Remove ${item.text}`);
        row.append(label,remove);list.append(row);
      }
      const count=win.querySelector('[data-food-shopping-count]');if(count)count.textContent=`${state.shopping.filter(x=>!x.done).length} TO BUY · ${state.shopping.length} TOTAL`;
    }
    function timerDisplay(){const ms=Math.max(0,timerRunning?timerEndsAt-Date.now():timerRemaining),seconds=Math.ceil(ms/1000),minutes=Math.floor(seconds/60),rest=seconds%60;return`${String(minutes).padStart(2,'0')}:${String(rest).padStart(2,'0')}`;}
    function updateTimer(){
      if(timerRunning){timerRemaining=Math.max(0,timerEndsAt-Date.now());if(timerRemaining<=0){timerRunning=false;timerRemaining=0;clearInterval(timerInterval);timerInterval=0;}}
      const win=$f('[data-food-window="timer"]');if(!win)return;
      const display=win.querySelector('[data-food-timer-display]');if(display)display.textContent=timerDisplay();
      const status=win.querySelector('[data-food-timer-status]');if(status)status.textContent=timerRemaining===0&&!timerRunning?'Time is up. Your kitchen timer has finished.':timerRunning?'Timer running…':timerRemaining<300000?'Timer paused.':'Timer is ready.';
      const start=win.querySelector('[data-food-timer-start]');if(start)start.textContent=timerRunning?'Running':'Start';
    }
    function renderJournal(win){
      if(!win)return;const discoveries=Object.keys(state.pairs).length,items=allItems(),dishes=items.filter(x=>x.kind==='dish').length;
      [['[data-food-journal-discoveries]',discoveries],['[data-food-journal-items]',items.length],['[data-food-journal-dishes]',dishes],['[data-food-journal-xp]',state.xp]].forEach(([selector,value])=>{const el=win.querySelector(selector);if(el)el.textContent=value;});
      const list=win.querySelector('[data-food-journal-list]');
      if(list){list.replaceChildren();const entries=state.log.map((entry,index)=>({entry,index})).slice(-25).reverse();
        if(!entries.length)list.append(foodNode('p','food-os-muted','No experiments yet. The first discovery is waiting.'));
        else for(const {entry,index} of entries){
          const a=getItem(entry.a),b=getItem(entry.b),result=getItem(entry.result),row=foodNode('div','food-os-journal-row'),identity=foodNode('span',''),name=foodNode('b','',result?.name||entry.result),inputs=foodNode('small','',`${a?.name||entry.a} + ${b?.name||entry.b}`),date=foodNode('time','',new Date(entry.at).toLocaleDateString()),remove=foodNode('button','food-os-delete-button','×');
          identity.append(name,inputs);remove.type='button';remove.dataset.foodDeleteLog=String(index);remove.setAttribute('aria-label','Remove journal entry');
          row.append(foodNode('span','',foodEmoji(result)),identity,date,remove);list.append(row);
        }
      }
      const badges=[['First fusion',discoveries>=1],['Sauce starter',items.some(x=>x.id==='tomato-garlic-sauce')],['Dish collector',dishes>=5],['Pantry explorer',items.filter(x=>x.kind==='component').length>=10],['Combination expert',discoveries>=25],['Foundry regular',discoveries>=50]];
      const achievements=win.querySelector('[data-food-achievements]');if(achievements){achievements.replaceChildren();for(const [name,earned] of badges)achievements.append(foodNode('span',`food-os-achievement${earned?' is-earned':''}`,`${earned?'✓':'○'} ${name}`));}
      drawProgress();
    }
    function renderDiscoveryLab(win){
      if(!win)return;
      const items=allItems().length,possible=items*(items-1)/2,discovered=Object.keys(state.pairs).filter(pair=>state.pairs[pair]&&getItem(state.pairs[pair])).length,remaining=Math.max(0,possible-discovered);
      const set=(selector,value)=>{const node=win.querySelector(selector);if(node)node.textContent=String(value);};
      set('[data-food-lab-items]',items);set('[data-food-lab-found]',discovered);set('[data-food-lab-remaining]',remaining.toLocaleString());
      const bar=win.querySelector('[data-food-lab-progress]');if(bar)bar.style.width=`${possible?Math.min(100,discovered/possible*100):0}%`;
      set('[data-food-lab-flavor]',foodFormatFlavor(state.game?.flavor||0));set('[data-food-lab-rate]',`+${foodFlavorRate()<10?foodFlavorRate().toFixed(1):foodFormatFlavor(foodFlavorRate())}/s`);
      const selectors=[...win.querySelectorAll('[data-food-lab-slot]')],known=allItems().slice().sort((a,b)=>a.name.localeCompare(b.name));
      selectors.forEach((select,index)=>{const wanted=select.value||selected[index]||'';select.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Choose an item…';select.append(blank);for(const item of known){const option=document.createElement('option');option.value=item.id;option.textContent=item.name;select.append(option);}select.value=known.some(item=>item.id===wanted)?wanted:'';});
      const latest=state.log.slice(-5).reverse(),list=win.querySelector('[data-food-lab-recent]');
      if(list){list.replaceChildren();if(!latest.length)list.append(foodNode('p','food-os-muted','No discoveries yet. The first combination is waiting.'));
        else for(const entry of latest){const a=getItem(entry.a),b=getItem(entry.b),result=getItem(entry.result),row=foodNode('div','food-os-lab-recent-row'),copy=foodNode('div',''),name=foodNode('b','',result?.name||'Discovery'),ingredients=foodNode('small','',`${a?.name||entry.a} + ${b?.name||entry.b}`),kind=result?.kind==='dish'?'RECIPE':result?.kind==='experiment'?'EXPERIMENT':'PREP';
          copy.append(name,ingredients);row.append(foodNode('span','',foodEmoji(result)),copy,foodNode('strong','',kind));list.append(row);
        }
      }
    }
    function renderFoodMarket(win){
      if(!win)return;const game=state.game,ruleHost=win.querySelector('[data-food-market-rules]'),equippedHost=win.querySelector('[data-food-equipped-rules]');
      const flavor=win.querySelector('[data-food-market-flavor]'),rate=win.querySelector('[data-food-market-rate]');if(flavor)flavor.textContent=foodFormatFlavor(game.flavor);if(rate)rate.textContent=`+${foodFlavorRate()<10?foodFlavorRate().toFixed(1):foodFormatFlavor(foodFlavorRate())} Flavor / sec`;
      const level=win.querySelector('[data-food-line-cook-level]'),lineButton=win.querySelector('[data-food-buy-line-cook]'),lineCost=FOOD_LINE_COOK_COSTS[game.lineCookLevel];if(level)level.textContent=`LEVEL ${game.lineCookLevel} / ${FOOD_LINE_COOK_COSTS.length}`;if(lineButton){lineButton.textContent=lineCost===undefined?'Maximum level reached':`Upgrade · ${foodFormatFlavor(lineCost)} Flavor`;lineButton.disabled=lineCost===undefined||game.flavor<lineCost;}
      const slotCost=FOOD_SLOT_COSTS[game.slots]??null,slotLabel=win.querySelector('[data-food-rule-slots]'),slotButton=win.querySelector('[data-food-buy-rule-slot]');if(slotLabel)slotLabel.textContent=`${game.slots} / 5 SLOTS`;if(slotButton){slotButton.textContent=slotCost===null?'All slots unlocked':`Unlock slot · ${foodFormatFlavor(slotCost)} Flavor`;slotButton.disabled=slotCost===null||game.flavor<slotCost;}
      if(equippedHost){equippedHost.replaceChildren();
        if(!game.equippedRules.length)equippedHost.append(foodNode('p','food-os-muted','No rules equipped yet. Purchase a rule below to shape your discoveries.'));
        else game.equippedRules.forEach((id,index)=>{const card=FOOD_KITCHEN_RULES.find(x=>x.id===id),name=card?.name||id,row=foodNode('div','food-os-equipped-rule'),order=foodNode('span','',String(index+1).padStart(2,'0')),identity=foodNode('b','',name),actions=foodNode('div','');
          const left=foodNode('button','','‹'),right=foodNode('button','','›'),unequip=foodNode('button','','Unequip');left.type=right.type=unequip.type='button';
          left.dataset.foodRuleMove='left';right.dataset.foodRuleMove='right';left.dataset.foodRuleId=right.dataset.foodRuleId=id;unequip.dataset.foodRuleUnequip=id;
          left.setAttribute('aria-label',`Move ${name} left`);right.setAttribute('aria-label',`Move ${name} right`);left.disabled=index===0;right.disabled=index===game.equippedRules.length-1;
          actions.append(left,right,unequip);row.append(order,identity,actions);equippedHost.append(row);
        });
      }
      if(ruleHost){ruleHost.replaceChildren();for(const card of FOOD_KITCHEN_RULES){
        const owned=game.ownedRules.includes(card.id),equipped=game.equippedRules.includes(card.id),canEquip=owned&&!equipped&&game.equippedRules.length<game.slots;
        const article=foodNode('article',`food-os-rule-card${equipped?' is-equipped':''}`),copy=foodNode('div',''),kind=card.type==='mult'?'MULTIPLIER':'FLAVOR BONUS',availability=owned?'OWNED':'AVAILABLE';
        copy.append(foodNode('small','',`${kind} · ${availability}`),foodNode('b','',card.name),foodNode('p','',card.desc));article.append(copy);
        if(!owned){const buy=foodNode('button','',`Buy · ${foodFormatFlavor(card.cost)} `);buy.type='button';buy.dataset.foodRuleBuy=card.id;buy.disabled=game.flavor<card.cost;article.append(buy);}
        else if(equipped)article.append(foodNode('span','food-os-rule-status','EQUIPPED'));
        else{const actions=foodNode('div','food-os-rule-actions'),equip=foodNode('button','','Equip'),sell=foodNode('button','food-os-market-sell',`Sell · ${foodFormatFlavor(Math.floor(card.cost*.5))}`);equip.type=sell.type='button';equip.dataset.foodRuleEquip=card.id;sell.dataset.foodRuleSell=card.id;equip.disabled=!canEquip;actions.append(equip,sell);article.append(actions);}
        ruleHost.append(article);
      }}
      const noteHost=win.querySelector('[data-food-market-note]');if(noteHost){const names=game.note.families.map(x=>FOOD_NOTE_NAMES[x]||x),complete=Boolean(game.note.complete),preview=foodNode('div',`food-os-note-preview${complete?' is-complete':''}`),copy=foodNode('div','');
        copy.append(foodNode('b','',names.join(' + ')),foodNode('small','',complete?'Completed: choose another whenever you like.':'Find one fresh combination using these two ingredient families.'));
        preview.append(foodNode('span','',complete?'✓':'✎'),copy,foodNode('strong','',complete?'COMPLETE':'NO TIMER'));noteHost.replaceChildren(preview);
      }
      const milestonesHost=win.querySelector('[data-food-market-milestones]');if(milestonesHost){const count=Object.keys(state.pairs).length;milestonesHost.replaceChildren();
        for(const milestone of FOOD_MILESTONES){const done=game.claimedMilestones.includes(milestone.count),ready=count>=milestone.count,row=foodNode('div',`food-os-milestone${done?' is-earned':''}`),copy=foodNode('div','');
          copy.append(foodNode('b','',milestone.label),foodNode('small','',`${milestone.count} new pair discoveries`));
          const status=done?'CLAIMED':ready?`+${foodFormatFlavor(milestone.reward)}`:`${count}/${milestone.count}`;row.append(foodNode('span','',done?'✓':ready?'✧':'○'),copy,foodNode('strong','',status));milestonesHost.append(row);
        }
      }
      updateFoodEconomyUI();
    }
    function addExpeditionRewardsToCookbook(targetState,ledger){
      if(!isPlainRecord(targetState)||!Array.isArray(ledger))throw new Error('Expedition cookbook reward data is malformed.');
      const pending=[],trashedIds=new Set((targetState.trash||[]).flatMap(batch=>(batch.items||[]).map(record=>record.id)));
      for(const reward of ledger){
        if(!isPlainRecord(reward)||typeof reward.key!=='string'||typeof reward.itemId!=='string'||!Array.isArray(reward.ingredientIds)||reward.ingredientIds.length<2||reward.ingredientIds.length>3)
          throw new Error('An Expedition cookbook reward is malformed.');
        if(reward.cookbookAdded===true)continue;
        if(trashedIds.has(reward.itemId)){reward.cookbookAdded=true;continue;}
        const existing=targetState.items?.[reward.itemId]||baseItems[reward.itemId]||null;
        if(existing){
          if(existing.origin!=='food-foundry-expedition'||existing.id!==reward.itemId)
            throw new Error('An Expedition reward ID conflicts with an existing Cookbook item. Existing data was preserved.');
          reward.cookbookAdded=true;continue;
        }
        const snapshot=Array.isArray(reward.ingredients)?reward.ingredients:[];
        const ingredients=reward.ingredientIds.map((id,index)=>{
          const saved=snapshot[index];
          const fallback=getItem(id);
          const item=saved&&saved.id===id?{id,name:cleanText(saved.name,40)||id,family:cleanText(saved.family,24)||'pantry'}:
            fallback?{id,name:fallback.name,family:fallback.family}:{id,name:id,family:'pantry'};
          return item;
        });
        if(ingredients.some((item,index)=>item.id!==reward.ingredientIds[index]))
          throw new Error('An Expedition dish has mismatched ingredient references.');
        pending.push({reward,ingredients});
      }
      if(targetState.known.length+pending.length>MAX_FOOD_RECORDS||Object.keys(targetState.items).length+pending.length>MAX_FOOD_RECORDS)
        throw new Error('There is not enough Cookbook space to record every Expedition reward. Export a backup and free space before continuing; the run reward was not saved.');
      let added=0;
      for(const {reward,ingredients} of pending){
        const id=reward.itemId,ingredientNames=ingredients.map(item=>item.name),day=Number(reward.orderId.slice(-2));
        const item=normalizeSavedItem(id,{
          id,name:cleanText(reward.name,80)||'Expedition Dish',family:'dish',kind:'dish',
          summary:'A permanent Cookbook discovery earned on Service '+day+' of a Food Foundry Expedition. Ingredients: '+ingredientNames.join(', ')+'. This is a virtual game result, not a tested recipe.',
          method:'Expedition menu concept only. This entry is not a tested recipe or cooking instruction. Use reliable recipes, check allergens and follow food-safety guidance before preparing real food.',
          recipeInputs:ingredients.map(entry=>entry.id).slice(0,8),sourceIngredients:ingredients.map(entry=>entry.id).slice(0,30),
          depth:1,rarity:'uncommon',origin:'food-foundry-expedition',createdAt:Number(reward.createdAt)||Date.now()
        });
        item.flavorProfile=flavorProfileForItem(item);
        targetState.items[id]=item;
        targetState.known.push(id);
        reward.cookbookAdded=true;
        const xpGain=10;
        targetState.xp=Math.max(0,Number(targetState.xp)||0)+xpGain;
        targetState.log.push({a:ingredients[0].id,b:ingredients[1].id,result:id,at:Number(reward.createdAt)||Date.now(),xp:xpGain,baseXp:xpGain,dailyBonus:0,flavor:0,rarity:'uncommon',expeditionRewardKey:reward.key});
        added++;
      }
      if(added){
        targetState.known=[...new Set(targetState.known)];
        targetState.log=targetState.log.slice(-250);
      }
      return added;
    }
    function hasExpeditionRewardCapacity(){
      return state.known.length+6<=MAX_FOOD_RECORDS&&Object.keys(state.items).length+6<=MAX_FOOD_RECORDS;
    }
    function renderExpeditionHome(){
      const run=state.expedition?.activeRun||null,continueButton=$f('[data-food-home-continue]'),startButton=$f('[data-food-home-start]'),progress=$f('[data-food-home-progress]');
      if(continueButton){continueButton.hidden=!run;continueButton.textContent=run?'Continue Expedition · Day '+run.day+'/6':'Continue Expedition';}
      if(startButton){startButton.disabled=Boolean(run)||!hasExpeditionRewardCapacity();startButton.textContent=run?'Expedition in progress':startButton.disabled?'Cookbook full':'Start Expedition';}
      if(progress)progress.textContent=run?'Your kitchen is on Day '+run.day+' of 6. '+run.actionsRemaining+' actions remain today.':state.expedition?.lastResult?'Last run: '+state.expedition.lastResult.status+' · '+state.expedition.lastResult.plates+' dishes served. Your discoveries remain saved.':'A short seeded run with six services, customer orders and permanent cookbook rewards.';
    }
    function renderExpedition(win){
      const host=win?.querySelector('[data-food-expedition]');if(!host)return;host.replaceChildren();
      if(!expeditionEngine){host.append(foodNode('p','food-os-muted','Expedition rules are loading.'));return;}
      const store=expeditionEngine.normalizeStore(state.expedition),run=store.activeRun;
      if(!run){
        const hero=foodNode('div','food-os-lab-hero'),icon=foodNode('span','','🥘'),copy=foodNode('div',''),eyebrow=foodNode('small','','ROGUELITE KITCHEN RUN / SIX SERVICES');
        copy.append(eyebrow,foodNode('h3','','Build a kitchen that can handle every order.'),foodNode('p','','Each service gives you a customer order, a small pantry and a few meaningful actions. Served dishes earn permanent cookbook rewards. You keep discoveries even when a run ends early.'));
        hero.append(icon,copy);host.append(hero);
        if(store.lastResult){const result=store.lastResult,summary=foodNode('section','food-os-lab-flavor-card');summary.append(foodNode('div','','Last Expedition: '+result.status.toUpperCase()),foodNode('p','',result.plates+' dishes served · '+result.score+' score · '+result.coins+' coins earned in the run. Permanent discoveries are retained.'));host.append(summary);}
        const label=foodNode('label','tool-control','Optional run seed');label.append(foodNode('small','tool-help','Use the same seed and pantry to replay the same six orders.'));
        const input=foodNode('input');input.type='text';input.maxLength=64;input.autocomplete='off';input.placeholder='Leave blank for a new random seed';input.setAttribute('aria-label','Optional Expedition seed');input.dataset.foodExpeditionSeed='';label.append(input);host.append(label);
        const canStart=hasExpeditionRewardCapacity();
        const start=foodNode('button','food-os-primary-action','Start six-day Expedition');start.type='button';start.dataset.foodExpeditionStart='';start.disabled=!canStart;host.append(start);
        host.append(foodNode('p','food-os-app-note',canStart?'The run is saved in your existing cookbook backup. Every served order becomes a permanent Cookbook dish; Kitchen Market Flavor remains separate.':'Your Cookbook is at its safe record limit. Export a backup and free six item slots before starting another Expedition.'));
        return;
      }
      const order=expeditionEngine.currentOrder(store);
      if(!order){host.append(foodNode('p','food-os-empty-detail','The active run has no valid order. Existing saved data is preserved; export a cookbook backup before making further changes.'));return;}
      const hero=foodNode('div','food-os-lab-hero'),icon=foodNode('span','','🍽️'),copy=foodNode('div','');
      copy.append(foodNode('small','','EXPEDITION / DAY '+run.day+' OF 6'),foodNode('h3','',order.title),foodNode('p','',order.event.name+' · '+order.event.description));
      hero.append(icon,copy);host.append(hero);
      const stats=foodNode('div','food-os-lab-stats');
      const stat=(label,value)=>{const node=foodNode('div','');node.append(foodNode('b','',String(value)),foodNode('small','',label));stats.append(node);};
      stat('ACTIONS',run.actionsRemaining+'/'+run.actionsMax);stat('ENERGY',run.energy+'/'+run.energyMax);stat('MORALE',run.morale+'/3');stat('SERVICE COINS',run.coins);
      host.append(stats);
      const required=foodNode('section','food-os-market-panel');
      required.append(foodNode('h3','','Today’s ingredients'),foodNode('p','food-os-app-note','Collect anything missing, prepare each item, then serve the order.'));
      let missing=0;
      for(const id of order.required){
        const item=run.ingredientCatalog.find(entry=>entry.id===id);if(!item)continue;
        const prepared=run.prepared[id]===true,stock=Number(run.stock[id]||0),row=foodNode('article','food-os-pantry-item');
        row.append(foodNode('span','',prepared?'✓':stock>0?'🧺':'＋'),foodNode('b','',item.name),foodNode('small','',prepared?'PREPARED':stock>0?'IN PANTRY':'NEEDS COLLECTING'));
        if(!prepared){
          missing++;
          const action=stock>0?'prepare':'source',button=foodNode('button','tool-button',stock>0?'Prepare '+item.name:'Collect '+item.name);
          button.type='button';button.dataset.foodExpeditionAction=action;button.dataset.foodIngredientId=id;button.disabled=run.actionsRemaining<1||(action==='prepare'&&run.energy<1);row.append(button);
        }else row.append(foodNode('small','food-os-muted','Ready to cook'));
        required.append(row);
      }
      host.append(required);
      const controls=foodNode('div','food-os-lab-actions');
      const cook=foodNode('button','food-os-primary-action','Cook and serve order');cook.type='button';cook.dataset.foodExpeditionAction='cook';cook.disabled=missing>0||run.energy<1||run.actionsRemaining<1;controls.append(cook);
      const rest=foodNode('button','tool-button','Rest · +1 energy');rest.type='button';rest.dataset.foodExpeditionAction='rest';rest.disabled=run.energy>=run.energyMax||run.actionsRemaining<1;controls.append(rest);
      const skip=foodNode('button','tool-button','Skip service');skip.type='button';skip.dataset.foodExpeditionAction='skip';skip.disabled=run.actionsRemaining<1;controls.append(skip);
      host.append(controls);
      if(run.lastAction)host.append(foodNode('p','food-os-app-note',run.lastAction.message));
      const upgrades=foodNode('section','food-os-market-panel');upgrades.append(foodNode('h3','','Run upgrades'),foodNode('p','food-os-app-note','Temporary upgrades use Expedition coins only. They never spend your permanent Kitchen Market Flavor.'));
      for(const [id,upgrade] of Object.entries(expeditionEngine.upgrades)){
        const bought=run.upgrades[id]===true,card=foodNode('article','food-os-pantry-item');
        card.append(foodNode('b','',upgrade.label),foodNode('small','',upgrade.description));
        const button=foodNode('button','tool-button',bought?'Equipped':'Buy · '+upgrade.cost+' coins');button.type='button';button.dataset.foodExpeditionUpgrade=id;button.disabled=bought||run.coins<upgrade.cost;card.append(button);upgrades.append(card);
      }
      host.append(upgrades);
      const abandon=foodNode('button','tool-button','Abandon Expedition');abandon.type='button';abandon.dataset.foodExpeditionAbandon='';host.append(abandon);
    }
    async function saveExpeditionState(nextStore,message){
      const previous=cloneFoodState();
      try{
        state.expedition=nextStore;
        const newDiscoveries=addExpeditionRewardsToCookbook(state,nextStore.rewardLedger);
        if(!await persist()){state=previous;renderExpeditionHome();drawProgress();refreshOpenApps();return false;}
        renderExpeditionHome();drawProgress();refreshOpenApps();
        if(message)updateStatus(newDiscoveries?message+' '+newDiscoveries+' permanent Cookbook dish'+(newDiscoveries===1?' was':'es were')+' added.':message);
        return true;
      }catch(error){state=previous;throw error;}
    }
    async function startFoodExpedition(win){
      try{
        if(!hasExpeditionRewardCapacity())throw new Error('Your Cookbook needs six free item slots before another Expedition can begin. Export a backup and move older unused items to Trash first.');
        const seed=cleanText(win?.querySelector('[data-food-expedition-seed]')?.value||'',64)||('kitchen-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8));
        const ingredients=[...new Map(state.known.map(getItem).filter(item=>item&&item.kind==='ingredient').slice(0,150).map(item=>[item.id,{id:item.id,name:item.name,family:item.family}])).values()];
        const result=expeditionEngine.startRun(state.expedition,{runId:'exp-'+uid(),seed,ingredients,createdAt:Date.now()});
        if(await saveExpeditionState(result.store,'Expedition started. Your six service days are ready.'))renderExpedition(win);
      }catch(error){updateStatus(String(error?.message||error).slice(0,180));}
    }
    async function runFoodExpeditionAction(type,ingredientId){
      try{
        const result=expeditionEngine.applyAction(state.expedition,{type,ingredientId:ingredientId||undefined});
        await saveExpeditionState(result.store,result.receipt?.message||'Expedition progress saved.');
      }catch(error){updateStatus(String(error?.message||error).slice(0,180));}
    }
    async function buyFoodExpeditionUpgrade(id){
      try{const result=expeditionEngine.buyUpgrade(state.expedition,id);await saveExpeditionState(result.store,result.receipt.message);}
      catch(error){updateStatus(String(error?.message||error).slice(0,180));}
    }
    async function abandonFoodExpedition(){
      if(!window.confirm('Abandon this Expedition? Served dishes and permanent rewards will remain in your Cookbook.'))return;
      try{const result=expeditionEngine.abandonRun(state.expedition);await saveExpeditionState(result.store,result.receipt.message);}
      catch(error){updateStatus(String(error?.message||error).slice(0,180));}
    }
    function renderApp(id,win=$f(`[data-food-window="${id}"]`)){
      if(!win)return;
      if(id==='expedition')renderExpedition(win);if(id==='discovery')renderDiscoveryLab(win);if(id==='pantry')renderPantry(win);if(id==='recipes')renderRecipes(win);if(id==='trash')renderTrash(win);if(id==='market')renderFoodMarket(win);if(id==='shopping')renderShopping(win);if(id==='journal')renderJournal(win);if(id==='timer')updateTimer();
      if(id==='settings')win.querySelectorAll('[data-food-theme]').forEach(b=>b.classList.toggle('is-current',b.dataset.foodTheme===$f('.food-os').dataset.theme));
    }
    function refreshOpenApps(){['expedition','discovery','pantry','recipes','trash','market','shopping','journal'].forEach(id=>{const win=$f(`[data-food-window="${id}"]`);if(win)renderApp(id,win);});}
    function updateClock(){const now=new Date();const time=now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});const date=now.toLocaleDateString([], {weekday:'long',year:'numeric',month:'long',day:'numeric'});$f('[data-food-os-clock]').textContent=time;$f('[data-food-os-date]').textContent=now.toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'}).toUpperCase();const d=$f('[data-food-clock-date]'),t=$f('[data-food-clock-time]');if(d)d.textContent=date;if(t)t.textContent=time;}
    const foodShell=$f('.food-os');
    function setFoodStartMenuOpen(open){const menu=$f('[data-food-start-menu]'),toggle=$f('[data-food-start-toggle]');if(!menu||!toggle)return;const next=Boolean(open);menu.hidden=!next;toggle.setAttribute('aria-expanded',String(next));toggle.setAttribute('aria-label',next?'Close Food Foundry application launcher':'Open Food Foundry application launcher');if(next)requestAnimationFrame(()=>$f('[data-food-launch-search]')?.focus({preventScroll:true}));}
    const foodFullscreen=bindOsFullscreen(foodShell,$f('[data-food-fullscreen]'),message=>updateStatus(message));
    const toggleFoodFullscreen=foodFullscreen.toggle;
    function foodContextAt(e){const menu=$f('[data-food-context-menu]'),box=foodShell.getBoundingClientRect();menu.hidden=false;menu.style.left=`${Math.max(6,Math.min(e.clientX-box.left,box.width-194))}px`;menu.style.top=`${Math.max(6,Math.min(e.clientY-box.top,box.height-250))}px`; }

    root.inert=true;root.setAttribute('aria-busy','true');
    restore();if(!state.game)state.game=normalizeKitchenGame(null,state.pairs,state.items);try{lastPersistedState=JSON.stringify({...state,version:2});}catch(_){lastPersistedState=null;}readFoodIconLayout();applyTheme(safeGet(THEME_KEY,'aurora'));renderDesktop();renderFoodIconLayout();drawProgress();updateFoodEconomyUI();updateClock();updateTaskbar();renderExpeditionHome();
    window.addEventListener('resize',fitFoodWindows,{passive:true});
    window.addEventListener('storage',handlePantryStorageChange);
    const safeAsyncEvent=handler=>event=>{
      try{const result=handler(event);if(result&&typeof result.then==='function')result.catch(error=>setFeedback(`Food Foundry action failed safely: ${String(error?.message||error).slice(0,160)}`));}
      catch(error){setFeedback(`Food Foundry action failed safely: ${String(error?.message||error).slice(0,160)}`);}
    };
    root.addEventListener('click',safeAsyncEvent(/** @param {CurioidDOMEvent} e */ async e=>{
      if(!nourishmentReady||persistPendingCount>0)return;
      const expeditionStart=e.target.closest('[data-food-expedition-start]');if(expeditionStart){await startFoodExpedition(expeditionStart.closest('[data-food-window]'));return;}
      const expeditionAction=e.target.closest('[data-food-expedition-action]');if(expeditionAction){await runFoodExpeditionAction(expeditionAction.dataset.foodExpeditionAction,expeditionAction.dataset.foodIngredientId);return;}
      const expeditionUpgrade=e.target.closest('[data-food-expedition-upgrade]');if(expeditionUpgrade){await buyFoodExpeditionUpgrade(expeditionUpgrade.dataset.foodExpeditionUpgrade);return;}
      if(e.target.closest('[data-food-expedition-abandon]')){await abandonFoodExpedition();return;}
      if(e.target.closest('[data-food-lab-combine]')){const slots=[...e.target.closest('[data-food-window]')?.querySelectorAll('[data-food-lab-slot]')||[]];selected=[slots[0]?.value||null,slots[1]?.value||null];await combine(selected[0],selected[1]);return;}
      const launch=e.target.closest('[data-food-launch]');if(launch){
        if(launch.dataset.foodFreeIcon&&lastFoodIconDrag?.id===launch.dataset.foodFreeIcon&&Date.now()-lastFoodIconDrag.at<500){lastFoodIconDrag=null;return;}
        openApp(launch.dataset.foodLaunch);return;
      }
      const iconMode=e.target.closest('[data-food-icon-mode]');if(iconMode){const previousLayout=JSON.parse(JSON.stringify(iconLayout));iconLayout.mode=iconLayout.mode==='free'?'structured':'free';if(await saveFoodIconLayout()){renderFoodIconLayout();renderDesktop();updateStatus(iconLayout.mode==='free'?'Free desktop: drag application shortcuts and every kitchen item to arrange your workspace.':'Structured saved layout restored.');}else{iconLayout=previousLayout;renderFoodIconLayout();renderDesktop();}return;}
      const addTool=e.target.closest('[data-food-add-tool]');if(addTool){await addWorkspaceItem(addTool.dataset.foodAddTool);return;}
      if(e.target.closest('[data-food-show-desktop]')){minimizeAllFoodWindows();return;}
      if(e.target.closest('[data-food-clock-toggle]')){const panel=$f('[data-food-clock-panel]');panel.hidden=!panel.hidden;e.target.closest('[data-food-clock-toggle]').setAttribute('aria-expanded',String(!panel.hidden));return;}
      if(e.target.closest('[data-food-notifications]')){openApp('journal');return;}
      if(e.target.closest('[data-food-flavor-monitor]')||e.target.closest('[data-food-open-market]')){openApp('market');return;}
      if(e.target.closest('[data-food-note-next]')){await chooseNextKitchenNote();return;}
      const contextAction=e.target.closest('[data-food-context]');if(contextAction){$f('[data-food-context-menu]').hidden=true;const action=contextAction.dataset.foodContext;if(action==='refresh'){renderDesktop();drawProgress();updateStatus('Desktop refreshed. Your cookbook is safe.');}if(action==='pantry')openApp('pantry');if(action==='recipes')openApp('recipes');if(action==='settings')openApp('settings');if(action==='minimize')minimizeAllFoodWindows();if(action==='restore'){const windows=$$f('[data-food-window]');windows.forEach(w=>{w.style.display='flex';w.classList.remove('is-minimized');w.classList.remove('is-active');});focusTopFoodWindow();}if(action==='fullscreen')toggleFoodFullscreen();return;}
      if(e.target.closest('[data-food-start-toggle]')){setFoodStartMenuOpen($f('[data-food-start-menu]').hidden);return;}
      if(e.target.closest('[data-food-start-close]')){setFoodStartMenuOpen(false);$f('[data-food-start-toggle]')?.focus();return;}
      if(e.target.closest('[data-food-open-settings]')){$f('[data-food-clock-panel]').hidden=true;$f('[data-food-clock-toggle]').setAttribute('aria-expanded','false');openApp('settings');return;}
      if(e.target.closest('[data-food-open-library]')){openApp('recipes');return;}
      if(e.target.closest('[data-food-open-pantry]')){openApp('pantry');return;}
      if(e.target.closest('[data-food-open-journal]')){$f('[data-food-clock-panel]').hidden=true;$f('[data-food-clock-toggle]').setAttribute('aria-expanded','false');openApp('journal');return;}
      if(e.target.closest('[data-food-lab-surprise]')){const win=e.target.closest('[data-food-window]');await randomPair();if(win)renderDiscoveryLab(win);return;}
      const desktopItem=e.target.closest('[data-food-desktop-item]');if(desktopItem){if(e.detail!==2)selectDesktopItem(desktopItem.dataset.foodDesktopItem);return;}
      if(e.target.closest('[data-food-fuse]')){await combine();return;}
      if(e.target.closest('[data-food-clear-desktop]')){await clearFoodDesktopShortcuts();return;}
      if(e.target.closest('[data-food-clear-selection]')){selected=[null,null];renderDesktop();updateStatus('Selection cleared. Your discoveries are safe.');return;}
      const task=e.target.closest('[data-food-task-window]');if(task){const win=$f(`[data-food-window="${task.dataset.foodTaskWindow}"]`);if(win){const minimized=win.style.display==='none'||win.classList.contains('is-minimized');if(minimized){win.style.display='flex';win.classList.remove('is-minimized');focusWindow(win);}else if(win.classList.contains('is-active')){win.style.display='none';win.classList.add('is-minimized');win.classList.remove('is-active');const next=$$f('[data-food-window]').filter(item=>item!==win&&item.style.display!=='none'&&!item.classList.contains('is-minimized')).sort((a,b)=>(Number(b.style.zIndex)||0)-(Number(a.style.zIndex)||0))[0];if(next)focusWindow(next);}else focusWindow(win);updateTaskbar();}return;}
      const close=e.target.closest('[data-food-window-close]');if(close){closeWindow(close.closest('[data-food-window]'));return;}
      const min=e.target.closest('[data-food-window-min]');if(min){minimizeFoodWindow(min.closest('[data-food-window]'));return;}
      const max=e.target.closest('[data-food-window-max]');if(max){const win=max.closest('[data-food-window]');win.classList.toggle('is-maximized');max.textContent=win.classList.contains('is-maximized')?'❐':'□';focusWindow(win);return;}
      const trashRestore=e.target.closest('[data-food-trash-restore]');if(trashRestore){await restoreTrashBatch(trashRestore.dataset.foodTrashRestore);return;}
      const trashDelete=e.target.closest('[data-food-trash-delete]');if(trashDelete){await permanentlyDeleteTrashBatch(trashDelete.dataset.foodTrashDelete);return;}
      if(e.target.closest('[data-food-trash-empty]')){await emptyFoodTrash();return;}
      const deleteItem=e.target.closest('[data-food-delete-item],[data-food-delete-recipe]');if(deleteItem){const id=deleteItem.dataset.foodDeleteItem||deleteItem.dataset.foodDeleteRecipe,item=getItem(id);if(!item||!state.known.includes(id)){updateStatus('That item is no longer in your active pantry.');return;}const dependents=Object.values(state.items).filter(x=>Array.isArray(x.recipeInputs)&&x.recipeInputs.includes(id)).length;if(window.confirm(`Move “${item.name}”${dependents?` and its dependent discoveries (${dependents} direct)` : ''} to Trashcan? You can restore the batch later.`))await deleteFoundryItem(id);return;}
      const deleteLog=e.target.closest('[data-food-delete-log]');if(deleteLog){const index=Number(deleteLog.dataset.foodDeleteLog);if(Number.isInteger(index)&&index>=0&&index<state.log.length&&window.confirm('Remove this journal entry? The saved discovery itself will remain.')){state.log.splice(index,1);if(await persist()){renderJournal(deleteLog.closest('[data-food-window]'));updateStatus('Journal entry removed.');}else renderJournal(deleteLog.closest('[data-food-window]'));}return;}
      const unlock=e.target.closest('[data-food-unlock]');if(unlock){const id=unlock.dataset.foodUnlock,cost=Math.max(0,Math.min(1e8,Number(unlock.dataset.foodUnlockCost)||0));if(!baseItems[id]||state.known.includes(id))return;if(state.game.flavor<cost){updateStatus(`You need ${foodFormatFlavor(cost-state.game.flavor)} more Flavor to unlock ${baseItems[id].name}. Discover authored dishes to earn Flavor.`);return;}const previous=state.game.flavor;state.game.flavor-=cost;state.known.push(id);if(await persist()){renderPantry(unlock.closest('[data-food-window]'));updateFoodEconomyUI();updateStatus(`${baseItems[id].name} unlocked for ${foodFormatFlavor(cost)} Flavor.`);}else{state.known=state.known.filter(x=>x!==id);state.game.flavor=previous;}return;}
      const pin=e.target.closest('[data-food-pin]');if(pin){
        const id=pin.dataset.foodPin,item=getItem(id);if(!item||!state.known.includes(id))return;
        openApp('discovery');
        const lab=$f('[data-food-window="discovery"]');
        if(!lab)return;
        const selectors=[...lab.querySelectorAll('[data-food-lab-slot]')];
        selectors.forEach(select=>{select.value='';});
        selected=[id,null];renderDiscoveryLab(lab);
        if(selectors[0]){selectors[0].value=id;selectors[0].focus({preventScroll:true});}
        if(selectors[1])selectors[1].value='';
        updateStatus(item.name+' is selected in Discovery Lab. Choose a second item to combine it.');
        return;
      }
      const recipe=e.target.closest('[data-food-recipe-open]');if(recipe){const r=recipeList().find(x=>x.id===recipe.dataset.foodRecipeOpen);showRecipeDetail(recipe.closest('[data-food-window]')?.querySelector('[data-food-recipe-detail-host]'),r);return;}
      const resultDetail=e.target.closest('[data-food-result-details]');if(resultDetail){openApp('recipes');const win=$f('[data-food-window="recipes"]');const item=getItem(resultDetail.dataset.foodResultDetails);if(item)showRecipeDetail(win?.querySelector('[data-food-recipe-detail-host]'),{id:item.id,name:item.name,ingredients:item.recipeInputs||[],method:item.method,summary:item.summary,kind:'discovered',resultKind:item.kind,flavorProfile:item.flavorProfile,rarity:item.rarity,depth:item.depth});return;}
      const recent=e.target.closest('[data-food-recent-open]');if(recent){const item=getItem(recent.dataset.foodRecentOpen);if(item){openApp('recipes');const win=$f('[data-food-window="recipes"]');showRecipeDetail(win?.querySelector('[data-food-recipe-detail-host]'),{id:item.id,name:item.name,ingredients:item.recipeInputs||[],method:item.method,summary:item.summary,kind:'discovered',resultKind:item.kind,flavorProfile:item.flavorProfile,rarity:item.rarity,depth:item.depth});}return;}
      const ruleBuy=e.target.closest('[data-food-rule-buy]');if(ruleBuy){const card=FOOD_KITCHEN_RULES.find(x=>x.id===ruleBuy.dataset.foodRuleBuy);if(!card||state.game.ownedRules.includes(card.id))return;if(state.game.flavor<card.cost){updateStatus('You need a little more Flavor for that Kitchen Rule.');return;}state.game.flavor-=card.cost;state.game.ownedRules.push(card.id);if(await persist()){renderFoodMarket(ruleBuy.closest('[data-food-window]'));updateStatus(`${card.name} added to your Kitchen Rules collection.`);}return;}
      const ruleEquip=e.target.closest('[data-food-rule-equip]');if(ruleEquip){const id=ruleEquip.dataset.foodRuleEquip;if(!state.game.ownedRules.includes(id)||state.game.equippedRules.includes(id))return;if(state.game.equippedRules.length>=state.game.slots){updateStatus('Unlock another Kitchen Rule slot before equipping more cards.');return;}state.game.equippedRules.push(id);if(await persist()){renderFoodMarket(ruleEquip.closest('[data-food-window]'));updateStatus('Kitchen Rule equipped. Its position matters: effects are evaluated from left to right.');}return;}
      const ruleUnequip=e.target.closest('[data-food-rule-unequip]');if(ruleUnequip){state.game.equippedRules=state.game.equippedRules.filter(id=>id!==ruleUnequip.dataset.foodRuleUnequip);if(await persist())renderFoodMarket(ruleUnequip.closest('[data-food-window]'));return;}
      const ruleSell=e.target.closest('[data-food-rule-sell]');if(ruleSell){const id=ruleSell.dataset.foodRuleSell,card=FOOD_KITCHEN_RULES.find(x=>x.id===id);if(!card||!state.game.ownedRules.includes(id)||state.game.equippedRules.includes(id))return;state.game.ownedRules=state.game.ownedRules.filter(x=>x!==id);const refund=Math.floor(card.cost*.5);state.game.flavor=Math.min(1e12,state.game.flavor+refund);if(await persist()){renderFoodMarket(ruleSell.closest('[data-food-window]'));updateStatus(`${card.name} sold for ${foodFormatFlavor(refund)} Flavor.`);}return;}
      const moveRule=e.target.closest('[data-food-rule-move]');if(moveRule){const id=moveRule.dataset.foodRuleId,index=state.game.equippedRules.indexOf(id),next=index+(moveRule.dataset.foodRuleMove==='left'?-1:1);if(index<0||next<0||next>=state.game.equippedRules.length)return;[state.game.equippedRules[index],state.game.equippedRules[next]]=[state.game.equippedRules[next],state.game.equippedRules[index]];if(await persist())renderFoodMarket(moveRule.closest('[data-food-window]'));return;}
      if(e.target.closest('[data-food-buy-line-cook]')){const level=state.game.lineCookLevel,cost=FOOD_LINE_COOK_COSTS[level];if(cost===undefined||state.game.flavor<cost)return;state.game.flavor-=cost;state.game.lineCookLevel++;if(await persist()){renderFoodMarket(e.target.closest('[data-food-window]'));updateFoodEconomyUI();updateStatus(`Line Cook upgraded to level ${state.game.lineCookLevel}. Passive Flavor is now stronger.`);}return;}
      if(e.target.closest('[data-food-buy-rule-slot]')){const cost=FOOD_SLOT_COSTS[state.game.slots];if(cost===undefined||state.game.flavor<cost)return;state.game.flavor-=cost;state.game.slots++;if(await persist()){renderFoodMarket(e.target.closest('[data-food-window]'));updateStatus(`Kitchen Rule slot ${state.game.slots} unlocked.`);}return;}
      const theme=e.target.closest('[data-food-theme]');if(theme){applyTheme(theme.dataset.foodTheme);renderApp('settings');return;}
      const preset=e.target.closest('[data-food-timer-preset]');if(preset){timerRunning=false;clearInterval(timerInterval);timerInterval=0;timerRemaining=Number(preset.dataset.foodTimerPreset)*60000;const input=$f('[data-food-window="timer"] [data-food-timer-minutes]');if(input)input.value=preset.dataset.foodTimerPreset;updateTimer();return;}
      if(e.target.closest('[data-food-timer-start]')){const win=$f('[data-food-window="timer"]'),input=win?.querySelector('[data-food-timer-minutes]');if(!timerRunning&&timerRemaining<=0)timerRemaining=Math.max(1,Math.min(180,Number(input?.value)||5))*60000;if(!timerRunning){timerEndsAt=Date.now()+timerRemaining;timerRunning=true;clearInterval(timerInterval);timerInterval=setInterval(updateTimer,250);}updateTimer();return;}
      if(e.target.closest('[data-food-timer-pause]')){if(timerRunning){timerRemaining=Math.max(0,timerEndsAt-Date.now());timerRunning=false;clearInterval(timerInterval);timerInterval=0;}updateTimer();return;}
      if(e.target.closest('[data-food-timer-reset]')){timerRunning=false;clearInterval(timerInterval);timerInterval=0;const input=$f('[data-food-window="timer"] [data-food-timer-minutes]');timerRemaining=Math.max(1,Math.min(180,Number(input?.value)||5))*60000;updateTimer();return;}
      const toggle=e.target.closest('[data-food-shopping-toggle]');if(toggle){const item=state.shopping.find(x=>x.id===toggle.dataset.foodShoppingToggle);if(item){const previous=item.done;item.done=toggle.checked;if(!await persist())item.done=previous;}renderShopping(toggle.closest('[data-food-window]'));return;}
      const remove=e.target.closest('[data-food-shopping-remove]');if(remove){const previous=state.shopping;state.shopping=state.shopping.filter(x=>x.id!==remove.dataset.foodShoppingRemove);if(!await persist())state.shopping=previous;renderShopping(remove.closest('[data-food-window]'));return;}
      if(e.target.closest('[data-food-shopping-clear]')){const previous=state.shopping;state.shopping=state.shopping.filter(x=>!x.done);if(!await persist())state.shopping=previous;renderShopping(e.target.closest('[data-food-window]'));return;}
      if(e.target.closest('[data-food-export]')){exportBackup();return;}
        }));
    root.addEventListener('dblclick',/** @param {CurioidDOMEvent} e */ safeAsyncEvent(async e=>{if(!nourishmentReady||persistPendingCount>0)return;const item=e.target.closest('[data-food-desktop-item]');if(!item)return;const id=item.dataset.foodDesktopItem;if(selected[0]&&selected[0]!==id){selected=[selected[0],id];await combine(selected[0],selected[1]);}else{updateStatus('Select a different second ingredient first, then double-click it to combine.');}    }));
    root.addEventListener('input',/** @param {CurioidDOMEvent} e */ e=>{
      if(e.target.matches('[data-food-launch-search]')){const q=e.target.value.trim().toLowerCase();$$f('[data-food-start-grid] button').forEach(b=>{b.hidden=!b.dataset.launchName.includes(q);});return;}
      if(e.target.matches('[data-food-desktop-search]')){renderDesktop();return;}
      if(e.target.matches('[data-food-pantry-search]')){renderPantry(e.target.closest('[data-food-window]'));return;}
      if(e.target.matches('[data-food-recipe-search]')){renderRecipes(e.target.closest('[data-food-window]'));return;}
      if(e.target.matches('[data-food-timer-minutes]')&&!timerRunning){timerRemaining=Math.max(1,Math.min(180,Number(e.target.value)||5))*60000;updateTimer();return;}
    });
    root.addEventListener('submit',/** @param {CurioidDOMEvent} e */ safeAsyncEvent(async e=>{if(!nourishmentReady||persistPendingCount>0){e.preventDefault();return;}
      const custom=e.target.closest('[data-food-custom-form]');if(custom){e.preventDefault();const input=custom.querySelector('[data-food-custom-input]');if(await addCustomItem(input.value)){input.value='';}return;}
      const shopping=e.target.closest('[data-food-shopping-form]');if(shopping){e.preventDefault();const input=shopping.querySelector('[data-food-shopping-input]'),text=cleanText(input.value,100);if(text){state.shopping.push({id:`shop-${uid()}`,text,done:false});if(await persist())input.value='';renderShopping(shopping.closest('[data-food-window]'));}return;}
        }));
    root.addEventListener('change',/** @param {CurioidDOMEvent} e */ e=>{if(e.target.matches('[data-food-import]')){const file=e.target.files?.[0];e.target.value='';importBackup(file);}});
    root.addEventListener('dragstart',/** @param {CurioidDOMEvent} e */ e=>{if(iconLayout.mode==='free'&&e.target.closest('[data-food-desktop-item]')){e.preventDefault();return;}const item=e.target.closest('[data-food-desktop-item],[data-food-item]');if(!item)return;dragId=item.dataset.foodDesktopItem||item.dataset.foodItem||null;if(e.dataTransfer&&dragId){e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='copy';}});
    root.addEventListener('dragover',/** @param {CurioidDOMEvent} e */ e=>{const target=e.target.closest('[data-food-desktop-item]'),canvas=!target?e.target.closest('[data-food-desktop-items]'):null;if(!dragId)return;if(target&&target.dataset.foodDesktopItem===dragId)return;if(!target&&!canvas)return;e.preventDefault();(target||canvas).classList.add('is-drop-target');if(e.dataTransfer)e.dataTransfer.dropEffect='copy';});
    root.addEventListener('dragleave',/** @param {CurioidDOMEvent} e */ e=>{const target=e.target.closest('[data-food-desktop-item],[data-food-desktop-items]');if(target&&!target.contains(e.relatedTarget))target.classList.remove('is-drop-target');});
    root.addEventListener('drop',/** @param {CurioidDOMEvent} e */ safeAsyncEvent(async e=>{if(!nourishmentReady||persistPendingCount>0)return;const target=e.target.closest('[data-food-desktop-item]'),canvas=!target?e.target.closest('[data-food-desktop-items]'):null;if(!dragId||(!target&&!canvas))return;e.preventDefault();(target||canvas).classList.remove('is-drop-target');if(target){if(target.dataset.foodDesktopItem!==dragId)await combine(dragId,target.dataset.foodDesktopItem);}else await addWorkspaceItem(dragId);dragId=null;    }));
    root.addEventListener('dragend',()=>{dragId=null;$$f('.is-drop-target').forEach(node=>node.classList.remove('is-drop-target'));});
    root.addEventListener('pointerdown',/** @param {CurioidDOMEvent} e */ e=>{
      const item=e.target.closest('[data-food-free-item]'),icon=e.target.closest('[data-food-free-icon]'),target=item||icon;
      if(!target||iconLayout.mode!=='free'||e.button!==0)return;
      const kind=item?'item':'app',host=item?$f('[data-food-free-item-canvas]'):$f('[data-food-free-icons]');if(!host)return;
      const bounds=host.getBoundingClientRect(),rect=target.getBoundingClientRect();
      foodIconDrag={kind,element:target,host,id:item?item.dataset.foodFreeItem:icon.dataset.foodFreeIcon,pointerId:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left-bounds.left,top:rect.top-bounds.top,moved:false};
      try{target.setPointerCapture(e.pointerId);}catch(_){}
    });
    root.addEventListener('pointermove',/** @param {CurioidDOMEvent} e */ e=>{
      if(!nourishmentReady||persistPendingCount>0){foodIconDrag=null;return;}
      const d=foodIconDrag;if(!d||d.pointerId!==e.pointerId)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!d.moved&&Math.hypot(dx,dy)<4)return;d.moved=true;e.preventDefault();
      const width=Math.max(1,d.host.clientWidth),height=Math.max(1,d.host.clientHeight),elementWidth=d.element.offsetWidth,elementHeight=d.element.offsetHeight;
      const left=clamp(d.left+dx,0,Math.max(0,width-elementWidth)),top=clamp(d.top+dy,0,d.kind==='item'?50000:Math.max(0,height-elementHeight));
      d.element.style.left=d.kind==='item'?`${left}px`:`${left/width*100}%`;d.element.style.top=d.kind==='item'?`${top}px`:`${top/Math.max(1,height)*100}%`;
      if(d.kind==='item'){d.host.style.height=`${Math.max(height,top+elementHeight+20)}px`;d.current={x:left,y:top};}else d.current={x:left/width*100,y:top/Math.max(1,height)*100};
    });
    root.addEventListener('pointerdown',/** @param {CurioidDOMEvent} e */ e=>{const handle=e.target.closest('[data-food-window-drag]');if(!handle||e.target.closest('button'))return;const win=handle.closest('[data-food-window]');if(!win||win.classList.contains('is-maximized'))return;focusWindow(win);const rect=win.getBoundingClientRect(),layer=$f('[data-food-window-layer]'),bounds=layer.getBoundingClientRect();win._drag={x:e.clientX,y:e.clientY,left:rect.left-bounds.left,top:rect.top-bounds.top,layer};handle.setPointerCapture?.(e.pointerId);});
    root.addEventListener('pointermove',/** @param {CurioidDOMEvent} e */ e=>{const win=e.target.closest?.('[data-food-window-drag]')?.closest('[data-food-window]')||$$f('[data-food-window]').find(w=>w._drag);if(!win?._drag)return;const d=win._drag,layer=d.layer,bounds=layer.getBoundingClientRect();win.style.left=`${Math.max(0,Math.min(bounds.width-win.offsetWidth,d.left+e.clientX-d.x))}px`;win.style.top=`${Math.max(0,Math.min(bounds.height-70,d.top+e.clientY-d.y))}px`;});
    root.addEventListener('pointerup',/** @param {CurioidDOMEvent} e */ safeAsyncEvent(async e=>{
      if(foodIconDrag&&foodIconDrag.pointerId===e.pointerId){
        if(foodIconDrag.moved&&foodIconDrag.current){if(foodIconDrag.kind==='item'){iconLayout.itemPositions=iconLayout.itemPositions||{};iconLayout.itemPositions[foodIconDrag.id]=foodIconDrag.current;}else{iconLayout.positions[foodIconDrag.id]=foodIconDrag.current;lastFoodIconDrag={id:foodIconDrag.id,at:Date.now()};}if(!await saveFoodIconLayout()){renderFoodIconLayout();renderDesktop();}}
        foodIconDrag=null;
      }
      $$f('[data-food-window]').forEach(w=>{w._drag=null;});
        }));
    root.addEventListener('pointercancel',/** @param {CurioidDOMEvent} e */ e=>{if(foodIconDrag&&foodIconDrag.pointerId===e.pointerId)foodIconDrag=null;$$f('[data-food-window]').forEach(w=>{w._drag=null;});});
    root.addEventListener('curioid:desktop-group-move',event=>{
      if(!nourishmentReady||persistPendingCount>0)return;
      const detail=event.detail;if(!detail||!Array.isArray(detail.items)||!Number.isFinite(detail.deltaX)||!Number.isFinite(detail.deltaY)||iconLayout.mode!=='free')return;
      const items=detail.items.filter(node=>node.matches('[data-food-free-item]'));
      const icons=detail.items.filter(node=>node.matches('[data-food-free-icon]'));
      if(items.length+icons.length<2)return;
      const previous=JSON.parse(JSON.stringify(iconLayout));
      for(const node of items){const id=node.dataset.foodFreeItem,host=$f('[data-food-free-item-canvas]'),width=Math.max(1,host?.clientWidth||1),height=Math.max(180,host?.clientHeight||180),current=iconLayout.itemPositions[id]||{x:parseFloat(node.style.left)||0,y:parseFloat(node.style.top)||0};iconLayout.itemPositions[id]={x:clamp(current.x+detail.deltaX,0,Math.max(0,width-node.offsetWidth)),y:clamp(current.y+detail.deltaY,0,50000)};}
      for(const node of icons){const id=node.dataset.foodFreeIcon,host=$f('[data-food-free-icons]'),width=Math.max(1,host?.clientWidth||1),height=Math.max(1,host?.clientHeight||1),current=iconLayout.positions[id]||{x:parseFloat(node.style.left)/width*100||0,y:parseFloat(node.style.top)/height*100||0};iconLayout.positions[id]={x:clamp(current.x+detail.deltaX/width*100,0,90),y:clamp(current.y+detail.deltaY/height*100,0,88)};}
      detail.handled=true;
      for(const node of items){const pos=iconLayout.itemPositions[node.dataset.foodFreeItem];if(pos){node.style.left=`${pos.x}px`;node.style.top=`${pos.y}px`;}}
      for(const node of icons){const pos=iconLayout.positions[node.dataset.foodFreeIcon];if(pos){node.style.left=`${pos.x}%`;node.style.top=`${pos.y}%`;}}
      const itemCanvas=$f('[data-food-free-item-canvas]');if(itemCanvas&&items.length){const bottom=Math.max(itemCanvas.clientHeight,...items.map(node=>(iconLayout.itemPositions[node.dataset.foodFreeItem]?.y||0)+node.offsetHeight+20));itemCanvas.style.height=`${Math.min(50000,bottom)}px`;}
      if(iconLayoutReadOnly){
        setFeedback(`Moved ${items.length+icons.length} kitchen items together for this session only. The saved saved layout was not modified.`);
        return;
      }
      setFeedback(`Moved ${items.length+icons.length} kitchen items together · saving layout…`);
      void saveFoodIconLayout().then(saved=>{if(!saved){iconLayout=previous;renderFoodIconLayout();renderDesktop();}else setFeedback(`Moved ${items.length+icons.length} kitchen items together.`);}).catch(error=>{iconLayout=previous;renderFoodIconLayout();renderDesktop();setFeedback(`Group movement was not saved: ${String(error?.message||error).slice(0,120)}`);});
    });
    root.addEventListener('contextmenu',/** @param {CurioidDOMEvent} e */ e=>{if(e.target.closest('button,input,select,textarea,[data-food-window],.food-os-desktop-toolbar,.food-os-taskbar,.food-os-start-menu,.food-os-clock-panel,.food-os-context-menu'))return;e.preventDefault();foodContextAt(e);});
    root.addEventListener('click',/** @param {CurioidDOMEvent} e */ e=>{if(!e.target.closest('[data-food-context-menu]'))$f('[data-food-context-menu]').hidden=true;if(!e.target.closest('[data-food-clock-panel],[data-food-clock-toggle]')){$f('[data-food-clock-panel]').hidden=true;$f('[data-food-clock-toggle]').setAttribute('aria-expanded','false');}});
    root.addEventListener('keydown',/** @param {CurioidDOMEvent} e */ e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='d'){e.preventDefault();minimizeAllFoodWindows();return;}if(e.altKey&&e.key==='F4'){e.preventDefault();const open=$$f('[data-food-window]').filter(w=>w.isConnected&&w.style.display!=='none').sort((a,b)=>(Number(b.style.zIndex)||0)-(Number(a.style.zIndex)||0))[0];if(open)closeWindow(open);return;}if(e.key!=='Escape')return;const clockPanel=$f('[data-food-clock-panel]');if(clockPanel&&!clockPanel.hidden){clockPanel.hidden=true;$f('[data-food-clock-toggle]')?.setAttribute('aria-expanded','false');return;}const menu=$f('[data-food-start-menu]');if(!$f('[data-food-context-menu]').hidden){$f('[data-food-context-menu]').hidden=true;return;}if(menu&&!menu.hidden){setFoodStartMenuOpen(false);$f('[data-food-start-toggle]')?.focus();return;}const windows=$$f('[data-food-window]').filter(w=>w.isConnected);if(windows.length){windows.sort((a,b)=>(Number(b.style.zIndex)||0)-(Number(a.style.zIndex)||0));closeWindow(windows[0]);}});
    // Native drag/drop and tap selection are both supported. The timer continues if its window is closed.
    const unregisterNourishAdapter=CurioidKernel.registerAdapter({
      ownerExperienceId:'food-alchemy',name:'Food Foundry Cookbook & Expedition Progress Adapter',version:'1.1.0',
      description:'Shares additive pantry and cookbook items plus idempotent completed Expedition meta-progression. Active Expedition runs, shopping lists and saved layout remain local. External creative artifacts are filed as Kitchen Journal references, never as ingredients or instructions.',
      artifactTypeVersion:'1.0.0',
      exportArtifactTypes:['nourish/collection'],
      artifactTypes:['nourish/collection','echonoise/lyric-study','echonoise/sound-palette','echonoise/songbook','echonoise/session','umbra/palette','aether/knowledge-collection','doors98/keys','aura/creative-output','aura/release-dossier'],
      exportData(){
        const entries=Object.entries(state.items||{}).filter(([,item])=>item?.family!=='shared-reference'&&item?.origin!=='curioid shared universe'&&item?.origin!=='food-foundry-expedition');
        if(entries.length>MAX_SHARED_FOOD_RECORDS)throw new Error(`This collection contains more than ${MAX_SHARED_FOOD_RECORDS} saved item records. Export a Food Foundry cookbook backup instead of creating a partial Connect export.`);
        if(entries.some(([id,item])=>!isPlainRecord(item)||item.id!==id||typeof item.name!=='string'))throw new Error('The local cookbook contains a malformed saved item. Repair or export a backup before sharing it.');
        if(!Array.isArray(state.known)||state.known.length>MAX_FOOD_RECORDS)throw new Error('The local cookbook index exceeds its safe sharing limit. Export a Food Foundry cookbook backup instead.');
        const pairs=Object.entries(state.pairs||{});if(pairs.length>MAX_FOOD_PAIRS)throw new Error('The discovery graph exceeds the safe Connect transfer limit. Export a Food Foundry cookbook backup instead.');
        return[{type:'nourish/collection',title:`Food Foundry shared cookbook items (${entries.length} saved records)`,data:{format:'curioid-nourish-collection',version:1,transferMode:'additive-items-only',state:{known:state.known.slice(),items:Object.fromEntries(entries),pairs:Object.fromEntries(pairs),expeditionMeta:expeditionEngine.exportMeta(state.expedition)}},metadata:{knownItems:state.known.length,exportedItems:entries.length,transferMode:'additive-items-only'}}];
      },
      async importArtifact(payload,meta){
        if(meta.type==='nourish/collection'){
          if(!isPlainRecord(payload)||payload.format!=='curioid-nourish-collection'||payload.version!==1||!isPlainRecord(payload.state)||!Array.isArray(payload.state.known)||payload.state.known.length>MAX_FOOD_RECORDS||!payload.state.known.every(id=>typeof id==='string'&&id.length<=128)||!isPlainRecord(payload.state.items))throw new Error('Unsupported or malformed Food Foundry collection.');
          const entries=Object.entries(payload.state.items).filter(([,item])=>!(isPlainRecord(item)&&(item.family==='shared-reference'||item.origin==='curioid shared universe')));if(entries.length>MAX_SHARED_FOOD_RECORDS)throw new Error(`This collection exceeds the ${MAX_SHARED_FOOD_RECORDS}-item sharing limit. Nothing was imported.`);if(entries.length===0)throw new Error('This Food Foundry collection contains no saved cookbook items.');
          const currentItems=Object.keys(state.items||{});if(currentItems.length+entries.length>MAX_FOOD_RECORDS)throw new Error('Your local cookbook is at its safe item limit. Export a backup and remove older records before importing this collection.');
          if(payload.state.pairs!==undefined&&(!isPlainRecord(payload.state.pairs)||Object.keys(payload.state.pairs).length>MAX_FOOD_PAIRS))throw new Error('The shared discovery graph is malformed or exceeds its safe limit.');
          if(payload.state.expeditionMeta!==undefined&&!isPlainRecord(payload.state.expeditionMeta))throw new Error('The shared Expedition progression is malformed.');
          const idMap=new Map();for(const [rawId,raw] of entries){if(typeof rawId!=='string'||!rawId||rawId.length>128||!isPlainRecord(raw)||raw.id!==rawId||typeof raw.name!=='string'||raw.name.length>300)throw new Error('The shared collection contains an invalid cookbook item. Nothing was imported.');if(raw.recipeInputs!==undefined&&(!Array.isArray(raw.recipeInputs)||raw.recipeInputs.length>8||raw.recipeInputs.some(id=>typeof id!=='string'||id.length>128)))throw new Error('A shared cookbook item has invalid recipe links. Nothing was imported.');if(raw.sourceIngredients!==undefined&&(!Array.isArray(raw.sourceIngredients)||raw.sourceIngredients.length>30||raw.sourceIngredients.some(id=>typeof id!=='string'||id.length>128)))throw new Error('A shared cookbook item has invalid source links. Nothing was imported.');idMap.set(rawId,`shared-${slug(rawId)}-${uid()}`);}
          const mapReference=id=>idMap.get(id)||(baseItems[id]?id:null),importedItems={};
          for(const [rawId,raw] of entries){const id=idMap.get(rawId),recipeInputs=(Array.isArray(raw.recipeInputs)?raw.recipeInputs:[]).map(mapReference).filter(Boolean).slice(0,8),sourceIngredients=(Array.isArray(raw.sourceIngredients)?raw.sourceIngredients:[]).map(mapReference).filter(Boolean).slice(0,30);const item={id,name:cleanText(raw.name,100),family:cleanText(raw.family||'shared',60),kind:['ingredient','component','dish','experiment','tool'].includes(raw.kind)?raw.kind:'ingredient',summary:cleanText(raw.summary||'',1000),method:cleanText(raw.method||'',4000),recipeInputs,sourceIngredients,depth:Number.isFinite(Number(raw.depth))?Math.max(0,Math.min(20,Number(raw.depth))):0,rarity:['common','uncommon','rare','legendary'].includes(raw.rarity)?raw.rarity:'common',origin:cleanText(raw.origin||'shared cookbook',100),createdAt:Number.isFinite(Number(raw.createdAt))?Number(raw.createdAt):Date.now()};if(isPlainRecord(raw.flavorProfile))item.flavorProfile=normalizeFlavorProfile(raw.flavorProfile);importedItems[id]=normalizeSavedItem(id,item);}
          const nextItems={...state.items,...importedItems},nextPairs={...state.pairs};for(const [rawPair,rawOutput] of Object.entries(payload.state.pairs||{})){const pairParts=rawPair.split('::');if(pairParts.length!==2||typeof rawOutput!=='string')continue;const a=mapReference(pairParts[0]),b=mapReference(pairParts[1]),output=mapReference(rawOutput);if(a&&b&&output){const key=keyFor(a,b);if(!nextPairs[key])nextPairs[key]=output;}}
          const addedIds=Array.from(idMap.values()),nextState={...state,version:2,items:nextItems,known:[...new Set([...state.known,...addedIds])],custom:[...new Set([...(state.custom||[]),...addedIds])].slice(-MAX_FOOD_RECORDS),pairs:nextPairs,game:{...state.game,paidPairs:[...new Set([...(state.game?.paidPairs||[]),...Object.keys(nextPairs)])].slice(-MAX_FOOD_PAIRS)}};
          if(payload.state.expeditionMeta!==undefined)nextState.expedition=expeditionEngine.mergeMeta(nextState.expedition,payload.state.expeditionMeta);
          addExpeditionRewardsToCookbook(nextState,nextState.expedition.rewardLedger);
          if(nextState.known.length>MAX_FOOD_RECORDS||Object.keys(nextState.items).length>MAX_FOOD_RECORDS)throw new Error('The imported collection would exceed Food Foundry storage limits. Nothing was imported.');
          const previousState=state;state=nextState;if(!await persist()){state=previousState;throw new Error('Food Foundry could not save the imported collection. Your existing pantry was kept unchanged. Free browser storage and try again.');}
          drawProgress();renderDesktop();refreshOpenApps();updateStatus(`Imported ${entries.length} shared cookbook item${entries.length===1?'':'s'}. Existing progress, shopping items and saved layout were left unchanged.`);return{message:`Added ${entries.length} cookbook items to your local pantry. Recipe links between shared items were preserved. Your existing progress and workspace were not replaced.`,count:entries.length};
        }
        if(meta.type==='aura/release-dossier'){
          if(!isPlainRecord(payload)||payload.format!=='curioid-release-dossier'||payload.schemaVersion!==1||!isPlainRecord(payload.project))throw new Error('The Aura release dossier is incomplete or unsupported.');
        }
        let summary='';
        if(meta.type==='aura/release-dossier'){const title=cleanText(payload.project.title||meta.title||'Untitled',120),version=cleanText(payload.project.version||'1.0.0',40),completed=Number(payload.readiness?.completed);summary=`Creator release dossier · ${title} · version ${version} · ${Number.isFinite(completed)?Math.max(0,Math.min(4,Math.floor(completed))):0}/4 creator preparation declarations completed. This is metadata only; the project was not published.`;}
        else if(meta.type==='echonoise/lyric-study')summary=`${payload?.title||meta.title||'Lyric study'}\n${payload?.phrase||''}\nPhonetic analysis: ${(Array.isArray(payload?.words)?payload.words:[]).length} word entries; ${(Array.isArray(payload?.lines)?payload.lines:[]).length} scanned lines.`;
        else if(meta.type==='echonoise/sound-palette')summary=`Sound-derived color palette from Echonoise Studio.\nPhrase: ${payload?.phrase||''}\n${(Array.isArray(payload?.swatches)?payload.swatches:[]).slice(0,20).map(item=>`${item?.role||'Color'}: ${item?.hex||''} · ${item?.sound||''}`).join('\n')}`;
        else if(meta.type==='echonoise/songbook'||meta.type==='echonoise/session')summary=`Music reference from Echonoise Studio. ${JSON.stringify(payload).slice(0,3500)}`;
        else if(meta.type==='umbra/palette')summary=`Color palette reference: ${(Array.isArray(payload?.colors)?payload.colors:[]).filter(x=>typeof x==='string').slice(0,16).join(', ')}`;
        else if(meta.type==='aether/knowledge-collection')summary=(Array.isArray(payload?.workspace?.nodes)?payload.workspace.nodes:[]).slice(0,20).map(node=>`${node?.title||''}: ${node?.content||''}`).join('\n');
        else if(meta.type==='doors98/keys')summary=(Array.isArray(payload?.files)?payload.files:[]).slice(0,20).map(file=>`${file?.name||'Key'}: ${String(file?.content||'').slice(0,300)}`).join('\n');
        else if(meta.type==='aura/creative-output')summary=`AURA creative report: ${JSON.stringify(payload?.report||payload).slice(0,2500)}`;
        summary=cleanText(summary,4200);if(!summary)throw new Error('The shared artifact contains no readable reference text.');
        if(state.known.length>=MAX_FOOD_RECORDS||Object.keys(state.items).length>=MAX_FOOD_RECORDS)throw new Error('The local Food Foundry collection is at its safe record limit. Export a backup and remove older records before importing another reference.');
        const id=`shared-note-${slug(meta.title||meta.type)}-${uid()}`,name=cleanText(`Shared: ${meta.title||meta.type}`,100),now=Date.now();
        const nextState={...state,version:2,items:{...state.items,[id]:{id,name,family:'shared-reference',kind:'experiment',origin:'curioid shared universe',summary,method:'External reference only. This is not a verified recipe or food-safety instruction. Do not treat the text as cooking guidance.',depth:0,rarity:'common',createdAt:now}},known:[...state.known,id],custom:[...new Set([...(state.custom||[]),id])].slice(-MAX_FOOD_RECORDS),log:[...(state.log||[]),{a:'CURIOID UNIVERSE',b:cleanText(meta.sourceExperienceId||'Independent world',100),result:id,at:now,xp:0,rarity:'common'}].slice(-250)};
        const previousState=state;state=nextState;if(!await persist()){state=previousState;throw new Error('Food Foundry could not save this shared reference. Your existing pantry was kept unchanged. Free browser storage and try again.');}
        drawProgress();refreshOpenApps();const journal=$f('[data-food-window="journal"]');if(journal)renderJournal(journal);updateStatus('Shared material was filed in the Kitchen Journal as a reference, not a recipe.');
        return{message:'Added a reference entry to the Kitchen Journal. It is not treated as food or cooking instructions.',count:1};
      }
    });
    let destroyed=false;
    const initializeNourish=async()=>{
      try{
        await getExpeditionEngine();
        state.expedition=expeditionEngine.normalizeStore(state.expedition);
        // Repair older candidate saves that already recorded run rewards but
        // did not yet materialize them as permanent Cookbook discoveries.
        if(addExpeditionRewardsToCookbook(state,state.expedition.rewardLedger)>0)initialPersistenceNeeded=true;
        if(initialPersistenceNeeded&&!stateStorageReadOnly)await persist();
      }catch(error){
        markPantryReadOnly(`Food Foundry save/Expedition recovery could not be verified: ${String(error?.message||error).slice(0,140)}. Existing pantry bytes were preserved and editing is disabled.`);
      }
      if(destroyed)return;
      nourishmentReady=true;setNourishBusy();renderExpeditionHome();
      if(stateStorageReadOnly)return;
      clockTimer=setInterval(updateClock,30000);
      economyTimer=setInterval(()=>{void tickKitchenEconomy().catch(error=>setFeedback(`Food Foundry economy save failed: ${String(error?.message||error).slice(0,120)}`));},1000);
      document.addEventListener('visibilitychange',handleKitchenVisibility);
      window.addEventListener('pagehide',handleKitchenPageHide);
    };
    void initializeNourish();
    return()=>{destroyed=true;nourishmentReady=false;void flushKitchenEconomy();unregisterNourishAdapter();clearInterval(clockTimer);clearInterval(timerInterval);clearInterval(economyTimer);timerInterval=0;economyTimer=0;dragId=null;foodIconDrag=null;document.removeEventListener('visibilitychange',handleKitchenVisibility);window.removeEventListener('pagehide',handleKitchenPageHide);window.removeEventListener('storage',handlePantryStorageChange);window.removeEventListener('resize',fitFoodWindows);foodFullscreen.destroy();};
  }
  const registry = window.CurioidOperatingSystemBinders || (window.CurioidOperatingSystemBinders = Object.create(null));
  if (registry['food-alchemy']) throw new Error('The Food Foundry binder was already registered by another script.');
  registry['food-alchemy'] = bindFoodFoundry;
  window.dispatchEvent(new CustomEvent('curioid:os-binder-module-ready', { detail: { id: 'food-alchemy' } }));
})();
