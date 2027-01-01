#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist=path.resolve(process.argv[2]||'website/v2/dist');
const htmlPath=path.join(dist,'apps/espen-pro/index.html');
const cssPath=path.join(dist,'espen-pro/espen-pro-startup.css');
if(!fs.existsSync(htmlPath)) throw new Error('Espen Pro HTML is missing: '+htmlPath);
const css='/* CURIOID Espen Pro critical Minimal View geometry v1 */\n'+
  'body.minimal-mode .main-grid{grid-template-columns:256px minmax(0,1fr);min-width:0}\n'+
  'body.minimal-mode #rightInspector,body.minimal-mode .advanced-only{display:none!important}\n'+
  '@media(max-width:760px){body.minimal-mode #rightInspector,body.minimal-mode .advanced-only{display:none!important}}\n';
fs.mkdirSync(path.dirname(cssPath),{recursive:true});
if(fs.existsSync(cssPath)){
  assert.equal(fs.readFileSync(cssPath,'utf8'),css,'Existing Espen critical CSS differs from the verified rule set.');
}else{
  fs.writeFileSync(cssPath,css,'utf8');
}
const sha256=createHash('sha256').update(css,'utf8').digest('hex');
const sri='sha384-'+createHash('sha384').update(css,'utf8').digest('base64');
const link='<link rel="stylesheet" data-curioid-critical-startup="v1" href="/espen-pro/espen-pro-startup.css?v='+sha256.slice(0,16)+'" integrity="'+sri+'" crossorigin="anonymous">';
let html=fs.readFileSync(htmlPath,'utf8');
assert.ok(/<body\b[^>]*class=["'][^"']*\bminimal-mode\b[^"']*["']/i.test(html),'Espen Pro must begin with Minimal View enabled.');
const existing=[...html.matchAll(/<link\b[^>]*data-curioid-critical-startup=["']v1["'][^>]*>/gi)];
if(existing.length>1) throw new Error('Duplicate Espen critical startup stylesheet links found.');
if(existing.length===1){
  assert.equal(existing[0][0],link,'Existing Espen critical stylesheet link is stale.');
}else{
  const csp=html.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i);
  if(!csp) throw new Error('Espen strict CSP meta tag is missing.');
  const firstStylesheet=html.search(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*>/i);
  if(firstStylesheet<0) throw new Error('Espen stylesheet list is missing.');
  html=html.slice(0,firstStylesheet)+link+html.slice(firstStylesheet);
  fs.writeFileSync(htmlPath,html,'utf8');
}
const finalHtml=fs.readFileSync(htmlPath,'utf8');
const finalLinks=[...finalHtml.matchAll(/<link\b[^>]*data-curioid-critical-startup=["']v1["'][^>]*>/gi)];
assert.equal(finalLinks.length,1,'Expected exactly one Espen critical stylesheet link.');
assert.equal(finalLinks[0][0],link,'Espen critical stylesheet link changed on read-back.');
const criticalLinkIndex=finalHtml.indexOf(link);
const followingStylesheets=[...finalHtml.matchAll(/<link\\b(?=[^>]*\\brel=["']stylesheet["'])[^>]*>/gi)]
  .filter(match=>!match[0].includes('data-curioid-critical-startup="v1"'));
assert.ok(followingStylesheets.length>0,'Espen external stylesheet list is missing.');
assert.ok(criticalLinkIndex>=0 && criticalLinkIndex<followingStylesheets[0].index,'Critical Espen stylesheet must load before all existing app stylesheets.');
assert.equal(fs.readFileSync(cssPath,'utf8'),css,'Critical Espen CSS changed on read-back.');
console.log('CURIOID_ESPEN_CRITICAL_STARTUP_V2: external render-blocking Minimal View CSS installed first in head; SHA-256='+sha256+'; SRI='+sri+'; no inline style or CSP relaxation added.');
