#!/usr/bin/env node
import assert from 'node:assert/strict';
import { persistCurioidOriginRateLimit } from './curioid-audit-user-agent.mjs';

const base = new URL(process.env.CURIOID_LIVE_BASE || 'https://stelioswinters.github.io/');
if (!['https:', 'http:'].includes(base.protocol)) throw new Error('Invalid live base URL.');
if (!base.pathname.endsWith('/')) base.pathname += '/';

let sharedEdgeUnavailable = null;
let sharedOriginRateLimit = null;
async function fetchChecked(path, label, options = {}) {
  const url = new URL(path.replace(/^\/+/, ''), base);
  if (sharedOriginRateLimit) throw new Error(label + ' skipped after shared production HTTP 429: ' + JSON.stringify(sharedOriginRateLimit));
  if (sharedEdgeUnavailable) throw new Error(label + ' skipped after shared CURIOID edge failure: ' + sharedEdgeUnavailable);
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        redirect: options.redirect || 'follow',
        cache: options.cache || 'default',
        headers: {
          'user-agent': 'CURIOID-Pages-Deployment-Verifier/1.0 (+https://stelioswinters.github.io/)',
          ...(options.headers || {}),
        },
        signal: options.signal || AbortSignal.timeout(20000),
      });
      if (response.status === 429) {
        sharedOriginRateLimit = {
          status: 429, url: url.href,
          retryAfter: response.headers.get('retry-after'),
          cfRay: response.headers.get('cf-ray'),
          server: response.headers.get('server'),
          cfCacheStatus: response.headers.get('cf-cache-status'),
        };
        persistCurioidOriginRateLimit(sharedOriginRateLimit, 'Pages deployment verifier');
        const blocked = new Error('Production verification stopped on HTTP 429; no further requests will be issued. ' +
          JSON.stringify(sharedOriginRateLimit));
        blocked.code = 'CURIOID_AUDIT_RATE_LIMITED';
        throw blocked;
      }
      if (response.ok) return response;
      if (response.status === 503 && (
        response.headers.get('x-curioid-edge-policy') === 'unavailable' ||
        response.headers.get('x-curioid-edge-policy-mode') === 'unavailable'
      )) {
        sharedEdgeUnavailable = response.headers.get('x-curioid-edge-failure') || 'edge-policy-unavailable';
        lastError = new Error(label + ' blocked by shared static security policy failure (' + sharedEdgeUnavailable + ') at ' + url.href);
        break;
      }
      lastError = new Error(label + ' returned HTTP ' + response.status + ' at ' + url.href);
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      if (error?.code === 'CURIOID_AUDIT_RATE_LIMITED') throw error;
      lastError = error;
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
  }
  throw lastError || new Error(label + ' failed.');
}

const homeResponse = await fetchChecked('', 'Homepage');
const releaseResponse = await fetchChecked('curioid-release.json', 'Production release identity');
const release = await releaseResponse.json();
// CURIOID_LIVE_SECURITY_HEADER_GATE_V2: a generated policy file is not proof; verify the headers actually reach every HTML response.
assert.equal(release.site, 'CURIOID', 'Live release marker belongs to another site.');
assert.equal(release.branch, 'main', 'Live release marker is not from the production branch.');
assert.equal(release.environment, 'production', 'Live release marker is not a production release.');
assert.match(String(release.commit || ''), /^[a-f0-9]{40,64}$/i, 'Live release commit marker is invalid.');
assert.match(String(release.edgePolicyFingerprint || ''), /^[a-f0-9]{64}$/i, 'Live edge-policy fingerprint is invalid.');

const edgeSecurityHeaders = [
  ['Strict-Transport-Security', value => /^max-age=31536000(?:;|$)/i.test(value)],
  ['X-Content-Type-Options', value => value.toLowerCase() === 'nosniff'],
  ['X-Frame-Options', value => /^(?:DENY|SAMEORIGIN)$/i.test(value)],
  ['Referrer-Policy', value => value.toLowerCase() === 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', value => value.length > 0],
  ['Content-Security-Policy', value => /frame-ancestors\s+'self'/i.test(value) && !/'unsafe-inline'|'unsafe-eval'/i.test(value)],
  ['X-CURIOID-Edge-Policy', value => value === 'v1'],
  ['X-CURIOID-Edge-Policy-Revision', value => value === release.commit.toLowerCase()],
  ['X-CURIOID-Edge-Policy-Fingerprint', value => value === release.edgePolicyFingerprint.toLowerCase()],
  ['X-CURIOID-Edge-Policy-Mode', value => value === 'enforced'],
  ['X-CURIOID-CSP-Nonce-Mode', value => value === 'static-hashes'],
];
function verifySecurityHeaders(response, label) {
  for (const [name, validate] of edgeSecurityHeaders) {
    const value = response.headers.get(name) || '';
    assert.ok(value && validate(value), label + ' is missing or has an invalid ' + name + ' response header.');
  }
}
verifySecurityHeaders(homeResponse, 'Live homepage');
const home = await homeResponse.text();
assert.match(home, /<title\b[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i, 'Homepage title is missing.');
assert.match(home, /<main\b/i, 'Homepage main landmark is missing.');
assert.ok(!/(?:src|href)=["']\/curioid\//i.test(home), 'Pages homepage contains an obsolete nested /curioid/ asset or route.');

const manifestResponse = await fetchChecked('app-thumbnails/manifest.json', 'App thumbnail manifest');
const manifest = await manifestResponse.json();
assert.ok(Array.isArray(manifest), 'App thumbnail manifest is not an array.');
assert.ok(manifest.length > 0, 'Expected a non-empty public app manifest.');
const ids = new Set();

async function verifyEntry(item) {
  assert.ok(item && typeof item.id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(item.id), 'Invalid app ID in live manifest.');
  assert.ok(!ids.has(item.id), 'Duplicate app ID in live manifest: ' + item.id);
  ids.add(item.id);
  const route = String(item.route || '');
  assert.ok(route.startsWith('apps/') && !route.includes('..') && !route.startsWith('/'), 'Unsafe or non-root app route: ' + route);
  const page = await fetchChecked(route, 'App route ' + item.id);
  verifySecurityHeaders(page, 'App route ' + item.id);
  const contentType = page.headers.get('content-type') || '';
  assert.match(contentType, /text\/html/i, 'App route did not serve HTML: ' + item.id);
  const html = await page.text();
  assert.match(html, /<html\b/i, 'App HTML shell is invalid: ' + item.id);
  assert.match(html, /<title\b[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i, 'App title is missing: ' + item.id);

  const rawThumbnail = item.thumbnail || ('app-thumbnails/' + item.id + '.webp');
  const thumbnail = String(rawThumbnail).replace(/^\/+/, '');
  assert.ok(thumbnail.startsWith('app-thumbnails/') && !thumbnail.includes('..'), 'Unsafe thumbnail path for ' + item.id);
  const image = await fetchChecked(thumbnail, 'Thumbnail ' + item.id);
  assert.match(image.headers.get('content-type') || '', /image\/webp/i, 'Thumbnail MIME type is incorrect: ' + item.id);
  const bytes = Buffer.from(await image.arrayBuffer());
  assert.ok(bytes.length > 16, 'Thumbnail is empty or truncated: ' + item.id);
  assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF', 'Thumbnail has no RIFF signature: ' + item.id);
  assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WEBP', 'Thumbnail has no WebP signature: ' + item.id);
}

let cursor = 0;
const workers = Array.from({ length: 3 }, async () => {
  while (cursor < manifest.length && !sharedOriginRateLimit) {
    const index = cursor++;
    await verifyEntry(manifest[index]);
  }
});
await Promise.all(workers);

const workbench = await fetchChecked('workbench/', 'Workbench route');
assert.match(workbench.headers.get('content-type') || '', /text\/html/i, 'Workbench did not return HTML.');
await fetchChecked('games/stillwater.html', 'Stillwater game asset');
await fetchChecked('404.html', 'Custom 404 document');

const legacy = await fetch(new URL('curioid/apps/stillwater/', base), {
  redirect: 'manual',
  cache: 'no-store',
  signal: AbortSignal.timeout(15000),
});
assert.ok([301, 302, 307, 308].includes(legacy.status), 'Legacy /curioid/ bookmark did not redirect; got HTTP ' + legacy.status);
const location = legacy.headers.get('location') || '';
assert.ok(location.includes('/apps/stillwater/'), 'Legacy route redirects to an unexpected destination: ' + location);

console.log('Live Pages verification passed: homepage, Workbench, game asset, 404, legacy redirect, ' + manifest.length + '/' + manifest.length + ' app HTML routes and ' + manifest.length + '/' + manifest.length + ' WebP thumbnails.');
