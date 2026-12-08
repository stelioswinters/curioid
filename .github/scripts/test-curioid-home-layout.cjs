'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const home = read('index.html');
const core = read('projects-core.js');
const tools = read('projects-category-creative-tools.js');
const runtime = read('site-runtime-current.js');
const worker = read('service-worker-current.js');
const browserSuite = read('.github/scripts/test-curioid-browser.cjs');

function catalogueIds() {
  const match = core.match(/const CURIOID_ALL_MODULE_IDS = Object\.freeze\((\[[\s\S]*?\])\);/);
  assert.ok(match, 'The canonical project module ID registry must exist.');
  return new Set(JSON.parse(match[1]));
}

test('v0.1.620 is the first visible release-history entry', () => {
  const updatesStart = home.indexOf('id="notificationUpdatesView"');
  assert.notEqual(updatesStart, -1, 'The release-history panel must exist.');
  const current = home.indexOf('<article><small>v0.1.620</small>', updatesStart);
  const previous = home.indexOf('<article><small>v0.1.617</small>', updatesStart);
  assert.ok(current > updatesStart, 'The current v0.1.620 release entry must be present.');
  assert.ok(previous > current, 'The latest v0.1.620 entry must appear before the prior v0.1.617 entry.');
  assert.match(home.slice(current, current + 900), /Safer DUO online delivery/);
});

test('homepage tagline is consistent across visible and shared metadata', () => {
  const tagline = 'Experimental browser games, music, art, and creative tools.';
  assert.equal(home.split(tagline).length - 1, 5,
    'Use the exact new tagline for the visible hero and all four description metadata fields.');
  assert.doesNotMatch(home, /Explore browser games, music experiments, visual art/,
    'The retired long homepage description must not remain in metadata.');
});

test('sidebar descriptions can wrap and no longer inherit the old nowrap trap', () => {
  assert.match(home, /\.sidebar-tool small\{[^}]*white-space:normal/,
    'The final sidebar small-text rule must explicitly reset white-space.');
  assert.match(home, /\.sidebar-tool small\{[^}]*-webkit-line-clamp:2/,
    'Sidebar descriptions should remain capped at two readable lines.');
  assert.match(home, /\.category-nav \.nav-label\{[^}]*white-space:normal/,
    'Category labels must be allowed to wrap instead of being clipped.');
  assert.match(home, /\.sidebar-tools\{display:grid;grid-template-columns:minmax\(0,1fr\)/,
    'Sidebar utility cards must use a full-width readable layout.');
  assert.match(home, /\.intent-quicklinks-label\{[^}]*margin-left:clamp\(/,
    'The intent label must have a deliberate left inset.');
});

test('exactly six creative workshops are present and all workshop links are registered projects', () => {
  const cards = home.match(/<details class="creative-workshop">/g) || [];
  assert.equal(cards.length, 6, 'The homepage must expose six themed workshops.');
  const workshopMarkup = home.match(/<div class="creative-workshops-grid">([\s\S]*?)<\/div>\s*<button class="workshops-all-projects"/);
  assert.ok(workshopMarkup, 'The workshop grid must have a closed and identifiable markup region.');
  const ids = catalogueIds();
  const targets = [...workshopMarkup[1].matchAll(/data-workshop-project="([a-z0-9-]+)"/g)].map(match => match[1]);
  assert.ok(targets.length >= 15, 'Workshop pathways should contain a useful set of project links.');
  assert.equal(new Set(targets).size, targets.length, 'Workshop project links must not be duplicated.');
  for (const id of targets) assert.ok(ids.has(id), `Workshop link points to an unregistered project: ${id}`);
  for (const id of ['afterimage-studio', 'pixel-sort-lab', 'print-room', 'vector-mark-studio']) {
    assert.ok(targets.includes(id), `Image Workshop is missing ${id}.`);
  }
});

test('Print Room uses a lighter interactive preview without reducing export resolution', () => {
  assert.match(tools, /print-room-canvas" width="640" height="427"/,
    'Interactive Print Room preview should use the lower-cost 640×427 bitmap.');
  const match = tools.match(/function bindPrintRoom\(root\)\{([\s\S]*?)\n  \}\n\nfunction posterPressMarkup/);
  assert.ok(match, 'Print Room binder must be locatable for deterministic checks.');
  const binder = match[1];
  assert.match(binder, /output\.width=960;output\.height=640/,
    'Print Room export must retain its full 960×640 pixel dimensions.');
  assert.match(binder, /const sampleData=d/,
    'Halftone processing must reuse its existing pixel buffer.');
  assert.equal((binder.match(/\.getImageData\(/g) || []).length, 1,
    'Each Print Room render should perform only one full-canvas image-data readback.');
  assert.match(binder, /requestAnimationFrame\(\(\)=>\{drawRaf=0;draw\(\);\}\)/,
    'Control-driven redraws must remain frame-coalesced.');
});

test('offscreen workshop and story sections use progressive rendering hints', () => {
  assert.match(home, /@supports\(content-visibility:auto\)[\s\S]*?\.creative-workshops\{content-visibility:auto;contain-intrinsic-size:auto 420px\}/,
    'The workshop list should defer offscreen rendering where supported.');
  assert.match(home, /\.stories-spotlight\{content-visibility:auto;contain-intrinsic-size:auto 620px\}/,
    'The story spotlight should reserve space and defer offscreen rendering.');
});

test('real-browser responsive suite measures rendered layout at desktop and mobile widths', () => {
  assert.match(browserSuite, /scrollWidth/,
    'The browser suite must measure rendered document overflow.');
  assert.match(browserSuite, /clientWidth/,
    'The browser suite must compare overflow against the rendered client box.');
  assert.match(browserSuite, /getBoundingClientRect/,
    'The browser suite must collect rendered element bounds.');
  assert.match(browserSuite, /innerWidth/,
    'The browser suite must exercise multiple viewport widths.');
});


test('shared runtime prefetch pins match the root service-worker integrity manifest', () => {
  const prefetchBlock = runtime.match(/const SHARED_PREFETCH_ASSETS = Object\\.freeze\\(\\[([\\s\\S]*?)\\]\\);/);
  assert.ok(prefetchBlock, 'The shared runtime prefetch manifest must exist.');
  const prefetchPins = new Map([...prefetchBlock[1].matchAll(/file:\\s*["']([^"']+)["'][^}]*hash:\\s*["']([a-f0-9]{64})["']/g)]
    .map(match => [match[1], match[2]));

  const workerBlock = worker.match(/const EXPECTED_SHA256 = Object\\.freeze\\(\\s*\\{([\\s\\S]*?)\\}\\s*\\);/);
  assert.ok(workerBlock, 'The root service-worker SHA-256 manifest must exist.');
  const workerPins = new Map([...workerBlock[1].matchAll(/["']([^"']+)["']\\s*:\\s*["']([a-f0-9]{64})["']/g)]
    .map(match => [match[1], match[2]]));

  for (const file of ['projects-core.js', 'projects-styles.css']) {
    assert.ok(prefetchPins.has(file), `Shared prefetch is missing ${file}.`);
    assert.ok(workerPins.has(file), `Root offline manifest is missing ${file}.`);
    assert.equal(prefetchPins.get(file), workerPins.get(file),
      `Shared prefetch SHA-256 for ${file} must match the root service-worker manifest.`);
  }
});
