import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
const port=4352, base='http://127.0.0.1:4352/curioid/';
function makeToneWav(durationSeconds = 0.35, sampleRate = 44100) {
  const frames = Math.floor(durationSeconds * sampleRate);
  const bytes = Buffer.alloc(44 + frames * 2);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVE', 8);
  bytes.write('fmt ', 12); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * 2, 28); bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(frames * 2, 40);
  for (let frame = 0; frame < frames; frame += 1) {
    const sample = Math.sin(2 * Math.PI * 440 * frame / sampleRate) * 0.18;
    bytes.writeInt16LE(Math.round(sample * 32767), 44 + frame * 2);
  }
  return bytes;
}
const astro=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(astro,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'});
let output=''; server.stdout.on('data',chunk=>{output+=chunk.toString();}); server.stderr.on('data',chunk=>{output+=chunk.toString();}); let browser;
try {
  let ready=false; for(let i=0;i<60;i++){if(server.exitCode!==null)throw new Error('Astro server exited early.\n'+output);try{const r=await fetch(base,{signal:AbortSignal.timeout(1000)});if(r.ok){ready=true;break;}}catch{}await delay(500);} if(!ready)throw new Error('Astro server did not start.\n'+output);
  browser=await chromium.launch({headless:true}); const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block',acceptDownloads:true}); const page=await context.newPage(); const errors=[]; page.on('pageerror',error=>errors.push(error.message));
  const diagnostics={pageErrors:[],consoleErrors:[],failedRequests:[],badResponses:[]};
  page.on('console',message=>{if(message.type()==='error')diagnostics.consoleErrors.push(message.text());});
  page.on('requestfailed',request=>diagnostics.failedRequests.push({url:request.url(),error:request.failure()?.errorText||'request failed'}));
  page.on('response',response=>{if(response.status()>=400)diagnostics.badResponses.push({url:response.url(),status:response.status()});});
  page.on('pageerror',error=>diagnostics.pageErrors.push(error.message));
  const response=await page.goto(base+'apps/espen-pro/',{waitUntil:'domcontentloaded'}); assert.equal(response?.status(),200);
  await page.waitForFunction(()=>window.CurioidEspenProEditor||document.querySelector('[data-experience-root]')?.dataset.state==='failed',null,{timeout:20000});
  if(!await page.evaluate(()=>Boolean(window.CurioidEspenProEditor))){
    const status=await page.locator('[data-espen-project-status]').textContent().catch(()=>null);
    throw new Error('Espen Pro mount failed before editor readiness. Status: '+status+'. Browser diagnostics: '+JSON.stringify(diagnostics));
  }
  await page.waitForFunction(()=>document.querySelector('[data-espen-project-save]')&&document.querySelector('#stage'));
  assert.equal(await page.evaluate(()=>window.top===window.self),true); assert.equal(await page.locator('iframe').count(),0); assert.equal(await page.title(),'Espen Pro | CURIOID 2.0');
  assert.equal(await page.locator('#stage').isVisible(),true); assert.equal(await page.locator('#recBtn').isVisible(),true); assert.equal(await page.locator('#exportWebmBtn').isVisible(),true);
  const effectLibrary=await page.evaluate(()=>({count:window.FX?.length||0,map:window.FX_BY_ID instanceof Map,mapCount:window.FX_BY_ID?.size||0,shown:document.querySelector('#effectCount')?.textContent||''}));
  assert.equal(effectLibrary.count,61,'Espen Pro did not restore the full effect library.');
  assert.equal(effectLibrary.map,true,'Espen Pro legacy effect lookup map was not restored.');
  assert.equal(effectLibrary.mapCount,61,'Espen Pro effect lookup map is incomplete.');
  assert.equal(await page.evaluate(()=>typeof window.clamp),'function','Espen Pro editor clamp helper was not restored.');
  assert.match(effectLibrary.shown,/61 FX/);
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jz2sAAAAASUVORK5CYII=';
  const decoderProbe=await page.evaluate(async base64=>{
    try{const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();return {ok:true,width:img.naturalWidth,height:img.naturalHeight};}
    catch(error){return {ok:false,error:String(error)};}
  },png);
  assert.equal(decoderProbe.ok,true,'Synthetic PNG did not decode in Chromium: '+JSON.stringify(decoderProbe));
  await page.evaluate(()=>{
    const input=document.querySelector('#fileInput');
    window.__espenFileChangeProbe={attached:Boolean(input),seen:false,files:[]};
    input?.addEventListener('change',event=>{
      window.__espenFileChangeProbe={attached:true,seen:true,files:Array.from(event.target.files||[]).map(file=>({name:file.name,type:file.type,size:file.size}))};
    },{once:true});
  });
  await page.locator('#fileInput').setInputFiles({name:'espen-fixture.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForTimeout(1200);
  const importProbe=await page.evaluate(()=>({
    fileChange:window.__espenFileChangeProbe,
    status:document.querySelector('#statusBar')?.textContent||'',
    clipCount:document.querySelectorAll('.clip').length,
    mediaClips:Array.from(document.querySelectorAll('.clip.media')).map(el=>el.textContent?.trim()||'')
  }));
  console.log('Espen Pro image import probe:',JSON.stringify(importProbe));
  assert.ok(importProbe.status.includes('Imported 1 media item(s) locally.'),'Image import did not complete: '+JSON.stringify(importProbe));
  assert.ok(importProbe.clipCount>=3,'Imported image clip did not appear in the timeline: '+JSON.stringify(importProbe));
  await page.locator('[data-espen-project-title]').fill('Chromium Editor Round Trip'); await page.locator('[data-espen-project-save]').click();
  await page.waitForFunction(()=>document.querySelector('[data-espen-project-status]')?.textContent?.includes('Saved Chromium Editor Round Trip'));
  const saved=await page.evaluate(async()=>{
    const [model,driverModule,appModule,assetModule]=await Promise.all([import('/curioid/src/experiences/espen-pro-project.ts'),import('/curioid/src/lib/storage/driver.ts'),import('/curioid/src/lib/storage/app-storage.ts'),import('/curioid/src/lib/storage/opfs-assets.ts')]);
    const driver=new driverModule.IndexedDbRecordStorageDriver(indexedDB); const storage=appModule.createAppStorage(model.ESPEN_PRO_PROJECT_CONTRACT,driver);
    const record=(await storage.list()).filter(x=>model.validateEspenProProject(x.payload)).find(x=>x.payload.title==='Chromium Editor Round Trip');
    if(!record)throw new Error('Editor project was not saved to its owner store.'); if(record.ownerAppId!=='espen-pro'||record.namespace!=='espen-pro/projects')throw new Error('Project owner boundary changed.');
    if(record.payload.mediaAssets.length!==1)throw new Error('Selected image did not persist to OPFS.');
    const assets=new assetModule.OpfsBinaryAssetStore(); const blob=await assets.get(model.ESPEN_PRO_MEDIA_CONTRACT,record.payload.mediaAssets[0].reference);
    return {id:record.id,title:record.payload.title,clips:record.payload.project.clips.length,mediaType:blob.type,mediaBytes:blob.size,mediaAssets:record.payload.mediaAssets.length};
  });
  assert.equal(saved.title,'Chromium Editor Round Trip'); assert.equal(saved.mediaType,'image/png'); assert.ok(saved.mediaBytes>0);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.CurioidEspenProEditor&&[...document.querySelectorAll('[data-espen-project-picker] option')].some(option=>option.value.startsWith('project-')));
  const savedOption=page.locator('[data-espen-project-picker] option').filter({hasText:'Chromium Editor Round Trip'}); assert.equal(await savedOption.count(),1);
  await page.locator('[data-espen-project-picker]').selectOption(await savedOption.getAttribute('value')); await page.locator('[data-espen-project-open]').click();
  await page.waitForFunction(()=>document.querySelector('[data-espen-project-status]')?.textContent?.includes('Opened Chromium Editor Round Trip'));
  const openStatus=await page.locator('[data-espen-project-status]').textContent();
  assert.ok((openStatus||'').includes('1 media clip segment(s) restored, 0 source file(s) need relinking.'),'Saved image source was not restored on project open: '+String(openStatus));
  const restored=await page.evaluate(()=>{const project=window.CurioidEspenProEditor.getProject(),sources=window.CurioidEspenProEditor.getMediaSources();return {clips:project.clips.length,sourceCount:sources.length,fileName:sources[0]?.fileName,exportRelinkFlag:project.clips.find(x=>x.mediaName==='espen-fixture.png')?.requiresMediaRelink,title:document.querySelector('[data-espen-project-title]')?.value};});
  assert.ok(restored.clips>=3); assert.equal(restored.sourceCount,1); assert.equal(restored.fileName,'espen-fixture.png'); assert.equal(restored.exportRelinkFlag,true); assert.equal(restored.title,'Chromium Editor Round Trip');
  await page.locator('[data-espen-project-new]').click(); assert.equal(await page.locator('[data-espen-project-title]').inputValue(),'Untitled project'); assert.equal(await page.locator('[data-espen-project-picker]').inputValue(),'');

  // Export acceptance uses actual browser media APIs and real downloaded files, not
  // simulated success labels. Screen/camera permission prompts remain a separate device gate.
  await page.locator('#captionEditor').evaluate(element => { element.value = 'CURIOID export acceptance cue'; });
  await page.locator('#addCaption').click();
  const srtDownloadPromise = page.waitForEvent('download', { timeout: 15000 });
  await page.locator('#exportSrtBtn').click();
  const srtDownload = await srtDownloadPromise;
  assert.equal(srtDownload.suggestedFilename(), 'espen-pro-captions.srt');
  const srtPath = await srtDownload.path(); assert.ok(srtPath);
  const srtBytes = await readFile(srtPath);
  assert.match(srtBytes.toString('utf8'), /CURIOID export acceptance cue/);
  assert.match(srtBytes.toString('utf8'), /00:00:00,000 -->/);

  const pngDownloadPromise = page.waitForEvent('download', { timeout: 15000 });
  await page.locator('#exportFrameBtn').click();
  const pngDownload = await pngDownloadPromise;
  assert.equal(pngDownload.suggestedFilename(), 'espen-pro-frame-to-umbra.png');
  const pngPath = await pngDownload.path(); assert.ok(pngPath);
  const pngBytes = await readFile(pngPath);
  assert.deepEqual([...pngBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG export did not create a real PNG file.');
  assert.ok((await stat(pngPath)).size > 100, 'PNG export was unexpectedly empty.');

  await page.evaluate(async () => {
    const editor = window.CurioidEspenProEditor;
    const project = editor.getProject();
    const caption = project.clips.find(clip => clip.track === 'caption');
    if (!caption) throw new Error('The export fixture needs a real caption timeline item.');
    project.duration = 1.2;
    project.clips = [{ ...caption, id: 'webm-export-caption', start: 0, end: 1.2, text: 'A real WebM export.' }];
    await editor.loadProject(project, 'chromium-webm-export.json');
  });
  assert.equal(await page.evaluate(() => typeof HTMLCanvasElement.prototype.captureStream === 'function' && typeof MediaRecorder === 'function'), true,
    'Chromium does not expose the real canvas and MediaRecorder APIs required for WebM export.');
  const webmDownloadPromise = page.waitForEvent('download', { timeout: 45000 });
  await page.locator('#exportWebmBtn').click();
  const webmDownload = await webmDownloadPromise;
  assert.equal(webmDownload.suggestedFilename(), 'espen-pro-video.webm');
  const webmPath = await webmDownload.path(); assert.ok(webmPath);
  assert.ok((await stat(webmPath)).size > 1000, 'WebM export did not produce a non-empty recording.');
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('Export complete'), null, { timeout: 10000 });

  await page.locator('#fileInput').setInputFiles({
    name: 'espen-export-tone.wav', mimeType: 'audio/wav', buffer: makeToneWav(),
  });
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('Imported 1 media item(s) locally.'), null, { timeout: 15000 });
  assert.ok(await page.locator('.clip').count() >= 2, 'The decoded audio file did not enter the real timeline.');
  const wavDownloadPromise = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('#exportWavBtn').click();
  const wavDownload = await wavDownloadPromise;
  assert.equal(wavDownload.suggestedFilename(), 'espen-pro-audio-mix.wav');
  const wavPath = await wavDownload.path(); assert.ok(wavPath);
  const wavBytes = await readFile(wavPath);
  assert.equal(wavBytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wavBytes.toString('ascii', 8, 12), 'WAVE');
  assert.ok((await stat(wavPath)).size > 44, 'WAV export did not contain PCM audio frames.');
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('Exported 1 imported audio track(s)'), null, { timeout: 10000 });
  console.log('Espen Pro exports acceptance passed:', JSON.stringify({
    webmBytes: (await stat(webmPath)).size, wavBytes: (await stat(wavPath)).size,
    srtBytes: srtBytes.length, pngBytes: pngBytes.length,
    exports: ['WebM/MediaRecorder', 'WAV/OfflineAudioContext', 'SRT captions', 'PNG frame'],
  }));

  await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(100);
  const mobile=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,page:document.documentElement.scrollWidth,controls:!!document.querySelector('[data-espen-project-save]')?.getClientRects().length,stage:!!document.querySelector('#stage')?.getClientRects().length}));
  assert.equal(mobile.page,mobile.viewport,'Espen Pro page has horizontal overflow on phone.'); assert.equal(mobile.controls,true); assert.equal(mobile.stage,true); assert.deepEqual(diagnostics.pageErrors,[]);
  console.log('Espen Pro top-level editor acceptance passed:',JSON.stringify({saved,restored,mobile,topLevelCaptureContext:'passed'})); await context.close();
} catch(error) { console.error('Espen Pro editor verification failed.\n'+output); throw error; }
finally { await browser?.close(); if(server.exitCode===null){try{if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGTERM');else server.kill('SIGTERM');}catch{} const done=await Promise.race([new Promise(resolve=>server.once('exit',()=>resolve(true))),delay(5000).then(()=>false)]); if(!done&&server.exitCode===null){try{if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGKILL');else server.kill('SIGKILL');}catch{}}}}
