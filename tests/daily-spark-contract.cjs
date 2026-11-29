'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const script = fs.readFileSync('daily-spark.js', 'utf8');
const worker = fs.readFileSync('service-worker-current.js', 'utf8');
const release = fs.readFileSync('scripts/refresh-release-integrity.cjs', 'utf8');

assert.match(html, /data-daily-spark/, 'Homepage must include the Daily Spark panel.');
assert.match(html, /file: 'daily-spark\.js',[\\s\\S]{0,260}integrity: 'sha384-[^']+'/,
  'Daily Spark must be dynamically loaded with an explicit SRI pin.');
assert.match(html, /requestIdleCallback\\(startOptionalFeatures, \\{ timeout: 1600 \\}\\)/,
  'Daily Spark should not delay initial startup; it must join the bounded idle-loading phase.');
assert.doesNotMatch(html, /<script\\s+src="daily-spark\\.js"/,
  'Daily Spark must not be a parser-discovered startup script.');
assert.match(script, /CurioidNavigateToProject/, 'Daily Spark must launch only through the existing catalogue launcher.');
assert.match(script, /curioid-daily-spark-v1/, 'Daily Spark progress must use its own versioned storage key.');
assert.match(script, /navigator\.locks\.request/, 'Daily Spark progress writes must coordinate across tabs when Web Locks are available.');
assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|new Worker/, 'Daily Spark must not add network requests or background workers.');
assert.match(script, /window\.addEventListener\('storage'/, 'Daily Spark must react to completion changes from another tab.');
assert.match(script, /projectId: 'pocket-universe', world: 'TINY GAMES'/, 'Tiny Games spark must launch a real Tiny Games project.');
assert.match(worker, /"daily-spark\.js": "[a-f0-9]{64}"/, 'The release worker must integrity-track the Daily Spark module.');
assert.match(worker, /'daily-spark\.js'/, 'Daily Spark must remain eligible for verified offline caching after it is requested.');
assert.match(release, /'daily-spark\.js'/, 'The release synchronizer must require Daily Spark before release.');
console.log('Daily Spark contract passed: local daily rotation, explicit launch, device-only progress and bounded idle/SRI delivery.');
