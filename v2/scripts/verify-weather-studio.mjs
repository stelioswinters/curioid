import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const [experience, route, catalogue, modes, roles, packageJson, browserTest] = await Promise.all([
  readFile(resolve(root, 'src/experiences/weather-studio.ts'), 'utf8'),
  readFile(resolve(root, 'src/pages/apps/weather-studio/index.astro'), 'utf8'),
  readFile(resolve(root, 'src/data/experiences/digital-art.json'), 'utf8').then(JSON.parse),
  readFile(resolve(root, 'src/data/workspace-modes.json'), 'utf8').then(JSON.parse),
  readFile(resolve(root, 'src/data/presentation-roles.json'), 'utf8').then(JSON.parse),
  readFile(resolve(root, 'package.json'), 'utf8').then(JSON.parse),
  readFile(resolve(root, 'scripts/verify-weather-studio-browser.mjs'), 'utf8'),
]);
const parent = catalogue.find((item) => item.id === 'velvet-weather');
assert.ok(parent, 'Weather Studio must retain the original velvet-weather primary identity.');
assert.equal(parent.title, 'Weather Studio');
assert.equal(parent.v2Path, 'apps/weather-studio/');
assert.equal(parent.featured, false);
assert.equal(catalogue.filter((item) => item.id === 'velvet-weather').length, 1);
assert.equal(roles.experienceRoles['velvet-weather'], 'standalone');
const nested = modes.filter((item) => item.parentId === 'velvet-weather');
assert.deepEqual(nested.map((item) => item.id), ['pixel-weather']);
assert.equal(nested[0].modeId, 'pixel-weather');
assert.equal(nested[0].parentTitle, 'Weather Studio');
for (const token of ["id: 'velvet-weather'", "title: 'Weather Studio'", "nestedModeIds: ['pixel-weather']", 'prefers-reduced-motion', 'ResizeObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'toBlob', 'Make it impossible']) {
  assert.ok(experience.includes(token), 'Missing Weather Studio contract: ' + token);
}
assert.ok(!experience.includes('getUserMedia'));
assert.ok(!experience.includes('projects-core.js') && !experience.includes('projects-category-digital-art.js'));
assert.ok(!experience.includes(String.fromCodePoint(0x2014)));
assert.ok(route.includes('createWeatherStudioModule') && route.includes('WEATHER_STUDIO_MANIFEST'));
assert.ok(route.includes('data-experience-root'));
assert.ok(route.includes('<style is:global>'), 'Runtime-injected Weather Studio modes require globally applicable namespaced styles.');
assert.ok(!route.includes(String.fromCodePoint(0x2014)));
assert.ok(packageJson.scripts['check:weather-studio']);
assert.ok(packageJson.scripts['check:weather-studio-browser']);
assert.ok(packageJson.scripts.check.includes('check:weather-studio'));
assert.ok(browserTest.includes('pixel-weather') && browserTest.includes('velvet-weather'));
assert.ok(!browserTest.includes(String.fromCodePoint(0x2014)));
console.log('Weather Studio source contracts passed: stable identities, route ownership, local exports, responsive lifecycle, reduced motion and no legacy runtime dependency.');
