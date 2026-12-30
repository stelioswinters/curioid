#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [pathnameInput, headersPath] = process.argv.slice(2);
if (!pathnameInput || !headersPath) {
  throw new Error('Usage: verify-live-app-style-csp.mjs <absolute-route> <curl-response-headers.txt>');
}
// Accept a route URL with harmless query/hash data (for example,
// /apps/doors98/?workspace=sandbox-os), but validate and match only its
// pathname. Reject external origins, backslashes, encoded separators and
// traversal segments before consulting the exact route-scoped hash allowlist.
const routeInput = pathnameInput.startsWith('/') ? pathnameInput : '/' + pathnameInput;
if (routeInput.startsWith('//') || routeInput.includes('\\') || /:\/\//.test(routeInput) ||
    /[\u0000-\u001f\u007f]/.test(routeInput)) {
  throw new Error('Unsafe app route supplied to CSP verifier: ' + routeInput);
}
const rawPathname = routeInput.split(/[?#]/, 1)[0];
if (/%2f|%5c/i.test(rawPathname)) {
  throw new Error('Unsafe encoded path separator supplied to CSP verifier: ' + routeInput);
}
for (const segment of rawPathname.split('/')) {
  let decodedSegment;
  try {
    decodedSegment = decodeURIComponent(segment);
  } catch {
    throw new Error('Malformed encoded path segment supplied to CSP verifier: ' + routeInput);
  }
  if (decodedSegment === '.' || decodedSegment === '..' || decodedSegment.includes('/') || decodedSegment.includes('\\')) {
    throw new Error('Unsafe path traversal supplied to CSP verifier: ' + routeInput);
  }
}
let parsedRoute;
try {
  parsedRoute = new URL(routeInput, 'https://curioid.invalid');
} catch {
  throw new Error('Invalid app route supplied to CSP verifier: ' + routeInput);
}
if (parsedRoute.origin !== 'https://curioid.invalid' || !parsedRoute.pathname.startsWith('/')) {
  throw new Error('App CSP verifier accepts only same-origin absolute paths: ' + routeInput);
}
const pathname = parsedRoute.pathname;
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const allowlistPath = path.join(scriptDirectory, 'live-app-style-csp-allowlist.json');
const allowlist = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
assert.equal(allowlist.schemaVersion, 1, 'App CSP allowlist schema version is unsupported.');
assert.ok(allowlist.rules.length >= 25, 'Expected the original app CSP routes plus dynamically derived final HTML routes.');

const rawHeaders = fs.readFileSync(headersPath, 'utf8');
const responseBlocks = rawHeaders.split(/(?=^HTTP\/\d(?:\.\d)?\s+\d{3}\b)/im).filter(value => value.trim());
assert.ok(responseBlocks.length, 'No HTTP response header block was found for ' + pathname);
const finalBlock = responseBlocks.at(-1);
const headers = new Map();
for (const line of finalBlock.split(/\r?\n/)) {
  const colon = line.indexOf(':');
  if (colon < 1) continue;
  headers.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
}
const csp = headers.get('content-security-policy') || '';
assert.ok(csp, 'Live app response is missing Content-Security-Policy: ' + pathname);
assert.ok(/object-src\s+'none'/i.test(csp), 'Live app CSP is missing object-src none: ' + pathname);
assert.ok(/base-uri\s+'self'/i.test(csp), 'Live app CSP is missing base-uri self: ' + pathname);
assert.ok(!/style-src-elem[^;]*'unsafe-inline'/i.test(csp), 'Live app CSP uses unsafe-inline in style-src-elem: ' + pathname);
assert.ok(!/style-src-attr[^;]*'unsafe-inline'/i.test(csp), 'Live app CSP uses unsafe-inline in style-src-attr: ' + pathname);

const allowlistRoutePath = pathname === '/curioid' || pathname.startsWith('/curioid/')
  ? pathname.slice('/curioid'.length) || '/'
  : pathname;
// Cloudflare Pages serves standalone *.html game documents through clean URLs
// as well as explicit .html paths. Resolve both forms to the same exact
// allowlist rule so a clean URL cannot silently fall back to global CSP.
const allowlistRouteCandidates = new Set([allowlistRoutePath]);
if (!allowlistRoutePath.endsWith('/') && !allowlistRoutePath.endsWith('.html')) {
  allowlistRouteCandidates.add(allowlistRoutePath + '.html');
}
const matching = allowlist.rules.filter(rule => [...allowlistRouteCandidates].some(candidate =>
  rule.path.endsWith('/*')
    ? candidate.startsWith(rule.path.slice(0, -1))
    : candidate === rule.path
));
if (matching.length > 1) {
  matching.sort((a, b) => b.path.length - a.path.length);
}
const rule = matching[0];
if (rule) {
  const elementDirective = csp.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
  const attributeDirective = csp.match(/(?:^|;)\s*style-src-attr\s+([^;]*)/i);
  if ((rule.styleElementHashes || []).length) {
    assert.ok(elementDirective, 'Live app CSP has no style-src-elem directive: ' + pathname);
    for (const hash of rule.styleElementHashes) {
      assert.ok(elementDirective[1].includes("'sha256-" + hash + "'"),
        'Live app CSP is missing an exact style-element hash for ' + pathname + ': ' + hash);
    }
  }
  if ((rule.styleAttributeHashes || []).length) {
    assert.ok(attributeDirective, 'Live app CSP has no style-src-attr directive: ' + pathname);
    assert.ok(attributeDirective[1].includes("'unsafe-hashes'"),
      'Live app CSP lacks unsafe-hashes for exact attributes: ' + pathname);
    for (const hash of rule.styleAttributeHashes) {
      assert.ok(attributeDirective[1].includes("'sha256-" + hash + "'"),
        'Live app CSP is missing an exact style-attribute hash for ' + pathname + ': ' + hash);
    }
  }
  console.log('PASS ' + pathname + ': ' + (rule.styleElementHashes || []).length +
    ' exact element hashes, ' + (rule.styleAttributeHashes || []).length + ' exact attribute hashes.');
} else {
  console.log('PASS ' + pathname + ': global restrictive CSP verified; no app-specific hash exception is required.');
}
