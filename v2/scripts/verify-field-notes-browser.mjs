import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';

const port=4345,base='http://127.0.0.1:'+port+'/curioid/',bin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(bin,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'});
let output='';server.stdout.on('data',x=>output+=x.toString());server.stderr.on('data',x=>output+=x.toString());let browser;
async function ready(url){for(let i=0;i<60;i++){if(server.exitCode!==null)throw new Error('Astro exited early. '+output);try{const r=await fetch(url,{signal:AbortSignal.timeout(1000)});if(r.ok)return;}catch{}await delay(500);}throw new Error('Astro did not start. '+output);}
async function stored(page){return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('curioid-v2-storage-v1');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('records')){db.close();resolve([]);return;}const tx=db.transaction('records','readonly'),q=tx.objectStore('records').getAll();q.onsuccess=()=>{const values=q.result;db.close();resolve(values);};q.onerror=()=>{db.close();reject(q.error);};};}));}
async function seed(context,{mode,receipt,rawOverride}){
 const value=rawOverride!==undefined?rawOverride:JSON.stringify({version:1,mode,notes:receipt?[{eventId:'registry:unclaimed-receipt:001',sourceProjectId:'spark-palace',status:'discovered',discoveredAt:Date.now()-1000,updatedAt:Date.now()-500}]:[],updatedAt:Date.now()});
 await context.addInitScript(({key,value})=>{if(window.top!==window.self)return;try{window.localStorage.setItem(key,value);}catch{}},{key:'curioid-anomaly-state-v1',value});
}
async function openFieldNotes(page){
 const response=await page.goto(base+'apps/field-notes/',{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200,'The stable Field Notes compatibility route must remain available.');
 await page.waitForFunction(()=>location.pathname.endsWith('/apps/doors98/')&&new URL(location.href).searchParams.get('module')==='field-notes');
 await page.waitForFunction(()=>document.querySelector('[data-sandbox-root]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-placement]')?.dataset.ready==='true',
  null,{timeout:15000});
 const placement=await page.locator('[data-sandbox-module-placement]').textContent();
 if(placement!=='INSTALLED IN THIS SANDBOX'){
  await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-shelf]')?.hidden===false);
  assert.equal(placement,'NOT INSTALLED','An unreadable module placement must not be silently replaced.');
  await page.locator('[data-sandbox-module-install]:visible').click();
  await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-placement]')?.textContent==='INSTALLED IN THIS SANDBOX');
  await page.waitForFunction(()=>{
   const button=document.querySelector('[data-sandbox-module-open]');
   return button instanceof HTMLButtonElement && !button.disabled && !button.hidden;
  });
  await page.locator('[data-sandbox-module-open]:visible').click();
 }else{
  // Existing placements auto-open from the compatibility route. Wait for
  // the final module view instead of clicking during the shelf-to-view transition.
  await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-view]')?.hidden===false,
   null,{timeout:15000});
 }
 await page.waitForFunction(()=>document.querySelector('[data-sandbox-module-mount]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-count]'));
}
const oldKeys=['curioid-anomaly-state-v1'];
try{
 await ready(base+'apps/field-notes/');
 browser=await chromium.launch({headless:true});

 // Valid migration, discovery-level change, Room 00-59 filing, export and reload.
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
 await seed(context,{mode:'subtle',receipt:true});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await openFieldNotes(page);
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===false);
 assert.equal(await page.locator('[data-field-notes-count]').textContent(),'IMPORT PENDING');
 const pendingSnapshot=await page.evaluate(()=>window.CurioidAnomalies?.snapshot());
 assert.equal(pendingSnapshot?.migrationPending,true);
 assert.equal(pendingSnapshot?.notes.length,0,'Unapproved legacy notes must not be exposed through the shared Field Notes API.');
 assert.equal(pendingSnapshot?.mode,'off','Discovery mode must stay off until the owner chooses how to handle the legacy notebook.');
 const initialRaw=await page.evaluate(key=>localStorage.getItem(key),oldKeys[0]);
 const initial=JSON.parse(initialRaw);
 assert.equal(initial.mode,'subtle');assert.equal(initial.notes[0].eventId,'registry:unclaimed-receipt:001');
 assert.equal((await stored(page)).filter(record=>record.ownerAppId==='field-notes').length,0,
  'Opening Field Notes must not copy the legacy notebook before owner approval.');
 await page.locator('[data-field-notes-import]').click();
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===true
  &&document.querySelector('[data-field-notes-count]')?.textContent?.includes('1'),null,{timeout:15000});
 let records=(await stored(page)).filter(record=>record.ownerAppId==='field-notes');
 assert.equal(records.length,2,'Import must create one Field Notes profile and one same-owner rollback record.');
 const profile=records.find(record=>record.id==='state');
 const safety=records.find(record=>record.id.startsWith('migration-safety-'));
 assert.equal(profile?.namespace,'field-notes/notes');
 assert.equal(profile?.payload.notes[0].eventId,'registry:unclaimed-receipt:001');
 assert.equal(profile?.payload.source,'legacy-read-only-migration-v1',
  'An imported Field Notes profile must retain explicit legacy provenance.');
 assert.ok(safety,'A durable Field Notes rollback record must be saved before accepting the import.');
 assert.equal(safety.payload.format,'curioid-owner-migration-safety');
 assert.equal(safety.payload.ownerAppId,'field-notes');
 assert.equal(safety.payload.destinationRecordId,'state');
 assert.equal(safety.payload.sourceSnapshot?.key,'curioid-anomaly-state-v1');
 assert.equal(safety.payload.sourceSnapshot?.rawValue,initialRaw);
 assert.equal(safety.payload.previousDestinationRecord,null);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),oldKeys[0]),initialRaw);

 await page.locator('[data-field-notes-mode]').selectOption('curious');
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-status]')?.textContent?.includes('Discovery level saved'));
 assert.equal((await stored(page)).find(record=>record.ownerAppId==='field-notes'&&record.id==='state').payload.mode,'curious');
 assert.equal((await stored(page)).find(record=>record.ownerAppId==='field-notes'&&record.id==='state').payload.source,
  'legacy-read-only-migration-v1','Ordinary updates must not erase the original migration provenance.');

 assert.equal((await page.goto(base+'apps/missing-minutes/',{waitUntil:'domcontentloaded'}))?.status(),200);
 await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-archive-count]')?.textContent?.includes('UNLISTED')||document.querySelector('[data-archive-index="24"]'));
 assert.equal(await page.locator('[data-archive-index="24"]').count(),1,'Room 00-59 appears only after receipt prerequisite plus Curious mode.');
 await page.locator('[data-archive-index="24"]').click();
 assert.equal(await page.locator('[data-archive-detail]').innerText().then(text=>text.includes('MM-0059')),true);
 await page.locator('[data-archive-field-note]').click();
 await page.waitForFunction(()=>document.querySelector('[data-archive-detail]')?.textContent?.includes('Room 00-59 was filed in Field Notes'));
 records=(await stored(page)).filter(record=>record.ownerAppId==='field-notes');
 assert.equal(records.length,2,'The profile and original rollback record must remain owner-scoped.');
 assert.ok(records.find(record=>record.id==='state').payload.notes.some(note=>note.eventId==='registry:room-00-59:001'));
 assert.deepEqual(await page.evaluate(key=>localStorage.getItem(key),oldKeys[0]),initialRaw);
 assert.equal((await stored(page)).filter(record=>record.ownerAppId==='missing-minutes').length,0,'The unlisted story clue is filed only in Field Notes, not the ordinary Missing Minutes claims store.');

 await openFieldNotes(page);
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-count]')?.textContent?.includes('2'));
 assert.equal(await page.locator('[data-field-note-id="registry:room-00-59:001"]').count(),1);
 await page.locator('[data-note-read="registry:room-00-59:001"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-field-note-id="registry:room-00-59:001"] .field-note-state')?.textContent==='READ');
 const downloadPromise=page.waitForEvent('download');
 await page.locator('[data-field-notes-export]').click();
 const download=await downloadPromise;
 assert.ok(download.suggestedFilename().startsWith('curioid-field-notes-'));
 const exportPath=path.join(tmpdir(),'curioid-field-notes-browser-test.json');
 await download.saveAs(exportPath);
 const exported=JSON.parse(await readFile(exportPath,'utf8'));
 assert.ok(exported.notes.some(note=>note.eventId==='registry:room-00-59:001'&&note.status==='read'));
 await rm(exportPath,{force:true});
 await page.locator('[data-note-archive="registry:room-00-59:001"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-count]')?.textContent?.includes('1'));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 await page.waitForFunction(()=>document.querySelector('[data-field-notes-count]')?.textContent?.includes('1'));
 assert.equal(await page.locator('[data-field-note-id="registry:room-00-59:001"]').count(),0);
 assert.deepEqual(await page.evaluate(key=>localStorage.getItem(key),oldKeys[0]),initialRaw);
 assert.deepEqual(errors,[]);
 await context.close();

 // No receipt prerequisite: high discovery mode alone must not reveal Room 00-59.
 const noReceipt=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await seed(noReceipt,{mode:'deep-explorer',receipt:false});
 const noReceiptPage=await noReceipt.newPage();
 await openFieldNotes(noReceiptPage);
 await noReceiptPage.locator('[data-field-notes-import]').click();
 await noReceiptPage.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===true);
 await noReceiptPage.goto(base+'apps/missing-minutes/',{waitUntil:'domcontentloaded'});
 await noReceiptPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 assert.equal(await noReceiptPage.locator('[data-archive-index="24"]').count(),0);
 assert.equal((await noReceiptPage.locator('[data-archive-count]').textContent())?.trim(),'24 CASES');
 await noReceipt.close();

 // Subtle mode with the prerequisite: it remains hidden until the user chooses Curious.
 const subtle=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await seed(subtle,{mode:'subtle',receipt:true});
 const subtlePage=await subtle.newPage();
 await openFieldNotes(subtlePage);
 await subtlePage.locator('[data-field-notes-import]').click();
 await subtlePage.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===true);
 await subtlePage.goto(base+'apps/missing-minutes/',{waitUntil:'domcontentloaded'});
 await subtlePage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 assert.equal(await subtlePage.locator('[data-archive-index="24"]').count(),0);
 await openFieldNotes(subtlePage);
 await subtlePage.locator('[data-field-notes-mode]').selectOption('curious');
 await subtlePage.waitForFunction(()=>document.querySelector('[data-field-notes-status]')?.textContent?.includes('Discovery level saved'));
 await subtlePage.goto(base+'apps/missing-minutes/',{waitUntil:'domcontentloaded'});
 await subtlePage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 assert.equal(await subtlePage.locator('[data-archive-index="24"]').count(),1);
 await subtle.close();

 // Fresh start: the old notebook is not imported and no import rollback record is created.
 const freshContext=await browser.newContext({viewport:{width:900,height:800},serviceWorkers:'block'});
 await seed(freshContext,{mode:'curious',receipt:true});
 const freshPage=await freshContext.newPage();
 await openFieldNotes(freshPage);
 const freshLegacy=await freshPage.evaluate(key=>localStorage.getItem(key),oldKeys[0]);
 await freshPage.locator('[data-field-notes-fresh]').click();
 await freshPage.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===true);
 const freshRecords=(await stored(freshPage)).filter(record=>record.ownerAppId==='field-notes');
 assert.equal(freshRecords.length,1);
 assert.equal(freshRecords[0].id,'state');
 assert.equal(freshRecords[0].payload.notes.length,0);
 assert.equal(freshRecords[0].payload.mode,'subtle');
 assert.equal(freshRecords[0].payload.source,'2.1-fresh',
  'An explicit fresh start must be distinguishable from a legacy import.');
 assert.equal(await freshPage.evaluate(key=>localStorage.getItem(key),oldKeys[0]),freshLegacy);
 await freshContext.close();

 // Stale source: edits after preview are refused before any destination or safety write.
 const staleContext=await browser.newContext({viewport:{width:900,height:800},serviceWorkers:'block'});
 await seed(staleContext,{mode:'curious',receipt:true});
 const stalePage=await staleContext.newPage();
 await openFieldNotes(stalePage);
 await stalePage.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===false);
 const staleLegacy=JSON.stringify({version:1,mode:'deep-explorer',notes:[],updatedAt:Date.now()});
 await stalePage.evaluate(({key,value})=>localStorage.setItem(key,value),{key:oldKeys[0],value:staleLegacy});
 await stalePage.locator('[data-field-notes-import]').click();
 await stalePage.waitForFunction(()=>document.querySelector('[data-field-notes-migration-message]')?.textContent?.includes('changed after review'));
 assert.equal((await stored(stalePage)).filter(record=>record.ownerAppId==='field-notes').length,0);
 assert.equal(await stalePage.evaluate(key=>localStorage.getItem(key),oldKeys[0]),staleLegacy);
 assert.equal(await stalePage.locator('[data-field-notes-import]').isDisabled(),true);
 await stalePage.locator('[data-field-notes-fresh]').click();
 await stalePage.waitForFunction(()=>document.querySelector('[data-field-notes-migration]')?.hidden===true);
 assert.equal((await stored(stalePage)).filter(record=>record.ownerAppId==='field-notes').length,1);
 assert.equal(await stalePage.evaluate(key=>localStorage.getItem(key),oldKeys[0]),staleLegacy);
 await staleContext.close();

 // Malformed legacy data remains byte-for-byte unchanged and is not migrated as an empty notebook.
 const malformed=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const malformedValue='{broken-field-notes';
 await seed(malformed,{mode:'subtle',receipt:false,rawOverride:malformedValue});
 const malformedPage=await malformed.newPage();
 await openFieldNotes(malformedPage);
 await malformedPage.waitForFunction(()=>document.querySelector('[data-field-notes-list]')?.textContent?.includes('malformed'));
 assert.equal(await malformedPage.locator('[data-field-notes-mode]').isDisabled(),true,'Unreadable original records disable discovery-level changes.');
 assert.equal(await malformedPage.locator('[data-field-notes-export]').isDisabled(),true,'An unreadable notebook must not export an empty replacement as if it were the original.');
 assert.equal(await malformedPage.locator('[data-field-notes-clear]').isDisabled(),true,'A read-only notebook must not offer a destructive clear action.');
 assert.equal((await stored(malformedPage)).filter(record=>record.ownerAppId==='field-notes').length,0);
 assert.equal(await malformedPage.evaluate(key=>localStorage.getItem(key),oldKeys[0]),malformedValue);
 await malformed.close();

 console.log('Field Notes browser checks passed: strict read-only migration, owner-scoped saves, mode/prerequisite-gated Room 00-59, export/read/archive/reload, no-prerequisite protection and malformed-source preservation.');
}catch(error){console.error(error);process.exitCode=1;}
finally{
 if(browser)await browser.close();
 if(server.pid&&server.exitCode===null){if(process.platform==='win32')server.kill();else{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill('SIGTERM');}}}
}
