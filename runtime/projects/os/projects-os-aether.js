/* CURIOID on-demand OS binder: Aether. */
(() => {
  'use strict';
  const window = globalThis.window;
  const shared = window.CurioidOperatingSystemShared;
  if (!shared || typeof shared.bindOsFullscreen !== 'function' || typeof shared.ensureCurioidWordData !== 'function') {
    throw new Error('Aether requires the current shared operating-system helper contract.');
  }
  const { bindOsFullscreen, ensureCurioidWordData } = shared;
  const { CurioidKernel, curioidClipboard, curioidNextStorageRevision, curioidReadStorageRevision, downloadBlob } = window;
  if (typeof CurioidKernel?.registerAdapter !== 'function' || typeof curioidNextStorageRevision !== 'function' ||
      typeof curioidReadStorageRevision !== 'function' || typeof downloadBlob !== 'function' ||
      typeof curioidClipboard?.writeText !== 'function') {
    throw new Error('Aether is missing one or more CURIOID core storage or adapter helpers.');
  }

function createAetherHistoryJournal(options={}){
    const maxEntries=Number.isInteger(options.maxEntries)?Math.max(1,Math.min(100,options.maxEntries)):24;
    const maxBytes=Number.isFinite(options.maxBytes)?Math.max(1024,Math.min(32*1024*1024,options.maxBytes)):6*1024*1024;
    const maxEntryBytes=Number.isFinite(options.maxEntryBytes)?Math.max(128,Math.min(maxBytes,options.maxEntryBytes)):1536*1024;
    const undo=[],redo=[];
    const totalBytes=()=>undo.reduce((sum,item)=>sum+item.bytes,0)+redo.reduce((sum,item)=>sum+item.bytes,0);
    function trim(){while(undo.length+redo.length>maxEntries||totalBytes()>maxBytes){if(undo.length)undo.shift();else if(redo.length)redo.shift();else break;}}
    function normalize(entry){if(!entry||typeof entry.data!=='string')return null;const bytes=Number.isFinite(entry.bytes)?Math.max(0,entry.bytes):entry.data.length*2;if(bytes>maxEntryBytes)return null;return{data:entry.data,bytes,label:String(entry.label||'Edit').slice(0,72),selectedId:typeof entry.selectedId==='string'?entry.selectedId:null};}
    function push(entry){redo.length=0;const item=normalize(entry);if(!item)return false;undo.push(item);trim();return true;}
    function take(direction,current){const from=direction==='undo'?undo:redo,to=direction==='undo'?redo:undo,item=normalize(current);if(!from.length||!item)return null;const target=from.pop();to.push(item);trim();return target;}
    function rollback(direction,target){const from=direction==='undo'?undo:redo,to=direction==='undo'?redo:undo;if(!target)return false;if(to.length)to.pop();from.push(target);trim();return true;}
    function clear(){undo.length=0;redo.length=0;}
    function clearRedo(){redo.length=0;}
    return Object.freeze({push,take,rollback,clear,clearRedo,canUndo:()=>undo.length>0,canRedo:()=>redo.length>0,maxEntryBytes,maxEntries,maxBytes,getStats:()=>Object.freeze({undo:undo.length,redo:redo.length,bytes:totalBytes()})});
  }

function bindAether(root, api = {}){
    const runtime = api?.runtime || null;
    const q=s=>root.querySelector(s),qa=s=>[...root.querySelectorAll(s)];
    const stage=q('[data-a-stage]'),world=q('[data-a-world]'),nodeLayer=q('[data-a-node-layer]'),edgeSvg=q('[data-a-edges]'),inspector=q('[data-a-inspector]');
    const IDB_NAME='aether-os-local-v1',DB_VERSION=1,WORKSPACE_KEY='aether-os-workspace-index-v1';
    const WORLD_W=2600,WORLD_H=1800,MAX_NODES=300,MAX_TEXT=50000,MAX_BATCH_FILES=100,MAX_BATCH_BYTES=256*1024*1024,MAX_FILE_BYTES=64*1024*1024,AETHER_NODE_TYPES=new Set(['note','link','api','code','file','task']);
    let dbPromise=null,dbMode='IDB',currentId='main',workspaces=[],workspace={id:'main',name:'Untitled project',nodes:[],edges:[],view:{x:0,y:0,scale:1},updated:Date.now()};
    let selectedId=null,connectSource=null,gravity=true,panMode=false,pan=null,nodeDrag=null,zoom=1,tx=0,ty=0,saveTimer=0,gravityWorker=null,gravityBlobUrl='',autoEdges=[],toastTimer=0,destroyed=false;
    let minimapFrame=0,edgeFrame=0,viewportFrame=0,workspaceConflict=false,workspaceStorageReadOnly=false,workspacePersistChain=Promise.resolve();
    const aetherHistory=createAetherHistoryJournal();
    let aetherHistoryBusy=false,nodeEditDraft=null,legacyWorkspaceMigrationCount=0;
    const OPFS_ASSET_DIR='aether-assets-v1';
    root.dataset.curioidAetherInitState='pending';
    delete root.dataset.curioidAetherInitError;
    let aetherReadyResolve;const aetherReadyPromise=new Promise(resolve=>{aetherReadyResolve=resolve;});let aetherReady=false,aetherInitStage='starting';
    const cleanText=v=>String(v??'').slice(0,MAX_TEXT);
    const uidA=()=>`a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
    const clampA=(v,min,max)=>Math.max(min,Math.min(max,v));
    const safeJsonClone=v=>JSON.parse(JSON.stringify(v));
    const makeWorkspace=(name='Untitled project')=>({id:uidA(),revision:0,name:cleanText(name).slice(0,64)||'Untitled project',nodes:[],edges:[],view:{x:0,y:0,scale:1},updated:Date.now()});
    function sanitizeImportedNode(raw){
      const allowed=new Set(['note','link','api','code','file','task']),type=allowed.has(raw?.type)?raw.type:'note';
      let safeUrl='';if(type==='link'||type==='api'){try{const parsed=new URL(String(raw.url||''));if(parsed.protocol==='https:'||parsed.protocol==='http:')safeUrl=parsed.href;}catch(_){}}
      const assetRaw=raw?.asset;let asset=null;if(type==='file'&&assetRaw&&typeof assetRaw==='object'){
        const assetId=/^a_[a-z0-9_]+$/i.test(String(assetRaw.id||''))?String(assetRaw.id):'';
        if(assetId)asset={id:assetId,name:cleanText(assetRaw.name||raw.fileName||raw.title).slice(0,180),mime:cleanText(assetRaw.mime||raw.mime).slice(0,120),size:clampA(Number(assetRaw.size||raw.size)||0,0,Number.MAX_SAFE_INTEGER),storage:assetRaw.storage==='OPFS'?'OPFS':'IndexedDB',embedded:Boolean(assetRaw.embedded),data:typeof assetRaw.data==='string'&&assetRaw.data.length<=12000000?assetRaw.data:undefined};
      }
      return{id:uidA(),type,title:cleanText(raw?.title||'Untitled').slice(0,120),content:cleanText(raw?.content||''),url:safeUrl,tags:Array.isArray(raw?.tags)?raw.tags.slice(0,12).map(t=>cleanText(t).slice(0,48)):[],x:clampA(Number.isFinite(Number(raw?.x))?Number(raw.x):120,0,WORLD_W-260),y:clampA(Number.isFinite(Number(raw?.y))?Number(raw.y):120,0,WORLD_H-220),fileName:cleanText(raw?.fileName||'').slice(0,180),size:clampA(Number(raw?.size)||0,0,Number.MAX_SAFE_INTEGER),mime:cleanText(raw?.mime||'').slice(0,120),asset,done:Boolean(raw?.done),created:Number(raw?.created)||Date.now()};
    }
    function sanitizeWorkspaceRecord(raw){
      if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
      const workspaceId=/^a_[a-z0-9]{1,20}_[a-z0-9]{4,12}$/i.test(String(raw.id||''))?String(raw.id):uidA();
      const sourceNodes=Array.isArray(raw.nodes)?raw.nodes.slice(0,MAX_NODES):[],idMap=new Map(),ambiguousSourceIds=new Set(),usedNodeIds=new Set(),usedAssetIds=new Set(),nodes=[];
      const uniqueNodeId=preferred=>{let id=/^a_[a-z0-9]{1,20}_[a-z0-9]{4,12}$/i.test(String(preferred||''))?String(preferred):uidA();while(usedNodeIds.has(id))id=uidA();usedNodeIds.add(id);return id;};
      for(const source of sourceNodes){
        const node=sanitizeImportedNode(source),sourceId=String(source?.id||'');
        node.id=uniqueNodeId(sourceId||node.id);
        mapImportedSourceNodeId(sourceId,node.id,idMap,ambiguousSourceIds);
        if(node.asset?.id){if(usedAssetIds.has(node.asset.id)){node.asset=null;node.content=cleanText(`${node.content}\n[Duplicate attachment reference detached during recovery to protect the original file.]`);}else usedAssetIds.add(node.asset.id);}
        nodes.push(node);
      }
      const edges=sanitizeImportedEdges(raw.edges,idMap);
      const view=raw.view&&typeof raw.view==='object'?raw.view:{};
      const revision=curioidReadStorageRevision(raw,'Aether workspace');
      return{id:workspaceId,revision,name:cleanText(raw.name||'Untitled project').slice(0,64)||'Untitled project',nodes,edges,view:{x:clampA(Number.isFinite(Number(view.x))?Number(view.x):0,-WORLD_W,WORLD_W),y:clampA(Number.isFinite(Number(view.y))?Number(view.y):0,-WORLD_H,WORLD_H),scale:clampA(Number.isFinite(Number(view.scale))?Number(view.scale):1,.25,2.5)},updated:clampA(Number(raw.updated)||Date.now(),0,Date.now()+86400000)};
    }
    function validateStoredWorkspaceRecords(records,source='Aether storage'){
      if(!Array.isArray(records))throw new Error(`${source} does not contain a workspace list. The stored data was left untouched.`);
      if(records.length>80)throw new Error(`${source} contains more than 80 workspaces. The stored data was left untouched for recovery.`);
      const workspaceIds=new Set();
      for(let index=0;index<records.length;index++){
        const item=records[index];
        if(!item||typeof item!=='object'||Array.isArray(item))throw new Error(`${source} contains an invalid workspace at position ${index+1}. The stored data was left untouched.`);
        if(!/^a_[a-z0-9]{1,20}_[a-z0-9]{4,12}$/i.test(String(item.id||''))||workspaceIds.has(String(item.id)))throw new Error(`${source} contains a missing, invalid or duplicate workspace ID. The stored data was left untouched.`);
        try{curioidReadStorageRevision(item,`${source} workspace ${String(item.id)}`);}catch(error){throw new Error(`${error.message} The complete workspace index was left untouched.`);}
        workspaceIds.add(String(item.id));
        if(!Array.isArray(item.nodes)||item.nodes.length>MAX_NODES)throw new Error(`${source} contains an invalid or oversized node list in “${cleanText(item.name||'Untitled project').slice(0,64)}”. The stored data was left untouched.`);
        if(item.edges!==undefined&&(!Array.isArray(item.edges)||item.edges.length>2000))throw new Error(`${source} contains an invalid or oversized connection list. The stored data was left untouched.`);
        const nodeIds=new Set();
        for(const node of item.nodes){
          if(!node||typeof node!=='object'||Array.isArray(node))throw new Error(`${source} contains a malformed node. The stored data was left untouched.`);
          const nodeId=String(node.id||'');
          if(!nodeId||nodeIds.has(nodeId))throw new Error(`${source} contains a missing or duplicate node ID. The stored data was left untouched.`);
          nodeIds.add(nodeId);
          if(node.type!=null&&!AETHER_NODE_TYPES.has(node.type))throw new Error(`${source} contains an unsupported node type. The stored data was left untouched.`);
        }
        if(Array.isArray(item.edges))for(const edge of item.edges){
          if(!edge||typeof edge!=='object'||Array.isArray(edge)||typeof edge.a!=='string'||typeof edge.b!=='string'||edge.a===edge.b||!nodeIds.has(edge.a)||!nodeIds.has(edge.b))throw new Error(`${source} contains a malformed or orphaned connection. The stored data was left untouched.`);
        }
      }
      return records;
    }
    function say(message){if(destroyed)return;const el=q('[data-a-toast]'),status=q('[data-a-status]');if(!el||!status)return;el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{if(!destroyed)el.classList.remove('show');},2600);status.textContent=message.toUpperCase().slice(0,68);}
    function captureAetherHistory(label='Edit'){
      try{const data=JSON.stringify(workspace),bytes=data.length*2;if(bytes>aetherHistory.maxEntryBytes)return null;return{data,bytes,label:String(label||'Edit').slice(0,72),selectedId};}catch(_){return null;}
    }
    function updateAetherHistoryButtons(){const undo=q('[data-a-undo]'),redo=q('[data-a-redo]');if(undo)undo.disabled=aetherHistoryBusy||workspaceStorageReadOnly||workspaceConflict||!aetherHistory.canUndo();if(redo)redo.disabled=aetherHistoryBusy||workspaceStorageReadOnly||workspaceConflict||!aetherHistory.canRedo();}
    function recordAetherHistory(entry,label){if(entry)entry.label=String(label||entry.label||'Edit').slice(0,72);const saved=aetherHistory.push(entry);if(!saved&&!entry)say('Workspace edit saved, but this project is too large for another in-memory undo snapshot.');updateAetherHistoryButtons();return saved;}
    function clearAetherHistory(){aetherHistory.clear();nodeEditDraft=null;updateAetherHistoryButtons();}
    const aetherFullscreen=bindOsFullscreen(q('.aether-os'),q('[data-a-fullscreen]'),message=>say(message));
    let fallbackRawSnapshot=null;
    function readWorkspaceFallback(){
      let serialized;
      try{serialized=localStorage.getItem(WORKSPACE_KEY);}catch(error){throw new Error(`Aether could not read its recovery index: ${error?.message||'browser storage is unavailable'}. No workspace was replaced.`);}
      fallbackRawSnapshot=serialized;
      if(serialized===null)return null;
      if(typeof serialized!=='string'||serialized.length>64*1024*1024)throw new Error('Aether recovery data exceeds its safe read limit. The stored value was left untouched.');
      let parsed;try{parsed=JSON.parse(serialized);}catch(_){throw new Error('Aether recovery data contains malformed JSON. It was left untouched. Export browser storage before attempting a reset.');}
      if(Array.isArray(parsed))return null;
      if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||parsed.schema!==1||parsed.mode!=='LOCAL_FALLBACK'||!Array.isArray(parsed.workspaces))throw new Error('Aether recovery data uses an unsupported format. It was left untouched.');
      return validateStoredWorkspaceRecords(parsed.workspaces,'Aether recovery data');
    }
    function readLegacyWorkspaceFallback(){
      let serialized;
      try{serialized=localStorage.getItem(WORKSPACE_KEY);}catch(error){throw new Error(`Aether could not read its legacy recovery index: ${error?.message||'browser storage is unavailable'}. No workspace was replaced.`);}
      fallbackRawSnapshot=serialized;
      if(serialized===null)return null;
      if(typeof serialized!=='string'||serialized.length>64*1024*1024)throw new Error('Aether legacy recovery data exceeds its safe read limit. The stored value was left untouched.');
      let parsed;try{parsed=JSON.parse(serialized);}catch(_){throw new Error('Aether legacy recovery data contains malformed JSON. It was left untouched. Export browser storage before attempting a reset.');}
      if(!Array.isArray(parsed))throw new Error('Aether legacy recovery data uses an unsupported format. It was left untouched.');
      return validateStoredWorkspaceRecords(parsed,'Aether legacy recovery data');
    }
    function writeWorkspaceFallback(records){
      validateStoredWorkspaceRecords(records,'Aether fallback write');
      let previousRaw;
      try{previousRaw=localStorage.getItem(WORKSPACE_KEY);}catch(error){throw new Error(`Aether could not verify the previous recovery index: ${error?.message||'storage read failed'}.`);}
      if(previousRaw!==fallbackRawSnapshot)throw new Error('Aether recovery data changed in another tab. This save was stopped to protect the newer workspace list. Reload after exporting a backup.');
      const serialized=JSON.stringify({schema:1,mode:'LOCAL_FALLBACK',workspaces:records});
      try{
        localStorage.setItem(WORKSPACE_KEY,serialized);
        if(localStorage.getItem(WORKSPACE_KEY)!==serialized)throw new Error('Aether recovery data failed its read-back verification.');
        fallbackRawSnapshot=serialized;
      }catch(error){
        let current;try{current=localStorage.getItem(WORKSPACE_KEY);}catch(readError){throw new Error(`Aether could not save the recovery index (${String(error?.message||error).slice(0,120)}), and the current value could not be inspected (${String(readError?.message||readError).slice(0,120)}). No rollback was attempted; preserve browser storage.`);}
        if(current===serialized){fallbackRawSnapshot=serialized;return;}
        if(current===previousRaw)throw new Error(`Aether could not save the recovery index. The previous value remains intact: ${String(error?.message||error).slice(0,180)}`);
        throw new Error('Aether recovery data changed while saving. The newer stored value was left untouched. Reload after exporting a backup.');
      }
    }
    async function writeWorkspaceFallbackLocked(records){
      const locks=window.navigator?.locks;
      if(!locks||typeof locks.request!=='function')throw new Error('Aether local recovery writes require cross-tab locking. The recovery index was left unchanged in this browser. Export a backup and use a browser with Web Locks support.');
      return locks.request('curioid:aether-workspace-fallback:v1',{mode:'exclusive'},()=>{
        if(destroyed)throw new Error('Aether closed before its recovery write began. No stored workspace was changed.');
        writeWorkspaceFallback(records);
      });
    }
    function idbOpen(){
      if(dbPromise)return dbPromise;
      dbPromise=new Promise((resolve,reject)=>{
        if(!('indexedDB'in window)){dbPromise=null;reject(new Error('IndexedDB unavailable'));return;}
        let settled=false;
        const req=indexedDB.open(IDB_NAME,DB_VERSION);
        const fail=error=>{if(settled)return;settled=true;dbPromise=null;reject(error instanceof Error?error:new Error(String(error||'IndexedDB open failed.')));};
        req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('workspaces'))db.createObjectStore('workspaces',{keyPath:'id'});if(!db.objectStoreNames.contains('assets'))db.createObjectStore('assets',{keyPath:'id'});};
        req.onsuccess=()=>{
          const db=req.result;
          db.onversionchange=()=>{db.close();dbPromise=null;};
          if(settled){db.close();return;}
          settled=true;resolve(db);
        };
        req.onerror=()=>fail(req.error||new Error('IndexedDB open failed.'));
        req.onblocked=()=>fail(new Error('Aether storage upgrade is blocked by another open CURIOID tab. Close older tabs and retry.'));
      });
      return dbPromise;
    }
    async function idbRequest(store,mode,action){
      const db=await idbOpen();
      return new Promise((resolve,reject)=>{
        let tx,req,result,requestError=null,settled=false,requestDone=false;
        const fail=error=>{if(settled)return;settled=true;reject(error instanceof Error?error:new Error(String(error||'Storage transaction failed.')));};
        try{tx=db.transaction(store,mode);req=action(tx.objectStore(store));}
        catch(error){fail(error);return;}
        req.onsuccess=()=>{result=req.result;requestDone=true;};
        req.onerror=()=>{requestError=req.error||new Error('Storage request failed.');try{tx.abort();}catch(_){fail(requestError);}};
        tx.oncomplete=()=>{if(!requestDone){fail(new Error('Storage transaction completed without a successful request result.'));return;}if(!settled){settled=true;resolve(result);}};
        tx.onerror=()=>fail(requestError||tx.error||new Error('Storage transaction failed.'));
        tx.onabort=()=>fail(requestError||tx.error||new Error('Storage transaction aborted.'));
      });
    }
    async function idbAll(store){return idbRequest(store,'readonly',s=>s.getAll());}
    async function idbRestoreLegacyWorkspacesIfEmpty(records){
      validateStoredWorkspaceRecords(records,'Aether legacy workspace migration');
      const db=await idbOpen();
      return new Promise((resolve,reject)=>{
        let tx,store,failure=null,settled=false,countRequest;
        const fail=error=>{if(settled)return;settled=true;reject(error instanceof Error?error:new Error(String(error||'Legacy workspace migration failed.')));};
        try{
          tx=db.transaction('workspaces','readwrite');
          store=tx.objectStore('workspaces');
          countRequest=store.count();
        }catch(error){fail(error);return;}
        countRequest.onerror=()=>{
          failure=countRequest.error||new Error('Aether could not inspect the current workspace vault before migration.');
          try{tx.abort();}catch(_){fail(failure);}
        };
        countRequest.onsuccess=()=>{
          if(countRequest.result!==0){
            failure=new Error('A newer IndexedDB workspace appeared while legacy recovery was starting. No existing workspace or legacy data was replaced. Reload to review the current vault.');
            failure.name='AetherLegacyMigrationConflict';
            try{tx.abort();}catch(_){fail(failure);}
            return;
          }
          try{for(const record of records)store.add(safeJsonClone(record));}
          catch(error){failure=error;try{tx.abort();}catch(_){fail(failure);}}
        };
        tx.oncomplete=()=>{if(!settled){settled=true;resolve(true);}};
        tx.onerror=()=>fail(failure||tx.error||new Error('Aether legacy workspace migration failed.'));
        tx.onabort=()=>fail(failure||tx.error||new Error('Aether legacy workspace migration was aborted.'));
      });
    }
    async function idbGet(store,id){return idbRequest(store,'readonly',s=>s.get(id));}
    async function idbPut(store,value){return idbRequest(store,'readwrite',s=>s.put(value));}
    async function idbDelete(store,id){return idbRequest(store,'readwrite',s=>s.delete(id));}
    async function idbPutWorkspaceIfRevision(value,expectedRevision){
      const db=await idbOpen();
      return new Promise((resolve,reject)=>{
        let tx,getRequest,conflict=null,settled=false;
        const fail=error=>{if(settled)return;settled=true;reject(error instanceof Error?error:new Error(String(error||'Workspace commit failed.')));};
        try{tx=db.transaction('workspaces','readwrite');const store=tx.objectStore('workspaces');getRequest=store.get(value.id);}
        catch(error){fail(error);return;}
        getRequest.onerror=()=>{try{tx.abort();}catch(_){fail(getRequest.error||new Error('Workspace revision check failed.'));}};
        getRequest.onsuccess=()=>{
          const current=getRequest.result;let currentRevision;try{currentRevision=curioidReadStorageRevision(current,'Aether IndexedDB workspace');}catch(error){conflict=error;conflict.name='AetherStorageIntegrityError';try{tx.abort();}catch(_){fail(conflict);}return;}
          if((current?currentRevision:0)!==expectedRevision){conflict=new Error('This Aether workspace was changed in another tab. Your current edits remain open but were not saved. Export a backup, then reload or switch to the latest workspace before continuing.');conflict.name='AetherRevisionConflict';try{tx.abort();}catch(_){fail(conflict);}return;}
          try{tx.objectStore('workspaces').put(value);}catch(error){try{tx.abort();}catch(_){fail(error);}}
        };
        tx.oncomplete=()=>{if(!settled){settled=true;resolve(true);}};
        tx.onerror=()=>fail(conflict||getRequest.error||tx.error||new Error('Workspace commit failed.'));
        tx.onabort=()=>fail(conflict||getRequest.error||tx.error||new Error('Workspace commit was aborted.'));
      });
    }
    async function idbDeleteWorkspaceIfRevision(id,expectedRevision){
      const db=await idbOpen();
      return new Promise((resolve,reject)=>{
        let tx,getRequest,conflict=null,settled=false;
        const fail=error=>{if(settled)return;settled=true;reject(error instanceof Error?error:new Error(String(error||'Workspace deletion failed.')));};
        try{tx=db.transaction('workspaces','readwrite');const store=tx.objectStore('workspaces');getRequest=store.get(id);}
        catch(error){fail(error);return;}
        getRequest.onerror=()=>{try{tx.abort();}catch(_){fail(getRequest.error||new Error('Workspace deletion check failed.'));}};
        getRequest.onsuccess=()=>{
          const current=getRequest.result;let currentRevision;try{currentRevision=curioidReadStorageRevision(current,'Aether IndexedDB workspace');}catch(error){conflict=error;conflict.name='AetherStorageIntegrityError';try{tx.abort();}catch(_){fail(conflict);}return;}
          if(!current||(currentRevision!==expectedRevision)){conflict=new Error('This workspace changed or disappeared in another tab. Deletion was cancelled to protect the newer data.');conflict.name='AetherRevisionConflict';try{tx.abort();}catch(_){fail(conflict);}return;}
          try{tx.objectStore('workspaces').delete(id);}catch(error){try{tx.abort();}catch(_){fail(error);}}
        };
        tx.oncomplete=()=>{if(!settled){settled=true;resolve(true);}};
        tx.onerror=()=>fail(conflict||getRequest.error||tx.error||new Error('Workspace deletion failed.'));
        tx.onabort=()=>fail(conflict||getRequest.error||tx.error||new Error('Workspace deletion was aborted.'));
      });
    }
    async function loadIndex(){
      let raw=[],fallback=readWorkspaceFallback();
      // A verified fallback envelope remains authoritative after an IndexedDB write failure.
      // Never create a replacement when neither the database nor a recovery snapshot is readable.
      if(fallback!==null){raw=fallback;dbMode='LOCAL FALLBACK';}
      else{
        try{
          raw=await idbAll('workspaces');
          if(destroyed)return;
          dbMode='INDEXEDDB';
        }catch(error){
          if(destroyed)return;
          fallback=readLegacyWorkspaceFallback();
          if(fallback===null){
            workspaceStorageReadOnly=true;dbMode='RECOVERY REQUIRED';
            const recoveryError=new Error(`Aether could not read IndexedDB (${String(error?.message||'storage unavailable').slice(0,160)}) and has no verified local recovery snapshot. It did not create a replacement workspace. Restore browser storage access or import a known-good backup before editing.`);
            recoveryError.name='AetherStorageRecoveryRequired';
            throw recoveryError;
          }
          raw=fallback;dbMode='LOCAL FALLBACK';
        }
        // Older Aether versions stored their workspace list as a bare localStorage array.
        // When IndexedDB is healthy but empty, copy it atomically; keep the original bytes intact.
        if(dbMode==='INDEXEDDB'&&raw.length===0){
          const legacy=readLegacyWorkspaceFallback();
          if(legacy?.length){
            await idbRestoreLegacyWorkspacesIfEmpty(legacy);
            if(destroyed)return;
            const restored=await idbAll('workspaces');
            const restoredById=new Map(restored.map(record=>[String(record.id),JSON.stringify(record)]));
            if(restored.length!==legacy.length||legacy.some(record=>restoredById.get(String(record.id))!==JSON.stringify(record))){
              throw new Error('Aether could not verify the legacy workspace copy. The original browser recovery data remains untouched.');
            }
            raw=restored;
            legacyWorkspaceMigrationCount=legacy.length;
          }
        }
      }
      validateStoredWorkspaceRecords(raw,dbMode==='INDEXEDDB'?'Aether IndexedDB':'Aether fallback storage');
      workspaces=raw.map(sanitizeWorkspaceRecord);
      if(workspaces.some(item=>!item))throw new Error('Aether found a workspace record it could not safely normalize. The original records were not changed.');
      workspaces.sort((a,b)=>(b.updated||0)-(a.updated||0));
      if(destroyed)return;
      if(!workspaces.length){workspaces=[makeWorkspace('First project')];workspace=workspaces[0];currentId=workspace.id;await persistWorkspace();}
      else{workspace=workspaces.find(w=>w.id===currentId)||workspaces[0];currentId=workspace.id;}
      if(!destroyed)refreshWorkspaceSelect();
    }
    async function persistWorkspaceNow(){
      if(workspaceStorageReadOnly)throw new Error('Aether workspace storage is read-only because the original storage could not be verified. No replacement workspace will be saved. Restore browser storage access or import a known-good backup first.');
      if(workspaceConflict)throw new Error('This workspace has an unsaved cross-tab conflict. Export a backup before reloading; do not continue editing until the latest version is restored.');
      workspace.updated=Date.now();
      const copy=safeJsonClone(workspace);
      const priorIndex=workspaces.findIndex(w=>w.id===copy.id);
      const priorRecord=priorIndex>=0?workspaces[priorIndex]:null;
      if(priorIndex<0)workspaces.push(copy);else workspaces[priorIndex]=copy;
      let indexedDbError=null;
      const expectedRevision=curioidReadStorageRevision(workspace,'Aether active workspace');
      copy.revision=curioidNextStorageRevision(workspace,'Aether workspace');
      if(dbMode!=='LOCAL FALLBACK'){
        try{await idbPutWorkspaceIfRevision(copy,expectedRevision);dbMode='INDEXEDDB';workspace.revision=copy.revision;}
        catch(error){
          if(error?.name==='AetherRevisionConflict'||error?.name==='AetherStorageIntegrityError'){
            workspaceConflict=true;
            if(error?.name==='AetherStorageIntegrityError')workspaceStorageReadOnly=true;
            if(priorIndex<0){const added=workspaces.findIndex(w=>w.id===copy.id);if(added>=0)workspaces.splice(added,1);}else workspaces[priorIndex]=priorRecord;
            if(!destroyed){updateStorageLabels();say(error.message);}
            throw error;
          }
          indexedDbError=error;dbMode='LOCAL FALLBACK';
        }
      }else workspace.revision=copy.revision;
      if(dbMode==='LOCAL FALLBACK'){
        try{await writeWorkspaceFallbackLocked(workspaces);workspace.revision=copy.revision;}
        catch(fallbackError){
          if(priorIndex<0){const added=workspaces.findIndex(w=>w.id===copy.id);if(added>=0)workspaces.splice(added,1);}
          else workspaces[priorIndex]=priorRecord;
          const error=new Error('Aether could not confirm that this workspace was saved. Export a backup before closing this world.');
          error.cause=fallbackError||indexedDbError;
          say(error.message);
          if(!destroyed)updateStorageLabels();
          throw error;
        }
      }
      if(!destroyed)updateStorageLabels();
      return true;
    }
    function persistWorkspace(){
      const operation=workspacePersistChain.catch(()=>{}).then(()=>persistWorkspaceNow());
      workspacePersistChain=operation.then(()=>undefined,()=>undefined);
      return operation;
    }
    function queueSave(){clearTimeout(saveTimer);if(workspaceStorageReadOnly){say('Aether is in read-only recovery mode. Existing workspace storage could not be verified, so autosave is disabled.');return;}if(workspaceConflict){say('Another tab has a newer version. Export this workspace before reloading; autosave is paused to prevent overwriting it.');return;}saveTimer=setTimeout(()=>persistWorkspace().catch(error=>say(error?.message||'Could not save workspace. Export a backup.')),260);}
    async function restoreAetherHistory(direction){
      if(aetherHistoryBusy)return;
      if(workspaceStorageReadOnly||workspaceConflict){say('Undo and redo are paused until the current workspace storage conflict is resolved. Export a backup before reloading.');return;}
      const undoing=direction==='undo',buttonSelector=undoing?'[data-a-undo]':'[data-a-redo]';
      if(undoing?!aetherHistory.canUndo():!aetherHistory.canRedo()){say(undoing?'Nothing more to undo.':'Nothing to redo.');return;}
      const wasInert=root.inert;
      let target=null,previousWorkspace=null,previousSelected=null,previousConnect=null,previousEdges=null;
      aetherHistoryBusy=true;clearTimeout(saveTimer);root.inert=true;root.setAttribute('aria-busy','true');updateAetherHistoryButtons();
      try{
        // Drain an already-running save before reading the CAS revision. Otherwise
        // an in-flight autosave could advance the stored revision after we snapshot it.
        await workspacePersistChain;
        if(destroyed)return;
        if(workspaceStorageReadOnly||workspaceConflict)throw new Error('Workspace storage changed while the previous save was finishing. Export a backup and reload before using history.');
        const current=captureAetherHistory(undoing?'Redo':'Undo');
        if(!current)throw new Error('This workspace is too large for a safe in-memory history restore. Export a backup before making major changes.');
        target=aetherHistory.take(direction,current);
        if(!target)throw new Error(undoing?'Nothing more to undo.':'Nothing to redo.');
        previousWorkspace=workspace;previousSelected=selectedId;previousConnect=connectSource;previousEdges=autoEdges;
        const previousRevision=curioidReadStorageRevision(workspace,'Aether history current workspace');
        const candidate=JSON.parse(target.data);
        validateStoredWorkspaceRecords([candidate],'Aether edit history');
        if(candidate.id!==currentId)throw new Error('The history entry belongs to a different workspace. No data was changed.');
        workspace={...candidate,revision:previousRevision,updated:Date.now()};
        selectedId=target.selectedId&&workspace.nodes.some(node=>node.id===target.selectedId)?target.selectedId:null;
        connectSource=null;autoEdges=[];
        renderNodes();selectNode(selectedId);updateViewFromSaved();queueGravity();
        await persistWorkspace();
        say(`${undoing?'Undid':'Redid'}: ${target.label||'workspace edit'}.`);
      }catch(error){
        if(target){
          aetherHistory.rollback(direction,target);
          if(previousWorkspace){workspace=previousWorkspace;selectedId=previousSelected;connectSource=previousConnect;autoEdges=previousEdges;renderNodes();selectNode(selectedId);updateViewFromSaved();queueGravity();}
        }
        say(`History restore stopped safely: ${String(error?.message||error).slice(0,190)}`);
      }finally{
        if(!destroyed){root.inert=wasInert;root.removeAttribute('aria-busy');aetherHistoryBusy=false;updateAetherHistoryButtons();q(buttonSelector)?.focus({preventScroll:true});}
      }
    }

    function refreshWorkspaceSelect(){const sel=q('[data-a-workspace-select]'),old=currentId;sel.replaceChildren();workspaces.sort((a,b)=>(b.updated||0)-(a.updated||0)).forEach(w=>{const o=document.createElement('option');o.value=w.id;o.textContent=w.name;sel.append(o);});sel.value=old; if(!sel.value&&workspaces[0])sel.value=workspaces[0].id;}
    function updateStorageLabels(){if(destroyed)return;const modeLabel=workspaceStorageReadOnly?'RECOVERY REQUIRED':dbMode;q('[data-a-storage-label]').textContent=workspaceStorageReadOnly?'CURIOID / RECOVERY REQUIRED':dbMode==='INDEXEDDB'?'CURIOID / INDEXEDDB':'CURIOID / FALLBACK';q('[data-a-storage-detail]').textContent=`Workspaces: ${modeLabel}. Attachments: OPFS when available, otherwise IndexedDB.`;q('[data-a-storage-usage]').textContent=`VAULT / ${modeLabel}`;const persistent=q('[data-a-persistence-label]');if(persistent)persistent.textContent=workspaceStorageReadOnly?'Workspace editing is disabled until existing storage can be verified or restored.':'Browser-managed quota; backups remain your responsibility.';}
    async function opfsAssetDirectory(create=false){if(!navigator.storage?.getDirectory)throw new Error('OPFS is unavailable in this browser or origin.');const rootDir=await navigator.storage.getDirectory();return rootDir.getDirectoryHandle(OPFS_ASSET_DIR,{create});}
    async function writeOpfsAsset(id,file){const dir=await opfsAssetDirectory(true),handle=await dir.getFileHandle(`${id}.bin`,{create:true}),writer=await handle.createWritable();try{await writer.write(file);await writer.close();}catch(error){try{await writer.abort();}catch(_){}throw error;}}
    async function readOpfsAsset(id){const dir=await opfsAssetDirectory(false),handle=await dir.getFileHandle(`${id}.bin`);return handle.getFile();}
    async function deleteOpfsAsset(id){try{const dir=await opfsAssetDirectory(false);await dir.removeEntry(`${id}.bin`);}catch(error){if(error?.name!=='NotFoundError')throw error;}}
    async function updateStorageEstimate(){if(destroyed)return;try{const [allW,allA,estimate,persisted]=await Promise.all([idbAll('workspaces'),idbAll('assets'),navigator.storage?.estimate?.().catch(()=>null)||null,navigator.storage?.persisted?.().catch(()=>false)||false]);if(destroyed)return;const appBytes=allA.reduce((n,x)=>n+(Number(x.size)||0),0)+allW.reduce((n,x)=>n+new Blob([JSON.stringify(x)]).size,0),usage=Number(estimate?.usage)||appBytes,quota=Number(estimate?.quota)||0;const opfsCount=allA.filter(x=>x.storage==='OPFS').length,detail=`${allW.length} workspaces · ${allA.length} attachments (${opfsCount} in OPFS) · browser-managed quota`; q('[data-a-storage-usage]').textContent=`VAULT / ${(usage/1048576).toFixed(2)} MB${quota?` OF ${(quota/1048576).toFixed(0)} MB`:''}`;q('[data-a-storage-detail]').textContent=detail;const persistent=q('[data-a-persistence-label]');if(persistent)persistent.textContent=persisted?'Browser persistent-storage status: granted.':'Browser persistent-storage status: not granted; browser may clear site data under storage pressure.';}catch(_){updateStorageLabels();}}
    async function storeAsset(file){if(file.size>64*1024*1024)throw new Error('Attachments are limited to 64 MB each.');const id=uidA();let storage='IndexedDB';try{await writeOpfsAsset(id,file);storage='OPFS';await idbPut('assets',{id,name:file.name,mime:file.type,size:file.size,storage});}catch{if(storage==='OPFS')await deleteOpfsAsset(id).catch(()=>{});await idbPut('assets',{id,blob:file,name:file.name,mime:file.type,size:file.size,storage:'IndexedDB'});storage='IndexedDB';}return{id,name:file.name,mime:file.type,size:file.size,storage};}
    async function getAsset(meta){
      if(!meta)return null;
      if(meta.storage==='OPFS'){
        try{return await readOpfsAsset(meta.id);}
        catch(_){}
      }
      let entry;
      try{entry=await idbGet('assets',meta.id);}
      catch(error){throw new Error(`Aether could not inspect attachment storage for ${String(meta.name||meta.id||'this file').slice(0,100)}: ${String(error?.message||error).slice(0,180)}. The attachment was not treated as missing.`);}
      if(entry?.blob instanceof Blob)return entry.blob;
      if(entry?.storage==='OPFS'||meta.storage==='OPFS'){
        try{return await readOpfsAsset(meta.id);}
        catch(error){throw new Error(`Aether has an attachment record for ${String(meta.name||meta.id||'this file').slice(0,100)}, but its OPFS bytes could not be read (${String(error?.message||error).slice(0,160)}). The original record was preserved.`);}
      }
      if(entry)return null;
      throw new Error(`Aether attachment ${String(meta.name||meta.id||'file').slice(0,100)} has metadata but no corresponding file bytes. The workspace was not changed.`);
    }
    async function removeAsset(meta){if(!meta)return;let failure=null;if(meta.storage==='OPFS'){try{await deleteOpfsAsset(meta.id);}catch(error){failure=error;}}await idbDelete('assets',meta.id).catch(error=>{failure=failure||error;});if(failure)throw failure;}
    async function requestPersistentStorage(){if(!navigator.storage?.persist){say('This browser does not expose a persistent-storage request. Export regular backups to protect important work.');return;}try{const granted=await navigator.storage.persist(),persisted=await navigator.storage.persisted?.();await updateStorageEstimate();say(granted||persisted?'The browser granted persistent storage for this origin. Backups are still recommended.':'The browser did not grant persistent storage. Your work is still stored locally, subject to browser storage policy.');}catch(error){say(`Storage request unavailable: ${error.message||'browser declined the request'}`);}}
    function tokenList(node){const source=[node.title,node.content,node.tags,node.url,node.fileName,node.type].filter(Boolean).join(' ').toLowerCase();return source.match(/[a-z0-9][a-z0-9_-]{1,}/g)||[];}
    const workerSource=`const stop=new Set('about after again all also an and any are as at be been before between both but by can could did do does for from get got had has have he her here hers him his how i if in into is it its just may me more most my no not of off on once one only or other our out over own same she should so some such than that the their them then there these they this those through to too under up us use very was we were what when where which while who why will with would you your the via using user'.split(' '));function terms(s){const a=(s||'').toLowerCase().match(/[a-z0-9][a-z0-9_-]{1,}/g)||[];const m=new Map();for(const t of a){if(stop.has(t))continue;m.set(t,(m.get(t)||0)+1)}return m}onmessage=e=>{const nodes=e.data.nodes||[],docs=nodes.map(n=>terms([n.title,n.content,n.tags,n.url,n.fileName,n.type].filter(Boolean).join(' '))),df=new Map();for(const d of docs)for(const t of d.keys())df.set(t,(df.get(t)||0)+1);const vectors=docs.map(d=>{const v=new Map();let norm=0;for(const [t,c] of d){const w=(1+Math.log(c))*Math.log(1+nodes.length/(1+(df.get(t)||1)));v.set(t,w);norm+=w*w}return{v,norm:Math.sqrt(norm)}}),scores=[];for(let i=0;i<nodes.length;i++){const best=[];for(let j=i+1;j<nodes.length;j++){const a=vectors[i],b=vectors[j];if(!a.norm||!b.norm)continue;let dot=0,shared=0;for(const [t,w] of a.v){const v=b.v.get(t);if(v){dot+=w*v;shared++}}const score=dot/(a.norm*b.norm);if(score>.105&&shared>=1)best.push({a:nodes[i].id,b:nodes[j].id,score,shared,terms:[...a.v.keys()].filter(t=>b.v.has(t)).slice(0,4)})}best.sort((x,y)=>y.score-x.score);scores.push(...best.slice(0,4));}const seen=new Set();postMessage(scores.filter(x=>{const k=x.a+'|'+x.b;if(seen.has(k))return false;seen.add(k);return true}))};`;
    function setGravityStatus(message){const status=q('[data-a-index-status]');if(status)status.textContent=String(message);}
    function initGravity(){try{const blob=new Blob([workerSource],{type:'text/javascript'});gravityBlobUrl=typeof runtime?.createObjectURL==='function'?runtime.createObjectURL(blob):URL.createObjectURL(blob);const worker=new Worker(gravityBlobUrl);gravityWorker=typeof runtime?.trackWorker==='function'?runtime.trackWorker(worker):worker;setGravityStatus('A local TF-IDF index runs in a dedicated Web Worker. It compares text and metadata only; no model or network request is used.');gravityWorker.onmessage=e=>{if(destroyed)return;autoEdges=e.data||[];renderEdges();updateStats();};gravityWorker.onerror=()=>{if(destroyed)return;gravityWorker?.terminate();gravityWorker=null;setGravityStatus('Worker unavailable. A slower local fallback compares simple word overlap.');recomputeGravityFallback();};}catch(_){gravityWorker=null;setGravityStatus('Worker unavailable. A slower local fallback compares simple word overlap.');recomputeGravityFallback();}}
    function recomputeGravityFallback(){const out=[],docs=workspace.nodes.map(n=>new Set(tokenList(n)));for(let i=0;i<docs.length;i++){const best=[];for(let j=i+1;j<docs.length;j++){let shared=0;for(const t of docs[i])if(docs[j].has(t))shared++;const score=shared/Math.sqrt(Math.max(1,docs[i].size*docs[j].size));if(score>.13)best.push({a:workspace.nodes[i].id,b:workspace.nodes[j].id,score,shared,terms:[...docs[i]].filter(t=>docs[j].has(t)).slice(0,4)});}best.sort((a,b)=>b.score-a.score);out.push(...best.slice(0,3));}autoEdges=out;renderEdges();updateStats();}
    let gravityTimer=0;function queueGravity(){clearTimeout(gravityTimer);gravityTimer=setTimeout(()=>{if(!gravity){autoEdges=[];renderEdges();updateStats();return;}if(gravityWorker)gravityWorker.postMessage({nodes:workspace.nodes});else recomputeGravityFallback();},180);}
    function centerPoint(){const r=stage.getBoundingClientRect();return{x:(r.width/2-tx)/zoom,y:(r.height/2-ty)/zoom};}
    function scheduleViewportCulling(){if(viewportFrame||destroyed)return;viewportFrame=requestAnimationFrame(()=>{viewportFrame=0;if(destroyed)return;const left=-tx/zoom,top=-ty/zoom,right=left+stage.clientWidth/zoom,bottom=top+stage.clientHeight/zoom,margin=100;nodeLayer.querySelectorAll('.aether-node').forEach(el=>{const x=Number(el.dataset.worldX)||0,y=Number(el.dataset.worldY)||0,visible=(nodeDrag?.id===el.dataset.nodeId)||(x+236>=left-margin&&y+205>=top-margin&&x<=right+margin&&y<=bottom+margin);el.style.visibility=visible?'visible':'hidden';el.style.pointerEvents=visible?'auto':'none';});});}
    function applyView(){world.style.transform=`translate3d(${tx}px,${ty}px,0) scale(${zoom})`;q('[data-a-zoom-label]').textContent=`${Math.round(zoom*100)}%`;workspace.view={x:tx,y:ty,scale:zoom};updateMiniMapViewport();scheduleViewportCulling();}
    function fitMesh(){if(!workspace.nodes.length){zoom=1;const r=stage.getBoundingClientRect();tx=r.width/2-WORLD_W/2;ty=r.height/2-WORLD_H/2;applyView();return;}const xs=workspace.nodes.map(n=>n.x),ys=workspace.nodes.map(n=>n.y),minX=Math.min(...xs),maxX=Math.max(...xs)+236,minY=Math.min(...ys),maxY=Math.max(...ys)+205,r=stage.getBoundingClientRect(),sx=(r.width-130)/(maxX-minX),sy=(r.height-130)/(maxY-minY);zoom=clampA(Math.min(sx,sy,1.15),.32,1.15);tx=(r.width-(minX+maxX)*zoom)/2;ty=(r.height-(minY+maxY)*zoom)/2;applyView();}
    function updateMiniMapViewport(){const viewport=q('[data-a-minimap-view]');if(!viewport)return;const x=clampA(-tx/zoom,0,WORLD_W),y=clampA(-ty/zoom,0,WORLD_H),w=clampA(stage.clientWidth/zoom,80,WORLD_W),h=clampA(stage.clientHeight/zoom,80,WORLD_H);viewport.setAttribute('x',x);viewport.setAttribute('y',y);viewport.setAttribute('width',w);viewport.setAttribute('height',h);}
    function renderMiniMap(){const nodes=q('[data-a-minimap-nodes]'),edges=q('[data-a-minimap-edges]');if(!nodes||!edges)return;const NS='http://www.w3.org/2000/svg',palette={note:'#8de9e4',link:'#72c9e8',api:'#b59bff',code:'#d2a86f',file:'#83b2ed',task:'#d6ff69'},nodeFrag=document.createDocumentFragment(),edgeFrag=document.createDocumentFragment(),byId=new Map(workspace.nodes.map(n=>[n.id,n]));for(const n of workspace.nodes){const type=AETHER_NODE_TYPES.has(n.type)?n.type:'note',color=palette[type]||'#8de9e4',circle=document.createElementNS(NS,'circle');circle.setAttribute('cx',String(clampA(Number(n.x)+118,0,WORLD_W)));circle.setAttribute('cy',String(clampA(Number(n.y)+70,0,WORLD_H)));circle.setAttribute('r',String(n.id===selectedId?34:22));circle.setAttribute('fill',color);circle.setAttribute('fill-opacity',String(n.id===selectedId?.95:.62));nodeFrag.append(circle);}for(const e of [...(gravity?autoEdges.slice(0,450):[]),...(workspace.edges||[]).map(edge=>({...edge,manual:true}))]){const a=byId.get(e.a),b=byId.get(e.b);if(!a||!b)continue;const path=document.createElementNS(NS,'path');path.setAttribute('d',`M${clampA(Number(a.x)+118,0,WORLD_W)} ${clampA(Number(a.y)+70,0,WORLD_H)}L${clampA(Number(b.x)+118,0,WORLD_W)} ${clampA(Number(b.y)+70,0,WORLD_H)}`);path.setAttribute('stroke',e.manual?'#b59bff':'#8de9e4');path.setAttribute('stroke-opacity','.32');path.setAttribute('stroke-width','12');edgeFrag.append(path);}nodes.replaceChildren(nodeFrag);edges.replaceChildren(edgeFrag);updateMiniMapViewport();}
    function scheduleMiniMapRender(){if(minimapFrame||destroyed)return;minimapFrame=requestAnimationFrame(()=>{minimapFrame=0;if(!destroyed)renderMiniMap();});}
    function renderEdgesNow(){const byId=new Map(workspace.nodes.map(n=>[n.id,n])),manual=workspace.edges||[],frag=document.createDocumentFragment(),NS='http://www.w3.org/2000/svg';for(const e of [...(gravity?autoEdges:[]),...manual.map(edge=>({...edge,manual:true,score:1}))]){const a=byId.get(e.a),b=byId.get(e.b);if(!a||!b||a.id===b.id)continue;const ax=clampA(Number(a.x)+118,0,WORLD_W),ay=clampA(Number(a.y)+76,0,WORLD_H),bx=clampA(Number(b.x)+118,0,WORLD_W),by=clampA(Number(b.y)+76,0,WORLD_H),dx=bx-ax,dy=by-ay,cx=(ax+bx)/2-dy*.12,cy=(ay+by)/2+dx*.12,path=document.createElementNS(NS,'path'),score=Number.isFinite(Number(e.score))?clampA(Number(e.score),0,1):.4;path.setAttribute('class',e.manual?'manual':'gravity');path.setAttribute('d',`M ${ax} ${ay} Q ${cx} ${cy} ${bx} ${by}`);path.style.setProperty('--edge-opacity',String(Math.min(.82,.18+score*.65)));frag.append(path);}edgeSvg.replaceChildren(frag);scheduleMiniMapRender();}
    function renderEdges(){if(edgeFrame||destroyed)return;edgeFrame=requestAnimationFrame(()=>{edgeFrame=0;if(!destroyed)renderEdgesNow();});}
    function nodeIcon(type){return({note:'✎',link:'↗',api:'⌘',code:'{ }',file:'▤',task:'☑'})[type]||'◇';}
    function renderNodes(){const frag=document.createDocumentFragment();const make=(tag,className,text)=>{const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=String(text);return el;};for(const n of workspace.nodes){const nodeType=AETHER_NODE_TYPES.has(n.type)?n.type:'note';const el=make('article',`aether-node aether-node-${nodeType}${n.id===selectedId?' selected':''}${nodeType==='task'&&n.done?' is-done':''}`);el.dataset.nodeId=String(n.id||'');el.dataset.worldX=String(Number(n.x)||0);el.dataset.worldY=String(Number(n.y)||0);el.style.transform=`translate3d(${Number(n.x)||0}px,${Number(n.y)||0}px,0)`;const preview=String(n.content||n.url||n.fileName||'No context added yet.').replace(/\s+/g,' ').slice(0,126);const head=make('div','aether-node-head'),icon=make('span','',nodeIcon(nodeType)),type=make('small','',nodeType.toUpperCase()),menu=make('button','','···');menu.type='button';menu.dataset.aNodeMenu=String(n.id||'');menu.setAttribute('aria-label','Node actions');head.append(icon,type,menu);const title=make('button','aether-node-title',n.title||'Untitled');title.type='button';title.dataset.aNodeSelect=String(n.id||'');const summary=make('p','',preview);el.append(head,title,summary);if(nodeType==='task'){const task=make('button','aether-task-chip',n.done?'✓ COMPLETE':'○ OPEN');task.type='button';task.dataset.aTaskToggle=String(n.id||'');task.setAttribute('aria-pressed',String(Boolean(n.done)));el.append(task);}const foot=make('div','aether-node-foot'),tags=make('span','',(Array.isArray(n.tags)?n.tags:[]).slice(0,2).join(' · ')||n.fileName||'CONTEXT'),meta=make('b','',nodeType==='file'?`${(Math.max(0,Number(n.size)||0)/1048576).toFixed(Number(n.size)>1048576?1:2)} MB`:nodeType==='task'?(n.done?'DONE':'TASK'):'↗');foot.append(tags,meta);el.append(foot);if((nodeType==='link'||nodeType==='api')&&n.url){const link=make('button','aether-node-open','REFERENCE ONLY');link.type='button';link.dataset.aetherReference=String(n.id||'');link.title='External addresses are stored as references and are not opened outside CURIOID.';el.append(link);}frag.append(el);}nodeLayer.replaceChildren(frag);q('[data-a-empty]').hidden=workspace.nodes.length>0;renderEdges();updateStats();applySearch();scheduleViewportCulling();}
    function updateStats(){q('[data-a-stat-nodes]').textContent=String(workspace.nodes.length);q('[data-a-stat-threads]').textContent=String((workspace.edges||[]).length+((gravity)?autoEdges.length:0));q('[data-a-stat-files]').textContent=String(workspace.nodes.filter(n=>n.type==='file').length);q('[data-a-node-label]').textContent=`${workspace.nodes.length} NODES`;q('[data-a-engine-status]').textContent=gravity?'GRAVITY ACTIVE':'GRAVITY PAUSED';}
    function applySearch(){const term=q('[data-a-search]').value.trim().toLowerCase();qa('.aether-node').forEach(el=>{const n=workspace.nodes.find(x=>x.id===el.dataset.nodeId);const hit=!term||[n?.title,n?.content,n?.url,(n?.tags||[]).join(' ')].join(' ').toLowerCase().includes(term);el.classList.toggle('search-dim',!hit);});}
    function selectNode(id){selectedId=id;scheduleMiniMapRender();const n=workspace.nodes.find(x=>x.id===id),nodeType=n&&AETHER_NODE_TYPES.has(n.type)?n.type:'note';q('[data-a-overview]').hidden=Boolean(n);q('[data-a-node-inspector]').hidden=!n;q('[data-a-related]').hidden=!n;q('[data-a-inspector-title]').textContent=n?n.title:'Workspace overview';qa('.aether-node').forEach(el=>el.classList.toggle('selected',el.dataset.nodeId===id));const relinkButton=q('[data-a-relink-trigger]');if(relinkButton){relinkButton.hidden=!n||nodeType!=='file';relinkButton.disabled=workspaceStorageReadOnly||workspaceConflict;if(n&&nodeType==='file'){relinkButton.textContent=n.asset?'Replace / reconnect file':'Reconnect missing file';relinkButton.setAttribute('aria-label',n.asset?'Replace or reconnect the attachment for '+(n.title||'this file'):'Reconnect the missing attachment for '+(n.title||'this file'));}}if(!n)return;q('[data-a-node-type]').textContent=`${nodeType.toUpperCase()} NODE`;q('[data-a-node-title]').value=n.title||'';q('[data-a-node-content]').value=n.content||'';q('[data-a-node-tags]').value=(Array.isArray(n.tags)?n.tags:[]).join(', ');q('[data-a-node-meta]').textContent=nodeType==='file'?`${n.fileName||n.title} · ${((Number(n.size)||0)/1048576).toFixed(2)} MB · ${!n.asset?'MISSING / RECONNECT':n.asset.storage==='OPFS'?'OPFS':n.asset.storage==='IndexedDB'?'IndexedDB':'LOCAL'}`:String(n.url||'Local context');q('[data-a-task-wrap]').hidden=nodeType!=='task';q('[data-a-node-done]').checked=Boolean(n.done);const rel=autoEdges.filter(e=>e.a===id||e.b===id).sort((a,b)=>b.score-a.score).slice(0,6);const manual=(workspace.edges||[]).filter(e=>e.a===id||e.b===id);const all=[...manual.map(e=>({...e,score:1,manual:true})),...rel],host=q('[data-a-related]'),frag=document.createDocumentFragment(),heading=document.createElement('b');heading.textContent='NEARBY CONTEXT';frag.append(heading);if(all.length){for(const edge of all){const other=workspace.nodes.find(x=>x.id===(edge.a===id?edge.b:edge.a));if(!other)continue;const button=document.createElement('button');button.type='button';button.dataset.aRelatedNode=String(other.id);const icon=document.createElement('span');icon.textContent=nodeIcon(AETHER_NODE_TYPES.has(other.type)?other.type:'note');const title=document.createElement('b');title.textContent=String(other.title||'Untitled');const detail=document.createElement('small');detail.textContent=edge.manual?'PINNED THREAD':`${Math.round(Number(edge.score)*100)}% TEXT SIMILARITY`;button.append(icon,title,detail);frag.append(button);}}else{const empty=document.createElement('p');empty.textContent='No strong nearby context yet. Add content or create a manual thread.';frag.append(empty);}host.replaceChildren(frag);}
    function addNode(data,position=null){if(workspace.nodes.length>=MAX_NODES){say(`Workspace limit: ${MAX_NODES} nodes.`);return null;}const nodeType=AETHER_NODE_TYPES.has(data.type)?data.type:'note',undoEntry=nodeType==='file'?null:captureAetherHistory('Add node'),base=centerPoint(),count=workspace.nodes.length,angle=count*2.399963,ring=150+Math.sqrt(count)*60,p=position||{x:clampA(base.x+Math.cos(angle)*ring,80,WORLD_W-280),y:clampA(base.y+Math.sin(angle)*ring,80,WORLD_H-220)},n={id:uidA(),type:nodeType,title:cleanText(data.title||'Untitled'),content:cleanText(data.content||''),url:data.url||'',tags:Array.isArray(data.tags)?data.tags.slice(0,12):String(data.tags||'').split(',').map(s=>s.trim()).filter(Boolean).slice(0,12),x:clampA(p.x,20,WORLD_W-260),y:clampA(p.y,20,WORLD_H-220),fileName:data.fileName||'',size:Number(data.size)||0,mime:data.mime||'',asset:data.asset||null,done:Boolean(data.done),created:Date.now()};workspace.nodes.push(n);if(undoEntry)recordAetherHistory(undoEntry,'Add node');else clearAetherHistory();selectedId=n.id;renderNodes();selectNode(n.id);queueGravity();queueSave();return n;}
    function openNodeDialog(type='note'){const d=q('[data-a-node-dialog]');d.querySelector('[data-a-new-type]').value=type;d.querySelector('[data-a-new-title]').value='';d.querySelector('[data-a-new-url]').value='';d.querySelector('[data-a-new-content]').value='';d.querySelector('[data-a-new-tags]').value='';d.querySelector('[data-a-url-wrap]').hidden=!['link','api'].includes(type);d.showModal();d.querySelector('[data-a-new-title]').focus();}
    function selectAetherBatch(files){
      const selectedCount=Math.max(0,Number(files?.length)||0),list=[];let selectedBytes=0,skipped=0;
      for(let i=0;i<Math.min(selectedCount,MAX_BATCH_FILES);i++){
        const file=files[i],size=Number(file?.size);
        if(!file||!Number.isFinite(size)||size<0||size>MAX_FILE_BYTES||selectedBytes+size>MAX_BATCH_BYTES){skipped++;continue;}
        list.push(file);selectedBytes+=size;
      }
      skipped+=Math.max(0,selectedCount-MAX_BATCH_FILES);
      return{list,skipped,selectedBytes};
    }
    async function ingestFiles(files,center){
      const {list,skipped}=selectAetherBatch(files);
      if(!list.length){say(skipped?'No files fit the Aether import limits (64 MB per file, 256 MB per batch, 100 files).':'Choose files to add.');return;}
      let done=0,failed=0,cleanupFailed=0;
      for(const file of list){
        if(workspace.nodes.length>=MAX_NODES){say(`Workspace limit: ${MAX_NODES} nodes.`);break;}
        let storedAsset=null;
        try{
          let fileText='';const ext=String(file.name||'').split('.').pop().toLowerCase();
          if(file.size<200000&&/^(txt|md|js|mjs|ts|tsx|jsx|json|html|css|scss|csv|xml|yaml|yml|py|rs|go|java|c|cpp|h|sh|sql|toml|ini|log|svg)$/i.test(ext))fileText=(await file.text()).slice(0,MAX_TEXT);
          storedAsset=await storeAsset(file);
          const offset=done*32;
          const n=addNode({type:'file',title:file.name,fileName:file.name,size:file.size,mime:file.type,content:fileText||`Local file · ${file.type||'unknown type'} · ${(file.size/1048576).toFixed(2)} MB`,asset:storedAsset},center?{x:center.x+offset,y:center.y+offset}:null);
          if(!n){try{await removeAsset(storedAsset);}catch(_){cleanupFailed++;}storedAsset=null;break;}
          storedAsset=null;done++;
        }catch(error){if(storedAsset){try{await removeAsset(storedAsset);}catch(_){cleanupFailed++;}}failed++;say(`${file.name}: ${error.message||'could not store file'}`);}
      }
      say(`${done} file${done===1?'':'s'} added · ${failed} failed${skipped?` · ${skipped} skipped by batch limits`:''}${cleanupFailed?` · ${cleanupFailed} attachment cleanup(s) need attention`:''}${done?' · File changes reset session undo history':''}`);
      updateStorageEstimate();
    }
    async function relinkSelectedAttachment(file){
      const targetId=selectedId,workspaceId=currentId;
      const target=workspace.nodes.find(node=>node.id===targetId);
      if(!target||target.type!=='file')throw new Error('Select an existing file node before reconnecting an attachment.');
      if(workspaceStorageReadOnly||workspaceConflict)throw new Error('Attachment changes are disabled until this workspace storage conflict is resolved.');
      if(!file||typeof file.size!=='number')throw new Error('Choose a replacement attachment first.');
      if(file.size>MAX_FILE_BYTES)throw new Error('Attachments are limited to 64 MB each.');
      const previous={asset:target.asset,fileName:target.fileName,size:target.size,mime:target.mime,content:target.content,revision:target.revision};
      let storedAsset=null;
      try{
        storedAsset=await storeAsset(file);
        if(destroyed||currentId!==workspaceId)throw new Error('The active workspace changed while the attachment was being stored. The original node was left unchanged.');
        const current=workspace.nodes.find(node=>node.id===targetId);
        if(!current)throw new Error('The selected file node no longer exists. The new attachment was not linked.');
        if(workspaceStorageReadOnly||workspaceConflict)throw new Error('Workspace storage changed while the attachment was being stored. The new attachment was not linked.');
        clearTimeout(saveTimer);saveTimer=0;
        current.asset=storedAsset;
        current.fileName=cleanText(file.name||current.fileName||current.title).slice(0,180);
        current.size=Math.max(0,Number(file.size)||0);
        current.mime=cleanText(file.type||'').slice(0,120);
        current.content=String(current.content||'')
          .replace(/\n\[Attachment was not included in this transfer; the original remains on its source device\.\]$/,'')
          .replace(/\n\[Attachment could not be restored:[\s\S]*?\]$/,'');
        await persistWorkspace();
        storedAsset=null;
        clearAetherHistory();
        renderNodes();selectNode(targetId);
        await updateStorageEstimate();
        say('Attachment reconnected to the existing node. Its title, node ID and connections were preserved.');
      }catch(error){
        const current=workspace.nodes.find(node=>node.id===targetId);
        if(current&&currentId===workspaceId){
          Object.assign(current,previous);
          renderNodes();selectNode(targetId);
        }
        if(storedAsset){try{await removeAsset(storedAsset);}catch(_){}}
        throw error;
      }
    }
    function decodeBase64Url(value){const b64=value.replace(/-/g,'+').replace(/_/g,'/');const binary=atob(b64+'='.repeat((4-b64.length%4)%4));const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));return new TextDecoder().decode(bytes);}
    async function importSharedHash(){
      const match=String(location.hash||'').match(/(?:^#|&)aether=([A-Za-z0-9_-]+)/);
      if(!match)return false;
      if(match[1].length>12*1024*1024){say('Shared Aether link is too large. Import the .aether file instead.');return false;}
      try{const pack=JSON.parse(decodeBase64Url(match[1]));await restoreRealityPack(pack,'shared.aether');const remainingHash=String(location.hash||'').slice(1).split('&').filter(part=>part&&!part.startsWith('aether=')).join('&');history.replaceState(history.state,'',`${location.pathname}${location.search}${remainingHash?`#${remainingHash}`:''}`);return true;}
      catch(error){say(`Shared Aether link could not be restored: ${String(error?.message||'invalid package').slice(0,180)}`);return false;}
    }
    function portableState(){return{format:'Aether Reality',version:1,exported:new Date().toISOString(),workspace:{id:workspace.id,name:workspace.name,nodes:workspace.nodes.map(n=>({...n,asset:n.asset?{...n.asset,embedded:false}:null})),edges:workspace.edges||[],view:workspace.view}};}
    async function exportReality(){
      const pack=portableState();let total=0,tooLarge=[],unavailable=[];
      for(const n of pack.workspace.nodes){
        if(n.type!=='file'||!n.asset)continue;
        let file;
        try{file=await getAsset(n.asset);}
        catch(error){unavailable.push(`${n.fileName||n.title}: ${String(error?.message||error).slice(0,140)}`);continue;}
        if(!file){unavailable.push(`${n.fileName||n.title}: attachment bytes are unavailable.`);continue;}
        if(total+file.size>8*1024*1024){tooLarge.push(n.fileName||n.title);continue;}
        const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.onerror=()=>reject(r.error||new Error('Aether could not encode an attachment for export.'));r.readAsDataURL(file);});
        n.asset={...n.asset,embedded:true,data};total+=file.size;
      }
      const blob=new Blob([JSON.stringify(pack)],{type:'application/json'});
      downloadBlob(blob,`${(workspace.name||'aether-reality').replace(/[^a-z0-9_-]+/gi,'-').toLowerCase()}.aether`);
      if(unavailable.length)say(`Reality export created, but ${unavailable.length} attachment(s) could not be read and were not embedded. ${unavailable.slice(0,3).join(' | ')}`);
      else if(tooLarge.length)say(`Reality exported. ${tooLarge.length} attachment(s) exceeded the 8 MB portable-attachment budget and remain local.`);
      else say('Portable workspace exported with included attachments.');
    }
    function mapImportedSourceNodeId(sourceId,targetId,idMap,ambiguousSourceIds){
      const key=String(sourceId||'');
      if(!key||ambiguousSourceIds.has(key))return;
      if(idMap.has(key)){idMap.delete(key);ambiguousSourceIds.add(key);return;}
      idMap.set(key,targetId);
    }
    function sanitizeImportedEdges(rawEdges,idMap){const output=[],seen=new Set(),input=Array.isArray(rawEdges)?rawEdges.slice(0,10000):[];for(const edge of input){if(!edge||typeof edge!=='object')continue;const a=idMap.get(String(edge.a||'')),b=idMap.get(String(edge.b||''));if(!a||!b||a===b)continue;const key=[a,b].sort().join('|');if(seen.has(key))continue;seen.add(key);output.push({a,b,created:Number(edge.created)||Date.now()});if(output.length>=2000)break;}return output;}
    async function restoreRealityPack(pack,filename='shared.aether'){
      if(pack?.format!=='Aether Reality'||pack.version!==1||!Array.isArray(pack.workspace?.nodes))throw new Error('Unsupported Aether workspace package.');
      if(pack.workspace.nodes.length>MAX_NODES)throw new Error(`This workspace contains more than ${MAX_NODES} nodes.`);
      if(workspaces.length>=80)throw new Error('This installation has reached its 80-workspace limit. Delete or export an older workspace first.');
      await persistWorkspace();
      const previous={workspace,currentId,selectedId,connectSource,autoEdges,zoom,tx,ty};
      const imported=[],idMap=new Map(),ambiguousSourceIds=new Set(),stagedAssets=[];let base=null;
      try{
        for(const raw of pack.workspace.nodes){
          const n=sanitizeImportedNode(raw);mapImportedSourceNodeId(raw?.id,n.id,idMap,ambiguousSourceIds);
          if(n.asset?.embedded&&typeof n.asset.data==='string'){
            try{
              if(n.asset.data.length>12000000)throw new Error('Embedded attachment is too large.');
              const binary=atob(n.asset.data),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
              const blob=new Blob([bytes],{type:n.asset.mime||'application/octet-stream'});
              const fileLike=new File([blob],n.fileName||n.title,{type:n.asset.mime||''});
              n.asset=await storeAsset(fileLike);stagedAssets.push(n.asset);
            }catch(error){n.asset=null;n.content+=`\n[Attachment could not be restored: ${String(error.message||'storage unavailable').slice(0,240)}]`;}
          }else if(n.asset){n.asset=null;n.content+=`\n[Attachment was not included in this transfer; the original remains on its source device.]`;}
          imported.push(n);
        }
        base=makeWorkspace(pack.workspace.name||filename.replace(/\.aether$/i,''));
        base.nodes=imported;base.edges=sanitizeImportedEdges(pack.workspace.edges,idMap);
        workspaces.push(base);workspace=base;currentId=base.id;clearAetherHistory();refreshWorkspaceSelect();zoom=1;tx=0;ty=0;selectedId=null;connectSource=null;autoEdges=[];
        renderNodes();fitMesh();queueGravity();
        await persistWorkspace();
        await updateStorageEstimate();
        return base;
      }catch(error){
        if(base)workspaces=workspaces.filter(item=>item.id!==base.id);
        workspace=previous.workspace;currentId=previous.currentId;selectedId=previous.selectedId;connectSource=previous.connectSource;autoEdges=previous.autoEdges;zoom=previous.zoom;tx=previous.tx;ty=previous.ty;
        for(const asset of stagedAssets){try{await removeAsset(asset);}catch(_){}}
        refreshWorkspaceSelect();renderNodes();updateViewFromSaved();queueGravity();
        throw error;
      }
    }
    async function importReality(file){if(file.size>30*1024*1024)throw new Error('Reality files are limited to 30 MB.');const pack=JSON.parse(await file.text());await restoreRealityPack(pack,file.name);say('Workspace imported into a new local project.');}
    async function copyText(text){try{await curioidClipboard.writeText(text);return true;}catch(_){return false;}}
    function openShare(){q('[data-a-share-note]').textContent=`${workspace.nodes.length} nodes and ${workspace.nodes.reduce((n,x)=>n+(x.type==='file'?1:0),0)} attachment reference(s). Export creates a portable copy; the current workspace is not moved.`;q('[data-a-share-dialog]').showModal();}

    function updateViewFromSaved(){const v=workspace.view||{};if(Number.isFinite(v.scale)){zoom=clampA(v.scale,.25,2.5);tx=Number(v.x)||0;ty=Number(v.y)||0;}else{zoom=1;const r=stage.getBoundingClientRect();tx=r.width/2-WORLD_W/2;ty=r.height/2-WORLD_H/2;}applyView();}
    function addManualEdge(a,b){if(!a||!b||a===b)return;if((workspace.edges||[]).length>=2000){say('Workspace limit: 2,000 pinned threads.');return;}const exists=(workspace.edges||[]).some(e=>(e.a===a&&e.b===b)||(e.a===b&&e.b===a));if(exists){say('These nodes are already connected.');return;}const undoEntry=captureAetherHistory('Pin context thread');workspace.edges.push({a,b,created:Date.now()});recordAetherHistory(undoEntry,'Pin context thread');renderEdges();updateStats();queueSave();say('Pinned a manual context thread.');}
    function startConnect(id){connectSource=id;root.classList.add('aether-connecting');q('[data-a-connect-hint]').hidden=false;say('Choose another node to pin a relationship.');}
    function setInspector(open){inspector.classList.toggle('is-open',open);root.classList.toggle('aether-inspector-open',open);}
    function openNode(id){const n=workspace.nodes.find(x=>x.id===id);if(!n)return;if(n.type==='link'||n.type==='api'){const match=String(n.url||'').match(/^curioid:\/\/(app|world)\/([a-z0-9-]+)$/i);if(!match){say('This is an external reference. CURIOID keeps it as information and does not open outside websites.');return;}if(match[1].toLowerCase()==='app')window.CurioidDoors98OpenApp?.(match[2]);else window.CurioidNavigateToProject?.(match[2]);return;}if(n.type==='file'){getAsset(n.asset).then(blob=>{if(blob)downloadBlob(blob,n.fileName||n.title);}).catch(error=>say(`Could not open ${n.fileName||n.title}: ${String(error?.message||error).slice(0,220)}`));return;}const ok=copyText(n.content||n.title);ok.then?ok.then(v=>say(v?'Saved node context to the CURIOID clipboard.':'CURIOID clipboard unavailable.')):say(ok?'Saved node context to the CURIOID clipboard.':'CURIOID clipboard unavailable.');}
    async function deleteNode(id){
      const n=workspace.nodes.find(x=>x.id===id);if(!n)return;
      if(!window.confirm(`Delete “${n.title||'Untitled'}” from this workspace? Its attachment and connected links will also be removed.`))return;
      const previousNodes=workspace.nodes,previousEdges=workspace.edges,previousSelected=selectedId,undoEntry=n.asset?null:captureAetherHistory('Delete node');
      workspace.nodes=previousNodes.filter(x=>x.id!==id);workspace.edges=(previousEdges||[]).filter(e=>e.a!==id&&e.b!==id);if(selectedId===id)selectedId=null;
      renderNodes();selectNode(null);queueGravity();
      try{await persistWorkspace();if(undoEntry)recordAetherHistory(undoEntry,'Delete node');else clearAetherHistory();}
      catch(error){workspace.nodes=previousNodes;workspace.edges=previousEdges;selectedId=previousSelected;renderNodes();if(previousSelected)selectNode(previousSelected);say('Delete cancelled because the workspace could not be saved. '+(error.message||''));return;}
      let attachmentWarning='';
      if(n.asset&&dbMode==='INDEXEDDB'){try{await removeAsset(n.asset);}catch(_){attachmentWarning=' The node was removed, but its attachment cleanup failed. The remaining file data was not intentionally overwritten.';}}
      else if(n.asset){attachmentWarning=' Attachment cleanup was deferred because the workspace is using fallback storage; keeping the original bytes avoids deleting data still referenced by an older IndexedDB snapshot.';}
      say(`Deleted ${n.title||'node'}.${n.asset?' File changes reset session undo history.':''}${attachmentWarning}`);
    }
    function importNodeForm(event){event.preventDefault();const type=q('[data-a-new-type]').value,title=q('[data-a-new-title]').value.trim(),url=q('[data-a-new-url]').value.trim(),content=q('[data-a-new-content]').value,tags=q('[data-a-new-tags]').value;if(!title){say('Give this node a title first.');return;}let safeUrl='';if(['link','api'].includes(type)){try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))throw new Error();safeUrl=parsed.href;}catch(_){say('Enter a valid http or https URL.');return;}}const n=addNode({type,title,url:safeUrl,content,tags});q('[data-a-node-dialog]').close();if(n)say('Added to the contextual mesh.');}
    function renderWorkspaceList(){refreshWorkspaceSelect();}
    async function createWorkspace(){
      if(workspaces.length>=80){say('Workspace limit: 80 projects. Export an older project and delete it before creating another.');return;}
      await persistWorkspace();
      const previous={workspace,currentId,selectedId,connectSource,autoEdges,zoom,tx,ty};
      const created=makeWorkspace(`Project ${workspaces.length+1}`);
      workspace=created;workspaces.push(created);currentId=created.id;selectedId=null;connectSource=null;autoEdges=[];clearAetherHistory();zoom=1;tx=0;ty=0;
      try{
        await persistWorkspace();
        refreshWorkspaceSelect();renderNodes();fitMesh();selectNode(null);say('New project workspace created.');
      }catch(error){
        workspaces=workspaces.filter(item=>item.id!==created.id);
        workspace=previous.workspace;currentId=previous.currentId;selectedId=previous.selectedId;connectSource=previous.connectSource;autoEdges=previous.autoEdges;zoom=previous.zoom;tx=previous.tx;ty=previous.ty;
        refreshWorkspaceSelect();renderNodes();updateViewFromSaved();
        throw error;
      }
    }
    async function deleteWorkspace(){
      if(workspaces.length<=1){say('Keep at least one workspace. This last project cannot be deleted.');return;}
      const target=workspace;
      if(!window.confirm(`Delete project “${target.name}” and its ${(target.nodes||[]).length} node(s) and attachments? This cannot be undone.`))return;
      clearTimeout(saveTimer);
      // Save the active record first, then commit the index change in the storage
      // mode that currently owns the authoritative workspace snapshot.
      await persistWorkspace();
      const remaining=workspaces.filter(item=>item.id!==target.id);
      try{
        if(dbMode==='LOCAL FALLBACK')await writeWorkspaceFallbackLocked(remaining);
        else await idbDeleteWorkspaceIfRevision(target.id,curioidReadStorageRevision(target,'Aether workspace selected for deletion'));
      }catch(error){if(error?.name==='AetherRevisionConflict')workspaceConflict=true;if(error?.name==='AetherStorageIntegrityError'){workspaceConflict=true;workspaceStorageReadOnly=true;updateStorageLabels();}say(error.message||'Workspace deletion could not be committed.');return;}
      workspaces=remaining;
      workspace=safeJsonClone(workspaces.slice().sort((a,b)=>(b.updated||0)-(a.updated||0))[0]);
      currentId=workspace.id;selectedId=null;connectSource=null;autoEdges=[];clearAetherHistory();
      refreshWorkspaceSelect();renderNodes();updateViewFromSaved();queueGravity();selectNode(null);
      let attachmentFailures=0;
      for(const node of target.nodes||[])if(node.asset){
        if(dbMode!=='INDEXEDDB'){attachmentFailures++;continue;}
        try{await removeAsset(node.asset);}catch(_){attachmentFailures++;}
      }
      say(`Deleted project ${target.name}. Opened ${workspace.name}.${attachmentFailures?` ${attachmentFailures} attachment(s) were retained for safe cleanup.`:''}`);
    }
    async function switchWorkspace(id){if(!id||id===currentId)return;await persistWorkspace();let item=workspaces.find(w=>w.id===id);if(!item){try{item=await idbGet('workspaces',id);}catch(_){}}if(!item)return;workspace=safeJsonClone(item);currentId=workspace.id;selectedId=null;connectSource=null;autoEdges=[];clearAetherHistory();renderWorkspaceList();renderNodes();updateViewFromSaved();queueGravity();selectNode(null);say(`Opened ${workspace.name}.`);}
    function bindNodeActions(event){const remove=event.target.closest('[data-a-node-menu]');if(remove){event.stopPropagation();const id=remove.dataset.aNodeMenu;selectNode(id);setInspector(true);return;}const action=event.target.closest('[data-a-node-select]');if(action){event.stopPropagation();const id=action.dataset.aNodeSelect;if(connectSource){addManualEdge(connectSource,id);connectSource=null;root.classList.remove('aether-connecting');q('[data-a-connect-hint]').hidden=true;q('[data-a-connect-mode]').setAttribute('aria-pressed','false');return;}selectNode(id);setInspector(true);return;}const rel=event.target.closest('[data-a-related-node]');if(rel){selectNode(rel.dataset.aRelatedNode);setInspector(true);const n=workspace.nodes.find(x=>x.id===rel.dataset.aRelatedNode);if(n){tx=stage.clientWidth/2-(n.x+118)*zoom;ty=stage.clientHeight/2-(n.y+70)*zoom;applyView();}return;}const open=event.target.closest('.aether-node-open');if(open){event.preventDefault();event.stopPropagation();say('External addresses stay as references. CURIOID does not open outside websites.');return;}}
    function nodePointerDown(event){const node=event.target.closest('.aether-node');if(!node||event.button!==0||event.target.closest('button,a'))return;const id=node.dataset.nodeId;if(connectSource){addManualEdge(connectSource,id);connectSource=null;root.classList.remove('aether-connecting');q('[data-a-connect-hint]').hidden=true;q('[data-a-connect-mode]').setAttribute('aria-pressed','false');return;}selectNode(id);setInspector(true);nodeDrag={id,x:event.clientX,y:event.clientY,ox:workspace.nodes.find(n=>n.id===id).x,oy:workspace.nodes.find(n=>n.id===id).y,pointer:event.pointerId,before:captureAetherHistory('Move node'),moved:false};try{node.setPointerCapture(event.pointerId);}catch(_){}event.preventDefault();}
    function pointerMove(event){if(nodeDrag){const n=workspace.nodes.find(x=>x.id===nodeDrag.id);if(!n)return;n.x=clampA(nodeDrag.ox+(event.clientX-nodeDrag.x)/zoom,0,WORLD_W-250);n.y=clampA(nodeDrag.oy+(event.clientY-nodeDrag.y)/zoom,0,WORLD_H-220);if(Math.abs(n.x-nodeDrag.ox)>.1||Math.abs(n.y-nodeDrag.oy)>.1)nodeDrag.moved=true;const el=nodeLayer.querySelector(`[data-node-id="${CSS.escape(n.id)}"]`);if(el){el.style.transform=`translate3d(${n.x}px,${n.y}px,0)`;el.dataset.worldX=String(n.x);el.dataset.worldY=String(n.y);}renderEdges();scheduleViewportCulling();return;}if(pan){tx=pan.tx+event.clientX-pan.x;ty=pan.ty+event.clientY-pan.y;applyView();}}
    function pointerUp(){if(nodeDrag){const drag=nodeDrag;nodeDrag=null;if(drag.moved)recordAetherHistory(drag.before,'Move node');queueSave();}pan=null;}
    function stageDown(event){if(event.target.closest('.aether-node'))return;const canPan=event.button===1||event.button===2||panMode||event.shiftKey||keys.space;if(!canPan)return;pan={x:event.clientX,y:event.clientY,tx,ty};try{stage.setPointerCapture(event.pointerId);}catch(_){}event.preventDefault();}
    const keys={space:false};
    function zoomAt(clientX,clientY,factor){const r=stage.getBoundingClientRect(),px=clientX-r.left,py=clientY-r.top,old=zoom;zoom=clampA(zoom*factor,.25,2.5);tx=px-(px-tx)*(zoom/old);ty=py-(py-ty)*(zoom/old);applyView();queueSave();}
    function onWheel(event){event.preventDefault();const factor=Math.exp(-event.deltaY*.0015);zoomAt(event.clientX,event.clientY,factor);}
    function fitSelection(){if(selectedId){const n=workspace.nodes.find(x=>x.id===selectedId);if(n){zoom=Math.max(zoom,.8);tx=stage.clientWidth/2-(n.x+118)*zoom;ty=stage.clientHeight/2-(n.y+70)*zoom;applyView();return;}}fitMesh();queueSave();}
    function setDialogOpen(d,open){if(open)d.showModal();else d.close();}
    function addEvent(target,type,fn,opts){target.addEventListener(type,fn,opts);return()=>target.removeEventListener(type,fn,opts);}
    const cleanup=[];

    function aetherDreamEngine(){
      const pairs=(autoEdges||[]).filter(edge=>Number(edge.score)>=.16&&Number(edge.shared)>=2).sort((a,b)=>b.score-a.score),existing=new Set((workspace.edges||[]).map(edge=>[edge.a,edge.b].sort().join('|'))),additions=[];
      for(const edge of pairs){const key=[edge.a,edge.b].sort().join('|');if(existing.has(key)||!workspace.nodes.some(n=>n.id===edge.a)||!workspace.nodes.some(n=>n.id===edge.b))continue;existing.add(key);additions.push({a:edge.a,b:edge.b});if(additions.length>=40)break;}
      if(!additions.length){say('Dream Engine found no new strong pairs yet. Add more varied notes, tags or source text.');return;}
      const before=captureAetherHistory('Dream Engine suggestions');workspace.edges.push(...additions);recordAetherHistory(before,'Dream Engine suggestions');renderEdges();updateStats();queueSave();say(`${additions.length} explainable connections suggested. Review them; similarity is a clue, not proof.`);
    }
    function aetherSynthesize(){
      const current=workspace.nodes.find(n=>n.id===selectedId),ranked=(autoEdges||[]).filter(e=>current&&(e.a===current.id||e.b===current.id)).sort((a,b)=>b.score-a.score).slice(0,6),ids=new Set(current?[current.id]:[]);ranked.forEach(e=>ids.add(e.a===current?.id?e.b:e.a));
      const sources=workspace.nodes.filter(n=>ids.has(n.id));if(!sources.length){say('Add or select source cards before synthesizing.');return;}
      const tokenCounts=new Map();for(const node of sources){const unique=new Set(tokenList(node).filter(t=>t.length>=4));unique.forEach(t=>tokenCounts.set(t,(tokenCounts.get(t)||0)+1));}
      const recurring=[...tokenCounts].filter(([,count])=>count>=2).sort((a,b)=>b[1]-a[1]).slice(0,14).map(([term,count])=>`${term} (${count} sources)`);
      const excerpts=sources.slice(0,7).map((node,index)=>`${index+1}. ${node.title}\n   Source ID: ${node.id}${node.url?`\n   URL: ${node.url}`:''}\n   Extract: ${String(node.content||node.fileName||node.url||'No excerpt stored on this card.').slice(0,500).replace(/\s+/g,' ')}`).join('\n\n');
      const content=['AETHER / LOCAL EVIDENCE SYNTHESIS','',`Generated: ${new Date().toISOString()}`,`Method: Extractive excerpts + repeated-term overlap. No generative AI or remote service was used.`,`Source cards: ${sources.length}`,'', 'RECURRING CONCEPTS',...(recurring.length?recurring:['No repeated terms found across the selected sources.']),'','SOURCE EXCERPTS',excerpts,'','QUESTIONS TO INVESTIGATE','- Which source directly supports the central claim?','- Where do the sources disagree or use a term differently?','- What evidence is missing before drawing a conclusion?','','CAUTION: This is a navigation and synthesis aid, not a factual verdict. Check each original source before relying on it.'].join('\n');
      addNode({type:'note',title:`Aether synthesis · ${(current?.title||'workspace').slice(0,52)}`,content:content.slice(0,MAX_TEXT),tags:['aether','synthesis','source-traceable']});say(`Created a source-linked extract from ${sources.length} cards. Check the original material before drawing conclusions.`);
    }
    function aetherChronoscope(){
      if(workspace.nodes.length<2){say('Add at least two cards with dates before opening the Chronoscope.');return;}
      const before=captureAetherHistory('Chronoscope timeline layout'),nodes=[...workspace.nodes].sort((a,b)=>(Number(a.created)||0)-(Number(b.created)||0)),min=Math.min(...nodes.map(n=>Number(n.created)||0)),max=Math.max(...nodes.map(n=>Number(n.created)||0)),span=Math.max(1,max-min),lanes={note:0,link:1,api:2,code:3,file:4,task:5};
      nodes.forEach((node,index)=>{const t=(Number(node.created)||min)-min;node.x=100+(t/span)*(WORLD_W-420);node.y=130+(lanes[node.type]??6)*230+(index%3)*22;});
      gravity=false;const gravityButton=q('[data-a-gravity]');gravityButton?.setAttribute('aria-pressed','false');if(gravityButton)gravityButton.textContent='✧ Gravity OFF';recordAetherHistory(before,'Chronoscope timeline layout');renderNodes();renderEdges();fitMesh();queueSave();say('Chronoscope arranged cards from oldest to newest. Undo restores the previous spatial arrangement.');
    }
    const computeStatus=q('[data-a-compute-status]');if(computeStatus){const opfs=!!navigator.storage?.getDirectory,worker=typeof Worker==='function',gpu=!!navigator.gpu;computeStatus.textContent=`Worker ${worker?'available':'unavailable'} · OPFS ${opfs?'available':'fallback to IndexedDB'} · WebGPU ${gpu?'exposed (not required)':'not exposed'}`;}
    let lastSoundLensResult=null;
    cleanup.push(addEvent(root,'click',async event=>{const t=event.target.closest('button');if(!t)return;
      if(t.matches('[data-a-dream-engine]')){aetherDreamEngine();return;}if(t.matches('[data-a-synthesize]')){aetherSynthesize();return;}if(t.matches('[data-a-chronoscope]')){aetherChronoscope();return;}if(t.matches('[data-a-undo]')){restoreAetherHistory('undo').catch(error=>say(error.message||'Undo failed.'));return;}
      if(t.matches('[data-a-redo]')){restoreAetherHistory('redo').catch(error=>say(error.message||'Redo failed.'));return;}
      if(t.matches('[data-a-persist]')){requestPersistentStorage();return;}
      if(t.matches('[data-a-task-toggle]')){const node=workspace.nodes.find(n=>n.id===t.dataset.aTaskToggle);if(node?.type==='task'){const undoEntry=captureAetherHistory('Change task status');node.done=!node.done;recordAetherHistory(undoEntry,'Change task status');renderNodes();selectNode(node.id);queueSave();say(node.done?'Task marked complete.':'Task reopened.');}return;}
      if(t.matches('[data-a-sound-lens]')){const dialog=q('[data-a-sound-dialog]');dialog.showModal();return;}
      if(t.matches('[data-a-sound-close]')){q('[data-a-sound-dialog]').close();return;}
      if(t.matches('[data-a-sound-analyze]')){const phrase=q('[data-a-sound-text]').value.trim(),result=q('[data-a-sound-result]');if(!phrase){result.textContent='Enter some text first.';return;}try{t.disabled=true;result.textContent='Loading the shared local word register…';const tools=await ensureCurioidWordData(),report=tools.analyzeText(phrase);lastSoundLensResult={phrase,fingerprint:{wordCount:report.tokenCount,availableTokenCount:report.availableTokenCount,syllableCount:report.syllableCount},inputCharacterCount:report.inputCharacterCount,analyzedCharacterCount:report.analyzedCharacterCount,truncated:report.truncated,truncationReasons:report.truncationReasons,limits:report.limits,words:report.wordEntries.map(item=>({...item})),sounds:{alliteration:report.alliteration.map(group=>[group.sound,group.words]),assonance:report.assonance.map(group=>[group.sound,group.words]),consonance:[]},lineProfiles:report.lineProfiles,unknownWords:report.unknownWords};q('[data-a-sound-insert]').disabled=false;result.textContent=`${report.tokenCount} analyzed words${report.availableTokenCount!==report.tokenCount?` of ${report.availableTokenCount} tokens in analyzed text`:''} · ${report.knownCount} pronunciation matches · ${report.syllableCount} syllables · ${report.alliteration.length} alliteration groups · ${report.assonance.length} assonance groups · ${report.endRhymes.length} end-rhyme groups${report.truncated?` · PARTIAL: ${report.truncationReasons.join(', ')} limit reached`:''}. No unmatched token is automatically treated as misspelled.`;}catch(error){result.textContent=error.message||'The local pronunciation register is unavailable.';}finally{t.disabled=false;}return;}
      if(t.matches('[data-a-sound-insert]')){if(!lastSoundLensResult)return;const analysis=lastSoundLensResult,phrase=String(analysis.phrase||'').slice(0,120);const summary=[`Source: CURIOID Shared Pronunciation Register`,`Words: ${analysis.fingerprint?.wordCount||0} · syllables: ${analysis.fingerprint?.syllableCount||0}`,``,`PHONETIC WORDS`,...(analysis.words||[]).slice(0,60).map(word=>`${word.word}: ${word.ipa||''} / ${Array.isArray(word.phones)?word.phones.join(' '):''} · ${word.stress||''}`),``,`LINE RHYTHM`,...(analysis.lineProfiles||[]).map((line,index)=>`${index+1}. ${line.syllables} syllables · ${line.stress||'no known stress pattern'}`),``,`END RHYMES`,...(analysis.endRhymes||[]).map(group=>group.words.join(' ↔ ')),``,`UNMATCHED TOKENS`,...(analysis.unknownWords||[]),``,`SOUND GROUPS`,...['alliteration','assonance','consonance'].flatMap(kind=>[(kind.toUpperCase()),...(analysis.sounds?.[kind]||[]).map(group=>`${group[0]}: ${group[1].join(', ')}`)])].join('\n');addNode({type:'note',title:`Sound study · ${phrase.slice(0,56)||'Untitled'}`,content:summary.slice(0,MAX_TEXT),tags:['echonoise','phonetics','sound-study']});persistWorkspace().then(()=>say('Phonetic analysis added as an Aether note.')).catch(error=>say(error.message));q('[data-a-sound-dialog]').close();return;}

      if(t.matches('[data-a-add-note]'))openNodeDialog('note');else if(t.matches('[data-a-add-link]'))openNodeDialog('link');else if(t.matches('[data-a-add-code]'))openNodeDialog('code');else if(t.matches('[data-a-add-file]'))q('[data-a-files]').click();else if(t.matches('[data-a-fit]'))fitSelection();else if(t.matches('[data-a-zoom-in]'))zoomAt(stage.clientWidth/2+stage.getBoundingClientRect().left,stage.clientHeight/2+stage.getBoundingClientRect().top,1.18);else if(t.matches('[data-a-zoom-out]'))zoomAt(stage.clientWidth/2+stage.getBoundingClientRect().left,stage.clientHeight/2+stage.getBoundingClientRect().top,.84);else if(t.matches('[data-a-connect-mode]')){panMode=false;const on=t.getAttribute('aria-pressed')!=='true';t.setAttribute('aria-pressed',String(on));if(on){connectSource=selectedId;if(!connectSource){t.setAttribute('aria-pressed','false');say('Select a node first, then choose Connect.');}else{root.classList.add('aether-connecting');q('[data-a-connect-hint]').hidden=false;}}else{connectSource=null;root.classList.remove('aether-connecting');q('[data-a-connect-hint]').hidden=true;}}else if(t.matches('[data-a-gravity]')){gravity=!gravity;t.setAttribute('aria-pressed',String(gravity));t.textContent=gravity?'✧ Gravity ON':'✧ Gravity OFF';queueGravity();}else if(t.matches('[data-a-inspector-toggle]'))setInspector(!inspector.classList.contains('is-open'));else if(t.matches('[data-a-close-inspector]'))setInspector(false);else if(t.matches('[data-a-cancel-connect]')){connectSource=null;root.classList.remove('aether-connecting');q('[data-a-connect-hint]').hidden=true;q('[data-a-connect-mode]').setAttribute('aria-pressed','false');}else if(t.matches('[data-a-node-connect]')){if(selectedId){startConnect(selectedId);q('[data-a-connect-mode]').setAttribute('aria-pressed','true');}}else if(t.matches('[data-a-node-open]')){if(selectedId)openNode(selectedId);}else if(t.matches('[data-a-relink-trigger]')){const node=workspace.nodes.find(item=>item.id===selectedId);if(node?.type==='file'&&!workspaceStorageReadOnly&&!workspaceConflict)q('[data-a-relink-file]').click();}else if(t.matches('[data-a-node-delete]')){if(selectedId)deleteNode(selectedId);}else if(t.matches('[data-a-delete-workspace]'))deleteWorkspace().catch(error=>say(error.message||'Could not delete this workspace.'));else if(t.matches('[data-a-export]'))exportReality().catch(e=>say(e.message));else if(t.matches('[data-a-share]'))openShare();else if(t.matches('[data-a-share-close]'))setDialogOpen(q('[data-a-share-dialog]'),false);else if(t.matches('[data-a-import-trigger]')){q('[data-a-share-dialog]').close();q('[data-a-import]').click();}else if(t.matches('[data-a-export-with-attachments]'))exportReality().catch(e=>say(e.message));
    }));
    cleanup.push(addEvent(root,'click',bindNodeActions));
    cleanup.push(addEvent(nodeLayer,'pointerdown',nodePointerDown));
    cleanup.push(addEvent(nodeLayer,'dblclick',event=>{const node=event.target.closest('.aether-node');if(node)openNode(node.dataset.nodeId);}));
    cleanup.push(addEvent(stage,'pointerdown',stageDown));
    cleanup.push(addEvent(root,'pointermove',pointerMove));cleanup.push(addEvent(root,'pointerup',pointerUp));cleanup.push(addEvent(root,'pointercancel',pointerUp));
    cleanup.push(addEvent(stage,'wheel',onWheel,{passive:false}));
    cleanup.push(addEvent(stage,'contextmenu',e=>e.preventDefault()));
    cleanup.push(addEvent(root,'keydown',e=>{const editing=e.target.matches('input,textarea,select,[contenteditable=true]');if(!editing&&(e.ctrlKey||e.metaKey)){const key=e.key.toLowerCase();if(key==='z'){e.preventDefault();restoreAetherHistory(e.shiftKey?'redo':'undo').catch(error=>say(error.message||'History restore failed.'));return;}if(key==='y'){e.preventDefault();restoreAetherHistory('redo').catch(error=>say(error.message||'History restore failed.'));return;}}if(e.code==='Space'&&!e.target.matches('input,textarea,select,button,[contenteditable=true]')){keys.space=true;root.classList.add('aether-pan-mode');e.preventDefault();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();q('[data-a-search]').focus();}}));
    cleanup.push(addEvent(root,'keyup',e=>{if(e.code==='Space'){keys.space=false;root.classList.remove('aether-pan-mode');}}));
    cleanup.push(addEvent(document,'visibilitychange',()=>{if(document.hidden)persistWorkspace().catch(()=>{});}));
    cleanup.push(addEvent(window,'resize',()=>{updateMiniMapViewport();scheduleViewportCulling();}));
    cleanup.push(addEvent(q('[data-a-node-form]'),'submit',importNodeForm));
    cleanup.push(addEvent(q('[data-a-dialog-close]'),'click',()=>q('[data-a-node-dialog]').close()));
    cleanup.push(addEvent(q('[data-a-new-type]'),'change',e=>q('[data-a-url-wrap]').hidden=!['link','api'].includes(e.target.value)));
    cleanup.push(addEvent(q('[data-a-files]'),'change',e=>{ingestFiles(e.target.files);e.target.value='';}));cleanup.push(addEvent(q('[data-a-relink-file]'),'change',e=>{const file=e.target.files?.[0];e.target.value='';if(file)relinkSelectedAttachment(file).catch(error=>say(error?.message||'Attachment reconnect failed.'));}));
    cleanup.push(addEvent(q('[data-a-import]'),'change',e=>{const f=e.target.files?.[0];e.target.value='';if(f)importReality(f).catch(err=>say(err.message));}));
    cleanup.push(addEvent(q('[data-a-search]'),'input',applySearch));
    cleanup.push(addEvent(q('[data-a-workspace-select]'),'change',e=>switchWorkspace(e.target.value).catch(err=>{e.target.value=currentId;say(err.message);})));
    cleanup.push(addEvent(q('[data-a-new-workspace]'),'click',()=>createWorkspace().catch(error=>say(error.message||'Could not create a new workspace.'))));
    cleanup.push(addEvent(root,'focusin',e=>{if(e.target.matches('[data-a-node-title],[data-a-node-content],[data-a-node-tags]'))nodeEditDraft={field:e.target,nodeId:selectedId,before:captureAetherHistory('Edit node details')};}));
    cleanup.push(addEvent(root,'focusout',e=>{if(!nodeEditDraft||e.target!==nodeEditDraft.field)return;const draft=nodeEditDraft;nodeEditDraft=null;const node=workspace.nodes.find(x=>x.id===draft.nodeId);if(node&&draft.before&&draft.before.data!==JSON.stringify(workspace))recordAetherHistory(draft.before,'Edit node details');}));
    cleanup.push(addEvent(q('[data-a-node-title]'),'change',e=>{const n=workspace.nodes.find(x=>x.id===selectedId);if(n){n.title=cleanText(e.target.value);q('[data-a-inspector-title]').textContent=n.title;renderNodes();selectNode(n.id);queueGravity();queueSave();}}));
    cleanup.push(addEvent(q('[data-a-node-content]'),'input',e=>{const n=workspace.nodes.find(x=>x.id===selectedId);if(n){n.content=cleanText(e.target.value);queueSave();queueGravity();}}));
    cleanup.push(addEvent(q('[data-a-node-tags]'),'change',e=>{const n=workspace.nodes.find(x=>x.id===selectedId);if(n){n.tags=e.target.value.split(',').map(s=>s.trim()).filter(Boolean).slice(0,12);queueGravity();queueSave();}}));
    cleanup.push(addEvent(q('[data-a-node-done]'),'change',e=>{const n=workspace.nodes.find(x=>x.id===selectedId);if(n?.type==='task'){const undoEntry=captureAetherHistory('Change task status');n.done=e.target.checked;recordAetherHistory(undoEntry,'Change task status');renderNodes();selectNode(n.id);queueSave();}}));
    cleanup.push(addEvent(q('[data-a-minimap]'),'click',e=>{const r=q('[data-a-minimap]').getBoundingClientRect();if(!r.width||!r.height)return;const x=clampA((e.clientX-r.left)/r.width*WORLD_W,0,WORLD_W),y=clampA((e.clientY-r.top)/r.height*WORLD_H,0,WORLD_H);tx=stage.clientWidth/2-x*zoom;ty=stage.clientHeight/2-y*zoom;applyView();queueSave();}));
    cleanup.push(addEvent(q('[data-a-share-dialog]'),'close',()=>{}));
    cleanup.push(addEvent(root,'dragover',e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();root.classList.add('aether-drop-active');}}));
    cleanup.push(addEvent(root,'dragleave',e=>{if(!root.contains(e.relatedTarget))root.classList.remove('aether-drop-active');}));
    cleanup.push(addEvent(root,'drop',e=>{root.classList.remove('aether-drop-active');const files=e.dataTransfer?.files;if(files?.length){e.preventDefault();const r=stage.getBoundingClientRect(),pos={x:(e.clientX-r.left-tx)/zoom,y:(e.clientY-r.top-ty)/zoom};ingestFiles(files,pos);}}));
    async function init(){aetherInitStage='load workspace index';await loadIndex();if(destroyed)return;aetherInitStage='restore shared workspace data';const shared=await importSharedHash();if(!shared){const loaded=workspaces.find(w=>w.id===currentId);if(loaded)workspace=safeJsonClone(loaded);}aetherInitStage='render workspace list';renderWorkspaceList();aetherInitStage='render workspace nodes';renderNodes();aetherInitStage='restore saved viewport';updateViewFromSaved();aetherInitStage='initialize local gravity index';initGravity();queueGravity();aetherInitStage='update storage estimate';await updateStorageEstimate();if(destroyed)return;if(shared){aetherInitStage='persist imported workspace';clearAetherHistory();await persistWorkspace();}aetherInitStage='update history controls';updateAetherHistoryButtons();aetherReady=true;aetherReadyResolve(true);if(!destroyed&&legacyWorkspaceMigrationCount)say(`Recovered ${legacyWorkspaceMigrationCount} legacy workspace${legacyWorkspaceMigrationCount===1?'':'s'} into IndexedDB. Original browser data remains unchanged.`);else if(!destroyed&&!workspace.nodes.length)say('Empty canvas ready. Add a thought, link or file.');}
    init().then(()=>{aetherReady=true;root.dataset.curioidAetherInitState='ready';delete root.dataset.curioidAetherInitError;aetherReadyResolve(true);}).catch(error=>{aetherReady=true;root.dataset.curioidAetherInitState='error';root.dataset.curioidAetherInitError=`${aetherInitStage}: ${String(error?.message||'Aether initialization failed')}`.slice(0,300);aetherReadyResolve(false);if(destroyed)return;workspaceStorageReadOnly=true;dbMode='RECOVERY REQUIRED';say(`Local vault unavailable: ${error.message}`);updateStorageLabels();renderNodes();fitMesh();});
    const unregisterAetherAdapter=CurioidKernel.registerAdapter({
      ownerExperienceId:'aether-os',name:'Aether Knowledge Mesh Adapter',version:'1.0.0',
      description:'Shares local knowledge workspaces as portable node-and-edge collections. Imports other worlds as contextual notes or restores a collection into a separate workspace without executing imported code.',
      artifactTypeVersion:'1.0.0',
      exportArtifactTypes:['aether/knowledge-collection'],
      artifactTypes:['aether/knowledge-collection','echonoise/lyric-study','echonoise/songbook','echonoise/session','nourish/collection','umbra/project','umbra/palette','echonoise/sound-palette','doors98/keys','aura/creative-output'],
      exportData(){if(!aetherReady||workspaceStorageReadOnly)throw new Error('Aether cannot export a workspace until its original local storage has been verified. Use the Browser Vault or raw browser-storage recovery copy instead.');const pack=portableState();return[{type:'aether/knowledge-collection',title:`Aether knowledge · ${workspace.name}`,data:pack,metadata:{nodes:workspace.nodes.length,edges:(workspace.edges||[]).length,workspace:workspace.name,attachmentsEmbedded:false}}];},
      async importArtifact(payload,meta){
        await aetherReadyPromise;if(!aetherReady||destroyed)throw new Error('Aether local vault is not ready yet. Reopen System Center and retry.');
        if(meta.type==='aether/knowledge-collection'){
          if(payload?.format!=='Aether Reality'||payload.version!==1||!Array.isArray(payload.workspace?.nodes))throw new Error('Unsupported Aether knowledge collection.');
          if(payload.workspace.nodes.length>MAX_NODES)throw new Error(`This collection exceeds the ${MAX_NODES}-node workspace limit.`);
          if(workspaces.length>=80)throw new Error('This installation has reached its 80-workspace limit. Delete or export an older workspace first.');
          const base=makeWorkspace(payload.workspace.name||meta.title||'Shared knowledge'),idMap=new Map(),ambiguousSourceIds=new Set();
          for(const raw of payload.workspace.nodes){const node=sanitizeImportedNode(raw);mapImportedSourceNodeId(raw?.id,node.id,idMap,ambiguousSourceIds);if(node.type==='file'&&node.asset){node.asset=null;node.content=(node.content+'\n[Shared workspace metadata only. Original local attachment was not included.]').slice(0,MAX_TEXT);}base.nodes.push(node);}
          base.edges=sanitizeImportedEdges(payload.workspace.edges,idMap);
          const previousWorkspace=workspace,previousWorkspaces=workspaces,previousCurrentId=currentId,previousZoom=zoom,previousTx=tx,previousTy=ty;
          workspaces=[...workspaces,base];workspace=base;currentId=base.id;
          try{clearTimeout(saveTimer);await persistWorkspace();}
          catch(error){clearTimeout(saveTimer);workspaces=previousWorkspaces;workspace=previousWorkspace;currentId=previousCurrentId;zoom=previousZoom;tx=previousTx;ty=previousTy;refreshWorkspaceSelect();renderNodes();updateViewFromSaved();throw error;}
          refreshWorkspaceSelect();zoom=1;tx=0;ty=0;renderNodes();fitMesh();queueGravity();return{message:`Imported ${base.nodes.length} nodes into a new Aether workspace. Local attachments were not transferred.`,count:base.nodes.length};
        }
        let notes=[];
        if(meta.type==='echonoise/lyric-study')notes=[{title:payload.title||meta.title||'Phonetic lyric study',content:`${payload.phrase||''}\n\n${JSON.stringify({metrics:payload.metrics||{},rhymeGroups:payload.rhymeGroups||[],fingerprint:payload.fingerprint||null,lines:payload.lines||[],sounds:payload.sounds||{}},null,2).slice(0,9000)}`,tags:['echonoise','phonetics','lyrics']}];
        else if(meta.type==='echonoise/sound-palette')notes=[{title:`Sound palette · ${payload.phrase||meta.title||'Untitled'}`.slice(0,100),content:`Derived from Echonoise Studio phonetics.\nSeed: ${payload.seed||' - '}\n\n${(payload.swatches||[]).map(item=>`${item.role}: ${item.hex} (${item.sound})`).join('\n')}`,tags:['echonoise','phonetics','color-palette']}];
        else if(meta.type==='echonoise/songbook'||meta.type==='echonoise/session')notes=(payload.songs||[payload.session].filter(Boolean)).slice(0,30).map(song=>({title:song.name||'Echonoise Studio session',content:`${song.lyrics||''}\n\nSession structure: ${JSON.stringify({bpm:song.bpm,key:song.key,scale:song.scale,pattern:song.pattern}).slice(0,5000)}`,tags:['echonoise','music']}));
        else if(meta.type==='nourish/collection')notes=Object.values(payload.state?.items||{}).slice(0,30).map(item=>({title:item.name||'Food Foundry item',content:`${item.summary||''}\n\n${item.method||''}`,tags:['nourish','food']}));
        else if(meta.type==='umbra/palette')notes=[{title:meta.title||'UMBRA palette',content:`Colors: ${(payload.colors||[]).join(', ')}`,tags:['umbra','color','palette']}];
        else if(meta.type==='doors98/keys')notes=(payload.files||[]).slice(0,30).map(file=>({title:file.name||'Doors98 OS Key',content:String(file.content||'').slice(0,5000),tags:['doors98','key']}));
        else if(meta.type==='aura/creative-output')notes=[{title:meta.title||'Aura creative output',content:JSON.stringify({report:payload.report,palettes:payload.palettes,personas:payload.personas},null,2).slice(0,8000),tags:['aura','creative-output']}];
        else if(meta.type==='umbra/project')notes=[{title:meta.title||'UMBRA project reference',content:`UMBRA project metadata only: ${JSON.stringify({doc:payload.doc,adjustments:payload.adjustments,layers:(payload.layers||[]).map(layer=>({name:layer.name,visible:layer.visible,opacity:layer.opacity}))}).slice(0,5000)}`,tags:['umbra','image-project']}];
        notes=notes.filter(note=>String(note.content||'').trim()).slice(0,30);if(!notes.length)throw new Error('This artifact contains no readable knowledge content.');
        if(workspace.nodes.length+notes.length>MAX_NODES)throw new Error(`This import needs ${notes.length} notes, but the current workspace has room for only ${Math.max(0,MAX_NODES-workspace.nodes.length)} more.`);
        const previousWorkspace=safeJsonClone(workspace),previousWorkspaces=safeJsonClone(workspaces),created=[];
        try{
          for(const note of notes){const node=addNode({type:'note',title:note.title,content:String(note.content).slice(0,MAX_TEXT),tags:note.tags});if(!node)throw new Error('A contextual note could not be added.');created.push(node);}
          clearTimeout(saveTimer);await persistWorkspace();
        }catch(error){clearTimeout(saveTimer);workspace=previousWorkspace;workspaces=previousWorkspaces;currentId=workspace.id;refreshWorkspaceSelect();renderNodes();updateViewFromSaved();throw error;}
        return{message:`Added ${created.length} contextual note${created.length===1?'':'s'} to ${workspace.name}.`,count:created.length};
      }
    });
    return()=>{unregisterAetherAdapter();destroyed=true;clearTimeout(saveTimer);clearTimeout(gravityTimer);if(minimapFrame)cancelAnimationFrame(minimapFrame);if(edgeFrame)cancelAnimationFrame(edgeFrame);if(viewportFrame)cancelAnimationFrame(viewportFrame);persistWorkspace().catch(()=>{});aetherFullscreen.destroy();gravityWorker?.terminate();if(gravityBlobUrl)URL.revokeObjectURL(gravityBlobUrl);cleanup.forEach(fn=>fn());};
  }

  const registry = window.CurioidOperatingSystemBinders || (window.CurioidOperatingSystemBinders = Object.create(null));
  if (registry['aether-os']) throw new Error('The Aether binder was already registered by another script.');
  registry['aether-os'] = bindAether;
  window.dispatchEvent(new CustomEvent('curioid:os-binder-module-ready', { detail: { id: 'aether-os' } }));
})();
