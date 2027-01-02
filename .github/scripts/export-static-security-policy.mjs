#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const headersPath = path.join(dist, '_headers');
if (!fs.existsSync(headersPath)) throw new Error('Production _headers file is missing: ' + headersPath);

const rules = [];
let active = null;
for (const rawLine of fs.readFileSync(headersPath, 'utf8').split(/\r?\n/)) {
  if (!rawLine.trim() || rawLine.trimStart().startsWith('#')) continue;
  if (!/^\s/.test(rawLine)) {
    active = { pattern: rawLine.trim(), headers: {}, removals: [] };
    rules.push(active);
    continue;
  }
  if (!active) continue;
  const line = rawLine.trim();
  if (line.startsWith('!')) {
    active.removals.push(line.slice(1).trim());
    continue;
  }
  const colon = line.indexOf(':');
  if (colon < 1) throw new Error('Invalid _headers directive: ' + line);
  const name = line.slice(0, colon).trim();
  const value = line.slice(colon + 1).trim();
  if (!name || !value) throw new Error('Empty _headers directive: ' + line);
  active.headers[name] = value;
}

const root = rules.find(rule => rule.pattern === '/*');
if (!root) throw new Error('Global /* security header rule is missing.');
const required = [
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Content-Security-Policy',
];
const missing = required.filter(name => !root.headers[name]);
if (missing.length) throw new Error('Global security policy is missing: ' + missing.join(', '));
const csp = root.headers['Content-Security-Policy'];
for (const directive of ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'"]) {
  if (!csp.includes(directive)) throw new Error('Global CSP is missing required directive: ' + directive);
}
if (!/^max-age=31536000(?:;|$)/i.test(root.headers['Strict-Transport-Security'])) {
  throw new Error('HSTS must enforce at least one year.');
}

const policy = {
  version: 1,
  source: '_headers',
  fingerprint: createHash('sha256').update(fs.readFileSync(headersPath)).digest('hex'),
  rules,
};
const serializedPolicy = JSON.stringify(policy) + '\n';
const output = path.join(dist, 'static-security-policy.json');
fs.writeFileSync(output, serializedPolicy);

// The GitHub static finalizer reads the policy from an immutable path that
// contains the exact GitHub source commit. This avoids dependence on CDN query
// string cache-key settings when a new release changes its CSP hashes.
const releaseCommit = process.env.CURIOID_SOURCE_SHA || process.env.GITHUB_SHA || '';
let versionedOutput = null;
if (/^[a-f0-9]{40,64}$/i.test(releaseCommit)) {
  versionedOutput = path.join(dist, 'static-security-policy-' + releaseCommit.toLowerCase() + '.json');
  fs.writeFileSync(versionedOutput, serializedPolicy);
}
console.log('Exported static security policy: ' + rules.length + ' path rules, ' + required.length + ' mandatory security headers, fingerprint ' + policy.fingerprint + '.');
if (versionedOutput) console.log('Exported immutable release policy: ' + path.basename(versionedOutput) + '.');
