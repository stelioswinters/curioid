/* CURIOID category bundle: creative-tools. Release identity is synchronized from the homepage footer. */
(() => {
  'use strict';
  const window = globalThis.window;
  let pendingColorHandoff = null;
  let pendingGradientHandoff = null;
  let pendingPosterPaletteHandoff = null;

function nextFrame() {
    return new Promise(resolve => requestAnimationFrame(() => resolve()));
  }

function colorMarkup(){return projectFrame('Creative tool / 01','Color Alchemist','Make a palette from one color, then let the relationships do the complicated part. Lock the colors you want to keep.',`<div class="palette-strip" data-palette-strip></div><div class="palette-info" data-palette-info>Five colors · one useful disagreement.</div><div class="tool-button-row">${action('↻ Recompose unlocked colors','palette-shuffle',true)}${action('Copy CSS variables','palette-copy')}${action('Export palette','palette-export')}${action('Send to Gradient Atlas','palette-gradient')}${action('Send to Poster Press','palette-poster')}</div>`,panel('Color recipe',`<label class="tool-control"><span>Starting color</span><input type="color" data-base-color value="#d6ff69"></label>${select('Relationship','harmony',[['analogous','Analogous'],['complement','Complementary'],['triad','Triadic'],['split','Split complementary'],['quiet','Quiet / tonal']])}${range('Variation','variation',0,100,58)}<div class="tool-readout"><span>Text contrast / black</span><strong data-contrast>-</strong></div><p class="tool-small">Click a color to lock it. Locked colors stay in place when you recompose the palette. Contrast figures are calculated from relative luminance.</p>`)+panel('ChromaForge / Color Governance',`<section class="chromaforge-governance" data-chromaforge-governance><p class="tool-small">The original three-neutral governance palette now lives here. Its archive keeps the existing AURA save format so older studies and AURA Exchange exports remain compatible.</p><div class="chromaforge-swatches" data-chromaforge-swatches></div><p class="chromaforge-name" data-chromaforge-name>PALETTE / SCREAMING VOID / CERTIFIED NEUTRAL</p><div class="tool-button-row chromaforge-actions">${action('↻ Recompile neutral palette','chromaforge-generate',true)}${action('Copy CSS tokens','chromaforge-copy')}${action('Archive study','chromaforge-save')}</div><div class="tool-button-row chromaforge-actions">${action('Export archive','chromaforge-export')}${action('Import AURA archive','chromaforge-import')}<input type="file" accept="application/json,.json" data-chromaforge-import-file hidden></div><div class="chromaforge-archive" data-chromaforge-archive></div><p class="chromaforge-status" data-chromaforge-status role="status" aria-live="polite">Loading local palette archive…</p></section>`),'Palette values are local to this project. Copy or export them to reuse in another design.');}

async function commitCurioidColorPalette(storage,locks,key,expectedRaw,serialized,isStale=()=>false){
  if(!locks||typeof locks.request!=='function')throw new Error('Cross-tab storage locking is unavailable. The palette was not changed.');
  return locks.request('curioid:color-alchemist:palette:v1',{mode:'exclusive'},async()=>{
    if(isStale())throw new Error('This tab loaded an older release. Reload before saving the palette.');
    let current;try{current=storage.getItem(key);}catch(error){throw new Error(`The current palette could not be inspected: ${error?.message||'storage read failed'}.`);}
    if(current!==expectedRaw)throw new Error('Another tab changed the palette. The newer record was preserved; reload before editing again.');
    try{storage.setItem(key,serialized);}catch(error){let after;try{after=storage.getItem(key);}catch(readError){throw new Error(`Palette save is uncertain because read-back failed: ${readError?.message||'storage unavailable'}.`);}if(after!==serialized){if(after!==expectedRaw)throw new Error('The palette changed during a failed save. The newer record was preserved.');throw error;}}
    let verified;try{verified=storage.getItem(key);}catch(error){throw new Error(`The palette could not be verified: ${error?.message||'storage read failed'}.`);}
    if(verified!==serialized)throw new Error('Palette save failed read-back verification.');
    return serialized;
  });
}

function bindColor(root,api={}){
  const storageKey='curioid-color-alchemist-palette-v1';
  let colors=[],locked=[false,false,false,false,false],restored=false,paletteRaw=null,paletteWritable=true,paletteError='',pendingPaletteWrite=null,paletteDisposed=false;
  const validHex=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
  try{
    paletteRaw=localStorage.getItem(storageKey);
    if(paletteRaw!==null){
      if(paletteRaw.length>4096)throw new Error('The saved palette exceeds its 4 KB safety limit.');
      const saved=JSON.parse(paletteRaw);
      if(!saved||!Array.isArray(saved.colors)||saved.colors.length!==5||!saved.colors.every(validHex)||!Array.isArray(saved.locked)||saved.locked.length!==5||!saved.locked.every(value=>typeof value==='boolean'))throw new Error('The saved palette has an invalid shape.');
      colors=saved.colors.map(value=>value.toLowerCase());locked=saved.locked.slice();restored=true;
    }
  }catch(error){paletteWritable=false;paletteError=String(error?.message||error);}
  const handoff = pendingColorHandoff;
  pendingColorHandoff = null;
  if (handoff && Array.isArray(handoff.colors) && handoff.colors.length) {
    const safe = handoff.colors.filter(validHex).slice(0, 5);
    const fallback = ['#d6ff69','#baa7ff','#ff9cba','#85e6da','#f0d7a8'];
    while (safe.length < 5) safe.push(fallback[safe.length]);
    colors = safe.map(value => value.toLowerCase());
    locked = [false, false, false, false, false];
    restored = true;
  }
  const strip=$('[data-palette-strip]',root),info=$('[data-palette-info]',root);
  // ChromaForge was moved out of the AURA desktop into Color Lab. Keep its
  // original localStorage identity and AURA-compatible artifact envelope.
  const chromaforgeArchiveKey='aura-synthesis-palettes-v1';
  const chromaforgeArchiveLock='curioid:aura-synthesis:storage:v1';
  const chromaforgeSequenceNames=['Screaming Void','Blood of the Avant-Garde','The Beige Event','Silence in Three Values','Unresolved Neutrality','Post-Emotional Infrastructure'];
  const chromaforgeLabels=['SCREAMING VOID','AVANT-GARDE BLOOD','DRYWALL WHITE'];
  const chromaforgeColors=['#808080','#F5F5DC','#FFFFFF'];
  let chromaforgeSequenceIndex=0,chromaforgeArchive=[],chromaforgeArchiveRaw=null,chromaforgeArchiveWritable=true,chromaforgeArchiveError='',chromaforgeDisposed=false;
  const chromaforgeStatus=$('[data-chromaforge-status]',root);
  const chromaforgeSwatches=$('[data-chromaforge-swatches]',root);
  const chromaforgeArchiveHost=$('[data-chromaforge-archive]',root);
  const chromaforgeName=$('[data-chromaforge-name]',root);
  const chromaforgeValidHex=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
  function normalizeChromaForgeArchive(value){
    if(!Array.isArray(value)||value.length>100)throw new Error('The saved ChromaForge archive is not a valid list or is too large.');
    return value.slice(-20).map(item=>{
      if(!item||typeof item!=='object'||Array.isArray(item)||typeof item.name!=='string'||!Array.isArray(item.colors)||item.colors.length<1||item.colors.length>8||item.colors.some(color=>!chromaforgeValidHex(color)))throw new Error('A saved palette contains invalid data.');
      if(item.savedAt!=null&&(typeof item.savedAt!=='string'||!Number.isFinite(Date.parse(item.savedAt))))throw new Error('A saved palette timestamp is invalid.');
      return{name:item.name.slice(0,80),colors:item.colors.map(color=>color.toLowerCase()),savedAt:item.savedAt||null};
    });
  }
  function readChromaForgeArchive(){
    try{
      const raw=localStorage.getItem(chromaforgeArchiveKey);
      chromaforgeArchiveRaw=raw;
      if(raw===null){chromaforgeArchive=[];chromaforgeArchiveWritable=true;chromaforgeArchiveError='';return;}
      if(raw.length>1024*1024)throw new Error('The saved archive exceeds its 1 MB safety limit.');
      chromaforgeArchive=normalizeChromaForgeArchive(JSON.parse(raw));
      chromaforgeArchiveWritable=Boolean(navigator.locks&&typeof navigator.locks.request==='function');
      chromaforgeArchiveError=chromaforgeArchiveWritable?'':'Cross-tab storage locking is unavailable; the archive is read-only.';
    }catch(error){
      chromaforgeArchive=[];chromaforgeArchiveWritable=false;chromaforgeArchiveError=String(error?.message||'The original archive could not be read.');
      try{chromaforgeArchiveRaw=localStorage.getItem(chromaforgeArchiveKey);}catch(_){chromaforgeArchiveRaw=null;}
    }
  }
  function renderChromaForgePalette(){
    if(!chromaforgeSwatches)return;
    chromaforgeSwatches.replaceChildren();
    chromaforgeColors.forEach((color,index)=>{
      const swatch=document.createElement('div');swatch.className='chromaforge-swatch';swatch.style.setProperty('--chromaforge-color',color);
      const chip=document.createElement('span');chip.className='chromaforge-swatch-chip';chip.setAttribute('aria-hidden','true');
      const label=document.createElement('b');label.textContent=chromaforgeLabels[(index+chromaforgeSequenceIndex)%3];
      const value=document.createElement('code');value.textContent=color;
      swatch.append(chip,label,value);chromaforgeSwatches.append(swatch);
    });
    if(chromaforgeName)chromaforgeName.textContent=`PALETTE / ${chromaforgeSequenceNames[chromaforgeSequenceIndex].toUpperCase()} / CERTIFIED NEUTRAL`;
  }
  function renderChromaForgeArchive(){
    if(!chromaforgeArchiveHost)return;
    const fragment=document.createDocumentFragment();
    const entries=chromaforgeArchive.map((item,index)=>({item,index})).reverse();
    if(!entries.length){const empty=document.createElement('small');empty.className='chromaforge-empty';empty.textContent='No archived palette studies yet.';fragment.append(empty);}
    for(const {item,index} of entries){
      const row=document.createElement('article');row.className='chromaforge-archive-entry';
      const description=document.createElement('div');description.className='chromaforge-archive-description';
      const name=document.createElement('b');name.textContent=item.name;
      const colorsText=document.createElement('small');colorsText.textContent=item.colors.join(' · ');
      const date=document.createElement('small');date.textContent=item.savedAt?new Date(item.savedAt).toLocaleString():'Date not recorded';
      description.append(name,colorsText,date);
      const restore=document.createElement('button');restore.type='button';restore.className='tool-button';restore.dataset.chromaforgeRestore=String(index);restore.textContent='Use';restore.setAttribute('aria-label',`Use ${item.name} in Color Alchemist`);
      const remove=document.createElement('button');remove.type='button';remove.className='tool-button chromaforge-delete';remove.dataset.chromaforgeDelete=String(index);remove.textContent='Delete';remove.setAttribute('aria-label',`Delete ${item.name}`);remove.disabled=!chromaforgeArchiveWritable;
      row.append(description,restore,remove);fragment.append(row);
    }
    chromaforgeArchiveHost.replaceChildren(fragment);
    const status=chromaforgeStatus;
    if(status){
      status.textContent=chromaforgeArchiveWritable?`${chromaforgeArchive.length} saved study${chromaforgeArchive.length===1?'':'ies'} · Original AURA archive preserved.`:
        `READ ONLY · ${chromaforgeArchiveError} Export the original archive before changing storage.`;
    }
    const save=$('[data-action="chromaforge-save"]',root),imp=$('[data-action="chromaforge-import"]',root),generate=$('[data-action="chromaforge-generate"]',root);
    if(save)save.disabled=!chromaforgeArchiveWritable;
    if(imp)imp.disabled=!chromaforgeArchiveWritable;
    if(generate)generate.disabled=false;
  }
  async function writeChromaForgeArchive(nextValue){
    if(!chromaforgeArchiveWritable)throw new Error(chromaforgeArchiveError||'The archive is read-only.');
    const next=normalizeChromaForgeArchive(nextValue);
    if(!navigator.locks||typeof navigator.locks.request!=='function')throw new Error('Cross-tab storage locking is unavailable. The archive was not changed.');
    const serialized=JSON.stringify(next);
    await navigator.locks.request(chromaforgeArchiveLock,{mode:'exclusive'},async()=>{
      if(chromaforgeDisposed)throw new Error('Color Lab is closing. Reopen it before saving.');
      let current;
      try{current=localStorage.getItem(chromaforgeArchiveKey);}catch(error){throw new Error(`The archive could not be inspected: ${error?.message||'storage read failed'}.`);}
      if(current!==chromaforgeArchiveRaw)throw new Error('Another AURA or Color Lab session changed the archive. The newer record was preserved; reload before editing again.');
      try{localStorage.setItem(chromaforgeArchiveKey,serialized);}
      catch(error){let after;try{after=localStorage.getItem(chromaforgeArchiveKey);}catch(readError){throw new Error(`Archive save is uncertain because read-back failed: ${readError?.message||'storage unavailable'}.`);}if(after!==serialized){if(after!==chromaforgeArchiveRaw)throw new Error('The archive changed during a failed save. The newer record was preserved.');throw error;}}
      let verified;try{verified=localStorage.getItem(chromaforgeArchiveKey);}catch(error){throw new Error(`The archive could not be verified: ${error?.message||'storage read failed'}.`);}
      if(verified!==serialized)throw new Error('Archive save failed read-back verification.');
    });
    chromaforgeArchiveRaw=serialized;chromaforgeArchive=next;
    window.dispatchEvent(new CustomEvent('curioid:aura-palette-archive-updated'));
    renderChromaForgeArchive();
    return true;
  }
  function refreshChromaForgeArchive(){readChromaForgeArchive();renderChromaForgeArchive();}
  const onChromaForgeArchiveUpdated=()=>{if(!chromaforgeDisposed)refreshChromaForgeArchive();};
  const onChromaForgeStorage=event=>{if(!chromaforgeDisposed&&event.key===chromaforgeArchiveKey)refreshChromaForgeArchive();};
  window.addEventListener('curioid:aura-palette-archive-updated',onChromaForgeArchiveUpdated);
  window.addEventListener('storage',onChromaForgeStorage);
  renderChromaForgePalette();readChromaForgeArchive();renderChromaForgeArchive();
  $('[data-action="chromaforge-generate"]',root)?.addEventListener('click',()=>{chromaforgeSequenceIndex=(chromaforgeSequenceIndex+1)%chromaforgeSequenceNames.length;renderChromaForgePalette();if(chromaforgeStatus)chromaforgeStatus.textContent=`Approved neutral sequence: ${chromaforgeSequenceNames[chromaforgeSequenceIndex]}.`;});
  $('[data-action="chromaforge-copy"]',root)?.addEventListener('click',async()=>{
    const css=':root {\n  --aura-neutral-01: #808080;\n  --aura-neutral-02: #F5F5DC;\n  --aura-neutral-03: #FFFFFF;\n}';
    try{await curioidClipboard.writeText(css);if(chromaforgeStatus)chromaforgeStatus.textContent='Three neutral CSS tokens copied.';}
    catch(_){downloadBlob(new Blob([css],{type:'text/css'}),'chromaforge-neutral-tokens.css');if(chromaforgeStatus)chromaforgeStatus.textContent='CSS token file exported because clipboard access was unavailable.';}
  });
  $('[data-action="chromaforge-save"]',root)?.addEventListener('click',async()=>{
    try{await writeChromaForgeArchive([...chromaforgeArchive,{name:chromaforgeSequenceNames[chromaforgeSequenceIndex],colors:chromaforgeColors,savedAt:new Date().toISOString()}].slice(-20));if(chromaforgeStatus)chromaforgeStatus.textContent=`${chromaforgeSequenceNames[chromaforgeSequenceIndex]} saved to the shared AURA-compatible archive.`;}
    catch(error){if(chromaforgeStatus)chromaforgeStatus.textContent=`Save failed; existing records were preserved. ${String(error?.message||error)}`;}
  });
  $('[data-action="chromaforge-export"]',root)?.addEventListener('click',()=>{
    if(!chromaforgeArchiveWritable&&chromaforgeArchiveRaw===null){if(chromaforgeStatus)chromaforgeStatus.textContent='The original archive could not be read in this browser, so no empty recovery file was created.';return;}
    const payload={format:'curioid-aura-creative-output',version:1,report:null,palettes:chromaforgeArchive.slice(-20),personas:[]};
    const raw=chromaforgeArchiveRaw!==null&&!chromaforgeArchiveWritable?chromaforgeArchiveRaw:JSON.stringify(payload,null,2);
    downloadBlob(new Blob([raw],{type:'application/json'}),chromaforgeArchiveWritable?'chromaforge-aura-palette-archive.json':'chromaforge-aura-palette-recovery.json');
    if(chromaforgeStatus)chromaforgeStatus.textContent=chromaforgeArchiveWritable?'AURA-compatible palette archive exported.':'Original raw archive exported without modifying it.';
  });
  const chromaforgeImportInput=$('[data-chromaforge-import-file]',root);
  $('[data-action="chromaforge-import"]',root)?.addEventListener('click',()=>chromaforgeImportInput?.click());
  chromaforgeImportInput?.addEventListener('change',async event=>{
    const input=event.currentTarget,file=input.files?.[0];input.value='';if(!file)return;
    try{
      const payload=JSON.parse(await file.text());
      if(payload?.format!=='curioid-aura-creative-output'||payload.version!==1||!Array.isArray(payload.palettes))throw new Error('Choose an AURA creative-output v1 archive containing palette studies.');
      const incoming=normalizeChromaForgeArchive(payload.palettes.slice(0,20));
      if(!incoming.length)throw new Error('The selected archive contains no valid palette studies.');
      await writeChromaForgeArchive([...chromaforgeArchive,...incoming].slice(-20));
      if(chromaforgeStatus)chromaforgeStatus.textContent=`Imported ${incoming.length} palette study${incoming.length===1?'':'ies'}; the AURA archive format and key remain unchanged.`;
    }catch(error){if(chromaforgeStatus)chromaforgeStatus.textContent=`Import failed; existing records were preserved. ${String(error?.message||error)}`;}
  });
  chromaforgeArchiveHost?.addEventListener('click',async event=>{
    const target=event.target instanceof Element?event.target.closest('button[data-chromaforge-restore],button[data-chromaforge-delete]'):null;if(!target)return;
    const index=Number(target.dataset.chromaforgeRestore??target.dataset.chromaforgeDelete);
    if(!Number.isInteger(index)||index<0||index>=chromaforgeArchive.length)return;
    if(target.hasAttribute('data-chromaforge-restore')){
      const entry=chromaforgeArchive[index],incoming=entry.colors.filter(chromaforgeValidHex).slice(0,5),fallback=['#d6ff69','#baa7ff','#ff9cba','#85e6da','#f0d7a8'];
      while(incoming.length<5)incoming.push(fallback[incoming.length]);
      colors=incoming;locked=[false,false,false,false,false];restored=true;render();
      if(chromaforgeStatus)chromaforgeStatus.textContent=`${entry.name} loaded into Color Alchemist. The original archive entry was not changed.`;
      return;
    }
    if(!chromaforgeArchiveWritable)return;
    if(!window.confirm(`Delete “${chromaforgeArchive[index].name}” from the shared palette archive?`))return;
    try{await writeChromaForgeArchive(chromaforgeArchive.filter((_,itemIndex)=>itemIndex!==index));if(chromaforgeStatus)chromaforgeStatus.textContent='Palette study deleted. Other AURA records remain unchanged.';}
    catch(error){if(chromaforgeStatus)chromaforgeStatus.textContent=`Delete failed; original archive preserved. ${String(error?.message||error)}`;}
  });
  const persistPalette=()=>{
    if(!paletteWritable)return Promise.resolve(false);
    const serialized=JSON.stringify({colors:colors.slice(),locked:locked.slice()});
    let pending=pendingPaletteWrite;
    if(pending){pending.serialized=serialized;return pending.promise;}
    if(serialized===paletteRaw)return Promise.resolve(true);
    if(!navigator.locks||typeof navigator.locks.request!=='function'){paletteWritable=false;paletteError='Cross-tab storage locking is unavailable. Export the palette before closing.';return Promise.resolve(false);}
    pending={serialized,expectedRaw:paletteRaw,promise:null};
    pending.promise=(async()=>{
      try{
        for(;;){
          const candidate=pending.serialized;
          await commitCurioidColorPalette(localStorage,navigator.locks,storageKey,pending.expectedRaw,candidate,()=>Boolean(paletteDisposed||window.__CURIOID_STALE_RELEASE||document.documentElement?.classList.contains('curioid-stale-release')));
          pending.expectedRaw=candidate;paletteRaw=candidate;
          if(pending.serialized===candidate)return true;
        }
      }catch(error){paletteWritable=false;paletteError=String(error?.message||error);return false;}
      finally{if(pendingPaletteWrite===pending)pendingPaletteWrite=null;}
    })();
    pendingPaletteWrite=pending;return pending.promise;
  };
  const colorEngine = window.CurioidColor;
  if (!colorEngine) throw new Error('The shared CURIOID colour engine is unavailable.');
  const hsl = value => colorEngine.hexToHsl(value);
  const hex = (h, s, l) => colorEngine.hslToHex(h, s, l);
  const ratio = (a, b) => `${colorEngine.contrastRatio(a, b).toFixed(2)}:1`;
  function render(){
    strip.replaceChildren();
    colors.forEach((value,index)=>{
      const button=document.createElement('button');button.type='button';button.className='palette-swatch'+(locked[index]?' locked':'');
      const safeColor=validHex(value)?value:'#d6ff69';button.style.background=safeColor;
      const label=document.createElement('span');label.textContent=safeColor.toUpperCase();
      const state=document.createElement('i');state.textContent=locked[index]?'LOCKED':'LOCK';button.append(label,state);
      button.addEventListener('click',()=>{locked[index]=!locked[index];render();});strip.appendChild(button);
    });
    $('[data-contrast]',root).textContent=ratio(colors[2]||'#d6ff69','#000000');
    info.textContent=paletteWritable?`${colors.length} colors · ${locked.filter(Boolean).length} locked · ${$('[data-select="harmony"]',root).selectedOptions[0].textContent}`:`PALETTE READ-ONLY / ${paletteError.slice(0,120)} · EXPORT BEFORE CLOSING`;
    void persistPalette().then(saved=>{if(!saved&&!paletteDisposed&&root.isConnected)info.textContent=`PALETTE NOT SAVED / ${paletteError.slice(0,120)} · EXPORT BEFORE CLOSING`;});
  }
  function compose(){
    const base=hsl($('[data-base-color]',root).value),mode=$('[data-select="harmony"]',root).value,variation=+$('[data-range="variation"]',root).value/100;
    const offsets=mode==='analogous'?[-42,-20,0,20,42]:mode==='complement'?[-15,0,0,180,195]:mode==='triad'?[0,120,240,12,132]:mode==='split'?[-150,-25,0,25,150]:[-8,-4,0,4,8];
    colors=offsets.map((offset,index)=>locked[index]&&colors[index]?colors[index]:hex((base[0]+offset+360)%360,base[1]*(.55+variation*.65),clamp(base[2]+(index-2)*(.08+variation*.13),.18,.84)));
    render();
  }
  $('[data-action="palette-shuffle"]',root).addEventListener('click',compose);
  $('[data-action="palette-copy"]',root).addEventListener('click',async()=>{const text=colors.map((value,index)=>`--curioid-${index+1}: ${value};`).join('\n');try{await curioidClipboard.writeText(text);toast(null,'CSS variables copied.');}catch(error){downloadBlob(new Blob([text],{type:'text/css'}),'curioid-palette.css');}});
  $('[data-action="palette-export"]',root).addEventListener('click',()=>{
    if(!paletteWritable&&paletteRaw!==null){let recoveryRaw=paletteRaw;try{const current=localStorage.getItem(storageKey);if(typeof current==='string')recoveryRaw=current;}catch(_){}downloadBlob(new Blob([recoveryRaw],{type:'application/json'}),`curioid-palette-raw-recovery-${new Date().toISOString().slice(0,10)}.json`);toast(null,'The latest readable raw palette record was exported without changing it.');return;}
    downloadBlob(new Blob([JSON.stringify({colors,locked},null,2)],{type:'application/json'}),'curioid-palette.json');
  });
  $('[data-base-color]',root).addEventListener('input',compose);
  $('[data-select="harmony"]',root).addEventListener('change',compose);
  $('[data-action="palette-gradient"]',root).addEventListener('click',()=>{
    const parentId=String(api.parentWorkspace||'');
    if(!parentId){toast(api,'Open Color Alchemist from Color Lab to send this palette to Gradient Atlas.');return;}
    pendingGradientHandoff={colors:colors.slice(0,4),createdAt:Date.now(),source:'color-alchemist'};
    window.dispatchEvent(new CustomEvent('curioid:workspace-open-mode',{detail:{parentId,mode:'gradient-atlas'}}));
    toast(api,'Palette sent to Gradient Atlas.');
  });
  $('[data-action="palette-poster"]',root).addEventListener('click',()=>{
    if(!api.parentWorkspace){toast(api,'Open Color Alchemist from Color Lab to send this palette to Poster Press.');return;}
    pendingPosterPaletteHandoff={colors:colors.slice(0,4),createdAt:Date.now(),source:'color-alchemist'};
    window.dispatchEvent(new CustomEvent('curioid:workspace-open-mode',{detail:{parentId:'composition-studio',mode:'poster-press'}}));
    toast(api,'Palette sent to Poster Press in Composition Studio.');
  });
  $('[data-range="variation"]',root).addEventListener('input',compose);
  if(restored)render();else compose();
  return()=>{paletteDisposed=true;chromaforgeDisposed=true;window.removeEventListener('curioid:aura-palette-archive-updated',onChromaForgeArchiveUpdated);window.removeEventListener('storage',onChromaForgeStorage);};
}

function wrapCanvasText(ctx,text,maxWidth){
  const width=Math.max(1,Number(maxWidth)||1),source=String(text??'').replace(/\s+/gu,' ').trim();
  if(!source)return [];
  const words=source.split(' '),lines=[];let line='';
  const pushLongWord=(word)=>{
    const glyphs=Array.from(word);let fragment='';
    for(const glyph of glyphs){const next=fragment+glyph;if(fragment&&ctx.measureText(next).width>width){if(line){lines.push(line);line='';}lines.push(fragment);fragment=glyph;}else fragment=next;}
    if(fragment){if(line&&ctx.measureText(`${line} ${fragment}`).width<=width)line=`${line} ${fragment}`;else{if(line)lines.push(line);line=fragment;}}
  };
  for(const word of words){
    if(ctx.measureText(word).width>width){pushLongWord(word);continue;}
    const next=line?`${line} ${word}`:word;
    if(line&&ctx.measureText(next).width>width){lines.push(line);line=word;}else line=next;
  }
  if(line)lines.push(line);
  return lines;
}
function fitCanvasTextBlock(ctx,text,options={}){
  const family=String(options.fontFamily||'Arial,sans-serif'),weight=String(options.fontWeight||'900'),maxWidth=Math.max(1,Number(options.maxWidth)||1),maxHeight=Math.max(1,Number(options.maxHeight)||1),lineHeightRatio=Math.max(.65,Number(options.lineHeightRatio)||1),maxLines=Number.isFinite(options.maxLines)?Math.max(1,Math.floor(options.maxLines)):Infinity;
  const initial=Math.max(1,Number(options.fontSize)||32),minimum=Math.max(1,Math.min(initial,Number(options.minFontSize)||Math.max(8,initial*.35)));
  for(let size=initial;size>=minimum;size=Math.max(minimum,size-1)){
    ctx.font=`${weight} ${size}px ${family}`;
    const lines=wrapCanvasText(ctx,text,maxWidth),lineHeight=size*lineHeightRatio;
    if(lines.length<=maxLines&&lines.length*lineHeight<=maxHeight+0.01)return {fontSize:size,lines,lineHeight,height:lines.length*lineHeight,overflow:false};
    if(size===minimum)break;
  }
  ctx.font=`${weight} ${minimum}px ${family}`;
  const lines=wrapCanvasText(ctx,text,maxWidth),lineHeight=minimum*lineHeightRatio;
  return {fontSize:minimum,lines,lineHeight,height:lines.length*lineHeight,overflow:lines.length>maxLines||lines.length*lineHeight>maxHeight};
}
function createStandaloneVectorMarkup(svg,serializer){
  if(!svg||typeof svg.cloneNode!=='function')throw new TypeError('An SVG element is required.');
  const clone=svg.cloneNode(true),set=(name,value)=>clone.setAttribute(name,String(value));
  set('xmlns','http://www.w3.org/2000/svg');set('width','500');set('height','360');
  if(!clone.getAttribute('viewBox'))set('viewBox','0 0 500 360');
  const output=serializer||new XMLSerializer();
  return output.serializeToString(clone);
}

function typeMarkup(){return projectFrame('Creative tool / 02','Type Foundry','Set a phrase, give it a voice and build a small typographic specimen. A poster maker for words that want to look slightly out of place.',`<div class="type-poster-wrap"><canvas class="tool-canvas type-canvas" aria-label="Typography poster preview"></canvas></div><div class="tool-button-row">${action('New composition','type-random',true)}${action('↓ Export poster','type-export')}</div>`,panel('Type controls',`<label class="tool-control"><span>Main phrase</span><input type="text" data-type-main maxlength="40" value="THE QUIET PART"></label><label class="tool-control"><span>Small line</span><input type="text" data-type-sub maxlength="70" value="A STUDY IN ALMOST SAYING IT"></label>${select('Typeface','type-font',[['sans','Modern sans'],['serif','Editorial serif'],['mono','Monospace'],['condensed','Condensed bold']])}${select('Composition','type-layout',[['stack','Stacked'],['split','Split field'],['orbit','Orbiting'],['poster','Classic poster']])}${range('Scale','type-scale',30,100,74)}${range('Distortion','type-distort',0,100,28)}<label class="tool-control"><span>Accent color</span><input type="color" data-type-color value="#d6ff69"></label><div class="type-word-lens"><div class="tool-button-row">${action('Analyze word rhythm','type-word-analyze')}${action('Read aloud on this device','type-speak')}${action('Stop voice','type-stop')}</div><p class="tool-small" data-type-word-report role="status" aria-live="polite">Optional local pronunciation analysis. The large lexicon loads only when requested; it does not contain definitions.</p><p class="tool-small" data-type-speech-status role="status" aria-live="polite">Read-aloud uses a browser/OS voice marked device-local and starts only when clicked. No microphone or speech recognition is used.</p></div><p class="tool-small">Use your own words. The preview is drawn locally and exported as a PNG.</p><section class="type-syntaxmuse-panel" data-type-syntaxmuse><p class="tool-eyebrow">LANGUAGE NORMALIZATION / SYNTAXMUSE</p><p class="tool-small">Turn an expression into an intentionally overconfident KPI statement, then inspect its sound and rhythm with the shared local pronunciation register.</p><label class="tool-control"><span>Source expression</span><textarea data-type-syntax-source rows="4" maxlength="1200">The moon wept silver</textarea></label><div class="tool-button-row">${action('Compile to KPI','type-syntax-compile',true)}${action('Load approved example','type-syntax-example')}${action('Phonetic audit','type-syntax-audit')}</div><div class="type-syntax-output"><small>COMPLIANT OUTPUT / FINAL</small><p data-type-syntax-output aria-live="polite">Q3 lunar liquidity exceeded projected benchmarks.</p><div class="type-syntax-gates" data-type-syntax-gates role="list" aria-label="Fourteen normalization checks"><span data-type-syntax-gate="0" role="listitem">01</span><span data-type-syntax-gate="1" role="listitem">02</span><span data-type-syntax-gate="2" role="listitem">03</span><span data-type-syntax-gate="3" role="listitem">04</span><span data-type-syntax-gate="4" role="listitem">05</span><span data-type-syntax-gate="5" role="listitem">06</span><span data-type-syntax-gate="6" role="listitem">07</span><span data-type-syntax-gate="7" role="listitem">08</span><span data-type-syntax-gate="8" role="listitem">09</span><span data-type-syntax-gate="9" role="listitem">10</span><span data-type-syntax-gate="10" role="listitem">11</span><span data-type-syntax-gate="11" role="listitem">12</span><span data-type-syntax-gate="12" role="listitem">13</span><span data-type-syntax-gate="13" role="listitem">14</span></div></div><p class="tool-small" data-type-syntax-status role="status" aria-live="polite">Ready. Analysis stays in this browser.</p><section class="type-syntax-report" data-type-syntax-report hidden><div data-type-syntax-report-content aria-live="polite"></div></section><div class="tool-button-row">${action('Copy statement','type-syntax-copy')}${action('Export language review','type-syntax-export')}</div></section>`),'The poster is rendered with system fonts, so no font files are downloaded or embedded. Sound analysis uses the shared local US-English pronunciation register. Read-aloud uses only a voice exposed as device-local by the browser; it is optional and user-initiated.');}

function bindType(root){const canvas=$('.type-canvas',root);function draw(target=canvas){const isPreview=target===canvas,w=isPreview?(canvas.clientWidth||800):1600,h=isPreview?(canvas.clientHeight||500):1000,dpr=isPreview?Math.min(1.5,devicePixelRatio||1):1,pixelW=Math.max(1,Math.round(w*dpr)),pixelH=Math.max(1,Math.round(h*dpr));if(target.width!==pixelW)target.width=pixelW;if(target.height!==pixelH)target.height=pixelH;const ctx=target.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#191923';ctx.fillRect(0,0,w,h);const main=$('[data-type-main]',root).value||' ',sub=$('[data-type-sub]',root).value||'',font=$('[data-select="type-font"]',root).value,layout=$('[data-select="type-layout"]',root).value,scale=+$('[data-range="type-scale"]',root).value/100,dist=+$('[data-range="type-distort"]',root).value/100,color=$('[data-type-color]',root).value;ctx.save();ctx.translate(w/2,h/2);ctx.rotate(dist*.035);ctx.fillStyle='#dcdbe2';ctx.strokeStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';const family=font==='serif'?'Georgia,serif':font==='mono'?'ui-monospace,monospace':'system-ui,sans-serif',weight=font==='condensed'?'1000':'900',size=Math.min(w*.13,105)*scale;ctx.shadowColor=color+'44';ctx.shadowBlur=dist*.28;ctx.globalAlpha=.94;const titleWidth=w*.82,titleHeight=h*.34,titleTop=-h*.20;
if(layout==='orbit'){const fitted=fitCanvasTextBlock(ctx,main.toUpperCase(),{fontFamily:family,fontWeight:weight,fontSize:size*.72,minFontSize:size*.25,maxWidth:titleWidth,maxHeight:titleHeight,lineHeightRatio:1,maxLines:1});ctx.font=`${weight} ${fitted.fontSize}px ${family}`;ctx.strokeText(fitted.lines[0]||'',0,0);ctx.fillStyle=color;ctx.fillText(fitted.lines[0]||'',0,0);}
else if(layout==='split'){const pieces=main.toUpperCase().split(/\s+/u),cut=Math.ceil(pieces.length/2),halves=[pieces.slice(0,cut).join(' '),pieces.slice(cut).join(' ')];halves.forEach((piece,index)=>{const fitted=fitCanvasTextBlock(ctx,piece,{fontFamily:family,fontWeight:weight,fontSize:size*.86,minFontSize:size*.28,maxWidth:titleWidth*.48,maxHeight:titleHeight,lineHeightRatio:.98,maxLines:4});ctx.font=`${weight} ${fitted.fontSize}px ${family}`;ctx.textAlign='left';ctx.fillStyle=index? '#eee':color;const x=index?titleWidth*.02:-titleWidth*.5;fitted.lines.forEach((line,lineIndex)=>ctx.fillText(line,x,titleTop+lineIndex*fitted.lineHeight));});}
else{const fitted=fitCanvasTextBlock(ctx,main.toUpperCase(),{fontFamily:family,fontWeight:weight,fontSize:size,minFontSize:size*.28,maxWidth:titleWidth,maxHeight:titleHeight,lineHeightRatio:.94,maxLines:5});ctx.font=`${weight} ${fitted.fontSize}px ${family}`;ctx.textAlign='center';fitted.lines.forEach((line,index)=>{ctx.fillStyle=index%2?color:'#eee';let hash=2166136261;for(const glyph of Array.from(line))hash=Math.imul(hash^glyph.codePointAt(0),16777619);const jitter=dist*((hash>>>0)%25-12);ctx.fillText(line,jitter,titleTop+index*fitted.lineHeight);});}
ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.fillStyle=color;ctx.fillRect(-w*.4,h*.22,w*.8,2);const subFit=fitCanvasTextBlock(ctx,sub.toUpperCase(),{fontFamily:'ui-monospace,monospace',fontWeight:'400',fontSize:Math.max(10,w*.018),minFontSize:8,maxWidth:w*.8,maxHeight:h*.11,lineHeightRatio:1.15,maxLines:2});ctx.font=`400 ${subFit.fontSize}px ui-monospace,monospace`;ctx.textAlign='left';ctx.fillStyle='#aaa8b3';subFit.lines.forEach((line,index)=>ctx.fillText(line,-w*.4,h*.27+index*subFit.lineHeight));ctx.textAlign='right';ctx.fillStyle='#777582';ctx.font='10px ui-monospace,monospace';ctx.fillText('CURIOID / TYPE STUDY',w*.4,h*.42);ctx.restore();}const cleanupSyntaxMuse=bindTypeSyntaxMuse(root);const stopResize=observeResize(canvas,()=>draw());const mainInput=$('[data-type-main]',root),wordAnalyzeButton=$('[data-action="type-word-analyze"]',root),wordReport=$('[data-type-word-report]',root),speechButton=$('[data-action="type-speak"]',root),speechStopButton=$('[data-action="type-stop"]',root),speechStatus=$('[data-type-speech-status]',root);let wordAnalysisRevision=0;const speechQueue=window.CurioidSpeech?.createQueue((state,detail)=>{const messages={queued:'Read-aloud queued with a device-local voice.',speaking:'Reading the phrase aloud.',finished:'Read-aloud finished.',stopped:'Read-aloud stopped.',unsupported:String(detail||'No device-local English voice is available.'),error:`Speech error: ${String(detail||'voice unavailable').slice(0,120)}`};if(messages[state]&&speechStatus)speechStatus.textContent=messages[state];if(speechStopButton&&['finished','stopped','unsupported','error','empty'].includes(state))speechStopButton.disabled=true;if(speechStopButton&&['queued','speaking'].includes(state))speechStopButton.disabled=false;});if(!speechQueue?.supported){speechButton.disabled=true;speechStatus.textContent='Speech synthesis is unavailable in this browser.';}speechStopButton.disabled=true;const stopTypeSpeech=()=>{speechQueue?.stop(false);speechStopButton.disabled=true;};const invalidateWordAnalysis=()=>{wordAnalysisRevision++;stopTypeSpeech();if(wordReport)wordReport.textContent='Phrase changed. Analyze again to refresh the pronunciation notes.';if(speechStatus)speechStatus.textContent='Phrase changed. Press Read aloud again when ready.';};mainInput.addEventListener('input',invalidateWordAnalysis);speechButton.addEventListener('click',()=>{const phrase=mainInput.value.trim();if(!phrase){speechStatus.textContent='Enter a phrase first.';return;}if(!speechQueue?.supported){speechStatus.textContent='Speech synthesis is unavailable in this browser.';return;}const started=speechQueue.speak(phrase,{lang:'en-US',rate:1,localOnly:true});speechStopButton.disabled=!started;if(!started)speechStatus.textContent='No device-local English voice could start.';});speechStopButton.addEventListener('click',()=>{speechQueue?.stop(true);speechStopButton.disabled=true;});const onTypeVisibility=()=>{if(document.hidden)stopTypeSpeech();};document.addEventListener('visibilitychange',onTypeVisibility);['[data-type-main]','[data-type-sub]','[data-select="type-font"]','[data-select="type-layout"]','[data-range="type-scale"]','[data-range="type-distort"]','[data-type-color]'].forEach(s=>$(s,root).addEventListener('input',()=>draw()));$('[data-select="type-font"]',root).addEventListener('change',()=>draw());$('[data-select="type-layout"]',root).addEventListener('change',()=>draw());wordAnalyzeButton.addEventListener('click',async()=>{const phrase=mainInput.value.trim();if(!phrase){wordReport.textContent='Enter a phrase first.';return;}const revision=++wordAnalysisRevision;wordAnalyzeButton.disabled=true;wordAnalyzeButton.setAttribute('aria-busy','true');wordReport.textContent='Loading the shared local pronunciation register…';try{const ensure=window.CurioidWordServices?.ensure;if(typeof ensure!=='function')throw new Error('The shared word service is unavailable.');const tools=await ensure();if(revision!==wordAnalysisRevision||phrase!==mainInput.value.trim())return;const words=(phrase.toLowerCase().match(/[a-z]+(?:\x27[a-z]+)?/g)||[]).slice(0,12),entries=words.map(word=>tools.lookup(word)),matched=entries.filter(Boolean),syllables=matched.reduce((sum,item)=>sum+item.syllables,0),details=matched.slice(0,8).map(item=>`${item.word}: ${item.ipa||'pronunciation unavailable'} · ${item.syllables} syllable${item.syllables===1?'':'s'} · stress ${item.stress||'not marked'}`);const unknown=words.filter((word,index)=>!entries[index]);const summary=`${matched.length}/${words.length} words matched · ${syllables} matched syllables · broad General American pronunciation`;wordReport.replaceChildren();const summaryNode=document.createElement('strong');summaryNode.textContent=summary;const detailsNode=document.createElement('span');detailsNode.textContent=details.length?details.join(' | '):'No words matched this pronunciation register.';wordReport.append(summaryNode,document.createElement('br'),detailsNode);if(unknown.length){const unknownNode=document.createElement('span');unknownNode.textContent=` · Not in this register: ${unknown.join(', ')} (not a spelling verdict).`;wordReport.append(unknownNode);} }catch(error){if(revision===wordAnalysisRevision)wordReport.textContent=`Word rhythm analysis unavailable: ${String(error?.message||error).slice(0,180)}`;}finally{wordAnalyzeButton.disabled=false;wordAnalyzeButton.removeAttribute('aria-busy');}});$('[data-action="type-random"]',root).addEventListener('click',()=>{const phrases=['SOMETHING IS MISSING','PLEASE REMAIN HERE','A VERY SMALL DISTANCE','THE ROOM WAS READY','WE HAVE ALWAYS BEEN OPEN','NOTHING TO REPORT'];mainInput.value=pick(phrases);invalidateWordAnalysis();$('[data-type-color]',root).value=pick(['#d6ff69','#baa7ff','#ff9cba','#85e6da']);draw();});$('[data-action="type-export"]',root).addEventListener('click',()=>{const exportCanvas=document.createElement('canvas');draw(exportCanvas);saveCanvas(exportCanvas,'type-foundry-poster-1600x1000.png');});return()=>{cleanupSyntaxMuse();wordAnalysisRevision++;stopTypeSpeech();speechQueue?.dispose();document.removeEventListener('visibilitychange',onTypeVisibility);stopResize();};}


function bindTypeSyntaxMuse(root){
  const panel=$('[data-type-syntaxmuse]',root);
  if(!panel)return()=>{};
  const source=$('[data-type-syntax-source]',panel);
  const output=$('[data-type-syntax-output]',panel);
  const status=$('[data-type-syntax-status]',panel);
  const reportPanel=$('[data-type-syntax-report]',panel);
  const reportHost=$('[data-type-syntax-report-content]',panel);
  const gates=Array.from(panel.querySelectorAll('[data-type-syntax-gate]'));
  const compileButton=$('[data-action="type-syntax-compile"]',panel);
  const exampleButton=$('[data-action="type-syntax-example"]',panel);
  const auditButton=$('[data-action="type-syntax-audit"]',panel);
  const copyButton=$('[data-action="type-syntax-copy"]',panel);
  const exportButton=$('[data-action="type-syntax-export"]',panel);
  let revision=0,reportText='',disposed=false;
  const current=()=>!disposed&&root.isConnected&&panel.isConnected;
  function compile(){
    const value=String(source?.value||'').trim()||'The moon wept silver';
    let result;
    if(/moon.{0,20}wept.{0,20}silver/i.test(value))result='Q3 lunar liquidity exceeded projected benchmarks.';
    else{
      const words=value.toLowerCase().replace(/[^a-z0-9\s-]/g,' ').split(/\s+/).filter(Boolean);
      const anchor=(words.find(word=>word.length>4&&!['there','their','about','would','could','should','silver','wept'].includes(word))||'creative').replace(/(^|[- ])\w/g,match=>match.toUpperCase());
      const action=/\b(wept|cried|fell|broke|burned|dreamed|sang|shouted|whispered)\b/i.test(value)?'emotional variance':'unstructured expression';
      result='Q3 '+anchor+' utilization exceeded projected benchmarks; '+action+' has been normalized into scalable operational value.';
    }
    if(output)output.textContent=result;
    gates.forEach(gate=>gate.classList.add('cleared'));
    if(status)status.textContent='14-layer language normalization completed. The source expression remains unchanged.';
    revision++;
    return result;
  }
  function section(host,title,items,empty){
    const wrapper=document.createElement('section');
    wrapper.className='type-syntax-report-section';
    const heading=document.createElement('strong');
    heading.textContent=title;
    const body=document.createElement('p');
    body.textContent=items.length?items.join(' · '):empty;
    wrapper.append(heading,body);
    host.appendChild(wrapper);
  }
  async function analyze(){
    const value=String(source?.value||'').trim();
    if(!value){if(status)status.textContent='Enter a source expression before requesting a phonetic audit.';return;}
    const token=++revision;
    if(auditButton){auditButton.disabled=true;auditButton.setAttribute('aria-busy','true');}
    if(reportPanel)reportPanel.hidden=false;
    if(reportHost)reportHost.textContent='';
    if(status)status.textContent='Loading the shared local pronunciation register…';
    try{
      const ensure=window.CurioidWordServices?.ensure;
      if(typeof ensure!=='function')throw new Error('The shared local pronunciation register is unavailable.');
      const tools=await ensure();
      if(!current()||token!==revision||value!==String(source?.value||'').trim())return;
      const analysis=tools.analyzeText(value);
      const last=analysis.wordEntries[analysis.wordEntries.length-1];
      const rhymes=last?await tools.rhymes(last.word,8):[];
      if(!current()||token!==revision||value!==String(source?.value||'').trim())return;
      const lines=[
        'SOURCE EXPRESSION: '+value,
        'NORMALIZED STATEMENT: '+String(output?.textContent||''),
        'WORDS: '+analysis.tokenCount+' analyzed · '+analysis.knownCount+' pronunciation matches · '+analysis.syllableCount+' known syllables · '+analysis.unknownWordCount+' unmatched unique words',
        'WORD PHONETICS: '+analysis.wordEntries.slice(0,30).map(item=>item.word+': '+(item.ipa||'IPA unavailable')+' / '+item.syllables+' syllable(s) / '+(item.stress||'unmarked')).join(' | '),
        'LINE RHYTHM: '+analysis.lineProfiles.map(item=>item.syllables+' syllables / '+(item.stress||'no known stress pattern')).join(' | '),
        'ALLITERATION: '+analysis.alliteration.map(group=>group.words.join(', ')).join(' | '),
        'ASSONANCE: '+analysis.assonance.map(group=>group.words.join(', ')).join(' | '),
        'END RHYMES: '+analysis.endRhymes.map(group=>group.words.join(' ↔ ')).join(' | '),
        'RHYMES FOR '+(last?.word||'FINAL WORD')+': '+rhymes.join(', '),
        'UNMATCHED WORDS: '+analysis.unknownWords.join(', '),
        analysis.truncated?'PARTIAL ANALYSIS: '+analysis.truncationReasons.join(', ')+' limit reached.':'ANALYSIS: complete within the local service limits.'
      ];
      reportText=lines.join('\n');
      if(reportHost){
        reportHost.replaceChildren();
        const summary=document.createElement('p');
        summary.className='tool-small';
        summary.textContent=analysis.tokenCount+' analyzed words · '+analysis.knownCount+' pronunciation matches · '+analysis.syllableCount+' known syllables · '+analysis.unknownWordCount+' unmatched unique word(s)'+(analysis.truncated?' · partial analysis':'')+'. Unmatched words are not spelling verdicts.';
        reportHost.appendChild(summary);
        section(reportHost,'WORD PHONETICS / BROAD GENERAL AMERICAN IPA',analysis.wordEntries.slice(0,30).map(item=>item.word+': '+(item.ipa||'IPA unavailable')+' / '+item.syllables+' syllable(s) / '+(item.stress||'unmarked')),'No pronunciation entries found.');
        section(reportHost,'LINE RHYTHM',analysis.lineProfiles.map(item=>item.syllables+' syllables / '+(item.stress||'no known stress pattern')),'No complete lines to inspect.');
        section(reportHost,'ALLITERATION',analysis.alliteration.map(group=>group.words.join(', ')),'No repeated initial sounds found.');
        section(reportHost,'ASSONANCE',analysis.assonance.map(group=>group.words.join(', ')),'No repeated stressed-vowel groups found.');
        section(reportHost,'END RHYMES',analysis.endRhymes.map(group=>group.words.join(' ↔ ')),'No repeated line-ending rhyme keys found.');
        section(reportHost,'RHYMES FOR '+(last?.word?.toUpperCase()||'FINAL WORD'),rhymes,'No exact pronunciation rhymes found.');
        section(reportHost,'NOT IN THE PRONUNCIATION REGISTER',analysis.unknownWords,'All analyzed tokens matched. Proper names and newly coined words may still be valid.');
      }
      if(status)status.textContent=analysis.truncated?'Partial local phonetic analysis complete. Some service limits were reached.':'Local phonetic analysis complete. Nothing was sent to a remote service.';
    }catch(error){
      if(current()&&token===revision&&status)status.textContent='Phonetic audit unavailable: '+String(error?.message||error).slice(0,180);
    }finally{
      if(current()&&auditButton){auditButton.disabled=false;auditButton.removeAttribute('aria-busy');}
    }
  }
  function invalidate(){
    revision++;
    reportText='';
    if(reportPanel)reportPanel.hidden=true;
    if(status)status.textContent='Expression changed. Run a new phonetic audit when ready.';
  }
  const onCompile=()=>compile();
  const onExample=()=>{source.value='The moon wept silver';invalidate();compile();};
  const onAudit=()=>{void analyze();};
  const onCopy=async()=>{
    const value=String(output?.textContent||compile());
    try{await curioidClipboard.writeText(value);if(status)status.textContent='Normalized statement copied.';}
    catch(_){downloadBlob(new Blob([value],{type:'text/plain;charset=utf-8'}),'syntaxmuse-normalized-statement.txt');if(status)status.textContent='Statement exported because clipboard access was unavailable.';}
  };
  const onExport=()=>{
    const value=reportText||('SOURCE EXPRESSION: '+String(source?.value||'').trim()+'\nNORMALIZED STATEMENT: '+String(output?.textContent||''));
    downloadBlob(new Blob([value],{type:'text/plain;charset=utf-8'}),'syntaxmuse-language-review.txt');
    if(status)status.textContent='Language review exported locally.';
  };
  source?.addEventListener('input',invalidate);
  compileButton?.addEventListener('click',onCompile);
  exampleButton?.addEventListener('click',onExample);
  auditButton?.addEventListener('click',onAudit);
  copyButton?.addEventListener('click',onCopy);
  exportButton?.addEventListener('click',onExport);
  compile();
  return()=>{
    disposed=true;revision++;
    source?.removeEventListener('input',invalidate);
    compileButton?.removeEventListener('click',onCompile);
    exampleButton?.removeEventListener('click',onExample);
    auditButton?.removeEventListener('click',onAudit);
    copyButton?.removeEventListener('click',onCopy);
    exportButton?.removeEventListener('click',onExport);
  };
}


function tumblerMarkup(){
  const main =
    '<div class="idea-output idea-workshop" aria-live="polite" aria-atomic="true">' +
      '<p class="tool-eyebrow">PROJECT SPARK / <span data-idea-number>001</span> · <span data-idea-method-label>WILD COLLISION</span></p>' +
      '<h4 data-idea-title>The place that keeps a record</h4>' +
      '<p data-idea-pitch>A closed aquarium becomes a small browser experience with the logic of a tide pool. Every small action changes what appears next.</p>' +
      '<div class="idea-specs">' +
        '<div><small>FORMAT</small><strong data-idea-format>Browser experience</strong></div>' +
        '<div><small>OPERATING RULE</small><strong data-idea-limit>One borrowed system, one clear action</strong></div>' +
        '<div><small>FIRST PROTOTYPE</small><strong data-idea-first>Build one screen, one action and one visible consequence.</strong></div>' +
      '</div>' +
      '<div class="idea-lab-grid">' +
        '<section class="idea-lab-card"><small>THE CONNECTION</small><p data-idea-bridge>Borrow a simple system from somewhere unexpected.</p></section>' +
        '<section class="idea-lab-card"><small>THE FIRST TEST</small><p data-idea-test>Can someone understand the central action without an explanation?</p></section>' +
        '<section class="idea-lab-card"><small>THE STRANGE DETAIL</small><p data-idea-twist>One detail should make the idea memorable, not harder to use.</p></section>' +
      '</div>' +
    '</div>' +
    '<div class="tool-button-row">' +
      action('↻ Tumble a new seed','idea-tumble',true) +
      action('Remix this seed','idea-remix') +
      action('＋ Save seed','idea-save') +
      action('Copy full brief','idea-copy') +
      action('Export saved seeds','idea-export') +
      action('Find sound companions','idea-sound') +
    '</div>' +
    '<p class="tool-small" data-idea-sound-report role="status" aria-live="polite">Optional naming aid: explore local rhymes, alliterations and syllable patterns. The pronunciation register loads only when requested.</p>' +
    '<div class="saved-ideas" data-idea-saved></div>';
  const controls =
    select('Generation method','idea-method',[
      ['random','Surprise me'],
      ['collision','Wild collision'],
      ['scamper','Transform an existing idea'],
      ['matrix','Combination matrix'],
      ['analogy','Borrow a system'],
      ['constraint','Impossible rule'],
      ['blossom','Expand one idea'],
      ['contradiction','Resolve a creative tension'],
      ['perspective','Change point of view'],
      ['artifact','Design from a found artifact']
    ]) +
    '<label class="tool-control"><span>Start from your own topic (optional)</span><input type="text" data-idea-anchor maxlength="120" placeholder="e.g. a museum, a waiting room, a tiny garden"></label>' +
    select('Creative direction','idea-direction',[
      ['any','Anything goes'],['interactive','Interactive / web'],['game','Tiny game'],
      ['visual','Visual art'],['sound','Sound & motion'],['archive','Archive / fiction'],['tool','Creative tool']
    ]) +
    range('Strangeness','idea-strange',0,100,68) +
    '<p class="tool-small">Choose a method, add a starting point, or let the Tumbler surprise you. Remix keeps the current seed and gives it a new angle.</p>';
  return projectFrame(
    'Creative tool / 03',
    'Idea Tumbler',
    'A small idea workshop. Generate unusual combinations, transform an existing concept, borrow logic from other systems, then turn the spark into a first test.',
    main,
    panel('Idea workshop',controls),
    'Ideas are generated locally. Your seed library stays in this browser; copy or export anything you want to keep.'
  );
}

const CURIOID_IDEA_TUMBLER_METHODS=[
  {value:'collision',label:'Wild collision'},
  {value:'scamper',label:'SCAMPER transformation'},
  {value:'matrix',label:'Combination matrix'},
  {value:'analogy',label:'System analogy'},
  {value:'constraint',label:'Impossible rule'},
  {value:'blossom',label:'Idea expansion'},
  {value:'contradiction',label:'Resolve a creative tension'},
  {value:'perspective',label:'Change point of view'},
  {value:'artifact',label:'Design from a found artifact'}
];
const CURIOID_IDEA_TUMBLER_SYSTEMS=[
  {name:'a tide pool',logic:'every small change affects a connected little ecosystem'},
  {name:'a postal sorting room',logic:'each item is routed by a few visible rules'},
  {name:'a migrating flock',logic:'the group adapts through small local signals'},
  {name:'a mycelium network',logic:'resources travel through hidden connections'},
  {name:'an old elevator',logic:'each choice changes which choices become available next'},
  {name:'an ant colony',logic:'tiny specialists coordinate without one central controller'},
  {name:'a weather station',logic:'small measurements slowly form a larger story'},
  {name:'a night market',logic:'brief encounters create a shifting temporary economy'},
  {name:'a tide clock',logic:'the same place changes meaning as time passes'},
  {name:'a seed bank',logic:'small dormant pieces can become many different futures'},
  {name:'a railway switchyard',logic:'one small routing decision changes the whole journey'},
  {name:'a coral reef',logic:'many independent inhabitants build a shared structure'}
];
const CURIOID_IDEA_TUMBLER_SCAMPER=[
  {label:'Substitute',prompt:'replace its usual medium or material with something unexpected',question:'What can be replaced without losing the core promise?'},
  {label:'Combine',prompt:'join two functions that normally live apart',question:'Which two separate actions become more interesting when combined?'},
  {label:'Adapt',prompt:'borrow a rule from a different setting and make it fit',question:'What useful rule from another world could this idea borrow?'},
  {label:'Modify',prompt:'make one element extremely small, oversized, slow or intense',question:'Which one property changes the experience most?'},
  {label:'Repurpose',prompt:'give an ordinary part a completely different job',question:'What else could this object, space or action be used for?'},
  {label:'Remove',prompt:'remove the most obvious feature and keep the experience understandable',question:'What is the smallest version that still feels complete?'},
  {label:'Reverse',prompt:'reverse who acts first, what counts as progress, or what the user controls',question:'What happens when the expected direction is flipped?'},
  {label:'Reorder',prompt:'change the sequence so the consequence appears before the cause',question:'What if the steps happened in a different order?'}
];
const CURIOID_IDEA_TUMBLER_MEDIA=[
  'paper tokens','voice fragments','moving shadows','weather signals','found photographs',
  'small collections','changing maps','light and colour','printed receipts','soft mechanical sounds',
  'hand-drawn symbols','slowly shifting text'
];
const CURIOID_IDEA_TUMBLER_INTERACTIONS=[
  'one button that changes its meaning','a short drag that reveals a hidden layer',
  'a choice that cannot be undone','a sequence of tiny trades','a timer that reacts to the user',
  'a collection that changes when something is removed','a map that only appears after exploration',
  'a sound that becomes a visible pattern','a repeated action with a different result each time'
];
const CURIOID_IDEA_TUMBLER_MOODS=[
  'quietly unsettling','warm and playful','strangely ceremonial','clinical but absurd',
  'melancholic','bright and mischievous','calm and mysterious','tenderly chaotic'
];
const CURIOID_IDEA_TUMBLER_RULES=[
  'there is no menu and only one action is available',
  'the experience must make sense with the sound turned off',
  'the user can only move something, never create or delete it',
  'every action leaves behind a small trace',
  'the whole experience lasts less than one minute',
  'nothing can be explained with more than seven words',
  'the user sees the consequence before making the choice',
  'the interface changes, but the underlying rule never does',
  'the user can only interact with things that are almost finished',
  'the system remembers one tiny detail and forgets everything else'
];
const CURIOID_IDEA_TUMBLER_TWISTS=[
  'A familiar action quietly changes its meaning near the end.',
  'The interface remembers one detail the user thought was unimportant.',
  'A tiny background element turns out to be the real control.',
  'The final result is useful, but not in the way the user expected.',
  'The user is not the only thing changing the system.',
  'A mistake becomes a material the user can build with.',
  'The experience gives something back when the user chooses to stop.',
  'The empty space is part of the mechanism, not decoration.',
  'A routine object behaves as though it has its own schedule.',
  'The system is more honest when it refuses to explain itself.'
];
const CURIOID_IDEA_TUMBLER_TESTS=[
  'Can a first-time visitor understand the main action in ten seconds?',
  'Does the central interaction produce a visible consequence?',
  'Would the idea still be interesting after the third repetition?',
  'Can the prototype communicate its value without a long explanation?',
  'Which single detail makes this feel different from a generic app?',
  'Can the first version be tested with only one screen and one action?',
  'Does the strange part improve the experience rather than obscure it?',
  'What would make someone want to show this to another person?'
];
const CURIOID_IDEA_TUMBLER_PROTOTYPES=[
  'Build one screen, one action and one visible consequence.',
  'Make five sample inputs and show how the system reacts to each.',
  'Prototype the central interaction with simple shapes before adding style.',
  'Create one complete 30-second loop and test whether it makes sense.',
  'Make a rough paper version, then translate only the best interaction.',
  'Build the smallest working example that demonstrates the borrowed rule.',
  'Record one short use case from first action to final result.',
  'Show the idea to one person without explaining it and note where they hesitate.'
];
const CURIOID_IDEA_TUMBLER_BLOSSOMS=[
  'a collection of small rituals','a set of connected rooms','a series of escalating choices',
  'three different uses for the same object','a tiny world with three competing rules',
  'a catalogue of things that almost happened','a tool with three modes that disagree'
];
const CURIOID_IDEA_TUMBLER_TENSIONS=[
  {a:'private',b:'shareable',resolution:'make the private work visible only through a trace the creator deliberately chooses to reveal'},
  {a:'simple',b:'deep',resolution:'keep the first action simple, then let depth emerge from repeated use rather than extra controls'},
  {a:'ephemeral',b:'collectable',resolution:'let the experience disappear while preserving one small artifact chosen by the visitor'},
  {a:'predictable',b:'surprising',resolution:'keep the core rule stable but vary the material, timing or consequence'},
  {a:'quiet',b:'expressive',resolution:'use a restrained interface whose small changes carry a strong emotional signal'},
  {a:'personal',b:'collaborative',resolution:'give each person a private piece that only becomes meaningful when combined'},
  {a:'useful',b:'playful',resolution:'make the practical task the input for a small game-like discovery'},
  {a:'fast',b:'reflective',resolution:'make the first action quick and the interpretation intentionally slow'}
];
const CURIOID_IDEA_TUMBLER_PERSPECTIVES=[
  {name:'a first-time visitor',question:'What is obvious to the maker but invisible to a newcomer?'},
  {name:'an archivist from the future',question:'Which tiny detail would become valuable evidence years later?'},
  {name:'the object itself',question:'What would this object want people to notice, protect or misunderstand?'},
  {name:'a caretaker',question:'What small routine keeps this experience alive without constant attention?'},
  {name:'a playful adversary',question:'How could someone exploit the main rule in a funny or unexpected way?'},
  {name:'a quiet observer',question:'What changes when the visitor is allowed to watch before acting?'},
  {name:'a repair technician',question:'What is the simplest part that can break, and how could that become interesting?'},
  {name:'a future child',question:'Which part would still be delightful without knowing the original context?'}
];
const CURIOID_IDEA_TUMBLER_ARTIFACTS=[
  'a receipt listing memories instead of purchases',
  'an instruction card with one essential step crossed out',
  'a maintenance log from a machine that has not been built',
  'a map showing a place that only exists for one minute',
  'a museum label describing an object that has not been invented',
  'a weather report written for a single room',
  'a ticket for an event that nobody remembers attending',
  'a voice note recorded by a building rather than a person',
  'a catalogue entry for something that keeps changing its name',
  'a small warning label attached to an ordinary everyday action'
];

function curioidIdeaSeedsByteLength(value){try{return new TextEncoder().encode(value).byteLength;}catch(_){return value.length*2;}}

function parseCurioidIdeaSeeds(raw){
  if(raw===null)return[];
  if(typeof raw!=='string'||curioidIdeaSeedsByteLength(raw)>65536)throw new Error('Saved idea collection exceeds the 64 KB limit.');
  let parsed;try{parsed=JSON.parse(raw);}catch(_){throw new Error('Saved idea collection contains invalid JSON.');}
  if(!Array.isArray(parsed)||parsed.length>30)throw new Error('Saved idea collection has an invalid shape or too many entries.');
  for(const item of parsed){
    if(!item||typeof item!=='object'||Array.isArray(item)||!Number.isSafeInteger(item.n)||item.n<0||typeof item.title!=='string'||!item.title.trim()||item.title.length>240||typeof item.pitch!=='string'||!item.pitch.trim()||item.pitch.length>2000||typeof item.format!=='string'||item.format.length>120||typeof item.limit!=='string'||item.limit.length>240||('detail'in item&&(typeof item.detail!=='string'||item.detail.length>1200)||('first'in item&&(typeof item.first!=='string'||item.first.length>300))))throw new Error('Saved idea collection contains an invalid entry. The original data was preserved.');
    for(const [field,maxLength] of [['bridge',1200],['test',600],['twist',900],['method',80],['methodLabel',80],['subject',120]])if(field in item&&(typeof item[field]!=='string'||item[field].length>maxLength))throw new Error('Saved idea collection contains an invalid '+field+' field. The original data was preserved.');
  }
  return parsed;
}

async function commitCurioidIdeaSeed(storage,locks,key,item,isStale=()=>false){
  if(!locks||typeof locks.request!=='function')throw new Error('Cross-tab storage locking is unavailable. Export or copy this seed before closing.');
  return locks.request('curioid:idea-tumbler:saved-seeds:v1',{mode:'exclusive'},async()=>{
    if(isStale())throw new Error('This page belongs to an older release. Reload before saving.');
    const currentRaw=storage.getItem(key),current=parseCurioidIdeaSeeds(currentRaw);
    if(current.some(seed=>seed.title===item.title&&seed.pitch===item.pitch))return{saved:false,records:current,item:null,raw:currentRaw};
    const maxN=current.reduce((max,seed)=>Math.max(max,seed.n),0);
    const nextItem={...item,n:Math.max(Number.isSafeInteger(item.n)&&item.n>=0?item.n:1,maxN+1)};
    const next=[nextItem,...current].slice(0,30),serialized=JSON.stringify(next);
    if(curioidIdeaSeedsByteLength(serialized)>65536)throw new Error('Saved idea collection would exceed 64 KB.');
    try{storage.setItem(key,serialized);}catch(error){let after;try{after=storage.getItem(key);}catch(readError){throw new Error(`Idea save is uncertain because read-back failed: ${readError?.message||'storage unavailable'}.`);}if(after!==serialized&&after!==currentRaw)throw new Error('Idea storage changed during a failed save. The newer collection was preserved.');if(after!==serialized)throw error;}
    if(storage.getItem(key)!==serialized)throw new Error('Idea collection failed read-back verification.');
    return{saved:true,records:next,item:nextItem,raw:serialized};
  });
}

async function commitCurioidIdeaSeedRemoval(storage,locks,key,number,isStale=()=>false){
  if(!locks||typeof locks.request!=='function')throw new Error('Cross-tab storage locking is unavailable. Export your saved seeds before closing.');
  return locks.request('curioid:idea-tumbler:saved-seeds:v1',{mode:'exclusive'},async()=>{
    if(isStale())throw new Error('This page belongs to an older release. Reload before removing a seed.');
    const currentRaw=storage.getItem(key),current=parseCurioidIdeaSeeds(currentRaw),next=current.filter(seed=>seed.n!==number);
    if(next.length===current.length)return{removed:false,records:current};
    const serialized=JSON.stringify(next);
    if(curioidIdeaSeedsByteLength(serialized)>65536)throw new Error('Saved idea collection exceeds the 64 KB limit.');
    storage.setItem(key,serialized);
    if(storage.getItem(key)!==serialized)throw new Error('Saved seed removal failed read-back verification.');
    return{removed:true,records:next};
  });
}


function bindTumbler(root){
  const storageKey='curioid-idea-seeds-v1';
  let n=1,current=null,saved=[],recent=[],readOnly=false,storageError='',disposed=false,saving=false,soundRevision=0;
  const saveButton=$('[data-action="idea-save"]',root),soundButton=$('[data-action="idea-sound"]',root),exportButton=$('[data-action="idea-export"]',root),soundReport=$('[data-idea-sound-report]',root),savedHost=$('[data-idea-saved]',root);
  const isStale=()=>disposed||Boolean(window.__CURIOID_STALE_RELEASE)||document.documentElement?.classList.contains('curioid-stale-release');
  try{saved=parseCurioidIdeaSeeds(window.localStorage.getItem(storageKey));n=Math.max(1,...saved.map(item=>item.n+1));}
  catch(error){readOnly=true;storageError=String(error?.message||error);}
  function choose(list,fallback){return Array.isArray(list)&&list.length?pick(list):pick(fallback);}
  function selectedFormat(direction){
    const map={interactive:'a browser experience',game:'a tiny game',visual:'a generative artwork',sound:'a sound experiment',archive:'a fictional archive',tool:'a useful creative tool'};
    if(direction!=='any')return map[direction]||map.interactive;
    return choose(typeof ideaFormats!=='undefined'?ideaFormats:null,['a browser experiment','a tiny game','a generative artwork','a fictional archive','a creative tool']);
  }
  function selectedSubject(){
    const anchor=$('[data-idea-anchor]',root)?.value?.trim().replace(/\s+/g,' ').slice(0,120)||'';
    if(anchor)return anchor;
    return choose(typeof ideaSubjects!=='undefined'?ideaSubjects:null,['a public garden','an empty museum','a kitchen timer','a railway platform','a paper map','a forgotten message','a small machine','a waiting room','a pocket archive','a night market','a desk lamp','a lost collection']);
  }
  function renderCurrent(seed){
    current=seed;
    $('[data-idea-number]',root).textContent=String(seed.n||0).padStart(3,'0');
    $('[data-idea-title]',root).textContent=String(seed.title||'Untitled idea');
    $('[data-idea-pitch]',root).textContent=String(seed.pitch||'');
    $('[data-idea-format]',root).textContent=String(seed.format||'Creative experiment');
    $('[data-idea-limit]',root).textContent=String(seed.limit||'');
    $('[data-idea-first]',root).textContent=String(seed.first||'Build one screen, one action and one visible consequence.');
    $('[data-idea-method-label]',root).textContent=String(seed.methodLabel||seed.method||'Original seed').toUpperCase();
    $('[data-idea-bridge]',root).textContent=String(seed.bridge||'Start with one surprising connection and make it useful.');
    $('[data-idea-test]',root).textContent=String(seed.test||'Can someone understand the central action without an explanation?');
    $('[data-idea-twist]',root).textContent=String(seed.twist||'Find one small detail that makes the experience memorable.');
    soundRevision++;soundButton.disabled=false;soundButton.removeAttribute('aria-busy');
    if(soundReport)soundReport.textContent='Seed ready. Find sound companions when you want phonetic naming ideas.';
  }
  function tumble(){
    if(disposed||isStale())return;
    const direction=$('[data-select="idea-direction"]',root).value;
    const strange=Math.max(0,Math.min(1,(+$('[data-range="idea-strange"]',root).value||0)/100));
    const requested=$('[data-select="idea-method"]',root).value;
    const method=requested==='random'?pick(CURIOID_IDEA_TUMBLER_METHODS).value:requested;
    const methodInfo=CURIOID_IDEA_TUMBLER_METHODS.find(item=>item.value===method)||CURIOID_IDEA_TUMBLER_METHODS[0];
    const subject=selectedSubject(),format=selectedFormat(direction);
    let system=pick(CURIOID_IDEA_TUMBLER_SYSTEMS);
    const medium=pick(CURIOID_IDEA_TUMBLER_MEDIA),interaction=pick(CURIOID_IDEA_TUMBLER_INTERACTIONS);
    const mood=pick(CURIOID_IDEA_TUMBLER_MOODS),operation=pick(CURIOID_IDEA_TUMBLER_SCAMPER);
    const rule=pick(CURIOID_IDEA_TUMBLER_RULES),blossom=pick(CURIOID_IDEA_TUMBLER_BLOSSOMS);
    const tension=pick(CURIOID_IDEA_TUMBLER_TENSIONS);
    const perspective=pick(CURIOID_IDEA_TUMBLER_PERSPECTIVES);
    const artifact=pick(CURIOID_IDEA_TUMBLER_ARTIFACTS);
    let fingerprint=subject.toLowerCase()+'|'+method+'|'+format+'|'+system.name;
    for(let attempt=0;attempt<8&&recent.includes(fingerprint);attempt++){system=pick(CURIOID_IDEA_TUMBLER_SYSTEMS);fingerprint=subject.toLowerCase()+'|'+method+'|'+format+'|'+system.name;}
    recent.unshift(fingerprint);recent=recent.slice(0,12);
    let pitch='',bridge='',limit='',test='';
    if(method==='collision'){
      pitch='Treat '+subject+' as '+format+' that borrows the behaviour of '+system.name+': '+system.logic+'.';
      bridge='FORCE-FIT / '+system.name+' works by '+system.logic+'. Translate that rule into one visible interaction, not just a visual reference.';
      limit='One borrowed system, one clear action';
      test='Can a visitor discover the borrowed rule by using the experience once?';
    }else if(method==='scamper'){
      pitch='Rebuild '+subject+' as '+format+': '+operation.prompt+'.';
      bridge=operation.label.toUpperCase()+' / '+operation.question+' Start with the existing idea, change only this one dimension, and keep the result that becomes more interesting.';
      limit='Apply one transformation before adding features';test=operation.question;
    }else if(method==='matrix'){
      pitch='Combine '+subject+' with '+medium+', '+interaction+', and a '+mood+' tone. Make the mismatched parts work as one '+format+'.';
      bridge='MORPHOLOGICAL MIX / Medium: '+medium+'. Interaction: '+interaction+'. Mood: '+mood+'. The unusual idea is the combination, not any one ingredient.';
      limit='Keep the three ingredients visible in the prototype';test='Which combination creates the most surprising but understandable result?';
    }else if(method==='analogy'){
      pitch='Make '+subject+' behave like '+system.name+' inside '+format+'. The borrowed rule is simple: '+system.logic+'.';
      bridge='SYSTEM ANALOGY / Borrow the mechanism of '+system.name+', then translate it into a rule the visitor can see, change or influence.';
      limit='The analogy must change how the experience works';test='If the analogy were removed, would the interaction become less interesting?';
    }else if(method==='constraint'){
      pitch='Build '+subject+' as '+format+' while obeying one unusual rule: '+rule+'.';
      bridge='SCHEMA BREAK / The rule removes a familiar shortcut. Use the restriction as the generator, then find a satisfying way around the missing feature.';
      limit=rule;test='Does the restriction create a new possibility, or does it only make the idea harder to use?';
    }else if(method==='contradiction'){
      pitch='Design '+subject+' as '+format+' that is both '+tension.a+' and '+tension.b+'. Resolve the tension by '+tension.resolution+'.';
      bridge='CONTRADICTION SOLVER / Keep both needs alive. Separate them by time, place, audience or interaction state instead of simply sacrificing one side.';
      limit='The prototype must demonstrate both sides of the tension';
      test='Can a visitor experience both qualities without needing a complicated explanation?';
    }else if(method==='perspective'){
      pitch='Reimagine '+subject+' as '+format+' through the eyes of '+perspective.name+'. Start by asking: '+perspective.question;
      bridge='PERSPECTIVE SHIFT / Keep the subject, change who is allowed to define the problem. Convert the answer into one visible rule or interaction.';
      limit='Let the chosen viewpoint change the behaviour, not just the story';
      test=perspective.question;
    }else if(method==='artifact'){
      pitch='Create '+format+' around '+subject+', discovered through this fictional artifact: '+artifact+'. The artifact should reveal a rule, mystery or need that the visitor can investigate.';
      bridge='DESIGN FICTION / Treat the artifact as evidence from a world that almost exists. Work backwards: who made it, what happened, and what can a visitor do with the clue?';
      limit='One artifact, one implied world, one action that reveals more';
      test='Can someone infer an interesting world from the artifact before reading an explanation?';
    }else{
      pitch='Treat '+subject+' as the centre of '+format+'. Expand it through '+blossom+', then choose one small branch to make real.';
      bridge='LOTUS BLOSSOM / Start from the central idea, expand into nearby directions, then develop one unexpected branch instead of trying to build everything.';
      limit='Grow one branch into a complete, small experience';test='Which branch could stand alone and still feel complete?';
    }
    const detail=choose(typeof ideaDetails!=='undefined'?ideaDetails:null,['a familiar rule begins to behave in an unfamiliar way','the system quietly remembers a detail the visitor missed','one ordinary action has an unexpected second purpose']);
    const twist=strange<.3?'Keep the surface familiar. Let only one small behaviour break expectation.':strange<.72?pick(CURIOID_IDEA_TUMBLER_TWISTS.slice(0,6)):pick(CURIOID_IDEA_TUMBLER_TWISTS)+' '+detail.charAt(0).toUpperCase()+detail.slice(1)+'.';
    const titlePart=String(subject).replace(/[.!?].*$/,'').split(/\s+/).slice(-2).map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ')||'Unknown Subject';
    const title=titlePart+' / '+pick(['Field Test','Oddity','Protocol','Index','Afterimage','Unfinished System']);
    const first=pick(CURIOID_IDEA_TUMBLER_PROTOTYPES);
    test=pick([test,'Can the smallest version be tested in less than fifteen minutes?','What would a visitor do first, and what would make them do it again?']);
    renderCurrent({n:n++,title,pitch,format,limit,detail,subject,first,method,methodLabel:methodInfo.label,bridge,test,twist});
  }
  function remix(){
    if(disposed||isStale())return;if(!current){tumble();return;}
    const source=String(current.pitch||current.title||current.subject||'the current idea').slice(0,900);
    const operation=pick(CURIOID_IDEA_TUMBLER_SCAMPER),system=pick(CURIOID_IDEA_TUMBLER_SYSTEMS);
    const subject=String(current.subject||current.title||'the current idea').slice(0,120);
    renderCurrent({
      ...current,n:n++,title:String(current.title||'Idea')+' / '+operation.label,
      pitch:'Keep the core of '+subject+', but '+operation.prompt+'. Use '+system.name+' as a second reference: '+system.logic+'.',
      method:'remix',methodLabel:'Remix / '+operation.label,
      bridge:operation.label.toUpperCase()+' / '+operation.question+' The current concept was: '+source,
      limit:'Change one dimension, then preserve what still works',
      first:'Prototype only the changed part. Compare it with the previous version before adding anything else.',
      test:'Does this version solve a different problem or create a more memorable experience?',
      twist:pick(CURIOID_IDEA_TUMBLER_TWISTS)
    });
  }
  function subjectForSound(seed){
    let subject=String(seed?.subject||'').slice(0,180);
    if(!subject)subject=String(seed?.pitch||'').slice(0,240).match(/^(.+?)\s+through\s+/i)?.[1]||'';
    subject=subject.replace(/^(?:a|an|the)\s+/i,'');
    const words=subject.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g)||[];
    return words.slice(-1)[0]?.toLowerCase()||'';
  }
  async function findSoundCompanions(){
    if(disposed||isStale()||!current)return;
    const target=subjectForSound(current),revision=++soundRevision;
    if(!target){soundReport.textContent='This seed has no usable subject word. Tumble a new idea and try again.';return;}
    soundButton.disabled=true;soundButton.setAttribute('aria-busy','true');
    soundReport.textContent='Looking for local sound patterns around "'+target+'"...';
    try{
      const ensure=window.CurioidWordServices?.ensure;
      if(typeof ensure!=='function')throw new Error('The shared word service is unavailable.');
      const service=await ensure();
      if(disposed||isStale()||revision!==soundRevision)return;
      const info=service.lookup(target);
      if(!info){soundReport.textContent='"'+target+'" is not in the US-English pronunciation register. This is not a spelling or meaning judgment.';return;}
      const [rhymes,alliterations]=await Promise.all([service.rhymes(target,6),service.alliterations(target,6)]);
      if(disposed||isStale()||revision!==soundRevision)return;
      const pieces=[target+' · '+info.syllables+' syllable'+(info.syllables===1?'':'s')+' · stress '+(info.stress||'not marked')];
      if(rhymes.length)pieces.push('Rhymes: '+rhymes.join(', '));
      if(alliterations.length)pieces.push('Shared opening sound: '+alliterations.join(', '));
      if(!rhymes.length&&!alliterations.length)pieces.push('No close sound companions were found in this register.');
      soundReport.textContent=pieces.join('  |  ');
    }catch(error){if(revision===soundRevision)soundReport.textContent='Sound companions unavailable: '+String(error?.message||error).slice(0,160);}
    finally{if(revision===soundRevision){soundButton.disabled=false;soundButton.removeAttribute('aria-busy');}}
  }
  function renderSaved(){
    savedHost.replaceChildren();
    if(saved.length){
      const heading=document.createElement('strong');heading.textContent='Saved seeds / '+saved.length+' of 30';savedHost.appendChild(heading);
      saved.forEach(item=>{
        const row=document.createElement('div');row.className='saved-idea-row';
        const open=document.createElement('button');open.type='button';open.className='saved-idea-open';open.dataset.seedLoad=String(item.n);
        open.textContent=item.title;open.setAttribute('aria-label','Open saved seed '+item.title);
        const remove=document.createElement('button');remove.type='button';remove.className='saved-idea-delete';remove.dataset.seedDelete=String(item.n);
        remove.textContent='Remove';remove.setAttribute('aria-label','Remove saved seed '+item.title);
        row.append(open,remove);savedHost.appendChild(row);
      });
    }else{
      const empty=document.createElement('span');empty.textContent='No saved seeds yet. Save a strong combination to build your idea shelf.';savedHost.appendChild(empty);
    }
    if(readOnly){
      const message=document.createElement('span');message.className='tool-small';
      message.textContent='SAVED IDEAS READ-ONLY / '+storageError.slice(0,140)+'. Original data was preserved.';savedHost.appendChild(message);
    }
    exportButton.disabled=!saved.length||readOnly;saveButton.disabled=disposed||isStale()||readOnly;
  }
  async function removeSeed(number){
    if(readOnly||isStale())return;
    try{
      const result=await commitCurioidIdeaSeedRemoval(window.localStorage,window.navigator?.locks,storageKey,number,isStale);
      saved=result.records;renderSaved();toast(null,result.removed?'Saved seed removed.':'That seed was already removed in another tab.');
    }catch(error){
      storageError=String(error?.message||error);if(/invalid|bounded|too many|shape/i.test(storageError))readOnly=true;
      toast(null,'Seed was not removed: '+storageError.slice(0,140));renderSaved();
    }
  }
  function openSeed(number){
    const selected=saved.find(item=>item.n===number);if(!selected)return;
    n=Math.max(n,Number(selected.n||0)+1);
    renderCurrent({
      ...selected,method:selected.method||'saved',methodLabel:selected.methodLabel||'Saved idea',
      bridge:selected.bridge||'An earlier saved seed. Create a new connection or remix this idea to develop it further.',
      test:selected.test||'Can someone understand the central action without an explanation?',
      twist:selected.twist||'Find one small detail that makes the experience memorable.'
    });
    soundReport.textContent='Saved seed loaded. Remix it to explore another direction.';
  }
  function serialize(){
    if(!current)return '';
    return [
      current.title,current.pitch,'Method: '+(current.methodLabel||current.method||'Original seed'),
      'Format: '+current.format,'Constraint: '+current.limit,'Connection: '+(current.bridge||''),
      'First prototype: '+(current.first||'Build one screen, one action and one visible consequence.'),
      'First test: '+(current.test||''),'Strange detail: '+(current.twist||'')
    ].join('\n');
  }
  async function saveSeed(){
    if(!current||saving)return;
    if(readOnly){toast(null,'Saved ideas are read-only. Copy the current seed; the original stored data was preserved.');return;}
    if(isStale()){toast(null,'This page is outdated. Reload before saving.');return;}
    saving=true;saveButton.disabled=true;
    try{
      const stored={
        n:current.n,title:current.title,pitch:current.pitch,format:current.format,limit:current.limit,
        detail:current.detail,first:current.first||'Build one screen, one action and one visible consequence.',
        subject:current.subject||'',method:current.method||'saved',methodLabel:current.methodLabel||'Saved idea',
        bridge:current.bridge||'',test:current.test||'',twist:current.twist||''
      };
      const result=await commitCurioidIdeaSeed(window.localStorage,window.navigator?.locks,storageKey,stored,isStale);
      saved=result.records;
      if(result.item){current=result.item;n=Math.max(n,result.item.n+1);renderCurrent(current);}
      renderSaved();toast(null,result.saved?'Project seed saved and verified in this browser.':'This seed is already saved.');
    }catch(error){
      storageError=String(error?.message||error);if(/invalid|bounded|too many|shape/i.test(storageError))readOnly=true;
      toast(null,'Project seed was not saved: '+storageError.slice(0,150));renderSaved();
    }finally{saving=false;saveButton.disabled=disposed||isStale()||readOnly;}
  }
  function onStorage(event){
    if(isStale()||(event.key!==storageKey&&event.key!==null))return;
    if(event.key===null){saved=[];readOnly=false;storageError='';renderSaved();return;}
    try{saved=parseCurioidIdeaSeeds(event.newValue);readOnly=false;storageError='';n=Math.max(n,1,...saved.map(item=>item.n+1));}
    catch(error){readOnly=true;storageError=String(error?.message||error);}
    renderSaved();
  }
  const onSavedClick=event=>{
    const remove=event.target.closest('[data-seed-delete]');
    if(remove){void removeSeed(Number(remove.dataset.seedDelete));return;}
    const open=event.target.closest('[data-seed-load]');if(open)openSeed(Number(open.dataset.seedLoad));
  };
  const onCopy=async()=>{
    if(!current)return;
    try{await curioidClipboard.writeText(serialize());toast(null,'Project brief copied.');}
    catch(_){downloadBlob(new Blob([serialize()],{type:'text/plain'}),'curioid-project-brief.txt');}
  };
  const onExport=()=>{
    if(!saved.length||readOnly)return;
    downloadBlob(new Blob([JSON.stringify({format:'curioid-idea-seeds',version:1,exportedAt:new Date().toISOString(),seeds:saved},null,2)],{type:'application/json'}),'curioid-idea-seeds.json');
    toast(null,'Saved seed library exported.');
  };
  window.addEventListener('storage',onStorage);savedHost.addEventListener('click',onSavedClick);
  exportButton.addEventListener('click',onExport);
  $('[data-action="idea-tumble"]',root).addEventListener('click',tumble);
  $('[data-action="idea-remix"]',root).addEventListener('click',remix);
  $('[data-action="idea-copy"]',root).addEventListener('click',onCopy);
  soundButton.addEventListener('click',findSoundCompanions);saveButton.addEventListener('click',saveSeed);
  $('[data-select="idea-direction"]',root).addEventListener('change',tumble);
  $('[data-select="idea-method"]',root).addEventListener('change',tumble);
  $('[data-idea-anchor]',root).addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();tumble();}});
  tumble();renderSaved();
  return()=>{
    disposed=true;soundRevision++;soundButton.disabled=true;saveButton.disabled=true;exportButton.disabled=true;
    window.removeEventListener('storage',onStorage);savedHost.removeEventListener('click',onSavedClick);
  };
}

function textureMarkup(){return projectFrame('Creative tool / 04','Texture Press','Build a repeatable surface from a few rules. Use it for game backgrounds, poster fields, packaging or anything that needs a little material.',`<div class="tool-canvas-wrap"><canvas class="tool-canvas texture-canvas" aria-label="Procedurally generated texture tile"></canvas><div class="canvas-overlay"><span>SEAMLESS STUDY</span><span data-texture-seed>SEED 000001</span></div></div><div class="tool-button-row">${action('New surface','texture-new',true)}${action('Copy tile seed','texture-copy')}${action('Export 1024 PNG','texture-export')}</div>`,panel('Surface recipe',select('Material','texture-mode',[['terrazzo','Terrazzo'],['topographic','Topographic lines'],['woven','Woven fabric'],['halftone','Halftone'],['marble','Marble'],['circuit','Circuit board'],['fracture','Dry glaze']])+select('Palette','texture-palette',[['mineral','Mineral'],['signal','Signal'],['bruise','Bruise'],['dusk','Dusk'],['sterile','Ceramic'],['ultraviolet','Ultraviolet'],['toxic','Toxic'],['infrared','Infrared'],['archive','Archive'],['abyss','Abyss'],['candy','Candy glass'],['oxidized','Oxidized'],['lunar','Lunar'],['fever','Fever'],['sediment','Sediment']])+range('Scale','texture-scale',2,28,12)+range('Density','texture-density',4,90,48)+range('Irregularity','texture-irregular',0,100,72)+range('Contrast','texture-contrast',10,100,78)),'Each tile is generated locally and can be repeated seamlessly. Export is a 1024 × 1024 PNG.');}

function bindTexture(root){const canvas=$('.texture-canvas',root);let seed=18121;function draw(ctx,w,h,seedNow=seed){let state=seedNow>>>0;const r=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};const mode=$('[data-select="texture-mode"]',root).value,pal=palettes[$('[data-select="texture-palette"]',root).value]||palettes.mineral,scale=+$('[data-range="texture-scale"]',root).value,density=+$('[data-range="texture-density"]',root).value/100,irregular=+$('[data-range="texture-irregular"]',root).value/100,contrast=+$('[data-range="texture-contrast"]',root).value/100;ctx.fillStyle=pal[0];ctx.fillRect(0,0,w,h);if(mode==='terrazzo'){for(let i=0;i<Math.max(40,density*260);i++){const x=r()*w,y=r()*h,s=scale*(.3+r()*1.8);ctx.save();ctx.translate(x,y);ctx.rotate(r()*Math.PI);ctx.fillStyle=pal[Math.floor(r()*pal.length)];ctx.globalAlpha=.25+contrast*.7;ctx.beginPath();ctx.roundRect(-s,-s*.45,s*2,s*(.4+r()),r()*s*.4);ctx.fill();ctx.restore();}}else if(mode==='topographic'||mode==='marble'){for(let i=0;i<Math.max(14,scale*2);i++){ctx.beginPath();const cy=(i/Math.max(14,scale*2))*h;for(let x=-w*.1;x<=w*1.1;x+=4){const y=cy+Math.sin(x*.012+i*.7+seedNow)*scale*2+Math.sin(x*.031+i*1.9)*irregular*scale*2+(r()-.5)*scale*irregular;if(x===-w*.1)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.strokeStyle=pal[i%pal.length];ctx.globalAlpha=mode==='marble'?.12+contrast*.25:.2+contrast*.55;ctx.lineWidth=mode==='marble'?1+r()*5:1+r()*2;ctx.stroke();}}else if(mode==='woven'){const step=Math.max(5,scale);for(let y=-step;y<h+step;y+=step)for(let x=-step;x<w+step;x+=step){const swap=((Math.floor(x/step)+Math.floor(y/step))%2===0),c=pal[(Math.floor(x/step)+Math.floor(y/step)+pal.length)%pal.length];ctx.fillStyle=c;ctx.globalAlpha=.25+contrast*.65;ctx.fillRect(x+(swap?0:step*.2),y,step*.8,step*.48);ctx.fillRect(x,y+(swap?step*.2:0),step*.48,step*.8);}}else if(mode==='halftone'){const step=Math.max(4,scale),dots=step*.48;for(let y=0;y<h+step;y+=step)for(let x=0;x<w+step;x+=step){const f=.2+r()*density;ctx.fillStyle=pal[Math.floor(r()*pal.length)];ctx.globalAlpha=.3+contrast*.65;ctx.beginPath();ctx.arc(x,y,dots*f,0,Math.PI*2);ctx.fill();}}else if(mode==='circuit'){const step=Math.max(10,scale*2);ctx.strokeStyle=pal[1];ctx.lineWidth=1.2+contrast*2;for(let i=0;i<density*120;i++){let x=Math.floor(r()*w/step)*step,y=Math.floor(r()*h/step)*step;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<4;j++){x+=r()>.5?step:0;y+=r()>.5?step:0;ctx.lineTo(x,y);}ctx.stroke();ctx.fillStyle=pal[2];ctx.beginPath();ctx.arc(x,y,2+r()*3,0,Math.PI*2);ctx.fill();}}else{for(let i=0;i<density*250;i++){const x=r()*w,y=r()*h,len=scale*(.5+r()*2);ctx.strokeStyle=pal[Math.floor(r()*pal.length)];ctx.globalAlpha=.25+contrast*.65;ctx.lineWidth=.6+r()*3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand(-len,len),y+rand(-len,len));ctx.stroke();}}ctx.globalAlpha=1;}
    const sim=fitCanvas(canvas,(ctx,w,h)=>draw(ctx,w,h),false);const redraw=()=>sim.redraw();['texture-scale','texture-density','texture-irregular','texture-contrast'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',redraw));['texture-mode','texture-palette'].forEach(k=>$(`[data-select="${k}"]`,root).addEventListener('change',redraw));$('[data-action="texture-new"]',root).addEventListener('click',()=>{seed=Math.floor(Math.random()*999999)+1;$('[data-texture-seed]',root).textContent=`SEED ${String(seed).padStart(6,'0')}`;redraw();});$('[data-action="texture-copy"]',root).addEventListener('click',async()=>{try{await curioidClipboard.writeText(String(seed));toast(null,'Tile seed copied.');}catch(_){downloadBlob(new Blob([String(seed)],{type:'text/plain'}),'texture-seed.txt');}});$('[data-action="texture-export"]',root).addEventListener('click',()=>{const out=document.createElement('canvas');out.width=out.height=1024;draw(out.getContext('2d'),1024,1024);saveCanvas(out,'texture-press-1024.png');});$('[data-texture-seed]',root).textContent=`SEED ${String(seed).padStart(6,'0')}`;return()=>sim.stop();}

function spriteMarkup(){return projectFrame('Creative tool / 05','Sprite Sheet Studio','Design a tiny character, preview its movement and export a sheet for a game prototype. No drawing package required.',`<div class="sprite-preview-wrap"><canvas class="sprite-preview" width="420" height="260" aria-label="Animated sprite preview"></canvas><div class="sprite-readout" data-sprite-frame>FRAME 01 / 08</div></div><div class="tool-button-row">${action('Play / pause','sprite-play',true)}${action('New character','sprite-random')}${action('Export sprite sheet','sprite-export')}</div><pre class="sprite-css" data-sprite-css>/* Export a sprite sheet to use this loop. */</pre><button type="button" class="tool-button" data-action="sprite-copy-css">Copy animation CSS</button>`,panel('Character design',select('Body','sprite-body',[['orb','Orbit head'],['bot','Service bot'],['moth','Night moth'],['blob','Soft shape'],['mask','Paper mask'],['bird','Small bird']])+select('Movement','sprite-motion',[['walk','Walk cycle'],['hover','Hover'],['bounce','Bounce'],['glitch','Misstep'],['blink','Look around']])+select('Palette','sprite-palette',[['mineral','Mineral'],['signal','Signal'],['bruise','Bruise'],['dusk','Dusk'],['ultraviolet','Ultraviolet'],['toxic','Toxic'],['infrared','Infrared'],['archive','Archive'],['abyss','Abyss'],['candy','Candy glass'],['oxidized','Oxidized'],['lunar','Lunar'],['fever','Fever'],['sediment','Sediment']])+range('Frame count','sprite-frames',4,12,8)+range('Animation speed','sprite-speed',2,18,8,' FPS')+range('Shape detail','sprite-detail',0,100,65)),'The sprite sheet is drawn in Canvas and exported as a transparent PNG. A CSS snippet is provided for a background-position animation.');}

function bindSprite(root){const preview=$('.sprite-preview',root),pctx=preview.getContext('2d');let frame=0,playing=true,raf=0,last=0,disposed=false,animationAllowed=siteMotionEnabled&&!document.hidden;const palette=()=>palettes[$('[data-select="sprite-palette"]',root).value]||palettes.mineral;function paint(ctx,w,h,at,transparent=false){if(!transparent){ctx.fillStyle='#10131a';ctx.fillRect(0,0,w,h);}const body=$('[data-select="sprite-body"]',root).value,motion=$('[data-select="sprite-motion"]',root).value,detail=+$('[data-range="sprite-detail"]',root).value/100,ph=at/8*Math.PI*2,cols=palette(),x=w/2+Math.sin(ph)*(motion==='walk'?w*.035:motion==='glitch'?rand(-w*.025,w*.025):w*.012),y=h*.55+(motion==='bounce'?Math.abs(Math.sin(ph))*-h*.12:motion==='hover'?Math.sin(ph)*h*.04:motion==='walk'?Math.abs(Math.sin(ph))*-h*.035:0),sz=Math.min(w,h)*.25;ctx.save();ctx.translate(x,y);ctx.fillStyle=cols[0];ctx.strokeStyle=cols[3];ctx.lineWidth=Math.max(2,sz*.035);ctx.beginPath();if(body==='orb')ctx.ellipse(0,0,sz*.62,sz*.72,0,0,Math.PI*2);else if(body==='bot')ctx.roundRect(-sz*.62,-sz*.62,sz*1.24,sz*1.22,sz*.15);else if(body==='moth'){ctx.ellipse(-sz*.55,0,sz*.5,sz*.8,-.45,0,Math.PI*2);ctx.ellipse(sz*.55,0,sz*.5,sz*.8,.45,0,Math.PI*2);ctx.ellipse(0,0,sz*.22,sz*.65,0,0,Math.PI*2);}else if(body==='bird'){ctx.ellipse(0,0,sz*.7,sz*.48,-.15,0,Math.PI*2);ctx.moveTo(sz*.3,-sz*.1);ctx.lineTo(sz*.88,-sz*.25);ctx.lineTo(sz*.45,sz*.15);}else if(body==='mask'){ctx.moveTo(0,-sz*.75);ctx.quadraticCurveTo(sz*.8,-sz*.55,sz*.62,sz*.35);ctx.lineTo(0,sz*.7);ctx.lineTo(-sz*.62,sz*.35);ctx.quadraticCurveTo(-sz*.8,-sz*.55,0,-sz*.75);}else{ctx.moveTo(-sz*.7,-sz*.15);ctx.bezierCurveTo(-sz,-sz,-sz*.4,sz,0,sz*.6);ctx.bezierCurveTo(sz*.8,sz*.8,sz*.95,-sz*.45,sz*.2,-sz*.55);ctx.closePath();}ctx.fill();ctx.stroke();ctx.fillStyle=cols[2];const blink=motion==='blink'&&at%7===0;for(const ex of [-sz*.22,sz*.22]){ctx.beginPath();ctx.ellipse(ex,-sz*.1,sz*.055,blink?1:sz*.095,0,0,Math.PI*2);ctx.fill();}ctx.strokeStyle=cols[1];ctx.lineWidth=Math.max(2,sz*.045);ctx.beginPath();ctx.moveTo(-sz*.18,sz*.26);ctx.quadraticCurveTo(0,sz*(.25+(motion==='walk'?Math.sin(ph)*.08:0)),sz*.18,sz*.26);ctx.stroke();if(detail>.15){for(let i=0;i<Math.floor(detail*8);i++){const a=i*2.4+at*.2;ctx.fillStyle=cols[(i+1)%cols.length];ctx.beginPath();ctx.arc(Math.cos(a)*sz*.42,Math.sin(a)*sz*.45,sz*(.02+detail*.018),0,Math.PI*2);ctx.fill();}}if(motion==='walk'){ctx.strokeStyle=cols[3];ctx.lineWidth=sz*.11;ctx.beginPath();ctx.moveTo(-sz*.2,sz*.5);ctx.lineTo(-sz*.26+Math.sin(ph)*sz*.16,sz*.95);ctx.moveTo(sz*.2,sz*.5);ctx.lineTo(sz*.26-Math.sin(ph)*sz*.16,sz*.95);ctx.stroke();}if(motion==='glitch'&&at%4===0){ctx.fillStyle=cols[2];ctx.fillRect(-sz*.9,rand(-sz,sz),sz*1.8,sz*.07);}ctx.restore();}
    function step(now){if(disposed||!playing||!siteMotionEnabled||!animationAllowed){raf=0;return;}const speedControl=$('[data-range="sprite-speed"]',root);if(!speedControl){playing=false;raf=0;return;}if(now-last>1000/(+speedControl.value)){frame=(frame+1)%(+$('[data-range="sprite-frames"]',root).value);last=now;draw();}raf=requestAnimationFrame(step);}function updateCssSnippet(){const speed=+$('[data-range="sprite-speed"]',root).value,frames=+$('[data-range="sprite-frames"]',root).value;frame%=frames;const strip=frames*100;const css=`.sprite { width: 128px; height: 128px; background-image: url("sprite-sheet.png"); background-size: ${strip}% 100%; animation: sprite-loop ${(frames/speed).toFixed(2)}s steps(${frames}) infinite; }\n@keyframes sprite-loop { to { background-position: 100% 0; } }`;$('[data-sprite-css]',root).textContent=css;draw();}function draw(){paint(pctx,preview.width,preview.height,frame);$('[data-sprite-frame]',root).textContent=`FRAME ${String(frame+1).padStart(2,'0')} / ${String(+$('[data-range="sprite-frames"]',root).value).padStart(2,'0')}`;}
    function exportSheet(){const frames=+$('[data-range="sprite-frames"]',root).value,size=128,out=document.createElement('canvas');out.width=size*frames;out.height=size;const c=out.getContext('2d');for(let i=0;i<frames;i++){const cell=document.createElement('canvas');cell.width=size;cell.height=size;paint(cell.getContext('2d'),size,size,i,true);c.drawImage(cell,i*size,0);}saveCanvas(out,'sprite-sheet.png');}
    $('[data-action="sprite-play"]',root).addEventListener('click',()=>{playing=!playing;$('[data-action="sprite-play"]',root).textContent=playing?'Ⅱ Pause':'▶ Play';if(playing&&animationAllowed){last=performance.now();raf=requestAnimationFrame(step);}else if(raf){cancelAnimationFrame(raf);raf=0;}});const stopActivity=watchAnimationActivity(preview,active=>{animationAllowed=active;if(!active&&raf){cancelAnimationFrame(raf);raf=0;}else if(active&&playing&&!raf){last=performance.now();raf=requestAnimationFrame(step);}});$('[data-action="sprite-random"]',root).addEventListener('click',()=>{['sprite-body','sprite-motion','sprite-palette'].forEach(k=>$(`[data-select="${k}"]`,root).value=pick(Array.from($(`[data-select="${k}"]`,root).options,o=>o.value)));draw();});['sprite-body','sprite-motion','sprite-palette'].forEach(k=>$(`[data-select="${k}"]`,root).addEventListener('change',draw));$('[data-range="sprite-detail"]',root).addEventListener('input',draw);$('[data-range="sprite-frames"]',root).addEventListener('input',updateCssSnippet);$('[data-range="sprite-speed"]',root).addEventListener('input',updateCssSnippet);$('[data-action="sprite-export"]',root).addEventListener('click',exportSheet);$('[data-action="sprite-copy-css"]',root).addEventListener('click',async()=>{try{await curioidClipboard.writeText($('[data-sprite-css]',root).textContent);toast(null,'CSS animation snippet copied.');}catch(_){downloadBlob(new Blob([$('[data-sprite-css]',root).textContent],{type:'text/css'}),'sprite-animation.css');}});draw();updateCssSnippet();$('[data-action="sprite-play"]',root).textContent=playing?'Ⅱ Pause':'▶ Play';raf=siteMotionEnabled&&animationAllowed?requestAnimationFrame(step):0;return()=>{disposed=true;playing=false;animationAllowed=false;if(raf)cancelAnimationFrame(raf);stopActivity();};}

function vectorMarkup(){return projectFrame('Creative tool / 06','Vector Mark Studio','Build a compact symbol from geometry, initials and a restrained palette. Export clean SVG for use in a logo, app icon or label.',`<div class="vector-stage" data-vector-stage><svg viewBox="0 0 500 360" data-vector-svg role="img" aria-label="Generated vector mark"></svg></div><div class="tool-button-row">${action('Recompose mark','vector-random',true)}${action('Copy SVG code','vector-copy')}${action('Export SVG','vector-export')}${action('Save PNG to Vault','vector-png')}</div>`,panel('Mark construction',`<label class="tool-control"><span>Initials or short name</span><input data-vector-text maxlength="5" value="CW" autocomplete="off"></label>${select('Silhouette','vector-shape',[['seal','Seal'],['arch','Arch'],['orbit','Orbit'],['tile','Tile'],['monogram','Monogram']])}${select('Construction','vector-detail',[['simple','Quiet'],['layered','Layered'],['broken','Interrupted'],['radial','Radial']])}<label class="tool-control"><span>Primary color</span><input type="color" data-vector-primary value="#d6ff69"></label><label class="tool-control"><span>Secondary color</span><input type="color" data-vector-secondary value="#baa7ff"></label>${range('Weight','vector-weight',2,30,12)+range('Complexity','vector-complexity',0,100,68)}`),'The mark is authored as SVG and stays vector-sharp at any size. No external font or image assets are required.');}

function bindVector(root){
    const svg=$('[data-vector-svg]',root),svgNS='http://www.w3.org/2000/svg';let seed=3,disposed=false,pendingUrl='',pendingImage=null;
    const releasePending=()=>{const image=pendingImage,url=pendingUrl;pendingImage=null;pendingUrl='';if(image){image.onload=null;image.onerror=null;}if(url){try{URL.revokeObjectURL(url);}catch(_){}}};
    const makeSvg=(parent,tag,attributes={},text)=>{const node=document.createElementNS(svgNS,tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,String(value));if(text!==undefined)node.textContent=String(text);parent.appendChild(node);return node;};
    const serialize=()=>createStandaloneVectorMarkup(svg);
    function build(){
      const label=String($('[data-vector-text]',root).value||'C').slice(0,5).toUpperCase(),shapeValue=$('[data-select="vector-shape"]',root).value,detailValue=$('[data-select="vector-detail"]',root).value;
      const shape=['seal','arch','orbit','tile'].includes(shapeValue)?shapeValue:'diamond',detail=['layered','radial','broken'].includes(detailValue)?detailValue:'plain';
      const cleanColor=value=>/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():'#ffffff',primary=cleanColor($('[data-vector-primary]',root).value),secondary=cleanColor($('[data-vector-secondary]',root).value);
      const weight=clamp(+$('[data-range="vector-weight"]',root).value||1,1,24),complex=clamp(+$('[data-range="vector-complexity"]',root).value/100,0,1),fragment=document.createDocumentFragment();
      makeSvg(fragment,'rect',{width:500,height:360,fill:'#15151c'});
      const frame=makeSvg(fragment,'g',{fill:'none',stroke:primary,'stroke-width':weight,'stroke-linecap':'square','stroke-linejoin':'miter'});
      if(shape==='seal'){makeSvg(frame,'circle',{cx:250,cy:180,r:116});makeSvg(frame,'circle',{cx:250,cy:180,r:92});}
      else if(shape==='arch'){makeSvg(frame,'path',{d:'M118 292V170A132 132 0 0 1 382 170V292'});makeSvg(frame,'path',{d:'M151 292V170a99 99 0 0 1 198 0v122'});}
      else if(shape==='orbit'){makeSvg(frame,'ellipse',{cx:250,cy:180,rx:155,ry:75,transform:'rotate(-35 250 180)'});makeSvg(frame,'ellipse',{cx:250,cy:180,rx:155,ry:75,transform:'rotate(45 250 180)'});}
      else if(shape==='tile'){makeSvg(frame,'path',{d:'M250 52 382 128v104l-132 76-132-76V128z'});makeSvg(frame,'path',{d:'M250 52v256m-132-180 264 152m0-152L118 280'});}
      else{makeSvg(frame,'path',{d:'M110 250 250 70 390 250 250 290z'});makeSvg(frame,'path',{d:'M155 250h190'});}
      const details=makeSvg(fragment,'g',{fill:'none',stroke:secondary,'stroke-width':Math.max(2,weight*.48)});
      if(detail==='layered')makeSvg(details,'path',{d:'M140 180h220M250 70v220'});
      if(detail==='radial')makeSvg(details,'circle',{cx:250,cy:180,r:142,'stroke-dasharray':'3 9'});
      if(detail==='broken')makeSvg(details,'path',{d:'M250 20v80m0 160v80M90 180h78m164 0h78',stroke:'#11131a','stroke-width':18});
      const count=Math.round(3+complex*16);
      for(let index=0;index<count;index++){const angle=(index/count)*Math.PI*2,radius=detail==='radial'?125:100+Math.sin(index*4+seed)*35,x=250+Math.cos(angle)*radius,y=180+Math.sin(angle)*radius;makeSvg(fragment,'circle',{cx:x,cy:y,r:2+complex*5,fill:index%2?secondary:primary});}
      const textSize=label.length>3?72:105;
      makeSvg(fragment,'text',{x:250,y:211,'text-anchor':'middle',fill:'#f4f1e8','font-family':'Arial, sans-serif','font-size':textSize,'font-weight':800,'letter-spacing':-8},label);
      makeSvg(fragment,'text',{x:250,y:326,'text-anchor':'middle',fill:secondary,'font-family':'monospace','font-size':10,'letter-spacing':5},`MARK / ${String(seed).padStart(3,'0')}`);
      svg.replaceChildren(fragment);
    }
    function exportSvg(){const markup=serialize(),blob=new Blob([markup],{type:'image/svg+xml'});downloadBlob(blob,'vector-mark.svg');}
    ['vector-text','vector-primary','vector-secondary'].forEach(k=>$(`[data-${k}]`,root).addEventListener('input',build));
    ['vector-shape','vector-detail'].forEach(k=>$(`[data-select="${k}"]`,root).addEventListener('change',build));
    ['vector-weight','vector-complexity'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',build));
    $('[data-action="vector-random"]',root).addEventListener('click',()=>{seed=Math.floor(Math.random()*999)+1;build();});
    $('[data-action="vector-export"]',root).addEventListener('click',exportSvg);
    $('[data-action="vector-copy"]',root).addEventListener('click',async()=>{const text=serialize();try{await curioidClipboard.writeText(text);toast(null,'SVG copied.');}catch(_){downloadBlob(new Blob([text],{type:'image/svg+xml'}),'vector-mark.svg');}});
    $('[data-action="vector-png"]',root).addEventListener('click',()=>{if(disposed)return;releasePending();let url='';const img=new Image();try{const blob=new Blob([serialize()],{type:'image/svg+xml'});url=URL.createObjectURL(blob);pendingUrl=url;pendingImage=img;const release=()=>{if(pendingImage===img)pendingImage=null;if(pendingUrl===url)pendingUrl='';img.onload=null;img.onerror=null;try{URL.revokeObjectURL(url);}catch(_){}};img.onload=()=>{try{if(disposed)return;const canvas=document.createElement('canvas');canvas.width=1500;canvas.height=1080;const context=canvas.getContext('2d');if(!context)throw new Error('Canvas is unavailable.');context.drawImage(img,0,0,1500,1080);saveCanvas(canvas,'vector-mark.png');}catch(error){if(!disposed)toast(null,error?.message||'The image could not be exported.');}finally{release();}};img.onerror=()=>{release();if(!disposed)toast(null,'The image could not be exported.');};img.src=url;}catch(error){if(url)try{URL.revokeObjectURL(url);}catch(_){}if(pendingUrl===url)pendingUrl='';if(pendingImage===img)pendingImage=null;toast(null,error?.message||'The image could not be prepared.');}});
    build();return()=>{disposed=true;releasePending();};
}

function layoutMarkup(){return projectFrame('Creative tool / 07','Layout Composer','Set the format, write the message and compose a poster with a clear visual hierarchy. Keep it restrained or let the layout become crowded.',`<div class="layout-canvas-wrap"><canvas class="layout-canvas" width="800" height="1000" aria-label="Poster layout preview"></canvas></div><div class="tool-button-row">${action('New layout','layout-random')}${action('Export design PNG','layout-export',true)}</div>`,panel('Composition',select('Format','layout-format',[['poster','Poster · 4:5'],['square','Square · 1:1'],['story','Story · 9:16'],['banner','Banner · 16:9']])+select('Layout system','layout-style',[['editorial','Editorial'],['notice','Public notice'],['cover','Book / record cover'],['grid','Modular grid'],['brutal','Hard geometry']])+`<label class="tool-control"><span>Main text</span><input data-layout-title maxlength="50" value="A ROOM OF ITS OWN"></label><label class="tool-control"><span>Supporting line</span><input data-layout-sub maxlength="90" value="Notes on ordinary distance"></label><label class="tool-control"><span>Accent color</span><input type="color" data-layout-color value="#d6ff69"></label>${range('Scale','layout-scale',40,160,100)+range('Crowding','layout-crowd',0,100,38)+range('Texture','layout-texture',0,100,28)}`),'Layouts are composed in Canvas and exported as high-resolution PNGs. The preview is not a screenshot of the editor UI.');}

function bindLayout(root){const canvas=$('.layout-canvas',root);function paint(ctx,w,h,high=false){const style=$('[data-select="layout-style"]',root).value,title=$('[data-layout-title]',root).value||'UNTITLED',sub=$('[data-layout-sub]',root).value,color=$('[data-layout-color]',root).value,scale=+$('[data-range="layout-scale"]',root).value/100,crowd=+$('[data-range="layout-crowd"]',root).value/100,texture=+$('[data-range="layout-texture"]',root).value/100;ctx.fillStyle='#f0eee6';ctx.fillRect(0,0,w,h);const pad=w*.08;ctx.save();ctx.strokeStyle='#1c1c20';ctx.fillStyle='#1c1c20';const font=style==='editorial'?'Georgia,serif':style==='cover'?'Arial Black,Arial,sans-serif':'Arial,sans-serif';if(style==='notice'){ctx.fillStyle=color;ctx.fillRect(0,0,w,h*.17);ctx.fillStyle='#15161a';ctx.font=`bold ${w*.045}px Arial`;ctx.fillText('PUBLIC INFORMATION',pad,h*.1);}else if(style==='brutal'){ctx.fillStyle=color;ctx.fillRect(0,0,w*.28,h);ctx.fillStyle='#15161a';ctx.fillRect(w*.32,h*.06,w*.58,h*.18);}else if(style==='grid'){ctx.strokeStyle='#b8b4aa';ctx.lineWidth=1;for(let x=pad;x<w-pad;x+=w*.12){ctx.beginPath();ctx.moveTo(x,pad);ctx.lineTo(x,h-pad);ctx.stroke();}for(let y=pad;y<h-pad;y+=h*.1){ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-pad,y);ctx.stroke();}}else{ctx.fillStyle=color;ctx.fillRect(pad,pad,w*.13,w*.13);}ctx.fillStyle='#18191d';ctx.textBaseline='top';const maxW=w-pad*2,top=h*(style==='notice'?.25:.32),fontSize=Math.min(w*.17,h*.13)*scale*(1+crowd*.28),titleFit=fitCanvasTextBlock(ctx,title.toUpperCase(),{fontFamily:font,fontWeight:'900',fontSize,minFontSize:fontSize*.32,maxWidth:maxW,maxHeight:h*.39,lineHeightRatio:.88,maxLines:6});ctx.font=`900 ${titleFit.fontSize}px ${font}`;titleFit.lines.forEach((line,index)=>ctx.fillText(line,pad,top+index*titleFit.lineHeight));const titleBottom=top+titleFit.height;const ruleY=Math.min(h*.78,titleBottom+h*.025);ctx.fillStyle=color;ctx.fillRect(pad,ruleY,w*.34,h*.012);const subFit=fitCanvasTextBlock(ctx,sub.toUpperCase(),{fontFamily:'Arial,sans-serif',fontWeight:'400',fontSize:w*.027,minFontSize:w*.012,maxWidth:maxW,maxHeight:h*.105,lineHeightRatio:1.15,maxLines:3});ctx.fillStyle='#44434a';ctx.font=`400 ${subFit.fontSize}px Arial`;subFit.lines.forEach((line,index)=>ctx.fillText(line,pad,ruleY+h*.06+index*subFit.lineHeight));ctx.font=`${w*.018}px monospace`;ctx.fillText('CURIOID / DESIGN STUDY',pad,h-pad*.55);ctx.textAlign='right';ctx.fillText(String(new Date().getFullYear()),w-pad,h-pad*.55);ctx.textAlign='left';if(texture){for(let i=0;i<Math.floor(texture*1000);i++){const x=(i*73%997)/997*w,yy=(i*173%991)/991*h;ctx.fillStyle=i%2?'#111':'#fff';ctx.globalAlpha=.07;ctx.fillRect(x,yy,1.2,1.2);}}ctx.restore();}
    function redraw(){const fmt=$('[data-select="layout-format"]',root).value;canvas.width=fmt==='square'?800:fmt==='story'?800:fmt==='banner'?1200:800;canvas.height=fmt==='square'?800:fmt==='story'?1422:fmt==='banner'?675:1000;paint(canvas.getContext('2d'),canvas.width,canvas.height);}['layout-title','layout-sub','layout-color'].forEach(k=>$(`[data-${k}]`,root).addEventListener('input',redraw));['layout-format','layout-style'].forEach(k=>$(`[data-select="${k}"]`,root).addEventListener('change',redraw));['layout-scale','layout-crowd','layout-texture'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',redraw));$('[data-action="layout-random"]',root).addEventListener('click',()=>{$('[data-layout-title]',root).value=pick(['A ROOM OF ITS OWN','THE HOURS BETWEEN','NO FIXED ADDRESS','PLEASE KEEP THIS','THE QUIET PART','A SMALL DISTANCE','NOTHING TO DECLARE']);$('[data-layout-color]',root).value=pick(['#d6ff69','#baa7ff','#ff9cba','#85e6da','#e7b27d']);$('[data-select="layout-style"]',root).value=pick(['editorial','notice','cover','grid','brutal']);redraw();});$('[data-action="layout-export"]',root).addEventListener('click',()=>{const out=document.createElement('canvas');const fmt=$('[data-select="layout-format"]',root).value;out.width=fmt==='banner'?2400:1600;out.height=fmt==='square'?1600:fmt==='story'?2844:fmt==='banner'?1350:2000;paint(out.getContext('2d'),out.width,out.height,true);saveCanvas(out,'layout-composer-design.png');});redraw();return()=>{};}

function extractorMarkup(){return projectFrame('Creative tool / 08','Palette Extractor','Pull a usable palette from a photograph, illustration or texture. Inspect dominant colors, vivid accents and tonal ranges, then tune the result into a palette you can actually use.',`<div class="extractor-stage"><canvas class="extractor-canvas" width="720" height="420" aria-label="Local reference image"></canvas><p data-extractor-state>Sample artwork loaded · replace it with your own image or extract this palette.</p></div><div class="tool-button-row"><label class="tool-button file-button">Choose image<input type="file" data-extractor-file accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" hidden></label>${action('Extract palette','extract-run',true)}${action('Try a new sample','extract-sample')}${action('Copy CSS','extract-copy')}${action('Save JSON to Vault','extract-json')}${action('Send to Color Alchemist','extract-send-color')}</div><div class="extractor-swatches" data-extractor-swatches></div><p class="tool-small" data-extractor-summary>12 colors · local sampling · no upload</p>`,panel('Color analysis',range('Color count','extract-count',3,12,8)+select('Sampling','extract-sampling',[['balanced','Balanced range'],['vivid','Vivid accents'],['dark','Shadow range'],['light','Highlight range'],['natural','Natural pigments'],['unusual','Unusual / unexpected']])+range('Color separation','extract-separation',1,100,42,'%')+range('Saturation boost','extract-sat',0,180,28,'%')+select('Arrangement','extract-order',[['dominant','Dominant first'],['hue','Hue order'],['lightness','Light to dark'],['saturation','Most saturated']])+`<p class="tool-small">Click any swatch to copy it. Extraction uses a local, downsampled copy, so even large images stay manageable.</p>`),'A local image analyzer for real palettes, not a remote upload service.');}

function bindExtractor(root,api={}){
    const colorEngine=window.CurioidColor;if(!colorEngine)throw new Error('The shared CURIOID colour engine is unavailable.');
    const canvas=$('.extractor-canvas',root),ctx=canvas.getContext('2d',{willReadFrequently:true}),file=$('[data-extractor-file]',root);let image=null,colors=[],loadToken=0,disposed=false;
    function sample(){canvas.width=720;canvas.height=420;const g=ctx.createLinearGradient(0,0,720,420);g.addColorStop(0,'#101c2b');g.addColorStop(.36,'#a13d68');g.addColorStop(.7,'#e6a25c');g.addColorStop(1,'#243b4c');ctx.fillStyle=g;ctx.fillRect(0,0,720,420);for(let i=0;i<70;i++){ctx.save();ctx.translate(Math.random()*720,Math.random()*420);ctx.rotate(Math.random()*Math.PI);ctx.globalAlpha=.18+Math.random()*.65;ctx.fillStyle=pick(['#ed4f83','#f3ce74','#63d4bd','#7464bd','#142a39','#f2e8d3']);ctx.beginPath();ctx.ellipse(0,0,8+Math.random()*65,4+Math.random()*28,0,0,Math.PI*2);ctx.fill();ctx.restore();}ctx.globalAlpha=1;image=canvas; $('[data-extractor-state]',root).textContent='Synthetic reference field · ready to extract.';extract();}
    function showSwatches(){const box=$('[data-extractor-swatches]',root),fragment=document.createDocumentFragment();colors.forEach((color,index)=>{if(!/^#[0-9a-f]{6}$/i.test(color))return;const button=document.createElement('button');button.type='button';button.className='extractor-swatch';button.dataset.extractColor=String(index);button.style.setProperty('--swatch',color);const label=document.createElement('b');label.textContent=color;const meta=document.createElement('small');meta.textContent=`${String(index+1).padStart(2,'0')} / ${['INK','PIGMENT','ACCENT','SHADE'][index%4]}`;button.append(label,meta);button.addEventListener('click',async()=>{const value=colors[index];if(!/^#[0-9a-f]{6}$/i.test(value))return;try{await curioidClipboard.writeText(value);toast(null,`${value} copied.`);}catch(_){toast(null,`Color: ${value}`);}});fragment.appendChild(button);});box.replaceChildren(fragment);}
    function extract(){
      if(disposed||!image)return;
      const count=+$('[data-range="extract-count"]',root).value,
        sampling=$('[data-select="extract-sampling"]',root).value,
        separation=+$('[data-range="extract-separation"]',root).value/100,
        satBoost=+$('[data-range="extract-sat"]',root).value/100,
        order=$('[data-select="extract-order"]',root).value;
      const sampledPixels=colorEngine.sampleCanvasPixels(image,{maxSide:110,maxSamples:4096,alphaThreshold:110}),pixels=[];
      for(const [r,g,b] of sampledPixels){
        const max=Math.max(r,g,b),min=Math.min(r,g,b),sat=max?((max-min)/max):0,lum=.2126*r+.7152*g+.0722*b;
        if(sampling==='vivid'&&sat<.38)continue;
        if(sampling==='dark'&&lum>120)continue;
        if(sampling==='light'&&lum<125)continue;
        if(sampling==='natural'&&(sat>.78||lum<22||lum>242))continue;
        if(sampling==='unusual'&&sat<.55&&lum>225)continue;
        pixels.push([r,g,b]);
      }
      const raw=colorEngine.clusterPalette(pixels,count,10);
      const minDistance=.025+(1-separation)*.065;
      let list=raw.map(item=>{
        const [h,s,l]=colorEngine.hexToHsl(item.hex),color=colorEngine.hslToHex(h,Math.min(1,s*(1+satBoost*.55)),l),[rh,rs,rl]=colorEngine.hexToHsl(color);
        return{color,n:item.count,lum:colorEngine.relativeLuminance(color),sat:rs,hue:rh};
      });
      // Preserve the requested order while removing near-duplicates in a
      // perceptual space. This is intentionally not an RGB-bin histogram.
      if(order==='hue')list.sort((a,b)=>a.hue-b.hue);
      else if(order==='lightness')list.sort((a,b)=>a.lum-b.lum);
      else if(order==='saturation')list.sort((a,b)=>b.sat-a.sat);
      else list.sort((a,b)=>b.n-a.n);
      colors=[];
      for(const item of list){if(colors.length>=count)break;if(colors.every(color=>colorEngine.oklabDistance(color,item.color)>=minDistance))colors.push(item.color);}
      if(!colors.length)colors=['#222222','#777777','#dddddd'];
      showSwatches();
      $('[data-extractor-summary]',root).textContent=`${colors.length} colors · OKLab perceptual sampling · ${sampling} · ${order} order · separation ${Math.round(separation*100)}%`;
    }
    file.addEventListener('change',/** @param {CurioidDOMEvent} e */ async e=>{const f=e.target.files?.[0];file.value='';if(!f)return;const token=++loadToken;try{$('[data-extractor-state]',root).textContent='Preparing image…';const result=await decodeLocalImage(f,1800);if(disposed||token!==loadToken)return;image=result.canvas;ctx.fillStyle='#10131a';ctx.fillRect(0,0,canvas.width,canvas.height);const scale=Math.min(canvas.width/image.width,canvas.height/image.height),w=image.width*scale,h=image.height*scale;ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);const note=formatImageImportNote(result);$('[data-extractor-state]',root).textContent=`${f.name} · ${result.width} × ${result.height}${note?' · '+note:''}`;extract();}catch(error){if(!disposed&&token===loadToken){image=null;toast(null,error.message||'This image could not be opened.');}}});
    $('[data-action="extract-run"]',root).addEventListener('click',extract);$('[data-action="extract-sample"]',root).addEventListener('click',()=>{image=null;sample();});['extract-count','extract-separation','extract-sat'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',extract));['extract-sampling','extract-order'].forEach(k=>$(`[data-select="${k}"]`,root).addEventListener('change',extract));
    $('[data-action="extract-send-color"]',root).addEventListener('click',()=>{
      if(!colors.length){toast(api,'Extract a palette first.');return;}
      const parentId=String(api.parentWorkspace||'');
      if(!parentId){toast(api,'Open Palette Extractor from Color Lab to send this palette to Color Alchemist.');return;}
      pendingColorHandoff={colors:colors.slice(0,5),createdAt:Date.now(),source:'palette-extractor'};
      window.dispatchEvent(new CustomEvent('curioid:workspace-open-mode',{detail:{parentId,mode:'color-alchemist'}}));
      toast(api,`Sent ${Math.min(5,colors.length)} extracted colors to Color Alchemist.`);
    });
    $('[data-action="extract-copy"]',root).addEventListener('click',async()=>{if(!colors.length){toast(null,'Extract a palette first.');return;}const css=colors.map((c,i)=>`--curioid-color-${i+1}: ${c};`).join('\n'),text=`:root {\n${css}\n}`;try{await curioidClipboard.writeText(text);toast(null,'CSS palette copied.');}catch(_){downloadBlob(new Blob([text],{type:'text/css'}),'extracted-palette.css');}});
    $('[data-action="extract-json"]',root).addEventListener('click',()=>{if(!colors.length){toast(null,'Extract a palette first.');return;}downloadBlob(new Blob([JSON.stringify({source:'local image sample',colors,settings:{sampling:$('[data-select="extract-sampling"]',root).value,order:$('[data-select="extract-order"]',root).value}},null,2)],{type:'application/json'}),'extracted-palette.json');});sample();return()=>{disposed=true;loadToken++;image=null;colors=[];};
  }

function gradientAtlasMarkup(){return projectFrame('Creative tool / 09','Gradient Atlas','A small colour workbench for backgrounds, covers and atmospheric fields. Work with multiple stops, non-standard geometry and controlled texture.',`<div class="tool-canvas-wrap"><canvas class="gradient-atlas-canvas" width="1200" height="690" aria-label="Gradient composition preview"></canvas></div><div class="tool-button-row">${action('↻ New colour study','gradient-random',true)}${action('Copy CSS','gradient-copy')}${action('Save PNG to Vault','gradient-export')}</div><p class="tool-small" data-gradient-info>Three stops · linear field · subtle grain.</p>`,panel('Gradient recipe',select('Geometry','gradient-type',[['linear','Linear'],['radial','Radial'],['conic','Conic / angular']])+range('Angle','gradient-angle',0,360,132,'°')+range('Colour spread','gradient-spread',15,100,78,'%')+range('Grain','gradient-grain',0,100,12,'%')+`<div class="tool-control"><span>Colour stops</span><div class="gradient-stop-row"><label>01 <input type="color" data-gradient-color="0" value="#26354a"></label><label>02 <input type="color" data-gradient-color="1" value="#b56c82"></label><label>03 <input type="color" data-gradient-color="2" value="#d6ff69"></label><label>04 <input type="color" data-gradient-color="3" value="#171a24"></label></div></div>`),'Build custom gradient backgrounds and export them directly. CSS output includes the chosen geometry and stops.');}

function bindGradientAtlas(root){const canvas=$('.gradient-atlas-canvas',root);let seed=41;const colors=()=>$$('[data-gradient-color]',root).map(x=>x.value);const handoff=pendingGradientHandoff;pendingGradientHandoff=null;if(handoff&&Array.isArray(handoff.colors)){const incoming=handoff.colors.filter(value=>/^#[0-9a-f]{6}$/i.test(String(value))).slice(0,4);$$('[data-gradient-color]',root).forEach((input,index)=>{if(incoming[index])input.value=incoming[index];});}function draw(target=canvas){const c=target.getContext('2d'),w=target.width,h=target.height,stops=colors(),type=$('[data-select="gradient-type"]',root).value,angle=+$('[data-range="gradient-angle"]',root).value*Math.PI/180,spread=+$('[data-range="gradient-spread"]',root).value/100,grain=+$('[data-range="gradient-grain"]',root).value/100;let g;if(type==='radial')g=c.createRadialGradient(w*.5,h*.48,Math.min(w,h)*.03,w*.52,h*.5,Math.max(w,h)*(.38+spread*.38));else if(type==='conic'&&c.createConicGradient)g=c.createConicGradient(angle,w*.5,h*.5);else{const dx=Math.cos(angle)*w*.62,dy=Math.sin(angle)*h*.62;g=c.createLinearGradient(w/2-dx,h/2-dy,w/2+dx,h/2+dy);}stops.forEach((col,i)=>g.addColorStop(i/(stops.length-1),col));c.fillStyle=g;c.fillRect(0,0,w,h);const shade=c.createLinearGradient(0,0,w,h);shade.addColorStop(0,'rgba(0,0,0,.12)');shade.addColorStop(.55,'rgba(255,255,255,0)');shade.addColorStop(1,'rgba(0,0,0,.22)');c.fillStyle=shade;c.fillRect(0,0,w,h);let x=seed>>>0;for(let i=0;i<Math.floor(w*h*grain*.012);i++){x=(Math.imul(x,1664525)+1013904223)>>>0;const px=x/4294967296*w;x=(Math.imul(x,1664525)+1013904223)>>>0;const py=x/4294967296*h;c.fillStyle=(x&1)?'rgba(255,255,255,.16)':'rgba(0,0,0,.2)';c.fillRect(px,py,1.2,1.2);}c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=3;c.strokeRect(18,18,w-36,h-36);$('[data-gradient-info]',root).textContent=`${stops.length} stops · ${type} field · ${Math.round(grain*100)}% grain · seed ${seed}`;}
    const update=()=>draw();['gradient-type','gradient-angle','gradient-spread','gradient-grain'].forEach(k=>{const el=k==='gradient-type'?$(`[data-select="${k}"]`,root):$(`[data-range="${k}"]`,root);el.addEventListener('input',update);el.addEventListener('change',update);});$$('[data-gradient-color]',root).forEach(el=>el.addEventListener('input',update));$('[data-action="gradient-random"]',root).addEventListener('click',()=>{seed=Math.floor(Math.random()*1e7);const sets=[['#172b3c','#b56c82','#e7b47a','#d6ff69'],['#171620','#72628b','#c08b9d','#e5d6c4'],['#263a37','#91a98c','#d6c59d','#a65c67'],['#141822','#396c7c','#c1a1b0','#e7e0d1'],['#28232d','#b34f5f','#e1a56d','#e6d7b8']],chosen=pick(sets);colors().forEach((_,i)=>$(`[data-gradient-color="${i}"]`,root).value=chosen[i]);draw();});$('[data-action="gradient-copy"]',root).addEventListener('click',async()=>{const cols=colors(),type=$('[data-select="gradient-type"]',root).value,angle=$('[data-range="gradient-angle"]',root).value;const stops=cols.map((c,i)=>`${c} ${Math.round(i/(cols.length-1)*100)}%`).join(', ');const css=`background: ${type==='radial'?`radial-gradient(ellipse at 50% 50%, ${stops})`:type==='conic'?`conic-gradient(from ${angle}deg, ${stops})`:`linear-gradient(${angle}deg, ${stops})`};`;try{await curioidClipboard.writeText(css);toast(null,'Gradient CSS copied.');}catch(_){downloadBlob(new Blob([css],{type:'text/css'}),'curioid-gradient.css');}});$('[data-action="gradient-export"]',root).addEventListener('click',()=>saveCanvas(canvas,'curioid-gradient-atlas.png'));draw();return()=>{};}

function contactSheetGeometry(itemCount,columns,width=1200,baseHeight=820,gap=16,top=72,bottom=34){
    const count=Math.max(0,Math.min(36,Math.floor(Number(itemCount)||0))),cols=Math.max(2,Math.min(6,Math.floor(Number(columns)||4))),safeGap=Math.max(4,Math.min(42,Math.floor(Number(gap)||16))),rows=Math.max(1,Math.ceil(count/cols));
    const height=Math.max(baseHeight,top+rows*124+safeGap*(rows-1)+bottom),cellHeight=Math.max(124,Math.min(220,(height-top-bottom-safeGap*(rows-1))/rows)),cellWidth=(width-68-safeGap*(cols-1))/cols;
    return{count,columns:cols,rows,width,height,gap:safeGap,top,bottom,cellWidth,cellHeight};
}

function contactSheetMarkup(){return projectFrame('Creative tool / 10','Contact Sheet','Select a batch of images and turn them into a single, labelled index. Useful for references, game assets, artwork reviews and visual research.',`<label class="tool-dropzone contact-drop"><strong>Drop images or add another batch</strong><span>PNG · JPG · WEBP · GIF · BMP · AVIF · up to 36 images total · local processing only</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" data-contact-files multiple></label><div class="contact-sheet-files" data-contact-list></div><canvas class="contact-sheet-canvas" width="1200" height="820" aria-label="Generated image contact sheet"></canvas><div class="tool-button-row">${action('Build contact sheet','contact-build',true)}${action('Save PNG to Vault','contact-export')}<button class="tool-button" type="button" data-contact-clear>Clear sheet</button></div><p class="tool-small" data-contact-status role="status" aria-live="polite">No images selected.</p>`,panel('Sheet layout',range('Columns','contact-columns',2,6,4)+range('Cell gap','contact-gap',4,42,16,' px')+range('Image inset','contact-inset',0,22,8,' px')+`<label class="tool-check"><input type="checkbox" data-contact-labels checked> Show filenames</label><label class="tool-check"><input type="checkbox" data-contact-number checked> Number each item</label>`),'The contact sheet is rendered locally. Files are read only for this session and are never uploaded.');}

function bindContactSheet(root){
    const canvas=$('.contact-sheet-canvas',root),ctx=canvas.getContext('2d');
    const fileInput=$('[data-contact-files]',root),drop=$('.contact-drop',root),listHost=$('[data-contact-list]',root),status=$('[data-contact-status]',root);
    const buildButton=$('[data-action="contact-build"]',root),exportButton=$('[data-action="contact-export"]',root),clearButton=$('[data-contact-clear]',root);
    let images=[],loadToken=0,disposed=false,importQueue=Promise.resolve();
    function updateButtons(){const empty=images.length===0;buildButton.disabled=empty;exportButton.disabled=empty;clearButton.disabled=empty;}
    function renderList(){
      const fragment=document.createDocumentFragment();
      images.forEach((item,index)=>{
        const row=document.createElement('div');row.className='contact-sheet-file-row';
        const label=document.createElement('span');label.textContent=String(index+1).padStart(2,'0')+' · '+item.name;
        const remove=document.createElement('button');remove.type='button';remove.className='contact-sheet-remove';remove.dataset.contactRemove=String(index);
        remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+item.name+' from the contact sheet');
        row.append(label,remove);fragment.appendChild(row);
      });
      listHost.replaceChildren(fragment);updateButtons();
    }
    function draw(){
      if(disposed)return;
      const cols=+$('[data-range="contact-columns"]',root).value,gap=+$('[data-range="contact-gap"]',root).value,inset=+$('[data-range="contact-inset"]',root).value;
      const labels=$('[data-contact-labels]',root).checked,number=$('[data-contact-number]',root).checked;
      const layout=contactSheetGeometry(images.length,cols,canvas.width,820,gap);
      if(canvas.height!==layout.height)canvas.height=layout.height;
      const w=canvas.width,h=canvas.height,cellW=layout.cellWidth,cellH=layout.cellHeight;
      ctx.fillStyle='#ede9df';ctx.fillRect(0,0,w,h);ctx.fillStyle='#22252a';ctx.font='bold 24px ui-monospace,monospace';ctx.fillText('CURIOID / CONTACT SHEET',34,38);
      ctx.font='12px ui-monospace,monospace';ctx.fillStyle='#77736c';ctx.textAlign='right';ctx.fillText(images.length+' / 36 ITEMS · '+new Date().toLocaleDateString(),w-34,38);
      ctx.textAlign='left';ctx.strokeStyle='#c3beb3';ctx.beginPath();ctx.moveTo(34,54);ctx.lineTo(w-34,54);ctx.stroke();
      if(!images.length){ctx.fillStyle='#88837a';ctx.textAlign='center';ctx.font='20px Georgia,serif';ctx.fillText('Add images to build your visual index.',w/2,h/2);ctx.textAlign='left';updateButtons();return;}
      const margin=34,top=layout.top;
      images.forEach((item,i)=>{
        const col=i%cols,row=Math.floor(i/cols),x=margin+col*(cellW+gap),y=top+row*(cellH+gap),imageH=cellH-(labels?30:8);
        ctx.fillStyle='#fff';ctx.fillRect(x,y,cellW,cellH);ctx.fillStyle='#d8d2c7';ctx.fillRect(x+inset,y+inset,cellW-inset*2,imageH-inset*2);
        const maxW=Math.max(1,cellW-inset*2),maxH=Math.max(1,imageH-inset*2),scale=Math.min(maxW/item.img.width,maxH/item.img.height);
        const iw=item.img.width*scale,ih=item.img.height*scale;ctx.drawImage(item.img,x+(cellW-iw)/2,y+inset+(maxH-ih)/2,iw,ih);
        if(number){ctx.fillStyle='#222';ctx.fillRect(x+7,y+7,28,19);ctx.fillStyle='#d6ff69';ctx.font='11px ui-monospace,monospace';ctx.fillText(String(i+1).padStart(2,'0'),x+11,y+21);}
        if(labels){ctx.save();ctx.beginPath();ctx.rect(x+inset,y+imageH-2,cellW-inset*2,28);ctx.clip();ctx.fillStyle='#282a2d';ctx.font='11px ui-monospace,monospace';ctx.fillText(item.name,x+inset,y+cellH-9);ctx.restore();}
      });
      ctx.fillStyle='#817e77';ctx.font='9px ui-monospace,monospace';ctx.fillText('CONTACT SHEET / LOCAL FILES ONLY',34,h-14);updateButtons();
    }
    function loadFiles(fileList){
      const incoming=Array.from(fileList||[]),token=loadToken;
      const run=async()=>{
        if(disposed||token!==loadToken)return;
        const remaining=Math.max(0,36-images.length);
        const supported=incoming.filter(file=>/^image\/(png|jpeg|webp|gif|bmp|avif)$/i.test(file.type||''));
        const list=supported.slice(0,remaining);
        if(!remaining){status.textContent='The sheet is full. Remove an image or clear the sheet before adding more.';return;}
        if(!list.length){status.textContent=incoming.length?'No supported images found. Choose PNG, JPEG, WebP, GIF, BMP or AVIF.':'No files selected.';return;}
        status.textContent='Preparing '+list.length+' new image(s). Existing images will stay in the sheet.';
        const results=new Array(list.length);let cursor=0,failed=0,done=0;
        async function worker(){
          while(!disposed&&token===loadToken){
            const index=cursor++;if(index>=list.length)return;
            try{
              const result=await decodeLocalImage(list[index],480);
              if(disposed||token!==loadToken)return;
              results[index]={
                img:result.canvas,
                name:String(list[index].name||'Image').slice(0,240),
                animated:result.animated===true,
                exifOrientation:result.exifOrientation,
                note:formatImageImportNote(result)
              };
            }catch(_){failed++;}
            done++;
            if(!disposed&&token===loadToken)status.textContent='Preparing '+done+' / '+list.length+' new image(s)…';
          }
        }
        await Promise.all(Array.from({length:Math.min(3,list.length)},()=>worker()));
        if(disposed||token!==loadToken)return;
        const added=results.filter(Boolean);
        images.push(...added);
        renderList();draw();
        const animated=added.filter(item=>item.animated).length;
        const oriented=added.filter(item=>Number(item.exifOrientation)>1).length;
        const ignored=incoming.length-list.length;
        status.textContent=images.length+' / 36 images in sheet · '+added.length+' added · '+failed+' failed · previews optimized to 480 px.'
          +(animated?' · '+animated+' animated source(s) shown as still previews':'')
          +(oriented?' · '+oriented+' EXIF-oriented source(s) normalized':'')
          +(ignored?' · '+ignored+' unsupported or over-limit file(s) skipped':'');
        if(ignored)toast(null,'Some files were skipped. The sheet can contain up to 36 supported images.');
      };
      // Keep selection order deterministic. A second batch waits for the first
      // rather than invalidating its in-flight decodes.
      importQueue=importQueue.then(run,run);
      return importQueue;
    }
    const onFiles=event=>{const files=Array.from(event.target.files||[]);fileInput.value='';if(files.length)void loadFiles(files);};
    const onListClick=event=>{
      const button=event.target.closest('[data-contact-remove]');if(!button)return;
      const index=Number(button.dataset.contactRemove);if(!Number.isInteger(index)||index<0||index>=images.length)return;
      images.splice(index,1);renderList();draw();status.textContent='Image removed. '+images.length+' / 36 images remain in the sheet.';
    };
    const onDrop=event=>{event.preventDefault();drop.classList.remove('drag-over');if(event.dataTransfer?.files?.length)void loadFiles(event.dataTransfer.files);};
    const onDragOver=event=>{event.preventDefault();drop.classList.add('drag-over');},onDragLeave=()=>drop.classList.remove('drag-over');
    fileInput.addEventListener('change',onFiles);drop.addEventListener('dragover',onDragOver);drop.addEventListener('dragleave',onDragLeave);drop.addEventListener('drop',onDrop);
    listHost.addEventListener('click',onListClick);
    clearButton.addEventListener('click',()=>{loadToken++;images=[];renderList();draw();status.textContent='Sheet cleared. Pending imports cancelled. Your source files were not changed.';});
    ['contact-columns','contact-gap','contact-inset'].forEach(key=>$('[data-range="'+key+'"]',root).addEventListener('input',draw));
    ['data-contact-labels','data-contact-number'].forEach(key=>$('['+key+']',root).addEventListener('change',draw));
    buildButton.addEventListener('click',draw);exportButton.addEventListener('click',()=>{if(images.length)saveCanvas(canvas,'curioid-contact-sheet.png');});
    renderList();draw();
    return()=>{disposed=true;loadToken++;images=[];fileInput.removeEventListener('change',onFiles);drop.removeEventListener('dragover',onDragOver);drop.removeEventListener('dragleave',onDragLeave);drop.removeEventListener('drop',onDrop);listHost.removeEventListener('click',onListClick);};
  }

function pixelSortMarkup(){return projectFrame('Creative tool / 11','Pixel Sort Lab','Break an image into long color movements, digital scars and misregistered channels. The original stays available so the experiment is reversible.',`<label class="tool-dropzone"><strong>Choose an image to sort</strong><span>PNG · JPG · WEBP · GIF · BMP · AVIF · processed locally</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" data-pixel-file></label><canvas class="pixel-sort-canvas" width="720" height="480" aria-label="Pixel sorting preview"></canvas><div class="tool-button-row">${action('Sort image','pixel-run',true)}${action('Glitch harder','pixel-extreme')}${action('Restore original','pixel-restore')}${action('Random treatment','pixel-random')}${action('Save PNG to Vault','pixel-export')}</div><p class="tool-small" data-pixel-status>Sample field loaded · try Sort image or import your own source.</p>`,panel('Sorting controls',select('Direction','pixel-direction',[['horizontal','Horizontal streaks'],['vertical','Vertical streaks'],['diagonal','Alternating diagonals']])+select('Sort by','pixel-mode',[['luminance','Luminance'],['hue','Hue'],['saturation','Saturation'],['red','Red channel'],['green','Green channel'],['blue','Blue channel']])+select('Order','pixel-order',[['ascending','Low to high'],['descending','High to low'],['alternate','Alternating']])+range('Threshold','pixel-threshold',0,255,28)+range('Disruption','pixel-disruption',0,100,100,'%')+range('Line density','pixel-density',1,100,98,'%')+range('Maximum run length','pixel-run-length',20,100,100,'%')+range('Channel displacement','pixel-chroma',0,100,72,'%')+range('Smear length','pixel-smear',0,100,66,'%')+select('Glitch mode','pixel-glitch',[['sort','Pixel sort'],['smear','Color smear'],['slice','Horizontal slices'],['scan','Scanline displacement'],['mixed','Mixed signal']])),'Pixel sorting is CPU-based and divided into small batches. Preview size is capped and image processing never leaves the browser.');}

function bindPixelSort(root){
    const canvas=$('.pixel-sort-canvas',root),ctx=canvas.getContext('2d',{willReadFrequently:true}),file=$('[data-pixel-file]',root);let original=null,loadToken=0,runToken=0,disposed=false,running=false;
    function sample(){canvas.width=720;canvas.height=480;const g=ctx.createLinearGradient(0,0,720,480);g.addColorStop(0,'#10111c');g.addColorStop(.35,'#7c235f');g.addColorStop(.65,'#df5a55');g.addColorStop(1,'#59c9b6');ctx.fillStyle=g;ctx.fillRect(0,0,720,480);for(let i=0;i<18;i++){ctx.save();ctx.translate(Math.random()*720,Math.random()*480);ctx.rotate(Math.random()*1.4);ctx.fillStyle=pick(['#f7da75','#e5488e','#69e0c7','#5b54a9','#151827']);ctx.globalAlpha=.55+Math.random()*.4;ctx.fillRect(-20-Math.random()*60,-4-Math.random()*16,80+Math.random()*150,8+Math.random()*45);ctx.restore();}for(let i=0;i<900;i++){ctx.fillStyle=i%2?'rgba(255,255,255,.08)':'rgba(0,0,0,.12)';ctx.fillRect(Math.random()*720,Math.random()*480,1+Math.random()*3,1);}original=ctx.getImageData(0,0,720,480);$('[data-pixel-status]',root).textContent='Sample field loaded · ready for aggressive sorting.';}
    function load(img,meta={}){canvas.width=img.width;canvas.height=img.height;ctx.drawImage(img,0,0);original=ctx.getImageData(0,0,canvas.width,canvas.height);const note=formatImageImportNote(meta);$('[data-pixel-status]',root).textContent=`Optimized source · ${canvas.width} × ${canvas.height} · ready to sort.${note?' · '+note:''}`;}
    file.addEventListener('change',/** @param {CurioidDOMEvent} e */ async e=>{const f=e.target.files?.[0];file.value='';if(!f)return;const token=++loadToken;try{$('[data-pixel-status]',root).textContent='Preparing local image…';const result=await decodeLocalImage(f,720);if(disposed||token!==loadToken)return;load(result.canvas,result);}catch(error){if(!disposed&&token===loadToken)toast(null,error.message||'Could not open that image.');}});
    function metric(r,g,b,mode){const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;if(mode==='red')return r;if(mode==='green')return g;if(mode==='blue')return b;if(mode==='saturation')return max?d/max*255:0;if(mode==='hue'){let h=0;if(d){if(max===r)h=((g-b)/d)%6;else if(max===g)h=(b-r)/d+2;else h=(r-g)/d+4;}return(h*60+360)%360/360*255;}return .2126*r+.7152*g+.0722*b;}
    async function run(){if(!original||running||disposed)return;running=true;const token=++runToken,button=$('[data-action="pixel-run"]',root);button.disabled=true;button.textContent='Sorting…';const image=ctx.createImageData(original.width,original.height);image.data.set(original.data);const d=image.data,w=image.width,h=image.height,threshold=+$('[data-range="pixel-threshold"]',root).value,disrupt=+$('[data-range="pixel-disruption"]',root).value/100,density=+$('[data-range="pixel-density"]',root).value/100,maxRun=+$('[data-range="pixel-run-length"]',root).value/100,chroma=+$('[data-range="pixel-chroma"]',root).value/100,smear=+$('[data-range="pixel-smear"]',root).value/100,dir=$('[data-select="pixel-direction"]',root).value,mode=$('[data-select="pixel-mode"]',root).value,order=$('[data-select="pixel-order"]',root).value,glitch=$('[data-select="pixel-glitch"]',root).value,vertical=dir==='vertical',lines=vertical?w:h,steps=vertical?h:w;
      try{for(let base=0;base<lines;base+=8){if(disposed||token!==runToken)return;const limit=Math.min(lines,base+8);for(let line=base;line<limit;line++){if(dir==='diagonal'&&line%2)continue;if(Math.random()>density)continue;const idx=pos=>vertical?(pos*w+line)*4:(line*w+pos)*4;let start=0;while(start<steps){let end=start;while(end<steps&&metric(d[idx(end)],d[idx(end)+1],d[idx(end)+2],mode)>=threshold)end++;const length=end-start;if(length>2&&Math.random()<disrupt){const run=[];for(let pos=start;pos<end;pos++){const k=idx(pos),r=d[k],g=d[k+1],b=d[k+2],a=d[k+3];run.push({r,g,b,a,v:metric(r,g,b,mode)});}run.sort((a,b)=>order==='alternate'?(Math.floor(a.v/24)%2?b.v-a.v:a.v-b.v):order==='descending'?b.v-a.v:a.v-b.v);const span=Math.max(3,Math.round(steps*maxRun));for(let off=0;off<run.length;off+=span){const chunk=run.slice(off,off+span);chunk.forEach((q,j)=>{const k=idx(start+off+j);d[k]=q.r;d[k+1]=q.g;d[k+2]=q.b;d[k+3]=q.a;});}}start=Math.max(end+1,start+1);}}
        $('[data-pixel-status]',root).textContent=`Sorting ${Math.round(limit/lines*100)}%…`;await nextFrame();}
        if(disposed||token!==runToken)return;
        // Additional displacement passes intentionally exaggerate the sorted image.
        if(glitch==='slice'||glitch==='mixed'){const copy=new Uint8ClampedArray(d);for(let y=0;y<h;y++){if(Math.random()<smear*.7){const shift=Math.round((Math.random()-.5)*smear*180);for(let x=0;x<w;x++){const sx=clamp(x+shift,0,w-1),a=(y*w+x)*4,b=(y*w+sx)*4;d[a]=copy[b];d[a+1]=copy[b+1];d[a+2]=copy[b+2];}}}}
        if(glitch==='smear'||glitch==='mixed'){const copy=new Uint8ClampedArray(d);const stride=Math.max(1,Math.round(1+smear*7));for(let y=0;y<h;y+=stride){const shift=Math.round((Math.random()-.5)*smear*120);for(let x=0;x<w;x++){const sx=clamp(x+shift,0,w-1),a=(y*w+x)*4,b=(y*w+sx)*4;d[a]=copy[b];d[a+1]=copy[b+1];d[a+2]=copy[b+2];}}}
        if(chroma>0){const copy=new Uint8ClampedArray(d),offset=Math.max(1,Math.round(chroma*12));for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4,rx=clamp(x+offset,0,w-1),bx=clamp(x-offset,0,w-1);d[k]=copy[(y*w+rx)*4];d[k+2]=copy[(y*w+bx)*4+2];}}
        if(glitch==='scan'||glitch==='mixed'){const copy=new Uint8ClampedArray(d);for(let y=0;y<h;y+=2){const shift=Math.round(Math.sin(y*.12)*smear*28);for(let x=0;x<w;x++){const sx=clamp(x+shift,0,w-1),a=(y*w+x)*4,b=(y*w+sx)*4;d[a]=copy[b];d[a+1]=copy[b+1];d[a+2]=copy[b+2];}}}
        ctx.putImageData(image,0,0);$('[data-pixel-status]',root).textContent=`Applied ${glitch} / ${dir} ${mode} sorting · ${Math.round(disrupt*100)}% disruption · ${Math.round(chroma*100)}% channel split.`;
      }finally{if(!disposed&&token===runToken){running=false;button.disabled=false;button.textContent='Sort image';}}
    }
    $('[data-action="pixel-run"]',root).addEventListener('click',run);$('[data-action="pixel-restore"]',root).addEventListener('click',()=>{runToken++;running=false;const b=$('[data-action="pixel-run"]',root);b.disabled=false;b.textContent='Sort image';if(original){canvas.width=original.width;canvas.height=original.height;ctx.putImageData(original,0,0);$('[data-pixel-status]',root).textContent='Original image restored.';}});
    $('[data-action="pixel-extreme"]',root).addEventListener('click',()=>{$('[data-range="pixel-threshold"]',root).value='0';$('[data-range="pixel-disruption"]',root).value='100';$('[data-range="pixel-density"]',root).value='100';$('[data-range="pixel-run-length"]',root).value='100';$('[data-range="pixel-chroma"]',root).value='100';$('[data-range="pixel-smear"]',root).value='100';$('[data-select="pixel-direction"]',root).value=pick(['horizontal','vertical','diagonal']);$('[data-select="pixel-glitch"]',root).value='mixed';$('[data-select="pixel-order"]',root).value='alternate';run();});
    $('[data-action="pixel-random"]',root).addEventListener('click',()=>{$('[data-select="pixel-direction"]',root).value=pick(['horizontal','vertical','diagonal']);$('[data-select="pixel-mode"]',root).value=pick(['luminance','hue','saturation','red','green','blue']);$('[data-select="pixel-order"]',root).value=pick(['ascending','descending','alternate']);$('[data-select="pixel-glitch"]',root).value=pick(['sort','smear','slice','scan','mixed']);$('[data-range="pixel-threshold"]',root).value=String(Math.floor(rand(0,180)));$('[data-range="pixel-disruption"]',root).value=String(Math.floor(rand(70,100)));$('[data-range="pixel-density"]',root).value=String(Math.floor(rand(75,100)));$('[data-range="pixel-chroma"]',root).value=String(Math.floor(rand(30,100)));$('[data-range="pixel-smear"]',root).value=String(Math.floor(rand(30,100)));run();});
    $('[data-action="pixel-export"]',root).addEventListener('click',()=>saveCanvas(canvas,'curioid-pixel-sort.png'));sample();return()=>{disposed=true;loadToken++;runToken++;running=false;original=null;};
  }


function drawPolyhedronStudy(canvas,angles){
  if(!canvas)return;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const width=canvas.width,height=canvas.height,scale=Math.min(width,height)*.43;
  ctx.clearRect(0,0,width,height);ctx.fillStyle='#151719';ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='rgba(255,255,255,.055)';ctx.lineWidth=Math.max(1,width/720);
  for(let x=24*width/720;x<width;x+=32*width/720){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();}
  for(let y=24*width/720;y<height;y+=32*width/720){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();}
  const sx=Math.sin(angles.x),cx=Math.cos(angles.x),sy=Math.sin(angles.y),cy=Math.cos(angles.y),points=[];
  for(const z of [-1,1])for(const y of [-1,1])for(const x of [-1,1]){
    const rx=x*cy-z*sy,rz=x*sy+z*cy,ry=y*cx-rz*sx,rz2=y*sx+rz*cx,k=scale/(2.05-rz2*.28);
    points.push([width/2+rx*k,height/2+ry*k]);
  }
  const faces=[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]];
  faces.forEach((face,index)=>{ctx.beginPath();face.forEach((point,i)=>i?ctx.lineTo(...points[point]):ctx.moveTo(...points[point]));ctx.closePath();ctx.fillStyle=['rgba(220,220,220,.19)','rgba(180,180,180,.14)','rgba(245,245,245,.13)','rgba(130,130,130,.18)','rgba(205,205,205,.12)','rgba(160,160,160,.2)'][index];ctx.fill();ctx.strokeStyle='#c3c6c5';ctx.lineWidth=Math.max(1.5,width/240);ctx.stroke();});
  const edges=[[0,1],[0,2],[0,4],[1,3],[1,5],[2,3],[2,6],[3,7],[4,5],[4,6],[5,7],[6,7]];
  ctx.strokeStyle='#d2d5d4';ctx.lineWidth=Math.max(2,width/240);
  edges.forEach(([a,b])=>{ctx.beginPath();ctx.moveTo(...points[a]);ctx.lineTo(...points[b]);ctx.stroke();});
  ctx.fillStyle='#9da2a1';ctx.font=(Math.max(12,width/55))+'px monospace';ctx.fillText('UNIT VOLUME / 1.000 M³',20*width/720,height-20*width/720);
}

function shapeComposerMarkup(){return projectFrame('Creative tool / 12','Shape Composer','Make a graphic system from geometry, density and controlled disorder. Push the composition to the edge, then keep the useful accident.',`<canvas class="shape-composer-canvas" width="1080" height="760" aria-label="Generative geometric composition"></canvas><section class="polyhedron-study" data-polyhedron-study><div class="polyhedron-study-head"><div><p class="tool-eyebrow">VECTOR WORKSHOP / 3D GEOMETRY</p><h4>Polyhedron Studio</h4><p class="tool-small">Rotate a unit cube, reorient the study and export a clean PNG reference.</p></div><span class="tool-small">8 VERTICES / 12 EDGES / 6 FACES</span></div><canvas class="polyhedron-study-canvas" data-polyhedron-cube width="720" height="440" aria-label="Interactive three-dimensional unit cube; drag to rotate"></canvas><div class="polyhedron-study-controls"><label class="tool-control"><span>Horizontal rotation</span><input type="range" min="0" max="360" value="34" data-polyhedron-rotation aria-label="Horizontal cube rotation"></label><div class="tool-button-row">${action("Reorient cube","polyhedron-reframe",true)}${action("Export 3D study PNG","polyhedron-export")}</div></div><p class="tool-small" data-polyhedron-status role="status" aria-live="polite">UNIT VOLUME / 1.000 M³ · DRAG TO ROTATE</p></section><div class="tool-button-row">${action('New composition','shape-new',true)}${action('Go extreme','shape-extreme')}${action('Save PNG to Vault','shape-export')}</div><p class="tool-small" data-shape-seed>COMPOSITION / 000001</p>`,panel('Composition rules',select('Visual language','shape-style',[['cut','Cut paper'],['technical','Technical drawing'],['soft','Soft sculpture'],['signal','Signal geometry'],['brutal','Brutalist blocks']])+select('Palette','shape-palette',[['mineral','Mineral'],['bruise','Bruise'],['dusk','Dusk'],['sterile','Ceramic'],['signal','Signal']])+range('Elements','shape-count',8,150,88)+range('Symmetry','shape-symmetry',1,16,5)+range('Disorder','shape-chaos',0,100,86)+range('Surface noise','shape-grain',0,100,26)),'The output is original procedural vector-like art rendered locally to Canvas. Export a high-resolution PNG.');}

function bindShapeComposer(root){const canvas=$('.shape-composer-canvas',root),polyCanvas=$('[data-polyhedron-cube]',root),polyRotation=$('[data-polyhedron-rotation]',root),polyStatus=$('[data-polyhedron-status]',root);let seed=319,polyAngles={x:-.42,y:.6},polyDrag=null;
    const redrawPolyhedron=()=>drawPolyhedronStudy(polyCanvas,polyAngles);
    const onPolyRotation=()=>{polyAngles.y=Number(polyRotation.value)*Math.PI/180;redrawPolyhedron();if(polyStatus)polyStatus.textContent='UNIT VOLUME / 1.000 M³ · ROTATION UPDATED';};
    const onPolyPointerDown=e=>{polyDrag={x:e.clientX,y:e.clientY};try{polyCanvas.setPointerCapture(e.pointerId);}catch(_){};};
    const onPolyPointerMove=e=>{if(!polyDrag)return;polyAngles.y+=(e.clientX-polyDrag.x)*.009;polyAngles.x+=(e.clientY-polyDrag.y)*.009;polyDrag={x:e.clientX,y:e.clientY};polyRotation.value=String(Math.round(((polyAngles.y%(Math.PI*2)+Math.PI*2)%(Math.PI*2))*180/Math.PI));redrawPolyhedron();if(polyStatus)polyStatus.textContent='UNIT VOLUME / 1.000 M³ · DRAGGING';};
    const onPolyPointerUp=()=>{polyDrag=null;if(polyStatus)polyStatus.textContent='UNIT VOLUME / 1.000 M³ · DRAG TO ROTATE';};
    polyRotation.addEventListener('input',onPolyRotation);
    polyCanvas.addEventListener('pointerdown',onPolyPointerDown);
    polyCanvas.addEventListener('pointermove',onPolyPointerMove);
    polyCanvas.addEventListener('pointerup',onPolyPointerUp);
    polyCanvas.addEventListener('pointercancel',onPolyPointerUp);
    polyCanvas.addEventListener('lostpointercapture',onPolyPointerUp);
    $('[data-action="polyhedron-reframe"]',root).addEventListener('click',()=>{polyAngles={x:Math.random()*.95-.6,y:Math.random()*Math.PI*2};polyRotation.value=String(Math.round(polyAngles.y*180/Math.PI));redrawPolyhedron();if(polyStatus)polyStatus.textContent='UNIT VOLUME / 1.000 M³ · VIEW REORIENTED';});
    $('[data-action="polyhedron-export"]',root).addEventListener('click',()=>{const output=document.createElement('canvas');output.width=1440;output.height=880;drawPolyhedronStudy(output,polyAngles);saveCanvas(output,'curioid-polyhedron-study.png');});
function draw(target=canvas,high=false){const c=target.getContext('2d'),w=target.width,h=target.height,style=$('[data-select="shape-style"]',root).value,pal=palettes[$('[data-select="shape-palette"]',root).value]||palettes.signal,count=+$('[data-range="shape-count"]',root).value,sym=+$('[data-range="shape-symmetry"]',root).value,chaos=+$('[data-range="shape-chaos"]',root).value/100,grain=+$('[data-range="shape-grain"]',root).value/100;let state=seed>>>0;const r=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};c.fillStyle='#12141b';c.fillRect(0,0,w,h);const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,pal[0]);bg.addColorStop(1,'#12141b');c.globalAlpha=.72;c.fillStyle=bg;c.fillRect(0,0,w,h);c.globalAlpha=1;c.save();c.translate(w/2,h/2);const maxR=Math.min(w,h)*.47;for(let i=0;i<count;i++){const sector=i%sym,angle=sector*Math.PI*2/sym+(r()-.5)*chaos*.6,radius=maxR*(.08+r()*.92),size=Math.min(w,h)*(.018+r()*.13)*(1+chaos*.8),x=Math.cos(angle)*radius+(r()-.5)*chaos*maxR*.28,y=Math.sin(angle)*radius+(r()-.5)*chaos*maxR*.28,rot=r()*Math.PI*2; c.save();c.translate(x,y);c.rotate(rot);const color=pal[Math.floor(r()*pal.length)];c.globalAlpha=.25+r()*.72;c.fillStyle=color;c.strokeStyle=style==='technical'?color:'#11131a';c.lineWidth=1+r()*5;if(style==='technical'){c.beginPath();c.arc(0,0,size*.5,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(-size*1.4,0);c.lineTo(size*1.4,0);c.moveTo(0,-size*1.4);c.lineTo(0,size*1.4);c.stroke();}else if(style==='soft'){c.beginPath();c.ellipse(0,0,size*.7,size*(.35+r()),r()*Math.PI,0,Math.PI*2);c.fill();}else if(style==='brutal'){c.fillRect(-size*.5,-size*.5,size*(.4+r()*1.2),size*(.4+r()*1.2));}else{c.beginPath();const sides=style==='signal'?Math.floor(3+r()*6):Math.floor(3+r()*7);for(let j=0;j<sides;j++){const a=j*Math.PI*2/sides,rr=size*(.35+r()*.9);j?c.lineTo(Math.cos(a)*rr,Math.sin(a)*rr):c.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);}c.closePath();c.fill();}if(style==='cut'&&r()<.38){c.globalCompositeOperation='destination-out';c.beginPath();c.arc(size*.2,size*.15,size*.22,0,Math.PI*2);c.fill();c.globalCompositeOperation='source-over';}c.restore();}c.restore();if(grain){let s=seed;for(let i=0;i<w*h*grain*.008;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;const x=s/4294967296*w;s=(Math.imul(s,1664525)+1013904223)>>>0;const y=s/4294967296*h;c.fillStyle=(s&1)?'rgba(255,255,255,.12)':'rgba(0,0,0,.22)';c.fillRect(x,y,1,1);}}c.strokeStyle='rgba(255,255,255,.22)';c.lineWidth=2;c.strokeRect(18,18,w-36,h-36);}
    function redraw(){draw();}$('[data-action="shape-new"]',root).addEventListener('click',()=>{seed=Math.floor(Math.random()*9999999);$('[data-shape-seed]',root).textContent='COMPOSITION / '+String(seed).padStart(6,'0');redraw();});$('[data-action="shape-extreme"]',root).addEventListener('click',()=>{seed=Math.floor(Math.random()*9999999);$('[data-range="shape-count"]',root).value='150';$('[data-range="shape-chaos"]',root).value='100';$('[data-range="shape-grain"]',root).value='88';$('[data-range="shape-symmetry"]',root).value='13';$('[data-select="shape-style"]',root).value=pick(['cut','signal','brutal']);redraw();});['shape-count','shape-symmetry','shape-chaos','shape-grain'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',redraw));['shape-style','shape-palette'].forEach(k=>$(`[data-select="${k}"]`,root).addEventListener('change',redraw));$('[data-action="shape-export"]',root).addEventListener('click',()=>{const out=document.createElement('canvas');out.width=1800;out.height=1267;draw(out,true);saveCanvas(out,'curioid-shape-composition.png');});redraw();redrawPolyhedron();return()=>{polyRotation.removeEventListener('input',onPolyRotation);polyCanvas.removeEventListener('pointerdown',onPolyPointerDown);polyCanvas.removeEventListener('pointermove',onPolyPointerMove);polyCanvas.removeEventListener('pointerup',onPolyPointerUp);polyCanvas.removeEventListener('pointercancel',onPolyPointerUp);polyCanvas.removeEventListener('lostpointercapture',onPolyPointerUp);};}

function iconSetMarkup(){return projectFrame('Creative tool / 13','Icon Set Studio','Generate a distinct family of original interface symbols. Each family shares a visual grammar, but the shapes, cuts, joints and little irregularities change with the seed.',`<div class="icon-set-grid" data-icon-grid></div><div class="tool-button-row">${action('Generate new icon family','icons-random',true)}${action('Save SVG sprite to Vault','icons-export')}${action('Copy symbol usage','icons-copy')}</div><p class="tool-small" data-icon-status>12 original symbols · seed 0007</p>`,panel('Icon construction',select('Visual language','icon-style',[['round','Rounded instrument'],['square','Technical / modular'],['solid','Solid stamps'],['double','Double-line'],['organic','Organic cutouts'],['architectural','Architectural']])+range('Stroke weight','icon-stroke',1,5,2,' px')+range('Shape complexity','icon-complexity',1,10,6)+range('Irregularity','icon-irregularity',0,100,38,'%')+range('Grid size','icon-grid-size',20,48,32)+`<label class="tool-control"><span>Ink color</span><input type="color" data-icon-color value="#d6ff69"></label><label class="tool-check"><input type="checkbox" data-icon-background checked> Show icon tile backgrounds</label>`),'Every regenerate action creates a new set of original vector shapes. Download the sprite and reuse individual symbols in your own interface.');}

function bindIconSet(root){
    const grid=$('[data-icon-grid]',root),names=['threshold','hinge','witness','orbit','relay','seed-vault','fold','drift','signal','well','archive','passage'];let seed=7,generated=[];
    function randomFactory(start){let s=start>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
    function shape(name,index,r,style,complex,irregular){const cx=12+(r()-.5)*irregular*4,cy=12+(r()-.5)*irregular*4,rot=(r()-.5)*irregular*80,points=4+Math.round(complex*.85),base=4+r()*2,outer=8+r()*3,pts=[];for(let i=0;i<points*2;i++){const a=i/(points*2)*Math.PI*2-Math.PI/2,rad=i%2?base:outer*(.7+r()*.35);pts.push(`${(12+Math.cos(a)*rad).toFixed(2)},${(12+Math.sin(a)*rad).toFixed(2)}`);}const poly=pts.join(' '),stroke=style==='solid'?'none':(style==='double'?'#baa7ff':'currentColor'),fill=style==='solid'?'currentColor':'none',cap=style==='square'?'square':'round',join=style==='square'?'miter':'round';
      const forms=[
        `<polygon points="${poly}"/><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${base*.42}"/>`,
        `<path d="M4 20V${4+r()*5}Q12 ${-1+r()*5} 20 ${4+r()*5}V20 M7 20V10Q12 5 17 10V20"/><path d="M12 8v9"/>`,
        `<path d="M3 ${cy}Q${cx} ${-2+r()*6} 21 ${cy}Q${cx} ${26-r()*5} 3 ${cy}Z"/><path d="M${cx} 5v14"/><circle cx="${cx}" cy="${cy}" r="${base*.55}"/>`,
        `<ellipse cx="12" cy="12" rx="${outer}" ry="${base+2}" transform="rotate(${rot} 12 12)"/><ellipse cx="12" cy="12" rx="${base+2}" ry="${outer}" transform="rotate(${-rot} 12 12)"/><circle cx="12" cy="12" r="${base*.33}"/>`,
        `<path d="M3 7Q8 2 12 8T21 7 M3 17Q8 22 12 16T21 17"/><path d="M${cx} 3v18"/>`,
        `<path d="M12 2C5 7 4 15 12 22C20 15 19 7 12 2Z"/><path d="M12 5v14M7 12h10"/>`,
        `<path d="M4 4h16v16H4z"/><path d="M4 12h16M12 4v16"/><path d="M7 7l10 10"/>`,
        `<path d="M3 18Q5 4 12 8T21 5M3 21Q11 16 21 18"/><circle cx="${cx}" cy="${cy}" r="${base*.55}"/>`,
        `<path d="M4 19V9l8-6 8 6v10z"/><path d="M8 19v-6h8v6M12 3v7"/>`,
        `<circle cx="12" cy="12" r="${outer}"/><path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="${base*.6}"/>`,
        `<path d="M3 6h18v4H3zM5 10v11h14V10M9 14h6"/><path d="M${cx} 3v3"/>`,
        `<path d="M4 21V4h8q7 0 7 6t-7 6H9v5"/><path d="M14 16l6 5"/>`
      ];let adorn='';for(let i=0;i<Math.ceil(complex/2);i++){const a=r()*Math.PI*2,rad=4+r()*7,x=12+Math.cos(a)*rad,y=12+Math.sin(a)*rad;adorn+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${.35+r()*1.2}" fill="currentColor"/>`;}const notch=irregular>.35&&r()<irregular?`<path d="M${(2+r()*5).toFixed(1)} 3l${(6+r()*4).toFixed(1)} 4" stroke="#15151c" stroke-width="${1+irregular*3}"/>`:'';return `<g transform="rotate(${rot.toFixed(1)} 12 12)" fill="${fill}" stroke="${stroke}" stroke-width="${style==='solid'?0:1+complex*.22}" stroke-linecap="${cap}" stroke-linejoin="${join}">${forms[index%forms.length]}${adorn}${notch}</g>`;
    }
    function iconShapeNodes(markup,weight){
      const parsed=new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`,'image/svg+xml');
      if(parsed.querySelector('parsererror')||parsed.documentElement.localName!=='svg')throw new Error('Generated icon could not be parsed.');
      const allowed=new Set(['g','path','circle','ellipse','polygon']),numeric=new Set(['cx','cy','r','rx','ry','stroke-width']);
      const root=document.createDocumentFragment();
      const copy=(source,parent)=>{
        if(!allowed.has(source.localName))throw new Error('Generated icon contains an unsupported SVG node.');
        const node=document.createElementNS('http://www.w3.org/2000/svg',source.localName);
        for(const attribute of source.attributes){const name=attribute.name,value=attribute.value;
          if(numeric.has(name)){if(!/^-?\d+(?:\.\d+)?$/.test(value))throw new Error('Generated icon contains an invalid number.');if(name==='stroke-width')node.setAttribute(name,String(weight));else node.setAttribute(name,value);}
          else if(name==='d'){if(!/^[0-9MmLlHhVvCcQqSsTtAaZz ,.+-]+$/.test(value))throw new Error('Generated icon contains an invalid path.');node.setAttribute(name,value);}
          else if(name==='points'){if(!/^[0-9., +\-]+$/.test(value))throw new Error('Generated icon contains invalid polygon points.');node.setAttribute(name,value);}
          else if(name==='transform'){if(!/^rotate\(-?\d+(?:\.\d+)? 12 12\)$/.test(value))throw new Error('Generated icon contains an invalid transform.');node.setAttribute(name,value);}
          else if(name==='fill'||name==='stroke'){if(!['none','currentColor','#baa7ff','#15151c'].includes(value))throw new Error('Generated icon contains an invalid paint value.');node.setAttribute(name,value);}
          else if(name==='stroke-linecap'){if(!['round','square'].includes(value))throw new Error('Generated icon contains an invalid line cap.');node.setAttribute(name,value);}
          else if(name==='stroke-linejoin'){if(!['round','miter'].includes(value))throw new Error('Generated icon contains an invalid line join.');node.setAttribute(name,value);}
          else throw new Error('Generated icon contains an unsupported SVG attribute.');
        }
        for(const child of source.children)copy(child,node);
        if(source.localName==='g'&&node.hasAttribute('stroke'))node.setAttribute('stroke-width',String(weight));
        parent.appendChild(node);
      };
      for(const child of parsed.documentElement.children)copy(child,root);
      return root;
    }
    function build(){
      const style=$('[data-select="icon-style"]',root).value,weight=clamp(+$('[data-range="icon-stroke"]',root).value,1,5),complex=clamp(+$('[data-range="icon-complexity"]',root).value,1,10),irregular=clamp(+$('[data-range="icon-irregularity"]',root).value,0,100)/100,size=clamp(+$('[data-range="icon-grid-size"]',root).value,20,48),rawColor=$('[data-icon-color]',root).value,color=/^#[0-9a-f]{6}$/i.test(rawColor)?rawColor:'#d6ff69',background=$('[data-icon-background]',root).checked,random=randomFactory(seed);
      generated=names.map((name,index)=>shape(name,index,random,style,complex,irregular));
      const fragment=document.createDocumentFragment();
      names.forEach((name,index)=>{const item=document.createElement('div');item.className='icon-set-item';if(!background){item.style.background='transparent';item.style.borderColor='transparent';}
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('role','img');icon.setAttribute('aria-label',name);icon.style.color=color;icon.style.width=`min(100%, ${size*1.45}px)`;
        icon.appendChild(iconShapeNodes(generated[index],weight));const label=document.createElement('small');label.textContent=name;item.append(icon,label);fragment.appendChild(item);
      });
      grid.replaceChildren(fragment);$('[data-icon-status]',root).textContent=`12 original symbols · seed ${String(seed).padStart(6,'0')} · ${style} · irregularity ${Math.round(irregular*100)}%`;
    }
    ['icon-style','icon-color','icon-background','icon-stroke','icon-grid-size','icon-complexity','icon-irregularity'].forEach(k=>{const el=k==='icon-style'?$(`[data-select="${k}"]`,root):k==='icon-stroke'||k==='icon-grid-size'||k==='icon-complexity'||k==='icon-irregularity'?$(`[data-range="${k}"]`,root):k==='icon-color'?$('[data-icon-color]',root):$('[data-icon-background]',root);el.addEventListener('input',build);el.addEventListener('change',build);});
    $('[data-action="icons-random"]',root).addEventListener('click',()=>{seed=Math.floor(Math.random()*999999);$('[data-icon-color]',root).value=pick(['#d6ff69','#baa7ff','#ff9cba','#85e6da','#f0d7a8','#ff784f']);$('[data-select="icon-style"]',root).value=pick(['round','square','solid','double','organic','architectural']);$('[data-range="icon-complexity"]',root).value=String(Math.floor(rand(4,10)));$('[data-range="icon-irregularity"]',root).value=String(Math.floor(rand(22,90)));build();});
    $('[data-action="icons-export"]',root).addEventListener('click',()=>{const rawColor=$('[data-icon-color]',root).value,color=/^#[0-9a-f]{6}$/i.test(rawColor)?rawColor:'#d6ff69',weight=clamp(+$('[data-range="icon-stroke"]',root).value,1,5),sprite=document.createElementNS('http://www.w3.org/2000/svg','svg'),defs=document.createElementNS('http://www.w3.org/2000/svg','defs');sprite.setAttribute('xmlns','http://www.w3.org/2000/svg');sprite.setAttribute('width','24');sprite.setAttribute('height','24');sprite.setAttribute('viewBox','0 0 24 24');sprite.appendChild(defs);names.forEach((name,index)=>{const symbol=document.createElementNS('http://www.w3.org/2000/svg','symbol');symbol.setAttribute('id',`curioid-${name}`);symbol.setAttribute('viewBox','0 0 24 24');const group=document.createElementNS('http://www.w3.org/2000/svg','g');group.setAttribute('color',color);group.appendChild(iconShapeNodes(generated[index],weight));symbol.appendChild(group);defs.appendChild(symbol);});const output=new XMLSerializer().serializeToString(sprite);downloadBlob(new Blob([output],{type:'image/svg+xml'}),'curioid-icon-sprite.svg');});
    $('[data-action="icons-copy"]',root).addEventListener('click',async()=>{const text=names.map(n=>`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><use href="curioid-icon-sprite.svg#curioid-${n}" /></svg>`).join('\n');try{await curioidClipboard.writeText(text);toast(null,'Symbol usage copied.');}catch(_){downloadBlob(new Blob([text],{type:'text/plain'}),'curioid-icon-usage.html');}});build();return()=>{};
  }

function printRoomMarkup(){return projectFrame('Creative tool / 14','Print Room','Turn an ordinary image into a print-room experiment. Try layered inks, photocopy grain, halftone dots and misregistered plates. Images stay on your device.',`<div class="tool-canvas-wrap art-canvas-wrap"><canvas class="tool-canvas print-room-canvas" width="640" height="427" aria-label="Print treatment preview"></canvas></div><div class="tool-button-row">${action('Load sample image','print-sample',true)}${action('Export print PNG','print-export')}</div><label class="tool-control"><span>Choose local image</span><input type="file" data-print-file accept="image/*"></label><p class="tool-small" data-print-status>Using a generated sample plate.</p>`,panel('Print process',select('Process','print-process',[['riso','Risograph'],['halftone','Halftone'],['photocopy','Photocopy'],['threshold','Hard threshold'],['offset','Offset registration'],['newsprint','Old newsprint']])+range('Process strength','print-strength',0,100,78,'%')+range('Dot size','print-dot',2,18,7,' px')+range('Plate misalignment','print-offset',0,100,42,'%')+range('Paper wear','print-wear',0,100,35,'%')),'Images are processed locally using Canvas. The selected file is never uploaded.');}

function bindPrintRoom(root){
    const canvas=$('.print-room-canvas',root),ctx=canvas.getContext('2d',{willReadFrequently:true}),status=$('[data-print-status]',root);let source=null,loadToken=0,disposed=false,drawRaf=0;
    function sample(){const c=document.createElement('canvas');c.width=960;c.height=640;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,960,640);g.addColorStop(0,'#d6ff69');g.addColorStop(.48,'#baa7ff');g.addColorStop(1,'#ff9cba');x.fillStyle=g;x.fillRect(0,0,960,640);x.fillStyle='#1a1a22';x.beginPath();x.arc(345,310,160,0,Math.PI*2);x.fill();x.fillStyle='#f0d7a8';x.beginPath();x.arc(620,260,110,0,Math.PI*2);x.fill();x.fillStyle='#11131a';x.font='bold 64px Georgia';x.fillText('SOMEWHERE',65,560);source=c;status.textContent='Generated sample plate.';draw();}
    function draw(target=canvas){
      if(disposed||!source)return;
      const renderCtx=target===canvas?ctx:target.getContext('2d',{willReadFrequently:true});
      if(!renderCtx)return;
      const width=target.width,height=target.height,process=$('[data-select="print-process"]',root).value,strength=+$('[data-range="print-strength"]',root).value/100,dot=+$('[data-range="print-dot"]',root).value,offset=+$('[data-range="print-offset"]',root).value/100,wear=+$('[data-range="print-wear"]',root).value/100;
      renderCtx.fillStyle='#eee8d9';renderCtx.fillRect(0,0,width,height);
      const sw=source.width,sh=source.height,scale=Math.min(width/sw,height/sh),dw=sw*scale,dh=sh*scale,dx=(width-dw)/2,dy=(height-dh)/2;
      renderCtx.drawImage(source,dx,dy,dw,dh);
      let im;try{im=renderCtx.getImageData(0,0,width,height);}catch(_){status.textContent='Image processing is unavailable for this image.';return;}
      const d=im.data;
      for(let i=0;i<d.length;i+=4){
        const r=d[i],g=d[i+1],b=d[i+2],l=.2126*r+.7152*g+.0722*b;
        if(process==='threshold'){const v=l<128?20:238;d[i]=d[i]*(1-strength)+v*strength;d[i+1]=d[i+1]*(1-strength)+v*strength;d[i+2]=d[i+2]*(1-strength)+v*strength;}
        else if(process==='photocopy'){const v=clamp((l-128)*(1+strength*3)+128,0,255);d[i]=d[i+1]=d[i+2]=v;}
        else if(process==='riso'){d[i]=clamp(r*1.12+g*.12,0,255);d[i+1]=clamp(g*.94+b*.1,0,255);d[i+2]=clamp(b*1.15+r*.08,0,255);}
        else if(process==='newsprint'){const v=Math.round(l/(24+strength*36))*(24+strength*36);d[i]=v*.96;d[i+1]=v*.91;d[i+2]=v*.82;}
        else if(process==='offset'){d[i]=clamp(r+strength*55,0,255);d[i+1]=clamp(g-strength*30,0,255);d[i+2]=clamp(b+strength*35,0,255);}
        if(wear&&Math.random()<wear*.0007){d[i]*=.45;d[i+1]*=.45;d[i+2]*=.45;}
      }
      renderCtx.putImageData(im,0,0);
      // Reuse the already modified ImageData for halftone sampling. A second
      // getImageData would force another full-canvas readback from the renderer.
      if(process==='halftone'||process==='newsprint'||process==='riso'){
        const sampleData=d;renderCtx.fillStyle=process==='riso'?'rgba(18,26,32,.38)':'rgba(15,15,19,.5)';
        for(let y=0;y<height;y+=dot*2)for(let x=0;x<width;x+=dot*2){const i=(y*width+x)*4,l=(sampleData[i]+sampleData[i+1]+sampleData[i+2])/3,rad=(1-l/255)*dot*(.35+strength);if(rad>.5){renderCtx.beginPath();renderCtx.arc(x,y,rad,0,Math.PI*2);renderCtx.fill();}}
      }
      if(process==='offset'&&offset){renderCtx.save();renderCtx.globalCompositeOperation='screen';renderCtx.globalAlpha=offset*.3;renderCtx.drawImage(target,offset*22,-offset*9);renderCtx.restore();}
      if(wear){renderCtx.fillStyle=`rgba(30,22,28,${wear*.08})`;renderCtx.fillRect(0,0,width,height);renderCtx.strokeStyle=`rgba(40,30,25,${wear*.34})`;renderCtx.lineWidth=wear*9;renderCtx.strokeRect(8,8,width-16,height-16);}
    }
    function scheduleDraw(){if(disposed||drawRaf)return;drawRaf=requestAnimationFrame(()=>{drawRaf=0;draw();});}
    $('[data-action="print-sample"]',root).addEventListener('click',()=>{loadToken++;sample();});
    $('[data-action="print-export"]',root).addEventListener('click',()=>{const output=document.createElement('canvas');output.width=960;output.height=640;draw(output);saveCanvas(output,'curioid-print-room.png');});
    $('[data-print-file]',root).addEventListener('change',/** @param {CurioidDOMEvent} e */ async e=>{const input=e.target,f=input.files?.[0];input.value='';if(!f)return;const token=++loadToken;try{status.textContent='Preparing local image…';const result=await decodeLocalImage(f,1400);if(disposed||token!==loadToken)return;source=result.canvas;const note=formatImageImportNote(result);status.textContent=`Loaded ${f.name} locally · ${result.width} × ${result.height} · preview optimized.${note?' · '+note:''}`;scheduleDraw();}catch(error){if(!disposed&&token===loadToken)status.textContent=error.message||'That image could not be opened.';}});
    ['print-strength','print-dot','print-offset','print-wear'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',scheduleDraw));$('[data-select="print-process"]',root).addEventListener('change',scheduleDraw);sample();return()=>{disposed=true;loadToken++;if(drawRaf)cancelAnimationFrame(drawRaf);source=null;};
  }

function posterPressMarkup(){return projectFrame('Creative tool / 15','Poster Press','Build a finished poster from a few words, a strong layout and a graphic mark. Keep it restrained or push it until the type nearly loses its footing.',`<div class="tool-canvas-wrap art-canvas-wrap"><canvas class="tool-canvas poster-press-canvas" width="1000" height="1400" aria-label="Poster preview"></canvas></div><div class="tool-button-row">${action('New arrangement','poster-new',true)}${action('Randomize copy','poster-copy')}${action('Export poster PNG','poster-export')}</div>`,panel('Poster copy',`<label class="tool-control"><span>Main title</span><input type="text" data-poster-title maxlength="42" value="THE QUIET MACHINE"></label><label class="tool-control"><span>Secondary line</span><input type="text" data-poster-sub maxlength="70" value="A manual for listening to unfinished things"></label><label class="tool-control"><span>Small print</span><input type="text" data-poster-foot maxlength="70" value="FIELD NOTES · EDITION 08 · 03:17 AM"></label>`)+panel('Composition',select('Layout','poster-layout',[['editorial','Editorial'],['brutal','Brutalist'],['orbit','Orbital'],['gallery','Gallery notice'],['catalogue','Technical catalogue']])+select('Palette','poster-palette',[['mineral','Mineral'],['bruise','Bruise'],['dusk','Dusk'],['signal','Signal'],['paper','Paper and ink'],['ultraviolet','Ultraviolet'],['toxic','Toxic'],['infrared','Infrared'],['archive','Archive'],['abyss','Abyss'],['candy','Candy glass'],['oxidized','Oxidized'],['lunar','Lunar'],['fever','Fever'],['sediment','Sediment'],['custom','Color Lab palette']])+select('Typeface mood','poster-type',[['sans','Modern grotesk'],['serif','Editorial serif'],['mono','Technical mono']])+range('Distortion','poster-distortion',0,100,32,'%')+range('Texture','poster-texture',0,100,24,'%')),'Create poster artwork locally, then export a large PNG ready for further editing.');}

function bindPosterPress(root){const canvas=$('.poster-press-canvas',root);let seed=77;const handoff=pendingPosterPaletteHandoff;pendingPosterPaletteHandoff=null;const freshHandoff=handoff&&Number.isFinite(handoff.createdAt)&&Date.now()-handoff.createdAt>=0&&Date.now()-handoff.createdAt<30000;const customPalette=freshHandoff&&Array.isArray(handoff.colors)&&handoff.colors.length===4&&handoff.colors.every(value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))?handoff.colors.map(value=>value.toLowerCase()):null;const customOption=$('[data-select="poster-palette"] option[value="custom"]',root);if(customOption)customOption.disabled=!customPalette;if(customPalette)$('[data-select="poster-palette"]',root).value='custom';function paint(target=canvas){const c=target.getContext('2d'),w=target.width,h=target.height,layout=$('[data-select="poster-layout"]',root).value,palKey=$('[data-select="poster-palette"]',root).value,pal=palKey==='custom'&&customPalette?customPalette:palKey==='paper'?['#eee7d8','#181820','#b6a5c7','#9e7bb8']:palettes[palKey]||palettes.mineral,type=$('[data-select="poster-type"]',root).value,dist=+$('[data-range="poster-distortion"]',root).value/100,texture=+$('[data-range="poster-texture"]',root).value/100,title=$('[data-poster-title]',root).value||'UNTITLED',sub=$('[data-poster-sub]',root).value||'',foot=$('[data-poster-foot]',root).value||'';let s=seed;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};c.fillStyle=pal[0];c.fillRect(0,0,w,h);const ink=pal[1],accent=pal[2],accent2=pal[3]||pal[0];c.fillStyle=ink;c.fillRect(w*.055,h*.045,w*.89,h*.91);c.save();c.translate(w*.095,h*.08);const ww=w*.81,hh=h*.84;c.strokeStyle=accent;c.lineWidth=2;c.strokeRect(0,0,ww,hh);if(layout==='orbit'){c.strokeStyle=accent2;c.lineWidth=4;for(let i=0;i<7;i++){c.beginPath();c.ellipse(ww*.56,hh*.42,ww*(.13+i*.055),hh*(.07+i*.033),rnd()*.4,0,Math.PI*2);c.stroke();}c.fillStyle=accent;c.beginPath();c.arc(ww*.56,hh*.42,ww*.055,0,Math.PI*2);c.fill();}else if(layout==='brutal'){c.fillStyle=accent;c.fillRect(ww*.47,hh*.04,ww*.5,hh*.48);c.fillStyle=accent2;c.fillRect(ww*.03,hh*.62,ww*.3,hh*.25);}else if(layout==='gallery'){c.fillStyle=accent2;c.beginPath();c.arc(ww*.55,hh*.39,ww*.22,0,Math.PI*2);c.fill();c.fillStyle=ink;c.fillRect(ww*.48,hh*.12,ww*.12,hh*.54);}else if(layout==='catalogue'){c.strokeStyle=accent2;for(let i=0;i<14;i++){c.beginPath();c.moveTo(ww*.48+i*4,hh*.08);c.lineTo(ww*.48+i*4,hh*.58);c.stroke();}c.fillStyle=accent;c.fillRect(ww*.04,hh*.08,ww*.28,hh*.5);}else{c.fillStyle=accent2;c.beginPath();c.moveTo(ww*.05,hh*.08);c.lineTo(ww*.91,hh*.2);c.lineTo(ww*.75,hh*.56);c.lineTo(ww*.13,hh*.49);c.closePath();c.fill();}
      const font=type==='serif'?'Georgia,serif':type==='mono'?'monospace':'Arial,sans-serif';c.fillStyle=type==='serif'?pal[0]:'#f3f0e8';c.textBaseline='top';c.save();c.beginPath();c.rect(0,0,ww,hh);c.clip();const titleTop=layout==='gallery'?hh*.55:hh*.52,titleHeight=hh*.25,titleFit=fitCanvasTextBlock(c,title.toUpperCase(),{fontFamily:font,fontWeight:'900',fontSize:Math.min(ww*.14,hh*.12),minFontSize:Math.max(18,hh*.045),maxWidth:ww*.9,maxHeight:titleHeight,lineHeightRatio:1.02,maxLines:5});c.font=`900 ${titleFit.fontSize}px ${font}`;titleFit.lines.forEach((line,index)=>{c.save();c.translate((rnd()-.5)*dist*ww*.045,(rnd()-.5)*dist*hh*.02);c.rotate((rnd()-.5)*dist*.035);c.fillText(line,ww*.03,titleTop+index*titleFit.lineHeight);c.restore();});const detailFamily=type==='mono'?'monospace':'Arial,sans-serif',subFit=fitCanvasTextBlock(c,sub.toUpperCase(),{fontFamily:detailFamily,fontWeight:'400',fontSize:Math.max(17,titleFit.fontSize*.24),minFontSize:10,maxWidth:ww*.9,maxHeight:hh*.09,lineHeightRatio:1.15,maxLines:2}),subTop=Math.min(hh*.83,titleTop+titleFit.height+hh*.035);c.fillStyle=accent2;c.font=`400 ${subFit.fontSize}px ${detailFamily}`;subFit.lines.forEach((line,index)=>c.fillText(line,ww*.03,subTop+index*subFit.lineHeight));const footFit=fitCanvasTextBlock(c,foot.toUpperCase(),{fontFamily:'monospace',fontWeight:'400',fontSize:Math.max(12,titleFit.fontSize*.14),minFontSize:8,maxWidth:ww*.9,maxHeight:hh*.045,lineHeightRatio:1.1,maxLines:2});c.fillStyle=pal[0];c.font=`400 ${footFit.fontSize}px monospace`;footFit.lines.forEach((line,index)=>c.fillText(line,ww*.03,hh*.925+index*footFit.lineHeight));c.restore();if(texture){for(let i=0;i<w*h*texture*.002;i++){c.fillStyle=rnd()>.5?'rgba(255,255,255,.14)':'rgba(0,0,0,.17)';c.fillRect(rnd()*ww,rnd()*hh,1+rnd()*3,1+rnd()*3);}}c.restore();}
    const renderer=fitCanvas(canvas,()=>paint(),false);function redraw(){renderer.redraw();}['poster-title','poster-sub','poster-foot'].forEach(k=>$(`[data-${k}]`,root).addEventListener('input',redraw));['poster-layout','poster-palette','poster-type'].forEach(k=>$(`[data-select="${k}"]`,root).addEventListener('change',redraw));['poster-distortion','poster-texture'].forEach(k=>$(`[data-range="${k}"]`,root).addEventListener('input',redraw));$('[data-action="poster-new"]',root).addEventListener('click',()=>{seed=Math.floor(rand(1,999999));redraw();});$('[data-action="poster-copy"]',root).addEventListener('click',()=>{const titles=['A MAP OF QUIET THINGS','THE LAST WEATHER REPORT','NOTHING HAS BEEN MOVED','THE SHAPE OF A RETURN','INSTRUCTIONS FOR AN EMPTY ROOM'];const subs=['A field guide to places just out of reach','Notes from the department of ordinary anomalies','A small catalogue of things that almost happened'];$('[data-poster-title]',root).value=pick(titles);$('[data-poster-sub]',root).value=pick(subs);$('[data-poster-foot]',root).value='CURIOID · FIELD OFFICE / '+String(Math.floor(rand(1,99))).padStart(2,'0');redraw();});$('[data-action="poster-export"]',root).addEventListener('click',()=>{const out=document.createElement('canvas');out.width=2000;out.height=2800;paint(out);saveCanvas(out,'curioid-poster.png');});redraw();return()=>renderer.stop();}

  const COLOR_LAB_MODES = [
    {id:'color-alchemist',label:'Color Alchemist',icon:'◍',module:[colorMarkup,bindColor]},
    {id:'palette-extractor',label:'Palette Extractor',icon:'◒'},
    {id:'gradient-atlas',label:'Gradient Atlas',icon:'◓'}
  ];
  const COMPOSITION_STUDIO_MODES = [
    {id:'layout-composer',label:'Layout Composer',icon:'▤',module:[layoutMarkup,bindLayout]},
    {id:'type-foundry',label:'Type Foundry',icon:'Aa'},
    {id:'poster-press',label:'Poster Press',icon:'▣'}
  ];
  const VECTOR_WORKSHOP_MODES = [
    {id:'vector-mark-studio',label:'Vector Mark Studio',icon:'◇',module:[vectorMarkup,bindVector]},
    {id:'shape-composer',label:'Shape Composer',icon:'△'},
    {id:'icon-set-studio',label:'Icon Set Studio',icon:'⌘'}
  ];
  const IMAGE_LAB_MODES = [
    {id:'texture-press',label:'Texture Press',icon:'▧',module:[textureMarkup,bindTexture]},
    {id:'strata-loom',label:'Strata Loom',icon:'▥'},
    {id:'pattern-engine',label:'Pattern Engine',icon:'▦'},
    {id:'afterimage-studio',label:'Afterimage Studio',icon:'▤'},
    {id:'pixel-sort-lab',label:'Pixel Sort Lab',icon:'▥'},
    {id:'print-room',label:'Print Room',icon:'▱'}
  ];
  function colorLabMarkup(){return curioidWorkspaceMarkup({kicker:'CREATIVE WORKSPACE / COLOR',title:'Color Lab',description:'Build a color system from a single idea: compose harmonies, extract palettes from images, then shape gradients for the final surface.',modes:COLOR_LAB_MODES});}
  function compositionStudioMarkup(){return curioidWorkspaceMarkup({kicker:'CREATIVE WORKSPACE / COMPOSITION',title:'Composition Studio',description:'One place to shape a finished graphic: arrange a layout, tune the typography and finish it as a poster.',modes:COMPOSITION_STUDIO_MODES});}
  function vectorWorkshopMarkup(){return curioidWorkspaceMarkup({kicker:'CREATIVE WORKSPACE / VECTOR',title:'Vector Workshop',description:'Create a visual language from geometry: build identity marks, modular shapes and a consistent icon family.',modes:VECTOR_WORKSHOP_MODES});}
  function imageLabAssetShelfMarkup(){return `<details class="curioid-image-asset-shelf" data-image-asset-shelf><summary>SHARED IMAGE ASSETS <span>LOCAL KERNEL LIBRARY</span></summary><div class="curioid-image-asset-body"><p>Import an image once, inspect its provenance, or create a smaller thumbnail for reuse. Files stay in this browser; nothing is uploaded.</p><div class="curioid-image-asset-import"><label class="tool-control"><span>Import image into Image Lab</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" data-image-asset-file></label><button type="button" class="tool-button" data-image-asset-refresh>Refresh library</button></div><div class="curioid-image-asset-actions"><label class="tool-control"><span>Selected image asset</span><select data-image-asset-select aria-label="Select an Image Lab image asset"><option value="">Loading local image assets…</option></select></label><button type="button" class="tool-button" data-image-asset-inspect disabled>Inspect</button><button type="button" class="tool-button primary" data-image-asset-thumbnail disabled>Create thumbnail</button></div><pre class="curioid-image-asset-report" data-image-asset-report role="status" aria-live="polite">Your Image Lab asset shelf is ready. Import or select a local image to begin.</pre></div></details>`;}
  function imageLabMarkup(){return curioidWorkspaceMarkup({kicker:'CREATIVE WORKSPACE / IMAGE',title:'Image Lab',description:'A local image and material workbench: generate textures, weave patterns, distort pixels, process photographs and prepare print finishes.',modes:IMAGE_LAB_MODES,afterStage:imageLabAssetShelfMarkup()});}
  function bindColorLab(root,api){return curioidBindWorkspace(root,COLOR_LAB_MODES,'color-alchemist',api);}
  function bindCompositionStudio(root,api){return curioidBindWorkspace(root,COMPOSITION_STUDIO_MODES,'layout-composer',api);}
  function bindVectorWorkshop(root,api){return curioidBindWorkspace(root,VECTOR_WORKSHOP_MODES,'vector-mark-studio',api);}
  function bindImageLab(root,api){const cleanupWorkspace=curioidBindWorkspace(root,IMAGE_LAB_MODES,'texture-press',api);const cleanupAssets=bindImageLabAssetShelf(root,api);return()=>{cleanupAssets();cleanupWorkspace();};}

  function bindImageLabAssetShelf(root,api={}){
    const shelf=root?.querySelector('[data-image-asset-shelf]');if(!shelf)return()=>{};
    const fileInput=shelf.querySelector('[data-image-asset-file]'),select=shelf.querySelector('[data-image-asset-select]'),report=shelf.querySelector('[data-image-asset-report]');
    const inspectButton=shelf.querySelector('[data-image-asset-inspect]'),thumbnailButton=shelf.querySelector('[data-image-asset-thumbnail]'),refreshButton=shelf.querySelector('[data-image-asset-refresh]');
    const owner='texture-press';let disposed=false,request=0,selectedId='';
    const show=(message)=>{if(report)report.textContent=String(message||'');};
    const setBusy=(busy)=>{if(refreshButton)refreshButton.disabled=busy;if(fileInput)fileInput.disabled=busy;};
    const current=()=>!disposed&&root.isConnected;
    async function refresh(preferredId=''){
      const token=++request;if(!current()||!select)return;setBusy(true);show('Refreshing local Image Lab assets…');
      try{
        if(!window.CurioidKernel?.listArtifacts)throw new Error('The local Kernel artifact library is unavailable.');
        const records=await window.CurioidKernel.listArtifacts({sourceExperienceId:owner,limit:150});if(!current()||token!==request)return;
        select.replaceChildren();const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent=records.length?'Choose an Image Lab image…':'No Image Lab images yet';select.appendChild(placeholder);
        for(const item of records){if(!String(item.mediaType||item.type||'').startsWith('image/'))continue;const option=document.createElement('option');option.value=item.id;const bytes=Number(item.size)||0;const size=bytes>=1048576?`${(bytes/1048576).toFixed(1)} MB`:`${Math.max(1,Math.round(bytes/1024))} KB`;option.textContent=`${item.title||'Untitled image'} · ${item.mediaType||item.type} · ${size}`;select.appendChild(option);}
        const valid=[...select.options].some(option=>option.value===preferredId)||[...select.options].some(option=>option.value===selectedId);
        selectedId=valid?(preferredId&&[...select.options].some(option=>option.value===preferredId)?preferredId:selectedId):'';select.value=selectedId;
        if(inspectButton)inspectButton.disabled=!selectedId;if(thumbnailButton)thumbnailButton.disabled=!selectedId;
        show(`${select.options.length-1} local Image Lab image${select.options.length===2?'':'s'} found. Choose an item, then inspect it or create a thumbnail. The list reads metadata only.`);
      }catch(error){if(current()&&token===request)show(error?.message||'Could not read the Image Lab asset library.');}
      finally{if(current()&&token===request)setBusy(false);}
    }
    function onSelect(){selectedId=select?.value||'';if(inspectButton)inspectButton.disabled=!selectedId;if(thumbnailButton)thumbnailButton.disabled=!selectedId;show(selectedId?'Image selected. Choose Inspect or Create thumbnail to run a shared service.':'Choose an image asset.');}
    async function inspect(){const id=select?.value||'';if(!id)return;selectedId=id;inspectButton.disabled=true;thumbnailButton.disabled=true;show('Inspecting selected image and provenance…');try{const summary=await window.CurioidWorkshop.run('workshop.inspect-artifact',{artifactId:id},owner);if(!current())return;const detail={title:summary.title,id:summary.id,type:summary.type,mediaType:summary.mediaType,sizeBytes:summary.size,source:summary.sourceExperienceId,createdAt:summary.createdAt,metadata:summary.metadata,provenance:summary.provenance};show(JSON.stringify(detail,null,2));const canThumbnail=summary.contentKind==='blob'&&String(summary.mediaType||'').startsWith('image/');if(thumbnailButton)thumbnailButton.disabled=!canThumbnail;}catch(error){if(current())show(error?.message||'Artifact inspection failed.');}finally{if(current()&&selectedId===id&&inspectButton)inspectButton.disabled=false;}}
    async function makeThumbnail(){const id=select?.value||'';if(!id)return;selectedId=id;inspectButton.disabled=true;thumbnailButton.disabled=true;show('Creating a local thumbnail…');try{const result=await window.CurioidWorkshop.run('workshop.image-thumbnail',{artifactId:id,maxDimension:1024},owner);if(!current())return;show(JSON.stringify({created:result.title,artifactId:result.artifactId,dimensions:`${result.width} × ${result.height}`,sizeBytes:result.size,mediaType:result.mediaType,derivedFromArtifactId:result.derivedFromArtifactId},null,2));await refresh(result.artifactId);}catch(error){if(current())show(error?.message||'Thumbnail creation failed.');}finally{if(current()&&selectedId===id){if(inspectButton)inspectButton.disabled=false;if(thumbnailButton)thumbnailButton.disabled=false;}}}
    async function importFile(){const file=fileInput?.files?.[0];if(fileInput)fileInput.value='';if(!file)return;const mime=String(file.type||'').toLowerCase();if(!/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(mime)){show('Choose a PNG, JPEG, WebP, GIF, BMP or AVIF image.');return;}if(file.size>25*1024*1024){show('Image Lab imports are limited to 25 MiB, matching the Kernel artifact storage limit.');return;}setBusy(true);show(`Validating and importing ${file.name} into the local Image Lab asset shelf…`);let decoded=null;try{decoded=await decodeLocalImage(file,1024);const metadata={importedIn:'Image Lab',originalName:file.name||'',sharedServiceReady:true,sourceWidth:decoded.width,sourceHeight:decoded.height,exifOrientation:decoded.exifOrientation,exifOrientationName:decoded.exifOrientationName,orientationPolicy:decoded.orientationPolicy,orientationApplied:decoded.orientationApplied,animated:decoded.animated,frameCount:decoded.frameCount,framePolicy:decoded.framePolicy,animationPreserved:false};const artifact=await window.CurioidKernel.createArtifact({sourceExperienceId:owner,type:mime,title:file.name||'Imported image',data:file,metadata});if(!current())return;selectedId=artifact.id;await refresh(artifact.id);const note=formatImageImportNote(decoded);show(`${file.name} is stored locally${note?' · '+note:''}. The original image file is preserved in the asset shelf.`);}catch(error){if(current())show(error?.message||'The image could not be imported.');}finally{if(decoded?.canvas){decoded.canvas.width=0;decoded.canvas.height=0;}if(current())setBusy(false);}}
    const click=event=>{const target=event.target.closest('button');if(!target||!shelf.contains(target))return;if(target===refreshButton)void refresh();else if(target===inspectButton)void inspect();else if(target===thumbnailButton)void makeThumbnail();};
    const change=event=>{if(event.target===select)onSelect();else if(event.target===fileInput)void importFile();};
    shelf.addEventListener('click',click);shelf.addEventListener('change',change);void refresh();
    const cleanup=()=>{disposed=true;request++;shelf.removeEventListener('click',click);shelf.removeEventListener('change',change);};
    if(typeof api.registerCleanup==='function')api.registerCleanup(cleanup,'image-lab-asset-shelf');
    return cleanup;
  }

  if (!window.CurioidProjects?.registerCategory) throw new Error('CURIOID shared core must load before the creative-tools category bundle.');
  window.CurioidProjects.registerCategory("creative-tools", {
    "color-alchemist": [colorLabMarkup, bindColorLab],
    "type-foundry": [typeMarkup, bindType],
    "idea-tumbler": [tumblerMarkup, bindTumbler],
    "texture-press": [imageLabMarkup, bindImageLab],
    "sprite-sheet-studio": [spriteMarkup, bindSprite],
    "vector-mark-studio": [vectorWorkshopMarkup, bindVectorWorkshop],
    "layout-composer": [compositionStudioMarkup, bindCompositionStudio],
    "palette-extractor": [extractorMarkup, bindExtractor],
    "gradient-atlas": [gradientAtlasMarkup, bindGradientAtlas],
    "contact-sheet": [contactSheetMarkup, bindContactSheet],
    "pixel-sort-lab": [pixelSortMarkup, bindPixelSort],
    "shape-composer": [shapeComposerMarkup, bindShapeComposer],
    "icon-set-studio": [iconSetMarkup, bindIconSet],
    "print-room": [printRoomMarkup, bindPrintRoom],
    "poster-press": [posterPressMarkup, bindPosterPress]
  });
})();