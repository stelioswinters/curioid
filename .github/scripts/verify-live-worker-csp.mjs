#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

const [headersFile, policyFile] = process.argv.slice(2);
if (!headersFile || !policyFile) {
  throw new Error('Usage: verify-live-worker-csp.mjs <curl-response-headers.txt> <edge-security-policy.json>');
}

const source = fs.readFileSync(headersFile, 'utf8');
const blocks = source.split(/(?=^HTTP\/\d(?:\.\d)?\s+\d{3}\b)/im).filter(value => value.trim());
assert.ok(blocks.length, 'No HTTP response header block was found.');
const lastBlock = blocks.at(-1);
const headers = new Map();
for (const line of lastBlock.split(/\r?\n/)) {
  const colon = line.indexOf(':');
  if (colon < 1) continue;
  headers.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
}

for (const [name, expected] of [
  ['x-curioid-edge-policy', 'v1'],
  ['strict-transport-security', 'max-age=31536000'],
  ['x-content-type-options', 'nosniff'],
  ['x-frame-options', 'SAMEORIGIN'],
  ['referrer-policy', 'strict-origin-when-cross-origin'],
]) {
  assert.equal(headers.get(name), expected, 'Live Worker response has an incorrect ' + name + ' header.');
}
assert.ok(headers.has('permissions-policy'), 'Live Worker response is missing Permissions-Policy.');
const cacheControl = headers.get('cache-control') || '';
assert.ok(!/(?:^|,)\s*no-transform\s*(?:,|$)/i.test(cacheControl), 'Live Worker response still disables Cloudflare edge compression.');

const policy = JSON.parse(fs.readFileSync(policyFile, 'utf8'));
assert.equal(policy?.version, 1, 'Published edge security policy has an unsupported version.');
assert.ok(Array.isArray(policy.rules) && policy.rules.length > 0, 'Published edge security policy has no rules.');
const globalRule = policy.rules.find(rule => rule.pattern === '/*');
assert.ok(globalRule, 'Published edge security policy is missing its global /* rule.');
const expectedCsp = globalRule.headers?.['Content-Security-Policy'];
assert.ok(typeof expectedCsp === 'string' && expectedCsp.length > 0, 'Published global edge policy is missing Content-Security-Policy.');

const liveCsp = headers.get('content-security-policy') || '';
assert.ok(liveCsp, 'Live Worker response is missing Content-Security-Policy.');
assert.equal(
  liveCsp,
  expectedCsp,
  'Live Worker CSP does not exactly match the current published edge-security-policy.json. The Worker policy revision is stale or the wrong route policy was applied.',
);

for (const [directive, required] of [
  ['default-src', "'self'"],
  ['base-uri', "'self'"],
  ['object-src', "'none'"],
  ['frame-ancestors', "'self'"],
]) {
  const match = liveCsp.match(new RegExp('(?:^|;)\\s*' + directive + '\\s+([^;]*)', 'i'));
  assert.ok(match && match[1].split(/\s+/).includes(required),
    'Live Worker CSP is missing required ' + directive + ' ' + required + '.');
}

const scriptDirective = liveCsp.match(/(?:^|;)\s*script-src(?:-elem)?\s+([^;]*)/i);
assert.ok(scriptDirective, 'Live Worker CSP is missing script-src.');
assert.ok(!/script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(liveCsp),
  'Live Worker CSP contains unsafe-inline in a script directive.');
const styleElementDirective = liveCsp.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
assert.ok(styleElementDirective, 'Live Worker CSP is missing style-src-elem.');
assert.ok(!/style-src-elem[^;]*'unsafe-inline'/i.test(liveCsp),
  'Live Worker CSP contains unsafe-inline in style-src-elem.');

console.log('Live Worker security headers and exact CSP verified against the current published edge-security-policy.json; no unsafe-inline.');
