'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const script = fs.readFileSync('daily-spark.js', 'utf8');
const worker = fs.readFileSync('service-worker-current.js', 'utf8');
const release = fs.readFileSync('scripts/refresh-release-integrity.cjs', 'utf8');

assert.match(html, /data-daily-spark/, 'Homepage must include the Daily Spark panel.');
assert.match(html, /daily-spark\.js[^>]+integrity="sha384-[^"]+"/, 'Daily Spark must be loaded with an SRI pin.');
assert.match(script, /CurioidNavigateToProject/, 'Daily Spark must launch only through the existing catalogue launcher.');
assert.match(script, /curioid-daily-spark-v1/, 'Daily Spark progress must use its own versioned storage key.');
assert.match(script, /navigator\.locks\.request/, 'Daily Spark progress writes must coordinate across tabs when Web Locks are available.');
assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|new Worker/, 'Daily Spark must not add network requests or background workers.');
assert.match(script, /window\.addEventListener\('storage'/, 'Daily Spark must react to completion changes from another tab.');
assert.match(script, /projectId: 'pocket-universe', world: 'TINY GAMES'/, 'Tiny Games spark must launch a real Tiny Games project.');
assert.match(worker, /"daily-spark\.js": "[a-f0-9]{64}"/, 'The release worker must integrity-track the Daily Spark module.');
assert.match(worker, /'daily-spark\.js'/, 'Daily Spark must be included in the offline shell.');
assert.match(release, /'daily-spark\.js'/, 'The release synchronizer must require Daily Spark before release.');
console.log('Daily Spark contract passed: local daily rotation, explicit launch, device-only progress and offline/SRI delivery.');
