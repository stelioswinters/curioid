#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const policyPath = path.join(dist, 'edge-security-policy.json');
const immutablePath = path.join(dist, 'edge-security-policy-' + (process.env.CF_PAGES_COMMIT_SHA || '') + '.json');
const manifestPath = path.resolve(dist, '..', '.curioid-primary-worker-bootstrap-hash.json');
const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const token = "'" + manifest.hash + "'";
if (policy.version !== 1 || !Array.isArray(policy.rules) || !/^sha256-[A-Za-z0-9+/]{43}=$/.test(manifest.hash || '')) {
  throw new Error('The published edge policy or primary worker CSP hash manifest is invalid.');
}
const immutable = JSON.parse(fs.readFileSync(immutablePath, 'utf8'));
if (immutable.fingerprint !== policy.fingerprint || JSON.stringify(immutable.rules) !== JSON.stringify(policy.rules)) {
  throw new Error('The immutable edge policy does not match the stable policy.');
}
function walk(directory, relative = '', out = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    const rel = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) walk(absolute, rel, out);
    else if (entry.isFile() && /\\.html?$/i.test(entry.name)) out.push(rel);
  }
  return out;
}
function routePatterns(relative) {
  const clean = relative.split(path.sep).join('/');
  let route;
  if (clean === 'index.html') route = '/';
  else if (clean.endsWith('/index.html')) route = '/' + clean.slice(0, -'index.html'.length) + '*';
  else route = '/' + clean;
  return route === '/' ? ['/', '/curioid/'] : [route, '/curioid' + route];
}
function matchingRule(pattern) {
  const matches = policy.rules.filter(rule => rule.pattern === pattern);
  return matches[matches.length - 1];
}
const pages = walk(dist);
const checked = new Set();
const missing = [];
for (const page of pages) {
  for (const pattern of routePatterns(page)) {
    if (checked.has(pattern)) continue;
    checked.add(pattern);
    const rule = matchingRule(pattern);
    const csp = rule?.headers?.['Content-Security-Policy'];
    if (typeof csp !== 'string' || !csp.includes(token)) missing.push(pattern);
  }
}
const global = matchingRule('/*')?.headers?.['Content-Security-Policy'] || '';
if (!global.includes(token)) missing.push('/*');
if (missing.length) {
  throw new Error('Nested custom-domain service-worker hash is missing from final edge-policy CSP route(s): ' + [...new Set(missing)].join(', '));
}
console.log('Verified nested custom-domain worker hash across ' + checked.size + ' final edge-policy routes; stable and immutable policies match.');
