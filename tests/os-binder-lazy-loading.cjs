'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const category = fs.readFileSync('projects-category-operating-systems.js', 'utf8');
const moduleSource = fs.readFileSync('projects-os-food-foundry.js', 'utf8');
const worker = fs.readFileSync('service-worker-current.js', 'utf8');
const release = fs.readFileSync('scripts/refresh-release-integrity.cjs', 'utf8');
const digest = algorithm => bytes => crypto.createHash(algorithm).update(bytes).digest(algorithm === 'sha384' ? 'base64' : 'hex');
const sha256 = digest('sha256');
const sha384 = bytes => 'sha384-' + digest('sha384')(bytes);
const moduleBytes = fs.readFileSync('projects-os-food-foundry.js');

assert.match(category, /"food-alchemy":\s*\[foodFoundryMarkup,\s*bindFoodFoundry\]/,
  'The complete operating-systems category registry must retain Food Foundry synchronously.');
assert.match(category, /function bindFoodFoundry\(root, api = \{\}\)\s*\{/,
  'The main bundle must retain a synchronous lifecycle-aware Food Foundry binder wrapper.');
assert.match(category, /loadOsBinderModule\('food-alchemy'\)/,
  'The Food Foundry wrapper must request its on-demand module only at mount time.');
assert.match(category, /return\s*\(\)\s*=>\s*\{[\s\S]*?disposed\s*=\s*true[\s\S]*?delegatedCleanup/,
  'The synchronous wrapper must return cleanup and prevent late binding after disposal.');
assert.match(category, /root\.isConnected\s*&&\s*root\.dataset\.curioidExperience\s*===\s*'food-alchemy'/,
  'The wrapper must reject stale or detached hosts.');
assert.match(category, /script\.integrity\s*=\s*asset\.integrity/);
assert.match(category, /script\.crossOrigin\s*=\s*'anonymous'/);
assert.match(category, /url\.origin\s*!==\s*window\.location\.origin/);
assert.match(category, /osBinderModuleLoads\.delete\(id\)/,
  'A failed module request must clear its cached promise so Retry can make a new request.');
assert.match(category, /textContent\s*=\s*message/,
  'The retry/error status must use textContent, not HTML injection.');
assert.doesNotMatch(category, /const foodIngredients\s*=\s*\[/,
  'The large pantry catalogue should move with the on-demand module.');
assert.match(moduleSource, /const foodIngredients\s*=\s*\[/);
assert.match(moduleSource, /function bindFoodFoundry\(root\)\s*\{/);
assert.match(moduleSource, /registry\['food-alchemy'\]\s*=\s*bindFoodFoundry/);
assert.match(moduleSource, /curioid:os-binder-module-ready/);
assert.ok(moduleBytes.byteLength < 200 * 1024, 'The extracted Food Foundry module exceeded its expected source budget.');

const asset = category.match(/'food-alchemy':\s*Object\.freeze\(\{\s*file:\s*'projects-os-food-foundry\.js',\s*hash:\s*'([a-f0-9]{64})',\s*integrity:\s*'(sha384-[A-Za-z0-9+/=]+)'/);
assert.ok(asset, 'The module needs a SHA-256 URL identity and a SHA-384 SRI declaration.');
assert.equal(asset[1], sha256(moduleBytes), 'The OS module URL hash must match the exact module bytes.');
assert.equal(asset[2], sha384(moduleBytes), 'The OS module SRI must match the exact module bytes.');
assert.match(worker, new RegExp('"projects-os-food-foundry\\.js": "' + asset[1] + '"'));
const diagnosticPrecache = worker.match(/const DIAGNOSTIC_PRECACHE_PATHS = Object\.freeze\(\[([\s\S]*?)\]\);/);
assert.ok(diagnosticPrecache, 'The service worker must expose its bounded diagnostic precache path list.');
assert.match(diagnosticPrecache[1], /'projects-os-food-foundry\.js'/,
  'The Food Foundry module must be included in the explicit offline diagnostic precache, not merely the on-demand cache allowlist.');
assert.match(release, /projects-os-food-foundry\.js/);
assert.match(release, /osModulePattern/);
assert.match(release, /Buffer\.from\(osCategory/,
  'The release synchronizer must hash the updated in-memory category bundle, not stale bytes on disk.');
console.log(`OS lazy-binder contract passed: Food Foundry moved to ${moduleBytes.byteLength.toLocaleString()} bytes; complete category registration and synchronous disposal wrapper retained.`);
