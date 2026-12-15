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
  assert.equal(featuredBlock.includes("'" + game.id + "'"), game.featured,
    game.id + (game.featured ? ' must appear in' : ' must stay out of') + ' the curated featured turns.');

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
const liminalHtml = await readFile(path.join(root, 'public/games/liminal-vault.html'), 'utf8');
assert.ok(liminalHtml.includes("const speed = (round.leader === 'YOU' && hasPerk('fast_gavel')) ? 1.8 : 1.35;"));
assert.ok(liminalHtml.includes("Math.random() < 0.11"));
assert.ok(liminalHtml.includes('function createBaseState()'));
assert.ok(liminalHtml.includes('const normalizeItems = (value, collection, limit) =>'));
assert.ok(liminalHtml.includes('statePersistenceBlocked'));
assert.ok(liminalHtml.includes('function makeWorkbenchButton('));
assert.ok(liminalHtml.includes("progress.textContent = contract.claimed ? 'COMPLETE ✓'"));
assert.ok(!liminalHtml.includes("g.innerHTML = state.inventory.map"));
assert.ok(!liminalHtml.includes("document.getElementById('contractsList').innerHTML = state.contracts.map"));
assert.equal(liminalHtml.split('<script').length - 1, 2);
assert.equal(liminalHtml.split('</script>').length - 1, 2);
assert.equal(liminalHtml.split('</html>').length - 1, 1);
assert.ok(liminalHtml.trimEnd().endsWith('</html>'));
assert.ok(!liminalHtml.includes('</html> + '));
assert.ok(!liminalHtml.includes("document.getElementById('relicsGrid').innerHTML = state.equipped.map"));
const resonanceHtml = await readFile(path.join(root, 'public/games/resonance.html'), 'utf8');
assert.ok(resonanceHtml.includes('const LOCK_THRESHOLD = 0.86;'));
const untilHtml = await readFile(path.join(root, 'public/games/until-0559.html'), 'utf8');
assert.ok(untilHtml.includes('shift.signal = Math.max(0, shift.signal - 10);'));
assert.ok(untilHtml.includes('shift.signal = Math.min(100, shift.signal + 0.5);'));
assert.ok(untilHtml.includes('Number.isSafeInteger(raw.loopNum)'));
assert.ok(untilHtml.includes('RECOVERY_KEY = STORAGE_KEY + "_recovery"'));
assert.ok(untilHtml.includes('const verified = localStorage.getItem(RECOVERY_KEY) === rawText;'));
assert.ok(untilHtml.includes('localStorage.removeItem(RECOVERY_KEY);'));
assert.ok(untilHtml.includes('persistentSaveBlocked = !primaryCleared || !recoveryCleared;'));
assert.ok(untilHtml.includes('persistentSaveBlocked = true;\n        persistentRecoveryNotice = true;'));
assert.ok(untilHtml.includes('document.getElementById("logFeed").replaceChildren();'));
assert.ok(untilHtml.includes('box.replaceChildren()'));
assert.ok(!untilHtml.includes('box.innerHTML = persistent.persistedClues'));
const quietHtml = await readFile(path.join(root, 'public/games/quiet-wing.html'), 'utf8');
assert.ok(quietHtml.includes('hardConflictCount === 0') && quietHtml.includes('stability >= 70'));
const tetherHtml = await readFile(path.join(root, 'public/games/tethered-void.html'), 'utf8');
assert.ok(tetherHtml.includes('checkpointDepth') && tetherHtml.includes('state.totalShards = Math.floor(state.totalShards * 0.75)'));
const paleHtml = await readFile(path.join(root, 'public/games/pale-canopy.html'), 'utf8');
assert.ok(paleHtml.includes('100 * Math.pow(1.40, exponent)'));
console.log('Imported-games contracts passed: six Games routes, preserved save owners, balance guardrails and lifecycle-safe local assets.');
