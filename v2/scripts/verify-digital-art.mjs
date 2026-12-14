import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'..');
const repositoryRoot=resolve(root,'..');
const sourceBundle=await readFile(resolve(repositoryRoot,'runtime/projects/categories/projects-category-digital-art.js'));
const sourceStyles=await readFile(resolve(repositoryRoot,'runtime/projects/projects-styles.css'));
const packaged=await readFile(resolve(root,'public/games/digital-art/legacy-category.js'));
const css=await readFile(resolve(root,'public/games/digital-art/digital-art.css'),'utf8');
const runtime=await readFile(resolve(root,'public/games/digital-art/digital-art-runtime.js'),'utf8');
const shell=await readFile(resolve(root,'public/games/digital-art/index.html'),'utf8');
const start=await readFile(resolve(root,'public/games/digital-art/digital-art-start.js'),'utf8');
const category=JSON.parse(await readFile(resolve(root,'src/data/experiences/digital-art.json'),'utf8'));
const packageJson=JSON.parse(await readFile(resolve(root,'package.json'),'utf8'));
function gitBlob(bytes){return createHash('sha1').update(Buffer.from('blob '+bytes.length+'\\\\0')).update(bytes).digest('hex');}
assert.equal(gitBlob(sourceBundle),'a14438e159794ff2367970772a1d1564ce5e1b80','Protected Digital Art source bundle changed.');
assert.equal(gitBlob(sourceStyles),'49f15c387387512daa8e7a513b9944704a2cd30c','Shared Digital Art source stylesheet changed.');
assert.ok(sourceBundle.equals(packaged),'Original Digital Art source package differs from the protected source.');
const ids=['chromatic-fossils','organic-errors','faultline-portrait','motion-residue','negative-space'];
for(const id of ids) {
 const entry=category.find(item=>item.id===id);
 assert.ok(entry,'Missing canonical Digital Art identity: '+id);
 assert.equal(entry.v2Path,'apps/'+id+'/');
 assert.equal(entry.category,'digital-art');
 assert.equal(entry.featured,false);
 assert.equal(category.filter(item=>item.id===id).length,1,'Duplicate canonical ID: '+id);
 const route=await readFile(resolve(root,'src/pages/apps/'+id+'/index.astro'),'utf8');
 assert.match(route,/GameFrame/);
 assert.ok(route.includes('app='+id));
}
for(const key of ['build:digital-art','check:digital-art','check:digital-art-browser'])assert.ok(packageJson.scripts[key],'Missing Digital Art package script: '+key);
assert.ok(packageJson.scripts.build.includes('build-digital-art.mjs'));
assert.ok(packageJson.scripts.dev.includes('build-digital-art.mjs'));
assert.ok(packageJson.scripts.check.includes('check:digital-art'));
for(const selector of ['.tool-canvas','.tool-canvas-wrap','.canvas-overlay','.tool-panel','.tool-button','.tool-control'])assert.ok(css.includes(selector),'Missing shared Digital Art style: '+selector);
assert.ok(css.length>12000&&css.length<450000,'Filtered Digital Art CSS size is unsafe: '+css.length);
assert.match(runtime,/fitCanvas/);
assert.match(runtime,/IntersectionObserver/);
assert.match(runtime,/prefers-reduced-motion/);
assert.match(runtime,/registerCategory/);
assert.match(runtime,/complete|all nine stable modules/);
assert.match(start,/CurioidDigitalArt\\.mount/);
assert.match(shell,/legacy-category\\.js/);
for(const token of ['curioid-pocket','localStorage.setItem','indexedDB.open'])assert.equal((sourceBundle.toString('utf8').match(new RegExp(token,'g'))||[]).length,0,'Unexpected persistence in the legacy Digital Art category source.');
for(const name of ['index.html','digital-art.css','digital-art-runtime.js','digital-art-start.js','legacy-category.js'])assert.ok((await stat(resolve(root,'public/games/digital-art/'+name))).isFile());
for(const path of ['build-digital-art.mjs','verify-digital-art.mjs','verify-digital-art-browser.mjs']) {
 const source=await readFile(resolve(here,path),'utf8');
 assert.ok(!source.includes('\\\\u2014'),'Em dash found in '+path);
}
console.log('Digital Art source contracts passed: five stable standalone identities, exact protected source/style pins, isolated rendering lifecycle, no user-data migration and packaged dependency parity.');
