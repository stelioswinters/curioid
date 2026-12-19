import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const base=(process.env.CURIOID_PREVIEW_URL||'http://127.0.0.1:4321/curioid/').replace(/\/?$/,'/');
const browser=await chromium.launch({headless:true});
const errors=[];
const studios=[
 {id:'color-alchemist',modes:['color-alchemist','palette-extractor','gradient-atlas']},
 {id:'layout-composer',modes:['layout-composer','type-foundry','poster-press']},
 {id:'texture-press',modes:['texture-press','strata-loom','pattern-engine','afterimage-studio','pixel-sort-lab','print-room']},
 {id:'vector-mark-studio',modes:['vector-mark-studio','shape-composer','icon-set-studio']}
];
async function openStudio(context,id){
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(id+': '+error.message));
 page.on('response',response=>{
   if(response.status()>=400&&response.url().includes('/games/creative-studios/'))errors.push(id+' asset failed: '+response.status()+' '+response.url());
 });
 const response=await page.goto(base+'apps/'+id+'/',{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200,id+' route failed.');
 await page.waitForFunction(()=>document.querySelector('.game-frame-window iframe')?.contentDocument?.readyState==='complete');
 const frame=page.frames().find(item=>new URL(item.url()).pathname.endsWith('/games/creative-studios/index.html'));
 assert.ok(frame,id+' did not load the scoped Creative Studios package.');
 await frame.waitForFunction(()=>['ready','error'].includes(document.documentElement.dataset.creativeStudioState||''),null,{timeout:30000});
 const diagnostics=await frame.evaluate(()=>({
   state:document.documentElement.dataset.creativeStudioState||'unset',
   studio:document.documentElement.dataset.creativeStudioId||'',
   error:document.querySelector('#creative-studio-error')?.textContent||'',
   title:document.title,
   scripts:[...document.scripts].map(script=>script.getAttribute('src')).filter(Boolean),
   runtimeAvailable:Boolean(window.CurioidCreativeStudios),
   assetBase:window.CURIOID_PROJECT_ASSET_BASE_URL||'',
   root:document.querySelector('#creative-studio-mount')?.innerHTML.slice(0,500)||''
 }));
 assert.equal(diagnostics.state,'ready',id+' did not initialize correctly: '+JSON.stringify({diagnostics,errors}));
 try {
   await frame.waitForFunction(() => {
     const stage=document.querySelector('[data-workspace-stage]');
     const status=document.querySelector('[data-workspace-status]');
     return Boolean(stage?.firstElementChild)
       && !stage.querySelector('.curioid-workspace-error')
       && status?.textContent?.includes('settings stay with this tool');
   }, null, {timeout:30000});
 } catch (error) {
   const diagnostic=await frame.evaluate(() => {
     const stage=document.querySelector('[data-workspace-stage]');
     const status=document.querySelector('[data-workspace-status]');
     return {
       state:document.documentElement.dataset.creativeStudioState||'unset',
       studio:document.documentElement.dataset.creativeStudioId||'',
       status:status?.textContent||'missing status',
       tabs:[...document.querySelectorAll('[data-workspace-mode]')].map(tab=>({id:tab.dataset.workspaceMode,selected:tab.getAttribute('aria-selected'),disabled:tab.disabled})),
       stageError:stage?.querySelector('.curioid-workspace-error')?.textContent||'',
       stageHtml:stage?.innerHTML.slice(0,2400)||'missing stage',
     };
   });
   throw new Error(id+' workspace mode did not mount: '+JSON.stringify({diagnostic,browserErrors:errors,cause:error?.message||String(error)}));
 }
 return {page,frame};
}
async function seedLegacyAsset(page){
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoWHAAAAOEAeE2qCkcAAAAAElFTkSuQmCC','base64');
 await page.evaluate(async bytes=>{
   const request=indexedDB.open('curioid-kernel-v1',6);
   const db=await new Promise((resolve,reject)=>{
     request.onupgradeneeded=()=>{
       request.result.createObjectStore('artifacts',{keyPath:'id'});
       const index=request.result.createObjectStore('artifact-index',{keyPath:'id'});
       index.createIndex('sourceExperienceId','sourceExperienceId',{unique:false});
     };
     request.onsuccess=()=>resolve(request.result);
     request.onerror=()=>reject(request.error);
   });
   const blob=new Blob([new Uint8Array(bytes)],{type:'image/png'});
   const id='legacy-image-lab-reference';
   const now=new Date().toISOString();
   await new Promise((resolve,reject)=>{
     const tx=db.transaction(['artifacts','artifact-index'],'readwrite');
     tx.objectStore('artifacts').put({id,type:'image/png',title:'Legacy image reference',sourceExperienceId:'texture-press',createdAt:now,updatedAt:now,metadata:{legacy:true},provenance:[],content:{kind:'blob',blob,mediaType:'image/png',size:blob.size}});
     tx.objectStore('artifact-index').put({id,type:'image/png',title:'Legacy image reference',sourceExperienceId:'texture-press',createdAt:now,updatedAt:now,metadata:{legacy:true},mediaType:'image/png',size:blob.size,contentKind:'blob',provenance:[]});
     tx.objectStore('artifact-index').put({id:'foreign-image-lab-reference',type:'image/png',title:'Foreign owner reference',sourceExperienceId:'vector-mark-studio',createdAt:now,updatedAt:now,metadata:{legacy:true},mediaType:'image/png',size:blob.size,contentKind:'blob',provenance:[]});
     tx.objectStore('artifacts').put({id:'foreign-image-lab-reference',type:'image/png',title:'Foreign owner reference',sourceExperienceId:'vector-mark-studio',createdAt:now,updatedAt:now,metadata:{legacy:true},provenance:[],content:{kind:'blob',blob,mediaType:'image/png',size:blob.size}});
     tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
   });
   db.close();
 },Array.from(png));
}
try {
 const desktop=await browser.newContext({viewport:{width:1440,height:950},acceptDownloads:true});
 for(const studio of studios){
   const app=await openStudio(desktop,studio.id);
   for(const mode of studio.modes){
     const tab=app.frame.locator('[data-workspace-mode="'+mode+'"]');
     await tab.click();
     try {
       await app.frame.waitForFunction(id=>{
         const tab=document.querySelector('[data-workspace-mode="'+id+'"]');
         const stage=document.querySelector('[data-workspace-stage]');
         const status=document.querySelector('[data-workspace-status]');
         return tab?.getAttribute('aria-selected')==='true'
           && Boolean(stage?.firstElementChild)
           && !stage.querySelector('.curioid-workspace-error')
           && status?.textContent?.includes('settings stay with this tool');
       },mode,{timeout:30000});
     } catch(error) {
       const diagnostic=await app.frame.evaluate(() => ({
         status:document.querySelector('[data-workspace-status]')?.textContent||'missing status',
         tabs:[...document.querySelectorAll('[data-workspace-mode]')].map(tab=>({id:tab.dataset.workspaceMode,selected:tab.getAttribute('aria-selected'),disabled:tab.disabled})),
         stageError:document.querySelector('[data-workspace-stage] .curioid-workspace-error')?.textContent||'',
         stageHtml:document.querySelector('[data-workspace-stage]')?.innerHTML.slice(0,2400)||'missing stage',
       }));
       throw new Error(studio.id+' mode '+mode+' failed to mount: '+JSON.stringify({diagnostic,browserErrors:errors,cause:error?.message||String(error)}));
     }
     assert.equal(await tab.getAttribute('aria-selected'),'true',studio.id+' did not activate '+mode);
   }
   const saved=await app.frame.evaluate(id=>localStorage.getItem('curioid-workspace-mode-v1:'+id),studio.id);
   assert.equal(saved,studio.modes.at(-1),studio.id+' did not preserve the active mode preference.');
   assert.equal(await app.frame.locator('[data-workspace-stage] .curioid-workspace-error').count(),0,studio.id+' displayed a child-mode error.');
   await app.page.close();
 }
 await desktop.close();

 const assetsContext=await browser.newContext({viewport:{width:1365,height:900},acceptDownloads:true});
 const primer=await assetsContext.newPage();
 await primer.goto(base,{waitUntil:'domcontentloaded'});
 await seedLegacyAsset(primer);
 await primer.close();
 const imageLab=await openStudio(assetsContext,'texture-press');
 const selector=imageLab.frame.locator('[data-image-asset-select]');
 await imageLab.frame.locator('[data-image-asset-shelf] > summary').click();
 await imageLab.frame.waitForFunction(()=>Array.from(document.querySelectorAll('[data-image-asset-select] option')).some(option=>option.textContent?.includes('Legacy image reference')));
 const foreignAssetVisible=await selector.locator('option[value="foreign-image-lab-reference"]').count();
 assert.equal(foreignAssetVisible,0,'Image Lab legacy recovery must not expose another studio\'s asset metadata.');
 const foreignAssetRead=await imageLab.frame.evaluate(async()=>{
   try{
     await window.CurioidWorkshop.run('workshop.inspect-artifact',{artifactId:'foreign-image-lab-reference'},'texture-press');
     return 'unexpectedly returned a foreign artifact';
   }catch(error){return String(error?.message||error);}
 });
 assert.match(foreignAssetRead,/Choose an image from the local Image Lab library/,
   'A guessed foreign legacy asset ID must be rejected before reading its binary payload.');
 await selector.selectOption('legacy-image-lab-reference');
 await imageLab.frame.locator('[data-image-asset-inspect]').click();
 await imageLab.frame.waitForFunction(()=>document.querySelector('[data-image-asset-report]')?.textContent?.includes('Legacy image reference'));
 await imageLab.frame.locator('[data-image-asset-thumbnail]').click();
 await imageLab.frame.waitForFunction(()=>Array.from(document.querySelectorAll('[data-image-asset-select] option')).some(option=>option.textContent?.includes('thumbnail')));
 await imageLab.frame.waitForFunction(()=>{const input=document.querySelector('[data-image-asset-file]');return input&&!input.disabled;});
 const assetReport=imageLab.frame.locator('[data-image-asset-report]');
 const reportBeforeImport=await assetReport.textContent();
 await imageLab.frame.locator('[data-image-asset-file]').setInputFiles({
   name:'creative-studio-import.png',
   mimeType:'image/png',
   buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoWHAAAAOEAeE2qCkcAAAAAElFTkSuQmCC','base64')
 });
 await imageLab.frame.waitForFunction(previous=>{
   const report=document.querySelector('[data-image-asset-report]')?.textContent||'';
   return report!==previous&&!report.startsWith('Validating and importing ')&&!report.startsWith('Refreshing local Image Lab assets');
 },reportBeforeImport,{timeout:30000});
 const importReport=(await assetReport.textContent())||'';
 assert.ok(importReport.includes('creative-studio-import.png is stored locally'),
   'Image Lab import did not complete successfully. Asset shelf report: '+importReport+'; browser errors: '+JSON.stringify(errors));
 await imageLab.frame.waitForFunction(()=>Array.from(document.querySelectorAll('[data-image-asset-select] option')).some(option=>option.textContent?.includes('creative-studio-import.png')));
 const legacyStillPresent=await imageLab.frame.locator('[data-image-asset-select] option').evaluateAll(options=>options.some(option=>option.value==='legacy-image-lab-reference'));
 assert.equal(legacyStillPresent,true,'Legacy asset was changed or removed by the 2.1 importer.');
  const downloadButton=imageLab.frame.locator('[data-image-asset-download]');
  await imageLab.frame.waitForFunction(()=>document.querySelector('[data-image-asset-download]')?.disabled===false);
  const [imageDownload]=await Promise.all([
    imageLab.page.waitForEvent('download'),
    downloadButton.click()
  ]);
  assert.equal(imageDownload.suggestedFilename(),'creative-studio-import.png',
    'Image Lab must export the original file name with the original extension.');
  const imageDownloadPath=await imageDownload.path();
  assert.ok(imageDownloadPath,'Image Lab original export did not create a downloadable file.');
  assert.deepEqual(await readFile(imageDownloadPath),
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoWHAAAAOEAeE2qCkcAAAAAElFTkSuQmCC','base64'),
    'Image Lab export must preserve the exact original image bytes.');
  assert.match((await assetReport.textContent())||'',/complete library archives/,
    'Image Lab must disclose the complete portable archive path.');
  const archiveExportButton=imageLab.frame.locator('[data-image-library-export]');
  const [libraryDownload]=await Promise.all([
    imageLab.page.waitForEvent('download'),
    archiveExportButton.click()
  ]);
  assert.match(libraryDownload.suggestedFilename(),/^curioid-image-lab-library-\d{4}-\d{2}-\d{2}\.json$/);
  const libraryArchivePath=await libraryDownload.path();
  assert.ok(libraryArchivePath,'Image Lab library archive did not download.');
  const libraryArchiveText=await readFile(libraryArchivePath,'utf8');
  const libraryArchive=JSON.parse(libraryArchiveText);
  assert.equal(libraryArchive.format,'curioid-image-lab-library');
  assert.equal(libraryArchive.schemaVersion,1);
  assert.equal(libraryArchive.owner,'texture-press');
  assert.equal(libraryArchive.assetCount,libraryArchive.assets.length);
  assert.ok(libraryArchive.assetCount>=2,'The full archive should include the imported original and existing/derived local image records.');
  assert.equal(libraryArchive.integrity.algorithm,'SHA-256');
  assert.match(libraryArchive.integrity.manifestSha256,/^[a-f0-9]{64}$/);
  for(const item of libraryArchive.assets){
    assert.match(item.sha256,/^[a-f0-9]{64}$/);
    assert.ok(item.size>0);
    assert.ok(item.dataBase64.length>0);
  }
  const archivedOriginal=libraryArchive.assets.find(item=>item.title==='creative-studio-import.png');
  assert.ok(archivedOriginal,'The Image Lab archive omitted the original imported image.');
  assert.equal(archivedOriginal.size,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoWHAAAAOEAeE2qCkcAAAAAElFTkSuQmCC','base64').length);

  const restoreContext=await browser.newContext({viewport:{width:1365,height:900}});
  const restoredImageLab=await openStudio(restoreContext,'texture-press');
  await restoredImageLab.frame.locator('[data-image-asset-shelf] > summary').click();
  await restoredImageLab.frame.waitForFunction(()=>{const report=document.querySelector('[data-image-asset-report]')?.textContent||'';return report.includes('No Image Lab images yet')||report.includes('local Image Lab image');},null,{timeout:30000});
  const archiveInput=restoredImageLab.frame.locator('[data-image-library-archive-file]');
  await archiveInput.setInputFiles({
    name:libraryDownload.suggestedFilename(),
    mimeType:'application/json',
    buffer:Buffer.from(libraryArchiveText,'utf8')
  });
  const restoreReport=restoredImageLab.frame.locator('[data-image-asset-report]');
  await restoredImageLab.frame.waitForFunction(()=>document.querySelector('[data-image-asset-report]')?.textContent?.startsWith('Restored '),null,{timeout:30000});
  const restoreMessage=(await restoreReport.textContent())||'';
  assert.ok(restoreMessage.includes('Restored '+libraryArchive.assetCount+' Image Lab image(s)'));
  assert.ok(restoreMessage.includes('skipped 0 identical image(s)'));
  const restoredAssetCount=await restoredImageLab.frame.locator('[data-image-asset-select] option').count();
  assert.equal(restoredAssetCount,libraryArchive.assetCount+1,'Every archive image must appear in the fresh local library.');
  const restoredOriginal=await restoredImageLab.frame.evaluate(async id=>{
    const item=await window.CurioidKernel.getArtifact(id);
    return item?{title:item.title,owner:item.sourceExperienceId,mediaType:item.content?.mediaType,bytes:Array.from(new Uint8Array(await item.content.blob.arrayBuffer()))}:null;
  },archivedOriginal.id);
  assert.ok(restoredOriginal,'The original Image Lab Blob was not restored.');
  assert.equal(restoredOriginal.title,'creative-studio-import.png');
  assert.equal(restoredOriginal.owner,'texture-press');
  assert.equal(restoredOriginal.mediaType,'image/png');
  assert.deepEqual(Buffer.from(restoredOriginal.bytes),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoWHAAAAOEAeE2qCkcAAAAAElFTkSuQmCC','base64'),
    'Image Lab archive restore must preserve the exact original bytes.');

  await archiveInput.setInputFiles({
    name:libraryDownload.suggestedFilename(),
    mimeType:'application/json',
    buffer:Buffer.from(libraryArchiveText,'utf8')
  });
  await restoredImageLab.frame.waitForFunction(expectedCount=>document.querySelector('[data-image-asset-report]')?.textContent?.includes('skipped '+String(expectedCount)+' identical image(s)'),libraryArchive.assetCount,{timeout:30000});
  const afterDuplicateCount=await restoredImageLab.frame.locator('[data-image-asset-select] option').count();
  assert.equal(afterDuplicateCount,restoredAssetCount,'Importing the same archive twice must be idempotent.');

  const tamperedArchive=JSON.parse(libraryArchiveText);
  const firstEncoded=tamperedArchive.assets[0].dataBase64;
  tamperedArchive.assets[0].dataBase64=(firstEncoded[0]==='A'?'B':'A')+firstEncoded.slice(1);
  await archiveInput.setInputFiles({
    name:'tampered-image-lab-library.json',
    mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(tamperedArchive),'utf8')
  });
  await restoredImageLab.frame.waitForFunction(()=>document.querySelector('[data-image-asset-report]')?.textContent?.includes('integrity check failed'),null,{timeout:30000});
  const afterTamperCount=await restoredImageLab.frame.locator('[data-image-asset-select] option').count();
  assert.equal(afterTamperCount,restoredAssetCount,'A tampered archive must not partially alter the Image Lab library.');
  await restoredImageLab.page.close();
  await restoreContext.close();
 await imageLab.page.close();
 await assetsContext.close();

 const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 for(const studio of studios){
   const app=await openStudio(mobile,studio.id);
   const measurements=await app.frame.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth,stage:Math.round(document.querySelector('[data-workspace-stage]')?.getBoundingClientRect().width||0)}));
   assert.equal(measurements.page,measurements.viewport,studio.id+' overflows horizontally on phone.');
   assert.ok(measurements.stage<=measurements.viewport,studio.id+' workspace exceeds the phone width.');
   await app.page.close();
 }
 await mobile.close();
 assert.deepEqual(errors,[],'Creative Studio browser errors: '+errors.join('\n'));
 console.log('Creative Studios Chromium acceptance passed: four standalone routes, all fifteen preserved modes, saved mode preferences, read-only legacy image recovery, local 2.1 image imports, thumbnails and phone layouts.');
} finally {
 await browser.close();
}
