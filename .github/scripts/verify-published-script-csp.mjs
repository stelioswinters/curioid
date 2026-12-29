#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const commit = process.env.CF_PAGES_COMMIT_SHA || '';
if (!/^[a-f0-9]{40,64}$/i.test(commit)) {
  throw new Error('CF_PAGES_COMMIT_SHA is required to verify the immutable edge policy.');
}
const policyPath = path.join(dist, 'edge-security-policy.json');
const markerPath = path.join(dist, 'curioid-release.json');
const manifestPath = path.resolve(dist, '..', '.curioid-primary-worker-bootstrap-hash.json');
const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const hashPattern = /^sha256-[A-Za-z0-9+/]{43}=$/;
if (policy.version !== 1 || !Array.isArray(policy.rules) ||
    !hashPattern.test(manifest.hash || '') || manifest.sourcePages < 50) {
  throw new Error('The published edge policy or primary worker CSP hash manifest is invalid.');
}
if (marker.commit !== commit || marker.edgePolicyFingerprint !== policy.fingerprint ||
    !/^[a-f0-9]{64}$/.test(marker.edgePolicyFingerprint || '')) throw new Error('The release marker does not bind this commit to the final edge-policy fingerprint.');
const immutablePath = path.join(dist, 'edge-security-policy-' + commit.toLowerCase() + '-' + policy.fingerprint + '.json');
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

// Verify every executable inline script against the actual edge-policy CSP and
// every enforced HTML meta CSP. This catches stale hashes even when the shared
// worker bootstrap hash happens to be present.
const headersPath = path.join(dist, '_headers');
const headerLines = fs.readFileSync(headersPath, 'utf8').split(/\r?\n/);
let activeHeaderPattern = '';
let headerGlobalCsp = '';
for (const line of headerLines) {
  if (!line.trim() || line.trimStart().startsWith('#')) continue;
  if (!/^\s/.test(line)) {
    activeHeaderPattern = line.trim();
    continue;
  }
  if (activeHeaderPattern !== '/*') continue;
  const header = line.match(/^\s*Content-Security-Policy\s*:\s*(.*)$/i);
  if (header) headerGlobalCsp = header[1].trim();
}
const globalRule = policy.rules.find(rule => rule.pattern === '/*');
const edgeGlobalCsp = globalRule?.headers?.['Content-Security-Policy'] || '';
function directiveSources(policyText, directiveName) {
  const match = policyText.split(';').map(value => value.trim()).find(value =>
    value.split(/\s+/, 1)[0].toLowerCase() === directiveName,
  );
  return match ? match.split(/\s+/).slice(1) : [];
}
const headerScriptSources = directiveSources(headerGlobalCsp, 'script-src');
const edgeScriptSources = directiveSources(edgeGlobalCsp, 'script-src');
const staleGlobalScriptSources = headerScriptSources.filter(source => !edgeScriptSources.includes(source));
if (!headerGlobalCsp || staleGlobalScriptSources.length) {
  throw new Error('Global edge policy is stale versus final _headers script-src. Missing edge sources: ' +
    (staleGlobalScriptSources.join(', ') || 'global CSP missing') + '.');
}
function inlineAllowed(policyText, hash) {
  const scriptElement = directiveSources(policyText, 'script-src-elem');
  const script = scriptElement.length ? scriptElement : directiveSources(policyText, 'script-src');
  const sources = script.length ? script : directiveSources(policyText, 'default-src');
  return sources.includes("'" + hash + "'");
}
function isExecutableInlineScript(attributes) {
  if (/\bsrc\s*=/i.test(attributes)) return false;
  const type = attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim().toLowerCase() || '';
  if (!type || type === 'module') return true;
  return /^(?:text|application)\/(?:x-)?(?:java|ecma)script(?:\s*;|$)/i.test(type);
}
function decodeAttribute(value) {
  return String(value)
    .replace(/&(?:#0*39|#x0*27|apos);/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}
const inlineScriptFailures = [];
let inlineScriptsChecked = 0;
let metaPoliciesChecked = 0;
for (const page of pages) {
  const html = fs.readFileSync(path.join(dist, page), 'utf8');
  const route = routePath(page);
  const primaryPath = route === '/' ? '/curioid/' : '/curioid' + route;
  const edgeCsp = effectiveCsp(primaryPath);
  const metaPolicies = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(match => match[0])
    .filter(tag => /\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag))
    .map(tag => decodeAttribute(tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i)?.[2] || ''))
    .filter(Boolean);
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attributes = match[1] || '';
    const body = match[2] || '';
    if (!isExecutableInlineScript(attributes) || !body.trim()) continue;
    const hash = 'sha256-' + createHash('sha256').update(body, 'utf8').digest('base64');
    inlineScriptsChecked += 1;
    if (!inlineAllowed(edgeCsp, hash)) {
      inlineScriptFailures.push(primaryPath + ' is missing edge-policy hash ' + hash);
    }
    for (let index = 0; index < metaPolicies.length; index += 1) {
      metaPoliciesChecked += 1;
      if (!inlineAllowed(metaPolicies[index], hash)) {
        inlineScriptFailures.push(primaryPath + ' meta CSP ' + (index + 1) + ' is missing hash ' + hash);
      }
    }
  }
}
if (inlineScriptFailures.length) {
  throw new Error('Final inline-script CSP verification failed for ' + inlineScriptFailures.length +
    ' route/script pair(s): ' + inlineScriptFailures.slice(0, 30).join('; '));
}

console.log('Verified nested custom-domain worker hash on ' + checked.size +
  ' routes; final _headers and edge-policy script-src sources match; ' + inlineScriptsChecked +
  ' executable inline scripts passed edge CSP and ' + metaPoliciesChecked + ' enforced meta-CSP checks. Stable and immutable policies match.');
