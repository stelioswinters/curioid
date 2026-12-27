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
let rewrittenFiles = 0;
let rewrittenReferences = 0;
const htmlFiles = [];
const textFiles = [];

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
    let references = 0;
    const updated = original.replace(rootPrefix, (match, offset, source) => {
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

// The Health Check validates the primary custom-domain canonical path from the
// Pages hostname root. Keep that expected prefix as concatenated string parts:
// a literal "/curioid" would be rewritten to "/" by the Pages root transform.
const diagnosticHealthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
const diagnosticHealthSource = await readFile(diagnosticHealthPath, 'utf8');
const canonicalPathPrefixToken = "const canonicalPathPrefix = '/' + 'curioid' + '/';";
const canonicalPathPrefixCount = diagnosticHealthSource.split(canonicalPathPrefixToken).length - 1;
if (canonicalPathPrefixCount !== 3 ||
    !diagnosticHealthSource.includes('const expectedPath = canonicalPreviewOrigin') ||
    !diagnosticHealthSource.includes('const expectedCanonicalPath = canonicalPreviewOrigin') ||
    !diagnosticHealthSource.includes('const expectedSitePath = expectedSiteOrigin')) {
  throw new Error('Pages root rewrite damaged the canonical URL, SEO, or sitemap validation paths in the Health Check.');
}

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
const styleHashes = new Set();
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
  if (page.relative === 'apps/doors98/index.html') {
    currentPageHashes.add(sandboxRuntimeScriptHash);
    doors98SandboxPolicyUpdated = true;
  }
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attributes = match[1] || '';
    if (/\bsrc\s*=/i.test(attributes)) continue;
    const typeMatch = attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i);
    const type = typeMatch ? typeMatch[2].trim().toLowerCase() : '';
    if (type && !['module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'].includes(type)) continue;
    const hash = "'sha256-" + createHash('sha256').update(match[2], 'utf8').digest('base64') + "'";
    currentPageHashes.add(hash);
    hashes.add(hash);
  }
  const currentPageStyleHashes = new Set();
  for (const match of html.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi)) {
    const hash = "'sha256-" + createHash('sha256').update(match[2], 'utf8').digest('base64') + "'";
    currentPageStyleHashes.add(hash);
    styleHashes.add(hash);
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
    let nextPolicy = policy.replace(scriptSource[0], scriptSource[0].replace(scriptSource[1], nextScriptSource));
    const styleDirective = nextPolicy.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
    if (styleDirective) {
      const preservedStyleSources = styleDirective[1].trim().split(/\s+/)
        .filter((source) => source !== "'unsafe-inline'" && !/^'sha(?:256|384|512)-/i.test(source));
      const nextStyleSource = [...new Set([...preservedStyleSources, ...currentPageStyleHashes])].join(' ');
      nextPolicy = nextPolicy.replace(styleDirective[0], styleDirective[0].replace(styleDirective[1], nextStyleSource));
    } else {
      const styleFallback = nextPolicy.match(/(?:^|;)\s*style-src\s+([^;]*)/i);
      const fallbackSources = styleFallback
        ? styleFallback[1].trim().split(/\s+/).filter((source) => source !== "'unsafe-inline'" && !/^'sha(?:256|384|512)-/i.test(source))
        : ["'self'"];
      const nextStyleSource = [...new Set([...fallbackSources, ...currentPageStyleHashes])].join(' ');
      nextPolicy = nextPolicy.trimEnd() + '; style-src-elem ' + nextStyleSource;
    }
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
let cspIndex = -1;
for (let index = rootIndex + 1; index < lines.length && /^\s/.test(lines[index]); index += 1) {
  if (/^\s*Content-Security-Policy\s*:/i.test(lines[index])) { cspIndex = index; break; }
}
if (cspIndex < 0) throw new Error('Global Content-Security-Policy header is missing from Pages _headers.');
const cspPrefix = lines[cspIndex].match(/^\s*Content-Security-Policy\s*:\s*/i)?.[0] || '';
let csp = lines[cspIndex].slice(cspPrefix.length);
const scriptSource = csp.match(/(?:^|;)\s*script-src\s+([^;]*)/i);
if (!scriptSource) throw new Error('The Content-Security-Policy has no script-src directive.');
const preservedSources = scriptSource[1].trim().split(/\s+/).filter((source) => !/^'sha(?:256|384|512)-/i.test(source));
const nextScriptSource = [...new Set([...preservedSources, ...hashes])].join(' ');
csp = csp.replace(scriptSource[0], scriptSource[0].replace(scriptSource[1], nextScriptSource));
const styleSource = csp.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
if (!styleSource) throw new Error('The Content-Security-Policy has no style-src-elem directive.');
const preservedStyleSources = styleSource[1].trim().split(/\s+/)
  .filter((source) => source !== "'unsafe-inline'" && !/^'sha(?:256|384|512)-/i.test(source));
const nextStyleSource = [...new Set([...preservedStyleSources, ...styleHashes])].join(' ');
csp = csp.replace(styleSource[0], styleSource[0].replace(styleSource[1], nextStyleSource));
lines[cspIndex] = cspPrefix + csp;
await writeFile(headersPath, lines.join('\n'), 'utf8');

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
  if (file.relative !== '_redirects' && rootPrefix.test(content)) stale.push(file.relative);
  rootPrefix.lastIndex = 0;
}
if (stale.length) throw new Error('Old root-relative /curioid paths remain in: ' + stale.slice(0, 12).join(', '));

console.log('Pages root rewrite complete: ' + rewrittenReferences + ' references across ' + rewrittenFiles + ' files; refreshed ' + refreshedIntegrity + ' SRI entries; regenerated ' + hashes.size + ' script CSP hashes and ' + styleHashes.size + ' inline style CSP hashes; refreshed ' + refreshedMetaPolicies + ' page meta CSP policies; added legacy redirects.');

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
