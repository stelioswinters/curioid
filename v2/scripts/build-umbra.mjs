import { createHash } from 'node:crypto';
import { build } from 'vite';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import postcss from 'postcss';

const projectRoot=process.cwd();
const repositoryRoot=path.resolve(projectRoot,'..');
const sourceScript=path.join(repositoryRoot,'runtime/projects/os/projects-os-umbra.js');
const sourceStyles=path.join(repositoryRoot,'runtime/projects/projects-styles.css');
const publicGenerated=path.join(projectRoot,'public/generated');
const integrityModule=path.join(projectRoot,'src/lib/generated/umbra-integrity.ts');

let runtime=await readFile(sourceScript,'utf8');
const originalRuntimeBytes=Buffer.byteLength(runtime);

function replaceExactly(input,search,replacement,label){
  const count=input.split(search).length-1;
  if(count!==1)throw new Error(`UMBRA build expected one ${label} marker, found ${count}.`);
  return input.replace(search,replacement);
}

runtime=replaceExactly(
  runtime,
  '  const window = globalThis.window;',
  `  const window = globalThis.window;
  const bridge = window.CurioidUmbraV2Bridge;
  if (!bridge) throw new Error('UMBRA 2.0 storage and lifecycle bridge is not ready.');
  const CurioidKernel = bridge.kernel;
  const kernelSaveAdapterSafetyBackup = bridge.saveAdapterSafetyBackup;`,
  '2.0 compatibility bridge',
);
runtime=replaceExactly(
  runtime,
  "    const umbraAppSDK=window.CurioidAppSDK.forExperience('umbra-os');",
  '    const umbraAppSDK=bridge.createAppSDK();',
  'app SDK bridge',
);
runtime=runtime.replaceAll('localStorage.getItem(', 'bridge.preferences.getItem(');
runtime=runtime.replaceAll('localStorage.setItem(', 'bridge.preferences.setItem(');
if(runtime.includes('localStorage.'))throw new Error('UMBRA runtime still contains a direct localStorage access after migration.');

runtime=replaceExactly(
  runtime,
  '    let umbraStorePresent=false,umbraStoreRevision=0,umbraEditEpoch=0,umbraSaveQueue=Promise.resolve();',
  '    let umbraStorePresent=false,umbraStoreRevision=0,umbraStoreUpdatedAt=null,umbraEditEpoch=0,umbraSaveQueue=Promise.resolve();',
  'owner storage revision state',
);
runtime=runtime.replace(',dbPromise=null,adjustmentCheckpointed=', ',adjustmentCheckpointed=');
const persistenceStart=runtime.indexOf('    function openDb(){');
const persistenceEnd=runtime.indexOf('    function handleAction(act){',persistenceStart);
if(persistenceStart<0||persistenceEnd<0)throw new Error('Could not isolate the legacy IndexedDB persistence adapter for replacement.');

const persistence=`    const reportSaveState=(state,extra={})=>{
      if(!disposed){const status=q('[data-u-save-status]');if(status)status.textContent=state;}
      window.dispatchEvent(new CustomEvent('curioid:umbra-save-state',{detail:{state,...extra}}));
    };
    const queueAutosave=()=>{
      if(disposed)return;
      clearTimeout(autosaveTimer);
      autosaveTimer=window.setTimeout(()=>{
        autosaveTimer=0;
        if(disposed||!dirty)return;
        reportSaveState('SAVING');
        void saveAuto().catch(error=>{
          if(disposed)return;
          const message=String(error?.message||error).slice(0,240);
          note(message);
          reportSaveState('SAVE UNAVAILABLE',{message});
        });
      },1500);
    };
    async function performAutoSave(requireDurable=false){
      const fail=(message,error)=>{
        if(!disposed){
          const status=q('[data-u-save-status]');
          if(status)status.textContent=umbraRecoveryBlocked?'RECOVERY / CONFLICT':'SAVE UNAVAILABLE';
        }
        if(requireDurable)throw new Error(message+(error?.message?' ('+error.message+')':''));
        return false;
      };
      try{
        if(umbraRecoveryPromise&&!umbraRecoveryReady){
          await Promise.race([
            umbraRecoveryPromise,
            new Promise((_,reject)=>window.setTimeout(()=>reject(new Error('UMBRA recovery did not finish within 12 seconds. The current edit was not written.')),12000)),
          ]);
        }
        if(disposed)return fail('UMBRA closed before the document could be saved.');
        if(!umbraRecoveryReady)return fail('UMBRA has not finished checking its saved document. No changes were written.');
        if(umbraRecoveryBlocked)return fail('Automatic recovery is locked because another tab changed the saved document. Export the current document before continuing.');
        const editEpoch=umbraEditEpoch,expectedRevision=umbraStoreRevision,expectedUpdatedAt=umbraStoreUpdatedAt;
        const payload=serialize();
        const bytes=payload.layers.reduce((n,l)=>n+(l.canvas?.length||0)+(l.mask?.length||0),0);
        if(bytes>48000000){
          if(!disposed){const status=q('[data-u-save-status]');if(status)status.textContent='EXPORT TO SAVE';}
          return fail('This document is too large for automatic local recovery. Export an editable .umbra copy.');
        }
        if(!Number.isSafeInteger(expectedRevision)||expectedRevision>=Number.MAX_SAFE_INTEGER)return fail('The UMBRA recovery revision is exhausted. Export an editable .umbra copy before continuing.');
        const nextRevision=expectedRevision+1;
        const saved=await bridge.documentStore.compareAndSwap(expectedUpdatedAt,{...payload,storeRevision:nextRevision});
        if(!saved)throw new Error('The saved UMBRA document changed in another tab or session. This copy is now read-only to protect the newer work. Export it and reload UMBRA before continuing.');
        if(disposed)return fail('UMBRA closed before the document could be saved.');
        umbraStorePresent=true;
        umbraStoreRevision=nextRevision;
        umbraStoreUpdatedAt=saved.updatedAt;
        if(editEpoch===umbraEditEpoch){
          dirty=false;updateTitle();
          reportSaveState('AUTOSAVED',{revision:nextRevision,updatedAt:saved.updatedAt});
        }else{
          dirty=true;updateTitle();
          reportSaveState('CHANGES PENDING',{revision:nextRevision,updatedAt:saved.updatedAt});
          queueAutosave();
        }
        return true;
      }catch(error){
        const message=String(error?.message||error);
        if(/changed in another tab|newer document|revision conflict|compare-and-swap/i.test(message))umbraRecoveryBlocked=true;
        if(!disposed){
          note(message.slice(0,240));
          updateTitle();
          reportSaveState(umbraRecoveryBlocked?'CONFLICT / RELOAD':'SAVE UNAVAILABLE',{message});
        }
        if(requireDurable)throw new Error('The document could not be saved to CURIOID 2.0 storage. '+message);
        return false;
      }
    }
    function saveAuto(requireDurable=false){
      const task=umbraSaveQueue.catch(()=>{}).then(()=>performAutoSave(requireDurable));
      umbraSaveQueue=task.then(()=>undefined,()=>undefined);
      return task;
    }
    async function recoverAuto(){
      const lockRecovery=message=>{
        umbraRecoveryBlocked=true;umbraRecoveryReady=true;
        if(!disposed){const status=q('[data-u-save-status]');if(status)status.textContent='RECOVERY LOCKED';note(message);}
      };
      try{
        const stored=await bridge.documentStore.read();
        if(disposed)return;
        umbraStorePresent=Boolean(stored);
        umbraStoreUpdatedAt=stored?.updatedAt??null;
        const data=stored?.payload??null;
        if(!umbraStorePresent){umbraStoreRevision=0;umbraRecoveryReady=true;return;}
        if(!data||data.app!=='UMBRA_STUDIO'||data.version!==1||!data.doc||!Number.isFinite(Number(data.doc.width))||!Number.isFinite(Number(data.doc.height))||!Array.isArray(data.layers)||data.layers.length>MAX_LAYERS){
          lockRecovery('The saved UMBRA document is malformed or unsupported. It was left untouched. Export the current canvas before replacing browser storage.');return;
        }
        const revision=data.storeRevision===undefined?0:data.storeRevision;
        if(!Number.isSafeInteger(revision)||revision<0){lockRecovery('The saved UMBRA revision is invalid. The original recovery record was left untouched.');return;}
        umbraStoreRevision=revision;
        if(userTouched){lockRecovery('UMBRA was edited before its previous session finished loading. The stored document was not replaced. Export this canvas and reload to recover the latest saved version.');return;}
        await restoreData(data);
        if(disposed)return;
        dirty=false;updateTitle();note('Recovered your last local session from CURIOID 2.0 storage.');
        umbraRecoveryReady=true;
      }catch(error){
        if(!disposed)lockRecovery('Could not safely inspect the previous UMBRA session ('+String(error?.message||error).slice(0,140)+'). The saved document was not overwritten.');
      }
    }
`;
runtime=runtime.slice(0,persistenceStart)+persistence+runtime.slice(persistenceEnd);
runtime=replaceExactly(
  runtime,
  '    function download(blob,name){downloadBlob(blob,name);}',
  `    function download(blob,name){
      if(!(blob instanceof Blob))throw new TypeError('UMBRA export requires a local Blob.');
      const safeName=String(name||'umbra-export').slice(0,120)||'umbra-export';
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download=safeName;link.rel='noopener';
      document.body.append(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),2000);
    }`,
  'local browser project download adapter',
);

const cleanupMarker='    return()=>{umbraAppSDK.dispose();unregisterUmbraAdapter();uaDispose();disposed=true;';
if(!runtime.includes(cleanupMarker))throw new Error('UMBRA cleanup hook marker was not found.');
runtime=runtime.replace(cleanupMarker,`    bridge.attachLifecycle({
      async pause(){clearTimeout(autosaveTimer);if(dirty)await saveAuto(true);uaPause();},
      resume(){updateClock();if(dirty)queueAutosave();},
      async save(){if(dirty)await saveAuto(true);await umbraSaveQueue;},
    });
    return()=>{bridge.detachLifecycle();umbraAppSDK.dispose();unregisterUmbraAdapter();uaDispose();disposed=true;`);
if(runtime.includes("indexedDB.open('curioid-umbra-studio-v1'")||runtime.includes("transaction('documents'"))throw new Error('The generated UMBRA 2.0 runtime still opens the legacy document database.');
if(runtime.includes('CurioidAppSDK.forExperience'))throw new Error('The generated UMBRA runtime still requests the legacy app SDK.');

const cssText=await readFile(sourceStyles,'utf8');
const root=postcss.parse(cssText,{from:sourceStyles});
const allKeyframes=new Map();
root.walkAtRules(/keyframes$/i,rule=>allKeyframes.set(rule.params.trim(),rule));
const referencedKeyframes=new Set();

function splitSelectorList(value){
  const parts=[];
  let start=0,depth=0,brackets=0,quote='',escaped=false;
  for(let index=0;index<value.length;index++){
    const character=value[index];
    if(escaped){escaped=false;continue;}
    if(character==='\\'){escaped=true;continue;}
    if(quote){if(character===quote)quote='';continue;}
    if(character==='"'||character==="'"){quote=character;continue;}
    if(character==='(')depth++;
    else if(character===')')depth=Math.max(0,depth-1);
    else if(character==='[')brackets++;
    else if(character===']')brackets=Math.max(0,brackets-1);
    else if(character===','&&depth===0&&brackets===0){
      parts.push(value.slice(start,index).trim());
      start=index+1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}

function isolateNestedAppGroups(selector){
  let output='';
  for(let index=0;index<selector.length;){
    const pseudo=selector.startsWith(':where(',index)?':where(':selector.startsWith(':is(',index)?':is(':null;
    if(!pseudo){output+=selector[index++];continue;}
    const open=index+pseudo.length-1;
    let depth=1,quote='',escaped=false,close=open+1;
    for(;close<selector.length&&depth>0;close++){
      const character=selector[close];
      if(escaped){escaped=false;continue;}
      if(character==='\\'){escaped=true;continue;}
      if(quote){if(character===quote)quote='';continue;}
      if(character==='"'||character==="'"){quote=character;continue;}
      if(character==='(')depth++;
      else if(character===')')depth--;
    }
    if(depth!==0){output+=selector.slice(index);break;}
    const inner=selector.slice(open+1,close-1);
    const groups=splitSelectorList(inner);
    const appScoped=groups.filter(group=>/\.umbra(?:-[a-z0-9_-]+)?/i.test(group));
    const narrowed=appScoped.length>0&&appScoped.length<groups.length
      ?appScoped.map(isolateNestedAppGroups).join(', ')
      :inner;
    output+=pseudo+narrowed+')';
    index=close;
  }
  return output;
}

root.walkRules(rule=>{
  if(!rule.selector.includes('.umbra'))return;
  rule.walkDecls(/^animation(?:-name)?$/i,decl=>{
    for(const [name] of allKeyframes){
      const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      if(new RegExp(`(^|[^\\w-])${escaped}([^\\w-]|$)`).test(decl.value))referencedKeyframes.add(name);
    }
  });
});
function filteredClone(node){
  if(node.type==='rule'){
    // Shared selectors can group UMBRA with another app. Retain only the
    // UMBRA branches, otherwise a "lazy" editor silently imports other app UI.
    const selectors=node.selectors
      .map(isolateNestedAppGroups)
      .filter(selector=>selector.includes('.umbra'));
    if(!selectors.length)return null;
    const clone=node.clone();
    clone.selector=selectors.join(', ');
    return clone;
  }
  if(node.type!=='atrule'||!node.nodes)return null;
  if(/keyframes$/i.test(node.name))return referencedKeyframes.has(node.params.trim())?node.clone():null;
  const children=node.nodes.map(filteredClone).filter(Boolean);
  if(!children.length)return null;
  const clone=node.clone();
  clone.removeAll();
  for(const child of children)clone.append(child);
  return clone;
}
const extracted=postcss.root();
for(const node of root.nodes){
  const clone=filteredClone(node);
  if(clone)extracted.append(clone);
}
extracted.prepend(postcss.parse(`:root{
  --curioid-ui-ink:#0b1018;
  --curioid-ui-surface:#121a25;
  --curioid-ui-surface-raised:#192433;
  --curioid-ui-surface-high:#202d3d;
  --curioid-ui-line:rgba(177,196,215,.18);
  --curioid-ui-line-strong:rgba(177,196,215,.32);
  --curioid-ui-copy:#e9eef4;
  --curioid-ui-muted:#9ba9b9;
  --curioid-ui-accent:var(--acid,#d6ff69);
  --curioid-ui-cyan:var(--eno-cyan,var(--a-cyan,#8ddce8));
  --curioid-ui-radius:12px;
  --curioid-ui-shadow:0 12px 30px rgba(0,0,0,.2);
  --curioid-control-accent:#d8ff4f;
}`));
extracted.append(postcss.parse(`
html.curioid-os-fullscreen-page-lock,body.curioid-os-fullscreen-page-lock{overflow:hidden!important;overscroll-behavior:none!important}
.umbra-os.curioid-os-fullscreen-fallback{position:fixed!important;inset:0!important;z-index:2147482000!important;width:100vw!important;height:var(--curioid-fullscreen-height,100dvh)!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;border:0!important;border-radius:0!important;box-sizing:border-box!important;overflow:hidden!important;overscroll-behavior:contain!important;transform:none!important}
`));
const extractedCss=extracted.toString();
const umbraRuleCount=(()=>{let count=0;extracted.walkRules(rule=>{if(rule.selector.includes('.umbra'))count++;});return count;})();
if(umbraRuleCount<250)throw new Error(`UMBRA style extraction found only ${umbraRuleCount} editor rules.`);
if(Buffer.byteLength(extractedCss)>120000)throw new Error('The isolated UMBRA stylesheet exceeded its 120 KB budget.');

await mkdir(publicGenerated,{recursive:true});
await mkdir(path.dirname(integrityModule),{recursive:true});
const runtimePath=path.join(publicGenerated,'umbra-runtime.js');
const cssPath=path.join(publicGenerated,'umbra-studio.css');
await writeFile(runtimePath,runtime);
await writeFile(cssPath,extractedCss);
const runtimeIntegrity=`sha384-${createHash('sha384').update(runtime).digest('base64')}`;
const stylesIntegrity=`sha384-${createHash('sha384').update(extractedCss).digest('base64')}`;
await writeFile(integrityModule,`/** Generated by scripts/build-umbra.mjs. Do not edit by hand. */\nexport const UMBRA_RUNTIME_INTEGRITY = ${JSON.stringify(runtimeIntegrity)} as const;\nexport const UMBRA_STYLES_INTEGRITY = ${JSON.stringify(stylesIntegrity)} as const;\n`);

await build({
  configFile:false,
  root:projectRoot,
  base:'/curioid/',
  publicDir:false,
  logLevel:'info',
  build:{
    outDir:publicGenerated,
    emptyOutDir:false,
    target:'es2022',
    minify:false,
    sourcemap:false,
    rollupOptions:{
      input:path.resolve(projectRoot,'src/scripts/umbra-page.ts'),
      output:{
        entryFileNames:'umbra-page.js',
        chunkFileNames:'chunks/[name]-[hash].js',
        assetFileNames:'assets/[name]-[hash][extname]',
      },
    },
  },
});
const entryPath=path.join(publicGenerated,'umbra-page.js');
const entryStat=await stat(entryPath);
if(entryStat.size<1000)throw new Error('The UMBRA route entry bundle is unexpectedly small.');
console.log('UMBRA 2.0 lazy runtime prepared:',JSON.stringify({
  originalRuntimeBytes,
  generatedRuntimeBytes:Buffer.byteLength(runtime),
  runtimeIntegrity,
  stylesIntegrity,
  entryBundleBytes:entryStat.size,
  isolatedStylesheetBytes:Buffer.byteLength(extractedCss),
  editorStyleRules:umbraRuleCount,
  retainedKeyframes:referencedKeyframes.size,
  legacyIndexedDbAccess:'removed from generated runtime',
  preferenceAccess:'routed through app-owned 2.0 storage bridge',
},null,2));

