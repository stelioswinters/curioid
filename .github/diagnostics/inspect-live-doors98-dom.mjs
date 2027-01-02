#!/usr/bin/env node
import { createRequire } from 'node:module';
import { attachCurioidOriginRateLimitBreaker, createCurioidAuditUserAgent } from '../scripts/curioid-audit-user-agent.mjs';

const require=createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON||process.cwd()+'/package.json');
const {chromium}=require('playwright');
const origin=new URL((process.argv[2]||'https://curioid.pages.dev/').replace(/\/?$/,'/'));
if(origin.origin!=='https://curioid.pages.dev'||origin.pathname!=='/') {
  throw new Error('DOM inspector is restricted to the canonical production origin.');
}

const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
const context=await browser.newContext({
  userAgent:createCurioidAuditUserAgent(browser,'Doors98-DOM-Inspector'),
  viewport:{width:1365,height:960},
  deviceScaleFactor:1,
  reducedMotion:'reduce',
  serviceWorkers:'block'
});
attachCurioidOriginRateLimitBreaker(context, origin.origin);
const page=await context.newPage();
page.setDefaultTimeout(12000);
const failures=[];
page.on('pageerror',error=>failures.push(String(error?.message||error).slice(0,500)));
page.on('requestfailed',request=>{
  const error=request.failure()?.errorText||'';
  if(!/ERR_ABORTED/i.test(error)&&request.url().startsWith(origin.origin)) {
    failures.push('Request failed: '+request.url()+' '+error);
  }
});

async function snapshot(route,label) {
  const url=new URL(route,origin);
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000});
  if(!response||response.status()!==200)throw new Error(label+' returned a non-200 response.');
  await page.waitForFunction(()=>!!document.body&&document.body.children.length>0,null,{timeout:15000});
  await page.waitForTimeout(1200);
  const data=await page.evaluate(()=>{
    const all=Array.from(document.querySelectorAll('*'));
    const byTag=Object.create(null);
    const dataAttributes=Object.create(null);
    const ids=new Map();
    let hiddenAttributeCount=0,ariaHiddenCount=0,inlineDisplayNoneCount=0;
    for(const element of all){
      const tag=element.tagName.toLowerCase();
      byTag[tag]=(byTag[tag]||0)+1;
      if(element.hidden)hiddenAttributeCount++;
      if(element.getAttribute('aria-hidden')==='true')ariaHiddenCount++;
      if(/display\s*:\s*none/i.test(element.getAttribute('style')||''))inlineDisplayNoneCount++;
      if(element.id)ids.set(element.id,(ids.get(element.id)||0)+1);
      for(const attribute of Array.from(element.attributes)){
        if(attribute.name.startsWith('data-doors98-'))dataAttributes[attribute.name]=(dataAttributes[attribute.name]||0)+1;
      }
    }
    const duplicateIds=[...ids].filter(([,count])=>count>1).map(([id,count])=>({id,count})).slice(0,40);
    const roots=Array.from(document.querySelectorAll(
      'main,[role="main"],section,article,aside,dialog,[role="tabpanel"],[data-workspace],[data-doors98-program],[data-native-program-view],[data-doors98-mode],[data-doors98-panel]'
    ));
    const subtrees=roots.map(element=>({
      tag:element.tagName.toLowerCase(),
      id:element.id||'',
      classes:typeof element.className==='string'?element.className.trim().split(/\s+/).slice(0,5):[],
      selectorHints:Array.from(element.attributes).filter(a=>a.name.startsWith('data-')).slice(0,8).map(a=>[a.name,a.value.slice(0,80)]),
      descendants:element.querySelectorAll('*').length,
      directChildren:element.children.length,
      hidden:!!element.hidden,
      ariaHidden:element.getAttribute('aria-hidden')==='true',
      inlineDisplayNone:/display\s*:\s*none/i.test(element.getAttribute('style')||''),
      sampleText:(element.textContent||'').trim().replace(/\s+/g,' ').slice(0,100)
    })).sort((a,b)=>b.descendants-a.descendants).slice(0,40);
    const canvases=Array.from(document.querySelectorAll('canvas')).map(canvas=>({
      id:canvas.id||'',
      width:canvas.width,
      height:canvas.height,
      cssWidth:Math.round(canvas.getBoundingClientRect().width),
      cssHeight:Math.round(canvas.getBoundingClientRect().height),
      potentialRgbaBytes:canvas.width*canvas.height*4,
      visible:!!(canvas.getClientRects().length&&getComputedStyle(canvas).visibility!=='hidden')
    }));
    const frames=Array.from(document.querySelectorAll('iframe')).map(frame=>{
      const rect=frame.getBoundingClientRect();
      return {
        id:frame.id||'',
        src:frame.getAttribute('src')||'',
        sandbox:frame.getAttribute('sandbox')||'',
        width:Math.round(rect.width),
        height:Math.round(rect.height),
        hidden:!!frame.hidden
      };
    });
    const templates=Array.from(document.querySelectorAll('template')).map(template=>({
      id:template.id||'',
      directChildren:template.content.children.length,
      descendants:template.content.querySelectorAll('*').length,
      markupChars:template.innerHTML.length
    })).sort((a,b)=>b.descendants-a.descendants).slice(0,40);
    const main=document.querySelector('main,[role="main"]');
    const mainDirectChildren=main?Array.from(main.children).map(element=>({
      tag:element.tagName.toLowerCase(),
      id:element.id||'',
      classes:typeof element.className==='string'?element.className.trim().slice(0,160):'',
      descendants:element.querySelectorAll('*').length,
      hidden:!!element.hidden,
      ariaHidden:element.getAttribute('aria-hidden')==='true'
    })).sort((a,b)=>b.descendants-a.descendants).slice(0,60):[];
    return {
      title:document.title,
      url:location.href,
      documentElementCount:all.length,
      bodyChildCount:document.body.children.length,
      tagCounts:byTag,
      hiddenAttributeCount,
      ariaHiddenCount,
      inlineDisplayNoneCount,
      duplicateIds,
      duplicateIdCount:[...ids.values()].filter(count=>count>1).length,
      dataDoors98Attributes:dataAttributes,
      largestSubtrees:subtrees,
      mainDirectChildren,
      templates,
      canvases,
      frames,
      scriptCount:document.scripts.length,
      styleElementCount:document.querySelectorAll('style').length,
      stylesheetLinkCount:document.querySelectorAll('link[rel~="stylesheet"]').length,
      optionalJsHeapBytes:typeof performance.memory?.usedJSHeapSize==='number'?performance.memory.usedJSHeapSize:null
    };
  });
  return {label,httpStatus:response.status(),...data};
}

try {
  const routes=[
    await snapshot('apps/doors98/','Doors98 default desktop'),
    await snapshot('apps/doors98/?workspace=sandbox-os','Doors98 Sandbox workspace')
  ];
  console.log(JSON.stringify({
    status:'inspected',
    testedAt:new Date().toISOString(),
    method:'Read-only DOM inventory; no clicks, imports, saves, deletes or user-data reads',
    routes,
    runtimeErrors:failures
  },null,2));
  if(failures.length)throw new Error('Read-only DOM inventory observed runtime/request failures: '+JSON.stringify(failures.slice(0,10)));
}finally{
  await context.close().catch(()=>{});
  await browser.close().catch(()=>{});
}
