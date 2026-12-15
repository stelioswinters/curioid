import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { Script } from 'node:vm';
import path from 'node:path';

const root = process.cwd();
const gamePath = path.join(root, 'public/games/stillwater.html');
const routePath = path.join(root, 'src/pages/apps/stillwater/index.astro');
const [fileInfo, html, route] = await Promise.all([
  stat(gamePath),
  readFile(gamePath, 'utf8'),
  readFile(routePath, 'utf8'),
]);
assert.ok(fileInfo.isFile() && fileInfo.size > 60000, 'Stillwater source asset is missing or unexpectedly small.');
assert.equal((html.match(/<script\b/gi) || []).length, 2, 'Stillwater should stay self-contained.');
assert.ok(html.includes('stillwater_archive_v1'), 'The original seed and global score save key must remain unchanged.');
assert.ok(html.includes('id="curioid-game-lifecycle"') && html.includes('id="curioid-reduced-motion"'));
assert.ok(html.includes('const ROUND_SECONDS = 85.0;'));
assert.ok(html.includes('pulsesSent: 0') && html.includes('pulsesSent: state.pulsesSent'),
  'Stillwater should expose a stable cumulative pulse-emission diagnostic for browser acceptance.');
assert.ok(html.includes('dist < node.r * 1.28'));
assert.ok(html.includes('const chargeGain = (p.refracted ? 0.68 : 0.56) + (p.banked ? 0.10 : 0);'));
assert.ok(html.includes('Math.min(95.0, state.timeLeft + 4.0)'));
assert.match(html, /id="optionsMenu"[\s\S]*?id="newBtn"/, 'Restart should be in the collapsed options menu.');
assert.match(html, /<details class="advanced-diagnostics">/);
assert.ok(html.endsWith('</body>\n</html>\n'), 'Stillwater should have one canonical HTML document ending.');
assert.doesNotMatch(html, /(?:src|href)\s*=\s*["']https?:\/\//i, 'Stillwater must not rely on remote assets.');
const mainScript = html.match(/<script>\s*([\s\S]*?)<\/script>/);
assert.ok(mainScript?.[1], 'Stillwater main application script is missing.');
new Script(mainScript[1], { filename: 'stillwater.html' });
assert.match(route, /GameFrame/);
assert.match(route, /gameFile="stillwater\.html"/);
const games = JSON.parse(await readFile(path.join(root, 'src/data/experiences/games.json'), 'utf8'));
const entry = games.find(item => item.id === 'stillwater');
assert.ok(entry, 'Stillwater catalogue record is missing.');
assert.equal(entry.v2Path, 'apps/stillwater/');
assert.equal(entry.featured, false);
console.log('Stillwater static contract passed: catalogue route, save compatibility, game script syntax, responsive lifecycle, tuned play loop and simplified controls.');
