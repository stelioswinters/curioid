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
async function installEditorVideoProbe(page) {
  await page.evaluate(() => {
    const prototype = HTMLMediaElement.prototype;
    if (!window.__espenVideoSourceProbeInstalled) {
      const descriptor = Object.getOwnPropertyDescriptor(prototype, 'src');
      const durationDescriptor = Object.getOwnPropertyDescriptor(prototype, 'duration');
      if (!descriptor?.get || !descriptor?.set || !durationDescriptor?.get || !durationDescriptor.configurable) {
        throw new Error('The browser does not expose patchable media source and duration properties.');
      }
      Object.defineProperty(prototype, 'src', {
        configurable: descriptor.configurable,
        enumerable: descriptor.enumerable,
        get: descriptor.get,
        set(value) {
          descriptor.set.call(this, value);
          if (this instanceof HTMLVideoElement && typeof value === 'string' && value.startsWith('blob:')) {
            window.__espenVideoElement = this;
            if (window.__espenForceUnknownDurationNextVideo) {
              window.__espenUnknownDurationTarget = this;
              window.__espenForceUnknownDurationNextVideo = false;
            }
          }
        },
      });
      Object.defineProperty(prototype, 'duration', {
        configurable: durationDescriptor.configurable,
        enumerable: durationDescriptor.enumerable,
        get() {
          if (this === window.__espenUnknownDurationTarget) return Infinity;
          return durationDescriptor.get.call(this);
        },
      });
      window.__espenVideoSourceProbeInstalled = true;
    }
    window.__espenVideoElement = null;
    window.__espenUnknownDurationTarget = null;
    window.__espenForceUnknownDurationNextVideo = false;
  });
}
async function waitForEditorVideo(page, minimumReadyState, expectedWidth, timeout) {
  try {
    await page.waitForFunction(({ minimumReadyState, expectedWidth }) => {
      const video = window.__espenVideoElement;
      return video instanceof HTMLVideoElement
        && video.readyState >= minimumReadyState
        && (!expectedWidth || video.videoWidth === expectedWidth);
    }, { minimumReadyState, expectedWidth }, { timeout });
  } catch (error) {
    const state = await page.evaluate(() => {
      const video = window.__espenVideoElement;
      return {
        videoCaptured: video instanceof HTMLVideoElement,
        src: video?.src || '',
        readyState: video?.readyState ?? null,
        networkState: video?.networkState ?? null,
        width: video?.videoWidth ?? 0,
        height: video?.videoHeight ?? 0,
        status: document.querySelector('#statusBar')?.textContent || '',
      };
    });
    throw new Error('Espen Pro relinked video did not reach the expected decoded state: '
      + JSON.stringify(state) + '. ' + String(error instanceof Error ? error.message : error));
  }
}
async function seekEditor(page, seconds) {
  await page.locator('#scrubber').evaluate((element, value) => {
    element.value = String(value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, seconds);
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
  const webmDurationProbe = await page.evaluate(async () => {
    // Minimal finite-size EBML Segment with an Info/TimecodeScale element but no
    // Info/Duration. The helper must insert Duration and update both parent sizes.
    const source = new Uint8Array([
      0x1a,0x45,0xdf,0xa3,0x80,
      0x18,0x53,0x80,0x67,0x8c,
      0x15,0x49,0xa9,0x66,0x87,
      0x2a,0xd7,0xb1,0x83,0x0f,0x42,0x40,
    ]);
    const input = new Blob([source], { type: 'video/webm' });
    const output = await window.CurioidEspenProEditor.repairWebmDuration(input, 3.25);
    const bytes = new Uint8Array(await output.arrayBuffer());
    let durationOffset = -1;
    for (let index = 0; index + 10 < bytes.length; index += 1) {
      if (bytes[index] === 0x44 && bytes[index + 1] === 0x89 && bytes[index + 2] === 0x88) {
        durationOffset = index;
        break;
      }
    }
    if (durationOffset < 0) throw new Error('WebM Duration element was not inserted.');
    const ticks = new DataView(bytes.buffer, bytes.byteOffset + durationOffset + 3, 8).getFloat64(0, false);
    return {
      originalBytes: source.length,
      repairedBytes: bytes.length,
      segmentSize: bytes[9] & 0x7f,
      infoSize: bytes[14] & 0x7f,
      durationSeconds: ticks * 1000000 / 1000000000,
    };
  });
  assert.deepEqual(webmDurationProbe, {
    originalBytes: 22, repairedBytes: 33, segmentSize: 23, infoSize: 18, durationSeconds: 3.25,
  }, 'WebM duration repair must insert a valid big-endian Duration and update finite Segment/Info sizes.');
  console.log('Espen Pro WebM duration metadata regression passed:', JSON.stringify(webmDurationProbe));
  const unknownSegmentProbe = await page.evaluate(async () => {
    // Recorder-produced WebM commonly uses an eight-byte unknown-size Segment VINT.
    const source = new Uint8Array([
      0x1a,0x45,0xdf,0xa3,0x80,
      0x18,0x53,0x80,0x67,0x01,0xff,0xff,0xff,0xff,0xff,0xff,0xff,
      0x15,0x49,0xa9,0x66,0x87,
      0x2a,0xd7,0xb1,0x83,0x0f,0x42,0x40,
    ]);
    const output = await window.CurioidEspenProEditor.repairWebmDuration(
      new Blob([source], { type: 'video/webm' }), 5.5);
    const bytes = new Uint8Array(await output.arrayBuffer());
    let durationOffset = -1;
    for (let index = 0; index + 10 < bytes.length; index += 1) {
      if (bytes[index] === 0x44 && bytes[index + 1] === 0x89 && bytes[index + 2] === 0x88) {
        durationOffset = index;
        break;
      }
    }
    const ticks = durationOffset < 0 ? NaN
      : new DataView(bytes.buffer, bytes.byteOffset + durationOffset + 3, 8).getFloat64(0, false);
    return {
      originalBytes: source.length,
      repairedBytes: bytes.length,
      unknownSegmentSize: bytes[9] === 0x01 && Array.from(bytes.slice(10, 17)).every(byte => byte === 0xff),
      infoSize: bytes[21] & 0x7f,
      durationSeconds: ticks * 1000000 / 1000000000,
    };
  });
  assert.deepEqual(unknownSegmentProbe, {
    originalBytes: 29, repairedBytes: 40, unknownSegmentSize: true,
    infoSize: 18, durationSeconds: 5.5,
  }, 'WebM duration repair must preserve an eight-byte unknown Segment size marker.');
  console.log('Espen Pro WebM unknown-Segment duration regression passed:', JSON.stringify(unknownSegmentProbe));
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
  // Reload creates a fresh browser context; restore the media-duration probe before the WebM import cases.
  await installEditorVideoProbe(page);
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
  assert.equal(await page.locator('body').evaluate(element => element.classList.contains('minimal-mode')), true,
    'Espen Pro should start in Minimal View.');
  await page.locator('#minimalToggleBtn').click();
  await page.waitForFunction(() => !document.body.classList.contains('minimal-mode'));
  assert.equal(await page.locator('#exportSrtBtn').isVisible(), true,
    'Full Studio should reveal advanced export controls.');

  // Exercise an actual motion preset and the visible undo/redo history controls.
  const motionTargetId = await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.track === 'overlay')?.id);
  assert.ok(motionTargetId, 'The starter project needs an overlay clip for motion editing.');
  const beforeMotion = await page.evaluate(id => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === id)?.behavior, motionTargetId);
  const effectChoice = await page.evaluate(id => {
    const current = window.CurioidEspenProEditor.getProject().clips.find(clip => clip.id === id)?.behavior;
    const button = [...document.querySelectorAll('.effect-chip')]
      .find(element => element.dataset.behavior && element.dataset.behavior !== current);
    if (!button) throw new Error('The effect deck has no alternate motion preset.');
    return { id: button.dataset.behavior, label: button.textContent?.trim() || '' };
  }, motionTargetId);
  await page.locator(`.effect-chip[data-behavior="${effectChoice.id}"]`).evaluate(element => {
    const group = element.closest('details');
    if (group) group.open = true;
  });
  await page.locator(`.effect-chip[data-behavior="${effectChoice.id}"]`).click();
  await page.waitForFunction(({ clipId, effectId }) => window.CurioidEspenProEditor
    .getProject().clips.find(clip => clip.id === clipId)?.behavior === effectId,
  { clipId: motionTargetId, effectId: effectChoice.id }, { timeout: 5000 });
  assert.equal(await page.locator('#undoBtn').isEnabled(), true,
    'Applying a motion preset should create an undo step.');
  await page.locator('#undoBtn').click();
  await page.waitForFunction(({ clipId, behavior }) => window.CurioidEspenProEditor
    .getProject().clips.find(clip => clip.id === clipId)?.behavior === behavior,
  { clipId: motionTargetId, behavior: beforeMotion }, { timeout: 5000 });
  assert.equal(await page.locator('#redoBtn').isEnabled(), true,
    'Undoing a motion preset should enable redo.');
  await page.locator('#redoBtn').click();
  await page.waitForFunction(({ clipId, effectId }) => window.CurioidEspenProEditor
    .getProject().clips.find(clip => clip.id === clipId)?.behavior === effectId,
  { clipId: motionTargetId, effectId: effectChoice.id }, { timeout: 5000 });

  // Pin a real keyframe at the playhead, then verify the same history round trip.
  await seekEditor(page, 2);
  await page.locator('#keyX').fill('24');
  await page.locator('#keyY').fill('-12');
  await page.locator('#keyScale').fill('1.4');
  await page.locator('#keyRotation').fill('15');
  await page.locator('#keyOpacity').fill('85');
  await page.locator('#keyEase').selectOption('linear');
  await page.locator('#addKeyframeBtn').click();
  await page.waitForFunction(clipId => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === clipId);
    return clip?.keyframes?.length === 1;
  }, motionTargetId, { timeout: 5000 });
  const pinnedKeyframe = await page.evaluate(id => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === id)?.keyframes?.[0], motionTargetId);
  assert.deepEqual({
    time: pinnedKeyframe.time, x: pinnedKeyframe.x, y: pinnedKeyframe.y,
    scale: pinnedKeyframe.scale, rotation: pinnedKeyframe.rotation,
    opacity: pinnedKeyframe.opacity, easing: pinnedKeyframe.easing,
  }, { time: 1, x: 24, y: -12, scale: 1.4, rotation: 15, opacity: 85, easing: 'linear' });
  await page.locator('#undoBtn').click();
  await page.waitForFunction(clipId => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === clipId)?.keyframes?.length === 0, motionTargetId, { timeout: 5000 });
  await page.locator('#redoBtn').click();
  await page.waitForFunction(clipId => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === clipId)?.keyframes?.length === 1, motionTargetId, { timeout: 5000 });
  console.log('Espen Pro motion editing acceptance passed:', JSON.stringify({
    effect: effectChoice, undoRedo: 'passed', keyframe: pinnedKeyframe,
  }));

  // Explicitly exercise keyframe removal and clear-all, not only history undo/redo.
  await page.locator('#removeKeyframeBtn').click();
  await page.waitForFunction(clipId => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === clipId)?.keyframes?.length === 0, motionTargetId, { timeout: 5000 });
  await seekEditor(page, 2);
  await page.locator('#keyX').fill('18');
  await page.locator('#keyY').fill('9');
  await page.locator('#addKeyframeBtn').click();
  await seekEditor(page, 3);
  await page.locator('#keyX').fill('42');
  await page.locator('#keyY').fill('-16');
  await page.locator('#addKeyframeBtn').click();
  await page.waitForFunction(clipId => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === clipId)?.keyframes?.length === 2, motionTargetId, { timeout: 5000 });
  await page.locator('#clearKeyframesBtn').click();
  await page.waitForFunction(clipId => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === clipId)?.keyframes?.length === 0, motionTargetId, { timeout: 5000 });

  // Exercise all three framing presets and the stage-size presets, including return to HD.
  await page.locator('#revPreset').selectOption('tutorial-focus');
  let framingPreset = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    return { frame: project.frame, color: project.color };
  });
  assert.deepEqual(
    { bg: framingPreset.frame.bg, pad: framingPreset.frame.pad, rad: framingPreset.frame.rad,
      lut: framingPreset.color.lut, exp: framingPreset.color.exp, con: framingPreset.color.con,
      sat: framingPreset.color.sat },
    { bg: 'slate', pad: 24, rad: 10, lut: 'crisp-doc', exp: 104, con: 112, sat: 104 },
  );
  await page.locator('#revPreset').selectOption('warm-creator');
  framingPreset = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    return { frame: project.frame, color: project.color };
  });
  assert.deepEqual(
    { bg: framingPreset.frame.bg, pad: framingPreset.frame.pad, rad: framingPreset.frame.rad,
      lut: framingPreset.color.lut, exp: framingPreset.color.exp, con: framingPreset.color.con,
      sat: framingPreset.color.sat },
    { bg: 'dark', pad: 42, rad: 20, lut: 'warm-studio', exp: 103, con: 104, sat: 112 },
  );
  await page.locator('#revPreset').selectOption('midnight-teal');
  framingPreset = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    return { frame: project.frame, color: project.color };
  });
  assert.deepEqual(
    { bg: framingPreset.frame.bg, pad: framingPreset.frame.pad, rad: framingPreset.frame.rad,
      lut: framingPreset.color.lut, exp: framingPreset.color.exp, con: framingPreset.color.con,
      sat: framingPreset.color.sat },
    { bg: 'midnight', pad: 34, rad: 16, lut: 'teal-cinema', exp: 102, con: 106, sat: 108 },
  );
  await page.locator('#presetSelect').selectOption('1080x1920');
  assert.deepEqual(await page.locator('#stage').evaluate(canvas => ({ width: canvas.width, height: canvas.height })),
    { width: 1080, height: 1920 });
  await page.locator('#presetSelect').selectOption('1280x720');
  assert.deepEqual(await page.locator('#stage').evaluate(canvas => ({ width: canvas.width, height: canvas.height })),
    { width: 1280, height: 720 });

  // Exercise every native overlay variant and the pointer-driven Auto-Zoom callout.
  const overlayTools = [
    ['#addCallout', 'callout', 'Callout'],
    ['#addTitle', 'title', 'Animated title'],
    ['#addLowerThird', 'lower-third', 'Lower third'],
    ['#addBlur', 'blur', 'Blur Box'],
    ['#addSpotlight', 'spotlight', 'Spotlight'],
  ];
  for (const [selector, kind, title] of overlayTools) {
    await page.locator(selector).click();
    const clip = await page.evaluate(() => {
      const clips = window.CurioidEspenProEditor.getProject().clips;
      const item = clips[clips.length - 1];
      return item && { track: item.track, kind: item.kind, title: item.title,
        start: item.start, end: item.end, width: item.w, height: item.h };
    });
    assert.equal(clip.track, 'overlay', selector + ' must create an overlay-track clip.');
    assert.equal(clip.kind, kind, selector + ' created the wrong overlay kind.');
    assert.equal(clip.title, title, selector + ' created the wrong overlay title.');
    assert.ok(clip.end > clip.start && clip.width > 0 && clip.height > 0,
      selector + ' must create a visible, time-bounded overlay.');
  }
  await page.locator('#autoZoomGenBtn').click();
  const autoZoom = await page.evaluate(() => {
    const clips = window.CurioidEspenProEditor.getProject().clips;
    const item = clips[clips.length - 1];
    return item && { track: item.track, kind: item.kind, title: item.title,
      behavior: item.behavior, start: item.start, end: item.end, x: item.x, y: item.y };
  });
  assert.equal(autoZoom.track, 'overlay');
  assert.equal(autoZoom.kind, 'callout');
  assert.equal(autoZoom.title, 'Auto-Zoom Callout');
  assert.equal(autoZoom.behavior, 'focusZoom');
  assert.ok(autoZoom.end > autoZoom.start && Number.isFinite(autoZoom.x) && Number.isFinite(autoZoom.y));
  console.log('Espen Pro keyframe deletion, framing presets and overlay-tool acceptance passed.');

  // Exercise the Audio pane controls and their project-state bindings.
  await page.locator('.tab-btn[data-pane="audioPane"]').click();
  assert.equal(await page.locator('#gainRange').isVisible(), true, 'The Audio pane should reveal master controls.');
  const originalAudioSettings = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    return {
      gain: project.audio.gain,
      fade: project.audio.fade,
      offset: project.frame.audioOffset,
      voiceEq: project.audio.voiceEq,
    };
  });
  const setAudioRange = async (selector, value) => {
    const control = page.locator(selector);
    await control.dispatchEvent('pointerdown');
    await control.evaluate((element, nextValue) => {
      element.value = String(nextValue);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
  };
  await setAudioRange('#gainRange', 127);
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().audio.gain === 127, null, { timeout: 5000 });
  assert.equal((await page.locator('#gainVal').textContent())?.trim(), '127%');
  await page.locator('#undoBtn').click();
  await page.waitForFunction(value => window.CurioidEspenProEditor.getProject().audio.gain === value, originalAudioSettings.gain, { timeout: 5000 });
  await page.locator('#redoBtn').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().audio.gain === 127, null, { timeout: 5000 });

  await setAudioRange('#fadeRange', 1.2);
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().audio.fade === 1.2, null, { timeout: 5000 });
  await setAudioRange('#offsetRange', -0.4);
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().frame.audioOffset === -0.4, null, { timeout: 5000 });
  await page.locator('#voiceEqCheck').uncheck();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().audio.voiceEq === false, null, { timeout: 5000 });
  const editedAudioSettings = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    return {
      gain: project.audio.gain, fade: project.audio.fade,
      offset: project.frame.audioOffset, voiceEq: project.audio.voiceEq,
      gainLabel: document.querySelector('#gainVal')?.textContent?.trim(),
      fadeLabel: document.querySelector('#fadeVal')?.textContent?.trim(),
      offsetLabel: document.querySelector('#offsetVal')?.textContent?.trim(),
    };
  });
  assert.deepEqual({
    gain: editedAudioSettings.gain, fade: editedAudioSettings.fade,
    offset: editedAudioSettings.offset, voiceEq: editedAudioSettings.voiceEq,
  }, { gain: 127, fade: 1.2, offset: -0.4, voiceEq: false });
  assert.equal(editedAudioSettings.gainLabel, '127%');
  assert.equal(editedAudioSettings.fadeLabel, '1.2s');
  assert.equal(editedAudioSettings.offsetLabel, '-0.4s');

  // Reset the controls so later media-export fixtures run with the starter mix.
  await setAudioRange('#gainRange', originalAudioSettings.gain);
  await setAudioRange('#fadeRange', originalAudioSettings.fade);
  await setAudioRange('#offsetRange', originalAudioSettings.offset);
  await page.locator('#voiceEqCheck').check();
  await page.waitForFunction(settings => {
    const project = window.CurioidEspenProEditor.getProject();
    return project.audio.gain === settings.gain
      && project.audio.fade === settings.fade
      && project.frame.audioOffset === settings.offset
      && project.audio.voiceEq === settings.voiceEq;
  }, originalAudioSettings, { timeout: 5000 });

  // Drag the selected overlay on the real canvas and resize it from its corner.
  // Select the topmost overlay that is actually visible at the current playhead.
  // The earlier motion-target overlay is covered by the overlay presets and Auto-Zoom
  // added above, so clicking its coordinates would correctly hit a different clip.
  const stageTargetId = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    const time = Number(document.querySelector('#scrubber').value);
    return [...project.clips].reverse()
      .find(clip => clip.track === 'overlay' && time >= clip.start && time <= clip.end)?.id;
  });
  assert.ok(stageTargetId, 'The stage needs a visible topmost overlay for pointer editing.');

  const readStageGeometry = async () => page.evaluate(clipId => {
    const project = window.CurioidEspenProEditor.getProject();
    const clip = project.clips.find(item => item.id === clipId);
    const canvas = document.querySelector('#stage');
    const rect = canvas.getBoundingClientRect();
    const time = Number(document.querySelector('#scrubber').value);
    const progress = Math.max(0, Math.min(1, (time - clip.start) / Math.max(0.2, clip.end - clip.start)));
    const motion = window.EspenProEngine.transform(clip.behavior || 'none', progress);
    const key = window.EspenProEngine.interpolateKeyframes(clip, time);
    const pad = Number(project.frame.pad) || 0;
    const ox = pad + clip.x + key.x + motion.dx;
    const oy = pad + clip.y + key.y + motion.dy;
    const toScreen = (x, y) => ({
      x: rect.left + x / canvas.width * rect.width,
      y: rect.top + y / canvas.height * rect.height,
    });
    return {
      clip: { x: clip.x, y: clip.y, w: clip.w, h: clip.h, keyX: key.x, keyY: key.y },
      keyframeTime: Math.round(Math.max(0, Math.min(time - clip.start, clip.end - clip.start)) * 1000) / 1000,
      scaleX: rect.width / canvas.width,
      scaleY: rect.height / canvas.height,
      center: toScreen(ox + clip.w / 2, oy + clip.h / 2),
      resize: toScreen(ox + clip.w - 6, oy + clip.h - 6),
    };
  }, stageTargetId);
  const stageBeforeMove = await readStageGeometry();
  await page.mouse.move(stageBeforeMove.center.x, stageBeforeMove.center.y);
  await page.mouse.down();
  await page.mouse.move(
    stageBeforeMove.center.x + 20 * stageBeforeMove.scaleX,
    stageBeforeMove.center.y + 12 * stageBeforeMove.scaleY,
    { steps: 8 },
  );
  await page.mouse.up();
  await page.waitForFunction(({ clipId, keyframeTime, x, y }) => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === clipId);
    const key = clip?.keyframes?.find(item => Math.abs(item.time - keyframeTime) < 0.001);
    return key && Math.abs(key.x - x - 20) < 2 && Math.abs(key.y - y - 12) < 2;
  }, { clipId: stageTargetId, keyframeTime: stageBeforeMove.keyframeTime, x: stageBeforeMove.clip.keyX, y: stageBeforeMove.clip.keyY }, { timeout: 5000 });
  const stageAfterMove = await readStageGeometry();
  await page.mouse.move(stageAfterMove.resize.x, stageAfterMove.resize.y);
  await page.mouse.down();
  await page.mouse.move(
    stageAfterMove.resize.x + 20 * stageAfterMove.scaleX,
    stageAfterMove.resize.y + 12 * stageAfterMove.scaleY,
    { steps: 8 },
  );
  await page.mouse.up();
  await page.waitForFunction(({ clipId, width, height }) => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === clipId);
    return clip && clip.w >= width + 16 && clip.h >= height + 10;
  }, { clipId: motionTargetId, width: stageAfterMove.clip.w, height: stageAfterMove.clip.h }, { timeout: 5000 });
  const stageAfterResize = await page.evaluate(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return { x: clip.x, y: clip.y, w: clip.w, h: clip.h, keyframes: clip.keyframes.length };
  }, motionTargetId);
  console.log('Espen Pro audio and stage editing acceptance passed:', JSON.stringify({
    originalAudioSettings, editedAudioSettings, stageAfterResize,
  }));

  // Caption editing, cleanup, add, ripple deletion and independent timeline lanes.
  const makeTimelineClip = (id, track, kind, start, end, extra = {}) => ({
    id, track, kind, title: id, text: kind === 'caption' || kind === 'callout' ? id : undefined,
    start, end, behavior: 'none', ...extra,
  });
  const loadTimelineFixture = async (filename, duration, clips) => {
    const project = await page.evaluate(async ({ filename, duration, clips }) => {
      const editor = window.CurioidEspenProEditor;
      const next = editor.getProject();
      next.duration = duration;
      next.clips = clips;
      await editor.loadProject(next, filename);
      return editor.getProject();
    }, { filename, duration, clips });
    if (await page.locator('body').evaluate(element => element.classList.contains('minimal-mode'))) {
      await page.locator('#minimalToggleBtn').click();
      await page.waitForFunction(() => !document.body.classList.contains('minimal-mode'));
    }
    return project;
  };

  const managementClips = [
    makeTimelineClip('caption-primary', 'caption', 'caption', 0, 2, { title: 'Opening cue', text: 'Welcome to the workshop.' }),
    makeTimelineClip('caption-next', 'caption', 'caption', 2.2, 4, { title: 'Next cue', text: 'The next step begins.' }),
    makeTimelineClip('caption-later', 'caption', 'caption', 6, 7.5, { title: 'Later cue', text: 'A later moment.' }),
    makeTimelineClip('overlay-ripple-keep', 'overlay', 'callout', 6, 7.5, { text: 'Keep this overlay.' }),
    makeTimelineClip('media-v1-ripple', 'media', 'image', 0, 2, { trackIndex: 0, mediaName: 'video-one-a.png', requiresMediaRelink: true }),
    makeTimelineClip('media-v1-follow', 'media', 'image', 2.5, 4.5, { trackIndex: 0, mediaName: 'video-one-b.png', requiresMediaRelink: true }),
    makeTimelineClip('media-v2-keep', 'media', 'image', 6, 8, { trackIndex: 1, mediaName: 'video-two.png', requiresMediaRelink: true }),
    makeTimelineClip('audio-v1-ripple', 'audio', 'audio', 0, 2, { trackIndex: 0, mediaName: 'audio-one-a.wav', requiresMediaRelink: true }),
    makeTimelineClip('audio-v1-follow', 'audio', 'audio', 2.5, 4.5, { trackIndex: 0, mediaName: 'audio-one-b.wav', requiresMediaRelink: true }),
    makeTimelineClip('audio-v2-keep', 'audio', 'audio', 6, 8, { trackIndex: 1, mediaName: 'audio-two.wav', requiresMediaRelink: true }),
  ];
  await loadTimelineFixture('chromium-caption-ripple-fixture.json', 12, managementClips);

  // Audio controls were exercised above. Return to the Frame inspector before
  // editing clip labels and tracks, which live inside that tab's pane.
  await page.locator('.tab-btn[data-pane="framePane"]').click();
  await page.locator('#framePane').waitFor({ state: 'visible' });
  await page.locator('#clipLabelInput').waitFor({ state: 'visible' });

  // Rename a selected clip and move it between native video tracks without losing its label.
  await page.locator('#lane-media-0 .clip').first().click();
  const selectedMediaId = await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.track === 'media' && clip.mediaName === 'video-one-a.png')?.id);
  assert.ok(selectedMediaId, 'The first video-lane fixture must be selectable.');
  await page.locator('#clipLabelInput').fill('Renamed source segment');
  await page.waitForFunction(({ id, label }) => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return clip?.title === label;
  }, { id: selectedMediaId, label: 'Renamed source segment' }, { timeout: 5000 });
  await page.locator('#clipTrackSelect').selectOption('2');
  await page.waitForFunction(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return clip?.trackIndex === 2 && clip?.mediaLayout === 'pip';
  }, selectedMediaId, { timeout: 5000 });
  await page.locator('#clipTrackSelect').selectOption('0');
  await page.waitForFunction(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return clip?.trackIndex === 0 && clip?.mediaLayout === 'full';
  }, selectedMediaId, { timeout: 5000 });
  assert.equal(await page.locator('#clipLabelInput').inputValue(), 'Renamed source segment');
  assert.equal(await page.locator('#clipTrackSelect').inputValue(), '0');
  assert.equal(await page.locator('#captionEditor').inputValue(), 'Welcome to the workshop.');

  // Caption Editor mutates only the selected caption clip. Select the fixture
  // caption explicitly after the media-lane rename/track changes above.
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#lane-caption .clip'))
    .some(clip => (clip.textContent || '').includes('Welcome to the workshop.')));
  await page.locator('#lane-caption .clip[data-clip-id="caption-primary"]').evaluate(element => {
    element.focus();
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => document.querySelector('#lane-caption .clip[data-clip-id="caption-primary"].selected') !== null);
  await page.locator('#captionEditor').fill('um hello uh world basically strange');
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === 'caption-primary')?.text === 'um hello uh world basically strange');
  await page.locator('#cleanFillersBtn').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === 'caption-primary')?.text === 'hello world strange');
  await page.locator('#undoBtn').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === 'caption-primary')?.text === 'um hello uh world basically strange');
  await page.locator('#redoBtn').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.id === 'caption-primary')?.text === 'hello world strange');

  await page.locator('#lane-overlay .clip').first().click();
  await seekEditor(page, 8);
  await page.locator('#captionEditor').fill('Added transcript cue');
  await page.locator('#addCaption').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.track === 'caption' && clip.text === 'Added transcript cue' && Math.abs(clip.start - 8) < 0.02));
  const addedCaption = await page.evaluate(() => {
    const clip = window.CurioidEspenProEditor.getProject().clips
      .find(item => item.track === 'caption' && item.text === 'Added transcript cue');
    return clip && { id: clip.id, start: clip.start, end: clip.end };
  });
  assert.ok(addedCaption && addedCaption.end === 12, 'New caption cue should occupy the remaining four seconds: ' + JSON.stringify(addedCaption));

  await page.locator('#lane-caption .clip.caption').first().click();
  await page.locator('#rippleBtn').click();
  const captionRipple = await page.evaluate(() => {
    const clips = window.CurioidEspenProEditor.getProject().clips;
    const pick = id => clips.find(clip => clip.id === id);
    return {
      removed: !pick('caption-primary'),
      next: { start: pick('caption-next')?.start, end: pick('caption-next')?.end },
      later: { start: pick('caption-later')?.start, end: pick('caption-later')?.end },
      added: (() => { const clip = clips.find(item => item.track === 'caption' && item.text === 'Added transcript cue'); return { start: clip?.start, end: clip?.end }; })(),
      overlayStart: pick('overlay-ripple-keep')?.start,
      videoStart: pick('media-v1-follow')?.start,
      audioStart: pick('audio-v1-follow')?.start,
    };
  });
  assert.equal(captionRipple.removed, true);
  assert.ok(Math.abs(captionRipple.next.start - 0.2) < 0.03 && Math.abs(captionRipple.next.end - 2) < 0.03);
  assert.ok(Math.abs(captionRipple.later.start - 4) < 0.03 && Math.abs(captionRipple.later.end - 5.5) < 0.03);
  assert.equal(captionRipple.added.start, 6);
  assert.equal(captionRipple.overlayStart, 6, 'Caption ripple must not shift overlay clips.');
  assert.equal(captionRipple.videoStart, 2.5, 'Caption ripple must not shift video clips.');
  assert.equal(captionRipple.audioStart, 2.5, 'Caption ripple must not shift audio clips.');
  await page.locator('#undoBtn').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.id === 'caption-primary' && clip.start === 0 && clip.end === 2));
  await page.locator('#redoBtn').click();
  await page.waitForFunction(() => !window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.id === 'caption-primary'));

  // Ripple deletion is lane-scoped. Sibling video/audio lanes retain their timing.
  await page.locator('#lane-media-0 .clip.media').first().click();
  await page.locator('#rippleBtn').click();
  const videoRipple = await page.evaluate(() => {
    const clips = window.CurioidEspenProEditor.getProject().clips;
    const pick = id => clips.find(clip => clip.id === id);
    return { sameLaneStart: pick('media-v1-follow')?.start, otherLaneStart: pick('media-v2-keep')?.start };
  });
  assert.ok(Math.abs(videoRipple.sameLaneStart - 0.5) < 0.03);
  assert.equal(videoRipple.otherLaneStart, 6, 'Video 1 ripple must not shift Video 2.');
  await page.locator('#undoBtn').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.id === 'media-v1-ripple'));
  await page.locator('#redoBtn').click();
  await page.waitForFunction(() => !window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.id === 'media-v1-ripple'));

  await page.locator('#lane-audio-0 .clip.audio').first().click();
  await page.locator('#rippleBtn').click();
  const audioRipple = await page.evaluate(() => {
    const clips = window.CurioidEspenProEditor.getProject().clips;
    const pick = id => clips.find(clip => clip.id === id);
    return { sameLaneStart: pick('audio-v1-follow')?.start, otherLaneStart: pick('audio-v2-keep')?.start };
  });
  assert.ok(Math.abs(audioRipple.sameLaneStart - 0.5) < 0.03);
  assert.equal(audioRipple.otherLaneStart, 6, 'Audio 1 ripple must not shift Audio 2.');
  await page.locator('#undoBtn').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.id === 'audio-v1-ripple'));
  await page.locator('#redoBtn').click();
  await page.waitForFunction(() => !window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.id === 'audio-v1-ripple'));
  console.log('Espen Pro caption and ripple acceptance passed:', JSON.stringify({
    addedCaption, captionRipple, videoRipple, audioRipple, undoRedo: 'passed',
  }));

  // Exercise magnetic snapping when both clip edges are close to different targets.
  const dragTimelineClip = async (sourceClip, laneSelector, deltaSeconds, durationSeconds) => {
    await sourceClip.scrollIntoViewIfNeeded();
    await page.locator(laneSelector).scrollIntoViewIfNeeded();
    const sourceBox = await sourceClip.boundingBox();
    const laneBox = await page.locator(laneSelector).boundingBox();
    assert.ok(sourceBox && laneBox && laneBox.width > 100, 'Snap fixture lane must be visible.');
    const x = sourceBox.x + sourceBox.width / 2;
    const y = sourceBox.y + sourceBox.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + laneBox.width * deltaSeconds / durationSeconds, y, { steps: 8 });
    await page.mouse.up();
  };
  const snapClip = (id, start, end) => makeTimelineClip(id, 'overlay', 'callout', start, end);
  await loadTimelineFixture('chromium-snap-end-priority.json', 12, [
    snapClip('snap-moving', 2, 4),
    snapClip('snap-start-target', 4.15, 4.65),
    snapClip('snap-end-target', 5.5, 6.05),
  ]);
  await dragTimelineClip(page.locator('#lane-overlay .clip').first(), '#lane-overlay', 2, 12);
  const endPriority = await page.evaluate(() => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === 'snap-moving');
    return { start: clip.start, end: clip.end };
  });
  assert.ok(Math.abs(endPriority.start - 4.05) < 0.04 && Math.abs(endPriority.end - 6.05) < 0.04,
    'The nearer end-edge snap should win when both edges are within the snap threshold: ' + JSON.stringify(endPriority));

  await loadTimelineFixture('chromium-snap-start-priority.json', 12, [
    snapClip('snap-moving', 2, 4),
    snapClip('snap-start-target', 4.05, 4.55),
    snapClip('snap-end-target', 5.5, 6.15),
  ]);
  await dragTimelineClip(page.locator('#lane-overlay .clip').first(), '#lane-overlay', 2, 12);
  const startPriority = await page.evaluate(() => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === 'snap-moving');
    return { start: clip.start, end: clip.end };
  });
  assert.ok(Math.abs(startPriority.start - 4.05) < 0.04 && Math.abs(startPriority.end - 6.05) < 0.04,
    'The nearer start-edge snap should win when both edges are within the snap threshold: ' + JSON.stringify(startPriority));

  await loadTimelineFixture('chromium-snap-threshold.json', 12, [
    snapClip('snap-moving', 2, 4),
    snapClip('snap-near-but-outside', 4.52, 4.8),
  ]);
  await dragTimelineClip(page.locator('#lane-overlay .clip').first(), '#lane-overlay', 2.3, 12);
  const outsideThreshold = await page.evaluate(() => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === 'snap-moving');
    return { start: clip.start, end: clip.end };
  });
  assert.ok(Math.abs(outsideThreshold.start - 4.3) < 0.04 && Math.abs(outsideThreshold.end - 6.3) < 0.04,
    'Magnetic snap should not pull a clip when the nearest edge is beyond 0.18 seconds: ' + JSON.stringify(outsideThreshold));

  await loadTimelineFixture('chromium-snap-self-ignore.json', 12, [snapClip('snap-moving', 2, 4)]);
  await dragTimelineClip(page.locator('#lane-overlay .clip').first(), '#lane-overlay', 0.1, 12);
  const selfSnap = await page.evaluate(() => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === 'snap-moving');
    return { start: clip.start, end: clip.end };
  });
  assert.ok(Math.abs(selfSnap.start - 2.1) < 0.04 && Math.abs(selfSnap.end - 4.1) < 0.04,
    'A clip must not snap back to its own original edge: ' + JSON.stringify(selfSnap));

  await loadTimelineFixture('chromium-snap-duration-bound.json', 12, [
    snapClip('snap-moving', 2, 4),
    snapClip('snap-bound-target', 10.1, 11.5),
  ]);
  await dragTimelineClip(page.locator('#lane-overlay .clip').first(), '#lane-overlay', 8, 12);
  const durationBound = await page.evaluate(() => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === 'snap-moving');
    return { start: clip.start, end: clip.end };
  });
  assert.ok(durationBound.start <= 10 && durationBound.end <= 12,
    'Snapping must not push a clip beyond the project duration: ' + JSON.stringify(durationBound));

  // A move with no eligible snap target may still extend the project deliberately.
  await loadTimelineFixture('chromium-unsnapped-timeline-extension.json', 12, [
    snapClip('snap-moving', 2, 4),
  ]);
  await dragTimelineClip(page.locator('#lane-overlay .clip').first(), '#lane-overlay', 9, 12);
  const unsnappedExtension = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    const clip = project.clips.find(item => item.id === 'snap-moving');
    return { start: clip.start, end: clip.end, duration: project.duration };
  });
  assert.ok(Math.abs(unsnappedExtension.start - 11) < 0.04
    && Math.abs(unsnappedExtension.end - 13) < 0.04
    && unsnappedExtension.duration >= 13,
    'An unsnapped drag should remain free to extend the project timeline: ' + JSON.stringify(unsnappedExtension));
  console.log('Espen Pro magnetic snapping acceptance passed:', JSON.stringify({
    endPriority, startPriority, outsideThreshold, selfSnap, durationBound, unsnappedExtension,
  }));

  // Reset to a clean project so the SRT test contains exactly one zero-start cue.
  await page.locator('[data-espen-project-new]').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.id === 'welcome-callout'));
  if (await page.locator('body').evaluate(element => element.classList.contains('minimal-mode'))) {
    await page.locator('#minimalToggleBtn').click();
    await page.waitForFunction(() => !document.body.classList.contains('minimal-mode'));
  }
  await seekEditor(page, 0);
  await page.locator('#captionEditor').fill('CURIOID export acceptance cue');
  await page.locator('#addCaption').click();
  await page.waitForFunction(() => window.CurioidEspenProEditor.getProject().clips
    .some(clip => clip.track === 'caption' && clip.text === 'CURIOID export acceptance cue' && clip.start === 0));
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
  await page.locator('#exportFpsSelect').selectOption('24');
  await page.locator('#exportBitrateSelect').selectOption('18000000');
  await page.evaluate(() => {
    const NativeRecorder = window.MediaRecorder;
    const recorderDescriptor = Object.getOwnPropertyDescriptor(window, 'MediaRecorder');
    const captureStream = HTMLCanvasElement.prototype.captureStream;
    window.__espenExportProbe = { frameRate: null, recorderOptions: null };
    class ProbedMediaRecorder extends NativeRecorder {
      constructor(stream, options) {
        window.__espenExportProbe.recorderOptions = {
          mimeType: options?.mimeType || '',
          videoBitsPerSecond: options?.videoBitsPerSecond || 0,
        };
        super(stream, options);
      }
    }
    Object.defineProperty(window, 'MediaRecorder', {
      configurable: true, enumerable: recorderDescriptor?.enumerable ?? true,
      writable: true, value: ProbedMediaRecorder,
    });
    HTMLCanvasElement.prototype.captureStream = function(frameRate) {
      window.__espenExportProbe.frameRate = frameRate;
      return captureStream.call(this, frameRate);
    };
    window.__restoreEspenExportProbe = () => {
      if (recorderDescriptor) Object.defineProperty(window, 'MediaRecorder', recorderDescriptor);
      else delete window.MediaRecorder;
      HTMLCanvasElement.prototype.captureStream = captureStream;
    };
  });
  const webmDownloadPromise = page.waitForEvent('download', { timeout: 45000 });
  await page.locator('#exportWebmBtn').click();
  const webmDownload = await webmDownloadPromise;
  assert.equal(webmDownload.suggestedFilename(), 'espen-pro-video.webm');
  const webmPath = await webmDownload.path(); assert.ok(webmPath);
  assert.ok((await stat(webmPath)).size > 1000, 'WebM export did not produce a non-empty recording.');
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('Export complete'), null, { timeout: 10000 });
  const exportProbe = await page.evaluate(() => {
    const value = window.__espenExportProbe;
    window.__restoreEspenExportProbe?.();
    delete window.__espenExportProbe;
    delete window.__restoreEspenExportProbe;
    return value;
  });
  assert.equal(exportProbe.frameRate, 24, 'The selected export frame rate was not passed to canvas capture.');
  assert.equal(exportProbe.recorderOptions.videoBitsPerSecond, 18000000,
    'The selected export bitrate was not passed to MediaRecorder.');
  console.log('Espen Pro WebM export settings acceptance passed:', JSON.stringify(exportProbe));

  // Use a checked-in, finite-duration VP8 WebM file for deterministic media acceptance.
  const videoBuffer = await readFile(new URL('./fixtures/espen-pro-video.webm', import.meta.url));
  assert.equal(videoBuffer.length, 2288, 'The finite-duration VP8 fixture changed unexpectedly.');
  await installEditorVideoProbe(page);
  await page.locator('#fileInput').setInputFiles({
    name: 'espen-video-fixture.webm', mimeType: 'video/webm', buffer: videoBuffer,
  });
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('Imported 1 media item(s) locally.'), null, { timeout: 15000 });
  await page.locator('#playBtn').click();
  await page.waitForFunction(() => {
    const media = window.__espenVideoElement;
    return media && media.readyState >= 2 && !media.paused && media.currentTime > 0.12;
  }, null, { timeout: 10000 });
  const videoImport = await page.evaluate(() => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.kind === 'video');
    const media = window.__espenVideoElement;
    return {
      clip: clip && { start: clip.start, end: clip.end, sourceStart: clip.sourceStart, name: clip.mediaName, sourceId: clip.mediaSourceId },
      media: media && { readyState: media.readyState, duration: media.duration, width: media.videoWidth, height: media.videoHeight, currentTime: media.currentTime },
    };
  });
  assert.ok(videoImport.clip, 'Decoded video was not added to the project timeline.');
  assert.equal(videoImport.clip.name, 'espen-video-fixture.webm');
  assert.equal(videoImport.clip.sourceStart, 0);
  assert.ok(videoImport.clip.end > videoImport.clip.start + 1.5 && videoImport.clip.end < videoImport.clip.start + 2.2,
    'The timeline did not use the decoded WebM duration: ' + JSON.stringify(videoImport));
  assert.ok(videoImport.media && videoImport.media.readyState >= 1 && videoImport.media.duration > 1.5 && videoImport.media.duration < 2.2 && videoImport.media.width === 160 && videoImport.media.height === 90,
    'The imported video dimensions were not decoded: ' + JSON.stringify(videoImport));

  // Pause the same video element that the editor just rendered to its canvas.
  await page.locator('#playBtn').click();
  await page.waitForFunction(() => window.__espenVideoElement?.paused === true);
  const pausedAt = await page.evaluate(() => window.__espenVideoElement?.currentTime || 0);
  await delay(180);
  const stillPausedAt = await page.evaluate(() => window.__espenVideoElement?.currentTime || 0);
  assert.ok(Math.abs(stillPausedAt - pausedAt) < 0.12, 'Video continued advancing after the editor was paused.');

  // Split the timeline clip and preserve the original source-time offset.
  const videoTiming = await page.evaluate(() => {
    const project = window.CurioidEspenProEditor.getProject();
    const clip = project.clips.find(item => item.kind === 'video');
    return { start: clip.start, end: clip.end, duration: project.duration };
  });
  const splitOffset = (videoTiming.end - videoTiming.start) * 0.4;
  const splitAt = videoTiming.start + splitOffset;
  await seekEditor(page, splitAt);
  await page.locator('#bladeBtn').click();
  const splitVideo = await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips.filter(item => item.kind === 'video'));
  assert.equal(splitVideo.length, 2, 'The blade tool did not split the imported video.');
  assert.ok(Math.abs(splitVideo[0].end - splitAt) < 0.04 && Math.abs(splitVideo[1].start - splitAt) < 0.04,
    'The split position was not preserved.');
  assert.ok(Math.abs(splitVideo[1].sourceStart - splitOffset) < 0.04,
    'The second segment did not continue from the correct source frame.');
  assert.equal(splitVideo[0].mediaSourceId, splitVideo[1].mediaSourceId,
    'Split video segments lost their shared source identity.');

  // The route must load the original editor stylesheet before timeline hit testing.
  await page.waitForFunction(() => Array.from(document.styleSheets).some(sheet => sheet.href?.endsWith('/espen-pro.css')));
  const editorLayout = await page.evaluate(() => {
    const lane = document.querySelector('#lane-media-0');
    const clip = lane?.querySelector('.clip.media');
    const handle = clip?.querySelector('.trim-handle.right');
    return {
      laneHeight: lane?.getBoundingClientRect().height || 0,
      clipHeight: clip?.getBoundingClientRect().height || 0,
      handleWidth: handle?.getBoundingClientRect().width || 0,
    };
  });
  assert.ok(editorLayout.laneHeight >= 30 && editorLayout.clipHeight >= 24 && editorLayout.handleWidth >= 6,
    'Espen Pro editor styles did not produce visible timeline tracks and trim handles: ' + JSON.stringify(editorLayout));

  // Trim the right edge with a real mouse pointer over the now-styled visible handle.
  const trimHandle = page.locator('#lane-media-0 .clip.media').last().locator('.trim-handle.right');
  await trimHandle.scrollIntoViewIfNeeded();
  const trimLane = await page.locator('#lane-media-0').boundingBox();
  const trimBox = await trimHandle.boundingBox();
  assert.ok(trimLane && trimBox && trimBox.width >= 6 && trimBox.height >= 20,
    'The split video has no visible right trim handle: ' + JSON.stringify({ trimLane, trimBox }));
  const beforeTrim = splitVideo[1].end;
  const trimDelta = Math.min(0.3, (splitVideo[1].end - splitVideo[1].start) * 0.3);
  const trimX = trimBox.x + trimBox.width / 2, trimY = trimBox.y + trimBox.height / 2;
  await page.mouse.move(trimX, trimY);
  await page.mouse.down();
  await page.mouse.move(trimX - trimLane.width * trimDelta / videoTiming.duration, trimY, { steps: 6 });
  await page.mouse.up();
  const afterTrim = (await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips.filter(item => item.kind === 'video')))[1];
  assert.ok(afterTrim.end < beforeTrim - 0.06 && afterTrim.end > afterTrim.start + 0.25,
    'Right-edge trimming did not shorten the video segment safely: ' + JSON.stringify({
      beforeTrim, afterTrim: afterTrim.end, afterTrimStart: afterTrim.start, trimDelta, trimLane, trimBox, trimY,
    }));

  // Move the second segment between the visible video lanes and preserve its timing.
  const movableVideoId = splitVideo[1].id;
  const beforeLaneMove = await page.evaluate(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return { start: clip.start, end: clip.end, trackIndex: Number(clip.trackIndex) || 0 };
  }, movableVideoId);
  assert.equal(beforeLaneMove.trackIndex, 0, 'Newly imported video should begin on Video 1.');
  const dragClipToLane = async (sourceClip, targetLane) => {
    await targetLane.scrollIntoViewIfNeeded();
    await sourceClip.scrollIntoViewIfNeeded();
    let sourceBox = await sourceClip.boundingBox();
    let targetBox = await targetLane.boundingBox();
    if (!sourceBox || !targetBox) {
      await page.locator('.tracks-scroll').evaluate(element => { element.scrollTop = element.scrollHeight; });
      sourceBox = await sourceClip.boundingBox();
      targetBox = await targetLane.boundingBox();
    }
    assert.ok(sourceBox && targetBox && sourceBox.width > 20 && targetBox.height >= 30,
      'Both source clip and destination video lane must be visible for track movement.');
    const x = sourceBox.x + sourceBox.width / 2;
    const fromY = sourceBox.y + sourceBox.height / 2;
    const toY = targetBox.y + targetBox.height / 2;
    await page.mouse.move(x, fromY);
    await page.mouse.down();
    await page.mouse.move(x, toY, { steps: 8 });
    await page.mouse.up();
  };
  await dragClipToLane(
    page.locator('#lane-media-0 .clip.media').nth(1),
    page.locator('#lane-media-1'),
  );
  await page.waitForFunction(({ id }) => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return Number(clip?.trackIndex) === 1 && clip?.mediaLayout === 'pip';
  }, { id: movableVideoId }, { timeout: 5000 });
  const video2State = await page.evaluate(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return { start: clip.start, end: clip.end, trackIndex: Number(clip.trackIndex), mediaLayout: clip.mediaLayout };
  }, movableVideoId);
  assert.ok(Math.abs(video2State.start - beforeLaneMove.start) < 0.04
    && Math.abs(video2State.end - afterTrim.end) < 0.04,
    'Moving a clip between video lanes must not change its timeline range: ' + JSON.stringify({ beforeLaneMove, video2State }));
  assert.equal(video2State.mediaLayout, 'pip', 'Overlay video lanes should select picture-in-picture layout.');

  await dragClipToLane(
    page.locator('#lane-media-1 .clip.media').last(),
    page.locator('#lane-media-0'),
  );
  await page.waitForFunction(({ id }) => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return Number(clip?.trackIndex || 0) === 0 && clip?.mediaLayout === 'full';
  }, { id: movableVideoId }, { timeout: 5000 });
  console.log('Espen Pro multi-track movement acceptance passed:', JSON.stringify({
    clipId: movableVideoId, video2: video2State, video1LayoutAfterReturn: 'full', timelineRangePreserved: true,
  }));

  // Save both timeline segments and the shared source through CURIOID storage.
  await page.locator('[data-espen-project-title]').fill('Chromium Video Round Trip');
  await page.locator('[data-espen-project-save]').click();
  await page.waitForFunction(() => document.querySelector('[data-espen-project-status]')?.textContent?.includes('Saved Chromium Video Round Trip'));
  const savedVideo = await page.evaluate(async () => {
    const [model, driverModule, appModule, assetModule] = await Promise.all([
      import('/curioid/src/experiences/espen-pro-project.ts'), import('/curioid/src/lib/storage/driver.ts'),
      import('/curioid/src/lib/storage/app-storage.ts'), import('/curioid/src/lib/storage/opfs-assets.ts'),
    ]);
    const driver = new driverModule.IndexedDbRecordStorageDriver(indexedDB);
    const storage = appModule.createAppStorage(model.ESPEN_PRO_PROJECT_CONTRACT, driver);
    const record = (await storage.list()).filter(item => model.validateEspenProProject(item.payload)).find(item => item.payload.title === 'Chromium Video Round Trip');
    if (!record) throw new Error('Video project was not saved to its owner store.');
    if (record.ownerAppId !== 'espen-pro' || record.namespace !== 'espen-pro/projects') throw new Error('Video project crossed its owner boundary.');
    if (record.payload.mediaAssets.length !== 1) throw new Error('Split clips did not reuse one stored source asset.');
    const assets = new assetModule.OpfsBinaryAssetStore();
    const blob = await assets.get(model.ESPEN_PRO_MEDIA_CONTRACT, record.payload.mediaAssets[0].reference);
    return {
      title: record.payload.title, sourceName: record.payload.mediaAssets[0].fileName,
      mediaType: blob.type, mediaBytes: blob.size,
      clips: record.payload.project.clips.filter(item => item.kind === 'video').map(item => ({ start: item.start, end: item.end, sourceStart: item.sourceStart })),
    };
  });
  assert.equal(savedVideo.title, 'Chromium Video Round Trip');
  assert.equal(savedVideo.sourceName, 'espen-video-fixture.webm');
  assert.ok(savedVideo.mediaType.startsWith('video/webm'));
  assert.equal(savedVideo.mediaBytes, videoBuffer.length);
  assert.equal(savedVideo.clips.length, 2);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.CurioidEspenProEditor && [...document.querySelectorAll('[data-espen-project-picker] option')].some(option => option.textContent === 'Chromium Video Round Trip'));
  const videoOption = page.locator('[data-espen-project-picker] option').filter({ hasText: 'Chromium Video Round Trip' });
  await installEditorVideoProbe(page);
  await page.locator('[data-espen-project-picker]').selectOption(await videoOption.getAttribute('value'));
  await page.locator('[data-espen-project-open]').click();
  await page.waitForFunction(() => document.querySelector('[data-espen-project-status]')?.textContent?.includes('Opened Chromium Video Round Trip'));
  const reopenedStart = await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips.find(item => item.kind === 'video')?.start || 0);
  await seekEditor(page, reopenedStart + 0.1);
  await page.waitForFunction(() => window.__espenVideoElement?.readyState >= 2 && window.__espenVideoElement?.videoWidth === 160, null, { timeout: 10000 });
  const reopenedVideo = await page.evaluate(() => {
    const clips = window.CurioidEspenProEditor.getProject().clips.filter(item => item.kind === 'video');
    const sources = window.CurioidEspenProEditor.getMediaSources();
    const media = window.__espenVideoElement;
    return {
      clipCount: clips.length, sourceCount: sources.length, sourceName: sources[0]?.fileName,
      media: media && { readyState: media.readyState, duration: media.duration, width: media.videoWidth, height: media.videoHeight },
    };
  });
  const reopenedStatus = await page.locator('[data-espen-project-status]').textContent();
  assert.ok((reopenedStatus || '').includes('2 media clip segment(s) restored, 0 source file(s) need relinking.'),
    'The saved video source was not restored from OPFS: ' + String(reopenedStatus));
  assert.equal(reopenedVideo.clipCount, 2); assert.equal(reopenedVideo.sourceCount, 1);
  assert.equal(reopenedVideo.sourceName, 'espen-video-fixture.webm');
  assert.ok(reopenedVideo.media && reopenedVideo.media.readyState >= 1 && reopenedVideo.media.duration > 1.5 && reopenedVideo.media.duration < 2.2 && reopenedVideo.media.width === 160 && reopenedVideo.media.height === 90,
    'The reopened video did not decode its first frame: ' + JSON.stringify(reopenedVideo));

  // Legacy JSON omits media bytes, so confirm that filename-based video relinking
  // restores one source file across both timeline segments.
  const legacyVideoProject = await page.evaluate(() => window.CurioidEspenProEditor.getProject());
  await page.evaluate(async project => window.CurioidEspenProEditor.loadProject(project, 'chromium-legacy-video.json'), legacyVideoProject);
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('need to be re-imported'));
  await page.evaluate(() => { window.__espenVideoElement = null; });
  await page.locator('#relinkInput').setInputFiles({
    name: 'espen-video-fixture.webm', mimeType: 'video/webm', buffer: videoBuffer,
  });
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('Relinked 2 clip segment(s) from 1 source file(s).'), null, { timeout: 15000 });
  const relinkStart = await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips.find(item => item.kind === 'video')?.start || 0);
  await seekEditor(page, relinkStart + 0.1);
  await waitForEditorVideo(page, 1, 0, 15000);
  await waitForEditorVideo(page, 2, 160, 20000);
  const manuallyRelinked = await page.evaluate(() => {
    const media = window.__espenVideoElement;
    return {
      sources: window.CurioidEspenProEditor.getMediaSources().map(source => source.fileName),
      media: media && { readyState: media.readyState, width: media.videoWidth, height: media.videoHeight },
    };
  });
  assert.deepEqual(manuallyRelinked.sources, ['espen-video-fixture.webm']);
  assert.ok(manuallyRelinked.media && manuallyRelinked.media.readyState >= 1 && manuallyRelinked.media.width === 160 && manuallyRelinked.media.height === 90,
    'Filename-based relink did not restore the video element.');

  // Reinstall after reload and run only after the finite WebM fixture is initialized.
  await installEditorVideoProbe(page);
  // Third-party WebM without usable duration metadata must never receive a guessed timeline length.
  await page.evaluate(() => { window.__espenForceUnknownDurationNextVideo = true; });
  const manualDurationDialogPromise = page.waitForEvent('dialog');
  await page.locator('#fileInput').setInputFiles({
    name: 'espen-manual-duration.webm', mimeType: 'video/webm', buffer: videoBuffer,
  });
  const manualDurationDialog = await manualDurationDialogPromise;
  assert.equal(manualDurationDialog.type(), 'prompt');
  assert.match(manualDurationDialog.message(), /timeline length in seconds/i);
  await manualDurationDialog.accept('1.75');
  await page.evaluate(() => { window.__espenUnknownDurationTarget = null; });
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('manually confirmed timeline length'));
  const manualWebm = await page.evaluate(async () => {
    const project = window.CurioidEspenProEditor.getProject();
    const clip = project.clips.find(item => item.mediaName === 'espen-manual-duration.webm');
    const media = clip && window.CurioidEspenProEditor.getMediaSources().find(item => item.sourceId === clip.mediaSourceId);
    return {
      clip: clip && { start: clip.start, end: clip.end, sourceStart: clip.sourceStart },
      sourceName: media?.fileName,
      sourceBytes: media ? Array.from(new Uint8Array(await media.file.arrayBuffer())) : [],
    };
  });
  assert.ok(manualWebm.clip, 'A manually timed WebM was not added to the timeline.');
  assert.ok(Math.abs((manualWebm.clip.end - manualWebm.clip.start) - 1.75) < 0.001,
    'The timeline did not use the explicitly confirmed WebM duration: ' + JSON.stringify(manualWebm.clip));
  assert.equal(manualWebm.sourceName, 'espen-manual-duration.webm');
  assert.deepEqual(Buffer.from(manualWebm.sourceBytes), videoBuffer,
    'Manual duration recovery must preserve every original WebM source byte.');

  const clipsBeforeCancelledWebm = await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips.length);
  await page.evaluate(() => { window.__espenForceUnknownDurationNextVideo = true; });
  const cancelDurationDialogPromise = page.waitForEvent('dialog');
  await page.locator('#fileInput').setInputFiles({
    name: 'espen-cancelled-duration.webm', mimeType: 'video/webm', buffer: videoBuffer,
  });
  const cancelDurationDialog = await cancelDurationDialogPromise;
  assert.equal(cancelDurationDialog.type(), 'prompt');
  await cancelDurationDialog.dismiss();
  await page.evaluate(() => { window.__espenUnknownDurationTarget = null; });
  await page.waitForFunction(() => document.querySelector('#statusBar')?.textContent?.includes('Import cancelled; the original WebM file was preserved unchanged'));
  const cancelledWebm = await page.evaluate(() => ({
    clipCount: window.CurioidEspenProEditor.getProject().clips.length,
    cancelledClip: window.CurioidEspenProEditor.getProject().clips.some(item => item.mediaName === 'espen-cancelled-duration.webm'),
  }));
  assert.equal(cancelledWebm.clipCount, clipsBeforeCancelledWebm,
    'Cancelling WebM duration recovery must not change the project timeline.');
  assert.equal(cancelledWebm.cancelledClip, false);
  console.log('Espen Pro unknown-duration WebM recovery passed:', JSON.stringify({
    confirmedTimelineSeconds: 1.75, originalBytesPreserved: true, cancelLeavesTimelineUnchanged: true,
  }));




  await page.locator('[data-espen-project-new]').click();
  await page.waitForFunction(() => {
    const clips = window.CurioidEspenProEditor?.getProject().clips || [];
    return document.querySelector('[data-espen-project-title]')?.value === 'Untitled project'
      && clips.some(clip => clip.id === 'welcome-callout');
  }, null, { timeout: 15000 });

  // A fresh project may return the editor to its Basic/Minimal presentation.
  // Reopen Studio Panels through the real control before expecting advanced exports.
  const viewAfterReset = await page.evaluate(() => ({
    minimal: document.body.classList.contains('minimal-mode'),
    buttonDisplay: getComputedStyle(document.querySelector('#exportWavBtn')).display,
  }));
  if (viewAfterReset.minimal) {
    await page.locator('#minimalToggleBtn').click();
    await page.waitForFunction(() => !document.body.classList.contains('minimal-mode'));
  }
  const wavControlState = await page.evaluate(() => {
    const button = document.querySelector('#exportWavBtn');
    const rect = button?.getBoundingClientRect();
    return {
      minimal: document.body.classList.contains('minimal-mode'),
      display: button ? getComputedStyle(button).display : 'missing',
      width: rect?.width || 0,
      height: rect?.height || 0,
    };
  });
  assert.ok(!wavControlState.minimal && wavControlState.display !== 'none'
    && wavControlState.width > 0 && wavControlState.height > 0,
    'Studio Panels did not reveal the WAV export action after project reset: ' + JSON.stringify({ viewAfterReset, wavControlState }));

  // Keep the offline render bounded. The imported tone is 350 ms, so a one-second
  // project proves a real mix without rendering the unused 20-second starter timeline.
  const wavProjectDuration = await page.evaluate(async () => {
    const editor = window.CurioidEspenProEditor;
    const project = editor.getProject();
    project.duration = 1;
    project.clips = project.clips.map(clip => ({
      ...clip,
      start: Math.min(Number(clip.start) || 0, 0.5),
      end: 1,
    }));
    await editor.loadProject(project, 'chromium-wav-export.json');
    return editor.getProject().duration;
  });
  assert.equal(wavProjectDuration, 1, 'The WAV acceptance project should use a bounded one-second timeline.');

  await page.locator('#fileInput').setInputFiles({
    name: 'espen-export-tone.wav', mimeType: 'audio/wav', buffer: makeToneWav(),
  });
  await page.waitForFunction(() => {
    const clips = window.CurioidEspenProEditor?.getProject().clips || [];
    return clips.some(clip => clip.track === 'audio' && clip.mediaName === 'espen-export-tone.wav');
  }, null, { timeout: 15000 });
  const audioImportState = await page.evaluate(() => ({
    duration: window.CurioidEspenProEditor.getProject().duration,
    clips: window.CurioidEspenProEditor.getProject().clips.filter(clip => clip.track === 'audio').map(clip => ({ kind: clip.kind, name: clip.mediaName })),
    sources: window.CurioidEspenProEditor.getMediaSources().map(source => ({
      fileName: source.fileName, type: source.file.type, size: source.file.size, isBlob: source.file instanceof Blob,
    })),
  }));
  assert.ok(audioImportState.clips.some(clip => clip.kind === 'audio' && clip.name === 'espen-export-tone.wav'),
    'The WAV source did not enter the audio timeline: ' + JSON.stringify(audioImportState));
  assert.ok(audioImportState.sources.some(source => source.fileName === 'espen-export-tone.wav' && source.type === 'audio/wav' && source.size > 44 && source.isBlob),
    'The decoded WAV file was not exposed as a real local Blob to the project/export adapters: ' + JSON.stringify(audioImportState));
  assert.equal(audioImportState.duration, 1, 'WAV export must not render the unused 20-second starter timeline.');

  // The imported audio source must move between independent audio lanes without
  // losing its file or changing its timeline range.
  const importedAudioId = await page.evaluate(() => window.CurioidEspenProEditor.getProject().clips
    .find(clip => clip.track === 'audio' && clip.mediaName === 'espen-export-tone.wav')?.id);
  assert.ok(importedAudioId, 'The WAV source needs a stable audio clip before lane movement.');
  const audioRangeBeforeMove = await page.evaluate(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return { start: clip.start, end: clip.end, trackIndex: clip.trackIndex };
  }, importedAudioId);
  await dragClipToLane(
    page.locator('#lane-audio-0 .clip.audio').last(),
    page.locator('#lane-audio-2'),
  );
  await page.waitForFunction(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return clip?.trackIndex === 2;
  }, importedAudioId, { timeout: 5000 });
  await dragClipToLane(
    page.locator('#lane-audio-2 .clip.audio').last(),
    page.locator('#lane-audio-0'),
  );
  await page.waitForFunction(id => {
    const clip = window.CurioidEspenProEditor.getProject().clips.find(item => item.id === id);
    return clip?.trackIndex === 0;
  }, importedAudioId, { timeout: 5000 });
  const audioLaneRoundTrip = await page.evaluate(id => {
    const project = window.CurioidEspenProEditor.getProject();
    const clip = project.clips.find(item => item.id === id);
    const source = window.CurioidEspenProEditor.getMediaSources().find(item => item.fileName === 'espen-export-tone.wav');
    return {
      start: clip?.start, end: clip?.end, trackIndex: clip?.trackIndex,
      sourceName: source?.fileName, sourceType: source?.file?.type, sourceBytes: source?.file?.size,
      laneZeroCount: document.querySelectorAll('#lane-audio-0 .clip.audio').length,
      laneTwoCount: document.querySelectorAll('#lane-audio-2 .clip.audio').length,
    };
  }, importedAudioId);
  assert.ok(Math.abs(audioLaneRoundTrip.start - audioRangeBeforeMove.start) < 0.02
    && Math.abs(audioLaneRoundTrip.end - audioRangeBeforeMove.end) < 0.02,
    'Moving audio between lanes must preserve its timeline range: ' + JSON.stringify({ audioRangeBeforeMove, audioLaneRoundTrip }));
  assert.equal(audioLaneRoundTrip.trackIndex, 0);
  assert.equal(audioLaneRoundTrip.sourceName, 'espen-export-tone.wav');
  assert.equal(audioLaneRoundTrip.sourceType, 'audio/wav');
  assert.ok(audioLaneRoundTrip.sourceBytes > 44);
  assert.ok(audioLaneRoundTrip.laneZeroCount >= 1 && audioLaneRoundTrip.laneTwoCount === 0);
  console.log('Espen Pro audio lane movement acceptance passed:', JSON.stringify(audioLaneRoundTrip));
  assert.equal(await page.locator('#exportWavBtn').isVisible(), true, 'Full Studio must expose the WAV export action.');
  const wavDownloadPromise = page.waitForEvent('download', { timeout: 30000 }).catch(async error => {
    const state = await page.evaluate(() => ({
      status: document.querySelector('#statusBar')?.textContent || '',
      duration: window.CurioidEspenProEditor?.getProject().duration,
      audioClips: window.CurioidEspenProEditor?.getProject().clips.filter(clip => clip.track === 'audio').map(clip => clip.mediaName) || [],
    }));
    throw new Error('WAV export did not create a download. ' + JSON.stringify(state) + '. ' + error.message);
  });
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

  // Capture acceptance covers unsupported APIs, permission denial, local recording,
  // webcam startup and deterministic cleanup. Browser mocks do not replace device review.
  const captureChecks = await page.evaluate(async (videoBase64) => {
    const devices = navigator.mediaDevices;
    const originalDisplayDescriptor = Object.getOwnPropertyDescriptor(devices, 'getDisplayMedia');
    const originalUserDescriptor = Object.getOwnPropertyDescriptor(devices, 'getUserMedia');
    const originalRecorderDescriptor = Object.getOwnPropertyDescriptor(window, 'MediaRecorder');
    const defineDevice = (name, value) => Object.defineProperty(devices, name, {
      configurable: true, enumerable: true, writable: true, value,
    });
    const restoreDevice = (name, descriptor) => {
      if (descriptor) Object.defineProperty(devices, name, descriptor);
      else delete devices[name];
    };
    const waitFor = async (predicate, label) => {
      const deadline = Date.now() + 10000;
      while (!predicate()) {
        if (Date.now() > deadline) throw new Error('Timed out waiting for capture acceptance: ' + label);
        await new Promise(resolve => setTimeout(resolve, 25));
      }
    };
    const status = () => document.querySelector('#statusBar')?.textContent || '';
    const recordButton = document.querySelector('#recBtn');
    const stopButton = document.querySelector('#stopBtn');
    const micCheck = document.querySelector('#micCheck');
    const camCheck = document.querySelector('#camCheck');
    micCheck.checked = false;

    try {
      defineDevice('getDisplayMedia', async () => { throw new Error('Permission denied'); });
      recordButton.click();
      await waitFor(() => status().includes('Capture unavailable: Permission denied'), 'screen permission denial');
      const screenDenied = !recordButton.disabled && stopButton.disabled;

      defineDevice('getDisplayMedia', undefined);
      recordButton.click();
      await waitFor(() => status().includes('Capture unavailable: Screen recording is not supported'), 'unsupported screen capture');
      const unsupported = !recordButton.disabled && stopButton.disabled;

      const videoBytes = Uint8Array.from(atob(videoBase64), character => character.charCodeAt(0));
      class MockMediaRecorder {
        constructor(stream, options) {
          this.stream = stream;
          this.mimeType = options?.mimeType || 'video/webm';
          this.state = 'inactive';
          this.ondataavailable = null;
          this.onstop = null;
        }
        static isTypeSupported(type) { return String(type).startsWith('video/webm'); }
        start() { this.state = 'recording'; }
        stop() {
          if (this.state === 'inactive') return;
          this.state = 'inactive';
          queueMicrotask(() => {
            this.ondataavailable?.({ data: new Blob([videoBytes], { type: 'video/webm' }) });
            this.onstop?.();
          });
        }
      }
      Object.defineProperty(window, 'MediaRecorder', {
        configurable: true, enumerable: true, writable: true, value: MockMediaRecorder,
      });
      const displayCanvas = document.createElement('canvas');
      displayCanvas.width = 32; displayCanvas.height = 18;
      const displayStream = displayCanvas.captureStream(2);
      const screenTrack = displayStream.getVideoTracks()[0];
      window.__espenCaptureScreenTrack = screenTrack;
      let requestedConstraints = null;
      defineDevice('getDisplayMedia', async constraints => {
        requestedConstraints = constraints;
        return displayStream;
      });
      recordButton.click();
      await waitFor(() => status().includes('Recording screen locally'), 'screen recording start');
      const started = recordButton.disabled && !stopButton.disabled
        && screenTrack.readyState === 'live';
      stopButton.click();
      await waitFor(() => status().includes('Screen recording added'), 'recorded video import');
      const captureClipImported = status().includes('Screen recording added');
      await waitFor(() => screenTrack.readyState === 'ended', 'screen track cleanup');
      const screenRecorded = !recordButton.disabled && stopButton.disabled
        && requestedConstraints?.video?.frameRate?.ideal === 30
        && requestedConstraints?.audio === true
        && screenTrack.readyState === 'ended';

      defineDevice('getUserMedia', async () => { throw new Error('Permission denied'); });
      camCheck.checked = true;
      camCheck.dispatchEvent(new Event('change', { bubbles: true }));
      await waitFor(() => !camCheck.checked && status().includes('Webcam unavailable: Permission denied'), 'webcam permission denial');
      const webcamDenied = !camCheck.checked;

      let webcamStream = null;
      defineDevice('getUserMedia', async constraints => {
        if (constraints?.video !== true || constraints?.audio !== false) {
          throw new Error('Unexpected webcam constraints.');
        }
        const canvas = document.createElement('canvas');
        canvas.width = 16; canvas.height = 16;
        webcamStream = canvas.captureStream(1);
        window.__espenCaptureWebcamTrack = webcamStream.getVideoTracks()[0];
        return webcamStream;
      });
      camCheck.checked = true;
      camCheck.dispatchEvent(new Event('change', { bubbles: true }));
      await waitFor(() => camCheck.checked && window.__espenCaptureWebcamTrack?.readyState === 'live', 'webcam stream start');
      const webcamStarted = camCheck.checked && window.__espenCaptureWebcamTrack.readyState === 'live';
      camCheck.checked = false;
      camCheck.dispatchEvent(new Event('change', { bubbles: true }));
      await waitFor(() => window.__espenCaptureWebcamTrack?.readyState === 'ended', 'webcam track cleanup');
      const webcamCleaned = !camCheck.checked && window.__espenCaptureWebcamTrack.readyState === 'ended';

      return {
        screenDenied, unsupported, started, screenRecorded, webcamDenied,
        webcamStarted, webcamCleaned,
        captureClipImported,
        constraints: requestedConstraints,
      };
    } finally {
      try { if (camCheck.checked) { camCheck.checked = false; camCheck.dispatchEvent(new Event('change', { bubbles: true })); } } catch {}
      restoreDevice('getDisplayMedia', originalDisplayDescriptor);
      restoreDevice('getUserMedia', originalUserDescriptor);
      if (originalRecorderDescriptor) Object.defineProperty(window, 'MediaRecorder', originalRecorderDescriptor);
      else delete window.MediaRecorder;
    }
  }, videoBuffer.toString('base64'));
  assert.equal(captureChecks.screenDenied, true, 'Screen-capture permission denial did not recover the controls.');
  assert.equal(captureChecks.unsupported, true, 'Unsupported screen capture did not recover the controls.');
  assert.equal(captureChecks.started, true, 'Screen recording did not enter its active state.');
  assert.equal(captureChecks.screenRecorded, true, 'Screen recording did not import its clip and release capture tracks.');
  assert.equal(captureChecks.webcamDenied, true, 'Webcam permission denial did not reset the toggle.');
  assert.equal(captureChecks.webcamStarted, true, 'Webcam stream did not start.');
  assert.equal(captureChecks.webcamCleaned, true, 'Webcam stream was not stopped when the toggle was cleared.');
  console.log('Espen Pro screen and webcam capture acceptance passed:', JSON.stringify(captureChecks));

  await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(100);
  const mobile=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,page:document.documentElement.scrollWidth,controls:!!document.querySelector('[data-espen-project-save]')?.getClientRects().length,stage:!!document.querySelector('#stage')?.getClientRects().length}));
  assert.equal(mobile.page,mobile.viewport,'Espen Pro page has horizontal overflow on phone.'); assert.equal(mobile.controls,true); assert.equal(mobile.stage,true); assert.deepEqual(diagnostics.pageErrors,[]);
  console.log('Espen Pro top-level editor acceptance passed:',JSON.stringify({saved,restored,mobile,topLevelCaptureContext:'passed'})); await context.close();
} catch(error) { console.error('Espen Pro editor verification failed.\n'+output); throw error; }
finally { await browser?.close(); if(server.exitCode===null){try{if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGTERM');else server.kill('SIGTERM');}catch{} const done=await Promise.race([new Promise(resolve=>server.once('exit',()=>resolve(true))),delay(5000).then(()=>false)]); if(!done&&server.exitCode===null){try{if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGKILL');else server.kill('SIGKILL');}catch{}}}}
