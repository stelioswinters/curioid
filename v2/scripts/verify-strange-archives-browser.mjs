import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
const port=4342,base='http://127.0.0.1:'+port+'/curioid/',bin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(bin,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'});
let output='';server.stdout.on('data',x=>output+=x.toString());server.stderr.on('data',x=>output+=x.toString());let browser;
async function ready(url){for(let i=0;i<60;i++){if(server.exitCode!==null)throw new Error('Astro exited early. '+output);try{const r=await fetch(url,{signal:AbortSignal.timeout(1000)});if(r.ok)return;}catch{}await delay(500);}throw new Error('Astro did not start. '+output);}
async function stored(page){return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('curioid-v2-storage-v1');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('records')){db.close();resolve([]);return;}const tx=db.transaction('records','readonly'),q=tx.objectStore('records').getAll();q.onsuccess=()=>{const v=q.result;db.close();resolve(v);};q.onerror=()=>{db.close();reject(q.error);};};}));}
const items=[
 {kind:'atlas',id:'atlas-unclaimed',count:32,key:'curioid-atlas-claims-v1',seed:'[1,4]',needle:'Avenfall',owner:'atlas-unclaimed',namespace:'atlas-unclaimed/claims'},
 {kind:'minutes',id:'missing-minutes',count:24,key:'curioid-missing-minutes',seed:'[1,5]',needle:'07:12',owner:'missing-minutes',namespace:'missing-minutes/cabinet'},
 {kind:'doors',id:'unreturned-doors',count:18,key:'curioid-unreturned-doors',seed:'[0,3]',needle:'The Room With the Unused Light',owner:'unreturned-doors',namespace:'unreturned-doors/visits'}
];
try{
 await ready(base+'apps/atlas-unclaimed/');browser=await chromium.launch({headless:true});
 for(const item of items){
  const context=await browser.newContext({viewport:{width:1365,height:900},serviceWorkers:'block'});
  await context.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:item.key,value:item.seed});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const response=await page.goto(base+'apps/'+item.id+'/',{waitUntil:'domcontentloaded'});assert.equal(response?.status(),200);
  await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await page.waitForFunction(()=>document.querySelector('[data-archive-status]')?.dataset.tone==='good'||document.querySelector('[data-archive-status]')?.dataset.tone==='warning');
  assert.equal(await page.locator('[data-archive-kind]').getAttribute('data-archive-kind'),item.kind);
  assert.ok((await page.locator('[data-archive-count]').textContent())?.includes(String(item.count)));
  const source=(await stored(page)).filter(r=>r.ownerAppId===item.owner);
  assert.equal(source.length,1);assert.equal(source[0].namespace,item.namespace);assert.equal(source[0].payload.recordIds.length,2);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.seed);
  await page.locator('[data-archive-search]').fill(item.needle);assert.ok(await page.locator('[data-archive-index]').count()>=1);
  await page.locator('[data-archive-search]').fill('');
  if(item.kind==='minutes')await page.locator('[data-archive-index="1"]').click();
  if(item.kind==='doors'){
   const desktopColumns=await page.locator('[data-archive-list]').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
   assert.equal(desktopColumns,2,'The door register should use a two-column desktop grid.');
   await page.setViewportSize({width:390,height:844});
   const mobileColumns=await page.locator('[data-archive-list]').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
   assert.equal(mobileColumns,1,'The door register should collapse to one column on mobile.');
   await page.setViewportSize({width:1365,height:900});
   await page.locator('[data-archive-index]').filter({hasText:'UNOPENED'}).first().click();await page.locator('[data-archive-open]').click();
  }
  else await page.locator('[data-archive-claim]').click();
  await page.waitForFunction(()=>document.querySelector('[data-archive-saved]')?.textContent?.includes('3'));
  assert.equal((await stored(page)).find(r=>r.ownerAppId===item.owner).payload.recordIds.length,3);
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await page.waitForFunction(()=>document.querySelector('[data-archive-status]')?.dataset.tone==='good');
  assert.equal((await stored(page)).find(r=>r.ownerAppId===item.owner).payload.recordIds.length,3);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),item.seed);assert.deepEqual(errors,[]);
  await context.close();
 }
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await c.newPage();
 assert.equal((await p.goto(base+'apps/unbuilt-tomorrow/',{waitUntil:'domcontentloaded'}))?.status(),200);
 await p.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
 assert.equal(await p.locator('[data-tomorrow-index]').textContent(),'01 / 54');assert.equal(await p.locator('[data-tomorrow-title]').textContent(),'The Quiet Tram');
 await p.locator('[data-tomorrow-next]').click();assert.equal(await p.locator('[data-tomorrow-title]').textContent(),'Window Orchard');
 await p.locator('[data-tomorrow-filter]').selectOption({label:'Transit'});assert.equal(await p.locator('[data-tomorrow-title]').textContent(),'The Quiet Tram');await c.close();
 for(const item of items){
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await context.addInitScript(({key})=>localStorage.setItem(key,'[999]'),{key:item.key});
  const page=await context.newPage();await page.goto(base+'apps/'+item.id+'/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('[data-experience-root]')?.dataset.curioidAppActive==='true');
  await page.waitForFunction(()=>document.querySelector('[data-archive-status]')?.dataset.tone==='warning');
  assert.equal(await page.locator('[data-archive-claim], [data-archive-open]').first().isDisabled(),true);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),'[999]');
  assert.equal((await stored(page)).filter(r=>r.ownerAppId===item.owner).length,0);
  await context.close();
 }
 console.log('Story archive browser checks passed: four routes, original datasets, read-only migration, owner-scoped persistence, reload recovery and malformed-source protection.');
}catch(error){console.error(error);process.exitCode=1;}
finally{if(browser)await browser.close();if(server.pid&&server.exitCode===null){if(process.platform==='win32')server.kill();else{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill('SIGTERM');}}}}
