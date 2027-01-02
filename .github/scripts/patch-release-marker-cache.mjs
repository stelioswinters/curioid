#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist=path.resolve(process.argv[2]||'website/v2/dist');
const headersPath=path.join(dist,'_headers');
if(!fs.existsSync(headersPath)||!fs.statSync(headersPath).isFile()){
  throw new Error('Final Pages _headers file is missing: '+headersPath);
}

const markerPaths=[
  '/curioid-release.json',
  '/.well-known/curioid-release.json',
];
const source=fs.readFileSync(headersPath,'utf8');
const lines=source.replace(/\r/g,'').split('\n');
const blocks=[];
let current=[];
for(const line of lines){
  const startsSelector=line.length>0&&!/^\s/.test(line)&&!/^\s*#/.test(line);
  if(startsSelector){
    if(current.length)blocks.push(current);
    current=[line];
  }else if(current.length){
    current.push(line);
  }else if(line.trim()){
    blocks.push([line]);
  }
}
if(current.length)blocks.push(current);

const normalized=[];
const seen=new Set();
for(const block of blocks){
  const selector=(block[0]||'').trim();
  if(!markerPaths.includes(selector)){
    normalized.push(block);
    continue;
  }
  if(seen.has(selector))continue;
  seen.add(selector);
  const preserved=block.slice(1).filter(line=>!/^\s*Cache-Control\s*:/i.test(line));
  normalized.push([selector,...preserved,'  Cache-Control: no-store']);
}
for(const markerPath of markerPaths){
  if(!seen.has(markerPath))normalized.push([markerPath,'  Cache-Control: no-store']);
}
const output=normalized.map(block=>block.join('\n')).join('\n\n').replace(/\n+$/,'')+'\n';
fs.writeFileSync(headersPath,output,'utf8');

const readBack=fs.readFileSync(headersPath,'utf8');
for(const markerPath of markerPaths){
  const escaped=markerPath.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const matches=[...readBack.matchAll(new RegExp('^'+escaped+'\\s*$([\\s\\S]*?)(?=^\\S|\\Z)','gm'))];
  if(matches.length!==1||!/^\s+Cache-Control:\s*no-store\s*$/im.test(matches[0][1]||'')){
    throw new Error('Release marker cache policy did not verify as exactly one no-store block: '+markerPath);
  }
  if(/^\s+Cache-Control:\s*(?!no-store\s*$).+$/im.test(matches[0][1]||'')){
    throw new Error('A release marker path still contains a cacheable Cache-Control value: '+markerPath);
  }
}
console.log('Verified Cache-Control: no-store for both public release markers; duplicate blocks removed.');
