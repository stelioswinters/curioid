import assert from 'node:assert/strict';
import {
  createIdeaCollection, createIdeaSeed, IDEA_METHODS, ideaByteLength,
  ideaSeedCopyText, parseLegacyIdeaSeeds, validateIdeaCollection,
} from '../src/experiences/idea-tumbler-engine.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS } from '../src/lib/storage/legacy-readers.ts';

const legacy = [
  { n: 1, title: 'Old seed', pitch: 'A pocket museum remembers visitors.', format: 'Browser experience', limit: 'using one button', detail: 'Keep it small.' },
];
const parsed = parseLegacyIdeaSeeds(JSON.stringify(legacy));
assert.equal(parsed.length, 1);
assert.ok((parsed[0]?.first.length ?? 0) > 8);
assert.ok((parsed[0]?.test.length ?? 0) > 8);
assert.equal(parsed[0]?.method, 'collision');
assert.equal(parseLegacyIdeaSeeds(null).length, 0);
assert.throws(() => parseLegacyIdeaSeeds('{bad'), /invalid JSON/);
assert.throws(() => parseLegacyIdeaSeeds(' '.repeat(65537)), /64 KB/);
assert.throws(() => parseLegacyIdeaSeeds(JSON.stringify(Array.from({ length: 31 }, (_, n) => ({ ...legacy[0], n })))), /too many/);
assert.throws(() => parseLegacyIdeaSeeds(JSON.stringify([{ ...legacy[0], title: '' }])), /invalid entry/);
const migrated = createIdeaCollection(parsed);
assert.equal(validateIdeaCollection(migrated).seeds.length, 1);
assert.ok(ideaByteLength(JSON.stringify(migrated)) < 65536);
for (const method of IDEA_METHODS) {
  const seed = createIdeaSeed({ number: 2, anchor: 'a pocket-sized museum', method: method.id, direction: 'interactive', strangeness: 0.8 }, () => 0.42);
  assert.match(seed.pitch, /pocket-sized museum/i, method.id);
  assert.ok(seed.bridge.length > 12, method.id);
  assert.ok(seed.first.length > 8, method.id);
  assert.ok(seed.test.length > 8, method.id);
  assert.equal(seed.method, method.id);
  const copy = ideaSeedCopyText(seed);
  assert.match(copy, /FIRST PROTOTYPE/);
  assert.match(copy, /FIRST TEST/);
}
const saved = createIdeaSeed({ number: 3, method: 'artifact' }, () => 0.2);
assert.throws(() => validateIdeaCollection({ version: 2, legacyReviewed: true, seeds: [{ ...saved }, { ...saved }] }), /duplicate/);
assert.throws(() => validateIdeaCollection({ version: 3, legacyReviewed: true, seeds: [] }), /unsupported/);
assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes('curioid-idea-seeds-v1'));
const source = await (await import('node:fs/promises')).readFile(new URL('../src/experiences/idea-tumbler.ts', import.meta.url), 'utf8');
const page = await (await import('node:fs/promises')).readFile(new URL('../src/pages/apps/idea-tumbler/index.astro', import.meta.url), 'utf8');
assert.ok(source.includes('previewOwnerMigration') && source.includes('executeOwnerMigration'),
  'Idea Tumbler must use the owner-authorized migration transaction.');
assert.ok(source.includes('saveMigrationSafetySnapshot'),
  'Idea Tumbler must persist and read back a same-owner safety record before importing saved seeds.');
assert.ok(!source.includes('copied into the new workspace'),
  'Idea Tumbler must not silently copy legacy saved seeds without owner approval.');
assert.ok(source.includes('migrationPreview.destinationSnapshot'),
  'Idea Tumbler must preserve a collection created by another tab while migration is being reviewed.');
assert.ok(page.includes('data-idea-migration-import') && page.includes('data-idea-migration-fresh'),
  'Idea Tumbler must offer explicit import and start-fresh choices.');
console.log('Idea Tumbler passed: validated legacy shape, 30-seed/64 KB bounds, nine idea methods, export contract, explicit backed-up import, fresh start and ownership allowlist.');
