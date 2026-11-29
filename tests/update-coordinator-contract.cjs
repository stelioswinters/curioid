'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const runtime = fs.readFileSync('site-runtime-current.js', 'utf8');
const home = fs.readFileSync('index.html', 'utf8');
const worker = fs.readFileSync('service-worker-current.js', 'utf8');

assert.match(runtime, /CURIOID_UPDATE_PROMPT_KEY/, 'One release-scoped prompt claim is required.');
assert.match(runtime, /claimUpdatePrompt\(staleRelease\)/, 'Stale tabs must coordinate a single prompt owner.');
assert.match(runtime, /textContent = 'Update CURIOID'/, 'The stale-release action must have the single canonical label.');
assert.match(runtime, /refreshAll\(\{ targetRelease: staleRelease/, 'The stale-release action must use the shared all-shell updater.');
assert.match(runtime, /function runCurioidAllWorkerUpdate/, 'The shared updater implementation must exist.');
assert.match(runtime, /dreamforger\/sw\.js/, 'The shared updater must include a registered DREAMFORGER worker.');
assert.match(runtime, /function refreshCurioidWorker/, 'Control Panel update entry point must use the shared updater.');
assert.match(runtime, /healthRepairButton\.textContent='Update CURIOID'/, 'Control Panel must use the same canonical update label.');
assert.doesNotMatch(runtime, /Update all offline shells|Updating all…|Reload current release/, 'Obsolete competing update labels must be removed.');
assert.match(home, /data-health-repair/, 'The single Control Panel update action must remain discoverable.');
assert.match(worker, /if \(scoped\.length > 1\)/, 'Activation must retain its cross-tab safety gate.');
assert.match(worker, /CURIOID_UPDATE_BLOCKED/, 'The updater must clearly report when other open tabs block safe activation.');
console.log('Update coordinator contract passed: one release-scoped prompt owner, one shared all-shell action and cross-tab safety.');
