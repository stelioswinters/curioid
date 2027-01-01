#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist=path.resolve(process.argv[2]||'dist');
if(!fs.existsSync(path.join(dist,'index.html')))throw new Error('Production output is missing index.html.');
const oldOrigin=/https:\/\/(?:www\.)?stelioswinters\.com/gi;
const extensions=new Set(['.html','.js','.mjs','.json','.css','.txt','.xml','.webmanifest','.map','.svg']);
const relative=file=>path.relative(dist,file).split(path.sep).join('/');
const walk=(dir,out=[])=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p,out);else if(e.isFile()&&(extensions.has(path.extname(e.name).toLowerCase())||e.name==='_headers'||e.name==='_redirects'))out.push(p);}return out;};
const files=()=>walk(dist);
const strip=value=>value.replace(oldOrigin,'');
let metaChanges=0;
for(const file of files().filter(p=>p.endsWith('.html'))){
 const before=fs.readFileSync(file,'utf8');
 const after=before.replace(/<meta\b[^>]*>/gi,tag=>{if(!/http-equiv\s*=\s*["']Content-Security-Policy["']/i.test(tag))return tag;const next=strip(tag);if(next!==tag)metaChanges++;return next;});
 if(after!==before)fs.writeFileSync(file,after,'utf8');
}
const headers=path.join(dist,'_headers');
if(fs.existsSync(headers)){const before=fs.readFileSync(headers,'utf8');const after=before.replace(/(Content-Security-Policy\s*:\s*[^\r\n]*)/gi,strip);if(after!==before)fs.writeFileSync(headers,after,'utf8');}

const replaceOne=(rel,before,after,label)=>{
 const file=path.join(dist,rel);if(!fs.existsSync(file))throw new Error(label+' missing: '+rel);
 const source=fs.readFileSync(file,'utf8');if(source.includes(after))return;
 const count=source.split(before).length-1;assert.equal(count,1,label+': expected one exact legacy allowlist, found '+count+'.');
 fs.writeFileSync(file,source.replace(before,after),'utf8');
};
replaceOne('apps/duo/index.html',
 "const trusted = new Set(['https://stelioswinters.com','https://www.stelioswinters.com','https://stelioswinters.github.io']);",
 "const trusted = new Set(['https://stelioswinters.github.io','https://curioid.pages.dev']);",'DUO parent-origin allowlist');
replaceOne('games/spark-palace.html',
 'const trusted = new Set(["https://stelioswinters.com","https://www.stelioswinters.com","https://stelioswinters.github.io","https://curioid.pages.dev"]);',
 'const trusted = new Set(["https://stelioswinters.github.io","https://curioid.pages.dev"]);','Spark Palace parent-origin allowlist');

const healthPath=path.join(dist,'runtime/diagnostics/health-check.js');
const panelPath=path.join(dist,'site-control-panel.js');
const homePath=path.join(dist,'index.html');
for(const p of [healthPath,panelPath,homePath])if(!fs.existsSync(p))throw new Error('Required diagnostics SRI file missing: '+relative(p));
const originalHealth=fs.readFileSync(healthPath,'utf8');
let health=originalHealth;
const oldCanonical=[
"        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);",
"        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}.curioid.pages.dev$/i.test(location.hostname);",
"        const canonicalPreviewOrigin = (localPreview || pagesAlias) && url.origin === 'https://stelioswinters.com';",
"        const expectedOrigin = canonicalPreviewOrigin ? 'https://stelioswinters.com' : location.origin;",
"        const canonicalPathPrefix = '/';",
"        const currentPagePath = location.pathname;",
"        const expectedPath = canonicalPreviewOrigin",
"          ? (currentPagePath.startsWith(canonicalPathPrefix) ? currentPagePath : canonicalPathPrefix + currentPagePath.replace(/^\\\\/+/, ''))",
"          : currentPagePath;",
"        const aligned = url.origin === expectedOrigin && url.pathname === expectedPath;",
"        const detail = canonicalPreviewOrigin",
"          ? 'Canonical URL ' + (aligned ? 'matches the configured CURIOID primary host and route' : 'does not match the configured CURIOID primary host and route') + '; this is a Pages or local preview alias.'",
"          : 'Canonical origin ' + (aligned ? 'matches' : 'differs from') + ' the active page origin; canonical path ' + url.pathname + '.';"
].join('\n');
const newCanonical=[
"        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);",
"        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\\\\.curioid\\\\.pages\\\\.dev$/i.test(location.hostname);",
"        const canonicalPagesOrigin = (localPreview || pagesAlias) && url.origin === 'https://curioid.pages.dev';",
"        const expectedOrigin = canonicalPagesOrigin ? 'https://curioid.pages.dev' : location.origin;",
"        const currentPagePath = location.pathname;",
"        const expectedPath = currentPagePath;",
"        const aligned = url.origin === expectedOrigin && url.pathname === expectedPath;",
"        const detail = canonicalPagesOrigin",
"          ? 'Canonical URL ' + (aligned ? 'matches the canonical CURIOID Pages hostname and route' : 'does not match the canonical CURIOID Pages hostname and route') + '; this is a Pages or local preview alias.'",
"          : 'Canonical origin ' + (aligned ? 'matches' : 'differs from') + ' the active page origin; canonical path ' + url.pathname + '.';"
].join('\n');
if(health.includes(oldCanonical))health=health.replace(oldCanonical,newCanonical);
else if(!health.includes("const canonicalPagesOrigin = (localPreview || pagesAlias) && url.origin === 'https://curioid.pages.dev';"))throw new Error('Canonical Health Check block changed; refusing partial rewrite.');

const oldSeo=[
"        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);",
"        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\\\\.curioid\\\\.pages\\\\.dev$/i.test(location.hostname);",
"        const canonicalPreviewOrigin = (localPreview || pagesAlias) && canonical?.origin === 'https://stelioswinters.com';",
"        const canonicalPathPrefix = '/';",
"        const currentPagePath = location.pathname;",
"        const expectedCanonicalPath = canonicalPreviewOrigin",
"          ? (currentPagePath.startsWith(canonicalPathPrefix) ? currentPagePath : canonicalPathPrefix + currentPagePath.replace(/^\\\\/+/, ''))",
"          : currentPagePath;",
"        const canonicalSafe = Boolean(canonical && canonical.pathname === expectedCanonicalPath &&",
"          (canonical.origin === location.origin || canonicalPreviewOrigin));"
].join('\n');
const newSeo=[
"        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);",
"        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\\\\.curioid\\\\.pages\\\\.dev$/i.test(location.hostname);",
"        const canonicalPagesOrigin = (localPreview || pagesAlias) && canonical?.origin === 'https://curioid.pages.dev';",
"        const expectedCanonicalPath = location.pathname;",
"        const canonicalSafe = Boolean(canonical && canonical.pathname === expectedCanonicalPath &&",
"          (canonical.origin === location.origin || canonicalPagesOrigin));"
].join('\n');
if(health.includes(oldSeo))health=health.replace(oldSeo,newSeo);
else if(!health.includes("canonical?.origin === 'https://curioid.pages.dev'"))throw new Error('SEO canonical Health Check block changed; refusing partial rewrite.');

const oldRobots=[
"        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);",
"        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\\\\.curioid\\\\.pages\\\\.dev$/i.test(location.hostname);",
"        let expectedSiteOrigin = location.origin;",
"        if (localPreview || pagesAlias) {",
"          try {",
"            const canonicalUrl = new URL(document.querySelector('link[rel=\"canonical\"]')?.href || '');",
"            if (canonicalUrl.protocol === 'https:' && canonicalUrl.hostname === 'stelioswinters.com') expectedSiteOrigin = canonicalUrl.origin;",
"          } catch { }",
"        }",
"        const canonicalPathPrefix = '/';",
"        const expectedSitePath = expectedSiteOrigin === 'https://stelioswinters.com' ? canonicalPathPrefix : deployment.pathname;",
"        const expectedSitemapPath = expectedSiteOrigin === 'https://stelioswinters.com' ? canonicalPathPrefix + 'sitemap.xml' : sitemapUrl.pathname;"
].join('\n');
const newRobots=[
"        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);",
"        const pagesAlias = location.hostname === 'curioid.pages.dev' || /^[a-f0-9]{8}\\\\.curioid\\\\.pages\\\\.dev$/i.test(location.hostname);",
"        let expectedSiteOrigin = location.origin;",
"        if (localPreview || pagesAlias) {",
"          try {",
"            const canonicalUrl = new URL(document.querySelector('link[rel=\"canonical\"]')?.href || '');",
"            if (canonicalUrl.protocol === 'https:' && canonicalUrl.hostname === 'curioid.pages.dev') expectedSiteOrigin = canonicalUrl.origin;",
"          } catch { }",
"        }",
"        const expectedSitePath = expectedSiteOrigin === 'https://curioid.pages.dev' ? '/' : deployment.pathname;",
"        const expectedSitemapPath = expectedSiteOrigin === 'https://curioid.pages.dev' ? '/sitemap.xml' : sitemapUrl.pathname;"
].join('\n');
if(health.includes(oldRobots))health=health.replace(oldRobots,newRobots);
else if(!health.includes("canonicalUrl.hostname === 'curioid.pages.dev'"))throw new Error('Robots/sitemap Health Check block changed; refusing partial rewrite.');
assert.ok(!oldOrigin.test(health),'Health Check still trusts the retired origin.');
if(health!==originalHealth)fs.writeFileSync(healthPath,health,'utf8');

const oldHealthSri='sha384-'+createHash('sha384').update(Buffer.from(originalHealth,'utf8')).digest('base64');
const newHealthSri='sha384-'+createHash('sha384').update(Buffer.from(health,'utf8')).digest('base64');
let panel=fs.readFileSync(panelPath,'utf8');
if(panel.includes(oldHealthSri))panel=panel.replace(oldHealthSri,newHealthSri);
else if(!panel.includes(newHealthSri))throw new Error('Lazy Control Panel Health Check SRI did not match the previous source.');
fs.writeFileSync(panelPath,panel,'utf8');
const panelSri='sha384-'+createHash('sha384').update(fs.readFileSync(panelPath)).digest('base64');
let home=fs.readFileSync(homePath,'utf8');
const attr=/data-panel-sri="sha384-[A-Za-z0-9+/=]+"/g;
assert.equal([...home.matchAll(attr)].length,1,'Expected one homepage lazy Control Panel SRI pin.');
home=home.replace(attr,'data-panel-sri="'+panelSri+'"');
fs.writeFileSync(homePath,home,'utf8');

let policiesPatched=0;
for(const file of files().filter(p=>/^edge-security-policy(?:-primary)?(?:-[a-f0-9-]+)?\.json$/i.test(path.basename(p)))){
 let policy;try{policy=JSON.parse(fs.readFileSync(file,'utf8'));}catch{continue;}
 if(!Array.isArray(policy.rules))continue;
 let changed=false;
 for(const rule of policy.rules){const csp=rule?.headers?.['Content-Security-Policy'];if(typeof csp==='string'){const next=strip(csp);if(next!==csp){rule.headers['Content-Security-Policy']=next;changed=true;}}}
 if(changed){policy.fingerprint=createHash('sha256').update(JSON.stringify({version:policy.version,source:policy.source,rules:policy.rules})).digest('hex');fs.writeFileSync(file,JSON.stringify(policy)+'\n','utf8');policiesPatched++;}
}

const chunks=path.join(dist,'generated/chunks');
const candidates=fs.existsSync(chunks)?fs.readdirSync(chunks).filter(n=>/^sandbox-preview-sanitizer-[A-Za-z0-9_-]{8}\.js$/.test(n)):[];
assert.equal(candidates.length,1,'Expected one hashed sandbox preview sanitizer chunk.');
const oldName=candidates[0],oldPath=path.join(chunks,oldName);
let code=fs.readFileSync(oldPath,'utf8');
const oldList="['https://stelioswinters.com', 'https://www.stelioswinters.com', 'https://stelioswinters.github.io', 'https://curioid.pages.dev'";
const newList="['https://stelioswinters.github.io', 'https://curioid.pages.dev'";
if(code.includes(oldList))code=code.replace(oldList,newList);
else if(oldOrigin.test(code))throw new Error('Sandbox sanitizer allowlist changed; refusing an unsafe partial rewrite.');
const prefix=oldName.replace(/[A-Za-z0-9_-]{8}\.js$/,'');
const newName=prefix+createHash('sha256').update(code).digest('hex').slice(0,8)+'.js';
if(newName!==oldName){
 fs.writeFileSync(path.join(chunks,newName),code,'utf8');fs.unlinkSync(oldPath);
 const queue=[[oldName,newName]],seen=new Set();
 while(queue.length){const pair=queue.shift(),from=pair[0],to=pair[1];if(seen.has(from))continue;seen.add(from);
  for(const file of files()){if(relative(file)===relative(path.join(chunks,newName)))continue;let contents;try{contents=fs.readFileSync(file,'utf8');}catch{continue;}if(!contents.includes(from))continue;
   const updated=contents.replaceAll(from,to),base=path.basename(file),m=base.match(/^(.+?-)([A-Za-z0-9_-]{8})(\.js)$/);
   if(relative(file).startsWith('generated/chunks/')&&m){const nextName=m[1]+createHash('sha256').update(updated).digest('hex').slice(0,8)+m[3],target=path.join(path.dirname(file),nextName);fs.writeFileSync(file,updated,'utf8');fs.renameSync(file,target);queue.push([base,nextName]);}
   else fs.writeFileSync(file,updated,'utf8');
  }
 }
}

const remaining=[];
for(const file of files()){const contents=fs.readFileSync(file,'utf8');const matches=contents.match(oldOrigin);if(matches?.length)remaining.push({file:relative(file),count:matches.length});}
if(remaining.length)throw new Error('Retired origin remains in deploy output: '+JSON.stringify(remaining));
const policy=JSON.parse(fs.readFileSync(path.join(dist,'edge-security-policy.json'),'utf8'));
const digest=createHash('sha256').update(JSON.stringify({version:policy.version,source:policy.source,rules:policy.rules})).digest('hex');
assert.equal(policy.fingerprint,digest,'Final edge-policy fingerprint does not match cleaned route rules.');
for(const file of files()){const contents=fs.readFileSync(file,'utf8');for(const m of contents.matchAll(/sandbox-preview-sanitizer-[A-Za-z0-9_-]{8}\.js/g))assert.ok(fs.existsSync(path.join(chunks,m[0])),'Broken sandbox sanitizer reference: '+m[0]+' in '+relative(file));}
console.log('Retired-origin cleanup passed: '+metaChanges+' CSP metadata tags updated; '+policiesPatched+' edge-policy exports re-fingerprinted; Health Check and lazy-loader SRI refreshed; sandbox sanitizer/importers re-hashed; no https://stelioswinters.com origin remains in production output.');
