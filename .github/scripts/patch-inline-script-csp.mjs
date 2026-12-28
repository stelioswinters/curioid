#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const headersPath = path.join(dist, '_headers');
const policyPath = path.join(dist, 'edge-security-policy.json');
const fixedObservedHashes = [
  'sha256-P1YPIOZAlreOytTOWOeecXF7uDjBFP6fbxuaCtsY0f8=',
];

if (!fs.existsSync(headersPath)) throw new Error('Production _headers is missing: ' + headersPath);
if (!fs.existsSync(policyPath)) throw new Error('Generated edge security policy is missing: ' + policyPath);

function walkHtml(directory, output = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walkHtml(file, output);
    else if (entry.isFile() && /\.html?$/i.test(entry.name)) output.push(file);
  }
  return output;
}
function isExecutableInlineScript(attributes) {
  if (/\bsrc\s*=/i.test(attributes)) return false;
  const type = attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim().toLowerCase() || '';
  if (!type) return true;
  return type === 'module' || /(?:java|ecma)script/i.test(type);
}
function extendScriptPolicy(policyText, hashes, label) {
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  let found = false;
  let added = 0;
  for (let index = 0; index < directives.length; index += 1) {
    const name = directives[index].split(/\s+/, 1)[0].toLowerCase();
    if (name !== 'script-src' && name !== 'script-src-elem') continue;
    found = true;
    const sources = directives[index].split(/\s+/).slice(1);
    if (sources.includes("'unsafe-inline'")) throw new Error(label + ' already contains unsafe-inline; refusing to preserve a weakened policy.');
    for (const token of hashes) {
      if (!sources.includes(token)) { sources.push(token); added += 1; }
    }
    directives[index] = [name, ...sources].join(' ');
  }
  if (!found) throw new Error(label + ' has neither script-src nor script-src-elem.');
  return { policy: directives.join('; '), added };
}
function isPatternMatch(pathname, pattern) {
  if (pattern.endsWith('/*')) return pathname.startsWith(pattern.slice(0, -1));
  return pathname === pattern;
}

const htmlFiles = walkHtml(dist);
const dynamicWorkerScriptHashes = new Map();
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!isExecutableInlineScript(match[1])) continue;
    const script = match[2];
    const isReleaseAwareWorkerBootstrap =
      script.includes("navigator.serviceWorker.register(worker.href") &&
      script.includes("document.querySelector('meta[name=\"curioid-release\"]')") &&
      script.includes("worker.searchParams.set('release', \`curioid-\${release}\`)") &&
      /new URL\('service-worker-current\.js\?release=curioid-v\d+\.\d+\.\d+'/.test(script);
    if (!isReleaseAwareWorkerBootstrap) continue;
    const hash = 'sha256-' + createHash('sha256').update(script, 'utf8').digest('base64');
    if (!dynamicWorkerScriptHashes.has(hash)) dynamicWorkerScriptHashes.set(hash, []);
    dynamicWorkerScriptHashes.get(hash).push(path.relative(dist, file));
  }
}
if (dynamicWorkerScriptHashes.size !== 1) {
  throw new Error('Expected exactly one version-stamped shared service-worker bootstrap hash, found ' + dynamicWorkerScriptHashes.size + '.');
}
const dynamicWorkerScriptHash = [...dynamicWorkerScriptHashes.keys()][0];
const dynamicWorkerPages = dynamicWorkerScriptHashes.get(dynamicWorkerScriptHash);
if (dynamicWorkerPages.length < 50) {
  throw new Error('The version-stamped shared service-worker bootstrap appeared on only ' + dynamicWorkerPages.length + ' pages; expected at least 50.');
}
// Browser-observed hashes are release evidence, not permanent required assets.
// Reuse only hashes whose exact executable inline-script bytes still exist in this
// build. When a later transform externalizes or removes an observed inline script,
// retaining its obsolete hash as a hard build requirement would block an otherwise
// correct release. This never invents or broadens an allowance.
const executableScriptHashes = new Set();
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi)) {
    if (!isExecutableInlineScript(match[1])) continue;
    executableScriptHashes.add('sha256-' + createHash('sha256').update(match[2], 'utf8').digest('base64'));
  }
}
const activeFixedObservedHashes = fixedObservedHashes.filter(hash => executableScriptHashes.has(hash));
const retiredFixedObservedHashes = fixedObservedHashes.filter(hash => !executableScriptHashes.has(hash));
const observedHashes = [...new Set([...activeFixedObservedHashes, dynamicWorkerScriptHash])];
const tokens = observedHashes.map(value => "'" + value + "'");
if (retiredFixedObservedHashes.length) {
  console.log('Retired ' + retiredFixedObservedHashes.length + ' stale browser-observed inline-script hash(es): their exact executable script bytes are no longer present in the final build.');
}
console.log('Derived exact final service-worker bootstrap CSP hash ' + dynamicWorkerScriptHash + ' across ' + dynamicWorkerPages.length + ' pages; active historical hashes=' + activeFixedObservedHashes.length + '.');
const pageHashes = new Map();
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const found = new Set();
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!isExecutableInlineScript(match[1])) continue;
    const hash = 'sha256-' + createHash('sha256').update(match[2], 'utf8').digest('base64');
    if (observedHashes.includes(hash)) found.add(hash);
  }
  if (found.size) {
    pageHashes.set(file, found);
  }
}
for (const hash of observedHashes) {
  const pages = [...pageHashes.entries()].filter(([, values]) => values.has(hash)).map(([file]) => path.relative(dist, file));
  if (!pages.length) throw new Error('Browser-observed inline script hash does not match final executable script bytes: ' + hash);
  console.log('Verified exact inline script ' + hash + ' in ' + pages.length + ' page(s): ' + pages.slice(0, 8).join(', '));
}

let totalMetaChanges = 0;
for (const [file, hashes] of pageHashes) {
  const before = fs.readFileSync(file, 'utf8');
  const html = before.replace(/<meta\b[^>]*>/gi, tag => {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) return tag;
    return tag.replace(/(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i, (whole, prefix, quote, value) => {
      if (!/(?:^|;)\s*script-src(?:-elem)?\s+/i.test(value)) return whole;
      const result = extendScriptPolicy(value, [...hashes].map(hash => "'" + hash + "'"), path.relative(dist, file) + ' meta CSP');
      totalMetaChanges += result.added;
      return prefix + quote + result.policy + quote;
    });
  });
  if (html !== before) fs.writeFileSync(file, html, 'utf8');
}

const affectedPaths = new Set();
for (const [file] of pageHashes) {
  const relative = path.relative(dist, file).split(path.sep).join('/');
  const route = relative === 'index.html' ? '/' : '/' + relative.replace(/\/index\.html$/i, '/').replace(/\.html$/i, '/');
  affectedPaths.add(route);
  affectedPaths.add('/curioid' + route);
}

// Update only the global response policy and more-specific policies that actually match
// a page containing one of the browser-observed inline scripts.
const headerPath = headersPath;
const headerLines = fs.readFileSync(headerPath, 'utf8').split(/\r?\n/);
let currentPattern = null;
let headerAdditions = 0;
let rootPolicyUpdated = false;
const updatedHeaderLines = headerLines.map(line => {
  if (!line.trim() || line.trimStart().startsWith('#')) return line;
  if (!/^\s/.test(line)) { currentPattern = line.trim(); return line; }
  const match = line.match(/^(\s*)([^:]+):(\s*)(.*)$/);
  if (!match || match[2].trim().toLowerCase() !== 'content-security-policy') return line;
  const relevant = currentPattern === '/*' || [...affectedPaths].some(route => isPatternMatch(route, currentPattern));
  if (!relevant) return line;
  const result = extendScriptPolicy(match[4], tokens, '_headers ' + currentPattern);
  if (currentPattern === '/*') rootPolicyUpdated = true;
  headerAdditions += result.added;
  return match[1] + match[2] + ':' + match[3] + result.policy;
});
if (!rootPolicyUpdated) throw new Error('Global /* _headers CSP was not updated with the exact script hashes.');
fs.writeFileSync(headerPath, updatedHeaderLines.join('\n'), 'utf8');

const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
if (policy?.version !== 1 || !Array.isArray(policy.rules)) throw new Error('Unsupported edge-security-policy.json schema.');
let edgeAdditions = 0;
let edgeGlobalUpdated = false;
for (const rule of policy.rules) {
  if (typeof rule.headers?.['Content-Security-Policy'] !== 'string') continue;
  const relevant = rule.pattern === '/*' || [...affectedPaths].some(route => isPatternMatch(route, rule.pattern));
  if (!relevant) continue;
  const result = extendScriptPolicy(rule.headers['Content-Security-Policy'], tokens, 'edge policy ' + rule.pattern);
  rule.headers['Content-Security-Policy'] = result.policy;
  edgeAdditions += result.added;
  if (rule.pattern === '/*') edgeGlobalUpdated = true;
}
if (!edgeGlobalUpdated) throw new Error('Global /* edge CSP was not updated with the exact script hashes.');
for (const token of tokens) {
  if (!policy.rules.find(rule => rule.pattern === '/*')?.headers?.['Content-Security-Policy']?.includes(token)) {
    throw new Error('Global edge CSP is missing browser-observed hash ' + token);
  }
}
for (const rule of policy.rules) {
  const csp = rule.headers?.['Content-Security-Policy'];
  if (typeof csp === 'string' && /script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp)) {
    throw new Error('Script CSP must remain free of unsafe-inline: ' + rule.pattern);
  }
}
policy.source = String(policy.source || '_headers') + ' plus exact browser-observed inline script hashes';
policy.fingerprint = createHash('sha256')
  .update(JSON.stringify({ version: policy.version, source: policy.source, rules: policy.rules }))
  .digest('hex');
fs.writeFileSync(policyPath, JSON.stringify(policy) + '\n', 'utf8');

console.log('Exact inline-script CSP repaired: ' + observedHashes.length + ' browser-observed SHA-256 hashes; page meta additions=' +
  totalMetaChanges + '; _headers additions=' + headerAdditions + '; edge policy additions=' + edgeAdditions +
  '. No unsafe-inline or unsafe-eval was added.');
