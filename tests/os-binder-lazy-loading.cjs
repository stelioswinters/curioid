'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');

const category = fs.readFileSync('projects-category-operating-systems.js', 'utf8');
const worker = fs.readFileSync('service-worker-current.js', 'utf8');
const release = fs.readFileSync('scripts/refresh-release-integrity.cjs', 'utf8');

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const sha384 = bytes => 'sha384-' + crypto.createHash('sha384').update(bytes).digest('base64');

const modules = [
  { id: 'food-alchemy', file: 'projects-os-food-foundry.js', registration: /registry\['food-alchemy'\]\s*=\s*bindFoodFoundry/ },
  { id: 'aether-os', file: 'projects-os-aether.js', registration: /registry\['aether-os'\]\s*=\s*bindAether/ }
];

assert.match(category, /function bindLazyOsBinder\(root, api = \{\}, id, label\)/,
  'The category bundle must retain one shared, lifecycle-aware on-demand binder wrapper.');
assert.match(category, /const isCurrent = \(\) => !disposed && root\.isConnected && root\.dataset\.curioidExperience === id/,
  'A late module must not bind into a detached or replaced project mount.');
assert.match(category, /loadOsBinderModule\(id\)\.then\(binder =>/,
  'All extracted operating systems must use the same lazy loader.');
assert.match(category, /root\.dataset\.curioidOsBinderReady = id/);
assert.match(category, /root\.dataset\.curioidOsBinderLoading = id/);
assert.match(category, /Retry loading ' \+ label/);
assert.match(category, /textContent = message/,
  'Module-loading errors must be rendered as text, not HTML.');
assert.match(category, /if \(delegatedCleanup\) \{[\s\S]*?delegatedCleanup\(\)/,
  'The wrapper must run the delegated binder cleanup when its project closes.');
assert.match(category, /function bindFoodFoundry\(root, api = \{\}\) \{ return bindLazyOsBinder\(root, api, 'food-alchemy', 'NOURISH'\); \}/);
assert.match(category, /function bindAether\(root, api = \{\}\) \{ return bindLazyOsBinder\(root, api, 'aether-os', 'Aether'\); \}/);
assert.match(category, /value: Object\.freeze\(\{ bindOsFullscreen, ensureCurioidWordData \}\)/,
  'Aether pronunciation analysis must use the explicit shared helper contract.');
assert.match(category, /"food-alchemy":\s*\[foodFoundryMarkup,\s*bindFoodFoundry\]/,
  'Food Foundry must remain registered synchronously in the category catalogue.');
assert.match(category, /"aether-os":\s*\[aetherMarkup,\s*bindAether\]/,
  'Aether markup must remain available synchronously before its binder is requested.');
assert.doesNotMatch(category, /function createAetherHistoryJournal\s*\(/,
  'The Aether edit-history implementation must live in the on-demand module.');
assert.doesNotMatch(category, /function bindAether\(root, api = \{\}\)\s*\{/,
  'The complete Aether binder must not remain in the main category bundle.');

for (const item of modules) {
  const bytes = fs.readFileSync(item.file);
  const source = bytes.toString('utf8');
  const hash = sha256(bytes);
  const sri = sha384(bytes);
  const escapedId = item.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedFile = item.file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const descriptor = category.match(new RegExp(
    "'" + escapedId + "':\\s*Object\\.freeze\\(\\{\\s*file:\\s*'" + escapedFile +
    "',\\s*hash:\\s*'([a-f0-9]{64})',\\s*integrity:\\s*'(sha384-[A-Za-z0-9+/=]+)'"
  ));
  assert.ok(descriptor, item.id + ' must have an on-demand filename, SHA-256 and SHA-384 descriptor.');
  assert.equal(descriptor[1], hash, item.file + ' SHA-256 URL identity must match its exact bytes.');
  assert.equal(descriptor[2], sri, item.file + ' SRI must match its exact bytes.');

  assert.match(worker, new RegExp('"' + escapedFile + '": "' + hash + '"'),
    item.file + ' must be present in the service-worker SHA-256 table.');
  const cacheable = worker.match(/const ON_DEMAND_CACHEABLE = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(cacheable && cacheable[1].includes("'" + item.file + "'"),
    item.file + ' must be eligible for verified on-demand offline caching.');
  const precache = worker.match(/const DIAGNOSTIC_PRECACHE_PATHS = Object\.freeze\(\[([\s\S]*?)\]\);/);
  assert.ok(precache && precache[1].includes("'" + item.file + "'"),
    item.file + ' must be in the explicit offline diagnostic precache.');
  assert.match(source, item.registration, item.id + ' must register its binder after the module is evaluated.');
  assert.match(source, /curioid:os-binder-module-ready/,
    item.id + ' must notify the lazy loader after registration.');
}

const foodSource = fs.readFileSync('projects-os-food-foundry.js', 'utf8');
assert.match(foodSource, /const foodIngredients\s*=\s*\[/,
  'The large Food Foundry ingredient catalogue must move with its on-demand module.');
assert.match(foodSource, /function bindFoodFoundry\(root\)\s*\{/);
assert.ok(fs.statSync('projects-os-food-foundry.js').size < 200 * 1024,
  'The extracted Food Foundry module exceeded its expected source budget.');

const aetherSource = fs.readFileSync('projects-os-aether.js', 'utf8');
assert.match(aetherSource, /function createAetherHistoryJournal\s*\(/,
  'Aether history must move with the binder, not remain in the main category bundle.');
assert.match(aetherSource, /function bindAether\(root, api = \{\}\)\s*\{/);
assert.match(aetherSource, /ensureCurioidWordData/);
assert.match(aetherSource, /CurioidKernel\.registerAdapter/);
assert.ok(fs.statSync('projects-os-aether.js').size < 120 * 1024,
  'The extracted Aether module exceeded its expected source budget.');

assert.match(release, /\(\?:projects-os-\[a-z0-9-\]\+\)\\\.js/,
  'Release integrity must support every on-demand projects-os module, not only Food Foundry.');
assert.match(release, /fileHash\(file\)/);
assert.match(release, /fileSri\(file\)/);
assert.match(release, /Buffer\.from\(osCategory/);

console.log('OS lazy-binder contract passed: Food Foundry and Aether use SHA-256/SRI-pinned on-demand modules; Aether’s full binder is removed from the initial category bundle.');
