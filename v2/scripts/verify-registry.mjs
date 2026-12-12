import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const readJson = async (relativePath) => JSON.parse(await readFile(resolve(here, '..', relativePath), 'utf8'));
const categories = await readJson('src/data/categories.json');
const experienceFiles = [
  'stories.json', 'web-experiments.json', 'games.json',
  'digital-art.json', 'listen.json', 'creative-workspaces.json',
];
const experiences = (await Promise.all(experienceFiles.map((name) => readJson(`src/data/experiences/${name}`)))).flat();
const modes = await readJson('src/data/workspace-modes.json');
const reconciliation = await readJson('docs/app-inventory/source-reconciliation.json');

// The new homepage sends unchanged experiences to the preserved legacy
// edition. Every catalogue ID must therefore resolve in the old runtime,
// unless it declares an explicit standalone HTML route.
const repositoryRoot = resolve(here, '../..');
const legacyRuntime = await readFile(resolve(repositoryRoot, 'runtime/site-runtime-current.js'), 'utf8');
const roomInfoStart = legacyRuntime.indexOf('const ROOM_INFO = {');
const roomInfoEnd = legacyRuntime.indexOf('const PREVIEW_PALETTE_BY_ID', roomInfoStart);
assert.ok(roomInfoStart >= 0 && roomInfoEnd > roomInfoStart,
  'Could not locate the preserved legacy ROOM_INFO catalogue.');
const roomInfoBlock = legacyRuntime.slice(roomInfoStart, roomInfoEnd);
const legacyRoomIds = new Set([...roomInfoBlock.matchAll(/"([^"]+)"\s*:\s*\{/g)].map((match) => match[1]));

const aliasesStart = legacyRuntime.indexOf('const WORKSPACE_APP_ALIASES =');
const aliasesEnd = legacyRuntime.indexOf('const ROOM_INFO =', aliasesStart);
assert.ok(aliasesStart >= 0 && aliasesEnd > aliasesStart,
  'Could not locate the legacy nested workspace aliases.');
const aliasesBlock = legacyRuntime.slice(aliasesStart, aliasesEnd);
const legacyModeIds = new Set([...aliasesBlock.matchAll(/^\s*"([^"]+)"\s*:\s*Object\.freeze\(/gm)].map((match) => match[1]));

for (const experience of experiences) {
  if (experience.v2Path) {
    const routePath = resolve(here, '../src/pages', experience.v2Path, 'index.astro');
    const route = await stat(routePath).catch(() => null);
    assert.ok(route?.isFile(), experience.id + ' declares a missing 2.0 route: ' + experience.v2Path);
  } else if (experience.legacyPath) {
    const routePath = resolve(repositoryRoot, experience.legacyPath);
    const route = await stat(routePath).catch(() => null);
    assert.ok(route?.isFile(), experience.id + ' declares a missing legacy route: ' + experience.legacyPath);
  } else {
    assert.ok(legacyRoomIds.has(experience.id),
      experience.id + ' has no legacy route and is not registered in ROOM_INFO.');
  }
}
for (const mode of modes) {
  assert.ok(legacyRoomIds.has(mode.id) || legacyModeIds.has(mode.id),
    mode.id + ' is missing from both legacy ROOM_INFO and workspace aliases.');
}

assert.deepEqual(categories.map((item) => item.id), [
  'stories', 'web-experiments', 'games', 'digital-art', 'listen', 'creative-workspaces',
], 'The approved six-category taxonomy and order must remain stable.');
assert.equal(experiences.length, 55, 'The 49 original experiences and six uploaded standalone games must be preserved.');
assert.equal(modes.length, 15, 'All 15 workspace aliases must be preserved.');

const categoryIds = new Set(categories.map((item) => item.id));
const experienceIds = new Set(experiences.map((item) => item.id));
assert.equal(experienceIds.size, experiences.length, 'Primary experience IDs must be unique.');
for (const experience of experiences) {
  assert.ok(categoryIds.has(experience.category), `${experience.id} has an unknown category.`);
  assert.ok(experience.title?.trim(), `${experience.id} has no display title.`);
  assert.ok(experience.description?.trim(), `${experience.id} has no source description.`);
  assert.ok(experience.icon?.trim(), `${experience.id} has no category icon.`);
  if (experience.presentation === 'hosted') {
    assert.ok(experience.parentId && experienceIds.has(experience.parentId), `${experience.id} has an invalid host parent.`);
  }
  for (const crossList of experience.crossListedCategories ?? []) {
    assert.ok(categoryIds.has(crossList), `${experience.id} has an unknown cross-list category.`);
    assert.notEqual(crossList, experience.category, `${experience.id} duplicates its primary category in cross-lists.`);
  }
  if (experience.legacyPath) {
    assert.ok(!experience.legacyPath.startsWith('/') && !experience.legacyPath.includes('..'), `${experience.id} has an unsafe legacy path.`);
  } else {
    assert.ok(experience.id.length > 0, 'Legacy hash launch requires a stable ID.');
  }
}

const modeIds = new Set();
for (const mode of modes) {
  assert.ok(!experienceIds.has(mode.id), `${mode.id} is incorrectly counted as a primary experience.`);
  assert.ok(!modeIds.has(mode.id), `${mode.id} is duplicated as a workspace mode.`);
  assert.ok(experienceIds.has(mode.parentId), `${mode.id} has an unknown parent.`);
  assert.equal(mode.modeId, mode.id, `${mode.id} has a mismatched legacy selector.`);
  const parent = experiences.find((item) => item.id === mode.parentId);
  assert.equal(mode.category, parent.category, `${mode.id} must inherit its parent category.`);
  assert.equal(mode.parentTitle, parent.title, `${mode.id} must retain its parent title.`);
  assert.ok(mode.title?.trim() && mode.description?.trim(), `${mode.id} is missing its source metadata.`);
  modeIds.add(mode.id);
}

const actualCounts = Object.fromEntries(categories.map((category) => [
  category.id,
  experiences.filter((experience) => experience.category === category.id).length,
]));
assert.deepEqual(actualCounts, {
  stories: 5,
  'web-experiments': 7,
  games: 17,
  'digital-art': 12,
  listen: 4,
  'creative-workspaces': 10,
});
const originalCounts = { ...actualCounts, games: actualCounts.games - 6 };
assert.deepEqual(reconciliation.counts.categories, originalCounts,
  'The preserved v0.1.628 reconciliation counts must still match the original 49-entry inventory.');
const additions = reconciliation.additions.map((item) => item.id);
assert.deepEqual(new Set(reconciliation.primaryIds), new Set([...experienceIds].filter((id) => !additions.includes(id))),
  'Original primary IDs plus declared 2.0 additions must match the current catalogue.');
assert.equal(reconciliation.counts.primaryExperiences, reconciliation.primaryIds.length,
  'The source archive baseline count must remain explicit and unchanged.');
assert.deepEqual(additions.sort(), ['liminal-vault','quiet-wing','resonance','tethered-void','until-0559','threshold'].sort(),
  'All six user-supplied standalone games must be recorded as explicit catalogue additions.');
assert.equal(Object.keys(reconciliation.workspaceModeParents).length, 15, 'All nested mode parent mappings must be present.');
for (const mode of modes) assert.equal(reconciliation.workspaceModeParents[mode.id], mode.parentId);

const byId = new Map(experiences.map((item) => [item.id, item]));
const featuredOrder = ['duo','chroma-loom','dead-interface','spark-palace','kineta-hyperion','food-alchemy','museum-almost','throat-lab'];
assert.deepEqual(reconciliation.featureOrder, featuredOrder, 'The first two featured turns must follow the approved starting mix.');
const featuredAdditionOrder = ['liminal-vault','resonance','until-0559','quiet-wing','tethered-void'];
assert.equal(experiences.filter((item) => item.featured).length, 13, 'The featured carousel must preserve the 12 prior items and add Tethered Void.');
assert.ok(featuredOrder.every((id) => byId.get(id)?.featured), 'All eight original featured entries must remain featured.');
assert.deepEqual(reconciliation.featuredAdditionOrder, featuredAdditionOrder,
  'The five new standalone games must remain included in the featured rotation.');
assert.ok(featuredAdditionOrder.every((id) => byId.get(id)?.featured), 'All five new featured games must be marked featured.');
for (const id of featuredAdditionOrder) {
  assert.ok(byId.get(id)?.v2Path?.startsWith('apps/'), id + ' must launch through its standalone 2.0 app route.');
}

assert.equal(byId.get('dead-interface').title, 'Doors98');
assert.equal(byId.get('umbra-os').v2Path, 'apps/umbra/');
assert.equal('/curioid/' + byId.get('umbra-os').v2Path, '/curioid/apps/umbra/');
assert.equal(byId.get('food-alchemy').category, 'games');
assert.equal(byId.get('throat-lab').category, 'listen');
assert.equal(byId.get('threshold').title, 'Threshold');
assert.equal(byId.get('threshold').category, 'games');
assert.equal(byId.get('threshold').v2Path, 'apps/threshold/');
assert.equal(reconciliation.currentInventory.primaryExperiences, experiences.length);
assert.equal(reconciliation.currentInventory.categories.games, 17);
assert.equal(byId.get('sandbox-os').parentId, 'dead-interface');
assert.equal(byId.get('dead-interface').v2Path, 'apps/doors98/');
assert.equal('/curioid/' + byId.get('dead-interface').v2Path, '/curioid/apps/doors98/');
assert.equal('/curioid/' + byId.get('dead-interface').v2Path + '?workspace=' + byId.get('sandbox-os').id, '/curioid/apps/doors98/?workspace=sandbox-os');
assert.equal(byId.get('espen-pro').legacyPath, 'espen-pro.html');
assert.equal(byId.get('throat-lab').legacyPath, 'throat-lab.html');
assert.equal(byId.get('dark-looper').legacyPath, 'music-audio-apps.html');
assert.equal(byId.get('dark-looper').legacyFragment, undefined);
assert.equal(byId.get('devtoys').legacyPath, 'applications-tools-apps.html');
assert.equal(byId.get('devtoys').legacyFragment, 'devtoys', 'GLITCHYARD must select its own embedded workspace.');
assert.equal(byId.get('vanta-deck').legacyPath, 'applications-tools-apps.html');
assert.equal(byId.get('vanta-deck').legacyFragment, 'vanta-deck', 'VANTA DECK must select its own embedded workspace.');
assert.equal(reconciliation.legacyDocumentRoutes.devtoys.fragment, 'devtoys');
assert.equal(reconciliation.legacyDocumentRoutes['vanta-deck'].fragment, 'vanta-deck');

for (const id of ['color-alchemist','layout-composer','texture-press','vector-mark-studio']) {
  assert.equal(byId.get(id).category, 'digital-art', `${id} must be primarily Digital Art.`);
  assert.ok(byId.get(id).crossListedCategories?.includes('creative-workspaces'), `${id} must be cross-discoverable in Creative Workspaces.`);
}
assert.ok(byId.get('chroma-loom').crossListedCategories?.includes('games'));
assert.ok(byId.get('espen-pro').crossListedCategories?.includes('digital-art'));
assert.ok(byId.get('pendulum-choir').crossListedCategories?.includes('listen'));

console.log('CURIOID 2.0 registry: PASS');
console.log(`- ${categories.length} canonical categories`);
console.log(`- ${experiences.length} unique primary experiences`);
console.log(`- ${modes.length} nested workspace modes with exact parents`);
console.log('- featured order: original two four-card turns plus the five user-uploaded standalone games');
console.log('- launch compatibility: original 49-entry inventory retains legacy route resolution and six new games use explicit standalone 2.0 routes');
console.log(`- category counts: ${Object.entries(actualCounts).map(([id, count]) => `${id}=${count}`).join(', ')}`);
