import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = relative => readFile(new URL(relative, import.meta.url), 'utf8');
const source = await read('../../apps/creative/glitchyard-app.js');
const page = await read('../src/pages/apps/glitchyard/index.astro');
const css = await read('../src/styles/glitchyard.css');
const packageData = JSON.parse(await read('../package.json'));
const workspaceApps = JSON.parse(await read('../src/data/experiences/creative-workspaces.json'));
const allFiles = ['stories', 'web-experiments', 'games', 'digital-art', 'listen', 'creative-workspaces'];
const allExperiences = (await Promise.all(allFiles.map(name => read('../src/data/experiences/' + name + '.json').then(JSON.parse)))).flat();
const experience = workspaceApps.find(item => item.id === 'devtoys');

assert.ok(experience, 'The stable GLITCHYARD experience ID must remain devtoys.');
assert.equal(experience.v2Path, 'apps/glitchyard/', 'GLITCHYARD must launch through its dedicated 2.1 route.');
assert.equal(experience.legacyPath, 'applications-tools-apps.html', 'The original document route must remain available.');
assert.equal(experience.legacyFragment, 'devtoys', 'The original GLITCHYARD fragment must remain available.');
assert.equal(allExperiences.length, 56, 'The active primary catalogue must remain at 56 experiences.');
assert.equal(allExperiences.filter(item => item.v2Path).length, 50, '50 primary experiences must now have dedicated 2.1 routes.');

const group = source.match(/const GLITCHYARD_TOOL_GROUPS = \[([\s\S]*?)\n  \];/);
assert.ok(group, 'Original GLITCHYARD tool registry is required.');
const toolIds = [...group[1].matchAll(/^\s*\['([a-z0-9-]+)'/gm)].map(match => match[1]);
assert.equal(toolIds.length, 39, 'All 39 original tools must be retained.');
assert.equal(new Set(toolIds).size, 39, 'Tool IDs must be unique.');
assert.match(source, /No remote APIs, telemetry, third-party CDNs, or persistence of entered content/);
assert.doesNotMatch(source, /\bfetch\s*\(|\bXMLHttpRequest\b|\blocalStorage\b|\bindexedDB\b/, 'GLITCHYARD input must remain local and unpersisted.');
assert.match(source, /window\.CurioidGlitchyard\s*=\s*Object\.freeze/);
assert.match(source, /function mountGlitchyard\(/);

assert.match(page, /data-glitchyard-host/);
assert.match(page, /import\('\/curioid\/generated\/glitchyard-app\.js'\)/);
assert.match(page, /window\.CurioidGlitchyard/);
assert.match(page, /pagehide/);
assert.match(css, /\.glitchyard-app/);
assert.match(css, /@media\(max-width:650px\)/);
assert.match(css, /prefers-reduced-motion/);

assert.equal(packageData.scripts['build:glitchyard'], 'node scripts/build-glitchyard.mjs');
assert.equal(packageData.scripts['check:glitchyard'], 'node scripts/verify-glitchyard.mjs');
assert.equal(packageData.scripts['check:glitchyard-browser'], 'node scripts/verify-glitchyard-browser.mjs');
console.log('GLITCHYARD source contract passed: 39 tools, stable ID and legacy route, 50/56 standalone 2.1 destinations, local-only processing and responsive route wiring.');
