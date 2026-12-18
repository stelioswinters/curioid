import type {ExperienceContext,ExperienceManifest,ExperienceModule} from '../lib/app-contract.ts';
import {FieldNotesService,type FieldNotesMode} from '../lib/field-notes-service.ts';

export const DUO_SIDE_ROOM_MANIFEST:ExperienceManifest=Object.freeze({
 id:'duo-side-room',title:'DUO / Side Room 00-59',summary:'A quiet bulletin-board clue connected to your Field Notes.',
 version:'2.1.0',coreApiVersion:'2.0',category:'stories',entry:'duo-side-room',
 routeAliases:['duo-side-room','apps/duo-side-room'],capabilities:[] as const,
 presentations:['standalone'] as const,
 storage:{owner:'duo-side-room',namespace:'duo-side-room/board',schemaVersion:1,migrationIds:[] as const},
 nestedModeIds:[],
});

const ROOM_EVENT='registry:room-00-59:001';
const SIDE_EVENT='duo:side-room-sign:001';
const SIGN='Room 00-59 · Please leave the light on.';
const ATTENDANT='We do not have a room by that number. The sign is welcome to stay.';
const rank:Readonly<Record<FieldNotesMode,number>>={off:0,subtle:1,curious:2,'deep-explorer':3};

function textNode<K extends keyof HTMLElementTagNameMap>(tag:K,className:string,text:string):HTMLElementTagNameMap[K]{
 const element=document.createElement(tag);element.className=className;element.textContent=text;return element;
}
function link(label:string,href:string):HTMLAnchorElement{
 const element=document.createElement('a');element.className='duo-side-room-link';element.href=href;element.textContent=label;return element;
}

export function createDuoSideRoomModule(fieldNotes:FieldNotesService):ExperienceModule{
 return{async mount(context:ExperienceContext){
  const root=context.root;
  const board=root.querySelector<HTMLElement>('[data-side-room-board]');
  const status=root.querySelector<HTMLElement>('[data-side-room-status]');
  if(!board||!status)throw new Error('The DUO Side Room bulletin board is incomplete.');
  const render=()=>{
   const snapshot=fieldNotes.snapshot();
   const notes=snapshot.notes;
   const hasRoom=notes.some(note=>note.eventId===ROOM_EVENT);
   const hasSign=notes.some(note=>note.eventId===SIDE_EVENT);
   board.replaceChildren();
   board.dataset.sideRoomFiled=String(hasSign);
   if(snapshot.migrationPending){
    board.append(
     textNode('p','duo-side-room-eyebrow','FIELD NOTES / PREVIOUS NOTEBOOK FOUND'),
     textNode('h2','duo-side-room-card-title','Choose how to open the register'),
     textNode('p','duo-side-room-copy',snapshot.migrationMessage||'A previous Field Notes notebook was found. Choose whether to import it or start fresh.'),
    );
    const actions=document.createElement('div');actions.className='duo-side-room-migration-actions';
    const importButton=document.createElement('button');importButton.type='button';importButton.dataset.sideRoomMigrationImport='';
    importButton.className='duo-side-room-button';importButton.textContent='Import previous notebook';
    importButton.disabled=snapshot.migrationImportBlocked;
    const freshButton=document.createElement('button');freshButton.type='button';freshButton.dataset.sideRoomMigrationFresh='';
    freshButton.className='duo-side-room-button secondary';freshButton.textContent='Start fresh';
    actions.append(importButton,freshButton);board.append(actions);
    status.textContent='Choose whether to import your previous Field Notes or start a fresh register.';
    return;
   }
   if(!snapshot.available){
    board.append(textNode('h2','duo-side-room-card-title','The board is closed'),textNode('p','duo-side-room-copy',snapshot.reason||'Field Notes could not be recovered safely. The original notebook has not been changed.'));
    status.textContent='This bulletin board is read-only.';
    return;
   }
   if(!hasRoom){
    board.append(textNode('p','duo-side-room-eyebrow','NOTICE / ACCESS NOT RECORDED'),
     textNode('h2','duo-side-room-card-title','A space has been left blank'),
     textNode('p','duo-side-room-copy','There is a pin-shaped mark on the board, but no paper beneath it. The attendant says the room number needs to be written in your notebook first.'),
     link('Return to The Office of Missing Minutes','/curioid/apps/missing-minutes/'));
    status.textContent='Room 00-59 has not been filed in Field Notes yet.';
    return;
   }
   if(!hasSign&&rank[snapshot.mode]<rank.curious){
    board.append(textNode('p','duo-side-room-eyebrow','NOTICE / DISCOVERY LEVEL'),
     textNode('h2','duo-side-room-card-title','The board is almost legible'),
     textNode('p','duo-side-room-copy','Your notebook contains the room number, but the smaller writing is still difficult to read. Set Field Notes to Curious or Deep Explorer to inspect this detail.'),
     link('Open Field Notes discovery settings','/curioid/apps/field-notes/'));
    status.textContent='This clue needs Curious or Deep Explorer mode.';
    return;
   }
   const paper=document.createElement('article');paper.className='duo-side-room-paper';paper.setAttribute('aria-labelledby','duo-side-room-note-title');
   paper.append(textNode('p','duo-side-room-eyebrow','DUO / BULLETIN BOARD / 00-59'),
    textNode('h2','duo-side-room-paper-title',SIGN),
    textNode('p','duo-side-room-copy',ATTENDANT));
   board.append(paper);
   if(hasSign){
    board.append(textNode('p','duo-side-room-filed','FILED IN FIELD NOTES'),
     textNode('p','duo-side-room-copy','The attendant pins the note back in exactly the same place. It seems to belong here now.'),
     link('Enter the original DUO game collection','/curioid/duo.html'));
    paper.querySelector('h2')!.id='duo-side-room-note-title';
    status.textContent='The Side Room sign is already filed in your notebook.';
    return;
   }
   paper.querySelector('h2')!.id='duo-side-room-note-title';
   const file=document.createElement('button');file.type='button';file.className='duo-side-room-button';file.dataset.sideRoomFile='';file.textContent='File this sign in Field Notes';
   board.append(file);
   status.textContent='You found the final notice. Filing it is optional.';
  };
  await fieldNotes.initialize();
  render();
  const unsubscribe=fieldNotes.subscribe(()=>render());
  context.registerCleanup(unsubscribe,'DUO Side Room Field Notes subscription');
  root.addEventListener('click',event=>{
   const target=event.target;
   if(!(target instanceof Element))return;
   const importChoice=target.closest<HTMLButtonElement>('[data-side-room-migration-import]');
   if(importChoice){
    importChoice.disabled=true;
    const fresh=board.querySelector<HTMLButtonElement>('[data-side-room-migration-fresh]');
    if(fresh)fresh.disabled=true;
    void fieldNotes.apiObject.importLegacy().then(result=>{
     status.textContent=result.ok?'Previous Field Notes imported and verified. A same-owner rollback copy was saved; the original key is unchanged.':result.reason||'The previous notebook could not be imported.';
     render();
     if(result.ok)board.focus({preventScroll:true});
    });
    return;
   }
   const freshChoice=target.closest<HTMLButtonElement>('[data-side-room-migration-fresh]');
   if(freshChoice){
    freshChoice.disabled=true;
    const importButton=board.querySelector<HTMLButtonElement>('[data-side-room-migration-import]');
    if(importButton)importButton.disabled=true;
    void fieldNotes.apiObject.startFresh().then(result=>{
     status.textContent=result.ok?'A fresh Field Notes register is ready. The original notebook remains untouched.':result.reason||'A fresh register could not be created.';
     render();
     if(result.ok)board.focus({preventScroll:true});
    });
    return;
   }
   const file=target.closest<HTMLButtonElement>('[data-side-room-file]');
   if(!file)return;
   file.disabled=true;
   void fieldNotes.apiObject.file(SIDE_EVENT,{
    explicit:true,sourceProjectId:'duo',trigger:'inspect-duo-bulletin',
   }).then(result=>{
    status.textContent=result.ok?'The sign was filed in Field Notes.':result.reason||'The sign could not be filed.';
    render();
    if(result.ok)board.focus({preventScroll:true});
   });
  },{signal:context.signal});
  return{async save(){},async dispose(){}};
 }};
}
