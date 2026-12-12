import {ExperienceHost} from '../lib/app-host';
import {createAppStorage} from '../lib/storage/app-storage';
import {IndexedDbRecordStorageDriver} from '../lib/storage/driver';
import {createStrangeArchiveModule,STRANGE_ARCHIVE_MANIFESTS,type StrangeArchiveKind} from '../experiences/strange-archives';
const root=document.querySelector<HTMLElement>('[data-experience-root][data-archive-kind]');
const kind=root?.dataset.archiveKind as StrangeArchiveKind|undefined;
if(root&&kind&&kind in STRANGE_ARCHIVE_MANIFESTS){
 const manifest=STRANGE_ARCHIVE_MANIFESTS[kind],host=new ExperienceHost();
 const storage=createAppStorage({appId:manifest.storage.owner,namespace:manifest.storage.namespace,schemaVersion:manifest.storage.schemaVersion,...(manifest.storage.legacySources?{legacySources:manifest.storage.legacySources}:{})},new IndexedDbRecordStorageDriver());
 void host.mount(manifest,root,createStrangeArchiveModule(kind,storage),'standalone',href=>window.location.assign(href)).then(session=>{
  const visibility=()=>{if(document.hidden)void session.pause();else void session.resume();};
  const pagehide=()=>{document.removeEventListener('visibilitychange',visibility);void session.save().finally(()=>session.dispose());};
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',pagehide,{once:true});
 }).catch(error=>{const status=root.querySelector<HTMLElement>('[data-archive-status]');if(status){status.dataset.tone='warning';status.textContent='This archive could not start. Your saved records have not been changed.';}console.error('[CURIOID] Story archive mount failed:',error);});
}
