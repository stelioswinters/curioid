#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const policyPath = path.join(dist, 'edge-security-policy.json');
const releasePath = path.join(dist, 'curioid-release.json');
const headersPath = path.join(dist, '_headers');

for (const file of [policyPath, releasePath, headersPath]) {
  if (!fs.existsSync(file)) throw new Error('Required final Pages policy input is missing: ' + file);
}

const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
if (policy.version !== 1 || !Array.isArray(policy.rules) || !policy.rules.length ||
    !/^[a-f0-9]{64}$/i.test(policy.fingerprint || '')) {
  throw new Error('Final edge policy has an unsupported schema or fingerprint.');
}
const calculatedFingerprint = createHash('sha256')
  .update(JSON.stringify({ version: policy.version, source: policy.source, rules: policy.rules }))
  .digest('hex');
if (calculatedFingerprint !== policy.fingerprint.toLowerCase()) {
  throw new Error('Final edge policy fingerprint does not match the final rules.');
}
if (release.site !== 'CURIOID' || release.branch !== 'main' ||
    release.environment !== 'production' || !/^[a-f0-9]{40,64}$/i.test(release.commit || '') ||
    release.edgePolicyFingerprint !== policy.fingerprint) {
  throw new Error('Advanced Mode worker requires the exact production commit and matching edge-policy fingerprint.');
}

const immutablePolicyName =
  'edge-security-policy-' + release.commit.toLowerCase() + '-' + policy.fingerprint.toLowerCase() + '.json';
const immutablePolicyPath = path.join(dist, immutablePolicyName);
if (!fs.existsSync(immutablePolicyPath)) throw new Error('Exact immutable edge policy is missing: ' + immutablePolicyPath);
const immutablePolicy = JSON.parse(fs.readFileSync(immutablePolicyPath, 'utf8'));
if (immutablePolicy.fingerprint !== policy.fingerprint ||
    JSON.stringify(immutablePolicy.rules) !== JSON.stringify(policy.rules)) {
  throw new Error('Immutable policy asset does not exactly match the final complete policy.');
}
const policyAssetPath = '/' + immutablePolicyName;

const repoRoot = path.resolve(dist, '../../..');
const allowlistPath = path.join(repoRoot, '.github/scripts/live-app-style-csp-allowlist.json');
if (!fs.existsSync(allowlistPath)) throw new Error('Exact app style CSP allowlist is missing.');
const allowlist = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
if (allowlist.schemaVersion !== 1 || !Array.isArray(allowlist.rules) || allowlist.rules.length < 25) {
  throw new Error('App style CSP allowlist has an unsupported schema or route count.');
}
for (const rule of allowlist.rules) {
  if (typeof rule.path !== 'string' || !rule.path.startsWith('/') ||
      (rule.path.includes('*') && (!rule.path.endsWith('/*') || rule.path.indexOf('*') !== rule.path.length - 1)) ||
      rule.path.includes('?') || rule.path.includes('#')) {
    throw new Error('Unsupported app style CSP route: ' + String(rule.path));
  }
  for (const hash of [...(rule.styleElementHashes || []), ...(rule.styleAttributeHashes || [])]) {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(hash)) throw new Error('Malformed CSP SHA-256 hash: ' + hash);
  }
}

const requiredHeaders = [
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Content-Security-Policy',
];
const globalRule = policy.rules.find(rule => rule.pattern === '/*');
if (!globalRule) throw new Error('Final security policy has no global /* rule.');
for (const name of requiredHeaders) {
  if (typeof globalRule.headers?.[name] !== 'string' || !globalRule.headers[name]) {
    throw new Error('Final global security policy is missing ' + name);
  }
}
const globalCsp = globalRule.headers['Content-Security-Policy'];
for (const directive of ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'"]) {
  if (!globalCsp.includes(directive)) throw new Error('Global CSP is missing required directive: ' + directive);
}
if (/'unsafe-inline'|'unsafe-eval'/.test(globalCsp)) {
  throw new Error('Global CSP contains forbidden unsafe-inline or unsafe-eval.');
}
const stillwaterHashes = [
  "'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ='",
  "'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo='",
  "'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc='",
];
const styleElementPolicy = globalCsp.split(';').find(part => /^\s*style-src-elem\s+/i.test(part)) || '';
if (!stillwaterHashes.every(hash => styleElementPolicy.includes(hash))) {
  throw new Error('Global CSP is missing exact Stillwater style-element hashes.');
}

const edgePolicyMetadata = {
  'X-CURIOID-Edge-Policy': 'v1',
  'X-CURIOID-Edge-Policy-Revision': release.commit.toLowerCase(),
  'X-CURIOID-Edge-Policy-Fingerprint': policy.fingerprint.toLowerCase(),
  'X-CURIOID-Edge-Policy-Mode': 'enforced',
  'X-CURIOID-CSP-Nonce-Mode': 'static-hashes',
};

function parseHeaderBlocks(content) {
  const blocks = [];
  let active = null;
  for (const line of content.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^[\t ]/.test(line)) {
      if (active) blocks.push(active);
      active = { path: line.trim(), headers: [] };
    } else {
      if (!active) throw new Error('Pages _headers contains a header before its path selector.');
      active.headers.push(line.trim());
    }
  }
  if (active) blocks.push(active);
  return blocks;
}

function dedupeHeaderLines(lines) {
  const result = [];
  const positions = new Map();
  for (const line of lines) {
    const removal = line.match(/^!\s+([A-Za-z0-9-]+)$/);
    const header = line.match(/^([A-Za-z0-9-]+):\s*(.*)$/);
    if (!removal && !header) throw new Error('Malformed Pages _headers directive: ' + line);
    const key = removal ? '!' + removal[1].toLowerCase() : header[1].toLowerCase();
    if (positions.has(key)) {
      result[positions.get(key)] = line;
    } else {
      positions.set(key, result.length);
      result.push(line);
    }
  }
  return result;
}

const sourceHeaderBlocks = parseHeaderBlocks(fs.readFileSync(headersPath, 'utf8'));
function collect(pathname, include) {
  return dedupeHeaderLines(sourceHeaderBlocks
    .filter(block => block.path === pathname)
    .flatMap(block => block.headers)
    .filter(include));
}
const isNotCsp = line => !/^Content-Security-Policy\s*:/i.test(line);
const compactHeaderBlocks = [
  { path: '/*', headers: collect('/*', isNotCsp) },
  { path: '/', headers: collect('/', line => /^(?:Cache-Control|Speculation-Rules)\s*:/i.test(line)) },
  { path: '/speculationrules.json', headers: collect('/speculationrules.json', line => /^(?:Content-Type|Cache-Control)\s*:/i.test(line)) },
  { path: '/_astro/*', headers: collect('/_astro/*', () => true) },
  { path: '/service-worker-current.js', headers: collect('/service-worker-current.js', () => true) },
  { path: policyAssetPath, headers: ['Cache-Control: public, max-age=31536000, immutable'] },
];
for (const block of compactHeaderBlocks) {
  if (!block.headers.length) throw new Error('Required compact Pages header rule is empty: ' + block.path);
}
const compactHeaderText = compactHeaderBlocks
  .map(block => [block.path, ...block.headers.map(line => '  ' + line)].join('\n'))
  .join('\n\n') + '\n';
fs.writeFileSync(headersPath, compactHeaderText, 'utf8');

const compactBlocksReadBack = parseHeaderBlocks(fs.readFileSync(headersPath, 'utf8'));
if (compactBlocksReadBack.length > 100) {
  throw new Error('Pages _headers exceeds its documented 100-rule maximum: ' + compactBlocksReadBack.length);
}
for (const block of compactBlocksReadBack) {
  for (const line of block.headers) {
    if (line.length > 2000) throw new Error('Pages _headers contains a directive over its 2,000-character limit: ' + block.path);
    if (/^Content-Security-Policy\s*:/i.test(line)) {
      throw new Error('Route CSP must be served from the verified Advanced Mode worker, not the limited _headers file.');
    }
  }
}
const compactGlobal = compactBlocksReadBack.find(block => block.path === '/*');
for (const name of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy', 'Strict-Transport-Security']) {
  if (!compactGlobal.headers.some(line => line.toLowerCase().startsWith(name.toLowerCase() + ':'))) {
    throw new Error('Compacted Pages _headers lost global defense-in-depth header ' + name);
  }
}
const compactRoot = compactBlocksReadBack.find(block => block.path === '/');
if (!compactRoot.headers.some(line => /^Speculation-Rules\s*:/i.test(line))) {
  throw new Error('Compacted Pages _headers lost the homepage Speculation-Rules header.');
}

const workerSource = [
  '// CURIOID_PAGES_ADVANCED_MODE_SECURITY_V3',
  '// Loads the immutable, fingerprint-verified route policy once per isolate.',
  'const policyAssetPath = ' + JSON.stringify(policyAssetPath) + ';',
  'const expectedPolicyFingerprint = ' + JSON.stringify(policy.fingerprint.toLowerCase()) + ';',
  'const edgePolicyMetadata = ' + JSON.stringify(edgePolicyMetadata) + ';',
  'const appStyleCspAllowlist = ' + JSON.stringify(allowlist.rules) + ';',
  'let cachedPolicyPromise;',
  '',
  'async function loadPolicy(request, env) {',
  '  if (!cachedPolicyPromise) {',
  '    cachedPolicyPromise = (async () => {',
  '      const policyUrl = new URL(policyAssetPath, request.url);',
  '      const response = await env.ASSETS.fetch(new Request(policyUrl.toString(), {',
  '        method: "GET",',
  '        headers: { Accept: "application/json" },',
  '      }));',
  '      if (!response.ok) throw new Error("Immutable CURIOID security policy fetch failed: " + response.status);',
  '      const loaded = await response.json();',
  '      if (loaded.version !== 1 || loaded.fingerprint !== expectedPolicyFingerprint || !Array.isArray(loaded.rules)) {',
  '        throw new Error("Immutable CURIOID security policy did not match this Worker release.");',
  '      }',
  '      return loaded;',
  '    })();',
  '  }',
  '  try {',
  '    return await cachedPolicyPromise;',
  '  } catch (error) {',
  '    cachedPolicyPromise = undefined;',
  '    throw error;',
  '  }',
  '}',
  '',
  'function extendStyleDirective(policyText, directiveName, hashes, requireUnsafeHashes) {',
  '  const directives = policyText.split(";").map(value => value.trim()).filter(Boolean);',
  '  const matches = directives.map((value, index) => ({ value, index })).filter(item => item.value.split(/\\s+/, 1)[0].toLowerCase() === directiveName);',
  '  if (matches.length !== 1) throw new Error("Expected exactly one " + directiveName + " CSP directive, found " + matches.length + ".");',
  '  const match = matches[0];',
  '  const sources = match.value.split(/\\s+/).slice(1);',
  '  if (sources.includes("\'unsafe-inline\'")) throw new Error(directiveName + " must not contain unsafe-inline.");',
  '  if (requireUnsafeHashes && !sources.includes("\'unsafe-hashes\'")) sources.unshift("\'unsafe-hashes\'");',
  '  for (const hash of hashes || []) {',
  '    if (!/^[A-Za-z0-9+/]{43}=$/.test(hash)) throw new Error("Malformed CSP SHA-256 hash: " + hash);',
  '    const token = "\'sha256-" + hash + "\'";',
  '    if (!sources.includes(token)) sources.push(token);',
  '  }',
  '  directives[match.index] = [directiveName, ...sources].join(" ");',
  '  return directives.join("; ");',
  '}',
  '',
  'function matchesPath(pathname, pattern) {',
  '  if (pattern.endsWith("/*")) return pathname.startsWith(pattern.slice(0, -1));',
  '  return pathname === pattern;',
  '}',
  '',
  'function applyPolicy(request, response, policy, pathnameOverride) {',
  '  const url = new URL(request.url);',
  '  if (pathnameOverride) url.pathname = pathnameOverride;',
  '  const updated = new Response(response.body, response);',
  '  for (const rule of policy.rules) {',
  '    if (!matchesPath(url.pathname, rule.pattern)) continue;',
  '    for (const name of rule.removals || []) updated.headers.delete(name);',
  '    for (const [name, value] of Object.entries(rule.headers || {})) {',
  '      if (name.toLowerCase() === "strict-transport-security" && url.protocol !== "https:") continue;',
  '      updated.headers.set(name, value);',
  '    }',
  '  }',
  '  let responseCsp = updated.headers.get("Content-Security-Policy");',
  '  if (responseCsp) {',
  '    const appStylePathname = url.pathname === "/curioid" ? "/" : url.pathname.startsWith("/curioid/") ? url.pathname.slice("/curioid".length) : url.pathname;',
  '    for (const appRule of appStyleCspAllowlist) {',
  '      if (!matchesPath(appStylePathname, appRule.path)) continue;',
  '      if (appRule.styleElementHashes?.length) responseCsp = extendStyleDirective(responseCsp, "style-src-elem", appRule.styleElementHashes, false);',
  '      if (appRule.styleAttributeHashes?.length) responseCsp = extendStyleDirective(responseCsp, "style-src-attr", appRule.styleAttributeHashes, true);',
  '    }',
  '    updated.headers.set("Content-Security-Policy", responseCsp);',
  '  }',
  '  for (const [name, value] of Object.entries(edgePolicyMetadata)) updated.headers.set(name, value);',
  '  if (url.pathname === policyAssetPath) updated.headers.set("Cache-Control", "public, max-age=31536000, immutable");',
  '  if (url.pathname === "/curioid-release.json" || url.pathname === "/.well-known/curioid-release.json") updated.headers.set("Cache-Control", "no-store");',
  '  return updated;',
  '}',
  '',
  'export default {',
  '  async fetch(request, env) {',
  '    const sourceUrl = new URL(request.url);',
  '    try {',
  '      const policy = await loadPolicy(request, env);',
  '      if (sourceUrl.pathname === "/.well-known/curioid-edge-health") {',
  '        const health = new Response(JSON.stringify({ ok: true, version: policy.version, revision: edgePolicyMetadata["X-CURIOID-Edge-Policy-Revision"], fingerprint: edgePolicyMetadata["X-CURIOID-Edge-Policy-Fingerprint"], rules: policy.rules.length }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });',
  '        return applyPolicy(request, health, policy);',
  '      }',
  '      if (sourceUrl.pathname === "/curioid" || sourceUrl.pathname.startsWith("/curioid/")) {',
  '        const target = new URL(request.url);',
  '        target.pathname = sourceUrl.pathname === "/curioid" ? "/" : sourceUrl.pathname.slice("/curioid".length);',
  '        const redirect = new Response(null, { status: 301, headers: { Location: target.toString() } });',
  '        return applyPolicy(request, redirect, policy, target.pathname);',
  '      }',
  '      const response = await env.ASSETS.fetch(request);',
  '      return applyPolicy(request, response, policy);',
  '    } catch (error) {',
  '      console.error("CURIOID_EDGE_POLICY_RUNTIME_FAILURE", { path: sourceUrl.pathname, message: error?.message || String(error) });',
  '      return new Response(JSON.stringify({ ok: false, code: "edge-policy-runtime-unavailable" }), { status: 503, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-CURIOID-Edge-Failure": "policy-runtime-unavailable", "X-CURIOID-Edge-Policy-Mode": "fail-closed", "Content-Security-Policy": "default-src \'none\'; base-uri \'none\'; object-src \'none\'; form-action \'none\'; frame-ancestors \'none\'" } });',
  '    }',
  '  },',
  '};',
  '',
].join('\n');

// Pages normally routes Function invocations through _routes.json. The security
// Worker must run before every static asset so response headers cannot be bypassed.
const routesManifestPath = path.join(dist, '_routes.json');
const routesManifest = { version: 1, include: ['/*'], exclude: [] };
fs.writeFileSync(routesManifestPath, JSON.stringify(routesManifest) + '\n', 'utf8');
const routesReadBack = JSON.parse(fs.readFileSync(routesManifestPath, 'utf8'));
assert.deepEqual(routesReadBack, routesManifest, 'Pages all-route Function invocation manifest changed on read-back.');
assert.ok(routesReadBack.include.includes('/*') && routesReadBack.exclude.length === 0, 'Pages security Worker must be invoked for every route without exclusions.');
console.log('CURIOID_PAGES_WORKER_ROUTE_MANIFEST_V1: explicit Pages Function invocation enabled for every URL path.');
const output = path.join(dist, '_worker.js');
fs.writeFileSync(output, workerSource, 'utf8');
const readBack = fs.readFileSync(output, 'utf8');
assert.equal(readBack, workerSource, 'Generated Advanced Mode worker changed on read-back.');
assert.ok(readBack.includes('CURIOID_PAGES_ADVANCED_MODE_SECURITY_V3'), 'Advanced Mode v3 marker is missing.');
assert.ok(readBack.includes('env.ASSETS.fetch(request)'), 'Worker does not forward static requests to Pages assets.');
assert.ok(readBack.length < 100000, 'Advanced Mode Worker unexpectedly embeds the full policy instead of loading the immutable policy asset.');
const imported = await import('data:text/javascript;base64,' + Buffer.from(readBack).toString('base64'));
assert.equal(typeof imported.default?.fetch, 'function', 'Generated Advanced Mode worker has no module fetch handler.');

let policyFetches = 0;
const staticFetches = [];
const testEnv = {
  ASSETS: {
    fetch: async input => {
      const url = input instanceof Request ? new URL(input.url) : new URL(String(input));
      if (url.pathname === policyAssetPath &&
          input instanceof Request &&
          input.headers.get('Accept') === 'application/json') {
        policyFetches += 1;
        return new Response(JSON.stringify(immutablePolicy), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      staticFetches.push(url.pathname);
      if (url.pathname === policyAssetPath) {
        return new Response(JSON.stringify(immutablePolicy), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('static asset', {
        status: 200,
        headers: { 'X-CURIOID-TEST': 'preserved' },
      });
    },
  },
};

async function testPath(pathname) {
  const response = await imported.default.fetch(new Request('https://curioid.pages.dev' + pathname), testEnv);
  for (const name of requiredHeaders) {
    assert.ok(response.headers.has(name), pathname + ' is missing ' + name);
  }
  for (const [name, value] of Object.entries(edgePolicyMetadata)) {
    assert.equal(response.headers.get(name), value, pathname + ' is missing exact release metadata ' + name);
  }
  const csp = response.headers.get('Content-Security-Policy') || '';
  assert.ok(csp.length > 0, pathname + ' is missing its response CSP.');
  assert.ok(!/'unsafe-inline'|'unsafe-eval'/.test(csp), pathname + ' contains forbidden global CSP escape tokens.');
  if (pathname === policyAssetPath) {
    assert.match(response.headers.get('Cache-Control') || /$^/, /public, max-age=31536000, immutable/,
      'Immutable policy asset must retain its long-lived cache policy.');
  }
  return response;
}

const edgeHealth = await testPath('/.well-known/curioid-edge-health');
const edgeHealthBody = await edgeHealth.json();
assert.equal(edgeHealthBody.ok, true, 'Pages edge-health endpoint did not confirm an active policy.');
assert.equal(edgeHealthBody.revision, release.commit.toLowerCase(), 'Edge-health endpoint revision does not match the release.');
assert.equal(edgeHealthBody.fingerprint, policy.fingerprint.toLowerCase(), 'Edge-health endpoint fingerprint does not match the immutable policy.');
const failedWorkerSource = readBack + '\n// isolated fail-closed regression module';
const failedWorkerModule = await import('data:text/javascript;base64,' + Buffer.from(failedWorkerSource).toString('base64'));
const savedConsoleError = console.error;
let failedWorkerResponse;
try {
  console.error = () => {};
  failedWorkerResponse = await failedWorkerModule.default.fetch(new Request('https://curioid.pages.dev/'), { ASSETS: { fetch: async () => { throw new Error('simulated policy storage outage'); } } });
} finally { console.error = savedConsoleError; }
assert.equal(failedWorkerResponse.status, 503, 'Policy storage failure must fail closed instead of returning an unprotected page.');
assert.equal(failedWorkerResponse.headers.get('X-CURIOID-Edge-Failure'), 'policy-runtime-unavailable', 'Fail-closed response must expose a stable, non-sensitive failure code.');
assert.match(failedWorkerResponse.headers.get('Content-Security-Policy') || '', /default-src 'none'/, 'Fail-closed response must carry a deny-all CSP.');
assert.equal((await failedWorkerResponse.json()).code, 'edge-policy-runtime-unavailable', 'Fail-closed response body code changed.');

const homepage = await testPath('/');
assert.ok(!/\bno-transform\b/i.test(homepage.headers.get('Cache-Control') || ''),
  'Homepage Cache-Control still disables compression.');
assert.ok(homepage.headers.has('Speculation-Rules'), 'Homepage Speculation-Rules header is missing.');
const stillwater = await testPath('/apps/stillwater/');
for (const hash of stillwaterHashes) {
  assert.ok((stillwater.headers.get('Content-Security-Policy') || '').includes(hash),
    'Stillwater response is missing exact approved style hash: ' + hash);
}
await testPath('/apps/espen-pro/');
const doors98 = await testPath('/doors98-v86-frame.html');
assert.match(doors98.headers.get('Content-Security-Policy') || '', /default-src 'none'/,
  'Doors98 isolated frame lost its restrictive CSP.');
for (const markerPath of ['/curioid-release.json', '/.well-known/curioid-release.json']) {
  const marker = await testPath(markerPath);
  assert.equal(marker.headers.get('Cache-Control'), 'no-store',
    markerPath + ' must never be cached across production revisions.');
}
const serviceWorker = await testPath('/service-worker-current.js');
assert.match(serviceWorker.headers.get('Cache-Control') || '', /no-store/,
  'Service-worker no-store policy was not preserved.');
await testPath(policyAssetPath);
assert.equal(policyFetches, 1, 'Immutable route policy should be fetched once per Worker isolate.');
assert.equal(staticFetches.filter(pathname => pathname === policyAssetPath).length, 1,
  'The externally requested policy asset was not served as a normal static asset.');
for (const pathname of ['/', '/apps/stillwater/', '/apps/espen-pro/', '/doors98-v86-frame.html', '/service-worker-current.js', '/curioid-release.json', '/.well-known/curioid-release.json', policyAssetPath]) {
  assert.equal(staticFetches.filter(path => path === pathname).length, 1,
    pathname + ' was not forwarded exactly once to Pages assets.');
}

let redirectAssetFetches = 0;
const redirectEnv = {
  ASSETS: {
    fetch: async input => {
      const url = input instanceof Request ? new URL(input.url) : new URL(String(input));
      if (url.pathname === policyAssetPath &&
          input instanceof Request &&
          input.headers.get('Accept') === 'application/json') {
        return new Response(JSON.stringify(immutablePolicy), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      redirectAssetFetches += 1;
      return new Response('unexpected');
    },
  },
};
const legacyRedirect = await imported.default.fetch(
  new Request('https://curioid.pages.dev/curioid/apps/espen-pro/?source=legacy'),
  redirectEnv,
);
assert.equal(redirectAssetFetches, 0, 'Legacy /curioid redirect unexpectedly fetched a static asset.');
assert.equal(legacyRedirect.status, 301, 'Legacy /curioid redirect status changed.');
assert.equal(legacyRedirect.headers.get('Location'),
  'https://curioid.pages.dev/apps/espen-pro/?source=legacy',
  'Legacy /curioid redirect target or query string changed.');
for (const name of requiredHeaders) assert.ok(legacyRedirect.headers.has(name), 'Legacy redirect is missing ' + name);
for (const [name, value] of Object.entries(edgePolicyMetadata)) {
  assert.equal(legacyRedirect.headers.get(name), value, 'Legacy redirect is missing release metadata ' + name);
}

console.log(
  'CURIOID_PAGES_ADVANCED_MODE_SECURITY_V2 verified: compact Pages headers ' + compactBlocksReadBack.length +
  '/100; no oversized header values or CSP overflow; small Worker loads the exact immutable policy once per isolate; ' +
  'six security headers, route CSP hashes and release metadata applied; Speculation-Rules and legacy 301 redirects preserved.',
);
