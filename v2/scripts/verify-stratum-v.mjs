import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { Script } from 'node:vm';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
execFileSync(process.execPath, ['scripts/build-stratum-v.mjs'], { cwd: root, stdio: 'inherit' });
const assetPath = path.join(root, 'public/games/stratum-v.html');
const routePath = path.join(root, 'src/pages/apps/stratum-v/index.astro');
const [assetStat, html, route] = await Promise.all([
  stat(assetPath), readFile(assetPath, 'utf8'), readFile(routePath, 'utf8'),
]);
assert.ok(assetStat.isFile() && assetStat.size > 50000, 'STRATUM V standalone asset is missing or unexpectedly small.');
for (const token of [
  '01·MONOLITH', '02·PENDULUM', '03·FORK-CAGE', '04·PRISM', '05·RING-BELL',
  'const VOWELS', 'EERIE_SEMITONES', 'Shepard', 'AudioWorklet',
  'TAPE & HARMONY', 'SPACE & FX', 'Grain Freeze', 'Mimic',
  'aria-pressed', 'aria-label', 'role="application"', 'prefers-reduced-motion',
  'visibilitychange', 'pagehide', 'pageshow', 'pointercapture',
]) assert.ok(html.toLowerCase().includes(token.toLowerCase()), 'STRATUM V source is missing: ' + token);
assert.ok(!html.includes('\u2014'), 'STRATUM V source must not contain em dashes.');
assert.ok(!/\b(localStorage|sessionStorage|indexedDB)\b/.test(html),
  'STRATUM V should keep its tape buffer in memory and must not add hidden persistence.');
assert.ok(!/getUserMedia|mediaDevices/.test(html), 'STRATUM V must not request microphone access.');
assert.ok(!/<script[^>]+src=/i.test(html), 'STRATUM V must not load remote or separate script dependencies.');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length, 2, 'The self-contained instrument and lifecycle script must both be present.');
for (const [index, match] of scripts.entries()) new Script(match[1], { filename: 'stratum-v-inline-' + index + '.js' });
assert.ok(route.includes('GameFrame'));
assert.ok(route.includes('gameFile="stratum-v.html"'));
const games = JSON.parse(await readFile(path.join(root, 'src/data/experiences/games.json'), 'utf8'));
const entry = games.find(item => item.id === 'stratum-v');
assert.ok(entry, 'STRATUM V catalogue entry is missing.');
assert.equal(entry.title, 'STRATUM V');
assert.equal(entry.category, 'games');
assert.equal(entry.v2Path, 'apps/stratum-v/');
assert.equal(entry.featured, false, 'STRATUM V must not displace the featured carousel.');
const roles = JSON.parse(await readFile(path.join(root, 'src/data/presentation-roles.json'), 'utf8'));
assert.equal(roles.experienceRoles['stratum-v'], 'standalone');
console.log('STRATUM V source contracts passed: five voices, vowel formants, Shepard depth, tape/FX, accessible controls, lifecycle, no persistence, standalone route and catalogue ownership.');
