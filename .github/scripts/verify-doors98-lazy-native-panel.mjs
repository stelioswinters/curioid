#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { attachCurioidOriginRateLimitBreaker, createCurioidAuditUserAgent } from './curioid-audit-user-agent.mjs';

const require=createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON||process.cwd()+'/package.json');
const {chromium}=require('playwright');
const origin=new URL((process.argv[2]||'http://127.0.0.1:4321/').replace(/\/?$/,'/'));
const allowedHost=origin.origin==='https://curioid.pages.dev'||
  origin.hostname==='127.0.0.1'||origin.hostname==='localhost';
if(!allowedHost||origin.pathname!=='/') {
  throw new Error('Doors98 lazy-native-panel verification only permits the canonical Pages root or an isolated root preview.');
}

const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
const context=await browser.newContext({
  userAgent:createCurioidAuditUserAgent(browser,'Doors98-Native-Panel'),
  viewport:{width:1365,height:960},
  deviceScaleFactor:1,
  reducedMotion:'reduce',
  serviceWorkers:'block'
});
attachCurioidOriginRateLimitBreaker(context, origin.origin);
const page=await context.newPage();
page.setDefaultTimeout(15000);
const consoleErrors=[];
const pageErrors=[];
const failedRequests=[];
page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text().slice(0,1000));});
page.on('pageerror',error=>pageErrors.push(String(error?.message||error).slice(0,1000)));
page.on('requestfailed',request=>{
  const failure=request.failure()?.errorText||'';
  if(request.url().startsWith(origin.origin)&&!/ERR_ABORTED/i.test(failure)) {
    failedRequests.push({url:request.url(),failure});
  }
});

try{
  const route=new URL('apps/doors98/',origin).href;
  const response=await page.goto(route,{waitUntil:'domcontentloaded',timeout:45000});
  assert.equal(response?.status(),200,'Doors98 route must load successfully.');
  await page.waitForFunction(()=>{
    const root=document.querySelector('[data-experience-root]');
    const status=root?.querySelector('[data-doors98-status]');
    return !!root&&!!status&&/DESKTOP READY|SANDBOX OPEN/.test(status.textContent||'');
  },null,{timeout:30000});

  const initial=await page.evaluate(()=>{
    const panel=document.querySelector('[data-doors98-native-panel]');
    const menu=document.querySelector('[data-doors98-start-menu]');
    return {
      totalNodes:document.querySelectorAll('*').length,
      panelExists:!!panel,
      panelHidden:!!panel?.hidden,
      panelChildren:panel?.children.length??-1,
      nativeViews:document.querySelectorAll('[data-native-program-view]').length,
      directoryEntries:document.querySelectorAll('[data-doors98-program]').length,
      menuHidden:!!menu?.hidden,
      menuChildren:menu?.children.length??-1,
      menuLazyMount:menu?.getAttribute('data-lazy-mount')??null,
      menuEntries:menu?.querySelectorAll('[data-doors98-program]').length??0,
      status:document.querySelector('[data-doors98-status]')?.textContent?.trim()||''
    };
  });

  assert.equal(initial.panelExists,true,'Native program panel shell must remain mounted.');
  assert.equal(initial.panelHidden,true,'Native program panel must stay hidden at startup.');
  assert.equal(initial.nativeViews,0,'Native program view markup must be parked outside the initial document tree.');
  assert.equal(initial.panelChildren,1,'Only the native panel header should remain connected before first launch.');
  assert.equal(initial.directoryEntries,0,'Program directory entries should be parked outside the initial document tree.');
  assert.equal(initial.menuHidden,true,'Start Menu should remain closed on initial desktop load.');
  assert.equal(initial.menuChildren,1,'Only the original Start Menu header should remain connected at startup.');
  assert.equal(initial.menuLazyMount,'true','The live Start Menu must advertise its verified lazy-mount lifecycle.');
  assert.equal(initial.menuEntries,0,'All 186 original program entries must be parked before the Start Menu opens.');
  assert.ok(initial.totalNodes<700,'Initial Doors98 DOM should exclude both the 3,281 native-view and 1,187 Start Menu subtrees.');

  await page.locator('[data-doors98-action="start"]').click();
  await page.waitForFunction(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    return !!menu&&!menu.hidden&&menu.querySelectorAll('[data-doors98-program]').length===186;
  });
  const target=page.locator('.d98-start-menu [data-doors98-action="program"][data-program-id="text-toolkit"]').first();
  assert.equal(await target.count(),1,'Text Toolkit launch control must remain accessible from the Start Menu.');
  await target.click();

  await page.waitForFunction(()=>{
    const panel=document.querySelector('[data-doors98-native-panel]');
    const view=panel?.querySelector('[data-native-program-view="text-toolkit"]');
    return !!panel&&!panel.hidden&&!!view&&!view.hidden;
  },null,{timeout:15000});

  const opened=await page.evaluate(()=>{
    const panel=document.querySelector('[data-doors98-native-panel]');
    const view=panel?.querySelector('[data-native-program-view="text-toolkit"]');
    return {
      connectedViews:document.querySelectorAll('[data-native-program-view]').length,
      panelChildren:panel?.children.length??-1,
      viewFound:!!view,
      input:panel?.querySelector('[data-native-text-input]')?.value??null,
      output:panel?.querySelector('[data-native-text-stats]')?.textContent?.trim()??'',
      title:panel?.querySelector('[data-native-program-title]')?.textContent?.trim()??''
    };
  });
  assert.equal(opened.connectedViews,161,'All native view nodes must restore together before the first program launch.');
  assert.equal(opened.panelChildren,162,'The original 161 program views plus header must be restored in source order.');
  assert.equal(opened.viewFound,true,'Text Toolkit view must be available after restoration.');
  assert.match(opened.title,/^TEXT TOOLKIT$/i,'The correct native program should open.');
  await page.evaluate(()=>{
    const view=document.querySelector('[data-native-program-view="text-toolkit"]');
    window.__curioidLazyNativeViewIdentity=view;
  });

  const value=page.locator('[data-native-program-view="text-toolkit"] [data-native-text-input]');
  const typedText='Lazy mounting keeps this original text control and its state.';
  await value.fill(typedText);
  await value.dispatchEvent('input');
  await page.waitForFunction(()=>!!document.querySelector('[data-native-text-stats]')?.textContent?.trim());
  const calculated=await page.locator('[data-native-text-stats]').textContent();
  assert.ok(calculated?.trim().length>0,'Native text statistics listener must work after restoration.');

  const nativePanel=page.locator('[data-doors98-native-panel]');
  const nativeHeader=page.locator('[data-doors98-native-panel] > .d98-native-program-header');
  const nativeClose=nativeHeader.locator('[data-doors98-action="room-home"]');
  const closeSelectorCounts={
    allRoomHomeButtons:await page.locator('[data-doors98-action="room-home"]').count(),
    nativePanel:await nativePanel.count(),
    nativeHeader:await nativeHeader.count(),
    nativeHeaderRoomHome:await nativeClose.count()
  };
  assert.equal(closeSelectorCounts.nativePanel,1,'Exactly one native program panel must be mounted.');
  assert.equal(closeSelectorCounts.nativeHeader,1,'The native panel must expose exactly one direct native header.');
  assert.equal(closeSelectorCounts.nativeHeaderRoomHome,1,
    'The native header must expose exactly one room-home close control; workspace room-home controls are intentionally excluded.');
  await nativeClose.click();
  await page.waitForFunction(()=>document.querySelector('[data-doors98-native-panel]')?.hidden===true);
  assert.equal(await page.locator('[data-native-program-view]').count(),161,'Closing the native program must keep the original views mounted for future launches.');

  await page.locator('[data-doors98-action="start"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-doors98-start-menu]')?.hidden===false);
  await page.locator('.d98-start-menu [data-doors98-action="program"][data-program-id="text-toolkit"]').first().click();
  await page.waitForFunction(()=>{
    const panel=document.querySelector('[data-doors98-native-panel]');
    const view=panel?.querySelector('[data-native-program-view="text-toolkit"]');
    return !!panel&&!panel.hidden&&!!view&&!view.hidden;
  },null,{timeout:15000});
  const reopened=await page.evaluate(()=>{
    const view=document.querySelector('[data-native-program-view="text-toolkit"]');
    return {
      sameNode:view===window.__curioidLazyNativeViewIdentity,
      value:document.querySelector('[data-native-program-view="text-toolkit"] [data-native-text-input]')?.value??null,
      viewCount:document.querySelectorAll('[data-native-program-view]').length,
      duplicateIds:(()=>{
        const counts=new Map();
        for(const element of document.querySelectorAll('[id]'))counts.set(element.id,(counts.get(element.id)||0)+1);
        return [...counts.values()].filter(count=>count>1).length;
      })()
    };
  });
  assert.equal(reopened.sameNode,true,'Close/reopen must reuse the exact original native view node.');
  assert.equal(reopened.value,'Lazy mounting keeps this original text control and its state.','Input state must survive close/reopen without remounting.');
  assert.equal(reopened.viewCount,161,'Native view inventory must not duplicate after repeated launches.');
  assert.equal(reopened.duplicateIds,0,'Lazy restoration must not introduce duplicate IDs.');

  assert.deepEqual(consoleErrors,[],'Doors98 lazy-native-panel test must not produce browser console errors.');
  assert.deepEqual(pageErrors,[],'Doors98 lazy-native-panel test must not produce uncaught page errors.');
  assert.deepEqual(failedRequests,[],'Doors98 lazy-native-panel test must not fail same-origin requests.');

  console.log(JSON.stringify({
    status:'passed',
    route,
    initial,
    firstOpen:opened,
    calculated:calculated?.trim(),
    closeSelector:closeSelectorCounts,
    afterReopen:reopened,
    consoleErrors:consoleErrors.length,
    pageErrors:pageErrors.length,
    failedRequests:failedRequests.length,
    assertion:'Initial native DOM parked; 186 directory items intact; native program restores once; event handling, same-node reopen and input state preserved.'
  },null,2));
}finally{
  await context.close().catch(()=>{});
  await browser.close().catch(()=>{});
}
