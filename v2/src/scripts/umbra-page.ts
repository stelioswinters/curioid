import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createUmbraModule, UMBRA_MANIFEST } from '../experiences/umbra';

const root=document.querySelector<HTMLElement>('[data-experience-root]');
if(root){
  const host=new ExperienceHost();
  const driver=new IndexedDbRecordStorageDriver();
  const storage=createAppStorage({
    appId:UMBRA_MANIFEST.storage.owner,
    namespace:UMBRA_MANIFEST.storage.namespace,
    schemaVersion:UMBRA_MANIFEST.storage.schemaVersion,
  },driver);
  void host.mount(
    UMBRA_MANIFEST,
    root,
    createUmbraModule(storage),
    'standalone',
    href=>window.location.assign(href),
  ).then(session=>{
    let closing=false;
    const onVisibilityChange=()=>{
      if(document.hidden)void session.pause();
      else void session.resume();
    };
    const close=async()=>{
      if(closing)return;
      closing=true;
      document.removeEventListener('visibilitychange',onVisibilityChange);
      await session.save();
      await session.dispose();
    };
    const onPageHide=()=>{void close().catch(error=>console.error('[CURIOID] UMBRA final save failed:',error));};
    document.addEventListener('visibilitychange',onVisibilityChange);
    window.addEventListener('pagehide',onPageHide,{once:true});
  }).catch(error=>{
    root.dataset.state='failed';
    const status=root.querySelector<HTMLElement>('[data-umbra-host-status]');
    if(status){
      status.dataset.tone='bad';
      status.textContent=`UMBRA could not open safely. Existing legacy and 2.0 project data were not cleared. ${String(error?.message||error).slice(0,200)}`;
    }
    console.error('[CURIOID] UMBRA failed to mount:',error);
  });
}
