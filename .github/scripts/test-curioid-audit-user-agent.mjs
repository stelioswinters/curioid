#!/usr/bin/env node
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import {
  createCurioidAuditRequestHeaders,
  createCurioidAuditUserAgent,
  attachCurioidOriginRateLimitBreaker,
  persistCurioidOriginRateLimit,
} from './curioid-audit-user-agent.mjs';

const userAgent = createCurioidAuditUserAgent(
  { version: () => 'Chromium 134.0.6998.35' },
  'Production Audit'
);
assert.match(userAgent, /Chrome\/134\.0\.6998\.35/);
assert.match(userAgent, /CURIOID-Production-Audit\/1\.0/);
assert.match(userAgent, /https:\/\/curioid\.pages\.dev\//);

const headers = createCurioidAuditRequestHeaders('Route Stress', 'application/json');
assert.equal(headers.Accept, 'application/json');
assert.equal(headers['User-Agent'], 'CURIOID-Route-Stress/1.0 (+https://curioid.pages.dev/)');

assert.throws(
  () => createCurioidAuditUserAgent({ version: () => 'not-a-version' }),
  /Cannot identify the Chromium version/
);


const tempDir = mkdtempSync(path.join(os.tmpdir(), 'curioid-rate-limit-test-'));
const previousBreakerPath = process.env.CURIOID_RATE_LIMIT_BREAKER_PATH;
try {
  const breakerPath = path.join(tempDir, 'state', 'blocked.json');
  process.env.CURIOID_RATE_LIMIT_BREAKER_PATH = breakerPath;
  assert.equal(persistCurioidOriginRateLimit({
    status: 429,
    url: 'https://curioid.pages.dev/.well-known/curioid-release.json',
    cfRay: 'test-ray',
    retryAfter: null,
  }, 'unit-test'), true);
  const marker = JSON.parse(readFileSync(breakerPath, 'utf8'));
  assert.equal(marker.status, 'CURIOID_ORIGIN_RATE_LIMITED');
  assert.equal(marker.statusCode, 429);
  assert.equal(marker.cfRay, 'test-ray');
  assert.equal(marker.source, 'unit-test');
} finally {
  if (previousBreakerPath === undefined) delete process.env.CURIOID_RATE_LIMIT_BREAKER_PATH;
  else process.env.CURIOID_RATE_LIMIT_BREAKER_PATH = previousBreakerPath;
  rmSync(tempDir, { recursive: true, force: true });
}


const previousBreakerPathForBrowser = process.env.CURIOID_RATE_LIMIT_BREAKER_PATH;
try {
  const browserBreakerPath = path.join(tempDir, 'state', 'browser-blocked.json');
  process.env.CURIOID_RATE_LIMIT_BREAKER_PATH = browserBreakerPath;
  let responseListener;
  const fakeContext = { on: (event, listener) => { assert.equal(event, 'response'); responseListener = listener; } };
  attachCurioidOriginRateLimitBreaker(fakeContext);
  responseListener({
    status: () => 429,
    url: () => 'https://curioid.pages.dev/apps/example/',
    headers: () => ({ 'cf-ray': 'browser-ray', server: 'cloudflare' }),
  });
  const browserMarker = JSON.parse(readFileSync(browserBreakerPath, 'utf8'));
  assert.equal(browserMarker.cfRay, 'browser-ray');
  assert.equal(browserMarker.source, 'Playwright browser context');
} finally {
  if (previousBreakerPathForBrowser === undefined) delete process.env.CURIOID_RATE_LIMIT_BREAKER_PATH;
  else process.env.CURIOID_RATE_LIMIT_BREAKER_PATH = previousBreakerPathForBrowser;
}

console.log('CURIOID audit client identity and daily breaker unit tests passed.');
