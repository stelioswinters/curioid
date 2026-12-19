import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const repoRoot = path.resolve('..');
const distRoot = path.resolve('dist');
const scope = '/curioid/';
const oldCacheNames = ["curioid-shell-v1.628","curioid-shell:%2Fcurioid%2F:v0.1.628"];
const sentinelDbName = 'curioid-transition-sentinel-v1';
const sentinelStorageKey = 'curioid-transition-storage-sentinel';
let offline = false;
const harness = "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><title>CURIOID worker transition test</title></head>\n<body><p id=\"status\">Preparing synthetic legacy state…</p>\n<script>\n(async()=>{\n  const status=document.querySelector('#status');\n  const oldNames=[\"curioid-shell-v1.628\",\"curioid-shell:%2Fcurioid%2F:v0.1.628\"];\n  const sentinelPath='/curioid/__legacy-cache-sentinel.txt';\n  const dbName='curioid-transition-sentinel-v1';\n  const storageKey='curioid-transition-storage-sentinel';\n  for(const name of oldNames){\n    const cache=await caches.open(name);\n    await cache.put(sentinelPath,new Response('preserve:'+name,{headers:{'content-type':'text/plain'}}));\n  }\n  localStorage.setItem(storageKey,'visitor-data-must-survive');\n  await new Promise((resolve,reject)=>{\n    const request=indexedDB.open(dbName,1);\n    request.onupgradeneeded=()=>request.result.createObjectStore('projects');\n    request.onerror=()=>reject(request.error||new Error('Synthetic IndexedDB could not open.'));\n    request.onsuccess=()=>{\n      const db=request.result,transaction=db.transaction('projects','readwrite');\n      transaction.objectStore('projects').put({label:'keep-this-synthetic-record',revision:7},'project-1');\n      transaction.oncomplete=()=>{db.close();resolve();};\n      transaction.onerror=()=>{db.close();reject(transaction.error||new Error('Synthetic IndexedDB seed failed.'));};\n    };\n  });\n  const workerUrl=new URL('/curioid/service-worker-current.js?release=curioid-2.0.0',location.origin);\n  const registration=await navigator.serviceWorker.register(workerUrl.href,{scope:'/curioid/',updateViaCache:'none'});\n  await navigator.serviceWorker.ready;\n  if(!navigator.serviceWorker.controller){\n    await new Promise((resolve,reject)=>{\n      const timer=setTimeout(()=>reject(new Error('New transition worker did not claim the test client.')),12000);\n      navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});\n    });\n  }\n  const runtimeCache=await caches.open('curioid-v2-runtime-shell');\n  const rootShell=await runtimeCache.match(location.origin+'/curioid/');\n  const homepageScript=await runtimeCache.match(location.origin+'/curioid/homepage.js');\n  const ritualPage=await runtimeCache.match(location.origin+'/curioid/apps/one-button-ritual/');\n  const ritualBundle=await runtimeCache.match(location.origin+'/curioid/generated/one-button-ritual.js');\n  const doors98Page=await runtimeCache.match(location.origin+'/curioid/apps/doors98/');\n  const doors98Bundle=await runtimeCache.match(location.origin+'/curioid/generated/doors98.js');\n  const umbraPage=await runtimeCache.match(location.origin+'/curioid/apps/umbra/');\n  const umbraEntry=await runtimeCache.match(location.origin+'/curioid/generated/umbra-page.js');\n  const umbraRuntime=await runtimeCache.match(location.origin+'/curioid/generated/umbra-runtime.js');\n  const umbraStyles=await runtimeCache.match(location.origin+'/curioid/generated/umbra-studio.css');\n  const cacheNames=await caches.keys();\n  const oldSentinels={};\n  for(const name of oldNames){\n    const cache=await caches.open(name);\n    const response=await cache.match(sentinelPath);\n    oldSentinels[name]=response?await response.text():null;\n  }\n  const result={\n    registrationScope:registration.scope,\n    activeWorker:Boolean(registration.active),\n    controller:Boolean(navigator.serviceWorker.controller),\n    runtimeCache:cacheNames.includes('curioid-v2-runtime-shell'),\n    rootShell:Boolean(rootShell),\n    homepageScript:Boolean(homepageScript),\n    ritualPage:Boolean(ritualPage),\n    ritualBundle:Boolean(ritualBundle),\n    doors98Page:Boolean(doors98Page),\n    doors98Bundle:Boolean(doors98Bundle),\n    umbraPage:Boolean(umbraPage),\n    umbraEntry:Boolean(umbraEntry),\n    umbraRuntime:Boolean(umbraRuntime),\n    umbraStyles:Boolean(umbraStyles),\n    preservedOldCaches:oldNames.every(name=>cacheNames.includes(name)),\n    oldSentinels,\n    storageSeeded:localStorage.getItem(storageKey)==='visitor-data-must-survive'\n  };\n  if(!result.activeWorker||!result.controller)throw new Error('Transition worker did not activate and control its scope.');\n  if(!result.runtimeCache||!result.rootShell||!result.homepageScript||!result.ritualPage||!result.ritualBundle||!result.doors98Page||!result.doors98Bundle||!result.umbraPage||!result.umbraEntry||!result.umbraRuntime||!result.umbraStyles)throw new Error('The new runtime shell and migrated app routes were not precached completely.');\n  if(!result.preservedOldCaches||oldNames.some(name=>oldSentinels[name]!=='preserve:'+name))throw new Error('An existing legacy cache or entry was changed.');\n  if(!result.storageSeeded)throw new Error('Synthetic localStorage seed is missing.');\n  window.__curioidWorkerTransitionReady=result;\n  status.textContent='WORKER TRANSITION READY';\n})().catch(error=>{\n  window.__curioidWorkerTransitionError=String(error?.stack||error);\n  document.querySelector('#status').textContent='WORKER TRANSITION FAILED';\n});\n</script></body></html>";

const mime = {
  '.html':'text/html; charset=utf-8',
  '.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml',
  '.css':'text/css; charset=utf-8',
  '.png':'image/png',
  '.webp':'image/webp',
  '.txt':'text/plain; charset=utf-8',
  '.webmanifest':'application/manifest+json'
};

const server=createServer(async(request,response)=>{
  try{
    if(request.method!=='GET'&&request.method!=='HEAD'){
      response.writeHead(405,{Allow:'GET, HEAD'});response.end();return;
    }
    const url=new URL(request.url||'/', 'http://127.0.0.1');
    if(!url.pathname.startsWith(scope)){response.writeHead(404);response.end();return;}
    if(offline){
      request.socket.destroy();
      return;
    }
    if(url.pathname===scope+'__sw-test-harness.html'){
      response.writeHead(200,{
        'Content-Type':'text/html; charset=utf-8',
        'Cache-Control':'no-store',
        'Service-Worker-Allowed':scope,
        'X-Content-Type-Options':'nosniff'
      });
      response.end(request.method==='HEAD'?undefined:harness);
      return;
    }
    let relative=decodeURIComponent(url.pathname.slice(scope.length));
    if(!relative||relative.endsWith('/'))relative=path.join(relative,'index.html');
    const filePath=path.resolve(distRoot,relative);
    if(filePath!==distRoot&&!filePath.startsWith(distRoot+path.sep)){
      response.writeHead(403);response.end();return;
    }
    const details=await stat(filePath).catch(()=>null);
    if(!details?.isFile()){response.writeHead(404);response.end('Not found');return;}
    const bytes=await readFile(filePath);
    response.writeHead(200,{
      'Content-Type':mime[path.extname(filePath).toLowerCase()]||'application/octet-stream',
      'Content-Length':String(bytes.length),
      'Cache-Control':'no-store',
      'Service-Worker-Allowed':scope,
      'X-Content-Type-Options':'nosniff'
    });
    response.end(request.method==='HEAD'?undefined:bytes);
  }catch(error){
    response.writeHead(500);response.end(String(error?.message||error));
  }
});

let browser,context;
try{
  const dist=await stat(distRoot).catch(()=>null);
  assert.ok(dist?.isDirectory(),'The combined static release must be assembled before the service-worker browser test.');
  for(const required of ['index.html','original.html','service-worker-current.js','homepage.js','curioid-icon.svg','favicon.svg']){
    const details=await stat(path.join(distRoot,required)).catch(()=>null);
    assert.ok(details?.isFile(),'Combined release is missing service-worker shell dependency: '+required);
  }

  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',resolve);
  });
  const address=server.address();
  const baseUrl='http://127.0.0.1:'+address.port+scope;
  browser=await chromium.launch({headless:true});
  context=await browser.newContext();
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));

  const harnessResponse=await page.goto(baseUrl+'__sw-test-harness.html',{waitUntil:'domcontentloaded'});
  assert.equal(harnessResponse?.status(),200,'The worker transition harness did not load.');
  await page.waitForFunction(()=>document.querySelector('#status')?.textContent==='WORKER TRANSITION READY'||
    document.querySelector('#status')?.textContent==='WORKER TRANSITION FAILED',null,{timeout:20000});
  const harnessResult=await page.evaluate(()=>({
    result:window.__curioidWorkerTransitionReady||null,
    error:window.__curioidWorkerTransitionError||null
  }));
  assert.ok(harnessResult.result,'The transition worker failed to install: '+(harnessResult.error||'unknown error'));
  assert.equal(harnessResult.result.registrationScope,baseUrl,'The transition worker must use the exact /curioid/ scope.');
  assert.equal(harnessResult.result.preservedOldCaches,true,'Existing release caches were not preserved.');
  assert.equal(harnessResult.result.oldSentinels[oldCacheNames[0]],'preserve:'+oldCacheNames[0]);
  assert.equal(harnessResult.result.oldSentinels[oldCacheNames[1]],'preserve:'+oldCacheNames[1]);

  offline=true;
  const offlineResponse=await page.goto(baseUrl,{waitUntil:'domcontentloaded',timeout:20000});
  assert.equal(offlineResponse?.status(),200,'The cached CURIOID 2.0 homepage did not open offline.');
  assert.match(await page.title(),/CURIOID/i,'The offline shell returned the wrong document.');
  const persistentState=await page.evaluate(async({dbName,storageKey,oldNames})=>{
    const dbResult=await new Promise((resolve,reject)=>{
      const request=indexedDB.open(dbName);
      request.onerror=()=>reject(request.error||new Error('Synthetic persistence database could not reopen.'));
      request.onsuccess=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains('projects')){db.close();resolve(null);return;}
        const transaction=db.transaction('projects','readonly');
        const get=transaction.objectStore('projects').get('project-1');
        get.onsuccess=()=>{const value=get.result||null;db.close();resolve(value);};
        get.onerror=()=>{db.close();reject(get.error||new Error('Synthetic persistence record could not be read.'));};
      };
    });
    const cachesAfter=await caches.keys();
    const cacheSentinels={};
    for(const name of oldNames){
      const cache=await caches.open(name);
      const response=await cache.match('/curioid/__legacy-cache-sentinel.txt');
      cacheSentinels[name]=response?await response.text():null;
    }
    return {
      controlled:Boolean(navigator.serviceWorker.controller),
      localStorage:localStorage.getItem(storageKey),
      indexedDb:dbResult,
      oldCachesPreserved:oldNames.every(name=>cachesAfter.includes(name)),
      cacheSentinels
    };
  },{dbName:sentinelDbName,storageKey:sentinelStorageKey,oldNames:oldCacheNames});
  assert.equal(persistentState.controlled,true,'The offline homepage is not controlled by the 2.0 transition worker.');
  assert.equal(persistentState.localStorage,'visitor-data-must-survive','LocalStorage sentinel changed during worker activation.');
  assert.deepEqual(persistentState.indexedDb,{label:'keep-this-synthetic-record',revision:7},
    'IndexedDB sentinel changed during worker activation.');
  assert.equal(persistentState.oldCachesPreserved,true,'A legacy cache disappeared during activation.');
  for(const name of oldCacheNames)assert.equal(persistentState.cacheSentinels[name],'preserve:'+name,
    'Legacy cache sentinel changed: '+name);
  assert.deepEqual(pageErrors,[],'The cached offline homepage produced uncaught JavaScript errors.');

  console.log('CURIOID same-path service-worker transition passed: '+JSON.stringify({
    combinedRelease:'served',
    scope:harnessResult.result.registrationScope,
    worker:'activated and controls /curioid/',
    newShell:'pre-cached and served offline',
    oldCacheNames:oldCacheNames.length,
    oldCacheContents:'preserved',
    localStorage:'preserved',
    indexedDb:'preserved',
    liveVisitorData:'not accessed; synthetic sentinels only'
  }));
}finally{
  offline=false;
  await context?.close();
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
