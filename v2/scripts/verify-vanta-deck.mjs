import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [source, built, module, page, registryText, rolesText, packageText] = await Promise.all([
  read('../../apps/creative/vanta-deck-app.js'),
  read('../public/vanta-deck-app.js'),
  read('../src/experiences/vanta-deck.ts'),
  read('../src/pages/apps/vanta-deck/index.astro'),
  read('../src/data/experiences/creative-workspaces.json'),
  read('../src/data/presentation-roles.json'),
  read('../package.json'),
]);
const registry = JSON.parse(registryText), roles = JSON.parse(rolesText), pkg = JSON.parse(packageText);
const experience = registry.find(item => item.id === 'vanta-deck');
assert.ok(experience, 'The stable VANTA DECK experience ID must remain registered.');
assert.equal(experience.v2Path, 'apps/vanta-deck/');
assert.equal(roles.experienceRoles['vanta-deck'], 'standalone');
assert.match(module, /id: 'vanta-deck'/);
assert.match(module, /version: '2\.1\.0'/);
assert.match(module, /applications-tools-apps\.html#vanta-deck/);
assert.match(module, /vanta-deck-app\.js/);
assert.match(module, /context\.registerCleanup/);
assert.match(module, /curioid-app-dispose/);
assert.match(page, /data-experience-root/);
assert.match(page, /id="zt-app"/);
assert.match(page, /Original edition/);
assert.match(page, /Back to discovery/);
assert.match(page, /zt-run-pc-btn/);
assert.match(page, /zt-test-pad/);
assert.match(page, /data-zt-bg/);
assert.match(page, /data-zt-action="dl-pc"/);
assert.match(pkg.scripts.build, /build-vanta-deck\.mjs/);
assert.match(pkg.scripts.dev, /build-vanta-deck\.mjs/);
assert.match(pkg.scripts.check, /check:vanta-deck/);
assert.equal((page.match(/id="/g) || []).length, new Set([...page.matchAll(/\bid="([^"]+)"/g)].map(match => match[1])).size,
  'VANTA DECK page IDs must be unique.');

for (const token of ['navigator.gpu', 'inspectWebGl', 'runCpuBench', 'navigator.storage.estimate',
  'navigator.storage.persisted', 'matchMedia', 'navigator.connection', 'crypto.subtle',
  'zt-run-pc-btn', 'zt-test-pad', 'system-security-report.txt']) {
  assert.ok(source.includes(token), 'Original diagnostic feature must remain present: ' + token);
}
assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|XMLHttpRequest|fetch\s*\(/i,
  'VANTA DECK must remain a session-only local diagnostic tool.');
assert.doesNotMatch(source, /getUserMedia|getDisplayMedia|mediaDevices\.enumerateDevices/,
  'VANTA DECK must not request device capture permissions.');
assert.match(built, /listenerController: new AbortController\(\)/);
assert.match(built, /state\.listenerController\.abort\(\)/);
assert.match(built, /signal: state\.listenerController\.signal/);
assert.doesNotMatch(built, /—/);
assert.equal(pkg.scripts['check:vanta-deck-browser'], 'node scripts/verify-vanta-deck-browser.mjs');

console.log('VANTA DECK contracts passed: canonical identity and original route, full diagnostic features, no persistent writes or capture permissions, standalone lifecycle cleanup and CI script wiring.');
