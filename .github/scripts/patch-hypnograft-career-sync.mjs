#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const root = path.resolve(process.argv[2] || 'website/hypnograft');
const appPath = path.join(root, 'app.js');
const swPath = path.join(root, 'sw.js');
const indexPath = path.join(root, 'index.html');
const syncPath = path.join(root, 'studio-career-sync.mjs');
for (const file of [appPath, swPath, indexPath, syncPath]) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error('Required HYPNOGRAFT Career Suite synchronization file is missing: ' + file);
  }
}

const marker = 'CURIOID_HYPNOGRAFT_CAREER_SYNC_INLINE_V1';
const originalApp = fs.readFileSync(appPath, 'utf8');
const originalSw = fs.readFileSync(swPath, 'utf8');
const originalIndex = fs.readFileSync(indexPath, 'utf8');
const helperSource = fs.readFileSync(syncPath, 'utf8')
  .replace(/^export\s+function\s+/gm, 'function ')
  .trim();
const importLine = "import {isCareerOnlyWorkspaceUpdate,mergeRemoteCareerIntoLocalStudioProject} from './studio-career-sync.mjs';";
const anchor = 'const isHypnograftSourceReference=';
let app = originalApp;
if (!app.includes(marker)) {
  assert.equal(app.split(importLine).length - 1, 1,
    'Expected exactly one static import of studio-career-sync.mjs in app.js.');
  assert.equal(app.split(anchor).length - 1, 1,
    'Expected exactly one HYPNOGRAFT source-reference insertion point.');
  app = app.replace(importLine, '/* ' + marker + ': merged into the verified app entry to avoid an extra challenged module request. */');
  app = app.replace(anchor, helperSource + '\n\n' + anchor);
} else {
  assert.ok(app.includes('function isCareerOnlyWorkspaceUpdate(') &&
    app.includes('function mergeRemoteCareerIntoLocalStudioProject('),
    'Inline Career Suite helpers are incomplete.');
  assert.ok(!app.includes("from './studio-career-sync.mjs'"),
    'The obsolete separate module import is still present.');
}

const appHash = createHash('sha256').update(app, 'utf8').digest('hex');
const appIntegrity = 'sha384-' + createHash('sha384').update(app, 'utf8').digest('base64');
let sw = originalSw;
const oldAppHash = sw.match(/("app\.js"\s*:\s*")([a-f0-9]{64})(")/);
assert.ok(oldAppHash, 'Service-worker asset hash for app.js is missing.');
sw = sw.replace(oldAppHash[0], oldAppHash[1] + appHash + oldAppHash[3]);
const syncHashEntry = sw.match(/^\s*"studio-career-sync\.mjs"\s*:\s*"[a-f0-9]{64}",?\s*\r?\n/m);
assert.ok(syncHashEntry, 'Service-worker asset hash for studio-career-sync.mjs is missing.');
sw = sw.replace(syncHashEntry[0], '');
assert.ok(!sw.includes('studio-career-sync.mjs'), 'The retired standalone module remains in the offline asset manifest.');

const scriptTags = [...originalIndex.matchAll(/<script\b[^>]*\bsrc=["']app\.js["'][^>]*>/gi)];
assert.equal(scriptTags.length, 1, 'Expected exactly one app.js module script in the HYPNOGRAFT document.');
const oldTag = scriptTags[0][0];
const integrityMatches = [...oldTag.matchAll(/\bintegrity=["']([^"']+)["']/gi)];
assert.equal(integrityMatches.length, 1, 'HYPNOGRAFT app.js must have exactly one SRI integrity attribute.');
const newTag = oldTag.replace(/\bintegrity=(["'])[^"']+\1/i, 'integrity="' + appIntegrity + '"');
const index = originalIndex.replace(oldTag, newTag);
assert.ok(index.includes('integrity="' + appIntegrity + '"'), 'HYPNOGRAFT app.js SRI was not updated.');

// The protected source package remains 30 files. Its offline asset manifest
// now intentionally contains 28 assets instead of 29 because the sync helper
// is inlined into app.js and no longer needs a separate cached response.
const builderPath = path.resolve(root, '../v2/scripts/build-hypnograft.mjs');
assert.ok(fs.existsSync(builderPath), 'HYPNOGRAFT package builder is missing: ' + builderPath);
let builder = fs.readFileSync(builderPath, 'utf8');
const integrityCountPattern = /(assert\.(?:equal|strictEqual)\s*\([\s\S]{0,300}?),\s*29,\s*(['"])All 29 offline shell assets must have integrity pins\.\2\)/;
const integrityCountMatches = builder.match(integrityCountPattern);
if (integrityCountMatches) {
  builder = builder.replace(integrityCountPattern, (_match, prefix, quote) =>
    prefix + ', 28, ' + quote + 'All 28 offline shell assets must have integrity pins.' + quote + ')',
  );
} else {
  assert.ok(builder.includes('All 28 offline shell assets must have integrity pins.'),
    'Expected the original 29-asset integrity assertion exactly once, or an already-patched 28-asset assertion.');
}
assert.ok(builder.includes('All 28 offline shell assets must have integrity pins.'),
  'HYPNOGRAFT package builder still expects 29 offline assets.');


// Exercise the exact helpers that will be inlined. The merge may update career
// fields and updatedAt only; unrelated local project edits must be preserved.
const testContext = {};
vm.runInNewContext(helperSource + '\nthis.isCareerOnlyWorkspaceUpdate=isCareerOnlyWorkspaceUpdate; this.mergeRemoteCareerIntoLocalStudioProject=mergeRemoteCareerIntoLocalStudioProject;', testContext, { timeout: 1000 });
const baseline = [
  { id: 'studio-a', title: 'Baseline title', notes: 'Baseline notes', career: null, updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'studio-b', title: 'Untouched project', career: null, updatedAt: '2026-01-01T00:00:00.000Z' },
];
const remoteCareerUpdate = JSON.parse(JSON.stringify(baseline));
remoteCareerUpdate[0].career = { brief: { name: 'Updated brief' } };
remoteCareerUpdate[0].updatedAt = '2026-01-02T00:00:00.000Z';
assert.equal(testContext.isCareerOnlyWorkspaceUpdate(baseline, remoteCareerUpdate, 'studio-a'), true,
  'Career-only project updates must be mergeable.');
const unrelatedUpdate = JSON.parse(JSON.stringify(remoteCareerUpdate));
unrelatedUpdate[0].title = 'Concurrent title change';
assert.equal(testContext.isCareerOnlyWorkspaceUpdate(baseline, unrelatedUpdate, 'studio-a'), false,
  'Unrelated changes to the active project must be rejected.');
const otherProjectUpdate = JSON.parse(JSON.stringify(remoteCareerUpdate));
otherProjectUpdate[1].notes = 'Concurrent edit to another project';
assert.equal(testContext.isCareerOnlyWorkspaceUpdate(baseline, otherProjectUpdate, 'studio-a'), false,
  'Changes to another project must be rejected.');
const merged = testContext.mergeRemoteCareerIntoLocalStudioProject(
  { id: 'studio-a', title: 'Unsaved local title', notes: 'Unsaved local notes', career: null, updatedAt: 'local-time' },
  remoteCareerUpdate[0],
);
assert.equal(merged.title, 'Unsaved local title', 'The local unsaved title must be preserved.');
assert.equal(merged.notes, 'Unsaved local notes', 'The local unsaved notes must be preserved.');
assert.deepEqual(JSON.parse(JSON.stringify(merged.career)), { brief: { name: 'Updated brief' } });
assert.equal(merged.updatedAt, '2026-01-02T00:00:00.000Z');
assert.equal(testContext.mergeRemoteCareerIntoLocalStudioProject({id:'studio-a'}, {id:'studio-b'}), null,
  'Mismatched projects must not be merged.');

// Write only after all transformations and in-memory regression tests pass.
fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(swPath, sw, 'utf8');
fs.writeFileSync(indexPath, index, 'utf8');
fs.writeFileSync(builderPath, builder, 'utf8');
// Keep the original module in the protected 30-file source package for
// rollback/forensics. It is no longer imported or fetched by the offline worker.

// Read-back integrity checks for every modified surface.
const readApp = fs.readFileSync(appPath, 'utf8');
const readSw = fs.readFileSync(swPath, 'utf8');
const readIndex = fs.readFileSync(indexPath, 'utf8');
assert.ok(readApp.includes(marker) && !readApp.includes("from './studio-career-sync.mjs'"));
assert.ok(readSw.includes('"app.js": "' + appHash + '"') && !readSw.includes('studio-career-sync.mjs'));
assert.ok(readIndex.includes('integrity="' + appIntegrity + '"'));
assert.ok(fs.existsSync(syncPath), 'The protected HYPNOGRAFT 30-file source package must retain its rollback copy.');
assert.ok(fs.readFileSync(builderPath, 'utf8').includes('All 28 offline shell assets must have integrity pins.'));
console.log('HYPNOGRAFT Career Suite sync patched: 1 fewer runtime module request; original source module retained for rollback; 28 offline assets pinned; app.js SHA-256=' + appHash + '; app.js SRI=' + appIntegrity + '.');
console.log('Verified Career Suite conflict self-tests: career-only merge PASS; concurrent title rejection PASS; other-project edit rejection PASS; unsaved local fields preserved PASS; mismatched project rejection PASS.');
console.log('Updated the embedded offline worker hash manifest; removed the separate studio-career-sync.mjs cache dependency.');
