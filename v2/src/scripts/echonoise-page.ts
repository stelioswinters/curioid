import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createEchonoiseModule, ECHONoise_MANIFEST } from '../experiences/echonoise';

const root=document.querySelector<HTMLElement>('[data-experience-root]');
if(root){
  const host=new ExperienceHost();
  const storage=createAppStorage({
    appId:ECHONoise_MANIFEST.storage.owner,
    namespace:ECHONoise_MANIFEST.storage.namespace,
    schemaVersion:ECHONoise_MANIFEST.storage.schemaVersion,
    ...(ECHONoise_MANIFEST.storage.legacySources?{legacySources:ECHONoise_MANIFEST.storage.legacySources}:{}),
  },new IndexedDbRecordStorageDriver());
  void host.mount(ECHONoise_MANIFEST,root,createEchonoiseModule(storage),'standalone',href=>window.location.assign(href)).then(session=>{
    let closing=false;
    const onVisibilityChange=()=>{if(document.hidden)void session.pause();else void session.resume();};
    const close=async()=>{if(closing)return;closing=true;document.removeEventListener('visibilitychange',onVisibilityChange);try{await session.save();}finally{await session.dispose();}};
    const onPageHide=()=>{void close().catch(error=>console.error('[CURIOID] Echonoise final save failed:',error));};
    document.addEventListener('visibilitychange',onVisibilityChange);
    window.addEventListener('pagehide',onPageHide,{once:true});
  }).catch(error=>{
    root.dataset.state='failed';
    const status=root.querySelector<HTMLElement>('[data-echo-host-status]');
    if(status){status.dataset.tone='bad';status.textContent='ECHONOISE COULD NOT OPEN SAFELY. Your legacy projects were not changed. '+String(error?.message||error).slice(0,200);}
    console.error('[CURIOID] Echonoise failed to mount:',error);
  });
}
