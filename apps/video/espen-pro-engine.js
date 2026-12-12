/* Espen Pro motion engine. Original CURIOID implementation; no third-party runtime. */
(function (root) {
  'use strict';
  const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
  const EFFECTS = [
    // Entrance & exit
    ['spring','Spring Pop','Entrance','Elastic scale with a soft landing'],['bounceWobble','Bounce Wobble','Entrance','A playful overshoot and settle'],
    ['slideGlow','Slide & Glow','Entrance','Slide in with a teal rim'],['fadeIn','Soft Fade','Entrance','A clean opacity reveal'],['zoomPop','Zoom Pop','Entrance','Fast scale pop'],
    ['spinIn','Spin In','Entrance','Rotate into position'],['riseIn','Rise Up','Entrance','Lift into the frame'],['fallIn','Drop In','Entrance','Drop into place'],
    ['blurIn','Focus In','Entrance','Sharpen from a soft blur'],['wipeLeft','Wipe From Left','Entrance','Reveal from the left edge'],['wipeRight','Wipe From Right','Entrance','Reveal from the right edge'],
    ['wipeUp','Wipe From Below','Entrance','Reveal upward'],['elasticIn','Elastic Landing','Entrance','Overshoot with elastic rebound'],['trackingIn','Tracking In','Entrance','Letters tighten into place'],
    ['fadeOut','Soft Fade Out','Exit','Fade away near the end'],['slideOutLeft','Slide Out Left','Exit','Leave to the left'],['slideOutRight','Slide Out Right','Exit','Leave to the right'],['shrinkAway','Shrink Away','Exit','Shrink into the background'],
    // Typography
    ['typewriter','Typewriter','Text Motion','Reveal one character at a time'],['typewriterWords','Word Reveal','Text Motion','Reveal one word at a time'],['wordPop','Word Pop','Text Motion','Pop each word into place'],
    ['wordRise','Word Rise','Text Motion','Lift words into view'],['wordDrop','Word Drop','Text Motion','Drop words into place'],['wordBounce','Word Bounce','Text Motion','Bounce each word independently'],
    ['wordSlide','Word Slide','Text Motion','Slide each word from the side'],['wordWave','Word Wave','Text Motion','Send a wave through the words'],['wordCascade','Word Cascade','Text Motion','Cascade words in sequence'],
    ['letterCascade','Letter Cascade','Text Motion','Cascade individual characters'],['karaoke','Karaoke Highlight','Text Motion','Highlight the active word'],['markerSweep','Marker Sweep','Text Motion','Sweep a teal marker under the words'],
    ['splitReveal','Split Reveal','Text Motion','Open the phrase from its center'],['characterReveal','Character Drift','Text Motion','Drift letters into the line'],
    // Motion paths
    ['pulseBeat','Pulse Beat','Motion Paths','Rhythmic scale pulse'],['floatHover','Float Hover','Motion Paths','Gentle levitation'],['kenBurns','Ken Burns','Motion Paths','Slow cinematic pan and zoom'],
    ['focusZoom','Focus Zoom','Motion Paths','Punch in and settle'],['drift','Slow Drift','Motion Paths','A slow diagonal drift'],['bob','Bob','Motion Paths','A relaxed up-and-down loop'],
    ['sway','Sway','Motion Paths','Rock gently from side to side'],['pendulum','Pendulum','Motion Paths','Swing through a wide arc'],['orbit','Orbit','Motion Paths','Travel in a circular path'],
    ['figureEight','Figure Eight','Motion Paths','Move through a smooth infinity path'],['wiggle','Wiggle','Motion Paths','Small playful movement'],['shake','Shake','Motion Paths','Short attention shake'],
    ['jitter','Jitter','Motion Paths','Tiny irregular movement'],['bounceLoop','Bounce Loop','Motion Paths','Repeated squash and bounce'],['spinLoop','Spin Loop','Motion Paths','Continuous rotation'],
    ['turntable','Turntable','Motion Paths','Slow full rotation'],['hop','Hop','Motion Paths','A quick vertical hop'],['spiral','Spiral','Motion Paths','Spiral toward the resting point'],
    ['zoomBreath','Zoom Breath','Motion Paths','A slow breathing zoom'],['yoyo','Yo-Yo','Motion Paths','Move out and return'],['zigzag','Zigzag','Motion Paths','A controlled diagonal zigzag'],
    // Attention & focus
    ['cursorLoupe','Cursor Loupe','Focus & Cursor','Magnify the pointer area'],['cursorHalo','Cursor Halo','Focus & Cursor','Draw a soft cursor halo'],['cursorSpot','Cursor Spotlight','Focus & Cursor','Dim the frame around the pointer'],
    ['vignetteFocus','Vignette Focus','Focus & Cursor','Darken the frame edges'],['flashBeat','Flash Highlight','Focus & Cursor','A brief teal highlight'],['spotlightPulse','Spotlight Pulse','Focus & Cursor','Pulse an attention spotlight'],
    ['focusSweep','Focus Sweep','Focus & Cursor','Move the focus across the frame'],['blurPulse','Blur Pulse','Focus & Cursor','A soft focus pulse']
  ].map(([id,name,group,description]) => Object.freeze({id,name,group,description}));
  const EFFECT_IDS = new Set(EFFECTS.map(e => e.id));
  const TEXT_MOTIONS = new Set(['typewriter','typewriterWords','trackingIn','wordPop','wordRise','wordDrop','wordBounce','wordSlide','wordWave','wordCascade','letterCascade','karaoke','markerSweep','splitReveal','characterReveal']);
  const clampProjectNumber = (value, min, max, fallback) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return clamp(n, min, max);
  };
  function validateProject(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Project must be a JSON object.');
    if (input.app !== 'Espen Pro') throw new Error('This file is not an Espen Pro project.');
    const version = Number(input.version);
    if (![3,4].includes(version)) throw new Error('Unsupported Espen Pro project version.');
    const duration = Number(input.duration);
    if (!Number.isFinite(duration) || duration < 0.25 || duration > 3600) throw new Error('Project duration must be between 0.25 seconds and 60 minutes.');
    const width = Number(input.canvasSize?.width), height = Number(input.canvasSize?.height);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 320 || height < 240 || width > 3840 || height > 3840 || width * height > 14745600) throw new Error('Canvas dimensions exceed safe project limits.');
    if (!Array.isArray(input.clips) || input.clips.length > 256) throw new Error('Project must contain no more than 256 clips.');
    const ids = new Set();
    const allowedTracks = new Set(['media','audio','overlay','caption']);
    const allowedKinds = new Set(['video','audio','image','callout','blur','spotlight','caption','title','lower-third']);
    const clips = input.clips.map((raw, index) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`Clip ${index + 1} is invalid.`);
      const id = String(raw.id || '');
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ids.has(id)) throw new Error(`Clip ${index + 1} has an invalid or duplicate ID.`);
      ids.add(id);
      if (!allowedTracks.has(raw.track) || !allowedKinds.has(raw.kind)) throw new Error(`Clip ${id} has an unsupported track or type.`);
      const compatible = {media:['video','image'],audio:['audio'],overlay:['callout','blur','spotlight','title','lower-third'],caption:['caption','title']};
      if(!compatible[raw.track].includes(raw.kind))throw new Error(`Clip ${id} has a type that does not belong on its track.`);
      const start = Number(raw.start), end = Number(raw.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > duration + 0.01) throw new Error(`Clip ${id} has invalid timing.`);
      const behavior = String(raw.behavior || 'none');
      if (behavior !== 'none' && !EFFECT_IDS.has(behavior)) throw new Error(`Clip ${id} uses an unknown effect.`);
      if(raw.text!=null&&typeof raw.text!=='string')throw new Error(`Clip ${id} text must be a string.`);
      if(raw.title!=null&&typeof raw.title!=='string')throw new Error(`Clip ${id} title must be a string.`);
      const text = raw.text == null ? undefined : raw.text.slice(0, 4000);
      const title = (raw.title || raw.kind).slice(0, 180);
      const clean = {
        id, track: raw.track, kind: raw.kind, title, start, end, behavior,
        sourceStart: clampProjectNumber(raw.sourceStart, 0, 3600, 0),
        volume: clampProjectNumber(raw.volume,0,200,100),
        x: clampProjectNumber(raw.x, 0, width, 80), y: clampProjectNumber(raw.y, 0, height, 80),
        w: clampProjectNumber(raw.w, 40, width, 280), h: clampProjectNumber(raw.h, 28, height, 64),
        fontSize: clampProjectNumber(raw.fontSize, 10, 180, raw.kind === 'title' ? 64 : 24),
        fontFamily: ['sans-serif','serif','monospace','Arial','Georgia','Inter'].includes(raw.fontFamily) ? raw.fontFamily : 'sans-serif',
        align: ['left','center','right'].includes(raw.align) ? raw.align : 'left',
        textColor: /^#[0-9a-f]{6}$/i.test(raw.textColor || '') ? raw.textColor : '#f8fafc',
        accentColor: /^#[0-9a-f]{6}$/i.test(raw.accentColor || '') ? raw.accentColor : '#2dd4bf',
        fit: raw.fit === 'contain' ? 'contain' : 'cover',
        requiresMediaRelink: Boolean(raw.requiresMediaRelink),
        mediaName: typeof raw.mediaName === 'string' ? raw.mediaName.slice(0,180) : title,
        mediaSourceId: typeof raw.mediaSourceId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(raw.mediaSourceId) ? raw.mediaSourceId : '',
        trackIndex: Math.round(clampProjectNumber(raw.trackIndex,0,2,0)),
        mediaLayout: raw.mediaLayout==='pip'||(raw.mediaLayout==null&&Number(raw.trackIndex)>0)?'pip':'full'
      };
      if (text !== undefined) clean.text = text;
      if (raw.keyframes !== undefined) {
        if (!Array.isArray(raw.keyframes) || raw.keyframes.length > 64) throw new Error(`Clip ${id} has too many keyframes.`);
        const seenTimes = new Set();
        clean.keyframes = raw.keyframes.map((key, keyIndex) => {
          const time = Number(key?.time);
          if (!Number.isFinite(time) || time < 0 || time > end - start) throw new Error(`Clip ${id} keyframe ${keyIndex + 1} has invalid time.`);
          const rounded = Math.round(time * 1000) / 1000;
          if (seenTimes.has(rounded)) throw new Error(`Clip ${id} contains duplicate keyframe times.`);
          seenTimes.add(rounded);
          return { time: rounded, x: clampProjectNumber(key.x, -width, width, 0), y: clampProjectNumber(key.y, -height, height, 0), scale: clampProjectNumber(key.scale, .1, 4, 1), rotation: clampProjectNumber(key.rotation, -360, 360, 0), opacity: clampProjectNumber(key.opacity, 0, 100, 100), easing:['linear','easeIn','easeOut','easeInOut','hold'].includes(key.easing)?key.easing:'easeInOut' };
        }).sort((a,b)=>a.time-b.time);
      } else clean.keyframes=[];
      return clean;
    });
    const frame = input.frame && typeof input.frame === 'object' ? input.frame : {};
    const color = input.color && typeof input.color === 'object' ? input.color : {};
    const audio = input.audio && typeof input.audio === 'object' ? input.audio : {};
    return {
      app:'Espen Pro', version:4, duration, canvasSize:{width,height}, clips,
      frame:{bg:['midnight','slate','dark'].includes(frame.bg)?frame.bg:'midnight',pad:clampProjectNumber(frame.pad,0,140,34),rad:clampProjectNumber(frame.rad,0,64,16),zoom:clampProjectNumber(frame.zoom,0.5,3,1),panX:clampProjectNumber(frame.panX,-100,100,0),panY:clampProjectNumber(frame.panY,-100,100,0),audioOffset:clampProjectNumber(frame.audioOffset,-10,10,0)},
      color:{lut:['none','teal-cinema','crisp-doc','warm-studio'].includes(color.lut)?color.lut:'none',exp:clampProjectNumber(color.exp,0,200,100),con:clampProjectNumber(color.con,0,200,100),sat:clampProjectNumber(color.sat,0,200,100)},
      audio:{gain:clampProjectNumber(audio.gain,0,150,100),fade:clampProjectNumber(audio.fade,0,10,0.5),voiceEq:Boolean(audio.voiceEq)}
    };
  }
  function interpolateKeyframes(clip, absoluteTime) {
    const keys=Array.isArray(clip?.keyframes)?clip.keyframes:[];
    if(!keys.length)return {x:0,y:0,scale:1,rotation:0,opacity:100};
    const local=clamp(absoluteTime-(Number(clip.start)||0),0,Math.max(0,(Number(clip.end)||0)-(Number(clip.start)||0)));
    let before=keys[0],after=keys[keys.length-1];
    for(let i=0;i<keys.length;i++){if(keys[i].time<=local)before=keys[i];if(keys[i].time>=local){after=keys[i];break;}}
    if(before===after)return {...before};
    const raw=clamp((local-before.time)/Math.max(.0001,after.time-before.time));
    const easing=['linear','easeIn','easeOut','easeInOut','hold'].includes(before.easing)?before.easing:'easeInOut';
    const eased=easing==='linear'?raw:easing==='easeIn'?raw*raw:easing==='easeOut'?1-Math.pow(1-raw,2):easing==='hold'?0:raw*raw*(3-2*raw);
    const result={time:local,easing};
    for(const field of ['x','y','scale','rotation','opacity']){
      const fallback=field==='scale'?1:field==='opacity'?100:0;
      const a=Number.isFinite(Number(before[field]))?Number(before[field]):fallback;
      const b=Number.isFinite(Number(after[field]))?Number(after[field]):fallback;
      result[field]=a+(b-a)*eased;
    }
    return result;
  }


  function activeMediaClips(clips, absoluteTime) {
    const chosen = new Map();
    if (!Array.isArray(clips) || !Number.isFinite(absoluteTime)) return [];
    for (const clip of clips) {
      if (!clip || !clip.el || !['media','audio'].includes(clip.track)) continue;
      if (!Number.isFinite(clip.start) || !Number.isFinite(clip.end) || absoluteTime < clip.start || absoluteTime >= clip.end) continue;
      const previous = chosen.get(clip.el);
      // Split segments intentionally share one media element. At a cut, the
      // segment with the latest start is the sole owner of that element.
      if (!previous || clip.start > previous.start) chosen.set(clip.el, clip);
    }
    return [...chosen.values()];
  }

  function transform(id, p) {
    p = clamp(p); const enter = clamp(p / 0.24), tail = clamp((p - 0.78) / 0.22);
    const base = {scaleX:1,scaleY:1,dx:0,dy:0,rotation:0,alpha:1,glow:false,reveal:1,revealMode:'none',flash:0,vignette:0,blur:0,wipe:0};
    const set = values => Object.assign(base, values);
    switch (id) {
      case 'spring': return set({scaleX:.85+.15*(1-Math.pow(1-enter,3)*Math.cos(enter*Math.PI*1.5)),scaleY:.85+.15*(1-Math.pow(1-enter,3)*Math.cos(enter*Math.PI*1.5)),dy:(1-enter)*14,alpha:Math.min(1,enter*1.5)});
      case 'bounceWobble': return set({scaleX:1+Math.sin(enter*Math.PI*3)*Math.pow(1-enter,2)*.16,scaleY:1-Math.sin(enter*Math.PI*3)*Math.pow(1-enter,2)*.12,dy:-Math.abs(Math.sin(enter*Math.PI*2))*(1-enter)*18,alpha:Math.min(1,enter*1.6),glow:true});
      case 'slideGlow': return set({dx:(1-enter)*-40,alpha:Math.min(1,enter*1.4),glow:true});
      case 'fadeIn': return set({alpha:enter});
      case 'zoomPop': return set({scaleX:.72+.28*enter,scaleY:.72+.28*enter,alpha:enter,glow:enter<.8});
      case 'spinIn': return set({rotation:(1-enter)*-.18,scaleX:.82+.18*enter,scaleY:.82+.18*enter,alpha:enter});
      case 'riseIn': return set({dy:(1-enter)*48,alpha:enter});
      case 'fallIn': return set({dy:-(1-enter)*52,alpha:enter});
      case 'blurIn': return set({blur:(1-enter)*10,alpha:enter});
      case 'wipeLeft': return set({wipe:enter,dx:(1-enter)*-8,alpha:1});
      case 'wipeRight': return set({wipe:enter,dx:(1-enter)*8,alpha:1});
      case 'wipeUp': return set({wipe:enter,dy:(1-enter)*8,alpha:1});
      case 'elasticIn': return set({scaleX:Math.max(.05,1-Math.pow(1-enter,3)*Math.cos(enter*Math.PI*2.7)*.25),scaleY:Math.max(.05,1-Math.pow(1-enter,3)*Math.cos(enter*Math.PI*2.7)*.25),alpha:enter,glow:true});
      case 'trackingIn': return set({revealMode:'tracking',reveal:enter,dx:(1-enter)*10,alpha:enter});
      case 'fadeOut': return set({alpha:1-tail});
      case 'slideOutLeft': return set({dx:-tail*70,alpha:1-tail});
      case 'slideOutRight': return set({dx:tail*70,alpha:1-tail});
      case 'shrinkAway': return set({scaleX:1-tail*.55,scaleY:1-tail*.55,alpha:1-tail});
      case 'typewriter': return set({reveal:clamp(p/.45),revealMode:'characters'});
      case 'typewriterWords': return set({reveal:clamp(p/.58),revealMode:'words'});
      case 'wordPop': case 'wordRise': case 'wordDrop': case 'wordBounce': case 'wordSlide': case 'wordWave': case 'wordCascade': case 'letterCascade': case 'karaoke': case 'markerSweep': case 'splitReveal': case 'characterReveal': return set({reveal:clamp(p/.68),revealMode:id});
      case 'pulseBeat': {const b=1+Math.sin(p*Math.PI*6)*.05;return set({scaleX:b,scaleY:b,glow:b>1.02});}
      case 'floatHover': return set({dx:Math.cos(p*Math.PI*2)*5,dy:Math.sin(p*Math.PI*4)*7});
      case 'kenBurns': return set({scaleX:1+p*.09,scaleY:1+p*.09,dx:(p-.5)*20,dy:(p-.5)*-12});
      case 'focusZoom': {const z=Math.sin(Math.min(1,p*2)*Math.PI);return set({scaleX:1+z*.14,scaleY:1+z*.14,glow:z>.2});}
      case 'drift': return set({dx:Math.sin(p*Math.PI*2)*22,dy:Math.cos(p*Math.PI*2)*12});
      case 'bob': return set({dy:Math.sin(p*Math.PI*2)*13});
      case 'sway': return set({rotation:Math.sin(p*Math.PI*2)*.045});
      case 'pendulum': return set({rotation:Math.sin(p*Math.PI*2)*.16});
      case 'orbit': return set({dx:Math.cos(p*Math.PI*2)*30,dy:Math.sin(p*Math.PI*2)*20});
      case 'figureEight': return set({dx:Math.sin(p*Math.PI*2)*34,dy:Math.sin(p*Math.PI*4)*17});
      case 'wiggle': return set({dx:Math.sin(p*Math.PI*14)*4,rotation:Math.sin(p*Math.PI*12)*.025});
      case 'shake': return set({dx:Math.sin(p*Math.PI*18)*(1-p)*11,rotation:Math.sin(p*Math.PI*16)*(1-p)*.035});
      case 'jitter': return set({dx:Math.sin(p*Math.PI*31)*2.5,dy:Math.cos(p*Math.PI*27)*2.5});
      case 'bounceLoop': {const b=Math.abs(Math.sin(p*Math.PI*3));return set({dy:-b*18,scaleX:1+b*.05,scaleY:1-b*.05});}
      case 'spinLoop': return set({rotation:p*Math.PI*2});
      case 'turntable': return set({rotation:p*Math.PI*2,scaleX:.88+.12*Math.abs(Math.cos(p*Math.PI*2)),glow:false});
      case 'hop': return set({dy:-Math.pow(Math.max(0,Math.sin(p*Math.PI*4)),1.6)*28});
      case 'spiral': return set({dx:Math.cos(p*Math.PI*4)*(1-p)*30,dy:Math.sin(p*Math.PI*4)*(1-p)*30,scaleX:.75+.25*p,scaleY:.75+.25*p});
      case 'zoomBreath': {const s=1+Math.sin(p*Math.PI*2)*.045;return set({scaleX:s,scaleY:s});}
      case 'yoyo': return set({dx:Math.sin(p*Math.PI*2)*36});
      case 'zigzag': return set({dx:(p-.5)*48,dy:(Math.round(p*6)%2?1:-1)*10});
      case 'cursorLoupe': case 'cursorHalo': case 'cursorSpot': return base;
      case 'vignetteFocus': return set({vignette:Math.sin(p*Math.PI)*.55});
      case 'flashBeat': return set({glow:true,flash:Math.max(0,1-enter*1.4)*.45});
      case 'spotlightPulse': return set({glow:true,vignette:.25+Math.sin(p*Math.PI*4)*.12});
      case 'focusSweep': return set({dx:Math.sin(p*Math.PI)*18,glow:true});
      case 'blurPulse': return set({blur:Math.max(0,Math.sin(p*Math.PI*2))*4});
      default: return base;
    }
  }
  const api = Object.freeze({ EFFECTS, EFFECT_IDS, TEXT_MOTIONS, clamp, transform, validateProject, interpolateKeyframes, activeMediaClips });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EspenProEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
