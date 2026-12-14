import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { Script } from 'node:vm';
import path from 'node:path';

const root = process.cwd();
const gamePath = path.join(root, 'public/games/pale-canopy.html');
const routePath = path.join(root, 'src/pages/apps/pale-canopy/index.astro');
const [gameStat, html, route] = await Promise.all([
  stat(gamePath),
  readFile(gamePath, 'utf8'),
  readFile(routePath, 'utf8'),
]);
assert.ok(gameStat.isFile() && gameStat.size > 90000, 'Pale Canopy source asset is missing or unexpectedly small.');
assert.ok(html.includes('pale_canopy_save_v10'), 'The original Pale Canopy save key must remain unchanged.');
assert.ok(html.includes('pale_canopy_save_v10_backup'), 'Pre-import and pre-reset recovery backups are missing.');
assert.ok(html.includes('preview.nextTrees') && !html.includes('preview.treesCount'), 'Prestige summary must use the actual next-tree property.');
assert.ok(html.includes('function stopLoop') && html.includes('function startLoop'), 'The animation loop must pause when the document is hidden.');
assert.ok(html.includes('100 * Math.pow(1.40, exponent)'), 'Prestige progression must use the tuned 1.40 multiplier.');
assert.ok(html.includes('collectGrowthAt(viewW * 0.5, viewH * 0.5)'), 'Canvas keyboard collection must work with Enter.');
assert.ok(html.includes('prefers-reduced-motion:reduce'), 'Reduced-motion CSS support is missing.');
assert.ok(html.includes('const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;') &&
  html.includes('reducedMotion ? 1000 / 30'), 'Reduced-motion rendering must reduce the canvas frame rate.');
assert.ok(html.includes('activeTouches') && html.includes('pinchStartDistance'), 'Touch pan and pinch zoom support is missing.');
assert.ok(html.includes('aria-pressed') && html.includes('g.setAttribute("role", "button")'), 'Keyboard and screen-reader skill-tree controls are missing.');
assert.ok(!html.includes('\u2014'), 'Em dashes must not be present in game source.');
assert.equal(html.split('<script>').length - 1, 1, 'Pale Canopy should remain self-contained.');
assert.ok(!html.includes('src="https://') && !html.includes('href="https://'), 'The game must not load remote dependencies.');
const scriptStart = html.indexOf('<script>') + 8;
const scriptEnd = html.indexOf('</script>', scriptStart);
assert.ok(scriptStart >= 8 && scriptEnd > scriptStart, 'Main app script is missing.');
new Script(html.slice(scriptStart, scriptEnd), { filename: 'pale-canopy.html' });
assert.ok(route.includes('GameFrame'));
assert.ok(route.includes('gameFile="pale-canopy.html"'));
const games = JSON.parse(await readFile(path.join(root, 'src/data/experiences/games.json'), 'utf8'));
const entry = games.find(item => item.id === 'pale-canopy');
assert.ok(entry, 'Pale Canopy catalogue entry is missing.');
assert.equal(entry.v2Path, 'apps/pale-canopy/');
assert.equal(entry.category, 'games');
assert.equal(entry.featured, false, 'Pale Canopy is a browseable game, not a featured-card displacement.');
console.log('Pale Canopy source and catalogue contracts passed: preserved save key, backup recovery, prestige fix, touch controls, pause lifecycle, accessibility, standalone route and no remote dependencies.');
