#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const requestedPath = path.resolve(process.argv[2] || 'website/spark-palace.html');
const websiteRoot = path.dirname(requestedPath);
const sourcePaths = [
  requestedPath,
  path.join(websiteRoot, 'v2/public/games/spark-palace.html'),
];
for (const sourcePath of sourcePaths) {
  if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
    throw new Error('Required Spark Palace source HTML is missing: ' + sourcePath);
  }
}

const pagesOrigin = 'https://stelioswinters.github.io';
const pagesOriginToken = '"' + pagesOrigin + '"';
const anchor = 'const trusted = new Set(["https://stelioswinters.com","https://www.stelioswinters.com","https://stelioswinters.github.io"]);'
const retiredPagesOrigin = 'https://' + ['curioid','pages.dev'].join('.');
const previousPagesAnchor = 'const trusted = new Set(["https://stelioswinters.com","https://www.stelioswinters.com","https://stelioswinters.github.io","' + retiredPagesOrigin + '"]);';
const replacement = 'const trusted = new Set(["https://stelioswinters.github.io"]);';

function patchSource(sourcePath) {
  const original = fs.readFileSync(sourcePath, 'utf8');
  const existingCount = original.split(pagesOriginToken).length - 1;
  let updated = original;
  if (original.includes(replacement)) {
    updated = original;
  } else if (original.includes(previousPagesAnchor)) {
    updated = original.replace(previousPagesAnchor, replacement);
  } else if (original.includes(anchor)) {
    updated = original.replace(anchor, replacement);
  } else {
    throw new Error('Spark Palace trusted-parent origin list changed unexpectedly: ' + sourcePath);
  }

  assert.ok(updated.includes(replacement), 'Spark Palace must trust the exact canonical Pages origin: ' + sourcePath);
  assert.ok(!updated.includes('https://*.pages.dev'), 'Wildcard Pages origins are not allowed: ' + sourcePath);
  assert.ok(!updated.includes('http://stelioswinters.github.io'), 'An insecure Pages origin is not allowed: ' + sourcePath);
  const trustedList = updated.match(/const trusted = new Set\(\[([^\]]*)\]\);/);
  assert.ok(trustedList, 'Spark Palace trusted-parent origin list is missing: ' + sourcePath);
  assert.equal(trustedList[1].trim(), '"https://stelioswinters.github.io"',
    'Spark Palace must trust only the canonical Pages origin: ' + sourcePath);

  const startToken = 'const expectedParentOrigin = (() => {';
  const start = updated.indexOf(startToken);
  const endToken = '})();';
  const end = updated.indexOf(endToken, start);
  assert.ok(start >= 0 && end > start, 'Spark Palace expected-parent-origin resolver is missing: ' + sourcePath);
  const resolver = updated.slice(start, end + endToken.length) +
    '\nglobalThis.__sparkExpectedParentOrigin = expectedParentOrigin;';
  return { original, updated, resolver };
}

const patched = sourcePaths.map(sourcePath => ({ sourcePath, ...patchSource(sourcePath) }));
const referenceResolver = patched[0].resolver;
for (const item of patched.slice(1)) {
  assert.equal(item.resolver, referenceResolver,
    'Legacy and CURIOID 2.1 Spark Palace copies must use the same parent-origin resolver.');
}

function evaluateOrigin(referrer, ownOrigin = 'null', topLevel = false) {
  const window = {};
  window.parent = topLevel ? window : {};
  const context = {
    window,
    document: { referrer },
    location: { origin: ownOrigin },
    URL,
  };
  vm.runInNewContext(referenceResolver, context, { timeout: 1000 });
  return context.__sparkExpectedParentOrigin;
}

assert.equal(evaluateOrigin('https://stelioswinters.github.io/apps/spark-palace/'), pagesOrigin,
  'The canonical Pages deployment must pass the wallet bridge origin check.');
assert.equal(evaluateOrigin('https://stelioswinters.com/curioid/apps/spark-palace/'), '',
  'The retired primary custom domain must be rejected.');
assert.equal(evaluateOrigin('https://www.stelioswinters.com/curioid/apps/spark-palace/'), '',
  'The retired www custom domain must be rejected.');
assert.equal(evaluateOrigin('https://stelioswinters.github.io/curioid/apps/spark-palace/'), pagesOrigin,
  'The legacy nested path on the exact canonical GitHub origin remains trusted as the same origin.');
assert.equal(evaluateOrigin('https://evil.example/'), '',
  'An untrusted origin must never be permitted to receive the House Chips channel.');
assert.equal(evaluateOrigin('https://stelioswinters.github.io/', 'null', true), '',
  'The standalone game must not trust a parent origin when there is no parent window.');

for (const item of patched) {
  if (item.updated !== item.original) fs.writeFileSync(item.sourcePath, item.updated, 'utf8');
  console.log('Updated: ' + item.sourcePath + (item.updated === item.original ? ' (already patched)' : ' (patched idempotently).'));
}
console.log('Spark Palace trusted-parent origin verified in both game copies: only https://stelioswinters.github.io is allowed; retired custom domains, untrusted origins, wildcard Pages origins, and standalone parent channels are rejected; the old nested path remains same-origin until canonical route rewriting.');
