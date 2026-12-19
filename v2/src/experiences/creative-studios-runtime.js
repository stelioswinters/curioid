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
  const LEGACY_KERNEL_DB_NAME='curioid-kernel-v1';
  const LEGACY_KERNEL_DB_VERSION=6;
  const MAX_LEGACY_ARTIFACT_INDEX_ROWS=2000;
  let legacyDatabasePromise=null;
  async function openExistingLegacyDatabase(){
    if(legacyDatabasePromise)return legacyDatabasePromise;
    legacyDatabasePromise=(async()=>{
      if(!window.indexedDB||typeof window.indexedDB.databases!=='function')return null;
      const rows=await window.indexedDB.databases();
      const existing=Array.isArray(rows)?rows.find(row=>row?.name===LEGACY_KERNEL_DB_NAME):null;
      if(!existing||existing.version!==LEGACY_KERNEL_DB_VERSION)return null;
      return new Promise(resolve=>{
        const request=window.indexedDB.open(LEGACY_KERNEL_DB_NAME);
        request.onupgradeneeded=()=>{try{request.transaction?.abort();}catch(_){};resolve(null);};
        request.onsuccess=()=>{
          const db=request.result;
          let compatible=db.version===LEGACY_KERNEL_DB_VERSION&&db.objectStoreNames.contains('artifact-index')&&db.objectStoreNames.contains('artifacts');
          if(compatible){
            try{
              compatible=db.transaction('artifact-index','readonly').objectStore('artifact-index').indexNames.contains('sourceExperienceId');
            }catch{compatible=false;}
          }
          if(!compatible){db.close();resolve(null);return;}
          db.onversionchange=()=>db.close();
          resolve(db);
        };
        request.onerror=()=>resolve(null);
        request.onblocked=()=>resolve(null);
      });
    })().catch(()=>null);
    return legacyDatabasePromise;
  }
  async function legacyArtifactList(owner){
    const db=await openExistingLegacyDatabase();
    if(!db||!db.objectStoreNames.contains('artifact-index'))return [];
    return new Promise((resolve,reject)=>{
      try{
        const tx=db.transaction('artifact-index','readonly');
        const store=tx.objectStore('artifact-index');
        if(!store.indexNames.contains('sourceExperienceId')){
          reject(new Error('The legacy image index has no owner lookup. Refusing an unscoped read.'));
          return;
        }
        const request=store.index('sourceExperienceId').getAll(owner,MAX_LEGACY_ARTIFACT_INDEX_ROWS+1);
        request.onsuccess=()=>{
          const rows=request.result||[];
          if(rows.length>MAX_LEGACY_ARTIFACT_INDEX_ROWS){
            reject(new Error('The legacy image collection exceeds the safe 2,000-record preview limit. Open the original Image Lab to export or reduce it.'));
            return;
          }
          resolve(rows.filter(item=>item&&item.sourceExperienceId===owner).map(item=>({...item,legacy:true})));
        };
        request.onerror=()=>reject(request.error||new Error('The existing owner-scoped local asset index could not be read.'));
      }catch(error){reject(error);}
    });
  }
  async function legacyArtifactGet(id,owner){
    const db=await openExistingLegacyDatabase();
    if(!db||!db.objectStoreNames.contains('artifact-index')||!db.objectStoreNames.contains('artifacts'))return null;
    return new Promise((resolve,reject)=>{
      let settled=false;
      const finish=(callback,value)=>{if(settled)return;settled=true;callback(value);};
      try{
        const tx=db.transaction(['artifact-index','artifacts'],'readonly');
        tx.onerror=()=>finish(reject,tx.error||new Error('The existing local image could not be read.'));
        tx.onabort=()=>finish(reject,tx.error||new Error('The existing local image read was interrupted.'));
        const indexRequest=tx.objectStore('artifact-index').get(String(id));
        indexRequest.onsuccess=()=>{
          const indexedRecord=indexRequest.result||null;
          // Check the small metadata-only owner record before requesting the
          // binary Blob. A guessed foreign ID must not cause another owner's
          // media payload to be read into this studio.
          if(!indexedRecord||indexedRecord.sourceExperienceId!==owner){
            finish(resolve,null);
            return;
          }
          const request=tx.objectStore('artifacts').get(String(id));
          request.onsuccess=()=>{
            const record=request.result||null;
            finish(resolve,record&&record.sourceExperienceId===owner?record:null);
          };
          request.onerror=()=>finish(reject,request.error||new Error('The existing local image could not be read.'));
        };
        indexRequest.onerror=()=>finish(reject,indexRequest.error||new Error('The legacy image owner index could not be read.'));
      }catch(error){finish(reject,error);}
    });
  }
  const IMAGE_LAB_ARCHIVE_FORMAT='curioid-image-lab-library';
  const IMAGE_LAB_ARCHIVE_VERSION=1;
  const IMAGE_LAB_ARCHIVE_MAX_ASSETS=2000;
  const IMAGE_LAB_ARCHIVE_MAX_ITEM_BYTES=25*1024*1024;
  const IMAGE_LAB_ARCHIVE_MAX_TOTAL_BYTES=80*1024*1024;
  const IMAGE_LAB_ARCHIVE_MAX_TEXT_CHARS=128*1024*1024;
  const IMAGE_LAB_MEDIA_TYPES=new Set(['image/png','image/jpeg','image/webp','image/gif','image/bmp','image/avif']);
  function canonicalArchiveJson(value){
    if(value===null||typeof value!=='object')return JSON.stringify(value);
    if(Array.isArray(value))return '['+value.map(canonicalArchiveJson).join(',')+']';
    return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonicalArchiveJson(value[key])).join(',')+'}';
  }
  async function imageLabSha256(bytes){
    if(!window.crypto?.subtle)throw new Error('Secure browser cryptography is required to verify the Image Lab archive.');
    const digest=await window.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  function imageLabBytesToBase64(bytes){
    let binary='';
    const chunkSize=0x8000;
    for(let offset=0;offset<bytes.length;offset+=chunkSize){
      binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+chunkSize,bytes.length)));
    }
    return window.btoa(binary);
  }
  function imageLabBase64ToBytes(value){
    if(typeof value!=='string'||value.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)){
      throw new Error('The Image Lab archive contains invalid binary data.');
    }
    const binary=window.atob(value);
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    if(imageLabBytesToBase64(bytes)!==value)throw new Error('The Image Lab archive contains non-canonical binary data.');
    return bytes;
  }
  function cloneImageLabJson(value,fallback,label){
    let result;
    try{result=JSON.parse(JSON.stringify(value===undefined?fallback:value));}
    catch{throw new Error('The Image Lab archive contains invalid '+label+'.');}
    if(!result||typeof result!=='object'||Array.isArray(result))throw new Error('The Image Lab archive contains invalid '+label+'.');
    return result;
  }
  function isImageLabTimestamp(value){
    return typeof value==='string'&&value.length<=64&&Number.isFinite(Date.parse(value));
  }
  function createImageLabImportId(){
    const token=window.crypto?.randomUUID?window.crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    return 'studio-image-import-'+token;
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
      if(local)return local.sourceExperienceId==='texture-press'?local:null;
      return legacyArtifactGet(id,'texture-press');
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
    },
    async exportImageLabArchive(){
      const local=await localTransaction('readonly',(store,set)=>{
        const request=store.index('bySource').getAll('texture-press');
        request.onsuccess=()=>set(request.result||[]);
      });
      const legacy=await legacyArtifactList('texture-press');
      const byId=new Map();
      for(const item of [...local,...legacy]){
        if(item&&item.sourceExperienceId==='texture-press'&&typeof item.id==='string'&&!byId.has(item.id))byId.set(item.id,item);
      }
      const items=Array.from(byId.values());
      if(items.length>IMAGE_LAB_ARCHIVE_MAX_ASSETS)throw new Error('The Image Lab library exceeds the safe 2,000-image archive limit.');
      const assets=[];
      let totalBytes=0;
      for(const item of items){
        const record=item.content?.blob instanceof Blob?item:await legacyArtifactGet(item.id,'texture-press');
        const blob=record?.content?.blob;
        const mediaType=String(record?.content?.mediaType||record?.mediaType||record?.type||'').toLowerCase();
        if(!record||record.sourceExperienceId!=='texture-press')throw new Error('An owner-listed Image Lab asset could not be read. No incomplete archive was created.');
        const artifactId=String(record.id||'');
        if(!artifactId||artifactId.length>180||/[\u0000-\u001f]/.test(artifactId))throw new Error('An Image Lab asset has an unsupported identifier. No archive was created.');
        if(!IMAGE_LAB_MEDIA_TYPES.has(mediaType)||!(blob instanceof Blob)||blob.size<1||blob.size>IMAGE_LAB_ARCHIVE_MAX_ITEM_BYTES){
          throw new Error('Image Lab asset "'+String(record.title||record.id).slice(0,100)+'" is missing, unsupported or larger than 25 MiB. No archive was created.');
        }
        totalBytes+=blob.size;
        if(totalBytes>IMAGE_LAB_ARCHIVE_MAX_TOTAL_BYTES)throw new Error('The Image Lab library exceeds the safe 80 MiB archive limit. Export selected originals individually or reduce the library first.');
        const bytes=new Uint8Array(await blob.arrayBuffer());
        const metadata=cloneImageLabJson(record.metadata||{}, {}, 'image metadata');
        let provenance;
        try{provenance=JSON.parse(JSON.stringify(Array.isArray(record.provenance)?record.provenance:[]));}
        catch{throw new Error('Image Lab asset "'+String(record.title||record.id).slice(0,100)+'" has invalid provenance.');}
        if(!Array.isArray(provenance))throw new Error('Image Lab asset provenance is invalid.');
        assets.push({
          id:artifactId,
          title:String(record.title||'Untitled image').slice(0,160),
          mediaType,
          createdAt:isImageLabTimestamp(record.createdAt)?record.createdAt:new Date().toISOString(),
          updatedAt:isImageLabTimestamp(record.updatedAt)?record.updatedAt:(isImageLabTimestamp(record.createdAt)?record.createdAt:new Date().toISOString()),
          metadata,
          provenance,
          size:bytes.byteLength,
          sha256:await imageLabSha256(bytes),
          dataBase64:imageLabBytesToBase64(bytes)
        });
      }
      const manifest={
        format:IMAGE_LAB_ARCHIVE_FORMAT,
        schemaVersion:IMAGE_LAB_ARCHIVE_VERSION,
        owner:'texture-press',
        createdAt:new Date().toISOString(),
        assetCount:assets.length,
        totalBytes,
        assets
      };
      const integrity={
        algorithm:'SHA-256',
        manifestSha256:await imageLabSha256(new TextEncoder().encode(canonicalArchiveJson(manifest)))
      };
      const archiveText=JSON.stringify({...manifest,integrity});
      if(archiveText.length>IMAGE_LAB_ARCHIVE_MAX_TEXT_CHARS)throw new Error('The Image Lab archive exceeds the safe 128 MiB JSON limit.');
      const day=new Date().toISOString().slice(0,10);
      return {
        blob:new Blob([archiveText],{type:'application/json'}),
        filename:'curioid-image-lab-library-'+day+'.json',
        assetCount:assets.length,
        totalBytes
      };
    },
    async importImageLabArchive(archiveText){
      if(typeof archiveText!=='string'||archiveText.length<2||archiveText.length>IMAGE_LAB_ARCHIVE_MAX_TEXT_CHARS){
        throw new Error('Choose a valid Image Lab archive smaller than 128 MiB.');
      }
      let archive;
      try{archive=JSON.parse(archiveText);}catch{throw new Error('The selected file is not valid Image Lab archive JSON.');}
      if(!archive||typeof archive!=='object'||Array.isArray(archive)||archive.format!==IMAGE_LAB_ARCHIVE_FORMAT||
         archive.schemaVersion!==IMAGE_LAB_ARCHIVE_VERSION||archive.owner!=='texture-press'||!Array.isArray(archive.assets)){
        throw new Error('This file is not a supported Image Lab library archive.');
      }
      if(archive.assets.length>IMAGE_LAB_ARCHIVE_MAX_ASSETS||archive.assetCount!==archive.assets.length||
         !Number.isSafeInteger(archive.totalBytes)||archive.totalBytes<0||archive.totalBytes>IMAGE_LAB_ARCHIVE_MAX_TOTAL_BYTES||
         !isImageLabTimestamp(archive.createdAt)){
        throw new Error('The Image Lab archive counts or metadata are outside the supported limits.');
      }
      if(!archive.integrity||archive.integrity.algorithm!=='SHA-256'||!/^[a-f0-9]{64}$/.test(archive.integrity.manifestSha256||'')){
        throw new Error('The Image Lab archive has no valid integrity manifest.');
      }
      const manifest={
        format:archive.format,
        schemaVersion:archive.schemaVersion,
        owner:archive.owner,
        createdAt:archive.createdAt,
        assetCount:archive.assetCount,
        totalBytes:archive.totalBytes,
        assets:archive.assets
      };
      const actualManifestHash=await imageLabSha256(new TextEncoder().encode(canonicalArchiveJson(manifest)));
      if(actualManifestHash!==archive.integrity.manifestSha256)throw new Error('Image Lab archive integrity check failed. No images were imported.');
      const expectedKeys=['id','title','mediaType','createdAt','updatedAt','metadata','provenance','size','sha256','dataBase64'];
      const seenIds=new Set();
      const decoded=[];
      let totalBytes=0;
      for(const asset of archive.assets){
        if(!asset||typeof asset!=='object'||Array.isArray(asset)||
           Object.keys(asset).some(key=>!expectedKeys.includes(key))||
           expectedKeys.some(key=>!Object.prototype.hasOwnProperty.call(asset,key))){
          throw new Error('The Image Lab archive contains an unsupported asset record.');
        }
        if(typeof asset.id!=='string'||asset.id.length<1||asset.id.length>180||/[\u0000-\u001f]/.test(asset.id)||
           typeof asset.title!=='string'||asset.title.length>160||!IMAGE_LAB_MEDIA_TYPES.has(asset.mediaType)||
           !isImageLabTimestamp(asset.createdAt)||!isImageLabTimestamp(asset.updatedAt)||
           !Number.isSafeInteger(asset.size)||asset.size<1||asset.size>IMAGE_LAB_ARCHIVE_MAX_ITEM_BYTES||
           !/^[a-f0-9]{64}$/.test(asset.sha256||'')||seenIds.has(asset.id)||!Array.isArray(asset.provenance)){
          throw new Error('The Image Lab archive contains invalid or duplicate asset metadata.');
        }
        seenIds.add(asset.id);
        const metadata=cloneImageLabJson(asset.metadata,{},'asset metadata');
        const provenance=JSON.parse(JSON.stringify(asset.provenance));
        const bytes=imageLabBase64ToBytes(asset.dataBase64);
        if(bytes.byteLength!==asset.size)throw new Error('Image Lab asset "'+asset.title+'" has an incorrect byte count.');
        totalBytes+=bytes.byteLength;
        if(totalBytes>IMAGE_LAB_ARCHIVE_MAX_TOTAL_BYTES)throw new Error('The Image Lab archive exceeds the 80 MiB binary limit.');
        const digest=await imageLabSha256(bytes);
        if(digest!==asset.sha256)throw new Error('Image Lab asset "'+asset.title+'" failed its SHA-256 check. No images were imported.');
        decoded.push({asset,metadata,provenance,blob:new Blob([bytes],{type:asset.mediaType})});
      }
      if(totalBytes!==archive.totalBytes)throw new Error('The Image Lab archive total byte count does not match its assets.');
      const existing=await localTransaction('readonly',(store,set)=>{
        const request=store.getAll();
        request.onsuccess=()=>set(request.result||[]);
      });
      const existingById=new Map((existing||[]).filter(item=>item&&typeof item.id==='string').map(item=>[item.id,item]));
      const reserved=new Set(existingById.keys());
      const additions=[];
      const skipped=[];
      let renamedCount=0;
      const importedAt=new Date().toISOString();
      for(const entry of decoded){
        const asset=entry.asset;
        const existingRecord=existingById.get(asset.id);
        if(existingRecord){
          const existingBlob=existingRecord.content?.blob;
          if(existingRecord.sourceExperienceId==='texture-press'&&existingBlob instanceof Blob&&existingBlob.size===entry.blob.size){
            const existingDigest=await imageLabSha256(new Uint8Array(await existingBlob.arrayBuffer()));
            if(existingDigest===asset.sha256){skipped.push({id:asset.id,title:asset.title});continue;}
          }
        }
        let id=asset.id;
        if(reserved.has(id)){
          id=createImageLabImportId();
          while(reserved.has(id))id=createImageLabImportId();
          renamedCount++;
        }
        reserved.add(id);
        const record={
          id,
          sourceExperienceId:'texture-press',
          type:asset.mediaType,
          title:asset.title,
          createdAt:asset.createdAt,
          updatedAt:asset.updatedAt,
          metadata:entry.metadata,
          provenance:[...entry.provenance,{action:'image-lab-library-archive-import',experienceId:'texture-press',sourceArtifactId:asset.id,at:importedAt}],
          content:{kind:'blob',blob:entry.blob,mediaType:asset.mediaType,size:entry.blob.size}
        };
        additions.push(record);
      }
      if(additions.length){
        await localTransaction('readwrite',(store,set)=>{
          let remaining=additions.length;
          let added=0;
          for(const record of additions){
            const request=store.add(record);
            request.onsuccess=()=>{added++;if(added===additions.length)set(added);};
            request.onerror=()=>{try{request.transaction?.abort();}catch(_){};};
          }
        });
      }
      return {
        importedCount:additions.length,
        skippedCount:skipped.length,
        renamedCount,
        items:additions.map(item=>({id:item.id,title:item.title,mediaType:item.type,size:item.content.size}))
      };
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


  // Preserve the original local image-import pipeline for the isolated Image Lab bundle.
  // These helpers are copied from the protected Projects Core implementation.
  function readJpegExifOrientation(bytes) {
      if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
      let cursor = 2;
      while (cursor + 4 <= bytes.length) {
        if (bytes[cursor] !== 0xff) { cursor++; continue; }
        while (cursor < bytes.length && bytes[cursor] === 0xff) cursor++;
        if (cursor >= bytes.length) break;
        const marker = bytes[cursor++];
        if (marker === 0xd9 || marker === 0xda) break;
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        if (cursor + 2 > bytes.length) break;
        const segmentLength = (bytes[cursor] << 8) | bytes[cursor + 1];
        if (segmentLength < 2 || cursor + segmentLength > bytes.length) break;
        const data = cursor + 2, segmentEnd = cursor + segmentLength;
        if (marker === 0xe1 && data + 14 <= segmentEnd &&
            bytes[data] === 0x45 && bytes[data + 1] === 0x78 && bytes[data + 2] === 0x69 &&
            bytes[data + 3] === 0x66 && bytes[data + 4] === 0 && bytes[data + 5] === 0) {
          const tiff = data + 6;
          const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
          const big = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d;
          if (!little && !big) return null;
          const u16 = at => at >= tiff && at + 2 <= segmentEnd ? (little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1]) : null;
          const u32 = at => at >= tiff && at + 4 <= segmentEnd ? (little ? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0 : ((bytes[at] * 0x1000000) + (bytes[at + 1] << 16) + (bytes[at + 2] << 8) + bytes[at + 3]) >>> 0) : null;
          if (u16(tiff + 2) !== 42) return null;
          const ifd = tiff + (u32(tiff + 4) || 0), entries = u16(ifd);
          if (entries == null || entries > 512) return null;
          for (let index = 0; index < entries; index++) {
            const entry = ifd + 2 + index * 12;
            if (entry + 12 > segmentEnd) return null;
            if (u16(entry) !== 0x0112) continue;
            if (u16(entry + 2) !== 3 || (u32(entry + 4) || 0) < 1) return null;
            const count = u32(entry + 4);
            const valueAt = count === 1 ? entry + 8 : tiff + (u32(entry + 8) || 0);
            const orientation = u16(valueAt);
            return orientation >= 1 && orientation <= 8 ? orientation : null;
          }
        }
        cursor += segmentLength;
      }
      return null;
    }
  
    function inspectGifFrameCount(bytes, complete = true) {
      if (bytes.length < 13) return null;
      const signature = String.fromCharCode(...bytes.subarray(0, 6));
      if (signature !== 'GIF87a' && signature !== 'GIF89a') return null;
      let cursor = 13, frames = 0;
      const packed = bytes[10];
      if (packed & 0x80) cursor += 3 * (2 ** ((packed & 7) + 1));
      const skipSubBlocks = start => {
        let at = start;
        while (at < bytes.length) {
          const size = bytes[at++];
          if (size === 0) return at;
          if (at + size > bytes.length) return -1;
          at += size;
        }
        return -1;
      };
      while (cursor < bytes.length) {
        const marker = bytes[cursor++];
        if (marker === 0x3b) return { animated: frames > 1, frameCount: frames };
        if (marker === 0x21) {
          if (cursor >= bytes.length) return null;
          cursor = skipSubBlocks(cursor + 1);
          if (cursor < 0) return null;
        } else if (marker === 0x2c) {
          if (cursor + 9 > bytes.length) return null;
          const imagePacked = bytes[cursor + 8]; cursor += 9;
          if (imagePacked & 0x80) cursor += 3 * (2 ** ((imagePacked & 7) + 1));
          if (cursor >= bytes.length) return null;
          cursor = skipSubBlocks(cursor + 1); // LZW minimum code size, then data blocks.
          if (cursor < 0) return null;
          frames++;
          if (frames > 1 && !complete) return { animated: true, frameCount: null };
        } else return null;
      }
      return null;
    }
  
    function inspectPngAnimation(bytes) {
      if (bytes.length < 8 || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return null;
      let cursor = 8;
      while (cursor + 12 <= bytes.length) {
        const length = ((bytes[cursor] * 0x1000000) + (bytes[cursor + 1] << 16) + (bytes[cursor + 2] << 8) + bytes[cursor + 3]) >>> 0;
        const type = String.fromCharCode(...bytes.subarray(cursor + 4, cursor + 8));
        if (type === 'IDAT' || type === 'IEND') return { animated: false, frameCount: 1 };
        if (length > bytes.length - cursor - 12) return null;
        if (type === 'acTL' && length >= 8) {
          const frames = ((bytes[cursor + 8] * 0x1000000) + (bytes[cursor + 9] << 16) + (bytes[cursor + 10] << 8) + bytes[cursor + 11]) >>> 0;
          return Number.isSafeInteger(frames) && frames > 0 ? { animated: frames > 1, frameCount: frames } : null;
        }
        cursor += 12 + length;
      }
      return null;
    }
  
    function inspectWebpAnimation(bytes, complete = true) {
      if (bytes.length < 12 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'RIFF' || String.fromCharCode(...bytes.subarray(8, 12)) !== 'WEBP') return null;
      let cursor = 12, frames = 0, sawAnimation = false;
      while (cursor + 8 <= bytes.length) {
        const type = String.fromCharCode(...bytes.subarray(cursor, cursor + 4));
        const length = (bytes[cursor + 4] | (bytes[cursor + 5] << 8) | (bytes[cursor + 6] << 16) | (bytes[cursor + 7] << 24)) >>> 0;
        if (length > bytes.length - cursor - 8) {
          if (!complete && sawAnimation) return { animated: true, frameCount: frames || null };
          if (!complete && !sawAnimation && (type === 'VP8 ' || type === 'VP8L')) return { animated: false, frameCount: 1 };
          return null;
        }
        if (type === 'ANIM') sawAnimation = true;
        if (type === 'VP8X' && length >= 1 && (bytes[cursor + 8] & 0x02)) sawAnimation = true;
        if (type === 'ANMF') { sawAnimation = true; frames++; if (frames > 1 && !complete) return { animated: true, frameCount: null }; }
        if ((type === 'VP8 ' || type === 'VP8L') && !sawAnimation) return { animated: false, frameCount: 1 };
        cursor += 8 + length + (length & 1);
      }
      if (cursor !== bytes.length && cursor + 1 !== bytes.length) return null;
      if (sawAnimation) return { animated: frames > 1, frameCount: frames || null };
      return { animated: false, frameCount: 1 };
    }
  
    async function inspectImageImportMetadata(file) {
      if (!file || !Number.isFinite(file.size) || file.size <= 0 || file.size > 32 * 1024 * 1024 || typeof file.arrayBuffer !== 'function') {
        throw new Error('Image metadata inspection accepts files up to 32 MiB.');
      }
      // Metadata needs only the bounded container header: EXIF and animation
      // control records are front-loaded in JPEG, GIF, PNG/APNG and WebP. This
      // avoids a second full-size copy of a 32 MiB source image in low-memory tabs.
      const headerLimit = 1024 * 1024;
      const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, headerLimit)).arrayBuffer());
      const completeHeader = bytes.length === file.size;
      const exifOrientation = readJpegExifOrientation(bytes);
      const gif = inspectGifFrameCount(bytes, completeHeader);
      const png = inspectPngAnimation(bytes);
      const webp = inspectWebpAnimation(bytes, completeHeader);
      let animation = gif || png || webp;
      if (!animation) {
        const type = String(file.type || '').toLowerCase();
        if (/^image\/(jpeg|bmp)$/.test(type)) animation = { animated: false, frameCount: 1 };
        else if (/^image\/avif$/.test(type)) {
          const Decoder = window.ImageDecoder || globalThis.ImageDecoder;
          if (typeof Decoder === 'function' && typeof Decoder.isTypeSupported === 'function') {
            let decoder = null;
            try {
              if (await Decoder.isTypeSupported(type)) {
                // Feed the local File stream directly: AVIF frame inspection must
                // not allocate a second full-size ArrayBuffer for a 32 MiB import.
                const data = typeof file.stream === 'function' ? file.stream() : await file.arrayBuffer();
                decoder = new Decoder({ data, type });
                await decoder.tracks.ready;
                const count = Number(decoder.tracks.selectedTrack?.frameCount);
                if (Number.isSafeInteger(count) && count > 0) animation = { animated: count > 1, frameCount: count };
              }
            } catch (_) { /* Optional metadata API; static decoding remains available. */ }
            finally { try { decoder?.close?.(); } catch (_) {} }
          }
        }
      }
      const orientationNames = { 1: 'normal', 2: 'mirrored horizontally', 3: 'rotated 180°', 4: 'mirrored vertically', 5: 'transposed', 6: 'rotated 90° clockwise', 7: 'transversed', 8: 'rotated 270° clockwise' };
      return {
        exifOrientation,
        exifOrientationName: exifOrientation ? orientationNames[exifOrientation] : 'not present',
        orientationPolicy: 'from-image',
        orientationApplied: true,
        animated: animation ? Boolean(animation.animated) : null,
        frameCount: animation?.frameCount ?? null,
        framePolicy: 'default-or-first-frame',
        animationPreserved: false
      };
    }
  
    function formatImageImportNote(metadata) {
      if (!metadata || typeof metadata !== 'object') return '';
      const notes = [];
      if (Number(metadata.exifOrientation) > 1) notes.push(`EXIF orientation ${metadata.exifOrientation} applied`);
      if (metadata.animated === true) notes.push(`animated source${Number.isSafeInteger(metadata.frameCount) ? ` (${metadata.frameCount} frames)` : ''} · default/first frame used; animation not preserved`);
      else if (metadata.animated == null) notes.push('animation metadata unavailable · still-image processing uses the browser default frame');
      return notes.join(' · ');
    }
  
    async function createOrientedImageBitmap(source) {
      if (typeof createImageBitmap !== 'function') throw new Error('Local image decoding is unavailable in this browser.');
      try {
        return await createImageBitmap(source, { imageOrientation: 'from-image' });
      } catch (error) {
        // `from-image` is the standard default; retry without options for older engines.
        if (error?.name !== 'TypeError') throw error;
        return createImageBitmap(source);
      }
    }
  
    // Decode user images locally, normalize EXIF orientation and downsample once.
    // Animated formats are deliberately reduced to their default/first frame by
    // the still-image tools; the original Blob remains untouched in the asset shelf.
    async function decodeLocalImage(file, maxSide = 1600) {
      if (!file || !/^image\/(png|jpeg|webp|gif|bmp|avif)$/i.test(file.type || '')) {
        throw new Error('Choose a PNG, JPEG, WebP, GIF, BMP or AVIF image.');
      }
      if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 32 * 1024 * 1024) throw new Error('That image is over 32 MB. Please choose a smaller file.');
      const metadata = await inspectImageImportMetadata(file);
      const boundedMaxSide = Math.max(64, Math.min(4096, Math.floor(Number(maxSide) || 1600)));
  
      let source = null, bitmap = null, objectUrl = '';
      async function decodeWithImageElement() {
        objectUrl = URL.createObjectURL(file);
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.decoding = 'async';
          try { img.style.imageOrientation = 'from-image'; } catch (_) {}
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('That image could not be opened.'));
          img.src = objectUrl;
        });
      }
      try {
        if (typeof window.createImageBitmap === 'function') {
          try {
            bitmap = await createOrientedImageBitmap(file);
            source = bitmap;
          } catch (_) {
            // Safari and some image decoders can reject formats supported by <img>.
            source = await decodeWithImageElement();
          }
        } else {
          source = await decodeWithImageElement();
        }
        const sw = source.width || source.naturalWidth;
        const sh = source.height || source.naturalHeight;
        if (!Number.isSafeInteger(sw) || !Number.isSafeInteger(sh) || sw < 1 || sh < 1) throw new Error('The image has no readable dimensions.');
        if (sw * sh > 32_000_000) throw new Error('That image exceeds the 32-megapixel safety limit. Please resize it before importing.');
        const scale = Math.min(1, boundedMaxSide / Math.max(sw, sh));
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(sw * scale));
        out.height = Math.max(1, Math.round(sh * scale));
        const ctx = out.getContext('2d', { alpha: true });
        if (!ctx) throw new Error('Image processing is unavailable in this browser.');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(source, 0, 0, out.width, out.height);
        return { canvas: out, width: sw, height: sh, ...metadata };
      } finally {
        if (bitmap && typeof bitmap.close === 'function') bitmap.close();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    }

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
    if(studioId==='texture-press'){
      const exportCleanup=bindImageLabOriginalExport(mountRoot);
      if(typeof exportCleanup==='function')cleanups.push(exportCleanup);
    }
    activeCleanup=()=>{
      if(typeof cleanup==='function')try{cleanup();}catch(_){}
      for(const fn of cleanups.splice(0).reverse())try{fn();}catch(_){}
    };
    document.documentElement.dataset.creativeStudioState='ready';
    document.documentElement.dataset.creativeStudioId=studioId;
    return true;
  }
  function bindImageLabOriginalExport(mountRoot){
    const shelf=mountRoot?.querySelector('[data-image-asset-shelf]');
    const actions=shelf?.querySelector('.curioid-image-asset-actions');
    const select=shelf?.querySelector('[data-image-asset-select]');
    const report=shelf?.querySelector('[data-image-asset-report]');
    const body=shelf?.querySelector('.curioid-image-asset-body');
    if(!shelf||!actions||!select||!body)return()=>{};
    const button=document.createElement('button');
    button.type='button';
    button.className='tool-button';
    button.dataset.imageAssetDownload='';
    button.textContent='Download original';
    button.disabled=!select.value;
    actions.append(button);
    const archiveControls=document.createElement('div');
    archiveControls.className='curioid-image-archive-actions';
    const exportButton=document.createElement('button');
    exportButton.type='button';
    exportButton.className='tool-button primary';
    exportButton.dataset.imageLibraryExport='';
    exportButton.textContent='Export complete library';
    const importButton=document.createElement('button');
    importButton.type='button';
    importButton.className='tool-button';
    importButton.dataset.imageLibraryImport='';
    importButton.textContent='Restore library archive';
    const archiveInput=document.createElement('input');
    archiveInput.type='file';
    archiveInput.accept='.json,application/json';
    archiveInput.hidden=true;
    archiveInput.dataset.imageLibraryArchiveFile='';
    archiveControls.append(exportButton,importButton,archiveInput);
    body.insertBefore(archiveControls,body.querySelector('[data-image-asset-report]'));
    const note=document.createElement('p');
    note.className='tool-small';
    note.textContent='Export creates a complete, portable Image Lab library archive, including original images, metadata and provenance. Archives are SHA-256 checked, limited to 2,000 images / 80 MiB total, and restore additively without replacing existing images. Keep a copy outside this browser before clearing site data or changing devices.';
    const reportNote=body.querySelector('[data-image-asset-report]');
    if(reportNote)body.insertBefore(note,reportNote);
    else body.append(note);
    let busy=false;
    const setStatus=message=>{if(report)report.textContent=String(message||'');};
    const setBusy=value=>{
      busy=value;
      button.disabled=busy||!select.value;
      exportButton.disabled=busy;
      importButton.disabled=busy;
      archiveInput.disabled=busy;
    };
    const onChange=()=>{button.disabled=busy||!select.value;};
    const onClick=async()=>{
      const id=String(select.value||'');
      if(!id||busy)return;
      setBusy(true);
      setStatus('Preparing the selected original image for download…');
      try{
        const artifact=await window.CurioidKernel?.getArtifact?.(id);
        const blob=artifact?.content?.blob;
        const mediaType=String(artifact?.content?.mediaType||artifact?.mediaType||artifact?.type||'').toLowerCase();
        if(!artifact||artifact.sourceExperienceId!=='texture-press')throw new Error('The selected item is not owned by Image Lab.');
        if(!(blob instanceof Blob)||blob.size<1||blob.size>25*1024*1024)throw new Error('The selected original image is missing or exceeds the 25 MiB export limit.');
        const extensions={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/bmp':'bmp','image/avif':'avif'};
        const extension=extensions[mediaType];
        if(!extension||blob.type&&blob.type.toLowerCase()!==mediaType)throw new Error('The selected image format is not supported for export.');
        const rawName=String(artifact.title||'image').trim().slice(0,160);
        const safeBase=rawName.replace(/\.[a-z0-9]{2,5}$/i,'').replace(/[^a-z0-9._-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,100)||'image';
        const filename=safeBase+'.'+extension;
        const downloaded=await downloadBlob(blob,filename);
        if(!downloaded)throw new Error('The browser could not start the image download.');
        setStatus('Downloaded '+filename+'. The image is also included in complete library archives.');
      }catch(error){
        setStatus(error?.message||'The original image could not be exported.');
      }finally{
        setBusy(false);
      }
    };
    const onExport=async()=>{
      if(busy)return;
      setBusy(true);
      setStatus('Preparing and verifying the complete Image Lab library archive…');
      try{
        const archive=await window.CurioidKernel?.exportImageLabArchive?.();
        if(!archive||!(archive.blob instanceof Blob)||!archive.filename)throw new Error('The complete Image Lab archive service is unavailable.');
        if(!await downloadBlob(archive.blob,archive.filename))throw new Error('The browser could not start the library archive download.');
        setStatus('Exported '+archive.assetCount+' original Image Lab image(s), '+(archive.totalBytes/1048576).toFixed(2)+' MiB. SHA-256 manifest verified. Keep this archive outside the browser.');
      }catch(error){
        setStatus(error?.message||'The Image Lab library archive could not be exported.');
      }finally{
        setBusy(false);
      }
    };
    const onImportClick=()=>{
      if(!busy)archiveInput.click();
    };
    const onArchiveFile=async()=>{
      const file=archiveInput.files?.[0];
      archiveInput.value='';
      if(!file||busy)return;
      if(file.size<2||file.size>128*1024*1024){
        setStatus('Choose an Image Lab archive smaller than 128 MiB.');
        return;
      }
      setBusy(true);
      setStatus('Checking Image Lab archive integrity and validating every original image…');
      try{
        const archiveText=await file.text();
        const result=await window.CurioidKernel?.importImageLabArchive?.(archiveText);
        if(!result)throw new Error('The Image Lab archive restore service is unavailable.');
        for(const item of result.items||[]){
          if(!item||!item.id||[...select.options].some(option=>option.value===item.id))continue;
          const option=document.createElement('option');
          option.value=item.id;
          const bytes=Number(item.size)||0;
          const size=bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':Math.max(1,Math.round(bytes/1024))+' KB';
          option.textContent=(item.title||'Untitled image')+' · '+(item.mediaType||'image')+' · '+size;
          select.append(option);
        }
        if(result.items?.length){
          select.value=result.items[0].id;
          select.dispatchEvent(new Event('change',{bubbles:true}));
        }
        setStatus('Restored '+result.importedCount+' Image Lab image(s); skipped '+result.skippedCount+' identical image(s); preserved '+result.renamedCount+' conflicting IDs without overwriting. Archive sources are unchanged.');
      }catch(error){
        setStatus(error?.message||'The Image Lab library archive could not be restored. No partial import was committed.');
      }finally{
        setBusy(false);
      }
    };
    const observer=new MutationObserver(onChange);
    observer.observe(select,{childList:true});
    select.addEventListener('change',onChange);
    button.addEventListener('click',onClick);
    exportButton.addEventListener('click',onExport);
    importButton.addEventListener('click',onImportClick);
    archiveInput.addEventListener('change',onArchiveFile);
    const cleanup=()=>{
      observer.disconnect();
      select.removeEventListener('change',onChange);
      button.removeEventListener('click',onClick);
      exportButton.removeEventListener('click',onExport);
      importButton.removeEventListener('click',onImportClick);
      archiveInput.removeEventListener('change',onArchiveFile);
      button.remove();
      archiveControls.remove();
      note.remove();
    };
    return cleanup;
  }
  function dispose(){
    if(activeCleanup){try{activeCleanup();}catch(_){}activeCleanup=null;}
    activeStudio='';
  }
  Object.assign(window,{
    $, $$, esc, clamp, rand, pick, panel, range, select, action, projectFrame, toast, downloadBlob, saveCanvas,
    observeResize, fitCanvas, siteMotionEnabled, palettes, curioidWorkspaceMarkup, curioidBindWorkspace, curioidClipboard:clipboard,
    readJpegExifOrientation, inspectGifFrameCount, inspectPngAnimation, inspectWebpAnimation,
    inspectImageImportMetadata, formatImageImportNote, createOrientedImageBitmap, decodeLocalImage,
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