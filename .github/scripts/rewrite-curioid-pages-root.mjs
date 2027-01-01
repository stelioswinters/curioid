#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const textExtensions = new Set([
  '.html', '.htm', '.js', '.mjs', '.cjs', '.css', '.json', '.webmanifest',
  '.xml', '.txt', '.svg', '.map', '.md',
]);
const rootPrefix = new RegExp('(?<![A-Za-z0-9._~%+-])/curioid(?=/|[^A-Za-z0-9._~%+-]|$)', 'g');
const canonicalOriginMappings = [
  ['https://www.stelioswinters.com/curioid', 'https://curioid.pages.dev'],
  ['https://stelioswinters.com/curioid', 'https://curioid.pages.dev'],
  ['http://www.stelioswinters.com/curioid', 'https://curioid.pages.dev'],
  ['http://stelioswinters.com/curioid', 'https://curioid.pages.dev'],
  ['https://stelioswinters.github.io/curioid', 'https://curioid.pages.dev'],
  ['http://stelioswinters.github.io/curioid', 'https://curioid.pages.dev'],
  ['https://www.stelioswinters.com', 'https://curioid.pages.dev'],
  ['https://stelioswinters.com', 'https://curioid.pages.dev'],
  ['http://www.stelioswinters.com', 'https://curioid.pages.dev'],
  ['http://stelioswinters.com', 'https://curioid.pages.dev'],
  ['https://stelioswinters.github.io', 'https://curioid.pages.dev'],
  ['http://stelioswinters.github.io', 'https://curioid.pages.dev'],
  ['www.stelioswinters.com', 'curioid.pages.dev'],
  ['stelioswinters.com', 'curioid.pages.dev'],
  ['stelioswinters.github.io', 'curioid.pages.dev'],
  ['https://curioid.pages.dev/curioid', 'https://curioid.pages.dev'],
];
let rewrittenFiles = 0;
let rewrittenReferences = 0;
let rewrittenOrigins = 0;
const htmlFiles = [];
const textFiles = [];
const preRewriteWorkerBootstrapHashes = new Map();

function isReleaseAwareWorkerBootstrap(script) {
  return script.includes("navigator.serviceWorker.register(worker.href") &&
    script.includes("curioid-release") &&
    script.includes("service-worker-current.js") &&
    script.includes("worker.searchParams.set('release'");
}

async function walk(directory, relative = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    const rel = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) {
      await walk(absolute, rel);
      continue;
    }
    if (!entry.isFile() || (!textExtensions.has(path.extname(entry.name).toLowerCase()) && !['_headers', '_redirects'].includes(entry.name))) continue;
    const original = await readFile(absolute, 'utf8');
    if (/\.html?$/i.test(entry.name)) {
      for (const match of original.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
        const attributes = match[1] || '';
        const script = match[2] || '';
        if (/\bsrc\s*=/i.test(attributes) || !isReleaseAwareWorkerBootstrap(script)) continue;
        const hash = "'sha256-" + createHash('sha256').update(script, 'utf8').digest('base64') + "'";
        if (!preRewriteWorkerBootstrapHashes.has(hash)) preRewriteWorkerBootstrapHashes.set(hash, []);
        preRewriteWorkerBootstrapHashes.get(hash).push(rel);
      }
    }
    let references = 0;
    let updated = original;
    for (const [oldOrigin, newOrigin] of canonicalOriginMappings) {
      const count = updated.split(oldOrigin).length - 1;
      if (count) {
        updated = updated.replaceAll(oldOrigin, newOrigin);
        rewrittenOrigins += count;
      }
    }
    updated = updated.replace(rootPrefix, (match, offset, source) => {
      references += 1;
      return source[offset + match.length] === '/' ? '' : '/';
    });
    if (updated !== original) {
      await writeFile(absolute, updated, 'utf8');
      rewrittenFiles += 1;
      rewrittenReferences += references;
    }
    textFiles.push({ absolute, relative: rel });
    if (/\.html?$/i.test(entry.name)) htmlFiles.push({ absolute, relative: rel });
  }
}

await walk(dist);

if (preRewriteWorkerBootstrapHashes.size !== 1) {
  throw new Error('Expected exactly one pre-rewrite service-worker bootstrap hash, found ' + preRewriteWorkerBootstrapHashes.size + '.');
}
const preRewriteWorkerBootstrapHash = [...preRewriteWorkerBootstrapHashes.keys()][0];
const preRewriteWorkerPages = preRewriteWorkerBootstrapHashes.get(preRewriteWorkerBootstrapHash);

// Preserve the original nested bootstrap hash only as legacy compatibility
// evidence for the retiring custom-domain path. The Pages root is canonical.
const primaryWorkerHashManifestPath = path.resolve(dist, '..', '.curioid-primary-worker-bootstrap-hash.json');
await writeFile(primaryWorkerHashManifestPath, JSON.stringify({
  version: 1,
  hash: preRewriteWorkerBootstrapHash.slice(1, -1),
  sourcePages: preRewriteWorkerPages.length,
}, null, 2) + '\n', 'utf8');
if (preRewriteWorkerPages.length < 50) {
  throw new Error('The nested-build service-worker bootstrap was found on only ' + preRewriteWorkerPages.length + ' pages.');
}

// CURIOID's canonical origin and route scope are the Pages hostname root.
 // This replacement occurs before the global path rewrite and SRI/CSP refresh.
 const diagnosticHealthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
 let diagnosticHealthSource = await readFile(diagnosticHealthPath, 'utf8');
 const legacyCanonicalPathPrefixToken = "const canonicalPathPrefix = '/' + 'curioid' + '/';";
 const legacyCanonicalPathPrefixCount = diagnosticHealthSource.split(legacyCanonicalPathPrefixToken).length - 1;
 if (legacyCanonicalPathPrefixCount !== 3) {
   throw new Error('Expected exactly three legacy nested-site canonical path tokens in the Health Check; found ' + legacyCanonicalPathPrefixCount + '.');
 }
 diagnosticHealthSource = diagnosticHealthSource.replaceAll(legacyCanonicalPathPrefixToken, "const canonicalPathPrefix = '/';");
 if (!diagnosticHealthSource.includes('const expectedPath = canonicalPreviewOrigin') ||
     !diagnosticHealthSource.includes('const expectedCanonicalPath = canonicalPreviewOrigin') ||
     !diagnosticHealthSource.includes('const expectedSitePath = expectedSiteOrigin')) {
   throw new Error('Pages root rewrite damaged the canonical URL, SEO, or sitemap validation paths in the Health Check.');
 }
 await writeFile(diagnosticHealthPath, diagnosticHealthSource, 'utf8');

// The Health Check is lazy-loaded by site-control-panel.js, which carries
// its SHA-384 pin as a runtime string rather than an HTML integrity attribute.
// Root rewriting can change health-check.js bytes, so refresh that embedded pin
// before the HTML SRI pass below (which will then repin site-control-panel.js).
const healthCheckAsset = path.join(dist, 'runtime/diagnostics/health-check.js');
const controlPanelAsset = path.join(dist, 'site-control-panel.js');
const healthCheckBytes = await readFile(healthCheckAsset);
const expectedHealthSri = 'sha384-' + createHash('sha384').update(healthCheckBytes).digest('base64');
const expectedHealthCacheKey = createHash('sha256').update(healthCheckBytes).digest('hex').slice(0, 16);
const controlPanelSource = await readFile(controlPanelAsset, 'utf8');
const healthSriPattern = /script[.]integrity\s*=\s*(['"])sha384-[A-Za-z0-9+/=]+\1/g;
const healthSriMatches = [...controlPanelSource.matchAll(healthSriPattern)];
if (healthSriMatches.length !== 1) {
  throw new Error('Expected exactly one embedded lazy Health Check SRI assignment in site-control-panel.js; found ' + healthSriMatches.length + '.');
}
const healthCachePattern = /url[.]searchParams[.]set\(\s*(['"])v\1\s*,\s*(['"])[a-f0-9]{16}\2\s*\)/g;
const healthCacheMatches = [...controlPanelSource.matchAll(healthCachePattern)];
if (healthCacheMatches.length !== 1) {
  throw new Error('Expected exactly one embedded lazy Health Check cache-version assignment in site-control-panel.js; found ' + healthCacheMatches.length + '.');
}
let nextControlPanelSource = controlPanelSource.replace(
  healthSriPattern,
  "script.integrity = '" + expectedHealthSri + "'",
);
nextControlPanelSource = nextControlPanelSource.replace(
  healthCachePattern,
  "url.searchParams.set('v', '" + expectedHealthCacheKey + "')",
);
if (!nextControlPanelSource.includes("script.integrity = '" + expectedHealthSri + "'") ||
    !nextControlPanelSource.includes("url.searchParams.set('v', '" + expectedHealthCacheKey + "')")) {
  throw new Error('Could not update both the embedded Health Check integrity and cache-version pins.');
}
await writeFile(controlPanelAsset, nextControlPanelSource, 'utf8');
console.log('Refreshed lazy Health Check SHA-384 SRI and SHA-256 cache key after Pages root rewrite: ' + expectedHealthSri + ' / ' + expectedHealthCacheKey + '.');

// Refresh Subresource Integrity after rewriting JavaScript and CSS assets.
let refreshedIntegrity = 0;
for (const page of htmlFiles) {
  const original = await readFile(page.absolute, 'utf8');
  const updated = await replaceAsync(original, /<(?:script|link|img|audio|video|source)\b[^>]*>/gi, async (tag) => {
    const integrityMatch = tag.match(/\bintegrity\s*=\s*(["'])(.*?)\1/i);
    if (!integrityMatch) return tag;
    const urlMatch = tag.match(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/i);
    if (!urlMatch) return tag;
    const rawUrl = urlMatch[2].trim();
    if (!rawUrl || /^(?:[a-z][a-z\d+.-]*:|\/\/|data:|blob:)/i.test(rawUrl)) return tag;
    let pathname;
    try {
      const pageDirectory = path.posix.dirname('/' + page.relative) + '/';
      pathname = decodeURIComponent(new URL(rawUrl, 'https://curioid.invalid' + pageDirectory).pathname);
    } catch { return tag; }
    const assetPath = path.resolve(dist, '.' + pathname);
    if (assetPath === dist || !assetPath.startsWith(dist + path.sep)) return tag;
    try {
      if (!(await stat(assetPath)).isFile()) return tag;
      const bytes = await readFile(assetPath);
      const algorithms = integrityMatch[2].trim().split(/\s+/).map((token) => token.split('-', 1)[0]);
      const uniqueAlgorithms = [...new Set(algorithms.filter((algorithm) => ['sha256', 'sha384', 'sha512'].includes(algorithm)))];
      if (!uniqueAlgorithms.length) return tag;
      const nextIntegrity = uniqueAlgorithms.map((algorithm) => algorithm + '-' + createHash(algorithm).update(bytes).digest('base64')).join(' ');
      if (nextIntegrity === integrityMatch[2]) return tag;
      refreshedIntegrity += 1;
      return tag.replace(integrityMatch[0], 'integrity=' + integrityMatch[1] + nextIntegrity + integrityMatch[1]);
    } catch { return tag; }
  });
  if (updated !== original) await writeFile(page.absolute, updated, 'utf8');
}

// Inline scripts change when their base URLs change, so regenerate exact CSP hashes
// for both the response header and each page's independent meta CSP policy.
const hashes = new Set();
const pageHashes = new Map();
let refreshedMetaPolicies = 0;

// The Sandbox preview runtime is injected into an opaque Blob iframe at run
// time, so it is not represented by a literal <script> element in built HTML.
// Preserve its exact source hash through this final CSP regeneration stage.
const projectRoot = path.resolve(dist, '..');
const sandboxRuntimePath = path.join(projectRoot, 'src/experiences/sandbox-preview-runtime.mjs');
const sandboxRuntimeSource = await readFile(sandboxRuntimePath, 'utf8');
const sandboxRuntimePrefix = 'export const SANDBOX_PREVIEW_RUNTIME = String.raw`';
const sandboxRuntimeStart = sandboxRuntimeSource.indexOf(sandboxRuntimePrefix);
const sandboxRuntimeBodyStart = sandboxRuntimeStart + sandboxRuntimePrefix.length;
const sandboxRuntimeBodyEnd = sandboxRuntimeSource.indexOf('`;');
if (sandboxRuntimeStart < 0 || sandboxRuntimeBodyEnd < sandboxRuntimeBodyStart ||
    sandboxRuntimeSource.indexOf(sandboxRuntimePrefix, sandboxRuntimeBodyStart) >= 0) {
  throw new Error('Exactly one raw Sandbox preview runtime source is required to preserve its CSP authorization.');
}
const sandboxRuntimeBody = sandboxRuntimeSource.slice(sandboxRuntimeBodyStart, sandboxRuntimeBodyEnd);
const sandboxRuntimeScriptHash = "'sha256-" +
  createHash('sha256').update(sandboxRuntimeBody, 'utf8').digest('base64') + "'";
hashes.add(sandboxRuntimeScriptHash);
let doors98SandboxPolicyUpdated = false;
for (const page of htmlFiles) {
  let html = await readFile(page.absolute, 'utf8');
  const currentPageHashes = new Set();
  let hasWorkerBootstrap = false;
  if (page.relative === 'apps/doors98/index.html') {
    currentPageHashes.add(sandboxRuntimeScriptHash);
    doors98SandboxPolicyUpdated = true;
  }
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attributes = match[1] || '';
    const script = match[2] || '';
    if (/\bsrc\s*=/i.test(attributes)) continue;
    const typeMatch = attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i);
    const type = typeMatch ? typeMatch[2].trim().toLowerCase() : '';
    if (type && !['module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'].includes(type)) continue;
    const hash = "'sha256-" + createHash('sha256').update(script, 'utf8').digest('base64') + "'";
    currentPageHashes.add(hash);
    hashes.add(hash);
    if (isReleaseAwareWorkerBootstrap(script)) hasWorkerBootstrap = true;
  }
  if (hasWorkerBootstrap) {
    currentPageHashes.add(preRewriteWorkerBootstrapHash);
    hashes.add(preRewriteWorkerBootstrapHash);
  }
  pageHashes.set(page.relative, currentPageHashes);

  const updated = html.replace(/<meta\b[^>]*>/gi, (tag) => {
    const httpEquiv = tag.match(/\bhttp-equiv\s*=\s*(["'])(.*?)\1/i);
    if (!httpEquiv || httpEquiv[2].trim().toLowerCase() !== 'content-security-policy') return tag;
    const contentMatch = tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
    if (!contentMatch) return tag;

    const decodeEntities = (value) => value
      .replace(/&#x27;|&#39;|&apos;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/&amp;/gi, '&');
    const policy = decodeEntities(contentMatch[2]);
    const scriptSource = policy.match(/(?:^|;)\s*script-src\s+([^;]*)/i);
    if (!scriptSource) return tag;
    const preservedSources = scriptSource[1].trim().split(/\s+/)
      .filter((source) => !/^'sha(?:256|384|512)-/i.test(source));
    const nextScriptSource = [...new Set([...preservedSources, ...currentPageHashes])].join(' ');
    const nextPolicy = policy.replace(scriptSource[0], scriptSource[0].replace(scriptSource[1], nextScriptSource));
    if (nextPolicy === policy) return tag;

    const quote = contentMatch[1];
    const encodedPolicy = nextPolicy
      .replace(/&/g, '&amp;')
      .replace(quote === '"' ? /"/g : /'/g, quote === '"' ? '&quot;' : '&#39;');
    const nextTag = tag.replace(contentMatch[0], 'content=' + quote + encodedPolicy + quote);
    refreshedMetaPolicies += 1;
    return nextTag;
  });

  if (updated !== html) await writeFile(page.absolute, updated, 'utf8');
}

if (!doors98SandboxPolicyUpdated) {
  throw new Error('The Doors98 HTML page was not found while rebuilding the Sandbox parent CSP.');
}

const headersPath = path.join(dist, '_headers');
const lines = (await readFile(headersPath, 'utf8')).split(/\r?\n/);
const rootIndex = lines.findIndex((line) => line.trim() === '/*' && !/^\s/.test(line));
if (rootIndex < 0) throw new Error('Global /* security header rule is missing from Pages _headers.');
let updatedScriptPolicies = 0;
for (let index = 0; index < lines.length; index += 1) {
  const header = lines[index].match(/^(\s*Content-Security-Policy\s*:\s*)(.*)$/i);
  if (!header) continue;
  const priorPattern = [...lines.slice(0, index)].reverse().find(line => line.trim() && !/^\s/.test(line))?.trim() || '';
  if (priorPattern.endsWith('doors98-v86-frame.html')) continue;
  const csp = header[2];
  const scriptSource = csp.match(/(?:^|;)\s*script-src\s+([^;]*)/i);
  if (!scriptSource) continue;
  const existing = scriptSource[1].trim().split(/\s+/);
  const next = [...new Set([...existing, preRewriteWorkerBootstrapHash])].join(' ');
  lines[index] = header[1] + csp.replace(scriptSource[0], scriptSource[0].replace(scriptSource[1], next));
  updatedScriptPolicies += 1;
}
if (!updatedScriptPolicies) throw new Error('No response CSP script-src directive received the nested-site worker hash.');
await writeFile(headersPath, lines.join('\n'), 'utf8');

// The root-mounted Pages alias uses /speculationrules.json, but the primary
// custom domain is mounted below /curioid/. Preserve a prefix-specific
// response-header override so the edge Worker can select the right file when
// applying policy to the original (unmapped) request path.
const prefixHeaderPattern = '/curioid/*';
const prefixHeaderIndexes = [];
for (let index = 0; index < lines.length; index += 1) {
  if (lines[index].trim() === prefixHeaderPattern && !/^\s/.test(lines[index])) {
    prefixHeaderIndexes.push(index);
  }
}
let prefixHeaderIndex = prefixHeaderIndexes.length ? prefixHeaderIndexes.at(-1) : -1;
if (prefixHeaderIndex < 0) {
  if (lines.length && lines.at(-1).trim()) lines.push('');
  lines.push(prefixHeaderPattern);
  prefixHeaderIndex = lines.length - 1;
}
let prefixHeaderEnd = prefixHeaderIndex + 1;
while (prefixHeaderEnd < lines.length && /^\s/.test(lines[prefixHeaderEnd])) prefixHeaderEnd += 1;
const existingSpeculationIndex = lines.findIndex((line, index) =>
  index > prefixHeaderIndex && index < prefixHeaderEnd && /^\s*Speculation-Rules\s*:/i.test(line),
);
const speculationHeader = '  Speculation-Rules: "/curioid/speculationrules.json"';
if (existingSpeculationIndex >= 0) {
  lines[existingSpeculationIndex] = speculationHeader;
} else {
  lines.splice(prefixHeaderEnd, 0, speculationHeader);
}
// The isolated Doors98 frame has a deliberately restrictive CSP. Keep the
// root Pages alias frame route equally restrictive, even though its legacy
// root rule may otherwise inherit the site's general self-only policy.
let doors98RestrictiveCsp = '';
let activeHeaderPattern = '';
for (const line of lines) {
  if (line.trim() && !/^\s/.test(line) && !line.trimStart().startsWith('#')) {
    activeHeaderPattern = line.trim();
    continue;
  }
  if (!activeHeaderPattern.endsWith('doors98-v86-frame.html')) continue;
  const header = line.match(/^\s*Content-Security-Policy\s*:\s*(.*)$/i);
  if (header && /(?:^|;)\s*default-src\s+'none'(?:\s|;|$)/i.test(header[1])) {
    doors98RestrictiveCsp = header[1].trim();
  }
}
if (!doors98RestrictiveCsp) {
  throw new Error('The restrictive Doors98 isolated-frame CSP was not found while rebuilding the Pages root policy.');
}
if (lines.length && lines.at(-1).trim()) lines.push('');
const doors98RootRuleIndex = lines.length;
lines.push(
  '/doors98-v86-frame.html',
  '  ! Content-Security-Policy',
  '  Content-Security-Policy: ' + doors98RestrictiveCsp,
);
if (lines[doors98RootRuleIndex]?.trim() !== '/doors98-v86-frame.html' ||
    !lines.slice(doors98RootRuleIndex + 1, doors98RootRuleIndex + 3)
      .some(line => /Content-Security-Policy:\s*default-src\s+'none'/i.test(line))) {
  throw new Error('The root Pages alias did not retain the restrictive Doors98 isolated-frame policy.');
}

await writeFile(headersPath, lines.join('\n'), 'utf8');

// Assert that the custom-domain prefix override survives every later transform.
const prefixSection = lines.findIndex((line, index) =>
  index === prefixHeaderIndex && line.trim() === prefixHeaderPattern && !/^\s/.test(line),
);
if (prefixSection < 0 ||
    !lines.slice(prefixSection + 1).some(line =>
      /^\s*Speculation-Rules\s*:\s*["']\/curioid\/speculationrules\.json["']\s*$/i.test(line))) {
  throw new Error('The custom-domain /curioid/* Speculation-Rules override was not preserved.');
}
console.log('Preserved the nested-site service-worker bootstrap hash across ' + updatedScriptPolicies + ' Pages response policies: ' + preRewriteWorkerBootstrapHash + '.');

// Redirect bookmarks from the former nested route to the new root-based route tree.
const redirectsPath = path.join(dist, '_redirects');
let redirects = '';
try { redirects = await readFile(redirectsPath, 'utf8'); } catch {}
const rules = redirects.split(/\r?\n/).filter((line) => line.trim());
for (const rule of ['/curioid / 301', '/curioid/* /:splat 301']) {
  if (!rules.includes(rule)) rules.push(rule);
}
await writeFile(redirectsPath, rules.join('\n') + '\n', 'utf8');

// Assert that no root-relative reference still contains the duplicated prefix.
const stale = [];
for (const file of textFiles) {
  const content = await readFile(file.absolute, 'utf8');
  const staleCheckContent = file.relative === '_headers'
    ? content
      .replace(/^\/curioid\/\*\s*$/m, '')
      .replace(/^\s*Speculation-Rules:\s*["']\/curioid\/speculationrules\.json["']\s*$/gim, '')
    : content;
  if (file.relative !== '_redirects' && rootPrefix.test(staleCheckContent)) stale.push(file.relative);
  rootPrefix.lastIndex = 0;
}
if (stale.length) throw new Error('Old root-relative /curioid paths remain in: ' + stale.slice(0, 12).join(', '));

const rootHomepage = await readFile(path.join(dist, 'index.html'), 'utf8');
 if (!/rel=["']canonical["']\s+href=["']https:\/\/curioid\.pages\.dev\//i.test(rootHomepage)) {
   throw new Error('Pages-root homepage canonical URL must be https://curioid.pages.dev/.');
 }
 if (/rel=["']canonical["'][^>]*href=["']https:\/\/stelioswinters\.com\/curioid/i.test(rootHomepage)) {
   throw new Error('Legacy custom-domain canonical URL remains in the Pages-root homepage.');
 }
 const rootManifestPath = path.join(dist, 'manifest.webmanifest');
 const rootManifest = JSON.parse(await readFile(rootManifestPath, 'utf8'));
 rootManifest.start_url = '/';
 rootManifest.scope = '/';
 await writeFile(rootManifestPath, JSON.stringify(rootManifest, null, 2) + '\n', 'utf8');
 if (rootManifest.start_url !== '/' || rootManifest.scope !== '/') {
   throw new Error('PWA manifest must use start_url and scope at the Pages hostname root.');
 }
 const rootWorker = await readFile(path.join(dist, 'service-worker-current.js'), 'utf8');
 if (!/^const SCOPE_PATH = (["'])\/\1;$/m.test(rootWorker)) {
   throw new Error('The published service worker must be scoped at the Pages hostname root (/).');
 }
 console.log('Pages root rewrite complete: ' + rewrittenReferences + ' path references and ' + rewrittenOrigins + ' absolute-origin references rewritten across ' + rewrittenFiles + ' files; refreshed ' + refreshedIntegrity + ' SRI entries; regenerated ' + hashes.size + ' response-header CSP hashes; refreshed ' + refreshedMetaPolicies + ' page meta CSP policies; added legacy redirects.');

async function replaceAsync(source, pattern, replacer) {
  const matches = [...source.matchAll(pattern)];
  if (!matches.length) return source;
  let result = '';
  let cursor = 0;
  for (const match of matches) {
    result += source.slice(cursor, match.index);
    result += await replacer(match[0]);
    cursor = match.index + match[0].length;
  }
  return result + source.slice(cursor);
}
