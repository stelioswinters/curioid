import {ExperienceHost} from '../lib/app-host';
import {createAppStorage} from '../lib/storage/app-storage';
import {IndexedDbRecordStorageDriver} from '../lib/storage/driver';
import {createThresholdModule,THRESHOLD_MANIFEST} from '../experiences/threshold';
const root=document.querySelector<HTMLElement>('[data-experience-root]');
if(root){
 const host=new ExperienceHost();
 const storage=createAppStorage({appId:THRESHOLD_MANIFEST.storage.owner,namespace:THRESHOLD_MANIFEST.storage.namespace,schemaVersion:THRESHOLD_MANIFEST.storage.schemaVersion},new IndexedDbRecordStorageDriver());
 void host.mount(THRESHOLD_MANIFEST,root,createThresholdModule(storage),'standalone',href=>{window.location.assign(href);}).then(session=>{
  const onVisibility=()=>{if(document.hidden)void session.pause();else void session.resume();};
  const onPageHide=()=>{document.removeEventListener('visibilitychange',onVisibility);void session.save().finally(()=>session.dispose());};
  document.addEventListener('visibilitychange',onVisibility);window.addEventListener('pagehide',onPageHide,{once:true});
 }).catch((error:unknown)=>{const status=root.querySelector<HTMLElement>('[data-threshold-status]');if(status){status.dataset.tone='bad';status.textContent='Threshold could not start. Your saved profile was not changed.';}console.error('[CURIOID] Threshold could not mount:',error);});
}