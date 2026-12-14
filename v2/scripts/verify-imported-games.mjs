import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const expected = [
  { id: 'liminal-vault', file: 'liminal-vault.html', title: 'The Liminal Vault', storage: 'liminal_vault_v3', featured: true },
  { id: 'resonance', file: 'resonance.html', title: 'Resonance', storage: 'curioid_resonance_progress_v1', featured: true },
  { id: 'until-0559', file: 'until-0559.html', title: 'Until 05:59', storage: 'until_0559_save_v2', featured: true },
  { id: 'quiet-wing', file: 'quiet-wing.html', title: 'The Quiet Wing', storage: 'quiet_wing_v2_save', featured: true },
  { id: 'tethered-void', file: 'tethered-void.html', title: 'Tethered Void', storage: null, featured: true },
  { id: 'stillwater', file: 'stillwater.html', title: 'Stillwater', storage: 'stillwater_archive_v1', featured: false },
];
const inventory = JSON.parse(await readFile(path.join(root, 'src/data/experiences/games.json'), 'utf8'));
const homepage = await readFile(path.join(root, 'src/pages/index.astro'), 'utf8');
const sharedFrame = await readFile(path.join(root, 'src/components/GameFrame.astro'), 'utf8');
assert.match(sharedFrame, /<iframe[\s\S]*allow="autoplay; fullscreen"/);
assert.match(sharedFrame, /href=\{base\}/);
const featuredBlock = homepage.slice(homepage.indexOf('const featuredOrder'), homepage.indexOf('const featuredTurns'));
for (const game of expected) {
  const entry = inventory.find(item => item.id === game.id);
  assert.ok(entry, 'Missing Games catalogue entry: ' + game.id);
  assert.equal(entry.title, game.title);
  assert.equal(entry.featured, game.featured);
  assert.equal(entry.v2Path, 'apps/' + game.id + '/');
  assert.ok(featuredBlock.includes("'" + game.id + "'"), 'New game is not in the four-card featured turn: ' + game.id);

  const wrapperPath = path.join(root, 'src/pages/apps', game.id, 'index.astro');
  const wrapper = await readFile(wrapperPath, 'utf8');
  assert.match(wrapper, /GameFrame/);
  assert.match(wrapper, new RegExp('gameFile="' + game.file.replace('.', '\\.') + '"'));

  const assetPath = path.join(root, 'public/games', game.file);
  const assetStat = await stat(assetPath);
  assert.ok(assetStat.isFile() && assetStat.size > 5000, 'Missing or unexpectedly small imported game: ' + game.file);
  const html = await readFile(assetPath, 'utf8');
  assert.ok(!html.includes('\u2014'), 'Em dash remains in ' + game.file);
  assert.equal((html.match(/<script\b/gi) || []).length, 2, 'Expected the app script plus CURIOID lifecycle shim in ' + game.file);
  assert.match(html, /id="curioid-game-lifecycle"/, 'Reduced-motion and background lifecycle support is missing in ' + game.file);
  assert.match(html, /id="curioid-reduced-motion"/, 'Reduced-motion stylesheet is missing in ' + game.file);
  assert.match(html, /requestAnimationFrame/, 'Animation loop contract is missing in ' + game.file);
  assert.match(html, /visibilitychange/, 'Background-tab lifecycle contract is missing in ' + game.file);
  if (game.storage) {
    assert.ok(html.includes(game.storage), 'The original save owner changed in ' + game.file);
  } else {
    assert.match(html, /id="touch-controls"/, 'Touch controls are missing in ' + game.file);
    assert.match(html, /id="hud-sound"/, 'Audio control is missing in ' + game.file);
    assert.match(html, /aria-label="Tethered Void platform game/, 'Canvas accessible label is missing in ' + game.file);
  }
  assert.doesNotMatch(html, /(?:src|href)\s*=\s*["']https?:\/\//i, 'Imported game must not depend on remote assets: ' + game.file);
}
assert.equal(expected.length, 6);
console.log('Imported-games contracts passed: six Games routes, preserved save owners, responsive frames and lifecycle-safe local assets.');
