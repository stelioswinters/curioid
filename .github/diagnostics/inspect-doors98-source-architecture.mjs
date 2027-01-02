#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root=path.resolve(process.argv[2]||process.cwd());
const INSPECTOR_SCHEMA_VERSION = 7;
const siteRoot=fs.existsSync(path.join(root,'v2','src'))?path.join(root,'v2'):root;
const target=path.join(siteRoot,'src','pages','apps','doors98','index.astro');
if(!fs.existsSync(target))throw new Error('Doors98 index source not found: '+target);
const source=fs.readFileSync(target,'utf8');
const candidateRoot=path.join(siteRoot,'src');
const candidates=[];
function walk(dir){
 if(!fs.existsSync(dir))return;
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  if(['node_modules','.astro','dist','coverage'].includes(entry.name))continue;
  const full=path.join(dir,entry.name);
  if(entry.isDirectory())walk(full);
  else if(/\.(?:astro|html|js|mjs|ts|tsx)$/i.test(entry.name)&&fs.statSync(full).size<=2_000_000)candidates.push(full);
 }
}
walk(candidateRoot);

function matchingSectionEnd(text,start){
 const token=/<\/?section\b[^>]*>/gi;
 token.lastIndex=start;
 let depth=0,match;
 while((match=token.exec(text))){
  if(/^<\/section/i.test(match[0]))depth--;
  else if(!/\/\s*>$/.test(match[0]))depth++;
  if(depth===0)return token.lastIndex;
 }
 return -1;
}
function countElements(fragment){
 const tags=fragment.match(/<[a-z][\w:-]*(?:\s|\/?>)/gi)||[];
 const counts={};
 for(const tag of tags){
  const name=tag.slice(1).match(/^[\w:-]+/)[0].toLowerCase();
  counts[name]=(counts[name]||0)+1;
 }
 return {total:tags.length,byTag:Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,8)};
}
function sectionsWithNativeView(){
 const values=[];
 const tagPattern=/<section\b[^>]*>/gi;
 let match;
 while((match=tagPattern.exec(source))){
  const attrMatch=match[0].match(/\bdata-native-program-view\s*=\s*(["'])([^"']+)\1/i);
  if(!attrMatch)continue;
  const end=matchingSectionEnd(source,match.index);
  if(end<0)continue;
  const html=source.slice(match.index,end);
  values.push({value:attrMatch[2],chars:html.length,...countElements(html)});
 }
 return values.sort((a,b)=>b.total-a.total);
}
function containerInventory(marker){
 const index=source.indexOf(marker);
 if(index<0)return null;
 const start=source.lastIndexOf('<section',index);
 if(start<0)return {marker,found:true,sourceIndex:index,containerStartMissing:true};
 const end=matchingSectionEnd(source,start);
 if(end<0)return {marker,found:true,sourceIndex:index,containerEndMissing:true};
 const html=source.slice(start,end);
 return {marker,sourceIndex:index,chars:html.length,...countElements(html),openingTag:html.slice(0,500)};
}
const views=sectionsWithNativeView();
const modulePatterns=[
 'data-native-program-view','d98-native-program-panel','data-doors98-native-panel',
 'd98-start-menu','data-doors98-start-menu','nativeProgramPanel',
 'querySelectorAll','insertAdjacentHTML','innerHTML','replaceChildren',
 'createDoors98DeferredBatch',"createElement('template')"
];
const moduleHits=[];
for(const file of candidates){
 const text=fs.readFileSync(file,'utf8');
 const lines=text.split('\n');
 const matches=[];
 for(let i=0;i<lines.length;i++){
  if(modulePatterns.some(pattern=>lines[i].includes(pattern))){
   matches.push({line:i+1,text:lines[i].trim().slice(0,360)});
  }
 }
 if(matches.length && /doors98/i.test(path.relative(siteRoot,file))){
  moduleHits.push({
   file:path.relative(siteRoot,file),
   chars:text.length,
   matches:matches.slice(0,100)
  });
 }
}
const snippets=[];
const markerList=[
 'data-doors98-native-panel',
 'data-doors98-start-menu',
 'data-native-program-view',
 'function openNativeProgram',
 'function closeNativeProgram',
 'nativeProgramPanel',
 'createDoors98DeferredBatch',
 'data-selection-scope'
];
for(const marker of markerList){
 let cursor=0,count=0;
 while((cursor=source.indexOf(marker,cursor))>=0&&count<4){
  const start=Math.max(0,cursor-520),end=Math.min(source.length,cursor+1300);
  snippets.push({marker,index:cursor,excerpt:source.slice(start,end).replace(/\r/g,'')});
  cursor+=marker.length;count++;
 }
}
const runtimeFile=candidates.find(file=>path.relative(siteRoot,file)==='src/experiences/doors98.ts');
if(!runtimeFile)throw new Error('Doors98 runtime module was not extracted from CURIOID.zip.');
const runtimeText=fs.readFileSync(runtimeFile,'utf8');
const runtimeLines=runtimeText.split('\n');
const runtimeRanges=[
 {name:'boot-and-static-view-cache',start:350,end:560},
 {name:'initial-view-bindings-and-native-controls',start:1320,end:1645},
 {name:'native-panel-open-close-and-program-selection',start:3300,end:3510},
 {name:'program-launch-delegation-and-cleanup',start:3540,end:3700},
 {name:'start-menu-click-and-keyboard-routing',start:3700,end:3895},
 {name:'runtime-module-tail',start:Math.max(1,runtimeLines.length-180),end:runtimeLines.length}
];
const runtimeLifecycle=runtimeRanges.map(range=>({
 name:range.name,start:range.start,end:Math.min(range.end,runtimeLines.length),
 lines:runtimeLines.slice(range.start-1,Math.min(range.end,runtimeLines.length)).map((text,index)=>({
  line:range.start+index,text
 }))
}));
const startMenuPattern=/startMenu|startButton|programItems|programSearch|programGroup|programRoom|programCount|programEmpty|d98-program-catalogue|program directory|program-directory/i;
const runtimeStartMenuFlow=[];
const includedRuntimeLines=new Set();
for(let index=0;index<runtimeLines.length;index++){
 if(!startMenuPattern.test(runtimeLines[index]))continue;
 for(let line=Math.max(0,index-4);line<=Math.min(runtimeLines.length-1,index+5);line++)includedRuntimeLines.add(line);
}
for(const line of [...includedRuntimeLines].sort((a,b)=>a-b)){
 runtimeStartMenuFlow.push({line:line+1,text:runtimeLines[line]});
}
const canvasPattern=/canvas|getContext|OffscreenCanvas|devicePixelRatio|ResizeObserver|requestAnimationFrame|cancelAnimationFrame|transferControlToOffscreen/i;
const canvasLifecycleCandidates=[];
for(const file of candidates){
 const fileText=fs.readFileSync(file,'utf8');
 const fileLines=fileText.split('\n');
 const relevant=[];
 const counts={
  canvasTags:(fileText.match(/<canvas\b/gi)||[]).length,
  getContext:(fileText.match(/\.getContext\s*\(/g)||[]).length,
  widthWrites:(fileText.match(/\.width\s*=/g)||[]).length,
  heightWrites:(fileText.match(/\.height\s*=/g)||[]).length,
  devicePixelRatio:(fileText.match(/devicePixelRatio/g)||[]).length,
  resizeObserver:(fileText.match(/ResizeObserver/g)||[]).length,
  requestAnimationFrame:(fileText.match(/requestAnimationFrame/g)||[]).length,
  cancelAnimationFrame:(fileText.match(/cancelAnimationFrame/g)||[]).length,
  offscreenCanvas:(fileText.match(/OffscreenCanvas|transferControlToOffscreen/g)||[]).length,
  contextLoss:(fileText.match(/contextlost|contextrestored|webglcontextlost|webglcontextrestored/g)||[]).length
 };
 for(let i=0;i<fileLines.length;i++){
  if(canvasPattern.test(fileLines[i])){
   relevant.push({line:i+1,text:fileLines[i].trim().slice(0,420)});
  }
 }
 const total=Object.values(counts).reduce((sum,value)=>sum+value,0);
 const priorityFile=/\bumbra\b|\bkineta\b|contact.?sheet|espen.?pro/i.test(path.relative(siteRoot,file));
 if(total>0&&(priorityFile||counts.getContext>0)){
  canvasLifecycleCandidates.push({
   file:path.relative(siteRoot,file),
   chars:fileText.length,
   counts,
   keyLines:relevant.slice(0,100)
  });
 }
}
canvasLifecycleCandidates.sort((a,b)=>{
 const priority=file=>/\bumbra\b/i.test(file)?0:/\bkineta\b/i.test(file)?1:/contact.?sheet/i.test(file)?2:/espen.?pro/i.test(file)?3:4;
 return priority(a.file)-priority(b.file)||b.counts.getContext-a.counts.getContext||a.file.localeCompare(b.file);
});
const canvasSourceWindows=[];
for(const {target,start,end} of [
 {target:'src/experiences/contact-sheet.ts',start:1,end:220},
 {target:'src/pages/apps/contact-sheet/index.astro',start:1,end:130},
 {target:'src/pages/apps/espen-pro/index.astro',start:85,end:160}
]){
 const file=candidates.find(candidate=>path.relative(siteRoot,candidate)===target);
 if(!file)continue;
 const lines=fs.readFileSync(file,'utf8').split('\n');
 canvasSourceWindows.push({
  file:target,
  start,
  end:Math.min(end,lines.length),
  lines:lines.slice(start-1,Math.min(end,lines.length)).map((text,index)=>({line:start+index,text}))
 });
}
const report={
 inspectorSchemaVersion:INSPECTOR_SCHEMA_VERSION,
 source:path.relative(root,target),
 fileBytes:fs.statSync(target).size,
 sourceChars:source.length,
 panel:containerInventory('data-doors98-native-panel'),
 startMenu:containerInventory('data-doors98-start-menu'),
 nativeViews:views,
 nativeViewCount:views.length,
 nativeViewElementTotals:views.reduce((sum,item)=>sum+item.total,0),
 topNativeViews:views.slice(0,25),
 nativeAndMenuLines:moduleHits.sort((a,b)=>a.file.localeCompare(b.file)),
 sourceSnippets:snippets,
 runtimeLifecycle,
 runtimeStartMenuFlow,
 canvasLifecycleCandidates,
 canvasSourceWindows
};
console.log(JSON.stringify(report,null,2));
