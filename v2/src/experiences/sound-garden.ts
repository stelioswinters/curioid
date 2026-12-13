/* CURIOID Sound Garden 2.1: four lazy, abortable instrument modes. */
import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';

type Plant = { x:number; y:number; color:string; phase?:number; petals?:number; size?:number; [key:string]:unknown };
type GardenOutcome =
  | { ok:true; serialized:string; next:Plant[] }
  | { ok:false; reason:'disposed'|'conflict'|'verify-failed'|'lock-unavailable'|'too-large'|'no-change'; current?:string|null };
type Runtime = { dispose():void|Promise<void>; pause?():void; resume?():void; redraw?():void };
type WordPronunciation = { word:string; phones:string[]; ipa:string; ipaDialect:string; syllables:number; stress:string; onset:string; rhymeKey:string };
type SoundGardenWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
  CURIOID_PROJECT_ASSET_BASE_URL?: string;
  CURIOID_WORD_DATA_READY?: Promise<boolean>;
  CURIOID_WORD_INTELLIGENCE?: { lookup(word:string):WordPronunciation|null };
};

const SAVE_KEY='curioid-frequency-garden-v2';
const LOCK_KEY='curioid:frequency-garden:v2';
const MAX_SAVE_CHARS=24000;
const MODES=[
  {id:'frequency-garden',name:'Frequency Garden',symbol:'✺',number:'01 / GROW'},
  {id:'listening-room',name:'The Listening Room',symbol:'◌',number:'02 / LISTEN'},
  {id:'orbit-choir',name:'Orbit Choir',symbol:'◎',number:'03 / HARMONY'},
  {id:'tide-signal',name:'Tide Signal',symbol:'≈',number:'04 / RADIO'}
] as const;
type ModeId=typeof MODES[number]['id'];

const DEFAULT_PLANTS:Plant[]=[
  {x:.22,y:.58,color:'#d6ff69',phase:.2,petals:8,size:1.05},
  {x:.43,y:.34,color:'#baa7ff',phase:1.8,petals:11,size:.82},
  {x:.68,y:.57,color:'#85e6da',phase:3.1,petals:7,size:1.18},
  {x:.84,y:.3,color:'#ff9cba',phase:4.6,petals:9,size:.76}
];

export const SOUND_GARDEN_MANIFEST:ExperienceManifest=Object.freeze({
  id:'frequency-garden',
  title:'Sound Garden',
  summary:'Four locally synthesized instruments: Frequency Garden, The Listening Room, Orbit Choir and Tide Signal.',
  version:'2.1.0',
  coreApiVersion:'2.0',
  category:'listen',
  presentationRole:'standalone',
  entry:'sound-garden',
  routeAliases:[
    'original.html#curioid=frequency-garden',
    'original.html#curioid=listening-room',
    'original.html#curioid=orbit-choir',
    'original.html#curioid=tide-signal'
  ],
  capabilities:['audio','graphics','storage'] as const,
  presentations:['standalone','mobile-compact'] as const,
  storage:{
    owner:'frequency-garden',
    namespace:'frequency-garden/plants',
    schemaVersion:2,
    migrationIds:['frequency-garden-preserve-existing-localstorage-v2']
  },
  nestedModeIds:['listening-room','orbit-choir','tide-signal'] as const
});

function clamp(value:number,min:number,max:number):number{return Math.max(min,Math.min(max,value));}
function randomBetween(min:number,max:number):number{return min+Math.random()*(max-min);}
function choose<T>(values:readonly T[]):T{return values[Math.floor(Math.random()*values.length)]!;}

function validatePlants(value:unknown):Plant[]{
  if(!Array.isArray(value)||value.length>20)throw new Error('The saved garden must contain no more than 20 plants.');
  return value.map((plant,index)=>{
    if(!plant||typeof plant!=='object'||Array.isArray(plant))throw new Error('Plant '+(index+1)+' is not a valid record.');
    const item=plant as Record<string,unknown>;
    if(!Number.isFinite(item.x)||!Number.isFinite(item.y)
      ||(item.x as number)<0||(item.x as number)>1||(item.y as number)<0||(item.y as number)>1
      ||typeof item.color!=='string'||!/^#[0-9a-f]{6}$/i.test(item.color)
      ||(item.phase!==undefined&&!Number.isFinite(item.phase))
      ||(item.petals!==undefined&&(!Number.isInteger(item.petals)||(item.petals as number)<4||(item.petals as number)>16))
      ||(item.size!==undefined&&(!Number.isFinite(item.size)||(item.size as number)<.4||(item.size as number)>1.6))){
      throw new Error('Plant '+(index+1)+' contains values outside the accepted garden limits.');
    }
    // Preserve every legacy extension field so new saves never strip data
    // written by the original Frequency Garden implementation.
    return {...item,x:item.x as number,y:item.y as number,color:item.color} as Plant;
  });
}

/** Preserve the original raw-array save format and the original exclusive Web Lock. */
export async function commitFrequencyGarden(args:{
  locks:LockManager|undefined;
  storage:Storage;
  expectedRaw:string|null;
  createNext:()=>Plant[]|null;
  isActive:()=>boolean;
}):Promise<GardenOutcome>{
  if(!args.locks||typeof args.locks.request!=='function')return{ok:false,reason:'lock-unavailable'};
  return args.locks.request(LOCK_KEY,{mode:'exclusive'},async()=>{
    if(!args.isActive())return{ok:false,reason:'disposed'};
    const current=args.storage.getItem(SAVE_KEY);
    if(current!==args.expectedRaw)return{ok:false,reason:'conflict',current};
    const next=args.createNext();
    if(next===null)return{ok:false,reason:'no-change'};
    const serialized=JSON.stringify(next);
    if(serialized.length>MAX_SAVE_CHARS)return{ok:false,reason:'too-large'};
    args.storage.setItem(SAVE_KEY,serialized);
    const verified=args.storage.getItem(SAVE_KEY);
    if(verified!==serialized)return{ok:false,reason:'verify-failed',current:verified};
    return{ok:true,serialized,next};
  });
}

function downloadText(text:string,filename:string,type='application/json'):void{
  const blob=new Blob([text],{type});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download=filename;anchor.rel='noopener';
  document.body.append(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function downloadCanvas(canvas:HTMLCanvasElement,filename:string):void{
  canvas.toBlob(blob=>{
    if(!blob)return;
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement('a');
    anchor.href=url;anchor.download=filename;anchor.rel='noopener';
    document.body.append(anchor);anchor.click();anchor.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1200);
  },'image/png');
}
function audioConstructor():typeof AudioContext|undefined{
  const audioWindow=window as SoundGardenWindow;
  return window.AudioContext??audioWindow.webkitAudioContext;
}

export function createSoundGardenModule():ExperienceModule{
  return{
    async mount(context:ExperienceContext){
      const root=context.root;
      const tabs=root.querySelector<HTMLElement>('[data-sg-tabs]');
      const panel=root.querySelector<HTMLElement>('[data-sg-panel]');
      const appStatus=root.querySelector<HTMLElement>('[data-sg-app-status]');
      if(!tabs||!panel||!appStatus)throw new Error('Sound Garden is missing its instrument navigation or workspace panel.');

      let disposed=false;
      let paused=false;
      let activeRuntime:Runtime|null=null;
      let activeAudio:AudioContext|null=null;
      let modeAbort:AbortController|null=null;
      const lifetime=new AbortController();
      const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
      const knownModes=new Set<string>(MODES.map(mode=>mode.id));
      const requested=new URL(window.location.href).searchParams.get('mode')||root.dataset.defaultMode||'frequency-garden';

      const setAppStatus=(message:string,tone:'normal'|'good'|'warning'='normal')=>{
        appStatus.textContent=message;appStatus.dataset.tone=tone;
      };
      const closeAudio=async()=>{
        const previous=activeAudio;activeAudio=null;
        if(previous&&previous.state!=='closed'){
          try{await previous.close();}catch{/* Audio resources are already being released. */}
        }
      };
      const makeAudio=async(signal?:AbortSignal):Promise<AudioContext|null>=>{
        const AudioContextClass=audioConstructor();
        if(!AudioContextClass)return null;
        const audio=new AudioContextClass();activeAudio=audio;
        try{await audio.resume();}catch{/* Explicit controls remain available if resume is denied. */}
        if(disposed||paused||signal?.aborted||audio.state==='closed'){
          try{await audio.close();}catch{/* Closed during lifecycle transition. */}
          if(activeAudio===audio)activeAudio=null;
          return null;
        }
        return audio;
      };

      const makeRenderer=(canvas:HTMLCanvasElement,paint:(ctx:CanvasRenderingContext2D,w:number,h:number,time:number,delta:number)=>void)=>{
        const ctx=canvas.getContext('2d',{alpha:false});
        if(!ctx)throw new Error('This browser could not create a 2D canvas for Sound Garden.');
        let frame=0,last=0,width=0,height=0,running=false;
        let observer:ResizeObserver|null=null;
        const resizeAbort=new AbortController();
        const drawNow=()=>{
          if(disposed||!width||!height)return;
          paint(ctx,width,height,performance.now()/1000,0);
        };
        const resize=()=>{
          const rect=canvas.getBoundingClientRect();
          if(rect.width<=0||rect.height<=0)return;
          width=rect.width;height=rect.height;
          const deviceMemory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
          const lowPower=window.matchMedia('(pointer: coarse)').matches
            ||(typeof deviceMemory==='number'&&deviceMemory<=4);
          const dpr=Math.min(lowPower?1.35:1.8,window.devicePixelRatio||1);
          canvas.width=Math.max(1,Math.round(width*dpr));
          canvas.height=Math.max(1,Math.round(height*dpr));
          ctx.setTransform(dpr,0,0,dpr,0,0);drawNow();
        };
        const loop=(now:number)=>{
          if(!running||disposed)return;
          const interval=reducedMotion.matches?1000/15:1000/30;
          if(!last||now-last>=interval){
            const delta=last?Math.min(.08,(now-last)/1000):0;
            last=now;paint(ctx,width,height,now/1000,delta);
          }
          frame=window.requestAnimationFrame(loop);
        };
        observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(resize);
        observer?.observe(canvas);
        window.addEventListener('resize',resize,{signal:resizeAbort.signal});
        resize();
        const resume=()=>{
          if(running||disposed)return;
          running=true;last=0;frame=window.requestAnimationFrame(loop);
        };
        const stop=()=>{
          running=false;
          if(frame)window.cancelAnimationFrame(frame);
          frame=0;
        };
        resume();
        return{pause:stop,resume,redraw:drawNow,dispose:()=>{
          stop();observer?.disconnect();observer=null;resizeAbort.abort();
        }};
      };

      const stopCurrentMode=async()=>{
        const previous=activeRuntime;activeRuntime=null;
        try{await previous?.dispose();}catch{/* Continue releasing the shared audio context. */}
        modeAbort?.abort();modeAbort=null;
        await closeAudio();
      };
      const setModeAddress=(modeId:ModeId)=>{
        const url=new URL(window.location.href);
        if(modeId==='frequency-garden')url.searchParams.delete('mode');
        else url.searchParams.set('mode',modeId);
        window.history.replaceState(null,'',url.pathname+url.search+url.hash);
      };
      const renderTabs=(selected:ModeId)=>{
        tabs.replaceChildren();
        MODES.forEach((mode,index)=>{
          const button=document.createElement('button');
          button.type='button';button.id='sg-tab-'+mode.id;
          button.dataset.sgMode=mode.id;button.setAttribute('role','tab');
          button.setAttribute('aria-controls','sg-mode-panel');
          button.setAttribute('aria-selected',String(mode.id===selected));
          button.tabIndex=mode.id===selected?0:-1;
          const symbol=document.createElement('span');
          symbol.className='sg-tab-symbol';symbol.setAttribute('aria-hidden','true');symbol.textContent=mode.symbol;
          const copy=document.createElement('span');copy.className='sg-tab-copy';
          const eyebrow=document.createElement('small');eyebrow.textContent=mode.number;
          const label=document.createElement('strong');label.textContent=mode.name;
          copy.append(eyebrow,label);button.append(symbol,copy);
          button.addEventListener('click',()=>{void switchMode(mode.id);},{signal:lifetime.signal});
          button.addEventListener('keydown',event=>{
            let next=index;
            if(event.key==='ArrowRight'||event.key==='ArrowDown')next=(index+1)%MODES.length;
            else if(event.key==='ArrowLeft'||event.key==='ArrowUp')next=(index-1+MODES.length)%MODES.length;
            else if(event.key==='Home')next=0;
            else if(event.key==='End')next=MODES.length-1;
            else return;
            event.preventDefault();
            const nextMode=MODES[next]!;
            tabs.querySelector<HTMLButtonElement>('[data-sg-mode="'+nextMode.id+'"]')?.focus();
            void switchMode(nextMode.id);
          },{signal:lifetime.signal});
          tabs.append(button);
        });
      };
      const setHeading=(mode:typeof MODES[number],description:string)=>{
        panel.setAttribute('aria-labelledby','sg-tab-'+mode.id);
        const heading=document.createElement('div');heading.className='sg-mode-heading';
        const copy=document.createElement('div');
        const eyebrow=document.createElement('p');eyebrow.textContent=mode.number+' / SOUND GARDEN';
        const title=document.createElement('h2');title.textContent=mode.name;
        const detail=document.createElement('span');detail.textContent=description;
        copy.append(eyebrow,title,detail);
        const badge=document.createElement('span');badge.className='sg-local-pill';badge.textContent='LOCAL AUDIO / NO INPUT';
        heading.append(copy,badge);panel.replaceChildren(heading);
      };

      const mountFrequencyGarden=():Runtime=>{
        const mode=MODES[0];
        setHeading(mode,'Plant tones, shape a small living instrument and let a phrase become a pattern of blooms.');
        panel.insertAdjacentHTML('beforeend',
          '<div class="sg-instrument-grid">'+
          '<section class="sg-visual-card"><div class="sg-visual-head"><span>THE LIVING SIGNAL</span><span data-garden-plant-count>0 PLANTS</span></div>'+
          '<canvas class="sg-canvas sg-garden-canvas" tabindex="0" role="application" aria-label="Interactive Frequency Garden. Click or tap to grow a bloom. Press Enter or Space to grow one at the centre." aria-describedby="sg-garden-help"></canvas>'+
          '<p class="sg-helper" id="sg-garden-help">Tap the soil to grow a bloom. Touch a bloom to hear its note. Keyboard users can focus the garden and press Enter or Space.</p></section>'+
          '<aside class="sg-control-card"><p class="sg-control-eyebrow">GARDEN SETTINGS</p>'+
          '<label class="sg-field">Resonance <output data-value="resonance">55%</output><input data-control="resonance" type="range" min="0" max="100" step="1" value="55"></label>'+
          '<label class="sg-field">Waveform <select data-control="garden-wave"><option value="sine">Sine / soft</option><option value="triangle">Triangle / warm</option><option value="sawtooth">Saw / bright</option><option value="square">Square / hollow</option></select></label>'+
          '<div class="sg-control-actions"><button type="button" class="sg-button sg-button-primary" data-action="plant-tone">＋ Plant a tone</button><button type="button" class="sg-button" data-action="clear-garden">Clear garden</button><button type="button" class="sg-button" data-action="garden-image">Export garden image</button><button type="button" class="sg-button" data-action="garden-json">Save garden data backup</button></div>'+
          '<div class="sg-phrase-tool"><label for="sg-garden-phrase">Grow blooms from a phrase</label><input id="sg-garden-phrase" data-garden-phrase maxlength="160" autocomplete="off" spellcheck="false" placeholder="the quiet garden"><button type="button" class="sg-button" data-action="garden-phrase">✿ Grow phrase</button><p class="sg-small" data-garden-phrase-status role="status" aria-live="polite">The shared on-device English pronunciation lexicon shapes petals and placement. No sound plays until you touch a bloom.</p></div>'+
          '<p class="sg-storage-status" data-garden-storage-status role="status" aria-live="polite">Garden changes are saved in this browser.</p>'+
          '<button type="button" class="sg-button sg-button-warning" data-action="garden-replace" hidden>Replace damaged garden after export</button></aside></div>'
        );

        const canvas=panel.querySelector<HTMLCanvasElement>('.sg-garden-canvas')!;
        const storageStatus=panel.querySelector<HTMLElement>('[data-garden-storage-status]')!;
        const recoveryButton=panel.querySelector<HTMLButtonElement>('[data-action="garden-replace"]')!;
        const exportButton=panel.querySelector<HTMLButtonElement>('[data-action="garden-json"]')!;
        const phraseInput=panel.querySelector<HTMLInputElement>('[data-garden-phrase]')!;
        const phraseButton=panel.querySelector<HTMLButtonElement>('[data-action="garden-phrase"]')!;
        const phraseStatus=panel.querySelector<HTMLElement>('[data-garden-phrase-status]')!;
        const abort=new AbortController();modeAbort=abort;
        const signal=abort.signal;
        let plants:Plant[]=[];
        let raw:string|null=null;
        let storageReadable=false;
        let readOnly=false;
        let recoveryRaw:string|null=null;
        let recoveryAllowed=false;
        let recoveryExported=false;
        let queue=Promise.resolve();
        let gardenAudio:AudioContext|null=null;
        let gardenMaster:GainNode|null=null;
        let phraseRevision=0;
        let phraseBusy=false;
        const locks=(navigator as Navigator & {locks?:LockManager}).locks;

        const setStatus=(message:string,tone:'normal'|'good'|'warning'='normal')=>{
          storageStatus.textContent=message;storageStatus.dataset.tone=tone;
        };
        const updateCount=()=>{
          panel.querySelector<HTMLElement>('[data-garden-plant-count]')!.textContent=plants.length+' PLANTS';
        };
        try{
          raw=localStorage.getItem(SAVE_KEY);storageReadable=true;
          if(raw===null)plants=DEFAULT_PLANTS.map(item=>({...item}));
          else{
            if(raw.length>MAX_SAVE_CHARS)throw new Error('The saved garden exceeds the 24 KB safety limit.');
            plants=validatePlants(JSON.parse(raw));
          }
        }catch(error){
          readOnly=true;recoveryRaw=typeof raw==='string'?raw:null;
          recoveryAllowed=storageReadable&&recoveryRaw!==null;plants=[];
          setStatus('GARDEN READ-ONLY / '+String(error instanceof Error?error.message:error).slice(0,140)+' Original data has not been changed.','warning');
          exportButton.disabled=!storageReadable||recoveryRaw===null;
        }
        if(!storageReadable){
          readOnly=true;setStatus('GARDEN UNAVAILABLE / Browser storage could not be read. Restore storage access before editing or recovery.','warning');
          exportButton.disabled=true;
        }
        const markConflict=(current:string|null)=>{
          readOnly=true;recoveryRaw=typeof current==='string'?current:null;
          recoveryAllowed=false;recoveryExported=false;
          exportButton.disabled=recoveryRaw===null;recoveryButton.hidden=true;
          setStatus('GARDEN CONFLICT / Another tab changed this garden. Its newer value was left untouched. Export the current data and reload before editing.','warning');
        };

        const savePlants=(makeNext:(current:Plant[])=>Plant[]|null,afterSave?:(saved:Plant[])=>void)=>{
          const task=queue.then(async()=>{
            if(disposed||signal.aborted)return false;
            if(readOnly||!storageReadable){
              setStatus('GARDEN LOCKED / Export the original data before replacing it.','warning');return false;
            }
            let next:Plant[]|null=null;
            let serialized:string|null=null;
            try{
              const result=await commitFrequencyGarden({
                locks,storage:localStorage,expectedRaw:raw,
                createNext:()=>{
                  next=makeNext(plants.map(item=>({...item})));
                  serialized=next===null?null:JSON.stringify(next);
                  return next;
                },
                isActive:()=>!disposed&&!signal.aborted
              });
              if(!result.ok&&result.reason==='disposed')return false;
              if(result.ok){
                raw=result.serialized;plants=result.next;updateCount();
                setStatus('GARDEN SAVED / The current plants are stored in this browser.','good');
                renderer.redraw();afterSave?.(plants);return true;
              }
              if(result.reason==='conflict')markConflict(result.current??null);
              else if(result.reason==='verify-failed'){
                markConflict(result.current??null);
                setStatus('GARDEN CONFLICT / The replacement could not be verified against the latest stored value. Editing is paused to protect the current data.','warning');
              }else if(result.reason==='lock-unavailable'){
                setStatus('GARDEN NOT SAVED / This browser does not support safe cross-tab saving (Web Locks). No changes were made.','warning');
              }else if(result.reason==='too-large'){
                setStatus('GARDEN NOT SAVED / The garden data exceeds the 24 KB safety limit.','warning');
              }
              return false;
            }catch(error){
              let current:string|null;
              try{current=localStorage.getItem(SAVE_KEY);}
              catch{
                readOnly=true;recoveryRaw=raw;exportButton.disabled=recoveryRaw===null;
                setStatus('GARDEN RECOVERY REQUIRED / Storage could not be inspected. No rollback was attempted.','warning');
                return false;
              }
              if(serialized!==null&&current===serialized&&next!==null){
                raw=serialized;plants=next;updateCount();
                setStatus('GARDEN SAVED / The write was present on verification retry.','good');
                renderer.redraw();afterSave?.(plants);return true;
              }
              if(current!==raw)markConflict(current);
              else setStatus('GARDEN NOT SAVED / '+String(error instanceof Error?error.message:error).slice(0,140)+' The previous saved plants remain intact.','warning');
              return false;
            }
          });
          queue=task.then(()=>undefined,()=>undefined);
          return task;
        };

        const exportGarden=async()=>{
          await queue;
          if(disposed||signal.aborted)return;
          if(!storageReadable){setStatus('RECOVERY EXPORT UNAVAILABLE / Browser storage could not be read.','warning');return;}
          const payload=readOnly&&typeof recoveryRaw==='string'?recoveryRaw:JSON.stringify(plants,null,2);
          const filename=recoveryAllowed?'frequency-garden-raw-recovery.json':readOnly?'frequency-garden-conflict-copy.json':'frequency-garden.json';
          downloadText(payload,filename);
          recoveryExported=true;
          setStatus(recoveryAllowed?'RAW RECOVERY COPY DOWNLOADED / You may now choose to replace the damaged garden.':readOnly?'CONFLICT COPY DOWNLOADED / Reload before editing.':'GARDEN DATA BACKUP DOWNLOADED.','good');
          if(recoveryAllowed)recoveryButton.hidden=false;
        };
        const restoreGarden=async()=>{
          if(disposed||!readOnly||!recoveryAllowed||!recoveryExported||typeof recoveryRaw!=='string')return;
          const previous=recoveryRaw;
          try{
            const result=await commitFrequencyGarden({
              locks,storage:localStorage,expectedRaw:previous,
              createNext:()=>DEFAULT_PLANTS.map(item=>({...item})),
              isActive:()=>!disposed&&!signal.aborted
            });
            if(!result.ok&&result.reason==='disposed')return;
            if(result.ok){
              raw=result.serialized;plants=result.next;readOnly=false;
              recoveryRaw=null;recoveryAllowed=false;recoveryExported=false;storageReadable=true;
              exportButton.disabled=false;recoveryButton.hidden=true;updateCount();
              setStatus('GARDEN RESTORED / Default plants replaced the damaged data in one verified write.','good');
              renderer.redraw();return;
            }
            if(result.reason==='conflict')markConflict(result.current??null);
            else if(result.reason==='lock-unavailable')setStatus('GARDEN RESET BLOCKED / This browser does not support safe cross-tab recovery. The original data remains unchanged.','warning');
            else setStatus('GARDEN RESET FAILED / The original stored value was not deliberately removed first.','warning');
          }catch(error){
            let current:string|null;
            try{current=localStorage.getItem(SAVE_KEY);}catch{
              setStatus('GARDEN RECOVERY FAILED / Current storage could not be inspected. Preserve the exported copy.','warning');return;
            }
            if(current!==previous)markConflict(current);
            else setStatus('GARDEN RESET CANCELLED / '+String(error instanceof Error?error.message:error).slice(0,120),'warning');
          }
        };

        const spriteCache=new Map<string,{canvas:HTMLCanvasElement;pad:number}>();
        const getBloomSprite=(plant:Plant)=>{
          const size=plant.size??1,petals=plant.petals??8;
          const key=plant.color+'|'+size+'|'+petals;
          const cached=spriteCache.get(key);if(cached)return cached;
          const pad=Math.ceil(25*size+4);
          const surface=document.createElement('canvas');surface.width=surface.height=pad*2;
          const art=surface.getContext('2d');if(!art)return null;
          art.translate(pad,pad);
          for(let index=0;index<petals;index++){
            art.save();art.rotate(index/petals*Math.PI*2);art.beginPath();
            art.ellipse(0,-12*size,4.6*size,11*size,0,0,Math.PI*2);
            art.fillStyle=plant.color;art.globalAlpha=.84;art.fill();
            art.strokeStyle='#fff7';art.lineWidth=.65;art.stroke();art.restore();
          }
          art.globalAlpha=1;
          const core=art.createRadialGradient(-2,-3,1,0,0,6*size);
          core.addColorStop(0,'#fff');core.addColorStop(.25,'#f0d7a8');core.addColorStop(1,'#c28e55');
          art.fillStyle=core;art.beginPath();art.arc(0,0,5.5*size,0,Math.PI*2);art.fill();
          const item={canvas:surface,pad};
          if(spriteCache.size>=64)spriteCache.clear();
          spriteCache.set(key,item);return item;
        };

        const renderer=makeRenderer(canvas,(ctx,width,height,time)=>{
          ctx.fillStyle='#101a1a';ctx.fillRect(0,0,width,height);
          const cx=width/2,cy=height/2;
          for(let index=0;index<9;index++){
            const pulse=reducedMotion.matches?0:Math.sin(time*.48+index*.31)*3;
            ctx.strokeStyle='rgba(133,230,218,'+(.045+index*.004)+')';ctx.lineWidth=1;
            ctx.beginPath();ctx.ellipse(cx,cy,28+index*34+pulse,17+index*20+pulse*.6,0,0,Math.PI*2);ctx.stroke();
          }
          plants.forEach(plant=>{
            const phase=plant.phase||0,size=plant.size??1;
            const sway=reducedMotion.matches?0:Math.sin(time*.8+phase)*.13;
            const pulse=reducedMotion.matches?1:1+Math.sin(time*2.1+phase)*.18;
            ctx.save();ctx.translate(plant.x*width,plant.y*height);ctx.rotate(sway);
            const stem=42*size*pulse;
            ctx.strokeStyle=plant.color+'bb';ctx.lineWidth=2.2;
            ctx.beginPath();ctx.moveTo(0,8);ctx.bezierCurveTo(-7,-stem*.35,8,-stem*.7,0,-stem);ctx.stroke();
            ctx.beginPath();ctx.ellipse(-8,-stem*.48,9,4,-.45,0,Math.PI*2);ctx.ellipse(8,-stem*.68,8,3,.45,0,Math.PI*2);
            ctx.fillStyle=plant.color+'99';ctx.fill();
            ctx.beginPath();ctx.ellipse(0,-stem,13*size,13*size,0,0,Math.PI*2);ctx.fillStyle=plant.color+'22';ctx.fill();ctx.strokeStyle=plant.color+'88';ctx.stroke();
            ctx.translate(0,-stem);
            const sprite=getBloomSprite(plant);
            if(sprite){ctx.save();ctx.rotate(reducedMotion.matches?phase*.12:time*.18+phase*.12);ctx.drawImage(sprite.canvas,-sprite.pad,-sprite.pad);ctx.restore();}
            for(let dot=0;dot<5;dot++){
              const angle=(reducedMotion.matches?0:time*.35)+dot*1.256+phase;
              ctx.fillStyle=plant.color;ctx.globalAlpha=.55;ctx.beginPath();
              ctx.arc(Math.cos(angle)*19*size,Math.sin(angle)*19*size,1.5,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
            }
            ctx.restore();
          });
          if(!plants.length){
            ctx.fillStyle='#93aaa5';ctx.font='12px ui-monospace, monospace';ctx.textAlign='center';
            ctx.fillText('A QUIET PATCH / PLANT A FIRST TONE',width/2,height/2);ctx.textAlign='left';
          }
        });
        updateCount();

        const playTone=async(plant:Plant)=>{
          if(disposed||paused||signal.aborted)return;
          if(!gardenAudio){
            gardenAudio=await makeAudio(abort.signal);if(!gardenAudio)return;
            gardenMaster=gardenAudio.createGain();gardenMaster.gain.value=.3;gardenMaster.connect(gardenAudio.destination);
          }
          const audio=gardenAudio;
          const oscillator=audio.createOscillator(),gain=audio.createGain(),filter=audio.createBiquadFilter();
          oscillator.type=(panel.querySelector<HTMLSelectElement>('[data-control="garden-wave"]')?.value||'sine') as OscillatorType;
          oscillator.frequency.value=110+Math.pow(2,plant.x*4)*55+plant.y*500;
          filter.type='lowpass';filter.frequency.value=500+Number(panel.querySelector<HTMLInputElement>('[data-control="resonance"]')?.value||55)*55;
          gain.gain.setValueAtTime(.0001,audio.currentTime);
          gain.gain.exponentialRampToValueAtTime(.22,audio.currentTime+.025);
          gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.65);
          oscillator.connect(filter);filter.connect(gain);gain.connect(gardenMaster!);
          oscillator.addEventListener('ended',()=>{
            try{oscillator.disconnect();}catch{}
            try{filter.disconnect();}catch{}
            try{gain.disconnect();}catch{}
          },{once:true});
          oscillator.start();oscillator.stop(audio.currentTime+.7);
        };
        const addPlant=(x:number,y:number)=>{
          if(plants.length>=20){setStatus('GARDEN FULL / Clear a few blooms to make room.','warning');return;}
          void savePlants(current=>{
            if(current.length>=20)return null;
            return [...current,{x:clamp(x,.05,.95),y:clamp(y,.12,.85),color:choose(['#d6ff69','#85e6da','#baa7ff','#ff9cba']),phase:randomBetween(0,6)}];
          },saved=>{const last=saved[saved.length-1];if(last)void playTone(last);});
        };

        const ensureLexicon=async()=>{
          const lexWindow=window as SoundGardenWindow;
          if(lexWindow.CURIOID_WORD_INTELLIGENCE?.lookup)return lexWindow.CURIOID_WORD_INTELLIGENCE;
          lexWindow.CURIOID_PROJECT_ASSET_BASE_URL=new URL('/curioid/generated/',window.location.href).href;
          let script=document.querySelector<HTMLScriptElement>('script[data-curioid-sound-garden-lexicon]');
          if(!script){
            script=document.createElement('script');
            script.src='/curioid/generated/audio/vocal-lexicon.js';
            script.async=true;script.dataset.curioidSoundGardenLexicon='true';
            script.addEventListener('load',()=>{script!.dataset.loaded='true';},{once:true});
            script.addEventListener('error',()=>{script?.remove();},{once:true});
            document.head.append(script);
          }
          if(!lexWindow.CURIOID_WORD_DATA_READY&&script.dataset.loaded!=='true'){
            await new Promise<void>((resolve,reject)=>{
              const onAbort=()=>reject(new Error('The garden closed before the word index finished loading.'));
              const onLoad=()=>{signal.removeEventListener('abort',onAbort);resolve();};
              const onError=()=>{signal.removeEventListener('abort',onAbort);reject(new Error('The local pronunciation index could not be loaded.'));};
              signal.addEventListener('abort',onAbort,{once:true});
              script!.addEventListener('load',onLoad,{once:true,signal});
              script!.addEventListener('error',onError,{once:true,signal});
            });
          }
          if(disposed||signal.aborted)throw new Error('The garden closed before the word index finished loading.');
          if(lexWindow.CURIOID_WORD_DATA_READY)await lexWindow.CURIOID_WORD_DATA_READY;
          const index=lexWindow.CURIOID_WORD_INTELLIGENCE;
          if(!index?.lookup)throw new Error('The shared local pronunciation index is unavailable.');
          return index;
        };
        const growPhrase=async()=>{
          const phrase=phraseInput.value.trim().slice(0,160);
          if(!phrase||phraseBusy){
            if(!phrase)phraseStatus.textContent='Enter a short phrase first.';
            return;
          }
          const tokens=(phrase.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g)||[]).slice(0,12);
          if(!tokens.length){phraseStatus.textContent='Use a phrase containing English letters.';return;}
          if(plants.length>=20){phraseStatus.textContent='The garden is full. Clear a few blooms before growing a phrase.';return;}
          const revision=++phraseRevision;
          phraseBusy=true;phraseButton.disabled=true;phraseInput.disabled=true;phraseButton.setAttribute('aria-busy','true');
          phraseStatus.textContent='Opening the shared on-device pronunciation index...';
          try{
            const lexicon=await ensureLexicon();
            if(disposed||signal.aborted||revision!==phraseRevision)return;
            const words=[...new Set(tokens)].map(word=>lexicon.lookup(word)).filter((item):item is WordPronunciation=>item!==null&&item.syllables>0);
            if(!words.length){phraseStatus.textContent='No words in that phrase matched the local pronunciation register.';return;}
            const chosen=words.slice(0,Math.max(0,20-plants.length));
            if(!chosen.length){phraseStatus.textContent='The garden is full. Clear a few blooms before growing a phrase.';return;}
            const palette=['#d6ff69','#85e6da','#baa7ff','#ff9cba','#ffc56b','#91b8ff'];
            const hashWord=(value:string)=>{
              let hash=2166136261;
              for(let index=0;index<value.length;index++){hash^=value.charCodeAt(index);hash=Math.imul(hash,16777619);}
              return hash>>>0;
            };
            let added=0;
            const saved=await savePlants(current=>{
              const selected=chosen.slice(0,Math.max(0,20-current.length));added=selected.length;
              if(!added)return null;
              const additions=selected.map((item,index)=>{
                const hash=hashWord(item.word),syllables=clamp(item.syllables,1,8);
                const primary=item.stress.indexOf('/'),secondary=item.stress.indexOf('\\');
                const stressLift=primary>=0?.07:secondary>=0?.035:0;
                const x=selected.length===1?.5:.12+(index/(selected.length-1))*.76;
                const jitter=((hash%1000)/1000-.5)*.045;
                return{
                  x,y:clamp(.69-syllables*.045-stressLift+jitter,.19,.78),
                  color:palette[hash%palette.length]!,phase:(hash%6283)/1000,
                  petals:clamp(4+syllables*2,4,16),size:clamp(.55+syllables*.1,.4,1.6)
                };
              });
              return[...current,...additions];
            });
            if(disposed||signal.aborted||revision!==phraseRevision)return;
            phraseStatus.textContent=saved?added+' blooms grown from '+added+' known words. Touch a bloom whenever you want to hear it.':'The phrase could not be saved. Existing garden data was left unchanged.';
          }catch(error){
            if(!disposed&&!signal.aborted&&revision===phraseRevision)phraseStatus.textContent='The local word resource could not be used: '+String(error instanceof Error?error.message:error).slice(0,100);
          }finally{
            if(!disposed&&!signal.aborted&&revision===phraseRevision){
              phraseBusy=false;phraseButton.disabled=false;phraseInput.disabled=false;phraseButton.removeAttribute('aria-busy');
            }
          }
        };

        canvas.addEventListener('pointerdown',event=>{
          const rect=canvas.getBoundingClientRect();
          if(rect.width<=0||rect.height<=0)return;
          const x=(event.clientX-rect.left)/rect.width;
          const y=(event.clientY-rect.top)/rect.height;
          const touched=plants.find(plant=>{
            const size=plant.size??1;
            const bloomX=plant.x*rect.width;
            const bloomY=plant.y*rect.height-42*size;
            const radius=Math.max(23,18*size);
            return Math.hypot(event.clientX-rect.left-bloomX,event.clientY-rect.top-bloomY)<=radius;
          });
          if(touched)void playTone(touched);
          else addPlant(x,y);
        },{signal});
        canvas.addEventListener('keydown',event=>{
          if(event.key!=='Enter'&&event.key!==' ')return;
          event.preventDefault();addPlant(.5,.52);
        },{signal});
        panel.querySelector<HTMLButtonElement>('[data-action="plant-tone"]')!.addEventListener('click',()=>addPlant(randomBetween(.12,.88),randomBetween(.2,.8)),{signal});
        panel.querySelector<HTMLButtonElement>('[data-action="clear-garden"]')!.addEventListener('click',()=>{
          if(window.confirm('Clear every bloom from this saved garden?'))void savePlants(()=>[]);
        },{signal});
        panel.querySelector<HTMLButtonElement>('[data-action="garden-image"]')!.addEventListener('click',()=>downloadCanvas(canvas,'frequency-garden.png'),{signal});
        exportButton.addEventListener('click',()=>{void exportGarden();},{signal});
        recoveryButton.addEventListener('click',()=>{
          if(window.confirm('The original raw garden data has been exported. Replace it with four default plants?'))void restoreGarden();
        },{signal});
        phraseButton.addEventListener('click',()=>{void growPhrase();},{signal});
        phraseInput.addEventListener('input',()=>{
          phraseRevision++;
          if(!phraseBusy)phraseStatus.textContent='The shared on-device English pronunciation lexicon shapes petals and placement. No sound plays until you touch a bloom.';
        },{signal});
        panel.querySelector<HTMLInputElement>('[data-control="resonance"]')!.addEventListener('input',event=>{
          const value=Number((event.currentTarget as HTMLInputElement).value);
          panel.querySelector<HTMLOutputElement>('[data-value="resonance"]')!.value=value+'%';
        },{signal});
        return{
          pause:renderer.pause,resume:renderer.resume,
          dispose:()=>{
            phraseRevision++;abort.abort();renderer.dispose();
            if(gardenAudio){const previous=gardenAudio;gardenAudio=null;gardenMaster=null;void previous.close().catch(()=>{});if(activeAudio===previous)activeAudio=null;}
          },
          redraw:renderer.redraw
        };
      };

      const mountListeningRoom=():Runtime=>{
        const mode=MODES[1];
        setHeading(mode,'A generated tone becomes a moving signal. Shape its voice, change its pitch and choose how the room responds.');
        panel.insertAdjacentHTML('beforeend',
          '<div class="sg-instrument-grid"><section class="sg-visual-card">'+
          '<div class="sg-visual-head"><span data-listening-signal>SIGNAL RESTING</span><span data-listening-level>LEVEL 0%</span></div>'+
          '<canvas class="sg-canvas sg-listening-canvas" aria-label="Audio-reactive synthetic signal visualizer"></canvas>'+
          '<p class="sg-helper">The oscillator is synthesized in this browser. No microphone or external input is requested.</p></section>'+
          '<aside class="sg-control-card"><p class="sg-control-eyebrow">SIGNAL DESIGN</p>'+
          '<label class="sg-field">Tone shape <select data-control="listening-tone"><option value="sine">Soft sine</option><option value="triangle">Glass triangle</option><option value="sawtooth">Warm reed</option><option value="square">Digital pulse</option></select></label>'+
          '<label class="sg-field">Pitch <output data-value="listening-pitch">220 Hz</output><input data-control="listening-pitch" type="range" min="80" max="880" value="220"></label>'+
          '<label class="sg-field">Output level <output data-value="listening-volume">10%</output><input data-control="listening-volume" type="range" min="0" max="30" value="10"></label>'+
          '<label class="sg-field">Visual form <select data-control="listening-form"><option value="ribbon">Signal ribbon</option><option value="radial">Radial field</option><option value="bars">Frequency bars</option><option value="rings">Concentric rings</option></select></label>'+
          '<label class="sg-field">Sensitivity <output data-value="listening-sensitivity">55%</output><input data-control="listening-sensitivity" type="range" min="1" max="100" value="55"></label>'+
          '<label class="sg-field">Smoothing <output data-value="listening-smoothing">72%</output><input data-control="listening-smoothing" type="range" min="0" max="100" value="72"></label>'+
          '<div class="sg-control-actions"><button type="button" class="sg-button sg-button-primary" data-action="listening-start">▶ Start sound</button><button type="button" class="sg-button" data-action="listening-stop">■ Stop</button><button type="button" class="sg-button" data-action="listening-new">New signal</button></div>'+
          '<p class="sg-storage-status" data-listening-status role="status" aria-live="polite">Ready. Start sound to hear a quiet synthetic tone.</p><p class="sg-small" data-listening-readout>220 Hz / SINE / SIGNAL RESTING</p></aside></div>'
        );
        const canvas=panel.querySelector<HTMLCanvasElement>('.sg-listening-canvas')!;
        const status=panel.querySelector<HTMLElement>('[data-listening-status]')!;
        const signalLabel=panel.querySelector<HTMLElement>('[data-listening-signal]')!;
        const levelLabel=panel.querySelector<HTMLElement>('[data-listening-level]')!;
        const readout=panel.querySelector<HTMLElement>('[data-listening-readout]')!;
        const abort=new AbortController();modeAbort=abort;
        const controls=['listening-tone','listening-pitch','listening-volume','listening-form','listening-sensitivity','listening-smoothing'];
        const get=(id:string)=>panel.querySelector<HTMLInputElement|HTMLSelectElement>('[data-control="'+id+'"]')!;
        const val=(id:string)=>get(id).value;
        const pitch=()=>clamp(Number(val('listening-pitch')),80,880);
        const volume=()=>clamp(Number(val('listening-volume')),0,30)/100;
        const smooth=()=>clamp(Number(val('listening-smoothing')),0,100)/100;
        let audio:AudioContext|null=null,oscillator:OscillatorNode|null=null,filter:BiquadFilterNode|null=null;
        let analyser:AnalyserNode|null=null,output:GainNode|null=null,active=false,level=0;
        let wave=new Uint8Array(512),spectrum=new Uint8Array(256);
        const updateLabels=()=>{
          (panel.querySelector<HTMLOutputElement>('[data-value="listening-pitch"]')!).value=pitch()+' Hz';
          (panel.querySelector<HTMLOutputElement>('[data-value="listening-volume"]')!).value=Math.round(volume()*100)+'%';
          (panel.querySelector<HTMLOutputElement>('[data-value="listening-sensitivity"]')!).value=val('listening-sensitivity')+'%';
          (panel.querySelector<HTMLOutputElement>('[data-value="listening-smoothing"]')!).value=val('listening-smoothing')+'%';
          readout.textContent=pitch()+' Hz / '+val('listening-tone').toUpperCase()+' / '+(active?'SIGNAL ACTIVE':'SIGNAL RESTING');
        };
        const updateAudio=()=>{
          if(!audio)return;
          if(oscillator){oscillator.type=val('listening-tone') as OscillatorType;oscillator.frequency.setTargetAtTime(pitch(),audio.currentTime,.06);}
          if(filter)filter.frequency.setTargetAtTime(clamp(pitch()*8,900,6200),audio.currentTime,.1);
          if(analyser)analyser.smoothingTimeConstant=smooth();
          if(output)output.gain.setTargetAtTime(active?volume()*.18:0,audio.currentTime,.08);
        };
        const stop=()=>{
          active=false;
          if(audio&&output)output.gain.setTargetAtTime(0,audio.currentTime,.04);
          const previous=oscillator;oscillator=null;
          if(previous){try{previous.stop();}catch{/* Already stopped. */}try{previous.disconnect();}catch{/* Already disconnected. */}}
          const previousAudio=audio;audio=null;filter=null;analyser=null;output=null;
          if(previousAudio){void previousAudio.close().catch(()=>{});if(activeAudio===previousAudio)activeAudio=null;}
          signalLabel.textContent='SIGNAL RESTING';
          status.textContent='Signal stopped. The visualizer is resting.';
          updateLabels();renderer.redraw();
        };
        const renderer=makeRenderer(canvas,(ctx,width,height,time)=>{
          ctx.fillStyle='#11151b';ctx.fillRect(0,0,width,height);
          const form=val('listening-form');
          const sensitivity=Number(val('listening-sensitivity'))/55;
          if(analyser&&active){
            analyser.getByteTimeDomainData(wave);analyser.getByteFrequencyData(spectrum);
            let energy=0;
            for(let index=0;index<wave.length;index++){const sample=(wave[index]!-128)/128;energy+=sample*sample;}
            const measured=Math.sqrt(energy/wave.length);
            level=level*(smooth()*.91)+measured*(1-smooth()*.75);
          }else if(active)level=level*.94+.025+Math.sin(time*1.8)*.008;
          else level*=.82;
          const amplitude=clamp(level*sensitivity,0,1.25);
          if(form==='bars'){
            for(let index=0;index<64;index++){
              const bin=Math.min(spectrum.length-1,Math.floor(index*spectrum.length/64));
              const spectral=analyser&&active?spectrum[bin]!/255:active?Math.abs(Math.sin(index*.42+time))*.22:0;
              const barHeight=8+spectral*amplitude*height*1.55;
              ctx.fillStyle='rgba(214,255,105,'+(.12+spectral*.7)+')';
              ctx.fillRect(index*width/64+2,height*.5-barHeight/2,width/64-4,barHeight);
            }
          }else if(form==='radial'){
            ctx.save();ctx.translate(width/2,height/2);
            for(let index=0;index<144;index++){
              const angle=index/144*Math.PI*2,bin=Math.min(spectrum.length-1,Math.floor(index*spectrum.length/144));
              const spectral=analyser&&active?spectrum[bin]!/255:active?Math.abs(Math.sin(index*.14+time))*.14:0;
              const radius=height*.12+spectral*amplitude*height*.62;
              ctx.beginPath();ctx.moveTo(Math.cos(angle)*radius,Math.sin(angle)*radius);
              ctx.lineTo(Math.cos(angle)*(radius+7+spectral*28),Math.sin(angle)*(radius+7+spectral*28));
              ctx.strokeStyle='rgba(186,167,255,'+(.18+spectral*.65)+')';ctx.stroke();
            }
            ctx.restore();
          }else if(form==='rings'){
            for(let index=0;index<9;index++){
              const radius=height*(.1+index*.047)+(reducedMotion.matches?0:Math.sin(time*1.4+index*.7)*amplitude*11);
              ctx.beginPath();ctx.ellipse(width/2,height/2,radius,radius*(.62+amplitude*.2),0,0,Math.PI*2);
              ctx.strokeStyle='rgba(133,230,218,'+(.14+index*.055)+')';ctx.lineWidth=1+index*.18;ctx.stroke();
            }
          }else{
            ctx.beginPath();
            for(let index=0;index<512;index++){
              const x=index/511*width;
              const sample=analyser&&active?(wave[index]!-128)/128:active?Math.sin(index*.035+time*(1.2+pitch()/150))*.24+Math.sin(index*.016+time*.7)*.08:Math.sin(index*.035)*.035;
              const y=height/2+sample*amplitude*height*1.55;
              if(index)ctx.lineTo(x,y);else ctx.moveTo(x,y);
            }
            ctx.strokeStyle='#d6ff69';ctx.lineWidth=2;ctx.stroke();
          }
          ctx.fillStyle='#8c8995';ctx.font='10px ui-monospace, monospace';ctx.textAlign='left';
          ctx.fillText(active?'LOCAL SYNTH / NO MICROPHONE':'SIGNAL IDLE / NO INPUT',18,24);
          ctx.fillStyle='#d6ff69';ctx.textAlign='right';
          ctx.fillText(pitch()+' HZ / '+Math.round(amplitude*100)+'%',width-18,24);ctx.textAlign='left';
          levelLabel.textContent='LEVEL '+Math.round(amplitude*100)+'%';
        });
        const start=async()=>{
          if(disposed||paused||active)return;
          try{
            if(!audio){
              audio=await makeAudio(abort.signal);
              if(!audio||disposed||paused)return;
              filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=clamp(pitch()*8,900,6200);
              analyser=audio.createAnalyser();analyser.fftSize=512;analyser.smoothingTimeConstant=smooth();
              wave=new Uint8Array(analyser.fftSize);spectrum=new Uint8Array(analyser.frequencyBinCount);
              output=audio.createGain();output.gain.value=0;
              filter.connect(analyser);analyser.connect(output);output.connect(audio.destination);
            }
            if(audio.state==='suspended')await audio.resume();
            if(disposed||paused)return;
            oscillator=audio.createOscillator();oscillator.type=val('listening-tone') as OscillatorType;
            oscillator.frequency.value=pitch();oscillator.connect(filter!);oscillator.start();
            active=true;updateAudio();updateLabels();signalLabel.textContent='SYNTHETIC AUDIO ACTIVE';
            status.textContent='Sound is on. A quiet local oscillator is driving the visual signal.';
          }catch(error){
            active=true;updateLabels();signalLabel.textContent='VISUAL SIGNAL ACTIVE';
            status.textContent='Audio could not start: '+String(error instanceof Error?error.message:error).slice(0,110)+'. The visual signal remains available.';
          }
          renderer.redraw();
        };
        panel.querySelector<HTMLButtonElement>('[data-action="listening-start"]')!.addEventListener('click',()=>{void start();},{signal:abort.signal});
        panel.querySelector<HTMLButtonElement>('[data-action="listening-stop"]')!.addEventListener('click',stop,{signal:abort.signal});
        panel.querySelector<HTMLButtonElement>('[data-action="listening-new"]')!.addEventListener('click',()=>{
          (get('listening-pitch') as HTMLInputElement).value=String(choose([110,146,174,220,261,330,392,440,523,659]));
          const selector=get('listening-tone') as HTMLSelectElement;
          selector.selectedIndex=(selector.selectedIndex+1)%selector.options.length;
          updateLabels();updateAudio();
          if(active){stop();void start();}
          renderer.redraw();
        },{signal:abort.signal});
        controls.forEach(id=>{
          get(id).addEventListener('input',()=>{updateLabels();updateAudio();renderer.redraw();},{signal:abort.signal});
          get(id).addEventListener('change',()=>{updateLabels();updateAudio();renderer.redraw();},{signal:abort.signal});
        });
        updateLabels();
        return{
          pause:renderer.pause,resume:renderer.resume,
          dispose:()=>{
            abort.abort();renderer.dispose();stop();
            if(audio){const previous=audio;audio=null;void previous.close().catch(()=>{});if(activeAudio===previous)activeAudio=null;}
          },
          redraw:renderer.redraw
        };
      };

      const mountOrbitChoir=():Runtime=>{
        const mode=MODES[2];
        setHeading(mode,'Three voices travel around one centre without quite arriving together. Build a slow, shifting chord and let the orbit follow.');
        panel.insertAdjacentHTML('beforeend',
          '<div class="sg-instrument-grid"><section class="sg-visual-card"><div class="sg-visual-head"><span>THREE VOICES / ORBIT VIEW</span><span data-orbit-status>CHOIR RESTING</span></div>'+
          '<canvas class="sg-canvas sg-orbit-canvas" aria-label="Three synthetic voices orbiting a shared centre"></canvas>'+
          '<p class="sg-helper">Three local oscillators form a drifting chord. Each voice is placed across the stereo field.</p></section>'+
          '<aside class="sg-control-card"><p class="sg-control-eyebrow">TUNING</p>'+
          '<label class="sg-field">Root frequency <output data-value="orbit-root">110 Hz</output><input data-control="orbit-root" type="range" min="55" max="220" value="110"></label>'+
          '<label class="sg-field">Interval drift <output data-value="orbit-drift">48%</output><input data-control="orbit-drift" type="range" min="0" max="100" value="48"></label>'+
          '<label class="sg-field">Orbit speed <output data-value="orbit-speed">32%</output><input data-control="orbit-speed" type="range" min="1" max="100" value="32"></label>'+
          '<label class="sg-field">Voice level <output data-value="orbit-volume">24%</output><input data-control="orbit-volume" type="range" min="0" max="100" value="24"></label>'+
          '<label class="sg-field">Voice texture <select data-control="orbit-wave"><option value="sine">Soft sine</option><option value="triangle">Glass triangle</option><option value="sawtooth">Bent reed</option><option value="square">Digital pulse</option></select></label>'+
          '<div class="sg-control-actions"><button type="button" class="sg-button sg-button-primary" data-action="orbit-start">Start choir</button><button type="button" class="sg-button" data-action="orbit-stop">Silence</button><button type="button" class="sg-button" data-action="orbit-new">New arrangement</button></div>'+
          '<p class="sg-storage-status" data-orbit-message role="status" aria-live="polite">Silent arrangement. Start choir to hear it.</p></aside></div>'
        );
        const canvas=panel.querySelector<HTMLCanvasElement>('.sg-orbit-canvas')!;
        const status=panel.querySelector<HTMLElement>('[data-orbit-status]')!;
        const message=panel.querySelector<HTMLElement>('[data-orbit-message]')!;
        const abort=new AbortController();modeAbort=abort;
        type Voice={oscillator:OscillatorNode;gain:GainNode;pan:StereoPannerNode|null};
        let audio:AudioContext|null=null,master:GainNode|null=null,voices:Voice[]=[],playing=false,phase=0;
        const get=(id:string)=>panel.querySelector<HTMLInputElement|HTMLSelectElement>('[data-control="'+id+'"]')!;
        const values=()=>({root:clamp(Number(get('orbit-root').value),55,220),drift:clamp(Number(get('orbit-drift').value),0,100)/100,
          speed:clamp(Number(get('orbit-speed').value),1,100)/100,volume:clamp(Number(get('orbit-volume').value),0,100)/100,
          wave:get('orbit-wave').value as OscillatorType});
        const updateLabels=()=>{
          const value=values();
          (panel.querySelector<HTMLOutputElement>('[data-value="orbit-root"]')!).value=value.root+' Hz';
          (panel.querySelector<HTMLOutputElement>('[data-value="orbit-drift"]')!).value=Math.round(value.drift*100)+'%';
          (panel.querySelector<HTMLOutputElement>('[data-value="orbit-speed"]')!).value=Math.round(value.speed*100)+'%';
          (panel.querySelector<HTMLOutputElement>('[data-value="orbit-volume"]')!).value=Math.round(value.volume*100)+'%';
        };
        const updateAudio=()=>{
          if(!audio)return;
          const value=values(),ratios=[1,1.25+value.drift*.08,1.5+value.drift*.22];
          voices.forEach((voice,index)=>{
            voice.oscillator.type=value.wave;
            voice.oscillator.frequency.setTargetAtTime(value.root*ratios[index]!,audio!.currentTime,.12);
            voice.gain.gain.setTargetAtTime(playing?value.volume*(index===0?.13:.085):0,audio!.currentTime,.15);
            voice.pan?.pan.setTargetAtTime((index-1)*(.55+value.drift*.35),audio!.currentTime,.18);
          });
        };
        const renderer=makeRenderer(canvas,(ctx,width,height,_time,delta)=>{
          const value=values();phase+=reducedMotion.matches?0:delta*value.speed*1.35;
          ctx.fillStyle='#11141d';ctx.fillRect(0,0,width,height);
          ctx.strokeStyle='rgba(186,167,255,.15)';
          for(let radius=50;radius<Math.min(width,height)*.48;radius+=36){
            ctx.beginPath();ctx.ellipse(width/2,height/2,radius,radius*.7,0,0,Math.PI*2);ctx.stroke();
          }
          const colors=['#d6ff69','#baa7ff','#85e6da'];
          for(let index=0;index<3;index++){
            const angle=phase*(index===1?-.78:1)+index*2.094;
            const radius=Math.min(width,height)*(.16+index*.1);
            const x=width/2+Math.cos(angle)*radius,y=height/2+Math.sin(angle)*radius*.7;
            ctx.beginPath();ctx.arc(x,y,12+index*4,0,Math.PI*2);
            ctx.fillStyle=colors[index]!;ctx.shadowColor=colors[index]!;
            ctx.shadowBlur=playing&&!reducedMotion.matches?18:4;ctx.fill();ctx.shadowBlur=0;
            ctx.beginPath();ctx.moveTo(width/2,height/2);ctx.lineTo(x,y);
            ctx.strokeStyle=colors[index]!+'66';ctx.stroke();
          }
          ctx.fillStyle='#e8e4e0';ctx.textAlign='center';ctx.font='bold 18px system-ui';ctx.fillText(value.root+' Hz',width/2,height*.88);
          ctx.fillStyle='#8b8896';ctx.font='10px ui-monospace, monospace';ctx.fillText(playing?'THREE VOICES / ACTIVE':'THREE VOICES / RESTING',width/2,height*.93);ctx.textAlign='left';
        });
        const start=async()=>{
          if(playing||disposed||paused)return;
          try{
            if(!audio){
              audio=await makeAudio(abort.signal);if(!audio||disposed||paused)return;
              master=audio.createGain();master.gain.value=1;master.connect(audio.destination);
            }
            if(!voices.length){
              voices=[0,1,2].map(index=>{
                const oscillator=audio!.createOscillator(),gain=audio!.createGain();
                const pan=typeof audio!.createStereoPanner==='function'?audio!.createStereoPanner():null;
                oscillator.frequency.value=110*(1+index*.25);gain.gain.value=0;
                oscillator.connect(gain);
                if(pan){gain.connect(pan);pan.connect(master!);}else gain.connect(master!);
                oscillator.start();return{oscillator,gain,pan};
              });
            }
            if(audio.state==='suspended')await audio.resume();
            playing=true;updateAudio();status.textContent='CHOIR ACTIVE';
            message.textContent='Three voices are circling. Change the intervals to pull them closer or send them apart.';
          }catch(error){
            playing=false;status.textContent='CHOIR UNAVAILABLE';
            message.textContent='The local audio engine could not start: '+String(error instanceof Error?error.message:error).slice(0,120);
          }
          renderer.redraw();
        };
        const stop=()=>{
          playing=false;updateAudio();
          voices.forEach(voice=>{try{voice.oscillator.stop();}catch{}try{voice.oscillator.disconnect();}catch{}try{voice.gain.disconnect();}catch{}try{voice.pan?.disconnect();}catch{}});
          voices=[];
          const previousAudio=audio;audio=null;master=null;
          if(previousAudio){void previousAudio.close().catch(()=>{});if(activeAudio===previousAudio)activeAudio=null;}
          status.textContent='CHOIR RESTING';message.textContent='Silence. The arrangement is kept.';renderer.redraw();
        };
        panel.querySelector<HTMLButtonElement>('[data-action="orbit-start"]')!.addEventListener('click',()=>{void start();},{signal:abort.signal});
        panel.querySelector<HTMLButtonElement>('[data-action="orbit-stop"]')!.addEventListener('click',stop,{signal:abort.signal});
        panel.querySelector<HTMLButtonElement>('[data-action="orbit-new"]')!.addEventListener('click',()=>{
          (get('orbit-root') as HTMLInputElement).value=String(Math.round(randomBetween(68,180)));
          (get('orbit-drift') as HTMLInputElement).value=String(Math.round(randomBetween(22,96)));
          updateLabels();updateAudio();renderer.redraw();
        },{signal:abort.signal});
        ['orbit-root','orbit-drift','orbit-speed','orbit-volume','orbit-wave'].forEach(id=>{
          const control=get(id);
          control.addEventListener('input',()=>{updateLabels();updateAudio();renderer.redraw();},{signal:abort.signal});
          control.addEventListener('change',()=>{updateLabels();updateAudio();renderer.redraw();},{signal:abort.signal});
        });
        updateLabels();
        return{
          pause:renderer.pause,resume:renderer.resume,
          dispose:()=>{abort.abort();renderer.dispose();stop();},
          redraw:renderer.redraw
        };
      };

      const mountTideSignal=():Runtime=>{
        const mode=MODES[3];
        setHeading(mode,'A small radio tuned to a tide that is not on any chart. Shape the signal and listen for the part that almost repeats.');
        panel.insertAdjacentHTML('beforeend',
          '<div class="sg-instrument-grid"><section class="sg-visual-card"><div class="sg-visual-head"><span data-tide-status>FREQUENCY UNCLAIMED</span><span>LOCAL SYNTHESIS</span></div>'+
          '<canvas class="sg-canvas sg-tide-canvas" aria-label="Tide Signal waveform visualization"></canvas>'+
          '<p class="sg-helper">The radio signal is synthesized on this device. Nothing is recorded or sent anywhere.</p></section>'+
          '<aside class="sg-control-card"><p class="sg-control-eyebrow">RECEIVER</p>'+
          '<label class="sg-field">Wave character <select data-control="tide-wave"><option value="sine">Soft sine</option><option value="triangle">Distant triangle</option><option value="sawtooth">Rusted saw</option><option value="square">Square pulse</option></select></label>'+
          '<label class="sg-field">Root frequency <output data-value="tide-root">72 Hz</output><input data-control="tide-root" type="range" min="35" max="220" value="72"></label>'+
          '<label class="sg-field">Drift <output data-value="tide-drift">56%</output><input data-control="tide-drift" type="range" min="0" max="100" value="56"></label>'+
          '<label class="sg-field">Undertow <output data-value="tide-undertow">38%</output><input data-control="tide-undertow" type="range" min="0" max="100" value="38"></label>'+
          '<label class="sg-field">Noise <output data-value="tide-noise">19%</output><input data-control="tide-noise" type="range" min="0" max="100" value="19"></label>'+
          '<div class="sg-control-actions"><button type="button" class="sg-button sg-button-primary" data-action="tide-start">▶ Start signal</button><button type="button" class="sg-button" data-action="tide-stop">■ Stop signal</button><button type="button" class="sg-button" data-action="tide-random">Random tuning</button></div>'+
          '<p class="sg-storage-status" data-tide-message role="status" aria-live="polite">The receiver is quiet. Start a local signal when you are ready.</p></aside></div>'
        );
        const canvas=panel.querySelector<HTMLCanvasElement>('.sg-tide-canvas')!;
        const status=panel.querySelector<HTMLElement>('[data-tide-status]')!;
        const message=panel.querySelector<HTMLElement>('[data-tide-message]')!;
        const abort=new AbortController();modeAbort=abort;
        let audio:AudioContext|null=null,filter:BiquadFilterNode|null=null,master:GainNode|null=null;
        let oscillators:OscillatorNode[]=[],gains:GainNode[]=[],lfo:OscillatorNode|null=null,noise:AudioBufferSourceNode|null=null,noiseGain:GainNode|null=null;
        let playing=false,phase=0;
        const get=(id:string)=>panel.querySelector<HTMLInputElement|HTMLSelectElement>('[data-control="'+id+'"]')!;
        const values=()=>({root:clamp(Number(get('tide-root').value),35,220),drift:clamp(Number(get('tide-drift').value),0,100)/100,
          undertow:clamp(Number(get('tide-undertow').value),0,100)/100,noise:clamp(Number(get('tide-noise').value),0,100)/100,
          wave:get('tide-wave').value as OscillatorType});
        const updateLabels=()=>{
          const value=values();
          (panel.querySelector<HTMLOutputElement>('[data-value="tide-root"]')!).value=value.root+' Hz';
          (panel.querySelector<HTMLOutputElement>('[data-value="tide-drift"]')!).value=Math.round(value.drift*100)+'%';
          (panel.querySelector<HTMLOutputElement>('[data-value="tide-undertow"]')!).value=Math.round(value.undertow*100)+'%';
          (panel.querySelector<HTMLOutputElement>('[data-value="tide-noise"]')!).value=Math.round(value.noise*100)+'%';
        };
        const updateAudio=()=>{
          if(!audio||!playing||!filter)return;
          const value=values(),ratios=[1,1.503,2.007];
          oscillators.forEach((oscillator,index)=>{
            oscillator.type=value.wave;oscillator.frequency.setTargetAtTime(value.root*ratios[index]!,audio!.currentTime,.1);
            gains[index]?.gain.setTargetAtTime([.65,.23,.12][index]!,audio!.currentTime,.1);
          });
          if(noiseGain)noiseGain.gain.setTargetAtTime(value.noise*.025,audio.currentTime,.08);
          if(lfo)lfo.frequency.setTargetAtTime(.04+value.drift*.23,audio.currentTime,.1);
          filter.frequency.setTargetAtTime(900+value.undertow*2800,audio.currentTime,.12);
        };
        const renderer=makeRenderer(canvas,(ctx,width,height,_time,delta)=>{
          const value=values();phase+=delta*value.drift*(playing?1.8:.34)*(reducedMotion.matches?.12:1);
          ctx.fillStyle='#10131a';ctx.fillRect(0,0,width,height);
          ctx.strokeStyle='rgba(255,255,255,.07)';ctx.beginPath();ctx.moveTo(0,height*.5);ctx.lineTo(width,height*.5);ctx.stroke();
          ctx.beginPath();
          for(let x=0;x<=width;x++){
            const u=x/width,y=height*.5+Math.sin(u*14+phase)*height*(.08+value.undertow*.18)+Math.sin(u*51-phase*.65)*height*value.drift*.075;
            if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          }
          ctx.strokeStyle='#d6ff69';ctx.lineWidth=2;ctx.stroke();
          ctx.beginPath();
          for(let x=0;x<=width;x++){
            const u=x/width,y=height*.5+Math.sin(u*5-phase*.3)*height*.28;
            if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          }
          ctx.strokeStyle='#baa7ff88';ctx.lineWidth=1;ctx.stroke();
          ctx.fillStyle='#858391';ctx.font='9px ui-monospace, monospace';
          ctx.fillText(value.root+' HZ / '+(playing?'SIGNAL LOCKED':'LISTENING POST'),12,height-12);
        });
        const stop=()=>{
          playing=false;
          [...oscillators,lfo,noise].filter((node):node is OscillatorNode|AudioBufferSourceNode=>node!==null).forEach(node=>{try{node.stop();}catch{/* Already stopped. */}});
          oscillators.forEach(node=>{try{node.disconnect();}catch{}});
          gains.forEach(node=>{try{node.disconnect();}catch{}});
          oscillators=[];gains=[];lfo=null;noise=null;
          if(audio){const previous=audio;audio=null;void previous.close().catch(()=>{});if(activeAudio===previous)activeAudio=null;}
          filter=null;master=null;noiseGain=null;
          status.textContent='FREQUENCY UNCLAIMED';
          panel.querySelector<HTMLButtonElement>('[data-action="tide-start"]')!.textContent='▶ Start signal';
          message.textContent='Signal stopped. The receiver is silent.';renderer.redraw();
        };
        const start=async()=>{
          if(playing||disposed||paused)return;
          const AudioContextClass=audioConstructor();
          if(!AudioContextClass){message.textContent='Web Audio is not available in this browser. The visual receiver remains usable.';return;}
          try{
            audio=await makeAudio(abort.signal);if(!audio||disposed||paused)return;
            master=audio.createGain();master.gain.value=.22;
            filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1800;filter.Q.value=1.2;
            filter.connect(master);master.connect(audio.destination);
            const value=values();
            oscillators=[0,1,2].map(index=>{
              const oscillator=audio!.createOscillator(),gain=audio!.createGain();
              oscillator.type=value.wave;oscillator.frequency.value=value.root*[1,1.503,2.007][index]!;
              gain.gain.value=[.65,.23,.12][index]!;
              oscillator.connect(gain);gain.connect(filter!);oscillator.start();gains.push(gain);return oscillator;
            });
            lfo=audio.createOscillator();
            const lfoGain=audio.createGain();lfo.frequency.value=.04+value.drift*.23;lfoGain.gain.value=80+value.undertow*100;
            lfo.connect(lfoGain);lfoGain.connect(filter.frequency);lfo.start();
            const buffer=audio.createBuffer(1,Math.max(1,Math.floor(audio.sampleRate*.5)),audio.sampleRate);
            const samples=buffer.getChannelData(0);for(let index=0;index<samples.length;index++)samples[index]=Math.random()*2-1;
            noise=audio.createBufferSource();noise.buffer=buffer;noise.loop=true;noiseGain=audio.createGain();noiseGain.gain.value=value.noise*.025;
            noise.connect(noiseGain);noiseGain.connect(master);noise.start();
            playing=true;status.textContent='SIGNAL LOCKED';
            panel.querySelector<HTMLButtonElement>('[data-action="tide-start"]')!.textContent='● Signal running';
            message.textContent='The radio is tuned. Adjust drift and undertow while the signal moves.';
          }catch(error){message.textContent='The receiver could not start audio: '+String(error instanceof Error?error.message:error).slice(0,110);stop();}
          renderer.redraw();
        };
        panel.querySelector<HTMLButtonElement>('[data-action="tide-start"]')!.addEventListener('click',()=>{void start();},{signal:abort.signal});
        panel.querySelector<HTMLButtonElement>('[data-action="tide-stop"]')!.addEventListener('click',stop,{signal:abort.signal});
        panel.querySelector<HTMLButtonElement>('[data-action="tide-random"]')!.addEventListener('click',()=>{
          (get('tide-root') as HTMLInputElement).value=String(Math.round(randomBetween(38,180)));
          (get('tide-drift') as HTMLInputElement).value=String(Math.round(randomBetween(10,100)));
          (get('tide-undertow') as HTMLInputElement).value=String(Math.round(randomBetween(0,100)));
          (get('tide-wave') as HTMLSelectElement).value=choose(['sine','triangle','sawtooth','square']);
          updateLabels();updateAudio();renderer.redraw();
        },{signal:abort.signal});
        ['tide-root','tide-drift','tide-undertow','tide-noise','tide-wave'].forEach(id=>{
          const control=get(id);
          control.addEventListener('input',()=>{updateLabels();updateAudio();renderer.redraw();},{signal:abort.signal});
          control.addEventListener('change',()=>{updateLabels();updateAudio();renderer.redraw();},{signal:abort.signal});
        });
        updateLabels();
        return{pause:renderer.pause,resume:renderer.resume,dispose:()=>{abort.abort();renderer.dispose();stop();},redraw:renderer.redraw};
      };

      let switchRevision=0;
      let switchQueue=Promise.resolve();
      const switchMode=(modeId:ModeId):Promise<void>=>{
        if(disposed||!knownModes.has(modeId))return Promise.resolve();
        const revision=++switchRevision;
        const task=switchQueue.then(async()=>{
          if(disposed||revision!==switchRevision)return;
          await stopCurrentMode();
          if(disposed||revision!==switchRevision)return;
          renderTabs(modeId);setModeAddress(modeId);
          if(modeId==='frequency-garden')activeRuntime=mountFrequencyGarden();
          else if(modeId==='listening-room')activeRuntime=mountListeningRoom();
          else if(modeId==='orbit-choir')activeRuntime=mountOrbitChoir();
          else activeRuntime=mountTideSignal();
          setAppStatus('Sound Garden is ready. Audio begins only after you start an instrument.','good');
        });
        switchQueue=task.then(()=>undefined,()=>undefined);
        return task;
      };
      const pause=async()=>{
        if(disposed||paused)return;
        paused=true;activeRuntime?.pause?.();activeRuntime?.redraw?.();
        if(activeAudio&&activeAudio.state!=='closed')try{await activeAudio.suspend();}catch{}
      };
      const resume=async()=>{
        if(disposed||!paused)return;
        paused=false;
        if(activeAudio?.state==='suspended')try{await activeAudio.resume();}catch{}
        activeRuntime?.resume?.();activeRuntime?.redraw?.();
      };
      const dispose=async()=>{
        if(disposed)return;
        disposed=true;lifetime.abort();await stopCurrentMode();tabs.replaceChildren();panel.replaceChildren();
      };
      const onVisibilityChange=()=>{if(document.hidden)void pause();else void resume();};
      document.addEventListener('visibilitychange',onVisibilityChange,{signal:lifetime.signal});
      context.signal.addEventListener('abort',()=>{void dispose();},{once:true});
      context.registerCleanup(()=>{void dispose();},'sound-garden-four-instrument-workspace');
      const initial=knownModes.has(requested)?requested as ModeId:'frequency-garden';
      await switchMode(initial);
      return{pause,resume,dispose};
    }
  };
}
