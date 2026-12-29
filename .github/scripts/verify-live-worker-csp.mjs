#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const [headersFile, policyFile, policyPath = '/curioid/'] = process.argv.slice(2);
if (!headersFile || !policyFile || !policyPath.startsWith('/')) {
  throw new Error('Usage: verify-live-worker-csp.mjs <curl-response-headers.txt> <edge-security-policy.json> [request-path]');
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
assert.equal(headers.get('x-curioid-edge-policy-fingerprint'), policy.fingerprint,
  'Live Worker response does not use the exact fingerprint-addressed edge policy.');
const globalRule = policy.rules.find(rule => rule.pattern === '/*');
assert.ok(globalRule, 'Published edge security policy is missing its global /* rule.');

function matchesPattern(pattern, pathname) {
  const parts = pattern.split('*');
  if (parts.length === 1) return pathname === pattern;
  let cursor = 0;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (!part) continue;
    const found = pathname.indexOf(part, cursor);
    if (found < 0) return false;
    if (index === 0 && !pattern.startsWith('*') && found !== 0) return false;
    cursor = found + part.length;
  }
  return pattern.endsWith('*') || cursor === pathname.length;
}

// The edge Worker evaluates both the public /curioid/... path and the
// root-mounted Pages alias path. Mirror its toStaticPolicyPath() mapping
// exactly; checking only one view can miss a later matching CSP override.
const sitePrefix = '/curioid';
const staticPolicyPath = policyPath === sitePrefix || policyPath === sitePrefix + '/'
  ? '/'
  : policyPath.startsWith(sitePrefix + '/')
    ? policyPath.slice(sitePrefix.length)
    : policyPath;
const effectiveHeaders = new Map(Object.entries(globalRule.headers || {}).map(([name, value]) => [name.toLowerCase(), value]));
for (const rule of policy.rules) {
  if (!matchesPattern(rule.pattern, policyPath) && !matchesPattern(rule.pattern, staticPolicyPath)) continue;
  for (const name of rule.removals || []) effectiveHeaders.delete(String(name).toLowerCase());
  for (const [name, value] of Object.entries(rule.headers || {})) effectiveHeaders.set(name.toLowerCase(), value);
}
const expectedCsp = effectiveHeaders.get('content-security-policy');
assert.ok(typeof expectedCsp === 'string' && expectedCsp.length > 0,
  'Published effective edge policy is missing Content-Security-Policy for ' + policyPath + '.');

const expectedSpeculationRules = effectiveHeaders.get('speculation-rules');
if (expectedSpeculationRules) {
  assert.equal(headers.get('speculation-rules'), expectedSpeculationRules,
    'Live Worker Speculation-Rules does not match the effective policy for ' + policyPath + '.');
}

const liveCsp = headers.get('content-security-policy') || '';
assert.ok(liveCsp, 'Live Worker response is missing Content-Security-Policy.');
if (liveCsp !== expectedCsp) {
  const digest = value => createHash('sha256').update(value).digest('hex');
  let firstDiff = 0;
  while (firstDiff < Math.min(liveCsp.length, expectedCsp.length) && liveCsp[firstDiff] === expectedCsp[firstDiff]) firstDiff += 1;
  const rawCspLines = lastBlock.split(/\r?\n/).filter(line => /^content-security-policy:/i.test(line));
  throw new Error([
    'Live Worker CSP does not exactly match the effective published edge-security-policy.json for ' + policyPath + '.',
    'This is a confirmed header mismatch, not a generic policy failure.',
    'Live: ' + liveCsp.length + ' characters, sha256=' + digest(liveCsp) + '.',
    'Expected: ' + expectedCsp.length + ' characters, sha256=' + digest(expectedCsp) + '.',
    'First differing character at offset ' + firstDiff + '.',
    'Live excerpt: ' + JSON.stringify(liveCsp.slice(Math.max(0, firstDiff - 100), firstDiff + 220)),
    'Expected excerpt: ' + JSON.stringify(expectedCsp.slice(Math.max(0, firstDiff - 100), firstDiff + 220)),
    'Raw CSP headers in the final HTTP response block: ' + (rawCspLines.join(' | ') || 'none'),
  ].join('\n'));
}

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
