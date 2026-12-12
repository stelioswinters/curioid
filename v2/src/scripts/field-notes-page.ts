import {ExperienceHost} from '../lib/app-host';
import {createAppStorage} from '../lib/storage/app-storage';
import {IndexedDbRecordStorageDriver} from '../lib/storage/driver';
import {FIELD_NOTES_MANIFEST,createFieldNotesModule} from '../experiences/field-notes';
const root=document.querySelector<HTMLElement>('[data-experience-root]');
if(root){
 const manifest=FIELD_NOTES_MANIFEST,host=new ExperienceHost();
 const storage=createAppStorage({appId:manifest.storage.owner,namespace:manifest.storage.namespace,schemaVersion:manifest.storage.schemaVersion,...(manifest.storage.legacySources?{legacySources:manifest.storage.legacySources}:{})},new IndexedDbRecordStorageDriver());
 void host.mount(manifest,root,createFieldNotesModule(storage),'standalone',href=>window.location.assign(href)).then(session=>{
  const visibility=()=>{if(document.hidden)void session.pause();else void session.resume();};
  const pagehide=()=>{document.removeEventListener('visibilitychange',visibility);void session.save().finally(()=>session.dispose());};
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide,{once:true});
 }).catch(error=>{const status=root.querySelector<HTMLElement>('[data-field-notes-status]');if(status)status.textContent='Field Notes could not be opened. Your original notebook was left unchanged.';console.error('[CURIOID] Field Notes could not mount:',error);});
}
