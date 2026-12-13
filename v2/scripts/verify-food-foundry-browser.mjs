import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port=4352,base='http://127.0.0.1:'+port+'/curioid/';
const bin=process.platform==='win32'?'node_modules/.bin/astro.cmd':'node_modules/.bin/astro';
const server=spawn(bin,['dev','--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:process.cwd(),stdio:['ignore','pipe','pipe'],detached:process.platform!=='win32',shell:process.platform==='win32'});
let output='',browser;
server.stdout.on('data',chunk=>output+=chunk.toString());
server.stderr.on('data',chunk=>output+=chunk.toString());
async function ready(url){
 for(let i=0;i<60;i++){
  if(server.exitCode!==null)throw new Error('Astro exited early. '+output);
  try{const response=await fetch(url,{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
  await delay(500);
 }
 throw new Error('Astro did not start. '+output);
}
async function ownerRecords(page){
 return page.evaluate(async()=>{
  const request=indexedDB.open('curioid-v2-storage-v1');
  const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  const tx=db.transaction('records','readonly'),get=tx.objectStore('records').getAll();
  const values=await new Promise((resolve,reject)=>{get.onsuccess=()=>resolve(get.result);get.onerror=()=>reject(get.error);});
  db.close();return values.filter(record=>record.ownerAppId==='food-alchemy');
 });
}
async function clickFoodAction(page,selector){
 await page.waitForFunction(()=>{
  const root=document.querySelector('[data-experience-root]');
  return Boolean(root)&&!root.inert&&!root.hasAttribute('aria-busy');
 },{timeout:10000});
 const action=page.locator(selector).first();
 if(!await action.count())return false;
 await action.click({timeout:10000});
 await page.waitForFunction(()=>{
  const root=document.querySelector('[data-experience-root]');
  return Boolean(root)&&!root.inert&&!root.hasAttribute('aria-busy');
 },{timeout:10000});
 return true;
}
async function seed(context){
 const cookbook={
  version:2,known:['bacon','apple','flour','water'],items:{},pairs:{},log:[],trash:[{id:'trash-seed-batch',removedAt:1700000000000,items:[{id:'recoverable-spread',item:{id:'recoverable-spread',name:'Recoverable Spread',family:'pantry',kind:'component',summary:'A saved recovery fixture.',method:'Mix gently.',recipeInputs:['apple','flour'],sourceIngredients:['apple','flour'],depth:1,rarity:'common'},known:true,custom:true,pinned:false,workspace:false,base:false}],pairs:[['apple::flour','recoverable-spread']],log:[{a:'apple',b:'flour',result:'recoverable-spread',at:1700000000000}]}],xp:0,custom:[],pinned:[],shopping:[{id:'shopping-seed',text:'Fresh basil',done:false}],workspace:[],
  game:{schemaVersion:1,flavor:5000,lifetimeFlavor:5000,passiveBase:0,lineCookLevel:0,slots:2,ownedRules:[],equippedRules:[],paidPairs:[],claimedMilestones:[],note:{families:['produce','spice'],complete:false},lastPayout:0},
  expedition:{schemaVersion:1,activeRun:null,lastResult:null,completedRuns:[],rewardLedger:[],lifetime:{runsStarted:0,runsCompleted:0,runsFailed:0,runsAbandoned:0,platesServed:0,bestScore:0}},
 };
 const layout={mode:'free',positions:{pantry:{x:12,y:18}},itemPositions:{flour:{x:40,y:50}}};
 const sources={
  'curioid-food-foundry-v2':JSON.stringify(cookbook),
  'curioid-food-foundry-v1':JSON.stringify({recipes:[{id:'found-apple-pie',name:'Apple Pie',ingredients:['apple','flour'],summary:'Earlier cookbook record.'}]}),
  'curioid-nourish-os-theme-v1':'solar',
  'curioid-nourish-icon-layout-v1':JSON.stringify(layout),
 };
 await context.addInitScript(values=>{if(window.top!==window.self)return;for(const [key,value] of Object.entries(values))localStorage.setItem(key,value);},sources);
 return sources;
}
try{
 await ready(base+'apps/food-foundry/');
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1365,height:1000},serviceWorkers:'block'});
 const sources=await seed(context);
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 const response=await page.goto(base+'apps/food-foundry/',{waitUntil:'domcontentloaded'});
 assert.equal(response?.status(),200);
 await page.waitForFunction(()=>{
  const root=document.querySelector('[data-experience-root]');
  const status=document.querySelector('[data-food-status]');
  return root?.dataset.curioidAppActive==='true'&&status?.dataset.tone==='good'&&status.textContent.includes('Cookbook')&&status.textContent.includes('Expedition');
},{timeout:20000});
 assert.equal(await page.title(),'Food Foundry 2.1 Preview | CURIOID');
 assert.equal(await page.locator('[data-food-desktop-icon]').count(),11,'The desktop should expose a shortcut for every current kitchen tool.');
 assert.equal(await page.locator('[data-food-desktop-shell]').getAttribute('data-layout-mode'),'free','The imported legacy free layout should be restored.');
 assert.equal(await page.locator('[data-food-desktop-icon="pantry"]').evaluate(element=>element.style.getPropertyValue('--food-x')),'12%','The imported Pantry shortcut position should be retained.');
 assert.equal(await page.locator('select[data-food-theme]').inputValue(),'solar','The imported legacy theme should be restored.');
 await page.locator('[data-food-open-help]').first().click();
 assert.equal(await page.locator('[data-food-help-dialog]').evaluate(dialog=>dialog.open),true);
 assert.match(await page.locator('[data-food-help-dialog]').textContent(),/six seeded services/i);
 await page.locator('[data-food-close-dialog="help"]').first().click();
 await page.locator('[data-food-open-settings]').first().click();
 assert.equal(await page.locator('[data-food-settings-dialog]').evaluate(dialog=>dialog.open),true);
 await page.locator('select[data-food-theme]').selectOption('violet');
 await page.waitForFunction(()=>document.querySelector('[data-food-prefs-status]')?.textContent?.includes('saved separately'));
 let preferenceRecords=await ownerRecords(page);
 let preferenceRecord=preferenceRecords.find(record=>record.id==='preferences');
 assert.equal(preferenceRecord.payload.preferences.theme,'violet','The theme change must save to the separate preferences record.');
 assert.equal(preferenceRecords.find(record=>record.id==='cookbook').payload.state.known.length,4,'Changing the theme must not write or alter the Cookbook.');
  await page.locator('[data-food-close-dialog="settings"]').first().click();
  assert.equal(await page.locator('[data-food-settings-dialog]').evaluate(dialog=>dialog.open),false,'Close Settings before interacting with the desktop.');
 const pantryShortcut=page.locator('[data-food-desktop-icon="pantry"]');
 const pantryBox=await pantryShortcut.boundingBox();
 assert.ok(pantryBox,'The Pantry shortcut should be visible for placement.');
 await page.mouse.move(pantryBox.x+pantryBox.width/2,pantryBox.y+pantryBox.height/2);
 await page.mouse.down();
 await page.mouse.move(pantryBox.x+pantryBox.width/2+68,pantryBox.y+pantryBox.height/2+32,{steps:5});
 await page.mouse.up();
 await page.waitForFunction(()=>document.querySelector('[data-food-prefs-status]')?.textContent?.includes('saved separately'));
 preferenceRecords=await ownerRecords(page);
 preferenceRecord=preferenceRecords.find(record=>record.id==='preferences');
 const draggedPantry=preferenceRecord.payload.preferences.iconLayout.positions.pantry;
 assert.ok(draggedPantry.x>12&&draggedPantry.y>18,'Dragging a desktop icon should persist its new position.');
 await pantryShortcut.focus();
 await pantryShortcut.press('ArrowRight');
 await page.waitForFunction(()=>document.querySelector('[data-food-prefs-status]')?.textContent?.includes('saved separately'));
 preferenceRecords=await ownerRecords(page);
 preferenceRecord=preferenceRecords.find(record=>record.id==='preferences');
 assert.ok(preferenceRecord.payload.preferences.iconLayout.positions.pantry.x>draggedPantry.x,'Keyboard placement should persist an additional move.');
  await page.locator('[data-food-open-settings]').first().click();
  assert.equal(await page.locator('[data-food-settings-dialog]').evaluate(dialog=>dialog.open),true,'Open Settings before resetting desktop icon positions.');
 await page.locator('[data-food-reset-icons]').click();
 await page.waitForFunction(()=>document.querySelector('[data-food-prefs-status]')?.textContent?.includes('saved separately'));
 preferenceRecords=await ownerRecords(page);
 preferenceRecord=preferenceRecords.find(record=>record.id==='preferences');
 assert.equal(preferenceRecord.payload.preferences.iconLayout.mode,'structured');
 assert.deepEqual(preferenceRecord.payload.preferences.iconLayout.positions,{});
 assert.equal(preferenceRecord.payload.preferences.iconLayout.itemPositions.flour.x,40,'Resetting shortcuts must preserve imported item positions.');
  await page.locator('[data-food-close-dialog="settings"]').first().click();
  assert.equal(await page.locator('[data-food-settings-dialog]').evaluate(dialog=>dialog.open),false,'Close Settings after verifying the reset.');
 assert.equal(await page.locator('[data-food-known-count]').textContent(),'4');
 assert.equal(await page.locator('[data-food-known-count]').textContent(),'4');
 assert.match(await page.locator('[data-food-market-balance]').textContent(),/5,000 Flavor/);
 assert.equal(await page.locator('[data-food-expedition-summary]').isVisible(),true);
 const original=await page.evaluate(keys=>Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),Object.keys(sources));
 assert.deepEqual(original,sources,'Legacy Food Foundry values must remain byte-for-byte unchanged after migration.');
 const records=await ownerRecords(page);
 assert.equal(await page.locator('[data-food-trash-count]').textContent(),'1');
 assert.equal(await page.locator('[data-food-shopping-count]').textContent(),'1 TO BUY / 1 TOTAL');
 await page.locator('[data-food-shopping-toggle="shopping-seed"]').check();
 await page.waitForFunction(()=>document.querySelector('[data-food-status]')?.textContent?.includes('Shopping List updated'));
 await page.locator('[data-food-shopping-input]').fill('Crusty bread');
 await page.locator('[data-food-shopping-input]').press('Enter');
 await page.waitForFunction(()=>document.querySelector('[data-food-status]')?.textContent?.includes('Added Crusty bread'));
 assert.equal(await page.locator('[data-food-shopping-list] .food-shopping-row').count(),2);
 await page.locator('[data-food-shopping-clear]').click();
 await page.waitForFunction(()=>document.querySelector('[data-food-status]')?.textContent?.includes('Bought items cleared'));
 assert.equal(await page.locator('[data-food-shopping-list] .food-shopping-row').count(),1);
 const shoppingSaved=await ownerRecords(page);
 const shoppingItems=shoppingSaved.find(record=>record.id==='cookbook').payload.state.shopping;
 assert.equal(shoppingItems.length,1);
 assert.equal(shoppingItems[0].text,'Crusty bread');
 assert.equal(shoppingItems[0].done,false);
 await page.locator('[data-food-timer-preset="1"]').click();
 assert.equal(await page.locator('[data-food-timer-display]').textContent(),'01:00');
 await page.locator('[data-food-timer-start]').click();
 assert.equal(await page.locator('[data-food-timer-status]').textContent(),'Timer running.');
 await page.locator('[data-food-timer-pause]').click();
 assert.equal(await page.locator('[data-food-timer-status]').textContent(),'Timer paused.');
 await page.locator('[data-food-timer-reset]').click();
 assert.equal(await page.locator('[data-food-timer-display]').textContent(),'01:00');
 await page.locator('[data-food-trash-restore="trash-seed-batch"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-food-status]')?.textContent?.includes('Restored 1 item'));
 const restoredSeed=await ownerRecords(page);
 const restoredSeedState=restoredSeed.find(record=>record.id==='cookbook').payload.state;
 assert.ok(restoredSeedState.known.includes('recoverable-spread'));
 assert.equal(restoredSeedState.pairs['apple::flour'],'recoverable-spread');
 assert.equal(restoredSeedState.trash.length,0);
 assert.deepEqual(records.map(record=>record.id).sort(),['cookbook','expedition','migration','preferences']);
 for(const record of records){assert.equal(record.namespace,'food-alchemy/workspace');assert.equal(record.schemaVersion,1);}
 const migration=records.find(record=>record.id==='migration');
 assert.equal(migration.payload.status,'committed');
 const cookbook=records.find(record=>record.id==='cookbook');
 assert.equal(cookbook.payload.state.game.flavor,5000);
 assert.equal(cookbook.payload.state.known.includes('flour'),true);
 assert.equal(cookbook.payload.state.pairs['dough::heat'],undefined);
 await page.locator('[data-food-discovery-items] [data-food-select="flour"]').click();
 await page.locator('[data-food-discovery-items] [data-food-select="water"]').click();
 assert.equal(await page.locator('[data-food-combine]').isEnabled(),true);
 await page.locator('[data-food-combine]').click();
 await page.waitForFunction(()=>document.querySelector('[data-food-status]')?.textContent?.includes('saved on this device'));
 await page.waitForFunction(()=>document.querySelector('[data-food-result]')?.textContent?.includes('Dough discovered'),{timeout:5000});
 const after=await ownerRecords(page);
 const newCookbook=after.find(record=>record.id==='cookbook');
 assert.equal(newCookbook.payload.state.pairs['flour::water'],'dough');
 assert.equal(newCookbook.payload.state.items.dough.name,'Dough');
 assert.equal(newCookbook.payload.state.items.dough.kind,'component');
 assert.ok(newCookbook.payload.state.known.includes('dough'));
 assert.equal(await page.locator('[data-food-known-count]').textContent(),'6');
 assert.equal(await page.locator('[data-food-journal-discoveries]').textContent(),'2');
 assert.match(await page.locator('[data-food-journal-list]').textContent(),/Dough/);
 page.on('dialog',dialog=>{void dialog.accept();});
 await page.locator('[data-food-trash-item="dough"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-food-status]')?.textContent?.includes('Moved Dough to Trash'));
 const trashedDough=await ownerRecords(page);
 const trashedState=trashedDough.find(record=>record.id==='cookbook').payload.state;
 assert.equal(trashedState.known.includes('dough'),false);
 assert.ok(trashedState.trash.some(batch=>batch.items.some(item=>item.id==='dough')));
 await page.locator('[data-food-trash-restore]').first().click();
 await page.waitForFunction(()=>document.querySelector('[data-food-status]')?.textContent?.includes('Restored 1 item'));
 const restoredDough=await ownerRecords(page);
 const restoredDoughState=restoredDough.find(record=>record.id==='cookbook').payload.state;
 assert.ok(restoredDoughState.known.includes('dough'));
 assert.equal(restoredDoughState.pairs['flour::water'],'dough');
 assert.equal(restoredDoughState.trash.length,0);
 await page.locator('[data-food-expedition-seed]').fill('browser-expedition-seed');
 await page.locator('[data-food-expedition-start]').click();
 await page.waitForFunction(()=>document.querySelector('[data-food-expedition-summary]')?.textContent?.includes('Service 1 of 6'));
 for(let i=0;i<3;i++)await clickFoodAction(page,'[data-food-expedition-action="source"]');
 for(let i=0;i<3;i++)await clickFoodAction(page,'[data-food-expedition-action="prepare"]');
 await page.locator('[data-food-expedition-action="cook"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-food-expedition-summary]')?.textContent?.includes('Service 2 of 6'),{timeout:10000});
 const afterExpedition=await ownerRecords(page);
 const expeditionRecord=afterExpedition.find(record=>record.id==='expedition');
 const servedCookbook=afterExpedition.find(record=>record.id==='cookbook');
 assert.equal(expeditionRecord.payload.store.activeRun.day,2);
 assert.equal(expeditionRecord.payload.store.rewardLedger.length,1);
 const reward=expeditionRecord.payload.store.rewardLedger[0];
 assert.equal(reward.cookbookAdded,true,'The served dish must be committed to the local Cookbook before its ledger flag is finalized.');
 assert.equal(servedCookbook.payload.state.items[reward.itemId].origin,'food-foundry-expedition');
 assert.ok(servedCookbook.payload.state.known.includes(reward.itemId));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{const status=document.querySelector('[data-food-status]');return status?.dataset.tone==='good'&&status.textContent.includes('Expedition');},{timeout:15000});
 await page.waitForFunction(()=>document.querySelector('[data-food-expedition-summary]')?.textContent?.includes('Service 2 of 6'));
 const reloadedRecords=await ownerRecords(page);
 assert.equal(reloadedRecords.find(record=>record.id==='expedition').payload.store.rewardLedger.length,1,'A reload must not duplicate the served order.');
 await page.locator('[data-food-export]').click();
 assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),Object.keys(sources)),sources);
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Food Foundry preview must fit a phone viewport without horizontal scrolling.');
 assert.ok(await page.locator('[data-food-discovery-items]').isVisible());
 assert.deepEqual(errors,[],'Food Foundry browser errors: '+errors.join('\n'));
 await context.close();
 console.log('Food Foundry Chromium acceptance passed: read-only migration, owner-scoped records, authored discovery, preserved source bytes, separate Expedition data and phone layout.');
}catch(error){console.error(error);process.exitCode=1;}
finally{
 if(browser)await browser.close();
 if(server.pid&&server.exitCode===null){if(process.platform==='win32')server.kill();else{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill('SIGTERM');}}}
}
