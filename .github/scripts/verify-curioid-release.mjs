#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const EXPECT={files:99,html:9,js:74,sri:65,csp:5,root:66,hypno:29};
let checks=0;
function ok(v,m){checks++;if(!v)throw Error(m);}
function b64(algo,data){return createHash(algo).update(data).digest('base64');}
function hex(data){return createHash('sha256').update(data).digest('hex');}
async function walk(dir,rel=''){
 const out=[];
 for(const e of await readdir(dir,{withFileTypes:true})){
  if(!rel&&e.name==='.github')continue;
  if(['.git','node_modules','hypnograft-native-os','references','historical','__pycache__','.pytest_cache'].includes(e.name))continue;
  const r=rel?rel+'/'+e.name:e.name,p=path.join(dir,e.name);
  if(e.isDirectory())out.push(...await walk(p,r));
  else if(e.isFile()&&!e.name.endsWith('.pyc')&&!e.name.endsWith('.log')&&!e.name.endsWith('.tmp')&&r!=='art/spark-palace-bankroll-vault.svg'&&!(path.dirname(r)==='.'&&(['README.md','.gitignore'].includes(e.name)||/^(CURIOID|HYPNOGRAFT)-v/.test(e.name)||/^build_curioid_release_v/.test(e.name))))out.push([r,p]);
 }
 return out;
}
function attrs(s){const o={};for(const m of s.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))o[m[1].toLowerCase()]=m[2]??m[3]??m[4]??'';return o;}
function localPath(raw,html){
 if(!raw||raw.startsWith('#'))return null;
 const u=new URL(raw,'https://curioid.invalid/curioid/'+html);
 if(u.hostname!=='curioid.invalid'||u.protocol!=='https:')return null;
 let p=decodeURIComponent(u.pathname).replace(/^\/curioid\//,'').replace(/^\//,'');
 if(!p||p.endsWith('/'))p+='index.html';
 const r=path.posix.normalize(p);
 ok(!r.startsWith('../')&&r!=='..','Unsafe local path in '+html+': '+raw);
 return r;
}
async function verifyWorker(name,base,count,files){
 const source=await readFile(files.get(name),'utf8');
 const block=source.match(/const\s+EXPECTED_SHA256\s*=\s*Object\.freeze\(\s*\{([\s\S]*?)\}\s*\)\s*;/);
 ok(!!block,name+': hash manifest missing');
 const entries=[...block[1].matchAll(/["']([^"']+)["']\s*:\s*["']([a-f0-9]{64})["']/gi)];
 ok(entries.length===count,name+': expected '+count+' hashes, found '+entries.length);
 ok(new Set(entries.map(x=>x[1])).size===entries.length,name+': duplicate hashes');
 for(const entry of entries){
  const rel=path.posix.normalize(path.posix.join(base,entry[1]));
  ok(!rel.startsWith('../')&&files.has(rel),name+': missing/unsafe asset '+entry[1]);
  const actualHash=hex(await readFile(files.get(rel)));ok(actualHash===entry[2],name+': stale hash for '+rel+' expected '+entry[2]+' received '+actualHash);
 }
}
const all=await walk(ROOT),files=new Map(all);
ok(all.length===EXPECT.files,'Public file count '+all.length+', expected '+EXPECT.files);
const htmls=all.filter(x=>x[0].endsWith('.html'));
ok(htmls.length===EXPECT.html,'HTML count '+htmls.length+', expected '+EXPECT.html);

const verifiedAssetRuntimeSource=await readFile(files.get('site-runtime-current.js'),'utf8');
const corePin=verifiedAssetRuntimeSource.match(/file:\s*["']projects-core\.js["']\s*,\s*hash:\s*["']([a-f0-9]{64})["']\s*,\s*integrity:\s*["'](sha384-[^"']+)["']/);
const coreBytes=await readFile(files.get('projects-core.js'));
ok(!!corePin,'Runtime projects-core loader declaration is present');
ok(corePin?.[1]===hex(coreBytes),'Runtime projects-core SHA-256 pin matches the exact source file');
ok(corePin?.[2]==='sha384-'+b64('sha384',coreBytes),'Runtime projects-core SHA-384 SRI matches the exact source file');
const categoryBlock=verifiedAssetRuntimeSource.match(/const PROJECT_CATEGORY_ASSETS\s*=\s*Object\.freeze\(\s*\{([\s\S]*?)\}\s*\)\s*;/);
const categoryPins=[...(categoryBlock?.[1]||'').matchAll(/["']([^"']+)["']\s*:\s*\{\s*file:\s*["']([^"']+)["']\s*,\s*hash:\s*["']([a-f0-9]{64})["']\s*,\s*integrity:\s*["']((?:sha256|sha384)-[^"']+)["']\s*\}/g)];
ok(!!categoryBlock&&categoryPins.length===7,'Runtime declares all seven lazy project category integrity pins');
for(const [,category,file,sha256,sri] of categoryPins){
  ok(files.has(file),category+': runtime category bundle exists');
  const bytes=await readFile(files.get(file));
  ok(sha256===hex(bytes),category+': runtime category SHA-256 pin matches the exact source file');
  const integrityAlgorithm=sri.slice(0,sri.indexOf('-'));
  ok((integrityAlgorithm==='sha256'||integrityAlgorithm==='sha384')&&sri===integrityAlgorithm+'-'+b64(integrityAlgorithm,bytes),category+': runtime category integrity matches the exact source file');
}
const stylesHash=verifiedAssetRuntimeSource.match(/const PROJECT_STYLES_SHA256\s*=\s*["']([a-f0-9]{64})["']/);
const stylesSri=verifiedAssetRuntimeSource.match(/const PROJECT_STYLES_SRI\s*=\s*["']((?:sha256|sha384)-[^"']+)["']/);
const stylesBytes=await readFile(files.get('projects-styles.css'));
ok(!!stylesHash&&stylesHash[1]===hex(stylesBytes),'Runtime project stylesheet SHA-256 pin matches the exact source file');
const stylesAlgorithm=stylesSri?.[1].slice(0,stylesSri[1].indexOf('-'));
ok(!!stylesSri&&(stylesAlgorithm==='sha256'||stylesAlgorithm==='sha384')&&stylesSri[1]===stylesAlgorithm+'-'+b64(stylesAlgorithm,stylesBytes),'Runtime project stylesheet integrity matches the exact source file');
const sharedPrefetchBlock=verifiedAssetRuntimeSource.match(/const SHARED_PREFETCH_ASSETS\s*=\s*Object\.freeze\(\s*\[([\s\S]*?)\]\s*\);/);
const sharedPrefetchPins=new Map([...(sharedPrefetchBlock?.[1]||'').matchAll(/file:\s*["']([^"']+)["'][^}]*hash:\s*["']([a-f0-9]{64})["']/g)].map(match=>[match[1],match[2]]));
const rootWorkerSource=await readFile(files.get('service-worker-current.js'),'utf8');
const rootWorkerBlock=rootWorkerSource.match(/const EXPECTED_SHA256\s*=\s*Object\.freeze\(\s*\{([\s\S]*?)\}\s*\);/);
const rootWorkerPins=new Map([...(rootWorkerBlock?.[1]||'').matchAll(/["']([^"']+)["']\s*:\s*["']([a-f0-9]{64})["']/g)].map(match=>[match[1],match[2]]));
ok(!!sharedPrefetchBlock&&sharedPrefetchPins.size>=2,'Shared runtime prefetch integrity manifest is present');
ok(sharedPrefetchPins.get('projects-core.js')===rootWorkerPins.get('projects-core.js'),'Shared-core prefetch hash matches the root service-worker manifest');
ok(sharedPrefetchPins.get('projects-styles.css')===rootWorkerPins.get('projects-styles.css'),'Project stylesheet prefetch hash matches the root service-worker manifest');

const home=await readFile(files.get('index.html'),'utf8');
const featuredStart=home.indexOf('<section class="featured-quickstart"');
const intentStart=home.indexOf('<section class="discovery-section"');
const deeperStart=home.indexOf('<details class="deeper-catalogue"');
ok(featuredStart>=0&&featuredStart<intentStart&&(deeperStart<0||featuredStart<deeperStart),'Featured section is visible above Intent and outside the collapsed catalogue');
ok(!home.includes('RECOMMENDED FIRST STOPS')&&!home.includes('class="starter-picks"'),'Recommended First Stops is removed');
const quickNavStart=home.indexOf('<div class="intent-quicklinks"');
const quickNavEnd=home.indexOf('</div>',quickNavStart);
const quickNav=quickNavStart>=0&&quickNavEnd>quickNavStart?home.slice(quickNavStart,quickNavEnd):'';
ok(quickNav.includes('I WANT TO…')&&quickNav.includes('Choose a card below')&&!/<button\b/i.test(quickNav),'Intent prompt leads into cards without duplicate action buttons');
ok(home.includes('id="curioidSettingsToggle"')&&home.includes('id="curioidSettingsMenu"')&&home.includes('id="curioidSoundToggle"')&&home.includes('id="curioidEggHuntToggle"'),'Settings gear, immediate sound and hidden Egg Hunt control are present');
ok(home.includes('class="hero-side-note"'),'Hero includes a short description alongside the Strange word');
ok(!home.includes('<details class="deeper-catalogue"')&&home.includes('<div class="discovery-grid"'),'Collection cards are visible without opening a disclosure');
ok(/\.discovery-all-compact\s*\{[^}]*font:900 14px\/1/.test(home),'Intent ALL label uses a larger 14px font');
const hypnograftWorkerSource=await readFile(files.get('hypnograft/sw.js'),'utf8');
ok(hypnograftWorkerSource.includes('const releaseMarker = /<meta')&&hypnograftWorkerSource.includes('const releaseMatch = markup.match(releaseMarker);'),'HYPNOGRAFT release identity uses a compiled, whitespace-tolerant marker');
ok(hypnograftWorkerSource.includes('hypnograft\\/index\\.html')&&!hypnograftWorkerSource.includes('dreamforger\\/index\\.html'),'HYPNOGRAFT document marker matches the published nested path');
const collectionImportInput=home.match(/<input[^>]*id="importProjectCollectionsFile"[^>]*>/i);
ok(!!collectionImportInput&&collectionImportInput[0].includes('aria-label='),'project collections import control has an accessible name');
ok(home.includes('.global-volume-control input{width:100%;min-width:0;min-height:24px;'),'master-volume sliders have a 24px minimum hit area');
ok(home.includes('.personal-shortcuts-memory input{flex:0 0 auto;width:24px;height:24px;min-width:24px;min-height:24px;'),'session-memory checkbox has a 24px hit area');
ok(home.includes('.curioid-notes-trigger{min-height:28px!important;}'),'Important notes trigger meets the minimum target height');
const sharedFoundation=await readFile(files.get('assets/curioid-ui-foundation.css'),'utf8');
ok(sharedFoundation.includes(':where(body *){overflow-wrap:break-word!important;word-break:normal!important;}'),'Shared pages enforce normal word wrapping instead of character-by-character columns');
ok(sharedFoundation.includes('@media(max-width:760px) and (hover:none)')&&sharedFoundation.includes('backdrop-filter:none!important;'),'Touch-sized pages disable expensive backdrop blur without disabling app content');
const hypnograftStyles=await readFile(files.get('hypnograft/styles.css'),'utf8');
ok(hypnograftStyles.includes(':where(body *){overflow-wrap:break-word!important;word-break:normal!important;}'),'HYPNOGRAFT enforces normal word wrapping in its independent workspace');
const projectStyles=await readFile(files.get('projects-styles.css'),'utf8');
ok(!/\\.palette-swatch\\s+span\\{[^}]*writing-mode\\s*:\\s*vertical-/i.test(projectStyles),'Palette labels use horizontal text rather than vertical stacks');
const textFlowStyles=['assets/curioid-page-content-fit.css','assets/curioid-ui-foundation.css','hypnograft/styles.css','projects-styles.css','visitor-toolbox.css'];
for(const path of textFlowStyles){
 const cssSource=await readFile(files.get(path),'utf8');
 ok(!/writing-mode\\s*:\\s*vertical-/i.test(cssSource),path+': vertical text layout is not allowed');
}

const duoSource=await readFile(files.get('duo.html'),'utf8');
ok(!duoSource.includes('.chess-square.last-move{')&&!duoSource.includes("last&&(last.from===i||last.to===i)?' last-move':''"),'Chess does not tint the previous move after every player action');
ok(duoSource.includes('linear-gradient(145deg,#23364b,#152235)'),'Chess board frame uses a neutral non-brown theme');
const duoIndexSource=await readFile(files.get('duo-game-search-index.js'),'utf8');
const propertyEngineBytes=await readFile(files.get('duo-property-rush.js'));
const waveEngineBytes=await readFile(files.get('duo-wave-a-games.js'));
const waveEngineSri='sha256-'+b64('sha256',waveEngineBytes);
ok(duoSource.includes("script.integrity='"+waveEngineSri+"'"),'DUO classic game pack SRI matches duo-wave-a-games.js');
ok(duoSource.includes("register({id:'battleship',networkVisibility:'private'")&&duoSource.includes("SHIP_DEFS=[{name:'Carrier',len:5},{name:'Battleship',len:4},{name:'Cruiser',len:3},{name:'Submarine',len:3},{name:'Destroyer',len:2}]"),'Battleship exposes the complete five-ship 10×10 fleet');
ok(duoSource.includes("SHARED_SHOTS=12")&&duoSource.includes("mode==='shared'")&&duoSource.includes("Shared Radar Challenge")&&duoSource.includes("Classic Fleet Duel"),'Battleship keeps its shared-board and classic fleet duel modes');
ok(duoSource.includes("Player 2 · ready to place ships")&&duoSource.includes("Place all randomly")&&duoSource.includes("orientation==='h'?'v':'h'"),'Battleship supports two-player hot-seat handoff, manual placement and rotation');
ok(duoSource.includes("marker='O'")&&duoSource.includes("marker='X'")&&duoSource.includes("bs-hit")&&duoSource.includes("bs-miss")&&duoSource.includes("animation:none!important"),'Battleship uses stable red O hit and white X miss indicators without whole-board animation');
ok(duoSource.includes("#gameMount :is(.chess-board,.cc-board,.morris-board,.wall-race-board,.backgammon-board,.board) button:disabled")&&duoSource.includes("opacity:1!important;filter:none!important"),'Board controls stay legible on the opponent turn instead of dimming the entire board');
ok(duoSource.includes("(MORRIS_POINTS[i].x*100+50)/7")&&duoSource.includes("(MORRIS_POINTS[i].y*100+50)/7"),'Nine Men’s Morris node centers align with the 700-unit SVG grid');
ok(duoSource.includes("width:calc(200% + var(--wall-gap))")&&duoSource.includes("height:calc(200% + var(--wall-gap))")&&duoSource.includes("bottom:calc(0px - var(--wall-gap))"),'Wall Race wall visuals occupy the groove and span exactly two board spaces');
ok(duoSource.includes("rgba(162,190,224,.2)")&&duoSource.includes("rgba(176,203,235,.29)"),'Chinese Checkers empty holes have a clearer, lighter contrast');
ok(duoSource.includes("grid-template-columns:repeat(6,minmax(0,1fr)) minmax(30px,42px) repeat(6,minmax(0,1fr))")&&duoSource.includes(".backgammon-bar"),'Backgammon renders twelve triangular points per side with a central bar');
ok(waveEngineBytes.toString().includes("indices.forEach((point,index)=>")&&waveEngineBytes.toString().includes("classList.add('bg-actions')"),'Backgammon engine renders a dedicated point board and action strip');
ok(propertyEngineBytes.toString().includes("previousTokenRects")&&propertyEngineBytes.toString().includes("token.animate(")&&propertyEngineBytes.toString().includes("prefers-reduced-motion"),'District Dash animates actual pawn travel while respecting reduced-motion preferences');
const propertyEngineSri='sha256-'+b64('sha256',propertyEngineBytes);
ok(duoSource.includes("version:'1.60.0'"),'DUO semantic version is not 1.60.0');
ok(duoSource.includes("id:'district-dash'")&&duoSource.includes('registerLazyPropertyRushGame'),'District Dash is missing from the DUO registry');
ok(duoSource.includes("script.integrity='"+propertyEngineSri+"'"),'District Dash lazy engine SRI is stale');
ok(duoIndexSource.includes('"id":"district-dash"'),'District Dash is missing from the offline DUO search index');
const duoIndexMatch=duoIndexSource.match(/const games=(\[[\s\S]*?\]);/);
const duoIndexGames=duoIndexMatch?JSON.parse(duoIndexMatch[1]):[];
const duoIndexIds=duoIndexGames.map(game=>game.id);
const duoRegistryIds=[...duoSource.matchAll(/register(?:Lazy\w+)?\s*\(\s*\{\s*id:\s*'([^']+)'/g)].map(match=>match[1]);
const duoIndexIdSet=new Set(duoIndexIds),duoRegistryIdSet=new Set(duoRegistryIds);
ok(duoIndexGames.length===78&&duoIndexIdSet.size===78&&new Set(duoIndexGames.map(game=>game.title)).size===78&&duoRegistryIdSet.size===78&&[...duoIndexIdSet].every(id=>duoRegistryIdSet.has(id))&&[...duoRegistryIdSet].every(id=>duoIndexIdSet.has(id))&&duoIndexGames.every(game=>typeof game.title==='string'&&game.title.trim()),'DUO registry and offline search index have 78 unique, titled, one-to-one game records');
ok(duoSource.includes("'district-dash':Object.freeze({sessionLength:'short',complexity:'moderate',playStyle:'alternating'})"),'District Dash is missing its discovery profile');
ok(duoSource.includes('id="inviteRoleGuidance"')&&duoSource.includes('later alphabetically shares their session code'),'DUO invite UI states which username owns the invitation code');
ok(duoSource.includes('if(friend&&name<friend)')&&duoSource.includes('paste their code to connect'),'DUO blocks the lower username from copying the wrong-side invitation');
ok(duoSource.includes('Invite direction: the username that sorts later alphabetically shares this session code.'),'copied DUO invitations explain the role ordering');
const duoBrowserAcceptance=await readFile(path.join(ROOT,'.github/scripts/test-curioid-browser.cjs'),'utf8');
ok(duoBrowserAcceptance.includes('inviteDirections[0]')&&duoBrowserAcceptance.includes("document.getElementById('toast')?.textContent?.includes('Ask @' + friend + ' to share their invite')"),'two-browser acceptance checks the correct invite direction and wrong-side copy guard');
const runtimeSource=await readFile(files.get('site-runtime-current.js'),'utf8');
const healthModuleBytes=await readFile(files.get('health-check.js'));
const healthModuleHash=hex(healthModuleBytes);
const healthModuleSri='sha256-'+b64('sha256',healthModuleBytes);
const healthModuleHashPin=runtimeSource.match(/const HEALTH_MODULE_HASH = ['"]([a-f0-9]{64})['"]/);
const healthModuleSriPin=runtimeSource.match(/const HEALTH_MODULE_SRI = ['"](sha256-[^'"]+)['"]/);
ok(healthModuleHashPin?.[1]===healthModuleHash,'Runtime Health Check SHA-256 pin matches health-check.js');
ok(healthModuleSriPin?.[1]===healthModuleSri,'Runtime Health Check SRI matches health-check.js');
ok(rootWorkerPins.get('health-check.js')===healthModuleHash,'Health Check hash matches the root service-worker offline manifest');
const projectStylesBytes=await readFile(files.get('projects-styles.css'));
const projectStylesHash=hex(projectStylesBytes);
const projectStylesSri='sha384-'+b64('sha384',projectStylesBytes);
ok(runtimeSource.includes("const PROJECT_STYLES_SHA256 = '"+projectStylesHash+"'"),'Shared project CSS loader SHA-256 matches projects-styles.css');
ok(runtimeSource.includes("const PROJECT_STYLES_SRI = '"+projectStylesSri+"'"),'Shared project CSS loader SRI matches projects-styles.css');
ok(runtimeSource.includes('hash: PROJECT_STYLES_SHA256, integrity: PROJECT_STYLES_SRI'),'Project stylesheet uses the verified digest in the load and fallback path');

const updaterStart=runtimeSource.indexOf('async function runCurioidAllWorkerUpdate');
const updaterEnd=runtimeSource.indexOf('window.CurioidServiceWorkerUpdater=',updaterStart);
ok(updaterStart>=0&&updaterEnd>updaterStart,'shared offline-shell update coordinator is present');
const updaterSource=runtimeSource.slice(updaterStart,updaterEnd);
const foodSource=await readFile(files.get('projects-os-food-foundry.js'),'utf8');
const foodGroupStart=foodSource.indexOf("root.addEventListener('curioid:desktop-group-move'");
const foodGroupEnd=foodGroupStart>=0?foodSource.indexOf("root.addEventListener('contextmenu'",foodGroupStart):-1;
const foodGroupBody=foodGroupStart>=0?foodSource.slice(foodGroupStart,foodGroupEnd>foodGroupStart?foodGroupEnd:foodGroupStart+5000):'';
const readonlyGuardAt=foodGroupBody.indexOf('if(iconLayoutReadOnly){');
const foodSaveAt=foodGroupBody.indexOf('saveFoodIconLayout()');
ok(readonlyGuardAt>=0&&foodSaveAt>readonlyGuardAt&&foodGroupBody.slice(readonlyGuardAt,foodSaveAt).includes('for this session only'),'Recipe Foundry group moves stay session-only when saved layout storage is read-only');
ok(foodGroupBody.includes('saveFoodIconLayout().then(saved=>')&&foodGroupBody.includes('if(!saved)'),'Recipe Foundry writable group moves retain save-failure rollback');
const previewRuntime=runtimeSource.slice(runtimeSource.indexOf('function renderFeaturedProjects'),runtimeSource.indexOf('// Stage 5–7'));
ok(runtimeSource.includes("if (document.getElementById('featuredPreviewGrid')) renderFeaturedProjects(0);")&&!runtimeSource.includes('if (!deepDiscovery || deepDiscovery.open) renderFeaturedProjects(0);'),'Featured carousel initializes independently of the collapsed catalogue disclosure');
ok(previewRuntime.includes('featuredSection.getClientRects().length'),'Featured preview cycling checks the section visibility directly');
const unregisterPosition=updaterSource.indexOf('await Promise.all([...new Set([...obsoleteRegistrations,...emptyShellRegistrations])]');
const refreshedRegistrationsPosition=updaterSource.indexOf('const registrationsAfterCleanup=await sw.getRegistrations();',unregisterPosition+1);
ok(unregisterPosition>=0&&refreshedRegistrationsPosition>unregisterPosition,'offline updater removes empty shell registrations and refreshes the registration list after cleanup');
ok(updaterSource.includes('await sw.register(rootUrl.href')&&updaterSource.includes('waitForWorkerScript'),'offline updater re-registers the canonical root script and validates the script URL before update');
ok(!/\.update\s*\(/.test(updaterSource),'offline updater avoids explicit update() calls on potentially stale registrations');
ok(updaterSource.includes("actual.searchParams.get('release')===expectedUrl.searchParams.get('release')"),'offline updater validates the worker script path and exact release query');
ok(updaterSource.includes("registration.addEventListener('updatefound',onUpdateFound)")&&updaterSource.includes('waitForWorkerScript(item.registration,item.url,item.label)'),'offline updater waits for the register-triggered exact-release worker');
ok(runtimeSource.includes('const canAutomaticallyApplyCurioidUpdate')&&runtimeSource.includes('updateIdleDelayMs = 12000'),'automatic updates require a short idle period');
ok(runtimeSource.includes("document.querySelector('.room-window.open[data-room], #curioid-app-layer:not([hidden]), dialog[open]')"),'automatic updates pause while an experience or dialog is open');
ok(runtimeSource.includes("worker.postMessage({type:'CURIOID_GET_RELEASE'}")&&runtimeSource.includes('readLatestWaitingRelease'),'automatic updates resolve the exact newest waiting worker release');
ok(runtimeSource.includes('targetRelease: updateTargetRelease')&&runtimeSource.includes('scheduleUpdateRetry'),'automatic updates target the newest release and retry without a user click');
ok(runtimeSource.includes('claimUpdatePrompt = async targetRelease')&&runtimeSource.includes('const CURIOID_UPDATE_PROMPT_LEASE_MS = 45000')&&runtimeSource.includes('expiresAt: now + CURIOID_UPDATE_PROMPT_LEASE_MS'),'the shared update notice uses an expiring per-tab lease');
ok(runtimeSource.includes('renewUpdatePromptLease')&&runtimeSource.includes('CURIOID_UPDATE_PROMPT_RENEW_MS')&&runtimeSource.includes('expiresAt > now'),'active update prompt owners renew their lease and expired owners can be replaced');
ok(runtimeSource.includes("window.addEventListener('pageshow', event =>")&&runtimeSource.includes('event.persisted')&&runtimeSource.includes('renewUpdatePromptLease();'),'BFCache-restored tabs revalidate and renew prompt ownership before showing it again');
ok(runtimeSource.includes("window.addEventListener('pageshow', retryStaleUpdateWhenReady)"),'stale-release automatic updates resume after BFCache restoration');
ok(runtimeSource.includes('releaseUpdatePromptClaim(updateBannerRelease)')&&runtimeSource.includes('releaseUpdatePromptClaim();'),'update prompt leases release on dismissal and pagehide');
ok(runtimeSource.includes("window.addEventListener('storage', event => {")&&runtimeSource.includes('loseUpdatePromptLease()')&&runtimeSource.includes('curioid:update-prompt-claim-lost'),'tabs retire a prompt when another tab takes over its lease');
const browserAcceptanceSource=await readFile(path.join(ROOT,'.github/scripts/test-curioid-browser.cjs'),'utf8');
ok(browserAcceptanceSource.includes('window.__CURIOID_UPDATE_PROMPT_TEST__')&&browserAcceptanceSource.includes('simultaneousLeaseClaims.filter(Boolean).length, 1'),'browser acceptance tests concurrent update-prompt claims');
ok(browserAcceptanceSource.includes('takeoverAfterExpiry')&&browserAcceptanceSource.includes('closingLeaseOwnerPage.close()'),'browser acceptance tests expired-owner and closed-owner recovery');
ok(runtimeSource.includes('alreadyFrozen')&&runtimeSource.includes('data-curioid-stale-release-detail'),'an existing stale-release notice updates in place when a newer release arrives');
ok(runtimeSource.includes("const existingUpdatePrompt = document.querySelector('[data-curioid-update-prompt]')"),'stale-release and service-worker notices do not stack');
ok(runtimeSource.includes('await showUpdateBanner(updateTargetRelease);'),'every detected newer release receives one visible update notice');
const updateRegistrationStart=runtimeSource.indexOf('const registerCurioidOfflineShell');
const activityStart=runtimeSource.indexOf('let lastUpdateActivityAt = Date.now();',updateRegistrationStart);
const registrationCallStart=runtimeSource.indexOf('navigator.serviceWorker.register(new URL',updateRegistrationStart);
ok(activityStart>updateRegistrationStart&&registrationCallStart>activityStart,'update safety begins tracking user activity before worker registration');
ok(runtimeSource.includes('let updateProbeRunning = false;')&&runtimeSource.includes('if (updateProbeRunning || updateAttemptRunning'),'concurrent update discovery cannot start overlapping activations');
const diagnosticStart=runtimeSource.indexOf('async function sendCurrentWorkerCommand');
const diagnosticEnd=runtimeSource.indexOf('// Explicit, on-demand deep diagnostics',diagnosticStart);
const diagnosticSource=runtimeSource.slice(diagnosticStart,diagnosticEnd);
ok(diagnosticStart>=0&&diagnosticEnd>diagnosticStart&&!/\.update\s*\(/.test(diagnosticSource),'diagnostic pre-cache setup avoids update() on legacy registrations');
ok(diagnosticSource.includes('waitForCurrentWorker')&&diagnosticSource.includes('clearTimeout(timer)')&&diagnosticSource.includes('removeEventListener'),'diagnostic pre-cache waits for the current release and cleans up listeners and timers');

const footer=home.match(/<small\b([^>]*)class\s*=\s*["'][^"']*\bsite-version\b[^"']*["']([^>]*)>([^<]+)<\/small>/i);
ok(!!footer,'Homepage footer version marker missing');
ok(!/\bhidden\b/i.test(footer[1]+footer[2]),'Footer version marker is hidden');
const version=footer[3].trim();
ok(/^v0\.1\.\d+$/.test(version),'Footer release is malformed: '+version);
ok(!/\.site-footer\s+\.site-version\s*\{[^}]*display\s*:\s*none/i.test(home),'Footer release is hidden by CSS');
const rootWorkerVersionSource=await readFile(files.get('service-worker-current.js'),'utf8');
const rootWorkerVersionMatch=rootWorkerVersionSource.match(/const\s+RELEASE_ID\s*=\s*['"]([^'"]+)['"]/);
ok(rootWorkerVersionMatch?.[1]===version,'Root offline worker release ID matches the visible footer');
const curioidsVersionSource=await readFile(files.get('curioids.html'),'utf8');
const curioidsBuildMarkers=[...curioidsVersionSource.matchAll(/<meta\b[^>]*>/gi)].map(match=>attrs(match[0])).filter(meta=>meta.name==='curioids-build');
ok(curioidsBuildMarkers.length===1&&curioidsBuildMarkers[0].content===version,'Curioids build metadata matches the visible footer');

let sri=0,csp=0;
for(const item of htmls){
 const rel=item[0],source=await readFile(item[1],'utf8');
 const metaTags=[...source.matchAll(/<meta\b[^>]*>/gi)].map(x=>attrs(x[0]));
 const markers=metaTags.filter(x=>x.name==='curioid-release');
 ok(markers.length===1,rel+': expected one release marker, found '+markers.length);
 ok(markers[0].content===version,rel+': release differs from homepage footer');
 const markup=source.replace(/<script\b[\s\S]*?<\/script\s*>/gi,'').replace(/<style\b[\s\S]*?<\/style\s*>/gi,'');
 ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(markup),rel+': inline event handler attribute');
 for(const meta of metaTags.filter(x=>(x['http-equiv']||'').toLowerCase()==='content-security-policy')){
  const directive=(meta.content||'').replace(/&#x27;/g,"'").split(';').find(x=>/^\s*script-src\b/i.test(x))||'';
  for(const s of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
   const a=attrs(s[1]),type=(a.type||'').toLowerCase();
   if(a.src||type==='application/json'||type==='application/ld+json'||!s[2].trim())continue;
   const h='sha256-'+b64('sha256',s[2]);
   ok(directive.includes("'"+h+"'"),rel+': missing CSP hash '+h);
   csp++;
  }
 }
 for(const s of source.matchAll(/<(script|link|img|iframe|source|audio|video|object|embed|track|input)\b[^>]*>/gi)){
  const tag=s[1].toLowerCase(),a=attrs(s[0]);
  const raw=tag==='link'?a.href:tag==='object'?a.data:tag==='video'&&a.poster?a.poster:a.src;
  const target=localPath(raw,rel);if(!target)continue;
  ok(files.has(target),rel+': missing local resource '+raw+' ('+target+')');
  if(a.integrity){
   const bytes=await readFile(files.get(target));
   const valid=a.integrity.split(/\s+/).some(t=>{const m=t.match(/^(sha256|sha384|sha512)-(.+)$/);return m&&b64(m[1],bytes)===m[2];});
   ok(valid,rel+': SRI mismatch '+target+' (actual sha256-'+b64('sha256',bytes)+')');sri++;
  }else if(tag==='script')ok(false,rel+': first-party script without SRI '+target);
 }
}
ok(sri===EXPECT.sri,'Expected '+EXPECT.sri+' SRI pins, found '+sri);
ok(csp===EXPECT.csp,'Expected '+EXPECT.csp+' inline CSP hashes, found '+csp);
await verifyWorker('service-worker-current.js','',EXPECT.root,files);
await verifyWorker('hypnograft/sw.js','hypnograft',EXPECT.hypno,files);
const js=all.filter(x=>/\.(js|mjs|cjs)$/i.test(x[0]));
ok(js.length===EXPECT.js,'Expected '+EXPECT.js+' JS files, found '+js.length);
for(const [rel,abs] of js){const r=spawnSync(process.execPath,['--check',abs],{encoding:'utf8'});ok(r.status===0,rel+': syntax error '+(r.stderr||r.stdout));}
for(const rel of ['release-audit.json','manifest.webmanifest','vocal-lexicon-data.json']){
 ok(files.has(rel),'Missing '+rel);JSON.parse(await readFile(files.get(rel),'utf8'));
}
const optionalLoaderMatch=home.match(/<script\b(?=[^>]*\bid=["']curioid-optional-features-loader["'])[^>]*>([\s\S]*?)<\/script\s*>/i);
ok(!!optionalLoaderMatch,'Optional visitor-toolbox loader is present');
const optionalLoader=optionalLoaderMatch?.[1]||'';
const toolboxCss=await readFile(files.get('visitor-toolbox.css'));
const toolboxJs=await readFile(files.get('visitor-toolbox.js'));
const toolboxCssHash=hex(toolboxCss),toolboxJsHash=hex(toolboxJs);
const cssUrl=optionalLoader.match(/stylesheet\.href\s*=\s*['"]visitor-toolbox\.css\?v=sha256-([a-f0-9]{64})['"]/i);
const cssSri=optionalLoader.match(/stylesheet\.integrity\s*=\s*['"](sha384-[^'"]+)['"]/i);
const jsAsset=optionalLoader.match(/file:\s*['"]visitor-toolbox\.js['"],\s*src:\s*['"]visitor-toolbox\.js\?v=sha256-([a-f0-9]{64})['"],\s*integrity:\s*['"](sha384-[^'"]+)['"]/i);
ok(!!cssUrl&&cssUrl[1]===toolboxCssHash,'Visitor Toolbox CSS URL hash matches the current file');
ok(!!cssSri&&cssSri[1]==='sha384-'+b64('sha384',toolboxCss),'Visitor Toolbox CSS SRI matches the current file');
ok(!!jsAsset&&jsAsset[1]===toolboxJsHash,'Visitor Toolbox JavaScript URL hash matches the current file');
ok(!!jsAsset&&jsAsset[2]==='sha384-'+b64('sha384',toolboxJs),'Visitor Toolbox JavaScript SRI matches the current file');
const workerSource=await readFile(files.get('service-worker-current.js'),'utf8');
const shellAssets=workerSource.match(/const\s+SHELL_PATHS\s*=\s*\[([\s\S]*?)\];/)?.[1]||'';
const diagnosticAssets=workerSource.match(/const\s+DIAGNOSTIC_PRECACHE_PATHS\s*=\s*Object\.freeze\(\[([\s\S]*?)\]\)/)?.[1]||'';
ok(shellAssets.includes('visitor-toolbox.css?v=sha256-'+toolboxCssHash)&&shellAssets.includes('visitor-toolbox.js?v=sha256-'+toolboxJsHash),'Visitor Toolbox assets are in the initial offline shell');
ok(diagnosticAssets.includes("'visitor-toolbox.css'")&&diagnosticAssets.includes("'visitor-toolbox.js'"),'Visitor Toolbox assets are in diagnostic offline precache');
ok(workerSource.includes("type === 'CURIOID_GET_RELEASE'")&&workerSource.includes("type:'CURIOID_RELEASE_INFO',release:RELEASE_ID"),'waiting service workers expose their exact release to the update coordinator');
const trackedResult=spawnSync('git',['ls-files','-z'],{cwd:ROOT,encoding:'utf8'});
if(trackedResult.status!==0)throw new Error('Could not enumerate the tracked Git source inventory.');
const trackedPaths=trackedResult.stdout.split('\0').filter(Boolean);
const trackedJs=trackedPaths.filter(file=>/\.(?:js|mjs|cjs)$/i.test(file));
const trackedPython=trackedPaths.filter(file=>/\.py$/i.test(file));
const trackedShell=trackedPaths.filter(file=>/\.(?:sh|bash)$/i.test(file));
const ciHelperJs=trackedPaths.filter(file=>file.startsWith('.github/scripts/')&&/\.(?:js|mjs|cjs)$/i.test(file));
const currentNodeTestFiles=trackedPaths.filter(file=>['.github/scripts/test-duo-property-rush.cjs','.github/scripts/test-duo-peer-auth.cjs','.github/scripts/test-duo-peer-transport.cjs','.github/scripts/test-curioid-home-layout.cjs','.github/scripts/test-github-workflow-safety.cjs'].includes(file));
const browserAcceptanceFiles=trackedPaths.filter(file=>file==='.github/scripts/test-curioid-browser.cjs');
const audit=JSON.parse(await readFile(files.get('release-audit.json'),'utf8'));
ok(audit.version===version,'Release audit version does not match footer');
ok(audit.metrics?.website_release===version&&audit.metrics?.site_version===version,'Release audit website and site version metrics match the footer');
ok(audit.metrics?.curioids_build_version===version,'Release audit Curioids build metric matches the footer');
ok(audit.metrics?.root_service_worker_release_id===version,'Release audit root worker release metric matches the footer');

ok(audit.limitations?.version_contract?.includes(version)&&audit.metrics?.version_contract?.includes(version),'Release audit narrative version contract does not match footer');
ok(audit.metrics?.files===EXPECT.files,'Release audit public file metric is stale');
ok(audit.metrics?.duo_registered_games===78,'Release audit DUO registry count is stale');
ok(audit.metrics?.duo_search_index_entries===78,'Release audit DUO search index count is stale');
ok(audit.metrics?.duo_version==='1.60.0','Release audit DUO version is stale');
ok(audit.metrics?.root_service_worker_sha256_entries===EXPECT.root,'Release audit root worker hash count does not match the verified worker manifest');
const expectedAuditMetrics={
 message_boundary_findings:106,
 message_boundary_wildcard_sends:3,
 message_boundary_wildcard_sends_reviewed:3,
 message_boundary_parse_errors:0,
 dom_property_sink_findings:259,
 dom_property_sink_dynamic_findings:185,
 dom_property_dynamic_identities_reviewed:8,
 dom_property_sink_inventory_parse_errors:0,
 inline_html_direct_sink_total:168,
 inline_html_direct_sinks:168,
 inline_html_dynamic_candidates:26,
 inline_html_dynamic_candidates_reviewed:26,
 inline_html_dynamic_unreviewed:0,
 inline_html_dynamic_stale:0
};
for(const [key,value] of Object.entries(expectedAuditMetrics))ok(audit.metrics?.[key]===value,'Release audit metric drift: '+key+' expected '+value+', received '+audit.metrics?.[key]);
ok((audit.limitations?.dom_review||'').includes('168 direct sinks'),'DOM review narrative is stale');
ok((audit.limitations?.dom_review||'').includes('259 findings, 185 syntactically dynamic'),'URL/CSS review narrative is stale');
ok((audit.fresh_verification_v0_1_592?.audit_reconciliation||'').includes('106 message-boundary findings'),'Message-boundary reconciliation is missing');
ok((audit.fresh_verification_v0_1_592?.inline_html_sink_reconciliation||'').includes('168 direct sinks'),'Inline HTML reconciliation is missing');
ok(audit.metrics.full_source_files===trackedPaths.length&&audit.metrics.all_source_javascript_files===trackedJs.length&&audit.metrics.all_source_javascript_syntax_files===trackedJs.length&&audit.metrics.javascript_syntax_files_checked===trackedJs.length,'Release audit source inventory matches the tracked Git tree');
ok(audit.metrics.python_files_compiled===trackedPython.length&&audit.metrics.python_test_modules===trackedPython.length&&audit.metrics.python_tests===trackedPython.length&&audit.metrics.shell_scripts_syntax_checked===trackedShell.length,'Release audit does not claim absent Python or shell tests');
const workflowSource=await readFile(path.join(ROOT,'.github/workflows/verify-curioid-release.yml'),'utf8');
ok(audit.metrics.node_test_files===currentNodeTestFiles.length&&audit.metrics.node_tests===81&&audit.metrics.node_tests_passed===81&&audit.metrics.node_test_cases_passed===81&&audit.metrics.browser_acceptance_scripts===browserAcceptanceFiles.length&&audit.metrics.ci_helper_javascript_syntax_files===ciHelperJs.length&&workflowSource.includes('node --test .github/scripts/test-duo-property-rush.cjs')&&workflowSource.includes('node --test .github/scripts/test-duo-peer-auth.cjs')&&workflowSource.includes('node --test .github/scripts/test-duo-peer-transport.cjs')&&workflowSource.includes('node --test .github/scripts/test-curioid-home-layout.cjs')&&workflowSource.includes('node --test .github/scripts/test-github-workflow-safety.cjs')&&workflowSource.includes('node .github/scripts/test-curioid-browser.cjs'),'Release audit test inventory matches the Node and Playwright CI workflow');
console.log('CURIOID '+version+': PASS ('+checks+' checks; '+all.length+' public files, '+htmls.length+' HTML, '+js.length+' JS, '+sri+' SRI, '+csp+' CSP, '+EXPECT.root+'+'+EXPECT.hypno+' worker hashes)');
