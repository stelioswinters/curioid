import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [source, built, module, page, registryText, rolesText, packageText, builder] = await Promise.all([
  read('../../apps/audio/dark-looper-app.js'),
  read('../public/dark-looper-app.js'),
  read('../src/experiences/dark-looper.ts'),
  read('../src/pages/apps/dark-looper/index.astro'),
  read('../src/data/experiences/listen.json'),
  read('../src/data/presentation-roles.json'),
  read('../package.json'),
  read('./build-dark-looper.mjs'),
]);
const registry = JSON.parse(registryText), roles = JSON.parse(rolesText), pkg = JSON.parse(packageText);
const experience = registry.find(item => item.id === 'dark-looper');
assert.ok(experience, 'The stable D4RK L00P3R ID must remain in the canonical audio category.');
assert.equal(experience.v2Path, 'apps/dark-looper/');
assert.equal(roles.experienceRoles['dark-looper'], 'standalone');
assert.match(module, /id: 'dark-looper'/);
assert.match(module, /version: '2\.1\.0'/);
assert.match(module, /music-audio-apps\.html#studio-looper/);
assert.match(module, /dark-looper-app\.js/);
assert.match(module, /context\.registerCleanup/);
assert.match(module, /curioid-app-dispose/);
assert.match(module, /AudioContext/);
assert.match(page, /data-experience-root/);
assert.match(page, /id="studio-looper"/);
assert.match(page, /id="padsGrid"/);
assert.match(page, /id="loopToggle"/);
assert.match(page, /Original edition/);
assert.match(page, /Back to discovery/);
assert.match(page, /prefers-reduced-motion/);
assert.match(source, /soundModal\.style\.setProperty\('display', 'grid', 'important'\)/,
  'The sound picker must explicitly become visible when opened.');
assert.match(source, /soundModal\.style\.setProperty\('display', 'none', 'important'\)/,
  'The sound picker must become hidden when closed.');
assert.match(source, /recPopup\.style\.setProperty\('display', 'grid', 'important'\)/,
  'The recording-finished dialog must explicitly become visible.');
assert.match(source, /recPopup\.style\.setProperty\('display', 'none', 'important'\)/,
  'The recording-finished dialog must become hidden after its action.');
assert.equal((page.match(/\bid="/g) || []).length, new Set([...page.matchAll(/\bid="([^"]+)"/g)].map(match => match[1])).size,
  'D4RK L00P3R route IDs must be unique.');

const soundLibrary = source.slice(source.indexOf('const soundLibrary = ['), source.indexOf('const padAssignments = ['));
assert.ok((soundLibrary.match(/category:/g) || []).length >= 35, 'The expanded sound library must remain intact.');
for (const token of ['const padAssignments = [', 'STEPS_PER_BAR = 16', 'isRecording = true',
  'AudioContextClass', 'createMediaStreamDestination', 'new MediaRecorder',
  'loopToggle', 'tempoSlider', 'modalSelectBtn', 'curioid-app-dispose']) {
  assert.ok(source.includes(token), 'Original groove-box contract must remain present: ' + token);
}
assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|XMLHttpRequest|fetch\s*\(/i,
  'D4RK L00P3R must remain a session-only local audio tool.');
assert.doesNotMatch(source, /getUserMedia|getDisplayMedia|mediaDevices\.enumerateDevices/,
  'D4RK L00P3R must not request microphone or screen capture permissions.');
assert.match(built, /\$\$\('\.sound-item-row', soundListContainer\)\.forEach/,
  'The sound selection list must use a multi-element query.');
assert.doesNotMatch(built, /(^|[^$])\$\('\.sound-item-row',\s*soundListContainer\)\.forEach/,
  'The legacy single-element query must not remain in the generated sound list.');
assert.match(built, /const appListenerController = new AbortController\(\)/,
  'The generated engine must own an abort controller for its listeners.');
assert.match(built, /const listen = \(target, type, listener, options\) =>/,
  'App listeners must be registered through the lifecycle-scoped helper.');
assert.ok((built.match(/\blisten\(/g) || []).length >= 18,
  'Original and dynamically-created UI listeners must be lifecycle-bound.');
assert.match(built, /appListenerController\.abort\(\)/,
  'Disposal must remove all app-owned event listeners.');
assert.match(built, /delete window\.__curioidDarkLooperAudio/,
  'Disposal must release the shared audio-context handle.');
assert.doesNotMatch(built, /EventTarget\.prototype\.addEventListener/,
  'The app must not monkey-patch the page-wide event target prototype.');
assert.doesNotMatch(builder, /thisIsNotExpected|placeholder/,
  'The build adapter must not contain placeholder assertions.');
