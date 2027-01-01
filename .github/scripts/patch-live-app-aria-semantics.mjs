#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist=path.resolve(process.argv[2]||'website/v2/dist');
const roleGroupClasses=[
  'espen-project-controls',
  'glitchyard-page-assurance',
  'd98-shortcuts',
  'd98-room-shortcuts',
  'sprite-actions',
  'borrowed-touch-pad',
  'foundry-desktop-icons',
  'foundry-discovery-list',
  'foundry-pantry-list',
  'moth-stats',
  'ritual-game',
  'dark-looper-shell',
  'museum-grid',
  'dream-navigation',
  'dream-hotspots',
  'face-svg-host',
  'gravity-actions',
  'impossible-actions',
  'pendulum-actions'
];
const roleGroupIds=['padsGrid'];
const found=new Map([...roleGroupClasses.map(name=>['.'+name,0]),...roleGroupIds.map(name=>['#'+name,0])]);
let changedFiles=0;
let changedRoles=0;
let retiredInvalidNavRoles=0;
let changedScripts=0;

function walk(directory){
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
    const full=path.join(directory,entry.name);
    if(entry.isDirectory()) walk(full);
    else if(entry.isFile() && /\.html?$/i.test(entry.name)) patchHtml(full);
  }
}
function patchHtml(file){
  const original=fs.readFileSync(file,'utf8');
  let html=original;
  html=html.replace(/<(div|nav)\b[^>]*>/gi,tag=>{
    const tagName=tag.match(/^<([a-z0-9]+)/i)?.[1]?.toLowerCase();
    const classValue=tag.match(/\bclass\s*=\s*(["'])(.*?)\1/i)?.[2]||'';
    const classes=new Set(classValue.split(/\s+/).filter(Boolean));
    const id=tag.match(/\bid\s*=\s*(["'])(.*?)\1/i)?.[2]||'';
    const ariaLabel=tag.match(/\baria-label\s*=\s*(["'])(.*?)\1/i);
    const roleMatch=tag.match(/\brole\s*=\s*(["'])(.*?)\1/i);
    const matchingClass=roleGroupClasses.find(name=>classes.has(name));
    const matchingId=roleGroupIds.find(name=>id===name);
    if(tagName==='div' && (matchingClass||matchingId)){
      const selector=matchingClass?'.'+matchingClass:'#'+matchingId;
      found.set(selector,(found.get(selector)||0)+1);
      assert.ok(ariaLabel,selector+' is missing its expected aria-label in '+path.relative(dist,file));
      if(!roleMatch){
        changedRoles+=1;
        return tag.replace(/>$/,' role="group">');
      }
      assert.equal(roleMatch[2].toLowerCase(),'group',selector+' has an unexpected role="'+roleMatch[2]+'" in '+path.relative(dist,file));
      return tag;
    }
    if(tagName==='nav' && classes.has('d98-inbox-list')){
      found.set('.d98-inbox-list',(found.get('.d98-inbox-list')||0)+1);
      assert.ok(ariaLabel,'.d98-inbox-list must retain its accessible label.');
      if(roleMatch?.[2].toLowerCase()==='list'){
        retiredInvalidNavRoles+=1;
        return tag.replace(/\s+role\s*=\s*(["'])list\1/i,'');
      }
      assert.ok(!roleMatch || roleMatch[2].toLowerCase()==='navigation',
        '.d98-inbox-list has an unexpected explicit role in '+path.relative(dist,file));
    }
    return tag;
  });
  if(html!==original){
    fs.writeFileSync(file,html,'utf8');
    changedFiles+=1;
  }
}
walk(dist);

// UMBRA's root shell is created by its local runtime template rather than
// appearing in the static route HTML. Apply the same semantic role there.
const umbraRuntimePath=path.join(dist,'generated/umbra-runtime.js');
assert.ok(fs.existsSync(umbraRuntimePath),'Generated UMBRA runtime is missing.');
const umbraRuntimeOriginal=fs.readFileSync(umbraRuntimePath,'utf8');
const umbraMarkup='<div class="umbra-os" data-umbra tabindex="0" aria-label="Umbra creative operating system">';
const umbraRoleMarkup='<div class="umbra-os" role="group" data-umbra tabindex="0" aria-label="Umbra creative operating system">';
const umbraOccurrences=umbraRuntimeOriginal.split(umbraMarkup).length-1;
assert.equal(umbraOccurrences,1,'Expected exactly one UMBRA root template to receive a semantic group role.');
const umbraRuntimeUpdated=umbraRuntimeOriginal.replace(umbraMarkup,umbraRoleMarkup);
if(umbraRuntimeUpdated!==umbraRuntimeOriginal){
  fs.writeFileSync(umbraRuntimePath,umbraRuntimeUpdated,'utf8');
  changedScripts+=1;
}
assert.ok(fs.readFileSync(umbraRuntimePath,'utf8').includes(umbraRoleMarkup),
  'Generated UMBRA root shell is missing its role=group semantic label.');

const umbraPageModulePath=path.join(dist,'generated/umbra-page.js');
assert.ok(fs.existsSync(umbraPageModulePath),'Generated UMBRA page module is missing.');
const updatedUmbraRuntimeSri='sha384-'+createHash('sha384').update(fs.readFileSync(umbraRuntimePath)).digest('base64');
const umbraPageModuleOriginal=fs.readFileSync(umbraPageModulePath,'utf8');
const integrityPattern=/(var|const)\\s+UMBRA_RUNTIME_INTEGRITY\\s*=\\s*(["'])sha384-[A-Za-z0-9+/]+={0,2}\\2/;
const integrityMatch=umbraPageModuleOriginal.match(integrityPattern);
assert.ok(integrityMatch,'Generated UMBRA page module has no single embedded UMBRA_RUNTIME_INTEGRITY pin.');
const umbraPageModuleUpdated=umbraPageModuleOriginal.replace(
  integrityPattern,
  '$1 UMBRA_RUNTIME_INTEGRITY = '+JSON.stringify(updatedUmbraRuntimeSri)
);
if(umbraPageModuleUpdated!==umbraPageModuleOriginal){
  fs.writeFileSync(umbraPageModulePath,umbraPageModuleUpdated,'utf8');
  changedScripts+=1;
}
const umbraPageModuleReadback=fs.readFileSync(umbraPageModulePath,'utf8');
const finalIntegrityMatch=umbraPageModuleReadback.match(/(?:var|const)\\s+UMBRA_RUNTIME_INTEGRITY\\s*=\\s*["'](sha384-[A-Za-z0-9+/]+={0,2})["']/);
assert.equal(finalIntegrityMatch?.[1],updatedUmbraRuntimeSri,
  'UMBRA page-module SRI does not match the final runtime bytes.');
console.log('CURIOID_UMBRA_RUNTIME_SRI_V1: refreshed the embedded runtime hash '+updatedUmbraRuntimeSri+' and verified it against the generated bytes.');

const umbraPageModulePath=path.join(dist,'generated/umbra-page.js');
assert.ok(fs.existsSync(umbraPageModulePath),'Generated UMBRA page module is missing.');
const updatedUmbraRuntimeSri='sha384-'+createHash('sha384').update(fs.readFileSync(umbraRuntimePath)).digest('base64');
const umbraPageModuleOriginal=fs.readFileSync(umbraPageModulePath,'utf8');
const integrityPattern=/((?:var|const)\s+UMBRA_RUNTIME_INTEGRITY\s*=\s*["'])sha384-[A-Za-z0-9+/]+={0,2}(["'])/g;
const integrityMatches=[...umbraPageModuleOriginal.matchAll(integrityPattern)];
assert.equal(integrityMatches.length,1,'Expected exactly one embedded UMBRA runtime integrity pin in generated page module.');
const umbraPageModuleUpdated=umbraPageModuleOriginal.replace(integrityPattern,'$1'+updatedUmbraRuntimeSri+'$2');
if(umbraPageModuleUpdated!==umbraPageModuleOriginal){
  fs.writeFileSync(umbraPageModulePath,umbraPageModuleUpdated,'utf8');
  changedScripts+=1;
}
const umbraPageModuleReadback=fs.readFileSync(umbraPageModulePath,'utf8');
assert.ok(umbraPageModuleReadback.includes('UMBRA_RUNTIME_INTEGRITY = "'+updatedUmbraRuntimeSri+'"'),
  'UMBRA page module integrity pin does not match the modified runtime bytes.');
console.log('CURIOID_UMBRA_RUNTIME_SRI_V1: refreshed the embedded runtime SRI to '+updatedUmbraRuntimeSri+'.');

for(const [selector,count] of found){
  assert.ok(count>0,'Expected to find '+selector+' in the generated app HTML.');
}
const result={
  labelledGroups:roleGroupClasses.length+roleGroupIds.length+1,
  genericContainersAssignedGroup:changedRoles,
  invalidNavListRolesRemoved:retiredInvalidNavRoles,
  htmlFilesUpdated:changedFiles,
  runtimeScriptsUpdated:changedScripts,
  verifiedTargets:Object.fromEntries(found)
};
console.log('CURIOID_ARIA_GROUP_SEMANTICS_V1: '+JSON.stringify(result));
