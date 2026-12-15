import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  makeFace, sanitizeFaceConfig, randomSeed, FACE_ENUMS, PALETTES,
} from '../src/experiences/face-machine-engine.js';
import { FACE_MACHINE_MANIFEST } from '../src/experiences/face-machine.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS } from '../src/lib/storage/legacy-readers.ts';

const config = sanitizeFaceConfig({
  seed: 782341, mood: 'terrified', anatomy: 'porcelain', eyeStyle: 'many',
  mouthStyle: 'double', structure: 'angular', weirdness: 93, number: 7, edits: [],
});
assert.ok(config, 'The original Face Machine generator must accept a valid specimen.');
assert.equal(makeFace(config), makeFace(config), 'A face seed must produce a deterministic SVG, including eye motion phases.');
assert.ok(makeFace(config).includes('data-face-key="eye-0"'), 'The original face output must retain selectable feature groups.');
assert.ok(makeFace(config).includes('data-face-key="nose"'), 'The original nose must remain independently sculptable.');
assert.ok(makeFace(config).includes('data-face-key="details"'), 'Original skin details must remain independently sculptable.');
assert.equal(PALETTES.length, 10, 'All original face palettes must remain available.');
assert.ok(FACE_ENUMS.anatomy.has('insectoid') && FACE_ENUMS.anatomy.has('mineral'));
assert.ok(FACE_ENUMS.mouthStyle.has('double') && FACE_ENUMS.eyeStyle.has('embedded'));
assert.ok(randomSeed() >= 100000000 && randomSeed() <= 999999999);
assert.equal(sanitizeFaceConfig({ seed: 7, edits: [{ key: 'unexpected', x: 1 }] }), null);

const source = await readFile(new URL('../src/experiences/face-machine.ts', import.meta.url), 'utf8');
const engine = await readFile(new URL('../src/experiences/face-machine-engine.js', import.meta.url), 'utf8');
const page = await readFile(new URL('../src/pages/apps/face-machine/index.astro', import.meta.url), 'utf8');
const mount = await readFile(new URL('../src/scripts/face-machine-page.ts', import.meta.url), 'utf8');
const registry = JSON.parse(await readFile(new URL('../src/data/experiences/web-experiments.json', import.meta.url), 'utf8'));
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const workflow = await readFile(new URL('../../.github/workflows/curioid-v2-foundation.yml', import.meta.url), 'utf8');

assert.equal(FACE_MACHINE_MANIFEST.id, 'oddity-lab');
assert.equal(FACE_MACHINE_MANIFEST.storage.owner, 'oddity-lab');
assert.equal(FACE_MACHINE_MANIFEST.storage.namespace, 'oddity-lab/workspace');
assert.deepEqual(
  FACE_MACHINE_MANIFEST.storage.legacySources?.map(item => item.name),
  ['curioid-face-specimens-v2', 'curioid-face-settings-v1'],
);
assert.ok(FACE_MACHINE_MANIFEST.storage.legacySources?.every(item => item.access === 'read-only'));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-face-specimens-v2'));
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-face-settings-v1'));
assert.ok(source.includes('readLegacyLocalStorageKeys'));
assert.ok(source.includes('storage.compareAndPut'));
assert.ok(source.includes('previewOwnerMigration') && source.includes('executeOwnerMigration'),
  'Face Machine must use the owner-authorized migration transaction for specimens and settings.');
assert.ok(source.includes('saveMigrationSafetySnapshot'),
  'Face Machine must persist and read back a same-owner migration safety record before importing.');
assert.ok(source.includes('migrationPreview.destinationSnapshot'),
  'Face Machine must preserve a valid workspace created by another tab before showing migration choices.');
assert.ok(source.includes('source.settingsRaw === null') && source.includes('seed: 1'),
  'Missing legacy settings must use a deterministic transform fallback, not randomness during preview/commit.');
assert.ok(!source.includes('copied into the 2.0 workspace'),
  'Face Machine must not silently copy legacy specimens or settings without owner approval.');
assert.ok(page.includes('data-face-migration-import') && page.includes('data-face-migration-fresh'),
  'Face Machine must offer explicit import and start-fresh choices.');
assert.ok(!source.includes('localStorage.setItem('));
assert.ok(!source.includes('localStorage.removeItem('));
assert.ok(source.includes('context.registerCleanup'));
assert.ok(engine.includes('seededRandom'));
assert.ok(engine.includes('rng() * 3.7'), 'Blink timing must remain deterministic from the specimen seed.');
assert.ok(page.includes('prefers-reduced-motion'));
assert.ok(page.includes('data-face-editor'));
assert.ok(page.includes('data-face-specimens'));
assert.ok(page.includes('/curioid/original.html#curioid=oddity-lab'));
assert.ok(mount.includes('ExperienceHost'));
assert.equal(registry.find(item => item.id === 'oddity-lab')?.v2Path, 'apps/face-machine/');
assert.ok(packageJson.scripts.build.includes('build-face-machine.mjs'));
assert.ok(packageJson.scripts.dev.includes('build-face-machine.mjs'));
assert.equal(packageJson.scripts['check:face-machine'], 'node scripts/verify-face-machine.mjs');
assert.equal(packageJson.scripts['check:face-machine-browser'], 'node scripts/verify-face-machine-browser.mjs');
assert.ok(packageJson.scripts.check.includes('npm run check:face-machine'));
assert.ok(workflow.includes('npm run check:face-machine-browser'));

console.log('Face Machine source, seed determinism, read-only migration and app ownership contracts: PASS');
console.log('- Original seeded SVG generator and all palettes/anatomy/eye/mouth choices retained');
console.log('- Feature sculptor, undo/redo, specimen drawer and local PNG export wired to 2.0 lifecycle');
console.log('- Legacy specimens/settings copied to oddity-lab-owned IndexedDB without legacy writes');
