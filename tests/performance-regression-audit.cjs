'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const runtime = fs.readFileSync('site-runtime-current.js', 'utf8');
const core = fs.readFileSync('projects-core.js', 'utf8');
const health = fs.readFileSync('health-check.js', 'utf8');
const release = fs.readFileSync('scripts/refresh-release-integrity.cjs', 'utf8');
const homepage = fs.readFileSync('index.html', 'utf8');
const worker = fs.readFileSync('service-worker-current.js', 'utf8');

const initialScriptSources = [...homepage.matchAll(/<script\\b[^>]*\\bsrc="([^"]+)"/gi)].map(match => match[1].split('?')[0]);
assert.deepEqual(initialScriptSources, ['site-runtime-current.js'],
  'Only the essential CURIOID runtime should execute as a static external script during initial startup.');
const initialStylesheetSources = [...homepage.matchAll(/<link\\b(?=[^>]*\\brel="stylesheet")[^>]*\\bhref="([^"]+)"/gi)].map(match => match[1].split('?')[0]);
assert.deepEqual(initialStylesheetSources, [],
  'Optional feature styles must not be a render-start stylesheet request.');
assert.ok(Buffer.byteLength(homepage, 'utf8') <= 200 * 1024,
  'The initial HTML shell exceeded its 200 KiB source budget.');
assert.ok(Buffer.byteLength(runtime, 'utf8') <= 340 * 1024,
  'The essential shared runtime exceeded its 340 KiB source budget.');

assert.doesNotMatch(homepage, /<(?:script|link)\\b[^>]+(?:daily-spark\\.js|visitor-toolbox\\.(?:js|css))/i,
  'Optional Daily Spark and Visitor Toolbox assets must not be loaded as render-start resources.');
const optionalLoader = homepage.match(/<script\\b[^>]*id="curioid-optional-features-loader"[^>]*>([\\s\\S]*?)<\\/script>/i)?.[1] || '';
assert.ok(optionalLoader, 'A self-contained optional-feature loader must remain present in the homepage.');
assert.match(optionalLoader, /DOMContentLoaded/);
assert.match(optionalLoader, /requestIdleCallback\\(startOptionalFeatures, \\{ timeout: 1600 \\}\\)/,
  'Optional features should load during idle time with a bounded 1.6-second maximum wait.');
assert.match(optionalLoader, /setTimeout\\(startOptionalFeatures, 450\\)/,
  'Browsers without requestIdleCallback need a prompt fallback.');
assert.match(optionalLoader, /stylesheet\\.integrity = 'sha384-/);
assert.match(optionalLoader, /script\\.integrity = asset\\.integrity/);
assert.match(optionalLoader, /script\\.async = true/);
assert.match(worker, /'visitor-toolbox\\.js', 'visitor-toolbox\\.css'/);
assert.match(worker, /'daily-spark\\.js'/,
  'The optional feature assets must remain eligible for verified service-worker caching after they are requested.');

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
assert.ok(health.includes('const EXPECTED_RELEASE = (() => {'),
  'Health Check release must be derived at runtime from the main footer.');
assert.ok(health.includes("document.querySelector('.site-footer .site-version')"),
  'Health Check must use the footer-owned release marker.');
assert.match(release, /const currentRelease = html\.get\('index\.html'\)\.match/,
  'Release refresh must read the authoritative homepage footer release.');
assert.ok(release.includes("const nextRelease = changed ? 'v1.' + String(releaseNumber + 1) : currentRelease"),
  'A changed release must advance the footer-owned version exactly once.');

console.log('Performance regression audit passed: the initial HTML/runtime budgets hold, optional tools wait for idle, catalogue bundles remain demand-loaded, diagnostics yield and Health Check follows the footer-owned release.');

const careerSuite = fs.readFileSync('dreamforger/career-suite.js','utf8');
assert.match(careerSuite, /function renderQuote\(\)/, 'Career Suite quote calculator must render a cost breakdown.');
assert.match(careerSuite, /quote-grand/, 'Career Suite quote calculator must show an explicit total.');
const desktopApp = fs.readFileSync('dreamforger/app.js','utf8');
assert.match(desktopApp, /maximized:Boolean\(state\?\.maximized\)/, 'Window layout persistence must handle unopened windows without state.');
