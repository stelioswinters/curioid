#!/usr/bin/env node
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
