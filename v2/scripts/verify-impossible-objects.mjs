import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/experiences/impossible-objects.ts', import.meta.url), 'utf8');
const page = await readFile(new URL('../src/pages/apps/impossible-objects/index.astro', import.meta.url), 'utf8');
const mount = await readFile(new URL('../src/scripts/impossible-objects-page.ts', import.meta.url), 'utf8');
const route = await readFile(new URL('../src/data/experiences/web-experiments.json', import.meta.url), 'utf8');
const optionsText = source.match(/export const IMPOSSIBLE_OBJECTS_OPTIONS = \[([\s\S]*?)\] as const;/)?.[1];
assert.ok(optionsText, 'The original construction catalogue must remain in source.');
const ids = [...optionsText.matchAll(/\['([^']+)'\s*,\s*'([^']+)'\]/g)].map(match => match[1]);
assert.equal(ids.length, 36, 'All 36 original constructions must be registered.');
assert.equal(new Set(ids).size, 36, 'Construction identifiers must be unique.');
const pageIds = [...page.matchAll(/<option value="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(pageIds, ids, 'The visible structure selector must expose all 36 original constructions in source order.');
for (const id of ids) {
  assert.ok(source.includes("mode==='" + id + "'") || id === 'fold' || id === 'hourglass' || id === 'crossing', 'Missing drawing branch for ' + id);
}
for (const selector of ['data-io-canvas', 'data-io-shape', 'data-io-range="perspective"', 'data-io-range="edge"', 'data-io-range="warp"', 'data-io-range="depth"', 'data-io-seams']) {
  assert.ok(page.includes(selector) || source.includes(selector), 'Missing live control ' + selector);
}
for (const capability of ['pointerdown', 'pointermove', 'pointercancel', 'ResizeObserver', 'registerCleanup', 'toBlob', 'image/png']) {
  assert.ok(source.includes(capability), 'Missing renderer lifecycle/export behavior: ' + capability);
}
for (const action of ['view', 'next', 'extreme', 'random', 'export']) {
  assert.ok(page.includes('data-io-action="' + action + '"') && source.includes('data-io-action="' + action + '"'), 'Missing working action ' + action);
}
assert.ok(page.includes('original.html#curioid=impossible-objects'), 'The original edition rollback route must remain available.');
assert.ok(page.includes('/curioid/generated/impossible-objects.js'), 'The standalone page must load its own entry bundle.');
assert.ok(mount.includes('IMPOSSIBLE_OBJECTS_MANIFEST') && mount.includes('createImpossibleObjectsModule'), 'The app must mount through ExperienceHost.');
const registry = JSON.parse(route);
const item = registry.find(entry => entry.id === 'impossible-objects');
assert.ok(item, 'The stable legacy app ID must remain in the canonical registry.');
assert.equal(item.v2Path, 'apps/impossible-objects/');
for (const [label, text] of [['app source', source], ['page', page], ['mount', mount]]) {
  assert.ok(!text.includes('\u2014'), label + ' must not contain em dashes.');
}
assert.ok(!page.includes('<iframe'), 'The app must remain a first-party canvas experience.');
console.log('Impossible Objects source contract passed: 36 constructions, 5 actions, original route, app host, responsive canvas, PNG export and cleanup.');