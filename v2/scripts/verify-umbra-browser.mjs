import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port=4336;
const baseUrl=`http://127.0.0.1:${port}/curioid/`;
const astroBin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(astroBin,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{
  cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32',
});
let serverOutput='';
server.stdout.on('data',chunk=>{serverOutput+=chunk.toString();});
server.stderr.on('data',chunk=>{serverOutput+=chunk.toString();});
let browser;

async function getAllRecords(page){
  return page.evaluate(async()=>{
    const request=indexedDB.open('curioid-v2-storage-v1');
    const db=await new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    if(!db.objectStoreNames.contains('records')){db.close();return[];}
    const transaction=db.transaction('records','readonly');
    const rows=await new Promise((resolve,reject)=>{
      const read=transaction.objectStore('records').getAll();
      read.onsuccess=()=>resolve(read.result||[]);
      read.onerror=()=>reject(read.error);
    });
    db.close();
    return rows;
  });
}

async function getRecord(page,owner,namespace,id){
  return page.evaluate(async({owner,namespace,id})=>{
    const request=indexedDB.open('curioid-v2-storage-v1');
    const db=await new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    const transaction=db.transaction('records','readonly');
    const result=await new Promise((resolve,reject)=>{
      const read=transaction.objectStore('records').get(JSON.stringify([owner,namespace,id]));
      read.onsuccess=()=>resolve(read.result||null);
      read.onerror=()=>reject(read.error);
    });
    db.close();
    return result;
  },{owner,namespace,id});
}

try{
  let ready=false;
  for(let attempt=0;attempt<60;attempt+=1){
    if(server.exitCode!==null)throw new Error(`Astro dev server exited early.\\n${serverOutput}`);
    try{
      const response=await fetch(baseUrl,{signal:AbortSignal.timeout(1000)});
      if(response.ok){ready=true;break;}
    }catch{/* wait for Astro */}
    await delay(500);
  }
  if(!ready)throw new Error(`Astro dev server did not become ready.\\n${serverOutput}`);

  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  const rootResponse=await page.goto(baseUrl,{waitUntil:'domcontentloaded'});
  assert.equal(rootResponse?.status(),200,'The 2.0 test origin did not load.');

  const legacySeed=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');
    canvas.width=64;canvas.height=64;
    const context=canvas.getContext('2d');
    context.fillStyle='#304060';
    context.fillRect(0,0,64,64);
    context.fillStyle='#d8ff4f';
    context.fillRect(10,10,24,24);
    const png=canvas.toDataURL('image/png');
    const project={
      app:'UMBRA_STUDIO',
      version:1,
      doc:{width:64,height:64,name:'Legacy browser recovery'},
      hasArtwork:true,
      adjustments:{brightness:100,contrast:100,saturation:100,hue:0,blur:0,grayscale:0,sepia:0,invert:0},
      layers:[{
        id:'legacy-layer-one',name:'Recovered layer',visible:true,opacity:1,blend:'source-over',locked:false,
        textInfo:null,canvas:png,mask:null,
      }],
      storeRevision:4,
    };
    const database=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('curioid-umbra-studio-v1',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('documents');
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    await new Promise((resolve,reject)=>{
      const transaction=database.transaction('documents','readwrite');
      transaction.objectStore('documents').put(project,'active');
      transaction.oncomplete=resolve;
      transaction.onerror=()=>reject(transaction.error);
    });
    database.close();
    localStorage.setItem('curioid-umbra-appearance-v1','violet');
    localStorage.setItem('curioid-umbra-arcade-scores-v1',JSON.stringify({circle:93.5,one:88.2}));
    return {
      project,
      appearance:localStorage.getItem('curioid-umbra-appearance-v1'),
      scores:localStorage.getItem('curioid-umbra-arcade-scores-v1'),
    };
  });

  const response=await page.goto(baseUrl+'apps/umbra/',{waitUntil:'domcontentloaded'});
  assert.equal(response?.status(),200,'The standalone UMBRA 2.0 route did not return HTTP 200.');
  await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true',null,{timeout:15000});
  await page.waitForSelector('[data-umbra-migration]',{timeout:15000});
  assert.equal(await getRecord(page,'umbra-os','umbra-os/workspace','active'),null,
    'UMBRA must not copy the legacy project before explicit owner approval.');
  assert.equal(await getRecord(page,'umbra-os','umbra-os/workspace','preferences'),null,
    'UMBRA must not copy legacy preferences before explicit owner approval.');
  assert.equal((await getAllRecords(page)).filter(record=>record.ownerAppId==='umbra-os').length,0,
    'Opening the migration choice must not create profile or rollback records.');
  await page.locator('[data-umbra-migration-import]').click();
  await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true'
    &&document.querySelector('[data-umbra-migration]')===null,null,{timeout:20000});
  await page.waitForSelector('.umbra-os[data-theme="violet"]',{timeout:15000});
  await page.waitForFunction(()=>{
    const title=document.querySelector('[data-u-doc-title]')?.textContent||'';
    const layers=document.querySelector('[data-u-layer-count]')?.textContent||'';
    return title.includes('Legacy browser recovery')&&layers.trim()==='01';
  },null,{timeout:15000});

  const initialStatus=await page.locator('[data-u-save-status]').textContent();
  assert.ok(initialStatus,'UMBRA did not render its save status.');
  const documentRecord=await getRecord(page,'umbra-os','umbra-os/workspace','active');
  assert.equal(documentRecord?.ownerAppId,'umbra-os');
  assert.equal(documentRecord?.namespace,'umbra-os/workspace');
  assert.equal(documentRecord?.payload?.app,'UMBRA_STUDIO');
  assert.equal(documentRecord?.payload?.doc?.name,'Legacy browser recovery');
  assert.equal(documentRecord?.payload?.layers?.[0]?.name,'Recovered layer');
  assert.equal(documentRecord?.payload?.storeRevision,4);

  const preferences=await getRecord(page,'umbra-os','umbra-os/workspace','preferences');
  assert.equal(preferences?.ownerAppId,'umbra-os');
  assert.equal(preferences?.payload?.values?.['curioid-umbra-appearance-v1'],'violet');
  assert.deepEqual(JSON.parse(preferences?.payload?.values?.['curioid-umbra-arcade-scores-v1']||'{}'),{circle:93.5,one:88.2});
  const migrationSafety=(await getAllRecords(page)).filter(record=>record.ownerAppId==='umbra-os'&&record.id.startsWith('migration-safety-'));
  assert.equal(migrationSafety.length,2,'Project and preferences imports must each have a separate same-owner rollback copy.');
  const projectSafety=migrationSafety.find(record=>record.payload.destinationRecordId==='active');
  const preferenceSafety=migrationSafety.find(record=>record.payload.destinationRecordId==='preferences');
  assert.ok(projectSafety&&preferenceSafety);
  assert.equal(projectSafety.payload.format,'curioid-owner-migration-safety');
  assert.equal(projectSafety.payload.ownerAppId,'umbra-os');
  assert.equal(projectSafety.payload.sourceSnapshot?.database,'curioid-umbra-studio-v1');
  assert.equal(projectSafety.payload.sourceSnapshot?.value?.doc?.name,'Legacy browser recovery');
  assert.equal(preferenceSafety.payload.sourceSnapshot?.appearance,'violet');
  assert.equal(preferenceSafety.payload.sourceSnapshot?.arcade,legacySeed.scores);

  const untouchedLegacy=await page.evaluate(async()=>{
    const database=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('curioid-umbra-studio-v1',1);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    const saved=await new Promise((resolve,reject)=>{
      const transaction=database.transaction('documents','readonly');
      const read=transaction.objectStore('documents').get('active');
      read.onsuccess=()=>resolve(read.result);
      read.onerror=()=>reject(read.error);
    });
    database.close();
    return {
      projectName:saved?.doc?.name,
      layerName:saved?.layers?.[0]?.name,
      revision:saved?.storeRevision,
      appearance:localStorage.getItem('curioid-umbra-appearance-v1'),
      scores:localStorage.getItem('curioid-umbra-arcade-scores-v1'),
    };
  });
  assert.equal(untouchedLegacy.projectName,'Legacy browser recovery');
  assert.equal(untouchedLegacy.layerName,'Recovered layer');
  assert.equal(untouchedLegacy.revision,4);
  assert.equal(untouchedLegacy.appearance,legacySeed.appearance);
  assert.equal(untouchedLegacy.scores,legacySeed.scores);

  await page.evaluate(()=>{
    window.__umbraSaveEvents=[];
    window.addEventListener('curioid:umbra-save-state',event=>{
      window.__umbraSaveEvents.push(event.detail);
    });
  });
  await page.locator('.umbra-os [data-u-action="add-layer"]').first().click();
  await page.waitForFunction(()=>document.querySelector('[data-u-layer-count]')?.textContent?.trim()==='02');
  await page.waitForFunction(()=>{
    const status=document.querySelector('[data-u-save-status]')?.textContent?.trim()||'';
    return ['AUTOSAVED','SAVE UNAVAILABLE','CONFLICT / RELOAD','RECOVERY / CONFLICT','RECOVERY LOCKED','EXPORT TO SAVE'].includes(status);
  },null,{timeout:18000}).catch(()=>undefined);
  const autosaveDiagnostics=await page.evaluate(()=>{
    const saveStatus=document.querySelector('[data-u-save-status]')?.textContent?.trim()||'';
    const message=document.querySelector('[data-u-status]')?.textContent?.trim()||'';
    const documentState=document.querySelector('[data-u-doc-state]')?.textContent?.trim()||'';
    return {saveStatus,message,documentState,events:window.__umbraSaveEvents||[]};
  });
  const edited=await getRecord(page,'umbra-os','umbra-os/workspace','active');
  assert.equal(autosaveDiagnostics.saveStatus,'AUTOSAVED',
    `UMBRA did not autosave the added layer. UI: ${JSON.stringify(autosaveDiagnostics)}. Stored record revision: ${edited?.payload?.storeRevision ?? 'missing'}. Browser errors: ${JSON.stringify(pageErrors)}.`);
  assert.equal(edited?.payload?.layers?.length,2,'A new image layer did not persist into the 2.0 owner record.');
  assert.ok(edited.updatedAt>documentRecord.updatedAt,'The project storage revision did not advance after an edit.');
  assert.ok(edited.payload.storeRevision>documentRecord.payload.storeRevision,'The UMBRA revision counter did not advance.');

  await page.locator('.umbra-os [data-u-launch="export"]').first().click();
  const exportWindow=page.locator('.umbra-window[data-u-window="export"]');
  await exportWindow.waitFor({state:'visible',timeout:5000});
  const exportButton=exportWindow.locator('[data-u-action="export-project"]');
  await exportButton.waitFor({state:'visible',timeout:5000});
  const [download]=await Promise.all([
    page.waitForEvent('download',{timeout:8000}),
    exportButton.click(),
  ]);
  assert.match(download.suggestedFilename(),/\.umbra$/i,'UMBRA did not export its editable layered project.');

  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true',null,{timeout:15000});
  await page.waitForSelector('.umbra-os[data-theme="violet"]',{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('[data-u-layer-count]')?.textContent?.trim()==='02',null,{timeout:15000});
  assert.equal((await page.locator('[data-u-doc-title]').textContent())?.includes('Legacy browser recovery'),true);

  const finalLegacy=await page.evaluate(async()=>{
    const database=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('curioid-umbra-studio-v1',1);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    const saved=await new Promise((resolve,reject)=>{
      const transaction=database.transaction('documents','readonly');
      const read=transaction.objectStore('documents').get('active');
      read.onsuccess=()=>resolve(read.result);
      read.onerror=()=>reject(read.error);
    });
    database.close();
    return {name:saved?.doc?.name,revision:saved?.storeRevision,appearance:localStorage.getItem('curioid-umbra-appearance-v1'),scores:localStorage.getItem('curioid-umbra-arcade-scores-v1')};
  });
  assert.equal(finalLegacy.name,'Legacy browser recovery');
  assert.equal(finalLegacy.revision,4);
  assert.equal(finalLegacy.appearance,legacySeed.appearance);
  assert.equal(finalLegacy.scores,legacySeed.scores);
  assert.deepEqual(pageErrors,[],'UMBRA raised uncaught browser errors.');

  console.log('UMBRA 2.0 Chromium acceptance passed: read-only legacy project/preferences migration, isolated app-owned save, layer edit/autosave, editable project export, reload recovery and unchanged legacy records/preferences.');
  await context.close();

  // Start fresh: previous preferences stay in their legacy keys and are not copied.
  const freshContext=await browser.newContext({viewport:{width:1100,height:800}});
  const freshPage=await freshContext.newPage();
  await freshPage.addInitScript(()=>{
    localStorage.setItem('curioid-umbra-appearance-v1','ice');
    localStorage.setItem('curioid-umbra-arcade-scores-v1','{"fresh":72}');
  });
  const freshResponse=await freshPage.goto(baseUrl+'apps/umbra/',{waitUntil:'domcontentloaded'});
  assert.equal(freshResponse?.status(),200);
  await freshPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await freshPage.waitForSelector('[data-umbra-migration]');
  assert.equal(await getRecord(freshPage,'umbra-os','umbra-os/workspace','preferences'),null);
  await freshPage.locator('[data-umbra-migration-fresh]').click();
  await freshPage.waitForFunction(()=>document.querySelector('[data-umbra-migration]')===null);
  assert.equal(await getRecord(freshPage,'umbra-os','umbra-os/workspace','preferences'),null,
    'Starting fresh must not create an imported preferences record.');
  const freshSource=await freshPage.evaluate(()=>({
    appearance:localStorage.getItem('curioid-umbra-appearance-v1'),
    arcade:localStorage.getItem('curioid-umbra-arcade-scores-v1'),
  }));
  assert.equal(freshSource.appearance,'ice');
  assert.equal(freshSource.arcade,'{"fresh":72}');
  assert.equal((await getAllRecords(freshPage)).some(record=>record.id.startsWith('migration-safety-')),false);
  await freshContext.close();

  // Stale preferences: changes after preview must be refused before destination or safety writes.
  const staleContext=await browser.newContext({viewport:{width:1100,height:800}});
  const stalePage=await staleContext.newPage();
  await stalePage.addInitScript(()=>{
    localStorage.setItem('curioid-umbra-appearance-v1','violet');
    localStorage.setItem('curioid-umbra-arcade-scores-v1','{"old":30}');
  });
  const staleResponse=await stalePage.goto(baseUrl+'apps/umbra/',{waitUntil:'domcontentloaded'});
  assert.equal(staleResponse?.status(),200);
  await stalePage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await stalePage.waitForSelector('[data-umbra-migration]');
  await stalePage.evaluate(()=>localStorage.setItem('curioid-umbra-appearance-v1','signal'));
  await stalePage.locator('[data-umbra-migration-import]').click();
  await stalePage.waitForFunction(()=>document.querySelector('[data-umbra-migration-status]')?.textContent?.includes('changed after review'));
  assert.equal(await getRecord(stalePage,'umbra-os','umbra-os/workspace','preferences'),null);
  assert.equal((await getAllRecords(stalePage)).filter(record=>record.ownerAppId==='umbra-os'&&record.id.startsWith('migration-safety-')).length,0);
  assert.equal(await stalePage.evaluate(()=>localStorage.getItem('curioid-umbra-appearance-v1')),'signal');
  await stalePage.locator('[data-umbra-migration-fresh]').click();
  await stalePage.waitForFunction(()=>document.querySelector('[data-umbra-migration]')===null);
  assert.equal(await stalePage.evaluate(()=>localStorage.getItem('curioid-umbra-appearance-v1')),'signal');
  await staleContext.close();

  // A malformed preference key is preserved and disclosed, while a separately valid
  // preference can still be imported through its owner-approved transform.
  const partialContext=await browser.newContext({viewport:{width:1100,height:800}});
  const partialPage=await partialContext.newPage();
  const malformedArcade='{"broken":';
  await partialPage.addInitScript(raw=>{
    localStorage.setItem('curioid-umbra-appearance-v1','amber');
    localStorage.setItem('curioid-umbra-arcade-scores-v1',raw);
  },malformedArcade);
  const partialResponse=await partialPage.goto(baseUrl+'apps/umbra/',{waitUntil:'domcontentloaded'});
  assert.equal(partialResponse?.status(),200);
  await partialPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await partialPage.waitForSelector('[data-umbra-migration]');
  assert.match(await partialPage.locator('[data-umbra-migration]')?.textContent()||'',/arcade score record is malformed/i);
  await partialPage.locator('[data-umbra-migration-import]').click();
  await partialPage.waitForFunction(()=>document.querySelector('[data-umbra-migration]')===null,null,{timeout:20000});
  const partialPreferences=await getRecord(partialPage,'umbra-os','umbra-os/workspace','preferences');
  assert.equal(partialPreferences?.payload?.values?.['curioid-umbra-appearance-v1'],'amber');
  assert.equal(partialPreferences?.payload?.values?.['curioid-umbra-arcade-scores-v1'],undefined,
    'Malformed legacy arcade scores must not be copied into the new preference record.');
  const partialSafety=(await getAllRecords(partialPage)).find(record=>
    record.ownerAppId==='umbra-os'&&record.id.startsWith('migration-safety-'));
  assert.equal(partialSafety?.payload?.sourceSnapshot?.arcade,malformedArcade,
    'The exact malformed original bytes must be preserved in the same-owner rollback snapshot.');
  assert.equal(await partialPage.evaluate(()=>localStorage.getItem('curioid-umbra-appearance-v1')),'amber');
  assert.equal(await partialPage.evaluate(()=>localStorage.getItem('curioid-umbra-arcade-scores-v1')),malformedArcade);
  await partialContext.close();
}catch(error){
  console.error(`UMBRA 2.0 browser verification failed.\\n${serverOutput}`);
  throw error;
}finally{
  await browser?.close();
  if(server.exitCode===null){
    try{
      if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGTERM');
      else server.kill('SIGTERM');
    }catch{/* process may already be stopped */}
    const exited=await Promise.race([
      new Promise(resolve=>server.once('exit',()=>resolve(true))),
      delay(5000).then(()=>false),
    ]);
    if(!exited&&server.exitCode===null){
      try{
        if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGKILL');
        else server.kill('SIGKILL');
      }catch{/* best effort */}
    }
  }
}
