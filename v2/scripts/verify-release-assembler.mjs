import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { assembleCombinedRelease } from './assemble-combined-release.mjs';

const root = await mkdtemp(path.join(os.tmpdir(), 'curioid-release-'));
const legacy = path.join(root, 'legacy');
const dist = path.join(root, 'dist');
const inventory = path.join(root, 'inventory');
await Promise.all([mkdir(legacy), mkdir(dist), mkdir(inventory)]);
try {
  await Promise.all([
    writeFile(path.join(legacy, 'index.html'), '<h1>Original CURIOID</h1>'),
    writeFile(path.join(legacy, 'duo.html'), '<h1>DUO</h1>'),
    writeFile(path.join(legacy, 'service-worker-current.js'), 'legacy-worker'),
    writeFile(path.join(legacy, 'README.md'), 'not part of public output'),
    writeFile(path.join(dist, 'index.html'), '<h1>New CURIOID 2.0</h1>'),
    writeFile(path.join(dist, 'service-worker-current.js'), 'new-transitional-worker'),
    writeFile(path.join(inventory, 'games.json'), JSON.stringify([
      { id: 'duo', legacyPath: 'duo.html' },
      { id: 'other', title: 'No direct route' },
    ])),
  ]);
  const success = await assembleCombinedRelease({ legacyRoot: legacy, destination: dist, inventoryDirectory: inventory });
  assert.equal(success.catalogueRoutes, 1);
  assert.equal(await readFile(path.join(dist, 'index.html'), 'utf8'), '<h1>New CURIOID 2.0</h1>');
  assert.equal(await readFile(path.join(dist, 'original.html'), 'utf8'), '<h1>Original CURIOID</h1>');
  assert.equal(await readFile(path.join(dist, 'service-worker-current.js'), 'utf8'), 'new-transitional-worker');
  assert.equal(await readFile(path.join(dist, 'duo.html'), 'utf8'), '<h1>DUO</h1>');
  await assert.rejects(
    () => readFile(path.join(dist, 'legacy-reference', 'nested', 'ci-only-source.html')),
    /ENOENT/,
    'The protected CI comparison checkout must never enter the deployable release.',
  );

  const missingRoot = path.join(root, 'missing');
  const missingDist = path.join(root, 'missing-dist');
  const missingInventory = path.join(root, 'missing-inventory');
  await Promise.all([mkdir(missingRoot), mkdir(missingDist), mkdir(missingInventory)]);
  await Promise.all([
    writeFile(path.join(missingRoot, 'index.html'), '<h1>Original</h1>'),
    writeFile(path.join(missingDist, 'index.html'), '<h1>New</h1>'),
    writeFile(path.join(missingDist, 'service-worker-current.js'), 'new-worker'),
    writeFile(path.join(missingInventory, 'games.json'), JSON.stringify([{ id: 'missing', legacyPath: 'missing.html' }])),
  ]);
  await assert.rejects(
    () => assembleCombinedRelease({ legacyRoot: missingRoot, destination: missingDist, inventoryDirectory: missingInventory }),
    /missing catalogue legacy route/,
  );
  assert.equal(await readFile(path.join(missingDist, 'index.html'), 'utf8'), '<h1>New</h1>');
  await assert.rejects(() => readFile(path.join(missingDist, 'original.html')));

  const reconciledRoot = path.join(root, 'reconciled');
  const reconciledDist = path.join(root, 'reconciled-dist');
  const reconciledInventory = path.join(root, 'reconciled-inventory');
  await Promise.all([mkdir(reconciledRoot), mkdir(reconciledDist), mkdir(reconciledInventory)]);
  await Promise.all([
    writeFile(path.join(reconciledRoot, 'index.html'), '<h1>Original</h1>'),
    writeFile(path.join(reconciledRoot, 'apps/duo'), 'placeholder').catch(async () => {
      await mkdir(path.join(reconciledRoot, 'apps/duo'), { recursive: true });
      await writeFile(path.join(reconciledRoot, 'apps/duo/duo-word-games.js'), 'legacy dictionary path');
    }),
    writeFile(path.join(reconciledDist, 'index.html'), '<h1>New</h1>'),
    writeFile(path.join(reconciledDist, 'service-worker-current.js'), 'new-worker'),
    writeFile(path.join(reconciledDist, 'apps/duo/duo-word-games.js'), 'standalone dictionary path'),
    writeFile(path.join(reconciledInventory, 'games.json'), JSON.stringify([{ id: 'duo', legacyPath: 'apps/duo/duo-word-games.js' }])),
  ]);
  const { createHash } = await import('node:crypto');
  const fixtureSha = bytes => createHash('sha1').update(Buffer.from('blob ' + bytes.length + '\\0')).update(bytes).digest('hex');
  const reconciled = await assembleCombinedRelease({
    legacyRoot: reconciledRoot,
    destination: reconciledDist,
    inventoryDirectory: reconciledInventory,
    explicitReconciliations: new Map([['apps/duo/duo-word-games.js', {
      sourceGitBlobSha: fixtureSha(Buffer.from('legacy dictionary path')),
      replacements: [{ from: 'legacy', to: 'standalone' }],
    }]]),
  });
  assert.equal(reconciled.reconciled, 1, 'An exact, source-verified route rewrite must be recorded as reconciled.');
  assert.equal(await readFile(path.join(reconciledDist, 'apps/duo/duo-word-games.js'), 'utf8'), 'standalone dictionary path');

  const invalidDist = path.join(root, 'invalid-reconciled-dist');
  await mkdir(invalidDist);
  await Promise.all([
    writeFile(path.join(invalidDist, 'index.html'), '<h1>New</h1>'),
    writeFile(path.join(invalidDist, 'service-worker-current.js'), 'new-worker'),
    writeFile(path.join(invalidDist, 'apps/duo/duo-word-games.js'), 'unexpected content'),
  ]);
  await assert.rejects(
    () => assembleCombinedRelease({
      legacyRoot: reconciledRoot,
      destination: invalidDist,
      inventoryDirectory: reconciledInventory,
      explicitReconciliations: new Map([['apps/duo/duo-word-games.js', {
        sourceGitBlobSha: fixtureSha(Buffer.from('legacy dictionary path')),
        replacements: [{ from: 'legacy', to: 'standalone' }],
      }]]),
    }),
    /file collisions require explicit reconciliation/,
    'A route collision that does not match the exact declared rewrite must still fail closed.',
  );

  const conflictRoot = path.join(root, 'conflict');
  const conflictDist = path.join(root, 'conflict-dist');
  const conflictInventory = path.join(root, 'conflict-inventory');
  await Promise.all([mkdir(conflictRoot), mkdir(conflictDist), mkdir(conflictInventory)]);
  await Promise.all([
    writeFile(path.join(conflictRoot, 'index.html'), '<h1>Original</h1>'),
    writeFile(path.join(conflictRoot, 'duo.html'), 'legacy duo'),
    writeFile(path.join(conflictDist, 'index.html'), '<h1>New</h1>'),
    writeFile(path.join(conflictDist, 'service-worker-current.js'), 'new-worker'),
    writeFile(path.join(conflictDist, 'duo.html'), 'different existing duo'),
    writeFile(path.join(conflictInventory, 'games.json'), JSON.stringify([{ id: 'duo', legacyPath: 'duo.html' }])),
  ]);
  await assert.rejects(
    () => assembleCombinedRelease({ legacyRoot: conflictRoot, destination: conflictDist, inventoryDirectory: conflictInventory }),
    /file collisions require explicit reconciliation/,
  );
  console.log('Combined release assembler checks passed: original route preservation, exact route-specific reconciliation, new homepage retention, legacy worker replacement, missing-route fail-closed and collision rejection.');
} finally {
  await rm(root, { recursive: true, force: true });
}