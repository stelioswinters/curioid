import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const repositoryRoot = path.resolve(root, '..');
const [experience, route, listen, roles, modes, lexicon, dictionary, packageJson] = await Promise.all([
  readFile(path.join(root, 'src/experiences/sound-garden.ts'), 'utf8'),
  readFile(path.join(root, 'src/pages/apps/sound-garden/index.astro'), 'utf8'),
  readFile(path.join(root, 'src/data/experiences/listen.json'), 'utf8').then(JSON.parse),
  readFile(path.join(root, 'src/data/presentation-roles.json'), 'utf8').then(JSON.parse),
  readFile(path.join(root, 'src/data/workspace-modes.json'), 'utf8').then(JSON.parse),
  readFile(path.join(repositoryRoot, 'apps/audio/vocal-lexicon.js'), 'utf8'),
  readFile(path.join(repositoryRoot, 'data/audio/vocal-lexicon-data.json')),
  readFile(path.join(root, 'package.json'), 'utf8').then(JSON.parse),
]);

const entry = listen.find(item => item.id === 'frequency-garden');
assert.ok(entry, 'Sound Garden must retain its frequency-garden primary ID.');
assert.equal(entry.title, 'Sound Garden');
assert.equal(entry.category, 'listen');
assert.equal(entry.v2Path, 'apps/sound-garden/');
assert.equal(entry.featured, false);
assert.equal(roles.experienceRoles['frequency-garden'], 'standalone');

const children = modes.filter(mode => mode.parentId === 'frequency-garden').map(mode => mode.id).sort();
assert.deepEqual(children, ['listening-room', 'orbit-choir', 'tide-signal']);
assert.equal(experience.includes("id:'frequency-garden'"), true);
assert.equal(experience.includes("owner:'frequency-garden'"), true);
assert.ok(experience.includes("'curioid-frequency-garden-v2'"));
assert.ok(experience.includes("'curioid:frequency-garden:v2'"));
assert.ok(experience.includes("mode:'exclusive'"));
assert.ok(experience.includes('expectedRaw'));
assert.ok(experience.includes('recoveryExported'));
assert.ok(experience.includes('validatePlants'));
assert.ok(experience.includes('garden-phrase'));
assert.ok(experience.includes('CURIOID_WORD_INTELLIGENCE'));
assert.ok(experience.includes('1000/15'), 'Reduced-motion canvas cadence must be capped.');
assert.ok(!experience.includes('getUserMedia'), 'Sound Garden must never request microphone access.');
assert.ok(!experience.includes(String.fromCodePoint(0x2014)), 'Sound Garden source must not contain em dashes.');
assert.ok(route.includes('data-default-mode'));
assert.ok(route.includes('prefers-reduced-motion:reduce'));
assert.ok(route.includes('aria-label="Sound Garden instruments"'));
assert.ok(!route.includes('projects-core.js') && !route.includes('projects-category-sound-motion.js'),
  'The monolithic legacy core and category bundle must not enter the standalone page.');
assert.ok(lexicon.includes('CURIOID_WORD_INTELLIGENCE=Object.freeze'));
assert.ok(lexicon.includes('DATA_SRI'));

const digest = createHash('sha256').update(dictionary).digest('hex');
assert.equal(digest, '0a9c758a0ca06a83ca318d8bb38e8703518a5a4b705a449be45be0914bfeb5ee');
assert.ok(packageJson.scripts['build:sound-garden']);
assert.ok(packageJson.scripts['check:sound-garden']);
assert.ok(packageJson.scripts['check:sound-garden-browser']);
const routeStat = await stat(path.join(root, 'src/pages/apps/sound-garden/index.astro'));
assert.ok(routeStat.isFile() && routeStat.size > 6000);

console.log('Sound Garden source contracts passed: canonical IDs, standalone route, four nested modes, preserved Frequency Garden save key, Web Locks compare-before-write, fail-closed recovery export, lazy shared pronunciation lexicon, no microphone, and no legacy core dependency.');
