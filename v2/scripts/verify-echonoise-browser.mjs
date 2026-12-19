import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port=4337;
function makeVoicebankWav(){
  const sampleRate=22050,samples=Math.floor(sampleRate*.24),dataBytes=samples*2,buffer=Buffer.alloc(44+dataBytes);
  buffer.write('RIFF',0);buffer.writeUInt32LE(36+dataBytes,4);buffer.write('WAVE',8);
  buffer.write('fmt ',12);buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);
  buffer.writeUInt32LE(sampleRate,24);buffer.writeUInt32LE(sampleRate*2,28);buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);
  buffer.write('data',36);buffer.writeUInt32LE(dataBytes,40);
  for(let i=0;i<samples;i++)buffer.writeInt16LE(Math.round(Math.sin(2*Math.PI*220*i/sampleRate)*5000),44+i*2);
  return buffer;
}

const baseUrl='http://127.0.0.1:'+port+'/curioid/';
const astroBin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(astroBin,['preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{
  cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'
});
let serverOutput='';
server.stdout.on('data',chunk=>{serverOutput+=chunk.toString();});
server.stderr.on('data',chunk=>{serverOutput+=chunk.toString();});
let browserInstance,context;
try{
  let ready=false;
  for(let attempt=0;attempt<60;attempt++){
    if(server.exitCode!==null)throw new Error('Astro preview server exited early.\n'+serverOutput);
    try{const response=await fetch(baseUrl+'apps/echonoise/',{signal:AbortSignal.timeout(1000)});if(response.ok){ready=true;break;}}catch{}
    await delay(500);
  }
  if(!ready)throw new Error('Astro preview server did not become ready.\n'+serverOutput);
  browserInstance=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  context=await browserInstance.newContext({acceptDownloads:true,viewport:{width:1440,height:1000},serviceWorkers:'block'});
  const legacySession=JSON.stringify({
    version:2,bpm:123,key:2,scale:'dorian',tone:'wood',selectedPattern:'B',
    pattern:[[0,1,0,0,1,0,0,0,1,0,0,0,1,0,0,0]],
    patternBanks:{A:[[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],B:[[0,1,0,0,1,0,0,0,1,0,0,0,1,0,0,0]]},
    arrangement:['A','B','B','A'],pianoNotes:[{step:3,midi:72,duration:4,velocity:.65}],pianoNoteLength:4,pianoVelocity:65,
    lyrics:'the neon river carries us home',
    vocalPronunciationOverrides:'neon = N IY1 AO0 N',
    voices:[true,false,true,true,false],levels:[.6,.5,.9,.4,.3],pan:[-.6,-.2,0,.4,.7],
    intervals:[-12,-7,0,5,12],mood:'glass',detuning:35,reverb:65,
    fx:{echo:41,feedback:24,harmonics:52,filter:74,glitch:10,drive:18,stereo:80,decay:54}
  });
  const legacySongs=JSON.stringify([{version:1,name:'Recovered draft',bpm:98,pattern:[[1,0,0,0]],lyrics:'old songbook line'}]);
  const legacyStudies=JSON.stringify([{title:'Recovered lyric study',phrase:'neon river',words:[]}]);
  const legacyStats=JSON.stringify({six:{best:12,plays:3},interval:{best:8,plays:2}});
  await context.addInitScript(values=>{
    for(const [key,value] of Object.entries(values))localStorage.setItem(key,value);
  },{
    'curioid-echonoise-state-v1':legacySession,
    'curioid-echonoise-songbook-v1':legacySongs,
    'curioid-echonoise-lexicon-studies-v1':legacyStudies,
    'curioid-echonoise-arcade-stats-v1':legacyStats,
    'curioid-echonoise-theme-v1':'violet',
    'curioid-echonoise-imported-sound-palettes-v1':JSON.stringify([{name:'Recovered palette',voices:[{wave:'triangle'}]}]),
    'curioid-echo-cabinet-pattern-v1':JSON.stringify([[1,0,1,0]]),
    'curioid-noise-choir-voices-v2':JSON.stringify([true,false,true,false,true]),
    'curioid-echonoise-audio-preference-set-v1':'on',
    'curioid-echonoise-master-muted-v1':'0',
    'curioid-echonoise-master-volume-v1':'64'
  });
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  const legacySourceKeys=[
    'curioid-echonoise-state-v1','curioid-echonoise-songbook-v1','curioid-echonoise-lexicon-studies-v1',
    'curioid-echonoise-arcade-stats-v1','curioid-echonoise-imported-sound-palettes-v1',
    'curioid-echonoise-theme-v1','curioid-echonoise-master-muted-v1','curioid-echonoise-master-volume-v1',
    'curioid-echonoise-audio-preference-set-v1','curioid-echo-cabinet-pattern-v1','curioid-noise-choir-voices-v2'
  ];
  const readLegacySourceValues=async(target=page)=>target.evaluate(keys=>
    Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),legacySourceKeys);

  const allRecords=async(target=page)=>target.evaluate(async()=>{
    const request=indexedDB.open('curioid-v2-storage-v1');
    const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const tx=db.transaction('records','readonly');
    const rows=await new Promise((resolve,reject)=>{const get=tx.objectStore('records').getAll();get.onsuccess=()=>resolve(get.result||[]);get.onerror=()=>reject(get.error);});
    db.close();return rows.filter(row=>row.ownerAppId==='echonoise-os'&&row.namespace==='echonoise-os/workspace');
  });
  const pageErrors=[];
  const responses=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  page.on('response',response=>{if(response.url().includes('/apps/audio/')||response.url().includes('/data/audio/'))responses.push({url:response.url(),status:response.status()});});
  const response=await page.goto(baseUrl+'apps/echonoise/',{waitUntil:'domcontentloaded'});
  assert.equal(response?.status(),200,'The Echonoise 2.0 route did not return HTTP 200.');
  await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await page.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===false);
  assert.equal(await page.locator('.echo-workspace').evaluate(node=>node.inert),true,
    'The workstation must stay inert until the owner approves the full eleven-key bundle.');
  assert.equal((await allRecords()).length,0,
    'Echonoise must not write any of its five slots before the owner confirms the bundle.');
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),legacySession);
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-songbook-v1')),legacySongs);
  const legacySourceBefore=await readLegacySourceValues();
  await page.locator('[data-echo-migration-import]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===true
    && document.querySelector('[data-echo-status]')?.textContent?.includes('RECOVERED'),null,{timeout:20000});
  const importedRows=await allRecords();
  const importedBundle=importedRows.find(row=>row.id==='legacy-migration-bundle');
  const importedSafety=importedRows.find(row=>row.id.startsWith('migration-safety-'));
  assert.ok(importedBundle,'A single eleven-key migration bundle must be stored.');
  assert.ok(importedSafety,'The migration must save a same-owner rollback snapshot.');
  assert.equal(importedBundle.payload.format,'curioid-echonoise-legacy-bundle');
  assert.equal(importedBundle.payload.keys.length,11);
  assert.equal(importedBundle.payload.values['curioid-echonoise-state-v1'],legacySession);
  assert.equal(importedBundle.payload.values['curioid-echonoise-songbook-v1'],legacySongs);
  assert.equal(importedBundle.payload.values['curioid-echonoise-lexicon-studies-v1'],legacyStudies);
  assert.equal(importedBundle.payload.values['curioid-echonoise-arcade-stats-v1'],legacyStats);
  assert.equal(importedBundle.payload.values['curioid-echonoise-theme-v1'],'violet');
  assert.equal(importedBundle.payload.values['curioid-echonoise-master-muted-v1'],'0');
  assert.equal(importedBundle.payload.values['curioid-echonoise-master-volume-v1'],'64');
  assert.equal(importedBundle.payload.values['curioid-echonoise-audio-preference-set-v1'],'on');
  assert.equal(importedBundle.payload.values['curioid-echonoise-imported-sound-palettes-v1'],JSON.stringify([{name:'Recovered palette',voices:[{wave:'triangle'}]}]));
  assert.equal(importedBundle.payload.values['curioid-echo-cabinet-pattern-v1'],JSON.stringify([[1,0,1,0]]));
  assert.equal(importedBundle.payload.values['curioid-noise-choir-voices-v2'],JSON.stringify([true,false,true,false,true]));
  assert.equal(importedSafety.payload.format,'curioid-owner-migration-safety');
  assert.equal(importedSafety.payload.ownerAppId,'echonoise-os');
  assert.equal(importedSafety.payload.destinationRecordId,'legacy-migration-bundle');
  assert.deepEqual(importedSafety.payload.sourceSnapshot?.values,legacySourceBefore,
    'The rollback snapshot must contain every exact original legacy key/value pair.');
  assert.deepEqual(await readLegacySourceValues(),legacySourceBefore,
    'All eleven original localStorage values must remain byte-identical after import.');

  assert.equal(await page.locator('[data-echo-bpm]').inputValue(),'123');
  assert.equal(await page.locator('[data-echo-scale]').inputValue(),'dorian');
  assert.equal(await page.locator('[data-echo-bank="B"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-echo-arrangement="1"]').inputValue(),'B','Legacy arrangement bars were not restored.');
  assert.equal(await page.locator('[data-echo-piano-step="3"][data-echo-piano-midi="72"]').getAttribute('aria-pressed'),'true','Legacy piano-roll notes were not restored.');
  assert.equal(await page.locator('[data-echo-piano-count]').textContent(),'1 NOTES');
  assert.equal(await page.locator('[data-echo-lyrics]').inputValue(),'the neon river carries us home');
  assert.match(await page.locator('[data-echo-song-list]').textContent(),/Recovered draft/);
  assert.match(await page.locator('[data-echonoise-app]').getAttribute('data-theme'),/violet/);
  assert.equal(await page.locator('[data-echo-voice="1"]').isChecked(),false);
  assert.equal(await page.locator('[data-echo-level="2"]').inputValue(),'90');
  assert.equal(await page.locator('[data-echo-pan="3"]').inputValue(),'40');
  assert.equal(await page.locator('[data-echo-fx="echo"]').inputValue(),'41');
  assert.equal(await page.locator('[data-echo-mood]').inputValue(),'glass');
  assert.equal(await page.locator('[data-echo-vocal-root]').inputValue(),'60');
  assert.equal(await page.locator('[data-echo-vocal-vibrato]').inputValue(),'24');
  assert.equal(await page.locator('[data-echo-vocal-articulation]').inputValue(),'62');
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),legacySession);
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-songbook-v1')),legacySongs);
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-lexicon-studies-v1')),legacyStudies);
  assert.deepEqual(await readLegacySourceValues(),legacySourceBefore,
    'Opening the imported workspace must not modify any of the eleven original source keys.');
  const records=async()=>page.evaluate(async()=>{
    const request=indexedDB.open('curioid-v2-storage-v1');
    const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const ids=['session','songbook','lexicon','arcade','preferences'];
    const values={};
    for(const id of ids){
      const tx=db.transaction('records','readonly');
      const value=await new Promise((resolve,reject)=>{
        const get=tx.objectStore('records').get(JSON.stringify(['echonoise-os','echonoise-os/workspace',id]));
        get.onsuccess=()=>resolve(get.result||null);get.onerror=()=>reject(get.error);
      });
      values[id]=value;
    }
    db.close();return values;
  });
  let stored=await records();
  assert.equal(stored.session?.payload?.state?.bpm,123,'Legacy session was not migrated to the app-owned session record.');
  assert.equal(stored.session?.payload?.state?.vocalPronunciationOverrides,'neon = N IY1 AO0 N');
  assert.deepEqual(stored.session?.payload?.state?.arrangement,['A','B','B','A']);
  assert.equal(stored.session?.payload?.state?.pianoNotes?.[0]?.midi,72);
  assert.deepEqual(stored.session?.payload?.state?.voices,[true,false,true,true,false]);
  assert.deepEqual(stored.session?.payload?.state?.levels,[.6,.5,.9,.4,.3]);
  assert.deepEqual(stored.session?.payload?.state?.pan,[-.6,-.2,0,.4,.7]);
  assert.deepEqual(stored.session?.payload?.state?.intervals,[-12,-7,0,5,12]);
  assert.equal(stored.session?.payload?.state?.mood,'glass');
  assert.equal(stored.session?.payload?.state?.fx.echo,41);
  assert.equal(stored.session?.payload?.state?.reverb,65);
  assert.equal(stored.songbook?.payload?.songs?.[0]?.name,'Recovered draft');
  assert.equal(stored.lexicon?.payload?.studies?.[0]?.title,'Recovered lyric study');
  assert.equal(stored.arcade?.payload?.stats?.six?.best,12);
  assert.equal(stored.preferences?.payload?.theme,'violet');

  await page.locator('[data-echo-bpm]').evaluate(element=>{element.value='126';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-overrides]').fill('neon = N IY1 EH0 N');
  await page.locator('[data-echo-lyrics]').fill('the neon river carries us home');
  await page.locator('[data-echo-track="0"][data-echo-step="2"]').click();
  await page.locator('[data-echo-arrangement="1"]').selectOption('C');
  await page.locator('[data-echo-piano-length]').evaluate(element=>{element.value='6';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-piano-step="5"][data-echo-piano-midi="76"]').click();
  await page.locator('[data-echo-voice="1"]').check();
  await page.locator('[data-echo-interval="3"]').selectOption('7');
  await page.locator('[data-echo-level="2"]').evaluate(element=>{element.value='74';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-pan="3"]').evaluate(element=>{element.value='-45';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-fx="echo"]').evaluate(element=>{element.value='58';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-mood]').selectOption('bright');
  await page.locator('[data-echo-interval="3"]').selectOption('7');
  await page.locator('[data-echo-detune]').evaluate(element=>{element.value='48';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-reverb]').evaluate(element=>{element.value='72';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-vocal-root]').evaluate(element=>{element.value='64';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-vocal-vibrato]').evaluate(element=>{element.value='42';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('[data-echo-vocal-articulation]').evaluate(element=>{element.value='76';element.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(async()=>{
    const request=indexedDB.open('curioid-v2-storage-v1');
    const db=await new Promise(resolve=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(null);});
    if(!db)return false;
    const tx=db.transaction('records','readonly');
    const record=await new Promise(resolve=>{const get=tx.objectStore('records').get(JSON.stringify(['echonoise-os','echonoise-os/workspace','session']));get.onsuccess=()=>resolve(get.result||null);get.onerror=()=>resolve(null);});
    const state=record?.payload?.state;
    db.close();return state?.bpm===126&&state?.vocalPronunciationOverrides==='neon = N IY1 EH0 N'&&state?.lyrics==='the neon river carries us home'&&state?.patternBanks?.B?.[0]?.[2]===true&&state?.arrangement?.[1]==='C'&&state?.pianoNoteLength===6&&state?.pianoNotes?.some(note=>note.step===5&&note.midi===76&&note.duration===6)&&state?.pianoNotes?.some(note=>note.step===3&&note.midi===72&&note.duration===4&&note.velocity===.65)&&state?.voices?.[1]===true&&state?.levels?.[2]===.74&&state?.pan?.[3]===-.45&&state?.intervals?.[3]===7&&state?.fx?.echo===58&&state?.mood==='bright'&&state?.detuning===48&&state?.reverb===72&&state?.vocalRootPitch===64&&state?.vocalVibrato===42&&state?.vocalArticulation===76;
  },null,{timeout:10000});
  await page.locator('[data-echo-save-song]').click();
  await page.waitForFunction(async()=>{
    const request=indexedDB.open('curioid-v2-storage-v1');
    const db=await new Promise(resolve=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(null);});
    if(!db)return false;
    const tx=db.transaction('records','readonly');
    const record=await new Promise(resolve=>{const get=tx.objectStore('records').get(JSON.stringify(['echonoise-os','echonoise-os/workspace','songbook']));get.onsuccess=()=>resolve(get.result||null);get.onerror=()=>resolve(null);});
    const songs=record?.payload?.songs||[],saved=songs[1];
    db.close();return songs.length===2&&saved?.arrangement?.[1]==='C'&&saved?.pianoNotes?.some(note=>note.step===5&&note.midi===76&&note.duration===6)&&saved?.pianoNotes?.some(note=>note.step===3&&note.midi===72&&note.duration===4)&&saved?.voices?.[1]===true&&saved?.levels?.[2]===.74&&saved?.pan?.[3]===-.45&&saved?.fx?.echo===58&&saved?.mood==='bright'&&saved?.vocalRootPitch===64&&saved?.vocalVibrato===42&&saved?.vocalArticulation===76;
  });
  await page.locator('[data-echo-play]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-stop]')?.disabled===false);
  await page.waitForFunction(()=>document.querySelector('[data-echo-position]')?.textContent?.includes('BAR 02 / PATTERN C'),null,{timeout:10000});
  await page.locator('[data-echo-stop]').click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),legacySession,'The new studio modified its original legacy session key.');
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-songbook-v1')),legacySongs,'The new studio modified its original legacy songbook.');
  await page.locator('[data-echo-analyze]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-lex-status]')?.textContent?.includes('ANALYSIS COMPLETE'),null,{timeout:60000});
  assert.ok(responses.some(item=>item.url.includes('/data/audio/vocal-lexicon-data.json')&&item.status===200),'The shared dictionary data did not load for the lyric lab.');
  const otoLines=['AA','AE','AH','AO','AW','AY','EH','ER','EY','IH','IY','OW','OY','UH','UW','TH','N','IY','EH'].map(alias=>'tone.wav='+alias+',0,90,-20,12,10').join('\n')+'\n'+'tone.wav=th,0,90,-20,12,10\n'+'tone.wav=kae,0,90,-20,12,10';
  await page.locator('[data-echo-voicebank-files]').setInputFiles([
    {name:'oto.ini',mimeType:'text/plain',buffer:Buffer.from(otoLines)},
    {name:'tone.wav',mimeType:'audio/wav',buffer:makeVoicebankWav()}
  ]);
  await page.waitForFunction(()=>document.querySelector('[data-echo-vb-summary]')?.textContent?.includes('READY'));
  assert.equal(await page.locator('[data-echo-vb-files]').textContent(),'1');
  assert.ok(Number(await page.locator('[data-echo-vb-aliases]').textContent())>=15,'oto.ini aliases did not resolve to the selected WAV sample.');
  await page.locator('[data-echo-alias-overrides]').fill('DH = th\nK AE = kae');
  await page.locator('[data-echo-voicebank-save]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-vb-status]')?.textContent?.includes('ALIAS MAP SAVED'),null,{timeout:15000});
  await page.locator('[data-echo-lyrics]').fill('the neon river carries us home.');
  await page.locator('[data-echo-vocal-generate]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-vocal-status]')?.textContent?.includes('syllables generated'),null,{timeout:30000});
  assert.ok(await page.locator('[data-echo-vocal-note]').count()>=8,'The phoneme synthesizer did not build a syllable melody from the shared lexicon.');
  assert.ok(await page.locator('[data-echo-vocal-phrase-break="true"]').count()>=1,'Vocal phrase generation must retain punctuation as phrase timing.');
  assert.ok(Number(await page.locator('[data-echo-vocal-note]').last().getAttribute('data-echo-vocal-start'))>Number(await page.locator('[data-echo-vocal-note]').first().getAttribute('data-echo-vocal-start')),'Generated syllables must have an ordered performance timeline.');
  await page.locator('[data-echo-vocal-play]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-vocal-stop]')?.disabled===false);
  await page.locator('[data-echo-vocal-stop]').click();
  assert.match(await page.locator('[data-echo-vocal-status]').textContent(),/VOICE STOPPED/);
  await page.locator('[data-echo-vocal-play]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-vocal-status]')?.textContent?.includes('VOICEBANK SINGING'),null,{timeout:15000});
  assert.equal(await page.locator('[data-echo-vb-loaded]').textContent(),'1','The WAV sample was not decoded lazily on first recorded-voice playback.');
  assert.match(await page.locator('[data-echo-vocal-status]').textContent(),/PHONETIC FALLBACKS/,'Missing voicebank consonants must use synthetic phoneme fallback, not plain MIDI substitution.');
  await page.locator('[data-echo-vocal-stop]').click();
  assert.match(await page.locator('[data-echo-vocal-status]').textContent(),/VOICE STOPPED/);

  await page.locator('[data-echo-arcade-mode="six"]').click();
  await page.locator('[data-echo-arcade-start]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-stage]')?.hidden===false);
  assert.equal(await page.locator('[data-echo-arcade-lane]').count(),6,'Rhythm Grid must expose six touch lanes.');
  await page.locator('[data-echo-arcade-lane="0"]').click();
  await page.locator('[data-echo-arcade-stop]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-status]')?.textContent?.includes('RECORD SAVED'));
  await page.locator('[data-echo-arcade-mode="center"]').click();
  await page.locator('[data-echo-arcade-start]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-stage]')?.hidden===false);
  assert.equal(await page.locator('[data-echo-arcade-lane]').count(),4,'Center Guard must expose four touch directions.');
  await page.locator('[data-echo-arcade-lane="2"]').click();
  await page.locator('[data-echo-arcade-stop]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-status]')?.textContent?.includes('RECORD SAVED'));
  await page.locator('[data-echo-arcade-mode="interval"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-quiz]')?.hidden===false);
  assert.equal(await page.locator('[data-echo-arcade-answer]').count(),4,'Interval Ear must provide four answer choices.');
  await page.locator('[data-echo-arcade-replay]').click();
  await page.locator('[data-echo-arcade-answer]').first().click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-next]')?.disabled===false);
  await page.locator('[data-echo-arcade-next]').click();
  await page.locator('[data-echo-arcade-finish]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-status]')?.textContent?.includes('RECORD SAVED'));
  await page.locator('[data-echo-arcade-mode="chord"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-quiz]')?.hidden===false);
  await page.locator('[data-echo-arcade-replay]').click();
  await page.locator('[data-echo-arcade-answer]').first().click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-next]')?.disabled===false);
  await page.locator('[data-echo-arcade-finish]').click();
  await page.waitForFunction(()=>document.querySelector('[data-echo-arcade-status]')?.textContent?.includes('RECORD SAVED'));
  stored=await records();
  assert.equal(stored.arcade?.payload?.stats?.six?.best,12,'Legacy Rhythm Grid record was not preserved.');
  assert.ok(stored.arcade?.payload?.stats?.six?.plays>=4,'Rhythm Grid session count was not incremented in the owner record.');
  assert.ok(stored.arcade?.payload?.stats?.center?.sessions>=1,'Center Guard result was not saved.');
  assert.ok(stored.arcade?.payload?.stats?.interval?.sessions>=1,'Interval Ear result was not saved.');
  assert.ok(stored.arcade?.payload?.stats?.chord?.sessions>=1,'Chord Ear result was not saved.');
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-arcade-stats-v1')),legacyStats,'Music Arcade must preserve its original localStorage records as read-only source data.');
  assert.deepEqual(await readLegacySourceValues(),legacySourceBefore,
    'Saving all five new owner stores must leave all eleven original legacy keys byte-identical.');
  const downloadWait=page.waitForEvent('download');
  await page.locator('[data-echo-export]').click();
  const download=await downloadWait;
  assert.equal(download.suggestedFilename(),'echonoise-studio-backup.json');
  await page.waitForFunction(()=>document.querySelector('[data-echonoise-app]')?.dataset.theme==='violet');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await page.waitForFunction(()=>document.querySelector('[data-echo-status]')?.textContent?.includes('RECOVERED'));
  assert.deepEqual(await readLegacySourceValues(),legacySourceBefore,
    'Reload recovery must not alter any of the eleven original keys.');
  assert.equal(await page.locator('[data-echo-arrangement="1"]').inputValue(),'C','Saved arrangement was not restored after browser reload.');
  assert.equal(await page.locator('[data-echo-piano-step="5"][data-echo-piano-midi="76"]').getAttribute('aria-pressed'),'true','Saved piano note was not restored after browser reload.');
  assert.equal(await page.locator('[data-echo-voice="1"]').isChecked(),true,'Choir Matrix voice enable was not restored after reload.');
  assert.equal(await page.locator('[data-echo-level="2"]').inputValue(),'74','Audio Console level was not restored after reload.');
  assert.equal(await page.locator('[data-echo-pan="3"]').inputValue(),'-45','Audio Console pan was not restored after reload.');
  assert.equal(await page.locator('[data-echo-fx="echo"]').inputValue(),'58','EchoWeave effect was not restored after reload.');
  assert.equal(await page.locator('[data-echo-vocal-root]').inputValue(),'64','Vocal Synth pitch was not restored after reload.');
  assert.equal(await page.locator('[data-echo-vocal-vibrato]').inputValue(),'42','Vocal Synth vibrato was not restored after reload.');
  assert.equal(await page.locator('[data-echo-vocal-articulation]').inputValue(),'76','Vocal Synth articulation was not restored after reload.');
  assert.equal(await page.locator('[data-echo-alias-overrides]').inputValue(),'DH = th\nK AE = kae','Voicebank alias mappings were not restored after reload.');
  assert.match(await page.locator('[data-echo-vb-summary]').textContent(),/NO BANK LOADED/,'Recorded samples must remain session-local and require re-import after reload.');
  assert.equal(await page.locator('[data-echo-vb-files]').textContent(),'0');
  assert.match(await page.locator('[data-echo-arcade-records]').textContent(),/Rhythm Grid[\s\S]*Center Guard[\s\S]*Interval Ear[\s\S]*Chord Ear/,'All four Music Arcade records should be restored and visible after reload.');
  await page.locator('[data-echo-throat]').click();
  await page.waitForURL(/\/apps\/throat-lab\//);
  assert.equal(await page.locator('#word-input').inputValue(),'the neon river carries us home.','Echonoise did not hand its punctuated lyric to the standalone THROAT route.');
  await page.locator('#build-phrase').click();
  await page.waitForFunction(()=>document.querySelector('#word-status')?.textContent==='READY TO PERFORM',null,{timeout:60000});
  const phones=await page.locator('.phoneme-chip[data-word="neon"] small').textContent();
  assert.match(phones||'',/N IY1 EH0 N/,'THROAT did not read the latest Echonoise 2.0 pronunciation override by reference.');
  assert.equal(await page.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),legacySession,'THROAT modified the legacy Echonoise state.');

  await page.reload({waitUntil:'domcontentloaded'}).catch(()=>{});
  assert.deepEqual(pageErrors,[],'Echonoise / THROAT raised uncaught browser errors.');
  // Fresh path: select a new workspace without importing any of the eleven original keys.
  const freshContext=await browserInstance.newContext({viewport:{width:1280,height:850},serviceWorkers:'block'});
  await freshContext.addInitScript(raw=>localStorage.setItem('curioid-echonoise-state-v1',raw),legacySession);
  const freshPage=await freshContext.newPage();
  const freshResponse=await freshPage.goto(baseUrl+'apps/echonoise/',{waitUntil:'domcontentloaded'});
  assert.equal(freshResponse?.status(),200);
  await freshPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await freshPage.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===false);
  const freshOriginal=await freshPage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1'));
  await freshPage.locator('[data-echo-migration-fresh]').click();
  await freshPage.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===true);
  const freshRows=await allRecords(freshPage);
  assert.equal(freshRows.length,1,'Fresh start should create only the durable migration-choice marker.');
  assert.equal(freshRows[0].id,'migration-choice');
  assert.equal(freshRows[0].payload.format,'curioid-echonoise-migration-choice');
  assert.equal(freshRows[0].payload.choice,'fresh');
  assert.equal(freshRows.some(row=>row.id==='legacy-migration-bundle'),false);
  assert.equal(freshRows.some(row=>row.id.startsWith('migration-safety-')),false);
  assert.equal(await freshPage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),freshOriginal);
  await freshPage.reload({waitUntil:'domcontentloaded'});
  await freshPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true'
    &&document.querySelector('[data-echo-migration]')?.hidden===true);
  assert.equal((await allRecords(freshPage)).some(row=>row.id==='legacy-migration-bundle'),false);
  assert.equal(await freshPage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),freshOriginal);
  await freshContext.close();

  // Stale path: changing any source key after the preview blocks the whole bundle before writes.
  const staleContext=await browserInstance.newContext({viewport:{width:1280,height:850},serviceWorkers:'block'});
  await staleContext.addInitScript(raw=>{
    if(sessionStorage.getItem('curioid-echonoise-stale-test-seeded')!=='1'){
      localStorage.setItem('curioid-echonoise-state-v1',raw);
      sessionStorage.setItem('curioid-echonoise-stale-test-seeded','1');
    }
  },legacySession);
  const stalePage=await staleContext.newPage();
  await stalePage.goto(baseUrl+'apps/echonoise/',{waitUntil:'domcontentloaded'});
  await stalePage.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===false);
  const changedSession=JSON.stringify({...JSON.parse(legacySession),bpm:131});
  await stalePage.evaluate(value=>localStorage.setItem('curioid-echonoise-state-v1',value),changedSession);
  await stalePage.locator('[data-echo-migration-import]').click();
  await stalePage.waitForFunction(()=>document.querySelector('[data-echo-migration-message]')?.textContent?.includes('changed after review'));
  assert.equal((await allRecords(stalePage)).length,0,'A stale source must be rejected before bundle or safety writes.');
  assert.equal(await stalePage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),changedSession);
  assert.equal(await stalePage.locator('[data-echo-migration-import]').isDisabled(),true);
  await stalePage.locator('[data-echo-migration-fresh]').click();
  await stalePage.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===true);
  assert.equal((await allRecords(stalePage)).filter(row=>row.id==='migration-choice').length,1);
  assert.equal((await allRecords(stalePage)).some(row=>row.id==='legacy-migration-bundle'),false);
  assert.equal(await stalePage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),changedSession);
  await staleContext.close();

  // Malformed path: unparseable legacy JSON remains byte-identical and can only be bypassed via fresh start.
  const malformedContext=await browserInstance.newContext({viewport:{width:900,height:800},serviceWorkers:'block'});
  await malformedContext.addInitScript(()=>localStorage.setItem('curioid-echonoise-state-v1','{malformed'));
  const malformedPage=await malformedContext.newPage();
  await malformedPage.goto(baseUrl+'apps/echonoise/',{waitUntil:'domcontentloaded'});
  await malformedPage.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===false);
  await malformedPage.waitForFunction(()=>document.querySelector('[data-echo-migration-import]')?.disabled===true);
  assert.equal((await allRecords(malformedPage)).length,0,'Malformed source data must not create a destination bundle or rollback record.');
  assert.match(await malformedPage.locator('[data-echo-migration-message]').textContent(),/JSON record is malformed/);
  assert.equal(await malformedPage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),'{malformed');
  await malformedPage.locator('[data-echo-migration-fresh]').click();
  await malformedPage.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===true);
  assert.equal((await allRecords(malformedPage)).some(row=>row.id==='legacy-migration-bundle'),false);
  assert.equal((await allRecords(malformedPage)).some(row=>row.id.startsWith('migration-safety-')),false);
  assert.equal(await malformedPage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),'{malformed');
  await malformedContext.close();

  // Invalid pre-existing bundle: keep it for recovery but still allow an explicit fresh-workspace choice.
  const invalidContext=await browserInstance.newContext({viewport:{width:900,height:800},serviceWorkers:'block'});
  const invalidSeedPage=await invalidContext.newPage();
  assert.equal((await invalidSeedPage.goto(baseUrl,{waitUntil:'domcontentloaded'}))?.status(),200);
  await invalidSeedPage.evaluate(async()=>{
    const request=indexedDB.open('curioid-v2-storage-v1',1);
    const db=await new Promise((resolve,reject)=>{
      request.onupgradeneeded=()=>{
        const database=request.result;
        if(!database.objectStoreNames.contains('records')){
          const store=database.createObjectStore('records',{keyPath:'storageKey'});
          store.createIndex('byOwnerNamespace',['ownerAppId','namespace'],{unique:false});
          store.createIndex('byOwner','ownerAppId',{unique:false});
          store.createIndex('byUpdatedAt','updatedAt',{unique:false});
        }
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    const now=new Date().toISOString();
    const tx=db.transaction('records','readwrite');
    tx.objectStore('records').put({
      storageKey:JSON.stringify(['echonoise-os','echonoise-os/workspace','legacy-migration-bundle']),
      ownerAppId:'echonoise-os',
      namespace:'echonoise-os/workspace',
      id:'legacy-migration-bundle',
      schemaVersion:1,
      createdAt:now,
      updatedAt:now,
      payload:{format:'broken-echonoise-bundle',version:99}
    });
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
    db.close();
  });
  const invalidPage=await invalidContext.newPage();
  assert.equal((await invalidPage.goto(baseUrl+'apps/echonoise/',{waitUntil:'domcontentloaded'}))?.status(),200);
  await invalidPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await invalidPage.waitForFunction(()=>document.querySelector('[data-echo-migration]')?.hidden===false);
  assert.equal(await invalidPage.locator('[data-echo-migration-import]').isDisabled(),true,
    'An invalid recovery bundle must never be treated as importable.');
  assert.equal(await invalidPage.locator('[data-echo-migration-fresh]').isEnabled(),true,
    'A fresh workspace must remain available when an invalid bundle is preserved.');
  await invalidPage.locator('[data-echo-migration-fresh]').click();
  await invalidPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true'
    &&document.querySelector('[data-echo-migration]')?.hidden===true);
  const invalidRows=await allRecords(invalidPage);
  const preservedInvalid=invalidRows.find(row=>row.id==='legacy-migration-bundle');
  const freshChoice=invalidRows.find(row=>row.id==='migration-choice');
  assert.equal(preservedInvalid?.payload?.format,'broken-echonoise-bundle',
    'The invalid source bundle must remain preserved for manual recovery.');
  assert.equal(freshChoice?.payload?.choice,'fresh',
    'The fresh choice must explicitly bypass the invalid recovery bundle.');
  assert.equal(await invalidPage.evaluate(()=>localStorage.getItem('curioid-echonoise-state-v1')),null);
  await invalidPage.reload({waitUntil:'domcontentloaded'});
  await invalidPage.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true'
    &&document.querySelector('[data-echo-migration]')?.hidden===true);
  const afterInvalidReload=await allRecords(invalidPage);
  assert.equal(afterInvalidReload.find(row=>row.id==='legacy-migration-bundle')?.payload?.format,'broken-echonoise-bundle');
  assert.equal(afterInvalidReload.find(row=>row.id==='migration-choice')?.payload?.choice,'fresh');
  await invalidContext.close();

  console.log('Echonoise/THROAT Chromium acceptance passed: explicit eleven-key import bundle, same-owner rollback, fresh start, stale-source rejection, malformed-source preservation, five slot stores, five-voice sequencer, arrangement playback, piano roll, Songbook, reload recovery, voicebank lifecycle and standalone THROAT handoff.');
}catch(error){
  console.error('Echonoise/THROAT browser verification failed.\n'+serverOutput);
  throw error;
}finally{
  await context?.close();await browserInstance?.close();
  if(server.exitCode===null){
    try{if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGTERM');else server.kill('SIGTERM');}catch{}
    const exited=await Promise.race([new Promise(resolve=>server.once('exit',()=>resolve(true))),delay(5000).then(()=>false)]);
    if(!exited&&server.exitCode===null){try{if(process.platform!=='win32'&&server.pid)process.kill(-server.pid,'SIGKILL');else server.kill('SIGKILL');}catch{}}
  }
}
