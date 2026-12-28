#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const headersPath = path.join(dist, '_headers');
const policyPath = path.join(dist, 'edge-security-policy.json');
const knownSharedHash = 'sha256-xut0U6zrncHcJ+PeS3t6G7n4yLzaTY4oCkckmX9l0ms=';
const knownHypnograftHash = 'sha256-P1YPIOZAlreOytTOWOeecXF7uDjBFP6fbxuaCtsY0f8=';
const minimumSharedPages = 50;
const hypnograftPage = 'apps/hypnograft/index.html';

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
const scriptRecords = new Map();
for (const file of htmlFiles) {
  const relative = path.relative(dist, file).split(path.sep).join('/');
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!isExecutableInlineScript(match[1]) || !match[2].trim()) continue;
    const hash = 'sha256-' + createHash('sha256').update(match[2], 'utf8').digest('base64');
    let record = scriptRecords.get(hash);
    if (!record) {
      record = { hash, pages: new Set(), sourceLength: match[2].length };
      scriptRecords.set(hash, record);
    }
    record.pages.add(relative);
  }
}

const knownShared = scriptRecords.get(knownSharedHash);
let sharedRecord = knownShared && knownShared.pages.size >= minimumSharedPages ? knownShared : null;
if (!sharedRecord) {
  const sharedCandidates = [...scriptRecords.values()].filter(record =>
    record.hash !== knownHypnograftHash &&
    record.pages.size >= minimumSharedPages &&
    [...record.pages].filter(page => page.startsWith('apps/')).length >= minimumSharedPages
  );
  if (sharedCandidates.length !== 1) {
    const summary = sharedCandidates.map(record =>
      record.hash + ' (' + record.pages.size + ' pages, ' + record.sourceLength + ' chars)'
    ).join('; ') || 'none';
    throw new Error('Could not identify one exact shared app inline script after release transformation. ' +
      'Expected at least ' + minimumSharedPages + ' identical app pages; candidates: ' + summary);
  }
  sharedRecord = sharedCandidates[0];
}

const knownHypnograft = scriptRecords.get(knownHypnograftHash);
let hypnograftRecord = knownHypnograft &&
  knownHypnograft.pages.size === 1 &&
  knownHypnograft.pages.has(hypnograftPage) ? knownHypnograft : null;
if (!hypnograftRecord) {
  const hypnograftCandidates = [...scriptRecords.values()].filter(record =>
    record.pages.size === 1 && record.pages.has(hypnograftPage)
  );
  if (hypnograftCandidates.length !== 1) {
    const summary = hypnograftCandidates.map(record =>
      record.hash + ' (' + record.sourceLength + ' chars)'
    ).join('; ') || 'none';
    throw new Error('Could not identify the single Hypnograft inline runtime script. Candidates: ' + summary);
  }
  hypnograftRecord = hypnograftCandidates[0];
}
if (sharedRecord.hash === hypnograftRecord.hash) {
  throw new Error('The shared app script and Hypnograft runtime unexpectedly resolved to the same hash.');
}

const observedHashes = [sharedRecord.hash, hypnograftRecord.hash];
const tokens = observedHashes.map(value => "'" + value + "'");
const pageHashes = new Map();
for (const record of [sharedRecord, hypnograftRecord]) {
  for (const relative of record.pages) {
    const file = path.join(dist, relative);
    let hashes = pageHashes.get(file);
    if (!hashes) { hashes = new Set(); pageHashes.set(file, hashes); }
    hashes.add(record.hash);
  }
}
for (const record of [sharedRecord, hypnograftRecord]) {
  console.log('Verified exact inline script ' + record.hash + ' in ' + record.pages.size +
    ' page(s); source length=' + record.sourceLength + '; sample=' +
    [...record.pages].slice(0, 5).join(', '));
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
// a page containing one of the verified inline scripts.
const headerLines = fs.readFileSync(headersPath, 'utf8').split(/\r?\n/);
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
fs.writeFileSync(headersPath, updatedHeaderLines.join('\n'), 'utf8');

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
    throw new Error('Global edge CSP is missing exact inline script hash ' + token);
  }
}
for (const rule of policy.rules) {
  const csp = rule.headers?.['Content-Security-Policy'];
  if (typeof csp === 'string' && /script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp)) {
    throw new Error('Script CSP must remain free of unsafe-inline: ' + rule.pattern);
  }
}
policy.source = String(policy.source || '_headers') + ' plus exact verified inline script hashes';
policy.fingerprint = createHash('sha256')
  .update(JSON.stringify({ version: policy.version, source: policy.source, rules: policy.rules }))
  .digest('hex');
fs.writeFileSync(policyPath, JSON.stringify(policy) + '\n', 'utf8');

console.log('Exact inline-script CSP repaired: 2 tightly scoped SHA-256 hashes; page meta additions=' +
  totalMetaChanges + '; _headers additions=' + headerAdditions + '; edge policy additions=' + edgeAdditions +
  '. No unsafe-inline or unsafe-eval was added.');
