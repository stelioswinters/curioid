#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const commit = process.env.CF_PAGES_COMMIT_SHA || '';
if (!/^[a-f0-9]{40,64}$/i.test(commit)) {
  throw new Error('CF_PAGES_COMMIT_SHA is required to verify the immutable edge policy.');
}
const policyPath = path.join(dist, 'edge-security-policy.json');
const immutablePath = path.join(dist, 'edge-security-policy-' + commit.toLowerCase() + '.json');
const manifestPath = path.resolve(dist, '..', '.curioid-primary-worker-bootstrap-hash.json');
const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const hashPattern = /^sha256-[A-Za-z0-9+/]{43}=$/;
if (policy.version !== 1 || !Array.isArray(policy.rules) ||
    !hashPattern.test(manifest.hash || '') || manifest.sourcePages < 50) {
  throw new Error('The published edge policy or primary worker CSP hash manifest is invalid.');
}
const immutable = JSON.parse(fs.readFileSync(immutablePath, 'utf8'));
if (immutable.fingerprint !== policy.fingerprint ||
    JSON.stringify(immutable.rules) !== JSON.stringify(policy.rules)) {
  throw new Error('The immutable edge policy does not match the stable policy.');
}
function walk(directory, relative = '', out = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    const rel = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) walk(absolute, rel, out);
    else if (entry.isFile() && /\.html?$/i.test(entry.name)) out.push(rel);
  }
  return out;
}
function routePath(relative) {
  const clean = relative.split(path.sep).join('/');
  if (clean === 'index.html') return '/';
  if (clean.endsWith('/index.html')) return '/' + clean.slice(0, -'index.html'.length);
  return '/' + clean;
}
function matches(pathname, pattern) {
  return pattern.endsWith('/*')
    ? pathname.startsWith(pattern.slice(0, -1))
    : pathname === pattern;
}
function effectiveCsp(originalPath) {
  const normalizedPath = originalPath.startsWith('/curioid/')
    ? originalPath.slice('/curioid'.length)
    : originalPath;
  let effective = '';
  for (const rule of policy.rules) {
    if (!matches(normalizedPath, rule.pattern) && !matches(originalPath, rule.pattern)) continue;
    const csp = rule.headers?.['Content-Security-Policy'];
    if (typeof csp === 'string') effective = csp;
  }
  if (!effective) {
    for (const rule of policy.rules) {
      if (rule.pattern === '/*' && typeof rule.headers?.['Content-Security-Policy'] === 'string') {
        effective = rule.headers['Content-Security-Policy'];
      }
    }
  }
  return effective;
}
const token = "'" + manifest.hash + "'";
const pages = walk(dist);
const checked = new Set();
const missing = [];
for (const page of pages) {
  const rootPath = routePath(page);
  const primaryPath = rootPath === '/' ? '/curioid/' : '/curioid' + rootPath;
  if (checked.has(primaryPath)) continue;
  checked.add(primaryPath);
  const csp = effectiveCsp(primaryPath);
  if (!csp || !csp.includes(token)) missing.push(primaryPath);
  if (csp && /script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp)) {
    throw new Error('Primary custom-domain route weakens CSP with unsafe-inline: ' + primaryPath);
  }
}
if (missing.length) {
  throw new Error('Nested custom-domain service-worker hash is missing from effective edge-policy CSP route(s): ' + missing.join(', '));
}
console.log('Verified nested custom-domain worker hash on ' + checked.size +
  ' effective edge-policy routes; stable and immutable policies match.');
