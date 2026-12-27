#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const policyPath = path.join(dist, 'edge-security-policy.json');
const hashes = [
  'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ=',
  'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo=',
  'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc=',
].map(value => "'" + value + "'");

function addExactHashes(policy, preferredDirective, allowFallback = false) {
  const preferred = new RegExp('(^|;)\\s*' + preferredDirective + '\\s+([^;]*)', 'i');
  let directive = preferredDirective;
  let match = policy.match(preferred);
  if (!match && allowFallback && preferredDirective === 'style-src-elem') {
    match = policy.match(/(^|;)\\s*style-src\\s+([^;]*)/i);
    if (match) directive = 'style-src';
  }
  if (!match) throw new Error('The active CSP is missing ' + preferredDirective + '.');
  const sources = match[2].trim().split(/\\s+/).filter(Boolean)
    .filter(source => source !== "'unsafe-inline'");
  let added = 0;
  for (const hash of hashes) {
    if (!sources.includes(hash)) {
      sources.push(hash);
      added += 1;
    }
  }
  return {
    policy: policy.replace(match[0], match[1] + directive + ' ' + sources.join(' ')),
    added,
  };
}

if (!fs.existsSync(policyPath)) throw new Error('Generated edge security policy is missing: ' + policyPath);
const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
if (policy?.version !== 1 || !Array.isArray(policy.rules)) {
  throw new Error('Generated edge security policy has an unsupported schema.');
}
const globalRule = policy.rules.find(rule => rule.pattern === '/*');
if (!globalRule || !globalRule.headers) throw new Error('Generated edge policy has no global /* header rule.');
const requiredHeaders = [
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Content-Security-Policy',
];
for (const name of requiredHeaders) {
  if (!globalRule.headers[name]) throw new Error('Global edge policy is missing ' + name + '.');
}
let globalCsp = globalRule.headers['Content-Security-Policy'];
const updatedGlobal = addExactHashes(globalCsp, 'style-src-elem');
globalCsp = updatedGlobal.policy;
for (const directive of ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'"]) {
  if (!globalCsp.includes(directive)) throw new Error('Global edge CSP is missing required directive: ' + directive);
}
if (/style-src-elem[^;]*'unsafe-inline'/i.test(globalCsp)) {
  throw new Error('Global edge CSP style-src-elem must not use unsafe-inline.');
}
for (const hash of hashes) {
  if (!globalCsp.includes(hash)) throw new Error('Global edge CSP is missing an approved Stillwater style hash: ' + hash);
}
globalRule.headers['Content-Security-Policy'] = globalCsp;

const htmlTargets = [
  path.join(dist, 'games/stillwater.html'),
  path.join(dist, 'apps/stillwater/index.html'),
].filter(file => fs.existsSync(file));
if (!htmlTargets.length) throw new Error('No built Stillwater HTML route was found.');
let metaMatches = 0;
let metaAdditions = 0;
for (const file of htmlTargets) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<meta\\b[^>]*>/gi, tag => {
    if (!/\\bhttp-equiv\\s*=\\s*(["'])content-security-policy\\1/i.test(tag)) return tag;
    let foundContent = false;
    const updatedTag = tag.replace(/(\\bcontent\\s*=\\s*)(["'])([\\s\\S]*?)\\2/i, (whole, prefix, quote, value) => {
      foundContent = true;
      if (!/style-src(?:-elem)?\\s+/i.test(value)) return whole;
      const updated = addExactHashes(value, 'style-src-elem', true);
      metaMatches += 1;
      metaAdditions += updated.added;
      return prefix + quote + updated.policy + quote;
    });
    if (!foundContent) throw new Error('Stillwater CSP meta tag has no content attribute: ' + file);
    return updatedTag;
  });
  fs.writeFileSync(file, html, 'utf8');
}
if (metaMatches < 1) throw new Error('No enforced Stillwater CSP meta policy was updated.');
for (const file of htmlTargets) {
  const html = fs.readFileSync(file, 'utf8');
  for (const hash of hashes) {
    if (!html.includes(hash)) throw new Error('Stillwater meta CSP is missing an approved hash in ' + file + ': ' + hash);
  }
  for (const tag of html.match(/<meta\\b[^>]*>/gi) || []) {
    if (!/\\bhttp-equiv\\s*=\\s*(["'])content-security-policy\\1/i.test(tag)) continue;
    const content = tag.match(/\\bcontent\\s*=\\s*(["'])([\\s\\S]*?)\\1/i);
    const style = content?.[2].match(/(?:^|;)\\s*style-src(?:-elem)?\\s+([^;]*)/i);
    if (!style || style[1].includes("'unsafe-inline'")) {
      throw new Error('Stillwater meta CSP has no valid restrictive style directive in ' + file);
    }
    for (const hash of hashes) {
      if (!style[1].includes(hash)) throw new Error('Stillwater meta style directive is missing an approved hash in ' + file + ': ' + hash);
    }
  }
}

policy.source = '_headers plus exact Stillwater style hash allowlist';
policy.fingerprint = createHash('sha256')
  .update(JSON.stringify({ version: policy.version, source: policy.source, rules: policy.rules }))
  .digest('hex');
fs.writeFileSync(policyPath, JSON.stringify(policy) + '\\n', 'utf8');
console.log(
  'Worker-backed Stillwater CSP verified: ' + updatedGlobal.added +
  ' global style hash additions; ' + metaAdditions +
  ' meta additions across ' + htmlTargets.length +
  ' route file(s). No unsafe-inline was added and the Pages _headers file was not expanded.'
);
