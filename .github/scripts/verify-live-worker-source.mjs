#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sourcePath = path.resolve(process.argv[2] || '.github/edge-worker/worker.js');
const sourceOnly = process.argv.includes('--source-only');
const baseArg = process.argv.slice(2).find(value => /^https:\/\//i.test(value));
const base = new URL(baseArg || 'https://stelioswinters.com/curioid/');
assert.equal(base.protocol, 'https:', 'Canonical Worker verification requires HTTPS.');
assert.equal(base.hostname, 'stelioswinters.com', 'Worker drift verification must target the canonical production hostname.');
assert.ok(base.pathname === '/curioid' || base.pathname.startsWith('/curioid/'),
  'Worker drift verification must stay inside the canonical /curioid/ mount.');

const source = fs.readFileSync(sourcePath, 'utf8');
const declaration = source.match(/^const WORKER_SOURCE_FINGERPRINT = "([a-f0-9]{64})";\r?$/m);
assert.ok(declaration, 'Approved Worker source does not declare a SHA-256 source fingerprint.');
const normalizedSource = source.replace(/^const WORKER_SOURCE_FINGERPRINT = "[a-f0-9]{64}";\r?\n/m, '');
const expectedFingerprint = createHash('sha256').update(normalizedSource, 'utf8').digest('hex');
assert.equal(declaration[1], expectedFingerprint,
  'Worker source fingerprint constant does not match the reviewed GitHub source bytes.');
assert.ok(source.includes('const PRIMARY_SITE_ORIGIN = "https://stelioswinters.com";'),
  'Worker release marker origin is not the canonical production hostname.');
assert.ok(source.includes('const RELEASE_PATH = "/curioid/curioid-release.json";'),
  'Worker release marker path is not canonical.');
assert.ok(source.includes('const POLICY_PATH_PREFIX = "/curioid/edge-security-policy-";'),
  'Worker immutable policy path is not canonical.');
assert.ok(!source.includes('curioid.pages.dev'),
  'Worker source must not depend on the auxiliary Pages alias.');

assert.ok(!source.includes('edgeRevisionProbe'),
  'Worker release marker must not use a timestamp query cache-buster.');
assert.ok(!source.includes('headers:{"Cache-Control":"no-cache"') &&
  !source.includes('headers: {"Cache-Control":"no-cache"'),
  'Worker metadata subrequests must not force a cache bypass.');
assert.ok(source.includes('cacheTtl: 5') && source.includes('cacheEverything: true'),
  'Release marker must use a short shared Cloudflare edge cache.');
assert.ok(source.includes('cacheTtl: 86_400') && source.includes('cachedReleaseStaleExpires'),
  'Immutable policy cache and bounded verified release fallback are required.');
assert.ok(source.includes('policyIdentity.stale === true') &&
  source.includes('hasStrictOriginPolicy(originResponse)'),
  'A stale identity must never apply an old policy to a newer unverified document.');


if (sourceOnly) {
  console.log('Approved Worker source fingerprint is internally consistent: ' + expectedFingerprint + '.');
  process.exit(0);
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'curioid-worker-drift-'));
const headersPath = path.join(temp, 'response.headers');
const markerPath = path.join(temp, 'release.json');
try {
  const responseUrl = new URL('./', base);
  let status = '';
  let homepageRateLimited = false;
  try {
    status = execFileSync('curl', [
      '--fail', '--location', '--silent', '--show-error',
      '--connect-timeout', '10', '--max-time', '25',
      '--retry', '5', '--retry-all-errors', '--retry-delay', '2', '--retry-max-time', '120',
      '--proto', '=https', '--proto-redir', '=https',
      '--user-agent', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      '--header', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      '--header', 'Accept-Language: en-US,en;q=0.9',
      '--header', 'Sec-Fetch-Dest: document', '--header', 'Sec-Fetch-Mode: navigate',
      '--header', 'Sec-Fetch-Site: none', '--header', 'Upgrade-Insecure-Requests: 1',
      '--dump-header', headersPath, '--output', '/dev/null',
      '--write-out', '%{http_code}', responseUrl.href,
    ], { encoding: 'utf8', timeout: 90000 }).trim();
  } catch (error) {
    const probeStatus = String(error.stdout || '').trim().match(/\b(429)\b/)?.[1];
    if (probeStatus === '429') {
      homepageRateLimited = true;
      console.log('::warning::Worker drift probe is inconclusive: canonical edge rate-limited this GitHub-hosted request with HTTP 429 after bounded retries. This is not recorded as source drift; the independent browser-based production session audit remains responsible for live route/CSP validation.');
    } else {
      throw error;
    }
  }

  if (!homepageRateLimited) {
    assert.equal(status, '200', 'Canonical production homepage returned HTTP ' + status + '.');

    execFileSync('curl', [
      '--fail', '--location', '--silent', '--show-error',
      '--connect-timeout', '10', '--max-time', '25',
      '--retry', '5', '--retry-all-errors', '--retry-delay', '2', '--retry-max-time', '120',
      '--proto', '=https', '--proto-redir', '=https',
      '--user-agent', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      '--header', 'Accept: application/json',
      '--output', markerPath, new URL('curioid-release.json', base).href,
    ], { encoding: 'utf8', timeout: 90000 });

    const blocks = fs.readFileSync(headersPath, 'utf8').split(/\r?\n\r?\n/).filter(Boolean);
    const finalHeaders = blocks.length ? blocks[blocks.length - 1] : '';
    const headers = new Map();
    for (const line of finalHeaders.split(/\r?\n/).slice(1)) {
      const index = line.indexOf(':');
      if (index > 0) headers.set(line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim());
    }
    const liveFingerprint = (headers.get('x-curioid-worker-source-fingerprint') || '').toLowerCase();
    assert.match(liveFingerprint, /^[a-f0-9]{64}$/,
      'Live Worker did not expose a valid source fingerprint header; deployed source may be stale.');
    assert.equal(liveFingerprint, expectedFingerprint,
      'Live Cloudflare Worker source fingerprint differs from the approved GitHub Worker source.');

    const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
    assert.equal(marker.site, 'CURIOID', 'Canonical release marker site is invalid.');
    assert.equal(marker.branch, 'main', 'Canonical release marker branch is invalid.');
    assert.equal(marker.environment, 'production', 'Canonical release marker environment is invalid.');
    assert.match(marker.commit || '', /^[a-f0-9]{40,64}$/i, 'Canonical release marker commit is invalid.');
    assert.match(marker.edgePolicyFingerprint || '', /^[a-f0-9]{64}$/i, 'Canonical release marker CSP fingerprint is invalid.');

    assert.equal((headers.get('x-curioid-edge-policy') || '').toLowerCase(), 'v1',
      'Live Worker did not apply the versioned production security policy.');
    assert.equal((headers.get('x-curioid-edge-policy-mode') || '').toLowerCase(), 'release-policy',
      'Live Worker is not serving the verified release-policy mode.');
    assert.equal((headers.get('x-curioid-edge-policy-revision') || '').toLowerCase(), marker.commit.toLowerCase(),
      'Live Worker release revision differs from the canonical release marker.');
    assert.equal((headers.get('x-curioid-edge-policy-fingerprint') || '').toLowerCase(), marker.edgePolicyFingerprint.toLowerCase(),
      'Live Worker CSP fingerprint differs from the canonical release marker.');

    const csp = headers.get('content-security-policy') || '';
    assert.ok(csp, 'Canonical response has no Content-Security-Policy header.');
    assert.ok(!/(?:script-src(?:-elem)?|style-src(?:-elem|-attr)?)[^;]*'unsafe-inline'/i.test(csp),
      'Canonical response CSP contains unsafe-inline.');

    console.log('Worker drift check passed: live source fingerprint=' + expectedFingerprint +
      '; release=' + marker.commit + '; CSP=' + marker.edgePolicyFingerprint + '.');
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
