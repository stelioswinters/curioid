import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

assert.deepEqual(categories.map((item) => item.id), [
  'stories', 'web-experiments', 'games', 'digital-art', 'listen', 'creative-workspaces',
], 'The approved six-category taxonomy and order must remain stable.');
assert.equal(experiences.length, 49, 'All 49 primary legacy experiences must be preserved.');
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
  games: 11,
  'digital-art': 12,
  listen: 4,
  'creative-workspaces': 10,
});
assert.deepEqual(reconciliation.counts.categories, actualCounts, 'Reconciliation counts must match the runtime catalogue.');
assert.deepEqual(new Set(reconciliation.primaryIds), experienceIds, 'Reconciliation primary ID list must match the catalogue.');
assert.equal(Object.keys(reconciliation.workspaceModeParents).length, 15, 'All nested mode parent mappings must be present.');
for (const mode of modes) assert.equal(reconciliation.workspaceModeParents[mode.id], mode.parentId);

const byId = new Map(experiences.map((item) => [item.id, item]));
const featuredOrder = ['duo','chroma-loom','dead-interface','spark-palace','kineta-hyperion','food-alchemy','museum-almost','throat-lab'];
assert.deepEqual(reconciliation.featureOrder, featuredOrder, 'The first two featured turns must follow the approved starting mix.');
assert.equal(experiences.filter((item) => item.featured).length, 8, 'The featured carousel contains two four-card turns.');
assert.ok(featuredOrder.every((id) => byId.get(id)?.featured), 'All eight initial featured entries must be marked featured.');

assert.equal(byId.get('dead-interface').title, 'Doors98');
assert.equal(byId.get('food-alchemy').category, 'games');
assert.equal(byId.get('throat-lab').category, 'listen');
assert.equal(byId.get('sandbox-os').parentId, 'dead-interface');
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
console.log('- featured order: DUO, Chroma Loom, Doors98, Spark Palace / KINETA, Food Foundry, Museum, THROAT');
console.log(`- category counts: ${Object.entries(actualCounts).map(([id, count]) => `${id}=${count}`).join(', ')}`);
