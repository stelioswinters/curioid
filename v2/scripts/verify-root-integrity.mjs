import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '..');
const read = path => readFile(resolve(root, path), 'utf8');
const digest = (algorithm, value) => createHash(algorithm).update(value).digest();
const hex = value => value.toString('hex');
const sri = (algorithm, value) => algorithm + '-' + digest(algorithm.replace('sha', 'sha'), value).toString('base64');
const failures = [];
const runtime = await read('runtime/site-runtime-current.js');
const index = await read('index.html');
const bootstrap = await read('apps/tools/applications-tools-bootstrap.js');
const categoryAssets = [
  { id: 'tiny-games', path: 'runtime/projects/categories/projects-category-tiny-games.js', algorithm: 'sha384' },
  { id: 'creative-tools', path: 'runtime/projects/categories/projects-category-creative-tools.js', algorithm: 'sha256' },
];
for (const item of categoryAssets) {
  const pattern = new RegExp('"' + item.id + '"\\\\s*:\\\\s*\\\\{\\\\s*file:\\\\s*"' + item.path.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&') + '"\\\\s*,\\\\s*hash:\\\\s*"([a-f0-9]+)"\\\\s*,\\\\s*integrity:\\\\s*"(sha(?:256|384)-[^"]+)"');
  const match = runtime.match(pattern);
  assert.ok(match, 'Missing ' + item.id + ' source integrity declaration in runtime manifest.');
  const source = await read(item.path);
  const actualHash = hex(digest('sha256', source));
  const actualIntegrity = sri(item.algorithm, source);
  console.log(item.id + ' SHA-256 actual: ' + actualHash);
  console.log(item.id + ' SRI actual: ' + actualIntegrity);
  if (match[1] !== actualHash || match[2] !== actualIntegrity) {
    failures.push(item.id + ' manifest mismatch. Declared hash=' + match[1] + ', actual=' + actualHash +
      '; declared integrity=' + match[2] + ', actual=' + actualIntegrity);
  }
}
const runtimeHash = hex(digest('sha256', runtime));
const cacheTag = index.match(/runtime\\/site-runtime-current\\.js\\?v=sha256-([a-f0-9]{64})/);
assert.ok(cacheTag, 'index.html must pin the current runtime with a SHA-256 cache version.');
console.log('site-runtime-current.js SHA-256 actual: ' + runtimeHash);
if (cacheTag[1] !== runtimeHash) failures.push('index.html runtime cache version mismatch. Declared=' + cacheTag[1] + ', actual=' + runtimeHash);

const vantaSource = await read('apps/creative/vanta-deck-app.js');
const vantaHash = sri('sha384', vantaSource);
const vantaTag = bootstrap.match(/['"]apps\\/creative\\/vanta-deck-app\\.js['"]\\s*:\\s*['"](sha384-[^'"]+)['"]/);
assert.ok(vantaTag, 'VANTA DECK must have an explicit SHA-384 source integrity declaration.');
console.log('VANTA DECK SRI actual: ' + vantaHash);
if (vantaTag[1] !== vantaHash) failures.push('VANTA DECK bootstrap integrity mismatch. Declared=' + vantaTag[1] + ', actual=' + vantaHash);

if (failures.length) {
  for (const failure of failures) console.error('INTEGRITY FAILURE: ' + failure);
  process.exitCode = 1;
} else {
  console.log('Legacy app source integrity and cache-version checks passed.');
}
