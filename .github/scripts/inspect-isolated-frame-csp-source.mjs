#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root=path.resolve(process.argv[2]||'website');
const roots=[path.join(root,'v2','src'),path.join(root,'v2','public'),path.join(root,'apps')];
const allowed=/\.(?:html?|astro|js|mjs|cjs|ts|tsx|jsx|json|css)$/i;
const needles=[
  /URL\s*\.\s*createObjectURL\s*\(/ig,
  /createObjectURL\s*\(/ig,
  /srcdoc\s*=/ig,
  /text\/html/ig,
  /sandbox-preview/ig,
  /data-sandbox-preview/ig,
  /dead[-_ ]interface/ig,
  /DEAD INTERFACE/ig,
  /sandbox-status/ig,
  /<script\b/ig
];
const files=new Set();
function collect(target){
  if(!fs.existsSync(target))return;
  const stat=fs.statSync(target);
  if(stat.isFile()){
    if(allowed.test(target)&&stat.size<=4_000_000)files.add(target);
    return;
  }
  for(const entry of fs.readdirSync(target,{withFileTypes:true})){
    if(['node_modules','.astro','dist','coverage','.git'].includes(entry.name))continue;
    const child=path.join(target,entry.name);
    if(entry.isDirectory())collect(child);
    else if(entry.isFile()&&allowed.test(entry.name)&&fs.statSync(child).size<=4_000_000)files.add(child);
  }
}
for(const target of roots)collect(target);
if(!files.size)throw new Error('No extracted app source files found beneath '+root);
const matched=[];
for(const file of files){
  const source=fs.readFileSync(file,'utf8');
  const hits=[];
  for(const pattern of needles){
    pattern.lastIndex=0;
    let match;
    while((match=pattern.exec(source))&&hits.length<80){
      hits.push({needle:match[0],index:match.index});
      if(!match[0].length)pattern.lastIndex++;
    }
  }
  if(!hits.length)continue;
  const important=hits.filter(hit=>/createObjectURL|srcdoc|text\/html|sandbox-preview|data-sandbox-preview|dead[-_ ]interface/i.test(hit.needle));
  if(!important.length)continue;
  matched.push({file,source,hits:important});
}
matched.sort((a,b)=>a.file.localeCompare(b.file));
console.log('ISOLATED FRAME CSP SOURCE INVENTORY: '+matched.length+' source file(s) with Blob/srcdoc/Sandbox/Dead Interface markers out of '+files.size+' inspected.');
let excerpts=0;
for(const item of matched.slice(0,30)){
  console.log('\n=== FILE '+path.relative(root,item.file)+' ('+item.source.length+' chars) ===');
  const unique=[];
  for(const hit of item.hits.sort((a,b)=>a.index-b.index)){
    if(unique.some(value=>Math.abs(value.index-hit.index)<700))continue;
    unique.push(hit);
  }
  for(const hit of unique.slice(0,5)){
    const start=Math.max(0,hit.index-450),end=Math.min(item.source.length,hit.index+1050);
    console.log('\n--- '+hit.needle+' @ '+hit.index+' ---');
    console.log(item.source.slice(start,end).replace(/\r/g,'').replace(/\n{3,}/g,'\n\n'));
    excerpts++;
    if(excerpts>=55)break;
  }
  if(excerpts>=55)break;
}

const namedPreviewSources=[...files].filter(file=>
  /^(?:sandbox-preview-runtime\\.mjs|sandbox-preview-frame\\.ts)$/i.test(path.basename(file))
).sort((a,b)=>a.localeCompare(b));
if(namedPreviewSources.length!==2){
  throw new Error('Expected both extracted Sandbox preview source modules; found '+namedPreviewSources.length+'.');
}
for(const file of namedPreviewSources){
  console.log('\\n=== EXACT SANDBOX PREVIEW MODULE '+path.relative(root,file)+' ===');
  console.log(fs.readFileSync(file,'utf8'));
  console.log('=== END SANDBOX PREVIEW MODULE ===');
}

console.log('\nIsolated frame source inspection complete: '+excerpts+' bounded source windows printed. No source was modified.');
