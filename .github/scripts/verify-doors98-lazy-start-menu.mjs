#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { attachCurioidOriginRateLimitBreaker, createCurioidAuditUserAgent } from './curioid-audit-user-agent.mjs';

const require=createRequire(process.env.PLAYWRIGHT_PACKAGE_JSON||process.cwd()+'/package.json');
const {chromium}=require('playwright');
const origin=new URL((process.argv[2]||'https://curioid.pages.dev/').replace(/\/?$/,'/'));
if(origin.origin!=='https://curioid.pages.dev'||origin.pathname!=='/') {
  throw new Error('Doors98 Start Menu lazy-mount verification is restricted to the canonical production origin.');
}

const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
const context=await browser.newContext({
  userAgent:createCurioidAuditUserAgent(browser,'Doors98-Start-Menu'),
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
  await page.addInitScript(()=>{
    const originalAppend=DocumentFragment.prototype.append;
    DocumentFragment.prototype.append=function(...nodes){
      for(const node of nodes){
        if(!(node instanceof Element)||!node.parentElement?.closest('[data-doors98-start-menu]'))continue;
        const catalogue=node.matches('.d98-program-catalogue')
          ? node
          : node.querySelector('.d98-program-catalogue');
        if(!catalogue)continue;
        const search=catalogue.querySelector('[data-doors98-program-search]');
        const group=catalogue.querySelector('[data-doors98-program-group]');
        const room=catalogue.querySelector('[data-doors98-program-room]');
        const firstProgram=catalogue.querySelector('[data-doors98-program]');
        window.__curioidStartMenuOriginalNodes={catalogue,search,group,room,firstProgram};
      }
      return originalAppend.apply(this,nodes);
    };
  });

  const route=new URL('apps/doors98/',origin).href;
  const response=await page.goto(route,{waitUntil:'domcontentloaded',timeout:45000});
  assert.equal(response?.status(),200,'Doors98 route must load successfully.');
  await page.waitForFunction(()=>{
    const status=document.querySelector('[data-doors98-status]');
    return !!status&&/DESKTOP READY|SANDBOX OPEN/.test(status.textContent||'');
  },null,{timeout:30000});

  const lazyMarker=await page.locator('[data-doors98-start-menu]').getAttribute('data-lazy-mount');
  if(lazyMarker!=='true'){
    await context.close().catch(()=>{});
    await browser.close().catch(()=>{});
    console.log(JSON.stringify({
      status:'skipped',
      route,
      reason:'The currently served production release predates the Start Menu lazy-mount build. No acceptance assertions were run against an older release.'
    },null,2));
    process.exit(0);
  }

  const initial=await page.evaluate(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    const header=menu?.querySelector(':scope > header')||null;
    window.__curioidStartMenuHeader=header;
    const nativeViews=document.querySelectorAll('[data-native-program-view]').length;
    return {
      totalNodes:document.querySelectorAll('*').length,
      menuExists:!!menu,
      menuHidden:!!menu?.hidden,
      directElementChildren:menu?.children.length??-1,
      headerText:header?.textContent?.trim()||'',
      connectedCatalogue:!!menu?.querySelector('.d98-program-catalogue'),
      connectedProgramEntries:menu?.querySelectorAll('[data-doors98-program]').length??0,
      connectedSearch:!!menu?.querySelector('[data-doors98-program-search]'),
      allConnectedProgramEntries:document.querySelectorAll('[data-doors98-program]').length,
      nativeViews,
      expanded:document.querySelector('[data-doors98-action="start"]')?.getAttribute('aria-expanded')||''
    };
  });

  assert.equal(initial.menuExists,true,'Start Menu shell must remain mounted.');
  assert.equal(initial.menuHidden,true,'Start Menu must remain closed at startup.');
  assert.equal(initial.directElementChildren,1,'Only the original menu header should remain connected at startup.');
  assert.match(initial.headerText,/Doors98/i,'The original menu header must remain connected.');
  assert.equal(initial.connectedCatalogue,false,'The full program catalogue must be parked outside the initial document tree.');
  assert.equal(initial.connectedProgramEntries,0,'No program directory entries should be connected before opening the menu.');
  assert.equal(initial.connectedSearch,false,'Search controls should remain parked until the menu opens.');
  assert.equal(initial.allConnectedProgramEntries,0,'The initial document must not duplicate or eagerly mount the program directory.');
  assert.equal(initial.nativeViews,0,'The prior native-view fragment optimization must remain active.');
  assert.ok(initial.totalNodes<700,'Start Menu and native views should both be absent from the initial connected DOM.');

  const probeReady=await page.evaluate(()=>!!window.__curioidStartMenuOriginalNodes?.catalogue&&
    !!window.__curioidStartMenuOriginalNodes?.search&&!!window.__curioidStartMenuOriginalNodes?.group&&
    !!window.__curioidStartMenuOriginalNodes?.room&&!!window.__curioidStartMenuOriginalNodes?.firstProgram);
  assert.equal(probeReady,true,'The test must capture original menu nodes as the fragment parks them.');

  const startButton=page.locator('[data-doors98-action="start"]');
  await startButton.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    return !!menu&&!menu.hidden&&menu.querySelectorAll('[data-doors98-program]').length===186;
  },null,{timeout:15000});

  const opened=await page.evaluate(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    const originals=window.__curioidStartMenuOriginalNodes;
    const search=menu?.querySelector('[data-doors98-program-search]');
    const group=menu?.querySelector('[data-doors98-program-group]');
    const room=menu?.querySelector('[data-doors98-program-room]');
    const firstProgram=menu?.querySelector('[data-doors98-program]');
    return {
      totalNodes:document.querySelectorAll('*').length,
      menuVisible:!!menu&&!menu.hidden,
      directElementChildren:menu?.children.length??-1,
      catalogueCount:menu?.querySelectorAll('.d98-program-catalogue').length??0,
      programEntries:menu?.querySelectorAll('[data-doors98-program]').length??0,
      searchConnected:!!search,
      searchSameNode:search===originals?.search,
      groupSameNode:group===originals?.group,
      roomSameNode:room===originals?.room,
      catalogueSameNode:menu?.querySelector('.d98-program-catalogue')===originals?.catalogue,
      firstProgramSameNode:firstProgram===originals?.firstProgram,
      headerSameNode:menu?.querySelector(':scope > header')===window.__curioidStartMenuHeader,
      ariaExpanded:document.querySelector('[data-doors98-action="start"]')?.getAttribute('aria-expanded')||'',
      programCountText:menu?.querySelector('[data-doors98-program-count]')?.textContent?.trim()||''
    };
  });

  assert.equal(opened.menuVisible,true,'Keyboard activation must open the original Start Menu.');
  assert.equal(opened.programEntries,186,'All 186 original program entries must be restored.');
  assert.equal(opened.catalogueCount,1,'Exactly one program catalogue must be restored.');
  assert.equal(opened.searchSameNode,true,'Search must reuse its original node and listener.');
  assert.equal(opened.groupSameNode,true,'Group filter must reuse its original node and listener.');
  assert.equal(opened.roomSameNode,true,'Room filter must reuse its original node and listener.');
  assert.equal(opened.catalogueSameNode,true,'The original program catalogue node must be restored, not recreated.');
  assert.equal(opened.firstProgramSameNode,true,'The original first program entry must be restored, not recreated.');
  assert.equal(opened.ariaExpanded,'true','Start button aria-expanded must match the open menu.');
  assert.match(opened.programCountText,/186\s*\/\s*186/,'The original program count must remain accurate.');

  const search=page.locator('[data-doors98-program-search]');
  await search.focus();
  await page.keyboard.type('Text Toolkit');
  await page.waitForFunction(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    const result=menu?.querySelector('[data-doors98-program][data-program-id="text-toolkit"]');
    return !!result&&!result.hidden&&menu?.querySelector('[data-doors98-program-count]')?.textContent?.includes('1 / 186');
  },null,{timeout:10000});
  const searchResult=await page.evaluate(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    return {
      focused:document.activeElement?.matches('[data-doors98-program-search]')||false,
      value:menu?.querySelector('[data-doors98-program-search]')?.value||'',
      visibleEntries:[...(menu?.querySelectorAll('[data-doors98-program]')||[])].filter(item=>!item.hidden).length,
      totalEntries:menu?.querySelectorAll('[data-doors98-program]').length??0,
      countText:menu?.querySelector('[data-doors98-program-count]')?.textContent?.trim()||''
    };
  });
  assert.equal(searchResult.focused,true,'Restored program search must receive keyboard focus.');
  assert.equal(searchResult.value,'Text Toolkit','Keyboard input must reach the restored search field.');
  assert.equal(searchResult.visibleEntries,1,'Search must continue filtering the full original program list.');
  assert.equal(searchResult.totalEntries,186,'Filtering must not remove or duplicate any program entries.');

  const groupOptions=await page.locator('[data-doors98-program-group] option').evaluateAll(options=>options.map(option=>option.value));
  const nonAllGroup=groupOptions.find(value=>value&&value!=='all');
  let groupFilter=null;
  if(nonAllGroup){
    await page.locator('[data-doors98-program-search]').fill('');
    await page.locator('[data-doors98-program-group]').selectOption(nonAllGroup);
    await page.waitForFunction(()=>{
      const count=Number.parseInt(document.querySelector('[data-doors98-program-count]')?.textContent||'',10);
      return Number.isFinite(count)&&count>0&&count<186;
    },null,{timeout:10000});
    groupFilter=await page.locator('[data-doors98-program-count]').textContent();
    const filteredCount=Number.parseInt(groupFilter||'',10);
    assert.ok(filteredCount>0&&filteredCount<186,'Group filter must narrow the original directory without emptying or removing it.');
    await page.locator('[data-doors98-program-group]').selectOption('all');
  }

  await page.locator('[data-doors98-program-search]').fill('Text Toolkit');
  const program=page.locator('.d98-program-catalogue [data-doors98-action="program"][data-program-id="text-toolkit"]').first();
  assert.equal(await program.count(),1,'Text Toolkit launch entry must remain available.');
  await program.click();
  await page.waitForFunction(()=>{
    const panel=document.querySelector('[data-doors98-native-panel]');
    const view=panel?.querySelector('[data-native-program-view="text-toolkit"]');
    return !!panel&&!panel.hidden&&!!view&&!view.hidden;
  },null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('[data-doors98-start-menu]')?.hidden===true);
  assert.equal(await page.locator('[data-native-program-view]').count(),161,'Native views must restore once when the first program launches.');
  assert.equal(await startButton.getAttribute('aria-expanded'),'false','Launching a program must close and collapse the Start Menu.');

  await page.locator('.d98-native-program-header [data-doors98-action="room-home"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-doors98-native-panel]')?.hidden===true);

  await startButton.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    return !!menu&&!menu.hidden&&menu.querySelectorAll('[data-doors98-program]').length===186;
  },null,{timeout:10000});
  const reopened=await page.evaluate(()=>{
    const menu=document.querySelector('[data-doors98-start-menu]');
    const originals=window.__curioidStartMenuOriginalNodes;
    return {
      entries:menu?.querySelectorAll('[data-doors98-program]').length??0,
      searchSameNode:menu?.querySelector('[data-doors98-program-search]')===originals?.search,
      catalogueSameNode:menu?.querySelector('.d98-program-catalogue')===originals?.catalogue,
      searchValue:menu?.querySelector('[data-doors98-program-search]')?.value||'',
      ariaExpanded:document.querySelector('[data-doors98-action="start"]')?.getAttribute('aria-expanded')||''
    };
  });
  assert.equal(reopened.entries,186,'Repeated opening must not duplicate or drop program entries.');
  assert.equal(reopened.searchSameNode,true,'Repeated opening must retain the original search node.');
  assert.equal(reopened.catalogueSameNode,true,'Repeated opening must retain the original catalogue node.');
  assert.equal(reopened.searchValue,'Text Toolkit','Program search state must remain on the same input after launch/close/reopen.');
  assert.equal(reopened.ariaExpanded,'true','Start button aria-expanded must update on repeated opening.');

  await startButton.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-doors98-start-menu]')?.hidden===true);
  assert.equal(await startButton.getAttribute('aria-expanded'),'false','Keyboard close must collapse the Start Menu.');
  assert.deepEqual(consoleErrors,[],'Start Menu lazy mounting must not produce browser console errors.');
  assert.deepEqual(pageErrors,[],'Start Menu lazy mounting must not produce uncaught page errors.');
  assert.deepEqual(failedRequests,[],'Start Menu lazy mounting must not fail same-origin requests.');

  console.log(JSON.stringify({
    status:'passed',
    route,
    initial,
    firstOpen:opened,
    keyboardSearch:searchResult,
    groupFilter,
    afterLaunchReopen:reopened,
    finalAriaExpanded:await startButton.getAttribute('aria-expanded'),
    consoleErrors:consoleErrors.length,
    pageErrors:pageErrors.length,
    failedRequests:failedRequests.length,
    assertions:'Closed Start Menu is parked; original 186 entries and input/filter nodes restore by identity; keyboard open/search/close, group filtering and native program launch remain functional.'
  },null,2));
}finally{
  await context.close().catch(()=>{});
  await browser.close().catch(()=>{});
}
