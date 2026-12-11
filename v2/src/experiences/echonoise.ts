import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { StoredRecord, JsonValue } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';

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
type VocalNote={word:string;phones:string[];vowel:string;stress:number;midi:number;duration:number;};
type VoicebankAlias={alias:string;file:File;filename:string;offset:number;consonant:number;cutoff:number;preutterance:number;overlap:number;};
type DecodedVoicebankSample={buffer:AudioBuffer;bytes:number;};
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
function readLegacy(key:string):string|null{
  try{return readLegacyLocalStorageKeys(window.localStorage,[key])[0]?.value??null;}catch{return null;}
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
    '<header class="echo-topbar"><a href="/curioid/" class="echo-wordmark">CURIOID<span>.</span></a><div class="echo-heading"><b>ECHONOISE STUDIO</b><small>LOCAL MUSIC WORKSTATION / BUILD 2.0</small></div><div class="echo-head-actions"><span class="echo-save-state" data-echo-status role="status" aria-live="polite">RECOVERING SESSION</span><button type="button" data-echo-export>EXPORT</button></div></header>'+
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
    '<footer class="echo-footer"><span>ECHONOISE 2.0 / LOCAL SESSION</span><span>ORIGINAL ECHONOISE FEATURES REMAIN AVAILABLE THROUGH THE LEGACY ROUTE DURING MIGRATION</span><a href="/curioid/original.html#curioid=echonoise-os">OPEN ORIGINAL STUDIO ↗</a></footer>'+
  '</div>';
}

export const ECHONoise_MANIFEST:ExperienceManifest=Object.freeze({
  id:OWNER,title:'Echonoise Studio',summary:'A five-voice music workstation with multi-pattern arrangement, editable piano roll, voice mixer, EchoWeave effects and a shared pronunciation lab.',
  version:'2.0.0',coreApiVersion:'2.0',category:'listen',entry:'echonoise-studio',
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
      let vocalNotes:VocalNote[]=[],vocalNodes=new Set<OscillatorNode>(),voicebankSampleNodes=new Set<AudioBufferSourceNode>(),vocalPlaybackTimer=0;
      const voicebank={
        name:'',files:new Map<string,File>(),aliases:new Map<string,VoicebankAlias>(),
        buffers:new Map<File,DecodedVoicebankSample>(),decodedBytes:0,stats:{files:0,aliases:0,loaded:0},
      };
      let voicebankImportGeneration=0;
      let delaySend:GainNode|null=null,delayNode:DelayNode|null=null,delayFeedback:GainNode|null=null;
      let echoFilter:BiquadFilterNode|null=null,echoShaper:WaveShaperNode|null=null,echoWet:GainNode|null=null,dryGain:GainNode|null=null;
      let activeNodes=new Set<OscillatorNode>();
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
        const first=metadata[0],relative=normalizeVoicePath(first.webkitRelativePath||first.name);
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
        const reserved=file.size;voicebank.decodedBytes+=reserved;
        try{
          const buffer=await audioContext.decodeAudioData(await file.arrayBuffer());
          voicebank.buffers.set(file,{buffer,bytes:reserved});voicebank.stats.loaded=voicebank.buffers.size;syncVoicebankUI();return buffer;
        }catch(error){voicebank.decodedBytes=Math.max(0,voicebank.decodedBytes-reserved);throw new Error('Could not decode '+file.name+': '+String((error as Error)?.message||error).slice(0,120));}
      };
      const resolveVoiceAlias=(phones:string[],previousVowel:string,custom:Map<string,string>)=>{
        const aliases=voicebank.aliases,context=normalizeVoicePhone(previousVowel);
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
      const playVoicebankSample=(entry:VoicebankAlias,midi:number,when:number,duration:number,isVowel:boolean)=>{
        const ctx=audioContext,bus=mixBus,decoded=voicebank.buffers.get(entry.file);
        if(!ctx||!bus||!decoded)return false;
        const buffer=decoded.buffer,source=ctx.createBufferSource(),gain=ctx.createGain(),pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
        source.buffer=buffer;
        const offset=Math.max(0,Math.min(Math.max(0,buffer.duration-.025),entry.offset/1000));
        const requestedEnd=entry.cutoff<0?buffer.duration+entry.cutoff/1000:entry.cutoff>0?entry.cutoff/1000:buffer.duration;
        const end=Math.min(buffer.duration,Math.max(offset+.02,requestedEnd));
        source.playbackRate.value=Math.max(.5,Math.min(2,Math.pow(2,(midi-state.vocalRootPitch)/12)));
        const consonantEnd=Math.min(end-.01,offset+Math.max(0,entry.consonant)/1000);
        if(isVowel&&end-offset>.08&&consonantEnd<end-.04){source.loop=true;source.loopStart=Math.max(offset+.01,consonantEnd);source.loopEnd=end;}
        const preutterance=Math.max(0,Math.min(.25,entry.preutterance/1000)),scheduledAt=Math.max(ctx.currentTime+.004,when-preutterance);
        gain.gain.setValueAtTime(.0001,scheduledAt);gain.gain.linearRampToValueAtTime(.095,scheduledAt+Math.min(.025,Math.max(.006,entry.overlap/1000||.012)));
        gain.gain.setTargetAtTime(.0001,when+Math.max(.035,duration-.035),.025);
        source.connect(gain);if(pan){pan.pan.value=0;gain.connect(pan);pan.connect(bus);}else gain.connect(bus);
        source.onended=()=>{voicebankSampleNodes.delete(source);try{source.disconnect();gain.disconnect();pan?.disconnect();}catch{}};
        source.start(scheduledAt,offset);source.stop(when+duration+.08);voicebankSampleNodes.add(source);return true;
      };
      const singVoicebank=async()=>{
        const generation=voicebankImportGeneration,ctx=audioContext;if(!ctx||!mixBus||!voicebank.aliases.size)return false;
        const custom=parseVoicebankAliasOverrides(),queue:Array<{entry:VoicebankAlias|null;note:VocalNote;at:number;duration:number;isVowel:boolean}>=[];
        const requiredFiles=new Set<File>();let cursor=0,previousVowel='';let missing=0;
        for(const note of vocalNotes){
          const phones=note.phones.length?note.phones.slice():[note.vowel],weights=phones.map(phone=>isArpabetVowel(phone)?1.35:.62);
          const total=weights.reduce((sum,value)=>sum+value,0)||1;let index=0,local=0;
          while(index<phones.length){
            const resolved=resolveVoiceAlias(phones.slice(index),previousVowel,custom),count=resolved?Math.max(1,Math.min(phones.length-index,resolved.count)):1;
            const group=phones.slice(index,index+count),weight=weights.slice(index,index+count).reduce((sum,value)=>sum+value,0);
            const duration=note.duration*weight/total,entry=resolved?.entry||null,isVowel=group.some(isArpabetVowel);
            if(entry)requiredFiles.add(entry.file);else missing++;
            queue.push({entry,note,at:cursor+local,duration,isVowel});
            group.forEach(phone=>{if(isArpabetVowel(phone))previousVowel=normalizeVoicePhone(phone);});
            local+=duration;index+=count;
          }
          cursor+=note.duration+.035;
        }
        const failedFiles=new Set<File>();
        for(const file of requiredFiles){
          if(generation!==voicebankImportGeneration)throw new Error('Voicebank changed while samples were loading. Play again.');
          try{await decodeVoiceSample(file);}catch{failedFiles.add(file);}
        }
        if(generation!==voicebankImportGeneration)throw new Error('Voicebank changed while samples were loading. Play again.');
        const started=ctx.currentTime+.06;let played=0;
        for(const item of queue){
          const when=started+item.at;
          if(item.entry&&!failedFiles.has(item.entry.file)){if(playVoicebankSample(item.entry,item.note.midi,when,item.duration,item.isVowel))played++;}
          else playMidi(item.note.midi,when,Math.max(.04,item.duration),.22);
        }
        const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=true;
        const stop=$('[data-echo-vocal-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=false;
        setVocalStatus(played?'VOICEBANK SINGING / '+played+' SAMPLES'+(missing||failedFiles.size?' / '+(missing+failedFiles.size)+' SYNTHETIC FALLBACKS':''):'NO PLAYABLE SAMPLES / USING FORMANT FALLBACK');
        vocalPlaybackTimer=window.setTimeout(()=>{vocalPlaybackTimer=0;stopVocal();setVocalStatus('VOICE COMPLETE / LOCAL VOICEBANK');},Math.max(250,(cursor+.15)*1000));
        return played>0;
      };
      const readPayload=(raw:string|null)=>parseLegacy(raw);
      const legacyState=readPayload(readLegacy(LEGACY.session));
      const migrateSlot=async(id:string,payload:JsonValue|null):Promise<StoredRecord|null>=>{
        const current=await storage.getRecord(id);
        if(current)return current;
        if(payload===null)return null;
        const created=await storage.compareAndPut(id,null,payload);
        return created??storage.getRecord(id);
      };
      const oldState=legacyState;
      const oldEcho=readPayload(readLegacy(LEGACY.oldEcho));
      const oldChoir=readPayload(readLegacy(LEGACY.oldChoir));
      const oldSongbook=readPayload(readLegacy(LEGACY.songs));
      const oldStudies=readPayload(readLegacy(LEGACY.studies));
      const oldArcade=readPayload(readLegacy(LEGACY.arcade));
      const oldPalettes=readPayload(readLegacy(LEGACY.palettes));
      const oldTheme=readLegacy(LEGACY.theme);
      const oldMuted=readLegacy(LEGACY.muted);
      const oldVolume=readLegacy(LEGACY.volume);
      const oldAudioSet=readLegacy(LEGACY.audioSet);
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
        const aliasOverrides=$('[data-echo-alias-overrides]') as HTMLTextAreaElement|null;if(aliasOverrides)aliasOverrides.value=state.vocalAliasOverrides;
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
          const tools=await loadWordIntelligence(),overrides=parseVocalOverrides(),words=(phrase.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g)||[]).slice(0,80);
          const scale=SCALES[state.scale]??[0,2,3,5,7,8,10],notes:VocalNote[]=[],unmatched:string[]=[];
          for(const word of words){
            const entry=tools.lookup(word),phones=(overrides.get(word.toLowerCase())??entry?.phones??null)?.slice(0,64);
            if(!phones){unmatched.push(word);continue;}
            const vowels=phones.map((phone,index)=>({phone,index,vowel:phone.replace(/[012]$/,'')})).filter(item=>Object.hasOwn(VOWEL_FORMANTS,item.vowel));
            if(!vowels.length){unmatched.push(word);continue;}
            let segmentStart=0,wordStart=notes.length;
            for(const vowel of vowels){
              const segment=phones.slice(segmentStart,vowel.index+1);segmentStart=vowel.index+1;
              const stress=Number(/[012]$/.exec(vowel.phone)?.[0]??0),degree=(notes.length*2+(stress===1?2:stress===2?1:0))%scale.length;
              const octave=stress===1?12:stress===2?7:0,contour=notes.length%4===3?-5:0;
              const midi=Math.max(48,Math.min(84,state.vocalRootPitch+(scale[degree]??0)+octave+contour));
              const duration=Math.max(.15,(60/state.bpm)*(stress===1?1.08:stress===2?.84:.68));
              notes.push({word,phones:segment,vowel:vowel.vowel,stress,midi,duration});
              if(notes.length>=128)break;
            }
            if(notes.length>wordStart&&segmentStart<phones.length)notes[notes.length-1].phones.push(...phones.slice(segmentStart));
            if(notes.length>=128)break;
          }
          vocalNotes=notes;stopVocal();
          const preview=$('[data-echo-vocal-preview]');if(preview){preview.replaceChildren();if(!notes.length){const empty=document.createElement('span');empty.textContent='No recognized vowel phonemes were found. Add a custom pronunciation for unmatched words.';preview.append(empty);}else notes.forEach((note,index)=>{const chip=document.createElement('span');chip.className='echo-vocal-note';chip.dataset.echoVocalNote=String(index);chip.title=note.phones.join(' ');const word=document.createElement('b'),detail=document.createElement('small');word.textContent=note.word;detail.textContent=note.vowel+' / '+pianoNoteLabel(note.midi);chip.append(word,detail);preview.append(chip);});}
          const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=!notes.length;
          setVocalStatus(notes.length+' syllables generated from '+words.length+' words.'+(unmatched.length?' Unmatched: '+[...new Set(unmatched)].slice(0,8).join(', '):' All words matched.'));
          scheduleSave();
        }catch(error){setVocalStatus('SYNTH GENERATION FAILED / '+String((error as Error)?.message||error).slice(0,150));}
        finally{if(generateButton)generateButton.disabled=false;}
      };
      const playVocal=async()=>{
        if(!vocalNotes.length){setVocalStatus('Generate a phoneme melody first.');return;}
        try{
          await ensureAudio();stopVocal();
          if(voicebank.aliases.size){if(await singVoicebank())return;}
          const ctx=audioContext,bus=mixBus;if(!ctx||!bus)return;
          const started=ctx.currentTime+.06;let cursor=started;
          vocalNotes.forEach((note,index)=>{
            const formants=VOWEL_FORMANTS[note.vowel]??[520,1190,2390];
            const source=ctx.createOscillator(),envelope=ctx.createGain(),panner=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
            const formantNodes:AudioNode[]=[];
            source.type='sawtooth';source.frequency.setValueAtTime(midiFrequency(note.midi),cursor);
            const peak=.075*(.72+(note.stress===1?.28:note.stress===2?.12:0));
            envelope.gain.setValueAtTime(.0001,cursor);envelope.gain.exponentialRampToValueAtTime(peak,cursor+.018);envelope.gain.setTargetAtTime(.0001,cursor+Math.max(.06,note.duration-.045),.025);
            formants.forEach((frequency,formantIndex)=>{const filter=ctx.createBiquadFilter(),branch=ctx.createGain();filter.type='bandpass';filter.frequency.setValueAtTime(frequency,cursor);filter.Q.value=formantIndex===0?7:formantIndex===1?9:5;branch.gain.value=[1,.72,.28][formantIndex]??.2;source.connect(filter);filter.connect(branch);branch.connect(envelope);formantNodes.push(filter,branch);});
            if(panner){panner.pan.value=Math.sin(index*.72)*.22;envelope.connect(panner);panner.connect(bus);}else envelope.connect(bus);
            const end=cursor+note.duration;
            source.onended=()=>{activeNodes.delete(source);vocalNodes.delete(source);try{source.disconnect();envelope.disconnect();panner?.disconnect();formantNodes.forEach(node=>node.disconnect());}catch{}};
            source.start(cursor);source.stop(end+.025);activeNodes.add(source);vocalNodes.add(source);
            if(state.vocalVibrato>0){const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=4.8;depth.gain.value=state.vocalVibrato/100*13;lfo.connect(depth);depth.connect(source.detune);lfo.onended=()=>{activeNodes.delete(lfo);vocalNodes.delete(lfo);try{lfo.disconnect();depth.disconnect();}catch{}};lfo.start(cursor);lfo.stop(end+.025);activeNodes.add(lfo);vocalNodes.add(lfo);}
            cursor=end+(index===vocalNotes.length-1?0:(vocalNotes[index+1]?.word===note.word?.035:.105)+(100-state.vocalArticulation)/100*.08);
          });
          const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=true;
          const stop=$('[data-echo-vocal-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=false;
          setVocalStatus('SINGING / '+vocalNotes.length+' FORMANT SYLLABLES');
          vocalPlaybackTimer=window.setTimeout(()=>{vocalPlaybackTimer=0;stopVocal();setVocalStatus('VOICE COMPLETE / LOCAL SYNTHESIS');},Math.max(250,(cursor-started)*1000+120));
        }catch(error){stopVocal();setVocalStatus('AUDIO UNAVAILABLE / '+String((error as Error)?.message||error).slice(0,140));}
      };
      const playNote=(track:number,at:number,duration:number)=>{
        const phrase=state.lyrics.trim();if(!phrase){setVocalStatus('Write a lyric in the lab above first.');return;}
        setVocalStatus('LOADING SHARED PRONUNCIATIONS…');
        const generateButton=$('[data-echo-vocal-generate]') as HTMLButtonElement|null;if(generateButton)generateButton.disabled=true;
        try{
          const tools=await loadWordIntelligence(),overrides=parseVocalOverrides(),words=(phrase.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g)||[]).slice(0,80);
          const scale=SCALES[state.scale]??[0,2,3,5,7,8,10],notes:VocalNote[]=[],unmatched:string[]=[];
          for(const word of words){
            const entry=tools.lookup(word),phones=overrides.get(word.toLowerCase())??entry?.phones??null;
            if(!phones){unmatched.push(word);continue;}
            for(const phone of phones){
              const vowel=phone.replace(/[012]$/,'');
              if(!Object.hasOwn(VOWEL_FORMANTS,vowel))continue;
              const stress=Number(/[012]$/.exec(phone)?.[0]??0);
              const degree=(notes.length*2+(stress===1?2:stress===2?1:0))%scale.length;
              const octave=stress===1?12:stress===2?7:0;
              const contour=notes.length%4===3?-5:0;
              const midi=Math.max(48,Math.min(84,state.vocalRootPitch+(scale[degree]??0)+octave+contour));
              const duration=Math.max(.15,(60/state.bpm)*(stress===1?1.08:stress===2?.84:.68));
              notes.push({word,phones,vowel,stress,midi,duration});
              if(notes.length>=128)break;
            }
            if(notes.length>=128)break;
          }
          vocalNotes=notes;stopVocal();
          const preview=$('[data-echo-vocal-preview]');if(preview){preview.replaceChildren();if(!notes.length){const empty=document.createElement('span');empty.textContent='No recognized vowel phonemes were found. Add a custom pronunciation for unmatched words.';preview.append(empty);}else notes.forEach((note,index)=>{const chip=document.createElement('span');chip.className='echo-vocal-note';chip.dataset.echoVocalNote=String(index);chip.title=note.phones.join(' ');const word=document.createElement('b'),detail=document.createElement('small');word.textContent=note.word;detail.textContent=note.vowel+' / '+pianoNoteLabel(note.midi);chip.append(word,detail);preview.append(chip);});}
          const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=!notes.length;
          setVocalStatus(notes.length+' syllables generated from '+words.length+' words.'+(unmatched.length?' Unmatched: '+[...new Set(unmatched)].slice(0,8).join(', '):' All words matched.'));
          scheduleSave();
        }catch(error){setVocalStatus('SYNTH GENERATION FAILED / '+String((error as Error)?.message||error).slice(0,150));}
        finally{if(generateButton)generateButton.disabled=false;}
      };
      const playVocal=async()=>{
        if(!vocalNotes.length){setVocalStatus('Generate a phoneme melody first.');return;}
        try{
          await ensureAudio();stopVocal();
          const ctx=audioContext,bus=mixBus;if(!ctx||!bus)return;
          const started=ctx.currentTime+.06;
          let cursor=started;
          vocalNotes.forEach((note,index)=>{
            const formants=VOWEL_FORMANTS[note.vowel]??[520,1190,2390];
            const source=ctx.createOscillator(),envelope=ctx.createGain(),panner=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
            const formantNodes:AudioNode[]=[];
            source.type='sawtooth';source.frequency.setValueAtTime(midiFrequency(note.midi),cursor);
            const peak=.075*(.72+(note.stress===1?.28:note.stress===2?.12:0));
            envelope.gain.setValueAtTime(.0001,cursor);envelope.gain.exponentialRampToValueAtTime(peak,cursor+.018);envelope.gain.setTargetAtTime(.0001,cursor+Math.max(.06,note.duration-.045),.025);
            formants.forEach((frequency,formantIndex)=>{const filter=ctx.createBiquadFilter(),branch=ctx.createGain();filter.type='bandpass';filter.frequency.setValueAtTime(frequency,cursor);filter.Q.value=formantIndex===0?7:formantIndex===1?9:5;branch.gain.value=[1,.72,.28][formantIndex]??.2;source.connect(filter);filter.connect(branch);branch.connect(envelope);formantNodes.push(filter,branch);});
            if(panner){panner.pan.value=Math.sin(index*.72)*.22;envelope.connect(panner);panner.connect(bus);}else envelope.connect(bus);
            const end=cursor+note.duration;
            source.onended=()=>{activeNodes.delete(source);vocalNodes.delete(source);try{source.disconnect();envelope.disconnect();panner?.disconnect();formantNodes.forEach(node=>node.disconnect());}catch{}};
            source.start(cursor);source.stop(end+.025);activeNodes.add(source);vocalNodes.add(source);
            if(state.vocalVibrato>0){const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=4.8;depth.gain.value=state.vocalVibrato/100*13;lfo.connect(depth);depth.connect(source.detune);lfo.onended=()=>{activeNodes.delete(lfo);vocalNodes.delete(lfo);try{lfo.disconnect();depth.disconnect();}catch{}};lfo.start(cursor);lfo.stop(end+.025);activeNodes.add(lfo);vocalNodes.add(lfo);}
            const gap=index===vocalNotes.length-1?0:(vocalNotes[index+1]?.word===note.word?.035:.105)+(100-state.vocalArticulation)/100*.08;
            cursor=end+gap;
          });
          const play=$('[data-echo-vocal-play]') as HTMLButtonElement|null;if(play)play.disabled=true;
          const stop=$('[data-echo-vocal-stop]') as HTMLButtonElement|null;if(stop)stop.disabled=false;
          setVocalStatus('SINGING / '+vocalNotes.length+' FORMANT SYLLABLES');
          vocalPlaybackTimer=window.setTimeout(()=>{vocalPlaybackTimer=0;stopVocal();setVocalStatus('VOICE COMPLETE / LOCAL SYNTHESIS');},Math.max(250,(cursor-started)*1000+120));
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
          context.navigate('/curioid/throat-lab.html?phrase='+encodeURIComponent(phrase));return;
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
      root.addEventListener('click',onClick);
      root.addEventListener('input',onInput);
      root.addEventListener('change',onChange);
      root.dataset.state='ready';
      setStatus(sessionRecord?'RECOVERED / 2.0 WORKSPACE':'NEW / READY TO CREATE', 'good');
      context.registerCleanup(()=>{root.removeEventListener('click',onClick);root.removeEventListener('input',onInput);root.removeEventListener('change',onChange);stopVocal();});
      const flush=async()=>{
        if(pendingSaveTimer){window.clearTimeout(pendingSaveTimer);pendingSaveTimer=0;await saveSession();}
        await saveQueue;
        if(preferenceSaveTimer){window.clearTimeout(preferenceSaveTimer);preferenceSaveTimer=0;await savePreferences();}
      };
      return {
        async pause(){paused=true;stop();if(audioContext&&audioContext.state==='running')await audioContext.suspend();},
        async resume(){paused=false;},
        async save(){await flush();if(audioContext&&audioContext.state==='running')await audioContext.suspend();},
        async dispose(){if(disposed)return;try{await flush();}finally{disposed=true;voicebankImportGeneration++;stopVocal();voicebank.files.clear();voicebank.aliases.clear();voicebank.buffers.clear();voicebank.decodedBytes=0;if(pendingSaveTimer)window.clearTimeout(pendingSaveTimer);if(preferenceSaveTimer)window.clearTimeout(preferenceSaveTimer);stop();if(audioContext&&audioContext.state!=='closed')await audioContext.close();audioContext=null;master=null;}},
      };
    },
  };
}
