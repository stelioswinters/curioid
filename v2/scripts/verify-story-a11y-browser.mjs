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
 await page.locator(skipSelector).evaluate(node=>node.blur());
 await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();});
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
}
async function seedFieldNotes(context,mode='curious'){
 const now=Date.now();
 const value={
  version:1,mode,updatedAt:now,
  notes:[
   {eventId:'registry:unclaimed-receipt:001',sourceProjectId:'spark-palace',status:'discovered',discoveredAt:now-1200,updatedAt:now-1200},
   {eventId:'registry:extra-room:001',sourceProjectId:'spark-palace',status:'discovered',discoveredAt:now-100,updatedAt:now-100}
  ]
 };
 await context.addInitScript(({key,raw})=>localStorage.setItem(key,raw),{
  key:'curioid-anomaly-state-v1',raw:JSON.stringify(value)
 });
}
async function storageOwner(page,ownerId){
 return page.evaluate(async owner=>{
  const request=indexedDB.open('curioid-v2-storage-v1');
  return await new Promise((resolve,reject)=>{
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const db=request.result;
    if(!db.objectStoreNames.contains('records')){db.close();resolve([]);return;}
    const tx=db.transaction('records','readonly'),get=tx.objectStore('records').getAll();
    get.onerror=()=>{db.close();reject(get.error);};
    get.onsuccess=>{};
    get.onsuccess=()=>{const records=get.result.filter(record=>record.ownerAppId===owner);db.close();resolve(records);};
   };
  });
 },ownerId);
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
  await mount(page,base+'apps/field-notes/');
  await page.waitForFunction(()=>document.querySelector('[data-field-notes-count]')?.textContent?.includes('2'));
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
  {kind:'tomorrow',route:'unbuilt-tomorrow',list:null}
 ];
 for(const item of routes){
  for(const viewport of [{width:1280,height:900,name:'desktop'},{width:390,height:844,name:'mobile'}]){
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},serviceWorkers:'block'});
   if(item.kind==='minutes')await seedFieldNotes(context,'curious');
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await mount(page,base+'apps/'+item.route+'/');
   await keyboardSkip(page,'.archive-skip','archive-title',item.route+' '+viewport.name);
   await axe(page,item.route+' '+viewport.name);

   if(item.list){
    const first=page.locator(item.list);
    await first.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.matches('[data-archive-index]'));
    assert.equal(await first.getAttribute('aria-pressed'),'true',
     item.route+' should keep the selected record exposed to keyboard users.');
    assert.ok(await page.locator('[data-archive-detail]').getAttribute('aria-live'),
     item.route+' selected record detail should be announced when it changes.');
    const filter=page.locator('[data-archive-search]');
    if(await filter.count()){
     await filter.fill('zzzz-no-record-zzzz');
     assert.match((await page.locator('[data-archive-detail]').innerText()),/No (place|case|door) selected/);
     await axe(page,item.route+' empty-search '+viewport.name);
     await filter.fill('');
    }
   }else{
    const next=page.locator('[data-tomorrow-next]');
    await next.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-tomorrow-next')),'',
     'Next-proposal navigation should remain keyboard reachable.');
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
