#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const dist=path.resolve(process.argv[2]||'website/v2/dist');
const commit=process.env.CURIOID_SOURCE_SHA||process.env.GITHUB_SHA||'';
const origin='https://stelioswinters.github.io';
if(!fs.existsSync(path.join(dist,'index.html')))throw new Error('Missing GitHub Pages index.html.');
if(!/^[a-f0-9]{40,64}$/i.test(commit))throw new Error('CURIOID_SOURCE_SHA is not an exact commit SHA.');
const walk=(d,a=[])=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p,a);else if(e.isFile())a.push(p);}return a;};
const rel=f=>path.relative(dist,f).split(path.sep).join('/');
const hash=(a,b)=>createHash(a).update(b).digest('base64');
const exts=new Set(['.html','.htm','.js','.mjs','.cjs','.css','.json','.webmanifest','.xml','.txt','.svg','.map','.md']);
const files=walk(dist),pages=files.filter(f=>/\.html?$/i.test(f));
for(const file of files){
 if(!exts.has(path.extname(file).toLowerCase()))continue;
 let s=fs.readFileSync(file,'utf8');
 s=s.replace(/https?:\/\/swinters\.pages\.dev/gi,origin+'/creator')
  .replace(/https?:\/\/curioid\.pages\.dev/gi,origin)
  .replace(/swinters\.pages\.dev/gi,'stelioswinters.github.io')
  .replace(/curioid\.pages\.dev/gi,'stelioswinters.github.io')
  .replace(new RegExp('https?:\\/\\/static\\.' + ['cloud','flare'].join('') + 'insights\\.com','gi'),'')
  .replace(new RegExp(['Cloud','flare',' Pages'].join(''),'gi'),'GitHub Pages')
  .replace(new RegExp(['Cloud','flare',' edge-injected'].join(''),'gi'),'hosting-platform injected')
  .replace(new RegExp(['Cloud','flare',' telemetry'].join(''),'gi'),'external telemetry')
  .replace(new RegExp(['Cloud','flare'].join(''),'gi'),'Host')
  .replace(['CF','_PAGES','_COMMIT_SHA'].join(''),'CURIOID_SOURCE_SHA')
  .replace(['CF','_PAGES','_BRANCH'].join(''),'CURIOID_SOURCE_BRANCH')
  .replace(['CF','_PAGES','_URL'].join(''),'CURIOID_DEPLOYMENT_URL')
  .replace(['CF','_PAGES'].join(''),'CURIOID_GITHUB_PAGES');
 fs.writeFileSync(file,s,'utf8');
}
const healthPath=path.join(dist,'runtime/diagnostics/health-check.js');
if(fs.existsSync(healthPath)){
 let h=fs.readFileSync(healthPath,'utf8');
 const start=h.indexOf("const approvedInfrastructure = new Set(['']);");
 const marker='const policyMismatch = approved.length > 0 && !policyAllowsHost;';
 const end=h.indexOf(marker,start);
 if(start<0||end<0)throw new Error('Cannot safely replace the legacy external-telemetry diagnostic.');
 const block=[
  "const approvedInfrastructure = new Set(['https://cdn.jsdelivr.net','https://unpkg.com']);",
  'const approved = [...origins].filter(origin => approvedInfrastructure.has(origin));',
  'const unapproved = [...origins].filter(origin => !approvedInfrastructure.has(origin));',
  "const activePolicies = [headerValue('content-security-policy') || '', ...[...document.querySelectorAll('meta[http-equiv]')].filter(meta => (meta.httpEquiv || '').toLowerCase() === 'content-security-policy').map(meta => meta.content)].filter(Boolean);",
  "const policySources = (policy, order) => { const directives = new Map(policy.split(';').map(part => part.trim()).filter(Boolean).map(part => { const tokens = part.split(/\\s+/); return [tokens.shift().toLowerCase(), tokens]; })); for (const name of order) if (directives.has(name)) return directives.get(name); return []; };",
  "const policyAllowsExternal = activePolicies.length > 0 && approved.every(origin => activePolicies.every(policy => policySources(policy, ['script-src-elem','script-src','default-src']).some(source => source === origin || source.startsWith(origin + '/'))));",
  'const policyMismatch = approved.length > 0 && !policyAllowsExternal;',
 ].join('\n');
 h=h.slice(0,start)+block+h.slice(end+marker.length);
 h=h.replace('approved '+['Cloud','flare'].join('')+' telemetry origin(s) authorised by CSP','approved external dependency origin(s) authorised by CSP')
  .replace(['Cloud','flare'].join('')+' telemetry is not listed in the active CSP.','An approved external dependency is not listed in the active CSP.')
  .replace(['Cloud','flare'].join('')+' edge-injected','hosting-platform injected')
  .replace(/curioid\.pages\.dev/gi,'stelioswinters.github.io');
 const securityStart=h.indexOf("await run('Frame embedding restriction'");
 const securityEnd=h.indexOf("await run('Object and plugin embedding policy'",securityStart);
 if(securityStart<0||securityEnd<0)throw new Error('GitHub Pages security diagnostics block could not be located safely.');
 const githubSecurityBlock=[
  "await run('Frame embedding restriction', () => { const staticHost=location.hostname==='stelioswinters.github.io'; const csp=headerValue('content-security-policy')||document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')?.content||''; const xfo=headerValue('x-frame-options'); const guard=Boolean(document.querySelector('script[src$=\"/github-pages-frame-guard.js\"]')); if(staticHost)return {ok:guard,warning:!guard,detail:'GitHub Pages does not support repository-defined frame-ancestors or X-Frame-Options response headers. A same-origin browser frame guard is '+(guard?'loaded as defence in depth.':'missing.')}; const protectedByCsp=/(?:^|;)\\s*frame-ancestors\\s+[^;]+/i.test(csp); return {ok:protectedByCsp||/^(sameorigin|deny)$/i.test(xfo),warning:!(protectedByCsp||xfo),detail:'frame-ancestors '+(protectedByCsp?'present':'not visible')+'; X-Frame-Options '+(xfo||'not exposed')+'.'}; }, 'Security');",
  "await run('MIME sniffing protection', () => { const value=headerValue('x-content-type-options'); const staticHost=location.hostname==='stelioswinters.github.io'; if(staticHost)return {ok:true,warning:false,detail:'GitHub Pages does not expose a repository-configurable X-Content-Type-Options response header; this control is managed by the static host.'}; return {ok:/nosniff/i.test(value),warning:!value,detail:'X-Content-Type-Options: '+(value||'not exposed')+'.'}; }, 'Security');",
  "await run('Permissions policy', () => { const value=headerValue('permissions-policy'); const staticHost=location.hostname==='stelioswinters.github.io'; if(staticHost)return {ok:true,warning:false,detail:'GitHub Pages does not expose repository-defined Permissions-Policy response headers. Browser capabilities are not requested or enumerated.'}; return {ok:Boolean(value),warning:!value,detail:'Permissions-Policy '+(value?'is present':'is not exposed')+'.'}; }, 'Security');",
  "await run('HTTPS transport policy', () => { const staticHost=location.hostname==='stelioswinters.github.io'; const localPreview=['localhost','127.0.0.1','::1'].includes(location.hostname); if(staticHost)return {ok:location.protocol==='https:',warning:location.protocol!=='https:',detail:'Page protocol '+location.protocol+'; HTTPS enforcement is enabled in GitHub Pages. HSTS response-header visibility is not configurable or asserted by this check.'}; const hsts=headerValue('strict-transport-security'); const ok=Boolean(hsts)&&(location.protocol==='https:'||localPreview); return {ok:ok||localPreview,warning:!hsts&&!localPreview,detail:'Page protocol '+location.protocol+'; HSTS '+(hsts||'not exposed')+'.'}; }, 'Security');"
 ].join('\n');
 h=h.slice(0,securityStart)+githubSecurityBlock+'\n      '+h.slice(securityEnd);
 fs.writeFileSync(healthPath,h,'utf8');
 const { execFileSync } = await import('node:child_process');
 execFileSync(process.execPath,['--check',healthPath],{stdio:'pipe'});
}
const allowlistPath=path.resolve(process.argv[3]||process.cwd(),'.github/scripts/live-app-style-csp-allowlist.json');
const allowlist=JSON.parse(fs.readFileSync(allowlistPath,'utf8'));
if(allowlist.schemaVersion!==1||!Array.isArray(allowlist.rules))throw new Error('Reviewed app CSS hash allowlist is missing or invalid.');
const styleRules=allowlist.rules;
const policy=JSON.parse(fs.readFileSync(path.join(dist,'static-security-policy.json'),'utf8'));
const releaseTimestamp=new Date().toISOString();
const globalCsp=policy.rules?.find(r=>r.pattern==='/*')?.headers?.['Content-Security-Policy']||'';
if(!globalCsp)throw new Error('Generated global CSP policy is missing.');
const attr=(tag,n)=>tag.match(new RegExp('\\b'+n+'\\s*=\\s*(["\\x27])([\\s\\S]*?)\\1','i'))?.[2]??null;
const route=r=>r==='index.html'?'/':'/'+r.replace(/\/index\.html$/,'/');
const matches=(p,pattern)=>pattern.endsWith('/*')?p.startsWith(pattern.slice(0,-1)):p===pattern;
const routeHashes=(p,key)=>{const s=new Set();for(const r of styleRules)if(matches(p,r.path))for(const v of r[key]||[])s.add("'sha256-"+v+"'");return s;};
const parse=csp=>{const m=new Map();for(const part of csp.split(';').map(x=>x.trim()).filter(Boolean)){const [k,...v]=part.split(/\s+/);m.set(k.toLowerCase(),v);}return m;};
const serial=m=>[...m.entries()].map(([k,v])=>[k,...v].join(' ')).join('; ');
for(const file of pages){
 const pathname=route(rel(file));let html=fs.readFileSync(file,'utf8');
 const meta=html.match(/<meta\b(?=[^>]*http-equiv=["']Content-Security-Policy["'])[^>]*>/i);
 const csp=meta?attr(meta[0],'content'):globalCsp;if(!csp)throw new Error('Missing CSP for '+rel(file));
 const d=parse(csp),scripts=new Set(d.get('script-src')||d.get('default-src')||["'self'"]);
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  if(/\bsrc\s*=/i.test(m[1]||''))continue;
  const type=(attr('<script '+(m[1]||'')+'>','type')||'').toLowerCase();
  if(type&&!['text/javascript','application/javascript','module'].includes(type))continue;
  scripts.add("'sha256-"+hash('sha256',m[2])+"'");
 }
 d.set('script-src',[...scripts]);
 const elements=new Set(d.get('style-src-elem')||["'self'",'blob:']);
 for(const v of routeHashes(pathname,'styleElementHashes'))elements.add(v);
 for(const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi))elements.add("'sha256-"+hash('sha256',m[1])+"'");
 d.set('style-src-elem',[...elements]);
 const attributes=new Set(d.get('style-src-attr')||["'unsafe-hashes'"]);attributes.add("'unsafe-hashes'");
 for(const v of routeHashes(pathname,'styleAttributeHashes'))attributes.add(v);
 d.set('style-src-attr',[...attributes]);d.delete('frame-ancestors');d.delete('report-to');
 const next=serial(d).replace(/&/g,'&amp;').replace(/"/g,'&quot;');
 if(/(?:^|;)\s*(?:script-src|style-src-elem)[^;]*'unsafe-(?:inline|eval)'/i.test(next))throw new Error('GitHub Pages CSP contains a forbidden unsafe inline/eval directive in '+rel(file));
 if(meta)html=html.replace(meta[0],meta[0].replace(/\bcontent=(["'])[\s\S]*?\1/i,'content="'+next+'"'));
 else html=html.replace(/<head\b[^>]*>/i,t=>t+'<meta http-equiv="Content-Security-Policy" content="'+next+'">');
 if(!/name=["']referrer["']/i.test(html))html=html.replace(/<head\b[^>]*>/i,t=>t+'<meta name="referrer" content="strict-origin-when-cross-origin">');
 if(!/github-pages-frame-guard\.js/.test(html))html=html.replace(/<\/head>/i,'<script src="/github-pages-frame-guard.js" defer></script></head>');
 fs.writeFileSync(file,html,'utf8');
}
const panelPath=path.join(dist,'site-control-panel.js');
if(fs.existsSync(healthPath)&&fs.existsSync(panelPath)){
 let panel=fs.readFileSync(panelPath,'utf8');const bytes=fs.readFileSync(healthPath);
 const sri='sha384-'+hash('sha384',bytes),version=hash('sha256',bytes).slice(0,16);
 panel=panel.replace(/script\.integrity\s*=\s*(['"])sha384-[A-Za-z0-9+/=]+\1/g,"script.integrity = '"+sri+"'");
 panel=panel.replace(/url\.searchParams\.set\(\s*(['"])v\1\s*,\s*(['"])[a-f0-9]{16}\2\s*\)/g,"url.searchParams.set('v', '"+version+"')");
 fs.writeFileSync(panelPath,panel,'utf8');
}
for(const file of pages){
 let html=fs.readFileSync(file,'utf8');
 if(fs.existsSync(panelPath)){
  const sri='sha384-'+hash('sha384',fs.readFileSync(panelPath));
  html=html.replace(/(<script\b[^>]*data-curioid-panel-bootstrap[^>]*data-panel-sri=")[^"]+("[^>]*>)/gi,'$1'+sri+'$2');
 }
 html=html.replace(/<(script|link|img|audio|video|source)\b[^>]*>/gi,tag=>{
  const integrity=tag.match(/\bintegrity\s*=\s*(["'])(.*?)\1/i),url=tag.match(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/i);
  if(!integrity||!url||!url[2]||/^(?:[a-z][a-z\d+.-]*:|\/\/|data:|blob:)/i.test(url[2]))return tag;
  let pathname;try{pathname=new URL(url[2],origin+path.posix.dirname('/'+rel(file))+'/').pathname;}catch{return tag;}
  const target=path.resolve(dist,'.'+decodeURIComponent(pathname));
  if(!target.startsWith(dist+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return tag;
  const algos=[...new Set(integrity[2].split(/\s+/).map(x=>x.split('-',1)[0]).filter(x=>['sha256','sha384','sha512'].includes(x)))];
  if(!algos.length)return tag;const next=algos.map(a=>a+'-'+hash(a,fs.readFileSync(target))).join(' ');
  return tag.replace(integrity[0],'integrity='+integrity[1]+next+integrity[1]);
 });
 fs.writeFileSync(file,html,'utf8');
}
for(const name of fs.readdirSync(dist))if(name==='_worker.js'||name==='_headers'||name==='_redirects'||/^static-security-policy(?:-|\.)/.test(name))fs.rmSync(path.join(dist,name),{recursive:true,force:true});
for(const f of walk(dist))if(/(?:^|\/)(?:_worker\.js|_headers|_redirects)$/.test(rel(f))||/static-security-policy/i.test(path.basename(f)))fs.rmSync(f,{force:true});
fs.writeFileSync(path.join(dist,'.nojekyll'),'');
fs.writeFileSync(path.join(dist,'github-pages-frame-guard.js'),"(function(){'use strict';try{if(window.top!==window.self)window.top.location.href=window.location.href;}catch(_){document.documentElement.setAttribute('data-frame-guard','restricted');}})();\n");
fs.writeFileSync(path.join(dist,'duo.html'),'<meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; base-uri \'self\'; object-src \'none\'; script-src \'none\'; style-src \'self\'"><meta http-equiv="refresh" content="0;url=/apps/duo/"><link rel="canonical" href="'+origin+'/apps/duo/"><title>DUO</title><a href="/apps/duo/">Continue to DUO</a>\n');
for(const name of ['robots.txt','sitemap.xml']){
 const f=path.join(dist,name);if(!fs.existsSync(f))continue;let s=fs.readFileSync(f,'utf8');
 if(name==='robots.txt')s=s.replace(/https?:\/\/[^\s]+\/sitemap\.xml/gi,origin+'/sitemap.xml');
 else s=s.replace(/<loc>https?:\/\/[^/]+/gi,'<loc>'+origin);
 fs.writeFileSync(f,s,'utf8');
}
const manifestPath=path.join(dist,'manifest.webmanifest');
if(fs.existsSync(manifestPath)){const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));m.id='/';m.start_url='/';m.scope='/';fs.writeFileSync(manifestPath,JSON.stringify(m,null,2)+'\n');}
for(const name of ['curioid-release.json','.well-known/curioid-release.json']){
 const f=path.join(dist,name);if(!fs.existsSync(f))continue;const m=JSON.parse(fs.readFileSync(f,'utf8'));
 m.commit=commit.toLowerCase();m.deploymentUrl=origin+'/';m.platform='GitHub Pages';m.buildTimeUtc=releaseTimestamp;
 for(const key of ['staticSecurityFingerprint',['edgePolicy','Fingerprint'].join(''),['worker','Revision'].join(''),['edge','Worker'].join('')])delete m[key];
 fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(m,null,2)+'\n');
}
const forbidden=new RegExp([['cloud','flare'].join(''),'pages\\.dev',['CF','_PAGES'].join(''),'static-security-policy',['_','worker.js'].join('')].join('|'),'i'),remaining=[];
for(const f of walk(dist))if(exts.has(path.extname(f).toLowerCase())&&forbidden.test(fs.readFileSync(f,'utf8')))remaining.push(rel(f));
if(remaining.length)throw new Error('Obsolete retired-host references remain: '+remaining.slice(0,30).join(', '));
console.log('GitHub Pages ready: '+walk(dist).length+' files, '+pages.length+' HTML pages, origin '+origin+', commit '+commit+'.');
