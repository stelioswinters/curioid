import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = async relative => readFile(new URL(relative, import.meta.url), 'utf8');
const original = await read('../../runtime/projects/categories/projects-category-web-experiments.js');
const moduleSource = await read('../src/experiences/pendulum-choir.ts');
const pageSource = await read('../src/pages/apps/pendulum-choir/index.astro');
const entrySource = await read('../src/scripts/pendulum-choir-page.ts');
const builderSource = await read('./build-pendulum-choir.mjs');

const originalStart = original.indexOf('function pendulumChoirMarkup()');
const originalEnd = original.indexOf('const faceMachineMarkup', originalStart);
assert.ok(originalStart >= 0 && originalEnd > originalStart, 'The original Pendulum Choir source block must exist.');
const originalBlock = original.slice(originalStart, originalEnd);

for (const token of [
  'function bindPendulumChoir(root)',
  'Math.sin(elapsed*(.55+speed*2.8)+base+phaseDrift',
  'data-range="pendulum-count"',
  'data-range="pendulum-tempo"',
  'data-range="pendulum-drift"',
  'data-range="pendulum-coupling"',
  'data-range="pendulum-trail"',
  'data-select="pendulum-color"',
  'pendulum-pause',
  'pendulum-reset',
  'pendulum-export',
  'curioid-pendulum-choir.png',
]) assert.ok(originalBlock.includes(token), `Original source token is missing: ${token}`);

assert.equal((originalBlock.match(/function bindPendulumChoir/g) ?? []).length, 1);
assert.equal(originalBlock.includes('localStorage'), false, 'The original app has no localStorage contract.');
assert.equal(originalBlock.includes('AudioContext'), false, 'The original app does not use Web Audio.');
assert.equal(originalBlock.includes('fetch('), false, 'The original app does not fetch remote resources.');

for (const token of [
  "id: 'pendulum-choir'",
  "namespace: 'pendulum-choir/session'",
  'MAX_PENDULUMS = 36',
  'phaseDrift',
  'elapsed * (0.55 + tempo * 2.8)',
  'PALETTES',
  'data-pendulum-action="pause"',
  'data-pendulum-action="reset"',
  'data-pendulum-action="export"',
  'ResizeObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'registerCleanup',
  'toBlob',
  'image/png',
  'prefers-reduced-motion',
  'visibilitychange',
]) assert.ok(moduleSource.includes(token), `2.0 module contract is missing: ${token}`);

for (const token of [
  'data-pendulum-canvas',
  'data-pendulum-field-state',
  'data-pendulum-phase',
  'data-pendulum-message',
  'data-pendulum-range="count"',
  'data-pendulum-range="tempo"',
  'data-pendulum-range="drift"',
  'data-pendulum-range="coupling"',
  'data-pendulum-range="trail"',
  'data-pendulum-color',
  'original.html#curioid=pendulum-choir',
  'generated/pendulum-choir.js',
  '@media(max-width:850px)',
  '@media(max-width:560px)',
]) assert.ok(pageSource.includes(token), `Responsive page contract is missing: ${token}`);

assert.ok(entrySource.includes('ExperienceHost'));
assert.ok(entrySource.includes('createPendulumChoirModule'));
assert.ok(builderSource.includes('pendulum-choir.js'));
for (const source of [moduleSource, pageSource, entrySource, builderSource, originalBlock]) {
  assert.equal(source.includes('—'), false, 'The migrated app must not contain em dashes.');
}
assert.equal(moduleSource.includes('localStorage'), false, 'The 2.0 module must not create persistent data writes.');
assert.equal(moduleSource.includes('AudioContext'), false, 'The 2.0 module must not invent audio dependencies.');

console.log('Pendulum Choir source contract passed: original oscillator and controls preserved, no audio/storage dependency, lifecycle cleanup, responsive page and PNG export verified.');