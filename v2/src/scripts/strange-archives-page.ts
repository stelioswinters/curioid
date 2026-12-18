import {ExperienceHost} from '../lib/app-host';
import {createAppStorage} from '../lib/storage/app-storage';
import {IndexedDbRecordStorageDriver} from '../lib/storage/driver';
import {createStrangeArchiveModule,STRANGE_ARCHIVE_MANIFESTS,type StrangeArchiveKind} from '../experiences/strange-archives';
import {FIELD_NOTES_MANIFEST} from '../experiences/field-notes';
import {FieldNotesService} from '../lib/field-notes-service';

const root=document.querySelector<HTMLElement>('[data-experience-root][data-archive-kind]');
const kind=root?.dataset.archiveKind as StrangeArchiveKind|undefined;
if(root&&kind&&kind in STRANGE_ARCHIVE_MANIFESTS){
 const manifest=STRANGE_ARCHIVE_MANIFESTS[kind],host=new ExperienceHost();
 const storage=createAppStorage({appId:manifest.storage.owner,namespace:manifest.storage.namespace,schemaVersion:manifest.storage.schemaVersion,...(manifest.storage.legacySources?{legacySources:manifest.storage.legacySources}:{})},new IndexedDbRecordStorageDriver());
 const notesStorage=kind==='minutes'?createAppStorage({
  appId:FIELD_NOTES_MANIFEST.storage.owner,
  namespace:FIELD_NOTES_MANIFEST.storage.namespace,
  schemaVersion:FIELD_NOTES_MANIFEST.storage.schemaVersion,
  ...(FIELD_NOTES_MANIFEST.storage.legacySources?{legacySources:FIELD_NOTES_MANIFEST.storage.legacySources}:{}),
 },new IndexedDbRecordStorageDriver()):null;
 const fieldNotes=notesStorage?new FieldNotesService(notesStorage):undefined;
 void (async()=>{
  await fieldNotes?.initialize();
  fieldNotes?.installGlobal();
  const session=await host.mount(manifest,root,createStrangeArchiveModule(kind,storage,fieldNotes),'standalone',href=>window.location.assign(href));
  const visibility=()=>{if(document.hidden)void session.pause();else void session.resume();};
  const pagehide=()=>{document.removeEventListener('visibilitychange',visibility);void session.save().finally(()=>session.dispose());fieldNotes?.dispose();};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pagehide,{once:true});
 })().catch(error=>{
  fieldNotes?.dispose();
  const status=root.querySelector<HTMLElement>('[data-archive-status]');
  if(status){status.dataset.tone='warning';status.textContent='This archive could not start. Your saved records have not been changed.';}
  console.error('[CURIOID] Story archive mount failed:',error);
 });
}
