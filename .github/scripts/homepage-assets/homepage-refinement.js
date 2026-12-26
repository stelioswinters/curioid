const featuredTrack=document.querySelector('#featured-track');
const featuredPrevious=document.querySelector('#featured-prev');
const featuredNext=document.querySelector('#featured-next');
const featuredCounter=document.querySelector('#featured-count');
const featuredViewport=document.querySelector('#featured-window');
const featuredOriginals=featuredTrack?[...featuredTrack.querySelectorAll('.featured-turn')]:[];

if(featuredTrack&&featuredPrevious&&featuredNext&&featuredCounter&&featuredOriginals.length===6){
  const makeLoopClone=(source,edge)=>{
    const clone=source.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(element=>element.removeAttribute('id'));
    clone.dataset.carouselClone=edge;
    clone.setAttribute('aria-label','Featured carousel loop transition');
    clone.setAttribute('aria-hidden','true');
    clone.inert=true;
    return clone;
  };
  featuredTrack.prepend(makeLoopClone(featuredOriginals[5],'before'));
  featuredTrack.append(makeLoopClone(featuredOriginals[0],'after'));
  let position=1;
  let autoTimer=0;
  let resetTimer=0;
  let pointerPaused=false;
  let focusPaused=false;
  const autoDelay=7600;
  featuredTrack.dataset.autoplayMs=String(autoDelay);
  const reducedMotion=()=>document.documentElement.classList.contains('curioid-reduced-motion')||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const render=reset=>{
    if(reset)featuredTrack.dataset.transitionReset='true';
    else delete featuredTrack.dataset.transitionReset;
    featuredTrack.dataset.activeTurn=String(position);
    const logical=((position-1+6)%6)+1;
    featuredCounter.textContent=String(logical).padStart(2,'0')+' / 06';
    featuredPrevious.disabled=false;
    featuredNext.disabled=false;
    [...featuredTrack.querySelectorAll('.featured-turn')].forEach((slide,index)=>{
      const active=index===position;
      slide.setAttribute('aria-hidden',String(!active));
      slide.inert=!active;
    });
  };
  const clearAuto=()=>{if(autoTimer)window.clearTimeout(autoTimer);autoTimer=0;};
  const clearReset=()=>{if(resetTimer)window.clearTimeout(resetTimer);resetTimer=0;};
  const schedule=()=>{
    clearAuto();
    if(document.hidden||pointerPaused||focusPaused||reducedMotion())return;
    autoTimer=window.setTimeout(()=>advance(1),autoDelay);
  };
  const finishLoop=()=>{
    if(position===0)position=6;
    else if(position===7)position=1;
    render(true);
    requestAnimationFrame(()=>requestAnimationFrame(()=>delete featuredTrack.dataset.transitionReset));
    schedule();
  };
  function advance(direction){
    clearReset();
    clearAuto();
    position=Math.max(0,Math.min(7,position+direction));
    render(false);
    if(position===0||position===7)resetTimer=window.setTimeout(finishLoop,460);
    schedule();
  }
  document.addEventListener('click',event=>{
    const button=event.target instanceof Element?event.target.closest('#featured-prev,#featured-next'):null;
    if(!button)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    advance(button.id==='featured-next'?1:-1);
  },true);
  featuredViewport?.addEventListener('pointerenter',()=>{pointerPaused=true;clearAuto();});
  featuredViewport?.addEventListener('pointerleave',()=>{pointerPaused=false;schedule();});
  featuredViewport?.addEventListener('focusin',()=>{focusPaused=true;clearAuto();});
  featuredViewport?.addEventListener('focusout',event=>{if(!featuredViewport.contains(event.relatedTarget)){focusPaused=false;schedule();}});
  document.addEventListener('visibilitychange',schedule);
  const motionObserver=new MutationObserver(schedule);
  motionObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  render(true);
  requestAnimationFrame(()=>delete featuredTrack.dataset.transitionReset);
  schedule();
}

const intentInput=document.querySelector('#intent-app-search');
const intentResults=document.querySelector('#intent-search-results');
const intentGrid=document.querySelector('.intent-grid');
const appShell=document.querySelector('.app-shell');
const catalogueCards=[...document.querySelectorAll('[data-experience-card][data-experience-id]')];

const extraSearchKeywords={
'aether-os':'notes note taking notebook knowledge base productivity planning project manager tasks organize organise mind map backlinks workbench writing documents research references',
'contact-sheet':'photography photo image gallery contact sheet compare pictures visual review proofing image grid',
'espen-pro':'video editor editing timeline screen recording clips film movie titles audio production export',
'devtoys':'developer tools JSON formatter converter encode decode URL regex base64 CSS HTML text inspect data utilities',
'hypnograft':'research workspace knowledge graph projects plans brainstorm concepts boards organize organise references',
'idea-tumbler':'brainstorm brainstorming ideas inspiration writing prompts creativity random ideas',
'sandbox-os':'retro desktop sandbox windows computer operating system virtual desktop playful tools',
'sprite-sheet-studio':'pixel art sprite sheet sprites animation frames game assets export',
'vanta-deck':'browser tools diagnostics device test display keyboard capability screen test',
'curioid-exchange':'file transfer import export backup restore package files exchange',
'chroma-loom':'color colour puzzle painting pattern flood fill palette tiles visual game',
'chromatic-fossils':'generative art color colour shapes patterns visual artifacts abstract art',
'color-alchemist':'color colour palette designer swatches color theory design branding',
'layout-composer':'graphic design layout poster typography composition grids editorial design',
'faultline-portrait':'portrait face avatar generator generative image identity art',
'texture-press':'image editor photo filters texture image effects editing',
'motion-residue':'animation motion trails generative art movement visual effects',
'negative-space':'graphic design composition shapes geometry poster visual art',
'organic-errors':'generative art abstract organic forms visual experiment',
'umbra-os':'photo editor image editing layers masks brush filter crop paint graphics',
'vector-mark-studio':'drawing illustration vector svg logo icon design sketch graphic art',
'velvet-weather':'weather landscape atmosphere environment scene generator visual art',
'borrowed-gravity':'physics puzzle gravity arcade platform game',
'curioids':'creatures collectible cards collection monsters discovery creature game',
'duo':'strategy board game multiplayer two player friends local chess dice tabletop',
'food-alchemy':'cooking food recipes ingredients kitchen food experiment recipe creator',
'moth-census':'moths insects nature wildlife field observations catalog collection species',
'one-button-ritual':'quick game reaction timing reflex one button arcade short challenge',
'pocket-universe':'planet world builder sandbox simulation universe space creation',
'spark-palace':'quick puzzle logic pattern matching arcade game',
'last-corridor':'horror atmospheric mystery corridor exploration fiction suspense',
'room-remembers':'memory game observation puzzle pattern recall attention',
'unreliable-lift':'elevator game arcade timing physics platform puzzle',
'liminal-vault':'escape room mystery exploration clues puzzles liminal spaces',
'resonance':'sound audio listening experiment frequency soundscape interactive',
'until-0559':'time mystery suspense narrative story short fiction',
'quiet-wing':'calm relaxing story atmospheric exploration quiet narrative',
'tethered-void':'spatial navigation physics puzzle abstract movement',
'threshold':'strategy tactical risk timing puzzle decision game',
'pale-canopy':'nature ecology landscape environment calm exploration',
'stratum-v':'synthesizer synth music sound layers ambient instrument audio',
'stillwater':'calm meditation reflective puzzle water relaxation',
'dark-looper':'drum machine beat maker music sequencer loops rhythm production',
'echonoise-os':'music production studio synthesizer vocal audio mixer sound recording',
'frequency-garden':'ambient music sound garden instruments rhythm synthesizer audio',
'throat-lab':'voice speech vocal tract phonetics anatomy pronunciation audio science',
'atlas-unclaimed':'fiction map atlas names places identities archive forgotten history reading',
'museum-almost':'museum artifacts objects collection curation fictional archive impossible curiosities',
'missing-minutes':'time mystery missing hours detective office fiction puzzle',
'unreturned-doors':'doors portals registry mystery strange places adventure fiction',
'unbuilt-tomorrow':'future cities architecture speculative design alternate history ideas',
'dead-interface':'retro desktop doors98 operating system windows sandbox computer old pc nostalgia',
'dream-index':'dreams dream journal surreal archive memory imagery symbols',
'oddity-lab':'face portrait avatar generator image photography camera unusual faces',
'gravity-garden':'physics simulation gravity particles orbit science interactive experiment',
'impossible-objects':'optical illusion impossible geometry perspective visual puzzles 3d shapes',
'kineta-hyperion':'living systems simulation science ecology motion interactive experiment',
'pendulum-choir':'pendulum physics music rhythm sound composition oscillation'
};

catalogueCards.forEach(card=>{
  const id=card.dataset.experienceId||'';
  card.dataset.search=((card.dataset.search||'')+' '+(extraSearchKeywords[id]||'')).toLowerCase();
});

const aliases={
draw:['draw','drawing','sketch','illustration','paint','vector'],
music:['music','audio','sound','rhythm','beat','synth','voice'],
write:['write','writing','notes','text','story','fiction'],
organize:['organize','organise','planning','notes','knowledge','project'],
edit:['edit','editing','photo','image','video','audio'],
build:['build','create','make','design','work','studio'],
relax:['calm','relax','quiet','ambient','meditation'],
learn:['learn','science','simulation','experiment','education'],
play:['play','game','puzzle','arcade','strategy'],
work:['work','workbench','project','productivity','planning','organize','organise'],
photo:['photo','photography','picture','image','images'],
video:['video','film','movie','editing','screen recording'],
sound:['sound','music','audio','instrument','voice'],
colour:['colour','color','palette','swatches'],
color:['color','colour','palette','swatches'],
};

const stopWords=new Set(['i','want','to','a','an','the','something','some','app','apps','please','can','you','help','me','with','for','and','or','of','my','find','show','get','do','make','create']);
const normalize=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();

function buildSearchCard(source){
  const link=source.querySelector('.catalogue-card-main');
  const image=source.querySelector('.catalogue-card-art img');
  if(!link||!image)return null;
  const anchor=document.createElement('a');
  anchor.className='intent-search-card';
  anchor.href=link.href;
  const thumbnail=document.createElement('img');
  thumbnail.src=image.currentSrc||image.src;
  thumbnail.alt='';
  thumbnail.loading='lazy';
  thumbnail.decoding='async';
  const copy=document.createElement('span');
  copy.className='intent-search-card-copy';
  const title=document.createElement('strong');
  title.textContent=source.dataset.title||source.querySelector('h5')?.textContent?.trim()||'Open experience';
  const category=document.createElement('small');
  category.textContent=(source.dataset.category||'experience').replace(/-/g,' ');
  copy.append(title,category);
  anchor.append(thumbnail,copy);
  return anchor;
}

function renderIntentSearch(){
  if(!intentInput||!intentResults||!intentGrid||!appShell)return;
  const query=normalize(intentInput.value);
  intentResults.replaceChildren();
  intentInput.setAttribute('aria-expanded',String(Boolean(query)));
  appShell.classList.toggle('is-intent-search',Boolean(query));
  intentGrid.hidden=Boolean(query);
  if(!query){intentResults.hidden=true;return;}
  const words=query.split(/\s+/).filter(word=>word&&!stopWords.has(word));
  const alternatives=words.map(word=>aliases[word]||[word]);
  const matches=catalogueCards.filter(card=>{
    const text=normalize([card.dataset.search,card.dataset.title,card.dataset.category].join(' '));
    return alternatives.every(group=>group.some(term=>text.includes(normalize(term))));
  });
  const titleQuery=normalize(query);
  matches.sort((a,b)=>{
    const aTitle=normalize(a.dataset.title||'').includes(titleQuery)?0:1;
    const bTitle=normalize(b.dataset.title||'').includes(titleQuery)?0:1;
    return aTitle-bTitle;
  });
  intentResults.hidden=false;
  if(!matches.length){
    const empty=document.createElement('p');
    empty.className='intent-search-empty';
    empty.textContent='No matches yet. Try “music”, “draw”, “puzzles” or “planning”.';
    intentResults.append(empty);
    return;
  }
  matches.slice(0,9).forEach(source=>{
    const result=buildSearchCard(source);
    if(result)intentResults.append(result);
  });
}
intentInput?.addEventListener('input',renderIntentSearch);
intentInput?.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    intentInput.value='';
    renderIntentSearch();
    intentInput.blur();
  }else if(event.key==='Enter'){
    const first=intentResults?.querySelector('a');
    if(first){event.preventDefault();first.click();}
  }
});
