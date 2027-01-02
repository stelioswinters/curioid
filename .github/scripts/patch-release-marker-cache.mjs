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

const parseBlocks=text=>{
  const blocks=[];
  let current=[];
  for(const line of text.replace(/\r/g,'').split('\n')){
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
  return blocks;
};

const blocks=parseBlocks(fs.readFileSync(headersPath,'utf8'));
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

const verifiedBlocks=parseBlocks(fs.readFileSync(headersPath,'utf8'));
for(const markerPath of markerPaths){
  const matches=verifiedBlocks.filter(block=>(block[0]||'').trim()===markerPath);
  if(matches.length!==1){
    throw new Error('Release marker cache policy did not verify as exactly one path block: '+markerPath);
  }
  const cacheLines=matches[0].slice(1).filter(line=>/^\s*Cache-Control\s*:/i.test(line));
  if(cacheLines.length!==1||!/^\s*Cache-Control\s*:\s*no-store\s*$/i.test(cacheLines[0])){
    throw new Error('Release marker path does not have one exact no-store cache directive: '+markerPath);
  }
}
console.log('Verified Cache-Control: no-store for both public release markers; duplicate blocks removed.');
