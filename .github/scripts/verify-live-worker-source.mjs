#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';

const sourcePath = path.resolve(process.argv[2] || '.github/edge-worker/worker.js');
const sourceOnly = process.argv.includes('--source-only');
const source = fs.readFileSync(sourcePath, 'utf8');

const fingerprintMatch = source.match(/^const WORKER_SOURCE_FINGERPRINT = "([a-f0-9]{64})";\r?$/m);
assert.ok(fingerprintMatch, 'Migration Worker must declare its SHA-256 source fingerprint.');
const normalizedSource = source.replace(/^const WORKER_SOURCE_FINGERPRINT = "[a-f0-9]{64}";\r?\n/m, '');
const expectedFingerprint = createHash('sha256').update(normalizedSource, 'utf8').digest('hex');
assert.equal(fingerprintMatch[1], expectedFingerprint, 'Migration Worker fingerprint does not match the reviewed source bytes.');

for (const required of [
  'const SITE_PREFIX = "/curioid";',
  'const CANONICAL_SITE_ORIGIN = "https://curioid.pages.dev";',
  'const MIGRATION_RELEASE = "0.3.686";',
  'CURIOID_LEGACY_ORIGIN_WORKER_MIGRATION_V1',
  'Service-Worker-Allowed',
  'Response.redirect(target.href, 308)',
  'new Request(target.href, request)',
  'X-CURIOID-Worker-Source-Fingerprint'
]) {
  assert.ok(source.includes(required), 'Migration Worker is missing required behavior: ' + required);
}

for (const forbidden of [
  'PRIMARY_SITE_ORIGIN = "https://stelioswinters.com"',
  'stelioswinters.com/curioid/curioid-release.json',
  'edge-security-policy-',
  'unsafe-inline',
  'indexedDB.deleteDatabase',
  'localStorage.clear(',
  'sessionStorage.clear('
]) {
  assert.ok(!source.includes(forbidden), 'Migration Worker must not retain old-site policy or destructive storage behavior: ' + forbidden);
}

const workerMatch = source.match(/const LEGACY_MIGRATION_WORKER = String\.raw\`([\s\S]*?)\`;/);
assert.ok(workerMatch, 'Same-origin migration service-worker source is missing.');
const migrationWorkerSource = workerMatch[1];
new Script(migrationWorkerSource, { filename: 'curioid-legacy-origin-migration-sw.js' });

for (const required of [
  'CURIOID_LEGACY_ORIGIN_WORKER_MIGRATION_V1',
  'self.skipWaiting()',
  'self.clients.claim()',
  'self.registration.unregister()',
  'curioid-v2-runtime-shell-',
  'curioid-shell-v1.',
  'curioid-shell:%2Fcurioid%2F:',
  'Response.redirect(target.href, 308)'
]) {
  assert.ok(migrationWorkerSource.includes(required), 'Legacy migration service worker is missing: ' + required);
}
for (const forbidden of ['indexedDB', 'localStorage', 'sessionStorage', 'caches.delete(name)']) {
  if (forbidden === 'caches.delete(name)') {
    assert.ok(migrationWorkerSource.includes(forbidden), 'Migration worker must retire only explicit legacy shell caches.');
  } else {
    assert.ok(!migrationWorkerSource.includes(forbidden), 'Migration service worker must never modify user app data: ' + forbidden);
  }
}

if (sourceOnly) {
  console.log('Legacy-origin migration Worker source and embedded service-worker syntax verified: ' + expectedFingerprint + '.');
  process.exit(0);
}

const legacyBase = 'https://stelioswinters.com/curioid/';
const rootBase = 'https://curioid.pages.dev/';
const headers = { accept: 'text/html,application/xhtml+xml', 'sec-fetch-mode': 'navigate' };

async function request(url, options = {}) {
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), ...options });
  return response;
}

const homepage = await request(legacyBase, { headers });
assert.equal(homepage.status, 308, 'Legacy homepage must redirect permanently to the canonical Pages root.');
assert.equal(homepage.headers.get('location'), rootBase, 'Legacy homepage redirect target is not the canonical Pages root.');

const legacyAppUrl = 'https://stelioswinters.com/curioid/apps/moth-census/?view=mobile&from=legacy';
const app = await request(legacyAppUrl, { headers });
assert.equal(app.status, 308, 'Legacy app navigation must redirect permanently.');
assert.equal(app.headers.get('location'), 'https://curioid.pages.dev/apps/moth-census/?view=mobile&from=legacy',
  'Legacy app redirect must preserve the route, query string and root-relative path.');

const serviceWorkerUrl = 'https://stelioswinters.com/curioid/service-worker-current.js?release=curioid-v0.3.669';
const migrationResponse = await request(serviceWorkerUrl, { headers: { accept: 'application/javascript' } });
assert.equal(migrationResponse.status, 200, 'Legacy service-worker URL must return the migration worker.');
assert.match(migrationResponse.headers.get('content-type') || '', /javascript/i);
assert.equal(migrationResponse.headers.get('service-worker-allowed'), '/curioid/');
assert.equal(migrationResponse.headers.get('cache-control'), 'no-store, max-age=0');
assert.equal(migrationResponse.headers.get('x-curioid-worker-source-fingerprint'), expectedFingerprint);
const liveMigrationSource = await migrationResponse.text();
new Script(liveMigrationSource, { filename: 'live-curioid-legacy-migration-sw.js' });
assert.ok(liveMigrationSource.includes('CURIOID_LEGACY_ORIGIN_WORKER_MIGRATION_V1'));
assert.ok(!liveMigrationSource.includes('indexedDB') && !liveMigrationSource.includes('localStorage.clear'));

const migration = await request(legacyBase, { headers });
assert.equal(migration.headers.get('x-curioid-canonical-site'), null,
  'Navigation should redirect directly, not serve a second legacy page copy.');

console.log('Legacy-origin migration verified: redirects reach ' + rootBase +
  '; service-worker bootstrap fingerprint=' + expectedFingerprint +
  '; user storage is preserved.');
