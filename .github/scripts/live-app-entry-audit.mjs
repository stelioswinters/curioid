#!/usr/bin/env node
import path from 'node:path';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON || path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
let baseUrl = (process.argv[2] || 'https://stelioswinters.com/curioid/').replace(/\/?$/, '/');
const mirrorBaseUrl = 'https://curioid.pages.dev/curioid/';
let mirrorReleaseAligned = false;

const out = path.resolve(process.env.AUDIT_OUTPUT_DIR || 'qa-live-app-entry');
const screenshotDir = path.join(out, 'screenshots');
await mkdir(out, { recursive: true });
await mkdir(screenshotDir, { recursive: true });
function msg(e) { return String(e && e.message || e).replace(/\s+/g, ' ').slice(0, 500); }

async function inspect(page) {
  return page.evaluate(function () {
    function visible(el) {
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return r.width>2&&r.height>2&&s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>.01;
    }
    const body=(document.body&&document.body.innerText||'').trim();
    const controls=Array.from(document.querySelectorAll('button:not([disabled]),[role="button"]:not([aria-disabled="true"]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),a[href],[contenteditable="true"]')).filter(visible);
    const canvases=Array.from(document.querySelectorAll('canvas')).filter(visible);
    const frames=Array.from(document.querySelectorAll('iframe')).filter(visible);
    const svgs=Array.from(document.querySelectorAll('svg')).filter(visible);
    const headings=Array.from(document.querySelectorAll('h1,h2,[role="heading"]')).filter(visible);
    const labels=controls.slice(0,25).map(function(el){return (el.innerText||el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.getAttribute('title')||el.value||el.tagName).trim().replace(/\s+/g,' ').slice(0,90);});
    function accessibleName(el){
      const direct=(el.getAttribute('aria-label')||el.getAttribute('title')||el.getAttribute('alt')||el.getAttribute('placeholder')||'').trim();
      if(direct)return direct;
      const refs=(el.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean);
      if(refs.length){const value=refs.map(function(id){return document.getElementById(id)?.innerText||'';}).join(' ').trim();if(value)return value;}
      if(el.labels&&el.labels.length){const value=Array.from(el.labels).map(function(label){return label.innerText||'';}).join(' ').trim();if(value)return value;}
      return String(el.innerText||el.textContent||el.value||'').trim();
    }
    const unnamedControls=controls.filter(function(el){return !accessibleName(el);}).slice(0,20).map(function(el){
      return {tag:el.tagName.toLowerCase(),id:el.id||'',type:el.type||'',role:el.getAttribute('role')||'',className:String(el.className||'').slice(0,100)};
    });
    const idCounts=new Map();
    document.querySelectorAll('[id]').forEach(function(el){if(el.id)idCounts.set(el.id,(idCounts.get(el.id)||0)+1);});
    const duplicateIds=Array.from(idCounts.entries()).filter(function(entry){return entry[1]>1;}).slice(0,20).map(function(entry){return {id:entry[0],count:entry[1]};});
    /* CURIOID_AUDIT_EVIDENCE_CLASSIFICATION_V1
       WCAG 2.2 SC 2.5.8: a sub-24px target is not automatically a failure.
       Apply the spacing exception's centred 12px exclusion circle; retain
       inline and native user-agent exceptions as review-only candidates. */
    const targetMeasurements=controls.map(function(el){
      const r=el.getBoundingClientRect();
      return {element:el,left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        cx:(r.left+r.right)/2,cy:(r.top+r.bottom)/2,width:r.width,height:r.height,
        small:r.width>0&&r.height>0&&(r.width<24||r.height<24)};
    });
    function hasTargetSpacingException(candidate){
      for(const other of targetMeasurements){
        if(other===candidate)continue;
        if(other.element.contains(candidate.element)||candidate.element.contains(other.element))continue;
        if(other.small){
          if(Math.hypot(candidate.cx-other.cx,candidate.cy-other.cy)<24)return false;
        }else{
          const nearestX=Math.max(other.left,Math.min(candidate.cx,other.right));
          const nearestY=Math.max(other.top,Math.min(candidate.cy,other.bottom));
          if(Math.hypot(candidate.cx-nearestX,candidate.cy-nearestY)<12)return false;
        }
      }
      return true;
    }
    const smallTargets=[],smallTargetReviews=[];
    targetMeasurements.filter(function(item){return item.small;}).forEach(function(item){
      const el=item.element,style=getComputedStyle(el);
      const inlineException=style.display==='inline'&&el.tagName==='A'&&Boolean(el.closest('p,li,blockquote,figcaption,dd,dt'));
      const nativeControlException=el.tagName==='INPUT'&&/^(checkbox|radio)$/.test(String(el.type||''))&&style.appearance==='auto';
      const spacingException=hasTargetSpacingException(item);
      const evidence={tag:el.tagName.toLowerCase(),id:el.id||'',name:accessibleName(el).slice(0,70),
        width:Math.round(item.width),height:Math.round(item.height),
        exceptions:[inlineException?'inline-context candidate':'',nativeControlException?'native user-agent control':'',spacingException?'WCAG spacing exception':''].filter(Boolean)};
      if(inlineException||nativeControlException||spacingException)smallTargetReviews.push(evidence);
      else smallTargets.push(evidence);
    });
    const smallTargetCount=smallTargets.length;
    const smallTargetReviewCount=smallTargetReviews.length;
    const unlabeledFormControls=Array.from(document.querySelectorAll('input:not([type="hidden"]),select,textarea')).filter(visible).filter(function(el){return !accessibleName(el);}).length;
    const localImageEvidence=Array.from(document.images).filter(function(img){
      if(!visible(img))return false;
      const src=img.currentSrc||img.src;
      try{return Boolean(src)&&new URL(src,location.href).origin===location.origin;}catch(_){return false;}
    });
    const broken=localImageEvidence.filter(function(img){return img.complete&&img.naturalWidth===0;})
      .map(function(img){return img.currentSrc||img.src;}).slice(0,10);
    const pendingLocalImages=localImageEvidence.filter(function(img){return !img.complete;})
      .map(function(img){return img.currentSrc||img.src;}).slice(0,10);

    const resources=(performance.getEntriesByType('resource')||[]).filter(function(entry){try{return new URL(entry.name,location.href).origin===location.origin;}catch(_){return false;}});
    const groups=new Map();resources.forEach(function(entry){groups.set(entry.name,(groups.get(entry.name)||0)+1);});
    const duplicateResources=Array.from(groups.entries()).filter(function(entry){return entry[1]>1;}).slice(0,10).map(function(entry){let pathname=entry[0];try{pathname=new URL(entry[0]).pathname;}catch(_){}return {path:pathname,count:entry[1]};});
    const slowResources=resources.filter(function(entry){return entry.duration>1500;}).sort(function(a,b){return b.duration-a.duration;}).slice(0,8).map(function(entry){
      let pathname=entry.name;try{pathname=new URL(entry.name).pathname;}catch(_){}
      return {path:pathname,durationMs:Math.round(entry.duration),transferBytes:entry.transferSize||0,initiator:entry.initiatorType||'',
        dnsMs:Math.round(Math.max(0,(entry.domainLookupEnd||0)-(entry.domainLookupStart||0))),
        connectMs:Math.round(Math.max(0,(entry.connectEnd||0)-(entry.connectStart||0))),
        ttfbMs:Math.round(Math.max(0,(entry.responseStart||0)-(entry.requestStart||0))),
        downloadMs:Math.round(Math.max(0,(entry.responseEnd||0)-(entry.responseStart||0)))};
    });
    const observedPerformance=window.__curioidCspCapture&&window.__curioidCspCapture.performance||{};
    const lcp=observedPerformance.lcp?.length?observedPerformance.lcp:(performance.getEntriesByType('largest-contentful-paint')||[]);
    const shifts=observedPerformance.layoutShifts?.length?observedPerformance.layoutShifts:(performance.getEntriesByType('layout-shift')||[]);
    const cls=shifts.filter(function(entry){return !entry.hadRecentInput;}).reduce(function(sum,entry){return sum+(entry.value||0);},0);
    const layoutShiftAttributions=shifts.filter(function(entry){return !entry.hadRecentInput;})
      .sort(function(a,b){return (b.value||0)-(a.value||0);}).slice(0,8).map(function(entry){
        return {
          startTimeMs:Math.round(entry.startTime||0),value:Number((entry.value||0).toFixed(4)),
          sources:(entry.sources||[]).slice(0,6).map(function(source){return {
            element:source.element||null,previousRect:source.previousRect||null,currentRect:source.currentRect||null
          };})
        };
      });
    const eventEntries=observedPerformance.eventTiming?.length?observedPerformance.eventTiming:(performance.getEntriesByType('event')||[]);
    const interactionDurations=new Map();
    eventEntries.forEach(function(entry){
      const id=entry.interactionId||0;
      if(id>0&&Number.isFinite(entry.duration))interactionDurations.set(id,Math.max(interactionDurations.get(id)||0,entry.duration));
    });
    const interactions=Array.from(interactionDurations.values()).sort(function(a,b){return a-b;});
    const p75=interactions.length?interactions[Math.min(interactions.length-1,Math.ceil(interactions.length*.75)-1)]:null;
    const animationFrames=(observedPerformance.longAnimationFrames?.length?observedPerformance.longAnimationFrames:(performance.getEntriesByType('long-animation-frame')||[])).sort(function(a,b){return b.duration-a.duration;});
    const longFrameAttribution={firstParty:0,cloudflareEdge:0,thirdParty:0,mixed:0,unattributed:0,blockingFirstParty:0};
    animationFrames.forEach(function(frame){
      const sources=Array.from(frame.scripts||[]).map(function(script){return script.sourceURL||script.invoker||'';}).filter(Boolean);
      let appScript=false,edgeScript=false,externalScript=false;
      sources.forEach(function(source){
        try{
          const url=new URL(source,location.href);
          if(/\/cdn-cgi\//i.test(url.pathname)){edgeScript=true;return;}
          if(url.origin===location.origin&&url.pathname.startsWith('/curioid/'))appScript=true;
          else if(url.origin!==location.origin)externalScript=true;
        }catch(_){}
      });
      if(appScript&&edgeScript)longFrameAttribution.mixed++;
      else if(edgeScript)longFrameAttribution.cloudflareEdge++;
      else if(appScript)longFrameAttribution.firstParty++;
      else if(externalScript)longFrameAttribution.thirdParty++;
      else longFrameAttribution.unattributed++;
      if(appScript&&(Number(frame.blockingDuration)||0)>=50)longFrameAttribution.blockingFirstParty++;
    });
    const worstFrames=animationFrames.slice(0,5).map(function(frame){
      return {durationMs:Math.round(frame.duration||0),blockingMs:Math.round(frame.blockingDuration||0),
        scripts:(frame.scripts||[]).slice(0,4).map(function(script){return {source:script.sourceURL||'',function:script.sourceFunctionName||'',invoker:script.invoker||'',
          durationMs:Math.round(script.duration||0),forcedLayoutMs:Math.round(script.forcedStyleAndLayoutDuration||0)};})};
    });
    const navigation=performance.getEntriesByType('navigation')[0]||null;
    // Browser memory is reported as an optional measurement, never guessed.
    // Chromium exposes performance.memory in some environments; other browsers
    // return null. Canvas bytes are only the minimum RGBA backing-store estimate,
    // not GPU allocation or total process RAM.
    const rawHeap = performance.memory && typeof performance.memory.usedJSHeapSize === 'number'
      ? performance.memory
      : null;
    const jsHeapUsedBytes = rawHeap ? rawHeap.usedJSHeapSize : null;
    const jsHeapTotalBytes = rawHeap && typeof rawHeap.totalJSHeapSize === 'number'
      ? rawHeap.totalJSHeapSize : null;
    const jsHeapLimitBytes = rawHeap && typeof rawHeap.jsHeapSizeLimit === 'number'
      ? rawHeap.jsHeapSizeLimit : null;
    const canvasSurfaceRgbaBytesLowerBound = canvases.reduce(function (sum, canvas) {
      return sum + Math.max(0, Number(canvas.width) || 0) * Math.max(0, Number(canvas.height) || 0) * 4;
    }, 0);
    const memoryInventory = {
      jsHeapUsedBytes: jsHeapUsedBytes,
      jsHeapTotalBytes: jsHeapTotalBytes,
      jsHeapLimitBytes: jsHeapLimitBytes,
      jsHeapUsedPercent: jsHeapUsedBytes != null && jsHeapLimitBytes > 0
        ? Number((jsHeapUsedBytes / jsHeapLimitBytes * 100).toFixed(2))
        : null,
      domNodeCount: document.getElementsByTagName('*').length,
      scriptElementCount: document.scripts.length,
      canvasCount: canvases.length,
      canvasSurfaceRgbaBytesLowerBound: canvasSurfaceRgbaBytesLowerBound,
      mediaElementCount: document.querySelectorAll('audio,video').length,
      iframeCount: frames.length
    };
    const performanceSummary={
      lcpMs:lcp.length?Math.round(lcp[lcp.length-1].startTime):null,cls:Number(cls.toFixed(4)),
      layoutShiftAttributions:layoutShiftAttributions,
      interactionP75Ms:p75==null?null:Math.round(p75),interactionSamples:interactions.length,eventTimingEntries:eventEntries.length,
      longAnimationFrameCount:animationFrames.length,blockingFrameCount:animationFrames.filter(function(frame){return (frame.blockingDuration||0)>=50;}).length,longFrameAttribution:longFrameAttribution,
      worstFrames:worstFrames,sameOriginResourceCount:resources.length,
      sameOriginTransferBytes:resources.reduce(function(sum,entry){return sum+(entry.transferSize||0);},0),
      renderBlockingResources:resources.filter(function(entry){return entry.renderBlockingStatus==='blocking';}).length,
      slowResources:slowResources,duplicateResources:duplicateResources,memory:memoryInventory,
      navigationMs:navigation?Math.round(navigation.duration):null,domContentLoadedMs:navigation?Math.round(navigation.domContentLoadedEventEnd):null
    };
    const viewportWidth=document.documentElement.clientWidth;
    const overflowElements=Array.from(document.querySelectorAll('body *')).filter(visible).map(function(el){
      const rect=el.getBoundingClientRect();if(rect.right<=viewportWidth+1||rect.width<1)return null;
      let parent=el.parentElement;while(parent&&parent!==document.body){if(['auto','scroll','hidden','clip'].includes(getComputedStyle(parent).overflowX))return null;parent=parent.parentElement;}
      const className=typeof el.className==='string'?el.className:(el.className&&el.className.baseVal)||'';
      return {tag:el.tagName.toLowerCase(),id:el.id||'',className:String(className).slice(0,120),left:Math.round(rect.left),right:Math.round(rect.right),width:Math.round(rect.width)};
    }).filter(Boolean).sort(function(a,b){return b.right-a.right;}).slice(0,12);
    return {title:document.title,url:location.href,viewportWidth:viewportWidth,documentWidth:document.documentElement.scrollWidth,
      horizontalOverflow:Math.max(0,document.documentElement.scrollWidth-viewportWidth),overflowElements:overflowElements,
      bodyChars:body.length,bodyPreview:body.slice(0,2000),heading:headings.length?headings[0].innerText.trim().slice(0,150):null,
      h1Count:document.querySelectorAll('h1').length,controls:controls.length,canvases:canvases.length,frames:frames.length,svgs:svgs.length,
      labels:labels,brokenLocalImages:broken,pendingLocalImageCount:pendingLocalImages.length,pendingLocalImages:pendingLocalImages,
      accessibility:{duplicateIds:duplicateIds,duplicateIdCount:Array.from(idCounts.values()).filter(function(count){return count>1;}).length,
        unnamedControlCount:unnamedControls.length,unnamedControls:unnamedControls,unlabeledFormControlCount:unlabeledFormControls,
        smallTargetCount:smallTargetCount,smallTargets:smallTargets,smallTargetReviewCount:smallTargetReviewCount,
        smallTargetReviews:smallTargetReviews,smallTargetRule:'WCAG 2.2 SC 2.5.8 with spacing, inline and native-control exception screening'},
      performance:{...performanceSummary,interactionSampleQuality:interactions.length>=10?'usable scripted sample':'limited scripted sample',fieldInpMeasured:false}};
  });
}
function isCloudflareChallenge(state) {
  const content = String((state && state.title) || '') + ' ' + String((state && state.bodyPreview) || '');
  return /just a moment|performing security verification|verify you are not a bot|checking your browser/i.test(content);
}
async function waitForCloudflareChallenge(page) {
  const initialState = await inspect(page);
  if (!isCloudflareChallenge(initialState)) {
    return { detected:false, resolved:true, waitMs:0, initialState:initialState };
  }
  const started = Date.now();
  await page.waitForFunction(function () {
    const content = String(document.title || '') + ' ' +
      String(document.body ? document.body.innerText : '').slice(0, 1200);
    return !/just a moment|performing security verification|verify you are not a bot|checking your browser/i.test(content);
  }, null, { timeout:15000 }).catch(function () {});
  await page.waitForLoadState('load', { timeout:10000 }).catch(function () {});
  await page.waitForTimeout(350);
  const state = await inspect(page);
  return {
    detected:true,
    resolved:!isCloudflareChallenge(state),
    waitMs:Date.now()-started,
    initialTitle:initialState.title,
    initialBodyPreview:String(initialState.bodyPreview || '').slice(0,500),
    initialState:state
  };
}
async function interactInLaunchedApp(page) {
  /* CURIOID_SAFE_INTERACTION_COVERAGE_V1 */
  const goal=3, preferred=/^(start|enter|launch|begin|play|open|continue|explore|next|try|load|draw|compose|resume|grow|add bloom|new|mix|record|render|new project|new game|excavate|mutate|stranger|weird|create|build|paint)\b/i;
  const unsafe=/\b(delete|remove|erase|reset|clear|wipe|logout|log out|quit|close app|close project|format|purchase|buy|subscribe|publish|send|payment|export|download|save file|submit|discard|cancel|share|restore|backup|import)\b/i;
  const origin=new URL(page.url()).origin,frames=[];
  for(const [index,frame] of page.frames().entries()){
    const main=frame===page.mainFrame();let url='';
    try{url=frame.url();const u=new URL(url);if(!main&&(u.origin!==origin||/\/cdn-cgi\//i.test(u.pathname)))continue;}catch{if(!main)continue;}
    try{
      const buttons=frame.locator('button:visible:not([disabled]):not([type="submit"]),[role="button"]:visible:not([aria-disabled="true"])');
      const fields=frame.locator('input[type="search"]:visible:not([disabled]),input[type="text"]:visible:not([disabled]),input:not([type]):visible:not([disabled]),textarea:visible:not([disabled]),[contenteditable="true"]:visible');
      const selects=frame.locator('select:visible:not([disabled])'),ranges=frame.locator('input[type="range"]:visible:not([disabled])');
      const toggles=frame.locator('input[type="checkbox"]:visible:not([disabled]),input[type="radio"]:visible:not([disabled])'),canvases=frame.locator('canvas:visible');
      const [b,f,s,r,t,c]=await Promise.all([buttons.count(),fields.count(),selects.count(),ranges.count(),toggles.count(),canvases.count()]);
      if(b+f+s+r+t+c)frames.push({frame,index,url,main,b,f,s,r,t,c,score:(main?0:1000)+c*22+b*7+f*8+s*7+r*6+t*4});
    }catch{}
  }
  frames.sort((a,b)=>b.score-a.score);let target=frames[0];
  if(!target)return {method:'none',ok:false,actionCount:0,actions:[],coverageMet:false,error:'No safe interaction targets in the app document or same-origin embedded frames.'};
  let frame=target.frame;const actions=[],failures=[],used=new Set();
  async function snapshot(){return frame.evaluate(()=>({bodyChars:String(document.body?document.body.innerText:'').trim().length,
    controls:document.querySelectorAll('button:not([disabled]),[role="button"]:not([aria-disabled="true"]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[contenteditable="true"]').length,
    canvases:document.querySelectorAll('canvas').length,url:location.href}));}
  async function act(type,label,fn){if(actions.length>=goal)return false;try{const before=await snapshot();await fn();await page.waitForTimeout(140);const after=await snapshot();
    actions.push({sequence:actions.length+1,type,label:String(label||type).replace(/\s+/g,' ').slice(0,100),
      bodyChanged:after.bodyChars!==before.bodyChars,controlsChanged:after.controls!==before.controls,urlChanged:after.url!==before.url,ok:after.bodyChars>=10||after.canvases>0});
    return true;}catch(error){failures.push({type,label:String(label||type).slice(0,70),error:msg(error)});return false;}}
  const btns=frame.locator('button:visible:not([disabled]):not([type="submit"]),[role="button"]:visible:not([aria-disabled="true"])'),safeButtons=[];
  for(let i=0,n=Math.min(await btns.count(),100);i<n;i++){
    const button=btns.nth(i),label=((await button.innerText().catch(()=>''))||(await button.getAttribute('aria-label').catch(()=>''))||(await button.getAttribute('title').catch(()=>''))).trim().replace(/\s+/g,' ');
    if(!label||unsafe.test(label)||used.has(label.toLowerCase()))continue;used.add(label.toLowerCase());safeButtons.push({button,label});
  }
  safeButtons.sort((a,b)=>Number(preferred.test(b.label))-Number(preferred.test(a.label)));
  if(safeButtons.length)await act('button',safeButtons[0].label,()=>safeButtons[0].button.click({timeout:3000}));

  // A launch button can reveal the actual app iframe after the initial frame scan.
  if(frame===page.mainFrame()&&actions.length){
    let best=null;
    for(const [index,candidate] of page.frames().entries()){
      if(candidate===page.mainFrame())continue;
      try{
        const u=new URL(candidate.url());if(u.origin!==origin||/\/cdn-cgi\//i.test(u.pathname))continue;
        const buttons=candidate.locator('button:visible:not([disabled]):not([type="submit"]),[role="button"]:visible:not([aria-disabled="true"])');
        const fields=candidate.locator('input[type="search"]:visible:not([disabled]),input[type="text"]:visible:not([disabled]),input:not([type]):visible:not([disabled]),textarea:visible:not([disabled]),[contenteditable="true"]:visible');
        const selects=candidate.locator('select:visible:not([disabled])'),ranges=candidate.locator('input[type="range"]:visible:not([disabled])');
        const toggles=candidate.locator('input[type="checkbox"]:visible:not([disabled]),input[type="radio"]:visible:not([disabled])'),canvases=candidate.locator('canvas:visible');
        const [b,f,s,r,t,c]=await Promise.all([buttons.count(),fields.count(),selects.count(),ranges.count(),toggles.count(),canvases.count()]);
        const score=1000+c*22+b*7+f*8+s*7+r*6+t*4;
        if((b+f+s+r+t+c)&&(!best||score>best.score))best={frame:candidate,index,url:candidate.url(),main:false,b,f,s,r,t,c,score};
      }catch{}
    }
    if(best){target=best;frame=best.frame;}
  }

  if(actions.length<goal){
    const fields=frame.locator('input[type="search"]:visible:not([disabled]),input[type="text"]:visible:not([disabled]),input:not([type]):visible:not([disabled]),textarea:visible:not([disabled]),[contenteditable="true"]:visible');
    for(let i=0,n=Math.min(await fields.count(),30);i<n&&actions.length<goal;i++){
      const field=fields.nth(i),type=await field.getAttribute('type').catch(()=>''),label=(await field.getAttribute('aria-label').catch(()=>''))||(await field.getAttribute('placeholder').catch(()=>''))||'text entry';
      if(/password|email|tel|url|file|hidden|date|time|color|number/i.test(type)||unsafe.test(label))continue;
      if(await act('text-entry',label,()=>field.fill('CURIOID interaction check',{timeout:3000})))break;
    }
  }
  if(actions.length<goal){
    const selects=frame.locator('select:visible:not([disabled])');
    for(let i=0,n=Math.min(await selects.count(),30);i<n&&actions.length<goal;i++){
      const select=selects.nth(i),label=(await select.getAttribute('aria-label').catch(()=>''))||(await select.getAttribute('name').catch(()=>''))||'select option';
      if(unsafe.test(label))continue;
      const options=await select.locator('option:not([disabled])').evaluateAll(xs=>xs.map(x=>({value:x.value,label:x.label,disabled:x.disabled}))).catch(()=>[]);
      const current=await select.inputValue().catch(()=>''),option=options.find(x=>!x.disabled&&x.value&&x.value!==current);
      if(option&&await act('select',label+': '+option.label,()=>select.selectOption({value:option.value},{timeout:3000})))break;
    }
  }
  if(actions.length<goal){
    const ranges=frame.locator('input[type="range"]:visible:not([disabled])');
    for(let i=0,n=Math.min(await ranges.count(),25);i<n&&actions.length<goal;i++){
      const range=ranges.nth(i),label=(await range.getAttribute('aria-label').catch(()=>''))||(await range.getAttribute('name').catch(()=>''))||(await range.getAttribute('data-range').catch(()=>''))||'range control';
      if(!unsafe.test(label)&&await act('range-keyboard',label+' ArrowRight',()=>range.press('ArrowRight',{timeout:3000})))break;
    }
  }
  if(actions.length<goal){
    const toggles=frame.locator('input[type="checkbox"]:visible:not([disabled]),input[type="radio"]:visible:not([disabled])');
    for(let i=0,n=Math.min(await toggles.count(),25);i<n&&actions.length<goal;i++){
      const toggle=toggles.nth(i),label=(await toggle.getAttribute('aria-label').catch(()=>''))||(await toggle.getAttribute('name').catch(()=>''))||'toggle';
      if(unsafe.test(label)||await toggle.isChecked().catch(()=>false))continue;
      if(await act('toggle',label,()=>toggle.check({timeout:3000})))break;
    }
  }
  if(actions.length<goal){
    const canvases=frame.locator('canvas:visible'),count=await canvases.count(),bounds=count?await canvases.first().boundingBox().catch(()=>null):null;
    if(bounds&&bounds.width>12&&bounds.height>12){
      for(const p of [{x:.34,y:.48,label:'canvas pointer / upper-left'},{x:.67,y:.55,label:'canvas pointer / lower-right'},{x:.51,y:.30,label:'canvas pointer / upper-middle'}]){
        if(actions.length>=goal)break;await act('canvas-pointer',p.label,()=>page.mouse.click(bounds.x+bounds.width*p.x,bounds.y+bounds.height*p.y));
      }
    }
  }
  if(actions.length<goal)for(const candidate of safeButtons.slice(1)){if(actions.length>=goal)break;await act('button',candidate.label,()=>candidate.button.click({timeout:3000}));}

  /* CURIOID_DYNAMIC_INTERACTION_RESCAN_V1
     Some experiences reveal their actual controls only after starting a session.
     Re-scan the selected app document after initial actions, rather than auditing
     only the launch screen. This is especially important for floor/tile controls. */
  if(actions.length<goal){
    const refreshedButtons=frame.locator('button:visible:not([disabled]):not([type="submit"]),[role="button"]:visible:not([aria-disabled="true"])');
    const refreshed=[];
    for(let i=0,n=Math.min(await refreshedButtons.count(),160);i<n;i++){
      const button=refreshedButtons.nth(i);
      const label=((await button.getAttribute('aria-label').catch(()=>''))||
        (await button.innerText().catch(()=>''))||
        (await button.getAttribute('title').catch(()=>''))).trim().replace(/\s+/g,' ');
      if(!label||unsafe.test(label)||used.has(label.toLowerCase()))continue;
      used.add(label.toLowerCase());
      refreshed.push({button,label});
    }
    refreshed.sort((a,b)=>Number(preferred.test(b.label))-Number(preferred.test(a.label)));
    for(const candidate of refreshed){
      if(actions.length>=goal)break;
      await act('revealed-button',candidate.label,()=>candidate.button.click({timeout:3000}));
    }
  }

  // Refresh final control counts after dynamic disclosures/session launch.
  try{
    const [b,f,s,r,t,c]=await Promise.all([
      frame.locator('button:visible:not([disabled]):not([type="submit"]),[role="button"]:visible:not([aria-disabled="true"])').count(),
      frame.locator('input[type="search"]:visible:not([disabled]),input[type="text"]:visible:not([disabled]),input:not([type]):visible:not([disabled]),textarea:visible:not([disabled]),[contenteditable="true"]:visible').count(),
      frame.locator('select:visible:not([disabled])').count(),
      frame.locator('input[type="range"]:visible:not([disabled])').count(),
      frame.locator('input[type="checkbox"]:visible:not([disabled]),input[type="radio"]:visible:not([disabled])').count(),
      frame.locator('canvas:visible').count()
    ]);
    Object.assign(target,{b,f,s,r,t,c});
  }catch{}
  const final=await snapshot().catch(()=>null);
  return {method:'multi-action-app-exercise',ok:actions.length>0&&Boolean(final)&&(final.bodyChars>=10||final.canvases>0),
    actionCount:actions.length,targetActionCount:goal,coverageMet:actions.length>=goal,actions,failures:failures.slice(0,8),
    targetFrameUrl:target.url,targetFrameIndex:target.index,targetFrameType:target.main?'main-document':'embedded-app-frame',
    candidateCounts:{buttons:target.b,textFields:target.f,selects:target.s,ranges:target.r,toggles:target.toggles||target.t,canvases:target.c},
    error:actions.length?'':'Fewer than three safe actions were available in the selected app surface.'};
}
function safeInteractionEvidence(value){
  const options=[value,value&&value.popupInteraction,value&&value.popupInteraction&&value.popupInteraction.interaction,value&&value.mirrorFallback&&value.mirrorFallback.interaction].filter(Boolean);
  const found=options.find(function(x){return Array.isArray(x.actions);});
  if(!found)return {actionCount:0,targetActionCount:3,coverageMet:false,actions:[],targetFrameUrl:'',targetFrameType:'unknown'};
  return {actionCount:Number(found.actionCount||found.actions.length||0),targetActionCount:Number(found.targetActionCount||3),
    coverageMet:Boolean(found.coverageMet||(found.actions.length>=3)),actions:found.actions,targetFrameUrl:found.targetFrameUrl||'',
    targetFrameType:found.targetFrameType||'unknown',candidateCounts:found.candidateCounts||{}};
}
async function interact(page, popupScreenshotPath, context) {
  const before=await inspect(page);
  const launched=await interactInLaunchedApp(page).catch(function(error){return {method:'app-interaction-error',ok:false,actionCount:0,actions:[],coverageMet:false,error:msg(error)};});
  if(launched&&launched.ok){
    const after=await inspect(page);
    return {method:'deep-app-interaction',label:(launched.actions||[]).map(function(action){return action.label;}).slice(0,3).join(' → '),
      actionCount:launched.actionCount||0,targetActionCount:launched.targetActionCount||3,coverageMet:Boolean(launched.coverageMet),actions:launched.actions||[],
      targetFrameUrl:launched.targetFrameUrl||page.url(),targetFrameType:launched.targetFrameType||'unknown',candidateCounts:launched.candidateCounts||{},
      bodyChars:after.bodyChars,controls:after.controls,bodyChanged:after.bodyPreview!==before.bodyPreview,
      urlChanged:page.url()!==before.url,controlsChanged:after.controls!==before.controls,ok:true};
  }
  const links = page.locator('a[href]:visible');
  let chosenLink = null, chosenLabel = '';
  for (let i = 0, n = Math.min(await links.count(), 40); i < n; i++) {
    const candidate = links.nth(i);
    const label = ((await candidate.innerText().catch(function () { return ''; })) ||
      (await candidate.getAttribute('aria-label').catch(function () { return ''; })) ||
      (await candidate.getAttribute('title').catch(function () { return ''; }))).trim().replace(/\s+/g, ' ');
    if (/open in new tab|open (the )?(game|app|experience)|launch|focus game|play now/i.test(label)) {
      chosenLink = candidate;
      chosenLabel = label;
      break;
    }
  }
  if (!chosenLink && await links.count()) {
    chosenLink = links.first();
    chosenLabel = (await chosenLink.innerText().catch(function () { return ''; })).trim();
  }
  if (chosenLink) {
    const href = await chosenLink.getAttribute('href');
    const popupPromise = page.waitForEvent('popup', { timeout: 5000 }).catch(function () { return null; });
    await chosenLink.click({ timeout: 2500 });
    const popup = await popupPromise;
    if (popup) {
      const popupErrors = [], popupFailures = [], popupConsoleErrors = [];
      popup.on('pageerror', function (error) { popupErrors.push(msg(error)); });
      popup.on('console', function(message){if(message.type()==='error')popupConsoleErrors.push(message.text().slice(0,2500));});
      popup.on('response', function (response) {
        try {
          const requested = new URL(response.url()), base = new URL(baseUrl);
          if (requested.origin === base.origin && requested.pathname.startsWith(base.pathname) && response.status() >= 400) {
            popupFailures.push({ status: response.status(), url: response.url() });
          }
        } catch {}
      });
      await popup.waitForLoadState('domcontentloaded', { timeout: 8000 }).catch(function () {});
      await popup.waitForTimeout(500);
      const challengeInfo = await waitForCloudflareChallenge(popup);
      let appState = challengeInfo.detected ? challengeInfo.initialState : await inspect(popup);
      let appInteraction = null;
      let appErrors = popupErrors;
      let appConsoleErrors = popupConsoleErrors;
      let appResourceFailures = popupFailures;
      let mirrorFallback = null;

      if (challengeInfo.detected && !challengeInfo.resolved && mirrorReleaseAligned) {
        const originalUrl = new URL(popup.url());
        const mirrorUrl = new URL(originalUrl.pathname + originalUrl.search + originalUrl.hash, mirrorBaseUrl).href;
        const mirrorPage = await context.newPage();
        const mirrorErrors = [], mirrorFailures = [], mirrorConsoleErrors = [];
        mirrorPage.on('pageerror', function(error){mirrorErrors.push(msg(error));});
        mirrorPage.on('console', function(message){
          if(message.type()==='error') mirrorConsoleErrors.push(message.text().slice(0,2500));
        });
        mirrorPage.on('response', function(response){
          if(response.status()<400)return;
          try {
            const requested=new URL(response.url()), mirror=new URL(mirrorBaseUrl);
            if(requested.origin===mirror.origin && requested.pathname.startsWith(mirror.pathname)) {
              const headers=response.headers();
              mirrorFailures.push({
                status:response.status(),url:response.url(),cfRay:headers['cf-ray']||null,
                cfMitigated:headers['cf-mitigated']||null,contentType:headers['content-type']||null
              });
            }
          } catch {}
        });
        mirrorPage.on('requestfailed',function(request){
          try {
            const requested=new URL(request.url()), mirror=new URL(mirrorBaseUrl);
            if(requested.origin===mirror.origin && requested.pathname.startsWith(mirror.pathname)) {
              mirrorFailures.push({status:0,url:request.url(),error:request.failure()?.errorText||'request failed'});
            }
          } catch {}
        });
        let mirrorResponse = null;
        try {
          mirrorResponse = await mirrorPage.goto(mirrorUrl,{waitUntil:'domcontentloaded',timeout:30000});
        } catch (error) {
          mirrorFallback = {url:mirrorUrl,status:null,error:msg(error)};
        }
        if (mirrorResponse) {
          await mirrorPage.waitForLoadState('load',{timeout:12000}).catch(function(){});
          await mirrorPage.waitForTimeout(700);
          const mirrorState = await inspect(mirrorPage);
          const mirrorChallenge = isCloudflareChallenge(mirrorState);
          const mirrorInteraction = mirrorResponse.ok() && !mirrorChallenge
            ? await interactInLaunchedApp(mirrorPage).catch(function(error){return {method:'error',ok:false,error:msg(error)};})
            : {method:'none',ok:false,error:mirrorChallenge?'The Pages-origin mirror also presented a Cloudflare challenge.':'Pages-origin mirror returned HTTP '+mirrorResponse.status()};
          mirrorFallback = {
            url:mirrorUrl,status:mirrorResponse.status(),title:mirrorState.title,bodyChars:mirrorState.bodyChars,
            interaction:mirrorInteraction,pageErrors:mirrorErrors,consoleErrors:mirrorConsoleErrors,
            resourceFailures:mirrorFailures,challenge:mirrorChallenge
          };
          appState = mirrorState;
          appInteraction = {
            method:'open-app-pages-mirror',ok:mirrorInteraction.ok&&mirrorResponse.ok()&&!mirrorChallenge&&
              mirrorErrors.length===0&&mirrorConsoleErrors.every(function(x){return !/content security policy|violates the following/i.test(x);})&&
              mirrorFailures.length===0,
            interaction:mirrorInteraction,
            customDomainChallenge:{title:challengeInfo.initialTitle,bodyPreview:challengeInfo.initialBodyPreview,
              waitMs:challengeInfo.waitMs,resourceFailures:popupFailures,consoleErrors:popupConsoleErrors}
          };
          appErrors = mirrorErrors;
          appConsoleErrors = mirrorConsoleErrors;
          appResourceFailures = mirrorFailures;
        } else {
          appInteraction = {method:'open-app-pages-mirror',ok:false,error:'Pages-origin mirror navigation failed.',
            customDomainChallenge:{title:challengeInfo.initialTitle,bodyPreview:challengeInfo.initialBodyPreview,
              waitMs:challengeInfo.waitMs,resourceFailures:popupFailures,consoleErrors:popupConsoleErrors},
            mirror:mirrorFallback};
        }
        await popup.close().catch(function(){});
      } else if (challengeInfo.detected && !challengeInfo.resolved) {
        appInteraction = {method:'cloudflare-challenge',ok:false,
          error:'Cloudflare verification did not finish in 15 seconds and the exact-release Pages mirror was unavailable.'};
      } else {
        // Use the post-verification document when a challenge resolves; the
        // initial challenge page must never be reported as the launched app.
        appState = await inspect(popup);
        appInteraction = await interactInLaunchedApp(popup).catch(function(error){return {method:'error',ok:false,error:msg(error)};});
      }

      if (popupScreenshotPath) {
        const screenshotPage = mirrorFallback && mirrorFallback.status === 200 ? context.pages()[context.pages().length-1] : popup;
        await screenshotPage.screenshot({path:popupScreenshotPath,fullPage:false,animations:'disabled'}).catch(function(){});
      }
      return {
        method:appInteraction.method==='open-app-pages-mirror'?'open-app-pages-mirror':'open-app',
        label:chosenLabel.slice(0,90),href:href,popupTitle:appState.title,popupBodyChars:appState.bodyChars,
        popupControls:appState.controls,popupInteraction:appInteraction,popupErrors:appErrors,
        popupConsoleErrors:appConsoleErrors,popupResourceFailures:appResourceFailures,
        customDomainChallenge:challengeInfo.detected?{
          resolved:challengeInfo.resolved,waitMs:challengeInfo.waitMs,
          title:challengeInfo.initialTitle,bodyPreview:challengeInfo.initialBodyPreview,
          resourceFailures:popupFailures,consoleErrors:popupConsoleErrors
        }:null,
        mirrorFallback:mirrorFallback,
        ok:(appState.bodyChars>=18||appState.canvases>0||appState.frames>0)&&appInteraction.ok&&
          appErrors.length===0&&appConsoleErrors.every(function(x){return !/content security policy|violates the following/i.test(x);})&&
          appResourceFailures.length===0
      };
    }
    await page.waitForTimeout(200);
    return { method: 'internal-link', label: (chosenLabel || href || '').slice(0, 90), ok: (await inspect(page)).bodyChars >= 10 };
  }
  return { method: 'none', ok: false, error: 'No visible safe control, field, canvas, or internal link.' };
}

const results = [], setupFailures = [];
let browser;
let thumbnailDelivery = { expected:0, verified:0, failed:0, inconclusive:0, failures:[], inconclusiveItems:[] };
let catalogueCount = 0, additionalRouteCount = 0, totalRoutes = 0;
try {
  let manifest = null;
  const candidates = [baseUrl];
  if (new URL(baseUrl).hostname === 'stelioswinters.com') candidates.push('https://stelioswinters.github.io/curioid/');
  const probeResults = [];
  const browserUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  for (const candidate of candidates) {
    const manifestUrl = new URL('app-thumbnails/manifest.json', candidate);
    const loopbackHttp = manifestUrl.protocol === 'http:' &&
      (manifestUrl.hostname === 'localhost' || manifestUrl.hostname === '127.0.0.1' || manifestUrl.hostname === '[::1]' || manifestUrl.hostname === '::1');
    if (manifestUrl.protocol !== 'https:' && !loopbackHttp) {
      probeResults.push(candidate + ' -> rejected non-HTTPS public origin');
      continue;
    }
    const allowedProtocol = loopbackHttp ? '=http' : '=https';
    try {
      // Use the same HTTPS/curl request profile as the production deployment
      // smoke test. Cloudflare bot filtering may challenge Node/Undici fetch
      // while allowing this ordinary browser-compatible request. Never bypass
      // the challenge or relax edge protections.
      const output = execFileSync('curl', [
        '--location', '--silent', '--show-error',
        '--connect-timeout', '10', '--max-time', '20',
        '--retry', '1', '--retry-all-errors', '--retry-delay', '1',
        '--max-filesize', '1048576',
        '--proto', allowedProtocol, '--proto-redir', allowedProtocol,
        '--user-agent', browserUserAgent,
        '--header', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        '--header', 'Accept-Language: en-US,en;q=0.9',
        '--header', 'Cache-Control: no-cache',
        '--header', 'Upgrade-Insecure-Requests: 1',
        '--write-out', '\\n__CURIOID_HTTP__%{http_code}\\t%{url_effective}',
        manifestUrl.href
      ], { encoding: 'utf8', timeout: 35000, maxBuffer: 2 * 1024 * 1024 });
      const marker = output.match(/\n__CURIOID_HTTP__(\d{3})\t([^\r\n]+)$/);
      if (!marker) throw new Error('curl did not return an HTTP status and final URL marker.');
      const status = Number(marker[1]);
      const effectiveUrl = new URL(marker[2]);
      if (effectiveUrl.origin !== manifestUrl.origin) {
        throw new Error('Manifest request redirected outside its selected origin.');
      }
      probeResults.push(candidate + ' -> HTTP ' + status);
      if (status === 200) {
        const body = output.slice(0, marker.index);
        manifest = JSON.parse(body);
        baseUrl = candidate.replace(/\/?$/, '/');
        break;
      }
    } catch (error) {
      probeResults.push(candidate + ' -> request error: ' + msg(error));
    }
  }
  if (!manifest) throw new Error('Could not access a public app manifest: ' + probeResults.join('; '));
  if (new URL(baseUrl).hostname === 'stelioswinters.com') {
    try {
      const curlArgs = [
        '--fail', '--location', '--silent', '--show-error',
        '--connect-timeout', '8', '--max-time', '20',
        '--user-agent', browserUserAgent,
        '--header', 'Cache-Control: no-cache',
      ];
      const liveMarkerText = execFileSync('curl', curlArgs.concat([baseUrl + 'curioid-release.json']),
        { encoding:'utf8', timeout:25000, maxBuffer:1024*1024 });
      const mirrorMarkerText = execFileSync('curl', curlArgs.concat(['https://curioid.pages.dev/curioid-primary-release.json']),
        { encoding:'utf8', timeout:25000, maxBuffer:1024*1024 });
      const liveRecord = JSON.parse(liveMarkerText);
      const mirrorRecord = JSON.parse(mirrorMarkerText);
      const liveCommit = liveRecord.commit;
      const mirrorCommit = mirrorRecord.commit;
      const liveFingerprint = liveRecord.edgePolicyFingerprint;
      const mirrorFingerprint = mirrorRecord.edgePolicyFingerprint;
      mirrorReleaseAligned = liveRecord.site === 'CURIOID' &&
        mirrorRecord.site === 'CURIOID' &&
        liveRecord.branch === 'main' && mirrorRecord.branch === 'main' &&
        liveRecord.environment === 'production' && mirrorRecord.environment === 'production' &&
        typeof liveCommit === 'string' && /^[a-f0-9]{40,64}$/i.test(liveCommit) &&
        liveCommit.toLowerCase() === String(mirrorCommit || '').toLowerCase() &&
        typeof liveFingerprint === 'string' && /^[a-f0-9]{64}$/i.test(liveFingerprint) &&
        liveFingerprint.toLowerCase() === String(mirrorFingerprint || '').toLowerCase() &&
        typeof liveRecord.version === 'string' && liveRecord.version === mirrorRecord.version;
      console.log('Pages-origin app-test mirror release alignment: ' +
        (mirrorReleaseAligned ? 'PASS' : 'MISMATCH') +
        ' (commit=' + String(liveCommit || 'missing').slice(0, 12) +
        ', primary-fingerprint=' + String(liveFingerprint || 'missing').slice(0, 12) + ')');
    } catch (error) {
      mirrorReleaseAligned = false;
      console.warn('Pages-origin app-test mirror disabled: release marker comparison failed: ' + msg(error));
    }
  }
  if (!Array.isArray(manifest) || manifest.length === 0) throw new Error('Expected a non-empty app manifest; got ' + (Array.isArray(manifest) ? manifest.length : 'non-array'));
  catalogueCount = manifest.length;
  if (new Set(manifest.map(function (a) { return a.id; })).size !== manifest.length) throw new Error('Duplicate app IDs in live manifest');
  const routesToTest = manifest.map(function(app){return {...app, catalogueEntry:true};});
  const hasClassicDoors = routesToTest.some(function(app){
    const route = new URL(app.route,baseUrl);
    return route.pathname.endsWith('/apps/doors98/') && !route.searchParams.has('workspace');
  });
  if (!hasClassicDoors) routesToTest.push({id:'doors98-classic',title:'Doors98 classic desktop',route:'apps/doors98/',catalogueEntry:false});
  additionalRouteCount = routesToTest.length - manifest.length;
  totalRoutes = routesToTest.length;

  // Fetch every published thumbnail directly, outside Chromium and any
  // service-worker/cache. A successful app page does not prove image delivery.
  thumbnailDelivery.expected = manifest.length;
  const thumbnailAllowedProtocol = new URL(baseUrl).protocol === 'http:' ? '=http' : '=https';
  for (let index = 0; index < manifest.length; index += 1) {
    const app = manifest[index] || {};
    const id = String(app.id || 'unknown');
    let assetUrl;
    try {
      if (typeof app.thumbnail !== 'string' || !app.thumbnail.trim()) {
        throw new Error('Manifest thumbnail path is missing.');
      }
      assetUrl = new URL(app.thumbnail, baseUrl);
      const base = new URL(baseUrl);
      const expectedPrefix = base.pathname.replace(/\/?$/, '/') + 'app-thumbnails/';
      if (assetUrl.origin !== base.origin || !assetUrl.pathname.startsWith(expectedPrefix) ||
          !assetUrl.pathname.endsWith('.webp') || assetUrl.search || assetUrl.hash ||
          assetUrl.username || assetUrl.password) {
        throw new Error('Thumbnail URL is not a same-origin WebP inside the active CURIOID scope.');
      }
    } catch (error) {
      thumbnailDelivery.failed += 1;
      thumbnailDelivery.failures.push({ id, url: app.thumbnail || '', reason: msg(error) });
      continue;
    }

    try {
      const output = execFileSync('curl', [
        '--location', '--silent', '--show-error',
        '--connect-timeout', '8', '--max-time', '15',
        '--retry', '1', '--retry-all-errors', '--retry-delay', '1',
        '--max-filesize', '2097152',
        '--proto', thumbnailAllowedProtocol, '--proto-redir', thumbnailAllowedProtocol,
        '--user-agent', browserUserAgent,
        '--header', 'Accept: image/webp,image/avif,image/*;q=0.9,*/*;q=0.5',
        '--header', 'Accept-Language: en-US,en;q=0.9',
        '--header', 'Cache-Control: no-cache',
        '--write-out', '\n__CURIOID_THUMB_HTTP__%{http_code}\t%{url_effective}\t%{content_type}\t%{size_download}',
        assetUrl.href
      ], { encoding: null, timeout: 18000, maxBuffer: 3 * 1024 * 1024 });
      const marker = Buffer.from('\n__CURIOID_THUMB_HTTP__');
      const markerIndex = output.lastIndexOf(marker);
      if (markerIndex < 0) throw new Error('Direct thumbnail response did not include HTTP metadata.');
      const body = output.subarray(0, markerIndex);
      const metadata = output.subarray(markerIndex + marker.length).toString('utf8').trim().split('\t');
      const status = Number(metadata[0] || 0);
      const finalUrl = new URL(metadata[1] || assetUrl.href);
      const contentType = String(metadata[2] || '').split(';')[0].trim().toLowerCase();
      const reportedBytes = Number(metadata[3] || 0);
      const base = new URL(baseUrl);
      const sameOriginScope = finalUrl.origin === base.origin &&
        finalUrl.pathname.startsWith(base.pathname.replace(/\/?$/, '/') + 'app-thumbnails/');
      const isWebp = body.length >= 16 &&
        body.toString('ascii', 0, 4) === 'RIFF' &&
        body.toString('ascii', 8, 12) === 'WEBP';
      const valid = status === 200 && sameOriginScope && contentType === 'image/webp' &&
        isWebp && (!reportedBytes || reportedBytes === body.length);
      if (!valid) {
        thumbnailDelivery.failed += 1;
        thumbnailDelivery.failures.push({
          id, url: assetUrl.pathname, status, contentType, bytes: body.length,
          finalUrl: finalUrl.href, sameOriginScope, webpSignature: isWebp,
          reportedBytes: reportedBytes || null
        });
      } else {
        thumbnailDelivery.verified += 1;
      }
    } catch (error) {
      thumbnailDelivery.inconclusive += 1;
      thumbnailDelivery.inconclusiveItems.push({ id, url: assetUrl.pathname, reason: msg(error) });
    }
  }
  console.log('DIRECT NETWORK THUMBNAIL DELIVERY: ' + thumbnailDelivery.verified + '/' +
    thumbnailDelivery.expected + ' verified; ' + thumbnailDelivery.failed + ' failed; ' +
    thumbnailDelivery.inconclusive + ' inconclusive. Browser service workers are not involved.');
  browser = await chromium.launch({ headless: true });
  const chromiumVersion = String(browser.version() || '131.0.0.0').match(/\\d+(?:\\.\\d+){1,3}/)?.[0] || '131.0.0.0';
  // Mirror the normal browser request profile accepted by the public edge.
  // This is a standards-compliant UA/locale configuration, not a challenge
  // bypass; Cloudflare protections remain enabled and 403s remain test failures.
  const browserRequestProfile = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + chromiumVersion + ' Safari/537.36',
    locale: 'en-US',
  };
  for (let index = 0; index < routesToTest.length; index++) {
    const app = routesToTest[index], url = new URL(app.route, baseUrl).toString();
    const context = await browser.newContext({ ...browserRequestProfile, viewport: { width: 1365, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(function () {
      if (Object.prototype.hasOwnProperty.call(window, '__curioidCspCapture')) return;
      const capture = { events: [], styleElements: [], styleAttributes: [], performance: { lcp: [], layoutShifts: [], eventTiming: [], longAnimationFrames: [], unsupported: [] } };
      function observePerformance(type, key, options) {
        try {
          const observer = new PerformanceObserver(function (list) {
            const target = capture.performance[key];
            list.getEntries().forEach(function (entry) {
              if (target.length >= 500) return;
              const record = {
                startTime: Number(entry.startTime || 0),
                duration: Number(entry.duration || 0),
                value: Number(entry.value || 0),
                hadRecentInput: Boolean(entry.hadRecentInput),
                interactionId: Number(entry.interactionId || 0),
                renderTime: Number(entry.renderTime || 0),
                loadTime: Number(entry.loadTime || 0),
                blockingDuration: Number(entry.blockingDuration || 0),
                sources: Array.from(entry.sources || []).slice(0, 6).map(function (source) {
                  const node = source.node;
                  function rect(value) {
                    return value ? {
                      x: Math.round(value.x || 0), y: Math.round(value.y || 0),
                      width: Math.round(value.width || 0), height: Math.round(value.height || 0)
                    } : null;
                  }
                  return {
                    element: node ? {
                      tag: String(node.tagName || '').toLowerCase(),
                      id: node.id || '',
                      className: String(node.className && node.className.baseVal || node.className || '').slice(0, 140),
                      text: String(node.innerText || node.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 100)
                    } : null,
                    previousRect: rect(source.previousRect),
                    currentRect: rect(source.currentRect)
                  };
                }),
                scripts: Array.from(entry.scripts || []).slice(0, 4).map(function (script) {
                  return {
                    sourceURL: script.sourceURL || '',
                    sourceFunctionName: script.sourceFunctionName || '',
                    invoker: script.invoker || '',
                    duration: Number(script.duration || 0),
                    forcedStyleAndLayoutDuration: Number(script.forcedStyleAndLayoutDuration || 0)
                  };
                })
              };
              target.push(record);
            });
          });
          observer.observe(Object.assign({ type: type, buffered: true }, options || {}));
        } catch (error) {
          capture.performance.unsupported.push({ type: type, reason: String(error && error.message || error).slice(0, 200) });
        }
      }
      observePerformance('largest-contentful-paint', 'lcp');
      observePerformance('layout-shift', 'layoutShifts');
      observePerformance('event', 'eventTiming', { durationThreshold: 16 });
      observePerformance('long-animation-frame', 'longAnimationFrames');
      const seenElements = new Set(), seenAttributes = new Set();
      function classText(element) {
        return typeof element.className === 'string' ? element.className :
          (element.className && element.className.baseVal) || '';
      }
      function snapshotStyles() {
        document.querySelectorAll('style').forEach(function (element) {
          const content = element.textContent || '';
          if (!content || seenElements.has(content)) return;
          seenElements.add(content);
          capture.styleElements.push({
            content: content.slice(0, 120000), tag: element.tagName.toLowerCase(),
            id: element.id || '', className: String(classText(element)).slice(0, 300),
            outerHTML: element.outerHTML.slice(0, 120500)
          });
        });
        document.querySelectorAll('[style]').forEach(function (element) {
          const content = element.getAttribute('style') || '';
          if (!content || seenAttributes.has(content)) return;
          seenAttributes.add(content);
          capture.styleAttributes.push({
            content: content.slice(0, 4000), tag: element.tagName.toLowerCase(),
            id: element.id || '', className: String(classText(element)).slice(0, 300),
            outerHTML: element.outerHTML.slice(0, 4500)
          });
        });
      }
      document.addEventListener('securitypolicyviolation', function (event) {
        if (capture.events.length >= 100) return;
        const effectiveDirective = String(event.effectiveDirective || event.violatedDirective || '');
        if (/^style-src(?:-elem|-attr)?$/i.test(effectiveDirective)) snapshotStyles();
        capture.events.push({
          violatedDirective: event.violatedDirective || '',
          effectiveDirective: effectiveDirective,
          blockedURI: event.blockedURI || '',
          sample: String(event.sample || '').slice(0, 500),
          sourceFile: event.sourceFile || '',
          lineNumber: event.lineNumber || 0,
          columnNumber: event.columnNumber || 0,
          disposition: event.disposition || 'enforce',
          originalPolicy: String(event.originalPolicy || '').slice(0, 3000),
          statusCode: Number(event.statusCode || 0)
        });
      }, true);
      Object.defineProperty(window, '__curioidCspCapture', { value: capture, configurable: true });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const pageErrors = [], localFailures = [], consoleErrors = [], requestFailures = [], nonLocalFailures = [], cancelledRequests = [];
    const pageErrorDetails = [];
    page.on('pageerror', function (e) {
      pageErrors.push(msg(e));
      pageErrorDetails.push({
        message: msg(e),
        stack: String(e && e.stack || '').slice(0, 3000)
      });
    });
    page.on('console', function (m) { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 2500)); });
    page.on('requestfailed', function (request) {
      const failure = request.failure();
      const errorText = failure ? failure.errorText : 'request failed';
      const entry = {url:request.url(),type:request.resourceType(),error:errorText};
      try { entry.sameOrigin = new URL(request.url()).origin === new URL(baseUrl).origin; } catch { entry.sameOrigin = false; }
      if (/net::ERR_ABORTED/i.test(errorText)) {
        cancelledRequests.push({...entry,classification:'browser cancellation; behavior is checked independently'});
        return;
      }
      requestFailures.push(entry);
    });
    const stylesheetResponses = [];
    page.on('response', function (r) {
      if (r.request().resourceType() === 'stylesheet') {
        const headers = r.headers();
        let stylesheetPath = '';
        try { stylesheetPath = new URL(r.url()).pathname; } catch {}
        stylesheetResponses.push({
          path: stylesheetPath,
          status: r.status(),
          contentType: String(headers['content-type'] || '').split(';')[0].trim().toLowerCase(),
          sameOrigin: (() => { try { return new URL(r.url()).origin === new URL(baseUrl).origin; } catch { return false; } })(),
        });
      }
      try {
        const u = new URL(r.url()), b = new URL(baseUrl);
        if (r.status() >= 400) {
          const responseHeaders = r.headers();
          const failure = {
            status:r.status(),
            url:r.url(),
            type:r.request().resourceType(),
            sameOrigin:u.origin===b.origin,
            server:responseHeaders.server || '',
            contentType:responseHeaders['content-type'] || '',
            cfMitigated:responseHeaders['cf-mitigated'] || '',
            cfRay:responseHeaders['cf-ray'] || '',
            cfCacheStatus:responseHeaders['cf-cache-status'] || '',
            edgePolicy:responseHeaders['x-curioid-edge-policy'] || '',
            edgePolicyMode:responseHeaders['x-curioid-edge-policy-mode'] || '',
            edgeFailure:responseHeaders['x-curioid-edge-failure'] || '',
            edgeRevision:responseHeaders['x-curioid-edge-policy-revision'] || ''
          };
          if (u.origin === b.origin && u.pathname.startsWith(b.pathname)) localFailures.push(failure);
          else nonLocalFailures.push(failure);
        }
      } catch {}
    });
    page.on('dialog', function (d) { d.dismiss().catch(function () {}); });
    const item = { id: app.id, title: app.title, route: app.route, url: url, httpStatus: null, ok: false, entry: null, interaction: null, coverageGaps: [], manualReviewItems: [], cancelledRequests: cancelledRequests, diagnostics: [], pageErrors: pageErrors, pageErrorDetails: pageErrorDetails, localFailures: localFailures, consoleErrors: consoleErrors, requestFailures: requestFailures, nonLocalFailures: nonLocalFailures, stylesheetResponses: stylesheetResponses };
    results.push(item);
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      item.httpStatus = response ? response.status() : null;
      if (!response || !response.ok()) throw new Error('Route HTTP status ' + item.httpStatus);
      await page.waitForTimeout(app.id === 'duo' ? 2200 : 1100);
      if (app.id === 'duo') await page.locator('#catalog .game-card,.game-card').first().waitFor({ state: 'visible', timeout: 15000 });
      if (app.id === 'spark-palace') {
        try {
          await page.waitForFunction(() => {
            const status = document.getElementById('spark-palace-host-status');
            return !!status && /House Chips connected/i.test(status.textContent || '');
          }, null, { timeout: 15000 });
        } catch (handshakeError) {
          const parentDiagnostics = await page.evaluate(() => {
            const frame = document.querySelector('#spark-palace-game');
            return {
              status: document.querySelector('#spark-palace-host-status')?.textContent?.trim() || '(missing)',
              iframeCount: document.querySelectorAll('#spark-palace-game').length,
              iframeSrc: frame?.getAttribute('src') || '',
              iframeDataUrl: frame?.getAttribute('data-game-url') || '',
              // Spark Palace intentionally uses sandbox="allow-scripts allow-downloads",
              // which gives the game an opaque origin. The parent must not read
              // iframe.contentDocument; the Playwright frame-context probe below
              // verifies the isolated document without weakening the sandbox.
              iframeReadyState: frame ? '(opaque; verified via isolated Playwright frame context)' : '(missing)',
              walletApiPresent: Boolean(window.CurioidPalaceWallet),
              walletApiType: typeof window.CurioidPalaceWallet,
              anomalyApiPresent: Boolean(window.CurioidAnomalies),
              hostScript: [...document.scripts].filter(script => /spark-palace-host\.js/.test(script.src)).map(script => ({
                src: script.src,
                loaded: Boolean(performance.getEntriesByName(script.src).length),
              })),
              walletScript: [...document.scripts].filter(script => /runtime\/services\/spark-wallet\.js/.test(script.src)).map(script => ({
                src: script.src,
                loaded: Boolean(performance.getEntriesByName(script.src).length),
              })),
              frameCount: window.frames.length,
              origin: location.origin,
              base: location.pathname,
            };
          }).catch(error => ({ evaluationError: msg(error) }));
          const frameDiagnostics = await Promise.all(page.frames().filter(frame => frame !== page.mainFrame()).map(async frame => ({
            url: frame.url(),
            state: await frame.evaluate(() => ({
              title: document.title,
              referrer: document.referrer,
              origin: location.origin,
              body: (document.body?.innerText || '').slice(0, 900),
              readyState: document.readyState,
            })).catch(error => ({ evaluationError: msg(error) })),
          })));
          throw new Error('Spark Palace House Chips host handshake did not complete: ' + JSON.stringify({
            cause: msg(handshakeError),
            parent: parentDiagnostics,
            frames: frameDiagnostics,
            pageErrors: pageErrors.slice(0, 8),
            consoleErrors: consoleErrors.slice(0, 8),
            requestFailures: requestFailures.slice(0, 8),
            localFailures: localFailures.slice(0, 8),
          }));
        }
        const palaceFrameElement = page.locator('#spark-palace-game');
        if (await palaceFrameElement.count() !== 1) {
          throw new Error('Spark Palace host iframe #spark-palace-game is missing or duplicated.');
        }
        const palaceFrameSource = await palaceFrameElement.getAttribute('src');
        if (!palaceFrameSource) throw new Error('Spark Palace host iframe has no game source URL.');
        const palaceFrame = page.frameLocator('#spark-palace-game');
        const palaceRoot = palaceFrame.locator('#app-root');
        await palaceRoot.waitFor({ state: 'visible', timeout: 15000 });
        await palaceRoot.waitFor({ state: 'visible', timeout: 15000 });
        const palaceState = await palaceRoot.evaluate(root => {
          const visible = element => {
            const style = getComputedStyle(element);
            return style.display !== 'none' && style.visibility !== 'hidden' &&
              element.getClientRects().length > 0;
          };
          const gateHeading = [...root.querySelectorAll('.stage-title')].find(element =>
            /Connect to Spark Palace House Chips/i.test(element.textContent || '') && visible(element)
          );
          const visibleControls = [...root.querySelectorAll('button,input,textarea,select,[role="button"]')]
            .filter(visible).length;
          return {
            heading: root.querySelector('h1,h2,.stage-title')?.textContent?.trim() || '',
            bodyText: (root.innerText || '').slice(0, 1000),
            childElements: root.children.length,
            visibleControls,
            gateVisible: Boolean(gateHeading),
          };
        });

        if (palaceState.gateVisible || palaceState.childElements === 0 ||
            (palaceState.visibleControls === 0 && palaceState.bodyText.trim().length < 80)) {
          throw new Error('Spark Palace House Chips wallet bridge did not unlock a usable game interface: ' +
            JSON.stringify(palaceState));
        }
        item.sparkPalaceWalletHandshake = {
          hostStatus: await page.locator('#spark-palace-host-status').innerText(),
          frameUrl: new URL(palaceFrameSource, page.url()).href,
          gameHeading: palaceState.heading,
          gameBodyPreview: palaceState.bodyText,
          gameElements: palaceState.childElements
        };
      }
      item.entry = await inspect(page);
      item.accessibilityAudit={status:'unavailable',passes:0,incomplete:0,violations:[],serious:0,critical:0};
      try{
        const auditSnapshot = await page.evaluate(() => {
          const root = document.documentElement.cloneNode(true);
          const sourceSheets = [...document.styleSheets];
          const seenSheets = new Set();
          const styleBlocks = [];
          const stylesheetUrls = [];
          let accessibleStylesheets = 0;
          let inaccessibleStylesheets = 0;
          let copiedCssRuleCount = 0;

          const copySheetRules = sheet => {
            if (!sheet || sheet.disabled || seenSheets.has(sheet)) return;
            seenSheets.add(sheet);
            let rules;
            try {
              rules = [...sheet.cssRules];
            } catch {
              inaccessibleStylesheets += 1;
              return;
            }
            accessibleStylesheets += 1;
            if (sheet.href) stylesheetUrls.push(new URL(sheet.href, location.href).pathname);
            const block = [];
            for (const rule of rules) {
              if (rule.type === CSSRule.IMPORT_RULE && rule.styleSheet) {
                copySheetRules(rule.styleSheet);
                continue;
              }
              if (rule.cssText) {
                block.push(rule.cssText);
                copiedCssRuleCount += 1;
              }
            }
            if (block.length) styleBlocks.push(block.join('\n'));
          };

          sourceSheets.forEach(copySheetRules);
          for (const sheet of document.adoptedStyleSheets || []) copySheetRules(sheet);
          const copiedCss = styleBlocks.join('\n');

          // Keep the rendered DOM and its original CSS rules, but do not execute
          // application code or navigate embedded documents in this detached copy.
          root.querySelectorAll('script,iframe,object,embed').forEach(node => node.remove());
          root.querySelectorAll('meta[http-equiv]').forEach(node => {
            const directive = String(node.getAttribute('http-equiv') || '').trim().toLowerCase();
            if (directive === 'content-security-policy' || directive === 'refresh') node.remove();
          });
          root.querySelectorAll('link[rel~="modulepreload"],link[rel="prefetch"],link[rel~="preload"][as="script"]')
            .forEach(node => node.remove());
          root.querySelectorAll('*').forEach(node => {
            [...node.attributes].forEach(attribute => {
              if (/^on/i.test(attribute.name)) node.removeAttribute(attribute.name);
            });
          });
          const head = root.querySelector('head');
          if (head) {
            const base = document.createElement('base');
            base.href = location.href;
            head.insertBefore(base, head.firstChild);
            if (copiedCss) {
              const copiedStyle = document.createElement('style');
              copiedStyle.setAttribute('data-curioid-a11y-snapshot-styles', '');
              copiedStyle.textContent = copiedCss;
              head.appendChild(copiedStyle);
            }
          }
          return {
            markup: '<!doctype html>' + root.outerHTML,
            stylesheetSnapshot: {
              sourceStylesheetCount: sourceSheets.length,
              accessibleStylesheetCount: accessibleStylesheets,
              inaccessibleStylesheetCount: inaccessibleStylesheets,
              copiedCssRuleCount,
              copiedCssCharacters: copiedCss.length,
              stylesheetUrls: [...new Set(stylesheetUrls)].slice(0, 40),
            },
          };
        });
        if (auditSnapshot.stylesheetSnapshot.sourceStylesheetCount > 0 &&
            auditSnapshot.stylesheetSnapshot.copiedCssRuleCount === 0) {
          throw new Error('Could not copy any live stylesheet rules into the detached accessibility snapshot; axe was not run against unstyled fallback markup.');
        }
        const auditPage = await context.newPage();
        try {
          await auditPage.setContent(auditSnapshot.markup,{waitUntil:'load',timeout:20000});
          await auditPage.addScriptTag({url:new URL('axe.min.js',baseUrl).href});
          const axeResult=await auditPage.evaluate(async function(){
            const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
            return {passes:result.passes.length,incomplete:result.incomplete.length,
              incompleteFindings:result.incomplete.map(function(v){return {id:v.id,impact:v.impact,help:v.help,helpUrl:v.helpUrl,nodes:v.nodes.length,
                examples:v.nodes.slice(0,3).map(function(n){return {target:n.target,summary:n.failureSummary||''};})};}),
              violations:result.violations.map(function(v){
              return {id:v.id,impact:v.impact,help:v.help,helpUrl:v.helpUrl,nodes:v.nodes.length,
                examples:v.nodes.slice(0,4).map(function(n){return {target:n.target,summary:n.failureSummary||''};})};
            })};
          });
          item.accessibilityAudit={status:'complete',passes:axeResult.passes,incomplete:axeResult.incomplete,incompleteFindings:axeResult.incompleteFindings||[],violations:axeResult.violations,
            serious:axeResult.violations.filter(function(v){return v.impact==='serious';}).length,
            critical:axeResult.violations.filter(function(v){return v.impact==='critical';}).length,
            stylesheetSnapshot:auditSnapshot.stylesheetSnapshot,
            scope:'Detached static DOM snapshot with copied live CSS rules; production CSP and live page are not modified; embedded frame documents are reviewed separately.'};
        } finally {
          await auditPage.close().catch(function(){});
        }
      }catch(axeError){item.accessibilityAudit={status:'unavailable',error:msg(axeError),passes:0,incomplete:0,incompleteFindings:[],violations:[],serious:0,critical:0};}
      if (app.id === 'moth-census') {
        item.htmlSnapshot = await page.evaluate(() => {
          const root = document.documentElement.cloneNode(true);
          root.querySelectorAll('script').forEach(node => node.remove());
          return ('<!doctype html>' + root.outerHTML).slice(0,120000);
        });
      }
      item.screenshots = {};
      item.screenshots.entry = path.join(screenshotDir, app.id + '-entry.png');
      await page.screenshot({path:item.screenshots.entry,fullPage:false,animations:'disabled'});
      if (item.accessibilityAudit.status !== 'complete') {
        item.coverageGaps.push({area:'accessibility',severity:'coverage-gap',
          detail:'Axe did not complete for this app; this is an audit-tool limitation, not evidence that the app itself is broken: ' +
            (item.accessibilityAudit.error || 'unknown audit error')});
      }
      if (item.accessibilityAudit.serious > 0 || item.accessibilityAudit.critical > 0) {
        throw new Error('Serious/critical accessibility violations: ' +
          item.accessibilityAudit.serious + ' serious, ' + item.accessibilityAudit.critical + ' critical; ' +
          JSON.stringify(item.accessibilityAudit.violations.filter(function(v){return v.impact==='serious'||v.impact==='critical';}).slice(0,4)));
      }
      const entryA11y = item.entry.accessibility;
      if (entryA11y.smallTargetCount > 0) item.manualReviewItems.push({area:'accessibility',severity:'manual-review',criterion:'WCAG 2.2 SC 2.5.8',detail:entryA11y.smallTargetCount+' sub-24px target(s) remain unresolved after automatic spacing/inline/native-control screening. Equivalent and Essential exceptions require contextual human review; these are not counted as confirmed WCAG failures.',targets:entryA11y.smallTargets.slice(0,20)});
      if (entryA11y.smallTargetReviewCount > 0) item.manualReviewItems.push({area:'accessibility',severity:'manual-review',criterion:'WCAG 2.2 SC 2.5.8',detail:entryA11y.smallTargetReviewCount+' small target(s) appear to match a detectable spacing, inline or user-agent exception; retain for spot review.',targets:entryA11y.smallTargetReviews.slice(0,20)});
      if (entryA11y.unnamedControlCount > 0 || entryA11y.unlabeledFormControlCount > 0 || entryA11y.duplicateIdCount > 0) {
        throw new Error('Accessibility inventory regression: ' + JSON.stringify(entryA11y));
      }
      const invalidStylesheets = (item.stylesheetResponses || []).filter(function (asset) {
        return asset.sameOrigin && asset.status === 200 && asset.contentType !== 'text/css';
      });
      if (invalidStylesheets.length) {
        throw new Error('Stylesheet request returned HTTP 200 without a text/css content type: ' +
          JSON.stringify(invalidStylesheets.slice(0, 5)));
      }
      if (item.entry.bodyChars < 18 && item.entry.canvases === 0 && item.entry.frames === 0) throw new Error('Empty entry screen: ' + item.entry.bodyChars + ' text chars and no canvas/frame');
      if (item.entry.controls === 0 && item.entry.canvases === 0 && item.entry.frames === 0 && item.entry.svgs === 0 && item.entry.bodyChars < 100) throw new Error('No visible usable interface on entry');
      if (item.entry.brokenLocalImages.length) throw new Error('Broken visible local images: ' + item.entry.brokenLocalImages.join(', '));
      if (app.id === 'duo') {
        item.duoGameCards = await page.locator('.game-card').count();
        if (item.duoGameCards !== 78) throw new Error('DUO should render all 78 games; rendered ' + item.duoGameCards);
      }
      if (app.id === 'hypnograft') {
        await page.waitForFunction(() => {
          const frame = document.querySelector('#hypnograft-frame');
          const doc = frame && frame.contentDocument;
          return !!(frame && frame.src && doc && doc.readyState === 'complete' &&
            ((doc.body && doc.body.innerText.trim().length > 180) ||
             doc.querySelectorAll('button,input,textarea,select').length > 10));
        }, null, {timeout:15000});
        item.hypnograftFrame = await page.locator('#hypnograft-frame').evaluate(frame => ({
          src:frame.src, title:frame.contentDocument.title,
          bodyChars:(frame.contentDocument.body && frame.contentDocument.body.innerText.trim().length) || 0,
          controls:frame.contentDocument.querySelectorAll('button,input,textarea,select').length
        }));
      }
      if (app.id === 'sandbox-os') {
        const sandboxStatus = page.locator('[data-sandbox-status]');
        // The hosted workspace mounts asynchronously after Doors98 opens its window.
        // Wait for the first isolated preview handshake before clicking controls,
        // otherwise this audit can click the static button before its listener exists.
        await page.waitForFunction(() => {
          const status = document.querySelector('[data-sandbox-status]');
          return !!status && /SANDBOX READY|PREVIEW FAILED/i.test(status.textContent || '');
        }, null, {timeout:20000}).catch(async error => {
          const currentStatus = await sandboxStatus.innerText().catch(() => '(status unavailable)');
          throw new Error('Sandbox workspace did not finish its isolated preview handshake. Status: ' +
            currentStatus + '. ' + msg(error));
        });
        const initialStatus = await sandboxStatus.innerText();
        if (/PREVIEW FAILED/i.test(initialStatus)) {
          const browserEvidence = [
            ...pageErrors.slice(0, 2).map(value => 'pageerror: ' + value),
            ...consoleErrors.slice(0, 3).map(value => 'console: ' + value),
            ...requestFailures.slice(0, 2).map(value => 'requestfailed (' + value.type + '): ' + value.url + ' ' + value.error)
          ].join(' | ');
          throw new Error('Sandbox preview failed during startup: ' + initialStatus +
            (browserEvidence ? ' Browser evidence: ' + browserEvidence : ' No browser error event was recorded.'));
        }

        // Render unique temporary markup to prove that the button is wired and
        // new user input reaches the opaque iframe. Nothing is saved to storage.
        const diagnosticHtml = '<main><h1>CURIOID DIAGNOSTIC PREVIEW</h1><p>Temporary browser-only render check.</p></main>';
        await page.locator('[data-sandbox-html]').fill(diagnosticHtml);
        await page.locator('[data-sandbox-render]').click({timeout:5000});
        const preview = page.frameLocator('iframe[data-sandbox-preview]');
        await preview.locator('#sandbox-preview-root h1')
          .filter({hasText:'CURIOID DIAGNOSTIC PREVIEW'})
          .waitFor({state:'visible',timeout:15000});
        await page.waitForFunction(() => {
          const status = document.querySelector('[data-sandbox-status]');
          return !!status && /SANDBOX READY/i.test(status.textContent || '');
        }, null, {timeout:10000});
        const sandboxAttribute = await page.locator('iframe[data-sandbox-preview]').getAttribute('sandbox');
        if (sandboxAttribute !== 'allow-scripts') {
          throw new Error('Sandbox iframe isolation changed: expected sandbox="allow-scripts", found "' +
            String(sandboxAttribute) + '".');
        }
        item.sandboxPreview = {
          heading:await preview.locator('#sandbox-preview-root h1').innerText(),
          bodyChars:(await preview.locator('body').innerText()).length,
          sandboxAttribute,
          status:await sandboxStatus.innerText()
        };
      }
      item.interaction = await interact(page, path.join(screenshotDir, app.id + '-launched-app.png'), context);
      item.safeInteractionCoverage = safeInteractionEvidence(item.interaction);
      item.cspEvidence = await Promise.all(context.pages().flatMap(function (observedPage) {
        return observedPage.frames().map(async function (frame) {
          return frame.evaluate(function () {
            const capture = window.__curioidCspCapture;
            return {
              url: location.href,
              frameName: window.name || '',
              topFrame: window === window.top,
              events: capture ? capture.events : [],
              styleElements: capture ? capture.styleElements : [],
              styleAttributes: capture ? capture.styleAttributes : [],
              metaPolicies: [...document.querySelectorAll('meta[http-equiv]')]
                .filter(meta => String(meta.getAttribute('http-equiv') || '').toLowerCase() === 'content-security-policy')
                .map(meta => ({
                  content: meta.getAttribute('content') || '',
                  name: meta.getAttribute('name') || '',
                  parent: meta.parentElement ? meta.parentElement.tagName.toLowerCase() : ''
                })),
              missingCapture: !capture,
            };
          }).catch(function (error) {
            return { url: frame.url(), captureError: msg(error) };
          });
        });
      }));
      if (!item.interaction.ok) throw new Error('First safe interaction failed: ' + (item.interaction.error || item.interaction.label || item.interaction.method));
      const blockedPolicyEvents = item.cspEvidence.flatMap(function (frame) {
        return (frame.events || [])
          .filter(function (event) {
            const directive = String(event.effectiveDirective || event.violatedDirective || '');
            return event.disposition !== 'report' && /^(?:script-src(?:-elem|-attr)?|worker-src|style-src(?:-elem|-attr)?)$/i.test(directive);
          })
          .map(function (event) {
            return {
              frameUrl: frame.url,
              directive: event.effectiveDirective || event.violatedDirective,
              blockedUri: event.blockedURI || '',
              sourceFile: event.sourceFile || '',
              lineNumber: event.lineNumber || 0,
              columnNumber: event.columnNumber || 0,
              sample: event.sample || '',
              policy: event.originalPolicy || ''
            };
          });
      });
      if (blockedPolicyEvents.length) {
        throw new Error('Enforced CSP blocked script, worker or style execution in app frame(s): ' + JSON.stringify(blockedPolicyEvents.slice(0, 8)));
      }
      const missingFrameCapture = item.cspEvidence.filter(function (frame) {
        return frame.missingCapture && frame.url &&
          [new URL(baseUrl).origin,new URL(mirrorBaseUrl).origin].includes(new URL(frame.url).origin);
      });
      if (missingFrameCapture.length) {
        throw new Error('Same-origin app frame(s) are missing CSP instrumentation: ' +
          missingFrameCapture.map(function (frame) { return frame.url; }).join(', '));
      }
      // Spark Palace deliberately sandboxes its game iframe to an opaque
      // origin. A denied cross-origin Window.document read is an isolation
      // boundary, not a game-startup failure, when the authenticated host
      // bridge and usable in-frame game have both been verified.
      if (app.id === 'spark-palace' && item.sparkPalaceWalletHandshake &&
          pageErrors.length === 1 &&
          /Failed to read a named property 'document' from 'Window': Blocked a frame with origin "null" from accessing a cross-origin frame/i.test(pageErrors[0]) &&
          localFailures.length === 0 && requestFailures.length === 0 && nonLocalFailures.length === 0 &&
          !consoleErrors.some(function (message) { return /content security policy|violates the following/i.test(message); })) {
        const sandbox = await page.locator('#spark-palace-game').getAttribute('sandbox');
        const gameBody = await page.frameLocator('#spark-palace-game').locator('#app-root').innerText({timeout:5000});
        if (sandbox && sandbox.split(/\s+/).includes('allow-scripts') &&
            sandbox.split(/\s+/).includes('allow-downloads') &&
            !sandbox.split(/\s+/).includes('allow-same-origin') &&
            item.sparkPalaceWalletHandshake.gameElements > 0 &&
            String(item.sparkPalaceWalletHandshake.gameHeading || '').trim() &&
            String(gameBody || '').trim().length > 80) {
          item.expectedIsolationEvents = pageErrors.map(function (message) {
            return {
              type: 'opaque-sandbox-cross-origin-document-denial',
              message: message,
              sandbox: sandbox,
              note: 'The exact denial is expected for the opaque-origin game frame; its House Chips bridge and in-frame game UI were verified independently.'
            };
          });
          pageErrors.splice(0, pageErrors.length);
        }
      }
      if (pageErrors.length) throw new Error('Uncaught JavaScript error: ' + pageErrors[0]);
      const cspViolations = consoleErrors.filter(function(x){return /content security policy|violates the following/i.test(x);});
      if (cspViolations.length) throw new Error('Content Security Policy violation: ' + cspViolations[0]);
      if (localFailures.length) throw new Error('Missing local resource: ' + JSON.stringify(localFailures[0]));
      const sameOriginRequestFailures = requestFailures.filter(function(x){return x.sameOrigin;});
      if (sameOriginRequestFailures.length) throw new Error('Same-origin request failed: ' + JSON.stringify(sameOriginRequestFailures[0]));
      const criticalExternalFailures = nonLocalFailures.filter(function(x){return ['script','stylesheet','document'].includes(x.type);});
      if (criticalExternalFailures.length) throw new Error('External app dependency failed: ' + JSON.stringify(criticalExternalFailures[0]));
      const after = await inspect(page);
      if (after.bodyChars < 10 && after.canvases === 0 && after.frames === 0) throw new Error('App became blank after first interaction');
      if (after.accessibility.unnamedControlCount > 0 ||
          after.accessibility.unlabeledFormControlCount > 0 || after.accessibility.duplicateIdCount > 0) {
        throw new Error('Accessibility regression after first interaction: ' + JSON.stringify(after.accessibility));
      }
      item.performance={entry:item.entry.performance,afterInteraction:after.performance};
      item.accessibilityInventory={entry:item.entry.accessibility,afterInteraction:after.accessibility};
      item.afterInteraction = { bodyChars: after.bodyChars, controls: after.controls, canvases: after.canvases, url: page.url(),
        horizontalOverflow: after.horizontalOverflow, actionChangedBody: !!item.interaction.bodyChanged,
        actionChangedControls: !!item.interaction.controlsChanged, actionChangedUrl: !!item.interaction.urlChanged };
      item.screenshots.after = path.join(screenshotDir, app.id + '-after.png');
      await page.screenshot({path:item.screenshots.after,fullPage:false,animations:'disabled'});
      const mobileContext = await browser.newContext({...browserRequestProfile,viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
      try {
        const mobilePage = await mobileContext.newPage();
        mobilePage.setDefaultTimeout(7000);
        const mobilePageErrors=[],mobileRequestFailures=[],mobileHttpFailures=[],mobileCancelledRequests=[];
        mobilePage.on('pageerror',function(error){mobilePageErrors.push(msg(error));});
        mobilePage.on('requestfailed',function(request){
          const failure=request.failure(),errorText=failure?failure.errorText:'request failed';let sameOrigin=false;try{sameOrigin=new URL(request.url()).origin===new URL(baseUrl).origin;}catch(_){}
          if(sameOrigin&&/net::ERR_ABORTED/i.test(errorText))mobileCancelledRequests.push({url:request.url(),type:request.resourceType(),error:errorText,classification:'browser cancellation'});
          else if(sameOrigin)mobileRequestFailures.push({url:request.url(),type:request.resourceType(),error:errorText});
        });
        mobilePage.on('response',function(response){
          if(response.status()<400)return;
          try{const u=new URL(response.url()),b=new URL(baseUrl);if(u.origin===b.origin&&u.pathname.startsWith(b.pathname))mobileHttpFailures.push({status:response.status(),url:response.url(),type:response.request().resourceType()});}catch(_){}
        });
        const mobileResponse = await mobilePage.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
        if(!mobileResponse||!mobileResponse.ok())throw new Error('Mobile route returned HTTP '+(mobileResponse?mobileResponse.status():'no response'));
        await mobilePage.waitForTimeout(app.id==='duo'?1400:450);
        if(app.id==='duo')await mobilePage.locator('#catalog .game-card,.game-card').first().waitFor({state:'visible',timeout:12000});
        if(app.id==='hypnograft') {
          await mobilePage.waitForFunction(() => {
            const frame = document.querySelector('#hypnograft-frame');
            const doc = frame && frame.contentDocument;
            return !!(frame && frame.src && doc && doc.readyState === 'complete' &&
              ((doc.body && doc.body.innerText.trim().length > 180) ||
               doc.querySelectorAll('button,input,textarea,select').length > 10));
          }, null, {timeout:15000});
        }
        if(app.id==='spark-palace') {
          await mobilePage.waitForFunction(() =>
            /House Chips connected/i.test(document.getElementById('spark-palace-host-status')?.textContent || ''),
            null,
            {timeout:15000}
          );
          const sandbox = await mobilePage.locator('#spark-palace-game').getAttribute('sandbox');
          const sandboxTokens = String(sandbox || '').split(/\s+/).filter(Boolean);
          const gameBody = await mobilePage.frameLocator('#spark-palace-game').locator('#app-root').innerText({timeout:5000});
          const frame = mobilePage.locator('#spark-palace-game');
          const frameSource = await frame.getAttribute('src');
          const hostStatus = await mobilePage.locator('#spark-palace-host-status').innerText();
          const expectedOpaqueDenial = /Failed to read a named property 'document' from 'Window': Blocked a frame with origin "null" from accessing a cross-origin frame/i;
          const expectedEvents = mobilePageErrors.filter(message => expectedOpaqueDenial.test(message));
          const unexpectedEvents = mobilePageErrors.filter(message => !expectedOpaqueDenial.test(message));
          const opaqueSandboxVerified = sandboxTokens.length === 2 &&
            sandboxTokens.includes('allow-scripts') &&
            sandboxTokens.includes('allow-downloads') &&
            !sandboxTokens.includes('allow-same-origin');
          const hostHandshakeVerified = /House Chips connected/i.test(hostStatus);
          if (opaqueSandboxVerified && Boolean(frameSource) && hostHandshakeVerified &&
              expectedEvents.length > 0 && unexpectedEvents.length === 0 &&
              mobileRequestFailures.length === 0 && mobileHttpFailures.length === 0) {
            item.mobileExpectedIsolationEvents = expectedEvents.map(message => ({
              type: 'opaque-sandbox-cross-origin-document-denial',
              message,
              sandbox: sandboxTokens,
              note: 'The exact document-read denial is expected for Spark Palace’s opaque-origin sandbox. The verified mobile host handshake, non-empty game source, exact sandbox permissions, and zero other failures distinguish it from a broken frame.'
            }));
            mobilePageErrors.splice(0, mobilePageErrors.length, ...unexpectedEvents);
            item.mobileSparkPalaceIsolation = {
              sandbox: sandboxTokens,
              frameSource: frameSource,
              expectedDenialCount: expectedEvents.length,
              hostHandshake: 'passed',
            };
          }
        }
        const mobile = await inspect(mobilePage);
        if(mobile.accessibility.smallTargetCount>0) item.manualReviewItems.push({area:'accessibility',severity:'manual-review',criterion:'WCAG 2.2 SC 2.5.8',viewport:'mobile 390px',detail:mobile.accessibility.smallTargetCount+' unresolved sub-24px target(s) require contextual review; spacing, Equivalent and Essential exceptions are not fully machine-determinable.',targets:mobile.accessibility.smallTargets.slice(0,20)});
        if(mobile.accessibility.smallTargetReviewCount>0) item.manualReviewItems.push({area:'accessibility',severity:'manual-review',criterion:'WCAG 2.2 SC 2.5.8',viewport:'mobile 390px',detail:mobile.accessibility.smallTargetReviewCount+' small targets match detectable WCAG exception candidates; spot review recommended.',targets:mobile.accessibility.smallTargetReviews.slice(0,20)});
        item.mobile = {bodyChars:mobile.bodyChars,controls:mobile.controls,canvases:mobile.canvases,frames:mobile.frames,
          viewportWidth:mobile.viewportWidth,documentWidth:mobile.documentWidth,horizontalOverflow:mobile.horizontalOverflow,
          brokenLocalImages:mobile.brokenLocalImages,pendingLocalImageCount:mobile.pendingLocalImageCount,
          performance:mobile.performance,accessibility:mobile.accessibility,
          pageErrors:mobilePageErrors,requestFailures:mobileRequestFailures,cancelledRequests:mobileCancelledRequests,httpFailures:mobileHttpFailures};
        item.screenshots.mobile = path.join(screenshotDir, app.id + '-mobile.png');
        await mobilePage.screenshot({path:item.screenshots.mobile,fullPage:false,animations:'disabled'});
        if(mobile.bodyChars<10&&mobile.canvases===0&&mobile.frames===0)throw new Error('App entry is blank at 390px mobile viewport.');
        if(mobile.accessibility.unnamedControlCount>0||
          mobile.accessibility.unlabeledFormControlCount>0||mobile.accessibility.duplicateIdCount>0){
          throw new Error('Mobile accessibility inventory regression: '+JSON.stringify(mobile.accessibility));
        }
        if(mobile.brokenLocalImages.length)throw new Error('Broken visible mobile images: '+mobile.brokenLocalImages.join(', '));
        if(mobile.horizontalOverflow>1)throw new Error('Mobile page overflows viewport by '+mobile.horizontalOverflow+'px: '+JSON.stringify(mobile.overflowElements.slice(0,5)));
        if(mobilePageErrors.length)throw new Error('Mobile runtime errors: '+mobilePageErrors.slice(0,3).join(' | '));
        if(mobileRequestFailures.length)throw new Error('Mobile same-origin request failures: '+JSON.stringify(mobileRequestFailures.slice(0,3)));
        if(mobileHttpFailures.length)throw new Error('Mobile same-origin HTTP failures: '+JSON.stringify(mobileHttpFailures.slice(0,3)));
      } finally {
        await mobileContext.close();
      }
      const desktopPerformance = item.performance?.afterInteraction ||
        item.performance?.entry || item.entry?.performance || {};
      const desktopCls = desktopPerformance.cls;
      const mobileCls = item.mobile?.performance?.cls;
      if (Number.isFinite(desktopCls) && desktopCls > 0.1) {
        throw new Error('Desktop cumulative layout shift ' + desktopCls +
          ' exceeds the 0.10 budget.');
      }
      if (Number.isFinite(mobileCls) && mobileCls > 0.1) {
        throw new Error('Mobile cumulative layout shift ' + mobileCls +
          ' exceeds the 0.10 budget.');
      }
      if (app.id === 'sandbox-os') {
        const shiftGroups = [
          ...(item.performance?.entry?.layoutShiftAttributions || []),
          ...(item.performance?.afterInteraction?.layoutShiftAttributions || [])
        ];
        const shiftSources = shiftGroups.flatMap(function (shift) { return shift.sources || []; });
        const previewSources = shiftSources.filter(function (source) {
          const classes = String(source.element?.className || '').split(/\s+/);
          return classes.includes('sandbox-preview') ||
            classes.includes('sandbox-preview-toolbar') ||
            classes.includes('sandbox-safety-note') ||
            classes.includes('sandbox-status');
        });
        const maximumPreviewMovementPx = previewSources.reduce(function (maximum, source) {
          const before = source.previousRect || {};
          const after = source.currentRect || {};
          const x = Math.abs((Number(after.x) || 0) - (Number(before.x) || 0));
          const y = Math.abs((Number(after.y) || 0) - (Number(before.y) || 0));
          return Math.max(maximum, x, y);
        }, 0);
        item.sandboxPreviewStability = {
          maximumMovementPx: Number(maximumPreviewMovementPx.toFixed(1)),
          budgetPx: 8,
          passed: maximumPreviewMovementPx <= 8
        };
        if (maximumPreviewMovementPx > 8) {
          throw new Error('Sandbox preview/workshop controls shifted ' +
            maximumPreviewMovementPx.toFixed(1) +
            'px during startup; maximum allowed movement is 8px.');
        }
      }
      item.ok = true;
    } catch (e) {
      const confirmedBotChallenges = localFailures.filter(function (resource) {
        return resource.sameOrigin === true &&
          String(resource.server || '').toLowerCase() === 'cloudflare' &&
          String(resource.cfMitigated || '').toLowerCase() === 'challenge';
      });
      const challengeOnly = localFailures.length > 0 &&
        confirmedBotChallenges.length === localFailures.length &&
        pageErrors.length === 0 &&
        nonLocalFailures.length === 0 &&
        requestFailures.every(function (request) {
          return confirmedBotChallenges.some(function (resource) { return resource.url === request.url; }) ||
            request.error === 'net::ERR_ABORTED';
        }) &&
        !consoleErrors.some(function (message) { return /content security policy|violates the following/i.test(message); });
      if (challengeOnly) {
        item.inconclusive = true;
        item.inconclusiveReason = 'Cloudflare Bot Fight Mode issued managed challenges to this automated browser; runtime was not marked as passed or as an application defect.';
        item.protectionChallenge = {
          product: 'Cloudflare Bot Fight Mode',
          action: 'managed_challenge',
          affectedResourceCount: confirmedBotChallenges.length,
          sampleResources: confirmedBotChallenges.slice(0, 12).map(function (resource) {
            return {
              status: resource.status,
              url: resource.url,
              cfRay: resource.cfRay,
              cfMitigated: resource.cfMitigated
            };
          })
        };
        item.failure = null;
        item.diagnostics.push('INCONCLUSIVE: ' + item.inconclusiveReason);
      } else {
        item.failure = msg(e);
      }
      item.diagnostics.push.apply(item.diagnostics, pageErrors.map(function (x) { return 'pageerror: ' + x; }));
      item.diagnostics.push.apply(item.diagnostics, localFailures.map(function (x) { return 'resource ' + x.status + ': ' + x.url; }));
      item.diagnostics.push.apply(item.diagnostics, consoleErrors.slice(0, 8).map(function (x) { return 'console: ' + x; }));
      item.diagnostics.push.apply(item.diagnostics, requestFailures.slice(0, 8).map(function (x) { return 'requestfailed (' + x.type + '): ' + x.url + ' ' + x.error; }));
      item.diagnostics.push.apply(item.diagnostics, nonLocalFailures.slice(0, 8).map(function (x) { return 'external resource ' + x.status + ' (' + x.type + '): ' + x.url; }));
      item.screenshot = path.join(out, app.id + (item.inconclusive ? '-INCONCLUSIVE.png' : '-FAIL.png'));
      await page.screenshot({ path: item.screenshot, fullPage: false, animations: 'disabled' }).catch(function () {});
    }
    const perf=item.performance?.afterInteraction||item.entry?.performance||{};
    const a11y=item.accessibilityAudit||{};
    const inventory=item.entry?.accessibility||{};
    console.log('[' + String(index + 1).padStart(2, '0') + '/' + routesToTest.length + '] ' + (item.ok ? 'PASS ' : item.inconclusive ? 'INCONCLUSIVE ' : 'FAIL ') + app.id +
      ' HTTP=' + (item.httpStatus || 'ERR') + ' controls=' + (item.entry ? item.entry.controls : 0) +
      ' action=' + (item.interaction ? item.interaction.method : 'none') +
      ' LCP='+(perf.lcpMs==null?'n/a':perf.lcpMs+'ms')+' CLS='+(perf.cls==null?'n/a':perf.cls)+
      ' labEventP75='+(perf.interactionP75Ms==null?'n/a':perf.interactionP75Ms+'ms (n='+(perf.interactionSamples||0)+')')+' LoAF='+(perf.longAnimationFrameCount||0)+
      ' slowRes='+(perf.slowResources?.length||0)+' dupRes='+(perf.duplicateResources?.length||0)+
      ' axe='+(a11y.status==='complete'?a11y.violations.length:'n/a')+' unnamed='+(inventory.unnamedControlCount||0)+
      ' smallTargetCandidates='+(inventory.smallTargetCount||0)+' exceptionCandidates='+(inventory.smallTargetReviewCount||0)+(item.failure ? ' reason=' + item.failure : ''));
    await context.close();
  }
} catch (e) {
  setupFailures.push(msg(e));
  console.error('AUDIT SETUP FAILURE: ' + msg(e));
} finally {
  if (browser) await browser.close();
}
const memoryFor = function (item) {
  return item.performance?.afterInteraction?.memory || item.entry?.performance?.memory || null;
};
const heapSamples = results.map(function (item) {
  return memoryFor(item)?.jsHeapUsedBytes;
}).filter(function (value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
});
const distinctHeapSamples = new Set(heapSamples);
const jsHeapCounterQuality = heapSamples.length === 0
  ? 'unsupported'
  : heapSamples.length < 2
    ? 'insufficient'
    : distinctHeapSamples.size === 1
      ? 'constant'
      : 'variable';
const topResourceCandidates = function (field, label, limit) {
  return results.map(function (item) {
    const memory = memoryFor(item);
    return { app: item.id || item.app?.id || 'unknown', value: Number(memory?.[field] || 0) };
  }).filter(function (item) {
    return item.value > 0;
  }).sort(function (a, b) {
    return b.value - a.value;
  }).slice(0, limit || 8).map(function (item) {
    return { app: item.app, [label]: item.value };
  });
};
const axeIncompleteFindings = results.flatMap(function(item){
  return (item.accessibilityAudit?.incompleteFindings||[]).map(function(finding){return {app:item.id,title:item.title,...finding};});
});
const axeIncompleteByRuleMap = new Map();
for(const finding of axeIncompleteFindings){
  const key=finding.id||'unknown-rule';
  let row=axeIncompleteByRuleMap.get(key);
  if(!row){row={id:key,impact:finding.impact||'unknown',help:finding.help||'',helpUrl:finding.helpUrl||'',apps:new Set(),nodeCount:0,examples:[]};axeIncompleteByRuleMap.set(key,row);}
  row.apps.add(finding.app);
  row.nodeCount+=Number(finding.nodes)||0;
  if(row.examples.length<4)row.examples.push(...(finding.examples||[]).slice(0,4-row.examples.length).map(function(example){return {app:finding.app,...example};}));
}
const axeIncompleteByRule=[...axeIncompleteByRuleMap.values()].map(function(row){
  return {id:row.id,impact:row.impact,help:row.help,helpUrl:row.helpUrl,appCount:row.apps.size,apps:[...row.apps].slice(0,20),nodeCount:row.nodeCount,examples:row.examples};
}).sort(function(a,b){return b.appCount-a.appCount||b.nodeCount-a.nodeCount;});
const performanceFor=function(item){return item.performance?.afterInteraction||item.entry?.performance||{};};
const loafAttributionFor=function(item){return performanceFor(item).longFrameAttribution||{};};
const auditOrigin = new URL(baseUrl);
const firstPartyLoafApps = results.map(function (item) {
  const performance = performanceFor(item);
  const attribution = loafAttributionFor(item);
  const examples = (Array.isArray(performance.worstFrames) ? performance.worstFrames : [])
    .map(function (frame) {
      const scripts = (Array.isArray(frame.scripts) ? frame.scripts : []).filter(function (script) {
        const rawSource = String(script.source || script.invoker || '').trim();
        if (!rawSource) return false;
        try {
          const parsed = new URL(rawSource, auditOrigin);
          return parsed.origin === auditOrigin.origin && parsed.pathname.startsWith('/curioid/');
        } catch { return false; }
      });
      if (!scripts.length) return null;
      return {
        durationMs: Math.round(Number(frame.durationMs) || 0),
        blockingMs: Math.round(Number(frame.blockingMs) || 0),
        scripts: scripts.slice(0, 4).map(function (script) {
          return {
            source: String(script.source || script.invoker || '').slice(0, 240),
            function: String(script.function || '').slice(0, 100),
            durationMs: Math.round(Number(script.durationMs) || 0),
            forcedLayoutMs: Math.round(Number(script.forcedLayoutMs) || 0)
          };
        })
      };
    }).filter(Boolean).sort(function (a, b) {
      return b.durationMs - a.durationMs || b.blockingMs - a.blockingMs;
    });
  const firstPartyFrameCount = Number(attribution.firstParty || 0);
  if (!firstPartyFrameCount) return null;
  const blockingFrameCount = Number(attribution.blockingFirstParty || 0);
  return {
    app: item.id || item.app?.id || 'unknown',
    title: item.title || item.id || 'Unknown app',
    firstPartyFrameCount: firstPartyFrameCount,
    blockingFrameCount: blockingFrameCount,
    maxObservedFrameDurationMs: examples.length ? examples[0].durationMs : null,
    maxObservedBlockingMs: examples.length
      ? Math.max.apply(null, examples.map(function (frame) { return frame.blockingMs; }))
      : null,
    examples: examples.slice(0, 4)
  };
}).filter(Boolean).sort(function (a, b) {
  return (b.maxObservedFrameDurationMs || 0) - (a.maxObservedFrameDurationMs || 0);
});
const firstPartyBlockingLoafApps = firstPartyLoafApps.filter(function (app) {
  return app.blockingFrameCount > 0;
}).map(function (app) {
  const blockingExamples = app.examples.filter(function (frame) { return frame.blockingMs >= 50; });
  return {
    app: app.app,
    title: app.title,
    blockingFrameCount: app.blockingFrameCount,
    maxObservedBlockingMs: blockingExamples.length
      ? Math.max.apply(null, blockingExamples.map(function (frame) { return frame.blockingMs; }))
      : app.maxObservedBlockingMs,
    examples: blockingExamples.slice(0, 3)
  };
}).sort(function (a, b) {
  return (b.maxObservedBlockingMs || 0) - (a.maxObservedBlockingMs || 0);
});
const safeInteractionApps=results.map(function(item){
  const evidence=item.safeInteractionCoverage||safeInteractionEvidence(item.interaction);
  return {app:item.id||item.app?.id||'unknown',title:item.title||item.id||'Unknown app',actionCount:Number(evidence.actionCount||0),
    targetActionCount:Number(evidence.targetActionCount||3),coverageMet:Boolean(evidence.coverageMet),targetFrameType:evidence.targetFrameType||'unknown',
    targetFrameUrl:evidence.targetFrameUrl||'',candidateCounts:evidence.candidateCounts||{},
    actions:(evidence.actions||[]).map(function(action){return {sequence:action.sequence,type:action.type,label:action.label,ok:action.ok};})};
});
const safeInteractionTypeCounts={};
safeInteractionApps.forEach(function(app){app.actions.forEach(function(action){safeInteractionTypeCounts[action.type]=(safeInteractionTypeCounts[action.type]||0)+1;});});
const report = { baseUrl: baseUrl, testedAt: new Date().toISOString(), expectedCatalogueApps: catalogueCount, catalogueAppsTested: catalogueCount,
  additionalRoutesTested: additionalRouteCount, totalRoutesExpected: totalRoutes, testedApps: results.length,
  thumbnailDelivery: thumbnailDelivery,
  passed: results.filter(function (x) { return x.ok; }).length,
  failed: results.filter(function (x) { return !x.ok && !x.inconclusive; }).length,
  inconclusive: results.filter(function (x) { return x.inconclusive; }).length,
  inconclusiveApps: results.filter(function (x) { return x.inconclusive; }).map(function (x) { return {id:x.id,title:x.title,reason:x.inconclusiveReason,protectionChallenge:x.protectionChallenge}; }),
  interactionCoverage:{targetActionsPerApp:3,appsWithAtLeastOneAction:safeInteractionApps.filter(function(app){return app.actionCount>0;}).length,
    appsMeetingThreeActionTarget:safeInteractionApps.filter(function(app){return app.actionCount>=3;}).length,
    appsBelowThreeActions:safeInteractionApps.filter(function(app){return app.actionCount<3;}),totalSafeActions:safeInteractionApps.reduce(function(sum,app){return sum+app.actionCount;},0),
    actionTypeCounts:safeInteractionTypeCounts,perApp:safeInteractionApps},
  consoleErrorCount: results.reduce(function(n,x){return n+(x.consoleErrors ? x.consoleErrors.length : 0);},0),
  requestFailureCount: results.reduce(function(n,x){return n+(x.requestFailures ? x.requestFailures.length : 0);},0),
  accessibility:{
    axeAuditedApps:results.filter(function(x){return x.accessibilityAudit?.status==='complete';}).length,
    serious:results.reduce(function(n,x){return n+(x.accessibilityAudit?.serious||0);},0),
    critical:results.reduce(function(n,x){return n+(x.accessibilityAudit?.critical||0);},0),
    violationRules:results.reduce(function(n,x){return n+(x.accessibilityAudit?.violations?.length||0);},0),
    unnamedControls:results.reduce(function(n,x){return n+(x.entry?.accessibility?.unnamedControlCount||0);},0),
    unlabeledFormControls:results.reduce(function(n,x){return n+(x.entry?.accessibility?.unlabeledFormControlCount||0);},0),
    unresolvedTargetSizeCandidates:results.reduce(function(n,x){return n+(x.entry?.accessibility?.smallTargetCount||0)+(x.mobile?.accessibility?.smallTargetCount||0);},0),
    detectedTargetSizeExceptionCandidates:results.reduce(function(n,x){return n+(x.entry?.accessibility?.smallTargetReviewCount||0)+(x.mobile?.accessibility?.smallTargetReviewCount||0);},0),
    manualReviewCount:results.reduce(function(n,x){return n+(x.manualReviewItems?.length||0);},0),
    manualReviewItems:results.flatMap(function(x){return (x.manualReviewItems||[]).map(function(item){return {app:x.id,title:x.title,...item};});}),
    axeUnavailableApps:results.filter(function(x){return x.accessibilityAudit?.status==='unavailable';}).map(function(x){return {id:x.id,title:x.title,reason:x.accessibilityAudit?.error||'analyzer could not complete'};}),
    axeIncompleteRules:axeIncompleteByRule.length,
    axeIncompleteInstances:results.reduce(function(n,x){return n+(x.accessibilityAudit?.incomplete||0);},0),
    axeIncompleteByRule:axeIncompleteByRule,
    axeIncompleteFindings:axeIncompleteFindings,
    duplicateIds:results.reduce(function(n,x){return n+(x.entry?.accessibility?.duplicateIdCount||0);},0)
  },
  performance:{
    appsWithLcp:results.filter(function(x){return x.entry?.performance?.lcpMs!=null;}).length,
    appsWithInteractionSamples:results.filter(function(x){return (performanceFor(x).interactionSamples||0)>0;}).length,
    appsWithAtLeastThreeScriptedInteractions:results.filter(function(x){return (performanceFor(x).interactionSamples||0)>=3;}).length,
    appsWithLimitedScriptedInteractionSamples:results.filter(function(x){const n=performanceFor(x).interactionSamples||0;return n>0&&n<3;}).length,
    longAnimationFrames:results.reduce(function(n,x){return n+(performanceFor(x).longAnimationFrameCount||0);},0),
    firstPartyLongAnimationFrames:results.reduce(function(n,x){return n+(loafAttributionFor(x).firstParty||0);},0),
    cloudflareEdgeLongAnimationFrames:results.reduce(function(n,x){return n+(loafAttributionFor(x).cloudflareEdge||0);},0),
    thirdPartyLongAnimationFrames:results.reduce(function(n,x){return n+(loafAttributionFor(x).thirdParty||0);},0),
    mixedLongAnimationFrames:results.reduce(function(n,x){return n+(loafAttributionFor(x).mixed||0);},0),
    unattributedLongAnimationFrames:results.reduce(function(n,x){return n+(loafAttributionFor(x).unattributed||0);},0),
    firstPartyBlockingLongAnimationFrames:results.reduce(function(n,x){return n+(loafAttributionFor(x).blockingFirstParty||0);},0),
    firstPartyLoafApps:firstPartyLoafApps,
    firstPartyBlockingLoafApps:firstPartyBlockingLoafApps,
    slowResources:results.reduce(function(n,x){return n+(x.performance?.afterInteraction?.slowResources?.length||x.entry?.performance?.slowResources?.length||0);},0),
    duplicateResources:results.reduce(function(n,x){return n+(x.performance?.afterInteraction?.duplicateResources?.length||x.entry?.performance?.duplicateResources?.length||0);},0),
    appsWithJsHeapSamples: heapSamples.length,
    jsHeapCounterQuality: jsHeapCounterQuality,
    jsHeapCounterDistinctValues: distinctHeapSamples.size,
    maxJsHeapUsedBytes: jsHeapCounterQuality === 'variable' ? Math.max(...heapSamples) : null,
    maxCanvasSurfaceRgbaBytesLowerBound: results.reduce(function(max,x){
      const m=memoryFor(x);
      return Math.max(max,m?.canvasSurfaceRgbaBytesLowerBound||0);
    },0),
    maxDomNodeCount: results.reduce(function(max,x){
      const m=memoryFor(x);
      return Math.max(max,m?.domNodeCount||0);
    },0),
    resourceCandidates: {
      largestDomTrees: topResourceCandidates('domNodeCount', 'domNodes', 8),
      largestCanvasSurfaces: topResourceCandidates('canvasSurfaceRgbaBytesLowerBound', 'rgbaBytesLowerBound', 8),
      mostMediaElements: topResourceCandidates('mediaElementCount', 'mediaElements', 8),
      mostIframes: topResourceCandidates('iframeCount', 'iframes', 8)
    }
  },
  coverageGapCount:results.reduce(function(n,x){return n+(x.coverageGaps?.length||0);},0),
  coverageGaps:results.flatMap(function(x){return (x.coverageGaps||[]).map(function(gap){return {app:x.id,title:x.title,...gap};});}),
  cancelledRequestCount:results.reduce(function(n,x){return n+(x.cancelledRequests?.length||0)+(x.mobile?.cancelledRequests?.length||0);},0),
  setupFailures: setupFailures, results: results };
await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  let summary = '# CURIOID live app-entry audit\n\n- Catalogue apps tested: **' + report.catalogueAppsTested + ' / ' + report.expectedCatalogueApps + '**\n- Extra routes tested: **' + report.additionalRoutesTested + '**\n- Passed: **' + report.passed + '**\n- Failed: **' + report.failed + '**\n- Inconclusive due to confirmed Cloudflare protection: **' + report.inconclusive + '**\n- Console errors recorded: **' + report.consoleErrorCount + '**\n- Failed requests recorded: **' + report.requestFailureCount + '**\n- Target: ' + baseUrl + '\n\n';
  summary += '- Direct network thumbnails (service workers blocked): **' + report.thumbnailDelivery.verified + ' / ' + report.thumbnailDelivery.expected + '** verified; **' + report.thumbnailDelivery.failed + '** failed; **' + report.thumbnailDelivery.inconclusive + '** inconclusive.\n';
  summary += '- Safe interaction coverage: **' + report.interactionCoverage.appsMeetingThreeActionTarget + ' / ' + report.testedApps + '** apps completed at least three distinct non-destructive actions; **' + report.interactionCoverage.totalSafeActions + '** actions total. Interaction types: ' + Object.entries(report.interactionCoverage.actionTypeCounts).map(function(entry){return entry[0] + '=' + entry[1];}).join(', ') + '. Separate from Event Timing samples and field INP.\\n';
  summary += '- Axe audits: **' + report.accessibility.axeAuditedApps + ' / ' + report.testedApps + '** complete; unavailable: **' + report.accessibility.axeUnavailableApps.length + '**; incomplete/manual-review instances: **' + report.accessibility.axeIncompleteInstances + '** across **' + report.accessibility.axeIncompleteRules + ' unique rules** (not violations); serious/critical violations: **' + report.accessibility.serious + ' / ' + report.accessibility.critical + '**; unnamed controls: **' + report.accessibility.unnamedControls + '**; unlabeled form fields: **' + report.accessibility.unlabeledFormControls + '**; unresolved small-target manual-review candidates: **' + report.accessibility.unresolvedTargetSizeCandidates + '**; detected exception candidates: **' + report.accessibility.detectedTargetSizeExceptionCandidates + '**; duplicate IDs: **' + report.accessibility.duplicateIds + '**\\n';
  summary += '- Performance samples: **' + report.performance.appsWithLcp + ' synthetic LCP**, **' + report.performance.appsWithInteractionSamples + ' apps with scripted interaction samples**; sample coverage ≥3 unique interactions: **' + report.performance.appsWithAtLeastThreeScriptedInteractions + '**; limited samples: **' + report.performance.appsWithLimitedScriptedInteractionSamples + '**; not field INP. LoAFs: **' + report.performance.longAnimationFrames + '** (first-party **' + report.performance.firstPartyLongAnimationFrames + '**, Cloudflare edge instrumentation **' + report.performance.cloudflareEdgeLongAnimationFrames + '**, third-party **' + report.performance.thirdPartyLongAnimationFrames + '**, mixed **' + report.performance.mixedLongAnimationFrames + '**, unattributed **' + report.performance.unattributedLongAnimationFrames + '**); first-party blocking LoAFs: **' + report.performance.firstPartyBlockingLongAnimationFrames + '** across **' + report.performance.firstPartyBlockingLoafApps.length + ' app(s)**; slow-resource candidates: **' + report.performance.slowResources + '**; duplicate-resource candidates: **' + report.performance.duplicateResources + '**. Browser-aborted requests are counted separately from failed deliveries.\\n\\n';
  const heapSummary = report.performance.jsHeapCounterQuality === 'variable'
    ? 'largest varied JS heap sample: **' + report.performance.maxJsHeapUsedBytes + ' bytes**'
    : report.performance.jsHeapCounterQuality === 'constant'
      ? '**non-discriminating** (the same JS-heap counter value appeared across ' + report.performance.appsWithJsHeapSamples + ' apps)'
      : '**unavailable or insufficient**';
  summary += '- Browser memory inventory: **' + report.performance.appsWithJsHeapSamples + ' JS-heap samples**; ' + heapSummary + '; largest canvas RGBA backing-store lower bound: **' + report.performance.maxCanvasSurfaceRgbaBytesLowerBound + ' bytes**; maximum DOM nodes: **' + report.performance.maxDomNodeCount + '**. Canvas bytes are a minimum RGBA surface estimate, not GPU or total process RAM.\\n\\n';
  summary += '| App | HTTP | Controls | Safe actions | LCP | CLS | Lab event p75 (n) | LoAF | Axe | Status |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---|\n';
  results.forEach(function(x){
    const p=x.performance?.afterInteraction||x.entry?.performance||{},a=x.accessibilityAudit||{};
    const safeActions=x.safeInteractionCoverage?.actionCount||0;
    summary+='| '+x.title+' ('+x.id+') | '+(x.httpStatus||'ERR')+' | '+(x.entry?x.entry.controls:0)+' | '+safeActions+' / 3 | '+
      (p.lcpMs==null?'n/a':p.lcpMs+'ms')+' | '+(p.cls==null?'n/a':p.cls)+' | '+
      (p.interactionP75Ms==null?'n/a':p.interactionP75Ms+'ms (n='+(p.interactionSamples||0)+')')+' | '+(p.longAnimationFrameCount||0)+' | '+
      (a.status==='complete'?a.violations.length:'n/a')+' | '+(x.ok?'PASS':x.inconclusive?'INCONCLUSIVE':'FAIL')+' |\n';
  });
  summary += '\n*Lab event p75 is a scripted-session sample, not field INP or a real-user percentile. Pending images, browser cancellations, Axe-incomplete findings and exception-screened targets are separate from confirmed failures. Sub-24px target candidates are manual-review items, not automated WCAG violations, because Equivalent and Essential exceptions require context.*\n';
  if(report.accessibility.axeIncompleteByRule.length) summary += '\\n## Axe incomplete findings (manual review, not violations)\\n' + report.accessibility.axeIncompleteByRule.slice(0,30).map(function(rule){return '- **'+rule.id+'** ('+rule.appCount+' app(s), '+rule.nodeCount+' node(s)): '+rule.help+'; example '+(rule.examples[0]?.app||'')+' '+(rule.examples[0]?.target||'');}).join('\\n') + '\\n';
  if(report.performance.firstPartyLoafApps.length) {
     summary += '\n## First-party long-animation frames by app (≥50 ms frame duration; not necessarily blocking)\n' +
       report.performance.firstPartyLoafApps.map(function(app) {
         const scripts = Array.from(new Set(app.examples.flatMap(function(frame) {
           return frame.scripts.map(function(script) {
             try {
               const parsed = new URL(script.source, auditOrigin);
               return parsed.origin === auditOrigin.origin ? parsed.pathname : script.source;
             } catch { return script.source; }
           });
         }))).slice(0, 6);
         return '- **' + app.title + ' (' + app.app + ')**: ' + app.firstPartyFrameCount +
           ' first-party LoAF(s); highest observed frame duration: ' +
           (app.maxObservedFrameDurationMs == null ? 'not present in detailed samples' : app.maxObservedFrameDurationMs + ' ms') +
           '; maximum input-blocking duration: ' +
           (app.maxObservedBlockingMs == null ? 'not sampled' : app.maxObservedBlockingMs + ' ms') +
           '; script evidence: ' + (scripts.length ? scripts.join(', ') : 'source unavailable');
       }).join('\n') + '\n';
   }
  if(report.performance.firstPartyBlockingLoafApps.length) {
     summary += '\n## First-party blocking LoAFs (≥50 ms; app-level evidence)\n' +
       report.performance.firstPartyBlockingLoafApps.map(function(app) {
         const scripts = Array.from(new Set(app.examples.flatMap(function(frame) {
           return frame.scripts.map(function(script) {
             try {
               const parsed = new URL(script.source, auditOrigin);
               return parsed.origin === auditOrigin.origin ? parsed.pathname : script.source;
             } catch { return script.source; }
           });
         }))).slice(0, 6);
         return '- **' + app.title + ' (' + app.app + ')**: ' + app.blockingFrameCount +
           ' first-party blocking frame(s); highest observed main-thread blocking: ' +
           (app.maxObservedBlockingMs == null ? 'not available' : app.maxObservedBlockingMs + ' ms') +
           '; script evidence: ' + (scripts.length ? scripts.join(', ') : 'source unavailable');
       }).join('\n') + '\n';
   }
   if(report.interactionCoverage.appsBelowThreeActions.length) {
     summary += '\\n## Apps below three safe scripted interactions (coverage gaps, not defects)\\n' +
       report.interactionCoverage.appsBelowThreeActions.map(function(app) {
         return '- **' + app.title + ' (' + app.app + ')**: ' + app.actionCount +
           '/3 safe actions; candidates: ' + JSON.stringify(app.candidateCounts) +
           '; exercised: ' + (app.actions.map(function(action){return action.type + ' / ' + action.label;}).join(', ') || 'none');
       }).join('\\n') + '\\n';
   }
   if(report.manualReviewCount) summary += '\n## Manual review items (not confirmed failures)\n' + report.manualReviewItems.map(function(item){return '- **'+item.title+' ('+item.app+')** ['+item.criterion+']: '+item.detail;}).join('\n') + '\n';
  if (report.coverageGapCount) summary += '\n## Diagnostic coverage gaps (not app failures)\n' + report.coverageGaps.map(function(gap){return '- **'+gap.title+' ('+gap.app+')**: '+gap.detail;}).join('\n') + '\n';
  if (report.accessibility.axeUnavailableApps.length) summary += '\n## Accessibility analyzer unavailable\n' + report.accessibility.axeUnavailableApps.map(function(app){return '- **'+app.title+' ('+app.id+')**: '+app.reason;}).join('\n') + '\n';
  if (report.inconclusive) summary += '\n## Inconclusive due to Cloudflare protection\n' + report.inconclusiveApps.map(function (x) { return '- **' + x.title + '**: ' + x.reason + ' (sample challenged resources: ' + ((x.protectionChallenge?.sampleResources || []).length) + ')'; }).join('\n') + '\n';
  if (report.failed) summary += '\\n## Failures\\n' + results.filter(function (x) { return !x.ok && !x.inconclusive; }).map(function (x) { return '- **' + x.title + '**: ' + x.failure; }).join('\\n') + '\\n';
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
}
console.log('LIVE APP ENTRY AUDIT: ' + report.passed + ' passed; ' + report.failed + ' failed; ' + report.inconclusive + ' inconclusive due to confirmed edge protection (' + report.catalogueAppsTested + ' catalogue apps plus ' + report.additionalRoutesTested + ' extra route(s)). Console errors: ' + report.consoleErrorCount + '; failed requests: ' + report.requestFailureCount + '.');
if (setupFailures.length || report.failed || report.inconclusive > 0 || report.catalogueAppsTested !== report.expectedCatalogueApps || report.testedApps !== report.catalogueAppsTested + report.additionalRoutesTested || report.thumbnailDelivery.expected !== report.expectedCatalogueApps || report.thumbnailDelivery.verified !== report.thumbnailDelivery.expected || report.thumbnailDelivery.failed > 0 || report.thumbnailDelivery.inconclusive > 0) process.exitCode = 1;
