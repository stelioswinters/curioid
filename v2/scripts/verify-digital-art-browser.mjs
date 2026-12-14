import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const base=(process.env.CURIOID_PREVIEW_URL||'http://127.0.0.1:4321/curioid/').replace(/\/?$/,'/');
const browser=await chromium.launch({headless:true});
const errors=[];
async function openApp(context,id) {
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(id+': '+error.message));
 page.on('response',response=>{if(response.status()>=400&&response.url().includes('/games/digital-art/'))errors.push(id+' asset failed: '+response.status()+' '+response.url());});
 const response=await page.goto(base+'apps/'+id+'/',{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200,id+' route failed.');
 const iframe=page.locator('.game-frame-window iframe');
 await iframe.waitFor({state:'attached'});
 await page.waitForFunction(()=>{
  const element=document.querySelector('.game-frame-window iframe');
  if(!element)return false;
  try {
   const url=new URL(element.contentWindow.location.href);
   return url.pathname.endsWith('/games/digital-art/index.html')&&element.contentDocument?.readyState==='complete';
  } catch(_) { return false; }
 },null,{timeout:30000});
 const frame=page.frames().find(item=>new URL(item.url()).pathname.endsWith('/games/digital-art/index.html'));
 assert.ok(frame,id+' did not create its Digital Art game frame.');
 await frame.waitForLoadState('load',{timeout:30000});
 const diagnostics=await frame.evaluate(()=>({
  url:location.href,
  readyState:document.readyState,
  state:document.documentElement.dataset.digitalArtState||'unset',
  title:document.title,
  error:document.querySelector('#digital-art-error')?.textContent||'',
  scripts:[...document.scripts].map(script=>script.getAttribute('src')).filter(Boolean),
  runtimeAvailable:Boolean(window.CurioidDigitalArt),
  runtimeIds:window.CurioidDigitalArt?.ids||[],
  registryAvailable:Boolean(window.CurioidProjects),
  mountAvailable:Boolean(document.getElementById('digital-art-mount')),
  resources:performance.getEntriesByType('resource').map(entry=>entry.name).filter(name=>/digital-art|legacy-category/i.test(name))
 }));
 assert.equal(diagnostics.state,'ready',id+' did not initialize correctly: '+JSON.stringify({diagnostics,errors}));
 assert.equal(await frame.locator('#digital-art-error:not([hidden])').count(),0,id+' showed a runtime error.');
 assert.equal(await frame.locator('canvas').count(),1,id+' did not render its canvas.');
 return {page,frame};
}
async function verifyPng(page,frame,selector,filename) {
 const [download]=await Promise.all([page.waitForEvent('download'),frame.locator(selector).click()]);
 assert.match(download.suggestedFilename(),filename);
 const path=await download.path();
 assert.ok(path,'PNG export did not create a file.');
 const png=await readFile(path);
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Export is not a valid PNG.');
}
try {
 const desktop=await browser.newContext({viewport:{width:1440,height:920},acceptDownloads:true});
 const fossil=await openApp(desktop,'chromatic-fossils');
 const plate=fossil.frame.locator('[data-plate-number]');
 const initialPlate=(await plate.textContent())?.trim();
 await fossil.frame.locator('[data-action="fossil-new"]').click();
 await fossil.frame.waitForFunction(previous=>(document.querySelector('[data-plate-number]')?.textContent||'').trim()!==previous,initialPlate);
 await fossil.frame.locator('[data-action="fossil-weird"]').click();
 await verifyPng(fossil.page,fossil.frame,'[data-action="fossil-export"]',/^chromatic-fossil\.png$/);
 await fossil.page.close();

 const organic=await openApp(desktop,'organic-errors');
 await organic.frame.locator('[data-action="organic-extreme"]').click();
 assert.equal(await organic.frame.locator('[data-range="branching"]').inputValue(),'24');
 const pause=organic.frame.locator('[data-action="organic-pause"]');
 await pause.click();
 assert.match((await pause.textContent())||'',/Resume/);
 await pause.click();
 assert.match((await pause.textContent())||'',/Pause/);
 await verifyPng(organic.page,organic.frame,'[data-action="organic-export"]',/^organic-error\.png$/);
 await organic.page.close();

 const faultline=await openApp(desktop,'faultline-portrait');
 const seed=faultline.frame.locator('[data-faultline-seed]');
 const oldSeed=(await seed.textContent())?.trim();
 await faultline.frame.locator('[data-action="faultline-mutate"]').click();
 await faultline.frame.waitForFunction(previous=>(document.querySelector('[data-faultline-seed]')?.textContent||'').trim()!==previous,oldSeed);
 await faultline.frame.locator('[data-action="faultline-extreme"]').click();
 assert.equal(await faultline.frame.locator('[data-range="faultline-fracture"]').inputValue(),'100');
 await verifyPng(faultline.page,faultline.frame,'[data-action="faultline-export"]',/^curioid-faultline-portrait\.png$/);
 await faultline.page.close();

 const motion=await openApp(desktop,'motion-residue');
 const box=await motion.frame.locator('.motion-canvas').boundingBox();
 assert.ok(box&&box.width>100&&box.height>100,'Motion Residue canvas has no usable pointer area.');
 await motion.page.mouse.move(box.x+box.width*.25,box.y+box.height*.4);
 await motion.page.mouse.down();
 await motion.page.mouse.move(box.x+box.width*.4,box.y+box.height*.3,{steps:5});
 await motion.page.mouse.move(box.x+box.width*.65,box.y+box.height*.6,{steps:5});
 await motion.page.mouse.up();
 await motion.frame.waitForFunction(()=>(document.querySelector('[data-motion-strokes]')?.textContent||'').trim()!=='0 TRACES');
 await motion.frame.locator('[data-action="motion-color"]').click();
 assert.equal(await motion.frame.locator('[data-action="motion-clear"]').count(),1);
 await verifyPng(motion.page,motion.frame,'[data-action="motion-export"]',/^motion-residue\.png$/);
 await motion.page.close();

 const negative=await openApp(desktop,'negative-space');
 const label=negative.frame.locator('[data-negative-seed]');
 const before=(await label.textContent())?.trim();
 await negative.frame.locator('[data-action="negative-new"]').click();
 await negative.frame.waitForFunction(previous=>(document.querySelector('[data-negative-seed]')?.textContent||'').trim()!==previous,before);
 await negative.frame.locator('[data-action="negative-invert"]').click();
 await verifyPng(negative.page,negative.frame,'[data-action="negative-export"]',/^curioid-negative-space\.png$/);
 await negative.page.close();
 await desktop.close();

 const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,acceptDownloads:true});
 for(const id of ['chromatic-fossils','organic-errors','faultline-portrait','motion-residue','negative-space']) {
   const app=await openApp(mobile,id);
   const measurements=await app.page.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth,frame:Math.round(document.querySelector('.game-frame-window iframe')?.getBoundingClientRect().width||0)}));
   assert.equal(measurements.page,measurements.viewport,id+' overflows horizontally on phone.');
   assert.ok(measurements.frame<=measurements.viewport,id+' frame exceeds phone width.');
   await app.frame.locator('canvas').waitFor({state:'visible'});
   await app.page.close();
 }
 await mobile.close();
 assert.deepEqual(errors,[],'Digital Art browser errors: '+errors.join('\n'));
 console.log('Digital Art Chromium acceptance passed: five original canvas tools, mutation/pause/input, PNG export, isolated runtime, mobile layouts and no runtime or asset errors.');
} finally {
 await browser.close();
}
