import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { Script } from 'node:vm';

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
assert.equal(experiences.length, 56, 'The 48 active original experiences and eight uploaded standalone games must be preserved after the approved Aura Workbench retirement.');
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

const retiredRecords = reconciliation.retiredFromActiveCatalogue ?? [];

const actualCounts = Object.fromEntries(categories.map((category) => [
  category.id,
  experiences.filter((experience) => experience.category === category.id).length,
]));
assert.deepEqual(actualCounts, {
  stories: 5,
  'web-experiments': 7,
  games: 20,
  'digital-art': 12,
  listen: 4,
  'creative-workspaces': 9,
});
const originalCounts = { ...actualCounts, games: actualCounts.games - 9 };
const expectedActiveOriginalCounts = { ...reconciliation.counts.categories };
for (const retired of retiredRecords) {
  assert.ok(Object.hasOwn(expectedActiveOriginalCounts, retired.category), `Retired ${retired.id} has an unknown archive category.`);
  expectedActiveOriginalCounts[retired.category] -= 1;
}
assert.deepEqual(expectedActiveOriginalCounts, originalCounts,
  'Active original category counts must equal the preserved archive counts less explicitly retired catalogue entries.');
const additions = reconciliation.additions.map((item) => item.id);
const retiredIds = retiredRecords.map((item) => item.id);
assert.deepEqual(retiredIds, ['aura-synthesis'], 'Aura Workbench must remain in archive provenance but not in the active catalogue.');
assert.ok(!experienceIds.has('aura-synthesis'), 'Aura Workbench must not be registered as an active experience.');
assert.deepEqual(new Set(reconciliation.primaryIds.filter((id) => !retiredIds.includes(id))), new Set([...experienceIds].filter((id) => !additions.includes(id))),
  'Archived original IDs, less explicitly retired entries, plus declared 2.0 additions must match the active catalogue.');
assert.equal(reconciliation.counts.primaryExperiences, reconciliation.primaryIds.length,
  'The source archive baseline count must remain explicit and unchanged.');
assert.deepEqual(additions.sort(), ['liminal-vault','quiet-wing','resonance','tethered-void','until-0559','threshold','pale-canopy','stratum-v','stillwater'].sort(),
  'All nine user-supplied standalone games must be recorded as explicit catalogue additions.');
assert.equal(Object.keys(reconciliation.workspaceModeParents).length, 15, 'All nested mode parent mappings must be present.');
for (const mode of modes) assert.equal(reconciliation.workspaceModeParents[mode.id], mode.parentId);
assert.equal(reconciliation.workspaceModeParents['listening-room'], 'frequency-garden');
assert.equal(reconciliation.workspaceModeParents['pixel-weather'], 'velvet-weather');
const listeningSource = await readFile(resolve(repositoryRoot, 'runtime/projects/categories/projects-category-sound-motion.js'), 'utf8');
const activeRuntime = await readFile(resolve(repositoryRoot, 'runtime/site-runtime-current.js'), 'utf8');
const coreRuntime = await readFile(resolve(repositoryRoot, 'runtime/projects/projects-core.js'), 'utf8');
const operatingSystemRuntime = await readFile(resolve(repositoryRoot, 'runtime/projects/categories/projects-category-operating-systems.js'), 'utf8');
new Script(activeRuntime, { filename: 'runtime/site-runtime-current.js' });
new Script(coreRuntime, { filename: 'runtime/projects/projects-core.js' });
new Script(operatingSystemRuntime, { filename: 'projects-category-operating-systems.js' });
assert.ok(!activeRuntime.includes('aura-synthesis') && !activeRuntime.includes('CurioidAuraOpenApp') && !activeRuntime.includes('openCreatorWorkshop'),
  'Aura Workbench must have no active catalogue, adapter, launch or Creator Workbench integration.');
assert.ok(coreRuntime.includes('aura-synthesis-standing-v2') && !coreRuntime.includes('data-aura-open') && !coreRuntime.includes('value="aura-synthesis"'),
  'Retired Aura keys may remain in backup recovery, but active Aura controls and publish destinations must be absent.');
const weatherSource = await readFile(resolve(repositoryRoot, 'runtime/projects/categories/projects-category-web-experiments.js'), 'utf8');
new Script(listeningSource, { filename: 'projects-category-sound-motion.js' });
new Script(weatherSource, { filename: 'projects-category-web-experiments.js' });
assert.ok(listeningSource.includes('createOscillator') && listeningSource.includes('createAnalyser') && listeningSource.includes('renderer?.stop()'),
  'Listening Room must generate local audio, visualize analyser data and release resources on close.');
assert.ok(!listeningSource.includes('getUserMedia'),
  'Listening Room must not request microphone access.');
assert.ok(weatherSource.includes('randomState=(Math.imul(randomState,1664525)+1013904223)>>>0') && weatherSource.includes('FORECAST CODE') && weatherSource.includes('exportCanvasSnapshot'),
  'Pixel Weather must expose seeded forecasts, readable conditions and local PNG export.');

const byId = new Map(experiences.map((item) => [item.id, item]));
const duo = byId.get('duo');
assert.equal(duo?.title, 'DUO');
assert.match(duo?.description || '', /78-game collection/);
assert.equal(duo?.v2Path, 'apps/duo/');
assert.equal(duo?.legacyPath, 'duo.html');
assert.match(duo?.migrationNote || '', /local profile key/);

const soundGarden = byId.get('frequency-garden');
assert.equal(soundGarden?.title, 'Sound Garden');
assert.equal(soundGarden?.v2Path, 'apps/sound-garden/');
assert.equal(soundGarden?.featured, false, 'Sound Garden must not displace a featured carousel entry.');
assert.deepEqual(
  modes.filter((mode) => mode.parentId === 'frequency-garden').map((mode) => mode.id).sort(),
  ['listening-room', 'orbit-choir', 'tide-signal'],
  'Sound Garden must keep the original three nested instrument IDs.'
);
const registrySource = await readFile(resolve(repositoryRoot, 'v2/src/lib/registry.ts'), 'utf8');
assert.ok(registrySource.includes('const mode = modeIndex.get(id)'));
assert.ok(registrySource.includes('`/curioid/${parent.v2Path}?mode=${encodeURIComponent(mode.id)}`'),
  'Sound Garden nested mode IDs must launch inside their canonical 2.1 parent route.');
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
assert.equal(byId.get('pale-canopy').title, 'Pale Canopy');
assert.equal(byId.get('pale-canopy').v2Path, 'apps/pale-canopy/');
assert.equal(byId.get('stillwater')?.v2Path, 'apps/stillwater/');
assert.equal(byId.get('stillwater')?.featured, false, 'Stillwater should not displace the curated featured carousel.');
assert.equal(byId.get('pale-canopy').featured, false);
assert.equal(byId.get('stratum-v').title, 'STRATUM V');
assert.equal(byId.get('stratum-v').category, 'games');
assert.equal(byId.get('stratum-v').v2Path, 'apps/stratum-v/');
assert.equal(byId.get('stratum-v').featured, false);
assert.equal(reconciliation.currentInventory.primaryExperiences, experiences.length);
assert.deepEqual(reconciliation.currentInventory.categories, actualCounts, 'Current inventory category counts must match the active registry.');
assert.equal(reconciliation.currentInventory.categories.games, 19);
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
console.log('- retired AURA entry remains in archive provenance only; active route and category counts exclude it');
console.log('- launch compatibility: original 49-entry inventory retains legacy route resolution and eight new games use explicit standalone 2.1 routes');
console.log(`- category counts: ${Object.entries(actualCounts).map(([id, count]) => `${id}=${count}`).join(', ')}`);
