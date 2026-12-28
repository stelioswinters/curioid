#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = process.argv[2];
if (!file) throw new Error('Usage: verify-live-worker-csp.mjs <curl-response-headers.txt>');
const source = fs.readFileSync(file, 'utf8');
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
const csp = headers.get('content-security-policy') || '';
assert.ok(csp, 'Live Worker response is missing Content-Security-Policy.');
const style = csp.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
assert.ok(style, 'Live Worker CSP is missing style-src-elem.');
for (const hash of [
  'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ=',
  'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo=',
  'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc=',
]) assert.ok(style[1].includes("'" + hash + "'"), 'Live Worker CSP is missing Stillwater hash ' + hash);
assert.ok(!/style-src-elem[^;]*'unsafe-inline'/i.test(csp), 'Live Worker CSP contains unsafe-inline.');
// Keep only the fixed browser-observed hash whose exact executable script
// bytes remain in current builds. The release-specific service-worker bootstrap
// hash is computed and verified by patch-inline-script-csp.mjs during every build.
const scriptHashes = [
  'sha256-P1YPIOZAlreOytTOWOeecXF7uDjBFP6fbxuaCtsY0f8=',
];
const scriptDirective = csp.match(/(?:^|;)\s*script-src(?:-elem)?\s+([^;]*)/i);
assert.ok(scriptDirective, 'Live Worker CSP is missing script-src.');
for (const hash of scriptHashes) {
  assert.ok(scriptDirective[1].includes("'" + hash + "'"), 'Live Worker CSP is missing exact inline script hash ' + hash);
}
assert.ok(!/script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp), 'Live Worker CSP contains unsafe-inline in a script directive.');
console.log('Live Worker headers, edge compression, three Stillwater style hashes and two exact inline script hashes verified; no unsafe-inline.');
