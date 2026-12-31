#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const policyPath = path.join(dist, 'edge-security-policy.json');
const releasePath = path.join(dist, 'curioid-release.json');
const redirectsPath = path.join(dist, '_redirects');
for (const file of [policyPath, releasePath, redirectsPath]) {
  if (!fs.existsSync(file)) throw new Error('Required production policy input is missing: ' + file);
}

const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
const redirects = fs.readFileSync(redirectsPath, 'utf8');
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
for (const requiredRedirect of ['/curioid / 301', '/curioid/* /:splat 301']) {
  if (!redirects.split(/\r?\n/).some(line => line.trim() === requiredRedirect)) {
    throw new Error('Legacy redirect is missing from _redirects: ' + requiredRedirect);
  }
}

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

const metadata = {
  'X-CURIOID-Edge-Policy': 'v1',
  'X-CURIOID-Edge-Policy-Revision': release.commit.toLowerCase(),
  'X-CURIOID-Edge-Policy-Fingerprint': policy.fingerprint.toLowerCase(),
  'X-CURIOID-Edge-Policy-Mode': 'enforced',
  'X-CURIOID-CSP-Nonce-Mode': 'static-hashes',
};

const source = [
  '// CURIOID_PAGES_ADVANCED_MODE_SECURITY_V1',
  '// Generated from the fingerprint-verified production edge policy. Do not edit by hand.',
  'const policy = ' + JSON.stringify(policy) + ';',
  'const metadata = ' + JSON.stringify(metadata) + ';',
  'const appStyleCspAllowlist = ' + JSON.stringify(allowlist.rules) + ';',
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
  'function applyPolicy(request, response, pathnameOverride) {',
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
  '  for (const [name, value] of Object.entries(metadata)) updated.headers.set(name, value);',
  '  return updated;',
  '}',
  '',
  'export default {',
  '  async fetch(request, env) {',
  '    const sourceUrl = new URL(request.url);',
  '    if (sourceUrl.pathname === "/curioid" || sourceUrl.pathname.startsWith("/curioid/")) {',
  '      const target = new URL(request.url);',
  '      target.pathname = sourceUrl.pathname === "/curioid" ? "/" : sourceUrl.pathname.slice("/curioid".length);',
  '      const redirect = new Response(null, { status: 301, headers: { Location: target.toString() } });',
  '      return applyPolicy(request, redirect, target.pathname);',
  '    }',
  '    const response = await env.ASSETS.fetch(request);',
  '    return applyPolicy(request, response);',
  '  },',
  '};',
  '',
].join('\n');

const output = path.join(dist, '_worker.js');
fs.writeFileSync(output, source, 'utf8');
const readBack = fs.readFileSync(output, 'utf8');
assert.equal(readBack, source, 'Generated Advanced Mode worker changed on read-back.');
assert.ok(readBack.includes('CURIOID_PAGES_ADVANCED_MODE_SECURITY_V1'), 'Advanced Mode marker is missing.');
assert.ok(readBack.includes('env.ASSETS.fetch(request)'), 'Worker does not forward static requests to Pages assets.');
const imported = await import('data:text/javascript;base64,' + Buffer.from(readBack).toString('base64'));
assert.equal(typeof imported.default?.fetch, 'function', 'Generated Advanced Mode worker has no module fetch handler.');

async function testPath(pathname) {
  let assetFetches = 0;
  const response = await imported.default.fetch(
    new Request('https://curioid.pages.dev' + pathname),
    {
      ASSETS: {
        fetch: async request => {
          assetFetches += 1;
          assert.equal(new URL(request.url).pathname, pathname,
            pathname + ' changed before static asset forwarding.');
          return new Response('static asset', { status: 200, headers: { 'X-CURIOID-TEST': 'preserved' } });
        },
      },
    },
  );
  assert.equal(assetFetches, 1, pathname + ' did not forward exactly once through env.ASSETS.fetch().');
  for (const name of requiredHeaders) assert.ok(response.headers.has(name), pathname + ' is missing ' + name);
  for (const [name, value] of Object.entries(metadata)) {
    assert.equal(response.headers.get(name), value, pathname + ' is missing exact release metadata ' + name);
  }
  assert.equal(response.headers.get('X-CURIOID-TEST'), 'preserved', pathname + ' lost its asset header.');
  if (pathname === '/') assert.ok(response.headers.has('Speculation-Rules'), 'Homepage Speculation-Rules header is missing.');
  const csp = response.headers.get('Content-Security-Policy') || '';
  assert.ok(!/'unsafe-inline'|'unsafe-eval'/.test(csp), pathname + ' contains forbidden global CSP escape tokens.');
  return response;
}

const homepage = await testPath('/');
assert.ok(!/\bno-transform\b/i.test(homepage.headers.get('Cache-Control') || ''),
  'Homepage Cache-Control still disables compression.');
const stillwater = await testPath('/apps/stillwater/');
for (const hash of stillwaterHashes) {
  assert.ok((stillwater.headers.get('Content-Security-Policy') || '').includes(hash),
    'Stillwater response is missing exact approved style hash: ' + hash);
}
await testPath('/apps/espen-pro/');
const doors98 = await testPath('/doors98-v86-frame.html');
assert.match(doors98.headers.get('Content-Security-Policy') || '', /default-src 'none'/,
  'Doors98 isolated frame lost its restrictive CSP.');
const serviceWorker = await testPath('/service-worker-current.js');
assert.match(serviceWorker.headers.get('Cache-Control') || '', /no-store/,
  'Service-worker no-store policy was not preserved.');

for (const appRule of allowlist.rules) {
  const rootPath = appRule.path.startsWith('/curioid/')
    ? appRule.path.slice('/curioid'.length)
    : appRule.path;
  const probePath = rootPath.endsWith('/*')
    ? rootPath.slice(0, -1) + '__csp-verification__'
    : rootPath;
  const response = await testPath(probePath);
  const csp = response.headers.get('Content-Security-Policy') || '';
  for (const hash of appRule.styleElementHashes || []) {
    assert.ok(csp.includes("'sha256-" + hash + "'"), probePath + ' is missing an exact style-element CSP hash.');
  }
  for (const hash of appRule.styleAttributeHashes || []) {
    assert.ok(csp.includes("'sha256-" + hash + "'"), probePath + ' is missing an exact style-attribute CSP hash.');
  }
  if ((appRule.styleAttributeHashes || []).length) {
    assert.ok(/style-src-attr[^;]*'unsafe-hashes'/i.test(csp), probePath + ' is missing unsafe-hashes for exact style attributes.');
  }
}

let redirectAssetFetches = 0;
const legacyRedirect = await imported.default.fetch(
  new Request('https://curioid.pages.dev/curioid/apps/espen-pro/?source=legacy'),
  { ASSETS: { fetch: async () => { redirectAssetFetches += 1; return new Response('unexpected'); } } },
);
assert.equal(redirectAssetFetches, 0, 'Legacy /curioid redirect unexpectedly fetched a static asset.');
assert.equal(legacyRedirect.status, 301, 'Legacy /curioid redirect status changed.');
assert.equal(legacyRedirect.headers.get('Location'),
  'https://curioid.pages.dev/apps/espen-pro/?source=legacy',
  'Legacy /curioid redirect target or query string changed.');
for (const name of requiredHeaders) assert.ok(legacyRedirect.headers.has(name), 'Legacy redirect is missing ' + name);
for (const [name, value] of Object.entries(metadata)) {
  assert.equal(legacyRedirect.headers.get(name), value, 'Legacy redirect is missing release metadata ' + name);
}

console.log(
  'CURIOID_PAGES_ADVANCED_MODE_SECURITY_V1 verified: all static assets forwarded through env.ASSETS.fetch; ' +
  'six security headers and release metadata applied; Speculation-Rules preserved; legacy 301 redirects preserved; ' +
  'Stillwater, Doors98 and all ' + allowlist.rules.length + ' exact app CSP routes passed.',
);
