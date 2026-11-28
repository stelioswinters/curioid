'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const runtime = fs.readFileSync('site-runtime-current.js', 'utf8');
const core = fs.readFileSync('projects-core.js', 'utf8');
const health = fs.readFileSync('health-check.js', 'utf8');
const release = fs.readFileSync('scripts/refresh-release-integrity.cjs', 'utf8');

assert.doesNotMatch(runtime, /warmCatalogueWhenIdle/,
  'The homepage must not eagerly build all 59 project cards after an idle timeout.');
assert.match(runtime, /Keep the landing page genuinely lightweight[\s\S]{0,360}renderPersonalShortcuts\(\)/,
  'The homepage lazy-catalogue rationale or immediate shortcut rendering is missing.');
assert.match(runtime, /if \(mode !== "home"\) ensureCategoriesRendered\(\)/,
  'Catalogue rendering must still occur when a visitor enters browse/search mode.');
assert.match(runtime, /if \(\(projectSearch\.value \|\| ""\)\.trim\(\)\) ensureCategoriesRendered\(\)/,
  'Catalogue search must still materialize the project index on demand.');

assert.match(core, /async inspectProjectInterfaces\(\)/,
  'Project template census must be asynchronous.');
assert.match(core, /await yieldToMainThread\(\)/,
  'Project template census must yield between bounded batches.');
assert.match(health, /const uiCensus = await projects\?\.inspectProjectInterfaces\?\.\(\)/,
  'Health Check must await the asynchronous project-template census.');
assert.match(health, /const inspectDocumentControls = async/,
  'Standalone/live control audits must be asynchronous.');
assert.match(health, /if\(nodeIndex&&nodeIndex%160===0\)await yieldToMainThread\(\)/,
  'Rendered layout scan must yield between bounded DOM batches.');
assert.match(release, /healthExpectedRelease !== currentRelease/,
  'Release refresh must detect a stale Health Check expected-release marker.');
assert.ok(release.includes('healthSource = healthSource.replace(/const EXPECTED_RELEASE'),
  'Release refresh must update the Health Check worker-release contract.');

console.log('Performance regression audit passed: catalogue remains demand-rendered; project/control/layout diagnostics yield; Health Check worker version is release-synchronized.');
