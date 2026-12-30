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

const allExperiencesShortcut=document.querySelector('#all-experiences');
if(allExperiencesShortcut&&!allExperiencesShortcut.dataset.behaviorReady){
  allExperiencesShortcut.dataset.behaviorReady='true';
  allExperiencesShortcut.addEventListener('click',event=>{
    event.preventDefault();
    for(const selector of ['#sidebar-search','#catalogue-search','#intent-app-search']){
      const input=document.querySelector(selector);
      if(input&&'value'in input&&input.value){
        input.value='';
        input.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }
    const candidates=[...document.querySelectorAll(
      '.sidebar-categories button,.sidebar-categories a,.sidebar-categories [role="button"],#catalogue button,#catalogue a,#catalogue [role="button"],[data-category="all"],[data-filter="all"]'
    )];
    const allFilter=candidates.find(element=>{
      if(element===allExperiencesShortcut)return false;
      const label=String(element.getAttribute('aria-label')||element.textContent||'').replace(/\s+/g,' ').trim().toLowerCase();
      return label==='all'||String(element.dataset.category||'').toLowerCase()==='all'||String(element.dataset.filter||'').toLowerCase()==='all';
    });
    if(allFilter)allFilter.click();
    else console.warn('CURIOID ALL shortcut could not find the existing All catalogue filter.');
    document.querySelector('#catalogue')?.scrollIntoView({
      behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',
      block:'start'
    });
  });
}

const intentInput=document.querySelector('#intent-app-search');
const intentResults=document.querySelector('#intent-search-results');
const intentGrid=document.querySelector('.intent-grid');
const appShell=document.querySelector('.app-shell');
const catalogueCardMap=new Map();
document.querySelectorAll('[data-experience-card][data-experience-id]').forEach(card=>{
  if(!catalogueCardMap.has(card.dataset.experienceId))catalogueCardMap.set(card.dataset.experienceId,card);
});
const catalogueCards=[...catalogueCardMap.values()];
const virtualCatalogueIds=[];

// Sandbox is a real discoverable experience nested inside Doors98, not a second Doors98 card.
const doors98Card=catalogueCards.find(card=>card.dataset.experienceId==='dead-interface');
const sandboxLink=doors98Card?.querySelector('.mode-list a[data-experience-id="sandbox-os"]');
if(sandboxLink&&!catalogueCardMap.has('sandbox-os')){
  const sandboxCard=doors98Card.cloneNode(true);
  sandboxCard.dataset.experienceId='sandbox-os';
  sandboxCard.dataset.title='Sandbox';
  sandboxCard.dataset.category='creative-workspaces';
  sandboxCard.dataset.description='A focused workspace with tools that run inside the Doors98 desktop.';
  sandboxCard.dataset.search='sandbox desktop focused workspace mini operating system practical tools creative workspace';
  const main=sandboxCard.querySelector('.catalogue-card-main');
  if(main)main.href=sandboxLink.href;
  const image=sandboxCard.querySelector('.catalogue-card-art img');
  if(image){image.src='/curioid/app-thumbnails/sandbox-os.webp';image.alt='Sandbox app screenshot';}
  const title=sandboxCard.querySelector('.catalogue-card-copy h5');
  if(title)title.textContent='Sandbox';
  const category=sandboxCard.querySelector('.catalogue-card-copy > p');
  if(category)category.textContent='Creative Workspaces';
  const description=sandboxCard.querySelector('.catalogue-card-copy > span:not(.catalogue-subgroup)');
  if(description)description.textContent=sandboxCard.dataset.description;
  const subgroup=sandboxCard.querySelector('.catalogue-subgroup');
  if(subgroup)subgroup.textContent='Focused Workspace';
  sandboxCard.querySelector('.mode-list')?.remove();
  sandboxCard.querySelector('.catalogue-card-meta')?.remove();
  sandboxCard.querySelector('.catalogue-favorite')?.remove();
  catalogueCards.push(sandboxCard);
  virtualCatalogueIds.push('sandbox-os');
}
window.__CURIOID_VIRTUAL_CATALOGUE_IDS__=[...new Set(virtualCatalogueIds)];
const declaredCatalogueCount=Number(document.querySelector('[data-catalogue-count]')?.getAttribute('data-catalogue-count'));
const expectedCatalogueCount=Number.isSafeInteger(declaredCatalogueCount)&&declaredCatalogueCount>0
  ?declaredCatalogueCount
  :catalogueCards.length;
if(catalogueCards.length!==expectedCatalogueCount)throw new Error('Expected '+expectedCatalogueCount+' unique discoverable experiences, found '+catalogueCards.length);
if(new Set(catalogueCards.map(card=>card.dataset.experienceId)).size!==catalogueCards.length)throw new Error('Discoverable experience cards contain duplicate IDs.');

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
music:['music','audio','sound','rhythm','beat','synth','voice','music maker','music production'],
write:['write','writing','notes','text','story','fiction'],
organize:['organize','organise','planning','notes','knowledge','project'],
edit:['edit','editing','photo','image','video','audio'],
build:['build','create','make','design','work','studio'],
create:['draw','design','art','music','image','video','illustration','paint','vector','compose','produce'],
listen:['listen','listening','audio','sound','ambient','soundscape'],
read:['read','reading','story','stories','fiction','archive','mystery','narrative'],
experiment:['experiment','simulation','physics','science','interactive','generative','strange'],
play:['play','game','puzzle','arcade','strategy'],
work:['work','workbench','project','productivity','planning','organize','organise','developer','utilities','tools'],
relax:['calm','relax','quiet','ambient','meditation'],
learn:['learn','science','simulation','experiment','education'],
photo:['photo','photography','picture','image','images'],
video:['video','film','movie','editing','screen recording'],
sound:['sound','music','audio','instrument','voice'],
colour:['colour','color','palette','swatches'],
color:['color','colour','palette','swatches']
};
const stopWords=new Set(['i','want','to','a','an','the','something','some','app','apps','please','can','you','help','me','with','for','and','or','of','my','find','show','get','do']);
const normalize=value=>String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();

const intentMembership={
play:new Set(['borrowed-gravity','curioids','duo','food-alchemy','moth-census','one-button-ritual','pocket-universe','spark-palace','last-corridor','room-remembers','unreliable-lift','liminal-vault','resonance','until-0559','quiet-wing','tethered-void','threshold','pale-canopy','stillwater','chroma-loom','kineta-hyperion']),
create:new Set(['espen-pro','sprite-sheet-studio','chroma-loom','chromatic-fossils','color-alchemist','layout-composer','faultline-portrait','texture-press','motion-residue','negative-space','organic-errors','umbra-os','vector-mark-studio','velvet-weather','stratum-v','dark-looper','echonoise-os','pendulum-choir','throat-lab','oddity-lab','gravity-garden','impossible-objects','idea-tumbler']),
listen:new Set(['frequency-garden','resonance']),
read:new Set(['atlas-unclaimed','museum-almost','missing-minutes','unreturned-doors','unbuilt-tomorrow','dream-index','quiet-wing','until-0559']),
work:new Set(['aether-os','contact-sheet','devtoys','hypnograft','idea-tumbler','vanta-deck','curioid-exchange','espen-pro','sandbox-os']),
experiment:new Set(['dead-interface','sandbox-os','gravity-garden','impossible-objects','kineta-hyperion','pocket-universe','dream-index','hypnograft','throat-lab','pendulum-choir','stratum-v'])
};
const categoryLabels={play:'PLAY',create:'CREATE',listen:'LISTEN',read:'READ',work:'WORK',experiment:'EXPERIMENT'};
const categoryFallback={
'games':'play','digital-art':'create','stories':'read',
'web-experiments':'experiment','creative-workspaces':'work',
'audio-music':'listen','listen':'listen'
};

catalogueCards.forEach(card=>{
  const id=card.dataset.experienceId||'';
  const categories=Object.entries(intentMembership).filter(([,ids])=>ids.has(id)).map(([name])=>name);
  if(!categories.length){
    const legacy=String(card.dataset.category||'').toLowerCase().replace(/[^a-z0-9]+/g,'-');
    const fallback=categoryFallback[legacy];
    if(fallback)categories.push(fallback);
  }
  card.dataset.intentCategories=categories.join(' ');
  card.dataset.search=((card.dataset.search||'')+' '+(extraSearchKeywords[id]||'')+' '+categories.join(' ')).toLowerCase();
});
const uncategorizedCards=catalogueCards.filter(card=>!card.dataset.intentCategories);
if(uncategorizedCards.length)throw new Error('Uncategorised experiences: '+uncategorizedCards.map(card=>card.dataset.experienceId).join(', '));

const intentButtons=[...document.querySelectorAll('.intent-grid [data-intent-category]')];
intentButtons.forEach(button=>{
  const category=button.dataset.intentCategory;
  const count=catalogueCards.filter(card=>card.dataset.intentCategories.split(' ').includes(category)).length;
  const countElement=button.querySelector('.intent-card-count');
  if(countElement)countElement.textContent=String(count).padStart(2,'0');
});

function getDescription(source,title,link){
  const node=source.querySelector('.catalogue-card-description, .catalogue-card-summary, .catalogue-card-copy > span:not(.catalogue-subgroup), [data-description]');
  const direct=source.dataset.description||node?.textContent?.trim()||'';
  if(direct&&normalize(direct)!==normalize(title))return direct;
  const copy=link?.textContent?.replace(title,'').trim()||'';
  return copy||'Explore this CURIOID experience.';
}
function buildSearchCard(source){
  const link=source.querySelector('.catalogue-card-main');
  const image=source.querySelector('.catalogue-card-art img');
  if(!link||!image)return null;
  const title=source.dataset.title||source.querySelector('h5')?.textContent?.trim()||'Open experience';
  const anchor=document.createElement('a');
  anchor.className='intent-search-card';
  anchor.href=link.href;
  anchor.dataset.experienceId=source.dataset.experienceId||'';
  const art=document.createElement('span');
  art.className='intent-search-card-art';
  const thumbnail=document.createElement('img');
  thumbnail.src=image.currentSrc||image.src;
  thumbnail.alt='';
  thumbnail.loading='lazy';
  thumbnail.decoding='async';
  const overlay=document.createElement('strong');
  overlay.className='intent-search-card-title';
  overlay.textContent=title;
  art.append(thumbnail,overlay);
  const copy=document.createElement('span');
  copy.className='intent-search-card-copy';
  const description=document.createElement('span');
  description.className='intent-search-card-description';
  description.textContent=getDescription(source,title,link);
  const meta=document.createElement('small');
  meta.className='intent-search-card-meta';
  meta.textContent=(source.dataset.category||'experience').replace(/-/g,' ');
  copy.append(meta,description);
  anchor.append(art,copy);
  return anchor;
}
function returnToIntentCategories(){
  if(!intentGrid||!intentResults)return;
  if(intentInput)intentInput.value='';
  intentGrid.hidden=false;
  intentResults.hidden=true;
  intentResults.replaceChildren();
  intentResults.setAttribute('aria-label','Matching apps');
  intentInput?.setAttribute('aria-expanded','false');
}
function showIntentResults(label,matches){
  if(!intentGrid||!intentResults)return;
  intentGrid.hidden=true;
  intentResults.hidden=false;
  intentResults.replaceChildren();
  intentInput?.setAttribute('aria-expanded','true');
  const toolbar=document.createElement('div');
  toolbar.className='intent-results-toolbar';
  const heading=document.createElement('div');
  heading.className='intent-results-heading';
  const title=document.createElement('strong');
  title.textContent=label;
  const count=document.createElement('small');
  count.textContent=matches.length+' EXPERIENCES';
  heading.append(title,count);
  const back=document.createElement('button');
  back.type='button';
  back.className='intent-results-back';
  back.textContent='← BACK';
  back.setAttribute('aria-label','Back to Intent categories');
  back.addEventListener('click',returnToIntentCategories);
  toolbar.append(heading,back);
  intentResults.append(toolbar);
  const grid=document.createElement('div');
  grid.className='intent-results-grid';
  if(!matches.length){
    const empty=document.createElement('p');
    empty.className='intent-search-empty';
    empty.textContent='No matches yet. Try music, drawing, stories, games or planning.';
    grid.append(empty);
  }else{
    matches.forEach(source=>{
      const result=buildSearchCard(source);
      if(result)grid.append(result);
    });
  }
  intentResults.append(grid);
}
function renderIntentSearch(){
  if(!intentInput||!intentGrid||!intentResults)return;
  const query=normalize(intentInput.value);
  if(!query){returnToIntentCategories();return;}
  const words=query.split(/\s+/).filter(word=>word&&!stopWords.has(word));
  const alternatives=words.map(word=>aliases[word]||[word]);
  const matches=catalogueCards.filter(card=>{
    const haystack=normalize([card.dataset.search,card.dataset.title,card.dataset.category].join(' '));
    return alternatives.length>0&&alternatives.every(group=>group.some(term=>haystack.includes(normalize(term))));
  });
  const titleQuery=normalize(query);
  matches.sort((a,b)=>{
    const aTitle=normalize(a.dataset.title||'').includes(titleQuery)?0:1;
    const bTitle=normalize(b.dataset.title||'').includes(titleQuery)?0:1;
    return aTitle-bTitle;
  });
  showIntentResults('SEARCH RESULTS',matches);
}
function renderIntentCategory(category){
  const matches=catalogueCards.filter(card=>(card.dataset.intentCategories||'').split(' ').includes(category));
  showIntentResults(categoryLabels[category]||'EXPERIENCES',matches);
}
intentGrid?.addEventListener('click',event=>{
  const button=event.target instanceof Element?event.target.closest('[data-intent-category]'):null;
  if(!button)return;
  if(intentInput)intentInput.value='';
  renderIntentCategory(button.dataset.intentCategory);
});
intentInput?.addEventListener('input',renderIntentSearch);
intentInput?.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    event.preventDefault();
    returnToIntentCategories();
    intentInput.blur();
  }else if(event.key==='Enter'){
    const first=intentResults?.querySelector('.intent-search-card');
    if(first){event.preventDefault();first.click();}
  }
});


/* CURIOID resilient Control Panel opening and same-tab app navigation. */
(() => {
  // The main panel controller normally opens this dialog. Keep a second,
  // guarded path so the Settings entry remains usable if its lazy handler
  // is unavailable or fails during initialization.
  const panelButton = document.querySelector('#open-site-control');
  const controlPanel = document.querySelector('#siteControlCenter');
  if (panelButton && controlPanel && !panelButton.dataset.openFallbackReady) {
    panelButton.dataset.openFallbackReady = 'true';
    panelButton.addEventListener('click', () => {
      requestAnimationFrame(() => {
        if (typeof controlPanel.showModal === 'function') {
          if (!controlPanel.open) {
            try {
              controlPanel.showModal();
            } catch {
              controlPanel.setAttribute('open', '');
            }
          }
        } else {
          controlPanel.hidden = false;
          controlPanel.removeAttribute('hidden');
          controlPanel.setAttribute('open', '');
          controlPanel.setAttribute('aria-hidden', 'false');
        }
        const closeControl = controlPanel.querySelector('[data-control-close]');
        closeControl?.focus({ preventScroll: true });
      });
    });
  }

  // App links must launch in the current tab. This also covers Intent search
  // cards added after page load, and supersedes legacy popup handlers.
  const siteBasePath = (() => {
    try {
      const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
      return new URL(canonical || location.href, location.href).pathname.replace(/\/+$/, '');
    } catch {
      return location.pathname.replace(/\/+$/, '');
    }
  })();

  function resolveCurioidAppLink(anchor) {
    try {
      const rawHref = anchor.getAttribute('href');
      if (!rawHref) return null;
      const destination = new URL(rawHref, location.href);
      const appPrefix = (siteBasePath || '') + '/apps/';
      return destination.origin === location.origin && destination.pathname.startsWith(appPrefix)
        ? destination
        : null;
    } catch {
      return null;
    }
  }

  function normalizeAppLinks(root) {
    if (!root) return;
    const anchors = [];
    if (root instanceof HTMLAnchorElement) anchors.push(root);
    if (typeof root.querySelectorAll === 'function') anchors.push(...root.querySelectorAll('a[href]'));
    for (const anchor of anchors) {
      if (resolveCurioidAppLink(anchor) && anchor.target !== '_self') anchor.target = '_self';
    }
  }

  normalizeAppLinks(document);
  const appLinkObserver = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') normalizeAppLinks(record.target);
      for (const node of record.addedNodes) {
        if (node instanceof Element) normalizeAppLinks(node);
      }
    }
  });
  appLinkObserver.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['href', 'target'],
  });

  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const clicked = event.target instanceof Element ? event.target : event.target?.parentElement;
    const anchor = clicked?.closest('a[href]');
    if (!anchor) return;
    const destination = resolveCurioidAppLink(anchor);
    if (!destination) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    location.assign(destination.href);
  }, true);
})();
