(() => {
  'use strict';
  const window = globalThis.window;
  const modules = new Map();
  let activeCleanup = null;
  let activeStudio = '';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));
  function rand(min, max) {
    if (arguments.length === 0) return Math.random();
    if (arguments.length === 1) return Math.random() * Number(min);
    return Number(min) + Math.random() * (Number(max) - Number(min));
  }
  const pick = items => items[Math.floor(Math.random() * items.length)];
  // Shared palette names and values from projects-core.js; the protected category bundle resolves this as a global.
  const palettes = {
    mineral: ['#d6ff69','#baa7ff','#ff9cba','#85e6da','#f0d7a8'],
    bruise: ['#25243d','#7d638a','#cc8396','#d6b1a0','#d6ff69'],
    dusk: ['#f0a36f','#9e7bb8','#4f647e','#c7c6af','#e6d7bd'],
    sterile: ['#e6eadf','#9eb4a8','#b6a5c7','#d9b8b3','#5c6660'],
    signal: ['#d6ff69','#ff6d6d','#65d4ff','#baa7ff','#f6f0e6'],
    deep: ['#111827','#263a53','#5d628f','#b09abd','#e8b6a8'],
    ultraviolet: ['#110b2d','#5226a8','#a95dff','#3ae1d4','#f4d7ff'],
    toxic: ['#0c2119','#3d7e36','#b9ed28','#f1f26b','#ff5f45'],
    infrared: ['#260b17','#7e1635','#d62f36','#ff7b39','#ffd18a'],
    archive: ['#ded5c1','#b4a58d','#77766a','#4b5252','#24272b'],
    abyss: ['#06131b','#103c4b','#176d78','#6bb6a6','#d4e8cf'],
    candy: ['#ff5ea8','#ffb1cb','#a68bff','#6ce4df','#f8e6a2'],
    oxidized: ['#123b3e','#39736d','#a46e49','#d0a879','#d9d4c0'],
    lunar: ['#d4d3d7','#9b9ca8','#55596b','#292b38','#d2ad82'],
    fever: ['#fae600','#f85125','#9a174b','#4d267d','#17122b'],
    sediment: ['#3a2e2a','#8d6046','#c18a5d','#d8bb8b','#a7a08a']
  };
  const siteMotionEnabled = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function panel(title, body, extra = '') {
    return '<section class="tool-panel"><header class="tool-panel-head"><h4>' + esc(title) + '</h4>' + extra + '</header><div class="tool-panel-body">' + body + '</div></section>';
  }
  function range(label, name, min, max, value, unit = '') {
    return '<label class="tool-control"><span>' + esc(label) + '<output data-out="' + esc(name) + '">' + esc(value) + esc(unit) + '</output></span><input type="range" data-range="' + esc(name) + '" data-unit="' + esc(unit) + '" min="' + Number(min) + '" max="' + Number(max) + '" value="' + Number(value) + '"><small class="tool-help">Adjust the ' + esc(label.toLowerCase()) + '.</small></label>';
  }
  function select(label, name, options) {
    const rows = (Array.isArray(options) ? options : []).map(item => '<option value="' + esc(item[0]) + '">' + esc(item[1]) + '</option>').join('');
    return '<label class="tool-control"><span>' + esc(label) + '</span><select data-select="' + esc(name) + '">' + rows + '</select></label>';
  }
  function action(label, name, primary = false) {
    return '<button type="button" class="tool-button' + (primary ? ' primary' : '') + '" data-action="' + esc(name) + '">' + esc(label) + '</button>';
  }
  function projectFrame(kicker, title, description, content, controls = '', footer = '') {
    return '<section class="project-tool creative-studio-tool"><header class="project-tool-heading"><p class="tool-eyebrow">' + esc(kicker) + '</p><h3>' + esc(title) + '</h3><p>' + esc(description) + '</p></header><div class="project-tool-layout"><div class="project-tool-main">' + content + '</div>' + (controls ? '<aside class="project-tool-controls">' + controls + '</aside>' : '') + '</div>' + (footer ? '<p class="tool-small creative-studio-footnote">' + esc(footer) + '</p>' : '') + '</section>';
  }
  function toast(_api, message) {
    const status = $('#creative-studio-toast');
    if (!status) return;
    status.textContent = String(message || '');
    status.hidden = !message;
  }
  function downloadBlob(blob, filename) {
    if (!(blob instanceof Blob)) return Promise.resolve(false);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = String(filename || 'curioid-export');
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    return Promise.resolve(true);
  }
  function saveCanvas(canvas, filename) {
    if (!canvas || typeof canvas.toBlob !== 'function') return;
    try {
      canvas.toBlob(blob => {
        if (blob) void downloadBlob(blob, filename);
        else toast(null, 'This canvas could not be exported.');
      }, 'image/png');
    } catch (error) {
      toast(null, error?.message || 'The image could not be exported.');
    }
  }
  function observeResize(target, callback) {
    if (!target || typeof callback !== 'function') return () => {};
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => callback());
      observer.observe(target);
      return () => observer.disconnect();
    }
    const listener = () => callback();
    window.addEventListener('resize', listener, {passive:true});
    return () => window.removeEventListener('resize', listener);
  }
  function fitCanvas(canvas, painter, continuous = false) {
    let stopped = false;
    let raf = 0;
    const draw = () => {
      if (stopped || !canvas || typeof painter !== 'function') return;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width || canvas.clientWidth || canvas.width || 720));
      const height = Math.max(1, Math.round(rect.height || canvas.clientHeight || canvas.height || 480));
      const ratio = Math.min(2, Math.max(1, Number(window.devicePixelRatio) || 1));
      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const pixelHeight = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      painter(context, width, height);
      if (continuous && !stopped && siteMotionEnabled) raf = requestAnimationFrame(draw);
    };
    draw();
    return {
      redraw: () => { if (!stopped) draw(); },
      stop: () => { stopped = true; if (raf) cancelAnimationFrame(raf); }
    };
  }
  const clipboard = Object.freeze({
    async writeText(value) {
      const text = String(value ?? '');
      if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
      throw new Error('Clipboard access is unavailable in this browser.');
    },
    async readText() {
      if (navigator.clipboard?.readText) return navigator.clipboard.readText();
      throw new Error('Clipboard access is unavailable in this browser.');
    },
    clear() { return Promise.resolve(); }
  });

  function parseHex(value) {
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) return null;
    return value.slice(1).match(/../g).map(channel => parseInt(channel, 16));
  }
  function rgbToOklab(red, green, blue) {
    const linear = value => {
      const channel = clamp(Number(value) / 255, 0, 1);
      return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    };
    const r = linear(red), g = linear(green), b = linear(blue);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073968373 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787015 * b);
    return [0.2104542553*l + 0.793617785*m - 0.0040720468*s, 1.9779984953*l - 2.428592205*m + 0.4505937099*s, 0.0259040371*l + 0.7827717662*m - 0.808675766*s];
  }
  function oklabToRgb(L, a, b) {
    const l = Math.pow(L + 0.3963377774*a + 0.2158037573*b, 3);
    const m = Math.pow(L - 0.1055613458*a - 0.0638541728*b, 3);
    const s = Math.pow(L - 0.0894841775*a - 1.291485548*b, 3);
    const gamma = value => {
      const channel = clamp(value, 0, 1);
      return Math.round(255 * (channel <= 0.0031308 ? 12.92*channel : 1.055*Math.pow(channel, 1/2.4)-0.055));
    };
    return [gamma(4.0767416621*l - 3.3077115913*m + 0.2309699292*s), gamma(-1.2684380046*l + 2.6097574011*m - 0.3413193965*s), gamma(-0.0041960863*l - 0.7034186147*m + 1.707614701*s)];
  }
  function clusterPalette(rgbPixels, maxColors = 8, iterations = 8) {
    const samples = [];
    for (const pixel of Array.isArray(rgbPixels) ? rgbPixels : []) {
      if (!Array.isArray(pixel) || pixel.length < 3) continue;
      const rgb = pixel.slice(0,3).map(Number);
      if (!rgb.every(value => Number.isFinite(value) && value >= 0 && value <= 255)) continue;
      samples.push(rgbToOklab(...rgb));
      if (samples.length >= 4096) break;
    }
    if (!samples.length) return [];
    const target = Math.max(1, Math.min(12, Math.floor(Number(maxColors) || 8)));
    const rounds = Math.max(1, Math.min(16, Math.floor(Number(iterations) || 8)));
    const mean = [0,0,0];
    for (const lab of samples) for (let i=0;i<3;i++) mean[i] += lab[i] / samples.length;
    const centers = [mean];
    while (centers.length < target) {
      let farthest = null, best = -1;
      for (const lab of samples) {
        let nearest = Infinity;
        for (const center of centers) nearest = Math.min(nearest, (lab[0]-center[0])**2 + (lab[1]-center[1])**2 + (lab[2]-center[2])**2);
        if (nearest > best) { best = nearest; farthest = lab; }
      }
      if (!farthest || best < 1e-7) break;
      centers.push([...farthest]);
    }
    let counts = [];
    for (let pass=0;pass<rounds;pass++) {
      const sums = centers.map(() => [0,0,0]);
      counts = centers.map(() => 0);
      for (const lab of samples) {
        let chosen=0, best=Infinity;
        for (let i=0;i<centers.length;i++) {
          const center=centers[i], distance=(lab[0]-center[0])**2+(lab[1]-center[1])**2+(lab[2]-center[2])**2;
          if(distance<best){best=distance;chosen=i;}
        }
        counts[chosen]++;
        for(let i=0;i<3;i++)sums[chosen][i]+=lab[i];
      }
      for(let i=0;i<centers.length;i++)if(counts[i])centers[i]=sums[i].map(value=>value/counts[i]);
    }
    return centers.map((lab,index)=>{
      const count=counts[index]||0;
      if(!count)return null;
      const rgb=oklabToRgb(...lab);
      return {hex:'#'+rgb.map(value=>value.toString(16).padStart(2,'0')).join(''),rgb,count,lab};
    }).filter(Boolean).sort((a,b)=>b.count-a.count);
  }
  function sampleCanvasPixels(source, options = {}) {
    if (!source) return [];
    const width = Number(source.videoWidth || source.naturalWidth || source.width);
    const height = Number(source.videoHeight || source.naturalHeight || source.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width<1 || height<1) return [];
    const maxSide=clamp(Math.floor(Number(options.maxSide)||64),16,256);
    const maxSamples=clamp(Math.floor(Number(options.maxSamples)||1024),64,4096);
    const scale=Math.min(1,maxSide/width,maxSide/height);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    const context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)return [];
    context.drawImage(source,0,0,canvas.width,canvas.height);
    const data=context.getImageData(0,0,canvas.width,canvas.height).data;
    const stride=Math.max(1,Math.ceil(Math.sqrt((canvas.width*canvas.height)/maxSamples)));
    const pixels=[];
    for(let y=0;y<canvas.height&&pixels.length<maxSamples;y+=stride){
      for(let x=0;x<canvas.width&&pixels.length<maxSamples;x+=stride){
        const offset=(y*canvas.width+x)*4;
        if(data[offset+3] < Number(options.alphaThreshold ?? 40))continue;
        pixels.push([data[offset],data[offset+1],data[offset+2]]);
      }
    }
    canvas.width=0;canvas.height=0;
    return pixels;
  }
  function hexToHsl(value) {
    const rgb=parseHex(value);
    if(!rgb)return [0,0,0];
    let [r,g,b]=rgb.map(channel=>channel/255);
    const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
    let h=0,s=0,l=(max+min)/2;
    if(delta){
      s=delta/(1-Math.abs(2*l-1));
      if(max===r)h=((g-b)/delta)%6;
      else if(max===g)h=(b-r)/delta+2;
      else h=(r-g)/delta+4;
      h=(h*60+360)%360;
    }
    return [h,s,l];
  }
  function hslToHex(h,s,l) {
    h=((Number(h)%360)+360)%360;s=clamp(s,0,1);l=clamp(l,0,1);
    const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
    const rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
    return '#'+rgb.map(value=>Math.round((value+m)*255).toString(16).padStart(2,'0')).join('');
  }
  function relativeLuminance(value) {
    const rgb=parseHex(value);
    if(!rgb)return 0;
    const channels=rgb.map(channel=>channel/255).map(channel=>channel<=0.04045?channel/12.92:Math.pow((channel+0.055)/1.055,2.4));
    return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
  }
  const colorApi = Object.freeze({
    version:'2.1.0',rgbToOklab,oklabToRgb,clusterPalette,sampleCanvasPixels,hexToHsl,hslToHex,relativeLuminance,
    contrastRatio(a,b){const x=relativeLuminance(a),y=relativeLuminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);},
    oklabDistance(a,b){const x=parseHex(a),y=parseHex(b);if(!x||!y)return Infinity;const p=rgbToOklab(...x),q=rgbToOklab(...y);return Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);}
  });

  function createSpeechQueue(report = () => {}) {
    const synth=window.speechSynthesis;
    const supported=Boolean(synth&&typeof synth.speak==='function'&&typeof window.SpeechSynthesisUtterance==='function');
    let disposed=false, generation=0, utterance=null;
    const stop=notify=>{
      generation++;
      if(synth)try{synth.cancel();}catch(_){}
      utterance=null;
      if(notify)report('stopped');
    };
    return {
      supported,
      speak(value,options={}){
        if(disposed||!supported)return false;
        const text=String(value||'').trim().slice(0,5000);
        if(!text){report('empty');return false;}
        stop(false);
        const token=generation;
        try{
          const voice=new window.SpeechSynthesisUtterance(text);
          voice.lang=String(options.lang||'en-US');
          voice.rate=clamp(options.rate||1,.5,2);
          voice.onstart=()=>{if(!disposed&&token===generation)report('speaking');};
          voice.onend=()=>{if(!disposed&&token===generation){utterance=null;report('finished');}};
          voice.onerror=event=>{if(!disposed&&token===generation){utterance=null;report('error',event.error||'Voice unavailable');}};
          utterance=voice;
          report('queued');
          synth.speak(voice);
          return true;
        }catch(error){report('error',error?.message||'Voice unavailable');return false;}
      },
      stop,
      dispose(){if(disposed)return;disposed=true;stop(false);}
    };
  }

  const DB_NAME='curioid-creative-studios-v2';
  let databasePromise=null;
  function openDatabase(){
    if(databasePromise)return databasePromise;
    databasePromise=new Promise((resolve,reject)=>{
      if(!window.indexedDB){reject(new Error('Local image storage is unavailable in this browser.'));return;}
      const request=window.indexedDB.open(DB_NAME,1);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains('artifacts')){
          const store=db.createObjectStore('artifacts',{keyPath:'id'});
          store.createIndex('bySource','sourceExperienceId',{unique:false});
          store.createIndex('byCreated','createdAt',{unique:false});
        }
      };
      request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db);};
      request.onerror=()=>reject(request.error||new Error('The local image library could not be opened.'));
      request.onblocked=()=>reject(new Error('Close another CURIOID tab to initialize the local image library.'));
    }).catch(error=>{databasePromise=null;throw error;});
    return databasePromise;
  }
  function requestValue(request){
    return new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error('The local image library request failed.'));
    });
  }
  async function localTransaction(mode, operation){
    const db=await openDatabase();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('artifacts',mode);
      let result;
      let failed=false;
      const fail=error=>{if(failed)return;failed=true;reject(error||new Error('The local image library transaction failed.'));};
      tx.oncomplete=()=>{if(!failed)resolve(result);};
      tx.onerror=()=>fail(tx.error);
      tx.onabort=()=>fail(tx.error);
      try{operation(tx.objectStore('artifacts'),value=>{result=value;});}catch(error){try{tx.abort();}catch(_){}fail(error);}
    });
  }
  let legacyDatabasePromise=null;
  async function openExistingLegacyDatabase(){
    if(legacyDatabasePromise)return legacyDatabasePromise;
    legacyDatabasePromise=(async()=>{
      if(!window.indexedDB||typeof window.indexedDB.databases!=='function')return null;
      const rows=await window.indexedDB.databases();
      if(!Array.isArray(rows)||!rows.some(row=>row?.name==='curioid-kernel-v1'))return null;
      return new Promise((resolve,reject)=>{
        const request=window.indexedDB.open('curioid-kernel-v1');
        request.onupgradeneeded=()=>{try{request.transaction?.abort();}catch(_){};resolve(null);};
        request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db);};
        request.onerror=()=>resolve(null);
        request.onblocked=()=>resolve(null);
      });
    })().catch(()=>null);
    return legacyDatabasePromise;
  }
  async function legacyArtifactList(owner){
    const db=await openExistingLegacyDatabase();
    if(!db||!db.objectStoreNames.contains('artifact-index'))return [];
    const rows=await new Promise((resolve,reject)=>{
      try{
        const tx=db.transaction('artifact-index','readonly');
        const request=tx.objectStore('artifact-index').getAll();
        request.onsuccess=()=>resolve(request.result||[]);
        request.onerror=()=>reject(request.error||new Error('The existing local asset index could not be read.'));
      }catch(error){reject(error);}
    });
    return rows.filter(item=>item&&item.sourceExperienceId===owner).map(item=>({...item,legacy:true}));
  }
  async function legacyArtifactGet(id){
    const db=await openExistingLegacyDatabase();
    if(!db||!db.objectStoreNames.contains('artifacts'))return null;
    return new Promise((resolve,reject)=>{
      try{
        const tx=db.transaction('artifacts','readonly');
        const request=tx.objectStore('artifacts').get(String(id));
        request.onsuccess=()=>resolve(request.result||null);
        request.onerror=()=>reject(request.error||new Error('The existing local image could not be read.'));
      }catch(error){reject(error);}
    });
  }
  const kernelApi=Object.freeze({
    async listArtifacts(options={}){
      const owner=String(options.sourceExperienceId||'texture-press');
      const limit=Math.max(1,Math.min(150,Math.floor(Number(options.limit)||100)));
      const local=await localTransaction('readonly',(store,set)=>{const request=store.index('bySource').getAll(owner);request.onsuccess=()=>set(request.result||[]);});
      const legacy=await legacyArtifactList(owner);
      return [...local,...legacy].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,limit).map(item=>({
        id:item.id,type:item.type,title:item.title,createdAt:item.createdAt,sourceExperienceId:item.sourceExperienceId,
        mediaType:item.content?.mediaType||item.mediaType||item.type||'',size:Number(item.content?.size||item.size)||0,
        contentKind:item.content?.kind||item.contentKind||'blob',metadata:item.metadata||{},provenance:item.provenance||[]
      }));
    },
    async getArtifact(id){
      const local=await localTransaction('readonly',(store,set)=>{const request=store.get(String(id));request.onsuccess=()=>set(request.result||null);});
      return local||await legacyArtifactGet(id);
    },
    async createArtifact(definition={}){
      const owner=String(definition.sourceExperienceId||'');
      if(owner!=='texture-press')throw new Error('Image Lab can only create assets in its own local collection.');
      const blob=definition.data;
      if(!(blob instanceof Blob)||blob.size<1||blob.size>25*1024*1024)throw new Error('Choose a supported image smaller than 25 MiB.');
      const mediaType=String(definition.type||blob.type||'application/octet-stream').toLowerCase();
      if(!/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(mediaType))throw new Error('Choose a supported local image format.');
      const now=new Date().toISOString();
      const artifact={
        id:'studio-image-'+(window.crypto?.randomUUID?window.crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)),
        sourceExperienceId:owner,type:mediaType,title:String(definition.title||'Imported image').slice(0,160),
        createdAt:now,updatedAt:now,metadata:definition.metadata||{},
        provenance:[{action:'created-in-image-lab',experienceId:owner,at:now}],
        content:{kind:'blob',blob,mediaType,size:blob.size}
      };
      await localTransaction('readwrite',(store,set)=>{const request=store.add(artifact);request.onsuccess=()=>set(artifact);request.onerror=()=>{try{store.transaction?.abort();}catch(_){}};});
      return {id:artifact.id,title:artifact.title,type:artifact.type,createdAt:artifact.createdAt,sourceExperienceId:owner,mediaType,size:blob.size};
    }
  });
  const workshopApi=Object.freeze({
    async run(service,input={},owner='texture-press'){
      if(owner!=='texture-press')throw new Error('The Image Lab service is owner-scoped.');
      const artifact=await kernelApi.getArtifact(input.artifactId);
      if(!artifact||artifact.content?.kind!=='blob'||!(artifact.content.blob instanceof Blob))throw new Error('Choose an image from the local Image Lab library.');
      if(service==='workshop.inspect-artifact'){
        return {id:artifact.id,title:artifact.title,type:artifact.type,createdAt:artifact.createdAt,updatedAt:artifact.updatedAt,
          sourceExperienceId:artifact.sourceExperienceId,recipientExperienceId:artifact.recipientExperienceId||'',
          contentKind:'blob',mediaType:artifact.content.mediaType||artifact.type,size:artifact.content.size||artifact.content.blob.size,
          metadata:artifact.metadata||{},provenance:artifact.provenance||[],preview:''};
      }
      if(service==='workshop.image-thumbnail'){
        const source=artifact.content.blob;
        if(source.size>32*1024*1024)throw new Error('Choose an image smaller than 32 MiB for thumbnail creation.');
        if(typeof createImageBitmap!=='function')throw new Error('This browser cannot decode an image for thumbnail creation.');
        const bitmap=await createImageBitmap(source);
        try{
          if(bitmap.width*bitmap.height>32000000)throw new Error('The image exceeds the 32-megapixel safety limit.');
          const max=Math.max(64,Math.min(2048,Number(input.maxDimension)||640));
          const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
          const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale));
          const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
          const context=canvas.getContext('2d');if(!context)throw new Error('A thumbnail canvas could not be created.');
          context.drawImage(bitmap,0,0,width,height);
          const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('The thumbnail could not be encoded.')),'image/webp',.84));
          canvas.width=0;canvas.height=0;
          const created=await kernelApi.createArtifact({sourceExperienceId:'texture-press',type:blob.type||'image/webp',title:(artifact.title||'Image')+' thumbnail',data:blob,
            metadata:{operation:'image-thumbnail',derivedFromArtifactId:artifact.id,width,height}});
          return {artifactId:created.id,title:created.title,width,height,size:blob.size,mediaType:blob.type||'image/webp',derivedFromArtifactId:artifact.id};
        }finally{try{bitmap.close();}catch(_){}}
      }
      throw new Error('This Image Lab service is not available.');
    }
  });


  function curioidWorkspaceMarkup(meta) {
    const modes=Array.isArray(meta?.modes)?meta.modes:[];
    const key=String(meta?.key||meta?.title||'workspace').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'workspace';
    const panelId='workspace-panel-'+key;
    const tabs=modes.map((mode,index)=>'<button type="button" id="workspace-tab-'+key+'-'+esc(mode.id)+'" class="curioid-workspace-tab" role="tab" aria-selected="'+(index===0?'true':'false')+'" aria-controls="'+panelId+'" tabindex="'+(index===0?'0':'-1')+'" data-workspace-mode="'+esc(mode.id)+'"><span aria-hidden="true">'+esc(mode.icon||'◈')+'</span><span>'+esc(mode.label||mode.id)+'</span></button>').join('');
    return '<div class="project-tool curioid-workspace" data-curioid-workspace><header class="curioid-workspace-heading"><div><p class="tool-eyebrow">'+esc(meta?.kicker||'CREATIVE WORKSPACE')+'</p><h3>'+esc(meta?.title||'Workspace')+'</h3><p>'+esc(meta?.description||'A focused collection of related creative tools.')+'</p></div><span class="tool-status">LOCAL / MULTI-MODE</span></header><nav class="curioid-workspace-tabs" role="tablist" aria-label="Workspace tools">'+tabs+'</nav><p class="curioid-workspace-status" data-workspace-status role="status" aria-live="polite">Choose a tool to begin.</p><section id="'+panelId+'" class="curioid-workspace-stage" data-workspace-stage role="tabpanel" tabindex="0" aria-labelledby="workspace-tab-'+key+'-'+esc(modes[0]?.id||'')+'" aria-label="Active workspace tool"></section>'+(meta?.afterStage||'')+'</div>';
  }
  function curioidBindWorkspace(root,modes,parentId,api={}) {
    const modeList=Array.isArray(modes)?modes:[];
    const byId=new Map(modeList.map(mode=>[String(mode.id),mode]));
    const tabs=$$('[data-workspace-mode]',root);
    const stage=$('[data-workspace-stage]',root);
    const status=$('[data-workspace-status]',root);
    const owner=String(root.dataset.curioidExperience||parentId||'');
    const preferenceKey=owner?'curioid-workspace-mode-v1:'+owner:'';
    let disposed=false,generation=0,activeCleanup=null,activeId='';
    if(!stage)throw new Error('The studio workspace stage is missing.');
    const showError=(error,id)=>{
      stage.replaceChildren();
      const message=document.createElement('div');
      message.className='curioid-workspace-error';
      const title=document.createElement('strong');
      title.textContent='This tool could not be opened.';
      const detail=document.createElement('p');
      detail.textContent=String(error?.message||('Could not open '+id+'.')).slice(0,240);
      const retry=document.createElement('button');
      retry.type='button';
      retry.className='tool-button primary';
      retry.textContent='Try again';
      retry.addEventListener('click',()=>void activate(id));
      message.append(title,detail,retry);
      stage.appendChild(message);
    };
    async function activate(id) {
      const mode=byId.get(String(id));
      if(!mode||disposed)return false;
      const token=++generation;
      if(activeCleanup){try{activeCleanup();}catch(_){}activeCleanup=null;}
      activeId=String(mode.id);
      tabs.forEach(tab=>{
        const selected=tab.dataset.workspaceMode===activeId;
        tab.setAttribute('aria-selected',String(selected));
        tab.tabIndex=selected?0:-1;
        tab.classList.toggle('is-active',selected);
      });
      const panel=$('[data-workspace-stage]',root);
      const activeTab=tabs.find(tab=>tab.dataset.workspaceMode===activeId);
      if(panel&&activeTab)panel.setAttribute('aria-labelledby',activeTab.id);
      if(preferenceKey)try{localStorage.setItem(preferenceKey,activeId);}catch(_){}
      tabs.forEach(tab=>{tab.disabled=true;});
      stage.replaceChildren();
      if(status)status.textContent='Opening '+String(mode.label||mode.id)+'…';
      try{
        const projects=window.CurioidProjects;
        if(!projects||typeof projects.mountWorkspaceMode!=='function')throw new Error('The shared workspace runtime is unavailable.');
        const cleanup=await projects.mountWorkspaceMode(activeId,stage,{
          toast:api.toast||toast,runtime:api.runtime||null,signal:api.signal||null,parentWorkspace:owner
        },mode.module||null);
        if(disposed||token!==generation){if(typeof cleanup==='function')cleanup();return false;}
        activeCleanup=typeof cleanup==='function'?cleanup:null;
        if(status)status.textContent=String(mode.label||mode.id)+' · settings stay with this tool when you switch modes.';
        return true;
      }catch(error){
        if(!disposed&&token===generation){showError(error,activeId);if(status)status.textContent=String(mode.label||mode.id)+' could not be opened.';}
        return false;
      }finally{
        if(!disposed&&token===generation)tabs.forEach(tab=>{tab.disabled=false;});
      }
    }
    const onClick=event=>{
      const tab=event.target.closest?.('[data-workspace-mode]');
      if(!tab||!root.contains(tab)||!byId.has(tab.dataset.workspaceMode))return;
      event.preventDefault();
      if(tab.dataset.workspaceMode!==activeId)void activate(tab.dataset.workspaceMode);
    };
    const onKeydown=event=>{
      const current=event.target.closest?.('[data-workspace-mode]');
      if(!current||!root.contains(current))return;
      const enabled=tabs.filter(tab=>!tab.disabled);
      const index=enabled.indexOf(current);
      if(index<0)return;
      let next=null;
      if(event.key==='ArrowRight'||event.key==='ArrowDown')next=enabled[(index+1)%enabled.length];
      else if(event.key==='ArrowLeft'||event.key==='ArrowUp')next=enabled[(index-1+enabled.length)%enabled.length];
      else if(event.key==='Home')next=enabled[0];
      else if(event.key==='End')next=enabled[enabled.length-1];
      if(next){event.preventDefault();next.focus();next.click();}
    };
    const onWorkspaceMode=event=>{
      const detail=event.detail||{};
      if(detail.parentId!==owner||!byId.has(String(detail.mode||'')))return;
      void activate(String(detail.mode));
    };
    root.addEventListener('click',onClick);
    root.addEventListener('keydown',onKeydown);
    window.addEventListener('curioid:workspace-open-mode',onWorkspaceMode);
    let savedMode='';
    try{savedMode=preferenceKey?localStorage.getItem(preferenceKey)||'':'';}catch(_){}
    const requested=String(api.workspaceMode||savedMode||modeList[0]?.id||'');
    void activate(byId.has(requested)?requested:String(modeList[0]?.id||''));
    return ()=>{
      if(disposed)return;
      disposed=true;generation++;
      root.removeEventListener('click',onClick);
      root.removeEventListener('keydown',onKeydown);
      window.removeEventListener('curioid:workspace-open-mode',onWorkspaceMode);
      if(activeCleanup){try{activeCleanup();}catch(_){}activeCleanup=null;}
    };
  }

  const standaloneCategoryModes=Object.freeze({
    'digital-art':new Set(['strata-loom','afterimage-studio']),
    'web-experiments':new Set(['pattern-engine'])
  });
  const projects={
    registerCategory(category,entries){
      const allowed=standaloneCategoryModes[category]||null;
      if(category!=='creative-tools'&&!allowed)return;
      for(const [id,pair] of Object.entries(entries||{})){
        if(allowed&&!allowed.has(id))continue;
        if(Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='function'&&typeof pair[1]==='function')modules.set(id,pair);
      }
    },
    async mountWorkspaceMode(id,stage,api={},suppliedModule=null){
      const pair=suppliedModule||modules.get(String(id));
      if(!Array.isArray(pair)||typeof pair[0]!=='function'||typeof pair[1]!=='function')throw new Error('The workspace mode '+id+' is not available in this package.');
      stage.replaceChildren();
      stage.innerHTML=pair[0]();
      const childApi={...api,parentWorkspace:api.parentWorkspace||''};
      const cleanup=pair[1](stage,childApi);
      return typeof cleanup==='function'?cleanup:()=>{};
    }
  };
  function mount(studioId){
    const mountRoot=$('#creative-studio-mount');
    if(!mountRoot)throw new Error('The creative studio mount point is missing.');
    const pair=modules.get(studioId);
    if(!pair)throw new Error('The requested creative studio is not in the protected source registry: '+studioId);
    if(activeCleanup){try{activeCleanup();}catch(_){}activeCleanup=null;}
    activeStudio=studioId;
    mountRoot.dataset.curioidExperience=studioId;
    mountRoot.replaceChildren();
    mountRoot.innerHTML=pair[0]();
    const cleanups=[];
    const api={parentWorkspace:studioId,toast,registerCleanup(cleanup){if(typeof cleanup==='function')cleanups.push(cleanup);}};
    const cleanup=pair[1](mountRoot,api);
    activeCleanup=()=>{
      if(typeof cleanup==='function')try{cleanup();}catch(_){}
      for(const fn of cleanups.splice(0).reverse())try{fn();}catch(_){}
    };
    document.documentElement.dataset.creativeStudioState='ready';
    document.documentElement.dataset.creativeStudioId=studioId;
    return true;
  }
  function dispose(){
    if(activeCleanup){try{activeCleanup();}catch(_){}activeCleanup=null;}
    activeStudio='';
  }
  Object.assign(window,{
    $, $$, esc, clamp, rand, pick, panel, range, select, action, projectFrame, toast, downloadBlob, saveCanvas,
    observeResize, fitCanvas, siteMotionEnabled, palettes, curioidWorkspaceMarkup, curioidBindWorkspace, curioidClipboard:clipboard,
    CurioidColor:colorApi,
    CurioidSpeech:Object.freeze({createQueue:createSpeechQueue}),
    CurioidWordServices:Object.freeze({async ensure(){
      if(window.CURIOID_WORD_DATA_READY)await window.CURIOID_WORD_DATA_READY;
      const service=window.CURIOID_WORD_INTELLIGENCE;
      if(!service||typeof service.lookup!=='function')throw new Error('The local pronunciation register is unavailable.');
      return service;
    }}),
    CurioidKernel:kernelApi, CurioidWorkshop:workshopApi,
    CurioidProjects:projects, CurioidCreativeStudios:Object.freeze({mount,dispose}),
    __CURIOID_STALE_RELEASE:false
  });
  window.addEventListener('pagehide',dispose,{once:true});
})();