#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const workerPath = path.join(dist, 'service-worker-current.js');
const cssPath = path.join(dist, 'homepage-refinement.css');
const homepageScriptPath = path.join(dist, 'homepage-refinement.js');

function replaceOnce(source, before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ': expected one exact match, found ' + count);
  return source.replace(before, after);
}
function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file, files);
    else if (entry.isFile()) files.push(file);
  }
  return files;
}
for (const file of [workerPath, cssPath, homepageScriptPath]) {
  if (!fs.existsSync(file)) throw new Error('Required live QoL output is missing: ' + file);
}

// Homepage refinements: retire only the obsolete Pages-hosted /curioid/ worker.
// This does not delete Cache Storage or application data.
let homepageScript = fs.readFileSync(homepageScriptPath, 'utf8');
if (!homepageScript.includes('CURIOID_LEGACY_PAGES_SCOPE_CLEANUP_V1')) {
  homepageScript += [
    '',
    ';(() => {',
    "  const marker = 'CURIOID_LEGACY_PAGES_SCOPE_CLEANUP_V1';",
    '  if (window[marker]) return;',
    '  Object.defineProperty(window, marker, { value: true });',
    "  if (location.hostname !== 'curioid.pages.dev' || location.pathname !== '/') return;",
    "  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistrations) return;",
    '  navigator.serviceWorker.getRegistrations().then(registrations => {',
    '    const obsolete = registrations.filter(registration => {',
    '      try {',
    '        const scope = new URL(registration.scope);',
    "        return scope.origin === location.origin && scope.pathname === '/curioid/';",
    '      } catch { return false; }',
    '    });',
    '    return Promise.all(obsolete.map(registration => registration.unregister().catch(() => false)));',
    '  }).catch(() => {});',
    '})();',
    ''
  ].join(String.fromCharCode(10));
  fs.writeFileSync(homepageScriptPath, homepageScript);
}

// The 17 reported catalogue links were 24px high. Give compact card links a
// 32px minimum while preserving their inline layout and existing typography.
const cssPatch = [
  '/* CURIOID live usability pass: make compact catalogue links comfortably tappable. */',
  '.workshop-links a,',
  '.mode-list a {',
  '  box-sizing: border-box;',
  '  display: inline-flex !important;',
  '  align-items: center;',
  '  justify-content: center;',
  '  min-height: 32px !important;',
  '  padding: 6px 10px !important;',
  '  line-height: 1.35;',
  '}',
  '',
  '/* Prevent the Stories editorial heading from overflowing its grid/flex track. */',
  '.stories-spotlight-heading,',
  '.stories-spotlight-heading > div,',
  '#stories-title {',
  '  min-width: 0;',
  '  max-width: 100%;',
  '}',
  '#stories-title {',
  '  display: block;',
  '  width: 100%;',
  '  white-space: normal;',
  '  overflow: visible;',
  '  overflow-wrap: anywhere;',
  '  line-height: 1.15;',
  '  text-wrap: balance;',
  '}',
  ''
].join('\n');
let css = fs.readFileSync(cssPath, 'utf8');
if (!css.includes('CURIOID live usability pass')) css += '\n' + cssPatch;
const wordmarkTargetCss = [
  '/* CURIOID_HEADER_WORDMARK_LINK_TARGET_V1 */',
  '.topbar-identity{flex:0 0 auto!important;flex-basis:auto!important;width:max-content!important;max-width:max-content!important;min-width:0!important;color:var(--ink-muted)!important}',
  '.topbar-identity:hover{color:inherit!important}',
  '.topbar-identity-link{display:inline-flex!important;align-items:center;flex:0 0 auto!important;width:max-content!important;max-width:max-content!important;min-width:0!important;color:inherit!important;text-decoration:none!important;white-space:nowrap;cursor:pointer}',
  '.topbar-identity-link:hover{color:var(--acid)!important}',
].join('\n') + '\n';
if (!css.includes('CURIOID_HEADER_WORDMARK_LINK_TARGET_V1')) css += '\n' + wordmarkTargetCss;
const sidebarWordmarkTargetCss = [
  '/* CURIOID_SIDEBAR_BRAND_WORD_ONLY_V1 */',
  '.sidebar-brand{min-width:0!important}',
  '.sidebar-brand-link{display:inline-flex!important;align-items:center;flex:0 0 auto!important;width:max-content!important;max-width:max-content!important;min-width:0!important;color:inherit!important;text-decoration:none!important;white-space:nowrap;cursor:pointer}',
  '.sidebar-brand-link:hover{color:inherit!important}',
  '.sidebar-brand-link:hover .brand-period{color:var(--acid)!important}',
  '.sidebar-brand-link:focus-visible{outline:2px solid var(--acid);outline-offset:3px;border-radius:3px}',
].join('\n') + '\n';
if (!css.includes('CURIOID_SIDEBAR_BRAND_WORD_ONLY_V1')) css += '\n' + sidebarWordmarkTargetCss;
fs.writeFileSync(cssPath, css, 'utf8');

// Espen Pro: prevent the desktop action bar from wrapping before fonts and
// responsive measurements settle. One fixed row with horizontal overflow keeps
// the workspace below it at a stable Y position; tablet/mobile keep two rows.
{
  const espenCssPath = path.join(dist, 'espen-pro', 'espen-pro.css');
  if (fs.existsSync(espenCssPath)) {
    const marker = 'CURIOID_ESPEN_PRO_DESKTOP_HEADER_STABILITY_V1';
    let espenCss = fs.readFileSync(espenCssPath, 'utf8');
    if (!espenCss.includes(marker)) {
      espenCss += [
        '',
        '/* ' + marker + ' */',
        '.topbar{flex-wrap:nowrap!important;align-items:center;min-height:54px;gap:10px;}',
        '.topbar .brand{flex:1 1 auto;min-width:0;width:auto;white-space:nowrap;overflow:hidden;}',
        '.topbar .actions{flex:0 1 580px;width:580px;min-width:0;max-width:min(580px,calc(100% - 220px));min-height:36px;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;white-space:nowrap;overscroll-behavior-x:contain;scrollbar-width:thin;-webkit-overflow-scrolling:touch;}',
        '.topbar .actions>:is(button,select){flex:0 0 auto;white-space:nowrap;}',
        '@media(max-width:1000px){.topbar{flex-wrap:wrap!important;align-items:flex-start;}.topbar .brand{flex:1 1 100%;width:100%;overflow:visible;flex-wrap:wrap;}.topbar .actions{flex:1 1 100%;width:100%;max-width:100%;justify-content:flex-start;}}',
        '',
      ].join('\n');
      fs.writeFileSync(espenCssPath, espenCss, 'utf8');
    }
  }
}


// Version the stylesheet after every output mutation so browsers and the
// service worker cannot keep an earlier homepage click-target rule.
const homepageIndexPath = path.join(dist, 'index.html');
let homepageHtml = fs.readFileSync(homepageIndexPath, 'utf8');
const cssVersion = createHash('sha256').update(css, 'utf8').digest('hex').slice(0, 16);
const cssHrefPattern = /(href=["'])([^"']*\/homepage-refinement\.css)(?:\?v=[^"']*)?(["'])/i;
if (!cssHrefPattern.test(homepageHtml)) throw new Error('Homepage refinement stylesheet URL is missing from index.html.');
homepageHtml = homepageHtml.replace(cssHrefPattern, (whole, prefix, asset, suffix) =>
  prefix + asset + '?v=' + cssVersion + suffix);

// The sidebar creator destination remains exactly as recovered from the
// legacy source. Only its visible and accessible label changes.
const personalLinkPattern = /<a\b[^>]*class=["'][^"']*\bsidebar-personal-link\b[^"']*["'][^>]*>[\s\S]*?<\/a>/gi;
let personalLinkCount = 0;
homepageHtml = homepageHtml.replace(personalLinkPattern, anchor => {
  personalLinkCount += 1;
  const opening = anchor.match(/^<a\b[^>]*>/i)?.[0];
  const href = opening?.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
  if (href !== 'https://swinters.pages.dev/') {
    throw new Error('The original creator destination changed unexpectedly: ' + String(href));
  }
  const closingIndex = anchor.toLowerCase().lastIndexOf('</a>');
  const inner = anchor.slice(opening.length, closingIndex);
  const externalIcon = inner.match(/<span\b(?=[^>]*\baria-hidden=["']true["'])[^>]*>[\s\S]*?<\/span>/i)?.[0] || '';
  const nextOpening = opening.replace(/\baria-label\s*=\s*(["']).*?\1/i, 'aria-label="Visit the Creator."');
  return nextOpening + 'Visit the Creator.' + (externalIcon ? ' ' + externalIcon : '') + '</a>';
});
if (personalLinkCount !== 1) throw new Error('Expected exactly one sidebar creator link on the homepage, found ' + personalLinkCount + '.');

// Keep the brand text clickable, but move every other part of the old
// wide anchor (indicator, spacer and other decorative content) outside it.
if (!homepageHtml.includes('data-curioid-wordmark-link-target="v1"')) {
  const topbarPattern = /<a\b([^>]*\bclass=["'][^"']*\btopbar-identity\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const topbarMatches = [...homepageHtml.matchAll(topbarPattern)];
  if (topbarMatches.length !== 1) {
    throw new Error('Expected one topbar wordmark anchor to narrow, found ' + topbarMatches.length + '.');
  }
  const match = topbarMatches[0];
  const opening = '<a' + match[1] + '>';
  const href = opening.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
  let destinationPath = '';
  try { destinationPath = new URL(href || '', 'https://stelioswinters.com').pathname.replace(/\/+$/, ''); } catch {}
  // The primary host mounts CURIOID under /curioid/, while the Pages alias
  // publishes the same site at /. Both are valid build targets; the browser
  // acceptance test verifies the link matches the active deployment base URL.
  if (!href || !['', '/curioid'].includes(destinationPath)) {
    throw new Error('Topbar wordmark does not point to the CURIOID homepage: ' + String(href));
  }

  const inner = match[2];
  const indicator = inner.match(/<span\b[^>]*class=["'][^"']*\btopbar-indicator\b[^"']*["'][^>]*>[\s\S]*?<\/span>/i)?.[0] || '';
  const decodeText = value => value
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  const word = [...inner.matchAll(/<span\b[^>]*>[\s\S]*?<\/span>/gi)]
    .map(item => item[0])
    .find(item => decodeText(item).toUpperCase() === 'CURIOID') || '<span>CURIOID</span>';
  if (!decodeText(inner).toUpperCase().includes('CURIOID')) {
    throw new Error('Topbar wordmark does not contain the visible CURIOID word.');
  }

  const indicatorTag = indicator.replace(/^<span\b([^>]*)>/i, (tag, attrs) =>
    /\baria-hidden\s*=/.test(attrs) ? tag : '<span' + attrs + ' aria-hidden="true">');
  const next = '<div class="topbar-identity" data-curioid-wordmark-link-target="v1">' +
    (indicatorTag ? indicatorTag : '') +
    '<a class="topbar-identity-link" href="' + href +
    '" aria-label="CURIOID home">' + word + '</a></div>';
  homepageHtml = homepageHtml.slice(0, match.index) + next +
    homepageHtml.slice(match.index + match[0].length);
}
// Narrow the prominent sidebar logo as well: the eye stays decorative,
// while only the actual CURIOID. wordmark is a link to the homepage.
if (!homepageHtml.includes('data-curioid-sidebar-brand-target="v1"')) {
  const sidebarPattern = /<a\b([^>]*\bclass=["'][^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const sidebarMatches = [...homepageHtml.matchAll(sidebarPattern)]
    .filter(match => (match[1].match(/\bclass=["']([^"']*)["']/i)?.[1] || '')
      .split(/\s+/).includes('sidebar-brand'));
  if (sidebarMatches.length !== 1) {
    throw new Error('Expected exactly one sidebar brand anchor to narrow, found ' + sidebarMatches.length + '.');
  }
  const match = sidebarMatches[0];
  const opening = '<a' + match[1] + '>';
  const href = opening.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
  let destinationPath = '';
  try { destinationPath = new URL(href || '', 'https://stelioswinters.com').pathname.replace(/\/+$/, ''); } catch {}
  if (!href || !['', '/curioid'].includes(destinationPath)) {
    throw new Error('Sidebar brand does not point to the CURIOID homepage: ' + String(href));
  }
  const inner = match[2];
  const logo = inner.match(/<img\b[^>]*>/i)?.[0] || '';
  const wordMarkup = inner.replace(logo, '').trim();
  const wordText = wordMarkup
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/\s+/g, '')
    .trim();
  if (!logo || wordText !== 'CURIOID.') {
    throw new Error('Sidebar brand did not contain the expected decorative logo and CURIOID. wordmark: ' + wordText);
  }
  const next = '<div class="sidebar-brand" data-curioid-sidebar-brand-target="v1">' +
    logo + '<a class="sidebar-brand-link" href="' + href +
    '" aria-label="CURIOID home">' + wordMarkup + '</a></div>';
  homepageHtml = homepageHtml.slice(0, match.index) + next +
    homepageHtml.slice(match.index + match[0].length);
}
const broadWordmarkAnchor = [...homepageHtml.matchAll(/<a\b[^>]*\bclass=["']([^"']*)["'][^>]*>/gi)]
  .some(match => match[1].split(/\s+/).includes('topbar-identity'));
if (broadWordmarkAnchor) {
  throw new Error('Topbar still has a broad wordmark anchor after click-target repair.');
}
if (!homepageHtml.includes('class="topbar-identity-link"') ||
    !homepageHtml.includes('data-curioid-wordmark-link-target="v1"') ||
    !homepageHtml.includes('class="sidebar-brand-link"') ||
    !homepageHtml.includes('data-curioid-sidebar-brand-target="v1"') ||
    !homepageHtml.includes('Visit the Creator.')) {
  throw new Error('Homepage click-target or creator-label repair did not persist.');
}
const sidebarAnchorTags = [...homepageHtml.matchAll(/<a\b[^>]*\bclass=["']([^"']*)["'][^>]*>/gi)];
if (sidebarAnchorTags.some(match => match[1].split(/\s+/).includes('sidebar-brand'))) {
  throw new Error('Sidebar logo wrapper remains clickable outside the word-only link.');
}
fs.writeFileSync(homepageIndexPath, homepageHtml, 'utf8');

// Supply the speculation-rules resource requested by the published response
// header. Heavy standalone apps are excluded from speculative prefetching.
// This valid empty ruleset removes the missing-resource error without
// risking broad prefetches across the two different production URL prefixes.
const speculationRules = { prefetch: [] };
const speculationJson = JSON.stringify(speculationRules, null, 2) + '\n';
for (const relativePath of ['speculationrules.json', 'curioid/speculationrules.json']) {
  const output = path.join(dist, relativePath);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, speculationJson, 'utf8');
}
const headersPath = path.join(dist, '_headers');
let headersText = fs.readFileSync(headersPath, 'utf8');
function addSpeculationHeaderRule(pattern) {
  const lines = headersText.split(/\r?\n/);
  const sections = [];
  let active = null;
  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].trim() || lines[index].trimStart().startsWith('#')) continue;
    if (!/^\s/.test(lines[index])) {
      if (active) active.end = index;
      active = { pattern: lines[index].trim(), start: index, end: lines.length };
      sections.push(active);
    }
  }
  const section = sections.filter(item => item.pattern === pattern).slice(-1)[0];
  if (section) {
    const required = {
      'Content-Type': 'application/speculationrules+json',
      'Cache-Control': 'public, max-age=300',
    };
    for (const [name, value] of Object.entries(required)) {
      const currentIndex = lines.findIndex((line, index) =>
        index > section.start && index < section.end && new RegExp('^\\s*' + name + '\\s*:', 'i').test(line));
      if (currentIndex >= 0) lines[currentIndex] = '  ' + name + ': ' + value;
      else lines.splice(section.end++, 0, '  ' + name + ': ' + value);
    }
  } else {
    if (lines.length && lines[lines.length - 1].trim()) lines.push('');
    lines.push(pattern, '  Content-Type: application/speculationrules+json', '  Cache-Control: public, max-age=300');
  }
  headersText = lines.join('\n');
}
addSpeculationHeaderRule('/speculationrules.json');
addSpeculationHeaderRule('/curioid/speculationrules.json');
fs.writeFileSync(headersPath, headersText, 'utf8');
for (const relativePath of ['speculationrules.json', 'curioid/speculationrules.json']) {
  if (!fs.statSync(path.join(dist, relativePath)).size) throw new Error('Speculation rules asset is empty: ' + relativePath);
}

// Cache versioned static assets first, while keeping HTML navigations
// network-first. The cache key is derived from all shipped JS/CSS/fonts so a
// future code change invalidates stable filenames automatically.
let worker = fs.readFileSync(workerPath, 'utf8');
if (worker.includes('CURIOID_CACHE_FIRST_STATIC_V1')) throw new Error('Live QoL service-worker patch is already present.');
worker = replaceOnce(
  worker,
  "const CACHEABLE_DESTINATIONS = new Set(['document', 'script', 'style', 'worker', 'sharedworker', 'font', 'image']);",
  "const CACHEABLE_DESTINATIONS = new Set(['document', 'script', 'style', 'worker', 'sharedworker', 'font', 'image']);\nconst CACHE_FIRST_DESTINATIONS = new Set(['script', 'style', 'worker', 'sharedworker', 'font']);",
  'cacheable destination policy'
);
worker = replaceOnce(
  worker,
  "  if (url.search || url.hash || request.headers.has('range')) return false;",
  "  if (url.hash || request.headers.has('range')) return false;\n  if (url.search && (!CACHE_FIRST_DESTINATIONS.has(request.destination) || !/(?:^|[?&])(?:v|version|release|rev|hash)=/i.test(url.search))) return false;",
  'versioned static asset cache policy'
);
worker = replaceOnce(worker, "  SCOPE_PATH + 'site-control-panel.js',\n", "", 'lazy Control Panel shell precache entry');
worker = replaceOnce(worker, "  SCOPE_PATH + 'runtime/diagnostics/health-check.js',\n", "", 'lazy Health Check shell precache entry');
worker = replaceOnce(
  worker,
  "      if (!isInScope(url) || url.search) continue;",
  "      if (!isInScope(url)) continue;",
  'versioned homepage stylesheet precache'
);
const fetchAnchor = "    const cache = await caches.open(CACHE_NAME);\n    try {\n      const response = await fetch(request);";
const cacheFirstFetch = "    const cache = await caches.open(CACHE_NAME);\n    // CURIOID_CACHE_FIRST_STATIC_V1: content-versioned scripts, styles and fonts can be served locally on repeat visits.\n    if (CACHE_FIRST_DESTINATIONS.has(request.destination)) {\n      try { const cached = await cache.match(request); if (cached) return cached; } catch { }\n    }\n    try {\n      const response = await fetch(request);";
worker = replaceOnce(worker, fetchAnchor, cacheFirstFetch, 'cache-first static asset fetch path');

const staticExtensions = new Set(['.js', '.mjs', '.css', '.woff', '.woff2', '.ttf', '.otf']);
const staticFiles = walk(dist)
  .filter(file => staticExtensions.has(path.extname(file).toLowerCase()))
  .filter(file => path.resolve(file) !== path.resolve(workerPath))
  .sort();
const fingerprint = createHash('sha256');
for (const file of staticFiles) {
  fingerprint.update(path.relative(dist, file).split(path.sep).join('/'));
  fingerprint.update('\0');
  fingerprint.update(fs.readFileSync(file));
  fingerprint.update('\0');
}
const revision = fingerprint.digest('hex').slice(0, 16);
const oldCacheMatch = worker.match(/const CACHE_NAME\s*=\s*(['"])curioid-v2-runtime-shell-[^'"]+\1;/);
if (!oldCacheMatch) throw new Error('Could not identify the runtime-shell cache name.');
const cacheName = 'curioid-v2-runtime-shell-' + revision;
worker = worker.replace(oldCacheMatch[0], "const CACHE_NAME = '" + cacheName + "';");
const activationAnchor = "    const names = await caches.keys();\n    await Promise.all(names.filter(name => OBSOLETE_CACHE_NAMES.has(name)).map(name => caches.delete(name)));";
const activationCleanup = "    const names = await caches.keys();\n    await Promise.all(names.filter(name => name.startsWith('curioid-v2-runtime-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));\n    await Promise.all(names.filter(name => OBSOLETE_CACHE_NAMES.has(name) && !name.startsWith('curioid-v2-runtime-shell-')).map(name => caches.delete(name)));";
worker = replaceOnce(worker, activationAnchor, activationCleanup, 'retire only obsolete CURIOID runtime-shell caches');
if (!worker.includes('CACHE_FIRST_DESTINATIONS.has(request.destination)') || !worker.includes(cacheName)) throw new Error('Static cache strategy or content-derived cache version did not apply.');
const shellBlock = worker.match(/const SHELL_ASSETS\s*=\s*\[([\s\S]*?)\];/)?.[0] || '';
if (/site-control-panel\.js|runtime\/diagnostics\/health-check\.js/.test(shellBlock)) throw new Error('Expert-only diagnostic assets remain in the offline shell.');
fs.writeFileSync(workerPath, worker);
console.log('Live QoL service-worker strategy applied; runtime cache revision ' + revision + '.');


// Focused accessibility repairs from the 58-app Chromium/axe audit.
function editOutput(relative, transform, label) {
  const file = path.join(dist, relative);
  if (!fs.existsSync(file)) throw new Error('Accessibility patch target is missing (' + label + '): ' + relative);
  const before = fs.readFileSync(file, 'utf8');
  const after = transform(before);
  if (typeof after !== 'string') throw new Error('Accessibility patch did not return text: ' + label);
  if (after !== before) fs.writeFileSync(file, after, 'utf8');
}
function replaceExact(source, before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ': expected one exact match, found ' + count);
  return source.replace(before, after);
}
function injectAppStyle(relative, cssText) {
  editOutput(relative, html => {
    const marker = 'curioid-a11y-' + relative.replace(/[^a-z0-9]+/gi, '-');
    const opening = '<style id="' + marker + '">';
    const existingIndex = html.indexOf(opening);
    if (existingIndex >= 0) {
      const contentStart = existingIndex + opening.length;
      const styleEnd = html.indexOf('</style>', contentStart);
      if (styleEnd < 0) throw new Error('Existing accessibility style is malformed: ' + relative);
      const existingCss = html.slice(contentStart, styleEnd);
      const additions = String(cssText || '').split(/\n/).map(rule => rule.trim()).filter(rule => rule && !existingCss.includes(rule));
      return additions.length ? html.slice(0, styleEnd) + '\n' + additions.join('\n') + html.slice(styleEnd) : html;
    }
    if (!html.includes('</head>')) throw new Error('Cannot add accessibility CSS without </head>: ' + relative);
    const style = opening + '.curioid-a11y-title{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}\n' + cssText + '\n</style>';
    return html.replace('</head>', style + '</head>');
  }, 'inject app accessibility CSS');
}
// Harden static diagnostic reads against transient edge/cache failures. These
// are version-pinned same-origin assets, so a normal browser-cache read is safe;
// retry transient network/429/5xx failures once through a cache reload. Persistent
// failures remain failures and are still surfaced by the Health Check.
editOutput('runtime/diagnostics/health-check.js', source => {
  const marker = "  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));";
  const helper = marker + `
  const fetchDiagnosticAsset = async input => {
    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(input, {
          cache: attempt === 0 ? 'default' : 'reload',
          credentials: 'same-origin',
          redirect: 'follow',
          signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS)
        });
        if ((response.status === 408 || response.status === 429 || response.status >= 500) && attempt < 2) {
          try { await response.body?.cancel(); } catch { }
          await sleep(250 * (attempt + 1));
          continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        if (attempt === 2) throw error;
        await sleep(250 * (attempt + 1));
      }
    }
    throw lastError || new Error('Diagnostic asset request failed after bounded retries.');
  };`;
  if (source.includes('const fetchDiagnosticAsset = async input =>')) {
    return source;
  }
  let next = replaceExact(source, marker, helper, 'install bounded diagnostic asset fetch');
  const replacements = [
    {
      pattern: /await fetch\(\s*url\.href\s*,\s*\{\s*cache\s*:\s*['"](?:no-store|force-cache)['"]\s*,\s*credentials\s*:\s*['"]same-origin['"]\s*,\s*redirect\s*:\s*['"]follow['"]\s*,\s*signal\s*:\s*AbortSignal\.timeout\(\s*ROUTE_TIMEOUT_MS\s*\)\s*\}\s*\)/g,
      after: "await fetchDiagnosticAsset(url.href)",
      count: 1,
      label: 'Control Panel and Health Check loader fetch'
    },
    {
      before: "manifestResponse = await fetch(manifestUrl, { cache: 'no-store', credentials: 'same-origin' });",
      after: "manifestResponse = await fetchDiagnosticAsset(manifestUrl);",
      count: 1,
      label: 'app thumbnail manifest fetch'
    },
    {
      before: "await fetch(link.href, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) })",
      after: "await fetchDiagnosticAsset(link.href)",
      count: 2,
      label: 'PWA manifest fetch'
    },
    {
      before: "await fetch(url, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) })",
      after: "await fetchDiagnosticAsset(url)",
      count: 1,
      label: 'PWA raster icon fetch'
    }
  ];
  for (const item of replacements) {
    const found = item.pattern
      ? [...next.matchAll(item.pattern)].length
      : next.split(item.before).length - 1;
    if (found !== item.count) throw new Error(item.label + ': expected ' + item.count + ' exact fetch call(s), found ' + found);
    next = item.pattern
      ? next.replace(item.pattern, item.after)
      : next.split(item.before).join(item.after);
  }
  console.log('Health Check static asset probes now use browser-cache-first bounded retries; persistent errors remain visible.');
  return next;
}, 'resilient Health Check static asset probes');

function addHiddenHeading(relative, title, mainClass) {
  editOutput(relative, html => {
    if (/<h1(?:\s|>)/i.test(html)) return html;
    const open = '<main class="' + mainClass + '"';
    const index = html.indexOf(open);
    if (index < 0) throw new Error('Expected main landmark not found for hidden heading: ' + relative);
    const close = html.indexOf('>', index);
    if (close < 0) throw new Error('Malformed main landmark: ' + relative);
    return html.slice(0, close + 1) + '<h1 class="curioid-a11y-title">' + title + '</h1>' + html.slice(close + 1);
  }, 'add semantic page heading');
}

editOutput('apps/doors98/index.html', html =>
  replaceExact(html,
    '<input type="file" data-sandbox-import-file data-sandbox-builder-control accept=".curioid-sandbox.json,application/json" hidden',
    '<input type="file" data-sandbox-import-file data-sandbox-builder-control accept=".curioid-sandbox.json,application/json" aria-label="Import a Sandbox workspace JSON file" hidden',
    'label the hidden Sandbox import input'
  ), 'label the Sandbox import file input');
injectAppStyle('apps/doors98/index.html', [
  '.sandbox-document-picker,.sandbox-title-field,.sandbox-editor{color:#4d5e51!important}',
  '.sandbox-document-picker select{min-height:28px!important}',
  '.sandbox-title-field input,.sandbox-editor textarea{color:#26352b!important}'
].join('\n'));

injectAppStyle('apps/echonoise/index.html', [
  '.echo-piano-steps{gap:8px!important}',
  '.echo-piano-cell{box-sizing:border-box!important;height:28px!important;min-height:28px!important}',
  '.echo-piano-row{margin-bottom:8px!important}',
  'input[type="range"]{min-height:24px!important;height:24px!important}',
  'input[type="checkbox"]{width:20px!important;height:20px!important}'
].join('\n'));

editOutput('apps/contact-sheet/index.html', html =>
  replaceExact(html, '<div class="contact-file-list" data-contact-list aria-label="Selected images"',
    '<div class="contact-file-list" data-contact-list role="group" aria-label="Selected images"',
    'give the Contact Sheet file list a group role'), 'Contact Sheet list semantics');

// The generated template escapes quotes twice. Build the literal safely.
const singleSlash = String.fromCharCode(92);
const escapedQuote = singleSlash + '"';
editOutput('generated/aether-markup.js', source => {
  let next = replaceExact(source,
    '<main class=' + escapedQuote + 'aether-stage' + escapedQuote + ' data-a-stage',
    '<section class=' + escapedQuote + 'aether-stage' + escapedQuote + ' data-a-stage',
    'Aether stage main opening');
  const closeBefore = '</main>' + singleSlash + 'n        <aside class=' + escapedQuote + 'aether-inspector' + escapedQuote;
  const closeAfter = '</section>' + singleSlash + 'n        <aside class=' + escapedQuote + 'aether-inspector' + escapedQuote;
  next = replaceExact(next, closeBefore, closeAfter, 'Aether stage main closing');
  return next;
}, 'Aether nested main landmark');
editOutput('apps/espen-pro/index.html', html => {
  let next = replaceExact(html, '<main class="stage-wrap">', '<section class="stage-wrap">', 'Espen stage opening');
  next = replaceExact(next, '</span></div></main><!-- Right Column', '</span></div></section><!-- Right Column', 'Espen stage closing');
  return next;
}, 'Espen Pro nested main landmark');
editOutput('generated/glitchyard-app.js', source => {
  let next = replaceExact(source, '<main class="dt-workspace">', '<section class="dt-workspace">', 'Glitchyard workspace opening');
  const tick = String.fromCharCode(96);
  const closeBefore = '</footer>\n        </main>\n      </div>\n    </div>' + tick + ';';
  const closeAfter = '</footer>\n        </section>\n      </div>\n    </div>' + tick + ';';
  next = replaceExact(next, closeBefore, closeAfter, 'Glitchyard workspace closing');
  next = replaceExact(next, '<h3>GLITCHYARD <small>DEV LAB</small></h3>', '<h2>GLITCHYARD <small>DEV LAB</small></h2>', 'Glitchyard app title heading level');
  next = next.replaceAll('<h4>', '<h3>').replaceAll('</h4>', '</h3>');
  next = next.replaceAll('<h4 data-dt-title>', '<h3 data-dt-title>');
  return next;
}, 'Glitchyard landmarks and heading hierarchy');

addHiddenHeading('apps/aether/index.html', 'Aether: Local Knowledge Workspace', 'aether-page');

addHiddenHeading('apps/espen-pro/index.html', 'Espen Pro: Video and Motion Studio', 'espen-page');
addHiddenHeading('apps/umbra/index.html', 'Umbra Studio: Local Image Workspace', 'umbra-page');
addHiddenHeading('apps/dark-looper/index.html', 'D4RK L00P3R: Generative Audio Studio', 'dark-looper-page');
for (const relative of ['apps/aether/index.html','apps/espen-pro/index.html','apps/umbra/index.html','apps/dark-looper/index.html']) {
  injectAppStyle(relative, '');
}
editOutput('generated/umbra-runtime.js', source =>
  replaceExact(source, '<h3 data-ua-title>', '<h2 data-ua-title>', 'Umbra app title heading level'), 'Umbra heading hierarchy');
editOutput('generated/strange-archives.js', source => {
  const marker = 'CURIOID_ARCHIVE_ASTRO_SCOPE_REPAIR_V1';
  if (source.includes(marker)) return source;
  const anchor = 'function node(tag, cls, value) {';
  if (source.split(anchor).length !== 2) throw new Error('Strange Archives node factory changed unexpectedly.');
  const createCount = source.split('document.createElement(').length - 1;
  if (createCount < 10) throw new Error('Strange Archives dynamic element creation set is unexpectedly small.');
  let next = source.replaceAll('document.createElement(', 'scopedElement(');
  const helper = [
    'function scopedElement(tag) {',
    '  const element = document.createElement(tag);',
    '  element.setAttribute("data-astro-cid-dblup5io", "");',
    '  return element;',
    '}',
    ''
  ].join('\n');
  next = next.replace(anchor, '/* ' + marker + ' */\n' + helper + anchor);
  if (!next.includes('element.setAttribute("data-astro-cid-dblup5io", "")') || !next.includes('const result = scopedElement(tag);')) {
    throw new Error('Strange Archives Astro scope repair was not applied to all dynamic nodes.');
  }
  return next;
}, 'Strange Archives dynamic Astro scope repair');
editOutput('apps/dark-looper/index.html', html => {
  let next = html.replace(/<h3(\s[^>]*)?>/g, match => match.replace(/^<h3/, '<h2')).replace(/<\/h3>/g, '</h2>');
  next = replaceExact(next,
    '<div aria-hidden="true" class="step-strip" id="stepStrip"',
    '<div role="group" aria-label="16-step sequencer" class="step-strip" id="stepStrip"',
    'expose the interactive Dark Looper sequencer to assistive technology');
  return next;
}, 'Dark Looper heading and sequencer accessibility');

// Face Machine's second-mouth SVG control was the only remaining undersized
// interactive target in the 58-app audit (58x14 CSS px). Add an invisible,
// pointer-active 96x72 SVG-unit hit area inside its existing labelled group.
// This remains >=24x24 CSS px at the mobile audit viewport while preserving
// the existing appearance and the group's established click/keyboard behaviour.
editOutput('games/creative-studios/web-experiments-category.js', source => {
  const marker = 'const editableSecondMouth = secondMouth ? ';
  const start = source.indexOf(marker);
  if (start < 0) throw new Error('Face Machine second-mouth template was not found in the optional category module.');
  const end = source.indexOf(';', start);
  if (end < 0) throw new Error('Face Machine second-mouth template did not terminate as expected.');
  const statement = source.slice(start, end + 1);
  if (!statement.includes("facePartAttrs(config,'mouth-2',secondMouthX,secondMouthY,'second mouth')")) {
    throw new Error('Face Machine second-mouth group signature changed: ' + statement.slice(0, 320));
  }
  if (statement.includes('face-edit-hit-area')) return source;
  const groupEnd = statement.indexOf('}>');
  if (groupEnd < 0) throw new Error('Face Machine second-mouth opening group could not be located: ' + statement.slice(0, 320));
  const hitArea = '<rect class="face-edit-hit-area" x="${n(secondMouthX - 48)}" y="${n(secondMouthY - 64)}" width="96" height="128" fill="transparent" pointer-events="all" aria-hidden="true"/>';
  const updatedStatement = statement.slice(0, groupEnd + 2) + hitArea + statement.slice(groupEnd + 2);
  return source.slice(0, start) + updatedStatement + source.slice(end + 1);
}, 'Face Machine second-mouth hit area');

editOutput('games/creative-studios/web-experiments-category.js', source => {
  const marker = 'const editableMouth = ';
  const start = source.indexOf(marker);
  if (start < 0) throw new Error('Face Machine primary mouth template was not found.');
  const end = source.indexOf(';', start);
  if (end < 0) throw new Error('Face Machine primary mouth template did not terminate as expected.');
  const statement = source.slice(start, end + 1);
  if (!statement.includes("facePartAttrs(config,'mouth',mouthX,mouthY,'mouth')")) {
    throw new Error('Face Machine primary mouth group signature changed: ' + statement.slice(0, 320));
  }
  if (statement.includes('face-edit-hit-area')) return source;
  const groupEnd = statement.indexOf('}>');
  if (groupEnd < 0) throw new Error('Face Machine primary mouth opening group could not be located.');
  const hitArea = '<rect class="face-edit-hit-area" x="${n(mouthX - 48)}" y="${n(mouthY - 64)}" width="96" height="128" fill="transparent" pointer-events="all" aria-hidden="true"/>';
  const updatedStatement = statement.slice(0, groupEnd + 2) + hitArea + statement.slice(groupEnd + 2);
  return source.slice(0, start) + updatedStatement + source.slice(end + 1);
}, 'Face Machine primary mouth hit area');

editOutput('games/creative-studios/web-experiments-category.js', source => {
  const marker = 'return \`<g ${facePartAttrs(config,key,ex,ey,';
  const start = source.indexOf(marker);
  if (start < 0) throw new Error('Face Machine eye target template was not found.');
  const groupEnd = source.indexOf('><g class="face-eye-motion"', start);
  if (groupEnd < 0) throw new Error('Face Machine eye group opener could not be located.');
  if (source.slice(start, groupEnd + 1).includes('face-edit-hit-area')) return source;
  const hitArea = '<rect class="face-edit-hit-area" x="${n(ex - 48)}" y="${n(ey - 64)}" width="96" height="128" fill="transparent" pointer-events="all" aria-hidden="true"/>';
  return source.slice(0, groupEnd + 1) + hitArea + source.slice(groupEnd + 1);
}, 'Face Machine eye hit areas');

// Use visible clip text first in the dynamic Espen Pro accessible name.
editOutput('espen-pro/espen-pro-app.js', source => {
  const start = "el.setAttribute('aria-label',";
  const first = source.indexOf(start);
  const second = first < 0 ? -1 : source.indexOf(start, first + start.length);
  if (first < 0 || second >= 0) throw new Error('Expected one Espen Pro clip accessible-name assignment.');
  const end = source.indexOf(');', first);
  if (end < 0) throw new Error('Espen Pro accessible-name assignment is malformed.');
  const before = source.slice(first, end + 2);
  if (!before.includes('c.title||c.kind') || !before.includes('fmtTime(c.start)')) {
    throw new Error('Espen Pro clip accessible-name assignment changed unexpectedly.');
  }
  const after = "el.title=(c.title||c.kind)+\", \"+fmtTime(c.start)+\" to \"+fmtTime(c.end)+\". Press Enter to select.\";"
  return source.slice(0, first) + after + source.slice(end + 2);
}, 'Espen Pro clip names');
editOutput('apps/vanta-deck/index.html', html => {
  const pattern = /aria-label="Clear VANTA DECK session data"([^>]*)>Clear Session<\/button>/;
  if (!pattern.test(html)) throw new Error('VANTA DECK Clear Session button was not found.');
  return html.replace(pattern, 'aria-label="Clear Session, clear VANTA DECK session data"$1>Clear Session</button>');
}, 'VANTA DECK accessible name');
editOutput('generated/umbra-runtime.js', source =>
  replaceExact(source, 'aria-label="Chromatic shift">⌁ RGB shift</button>',
    'aria-label="RGB shift, chromatic shift">⌁ RGB shift</button>',
    'include visible RGB shift label in its name'), 'Umbra tool accessible name');
editOutput('apps/room-remembers/index.html', html => {
  let changed = 0;
  const next = html.replace(/(<button\b[^>]*data-room-tile="(\d+)"[^>]*aria-label=")Room \d+(")/g, (_all, prefix, index, suffix) => {
    changed += 1;
    return prefix + String(Number(index) + 1).padStart(2, '0') + ', Room ' + (Number(index) + 1) + suffix;
  });
  if (changed !== 16) throw new Error('The Room Remembers accessible-name repair expected 16 room tiles, found ' + changed);
  return next;
}, 'Room Remembers tile names');
editOutput('generated/dream-index.js', source =>
  replaceExact(source,
    'button.setAttribute("aria-label", "Visit location " + (index + 1) + ": " + location.title);',
    'button.setAttribute("aria-label", String(index + 1).padStart(2, "0") + ", visit location " + (index + 1) + ": " + location.title);',
    'include the visible location number in Dream Index names'), 'Dream Index accessible names');

for (const relative of [
  'apps/atlas-unclaimed/index.html',
  'apps/museum-almost/index.html',
  'apps/missing-minutes/index.html',
  'apps/unreturned-doors/index.html',
  'apps/unbuilt-tomorrow/index.html'
]) {
  editOutput(relative, html => html
    .replace(/aria-label="Make (?:story|museum) text smaller"/g, 'aria-label="A−, make reading text smaller"')
    .replace(/aria-label="Make (?:story|museum) text larger"/g, 'aria-label="A+, make reading text larger"'),
  'archive reading control names');
}

const escapedPips = 'class=' + escapedQuote + 'pips' + escapedQuote + ' id=' + escapedQuote + 'hudLives' + escapedQuote;
editOutput('generated/threshold.js', source =>
  replaceExact(source, escapedPips,
    escapedPips + ' role=' + escapedQuote + 'status' + escapedQuote + ' aria-live=' + escapedQuote + 'polite' + escapedQuote,
    'make Threshold coherence a live status'), 'Threshold live status');
editOutput('generated/face-machine.js', source =>
  replaceExact(source,
    '<svg id="faceArt" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="img" aria-label="An uncanny ',
    '<svg id="faceArt" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="group" aria-label="Interactive face sculpture, an uncanny ',
    'allow Face Machine focusable editing controls inside an interactive group'), 'Face Machine nested controls');

// Contrast fixes for the exact audited surfaces, scoped to each affected app.
const footerContrastPages = [
  'apps/contact-sheet/index.html',
  'apps/idea-tumbler/index.html',
  'apps/sprite-sheet-studio/index.html',
  'apps/moth-census/index.html',
  'apps/borrowed-gravity/index.html',
  'apps/gravity-garden/index.html',
  'apps/impossible-objects/index.html',
  'apps/pendulum-choir/index.html',
  'apps/room-remembers/index.html',
  'apps/face-machine/index.html'
];
for (const relative of footerContrastPages) injectAppStyle(relative, 'footer>span{color:#9ba99c!important}');
injectAppStyle('apps/threshold/index.html', [
  'footer>span{color:#9ba9b8!important}',
  '.threshold-engine #thresholdNum,.threshold-engine .c-top{color:#aebdce!important}'
].join('\n'));
injectAppStyle('apps/dream-index/index.html', [
  'footer>span{color:#a5a3b2!important}',
  '.dream-map-heading>small{color:#aaa8b8!important}'
].join('\n'));
injectAppStyle('apps/one-button-ritual/index.html', [
  'footer>span{color:#9ba99c!important}',
  '.ritual-hint{color:#a4a69e!important}'
].join('\n'));
injectAppStyle('apps/glitchyard/index.html', [
  '[data-dt-result-count],.dt-result-pane>footer>span:nth-child(2){color:#a4b0bf!important}'
].join('\n'));

console.log('Accessibility repairs applied: labelled imports, safe piano-roll hit areas, aligned accessible names, valid landmarks, page headings and scoped WCAG contrast fixes.');



// Resolve the remaining audited accessibility issues in the rendered app output.
editOutput('apps/espen-pro/index.html', html => {
  let next = replaceExact(html,
    '<div id="effectGroups" class="effect-groups" aria-label="Drag and drop effect library">',
    '<div id="effectGroups" class="effect-groups" role="group" aria-label="Drag and drop effect library">',
    'make the Espen Pro effect library a named group');
  next = replaceExact(next,
    '<div class="tracks-scroll" id="tracksContainer">',
    '<div class="tracks-scroll" id="tracksContainer" tabindex="0" role="region" aria-label="Timeline tracks">',
    'make the Espen Pro timeline keyboard-scrollable');
  return next;
}, 'Espen Pro accessibility');

injectAppStyle('apps/doors98/index.html', [
  '.sandbox-preview-toolbar>span,.sandbox-safety-note{color:#35473b!important}',
  '.d98-taskbar-status,.d98-clock{color:#35473b!important}'
].join('\n'));
const doors98ContrastFix = '.d98-taskbar-status,.d98-clock{color:#35473b!important}';
const doors98Html = fs.readFileSync(path.join(dist, 'apps/doors98/index.html'), 'utf8');
if (!doors98Html.includes(doors98ContrastFix)) throw new Error('Doors98 taskbar and clock contrast repair was not applied to the production HTML.');

// CURIOID_SANDBOX_STATUS_CONTRAST_V1: this stylesheet is already linked by the
// shared app shell. Keep the fix external so strict style-src needs no new
// inline hash or unsafe-inline exception.
{
  const sharedCssPath = path.join(dist, 'curioid-accessibility-overrides.css');
  if (!fs.existsSync(sharedCssPath)) {
    throw new Error('The shared accessibility stylesheet is missing; cannot apply the Sandbox contrast repair safely.');
  }
  let sharedCss = fs.readFileSync(sharedCssPath, 'utf8');
  const marker = 'CURIOID_SANDBOX_STATUS_CONTRAST_V1';
  const rule = '/* ' + marker + ' */\\n.sandbox-status{color:#40584a!important}\\n';
  if (!sharedCss.includes(marker)) {
    sharedCss += (sharedCss.endsWith('\\n') ? '' : '\\n') + rule;
    fs.writeFileSync(sharedCssPath, sharedCss, 'utf8');
  }
  const bytes = fs.readFileSync(sharedCssPath);
  const htmlFiles = walk(dist).filter(file => /\\.html?$/i.test(file));
  let linkedPages = 0;
  let sriPinsRefreshed = 0;
  const refreshed = new Map();
  for (const file of htmlFiles) {
    const before = fs.readFileSync(file, 'utf8');
    const after = before.replace(/<link\\b[^>]*>/gi, tag => {
      const href = tag.match(/\\bhref\\s*=\\s*([\"'])(.*?)\\1/i)?.[2];
      if (!href) return tag;
      let pathname;
      try { pathname = new URL(href, 'https://curioid.invalid/').pathname; } catch { return tag; }
      if (!pathname.endsWith('/curioid-accessibility-overrides.css')) return tag;
      linkedPages += 1;
      const integrity = tag.match(/\\bintegrity\\s*=\\s*([\"'])(.*?)\\1/i);
      if (!integrity) return tag;
      const nextTokens = integrity[2].trim().split(/\\s+/).map(token => {
        const match = token.match(/^(sha256|sha384|sha512)-/);
        if (!match) return token;
        const algorithm = match[1];
        if (!refreshed.has(algorithm)) refreshed.set(algorithm, algorithm + '-' + createHash(algorithm).update(bytes).digest('base64'));
        return refreshed.get(algorithm);
      });
      sriPinsRefreshed += 1;
      return tag.replace(integrity[0], 'integrity="' + nextTokens.join(' ') + '"');
    });
    if (after !== before) fs.writeFileSync(file, after, 'utf8');
  }
  if (!linkedPages) {
    throw new Error('The shared accessibility stylesheet is not linked by any generated HTML page; refusing to publish an unused contrast repair.');
  }
  const verifiedCss = fs.readFileSync(sharedCssPath, 'utf8');
  if (!verifiedCss.includes('.sandbox-status{color:#40584a!important}')) {
    throw new Error('Sandbox status contrast rule did not persist in the shared stylesheet.');
  }
  console.log('Sandbox status contrast repaired in shared same-origin CSS; linked HTML references=' + linkedPages + ', SRI pins refreshed=' + sriPinsRefreshed + '.');
}

// Threshold uses a shadow root, so a page-level selector cannot reach its text.
editOutput('generated/threshold.js', source =>
  replaceExact(source, '--dim: #49525e;', '--dim: #a6b4c3;', 'raise Threshold dim-token contrast'),
  'Threshold shadow-root contrast');

// Keep the visible map-stop number in the content-derived accessible name.
editOutput('generated/dream-index.js', source => {
  let next = replaceExact(source,
    'button.setAttribute("aria-label", String(index + 1).padStart(2, "0") + ", visit location " + (index + 1) + ": " + location.title);\n\t\t\t\tbutton.setAttribute("aria-current", index === currentIndex ? "location" : "false");',
    'button.setAttribute("aria-current", index === currentIndex ? "location" : "false");',
    'use visible map-stop text as the accessible name');
  next = replaceExact(next,
    'number.textContent = String(index + 1).padStart(2, "0");\n\t\t\t\tbutton.append(number);',
    'number.textContent = String(index + 1).padStart(2, "0");\n\t\t\t\tconst accessibleName = document.createElement("span");\n\t\t\t\taccessibleName.className = "dream-visually-hidden";\n\t\t\t\taccessibleName.textContent = "Visit location " + (index + 1) + ": " + location.title;\n\t\t\t\tbutton.append(number, accessibleName);',
    'include the location description after the visible map-stop number');
  return next;
}, 'Dream Index accessible names');
injectAppStyle('apps/dream-index/index.html',
  '.dream-visually-hidden{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}');

// The first visible KINETA settings panel is a second-level section beneath
// the page H1; use H2 rather than jumping directly to H3.
editOutput('apps/kineta-hyperion/index.html', html =>
  replaceExact(html,
    '<div data-ksection="population">\n    <section class="kineta-panel"><h3>Creature population</h3>',
    '<div data-ksection="population">\n    <section class="kineta-panel"><h2>Creature population</h2>',
    'restore sequential heading hierarchy for the population section'),
  'KINETA population heading');

// Patch the actual compiled Astro Dream Index module. The standalone generated file
// is not consumed by this route, so target the unique bundle containing the stop builder.
{
  const oldName = 'r.setAttribute(\`aria-label\`,\`Visit location \`+(n+1)+\`: \`+t.title)';
  const newName = 'r.setAttribute(\`aria-label\`,String(n+1).padStart(2,\`0\`)+\`, visit location \`+(n+1)+\`: \`+t.title)';
  const candidates = walk(dist).filter(file => {
    if (!/\.m?js$/i.test(file)) return false;
    const source = fs.readFileSync(file, 'utf8');
    return source.includes(oldName) && source.includes('dream-map-stop');
  });
  if (candidates.length !== 1) {
    throw new Error('Expected one compiled Dream Index bundle for accessible stop-name repair; found ' + candidates.length);
  }
  const file = candidates[0];
  const relative = path.relative(dist, file).split(path.sep).join('/');
  editOutput(relative, source => replaceExact(
    source, oldName, newName,
    'prefix Dream Index stop-button accessible names with their visible numbers'
  ), 'Dream Index compiled Astro runtime');
  console.log('Dream Index compiled runtime accessible names aligned with visible numbered stops.');
}

// Refresh loader-side SRI hashes after the output transforms changed the files.
function sha384For(relative) {
  const file = path.join(dist, relative);
  if (!fs.existsSync(file)) throw new Error('Cannot compute integrity for missing asset: ' + relative);
  return 'sha384-' + createHash('sha384').update(fs.readFileSync(file)).digest('base64');
}
const webExperimentsIntegrity = sha384For('games/creative-studios/web-experiments-category.js');
editOutput('games/creative-studios/creative-studios-runtime.js', source => {
  const pattern = /('web-experiments-category\.js':\s*')(sha384-[^']+)(')/;
  if (!pattern.test(source)) throw new Error('Creative Studios web-experiments module SRI assignment changed unexpectedly.');
  const next = source.replace(pattern, '$1' + webExperimentsIntegrity + '$3');
  if (next === source) throw new Error('Creative Studios web-experiments module SRI did not refresh.');
  return next;
}, 'refresh Creative Studios Face Machine lazy-module integrity');
// Face Machine's standalone route uses generated/face-machine.js, not the
// Creative Studios lazy module above. Expand its three actual interactive SVG
// groups: extra eye 2, primary mouth and second mouth.
editOutput('generated/face-machine.js', source => {
  const makeEyeStart = source.indexOf('function makeEye(');
  const eyeOpen = source.indexOf('><g class="face-eye-motion"', makeEyeStart);
  const eyeReturnStart = source.lastIndexOf('return ' + String.fromCharCode(96), eyeOpen);
  if (makeEyeStart < 0 || eyeOpen < 0 || eyeReturnStart < makeEyeStart) {
    throw new Error('Generated Face Machine eye return markup could not be located.');
  }
  const eyePrefix = source.slice(eyeReturnStart, eyeOpen + 1);
  if (!eyePrefix.includes('face-edit-hit-area')) {
    // Insert the expression inside makeEye's existing SVG template. It expands
    // only the third eye and leaves all others visually unchanged.
    const eyeInterpolation = "\${index === 3 ? '<rect class=\"face-edit-hit-area\" x=\"' + n(ex - 48) + '\" y=\"' + n(ey - 64) + '\" width=\"96\" height=\"128\" fill=\"transparent\" pointer-events=\"all\" aria-hidden=\"true\"/>' : ''}";
    source = source.slice(0, eyeOpen + 1) + eyeInterpolation + source.slice(eyeOpen + 1);
  }

  function addFeatureHitArea(input, marker, signature, x, y, label) {
    const start = input.indexOf(marker);
    const end = input.indexOf(';', start);
    if (start < 0 || end < 0) throw new Error('Generated Face Machine ' + label + ' template is missing.');
    const statement = input.slice(start, end + 1);
    if (!statement.includes(signature)) {
      throw new Error('Generated Face Machine ' + label + ' group signature changed: ' + statement.slice(0, 260));
    }
    if (statement.includes('face-edit-hit-area')) return input;
    const groupEnd = statement.indexOf('}>');
    if (groupEnd < 0) throw new Error('Generated Face Machine ' + label + ' group opener is missing.');
    const rect = '<rect class="face-edit-hit-area" x="\${n(' + x + ' - 48)}" y="\${n(' + y + ' - 64)}" width="96" height="128" fill="transparent" pointer-events="all" aria-hidden="true"/>';
    const updated = statement.slice(0, groupEnd + 2) + rect + statement.slice(groupEnd + 2);
    return input.slice(0, start) + updated + input.slice(end + 1);
  }

  source = addFeatureHitArea(source, 'const editableMouth = ',
    'facePartAttrs(config, "mouth", mouthX, mouthY, "mouth")',
    'mouthX', 'mouthY', 'primary mouth');
  source = addFeatureHitArea(source, 'const editableSecondMouth = secondMouth ? ',
    'facePartAttrs(config, "mouth-2", secondMouthX, secondMouthY, "second mouth")',
    'secondMouthX', 'secondMouthY', 'second mouth');

  const targetCount = (source.match(/face-edit-hit-area/g) || []).length;
  if (targetCount < 3) throw new Error('Expected three Face Machine hit-area repairs; found ' + targetCount);
  console.log('Standalone Face Machine target repair applied: extra eye 2, primary mouth and second mouth (' + targetCount + ' hit areas total).');
  return source;
}, 'Standalone Face Machine SVG interaction targets');

const faceMachineHitTargetRuntime = String.raw`(() => {
  'use strict';
  const MIN_TARGET = 24;
  const TARGET_SELECTOR = 'svg g[aria-label^="Sculpt "]';
  const TARGET_ATTRIBUTE = 'data-curioid-face-hit-area';
  const TARGET_VALUE = 'v1';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  let queued = false;
  let observer = null;
  let observedSvgRoots = new WeakSet();
  let pageShowBound = false;

  const round = value => Math.round(value * 1000) / 1000;

  function svgPoint(svg, x, y, matrix) {
    const point = svg.createSVGPoint();
    point.x = x;
    point.y = y;
    return point.matrixTransform(matrix);
  }

  function findTarget(group) {
    return Array.from(group.children).find(child =>
      child.localName === 'polygon' && child.getAttribute(TARGET_ATTRIBUTE) === TARGET_VALUE
    ) || null;
  }

  function syncTarget(group) {
    if (!group || !group.isConnected || group.localName !== 'g') return;
    const svg = group.ownerSVGElement;
    if (!svg || typeof group.getScreenCTM !== 'function') return;

    let polygon = findTarget(group);
    if (polygon) polygon.setAttribute('display', 'none');

    const bounds = group.getBoundingClientRect();
    const style = window.getComputedStyle(group);
    if (!bounds || style.display === 'none' || style.visibility === 'hidden' ||
        bounds.width <= 0 || bounds.height <= 0) {
      if (polygon) polygon.remove();
      return;
    }
    if (bounds.width >= MIN_TARGET && bounds.height >= MIN_TARGET) {
      if (polygon) polygon.remove();
      return;
    }

    const geometry = group.getBBox();
    if (!geometry || !Number.isFinite(geometry.x + geometry.y + geometry.width + geometry.height)) return;

    const rootToScreen = svg.getScreenCTM();
    const groupToRoot = group.getCTM();
    if (!rootToScreen || !groupToRoot) return;

    const determinant = groupToRoot.a * groupToRoot.d - groupToRoot.b * groupToRoot.c;
    const rootDeterminant = rootToScreen.a * rootToScreen.d - rootToScreen.b * rootToScreen.c;
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-8 ||
        !Number.isFinite(rootDeterminant) || Math.abs(rootDeterminant) < 1e-8) return;

    let rootScreenInverse;
    let groupRootInverse;
    try {
      rootScreenInverse = rootToScreen.inverse();
      groupRootInverse = groupToRoot.inverse();
    } catch {
      return;
    }

    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const halfWidth = Math.max(MIN_TARGET / 2, bounds.width / 2);
    const halfHeight = Math.max(MIN_TARGET / 2, bounds.height / 2);
    const screenCorners = [
      [centerX - halfWidth, centerY - halfHeight],
      [centerX + halfWidth, centerY - halfHeight],
      [centerX + halfWidth, centerY + halfHeight],
      [centerX - halfWidth, centerY + halfHeight]
    ];

    const rootCorners = screenCorners.map(([x, y]) => svgPoint(svg, x, y, rootScreenInverse));
    const points = rootCorners.map(point => round(point.x) + ',' + round(point.y)).join(' ');
    const transform = 'matrix(' + [
      groupRootInverse.a, groupRootInverse.b, groupRootInverse.c,
      groupRootInverse.d, groupRootInverse.e, groupRootInverse.f
    ].map(round).join(' ') + ')';

    if (!polygon) {
      polygon = document.createElementNS(SVG_NS, 'polygon');
      polygon.setAttribute(TARGET_ATTRIBUTE, TARGET_VALUE);
      polygon.setAttribute('aria-hidden', 'true');
      polygon.setAttribute('focusable', 'false');
      polygon.setAttribute('tabindex', '-1');
      polygon.setAttribute('fill', 'transparent');
      polygon.setAttribute('stroke', 'none');
      polygon.setAttribute('pointer-events', 'all');
      polygon.style.pointerEvents = 'all';
      group.appendChild(polygon);
    }

    if (polygon.getAttribute('points') !== points) polygon.setAttribute('points', points);
    if (polygon.getAttribute('transform') !== transform) polygon.setAttribute('transform', transform);
    polygon.removeAttribute('display');
  }

  function observeSvg(svg) {
    if (!observer || observedSvgRoots.has(svg)) return;
    observedSvgRoots.add(svg);
    observer.observe(svg, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-label', 'transform', 'style', 'class', 'viewBox', 'width', 'height']
    });
  }

  function refresh() {
    queued = false;
    document.querySelectorAll('svg').forEach(observeSvg);
    document.querySelectorAll(TARGET_SELECTOR).forEach(syncTarget);
  }

  function schedule() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(refresh);
  }

  function start() {
    if (typeof MutationObserver === 'function' && document.documentElement) {
      observer = new MutationObserver(records => {
        if (records.some(record => !(record.type === 'attributes' &&
            record.target.hasAttribute(TARGET_ATTRIBUTE)))) schedule();
      });
      observer.observe(document.documentElement, { subtree: true, childList: true });
    }
    refresh();
    const viewport = window.visualViewport;
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('orientationchange', schedule, { passive: true });
    if (viewport) viewport.addEventListener('resize', schedule, { passive: true });
    document.addEventListener('input', schedule, true);
    document.addEventListener('animationend', schedule, true);
    document.addEventListener('transitionend', schedule, true);
    if (!pageShowBound) {
      window.addEventListener('pageshow', event => {
        if (event.persisted) {
          if (observer) observer.disconnect();
          observer = null;
          observedSvgRoots = new WeakSet();
          start();
        }
      });
      pageShowBound = true;
    }
    window.addEventListener('pagehide', () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      if (viewport) viewport.removeEventListener('resize', schedule);
        document.removeEventListener('input', schedule, true);
      document.removeEventListener('animationend', schedule, true);
      document.removeEventListener('transitionend', schedule, true);
    }, { once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();`;

const faceMachineHitTargetName = 'face-machine-svg-hit-targets.js';
const faceMachineHitTargetPath = path.join(dist, faceMachineHitTargetName);
fs.writeFileSync(faceMachineHitTargetPath, faceMachineHitTargetRuntime, 'utf8');
const faceMachineHitTargetSri = 'sha384-' + createHash('sha384').update(faceMachineHitTargetRuntime, 'utf8').digest('base64');
const faceMachinePagePath = path.join(dist, 'apps', 'face-machine', 'index.html');
if (!fs.existsSync(faceMachinePagePath)) throw new Error('Standalone Face Machine page is missing: ' + faceMachinePagePath);
const faceMachinePageBefore = fs.readFileSync(faceMachinePagePath, 'utf8');
const homepageForFacePrefix = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const faceMachineAssetPrefix = /(?:src|href)=["']\/curioid\//i.test(homepageForFacePrefix) ? '/curioid/' : '/';
const faceMachineHitTargetTag = '<script defer src="' + faceMachineAssetPrefix + faceMachineHitTargetName + '" integrity="' + faceMachineHitTargetSri + '" crossorigin="anonymous" data-curioid-face-hit-targets="v1"></script>';
const faceMachineTagPattern = /<script\b(?=[^>]*data-curioid-face-hit-targets=["']v1["'])[^>]*><\/script>/i;
let faceMachinePageAfter;
if (faceMachineTagPattern.test(faceMachinePageBefore)) {
  faceMachinePageAfter = faceMachinePageBefore.replace(faceMachineTagPattern, faceMachineHitTargetTag);
} else {
  if (!faceMachinePageBefore.includes('</head>')) throw new Error('Face Machine page has no closing head for the isolated hit-target runtime.');
  faceMachinePageAfter = faceMachinePageBefore.replace('</head>', faceMachineHitTargetTag + '</head>');
}
fs.writeFileSync(faceMachinePagePath, faceMachinePageAfter, 'utf8');
if (!faceMachinePageAfter.includes(faceMachineHitTargetSri)) throw new Error('Face Machine hit-target script SRI was not written.');
const faceMachineWorker = fs.readFileSync(workerPath, 'utf8');
const faceMachineShell = faceMachineWorker.match(/const SHELL_ASSETS\s*=\s*\[([\s\S]*?)\];/);
if (!faceMachineShell) throw new Error('Could not identify service-worker SHELL_ASSETS for Face Machine hit-target precache.');
if (!faceMachineShell[1].includes(faceMachineHitTargetName)) {
  const facePrecacheEntry = "  SCOPE_PATH + '" + faceMachineHitTargetName + "',";
  const nextFaceWorker = faceMachineWorker.replace(faceMachineShell[0], faceMachineShell[0].replace(/\s*\];$/, '\n' + facePrecacheEntry + '\n];'));
  if (nextFaceWorker === faceMachineWorker) throw new Error('Could not precache the Face Machine hit-target runtime.');
  fs.writeFileSync(workerPath, nextFaceWorker, 'utf8');
}
console.log('Face Machine transform-safe SVG hit targets installed with same-origin CSP, SHA-384 pin and offline precache.');

const espenRuntimeIntegrity = sha384For('espen-pro/espen-pro-app.js');
const espenLoaderCandidates = walk(dist).filter(file => {
  if (!/\.m?js$/i.test(file)) return false;
  const source = fs.readFileSync(file, 'utf8');
  // The primary /curioid/ build and the root-based Cloudflare Pages build
  // intentionally use different public asset prefixes. Match either published
  // form while still requiring the unique Espen Pro lifecycle loader.
  return (source.includes('/curioid/espen-pro/espen-pro-app.js') ||
    source.includes('/espen-pro/espen-pro-app.js')) &&
    source.includes('curioid-espen-pro-editor');
});
if (espenLoaderCandidates.length !== 1) {
  throw new Error('Expected one compiled Espen Pro loader for SRI refresh; found ' + espenLoaderCandidates.length);
}
{
  const file = espenLoaderCandidates[0];
  const before = fs.readFileSync(file, 'utf8');
  const pattern = /(M=\x60(?:\/curioid)?\/espen-pro\/espen-pro-app\.js\x60,N=\x60sha384-[^\x60]+\x60,P=\x60)sha384-[^\x60]+(\x60)/;
  if (!pattern.test(before)) throw new Error('Compiled Espen Pro editor integrity assignment changed unexpectedly.');
  const after = before.replace(pattern, '$1' + espenRuntimeIntegrity + '$2');
  if (after === before) throw new Error('Espen Pro SRI did not update.');
  fs.writeFileSync(file, after, 'utf8');
}
const umbraRuntimeIntegrity = sha384For('generated/umbra-runtime.js');
editOutput('generated/umbra-page.js', source => {
  const pattern = /(var UMBRA_RUNTIME_INTEGRITY = ")(sha384-[^"]+)(")/;
  if (!pattern.test(source)) throw new Error('UMBRA runtime integrity assignment changed unexpectedly.');
  return source.replace(pattern, '$1' + umbraRuntimeIntegrity + '$3');
}, 'refresh UMBRA runtime integrity');
console.log('Editor integrity refreshed from final assets: Espen Pro and UMBRA SHA-384 hashes are aligned.');

// Shared WCAG 2.2 touch-target baseline for the app catalogue. Keep this in
// one versioned, SRI-pinned stylesheet so every standalone app and iframe shell
// receives the same minimum hit-area fixes without changing each app's design.
{
  const targetCss = [
    '/* CURIOID_INTERACTION_TARGETS_V1 */',
    '/* CURIOID_ARCHIVE_LAYOUT_STABILITY_V1 */',
    '.archive-layout.atlas-layout{min-height:2300px;}',
    '.archive-layout.minutes-layout{min-height:1540px;}',
    '.archive-layout.doors-layout{min-height:1240px;}',
    '@media(max-width:850px){.archive-layout.atlas-layout{min-height:2460px;}.archive-layout.minutes-layout{min-height:1700px;}}',
    '@media(max-width:620px){.archive-layout.doors-layout{min-height:2460px;}}',
    '/* CURIOID_AETHER_BACKUP_SLOT_V1 */',
    '.aether-page-mount[data-aether-host]{position:relative;box-sizing:border-box!important;min-height:760px!important;padding-top:88px!important;}',
    '.aether-page-mount[data-aether-host] .aether-vault-transfer{position:absolute!important;top:0;left:0;right:0;z-index:3;margin:0!important;}',
    '.aether-page-mount[data-aether-host]>[data-aether-mount]{min-height:672px!important;}',
    '@media(max-width:680px){.aether-page-mount[data-aether-host]{min-height:740px!important;padding-top:128px!important;}.aether-page-mount[data-aether-host]>[data-aether-mount]{min-height:612px!important;}}',
    '/* CURIOID_SANDBOX_PREVIEW_STABLE_GEOMETRY_V2 */',
    '.sandbox-builder-panel[data-sandbox-builder-panel]{grid-template-rows:auto 190px auto 227px auto auto!important;align-content:start!important;}',
    '.sandbox-builder-panel[data-sandbox-builder-panel]>.sandbox-preview{height:227px!important;min-height:227px!important;}',
    '@media(max-width:820px){.sandbox-builder-panel[data-sandbox-builder-panel]{grid-template-rows:auto 320px auto 190px auto auto!important;align-content:start!important;}.sandbox-builder-panel[data-sandbox-builder-panel]>.sandbox-preview{height:190px!important;min-height:190px!important;}}',
    ':where(button,[role="button"],select,textarea,input[type="file"],input[type="range"],input[type="checkbox"],input[type="radio"]){box-sizing:border-box;min-block-size:28px!important}',
    ':where(button,[role="button"]){min-inline-size:24px!important}',
    ':where(input[type="checkbox"],input[type="radio"]){inline-size:24px!important;block-size:24px!important;min-inline-size:24px!important;min-block-size:28px!important}',
    ':where(input[type="range"]){touch-action:pan-y}',
    ':where(header a[href="/curioid/"],footer a[href="/curioid/"],header a[href="/"],footer a[href="/"],.companion-quick-links a,.curioid-audio-guide a){display:inline-flex;align-items:center;min-block-size:28px;min-inline-size:24px;box-sizing:border-box}',
    ':where(a[target="_blank"],a[rel~="external"]){display:inline-flex;align-items:center;min-block-size:28px;box-sizing:border-box;vertical-align:middle}'
  ].join('\n') + '\n';
  const shortHash = createHash('sha256').update(targetCss, 'utf8').digest('hex').slice(0, 12);
  const targetCssName = 'curioid-interaction-targets.' + shortHash + '.css';
  const targetCssPath = path.join(dist, targetCssName);
  fs.writeFileSync(targetCssPath, targetCss, 'utf8');
  const targetCssSri = 'sha384-' + createHash('sha384').update(targetCss, 'utf8').digest('base64');
  const homepageSource = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const publicAssetPrefix = /(?:src|href)=["']\/curioid\//i.test(homepageSource) ? '/curioid/' : '/';
  const targetLink = '<link rel="stylesheet" data-curioid-interaction-targets="v1" href="' + publicAssetPrefix +
    targetCssName + '" integrity="' + targetCssSri + '" crossorigin="anonymous">';
  let linkedPages = 0;
  for (const file of walk(dist).filter(file => /\.html?$/i.test(file))) {
    const before = fs.readFileSync(file, 'utf8');
    const markerPattern = /<link\b(?=[^>]*data-curioid-interaction-targets=["']v1["'])[^>]*>/i;
    let after;
    if (markerPattern.test(before)) {
      after = before.replace(markerPattern, targetLink);
    } else {
      if (!before.includes('</head>')) throw new Error('Cannot attach shared interaction-target CSS without </head>: ' + path.relative(dist, file));
      after = before.replace('</head>', targetLink + '</head>');
    }
    if (after !== before) fs.writeFileSync(file, after, 'utf8');
    linkedPages += 1;
  }
  const worker = fs.readFileSync(workerPath, 'utf8');
  const shellArray = worker.match(/const SHELL_ASSETS\s*=\s*\[([\s\S]*?)\];/);
  if (!shellArray) throw new Error('Could not identify the service-worker SHELL_ASSETS array.');
  const precacheEntry = "  SCOPE_PATH + '" + targetCssName + "',";
  if (!shellArray[1].includes(targetCssName)) {
    const nextWorker = worker.replace(shellArray[0], shellArray[0].replace(/\s*\];$/, '\n' + precacheEntry + '\n];'));
    if (nextWorker === worker) throw new Error('Could not append the shared interaction-target stylesheet to SHELL_ASSETS.');
    fs.writeFileSync(workerPath, nextWorker, 'utf8');
  }
  console.log('Shared interaction-target baseline applied to ' + linkedPages + ' HTML page(s); SRI=' + targetCssSri + '; offline shell includes ' + targetCssName + '.');
}

// The accessibility transforms above mutate generated JS after the initial
// shell setup. Re-fingerprint the final output so cache-first clients cannot
// retain pre-fix scripts under an unchanged service-worker cache name.
const postPatchStaticFiles = walk(dist)
  .filter(file => staticExtensions.has(path.extname(file).toLowerCase()))
  .filter(file => path.resolve(file) !== path.resolve(workerPath))
  .sort();
const postPatchFingerprint = createHash('sha256');
for (const file of postPatchStaticFiles) {
  postPatchFingerprint.update(path.relative(dist, file).split(path.sep).join('/'));
  postPatchFingerprint.update('\0');
  postPatchFingerprint.update(fs.readFileSync(file));
  postPatchFingerprint.update('\0');
}
const postPatchRevision = postPatchFingerprint.digest('hex').slice(0, 16);
let finalWorker = fs.readFileSync(workerPath, 'utf8');
const previousRevision = finalWorker.match(/const CACHE_NAME\s*=\s*(['"])curioid-v2-runtime-shell-[^'"]+\1;/);
if (!previousRevision) throw new Error('Final post-transform static-asset fingerprint could not find the runtime-shell cache name.');
const finalCacheName = 'curioid-v2-runtime-shell-' + postPatchRevision;
finalWorker = finalWorker.replace(previousRevision[0], "const CACHE_NAME = '" + finalCacheName + "';");
fs.writeFileSync(workerPath, finalWorker, 'utf8');
console.log('Final post-transform static-asset fingerprint: ' + postPatchRevision + ' (' + postPatchStaticFiles.length + ' files).');
