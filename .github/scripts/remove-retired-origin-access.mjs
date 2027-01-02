#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist=path.resolve(process.argv[2]||'dist');
if(!fs.existsSync(path.join(dist,'index.html')))throw new Error('Production output is missing index.html.');
const retiredHosts=/(?:^|[^A-Za-z0-9.-])(?:www\.)?stelioswinters\.com(?:$|[^A-Za-z0-9.-])|(?:^|[^A-Za-z0-9.-])stelioswinters\.github\.io(?:$|[^A-Za-z0-9.-])/gi;
const oldOrigin=/https?:\/\/(?:www\.)?stelioswinters\.com/gi;
const extensions=new Set(['.html','.js','.mjs','.json','.css','.txt','.xml','.webmanifest','.map','.svg']);
const relative=file=>path.relative(dist,file).split(path.sep).join('/');
const walk=(dir,out=[])=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p,out);else if(e.isFile()&&(extensions.has(path.extname(e.name).toLowerCase())||e.name==='_headers'||e.name==='_redirects'))out.push(p);}return out;};
const files=()=>walk(dist);
function normalizeCsp(value) {
 return String(value).split(';').map(section=>{
  const tokens=section.trim().split(/\s+/).filter(Boolean);
  if(!tokens.length)return '';
  const directive=tokens.shift();
  const directiveName=directive.toLowerCase();
  // These directives are presence-only. A fallback source such as 'none' is
  // invalid syntax and causes browser CSP console errors on every page.
  if(directiveName==='upgrade-insecure-requests'||directiveName==='block-all-mixed-content')return directive;
  // CSP sandbox with no flags is valid and means the strictest sandbox.
  if(directiveName==='sandbox'&&tokens.length===0)return directive;
  const sources=[];
  for(const token of tokens){
   const quoted=token.length>=2&&((token[0]==="'"&&token.at(-1)==="'")||(token[0]==='"'&&token.at(-1)==='"'));
   const raw=quoted?token.slice(1,-1):token;
   // A previous CSP merge emitted adjacent duplicated quote fragments
   // (for example: ''none''none''self''). Repair this exact malformed
   // deny-all/self combination by retaining the valid same-origin source.
   if((token.match(/'/g)||[]).length>=4 && /none/i.test(token) && /self/i.test(token)){
    sources.push("'self'");
    continue;
   }
   const lower=raw.toLowerCase();
   const lastScheme=Math.max(lower.lastIndexOf('https://'),lower.lastIndexOf('http://'));
   const normalized=lastScheme>0?raw.slice(lastScheme):raw;
   let authority=normalized;
   const scheme=authority.indexOf('://');
   if(scheme>=0)authority=authority.slice(scheme+3);
   authority=authority.replace(/^\*\./,'');
   const host=authority.split(/[/:]/,1)[0].toLowerCase();
   if(host==='stelioswinters.com'||host==='www.stelioswinters.com'||host.endsWith('.stelioswinters.com')){
    sources.push(quoted?token[0]+'https://stelioswinters.github.io'+token[0]:'https://stelioswinters.github.io');
    continue;
   }
   if(host==='stelioswinters.github.io'||host.endsWith('.stelioswinters.github.io'))continue;
   sources.push(quoted?token[0]+normalized+token[0]:normalized);
  }
  return [directive,...new Set(sources.length?sources:["'none'"])].join(' ');
 }).filter(Boolean).join('; ');
}

const emptyValueDirectivesProbe=normalizeCsp("default-src 'self'; upgrade-insecure-requests 'none'; block-all-mixed-content 'none'; sandbox");
if(emptyValueDirectivesProbe!=="default-src 'self'; upgrade-insecure-requests; block-all-mixed-content; sandbox"){
 throw new Error('Value-less CSP directives received an invalid fallback source: '+emptyValueDirectivesProbe);
}
if(normalizeCsp(emptyValueDirectivesProbe)!==emptyValueDirectivesProbe){
 throw new Error('Value-less CSP directive normalization is not idempotent.');
}
const malformedQuotedSourceProbe=normalizeCsp("default-src ''none''none''self''");
if(malformedQuotedSourceProbe!=="default-src 'self'"){
 throw new Error('Malformed adjacent quoted CSP sources were not repaired safely: '+malformedQuotedSourceProbe);
}
const cspNormalizationProbe=normalizeCsp("default-src 'self' https://stelioswinters.com http://127.0.0.1:*; connect-src https://stelioswinters.github.io");
if(cspNormalizationProbe!=="default-src 'self' https://stelioswinters.github.io http://127.0.0.1:*; connect-src 'none'"){
 throw new Error('Retired-origin CSP token normalization failed: '+cspNormalizationProbe);
}
if(cspNormalizationProbe.includes('https:/https:')){
 throw new Error('Retired-origin CSP normalization left a malformed chained URL source.');
}
const chainedCspProbe=normalizeCsp("default-src 'self' https:/https:/http://127.0.0.1:*");
if(chainedCspProbe!=="default-src 'self' http://127.0.0.1:*"){
 throw new Error('Malformed CSP URL chain was not reduced to its final valid local preview origin: '+chainedCspProbe);
}
let metaChanges=0;
let metaTagsChecked=0;
const metaContentAttribute=/(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i;
function normalizeMetaCspTag(tag,fileLabel){
 if(!/http-equiv\s*=\s*(["'])Content-Security-Policy\1/i.test(tag))return tag;
 const attribute=tag.match(metaContentAttribute);
 if(!attribute)throw new Error('CSP meta tag has no safely delimited content attribute: '+fileLabel);
 metaTagsChecked++;
 const normalized=normalizeCsp(attribute[3]);
 if(!normalized)throw new Error('CSP meta tag normalized to an empty policy: '+fileLabel);
 const next=tag.replace(attribute[0],attribute[1]+attribute[2]+normalized+attribute[2]);
 const verified=next.match(metaContentAttribute);
 if(!verified||verified[3]!==normalized)throw new Error('CSP meta attribute failed full-value read-back: '+fileLabel);
 if(normalizeCsp(verified[3])!==verified[3])throw new Error('CSP meta policy is not idempotent after normalization: '+fileLabel);
 if(/(?:^|\s)''(?:none|self)|(?:none|self)''(?:\s|$)/i.test(verified[3]))throw new Error('Malformed adjacent quoted CSP source remains: '+fileLabel);
 if(next!==tag)metaChanges++;
 return next;
}
// Regression: CSP source expressions contain apostrophes inside a double-quoted
// HTML attribute. A quote-unaware [^"'] capture truncates the policy at 'self'.
const malformedMetaProbe="<meta http-equiv=\"Content-Security-Policy\" content=\"default-src ''none''none''self''; base-uri 'self'; object-src 'none'\">";
const malformedProbeAttribute=malformedMetaProbe.match(metaContentAttribute);
assert.ok(malformedProbeAttribute,'Malformed CSP HTML regression fixture has no content attribute.');
const repairedProbePolicy=normalizeCsp(malformedProbeAttribute[3]);
assert.equal(repairedProbePolicy,"default-src 'self'; base-uri 'self'; object-src 'none'",
 'HTML meta CSP regression fixture did not repair the full malformed source list.');
const repairedMetaProbe=malformedMetaProbe.replace(malformedProbeAttribute[0],
 malformedProbeAttribute[1]+malformedProbeAttribute[2]+repairedProbePolicy+malformedProbeAttribute[2]);
const repairedProbeAttribute=repairedMetaProbe.match(metaContentAttribute);
assert.equal(repairedProbeAttribute?.[3],repairedProbePolicy,'Repaired meta CSP did not survive complete HTML-attribute replacement.');
assert.equal(normalizeCsp(repairedProbeAttribute[3]),repairedProbePolicy,'Repaired meta CSP must be stable on a second pass.');
const validMetaProbe="<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='; object-src 'none'\">";
const validProbeAttribute=validMetaProbe.match(metaContentAttribute);
assert.ok(validProbeAttribute,'Valid CSP HTML regression fixture has no content attribute.');
assert.equal(normalizeCsp(validProbeAttribute[3]),validProbeAttribute[3],
 'A valid quoted CSP policy must remain unchanged.');
for(const file of files().filter(p=>p.endsWith('.html'))){
 const before=fs.readFileSync(file,'utf8');
 const after=before.replace(/<meta\b[^>]*>/gi,tag=>normalizeMetaCspTag(tag,relative(file)));
 if(after!==before)fs.writeFileSync(file,after,'utf8');
}
console.log('Full-value HTML meta CSP normalization passed: '+metaTagsChecked+' policy tag(s) checked; '+metaChanges+' changed; quote-safe read-back and second-pass idempotence verified.');
const headers=path.join(dist,'_headers');
if(fs.existsSync(headers)){const before=fs.readFileSync(headers,'utf8');const after=before.replace(/(Content-Security-Policy\s*:\s*)([^\r\n]*)/gi,(_whole,prefix,value)=>prefix+normalizeCsp(value));if(after!==before)fs.writeFileSync(headers,after,'utf8');}

const normalizeParentOriginAllowlist=(rel,label)=>{
 const file=path.join(dist,rel);if(!fs.existsSync(file))throw new Error(label+' missing: '+rel);
 const source=fs.readFileSync(file,'utf8');
 const matches=[...source.matchAll(/const trusted\s*=\s*new Set\s*\(\s*\[([^\]]*)\]\s*\)\s*;/g)];
 assert.equal(matches.length,1,label+': expected one trusted-origin list, found '+matches.length+'.');
 const match=matches[0];
 const origins=[...match[1].matchAll(/["'](https?:\/\/[^"']+)["']/g)].map(item=>item[1]);
 assert.ok(origins.length>0,label+': trusted-origin list contains no explicit origins.');
 const allowed=new Set([
  'https://stelioswinters.com',
  'https://www.stelioswinters.com',
  'https://stelioswinters.github.io',
  'https://curioid.pages.dev',
  'https://swinters.pages.dev',
 ]);
 const unknown=origins.filter(origin=>!allowed.has(origin));
 assert.deepEqual(unknown,[],label+': refusing to silently trust or rewrite an unrecognized origin.');
 const canonical='const trusted = new Set(["https://stelioswinters.github.io"]);';
 if(match[0]===canonical)return;
 const updated=source.slice(0,match.index)+canonical+source.slice(match.index+match[0].length);
 const checked=[...updated.matchAll(/const trusted\s*=\s*new Set\s*\(\s*\[([^\]]*)\]\s*\)\s*;/g)];
 assert.equal(checked.length,1,label+': normalized trusted-origin list is ambiguous.');
 assert.deepEqual([...checked[0][1].matchAll(/["'](https?:\/\/[^"']+)["']/g)].map(item=>item[1]),['https://stelioswinters.github.io'],label+': final trusted-origin list is not canonical.');
 fs.writeFileSync(file,updated,'utf8');
 console.log(label+': reduced '+origins.length+' known origin(s) to the single canonical GitHub Pages origin.');
};
normalizeParentOriginAllowlist('apps/duo/index.html','DUO parent-origin allowlist');
normalizeParentOriginAllowlist('games/spark-palace.html','Spark Palace parent-origin allowlist');

const healthPath=path.join(dist,'runtime/diagnostics/health-check.js');
const panelPath=path.join(dist,'site-control-panel.js');
const homePath=path.join(dist,'index.html');
for(const p of [healthPath,panelPath,homePath])if(!fs.existsSync(p))throw new Error('Required diagnostics SRI file missing: '+relative(p));
const originalHealth=fs.readFileSync(healthPath,'utf8');
let health=originalHealth;
// The Health Check source is assembled and patched in several build stages. Avoid
// brittle whole-block matching: rewrite only the retired absolute origin/hostname
// literals, preserving every check and all route/path logic.
const healthRewrites=[
  ['https://www.stelioswinters.com','https://stelioswinters.github.io'],
  ['https://stelioswinters.com','https://stelioswinters.github.io'],
  ['http://www.stelioswinters.com','https://stelioswinters.github.io'],
  ['http://stelioswinters.com','https://stelioswinters.github.io'],
  ['https://stelioswinters.github.io','https://stelioswinters.github.io'],
  ['http://stelioswinters.github.io','https://stelioswinters.github.io'],
  ["'www.stelioswinters.com'","'stelioswinters.github.io'"],
  ['"www.stelioswinters.com"','"stelioswinters.github.io"'],
  ["'stelioswinters.com'","'stelioswinters.github.io'"],
  ['"stelioswinters.com"','"stelioswinters.github.io"'],
  ["'stelioswinters.github.io'","'stelioswinters.github.io'"],
  ['"stelioswinters.github.io"','"stelioswinters.github.io"'],
];
for(const [before,after] of healthRewrites)health=health.replaceAll(before,after);
if(/https?:\/\/(?:www\.)?stelioswinters\.com|(?:^|[^A-Za-z0-9.-])(?:www\.)?stelioswinters\.com(?:$|[^A-Za-z0-9.-])|https?:\/\/stelioswinters\.github\.io|(?:^|[^A-Za-z0-9.-])stelioswinters\.github\.io(?:$|[^A-Za-z0-9.-])/i.test(health)){
  throw new Error('Health Check still contains a retired custom-domain reference after canonical-origin replacement.');
}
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
for(const file of files().filter(p=>/^static-security-policy(?:-primary)?(?:-[a-f0-9-]+)?\.json$/i.test(path.basename(p)))){
 let policy;try{policy=JSON.parse(fs.readFileSync(file,'utf8'));}catch{continue;}
 if(!Array.isArray(policy.rules))continue;
 let changed=false;
 for(const rule of policy.rules){const csp=rule?.headers?.['Content-Security-Policy'];if(typeof csp==='string'){const next=normalizeCsp(csp);if(next!==csp){rule.headers['Content-Security-Policy']=next;changed=true;}}}
 if(changed){policy.fingerprint=createHash('sha256').update(JSON.stringify({version:policy.version,source:policy.source,rules:policy.rules})).digest('hex');fs.writeFileSync(file,JSON.stringify(policy)+'\n','utf8');policiesPatched++;}
}

const chunks=path.join(dist,'generated/chunks');
const candidates=fs.existsSync(chunks)?fs.readdirSync(chunks).filter(n=>/^sandbox-preview-sanitizer-[A-Za-z0-9_-]{8}\.js$/.test(n)):[];
assert.equal(candidates.length,1,'Expected one hashed sandbox preview sanitizer chunk.');
const oldName=candidates[0],oldPath=path.join(chunks,oldName);
let code=fs.readFileSync(oldPath,'utf8');
const oldList="['https://stelioswinters.com', 'https://www.stelioswinters.com', 'https://stelioswinters.github.io', 'https://stelioswinters.github.io'";
const newList="['https://stelioswinters.github.io'";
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

// Rewrite the remaining generated canonical URLs and parent-origin references.
const rootRelativeFiles = [
  'hypnograft/index.html',
  'hypnograft/os-integration.mjs',
  'robots.txt',
  'sitemap.xml',
];
for (const rel of rootRelativeFiles) {
  const file = path.join(dist, rel);
  if (!fs.existsSync(file)) throw new Error('Required canonical URL file is missing: ' + rel);
  const before = fs.readFileSync(file, 'utf8');
  const after = before
    .replaceAll('https://www.stelioswinters.com/curioid/', 'https://stelioswinters.github.io/')
    .replaceAll('https://stelioswinters.com/curioid/', 'https://stelioswinters.github.io/')
    .replaceAll('https://www.stelioswinters.com', 'https://stelioswinters.github.io')
    .replaceAll('https://stelioswinters.com', 'https://stelioswinters.github.io');
  if (after !== before) fs.writeFileSync(file, after, 'utf8');
}


const hypnoDir=path.join(dist,'hypnograft');
const hypnoIndex=path.join(hypnoDir,'index.html');
const hypnoModule=path.join(hypnoDir,'os-integration.mjs');
const hypnoWorker=path.join(hypnoDir,'sw.js');
for(const file of [hypnoIndex,hypnoModule,hypnoWorker])if(!fs.existsSync(file))throw new Error('HYPNOGRAFT integrity file is missing: '+path.relative(dist,file));
let hypnoHtml=fs.readFileSync(hypnoIndex,'utf8');
const moduleBytes=fs.readFileSync(hypnoModule);
const moduleSri='sha256-'+createHash('sha256').update(moduleBytes).digest('base64');
const moduleSriPrefix='href="os-integration.mjs" integrity="sha256-';
const moduleSriStart=hypnoHtml.indexOf(moduleSriPrefix);
assert.ok(moduleSriStart>=0&&hypnoHtml.indexOf(moduleSriPrefix,moduleSriStart+1)<0,'Expected one HYPNOGRAFT os-integration modulepreload SRI pin.');
const moduleSriValueStart=moduleSriStart+moduleSriPrefix.length;
const moduleSriValueEnd=hypnoHtml.indexOf('"',moduleSriValueStart);
assert.ok(moduleSriValueEnd>moduleSriValueStart,'HYPNOGRAFT module SRI value is malformed.');
hypnoHtml=hypnoHtml.slice(0,moduleSriValueStart)+moduleSri.slice('sha256-'.length)+hypnoHtml.slice(moduleSriValueEnd);
fs.writeFileSync(hypnoIndex,hypnoHtml,'utf8');
const indexHash=createHash('sha256').update(fs.readFileSync(hypnoIndex)).digest('hex');
const moduleHash=createHash('sha256').update(moduleBytes).digest('hex');
let worker=fs.readFileSync(hypnoWorker,'utf8');
for(const [name,hash] of [['index.html',indexHash],['os-integration.mjs',moduleHash]]){
  const prefix='"'+name+'": "';
  const start=worker.indexOf(prefix);
  assert.ok(start>=0&&worker.indexOf(prefix,start+1)<0,'Expected one HYPNOGRAFT service-worker SHA-256 pin for '+name+'.');
  const valueStart=start+prefix.length;
  const prior=worker.slice(valueStart,valueStart+64);
  assert.match(prior,/^[a-f0-9]{64}$/,'HYPNOGRAFT service-worker SHA-256 pin is malformed for '+name+'.');
  assert.equal(worker[valueStart+64],'"','HYPNOGRAFT service-worker SHA-256 pin has an unexpected length for '+name+'.');
  worker=worker.slice(0,valueStart)+hash+worker.slice(valueStart+64);
}
fs.writeFileSync(hypnoWorker,worker,'utf8');
assert.ok(hypnoHtml.includes(moduleSri),'HYPNOGRAFT module SRI did not refresh.');
assert.ok(worker.includes('"index.html": "'+indexHash+'"'),'HYPNOGRAFT index SHA-256 pin did not refresh.');
assert.ok(worker.includes('"os-integration.mjs": "'+moduleHash+'"'),'HYPNOGRAFT module SHA-256 pin did not refresh.');

let genericOriginsNormalized=0;
function normalizeRetiredUrls(value) {
 return String(value)
  .replace(/https?:\/\/(?:www\.)?stelioswinters\.com(?:\/curioid)?/gi,'https://stelioswinters.github.io')
  .replace(/https?:\/\/(?:www\.)?stelioswinters\.github\.io(?:\/curioid)?/gi,'https://stelioswinters.github.io');
}
const genericOriginProbe=normalizeRetiredUrls("https://www.stelioswinters.com/curioid/apps/duo/ https://stelioswinters.github.io/curioid/");
if(genericOriginProbe!=="https://stelioswinters.github.io/apps/duo/ https://stelioswinters.github.io/"){
 throw new Error('Retired absolute URL normalization failed: '+genericOriginProbe);
}
for(const file of files()){
 const before=fs.readFileSync(file,'utf8');
 const after=normalizeRetiredUrls(before);
 if(after!==before){genericOriginsNormalized++;fs.writeFileSync(file,after,'utf8');}
}
let retiredEmailsRemoved=0;
const retiredEmailPattern = new RegExp("[A-Z0-9._%+-]+@(?:www[.])?stelioswinters[.]com", "gi");
const quoteChars = String.fromCharCode(34, 39);
const retiredMailtoAnchorPattern = new RegExp("<a[^>]*href=[" + quoteChars + "]mailto:[^" + quoteChars + "]*@(www[.])?stelioswinters[.]com[^" + quoteChars + "]*[" + quoteChars + "][^>]*>[\\s\\S]*?</a\\s*>", "gi");
const retiredMailtoPattern = new RegExp("mailto:[^\\s>]*@(www[.])?stelioswinters[.]com", "gi");
for (const file of files()) {
  const before = fs.readFileSync(file, 'utf8');
  const removedAnchors = before.replace(retiredMailtoAnchorPattern, '');
  const emailCount = (removedAnchors.match(retiredEmailPattern) || []).length;
  const after = removedAnchors.replace(retiredMailtoPattern, '').replace(retiredEmailPattern, '');
  if (after !== before) {
    retiredEmailsRemoved += emailCount;
    fs.writeFileSync(file, after, 'utf8');
  }
}
const remaining=[];
for(const file of files()){
 const contents=fs.readFileSync(file,'utf8');
 const matches=[...contents.matchAll(retiredHosts)];
 if(matches.length)remaining.push({file:relative(file),count:matches.length,hosts:[...new Set(matches.map(value=>value[0]))],
  snippets:matches.slice(0,4).map(match=>contents.slice(Math.max(0,match.index-110),Math.min(contents.length,match.index+180)).replace(/\\s+/g,' '))});
}
if(remaining.length)throw new Error('Retired host references remain in deploy output: '+JSON.stringify(remaining));
const policy=JSON.parse(fs.readFileSync(path.join(dist,'static-security-policy.json'),'utf8'));
const digest=createHash('sha256').update(JSON.stringify({version:policy.version,source:policy.source,rules:policy.rules})).digest('hex');
assert.equal(policy.fingerprint,digest,'Final static-policy fingerprint does not match cleaned route rules.');
for(const file of files()){const contents=fs.readFileSync(file,'utf8');for(const m of contents.matchAll(/sandbox-preview-sanitizer-[A-Za-z0-9_-]{8}\.js/g))assert.ok(fs.existsSync(path.join(chunks,m[0])),'Broken sandbox sanitizer reference: '+m[0]+' in '+relative(file));}
console.log('Retired-origin cleanup passed: '+genericOriginsNormalized+' asset(s) had absolute retired URLs normalized; '+metaChanges+' CSP metadata tags updated; '+policiesPatched+' static-policy exports re-fingerprinted; Health Check and lazy-loader SRI refreshed; sandbox sanitizer/importers re-hashed; no retired custom-domain or GitHub Pages hostname remains in production output; removed '+retiredEmailsRemoved+' obsolete retired-domain email reference(s).');
