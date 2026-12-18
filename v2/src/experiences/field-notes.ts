import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { FieldNotesMode } from '../lib/field-notes-service.ts';
import { FieldNotesService } from '../lib/field-notes-service.ts';

export const FIELD_NOTES_MANIFEST:ExperienceManifest=Object.freeze({
 id:'field-notes',title:'Field Notes',summary:'A private notebook for the clues collected across CURIOID.',
 version:'2.1.0',coreApiVersion:'2.0',category:'creative-workspaces',entry:'field-notes',
 routeAliases:['field-notes','original.html#curioid=field-notes'],
 capabilities:['storage'] as const,presentations:['doors98-hosted'] as const,presentationRole:'sandbox-module',parentId:'sandbox-os',
 storage:{owner:'field-notes',namespace:'field-notes/notes',schemaVersion:1,migrationIds:['field-notes-v1'],legacySources:[{kind:'local-storage' as const,name:'curioid-anomaly-state-v1',access:'read-only' as const,notes:'The original shared Field Notes state is validated and imported only after explicit owner approval. The original key is never changed or deleted.'}] as const},
 nestedModeIds:[],
});

function appendText<K extends keyof HTMLElementTagNameMap>(tag:K,className:string,value:string):HTMLElementTagNameMap[K] {
 const element=document.createElement(tag);element.className=className;element.textContent=value;return element;
}
function downloadExport(data:unknown):void {
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const anchor=document.createElement('a');anchor.href=url;anchor.download='curioid-field-notes-'+new Date().toISOString().slice(0,10)+'.json';
 anchor.hidden=true;document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function destinationHref(projectId:string):string {
 if(projectId==='missing-minutes')return '/curioid/apps/missing-minutes/';
 if(projectId==='duo')return '/curioid/apps/duo-side-room/';
 return '/curioid/original.html#curioid='+encodeURIComponent(projectId);
}

export function createFieldNotesModule(storage:AppStorage):ExperienceModule {
 return{async mount(context:ExperienceContext){
  const root=context.root,service=new FieldNotesService(storage);
  const need=(selector:string)=>{const node=root.querySelector<HTMLElement>(selector);if(!node)throw new Error('Field Notes is missing '+selector);return node;};
  const list=need('[data-field-notes-list]'),mode=need('[data-field-notes-mode]') as HTMLSelectElement;
  const status=need('[data-field-notes-status]'),count=need('[data-field-notes-count]');
  const migrationPanel=need('[data-field-notes-migration]');
  const migrationMessage=need('[data-field-notes-migration-message]');
  const migrationImport=need('[data-field-notes-import]') as HTMLButtonElement;
  const migrationFresh=need('[data-field-notes-fresh]') as HTMLButtonElement;
  const exportButton=need('[data-field-notes-export]') as HTMLButtonElement;
  const clearButton=need('[data-field-notes-clear]') as HTMLButtonElement;
  const render=()=>{
   const active=document.activeElement instanceof HTMLElement?document.activeElement:null;
   const focusedArticle=active?.closest<HTMLElement>('[data-field-note-id]');
   const focusedEventId=focusedArticle?.dataset.fieldNoteId;
   const focusedAction=active?.dataset.noteRead!==undefined?'read':active?.dataset.noteArchive!==undefined?'archive':active?.dataset.noteOpen!==undefined?'open':null;
   const focusedPosition=focusedArticle?[...list.querySelectorAll<HTMLElement>('[data-field-note-id]')].indexOf(focusedArticle):-1;
   const snapshot=service.snapshot();
   mode.value=snapshot.mode;
   mode.disabled=!snapshot.available;
   exportButton.disabled=!snapshot.available;
   clearButton.disabled=!snapshot.available;
   migrationPanel.hidden=!snapshot.migrationPending;
   migrationMessage.textContent=snapshot.migrationMessage||'Choose whether to import the previous notebook or start a fresh collection.';
   migrationImport.disabled=snapshot.migrationImportBlocked;
   migrationFresh.disabled=!snapshot.migrationPending;
   count.textContent=snapshot.available?String(snapshot.count)+' FILED':snapshot.migrationPending?'IMPORT PENDING':'READ ONLY';
   list.replaceChildren();
   if(!snapshot.available){
    const message=snapshot.migrationPending?(snapshot.migrationMessage||'Choose whether to import the previous notebook or start a fresh collection.'):snapshot.reason||'Field Notes are read-only until their original data can be recovered.';
    list.appendChild(appendText('p','field-notes-empty',message));status.textContent=message;
   }else{
    const activeNotes=snapshot.notes.filter(note=>note.status!=='archived').slice().sort((a,b)=>b.discoveredAt-a.discoveredAt);
    if(!activeNotes.length)list.appendChild(appendText('p','field-notes-empty','Nothing has been filed yet. The notebook only fills when you choose to keep a clue.'));
    for(const note of activeNotes){
    const article=document.createElement('article');article.className='field-note';article.tabIndex=-1;article.dataset.fieldNoteId=note.eventId;
    const titleId='field-note-title-'+note.eventId.replace(/[^a-z0-9-]/gi,'-');article.setAttribute('aria-labelledby',titleId);
    article.append(appendText('p','field-note-meta',note.worldId.toUpperCase()+' / '+new Date(note.discoveredAt).toLocaleDateString()),
      appendText('h2','field-note-title',note.title),
      appendText('p','field-note-copy',note.fragment),
      appendText('p','field-note-state',note.status==='read'?'READ':'NEW ENTRY'));
    article.querySelector('h2')!.id=titleId;
    const actions=document.createElement('div');actions.className='field-note-actions';
    if(note.destinationProjectId){const open=document.createElement('button');open.type='button';open.className='field-notes-button secondary';open.dataset.noteOpen=note.destinationProjectId;open.textContent=note.nextLabel||'Open related experience';actions.appendChild(open);}
    if(note.status==='discovered'){const read=document.createElement('button');read.type='button';read.className='field-notes-button secondary';read.dataset.noteRead=note.eventId;read.textContent='Mark read';actions.appendChild(read);}
    const archive=document.createElement('button');archive.type='button';archive.className='field-notes-button secondary';archive.dataset.noteArchive=note.eventId;archive.textContent='Archive note';actions.appendChild(archive);
    article.appendChild(actions);list.appendChild(article);
    }
   }
   if(focusedEventId){
    const sameNote=list.querySelector<HTMLElement>('[data-field-note-id="'+CSS.escape(focusedEventId)+'"]');
    const preferred=focusedAction==='read'?'[data-note-archive]':focusedAction==='archive'?'[data-note-archive]':focusedAction==='open'?'[data-note-open]':null;
    const sameAction=preferred?sameNote?.querySelector<HTMLElement>(preferred):null;
    const cards=[...list.querySelectorAll<HTMLElement>('[data-field-note-id]')];
    const nextCard=cards[Math.min(Math.max(focusedPosition,0),Math.max(cards.length-1,0))];
    const fallback=nextCard?.querySelector<HTMLElement>('button')??list;
    (sameAction??sameNote??fallback).focus({preventScroll:true});
   }
  };
  await service.initialize();service.installGlobal();render();
  const unsubscribe=service.subscribe(snapshot=>{render();if(snapshot.reason)status.textContent=snapshot.reason;else if(snapshot.migrationMessage)status.textContent=snapshot.migrationMessage;});
  context.registerCleanup(unsubscribe,'Field Notes update subscription');
  mode.addEventListener('change',async()=>{const result=await service.setMode(mode.value as FieldNotesMode);status.textContent=result.ok?'Discovery level saved. Existing notes were preserved.':result.reason||'The discovery level could not be saved.';render();},{signal:context.signal});
  root.addEventListener('click',event=>{
   const target=event.target;if(!(target instanceof Element))return;
   const importChoice=target.closest<HTMLElement>('[data-field-notes-import]');
   if(importChoice){migrationImport.disabled=true;void service.apiObject.importLegacy().then(result=>{
    status.textContent=result.ok?'Previous notebook imported and verified. A same-owner rollback copy was saved; the original key is unchanged.':result.reason||'The notebook could not be imported.';
    render();
   });return;}
   const freshChoice=target.closest<HTMLElement>('[data-field-notes-fresh]');
   if(freshChoice){migrationFresh.disabled=true;void service.apiObject.startFresh().then(result=>{
    status.textContent=result.ok?'A fresh Field Notes notebook is ready. The original save remains untouched.':result.reason||'A fresh notebook could not be created.';
    render();
   });return;}
   const read=target.closest<HTMLElement>('[data-note-read]');if(read){void service.apiObject.markRead(read.dataset.noteRead!).then(result=>{status.textContent=result.ok?'Note marked as read.':result.reason||'The note could not be updated.';render();});return;}
   const archive=target.closest<HTMLElement>('[data-note-archive]');if(archive){void service.apiObject.archive(archive.dataset.noteArchive!).then(result=>{status.textContent=result.ok?'Note archived.':result.reason||'The note could not be archived.';render();});return;}
   const open=target.closest<HTMLElement>('[data-note-open]');if(open){context.navigate(destinationHref(open.dataset.noteOpen!));}
  },{signal:context.signal});
  root.querySelector('[data-field-notes-export]')?.addEventListener('click',()=>{downloadExport(service.apiObject.exportData());status.textContent='A copy of your filed notes was exported.';},{signal:context.signal});
  root.querySelector('[data-field-notes-clear]')?.addEventListener('click',async()=>{if(!window.confirm('Clear filed Field Notes? This does not change games, projects or other app saves.'))return;const result=await service.apiObject.clearNotes();status.textContent=result.ok?'Field Notes cleared. Other CURIOID data is untouched.':result.reason||'The notebook could not be cleared.';render();},{signal:context.signal});
  context.registerCleanup(()=>service.dispose(),'Field Notes storage service');
  context.registerCleanup(()=>{status.textContent='';},'Field Notes status');
  return{async save(){},async dispose(){}};
 }};
}
