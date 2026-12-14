import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import postcss from 'postcss';

const projectRoot=process.cwd();
const repositoryRoot=path.resolve(projectRoot,'..');
const outputDirectory=path.resolve(projectRoot,'public/generated');
const [binder,category,sourceStyles,wordSource,pageScript]=await Promise.all([
 readFile(path.join(repositoryRoot,'runtime/projects/os/projects-os-aether.js'),'utf8'),
 readFile(path.join(repositoryRoot,'runtime/projects/categories/projects-category-operating-systems.js'),'utf8'),
 readFile(path.join(repositoryRoot,'runtime/projects/projects-styles.css'),'utf8'),
 readFile(path.join(repositoryRoot,'apps/audio/vocal-lexicon.js'),'utf8'),
 readFile(path.resolve(projectRoot,'src/scripts/aether-page.js'),'utf8'),
]);

const manifest=category.match(/'aether-os': Object\.freeze\(\{\s*file: 'runtime\/projects\/os\/projects-os-aether\.js',\s*hash: '([a-f0-9]{64})',\s*integrity: '([^']+)'\s*\}\)/);
assert.ok(manifest,'The original Aether SRI manifest entry is required.');
assert.equal(createHash('sha256').update(binder).digest('hex'),manifest[1],'Original Aether binder SHA-256 must match its source manifest.');
const binderIntegrity='sha384-'+createHash('sha384').update(binder).digest('base64');
assert.equal(binderIntegrity,manifest[2],'Original Aether binder SHA-384 must match its source manifest.');

const marker='function aetherMarkup(){return ';
const markerIndex=category.indexOf(marker);
assert.ok(markerIndex>=0,'Original Aether markup function is required.');
const templateStart=category.indexOf(String.fromCharCode(96),markerIndex+marker.length);
const templateEnd=category.indexOf(String.fromCharCode(96)+';',templateStart+1);
assert.ok(templateStart>=0&&templateEnd>templateStart,'Original Aether markup template could not be isolated.');
const markup=category.slice(templateStart+1,templateEnd);
assert.ok(markup.includes('<section class="aether-os"'),'Aether root markup is missing.');
assert.ok(markup.includes('data-a-node-form')&&markup.includes('data-a-files')&&markup.includes('data-a-export-with-attachments'),'Aether note, attachment and transfer controls must remain.');

const root=postcss.parse(sourceStyles);
const allKeyframes=[];
root.walkAtRules(/keyframes$/i,rule=>allKeyframes.push(rule.clone()));
function filteredClone(node){
 if(node.type==='rule'){
  const selectors=node.selectors.filter(selector=>selector.includes('.aether')||[':root','html','body'].includes(selector.trim()));
  if(!selectors.length)return null;
  const clone=node.clone();
  clone.selector=selectors.join(', ');
  return clone;
 }
 if(node.type!=='atrule'||!node.nodes)return null;
 const children=node.nodes.map(filteredClone).filter(Boolean);
 if(!children.length)return null;
 const clone=node.clone();
 clone.removeAll();
 for(const child of children)clone.append(child);
 return clone;
}
const extracted=postcss.root();
for(const node of root.nodes){
 if(node.type==='atrule'&&/keyframes$/i.test(node.name)){extracted.append(node.clone());continue;}
 const clone=filteredClone(node);
 if(clone)extracted.append(clone);
}
const extractedCss=extracted.toString();
let ruleCount=0;
extracted.walkRules(rule=>{if(rule.selector.includes('.aether'))ruleCount++;});
assert.ok(ruleCount>=240,'Too few Aether style rules were extracted: '+ruleCount);
assert.ok(Buffer.byteLength(extractedCss)<240000,'Aether CSS exceeded its 240 KB budget.');

const wordIntegrity='sha384-'+createHash('sha384').update(wordSource).digest('base64');
const pageCode=pageScript.replaceAll('__AETHER_BINDER_SRI__',binderIntegrity).replaceAll('__AETHER_WORD_SRI__',wordIntegrity);
assert.ok(!pageCode.includes('__AETHER_'),'Aether runtime integrity placeholders were not resolved.');
const emDash=String.fromCharCode(8212);
assert.ok(!binder.includes(emDash)&&!markup.includes(emDash)&&!extractedCss.includes(emDash)&&!pageCode.includes(emDash),'Aether assets must not contain em dashes.');

await mkdir(outputDirectory,{recursive:true});
const outputs={
 'aether-binder.js':binder,
 'aether-markup.js':'window.CurioidAetherMarkup = '+JSON.stringify(markup)+';\n',
 'aether-page.js':pageCode,
 'aether.css':extractedCss
};
for(const [filename,contents] of Object.entries(outputs)){
 const target=path.join(outputDirectory,filename);
 await writeFile(target,contents,'utf8');
 const file=await stat(target);
 assert.equal(file.size,Buffer.byteLength(contents),'Aether output size mismatch: '+filename);
}
console.log('Aether 2.1 assets prepared:',ruleCount,'scoped CSS rules;',Buffer.byteLength(extractedCss),'CSS bytes; original binder SRI verified.');
