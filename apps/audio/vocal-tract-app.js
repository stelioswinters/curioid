(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const controls = ['pitch','tongueHeight','tonguePosition','jaw','lips','velum','tension','breath','frication','constriction','openQuotient','master'];
  const defaults = {pitch:125,tongueHeight:22,tonguePosition:28,jaw:76,lips:8,velum:4,tension:54,breath:12,frication:0,constriction:78,openQuotient:66,master:18};
  const labels = {
    pitch: v => Math.round(v) + ' Hz',
    tongueHeight: v => Math.round(v) + '%', tonguePosition: v => Math.round(v) + '%',
    jaw: v => Math.round(v) + '%', lips: v => Math.round(v) + '%',
    velum: v => Math.round(v) + '%', tension: v => Math.round(v) + '%',
    breath: v => Math.round(v) + '%', frication: v => Math.round(v) + '%',
    constriction: v => Math.round(v) + '%', openQuotient: v => Math.round(v) + '%',
    master: v => Math.round(v) + '%'
  };
  const presets = {
    a:{tongueHeight:17,tonguePosition:24,jaw:82,lips:4,velum:3,frication:0,constriction:76,tag:'/ɑ/ open back'},
    e:{tongueHeight:58,tonguePosition:72,jaw:48,lips:8,velum:3,frication:0,constriction:76,tag:'/e/ mid front'},
    i:{tongueHeight:82,tonguePosition:83,jaw:27,lips:2,velum:3,frication:0,constriction:76,tag:'/i/ close front'},
    o:{tongueHeight:35,tonguePosition:23,jaw:55,lips:72,velum:3,frication:0,constriction:76,tag:'/o/ rounded back'},
    u:{tongueHeight:65,tonguePosition:20,jaw:30,lips:90,velum:3,frication:0,constriction:76,tag:'/u/ close back'},
    m:{tongueHeight:22,tonguePosition:30,jaw:8,lips:4,velum:86,frication:0,constriction:70,tag:'/m/ nasal'},
    n:{tongueHeight:57,tonguePosition:78,jaw:20,lips:2,velum:92,frication:0,constriction:91,tag:'/n/ nasal'},
    s:{tongueHeight:68,tonguePosition:77,jaw:12,lips:2,velum:2,frication:90,constriction:91,tag:'/s/ sibilant'},
    sh:{tongueHeight:52,tonguePosition:63,jaw:25,lips:22,velum:2,frication:82,constriction:82,tag:'/ʃ/ post-alveolar'},
    f:{tongueHeight:20,tonguePosition:50,jaw:23,lips:12,velum:2,frication:74,constriction:97,tag:'/f/ labiodental'}
  };
  let context=null,node=null,master=null,reverb=null,mediaOut=null,recorder=null,recorded=null,recordChunks=[];
  let lexiconPromise=null,phraseEvents=[],phraseTimers=[],phraseActive=false,disposed=false,mp3Worker=null,takeSource=null;
  let audioSetupPromise=null;
  const setStatus = message => { const element=$('#status'); if(element) element.textContent=message; };
  const setAudioStatus = (message,live=false) => { const element=$('#audio-status'); if(element){element.textContent=message;element.classList.toggle('live',live);} };
  const values = () => {
    const result={};
    for(const id of controls){const input=$('#'+id);if(input)result[id]=Number(input.value)/(id==='pitch'?1:100);}
    return result;
  };
  function updateLabels(){
    for(const id of controls){const input=$('#'+id),out=$('#'+id+'-out');if(input&&out)out.textContent=labels[id](Number(input.value)/(id==='pitch'?1:100));}
  }
  function drawTract(){
    const x=Number($('#tonguePosition').value),y=Number($('#tongueHeight').value);
    const handle=$('#tongue-handle'),shape=$('#tongue-shape');
    if(!handle||!shape)return;
    const px=150+x*2.7,py=142-y*.72;
    handle.setAttribute('cx',String(Math.max(145,Math.min(430,px))));
    handle.setAttribute('cy',String(Math.max(55,Math.min(137,py))));
    shape.setAttribute('d','M44 146 C72 131 103 110 133 105 C178 96 '+(px-30)+' '+(py+10)+' '+px+' '+py+' C'+(px+30)+' '+(py-9)+' 323 94 360 101 C390 107 411 121 432 120');
  }
  function sendParams(){
    if(node)node.port.postMessage({type:'params',params:values()});
    updateLabels();drawTract();
    if(master&&context)master.gain.setTargetAtTime(.35+Number($('#master').value)/100*.9,context.currentTime,.04);
    if(reverb&&context)reverb.gain.setTargetAtTime(Number($('#room').value)/100*.34,context.currentTime,.06);
  }
  function setControl(id,value){const input=$('#'+id);if(input)input.value=String(id==='pitch'?Math.round(value):Math.round(value*100));}
  function applyPreset(name,announce=true){
    const preset=presets[name];if(!preset)return;
    for(const key of Object.keys(preset)){if(key!=='tag')setControl(key,preset[key]);}
    $$('[data-preset]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.preset===name)));
    $('#phoneme-readout').textContent=preset.tag;sendParams();
    if(announce)setStatus('Loaded '+preset.tag+'. Start the voice and move the tongue to hear the change.');
  }
  function setMode(mode){
    $('#simple-mode').setAttribute('aria-pressed',String(mode==='simple'));
    $('#expert-mode').setAttribute('aria-pressed',String(mode==='expert'));
    $$('.expert-control').forEach(element=>{element.hidden=mode!=='expert';});
  }
  async function ensureAudio(){
    if(context&&node)return;
    if(disposed)throw new Error('This instrument has been closed.');
    if(audioSetupPromise)return audioSetupPromise;
    audioSetupPromise=(async()=>{
      const AudioContextClass=window.AudioContext||window.webkitAudioContext;
      if(!AudioContextClass)throw new Error('Web Audio is not supported in this browser.');
      const audioContext=new AudioContextClass({latencyHint:'interactive'});
      let workletNode=null;
      try{
        if(!audioContext.audioWorklet)throw new Error('AudioWorklet is unavailable. Try a current browser over HTTPS.');
        await audioContext.audioWorklet.addModule('apps/audio/vocal-tract-worklet.js');
        if(disposed)throw new Error('This instrument has been closed.');
        workletNode=new AudioWorkletNode(audioContext,'throat-lab-processor',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1]});
        const dry=audioContext.createGain();dry.gain.value=.84;
        const localReverb=audioContext.createGain();localReverb.gain.value=Number($('#room').value)/100*.34;
        const impulse=audioContext.createBuffer(2,Math.floor(audioContext.sampleRate*1.1),audioContext.sampleRate);
        for(let channel=0;channel<2;channel++){const data=impulse.getChannelData(channel);for(let i=0;i<data.length;i++){data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,2.7)*(channel?-.9:1);}}
        const convolver=audioContext.createConvolver();convolver.buffer=impulse;
        const compressor=audioContext.createDynamicsCompressor();
        compressor.threshold.value=-16;compressor.knee.value=18;compressor.ratio.value=3.2;
        compressor.attack.value=.008;compressor.release.value=.19;
        const localMaster=audioContext.createGain();localMaster.gain.value=.78;
        const localMediaOut=audioContext.createMediaStreamDestination();
        workletNode.connect(dry);dry.connect(compressor);dry.connect(convolver);
        convolver.connect(localReverb);localReverb.connect(compressor);compressor.connect(localMaster);
        localMaster.connect(audioContext.destination);localMaster.connect(localMediaOut);
        node=workletNode;context=audioContext;master=localMaster;reverb=localReverb;mediaOut=localMediaOut;
        node.port.postMessage({type:'params',params:values(),enabled:false});
        setAudioStatus('AUDIO READY',true);
      }catch(error){
        try{workletNode?.disconnect();}catch(_){}
        if(audioContext.state!=='closed')await audioContext.close().catch(()=>{});
        throw error;
      }
    })();
    try{await audioSetupPromise;}finally{audioSetupPromise=null;}
  }
  async function startVoice(){
    try{await ensureAudio();await context.resume();node.port.postMessage({type:'voice',enabled:true});
      $('#start-voice').disabled=true;$('#stop-voice').disabled=false;
      setAudioStatus('VOICE ACTIVE',true);setStatus('The tract is sounding. Change a vowel or move the tongue.');
    }catch(error){setStatus(error.message||'Audio could not start.');setAudioStatus('AUDIO UNAVAILABLE');}
  }
  function stopVoice(){
    if(node)node.port.postMessage({type:'voice',enabled:false});
    $('#start-voice').disabled=false;$('#stop-voice').disabled=true;
    setAudioStatus(context?'AUDIO READY':'AUDIO DORMANT',!!context);
  }
  function stopPhrase(){
    phraseTimers.forEach(timer=>clearTimeout(timer));phraseTimers=[];
    phraseActive=false;$$('.phoneme-chip').forEach(element=>element.classList.remove('active'));
    $('#stop-words').disabled=true;$('#play-words').disabled=!phraseEvents.length;
    stopVoice();
  }
  function loadLexicon(){
    if(window.ECHONOISE_ARPA)return Promise.resolve(window.ECHONOISE_ARPA);
    if(lexiconPromise)return lexiconPromise;
    lexiconPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='apps/audio/vocal-lexicon.js';
      script.integrity='sha384-ohMjaKyYZ6yM6IcwPEzTYnCnD12rRxoZkHhqAQ1ZYT7oa5jGgNL32N0l2jrhPR5o';
      script.crossOrigin='anonymous';
      script.onload=()=>Promise.resolve(window.CURIOID_WORD_DATA_READY).then(()=>{
        if(!window.ECHONOISE_ARPA)throw new Error('Shared Echonoise dictionary was not exposed.');
        resolve(window.ECHONOISE_ARPA);
      }).catch(reject);
      script.onerror=()=>reject(new Error('Shared pronunciation dictionary failed its integrity or network check.'));
      document.head.appendChild(script);
    }).catch(error=>{lexiconPromise=null;throw error;});
    return lexiconPromise;
  }
  async function readV2EchonoiseOverrides(){
    try{
      if(!window.indexedDB||typeof window.indexedDB.databases!=='function')return null;
      const inventory=await window.indexedDB.databases();
      if(!inventory.some(item=>item.name==='curioid-v2-storage-v1'))return null;
      return await new Promise(resolve=>{
        let settled=false,db=null;
        const finish=value=>{if(settled)return;settled=true;try{db?.close();}catch(_){}resolve(typeof value==='string'&&value.length<=280000?value:null);};
        let request;
        try{request=window.indexedDB.open('curioid-v2-storage-v1');}catch(_){finish(null);return;}
        request.onupgradeneeded=()=>{try{request.transaction?.abort();}catch(_){}finish(null);};
        request.onerror=()=>finish(null);
        request.onsuccess=()=>{
          db=request.result;
          if(!db.objectStoreNames.contains('records')){finish(null);return;}
          try{
            const transaction=db.transaction('records','readonly');
            const read=transaction.objectStore('records').get(JSON.stringify(['echonoise-os','echonoise-os/workspace','session']));
            read.onsuccess=()=>{
              const payload=read.result?.payload?.state;
              finish(typeof payload?.vocalPronunciationOverrides==='string'?payload.vocalPronunciationOverrides:null);
            };
            read.onerror=()=>finish(null);
            transaction.onabort=()=>finish(null);
          }catch(_){finish(null);}
        };
      });
    }catch(_){return null;}
  }
  async function personalOverrides(){
    let text='';
    // 2.0 is the active write owner. The old localStorage value is a read-only
    // fallback for legacy tabs and profiles that have not opened the new studio.
    try{text=await readV2EchonoiseOverrides()||'';}catch(_){}
    if(!text){
      try{
        const raw=localStorage.getItem('curioid-echonoise-state-v1');
        if(raw&&raw.length<=320000){
          const state=JSON.parse(raw);
          text=typeof state.vocalPronunciationOverrides==='string'?state.vocalPronunciationOverrides:'';
        }
      }catch(_){}
    }
    const map=Object.create(null);
    for(const line of text.split(/\r?\n/)){
      const match=line.match(/^\s*([\p{L}'-]+)\s*=\s*(.+?)\s*$/u);
      if(!match)continue;
      const word=match[1].toLowerCase(),variants=match[2].split(/\s*\|\|\s*/).map(v=>v.trim().toUpperCase().split(/\s+/).slice(0,16)).filter(v=>v.length);
      if(variants.length)map[word]=variants[0];
    }
    return map;
  }
  const vowelMap={AA:'a',AE:'a',AH:'a',AO:'o',AW:'a',AY:'a',EH:'e',ER:'e',EY:'e',IH:'i',IY:'i',OW:'o',OY:'o',UH:'u',UW:'u'};
  const phonesFor = (word,dict,overrides) => {
    const key=word.toLowerCase().replace(/[^a-z']/g,'');
    if(overrides[key])return overrides[key];
    return Array.isArray(dict[key])?dict[key].slice(0,16):[];
  };
  function paramsForPhone(raw){
    const phone=String(raw).toUpperCase(),id=phone.replace(/[012]$/,'');
    if(vowelMap[id]){
      const preset={a:'a',e:'e',i:'i',o:'o',u:'u'}[vowelMap[id]];
      const target=presets[preset];
      return Object.fromEntries(Object.entries(target).filter(([key])=>key!=='tag').map(([key,value])=>[key,value/100]));
    }
    const shapes={
      M:'m',N:'n',NG:'n',S:'s',Z:'s',SH:'sh',ZH:'sh',F:'f',V:'f',
      TH:'s',DH:'s',HH:'f',CH:'sh',JH:'sh',L:'e',R:'e',W:'u',Y:'i'
    };
    if(shapes[id]){
      const name=shapes[id],target=presets[name];
      return Object.fromEntries(Object.entries(target).filter(([key])=>key!=='tag').map(([key,value])=>[key,value/100]));
    }
    return {tongueHeight:.42,tonguePosition:.5,jaw:.3,lips:.05,velum:0,frication:.12,constriction:.84,breath:.18};
  }
  async function buildPhrase(){
    const phrase=$('#word-input').value.trim().slice(0,240);
    if(!phrase){setStatus('Enter a short phrase first.');return;}
    $('#build-phrase').disabled=true;$('#play-words').disabled=true;
    $('#word-result').textContent='Loading the shared Echonoise pronunciation dictionary…';
    try{
      const dict=await loadLexicon(),overrides=await personalOverrides();
      const tokens=phrase.match(/[\p{L}]+(?:[’'][\p{L}]+)?/gu)||[];
      if(!tokens.length)throw new Error('No words found. Enter a short English phrase.');
      const rows=[],events=[];let total=0;
      for(let wi=0;wi<tokens.length;wi++){
        const word=tokens[wi],phones=phonesFor(word,dict,overrides);
        if(!phones.length)throw new Error('No pronunciation found for “'+word+'”. Add a pronunciation in Echonoise Lexicon Lab first.');
        total+=phones.length;if(total>88)throw new Error('Please shorten the phrase to 88 phonemes or fewer.');
        rows.push({word,phones});
        for(const phone of phones){
          const id=phone.replace(/[012]$/,'');
          const duration=['AA','AE','AH','AO','AW','AY','EH','ER','EY','IH','IY','OW','OY','UH','UW'].includes(id)?165:105;
          events.push({word,phone,params:paramsForPhone(phone),duration});
        }
        if(wi<tokens.length-1)events.push({pause:true,duration:55});
      }
      phraseEvents=events;renderChips(rows);
      $('#word-result').textContent=rows.length+' words · '+total+' phonemes · uses Echonoise pronunciation overrides read-only.';
      $('#word-status').textContent='READY TO PERFORM';
      $('#play-words').disabled=false;setStatus('Phrase mapped. Press Perform words.');
    }catch(error){phraseEvents=[];$('#phoneme-strip').replaceChildren();$('#word-result').textContent=error.message||'Could not map phrase.';$('#word-status').textContent='LEXICON UNAVAILABLE';}
    finally{$('#build-phrase').disabled=false;}
  }
  function renderChips(rows){
    const strip=$('#phoneme-strip');strip.replaceChildren();
    for(const row of rows){const chip=document.createElement('span');chip.className='phoneme-chip';chip.dataset.word=row.word;chip.textContent=row.word;const small=document.createElement('small');small.textContent=row.phones.join(' ');chip.appendChild(small);strip.appendChild(chip);}
  }
  async function playWords(){
    if(!phraseEvents.length)return;
    stopPhrase();
    try{
      await ensureAudio();await context.resume();phraseActive=true;
      node.port.postMessage({type:'voice',enabled:true});
      $('#play-words').disabled=true;$('#stop-words').disabled=false;
      setAudioStatus('WORD PERFORMANCE',true);
      let offset=0;
      phraseEvents.forEach((event,index)=>{
        const timer=setTimeout(()=>{
          if(!phraseActive||disposed)return;
          if(!event.pause){
            for(const [key,value] of Object.entries(event.params))setControl(key,value);
            sendParams();
            const chips=$$('.phoneme-chip');
            chips.forEach(chip=>chip.classList.toggle('active',chip.dataset.word===event.word));
            $('#phoneme-readout').textContent=event.phone;
            setStatus('Performing '+event.word+' · '+event.phone+'.');
          }
          if(index===phraseEvents.length-1){
            const finish=setTimeout(()=>{stopPhrase();setStatus('Performance complete. Record it or change the phrase.');},event.duration+160);
            phraseTimers.push(finish);
          }
        },offset);
        phraseTimers.push(timer);offset+=event.duration;
      });
    }catch(error){stopPhrase();setStatus(error.message||'Could not start phrase performance.');}
  }
  function toWav(buffer){
    const channels=buffer.numberOfChannels,rate=buffer.sampleRate,length=buffer.length,bytes=44+length*channels*2;
    const raw=new ArrayBuffer(bytes),view=new DataView(raw);
    const write=(offset,text)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));};
    write(0,'RIFF');view.setUint32(4,bytes-8,true);write(8,'WAVE');write(12,'fmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);
    view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);
    view.setUint16(32,channels*2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,length*channels*2,true);
    const samples=Array.from({length:channels},(_,channel)=>buffer.getChannelData(channel));
    let offset=44;
    for(let i=0;i<length;i++)for(let channel=0;channel<channels;channel++){
      const sample=Math.max(-1,Math.min(1,samples[channel][i]));
      view.setInt16(offset,sample<0?sample*32768:sample*32767,true);offset+=2;
    }
    return new Blob([raw],{type:'audio/wav'});
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=name;link.rel='noopener';document.body.appendChild(link);
    link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function showTake(buffer){
    recorded=buffer;$('#take-ready').hidden=false;
    $('#take-duration').textContent=buffer.duration.toFixed(2)+' sec';
    $('#export-wav').disabled=false;$('#export-mp3').disabled=false;$('#play-take').disabled=false;
    $('#discard-take').disabled=false;
  }
  async function startRecording(){
    try{
      await ensureAudio();await context.resume();
      if(!mediaOut||!window.MediaRecorder)throw new Error('MediaRecorder is not supported in this browser.');
      if(recorder&&recorder.state==='recording')return;
      recordChunks=[];
      const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported?.(x));
      recorder=new MediaRecorder(mediaOut.stream,mime?{mimeType:mime}:{});
      recorder.ondataavailable=event=>{if(event.data&&event.data.size)recordChunks.push(event.data);};
      recorder.onstop=async()=>{
        try{
          const blob=new Blob(recordChunks,{type:recorder.mimeType||'audio/webm'});
          recorded=await context.decodeAudioData(await blob.arrayBuffer());
          showTake(recorded);setStatus('Recording ready. It remains in this browser tab until you close it.');
        }catch(error){setStatus('The browser could not decode this recording. Try a shorter take.');}
      };
      recorder.start(500);$('#record-start').disabled=true;$('#record-stop').disabled=false;
      $('#record-indicator').textContent='RECORDING';setStatus('Recording locally. No microphone or upload is used.');
    }catch(error){setStatus(error.message||'Recording could not start.');}
  }
  function stopRecording(){
    if(recorder&&recorder.state==='recording'){recorder.stop();$('#record-start').disabled=false;$('#record-stop').disabled=true;$('#record-indicator').textContent='PROCESSING';}
  }
  function playTake(){
    if(!recorded||!context)return;
    try{takeSource?.stop();}catch(_){}
    takeSource=context.createBufferSource();takeSource.buffer=recorded;takeSource.connect(context.destination);
    takeSource.onended=()=>{takeSource.disconnect();takeSource=null;};takeSource.start();
  }
  function exportWav(){if(recorded)download(toWav(recorded),'throat-lab-take.wav');}
  function exportMp3(){
    if(!recorded)return;
    const worker=new Worker('apps/audio/vocal-tract-mp3-worker.js');mp3Worker=worker;
    const channels=Array.from({length:recorded.numberOfChannels},(_,index)=>new Float32Array(recorded.getChannelData(index)));
    worker.onmessage=event=>{
      if(event.data.error){setStatus(event.data.error);worker.terminate();mp3Worker=null;return;}
      if(event.data.buffer){download(new Blob([event.data.buffer],{type:'audio/mpeg'}),'throat-lab-take.mp3');worker.terminate();mp3Worker=null;setStatus('MP3 exported locally.');}
    };
    worker.onerror=()=>{setStatus('Optional MP3 encoder failed to load. WAV export remains available.');worker.terminate();mp3Worker=null;};
    worker.postMessage({channels:channels.map(x=>x.buffer),sampleRate:recorded.sampleRate,bitrate:192},channels.map(x=>x.buffer));
  }
  function discardTake(){
    try{takeSource?.stop();}catch(_){}
    recorded=null;$('#take-ready').hidden=true;$('#export-wav').disabled=true;
    $('#export-mp3').disabled=true;$('#play-take').disabled=true;$('#discard-take').disabled=true;
    $('#record-indicator').textContent='STANDBY';setStatus('Take discarded from memory.');
  }

  $$('[data-preset]').forEach(button=>button.addEventListener('click',()=>applyPreset(button.dataset.preset)));
  controls.forEach(id=>$('#'+id)?.addEventListener('input',sendParams));
  $('#simple-mode').addEventListener('click',()=>setMode('simple'));
  $('#expert-mode').addEventListener('click',()=>setMode('expert'));
  $('#start-voice').addEventListener('click',startVoice);$('#stop-voice').addEventListener('click',stopVoice);
  $('#reset-shape').addEventListener('click',()=>{for(const [id,value] of Object.entries(defaults))setControl(id,value);applyPreset('a');});
  $('#build-phrase').addEventListener('click',buildPhrase);
  $('#play-words').addEventListener('click',playWords);$('#stop-words').addEventListener('click',stopPhrase);
  $('#record-start').addEventListener('click',startRecording);$('#record-stop').addEventListener('click',stopRecording);
  $('#export-wav').addEventListener('click',exportWav);$('#export-mp3').addEventListener('click',exportMp3);
  $('#play-take').addEventListener('click',playTake);$('#discard-take').addEventListener('click',discardTake);
  $('#room').addEventListener('input',()=>{if(reverb&&context)reverb.gain.setTargetAtTime(Number($('#room').value)/100*.34,context.currentTime,.06);$('#room-out').textContent=$('#room').value+'%';});
  const handle=$('#tongue-handle');let dragging=false;
  handle.addEventListener('pointerdown',event=>{dragging=true;handle.setPointerCapture(event.pointerId);});
  handle.addEventListener('pointermove',event=>{
    if(!dragging)return;const svg=handle.ownerSVGElement,point=svg.createSVGPoint();
    point.x=event.clientX;point.y=event.clientY;
    const mapped=point.matrixTransform(svg.getScreenCTM().inverse());
    setControl('tonguePosition',Math.max(0,Math.min(100,(mapped.x-150)/2.7)));
    setControl('tongueHeight',Math.max(0,Math.min(100,(142-mapped.y)/.72)));sendParams();
  });
  handle.addEventListener('pointerup',()=>{dragging=false;});
  handle.addEventListener('pointercancel',()=>{dragging=false;});
  handle.addEventListener('keydown',event=>{
    const pos=Number($('#tonguePosition').value),height=Number($('#tongueHeight').value);
    if(event.key==='ArrowLeft')setControl('tonguePosition',Math.max(0,pos-3));
    else if(event.key==='ArrowRight')setControl('tonguePosition',Math.min(100,pos+3));
    else if(event.key==='ArrowUp')setControl('tongueHeight',Math.min(100,height+3));
    else if(event.key==='ArrowDown')setControl('tongueHeight',Math.max(0,height-3));
    else return;
    event.preventDefault();sendParams();
  });
  const initialPhrase=new URLSearchParams(location.search).get('phrase');
  if(initialPhrase)$('#word-input').value=initialPhrase.slice(0,240);
  function dispose(){
    if(disposed)return;disposed=true;stopPhrase();
    if(recorder&&recorder.state==='recording'){try{recorder.stop();}catch(_){}}
    if(mp3Worker)mp3Worker.terminate();
    try{takeSource?.stop();}catch(_){}
    if(node)node.port.postMessage({type:'voice',enabled:false});
    if(context&&context.state!=='closed')context.close().catch(()=>{});
  }
  window.addEventListener('pagehide',event=>{if(!event.persisted)dispose();});
  window.addEventListener('curioid-app-dispose',dispose,{once:true});
  for(const [id,value] of Object.entries(defaults))setControl(id,value);
  setMode('simple');applyPreset('a',false);updateLabels();drawTract();
})();