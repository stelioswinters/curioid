(() => {
 'use strict';
 const base='/curioid/';
 const binderIntegrity='__AETHER_BINDER_SRI__';
 const wordIntegrity='__AETHER_WORD_SRI__';
 const host=document.querySelector('[data-aether-host]');
 if(!host)return;
 const mount=host.querySelector('[data-aether-mount]');
 const status=host.querySelector('[data-aether-host-status]');
 let cleanup=null,disposed=false,wordPromise=null;

 function showError(error){
  if(disposed||!host.isConnected)return;
  host.dataset.aetherReady='false';
  host.setAttribute('aria-busy','false');
  if(status){
   status.hidden=false;
   status.dataset.tone='bad';
   status.textContent='Aether could not open safely. Existing workspace records and attachments were left untouched. '+String(error&&error.message?error.message:error||'Unknown startup error').slice(0,260);
  }
 }

 function bindOsFullscreen(shell,button,onError){
  let alive=true,fallback=false;
  const apply=()=>{
   if(!alive||!shell)return;
   const active=document.fullscreenElement===shell||fallback;
   shell.classList.toggle('aether-standalone-fullscreen',active);
   document.documentElement.classList.toggle('curioid-os-fullscreen-page-lock',fallback);
   document.body.classList.toggle('curioid-os-fullscreen-page-lock',fallback);
   if(active)shell.style.setProperty('--aether-fullscreen-height',Math.max(240,window.innerHeight||600)+'px');
   else shell.style.removeProperty('--aether-fullscreen-height');
   if(button){
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',active?'Exit fullscreen':'Enter fullscreen');
    button.title=active?'Exit fullscreen':'Enter fullscreen';
   }
  };
  const leaveFallback=()=>{fallback=false;apply();};
  const toggle=async()=>{
   if(!alive)return;
   try{
    if(document.fullscreenElement===shell)await document.exitFullscreen();
    else if(fallback)leaveFallback();
    else if(typeof shell.requestFullscreen==='function')await shell.requestFullscreen();
    else throw new Error('Fullscreen API is not available in this browser.');
    apply();
   }catch(error){
    fallback=true;apply();
    if(typeof onError==='function')onError('Using the browser-safe full-window layout.');
   }
  };
  const onKey=event=>{
   if((event.ctrlKey||event.metaKey)&&event.altKey&&String(event.key).toLowerCase()==='f'){event.preventDefault();void toggle();}
   else if(event.key==='Escape'&&fallback)leaveFallback();
  };
  if(button)button.addEventListener('click',toggle);
  document.addEventListener('fullscreenchange',apply);
  window.addEventListener('resize',apply);
  window.addEventListener('keydown',onKey,true);
  apply();
  return {destroy(){
   if(!alive)return;
   alive=false;
   if(button)button.removeEventListener('click',toggle);
   document.removeEventListener('fullscreenchange',apply);
   window.removeEventListener('resize',apply);
   window.removeEventListener('keydown',onKey,true);
   fallback=false;
   shell.classList.remove('aether-standalone-fullscreen');
   document.documentElement.classList.remove('curioid-os-fullscreen-page-lock');
   document.body.classList.remove('curioid-os-fullscreen-page-lock');
   shell.style.removeProperty('--aether-fullscreen-height');
  }};
 }

 function ensureCurioidWordData(){
  if(window.CURIOID_WORD_INTELLIGENCE)return Promise.resolve(window.CURIOID_WORD_INTELLIGENCE);
  if(window.CURIOID_WORD_DATA_READY)return Promise.resolve(window.CURIOID_WORD_DATA_READY).then(()=>{
   if(!window.CURIOID_WORD_INTELLIGENCE)throw new Error('The shared pronunciation register did not initialize.');
   return window.CURIOID_WORD_INTELLIGENCE;
  });
  if(wordPromise)return wordPromise;
  wordPromise=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=base+'apps/audio/vocal-lexicon.js';
   script.integrity=wordIntegrity;
   script.crossOrigin='anonymous';
   script.referrerPolicy='strict-origin-when-cross-origin';
   script.async=true;
   script.dataset.curioidAetherWordService='true';
   script.addEventListener('load',resolve,{once:true});
   script.addEventListener('error',()=>reject(new Error('The shared local pronunciation service could not be loaded.')),{once:true});
   document.head.appendChild(script);
  }).then(()=>{
   if(!window.CURIOID_WORD_DATA_READY)throw new Error('The shared pronunciation data service did not initialize.');
   return window.CURIOID_WORD_DATA_READY;
  }).then(()=>{
   if(!window.CURIOID_WORD_INTELLIGENCE)throw new Error('The shared pronunciation tools were not exposed.');
   return window.CURIOID_WORD_INTELLIGENCE;
  }).catch(error=>{wordPromise=null;throw error;});
  return wordPromise;
 }

 function registerLocalAetherAdapter(definition){
  if(!definition||definition.ownerExperienceId!=='aether-os')throw new Error('The Aether route can register only its own knowledge adapter.');
  if(window.CurioidAetherLocalAdapter&&window.CurioidAetherLocalAdapter!==definition)throw new Error('Another Aether adapter is already active in this page.');
  window.CurioidAetherLocalAdapter=definition;
  window.dispatchEvent(new CustomEvent('curioid:aether-adapter-registered',{
   detail:{
    ownerExperienceId:'aether-os',
    artifactTypes:Array.isArray(definition.artifactTypes)?definition.artifactTypes.slice():[],
    exportArtifactTypes:Array.isArray(definition.exportArtifactTypes)?definition.exportArtifactTypes.slice():[],
    scope:'standalone-local'
   }
  }));
  let active=true;
  return ()=>{
   if(!active)return;
   active=false;
   if(window.CurioidAetherLocalAdapter===definition)delete window.CurioidAetherLocalAdapter;
   window.dispatchEvent(new CustomEvent('curioid:aether-adapter-unregistered',{detail:{ownerExperienceId:'aether-os',scope:'standalone-local'}}));
  };
 }

 const sharedHelpers=Object.freeze({bindOsFullscreen,ensureCurioidWordData});
 const oldHelpers=window.CurioidOperatingSystemShared;
 if(!oldHelpers)Object.defineProperty(window,'CurioidOperatingSystemShared',{configurable:true,enumerable:false,value:sharedHelpers});
 else if(typeof oldHelpers.bindOsFullscreen!=='function'||typeof oldHelpers.ensureCurioidWordData!=='function')throw new Error('The shared operating-system helper contract is already owned by another runtime.');

 if(!window.CurioidKernel)Object.defineProperty(window,'CurioidKernel',{configurable:true,enumerable:false,value:Object.freeze({registerAdapter:registerLocalAetherAdapter})});
 else if(typeof window.CurioidKernel.registerAdapter!=='function')throw new Error('The CURIOID Kernel adapter service is unavailable.');

 if(!window.curioidClipboard)Object.defineProperty(window,'curioidClipboard',{configurable:true,enumerable:false,value:Object.freeze({
  async writeText(value){
   const text=String(value==null?'':value);
   if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function'){await navigator.clipboard.writeText(text);return true;}
   const field=document.createElement('textarea');
   field.value=text;field.setAttribute('readonly','');field.style.position='fixed';field.style.opacity='0';
   document.body.appendChild(field);field.select();
   let copied=false;
   try{copied=document.execCommand('copy');}finally{field.remove();}
   if(!copied)throw new Error('The clipboard is unavailable in this browser.');
   return true;
  }
 })});

 if(typeof window.curioidReadStorageRevision!=='function')window.curioidReadStorageRevision=function(record,label){
  const value=record&&typeof record==='object'&&!Array.isArray(record)?record.revision:record;
  if(value===undefined)return 0;
  if(!Number.isSafeInteger(value)||value<0)throw new Error(String(label||'Stored record')+' has an invalid storage revision. The original data was left untouched; export a recovery copy before replacing it.');
  return value;
 };
 if(typeof window.curioidNextStorageRevision!=='function')window.curioidNextStorageRevision=function(record,label){
  const current=window.curioidReadStorageRevision(record,label);
  if(current>=Number.MAX_SAFE_INTEGER)throw new Error(String(label||'Stored record')+' has reached its safe revision limit. Export a recovery copy before making further changes.');
  return current+1;
 };
 if(typeof window.downloadBlob!=='function')window.downloadBlob=function(blob,filename){
  if(!(blob instanceof Blob))return Promise.resolve(false);
  const safeName=String(filename||'aether-export.bin').replace(/[\\/:*?"<>|]+/g,'-').slice(0,180)||'aether-export.bin';
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=safeName;link.rel='noopener';
  document.body.appendChild(link);link.click();link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),2000);
  return Promise.resolve(true);
 };

 const loadBinder=()=>new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=base+'generated/aether-binder.js';
  script.integrity=binderIntegrity;
  script.crossOrigin='anonymous';
  script.referrerPolicy='strict-origin-when-cross-origin';
  script.async=true;
  script.dataset.curioidAetherBinder='true';
  script.addEventListener('load',resolve,{once:true});
  script.addEventListener('error',()=>reject(new Error('The original Aether workspace module could not be loaded or failed its integrity check.')),{once:true});
  document.head.appendChild(script);
 });

 async function start(){
  try{
   if(!window.CurioidAetherMarkup)throw new Error('The Aether workspace layout is missing.');
   if(!window.CURIOID_PROJECT_ASSET_BASE_URL)window.CURIOID_PROJECT_ASSET_BASE_URL=base;
   mount.innerHTML=window.CurioidAetherMarkup;
   const root=mount.querySelector('[data-aether]');
   if(!root)throw new Error('The Aether workspace root could not be created.');
   root.dataset.curioidExperience='aether-os';
   if(typeof window.CurioidOperatingSystemBinders?.['aether-os']!=='function')await loadBinder();
   const binder=window.CurioidOperatingSystemBinders?.['aether-os'];
   if(typeof binder!=='function')throw new Error('The Aether binder did not register its standalone workspace.');
   cleanup=binder(root,{});
   await new Promise((resolve,reject)=>{
    let settled=false;
    const finish=error=>{
     if(settled)return;
     settled=true;observer.disconnect();window.clearTimeout(timeout);
     if(error)reject(error);else resolve();
    };
    const inspect=()=>{
     const state=root.dataset.curioidAetherInitState;
     if(state==='ready')finish();
     else if(state==='error')finish(new Error(root.dataset.curioidAetherInitError||'Aether entered read-only recovery mode.'));
    };
    const observer=new MutationObserver(inspect);
    observer.observe(root,{attributes:true,attributeFilter:['data-curioid-aether-init-state','data-curioid-aether-init-error']});
    const timeout=window.setTimeout(()=>finish(new Error('Aether did not finish its local vault recovery check.')),30000);
    inspect();
   });
   if(disposed)return;
   host.dataset.aetherReady='true';host.setAttribute('aria-busy','false');
   if(status)status.hidden=true;
   window.dispatchEvent(new CustomEvent('curioid:aether-ready',{detail:{ownerExperienceId:'aether-os'}}));
  }catch(error){showError(error);}
 }

 window.addEventListener('pagehide',()=>{
  disposed=true;
  try{cleanup&&cleanup();}catch(_){}
 },{once:true});
 void start();
})();
