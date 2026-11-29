const RELEASE_ID = new URL(self.location.href).searchParams.get('release') || '';
if (!/^v1\.\d+$/.test(RELEASE_ID)) throw new Error('The embedded workspace requires the active CURIOID site release.');
const CACHE = 'curioid-visions-shaper-' + RELEASE_ID;
const ASSETS=[
  './','./index.html','./styles.css','./app.js','./os-shell.mjs','./window-manager.mjs','./shell-preferences.mjs','./storage-health.mjs','./project-context.mjs','./os-integration.mjs','./career-suite.js',
  './career-engine.mjs','./career-merge.mjs','./career-data.mjs',
  './career-project-store.mjs','./career-storage-reader.mjs','./storage-access.mjs','./engine.mjs','./project-map.mjs','./project-workflow.mjs','./project-history.mjs','./project-intelligence.mjs',
  './storage-reconcile.mjs','./storage-lock.mjs','./storage-epoch.mjs','./storage-budget.mjs','./indexeddb-store.mjs','./storage-keys.mjs'
];
const ASSET_SET=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).pathname));

function safeParentClient(client){
  try{const url=new URL(client.url),scope=new URL(self.registration.scope),parent=new URL('../',scope);return url.origin===scope.origin&&url.pathname.startsWith(parent.pathname);}catch(_){return false;}
}
function safeScopedClient(client){
  try{const url=new URL(client.url),scope=new URL(self.registration.scope);return url.origin===scope.origin&&url.pathname.startsWith(scope.pathname);}catch(_){return false;}
}
function replyToMessage(event,data){try{if(event.ports?.[0])event.ports[0].postMessage(data);else event.source?.postMessage(data);}catch(_){}}
self.addEventListener('message',event=>{
  // The host CURIOID page orchestrates all nested workers from one update button.
  // Accept its same-origin parent-scope request, while counting only clients
  // actually inside this narrower DREAMFORGER scope. The root worker separately
  // guards the full CURIOID tab set before the shared page reloads.
  if(!safeParentClient(event.source)||event.data?.type!=='CURIOID_ACTIVATE_UPDATE')return;
  event.waitUntil((async()=>{
    try{
      const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
      const scoped=clients.filter(safeScopedClient);
      if(scoped.length>1){replyToMessage(event,{type:'CURIOID_UPDATE_BLOCKED',requestId:String(event.data?.requestId||''),scope:self.registration.scope,openTabs:scoped.length});return;}
      await self.skipWaiting();
      replyToMessage(event,{type:'CURIOID_UPDATE_ACCEPTED',requestId:String(event.data?.requestId||''),scope:self.registration.scope,release:RELEASE_ID});
    }catch(_){replyToMessage(event,{type:'CURIOID_UPDATE_BLOCKED',requestId:String(event.data?.requestId||''),scope:self.registration.scope,openTabs:null});}
  })());
});

self.addEventListener('install',event=>event.waitUntil(
  caches.open(CACHE).then(cache=>cache.addAll(ASSETS))
));

self.addEventListener('activate',event=>event.waitUntil(
  caches.keys()
    .then(keys=>Promise.all(keys.filter(key=>
      (key.startsWith('dreamforge-os-')||key.startsWith('dreamforger-os-')||key.startsWith('knightmare-os-dreamforger-')||key.startsWith('curioid-visions-shaper-'))&&key!==CACHE
    ).map(key=>caches.delete(key))))
));

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers?.has?.('range'))return;
  let url;
  try{url=new URL(request.url);}catch{return;}
  if(url.origin!==self.location.origin)return;
  const scopePath=new URL(self.registration.scope).pathname;
  if(!url.pathname.startsWith(scopePath))return;

  // Do not turn arbitrary same-origin URLs or query-driven endpoints into
  // persistent offline data. The app shell is an explicit immutable allowlist.
  const isAsset=ASSET_SET.has(url.pathname)&&url.search==='';
  const indexPath=new URL('./index.html',self.registration.scope).pathname;
  const isNavigation=request.mode==='navigate'&&url.search===''&&(url.pathname===scopePath||url.pathname===indexPath);
  if(!isAsset&&!isNavigation)return;

  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(isNavigation){
      try{
        const response=await fetch(request);
        if(response.ok&&response.type==='basic'){
          try{await cache.put(indexPath,response.clone());}catch{}
        }
        return response;
      }catch{
        return (await cache.match(indexPath))||Response.error();
      }
    }

    // Revalidate shell assets. This avoids returning a stale module when an
    // install is incomplete or a deployment changes the bytes at the same URL.
    try{
      const response=await fetch(request,{cache:'no-cache'});
      if(response.ok&&response.type==='basic'){
        try{await cache.put(request,response.clone());}catch{}
      }
      return response;
    }catch{
      return (await cache.match(request))||Response.error();
    }
  })());
});
