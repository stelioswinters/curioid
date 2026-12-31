#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const appPath = path.join(dist, 'games', 'apps', 'curioids', 'curioids-app.js');
const pagePath = path.join(dist, 'games', 'curioids.html');
const marker = 'CURIOID_BATTLE_REPLAY_NO_FORCED_REFLOW_V1';

for (const file of [appPath, pagePath]) {
  if (!fs.existsSync(file)) throw new Error('Required Curioids release file is missing: ' + file);
}

let app = fs.readFileSync(appPath, 'utf8');
let page = fs.readFileSync(pagePath, 'utf8');
const appScriptPattern = /<script\b(?=[^>]*\bsrc\s*=\s*(["'])[^"']*curioids-app\.js(?:\?[^"']*)?\1)[^>]*>/gi;
const scriptTags = [...page.matchAll(appScriptPattern)];
if (scriptTags.length !== 1) {
  throw new Error('Expected exactly one Curioids app script tag in games/curioids.html; found ' + scriptTags.length);
}
const scriptTag = scriptTags[0][0];
const integrityMatch = scriptTag.match(/\bintegrity\s*=\s*(["'])(sha384-[^"']+)\1/i);
if (!integrityMatch) throw new Error('Curioids app script is missing its SHA-384 integrity attribute.');
const previousIntegrity = 'sha384-' + createHash('sha384').update(app, 'utf8').digest('base64');

if (!app.includes(marker)) {
  const forcedReflow = '        void content.offsetWidth;\n';
  const occurrences = app.split(forcedReflow).length - 1;
  if (occurrences !== 1) {
    throw new Error('Expected one deliberate battle replay forced-reflow read to remove; found ' + occurrences);
  }
  app = app.replace(
    forcedReflow,
    '        // Fresh replay nodes animate on insertion; avoid a synchronous layout flush on every combat event.\n'
  );
  app = app.replace(
    '    async function animateBattleReplay(events, roundPlayed, outcome) {',
    '    /* ' + marker + ' */\n    async function animateBattleReplay(events, roundPlayed, outcome) {'
  );
  fs.writeFileSync(appPath, app, 'utf8');
} else if (app.includes('void content.offsetWidth;')) {
  throw new Error('Curioids replay still contains the forced synchronous layout read after patching.');
}

const nextIntegrity = 'sha384-' + createHash('sha384').update(app, 'utf8').digest('base64');
const currentIntegrity = integrityMatch[2];
if (currentIntegrity !== previousIntegrity && currentIntegrity !== nextIntegrity) {
  throw new Error('Curioids app SRI is neither the original nor already-patched asset hash. Refusing to overwrite an unexpected pin.');
}
if (currentIntegrity !== nextIntegrity) {
  const updatedTag = scriptTag.replace(integrityMatch[0], 'integrity="' + nextIntegrity + '"');
  page = page.replace(scriptTag, updatedTag);
  fs.writeFileSync(pagePath, page, 'utf8');
}

const battleStart = app.indexOf('async function animateBattleReplay(events, roundPlayed, outcome)');
const battleEnd = app.indexOf('\n    async function endTurnAndBattle()', battleStart);
if (battleStart < 0 || battleEnd < 0) throw new Error('Could not isolate the Curioids battle replay function for regression checks.');
const battleFunction = app.slice(battleStart, battleEnd);
if (battleFunction.includes('offsetWidth') || battleFunction.includes('offsetHeight') ||
    battleFunction.includes('getBoundingClientRect') || battleFunction.includes('getComputedStyle')) {
  throw new Error('Curioids battle replay still forces a synchronous layout/style read.');
}
if (!battleFunction.includes('content.replaceChildren(battleReplayNode(item, index, sequence.length))')) {
  throw new Error('Curioids battle replay no longer replaces each fresh event node as expected.');
}
for (const selector of [
  '.fx-creature.attacking.player',
  '.fx-creature.attacking.enemy',
  '.fx-creature.anticipating.player',
  '.fx-creature.taking-hit',
  '.fx-creature.entering'
]) {
  if (!page.includes(selector)) throw new Error('Curioids battle animation style is missing: ' + selector);
}
const finalTag = [...page.matchAll(appScriptPattern)].map(match => match[0])[0];
const finalIntegrity = finalTag?.match(/\bintegrity\s*=\s*(["'])(sha384-[^"']+)\1/i)?.[2];
if (finalIntegrity !== nextIntegrity) throw new Error('Curioids app script SRI does not match the patched script bytes.');

console.log('Curioids battle replay optimized: removed the per-event forced reflow, preserved fresh-node CSS animations, and refreshed SHA-384 SRI.');
