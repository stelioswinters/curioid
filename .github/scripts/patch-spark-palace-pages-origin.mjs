#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const sourcePath = path.resolve(process.argv[2] || 'website/spark-palace.html');
if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
  throw new Error('Spark Palace source HTML is missing: ' + sourcePath);
}
const original = fs.readFileSync(sourcePath, 'utf8');
const pagesOrigin = 'https://curioid.pages.dev';
const pagesOriginToken = '"' + pagesOrigin + '"';
const anchor = 'const trusted = new Set(["https://stelioswinters.com","https://www.stelioswinters.com","https://stelioswinters.github.io"]);';
const replacement = 'const trusted = new Set(["https://stelioswinters.com","https://www.stelioswinters.com","https://stelioswinters.github.io","https://curioid.pages.dev"]);';
const occurrences = original.split(pagesOriginToken).length - 1;
let updated = original;
if (occurrences === 0) {
  const count = original.split(anchor).length - 1;
  assert.equal(count, 1, 'Expected exactly one Spark Palace trusted-parent origin list.');
  updated = original.replace(anchor, replacement);
} else {
  assert.equal(occurrences, 1, 'Pages origin must appear exactly once in the Spark Palace trusted list.');
  assert.equal(original.split(anchor).length - 1, 0, 'Legacy origin list still exists beside the Pages origin.');
}
assert.ok(updated.includes(replacement), 'Spark Palace must trust the exact canonical Pages origin.');
assert.ok(!updated.includes('https://*.pages.dev'), 'Wildcard Pages origins are not allowed.');
assert.ok(!updated.includes('http://curioid.pages.dev'), 'An insecure Pages origin is not allowed.');

const startToken = 'const expectedParentOrigin = (() => {';
const start = updated.indexOf(startToken);
const endToken = '})();';
const end = updated.indexOf(endToken, start);
assert.ok(start >= 0 && end > start, 'Spark Palace expected-parent-origin resolver is missing.');
const resolver = updated.slice(start, end + endToken.length) +
  '\nglobalThis.__sparkExpectedParentOrigin = expectedParentOrigin;';

function evaluateOrigin(referrer, ownOrigin = 'null', topLevel = false) {
  const window = {};
  window.parent = topLevel ? window : {};
  const context = {
    window,
    document: { referrer },
    location: { origin: ownOrigin },
    URL,
  };
  vm.runInNewContext(resolver, context, { timeout: 1000 });
  return context.__sparkExpectedParentOrigin;
}

assert.equal(evaluateOrigin('https://curioid.pages.dev/apps/spark-palace/'), pagesOrigin,
  'The canonical Pages deployment must pass the wallet bridge origin check.');
assert.equal(evaluateOrigin('https://stelioswinters.com/curioid/apps/spark-palace/'), 'https://stelioswinters.com',
  'The primary custom domain must remain trusted.');
assert.equal(evaluateOrigin('https://www.stelioswinters.com/curioid/apps/spark-palace/'), 'https://www.stelioswinters.com',
  'The www custom domain must remain trusted.');
assert.equal(evaluateOrigin('https://stelioswinters.github.io/curioid/apps/spark-palace/'), 'https://stelioswinters.github.io',
  'The GitHub Pages origin must remain trusted.');
assert.equal(evaluateOrigin('https://evil.example/'), '',
  'An untrusted origin must never be permitted to receive the House Chips channel.');
assert.equal(evaluateOrigin('https://curioid.pages.dev/', 'null', true), '',
  'The standalone game must not trust a parent origin when there is no parent window.');

if (updated !== original) fs.writeFileSync(sourcePath, updated, 'utf8');
console.log('Spark Palace trusted-parent origin verified: curioid.pages.dev and existing production origins are allowed; untrusted origins and wildcard Pages origins remain rejected.');
console.log('Updated source: ' + sourcePath + (updated === original ? ' (already patched)' : ' (patched idempotently).'));
