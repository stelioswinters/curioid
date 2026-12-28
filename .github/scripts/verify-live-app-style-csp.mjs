#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [pathnameInput, headersPath] = process.argv.slice(2);
if (!pathnameInput || !headersPath) {
  throw new Error('Usage: verify-live-app-style-csp.mjs <absolute-route> <curl-response-headers.txt>');
}
const pathname = pathnameInput.startsWith('/') ? pathnameInput : '/' + pathnameInput;
if (pathname.includes('?') || pathname.includes('#') || pathname.includes('..')) {
  throw new Error('Unsafe app route supplied to CSP verifier: ' + pathname);
}
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const allowlistPath = path.join(scriptDirectory, 'live-app-style-csp-allowlist.json');
const allowlist = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
assert.equal(allowlist.schemaVersion, 1, 'App CSP allowlist schema version is unsupported.');
assert.equal(allowlist.rules.length, 25, 'Expected 25 exact app CSP allowlist routes.');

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
const exactInlineScriptHashes = [
  'sha256-xut0U6zrncHcJ+PeS3t6G7n4yLzaTY4oCkckmX9l0ms=',
  'sha256-JLucMN53o3SiSNlgNCVxVkQfai5rda6mDaglpBL6Thg=',
];
for (const hash of exactInlineScriptHashes) {
  assert.ok(csp.includes("'" + hash + "'"), 'Live app CSP is missing exact browser-observed inline script hash on ' + pathname + ': ' + hash);
}
assert.ok(!/script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp), 'Live app CSP uses unsafe-inline in a script directive: ' + pathname);

const allowlistRoutePath = pathname === '/curioid' || pathname.startsWith('/curioid/')
  ? pathname.slice('/curioid'.length) || '/'
  : pathname;
const matching = allowlist.rules.filter(rule => rule.path.endsWith('/*')
  ? allowlistRoutePath.startsWith(rule.path.slice(0, -1))
  : allowlistRoutePath === rule.path);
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
