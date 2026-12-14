import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import postcss from 'postcss';

const here=dirname(fileURLToPath(import.meta.url));
const v2Root=resolve(here,'..');
const repositoryRoot=resolve(v2Root,'..');
const targetRoot=resolve(v2Root,'public/games/digital-art');
const sourceBundlePath=resolve(repositoryRoot,'runtime/projects/categories/projects-category-digital-art.js');
const sourceStylesPath=resolve(repositoryRoot,'runtime/projects/projects-styles.css');
const bundle=await readFile(sourceBundlePath);
const styles=await readFile(sourceStylesPath,'utf8');
function assertGitBlob(bytes,expected,label) {
  const actual=createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
  assert.equal(actual,expected,label+' no longer matches the protected source.');
}
assertGitBlob(bundle,'a14438e159794ff2367970772a1d1564ce5e1b80','Digital Art category bundle');
assertGitBlob(Buffer.from(styles),'49f15c387387512daa8e7a513b9944704a2cd30c','Shared project stylesheet');

const helperClasses=['project-tool','tool-intro','tool-eyebrow','tool-status','tool-layout','tool-main','tool-footnote','tool-controls','tool-controls-disclosure','tool-controls-summary','tool-controls-stack','tool-panel','tool-panel-head','tool-panel-body','tool-control','tool-help','tool-button','primary','tool-button-row','tool-small','tool-readout','tool-canvas-wrap','art-canvas-wrap','tool-canvas','canvas-overlay','show'];
const targetFunctions=[['chromaticMarkup','organicMarkup'],['organicMarkup','afterimageMarkup'],['motionMarkup','faultlinePortraitMarkup'],['faultlinePortraitMarkup','velvetWeatherMarkup'],['negativeSpaceMarkup','weatherStudioMarkup']];
const selectedClasses=new Set(helperClasses);
const sourceText=bundle.toString('utf8');
for(const [name,nextName] of targetFunctions) {
  const start=sourceText.indexOf('function '+name+'(');
  assert.ok(start>=0,'Missing original Digital Art module '+name);
  let end=sourceText.indexOf('\nfunction '+nextName+'(',start+name.length+12);
  if(end<0)end=sourceText.indexOf('\nasync function '+nextName+'(',start+name.length+12);
  if(end<0)end=sourceText.length;
  const source=sourceText.slice(start,end);
  for(const match of source.matchAll(/class=["']([^"']+)["']/g))for(const name of match[1].split(/\s+/))if(name)selectedClasses.add(name);
  for(const match of source.matchAll(/\.classList\.(?:add|remove|toggle)\(\s*['"]([^'"]+)['"]/g))for(const name of match[1].split(/\s+/))if(name)selectedClasses.add(name);
  for(const match of source.matchAll(/\.className\s*=\s*['"]([^'"]+)['"]/g))for(const name of match[1].split(/\s+/))if(name)selectedClasses.add(name);
}
const root=postcss.parse(styles);
function needed(selector) {
  const classes=selector.match(/\.([a-zA-Z_][\w-]*)/g)||[];
  if(classes.some(token=>selectedClasses.has(token.slice(1))))return true;
  return /(^|[\s>+~,])(html|body|:root|\*|button|input|select|textarea|label|canvas|summary|details|strong|small|output|b)(?=$|[\s>+~.:#\[])/i.test(selector);
}
function prune(container) {
  for(const node of [...(container.nodes||[])]) {
    if(node.type==='rule') {if(!needed(node.selector))node.remove();}
    else if(node.type==='atrule') {
      if(['keyframes','-webkit-keyframes','font-face','property'].includes(node.name.toLowerCase()))continue;
      if(node.nodes){prune(node);if(!node.nodes.length)node.remove();}
      else node.remove();
    } else if(node.type==='comment')node.remove();
  }
}
prune(root);
const css=root.toString()+'\n:root{color-scheme:dark}html,body{margin:0;min-height:100%;background:#080b10;color:#e7eff8}#digital-art-mount{min-width:0;max-width:100%}#digital-art-error{margin:12px 0;padding:14px;border:1px solid rgba(255,111,133,.4);border-radius:10px;background:#28171e;color:#ffe0e7;font-size:13px}#digital-art-error[hidden]{display:none}@media(max-width:680px){body{padding:5px}}\n';
assert.ok(css.length>12000&&css.length<450000,'Filtered Digital Art stylesheet is unexpectedly large or incomplete: '+css.length);
await mkdir(targetRoot,{recursive:true});
await copyFile(sourceBundlePath,resolve(targetRoot,'legacy-category.js'));
await writeFile(resolve(targetRoot,'digital-art.css'),css);
await writeFile(resolve(targetRoot,'digital-art-runtime.js'),"(() => {\n  'use strict';\n  const root = document.getElementById('digital-art-mount');\n  const errorNode = document.getElementById('digital-art-error');\n  const modules = Object.create(null);\n  let currentCleanup = null;\n  let mountCleanups = [];\n  let motionEnabled = (() => {\n    try {\n      const value = localStorage.getItem('curioid-motion-enabled');\n      if (value === '1') return true;\n      if (value === '0') return false;\n    } catch (_) {}\n    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;\n  })();\n  const motionListeners = new Set();\n  const palettes = {\n    mineral:['#d6ff69','#baa7ff','#ff9cba','#85e6da','#f0d7a8'],\n    bruise:['#25243d','#7d638a','#cc8396','#d6b1a0','#d6ff69'],\n    dusk:['#f0a36f','#9e7bb8','#4f647e','#c7c6af','#e6d7bd'],\n    sterile:['#e6eadf','#9eb4a8','#b6a5c7','#d9b8b3','#5c6660'],\n    signal:['#d6ff69','#ff6d6d','#65d4ff','#baa7ff','#f6f0e6'],\n    deep:['#111827','#263a53','#5d628f','#b09abd','#e8b6a8'],\n    ultraviolet:['#110b2d','#5226a8','#a95dff','#3ae1d4','#f4d7ff'],\n    toxic:['#0c2119','#3d7e36','#b9ed28','#f1f26b','#ff5f45'],\n    infrared:['#260b17','#7e1635','#d62f36','#ff7b39','#ffd18a'],\n    archive:['#ded5c1','#b4a58d','#77766a','#4b5252','#24272b'],\n    abyss:['#06131b','#103c4b','#176d78','#6bb6a6','#d4e8cf'],\n    candy:['#ff5ea8','#ffb1cb','#a68bff','#6ce4df','#f8e6a2'],\n    oxidized:['#123b3e','#39736d','#a46e49','#d0a879','#d9d4c0'],\n    lunar:['#d4d3d7','#9b9ca8','#55596b','#292b38','#d2ad82'],\n    fever:['#fae600','#f85125','#9a174b','#4d267d','#17122b'],\n    sediment:['#3a2e2a','#8d6046','#c18a5d','#d8bb8b','#a7a08a']\n  };\n  const $ = (selector, scope = document) => scope.querySelector(selector);\n  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];\n  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));\n  const rand = (min, max) => min + Math.random() * (max - min);\n  const pick = values => values[Math.floor(Math.random() * values.length)];\n  const esc = value => String(value ?? '').replace(/[&<>\"']/g, character => ({\n    '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'\n  })[character]);\n\n  function notifyMotion() {\n    motionListeners.forEach(listener => {\n      try { listener(motionEnabled); } catch (error) { console.error('Digital Art motion listener failed:', error); }\n    });\n  }\n  function updateSystemMotion(event) {\n    let explicit = false;\n    try {\n      const value = localStorage.getItem('curioid-motion-enabled');\n      explicit = value === '1' || value === '0';\n    } catch (_) {}\n    if (!explicit) {\n      motionEnabled = !event.matches;\n      notifyMotion();\n    }\n  }\n  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');\n  if (motionQuery?.addEventListener) motionQuery.addEventListener('change', updateSystemMotion);\n  else motionQuery?.addListener?.(updateSystemMotion);\n  window.addEventListener('storage', event => {\n    if (event.key !== 'curioid-motion-enabled') return;\n    if (event.newValue === '1') motionEnabled = true;\n    else if (event.newValue === '0') motionEnabled = false;\n    else motionEnabled = !motionQuery?.matches;\n    notifyMotion();\n  });\n  function subscribeMotion(listener) {\n    if (typeof listener !== 'function') return () => {};\n    motionListeners.add(listener);\n    return () => motionListeners.delete(listener);\n  }\n  function registerMountCleanup(cleanup) {\n    if (typeof cleanup === 'function' && mountCleanups) mountCleanups.push(cleanup);\n  }\n  function downloadBlob(blob, filename) {\n    if (!(blob instanceof Blob)) return false;\n    const url = URL.createObjectURL(blob);\n    const anchor = document.createElement('a');\n    anchor.href = url;\n    anchor.download = String(filename || 'curioid-artwork.png').replace(/[\\u0000-\\u001f\\\\/:*?\"<>|]/g, '-').slice(0, 120);
await writeFile(resolve(targetRoot,'digital-art-start.js'),"(() => {\n  'use strict';\n  const id=new URLSearchParams(location.search).get('app')||'';\n  if(!window.CurioidDigitalArt?.ids.includes(id)) {\n    const error=document.getElementById('digital-art-error');\n    error.hidden=false;error.textContent='This Digital Art route is not recognized.';\n    document.documentElement.dataset.digitalArtState='error';\n    return;\n  }\n  try {window.CurioidDigitalArt.mount(id);} catch(_) {}\n})();\n");
await writeFile(resolve(targetRoot,'index.html'),"<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n  <meta name=\"theme-color\" content=\"#080b10\">\n  <meta name=\"referrer\" content=\"strict-origin\">\n  <meta name=\"robots\" content=\"noindex,nofollow\">\n  <title>CURIOID / Digital Art</title>\n  <link rel=\"stylesheet\" href=\"./digital-art.css\">\n  <script defer src=\"./digital-art-runtime.js\"></script>\n  <script defer src=\"./legacy-category.js\"></script>\n  <script defer src=\"./digital-art-start.js\"></script>\n  <style>\n    html,body{margin:0;min-height:100%;background:#080b10;color:#e7eff8}\n    body{padding:10px;box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}\n    #digital-art-error{margin:12px 0;padding:14px;border:1px solid rgba(255,111,133,.4);border-radius:10px;background:#28171e;color:#ffe0e7;font-size:13px}\n    #digital-art-error[hidden]{display:none}\n    #digital-art-mount{min-width:0;max-width:100%}\n    @media(max-width:680px){body{padding:5px}}\n  </style>\n</head>\n<body>\n  <main id=\"digital-art-mount\" aria-live=\"off\"></main>\n  <p id=\"digital-art-error\" role=\"alert\" hidden></p>\n</body>\n</html>\n");
const packaged=await readFile(resolve(targetRoot,'legacy-category.js'));
assert.ok(bundle.equals(packaged),'Protected Digital Art category source changed during packaging.');
for(const name of ['digital-art.css','digital-art-runtime.js','digital-art-start.js','index.html']) {
 const bytes=await readFile(resolve(targetRoot,name));
 assert.ok(bytes.length>100,'Generated Digital Art asset is empty: '+name);
}
console.log('Digital Art package built: five selected original modules, full original '+bundle.length+'-byte category registration source, '+css.length+'-byte scoped stylesheet, no persistent data migration.');
