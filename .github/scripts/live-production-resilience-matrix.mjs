#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
const require=createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON||path.join(process.cwd(),'package.json'));
const {chromium}=require('playwright');
const origin=new URL(process.argv[2]||'https://stelioswinters.github.io/');
const isCanonicalProduction=origin.protocol==='https:'&&origin.origin==='https://stelioswinters.github.io'&&origin.pathname==='/';
const isIsolatedLocalPreview=origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&origin.port==='4321'&&origin.pathname==='/';
if(!isCanonicalProduction&&!isIsolatedLocalPreview)throw new Error('Only the canonical production Pages root or the isolated local root preview at 127.0.0.1:4321 is allowed.');
const out=path.resolve(process.env.CURIOID_RESILIENCE_OUTPUT_DIR||'production-resilience-matrix');await fs.mkdir(out,{recursive:true});
const focusIds=['devtoys','food-alchemy','curioid-exchange','idea-tumbler','aether-os','sandbox-os','echonoise-os','dark-looper','kineta-hyperion','texture-press','contact-sheet','missing-minutes','unreturned-doors','umbra-os'];
const profiles=[
{id:'maximum-stress-mobile',width:320,height:568,dpr:2,mobile:true,touch:true,scheme:'dark',motion:'reduce',cpu:6,latency:250,down:32768,up:16384,resize:true,keyboard:true,inputs:true},
{id:'constrained-mobile',width:390,height:844,dpr:3,mobile:true,touch:true,scheme:'light',motion:'no-preference',cpu:4,latency:120,down:131072,up:65536,resize:true,keyboard:true,inputs:true},
{id:'tablet-mixed',width:768,height:1024,dpr:2,mobile:false,touch:true,scheme:'dark',motion:'no-preference',cpu:2,latency:60,down:524288,up:262144,resize:true,keyboard:false,inputs:false},
{id:'light-desktop',width:1920,height:1080,dpr:1,mobile:false,touch:false,scheme:'light',motion:'reduce',cpu:1,latency:0,down:0,up:0,resize:false,keyboard:false,inputs:false}
];
const report={site:origin.href,target:isIsolatedLocalPreview?'isolated local production-build preview':'canonical production',testedAt:new Date().toISOString(),method:'Read-only isolated browser contexts; CPU/network/media/viewport emulation; keyboard and inert HTML-shaped input probes; no submits, uploads or persistent writes.',manifestApps:0,expected:0,completed:0,passed:0,failed:0,findings:[],warnings:[],profiles:[],inputProbes:[],keyboardSweeps:[],resizeSweeps:[],durationMs:0};
const started=Date.now();let browser;
function fail(profile,app,layer,message,evidence){report.failed++;report.findings.push({profile,app,layer,message:String(message).slice(0,800),evidence:evidence||null});}
function warn(profile,app,message,evidence){report.warnings.push({profile,app,message,evidence:evidence||null});}
async function inspect(page){return page.evaluate(()=>{
 const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>.01;};
 const width=document.documentElement.clientWidth;
 const overflow=Array.from(document.querySelectorAll('body *')).filter(visible).map(e=>{
  const r=e.getBoundingClientRect();if(r.right<=width+1||r.width<1)return null;
  let p=e.parentElement;while(p&&p!==document.body){if(['auto','scroll','hidden','clip'].includes(getComputedStyle(p).overflowX))return null;p=p.parentElement;}
  return {tag:e.tagName.toLowerCase(),id:e.id||'',right:Math.round(r.right),width:Math.round(r.width)};
 }).filter(Boolean).slice(0,8);
 const imgs=Array.from(document.images).filter(visible);
 const canvases=Array.from(document.querySelectorAll('canvas')).map((canvas,index)=>{
  const rect=canvas.getBoundingClientRect(),backingWidth=Number(canvas.width)||0,backingHeight=Number(canvas.height)||0;
  const pixels=backingWidth*backingHeight,ancestors=[];
  let parent=canvas;
  for(let depth=0;parent&&parent!==document.documentElement&&depth<6;depth++,parent=parent.parentElement){
   const style=getComputedStyle(parent);
   ancestors.push({tag:parent.tagName.toLowerCase(),id:parent.id||'',className:typeof parent.className==='string'?parent.className.slice(0,120):'',hidden:Boolean(parent.hidden),ariaHidden:parent.getAttribute('aria-hidden'),display:style.display,visibility:style.visibility,opacity:style.opacity});
  }
  const style=getComputedStyle(canvas);
  return {index,id:canvas.id||'',className:typeof canvas.className==='string'?canvas.className.slice(0,120):'',ariaLabel:canvas.getAttribute('aria-label')||'',backingWidth,backingHeight,cssWidth:Math.round(rect.width),cssHeight:Math.round(rect.height),display:style.display,visibility:style.visibility,offsetParent:Boolean(canvas.offsetParent),hidden:Boolean(canvas.hidden),backingPixels:pixels,rgbaMiB:Number((pixels*4/1048576).toFixed(2)),ancestors};
 });
 const canvasPixels=canvases.reduce((sum,item)=>sum+item.backingPixels,0);
 const resources=performance.getEntriesByType('resource');
 const sameOriginResources=resources.filter(entry=>{try{return new URL(entry.name,location.href).origin===location.origin;}catch{return false;}});
 const longTasks=performance.getEntriesByType('longtask');
 const imagePixels=imgs.reduce((sum,image)=>sum+Math.max(0,Number(image.naturalWidth)||0)*Math.max(0,Number(image.naturalHeight)||0),0);
 return {title:document.title||'',bodyChars:(document.body?.innerText||'').trim().length,nodes:document.getElementsByTagName('*').length,
  controls:Array.from(document.querySelectorAll('button,[role="button"],input,select,textarea,a[href]')).filter(visible).length,
  brokenImages:imgs.filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.currentSrc||i.src).slice(0,6),
  width,scrollWidth:document.documentElement.scrollWidth,overflow,
  canvas:{count:canvases.length,backingPixels:canvasPixels,rgbaMiB:Number((canvasPixels*4/1048576).toFixed(2)),surfaces:canvases.slice(0,40)},
  media:{audioElements:document.querySelectorAll('audio').length,videoElements:document.querySelectorAll('video').length,playing:Array.from(document.querySelectorAll('audio,video')).filter(item=>!item.paused&&!item.ended).length},
  images:{visibleCount:imgs.length,decodedPixelSurfaceMiB:Number((imagePixels*4/1048576).toFixed(2))},
  resources:{count:resources.length,sameOriginCount:sameOriginResources.length,transferBytes:sameOriginResources.reduce((sum,item)=>sum+(Number(item.transferSize)||0),0),encodedBytes:sameOriginResources.reduce((sum,item)=>sum+(Number(item.encodedBodySize)||0),0),decodedBytes:sameOriginResources.reduce((sum,item)=>sum+(Number(item.decodedBodySize)||0),0)},
  longTasks:{count:longTasks.length,totalDurationMs:Number(longTasks.reduce((sum,item)=>sum+(Number(item.duration)||0),0).toFixed(1)),maxDurationMs:longTasks.length?Number(Math.max(...longTasks.map(item=>Number(item.duration)||0)).toFixed(1)):0},
  browserMemory:performance.memory?{usedJSHeapSize:Number(performance.memory.usedJSHeapSize)||null,totalJSHeapSize:Number(performance.memory.totalJSHeapSize)||null,jsHeapSizeLimit:Number(performance.memory.jsHeapSizeLimit)||null}:null,
  reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,dark:matchMedia('(prefers-color-scheme: dark)').matches};
});}
// CURIOID_FRAME_OWNER_TRACE_V1: capture real iframe ownership and per-document burdens on known frame-heavy apps.
async function inspectFrameInventory(page){
 const frames=page.frames();
 return Promise.all(frames.map(async(frame,index)=>{
  const item={index,main:frame===page.mainFrame(),url:frame.url(),name:frame.name(),parentUrl:frame.parentFrame()?.url()||null,document:null,owner:null};
  try{
   item.document=await frame.evaluate(()=>({
    title:document.title||'',
    nodes:document.getElementsByTagName('*').length,
    bodyChars:(document.body?.innerText||'').trim().length,
    canvases:Array.from(document.querySelectorAll('canvas')).map(canvas=>({id:canvas.id||'',className:typeof canvas.className==='string'?canvas.className.slice(0,100):'',width:Number(canvas.width)||0,height:Number(canvas.height)||0,cssWidth:Math.round(canvas.getBoundingClientRect().width),cssHeight:Math.round(canvas.getBoundingClientRect().height)})).slice(0,12)
   }));
  }catch(e){item.documentError=String(e?.message||e).slice(0,180);}
  if(!item.main){
   try{
    const owner=await frame.frameElement();
    item.owner=await owner.evaluate(element=>{
     const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
     return {tag:element.tagName.toLowerCase(),id:element.id||'',className:typeof element.className==='string'?element.className.slice(0,160):'',title:element.getAttribute('title')||'',src:element.getAttribute('src')||'',srcdocPresent:element.hasAttribute('srcdoc'),sandboxPresent:element.hasAttribute('sandbox'),sandbox:element.getAttribute('sandbox'),ariaHidden:element.getAttribute('aria-hidden'),hidden:Boolean(element.hidden),cssWidth:Math.round(rect.width),cssHeight:Math.round(rect.height),display:style.display,visibility:style.visibility,opacity:style.opacity};
    });
   }catch(e){item.ownerError=String(e?.message||e).slice(0,180);}
  }
  return item;
 }));
}
async function readCdpSnapshot(cdp){
 const packet=await cdp.send('Performance.getMetrics').catch(()=>({metrics:[]}));
 const values=Object.fromEntries((packet.metrics||[]).map(item=>[item.name,item.value]));
 const dom=await cdp.send('Memory.getDOMCounters').catch(()=>null);
 const bytes=name=>Number.isFinite(values[name])?Math.round(values[name]):null;
 const milliseconds=name=>Number.isFinite(values[name])?Number((values[name]*1000).toFixed(1)):null;
 return {source:'Chromium CDP Performance.getMetrics / Memory.getDOMCounters',jsHeapUsedBytes:bytes('JSHeapUsedSize'),jsHeapTotalBytes:bytes('JSHeapTotalSize'),domNodes:dom?.nodes??bytes('Nodes'),documents:dom?.documents??bytes('Documents'),jsEventListeners:dom?.jsEventListeners??bytes('JSEventListeners'),scriptDurationMs:milliseconds('ScriptDuration'),taskDurationMs:milliseconds('TaskDuration'),layoutDurationMs:milliseconds('LayoutDuration'),layoutCount:bytes('LayoutCount'),recalcStyleCount:bytes('RecalcStyleCount')};
}
async function inertInputProbe(page,pid,appId){
 const fields=page.locator('input[type="text"]:visible,input[type="search"]:visible,input[type="url"]:visible,input[type="email"]:visible,input[type="tel"]:visible,input[type="password"]:visible,textarea:visible');
 const count=Math.min(await fields.count(),4),mark='curioid-probe-'+pid+'-'+appId;
 const payload='<svg id="'+mark+'" data-curioid-probe="'+mark+'"></svg><img data-curioid-probe="'+mark+'" src="x"> "quotes" & 雪🌌 CURIOID_BOUNDARY';
 let tested=0;
 for(let i=0;i<count;i++){
  const field=fields.nth(i),original=await field.inputValue().catch(()=> '');
  try{
   await field.fill(payload,{timeout:3500});await page.waitForTimeout(60);
   const injected=await page.locator('[data-curioid-probe="'+mark+'"]').count();
   if(injected)return {tested:tested+1,injected,failure:'HTML-shaped input was interpreted as live DOM.'};
   tested++;
  }catch(e){return {tested,failure:'Input could not be exercised safely: '+String(e?.message||e).slice(0,200)};}
  finally{await field.fill(original).catch(()=>{});}
 }
 return {tested,injected:0,failure:null};
}
async function runOne(p,app,kind){
 const context=await browser.newContext({viewport:{width:p.width,height:p.height},deviceScaleFactor:p.dpr,isMobile:p.mobile,hasTouch:p.touch,colorScheme:p.scheme,reducedMotion:p.motion,serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(7000);
 const errors=[],consoleErrors=[],failedRequests=[],retired=[];
 page.on('pageerror',e=>errors.push(String(e?.stack||e?.message||e).slice(0,600)));
 page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text().slice(0,350));});
 page.on('requestfailed',r=>{const e=r.failure()?.errorText||'';if(!/net::ERR_ABORTED/i.test(e)){try{if(new URL(r.url()).origin===origin.origin)failedRequests.push({path:new URL(r.url()).pathname,error:e});}catch{}}});
 page.on('request',r=>{try{const u=new URL(r.url());if(u.hostname==='stelioswinters.com'||u.hostname.endsWith('.stelioswinters.com'))retired.push(u.href);}catch{}});
 const began=Date.now();let response=null,metrics=null,routeError=null,loadTimeout=false,cdp=null;const cdpSnapshots={before:null,activeBeforeGC:null,active:null,afterExit:null,retainedHeapDeltaBytes:null,activeGcDeltaBytes:null};
 try{
  cdp=await context.newCDPSession(page);await cdp.send('Performance.enable').catch(()=>{});await cdp.send('HeapProfiler.enable').catch(()=>{});await cdp.send('Emulation.setCPUThrottlingRate',{rate:p.cpu});await cdp.send('HeapProfiler.collectGarbage').catch(()=>{});cdpSnapshots.before=await readCdpSnapshot(cdp);
  if(p.latency){await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:p.latency,downloadThroughput:p.down,uploadThroughput:p.up,connectionType:p.id==='maximum-stress-mobile'?'cellular3g':'cellular4g'});}
  response=await page.goto(app.route,{waitUntil:'domcontentloaded',timeout:40000});
  if(!response||response.status()!==200)routeError='Expected HTTP 200; received '+(response?response.status():'no response');
  await page.waitForLoadState('load',{timeout:9000}).catch(()=>{loadTimeout=true;});await page.waitForTimeout(150);metrics=await inspect(page);cdpSnapshots.activeBeforeGC=await readCdpSnapshot(cdp);await cdp.send('HeapProfiler.collectGarbage').catch(()=>{});await page.waitForTimeout(50).catch(()=>{});cdpSnapshots.active=await readCdpSnapshot(cdp);if(cdpSnapshots.before?.jsHeapUsedBytes!=null&&cdpSnapshots.active?.jsHeapUsedBytes!=null)cdpSnapshots.activeGcDeltaBytes=cdpSnapshots.active.jsHeapUsedBytes-cdpSnapshots.before.jsHeapUsedBytes;const frameInventory=['curioids','museum-almost','hypnograft','sandbox-os','dead-interface'].includes(app.id)?await inspectFrameInventory(page):null;
  if(metrics.bodyChars<24)routeError||='Page body is unexpectedly empty.';
  if(!metrics.title.trim())routeError||='Document title is empty.';
  if(p.width<=390&&metrics.overflow.length)fail(p.id,app.id,'responsive-overflow','Visible content extends past mobile viewport outside a scroll container.',metrics.overflow);
  if(errors.length)fail(p.id,app.id,'runtime','Uncaught JavaScript error(s).',errors.slice(0,4));
  const csp=consoleErrors.filter(x=>/content security policy|violates the following directive|refused to (?:load|execute|connect)/i.test(x));
  if(csp.length)fail(p.id,app.id,'csp','Enforced CSP/resource-policy error.',csp.slice(0,4));
  if(failedRequests.length)fail(p.id,app.id,'network','Same-origin resources failed.',failedRequests.slice(0,5));
  if(retired.length)fail(p.id,app.id,'retired-domain','Request to retired custom domain.',retired.slice(0,3));
  if(routeError)fail(p.id,app.id,'route',routeError,{status:response?.status()||null,metrics});
  if(metrics.brokenImages.length)warn(p.id,app.id,'Broken visible images observed.',metrics.brokenImages);
  if(loadTimeout)warn(p.id,app.id,'Load event exceeded nine seconds after DOMContentLoaded.',{elapsed:Date.now()-began});
  if(p.keyboard){
   for(let i=0;i<18;i++)await page.keyboard.press('Tab').catch(()=>{});
   for(let i=0;i<6;i++)await page.keyboard.press('Shift+Tab').catch(()=>{});
   const k=await page.evaluate(()=>({tag:document.activeElement?.tagName||'',visible:Boolean(document.activeElement&&(document.activeElement.getClientRects().length||document.activeElement===document.body)),bodyChars:(document.body?.innerText||'').trim().length}));
   report.keyboardSweeps.push({profile:p.id,app:app.id,...k});
   if(!k.visible||k.bodyChars<24)fail(p.id,app.id,'keyboard','Keyboard traversal lost visible focus or usable content.',k);
  }
  if(p.resize){
   const samples=[];
   for(const width of [320,360,390,430,768,1024,1365,1920,p.width]){
    await page.setViewportSize({width,height:Math.max(568,Math.round(width*.72))});await page.waitForTimeout(55);
    const m=await page.evaluate(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,title:document.title}));
    samples.push(m);if(width<=390&&m.scrollWidth>m.width+2)fail(p.id,app.id,'resize-overflow','Viewport resize to '+width+'px created document overflow.',m);
   }
   report.resizeSweeps.push({profile:p.id,app:app.id,samples});await page.setViewportSize({width:p.width,height:p.height});
  }
  if(p.inputs&&['devtoys','food-alchemy','curioid-exchange','aether-os'].includes(app.id)){
   const probe=await inertInputProbe(page,p.id,app.id);report.inputProbes.push({profile:p.id,app:app.id,...probe});
   if(probe.failure)fail(p.id,app.id,'input-boundary',probe.failure,probe);
  }
  const hasFinding=report.findings.some(f=>f.profile===p.id&&f.app===app.id);
  if(!routeError&&!errors.length&&!failedRequests.length&&!retired.length&&!hasFinding)report.passed++;
  report.completed++;
  if(hasFinding||routeError||errors.length||failedRequests.length||retired.length)await page.screenshot({path:path.join(out,p.id+'-'+app.id+'.png')}).catch(()=>{});
  await page.goto('about:blank',{waitUntil:'domcontentloaded',timeout:12000}).catch(()=>null);
  await cdp.send('HeapProfiler.collectGarbage').catch(()=>{});
  await page.waitForTimeout(75).catch(()=>{});
  cdpSnapshots.afterExit=await readCdpSnapshot(cdp);
  if(cdpSnapshots.before?.jsHeapUsedBytes!=null&&cdpSnapshots.afterExit?.jsHeapUsedBytes!=null)cdpSnapshots.retainedHeapDeltaBytes=cdpSnapshots.afterExit.jsHeapUsedBytes-cdpSnapshots.before.jsHeapUsedBytes;
  report.profiles.push({profile:p.id,app:app.id,kind,status:response?.status()||null,elapsedMs:Date.now()-began,metrics,cdp:cdpSnapshots,frameInventory,consoleErrors:consoleErrors.length,runtimeErrors:errors.length,failedRequests:failedRequests.length,routeError});
 }catch(e){
  fail(p.id,app.id,'harness',String(e?.stack||e?.message||e));report.completed++;
  report.profiles.push({profile:p.id,app:app.id,kind,elapsedMs:Date.now()-began,error:String(e?.message||e).slice(0,500),metrics,cdp:cdpSnapshots});
 }finally{await cdp?.detach().catch(()=>{});await context.close().catch(()=>{});}
}
try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage','--mute-audio']});
 const res=await fetch(new URL('/app-thumbnails/manifest.json',origin),{
  headers:{Accept:'application/json','User-Agent':'CURIOID-Resilience-Matrix/1.0 (+https://stelioswinters.github.io/)'},
  signal:AbortSignal.timeout(20000)
 });
 if(res.status===429){
  report.auditStatus='BLOCKED_RATE_LIMITED';
  report.blockedByRateLimit={
   status:429,url:res.url||new URL('/app-thumbnails/manifest.json',origin).href,
   retryAfter:res.headers.get('retry-after'),cfRay:res.headers.get('cf-ray'),
   server:res.headers.get('server'),cfCacheStatus:res.headers.get('cf-cache-status')
  };
  throw new Error('Production resilience matrix stopped at the first HTTP 429; no app profiles were started.');
 }
 if(!res.ok)throw new Error('Manifest HTTP '+res.status);
 const manifest=await res.json();if(!Array.isArray(manifest)||manifest.length!==59)throw new Error('Expected 59 manifest apps.');
 const focus=focusIds.map(id=>manifest.find(a=>a.id===id)).filter(Boolean).map(a=>({...a,route:new URL(a.route,origin).href}));
 if(focus.length!==focusIds.length)throw new Error('Missing focus IDs: '+focusIds.filter(id=>!manifest.some(a=>a.id===id)).join(', '));
 const all=manifest.map(a=>({...a,route:new URL(a.route,origin).href}));report.manifestApps=all.length;
 const plan=[{p:profiles[0],apps:focus,kind:'focus-14'},{p:profiles[1],apps:focus,kind:'focus-14'},{p:profiles[2],apps:focus,kind:'focus-14'},{p:profiles[3],apps:all,kind:'all-59'}];
 report.expected=plan.reduce((n,x)=>n+x.apps.length,0);
 for(const scenario of plan){for(const app of scenario.apps)await runOne(scenario.p,app,scenario.kind);console.log('PROFILE '+scenario.p.id+': '+scenario.apps.length+' routes; '+report.passed+' passed; '+report.failed+' failed.');}
}catch(error){
 if(report.auditStatus!=='BLOCKED_RATE_LIMITED'){
  report.auditStatus='HARNESS_FAILED';
  report.harnessError=String(error?.stack||error?.message||error).slice(0,1600);
 }
 console.error('CURIOID RESILIENCE MATRIX: '+report.auditStatus+'; '+(report.blockedByRateLimit?'HTTP 429 at '+report.blockedByRateLimit.url:report.harnessError||'unknown harness error'));
}finally{if(browser)await browser.close().catch(()=>{});}
report.durationMs=Date.now()-started;
const desktopSnapshots=report.profiles.filter(item=>item.kind==='all-59'&&item.cdp?.active?.jsHeapUsedBytes!=null);
const heapRanking=[...desktopSnapshots].sort((a,b)=>b.cdp.active.jsHeapUsedBytes-a.cdp.active.jsHeapUsedBytes).slice(0,8).map(item=>({app:item.app,heapMiB:Number((item.cdp.active.jsHeapUsedBytes/1048576).toFixed(1)),retainedDeltaMiB:item.cdp.retainedHeapDeltaBytes==null?null:Number((item.cdp.retainedHeapDeltaBytes/1048576).toFixed(1))}));
const canvasRanking=[...report.profiles.filter(item=>item.kind==='all-59'&&Number.isFinite(item.metrics?.canvas?.rgbaMiB))].sort((a,b)=>b.metrics.canvas.rgbaMiB-a.metrics.canvas.rgbaMiB).slice(0,8).map(item=>({app:item.app,canvasCount:item.metrics.canvas.count,rgbaMiB:item.metrics.canvas.rgbaMiB}));
report.measurementCaveats=['CDP JS heap is a Chromium renderer JavaScript-heap measurement, not total browser/tab/process RAM or GPU memory.','Canvas RGBA values are backing-store lower-bound estimates; they exclude browser/GPU overhead, duplicate buffers, decoded images and compositor copies.','An active-page V8 garbage collection is requested before the retained active snapshot; activeBeforeGC is preserved to show transient startup allocations.',
 'The after-exit reading follows top-level navigation to about:blank and forced V8 garbage collection; it is not a full native app-close or real-device retention test.',
 'Canvas RGBA figures are potential surface-size estimates based on width × height × 4 bytes, not confirmed allocated backing memory. Contexts may be lazy and browser/GPU allocation is implementation-dependent.'];
report.summary={expected:report.expected,completed:report.completed,passed:report.passed,failed:report.failed,warnings:report.warnings.length,inputProbes:report.inputProbes.length,inputFields:report.inputProbes.reduce((n,x)=>n+(x.tested||0),0),keyboardSweeps:report.keyboardSweeps.length,resizeSweeps:report.resizeSweeps.length,cdpHeapSnapshots:desktopSnapshots.length,heapRanking,canvasRanking};
const summary=['# CURIOID independent production resilience matrix','',
'- Audit status: **'+(report.auditStatus||'COMPLETE')+'**',
'- Blocked by production rate limit: **'+(report.blockedByRateLimit?'yes':'no')+'**',
'- Rate-limit evidence: **'+(report.blockedByRateLimit?JSON.stringify(report.blockedByRateLimit):'none')+'**',
'- Canonical production origin: **'+origin.href+'**',
'- Profiles: **4**, ordered maximum-stress mobile → constrained mobile → tablet → light desktop.',
'- App checks: **'+report.completed+' / '+report.expected+'**; passed: **'+report.passed+'**; failed: **'+report.failed+'**; warnings: **'+report.warnings.length+'**.',
'- Inert HTML-shaped input probes: **'+report.summary.inputProbes+'** across **'+report.summary.inputFields+'** fields.',
'- Keyboard sweeps: **'+report.summary.keyboardSweeps+'**; resize sweeps: **'+report.summary.resizeSweeps+'**.',
'- Duration: **'+report.durationMs+' ms**.',
'- Profiles vary CPU 6x/4x/2x/1x, mobile/tablet/desktop, touch, dark/light, reduced motion and network throttling.',
'- Chromium CDP heap + DOM snapshots captured before route load, while active and after navigating away / requesting garbage collection.',
'- Canvas dimensions, backing-pixel estimates, visible decoded-image pixel estimates, same-origin resource timing and long-task timing are recorded per app.',
'- CDP heap is JavaScript heap only; canvas RGBA is a lower-bound estimate. Neither is labelled as total RAM.',
'- No production writes, form submissions, uploads or account actions; service workers blocked; fresh context per app.'];
summary.push('- Valid desktop Chromium heap snapshots: **'+report.summary.cdpHeapSnapshots+' / '+report.manifestApps+'**; see per-app before/active/after-exit values in report.json.');
if(report.summary.heapRanking.length)summary.push('','## Highest active JavaScript-heap snapshots (desktop profile)',...report.summary.heapRanking.map(item=>'- **'+item.app+'**: '+item.heapMiB+' MiB heap; post-exit delta '+(item.retainedDeltaMiB==null?'unavailable':item.retainedDeltaMiB+' MiB')+'.'));
if(report.summary.canvasRanking.length)summary.push('','## Largest canvas backing-store estimates (desktop profile)',...report.summary.canvasRanking.map(item=>'- **'+item.app+'**: '+item.canvasCount+' canvas(es), '+item.rgbaMiB+' MiB RGBA lower-bound.'));
summary.push('','## Measurement limitations',...report.measurementCaveats.map(item=>'- '+item));
if(report.findings.length)summary.push('','## Findings',...report.findings.map(f=>'- ['+f.profile+' / '+f.app+' / '+f.layer+'] '+f.message));
if(report.warnings.length)summary.push('','## Warnings',...report.warnings.slice(0,60).map(w=>'- ['+w.profile+' / '+w.app+'] '+w.message));
await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));await fs.writeFile(path.join(out,'summary.md'),summary.join('\n')+'\n');
if(process.env.GITHUB_STEP_SUMMARY)await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,summary.join('\n')+'\n');
console.log(summary.join('\n'));
if(report.failed||report.completed!==report.expected)process.exitCode=1;
