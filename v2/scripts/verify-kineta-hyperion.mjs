import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { KINETA_HYPERION_MANIFEST, parseKinetaLegacyChampions, parseKinetaLegacyStrideRecord, validateKinetaWorkspace } from '../src/experiences/kineta-hyperion.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS } from '../src/lib/storage/legacy-readers.ts';

const genome = { hue: 188, nodes: [
  { ox: 0, oy: 0, mass: 1.5, r: 10, grip: .8 }, { ox: 22, oy: 4, mass: .9, r: 7, grip: .6 }, { ox: -18, oy: 12, mass: 1, r: 6, grip: .7 },
], springs: [{ a: 0, b: 1, rest: 24 }, { a: 0, b: 2, rest: 22 }] };
const champion = { name: 'Synthetic witness', savedAt: '2026-01-01T00:00:00.000Z', genome };
assert.equal(parseKinetaLegacyChampions(JSON.stringify([champion]))?.[0]?.genome.hue, 188);
assert.deepEqual(parseKinetaLegacyChampions(null), []);
assert.equal(parseKinetaLegacyChampions('{broken'), null);
assert.equal(parseKinetaLegacyStrideRecord('42.5'), 42.5);
assert.equal(parseKinetaLegacyStrideRecord(JSON.stringify({ best: 31.25 })), 31.25);
assert.equal(parseKinetaLegacyStrideRecord(null), 0);
assert.equal(parseKinetaLegacyStrideRecord('invalid'), null);
const sample = { format: 'curioid-kineta-hyperion', version: 1, champions: [champion], bestStrideRecord: 42.5, migrationSource: 'test' };
assert.equal(validateKinetaWorkspace(sample)?.bestStrideRecord, 42.5);
assert.equal(validateKinetaWorkspace({ ...sample, bestStrideRecord: Number.NaN }), null);
assert.equal(validateKinetaWorkspace({ ...sample, champions: [{ ...champion, genome: {} }] }), null);

assert.equal(KINETA_HYPERION_MANIFEST.id, 'kineta-hyperion');
assert.equal(KINETA_HYPERION_MANIFEST.storage.owner, 'kineta-hyperion');
assert.equal(KINETA_HYPERION_MANIFEST.storage.namespace, 'kineta-hyperion/workspace');
assert.deepEqual(KINETA_HYPERION_MANIFEST.storage.legacySources?.map(item => item.name),
  ['kineta-hyperion-champions-v1', 'kineta-hyperion-stride-record']);
assert.ok(KINETA_HYPERION_MANIFEST.storage.legacySources?.every(item => item.access === 'read-only'));
for (const key of ['kineta-hyperion-champions-v1', 'kineta-hyperion-stride-record']) assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key));

const engine = await readFile(new URL('../src/experiences/kineta-hyperion-engine.js', import.meta.url), 'utf8');
const moduleSource = await readFile(new URL('../src/experiences/kineta-hyperion.ts', import.meta.url), 'utf8');
const page = await readFile(new URL('../src/pages/apps/kineta-hyperion/index.astro', import.meta.url), 'utf8');
const mount = await readFile(new URL('../src/scripts/kineta-hyperion-page.ts', import.meta.url), 'utf8');
const registry = JSON.parse(await readFile(new URL('../src/data/experiences/web-experiments.json', import.meta.url), 'utf8'));
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const workflow = await readFile(new URL('../../.github/workflows/curioid-v2-foundation.yml', import.meta.url), 'utf8');
assert.ok(engine.includes('if (!canvas) return { pause() {}, resume() {}, dispose() {} };'),
  'KINETA must return the same lifecycle-controller shape when its canvas is absent.');
assert.ok(engine.includes('FIXED_DT = 1 / 60') && engine.includes('steps < 8'));
assert.ok(engine.includes('ECO_GRID_CELL_SIZE') && engine.includes('IntersectionObserver') && engine.includes('ResizeObserver'));
assert.ok(engine.includes('data-kmode="ecosystem"') && engine.includes('data-kmode="life"') && engine.includes('data-kmode="particles"'));
assert.ok(moduleSource.includes('readLegacyLocalStorageKeys') && moduleSource.includes('storage.compareAndPut') && moduleSource.includes('context.registerCleanup'));
assert.ok(moduleSource.includes('previewOwnerMigration') && moduleSource.includes('executeOwnerMigration'),
  'KINETA must use the owner-authorized migration transaction for champions and Stride Trial records.');
assert.ok(moduleSource.includes('saveKinetaSafetySnapshot'),
  'KINETA must persist and read back a same-owner migration safety record before importing.');
assert.ok(moduleSource.includes('migrationPreview.destinationSnapshot'),
  'KINETA must preserve a workspace created by another tab before showing migration choices.');
assert.ok(!moduleSource.includes('copied into the CURIOID workspace'),
  'KINETA must not silently copy legacy champions or Stride Trial records.');
assert.ok(page.includes('data-kineta-migration-import') && page.includes('data-kineta-migration-fresh'),
  'KINETA must offer explicit import and start-fresh choices.');
assert.ok(!moduleSource.includes('localStorage.setItem(') && !moduleSource.includes('localStorage.removeItem('));
assert.ok(page.includes('data-experience-root') && page.includes('original.html#curioid=kineta-hyperion') && page.includes('generated/kineta-hyperion.js'));
assert.ok(mount.includes('ExperienceHost'));
assert.equal(registry.find(item => item.id === 'kineta-hyperion')?.v2Path, 'apps/kineta-hyperion/');
assert.ok(packageJson.scripts.build.includes('build-kineta-hyperion.mjs') && packageJson.scripts.dev.includes('build-kineta-hyperion.mjs'));
assert.equal(packageJson.scripts['build:kineta-hyperion'], 'node scripts/build-kineta-hyperion.mjs');
assert.equal(packageJson.scripts['check:kineta-hyperion'], 'node --experimental-strip-types scripts/verify-kineta-hyperion.mjs');
assert.equal(packageJson.scripts['check:kineta-hyperion-browser'], 'node scripts/verify-kineta-hyperion-browser.mjs');
assert.ok(packageJson.scripts.check.includes('npm run check:kineta-hyperion') && workflow.includes('npm run check:kineta-hyperion-browser'));
console.log('KINETA source, six-mode preservation, ownership and migration contracts: PASS');
console.log('- Fixed-step simulation, adaptive budgets, spatial indexing and visibility suspension preserved');
console.log('- Champions and Stride Trial records migrate read-only into the KINETA-owned workspace');
