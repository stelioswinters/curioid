#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const policyPath = path.join(dist, 'static-security-policy.json');
const headersPath = path.join(dist, '_headers');
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const appAllowlistPath = path.join(scriptDirectory, 'live-app-style-csp-allowlist.json');
const stillwaterHashes = [
  'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ=',
  'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo=',
  'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc=',
].map(value => "'" + value + "'");

function extendDirective(policyText, directiveName, hashes, options = {}) {
  const allowFallback = options.allowFallback === true;
  const requireUnsafeHashes = options.requireUnsafeHashes === true;
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  let selectedIndex = directives.findIndex(value => value.split(/\s+/, 1)[0].toLowerCase() === directiveName);
  let selectedName = directiveName;
  if (selectedIndex < 0 && allowFallback && directiveName === 'style-src-elem') {
    selectedIndex = directives.findIndex(value => value.split(/\s+/, 1)[0].toLowerCase() === 'style-src');
    if (selectedIndex >= 0) selectedName = 'style-src';
  }
  if (selectedIndex < 0) {
    throw new Error('The active CSP is missing ' + directiveName + '.');
  }
  const sources = directives[selectedIndex].split(/\s+/).slice(1)
    .filter(source => source !== "'unsafe-inline'");
  if (requireUnsafeHashes && !sources.includes("'unsafe-hashes'")) {
    sources.unshift("'unsafe-hashes'");
  }
  let added = 0;
  for (const hash of hashes || []) {
    const normalized = String(hash).trim().replace(/^['"]|['"]$/g, '');
    const base64Hash = normalized.startsWith('sha256-') ? normalized.slice(7) : normalized;
    if (!/^[A-Za-z0-9+/]{43}=$/.test(base64Hash)) {
      throw new Error('Malformed CSP SHA-256 hash: ' + hash);
    }
    const token = "'sha256-" + base64Hash + "'";
    if (!sources.includes(token)) {
      sources.push(token);
      added += 1;
    }
  }
  directives[selectedIndex] = [selectedName, ...sources].join(' ');
  return { policy: directives.join('; '), added, directive: selectedName };
}

function matchesPattern(pathname, pattern) {
  if (pattern.endsWith('/*')) return pathname.startsWith(pattern.slice(0, -1));
  return pathname === pattern;
}

function representativePath(pattern) {
  return pattern.endsWith('/*') ? pattern.slice(0, -1) + '__csp-verification__' : pattern;
}

if (!fs.existsSync(policyPath)) throw new Error('Generated static security policy is missing: ' + policyPath);
if (!fs.existsSync(appAllowlistPath)) throw new Error('App style CSP allowlist is missing: ' + appAllowlistPath);

const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
if (policy?.version !== 1 || !Array.isArray(policy.rules) || !policy.rules.length) {
  throw new Error('Generated static security policy has an unsupported schema.');
}
const appAllowlist = JSON.parse(fs.readFileSync(appAllowlistPath, 'utf8'));
if (appAllowlist?.schemaVersion !== 1 || !Array.isArray(appAllowlist.rules) || appAllowlist.rules.length < 25) {
  throw new Error('App style CSP allowlist has an unsupported schema or is missing its original route set.');
}

function routeMatches(route, pattern) {
  if (pattern.endsWith('/*')) return route.startsWith(pattern.slice(0, -1));
  return route === pattern;
}

function routePatternForHtml(relativePath) {
  const relative = relativePath.split(path.sep).join('/');
  if (relative === 'index.html') return '/';
  if (relative.endsWith('/index.html')) return '/' + relative.slice(0, -'index.html'.length) + '*';
  return '/' + relative;
}

// The homepage/QOL passes add route-specific inline style blocks after the
// original hand-maintained allowlist was created. Derive their exact SHA-256
// hashes from the final HTML so those blocks work under strict CSP without
// adding unsafe-inline or sharing hashes across unrelated routes.
const derivedRoutes = new Set();
const derivedHashes = new Set();
function scanHtmlFiles(directory, relativeDirectory = '') {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    const relative = path.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) {
      scanHtmlFiles(absolute, relative);
      continue;
    }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.html')) continue;
    const html = fs.readFileSync(absolute, 'utf8');
    const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)]
      .map(match => match[1])
      .filter(content => content.trim());
    if (!styles.length) continue;
    const route = routePatternForHtml(relative);
    let rule = appAllowlist.rules.find(item => routeMatches(route, item.path));
    if (!rule) {
      rule = { path: route, styleElementHashes: [], styleAttributeHashes: [] };
      appAllowlist.rules.push(rule);
    }
    const hashes = new Set(rule.styleElementHashes || []);
    for (const content of styles) {
      const hash = createHash('sha256').update(content, 'utf8').digest('base64');
      if (!/^[A-Za-z0-9+/]{43}=$/.test(hash)) throw new Error('Could not derive a valid style CSP hash for ' + relative);
      if (!hashes.has(hash)) derivedHashes.add(hash);
      hashes.add(hash);
    }
    rule.styleElementHashes = [...hashes].sort();
    rule.styleAttributeHashes = [...new Set(rule.styleAttributeHashes || [])].sort();
    derivedRoutes.add(rule.path);
  }
}
scanHtmlFiles(dist);
appAllowlist.rules.sort((a, b) => a.path.localeCompare(b.path));
fs.writeFileSync(appAllowlistPath, JSON.stringify(appAllowlist, null, 2) + '\n', 'utf8');
if (!derivedRoutes.size) throw new Error('No final inline style blocks were found while deriving route-specific CSP hashes.');
console.log('Derived exact inline-style CSP hashes for ' + derivedRoutes.size + ' route rule(s): ' + derivedHashes.size + ' new hash(es).');

const requiredHeaders = [
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Content-Security-Policy',
];
const globalRule = policy.rules.find(rule => rule.pattern === '/*');
if (!globalRule || !globalRule.headers) throw new Error('Generated static policy has no global /* header rule.');
for (const name of requiredHeaders) {
  if (!globalRule.headers[name]) throw new Error('Global static policy is missing ' + name + '.');
}

let globalCsp = globalRule.headers['Content-Security-Policy'];
const updatedGlobal = extendDirective(globalCsp, 'style-src-elem', stillwaterHashes);
globalCsp = updatedGlobal.policy;
for (const directive of ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'"]) {
  if (!globalCsp.includes(directive)) throw new Error('Global static CSP is missing required directive: ' + directive);
}
if (/style-src-elem[^;]*'unsafe-inline'/i.test(globalCsp)) {
  throw new Error('Global static CSP style-src-elem must not use unsafe-inline.');
}
for (const hash of stillwaterHashes) {
  if (!globalCsp.includes(hash)) throw new Error('Global static CSP is missing an approved Stillwater style hash: ' + hash);
}
globalRule.headers['Content-Security-Policy'] = globalCsp;

// Preserve exact Stillwater style hashes in the static hosting source.
// The static-policy export already ran earlier in this build, so the final global
// CSP is synchronized back into the static policy below before route hashing.
if (!fs.existsSync(headersPath)) throw new Error('Production _headers is missing: ' + headersPath);
const headerLines = fs.readFileSync(headersPath, 'utf8').split(/\r?\n/);
let activeHeaderPattern = null;
let rootStyleHeaderUpdated = false;
let rootStyleHeaderAdditions = 0;
for (let index = 0; index < headerLines.length; index += 1) {
  const rawLine = headerLines[index];
  if (!rawLine.trim() || rawLine.trimStart().startsWith('#')) continue;
  if (!/^\s/.test(rawLine)) {
    activeHeaderPattern = rawLine.trim();
    continue;
  }
  const match = rawLine.match(/^(\s*)([^:]+):(\s*)(.*)$/);
  if (!match || activeHeaderPattern !== '/*' || match[2].trim().toLowerCase() !== 'content-security-policy') continue;
  const updated = extendDirective(match[4], 'style-src-elem', stillwaterHashes);
  headerLines[index] = match[1] + match[2] + ':' + match[3] + updated.policy;
  rootStyleHeaderUpdated = true;
  rootStyleHeaderAdditions += updated.added;
}
if (!rootStyleHeaderUpdated) throw new Error('Global /* _headers CSP has no Content-Security-Policy directive.');
fs.writeFileSync(headersPath, headerLines.join('\n'), 'utf8');

// The static policy was exported before this route-specific style pass. Re-read
// the final global CSP from _headers so the static policy cannot discard exact
// inline-script hashes added by patch-inline-script-csp.mjs.
const finalRootHeaderCsp = (() => {
  let activePattern = '';
  for (const rawLine of headerLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const beginsHeaderSection = rawLine.length === rawLine.trimStart().length;
    if (beginsHeaderSection) {
      activePattern = trimmed;
      continue;
    }
    if (activePattern !== '/*') continue;
    const separator = rawLine.indexOf(':');
    if (separator < 0) continue;
    const headerName = rawLine.slice(0, separator).trim().toLowerCase();
    if (headerName === 'content-security-policy') {
      return rawLine.slice(separator + 1).trim();
    }
  }
  return '';
})();
if (!finalRootHeaderCsp) throw new Error('Final global _headers CSP could not be re-read after Stillwater policy sealing.');
const finalScriptDirective = finalRootHeaderCsp
  .split(';')
  .map(value => value.trim())
  .find(value => value.split(' ', 1)[0].toLowerCase() === 'script-src');
if (!finalScriptDirective) throw new Error('Final global _headers CSP has no script-src directive.');
if (finalScriptDirective.includes("'unsafe-inline'") || finalScriptDirective.includes("'unsafe-eval'")) {
  throw new Error('Final global _headers CSP must remain free of unsafe-inline and unsafe-eval.');
}
const finalScriptSourceTokens = finalScriptDirective.split(' ').filter(Boolean).slice(1);
if (!finalScriptSourceTokens.length) throw new Error('Final global _headers script-src directive is empty.');
globalCsp = finalRootHeaderCsp;
globalRule.headers['Content-Security-Policy'] = finalRootHeaderCsp;
console.log('Synchronized static-policy global CSP with the final _headers script-src (' +
  finalScriptSourceTokens.filter(token => token.startsWith("'sha256-")).length + ' exact script hashes).');
console.log('Added ' + rootStyleHeaderAdditions + ' exact Stillwater style hash(es) to the global _headers CSP.');

const htmlTargets = [
  path.join(dist, 'games/stillwater.html'),
  path.join(dist, 'apps/stillwater/index.html'),
].filter(file => fs.existsSync(file));
if (!htmlTargets.length) throw new Error('No built Stillwater HTML route was found.');
let metaMatches = 0;
let metaAdditions = 0;
for (const file of htmlTargets) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<meta\b[^>]*>/gi, tag => {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) return tag;
    let foundContent = false;
    const updatedTag = tag.replace(/(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i, (whole, prefix, quote, value) => {
      foundContent = true;
      if (!/style-src(?:-elem)?\s+/i.test(value)) return whole;
      const updated = extendDirective(value, 'style-src-elem', stillwaterHashes, { allowFallback: true });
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
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) continue;
    const content = tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
    const styleElement = content?.[2].match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
    const style = styleElement || content?.[2].match(/(?:^|;)\s*style-src\s+([^;]*)/i);
    if (!style || style[1].includes("'unsafe-inline'")) {
      throw new Error('Stillwater meta CSP has no valid restrictive style directive in ' + file);
    }
    for (const hash of stillwaterHashes) {
      if (!style[1].includes(hash)) throw new Error('Stillwater meta style directive is missing an approved hash in ' + file + ': ' + hash);
    }
  }
}

let appElementAdditions = 0;
let appAttributeAdditions = 0;
const sortedAppRules = [...appAllowlist.rules].sort((a, b) => a.path.length - b.path.length);
console.log('Beginning exact app-route CSP sealing for ' + sortedAppRules.length + ' route rules.');
for (let appRuleIndex = 0; appRuleIndex < sortedAppRules.length; appRuleIndex += 1) {
  const appRule = sortedAppRules[appRuleIndex];
  const pattern = appRule.path;
  if (typeof pattern !== 'string' || !pattern.startsWith('/') ||
      (pattern.includes('*') && (!pattern.endsWith('/*') || pattern.indexOf('*') !== pattern.length - 1)) ||
      pattern.includes('?') || pattern.includes('#')) {
    throw new Error('Unsupported app style CSP path: ' + String(pattern));
  }
  const elementHashes = appRule.styleElementHashes || [];
  const attributeHashes = appRule.styleAttributeHashes || [];
  for (const hash of [...elementHashes, ...attributeHashes]) {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(hash)) throw new Error('Malformed app style CSP hash: ' + hash);
  }
  if (!elementHashes.length && !attributeHashes.length) continue;

  const targetPatterns = [pattern, '/curioid' + pattern];
  for (const targetPattern of targetPatterns) {
    const samplePath = representativePath(targetPattern);
    const policySamplePath = samplePath === '/curioid' || samplePath.startsWith('/curioid/')
      ? samplePath.slice('/curioid'.length) || '/'
      : samplePath;
    let effectiveCsp = globalCsp;
    for (const rule of policy.rules) {
      if (!matchesPattern(policySamplePath, rule.pattern)) continue;
      if (typeof rule.headers?.['Content-Security-Policy'] === 'string') {
        effectiveCsp = rule.headers['Content-Security-Policy'];
      }
    }

    if (elementHashes.length) {
      const updated = extendDirective(effectiveCsp, 'style-src-elem', elementHashes);
      effectiveCsp = updated.policy;
      appElementAdditions += updated.added;
    }
    if (attributeHashes.length) {
      const updated = extendDirective(effectiveCsp, 'style-src-attr', attributeHashes, { requireUnsafeHashes: true });
      effectiveCsp = updated.policy;
      appAttributeAdditions += updated.added;
    }
    if (/style-src-elem[^;]*'unsafe-inline'/i.test(effectiveCsp) ||
        /style-src-attr[^;]*'unsafe-inline'/i.test(effectiveCsp)) {
      throw new Error('Route-specific app CSP must not use unsafe-inline: ' + targetPattern);
    }

    let existingIndex = -1;
    for (let index = 0; index < policy.rules.length; index += 1) {
      if (policy.rules[index].pattern === targetPattern) existingIndex = index;
    }
    if (existingIndex >= 0) {
      const existing = policy.rules[existingIndex];
      existing.headers = { ...(existing.headers || {}), 'Content-Security-Policy': effectiveCsp };
    } else {
      policy.rules.push({
        pattern: targetPattern,
        headers: { 'Content-Security-Policy': effectiveCsp },
        removals: [],
      });
    }

    const verificationRule = [...policy.rules].reverse().find(rule => rule.pattern === targetPattern);
    const verifiedCsp = verificationRule?.headers?.['Content-Security-Policy'] || '';
    for (const hash of elementHashes) {
      if (!verifiedCsp.includes("'sha256-" + hash + "'")) throw new Error(targetPattern + ' is missing an exact style-element CSP hash.');
    }
    for (const hash of attributeHashes) {
      if (!verifiedCsp.includes("'sha256-" + hash + "'")) throw new Error(targetPattern + ' is missing an exact style-attribute CSP hash.');
    }
    if (attributeHashes.length && !/style-src-attr[^;]*'unsafe-hashes'/i.test(verifiedCsp)) {
      throw new Error(targetPattern + ' is missing unsafe-hashes for exact style attributes.');
    }
  }
  if ((appRuleIndex + 1) % 4 === 0 || appRuleIndex + 1 === sortedAppRules.length) {
    console.log('Verified exact CSP for app routes ' + (appRuleIndex + 1) + '/' + sortedAppRules.length + '.');
  }
}

policy.source = '_headers plus exact Stillwater and app style hash allowlists';
policy.fingerprint = createHash('sha256')
  .update(JSON.stringify({ version: policy.version, source: policy.source, rules: policy.rules }))
  .digest('hex');
const serializedPolicy = JSON.stringify(policy) + '\n';
fs.writeFileSync(policyPath, serializedPolicy, 'utf8');

// The immutable release policy must contain the same Stillwater and app-route
// CSP rules as static-security-policy.json, including after the final header export.
const releaseCommit = process.env.CURIOID_SOURCE_SHA || process.env.GITHUB_SHA || '';
if (/^[a-f0-9]{40,64}$/i.test(releaseCommit)) {
  const immutablePolicyPath = path.join(dist, 'static-security-policy-' + releaseCommit.toLowerCase() + '.json');
  fs.writeFileSync(immutablePolicyPath, serializedPolicy, 'utf8');
}

console.log(
  'Static-host CSP policy verified: ' + updatedGlobal.added +
  ' global Stillwater hash additions; ' + metaAdditions +
  ' Stillwater meta additions; ' + appAllowlist.rules.length +
  ' exact app route rules (' + appElementAdditions + ' style-element and ' +
  appAttributeAdditions + ' style-attribute hash additions). No unsafe-inline was added.'
);
