#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const htmlPath = path.join(dist, 'index.html');
const refinementPath = path.join(dist, 'homepage-refinement.js');
const homepagePath = path.join(dist, 'homepage.js');
const cssPath = path.join(dist, 'homepage-refinement.css');

let html = fs.readFileSync(htmlPath, 'utf8');
let refinement = fs.readFileSync(refinementPath, 'utf8');
let homepage = fs.readFileSync(homepagePath, 'utf8');
let css = fs.readFileSync(cssPath, 'utf8');

function replaceExactlyOne(source, pattern, replacement, label) {
  const matches = [...source.matchAll(pattern)];
  assert.equal(matches.length, 1, label + ': expected one match, found ' + matches.length + '.');
  return source.replace(pattern, replacement);
}

// Use the six data-backed intent cards after the catalogue-count repair as
// the single source of truth for the sidebar counts.
const discovery = html.match(/<section\b(?=[^>]*\bid=["']discover["'])[^>]*>[\s\S]*?<\/section>/i);
assert.ok(discovery, 'The final homepage discovery section is missing.');
const intentCardPattern = /<button\b(?=[^>]*\bclass=["'][^"']*\bintent-card\b[^"']*["'])[^>]*>[\s\S]*?<\/button>/gi;
const intentCards = discovery[0].match(intentCardPattern) || [];
assert.equal(intentCards.length, 6, 'The source discovery section must have exactly six verified intent cards.');

const categories = [
  { id: 'games', label: 'GAMES', intent: 'play', icon: '▣', tone: 'play' },
  { id: 'digital-art', label: 'DIGITAL ART', intent: 'create', icon: '✺', tone: 'make' },
  { id: 'audio-music', label: 'AUDIO &amp; MUSIC', intent: 'listen', icon: '〰', tone: 'listen' },
  { id: 'web-experiments', label: 'WEB EXPERIMENTS', intent: 'experiment', icon: '◉', tone: 'explore' },
  { id: 'stories', label: 'STORIES', intent: 'read', icon: '◈', tone: 'stories' },
  { id: 'creative-workspaces', label: 'CREATIVE WORKSPACES', intent: 'work', icon: '⌘', tone: 'build' },
];
const countByCategory = new Map(categories.map(item => {
  const sourceCard = intentCards.find(card =>
    card.match(/\bdata-intent-category=["']([^"']+)["']/i)?.[1] === item.intent
  );
  const sourceCount = Number(sourceCard?.match(/<b\b[^>]*\bclass=["'][^"']*\bintent-card-count\b[^"']*["'][^>]*>\s*(\d{1,2})\s*<\/b>/i)?.[1] || 0);
  assert.ok(sourceCount > 0, 'Missing verified catalogue count for ' + item.label);
  return [item.id, String(sourceCount).padStart(2, '0')];
}));
const sidebarNav = '<nav class="sidebar-categories" aria-label="Browse collections">' +
  categories.map(item =>
    '<button type="button" class="sidebar-category-button" data-collection-category="' + item.id +
    '" data-tone="' + item.tone + '" aria-pressed="false" aria-controls="intent-search-results">' +
    '<span class="sidebar-category-icon" aria-hidden="true">' + item.icon + '</span>' +
    '<span class="sidebar-category-label">' + item.label + '</span>' +
    '<small class="sidebar-category-count">' + countByCategory.get(item.id) + '</small></button>'
  ).join('') +
  '</nav>';

html = replaceExactlyOne(
  html,
  /<p class="sidebar-heading">BROWSE COLLECTIONS<\/p>/g,
  '<p class="sidebar-heading">BROWSE COLLECTIONS</p>',
  'sidebar discovery heading',
);
html = replaceExactlyOne(
  html,
  /<nav class="sidebar-categories" aria-label="Browse categories">[\s\S]*?<\/nav>/g,
  sidebarNav,
  'sidebar discovery categories',
);
const searchTag = html.match(/<input\b(?=[^>]*\bid=["']sidebar-search["'])[^>]*>/i)?.[0];
assert.ok(searchTag, 'The existing sidebar search input is missing.');
const newSearchTag = searchTag
  .replace(/\bid=["']sidebar-search["']/i, 'id="intent-app-search"')
  .replace(/\bplaceholder=["'][^"']*["']/i, 'placeholder="I want to…"')
  .replace(/\baria-label=["'][^"']*["']/i, 'aria-label="Search apps by what you want to do"')
  .replace(/\bautocomplete=["'][^"']*["']/i, 'autocomplete="off"')
  .replace(/>$/, ' aria-controls="intent-search-results" spellcheck="false">');
html = html.replace(searchTag, newSearchTag);

// The sidebar owns the shared results surface, while the six main-page intent cards
// remain visible as the primary discovery shortcuts in both Basic and Expert.
const mainIntentCards = intentCards.map(card => {
  const openingTag = card.match(/^<button\b[^>]*>/i)?.[0];
  assert.ok(openingTag, 'A main intent category is not a button.');
  const updatedTag = openingTag.replace(/>$/, ' data-main-intent="true" aria-controls="intent-search-results" aria-pressed="false">');
  return card.replace(openingTag, updatedTag);
});
const mainIntentMarkup = '<section class="main-intent-section" aria-labelledby="main-intent-title">' +
  '<div class="main-intent-heading"><div><p class="eyebrow">CHOOSE YOUR INTENT</p>' +
  '<h2 id="main-intent-title">What are you in the mood for?</h2></div>' +
  '<p>Pick a direction to explore experiences made for it.</p></div>' +
  '<div class="intent-grid main-intent-grid" role="group" aria-label="Explore by intent">' +
  mainIntentCards.join('') + '</div></section>';
const resultsMarkup = '<section class="discovery-section" id="discover" aria-labelledby="discover-title">' +
  '<div class="section-kicker">DISCOVERY RESULTS</div>' +
  '<div class="discovery-heading"><div><h2 id="discover-title">Your matches</h2>' +
  '<p>Choose an intent or search in the sidebar to see matching experiences.</p></div></div>' +
  '<div class="intent-search-results" id="intent-search-results" hidden aria-label="Matching apps" aria-live="polite"></div>' +
  '</section>';
html = html.replace(discovery[0], resultsMarkup);
// CURIOID_INTENT_AFTER_FEATURED_SECTION_V1: the six primary Intent cards belong immediately after FEATURED.
const featuredTrackIndex = html.indexOf('id="featured-track"');
assert.ok(featuredTrackIndex >= 0, 'The Featured carousel track is missing; refusing to guess the Intent placement.');
const featuredSectionStart = html.lastIndexOf('<section', featuredTrackIndex);
assert.ok(featuredSectionStart >= 0, 'The Featured carousel is not inside a semantic section.');
const sectionTags = /<\/?section\b[^>]*>/gi;
sectionTags.lastIndex = featuredSectionStart;
let sectionDepth = 0;
let featuredSectionEnd = -1;
let sectionTag;
while ((sectionTag = sectionTags.exec(html))) {
  if (/^<\//.test(sectionTag[0])) sectionDepth -= 1;
  else if (!/\/\s*>$/.test(sectionTag[0])) sectionDepth += 1;
  if (sectionDepth === 0) {
    featuredSectionEnd = sectionTags.lastIndex;
    break;
  }
}
assert.ok(featuredSectionEnd > featuredTrackIndex, 'Could not safely determine the end of the Featured section.');
const featuredSectionMarkup = html.slice(featuredSectionStart, featuredSectionEnd);
assert.ok(featuredSectionMarkup.includes('id="featured-track"') && /featured/i.test(featuredSectionMarkup),
  'The insertion target does not contain the Featured carousel.');
html = html.slice(0, featuredSectionEnd) + mainIntentMarkup + html.slice(featuredSectionEnd);
// Keep the existing app-specific hidden keywords and thumbnail-card renderer,
// but bind its controls to the single sidebar discovery surface.
refinement = replaceExactlyOne(
  refinement,
  /const intentGrid=document\.querySelector\('\.intent-grid'\);/g,
  "const intentGrid=document.querySelector('.sidebar-categories');",
  'intent category container',
);
refinement = replaceExactlyOne(
  refinement,
  /const intentButtons=\[\.\.\.document\.querySelectorAll\('\.intent-grid \[data-intent-category\]'\)\];/g,
  "const intentButtons=[...document.querySelectorAll('.sidebar-categories [data-collection-category]')];",
  'intent count buttons',
);

const countStart = refinement.indexOf('intentButtons.forEach(button=>{');
const countEndMarker = '\n});';
const countEnd = refinement.indexOf(countEndMarker, countStart);
assert.ok(countStart >= 0 && countEnd > countStart, 'Original intent count updater was not found.');
const collectionCountUpdater = [
  'const collectionIntentById={games:"play","digital-art":"create","audio-music":"listen","web-experiments":"experiment",stories:"read","creative-workspaces":"work"};',
  'intentButtons.forEach(button=>{',
  '  const intent=collectionIntentById[button.dataset.collectionCategory];',
  "  const count=catalogueCards.filter(card=>(card.dataset.intentCategories||'').split(/\\s+/).includes(intent)).length;",
  "  const countElement=button.querySelector('.sidebar-category-count');",
  "  if(countElement)countElement.textContent=String(count).padStart(2,'0');",
  '});',
].join('\n');
refinement = refinement.slice(0, countStart) + collectionCountUpdater + refinement.slice(countEnd + countEndMarker.length);

const returnStart = refinement.indexOf('function returnToIntentCategories(){');
const showStart = refinement.indexOf('function showIntentResults(', returnStart);
const renderStart = refinement.indexOf('function renderIntentSearch()', showStart);
assert.ok(returnStart >= 0 && showStart > returnStart && renderStart > showStart,
  'Intent result renderer boundaries were not found.');
const resultFunctions = `const curioidIntentRoot=document.documentElement;
const curioidIntentBody=document.body;
function setDiscoveryRootScrollAnchoring(active){
  const guard=Boolean(active);
  curioidIntentRoot.classList.toggle('curioid-intent-results-scroll-guard',guard);
  curioidIntentBody?.classList.toggle('curioid-intent-results-scroll-guard',guard);
}
function returnToIntentCategories(){
  if(!intentGrid||!intentResults)return;
  setDiscoveryRootScrollAnchoring(false);
  const hadQuery=Boolean(intentInput?.value);
  if(intentInput)intentInput.value='';
  appShell?.classList.remove('is-intent-results');
  intentResults.hidden=true;
  intentResults.replaceChildren();
  intentResults.setAttribute('aria-label','Matching apps');
  intentGrid.querySelectorAll('[data-collection-category]').forEach(button=>button.setAttribute('aria-pressed','false'));
  document.querySelectorAll('.main-intent-grid [data-intent-category]').forEach(button=>button.setAttribute('aria-pressed','false'));
  if(hadQuery)intentInput?.dispatchEvent(new Event('input',{bubbles:true}));
}
function showIntentResults(label,matches,selectedCategory=''){
  if(!intentGrid||!intentResults)return;
  setDiscoveryRootScrollAnchoring(true);
  appShell?.classList.add('is-intent-results');
  intentResults.hidden=false;
  intentResults.replaceChildren();
  intentGrid.querySelectorAll('[data-collection-category]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.collectionCategory===selectedCategory));
  });
  const selectedIntent=collectionIntentById[selectedCategory]||'';
  document.querySelectorAll('.main-intent-grid [data-intent-category]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.intentCategory===selectedIntent));
  });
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
  back.setAttribute('aria-label','Clear discovery results and return to Browse Collections');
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
}`;

refinement = refinement.slice(0, returnStart) + resultFunctions + refinement.slice(renderStart);
const categoryStart = refinement.indexOf('function renderIntentCategory(category){');
const clickStart = refinement.indexOf("intentGrid?.addEventListener('click',event=>{", categoryStart);
const clickEndMarker = '\n});';
const clickEnd = refinement.indexOf(clickEndMarker, clickStart);
assert.ok(categoryStart >= 0 && clickStart > categoryStart && clickEnd > clickStart,
  'Original collection filter handler boundaries were not found.');
const collectionRuntime = [
  'const collectionLabels={',
  "  games:'GAMES',",
  "  'digital-art':'DIGITAL ART',",
  "  'audio-music':'AUDIO & MUSIC',",
  "  'web-experiments':'WEB EXPERIMENTS',",
  "  stories:'STORIES',",
  "  'creative-workspaces':'CREATIVE WORKSPACES'",
  '};',

  'function renderIntentCategory(category){',
  '  const intent=collectionIntentById[category];',
  "  const matches=catalogueCards.filter(card=>intent&&(card.dataset.intentCategories||'').split(/\\s+/).includes(intent));",
  "  showIntentResults(collectionLabels[category]||'COLLECTION',matches,category);",
  '}',
  "intentGrid?.addEventListener('click',event=>{",
  "  const button=event.target instanceof Element?event.target.closest('[data-collection-category]'):null;",
  '  if(!button)return;',
  "  if(intentInput){intentInput.value='';intentInput.dispatchEvent(new Event('input',{bubbles:true}));}",
  '  renderIntentCategory(button.dataset.collectionCategory);',
  '});',
].join('\n');
refinement = refinement.slice(0, categoryStart) + collectionRuntime + refinement.slice(clickEnd + clickEndMarker.length);
const mainIntentBridge = [
  "const collectionIdByIntent={play:'games',create:'digital-art',listen:'audio-music',read:'stories',work:'creative-workspaces',experiment:'web-experiments'};",
  "const mainIntentGrid=document.querySelector('.main-intent-grid');",
  "mainIntentGrid?.addEventListener('click',event=>{",
  "  const button=event.target instanceof Element?event.target.closest('[data-intent-category]'):null;",
  "  if(!button)return;",
  "  const collectionId=collectionIdByIntent[button.dataset.intentCategory];",
  "  const sidebarButton=collectionId?[...intentGrid.querySelectorAll('[data-collection-category]')].find(item=>item.dataset.collectionCategory===collectionId):null;",
  "  sidebarButton?.click();",
  "});"
].join('\n');
refinement += '\n' + mainIntentBridge + '\n';
if (!refinement.includes('CURIOID_INTENT_SEARCH_CLEAR_ON_CATEGORY_CAPTURE_V1')) {
  refinement += '\n' + [
    ';(() => {',
    "  const marker = 'CURIOID_INTENT_SEARCH_CLEAR_ON_CATEGORY_CAPTURE_V1';",
    '  if (window[marker]) return;',
    '  Object.defineProperty(window, marker, { value: true });',
    "  const clearSearchInput = document.querySelector('#intent-app-search, #sidebar-search, #catalogue-search');",
    "  document.addEventListener('click', event => {",
    '    const target = event.target;',
    "    const button = target && typeof target.closest === 'function' ? target.closest('[data-collection-category]') : null;",
    '    if (!button || !clearSearchInput || !clearSearchInput.value) return;',
    "    clearSearchInput.value = '';",
    "    clearSearchInput.dispatchEvent(new Event('input', { bubbles: true }));",
    '  }, true);',
    '})();',
  ].join('\n') + '\n';
}

// Keep the new intent search inside Basic mode. The full expert catalogue search
// remains a separate control and keeps its existing mode-switch behaviour.
homepage = replaceExactlyOne(
  homepage,
  /document\.querySelectorAll\('#catalogue-search, #sidebar-search'\)/g,
  "document.querySelectorAll('#catalogue-search, #intent-app-search')",
  'homepage search input inventory',
);
homepage = replaceExactlyOne(
  homepage,
  /if \(input\.value\.trim\(\) && homepageMode === 'basic'\) \{/g,
  "if (input.id !== 'intent-app-search' && input.value.trim() && homepageMode === 'basic') {",
  'Basic-mode discovery search behaviour',
);
homepage = replaceExactlyOne(
  homepage,
  /document\.querySelector\('#sidebar-search'\)/g,
  "document.querySelector('#intent-app-search')",
  'slash shortcut discovery input',
);

css += `
/* Main-page intent shortcuts stay visible in Basic and Expert. */
.main-intent-section{padding:30px 0 27px;border-bottom:1px solid var(--line-soft)}
.main-intent-heading{display:flex;align-items:end;justify-content:space-between;gap:18px;margin-bottom:16px}
.main-intent-heading h2{margin:0;letter-spacing:-.045em;font-size:clamp(23px,2.5vw,31px);line-height:1.12}
.main-intent-heading>p{max-width:380px;color:var(--ink-faint);font-size:11px;line-height:1.6}
.main-intent-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.main-intent-grid .intent-card{width:100%;min-width:0}
.main-intent-grid .intent-card[aria-pressed=true]{border-color:var(--acid);box-shadow:0 0 0 1px var(--acid-soft)}
@media(max-width:1000px){.main-intent-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.main-intent-section{padding:24px 0 20px}.main-intent-heading{align-items:flex-start;display:grid;gap:8px}.main-intent-heading>p{margin:0}.main-intent-grid{grid-template-columns:1fr;gap:9px}}
/* Restore the familiar idle eye blink while preserving the original decorative image and word-only link. */
.sidebar-brand>img{animation:curioid-logo-eye-blink 4.8s ease-in-out infinite;clip-path:inset(0)}
@keyframes curioid-logo-eye-blink{0%,90%,100%{clip-path:inset(0)}91%,93%{clip-path:inset(49.2% 0)}94%{clip-path:inset(0)}}
@media(prefers-reduced-motion:reduce){.sidebar-brand>img{animation:none!important;clip-path:inset(0)!important}}
html.curioid-reduced-motion .sidebar-brand>img{animation:none!important;clip-path:inset(0)!important}
/* Disable native anchoring on both document roots while discovery results reflow. */
body.curioid-intent-results-scroll-guard{overflow-anchor:none!important}
/* Single-sidebar intent navigation and accessible result states. */
.sidebar-categories{gap:4px}
.sidebar-categories .sidebar-category-button{width:100%;min-width:0;min-height:39px;display:flex;align-items:center;gap:10px;padding:0 9px;border:0;border-radius:7px;background:transparent;color:var(--ink-muted);text-align:left;font:650 12px/1.35 system-ui,sans-serif;cursor:pointer;transition:background .16s,color .16s}
.sidebar-categories .sidebar-category-button:hover,.sidebar-categories .sidebar-category-button[aria-pressed=true]{background:var(--acid-soft);color:var(--acid)}
.sidebar-categories .sidebar-category-button:focus-visible{outline:2px solid var(--acid);outline-offset:2px}
.sidebar-categories .sidebar-category-button .sidebar-category-icon{flex:0 0 17px}
.sidebar-categories .sidebar-category-button .sidebar-category-count{margin-left:auto;color:var(--ink-faint);font:9px/1 ui-monospace,monospace}
.sidebar-categories .sidebar-category-button[aria-pressed=true] .sidebar-category-count{color:var(--acid)}
.sidebar-search-hint:focus-within{border-color:var(--acid);color:var(--acid)}
#intent-app-search{box-sizing:border-box;min-height:28px;line-height:1.35}
#discover{scroll-margin-top:82px}
#discover .intent-search-results{min-width:0}
.app-shell.is-intent-results{overflow-anchor:none}
.curioid-intent-results-scroll-guard{overflow-anchor:none}
#discover .intent-results-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}
#discover .intent-search-card{min-width:0}
@media(max-width:900px){#discover .intent-results-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){#discover .intent-results-grid{grid-template-columns:1fr}}
`;

assert.equal((html.match(/id="intent-app-search"/g)||[]).length,1,'Sidebar discovery must contain exactly one intent search input.');
assert.equal((html.match(/id="intent-search-results"/g)||[]).length,1,'Homepage must contain exactly one intent results host.');
assert.equal((html.match(/data-collection-category=/g)||[]).length,6,'Sidebar must contain exactly six real collection category controls.');
assert.ok(html.includes('BROWSE COLLECTIONS'),'The original Browse Collections heading must remain visible.');
assert.ok(html.includes('GAMES')&&html.includes('DIGITAL ART')&&html.includes('AUDIO &amp; MUSIC')&&html.includes('WEB EXPERIMENTS')&&html.includes('STORIES')&&html.includes('CREATIVE WORKSPACES'),
  'The six original collection names must be present in the sidebar.');
assert.equal((html.match(/data-main-intent="true"/g)||[]).length,6,'Exactly six primary intent shortcuts must remain on the main homepage.');
assert.equal((html.match(/class="intent-grid main-intent-grid"/g)||[]).length,1,'Main-page intent shortcuts must share one grid.');
const featuredPositionForIntent = html.indexOf('id="featured-track"');
const intentPositionAfterFeatured = html.indexOf('<section class="main-intent-section"');
assert.ok(featuredPositionForIntent >= 0 && intentPositionAfterFeatured > featuredPositionForIntent,
  'The main-page INTENT section must be placed after FEATURED.');
assert.ok(html.includes('main-intent-title')&&html.includes('What are you in the mood for?'),'The main intent section heading is missing.');
const sidebarBrandWrapper = html.match(/<div\b(?=[^>]*\bclass=["'][^"']*\bsidebar-brand\b[^"']*["'])[^>]*>[\s\S]*?<\/div>/i)?.[0] || '';
const sidebarBrandImage = sidebarBrandWrapper.match(/<img\b(?=[^>]*\bsrc=["'][^"']*curioid-icon\.svg(?:\?[^"']*)?["'])[^>]*>/i)?.[0] || '';
const sidebarBrandLink = sidebarBrandWrapper.match(/<a\b(?=[^>]*\bclass=["'][^"']*\bsidebar-brand-link\b[^"']*["'])[^>]*>[\s\S]*?<\/a>/i)?.[0] || '';
assert.ok(sidebarBrandImage && sidebarBrandLink && !sidebarBrandLink.includes(sidebarBrandImage),
  'The animated decorative logo image must remain outside the clickable sidebar wordmark.');
assert.ok(css.includes('.sidebar-brand>img{animation:curioid-logo-eye-blink'),
  'The original CURIOID eye image must receive the idle blink animation.');
assert.ok(homepage.includes("#intent-app-search"),'Homepage shell does not bind the new intent search input.');
assert.ok(refinement.includes("querySelector('.sidebar-categories')")&&refinement.includes('[data-collection-category]'),'Collection runtime is not bound to the sidebar categories.');
assert.ok(!refinement.includes('intentResults.scrollIntoView'),'Selecting a collection must not force automatic page scrolling.');
assert.ok(!refinement.includes("intentGrid.hidden=true")&&!refinement.includes("intentGrid.hidden=false"),
  'Sidebar navigation must remain visible while result cards replace the main results region.');
assert.ok(css.includes('.sidebar-categories .sidebar-category-button'),'Sidebar category button styling was not applied.');

fs.writeFileSync(htmlPath, html, 'utf8');
fs.writeFileSync(refinementPath, refinement, 'utf8');
fs.writeFileSync(homepagePath, homepage, 'utf8');
fs.writeFileSync(cssPath, css, 'utf8');
console.log('Single discovery surface verified: six sidebar intents; six main-page intent cards are also visible and clickable.');
