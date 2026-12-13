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
assert.equal(parsed[0]?.first.length! > 8, true);
assert.equal(parsed[0]?.test.length! > 8, true);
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
console.log('Idea Tumbler passed: legacy migration shape, older field defaults, 30-seed/64 KB bounds, nine idea methods, prototype/test copy contract and ownership allowlist.');
