#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dist=path.resolve(process.argv[2]||'website/v2/dist');
const manifestPath=path.join(dist,'app-thumbnails/manifest.json');
const htmlPath=path.join(dist,'index.html');
if(!fs.existsSync(manifestPath)) throw new Error('Canonical catalogue manifest is missing: '+manifestPath);
if(!fs.existsSync(htmlPath)) throw new Error('Built CURIOID homepage is missing: '+htmlPath);

const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
if(!Array.isArray(manifest)||manifest.length===0) throw new Error('Canonical catalogue manifest must be a non-empty array.');
const ids=manifest.map(item=>typeof item?.id==='string'?item.id.trim():'');
if(ids.some(id=>!id)) throw new Error('Canonical catalogue manifest contains an empty or invalid app ID.');
const uniqueIds=new Set(ids);
if(uniqueIds.size!==ids.length) throw new Error('Canonical catalogue manifest contains duplicate app IDs: '+(ids.length-uniqueIds.size));
const count=uniqueIds.size;

const original=fs.readFileSync(htmlPath,'utf8');
let html=original;
const nodes=[...html.matchAll(/<strong\b[^>]*\bdata-control-app-count\b[^>]*>[\s\S]*?<\/strong>/gi)];
assert.equal(nodes.length,1,'Expected exactly one Control Panel overview experience-count node.');
const oldNode=nodes[0][0];
const openTag=oldNode.match(/^<strong\b[^>]*>/i)?.[0];
assert.ok(openTag,'Control Panel experience-count opening tag is missing.');
let newOpenTag=openTag
  .replace(/\sdata-catalogue-count=(["'])[^"']*\1/i,'')
  .replace(/\sdata-catalogue-count-source=(["'])[^"']*\1/i,'');
newOpenTag=newOpenTag.replace(/>$/,' data-catalogue-count="'+count+'" data-catalogue-count-source="build-manifest">');
const newNode=newOpenTag+String(count)+'</strong>';
html=html.replace(oldNode,newNode);
if(html!==original) fs.writeFileSync(htmlPath,html,'utf8');

const result=fs.readFileSync(htmlPath,'utf8');
const finalNodes=[...result.matchAll(/<strong\b[^>]*\bdata-control-app-count\b[^>]*>[\s\S]*?<\/strong>/gi)];
assert.equal(finalNodes.length,1,'Control Panel overview count node was duplicated or removed.');
assert.ok(new RegExp('data-catalogue-count="'+count+'"').test(finalNodes[0][0]),'Control Panel count attribute is not synchronized to the manifest.');
assert.ok(finalNodes[0][0].endsWith('>'+count+'</strong>'),'Control Panel visible count is not synchronized to the manifest.');
console.log('CURIOID_CONTROL_PANEL_CATALOGUE_COUNT_V2: '+count+' unique experiences embedded from '+ids.length+' validated manifest entries; no runtime network fetch required.');
