import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const port=4351,base='http://127.0.0.1:'+port+'/curioid/';
const bin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(bin,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'});
let output='',browser;
server.stdout.on('data',x=>output+=x.toString());server.stderr.on('data',x=>output+=x.toString());

async function ready(url){for(let i=0;i<60;i++){if(server.exitCode!==null)throw new Error('Astro exited early. '+output);try{const r=await fetch(url,{signal:AbortSignal.timeout(1000)});if(r.ok)return;}catch{}await delay(500);}throw new Error('Astro did not start. '+output);}
async function waitMounted(page,label,errors){
 try{
  await page.waitForFunction(()=>{
   const root=document.querySelector('[data-duo-side-room]');
   const status=document.querySelector('[data-side-room-status]');
   return root?.dataset.curioidAppActive==='true'||Boolean(status?.textContent?.includes('could not be opened'));
  },undefined,{timeout:12000});
 }catch(error){
  const state=await page.evaluate(()=>({
   url:location.href,title:document.title,
   active:document.querySelector('[data-duo-side-room]')?.getAttribute('data-curioid-app-active'),
   status:document.querySelector('[data-side-room-status]')?.textContent,
   root:!!document.querySelector('[data-duo-side-room]'),
   scripts:[...document.scripts].map(script=>({src:script.src,type:script.type,hasText:!!script.textContent.trim()})),
   mainText:document.querySelector('main')?.textContent?.slice(0,300),
   bodyText:document.body?.textContent?.slice(0,500),
  }));
  throw new Error(label+' did not mount within 12 seconds. '+String(error)+' DOM='+JSON.stringify(state)+' console='+errors.join(' | '));
 }
 const state=await page.evaluate(()=>({
  active:document.querySelector('[data-duo-side-room]')?.getAttribute('data-curioid-app-active'),
  status:document.querySelector('[data-side-room-status]')?.textContent,
  root:!!document.querySelector('[data-duo-side-room]'),
 }));
 assert.equal(state.active,'true',label+' failed to mount. status='+state.status+' console='+errors.join(' | '));
}
async function seed(context,{mode='curious',room=false}){
 const now=Date.now(),notes=[{eventId:'registry:unclaimed-receipt:001',sourceProjectId:'spark-palace',status:'discovered',discoveredAt:now-4000,updatedAt:now-4000}];
 if(room)notes.push({eventId:'registry:room-00-59:001',sourceProjectId:'missing-minutes',status:'read',discoveredAt:now-2000,updatedAt:now-2000});
 await context.addInitScript(({key,raw})=>{if(window.top!==window.self)return;try{window.localStorage.setItem(key,raw);}catch{}},{key:'curioid-anomaly-state-v1',raw:JSON.stringify({version:1,mode,notes,updatedAt:now})});
}
async function openFieldNotes(page){
 const response=await page.goto(base+'apps/field-notes/',{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200,'The stable Field Notes compatibility route must remain available.');
 await page.waitForFunction(()=>location.pathname.endsWith('/apps/doors98/')&&new URL(location.href).searchParams.get('module')==='field-notes');
 await page.waitForFunction(()=>document.querySelector('[data-sandbox-root]')?.dataset.curioidAppActive==='true');
 const active=await page.locator('[data-sandbox-module-mount]').getAttribute('data-curioid-app-active');
 if(active!=='true'){
  await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-shelf]')?.hidden===false);
  let placement=await page.locator('[data-sandbox-module-placement]').textContent();
  if(placement!=='INSTALLED IN THIS SANDBOX'){
   await page.locator('[data-sandbox-module-install]').click();
   await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-placement]')?.textContent==='INSTALLED IN THIS SANDBOX');
  }
  assert.equal(await page.locator('[data-sandbox-module-open]').isEnabled(),true);
  await page.locator('[data-sandbox-module-open]').click();
 }
 await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-mount]')?.dataset.curioidAppActive==='true');
 await page.locator('[data-field-notes-mode]').waitFor({state:'visible'});
}
async function records(page,owner){return page.evaluate(async value=>await new Promise((resolve,reject)=>{const request=indexedDB.open('curioid-v2-storage-v1');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;if(!db.objectStoreNames.contains('records')){db.close();resolve([]);return;}const tx=db.transaction('records','readonly'),get=tx.objectStore('records').getAll();get.onerror=()=>{db.close();reject(get.error)};get.onsuccess=()=>{const found=get.result.filter(record=>record.ownerAppId===value);db.close();resolve(found)}}}),owner);}

try{
 await ready(base+'apps/duo-side-room/');
 browser=await chromium.launch({headless:true});

 // Missing prerequisite keeps the side-room content locked.
 const locked=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
 await seed(locked,{room:false,mode:'deep-explorer'});
 const lockedPage=await locked.newPage(),lockedErrors=[];
 lockedPage.on('console',message=>{if(message.type()==='error')lockedErrors.push(message.text());});
 lockedPage.on('pageerror',error=>lockedErrors.push(error.message));
 assert.equal((await lockedPage.goto(base+'apps/duo-side-room/',{waitUntil:'domcontentloaded'}))?.status(),200);
 await waitMounted(lockedPage,'Side Room missing-prerequisite state',lockedErrors);
 await lockedPage.waitForSelector('[data-side-room-migration-import]');
 await lockedPage.locator('[data-side-room-migration-import]').click();
 await lockedPage.waitForFunction(()=>document.querySelector('[data-side-room-status]')?.textContent?.includes('has not been filed'));
 assert.equal(await lockedPage.locator('[data-side-room-file]').count(),0);
 assert.equal(await lockedPage.locator('.duo-side-room-paper').count(),0);
 await locked.close();

 // A filed Room 00-59 clue remains locked until the visitor chooses Curious mode.
 const subtle=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await seed(subtle,{room:true,mode:'subtle'});
 const subtlePage=await subtle.newPage(),subtleErrors=[];
 subtlePage.on('console',message=>{if(message.type()==='error')subtleErrors.push(message.text());});
 subtlePage.on('pageerror',error=>subtleErrors.push(error.message));
 await subtlePage.goto(base+'apps/duo-side-room/',{waitUntil:'domcontentloaded'});
 await waitMounted(subtlePage,'Side Room subtle-mode state',subtleErrors);
 await subtlePage.waitForSelector('[data-side-room-migration-import]');
 await subtlePage.locator('[data-side-room-migration-import]').click();
 await subtlePage.waitForFunction(()=>document.querySelector('[data-side-room-status]')?.textContent?.includes('Curious'));
 assert.equal(await subtlePage.locator('[data-side-room-file]').count(),0);
 await subtle.close();

 // Curious mode plus Room 00-59 reveals the actual original bulletin clue.
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
 await seed(context,{room:true,mode:'curious'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 assert.equal((await page.goto(base+'apps/duo-side-room/',{waitUntil:'domcontentloaded'}))?.status(),200);
 await waitMounted(page,'Side Room Curious-mode state',errors);
 const originalLegacy=await page.evaluate(()=>localStorage.getItem('curioid-anomaly-state-v1'));
 await page.waitForSelector('[data-side-room-migration-import]');
 await page.locator('[data-side-room-migration-import]').click();
 await page.waitForSelector('[data-side-room-file]');
 assert.equal(await page.locator('.duo-side-room-paper-title').textContent(),'Room 00-59 · Please leave the light on.');
 assert.equal(await page.locator('[data-side-room-file]').count(),1);
 assert.equal(await page.evaluate(()=>document.querySelector('[data-side-room-board]')?.dataset.sideRoomFiled),'false');

 // Explicit filing saves to Field Notes only.
 await page.locator('[data-side-room-file]').focus();
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('[data-side-room-board]')?.dataset.sideRoomFiled==='true');
 await page.waitForFunction(()=>document.querySelector('[data-side-room-status]')?.textContent?.includes('filed in your notebook'));
 assert.equal(await page.locator('a[href="/curioid/duo.html"]').count(),2);
 const fieldNotesRows=(await records(page,'field-notes'));
 assert.equal(fieldNotesRows.length,2,'The Field Notes profile and same-owner rollback record must both remain in their single owner namespace.');
 assert.ok(fieldNotesRows.some(record=>record.id==='state'));
 assert.ok(fieldNotesRows.some(record=>record.id.startsWith('migration-safety-')));
 assert.equal((await records(page,'duo-side-room')).length,0,'The story clue must not create a second owner or duplicate notebook.');
 assert.equal((await records(page,'duo')).length,0,'The board story must not change DUO game or match storage.');
 assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-anomaly-state-v1')),originalLegacy,'The original notebook migration source must remain unchanged.');
 assert.deepEqual(errors,[]);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-side-room-board]')?.dataset.sideRoomFiled==='true');
 assert.equal(await page.locator('[data-side-room-file]').count(),0);
 assert.equal(await page.locator('a[href="/curioid/duo.html"]').count(),2);
 assert.deepEqual(errors,[]);
 // The saved discovery remains visible after discovery mode is lowered.
 await openFieldNotes(page);
 await page.locator('[data-field-notes-mode]').selectOption('subtle');
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-status]')?.textContent?.includes('Discovery level saved'));
 await page.goto(base+'apps/duo-side-room/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-side-room-board]')?.dataset.sideRoomFiled==='true');
 assert.equal(await page.locator('[data-side-room-file]').count(),0);
 assert.equal(await page.locator('.duo-side-room-paper-title').textContent(),'Room 00-59 · Please leave the light on.');
 assert.deepEqual(errors,[]);
 await context.close();

 console.log('DUO Side Room browser checks passed: prerequisite and mode gating, explicit keyboard filing, Field Notes-only persistence, reload recovery and untouched DUO game storage.');
}catch(error){console.error(error);process.exitCode=1;}
finally{
 if(browser)await browser.close();
 if(server.pid&&server.exitCode===null){if(process.platform==='win32')server.kill();else{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill('SIGTERM');}}}
}
