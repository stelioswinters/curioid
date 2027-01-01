#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dist=path.resolve(process.argv[2]||'website/v2/dist');
const target=path.join(dist,'apps/espen-pro/index.html');
if(!fs.existsSync(target)) throw new Error('Espen Pro HTML is missing: '+target);
let html=fs.readFileSync(target,'utf8');
const criticalRules='body.minimal-mode .main-grid{grid-template-columns:256px minmax(0,1fr)!important}body.minimal-mode #rightInspector,body.minimal-mode .advanced-only{display:none!important}';
const styleTag='<style data-curioid-critical-startup="v1">'+criticalRules+'</style>';
const existing=[...html.matchAll(/<style\b[^>]*data-curioid-critical-startup=["']v1["'][^>]*>([\s\S]*?)<\/style\s*>/gi)];
if(existing.length>1) throw new Error('Duplicate Espen critical startup style blocks found.');
if(existing.length===1){
  if(existing[0][1]!==criticalRules) throw new Error('Existing Espen critical startup CSS differs from the verified rule set.');
}else{
  const cspIndex=html.search(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i);
  if(cspIndex<0) throw new Error('Espen CSP meta tag is missing.');
  const cspEnd=html.indexOf('>',cspIndex)+1;
  if(cspEnd<=0) throw new Error('Could not locate the end of Espen CSP meta tag.');
  html=html.slice(0,cspEnd)+styleTag+html.slice(cspEnd);
  fs.writeFileSync(target,html,'utf8');
}
const result=fs.readFileSync(target,'utf8');
const final=[...result.matchAll(/<style\b[^>]*data-curioid-critical-startup=["']v1["'][^>]*>([\s\S]*?)<\/style\s*>/gi)];
assert.equal(final.length,1,'Expected exactly one Espen critical startup style block.');
assert.equal(final[0][1],criticalRules,'Espen critical startup CSS changed on read-back.');
assert.ok(result.indexOf(final[0][0])<result.indexOf('<link rel="stylesheet" href="/espen-pro/espen-pro.css"'),'Critical startup CSS must precede the external Espen stylesheet.');
const cspMatch=result.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i);
assert.ok(cspMatch,'Strict CSP meta tag is preserved.');
console.log('CURIOID_ESPEN_CRITICAL_STARTUP_V1: Minimal View layout is reserved in the head before external CSS; strict CSP sealing will hash this exact style block.');
