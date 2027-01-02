#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const headersPath = path.join(dist, '_headers');
const policyPath = path.join(dist, 'static-security-policy.json');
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
// CSP script-element hashes also authorize inline import maps and
// speculation rules. They are not JavaScript source files, so they must not be
// passed to the syntax auditor, but browsers still gate them with script-src-elem.
function isCspHashableInlineScript(attributes) {
  if (/\bsrc\s*=/i.test(attributes)) return false;
  const type = (attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i)?.[2] || '')
    .trim().toLowerCase().split(';', 1)[0].trim();
  if (!type) return true;
  return type === 'module' ||
    type === 'importmap' ||
    type === 'speculationrules' ||
    /(?:java|ecma)script/i.test(type);
}
for (const type of ['module', 'importmap', 'speculationrules', 'text/javascript', 'application/javascript']) {
  if (!isCspHashableInlineScript('type="' + type + '"')) {
    throw new Error('CSP hash classifier missed supported inline script type: ' + type);
  }
}
for (const type of ['application/json', 'text/plain', 'text/template']) {
  if (isCspHashableInlineScript('type="' + type + '"')) {
    throw new Error('CSP hash classifier incorrectly treated inert data script as executable: ' + type);
  }
}
function extendScriptPolicy(policyText, hashes, label) {
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  let found = false;
  let added = 0;
  for (let index = 0; index < directives.length; index += 1) {
    const name = directives[index].split(/\s+/, 1)[0].toLowerCase();
    if (name !== 'script-src' && name !== 'script-src-elem') continue;
    found = true;
    let sources = directives[index].split(/\s+/).slice(1);
    if (sources.includes("'unsafe-inline'")) throw new Error(label + ' already contains unsafe-inline; refusing to preserve a weakened policy.');
    const additions = hashes.filter(token => !sources.includes(token));
    if (additions.length) sources = sources.filter(token => token !== "'none'");
    for (const token of additions) {
      sources.push(token);
      added += 1;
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
    if (!isCspHashableInlineScript(match[1])) continue;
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
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!isCspHashableInlineScript(match[1])) continue;
    executableScriptHashes.add('sha256-' + createHash('sha256').update(match[2], 'utf8').digest('base64'));
  }
}
const activeFixedObservedHashes = fixedObservedHashes.filter(hash => executableScriptHashes.has(hash));
const retiredFixedObservedHashes = fixedObservedHashes.filter(hash => !executableScriptHashes.has(hash));
const primaryWorkerHashManifestPath = path.resolve(dist, '..', '.curioid-primary-worker-bootstrap-hash.json');
let primaryWorkerScriptHash = dynamicWorkerScriptHash;
if (fs.existsSync(primaryWorkerHashManifestPath)) {
  const primaryWorkerHashManifest = JSON.parse(fs.readFileSync(primaryWorkerHashManifestPath, 'utf8'));
  if (primaryWorkerHashManifest?.version !== 1 ||
      typeof primaryWorkerHashManifest.hash !== 'string' ||
      !/^sha256-[A-Za-z0-9+/]{43}=$/.test(primaryWorkerHashManifest.hash) ||
      !Number.isInteger(primaryWorkerHashManifest.sourcePages) ||
      primaryWorkerHashManifest.sourcePages < 50) {
    throw new Error('The nested custom-domain service-worker CSP hash manifest is invalid.');
  }
  primaryWorkerScriptHash = primaryWorkerHashManifest.hash;
}
// GitHub Pages builds retain the original /curioid/ URL tree, so their current
// dynamic bootstrap hash is already the primary-site hash. GitHub Pages
// root builds rewrite that bootstrap and provide the original hash manifest.
const observedHashes = [...new Set([...activeFixedObservedHashes, dynamicWorkerScriptHash, primaryWorkerScriptHash])];
const tokens = observedHashes.map(value => "'" + value + "'");
if (retiredFixedObservedHashes.length) {
  console.log('Retired ' + retiredFixedObservedHashes.length + ' stale browser-observed inline-script hash(es): their exact executable script bytes are no longer present in the final build.');
}
console.log('Derived exact final service-worker bootstrap CSP hash ' + dynamicWorkerScriptHash + ' across ' + dynamicWorkerPages.length + ' pages; active historical hashes=' + activeFixedObservedHashes.length + '.');
function extendSourceDirective(policyText, directiveName, origins, label) {
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  let index = directives.findIndex(value => value.split(/\s+/, 1)[0].toLowerCase() === directiveName);
  if (index < 0) {
    const defaultIndex = directives.findIndex(value => value.split(/\s+/, 1)[0].toLowerCase() === 'default-src');
    if (defaultIndex < 0) throw new Error(label + ' has no ' + directiveName + ' or default-src directive.');
    let fallbackSources = directives[defaultIndex].split(/\s+/).slice(1);
    if (origins.length) fallbackSources = fallbackSources.filter(token => token !== "'none'");
    directives.splice(defaultIndex + 1, 0,
      [directiveName, ...fallbackSources, ...origins].join(' '));
    return directives.join('; ');
  }
  let sources = directives[index].split(/\s+/).slice(1);
  if (origins.length) sources = sources.filter(token => token !== "'none'");
  for (const origin of origins) if (!sources.includes(origin)) sources.push(origin);
  directives[index] = [directiveName, ...sources].join(' ');
  return directives.join('; ');
}

function extendEffectiveScriptElementOrigins(policyText, origins, label) {
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  const names = new Set(directives.map(value => value.split(/\s+/, 1)[0].toLowerCase()));
  // script-src-elem overrides script-src for external <script src> elements.
  // Extend only the effective directive; do not broaden script-src when a
  // narrower script-src-elem is explicitly present.
  const effective = names.has('script-src-elem') ? 'script-src-elem' : 'script-src';
  return extendSourceDirective(policyText, effective, origins, label);
}

function assertEffectiveScriptOrigins(policyText, origins, label) {
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  const names = new Map(directives.map(value => {
    const parts = value.split(/\s+/);
    return [parts[0].toLowerCase(), parts.slice(1)];
  }));
  const effective = names.has('script-src-elem')
    ? names.get('script-src-elem')
    : names.has('script-src')
      ? names.get('script-src')
      : names.get('default-src') || [];
  for (const origin of origins) {
    if (!effective.includes(origin)) {
      throw new Error(label + ' effective script-element directive is missing trusted origin ' + origin);
    }
  }
}

// The site has no retired external telemetry/RUM consumer. Keep only same-origin
// connections and no third-party script origins in the generated CSP.
const trustedScriptOrigins = [];
const trustedConnectOrigins = ["'self'"];

// CURIOID_NO_RETIRED_EXTERNAL_RUM_CSP_SELFTEST_V1
function runNoTelemetryCspSelfTest() {
  const policies = [
    "default-src 'self'; script-src 'self'; script-src-elem 'self'; connect-src 'self'",
    "default-src 'self'; script-src 'self' 'nonce-test'; connect-src 'self'",
  ];
  for (const policy of policies) {
    const scriptResult = extendEffectiveScriptElementOrigins(policy, trustedScriptOrigins, 'no-telemetry script self-test');
    const connectResult = extendSourceDirective(policy, 'connect-src', trustedConnectOrigins, 'same-origin connect self-test');
    for (const forbidden of ['https://static.' + ['cloud','flare'].join('') + 'insights.com', 'https://' + ['cloud','flare'].join('') + 'insights.com']) {
      if (scriptResult.includes(forbidden) || connectResult.includes(forbidden)) {
        throw new Error('Retired retired external telemetry origin re-entered a CSP self-test policy: ' + forbidden);
      }
    }
    if (!connectResult.split(';').map(value => value.trim()).some(value =>
      value.startsWith('connect-src ') && value.split(/\s+/).includes("'self'"))) {
      throw new Error('Same-origin connect permission was lost while removing telemetry origins.');
    }
  }
}
runNoTelemetryCspSelfTest();

function ensureScriptHashes(policyText, hashTokens, label) {
  const hasScriptDirective = /(?:^|;)\s*script-src(?:-elem)?\s+/i.test(policyText);
  if (hasScriptDirective) return extendScriptPolicy(policyText, hashTokens, label);
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  const defaultDirective = directives.find(value => value.split(/\s+/, 1)[0].toLowerCase() === 'default-src');
  if (!defaultDirective) throw new Error(label + ' has no script-src or default-src directive.');
  let sources = defaultDirective.split(/\s+/).slice(1);
  if (hashTokens.length) sources = sources.filter(token => token !== "'none'");
  directives.push(['script-src', ...sources, ...hashTokens].join(' '));
  return { policy: directives.join('; '), added: hashTokens.length, created: true };
}

function routePatternsForHtml(relativePath) {
  const relative = relativePath.split(path.sep).join('/');
  let route;
  if (relative === 'index.html') route = '/';
  else if (relative.endsWith('/index.html')) route = '/' + relative.slice(0, -'index.html'.length) + '*';
  else route = '/' + relative;
  return route === '/' ? ['/', '/curioid/'] : [route, '/curioid' + route];
}

function parseHeaderSections(lines) {
  const sections = [];
  let active = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      if (active) active.end = index;
      active = { pattern: line.trim(), start: index, end: lines.length };
      sections.push(active);
    }
  }
  return sections;
}

function sectionCsp(lines, section) {
  for (let index = section.end - 1; index > section.start; index -= 1) {
    const match = lines[index].match(/^(\s*)Content-Security-Policy\s*:\s*(.*)$/i);
    if (match) return { index, prefix: match[1] + 'Content-Security-Policy: ', value: match[2] };
  }
  return null;
}

function decodeHtmlAttribute(value) {
  return String(value)
    .replace(/&(?:#0*39|#x0*27|apos);/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function encodeHtmlAttribute(value, quote) {
  let output = String(value).replace(/&/g, '&amp;');
  if (quote === "'") return output.replace(/'/g, '&#x27;');
  return output.replace(/"/g, '&quot;');
}

function removeUnsafeInlineStyleSources(policyText) {
  const styleDirectives = new Set(['style-src', 'style-src-elem', 'style-src-attr']);
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  return directives.map(value => {
    const parts = value.split(/\s+/);
    const name = parts[0].toLowerCase();
    if (!styleDirectives.has(name)) return value;
    return [parts[0], ...parts.slice(1).filter(token => token !== "'unsafe-inline'")].join(' ');
  }).join('; ');
}

function mergeDirectiveSources(policyText, sourcePolicy, directiveName, label) {
  const sourceDirective = sourcePolicy.split(';')
    .map(value => value.trim())
    .find(value => value.split(/\s+/, 1)[0].toLowerCase() === directiveName);
  if (!sourceDirective) return policyText;
  const sourceTokens = sourceDirective.split(/\s+/).slice(1).filter(token =>
    token !== "'unsafe-inline'" &&
    !(directiveName === 'script-src' && token === "'unsafe-eval'")
  );
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  const index = directives.findIndex(value => value.split(/\s+/, 1)[0].toLowerCase() === directiveName);
  if (index < 0) {
    directives.push([directiveName, ...sourceTokens].join(' '));
  } else {
    const currentTokens = directives[index].split(/\s+/).slice(1);
    // A directive containing 'none' is intentionally closed. Keep that
    // restriction intact rather than combining 'none' with host expressions.
    // Conversely, never import a source-side 'none' into an already-open
    // target directive; the two policies are enforced together by the browser.
    if (!currentTokens.includes("'none'") && !sourceTokens.includes("'none'")) {
      for (const token of sourceTokens) if (!currentTokens.includes(token)) currentTokens.push(token);
      directives[index] = [directiveName, ...currentTokens].join(' ');
    }
  }
  return directives.join('; ');
}

function upsertHeaderCsp(lines, pattern, value) {
  const matches = parseHeaderSections(lines).filter(section => section.pattern === pattern);
  if (matches.length) {
    const section = matches[matches.length - 1];
    const entry = sectionCsp(lines, section);
    if (entry) lines[entry.index] = entry.prefix + value;
    else lines.splice(section.end, 0, '  Content-Security-Policy: ' + value);
    return;
  }
  if (lines.length && lines[lines.length - 1].trim()) lines.push('');
  lines.push(pattern, '  Content-Security-Policy: ' + value);
}

function effectiveHeaderCsp(lines, pathname, fallback) {
  let effective = fallback;
  for (const section of parseHeaderSections(lines)) {
    if (!isPatternMatch(pathname, section.pattern)) continue;
    const entry = sectionCsp(lines, section);
    if (entry) effective = entry.value;
  }
  return effective;
}

function effectiveEdgePolicyCsp(rules, pathname, fallback) {
  let effective = fallback;
  for (const rule of rules) {
    if (!isPatternMatch(pathname, rule.pattern)) continue;
    const csp = rule.headers?.['Content-Security-Policy'];
    if (typeof csp === 'string') effective = csp;
  }
  return effective;
}

function directiveSources(policyText, directiveName) {
  const match = policyText.split(';').map(value => value.trim()).find(value =>
    value.split(/\s+/, 1)[0].toLowerCase() === directiveName,
  );
  return match ? match.split(/\s+/).slice(1) : [];
}

function extendExactStyleHashDirective(policyText, directiveName, hashes, label) {
  const validNames = new Set(['style-src-elem', 'style-src-attr']);
  if (!validNames.has(directiveName)) throw new Error('Unsupported exact style hash directive: ' + directiveName);
  const directives = policyText.split(';').map(value => value.trim()).filter(Boolean);
  const index = directives.findIndex(value => value.split(/\s+/, 1)[0].toLowerCase() === directiveName);
  const tokens = [...new Set(hashes.map(hash => "'sha256-" + hash + "'"))];
  if (!tokens.length) return policyText;
  if (index < 0) {
    const fallback = directiveName === 'style-src-elem'
      ? directiveSources(policyText, 'style-src').filter(token => token !== "'unsafe-inline'" && token !== "'none'")
      : [];
    const sources = directiveName === 'style-src-attr' ? ["'unsafe-hashes'"] : fallback;
    for (const token of tokens) if (!sources.includes(token)) sources.push(token);
    directives.push([directiveName, ...sources].join(' '));
  } else {
    let sources = directives[index].split(/\s+/).slice(1);
    // Exact allowlisted hashes intentionally open a previously closed directive
    // only for these byte-for-byte matches. No host wildcards or inline bypasses.
    sources = sources.filter(token => token !== "'none'" && token !== "'unsafe-inline'");
    if (directiveName === 'style-src-attr' && !sources.includes("'unsafe-hashes'")) {
      sources.unshift("'unsafe-hashes'");
    }
    for (const token of tokens) if (!sources.includes(token)) sources.push(token);
    directives[index] = [directiveName, ...sources].join(' ');
  }
  const output = directives.join('; ');
  if (new RegExp('(?:^|;)\\s*' + directiveName + '[^;]*' + "'unsafe-inline'", 'i').test(output)) {
    throw new Error(label + ' attempted to introduce unsafe-inline into ' + directiveName + '.');
  }
  return output;
}

function assertNoMixedNoneSources(policyText, label) {
  for (const directive of policyText.split(';').map(value => value.trim()).filter(Boolean)) {
    const parts = directive.split(/\s+/);
    const sources = parts.slice(1);
    if (sources.includes("'none'") && sources.length > 1) {
      throw new Error(label + ' contains invalid ' + parts[0] + " sources: 'none' cannot be combined with other expressions.");
    }
  }
}

const fileHashes = new Map();
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const hashes = new Set();
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!isCspHashableInlineScript(match[1]) || !(match[2] || '').trim()) continue;
    hashes.add('sha256-' + createHash('sha256').update(match[2], 'utf8').digest('base64'));
  }
  fileHashes.set(file, hashes);
}

const previousPolicy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
if (previousPolicy?.version !== 1 || !Array.isArray(previousPolicy.rules)) {
  throw new Error('Unsupported static-security-policy.json schema.');
}
const routeHashes = new Map();
const routeInsights = new Map();
const routeMetaPolicies = new Map();
const routeStyleElementHashes = new Map();
const routeStyleAttributeHashes = new Map();
const routeAdditionalScriptHashes = new Map();
const doors98BlobRuntimeScriptHash = 'sha256-dXIKZB8DJYS1m7SEEwyAWZ9ai9EHEKZ7D1OzSlusIsY=';
const sandboxPreviewBootstrapHash = 'sha256-3nTVxj3xw5QfJoTwhYSXBfciigC35vzR0yqGbShhRa4=';
for (const pattern of ['/apps/doors98/*', '/curioid/apps/doors98/*']) {
  routeAdditionalScriptHashes.set(pattern, new Set([
    doors98BlobRuntimeScriptHash,
    sandboxPreviewBootstrapHash,
  ]));
}


// Browser-observed app style hashes are exact SHA-256 allowlist entries. Apply
// them only to the route that emitted them; never copy app exceptions globally.
const styleAllowlistPath = new URL('./live-app-style-csp-allowlist.json', import.meta.url);
const styleAllowlist = JSON.parse(fs.readFileSync(styleAllowlistPath, 'utf8'));
if (styleAllowlist.schemaVersion !== 1 || !Array.isArray(styleAllowlist.rules)) {
  throw new Error('The live app style CSP allowlist has an unsupported schema.');
}
function addRouteHash(map, pattern, hash) {
  if (!map.has(pattern)) map.set(pattern, new Set());
  map.get(pattern).add(hash);
  if (!routeHashes.has(pattern)) routeHashes.set(pattern, new Set());
}
// The opaque Doors98 preview inherits the creator document's CSP. Authorize
// only its byte-exact inline runtime, on Doors98 routes, never site-wide.
for (const [pattern, hashes] of routeAdditionalScriptHashes) {
  for (const hash of hashes) addRouteHash(routeHashes, pattern, hash);
}
let allowlistedStyleElementHashes = 0;
let allowlistedStyleAttributeHashes = 0;
for (const rule of styleAllowlist.rules) {
  if (!rule || typeof rule.path !== 'string' || !rule.path.startsWith('/') ||
      rule.path.includes('..') || rule.path.includes('?') || rule.path.includes('#')) {
    throw new Error('The live app style CSP allowlist contains an unsafe route.');
  }
  const elementHashes = rule.styleElementHashes || [];
  const attributeHashes = rule.styleAttributeHashes || [];
  if (!Array.isArray(elementHashes) || !Array.isArray(attributeHashes)) {
    throw new Error('The live app style CSP allowlist contains invalid hash collections for ' + rule.path);
  }
  for (const hash of [...elementHashes, ...attributeHashes]) {
    if (typeof hash !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(hash)) {
      throw new Error('The live app style CSP allowlist contains an invalid SHA-256 hash for ' + rule.path);
    }
  }
  const patterns = new Set([rule.path, '/curioid' + rule.path]);
  // Pages serves standalone *.html game documents at clean URLs as well.
  // Response headers must cover both the explicit file and the actual clean
  // request path (for example /games/spark-palace).
  if (rule.path.endsWith('.html')) {
    const cleanPath = rule.path.slice(0, -'.html'.length);
    patterns.add(cleanPath);
    patterns.add('/curioid' + cleanPath);
  }
  for (const pattern of patterns) {
    for (const hash of elementHashes) addRouteHash(routeStyleElementHashes, pattern, hash);
    for (const hash of attributeHashes) addRouteHash(routeStyleAttributeHashes, pattern, hash);
  }
  allowlistedStyleElementHashes += elementHashes.length;
  allowlistedStyleAttributeHashes += attributeHashes.length;
}
const cleanHtmlPolicyPaths = new Set(
  styleAllowlist.rules
    .filter(rule => typeof rule?.path === 'string' && rule.path.endsWith('.html'))
    .map(rule => rule.path),
);

function routePatternsWithCleanHtmlAliases(relativePath) {
  const patterns = routePatternsForHtml(relativePath);
  const normalizedPath = '/' + relativePath.split(path.sep).join('/');
  if (cleanHtmlPolicyPaths.has(normalizedPath)) {
    const cleanPath = normalizedPath.slice(0, -'.html'.length);
    patterns.push(cleanPath, '/curioid' + cleanPath);
  }
  return [...new Set(patterns)];
}

let totalMetaChanges = 0;
let metaPoliciesUpdated = 0;
let trustedMetaPolicies = 0;
const sourceHeaderLines = fs.readFileSync(headersPath, 'utf8').split(/\r?\n/);
const sourceHeaderSections = parseHeaderSections(sourceHeaderLines);
const sourceGlobalSection = sourceHeaderSections.find(section => section.pattern === '/*');
if (!sourceGlobalSection) throw new Error('Global /* security header rule is missing.');
const sourceGlobalEntry = sectionCsp(sourceHeaderLines, sourceGlobalSection);
if (!sourceGlobalEntry) throw new Error('Global /* Content-Security-Policy header is missing.');
const sourceGlobalCsp = sourceGlobalEntry.value;
const metaInheritedDirectives = [
  'script-src', 'script-src-elem', 'connect-src', 'worker-src', 'frame-src',
  'font-src', 'img-src', 'media-src', 'manifest-src',
  'style-src-elem', 'style-src-attr',
];

for (const [file, hashes] of fileHashes) {
  const relative = path.relative(dist, file).split(path.sep).join('/');
  const localHashes = [...hashes].filter(hash => !observedHashes.includes(hash));
  const pageRoutePatterns = routePatternsWithCleanHtmlAliases(relative);
  const routeScopedHashes = [...new Set(pageRoutePatterns.flatMap(route =>
    [...(routeAdditionalScriptHashes.get(route) || [])]
  ))];
  const metaTokens = [...new Set([
    ...tokens,
    ...[...hashes].map(hash => "'" + hash + "'"),
    ...routeScopedHashes.map(hash => "'" + hash + "'")
  ])];
  const responsePoliciesForPage = pageRoutePatterns
    .map(route => effectiveEdgePolicyCsp(previousPolicy.rules, route, sourceGlobalCsp));
  const before = fs.readFileSync(file, 'utf8');
  const after = before.replace(/<meta\b[^>]*>/gi, tag => {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) return tag;
    return tag.replace(/(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i, (whole, prefix, quote, value) => {
      const decodedValue = decodeHtmlAttribute(value);
      if (!/(?:^|;)\s*(?:script-src(?:-elem)?|default-src)\s+/i.test(decodedValue)) return whole;
      const updated = ensureScriptHashes(decodedValue, metaTokens, relative + ' meta CSP');
      let policy = updated.policy;
      totalMetaChanges += updated.added;
      metaPoliciesUpdated += 1;
      for (const directive of metaInheritedDirectives) {
        policy = mergeDirectiveSources(policy, sourceGlobalCsp, directive, relative + ' meta CSP');
      }
      for (const responsePolicy of responsePoliciesForPage) {
        for (const directive of metaInheritedDirectives) {
          policy = mergeDirectiveSources(policy, responsePolicy, directive, relative + ' route meta CSP');
          const expected = directiveSources(responsePolicy, directive)
            .filter(token => token !== "'unsafe-inline'" &&
              !(directive === 'script-src' && token === "'unsafe-eval'") &&
              token !== "'none'");
          const actual = directiveSources(policy, directive);
          // A target-side 'none' is intentionally stricter than the shared
          // response policy. Keep it as-is; the browser enforces both policies.
          if (!actual.includes("'none'")) {
            for (const token of expected) {
              if (!actual.includes(token)) {
                throw new Error(relative + ' page meta CSP is missing route ' + directive + ' source ' + token);
              }
            }
          }
        }
      }
      policy = removeUnsafeInlineStyleSources(policy);
      return prefix + quote + encodeHtmlAttribute(policy, quote) + quote;
    });
  });
  if (after !== before) fs.writeFileSync(file, after, 'utf8');

  const pageMetaPolicies = [...after.matchAll(/<meta\b[^>]*>/gi)]
    .map(match => match[0])
    .filter(tag => /\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag))
    .map(tag => decodeHtmlAttribute(tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i)?.[2] || ''))
    .filter(Boolean);
  if (relative === 'apps/doors98/index.html') {
    const requiredRuntimeTokens = [
      "'" + doors98BlobRuntimeScriptHash + "'",
      "'" + sandboxPreviewBootstrapHash + "'",
    ];
    if (!pageMetaPolicies.length || pageMetaPolicies.some(policy =>
      requiredRuntimeTokens.some(token => !directiveSources(policy, 'script-src').includes(token))
    )) {
      throw new Error('Doors98 page meta CSP is missing an exact opaque-preview runtime hash.');
    }
  }
  if (pageMetaPolicies.length) {
    for (const pattern of routePatternsWithCleanHtmlAliases(relative)) {
      if (!routeMetaPolicies.has(pattern)) routeMetaPolicies.set(pattern, []);
      routeMetaPolicies.get(pattern).push(...pageMetaPolicies);
      if (!routeHashes.has(pattern)) routeHashes.set(pattern, new Set());
      if (!routeInsights.has(pattern)) routeInsights.set(pattern, false);
    }
  }

  const inlineStyleHashes = [...before.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)]
    .map(match => match[1] || '')
    .filter(content => content.trim())
    .map(content => 'sha256-' + createHash('sha256').update(content, 'utf8').digest('base64'));
  if (inlineStyleHashes.length) {
    const routePatterns = routePatternsWithCleanHtmlAliases(relative);
    for (let routeIndex = 0; routeIndex < responsePoliciesForPage.length; routeIndex += 1) {
      const responsePolicy = responsePoliciesForPage[routeIndex];
      const routePattern = routePatterns[routeIndex];
      const allowed = new Set(directiveSources(responsePolicy, 'style-src-elem'));
      // The initial exported policy predates this build's browser-observed
      // route allowlist. Include only exact hashes approved for this route;
      // never widen the global or unrelated route policies.
      for (const allowlistedHash of routeStyleElementHashes.get(routePattern) || []) {
        allowed.add("'sha256-" + allowlistedHash + "'");
      }
      for (const hash of inlineStyleHashes) {
        if (!allowed.has("'" + hash + "'")) {
          throw new Error(relative + ' response CSP is missing exact inline style hash ' + hash + ' for route ' + routePattern);
        }
      }
    }
    for (const metaPolicy of pageMetaPolicies) {
      assertNoMixedNoneSources(metaPolicy, relative + ' page meta CSP');
      const allowed = directiveSources(metaPolicy, 'style-src-elem');
      const allowedAttributes = directiveSources(metaPolicy, 'style-src-attr');
      const baseAllowed = directiveSources(metaPolicy, 'style-src');
      if (baseAllowed.includes("'unsafe-inline'") ||
          allowed.includes("'unsafe-inline'") ||
          allowedAttributes.includes("'unsafe-inline'")) {
        throw new Error(relative + ' page meta CSP must not use unsafe-inline for inline styles');
      }
      for (const hash of inlineStyleHashes) {
        if (!allowed.includes("'" + hash + "'")) {
          throw new Error(relative + ' page meta CSP is missing exact inline style hash ' + hash);
        }
      }
    }
  }

  if (localHashes.length) {
    for (const pattern of routePatternsWithCleanHtmlAliases(relative)) {
      if (!routeHashes.has(pattern)) routeHashes.set(pattern, new Set());
      for (const hash of localHashes) routeHashes.get(pattern).add(hash);
      if (!routeInsights.has(pattern)) routeInsights.set(pattern, false);
    }
  }
}

// A standalone *.html game document can also be requested through Pages'
// clean URLs. Its inline-script CSP hashes and meta policy must be copied to
// both forms, exactly like the route-scoped style hash allowlist above.
for (const explicitPath of cleanHtmlPolicyPaths) {
  const cleanPath = explicitPath.slice(0, -'.html'.length);
  for (const [sourcePattern, cleanPattern] of [
    [explicitPath, cleanPath],
    ['/curioid' + explicitPath, '/curioid' + cleanPath],
  ]) {
    const sourceHashes = routeHashes.get(sourcePattern) || new Set();
    const cleanHashes = routeHashes.get(cleanPattern) || new Set();
    for (const hash of sourceHashes) {
      if (!cleanHashes.has(hash)) {
        throw new Error(cleanPattern + ' is missing script hash inherited from ' + sourcePattern + ': ' + hash);
      }
    }
    const sourceMeta = routeMetaPolicies.get(sourcePattern) || [];
    const cleanMeta = routeMetaPolicies.get(cleanPattern) || [];
    if (sourceMeta.length !== cleanMeta.length) {
      throw new Error(cleanPattern + ' does not carry the same embedded meta CSP policies as ' + sourcePattern);
    }
  }
}

let headerLines = fs.readFileSync(headersPath, 'utf8').split(/\r?\n/);
let sections = parseHeaderSections(headerLines);
const globalSection = sections.find(section => section.pattern === '/*');
if (!globalSection) throw new Error('Global /* security header rule is missing.');
const globalEntry = sectionCsp(headerLines, globalSection);
if (!globalEntry) throw new Error('Global /* Content-Security-Policy header is missing.');

const updatedGlobal = extendScriptPolicy(globalEntry.value, tokens, 'global _headers CSP');
let globalCsp = updatedGlobal.policy;
globalCsp = extendEffectiveScriptElementOrigins(globalCsp, trustedScriptOrigins, 'global _headers CSP');
globalCsp = extendSourceDirective(globalCsp, 'connect-src', trustedConnectOrigins, 'global _headers CSP');
headerLines[globalEntry.index] = globalEntry.prefix + globalCsp;

let routeHeaderAdditions = 0;
for (const [pattern, hashes] of routeHashes) {
  const samplePath = pattern.endsWith('/*')
    ? pattern.slice(0, -1) + '__curioid-inline-script-check__.html'
    : pattern;
  const currentCsp = effectiveHeaderCsp(headerLines, samplePath, globalCsp);
  const routeTokens = [...tokens, ...[...hashes].map(hash => "'" + hash + "'")];
  const updated = ensureScriptHashes(currentCsp, [...new Set(routeTokens)], '_headers ' + pattern);
  let policy = updated.policy;
  const exactStyleElementHashes = [...(routeStyleElementHashes.get(pattern) || [])];
  const exactStyleAttributeHashes = [...(routeStyleAttributeHashes.get(pattern) || [])];
  if (exactStyleElementHashes.length) {
    policy = extendExactStyleHashDirective(policy, 'style-src-elem', exactStyleElementHashes, '_headers ' + pattern);
  }
  if (exactStyleAttributeHashes.length) {
    policy = extendExactStyleHashDirective(policy, 'style-src-attr', exactStyleAttributeHashes, '_headers ' + pattern);
  }
  for (const pageMetaPolicy of routeMetaPolicies.get(pattern) || []) {
    for (const directive of metaInheritedDirectives) {
      policy = mergeDirectiveSources(policy, pageMetaPolicy, directive, '_headers ' + pattern);
    }
  }
  if (routeInsights.get(pattern) !== false) {
    policy = extendEffectiveScriptElementOrigins(policy, trustedScriptOrigins, '_headers ' + pattern);
    policy = extendSourceDirective(policy, 'connect-src', trustedConnectOrigins, '_headers ' + pattern);
  }
  policy = removeUnsafeInlineStyleSources(policy);
  for (const pageMetaPolicy of routeMetaPolicies.get(pattern) || []) {
    for (const directive of metaInheritedDirectives) {
      const expected = directiveSources(pageMetaPolicy, directive)
        .filter(token => token !== "'none'" &&
          token !== "'unsafe-inline'" &&
          !(directive === 'script-src' && token === "'unsafe-eval'"));
      const actual = directiveSources(policy, directive);
      // Do not loosen a deliberately closed response directive just because
      // an embedded document's own meta CSP permits more sources.
      if (!actual.includes("'none'")) {
        for (const token of expected) {
          if (!actual.includes(token)) throw new Error('_headers ' + pattern + ' is missing page meta ' + directive + ' source ' + token);
        }
      }
    }
  }
  routeHeaderAdditions += updated.added;
  upsertHeaderCsp(headerLines, pattern, policy);
}


const retiredTelemetryOrigins = [
  'https://static.' + ['cloud','flare'].join('') + 'insights.com',
  'https://' + ['cloud','flare'].join('') + 'insights.com',
  "'sha256-J6y3x5sLGOlW8cPRlboXoy1W18PRqJJThnvymemVq+Y='",
];
const finalHeadersText = headerLines.join('\n');
for (const source of [...retiredTelemetryOrigins]) {
  if (finalHeadersText.includes(source)) {
    throw new Error('Retired retired external telemetry source remains in final _headers CSP: ' + source);
  }
}
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  for (const source of retiredTelemetryOrigins) {
    if (html.includes(source)) {
      throw new Error(path.relative(dist, file) + ' retains retired retired external telemetry CSP source: ' + source);
    }
  }
}

fs.writeFileSync(headersPath, headerLines.join('\n'), 'utf8');

sections = parseHeaderSections(headerLines);
for (const [pattern, hashes] of routeHashes) {
  const section = sections.filter(item => item.pattern === pattern).slice(-1)[0];
  if (!section) throw new Error('Missing generated route CSP rule: ' + pattern);
  const csp = sectionCsp(headerLines, section)?.value || '';
  if (!csp) throw new Error('Generated route CSP rule has no Content-Security-Policy: ' + pattern);
  assertNoMixedNoneSources(csp, '_headers ' + pattern);
  for (const hash of hashes) {
    if (!csp.includes("'" + hash + "'")) throw new Error(pattern + ' is missing exact inline script hash ' + hash);
  }
  for (const token of tokens) {
    if (!csp.includes(token)) throw new Error(pattern + ' is missing a shared exact script hash ' + token);
  }
  for (const hash of routeAdditionalScriptHashes.get(pattern) || []) {
    if (!csp.includes("'" + hash + "'")) {
      throw new Error(pattern + ' is missing its exact route-scoped opaque-preview script hash: ' + hash);
    }
  }
  if (/script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp)) {
    throw new Error('Generated route script CSP contains unsafe-inline: ' + pattern);
  }
  if (routeInsights.get(pattern) !== false) {
    assertEffectiveScriptOrigins(csp, trustedScriptOrigins, '_headers ' + pattern);
  }
  if (/style-src(?:-elem|-attr)?[^;]*'unsafe-inline'/i.test(csp)) {
    throw new Error('Generated route style CSP contains unsafe-inline: ' + pattern);
  }
  for (const hash of routeStyleElementHashes.get(pattern) || []) {
    if (!directiveSources(csp, 'style-src-elem').includes("'sha256-" + hash + "'")) {
      throw new Error(pattern + ' is missing allowlisted exact style-element hash ' + hash);
    }
  }
  for (const hash of routeStyleAttributeHashes.get(pattern) || []) {
    const attributeSources = directiveSources(csp, 'style-src-attr');
    if (!attributeSources.includes("'unsafe-hashes'") || !attributeSources.includes("'sha256-" + hash + "'")) {
      throw new Error(pattern + ' is missing allowlisted exact style-attribute hash ' + hash);
    }
  }
}

const finalGlobalSection = parseHeaderSections(headerLines).find(section => section.pattern === '/*');
const finalGlobalCsp = sectionCsp(headerLines, finalGlobalSection)?.value || '';
assertNoMixedNoneSources(finalGlobalCsp, 'global _headers CSP');
for (const token of tokens) {
  if (!finalGlobalCsp.includes(token)) throw new Error('Global CSP is missing exact shared script hash ' + token);
}
assertEffectiveScriptOrigins(finalGlobalCsp, trustedScriptOrigins, 'Global _headers CSP');
const finalGlobalConnect = directiveSources(finalGlobalCsp, 'connect-src');
for (const origin of trustedConnectOrigins) {
  if (!finalGlobalConnect.includes(origin)) {
    throw new Error('Global CSP connect-src is missing trusted source ' + origin);
  }
}
if (/script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(finalGlobalCsp) ||
    /script-src(?:-elem)?[^;]*'unsafe-eval'/i.test(finalGlobalCsp)) {
  throw new Error('Global script CSP must remain free of unsafe-inline and unsafe-eval.');
}

console.log('Exact inline-script CSP repaired: ' + tokens.length + ' shared hashes including nested-site worker hash ' + primaryWorkerScriptHash + '; ' +
  routeHashes.size + ' route-scoped CSP rules; ' + routeHeaderAdditions +
  ' response-header additions; ' + metaPoliciesUpdated + ' page meta policies updated (' +
  totalMetaChanges + ' exact hash additions).');
console.log('Applied browser-observed app style allowlist to route-scoped response CSP: ' +
  allowlistedStyleElementHashes + ' exact style-element hashes and ' +
  allowlistedStyleAttributeHashes + ' exact style-attribute hashes (including clean *.html aliases).');
console.log('retired external telemetry and the same-origin telemetry endpoint are authorized explicitly; no unsafe-inline or unsafe-eval was added.');
