import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const port=4352,base='http://127.0.0.1:'+port+'/curioid/';
const bin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(bin,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{
 cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'
});
let output='',browser;
server.stdout.on('data',chunk=>output+=chunk.toString());
server.stderr.on('data',chunk=>output+=chunk.toString());

async function ready(url){
 for(let attempt=0;attempt<60;attempt++){
  if(server.exitCode!==null)throw new Error('Astro exited early. '+output);
  try{const response=await fetch(url,{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
  await delay(500);
 }
 throw new Error('Astro did not start. '+output);
}
async function waitForCatalogue(page,expanded){
 await page.waitForFunction(value=>document.querySelector('#catalogue')?.hidden===!value,expanded);
}
async function chooseLevel(page,mode){
 const settings=page.locator('#homepage-settings');
 if(!(await settings.evaluate(element=>element.open)))await settings.locator('summary').click();
 await page.locator(mode==='basic'?'#homepage-mode-basic':'#homepage-mode-advanced').click();
 assert.equal(await settings.evaluate(element=>element.open),false,'Selecting an experience level should close Settings.');
}
async function waitForExpertSections(page,visible){
 await page.waitForFunction(value=>{
  const sections=[...document.querySelectorAll('[data-advanced-section]')];
  return sections.length===4&&sections.every(section=>section.hidden===!value);
 },visible);
}
async function checkViewport(viewport){
 const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 const response=await page.goto(base,{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200,'The homepage must return HTTP 200 at '+viewport.name+'.');
 await page.waitForSelector('#homepage-mode-basic',{state:'attached'});
 await waitForCatalogue(page,false);
 assert.equal(await page.locator('.top-nav .homepage-mode-switch').count(),0,'The level selector must not appear in the main navigation.');
 assert.equal(await page.locator('#homepage-settings').evaluate(element=>element.open),false,'Settings should start closed.');
 const featuredTurns=page.locator('.featured-turn');
 const featureOriginLeft=await featuredTurns.first().evaluate(element=>element.getBoundingClientRect().left);
 const featureWindowWidth=await page.locator('#featured-window').evaluate(element=>element.getBoundingClientRect().width);
 assert.equal(await featuredTurns.count(),4,'Featured contains four groups.');
 for(let index=0;index<4;index++)assert.equal(await featuredTurns.nth(index).locator('[data-featured-id]').count(),4,'Each featured group contains four cards.');
 const featuredIds=await page.locator('[data-featured-id]').evaluateAll(elements=>elements.map(element=>element.getAttribute('data-featured-id')));
 assert.equal(featuredIds.length,16);
 assert.equal(new Set(featuredIds).size,16,'Featured cards must be distinct.');
 assert.ok(featuredIds.includes('threshold'),'Threshold appears in Featured.');
 assert.equal(await page.locator('#featured-count').textContent(),'01 / 04');
 for(let turn=0;turn<3;turn++){
  await page.locator('#featured-next').click();
  const expectedOffset=featureOriginLeft-(turn+1)*featureWindowWidth;
  await page.waitForFunction(expectedLeft=>{
   const first=document.querySelector('.featured-turn');
   return Boolean(first)&&Math.abs(first.getBoundingClientRect().left-expectedLeft)<3;
  },expectedOffset,{timeout:1500});
  const firstGroupLeft=await featuredTurns.first().evaluate(element=>element.getBoundingClientRect().left);
  assert.ok(Math.abs(firstGroupLeft-expectedOffset)<3,'Each carousel step should move exactly one full featured group.');
 }
 assert.equal(await page.locator('#featured-count').textContent(),'04 / 04');
 assert.equal(await page.locator('#featured-next').isDisabled(),true);
 await page.locator('#featured-prev').click();
 assert.equal(await page.locator('#featured-count').textContent(),'03 / 04');
 for(let turn=0;turn<2;turn++)await page.locator('#featured-prev').click();
 assert.equal(await page.locator('#featured-count').textContent(),'01 / 04');


 assert.equal(await page.locator('#homepage-mode-basic').getAttribute('aria-pressed'),'true',
  viewport.name+' must begin in Basic mode.');
 assert.equal(await page.locator('#homepage-mode-advanced').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('#homepage-settings').locator('summary').getAttribute('aria-label'),'Settings');
 assert.equal(await page.locator('#homepage-mode-advanced').textContent(),'Expert');
 assert.equal(await page.locator('#catalogue').isHidden(),true,
  'The complete experience catalogue should be closed initially.');
 assert.equal(await page.locator('[data-experience-card]').count(),57,
  'All 57 active primary experiences remain present and reachable in the hidden catalogue.');
 assert.equal(await page.locator('[data-advanced-section]').count(),4,
  'Workshops, stories, personal tools and migration detail should remain available in Expert mode.');
 await waitForExpertSections(page,false);
 assert.equal(await page.locator('[data-basic-only]').isVisible(),true,
  'Basic mode should provide a clear Expert-mode prompt.');
 assert.equal(await page.locator('.basic-mode-shortcuts a[href="/curioid/apps/field-notes/"]').isVisible(),true,
  'Field Notes must remain directly reachable from Basic mode.');
 assert.equal(await page.locator('.workshop-card').count(),6);
 assert.equal(await page.locator('.workshop-card[open]').count(),0,
  'Connected workshops should start collapsed.');

 await page.locator('#homepage-mode-advanced-more').focus();
 await page.keyboard.press('Enter');
 assert.equal(await page.locator('#homepage-settings').evaluate(element=>element.open),true,'The Basic prompt opens the Settings cog.');
 assert.equal(await page.locator('#homepage-mode-basic').getAttribute('aria-pressed'),'true','Opening Settings must not silently switch modes.');
 await page.locator('#homepage-mode-advanced').focus();
 await page.keyboard.press('Enter');
 await waitForExpertSections(page,true);
 assert.equal(await page.locator('#homepage-settings').evaluate(element=>element.open),false,'Choosing Expert closes Settings.');
 assert.equal(await page.locator('#catalogue').isHidden(),false,
  'Explore more should reveal the full catalogue together with the extra discovery panels.');
 assert.equal(await page.locator('[data-experience-card]:visible').count(),57);
 assert.equal(await page.locator('[data-basic-only]').isVisible(),false,
  'Basic-only prompts should hide in Expert mode.');

 const firstWorkshop=page.locator('.workshop-card').first();
 await firstWorkshop.locator('summary').focus();
 await page.keyboard.press('Enter');
 assert.equal(await firstWorkshop.evaluate(element=>element.open),true,
  'A workshop must expand from the keyboard.');
 assert.ok(await firstWorkshop.locator('.workshop-links a').count()>0,
  'Opening a workshop must reveal its real destination links.');
 await page.keyboard.press('Enter');
 assert.equal(await firstWorkshop.evaluate(element=>element.open),false,
  'A workshop must collapse from the keyboard.');

 await page.locator('#homepage-settings').locator('summary').click();
 await page.locator('#homepage-mode-advanced').focus();
 await page.keyboard.press('Enter');
 await waitForCatalogue(page,true);
 await waitForExpertSections(page,true);
 assert.equal(await page.locator('#homepage-mode-advanced').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-experience-card]:visible').count(),57);

 await page.locator('[data-category-filter="games"]').click();
 assert.equal(await page.locator('[data-experience-card]:visible').count(),20);
 await page.locator('[data-category-filter="all"]').click();
 assert.equal(await page.locator('[data-experience-card]:visible').count(),57);

 await chooseLevel(page,'basic');
 await waitForCatalogue(page,false);
 await waitForExpertSections(page,false);
 assert.equal(await page.locator('[data-basic-only]').isVisible(),true);
 assert.equal(await page.locator('#homepage-mode-basic').getAttribute('aria-pressed'),'true');

 const categoryLink=page.locator('.sidebar-categories a[href="#category-games"]');
 await categoryLink.click();
 await waitForCatalogue(page,true);
 await waitForExpertSections(page,true);
 assert.equal(new URL(page.url()).hash,'#category-games');
 assert.equal(await page.locator('#category-games').isVisible(),true);

 await chooseLevel(page,'basic');
 await waitForCatalogue(page,false);
 await page.locator('[data-intent-category="digital-art"]').click();
 await waitForCatalogue(page,true);
 await waitForExpertSections(page,true);
 assert.equal(await page.locator('[data-category-filter="digital-art"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-experience-card]:visible').count(),12);

 // Clear the previous category filter before testing a cross-category search.
 await page.locator('[data-category-filter="all"]').click();
 assert.equal(await page.locator('[data-experience-card]:visible').count(),57);
 await chooseLevel(page,'basic');
 await waitForCatalogue(page,false);
 const sidebarSearch=page.locator('#sidebar-search');
 if(await sidebarSearch.isVisible()){
  await sidebarSearch.fill('Espen Pro');
 }else{
  await chooseLevel(page,'expert');
  await waitForCatalogue(page,true);
  await page.locator('#catalogue-search').fill('Espen Pro');
 }
 await waitForCatalogue(page,true);
 assert.equal(await page.locator('[data-experience-card]:visible').count(),1,
  'Search from the visible search field must reveal and filter Espen Pro.');

 const metrics=await page.evaluate(()=>({
  width:document.documentElement.scrollWidth,
  clientWidth:document.documentElement.clientWidth,
  mode:document.querySelector('.app-shell')?.getAttribute('data-homepage-mode'),
  catalogueHidden:document.querySelector('#catalogue')?.hidden,
  closedWorkshops:document.querySelectorAll('.workshop-card:not([open])').length,
  advancedSectionsVisible:document.querySelectorAll('[data-advanced-section]:not([hidden])').length,
  basicOnlyVisible:[...document.querySelectorAll('[data-basic-only]')].filter(element=>element.getClientRects().length>0).length
 }));
 assert.ok(metrics.width<=metrics.clientWidth,viewport.name+' must not overflow horizontally.');
 assert.equal(metrics.mode,'advanced');
 assert.equal(metrics.catalogueHidden,false);
 assert.equal(metrics.advancedSectionsVisible,4);
 assert.equal(metrics.basicOnlyVisible,0);
 assert.deepEqual(errors,[],'The homepage must not emit uncaught browser errors at '+viewport.name+'.');
 console.log('Homepage disclosure passed / '+viewport.name+' / '+JSON.stringify(metrics));
 await context.close();
}

try{
 await ready(base);
 browser=await chromium.launch({headless:true});
 await checkViewport({width:1440,height:900,name:'desktop'});
 await checkViewport({width:390,height:844,name:'phone'});
 console.log('Homepage progressive-disclosure acceptance passed: Basic default, Expert selection in Settings, catalogue preservation, category shortcuts, intent navigation, desktop/phone search and expandable workshops.');
}catch(error){
 console.error(error);
 process.exitCode=1;
}finally{
 if(browser)await browser.close();
 if(server.pid&&server.exitCode===null){
  if(process.platform==='win32')server.kill();
  else{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill('SIGTERM');}}
 }
}
