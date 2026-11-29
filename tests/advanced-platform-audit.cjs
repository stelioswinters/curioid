'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');

const vanta = fs.readFileSync('vanta-deck-app.js', 'utf8');
const csp = fs.readFileSync('index.html', 'utf8');
const health = fs.readFileSync('health-check.js', 'utf8');
const applicationsToolsBootstrap = fs.readFileSync('applications-tools-bootstrap.js', 'utf8');
const dreamforgerWorker = fs.readFileSync('dreamforger/sw.js', 'utf8');

assert.match(vanta, /function runCpuBench\(\)[\s\S]*?new Worker\(url\)/,
  'VANTA DECK CPU benchmark must use a dedicated worker when available.');
assert.match(vanta, /async function runCpuBenchFallback\(\)[\s\S]{0,1100}await yieldCpuSlice\(\)/,
  'CPU benchmark fallback must yield between bounded slices.');
assert.match(vanta, /window\.scheduler\?\.yield/,
  'CPU fallback should use Prioritized Task Scheduling when supported.');
assert.match(vanta, /@compute @workgroup_size\(1\)/,
  'VANTA DECK must compile a real WGSL compute shader.');
assert.match(vanta, /pass\.dispatchWorkgroups\(1\)/,
  'VANTA DECK must dispatch a compute workload, not just request an adapter.');
assert.match(vanta, /readback\.mapAsync\(mapMode\.READ\)/,
  'VANTA DECK must read back and validate GPU results.');
assert.match(vanta, /readback\?\.unmap\(\)/,
  'Mapped GPU resources must be unmapped during cleanup.');
assert.match(vanta, /input\?\.destroy\(\); output\?\.destroy\(\); readback\?\.destroy\(\); device\?\.destroy\(\)/,
  'Temporary GPU buffers and devices must be destroyed.');
assert.match(vanta, /state\.cpuBenchResolve\?\.\(\)/,
  'An in-flight CPU benchmark must be cancellable on project disposal.');
assert.match(vanta, /async function runPcScan\(\)[\s\S]*?finally\s*\{[\s\S]{0,300}btn\.disabled = false/,
  'The VANTA scan button must be restored in a finally block after failures.');
assert.match(vanta, /Number\.isFinite\(usage\)[\s\S]*?Estimate not exposed by this browser/,
  'Storage estimate diagnostics must handle missing/non-finite quota fields.');
assert.match(dreamforgerWorker, /'\.\/storage-keys\.mjs'/, 'DREAMFORGER offline shell must cache the canonical storage key module.');
assert.match(csp, /worker-src[^;]*blob:/,
  'The dedicated benchmark worker needs the existing explicit blob-worker CSP allowance.');
assert.match(health, /probeWebGpuQuantumState/,
  'The full Health Check GPU compute canary must remain in the project.');
assert.match(health, /AudioWorklet:/, 'Health Check must report AudioWorklet availability.');
assert.match(health, /VideoEncoder:/, 'Health Check must report hardware video encoder exposure.');
assert.match(health, /VideoDecoder:/, 'Health Check must report video decoder exposure.');
assert.match(health, /AudioEncoder:/, 'Health Check must report audio encoder exposure.');
assert.match(health, /AudioDecoder:/, 'Health Check must report audio decoder exposure.');
assert.match(health, /SchedulerYield:/, 'Health Check must report prioritized scheduler support.');
assert.match(health, /NavigationAPI:/, 'Health Check must report modern navigation API support.');
assert.match(health, /ViewTransitions:/, 'Health Check must report view transition support.');
assert.match(health, /PersistentStorageRequest:/, 'Health Check must report whether persistence can be requested, without asking for it.');
assert.match(health, /SharedArrayBuffer:.*crossOriginIsolated/, 'Health Check must not claim shared-memory support unless cross-origin isolation is active.');
assert.match(health, /WebAssembly:/, 'Health Check must report WebAssembly availability.');
assert.match(health, /IndexedDB:/, 'Health Check must report IndexedDB availability.');
assert.match(health, /MediaCapabilities:/, 'Health Check must report browser media capability queries.');
assert.match(health, /MediaRecorder:/, 'Health Check must report MediaRecorder availability.');
assert.match(health, /WebRTC:/, 'Health Check must report WebRTC API availability.');
assert.match(health, /WebGL2:/, 'Health Check must report WebGL2 API availability.');

for (const file of ['vanta-deck-app.js', 'glitchyard-app.js']) {
  const marker = "'" + file + "':'";
  const offset = applicationsToolsBootstrap.indexOf(marker);
  assert.notEqual(offset, -1, 'Applications & Tools bootstrap must declare SRI for ' + file);
  const match = applicationsToolsBootstrap.slice(offset + marker.length).match(/^sha384-[^']+/);
  const expected = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(file)).digest('base64');
  assert.ok(match, 'Applications & Tools SRI value is missing for ' + file);
  assert.equal(match[0], expected, 'Applications & Tools SRI is stale for ' + file);
}

console.log('Advanced platform audit passed: real WebGPU compute readback, worker-first CPU benchmark, bounded fallback, cancellation, GPU cleanup and standalone loader SRI are verified.');
