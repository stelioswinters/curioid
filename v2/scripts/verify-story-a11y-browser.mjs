import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';

const require=createRequire(import.meta.url);
const axePath=require.resolve('axe-core/axe.min.js');
const port=4348,base='http://127.0.0.1:'+port+'/curioid/';
const bin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(bin,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{
 cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'
});
let output='',browser;
server.stdout.on('data',chunk=>output+=chunk.toString());
server.stderr.on('data',chunk=>output+=chunk.toString());

async function ready(url){
 for(let attempt=0;attempt<60;attempt++){
  if(server.exitCode!==null)throw new Error('Astro exited early. '+output);
  try{const response=await fetch(url,{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
  await delay(500);
 }
 throw new Error('Astro did not start. '+output);
}
async function mount(page,url){
 const response=await page.goto(url,{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200,url+' should return HTTP 200.');
 await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 await page.addScriptTag({path:axePath});
}
async function mountFieldNotes(page){
 const response=await page.goto(base+'apps/field-notes/',{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200,'The stable Field Notes compatibility route must remain available.');
 await page.waitForFunction(()=>location.pathname.endsWith('/apps/doors98/')&&new URL(location.href).searchParams.get('module')==='field-notes');
 await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-sandbox-root]')?.dataset.curioidAppActive==='true');
 const active=await page.locator('[data-sandbox-module-mount]').getAttribute('data-curioid-app-active');
 if(active!=='true'){
  await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-shelf]')?.hidden===false);
  const placement=await page.locator('[data-sandbox-module-placement]').textContent();
  if(placement!=='INSTALLED IN THIS SANDBOX'){
   await page.locator('[data-sandbox-module-install]').click();
   await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-placement]')?.textContent==='INSTALLED IN THIS SANDBOX');
  }
  assert.equal(await page.locator('[data-sandbox-module-open]').isEnabled(),true,'Installing Field Notes must enable its Open action.');
  await page.locator('[data-sandbox-module-open]').click();
 }
 await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-mount]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-count]'));
 await page.addScriptTag({path:axePath});
}
async function approveFieldNotesImport(page,label){
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===false);
 await axe(page,label+' migration choice');
 await page.locator('[data-field-notes-import]').click();
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===true
  &&document.querySelector('[data-field-notes-count]')?.textContent?.includes('2'),null,{timeout:15000});
}
async function axe(page,label){
 const result=await page.evaluate(async()=>{
  const report=await window.axe.run(document,{
   runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}
  });
  return{
   violations:report.violations.map(item=>({
    id:item.id,impact:item.impact,help:item.help,
    nodes:item.nodes.map(node=>({target:node.target,summary:node.failureSummary,html:node.html}))
   })),
   incomplete:report.incomplete.map(item=>({id:item.id,help:item.help,nodes:item.nodes.length}))
  };
 });
 if(result.violations.length){
  console.error('AXE VIOLATIONS / '+label+'\n'+JSON.stringify(result.violations,null,2));
 }
 assert.equal(result.violations.length,0,label+' has axe-core violations.');
 const documentState=await page.evaluate(()=>({
  title:document.title,
  lang:document.documentElement.lang,
  main:document.querySelectorAll('main').length,
  h1:document.querySelectorAll('h1').length,
  duplicateIds:[...document.querySelectorAll('[id]')].map(node=>node.id).filter((id,index,all)=>all.indexOf(id)!==index),
  overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth
 }));
 assert.ok(documentState.title,label+' must have a document title.');
 assert.ok(documentState.lang,label+' must declare a document language.');
 assert.equal(documentState.main,1,label+' must expose exactly one main landmark.');
 assert.equal(documentState.h1,1,label+' must expose exactly one primary heading.');
 assert.deepEqual(documentState.duplicateIds,[],label+' must not contain duplicate IDs.');
 assert.equal(documentState.overflow,false,label+' must not overflow horizontally at its test viewport.');
 console.log('Axe passed / '+label+' / incomplete manual-review rules: '+result.incomplete.length);
}
async function keyboardSkip(page,skipSelector,titleId,label){
 const skip=page.locator(skipSelector);
 await page.waitForFunction(([selector,id])=>{
  const link=document.querySelector(selector);
  return link instanceof HTMLAnchorElement&&!link.hidden&&link.getAttribute('href')==='#'+id;
 },[skipSelector,titleId]);
 assert.equal(await skip.isVisible(),true,label+' skip link must be visible to keyboard users.');
 await page.evaluate(()=>{
  document.body.setAttribute('tabindex','-1');
  document.body.focus({preventScroll:true});
 });
 await page.keyboard.press('Tab');
 const first=await page.evaluate(()=>({
  href:document.activeElement instanceof HTMLAnchorElement?document.activeElement.getAttribute('href'):null,
  outline:getComputedStyle(document.activeElement).outlineStyle,
  width:getComputedStyle(document.activeElement).outlineWidth
 }));
 assert.equal(first.href,'#'+titleId,label+' should expose its skip link as the first keyboard stop.');
 assert.notEqual(first.outline,'none',label+' skip link must visibly indicate keyboard focus.');
 assert.notEqual(first.width,'0px',label+' skip link focus indicator must have a visible width.');
 await page.keyboard.press('Enter');
 await page.waitForFunction(id=>document.activeElement?.id===id,titleId);
 await page.evaluate(()=>document.body.removeAttribute('tabindex'));
}
async function seedFieldNotes(context,mode='curious',includeRoom00_59=false){
 const now=Date.now();
 const notes=[
  {eventId:'registry:unclaimed-receipt:001',sourceProjectId:'spark-palace',status:'discovered',discoveredAt:now-1200,updatedAt:now-1200},
  {eventId:'registry:extra-room:001',sourceProjectId:'spark-palace',status:'discovered',discoveredAt:now-100,updatedAt:now-100}
 ];
 if(includeRoom00_59)notes.push({eventId:'registry:room-00-59:001',sourceProjectId:'missing-minutes',status:'read',discoveredAt:now-50,updatedAt:now-50});
 const value={version:1,mode,updatedAt:now,notes};
 await context.addInitScript(({key,raw})=>{if(window.top!==window.self)return;try{window.localStorage.setItem(key,raw);}catch{}},{
  key:'curioid-anomaly-state-v1',raw:JSON.stringify(value)
 });
}
try{
 await ready(base+'apps/field-notes/');
 browser=await chromium.launch({headless:true});

 // Field Notes: real legacy-shaped migration, populated notebook, and keyboard focus retention.
 for(const viewport of [{width:1280,height:900,name:'desktop'},{width:390,height:844,name:'mobile'}]){
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},serviceWorkers:'block'});
  await seedFieldNotes(context,'curious');
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await mountFieldNotes(page);
  await approveFieldNotesImport(page,'Field Notes '+viewport.name);

  await keyboardSkip(page,'.field-notes-skip','field-notes-title','Field Notes '+viewport.name);
  await axe(page,'Field Notes '+viewport.name);

  await page.locator('[data-note-read="registry:extra-room:001"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-field-note-id="registry:extra-room:001"] .field-note-state')?.textContent==='READ');
  assert.equal(await page.evaluate(()=>document.activeElement instanceof HTMLElement?document.activeElement.dataset.noteArchive:null),'registry:extra-room:001',
   'Marking a clue read should move focus to its next available action.');
  await axe(page,'Field Notes read-state '+viewport.name);

  await page.locator('[data-note-archive="registry:extra-room:001"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>!document.querySelector('[data-field-note-id="registry:extra-room:001"]'));
  const focusAfterArchive=await page.evaluate(()=>({
   note:document.activeElement instanceof HTMLElement?document.activeElement.closest('[data-field-note-id]')?.getAttribute('data-field-note-id'):null,
   tag:document.activeElement?.tagName,
   insideList:!!document.querySelector('[data-field-notes-list]')?.contains(document.activeElement)
  }));
  assert.ok(focusAfterArchive.note==='registry:unclaimed-receipt:001'||focusAfterArchive.insideList,
   'Archiving a clue must move focus to a nearby remaining note or the notebook region.');
  await axe(page,'Field Notes archived-state '+viewport.name);
  assert.deepEqual(errors,[],'Field Notes should not emit uncaught browser errors.');
  await context.close();
 }

 // Every Strange Archive route receives an axe audit at desktop and mobile widths.
 const routes=[
  {kind:'atlas',route:'atlas-unclaimed',list:'[data-archive-index="0"]'},
  {kind:'minutes',route:'missing-minutes',list:'[data-archive-index="0"]'},
  {kind:'doors',route:'unreturned-doors',list:'[data-archive-index="0"]'},
  {kind:'tomorrow',route:'unbuilt-tomorrow',list:null},
  {kind:'side-room',route:'duo-side-room',list:null}
 ];
 for(const item of routes){
  for(const viewport of [{width:1280,height:900,name:'desktop'},{width:390,height:844,name:'mobile'}]){
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},serviceWorkers:'block'});
   if(item.kind==='minutes')await seedFieldNotes(context,'curious');
   if(item.kind==='side-room')await seedFieldNotes(context,'curious',true);
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await mount(page,base+'apps/'+item.route+'/');
   await keyboardSkip(page,item.kind==='side-room'?'.duo-side-room-skip':'.archive-skip',item.kind==='side-room'?'duo-side-room-title':'archive-title',item.route+' '+viewport.name);
   await axe(page,item.route+' '+viewport.name);
   if(item.kind==='minutes'){
    await page.waitForSelector('[data-archive-field-notes-migration]');
    await page.locator('[data-archive-field-notes-import]').click();
    await page.waitForFunction(()=>document.querySelector('[data-archive-field-notes-migration]')?.hidden===true);
    await page.waitForSelector('[data-archive-index="24"]');
   }

   if(item.list){
    const first=page.locator(item.list);
    await first.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.matches('[data-archive-index]'));
    assert.equal(await first.getAttribute('aria-pressed'),'true',
     item.route+' should keep the selected record exposed to keyboard users.');
    assert.ok(await page.locator('[data-archive-detail]').getAttribute('aria-live'),
     item.route+' selected record detail should be announced when it changes.');
    if(item.kind==='atlas'||item.kind==='minutes'){
     const claim=page.locator('[data-archive-claim]');
     await claim.focus();await page.keyboard.press('Enter');
     await page.waitForFunction(kind=>document.querySelector('[data-archive-claim]')?.textContent?.includes(kind==='atlas'?'Release this claim':'Return this record'),item.kind);
     assert.equal(await page.evaluate(()=>document.activeElement?.matches('[data-archive-claim]')),true,
      item.route+' should keep focus on the updated claim action.');
    }
    if(item.kind==='doors'){
     const open=page.locator('[data-archive-open]');
     await open.focus();await page.keyboard.press('Enter');
     await page.waitForFunction(()=>document.querySelector('[data-archive-detail]')?.textContent?.includes('Entry confirmed'));
     assert.equal(await page.evaluate(()=>document.activeElement?.matches('[data-archive-detail]')),true,
      'Opening a door should move focus to its updated detail region when the action becomes disabled.');
    }
    if(item.kind==='minutes'){
     const special=page.locator('[data-archive-index="24"]');
     assert.equal(await special.count(),1,'The receipt prerequisite and Curious level should expose optional Room 00-59.');
     await special.focus();await page.keyboard.press('Enter');
     assert.equal(await special.getAttribute('aria-pressed'),'true','Room 00-59 should be selectable by keyboard.');
     const file=page.locator('[data-archive-field-note]');
     await file.focus();await page.keyboard.press('Enter');
     await page.waitForFunction(()=>document.querySelector('[data-archive-detail]')?.textContent?.includes('Room 00-59 was filed in Field Notes'));
     assert.match((await page.locator('[data-archive-count]').textContent())||'',/24 CASES \+ 1 UNLISTED/,
      'Room 00-59 remains outside the ordinary 24-case claim count.');
     assert.equal(await page.evaluate(()=>document.activeElement?.matches('[data-archive-detail]')),true,
      'Filing Room 00-59 should keep keyboard focus within its updated detail region.');
     await axe(page,item.route+' filed Room 00-59 '+viewport.name);
    }
    if(item.kind!=='minutes'&&item.kind!=='tomorrow'&&item.kind!=='doors')await axe(page,item.route+' updated selection '+viewport.name);
    const filter=page.locator('[data-archive-search]');
    if(await filter.count()){
     await filter.fill('zzzz-no-record-zzzz');
     assert.match((await page.locator('[data-archive-detail]').innerText()),/No (place|case|door) selected/);
     await axe(page,item.route+' empty-search '+viewport.name);
     await filter.fill('');
    }
   }else if(item.kind==='tomorrow'){
    const next=page.locator('[data-tomorrow-next]');
    await next.focus();
    await page.keyboard.press('Enter');
    assert.ok(await page.locator('[data-tomorrow-next]').isVisible(),'Next-proposal navigation should remain keyboard reachable.');
   }else if(item.kind==='side-room'){
    const importChoice=page.locator('[data-side-room-migration-import]');
    assert.equal(await importChoice.count(),1,'A legacy Field Notes owner must be offered an explicit import choice before the Side Room can use its clues.');
    await importChoice.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!document.querySelector('[data-side-room-migration-import]')&&Boolean(document.querySelector('[data-side-room-file]')));
    const file=page.locator('[data-side-room-file]');
    assert.equal(await file.count(),1,'The prerequisite and Curious mode should reveal the Side Room sign action.');
    await file.focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('[data-side-room-board]')?.dataset.sideRoomFiled==='true');
    assert.equal(await page.evaluate(()=>document.activeElement?.matches('[data-side-room-board]')),true,
     'Filing the bulletin sign should retain focus in the updated board.');
    assert.equal(await page.locator('a[href="/curioid/duo.html"]').count(),2,
     'The page navigation and filed bulletin sign should both preserve the original DUO games link.');
    await axe(page,'DUO Side Room filed sign '+viewport.name);
   }
   assert.deepEqual(errors,[],item.route+' should not emit uncaught browser errors.');
   await context.close();
  }
 }
 console.log('Story accessibility acceptance passed: axe-core WCAG A/AA and best-practice scans, skip links, language/headings/landmarks, visible keyboard focus, archive selection focus retention, Field Notes read/archive focus recovery, empty-search messaging and desktop/mobile overflow.');
}catch(error){
 console.error(error);
 process.exitCode=1;
}finally{
 if(browser)await browser.close();
 if(server.pid&&server.exitCode===null){
  if(process.platform==='win32')server.kill();
  else{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill('SIGTERM');}}
 }
}
