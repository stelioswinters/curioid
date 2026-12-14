import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const sourceRoot = resolve(root, '..');
const bundle = await readFile(resolve(sourceRoot, 'runtime/projects/categories/projects-category-tiny-games.js'));
const styles = await readFile(resolve(sourceRoot, 'runtime/projects/projects-styles.css'));
const packagedBundle = await readFile(resolve(root, 'public/games/tiny-games/legacy-category.js'));
const stylesheet = await readFile(resolve(root, 'public/games/tiny-games/tiny-games.css'), 'utf8');
const runtime = await readFile(resolve(root, 'public/games/tiny-games/tiny-games-runtime.js'), 'utf8');
const shell = await readFile(resolve(root, 'public/games/tiny-games/index.html'), 'utf8');
const start = await readFile(resolve(root, 'public/games/tiny-games/tiny-games-start.js'), 'utf8');
const games = JSON.parse(await readFile(resolve(root, 'src/data/experiences/games.json'), 'utf8'));
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const expectedBlob = (bytes, sha) => {
  const prefix = Buffer.from('blob ' + bytes.length + '\0');
  return createHash('sha1').update(prefix).update(bytes).digest('hex');
};
assert.equal(expectedBlob(bundle, 'd44365bf72cc4ac0372248c466c647487c7aa7a1'.slice(0,40)), 'd44365bf72cc4ac0372248c466c647487c7aa7a1',
  'Protected tiny-games source bundle changed.');
assert.equal(expectedBlob(styles, '49f15c387387512daa8e7a513b9944704a2cd30c'), '49f15c387387512daa8e7a513b9944704a2cd30c',
  'Protected project styles source changed.');
assert.ok(bundle.equals(packagedBundle), 'Legacy category code was modified during packaging.');
assert.ok(stylesheet.length > 10000 && stylesheet.length < 300000,
  'The shared Games stylesheet should contain the selected app styles, not the full site stylesheet.');
for (const name of ['pocket-universe','last-corridor','unreliable-lift']) {
  const entry = games.find(item => item.id === name);
  assert.ok(entry, name + ' stable catalogue identity is missing.');
  assert.equal(entry.v2Path, 'apps/' + name + '/');
  assert.equal(entry.category, 'games');
  assert.ok(!entry.featured, name + ' must not displace the curated featured carousel.');
  assert.equal(games.filter(item => item.id === name).length, 1, name + ' is duplicated in the catalogue.');
}
for (const key of [
  'curioid-pocket-universe-best-v2',
  'curioid-last-corridor-progress-v2',
  'curioid:tiny-games:best-scores:v1',
  'curioid:last-corridor:v2',
]) assert.ok(bundle.toString('utf8').includes(key), 'Original progress/save contract missing: ' + key);
for (const id of ['pocket-universe','last-corridor','unreliable-lift']) {
  const route = await readFile(resolve(root, 'src/pages/apps/' + id + '/index.astro'), 'utf8');
  assert.match(route, /GameFrame/);
  assert.ok(route.includes('game=' + id));
}
for (const script of ['build:tiny-games','check:tiny-games','check:tiny-games-browser']) {
  assert.ok(packageJson.scripts[script], 'Missing Games batch script: ' + script);
}
assert.ok(packageJson.scripts.build.includes('build-tiny-games.mjs'));
assert.ok(packageJson.scripts.dev.includes('build-tiny-games.mjs'));
assert.ok(packageJson.scripts.check.includes('check:tiny-games'));
assert.match(shell, /legacy-category\.js/);
assert.match(shell, /tiny-games-runtime\.js/);
assert.match(runtime, /watchAnimationActivity/);
assert.match(runtime, /subscribeMotion/);
assert.match(runtime, /registerCategory/);
assert.match(runtime, /complete ten-game catalogue/);
assert.match(runtime, /categoryIds/);
assert.match(start, /CurioidTinyGames\.mount/);
for (const name of ['tool-canvas','game-hud','corridor-view','corridor-choices','lift-board','lift-floor-grid']) {
  assert.ok(stylesheet.includes('.' + name), 'Selected Games style is missing: ' + name);
}
for (const path of [
  '../scripts/build-tiny-games.mjs',
  '../scripts/verify-tiny-games.mjs',
  '../scripts/verify-tiny-games-browser.mjs',
  '../src/pages/apps/pocket-universe/index.astro',
  '../src/pages/apps/last-corridor/index.astro',
  '../src/pages/apps/unreliable-lift/index.astro',
]) {
  const file = await readFile(new URL(path, import.meta.url), 'utf8');
  assert.ok(!file.includes('\u2014'), path + ' must not contain em dashes.');
}
for (const name of ['index.html','tiny-games-runtime.js','legacy-category.js','tiny-games-start.js','tiny-games.css']) {
  const file = resolve(root, 'public/games/tiny-games/' + name);
  assert.ok((await stat(file)).isFile(), 'Standalone Games asset is missing: ' + name);
}
console.log('Three-game migration contracts passed: exact original bundle and CSS source pins, compact extracted styles, stable routes, original progress keys, page lifecycle helpers and shared standalone runtime.');
