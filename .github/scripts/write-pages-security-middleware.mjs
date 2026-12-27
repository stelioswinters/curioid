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
  '  return updated;',
  '}',
  '',
].join('\n');

const functionDirectory = path.resolve(process.argv[3] || path.join(path.dirname(dist), '../../functions'));
fs.mkdirSync(functionDirectory, { recursive: true });
const output = path.join(functionDirectory, '_middleware.js');
fs.writeFileSync(output, middleware, 'utf8');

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
  assert.equal(result.headers.get('X-CURIOID-TEST'), 'preserved', pathname + ' lost an existing response header.');
  return result;
}

const homepage = await testPath('/');
const application = await testPath('/apps/stillwater/');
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
console.log('Pages security middleware generated and verified: six required headers, four route classes, response header preservation, and Doors98-specific CSP.');
