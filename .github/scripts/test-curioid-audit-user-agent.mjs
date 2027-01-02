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
    curioidEdgePolicy: 'v1',
    curioidEdgePolicyRevision: 'release-commit',
  }, 'unit-test'), true);
  const marker = JSON.parse(readFileSync(breakerPath, 'utf8'));
  assert.equal(marker.status, 'CURIOID_ORIGIN_RATE_LIMITED');
  assert.equal(marker.statusCode, 429);
  assert.equal(marker.cfRay, 'test-ray');
  assert.equal(marker.source, 'unit-test');
  assert.equal(marker.curioidEdgePolicy, 'v1');
  assert.equal(marker.curioidEdgePolicyRevision, 'release-commit');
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
    headers: () => ({ 'cf-ray': 'browser-ray', server: 'cloudflare', 'x-curioid-edge-policy': 'v1', 'x-curioid-edge-policy-revision': 'browser-release' }),
  });
  const browserMarker = JSON.parse(readFileSync(browserBreakerPath, 'utf8'));
  assert.equal(browserMarker.cfRay, 'browser-ray');
  assert.equal(browserMarker.source, 'Playwright browser context');
  assert.equal(browserMarker.curioidEdgePolicy, 'v1');
  assert.equal(browserMarker.curioidEdgePolicyRevision, 'browser-release');
} finally {
  if (previousBreakerPathForBrowser === undefined) delete process.env.CURIOID_RATE_LIMIT_BREAKER_PATH;
  else process.env.CURIOID_RATE_LIMIT_BREAKER_PATH = previousBreakerPathForBrowser;
}


const workflowRoot = path.resolve('.github/workflows');
const liveWorkflowNames = [
  'production-session-diagnostics.yml',
  'live-app-entry-audit.yml',
  'pages-direct-release.yml',
];
for (const name of liveWorkflowNames) {
  const workflow = readFileSync(path.join(workflowRoot, name), 'utf8');
  assert.match(workflow, /curioid-live-origin-429-v1-\$\(date -u \+%Y%m%d\)/, name + ' must use the shared UTC-day cache key');
  assert.match(workflow, /actions\/cache\/restore@v5/, name + ' must restore the shared blocker before probing');
  assert.match(workflow, /actions\/cache\/save@v5/, name + ' must persist a newly observed 429');
  assert.match(workflow, /production-origin-rate-limit\/blocked\.json/, name + ' must use the shared sentinel path');
  assert.match(workflow, /confirm_rate_limit_cooldown_complete/, name + ' must expose deliberate manual cooldown override');
  assert.match(workflow, /curioid-live-production-origin-audits/, name + ' must share the serialized origin lock');
  assert.match(workflow, /steps\.origin-breaker\.outputs\.cache-hit == 'true'/, name + ' must stop after a cached 429');
}
const pagesWorkflow = readFileSync(path.join(workflowRoot, 'pages-direct-release.yml'), 'utf8');
const pagesDeployIndex = pagesWorkflow.indexOf('  deploy-production:');
assert.ok(pagesDeployIndex >= 0);
const restoreIndex = pagesWorkflow.indexOf('actions/cache/restore@v5');
assert.ok(restoreIndex > pagesDeployIndex, 'Pages cache guard must run in deploy-production, not the independent artifact build job.');

console.log('CURIOID audit identity, persistent breaker and workflow guard tests passed.');
