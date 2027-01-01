#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const htmlPath = path.join(dist, 'games/spark-palace.html');
const parentPagePath = path.join(dist, 'apps/spark-palace/index.html');
const hostScriptPath = path.join(dist, 'spark-palace-host.js');
if (!fs.existsSync(htmlPath)) throw new Error('Built Spark Palace game is missing: ' + htmlPath);
if (!fs.existsSync(parentPagePath)) throw new Error('Built Spark Palace host route is missing: ' + parentPagePath);
if (!fs.existsSync(hostScriptPath)) throw new Error('Built Spark Palace wallet host script is missing: ' + hostScriptPath);
const html = fs.readFileSync(htmlPath, 'utf8');
const parentPage = fs.readFileSync(parentPagePath, 'utf8');
const hostScript = fs.readFileSync(hostScriptPath, 'utf8');
assert.ok(/id=["']spark-palace-game["'][^>]*sandbox=["']allow-scripts allow-downloads["']/.test(parentPage),
  'Spark Palace must retain its opaque-origin iframe sandbox without same-origin access.');
assert.ok(parentPage.includes("games/spark-palace.html"), 'Spark Palace host route must load the built standalone game asset.');
assert.ok(hostScript.includes("event.source !== frame?.contentWindow") && hostScript.includes("event.origin !== 'null'") &&
  hostScript.includes("message.hostToken !== hostToken"),
  'Spark Palace host must authenticate the opaque iframe by exact frame window, null sandbox origin, and per-load host token.');
assert.ok(html.includes('https://curioid.pages.dev'),
  'Built Spark Palace page does not trust the canonical Pages deployment origin.');
const builtTrustedList = html.match(/const trusted = new Set\(\[([^\]]*)\]\);/);
assert.ok(builtTrustedList, 'Built Spark Palace wallet bridge trusted-origin list is missing.');
assert.equal(builtTrustedList[1].trim(), '\"https://curioid.pages.dev\"',
  'Built Spark Palace wallet bridge must trust only the canonical Pages origin.');
assert.ok(!html.includes('stelioswinters.com') && !html.includes('stelioswinters.github.io'),
  'Built Spark Palace must not contain retired or alternate production hostnames.');
assert.ok(!html.includes('https://*.pages.dev'), 'Built Spark Palace uses an unsafe wildcard Pages origin.');

const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match => !/\bsrc\s*=/.test(match[1]));
assert.equal(inlineScripts.length, 1, 'Expected exactly one inline Spark Palace application script.');
const inlineHash = createHash('sha256').update(inlineScripts[0][2], 'utf8').digest('base64');
const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i);
assert.ok(csp, 'Built Spark Palace meta CSP is missing.');
assert.ok(csp[1].includes('&#x27;sha256-' + inlineHash + '&#x27;'),
  'Spark Palace inline script SHA-256 does not match the generated CSP hash.');

const startToken = 'const expectedParentOrigin = (() => {';
const start = inlineScripts[0][2].indexOf(startToken);
const endToken = '})();';
const end = inlineScripts[0][2].indexOf(endToken, start);
assert.ok(start >= 0 && end > start, 'Built wallet bridge origin resolver is missing.');
const resolver = inlineScripts[0][2].slice(start, end + endToken.length) +
  '\nglobalThis.__sparkExpectedParentOrigin = expectedParentOrigin;';
function expectedOrigin(referrer, ownOrigin='null', topLevel=false) {
  const window = {};
  window.parent = topLevel ? window : {};
  const sandbox = { window, document: { referrer }, location: { origin: ownOrigin }, URL };
  vm.runInNewContext(resolver, sandbox, { timeout: 1000 });
  return sandbox.__sparkExpectedParentOrigin;
}
assert.equal(expectedOrigin('https://curioid.pages.dev/apps/spark-palace/'), 'https://curioid.pages.dev');
assert.equal(expectedOrigin('https://stelioswinters.com/curioid/apps/spark-palace/'), '');
assert.equal(expectedOrigin('https://www.stelioswinters.com/curioid/apps/spark-palace/'), '');
assert.equal(expectedOrigin('https://stelioswinters.github.io/curioid/apps/spark-palace/'), '');
assert.equal(expectedOrigin('https://evil.example/'), '');
assert.equal(expectedOrigin('https://curioid.pages.dev/', 'null', true), '');

console.log('Built Spark Palace wallet-origin and CSP regression passed: only canonical Pages origin trusted, retired and alternate hosts rejected, hostile origin rejected, standalone mode isolated, and inline SHA-256 pin matches.');
