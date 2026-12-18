/* CURIOID category bundle: sound-motion. Release identity is synchronized from the homepage footer. */
(() => {
  'use strict';
  const window = globalThis.window;

async function commitFrequencyGarden({locks,storage,key,expectedRaw,createNext,isActive=()=>true}){
  if(!locks||typeof locks.request!=='function')return{ok:false,reason:'lock-unavailable'};
  return locks.request('curioid:frequency-garden:v2',{mode:'exclusive'},async()=>{
    if(!isActive())return{ok:false,reason:'disposed'};
    const current=storage.getItem(key);
    if(current!==expectedRaw)return{ok:false,reason:'conflict',current};
    const next=createNext();
    if(next===null)return{ok:false,reason:'no-change'};
    const serialized=JSON.stringify(next);
    if(serialized.length>24000)return{ok:false,reason:'too-large'};
    storage.setItem(key,serialized);
    const verified=storage.getItem(key);
    if(verified!==serialized)return{ok:false,reason:'verify-failed',current:verified,serialized,next};
    return{ok:true,serialized,next};
  });
}

function frequencyMarkup(){return projectFrame('Sound & motion / 01','Frequency Garden','Plant a few tones, then move around them. The garden is an instrument: each bloom has a pitch, a place and a tendency to return.',`<div class="tool-canvas-wrap frequency-wrap"><canvas class="tool-canvas frequency-canvas" aria-label="Interactive sound garden"></canvas><div class="canvas-overlay"><span>TOUCH THE BLOOMS TO PLAY</span><span data-plant-count>0 PLANTS</span></div></div><div class="tool-button-row">${action('＋ Plant a tone','plant-tone',true)}${action('Clear garden','clear-garden')}${action('↓ Export garden image','garden-export')}${action('Save garden data backup','garden-json-export')}</div><div class="tool-control"><label for="frequency-garden-phrase">Grow blooms from a phrase</label><input id="frequency-garden-phrase" type="text" maxlength="160" autocomplete="off" spellcheck="false" data-garden-phrase placeholder="e.g. the quiet garden"><button type="button" class="tool-button" data-action="garden-phrase-grow">✿ Grow phrase</button><p class="tool-small" data-garden-phrase-status role="status" aria-live="polite">Known English syllables shape petals and placement. No sound plays until you touch a bloom.</p></div><p class="tool-small" data-garden-storage-status role="status" aria-live="polite">Garden changes are saved in this browser.</p><button type="button" class="tool-button" data-garden-recovery-reset hidden>Replace damaged garden after export</button>`,panel('Sound environment',range('Resonance','resonance',0,100,55)+select('Waveform','garden-wave',[['sine','Sine / soft'],['triangle','Triangle / warm'],['sawtooth','Saw / bright'],['square','Square / hollow']])+`<p class="tool-small">Audio is silent until you touch a bloom or plant a tone. Click the garden to place a plant at that point. Phrase planting uses the shared on-device English pronunciation lexicon and does not play audio.</p>`),'Uses generated tones through Web Audio. Browsers require a user gesture before audio starts.');}

function bindFrequency(root){const canvas=$('.frequency-canvas',root);const storageKey='curioid-frequency-garden-v2',storageStatus=$('[data-garden-storage-status]',root),recoveryResetButton=$('[data-garden-recovery-reset]',root),jsonExportButton=$('[data-action="garden-json-export"]',root),phraseInput=$('[data-garden-phrase]',root),phraseButton=$('[data-action="garden-phrase-grow"]',root),phraseStatus=$('[data-garden-phrase-status]',root);let plants=[],ac=null,master=null,gardenReadOnly=false,gardenRaw=null,gardenStorageReadable=false,gardenRecoveryExported=false,gardenRecoveryRaw=null,gardenRecoveryAllowed=false,gardenQueue=Promise.resolve(),disposed=false,phraseRevision=0,phraseBusy=false;const defaults=[{x:.22,y:.58,color:'#d6ff69',phase:.2,petals:8,size:1.05},{x:.43,y:.34,color:'#baa7ff',phase:1.8,petals:11,size:.82},{x:.68,y:.57,color:'#85e6da',phase:3.1,petals:7,size:1.18},{x:.84,y:.3,color:'#ff9cba',phase:4.6,petals:9,size:.76}];const setGardenStatus=message=>{if(storageStatus)storageStatus.textContent=message;};try{gardenRaw=localStorage.getItem(storageKey);gardenStorageReadable=true;if(gardenRaw!==null){if(gardenRaw.length>24000)throw new Error('The saved garden exceeds the 24 KB safety limit.');const saved=JSON.parse(gardenRaw);if(!Array.isArray(saved)||saved.length>20||saved.some(p=>!p||typeof p!=='object'||Array.isArray(p)||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1||typeof p.color!=='string'||!/^#[0-9a-f]{6}$/i.test(p.color)||(p.phase!==undefined&&!Number.isFinite(p.phase))||(p.petals!==undefined&&(!Number.isInteger(p.petals)||p.petals<4||p.petals>16))||(p.size!==undefined&&(!Number.isFinite(p.size)||p.size<.4||p.size>1.6))))throw new Error('The saved garden has invalid entries.');plants=saved.map(p=>({...p}));}else plants=defaults.map(p=>({...p}));}catch(error){gardenReadOnly=true;gardenRecoveryRaw=typeof gardenRaw==='string'?gardenRaw:null;gardenRecoveryAllowed=gardenStorageReadable&&gardenRecoveryRaw!==null;plants=[];setGardenStatus(`GARDEN READ-ONLY / ${String(error?.message||error).slice(0,140)} Original data has not been changed.`);if(jsonExportButton)jsonExportButton.disabled=!gardenStorageReadable||gardenRecoveryRaw===null;toast(null,`Frequency Garden is read-only because its saved data could not be verified. Original storage was left untouched. ${String(error?.message||error).slice(0,120)}`);}if(!gardenStorageReadable){gardenReadOnly=true;setGardenStatus('GARDEN UNAVAILABLE / Browser storage could not be read. Restore storage access before editing or recovery.');if(jsonExportButton)jsonExportButton.disabled=true;}const gardenLocks=window.navigator?.locks||null;
    const markGardenConflict=current=>{gardenReadOnly=true;gardenRecoveryRaw=typeof current==='string'?current:null;gardenRecoveryAllowed=false;gardenRecoveryExported=false;if(jsonExportButton)jsonExportButton.disabled=gardenRecoveryRaw===null;if(recoveryResetButton)recoveryResetButton.hidden=true;setGardenStatus('GARDEN CONFLICT / Another tab changed this garden. Its newer value was left untouched. Export the current data and reload before editing.');};
    const queueGardenUpdate=(makeNext,onSaved)=>{
      const task=gardenQueue.then(async()=>{
        if(disposed)return false;
        if(gardenReadOnly){setGardenStatus('GARDEN LOCKED / Export the original data before replacing it.');toast(null,'Garden edits are paused until the saved data can be recovered.');return false;}
        if(!gardenStorageReadable){setGardenStatus('GARDEN UNAVAILABLE / Browser storage is not readable. No changes were made.');return false;}
        let next=null,serialized=null;
        try{
          const result=await commitFrequencyGarden({locks:gardenLocks,storage:localStorage,key:storageKey,expectedRaw:gardenRaw,createNext:()=>{next=makeNext(plants.map(p=>({...p})));serialized=next===null?null:JSON.stringify(next);return next;},isActive:()=>!disposed});
          if(disposed||result.reason==='disposed')return false;
          if(result.ok){gardenRaw=result.serialized;plants=result.next;setGardenStatus('GARDEN SAVED / The current plants are stored in this browser.');$('[data-plant-count]',root).textContent=`${plants.length} PLANTS`;sim.redraw();if(onSaved)onSaved(result.next);return true;}
          if(result.reason==='conflict'){markGardenConflict(result.current);return false;}
          if(result.reason==='verify-failed'){markGardenConflict(result.current);setGardenStatus('GARDEN CONFLICT / The replacement could not be verified against the latest stored value. Editing is paused to protect the current data. Export it and reload before editing.');return false;}
          if(result.reason==='lock-unavailable'){setGardenStatus('GARDEN NOT SAVED / This browser does not support safe cross-tab saving (Web Locks). No changes were made.');toast(null,'Frequency Garden needs Web Locks to prevent two tabs overwriting each other.');return false;}
          if(result.reason==='too-large'){setGardenStatus('GARDEN NOT SAVED / The garden data exceeds the 24 KB safety limit.');return false;}
          if(result.reason==='no-change')return false;
          setGardenStatus('GARDEN NOT SAVED / The saved data could not be verified. The previous saved value was not deliberately replaced.');return false;
        }catch(error){
          let current;
          try{current=localStorage.getItem(storageKey);}catch(readError){gardenReadOnly=true;gardenRecoveryRaw=typeof gardenRaw==='string'?gardenRaw:null;if(jsonExportButton)jsonExportButton.disabled=gardenRecoveryRaw===null;setGardenStatus(`GARDEN RECOVERY REQUIRED / Storage could not be inspected (${String(readError?.message||readError).slice(0,100)}). No rollback was attempted.`);return false;}
          if(typeof serialized==='string'&&current===serialized){gardenRaw=serialized;plants=next||plants;setGardenStatus('GARDEN SAVED / The write was present on verification retry.');$('[data-plant-count]',root).textContent=`${plants.length} PLANTS`;sim.redraw();if(onSaved)onSaved(plants);return true;}
          if(current!==gardenRaw){markGardenConflict(current);return false;}
          setGardenStatus(`GARDEN NOT SAVED / ${String(error?.message||error).slice(0,150)} The previous saved plants remain intact.`);toast(null,`Garden was not changed: ${String(error?.message||error).slice(0,180)}`);return false;
        }
      });
      gardenQueue=task.then(()=>undefined,()=>undefined);
      return task;
    };
    const restoreGarden=()=>{
      const task=gardenQueue.then(async()=>{
        if(disposed||!gardenReadOnly||!gardenRecoveryAllowed||!gardenRecoveryExported||typeof gardenRecoveryRaw!=='string')return false;
        const previous=gardenRecoveryRaw;
        try{
          const result=await commitFrequencyGarden({locks:gardenLocks,storage:localStorage,key:storageKey,expectedRaw:previous,createNext:()=>defaults.map(p=>({...p})),isActive:()=>!disposed});
          if(disposed||result.reason==='disposed')return false;
          if(result.ok){gardenRaw=result.serialized;plants=result.next;gardenReadOnly=false;gardenRecoveryRaw=null;gardenRecoveryAllowed=false;gardenRecoveryExported=false;gardenStorageReadable=true;if(jsonExportButton)jsonExportButton.disabled=false;if(recoveryResetButton)recoveryResetButton.hidden=true;$('[data-plant-count]',root).textContent=`${plants.length} PLANTS`;sim.redraw();setGardenStatus('GARDEN RESTORED / Default plants replaced the damaged data in one verified write.');return true;}
          if(result.reason==='conflict'){markGardenConflict(result.current);setGardenStatus('GARDEN CONFLICT / The stored value changed after export. Nothing was replaced; export the newer value before recovery.');return false;}
          if(result.reason==='verify-failed'){markGardenConflict(result.current);setGardenStatus('GARDEN RESET CONFLICT / The replacement could not be verified against the latest stored value. Recovery is paused; preserve the current data and reload before trying again.');return false;}
          if(result.reason==='lock-unavailable'){setGardenStatus('GARDEN RESET BLOCKED / This browser does not support safe cross-tab recovery (Web Locks). The original data remains unchanged.');return false;}
          setGardenStatus('GARDEN RESET FAILED / The replacement could not be verified. The original stored value was not removed first.');return false;
        }catch(error){
          let current;
          try{current=localStorage.getItem(storageKey);}catch(readError){gardenReadOnly=true;gardenRecoveryRaw=previous;setGardenStatus(`GARDEN RECOVERY FAILED / Current storage could not be inspected (${String(readError?.message||readError).slice(0,90)}). No rollback was attempted; preserve the exported copy.`);return false;}
          if(current!==previous)markGardenConflict(current);
          else setGardenStatus(`GARDEN RESET CANCELLED / ${String(error?.message||error).slice(0,130)} Original data remains intact.`);
          return false;
        }
      });
      gardenQueue=task.then(()=>undefined,()=>undefined);
      return task;
    };
    jsonExportButton?.addEventListener('click',async()=>{if(disposed)return;await gardenQueue;if(disposed)return;if(!gardenStorageReadable){setGardenStatus('RECOVERY EXPORT UNAVAILABLE / Browser storage could not be read. Restore access first.');return;}const payload=gardenReadOnly&&typeof gardenRecoveryRaw==='string'?gardenRecoveryRaw:JSON.stringify(plants,null,2);const recoveryName=gardenRecoveryAllowed?'frequency-garden-raw-recovery.json':gardenReadOnly?'frequency-garden-conflict-copy.json':'frequency-garden.json';try{const ok=await downloadBlob(new Blob([payload],{type:'application/json'}),recoveryName,{requirePersistent:gardenReadOnly,source:'Frequency Garden recovery'});if(ok){gardenRecoveryExported=true;setGardenStatus(gardenRecoveryAllowed?'RAW RECOVERY COPY SAVED IN BROWSER VAULT / You may now choose to replace the damaged garden.':gardenReadOnly?'CONFLICT COPY SAVED IN BROWSER VAULT / Reload before editing.':'GARDEN DATA BACKUP SAVED IN BROWSER VAULT.');if(gardenRecoveryAllowed&&recoveryResetButton)recoveryResetButton.hidden=false;}else setGardenStatus('GARDEN BACKUP NOT CONFIRMED / Original data remains unchanged.');}catch(error){setGardenStatus(`GARDEN BACKUP FAILED / ${String(error?.message||error).slice(0,140)}`);}});recoveryResetButton?.addEventListener('click',async()=>{if(disposed||!gardenReadOnly||!gardenRecoveryAllowed||!gardenRecoveryExported||typeof gardenRecoveryRaw!=='string')return;if(!confirm('The original raw garden data has been saved to Browser Vault. Replace the damaged garden with its default plants?'))return;await restoreGarden();});const bloomSprites=new Map();function getBloomSprite(p,size,petals){const key=p.color+'|'+size+'|'+petals;let sprite=bloomSprites.get(key);if(sprite)return sprite;const pad=Math.ceil(25*size+4),surface=document.createElement('canvas');surface.width=surface.height=pad*2;const art=surface.getContext('2d');if(!art)return null;art.translate(pad,pad);for(let petal=0;petal<petals;petal++){art.save();art.rotate(petal/petals*Math.PI*2);art.beginPath();art.ellipse(0,-12*size,4.6*size,11*size,0,0,Math.PI*2);art.fillStyle=p.color;art.globalAlpha=.84;art.fill();art.strokeStyle='#fff7';art.lineWidth=.65;art.stroke();art.restore();}art.globalAlpha=1;const core=art.createRadialGradient(-2,-3,1,0,0,6*size);core.addColorStop(0,'#fff');core.addColorStop(.25,'#f0d7a8');core.addColorStop(1,'#c28e55');art.fillStyle=core;art.beginPath();art.arc(0,0,5.5*size,0,Math.PI*2);art.fill();sprite={canvas:surface,pad};if(bloomSprites.size>=64)bloomSprites.clear();bloomSprites.set(key,sprite);return sprite;}
    let lastGardenPaint=0;function draw(ctx,w,h,t,dt,initial){if(!initial&&lastGardenPaint&&t-lastGardenPaint<1/30)return;lastGardenPaint=t;ctx.fillStyle='#101a1a';ctx.fillRect(0,0,w,h);const cx=w/2,cy=h/2;for(let i=0;i<9;i++){const pulse=Math.sin(t*.48+i*.31)*3;ctx.strokeStyle=`rgba(133,230,218,${.045+i*.004})`;ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(cx,cy,28+i*34+pulse,17+i*20+pulse*.6,Math.sin(t*.12+i)*.035,0,Math.PI*2);ctx.stroke();}plants.forEach((p,index)=>{const x=p.x*w,y=p.y*h,phase=p.phase||0,size=p.size||1,petals=p.petals||8,sway=Math.sin(t*.8+phase)*.13,pulse=1+Math.sin(t*2.1+phase)*.18;ctx.save();ctx.translate(x,y);ctx.rotate(sway);const stem=42*size*pulse;ctx.strokeStyle=p.color+'bb';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(0,8);ctx.bezierCurveTo(-7,-stem*.35,8,-stem*.7,0,-stem);ctx.stroke();ctx.beginPath();ctx.ellipse(-8,-stem*.48,9,4,-.45,0,Math.PI*2);ctx.ellipse(8,-stem*.68,8,3,.45,0,Math.PI*2);ctx.fillStyle=p.color+'99';ctx.fill();ctx.beginPath();ctx.ellipse(0,-stem,13*size,13*size,0,0,Math.PI*2);ctx.fillStyle=p.color+'22';ctx.fill();ctx.strokeStyle=p.color+'88';ctx.stroke();ctx.translate(0,-stem);const bloom=getBloomSprite(p,size,petals);if(bloom){ctx.save();ctx.rotate(t*.18+phase*.12);ctx.drawImage(bloom.canvas,-bloom.pad,-bloom.pad);ctx.restore();}for(let dot=0;dot<5;dot++){const a=t*.35+dot*1.256+phase;ctx.fillStyle=p.color;ctx.globalAlpha=.55;ctx.beginPath();ctx.arc(Math.cos(a)*(19*size+Math.sin(t+phase)*2),Math.sin(a)*(19*size+Math.sin(t+phase)*2),1.5,0,Math.PI*2);ctx.fill();}ctx.restore();});}
    const sim=fitCanvas(canvas,draw,true);function ensure(){const AC=window.AudioContext||/** @type {Window & {webkitAudioContext?: typeof AudioContext}} */ (window).webkitAudioContext;if(!AC)return null;if(!ac){ac=new AC();master=ac.createGain();master.gain.value=.3;master.connect(ac.destination);registerAudioMaster(master);}if(ac.state==='suspended')ac.resume();return ac;}
    function tone(p){const c=ensure();if(!c)return;master.gain.setTargetAtTime(.3,c.currentTime,.05);const o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();o.type=$('[data-select="garden-wave"]',root).value;o.frequency.value=110+Math.pow(2,p.x*4)*55+p.y*500;f.type='lowpass';f.frequency.value=500+Number($('[data-range="resonance"]',root).value)*55;g.gain.setValueAtTime(.0001,c.currentTime);g.gain.exponentialRampToValueAtTime(.22,c.currentTime+.025);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+.65);o.connect(f);f.connect(g);g.connect(master);o.start();o.stop(c.currentTime+.7);}
    function plant(x,y){let created=null;return queueGardenUpdate(current=>{if(current.length>=20){toast(null,'The garden is full. Clear a few plants to make room.');return null;}created={x,y,color:pick(['#d6ff69','#85e6da','#baa7ff','#ff9cba']),phase:rand(0,6)};return[...current,created];},()=>{if(created)tone(created);});}
    const setPhraseStatus=message=>{if(phraseStatus)phraseStatus.textContent=message;};
    const growPhrase=async()=>{if(disposed||phraseBusy||!phraseInput||!phraseButton)return;const phrase=String(phraseInput.value||'').trim().slice(0,160);if(!phrase){setPhraseStatus('Enter a short phrase first.');return;}const tokens=(phrase.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g)||[]).slice(0,12);if(!tokens.length){setPhraseStatus('Use a phrase containing English letters.');return;}if(plants.length>=20){setPhraseStatus('The garden is full. Clear a few blooms before growing a phrase.');return;}const revision=++phraseRevision;phraseBusy=true;phraseButton.disabled=true;phraseButton.setAttribute('aria-busy','true');phraseInput.disabled=true;setPhraseStatus('Listening to the shape of the words…');try{const tools=await window.CurioidWordServices?.ensure?.();if(disposed||revision!==phraseRevision)return;if(!tools?.lookup){setPhraseStatus('The local pronunciation resource is unavailable. Try again when it can be loaded.');return;}const unique=[...new Set(tokens)],entries=unique.map(word=>tools.lookup(word)).filter(info=>info&&Number.isFinite(info.syllables)&&info.syllables>0);if(!entries.length){setPhraseStatus('No words in that phrase matched the local pronunciation register. Try a simpler phrase.');return;}const available=Math.max(0,20-plants.length),chosen=entries.slice(0,available);if(!chosen.length){setPhraseStatus('The garden is full. Clear a few blooms before growing a phrase.');return;}let added=0;const palette=['#d6ff69','#85e6da','#baa7ff','#ff9cba','#ffc56b','#91b8ff'];const hashWord=value=>{let hash=2166136261;for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}return hash>>>0;};const result=await queueGardenUpdate(current=>{const room=Math.max(0,20-current.length);const selected=chosen.slice(0,room);added=selected.length;if(!added)return null;const additions=selected.map((info,index)=>{const hash=hashWord(info.word),syllables=clamp(info.syllables,1,8),stress=String(info.stress||''),primary=stress.indexOf('/'),secondary=stress.indexOf('\\'),stressLift=primary>=0?.07:secondary>=0?.035:0;const x=selected.length===1?.5:.12+(index/(selected.length-1))*.76;const jitter=((hash%1000)/1000-.5)*.045;const y=clamp(.69-syllables*.045-stressLift+jitter,.19,.78);return{x,y,color:palette[hash%palette.length],phase:(hash%6283)/1000,petals:clamp(4+syllables*2,4,16),size:clamp(.55+syllables*.1,.4,1.6)};});return[...current,...additions];},saved=>{if(disposed||revision!==phraseRevision)return;setPhraseStatus(`${added} bloom${added===1?'':'s'} grown from ${chosen.length} known word${chosen.length===1?'':'s'}. Touch a bloom whenever you want to hear it.`);});if(disposed||revision!==phraseRevision)return;if(!result)setPhraseStatus('The phrase could not be saved. Your existing garden was left unchanged.');else if(added<entries.length)setPhraseStatus(`${added} blooms grown; ${entries.length-added} known words did not fit the remaining garden space.`);}catch(error){if(!disposed&&revision===phraseRevision)setPhraseStatus(`The local word resource could not be used: ${String(error?.message||error).slice(0,100)}`);}finally{if(!disposed&&revision===phraseRevision){phraseBusy=false;phraseButton.disabled=false;phraseButton.removeAttribute('aria-busy');phraseInput.disabled=false;}}};phraseInput?.addEventListener('input',()=>{phraseRevision++;if(!phraseBusy)setPhraseStatus('Known English syllables shape petals and placement. No sound plays until you touch a bloom.');});phraseButton?.addEventListener('click',growPhrase);
    canvas.addEventListener('pointerdown',/** @param {CurioidDOMEvent} e */ e=>{const r=canvas.getBoundingClientRect();plant(clamp((e.clientX-r.left)/r.width,.05,.95),clamp((e.clientY-r.top)/r.height,.12,.85));});$('[data-action="plant-tone"]',root).addEventListener('click',()=>plant(rand(.12,.88),rand(.2,.8)));$('[data-action="clear-garden"]',root).addEventListener('click',()=>{void queueGardenUpdate(()=>[],null);});$('[data-action="garden-export"]',root).addEventListener('click',()=>saveCanvas(canvas,'frequency-garden.png'));$('[data-plant-count]',root).textContent=`${plants.length} PLANTS`;return()=>{disposed=true;phraseRevision++;if(phraseButton){phraseButton.disabled=true;phraseButton.removeAttribute('aria-busy');}sim.stop();if(ac)ac.close().catch(()=>{});};}

function listeningRoomSyntheticSample(index,time,active,frequency){
  if(!active)return 0;
  const phase=index*.035+time*(1.2+frequency/150);
  return Math.sin(phase)*.24+Math.sin(phase*.47+1.4)*.08;
}

function listeningRoomMarkup(){
  const content =
    '<div class="tool-canvas-wrap"><canvas class="tool-canvas" data-listening-canvas width="900" height="500" aria-label="Audio-reactive visual instrument"></canvas><div class="canvas-overlay"><span data-listening-signal>SIGNAL RESTING</span><span data-listening-level>LEVEL 0%</span></div></div>'+
    '<div class="tool-button-row">'+action('Start sound','listening-start',true)+action('Stop','listening-stop')+action('New signal','listening-demo')+'</div>'+
    '<p class="tool-small" data-listening-status role="status" aria-live="polite">Ready. Start sound to hear a quiet synthetic tone and animate the visualizer.</p>'+
    '<p class="tool-small" data-listening-readout>220 Hz · SINE · STEREO CENTER</p>';
  const controls =
    select('Tone shape','listening-tone',[['sine','Soft sine'],['triangle','Glass triangle'],['sawtooth','Warm reed'],['square','Digital pulse']])+
    range('Pitch','listening-pitch',80,880,220,' Hz')+
    range('Output level','listening-volume',0,30,10,'%')+
    select('Visual form','listening-form',[['ribbon','Signal ribbon'],['radial','Radial field'],['bars','Frequency bars'],['rings','Concentric rings']])+
    range('Sensitivity','listening-sensitivity',1,100,55)+
    range('Smoothing','listening-smoothing',0,100,72);
  return projectFrame('Sound & motion / 04','The Listening Room','A small sound laboratory where a generated tone becomes a moving signal. Shape the voice, tune its pitch and watch the room respond. No microphone or external input is used.',content,panel('Signal design',controls),'Audio is created locally after you press Start sound. The instrument never requests microphone access. Stop disconnects the active oscillator; closing the room releases the audio graph.');
}

function bindListeningRoom(root){
  const canvas=$('[data-listening-canvas]',root);
  const status=$('[data-listening-status]',root);
  const signalLabel=$('[data-listening-signal]',root);
  const levelLabel=$('[data-listening-level]',root);
  const readout=$('[data-listening-readout]',root);
  const startButton=$('[data-action="listening-start"]',root);
  const stopButton=$('[data-action="listening-stop"]',root);
  const toneSelect=$('[data-select="listening-tone"]',root);
  const pitchInput=$('[data-range="listening-pitch"]',root);
  const volumeInput=$('[data-range="listening-volume"]',root);
  let audioContext=null,oscillator=null,filter=null,analyser=null,output=null,panner=null;
  let waveformData=new Uint8Array(512),frequencyData=new Uint8Array(256);
  let signalActive=false,disposed=false,level=0,renderer=null;

  function currentTone(){return toneSelect.value;}
  function currentPitch(){return clamp(+$('[data-range="listening-pitch"]',root).value,80,880);}
  function currentVolume(){return clamp(+$('[data-range="listening-volume"]',root).value,0,30)/100;}
  function currentSmoothing(){return clamp(+$('[data-range="listening-smoothing"]',root).value,0,100)/100;}

  function buildAudioGraph(){
    const AudioContextCtor=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextCtor)return false;
    audioContext=new AudioContextCtor();
    filter=audioContext.createBiquadFilter();
    filter.type='lowpass';
    filter.frequency.value=2400;
    analyser=audioContext.createAnalyser();
    analyser.fftSize=512;
    analyser.smoothingTimeConstant=currentSmoothing();
    waveformData=new Uint8Array(analyser.fftSize);
    frequencyData=new Uint8Array(analyser.frequencyBinCount);
    output=audioContext.createGain();
    output.gain.value=0;
    panner=typeof audioContext.createStereoPanner==='function'?audioContext.createStereoPanner():null;
    filter.connect(analyser);
    analyser.connect(output);
    if(panner){output.connect(panner);panner.connect(audioContext.destination);}
    else output.connect(audioContext.destination);
    return true;
  }

  function updateAudioSettings(){
    const pitch=currentPitch();
    const tone=currentTone();
    if(audioContext){
      const now=audioContext.currentTime;
      if(oscillator)oscillator.frequency.setTargetAtTime(pitch,now,.06);
      if(oscillator)oscillator.type=tone;
      if(filter)filter.frequency.setTargetAtTime(clamp(pitch*8,900,6200),now,.1);
      if(analyser)analyser.smoothingTimeConstant=currentSmoothing();
      if(output)output.gain.setTargetAtTime(signalActive?currentVolume()*.18:0,now,.08);
      if(panner)panner.pan.setTargetAtTime(0,now,.12);
    }
    readout.textContent=pitch+' Hz · '+tone.toUpperCase()+' · '+(signalActive?'SIGNAL ACTIVE':'SIGNAL RESTING');
  }

  async function start(){
    if(disposed||signalActive)return;
    try{
      if(!audioContext)buildAudioGraph();
      if(audioContext){
        await audioContext.resume();
        if(disposed)return;
        oscillator=audioContext.createOscillator();
        oscillator.type=currentTone();
        oscillator.frequency.value=currentPitch();
        oscillator.connect(filter);
        oscillator.start();
      }
      signalActive=true;
      updateAudioSettings();
      status.textContent=audioContext?'Sound is on. A quiet local oscillator is driving the visual signal.':'Web Audio is unavailable. The synthetic visual signal is running without sound.';
      signalLabel.textContent=audioContext?'SYNTHETIC AUDIO ACTIVE':'VISUAL SIGNAL ACTIVE';
    }catch(error){
      signalActive=true;
      status.textContent='Audio could not start ('+String(error?.message||error).slice(0,120)+'). The visual signal remains available.';
      signalLabel.textContent='VISUAL SIGNAL ACTIVE';
    }
    renderer?.redraw();
  }

  function stop(){
    signalActive=false;
    if(audioContext&&output)output.gain.setTargetAtTime(0,audioContext.currentTime,.045);
    const oldOscillator=oscillator;
    oscillator=null;
    if(oldOscillator){
      try{oldOscillator.stop();}catch(_){}
      try{oldOscillator.disconnect();}catch(_){}
    }
    if(!disposed){
      status.textContent='Signal stopped. The visualizer is resting and the oscillator is disconnected.';
      signalLabel.textContent='SIGNAL RESTING';
      readout.textContent=currentPitch()+' Hz · '+currentTone().toUpperCase()+' · SIGNAL RESTING';
      renderer?.redraw();
    }
  }

  function newSignal(){
    const pitches=[110,146,174,220,261,330,392,440,523,659];
    pitchInput.value=String(pitches[Math.floor(Math.random()*pitches.length)]);
    toneSelect.selectedIndex=(toneSelect.selectedIndex+1)%toneSelect.options.length;
    updateAudioSettings();
    if(signalActive){
      stop();
      void start();
    }else{
      status.textContent='New signal prepared. Press Start sound to hear it.';
      readout.textContent=currentPitch()+' Hz · '+currentTone().toUpperCase()+' · READY';
      renderer?.redraw();
    }
  }

  function paint(ctx,w,h,time){
    ctx.fillStyle='#11151b';
    ctx.fillRect(0,0,w,h);
    const form=$('[data-select="listening-form"]',root).value;
    const sensitivity=+$('[data-range="listening-sensitivity"]',root).value/55;
    const smoothing=currentSmoothing();
    if(analyser&&signalActive){
      analyser.getByteTimeDomainData(waveformData);
      analyser.getByteFrequencyData(frequencyData);
      let energy=0;
      for(let i=0;i<waveformData.length;i++){
        const sample=(waveformData[i]-128)/128;
        energy+=sample*sample;
      }
      const measured=Math.sqrt(energy/waveformData.length);
      level=level*(smoothing*.91)+measured*(1-smoothing*.75);
    }else if(signalActive){
      level=level*.94+.025+Math.sin(time*1.8)*.008;
    }else{
      level*=.82;
    }
    const amplitude=clamp(level*sensitivity,0,1.25);
    const pitch=currentPitch();
    if(form==='bars'){
      const count=64;
      for(let i=0;i<count;i++){
        const bin=Math.min(frequencyData.length-1,Math.floor(i*frequencyData.length/count));
        const spectral=analyser&&signalActive?frequencyData[bin]/255:signalActive?Math.abs(Math.sin(i*.42+time))*.22:0;
        const barHeight=8+spectral*amplitude*h*1.55;
        ctx.fillStyle='rgba(214,255,105,'+(.12+spectral*.7)+')';
        ctx.fillRect(i*w/count+2,h*.5-barHeight/2,w/count-4,barHeight);
      }
    }else if(form==='radial'){
      ctx.save();
      ctx.translate(w/2,h/2);
      for(let i=0;i<144;i++){
        const angle=i/144*Math.PI*2;
        const bin=Math.min(frequencyData.length-1,Math.floor(i*frequencyData.length/144));
        const spectral=analyser&&signalActive?frequencyData[bin]/255:signalActive?Math.abs(Math.sin(i*.14+time))*.14:0;
        const radius=h*.12+spectral*amplitude*h*.62;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle)*radius,Math.sin(angle)*radius);
        ctx.lineTo(Math.cos(angle)*(radius+7+spectral*28),Math.sin(angle)*(radius+7+spectral*28));
        ctx.strokeStyle='rgba(186,167,255,'+(.18+spectral*.65)+')';
        ctx.stroke();
      }
      ctx.restore();
    }else if(form==='rings'){
      for(let i=0;i<9;i++){
        const radius=h*(.1+i*.047)+Math.sin(time*1.4+i*.7)*amplitude*11;
        ctx.beginPath();
        ctx.ellipse(w/2,h/2,radius,radius*(.62+amplitude*.2),Math.sin(time*.12+i)*.18,0,Math.PI*2);
        ctx.strokeStyle='rgba(133,230,218,'+(.14+i*.055)+')';
        ctx.lineWidth=1+i*.18;
        ctx.stroke();
      }
    }else{
      ctx.beginPath();
      const count=512;
      for(let i=0;i<count;i++){
        const x=i/(count-1)*w;
        const sample=analyser&&signalActive?(waveformData[i]-128)/128:listeningRoomSyntheticSample(i,time,signalActive,pitch);
        const y=h/2+sample*amplitude*h*1.55;
        if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      }
      ctx.strokeStyle='#d6ff69';
      ctx.lineWidth=2;
      ctx.stroke();
    }
    ctx.fillStyle='#8c8995';
    ctx.font='10px monospace';
    ctx.textAlign='left';
    ctx.fillText(signalActive?'LOCAL SYNTH / NO MICROPHONE':'SIGNAL IDLE / NO INPUT',18,24);
    ctx.fillStyle='#d6ff69';
    ctx.textAlign='right';
    ctx.fillText(pitch+' HZ  ·  '+(amplitude*100).toFixed(0)+'%',w-18,24);
    ctx.textAlign='left';
    levelLabel.textContent='LEVEL '+Math.round(amplitude*100)+'%';
  }

  renderer=fitCanvas(canvas,paint,true);
  startButton.addEventListener('click',()=>{void start();});
  stopButton.addEventListener('click',stop);
  $('[data-action="listening-demo"]',root).addEventListener('click',newSignal);
  [toneSelect,pitchInput,volumeInput,$('[data-range="listening-sensitivity"]',root),$('[data-range="listening-smoothing"]',root),$('[data-select="listening-form"]',root)].forEach(control=>{
    control.addEventListener('input',updateAudioSettings);
    control.addEventListener('change',updateAudioSettings);
  });
  updateAudioSettings();

  return()=>{
    disposed=true;
    signalActive=false;
    const oldOscillator=oscillator;
    oscillator=null;
    if(oldOscillator){
      try{oldOscillator.stop();}catch(_){}
      try{oldOscillator.disconnect();}catch(_){}
    }
    renderer?.stop();
    try{filter?.disconnect();}catch(_){}
    try{analyser?.disconnect();}catch(_){}
    try{output?.disconnect();}catch(_){}
    try{panner?.disconnect();}catch(_){}
    if(audioContext){
      const oldContext=audioContext;
      audioContext=null;
      void oldContext.close().catch(()=>{});
    }
  };
}

function orbitChoirMarkup(){return projectFrame('Sound & motion / 05','Orbit Choir','Three voices travel around one centre without quite arriving together. Build a slow, shifting chord and let the visual orbit follow the tuning.',`<div class="tool-canvas-wrap"><canvas class="tool-canvas" data-orbitchoir-canvas width="900" height="500" aria-label="Three-voice orbit visualization"></canvas></div><div class="tool-button-row">${action('Start choir','orbitchoir-start',true)}${action('Silence','orbitchoir-stop')}${action('New arrangement','orbitchoir-new')}</div><p class="tool-small" data-orbitchoir-status>Silent arrangement. Start choir to hear it.</p>`,panel('Tuning',range('Root frequency','orbitchoir-root',55,220,110,' Hz')+range('Interval drift','orbitchoir-drift',0,100,48)+range('Orbit speed','orbitchoir-speed',1,100,32)+range('Voice level','orbitchoir-volume',0,100,24,'%')+select('Voice texture','orbitchoir-wave',[['sine','Soft sine'],['triangle','Glass triangle'],['sawtooth','Bent reed'],['square','Digital pulse']])),'Audio begins only after Start choir. The site-wide master volume controls the final output; this setting balances the three voices.');}

function bindOrbitChoir(root){const canvas=$('[data-orbitchoir-canvas]',root);let ctx=null,master=null,voices=[],playing=false,renderer=null,phase=0;function settings(){return{root:+$('[data-range="orbitchoir-root"]',root).value,drift:+$('[data-range="orbitchoir-drift"]',root).value/100,speed:+$('[data-range="orbitchoir-speed"]',root).value/100,volume:+$('[data-range="orbitchoir-volume"]',root).value/100,wave:$('[data-select="orbitchoir-wave"]',root).value};}function updateAudio(){if(!ctx)return;const p=settings(),ratios=[1,1.25+p.drift*.08,1.5+p.drift*.22];voices.forEach((v,i)=>{v.osc.type=p.wave;v.osc.frequency.setTargetAtTime(p.root*ratios[i],ctx.currentTime,.12);v.pan.pan.setTargetAtTime((i-1)*(.55+p.drift*.35),ctx.currentTime,.18);v.gain.gain.setTargetAtTime(p.volume*(i===0?.13:.085),ctx.currentTime,.15);});}
    function paint(c,w,h,t,dt){const p=settings();phase+=dt*p.speed*1.35;c.fillStyle='#11141d';c.fillRect(0,0,w,h);c.strokeStyle='rgba(186,167,255,.15)';c.lineWidth=1;for(let r=50;r<Math.min(w,h)*.48;r+=36){c.beginPath();c.ellipse(w/2,h/2,r,r*.7,0,0,Math.PI*2);c.stroke();}const colors=['#d6ff69','#baa7ff','#85e6da'];for(let i=0;i<3;i++){const a=phase*(i%2?-.78:1)+(i*2.094),rad=Math.min(w,h)*(.16+i*.1);const x=w/2+Math.cos(a)*rad,y=h/2+Math.sin(a)*rad*.7;c.beginPath();c.arc(x,y,12+i*4,0,Math.PI*2);c.fillStyle=colors[i];c.shadowColor=colors[i];c.shadowBlur=playing?18:5;c.fill();c.shadowBlur=0;c.beginPath();c.moveTo(w/2,h/2);c.lineTo(x,y);c.strokeStyle=colors[i]+'66';c.stroke();}c.fillStyle='#e8e4e0';c.textAlign='center';c.font='bold 18px system-ui';c.fillText(`${p.root} Hz`,w/2,h*.88);c.fillStyle='#8b8896';c.font='10px monospace';c.fillText(playing?'THREE VOICES / ACTIVE':'THREE VOICES / RESTING',w/2,h*.93);c.textAlign='left';}
    renderer=fitCanvas(canvas,paint,true);async function start(){const AudioCtx=window.AudioContext||/** @type {Window & {webkitAudioContext?: typeof AudioContext}} */ (window).webkitAudioContext;if(!AudioCtx){toast(null,'Web Audio is not available in this browser.');return;}try{if(!ctx){ctx=new AudioCtx();master=ctx.createGain();master.gain.value=1;master.connect(ctx.destination);registerAudioMaster(master);voices=[0,1,2].map(i=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),pan=ctx.createStereoPanner?ctx.createStereoPanner():{pan:{setTargetAtTime(){}},connect(){},};osc.type=i===1?'triangle':'sine';osc.frequency.value=110*(1+i*.25);gain.gain.value=0;osc.connect(gain);gain.connect(pan);pan.connect(master);osc.start();return{osc,gain,pan};});}await ctx.resume();playing=true;updateAudio();$('[data-orbitchoir-status]',root).textContent='Choir active. Three voices are circling.';renderer.redraw();}catch(error){toast(null,'The audio engine could not start.');}}
    function stop(){playing=false;voices.forEach(v=>v.gain.gain.setTargetAtTime(0,ctx?.currentTime||0,.08));$('[data-orbitchoir-status]',root).textContent='Silence. The arrangement is kept.';renderer?.redraw();}
    $('[data-action="orbitchoir-start"]',root).addEventListener('click',start);$('[data-action="orbitchoir-stop"]',root).addEventListener('click',stop);$('[data-action="orbitchoir-new"]',root).addEventListener('click',()=>{const a=$('[data-range="orbitchoir-root"]',root);a.value=String(Math.round(rand(68,180)));$('[data-range="orbitchoir-drift"]',root).value=String(Math.round(rand(22,96)));updateAudio();renderer.redraw();});['orbitchoir-root','orbitchoir-drift','orbitchoir-speed','orbitchoir-volume'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',()=>{updateAudio();renderer.redraw();}));$('[data-select="orbitchoir-wave"]',root).addEventListener('change',updateAudio);return()=>{stop();renderer.stop();voices.forEach(v=>{try{v.osc.stop();}catch(_){} });ctx?.close().catch(()=>{});ctx=null;voices=[];};}

function tideSignalMarkup(){return projectFrame('Sound & motion / 06','Tide Signal','A small radio tuned to a tide that is not on any chart. Shape the signal, let it drift, and listen for the part that almost repeats.',`<div class="tool-canvas-wrap"><canvas class="tool-canvas tide-signal-canvas" aria-label="Tide signal waveform"></canvas><div class="canvas-overlay"><span data-tide-status>FREQUENCY UNCLAIMED</span><span>LOCAL SYNTHESIS</span></div></div><div class="tool-button-row">${action('▶ Start signal','tide-start',true)}${action('■ Stop signal','tide-stop')}${action('Random tuning','tide-random')}</div>`,panel('Receiver',select('Wave character','tide-wave',[['sine','Soft sine'],['triangle','Distant triangle'],['sawtooth','Rusted saw'],['square','Square pulse']])+range('Root frequency','tide-root',35,220,72,' Hz')+range('Drift','tide-drift',0,100,56,'%')+range('Undertow','tide-undertow',0,100,38,'%')+range('Noise','tide-noise',0,100,19,'%')),'Audio is generated on-device and starts only after pressing Start. Keep the volume low when exploring extreme settings.');}

function bindTideSignal(root){const canvas=$('.tide-signal-canvas',root);let ac=null,master=null,osc=[],lfo=null,noise=null,noiseGain=null,renderer=null,phase=0,playing=false;function paint(c,w,h,t,dt,initial){phase+=dt*(+$('[data-range="tide-drift"]',root).value/100)*(playing?1.8:.34);c.fillStyle='#10131a';c.fillRect(0,0,w,h);c.strokeStyle='rgba(255,255,255,.07)';c.beginPath();c.moveTo(0,h*.5);c.lineTo(w,h*.5);c.stroke();const rootFreq=+$('[data-range="tide-root"]',root).value,drift=+$('[data-range="tide-drift"]',root).value/100,under=+$('[data-range="tide-undertow"]',root).value/100;c.beginPath();for(let x=0;x<=w;x++){const u=x/w,y=h*.5+Math.sin(u*14+phase)*h*(.08+under*.18)+Math.sin(u*51-phase*.65)*h*drift*.075;if(x===0)c.moveTo(x,y);else c.lineTo(x,y);}c.strokeStyle='#d6ff69';c.lineWidth=2;c.stroke();c.beginPath();for(let x=0;x<=w;x++){const u=x/w,y=h*.5+Math.sin(u*5-phase*.3)*h*.28;if(x===0)c.moveTo(x,y);else c.lineTo(x,y);}c.strokeStyle='#baa7ff88';c.lineWidth=1;c.stroke();c.fillStyle='#858391';c.font='9px monospace';c.fillText(`${rootFreq} HZ  /  ${playing?'SIGNAL LOCKED':'LISTENING POST'}`,12,h-12);}
    renderer=fitCanvas(canvas,paint,true);async function start(){if(playing)return;const AC=window.AudioContext||/** @type {Window & {webkitAudioContext?: typeof AudioContext}} */ (window).webkitAudioContext;if(!AC){toast(null,'Web Audio is not supported in this browser.');return;}try{ac=new AC();await ac.resume();master=ac.createGain();master.gain.value=.22;const filter=ac.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1800;filter.Q.value=1.2;filter.connect(master);master.connect(ac.destination);registerAudioMaster(master);const wave=$('[data-select="tide-wave"]',root).value,base=+$('[data-range="tide-root"]',root).value;osc=[0,1,2].map((i)=>{const o=ac.createOscillator(),g=ac.createGain();o.type=wave;o.frequency.value=base*(i===0?1:i===1?1.503:2.007);g.gain.value=[.65,.23,.12][i];o.connect(g);g.connect(filter);o.start();return o;});lfo=ac.createOscillator();const lg=ac.createGain();lfo.frequency.value=.04+(+$('[data-range="tide-drift"]',root).value/100)*.23;lg.gain.value=80+(+$('[data-range="tide-undertow"]',root).value);lfo.connect(lg);lg.connect(filter.frequency);lfo.start();const noiseBuffer=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),data=noiseBuffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1);noise=ac.createBufferSource();noise.buffer=noiseBuffer;noise.loop=true;noiseGain=ac.createGain();noiseGain.gain.value=+$('[data-range="tide-noise"]',root).value/100*.025;noise.connect(noiseGain);noiseGain.connect(master);noise.start();playing=true;$('[data-tide-status]',root).textContent='SIGNAL LOCKED';$('[data-action="tide-start"]',root).textContent='● Signal running';}catch(e){toast(null,'The receiver could not start audio.');stop();}}
    function updateAudio(){if(!ac)return;const base=+$('[data-range="tide-root"]',root).value;osc.forEach((o,i)=>o.frequency.setTargetAtTime(base*[1,1.503,2.007][i],ac.currentTime,.1));if(noiseGain)noiseGain.gain.setTargetAtTime(+$('[data-range="tide-noise"]',root).value/100*.025,ac.currentTime,.08);if(lfo)lfo.frequency.setTargetAtTime(.04+(+$('[data-range="tide-drift"]',root).value/100)*.23,ac.currentTime,.1);}
    function stop(){playing=false;[...osc,lfo,noise].filter(Boolean).forEach(n=>{try{n.stop()}catch(_){}});osc=[];lfo=noise=null;if(ac){const old=ac;ac=null;old.close().catch(()=>{});}master=noiseGain=null;$('[data-tide-status]',root).textContent='FREQUENCY UNCLAIMED';$('[data-action="tide-start"]',root).textContent='▶ Start signal';}
    $('[data-action="tide-start"]',root).addEventListener('click',start);$('[data-action="tide-stop"]',root).addEventListener('click',stop);$('[data-action="tide-random"]',root).addEventListener('click',()=>{ $('[data-range="tide-root"]',root).value=Math.round(rand(38,180));$('[data-range="tide-drift"]',root).value=Math.round(rand(10,100));$('[data-range="tide-undertow"]',root).value=Math.round(rand(0,100));$('[data-select="tide-wave"]',root).value=pick(['sine','triangle','sawtooth','square']);updateAudio();renderer.redraw();});['tide-root','tide-drift','tide-undertow','tide-noise'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',()=>{updateAudio();renderer.redraw();}));$('[data-select="tide-wave"]',root).addEventListener('change',()=>{const shouldPlay=playing;stop();if(shouldPlay)start();renderer.redraw();});return()=>{stop();renderer.stop();};}

  const SOUND_GARDEN_MODES = [
    {id:'frequency-garden',label:'Frequency Garden',icon:'✺',module:[frequencyMarkup,bindFrequency]},
    {id:'listening-room',label:'Listening Room',icon:'◌'},
    {id:'orbit-choir',label:'Orbit Choir',icon:'◎'},
    {id:'tide-signal',label:'Tide Signal',icon:'≈'}
  ];
  function soundGardenMarkup(){return curioidWorkspaceMarkup({kicker:'SOUND & MOTION / AMBIENT LAB',title:'Sound Garden',description:'A shared listening space for visual frequencies, architectural sound, orbiting voices and slow radio signals. Each instrument keeps its own controls and character.',modes:SOUND_GARDEN_MODES});}
  function bindSoundGarden(root,api){return curioidBindWorkspace(root,SOUND_GARDEN_MODES,'frequency-garden',api);}

  if (!window.CurioidProjects?.registerCategory) throw new Error('CURIOID shared core must load before the sound-motion category bundle.');
  window.CurioidProjects.registerCategory("sound-motion", {
    "frequency-garden": [soundGardenMarkup, bindSoundGarden],
    "listening-room": [listeningRoomMarkup, bindListeningRoom],
    "orbit-choir": [orbitChoirMarkup, bindOrbitChoir],
    "tide-signal": [tideSignalMarkup, bindTideSignal]
  });
})();
