'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const BASE_URL = new URL(process.env.CURIOID_LIVE_URL || 'https://stelioswinters.com/curioid/');
const REQUIRED_PAGES = [
  'applications-tools-apps.html',
  'chroma-loom.html',
  'curioids.html',
  'music-audio-apps.html'
];
const SELF_TEST = process.argv.includes('--self-test');
const LIVE_TEST = process.argv.includes('--live') || !SELF_TEST;

function readLocal(name, encoding) {
  return fs.readFileSync(path.join(ROOT, name), encoding);
}

function attribute(tag, name) {
  const values = [...tag.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)];
  const match = values.find(item => item[1].toLowerCase() === name.toLowerCase());
  return match ? (match[2] ?? match[3] ?? match[4] ?? null) : null;
}

function readFooterRelease(html) {
  const match = html.match(/<small\b[^>]*class=["'][^"']*\bsite-version\b[^"']*["'][^>]*>\s*(v1\.\d+)\s*<\/small>/i);
  assert.ok(match, 'Homepage footer release marker is missing.');
  return match[1];
}

function readMetaRelease(html) {
  const tag = html.match(/<meta\b(?=[^>]*\bname=["']curioid-release["'])[^>]*>/i)?.[0];
  assert.ok(tag, 'Homepage curioid-release meta tag is missing.');
  const value = attribute(tag, 'content');
  assert.match(value || '', /^v1\.\d+$/, 'Homepage release meta value is malformed.');
  return value;
}

function readWorkerRelease(worker) {
  const match = worker.match(/\bconst\s+RELEASE_ID\s*=\s*['"](v1\.\d+)['"]/);
  assert.ok(match, 'Service worker RELEASE_ID is missing or malformed.');
  return match[1];
}

function readRuntimePreload(html) {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map(match => match[0]);
  const tag = links.find(item => {
    const rel = (attribute(item, 'rel') || '').toLowerCase().split(/\s+/);
    return rel.includes('preload')
      && (attribute(item, 'as') || '').toLowerCase() === 'script'
      && /site-runtime-current\.js(?:[?#]|$)/i.test(attribute(item, 'href') || '');
  });
  assert.ok(tag, 'Homepage site-runtime preload link is missing.');
  const href = attribute(tag, 'href');
  const integrity = attribute(tag, 'integrity');
  assert.ok(href, 'Runtime preload has no href.');
  assert.match(integrity || '', /^sha384-[A-Za-z0-9+/]+=*$/, 'Runtime preload has no valid SHA-384 integrity value.');
  return { href, integrity };
}

function readHealthPins(runtime) {
  const hash = runtime.match(/\bconst\s+HEALTH_MODULE_HASH\s*=\s*['"]([a-f0-9]{64})['"]/i)?.[1];
  const sri = runtime.match(/\bconst\s+HEALTH_MODULE_SRI\s*=\s*['"](sha384-[A-Za-z0-9+/]+=*)['"]/i)?.[1];
  assert.ok(hash, 'Runtime Health Check SHA-256 pin is missing.');
  assert.ok(sri, 'Runtime Health Check SHA-384 pin is missing.');
  return { hash, sri };
}

function digest(buffer, algorithm, encoding = 'base64') {
  return crypto.createHash(algorithm).update(buffer).digest(encoding);
}

function localContract() {
  const index = readLocal('index.html', 'utf8');
  const runtime = readLocal('site-runtime-current.js');
  const worker = readLocal('service-worker-current.js', 'utf8');
  const health = readLocal('health-check.js');
  const manifest = JSON.parse(readLocal('manifest.webmanifest', 'utf8'));
  const footerRelease = readFooterRelease(index);
  const metaRelease = readMetaRelease(index);
  const workerRelease = readWorkerRelease(worker);
  const preload = readRuntimePreload(index);
  const pins = readHealthPins(runtime.toString('utf8'));

  assert.equal(metaRelease, footerRelease, 'Local homepage meta release differs from its footer-owned release.');
  assert.equal(workerRelease, footerRelease, 'Local service-worker release differs from the homepage footer.');
  assert.equal(preload.integrity, 'sha384-' + digest(runtime, 'sha384'), 'Local runtime preload SRI is stale.');
  assert.equal(pins.hash, digest(health, 'sha256', 'hex'), 'Runtime Health Check SHA-256 pin is stale.');
  assert.equal(pins.sri, 'sha384-' + digest(health, 'sha384'), 'Runtime Health Check SHA-384 pin is stale.');
  assert.ok(manifest && typeof manifest === 'object' && typeof manifest.start_url === 'string', 'Web app manifest is malformed.');

  return { release: footerRelease, preload, pins };
}

function safeLiveUrl(reference) {
  const url = new URL(reference, BASE_URL);
  assert.equal(url.origin, BASE_URL.origin, 'Live asset points outside the CURIOID origin.');
  assert.ok(url.pathname.startsWith(BASE_URL.pathname), 'Live asset points outside the CURIOID deployment path.');
  return url;
}

async function fetchLive(reference, label) {
  const url = safeLiveUrl(reference);
  url.searchParams.set('__curioid_live_smoke', Date.now() + '-' + label);
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    redirect: 'follow',
    headers: { 'cache-control': 'no-cache', pragma: 'no-cache' },
    signal: AbortSignal.timeout(12000)
  });
  const finalUrl = new URL(response.url);
  assert.equal(finalUrl.origin, BASE_URL.origin, label + ' redirected outside the CURIOID origin.');
  assert.ok(finalUrl.pathname.startsWith(BASE_URL.pathname), label + ' redirected outside the CURIOID deployment path.');
  const body = Buffer.from(await response.arrayBuffer());
  const server = response.headers.get('server') || '';
  const cfRay = response.headers.get('cf-ray') || '';
  if (response.status === 403 && /cloudflare/i.test(server) && cfRay) {
    return { body, text: () => body.toString('utf8'), contentType: response.headers.get('content-type') || '', headers: response.headers, blockedByEdge: true };
  }
  assert.equal(response.status, 200, label + ' returned HTTP ' + response.status + '.');
  return {
    body,
    text: () => body.toString('utf8'),
    contentType: response.headers.get('content-type') || '',
    headers: response.headers
  };
}

function isCloudflareEdgeBlock(status, headers) {
  return Number(status) === 403
    && /cloudflare/i.test(headers?.get?.('server') || '')
    && Boolean(headers?.get?.('cf-ray'));
}

const REQUIRED_SECURITY_HEADERS = [
  'x-content-type-options', 'referrer-policy', 'strict-transport-security',
  'permissions-policy', 'x-frame-options', 'x-permitted-cross-domain-policies',
  'content-security-policy'
];

function assertSecurityHeaders(response, label) {
  const missing = REQUIRED_SECURITY_HEADERS.filter(name => !response.headers.get(name));
  assert.deepEqual(missing, [], label + ' is missing required edge security headers.');
  assert.equal(response.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff', label + ' has an unexpected nosniff policy.');
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', label + ' has an unexpected referrer policy.');
  assert.match(response.headers.get('strict-transport-security') || '', /max-age=31536000/i, label + ' is missing the expected one-year HSTS policy.');
  assert.match(response.headers.get('content-security-policy') || '', /frame-ancestors\\s+'self'/i, label + ' is missing the frame-ancestors restriction.');
}

async function verifyVisitorInbox() {
  const endpoint = 'https://chat.stelioswinters.com';
  const origin = BASE_URL.origin;
  const health = await fetch(endpoint + '/health', {
    cache: 'no-store',
    headers: { Origin: origin },
    signal: AbortSignal.timeout(12000)
  });
  assert.equal(health.status, 200, 'Visitor inbox health endpoint returned HTTP ' + health.status + '.');
  assert.equal(health.headers.get('access-control-allow-origin'), origin, 'Visitor inbox health endpoint did not allow the CURIOID origin.');
  const payload = await health.json();
  assert.equal(payload.ok, true, 'Visitor inbox health payload does not report readiness.');
  assert.equal(payload.service, 'curioid-visitor-inbox', 'Unexpected service answered at the visitor inbox endpoint.');
  assert.equal(payload.retentionDays, 90, 'Visitor inbox retention contract differs from the published policy.');

  const preflight = await fetch(endpoint + '/api/tickets', {
    method: 'OPTIONS', cache: 'no-store',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type'
    },
    signal: AbortSignal.timeout(12000)
  });
  assert.equal(preflight.status, 204, 'Visitor inbox browser preflight did not return HTTP 204.');
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin, 'Visitor inbox preflight allowed the wrong origin.');
  assert.match(preflight.headers.get('access-control-allow-methods') || '', /\\bPOST\\b/i, 'Visitor inbox preflight did not allow POST.');
  assert.match(preflight.headers.get('access-control-allow-headers') || '', /authorization/i, 'Visitor inbox preflight did not allow Authorization.');
  assert.match(preflight.headers.get('access-control-allow-headers') || '', /content-type/i, 'Visitor inbox preflight did not allow Content-Type.');

  const hostile = await fetch(endpoint + '/api/tickets', {
    method: 'OPTIONS', cache: 'no-store',
    headers: { Origin: 'https://attacker.invalid', 'Access-Control-Request-Method': 'POST' },
    signal: AbortSignal.timeout(12000)
  });
  assert.equal(hostile.status, 403, 'Visitor inbox accepted an unapproved origin preflight.');
  assert.equal(hostile.headers.get('access-control-allow-origin'), null, 'Visitor inbox reflected an unapproved origin.');
  return { health: 'ready', cors: 'approved origin accepted; hostile origin denied' };
}

function assertHtmlResponse(response, label) {
  assert.match(response.contentType, /text\/html/i, label + ' did not return an HTML content type.');
  assert.match(response.text(), /<!doctype\s+html|<html\b/i, label + ' did not return an HTML document.');
}

async function runLive(contract) {
  assert.ok(BASE_URL.protocol === 'https:', 'Live CURIOID URL must use HTTPS.');
  if (!BASE_URL.pathname.endsWith('/')) BASE_URL.pathname += '/';

  let lastError;
  const attempts = 18;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const indexResponse = await fetchLive('index.html', 'index-' + attempt);
      if (indexResponse.blockedByEdge) {
        throw new Error('Cloudflare returned HTTP 403 to the GitHub-hosted live probe (cf-ray present). Live deployment is UNKNOWN, not passed; verify from a normal browser session.');
      }
      assertHtmlResponse(indexResponse, 'Live homepage');
      assertSecurityHeaders(indexResponse, 'Live homepage');
      const liveIndex = indexResponse.text();
      const liveFooter = readFooterRelease(liveIndex);
      const liveMeta = readMetaRelease(liveIndex);
      assert.equal(liveFooter, contract.release, 'Live homepage is ' + liveFooter + '; repository release is ' + contract.release + '.');
      assert.equal(liveMeta, contract.release, 'Live homepage meta release does not match the repository release.');

      const preload = readRuntimePreload(liveIndex);
      assert.equal(preload.integrity, contract.preload.integrity, 'Live homepage runtime SRI differs from the repository build.');
      const [runtimeResponse, workerResponse, manifestResponse, healthResponse, ...pageResponses] = await Promise.all([
        fetchLive(preload.href, 'runtime-' + attempt),
        fetchLive('service-worker-current.js', 'worker-' + attempt),
        fetchLive('manifest.webmanifest', 'manifest-' + attempt),
        fetchLive('health-check.js', 'health-' + attempt),
        ...REQUIRED_PAGES.map((page, index) => fetchLive(page, 'page-' + index + '-' + attempt))
      ]);

      assert.equal('sha384-' + digest(runtimeResponse.body, 'sha384'), preload.integrity, 'Live runtime bytes do not match the homepage SRI pin.');
      const livePins = readHealthPins(runtimeResponse.text());
      assert.equal(livePins.hash, contract.pins.hash, 'Live runtime Health Check SHA-256 pin differs from the repository build.');
      assert.equal(livePins.sri, contract.pins.sri, 'Live runtime Health Check SHA-384 pin differs from the repository build.');
      assert.equal(digest(healthResponse.body, 'sha256', 'hex'), livePins.hash, 'Live Health Check bytes do not match the runtime SHA-256 pin.');
      assert.equal('sha384-' + digest(healthResponse.body, 'sha384'), livePins.sri, 'Live Health Check bytes do not match the runtime SHA-384 pin.');

      assert.equal(readWorkerRelease(workerResponse.text()), contract.release, 'Live service worker has a stale release identifier.');
      const manifest = JSON.parse(manifestResponse.text());
      assert.ok(manifest && typeof manifest.start_url === 'string', 'Live web app manifest is malformed.');

      for (let index = 0; index < pageResponses.length; index++) {
        assertHtmlResponse(pageResponses[index], REQUIRED_PAGES[index]);
      }

      const missingHeaders = [
        'x-content-type-options',
        'referrer-policy',
        'strict-transport-security',
        'permissions-policy'
      ].filter(name => !indexResponse.headers.get(name));
      if (missingHeaders.length) {
        process.stdout.write('WARN: host/CDN response headers not observed: ' + missingHeaders.join(', ') + '\n');
      }

      process.stdout.write('Live deployment smoke passed: ' + contract.release + '; homepage, runtime SRI, Health Check hashes, service worker, manifest and ' + REQUIRED_PAGES.length + ' standalone pages returned valid responses.\n');
      return;
    } catch (error) {
      lastError = error;
      if (/Cloudflare returned HTTP 403/.test(error?.message || '')) throw error;
      if (attempt < attempts) {
        process.stdout.write('Live deployment not ready (attempt ' + attempt + '/' + attempts + '): ' + error.message + '\n');
        await new Promise(resolve => setTimeout(resolve, 10000));
      }
    }
  }
  throw new Error('Live deployment smoke failed after ' + attempts + ' attempts: ' + (lastError?.message || 'unknown error'));
}

(async () => {
  const contract = localContract();
  if (SELF_TEST) {
    process.stdout.write('Local release contract passed: ' + contract.release + '; footer/meta/worker, runtime SRI and Health Check hashes agree.\n');
    const cloudflareHeaders = new Headers({ server: 'cloudflare', 'cf-ray': 'test-ray' });
    const unrelatedHeaders = new Headers({ server: 'nginx' });
    assert.equal(isCloudflareEdgeBlock(403, cloudflareHeaders), true);
    assert.equal(isCloudflareEdgeBlock(403, unrelatedHeaders), false);

  }
  if (LIVE_TEST && !SELF_TEST) await runLive(contract);
})().catch(error => {
  process.stderr.write((error.stack || error.message || String(error)) + '\n');
  process.exitCode = 1;
});
