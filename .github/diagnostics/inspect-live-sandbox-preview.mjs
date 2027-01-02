#!/usr/bin/env node
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { attachCurioidOriginRateLimitBreaker, createCurioidAuditUserAgent } from '../scripts/curioid-audit-user-agent.mjs';

const require=createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON||process.cwd()+'/package.json');
const {chromium}=require('playwright');
const origin=new URL((process.argv[2]||'https://curioid.pages.dev/').replace(/\/?$/,'/'));
if(origin.origin!=='https://curioid.pages.dev'||origin.pathname!=='/')throw new Error('Inspector is restricted to the canonical production origin.');
const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
const context=await browser.newContext({userAgent:createCurioidAuditUserAgent(browser,'Sandbox-Preview-Inspector'),viewport:{width:1365,height:960},serviceWorkers:'block'});
attachCurioidOriginRateLimitBreaker(context, origin.origin);
const page=await context.newPage();
page.setDefaultTimeout(12000);
const consoleErrors=[];
page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text().slice(0,1000));});
try{
 const url=new URL('apps/doors98/?workspace=sandbox-os',origin);
 const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000});
 if(!response||response.status()!==200)throw new Error('Doors98 Sandbox route did not return HTTP 200.');
 await page.waitForFunction(()=>!!document.querySelector('iframe[data-sandbox-preview]'),null,{timeout:20000});
 await page.waitForTimeout(1800);
 const frameInfo=await page.locator('iframe[data-sandbox-preview]').evaluate(f=>({
  src:f.getAttribute('src')||'',
  sandbox:f.getAttribute('sandbox')||'',
  name:f.name||'',
  status:document.querySelector('[data-sandbox-status]')?.textContent?.trim()||''
 }));
 const candidates=page.frames().filter(f=>f.url().startsWith('blob:'));
 const output=[];
 for(const frame of candidates){
  let html=null,fetchError=null,frameError=null;
  try{
   html=await page.evaluate(async blobUrl=>{
    const response=await fetch(blobUrl,{cache:'no-store'});
    if(!response.ok)throw new Error('Blob fetch returned HTTP '+response.status);
    return await response.text();
   },frame.url());
  }catch(e){fetchError=String(e?.message||e);}
  if(html===null){
   try{
    html=await frame.evaluate(()=>document.documentElement?.outerHTML||'');
   }catch(e){frameError=String(e?.message||e);}
  }
  if(typeof html==='string'){
   const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map((m,index)=>{
    const source=m[2]||'';
    const hash='sha256-'+createHash('sha256').update(source,'utf8').digest('base64');
    return {index,attributes:m[1]||'',length:source.length,hash,sourcePreview:source.slice(0,2200)};
   });
   output.push({
    frameUrl:frame.url(),htmlLength:html.length,fetchError,frameError,
    htmlPreview:html.slice(0,900),scripts
   });
  }else output.push({frameUrl:frame.url(),fetchError,frameError,htmlUnavailable:true});
 }
 console.log(JSON.stringify({
  status:'inspected',url:url.href,httpStatus:response.status(),frameInfo,
  blobFrameCount:candidates.length,frames:output,
  consoleErrors:consoleErrors.slice(0,12)
 },null,2));
 if(!candidates.length)throw new Error('No opaque Sandbox Blob frame was created; inspector could not obtain the runtime source.');
}finally{
 await context.close().catch(()=>{});
 await browser.close().catch(()=>{});
}
