import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { StoredRecord, JsonValue } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';

const OWNER='echonoise-os';
const NAMESPACE='echonoise-os/workspace';
const LEGACY={
  session:'curioid-echonoise-state-v1',
  songs:'curioid-echonoise-songbook-v1',
  studies:'curioid-echonoise-lexicon-studies-v1',
  arcade:'curioid-echonoise-arcade-stats-v1',
  palettes:'curioid-echonoise-imported-sound-palettes-v1',
  theme:'curioid-echonoise-theme-v1',
  muted:'curioid-echonoise-master-muted-v1',
  volume:'curioid-echonoise-master-volume-v1',
  audioSet:'curioid-echonoise-audio-preference-set-v1',
  oldEcho:'curioid-echo-cabinet-pattern-v1',
  oldChoir:'curioid-noise-choir-voices-v2',
} as const;
const TRACKS=[
  {name:'LUMA',role:'AIR / SPARK',wave:'triangle',color:'#9af7ee',semitone:12},
  {name:'NYX',role:'VELVET / LOW',wave:'sawtooth',color:'#bd9cff',semitone:7},
  {name:'KIRA',role:'LEAD / DIGITAL',wave:'square',color:'#ff76bd',semitone:0},
  {name:'SOL',role:'WARM / MID',wave:'triangle',color:'#ffc77a',semitone:-5},
  {name:'UMBRA',role:'SUB / SHADOW',wave:'sine',color:'#8bafff',semitone:-12},
] as const;
const SCALES:Record<string,number[]>={minor:[0,2,3,5,7,8,10],major:[0,2,4,5,7,9,11],dorian:[0,2,3,5,7,9,10],phrygian:[0,1,3,5,7,8,10],lydian:[0,2,4,6,7,9,11],pentatonic:[0,2,4,7,9]};
const KEYS=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const TONES=['glass','wood','wire','hollow','brass','tape','radio','choir'];
type BankId='A'|'B'|'C'|'D';
type Pattern=boolean[][];
type PianoNote={step:number;midi:number;duration:number;velocity:number};
interface EchoState extends EchoAudioSettings,EchoVocalSettings {
  version:2; bpm:number; key:number; scale:string; tone:string; selectedPattern:BankId;
  patternBanks:Record<BankId,Pattern>; pattern:Pattern; arrangement:BankId[];
  pianoNotes:PianoNote[]; pianoNoteLength:number; pianoVelocity:number;
  lyrics:string; vocalPronunciationOverrides:string; vocalAliasOverrides:string; theme:string; masterVolume:number; muted:boolean;
}
type FxKey='echo'|'feedback'|'harmonics'|'filter'|'glitch'|'drive'|'stereo'|'decay';
type VocalNote={word:string;wordIndex:number;syllableIndex:number;syllableCount:number;punctuation:string;phraseBreak:boolean;softPause:boolean;start:number;phones:string[];vowel:string;stress:number;midi:number;duration:number;};
type VoicebankAlias={alias:string;file:File;filename:string;offset:number;consonant:number;cutoff:number;preutterance:number;overlap:number;};
type DecodedVoicebankSample={buffer:AudioBuffer;bytes:number;};
type ArcadeMode='six'|'center'|'interval'|'chord';
type ArcadeNote={time:number;lane:number;midi:number;hit:boolean;missed:boolean;};
type ArcadeGame={mode:'six'|'center';minutes:number;bpm:number;duration:number;travel:number;window:number;notes:ArcadeNote[];score:number;hits:number;misses:number;streak:number;bestStreak:number;start:number;elapsed:number;finished:boolean;};
type ArcadeStatRecord={best:number;plays:number;bestScore:number;bestAccuracy:number;bestStreak:number;sessions:number;};
type ArcadeStats=Partial<Record<ArcadeMode,ArcadeStatRecord>>;
type ArcadeChoice={label:string;semitones?:number;offsets?:number[];};
type ArcadeQuizState={mode:'interval'|'chord';attempts:number;correct:number;finished:boolean;current:(ArcadeChoice&{answered:boolean;choices:ArcadeChoice[]})|null;};

interface EchoVocalSettings { vocalRootPitch:number; vocalVibrato:number; vocalArticulation:number; }
const VOWEL_FORMANTS:Record<string,[number,number,number]>={
  AA:[730,1090,2440],AE:[660,1720,2410],AH:[520,1190,2390],AO:[570,840,2410],
  AW:[730,1090,2440],AY:[730,1090,2440],EH:[530,1840,2480],ER:[490,1350,1690],
  EY:[530,1840,2480],IH:[390,1990,2550],IY:[270,2290,3010],OW:[570,840,2410],
  OY:[570,840,2410],UH:[440,1020,2240],UW:[300,870,2240],
};
function normalizeVocalSettings(input:Record<string,unknown>|EchoState):EchoVocalSettings{
  const number=(value:unknown,fallback:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(Number(value))?Number(value):fallback));
  return {
    vocalRootPitch:Math.round(number(input.vocalRootPitch,60,48,72)),
    vocalVibrato:number(input.vocalVibrato,24,0,100),
    vocalArticulation:number(input.vocalArticulation,62,0,100),
  };
}

interface EchoAudioSettings {
  voices:boolean[]; levels:number[]; pan:number[]; intervals:number[];
  mood:string; detuning:number; reverb:number; fx:Record<FxKey,number>;
}
const DEFAULT_VOICES=[true,true,true,true,false];
const DEFAULT_LEVELS=[.72,.62,.78,.62,.58];
const DEFAULT_PAN=[-.72,-.34,0,.34,.72];
const DEFAULT_INTERVALS=[-12,-5,0,7,12];
const DEFAULT_FX:Record<FxKey,number>={echo:38,feedback:28,harmonics:52,filter:68,glitch:12,drive:14,stereo:72,decay:48};
const FX_CONTROLS:Array<[FxKey,string]>=[
  ['echo','Echo send'],['feedback','Feedback'],['harmonics','Harmonics'],
  ['filter','Filter brightness'],['glitch','Pitch instability'],['drive','Saturation'],
  ['stereo','Stereo width'],['decay','Tail decay'],
];
const MOOD_INTERVALS:Record<string,number[]>={
  warm:[-12,-5,0,7,12],glass:[0,12,19,24,28],low:[-12,-5,0,7,12],
  uneasy:[0,6,3,10,13],bright:[0,7,12,16,19],
};
function normalizeAudioSettings(input:Record<string,unknown>|EchoState):EchoAudioSettings{
  const array=(value:unknown,fallback:number[],min:number,max:number)=>Array.from({length:5},(_,index)=>{
    const raw=Array.isArray(value)?Number(value[index]):fallback[index]??0;
    return Math.max(min,Math.min(max,Number.isFinite(raw)?raw:fallback[index]??0));
  });
  const rawFx=isRecord(input.fx)?input.fx:{};
  const fx=Object.fromEntries(FX_CONTROLS.map(([key])=>[key,Math.max(0,Math.min(100,Number.isFinite(Number(rawFx[key]))?Number(rawFx[key]):DEFAULT_FX[key]))])) as Record<FxKey,number>;
  const rawVoices=Array.isArray(input.voices)?input.voices:DEFAULT_VOICES;
  return {
    voices:Array.from({length:5},(_,index)=>rawVoices[index]===undefined?DEFAULT_VOICES[index]===true:rawVoices[index]===true),
    levels:array(input.levels,DEFAULT_LEVELS,0,1),pan:array(input.pan,DEFAULT_PAN,-1,1),
    intervals:array(input.intervals,DEFAULT_INTERVALS,-24,24).map(value=>Math.round(value)),
    mood:Object.hasOwn(MOOD_INTERVALS,String(input.mood))?String(input.mood):'warm',
    detuning:Math.max(0,Math.min(100,Number.isFinite(Number(input.detuning))?Number(input.detuning):22)),
    reverb:Math.max(0,Math.min(100,Number.isFinite(Number(input.reverb))?Number(input.reverb):54)),fx,
  };
}

const blankPattern=():Pattern=>Array.from({length:5},()=>Array(16).fill(false));
const bankIds:BankId[]=['A','B','C','D'];
function normalizeArrangement(value:unknown):BankId[]{
  const source=Array.isArray(value)?value.slice(0,16):['A','A','A','A'];
  const result=source.map(item=>bankIds.includes(String(item) as BankId)?String(item) as BankId:'A');
  return result.length?result:['A'];
}
function normalizePianoNotes(value:unknown):PianoNote[]{
  if(!Array.isArray(value))return [];
  const notes:PianoNote[]=[],seen=new Set<string>();
  for(const raw of value.slice(0,512)){
    if(!isRecord(raw))continue;
    const step=Math.max(0,Math.min(15,Math.round(Number(raw.step)||0)));
    const midi=Math.max(36,Math.min(96,Math.round(Number(raw.midi)||60)));
    const key=step+':'+midi;
    if(seen.has(key))continue;
    seen.add(key);
    notes.push({
      step,midi,
      duration:Math.max(1,Math.min(16,Math.round(Number(raw.duration)||2))),
      velocity:Math.max(.05,Math.min(1,Number.isFinite(Number(raw.velocity))?Number(raw.velocity):.78)),
    });
    if(notes.length>=256)break;
  }
  return notes.sort((a,b)=>a.step-b.step||b.midi-a.midi);
}
function pianoNoteLabel(midi:number):string{
  const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  return (names[((midi%12)+12)%12]??'C')+(Math.floor(midi/12)-1);
}
function pianoRollMarkup(notes:PianoNote[]):string{
  return Array.from({length:24},(_,row)=>{
    const midi=83-row,black=[1,3,6,8,10].includes(midi%12),label=pianoNoteLabel(midi);
    const cells=Array.from({length:16},(_,step)=>{
      const active=notes.some(note=>note.step===step&&note.midi===midi);
      return '<button type="button" class="echo-piano-cell'+(active?' is-on':'')+(step%4===0?' is-beat':'')+'" data-echo-piano-step="'+step+'" data-echo-piano-midi="'+midi+'" aria-label="'+label+', step '+(step+1)+'" aria-pressed="'+String(active)+'"></button>';
    }).join('');
    return '<div class="echo-piano-row"><span class="echo-piano-key'+(black?' is-black':'')+'">'+label+'</span><div class="echo-piano-steps">'+cells+'</div></div>';
  }).join('');
}
function arrangementMarkup(arrangement:BankId[]):string{
  return arrangement.map((bank,index)=>'<label class="echo-arrangement-bar"><span>BAR '+String(index+1).padStart(2,'0')+'</span><select data-echo-arrangement="'+index+'" aria-label="Pattern for bar '+(index+1)+'">'+bankIds.map(id=>'<option value="'+id+'"'+(id===bank?' selected':'')+'>PATTERN '+id+'</option>').join('')+'</select><i class="echo-arr-dot echo-arr-'+bank.toLowerCase()+'"></i></label>').join('');
}
const defaultPattern:Pattern=[
  [1,0,0,0,1,0,0,1,0,0,1,0,0,0,1,0],
  [0,0,1,0,0,0,1,0,0,1,0,0,0,1,0,0],
  [1,0,0,1,0,0,1,0,1,0,0,1,0,0,1,0],
  [0,0,1,0,0,1,0,0,0,0,1,0,0,1,0,0],
  [0,1,0,0,0,0,0,1,0,0,0,1,0,0,0,1],
].map(row=>row.map(Boolean));
function copyPattern(value:unknown):Pattern{
  const rows=Array.isArray(value)?value:[];
  return Array.from({length:5},(_,row)=>Array.from({length:16},(_,step)=>Boolean((rows[row] as unknown[]|undefined)?.[step])));
}
function defaultState():EchoState{
  const banks={A:copyPattern(defaultPattern),B:blankPattern(),C:blankPattern(),D:blankPattern()};
  return {version:2,bpm:108,key:0,scale:'minor',tone:'glass',selectedPattern:'A',patternBanks:banks,pattern:copyPattern(banks.A),arrangement:['A','A','A','A'],pianoNotes:[],pianoNoteLength:2,pianoVelocity:78,lyrics:'Neon rivers carry us home\nWhere the echoes learn to glow',vocalPronunciationOverrides:'',vocalAliasOverrides:'',theme:'neon',masterVolume:.78,muted:false,...normalizeAudioSettings({}),...normalizeVocalSettings({})};
}
function isRecord(value:unknown):value is Record<string,unknown>{
  return Boolean(value)&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
}
function boundedText(value:unknown,max:number):string{return typeof value==='string'?value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').slice(0,max):'';}
function normalizeState(input:unknown):EchoState{
  const state=defaultState();
  if(!isRecord(input))return state;
  const banks=isRecord(input.patternBanks)?input.patternBanks:{};
  const selected=['A','B','C','D'].includes(String(input.selectedPattern))?String(input.selectedPattern) as BankId:'A';
  state.patternBanks={
    A:copyPattern(banks.A??(input.pattern&&selected==='A'?input.pattern:state.patternBanks.A)),
    B:copyPattern(banks.B),C:copyPattern(banks.C),D:copyPattern(banks.D),
  };
  if(!isRecord(input.patternBanks))state.patternBanks.A=copyPattern(input.pattern??state.patternBanks.A);
  state.selectedPattern=selected;
  state.pattern=copyPattern(state.patternBanks[selected]);
  state.arrangement=normalizeArrangement(input.arrangement);
  state.pianoNotes=normalizePianoNotes(input.pianoNotes);
  state.pianoNoteLength=Math.max(1,Math.min(16,Math.round(Number(input.pianoNoteLength)||2)));
  state.pianoVelocity=Math.max(10,Math.min(100,Math.round(Number(input.pianoVelocity)||78)));
  state.bpm=Math.max(55,Math.min(180,Math.round(Number(input.bpm)||108)));
  state.key=Math.max(0,Math.min(11,Math.round(Number(input.key)||0)));
  state.scale=Object.hasOwn(SCALES,String(input.scale))?String(input.scale):'minor';
  state.tone=TONES.includes(String(input.tone))?String(input.tone):'glass';
  state.lyrics=boundedText(input.lyrics,2400)||state.lyrics;
  state.vocalPronunciationOverrides=boundedText(input.vocalPronunciationOverrides,280000);
  state.vocalAliasOverrides=boundedText(input.vocalAliasOverrides,60000);
  state.theme=['neon','violet','amber'].includes(String(input.theme))?String(input.theme):'neon';
  state.masterVolume=Math.max(0,Math.min(1,Number.isFinite(Number(input.masterVolume))?Number(input.masterVolume):.78));
  state.muted=input.muted===true;
  Object.assign(state,normalizeAudioSettings(input),normalizeVocalSettings(input));
  return state;
}
function parseLegacy(raw:string|null):unknown{
  if(!raw||raw.length>2*1024*1024)return null;
  try{return JSON.parse(raw);}catch{return null;}
}
function sanitizeSongs(value:unknown):Record<string,unknown>[] {
  if(!Array.isArray(value))return [];
  return value.slice(0,80).filter(isRecord).map((song,index)=>({
    id:boundedText(song.id,100)||'legacy-song-'+index,
    version:1,
    name:boundedText(song.name,64)||'Recovered song '+(index+1),
    created:boundedText(song.created,40)||new Date().toISOString(),
    bpm:Math.max(55,Math.min(180,Math.round(Number(song.bpm)||108))),
    key:Math.max(0,Math.min(11,Math.round(Number(song.key)||0))),
    scale:Object.hasOwn(SCALES,String(song.scale))?String(song.scale):'minor',
    tone:TONES.includes(String(song.tone))?String(song.tone):'glass',
    pattern:copyPattern(song.pattern),
    patternBanks:isRecord(song.patternBanks)?{
      A:copyPattern(song.patternBanks.A),B:copyPattern(song.patternBanks.B),C:copyPattern(song.patternBanks.C),D:copyPattern(song.patternBanks.D),
    }:{A:copyPattern(song.pattern),B:blankPattern(),C:blankPattern(),D:blankPattern()},
    selectedPattern:['A','B','C','D'].includes(String(song.selectedPattern))?String(song.selectedPattern):'A',
    arrangement:normalizeArrangement(song.arrangement),
    lyrics:boundedText(song.lyrics,360),
    pianoNotes:normalizePianoNotes(song.pianoNotes),
    pianoNoteLength:Math.max(1,Math.min(16,Math.round(Number(song.pianoNoteLength)||2))),
    pianoVelocity:Math.max(10,Math.min(100,Math.round(Number(song.pianoVelocity)||78))),
    vocalNotes:Array.isArray(song.vocalNotes)?song.vocalNotes.slice(0,48):[],
    vocalPronunciationOverrides:boundedText(song.vocalPronunciationOverrides,280000),
    vocalAliasOverrides:boundedText(song.vocalAliasOverrides,60000),
    ...normalizeAudioSettings(song),...normalizeVocalSettings(song),
  }));
}
function safeJson(value:unknown):JsonValue{return JSON.parse(JSON.stringify(value)) as JsonValue;}
function markup():string{
  const rows=TRACKS.map((track,index)=>{
    const buttons=Array.from({length:16},(_,step)=>'<button type="button" class="echo-step'+(Boolean(defaultPattern[index]?.[step])?' is-on':'')+(step%4===0?' is-beat':'')+'" data-echo-track="'+index+'" data-echo-step="'+step+'" aria-label="'+track.name+' step '+(step+1)+'" aria-pressed="'+String(Boolean(defaultPattern[index]?.[step]))+'"></button>').join('');
    return '<div class="echo-track" data-echo-track-row="'+index+'"><div class="echo-track-name"><i style="--voice:'+track.color+'"></i><span><b>'+track.name+'</b><small>'+track.role+'</small></span></div><div class="echo-steps">'+buttons+'</div></div>';
  }).join('');
  return '<div class="echo-app" data-echonoise-app>'+
    '<header class="echo-topbar"><a href="/curioid/" class="echo-wordmark">CURIOID<span>.</span></a><div class="echo-heading"><b>ECHONOISE STUDIO</b><small>LOCAL MUSIC WORKSTATION / BUILD 2.1</small></div><div class="echo-head-actions"><span class="echo-save-state" data-echo-status role="status" aria-live="polite">RECOVERING SESSION</span><button type="button" data-echo-export>EXPORT</button></div></header>'+
    '<section class="echo-migration" data-echo-migration hidden aria-labelledby="echo-migration-title"><p class="echo-migration-kicker" id="echo-migration-title">PREVIOUS WORKSPACE FOUND</p><p class="echo-migration-message" data-echo-migration-message aria-live="polite">Your previous session, songbook, lexicon, arcade and preferences can be imported together. All eleven original keys will remain unchanged.</p><div class="echo-migration-actions"><button type="button" class="echo-migration-import" data-echo-migration-import>Import previous workspace</button><button type="button" data-echo-migration-fresh>Start fresh</button></div></section>'+
    '<div class="echo-intro"><div><span class="echo-kicker">SOUND & MOTION / 01</span><h1>Make noise. Find a shape.</h1><p>Five synthetic voices, a multi-pattern arrangement, editable piano roll and a lyric lab. Your projects stay in this browser.</p></div><div class="echo-live-indicator"><i></i><span>LOCAL AUDIO ENGINE</span></div></div>'+
    '<div class="echo-workspace">'+
      '<section class="echo-panel echo-sequencer"><div class="echo-panel-head"><div><small>01 / RHYTHM ENGINE</small><h2>Sixteen-step sequencer</h2></div><div class="echo-bank-select" role="group" aria-label="Pattern banks">'+['A','B','C','D'].map(id=>'<button type="button" data-echo-bank="'+id+'" aria-pressed="'+String(id==='A')+'" class="'+(id==='A'?'is-active':'')+'">'+id+'</button>').join('')+'</div></div>'+
      '<div class="echo-grid" data-echo-grid>'+rows+'</div>'+
      '<div class="echo-transport"><button type="button" class="echo-play" data-echo-play>▶ PLAY</button><button type="button" data-echo-stop disabled>■ STOP</button><button type="button" data-echo-random>✦ GENERATE</button><button type="button" data-echo-clear>CLEAR</button><span data-echo-position>BAR 01 / STEP 01</span></div>'+
      '<div class="echo-sequencer-note">Tap any cell to add or remove a note. Audio starts only after you press Play.</div></section>'+
      '<aside class="echo-side">'+
        '<section class="echo-panel echo-controls"><div class="echo-panel-head"><div><small>02 / SOUND DESIGN</small><h2>Shape the signal</h2></div></div>'+
        '<label class="echo-control"><span>TEMPO <output data-echo-bpm-out>108 BPM</output></span><input type="range" min="55" max="180" value="108" data-echo-bpm></label>'+
        '<div class="echo-control-pair"><label>KEY<select data-echo-key>'+KEYS.map((key,index)=>'<option value="'+index+'">'+key+'</option>').join('')+'</select></label><label>SCALE<select data-echo-scale>'+Object.keys(SCALES).map(key=>'<option value="'+key+'">'+key.charAt(0).toUpperCase()+key.slice(1)+'</option>').join('')+'</select></label></div>'+
        '<label class="echo-control">VOICE TONE<select data-echo-tone>'+TONES.map(key=>'<option value="'+key+'">'+key.charAt(0).toUpperCase()+key.slice(1)+'</option>').join('')+'</select></label>'+
        '<label class="echo-control"><span>MASTER OUTPUT <output data-echo-volume-out>78%</output></span><input type="range" min="0" max="100" value="78" data-echo-volume></label>'+
        '<label class="echo-mute"><input type="checkbox" data-echo-mute><span>Mute output</span></label></section>'+
        '<section class="echo-panel echo-library"><div class="echo-panel-head"><div><small>03 / SONGBOOK</small><h2>Keep a good idea</h2></div></div><label class="echo-control">SONG NAME<input type="text" maxlength="64" value="Untitled signal" data-echo-song-name></label><button type="button" class="echo-wide-button" data-echo-save-song>SAVE TO SONGBOOK</button><div class="echo-song-list" data-echo-song-list><p>No songs saved yet.</p></div></section>'+
      '</aside>'+
    '</div>'+
    '<section class="echo-panel echo-voice-suite"><div class="echo-panel-head"><div><small>06 / CHOIR MATRIX & AUDIO CONSOLE</small><h2>Arrange the voices</h2><p>Enable each part, choose its harmony, then balance level and stereo position. Changes feed the sequencer and piano playback.</p></div><div class="echo-suite-actions"><button type="button" data-echo-mixer-reset>RESET MIX</button><button type="button" data-echo-mixer-solo>SOLO KIRA</button></div></div>'+
      '<div class="echo-mix-table">'+TRACKS.map((track,index)=>'<div class="echo-mix-row" style="--voice:'+track.color+'"><label class="echo-voice-toggle"><input type="checkbox" data-echo-voice="'+index+'" '+((DEFAULT_VOICES[index]??false)?'checked':'')+'><i></i><span><b>'+track.name+'</b><small>'+track.role+'</small></span></label><label class="echo-mix-interval">HARMONY<select data-echo-interval="'+index+'">'+[[-12,'-1 OCT'],[-7,'-5TH'],[-5,'-4TH'],[-3,'-3RD'],[0,'UNISON'],[3,'+3RD'],[4,'+3RD MAJ'],[5,'+4TH'],[7,'+5TH'],[12,'+1 OCT'],[19,'+12TH'],[24,'+2 OCT']].map(([value,label])=>'<option value="'+value+'"'+((DEFAULT_INTERVALS[index]??0)===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label><label class="echo-mix-range"><span>LEVEL <output data-echo-level-out="'+index+'">'+Math.round((DEFAULT_LEVELS[index]??0)*100)+'%</output></span><input type="range" min="0" max="100" value="'+Math.round((DEFAULT_LEVELS[index]??0)*100)+'" data-echo-level="'+index+'"></label><label class="echo-mix-range"><span>PAN <output data-echo-pan-out="'+index+'">'+Math.round((DEFAULT_PAN[index]??0)*100)+'%</output></span><input type="range" min="-100" max="100" value="'+Math.round((DEFAULT_PAN[index]??0)*100)+'" data-echo-pan="'+index+'"></label></div>').join('')+'</div>'+
      '<div class="echo-fx-head"><div><small>ECHOWEAVE / REFLECTION PROCESSOR</small><h3>Shape the room</h3></div><button type="button" data-echo-fx-dream>DREAM PRESET</button></div>'+
      '<div class="echo-fx-grid">'+FX_CONTROLS.map(([key,label])=>'<label class="echo-control"><span>'+label.toUpperCase()+' <output data-echo-fx-out="'+key+'">'+DEFAULT_FX[key]+'%</output></span><input type="range" min="0" max="100" value="'+DEFAULT_FX[key]+'" data-echo-fx="'+key+'"></label>').join('')+'</div>'+
      '<div class="echo-room-controls"><label class="echo-control">CHOIR MOOD<select data-echo-mood>'+Object.entries(MOOD_INTERVALS).map(([mood])=>'<option value="'+mood+'"'+(mood==='warm'?' selected':'')+'>'+mood.toUpperCase()+'</option>').join('')+'</select></label><label class="echo-control"><span>DETUNING <output data-echo-detune-out>22%</output></span><input type="range" min="0" max="100" value="22" data-echo-detune></label><label class="echo-control"><span>ROOM RETURN <output data-echo-reverb-out>54%</output></span><input type="range" min="0" max="100" value="54" data-echo-reverb></label></div>'+
      '<p class="echo-sequencer-note">The feedback loop is bounded for safe, controlled playback. Voice balance, harmonies and EchoWeave settings are stored with the session and every Songbook save.</p></section>'+
    '<section class="echo-panel echo-arrangement"><div class="echo-panel-head"><div><small>03 / SONG STRUCTURE</small><h2>Arrange your patterns</h2><p>Each bar selects one of your four patterns. Playback follows this order and loops the arrangement.</p></div><div class="echo-arrangement-actions"><button type="button" data-echo-arrangement-add>+ ADD BAR</button><button type="button" data-echo-arrangement-remove>REMOVE BAR</button></div></div><div class="echo-arrangement-track" data-echo-arrangement-track>'+arrangementMarkup(['A','A','A','A'])+'</div><div class="echo-sequencer-note">Up to 16 bars per arrangement. Change a bar to A, B, C or D without overwriting the pattern itself.</div></section>'+
    '<section class="echo-panel echo-piano"><div class="echo-panel-head"><div><small>04 / NOTE EDITOR</small><h2>Piano roll</h2><p>Place individual notes over the pattern loop. Notes are saved with the session and every Songbook entry.</p></div><span class="echo-data-note" data-echo-piano-count>0 NOTES</span></div><div class="echo-piano-tools"><label class="echo-control"><span>NOTE LENGTH <output data-echo-piano-length-out>2 STEPS</output></span><input type="range" min="1" max="16" value="2" data-echo-piano-length></label><label class="echo-control"><span>VELOCITY <output data-echo-piano-velocity-out>78%</output></span><input type="range" min="10" max="100" value="78" data-echo-piano-velocity></label></div><div class="echo-piano-grid" data-echo-piano-grid>'+pianoRollMarkup([])+'</div><div class="echo-sequencer-note">Click a key cell to add or remove a note. The piano roll plays alongside the selected pattern bank and follows the same 16-step bar.</div></section>'+
    '<section class="echo-panel echo-lyric-lab"><div class="echo-panel-head"><div><small>05 / WORDS INTO SOUND</small><h2>Lyric & pronunciation lab</h2><p>Share one pronunciation dictionary and one custom-override owner with THROAT.</p></div><span class="echo-data-note">SHARED LEXICON / LOADED ON DEMAND</span></div>'+
      '<div class="echo-lyric-grid"><label>LYRICS<textarea data-echo-lyrics rows="4" maxlength="2400" placeholder="Write a line, a chorus or a strange little thought."></textarea></label><label>CUSTOM PRONUNCIATIONS<textarea data-echo-overrides rows="4" maxlength="280000" placeholder="one word per line, for example:\nneon = N IY1 AA0 N"></textarea><small>Format: word = ARPABET phones. Echonoise owns these overrides; THROAT reads them without writing to them.</small></label></div>'+
      '<div class="echo-lyric-actions"><button type="button" data-echo-analyze>ANALYZE LYRIC</button><button type="button" class="echo-throat-button" data-echo-throat>SEND PHRASE TO THROAT ↗</button><span data-echo-lex-status role="status" aria-live="polite">The shared pronunciation register loads only when requested.</span></div><pre class="echo-analysis" data-echo-analysis hidden></pre></section>'+
    '<section class="echo-panel echo-vocal-suite"><div class="echo-panel-head"><div><small>07 / PHONEME VOCAL SYNTH</small><h2>Give the lyric a voice</h2><p>Build a melody from real dictionary phonemes, then synthesize each vowel locally with formant filters. No voice recording or cloud service is used.</p></div><span class="echo-data-note">CMUDICT / ARPABET / LOCAL AUDIO</span></div>'+
      '<div class="echo-vocal-controls"><label class="echo-control"><span>ROOT PITCH <output data-echo-vocal-root-out>C4 / 60</output></span><input type="range" min="48" max="72" value="60" data-echo-vocal-root></label><label class="echo-control"><span>VIBRATO <output data-echo-vocal-vibrato-out>24%</output></span><input type="range" min="0" max="100" value="24" data-echo-vocal-vibrato></label><label class="echo-control"><span>ARTICULATION <output data-echo-vocal-articulation-out>62%</output></span><input type="range" min="0" max="100" value="62" data-echo-vocal-articulation></label></div>'+
      '<div class="echo-vocal-actions"><button type="button" data-echo-vocal-generate>GENERATE PHONEME MELODY</button><button type="button" data-echo-vocal-play disabled>▶ SING PHRASE</button><button type="button" data-echo-vocal-stop disabled>■ STOP VOICE</button><span data-echo-vocal-status role="status" aria-live="polite">Write lyrics above, then generate a local synthetic voice.</span></div><div class="echo-vocal-preview" data-echo-vocal-preview aria-live="polite"><span>Generated syllables will appear here.</span></div><p class="echo-sequencer-note">Pronunciations come from the shared lexicon. Custom lines in the pronunciation box take priority. Unmatched words are reported rather than silently guessed.</p></section>'+
    '<section class="echo-panel echo-voicebank-suite"><div class="echo-panel-head"><div><small>08 / RECORDED VOICEBANK MANAGER</small><h2>Bring your own singer</h2><p>Import a compatible UTAU/OpenUtau-style <code>oto.ini</code> and its matching WAV samples. Files stay local in memory and are never uploaded.</p></div><span class="echo-data-note" data-echo-vb-summary>NO BANK LOADED</span></div>'+
      '<label class="echo-voicebank-picker"><input type="file" data-echo-voicebank-files multiple accept=".ini,.wav,.wave"><span>SELECT OTO.INI + WAV FILES</span><small>Choose the oto.ini metadata and matching recordings together. No account or folder permission is required.</small></label>'+
      '<div class="echo-voicebank-stats"><div><b data-echo-vb-files>0</b><small>WAV FILES</small></div><div><b data-echo-vb-aliases>0</b><small>VALID ALIASES</small></div><div><b data-echo-vb-loaded>0</b><small>DECODED SAMPLES</small></div></div>'+
      '<label class="echo-control echo-alias-map"><span>CUSTOM PHONEME ALIASES <small>one mapping per line: ARPABET PHONEME or SEQUENCE = exact bank alias</small></span><textarea rows="4" maxlength="60000" data-echo-alias-overrides placeholder="DH = th&#10;K AE = kae&#10;SH = sh"></textarea></label>'+
      '<div class="echo-voicebank-actions"><button type="button" data-echo-voicebank-save>SAVE ALIAS MAP</button><button type="button" data-echo-voicebank-export>EXPORT ALIAS MAP</button><button type="button" data-echo-voicebank-unload>UNLOAD BANK</button></div>'+
      '<p class="echo-voicebank-status" data-echo-vb-status role="status" aria-live="polite">No recordings loaded. The local formant synthesizer remains available.</p>'+
      '<p class="echo-sequencer-note">Import limits: 2,500 selected files, 512 MB total, 5 MB per oto.ini, 16 MB total metadata, 32 MB per WAV, and 25,000 aliases. Decoding is lazy and capped at 128 MB per active bank. Re-select files after reload. Voicebank samples are not written to CURIOID storage.</p></section>'+
    '<section class="echo-panel echo-arcade-suite"><div class="echo-panel-head"><div><small>09 / MUSIC ARCADE</small><h2>Play your way into better ears</h2><p>Four original rhythm and ear-training challenges. Notes and scores stay in your Echonoise workspace.</p></div><span class="echo-data-note">LOCAL AUDIO / LOCAL RECORDS</span></div>'+
      '<div class="echo-arcade-modes" role="group" aria-label="Choose a Music Arcade challenge">'+
        '<button type="button" class="is-active" data-echo-arcade-mode="six" aria-pressed="true"><b>01 / RHYTHM GRID</b><small>Six lanes · A S D + arrows</small></button>'+
        '<button type="button" data-echo-arcade-mode="center" aria-pressed="false"><b>02 / CENTER GUARD</b><small>Four directions · A S W D</small></button>'+
        '<button type="button" data-echo-arcade-mode="interval" aria-pressed="false"><b>03 / INTERVAL EAR</b><small>Recognize the distance between notes</small></button>'+
        '<button type="button" data-echo-arcade-mode="chord" aria-pressed="false"><b>04 / CHORD EAR</b><small>Identify chord colour and quality</small></button>'+
      '</div>'+
      '<div class="echo-arcade-setup" data-echo-arcade-setup>'+
        '<div class="echo-arcade-settings">'+
          '<label>SESSION LENGTH<select data-echo-arcade-minutes><option value="2">2 minutes</option><option value="3" selected>3 minutes</option><option value="4">4 minutes</option></select></label>'+
          '<label>TEMPO <output data-echo-arcade-bpm-out>108 BPM</output><input type="range" min="70" max="180" value="108" data-echo-arcade-bpm></label>'+
          '<label>DIFFICULTY<select data-echo-arcade-difficulty><option value="very-easy">Very Easy</option><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option><option value="expert">Expert</option><option value="impossible">Impossible</option></select></label>'+
          '<label>KEY<select data-echo-arcade-key><option value="0">C</option><option value="1">C♯</option><option value="2">D</option><option value="3">D♯</option><option value="4">E</option><option value="5">F</option><option value="6">F♯</option><option value="7">G</option><option value="8">G♯</option><option value="9">A</option><option value="10">A♯</option><option value="11">B</option></select></label>'+
          '<label>SCALE<select data-echo-arcade-scale><option value="major">Major</option><option value="minor" selected>Minor</option><option value="dorian">Dorian</option><option value="mixolydian">Mixolydian</option><option value="pentatonic">Pentatonic</option></select></label>'+
        '</div>'+
        '<div class="echo-arcade-actions"><button type="button" data-echo-arcade-start>▶ START SESSION</button><span data-echo-arcade-instructions>Hit notes as they reach the target line. A/S/D use the first three lanes; arrow keys use the last three.</span></div>'+
      '</div>'+
      '<section class="echo-arcade-stage" data-echo-arcade-stage hidden><div class="echo-arcade-hud"><span>POINTS <b data-echo-arcade-score>0</b></span><span>ACCURACY <b data-echo-arcade-accuracy>100%</b></span><span>STREAK <b data-echo-arcade-streak>0</b></span><span>TIME <b data-echo-arcade-time>00:00</b></span></div>'+
        '<canvas data-echo-arcade-canvas width="960" height="420" tabindex="0" role="img" aria-label="Music Arcade notes approaching their hit targets"></canvas>'+
        '<div class="echo-arcade-touch" data-echo-arcade-touch aria-label="Touch lane controls"></div>'+
        '<div class="echo-arcade-actions"><button type="button" data-echo-arcade-stop disabled>■ STOP SESSION</button></div>'+
        '<p class="echo-sequencer-note">Tap a lane or focus the playfield and use its keyboard shortcut. Escape stops the session.</p></section>'+
      '<section class="echo-arcade-quiz" data-echo-arcade-quiz hidden><div class="echo-arcade-quiz-head"><div><small data-echo-arcade-quiz-kind>EAR TRAINING</small><h3 data-echo-arcade-question>Which interval did you hear?</h3></div><button type="button" data-echo-arcade-replay>♫ REPLAY SOUND</button></div>'+
        '<div class="echo-arcade-answer-grid" data-echo-arcade-answers></div><p data-echo-arcade-feedback role="status" aria-live="polite">Listen, then choose an answer.</p>'+
        '<div class="echo-arcade-actions"><button type="button" data-echo-arcade-next disabled>NEXT QUESTION ↗</button><button type="button" data-echo-arcade-finish>FINISH PRACTICE</button><span data-echo-arcade-quiz-score>0 correct · 0 attempts</span></div></section>'+
      '<section class="echo-arcade-result" data-echo-arcade-result hidden><b data-echo-arcade-result-title>Session complete</b><span data-echo-arcade-result-copy></span></section>'+
      '<div class="echo-arcade-record-head"><b>PERSONAL RECORDS</b><small>STORED IN THIS ECHONOISE WORKSPACE</small></div><div class="echo-arcade-records" data-echo-arcade-records aria-live="polite"><span>Loading local records…</span></div>'+
      '<div class="echo-arcade-actions"><button type="button" data-echo-arcade-export>EXPORT ARCADE RECOVERY</button><span data-echo-arcade-status role="status" aria-live="polite">Choose a challenge to begin. All four modes work locally.</span></div>'+
    '</section>'+
    '<footer class="echo-footer"><span>ECHONOISE 2.0 / LOCAL SESSION</span><span>ORIGINAL ECHONOISE FEATURES REMAIN AVAILABLE THROUGH THE LEGACY ROUTE DURING MIGRATION</span><a href="/curioid/original.html#curioid=echonoise-os">OPEN ORIGINAL STUDIO ↗</a></footer>'+
  '</div>';
}

export const ECHONoise_MANIFEST:ExperienceManifest=Object.freeze({
  id:OWNER,title:'Echonoise Studio',summary:'A five-voice music workstation with multi-pattern arrangement, editable piano roll, voice mixer, EchoWeave effects and a shared pronunciation lab.',
  version:'2.1.0',coreApiVersion:'2.0',category:'listen',entry:'echonoise-studio',
  routeAliases:['echonoise-os','original.html#curioid=echonoise-os'],
  capabilities:['storage','audio','files'] as const,presentations:['standalone'] as const,
  storage:{
    owner:OWNER,namespace:NAMESPACE,schemaVersion:1,
    migrationIds:['echonoise-session-v1','echonoise-songbook-v1','echonoise-lexicon-v1','echonoise-arcade-v1','echonoise-preferences-v1'],
    legacySources:[
      {kind:'local-storage',name:LEGACY.session,access:'read-only'},
      {kind:'local-storage',name:LEGACY.songs,access:'read-only'},
      {kind:'local-storage',name:LEGACY.studies,access:'read-only'},
      {kind:'local-storage',name:LEGACY.arcade,access:'read-only'},
      {kind:'local-storage',name:LEGACY.palettes,access:'read-only'},
      {kind:'local-storage',name:LEGACY.theme,access:'read-only'},
      {kind:'local-storage',name:LEGACY.muted,access:'read-only'},
      {kind:'local-storage',name:LEGACY.volume,access:'read-only'},
      {kind:'local-storage',name:LEGACY.audioSet,access:'read-only'},
      {kind:'local-storage',name:LEGACY.oldEcho,access:'read-only'},
      {kind:'local-storage',name:LEGACY.oldChoir,access:'read-only'},
    ] as const,
  },
  nestedModeIds:[],
});

const LEGACY_KEYS=Object.values(LEGACY) as string[];
type EchonoiseLegacyValues={readonly [key:string]:string|null};
function readEchonoiseLegacyValues():EchonoiseLegacyValues{
  const values=readLegacyLocalStorageKeys(window.localStorage,LEGACY_KEYS);
  return Object.freeze(Object.fromEntries(LEGACY_KEYS.map(key=>[key,values.find(item=>item.key===key)?.value??null])));
}
function echonoiseLegacySnapshot(values:EchonoiseLegacyValues):JsonValue{
  return{keys:[...LEGACY_KEYS],values:{...values}};
}
function isValidJsonLegacyValue(value:string|null):boolean{
  if(value===null)return true;
  if(value.length>2*1024*1024)return false;
  try{JSON.parse(value);return true;}catch{return false;}
}
function createEchonoiseMigrationPlan(storage:AppStorage):OwnerMigrationPlan{
  return{
    ownerAppId:OWNER,
    sourceId:'localStorage:'+LEGACY_KEYS.join('|'),
    sourceSchemaVersion:1,
    destination:storage,
    destinationRecordId:'legacy-migration-bundle',
    transformId:'echonoise-eleven-key.v1-to-bundle.v1',
    transform(sourceSnapshot:JsonValue):JsonValue{
      if(!sourceSnapshot||typeof sourceSnapshot!=='object'||Array.isArray(sourceSnapshot))throw new TypeError('Echonoise legacy migration snapshot must be an object.');
      const source=sourceSnapshot as {[key:string]:JsonValue};
      if(!Array.isArray(source.keys)||source.keys.length!==LEGACY_KEYS.length||
        source.keys.some((key,index)=>key!==LEGACY_KEYS[index])||
        !source.values||typeof source.values!=='object'||Array.isArray(source.values)){
        throw new Error('Echonoise legacy snapshot does not match the eleven declared source keys.');
      }
      const raw=source.values as {[key:string]:JsonValue};
      for(const key of LEGACY_KEYS){
        if(!Object.hasOwn(raw,key)||(raw[key]!==null&&typeof raw[key]!=='string'))throw new Error('Echonoise legacy source is missing or malformed: '+key);
      }
      const jsonKeys=[LEGACY.session,LEGACY.songs,LEGACY.studies,LEGACY.arcade,LEGACY.palettes,LEGACY.oldEcho,LEGACY.oldChoir];
      for(const key of jsonKeys){
        if(!isValidJsonLegacyValue(raw[key] as string|null))throw new Error('Echonoise legacy JSON record is malformed: '+key);
      }
      return{format:'curioid-echonoise-legacy-bundle',version:1,keys:[...LEGACY_KEYS],values:{...raw}};
    },
    validate(destinationPayload:JsonValue):void{
      if(!destinationPayload||typeof destinationPayload!=='object'||Array.isArray(destinationPayload))throw new TypeError('Echonoise migration bundle must be an object.');
      const bundle=destinationPayload as {[key:string]:JsonValue};
      if(bundle.format!=='curioid-echonoise-legacy-bundle'||bundle.version!==1||
        !Array.isArray(bundle.keys)||bundle.keys.length!==LEGACY_KEYS.length||
        bundle.keys.some((key,index)=>key!==LEGACY_KEYS[index])||
        !bundle.values||typeof bundle.values!=='object'||Array.isArray(bundle.values)){
        throw new Error('Echonoise migration bundle failed its owner-specific validation.');
      }
      const values=bundle.values as {[key:string]:JsonValue};
      for(const key of LEGACY_KEYS){
        if(!Object.hasOwn(values,key)||(values[key]!==null&&typeof values[key]!=='string')){
          throw new Error('Echonoise migration bundle is missing or corrupt: '+key);
        }
      }
      const jsonKeys=[LEGACY.session,LEGACY.songs,LEGACY.studies,LEGACY.arcade,LEGACY.palettes,LEGACY.oldEcho,LEGACY.oldChoir];
      for(const key of jsonKeys){
        if(!isValidJsonLegacyValue(values[key] as string|null))throw new Error('Echonoise migration bundle contains malformed JSON: '+key);
      }
    },
  };
}

function parseEchonoiseMigrationBundle(payload:JsonValue|null):EchonoiseLegacyValues|null{
  if(!payload||typeof payload!=='object'||Array.isArray(payload))return null;
  const bundle=payload as {[key:string]:JsonValue};
  if(bundle.format!=='curioid-echonoise-legacy-bundle'||bundle.version!==1||
    !Array.isArray(bundle.keys)||bundle.keys.length!==LEGACY_KEYS.length||
    bundle.keys.some((key,index)=>key!==LEGACY_KEYS[index])||
    !bundle.values||typeof bundle.values!=='object'||Array.isArray(bundle.values))return null;
  const raw=bundle.values as {[key:string]:JsonValue};
  const values:Record<string,string|null>={};
  for(const key of LEGACY_KEYS){
    if(!Object.hasOwn(raw,key)||(raw[key]!==null&&typeof raw[key]!=='string'))return null;
    values[key]=raw[key] as string|null;
  }
  const jsonKeys=[LEGACY.session,LEGACY.songs,LEGACY.studies,LEGACY.arcade,LEGACY.palettes,LEGACY.oldEcho,LEGACY.oldChoir];
  for(const key of jsonKeys){
    if(!isValidJsonLegacyValue(values[key] as string|null))return null;
  }
  return Object.freeze(values);
}
function emptyEchonoiseLegacyValues():EchonoiseLegacyValues{
  return Object.freeze(Object.fromEntries(LEGACY_KEYS.map(key=>[key,null])));
}

type WordIntelligence={analyzeText:(text:string)=>{tokenCount:number;knownCount:number;syllableCount:number;unknownWords:string[];lineProfiles:{syllables:number;stress:string}[];endRhymes:{words:string[]}[]};lookup:(word:string)=>{word:string;phones:string[];syllables:number;stress:string;onset:string;rhymeKey:string;ipa:string;ipaDialect:string}|null};
declare global {
  interface Window { CURIOID_PROJECT_ASSET_BASE_URL?:string; CURIOID_WORD_DATA_READY?:Promise<boolean>; CURIOID_WORD_INTELLIGENCE?:WordIntelligence; }
}
let dictionaryPromise:Promise<WordIntelligence>|null=null;
async function loadWordIntelligence():Promise<WordIntelligence>{
  if(window.CURIOID_WORD_DATA_READY){
    await window.CURIOID_WORD_DATA_READY;
    if(window.CURIOID_WORD_INTELLIGENCE)return window.CURIOID_WORD_INTELLIGENCE;
  }
  if(dictionaryPromise)return dictionaryPromise;
  dictionaryPromise=new Promise<WordIntelligence>((resolve,reject)=>{
    window.CURIOID_PROJECT_ASSET_BASE_URL=window.location.origin+'/curioid/';
    let script=document.getElementById('curioid-echonoise-word-intelligence') as HTMLScriptElement|null;
    if(!script){
      script=document.createElement('script');script.id='curioid-echonoise-word-intelligence';
      script.src='/curioid/apps/audio/vocal-lexicon.js';
      script.integrity='sha384-ohMjaKyYZ6yM6IcwPEzTYnCnD12rRxoZkHhqAQ1ZYT7oa5jGgNL32N0l2jrhPR5o';
      script.crossOrigin='anonymous';script.async=true;
      script.onload=()=>{void (window.CURIOID_WORD_DATA_READY||Promise.reject(new Error('The shared pronunciation data service did not initialize.'))).then(()=>{if(!window.CURIOID_WORD_INTELLIGENCE)throw new Error('The shared pronunciation tools were not exposed.');resolve(window.CURIOID_WORD_INTELLIGENCE);}).catch(reject);};
      script.onerror=()=>reject(new Error('The shared Echonoise dictionary failed its integrity or network check.'));
      document.head.appendChild(script);
    }else{
      void (window.CURIOID_WORD_DATA_READY||Promise.reject(new Error('The shared pronunciation data service is not ready.'))).then(()=>{if(!window.CURIOID_WORD_INTELLIGENCE)throw new Error('The shared pronunciation tools were not exposed.');resolve(window.CURIOID_WORD_INTELLIGENCE);}).catch(reject);
    }
  }).catch(error=>{dictionaryPromise=null;throw error;});
  return dictionaryPromise;
}

type SongRecord=Record<string,unknown>;
type JsonRecord={ [key:string]:JsonValue };
export function createEchonoiseModule(storage:AppStorage):ExperienceModule{
  return {
    async mount(context:ExperienceContext){
      const root=context.root;
      root.innerHTML=markup();
      const $=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector);
      const $$=(selector:string)=>Array.from(root.querySelectorAll<HTMLElement>(selector));
      const status=$('[data-echo-status]')!;
      const migrationPanel=$('[data-echo-migration]')!;
      const migrationMessage=$('[data-echo-migration-message]')!;
      const migrationImportButton=$('[data-echo-migration-import]') as HTMLButtonElement;
      const migrationFreshButton=$('[data-echo-migration-fresh]') as HTMLButtonElement;
      const setEarlyStatus=(message:string,tone='normal')=>{
        status.textContent=message;
        status.dataset.tone=tone;
      };
      let legacyValues:EchonoiseLegacyValues=emptyEchonoiseLegacyValues();
      let migrationDisposed=false;
      const migrationCleanup=()=>{migrationDisposed=true;};
      const appContent=()=>Array.from(root.querySelectorAll<HTMLElement>('.echo-intro,.echo-workspace'));
      const hideWorkspace=()=>{
        for(const element of appContent()){element.hidden=true;element.inert=true;}
        migrationPanel.hidden=false;
      };
      const persistMigrationSafetySnapshot=async(snapshot:OwnerMigrationSafetySnapshot):Promise<void>=>{
        const id=`migration-safety-${snapshot.sourceSnapshotSha256.slice(0,12)}-${snapshot.destinationPayloadSha256.slice(0,12)}`;
        const json=JSON.parse(JSON.stringify(snapshot)) as JsonValue;
        const matches=(value:JsonValue):boolean=>{
          if(!value||typeof value!=='object'||Array.isArray(value))return false;
          const saved=value as {[key:string]:JsonValue};
          return saved.format===snapshot.format&&saved.formatVersion===snapshot.formatVersion&&
            saved.ownerAppId===snapshot.ownerAppId&&saved.destinationNamespace===snapshot.destinationNamespace&&
            saved.destinationRecordId===snapshot.destinationRecordId&&
            saved.sourceSnapshotSha256===snapshot.sourceSnapshotSha256&&
            saved.destinationPayloadSha256===snapshot.destinationPayloadSha256&&
            JSON.stringify(saved.sourceSnapshot)===JSON.stringify(snapshot.sourceSnapshot)&&
            JSON.stringify(saved.previousDestinationRecord)===JSON.stringify(snapshot.previousDestinationRecord);
        };
        const inserted=await storage.compareAndPut(id,null,json);
        if(!inserted){
          const existing=await storage.getRecord(id);
          if(!existing||!matches(existing.payload))throw new Error('The Echonoise recovery snapshot already exists with different source or destination content.');
        }
        const readBack=await storage.getRecord(id);
        if(!readBack||readBack.ownerAppId!==OWNER||readBack.namespace!==NAMESPACE||readBack.schemaVersion!==1||!matches(readBack.payload)){
          throw new Error('The Echonoise recovery snapshot failed owner/schema/payload read-back.');
        }
      };
      const finishMigrationReload=(message:string)=>{
        setEarlyStatus(message,'good');
        migrationImportButton.disabled=true;
        migrationFreshButton.disabled=true;
        window.location.reload();
      };
      const startFreshMigration=async()=>{
        if(migrationDisposed)return;
        migrationImportButton.disabled=true;
        migrationFreshButton.disabled=true;
        setEarlyStatus('Creating a fresh Echonoise workspace. The eleven original records will remain untouched.');
        try{
          const bundle=await storage.getRecord('legacy-migration-bundle');
          if(bundle&&parseEchonoiseMigrationBundle(bundle.payload)){
            finishMigrationReload('A previous import was completed in another tab. Reloading that workspace.');
            return;
          }
          const created=await storage.compareAndPut('migration-choice',null,{
            format:'curioid-echonoise-migration-choice',
            version:1,
            choice:'fresh',
          });
          if(!created){
            const latestBundle=await storage.getRecord('legacy-migration-bundle');
            const latestChoice=await storage.getRecord('migration-choice');
            if(latestBundle&&parseEchonoiseMigrationBundle(latestBundle.payload)){
              finishMigrationReload('A previous import was completed in another tab. Reloading that workspace.');
              return;
            }
            if(!latestChoice||!isRecord(latestChoice.payload)||latestChoice.payload.format!=='curioid-echonoise-migration-choice'||
              latestChoice.payload.version!==1||latestChoice.payload.choice!=='fresh'){
              throw new Error('A concurrent migration choice could not be verified.');
            }
          }
          const readBack=await storage.getRecord('migration-choice');
          if(!readBack||readBack.ownerAppId!==OWNER||readBack.namespace!==NAMESPACE||readBack.schemaVersion!==1||
            !isRecord(readBack.payload)||readBack.payload.format!=='curioid-echonoise-migration-choice'||
            readBack.payload.version!==1||readBack.payload.choice!=='fresh'){
            throw new Error('The fresh-workspace choice failed owner/schema/payload read-back.');
          }
          finishMigrationReload('Fresh workspace selected. The previous eleven source records are unchanged.');
        }catch(error){
          migrationImportButton.disabled=false;
          migrationFreshButton.disabled=false;
          setEarlyStatus('A fresh workspace could not be created. Your previous records remain untouched. '+String((error as Error)?.message||error).slice(0,140),'bad');
        }
      };
      const bundleRecord=await storage.getRecord('legacy-migration-bundle');
      const choiceRecord=await storage.getRecord('migration-choice');
      const storedBundle=bundleRecord?parseEchonoiseMigrationBundle(bundleRecord.payload):null;
      const validFreshChoice=Boolean(choiceRecord&&isRecord(choiceRecord.payload)&&
        choiceRecord.payload.format==='curioid-echonoise-migration-choice'&&choiceRecord.payload.version===1&&choiceRecord.payload.choice==='fresh');
      if(storedBundle){
        legacyValues=storedBundle;
      }else if(validFreshChoice){
        // An explicit fresh choice safely bypasses any stale or malformed recovery bundle.
        // The bundle remains intact for manual recovery and is never overwritten.
        legacyValues=emptyEchonoiseLegacyValues();
      }else if(bundleRecord){
        migrationMessage.textContent='An existing Echonoise recovery bundle is invalid and has been preserved. You can start a fresh workspace without importing it; the invalid bundle and all eleven original keys will remain untouched.';
        hideWorkspace();
        setEarlyStatus('The Echonoise recovery bundle is invalid. Import is disabled; a fresh workspace is still available.','bad');
        migrationImportButton.disabled=true;
        migrationFreshButton.disabled=false;
        migrationFreshButton.addEventListener('click',()=>{void startFreshMigration();},{signal:context.signal});
        return{pause:()=>{},resume:()=>{},save:async()=>{},dispose:migrationCleanup};
      }else{
        try{
          const snapshot=readEchonoiseLegacyValues();
          if(LEGACY_KEYS.some(key=>snapshot[key]!==null)){
            migrationPanel.hidden=false;
            migrationMessage.textContent='Eleven original save keys were found across your session, songbook, lexicon studies, sound palettes, arcade records and preferences. Import all five owner stores together, or start fresh. The original keys will remain unchanged.';
            hideWorkspace();
            setEarlyStatus('Previous Echonoise records found. Review the import choice before opening the workstation.');
            let plan:OwnerMigrationPlan|null=null;
            let preview:OwnerMigrationPreview|null=null;
            try{
              plan=createEchonoiseMigrationPlan(storage);
              preview=await previewOwnerMigration(plan,echonoiseLegacySnapshot(snapshot));
              if(preview.destinationSnapshot){
                const concurrentBundle=parseEchonoiseMigrationBundle(preview.destinationSnapshot.payload);
                if(!concurrentBundle)throw new Error('A concurrent Echonoise bundle is invalid and has been preserved.');
                legacyValues=concurrentBundle;
                for(const element of appContent()){element.hidden=false;element.inert=false;}
                migrationPanel.hidden=true;
                setEarlyStatus('A complete Echonoise migration bundle was created in another tab. The saved workspace is being recovered.','good');
              }
            }catch(error){
              plan=null;preview=null;
              migrationImportButton.disabled=true;
              migrationMessage.textContent='The original bundle could not be prepared safely: '+String((error as Error)?.message||error)+'. The original data remains untouched. You can start a fresh workspace without importing it.';
              setEarlyStatus('Legacy Echonoise data needs recovery before import. The source keys were not changed.','bad');
            }
            if(migrationPanel.hidden===false){
              migrationImportButton.disabled=!plan||!preview;
              migrationFreshButton.disabled=false;
              const doImport=async()=>{
                if(migrationDisposed||!plan||!preview)return;
                migrationImportButton.disabled=true;
                migrationFreshButton.disabled=true;
                setEarlyStatus('Checking all eleven original keys and saving the recovery snapshot...');
                try{
                  const result=await executeOwnerMigration(plan,preview,{
                    approved:true,
                    readSourceSnapshot:async()=>echonoiseLegacySnapshot(readEchonoiseLegacyValues()),
                    persistSafetySnapshot:persistMigrationSafetySnapshot,
                  });
                  const verified=await storage.getRecord('legacy-migration-bundle');
                  const parsed=verified?parseEchonoiseMigrationBundle(verified.payload):null;
                  if(!verified||verified.ownerAppId!==OWNER||verified.namespace!==NAMESPACE||verified.schemaVersion!==1||
                    verified.updatedAt!==result.record.updatedAt||!parsed){
                    throw new Error('The complete Echonoise bundle failed owner/schema/revision read-back.');
                  }
                  finishMigrationReload('All five Echonoise stores were imported and verified. A same-owner rollback copy was saved; every original key is unchanged.');
                }catch(error){
                  const message=error instanceof Error?error.message:'Unknown migration error.';
                  const stale=/source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
                  migrationImportButton.disabled=stale;
                  migrationFreshButton.disabled=false;
                  migrationMessage.textContent=stale
                    ?'One or more original records changed after review. Reload to review the latest values, or start fresh; nothing was overwritten.'
                    :'The import did not complete. All original records remain unchanged. You can retry or start fresh. '+message;
                  setEarlyStatus(stale?'Original Echonoise data changed after review.':'Echonoise import was not completed.', 'bad');
                }
              };
              migrationImportButton.addEventListener('click',()=>{void doImport();},{signal:context.signal});
              migrationFreshButton.addEventListener('click',()=>{void startFreshMigration();},{signal:context.signal});
              return{pause:()=>{},resume:()=>{},save:async()=>{},dispose:migrationCleanup};
            }
          }else{
            legacyValues=snapshot;
          }
        }catch(error){
          migrationMessage.textContent='Legacy Echonoise storage could not be read safely. You can start a fresh workspace; the original records will remain untouched. '+String((error as Error)?.message||error).slice(0,120);
          hideWorkspace();
          migrationImportButton.disabled=true;
          migrationFreshButton.disabled=false;
          setEarlyStatus('Legacy records could not be read. Import is disabled; a fresh workspace is available.','bad');
          migrationFreshButton.addEventListener('click',()=>{void startFreshMigration();},{signal:context.signal});
          return{pause:()=>{},resume:()=>{},save:async()=>{},dispose:migrationCleanup};
        }
      }
      const getLegacyValue=(key:string):string|null=>legacyValues[key]??null;
      const analysis=$('[data-echo-analysis]')!;
      let state=defaultState();
      let legacyArchive:unknown=null;
      let sessionRecord:StoredRecord|null=null;
      let songRecord:StoredRecord|null=null;
      let lexiconRecord:StoredRecord|null=null;
      let arcadeRecord:StoredRecord|null=null;
      let preferenceRecord:StoredRecord|null=null;
      let songs:SongRecord[]=[];
      let studies:JsonRecord[]=[];
      let palettes:JsonRecord[]=[];
      let disposed=false,paused=false,playing=false,step=0,arrangementBar=0,stepTimer=0;
      let audioContext:AudioContext|null=null,master:GainNode|null=null,mixBus:GainNode|null=null;
      let vocalNotes:VocalNote[]=[],vocalNodes=new Set<AudioScheduledSourceNode>(),voicebankSampleNodes=new Set<AudioBufferSourceNode>(),vocalPlaybackTimer=0;
      const voicebank={
        name:'',files:new Map<string,File>(),aliases:new Map<string,VoicebankAlias>(),
        buffers:new Map<File,DecodedVoicebankSample>(),decodedBytes:0,stats:{files:0,aliases:0,loaded:0},
      };
      let voicebankImportGeneration=0;
      let delaySend:GainNode|null=null,delayNode:DelayNode|null=null,delayFeedback:GainNode|null=null;
      let echoFilter:BiquadFilterNode|null=null,echoShaper:WaveShaperNode|null=null,echoWet:GainNode|null=null,dryGain:GainNode|null=null;
      let activeNodes=new Set<AudioScheduledSourceNode>();
      let saveQueue=Promise.resolve();
      let pendingSaveTimer=0;
      const setStatus=(message:string,tone='normal')=>{if(status){status.textContent=message;status.dataset.tone=tone;}};
      const setVocalStatus=(message:string)=>{const node=$('[data-echo-vocal-status]');if(node)node.textContent=message;};
      const stopVocal=()=>{
        if(vocalPlaybackTimer){window.clearTimeout(vocalPlaybackTimer);vocalPlaybackTimer=0;}
        vocalNodes.forEach(node=>{activeNodes.delete(node);try{node.stop();node.disconnect();}catch{}});
        vocalNodes.clear();
        voicebankSampleNodes.forEach(node=>{try{node.stop();node.disconnect();}catch{}});
        voicebankSampleNodes.clear();
        const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=vocalNotes.length===0;
        const stop=$('[data-echo-vocal-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=true;
      };
      const setVoicebankStatus=(message:string,tone='normal')=>{
        const node=$('[data-echo-vb-status]');if(node){node.textContent=message;node.dataset.tone=tone;}
      };
      const syncVoicebankUI=()=>{
        const summary=$('[data-echo-vb-summary]');if(summary)summary.textContent=voicebank.name?voicebank.name.toUpperCase()+' / READY':'NO BANK LOADED';
        const files=$('[data-echo-vb-files]');if(files)files.textContent=String(voicebank.stats.files);
        const aliases=$('[data-echo-vb-aliases]');if(aliases)aliases.textContent=String(voicebank.stats.aliases);
        const loaded=$('[data-echo-vb-loaded]');if(loaded)loaded.textContent=String(voicebank.stats.loaded);
      };
      const normalizeVoicePath=(value:string)=>String(value||'').replace(/\\/g,'/').replace(/^\.\//,'').replace(/^\/+/, '').replace(/\/+/g,'/').toLowerCase();
      const normalizeVoicePhone=(value:string)=>String(value||'').trim().toUpperCase().replace(/[012]$/,'');
      const isArpabetVowel=(phone:string)=>Object.hasOwn(VOWEL_FORMANTS,normalizeVoicePhone(phone));
      const VOICEBANK_STOPS=new Set(['P','B','T','D','K','G','CH','JH']);
      const VOICEBANK_FRICATIVES=new Set(['F','V','TH','DH','S','Z','SH','ZH','HH']);
      const VOICEBANK_SONORANTS=new Set(['M','N','NG','L','R','W','Y']);
      const VOICEBANK_VOICED=new Set(['V','DH','Z','ZH','B','D','G','JH','M','N','NG','L','R','W','Y']);
      const VOICEBANK_DIPHTHONG_TARGETS:Record<string,string>={AW:'UW',AY:'IY',EY:'IY',OW:'UW',OY:'IH'};
      let vocalFallbackNoise:AudioBuffer|null=null;
      const allocateVoicebankPhonemeDurations=(phones:string[],totalDuration:number,stress=0)=>{
        if(!phones.length||totalDuration<=0)return [];
        const weights=phones.map(phone=>{
          const id=normalizeVoicePhone(phone);
          if(isArpabetVowel(id))return /1$/.test(String(phone))?1.8:stress===1?1.7:1.55;
          if(VOICEBANK_STOPS.has(id))return .45;
          if(VOICEBANK_FRICATIVES.has(id))return .65;
          if(VOICEBANK_SONORANTS.has(id))return .82;
          return .55;
        });
        const minimum=Math.min(.024,Math.max(.009,totalDuration/(phones.length*2.5)));
        const floors=phones.map(phone=>minimum*(isArpabetVowel(phone)?1.55:1));
        const floorTotal=floors.reduce((sum,value)=>sum+value,0),weightTotal=weights.reduce((sum,value)=>sum+value,0)||phones.length;
        if(floorTotal>=totalDuration)return floors.map(value=>value*totalDuration/floorTotal);
        return floors.map((value,index)=>value+(totalDuration-floorTotal)*(weights[index]??1)/weightTotal);
      };
      const getVocalFallbackNoise=()=>{
        if(vocalFallbackNoise)return vocalFallbackNoise;
        if(!audioContext)throw new Error('Audio is not available.');
        const length=Math.max(2048,Math.floor(audioContext.sampleRate*.35)),buffer=audioContext.createBuffer(1,length,audioContext.sampleRate),data=buffer.getChannelData(0);
        let seed=0x6d2b79f5;
        for(let index=0;index<length;index++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;data[index]=((seed>>>0)/2147483648)-1;}
        vocalFallbackNoise=buffer;return buffer;
      };
      const playSyntheticVocalPhone=(phone:string,midi:number,when:number,duration:number,stress=0)=>{
        const ctx=audioContext,bus=mixBus;if(!ctx||!bus||duration<=.006)return false;
        const id=normalizeVoicePhone(phone),voiceIndex=2,level=state.levels[voiceIndex]??.78;
        const articulation=Math.max(0,Math.min(100,state.vocalArticulation))/100;
        const envelope=ctx.createGain(),panner=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
        if(panner){panner.pan.value=state.pan[voiceIndex]??0;envelope.connect(panner);panner.connect(bus);}else envelope.connect(bus);
        const peak=.095*level*(.72+articulation*.38)*(stress===1?1.08:stress===2?1:.88);
        const cleanup=(sources:AudioScheduledSourceNode[],nodes:AudioNode[])=>{
          const dispose=()=>{sources.forEach(source=>{activeNodes.delete(source);vocalNodes.delete(source);try{source.disconnect();}catch{}});nodes.forEach(node=>{try{node.disconnect();}catch{}});};
          return dispose;
        };
        if(isArpabetVowel(id)){
          const source=ctx.createOscillator(),formants:[number,number,number]=VOWEL_FORMANTS[id]??[520,1190,2390],filters:AudioNode[]=[];
          source.type='sawtooth';source.frequency.setValueAtTime(midiFrequency(midi),when);
          const target:[number,number,number]=VOWEL_FORMANTS[VOICEBANK_DIPHTHONG_TARGETS[id]??'']??formants;
          formants.forEach((frequency,index)=>{
            const filter=ctx.createBiquadFilter(),branch=ctx.createGain();
            filter.type='bandpass';filter.Q.value=[4.2,5.1,4.1][index]??4;
            filter.frequency.setValueAtTime(Math.max(180,Math.min(ctx.sampleRate*.45,frequency)),when);
            if(duration>.12&&target[index]!==frequency)filter.frequency.setTargetAtTime(Math.max(180,Math.min(ctx.sampleRate*.45,target[index]??frequency)),when+duration*.28,Math.max(.035,duration*.18));
            branch.gain.value=[.88,.5,.26][index]??.2;source.connect(filter);filter.connect(branch);branch.connect(envelope);filters.push(filter,branch);
          });
          envelope.gain.setValueAtTime(.0001,when);envelope.gain.linearRampToValueAtTime(peak,when+Math.min(.035,duration*.16));
          envelope.gain.setTargetAtTime(.0001,when+Math.max(.025,duration-.04),.035);
          const sources:AudioScheduledSourceNode[]=[source],nodes:AudioNode[]=[envelope,...filters,...(panner?[panner]:[])],dispose=cleanup(sources,nodes);
          source.onended=dispose;source.start(when);source.stop(when+duration+.04);activeNodes.add(source);vocalNodes.add(source);return true;
        }
        const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),noiseBuffer=getVocalFallbackNoise();
        noise.buffer=noiseBuffer;noise.loop=true;
        const isStop=VOICEBANK_STOPS.has(id),isFricative=VOICEBANK_FRICATIVES.has(id),isSonorant=VOICEBANK_SONORANTS.has(id);
        const frequency=isFricative?({S:6900,Z:6500,SH:3900,ZH:3600,TH:3300,DH:2800,F:4700,V:4400,HH:2100}[id]??3900):
          isStop?({P:1700,B:1250,T:2600,D:1900,K:2100,G:1600,CH:4700,JH:4300}[id]??1800):
          ({M:540,N:920,NG:1080,L:1450,R:1650,W:980,Y:2200}[id]??1250);
        filter.type=isFricative?'bandpass':isStop?'highpass':'lowpass';
        filter.frequency.value=Math.max(250,Math.min(ctx.sampleRate*.44,frequency));
        filter.Q.value=isFricative?1.65:isStop?1.1:2.6;noise.connect(filter);filter.connect(envelope);
        let tone:OscillatorNode|null=null,toneFilter:BiquadFilterNode|null=null;
        if(isSonorant||VOICEBANK_VOICED.has(id)){
          tone=ctx.createOscillator();tone.type='triangle';tone.frequency.setValueAtTime(midiFrequency(midi),when);
          toneFilter=ctx.createBiquadFilter();toneFilter.type='lowpass';toneFilter.frequency.value=isSonorant?({M:1050,N:1480,NG:1650,L:2400,R:2050,W:1400,Y:2600}[id]??1650):2450;
          tone.connect(toneFilter);toneFilter.connect(envelope);
        }
        const actual=Math.max(.012,Math.min(duration,isStop?.054:duration));
        const attack=isStop?.0015:isFricative?.006:.009;
        envelope.gain.setValueAtTime(.0001,when);envelope.gain.linearRampToValueAtTime(peak*(isFricative?.78:1),when+Math.min(attack,actual*.35));
        envelope.gain.setTargetAtTime(.0001,when+Math.max(.01,actual-.012),isStop?.009:.024);
        const sources:AudioScheduledSourceNode[]=[noise,...(tone?[tone]:[])],nodes:AudioNode[]=[filter,envelope,...(toneFilter?[toneFilter]:[]),...(panner?[panner]:[])],dispose=cleanup(sources,nodes);
        noise.onended=dispose;tone&&(tone.onended=()=>{activeNodes.delete(tone!);vocalNodes.delete(tone!);try{tone!.disconnect();}catch{}});
        const offset=Math.random()*Math.max(.001,noiseBuffer.duration-.04);
        noise.start(when,offset);noise.stop(when+actual+.02);
        if(tone){tone.start(when);tone.stop(when+actual+.025);}
        sources.forEach(source=>{activeNodes.add(source);vocalNodes.add(source);});return true;
      };
      const parseVoicebankAliasOverrides=()=>{
        const map=new Map<string,string>();
        for(const line of state.vocalAliasOverrides.slice(0,60000).split(/\r?\n/)){
          const separator=line.indexOf('=');if(separator<1)continue;
          const key=line.slice(0,separator).trim().toLowerCase(),alias=line.slice(separator+1).trim().toLowerCase();
          if(key&&alias&&key.length<=120&&alias.length<=120)map.set(key,alias);
          if(map.size>=2000)break;
        }
        return map;
      };
      const importVoicebank=async(selected:FileList|File[])=>{
        const generation=++voicebankImportGeneration;stopVocal();
        const files=Array.from(selected||[]);
        if(!files.length)throw new Error('Choose an oto.ini and its matching WAV samples.');
        if(files.length>2500)throw new Error('The selection exceeds 2,500 files. Import one singer bank at a time.');
        const totalBytes=files.reduce((sum,file)=>sum+Number(file.size||0),0);
        if(totalBytes>512*1024*1024)throw new Error('The selected files exceed the 512 MB total import limit.');
        const metadata=files.filter(file=>/(?:^|\/)oto\.ini$/i.test(normalizeVoicePath(file.webkitRelativePath||file.name)));
        if(!metadata.length)throw new Error('No oto.ini was selected. Choose the UTAU/OpenUtau metadata file and matching WAV recordings together.');
        if(metadata.length>32)throw new Error('The selection contains more than 32 oto.ini files. Import one bank or a smaller sub-bank set.');
        const metadataBytes=metadata.reduce((sum,file)=>sum+Number(file.size||0),0);
        if(metadata.some(file=>file.size>5*1024*1024)||metadataBytes>16*1024*1024)throw new Error('oto.ini metadata is limited to 5 MB per file and 16 MB combined.');
        const audioFiles=files.filter(file=>/\.(?:wav|wave)$/i.test(file.name));
        if(!audioFiles.length)throw new Error('No WAV recordings were selected with oto.ini.');
        if(audioFiles.some(file=>file.size>32*1024*1024))throw new Error('A WAV sample exceeds the 32 MB per-file limit. Choose a smaller sample set.');
        setVoicebankStatus('PARSING OTO.INI / PREVIOUS BANK PRESERVED');
        const byPath=new Map<string,File>(),byBasename=new Map<string,File|null>();
        for(const file of audioFiles){
          const full=normalizeVoicePath(file.webkitRelativePath||file.name),base=normalizeVoicePath(file.name).split('/').pop()||file.name;
          byPath.set(full,file);
          if(byBasename.has(base))byBasename.set(base,null);else byBasename.set(base,file);
        }
        const nextAliases=new Map<string,VoicebankAlias>(),nextFiles=new Map<string,File>();
        for(const file of audioFiles)nextFiles.set(normalizeVoicePath(file.webkitRelativePath||file.name),file);
        let parsedLines=0;
        for(const ini of metadata){
          if(generation!==voicebankImportGeneration)throw new DOMException('Voicebank import was superseded.','AbortError');
          const text=await ini.text(),iniPath=normalizeVoicePath(ini.webkitRelativePath||ini.name);
          const parent=iniPath.includes('/')?iniPath.slice(0,iniPath.lastIndexOf('/')+1):'';
          for(const line of text.split(/\r?\n/)){
            parsedLines++;if(parsedLines>100000)throw new Error('The combined oto.ini files exceed 100,000 lines.');
            if(line.length>1024)continue;
            const separator=line.indexOf('=');if(separator<1)continue;
            const filename=line.slice(0,separator).trim(),parts=line.slice(separator+1).split(',');
            const alias=(parts[0]||'').trim();if(!filename||!alias||alias.length>120)continue;
            const normalizedFilename=normalizeVoicePath(filename),basename=normalizedFilename.split('/').pop()||'';
            const file=byPath.get(normalizeVoicePath(parent+filename))||byPath.get(normalizedFilename)||byBasename.get(basename)||null;
            if(!file)continue;
            const number=(index:number,min:number,max:number)=>{
              const raw=Number.parseFloat(parts[index]||'0');return Math.max(min,Math.min(max,Number.isFinite(raw)?raw:0));
            };
            nextAliases.set(alias.toLowerCase(),{
              alias,file,filename:boundedText(filename,256),offset:number(1,-60000,600000),
              consonant:number(2,0,600000),cutoff:number(3,-600000,600000),
              preutterance:number(4,0,1000),overlap:number(5,0,1000),
            });
            if(nextAliases.size>25000)throw new Error('The voicebank exceeds the 25,000 alias safety limit.');
          }
        }
        if(generation!==voicebankImportGeneration)throw new DOMException('Voicebank import was superseded.','AbortError');
        if(!nextAliases.size)throw new Error('No oto.ini aliases matched the selected WAV files. Select the matching recordings together with the metadata.');
        const first=metadata[0];if(!first)throw new Error('No oto.ini metadata file was selected.');
        const relative=normalizeVoicePath(first.webkitRelativePath||first.name);
        const nextName=relative.includes('/')?relative.slice(0,relative.lastIndexOf('/')):audioFiles[0]?.name.replace(/\.(?:wav|wave)$/i,'')||'Imported singer';
        voicebank.name=boundedText(nextName,64)||'Imported singer';
        voicebank.files=nextFiles;voicebank.aliases=nextAliases;voicebank.buffers=new Map();voicebank.decodedBytes=0;
        voicebank.stats={files:audioFiles.length,aliases:nextAliases.size,loaded:0};
        syncVoicebankUI();setVoicebankStatus('BANK READY / '+voicebank.name+' / '+nextAliases.size+' ALIASES / LOCAL ONLY','good');
      };
      const unloadVoicebank=()=>{
        voicebankImportGeneration++;stopVocal();voicebank.name='';voicebank.files.clear();voicebank.aliases.clear();
        voicebank.buffers.clear();voicebank.decodedBytes=0;voicebank.stats={files:0,aliases:0,loaded:0};syncVoicebankUI();
        const picker=$('[data-echo-voicebank-files]') as HTMLInputElement|null;if(picker)picker.value='';
        setVoicebankStatus('VOICEBANK UNLOADED / LOCAL SAMPLE MEMORY RELEASED');
      };
      const decodeVoiceSample=async(file:File):Promise<AudioBuffer>=>{
        const cached=voicebank.buffers.get(file);if(cached)return cached.buffer;
        if(!audioContext)throw new Error('Web Audio is not available.');
        if(file.size>32*1024*1024)throw new Error('This WAV exceeds the per-sample decode limit.');
        if(voicebank.decodedBytes+file.size>128*1024*1024)throw new Error('This session has reached the 128 MB decoded-sample memory limit.');
        const buffer=await audioContext.decodeAudioData(await file.arrayBuffer());
        const decodedBytes=buffer.length*buffer.numberOfChannels*4;
        if(voicebank.decodedBytes+decodedBytes>128*1024*1024)throw new Error('Decoded audio would exceed the 128 MB session memory limit.');
        voicebank.decodedBytes+=decodedBytes;
        voicebank.buffers.set(file,{buffer,bytes:decodedBytes});voicebank.stats.loaded=voicebank.buffers.size;syncVoicebankUI();return buffer;
      };
      const resolveVoiceAlias=(phones:string[],previousVowel:string,custom:Map<string,string>)=>{
        const aliases=voicebank.aliases,context=normalizeVoicePhone(previousVowel);
        const directPhones=phones.slice(0,Math.min(3,phones.length)).map(normalizeVoicePhone),directCandidates=[directPhones.join(' '),directPhones.join('')];
        for(const candidate of directCandidates){const mapped=custom.get(candidate.toLowerCase()),entry=mapped?aliases.get(mapped):null;if(entry)return{entry,count:directPhones.length};}
        const lookup=(candidate:string)=>{
          const key=candidate.trim().toLowerCase();if(!key)return null;
          const mapped=custom.get(key);if(mapped&&aliases.has(mapped))return aliases.get(mapped)||null;
          return aliases.get(key)||null;
        };
        for(let count=Math.min(3,phones.length);count>=1;count--){
          const group=phones.slice(0,count).map(normalizeVoicePhone),spaced=group.join(' '),joined=group.join('');
          const candidates:string[]=[];
          if(context&&isArpabetVowel(context))candidates.push(context+' '+spaced,context+joined,context+' '+joined,context+' '+group[0]);
          candidates.push(spaced,joined);
          for(const candidate of candidates){const entry=lookup(candidate);if(entry)return{entry,count};}
        }
        const first=normalizeVoicePhone(phones[0]||'');
        for(const candidate of [first,'-'+first.toLowerCase(),' '+first.toLowerCase()]){
          const entry=lookup(candidate);if(entry)return{entry,count:1};
        }
        return null;
      };

      const playVoicebankSample=(entry:VoicebankAlias,midi:number,when:number,duration:number,isVowel:boolean,velocity=1)=>{
        const ctx=audioContext,bus=mixBus,decoded=voicebank.buffers.get(entry.file);
        if(!ctx||!bus||!decoded||duration<=.006)return false;
        const buffer=decoded.buffer,source=ctx.createBufferSource(),gain=ctx.createGain(),pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
        source.buffer=buffer;
        const offset=Math.max(0,Math.min(Math.max(0,buffer.duration-.025),entry.offset/1000));
        const requestedEnd=entry.cutoff<0?buffer.duration+entry.cutoff/1000:entry.cutoff>0?entry.cutoff/1000:buffer.duration;
        const end=Math.min(buffer.duration,Math.max(offset+.02,requestedEnd));
        const rate=Math.max(.5,Math.min(2,Math.pow(2,(midi-state.vocalRootPitch)/12)));
        const preutterance=Math.max(0,Math.min(.25,entry.preutterance/1000)),scheduledAt=Math.max(ctx.currentTime+.004,when-preutterance);
        source.playbackRate.setValueAtTime(rate,scheduledAt);
        const consonantEnd=Math.min(end-.01,offset+Math.max(0,entry.consonant)/1000);
        const availableDuration=Math.max(.01,(end-offset)/rate);
        if(isVowel&&duration>availableDuration*.92&&end-offset>.08&&consonantEnd<end-.04){
          source.loop=true;source.loopStart=Math.max(offset+.01,consonantEnd);source.loopEnd=end;
        }
        const voiceIndex=2,voiceLevel=state.levels[voiceIndex]??.78,articulation=Math.max(0,Math.min(100,state.vocalArticulation))/100;
        const peak=.11*voiceLevel*velocity*Math.min(1.16,.72+articulation*.42);
        const overlapFade=Math.max(.006,Math.min(.05,entry.overlap/1000||.012)),attackAt=Math.max(scheduledAt+.004,Math.min(when+.025,scheduledAt+overlapFade));
        gain.gain.setValueAtTime(.0001,scheduledAt);gain.gain.linearRampToValueAtTime(Math.max(.001,peak),attackAt);
        gain.gain.setTargetAtTime(.0001,when+Math.max(.035,duration-.045),Math.max(.018,.035+(100-state.vocalArticulation)/100*.035));
        source.connect(gain);if(pan){pan.pan.value=state.pan[voiceIndex]??0;gain.connect(pan);pan.connect(bus);}else gain.connect(bus);
        let vibrato:OscillatorNode|null=null,depth:GainNode|null=null;
        if(isVowel&&duration>.25&&state.vocalVibrato>1){
          vibrato=ctx.createOscillator();depth=ctx.createGain();vibrato.frequency.value=4.8;
          depth.gain.value=rate*(state.vocalVibrato/100)*.012;
          vibrato.connect(depth);depth.connect(source.playbackRate);
          vibrato.onended=()=>{activeNodes.delete(vibrato!);vocalNodes.delete(vibrato!);try{vibrato!.disconnect();depth?.disconnect();}catch{}};
          vibrato.start(scheduledAt+.04);vibrato.stop(when+duration+.06);activeNodes.add(vibrato);vocalNodes.add(vibrato);
        }
        source.onended=()=>{voicebankSampleNodes.delete(source);try{source.disconnect();gain.disconnect();pan?.disconnect();}catch{}};
        source.start(scheduledAt,offset);source.stop(when+duration+.09);voicebankSampleNodes.add(source);return true;
      };
      const singVoicebank=async()=>{
        const generation=voicebankImportGeneration,ctx=audioContext;if(!ctx||!mixBus||!voicebank.aliases.size)return false;
        const custom=parseVoicebankAliasOverrides();
        const queue:Array<{entry:VoicebankAlias|null;note:VocalNote;phones:string[];at:number;duration:number;isVowel:boolean}>=[];
        const requiredFiles=new Set<File>();let totalDuration=0,previousVowel='';
        for(const note of vocalNotes){
          const phones=note.phones.length?note.phones.slice():[note.vowel],durations=allocateVoicebankPhonemeDurations(phones,note.duration,note.stress);
          let index=0,local=0;
          while(index<phones.length){
            const resolved=resolveVoiceAlias(phones.slice(index),previousVowel,custom),count=resolved?Math.max(1,Math.min(phones.length-index,resolved.count)):1;
            const group=phones.slice(index,index+count),duration=durations.slice(index,index+count).reduce((sum,value)=>sum+value,0);
            const entry=resolved?.entry||null,isVowel=group.some(isArpabetVowel);
            if(entry)requiredFiles.add(entry.file);
            queue.push({entry,note,phones:group,at:note.start+local,duration,isVowel});
            group.forEach(phone=>{if(isArpabetVowel(phone))previousVowel=normalizeVoicePhone(phone);});
            local+=duration;index+=count;
          }
          if(note.phraseBreak)previousVowel='';
          totalDuration=Math.max(totalDuration,note.start+note.duration);
        }
        const failedFiles=new Set<File>();
        for(const file of requiredFiles){
          if(generation!==voicebankImportGeneration)throw new Error('Voicebank changed while samples were loading. Play again.');
          try{await decodeVoiceSample(file);}catch{failedFiles.add(file);}
        }
        if(generation!==voicebankImportGeneration)throw new Error('Voicebank changed while samples were loading. Play again.');
        const started=ctx.currentTime+.06;let played=0,synthetic=0;
        for(const item of queue){
          const when=started+item.at;
          if(item.entry&&!failedFiles.has(item.entry.file)){
            if(playVoicebankSample(item.entry,item.note.midi,when,item.duration,item.isVowel,item.note.stress===1?1.1:item.note.stress===2?1:.94))played++;
          }else{
            const parts=allocateVoicebankPhonemeDurations(item.phones,item.duration,item.note.stress);let offset=0;
            item.phones.forEach((phone,index)=>{
              if(playSyntheticVocalPhone(phone,item.note.midi,when+offset,parts[index]??item.duration/Math.max(1,item.phones.length),item.note.stress))synthetic++;
              offset+=parts[index]??0;
            });
          }
        }
        const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=true;
        const stop=$('[data-echo-vocal-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=false;
        setVocalStatus(played?'VOICEBANK SINGING / '+played+' SAMPLES'+(synthetic?' / '+synthetic+' PHONETIC FALLBACKS':''):'VOICEBANK PHONETIC SYNTHESIS / '+synthetic+' FALLBACK PHONEMES');
        vocalPlaybackTimer=window.setTimeout(()=>{vocalPlaybackTimer=0;stopVocal();setVocalStatus('VOICE COMPLETE / LOCAL VOICEBANK');},Math.max(250,(totalDuration+.22)*1000));
        return queue.length>0;
      };
      const readPayload=(raw:string|null)=>parseLegacy(raw);
      const legacyState=readPayload(getLegacyValue(LEGACY.session));
      const migrateSlot=async(id:string,payload:JsonValue|null):Promise<StoredRecord|null>=>{
        const current=await storage.getRecord(id);
        if(current)return current;
        if(payload===null)return null;
        const created=await storage.compareAndPut(id,null,payload);
        return created??storage.getRecord(id);
      };
      const oldState=legacyState;
      const oldEcho=readPayload(getLegacyValue(LEGACY.oldEcho));
      const oldChoir=readPayload(getLegacyValue(LEGACY.oldChoir));
      const oldSongbook=readPayload(getLegacyValue(LEGACY.songs));
      const oldStudies=readPayload(getLegacyValue(LEGACY.studies));
      const oldArcade=readPayload(getLegacyValue(LEGACY.arcade));
      const oldPalettes=readPayload(getLegacyValue(LEGACY.palettes));
      const oldTheme=getLegacyValue(LEGACY.theme);
      const oldMuted=getLegacyValue(LEGACY.muted);
      const oldVolume=getLegacyValue(LEGACY.volume);
      const oldAudioSet=getLegacyValue(LEGACY.audioSet);
      try{
        const hasLegacySession=oldState!==null||oldEcho!==null||oldChoir!==null;
        const fallbackState=oldState!==null?oldState:(Array.isArray(oldEcho)?{pattern:oldEcho,patternBanks:{A:oldEcho},selectedPattern:'A'}:{});
        const normalizedLegacyState=normalizeState(fallbackState);
        if(Array.isArray(oldChoir)&&(!isRecord(fallbackState)||!Array.isArray(fallbackState.voices)))normalizedLegacyState.voices=Array.from({length:5},(_,index)=>oldChoir[index]===true);
        const sessionArchive=safeJson({session:oldState,legacyEchoPatterns:oldEcho,legacyChoirVoices:oldChoir});
        sessionRecord=await migrateSlot('session',hasLegacySession?{format:'curioid-echonoise-session-v2',state:safeJson(normalizedLegacyState),legacyArchive:sessionArchive}:null);
        const currentState=sessionRecord?.payload;
        if(isRecord(currentState)&&isRecord(currentState.state)){state=normalizeState(currentState.state);legacyArchive=currentState.legacyArchive??null;}
        songRecord=await migrateSlot('songbook',Array.isArray(oldSongbook)?{format:'curioid-echonoise-songbook-v2',songs:safeJson(sanitizeSongs(oldSongbook)),legacyArchive:safeJson(oldSongbook)}:null);
        const songPayload=songRecord?.payload;
        if(isRecord(songPayload)&&Array.isArray(songPayload.songs))songs=sanitizeSongs(songPayload.songs);
        lexiconRecord=await migrateSlot('lexicon',Array.isArray(oldStudies)||Array.isArray(oldPalettes)?{format:'curioid-echonoise-lexicon-v2',studies:safeJson(Array.isArray(oldStudies)?oldStudies.slice(0,40):[]),palettes:safeJson(Array.isArray(oldPalettes)?oldPalettes.slice(0,20):[]),legacyArchive:{studies:safeJson(oldStudies),palettes:safeJson(oldPalettes)}}:null);
        const lexPayload=lexiconRecord?.payload;
        if(isRecord(lexPayload)){studies=Array.isArray(lexPayload.studies)?lexPayload.studies.filter((item):item is JsonRecord=>item!==null&&typeof item==='object'&&!Array.isArray(item)).slice(0,40):[];palettes=Array.isArray(lexPayload.palettes)?lexPayload.palettes.filter((item):item is JsonRecord=>item!==null&&typeof item==='object'&&!Array.isArray(item)).slice(0,20):[];}
        arcadeRecord=await migrateSlot('arcade',isRecord(oldArcade)?{format:'curioid-echonoise-arcade-v1',stats:safeJson(oldArcade),legacyArchive:safeJson(oldArcade)}:null);
        preferenceRecord=await migrateSlot('preferences',oldTheme!==null||oldMuted!==null||oldVolume!==null||oldAudioSet!==null?{
          format:'curioid-echonoise-preferences-v1',
          theme:['neon','violet','amber'].includes(oldTheme||'')?oldTheme:'neon',
          muted:oldAudioSet==='on'?oldMuted!=='0':true,
          masterVolume:Math.max(0,Math.min(1,((oldVolume===null?78:(Number.isFinite(Number(oldVolume))?Number(oldVolume):78))/100))),
        }:null);
        if(isRecord(preferenceRecord?.payload)){
          const preferences=preferenceRecord.payload;
          state.theme=['neon','violet','amber'].includes(String(preferences.theme))?String(preferences.theme):state.theme;
          state.muted=preferences.muted===true;
          state.masterVolume=Math.max(0,Math.min(1,Number.isFinite(Number(preferences.masterVolume))?Number(preferences.masterVolume):.78));
        }
      }catch(error){
        setStatus('Recovery warning: '+String((error as Error)?.message||error).slice(0,180),'bad');
      }
      const writeRecord=async(id:string,current:StoredRecord|null,payload:JsonValue):Promise<StoredRecord>=>{
        const saved=await storage.compareAndPut(id,current?.updatedAt??null,payload);
        if(!saved)throw new Error('A newer Echonoise copy was saved in another tab. This session is now read-only; reload before editing.');
        return saved;
      };
      const queueRecord=(job:()=>Promise<void>)=>{
        const operation=saveQueue.then(job);
        saveQueue=operation.catch(error=>{setStatus('SAVE CONFLICT / '+String((error as Error)?.message||error).slice(0,160),'bad');});
        return operation;
      };
      const saveSession=()=>queueRecord(async()=>{
        if(disposed)throw new Error('Echonoise is closing.');
        sessionRecord=await writeRecord('session',sessionRecord,{format:'curioid-echonoise-session-v2',state:safeJson(state),legacyArchive:legacyArchive===null?null:safeJson(legacyArchive)});
        setStatus('SAVED / LOCAL SESSION','good');
      });
      const scheduleSave=()=>{
        if(disposed)return;
        if(pendingSaveTimer)window.clearTimeout(pendingSaveTimer);
        setStatus('CHANGES PENDING');
        pendingSaveTimer=window.setTimeout(()=>{pendingSaveTimer=0;void saveSession().catch(()=>undefined);},450);
      };
      const persistSongbook=async()=>{
        const legacyArchive=isRecord(songRecord?.payload)?songRecord.payload.legacyArchive??null:null;
        songRecord=await writeRecord('songbook',songRecord,{format:'curioid-echonoise-songbook-v2',songs:safeJson(songs),legacyArchive});
      };
      const persistPreferences=async()=>{
        const legacyArchive=isRecord(preferenceRecord?.payload)?preferenceRecord.payload.legacyArchive??null:null;
        preferenceRecord=await writeRecord('preferences',preferenceRecord,{format:'curioid-echonoise-preferences-v2',theme:state.theme,muted:state.muted,masterVolume:state.masterVolume,legacyArchive});
      };
      const renderSongbook=()=>{
        const list=$('[data-echo-song-list]');
        if(!list)return;
        list.replaceChildren();
        if(!songs.length){const empty=document.createElement('p');empty.textContent='No songs saved yet. Your first saved idea will appear here.';list.append(empty);return;}
        songs.forEach(song=>{
          const button=document.createElement('button');button.type='button';button.className='echo-song-item';button.textContent=String(song.name||'Untitled song');
          button.addEventListener('click',()=>{state=normalizeState(song);syncControls();renderGrid();renderArrangement();renderPianoRoll();scheduleSave();setStatus('Loaded '+String(song.name||'song')+'.');});
          list.append(button);
        });
      };
      const syncControls=()=>{
        const bpm=$('[data-echo-bpm]') as HTMLInputElement|null;if(bpm)bpm.value=String(state.bpm);
        const bpmOut=$('[data-echo-bpm-out]');if(bpmOut)bpmOut.textContent=state.bpm+' BPM';
        const key=$('[data-echo-key]') as HTMLSelectElement|null;if(key)key.value=String(state.key);
        const scale=$('[data-echo-scale]') as HTMLSelectElement|null;if(scale)scale.value=state.scale;
        const tone=$('[data-echo-tone]') as HTMLSelectElement|null;if(tone)tone.value=state.tone;
        const lyric=$('[data-echo-lyrics]') as HTMLTextAreaElement|null;if(lyric)lyric.value=state.lyrics;
        const overrides=$('[data-echo-overrides]') as HTMLTextAreaElement|null;if(overrides)overrides.value=state.vocalPronunciationOverrides;
        const aliasOverrides=$('[data-echo-alias-overrides]') as HTMLTextAreaElement|null;if(aliasOverrides)aliasOverrides.value=state.vocalAliasOverrides;
        const volume=$('[data-echo-volume]') as HTMLInputElement|null;if(volume)volume.value=String(Math.round(state.masterVolume*100));
        const volumeOut=$('[data-echo-volume-out]');if(volumeOut)volumeOut.textContent=Math.round(state.masterVolume*100)+'%';
        const mute=$('[data-echo-mute]') as HTMLInputElement|null;if(mute)mute.checked=state.muted;
        const vocalRoot=$('[data-echo-vocal-root]') as HTMLInputElement|null;if(vocalRoot)vocalRoot.value=String(state.vocalRootPitch);

        const vocalRootOut=$('[data-echo-vocal-root-out]');if(vocalRootOut)vocalRootOut.textContent=pianoNoteLabel(state.vocalRootPitch)+' / '+state.vocalRootPitch;
        const vocalVibrato=$('[data-echo-vocal-vibrato]') as HTMLInputElement|null;if(vocalVibrato)vocalVibrato.value=String(state.vocalVibrato);
        const vocalVibratoOut=$('[data-echo-vocal-vibrato-out]');if(vocalVibratoOut)vocalVibratoOut.textContent=Math.round(state.vocalVibrato)+'%';
        const vocalArticulation=$('[data-echo-vocal-articulation]') as HTMLInputElement|null;if(vocalArticulation)vocalArticulation.value=String(state.vocalArticulation);
        const vocalArticulationOut=$('[data-echo-vocal-articulation-out]');if(vocalArticulationOut)vocalArticulationOut.textContent=Math.round(state.vocalArticulation)+'%';
        const mood=$('[data-echo-mood]') as HTMLSelectElement|null;if(mood)mood.value=state.mood;
        const detune=$('[data-echo-detune]') as HTMLInputElement|null;if(detune)detune.value=String(state.detuning);
        const detuneOut=$('[data-echo-detune-out]');if(detuneOut)detuneOut.textContent=Math.round(state.detuning)+'%';
        const reverb=$('[data-echo-reverb]') as HTMLInputElement|null;if(reverb)reverb.value=String(state.reverb);
        const reverbOut=$('[data-echo-reverb-out]');if(reverbOut)reverbOut.textContent=Math.round(state.reverb)+'%';
        $$('[data-echo-voice]').forEach(element=>{const index=Number(element.getAttribute('data-echo-voice'));(element as HTMLInputElement).checked=state.voices[index]===true;});
        $$('[data-echo-interval]').forEach(element=>{const index=Number(element.getAttribute('data-echo-interval'));(element as HTMLSelectElement).value=String(state.intervals[index]??0);});
        $$('[data-echo-level]').forEach(element=>{const index=Number(element.getAttribute('data-echo-level'));(element as HTMLInputElement).value=String(Math.round((state.levels[index]??0)*100));const out=$('[data-echo-level-out="'+index+'"]');if(out)out.textContent=Math.round((state.levels[index]??0)*100)+'%';});
        $$('[data-echo-pan]').forEach(element=>{const index=Number(element.getAttribute('data-echo-pan'));(element as HTMLInputElement).value=String(Math.round((state.pan[index]??0)*100));const out=$('[data-echo-pan-out="'+index+'"]');if(out)out.textContent=Math.round((state.pan[index]??0)*100)+'%';});
        $$('[data-echo-fx]').forEach(element=>{const key=element.getAttribute('data-echo-fx') as FxKey;if(key in state.fx){(element as HTMLInputElement).value=String(state.fx[key]);const out=$('[data-echo-fx-out="'+key+'"]');if(out)out.textContent=Math.round(state.fx[key])+'%';}});
        const app=$('[data-echonoise-app]');if(app)app.dataset.theme=state.theme;
        $$('[data-echo-bank]').forEach(button=>{const active=button.getAttribute('data-echo-bank')===state.selectedPattern;button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));});
        const list=$('[data-echo-song-name]') as HTMLInputElement|null;if(list&&!list.value)list.value='Untitled signal';
        renderArrangement();renderPianoRoll();
      };
      const renderGrid=()=>{
        $$('[data-echo-track]').forEach(button=>{
          const row=Number(button.getAttribute('data-echo-track')),index=Number(button.getAttribute('data-echo-step'));
          const active=Boolean(state.patternBanks[state.selectedPattern]?.[row]?.[index]);
          button.classList.toggle('is-on',active);button.setAttribute('aria-pressed',String(active));
        });
      };
      const renderArrangement=()=>{
        const host=$('[data-echo-arrangement-track]');if(!host)return;
        host.innerHTML=arrangementMarkup(state.arrangement);
        $$('[data-echo-arrangement-remove]').forEach(button=>{(button as HTMLButtonElement).disabled=state.arrangement.length<=1;});
        $$('[data-echo-arrangement-add]').forEach(button=>{(button as HTMLButtonElement).disabled=state.arrangement.length>=16;});
      };
      const renderPianoRoll=()=>{
        const host=$('[data-echo-piano-grid]');if(host)host.innerHTML=pianoRollMarkup(state.pianoNotes);
        const count=$('[data-echo-piano-count]');if(count)count.textContent=state.pianoNotes.length+' NOTES';
        const length=$('[data-echo-piano-length]') as HTMLInputElement|null;if(length)length.value=String(state.pianoNoteLength);
        const lengthOut=$('[data-echo-piano-length-out]');if(lengthOut)lengthOut.textContent=state.pianoNoteLength+' STEPS';
        const velocity=$('[data-echo-piano-velocity]') as HTMLInputElement|null;if(velocity)velocity.value=String(state.pianoVelocity);
        const velocityOut=$('[data-echo-piano-velocity-out]');if(velocityOut)velocityOut.textContent=state.pianoVelocity+'%';
      };
      const captureSong=(name:string):SongRecord=>({
        id:'song-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),version:1,
        name:boundedText(name,64)||'Untitled signal',created:new Date().toISOString(),
        bpm:state.bpm,key:state.key,scale:state.scale,tone:state.tone,
        pattern:copyPattern(state.patternBanks[state.selectedPattern]),
        patternBanks:safeJson(state.patternBanks),selectedPattern:state.selectedPattern,
        arrangement:state.arrangement.slice(),pianoNotes:safeJson(state.pianoNotes),pianoNoteLength:state.pianoNoteLength,pianoVelocity:state.pianoVelocity,
        lyrics:state.lyrics,vocalPronunciationOverrides:state.vocalPronunciationOverrides,vocalAliasOverrides:state.vocalAliasOverrides,
        ...normalizeAudioSettings(state),...normalizeVocalSettings(state),
      });
      syncControls();renderGrid();renderArrangement();renderPianoRoll();renderSongbook();
      const ensureAudio=async()=>{
        if(!audioContext||audioContext.state==='closed'){
          const AudioContextCtor=window.AudioContext;
          if(!AudioContextCtor)throw new Error('Web Audio is not available in this browser.');
          const ctx=new AudioContextCtor();
          const mix=ctx.createGain(),dry=ctx.createGain(),send=ctx.createGain(),delay=ctx.createDelay(1.6),feedback=ctx.createGain(),filter=ctx.createBiquadFilter(),shaper=ctx.createWaveShaper(),wet=ctx.createGain(),output=ctx.createGain(),comp=ctx.createDynamicsCompressor();
          mix.connect(dry);dry.connect(output);
          mix.connect(send);send.connect(delay);delay.connect(feedback);feedback.connect(delay);delay.connect(filter);filter.connect(shaper);shaper.connect(wet);wet.connect(output);
          output.connect(comp);comp.connect(ctx.destination);
          comp.threshold.value=-17;comp.knee.value=18;comp.ratio.value=4;comp.attack.value=.006;comp.release.value=.14;
          audioContext=ctx;master=output;mixBus=mix;dryGain=dry;delaySend=send;delayNode=delay;delayFeedback=feedback;echoFilter=filter;echoShaper=shaper;echoWet=wet;
          master.gain.value=state.muted?0:state.masterVolume;
          applyEffects();
        }
        await audioContext.resume();
        return audioContext;
      };
      const midiFrequency=(midi:number)=>440*Math.pow(2,(midi-69)/12);
      const makeDriveCurve=(amount:number)=>{
        const length=512,curve=new Float32Array(length),strength=Math.max(0,Math.min(1,amount))*55;
        for(let index=0;index<length;index++){const x=index*2/length-1;curve[index]=strength<.01?x:Math.tanh(x*(1+strength*.08));}
        return curve;
      };
      const applyEffects=()=>{
        if(!audioContext)return;
        const now=audioContext.currentTime,fx=state.fx;
        delaySend?.gain.setTargetAtTime(fx.echo/100*.72,now,.08);
        delayFeedback?.gain.setTargetAtTime(fx.feedback/100*.65,now,.08);
        echoWet?.gain.setTargetAtTime(fx.echo/100*.68*state.reverb/100,now,.08);
        delayNode?.delayTime.setTargetAtTime(.085+fx.decay/100*.54,now,.08);
        if(echoFilter){echoFilter.type='lowpass';echoFilter.frequency.setTargetAtTime(450+fx.filter/100*7800,now,.08);}
        if(echoShaper){echoShaper.curve=makeDriveCurve(Math.max(fx.drive,fx.harmonics*.55)/100);echoShaper.oversample='2x';}
        if(dryGain)dryGain.gain.setTargetAtTime(.95,now,.08);
      };
      const playMidi=(midi:number,at:number,duration:number,velocity=1,track=-1)=>{
        if(!audioContext||!master||!mixBus)return;
        if(track>=0&&!state.voices[track])return;
        const ctx=audioContext,osc=ctx.createOscillator(),gain=ctx.createGain();
        const panner=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
        osc.type=state.tone==='wood'||state.tone==='choir'?'triangle':state.tone==='wire'||state.tone==='brass'?'sawtooth':state.tone==='radio'?'square':'sine';
        osc.frequency.setValueAtTime(midiFrequency(midi),at);
        const voiceLevel=track>=0?(state.levels[track]??.6):1;
        const level=Math.max(.0005,.075*voiceLevel*Math.max(.05,Math.min(1,velocity)));
        const jitter=track>=0?(Math.random()-.5)*(state.detuning*.7+state.fx.glitch*.9):0;
        if(jitter)osc.detune.setValueAtTime(jitter,at);
        gain.gain.setValueAtTime(0.0001,at);gain.gain.exponentialRampToValueAtTime(level,at+.008);
        const noteDuration=Math.max(.04,duration*(track>=0?(.55+state.fx.decay/100*.9):1));
        gain.gain.exponentialRampToValueAtTime(.0001,at+noteDuration);
        osc.connect(gain);
        if(panner){panner.pan.value=track>=0?Math.max(-1,Math.min(1,(state.pan[track]??0)*state.fx.stereo/100)):0;gain.connect(panner);panner.connect(mixBus);}
        else gain.connect(mixBus);
        activeNodes.add(osc);
        osc.onended=()=>{activeNodes.delete(osc);try{osc.disconnect();gain.disconnect();panner?.disconnect();}catch{}};
        osc.start(at);osc.stop(at+noteDuration+.02);
      };
      const parseVocalOverrides=()=>{
        const result=new Map<string,string[]>();
        for(const line of state.vocalPronunciationOverrides.split(/\r?\n/)){
          const separator=line.indexOf('=');if(separator<1)continue;
          const word=line.slice(0,separator).trim().toLowerCase();
          const phones=line.slice(separator+1).trim().toUpperCase().split(/\s+/).filter(Boolean);
          if(word&&phones.length&&phones.length<=64)result.set(word,phones);
        }
        return result;
      };

      const generateVocal=async()=>{
        const phrase=state.lyrics.trim();if(!phrase){setVocalStatus('Write a lyric in the lab above first.');return;}
        setVocalStatus('LOADING SHARED PRONUNCIATIONS…');
        const generateButton=$('[data-echo-vocal-generate]') as HTMLButtonElement|null;if(generateButton)generateButton.disabled=true;
        try{
          const tools=await loadWordIntelligence(),overrides=parseVocalOverrides();
          const tokenMatches=Array.from(phrase.matchAll(/([A-Za-z]+(?:['’][A-Za-z]+)?)([,.!?;:…]*)/g)).slice(0,80);
          const scale=SCALES[state.scale]??[0,2,3,5,7,8,10],notes:VocalNote[]=[],unmatched:string[]=[];
          const vowelHome:Record<string,number>={IY:5,AY:4,AW:3,EY:4,EH:3,AE:3,IH:2,AA:2,AH:1,ER:2,AO:1,OW:1,OY:3,UH:1,UW:0};
          const contour=[0,4,-3,5,-4,3,-5,2];let previousDegree=2,phrasePosition=0,previousEnd=0;
          const hashText=(value:string)=>{let hash=2166136261;for(const character of value){hash^=character.codePointAt(0)??0;hash=Math.imul(hash,16777619);}return hash>>>0;};
          for(const [wordIndex,match] of tokenMatches.entries()){
            const raw=match[0],word=match[1]??raw,punctuation=match[2]??'',matchStart=match.index??0;
            const lineBreakBefore=phrase.slice(previousEnd,matchStart).includes('\n'),lineBreakAfter=phrase.slice(matchStart+raw.length,tokenMatches[wordIndex+1]?.index??phrase.length).includes('\n');
            const phraseBreak=/[.!?…]/.test(punctuation)||lineBreakAfter,softPause=/[,;:]/.test(punctuation)||lineBreakBefore;
            previousEnd=matchStart+raw.length;
            const entry=tools.lookup(word),phones=(overrides.get(word.toLowerCase())??entry?.phones??null)?.slice(0,64);
            if(!phones){unmatched.push(word);if(phraseBreak)previousDegree=2;continue;}
            const vowels=phones.map((phone,index)=>({phone,index,vowel:normalizeVoicePhone(phone)})).filter(item=>Object.hasOwn(VOWEL_FORMANTS,item.vowel));
            if(!vowels.length){unmatched.push(word);if(phraseBreak)previousDegree=2;continue;}
            let segmentStart=0,wordStart=notes.length;
            for(const [syllableIndex,vowel] of vowels.entries()){
              const segment=phones.slice(segmentStart,vowel.index+1);segmentStart=vowel.index+1;
              const stress=Number(/[012]$/.exec(vowel.phone)?.[0]??0),home=vowelHome[vowel.vowel]??2;
              const firstConsonant=segment.find(phone=>!isArpabetVowel(phone))??'',lastConsonant=[...segment].reverse().find(phone=>!isArpabetVowel(phone))??'';
              const onset=VOICEBANK_STOPS.has(normalizeVoicePhone(firstConsonant))?2:VOICEBANK_FRICATIVES.has(normalizeVoicePhone(firstConsonant))?-2:0;
              const coda=VOICEBANK_SONORANTS.has(normalizeVoicePhone(lastConsonant))?1:VOICEBANK_STOPS.has(normalizeVoicePhone(lastConsonant))?-1:0;
              const hash=hashText(word+'|'+segment.join('.'));
              const target=((home+(contour[phrasePosition%contour.length]??0)+(stress===1?2:stress===2?1:0)+onset+coda+(stress===0?(hash%3)-1:0))%scale.length+scale.length)%scale.length;
              const distance=target-previousDegree,wrapped=distance>scale.length/2?distance-scale.length:distance< -scale.length/2?distance+scale.length:distance;
              const degree=((previousDegree+Math.round(Math.max(-5,Math.min(5,wrapped))))%scale.length+scale.length)%scale.length;previousDegree=degree;
              const longVowel=new Set(['AA','AO','AW','AY','ER','EY','IY','OW','OY','UW']).has(vowel.vowel);
              const consonants=segment.filter(phone=>!isArpabetVowel(phone)).length,baseBeats=stress===1?.96:stress===2?.78:.62;
              const duration=Math.max(.15,Math.min(1.22,(60/state.bpm)*baseBeats*(longVowel?1.16:.94)*(1+Math.min(.18,consonants*.035))));
              notes.push({
                word,wordIndex,syllableIndex,syllableCount:vowels.length,punctuation:syllableIndex===vowels.length-1?punctuation:'',
                phraseBreak:syllableIndex===vowels.length-1&&phraseBreak,softPause:syllableIndex===vowels.length-1&&softPause,
                start:0,phones:segment,vowel:vowel.vowel,stress,midi:Math.max(48,Math.min(84,state.vocalRootPitch+(scale[degree]??0))),duration,
              });
              phrasePosition++;if(notes.length>=128)break;
            }
            const lastNote=notes[notes.length-1];if(lastNote&&notes.length>wordStart&&segmentStart<phones.length)lastNote.phones.push(...phones.slice(segmentStart));
            if(phraseBreak){previousDegree=2;phrasePosition=0;}
            if(notes.length>=128)break;
          }
          let elapsed=0;const beat=60/state.bpm;
          notes.forEach(note=>{
            note.start=elapsed;elapsed+=note.duration;
            if(note.phraseBreak)elapsed+=beat*.42;
            else if(note.softPause)elapsed+=beat*.2;
            else if(note.syllableIndex===note.syllableCount-1)elapsed+=beat*.055;
            else elapsed+=beat*.012;
          });
          vocalNotes=notes;stopVocal();
          const preview=$('[data-echo-vocal-preview]');
          if(preview){
            preview.replaceChildren();
            if(!notes.length){const empty=document.createElement('span');empty.textContent='No recognized vowel phonemes were found. Add a custom pronunciation for unmatched words.';preview.append(empty);}
            else notes.forEach((note,index)=>{
              const chip=document.createElement('span');chip.className='echo-vocal-note';chip.dataset.echoVocalNote=String(index);
              chip.dataset.echoVocalWordIndex=String(note.wordIndex);chip.dataset.echoVocalSyllableIndex=String(note.syllableIndex);
              chip.dataset.echoVocalStart=note.start.toFixed(3);if(note.phraseBreak)chip.dataset.echoVocalPhraseBreak='true';
              chip.title=note.phones.join(' ');
              const word=document.createElement('b'),detail=document.createElement('small');
              word.textContent=note.word;detail.textContent=note.vowel+' / '+pianoNoteLabel(note.midi)+' / '+note.start.toFixed(2)+'s';
              chip.append(word,detail);preview.append(chip);
            });
          }
          const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=!notes.length;
          setVocalStatus(notes.length+' syllables generated from '+tokenMatches.length+' words with stress and phrase timing.'+(unmatched.length?' Unmatched: '+[...new Set(unmatched)].slice(0,8).join(', '):' All words matched.'));
          scheduleSave();
        }catch(error){setVocalStatus('SYNTH GENERATION FAILED / '+String((error as Error)?.message||error).slice(0,150));}
        finally{if(generateButton)generateButton.disabled=false;}
      };
      const playVocal=async()=>{
        if(!vocalNotes.length){setVocalStatus('Generate a phoneme melody first.');return;}
        try{
          await ensureAudio();stopVocal();
          if(voicebank.aliases.size&&await singVoicebank())return;
          const ctx=audioContext,bus=mixBus;if(!ctx||!bus)return;
          const started=ctx.currentTime+.06;let totalDuration=0,played=0;
          for(const note of vocalNotes){
            const phones=note.phones.length?note.phones:[note.vowel],segments=allocateVoicebankPhonemeDurations(phones,note.duration,note.stress);let local=0;
            phones.forEach((phone,index)=>{
              const duration=segments[index]??note.duration/Math.max(1,phones.length);
              if(playSyntheticVocalPhone(phone,note.midi,started+note.start+local,duration,note.stress))played++;
              local+=duration;
            });
            totalDuration=Math.max(totalDuration,note.start+note.duration);
          }
          const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=true;
          const stop=$('[data-echo-vocal-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=false;
          setVocalStatus('SINGING / '+played+' PHONETIC UNITS / LOCAL SYNTHESIS');
          vocalPlaybackTimer=window.setTimeout(()=>{vocalPlaybackTimer=0;stopVocal();setVocalStatus('VOICE COMPLETE / LOCAL SYNTHESIS');},Math.max(250,(totalDuration+.18)*1000));
        }catch(error){stopVocal();setVocalStatus('AUDIO UNAVAILABLE / '+String((error as Error)?.message||error).slice(0,140));}
      };
      const playNote=(track:number,at:number,duration:number)=>{
        const voice=TRACKS[track];if(!voice||!state.voices[track])return;
        const base=36+state.key,scale=SCALES[state.scale]??[0,2,3,5,7,8,10];
        const pitch=base+(scale[(step+track*2)%scale.length]??0)+(state.intervals[track]??voice.semitone);
        playMidi(pitch,at,duration,1,track);
      };
      const schedule=()=>{
        if(!playing||disposed||paused||!audioContext)return;
        const stepDuration=60/state.bpm/4;
        while(stepTimer!==0&&nextAudioTime<audioContext.currentTime+.12){
          const current=step,bank=state.arrangement[arrangementBar]??state.selectedPattern;
          const rowPattern=state.patternBanks[bank];
          for(let track=0;track<5;track++)if(rowPattern[track]?.[current])playNote(track,nextAudioTime,Math.max(.06,stepDuration*.72));
          for(const note of state.pianoNotes)if(note.step===current)playMidi(note.midi,nextAudioTime,Math.max(.05,stepDuration*note.duration*.92),note.velocity);
          const position=$('[data-echo-position]');if(position)position.textContent='BAR '+String(arrangementBar+1).padStart(2,'0')+' / PATTERN '+bank+' / STEP '+String(current+1).padStart(2,'0');
          step+=1;if(step>=16){step=0;arrangementBar=(arrangementBar+1)%Math.max(1,state.arrangement.length);}
          nextAudioTime+=stepDuration;
          renderPlayhead(current);
        }
        stepTimer=window.setTimeout(schedule,25);
      };
      let nextAudioTime=0;
      const renderPlayhead=(current:number)=>{
        $$('[data-echo-track]').forEach(button=>button.classList.toggle('is-current',Number(button.getAttribute('data-echo-step'))===current));
        $$('[data-echo-piano-step]').forEach(button=>button.classList.toggle('is-current',Number(button.getAttribute('data-echo-piano-step'))===current));
      };
      const stop=()=>{
        playing=false;if(stepTimer)window.clearTimeout(stepTimer);stepTimer=0;step=0;arrangementBar=0;
        stopVocal();activeNodes.forEach(node=>{try{node.stop();node.disconnect();}catch{}});activeNodes.clear();
        const play=$('[data-echo-play]');if(play)play.textContent='▶ PLAY';
        const stopButton=$('[data-echo-stop]') as HTMLButtonElement|null;if(stopButton)stopButton.disabled=true;
        $$('[data-echo-track]').forEach(button=>button.classList.remove('is-current'));
        const pos=$('[data-echo-position]');if(pos)pos.textContent='BAR 01 / PATTERN '+(state.arrangement[0]??'A')+' / STEP 01';
      };
      const start=async()=>{
        await ensureAudio();if(playing)return;
        playing=true;step=0;arrangementBar=0;nextAudioTime=audioContext!.currentTime+.05;
        const play=$('[data-echo-play]');if(play)play.textContent='Ⅱ PAUSE';
        const stopButton=$('[data-echo-stop]') as HTMLButtonElement|null;if(stopButton)stopButton.disabled=false;
        if(stepTimer)window.clearTimeout(stepTimer);
        stepTimer=window.setTimeout(schedule,20);
      };
      const ARCADE_MODES:ArcadeMode[]=['six','center','interval','chord'];
      const ARCADE_LABELS:Record<ArcadeMode,string>={six:'Rhythm Grid',center:'Center Guard',interval:'Interval Ear',chord:'Chord Ear'};
      const ARCADE_DIFFICULTY={
        'very-easy':{spacing:2,density:.48,window:.24,travel:2.1},
        easy:{spacing:1,density:.62,window:.2,travel:1.85},
        normal:{spacing:.5,density:.62,window:.16,travel:1.55},
        hard:{spacing:.5,density:.82,window:.125,travel:1.35},
        expert:{spacing:.25,density:.76,window:.105,travel:1.2},
        impossible:{spacing:.25,density:.94,window:.07,travel:1.05},
      };
      const ARCADE_INTERVALS:ArcadeChoice[]=[
        {label:'Minor 2nd',semitones:1},{label:'Major 2nd',semitones:2},{label:'Minor 3rd',semitones:3},
        {label:'Major 3rd',semitones:4},{label:'Perfect 4th',semitones:5},{label:'Tritone',semitones:6},
        {label:'Perfect 5th',semitones:7},{label:'Minor 6th',semitones:8},{label:'Major 6th',semitones:9},
        {label:'Minor 7th',semitones:10},{label:'Major 7th',semitones:11},{label:'Octave',semitones:12},
      ];
      const ARCADE_CHORDS:ArcadeChoice[]=[
        {label:'Major',offsets:[0,4,7]},{label:'Minor',offsets:[0,3,7]},{label:'Diminished',offsets:[0,3,6]},
        {label:'Augmented',offsets:[0,4,8]},{label:'Suspended 2',offsets:[0,2,7]},{label:'Suspended 4',offsets:[0,5,7]},
        {label:'Minor 7th',offsets:[0,3,7,10]},{label:'Major 7th',offsets:[0,4,7,11]},{label:'Dominant 7th',offsets:[0,4,7,10]},
      ];
      const safeArcadeNumber=(value:unknown,max=1e9)=>Math.max(0,Math.min(max,Number.isFinite(Number(value))?Number(value):0));
      const parseArcadeStats=(raw:unknown):ArcadeStats=>{
        const source=isRecord(raw)?raw:{},result:ArcadeStats={};
        for(const mode of ARCADE_MODES){
          const record=source[mode];if(!isRecord(record))continue;
          const best=Math.max(safeArcadeNumber(record.best),safeArcadeNumber(record.bestScore));
          const plays=Math.max(safeArcadeNumber(record.plays),safeArcadeNumber(record.sessions));
          result[mode]={best,plays,bestScore:best,bestAccuracy:safeArcadeNumber(record.bestAccuracy,100),bestStreak:safeArcadeNumber(record.bestStreak),sessions:plays};
        }
        return result;
      };
      let arcadeStats:ArcadeStats=parseArcadeStats(isRecord(arcadeRecord?.payload)?arcadeRecord.payload.stats:null);
      let arcadeSaveQueue:Promise<void>=Promise.resolve(),arcadeMode:ArcadeMode='six',arcadeGame:ArcadeGame|null=null,arcadeQuiz:ArcadeQuizState|null=null,arcadeFrameId=0;
      const setArcadeStatus=(message:string,tone='normal')=>{
        const node=$('[data-echo-arcade-status]');if(node){node.textContent=message;node.dataset.tone=tone;}
      };
      const renderArcadeRecords=()=>{
        const host=$('[data-echo-arcade-records]');if(!host)return;host.replaceChildren();
        for(const mode of ARCADE_MODES){
          const record=arcadeStats[mode]||{best:0,plays:0,bestScore:0,bestAccuracy:0,bestStreak:0,sessions:0};
          const card=document.createElement('div'),title=document.createElement('b'),score=document.createElement('strong'),meta=document.createElement('small');
          card.className='echo-arcade-record';card.dataset.echoArcadeRecord=mode;
          title.textContent=ARCADE_LABELS[mode];score.textContent=String(record.bestScore||record.best||0)+' pts';
          meta.textContent=Number(record.bestAccuracy||0).toFixed(1)+'% accuracy · '+(record.sessions||record.plays||0)+' sessions';
          card.append(title,score,meta);host.append(card);
        }
      };
      const saveArcadeStats=(mode:ArcadeMode,score:number,accuracy:number,streak:number,sessionDelta=0):Promise<boolean>=>{
        const operation=arcadeSaveQueue.then(async()=>{
          const prior=arcadeStats[mode]||{best:0,plays:0,bestScore:0,bestAccuracy:0,bestStreak:0,sessions:0};
          const bestScore=Math.max(prior.bestScore,prior.best,score),plays=prior.plays+sessionDelta;
          const nextStats:ArcadeStats={...arcadeStats,[mode]:{
            best:bestScore,plays,bestScore,bestAccuracy:Math.max(prior.bestAccuracy,Math.min(100,accuracy)),
            bestStreak:Math.max(prior.bestStreak,streak),sessions:plays,
          }};
          const previousPayload=isRecord(arcadeRecord?.payload)?arcadeRecord.payload:{};
          const saved=await writeRecord('arcade',arcadeRecord,{
            format:'curioid-echonoise-arcade-v2',stats:safeJson(nextStats),
            legacyArchive:safeJson(previousPayload.legacyArchive??null),
          });
          arcadeRecord=saved;arcadeStats=nextStats;renderArcadeRecords();return true;
        }).catch(error=>{
          setArcadeStatus('RECORD NOT SAVED / '+String((error as Error)?.message||error).slice(0,140),'bad');return false;
        });
        arcadeSaveQueue=operation.then(()=>undefined);
        return operation;
      };
      const updateArcadeHud=(game:ArcadeGame)=>{
        const accuracy=game.hits+game.misses?game.hits/(game.hits+game.misses)*100:100;
        const set=(selector:string,value:string)=>{const node=$(selector);if(node)node.textContent=value;};
        set('[data-echo-arcade-score]',game.score.toLocaleString());set('[data-echo-arcade-accuracy]',accuracy.toFixed(1)+'%');
        set('[data-echo-arcade-streak]',String(game.streak));
        const remaining=Math.max(0,game.duration-game.elapsed);
        set('[data-echo-arcade-time]',String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(Math.floor(remaining%60)).padStart(2,'0'));
      };
      const setArcadeModeUI=(mode:ArcadeMode)=>{
        arcadeMode=mode;
        $$('[data-echo-arcade-mode]').forEach(button=>{
          const active=button.getAttribute('data-echo-arcade-mode')===mode;
          button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));
        });
        const rhythm=mode==='six'||mode==='center';
        const setup=$('[data-echo-arcade-setup]');if(setup)setup.hidden=!rhythm;
        const stage=$('[data-echo-arcade-stage]');if(stage)stage.hidden=true;
        const quiz=$('[data-echo-arcade-quiz]');if(quiz)quiz.hidden=rhythm;
        const result=$('[data-echo-arcade-result]');if(result)result.hidden=true;
        const instructions=$('[data-echo-arcade-instructions]');
        if(instructions)instructions.textContent=mode==='center'?'Four lanes converge on the centre. Press A (left), S (down), W (up) or D (right).':'Hit notes as they reach the target line. A/S/D use the first three lanes; arrow keys use the last three.';
        const touch=$('[data-echo-arcade-touch]');if(touch){
          touch.replaceChildren();
          const keys=mode==='center'?['A','S','W','D']:['A','S','D','←','↓','→'];
          keys.forEach((key,lane)=>{const button=document.createElement('button');button.type='button';button.dataset.echoArcadeLane=String(lane);button.textContent=key;button.setAttribute('aria-label','Hit lane '+key);touch.append(button);});
        }
      };
      const makeArcadeChart=(minutes:number,bpm:number,difficulty:string,mode:'six'|'center',key:number,scaleName:string):ArcadeGame=>{
        const cfg=ARCADE_DIFFICULTY[difficulty as keyof typeof ARCADE_DIFFICULTY]||ARCADE_DIFFICULTY.normal;
        const duration=minutes*60,beat=60/bpm,spacing=beat*cfg.spacing,laneCount=mode==='center'?4:6;
        const scale=SCALES[scaleName]??[0,2,3,5,7,8,10],notes:ArcadeNote[]=[];
        const motifs=[[0,2,4,3,5,4,2,1],[0,3,2,5,4,1,3,2],[4,3,1,2,5,3,0,2],[0,4,2,3,1,5,4,2]];
        const motif=motifs[Math.floor(Math.random()*motifs.length)]||motifs[0]||[0,2,4,3];
        let priorLane=-1,phrase=0;
        const total=Math.min(1200,Math.ceil(duration/spacing));
        for(let index=0;index<total;index++){
          if(Math.random()>cfg.density)continue;
          const beatIndex=Math.floor(index*cfg.spacing),degree=(motif[beatIndex%motif.length]??0)+(phrase%2?1:0);
          let lane=(degree+Math.floor(phrase/2))%laneCount;
          if(Math.random()<.16)lane=Math.floor(Math.random()*laneCount);
          if(lane===priorLane&&Math.random()<.55)lane=(lane+1+Math.floor(Math.random()*(laneCount-1)))%laneCount;
          priorLane=lane;
          const scaleDegree=scale[degree%scale.length]??0;
          notes.push({time:index*spacing+1,lane,midi:48+key+scaleDegree+(Math.random()<.18?12:0),hit:false,missed:false});
          if(index%8===7)phrase++;
        }
        return{mode,minutes,bpm,duration,travel:cfg.travel,window:cfg.window,notes,score:0,hits:0,misses:0,streak:0,bestStreak:0,start:0,elapsed:0,finished:false};
      };
      const drawArcadeGame=(game:ArcadeGame)=>{
        const canvas=$('[data-echo-arcade-canvas]') as HTMLCanvasElement|null;if(!canvas?.isConnected)return;
        const rect=canvas.getBoundingClientRect(),width=Math.max(320,Math.floor(rect.width||960)),height=Math.max(240,Math.floor(rect.height||420));
        const dpr=Math.min(2,window.devicePixelRatio||1);
        if(canvas.width!==Math.floor(width*dpr)||canvas.height!==Math.floor(height*dpr)){canvas.width=Math.floor(width*dpr);canvas.height=Math.floor(height*dpr);}
        const ctx=canvas.getContext('2d');if(!ctx)return;
        ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);ctx.fillStyle='#081321';ctx.fillRect(0,0,width,height);
        ctx.strokeStyle='rgba(102,222,226,.12)';ctx.lineWidth=1;
        for(let y=18;y<height;y+=30){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();}
        const colors=['#58e4dc','#ff72b9','#a78bfa','#ffc16f','#75baff','#b9ec8f'];
        if(game.mode==='center'){
          const cx=width/2,cy=height/2,radius=Math.min(width*.34,height*.37),starts:Array<[number,number]>=[[cx-radius,cy],[cx,cy+radius],[cx,cy-radius],[cx+radius,cy]],labels=['A','S','W','D'];
          for(let lane=0;lane<4;lane++){
            const start=starts[lane];if(!start)continue;const color=colors[lane]??'#58e4dc';
            ctx.strokeStyle=color+'66';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(start[0],start[1]);ctx.lineTo(cx,cy);ctx.stroke();
            ctx.fillStyle=color;ctx.beginPath();ctx.arc(start[0],start[1],15,0,Math.PI*2);ctx.fill();
            ctx.fillStyle='#07111a';ctx.font='bold 10px monospace';ctx.textAlign='center';ctx.fillText(labels[lane]??'A',start[0],start[1]+4);
          }
          ctx.strokeStyle='#fff';ctx.beginPath();ctx.arc(cx,cy,27,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold 10px monospace';ctx.fillText('HIT',cx,cy+4);
          for(const note of game.notes){if(note.hit||note.missed)continue;const remain=note.time-game.elapsed;if(remain>game.travel||remain<-.12)continue;const start=starts[note.lane];if(!start)continue;const progress=1-Math.max(0,remain)/game.travel,x=start[0]+(cx-start[0])*progress,y=start[1]+(cy-start[1])*progress;ctx.fillStyle=colors[note.lane]??'#58e4dc';ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fill();}
        }else{
          const lanes=6,gap=width/(lanes+1),top=height*.1,hitY=height*.8;
          for(let lane=0;lane<lanes;lane++){
            const x=gap*(lane+1);ctx.fillStyle='rgba(255,255,255,.025)';ctx.fillRect(x-gap*.42,top,gap*.84,hitY-top+18);
            const color=colors[lane]??'#58e4dc';ctx.strokeStyle=color+'88';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,hitY+14);ctx.stroke();
            ctx.fillStyle=color;ctx.font='bold 10px monospace';ctx.textAlign='center';ctx.fillText(['A','S','D','←','↓','→'][lane]??'',x,height-13);
            ctx.strokeStyle='#fff';ctx.beginPath();ctx.arc(x,hitY,12,0,Math.PI*2);ctx.stroke();
          }
          for(const note of game.notes){if(note.hit||note.missed)continue;const remain=note.time-game.elapsed,y=hitY-(remain/game.travel)*(hitY-top);if(y<top-18||y>hitY+18)continue;const x=gap*(note.lane+1),color=colors[note.lane]??'#58e4dc';ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=10;ctx.fillRect(x-12,y-6,24,12);ctx.shadowBlur=0;}
        }
      };
      const finishArcadeGame=async(reason='SESSION COMPLETE')=>{
        const game=arcadeGame;if(!game||game.finished)return;
        game.finished=true;if(arcadeFrameId)cancelAnimationFrame(arcadeFrameId);arcadeFrameId=0;arcadeGame=null;
        const accuracy=game.hits+game.misses?game.hits/(game.hits+game.misses)*100:0;
        const saved=await saveArcadeStats(game.mode,game.score,accuracy,game.bestStreak,1);
        const stage=$('[data-echo-arcade-stage]');if(stage)stage.hidden=true;
        const setup=$('[data-echo-arcade-setup]');if(setup)setup.hidden=false;
        const stop=$('[data-echo-arcade-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=true;
        const result=$('[data-echo-arcade-result]');if(result)result.hidden=false;
        const title=$('[data-echo-arcade-result-title]');if(title)title.textContent=ARCADE_LABELS[game.mode]+' complete';
        const copy=$('[data-echo-arcade-result-copy]');if(copy)copy.textContent=game.hits+' notes hit · '+game.misses+' misses · '+accuracy.toFixed(1)+'% accuracy · '+game.bestStreak+' best streak.';
        const start=$('[data-echo-arcade-start]') as HTMLButtonElement|null;if(start)start.disabled=false;
        setArcadeStatus(reason+' / '+(saved?'RECORD SAVED':'RECORD NOT SAVED'),'normal');
      };
      const arcadeFrame=(now:number)=>{
        const game=arcadeGame;if(!game||game.finished||disposed)return;
        game.elapsed=Math.min(game.duration,(now-game.start)/1000);
        for(const note of game.notes){if(!note.hit&&!note.missed&&game.elapsed>note.time+game.window){note.missed=true;game.misses++;game.streak=0;}}
        updateArcadeHud(game);drawArcadeGame(game);
        if(game.elapsed>=game.duration){void finishArcadeGame('SESSION COMPLETE');return;}
        arcadeFrameId=window.requestAnimationFrame(arcadeFrame);
      };
      const hitArcadeLane=(lane:number)=>{
        const game=arcadeGame;if(!game||game.finished||!Number.isInteger(lane)||lane<0||lane>=(game.mode==='center'?4:6))return;
        const elapsed=(performance.now()-game.start)/1000;let nearest:ArcadeNote|null=null,bestDelta=Infinity;
        for(const note of game.notes){if(note.hit||note.missed||note.lane!==lane)continue;const delta=Math.abs(note.time-elapsed);if(delta<bestDelta){bestDelta=delta;nearest=note;}}
        if(nearest&&bestDelta<=game.window){
          nearest.hit=true;game.hits++;game.streak++;game.bestStreak=Math.max(game.bestStreak,game.streak);
          game.score+=bestDelta<game.window*.28?300:bestDelta<game.window*.62?200:100;
          if(audioContext)playMidi(nearest.midi,audioContext.currentTime+.006,.14,.6);
        }else{game.misses++;game.streak=0;}
        updateArcadeHud(game);
      };
      const startArcadeGame=async()=>{
        if(arcadeMode!=='six'&&arcadeMode!=='center')return;
        if(arcadeGame)await finishArcadeGame('PREVIOUS SESSION ENDED');
        await ensureAudio();
        const minutes=Math.max(2,Math.min(4,Number(($('[data-echo-arcade-minutes]') as HTMLSelectElement|null)?.value)||3));
        const bpm=Math.max(70,Math.min(180,Number(($('[data-echo-arcade-bpm]') as HTMLInputElement|null)?.value)||108));
        const difficulty=String(($('[data-echo-arcade-difficulty]') as HTMLSelectElement|null)?.value||'normal');
        const key=Math.max(0,Math.min(11,Number(($('[data-echo-arcade-key]') as HTMLSelectElement|null)?.value)||0));
        const scale=String(($('[data-echo-arcade-scale]') as HTMLSelectElement|null)?.value||'minor');
        const game=makeArcadeChart(minutes,bpm,difficulty,arcadeMode,key,scale);
        arcadeGame=game;game.start=performance.now();
        const setup=$('[data-echo-arcade-setup]');if(setup)setup.hidden=true;
        const stage=$('[data-echo-arcade-stage]');if(stage)stage.hidden=false;
        const stop=$('[data-echo-arcade-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=false;
        const result=$('[data-echo-arcade-result]');if(result)result.hidden=true;
        const start=$('[data-echo-arcade-start]') as HTMLButtonElement|null;if(start)start.disabled=true;
        const canvas=$('[data-echo-arcade-canvas]') as HTMLCanvasElement|null;canvas?.focus({preventScroll:true});
        updateArcadeHud(game);drawArcadeGame(game);setArcadeStatus(ARCADE_LABELS[game.mode]+' / '+minutes+' MIN / '+bpm+' BPM / '+difficulty.toUpperCase());
        arcadeFrameId=window.requestAnimationFrame(arcadeFrame);
      };
      const playArcadeQuestion=async()=>{
        const quiz=arcadeQuiz,question=quiz?.current;if(!quiz||!question)return;
        try{
          await ensureAudio();const now=(audioContext?.currentTime||0)+.07;
          if(quiz.mode==='interval'){
            const root=60+Math.floor(Math.random()*9),interval=question.semitones||1;
            playMidi(root,now,.3,.72);playMidi(root+interval,now+.42,.35,.72);
          }else{
            const root=48+Math.floor(Math.random()*12),offsets=question.offsets||[0,4,7];
            offsets.forEach(offset=>playMidi(root+offset,now,.82,.34));
          }
        }catch(error){setArcadeStatus('AUDIO UNAVAILABLE / '+String((error as Error)?.message||error).slice(0,120),'bad');}
      };
      const nextArcadeQuestion=async()=>{
        const quiz=arcadeQuiz;if(!quiz||quiz.finished)return;
        const source=quiz.mode==='interval'?ARCADE_INTERVALS:ARCADE_CHORDS;
        const answer=source[Math.floor(Math.random()*source.length)]??source[0]??{label:'Major 2nd',semitones:2};
        const distractors=source.filter(item=>item.label!==answer.label).sort(()=>Math.random()-.5).slice(0,3);
        const choices=[answer,...distractors].sort(()=>Math.random()-.5);
        quiz.current={...answer,answered:false,choices};
        const host=$('[data-echo-arcade-answers]');if(host){
          host.replaceChildren();
          choices.forEach((item,index)=>{
            const button=document.createElement('button');button.type='button';button.dataset.echoArcadeAnswer=item.label;
            button.textContent=String.fromCharCode(65+index)+' · '+item.label;host.append(button);
          });
        }
        const next=$('[data-echo-arcade-next]') as HTMLButtonElement|null;if(next)next.disabled=true;
        const feedback=$('[data-echo-arcade-feedback]');if(feedback)feedback.textContent='Listen to the sound, then choose an answer.';
        const score=$('[data-echo-arcade-quiz-score]');if(score)score.textContent=quiz.correct+' correct · '+quiz.attempts+' attempts';
        await playArcadeQuestion();
      };
      const startArcadeQuiz=async(mode:'interval'|'chord')=>{
        if(arcadeGame)await finishArcadeGame('PREVIOUS SESSION ENDED');
        await ensureAudio();arcadeMode=mode;arcadeQuiz={mode,attempts:0,correct:0,finished:false,current:null};
        const setup=$('[data-echo-arcade-setup]');if(setup)setup.hidden=true;
        const stage=$('[data-echo-arcade-stage]');if(stage)stage.hidden=true;
        const quiz=$('[data-echo-arcade-quiz]');if(quiz)quiz.hidden=false;
        const result=$('[data-echo-arcade-result]');if(result)result.hidden=true;
        const kind=$('[data-echo-arcade-quiz-kind]');if(kind)kind.textContent=mode==='interval'?'INTERVAL RECOGNITION':'CHORD RECOGNITION';
        const title=$('[data-echo-arcade-question]');if(title)title.textContent=mode==='interval'?'Which interval did you hear?':'Which chord quality did you hear?';
        setArcadeStatus(ARCADE_LABELS[mode]+' / LISTEN AND IDENTIFY');
        await nextArcadeQuestion();
      };
      const answerArcadeQuestion=async(answer:string)=>{
        const quiz=arcadeQuiz,question=quiz?.current;if(!quiz||!question||question.answered||quiz.finished)return;
        question.answered=true;quiz.attempts++;
        const correct=answer===question.label;if(correct)quiz.correct++;
        $$('[data-echo-arcade-answer]').forEach(button=>{
          const isChoice=button.getAttribute('data-echo-arcade-answer')===answer;
          (button as HTMLButtonElement).disabled=true;button.classList.toggle('is-selected',isChoice);
        });
        const feedback=$('[data-echo-arcade-feedback]');if(feedback)feedback.textContent=correct?'Correct: '+question.label+'.':'Not quite. The answer was '+question.label+'.';
        const score=$('[data-echo-arcade-quiz-score]');if(score)score.textContent=quiz.correct+' correct · '+quiz.attempts+' attempts';
        await saveArcadeStats(quiz.mode,quiz.correct,quiz.attempts?quiz.correct/quiz.attempts*100:0,0,0);
        const next=$('[data-echo-arcade-next]') as HTMLButtonElement|null;if(next)next.disabled=false;
      };
      const finishArcadeQuiz=async()=>{
        const quiz=arcadeQuiz;if(!quiz||quiz.finished)return;
        quiz.finished=true;
        const accuracy=quiz.attempts?quiz.correct/quiz.attempts*100:0;
        const saved=await saveArcadeStats(quiz.mode,quiz.correct,accuracy,0,1);
        const stage=$('[data-echo-arcade-quiz]');if(stage)stage.hidden=true;
        const result=$('[data-echo-arcade-result]');if(result)result.hidden=false;
        const title=$('[data-echo-arcade-result-title]');if(title)title.textContent=ARCADE_LABELS[quiz.mode]+' practice complete';
        const copy=$('[data-echo-arcade-result-copy]');if(copy)copy.textContent=quiz.correct+' correct from '+quiz.attempts+' questions · '+accuracy.toFixed(1)+'% accuracy.';
        setArcadeStatus('PRACTICE COMPLETE / '+(saved?'RECORD SAVED':'RECORD NOT SAVED'),'normal');
      };
      const selectArcadeMode=async(mode:ArcadeMode)=>{
        if(!ARCADE_MODES.includes(mode))return;
        if(arcadeGame)await finishArcadeGame('MODE CHANGED');
        arcadeQuiz=null;setArcadeModeUI(mode);
        if(mode==='interval'||mode==='chord')await startArcadeQuiz(mode);
        else setArcadeStatus(ARCADE_LABELS[mode]+' / READY');
      };
      const saveSong=async()=>{
        const name=String(($('[data-echo-song-name]') as HTMLInputElement|null)?.value||'Untitled signal');
        songs=[...songs,captureSong(name)].slice(-80);
        await persistSongbook();renderSongbook();setStatus('SONG SAVED / '+songs.length+' IN THE SONGBOOK','good');
      };
      let preferenceSaveTimer=0;
      const savePreferences=async()=>{
        if(master)master.gain.setTargetAtTime(state.muted?0:state.masterVolume,audioContext?.currentTime||0,.02);
        await persistPreferences();
      };
      const schedulePreferences=()=>{
        if(preferenceSaveTimer)window.clearTimeout(preferenceSaveTimer);
        preferenceSaveTimer=window.setTimeout(()=>{preferenceSaveTimer=0;void savePreferences().catch(error=>setStatus('PREFERENCE SAVE FAILED / '+String((error as Error)?.message||error).slice(0,120),'bad'));},350);
      };
      const onClick=async(event:Event)=>{
        const target=event.target as HTMLElement|null;if(!target)return;
        const arcadeModeButton=target.closest<HTMLButtonElement>('[data-echo-arcade-mode]');
        if(arcadeModeButton){await selectArcadeMode(arcadeModeButton.getAttribute('data-echo-arcade-mode') as ArcadeMode);return;}
        if(target.closest('[data-echo-arcade-start]')){try{await startArcadeGame();}catch(error){setArcadeStatus('ARCADE START FAILED / '+String((error as Error)?.message||error).slice(0,120),'bad');}return;}
        if(target.closest('[data-echo-arcade-stop]')){await finishArcadeGame('SESSION STOPPED');return;}
        if(target.closest('[data-echo-arcade-replay]')){await playArcadeQuestion();return;}
        const arcadeAnswer=target.closest<HTMLButtonElement>('[data-echo-arcade-answer]');
        if(arcadeAnswer){await answerArcadeQuestion(arcadeAnswer.getAttribute('data-echo-arcade-answer')||'');return;}
        if(target.closest('[data-echo-arcade-next]')){await nextArcadeQuestion();return;}
        if(target.closest('[data-echo-arcade-finish]')){await finishArcadeQuiz();return;}
        const arcadeLane=target.closest<HTMLButtonElement>('[data-echo-arcade-lane]');
        if(arcadeLane){hitArcadeLane(Number(arcadeLane.getAttribute('data-echo-arcade-lane')));return;}
        if(target.closest('[data-echo-arcade-export]')){
          downloadJson({format:'echonoise-arcade-recovery-v2',version:2,createdAt:new Date().toISOString(),stats:safeJson(arcadeStats),legacyArchive:isRecord(arcadeRecord?.payload)?safeJson(arcadeRecord.payload.legacyArchive??null):null},'echonoise-arcade-recovery.json');return;
        }

        const stepButton=target.closest<HTMLButtonElement>('[data-echo-track][data-echo-step]');
        if(stepButton){
          const track=Number(stepButton.getAttribute('data-echo-track')),index=Number(stepButton.getAttribute('data-echo-step'));
          const row=state.patternBanks[state.selectedPattern][track];
          if(!row)return;
          row[index]=!row[index];
          state.pattern=copyPattern(state.patternBanks[state.selectedPattern]);renderGrid();scheduleSave();return;
        }
        const bank=target.closest<HTMLButtonElement>('[data-echo-bank]');
        if(bank){state.patternBanks[state.selectedPattern]=copyPattern(state.patternBanks[state.selectedPattern]);state.selectedPattern=bank.getAttribute('data-echo-bank') as BankId;state.pattern=copyPattern(state.patternBanks[state.selectedPattern]);syncControls();renderGrid();scheduleSave();return;}
        if(target.closest('[data-echo-play]')){if(playing){stop();}else try{await start();}catch(error){setStatus('AUDIO UNAVAILABLE / '+String((error as Error)?.message||error).slice(0,130),'bad');}return;}
        if(target.closest('[data-echo-stop]')){stop();return;}
        if(target.closest('[data-echo-random]')){
          state.patternBanks[state.selectedPattern]=Array.from({length:5},(_,track)=>Array.from({length:16},(_,index)=>Math.random()<([.24,.18,.32,.16,.12][track]??.2)&&(track!==4||index%4!==0)));
          state.pattern=copyPattern(state.patternBanks[state.selectedPattern]);renderGrid();scheduleSave();setStatus('A NEW FIVE-VOICE PATTERN IS READY.');return;
        }
        if(target.closest('[data-echo-clear]')){state.patternBanks[state.selectedPattern]=blankPattern();state.pattern=copyPattern(blankPattern());renderGrid();scheduleSave();return;}
        if(target.closest('[data-echo-arrangement-add]')){if(state.arrangement.length>=16){setStatus('ARRANGEMENT IS LIMITED TO 16 BARS.');return;}state.arrangement.push(state.arrangement[state.arrangement.length-1]??'A');renderArrangement();scheduleSave();return;}
        if(target.closest('[data-echo-arrangement-remove]')){if(state.arrangement.length<=1){setStatus('AN ARRANGEMENT NEEDS AT LEAST ONE BAR.');return;}state.arrangement.pop();arrangementBar%=state.arrangement.length;renderArrangement();scheduleSave();return;}
        const pianoButton=target.closest<HTMLButtonElement>('[data-echo-piano-step][data-echo-piano-midi]');
        if(pianoButton){
          const pianoStep=Number(pianoButton.getAttribute('data-echo-piano-step')),midi=Number(pianoButton.getAttribute('data-echo-piano-midi'));
          const existing=state.pianoNotes.findIndex(note=>note.step===pianoStep&&note.midi===midi);
          if(existing>=0)state.pianoNotes.splice(existing,1);
          else if(state.pianoNotes.length>=256){setStatus('PIANO ROLL IS LIMITED TO 256 NOTES.','bad');return;}
          else state.pianoNotes.push({step:pianoStep,midi,duration:state.pianoNoteLength,velocity:state.pianoVelocity/100});
          state.pianoNotes=normalizePianoNotes(state.pianoNotes);renderPianoRoll();scheduleSave();return;
        }
        if(target.closest('[data-echo-mixer-reset]')){state.levels=DEFAULT_LEVELS.slice();state.pan=DEFAULT_PAN.slice();syncControls();scheduleSave();setStatus('MIXER RESET / DEFAULT VOICE BALANCE RESTORED.');return;}
        if(target.closest('[data-echo-mixer-solo]')){state.levels=[0,0,.9,0,0];syncControls();scheduleSave();setStatus('KIRA SOLO / OTHER VOICES MUTED.');return;}
        if(target.closest('[data-echo-fx-dream]')){state.fx={...DEFAULT_FX,echo:68,feedback:34,harmonics:72,filter:58,drive:24,stereo:96,decay:62};state.reverb=76;applyEffects();syncControls();scheduleSave();setStatus('DREAM PRESET / REFLECTIONS AND HARMONICS APPLIED.');return;}
        if(target.closest('[data-echo-voicebank-save]')){
          state.vocalAliasOverrides=boundedText(($('[data-echo-alias-overrides]') as HTMLTextAreaElement|null)?.value,60000);
          try{await saveSession();setVoicebankStatus('CUSTOM ALIAS MAP SAVED WITH THIS ECHONOISE SESSION.','good');}catch(error){setVoicebankStatus('ALIAS MAP SAVE FAILED / '+String((error as Error)?.message||error).slice(0,120),'bad');}
          return;
        }
        if(target.closest('[data-echo-voicebank-save]')){
          state.vocalAliasOverrides=boundedText(($('[data-echo-alias-overrides]') as HTMLTextAreaElement|null)?.value,60000);
          try{await saveSession();setVoicebankStatus('ALIAS MAP SAVED WITH THIS ECHONOISE SESSION.','good');}
          catch(error){setVoicebankStatus('ALIAS MAP SAVE FAILED / '+String((error as Error)?.message||error).slice(0,120),'bad');}
          return;
        }
        if(target.closest('[data-echo-voicebank-export]')){
          state.vocalAliasOverrides=boundedText(($('[data-echo-alias-overrides]') as HTMLTextAreaElement|null)?.value,60000);
          downloadJson({format:'echonoise-voicebank-alias-map',version:1,entries:state.vocalAliasOverrides},'echonoise-voicebank-alias-map.json');return;
        }
        if(target.closest('[data-echo-voicebank-unload]')){unloadVoicebank();return;}
        if(target.closest('[data-echo-vocal-generate]')){await generateVocal();return;}
        if(target.closest('[data-echo-vocal-play]')){await playVocal();return;}
        if(target.closest('[data-echo-vocal-stop]')){stopVocal();setVocalStatus('VOICE STOPPED.');return;}
        if(target.closest('[data-echo-save-song]')){try{await saveSong();}catch(error){setStatus('SONG NOT SAVED / '+String((error as Error)?.message||error).slice(0,150),'bad');}return;}
        if(target.closest('[data-echo-analyze]')){
          const button=target.closest<HTMLButtonElement>('[data-echo-analyze]')!,out=$('[data-echo-lex-status]')!;
          const phrase=state.lyrics.trim();if(!phrase){out.textContent='Write a lyric first.';return;}
          button.disabled=true;out.textContent='LOADING SHARED PRONUNCIATION DATA…';analysis.hidden=false;analysis.textContent='';
          try{
            const tools=await loadWordIntelligence(),report=tools.analyzeText(phrase);
            const lines=['WORDS: '+report.tokenCount,'PRONUNCIATION MATCHES: '+report.knownCount,'KNOWN SYLLABLES: '+report.syllableCount,'', 'LINE RHYTHM',...report.lineProfiles.map((line,index)=>(index+1)+'. '+line.syllables+' syllables · '+(line.stress||'no stress data')),'','END RHYMES',...report.endRhymes.map(item=>item.words.join(' ↔ ')),'','UNMATCHED WORDS',...(report.unknownWords.length?report.unknownWords:['Every word matched the shared dictionary.']),'','Custom pronunciation overrides remain owned by Echonoise and are read by THROAT.'];
            analysis.textContent=lines.join('\n');out.textContent='ANALYSIS COMPLETE / SHARED LOCAL DICTIONARY'; 
          }catch(error){out.textContent='LEXICON UNAVAILABLE / '+String((error as Error)?.message||error).slice(0,140);analysis.textContent='Your lyric was not changed.';}
          finally{button.disabled=false;}
          return;
        }
        if(target.closest('[data-echo-throat]')){
          const phrase=state.lyrics.trim().slice(0,240);if(!phrase){setStatus('WRITE A PHRASE BEFORE OPENING THROAT.');return;}
          if(pendingSaveTimer){window.clearTimeout(pendingSaveTimer);pendingSaveTimer=0;}
          await saveQueue;await saveSession();
          context.navigate('/curioid/apps/throat-lab/?phrase='+encodeURIComponent(phrase));return;
        }
        if(target.closest('[data-echo-export]')){const backup={format:'curioid-echonoise-backup-v2',version:2,exportedAt:new Date().toISOString(),state:safeJson(state),songs:safeJson(songs),studies:safeJson(studies),palettes:safeJson(palettes),legacyArchives:{session:legacyArchive,songbook:isRecord(songRecord?.payload)?songRecord.payload.legacyArchive??null:null,lexicon:isRecord(lexiconRecord?.payload)?lexiconRecord.payload.legacyArchive??null:null,preferences:isRecord(preferenceRecord?.payload)?preferenceRecord.payload.legacyArchive??null:null,arcade:isRecord(arcadeRecord?.payload)?arcadeRecord.payload.legacyArchive??null:null}};downloadJson(backup,'echonoise-studio-backup.json');return;}
      };
      const downloadJson=(value:unknown,name:string)=>{
        const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
        link.href=url;link.download=name;link.rel='noopener';document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),2000);
      };
      const onInput=(event:Event)=>{
        const element=event.target as HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement;
        if(element.matches('[data-echo-bpm]')){state.bpm=Math.max(55,Math.min(180,Number(element.value)||108));const out=$('[data-echo-bpm-out]');if(out)out.textContent=state.bpm+' BPM';scheduleSave();}
        else if(element.matches('[data-echo-arcade-bpm]')){const out=$('[data-echo-arcade-bpm-out]');if(out)out.textContent=Number(element.value)+' BPM';}
        else if(element.matches('[data-echo-key]')){state.key=Number(element.value)||0;scheduleSave();}
        else if(element.matches('[data-echo-scale]')){state.scale=element.value;scheduleSave();}
        else if(element.matches('[data-echo-tone]')){state.tone=element.value;scheduleSave();}
        else if(element.matches('[data-echo-lyrics]')){state.lyrics=boundedText(element.value,2400);scheduleSave();}
        else if(element.matches('[data-echo-overrides]')){state.vocalPronunciationOverrides=boundedText(element.value,280000);scheduleSave();}
        else if(element.matches('[data-echo-alias-overrides]')){state.vocalAliasOverrides=boundedText(element.value,60000);scheduleSave();}
        else if(element.matches('[data-echo-arrangement]')){const index=Number(element.getAttribute('data-echo-arrangement'));if(Number.isInteger(index)&&index>=0&&index<state.arrangement.length&&bankIds.includes(element.value as BankId)){state.arrangement[index]=element.value as BankId;scheduleSave();}}
        else if(element.matches('[data-echo-piano-length]')){state.pianoNoteLength=Math.max(1,Math.min(16,Math.round(Number(element.value)||2)));const out=$('[data-echo-piano-length-out]');if(out)out.textContent=state.pianoNoteLength+' STEPS';scheduleSave();}
        else if(element.matches('[data-echo-piano-velocity]')){state.pianoVelocity=Math.max(10,Math.min(100,Math.round(Number(element.value)||78)));const out=$('[data-echo-piano-velocity-out]');if(out)out.textContent=state.pianoVelocity+'%';scheduleSave();}
        else if(element.matches('[data-echo-level]')){const index=Number(element.getAttribute('data-echo-level'));if(index>=0&&index<5){state.levels[index]=Math.max(0,Math.min(1,Number(element.value)/100));const out=$('[data-echo-level-out="'+index+'"]');if(out)out.textContent=Math.round(state.levels[index]*100)+'%';scheduleSave();}}
        else if(element.matches('[data-echo-pan]')){const index=Number(element.getAttribute('data-echo-pan'));if(index>=0&&index<5){state.pan[index]=Math.max(-1,Math.min(1,Number(element.value)/100));const out=$('[data-echo-pan-out="'+index+'"]');if(out)out.textContent=Math.round(state.pan[index]*100)+'%';scheduleSave();}}
        else if(element.matches('[data-echo-fx]')){const key=element.getAttribute('data-echo-fx') as FxKey;if(key in state.fx){state.fx[key]=Math.max(0,Math.min(100,Number(element.value)||0));const out=$('[data-echo-fx-out="'+key+'"]');if(out)out.textContent=Math.round(state.fx[key])+'%';applyEffects();scheduleSave();}}
        else if(element.matches('[data-echo-detune]')){state.detuning=Math.max(0,Math.min(100,Number(element.value)||0));const out=$('[data-echo-detune-out]');if(out)out.textContent=Math.round(state.detuning)+'%';scheduleSave();}
        else if(element.matches('[data-echo-reverb]')){state.reverb=Math.max(0,Math.min(100,Number(element.value)||0));const out=$('[data-echo-reverb-out]');if(out)out.textContent=Math.round(state.reverb)+'%';applyEffects();scheduleSave();}
        else if(element.matches('[data-echo-vocal-root]')){state.vocalRootPitch=Math.max(48,Math.min(72,Number(element.value)||60));const out=$('[data-echo-vocal-root-out]');if(out)out.textContent=pianoNoteLabel(state.vocalRootPitch)+' / '+state.vocalRootPitch;scheduleSave();}
        else if(element.matches('[data-echo-vocal-vibrato]')){state.vocalVibrato=Math.max(0,Math.min(100,Number(element.value)||0));const out=$('[data-echo-vocal-vibrato-out]');if(out)out.textContent=Math.round(state.vocalVibrato)+'%';scheduleSave();}
        else if(element.matches('[data-echo-vocal-articulation]')){state.vocalArticulation=Math.max(0,Math.min(100,Number(element.value)||0));const out=$('[data-echo-vocal-articulation-out]');if(out)out.textContent=Math.round(state.vocalArticulation)+'%';scheduleSave();}
        else if(element.matches('[data-echo-volume]')){state.masterVolume=Math.max(0,Math.min(1,(Number(element.value)||0)/100));const out=$('[data-echo-volume-out]');if(out)out.textContent=Math.round(state.masterVolume*100)+'%';if(master)master.gain.setTargetAtTime(state.muted?0:state.masterVolume,audioContext?.currentTime||0,.02);schedulePreferences();}
      };
      const onChange=(event:Event)=>{
        const element=event.target as HTMLInputElement|HTMLSelectElement;
        if(element.matches('[data-echo-voicebank-files]')){
          const picker=element as HTMLInputElement,files=picker.files;
          if(files?.length)void importVoicebank(files).catch(error=>{
            if((error as Error)?.name!=='AbortError')setVoicebankStatus('IMPORT FAILED / '+String((error as Error)?.message||error).slice(0,180),'bad');
          }).finally(()=>{if(picker.isConnected)picker.value='';});
          return;
        }
        if(element.matches('[data-echo-mute]')){state.muted=(element as HTMLInputElement).checked;schedulePreferences();}
        else if(element.matches('[data-echo-voice]')){const index=Number(element.getAttribute('data-echo-voice'));if(index>=0&&index<5){state.voices[index]=(element as HTMLInputElement).checked;scheduleSave();}}
        else if(element.matches('[data-echo-interval]')){const index=Number(element.getAttribute('data-echo-interval'));if(index>=0&&index<5){state.intervals[index]=Math.max(-24,Math.min(24,Number(element.value)||0));scheduleSave();}}
        else if(element.matches('[data-echo-mood]')){state.mood=element.value;state.intervals=MOOD_INTERVALS[state.mood]?.slice()??DEFAULT_INTERVALS.slice();syncControls();scheduleSave();}
      };
      const onArcadeKeydown=(event:KeyboardEvent)=>{
        if(!arcadeGame||arcadeGame.finished)return;
        const target=event.target as HTMLElement|null;
        if(target&&['input','select','textarea','button'].includes(target.tagName.toLowerCase()))return;
        if(event.key==='Escape'){event.preventDefault();void finishArcadeGame('SESSION STOPPED');return;}
        const key=event.key.length===1?event.key.toLowerCase():event.key;
        const lanes=arcadeGame.mode==='center'?{a:0,s:1,w:2,d:3}:{a:0,s:1,d:2,ArrowLeft:3,ArrowDown:4,ArrowRight:5};
        if(!Object.prototype.hasOwnProperty.call(lanes,key))return;
        event.preventDefault();hitArcadeLane((lanes as Record<string,number>)[key]??-1);
      };
      setArcadeModeUI('six');renderArcadeRecords();
      root.addEventListener('keydown',onArcadeKeydown);
      root.addEventListener('click',onClick);
      root.addEventListener('input',onInput);
      root.addEventListener('change',onChange);
      root.dataset.state='ready';
      setStatus(sessionRecord?'RECOVERED / 2.0 WORKSPACE':'NEW / READY TO CREATE', 'good');
      context.registerCleanup(()=>{root.removeEventListener('click',onClick);root.removeEventListener('input',onInput);root.removeEventListener('change',onChange);root.removeEventListener('keydown',onArcadeKeydown);if(arcadeFrameId)cancelAnimationFrame(arcadeFrameId);arcadeFrameId=0;arcadeGame=null;arcadeQuiz=null;stopVocal();});
      const flush=async()=>{
        if(pendingSaveTimer){window.clearTimeout(pendingSaveTimer);pendingSaveTimer=0;await saveSession();}
        await saveQueue;
        if(preferenceSaveTimer){window.clearTimeout(preferenceSaveTimer);preferenceSaveTimer=0;await savePreferences();}
      };
      return {
        async pause(){paused=true;stop();if(arcadeFrameId)cancelAnimationFrame(arcadeFrameId);arcadeFrameId=0;arcadeGame=null;arcadeQuiz=null;const arcadeStage=$('[data-echo-arcade-stage]');if(arcadeStage)arcadeStage.hidden=true;const arcadeSetup=$('[data-echo-arcade-setup]');if(arcadeSetup)arcadeSetup.hidden=arcadeMode==='interval'||arcadeMode==='chord';if(audioContext&&audioContext.state==='running')await audioContext.suspend();},
        async resume(){paused=false;},
        async save(){await flush();if(audioContext&&audioContext.state==='running')await audioContext.suspend();},
        async dispose(){if(disposed)return;try{await flush();}finally{disposed=true;voicebankImportGeneration++;stopVocal();voicebank.files.clear();voicebank.aliases.clear();voicebank.buffers.clear();voicebank.decodedBytes=0;if(pendingSaveTimer)window.clearTimeout(pendingSaveTimer);if(preferenceSaveTimer)window.clearTimeout(preferenceSaveTimer);stop();if(audioContext&&audioContext.state!=='closed')await audioContext.close();audioContext=null;master=null;}},
      };
    },
  };
}
