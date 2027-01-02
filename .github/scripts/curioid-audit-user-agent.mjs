#!/usr/bin/env node
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * Truthful, stable identity for automated Chromium checks against GitHub Pages.
 * Includes the real Chromium build and a descriptive CURIOID client token.
 * This identifies the test client; it does not skip, weaken, or bypass edge controls.
 * Keep this helper's version parsing covered by test-curioid-audit-user-agent.mjs.
 */
export function createCurioidAuditUserAgent(browser, purpose = 'Production-Audit') {
  const version = String(browser?.version?.() || '').match(/\d+(?:\.\d+){1,3}/)?.[0];
  if (!version) throw new Error('Cannot identify the Chromium version for the CURIOID audit client.');

  const label = String(purpose || 'Production-Audit')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'Production-Audit';

  return 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/' + version + ' Safari/537.36 ' +
    'CURIOID-' + label + '/1.0 (+https://stelioswinters.github.io/)';
}

export function createCurioidAuditRequestHeaders(purpose = 'Production-Audit', accept = '*/*') {
  const label = String(purpose || 'Production-Audit')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'Production-Audit';
  return {
    Accept: accept,
    'User-Agent': 'CURIOID-' + label + '/1.0 (+https://stelioswinters.github.io/)',
  };
}

/**
 * Persist a compact 429 sentinel for the current workflow run. Shared GitHub
 * Actions cache stores it for the UTC day so later workflows stop before
 * contacting the public Pages origin again.
 */
export function persistCurioidOriginRateLimit(evidence, source = 'production audit') {
  const target = process.env.CURIOID_RATE_LIMIT_BREAKER_PATH;
  if (!target) return false;

  const file = path.resolve(process.cwd(), target);
  mkdirSync(path.dirname(file), { recursive: true });
  const record = {
    status: 'CURIOID_ORIGIN_RATE_LIMITED',
    detectedAt: new Date().toISOString(),
    source: String(source).slice(0, 120),
    statusCode: Number(evidence?.status || 429),
    url: String(evidence?.url || '').slice(0, 1024),
    retryAfter: evidence?.retryAfter || null,
    cfRay: evidence?.cfRay || null,
    server: evidence?.server || null,
    cfErrorType: evidence?.cfErrorType || null,
    cfErrorOrigin: evidence?.cfErrorOrigin || null,
    curioidEdgePolicy: evidence?.curioidEdgePolicy || null,
    curioidEdgePolicyRevision: evidence?.curioidEdgePolicyRevision || null,
    curioidEdgePolicyFingerprint: evidence?.curioidEdgePolicyFingerprint || null,
    curioidEdgeFailure: evidence?.curioidEdgeFailure || null,
  };
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 });
  return true;
}

/**
 * Attach the persistent rate-limit breaker to any Playwright browser context.
 * It only records same-origin HTTP 429 responses; it never changes the request.
 */
export function attachCurioidOriginRateLimitBreaker(context, origin = 'https://stelioswinters.github.io') {
  if (!context || typeof context.on !== 'function') {
    throw new TypeError('A Playwright BrowserContext is required for the CURIOID rate-limit breaker.');
  }
  context.on('response', response => {
    try {
      if (response.status() !== 429) return;
      const url = new URL(response.url());
      if (url.origin !== origin) return;
      const headers = response.headers();
      persistCurioidOriginRateLimit({
        status: 429,
        url: url.href,
        retryAfter: headers['retry-after'] || null,
        cfRay: headers['cf-ray'] || null,
        server: headers.server || null,
        cfErrorType: headers['cf-error-type'] || null,
        cfErrorOrigin: headers['cf-error-origin'] || null,
        curioidEdgePolicy: headers['x-curioid-edge-policy'] || null,
        curioidEdgePolicyRevision: headers['x-curioid-edge-policy-revision'] || null,
        curioidEdgePolicyFingerprint: headers['x-curioid-edge-policy-fingerprint'] || null,
        curioidEdgeFailure: headers['x-curioid-edge-failure'] || null,
      }, 'Playwright browser context');
    } catch (error) {
      // Telemetry must not crash or mask the production test itself.
      process.stderr.write('CURIOID rate-limit marker could not be saved: ' + String(error) + '\n');
    }
  });
  return context;
}
