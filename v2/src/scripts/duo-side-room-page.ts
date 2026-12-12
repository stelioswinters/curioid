import {ExperienceHost} from '../lib/app-host';
import {createAppStorage} from '../lib/storage/app-storage';
import {IndexedDbRecordStorageDriver} from '../lib/storage/driver';
import {FIELD_NOTES_MANIFEST} from '../experiences/field-notes';
import {FieldNotesService} from '../lib/field-notes-service';
import {DUO_SIDE_ROOM_MANIFEST,createDuoSideRoomModule} from '../experiences/duo-side-room';

const root=document.querySelector<HTMLElement>('[data-duo-side-room]');
if(root){
 const manifest=FIELD_NOTES_MANIFEST;
 const notesStorage=createAppStorage({
  appId:manifest.storage.owner,
  namespace:manifest.storage.namespace,
  schemaVersion:manifest.storage.schemaVersion,
  ...(manifest.storage.legacySources?{legacySources:manifest.storage.legacySources}:{})
 },new IndexedDbRecordStorageDriver());
 const fieldNotes=new FieldNotesService(notesStorage),host=new ExperienceHost();
 void (async()=>{
  await fieldNotes.initialize();
  const session=await host.mount(
   DUO_SIDE_ROOM_MANIFEST,
   root,
   createDuoSideRoomModule(fieldNotes),
   'standalone',
   href=>window.location.assign(href)
  );
  const visibility=()=>{if(document.hidden)void session.pause();else void session.resume();};
  const pagehide=()=>{
   document.removeEventListener('visibilitychange',visibility);
   void session.save().finally(()=>session.dispose());
   fieldNotes.dispose();
  };
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pagehide,{once:true});
 })().catch(error=>{
  const status=root.querySelector<HTMLElement>('[data-side-room-status]');
  if(status)status.textContent='The bulletin board could not be opened. Your original Field Notes data was left unchanged.';
  fieldNotes.dispose();
  console.error('[CURIOID] DUO Side Room could not mount:',error);
 });
}
