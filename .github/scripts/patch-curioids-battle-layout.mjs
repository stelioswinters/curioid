#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const appPath = path.join(dist, 'games', 'apps', 'curioids', 'curioids-app.js');
const pagePath = path.join(dist, 'games', 'curioids.html');
const battleMarker = 'CURIOID_BATTLE_REPLAY_NO_FORCED_REFLOW_V1';
const guideMarker = 'CURIOID_EGG_GUIDE_ON_DEMAND_V1';

for (const file of [appPath, pagePath]) {
  if (!fs.existsSync(file)) throw new Error('Required Curioids release file is missing: ' + file);
}
let app = fs.readFileSync(appPath, 'utf8');
let page = fs.readFileSync(pagePath, 'utf8');
const appScriptPattern = /<script\b(?=[^>]*\bsrc\s*=\s*(["'])[^"']*curioids-app\.js(?:\?[^"']*)?\1)[^>]*>/gi;
const scriptTags = [...page.matchAll(appScriptPattern)];
if (scriptTags.length !== 1) throw new Error('Expected exactly one Curioids app script tag; found ' + scriptTags.length);
const scriptTag = scriptTags[0][0];
const integrityMatch = scriptTag.match(/\bintegrity\s*=\s*(["'])(sha384-[^"']+)\1/i);
if (!integrityMatch) throw new Error('Curioids app script is missing its SHA-384 integrity attribute.');
const previousIntegrity = 'sha384-' + createHash('sha384').update(app, 'utf8').digest('base64');

// Replay inserts fresh event nodes, so its old forced layout flush is unnecessary.
if (!app.includes(battleMarker)) {
  const forcedReflow = '        void content.offsetWidth;\n';
  const occurrences = app.split(forcedReflow).length - 1;
  if (occurrences !== 1) throw new Error('Expected one battle replay forced-reflow read to remove; found ' + occurrences);
  app = app.replace(forcedReflow, '        // Fresh replay nodes animate on insertion; avoid a synchronous layout flush on every combat event.\n');
  const replayAnchor = '    async function animateBattleReplay(events, roundPlayed, outcome) {';
  if (app.split(replayAnchor).length - 1 !== 1) throw new Error('Could not uniquely locate Curioids battle replay.');
  app = app.replace(replayAnchor, '    /* ' + battleMarker + ' */\n' + replayAnchor);
} else if (app.includes('void content.offsetWidth;')) {
  throw new Error('Curioids replay still contains the forced synchronous layout read.');
}

// The first-visit dialog used requestAnimationFrame(showModal), producing a 227 ms
// forced-layout frame before the visitor had interacted. Keep it, but make it on-demand.
const oldGuideBlock = [
"    const eggGuide=document.getElementById('egg-hunt-guide');",
"    const eggGuideClose=document.getElementById('egg-hunt-guide-close');",
"    try{",
"      if(localStorage.getItem('curioids-egg-hunt-guide-seen-v1')!=='1'){",
"        localStorage.setItem('curioids-egg-hunt-guide-seen-v1','1');",
"        requestAnimationFrame(()=>{if(eggGuide?.showModal)eggGuide.showModal();else if(eggGuide)eggGuide.setAttribute('open','');});",
"      }",
"    }catch(_){requestAnimationFrame(()=>{if(eggGuide?.showModal)eggGuide.showModal();});}",
"    eggGuideClose?.addEventListener('click',()=>{if(eggGuide?.open){if(eggGuide.close)eggGuide.close();else eggGuide.removeAttribute('open');}});"
].join('\n');
const newGuideBlock = [
"    /* " + guideMarker + " */",
"    const eggGuide=document.getElementById('egg-hunt-guide');",
"    const eggGuideOpen=document.getElementById('egg-hunt-guide-open');",
"    const eggGuideClose=document.getElementById('egg-hunt-guide-close');",
"    eggGuideOpen?.addEventListener('click',()=>{",
"      if(!eggGuide)return;",
"      try{",
"        if(eggGuide.showModal)eggGuide.showModal();",
"        else eggGuide.setAttribute('open','');",
"      }catch(_){eggGuide.setAttribute('open','');}",
"    });",
"    eggGuideClose?.addEventListener('click',()=>{if(eggGuide?.open){if(eggGuide.close)eggGuide.close();else eggGuide.removeAttribute('open');}});"
].join('\n');
const oldGuideButtonAnchor = [
'      <button class="tab-btn" data-tab="world">🌐 Website Playground</button>',
'      <div class="audio-control" aria-label="Curioids sound effects">'
].join('\n');
const newGuideButtonAnchor = [
'      <button class="tab-btn" data-tab="world">🌐 Website Playground</button>',
'      <button class="tab-btn" id="egg-hunt-guide-open" type="button" aria-haspopup="dialog" aria-controls="egg-hunt-guide" aria-label="Open the Egg Hunt guide">🥚 Egg Hunt Guide</button>',
'      <div class="audio-control" aria-label="Curioids sound effects">'
].join('\n');
const oldBackdrop = '.egg-hunt-guide::backdrop{background:rgba(3,7,13,.78);backdrop-filter:blur(7px)}';
const newBackdrop = '.egg-hunt-guide::backdrop{background:rgba(3,7,13,.84)}';

if (!app.includes(guideMarker)) {
  const blockCount = app.split(oldGuideBlock).length - 1;
  if (blockCount !== 1) throw new Error('Expected exactly one automatic Egg Hunt guide block; found ' + blockCount);
  const buttonCount = page.split(oldGuideButtonAnchor).length - 1;
  if (buttonCount !== 1) throw new Error('Expected exactly one Curioids tab-bar insertion point; found ' + buttonCount);
  const backdropCount = page.split(oldBackdrop).length - 1;
  if (backdropCount !== 1) throw new Error('Expected exactly one Egg Hunt dialog backdrop blur rule; found ' + backdropCount);
  app = app.replace(oldGuideBlock, newGuideBlock);
  page = page.replace(oldGuideButtonAnchor, newGuideButtonAnchor).replace(oldBackdrop, newBackdrop);
} else {
  if (app.includes(oldGuideBlock) || app.includes('curioids-egg-hunt-guide-seen-v1')) throw new Error('Automatic Egg Hunt guide opener remains.');
  if (page.includes(oldGuideButtonAnchor) || !page.includes('id="egg-hunt-guide-open"')) throw new Error('On-demand Egg Hunt guide button is missing.');
}

const nextIntegrity = 'sha384-' + createHash('sha384').update(app, 'utf8').digest('base64');
const currentIntegrity = integrityMatch[2];
if (currentIntegrity !== previousIntegrity && currentIntegrity !== nextIntegrity) {
  throw new Error('Curioids app SRI is neither the original nor already-patched asset hash.');
}
if (currentIntegrity !== nextIntegrity) {
  page = page.replace(scriptTag, scriptTag.replace(integrityMatch[0], 'integrity="' + nextIntegrity + '"'));
}

const battleStart = app.indexOf('async function animateBattleReplay(events, roundPlayed, outcome)');
const battleEnd = app.indexOf('\n    async function endTurnAndBattle()', battleStart);
if (battleStart < 0 || battleEnd < 0) throw new Error('Could not isolate the Curioids battle replay function.');
const battleFunction = app.slice(battleStart, battleEnd);
if (['offsetWidth','offsetHeight','getBoundingClientRect','getComputedStyle'].some(token => battleFunction.includes(token))) {
  throw new Error('Curioids battle replay still forces a synchronous layout/style read.');
}
if (!battleFunction.includes('content.replaceChildren(battleReplayNode(item, index, sequence.length))')) {
  throw new Error('Curioids battle replay no longer replaces each fresh event node as expected.');
}
const guideStart = app.indexOf(guideMarker);
const guideEnd = app.indexOf('const fullscreenButton', guideStart);
if (guideStart < 0 || guideEnd < 0) throw new Error('Could not isolate the on-demand Egg Hunt guide event wiring.');
const guideCode = app.slice(guideStart, guideEnd);
if (!guideCode.includes("eggGuideOpen?.addEventListener('click'") || guideCode.includes('requestAnimationFrame')) {
  throw new Error('Egg Hunt guide must open only from explicit user action, not an animation-frame callback.');
}
if (!page.includes('id="egg-hunt-guide-open"') || !page.includes('aria-haspopup="dialog"') || !page.includes('id="egg-hunt-guide"')) {
  throw new Error('Egg Hunt guide is missing its accessible trigger or dialog.');
}
if (/\.egg-hunt-guide::backdrop\{[^}]*backdrop-filter/i.test(page)) throw new Error('Egg Hunt guide backdrop still applies an expensive blur filter.');
for (const selector of [
  '.fx-creature.attacking.player',
  '.fx-creature.attacking.enemy',
  '.fx-creature.anticipating.player',
  '.fx-creature.taking-hit',
  '.fx-creature.entering'
]) {
  if (!page.includes(selector)) throw new Error('Curioids battle animation style is missing: ' + selector);
}
const finalTag = [...page.matchAll(appScriptPattern)][0]?.[0];
const finalIntegrity = finalTag?.match(/\bintegrity\s*=\s*(["'])(sha384-[^"']+)\1/i)?.[2];
if (finalIntegrity !== nextIntegrity) throw new Error('Curioids app SRI does not match the patched script bytes.');

// Only write after all source-pattern, functionality and integrity checks succeed.
if (fs.readFileSync(appPath, 'utf8') !== app) fs.writeFileSync(appPath, app, 'utf8');
if (fs.readFileSync(pagePath, 'utf8') !== page) fs.writeFileSync(pagePath, page, 'utf8');
console.log('Curioids optimized: replay forced reflow removed; Egg Hunt guide opens on demand; lightweight backdrop and SHA-384 SRI verified.');
