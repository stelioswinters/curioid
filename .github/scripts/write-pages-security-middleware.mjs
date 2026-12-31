#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const policyPath = path.join(dist, 'edge-security-policy.json');
if (!fs.existsSync(policyPath)) throw new Error('Generated edge security policy is missing: ' + policyPath);
const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
if (!Array.isArray(policy.rules) || policy.rules.length === 0) {
  throw new Error('Generated edge security policy contains no path rules.');
}
if (!/^[a-f0-9]{64}$/i.test(policy.fingerprint || '')) {
  throw new Error('Generated edge security policy fingerprint is missing or malformed.');
}
const releasePath = path.join(dist, 'curioid-release.json');
if (!fs.existsSync(releasePath)) throw new Error('Production release identity is missing: ' + releasePath);
const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
if (release.site !== 'CURIOID' || release.branch !== 'main' || release.environment !== 'production' ||
    !/^[a-f0-9]{40,64}$/i.test(release.commit || '')) {
  throw new Error('Pages security middleware requires the exact canonical production release identity.');
}
const edgePolicyMetadata = {
  'X-CURIOID-Edge-Policy': 'v1',
  'X-CURIOID-Edge-Policy-Revision': release.commit.toLowerCase(),
  'X-CURIOID-Edge-Policy-Fingerprint': policy.fingerprint.toLowerCase(),
  'X-CURIOID-Edge-Policy-Mode': 'enforced',
  'X-CURIOID-CSP-Nonce-Mode': 'static-hashes',
};

const required = [
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Content-Security-Policy',
];
const globalRule = policy.rules.find(rule => rule.pattern === '/*');
if (!globalRule) throw new Error('Global /* security rule is missing.');
for (const name of required) {
  if (!globalRule.headers?.[name]) throw new Error('Global security header is missing: ' + name);
}
const globalCsp = globalRule.headers['Content-Security-Policy'];
const rootCacheControlRules = policy.rules.filter(rule =>
  (rule.pattern === '/*' || rule.pattern === '/') && typeof rule.headers?.['Cache-Control'] === 'string',
);
if (!rootCacheControlRules.length) throw new Error('Global Cache-Control rule is missing.');
if (rootCacheControlRules.some(rule =>
  /(?:^|,)\s*no-transform\s*(?:,|$)/i.test(rule.headers['Cache-Control']),
)) throw new Error('Global Cache-Control still includes no-transform and disables edge compression.');
const repoRoot = path.resolve(dist, '../../..');
const appStyleAllowlistPath = path.join(repoRoot, '.github/scripts/live-app-style-csp-allowlist.json');
if (!fs.existsSync(appStyleAllowlistPath)) throw new Error('App style CSP allowlist is missing.');
const appStyleAllowlist = JSON.parse(fs.readFileSync(appStyleAllowlistPath, 'utf8'));
if (appStyleAllowlist.schemaVersion !== 1 || !Array.isArray(appStyleAllowlist.rules) || appStyleAllowlist.rules.length < 25) {
  throw new Error('App style CSP allowlist has an unsupported schema or route count.');
}
for (const appRule of appStyleAllowlist.rules) {
  if (typeof appRule.path !== 'string' || !appRule.path.startsWith('/') ||
      (appRule.path.includes('*') && (!appRule.path.endsWith('/*') || appRule.path.indexOf('*') !== appRule.path.length - 1)) ||
      appRule.path.includes('?') || appRule.path.includes('#')) {
    throw new Error('Unsupported app style CSP path: ' + String(appRule.path));
  }
  for (const hash of [...(appRule.styleElementHashes || []), ...(appRule.styleAttributeHashes || [])]) {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(hash)) throw new Error('Malformed app style CSP hash: ' + hash);
  }
}
const stillwaterStyleHashes = [
  "'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ='",
  "'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo='",
  "'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc='",
];
const styleElementPolicy = globalCsp.split(';').find(part => /^\s*style-src-elem\s+/i.test(part)) || '';
if (!stillwaterStyleHashes.every(hash => styleElementPolicy.includes(hash))) {
  throw new Error('Global CSP is missing one or more exact observed Stillwater style hashes.');
}
if (/style-src-elem[^;]*'unsafe-inline'/i.test(globalCsp)) {
  throw new Error('Global style-src-elem policy must not use unsafe-inline.');
}
for (const rule of policy.rules) {
  if (typeof rule.pattern !== 'string' || !rule.pattern.startsWith('/')) {
    throw new Error('Unsupported Pages header pattern: ' + String(rule.pattern));
  }
  if (rule.pattern.includes('*') && !rule.pattern.endsWith('/*')) {
    throw new Error('Unsupported wildcard pattern in Pages header policy: ' + rule.pattern);
  }
  if (rule.headers && typeof rule.headers !== 'object') {
    throw new Error('Invalid header map for Pages pattern: ' + rule.pattern);
  }
}

const middleware = [
  '// Generated from edge-security-policy.json. Do not edit by hand.',
  'const policy = ' + JSON.stringify(policy) + ';',
  'const edgePolicyMetadata = ' + JSON.stringify(edgePolicyMetadata) + ';',
  'const appStyleCspAllowlist = ' + JSON.stringify(appStyleAllowlist.rules) + ';',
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
  "  if (pattern.endsWith('/*')) return pathname.startsWith(pattern.slice(0, -1));",
  '  return pathname === pattern;',
  '}',
  '',
  'export async function onRequest(context) {',
  '  const response = await context.next();',
  '  const url = new URL(context.request.url);',
  '  const updated = new Response(response.body, response);',
  '  for (const rule of policy.rules) {',
  '    if (!matchesPath(url.pathname, rule.pattern)) continue;',
  '    for (const name of rule.removals || []) updated.headers.delete(name);',
  '    for (const [name, value] of Object.entries(rule.headers || {})) {',
  "      if (name.toLowerCase() === 'strict-transport-security' && url.protocol !== 'https:') continue;",
  '      updated.headers.set(name, value);',
  '    }',
  '  }',
  '  let responseCsp = updated.headers.get("Content-Security-Policy");',
  '  if (responseCsp) {',
  '    for (const appRule of appStyleCspAllowlist) {',
  '      const appStylePathname = url.pathname === "/curioid" ? "/" : url.pathname.startsWith("/curioid/") ? url.pathname.slice("/curioid".length) : url.pathname;',
  '      if (!matchesPath(appStylePathname, appRule.path)) continue;',
  '      if (appRule.styleElementHashes?.length) responseCsp = extendStyleDirective(responseCsp, "style-src-elem", appRule.styleElementHashes, false);',
  '      if (appRule.styleAttributeHashes?.length) responseCsp = extendStyleDirective(responseCsp, "style-src-attr", appRule.styleAttributeHashes, true);',
  '    }',
  '    updated.headers.set("Content-Security-Policy", responseCsp);',
  '  }',
  '  for (const [name, value] of Object.entries(edgePolicyMetadata)) updated.headers.set(name, value);',
  '  return updated;',
  '}',
  '',
].join('\n');

const functionDirectory = path.resolve(process.argv[3] || path.join(path.dirname(dist), '../../functions'));
fs.mkdirSync(functionDirectory, { recursive: true });
const output = path.join(functionDirectory, '_middleware.js');
fs.writeFileSync(output, middleware, 'utf8');

const routesPath = path.join(dist, '_routes.json');
const routes = { version: 1, include: ['/*'], exclude: [] };
fs.writeFileSync(routesPath, JSON.stringify(routes, null, 2) + '\\n', 'utf8');
const verifiedRoutes = JSON.parse(fs.readFileSync(routesPath, 'utf8'));
assert.deepEqual(verifiedRoutes, routes, 'Pages _routes.json does not invoke the global middleware for every route.');

const generated = fs.readFileSync(output, 'utf8');
for (const name of required) assert.ok(generated.includes(name), 'Generated middleware is missing ' + name);
assert.ok(generated.includes('await context.next()'), 'Middleware does not continue to the static asset response.');
assert.ok(generated.includes('updated.headers.set(name, value)'), 'Middleware does not apply the exported policy.');

const imported = await import('data:text/javascript;base64,' + Buffer.from(generated).toString('base64'));
assert.equal(typeof imported.onRequest, 'function', 'Generated Pages middleware does not export onRequest.');

async function testPath(pathname) {
  const original = new Response('test asset', {
    status: 200,
    headers: { 'X-CURIOID-TEST': 'preserved' },
  });
  const result = await imported.onRequest({
    request: new Request('https://curioid.pages.dev' + pathname),
    next: async () => original,
  });
  for (const name of required) {
    assert.ok(result.headers.has(name), pathname + ' is missing ' + name);
  }
  for (const [name, value] of Object.entries(edgePolicyMetadata)) {
    assert.equal(result.headers.get(name), value, pathname + ' is missing release-bound edge metadata ' + name);
  }
  assert.equal(result.headers.get('X-CURIOID-TEST'), 'preserved', pathname + ' lost an existing response header.');
  return result;
}

const homepage = await testPath('/');
assert.ok(!/\bno-transform\b/i.test(homepage.headers.get('Cache-Control') || ''),
  'Homepage response Cache-Control must not disable Cloudflare edge compression.');
const application = await testPath('/apps/stillwater/');
const mountedApp = await testPath('/curioid/apps/espen-pro/');
assert.ok((mountedApp.headers.get('Content-Security-Policy') || '').includes("'sha256-Ih/ULCVcLhQcqqONO9akc+BruWSUz/TtjPPrzz9uHxM='"), 'Mounted custom-domain app path did not receive its exact Espen Pro style hash allowlist.');
const nested = await testPath('/_astro/site.js');
const serviceWorker = await testPath('/service-worker-current.js');
const isolatedFrame = await testPath('/doors98-v86-frame.html');
assert.match(isolatedFrame.headers.get('Content-Security-Policy') || '', /default-src 'none'/,
  'Doors98 isolated frame must retain its route-specific restrictive CSP.');
assert.match(serviceWorker.headers.get('Cache-Control') || '', /no-store/,
  'Service worker must retain its no-store policy.');
assert.equal(homepage.headers.get('Content-Security-Policy'), application.headers.get('Content-Security-Policy'),
  'Global pages must receive the same published CSP.');
assert.ok(nested.headers.has('Strict-Transport-Security'), 'Nested static assets must receive HSTS.');
for (const appRule of appStyleAllowlist.rules) {
  const probePath = appRule.path.endsWith('/*')
    ? appRule.path.slice(0, -1) + '__csp-verification__'
    : appRule.path;
  const response = await testPath(probePath);
  const csp = response.headers.get('Content-Security-Policy') || '';
  for (const hash of appRule.styleElementHashes || []) {
    assert.ok(csp.includes("'sha256-" + hash + "'"), probePath + ' is missing an exact style-element CSP hash.');
  }
  for (const hash of appRule.styleAttributeHashes || []) {
    assert.ok(csp.includes("'sha256-" + hash + "'"), probePath + ' is missing an exact style-attribute CSP hash.');
  }
  assert.ok(!/style-src-elem[^;]*'unsafe-inline'/i.test(csp), probePath + ' contains unsafe-inline in style-src-elem.');
  assert.ok(!/style-src-attr[^;]*'unsafe-inline'/i.test(csp), probePath + ' contains unsafe-inline in style-src-attr.');
  if ((appRule.styleAttributeHashes || []).length) {
    assert.ok(/style-src-attr[^;]*'unsafe-hashes'/i.test(csp), probePath + ' is missing unsafe-hashes for exact style attributes.');
  }
}
console.log('Pages security middleware generated and verified: global policy unchanged, release-bound edge metadata present, explicit all-route _routes.json written, Doors98 CSP preserved, and ' +
  appStyleAllowlist.rules.length + ' exact app route overrides. No unsafe-inline style directives.');
