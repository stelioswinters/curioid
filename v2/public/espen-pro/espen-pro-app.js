const ENGINE = window.EspenProEngine;
    if (!ENGINE) throw new Error('Espen Pro motion engine did not load.');
    const $ = (id) => document.getElementById(id);
    const canvas = $("stage");
    const ctx = canvas.getContext("2d", { alpha: false });

    // Cached offscreen backdrop canvas for zero per-frame gradient overhead
    const bgCache = document.createElement("canvas");
    const bgCtx = bgCache.getContext("2d", { alpha: false });
    let bgCacheKey = "";

    const state = {
      duration: 20,
      currentTime: 0,
      playing: false,
      lastTs: null,
      selectedId: "ov1",
      stageDrag: null,
      timelineDrag: null,
      scrubbingLane: false,
      pointer: { x: 640, y: 360, pulse: 0 },
      camStream: null,
      camVideo: Object.assign(document.createElement("video"), { muted: true, autoplay: true, playsInline: true }),
      recorder: null,
      recChunks: [],
      captureResources: null,
      audioGraph: null,
      exporting: false,
      exportRecorder: null,
      exportStream: null,
      ownedBlobUrls: new Set(),
      exportMime: 'video/webm',
      exportStartedAt: 0,
      raf: 0,
      dirty: true,
      showSelection: true,
      frame: { bg: "midnight", pad: 34, rad: 16, zoom: 1, panX: 0, panY: 0, audioOffset: 0 },
      color: { lut: "none", exp: 100, con: 100, sat: 100 },
      audio: { gain: 100, fade: 0.5, voiceEq: true },
      clips: [
        { id: "ov1", track: "overlay", kind: "callout", title: "Callout", text: "Your story, with a little motion.", start: 1, end: 5, x: 110, y: 95, w: 390, h: 76, fontSize: 24, behavior: "wordBounce" },
        { id: "cap1", track: "caption", kind: "caption", title: "Caption", text: "Import a clip, or record your screen to begin.", start: 0.4, end: 4.5, behavior: "typewriterWords" }
      ]
    };

    const history = { undo: [], redo: [], limit: 40, lastCheckpointKey: null };
    function historySnapshot() {
      return {
        duration: state.duration, currentTime: state.currentTime, selectedId: state.selectedId,
        canvasSize: { width: canvas.width, height: canvas.height },
        frame: { ...state.frame }, color: { ...state.color }, audio: { ...state.audio },
        clips: state.clips.map(clip => ({ ...clip, keyframes: Array.isArray(clip.keyframes) ? clip.keyframes.map(key => ({ ...key })) : [] }))
      };
    }
    function historyKey(snapshot) {
      return JSON.stringify({duration:snapshot.duration,canvasSize:snapshot.canvasSize,frame:snapshot.frame,color:snapshot.color,audio:snapshot.audio,clips:snapshot.clips.map(({el,blobUrl,file,...clip})=>clip)});
    }
    function updateHistoryButtons() {
      const undo=$('undoBtn'), redo=$('redoBtn');
      if(undo)undo.disabled=!history.undo.length;
      if(redo)redo.disabled=!history.redo.length;
    }
    function historyCheckpoint() {
      const snapshot=historySnapshot(),key=historyKey(snapshot);
      if(history.lastCheckpointKey===key)return;
      history.undo.push(snapshot);
      if(history.undo.length>history.limit)history.undo.shift();
      history.redo.length=0;history.lastCheckpointKey=key;
      updateHistoryButtons();cleanupOwnedMediaUrls();
    }
    function cleanupOwnedMediaUrls() {
      if(!state.ownedBlobUrls)return;
      const retained=new Set(state.clips.map(clip=>clip.blobUrl).filter(Boolean));
      for(const stack of [history.undo,history.redo])for(const snapshot of stack)for(const clip of snapshot.clips||[])if(clip.blobUrl)retained.add(clip.blobUrl);
      for(const url of [...state.ownedBlobUrls])if(!retained.has(url)){try{URL.revokeObjectURL(url);}catch(_){}state.ownedBlobUrls.delete(url);}
    }
    function restoreHistory(snapshot) {
      state.duration=snapshot.duration;state.currentTime=clamp(snapshot.currentTime,0,snapshot.duration);state.selectedId=snapshot.selectedId;
      canvas.width=snapshot.canvasSize.width;canvas.height=snapshot.canvasSize.height;
      state.frame={...snapshot.frame};state.color={...snapshot.color};state.audio={...snapshot.audio};
      state.clips=snapshot.clips.map(clip=>({...clip,keyframes:(clip.keyframes||[]).map(key=>({...key}))}));
      bgCacheKey='';
      for(const [id,value] of Object.entries({bgStyle:state.frame.bg,padRange:state.frame.pad,radRange:state.frame.rad,zoomRange:state.frame.zoom,panXRange:state.frame.panX,panYRange:state.frame.panY,offsetRange:state.frame.audioOffset,lutStyle:state.color.lut,expRange:state.color.exp,conRange:state.color.con,satRange:state.color.sat,gainRange:state.audio.gain,fadeRange:state.audio.fade}))if($(id))$(id).value=value;
      $('voiceEqCheck').checked=Boolean(state.audio.voiceEq);
      history.lastCheckpointKey=null;cleanupOwnedMediaUrls();syncUI();syncMediaPlayback(true);scheduleRender();
    }
    function undoEdit() {
      if(!history.undo.length)return;
      history.redo.push(historySnapshot());restoreHistory(history.undo.pop());history.lastCheckpointKey=null;updateHistoryButtons();setStatus('Last edit undone.');
    }
    function redoEdit() {
      if(!history.redo.length)return;
      history.undo.push(historySnapshot());if(history.undo.length>history.limit)history.undo.shift();restoreHistory(history.redo.pop());history.lastCheckpointKey=null;updateHistoryButtons();setStatus('Edit restored.');
    }
    $('undoBtn').onclick=undoEdit;$('redoBtn').onclick=redoEdit;

    const fmtTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${(sec % 60).toFixed(1).padStart(4, "0")}`;

    function scheduleRender() {
      state.dirty = true;
      if (!state.raf) state.raf = requestAnimationFrame(loop);
    }
    function newId(prefix='clip') { return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`; }
    function setStatus(message) { const status=$('statusBar'); if(status) status.textContent=String(message||''); }
    function createLocalObjectURL(blob) {
      if (!(blob instanceof Blob)) throw new TypeError('Only locally-held Blob data can become an Espen Pro object URL.');
      const url = URL.createObjectURL(blob);
      if (!url.startsWith('blob:')) { URL.revokeObjectURL(url); throw new Error('The browser did not create a local object URL.'); }
      return url;
    }
    function downloadBlob(blob, filename) {
      const url = createLocalObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = filename; anchor.rel = 'noopener';
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    function updateAudioMaster() {
      if (state.audioGraph?.master) state.audioGraph.master.gain.setTargetAtTime(state.audio.gain / 100, state.audioGraph.context.currentTime, 0.015);
    }
    async function ensureAudioGraph() {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return null;
      if (!state.audioGraph) {
        const context = new AudioContextCtor();
        const master = context.createGain();
        const capture = context.createMediaStreamDestination();
        master.gain.value = state.audio.gain / 100;
        master.connect(context.destination);
        master.connect(capture);
        state.audioGraph = { context, master, capture, sources: new Map() };
      }
      if (state.audioGraph.context.state === 'suspended') await state.audioGraph.context.resume();
      for (const clip of state.clips) {
        const element = clip.el;
        if (!element || !['VIDEO','AUDIO'].includes(element.tagName) || state.audioGraph.sources.has(element)) continue;
        try {
          const source = state.audioGraph.context.createMediaElementSource(element);
          const highPass = state.audioGraph.context.createBiquadFilter(); highPass.type='highpass'; highPass.frequency.value=80;
          const presence = state.audioGraph.context.createBiquadFilter(); presence.type='peaking'; presence.frequency.value=3200; presence.Q.value=.8; presence.gain.value=$('voiceEqCheck').checked?2.5:0;
          const gain = state.audioGraph.context.createGain();
          source.connect(highPass);highPass.connect(presence);presence.connect(gain);gain.connect(state.audioGraph.master);
          state.audioGraph.sources.set(element, { source, highPass, presence, gain });
        } catch (error) {
          console.warn('Espen Pro could not connect a media element to the local audio graph.', error);
        }
      }
      updateAudioMaster();
      return state.audioGraph;
    }
    function updateMediaGains() {
      const graph=state.audioGraph; if(!graph) return;
      const activeByElement=new Map(ENGINE.activeMediaClips(state.clips,state.currentTime).map(clip=>[clip.el,clip]));
      const elements=new Set(state.clips.map(clip=>clip.el).filter(element=>element&&['VIDEO','AUDIO'].includes(element.tagName)));
      for(const element of elements){
        const node=graph.sources.get(element);if(!node)continue;
        const clip=activeByElement.get(element);
        if(!clip){node.gain.gain.setTargetAtTime(0,graph.context.currentTime,.025);continue;}
        const offset=clip.track==='audio'?state.frame.audioOffset:0;
        const local=state.currentTime-clip.start-offset;
        const remaining=clip.end-state.currentTime+offset;
        const fade=Math.max(0,Number(state.audio.fade)||0);
        const fadeIn=fade>0?clamp(local/fade):1;
        const fadeOut=fade>0?clamp(remaining/fade):1;
        const envelope=Math.min(fadeIn,fadeOut);
        const clipGain=clamp(Number(clip.volume??100)/100,0,2);
        node.gain.gain.setTargetAtTime(envelope*clipGain,graph.context.currentTime,.025);
      }
    }
    function syncMediaPlayback(forceSeek=false) {
      const activeByElement=new Map(ENGINE.activeMediaClips(state.clips,state.currentTime).map(clip=>[clip.el,clip]));
      const elements=new Set(state.clips.map(clip=>clip.el).filter(element=>element&&['VIDEO','AUDIO'].includes(element.tagName)));
      for(const element of elements){
        const clip=activeByElement.get(element);
        if(clip){
          const sourceStart=Math.max(0,Number(clip.sourceStart)||0);
          const offset=clip.track==='audio'?state.frame.audioOffset:0;
          const target=Math.max(0,Math.min(Number.isFinite(element.duration)?element.duration:sourceStart+(clip.end-clip.start),sourceStart+(state.currentTime-clip.start)-offset));
          if(forceSeek || Math.abs((element.currentTime||0)-target)>.45){try{element.currentTime=target;}catch(_){}}
          if(state.playing&&element.paused)element.play().catch(()=>{});
          else if(!state.playing&&!element.paused)element.pause();
        }else if(!element.paused)element.pause();
      }
      updateMediaGains();
    }
    function releaseClipResource(clip) {
      if(!clip?.blobUrl) return;
      const stillUsed=state.clips.some(other=>other!==clip && other.blobUrl===clip.blobUrl);
      if(stillUsed) return;
      try { clip.el?.pause?.(); } catch(_) {}
      cleanupOwnedMediaUrls();
    }
    function cleanupCaptureResources() {
      const resources=state.captureResources; state.captureResources=null;
      if(!resources) return;
      for(const stream of [resources.display,resources.mic,resources.recordStream]) stream?.getTracks?.().forEach(track=>{try{track.stop();}catch(_){}});
      resources.context?.close?.().catch(()=>{});
    }

    function updatePlayheadVisual() {
      const overlayW = $("playheadOverlay").clientWidth || 1;
      const ratio = Math.max(0, Math.min(1, state.currentTime / state.duration));
      $("playheadLine").style.transform = `translate3d(${ratio * overlayW}px, 0, 0)`;
      $("timecode").textContent = `${fmtTime(state.currentTime)} / ${fmtTime(state.duration)}`;
      $("scrubber").max = state.duration;
      $("scrubber").value = state.currentTime;
      if (state.dirty) scheduleRender();
    }

    function showSnapGuide(timeSec) {
      const guide = $("snapGuide");
      if (timeSec == null) {
        guide.style.opacity = "0";
        return;
      }
      const overlayW = $("playheadOverlay").clientWidth || 1;
      const ratio = Math.max(0, Math.min(1, timeSec / state.duration));
      guide.style.transform = `translate3d(${ratio * overlayW}px, 0, 0)`;
      guide.style.opacity = "0.9";
    }

    function snapTime(candidate, ignoreClipId, minAllowed = 0, maxAllowed = 3600) {
      const threshold = 0.18;
      const targets = [0, state.currentTime];
      for (const c of state.clips) {
        if (c.id === ignoreClipId) continue;
        targets.push(c.start, c.end);
      }
      let best = candidate;
      let snappedTo = null;
      let minDist = threshold;
      for (const t of targets) {
        const target = Number(t);
        if (!Number.isFinite(target) || target < minAllowed || target > maxAllowed) continue;
        const d = Math.abs(candidate - target);
        if (d < minDist) {
          minDist = d;
          best = target;
          snappedTo = target;
        }
      }
      // Bounds limit snap targets. A genuinely unsnapped drag may still extend
      // the project timeline, but a magnetic snap must never push a clip past
      // the boundary supplied by its caller.
      const value = snappedTo == null
        ? Number(candidate.toFixed(2))
        : Math.min(maxAllowed, Math.max(minAllowed, Number(best.toFixed(2))));
      return { value, snappedTo };
    }

    function computeFilter() {
      let f = `brightness(${state.color.exp}%) contrast(${state.color.con}%) saturate(${state.color.sat}%)`;
      if (state.color.lut === "teal-cinema") f += " hue-rotate(10deg) contrast(1.08)";
      if (state.color.lut === "crisp-doc") f += " contrast(1.14) saturate(1.06)";
      if (state.color.lut === "warm-studio") f += " sepia(0.14) saturate(1.12)";
      return f;
    }

    function behaviorProgress(clip, t) {
      const span = Math.max(0.2, clip.end - clip.start);
      return Math.max(0, Math.min(1, (t - clip.start) / span));
    }

    function applyBehaviorTransform(clip, t) {
      const p=behaviorProgress(clip,t);
      return ENGINE.transform(clip.behavior || 'none',p);
    }

    function keyframeAt(clip,t) { return ENGINE.interpolateKeyframes(clip,t); }
    function renderKeyframePanel() {
      const clip=state.clips.find(item=>item.id===state.selectedId);
      const panel=$('keyframeList');if(!panel)return;
      if(!clip||!['overlay','caption','media'].includes(clip.track)){panel.textContent='Select an overlay, title, caption or media clip to animate.';$('keyframeCount').textContent='0 keys';return;}
      clip.keyframes=Array.isArray(clip.keyframes)?clip.keyframes:[];
      const value=keyframeAt(clip,state.currentTime);
      for(const [id,field] of [['keyX','x'],['keyY','y'],['keyScale','scale'],['keyRotation','rotation'],['keyOpacity','opacity']])$(id).value=String(Math.round(value[field]*100)/100);
      $('keyframeCount').textContent=`${clip.keyframes.length} key${clip.keyframes.length===1?'':'s'}`;
      panel.replaceChildren();
      if(!clip.keyframes.length){$('keyEase').value='easeInOut';panel.textContent='No keyframes yet. Set values above and pin one at the playhead.';return;}
      $('keyEase').value=value.easing||'easeInOut';
      for(const key of clip.keyframes){
        const row=document.createElement('div');row.className='keyframe-item';
        const label=document.createElement('span');label.textContent=`${fmtTime(clip.start+key.time)} · X ${Math.round(key.x)} / Y ${Math.round(key.y)} · ${key.scale.toFixed(2)}× · ${Math.round(key.opacity)}% · ${key.easing||'easeInOut'}`;
        const jump=document.createElement('button');jump.type='button';jump.textContent='Go';jump.addEventListener('click',()=>{state.playing=false;state.currentTime=clip.start+key.time;updatePlayheadVisual();syncMediaPlayback(true);scheduleRender();});
        row.append(label,jump);panel.append(row);
      }
    }
    function readKeyframeControls(){
      return {x:clamp(Number($('keyX').value)||0,-3840,3840),y:clamp(Number($('keyY').value)||0,-3840,3840),scale:clamp(Number($('keyScale').value)||1,.1,4),rotation:clamp(Number($('keyRotation').value)||0,-360,360),opacity:clamp(Number($('keyOpacity').value)||0,0,100),easing:$('keyEase').value};
    }
    function pinKeyframe(){
      const clip=state.clips.find(item=>item.id===state.selectedId);if(!clip||!['overlay','caption','media'].includes(clip.track)){setStatus('Select a media clip, caption or overlay before adding keyframes.');return;}
      clip.keyframes=Array.isArray(clip.keyframes)?clip.keyframes:[];const time=Math.round(clamp(state.currentTime-clip.start,0,clip.end-clip.start)*1000)/1000;
      if(clip.keyframes.length>=64&&!clip.keyframes.some(key=>Math.abs(key.time-time)<.001)){setStatus('This clip already has the maximum of 64 keyframes.');return;}
      const existing=clip.keyframes.find(key=>Math.abs(key.time-time)<.001);const key={time,...readKeyframeControls()};
      historyCheckpoint();
      if(existing)Object.assign(existing,key);else clip.keyframes.push(key);
      clip.keyframes.sort((a,b)=>a.time-b.time);renderKeyframePanel();scheduleRender();setStatus(`Keyframe pinned at ${fmtTime(state.currentTime)}.`);
    }
    $('addKeyframeBtn').onclick=pinKeyframe;
    $('removeKeyframeBtn').onclick=()=>{
      const clip=state.clips.find(item=>item.id===state.selectedId);if(!clip?.keyframes?.length)return;
      const time=state.currentTime-clip.start;const index=clip.keyframes.findIndex(key=>Math.abs(key.time-time)<.06);
      if(index<0){setStatus('There is no keyframe close to the playhead.');return;}
      historyCheckpoint();clip.keyframes.splice(index,1);renderKeyframePanel();scheduleRender();setStatus('Current keyframe removed.');
    };
    $('clearKeyframesBtn').onclick=()=>{const clip=state.clips.find(item=>item.id===state.selectedId);if(clip){historyCheckpoint();clip.keyframes=[];renderKeyframePanel();scheduleRender();setStatus('Keyframes cleared.');}};
    for(const id of ['keyX','keyY','keyScale','keyRotation','keyOpacity','keyEase'])$(id).addEventListener('input',scheduleRender);
    $('keyEase').addEventListener('change',()=>{const clip=state.clips.find(item=>item.id===state.selectedId);if(!clip?.keyframes?.length)return;const time=state.currentTime-clip.start;const key=clip.keyframes.find(item=>Math.abs(item.time-time)<.06);if(!key){setStatus('Select a keyframe to change its outgoing interpolation.');return;}historyCheckpoint();key.easing=$('keyEase').value;renderKeyframePanel();scheduleRender();setStatus(`Keyframe interpolation set to ${key.easing}.`);});

    function renderEffectDeck(filter='') {
      const host=$('effectGroups'); if(!host) return;
      const query=String(filter||'').trim().toLowerCase();
      host.replaceChildren();
      const groups=new Map();
      for(const effect of FX) {
        if(query && !`${effect.name} ${effect.description} ${effect.group}`.toLowerCase().includes(query)) continue;
        if(!groups.has(effect.group)) groups.set(effect.group,[]);
        groups.get(effect.group).push(effect);
      }
      for(const [group,effects] of groups) {
        const details=document.createElement('details'); details.className='effect-group';
        if(!query && group==='Entrance') details.open=true;
        const summary=document.createElement('summary'); summary.textContent=group;
        const count=document.createElement('span'); count.className='effect-group-count'; count.textContent=`${effects.length} effects`; summary.append(count); details.append(summary);
        const grid=document.createElement('div'); grid.className='effect-group-grid';
        for(const effect of effects) {
          const button=document.createElement('button'); button.type='button'; button.className='effect-chip'; button.draggable=true; button.dataset.behavior=effect.id;
          button.textContent=effect.name;
          const small=document.createElement('small'); small.textContent=effect.description; button.append(small);
          button.addEventListener('dragstart',event=>event.dataTransfer.setData('text/behavior',effect.id));
          button.addEventListener('click',()=>applyEffectToSelection(effect.id));
          grid.append(button);
        }
        details.append(grid); host.append(details);
      }
      $('effectCount').textContent=`${query?FX.filter(e=>`${e.name} ${e.description} ${e.group}`.toLowerCase().includes(query)).length:FX.length} FX`;
    }
    function applyEffectToSelection(effectId) {
      if(!ENGINE.EFFECT_IDS.has(effectId)) return;
      const target=state.clips.find(c=>c.id===state.selectedId);
      if(state.clips.length>=256&&!target){setStatus('This project has reached the 256-clip limit.');return;}
      historyCheckpoint();
      if(!target) {
        if(state.clips.length>=256){setStatus('This project has reached the 256-clip limit.');return;}
        const isText=ENGINE.TEXT_MOTIONS.has(effectId);
        const start=Math.min(state.currentTime,3595.5),end=Math.min(3600,Math.max(state.duration,start+4.5));state.duration=end;
        const clip={id:newId(isText?'title':'callout'),track:isText?'caption':'overlay',kind:isText?'title':'callout',title:isText?'Animated title':'Motion card',text:isText?'Make your words move.':'Drag a motion preset onto anything.',start,end,x:90,y:100,w:520,h:110,fontSize:48,behavior:effectId};
        state.clips.push(clip); state.selectedId=clip.id;
      } else target.behavior=effectId;
      syncUI(); setStatus(`Applied ${FX_BY_ID.get(effectId)?.name||effectId}.`);
    }
    $('effectSearch')?.addEventListener('input',event=>renderEffectDeck(event.target.value));
    renderEffectDeck();

    function renderTracks() {
      const lanes = {
        media: [$("lane-media-0"),$("lane-media-1"),$("lane-media-2")],
        audio: [$("lane-audio-0"),$("lane-audio-1"),$("lane-audio-2")],
        overlay: $("lane-overlay"),
        caption: $("lane-caption")
      };
      for(const value of Object.values(lanes))for(const lane of (Array.isArray(value)?value:[value]))lane?.replaceChildren();

      for (const c of state.clips) {
        const lane = Array.isArray(lanes[c.track]) ? lanes[c.track][clamp(Math.round(Number(c.trackIndex)||0),0,2)] : lanes[c.track]; if (!lane) continue;
        const el = document.createElement("div");
        el.className = `clip ${c.track} ${c.id === state.selectedId ? "selected" : ""}`;
        el.dataset.clipId = c.id;
        el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label',`${c.title||c.kind}, ${fmtTime(c.start)} to ${fmtTime(c.end)}. Press Enter to select.`);
        el.style.left = `${(c.start / state.duration) * 100}%`;
        el.style.width = `${Math.max(3, ((c.end - c.start) / state.duration) * 100)}%`;

        const leftTrim = document.createElement("div");
        leftTrim.className = "trim-handle left";
        leftTrim.onpointerdown = (e) => {
          e.stopPropagation();
          el.parentElement?.setPointerCapture?.(e.pointerId);
          historyCheckpoint();
          state.selectedId = c.id;
          state.timelineDrag = { clip: c, mode: "trim-left", startClientX: e.clientX, laneWidth: el.parentElement.getBoundingClientRect().width, origStart: c.start, origEnd: c.end, origSourceStart:Number(c.sourceStart)||0, origKeyframes:(c.keyframes||[]).map(key=>({...key})) };
          syncUI();
        };

        const rightTrim = document.createElement("div");
        rightTrim.className = "trim-handle right";
        rightTrim.onpointerdown = (e) => {
          e.stopPropagation();
          historyCheckpoint();
          state.selectedId = c.id;
          el.parentElement?.setPointerCapture?.(e.pointerId);
          state.timelineDrag = { clip: c, mode: "trim-right", startClientX: e.clientX, laneWidth: el.parentElement.getBoundingClientRect().width, origStart: c.start, origEnd: c.end };
          syncUI();
        };

        const label = document.createElement("span");
        label.textContent = c.text || c.title;
        label.style.overflow = "hidden";
        label.style.textOverflow = "ellipsis";

        el.appendChild(leftTrim);
        el.appendChild(label);

        if (c.behavior && c.behavior !== "none") {
          const badge = document.createElement("span");
          badge.className = "behavior-tag";
          badge.textContent = c.behavior;
          el.appendChild(badge);
        }

        el.appendChild(rightTrim);
        for(const key of (c.keyframes||[])){const marker=document.createElement('span');marker.className='keyframe-marker';marker.style.left=`${clamp(key.time/Math.max(.001,c.end-c.start))*100}%`;marker.title=`Keyframe at ${fmtTime(c.start+key.time)}`;el.appendChild(marker);}

        el.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();state.selectedId=c.id;syncUI();}});
        el.onpointerdown = (e) => {
          e.stopPropagation();
          el.parentElement?.setPointerCapture?.(e.pointerId);
          historyCheckpoint();
          state.selectedId = c.id;
          state.timelineDrag = { clip: c, mode: "move", startClientX: e.clientX, laneWidth: el.parentElement.getBoundingClientRect().width, origStart: c.start, origEnd: c.end, origTrack:c.track, origTrackIndex:Number(c.trackIndex)||0 };
          syncUI();
        };

        el.ondragover = (e) => {
          e.preventDefault();
          el.classList.add("drop-target");
        };
        el.ondragleave = () => el.classList.remove("drop-target");
        el.ondrop = (e) => {
          e.preventDefault();
          el.classList.remove("drop-target");
          const beh = e.dataTransfer.getData("text/behavior");
          if (beh && ENGINE.EFFECT_IDS.has(beh)) {
            historyCheckpoint();
            c.behavior = beh;
            state.selectedId = c.id;
            syncUI();
            $("statusBar").textContent = `Applied "${beh}" motion behavior to ${c.text || c.title}.`;
          }
        };

        lane.appendChild(el);
      }
      scheduleRender();
    }

    function syncUI() {
      updatePlayheadVisual();

      $("padVal").textContent = `${state.frame.pad}px`;
      $("radVal").textContent = `${state.frame.rad}px`;
      $("zoomVal").textContent = `${state.frame.zoom.toFixed(2)}x`;
      $("panXVal").textContent = `${state.frame.panX}%`;
      $("panYVal").textContent = `${state.frame.panY}%`;
      $("offsetVal").textContent = `${state.frame.audioOffset.toFixed(1)}s`;

      $("expVal").textContent = `${state.color.exp}%`;
      $("conVal").textContent = `${state.color.con}%`;
      $("satVal").textContent = `${state.color.sat}%`;

      $("gainVal").textContent = `${state.audio.gain}%`;
      $("fadeVal").textContent = `${state.audio.fade.toFixed(1)}s`;

      const sel = state.clips.find((c) => c.id === state.selectedId);
      $("clipLabelInput").value = sel?.text ?? sel?.title ?? "";
      $("clipLabelInput").disabled = !sel;
      $('clipTrackSelect').value=String(clamp(Math.round(Number(sel?.trackIndex)||0),0,2));
      $('clipTrackSelect').disabled=!sel||!['media','audio'].includes(sel.track);
      $('clipTrackSelect').previousElementSibling.textContent=sel?.track==='audio'?'Selected Audio Lane':'Selected Video Lane';
      $('mediaLayoutSelect').value=sel?.mediaLayout==='pip'?'pip':'full';$('mediaLayoutSelect').disabled=!sel||sel.track!=='media';
      $('clipVolumeRange').value=String(sel?.volume??100);$('clipVolumeVal').textContent=`${Math.round(sel?.volume??100)}%`;
      $('clipVolumeRange').disabled=!sel||!['media','audio'].includes(sel.track);
      $('clipFitSelect').value=sel?.fit==='cover'?'cover':'contain';$('clipFitSelect').disabled=!sel||sel.track!=='media';
      $('clipFontSize').value=String(sel?.fontSize??24);$('clipFontSizeVal').textContent=`${Math.round(sel?.fontSize??24)}px`;$('clipFontSize').disabled=!sel||!['overlay','caption'].includes(sel.track);
      $('clipFontFamily').value=['sans-serif','serif','monospace','Arial','Georgia','Inter'].includes(sel?.fontFamily)?sel.fontFamily:'sans-serif';$('clipFontFamily').disabled=!sel||!['overlay','caption'].includes(sel.track);

      if (sel?.track === "caption" && document.activeElement !== $("captionEditor")) {
        $("captionEditor").value = sel.text || "";
      }

      renderTracks();
      renderKeyframePanel();
    }

    // Minimalist / Full Studio toggle
    function toggleMinimalMode() {
      const isMinimal = document.body.classList.toggle("minimal-mode");
      $("minimalToggleBtn").classList.toggle("active-toggle", !isMinimal);
      $("minimalToggleBtn").textContent = isMinimal ? "⊞ Studio Panels" : "⊟ Minimal View";
      requestAnimationFrame(updatePlayheadVisual);
    }
    $("minimalToggleBtn").onclick = toggleMinimalMode;

    // Keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      const active=document.activeElement,tag=active?.tagName;
      const textEditing=tag==='TEXTAREA'||tag==='SELECT'||(tag==='INPUT'&&['text','number','search','email','url','password'].includes(String(active.type||'').toLowerCase()));
      if(textEditing)return; // Preserve native cursor, selection and text-field undo behavior.
      if ((e.ctrlKey||e.metaKey) && (e.key==='z'||e.key==='Z')) { e.preventDefault(); if(e.shiftKey)redoEdit();else undoEdit(); return; }
      if ((e.ctrlKey||e.metaKey) && (e.key==='y'||e.key==='Y')) { e.preventDefault();redoEdit();return; }
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key==='j'||e.key==='J') { state.frame.audioOffset=clamp(state.frame.audioOffset-.1,-3,3);$('offsetRange').value=state.frame.audioOffset;syncMediaPlayback(true);syncUI(); }
      else if (e.key==='l'||e.key==='L') { state.frame.audioOffset=clamp(state.frame.audioOffset+.1,-3,3);$('offsetRange').value=state.frame.audioOffset;syncMediaPlayback(true);syncUI(); }
      else if (e.code === "Space") {
        e.preventDefault();
        $("playBtn").click();
      } else if (e.key === "s" || e.key === "S" || e.key === "b" || e.key === "B") {
        e.preventDefault();
        $("bladeBtn").click();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        $("rippleBtn").click();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMinimalMode();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        state.playing = false;
        state.currentTime = Math.max(0, Number((state.currentTime - (e.shiftKey ? 1 : 0.1)).toFixed(2)));
        updatePlayheadVisual();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        state.playing = false;
        state.currentTime = Math.min(state.duration, Number((state.currentTime + (e.shiftKey ? 1 : 0.1)).toFixed(2)));
        updatePlayheadVisual();
      }
    });

    // Empty lane scrubbing
    document.querySelectorAll(".lane").forEach((lane) => {
      lane.onpointerdown = (e) => {
        if (e.target !== lane) return;
        state.playing = false;
        state.scrubbingLane = true;
        const rect = lane.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        state.currentTime = Number((ratio * state.duration).toFixed(2));
        updatePlayheadVisual();
      };
    });

    window.addEventListener("pointermove", (e) => {
      if (state.timelineDrag) {
        const d = state.timelineDrag;
        const laneTarget=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.lane');
        d.dropTrack=laneTarget?.dataset?.track||null;d.dropIndex=Number(laneTarget?.dataset?.index)||0;
        const dt = ((e.clientX - d.startClientX) / Math.max(1, d.laneWidth)) * state.duration;
        const minLen = 0.25;
        if (d.mode === "move") {
          const span = d.origEnd - d.origStart;
          const rawStart = Math.max(0, Math.min(3600-span, d.origStart + dt));
          const rawEnd = rawStart + span;
          const projectEnd = Math.min(3600, state.duration);
          const latestSnapStart = Math.max(0, Math.min(3600 - span, projectEnd - span));
          const snappedStart = snapTime(rawStart, d.clip.id, 0, latestSnapStart);
          const snappedEnd = snapTime(rawEnd, d.clip.id, span, projectEnd);
          const startDistance = snappedStart.snappedTo == null ? Infinity : Math.abs(rawStart - snappedStart.snappedTo);
          const endDistance = snappedEnd.snappedTo == null ? Infinity : Math.abs(rawEnd - snappedEnd.snappedTo);
          if (Number.isFinite(startDistance) && startDistance <= endDistance) {
            d.clip.start = snappedStart.value;
            d.clip.end = Number((snappedStart.value + span).toFixed(2));
            showSnapGuide(snappedStart.snappedTo);
          } else if (Number.isFinite(endDistance)) {
            d.clip.end = snappedEnd.value;
            d.clip.start = Math.max(0, Number((snappedEnd.value - span).toFixed(2)));
            showSnapGuide(snappedEnd.snappedTo);
          } else {
            d.clip.start = Number(rawStart.toFixed(2));
            d.clip.end = Number(rawEnd.toFixed(2));
            showSnapGuide(null);
          }
          if (d.clip.end > state.duration) state.duration = Math.min(3600,Math.ceil(d.clip.end));
        } else if (d.mode === "trim-left") {
          const raw = Math.max(0, Math.min(d.origEnd - minLen, d.origStart + dt));
          const snapped = snapTime(raw, d.clip.id, 0, d.origEnd - minLen);
          d.clip.start = snapped.value;
          const shift=d.clip.start-d.origStart;
          if(d.clip.track==='media'||d.clip.track==='audio')d.clip.sourceStart=Math.max(0,d.origSourceStart+shift);
          if(d.origKeyframes?.length)d.clip.keyframes=d.origKeyframes.filter(key=>key.time>=Math.max(0,shift)).map(key=>({...key,time:Math.max(0,key.time-shift)}));
          showSnapGuide(snapped.snappedTo);
        } else if (d.mode === "trim-right") {
          const raw = Math.min(3600,Math.max(d.origStart + minLen, d.origEnd + dt));
          const snapped = snapTime(raw, d.clip.id, d.origStart + minLen, 3600);
          d.clip.end = snapped.value;
          showSnapGuide(snapped.snappedTo);
          if (d.clip.end > state.duration) state.duration = Math.min(3600,Math.ceil(d.clip.end));
        }
        updatePlayheadVisual();
        renderTracks();
      } else if (state.scrubbingLane) {
        const rect = $("lane-media-0").getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        state.currentTime = Number((ratio * state.duration).toFixed(2));
        updatePlayheadVisual();
      }
    });

    window.addEventListener("pointerup", (event) => {
      const drag=state.timelineDrag;
      if(drag?.mode==='move'){
        const target=document.elementFromPoint(event.clientX,event.clientY)?.closest?.('.lane');
        const targetTrack=target?.dataset?.track;
        const targetIndex=clamp(Number(target?.dataset?.index)||0,0,2);
        if(targetTrack===drag.origTrack&&['media','audio'].includes(targetTrack)&&targetIndex!==drag.origTrackIndex){
          drag.clip.trackIndex=targetIndex;
          if(drag.clip.track==='media')drag.clip.mediaLayout=targetIndex>0?'pip':'full';
          setStatus(`Moved ${drag.clip.title||drag.clip.kind} to ${targetTrack==='media'?`Video ${targetIndex+1}`:`Audio ${targetIndex+1}`}.`);
          syncUI();
        }
      }
      state.timelineDrag = null;
      state.scrubbingLane = false;
      state.stageDrag = null;
      showSnapGuide(null);
    });

    function ensureBackdropCache() {
      const key = `${canvas.width}x${canvas.height}:${state.frame.bg}`;
      if (key === bgCacheKey) return;
      bgCache.width = canvas.width;
      bgCache.height = canvas.height;
      if (state.frame.bg === "midnight") {
        const grad = bgCtx.createRadialGradient(canvas.width * 0.5, canvas.height * 0.4, 50, canvas.width * 0.5, canvas.height * 0.5, canvas.width * 0.75);
        grad.addColorStop(0, "#115e59");
        grad.addColorStop(0.55, "#09111f");
        grad.addColorStop(1, "#04070e");
        bgCtx.fillStyle = grad;
      } else if (state.frame.bg === "slate") {
        bgCtx.fillStyle = "#1e293b";
      } else {
        bgCtx.fillStyle = "#080c16";
      }
      bgCtx.fillRect(0, 0, canvas.width, canvas.height);
      bgCacheKey = key;
    }

    function roundPath(x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function getStageBox() {
      const p = state.frame.pad;
      return {
        x: p,
        y: p,
        w: Math.max(200, canvas.width - p * 2),
        h: Math.max(120, canvas.height - p * 2)
      };
    }

    function drawRichText(text,x,y,maxWidth,clip,t,align='left') {
      const tr=applyBehaviorTransform(clip,t);
      const size=clamp(Number(clip.fontSize)||16,10,180);
      const family=['sans-serif','serif','monospace','Arial','Georgia','Inter'].includes(clip.fontFamily)?clip.fontFamily:'sans-serif';
      const weight=clip.fontWeight==='normal'?'500':'700';
      ctx.font=`${weight} ${size}px ${family}`;
      ctx.textBaseline='middle'; ctx.textAlign='left';
      const words=String(text||'').slice(0,4000).split(/\s+/).filter(Boolean);
      if(!words.length) return;
      const lineHeight=size*1.22, gap=size*.28, lines=[]; let current=[], width=0;
      for(const word of words) {
        const ww=ctx.measureText(word).width, next=width+(current.length?gap:0)+ww;
        if(current.length && next>maxWidth){lines.push(current);current=[];width=0;}
        const w=ctx.measureText(word).width; current.push({word,w}); width+=(current.length>1?gap:0)+w;
      }
      if(current.length) lines.push(current);
      const totalH=lines.length*lineHeight;
      const totalChars=words.join(' ').length;
      let globalIndex=0, charIndex=0;
      const mode=tr.revealMode||'none';
      for(let li=0;li<lines.length;li++) {
        const line=lines[li]; const lineW=line.reduce((a,item,i)=>a+item.w+(i?gap:0),0);
        let cursor=align==='center'?x+(maxWidth-lineW)/2:align==='right'?x+maxWidth-lineW:x;
        const baseline=y-totalH/2+lineHeight*(li+.5);
        for(let wi=0;wi<line.length;wi++) {
          const item=line[wi], idx=globalIndex++;
          const local=clamp((tr.reveal*words.length-idx)/.85);
          let drawWord=item.word, alpha=1, dx=0,dy=0,scale=1;
          if(mode==='characters') { const count=Math.max(0,Math.min(item.word.length,Math.floor(totalChars*tr.reveal-charIndex))); drawWord=item.word.slice(0,count); alpha=drawWord?1:0; }
          else if(mode==='characterReveal') { const count=Math.max(0,Math.min(item.word.length,Math.floor((tr.reveal*totalChars-charIndex)*1.25)));drawWord=item.word.slice(0,count);alpha=drawWord?1:0;dx=(1-local)*size*.18; }
          else if(mode==='words') { alpha=local; }
          else if(['wordPop','wordCascade','letterCascade','characterReveal'].includes(mode)){alpha=local;scale=.72+.28*local;dy=(1-local)*12;}
          else if(mode==='wordRise'){alpha=local;dy=(1-local)*size*.75;}
          else if(mode==='wordDrop'){alpha=local;dy=-(1-local)*size*.75;}
          else if(mode==='wordBounce'){alpha=local;dy=-Math.abs(Math.sin(local*Math.PI*2))*(1-local)*size*.55;scale=1+Math.sin(local*Math.PI)*.12;}
          else if(mode==='wordSlide'){alpha=local;dx=(1-local)*-size*.7;}
          else if(mode==='wordWave'){dy=Math.sin((idx*.7)+(t-clip.start)*5)*size*.22;}
          else if(mode==='karaoke'){alpha=1;}
          else if(mode==='markerSweep'){alpha=1;}
          else if(mode==='splitReveal'){alpha=local;dx=(idx%2?1:-1)*(1-local)*size*.45;}
          else if(mode==='tracking'){alpha=local;dx=(1-local)*size*.4;}
          if(mode==='karaoke') {
            const active=Math.min(words.length-1,Math.floor(tr.reveal*words.length));
            if(idx===active) { ctx.fillStyle=clip.accentColor||'#2dd4bf'; }
            else ctx.fillStyle=clip.textColor||'#f8fafc';
          } else ctx.fillStyle=clip.textColor||'#f8fafc';
          if(mode==='markerSweep' && tr.reveal>idx/Math.max(1,words.length)) {
            ctx.save();ctx.globalAlpha=.22;ctx.fillStyle=clip.accentColor||'#2dd4bf';roundPath(cursor-2,baseline-size*.42,item.w+4,size*.84,4);ctx.fill();ctx.restore();ctx.fillStyle=clip.textColor||'#f8fafc';
          }
          if(mode==='letterCascade') {
            let lx=cursor;
            for(let ci=0;ci<drawWord.length;ci++) {
              const localChar=clamp((tr.reveal-(charIndex+ci)*.018)/.45);
              ctx.save();ctx.globalAlpha=localChar;ctx.translate(lx,baseline+(1-localChar)*size*.7);ctx.scale(.8+.2*localChar,.8+.2*localChar);ctx.fillText(drawWord[ci],0,0);ctx.restore();lx+=ctx.measureText(drawWord[ci]).width;
            }
          } else if(alpha>0 && drawWord) {
            ctx.save();ctx.globalAlpha=alpha;ctx.translate(cursor+dx,baseline+dy);ctx.scale(scale,scale);ctx.fillText(drawWord,0,0);ctx.restore();
          }
          cursor+=item.w+gap;
          charIndex+=item.word.length+1;
        }
      }
      ctx.textBaseline='alphabetic';
    }

    function drawMediaElement(element,x,y,w,h,fit='cover') {
      const sw=element.videoWidth||element.naturalWidth||element.width||w;
      const sh=element.videoHeight||element.naturalHeight||element.height||h;
      if(!sw||!sh||element.tagName==='VIDEO'&&element.readyState<2) return;
      const scale=fit==='contain'?Math.min(w/sw,h/sh):Math.max(w/sw,h/sh);
      const dw=sw*scale, dh=sh*scale;
      ctx.drawImage(element,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
    }

    function drawStage() {
      ensureBackdropCache();
      ctx.drawImage(bgCache, 0, 0);

      const box = getStageBox();
      ctx.save();
      roundPath(box.x, box.y, box.w, box.h, state.frame.rad);
      ctx.clip();

      ctx.filter = computeFilter();

      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      ctx.translate(cx + (state.frame.panX / 100) * box.w * 0.5, cy + (state.frame.panY / 100) * box.h * 0.5);
      ctx.scale(state.frame.zoom, state.frame.zoom);
      ctx.translate(-cx, -cy);

      const activeMedia=ENGINE.activeMediaClips(state.clips,state.currentTime).filter(c=>c.track==='media').sort((a,b)=>(Number(a.trackIndex)||0)-(Number(b.trackIndex)||0)||a.start-b.start);
      const media=activeMedia[activeMedia.length-1]||null;
      const mTr=media?applyBehaviorTransform(media,state.currentTime):{scaleX:1,scaleY:1,dx:0,dy:0,vignette:0,flash:0,blur:0,rotation:0};
      if(activeMedia.length){
        for(const current of activeMedia){
          const tr=applyBehaviorTransform(current,state.currentTime),key=keyframeAt(current,state.currentTime);
          const isPip=current.mediaLayout==='pip';
          const mediaW=isPip?box.w*.34:box.w,mediaH=isPip?box.h*.34:box.h;
          let mediaX=box.x,mediaY=box.y;
          if(isPip){
            mediaX=Number(current.trackIndex)>=2?box.x+18:box.x+box.w-mediaW-18;
            mediaY=Number(current.trackIndex)>=2?box.y+18:box.y+box.h-mediaH-18;
          }
          const keyX=key.x||0,keyY=key.y||0;
          const midX=mediaX+mediaW/2,midY=mediaY+mediaH/2;
          if(current.el?.tagName==='VIDEO'&&!state.playing){
            const sourceTime=(Number(current.sourceStart)||0)+(state.currentTime-current.start);
            if(Math.abs((current.el.currentTime||0)-sourceTime)>.18){try{current.el.currentTime=Math.min(current.el.duration||sourceTime,sourceTime);}catch(_){}}
          }
          ctx.save();ctx.globalAlpha=clamp(tr.alpha*key.opacity/100);
          ctx.translate(midX+tr.dx+keyX,midY+tr.dy+keyY);ctx.rotate((tr.rotation||0)+(key.rotation*Math.PI/180));ctx.scale(tr.scaleX*key.scale,tr.scaleY*key.scale);ctx.translate(-midX,-midY);
          ctx.filter=`${computeFilter()} blur(${Math.max(0,tr.blur||0)}px)`;
          if(tr.wipe>0&&tr.wipe<1){ctx.beginPath();if(current.behavior==='wipeRight')ctx.rect(mediaX+mediaW*(1-tr.wipe),mediaY,mediaW*tr.wipe,mediaH);else if(current.behavior==='wipeUp')ctx.rect(mediaX,mediaY+mediaH*(1-tr.wipe),mediaW,mediaH*tr.wipe);else ctx.rect(mediaX,mediaY,mediaW*tr.wipe,mediaH);ctx.clip();}
          drawMediaElement(current.el,mediaX,mediaY,mediaW,mediaH,current.fit||'cover');
          ctx.restore();ctx.filter='none';
          if(isPip){ctx.save();ctx.strokeStyle='#2dd4bf';ctx.lineWidth=3;roundPath(mediaX,mediaY,mediaW,mediaH,10);ctx.stroke();ctx.restore();}
        }
      } else {
        ctx.fillStyle='#080a0e';ctx.fillRect(box.x,box.y,box.w,box.h);
        ctx.fillStyle='#f8fafc';ctx.font='800 32px sans-serif';ctx.textAlign='center';ctx.fillText('Espen Pro',cx,cy-24);
        ctx.fillStyle='#2dd4bf';ctx.font='600 17px sans-serif';ctx.fillText('Record your screen or drop in a video to start',cx,cy+18);
        ctx.fillStyle='#9aa7b8';ctx.font='400 13px sans-serif';ctx.fillText('Your media stays in this browser.',cx,cy+48);
      }

      ctx.filter = "none";

      if (mTr.vignette > 0) {
        const vGrad = ctx.createRadialGradient(cx, cy, box.w * 0.22, cx, cy, box.w * 0.65);
        vGrad.addColorStop(0, "rgba(0,0,0,0)");
        vGrad.addColorStop(1, `rgba(2, 6, 23, ${mTr.vignette})`);
        ctx.fillStyle = vGrad;
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }

      if (mTr.flash > 0) {
        ctx.fillStyle = `rgba(45, 212, 191, ${mTr.flash})`;
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }

      // Cursor Loupe behavior on media
      if (media?.behavior === "cursorLoupe" && media?.el && (media.el.tagName!=='VIDEO'||media.el.readyState>=2) && (media.el.videoWidth||media.el.naturalWidth||media.el.width)>0) {
        const r = 78;
        ctx.save();
        ctx.beginPath();
        ctx.arc(state.pointer.x, state.pointer.y, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(
          media.el,
          ((state.pointer.x - box.x) / box.w) * (media.el.videoWidth || media.el.width) - 80,
          ((state.pointer.y - box.y) / box.h) * (media.el.videoHeight || media.el.height) - 80,
          160, 160,
          state.pointer.x - r, state.pointer.y - r, r * 2, r * 2
        );
        ctx.restore();
        ctx.strokeStyle = "#2dd4bf";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(state.pointer.x, state.pointer.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Overlays (Callout, Blur, Spotlight)
      for (const c of state.clips) {
        if (c.track === "overlay" && state.currentTime >= c.start && state.currentTime <= c.end) {
          const tr = applyBehaviorTransform(c, state.currentTime), key=keyframeAt(c,state.currentTime);
          const ox = box.x + c.x + tr.dx + key.x;
          const oy = box.y + c.y + tr.dy + key.y;
          const ow = c.w || 260;
          const oh = c.h || 56;

          ctx.save();
          ctx.globalAlpha = tr.alpha * clamp(key.opacity/100);
          ctx.translate(ox + ow / 2, oy + oh / 2);
          ctx.rotate((tr.rotation||0)+(key.rotation*Math.PI/180));
          ctx.scale(tr.scaleX*key.scale, tr.scaleY*key.scale);
          ctx.translate(-(ox + ow / 2), -(oy + oh / 2));
          if(tr.wipe>0&&tr.wipe<1){ctx.beginPath();if(c.behavior==='wipeRight')ctx.rect(ox+ow*(1-tr.wipe),oy,ow*tr.wipe,oh);else if(c.behavior==='wipeUp')ctx.rect(ox,oy+oh*(1-tr.wipe),ow,oh*tr.wipe);else ctx.rect(ox,oy,ow*tr.wipe,oh);ctx.clip();}
          if(tr.blur>0)ctx.filter=`blur(${tr.blur.toFixed(2)}px)`;

          if (c.kind === "callout") {
            ctx.fillStyle = "rgba(11, 17, 30, 0.92)";
            ctx.strokeStyle = tr.glow ? "#2dd4bf" : "#14b8a6";
            ctx.lineWidth = tr.glow ? 3 : 2;
            roundPath(ox, oy, ow, oh, 8);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = c.textColor || '#f8fafc';
            drawRichText(c.text||'Callout',ox+14,oy+oh/2,ow-28,c,state.currentTime,'left');
          } else if(c.kind==='title' || c.kind==='lower-third') {
            ctx.fillStyle='rgba(0,0,0,.78)';ctx.strokeStyle=c.accentColor||'#2dd4bf';ctx.lineWidth=2;
            roundPath(ox,oy,ow,oh,c.kind==='title'?12:5);ctx.fill();ctx.stroke();
            ctx.fillStyle=c.accentColor||'#2dd4bf';ctx.fillRect(ox,oy,5,oh);
            drawRichText(c.text||c.title,ox+18,oy+oh/2,ow-34,c,state.currentTime,c.align||'left');
          } else if (c.kind === "blur") {
            ctx.fillStyle = "rgba(148, 163, 184, 0.34)";
            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 1.5;
            roundPath(ox, oy, ow, oh, 7);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#f8fafc";
            ctx.font = "600 12px sans-serif";
            ctx.textAlign = "left";
            drawRichText(c.text || "Privacy Blur", ox + 12, oy + oh / 2, ow - 24, { ...c, fontSize: 14, textColor: '#f8fafc' }, state.currentTime, 'left');
          } else if (c.kind === "spotlight") {
            ctx.save();
            ctx.fillStyle = "rgba(2, 6, 23, 0.56)";
            ctx.fillRect(box.x, box.y, box.w, box.h);
            ctx.globalCompositeOperation = "destination-out";
            ctx.beginPath();
            ctx.ellipse(ox + ow / 2, oy + oh / 2, Math.max(30, ow / 2), Math.max(30, oh / 2), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          if (tr.flash > 0) {
            ctx.fillStyle = `rgba(45, 212, 191, ${tr.flash})`;
            roundPath(ox, oy, ow, oh, 8);
            ctx.fill();
          }

          if (state.showSelection && !state.exporting && c.id === state.selectedId) {
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(ox - 2, oy - 2, ow + 4, oh + 4);
            ctx.setLineDash([]);

            ctx.fillStyle = "#2dd4bf";
            ctx.strokeStyle = "#050811";
            ctx.lineWidth = 2;
            ctx.fillRect(ox + ow - 7, oy + oh - 7, 14, 14);
            ctx.strokeRect(ox + ow - 7, oy + oh - 7, 14, 14);
          }

          ctx.restore();
        }
      }

      // Captions
      for (const c of state.clips) {
        if (c.track === "caption" && state.currentTime >= c.start && state.currentTime <= c.end) {
          const tr = applyBehaviorTransform(c, state.currentTime), key=keyframeAt(c,state.currentTime);
          const cw=Math.min(box.w-80,940), ch=Math.max(54,Math.min(180,(String(c.text||'').length/44+1)*28));
          const cxBox=box.x+(box.w-cw)/2+tr.dx+key.x, cyBox=box.y+box.h-86-ch/2+tr.dy+key.y;
          ctx.save();ctx.globalAlpha=tr.alpha*clamp(key.opacity/100);ctx.translate(cxBox+cw/2,cyBox+ch/2);ctx.rotate((tr.rotation||0)+(key.rotation*Math.PI/180));ctx.scale(tr.scaleX*key.scale,tr.scaleY*key.scale);ctx.translate(-(cxBox+cw/2),-(cyBox+ch/2));if(tr.wipe>0&&tr.wipe<1){ctx.beginPath();if(c.behavior==='wipeRight')ctx.rect(cxBox+cw*(1-tr.wipe),cyBox,cw*tr.wipe,ch);else if(c.behavior==='wipeUp')ctx.rect(cxBox,cyBox+ch*(1-tr.wipe),cw,ch*tr.wipe);else ctx.rect(cxBox,cyBox,cw*tr.wipe,ch);ctx.clip();}if(tr.blur>0)ctx.filter=`blur(${tr.blur.toFixed(2)}px)`;ctx.fillStyle='rgba(0,0,0,.84)';ctx.strokeStyle=tr.glow?'#2dd4bf':'rgba(45,212,191,.45)';ctx.lineWidth=1.5;
          roundPath(cxBox,cyBox,cw,ch,8);ctx.fill();ctx.stroke();
          drawRichText(c.text||'',cxBox+18,cyBox+ch/2,cw-36,c,state.currentTime,'center');
          ctx.restore();
        }
      }

      if (media?.behavior === 'cursorHalo' || media?.behavior === 'cursorSpot') {
        ctx.save();const r=media.behavior==='cursorSpot'?115:34;
        if(media.behavior==='cursorSpot'){ctx.fillStyle='rgba(0,0,0,.48)';ctx.fillRect(box.x,box.y,box.w,box.h);ctx.globalCompositeOperation='destination-out';ctx.beginPath();ctx.arc(state.pointer.x,state.pointer.y,r,0,Math.PI*2);ctx.fill();ctx.globalCompositeOperation='source-over';}
        ctx.strokeStyle='#2dd4bf';ctx.lineWidth=media.behavior==='cursorHalo'?4:2;ctx.beginPath();ctx.arc(state.pointer.x,state.pointer.y,r,0,Math.PI*2);ctx.stroke();ctx.restore();
      }

      // Click Ripple
      if ($("clickRippleCheck").checked && state.pointer.pulse > 0) {
        ctx.strokeStyle = `rgba(45, 212, 191, ${state.pointer.pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(state.pointer.x, state.pointer.y, (1 - state.pointer.pulse) * 44 + 8, 0, Math.PI * 2);
        ctx.stroke();
        state.pointer.pulse = Math.max(0, state.pointer.pulse - 0.04);
      }

      // Webcam PiP
      if ($("camCheck").checked && state.camStream && state.camVideo.readyState >= 2) {
        const pw = 212, ph = 130, px = box.x + box.w - pw - 18, py = box.y + box.h - ph - 18;
        ctx.save();
        roundPath(px, py, pw, ph, 12);
        ctx.clip();
        ctx.drawImage(state.camVideo, px, py, pw, ph);
        ctx.restore();
        ctx.strokeStyle = "#2dd4bf";
        ctx.lineWidth = 2;
        roundPath(px, py, pw, ph, 12);
        ctx.stroke();
      }

      ctx.restore();
    }

    function toCanvasCoords(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      const pt = toCanvasCoords(e);
      const box = getStageBox();
      const visibleOverlays = [...state.clips]
        .filter((c) => c.track === "overlay" && state.currentTime >= c.start && state.currentTime <= c.end)
        .reverse();

      for (const c of visibleOverlays) {
        const key=keyframeAt(c,state.currentTime), motion=applyBehaviorTransform(c,state.currentTime);
        const ox = box.x + c.x + key.x + motion.dx;
        const oy = box.y + c.y + key.y + motion.dy;
        const ow = c.w || 260;
        const oh = c.h || 56;

        if (pt.x >= ox + ow - 12 && pt.x <= ox + ow + 12 && pt.y >= oy + oh - 12 && pt.y <= oy + oh + 12) {
          historyCheckpoint();
          state.selectedId = c.id;
          state.stageDrag = { clip: c, mode: "resize", startX: pt.x, startY: pt.y, origW: ow, origH: oh };
          syncUI();
          return;
        }

        if (pt.x >= ox && pt.x <= ox + ow && pt.y >= oy && pt.y <= oy + oh) {
          historyCheckpoint();
          state.selectedId = c.id;
          c.keyframes=Array.isArray(c.keyframes)?c.keyframes:[];
          const localTime=Math.round(clamp(state.currentTime-c.start,0,c.end-c.start)*1000)/1000;
          let activeKey=c.keyframes.find(key=>Math.abs(key.time-localTime)<.001);
          if(!activeKey){if(c.keyframes.length>=64){setStatus('This clip has reached the 64-keyframe limit.');continue;}activeKey={time:localTime,...keyframeAt(c,state.currentTime)};c.keyframes.push(activeKey);c.keyframes.sort((a,b)=>a.time-b.time);}
          state.stageDrag = { clip: c, mode: "move", startX: pt.x, startY: pt.y, origX: activeKey.x, origY: activeKey.y, activeKey };
          syncUI();
          return;
        }
      }

      if ($("clickRippleCheck").checked) { state.pointer.x=pt.x; state.pointer.y=pt.y; state.pointer.pulse=1; }
      scheduleRender();
    };

    canvas.onpointermove = (e) => {
      const pt = toCanvasCoords(e);
      state.pointer.x = pt.x;
      state.pointer.y = pt.y;
      const box = getStageBox();

      if (state.stageDrag) {
        const d = state.stageDrag;
        if (d.mode === "move") {
          d.activeKey.x = Math.max(-canvas.width, Math.min(canvas.width, d.origX + (pt.x - d.startX)));
          d.activeKey.y = Math.max(-canvas.height, Math.min(canvas.height, d.origY + (pt.y - d.startY)));
        } else if (d.mode === "resize") {
          d.clip.w = Math.max(90, Math.min(box.w - d.clip.x, d.origW + (pt.x - d.startX)));
          d.clip.h = Math.max(36, Math.min(box.h - d.clip.y, d.origH + (pt.y - d.startY)));
        }
      }
      scheduleRender();
    };

    function finishExport(cancelled=false) {
      const recorder=state.exportRecorder;
      state.playing=false;state.lastTs=null;syncMediaPlayback();
      if(recorder && recorder.state!=='inactive') { try { recorder.stop(); } catch(_) {} }
      state.exporting=false;
      if(state.exportStream) state.exportStream.getVideoTracks().forEach(track=>{try{track.stop();}catch(_){}});
      state.exportStream=null;
      $('exportProgressWrap').hidden=true;
      if(cancelled){state.exportCancelled=true;setStatus('Video export cancelled.');}
      scheduleRender();
    }
    function loop(ts) {
      state.raf=0;state.dirty=false;
      if(state.playing) {
        if(state.lastTs!=null) state.currentTime=Math.min(state.duration,state.currentTime+(ts-state.lastTs)/1000);
        state.lastTs=ts;syncMediaPlayback();updatePlayheadVisual();
        if(state.exporting){const pct=clamp(state.currentTime/Math.max(.25,state.duration))*100;$('exportProgress').value=pct;$('exportProgressValue').textContent=`${Math.round(pct)}%`;}
        if(state.currentTime>=state.duration) {
          state.playing=false;state.lastTs=null;syncMediaPlayback();
          if(state.exporting) finishExport(false);
        }
      } else state.lastTs=null;
      drawStage();
      if(state.playing||state.dirty) state.raf=requestAnimationFrame(loop);
    }

    // JSON Project Save & Load. Media bytes are not embedded; the project preserves relink metadata.
    $('saveProjBtn').onclick=()=>{
      const payload={app:'Espen Pro',version:4,duration:state.duration,canvasSize:{width:canvas.width,height:canvas.height},frame:state.frame,color:state.color,audio:state.audio,
        clips:state.clips.map(({el,blobUrl,file,...rest})=>({...rest,requiresMediaRelink:Boolean(el)||Boolean(rest.requiresMediaRelink),mediaName:file?.name||rest.mediaName||rest.title||''}))};
      downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'project.espen.json');
      setStatus('Project saved. Re-import the referenced media when reopening it on another device.');
    };
    $('openProjBtn').onclick=()=>$('loadProjInput').click();
    $('loadProjInput').onchange=async e=>{
      const file=e.target.files?.[0];if(!file)return;
      try {
        if(state.captureResources||state.exporting)throw new Error('Stop capture or export before replacing the current project.');
        if(file.size>2*1024*1024) throw new Error('Project JSON is limited to 2 MB.');
        const validated=ENGINE.validateProject(JSON.parse(await file.text()));
        historyCheckpoint();
        const previous=state.clips.slice();
        state.duration=validated.duration;state.currentTime=0;canvas.width=validated.canvasSize.width;canvas.height=validated.canvasSize.height;
        state.frame=validated.frame;state.color=validated.color;state.audio=validated.audio;
        state.clips=validated.clips.map(clip=>({...clip,el:null,blobUrl:null,file:null}));
        state.selectedId=state.clips[0]?.id||null;bgCacheKey='';
        for(const old of previous) releaseClipResource(old);
        for(const [id,value] of Object.entries({bgStyle:state.frame.bg,padRange:state.frame.pad,radRange:state.frame.rad,zoomRange:state.frame.zoom,panXRange:state.frame.panX,panYRange:state.frame.panY,offsetRange:state.frame.audioOffset,lutStyle:state.color.lut,expRange:state.color.exp,conRange:state.color.con,satRange:state.color.sat,gainRange:state.audio.gain,fadeRange:state.audio.fade})) if($(id)) $(id).value=value;
        syncUI();
        const relinkCount=state.clips.filter(c=>c.requiresMediaRelink).length;
        setStatus(`Loaded ${file.name}. ${relinkCount?`${relinkCount} media item(s) need to be re-imported; project JSON does not contain media.`:'Project contains no external media.'}`);
      } catch(error) { setStatus(`Could not load project: ${error.message}`); }
      e.target.value='';
    };

    // Relink local source files without embedding media bytes in the project JSON.
    $('relinkBtn').onclick=()=>$('relinkInput').click();
    $('relinkInput').onchange=async e=>{
      const files=[...(e.target.files||[])];if(!files.length)return;
      const missing=state.clips.filter(clip=>clip.requiresMediaRelink&&!clip.el);
      if(!missing.length){setStatus('This project has no missing source media to relink.');e.target.value='';return;}
      const fileMap=new Map();
      for(const file of files){const key=file.name.normalize('NFC').trim().toLocaleLowerCase();if(!fileMap.has(key))fileMap.set(key,[]);fileMap.get(key).push(file);}
      const groups=new Map();
      for(const clip of missing){
        const sourceKey=clip.mediaSourceId?`source:${clip.mediaSourceId}`:`clip:${clip.id}`;
        if(!groups.has(sourceKey))groups.set(sourceKey,[]);groups.get(sourceKey).push(clip);
      }
      let linked=0,failed=0;
      for(const group of groups.values()){
        const first=group[0],expected=String(first.mediaName||first.title||'').normalize('NFC').trim().toLocaleLowerCase();
        const matches=fileMap.get(expected)||[];
        if(matches.length!==1){failed++;continue;}
        const file=matches[0],expectedPrefix=first.kind==='video'?'video/':first.kind==='audio'?'audio/':'image/';
        if(!file.type.startsWith(expectedPrefix)||file.size>256*1024*1024){failed++;continue;}
        const url=createLocalObjectURL(file);
        try{
          let element;
          if(first.kind==='image'){element=new Image();element.decoding='async';const loaded=new Promise((resolve,reject)=>{element.onload=resolve;element.onerror=()=>reject(new Error('image could not be decoded'));});element.src=url;await loaded;}
          else{element=document.createElement(first.kind==='audio'?'audio':'video');element.preload='metadata';element.playsInline=true;const loaded=new Promise((resolve,reject)=>{element.onloadedmetadata=resolve;element.onerror=()=>reject(new Error('media metadata could not be read'));});element.src=url;await loaded;}
          if(linked===0)historyCheckpoint();
          for(const clip of group){clip.el=element;clip.blobUrl=url;clip.file=file;clip.requiresMediaRelink=false;clip.mediaName=file.name;linked++;}
          state.ownedBlobUrls.add(url);
        }catch(error){URL.revokeObjectURL(url);failed++;}
      }
      if(linked) { syncUI();syncMediaPlayback(true);scheduleRender(); }
      setStatus(`Relinked ${linked} clip segment(s) from ${new Set(missing.filter(c=>c.el).map(c=>c.mediaSourceId||c.id)).size} source file(s). ${failed?`${failed} source group(s) were not matched uniquely or could not be decoded.`:'All matching source groups were restored.'}`);
      e.target.value='';
      return { linked, failed };
    };

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        ["framePane", "colorPane", "audioPane"].forEach((id) => {
          $(id).style.display = id === btn.dataset.pane ? "flex" : "none";
        });
      };
    });

    // Rev presets
    $("revPreset").onchange = (e) => {
      if (e.target.value === "midnight-teal") {
        state.frame = { ...state.frame, bg: "midnight", pad: 34, rad: 16 };
        state.color = { lut: "teal-cinema", exp: 102, con: 106, sat: 108 };
      } else if (e.target.value === "tutorial-focus") {
        state.frame = { ...state.frame, bg: "slate", pad: 24, rad: 10 };
        state.color = { lut: "crisp-doc", exp: 104, con: 112, sat: 104 };
      } else {
        state.frame = { ...state.frame, bg: "dark", pad: 42, rad: 20 };
        state.color = { lut: "warm-studio", exp: 103, con: 104, sat: 112 };
      }
      bgCacheKey = "";
      $("bgStyle").value = state.frame.bg;
      $("padRange").value = state.frame.pad;
      $("radRange").value = state.frame.rad;
      $("lutStyle").value = state.color.lut;
      $("expRange").value = state.color.exp;
      $("conRange").value = state.color.con;
      $("satRange").value = state.color.sat;
      syncUI();
    };

    $("presetSelect").onchange = (e) => {
      const [w, h] = e.target.value.split("x").map(Number);
      canvas.width = w;
      canvas.height = h;
      bgCacheKey = "";
    };

    // MediaRecorder WebM files often omit Info/Duration. Patch that small EBML
    // header from the known recording/timeline duration so downloaded media remains
    // correctly seekable and imports with its real duration. Only the first 1 MiB is
    // inspected; media payload bytes are streamed through as an unchanged Blob slice.
    async function repairWebmDuration(blob, durationSeconds) {
      if (!(blob instanceof Blob) || !String(blob.type || '').toLowerCase().startsWith('video/webm')) return blob;
      const seconds = Number(durationSeconds);
      if (!Number.isFinite(seconds) || seconds < 0.25 || seconds > 3600 || blob.size < 16) return blob;
      try {
        const header = new Uint8Array(await blob.slice(0, Math.min(blob.size, 1024 * 1024)).arrayBuffer());
        const readVint = (bytes, offset, isId = false) => {
          if (offset < 0 || offset >= bytes.length) return null;
          const first = bytes[offset];
          let marker = 0x80, width = 1;
          while (width <= 8 && !(first & marker)) { marker >>= 1; width += 1; }
          if (width > 8 || offset + width > bytes.length) return null;
          let value = BigInt(isId ? first : first & (marker - 1));
          for (let index = 1; index < width; index += 1) value = (value << 8n) | BigInt(bytes[offset + index]);
          const unknown = !isId && value === ((1n << BigInt(width * 7)) - 1n);
          if (!unknown && value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
          return { value: unknown ? 0 : Number(value), width, unknown };
        };
        const readElement = (bytes, offset) => {
          const id = readVint(bytes, offset, true);
          if (!id) return null;
          const sizeOffset = offset + id.width;
          const size = readVint(bytes, sizeOffset, false);
          if (!size) return null;
          const dataStart = sizeOffset + size.width;
          const end = size.unknown ? bytes.length : dataStart + size.value;
          if (!Number.isSafeInteger(end) || end < dataStart) return null;
          return {
            id: id.value, offset, sizeOffset, size: size.value,
            sizeWidth: size.width, dataStart, end, unknown: size.unknown,
          };
        };
        const encodeSize = (value, width) => {
          if (!Number.isSafeInteger(value) || value < 0 || width < 1 || width > 8) return null;
          const big = BigInt(value), max = (1n << BigInt(width * 7)) - 2n;
          if (big > max) return null;
          const output = new Uint8Array(width);
          let remaining = big;
          for (let index = width - 1; index >= 0; index -= 1) {
            output[index] = Number(remaining & 0xffn);
            remaining >>= 8n;
          }
          output[0] |= 1 << (8 - width);
          return output;
        };
        const readUnsigned = (bytes, offset, width) => {
          if (width < 1 || width > 8 || offset + width > bytes.length) return null;
          let value = 0n;
          for (let index = 0; index < width; index += 1) value = (value << 8n) | BigInt(bytes[offset + index]);
          return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : null;
        };

        // Locate Segment without assuming the Segment uses an unknown-size VINT.
        let segment = null, top = 0;
        while (top < header.length) {
          const element = readElement(header, top);
          if (!element) return blob;
          if (element.id === 0x18538067) { segment = element; break; }
          if (element.unknown || element.end > header.length) return blob;
          top = element.end;
        }
        if (!segment) return blob;
        const segmentEnd = segment.unknown ? header.length : Math.min(segment.end, header.length);
        let info = null, cursor = segment.dataStart;
        while (cursor < segmentEnd) {
          const element = readElement(header, cursor);
          if (!element || element.end > header.length || element.end > segmentEnd) return blob;
          if (element.id === 0x1549a966) { info = element; break; }
          if (element.unknown) return blob;
          cursor = element.end;
        }
        if (!info || info.unknown) return blob;

        let timecodeScale = 1000000, durationElement = null;
        cursor = info.dataStart;
        while (cursor < info.end) {
          const element = readElement(header, cursor);
          if (!element || element.end > info.end) return blob;
          if (element.id === 0x2ad7b1) {
            const value = readUnsigned(header, element.dataStart, element.size);
            if (!value || value < 1) return blob;
            timecodeScale = value;
          } else if (element.id === 0x4489) {
            durationElement = element;
          }
          if (element.unknown) return blob;
          cursor = element.end;
        }

        const ticks = seconds * 1000000000 / timecodeScale;
        if (!Number.isFinite(ticks) || ticks <= 0) return blob;
        if (durationElement) {
          const patched = header.slice();
          const view = new DataView(patched.buffer);
          if (durationElement.size === 8) view.setFloat64(durationElement.dataStart, ticks, false);
          else if (durationElement.size === 4) view.setFloat32(durationElement.dataStart, ticks, false);
          else return blob;
          return new Blob([patched, blob.slice(header.length)], { type: blob.type || 'video/webm' });
        }

        const durationBytes = new Uint8Array(11);
        durationBytes.set([0x44, 0x89, 0x88], 0);
        new DataView(durationBytes.buffer).setFloat64(3, ticks, false);
        const infoSize = encodeSize(info.size + durationBytes.length, info.sizeWidth);
        if (!infoSize) return blob;
        const segmentSize = segment.unknown ? null : encodeSize(segment.size + durationBytes.length, segment.sizeWidth);
        if (!segment.unknown && !segmentSize) return blob;
        const prefix = header.slice(0, info.end);
        prefix.set(infoSize, info.sizeOffset);
        if (segmentSize) prefix.set(segmentSize, segment.sizeOffset);
        return new Blob([prefix, durationBytes, blob.slice(info.end)], { type: blob.type || 'video/webm' });
      } catch {
        // Never block a recording/export if a non-standard WebM header cannot be repaired.
        return blob;
      }
    }

    // Capture: capture permission is requested only after this explicit click.
    const supportedRecorderMime=()=>['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type=>window.MediaRecorder?.isTypeSupported?.(type))||'';
    async function startScreenCapture() {
      if(state.exporting || state.exportRecorder?.state==='recording') throw new Error('Finish or cancel the current video export before starting a screen recording.');
      if(state.captureResources || state.recorder?.state==='recording') throw new Error('A screen recording is already active.');
      if(!navigator.mediaDevices?.getDisplayMedia||!window.MediaRecorder) throw new Error('Screen recording is not supported in this browser or context. Use the hosted HTTPS page in a current desktop browser.');
      const display=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:30,max:60}},audio:true});
      let mic=null, audioContext=null, recordStream;
      try {
        const audioTracks=[...display.getAudioTracks()];
        if($('micCheck').checked) { try { mic=await navigator.mediaDevices.getUserMedia({audio:true}); audioTracks.push(...mic.getAudioTracks()); } catch(error) { setStatus(`Screen capture is active; microphone was not added: ${error.message}`); } }
        if(audioTracks.length>1 && (window.AudioContext||window.webkitAudioContext)) {
          const Ctx=window.AudioContext||window.webkitAudioContext;audioContext=new Ctx();const destination=audioContext.createMediaStreamDestination();
          for(const track of audioTracks) audioContext.createMediaStreamSource(new MediaStream([track])).connect(destination);
          recordStream=new MediaStream([...display.getVideoTracks(),...destination.stream.getAudioTracks()]);
        } else recordStream=new MediaStream([...display.getVideoTracks(),...audioTracks]);
        const mimeType=supportedRecorderMime();if(!mimeType) throw new Error('This browser does not support a compatible WebM recording format.');
        const recorder=new MediaRecorder(recordStream,{mimeType});const chunks=[];
        let captureStartedAt=0;
        state.captureResources={display,mic,recordStream,context:audioContext};state.recorder=recorder;state.recChunks=chunks;
        recorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};
        recorder.onerror=event=>setStatus(`Recording error: ${event.error?.message||'unknown media recorder error'}`);
        recorder.onstop=async()=>{
          const recordedDuration=clamp((performance.now()-captureStartedAt)/1000,.25,3600);
          const rawBlob=new Blob(chunks,{type:recorder.mimeType||'video/webm'});
          const blob=await repairWebmDuration(rawBlob,recordedDuration);
          cleanupCaptureResources();state.recorder=null;$('recBtn').disabled=false;$('recBtn').classList.remove('recording');$('stopBtn').disabled=true;
          if(!blob.size){setStatus('No recording data was produced.');return;}
          const url=createLocalObjectURL(blob),video=document.createElement('video');state.ownedBlobUrls.add(url);video.preload='metadata';video.playsInline=true;video.src=url;video.muted=false;
          video.onerror=()=>{URL.revokeObjectURL(url);state.ownedBlobUrls.delete(url);setStatus('The browser could not read the recorded video file.');};
          video.onloadedmetadata=()=>{
            const dur=Number.isFinite(video.duration)&&video.duration>0?Math.min(video.duration,3600):recordedDuration;
            const start=state.currentTime;state.duration=Math.min(3600,Math.max(state.duration,start+dur));
            if(state.clips.length>=256){URL.revokeObjectURL(url);state.ownedBlobUrls.delete(url);setStatus('Recording finished, but the project has reached the 256-clip limit.');return;}
            historyCheckpoint();
            state.clips.push({id:newId('screen'),mediaSourceId:newId('source'),mediaName:'Screen Capture.webm',track:'media',kind:'video',title:'Screen Capture.webm',start,end:start+dur,sourceStart:0,volume:100,behavior:'none',el:video,blobUrl:url,file:new File([blob],'Screen Capture.webm',{type:blob.type}),fit:'contain'});
            state.selectedId=state.clips[state.clips.length-1].id;syncUI();setStatus(`Screen recording added (${fmtTime(dur)}). The recording and any supported capture audio are included.`);
          };
        };
        display.getVideoTracks()[0]?.addEventListener('ended',()=>{if(recorder.state!=='inactive')recorder.stop();},{once:true});
        captureStartedAt=performance.now();
        recorder.start(1000);
        $('recBtn').disabled=true;$('recBtn').classList.add('recording');$('stopBtn').disabled=false;
        setStatus('Recording screen locally. Use Stop or the browser sharing control to finish.');
      } catch(error) {
        display.getTracks().forEach(track=>track.stop());mic?.getTracks().forEach(track=>track.stop());audioContext?.close?.().catch(()=>{});state.captureResources=null;state.recorder=null;$('recBtn').disabled=false;$('recBtn').classList.remove('recording');$('stopBtn').disabled=true;throw error;
      }
    }
    $('recBtn').onclick=async()=>{try{await startScreenCapture();}catch(error){setStatus(`Capture unavailable: ${error.message}`);}};
    $('stopBtn').onclick=()=>{
      const recorder=state.recorder;if(recorder&&recorder.state!=='inactive')recorder.stop();
      $('recBtn').disabled=false;$('recBtn').classList.remove('recording');$('stopBtn').disabled=true;
      setStatus('Finishing recording…');
    };
    $('camCheck').onchange=async e=>{
      if(e.target.checked){
        try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera access is not available in this context.');state.camStream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});state.camVideo.srcObject=state.camStream;await state.camVideo.play().catch(()=>{});scheduleRender();}
        catch(error){e.target.checked=false;setStatus(`Webcam unavailable: ${error.message}`);}
      }else if(state.camStream){state.camStream.getTracks().forEach(track=>track.stop());state.camStream=null;state.camVideo.srcObject=null;scheduleRender();}
    };

    // Local media import with bounded file sizes and aspect-ratio aware preview.
    async function importMediaFiles(files) {
      const chosen=[...files];if(!chosen.length)return;
      if(state.exporting){setStatus('Wait for the current video export to finish before importing more media.');return;}
      let cursor=state.currentTime,added=0,manuallyTimedWebm=0;
      for(const file of chosen) {
        if(state.clips.length>=256){setStatus('A project can contain up to 256 clips. Remove an item before importing more.');break;}
        if(cursor>=3600){setStatus('The timeline is limited to 60 minutes. Remove later clips or start a new project.');break;}
        if(file.size>256*1024*1024){setStatus(`${file.name}: file exceeds the 256 MiB local import limit.`);continue;}
        if(!/^(video|audio|image)\//i.test(file.type||'')){setStatus(`${file.name}: unsupported media type.`);continue;}
        const url=createLocalObjectURL(file);
        try {
          let element,track,kind,duration;
          if(file.type.startsWith('image/')) {
            element=new Image();element.decoding='async';
            const loaded=new Promise((resolve,reject)=>{element.onload=resolve;element.onerror=()=>reject(new Error('image could not be decoded'));});
            element.src=url;await loaded;
            track='media';kind='image';duration=5;
          } else {
            element=document.createElement(file.type.startsWith('audio/')?'audio':'video');element.preload='metadata';element.playsInline=true;element.muted=false;
            const loaded=new Promise((resolve,reject)=>{element.onloadedmetadata=resolve;element.onerror=()=>reject(new Error('media metadata could not be read'));});
            element.src=url;await loaded;
            const decodedDuration=Number(element.duration);
            const isWebm=/^(?:video|audio)\/webm(?:;|$)/i.test(file.type||'')||/\.webm$/i.test(file.name||'');
            if(Number.isFinite(decodedDuration)&&decodedDuration>0) {
              duration=decodedDuration;
            } else if(isWebm) {
              const confirmed=window.prompt(
                file.name+': the browser could not determine this WebM duration. Enter a timeline length in seconds (0.25-3600). Cancel to skip this file. The original media bytes will remain unchanged.',
                '',
              );
              if(confirmed===null) throw new Error('Import cancelled; the original WebM file was preserved unchanged.');
              const requestedDuration=Number(confirmed.trim());
              if(!Number.isFinite(requestedDuration)||requestedDuration<0.25||requestedDuration>3600) {
                throw new Error('Enter a duration between 0.25 and 3600 seconds. The original WebM file was preserved unchanged.');
              }
              duration=requestedDuration;
              manuallyTimedWebm++;
            } else {
              throw new Error('The browser could not determine this media duration. The file was not imported or modified.');
            }
            track=file.type.startsWith('audio/')?'audio':'media';kind=track==='audio'?'audio':'video';
          }
          duration=clamp(duration,.25,3600);
          duration=Math.min(duration,3600-cursor);
          if(duration<.25)throw new Error('There is not enough room left in the 60-minute timeline.');
          const clip={id:newId(kind),mediaSourceId:newId('source'),mediaName:file.name.slice(0,180),track,kind,title:file.name.slice(0,180),start:cursor,end:cursor+duration,sourceStart:0,behavior:kind==='image'?'kenBurns':'none',volume:100,el:element,blobUrl:url,file,fit:'contain'};
          historyCheckpoint();state.clips.push(clip);state.ownedBlobUrls.add(url);cursor+=duration;state.duration=Math.max(state.duration,clip.end);state.selectedId=clip.id;added++;
        } catch(error) { URL.revokeObjectURL(url);setStatus(`${file.name}: ${error.message}.`); }
      }
      if(added){
        syncUI();
        const durationNote=manuallyTimedWebm
          ? ` ${manuallyTimedWebm} WebM file(s) used a manually confirmed timeline length. The original source bytes remain unchanged.`
          : ' Drag clips to arrange, trim their edges, then add a motion preset.';
        setStatus(`Imported ${added} media item(s) locally.${durationNote}`);
      }
    }
    $('importBtn').onclick=()=>$('fileInput').click();
    $('fileInput').onchange=e=>{void importMediaFiles(e.target.files);e.target.value='';};
    const stageZone=$('stageDropZone');
    for(const type of ['dragenter','dragover']) stageZone.addEventListener(type,event=>{event.preventDefault();stageZone.classList.add('is-drop-target');});
    for(const type of ['dragleave','drop']) stageZone.addEventListener(type,event=>{event.preventDefault();stageZone.classList.remove('is-drop-target');});
    stageZone.addEventListener('drop',event=>{
      const files=[...(event.dataTransfer?.files||[])];if(files.length)void importMediaFiles(files);
      const behavior=event.dataTransfer?.getData('text/behavior');if(behavior)applyEffectToSelection(behavior);
    });
    document.addEventListener('dragover',event=>{if([...event.dataTransfer?.types||[]].includes('Files'))event.preventDefault();});
    document.addEventListener('drop',event=>{if(event.target===stageZone||stageZone.contains(event.target))return;if(event.dataTransfer?.files?.length){event.preventDefault();void importMediaFiles(event.dataTransfer.files);}});

    // Timeline & Smart Tools
    $("autoZoomGenBtn").onclick = () => {
      const box = getStageBox();
      const id = newId("zoom");
      historyCheckpoint();
      state.clips.push({
        id,
        track: "overlay",
        kind: "callout",
        title: "Auto-Zoom Callout",
        text: "Focus: Action Area",
        start: Math.min(3596.5,Math.max(0,state.currentTime)),
        end: Math.min(3600, Math.max(state.duration, Math.min(3596.5,state.currentTime) + 3.5)),
        x: Math.max(20, (state.pointer.x - box.x) - 125),
        y: Math.max(20, (state.pointer.y - box.y) - 28),
        w: 250,
        h: 56,
        behavior: "focusZoom"
      });
      state.duration=Math.max(state.duration,state.clips[state.clips.length-1].end);
      state.selectedId = id;
      syncUI();
    };

    $('bladeBtn').onclick=()=>{
      const c=state.clips.find(x=>x.id===state.selectedId);
      if(!c||state.currentTime<=c.start+.25||state.currentTime>=c.end-.25)return;
      const splitTime=state.currentTime,sourceDelta=splitTime-c.start;
      historyCheckpoint();
      const originalKeys=Array.isArray(c.keyframes)?c.keyframes:[];
      const firstKeys=originalKeys.filter(key=>key.time<=sourceDelta).map(key=>({...key}));
      const secondKeys=originalKeys.filter(key=>key.time>=sourceDelta).map(key=>({...key,time:Math.max(0,key.time-sourceDelta)}));
      const second={...c,id:newId(`${c.kind}_cut`),start:splitTime,sourceStart:(Number(c.sourceStart)||0)+sourceDelta,keyframes:secondKeys};
      c.end=splitTime;c.keyframes=firstKeys;state.clips.push(second);state.selectedId=second.id;syncUI();setStatus('Clip split. Both sections retain their media source and continue from the correct frame.');
    };

    $("rippleBtn").onclick = () => {
      const idx = state.clips.findIndex((x) => x.id === state.selectedId);
      if (idx === -1) return;
      const target = state.clips[idx];
      const delta = target.end - target.start;
      historyCheckpoint();
      state.clips.splice(idx, 1);
      releaseClipResource(target);
      const targetLane = Math.round(Number(target.trackIndex) || 0);
      for (const c of state.clips) {
        const clipLane = Math.round(Number(c.trackIndex) || 0);
        if (c.track === target.track && clipLane === targetLane && c.start >= target.end) {
          c.start = Math.max(0, c.start - delta);
          c.end = Math.max(c.start + 0.5, c.end - delta);
        }
      }
      state.selectedId = state.clips[0]?.id || null;
      syncUI();
    };

    const makeOverlay = (kind, title, text, behavior, w = 260, h = 56) => {
      if(state.clips.length>=256){setStatus('This project has reached the 256-clip limit.');return;}
      const id = newId(kind);
      const start=Math.min(state.currentTime,3595.5);
      const end=Math.min(3600,Math.max(state.duration,start+4.5));state.duration=end;
      historyCheckpoint();state.clips.push({ id, track: "overlay", kind, title, text, start, end, x: 110, y: 110, w, h, fontSize: kind==='title'?56:kind==='lower-third'?30:18, behavior });
      state.selectedId = id;
      syncUI();
    };

    $("addCallout").onclick = () => makeOverlay("callout", "Callout", "Highlight Point", "spring", 260, 56);
    $('addTitle').onclick=()=>makeOverlay('title','Animated title','YOUR TITLE HERE','wordCascade',620,150);
    $('addLowerThird').onclick=()=>makeOverlay('lower-third','Lower third','Name / role / detail','riseIn',520,86);
    $("addBlur").onclick = () => makeOverlay("blur", "Blur Box", "Sensitive Area", "slideGlow", 210, 74);
    $("addSpotlight").onclick = () => makeOverlay("spotlight", "Spotlight", "Spotlight", "focusZoom", 180, 140);

    $("addCaption").onclick = () => {
      if(state.clips.length>=256){setStatus('This project has reached the 256-clip limit.');return;}
      const id = newId("caption");
      const start=Math.min(state.currentTime,3596),end=Math.min(3600,Math.max(state.duration,start+4));state.duration=end;
      historyCheckpoint();state.clips.push({ id, track: "caption", kind: "caption", title: "Caption", text: $("captionEditor").value.trim() || "New caption cue", start, end, behavior: "typewriter" });
      state.selectedId = id;
      syncUI();
    };

    $("cleanFillersBtn").onclick = () => {
      historyCheckpoint();
      const cleaned = $("captionEditor").value.replace(/\b(um+|uh+|like|basically|sort of|you know)\b/gi, "").replace(/\s{2,}/g, " ").trim();
      $("captionEditor").value = cleaned;
      const sel = state.clips.find((c) => c.id === state.selectedId && c.track === "caption");
      if (sel) sel.text = cleaned;
      renderTracks();
    };

    $("clipLabelInput").onfocus = () => historyCheckpoint();
    $("clipLabelInput").oninput = (e) => {
      const sel = state.clips.find((c) => c.id === state.selectedId);
      if (!sel) return;
      if (sel.text !== undefined) sel.text = e.target.value.slice(0,4000);
      else sel.title = e.target.value;
      if (sel.track === "caption") $("captionEditor").value = sel.text;
      renderTracks();
    };

    for(const id of ['bgStyle','padRange','radRange','zoomRange','panXRange','panYRange','offsetRange','lutStyle','expRange','conRange','satRange','gainRange','fadeRange','presetSelect','revPreset','exportFpsSelect','exportBitrateSelect']){
      const control=$(id);if(!control)continue;
      control.addEventListener('pointerdown',historyCheckpoint);
      control.addEventListener('keydown',historyCheckpoint);
      control.addEventListener('focus',historyCheckpoint);
    }
    $('clipTrackSelect').onfocus=historyCheckpoint;$('clipTrackSelect').onchange=e=>{const clip=state.clips.find(item=>item.id===state.selectedId);if(!clip||!['media','audio'].includes(clip.track))return;historyCheckpoint();clip.trackIndex=clamp(Number(e.target.value)||0,0,2);if(clip.track==='media')clip.mediaLayout=clip.trackIndex>0?'pip':'full';syncUI();};
    $('mediaLayoutSelect').onfocus=historyCheckpoint;$('mediaLayoutSelect').onchange=e=>{const clip=state.clips.find(item=>item.id===state.selectedId&&item.track==='media');if(clip){historyCheckpoint();clip.mediaLayout=e.target.value==='pip'?'pip':'full';scheduleRender();}};
    $('clipVolumeRange').addEventListener('pointerdown',historyCheckpoint);$('clipVolumeRange').addEventListener('focus',historyCheckpoint);
    $('clipVolumeRange').oninput=e=>{const clip=state.clips.find(item=>item.id===state.selectedId);if(!clip)return;clip.volume=Number(e.target.value);$('clipVolumeVal').textContent=`${clip.volume}%`;updateMediaGains();};
    $('clipFitSelect').onfocus=historyCheckpoint;$('clipFitSelect').onchange=e=>{const clip=state.clips.find(item=>item.id===state.selectedId);if(clip){historyCheckpoint();clip.fit=e.target.value;scheduleRender();}};
    $('clipFontSize').addEventListener('pointerdown',historyCheckpoint);$('clipFontSize').addEventListener('focus',historyCheckpoint);$('clipFontSize').oninput=e=>{const clip=state.clips.find(item=>item.id===state.selectedId);if(clip){clip.fontSize=Number(e.target.value);$('clipFontSizeVal').textContent=`${clip.fontSize}px`;scheduleRender();}};
    $('clipFontFamily').onfocus=historyCheckpoint;$('clipFontFamily').onchange=e=>{const clip=state.clips.find(item=>item.id===state.selectedId);if(clip){historyCheckpoint();clip.fontFamily=e.target.value;scheduleRender();}};
    $("captionEditor").onfocus = () => historyCheckpoint();
    $("captionEditor").oninput = (e) => {
      const sel = state.clips.find((c) => c.id === state.selectedId && c.track === "caption");
      if (sel) {
        sel.text = e.target.value.slice(0,4000);
        renderTracks();
      }
    };

    // Transport & Sliders
    $('playBtn').onclick=async()=>{
      if(!state.playing){await ensureAudioGraph().catch(()=>null);if(state.currentTime>=state.duration)state.currentTime=0;state.playing=true;state.lastTs=null;syncMediaPlayback(true);}
      else{state.playing=false;syncMediaPlayback();}
      scheduleRender();
    };

    $("scrubber").oninput = (e) => {
      state.playing = false;
      state.currentTime = parseFloat(e.target.value);
      syncMediaPlayback(true);updatePlayheadVisual();scheduleRender();
    };

    $("bgStyle").onchange = (e) => { state.frame.bg = e.target.value; bgCacheKey = ""; scheduleRender(); };
    $("padRange").oninput = (e) => { state.frame.pad = Number(e.target.value); syncUI(); };
    $("radRange").oninput = (e) => { state.frame.rad = Number(e.target.value); syncUI(); };
    $("zoomRange").oninput = (e) => { state.frame.zoom = Number(e.target.value); syncUI(); };
    $("panXRange").oninput = (e) => { state.frame.panX = Number(e.target.value); syncUI(); };
    $("panYRange").oninput = (e) => { state.frame.panY = Number(e.target.value); syncUI(); };
    $("offsetRange").oninput = (e) => { state.frame.audioOffset = Number(e.target.value); syncUI(); };

    $("lutStyle").onchange = (e) => { state.color.lut = e.target.value; scheduleRender(); };
    $("expRange").oninput = (e) => { state.color.exp = Number(e.target.value); syncUI(); };
    $("conRange").oninput = (e) => { state.color.con = Number(e.target.value); syncUI(); };
    $("satRange").oninput = (e) => { state.color.sat = Number(e.target.value); syncUI(); };

    $("gainRange").oninput = (e) => { state.audio.gain = Number(e.target.value); updateAudioMaster(); syncUI(); };
    $("fadeRange").oninput = (e) => { state.audio.fade = Number(e.target.value); updateMediaGains(); syncUI(); };
    $("voiceEqCheck").onchange = (e) => { state.audio.voiceEq = e.target.checked; if(state.audioGraph)for(const item of state.audioGraph.sources.values())item.presence.gain.setTargetAtTime(e.target.checked?2.5:0,state.audioGraph.context.currentTime,.02); scheduleRender(); };

    // Exports. Video is a real-time canvas render with mixed project audio; duration follows the timeline.
    function selectRecorderMime(){return ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type=>window.MediaRecorder?.isTypeSupported?.(type))||'';}
    $('exportWebmBtn').onclick=async()=>{
      if(!canvas.captureStream||!window.MediaRecorder){setStatus('Video export is not supported by this browser.');return;}
      if(state.captureResources || state.recorder?.state==='recording'){setStatus('Stop the screen recording and wait for it to finish importing before exporting the edited timeline.');return;}
      if(state.exporting || state.exportRecorder?.state==='recording'){setStatus('A video export is already running.');return;}
      let canvasStream=null;
      try {
        await ensureAudioGraph();
        const exportFps=clamp(Number($('exportFpsSelect').value)||30,24,60);
        const videoBitsPerSecond=clamp(Number($('exportBitrateSelect').value)||10000000,4000000,30000000);
        canvasStream=canvas.captureStream(exportFps);
        const audioTracks=state.audioGraph?.capture?.stream?.getAudioTracks?.()||[];
        const composed=new MediaStream([...canvasStream.getVideoTracks(),...audioTracks]);
        const mimeType=selectRecorderMime();if(!mimeType)throw new Error('No supported WebM recording format is available.');
        const exportDuration=state.duration;
        const recorder=new MediaRecorder(composed,{mimeType,videoBitsPerSecond});const chunks=[];
        state.exportRecorder=recorder;state.exportStream=composed;state.exportMime=mimeType;state.exporting=true;state.recChunks=chunks;
        recorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};
        recorder.onerror=event=>{setStatus(`Export error: ${event.error?.message||'media recorder failed'}`);finishExport(true);};
        recorder.onstop=async()=>{
          const rawBlob=new Blob(chunks,{type:recorder.mimeType||mimeType});
          const blob=rawBlob.size?await repairWebmDuration(rawBlob,exportDuration):rawBlob;
          if(blob.size&&!state.exportCancelled)downloadBlob(blob,'espen-pro-video.webm');
          state.exportRecorder=null;state.exportStream=null;state.exportCancelled=false;
          if(blob.size)setStatus(`Export complete · ${Math.round(blob.size/1048576*10)/10} MiB WebM at ${exportFps} fps / ${Math.round(videoBitsPerSecond/1000000)} Mbps. Video and available project audio were mixed locally.`);
          else setStatus('Video export produced no data.');
          canvasStream.getTracks().forEach(track=>track.stop());scheduleRender();
        };
        state.exportCancelled=false;state.currentTime=0;state.playing=true;state.lastTs=null;
        await syncMediaPlayback(true);recorder.start(1000);
        $('exportProgressWrap').hidden=false;$('exportProgress').value=0;$('exportProgressValue').textContent='0%';$('exportProgressLabel').textContent='Rendering video in real time…';
        setStatus('Exporting the full timeline in real time. Keep this tab open until the render finishes.');scheduleRender();
      } catch(error){finishExport(true);canvasStream?.getTracks?.().forEach(track=>{try{track.stop();}catch(_){}});setStatus(`Video export unavailable: ${error.message}`);}
    };
    $('cancelExportBtn').onclick=()=>{if(!state.exporting)return;state.exportCancelled=true;finishExport(true);};

    function writeWavStereo(audioBuffer){
      const channels=Math.min(2,audioBuffer.numberOfChannels),frames=audioBuffer.length,bytes=frames*channels*2;
      const output=new ArrayBuffer(44+bytes),view=new DataView(output);const write=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
      write(0,'RIFF');view.setUint32(4,36+bytes,true);write(8,'WAVE');write(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,audioBuffer.sampleRate,true);view.setUint32(28,audioBuffer.sampleRate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,bytes,true);
      const left=audioBuffer.getChannelData(0),right=channels>1?audioBuffer.getChannelData(1):left;let offset=44;
      for(let i=0;i<frames;i++){for(const sample of [left[i],right[i]]){const value=clamp((sample+1)/2,0,1)*2-1;view.setInt16(offset,value<0?value*0x8000:value*0x7fff,true);offset+=2;}}
      return new Blob([output],{type:'audio/wav'});
    }
    $('exportWavBtn').onclick=async()=>{
      const clips=state.clips.filter(c=>c.track==='audio'&&c.file instanceof Blob);
      if(!clips.length){setStatus('No imported audio-track files are available. Add an audio clip first; the WAV export does not generate placeholder tones.');return;}
      if(state.duration>300){setStatus('WAV export is capped at five minutes to keep browser memory predictable. Trim the timeline or use WebM export for longer projects.');return;}
      const sourceBytes=clips.reduce((sum,clip)=>sum+(Number(clip.file?.size)||0),0);
      if(sourceBytes>64*1024*1024){setStatus('WAV export is limited to 64 MiB of source audio per mix. Remove or shorten source files, or use WebM export.');return;}
      const sr=44100,frames=Math.ceil(state.duration*sr),Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      if(!Offline){setStatus('Offline audio rendering is not supported in this browser.');return;}
      $('exportProgressWrap').hidden=false;$('exportProgressLabel').textContent='Mixing audio tracks…';$('exportProgress').value=0;
      try {
        const off=new Offline(2,frames,sr);let count=0;
        for(const clip of clips){
          const bytes=await clip.file.arrayBuffer();const buffer=await off.decodeAudioData(bytes.slice(0));
          const source=off.createBufferSource(),gain=off.createGain();source.buffer=buffer;
          const offset=state.frame.audioOffset;const rawAt=clip.start+offset;const at=Math.max(0,rawAt);
          const sourceOffset=Math.max(0,Number(clip.sourceStart)||0)+Math.max(0,-rawAt);
          const dur=Math.min(clip.end-clip.start,Math.max(.01,buffer.duration-sourceOffset),Math.max(0,state.duration-at));if(dur<=0)continue;
          const fade=Math.min(state.audio.fade,dur/2);
          const clipGain=(state.audio.gain/100)*clamp(Number(clip.volume??100)/100,0,2);
          gain.gain.setValueAtTime(0,at);if(fade>0)gain.gain.linearRampToValueAtTime(clipGain,at+fade);else gain.gain.setValueAtTime(clipGain,at);
          if(dur>fade)gain.gain.setValueAtTime(clipGain,at+dur-fade);if(fade>0)gain.gain.linearRampToValueAtTime(0,at+dur);
          source.connect(gain);gain.connect(off.destination);source.start(at,sourceOffset,dur);count++;$('exportProgress').value=count/clips.length*45;
        }
        const rendered=await off.startRendering();downloadBlob(writeWavStereo(rendered),'espen-pro-audio-mix.wav');
        $('exportProgressWrap').hidden=true;setStatus(`Exported ${count} imported audio track(s) as a real mixed WAV file.`);
      }catch(error){$('exportProgressWrap').hidden=true;setStatus(`WAV export failed: ${error.message}`);}
    };
    $('exportSrtBtn').onclick=()=>{
      const captions=state.clips.filter(c=>c.track==='caption'&&String(c.text||'').trim()).sort((a,b)=>a.start-b.start);
      if(!captions.length){setStatus('There are no caption cues to export. Add a caption or title-track cue first.');return;}
      const timestamp=sec=>{const ms=Math.max(0,Math.round(sec*1000));const h=String(Math.floor(ms/3600000)).padStart(2,'0'),m=String(Math.floor(ms/60000)%60).padStart(2,'0'),ss=String(Math.floor(ms/1000)%60).padStart(2,'0'),mmm=String(ms%1000).padStart(3,'0');return `${h}:${m}:${ss},${mmm}`;};
      const body=captions.map((clip,i)=>`${i+1}\n${timestamp(clip.start)} --> ${timestamp(clip.end)}\n${String(clip.text).replace(/\r?\n/g,'\n')}\n`).join('\n');
      downloadBlob(new Blob([body],{type:'text/plain;charset=utf-8'}),'espen-pro-captions.srt');setStatus(`Exported ${captions.length} caption cue(s) as SRT.`);
    };
    $('exportFrameBtn').onclick=()=>{
      state.showSelection=false;scheduleRender();
      requestAnimationFrame(()=>canvas.toBlob(blob=>{state.showSelection=true;scheduleRender();if(blob){downloadBlob(blob,'espen-pro-frame-to-umbra.png');setStatus('Current frame exported as PNG. Import it into UMBRA to continue editing the still image.');}else setStatus('Frame export could not be created by this browser.');},'image/png'));
    };

    window.addEventListener('beforeunload',()=>{
      if(state.recorder?.state!=='inactive')try{state.recorder.stop();}catch(_){}
      if(state.exportRecorder?.state!=='inactive')try{state.exportRecorder.stop();}catch(_){}
      cleanupCaptureResources();state.camStream?.getTracks?.().forEach(track=>track.stop());
      for(const clip of state.clips){try{clip.el?.pause?.();}catch(_){}}
      for(const url of state.ownedBlobUrls)try{URL.revokeObjectURL(url);}catch(_){}
      state.ownedBlobUrls.clear();
      state.audioGraph?.context?.close?.().catch(()=>{});
    },{once:true});

    // CURIOID 2.0 adapter. The editor continues to own all timeline and media UI state.
    window.CurioidEspenProEditor = Object.freeze({
      getProject() {
        return {
          app: 'Espen Pro', version: 4, duration: state.duration,
          canvasSize: { width: canvas.width, height: canvas.height },
          frame: { ...state.frame }, color: { ...state.color }, audio: { ...state.audio },
          clips: state.clips.map(({ el, blobUrl, file, ...rest }) => ({
            ...rest,
            requiresMediaRelink: Boolean(el) || Boolean(rest.requiresMediaRelink),
            mediaName: file?.name || rest.mediaName || rest.title || '',
          })),
        };
      },
      async repairWebmDuration(blob, durationSeconds) {
        return repairWebmDuration(blob, durationSeconds);
      },
      getMediaSources() {
        const sources = new Map();
        for (const clip of state.clips) {
          if (!clip.mediaSourceId || !(clip.file instanceof Blob) || !['media', 'audio'].includes(clip.track)) continue;
          if (!sources.has(clip.mediaSourceId)) {
            sources.set(clip.mediaSourceId, {
              sourceId: clip.mediaSourceId,
              fileName: String(clip.file.name || clip.mediaName || clip.title || 'media-file').slice(0, 180),
              file: clip.file,
            });
          }
        }
        return [...sources.values()];
      },
      async loadProject(payload, filename = 'CURIOID project') {
        const file = new File([JSON.stringify(payload)], filename, { type: 'application/json' });
        return $('loadProjInput').onchange({ target: { files: [file], value: '' } });
      },
      async relinkMedia(files) {
        return $('relinkInput').onchange({ target: { files: [...files], value: '' } });
      },
      pause() { state.playing = false; state.lastTs = null; syncMediaPlayback(); scheduleRender(); },
      resume() { scheduleRender(); },
      dispose() {
        state.playing = false; state.lastTs = null;
        try { if (state.recorder?.state !== 'inactive') state.recorder.stop(); } catch (_) {}
        try { if (state.exportRecorder?.state !== 'inactive') state.exportRecorder.stop(); } catch (_) {}
        cleanupCaptureResources();
        if (state.camStream) { state.camStream.getTracks().forEach(track => track.stop()); state.camStream = null; state.camVideo.srcObject = null; }
        for (const clip of state.clips) { try { clip.el?.pause?.(); } catch (_) {} }
        for (const url of state.ownedBlobUrls) { try { URL.revokeObjectURL(url); } catch (_) {} }
        state.ownedBlobUrls.clear();
        if (state.raf) cancelAnimationFrame(state.raf);
        state.audioGraph?.context?.close?.().catch(() => {});
      },
    });
    window.dispatchEvent(new CustomEvent('curioid:espen-pro:ready'));
    syncUI();
    scheduleRender();
