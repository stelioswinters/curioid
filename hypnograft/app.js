  // Host-controlled visual quality hint for this opaque, sandboxed app frame.
  // event.source is the parent WindowProxy; message payload is a two-value enum.
  if (window.parent !== window) {
    window.addEventListener('message', event => {
      if (event.source !== window.parent || event.data?.type !== 'CURIOID_PERFORMANCE_MODE') return;
      const mode = event.data.mode === 'lite' ? 'lite' : event.data.mode === 'full' ? 'full' : null;
      if (!mode) return;
      document.documentElement.classList.toggle('curioid-performance-lite', mode === 'lite');
      document.documentElement.dataset.curioidPerformance = mode;
    });
  }
import {CATEGORIES,createCreation,mutateCreation,fuseCreations,makeDailyChallenge,renderCreationSvg,randomSeed,normalizeCreation,hasCreationNormalizationLoss,createDemoSet,slugify,evaluateConcept,mergeCreationArchive} from './engine.mjs';
import {createStarterProjectMap,normalizeProjectMap,arrangeProjectMap,projectMapHeight,PROJECT_MAP_EDGE_TYPES,hasProjectMapNormalizationLoss} from './project-map.mjs';
import {normalizeProjectWorkflow,normalizeMapNodeWorkflow,compareProjectSnapshots,makeProjectAsset,findDuplicateProjectAsset,hasProjectWorkflowNormalizationLoss} from './project-workflow.mjs';
import {normalizeCareerData,hasCareerNormalizationLoss} from './career-data.mjs';
import {reconcileArchiveRecords,reconcileStudioProjects} from './storage-reconcile.mjs';
import {withExclusiveStorageLock} from './storage-lock.mjs';
import {STORAGE_EPOCH_KEY,readStorageEpoch,isStorageEpochWritable} from './storage-epoch.mjs';
import {HYPNOGRAFT_STORAGE_KEYS as STORAGE_KEYS} from './storage-keys.mjs';
import {getSafeLocalStorage} from './storage-access.mjs';
import {estimateStorageUsage,storageBudgetAllows,LOCAL_STORAGE_BUDGET_BYTES} from './storage-budget.mjs';
import {ProjectHistory,snapshotWorkflowState} from './project-history.mjs';
import {analyzeProject} from './project-intelligence.mjs';
import {OS_APPS,searchOSApps,getOSApp} from './os-shell.mjs';
import {createWindowManagerState,reduceWindowManagerState,isManagedWindowVisible,getVisibleWindowIds} from './window-manager.mjs';
import {readShellPreferences,writeShellPreferences,createDefaultShellPreferences} from './shell-preferences.mjs';
import {inspectStorageHealth} from './storage-health.mjs';
import {createProjectContextState,recordProjectContextEvent} from './project-context.mjs';
import {isCareerOnlyWorkspaceUpdate,mergeRemoteCareerIntoLocalStudioProject} from './studio-career-sync.mjs';
import {openWorkspaceDatabase,previewLegacyWorkspaceMigration,resumeLegacyWorkspaceMigration,getLegacyWorkspaceMigrationStatus,clearLegacyWorkspaceMigration} from './indexeddb-store.mjs';
import {OS_REGISTRY,CURIOID_HOST_URL,HYPNOGRAFT_ARTIFACT_TYPE,MAX_PROJECT_HANDOFF_BYTES,inspectCurioidHost,connectHypnograftToCurioid,launchCurioidSystem,sendProjectToCurioidExchange} from './os-integration.mjs';
const localStorage=getSafeLocalStorage();
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const STORE=STORAGE_KEYS.archive, STUDIO_STORE=STORAGE_KEYS.studio, MAX_ITEMS=300;
const LEGACY_HYPNOGRAFT_SOURCE_ID='dreamforger',LEGACY_HYPNOGRAFT_ARTIFACT_TYPE='dreamforger/project';
async function retireLegacyWorkspaceWorkers(){try{if(!('serviceWorker'in navigator)||typeof navigator.serviceWorker.getRegistrations!=='function')return;const registrations=await navigator.serviceWorker.getRegistrations();const retired=registrations.filter(reg=>{try{const url=new URL(reg.scope);return url.origin===location.origin&&['/dreamforger/','/dreamforge/'].includes(url.pathname)}catch{return false}});await Promise.allSettled(retired.map(reg=>reg.unregister()));if('caches'in globalThis&&typeof globalThis.caches.keys==='function'){const names=await globalThis.caches.keys();const legacyCache=/(^|[-_:])(?:dreamforger|dreamforge)(?:[-_:.]|$)/i;await Promise.allSettled(names.filter(name=>legacyCache.test(name)).map(name=>globalThis.caches.delete(name)));}}catch{}}
void retireLegacyWorkspaceWorkers();

const isHypnograftSourceReference=ref=>Boolean(ref&&((ref.sourceExperienceId==='hypnograft'&&ref.artifactType===HYPNOGRAFT_ARTIFACT_TYPE)||(ref.sourceExperienceId===LEGACY_HYPNOGRAFT_SOURCE_ID&&ref.artifactType===LEGACY_HYPNOGRAFT_ARTIFACT_TYPE)));

function readCurioidHostRelease() {
  const validRelease = value => {
    const release = String(value || '').trim();
    return /^v(?:1\.\d+|0\.1\.\d+)$/.test(release) ? release : '';
  };
  const localRelease = validRelease(document.querySelector('meta[name="curioid-release"]')?.content);
  let parentRelease = '';
  try {
    if (window.parent !== window) {
      const footerMarkers = window.parent.document.querySelectorAll('.site-footer .site-version');
      if (footerMarkers.length === 1) parentRelease = validRelease(footerMarkers[0].textContent);
    }
  } catch (_) {
    // A cross-origin or detached parent cannot be inspected; use the synchronized local marker.
  }
  if (parentRelease && localRelease && parentRelease !== localRelease) {
    const error = new Error('HYPNOGRAFT release does not match the CURIOID site footer. Reload the current site release before opening this workspace.');
    error.code = 'CURIOID_RELEASE_MISMATCH';
    throw error;
  }
  return parentRelease || localRelease;
}
let shellPreferences=readShellPreferences(localStorage);
let shellPreferenceSaveTimer=null;
let notificationItems=[];
let projectContext=createProjectContextState();
let curioidIntegration=null;
let curioidHostInspection=null;
let curioidExchangePermission={available:false,granted:false};
let curioidReferences=[];
let curioidReferencesState='pending';
let curioidAdapterBusy=false;
let windowManagerState=createWindowManagerState();
const windowElements=new Map();
let windowDragState=null;
const ARCHIVE_LOCK='hypnograft:archive-storage',STUDIO_LOCK='hypnograft:studio-storage',LEGACY_CAREER_LOCK='hypnograft:legacy-career-storage';
let loadedStorageEpoch=readStorageEpoch();
let archiveRecoveryWarning='',studioRecoveryWarning='',archiveConflictWarning='',studioConflictWarning='';
let archive=[],archiveBaselineRaw=null,archiveBaseline=[],current=null,variants=[],selectedCategory='anything',exploreFilter='all',archiveVisibleCount=24,toastTimer=null,studioProject=null,studioLibrary=[],studioBaselineRaw=null,studioBaselineProjects=[],studioSaveTimer=null,studioDirty=false,studioMutationRevision=0,studioInteractions=0,pressureIndex=0,pendingTaskId=null,commandPaletteInvoker=null,studioActionBusy=false,studioOpeningBusy=false;
const safeText=(s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function loadArchive(){try{const raw=localStorage.getItem(STORE);archiveBaselineRaw=raw;if(!raw){archiveBaseline=[];return [];}const parsed=JSON.parse(raw);if(!Array.isArray(parsed)){archiveRecoveryWarning='Archive data is not a valid list. The original browser data was left untouched.';return [];}const clean=[];for(const item of parsed){try{const normalized=normalizeCreation(item);if(hasCreationNormalizationLoss(item))archiveRecoveryWarning='One or more archive records exceed supported field limits. The original browser data was preserved; export raw recovery data before replacing it.';clean.push(normalized);}catch{archiveRecoveryWarning='Some archive entries could not be read. The original browser data was left untouched; export any recoverable creations before replacing it.';}}if(parsed.length>MAX_ITEMS){archiveRecoveryWarning='The archive contains more than 300 entries. Only the newest 300 are loaded; export the original data before saving changes.';}if(new Set(clean.map(item=>item.id)).size!==clean.length){archiveRecoveryWarning='The archive contains duplicate creation identifiers. The original data was left untouched for recovery.';}archiveBaseline=clean.slice(0,MAX_ITEMS).map(item=>JSON.parse(JSON.stringify(item)));return clean.slice(0,MAX_ITEMS);}catch{archiveRecoveryWarning='The archive could not be read (possibly malformed JSON or blocked storage). The original browser data was left untouched.';return [];}}
async function persist(){
  const transactionEpoch=loadedStorageEpoch;
  if(archiveRecoveryWarning){$('#diagStorage').textContent='RECOVERY';toast('Archive recovery is required. Export the raw recovery file before replacing damaged data.');return false;}
  try{
    return await withExclusiveStorageLock(ARCHIVE_LOCK,async()=>{
      if(!isStorageEpochWritable(transactionEpoch)){archiveConflictWarning=transactionEpoch==='unavailable'?'Browser storage is unavailable or blocked by privacy settings. Export any unsaved work before leaving.':'A previous Clear all data operation was interrupted. Reload, then retry Clear all to finish the reset before saving.';$('#diagStorage').textContent=transactionEpoch==='unavailable'?'STORAGE BLOCKED':'CLEAR INCOMPLETE';toast(archiveConflictWarning);return false;}
      if(readStorageEpoch()!==transactionEpoch||transactionEpoch!==loadedStorageEpoch){archiveConflictWarning='Local data was cleared or reset in another tab. Reload before writing to avoid restoring an old archive.';$('#diagStorage').textContent='CONFLICT';toast(archiveConflictWarning);return false;}
      const latestRaw=localStorage.getItem(STORE);
      if(latestRaw!==archiveBaselineRaw){
        let remote;
        try{
          const parsed=latestRaw?JSON.parse(latestRaw):[];
          if(!Array.isArray(parsed)||parsed.length>MAX_ITEMS)throw new Error('Stored archive is malformed or exceeds the supported limit.');
          remote=parsed.map(item=>{if(hasCreationNormalizationLoss(item))throw new Error('Stored record contains unsupported nested fields.');return normalizeCreation(item);});
          if(new Set(remote.map(item=>item.id)).size!==remote.length)throw new Error('Stored archive contains duplicate identifiers.');
        }catch{
          archiveConflictWarning='Another tab changed the archive into data this tab cannot safely merge. Export local and raw recovery data, then reload.';
          $('#diagStorage').textContent='CONFLICT';$('#exportRecoveryData').hidden=false;toast(archiveConflictWarning);return false;
        }
        const merged=reconcileArchiveRecords(archiveBaseline,archive,remote,MAX_ITEMS);
        if(!merged.ok){
          archiveConflictWarning=`Archive conflict: ${merged.reason}. Nothing was overwritten; export this session and reload before continuing.`;
          $('#diagStorage').textContent='CONFLICT';$('#exportRecoveryData').hidden=false;toast(archiveConflictWarning);return false;
        }
        archive=merged.records;
      }
      const serialized=JSON.stringify(archive);
      if(!storageBudgetAllows(localStorage,STORE,serialized)){toast('Local storage is approaching its safe 4 MiB limit. Export the archive and remove older creations before saving more.');return false;}
      localStorage.setItem(STORE,serialized);
      archiveBaselineRaw=serialized;archiveBaseline=archive.map(copyJson);archiveConflictWarning='';
      $('#diagStorage').textContent='READY';updateStorageMeter();return true;
    });
  }catch(error){
    $('#diagStorage').textContent='LIMITED';updateStorageMeter();
    toast(error?.message||'Browser storage is unavailable or full. Export your archive.');return false;
  }
}

function updateStorageMeter(){let size=0,available=true;try{size=estimateStorageUsage(localStorage);}catch{available=false;}const pct=Math.min(100,size/LOCAL_STORAGE_BUDGET_BYTES*100);$('#storageBar').style.width=`${Math.max(3,pct)}%`;$('#storageLabel').textContent=available?`${(size/1024).toFixed(0)} KB / LOCAL DATA`:'UNAVAILABLE';$('#storageBar').setAttribute('aria-valuenow',String(Math.round(pct)));}
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);$('#taskbarMessage').textContent=message.toUpperCase();}
async function flushCareerBeforeTransition(){
  if(typeof window.hypnograftFlushCareer!=='function')return true;
  try{return await window.hypnograftFlushCareer();}catch{return false;}
}
async function navigate(view){
  const appId=view==='career'?'studio':view;
  const win=windowElements.get(appId);
  if(!win)return;
  const currentView=win.querySelector('.view.active');
  if(appId==='studio'&&currentView?.id==='view-career'&&view!=='career'){
    const saved=await flushCareerBeforeTransition();
    if(!saved){toast('Navigation paused: the current Professional Practice draft could not be saved. Export it before leaving.');return;}
  }
  if(appId==='studio'&&currentView?.id==='view-studio'&&view!=='studio'&&studioDirty){
    const saved=await flushStudioPersist();
    if(!saved||studioDirty){toast('Navigation paused: the current project has unsaved or conflicting changes. Export it before leaving.');return;}
  }
  const target=win.querySelector(`#view-${view}`);
  if(!target)return;
  win.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v===target));
  const navView=view==='career'?'studio':view;
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===navView));
  windowManagerState=reduceWindowManagerState(windowManagerState,{type:'open',appId});
  syncWindowManager();
  win.querySelector('.app-window-content')?.focus({preventScroll:true});
  if(view==='archive')renderArchive();if(view==='explore')renderDiscoveries();if(view==='home')renderRecent();
}

function setCategory(cat){selectedCategory=CATEGORIES[cat]?cat:'anything';$$('.category-choice').forEach(b=>b.classList.toggle('selected',b.dataset.cat===selectedCategory));}
function setForge(cat='anything',prompt=''){setCategory(cat);if(prompt)$('#seedInput').value=prompt;navigate('forge');}
function getBrief(){return {audience:$('#audienceInput').value,outcome:$('#outcomeInput').value,constraint:$('#constraintInput').value};}
function makeOne(){const seed=randomSeed();const chaos=Number($('#chaosRange').value);current=createCreation({category:selectedCategory,seed,chaos,prompt:$('#seedInput').value,coherent:$('#coherenceToggle').checked,...getBrief()});$('#forgeVariants').hidden=true;renderCurrent();toast('A new possibility has entered the universe.');}
function makeTrio(){
  const chaos=Number($('#chaosRange').value),prompt=$('#seedInput').value,brief=getBrief();
  const directions=[
    {name:'THE PRACTICAL ROUTE',approach:'Practical route',delta:-22,coherent:true},
    {name:'THE BOLD ROUTE',approach:'Bold exploration',delta:0,coherent:$('#coherenceToggle').checked},
    {name:'THE WILDCARD',approach:'Wildcard inversion',delta:22,coherent:false}
  ];
  variants=directions.map(d=>createCreation({category:selectedCategory,seed:randomSeed(),chaos:Math.max(0,Math.min(100,chaos+d.delta)),prompt,coherent:d.coherent,...brief,approach:d.approach}));
  variants.forEach((variant,index)=>{variant.directionLabel=directions[index].name;});
  current=variants[0];
  renderCurrent();

  const root=$('#forgeVariants');
  const heading=document.createElement('div');heading.className='variants-heading';
  const headingTitle=document.createElement('span');headingTitle.textContent='THREE DESIGN DIRECTIONS';
  const headingHint=document.createElement('small');headingHint.textContent='EXPLORE · COMPARE · COMMIT';
  heading.append(headingTitle,headingHint);
  const grid=document.createElement('div');grid.className='variants-grid';
  variants.forEach((item,index)=>{
    const button=document.createElement('button');button.type='button';button.className=`variant-card${index===0?' selected':''}`;button.dataset.variantIndex=String(index);
    const number=document.createElement('span');number.className='variant-number';number.textContent=`0${index+1} / ${item.directionLabel}`;
    const title=document.createElement('strong');title.textContent=item.title;
    const purpose=document.createElement('small');purpose.textContent=item.blueprint?.purpose||'Not specified.';
    const score=document.createElement('span');score.className='variant-score';
    const rawScore=item.review?.overall;const boundedScore=Number.isFinite(rawScore)?Math.max(0,Math.min(100,Math.round(rawScore))):0;
    score.textContent=`${boundedScore}/100 CONCEPT SIGNAL`;
    const action=document.createElement('b');action.textContent='OPEN THIS DIRECTION ↗';
    button.append(number,title,purpose,score,action);grid.append(button);
  });
  root.replaceChildren(heading,grid);root.hidden=false;
  toast('Three distinct approaches generated. Compare before committing.');
}
function chooseVariant(index){const item=variants[index];if(!item)return;current=item;setCategory(current.category);$$('.variant-card').forEach((b,i)=>b.classList.toggle('selected',i===index));renderCurrent();toast('Direction selected. Now make it stranger.');}
function rebuildCurrent(){if(!current)return;current=createCreation({category:current.category,seed:randomSeed(),chaos:Number($('#chaosRange').value),prompt:current.prompt||current.title,coherent:$('#coherenceToggle').checked,...getBrief(),approach:'Fresh angle'});renderCurrent();toast('A fresh angle, same creative brief.');}
function renderCurrent(){
  if(!current)return;
  $('#emptyResult').hidden=true;$('#creationResult').hidden=false;
  // The SVG renderer validates its palette and XML-escapes the title before
  // producing the fixed procedural artwork. All ordinary copy is built as text.
  $('#creationArt').replaceChildren(createCreationSvgNode(current));
  $('#creationType').textContent=`${CATEGORIES[current.category].label.toUpperCase()} / ${current.revision?'MUTATION':'SPECIMEN'}`;
  $('#creationSeedLabel').textContent=`SEED / ${current.seed}`;$('#resultSeed').textContent=`SEED ${current.seed}`;
  $('#creationTitle').textContent=current.title;$('#creationDescription').textContent=current.description;

  const traitList=$('#traitList'),traitFragment=document.createDocumentFragment();
  for(const trait of (Array.isArray(current.traits)?current.traits:[])){
    const chip=document.createElement('span');chip.className='trait-chip';chip.textContent=String(trait??'');traitFragment.append(chip);
  }
  traitList.replaceChildren(traitFragment);

  const blueprint=current.blueprint||{};
  const labels=[
    ['CONCEPT PREMISE',blueprint.premise],['PURPOSE / VALUE',blueprint.purpose],['WHO IT SERVES',blueprint.audience],
    ['PROBLEM SPACE',blueprint.problem],['VALUE PROPOSITION',blueprint.value],['OPERATING PRINCIPLE',blueprint.mechanism],
    ['SIGNATURE DETAIL',blueprint.signature],['EXPERIENCE FLOW',blueprint.experience],['CORE REQUIREMENTS',blueprint.requirements],
    ['HARD CONSTRAINT',blueprint.hardConstraint||current.brief?.constraint||'No additional constraint supplied.'],
    ['BUILT-IN LIMITATION',blueprint.constraint],['KEY RISK TO TEST',blueprint.risk],['FIRST EXPERIMENT',blueprint.firstTest],
    ['PROTOTYPE PLAN',blueprint.prototype],['SUCCESS SIGNAL',blueprint.successMetric],['UNEXPECTED RIPPLE',blueprint.ripple],
    ['NEXT CONCRETE STEP',blueprint.nextStep],['DESIGN DIRECTIVE',blueprint.designNote]
  ];
  const blueprintFragment=document.createDocumentFragment();
  for(const [labelText,value] of labels){
    const cell=document.createElement('div');cell.className='blueprint-cell';
    const label=document.createElement('span');label.textContent=labelText;
    const detail=document.createElement('p');detail.textContent=String(value||'Not specified.');
    cell.append(label,detail);blueprintFragment.append(cell);
  }
  $('#blueprintGrid').replaceChildren(blueprintFragment);

  const review=current.review||evaluateConcept({chaos:current.chaos,coherent:current.coherent,prompt:current.prompt,audience:current.brief?.audience,outcome:current.brief?.outcome,constraint:current.brief?.constraint,seed:current.seed});
  const boundedScore=value=>Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):0;
  const metrics=[['CLARITY',boundedScore(review.clarity)],['ORIGINALITY',boundedScore(review.originality)],['FEASIBILITY',boundedScore(review.feasibility)],['USEFULNESS',boundedScore(review.usefulness)]];
  const reviewFragment=document.createDocumentFragment();
  const overall=document.createElement('div');overall.className='review-overall';
  const overallValue=document.createElement('strong');overallValue.textContent=String(boundedScore(review.overall));
  const overallScale=document.createElement('span');overallScale.textContent='/ 100';
  const overallCaption=document.createElement('small');overallCaption.textContent='CONCEPT SIGNAL';
  overall.append(overallValue,overallScale,overallCaption);reviewFragment.append(overall);
  for(const [labelText,value] of metrics){
    const metric=document.createElement('div');metric.className='review-metric';
    const metricHead=document.createElement('div');const label=document.createElement('span');label.textContent=labelText;
    const score=document.createElement('b');score.textContent=String(value);metricHead.append(label,score);
    const track=document.createElement('i'),fill=document.createElement('em');fill.style.width=`${value}%`;track.append(fill);
    metric.append(metricHead,track);reviewFragment.append(metric);
  }
  $('#reviewGrid').replaceChildren(reviewFragment);
  $('#reviewNote').textContent=`Strongest signal: ${String(review.strongest||'unavailable')}. Best next improvement: challenge ${String(review.weakest||'an unresolved area')}. These are local heuristic estimates to guide discussion, not proof of quality or feasibility.`;
  $('#creationLineage').textContent=current.parentIds?.length?'FUSION / TWO PARENTS':current.parentId?'MUTATION / DERIVED':'ORIGINAL SPECIMEN';
  $('#saveCreation').textContent=archive.some(x=>x.id===current.id)?'✓ SAVED TO ARCHIVE':'＋ SAVE TO ARCHIVE';
}
async function saveCurrent(){if(!current)return;if(archive.some(x=>x.id===current.id)){toast('This specimen is already in your archive.');return;}if(archive.length>=MAX_ITEMS){toast('Archive is full (300 creations). Export a backup and delete an item before saving more.');return;}archive.unshift({...current,savedAt:new Date().toISOString()});const saved=await persist();renderCurrent();renderArchiveCount();renderRecent();toast(saved?'Saved to your local archive.':'Added for this session, but browser storage failed. Export it now.');}
function mutateCurrent(){if(!current)return;const previous=current;current=mutateCreation(previous,{seed:randomSeed(),chaos:Number($('#chaosRange').value)});renderCurrent();toast('Mutation complete. Original preserved if saved.');}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function exportCreation(item){const payload={format:'hypnograft',formatVersion:1,exportedAt:new Date().toISOString(),creation:item};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),`${slugify(item.title)}.hypnograft`);toast('Creation package exported.');}
function exportSvg(item){downloadBlob(new Blob([renderCreationSvg(item)],{type:'image/svg+xml;charset=utf-8'}),`${slugify(item.title)}.svg`);toast('Vector artwork exported.');}
function exportBuildSheet(item){if(!item)return;const b=item.blueprint||{},r=item.review||{};const rows=[['Concept',item.title],['Category',CATEGORIES[item.category].label],['Direction',item.approach||'Balanced exploration'],['Seed',item.seed],['Description',item.description],['Audience',b.audience],['Problem',b.problem],['Value proposition',b.value],['Core principle',b.mechanism],['Experience',b.experience],['Requirements',b.requirements],['Constraint',b.hardConstraint||item.brief?.constraint],['Risk',b.risk],['Prototype plan',b.prototype],['Success signal',b.successMetric],['First experiment',b.firstTest],['Next step',b.nextStep],['Originality signal',r.originality],['Feasibility signal',r.feasibility],['Review note',r.method||'Local heuristic review; not validation']];const body=`CURIOID / HYPNOGRAFT\nCONCEPT BUILD SHEET\n${'='.repeat(48)}\n\n`+rows.map(([k,v])=>`${k.toUpperCase()}\n${v??'-'}\n`).join('\n');downloadBlob(new Blob([body],{type:'text/plain;charset=utf-8'}),`${slugify(item.title)}-build-sheet.txt`);toast('Build sheet exported.');}
function exportAll(){if(!archive.length){toast('Your archive is empty.');return;}const payload={format:'hypnograft-archive',formatVersion:1,exportedAt:new Date().toISOString(),creations:archive};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'hypnograft-archive.json');toast(`${archive.length} creations exported.`);}
function copySummary(item){const b=item.blueprint||{};const fields=[['Premise',b.premise],['Audience',b.audience],['Problem',b.problem],['Value proposition',b.value],['Purpose',b.purpose],['Operating principle',b.mechanism],['Signature detail',b.signature],['Experience flow',b.experience],['Requirements',b.requirements],['Hard constraint',b.hardConstraint],['Key risk',b.risk],['Prototype plan',b.prototype],['Success signal',b.successMetric],['First experiment',b.firstTest],['Next step',b.nextStep],['Limitation',b.constraint],['Unexpected ripple',b.ripple]];const text=`${item.title}\n${CATEGORIES[item.category].label} · HYPNOGRAFT / CURIOID\n\n${item.description}\n\nBUILD BLUEPRINT\n${fields.map(([k,v])=>`${k}: ${v||'-'}`).join('\n')}\n\nCONCEPT REVIEW / HEURISTIC ONLY\n${JSON.stringify(item.review||{})}\n\nTraits: ${item.traits.join(', ')}\nSeed: ${item.seed}\n\nMade with HYPNOGRAFT on CURIOID - Imagine what doesn't exist.`;if(navigator.clipboard?.writeText){navigator.clipboard.writeText(text).then(()=>toast('Creation summary copied.')).catch(()=>fallbackCopy(text));}else fallbackCopy(text);}
function fallbackCopy(text){const t=document.createElement('textarea');t.value=text;document.body.append(t);t.select();try{document.execCommand('copy');toast('Creation summary copied.');}catch{toast('Copy unavailable in this browser.');}t.remove();}
function renderArchiveCount(){$('#archiveCount').textContent=archive.length;$('#archiveSummary').textContent=`${archive.length} SAVED CREATION${archive.length===1?'':'S'}`;updateStorageMeter();renderFiles();}
function createCreationSvgNode(item){
  const fallback=()=>{const glyph=document.createElement('span');glyph.className='creation-art-fallback';glyph.textContent='✳';return glyph;};
  try{
    const parsed=new DOMParser().parseFromString(renderCreationSvg(item),'image/svg+xml');
    const root=parsed.documentElement;
    if(!root||root.localName!=='svg'||root.namespaceURI!=='http://www.w3.org/2000/svg'||parsed.getElementsByTagName('parsererror').length)return fallback();
    const allowedElements=new Set(['svg','defs','radialGradient','stop','filter','feGaussianBlur','rect','circle','g','path','text']);
    const allowedAttributes=new Set(['xmlns','viewBox','role','aria-label','id','stop-color','offset','stdDeviation','width','height','fill','cx','cy','r','opacity','filter','transform','d','stroke','stroke-width','stroke-dasharray','x','y','font-family','font-size','letter-spacing']);
    for(const element of [root,...root.querySelectorAll('*')]){
      if(element.namespaceURI!=='http://www.w3.org/2000/svg'||!allowedElements.has(element.localName))return fallback();
      for(const attribute of [...element.attributes]){
        if(!allowedAttributes.has(attribute.name)||/^on/i.test(attribute.name))return fallback();
        if(['fill','filter'].includes(attribute.name)&&attribute.value.startsWith('url(')&&!/^url\(#[a-z0-9_-]+\)$/i.test(attribute.value))return fallback();
      }
    }
    return document.importNode(root,true);
  }catch{return fallback();}
}
function creationCardElement(item,mode='archive'){
  const article=document.createElement('article');article.className=`${mode}-card`;
  const art=document.createElement('div');art.className=`${mode}-art`;art.append(createCreationSvgNode(item));
  const body=document.createElement('div');body.className=`${mode}-body`;
  const kicker=document.createElement('span');kicker.className='card-kicker';
  const score=Number.isFinite(item.review?.overall)?Math.max(0,Math.min(100,Math.round(item.review.overall))):'-';
  kicker.textContent=`${CATEGORIES[item.category]?.label||'CONCEPT'} / ${item.seed} · SIGNAL ${score}`;
  const title=document.createElement('h3');title.textContent=item.title;
  const description=document.createElement('p');description.textContent=item.description;body.append(kicker,title,description);
  const actions=document.createElement('div');actions.className='card-actions';
  const definitions=[['view','INSPECT'],['remix','MUTATE ↗']];
  if(mode==='archive')definitions.push(['fuse','FUSE +'],['export','EXPORT ↓'],['delete','DELETE ×']);
  for(const [action,label] of definitions){const button=document.createElement('button');button.type='button';button.dataset.cardAction=action;button.dataset.id=item.id;button.textContent=label;actions.append(button);}
  article.append(art,body,actions);return article;
}
function renderRecent(){
  const root=$('#recentList'),fragment=document.createDocumentFragment(),items=archive.slice(0,3);
  if(items.length){
    for(const item of items){
      const row=document.createElement('div');row.className='recent-row';row.dataset.openId=item.id;
      const art=document.createElement('div');art.className='mini-art';art.append(createCreationSvgNode(item));
      const body=document.createElement('div');const title=document.createElement('strong');title.textContent=item.title;
      const category=CATEGORIES[item.category]?.label||'CONCEPT';const signal=Number.isFinite(item.review?.overall)?item.review.overall:'-';
      const meta=document.createElement('small');meta.textContent=`${category.toUpperCase()} · SIGNAL ${signal} · SEED ${item.seed}`;
      body.append(title,meta);row.append(art,body);fragment.append(row);
    }
  }else{const empty=document.createElement('div');empty.className='empty-mini';empty.textContent='Your first strange idea will appear here.';fragment.append(empty);}
  root.replaceChildren(fragment);
}
function renderArchive(){
  const query=$('#archiveSearch').value.trim().toLowerCase();
  let items=archive.filter(item=>!query||`${item.title} ${item.description} ${item.category} ${item.approach||''} ${item.brief?.audience||''} ${Object.values(item.blueprint||{}).join(' ')}`.toLowerCase().includes(query));
  const sort=$('#archiveSort').value;if(sort==='oldest')items.reverse();if(sort==='name')items.sort((a,b)=>a.title.localeCompare(b.title));if(sort==='quality')items.sort((a,b)=>(b.review?.overall||0)-(a.review?.overall||0));
  const shown=items.slice(0,archiveVisibleCount),root=$('#archiveGrid'),fragment=document.createDocumentFragment();
  if(items.length){
    for(const item of shown)fragment.append(creationCardElement(item,'archive'));
    if(items.length>shown.length){const more=document.createElement('button');more.type='button';more.className='outline-button archive-load-more';more.dataset.loadMore='';more.textContent=`LOAD MORE (${items.length-shown.length} REMAINING) ↓`;fragment.append(more);}
  }else{
    const empty=document.createElement('div');empty.className='archive-empty';const icon=document.createElement('span');icon.textContent='▤';
    const title=document.createElement('h2');title.textContent=archive.length?'NO MATCHING CREATIONS.':'YOUR ARCHIVE IS A BLANK UNIVERSE.';
    const detail=document.createElement('p');detail.textContent=archive.length?'Try another search.':'Save a creation from HYPNOGRAFT and it will live here on this device.';
    const create=document.createElement('button');create.type='button';create.className='primary-cta';create.dataset.openForge='anything';create.textContent='CREATE SOMETHING ↗';
    empty.append(icon,title,detail,create);fragment.append(empty);
  }
  root.replaceChildren(fragment);renderArchiveCount();
}
let demos=createDemoSet();
function renderDiscoveries(){
  const root=$('#discoveryGrid'),fragment=document.createDocumentFragment();
  const items=demos.filter(item=>exploreFilter==='all'||item.category===exploreFilter);
  for(const item of items)fragment.append(creationCardElement(item,'discovery'));
  root.replaceChildren(fragment);
}
function inspect(item){
  const blueprint=item.blueprint||{};
  const dossier=[['AUDIENCE',blueprint.audience],['PROBLEM',blueprint.problem],['VALUE',blueprint.value],['PURPOSE',blueprint.purpose],['OPERATING PRINCIPLE',blueprint.mechanism],['EXPERIENCE FLOW',blueprint.experience],['REQUIREMENTS',blueprint.requirements],['HARD CONSTRAINT',blueprint.hardConstraint],['KEY RISK',blueprint.risk],['PROTOTYPE PLAN',blueprint.prototype],['SUCCESS SIGNAL',blueprint.successMetric],['LIMITATION',blueprint.constraint],['FIRST EXPERIMENT',blueprint.firstTest],['NEXT STEP',blueprint.nextStep],['UNEXPECTED RIPPLE',blueprint.ripple]];
  const root=$('#detailDialogContent'),fragment=document.createDocumentFragment();
  const eyebrow=document.createElement('div');eyebrow.className='eyebrow';eyebrow.textContent=`SPECIMEN INSPECTION / ${item.seed}`;
  const art=document.createElement('div');art.className='detail-art';art.append(createCreationSvgNode(item));
  const kicker=document.createElement('div');kicker.className='card-kicker';kicker.textContent=CATEGORIES[item.category]?.label||'CONCEPT';
  const title=document.createElement('h2');title.textContent=item.title;
  const description=document.createElement('p');description.textContent=item.description;
  const traits=document.createElement('div');traits.className='detail-traits';
  for(const trait of item.traits){const chip=document.createElement('span');chip.className='trait-chip';chip.textContent=trait;traits.append(chip);}
  const dossierRoot=document.createElement('div');dossierRoot.className='inspect-dossier';
  const heading=document.createElement('div');heading.className='blueprint-heading';const headingTitle=document.createElement('span');headingTitle.textContent='CURIOID PROJECT DOSSIER';
  const headingMeta=document.createElement('small');headingMeta.textContent=`SEED ${item.seed}`;heading.append(headingTitle,headingMeta);dossierRoot.append(heading);
  for(const [labelText,value] of dossier){const row=document.createElement('div');row.className='inspect-dossier-row';const label=document.createElement('span');label.textContent=labelText;const detail=document.createElement('p');detail.textContent=String(value||'Not specified.');row.append(label,detail);dossierRoot.append(row);}
  const actions=document.createElement('div');actions.className='creation-actions';
  for(const [action,label,className] of [['studio','▦ OPEN IN STUDIO','action-primary'],['remix','⟳ MUTATE THIS','action-secondary'],['export','↓ EXPORT','action-secondary'],['build','↓ BUILD SHEET','action-secondary']]){const button=document.createElement('button');button.type='button';button.className=className;button.dataset.dialogAction=action;button.dataset.id=item.id;button.textContent=label;actions.append(button);}
  fragment.append(eyebrow,art,kicker,title,description,traits,dossierRoot,actions);root.replaceChildren(fragment);$('#detailDialog').showModal();
}

function findItem(id){return archive.find(x=>x.id===id)||demos.find(x=>x.id===id);}
function remixItem(id){const item=findItem(id);if(!item)return;current=mutateCreation(item,{seed:randomSeed(),chaos:item.chaos});setCategory(current.category);renderCurrent();navigate('forge');toast('Remix created. Save it to keep it.');}
let archiveImportBusy=false;
function importFile(file){if(!file)return;if(archiveImportBusy){toast('An archive import is already being processed.');return;}if(file.size>5*1024*1024){toast('Import is too large (5 MB maximum).');return;}const reader=new FileReader();archiveImportBusy=true;reader.onload=async()=>{try{const data=JSON.parse(reader.result);const incoming=['hypnograft-archive','dreamforge-archive'].includes(data.format)?data.creations:[data.creation||data];if(!Array.isArray(incoming)||incoming.length>MAX_ITEMS)throw new Error('Unsupported or oversized archive');const merged=mergeCreationArchive(archive,incoming,MAX_ITEMS);archive=merged.archive;const saved=await persist();renderArchive();renderRecent();const {imported:count,invalid,duplicates,capacitySkipped}=merged;const details=[`${count} imported`,`${invalid} invalid skipped`,`${duplicates} duplicates skipped`];if(capacitySkipped)details.push(`${capacitySkipped} skipped (300-item limit)`);if(!saved)details.push('storage failed · export this session');toast(details.join(' · ')+'.');}catch(e){toast(`Import failed: ${e.message}`);}finally{archiveImportBusy=false;}};reader.onerror=()=>{archiveImportBusy=false;toast('Could not read that file.');};reader.readAsText(file);} 
function updateDaily(){const d=makeDailyChallenge();$('#dailyDate').textContent=d.key;$('#dailyTitle').textContent=d.title;$('#dailyPrompt').textContent=d.prompt;$('#tryDaily').dataset.prompt=d.prompt;}
function exportRawRecovery(){try{const payload={format:'hypnograft-raw-recovery',exportedAt:new Date().toISOString(),archiveRaw:localStorage.getItem(STORE),studioRaw:localStorage.getItem(STUDIO_STORE),warnings:[archiveRecoveryWarning,studioRecoveryWarning,archiveConflictWarning,studioConflictWarning].filter(Boolean)};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'hypnograft-raw-recovery.json');toast('Raw recovery data exported. Keep this file unchanged.');}catch{toast('Could not read local storage for recovery export.');}}
async function runMigrationPreview(){
  const output=$('#migrationPreviewOutput');output.textContent='Inspecting local records without modifying them…';
  try{
    const report=await previewLegacyWorkspaceMigration({storage:localStorage});
    const lines=report.records.map(item=>`${item.present?'PRESENT':'EMPTY'}  ${item.key}  ·  ${item.estimatedBytes} estimated bytes${item.sha256?`  ·  SHA-256 ${item.sha256.slice(0,16)}…`:''}`);
    let migrationLine='No IndexedDB shadow-copy state has been checked.';
    if(globalThis.indexedDB){
      const db=await openWorkspaceDatabase();
      try{const state=await getLegacyWorkspaceMigrationStatus(db);migrationLine=state.present?`SHADOW COPY · ${state.status} · ${state.chunksWritten||0}/${state.totalChunks||0} chunks · ${state.copiedKeys||0} key(s)`:'No shadow copy exists yet.';}finally{db.close();}
    }
    output.textContent=`READ-ONLY PREVIEW · ${report.recordCount} stored record(s) · ${report.totalCharacters} characters · ${report.estimatedBytes} estimated bytes · source unchanged\n${lines.join('\n')}\n${migrationLine}\nNo source data or active storage path was changed.`;
  }catch(error){output.textContent=`PREVIEW UNAVAILABLE · ${error?.message||'Could not inspect local storage.'}\nNo source data was changed.`;}
}
async function runMigrationCopy(){
  const output=$('#migrationPreviewOutput'),button=$('#runMigrationCopy');
  if(!globalThis.indexedDB){output.textContent='MIGRATION UNAVAILABLE · IndexedDB is not available in this browser context. Original localStorage data is untouched.';return;}
  if(button?.disabled)return;
  if(button)button.disabled=true;
  output.textContent='Opening the local workspace database…';
  let db=null;
  try{
    db=await openWorkspaceDatabase();
    const result=await resumeLegacyWorkspaceMigration({db,storage:localStorage,onProgress:progress=>{
      output.textContent=`COPYING SHADOW DATA · ${progress.chunksWritten}/${progress.totalChunks} chunks · ${progress.sourceKey}\nProgress is committed in small atomic batches. You can close the tab and resume later.`;
    }});
    output.textContent=`${result.status.toUpperCase()} · ${result.copiedKeys} source key(s) · ${result.chunksWritten}/${result.totalChunks} chunks · ${result.estimatedBytes} estimated bytes\nSHA-256 read-back verification passed. Original localStorage remains intact and remains the active storage path. No automatic cutover occurred.${result.resumed?' This run resumed an existing checkpoint.':''}`;
    toast('Verified shadow migration saved. Original data was preserved.');
  }catch(error){
    output.textContent=`MIGRATION PAUSED / NOT VERIFIED · ${error?.message||'The operation could not complete.'}\nThe original localStorage records were not deleted or switched. Close other HYPNOGRAFT tabs if a concurrency warning appears, then preview and resume.`;
    toast('Migration did not complete. Original data remains available.');
  }finally{try{db?.close();}catch{}if(button)button.disabled=false;}
}
async function discardMigrationCopy(){
  if(!globalThis.indexedDB){toast('IndexedDB is unavailable.');return;}
  if(!confirm('Discard only the HYPNOGRAFT legacy migration shadow copy? Original localStorage data and all active projects remain untouched.'))return;
  let db=null;
  try{db=await openWorkspaceDatabase();const result=await clearLegacyWorkspaceMigration(db);$('#migrationPreviewOutput').textContent=`SHADOW COPY DISCARDED · ${result.removedChunks} migration chunk(s) removed.\nOriginal localStorage records and active workspace remain untouched.`;toast('Migration shadow copy discarded.');}
  catch(error){$('#migrationPreviewOutput').textContent=`COULD NOT DISCARD SHADOW COPY · ${error?.message||'IndexedDB error.'}\nOriginal localStorage remains untouched.`;}
  finally{try{db?.close();}catch{}}
}
function runDiagnostics(){const storageReport=inspectStorageHealth(localStorage,LOCAL_STORAGE_BUDGET_BYTES);const hostInspection=(()=>{try{return inspectCurioidHost(window);}catch{return {available:false,compatible:false};}})();const checks=[['Procedural engine',typeof createCreation==='function'],['Concept review',typeof evaluateConcept==='function'&&Number.isFinite(evaluateConcept({seed:1}).overall)],['Build-sheet exporter',typeof exportBuildSheet==='function'],['Local storage read/write',(()=>{try{const k='df-test';localStorage.setItem(k,'1');const ok=localStorage.getItem(k)==='1';localStorage.removeItem(k);return ok;}catch{return false;}})()],['Studio project persistence',(()=>{try{const k='df-studio-test';localStorage.setItem(k,'1');const ok=localStorage.getItem(k)==='1';localStorage.removeItem(k);return ok;}catch{return false;}})()],['Storage reset state is writable',isStorageEpochWritable(loadedStorageEpoch)],['Storage within conservative budget',storageReport.available&&storageReport.usedBytes<=storageReport.budgetBytes],['IndexedDB API available (not active)',Boolean(globalThis.indexedDB)],['Web Locks API available',Boolean(navigator.locks?.request)],['Service Worker API available',Boolean(navigator.serviceWorker)],['SVG renderer',renderCreationSvg(createCreation({seed:1})).includes('<svg')],['Download API',typeof URL.createObjectURL==='function'],['Secure context',window.isSecureContext||location.hostname==='localhost'],['CURIOID parent bridge (standalone mode is allowed)',!hostInspection.available||(hostInspection.compatible&&Boolean(curioidIntegration?.connected))]];const warnings=[archiveRecoveryWarning,studioRecoveryWarning,archiveConflictWarning,studioConflictWarning].filter(Boolean);const pass=checks.filter(x=>x[1]).length;const output=checks.map(x=>`${x[1]?'PASS':'WARN'}  ${x[0]}`).join('   ·   ')+`   |   ${pass}/${checks.length} checks passed`+(warnings.length?`   |   RECOVERY WARNING: ${warnings.join(' ')}`:'');$('#diagnosticOutput').textContent=output;if($('#settingsDiagnosticResult'))$('#settingsDiagnosticResult').textContent=output;toast(warnings.length?'Diagnostics found data recovery warnings. Export recoverable data before saving.':`Diagnostics complete: ${pass}/${checks.length} checks passed.`);}
function updateClock(){const d=new Date();const value=d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});$('#clock').textContent=value;const menuClock=$('#platformMenuClock');if(menuClock)menuClock.textContent=value;}
async function clearData(){
  if(!confirm('Clear ALL HYPNOGRAFT local data in this browser, including creations, Studio projects, Career Suite drafts, notes and snapshots? Export your backups first. This cannot be undone.'))return;
  clearTimeout(shellPreferenceSaveTimer);shellPreferenceSaveTimer=null;
  let destructivePhaseStarted=false;
  try{
    const nextEpoch=`${Date.now()}-${randomSeed()}`;
    await withExclusiveStorageLock(ARCHIVE_LOCK,()=>withExclusiveStorageLock(STUDIO_LOCK,()=>withExclusiveStorageLock(LEGACY_CAREER_LOCK,()=>{
      localStorage.setItem(STORAGE_EPOCH_KEY,`clearing:${nextEpoch}`);
      destructivePhaseStarted=true;
      for(const key of [STORAGE_KEYS.archive,STORAGE_KEYS.studio,STORAGE_KEYS.careerSuite,STORAGE_KEYS.shellPreferences])localStorage.removeItem(key);
      localStorage.setItem(STORAGE_EPOCH_KEY,nextEpoch);
    })));
    loadedStorageEpoch=nextEpoch;
  }catch(error){toast(destructivePhaseStarted?'Clear was interrupted after deletion began. Some local items may already have been removed. Reload, then retry Clear all to finish the reset before restoring backups.':'Could not begin the clear operation. Existing local records were not deliberately changed.');return;}
  shellPreferences=createDefaultShellPreferences();applyShellPreferences();
  archive=[];archiveBaselineRaw=null;archiveBaseline=[];archiveRecoveryWarning='';archiveConflictWarning='';
  studioLibrary=[];studioProject=null;studioBaselineRaw=null;studioBaselineProjects=[];studioRecoveryWarning='';studioConflictWarning='';studioDirty=false;studioMutationRevision++;
  current=null;$('#exportRecoveryData').hidden=true;window.dispatchEvent(new Event('hypnograft:local-data-cleared'));
  $('#creationResult').hidden=true;$('#emptyResult').hidden=false;renderArchive();renderRecent();renderArchiveCount();renderFiles();renderDesktopSurface();updateStorageMeter();await navigate('home');
  toast('Creation archive, Studio workspace and Career Suite cleared.');
}

function fuseFromArchive(id){const a=findItem(id);const candidates=archive.filter(x=>x.id!==id);if(!a||!candidates.length){toast('Save at least two creations to fuse them.');return;}const b=candidates[0];current=fuseCreations(a,b,{seed:randomSeed(),chaos:88});setCategory(current.category);renderCurrent();navigate('forge');toast(`Fused ${a.title} with ${b.title}.`);}

const PRESSURE_TESTS=[
  ['THE 10-SECOND TEST','Can someone understand the core promise in ten seconds without an explanation?'],
  ['THE NO-BUDGET TEST','What is the smallest version you could test with materials and tools you already have?'],
  ['THE OPPOSITE TEST','What happens if the main assumption is reversed? Does a more interesting concept appear?'],
  ['THE FAILURE TEST','How could this fail in a surprising way, and can that failure become a feature?'],
  ['THE ACCESSIBILITY TEST','Can someone use the core experience with one hand, low vision, or no sound?'],
  ['THE STRANGER TEST','Would a person outside the intended audience understand why this matters?'],
  ['THE SUBTRACTION TEST','Remove one major feature. Does the concept become clearer or more distinctive?'],
  ['THE REALITY TEST','What is the riskiest assumption, and what is the cheapest experiment that could challenge it?'],
  ['THE DELIGHT TEST','Where is the tiny moment that makes someone want to show another person?']
];
const STUDIO_PROMPTS=['What is the smallest version that still feels like the real thing?','What should this deliberately refuse to do?','What would make this feel unmistakably different after one minute?','Which part could be made physical, tactile, audible or spatial?','What happens if two unrelated features collide?','What can the user change, discover or influence?'];
function makeStudioProject(item){const bp=item.blueprint||{};return {format:'hypnograft-studio',version:1,id:`studio-${item.id}`,creation:normalizeCreation(item),title:item.title||'Untitled project',tagline:bp.premise||item.description||'',audience:bp.audience||item.brief?.audience||'Curious people',goal:bp.purpose||bp.value||item.description||'',firstStep:bp.firstTest||bp.nextStep||'Explore the first interaction',success:bp.successMetric||'A person understands the value and wants to continue.',notes:'',tasks:[{id:'t-brief',title:'Clarify the core promise',status:'todo'},{id:'t-flow',title:'Map the first user interaction',status:'todo'},{id:'t-test',title:'Run one small reality check',status:'todo'},{id:'t-refine',title:'Refine after the first test',status:'todo'}],canvasNodes:createStarterProjectMap(item),groups:[],assets:[],mapView:{zoom:1,left:0,top:0},career:null,snapshots:[],updatedAt:new Date().toISOString()};}
function boundedText(value,fallback='',max=1000){return String(value??fallback).slice(0,max);}
function normalizeStudioTask(task,index=0){return {id:(boundedText(task?.id,`task-${index}`,100).replace(/[<>"']/g,'')||`task-${index}`),title:boundedText(task?.title,'Untitled task',140),status:['todo','doing','done'].includes(task?.status)?task.status:'todo'};}
function hasStudioTaskNormalizationLoss(raw,normalized){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!normalized)return true;
  if(Object.keys(raw).some(key=>!['id','title','status'].includes(key)))return true;
  if(typeof raw.id!=='string'||!raw.id||raw.id.length>100||/[<>"']/.test(raw.id))return true;
  if(typeof raw.title!=='string'||raw.title.length>140)return true;
  if(!['todo','doing','done'].includes(raw.status))return true;
  return raw.id!==normalized.id||raw.title!==normalized.title||raw.status!==normalized.status;
}
function normalizeStudioSnapshot(snapshot,index=0,projectTitle='Untitled project'){if(!snapshot||typeof snapshot!=='object'||!snapshot.data?.creation)return null;const d=snapshot.data;const tasks=Array.isArray(d.tasks)?d.tasks.slice(0,80).map(normalizeStudioTask):[];const nodes=normalizeProjectMap(d.canvasNodes,d.creation);const wf=normalizeProjectWorkflow(d,nodes,tasks);return {id:boundedText(snapshot.id,`version-${index}`,100).replace(/[<>"']/g,''),label:boundedText(snapshot.label,`Snapshot ${index+1}`,60),createdAt:Number.isFinite(Date.parse(snapshot.createdAt))?new Date(snapshot.createdAt).toISOString():new Date().toISOString(),data:{title:boundedText(d.title,projectTitle,90),tagline:boundedText(d.tagline,'',260),audience:boundedText(d.audience,'',140),goal:boundedText(d.goal,'',300),firstStep:boundedText(d.firstStep,'',120),success:boundedText(d.success,'',220),notes:boundedText(d.notes,'',12000),tasks,canvasNodes:nodes.map(n=>normalizeMapNodeWorkflow(n,wf.groups,tasks,wf.assets)),groups:wf.groups,assets:wf.assets,mapView:wf.mapView,career:d.career&&typeof d.career==='object'?normalizeCareerData(d.career):null,creation:normalizeCreation(d.creation)}};}
function safeNormalizeStudioProject(raw){try{return normalizeStudioProject(raw);}catch{return null;}}
function safeNormalizeStudioSnapshot(raw,index,title){try{return normalizeStudioSnapshot(raw,index,title);}catch{return null;}}
function normalizeUniqueIds(items,prefix){const seen=new Set();return items.map((item,index)=>{let id=item.id;if(seen.has(id)){id=`${prefix}-${index}`;while(seen.has(id))id+=`-${index}`;item={...item,id};}seen.add(id);return item;});}
function hasStudioSnapshotNormalizationLoss(raw,normalized){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(key=>!['id','label','createdAt','data'].includes(key))||!raw.data||typeof raw.data!=='object'||Array.isArray(raw.data))return true;
  if(typeof raw.id!=='string'||!raw.id||raw.id.length>100||/[<>"']/.test(raw.id))return true;
  if(typeof raw.label!=='string'||raw.label.length>60||!Number.isFinite(Date.parse(raw.createdAt)))return true;
  const d=raw.data,n=normalized?.data;
  if(!n||hasCreationNormalizationLoss(d.creation))return true;
  if(Object.keys(d).some(key=>!['title','tagline','audience','goal','firstStep','success','notes','tasks','canvasNodes','groups','assets','mapView','career','creation'].includes(key)))return true;
  if(hasProjectWorkflowNormalizationLoss(d,n?.canvasNodes||[],n?.tasks||[]))return true;
  if(Array.isArray(d.tasks)&&(d.tasks.length>80||d.tasks.length!==n.tasks.length||d.tasks.some((task,index)=>hasStudioTaskNormalizationLoss(task,n.tasks[index]))))return true;
  if(d.tasks!=null&&!Array.isArray(d.tasks))return true;
  if(hasProjectMapNormalizationLoss(d.canvasNodes))return true;
  if(d.career!=null&&hasCareerNormalizationLoss(d.career))return true;
  const fields={title:90,tagline:260,audience:140,goal:300,firstStep:120,success:220,notes:12000};
  for(const [key,max] of Object.entries(fields))if(d[key]!=null&&(typeof d[key]!=='string'||d[key].length>max))return true;
  return false;
}
function hasStudioNormalizationLoss(raw,normalized){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!normalized||hasCreationNormalizationLoss(raw.creation))return true;
  const allowed=['format','version','id','creation','title','tagline','audience','goal','firstStep','success','notes','tasks','canvasNodes','groups','assets','mapView','career','snapshots','updatedAt','parentProjectId','sourceReference','appVersion','exportedAt','exportNotice'];
  if(Object.keys(raw).some(key=>!allowed.includes(key)))return true;
  if(raw.format!=null&&!['hypnograft-studio','dreamforge-studio'].includes(raw.format))return true;
  if(raw.version!=null&&raw.version!==1)return true;
  if(raw.id!=null&&(typeof raw.id!=='string'||!raw.id||raw.id.length>120||/[<>"']/.test(raw.id)||raw.id!==normalized.id))return true;
  if(raw.updatedAt!=null&&!Number.isFinite(Date.parse(raw.updatedAt)))return true;
  if(raw.appVersion!=null&&(typeof raw.appVersion!=='string'||raw.appVersion.length>40))return true;
  if(raw.exportedAt!=null&&!Number.isFinite(Date.parse(raw.exportedAt)))return true;
  if(raw.exportNotice!=null&&(typeof raw.exportNotice!=='string'||raw.exportNotice.length>300))return true;
  if(raw.sourceReference!=null){const ref=raw.sourceReference;if(!ref||typeof ref!=='object'||Array.isArray(ref)||Object.keys(ref).some(key=>!['schemaVersion','sourceExperienceId','artifactType','artifactId','title','importedAt'].includes(key))||ref.schemaVersion!==1||!isHypnograftSourceReference(ref)||typeof ref.artifactId!=='string'||!/^[a-z0-9][a-z0-9._:-]{0,95}$/i.test(ref.artifactId)||typeof ref.title!=='string'||!ref.title||ref.title.length>160||typeof ref.importedAt!=='string'||!Number.isFinite(Date.parse(ref.importedAt)))return true;}
  if(Array.isArray(raw.tasks)&&(raw.tasks.length>80||raw.tasks.length!==normalized.tasks.length||raw.tasks.some((task,index)=>hasStudioTaskNormalizationLoss(task,normalized.tasks[index]))))return true;
  if(raw.tasks!=null&&!Array.isArray(raw.tasks))return true;
  if(Array.isArray(raw.snapshots)&&(raw.snapshots.length>10||raw.snapshots.length!==normalized.snapshots.length))return true;
  if(raw.snapshots!=null&&!Array.isArray(raw.snapshots))return true;
  if(Array.isArray(raw.canvasNodes)&&hasProjectMapNormalizationLoss(raw.canvasNodes))return true;
  if(raw.canvasNodes!=null&&!Array.isArray(raw.canvasNodes))return true;
  if(raw.career!=null&&hasCareerNormalizationLoss(raw.career))return true;
  if(hasProjectWorkflowNormalizationLoss(raw,normalized.canvasNodes,normalized.tasks))return true;
  const fields={title:90,tagline:260,audience:140,goal:300,firstStep:120,success:220,notes:12000,parentProjectId:120};
  for(const [key,max] of Object.entries(fields))if(raw[key]!=null&&(typeof raw[key]!=='string'||raw[key].length>max))return true;
  if(Array.isArray(raw.tasks)){const ids=raw.tasks.map(t=>t?.id);if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return true;}
  if(Array.isArray(raw.snapshots)){
    const ids=raw.snapshots.map(v=>v?.id);
    if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return true;
    for(let i=0;i<raw.snapshots.length;i++)if(hasStudioSnapshotNormalizationLoss(raw.snapshots[i],normalized.snapshots[i]))return true;
  }
  return false;
}
function copyJson(value){return JSON.parse(JSON.stringify(value));}
function normalizeStudioProject(raw){if(!raw||typeof raw!=='object'||!raw.creation)return null;const creation=normalizeCreation(raw.creation),project=makeStudioProject(creation);project.id=(boundedText(raw.id||project.id,project.id,120).replace(/[<>"']/g,'')||project.id);project.title=boundedText(raw.title,creation.title||'Imported project',90);project.tagline=boundedText(raw.tagline,project.tagline,260);project.audience=boundedText(raw.audience,project.audience,140);project.goal=boundedText(raw.goal,project.goal,300);project.firstStep=boundedText(raw.firstStep,project.firstStep,120);project.success=boundedText(raw.success,project.success,220);project.notes=boundedText(raw.notes,'',12000);project.tasks=normalizeUniqueIds(Array.isArray(raw.tasks)?raw.tasks.slice(0,80).map(normalizeStudioTask):project.tasks,'recovered-task');project.canvasNodes=normalizeProjectMap(raw.canvasNodes,creation);const workflow=normalizeProjectWorkflow(raw,project.canvasNodes,project.tasks);project.groups=workflow.groups;project.assets=workflow.assets;project.mapView=workflow.mapView;project.canvasNodes=project.canvasNodes.map(n=>normalizeMapNodeWorkflow(n,project.groups,project.tasks,project.assets));project.career=raw.career&&typeof raw.career==='object'?normalizeCareerData(raw.career):null;project.snapshots=normalizeUniqueIds(Array.isArray(raw.snapshots)?raw.snapshots.slice(0,10).map((v,i)=>safeNormalizeStudioSnapshot(v,i,project.title)).filter(Boolean):[],'recovered-snapshot');project.updatedAt=Number.isFinite(Date.parse(raw.updatedAt))?new Date(raw.updatedAt).toISOString():new Date().toISOString();project.parentProjectId=boundedText(raw.parentProjectId,'',120);if(raw.sourceReference&&typeof raw.sourceReference==='object'&&!Array.isArray(raw.sourceReference))project.sourceReference={schemaVersion:1,sourceExperienceId:'hypnograft',artifactType:HYPNOGRAFT_ARTIFACT_TYPE,artifactId:boundedText(raw.sourceReference.artifactId,'',96),title:boundedText(raw.sourceReference.title,'Imported HYPNOGRAFT project',160),importedAt:boundedText(raw.sourceReference.importedAt,new Date().toISOString(),64)};return project;}
function hasStudioWorkspaceEnvelopeLoss(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return true;
  if(!['hypnograft-studio-library','dreamforge-studio-library'].includes(raw.format)||raw.version!==1)return true;
  if(Object.keys(raw).some(key=>!['format','version','activeId','projects'].includes(key)))return true;
  if(raw.activeId!=null&&(typeof raw.activeId!=='string'||raw.activeId.length>120||/[<>"']/.test(raw.activeId)))return true;
  if(!Array.isArray(raw.projects)||raw.projects.length>8)return true;
  const ids=raw.projects.map(project=>project?.id);
  if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return true;
  return raw.activeId!=null&&!ids.includes(raw.activeId);
}
function parseStudioWorkspace(rawText){
  if(rawText===null)return {ok:true,projects:[],activeId:null};
  try{
    const raw=JSON.parse(rawText);let sources,activeId=null;
    if(['hypnograft-studio-library','dreamforge-studio-library'].includes(raw?.format)&&raw.version===1){if(hasStudioWorkspaceEnvelopeLoss(raw))return {ok:false,reason:'The stored workspace envelope contains unsupported or oversized fields.'};sources=raw.projects;activeId=raw.activeId||null;}
    else if(['hypnograft-studio','dreamforge-studio'].includes(raw?.format)&&raw.version===1&&raw.creation){sources=[raw];activeId=raw.id||null;}
    else return {ok:false,reason:'The other tab stored an unsupported workspace format.'};
    const projects=sources.map(safeNormalizeStudioProject);
    if(projects.some((project,index)=>!project||hasStudioNormalizationLoss(sources[index],project)))return {ok:false,reason:'The other tab stored a project that would lose nested data during normalization.'};
    if(new Set(projects.map(p=>p.id)).size!==projects.length)return {ok:false,reason:'The other tab stored duplicate project identifiers.'};
    return {ok:true,projects,activeId};
  }catch{return {ok:false,reason:'The other tab stored malformed project data.'};}
}
function captureStudioBaseline(rawText=localStorage.getItem(STUDIO_STORE)){
  const parsed=parseStudioWorkspace(rawText);
  if(!parsed.ok)return false;
  studioBaselineRaw=rawText;
  studioBaselineProjects=parsed.projects.map(copyJson);
  return true;
}
function loadStudio(){try{const stored=localStorage.getItem(STUDIO_STORE);studioBaselineRaw=stored;studioBaselineProjects=[];if(!stored)return null;const raw=JSON.parse(stored);if(['hypnograft-studio-library','dreamforge-studio-library'].includes(raw?.format)&&raw.version===1){if(hasStudioWorkspaceEnvelopeLoss(raw)){studioRecoveryWarning='The Studio workspace envelope contains unsupported or oversized fields. The original data was left untouched for recovery.';studioLibrary=[];return null;}const bounded=raw.projects.slice(0,8);studioLibrary=bounded.map(safeNormalizeStudioProject).filter(Boolean);if(raw.projects.some((source,index)=>{const normalized=safeNormalizeStudioProject(source);return !normalized||hasStudioNormalizationLoss(source,normalized);}))studioRecoveryWarning='One or more stored projects contain oversized or invalid nested data that would be truncated by normalization. The original browser data was preserved; export raw recovery data before replacing it.';if(raw.projects.length>8)studioRecoveryWarning='The stored workspace contains more than eight projects. The original was left untouched; export raw recovery data before replacing it.';if(studioLibrary.length!==raw.projects.length&&raw.projects.length<=8)studioRecoveryWarning='Some Studio projects were invalid and were skipped. The original browser data was left untouched until you recover it.';if(new Set(studioLibrary.map(p=>p.id)).size!==studioLibrary.length)studioRecoveryWarning='The Studio workspace contains duplicate project identifiers. The original data was left untouched for recovery.';studioBaselineProjects=studioLibrary.map(copyJson);return studioLibrary.find(p=>p.id===raw.activeId)||studioLibrary[0]||null;}if(['hypnograft-studio','dreamforge-studio'].includes(raw?.format)&&raw.version===1&&raw.creation){const legacy=normalizeStudioProject(raw);if(!legacy||hasStudioNormalizationLoss(raw,legacy)){studioRecoveryWarning='The stored legacy Studio project contains unsupported or oversized fields. Its original data was preserved; export raw recovery data before replacing it.';studioLibrary=[];return null;}studioLibrary=[legacy];studioBaselineProjects=studioLibrary.map(copyJson);return legacy;}studioRecoveryWarning='Studio data uses an unsupported format. The original browser data was left untouched.';}catch{studioRecoveryWarning='Studio data could not be read (possibly malformed JSON or blocked storage). The original browser data was left untouched.';}studioLibrary=[];return null;}
function refreshStudioFromStorage(notify=true){
  const previousId=studioProject?.id||null;
  let raw;try{raw=localStorage.getItem(STUDIO_STORE);}catch{return false;}
  const parsed=parseStudioWorkspace(raw);
  if(!parsed.ok)return false;
  studioLibrary=parsed.projects.map(copyJson);
  studioBaselineRaw=raw;
  studioBaselineProjects=studioLibrary.map(copyJson);
  const nextId=parsed.activeId&&studioLibrary.some(project=>project.id===parsed.activeId)?parsed.activeId:(studioLibrary[0]?.id||null);
  studioProject=studioLibrary.find(project=>project.id===nextId)||null;
  current=studioProject?.creation||null;
  if(notify&&previousId!==nextId){
    window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:nextId}}));
  }
  if($('#view-studio')?.classList.contains('active')&&studioProject)renderStudio();
  updateStorageMeter();
  return true;
}
function showStudioSaveError(message){const state=$('#studioSaveState');if(state){state.textContent=message;state.classList.add('save-error');}}
function scheduleStudioPersist(){if(!studioProject)return;studioMutationRevision++;studioDirty=true;const state=$('#studioSaveState');if(state){state.textContent='UNSAVED CHANGES · SAVING…';state.classList.remove('save-error');}clearTimeout(studioSaveTimer);studioSaveTimer=setTimeout(()=>{studioSaveTimer=null;void persistStudio();},450);}
async function flushStudioPersist(){clearTimeout(studioSaveTimer);studioSaveTimer=null;if(!studioDirty)return true;for(let attempt=0;attempt<5&&studioDirty;attempt++){const saved=await persistStudio();if(!saved)return false;}return !studioDirty;}
async function persistStudio(){
  const transactionEpoch=loadedStorageEpoch;
  clearTimeout(studioSaveTimer);studioSaveTimer=null;
  const revision=++studioMutationRevision;studioDirty=true;
  if(!studioProject&&studioLibrary.length===0){
    if(studioRecoveryWarning){studioDirty=true;showStudioSaveError('RECOVERY REQUIRED · EXPORT RAW DATA');return false;}
    try{return await withExclusiveStorageLock(STUDIO_LOCK,async()=>{
      if(!isStorageEpochWritable(transactionEpoch)){studioDirty=true;const reason=transactionEpoch==='unavailable'?'Browser storage is unavailable or blocked by privacy settings. Export your project before leaving.':'A previous Clear all data operation was interrupted. Reload, then retry Clear all to finish the reset before saving.';showStudioSaveError(transactionEpoch==='unavailable'?'STORAGE BLOCKED · EXPORT PROJECT':'CLEAR INCOMPLETE · RETRY CLEAR');toast(reason);return false;}
      if(readStorageEpoch()!==transactionEpoch||transactionEpoch!==loadedStorageEpoch){studioDirty=true;showStudioSaveError('WORKSPACE RESET ELSEWHERE · RELOAD');return false;}
      // A newer edit or an incoming Career Suite update may have arrived while
      // this snapshot waited for the cross-tab lock. Never commit that stale
      // snapshot: its caller has already scheduled a fresh save for the newer
      // revision.
      if(studioMutationRevision!==revision){studioDirty=true;return false;}
      const latestRaw=localStorage.getItem(STUDIO_STORE);let remote=[];
      if(latestRaw!==studioBaselineRaw){const parsed=parseStudioWorkspace(latestRaw);if(!parsed.ok){studioDirty=true;showStudioSaveError('CONFLICT · EXPORT AND RELOAD');return false;}remote=parsed.projects;}
      const merged=reconcileStudioProjects(studioBaselineProjects,[],remote,8);if(!merged.ok){studioDirty=true;showStudioSaveError('CONFLICT · EXPORT AND RELOAD');return false;}
      if(merged.records.length){const first=merged.records[0];const serialized=JSON.stringify({format:'hypnograft-studio-library',version:1,activeId:first.id,projects:merged.records});if(!storageBudgetAllows(localStorage,STUDIO_STORE,serialized)){studioDirty=true;showStudioSaveError('LOCAL STORAGE BUDGET · EXPORT / TRIM HISTORY');toast('Workspace exceeds the safe 4 MiB browser-storage budget. Export it and reduce older snapshots or notes before saving.');return false;}localStorage.setItem(STUDIO_STORE,serialized);studioBaselineRaw=serialized;studioBaselineProjects=merged.records.map(copyJson);studioLibrary=merged.records;studioProject=first;current=first.creation;}
      else{localStorage.removeItem(STUDIO_STORE);studioBaselineRaw=null;studioBaselineProjects=[];studioLibrary=[];studioProject=null;current=null;}
      studioDirty=studioMutationRevision!==revision;updateStorageMeter();return !studioDirty;
    });}catch(error){studioDirty=true;showStudioSaveError('STORAGE LOCK / QUOTA · EXPORT PROJECT');toast(error?.message||'Workspace storage failed. Export your project.');return false;}
  }
  if(!studioProject)return false;
  const activeId=studioProject.id;const localProject=copyJson(studioProject);localProject.updatedAt=new Date().toISOString();
  const localLibrary=studioLibrary.filter(project=>project.id!==activeId).map(copyJson);localLibrary.unshift(localProject);
  if(studioRecoveryWarning){studioDirty=true;showStudioSaveError('RECOVERY REQUIRED · EXPORT RAW DATA');return false;}
  try{
    return await withExclusiveStorageLock(STUDIO_LOCK,async()=>{
      if(!isStorageEpochWritable(transactionEpoch)){studioConflictWarning=transactionEpoch==='unavailable'?'Browser storage is unavailable or blocked by privacy settings. Export your project before leaving.':'A previous Clear all data operation was interrupted. Reload, then retry Clear all to finish the reset before saving.';studioDirty=true;showStudioSaveError(transactionEpoch==='unavailable'?'STORAGE BLOCKED · EXPORT PROJECT':'CLEAR INCOMPLETE · RETRY CLEAR');toast(studioConflictWarning);return false;}
      if(readStorageEpoch()!==transactionEpoch||transactionEpoch!==loadedStorageEpoch){studioConflictWarning='Local data was cleared or reset in another tab. Reload before saving to prevent restoring stale projects.';studioDirty=true;showStudioSaveError('WORKSPACE RESET ELSEWHERE · RELOAD');toast(studioConflictWarning);return false;}
      // Do not write a snapshot whose revision changed while it waited for the
      // cross-tab lock. A newer debounce/save owns that state and must commit it.
      if(studioMutationRevision!==revision){studioDirty=true;return false;}
      let nextLibrary=localLibrary;const latestRaw=localStorage.getItem(STUDIO_STORE);
      if(latestRaw!==studioBaselineRaw){
        const remote=parseStudioWorkspace(latestRaw);
        if(!remote.ok){studioConflictWarning=`Another tab changed the workspace: ${remote.reason} Export this session and reload before editing further.`;studioDirty=true;showStudioSaveError('CONFLICT · EXPORT AND RELOAD');$('#exportRecoveryData').hidden=false;toast(studioConflictWarning);return false;}
        const merged=reconcileStudioProjects(studioBaselineProjects,localLibrary,remote.projects,8);
        if(!merged.ok){studioConflictWarning=`Workspace conflict: ${merged.reason}. Nothing was overwritten. Export this session and reload before continuing.`;studioDirty=true;showStudioSaveError('CONFLICT · EXPORT AND RELOAD');$('#exportRecoveryData').hidden=false;toast(studioConflictWarning);return false;}
        nextLibrary=merged.records;
        if(!nextLibrary.some(project=>project.id===activeId)){studioConflictWarning='The active project was deleted in another tab. This session was preserved; export it before reloading.';studioDirty=true;showStudioSaveError('PROJECT REMOVED ELSEWHERE');$('#exportRecoveryData').hidden=false;toast(studioConflictWarning);return false;}
      }
      const savedActive=nextLibrary.find(project=>project.id===activeId);
      const serialized=JSON.stringify({format:'hypnograft-studio-library',version:1,activeId,projects:nextLibrary});
      if(!storageBudgetAllows(localStorage,STUDIO_STORE,serialized)){studioDirty=true;showStudioSaveError('LOCAL STORAGE BUDGET · EXPORT / TRIM HISTORY');toast('Workspace exceeds the safe 4 MiB browser-storage budget. Export it and reduce older snapshots or notes before saving.');return false;}
      localStorage.setItem(STUDIO_STORE,serialized);if(localStorage.getItem(STUDIO_STORE)!==serialized)throw new Error('The saved Studio workspace failed read-back verification.');studioBaselineRaw=serialized;studioBaselineProjects=nextLibrary.map(copyJson);studioConflictWarning='';
      if(studioMutationRevision===revision){studioLibrary=nextLibrary;studioProject=savedActive;current=savedActive.creation;studioDirty=false;const state=$('#studioSaveState');if(state){state.replaceChildren(document.createElement('i'), document.createTextNode(' SAVED LOCALLY'));state.classList.remove('save-error');}}
      else{studioDirty=true;const state=$('#studioSaveState');if(state){state.textContent='NEWER CHANGES · SAVING…';state.classList.remove('save-error');}}
      updateStorageMeter();renderFiles();return true;
    });
  }catch(error){studioDirty=true;showStudioSaveError('STORAGE LOCK / QUOTA · EXPORT PROJECT');toast(error?.message||'Workspace storage failed. Export your project.');return false;}
}
async function importStudioProjectCopy(payload,meta){
  if(studioActionBusy||studioImportBusy)throw new Error('Another Studio project action is already running.');
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||!['hypnograft-project-handoff','dreamforge-project-handoff'].includes(payload.format)||payload.schemaVersion!==1||!payload.project||typeof payload.project!=='object'||Array.isArray(payload.project))throw new Error('The incoming HYPNOGRAFT project handoff has an unsupported structure.');
  if(!meta||meta.sourceExperienceId!=='hypnograft'||meta.type!==HYPNOGRAFT_ARTIFACT_TYPE||typeof meta.id!=='string'||!/^[a-z0-9][a-z0-9._:-]{0,95}$/i.test(meta.id))throw new Error('The incoming project provenance is invalid.');
  let serialized;try{serialized=JSON.stringify(payload);}catch{throw new Error('The incoming project cannot be serialized safely.');}
  if(typeof serialized!=='string')throw new Error('The incoming project cannot be serialized safely.');
  const bytes=new TextEncoder().encode(serialized).byteLength;if(bytes>MAX_PROJECT_HANDOFF_BYTES)throw new Error('The incoming project exceeds the 2 MiB safe handoff limit.');
  const lockManager=window.navigator?.locks;
  if(typeof lockManager?.request!=='function')throw new Error('Cross-tab safe project import is unavailable in this browser. No project was changed.');
  // Claim the in-tab state machine before the first await. The per-artifact
  // Web Lock then serializes the same incoming copy across every open tab.
  studioActionBusy=true;studioImportBusy=true;
  try{
    return await lockManager.request(`hypnograft:studio-import:v1:${meta.id}`,{mode:'exclusive'},async()=>{
      if(studioRecoveryWarning||studioConflictWarning)throw new Error('Studio recovery or conflict state must be resolved before importing. Existing project data was preserved.');
      if(!await flushCareerBeforeTransition())throw new Error('The current Career Suite changes could not be saved. No project was imported.');
      if(!await flushStudioPersist()&&studioDirty)throw new Error('The current Studio project could not be saved. No project was imported.');
      // A prior tab may have completed this import while this callback waited
      // for its lock. Reload the persisted workspace before duplicate and quota
      // checks so the second tab observes the committed source lineage.
      if(!refreshStudioFromStorage(false))throw new Error('The Studio workspace could not be refreshed safely. No project was imported.');
      if(studioRecoveryWarning||studioConflictWarning)throw new Error('Studio recovery or conflict state must be resolved before importing. Existing project data was preserved.');
      const already=studioLibrary.find(project=>project.sourceReference?.sourceExperienceId==='hypnograft'&&project.sourceReference?.artifactId===meta.id);
      if(already)return {imported:true,alreadyImported:true,projectId:already.id};
      if(studioLibrary.length>=8)throw new Error('The Studio library already contains eight projects. Back up or remove one before importing another.');
      const source=payload.project;const normalized=safeNormalizeStudioProject(source);
      if(!normalized||hasStudioNormalizationLoss(source,normalized))throw new Error('The incoming project contains unsupported or oversized fields that would be lost during normalization. Nothing was imported.');
      const sourceProjectId=boundedText(source.id,'',120);
      if(!sourceProjectId)throw new Error('The incoming project has no stable source project identifier.');
      const importedAt=new Date().toISOString();
      const copy=copyJson(normalized);
      copy.id=`import-${Date.now().toString(36)}-${String(randomSeed()).replace(/[^a-z0-9]/gi,'').slice(0,20)}`.slice(0,120);
      copy.parentProjectId=boundedText(source.parentProjectId||sourceProjectId,'',120);
      copy.sourceReference={schemaVersion:1,sourceExperienceId:'hypnograft',artifactType:HYPNOGRAFT_ARTIFACT_TYPE,artifactId:meta.id,title:boundedText(meta.title||source.title||'HYPNOGRAFT project',160),importedAt};
      copy.updatedAt=importedAt;
      if(studioLibrary.some(project=>project.id===copy.id))throw new Error('A project identifier collision occurred. Retry the import; no existing project was changed.');
      const previous={library:studioLibrary.map(copyJson),project:studioProject?copyJson(studioProject):null,current:current?copyJson(current):null,dirty:studioDirty,raw:localStorage.getItem(STUDIO_STORE)};
      try{
        studioLibrary=[copy,...studioLibrary.map(copyJson)];studioProject=copy;current=copy.creation;studioDirty=true;
        const saved=await persistStudio();
        let committed=false;
        if(saved){const stored=localStorage.getItem(STUDIO_STORE);const parsed=parseStudioWorkspace(stored);committed=parsed.ok&&parsed.projects.some(project=>project.id===copy.id&&project.sourceReference?.artifactId===meta.id);}
        if(!committed){
          // A setItem can succeed immediately before a later failure. Treat a
          // verified persisted copy as committed; otherwise restore only memory.
          let stored=null;try{stored=localStorage.getItem(STUDIO_STORE);}catch{}
          const parsed=parseStudioWorkspace(stored);
          if(parsed.ok&&parsed.projects.some(project=>project.id===copy.id&&project.sourceReference?.artifactId===meta.id)){
            studioLibrary=parsed.projects.map(copyJson);studioProject=studioLibrary.find(project=>project.id===copy.id)||studioLibrary[0]||null;current=studioProject?.creation||null;studioBaselineRaw=stored;studioBaselineProjects=studioLibrary.map(copyJson);studioDirty=false;committed=true;
          } else {
            studioLibrary=previous.library;studioProject=previous.project;current=previous.current;studioDirty=previous.dirty;
            if(stored!==previous.raw){studioConflictWarning='An unexpected workspace change occurred during the import. Existing browser data was preserved; inspect and export a recovery copy before retrying.';}
            renderStudio();renderFiles();throw new Error('The project copy could not be verified in persistent storage. The existing Studio workspace was restored; retry after checking storage.');
          }
        }
        renderStudio();renderFiles();renderGlobalProjectContext();renderOsHub();
        await navigate('studio');window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:copy.id,eventType:'project-created'}}));
        toast('HYPNOGRAFT project imported as a new copy. The source project and existing projects remain unchanged.');
        return {imported:true,alreadyImported:false,projectId:copy.id,parentProjectId:copy.parentProjectId};
      }catch(error){
        // Persistence may have committed even if a later UI transition failed.
        // Never undo a verified durable import merely because rendering failed.
        throw error;
      }
    });
  } finally {studioImportBusy=false;studioActionBusy=false;}
}
function makeHypnograftAdapterCallbacks(){
  return {
    async exportProjects(){
      if(!await flushCareerBeforeTransition())throw new Error('Career Suite changes could not be saved before export.');
      if(!await flushStudioPersist()&&studioDirty)throw new Error('Studio changes could not be saved before export.');
      if(!studioProject)return [];
      const project=copyJson(studioProject);const payload={format:'hypnograft-project-handoff',schemaVersion:1,project};
      const bytes=new TextEncoder().encode(JSON.stringify(payload)).byteLength;
      if(bytes>MAX_PROJECT_HANDOFF_BYTES)throw new Error('The active project exceeds the 2 MiB native artifact limit. Use a standard project backup.');
      return [{type:HYPNOGRAFT_ARTIFACT_TYPE,title:`HYPNOGRAFT · ${project.title||'Untitled project'}`,data:payload,metadata:{projectId:project.id,parentProjectId:project.parentProjectId||null,handoffFormat:'hypnograft-project-handoff-v1'}}];
    },
    importProjectCopy:importStudioProjectCopy,
    setImportBusy(busy){curioidAdapterBusy=Boolean(busy);const button=$('#osHubShareProject');if(button)button.disabled=curioidAdapterBusy||!curioidIntegration?.connected||!studioProject;const status=$('#osHubStatus');if(status&&curioidAdapterBusy)status.textContent='IMPORTING A VALIDATED PROJECT COPY OR METADATA REFERENCE…';}
  };
}
async function openStudio(){if(studioOpeningBusy||studioActionBusy)return;studioOpeningBusy=true;try{if(!await flushCareerBeforeTransition())return;if(studioDirty){const saved=await flushStudioPersist();if(!saved&&studioDirty){toast('Opening the Studio is paused until the current workspace is safely saved or exported.');return;}}if(!current){if(studioProject)current=studioProject.creation;else if(archive.length)current=archive[0];else current=createCreation({category:'anything',seed:randomSeed(),chaos:65,prompt:'A small impossible thing with a useful purpose',coherent:true});}const existing=studioLibrary.find(p=>p.creation.id===current.id)||studioLibrary.find(p=>p.id===`studio-${current.id}`)||null;if(!existing&&studioLibrary.length>=8){toast('Studio library is full. Export or delete a project before opening another.');studioProject=studioLibrary[0];current=studioProject.creation;renderStudio();await navigate('studio');window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id}}));return;}studioProject=existing;if(!studioProject){studioProject=makeStudioProject(current);await persistStudio();}renderStudio();await navigate('studio');window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id,eventType:existing?'project-opened':'project-created'}}));}finally{studioOpeningBusy=false;}}
function renderStudioProjectPicker(){
  const picker=$('#studioProjectPicker');
  if(picker){
    const options=[document.createElement('option')];options[0].value='';options[0].textContent='SWITCH PROJECT…';
    for(const project of studioLibrary){
      const option=document.createElement('option');option.value=project.id;
      option.textContent=project.title||'Untitled project';option.selected=project.id===studioProject?.id;options.push(option);
    }
    picker.replaceChildren(...options);
  }
  renderGlobalProjectContext();
}

function renderGlobalProjectContext(){
  const picker=$('#globalProjectContext');if(!picker)return;
  const recentIds=projectContext.recentProjectIds||[];
  const recent=recentIds.map(id=>studioLibrary.find(project=>project.id===id)).filter(Boolean);
  const others=studioLibrary.filter(project=>!recentIds.includes(project.id));
  const makeOption=project=>{const option=document.createElement('option');option.value=project.id;option.textContent=project.title||'Untitled project';option.selected=project.id===studioProject?.id;return option;};
  const children=[];
  if(recent.length){
    const recentGroup=document.createElement('optgroup');recentGroup.label='RECENT';
    for(const project of recent)recentGroup.append(makeOption(project));children.push(recentGroup);
    if(others.length){const allGroup=document.createElement('optgroup');allGroup.label='ALL PROJECTS';for(const project of others)allGroup.append(makeOption(project));children.push(allGroup);}
  }else{
    for(const project of studioLibrary)children.push(makeOption(project));
  }
  if(!studioLibrary.length){const empty=document.createElement('option');empty.value='';empty.textContent='NO ACTIVE PROJECT';children.push(empty);}
  picker.replaceChildren(...children);picker.disabled=!studioLibrary.length;
  picker.setAttribute('aria-label',studioProject?`Active project: ${studioProject.title}`:'No active project');
}

function studioSnapshotData(){return JSON.parse(JSON.stringify({title:studioProject.title,tagline:studioProject.tagline,audience:studioProject.audience,goal:studioProject.goal,firstStep:studioProject.firstStep,success:studioProject.success,notes:studioProject.notes,tasks:studioProject.tasks,canvasNodes:studioProject.canvasNodes,groups:studioProject.groups||[],assets:studioProject.assets||[],mapView:studioProject.mapView||{zoom:1,left:0,top:0},career:studioProject.career?normalizeCareerData(studioProject.career):null,creation:studioProject.creation}));}
let snapshotBusy=false;
async function saveStudioSnapshot(label='',quiet=false){if(!studioProject||snapshotBusy)return false;snapshotBusy=true;try{studioProject.snapshots.unshift({id:`v-${Date.now()}-${randomSeed()}`,label:boundedText(label||`Snapshot ${String(studioProject.snapshots.length+1).padStart(2,'0')}`,`Snapshot ${String(studioProject.snapshots.length+1).padStart(2,'0')}`,60),createdAt:new Date().toISOString(),data:studioSnapshotData()});studioProject.snapshots=studioProject.snapshots.slice(0,10);const saved=await persistStudio();renderStudioHistory();if(!quiet)toast(saved?'Snapshot saved. You can restore it at any time.':'Snapshot exists for this session, but browser storage failed. Export the workspace.');return saved;}finally{snapshotBusy=false;}}
function renderStudioHistory(){
  const root=$('#studioVersionList');if(!root)return;
  const snapshots=studioProject.snapshots||[];const fragment=document.createDocumentFragment();
  if(snapshots.length){
    snapshots.forEach((snapshot,index)=>{
      const article=document.createElement('article');article.className='version-entry';
      const marker=document.createElement('div');marker.className='version-marker';marker.textContent=String(snapshots.length-index).padStart(2,'0');
      const details=document.createElement('div');const title=document.createElement('strong');title.textContent=snapshot.label;
      const meta=document.createElement('small');meta.textContent=`${new Date(snapshot.createdAt).toLocaleString()} · ${snapshot.data.title||'Untitled'}`;
      details.append(title,meta);
      const restore=document.createElement('button');restore.type='button';restore.className='outline-button';restore.dataset.restoreVersion=snapshot.id;restore.textContent='RESTORE THIS VERSION';
      article.append(marker,details,restore);fragment.append(article);
    });
  }else{
    const empty=document.createElement('div');empty.className='studio-empty';empty.textContent='No snapshots yet. Save one before a major experiment, then you can safely explore.';fragment.append(empty);
  }
  root.replaceChildren(fragment);
  $('#studioVersionLabel').textContent=`VERSION ${String(snapshots.length+1).padStart(2,'0')}`;
  const compareA=$('#historyCompareA'),compareB=$('#historyCompareB');
  if(compareA&&compareB){
    const makeSnapshotOption=snapshot=>{const option=document.createElement('option');option.value=snapshot.id;option.textContent=snapshot.label;return option;};
    compareA.replaceChildren(...snapshots.map(makeSnapshotOption));
    const options=snapshots.map(makeSnapshotOption);
    const currentOption=document.createElement('option');currentOption.value='__current__';currentOption.textContent='CURRENT PROJECT';options.push(currentOption);
    for(const project of studioLibrary.filter(item=>item.id!==studioProject.id&&(item.parentProjectId===studioProject.id||studioProject.parentProjectId===item.id))){
      const option=document.createElement('option');option.value=`project:${project.id}`;option.textContent=`BRANCH · ${project.title}`;options.push(option);
    }
    compareB.replaceChildren(...options);
    if(snapshots.length){compareA.selectedIndex=0;compareB.value='__current__';}
  }
}

function renderStudioPressure(){
  const chosen=PRESSURE_TESTS[(pressureIndex%PRESSURE_TESTS.length)];
  const root=$('#studioPressure');const number=document.createElement('div');number.className='pressure-number';
  number.textContent=`${String(pressureIndex+1).padStart(2,'0')} / ${PRESSURE_TESTS.length}`;
  const title=document.createElement('strong');title.textContent=chosen[0];
  const description=document.createElement('p');description.textContent=chosen[1];
  root.replaceChildren(number,title,description);
}
function renderStudioReadiness(){
  const project=studioProject;
  const checks=[['A clear one-line premise',project.tagline],['A defined audience',project.audience],['A concrete first interaction',project.firstStep],['A signal of success',project.success],['At least one test task',project.tasks.length>0]];
  const fragment=document.createDocumentFragment();
  for(const [labelText,value] of checks){
    const ready=Boolean(String(value||'').trim());const row=document.createElement('div');row.className='readiness-row';
    const marker=document.createElement('span');marker.className=`readiness-check${ready?' ready':''}`;marker.textContent=ready?'✓':'·';
    const label=document.createElement('span');label.textContent=labelText;
    const state=document.createElement('small');state.textContent=ready?'DEFINED':'NEEDS WORK';
    row.append(marker,label,state);fragment.append(row);
  }
  $('#studioReadiness').replaceChildren(fragment);
}
function renderHistoryComparison(diff){
  const root=$('#historyCompareResult');if(!root)return;const fragment=document.createDocumentFragment();
  if(diff.identical){const empty=document.createElement('p');empty.textContent='No differences detected in the compared fields and collection sizes.';fragment.append(empty);}
  else{
    const summary=document.createElement('p');summary.textContent=`${diff.total} difference(s)${diff.total>diff.changes.length?` · showing first ${diff.changes.length}`:''}`;fragment.append(summary);
    for(const change of diff.changes){const row=document.createElement('div');row.className='history-diff-row';
      const field=document.createElement('b');field.textContent=String(change.field??'');
      const before=document.createElement('span');before.textContent=String(change.before??'');
      const arrow=document.createElement('i');arrow.textContent='→';
      const after=document.createElement('span');after.textContent=String(change.after??'');
      row.append(field,before,arrow,after);fragment.append(row);
    }
  }
  root.replaceChildren(fragment);
}

function renderStudio(){if(!studioProject)return;projectHistory.clear();activeMapInspectorId=studioProject.canvasNodes[0]?.id||'';selectedMapNodes.clear();activeMapGroupFilter='';activeMapSearch='';activeAssetSearch='';if($('#mapSearch'))$('#mapSearch').value='';if($('#assetSearch'))$('#assetSearch').value='';const p=studioProject,c=p.creation;$('#studioProjectName').value=p.title;renderStudioProjectPicker();$('#studioTagline').value=p.tagline;$('#studioAudience').value=p.audience;$('#studioGoal').value=p.goal;$('#studioFirstStep').value=p.firstStep;$('#studioSuccess').value=p.success;$('#studioNotes').value=p.notes||'';$('#studioNotesCount').textContent=`${(p.notes||'').length} / 12000`;$('#studioSeedLabel').textContent=`SEED ${c.seed}`;$('#studioStatusLabel').textContent=p.tasks.some(t=>t.status==='doing')?'IN PROGRESS':'WORK IN PROGRESS';updateStudioPreview();canvasZoom=studioProject.mapView?.zoom||1;renderProjectCanvas();const mapViewport=$('#canvasViewport');if(mapViewport){mapViewport.scrollLeft=studioProject.mapView?.left||0;mapViewport.scrollTop=studioProject.mapView?.top||0;}renderStudioBoard();renderStudioHistory();renderStudioPressure();renderStudioReadiness();renderStudioPrompts();renderStudioMethods();}
function updateStudioPreview(){if(!studioProject)return;const p=studioProject,c=p.creation;$('#previewTitle').textContent=p.title||'Untitled project';$('#previewTagline').textContent=p.tagline||c.description;$('#previewCategory').textContent=`${(CATEGORIES[c.category]?.label||'CONCEPT').toUpperCase()} / LIVE CONCEPT`;$('#previewPrompt').textContent=p.firstStep||'Choose your first interaction';$('#previewAction').textContent=(p.firstStep||'TRY THE INTERACTION').toUpperCase().slice(0,42)+' ↗';$('#previewFeedback').textContent='Prototype ready. Nothing is sent anywhere.';$('#previewCounter').textContent=`INTERACTIONS ${String(studioInteractions).padStart(2,'0')}`;}
const EDGE_LABELS={'leads-to':'LEADS TO','informs':'INFORMS','tests':'TESTS','blocks':'BLOCKS','depends-on':'DEPENDS ON','derived-from':'DERIVED FROM','delivers':'DELIVERS'};
let canvasZoom=1;
function setCanvasZoom(value,announce=true){
  canvasZoom=Math.max(.2,Math.min(1.5,Math.round(Number(value)*100)/100));
  const canvas=$('#projectCanvas'),viewport=$('#canvasViewport');
  if(!canvas||!viewport)return;
  canvas.style.zoom=String(canvasZoom);
  if(studioProject){studioProject.mapView=studioProject.mapView||{zoom:1,left:0,top:0};studioProject.mapView.zoom=canvasZoom;}
  canvas.dataset.scale=String(canvasZoom);
  const label=$('#canvasZoomLabel');if(label)label.textContent=`${Math.round(canvasZoom*100)}%`;
  if(announce){const status=$('#canvasMapStatus');if(status)status.textContent=`MAP ZOOM ${Math.round(canvasZoom*100)}%`;if(studioProject)scheduleStudioPersist();}
}
function fitCanvasToView(){
  const viewport=$('#canvasViewport'),nodes=studioProject?.canvasNodes||[];
  if(!viewport||!nodes.length){setCanvasZoom(1);return;}
  const right=Math.max(...nodes.map(n=>n.x+260))+36;
  const bottom=Math.max(...nodes.map(n=>n.y+230))+36;
  const scale=Math.min(1, (viewport.clientWidth-36)/right, (viewport.clientHeight-36)/bottom);
  setCanvasZoom(Math.max(.2,scale));viewport.scrollTo({left:0,top:0,behavior:'smooth'});if(studioProject){studioProject.mapView={zoom:canvasZoom,left:0,top:0};scheduleStudioPersist();}
  toast(`Map fitted to view at ${Math.round(canvasZoom*100)}%.`);
}
let selectedMapNodes=new Set();let activeMapGroupFilter='';let activeMapSearch='';let activeAssetSearch='';
const projectHistory=new ProjectHistory(40);let activeMapInspectorId='';
function workflowUndoState(){return snapshotWorkflowState(studioProject);}
function updateWorkflowHistoryControls(){const undo=$('#mapUndo'),redo=$('#mapRedo');if(undo){undo.disabled=!projectHistory.canUndo;undo.setAttribute('aria-label',projectHistory.canUndo?'Undo last project workflow edit':'Nothing to undo');}if(redo){redo.disabled=!projectHistory.canRedo;redo.setAttribute('aria-label',projectHistory.canRedo?'Redo project workflow edit':'Nothing to redo');}}
function recordWorkflowUndo(label){if(!studioProject)return;projectHistory.record(workflowUndoState(),label);updateWorkflowHistoryControls();}
function beginWorkflowUndo(label){if(studioProject)projectHistory.begin(workflowUndoState(),label);}
function commitWorkflowUndo(){if(studioProject)projectHistory.commit(workflowUndoState());updateWorkflowHistoryControls();}
async function applyWorkflowHistory(direction){if(!studioProject)return;const result=direction==='undo'?projectHistory.undo(workflowUndoState()):projectHistory.redo(workflowUndoState());if(!result){updateWorkflowHistoryControls();return;}Object.assign(studioProject,{canvasNodes:result.state.canvasNodes,groups:result.state.groups,assets:result.state.assets,tasks:result.state.tasks});selectedMapNodes.clear();activeMapInspectorId=studioProject.canvasNodes[0]?.id||'';const saved=await persistStudio();renderProjectCanvas();renderStudioBoard();renderStudioReadiness();updateWorkflowHistoryControls();toast(saved?`${direction==='undo'?'Undid':'Redid'}: ${result.label}`:`${direction==='undo'?'Undid':'Redid'} ${result.label} for this session, but storage failed. Export the project.`);}
function renderMapInspector(){
  const panel=$('#mapInspector');
  if(!panel||!studioProject)return;
  const node=studioProject.canvasNodes.find(item=>item.id===activeMapInspectorId)||studioProject.canvasNodes[0];
  if(node)activeMapInspectorId=node.id;
  const title=$('#mapInspectorTitle'),body=$('#mapInspectorBody'),status=$('#mapInspectorStatus'),group=$('#mapInspectorGroup'),tasks=$('#mapInspectorTasks'),assets=$('#mapInspectorAssets');
  const empty=!node;
  [title,body,status,group,tasks,assets].forEach(element=>{if(element)element.disabled=empty;});
  if(!node){
    panel.querySelector('[data-inspector-empty]').hidden=false;
    panel.querySelector('[data-inspector-fields]').hidden=true;
  }else{
    panel.querySelector('[data-inspector-empty]').hidden=true;
    panel.querySelector('[data-inspector-fields]').hidden=false;
    title.value=node.title;body.value=node.body;status.value=node.status;
    group.replaceChildren();
    const ungrouped=document.createElement('option');ungrouped.value='';ungrouped.textContent='UNGROUPED';group.append(ungrouped);
    for(const item of studioProject.groups||[]){const option=document.createElement('option');option.value=String(item.id??'');option.textContent=String(item.name??'');group.append(option);}
    group.value=node.groupId||'';
    const selectedTasks=new Set(Array.isArray(node.taskIds)?node.taskIds:[]);
    tasks.replaceChildren();
    for(const item of studioProject.tasks||[]){const option=document.createElement('option');option.value=String(item.id??'');option.textContent=String(item.title??'');option.selected=selectedTasks.has(option.value);tasks.append(option);}
    const selectedAssets=new Set(Array.isArray(node.assetIds)?node.assetIds:[]);
    assets.replaceChildren();
    for(const item of studioProject.assets||[]){const option=document.createElement('option');option.value=String(item.id??'');option.textContent=String(item.title??'');option.selected=selectedAssets.has(option.value);assets.append(option);}
    panel.querySelector('[data-inspector-type]').textContent=String(node.type??'').toUpperCase();
    panel.querySelector('[data-inspector-id]').textContent=String(node.id??'');
  }
  const pulse=analyzeProject(studioProject),summary=$('#projectPulseSummary'),list=$('#projectPulseList');
  if(summary)summary.textContent=`${pulse.totals.findings} FINDINGS · ${pulse.totals.attention} NEED ATTENTION`;
  if(list){
    list.replaceChildren();
    if(pulse.findings.length){
      for(const item of pulse.findings){
        const button=document.createElement('button');button.type='button';
        const severity=['attention','info'].includes(item.severity)?item.severity:'info';
        button.className=`pulse-finding pulse-${severity}`;button.dataset.pulseFinding=String(item.refs?.[0]??'');
        const label=document.createElement('span');label.textContent=String(item.title??'');
        const detail=document.createElement('small');detail.textContent=String(item.detail??'');
        button.append(label,detail);list.append(button);
      }
    }else{
      const note=document.createElement('p');note.className='pulse-clear';note.textContent='No structural gaps detected. Keep experimenting.';list.append(note);
    }
  }
  updateWorkflowHistoryControls();
}
function renderMapMinimap(){
  const svg=$('#canvasMinimap');
  if(!svg||!studioProject)return;
  const nodes=studioProject.canvasNodes||[];
  const numeric=(value,fallback)=>Number.isFinite(Number(value))?Math.max(0,Math.min(20000,Number(value))):fallback;
  const visible=nodes.filter(node=>(!activeMapGroupFilter||node.groupId===activeMapGroupFilter)&&(!activeMapSearch||`${node.title} ${node.body} ${node.type}`.toLowerCase().includes(activeMapSearch)));
  const positions=nodes.map(node=>({x:numeric(node.x,0),y:numeric(node.y,0)}));
  const maxX=Math.max(1400,...positions.map(point=>point.x+260)),maxY=Math.max(900,...positions.map(point=>point.y+220));
  svg.setAttribute('viewBox',`0 0 ${maxX} ${maxY}`);svg.replaceChildren();
  const namespace='http://www.w3.org/2000/svg';
  for(const node of visible){
    const rect=document.createElementNS(namespace,'rect');
    const type=['idea','question','experiment','decision','output','note'].includes(node.type)?node.type:'note';
    rect.setAttribute('data-mini-node',String(node.id??''));rect.setAttribute('tabindex','0');rect.setAttribute('role','button');
    rect.setAttribute('aria-label',`Jump to ${String(node.title??'')}`);
    rect.setAttribute('x',String(numeric(node.x,0)));rect.setAttribute('y',String(numeric(node.y,0)));
    rect.setAttribute('width','244');rect.setAttribute('height','190');rect.setAttribute('rx','12');rect.setAttribute('class',`mini-node mini-${type}`);
    svg.append(rect);
  }
}
function renderWorkflowPanels(){
  if(!studioProject)return;
  const groups=Array.isArray(studioProject.groups)?studioProject.groups:[];
  const assets=Array.isArray(studioProject.assets)?studioProject.assets:[];
  const addNote=(parent,message)=>{const note=document.createElement('small');note.textContent=message;parent.append(note);};
  const groupList=$('#mapGroupList');
  if(groupList){
    groupList.replaceChildren();
    if(groups.length){
      for(const group of groups){
        const chip=document.createElement('span');
        const tone=['violet','blue','green','amber','rose','slate'].includes(group.tone)?group.tone:'slate';
        chip.className=`workflow-chip tone-${tone}`;
        chip.append(document.createTextNode(`${String(group.name??'')} `));
        const remove=document.createElement('button');
        remove.type='button';remove.dataset.groupDelete=String(group.id??'');
        remove.setAttribute('aria-label',`Delete group ${String(group.name??'')}`);
        remove.textContent='×';chip.append(remove);groupList.append(chip);
      }
    }else addNote(groupList,'No groups yet. Add one to organize map elements.');
  }
  const assetList=$('#projectAssetList');
  if(assetList){
    assetList.replaceChildren();
    const query=String(activeAssetSearch||'').toLowerCase();
    const visible=assets.filter(asset=>!query||`${asset.title} ${asset.kind} ${asset.description} ${asset.url}`.toLowerCase().includes(query));
    if(visible.length){
      for(const asset of visible){
        const article=document.createElement('article');article.className='asset-row';
        const details=document.createElement('div');
        const title=document.createElement('b');title.textContent=String(asset.title??'');
        const meta=document.createElement('small');
        meta.textContent=`${String(asset.kind??'reference').toUpperCase()} · ${String(asset.description||asset.url||asset.source||'No description')} · ${String(asset.confidence||'unassessed').toUpperCase()}`;
        details.append(title,meta);article.append(details);
        if(asset.url){
          let href='';
          try{const parsed=new URL(String(asset.url));if(['http:','https:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password&&String(asset.url).length<=1000)href=parsed.href;}catch{}
          if(href){const link=document.createElement('a');link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.textContent='OPEN ↗';article.append(link);}
        }
        const edit=document.createElement('button');edit.type='button';edit.dataset.assetEdit=String(asset.id??'');edit.setAttribute('aria-label',`Edit ${String(asset.title??'')}`);edit.title='Edit reference';edit.textContent='✎';
        const remove=document.createElement('button');remove.type='button';remove.dataset.assetDelete=String(asset.id??'');remove.setAttribute('aria-label',`Remove ${String(asset.title??'')}`);remove.textContent='×';
        article.append(edit,remove);assetList.append(article);
      }
    }else if(assets.length&&query)addNote(assetList,'No assets match this search.');
    else addNote(assetList,'No assets registered yet. Add links and references to keep project material together.');
  }
  const selects=$('#mapGroupFilter');
  if(selects){
    selects.replaceChildren();
    const all=document.createElement('option');all.value='';all.textContent='ALL GROUPS';selects.append(all);
    for(const group of groups){const option=document.createElement('option');option.value=String(group.id??'');option.textContent=String(group.name??'');selects.append(option);}
    selects.value=activeMapGroupFilter;
  }
  renderMapMinimap();
}
function renderProjectCanvas(){
  const root=$('#canvasNodes'),svg=$('#canvasConnections');
  if(!root||!svg||!studioProject)return;
  const nodes=studioProject.canvasNodes||[],mapHeight=projectMapHeight(nodes);
  $('#projectCanvas').style.height=`${mapHeight}px`;setCanvasZoom(canvasZoom,false);
  svg.setAttribute('viewBox',`0 0 1400 ${mapHeight}`);svg.style.height=`${mapHeight}px`;
  $('#canvasNodeCount').textContent=`${nodes.length} ELEMENT${nodes.length===1?'':'S'}`;
  const fragment=document.createDocumentFragment();
  const nodeTypes=['idea','question','experiment','decision','output','note'];
  const statuses=['open','active','done','blocked'];
  const option=(value,label,selected=false)=>{const element=document.createElement('option');element.value=value;element.textContent=label;element.selected=selected;return element;};
  const createLabel=(className,labelText,control)=>{const label=document.createElement('label');label.className=className;const caption=document.createElement('span');caption.textContent=labelText;label.append(caption,control);return label;};
  for(const node of nodes){
    const nodeId=String(node.id??''),type=nodeTypes.includes(node.type)?node.type:'note';
    const article=document.createElement('article');article.className=`canvas-node node-${type}`;article.dataset.canvasNode=nodeId;
    article.hidden=Boolean((activeMapGroupFilter&&node.groupId!==activeMapGroupFilter)||(activeMapSearch&&!`${node.title} ${node.body} ${type}`.toLowerCase().includes(activeMapSearch)));
    article.style.left=`${Math.max(0,Math.min(20000,Number(node.x)||0))}px`;article.style.top=`${Math.max(0,Math.min(20000,Number(node.y)||0))}px`;
    const header=document.createElement('header');header.className='canvas-node-head';header.dataset.dragHandle=nodeId;header.tabIndex=0;header.setAttribute('aria-label',`Move ${node.title} with arrow keys. Hold Shift to move farther.`);
    const selectLabel=document.createElement('label');selectLabel.className='node-select';const selected=document.createElement('input');selected.type='checkbox';selected.dataset.nodeSelect=nodeId;selected.checked=selectedMapNodes.has(node.id);selected.setAttribute('aria-label',`Select ${node.title}`);selectLabel.append(selected);
    const kind=document.createElement('span');kind.className='node-kind';kind.textContent=type.toUpperCase();
    const deleteNode=document.createElement('button');deleteNode.type='button';deleteNode.dataset.nodeDelete=nodeId;deleteNode.setAttribute('aria-label',`Remove ${node.title}`);deleteNode.textContent='×';header.append(selectLabel,kind,deleteNode);

    const titleInput=document.createElement('input');titleInput.type='text';titleInput.dataset.nodeTitle=nodeId;titleInput.maxLength=80;titleInput.value=String(node.title??'');titleInput.setAttribute('aria-label','Element name');
    const titleLabel=createLabel('canvas-node-title-label','ELEMENT NAME',titleInput);
    const bodyInput=document.createElement('textarea');bodyInput.dataset.nodeBody=nodeId;bodyInput.maxLength=420;bodyInput.rows=3;bodyInput.value=String(node.body??'');bodyInput.setAttribute('aria-label','Element details');
    const bodyLabel=createLabel('canvas-node-body-label','THINKING / DETAILS',bodyInput);

    const connections=Array.isArray(node.connections)?node.connections:[];
    const linkHeading=document.createElement('label');linkHeading.className='canvas-link-heading';linkHeading.htmlFor=`edgeTarget-${nodeId}`;
    linkHeading.append(document.createTextNode('RELATIONSHIPS '));const edgeCount=document.createElement('small');edgeCount.textContent=`${connections.length}/8`;linkHeading.append(edgeCount);
    const edgeAdd=document.createElement('div');edgeAdd.className='canvas-edge-add';
    const targetSelect=document.createElement('select');targetSelect.id=`edgeTarget-${nodeId}`;targetSelect.dataset.edgeTargetSelect=nodeId;targetSelect.setAttribute('aria-label','Choose an element to connect');
    targetSelect.disabled=nodes.length<2||connections.length>=8;targetSelect.append(option('','CHOOSE ELEMENT'));
    for(const other of nodes){if(other.id!==node.id)targetSelect.append(option(String(other.id??''),String(other.title??'')));}
    const typeSelect=document.createElement('select');typeSelect.dataset.edgeTypeSelect=nodeId;typeSelect.setAttribute('aria-label','Choose relationship type');
    for(const edgeType of PROJECT_MAP_EDGE_TYPES)typeSelect.append(option(edgeType,EDGE_LABELS[edgeType]||edgeType));
    const addEdge=document.createElement('button');addEdge.type='button';addEdge.dataset.edgeAdd=nodeId;addEdge.setAttribute('aria-label','Add relationship');addEdge.textContent='+';addEdge.disabled=nodes.length<2||connections.length>=8;
    edgeAdd.append(targetSelect,typeSelect,addEdge);
    const edgeList=document.createElement('div');edgeList.className='canvas-edge-list';
    const byId=new Map(nodes.map(item=>[item.id,item]));
    if(connections.length){
      for(const edge of connections){const target=byId.get(edge.target);if(!target)continue;
        const chip=document.createElement('span');chip.className='canvas-edge-chip';
        const label=document.createElement('b');label.textContent=EDGE_LABELS[edge.type]||'LEADS TO';const targetTitle=document.createElement('span');targetTitle.textContent=target.title;
        const remove=document.createElement('button');remove.type='button';remove.dataset.edgeRemove=nodeId;remove.dataset.edgeTarget=String(edge.target);remove.setAttribute('aria-label',`Remove ${EDGE_LABELS[edge.type]||'connection'} connection to ${target.title}`);remove.textContent='×';
        chip.append(label,targetTitle,remove);edgeList.append(chip);
      }
    }
    if(!edgeList.childElementCount){const empty=document.createElement('small');empty.className='canvas-no-edges';empty.textContent='No relationships yet.';edgeList.append(empty);}

    const production=document.createElement('div');production.className='node-production-links';
    const groupSelect=document.createElement('select');groupSelect.dataset.nodeGroup=nodeId;groupSelect.append(option('','UNGROUPED'));
    for(const group of studioProject.groups||[])groupSelect.append(option(String(group.id??''),String(group.name??''),node.groupId===group.id));
    const groupLabel=createLabel('','GROUP',groupSelect);
    const taskSelect=document.createElement('select');taskSelect.multiple=true;taskSelect.size=3;taskSelect.dataset.nodeTask=nodeId;taskSelect.setAttribute('aria-label','Link multiple tasks');
    for(const task of studioProject.tasks)taskSelect.append(option(String(task.id??''),String(task.title??''),(node.taskIds||[]).includes(task.id)));
    const taskLabel=createLabel('','LINK TASKS',taskSelect);const taskHint=document.createElement('small');taskHint.textContent='CTRL/⌘-CLICK FOR MULTIPLE';taskLabel.insertBefore(taskHint,taskSelect);
    const assetSelect=document.createElement('select');assetSelect.multiple=true;assetSelect.size=3;assetSelect.dataset.nodeAsset=nodeId;assetSelect.setAttribute('aria-label','Link multiple assets');
    for(const asset of studioProject.assets||[])assetSelect.append(option(String(asset.id??''),String(asset.title??''),(node.assetIds||[]).includes(asset.id)));
    const assetLabel=createLabel('','LINK ASSETS',assetSelect);const assetHint=document.createElement('small');assetHint.textContent='CTRL/⌘-CLICK FOR MULTIPLE';assetLabel.insertBefore(assetHint,assetSelect);
    production.append(groupLabel,taskLabel,assetLabel);

    const footer=document.createElement('footer');footer.className='canvas-node-foot';const statusSelect=document.createElement('select');statusSelect.dataset.nodeStatus=nodeId;statusSelect.setAttribute('aria-label','Element status');
    for(const status of statuses)statusSelect.append(option(status,status.toUpperCase(),node.status===status));footer.append(statusSelect);
    article.append(header,titleLabel,bodyLabel,linkHeading,edgeAdd,edgeList,production,footer);fragment.append(article);
  }
  root.replaceChildren(fragment);
  renderCanvasLinksOnly();renderWorkflowPanels();renderMapInspector();
}


function renderCanvasLinksOnly(){
  const svg=$('#canvasConnections');if(!svg||!studioProject)return;
  const nodes=studioProject.canvasNodes||[],byId=new Map(nodes.map(node=>[node.id,node])),mapHeight=projectMapHeight(nodes);
  $('#projectCanvas').style.height=`${mapHeight}px`;setCanvasZoom(canvasZoom,false);
  svg.setAttribute('viewBox',`0 0 1400 ${mapHeight}`);svg.style.height=`${mapHeight}px`;
  const visibleNodes=nodes.filter(node=>(!activeMapGroupFilter||node.groupId===activeMapGroupFilter)&&(!activeMapSearch||`${node.title} ${node.body} ${node.type}`.toLowerCase().includes(activeMapSearch)));
  const visibleIds=new Set(visibleNodes.map(node=>node.id));
  const edges=visibleNodes.flatMap(node=>(node.connections||[]).filter(edge=>visibleIds.has(edge.target)&&byId.has(edge.target)).map(edge=>({source:node,target:byId.get(edge.target),type:edge.type})));
  const namespace='http://www.w3.org/2000/svg',fragment=document.createDocumentFragment();
  const coordinate=value=>Number.isFinite(value)?Math.max(0,Math.min(20000,value)):0;
  edges.forEach(({source,target,type},index)=>{
    const x1=coordinate(source.x)+244,y1=coordinate(source.y)+104,x2=coordinate(target.x),y2=coordinate(target.y)+104;
    const cx=(x1+x2)/2,lift=((index%5)-2)*9;
    const group=document.createElementNS(namespace,'g');
    const edgeType=PROJECT_MAP_EDGE_TYPES.includes(type)?type:'leads-to';group.setAttribute('class',`canvas-link edge-${edgeType}`);
    const path=document.createElementNS(namespace,'path');path.setAttribute('d',`M ${x1} ${y1} C ${cx} ${y1+lift}, ${cx} ${y2+lift}, ${x2} ${y2}`);group.append(path);
    const dot=document.createElementNS(namespace,'circle');dot.setAttribute('cx',String(x2));dot.setAttribute('cy',String(y2));dot.setAttribute('r','4');group.append(dot);
    const label=document.createElementNS(namespace,'text');label.setAttribute('x',String(cx));label.setAttribute('y',String((y1+y2)/2+lift-7));label.setAttribute('text-anchor','middle');label.textContent=EDGE_LABELS[edgeType]||'LEADS TO';group.append(label);fragment.append(group);
  });
  svg.replaceChildren(fragment);
  const visibleCount=visibleNodes.length;$('#canvasMapStatus').textContent=`${edges.length} RELATIONSHIP${edges.length===1?'':'S'} · ${visibleCount}/${nodes.length} VISIBLE`;
}


function addCanvasNode(type){if(!studioProject)return;if(studioProject.canvasNodes.length>=40){toast('Project map limit reached (40 elements).');return;}recordWorkflowUndo('Add map element');const titles={idea:'New idea',question:'Open question',experiment:'Experiment to run',decision:'Decision to make',output:'Desired output',note:'Field note'};const n={id:`node-${Date.now()}-${randomSeed()}`,type,title:titles[type]||'New element',body:'Add the useful detail here…',x:60+(studioProject.canvasNodes.length%3)*340,y:80+Math.floor(studioProject.canvasNodes.length/3)*220,connections:[],connectsTo:'',status:'open'};studioProject.canvasNodes.push(n);void persistStudio();renderProjectCanvas();$('#canvasNodes').querySelector(`[data-node-title="${n.id}"]`)?.focus();}
function arrangeCanvas(){if(!studioProject)return;recordWorkflowUndo('Arrange Project Map');studioProject.canvasNodes=arrangeProjectMap(studioProject.canvasNodes);void persistStudio();renderProjectCanvas();toast('Project map arranged.');}
function bindCanvas(){
  const root=$('#canvasNodes');
  root.addEventListener('focusin',e=>{const title=e.target.dataset.nodeTitle,body=e.target.dataset.nodeBody;if(title||body)beginWorkflowUndo(title?'Edit element name':'Edit element details');else if(e.target.dataset.nodeGroup||e.target.dataset.nodeTask||e.target.dataset.nodeAsset||e.target.dataset.nodeStatus)beginWorkflowUndo('Edit element links or status');});
  root.addEventListener('focusout',e=>{if(e.target.dataset.nodeTitle||e.target.dataset.nodeBody){commitWorkflowUndo();renderMapInspector();}});
  root.addEventListener('input',e=>{
    const id=e.target.dataset.nodeTitle||e.target.dataset.nodeBody;if(!id)return;
    const n=studioProject?.canvasNodes.find(x=>x.id===id);if(!n)return;
    if(e.target.dataset.nodeTitle)n.title=e.target.value;
    if(e.target.dataset.nodeBody)n.body=e.target.value;
    scheduleStudioPersist();
  });
  root.addEventListener('change',e=>{
    const workflowId=e.target.dataset.nodeGroup||e.target.dataset.nodeTask||e.target.dataset.nodeAsset;if(workflowId){const n=studioProject?.canvasNodes.find(x=>x.id===workflowId);if(!n)return;if(e.target.dataset.nodeGroup)n.groupId=e.target.value;if(e.target.dataset.nodeTask)n.taskIds=[...e.target.selectedOptions].map(o=>o.value).slice(0,8);if(e.target.dataset.nodeAsset)n.assetIds=[...e.target.selectedOptions].map(o=>o.value).slice(0,12);commitWorkflowUndo();void persistStudio();renderMapInspector();return;}
    if(e.target.dataset.nodeSelect!==undefined){const id=e.target.dataset.nodeSelect;e.target.checked?selectedMapNodes.add(id):selectedMapNodes.delete(id);return;}
    const id=e.target.dataset.nodeStatus;if(!id)return;
    const n=studioProject?.canvasNodes.find(x=>x.id===id);if(!n)return;
    n.status=['open','active','done','blocked'].includes(e.target.value)?e.target.value:'open';commitWorkflowUndo();void persistStudio();renderMapInspector();
  });
  root.addEventListener('click',e=>{
    const card=e.target.closest('[data-canvas-node]');if(card&&!e.target.closest('button,input,textarea,select,label')){activeMapInspectorId=card.dataset.canvasNode;renderMapInspector();}
    const add=e.target.closest('[data-edge-add]');
    if(add){
      const id=add.dataset.edgeAdd,node=studioProject?.canvasNodes.find(x=>x.id===id);if(!node)return;
      const target=root.querySelector(`[data-edge-target-select="${id}"]`)?.value;
      const type=root.querySelector(`[data-edge-type-select="${id}"]`)?.value||'leads-to';
      if(!target){toast('Choose an element first.');return;}
      node.connections=node.connections||[];
      if(node.connections.some(edge=>edge.target===target)){toast('These elements already have a relationship. Remove it first to change its type.');return;}
      if(node.connections.length>=8){toast('Each element can have up to 8 outgoing relationships.');return;}
      recordWorkflowUndo('Add relationship');node.connections.push({target,type:PROJECT_MAP_EDGE_TYPES.includes(type)?type:'leads-to'});
      node.connectsTo=node.connections[0]?.target||'';void persistStudio();renderProjectCanvas();return;
    }
    const remove=e.target.closest('[data-edge-remove]');
    if(remove){
      const node=studioProject?.canvasNodes.find(x=>x.id===remove.dataset.edgeRemove);if(!node)return;
      recordWorkflowUndo('Remove relationship');node.connections=(node.connections||[]).filter(edge=>edge.target!==remove.dataset.edgeTarget);
      node.connectsTo=node.connections[0]?.target||'';void persistStudio();renderProjectCanvas();return;
    }
    const del=e.target.closest('[data-node-delete]');
    if(del){
      const id=del.dataset.nodeDelete;recordWorkflowUndo('Delete map element');
      studioProject.canvasNodes=studioProject.canvasNodes.filter(n=>n.id!==id);studioProject.assets.forEach(a=>{if(a.nodeId===id)a.nodeId='';});
      studioProject.canvasNodes.forEach(n=>{n.connections=(n.connections||[]).filter(edge=>edge.target!==id);n.connectsTo=n.connections[0]?.target||'';});
      void persistStudio();renderProjectCanvas();
    }
  });
  let drag=null;
  root.addEventListener('keydown',e=>{
    const handle=e.target.closest('[data-drag-handle]');
    if(!handle||e.target!==handle||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    const node=studioProject?.canvasNodes.find(n=>n.id===handle.dataset.dragHandle);if(!node)return;
    e.preventDefault();recordWorkflowUndo('Move map element');const step=e.shiftKey?80:20;
    if(e.key==='ArrowLeft')node.x=Math.max(12,node.x-step);if(e.key==='ArrowRight')node.x=Math.min(1160,node.x+step);
    if(e.key==='ArrowUp')node.y=Math.max(12,node.y-step);if(e.key==='ArrowDown')node.y=Math.min(6000,node.y+step);
    const card=root.querySelector(`[data-canvas-node="${node.id}"]`);if(card){card.style.left=`${node.x}px`;card.style.top=`${node.y}px`;}
    renderCanvasLinksOnly();scheduleStudioPersist();
  });
  root.addEventListener('pointerdown',e=>{
    const handle=e.target.closest('[data-drag-handle]');if(!handle||e.target.closest('button'))return;
    const node=studioProject?.canvasNodes.find(n=>n.id===handle.dataset.dragHandle);if(!node)return;
    if(drag)return;drag={id:node.id,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,x:node.x,y:node.y,persistScheduled:false,undoRecorded:false};handle.setPointerCapture?.(e.pointerId);
  });
  root.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.pointerId)return;const node=studioProject?.canvasNodes.find(n=>n.id===drag.id);if(!node)return;if(!drag.undoRecorded&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>2){recordWorkflowUndo('Move map element');drag.undoRecorded=true;}if(!drag.persistScheduled){drag.persistScheduled=true;scheduleStudioPersist();}
    const scale=Number(root.parentElement.dataset.scale)||1;
    node.x=Math.max(12,Math.min(1160,drag.x+(e.clientX-drag.startX)/scale));node.y=Math.max(12,Math.min(6000,drag.y+(e.clientY-drag.startY)/scale));
    const card=root.querySelector(`[data-canvas-node="${drag.id}"]`);if(card){card.style.left=`${node.x}px`;card.style.top=`${node.y}px`;}
    renderCanvasLinksOnly();
  });
  const stop=async e=>{if(!drag||(e?.pointerId!==undefined&&e.pointerId!==drag.pointerId))return;drag=null;await flushStudioPersist();};root.addEventListener('pointerup',stop);root.addEventListener('pointercancel',stop);root.addEventListener('lostpointercapture',stop);
  $$('[data-canvas-add]').forEach(b=>b.addEventListener('click',()=>addCanvasNode(b.dataset.canvasAdd)));
  $('#canvasAutoArrange').addEventListener('click',arrangeCanvas);
  $('#canvasZoomIn').addEventListener('click',()=>setCanvasZoom(canvasZoom+.1));
  $('#canvasZoomOut').addEventListener('click',()=>setCanvasZoom(canvasZoom-.1));
  $('#canvasZoomReset').addEventListener('click',()=>setCanvasZoom(1));
  $('#canvasFit').addEventListener('click',fitCanvasToView);
  $('#canvasViewport').addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey))return;e.preventDefault();setCanvasZoom(canvasZoom+(e.deltaY<0?.05:-.05));},{passive:false});
  window.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||!['+','=','-','0'].includes(e.key))return;const target=e.target;if(target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target?.tagName))return;if(!$('#view-studio')?.classList.contains('active')||!$('#studioPane-canvas')?.classList.contains('active'))return;e.preventDefault();if(e.key==='0')setCanvasZoom(1);else setCanvasZoom(canvasZoom+(e.key==='-'?-.1:.1));});
  $('#mapGroupAdd').addEventListener('click',()=>{const name=$('#mapGroupName').value.trim().slice(0,48);if(!name)return;if(studioProject.groups.length>=12){toast('Maximum of 12 map groups.');return;}recordWorkflowUndo('Add map group');const group={id:`group-${randomSeed()}`,name,tone:['violet','blue','green','amber','rose','slate'][studioProject.groups.length%6]};studioProject.groups.push(group);$('#mapGroupName').value='';void persistStudio();renderProjectCanvas();});
  $('#mapGroupFilter').addEventListener('change',e=>{activeMapGroupFilter=e.target.value;selectedMapNodes.clear();renderProjectCanvas();});
  $('#mapSearch').addEventListener('input',e=>{activeMapSearch=e.target.value.trim().toLowerCase().slice(0,100);selectedMapNodes.clear();renderProjectCanvas();});
  $('#assetSearch').addEventListener('input',e=>{activeAssetSearch=e.target.value.trim().toLowerCase().slice(0,100);renderWorkflowPanels();});
  $('#mapGroupList').addEventListener('click',e=>{const b=e.target.closest('[data-group-delete]');if(!b)return;recordWorkflowUndo('Delete map group');studioProject.groups=studioProject.groups.filter(g=>g.id!==b.dataset.groupDelete);if(activeMapGroupFilter===b.dataset.groupDelete)activeMapGroupFilter='';studioProject.canvasNodes.forEach(n=>{if(n.groupId===b.dataset.groupDelete)n.groupId='';});void persistStudio();renderProjectCanvas();});
  let editingAssetId='';
  const resetAssetEditor=()=>{editingAssetId='';$('#projectAssetForm').reset();$('#assetSubmit').textContent='＋ ADD REFERENCE';$('#assetEditCancel').hidden=true;};
  $('#assetEditCancel').addEventListener('click',resetAssetEditor);
  $('#projectAssetForm').addEventListener('submit',e=>{
    e.preventDefault();const title=$('#assetTitle').value.trim();if(!title){toast('Give the asset a name.');return;}
    const existingAsset=editingAssetId?studioProject.assets.find(asset=>asset.id===editingAssetId):null;
    if(editingAssetId&&!existingAsset){resetAssetEditor();toast('That asset no longer exists.');return;}
    const candidate=makeProjectAsset({id:existingAsset?.id,title,kind:$('#assetKind').value,url:$('#assetUrl').value,description:$('#assetDescription').value,source:$('#assetSource').value,method:$('#assetMethod').value,capturedAt:$('#assetCapturedAt').value,consent:$('#assetConsent').value,confidence:$('#assetConfidence').value,nodeId:existingAsset?.nodeId||''},existingAsset?studioProject.assets.indexOf(existingAsset):studioProject.assets.length);
    const duplicate=findDuplicateProjectAsset(studioProject.assets,candidate,existingAsset?.id||'');
    if(duplicate&&!confirm(`Possible duplicate: “${duplicate.title}” has the same URL or the same type and title. Add this reference anyway?`))return;
    if(existingAsset){recordWorkflowUndo('Edit asset reference');Object.assign(existingAsset,candidate,{createdAt:existingAsset.createdAt});resetAssetEditor();void persistStudio();renderProjectCanvas();toast('Asset reference updated.');return;}
    if(studioProject.assets.length>=60){toast('Asset register limit reached (60 references).');return;}
    recordWorkflowUndo('Add asset reference');studioProject.assets.push(candidate);resetAssetEditor();void persistStudio();renderProjectCanvas();toast('Asset reference added to this project.');
  });
  $('#projectAssetList').addEventListener('click',e=>{const edit=e.target.closest('[data-asset-edit]');if(edit){const asset=studioProject.assets.find(a=>a.id===edit.dataset.assetEdit);if(!asset)return;editingAssetId=asset.id;$('#assetTitle').value=asset.title;$('#assetKind').value=asset.kind;$('#assetUrl').value=asset.url;$('#assetDescription').value=asset.description;$('#assetSource').value=asset.source||'';$('#assetMethod').value=asset.method||'other';$('#assetCapturedAt').value=asset.capturedAt?asset.capturedAt.slice(0,10):'';$('#assetConsent').value=asset.consent||'unknown';$('#assetConfidence').value=asset.confidence||'unassessed';$('#assetSubmit').textContent='SAVE CHANGES';$('#assetEditCancel').hidden=false;$('#assetTitle').focus();return;}const b=e.target.closest('[data-asset-delete]');if(!b)return;recordWorkflowUndo('Delete asset reference');if(editingAssetId===b.dataset.assetDelete)resetAssetEditor();studioProject.assets=studioProject.assets.filter(a=>a.id!==b.dataset.assetDelete);studioProject.canvasNodes.forEach(n=>n.assetIds=(n.assetIds||[]).filter(id=>id!==b.dataset.assetDelete));void persistStudio();renderProjectCanvas();});
  $('#mapSelectAll').addEventListener('click',()=>{selectedMapNodes=new Set(studioProject.canvasNodes.filter(n=>(!activeMapGroupFilter||n.groupId===activeMapGroupFilter)&&(!activeMapSearch||`${n.title} ${n.body} ${n.type}`.toLowerCase().includes(activeMapSearch))).map(n=>n.id));renderProjectCanvas();});
  $('#mapClearSelection').addEventListener('click',()=>{selectedMapNodes.clear();renderProjectCanvas();});
  $('#mapDuplicateSelected').addEventListener('click',()=>{const chosen=studioProject.canvasNodes.filter(n=>selectedMapNodes.has(n.id));if(!chosen.length)return;if(studioProject.canvasNodes.length+chosen.length>40){toast('Not enough room under the 40-element limit to duplicate this selection.');return;}recordWorkflowUndo('Duplicate map elements');const ids=new Map(chosen.map(n=>[n.id,`node-${randomSeed()}-${Date.now()}`]));const copies=chosen.map(n=>({...copyJson(n),id:ids.get(n.id),title:`${n.title} COPY`.slice(0,80),x:Math.min(1160,n.x+36),y:Math.min(6000,n.y+36),connections:(n.connections||[]).map(edge=>({...edge,target:ids.get(edge.target)||edge.target})).filter(edge=>studioProject.canvasNodes.some(x=>x.id===edge.target)||ids.has(edge.target))}));studioProject.canvasNodes.push(...copies);selectedMapNodes=new Set(copies.map(n=>n.id));void persistStudio();renderProjectCanvas();});
  $('#mapAlignSelected').addEventListener('click',()=>{const chosen=studioProject.canvasNodes.filter(n=>selectedMapNodes.has(n.id));if(chosen.length<2){toast('Select at least two elements to align.');return;}recordWorkflowUndo('Align map elements');const x=Math.min(...chosen.map(n=>n.x));chosen.forEach(n=>n.x=x);void persistStudio();renderProjectCanvas();});
  $('#mapDistributeSelected').addEventListener('click',()=>{const chosen=studioProject.canvasNodes.filter(n=>selectedMapNodes.has(n.id)).sort((a,b)=>a.x-b.x);if(chosen.length<3){toast('Select at least three elements to distribute.');return;}recordWorkflowUndo('Distribute map elements');const first=chosen[0].x,last=chosen[chosen.length-1].x,step=(last-first)/(chosen.length-1);chosen.forEach((n,i)=>n.x=Math.round(first+step*i));void persistStudio();renderProjectCanvas();});
  $('#mapDeleteSelected').addEventListener('click',()=>{const ids=new Set(selectedMapNodes);if(!ids.size)return;if(!confirm(`Delete ${ids.size} selected map element(s)? Linked relationships will also be removed.`))return;recordWorkflowUndo('Delete selected map elements');studioProject.canvasNodes=studioProject.canvasNodes.filter(n=>!ids.has(n.id));studioProject.assets.forEach(a=>{if(ids.has(a.nodeId))a.nodeId='';});studioProject.canvasNodes.forEach(n=>{n.connections=(n.connections||[]).filter(edge=>!ids.has(edge.target));n.connectsTo=n.connections[0]?.target||'';});selectedMapNodes.clear();void persistStudio();renderProjectCanvas();});
  const jumpMini=r=>{const node=studioProject.canvasNodes.find(n=>n.id===r.dataset.miniNode);if(!node)return;const vp=$('#canvasViewport');vp.scrollTo({left:Math.max(0,node.x*canvasZoom-vp.clientWidth/2),top:Math.max(0,node.y*canvasZoom-vp.clientHeight/2),behavior:'smooth'});};$('#canvasMinimap').addEventListener('click',e=>{const r=e.target.closest('[data-mini-node]');if(r)jumpMini(r);});$('#canvasMinimap').addEventListener('keydown',e=>{const r=e.target.closest('[data-mini-node]');if(r&&['Enter',' '].includes(e.key)){e.preventDefault();jumpMini(r);}});
  $('#canvasViewport').addEventListener('scroll',()=>{if(!studioProject)return;studioProject.mapView=studioProject.mapView||{zoom:canvasZoom,left:0,top:0};studioProject.mapView.left=$('#canvasViewport').scrollLeft;studioProject.mapView.top=$('#canvasViewport').scrollTop;scheduleStudioPersist();},{passive:true});

  $('#mapUndo').addEventListener('click',()=>applyWorkflowHistory('undo'));$('#mapRedo').addEventListener('click',()=>applyWorkflowHistory('redo'));
  const inspector=$('#mapInspector');inspector.addEventListener('focusin',e=>{if(e.target.matches('[data-inspector-field]'))beginWorkflowUndo('Edit selected map element');});inspector.addEventListener('focusout',e=>{if(e.target.matches('[data-inspector-field]')){commitWorkflowUndo();renderProjectCanvas();}});inspector.addEventListener('input',e=>{const node=studioProject?.canvasNodes.find(item=>item.id===activeMapInspectorId);if(!node)return;if(e.target.id==='mapInspectorTitle')node.title=e.target.value.slice(0,80);if(e.target.id==='mapInspectorBody')node.body=e.target.value.slice(0,420);scheduleStudioPersist();const card=$(`[data-canvas-node="${node.id}"]`);if(card){const title=card.querySelector('[data-node-title]'),body=card.querySelector('[data-node-body]');if(title&&title!==e.target)title.value=node.title;if(body&&body!==e.target)body.value=node.body;}renderCanvasLinksOnly();});inspector.addEventListener('change',e=>{const node=studioProject?.canvasNodes.find(item=>item.id===activeMapInspectorId);if(!node)return;if(e.target.id==='mapInspectorStatus')node.status=e.target.value;if(e.target.id==='mapInspectorGroup')node.groupId=e.target.value;if(e.target.id==='mapInspectorTasks')node.taskIds=[...e.target.selectedOptions].map(option=>option.value).slice(0,8);if(e.target.id==='mapInspectorAssets')node.assetIds=[...e.target.selectedOptions].map(option=>option.value).slice(0,12);commitWorkflowUndo();void persistStudio();renderProjectCanvas();});inspector.addEventListener('click',e=>{const button=e.target.closest('[data-pulse-finding]');if(!button||!button.dataset.pulseFinding)return;const ref=button.dataset.pulseFinding;if(studioProject.canvasNodes.some(node=>node.id===ref))focusMapNode(ref);else if(studioProject.assets.some(asset=>asset.id===ref)){activeAssetSearch='';$('#assetSearch').value='';renderWorkflowPanels();const assetRow=$(`[data-asset-edit="${ref}"]`);assetRow?.scrollIntoView({block:'center',behavior:'smooth'});assetRow?.focus();}else{switchStudioTab('board');const task=$(`[data-task-edit="${ref}"]`);task?.scrollIntoView({block:'center',behavior:'smooth'});}});
  window.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||!['z','y'].includes(e.key.toLowerCase()))return;if(!$('#view-studio')?.classList.contains('active')||!$('#studioPane-canvas')?.classList.contains('active'))return;const target=e.target;if(target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target?.tagName))return;e.preventDefault();applyWorkflowHistory(e.key.toLowerCase()==='y'||(e.key.toLowerCase()==='z'&&e.shiftKey)?'redo':'undo');});
  $('#studioOpenCareer').addEventListener('click',()=>navigate('career'));
}
let commandIndex=0;
function commandCatalog(){
  const commands=[
    ['go:home','Open Home','Navigation','Return to the studio launchpad.'],
    ['go:forge','Open Idea Forge','Navigation','Generate and compare new creative directions.'],
    ['go:studio','Open Active Project','Navigation','Return to the current project workspace.'],
    ['go:archive','Open Creation Archive','Navigation','Browse saved creations.'],
    ['go:explore','Open Discovery Field','Navigation','Browse locally generated inspiration.'],
    ['go:career','Open Professional Practice','Project tools','Open the brief, estimate, validation and case-study tools for this project.'],
    ['go:system','Open System Monitor','System','Run local diagnostics and inspect capabilities.'],
    ['tab:canvas','Open Project Map','Workspace','View connected project elements.'],
    ['tab:prototype','Open Experience','Workspace','Edit the project premise and test the interaction mockup.'],
    ['tab:board','Open Plan','Workspace','Manage tasks and production progress.'],
    ['tab:notes','Open Think / Field Notes','Workspace','Capture observations and creative exercises.'],
    ['tab:history','Open History','Workspace','Save and restore project snapshots.'],
    ['tool:snapshot','Save Project Snapshot','Project actions','Preserve the current project state before experimenting.'],
    ['tool:add-task','Create Production Task','Project actions','Add a concrete item to the project backlog.'],
    ['tool:auto-arrange','Auto-arrange Project Map','Project actions','Arrange map elements into a readable four-column layout.'],
    ['tool:export-project','Export Current Project','Project actions','Create a portable project JSON file.'],
    ['tool:backup-workspace','Back Up Entire Workspace','Project actions','Export all projects and the active project selection.'],
    ...['idea','question','experiment','decision','output','note'].map(type=>[`map:add:${type}`,`Add ${type[0].toUpperCase()+type.slice(1)} to Project Map`,'Project Map',`Create a new ${type} element in the active project.`]),
    ...(studioProject?.canvasNodes||[]).map(node=>[`map:focus:${node.id}`,`Find ${node.title||'Untitled element'}`,`Project Map / ${node.type.toUpperCase()}`,node.body||`Open this ${node.type} element in the Project Map.`]),
    ...studioLibrary.filter(p=>p.id!==studioProject?.id).map(p=>[`project:${p.id}`,`Switch to ${p.title||'Untitled project'}`,'Projects',`Open this saved project (${p.tasks?.length||0} tasks).`])
  ].map(([id,label,group,description])=>({id,label,group,description}));
  return commands;
}
function renderCommandResults(query=''){
  const root=$('#commandPaletteResults');if(!root)return;
  const q=query.trim().toLowerCase();
  const matches=commandCatalog().filter(command=>!q||`${command.label} ${command.group} ${command.description}`.toLowerCase().includes(q)).slice(0,40);
  commandIndex=0;const fragment=document.createDocumentFragment();
  matches.forEach((command,index)=>{
    const row=document.createElement('div');row.className=`command-result${index===0?' selected':''}`;row.id=`command-option-${index}`;
    row.setAttribute('role','option');row.setAttribute('aria-selected',String(index===0));row.dataset.commandId=command.id;
    const main=document.createElement('span');main.className='command-result-main';
    const label=document.createElement('b');label.textContent=command.label;const description=document.createElement('small');description.textContent=command.description;main.append(label,description);
    const group=document.createElement('span');group.className='command-result-group';group.textContent=command.group;row.append(main,group);fragment.append(row);
  });
  if(!matches.length){const empty=document.createElement('div');empty.className='command-empty';empty.textContent='No matching commands. Try a project name or a shorter search.';fragment.append(empty);}
  root.replaceChildren(fragment);
  if(matches.length)$('#commandPaletteSearch').setAttribute('aria-activedescendant','command-option-0');
  else $('#commandPaletteSearch').removeAttribute('aria-activedescendant');
}


function openCommandPalette(){
  const dialog=$('#commandPaletteDialog');if(!dialog||dialog.open)return;
  commandPaletteInvoker=document.activeElement instanceof HTMLElement?document.activeElement:null;
  dialog.showModal();$('#commandPaletteSearch').value='';renderCommandResults('');
  requestAnimationFrame(()=>{if(dialog.open)$('#commandPaletteSearch').focus();});
}
function restoreCommandPaletteFocus(){
  const target=commandPaletteInvoker;commandPaletteInvoker=null;
  if(target?.isConnected&&!target.closest('[hidden]')&&target.getClientRects().length){target.focus();return;}
  $('#mainContent')?.focus({preventScroll:true});
}
function closeCommandPalette(){const dialog=$('#commandPaletteDialog');if(dialog?.open)dialog.close();else restoreCommandPaletteFocus();}
async function runCommand(id){
  closeCommandPalette();
  if(id.startsWith('go:')){const view=id.slice(3);if(view==='studio')await navigate('studio');else await navigate(view);return;}
  if(id.startsWith('tab:')){await navigate('studio');switchStudioTab(id.slice(4));return;}
  if(id.startsWith('map:add:')){await navigate('studio');switchStudioTab('canvas');addCanvasNode(id.slice(8));return;}
  if(id.startsWith('map:focus:')){focusMapNode(id.slice(10));return;}
  if(id.startsWith('project:')){switchStudioProjectById(id.slice(8));return;}
  if(id==='tool:snapshot'){saveStudioSnapshot('Quick snapshot');return;}
  if(id==='tool:add-task'){if(studioProject?.tasks.length>=80){toast('This project has reached the 80-task limit.');return;}await navigate('studio');switchStudioTab('board');openTaskEditor();return;}
  if(id==='tool:auto-arrange'){await navigate('studio');switchStudioTab('canvas');arrangeCanvas();return;}
  if(id==='tool:export-project'){exportStudio();return;}
  if(id==='tool:backup-workspace'){exportStudioLibrary();return;}
}
async function focusMapNode(id){
  await navigate('studio');switchStudioTab('canvas');activeMapGroupFilter='';activeMapSearch='';selectedMapNodes.clear();if($('#mapSearch'))$('#mapSearch').value='';if($('#mapGroupFilter'))$('#mapGroupFilter').value='';activeMapInspectorId=id;renderProjectCanvas();
  const card=$$('[data-canvas-node]').find(el=>el.dataset.canvasNode===id);
  if(!card){toast('That project element is no longer available.');return;}
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  card.scrollIntoView({block:'center',inline:'center',behavior:reduced?'auto':'smooth'});
  card.classList.add('command-focus');
  card.querySelector('[data-drag-handle]')?.focus();
  window.setTimeout(()=>card.classList.remove('command-focus'),1400);
}
async function switchStudioProjectById(id){
  if(studioActionBusy){toast('Another project action is already running.');return false;}
  const next=studioLibrary.find(p=>p.id===id);if(!next||next.id===studioProject?.id)return false;
  studioActionBusy=true;
  try{
    if(!await flushCareerBeforeTransition())return false;
    const flushed=await flushStudioPersist();if(!flushed&&studioDirty){toast('Project switch paused because this tab has unsaved or conflicting changes. Export the current workspace first.');return false;}
    const previous=studioProject,previousCurrent=current;studioProject=next;current=next.creation;studioInteractions=0;
    const saved=await persistStudio();if(!saved){studioProject=previous;current=previousCurrent;renderStudio();toast('Project switch was not committed. Export the workspace before continuing.');return false;}
    renderStudio();const view=$('#canvasViewport');if(view){view.scrollLeft=studioProject.mapView?.left||0;view.scrollTop=studioProject.mapView?.top||0;}window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id}}));toast('Studio project switched and set as active.');return true;
  }finally{studioActionBusy=false;}
}

function bindCommandPalette(){
  const dialog=$('#commandPaletteDialog'),input=$('#commandPaletteSearch'),root=$('#commandPaletteResults');
  $('#studioCommandOpen').addEventListener('click',openCommandPalette);
  $('#commandPaletteClose').addEventListener('click',closeCommandPalette);
  dialog.addEventListener('close',restoreCommandPaletteFocus);
  input.addEventListener('input',()=>renderCommandResults(input.value));
  root.addEventListener('click',e=>{const b=e.target.closest('[data-command-id]');if(b)runCommand(b.dataset.commandId);});
  dialog.addEventListener('keydown',e=>{
    const options=[...root.querySelectorAll('.command-result')];
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      if(!options.length)return;e.preventDefault();commandIndex=(commandIndex+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;
      options.forEach((item,i)=>{item.classList.toggle('selected',i===commandIndex);item.setAttribute('aria-selected',String(i===commandIndex));});
      input.setAttribute('aria-activedescendant',options[commandIndex].id);
      options[commandIndex].scrollIntoView({block:'nearest'});return;
    }
    if(e.key==='Enter'&&document.activeElement===input&&options.length){e.preventDefault();runCommand(options[commandIndex]?.dataset.commandId);}
  });
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
      if($('#commandPaletteDialog').open)return;const target=e.target;if(target instanceof HTMLElement&&(target.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target.tagName)))return;e.preventDefault();openCommandPalette();
    }
  });
}
function renderStudioBoard(){
  const lanes=[['todo','BACKLOG','Define what comes next.'],['doing','IN PROGRESS','Work currently being explored.'],['done','COMPLETED','Keep the finished steps visible.']];
  const root=$('#productionBoard'),fragment=document.createDocumentFragment();
  for(const [key,titleText,descriptionText] of lanes){
    const tasks=studioProject.tasks.filter(task=>task.status===key);
    const section=document.createElement('section');section.className='board-lane';section.dataset.lane=key;
    const head=document.createElement('div');head.className='board-lane-head';
    const copy=document.createElement('div');const title=document.createElement('strong');title.textContent=titleText;
    const description=document.createElement('small');description.textContent=descriptionText;copy.append(title,description);
    const count=document.createElement('b');count.textContent=String(tasks.length);head.append(copy,count);
    const list=document.createElement('div');list.className='board-task-list';
    if(!tasks.length){const empty=document.createElement('div');empty.className='lane-empty';empty.textContent='Nothing here yet.';list.append(empty);}
    for(const task of tasks){
      const article=document.createElement('article');article.className='board-task';
      const text=document.createElement('p');text.textContent=task.title;
      const actions=document.createElement('div');
      const definitions=[
        ['taskEdit','✎',`Edit task: ${task.title}`,'Edit task'],
        ['taskMap','⌖',`Find map elements linked to ${task.title}`,'Find linked map elements']
      ];
      for(const [dataKey,glyph,label,titleValue] of definitions){const button=document.createElement('button');button.type='button';button.dataset[dataKey]=task.id;button.setAttribute('aria-label',label);button.title=titleValue;button.textContent=glyph;actions.append(button);}
      for(const [direction,glyph] of [['prev','←'],['next','→']]){const button=document.createElement('button');button.type='button';button.dataset.taskMove=task.id;button.dataset.direction=direction;button.setAttribute('aria-label',`Move task to ${direction==='prev'?'previous':'next'} lane`);button.title=`Move to ${direction==='prev'?'previous':'next'} lane`;button.textContent=glyph;actions.append(button);}
      const remove=document.createElement('button');remove.type='button';remove.dataset.taskDelete=task.id;remove.setAttribute('aria-label','Delete task');remove.title='Delete task';remove.textContent='×';actions.append(remove);
      article.append(text,actions);list.append(article);
    }
    section.append(head,list);fragment.append(section);
  }
  root.replaceChildren(fragment);
}


const STUDIO_METHODS=[['morph','MORPHOLOGICAL MIX','Break the concept into parts, then recombine them.'],['analogy','ANALOGY TRANSFER','Borrow a rule from an unrelated world.'],['invert','INVERT THE RULE','Challenge the assumption holding the idea in place.'],['extreme','EXTREME PROTOTYPE','Make a tiny version under an unusual time limit.']];
function appendStudioNotes(content){if(!studioProject)return;studioProject.notes=((studioProject.notes?studioProject.notes.trim()+'\n\n':'')+String(content)).slice(-12000);$('#studioNotes').value=studioProject.notes;$('#studioNotesCount').textContent=`${studioProject.notes.length} / 12000`;persistStudio();}
function renderStudioMethods(){
  const root=$('#studioMethodGrid');if(!root)return;const fragment=document.createDocumentFragment();
  for(const [id,titleText,descriptionText] of STUDIO_METHODS){
    const button=document.createElement('button');button.type='button';button.className='method-card';button.dataset.studioMethod=id;
    const title=document.createElement('strong');title.textContent=titleText;
    const description=document.createElement('small');description.textContent=descriptionText;
    const action=document.createElement('span');action.textContent='GENERATE EXERCISE ↗';
    button.append(title,description,action);fragment.append(button);
  }
  root.replaceChildren(fragment);
}
function renderStudioPrompts(){
  const root=$('#studioPromptStack');if(!root)return;const fragment=document.createDocumentFragment();
  STUDIO_PROMPTS.forEach((prompt,index)=>{
    const button=document.createElement('button');button.type='button';button.className='studio-prompt';button.dataset.insertPrompt=String(index);
    const icon=document.createElement('span');icon.textContent='✦';const action=document.createElement('b');action.textContent='↗';
    button.append(icon,document.createTextNode(prompt),action);fragment.append(button);
  });
  root.replaceChildren(fragment);
}

function generateStudioMethod(method){if(!studioProject)return;const p=studioProject,subject=p.title||'this concept',goal=p.goal||p.tagline||'the core experience';const pools={analogy:['a street market','a coral reef','a jazz ensemble','a public library','a board game','a beehive','a railway network','a theatre backstage'],extreme:['10 minutes and one sheet of paper','one afternoon and no budget','one screen and one interaction','a single physical object','a first-time user with no instructions']};let exercise='';if(method==='morph'){const dimensions=[['INPUT',['voice','gesture','text','location','time']],['TRANSFORMATION',['combine','filter','invert','compress','randomize']],['OUTPUT',['a story','a tool','a ritual','a map','a shared artifact']]];exercise=`MORPHOLOGICAL MIX / ${subject.toUpperCase()}

Choose one option from each dimension and combine them into a new direction:
${dimensions.map(([name,opts])=>`${name}: ${opts.sort(()=>Math.random()-.5).slice(0,3).join(' / ')}`).join('\\n')}

What combination creates a surprising but useful experience?
How could you test it in one interaction?`;}else if(method==='analogy'){const source=pools.analogy[Math.floor(Math.random()*pools.analogy.length)];exercise=`ANALOGY TRANSFER / ${subject.toUpperCase()}

Borrow a principle from ${source}.
What does ${source} do exceptionally well that ${subject} could learn from?
Which rule can you transfer without copying its appearance?
What would the smallest test of that borrowed rule look like?`;}else if(method==='invert'){exercise=`INVERT THE RULE / ${subject.toUpperCase()}

Current promise: ${goal}

Reverse one assumption. Make the experience do the opposite of what users expect.
What becomes easier? What becomes worse?
Could the reversed version reveal a more distinctive direction?
What evidence would make you keep or reject it?`;}else if(method==='extreme'){const limit=pools.extreme[Math.floor(Math.random()*pools.extreme.length)];exercise=`EXTREME PROTOTYPE / ${subject.toUpperCase()}

Constraint: ${limit}.
Preserve only the one moment that communicates the core value.
What can be faked, removed or represented with paper?
Define the test, the observation to record and the result that would change your mind.`;}else return;const stamp=new Date().toLocaleString();appendStudioNotes(`--- ${stamp} ---
${exercise}
`);switchStudioTab('notes');toast('Creative exercise added to Field Notes.');}
async function branchStudioProject(){if(studioActionBusy){toast('Another Studio action is already running.');return;}studioActionBusy=true;try{if(!studioProject)return;if(!await flushCareerBeforeTransition())return;const flushed=await flushStudioPersist();if(!flushed&&studioDirty){toast('Branch creation paused until the current project is safely saved or exported.');return;}if(studioLibrary.length>=8){toast('Studio library is full. Export the workspace or delete a project first.');return;}const branchCreation=mutateCreation(studioProject.creation,{seed:randomSeed(),chaos:studioProject.creation.chaos});const branch=makeStudioProject(branchCreation);branch.id=`${branch.id}-branch-${randomSeed()}`;branch.title=`${studioProject.title} / BRANCH`;branch.tagline=studioProject.tagline;branch.audience=studioProject.audience;branch.goal=studioProject.goal;branch.firstStep=studioProject.firstStep;branch.success=studioProject.success;branch.notes=`BRANCHED FROM: ${studioProject.title}

${studioProject.notes||''}`.slice(0,12000);branch.tasks=studioProject.tasks.map((t,i)=>({...normalizeStudioTask(t,i),id:`branch-${randomSeed()}-${i}`}));const mapIds=new Map(studioProject.canvasNodes.map(n=>[n.id,`branch-${randomSeed()}`]));const taskIds=new Map(studioProject.tasks.map((t,i)=>[t.id,branch.tasks[i]?.id]));branch.canvasNodes=studioProject.canvasNodes.map(n=>({...n,id:mapIds.get(n.id),connections:(n.connections||[]).map(edge=>({...edge,target:mapIds.get(edge.target)||''})).filter(edge=>edge.target),connectsTo:mapIds.get(n.connectsTo)||'',taskIds:(n.taskIds||[]).map(id=>taskIds.get(id)).filter(Boolean)}));branch.groups=copyJson(studioProject.groups||[]);branch.assets=copyJson(studioProject.assets||[]).map(a=>({...a,nodeId:mapIds.get(a.nodeId)||''}));branch.mapView=copyJson(studioProject.mapView||{zoom:1,left:0,top:0});branch.canvasNodes=branch.canvasNodes.map(n=>normalizeMapNodeWorkflow(n,branch.groups,branch.tasks,branch.assets));branch.career=studioProject.career?normalizeCareerData(studioProject.career):null;branch.parentProjectId=studioProject.id;studioProject=branch;current=branchCreation;studioInteractions=0;const saved=await persistStudio();renderStudio();await navigate('studio');window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id}}));toast(saved?'A new branch was created. The source project remains unchanged.':'Branch created for this session, but storage failed. Export the workspace.');}finally{studioActionBusy=false;}}
async function exportStudioLibrary(){const flushed=await flushStudioPersist();if(!flushed){toast('Backup export contains unsaved session data; resolve the storage warning before relying on it.');}if(!studioLibrary.length){toast('There are no Studio projects to back up.');return;}const payload={format:'hypnograft-studio-workspace',version:1,exportedAt:new Date().toISOString(),activeId:studioProject?.id||studioLibrary[0].id,projects:studioLibrary};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'hypnograft-studio-workspace.json');toast(`${studioLibrary.length} Studio projects backed up.`);}
async function saveStudioConcept(){if(!studioProject)return;const item=normalizeCreation(studioProject.creation);if(!archive.some(x=>x.id===item.id)){if(archive.length>=MAX_ITEMS){toast('Archive is full (300 creations). Export a backup and delete an item before saving more.');return;}archive.unshift({...item,savedAt:new Date().toISOString()});const saved=await persist();renderArchiveCount();renderRecent();toast(saved?'Concept saved to your creation archive.':'Concept added for this session, but browser storage failed. Export it now.');}else toast('This concept is already in your archive.');}
async function runStudioCollision(){if(studioActionBusy){toast('Another Studio action is already running.');return;}studioActionBusy=true;try{if(!studioProject)return;if(!await flushCareerBeforeTransition())return;const flushed=await flushStudioPersist();if(!flushed&&studioDirty){toast('Collision paused because the active project could not be saved. Export it first.');return;}const base=studioProject.creation;const pool=[...archive.filter(x=>x.id!==base.id),...demos.filter(x=>x.id!==base.id)];if(!pool.length){toast('Create or discover another concept first.');return;}const partner=pool[Math.floor(Math.random()*pool.length)];if(studioLibrary.length>=8){toast('Studio library is full. Export or delete a project before creating another branch.');return;}const fused=fuseCreations(base,partner,{seed:randomSeed(),chaos:88});studioProject=makeStudioProject(fused);studioProject.title=`${fused.title} / COLLISION`;studioProject.notes=`CROSS-POLLINATION
Source A: ${base.title}
Source B: ${partner.title}

What unexpected property emerged from this combination?
`;current=fused;const saved=await persistStudio();renderStudio();window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id}}));toast(`${saved?'Collision created':'Collision created for this session; storage failed'} from “${base.title}” × “${partner.title}”.`);}finally{studioActionBusy=false;}}
async function exportStudio(){if(!studioProject)return;const flushed=await flushStudioPersist();if(!flushed)toast('Exporting the current local session because browser storage could not be updated.');const payload={...studioProject,format:'hypnograft-studio',version:1,exportedAt:new Date().toISOString(),exportNotice:'Portable local project file. No server, account or remote sync is included.'};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),`${slugify(studioProject.title||'hypnograft-project')}.hypnograft-project.json`);toast('Studio project exported.');}
let studioImportBusy=false;
async function importStudioProject(file){if(!file)return;if(studioImportBusy||studioActionBusy){toast('Another Studio project action is already running.');return;}if(file.size>5*1024*1024){toast('Project file is too large (5 MB maximum).');return;}studioImportBusy=true;studioActionBusy=true;if(!await flushCareerBeforeTransition()){studioImportBusy=false;studioActionBusy=false;return;}if(!await flushStudioPersist()&&studioDirty){studioImportBusy=false;studioActionBusy=false;toast('Import paused because the current project could not be saved. Export it first.');return;}const reader=new FileReader();reader.onload=async()=>{try{const raw=JSON.parse(reader.result);if(['hypnograft-studio-workspace','dreamforge-studio-workspace'].includes(raw.format)&&raw.version===1&&Array.isArray(raw.projects)){if(Object.keys(raw).some(key=>!['format','version','appVersion','exportedAt','activeId','projects'].includes(key)))throw new Error('Workspace backup contains unsupported top-level fields.');if(raw.activeId!=null&&(typeof raw.activeId!=='string'||raw.activeId.length>120))throw new Error('Workspace backup has an invalid active project identifier.');if(raw.appVersion!=null&&(typeof raw.appVersion!=='string'||raw.appVersion.length>40))throw new Error('Workspace backup has invalid version metadata.');if(raw.exportedAt!=null&&!Number.isFinite(Date.parse(raw.exportedAt)))throw new Error('Workspace backup has an invalid export timestamp.');if(raw.projects.length>300)throw new Error('Workspace backup exceeds the 300-project input safety limit.');const rawProjects=raw.projects.slice(0,8);const normalized=[];let invalidSkipped=0;for(const source of rawProjects){const project=safeNormalizeStudioProject(source);if(!project||hasStudioNormalizationLoss(source,project)){invalidSkipped++;continue;}normalized.push(project);}const incomingIds=normalized.map(project=>project.id);if(new Set(incomingIds).size!==incomingIds.length)throw new Error('Workspace backup contains duplicate project identifiers. No projects were imported.');const incoming=normalized;if(!incoming.length)throw new Error('The workspace backup contains no valid projects.');const merged=[...studioLibrary];const accepted=new Set();let added=0,replaced=0,declined=0,capacitySkipped=Math.max(0,raw.projects.length-rawProjects.length);for(const project of incoming){const i=merged.findIndex(p=>p.id===project.id);if(i>=0){if(!confirm(`Replace the local project “${project.title}” with the backup copy?`)){declined++;continue;}merged[i]=project;replaced++;accepted.add(project.id);}else if(merged.length<8){merged.push(project);added++;accepted.add(project.id);}else capacitySkipped++;}if(!added&&!replaced){toast(`Nothing imported · ${declined} replacement(s) declined${capacitySkipped?` · ${capacitySkipped} skipped (8-project limit)`:''}${invalidSkipped?` · ${invalidSkipped} invalid skipped`:''}.`);return;}const previousActiveId=studioProject?.id;studioLibrary=merged.slice(0,8);const preferredId=accepted.has(raw.activeId)?raw.activeId:previousActiveId;studioProject=studioLibrary.find(p=>p.id===preferredId)||studioLibrary[0];current=studioProject.creation;const saved=await persistStudio();if(!saved){toast('Workspace import was prepared but not saved. Export the current session before closing.');renderStudio();return;}renderStudio();await navigate('studio');window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id}}));toast(`Workspace merged · ${added} added · ${replaced} replaced${declined?` · ${declined} declined`:''}${capacitySkipped?` · ${capacitySkipped} skipped (8-project limit)`:''}${invalidSkipped?` · ${invalidSkipped} invalid skipped`:''}.`);return;}if(!['hypnograft-studio','dreamforge-studio'].includes(raw.format)||raw.version!==1||!raw.creation)throw new Error('This is not a supported HYPNOGRAFT project or workspace backup.');const project=safeNormalizeStudioProject(raw);if(!project||hasStudioNormalizationLoss(raw,project))throw new Error('Project contains unsupported, malformed or oversized fields. The original import file was not modified.');const duplicate=studioLibrary.find(x=>x.id===project.id);if(studioLibrary.length>=8&&!duplicate)throw new Error('Studio library is full. Back up or delete an existing project first.');if(duplicate&&!confirm('This project already exists here. Replace its local Studio copy?'))return;const previousProject=studioProject,previousCurrent=current,previousLibrary=studioLibrary;studioProject=project;current=project.creation;const saved=await persistStudio();if(!saved){studioProject=previousProject;current=previousCurrent;studioLibrary=previousLibrary;renderStudio();toast('Project import was not saved. Your previous active project was restored.');return;}renderStudio();await navigate('studio');window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id}}));toast('Studio project imported.');}catch(e){toast(`Project import failed: ${e.message}`);}finally{studioImportBusy=false;studioActionBusy=false;}};reader.onerror=()=>{studioImportBusy=false;studioActionBusy=false;toast('Could not read the project file.');};reader.readAsText(file);}

function switchStudioTab(tab){$$('[data-studio-tab]').forEach(b=>{const on=b.dataset.studioTab===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});$$('[data-studio-pane]').forEach(p=>{const on=p.dataset.studioPane===tab;p.hidden=!on;p.classList.toggle('active',on);});}
async function restoreStudioVersion(id){if(!studioProject)return false;if(studioActionBusy){toast('Another project action is already running.');return false;}studioActionBusy=true;try{const v=studioProject.snapshots.find(x=>x.id===id);if(!v)return;if(!await flushCareerBeforeTransition())return;const flushed=await flushStudioPersist();if(!flushed&&studioDirty){toast('Restore paused because the current project could not be saved. Export it before restoring a snapshot.');return;}const safetySaved=await saveStudioSnapshot('Safety before restore',true);if(!safetySaved){toast('Restore cancelled because the safety snapshot could not be saved. Export the project and resolve storage first.');return;}const d=v.data;Object.assign(studioProject,{title:d.title,tagline:d.tagline,audience:d.audience,goal:d.goal,firstStep:d.firstStep,success:d.success,notes:d.notes,tasks:d.tasks.map(normalizeStudioTask),canvasNodes:normalizeProjectMap(d.canvasNodes,d.creation),groups:Array.isArray(d.groups)?d.groups:[],assets:Array.isArray(d.assets)?d.assets:[],mapView:d.mapView||{zoom:1,left:0,top:0},career:d.career?normalizeCareerData(d.career):null,creation:normalizeCreation(d.creation)});current=studioProject.creation;studioInteractions=0;const saved=await persistStudio();renderStudio();const restoreViewport=$('#canvasViewport');if(restoreViewport){restoreViewport.scrollLeft=studioProject.mapView?.left||0;restoreViewport.scrollTop=studioProject.mapView?.top||0;}window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id,restored:true}}));toast(saved?'Version restored. Your previous state is preserved as a safety snapshot.':'Version restored for this session, but browser storage failed. Export the workspace immediately.');}finally{studioActionBusy=false;}}
function openTaskEditor(taskId=null){if(!studioProject||$('#taskDialog').open||taskCommitBusy)return;pendingTaskId=taskId;const task=taskId?studioProject.tasks.find(t=>t.id===taskId):null;if(taskId&&!task)return;$('#taskDialogTitle').textContent=task?'EDIT TASK':'ADD A TASK';$('#taskSubmit').textContent=task?'SAVE CHANGES':'ADD TASK';$('#taskTitleInput').value=task?.title||'';$('#taskDialog').showModal();$('#taskTitleInput').focus();}
let taskCommitBusy=false;
async function commitTaskEditor(event){event.preventDefault();if(taskCommitBusy||!studioProject)return;const editingId=pendingTaskId;const submit=$('#taskSubmit'),cancel=$('#taskCancel');const title=$('#taskTitleInput').value.trim().slice(0,140);if(!title){$('#taskTitleInput').focus();return;}if(editingId){const task=studioProject.tasks.find(t=>t.id===editingId);if(!task)return;if(task.title!==title){recordWorkflowUndo('Edit production task');task.title=title;}}else{if(studioProject.tasks.length>=80){toast('This project has reached the 80-task limit.');$('#taskDialog').close();return;}recordWorkflowUndo('Add production task');studioProject.tasks.push({id:`t-${randomSeed()}-${Date.now()}`,title,status:'todo'});}taskCommitBusy=true;if(submit)submit.disabled=true;if(cancel)cancel.disabled=true;try{const saved=await persistStudio();renderStudioBoard();renderProjectCanvas();renderStudioReadiness();$('#taskDialog').close();toast(saved?(editingId?'Task updated.':'Task added to the backlog.'):'Task changed for this session, but storage failed. Export the project.');pendingTaskId=null;}finally{taskCommitBusy=false;if(submit)submit.disabled=false;if(cancel)cancel.disabled=false;}}
async function deleteStudioProject(){
  if(studioActionBusy){toast('Another project action is already running.');return false;}
  if(!studioProject)return false;
  studioActionBusy=true;
  try{
    if(!await flushCareerBeforeTransition())return false;
    if(!confirm(`Delete the Studio project “${studioProject.title}”? Its snapshots, tasks and notes will be removed. The creation archive is not affected.`))return false;
    const oldProject=studioProject,oldCurrent=current,oldLibrary=studioLibrary.map(copyJson);
    studioLibrary=studioLibrary.filter(p=>p.id!==oldProject.id);studioProject=studioLibrary[0]||null;current=studioProject?.creation||null;
    const saved=await persistStudio();
    if(!saved){studioProject=oldProject;current=oldCurrent;studioLibrary=oldLibrary;renderStudio();toast('Project deletion was not committed. Your original project is restored in this session.');return false;}
    renderStudio();window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject?.id||null}}));
    if(studioProject)toast('Studio project deleted.');else{await navigate('home');toast('Last Studio project deleted.');}
    return true;
  }finally{studioActionBusy=false;}
}
function bindStudio(){bindCommandPalette();window.addEventListener('hypnograft:career-updated',e=>{
  let raw,parsed;
  try{raw=localStorage.getItem(STUDIO_STORE);parsed=parseStudioWorkspace(raw);}catch(error){parsed={ok:false,reason:error?.message||'Storage could not be read.'};}
  if(!parsed.ok){
    // Do not replace in-memory Studio data when the persisted workspace cannot
    // be parsed. The Career Suite may already have committed its update, so
    // require explicit recovery instead of pretending the event was a sync.
    if(studioProject&&e.detail?.projectId===studioProject.id){studioConflictWarning='Career Suite saved, but Studio could not reconcile the stored workspace. Your in-memory project was preserved; export recovery data and reload before editing further.';showStudioSaveError('CAREER / STUDIO SYNC CONFLICT · EXPORT');$('#exportRecoveryData').hidden=false;}
    updateStorageMeter();return;
  }
  if(studioDirty&&studioProject){
    const activeId=studioProject.id;
    if(!isCareerOnlyWorkspaceUpdate(studioBaselineProjects,parsed.projects,e.detail?.projectId)){
      studioConflictWarning='The stored workspace contains other changes as well as the Career Suite update. Your in-memory Studio project was preserved; export it and reconcile before reloading.';showStudioSaveError('MULTI-TAB CONFLICT · EXPORT');$('#exportRecoveryData').hidden=false;updateStorageMeter();return;
    }
    const remoteActive=parsed.projects.find(project=>project.id===activeId);
    if(!remoteActive){studioConflictWarning='The active Studio project changed or was removed while local edits were pending. Your in-memory project was preserved; export it before reloading.';showStudioSaveError('PROJECT CHANGED ELSEWHERE · EXPORT');$('#exportRecoveryData').hidden=false;updateStorageMeter();return;}
    const mergedActive=mergeRemoteCareerIntoLocalStudioProject(studioProject,remoteActive);
    if(!mergedActive){studioConflictWarning='Career Suite update could not be reconciled with the active Studio project. Your in-memory project was preserved; export it before reloading.';showStudioSaveError('CAREER / STUDIO SYNC CONFLICT · EXPORT');$('#exportRecoveryData').hidden=false;updateStorageMeter();return;}
    studioLibrary=parsed.projects.map(project=>project.id===activeId?mergedActive:copyJson(project));
    studioProject=mergedActive;current=mergedActive.creation;
    // The parsed persisted workspace becomes the new merge baseline. Keep the
    // user's unsaved Studio fields dirty and schedule a write that carries both
    // the local edits and the newly committed Career Suite data.
    studioBaselineRaw=raw;studioBaselineProjects=parsed.projects.map(copyJson);studioConflictWarning='';
    scheduleStudioPersist();
  }else{
    studioLibrary=parsed.projects.map(copyJson);studioBaselineRaw=raw;studioBaselineProjects=studioLibrary.map(copyJson);
    const active=studioLibrary.find(project=>project.id===parsed.activeId)||studioLibrary[0]||null;
    studioProject=active;current=active?.creation||null;studioDirty=false;
  }
  updateStorageMeter();
});bindCanvas();$('#taskForm').addEventListener('submit',commitTaskEditor);$('#taskCancel').addEventListener('click',()=>$('#taskDialog').close());$('#taskDialog').addEventListener('close',()=>{pendingTaskId=null;});const fields={studioProjectName:'title',studioTagline:'tagline',studioAudience:'audience',studioGoal:'goal',studioFirstStep:'firstStep',studioSuccess:'success',studioNotes:'notes'};Object.entries(fields).forEach(([id,key])=>$('#'+id).addEventListener('input',e=>{if(!studioProject)return;studioProject[key]=e.target.value.slice(0,key==='notes'?12000:key==='title'?90:key==='tagline'?260:key==='audience'?140:key==='goal'?300:key==='firstStep'?120:220);if(key==='notes')$('#studioNotesCount').textContent=`${e.target.value.length} / 12000`;if(key!=='notes')updateStudioPreview();scheduleStudioPersist();if(key==='title')renderStudioProjectPicker();renderStudioReadiness();}));$('#studioPreview').addEventListener('click',e=>{if(e.target.closest('#previewAction')){studioInteractions++;$('#previewFeedback').textContent=`Interaction ${studioInteractions}: “${studioProject.firstStep||'Explore the idea'}” has been tested. What should happen next?`;$('#previewCounter').textContent=`INTERACTIONS ${String(studioInteractions).padStart(2,'0')}`;}});$('#previewReset').addEventListener('click',()=>{studioInteractions=0;updateStudioPreview();});$('#studioSnapshot').addEventListener('click',saveStudioSnapshot);$('#studioCollision').addEventListener('click',runStudioCollision);$('#studioSaveConcept').addEventListener('click',saveStudioConcept);$('#studioSnapshotAlt').addEventListener('click',saveStudioSnapshot);$('#studioExport').addEventListener('click',exportStudio);$('#studioExportLibrary').addEventListener('click',exportStudioLibrary);$('#studioBranch').addEventListener('click',branchStudioProject);$('#studioImport').addEventListener('click',()=>$('#studioImportInput').click());$('#studioImportInput').addEventListener('change',e=>{importStudioProject(e.target.files[0]);e.target.value='';});$('#studioDeleteProject').addEventListener('click',deleteStudioProject);$('#studioProjectPicker').addEventListener('change',e=>switchStudioProjectById(e.target.value));$('#studioNewPressure').addEventListener('click',()=>{pressureIndex=(pressureIndex+1)%PRESSURE_TESTS.length;renderStudioPressure();});$('#studioAddTask').addEventListener('click',()=>{if(studioProject.tasks.length>=80){toast('This project has reached the 80-task limit.');return;}openTaskEditor();});$('#productionBoard').addEventListener('click',async e=>{if(studioActionBusy)return;const jump=e.target.closest('[data-task-map]');const edit=e.target.closest('[data-task-edit]');const move=e.target.closest('[data-task-move]');const del=e.target.closest('[data-task-delete]');if(jump){const linked=studioProject.canvasNodes.filter(n=>(n.taskIds||[]).includes(jump.dataset.taskMap));if(!linked.length){toast('No Project Map elements are linked to this task yet.');return;}await focusMapNode(linked[0].id);if(linked.length>1)toast(`${linked.length} linked elements found. Showing the first; use map search to find the others.`);return;}if(edit){openTaskEditor(edit.dataset.taskEdit);return;}if(move){const t=studioProject.tasks.find(x=>x.id===move.dataset.taskMove);if(t){const order=['todo','doing','done'],i=order.indexOf(t.status),next=order[Math.max(0,Math.min(2,i+(move.dataset.direction==='next'?1:-1)))];if(next===t.status)return;recordWorkflowUndo('Move production task');t.status=next;await persistStudio();renderStudioBoard();renderStudioReadiness();}}if(del){const removedId=del.dataset.taskDelete;recordWorkflowUndo('Delete production task');studioProject.tasks=studioProject.tasks.filter(t=>t.id!==removedId);studioProject.canvasNodes.forEach(n=>n.taskIds=(n.taskIds||[]).filter(id=>id!==removedId));await persistStudio();renderStudioBoard();renderProjectCanvas();renderStudioReadiness();}});$('#studioVersionList').addEventListener('click',e=>{const b=e.target.closest('[data-restore-version]');if(b&&confirm('Restore this snapshot? Your current unsnapshotted state will be replaced.'))restoreStudioVersion(b.dataset.restoreVersion);});$('#historyCompareRun').addEventListener('click',()=>{const a=studioProject.snapshots.find(v=>v.id===$('#historyCompareA').value);const bv=$('#historyCompareB').value;const b=bv==='__current__'?{data:studioSnapshotData()}:bv.startsWith('project:')?{data:studioLibrary.find(p=>p.id===bv.slice(8))||{}}:studioProject.snapshots.find(v=>v.id===bv);if(!a||!b){$('#historyCompareResult').textContent='Save a snapshot and choose a valid comparison target first.';return;}const diff=compareProjectSnapshots(a,b);renderHistoryComparison(diff);});$('#studioPromptStack').addEventListener('click',e=>{const b=e.target.closest('[data-insert-prompt]');if(!b)return;const q=STUDIO_PROMPTS[Number(b.dataset.insertPrompt)];appendStudioNotes(q+'\n');switchStudioTab('notes');});$('#studioMethodGrid').addEventListener('click',e=>{const b=e.target.closest('[data-studio-method]');if(b)generateStudioMethod(b.dataset.studioMethod);});$$('[data-studio-tab]').forEach(b=>b.addEventListener('click',()=>switchStudioTab(b.dataset.studioTab)));$('.studio-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const tabs=$$('[data-studio-tab]'),i=tabs.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;e.preventDefault();switchStudioTab(tabs[next].dataset.studioTab);tabs[next].focus();});}

function renderWindowList(){
  const root=$('#windowListItems');if(!root)return;
  const open=OS_APPS.filter(app=>windowManagerState.windows[app.id]?.open);
  root.replaceChildren();
  if(!open.length){const empty=document.createElement('p');empty.className='window-list-empty';empty.textContent='No application windows are open.';root.append(empty);return;}
  for(const app of open){const button=document.createElement('button');button.type='button';button.className='window-list-item';button.dataset.windowJump=app.id;button.textContent=`${app.icon}  ${app.name}`;root.append(button);}
}
function appendTerminalLine(text,kind='output'){
  const output=$('#terminalOutput');if(!output)return;
  const line=document.createElement('p');line.className=`terminal-line terminal-${kind}`;line.textContent=String(text);output.append(line);
  while(output.children.length>120)output.firstElementChild?.remove();
  output.scrollTop=output.scrollHeight;
}
function runTerminalCommand(raw){
  const text=String(raw||'').trim();if(!text)return;
  appendTerminalLine(`HYPNOGRAFT@local:~$ ${text}`,'command');
  const [command,...args]=text.split(/\s+/);const arg=args.join(' ').slice(0,80);
  const appNames=OS_APPS.map(app=>`${app.id} - ${app.name}`).join('\n');
  switch(command.toLowerCase()){
    case 'help': appendTerminalLine('Allowed commands: help, clear, date, time, version, whoami, pwd, ls, apps, sysinfo, uname, open <app-id>, theme unified.');break;
    case 'clear': $('#terminalOutput').replaceChildren();break;
    case 'date': appendTerminalLine(new Date().toLocaleDateString(undefined,{dateStyle:'full'}));break;
    case 'time': appendTerminalLine(new Date().toLocaleTimeString());break;
    case 'version': appendTerminalLine(`CURIOID host release ${readCurioidHostRelease()||'not available'} · HYPNOGRAFT browser shell`);break;
    case 'whoami': appendTerminalLine('local-workspace (browser sandbox; no host account identity is exposed)');break;
    case 'pwd': appendTerminalLine('~/CURIOID/HYPNOGRAFT (virtual workspace path)');break;
    case 'ls': appendTerminalLine('apps/  projects/  archive/  system/  (virtual workspace entries; no host filesystem listing)');break;
    case 'apps': appendTerminalLine(appNames);break;
    case 'sysinfo': {
      let storageStatus='restricted';
      try { storageStatus=window.localStorage ? 'available' : 'restricted'; } catch (_) { storageStatus='restricted'; }
      let platform='browser platform hidden';
      try { platform=navigator.userAgentData?.platform||navigator.platform||platform; } catch (_) {}
      appendTerminalLine(`HYPNOGRAFT browser desktop · ${platform} · storage ${storageStatus} · native host shell: not connected`);
      break;
    }
    case 'uname': appendTerminalLine('HYPNOGRAFT-web 1.0 browser-sandbox');break;
    case 'open': if(getOSApp(arg)){appendTerminalLine(`Opening ${arg}…`);void launchOSApp(arg);}else appendTerminalLine('Usage: open <app-id>. Run apps to list valid IDs.','error');break;
    case 'theme': if(!arg||arg==='unified')appendTerminalLine('HYPNOGRAFT uses one unified desktop. Windows, macOS and Linux app formats are routed through the appropriate native or compatibility runtime.');else appendTerminalLine('Separate desktop themes are not available. HYPNOGRAFT combines the workflows into one unified desktop.','error');break;
    default: appendTerminalLine(`Command not available: ${command}. This is a safe browser workspace, not a host shell. Use help or the native Linux build for real system commands.`,'error');
  }
}
function bindTerminal(){
  $('#terminalForm')?.addEventListener('submit',event=>{event.preventDefault();const input=$('#terminalCommandInput');const value=input.value;input.value='';runTerminalCommand(value);input.focus();});
  $('#terminalClear')?.addEventListener('click',()=>{$('#terminalOutput')?.replaceChildren();$('#terminalCommandInput')?.focus();});
}
function toggleWindowList(){
  const panel=$('#windowListMenu');if(!panel)return;
  renderWindowList();panel.hidden=!panel.hidden;
}
function handlePlatformAction(action){
  if(action==='apps')openStartMenu();
  else if(action==='new')void launchOSApp('studio');
  else if(action==='windows')toggleWindowList();
  else if(action==='help')$('#helpButton')?.click();
}
function renderStartApps(query=''){
  const apps=searchOSApps(query);$('#startResultCount').textContent=`${apps.length} APP${apps.length===1?'':'S'}`;
  const root=$('#startAppGrid'),fragment=document.createDocumentFragment();
  if(apps.length){
    for(const app of apps){
      const button=document.createElement('button');button.type='button';button.className='start-app';button.dataset.osApp=app.id;
      const icon=document.createElement('span');icon.className='start-app-icon';icon.textContent=app.icon;
      const body=document.createElement('span');const title=document.createElement('b');title.textContent=app.name;
      const description=document.createElement('small');description.textContent=app.description;body.append(title,description);button.append(icon,body);fragment.append(button);
    }
  }else{
    const empty=document.createElement('p');empty.className='start-empty';empty.textContent='No applications match that search.';fragment.append(empty);
  }
  root.replaceChildren(fragment);
}

function openStartMenu(){renderStartApps($('#startSearch').value);$('#startMenu').hidden=false;$('#startButton').setAttribute('aria-expanded','true');$('#startSearch').focus();}
function closeStartMenu({restoreFocus=true}={}){$('#startMenu').hidden=true;$('#startButton').setAttribute('aria-expanded','false');if(restoreFocus)$('#startButton').focus();}
const APP_VIEWS={home:['home'],forge:['forge'],studio:['studio','career'],explore:['explore'],archive:['archive'],files:['files'],system:['system'],terminal:['terminal']};
function applyShellPreferences(){
  const shell=$('#appShell');
  shell.dataset.shellMode='unified';
  const startLabel=$('#startButtonLabel');if(startLabel)startLabel.textContent='APPS';
  const menu=$('#platformMenubar');if(menu)menu.setAttribute('aria-hidden','false');
  const termButton=$('#taskbarApps [data-os-app="terminal"]');if(termButton)termButton.hidden=false;
  shell.dataset.compact=shellPreferences.compact?'true':'false';
  shell.dataset.highContrast=shellPreferences.highContrast?'true':'false';
  shell.dataset.reduceMotion=shellPreferences.reduceMotion?'true':'false';
  shell.style.zoom=String(shellPreferences.fontScale);
}
function saveShellPreferences(){
  if(!writeShellPreferences(localStorage,shellPreferences,loadedStorageEpoch)){toast('Interface preferences could not be saved. Local data may have been reset in another tab; reload before continuing. Project data is unaffected.');return false;}
  applyShellPreferences();renderSettingsDiagnostics();return true;
}
function renderSettingsDiagnostics(){
  const root=$('#settingsStorageSummary');if(!root)return;
  const report=inspectStorageHealth(localStorage,LOCAL_STORAGE_BUDGET_BYTES);
  if(!report.available){root.textContent='Browser storage could not be inspected.';return;}
  const kb=(report.usedBytes/1024).toFixed(1),budget=(report.budgetBytes/1024).toFixed(0);
  const archiveBytes=report.records.find(item=>item.key===STORE)?.bytes||0;
  const studioBytes=report.records.find(item=>item.key===STUDIO_STORE)?.bytes||0;
  const meter=document.createElement('div');meter.className='settings-storage-meter';
  const meterCopy=document.createElement('div');const total=document.createElement('strong');total.textContent=`${kb} KB`;
  const description=document.createElement('small');description.textContent=`estimated local storage · ${report.percent}% of conservative ${budget} KB budget`;meterCopy.append(total,description);
  const track=document.createElement('div');track.className='settings-storage-track';const fill=document.createElement('span');
  const percent=Number.isFinite(report.percent)?Math.max(0,Math.min(100,report.percent)):0;fill.style.width=`${percent}%`;track.append(fill);meter.append(meterCopy,track);
  const grid=document.createElement('div');grid.className='settings-storage-grid';
  for(const [labelText,value] of [['Archive',`${(archiveBytes/1024).toFixed(1)} KB`],['Studio',`${(studioBytes/1024).toFixed(1)} KB`],['Creations',`${archive.length} / ${MAX_ITEMS}`],['Projects',`${studioLibrary.length} / 8`]]){
    const item=document.createElement('span');item.append(document.createTextNode(`${labelText} `));const strong=document.createElement('b');strong.textContent=value;item.append(strong);grid.append(item);
  }
  const note=document.createElement('p');note.className='settings-storage-note';note.textContent='This is a conservative estimate, not the browser’s actual quota. Data remains on this device. Export backups before clearing site data or changing browsers.';
  root.replaceChildren(meter,grid,note);
}

function initializeWindowHost(){
  const host=$('#mainContent');
  applyShellPreferences();
  for(const app of OS_APPS){
    const viewNodes=(APP_VIEWS[app.id]||[]).map(name=>document.getElementById(`view-${name}`)).filter(Boolean);
    if(!viewNodes.length)continue;
    const win=document.createElement('section');
    win.className='app-window';win.dataset.windowApp=app.id;win.setAttribute('aria-label',`${app.name} application window`);win.hidden=true;
    const header=document.createElement('header');header.className='app-window-titlebar';header.tabIndex=0;header.setAttribute('aria-label',`${app.name} window title bar. Drag to move. Use Alt Shift and arrow keys to move; Ctrl Alt and arrow keys to resize.`);
    const identity=document.createElement('div');identity.className='app-window-identity';
    const glyph=document.createElement('span');glyph.className='app-window-glyph';glyph.textContent=app.icon;
    const identityCopy=document.createElement('div');const appName=document.createElement('strong');appName.textContent=app.name;
    const category=document.createElement('small');category.textContent=`${app.category.toUpperCase()} · CURIOID`;identityCopy.append(appName,category);identity.append(glyph,identityCopy);
    const controls=document.createElement('div');controls.className='app-window-controls';controls.setAttribute('aria-label','Window controls');
    for(const [action,symbol,label,title] of [['minimize','−',`Minimize ${app.name} window`,'Minimize'],['maximize','□',`Maximize ${app.name} window`,'Maximize'],['close','×',`Close ${app.name} window`,'Close']]){
      const button=document.createElement('button');button.type='button';button.dataset.windowAction=action;button.setAttribute('aria-label',label);button.title=title;
      if(action==='maximize')button.setAttribute('aria-pressed','false');button.textContent=symbol;controls.append(button);
    }
    header.append(identity,controls);
    const content=document.createElement('section');content.className='app-window-content';content.tabIndex=-1;content.setAttribute('role','region');content.setAttribute('aria-label',`${app.name} workspace content`);
    for(const node of viewNodes)content.appendChild(node);
    win.append(header,content);host.appendChild(win);windowElements.set(app.id,win);
    const index=OS_APPS.findIndex(x=>x.id===app.id);
    const width=Math.min(980,Math.max(420,host.clientWidth-64));
    const height=Math.min(700,Math.max(320,host.clientHeight-64));
    const saved=shellPreferences.windows[app.id];
    win.style.left=`${saved?Math.min(saved.x,Math.max(0,host.clientWidth-100)):Math.max(0,28+(index%3)*26)}px`;
    win.style.top=`${saved?Math.min(saved.y,Math.max(0,host.clientHeight-60)):Math.max(0,24+(index%3)*22)}px`;
    win.style.width=`${Math.min(saved?.width||width,Math.max(320,host.clientWidth-12))}px`;
    win.style.height=`${Math.min(saved?.height||height,Math.max(260,host.clientHeight-12))}px`;
    if(saved?.maximized) win.dataset.startMaximized='true';
  }
  for(const [id,win] of windowElements){if(win.dataset.startMaximized==='true'){windowManagerState=reduceWindowManagerState(windowManagerState,{type:'open',appId:id});windowManagerState=reduceWindowManagerState(windowManagerState,{type:'toggle-maximize',appId:id});delete win.dataset.startMaximized;}}
  const active=windowElements.get('home');
  active?.classList.add('is-active');
}
function syncWindowManager(){
  const visible=getVisibleWindowIds(windowManagerState);
  for(const app of OS_APPS){
    const win=windowElements.get(app.id);if(!win)continue;
    const state=windowManagerState.windows[app.id];
    const shown=isManagedWindowVisible(windowManagerState,app.id);
    win.hidden=!shown;
    win.classList.toggle('is-active',windowManagerState.activeId===app.id&&shown);
    win.classList.toggle('is-maximized',Boolean(state?.maximized));
    win.style.zIndex=String(state?.z||1);
    const maxButton=win.querySelector('[data-window-action="maximize"]');
    if(maxButton){maxButton.setAttribute('aria-pressed',String(Boolean(state?.maximized)));maxButton.setAttribute('aria-label',state?.maximized?`Restore ${app.name} window`:`Maximize ${app.name} window`);maxButton.title=state?.maximized?'Restore':'Maximize';}
    $$('[data-os-app]').filter(b=>b.dataset.osApp===app.id).forEach(b=>{b.classList.toggle('is-current',windowManagerState.activeId===app.id&&shown);b.classList.toggle('is-running',Boolean(state?.open));});
  }
  $('#mainContent').classList.toggle('is-empty',visible.length===0);
  $('#desktopEmpty').hidden=visible.length>0;
  const activeApp=getOSApp(windowManagerState.activeId);
  $('#taskbarMessage').textContent=activeApp?`${activeApp.name.toUpperCase()} · ${visible.length>1?`${visible.length} WINDOWS OPEN`:'ACTIVE'}`:'DESKTOP · NO OPEN WINDOWS';
  renderWindowList();
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===(activeApp?.id==='studio'?'studio':activeApp?.id)));
}
function focusManagedWindow(appId,{focusContent=false}={}){
  if(!windowElements.has(appId))return;
  windowManagerState=reduceWindowManagerState(windowManagerState,{type:'focus',appId});
  syncWindowManager();
  if(focusContent)windowElements.get(appId)?.querySelector('.app-window-content')?.focus({preventScroll:true});
}
function changeManagedWindow(type,appId=windowManagerState.activeId){
  if(!appId)return;
  windowManagerState=reduceWindowManagerState(windowManagerState,{type,appId});syncWindowManager();
  saveShellLayout();
  if(type==='restore'||type==='open'||type==='focus')windowElements.get(appId)?.querySelector('.app-window-content')?.focus({preventScroll:true});
  else if(type==='minimize')($(`[data-os-app="${appId}"]`,$('#taskbarApps'))||$('#startButton')).focus();
  else if(type==='close')$('#startButton').focus();
}
async function closeManagedWindow(appId=windowManagerState.activeId){
  if(!appId)return;
  if(appId==='studio'&&$('#view-career')?.classList.contains('active')){
    const saved=await flushCareerBeforeTransition();
    if(!saved){toast('Window kept open: the Professional Practice draft could not be saved. Export it before closing.');return;}
  }
  if(appId==='studio'&&studioDirty){const saved=await flushStudioPersist();if(!saved||studioDirty){toast('Window kept open: the Studio project has unsaved or conflicting changes. Export it before closing.');return;}}
  windowManagerState=reduceWindowManagerState(windowManagerState,{type:'close',appId});syncWindowManager();saveShellLayout();
  if(windowManagerState.activeId)windowElements.get(windowManagerState.activeId)?.querySelector('.app-window-content')?.focus({preventScroll:true});else $('#startButton').focus();
}
async function launchOSApp(id){
  const app=getOSApp(id);if(!app)return;closeStartMenu({restoreFocus:false});
  if(windowManagerState.windows[id]?.open)focusManagedWindow(id,{focusContent:true});
  else if(id==='studio')await openStudio();else await navigate(id);
  if(windowManagerState.windows[id]?.open)focusManagedWindow(id,{focusContent:false});
  if(id==='files')renderFiles();
  $('#taskbarMessage').textContent=`${app.name.toUpperCase()} · ACTIVE`;
}
function bindWindowInteractions(){
  const host=$('#mainContent');
  host.addEventListener('click',e=>{const control=e.target.closest('[data-window-action]');if(!control)return;const win=control.closest('[data-window-app]');if(!win)return;const id=win.dataset.windowApp;const action=control.dataset.windowAction;if(action==='close')void closeManagedWindow(id);else changeManagedWindow(action==='maximize'?'toggle-maximize':action,id);});
  host.addEventListener('focusin',e=>{const win=e.target.closest('[data-window-app]');if(win&&windowManagerState.activeId!==win.dataset.windowApp)focusManagedWindow(win.dataset.windowApp);});
  host.addEventListener('pointerdown',e=>{const win=e.target.closest('[data-window-app]');if(win)focusManagedWindow(win.dataset.windowApp);const titlebar=e.target.closest('.app-window-titlebar');if(!titlebar||e.target.closest('button'))return;const appWindow=titlebar.closest('[data-window-app]');if(!appWindow||windowManagerState.windows[appWindow.dataset.windowApp]?.maximized||matchMedia('(max-width: 720px)').matches)return;const rect=appWindow.getBoundingClientRect(),bounds=host.getBoundingClientRect();windowDragState={id:appWindow.dataset.windowApp,pointerId:e.pointerId,offsetX:e.clientX-rect.left,offsetY:e.clientY-rect.top,hostLeft:bounds.left,hostTop:bounds.top};titlebar.setPointerCapture?.(e.pointerId);e.preventDefault();});
  document.addEventListener('pointermove',e=>{if(!windowDragState||e.pointerId!==windowDragState.pointerId)return;const win=windowElements.get(windowDragState.id);if(!win)return;const hostRect=host.getBoundingClientRect(),maxX=Math.max(0,hostRect.width-90),maxY=Math.max(0,hostRect.height-44);const left=Math.max(0,Math.min(maxX,e.clientX-windowDragState.hostLeft-windowDragState.offsetX));const top=Math.max(0,Math.min(maxY,e.clientY-windowDragState.hostTop-windowDragState.offsetY));win.style.left=`${left}px`;win.style.top=`${top}px`;});
  document.addEventListener('pointerup',e=>{if(windowDragState&&e.pointerId===windowDragState.pointerId)windowDragState=null;if(e.target?.closest?.('.app-window'))saveShellLayout();});document.addEventListener('pointercancel',e=>{if(windowDragState&&e.pointerId===windowDragState.pointerId)windowDragState=null;});
  host.addEventListener('keydown',e=>{const titlebar=e.target.closest('.app-window-titlebar');if(!titlebar||!e.altKey||!e.key.startsWith('Arrow')||(!e.ctrlKey&&!e.shiftKey))return;const win=titlebar.closest('[data-window-app]');if(!win||windowManagerState.windows[win.dataset.windowApp]?.maximized)return;e.preventDefault();const step=e.shiftKey?40:20;let left=parseFloat(win.style.left)||0,top=parseFloat(win.style.top)||0,width=win.offsetWidth,height=win.offsetHeight;if(e.ctrlKey){if(e.key==='ArrowLeft')width-=step;if(e.key==='ArrowRight')width+=step;if(e.key==='ArrowUp')height-=step;if(e.key==='ArrowDown')height+=step;win.style.width=`${Math.max(360,Math.min($('#mainContent').clientWidth,width))}px`;win.style.height=`${Math.max(280,Math.min($('#mainContent').clientHeight,height))}px`;}else{if(e.key==='ArrowLeft')left-=step;if(e.key==='ArrowRight')left+=step;if(e.key==='ArrowUp')top-=step;if(e.key==='ArrowDown')top+=step;win.style.left=`${Math.max(0,Math.min($('#mainContent').clientWidth-80,left))}px`;win.style.top=`${Math.max(0,Math.min($('#mainContent').clientHeight-44,top))}px`;}});
}
function saveShellLayout(immediate=false){
  const expectedEpoch=loadedStorageEpoch;
  const windows={};
  for(const [id,win] of windowElements){
    const state=windowManagerState.windows[id];
    if(!win.isConnected) continue;
    windows[id]={x:Math.round(parseFloat(win.style.left)||0),y:Math.round(parseFloat(win.style.top)||0),width:Math.round(parseFloat(win.style.width)||win.offsetWidth||420),height:Math.round(parseFloat(win.style.height)||win.offsetHeight||320),maximized:Boolean(state?.maximized)};
  }
  shellPreferences={...shellPreferences,windows};
  if(shellPreferenceSaveTimer)clearTimeout(shellPreferenceSaveTimer);
  if(immediate){if(!writeShellPreferences(localStorage,shellPreferences,expectedEpoch))toast('Desktop layout was not saved because local data changed. Reload before continuing.');return;}
  shellPreferenceSaveTimer=setTimeout(()=>{shellPreferenceSaveTimer=null;if(!writeShellPreferences(localStorage,shellPreferences,expectedEpoch))toast('Desktop layout could not be saved because local data changed. Project data is unaffected.');},180);
}
function resetShellLayout(){shellPreferences={...shellPreferences,windows:{}};const saved=writeShellPreferences(localStorage,shellPreferences,loadedStorageEpoch);for(const [index,[id,win]] of [...windowElements.entries()].entries()){win.style.left=`${28+(index%3)*26}px`;win.style.top=`${24+(index%3)*22}px`;win.style.width=`min(920px, calc(100% - 24px))`;win.style.height='min(660px, calc(100% - 24px))';if(windowManagerState.windows[id]?.maximized)windowManagerState=reduceWindowManagerState(windowManagerState,{type:'toggle-maximize',appId:id});}syncWindowManager();toast(saved?'Default desktop arrangement restored.':'Default arrangement applied for this session; saving was blocked because local data changed.');}
function notify(title,detail=''){
  notificationItems.unshift({id:`n-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,title:String(title).slice(0,100),detail:String(detail).slice(0,220),time:new Date().toISOString(),read:false});
  notificationItems=notificationItems.slice(0,20);renderNotifications();
}
function renderNotifications(){
  const list=$('#notificationList');if(!list)return;
  const unread=notificationItems.filter(item=>!item.read).length;
  $('#notificationCount').textContent=unread?String(unread):'';$('#notificationCount').hidden=!unread;
  if(!notificationItems.length){const empty=document.createElement('p');empty.className='notification-empty';empty.textContent='Nothing new. Important local events will appear here.';list.replaceChildren(empty);return;}
  const fragment=document.createDocumentFragment();
  const actions=document.createElement('div');actions.className='notification-actions';
  const readAll=document.createElement('button');readAll.type='button';readAll.dataset.notificationAction='read-all';readAll.textContent='MARK ALL READ';
  const clear=document.createElement('button');clear.type='button';clear.dataset.notificationAction='clear';clear.textContent='CLEAR ALL';actions.append(readAll,clear);fragment.append(actions);
  for(const item of notificationItems){
    const article=document.createElement('article');article.className=`notification-item${item.read?' is-read':''}`;
    const title=document.createElement('strong');title.textContent=item.title;
    const detail=document.createElement('small');detail.textContent=item.detail;
    const time=document.createElement('time');const parsed=new Date(item.time);time.textContent=Number.isFinite(parsed.getTime())?parsed.toLocaleTimeString():'';
    const button=document.createElement('button');button.type='button';button.dataset.notificationRead=item.id;button.textContent=item.read?'READ':'MARK READ';
    article.append(title,detail,time,button);fragment.append(article);
  }
  list.replaceChildren(fragment);
}

function openFilesProject(id){
  const project=studioLibrary.find(item=>item.id===id);if(!project)return;
  const activate=async()=>{if(studioProject?.id!==id){const switched=await switchStudioProjectById(id);if(!switched)return;}await launchOSApp('studio');};
  void activate();
}
function renderDesktopSurface(){
  const shortcuts=$('#desktopShortcutGrid');
  if(shortcuts){
    const fragment=document.createDocumentFragment();
    for(const app of OS_APPS.filter(item=>item.id!=='home')){
      const button=document.createElement('button');button.type='button';button.className='desktop-shortcut';button.dataset.desktopApp=app.id;
      const icon=document.createElement('span');icon.textContent=app.icon;const title=document.createElement('b');title.textContent=app.name;
      button.append(icon,title);fragment.append(button);
    }
    shortcuts.replaceChildren(fragment);
  }
  const recent=$('#desktopRecentProjects');
  if(recent){
    const fragment=document.createDocumentFragment();
    for(const project of studioLibrary.slice(0,4)){
      const button=document.createElement('button');button.type='button';button.className='desktop-recent-item';button.dataset.desktopProject=project.id;
      const title=document.createElement('strong');title.textContent=project.title||'Untitled project';
      const meta=document.createElement('small');meta.textContent=`${(project.tasks||[]).length} TASKS · ${(project.canvasNodes||[]).length} MAP ITEMS`;
      button.append(title,meta);fragment.append(button);
    }
    if(!studioLibrary.length){const empty=document.createElement('p');empty.textContent='No recent Studio projects yet.';fragment.append(empty);}
    recent.replaceChildren(fragment);
  }
}

function renderFiles(){
  const root=$('#filesContent');if(!root)return;
  const query=($('#filesSearch')?.value||'').trim().toLowerCase();
  const projects=studioLibrary.filter(project=>`${project.title} ${project.tagline} ${project.audience}`.toLowerCase().includes(query));
  const creations=archive.filter(item=>`${item.title} ${item.description} ${item.category}`.toLowerCase().includes(query));
  const fragment=document.createDocumentFragment();
  const makeSection=(eyebrowText,titleText,countText,action,label)=>{
    const section=document.createElement('section');section.className='files-section';
    const heading=document.createElement('div');heading.className='files-section-head';
    const copy=document.createElement('div');const eyebrow=document.createElement('span');eyebrow.className='eyebrow';eyebrow.textContent=eyebrowText;
    const title=document.createElement('h2');title.append(document.createTextNode(`${titleText} `));const count=document.createElement('small');count.textContent=countText;title.append(count);copy.append(eyebrow,title);
    const button=document.createElement('button');button.type='button';button.className='outline-button';button.dataset.filesAction=action;button.textContent=label;heading.append(copy,button);section.append(heading);return section;
  };
  const projectSection=makeSection('PROJECT WORKSPACES','STUDIO PROJECTS',`${studioLibrary.length} / 8`,'backup','BACK UP WORKSPACE ↓');
  if(projects.length){
    for(const project of projects){
      const row=document.createElement('article');row.className='file-row';const icon=document.createElement('span');icon.className='file-icon';icon.textContent='▦';
      const body=document.createElement('div');const title=document.createElement('strong');title.textContent=project.title||'Untitled project';
      const detail=document.createElement('small');detail.textContent=`${(CATEGORIES[project.creation?.category]?.label||project.creation?.category||'project').toUpperCase()} · ${(project.tasks||[]).length} TASKS · ${(project.canvasNodes||[]).length} MAP ELEMENTS`;body.append(title,detail);
      const open=document.createElement('button');open.type='button';open.className='action-secondary';open.dataset.fileProject=project.id;open.textContent='OPEN PROJECT ↗';row.append(icon,body,open);projectSection.append(row);
    }
  }else{const empty=document.createElement('p');empty.className='files-empty';empty.textContent='No matching Studio projects. Create one in Studio to see it here.';projectSection.append(empty);}
  fragment.append(projectSection);
  const archiveSection=makeSection('SAVED CREATIONS','ARCHIVE',`${archive.length} / 300`,'archive','OPEN ARCHIVE ↗');
  const visibleCreations=creations.slice(0,40);
  if(visibleCreations.length){
    for(const item of visibleCreations){
      const row=document.createElement('article');row.className='file-row';const icon=document.createElement('span');icon.className='file-icon file-art';icon.textContent='✳';
      const body=document.createElement('div');const title=document.createElement('strong');title.textContent=item.title;
      const detail=document.createElement('small');detail.textContent=`${(CATEGORIES[item.category]?.label||item.category||'CONCEPT').toUpperCase()} · SEED ${String(item.seed)}`;body.append(title,detail);
      const inspectButton=document.createElement('button');inspectButton.type='button';inspectButton.className='action-secondary';inspectButton.dataset.fileCreation=item.id;inspectButton.textContent='INSPECT ↗';row.append(icon,body,inspectButton);archiveSection.append(row);
    }
  }else{const empty=document.createElement('p');empty.className='files-empty';empty.textContent='No matching archived creations.';archiveSection.append(empty);}
  fragment.append(archiveSection);
  const footnote=document.createElement('p');footnote.className='files-footnote';footnote.textContent='Files is a browser-local index of HYPNOGRAFT records, not a view of your computer’s folders. Binary file management arrives with the later Asset Studio milestone.';fragment.append(footnote);
  root.replaceChildren(fragment);
}


function renderOsHub(){
  const grid=$('#osHubGrid');if(!grid)return;
  const systems=curioidHostInspection?.systems||OS_REGISTRY.map(item=>({...item,status:item.local?'local':'directory-link'}));
  const fragment=document.createDocumentFragment();
  for(const os of systems){
    const state=os.status==='local'?'ACTIVE HERE':os.status==='active'?'ACTIVE IN HOST':os.status==='catalogued'?'IN CATALOGUE':os.status==='not-found'?'NOT IN THIS BUILD':'OPEN CURIOID';
    const card=document.createElement('article');card.className=`os-hub-card${os.local?' is-active':''}`;
    const top=document.createElement('div');top.className='os-hub-card-top';const name=document.createElement('strong');name.textContent=String(os.name??'Unknown OS');
    const status=document.createElement('span');status.textContent=state;top.append(name,status);
    const kind=document.createElement('b');kind.textContent=`${os.kind==='experience'?'CURIOID EXPERIENCE':os.kind==='environment'?'HOSTED ENVIRONMENT':'SPECIALIST OS'} · ${String(os.role??'')}`;
    const domain=document.createElement('p');domain.textContent=String(os.domain??'');card.append(top,kind,domain);
    if(!os.local){
      if(os.status==='not-found'){const unavailable=document.createElement('span');unavailable.className='os-hub-unavailable';unavailable.textContent='NOT AVAILABLE IN THIS HOST BUILD';card.append(unavailable);}
      else{const launch=document.createElement('a');launch.className='os-hub-launch';launch.dataset.osLaunch=String(os.id??'');launch.href=`${CURIOID_HOST_URL}#curioid=${encodeURIComponent(String(os.id??''))}`;launch.target='_blank';launch.rel='noopener noreferrer';launch.textContent='OPEN ↗';card.append(launch);}
    }
    fragment.append(card);
  }
  grid.replaceChildren(fragment);
  const status=$('#osHubStatus');
  if(!curioidHostInspection?.available)status.textContent='STANDALONE MODE · CURIOID CONNECT IS NOT LOADED IN THIS PAGE. OS LINKS USE CURIOID’S VERIFIED #curioid=PROJECT-ID ROUTE. NO CROSS-ORIGIN MESSAGE BUS IS CREATED.';
  else if(!curioidHostInspection.compatible)status.textContent=`CURIOID HOST DETECTED BUT INCOMPATIBLE · KERNEL ${String(curioidHostInspection.kernelVersion||'UNKNOWN')} · CONNECT ${String(curioidHostInspection.connectVersion||'UNKNOWN')} · REQUIRED KERNEL 1.13.0 / CONNECT 1.0.0 / APP SDK 1.0.0.`;
  else status.textContent=`CONNECTED TO CURIOID · KERNEL ${String(curioidHostInspection.kernelVersion||'UNKNOWN')} · CONNECT ${String(curioidHostInspection.connectVersion||'UNKNOWN')} · APP SDK ${String(curioidHostInspection.sdkVersion||'UNKNOWN')} · EXCHANGE ${String(curioidHostInspection.exchangeVersion||'UNAVAILABLE')} ${curioidExchangePermission.granted?'PERMISSION GRANTED':curioidExchangePermission.available?'PERMISSION NOT GRANTED':'UNAVAILABLE'}`;
  const label=$('#osHubProjectLabel');if(label)label.textContent=studioProject?`Ready to share: ${studioProject.title||'Untitled project'}`:'No active Studio project.';
  const share=$('#osHubShareProject');if(share)share.disabled=curioidAdapterBusy||!curioidIntegration?.connected||!studioProject;
  const messages=$('#osHubMessages');if(messages){
    const message=document.createElement('p');
    if(!curioidHostInspection?.available)message.textContent='HYPNOGRAFT is running independently. Open a CURIOID system from the directory above. The native adapter becomes available when HYPNOGRAFT is mounted inside CURIOID as a trusted same-origin first-party OS. The standalone build does not create a duplicate Kernel, Connect runtime or message bus.';
    else if(!curioidIntegration?.connected)message.textContent='The CURIOID host was found, but the required Connect / App SDK contract is not compatible or HYPNOGRAFT could not register safely. No fallback bridge was started.';
    else if(!curioidExchangePermission.granted)message.textContent='To enable project handoff: open any CURIOID OS → CURIOID Exchange → Kernel Bridge → choose HYPNOGRAFT → Grant access. The grant belongs to CURIOID and can be revoked there.';
    else{message.append(document.createTextNode('Native Kernel adapter: ACTIVE · HYPNOGRAFT project exchange is available. Other OS artifacts enter as metadata-only Asset Library references. ' + (curioidIntegration.assetLibraryAvailable?'Asset Library available. ':'Asset Library unavailable; reference imports will fail safely. ') + 'Project copies never overwrite an existing Studio project.'));}
    messages.replaceChildren(message);
  }
  const references=$('#osHubReferences');if(references){
    const imported=studioLibrary.filter(project=>project.sourceReference).map(project=>({title:project.title,kind:'IMPORTED PROJECT COPY',source:'HYPNOGRAFT',type:project.sourceReference.artifactType,id:project.sourceReference.artifactId,detail:'A new local Studio project with parent-project lineage.'}));
    const external=curioidReferences.map(record=>({title:record.title,kind:'EXTERNAL REFERENCE',source:OS_REGISTRY.find(os=>os.id===record.data?.sourceExperienceId)?.name||record.data?.sourceExperienceId||'UNKNOWN SOURCE',type:record.data?.artifactType||record.kind,id:record.data?.artifactId||record.id,detail:'Metadata only. Original content remains in its source operating system.'}));
    const rows=[...imported,...external],referenceFragment=document.createDocumentFragment();
    let emptyMessage='';
    if(!curioidIntegration?.connected)emptyMessage='Connect HYPNOGRAFT inside CURIOID to browse its Asset Library references. Standalone mode does not create a replacement store.';
    else if(curioidReferencesState==='error')emptyMessage='The shared Asset Library could not be read. Existing data was not treated as empty and no references were removed.';
    else if(!rows.length)emptyMessage='No imported project copies or external references yet. Import a HYPNOGRAFT project through Exchange, or receive a declared artifact from another native OS.';
    if(emptyMessage){const empty=document.createElement('p');empty.className='os-hub-reference-empty';empty.textContent=emptyMessage;referenceFragment.append(empty);}
    else for(const item of rows){
      const article=document.createElement('article');article.className='os-hub-reference';const details=document.createElement('div');
      const title=document.createElement('b');title.textContent=String(item.title||'Untitled reference');
      const meta=document.createElement('small');meta.textContent=`${String(item.kind)} · ${String(item.source)} · ${String(item.type)}`;
      const detail=document.createElement('small');detail.textContent=String(item.detail);details.append(title,meta,detail);
      const id=document.createElement('code');id.textContent=String(item.id??'');article.append(details,id);referenceFragment.append(article);
    }
    references.replaceChildren(referenceFragment);
  }
}


async function refreshCurioidHubStatus(){
  curioidHostInspection=inspectCurioidHost(window);
  if(curioidHostInspection.compatible&&!curioidIntegration?.connected)curioidIntegration=connectHypnograftToCurioid(window,makeHypnograftAdapterCallbacks());
  curioidHostInspection=inspectCurioidHost(window);
  if(curioidIntegration?.connected){try{curioidExchangePermission=await curioidIntegration.permissionStatus();}catch{curioidExchangePermission={available:false,granted:false};}try{curioidReferences=await curioidIntegration.listReferences();curioidReferencesState='ready';}catch{curioidReferencesState='error';}}
  else{curioidReferences=[];curioidReferencesState='unavailable';}
  renderOsHub();
}
function bindCoreApps(){
  curioidHostInspection=inspectCurioidHost(window);
  if(curioidHostInspection.compatible)curioidIntegration=connectHypnograftToCurioid(window,makeHypnograftAdapterCallbacks());
  curioidHostInspection=inspectCurioidHost(window);
  $('#osHubButton').addEventListener('click',()=>{renderOsHub();$('#osHubDialog').showModal();void refreshCurioidHubStatus();});
  $('#osHubClose').addEventListener('click',()=>$('#osHubDialog').close());
  $('#osHubGrid').addEventListener('click',e=>{const link=e.target.closest('[data-os-launch]');if(!link)return;const result=launchCurioidSystem(window,link.dataset.osLaunch);if(result.ok){e.preventDefault();$('#osHubStatus').textContent=`LAUNCHING ${link.dataset.osLaunch.toUpperCase()} THROUGH CURIOID’S NATIVE PROJECT ROUTER.`;}});
  $('#osHubShareProject').addEventListener('click',async()=>{if(!studioProject||!curioidIntegration?.connected)return;if(!confirm(`Send a COPY of the complete Studio project “${studioProject.title||'Untitled project'}” to CURIOID Exchange Universal Space? This includes its notes, tasks, map, assets metadata, career data and creation details. It does not delete or replace the original. The safe handoff limit is 2 MiB.`))return;const button=$('#osHubShareProject');button.disabled=true;$('#osHubStatus').textContent='PREPARING A VERIFIED CURIOID KERNEL ARTIFACT…';try{const receipt=await sendProjectToCurioidExchange(curioidIntegration,studioProject,window,{approved:true});$('#osHubStatus').textContent=`PROJECT COPY DELIVERED TO CURIOID EXCHANGE · ${receipt.folderId.toUpperCase()} · ${Math.ceil(receipt.bytes/1024)} KB · ORIGINAL UNCHANGED.`;notify('CURIOID handoff complete',`${studioProject.title} was copied to Exchange Universal Space.`);}catch(error){$('#osHubStatus').textContent=String(error?.message||error).toUpperCase();}finally{button.disabled=!curioidIntegration?.connected||!studioProject;}});
  $('#filesSearch').addEventListener('input',renderFiles);
  $('#globalProjectContext').addEventListener('change',e=>{if(e.target.value)void switchStudioProjectById(e.target.value);});
  $('#desktopShortcutGrid').addEventListener('click',e=>{const b=e.target.closest('[data-desktop-app]');if(b)void launchOSApp(b.dataset.desktopApp);});
  $('#desktopRecentProjects').addEventListener('click',e=>{const b=e.target.closest('[data-desktop-project]');if(b)openFilesProject(b.dataset.desktopProject);});
  $('#filesContent').addEventListener('click',e=>{const project=e.target.closest('[data-file-project]');if(project){openFilesProject(project.dataset.fileProject);return;}const creation=e.target.closest('[data-file-creation]');if(creation){const item=findItem(creation.dataset.fileCreation);if(item)inspect(item);return;}const action=e.target.closest('[data-files-action]');if(action?.dataset.filesAction==='backup')void exportStudioLibrary();if(action?.dataset.filesAction==='archive')void launchOSApp('archive');});
  $('#notificationButton').addEventListener('click',()=>{const panel=$('#notificationPanel');panel.hidden=!panel.hidden;if(!panel.hidden){notificationItems=notificationItems.map(item=>({...item,read:true}));renderNotifications();$('#notificationPanelClose').focus();}});
  $('#notificationPanelClose').addEventListener('click',()=>{$('#notificationPanel').hidden=true;$('#notificationButton').focus();});
  $('#notificationList').addEventListener('click',e=>{const action=e.target.closest('[data-notification-action]');if(action?.dataset.notificationAction==='read-all'){notificationItems=notificationItems.map(item=>({...item,read:true}));renderNotifications();return;}if(action?.dataset.notificationAction==='clear'){notificationItems=[];renderNotifications();return;}const b=e.target.closest('[data-notification-read]');if(!b)return;notificationItems=notificationItems.map(item=>item.id===b.dataset.notificationRead?{...item,read:true}:item);renderNotifications();});
  $('#compactDesktop').checked=shellPreferences.compact;
  $('#fontScale').value=String(shellPreferences.fontScale);
  $('#highContrast').checked=shellPreferences.highContrast;
  $('#reduceMotion').checked=shellPreferences.reduceMotion;
  $('#compactDesktop').addEventListener('change',e=>{shellPreferences={...shellPreferences,compact:e.target.checked};saveShellPreferences();});
  $('#fontScale').addEventListener('change',e=>{shellPreferences={...shellPreferences,fontScale:Number(e.target.value)};saveShellPreferences();});
  $('#highContrast').addEventListener('change',e=>{shellPreferences={...shellPreferences,highContrast:e.target.checked};saveShellPreferences();});
  $('#reduceMotion').addEventListener('change',e=>{shellPreferences={...shellPreferences,reduceMotion:e.target.checked};saveShellPreferences();});
  $('#resetDesktopLayout').addEventListener('click',resetShellLayout);
  $('#settingsBackupArchive').addEventListener('click',exportAll);
  $('#settingsBackupStudio').addEventListener('click',()=>void exportStudioLibrary());
  $('#settingsRecoveryExport').addEventListener('click',exportRawRecovery);
  $('#settingsDiagnosticsRun').addEventListener('click',()=>{runDiagnostics();renderSettingsDiagnostics();});
  $('#settingsButton').addEventListener('click',()=>{renderSettingsDiagnostics();$('#settingsRecoveryExport').hidden=!(archiveRecoveryWarning||studioRecoveryWarning||archiveConflictWarning||studioConflictWarning);$('#settingsDialog').showModal();});
  $('#settingsClose').addEventListener('click',()=>$('#settingsDialog').close());
  $('#helpButton').addEventListener('click',()=>$('#helpDialog').showModal());
}


function isHypnograftFullscreen(){
  const shell=$('#appShell');
  return document.fullscreenElement===shell||document.webkitFullscreenElement===shell||shell.classList.contains('is-fullscreen-fallback');
}
function updateFullscreenControl(message=''){
  const button=$('#fullscreenButton');
  const status=$('#fullscreenStatus');
  if(!button)return;
  const active=isHypnograftFullscreen();
  const label=active?'Exit fullscreen':'Enter fullscreen';
  button.setAttribute('aria-pressed',String(active));
  button.setAttribute('aria-label',label);
  button.title=label;
  if(status&&message)status.textContent=message;
}
function leaveFullscreenFallback(message='Fullscreen closed.'){
  const shell=$('#appShell');
  shell.classList.remove('is-fullscreen-fallback');
  document.documentElement.classList.remove('hypnograft-fullscreen-fallback');
  document.body.classList.remove('hypnograft-fullscreen-fallback');
  updateFullscreenControl(message);
}
async function toggleHypnograftFullscreen(){
  const shell=$('#appShell');
  if(isHypnograftFullscreen()){
    if(shell.classList.contains('is-fullscreen-fallback')){leaveFullscreenFallback('Exited fullscreen mode.');return;}
    try{
      if(document.exitFullscreen)await document.exitFullscreen();
      else if(document.webkitExitFullscreen)document.webkitExitFullscreen();
      else leaveFullscreenFallback('Exited fullscreen mode.');
    }catch(error){
      updateFullscreenControl('The browser could not exit fullscreen. Press Escape or use the browser fullscreen control.');
      console.warn('HYPNOGRAFT fullscreen exit failed',error);
    }
    return;
  }
  try{
    if(shell.requestFullscreen)await shell.requestFullscreen({navigationUI:'hide'});
    else if(shell.webkitRequestFullscreen)shell.webkitRequestFullscreen();
    else throw new Error('Fullscreen API is unavailable.');
    updateFullscreenControl('Entered fullscreen mode. Press Escape to exit.');
  }catch(error){
    // Some embedded browsers deny the Fullscreen API. Keep the workspace usable
    // with an explicit same-page fallback rather than leaving a dead button.
    shell.classList.add('is-fullscreen-fallback');
    document.documentElement.classList.add('hypnograft-fullscreen-fallback');
    document.body.classList.add('hypnograft-fullscreen-fallback');
    updateFullscreenControl('Entered fullscreen-style workspace mode. Use the fullscreen button or Ctrl/Cmd+Alt+F to exit.');
  }
}
function bindFullscreenControls(){
  const button=$('#fullscreenButton');
  if(!button)return;
  button.addEventListener('click',()=>void toggleHypnograftFullscreen());
  document.addEventListener('fullscreenchange',()=>{
    const active=document.fullscreenElement===$('#appShell');
    updateFullscreenControl(active?'Entered fullscreen mode.': 'Exited fullscreen mode.');
  });
  document.addEventListener('webkitfullscreenchange',()=>updateFullscreenControl(isHypnograftFullscreen()?'Entered fullscreen mode.':'Exited fullscreen mode.'));
  // Capture before the shell's Esc handlers so an open menu/dialog gets first use
  // of Escape; fallback fullscreen only closes when no app overlay is open.
  document.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&event.altKey&&event.key.toLowerCase()==='f'&&!event.target.closest?.('input,textarea,select,[contenteditable="true"]')){
      event.preventDefault();
      void toggleHypnograftFullscreen();
      return;
    }
    if(event.key==='Escape'&&$('#appShell').classList.contains('is-fullscreen-fallback')&&!event.defaultPrevented&&$('#startMenu').hidden&&$('#notificationPanel').hidden&&!document.querySelector('dialog[open]')){
      event.preventDefault();
      leaveFullscreenFallback('Exited fullscreen mode.');
    }
  },true);
  updateFullscreenControl();
}

function bindDesktopShell(){
  bindFullscreenControls();
  initializeWindowHost();syncWindowManager();bindWindowInteractions();renderStartApps();bindTerminal();
  const brandHomeLink=$('.brand');
  brandHomeLink?.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    void launchOSApp('home');
  });
  bindCoreApps();
  $('#startButton').addEventListener('click',()=>$('#startMenu').hidden?openStartMenu():closeStartMenu());
  $('#platformMenubar')?.addEventListener('click',e=>{const b=e.target.closest('[data-platform-action]');if(b)handlePlatformAction(b.dataset.platformAction);});
  $('#windowListMenu')?.addEventListener('click',e=>{const b=e.target.closest('[data-window-jump]');if(b){const id=b.dataset.windowJump;focusManagedWindow(id,{focusContent:true});$('#windowListMenu').hidden=true;}});
  $('#startMenuClose').addEventListener('click',()=>closeStartMenu());
  $('#startSearch').addEventListener('input',e=>renderStartApps(e.target.value));
  $('#startMenu').addEventListener('click',e=>{const b=e.target.closest('[data-os-app]');if(b)void launchOSApp(b.dataset.osApp);});
  $('#taskbarApps').addEventListener('click',e=>{const b=e.target.closest('[data-os-app]');if(b)void launchOSApp(b.dataset.osApp);});
  $('#desktopOpenStart').addEventListener('click',openStartMenu);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#startMenu').hidden){e.preventDefault();closeStartMenu();}if(e.key==='Escape'&&!$('#notificationPanel').hidden){$('#notificationPanel').hidden=true;$('#notificationButton').focus();}if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.code==='Space'){e.preventDefault();$('#startMenu').hidden?openStartMenu():closeStartMenu();}if((e.ctrlKey||e.metaKey)&&e.altKey&&e.key.toLowerCase()==='m'){e.preventDefault();changeManagedWindow('minimize');}if((e.ctrlKey||e.metaKey)&&e.altKey&&e.key==='Enter'){e.preventDefault();changeManagedWindow('toggle-maximize');}});
  document.addEventListener('pointerdown',e=>{if(!$('#startMenu').hidden&&!$('#startMenu').contains(e.target)&&!$('#startButton').contains(e.target))closeStartMenu({restoreFocus:false});if(!$('#notificationPanel').hidden&&!$('#notificationPanel').contains(e.target)&&!$('#notificationButton').contains(e.target))$('#notificationPanel').hidden=true;if(!$('#windowListMenu').hidden&&!$('#windowListMenu').contains(e.target)&&!e.target.closest('[data-platform-action="windows"]'))$('#windowListMenu').hidden=true;});
}

async function init(){bindDesktopShell();archive=loadArchive();renderArchiveCount();renderRecent();updateDaily();renderDiscoveries();updateClock();setInterval(updateClock,15000);
  $$('.nav-item').forEach(b=>b.addEventListener('click',()=>b.dataset.view==='studio'?openStudio():navigate(b.dataset.view)));
  $$('[data-view]').forEach(b=>{if(b.classList.contains('nav-item'))return;if(b.dataset.view==='studio')b.addEventListener('click',()=>void openStudio());else b.addEventListener('click',()=>navigate(b.dataset.view));});
  $$('[data-open-forge]').forEach(b=>b.addEventListener('click',()=>setForge(b.dataset.openForge)));
  $$('[data-category]').forEach(b=>b.addEventListener('click',()=>setForge(b.dataset.category)));
  $('#heroCreate').addEventListener('click',openStudio);
  $('#openStudioFromForge').addEventListener('click',openStudio);bindStudio();$('#generateButton').addEventListener('click',makeOne);$('#emptyGenerate').addEventListener('click',makeOne);$('#generateTrioButton').addEventListener('click',makeTrio);$('#rebuildCreation').addEventListener('click',rebuildCurrent);$('#forgeVariants').addEventListener('click',e=>{const b=e.target.closest('[data-variant-index]');if(b)chooseVariant(Number(b.dataset.variantIndex));});
  $('#categoryGrid').addEventListener('click',e=>{const b=e.target.closest('[data-cat]');if(b)setCategory(b.dataset.cat);});
  $('#chaosRange').addEventListener('input',e=>{const v=Number(e.target.value);$('#chaosValue').textContent=`${v} / ${v<30?'GROUNDED':v<65?'UNUSUAL':'UNHINGED'}`;});
  $('#saveCreation').addEventListener('click',saveCurrent);$('#mutateCreation').addEventListener('click',mutateCurrent);$('#downloadSvg').addEventListener('click',()=>current&&exportSvg(current));$('#exportBuildSheet').addEventListener('click',()=>current&&exportBuildSheet(current));$('#copySummary').addEventListener('click',()=>current&&copySummary(current));
  $('#tryDaily').addEventListener('click',e=>setForge('anything',e.currentTarget.dataset.prompt));
  $('#archiveSearch').addEventListener('input',()=>{archiveVisibleCount=24;renderArchive();});$('#archiveSort').addEventListener('change',()=>{archiveVisibleCount=24;renderArchive();});$('#exportAllButton').addEventListener('click',exportAll);$('#importButton').addEventListener('click',()=>$('#importInput').click());$('#importInput').addEventListener('change',e=>{importFile(e.target.files[0]);e.target.value='';});
  $('#exploreFilters').addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;exploreFilter=b.dataset.filter;$$('.filter-chip').forEach(x=>x.classList.toggle('active',x===b));renderDiscoveries();});
  $('#refreshDiscoveries').addEventListener('click',()=>{demos=createDemoSet().map(x=>createCreation({category:x.category,seed:randomSeed(),chaos:x.chaos,prompt:x.prompt}));renderDiscoveries();toast('Discovery field reshuffled.');});
  $('#recentList').addEventListener('click',e=>{const row=e.target.closest('[data-open-id]');if(row){const item=findItem(row.dataset.openId);if(item)inspect(item);}});
  $('#archiveGrid').addEventListener('click',async e=>{if(e.target.closest('[data-load-more]')){archiveVisibleCount+=24;renderArchive();return;}const action=e.target.closest('[data-card-action]');if(action){const item=findItem(action.dataset.id);if(!item)return;if(action.dataset.cardAction==='view')inspect(item);if(action.dataset.cardAction==='remix')remixItem(item.id);if(action.dataset.cardAction==='fuse')fuseFromArchive(item.id);if(action.dataset.cardAction==='export')exportCreation(item);if(action.dataset.cardAction==='delete'){if(confirm(`Delete “${item.title}” from this device?`)){archive=archive.filter(x=>x.id!==item.id);const saved=await persist();renderArchive();renderRecent();toast(saved?'Creation deleted from your local archive.':'Deletion remains in this session only; storage conflict or failure prevented saving.');}}return;}const forge=e.target.closest('[data-open-forge]');if(forge)setForge(forge.dataset.openForge);});
  $('#discoveryGrid').addEventListener('click',e=>{const b=e.target.closest('[data-card-action]');if(!b)return;const item=findItem(b.dataset.id);if(!item)return;if(b.dataset.cardAction==='view')inspect(item);if(b.dataset.cardAction==='remix')remixItem(item.id);});
  $('#detailDialogContent').addEventListener('click',e=>{const b=e.target.closest('[data-dialog-action]');if(!b)return;const item=findItem(b.dataset.id);if(!item)return;$('#detailDialog').close();if(b.dataset.dialogAction==='studio'){current=item;openStudio();}if(b.dataset.dialogAction==='remix')remixItem(item.id);if(b.dataset.dialogAction==='export')exportCreation(item);if(b.dataset.dialogAction==='build')exportBuildSheet(item);});
  $('#helpOkay').addEventListener('click',()=>$('#helpDialog').close());
  $('#runDiagnostics').addEventListener('click',runDiagnostics);$('#runMigrationPreview').addEventListener('click',runMigrationPreview);$('#runMigrationCopy').addEventListener('click',runMigrationCopy);$('#discardMigrationCopy').addEventListener('click',discardMigrationCopy);$('#clearLocalData').addEventListener('click',clearData);$('#exportRecoveryData').addEventListener('click',exportRawRecovery);
  window.addEventListener('hypnograft:storage-updated',updateStorageMeter);
  window.addEventListener('hypnograft:project-switched',e=>{const project=studioLibrary.find(p=>p.id===e.detail?.projectId);if(project){const eventType=['project-opened','project-created','project-branched'].includes(e.detail?.eventType)?e.detail.eventType:'project-opened';projectContext=recordProjectContextEvent(projectContext,{type:eventType,projectId:project.id,label:project.title});notify('Project ready',project.title);}renderGlobalProjectContext();renderFiles();renderDesktopSurface();renderOsHub();});
  window.addEventListener('storage',e=>{if(e.key===STORAGE_EPOCH_KEY){updateStorageMeter();toast('Local data was reset in another tab. Reload this tab before continuing; stale writes are blocked.');return;}if(e.key===STUDIO_STORE&&!studioDirty&&!studioRecoveryWarning&&!$('#view-career')?.classList.contains('active'))refreshStudioFromStorage(true);if(e.key===STORE||e.key===STUDIO_STORE||e.key===null){updateStorageMeter();toast('Another tab changed local data. Changes will be reconciled or protected from overwrite when you save.');}});
  window.addEventListener('pagehide',()=>{curioidIntegration?.dispose?.();saveShellLayout(true);if(studioDirty)showStudioSaveError('UNSAVED · REOPEN AND EXPORT BEFORE CLOSING');});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&studioDirty)void flushStudioPersist();});
  $('#systemState').textContent='CURIOID READY';renderNotifications();
  studioProject=loadStudio();renderFiles();renderDesktopSurface();renderOsHub();if(studioProject){renderStudio();await navigate('studio');window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject.id}}));}else{openStudio();window.dispatchEvent(new CustomEvent('hypnograft:project-switched',{detail:{projectId:studioProject?.id||null}}));}$('#exportRecoveryData').hidden=!(archiveRecoveryWarning||studioRecoveryWarning);$('#settingsRecoveryExport').hidden=!(archiveRecoveryWarning||studioRecoveryWarning||archiveConflictWarning||studioConflictWarning);
  const curioidRelease = readCurioidHostRelease();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && curioidRelease) {
    navigator.serviceWorker.register('./sw.js?release=' + encodeURIComponent(curioidRelease), {
      scope: new URL('./', location.href).pathname,
      updateViaCache: 'none'
    }).catch(() => {});
  }
}
init().catch(error=>{console.error('HYPNOGRAFT initialization failed',error);const state=document.querySelector('#systemState');if(state)state.textContent='STARTUP ERROR · EXPORT LOCAL DATA';});
if(loadedStorageEpoch.startsWith('clearing:'))setTimeout(()=>toast('A previous Clear all operation was interrupted. Saving is paused. Open Settings and retry Clear all to finish the reset.'),400);
if(archiveRecoveryWarning||studioRecoveryWarning){const message='Recovery warning: '+[archiveRecoveryWarning,studioRecoveryWarning].filter(Boolean).join(' ');setTimeout(()=>toast(message),350);}
