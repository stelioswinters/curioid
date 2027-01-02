#!/usr/bin/env node
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * Truthful, stable identity for automated Chromium checks against Cloudflare Pages.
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
    'CURIOID-' + label + '/1.0 (+https://curioid.pages.dev/)';
}

export function createCurioidAuditRequestHeaders(purpose = 'Production-Audit', accept = '*/*') {
  const label = String(purpose || 'Production-Audit')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'Production-Audit';
  return {
    Accept: accept,
    'User-Agent': 'CURIOID-' + label + '/1.0 (+https://curioid.pages.dev/)',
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
  };
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 });
  return true;
}
