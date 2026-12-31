#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root = path.resolve(process.argv[2] || 'website/v2');
const distMode = fs.existsSync(path.join(root, 'index.html'))
  && !fs.existsSync(path.join(root, 'src/pages/index.astro'));
const assetRoot = distMode ? root : path.join(root, 'public');
const homepagePath = distMode ? path.join(root, 'index.html') : path.join(root, 'src/pages/index.astro');
const healthPath = path.join(assetRoot, 'runtime/diagnostics/health-check.js');
const panelPath = path.join(assetRoot, 'site-control-panel.js');
const workerPath = path.join(assetRoot, 'service-worker-current.js');

function requireFile(file, label) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error(label + ' is missing: ' + file);
  }
  return fs.readFileSync(file);
}
function mustMatch(source, pattern, label) {
  const match = source.match(pattern);
  if (!match) throw new Error(label + ' was not found.');
  return match;
}
function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
function sri(bytes, algorithm = 'sha384') {
  return algorithm + '-' + createHash(algorithm).update(bytes).digest('base64');
}


if (distMode) {
  const packagePath = path.resolve(assetRoot, '..', 'package.json');
  const releasePackage = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  const expectedWorkerRelease = 'curioid-v' + String(releasePackage.version || '');
  const workerReferences = [];
  const dynamicWorkerReferences = [];
  function scanWorkerRegistrations(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) { scanWorkerRegistrations(file); continue; }
      if (!entry.isFile() || !/\.(?:html?|js|mjs)$/i.test(entry.name)) continue;
      const source = fs.readFileSync(file, 'utf8');
      if (!source.includes('service-worker-current.js')) continue;
      for (const match of source.matchAll(/service-worker-current\.js\?[^"' \t\r\n<>)]*/g)) {
        if (match[0].includes('$' + '{')) {
          const expectedTemplate = "const expectedController = release ? `service-worker-current.js?release=curioid-${release}` : '';";
          if (match[0] !== 'service-worker-current.js?release=curioid-${release}`' || !source.includes(expectedTemplate)) {
            throw new Error('Unsupported dynamic service-worker URL in ' + path.relative(assetRoot, file));
          }
          dynamicWorkerReferences.push(path.relative(assetRoot, file));
          continue;
        }
        const url = new URL(match[0].replace(/^service-worker-current\.js/, 'https://curioid.invalid/service-worker-current.js'));
        workerReferences.push({ file: path.relative(assetRoot, file), tag: url.searchParams.get('release') || '' });
      }
    }
  }
  scanWorkerRegistrations(assetRoot);
  if (!workerReferences.length) throw new Error('No static versioned service-worker registration URL was found in the published site.');
  const staleWorkerReferences = workerReferences.filter(item => item.tag !== expectedWorkerRelease);
  if (staleWorkerReferences.length) throw new Error('Service-worker registration tags do not match ' + expectedWorkerRelease + ': ' + staleWorkerReferences.slice(0, 8).map(item => item.file + '=' + item.tag).join(' | '));
  if (dynamicWorkerReferences.length > 1 || dynamicWorkerReferences.some(file => !file.endsWith('apps/hypnograft/index.html'))) {
    throw new Error('Unexpected release-derived service-worker template(s): ' + dynamicWorkerReferences.join(', '));
  }
}


if (distMode) {
  const chromaticSource = requireFile(path.join(assetRoot, 'games/digital-art/legacy-category.js'), 'Chromatic Fossils runtime').toString('utf8');
  const requiredChromaticMarkers = ['CURIOID_CHROMATIC_FOSSILS_PERFORMANCE_V1', 'const sampleStep=Math.max(4,Math.ceil(w/240));', 'new Path2D()', 'cancelAnimationFrame(redrawFrame)'];
  const missingChromaticMarkers = requiredChromaticMarkers.filter(marker => !chromaticSource.includes(marker));
  if (missingChromaticMarkers.length) throw new Error('Chromatic Fossils production optimization is missing: ' + missingChromaticMarkers.join(', '));
  if (chromaticSource.includes('reroll();return()=>sim.stop();')) throw new Error('Chromatic Fossils still performs a duplicate first-paint redraw.');
  const homepageCss = requireFile(path.join(assetRoot, 'homepage-refinement.css'), 'Homepage refinement stylesheet').toString('utf8');
  if (!homepageCss.includes('CURIOID_ALL_BUTTON_COMPACT_PADDING_V1') || !homepageCss.includes('#all-experiences')) {
    throw new Error('The ALL shortcut horizontal-padding refinement is missing from the published homepage stylesheet.');
  }
}

const healthBytes = requireFile(healthPath, 'Health Check module');
const panelBytes = requireFile(panelPath, 'Site Control Panel loader');
const workerBytes = requireFile(workerPath, 'Offline service worker');
const pageBytes = requireFile(homepagePath, 'Homepage');
const healthSource = healthBytes.toString('utf8');
const panelSource = panelBytes.toString('utf8');
const workerSource = workerBytes.toString('utf8');
const pageSource = pageBytes.toString('utf8');

const healthHash = sha256(healthBytes);
const healthSri = sri(healthBytes);

const panelSri = sri(panelBytes);
const requiredHealthMarkers = [
  'CURIOID_PERFORMANCE_ATTRIBUTION_V1',
  'CURIOID_IMAGE_DECODE_DIAGNOSTICS_V1',
  'CURIOID_DIAGNOSTICS_BATCHING_V1',
  'CURIOID_PERFORMANCE_FRAME_CLASSIFICATION_V1',
  'CURIOID_PERFORMANCE_PROVENANCE_CLASSIFICATION_V1',
  'CURIOID_DEEP_DIAGNOSTICS_V1',
  'CURIOID_VISIBILITY_AND_REACHABILITY_V1',
  'CURIOID_APP_DEPENDENCY_AUDIT_V1',
  'CURIOID_RESPONSE_PREFIX_READER_V1',
  'CURIOID_CSP_REPORT_ONLY_CLASSIFICATION_V1',
  'CURIOID_HEALTH_RESOURCE_INITIATOR_AUDIT_V1',
  'CURIOID_HEALTH_RESOURCE_DUPLICATE_EXEMPTIONS_V1',
  'CURIOID_HEALTH_LAZY_IMAGE_PROBE_V1',
  'CURIOID_HEALTH_IMAGE_ALT_EVIDENCE_V1',
  'CURIOID_APP_DEPENDENCY_AUDIT_V2_FULL_SAMPLE',
  'CURIOID_CATALOGUE_IDENTITY_AUDIT_V1',
  'CURIOID_ORIGIN_STORAGE_BUDGET_AUDIT_V1',
  'CURIOID_WCAG_TARGET_EXCEPTION_AUDIT_V1',
  'CURIOID_INTERACTION_UNIQUE_SAMPLE_V1',
  'CURIOID_BROWSER_CAPABILITY_MATRIX_V1',
];
const missingHealthMarkers = requiredHealthMarkers.filter(marker => !healthSource.includes(marker));
if (missingHealthMarkers.length) {
  throw new Error('Built Health Check module is missing required diagnostics markers: ' + missingHealthMarkers.join(', '));
}
for (const requiredEvidence of [
  'LCP element=',
  'affected elements=',
  'first-party CURIOID long animation frame(s) with >=50 ms main-thread blocking',
  'Cloudflare edge-injected',
  'first-party CURIOID blocking',
  'CURIOID forced layout',
  'Duplicate evidence:',
  'Image decode and layout stability',
  'completed image loads are confirmed broken',
  'with >=50 ms main-thread blocking',
  'forced layout)',
  'Unexpected hidden or unreachable controls',
  'Visible interactive target occlusion',
  'Per-app script and stylesheet dependency delivery',
  'Health Check single-load and duplicate asset evidence',
  'safe-area CSS variables:',
  "source:'primary-catalogue-matrix'",
  'const scriptEntries = entries.filter(item => item.initiatorType === \'script\')',
  'CURIOID_HEALTH_RESOURCE_DUPLICATE_EXEMPTIONS_V1',
  'Catalogue identity and route uniqueness',
  'distinct hosted parent/workspace route variants',
  'Workspace IDs are part of route identity',
  'Origin storage headroom and quota estimate',
  'Interactive target size candidates - WCAG 2.2 exception-aware',
  'exception/review candidates',
  'No automated WCAG failure is asserted',
  'unique interaction(s) from',
  'Browser capability availability matrix (no permissions requested)',
  'Missing optional APIs are informational, not site failures.',
  'GPU-adapter permission request was made.',
  'thresholds (good <=200 ms, poor >500 ms) are applied only after at least',
]) {
  if (!healthSource.includes(requiredEvidence)) {
    throw new Error('Built Health Check module is missing performance evidence: ' + requiredEvidence);
  }
}

if (!panelSource.includes('CURIOID_HEALTH_MODULE_SINGLE_FLIGHT_V1')) throw new Error('Lazy Health Check loader is missing its single-flight request guard.');
if (!panelSource.includes('Download health report') || panelSource.includes('Download failure report')) throw new Error('Site Control Panel does not use the requested Download health report label.');
const healthDownloadAnchor = pageSource.match(/<a\b(?=[^>]*\bdata-health-download\b)[^>]*>([\s\S]*?)<\/a>/i);
if (!healthDownloadAnchor || healthDownloadAnchor[1].trim() !== 'Download health report') {
  throw new Error('The rendered Control Panel Health Report link must read exactly Download health report.');
}
if (healthDownloadAnchor[1].includes('Download TXT report')) {
  throw new Error('The obsolete Download TXT report label remains on the rendered Health Check link.');
}
if (!healthSource.includes('downloadButton.download = filename') || !healthSource.includes('CURIOID-Health-Report-')) throw new Error('Health Report download filename construction is missing.');
if (!healthSource.includes('visibilityAudit: window.__CURIOID_HEALTH_V2_VISIBILITY_AUDIT || null') || !healthSource.includes('appAssetAudit: window.__CURIOID_HEALTH_V2_APP_ASSET_SUMMARY || null') || !healthSource.includes('targetSizeAudit: window.__CURIOID_HEALTH_V2_TARGET_SIZE_AUDIT || null') || !healthSource.includes('interactionAudit: window.__CURIOID_HEALTH_V2_INTERACTION_EVIDENCE || null') || !healthSource.includes('browserCapabilities: window.__CURIOID_HEALTH_V2_BROWSER_CAPABILITIES || null')) throw new Error('Downloaded Health Report omits visibility, app asset, target-size, unique-interaction or browser-capability evidence.');
const panelHealthSri = mustMatch(
  panelSource,
  /script\.integrity\s*=\s*['"](sha(?:256|384)-[A-Za-z0-9+/]+={0,2})['"]/i,
  'Health Check SRI assignment in the lazy loader',
)[1];
const panelHealthSriAlgorithm = panelHealthSri.slice(0, panelHealthSri.indexOf('-'));
if (panelHealthSri !== sri(healthBytes, panelHealthSriAlgorithm)) {
  throw new Error('The lazy Health Check loader SRI does not match the final health-check.js bytes. Declared=' + panelHealthSri + '; actual=' + sri(healthBytes, panelHealthSriAlgorithm));
}

const healthVersion = mustMatch(
  panelSource,
  /url\.searchParams\.set\(\s*['"]v['"]\s*,\s*['"]([a-f0-9]{16})['"]\s*\)/i,
  'Health Check version query in the lazy loader',
)[1];
if (healthVersion !== healthHash.slice(0, 16)) {
  throw new Error('The Health Check cache key does not identify the final module bytes. Declared=' + healthVersion + '; expected=' + healthHash.slice(0, 16));
}

if (!/new URL\(\s*['"]runtime\/diagnostics\/health-check\.js['"]\s*,\s*new URL\(\s*['"]\.['"]\s*,\s*location\.href\s*\)\s*\)/i.test(panelSource)) {
  throw new Error('Health Check loader does not resolve its module relative to the active deployment.');
}
if (!/script\.crossOrigin\s*=\s*['"]anonymous['"]/i.test(panelSource)) {
  throw new Error('Health Check lazy script does not use anonymous CORS for SRI.');
}
if (!/Health Check module (?:failed to load|could not be loaded)/i.test(panelSource)) {
  throw new Error('The lazy loader does not provide a diagnostic failure message when the module is blocked.');
}
if (!healthSource.includes('const healthDeclaredSri')
  || !healthSource.includes('version !== healthSha256Hex.slice(0,16)')
  || !healthSource.includes('embeddedHealthSri')
  || !healthSource.includes("const healthDeclaredSri = (healthScript.integrity || '').trim().split(/\\s+/);")
  || !healthSource.includes('const healthSha256Hex')) {
  throw new Error('Health Check module does not independently verify its live SRI declarations, embedded loader SRI and SHA-256 cache key.');
}

const metadataMarker = 'data-curioid-panel-bootstrap';
const metadataMarkerIndex = pageSource.indexOf(metadataMarker);
if (metadataMarkerIndex < 0) throw new Error('Lazy Site Control Panel metadata was not found.');
const metadataStart = pageSource.lastIndexOf('<script', metadataMarkerIndex);
const metadataEnd = pageSource.indexOf('>', metadataMarkerIndex);
if (metadataStart < 0 || metadataEnd < 0) throw new Error('Lazy Site Control Panel metadata tag is malformed.');
const panelMetadataTag = pageSource.slice(metadataStart, metadataEnd + 1);
const sriMarker = 'data-panel-sri="';
const sriStart = panelMetadataTag.indexOf(sriMarker);
if (sriStart < 0) throw new Error('Lazy Control Panel SRI pin is missing.');
const sriValueStart = sriStart + sriMarker.length;
const sriValueEnd = panelMetadataTag.indexOf('"', sriValueStart);
const pagePanelSri = panelMetadataTag.slice(sriValueStart, sriValueEnd);
if (pagePanelSri !== panelSri) throw new Error('Lazy Control Panel SRI does not match the final site-control-panel.js bytes. Declared=' + pagePanelSri + '; actual=' + panelSri);
if (!panelMetadataTag.includes('site-control-panel.js')) throw new Error('Lazy Control Panel metadata does not identify its module asset.');
const panelMarkerIndex = pageSource.indexOf('CURIOID_LAZY_CONTROL_PANEL_LOADER_V1');
if (panelMarkerIndex < 0) throw new Error('Lazy Site Control Panel bootstrap was not found.');
const panelBootstrapStart = pageSource.lastIndexOf('<script', panelMarkerIndex);
const panelBootstrapEnd = pageSource.indexOf('</script>', panelMarkerIndex);
if (panelBootstrapStart < 0 || panelBootstrapEnd < 0) throw new Error('Lazy Site Control Panel bootstrap is malformed.');
const panelBootstrap = pageSource.slice(panelBootstrapStart, panelBootstrapEnd + 9);
for (const required of ["script.crossOrigin = 'anonymous'", 'script.integrity = integrity', "script.type = 'module'"]) {
  if (!panelBootstrap.includes(required)) throw new Error('Lazy Control Panel bootstrap is missing: ' + required);
}
const headerMarker = "await run('Homepage response headers'";
const headerStart = healthSource.indexOf(headerMarker);
const headerEnding = "}, 'Security');";
const headerEnd = healthSource.indexOf(headerEnding, headerStart);
if (headerStart < 0 || headerEnd < 0) throw new Error('Live homepage response-header probe is missing.');
const headerProbe = healthSource.slice(headerStart, headerEnd + headerEnding.length);
if (!headerProbe.includes("method: 'GET'")
  || !headerProbe.includes("fetch(location.href,")
  || !headerProbe.includes('CURIOID_HEADER_PROBE_NO_RANGE_V1')
  || headerProbe.includes("headers: { Range: 'bytes=0-0' }")
  || headerProbe.includes("fetch(deployment.href,")
  || headerProbe.includes("method: 'HEAD'")) {
  throw new Error('Health Check must inspect security headers using a same-origin GET without a Range request or canonical URL.');
}
if (!workerSource.includes('CURIOID_CACHE_FIRST_STATIC_V1')) throw new Error('Service worker does not contain the tested cache-first static asset strategy.');
if (!workerSource.includes('CURIOID_PRECACHE_RETRY_BACKOFF_V2') || !workerSource.includes('CURIOID_RETRYABLE_SHELL_PRECACHE_V1')) throw new Error('Service worker shell installation has no bounded retry and optional-asset recovery policy.');
if (!workerSource.includes('CURIOID_REQUIRED_SHELL_ASSETS_V1') || !workerSource.includes('REQUIRED_SHELL_ASSETS.has(asset)')) throw new Error('Service worker does not protect the required offline shell while allowing optional assets to fail safely.');
if (!workerSource.includes('AbortSignal.timeout(8000)') || !workerSource.includes('attempt < 3')) throw new Error('Service worker shell fetches are missing bounded timeouts or three-attempt retries.');
if (!workerSource.includes('CURIOID_NETWORK_FIRST_UNVERSIONED_SCRIPTS_V1')
  || !workerSource.includes('function isCacheFirstRequest(request, url)')
  || workerSource.includes('if (CACHE_FIRST_DESTINATIONS.has(request.destination)) {')) {
  throw new Error('Unversioned application scripts are not protected by the network-first service-worker policy.');
}
if (!/const CACHE_NAME\s*=\s*['"]curioid-v2-runtime-shell-release-\d+-\d+-\d+['"]/.test(workerSource)) {
  throw new Error('Service-worker cache name is not scoped to the production release version.');
}
const shellStart = workerSource.indexOf('const SHELL_ASSETS = [');
const shellEnd = workerSource.indexOf('];', shellStart);
if (shellStart < 0 || shellEnd < 0) throw new Error('Offline shell asset list was not found.');
const shellAssets = workerSource.slice(shellStart, shellEnd);
if (shellAssets.includes('site-control-panel.js') || shellAssets.includes('runtime/diagnostics/health-check.js')) {
  throw new Error('Expert-only Control Panel assets must remain lazy and out of the first-visit shell.');
}

const healthManifestMatch = workerSource.match(/const EXPECTED_SHA256\s*=\s*Object\.freeze\((\{[\s\S]*?\})\);/);
let manifestStatus = 'no embedded SHA-256 release manifest in this worker';
if (healthManifestMatch) {
  let manifest;
  try { manifest = JSON.parse(healthManifestMatch[1].replace(/,\s*}/g, '}')); }
  catch (error) { throw new Error('Service worker release manifest is not valid JSON: ' + String(error?.message || error)); }
  if (manifest['runtime/diagnostics/health-check.js'] !== healthHash) {
    throw new Error('Service worker Health Check SHA-256 does not match the final module bytes.');
  }
  manifestStatus = 'embedded service-worker SHA-256 matches';
}


let outputAudit = 'source-mode HTML audit skipped';
if (distMode) {
  const htmlFiles = [];
  function walkHtml(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walkHtml(file);
      else if (entry.isFile() && /\.html?$/i.test(entry.name)) htmlFiles.push(file);
    }
  }
  walkHtml(assetRoot);
  const stillwaterStyleHashes = [
    "'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ='",
    "'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo='",
    "'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc='",
  ];
  const workerPolicyMode = process.argv.includes('--worker-policy');
  let globalCsp = '';
  if (workerPolicyMode) {
    const policyPath = path.join(assetRoot, 'edge-security-policy.json');
    if (!fs.existsSync(policyPath)) throw new Error('Worker-backed edge security policy is missing: ' + policyPath);
    const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
    if (policy?.version !== 1 || !Array.isArray(policy.rules)) {
      throw new Error('Worker-backed edge security policy has an unsupported schema.');
    }
    const globalRule = policy.rules.find(rule => rule.pattern === '/*');
    globalCsp = globalRule?.headers?.['Content-Security-Policy'] || '';
  } else {
    const headersSource = fs.readFileSync(path.join(assetRoot, '_headers'), 'utf8');
    const globalCspLine = headersSource.split(/\r?\n/).find(line => /^\s*Content-Security-Policy:/i.test(line));
    globalCsp = globalCspLine?.replace(/^\s*Content-Security-Policy:\s*/i, '') || '';
  }
  const globalStylePolicy = globalCsp.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
  if (!globalStylePolicy) throw new Error('Global CSP has no style-src-elem directive.');
  if (/style-src-elem[^;]*'unsafe-inline'/i.test(globalCsp)) throw new Error('Global style-src-elem must not use unsafe-inline.');
  const allowedStillwaterStyleHashes = new Set(globalStylePolicy[1].trim().split(/\s+/));
  const stillwaterStylesFound = new Set();
  let stillwaterMetaCspCount = 0;
  for (const relative of ['apps/stillwater/index.html', 'games/stillwater.html']) {
    const file = path.join(assetRoot, relative);
    if (!fs.existsSync(file)) throw new Error('Stillwater route is missing during CSP verification: ' + relative);
    const html = fs.readFileSync(file, 'utf8');
    for (const match of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) {
      const hash = "'sha256-" + createHash('sha256').update(match[1], 'utf8').digest('base64') + "'";
      stillwaterStylesFound.add(hash);
    }
    const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
    for (const tag of metaTags) {
      if (!/\bhttp-equiv\s*=\s*(['"])content-security-policy\1/i.test(tag)) continue;
      const content = tag.match(/\bcontent\s*=\s*(['"])([\s\S]*?)\1/i);
      if (!content) throw new Error('Stillwater CSP meta tag is missing its content attribute: ' + relative);
      const metaPolicy = content[2];
      const metaStylePolicy = metaPolicy.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i)
        || metaPolicy.match(/(?:^|;)\s*style-src\s+([^;]*)/i);
      if (!metaStylePolicy) throw new Error('Stillwater CSP meta policy has no style-src-elem or style-src directive: ' + relative);
      const metaStyleSources = new Set(metaStylePolicy[1].trim().split(/\s+/));
      if (metaStyleSources.has("'unsafe-inline'")) throw new Error('Stillwater CSP meta style directive must not use unsafe-inline: ' + relative);
      for (const hash of stillwaterStyleHashes) {
        if (!metaStyleSources.has(hash)) throw new Error('Stillwater CSP meta policy is missing an observed style hash in ' + relative + ': ' + hash);
      }
      stillwaterMetaCspCount += 1;
    }
  }
  for (const hash of stillwaterStylesFound) {
    if (!stillwaterStyleHashes.includes(hash)) {
      throw new Error('Unreviewed Stillwater inline style hash found; review it before changing the exact CSP allowlist: ' + hash);
    }
  }
  if (stillwaterMetaCspCount < 1) throw new Error('No enforced Stillwater CSP meta policy was found in the built app routes.');
  for (const hash of stillwaterStyleHashes) {
    if (!allowedStillwaterStyleHashes.has(hash)) throw new Error('Global CSP is missing an observed Stillwater style hash: ' + hash);
    if (!stillwaterStylesFound.has(hash)) throw new Error('Observed Stillwater style hash no longer matches the built HTML: ' + hash);
  }
  let imageCount = 0;
  let nonEagerImageCount = 0;
  let asyncImages = 0;
  let imageDecodePolicyFailures = 0;
  let missingDimensions = 0;
  let badClosingTags = 0;
  let localSriReferences = 0;
  let missingSriAssets = 0;
  const missingSriAssetReferences = [];
  let invalidSri = 0;
  const rootPrefix = assetRoot + path.sep;
  const origin = 'https://curioid.invalid';
  for (const htmlFile of htmlFiles) {
    const html = fs.readFileSync(htmlFile, 'utf8');
    const pageRelative = path.relative(assetRoot, htmlFile).split(path.sep).join('/');
    const pageUrl = new URL('/' + pageRelative, origin);
    if (/<\/(?:script|style)\s+[^>]+>/i.test(html)) {
      badClosingTags += (html.match(/<\/(?:script|style)\s+[^>]+>/gi) || []).length;
    }
    const imageTags = html.match(/<img\b[^>]*>/gi) || [];
    imageCount += imageTags.length;
    for (const tag of imageTags) {
      const loading = tag.match(/\bloading\s*=\s*['"]([^'"]+)['"]/i)?.[1]?.toLowerCase();
      const decoding = tag.match(/\bdecoding\s*=\s*['"]([^'"]+)['"]/i)?.[1]?.toLowerCase();
      const eager = loading === 'eager';
      if (!eager) {
        nonEagerImageCount += 1;
        if (decoding === 'async') asyncImages += 1;
        else imageDecodePolicyFailures += 1;
      }
      const width = Number(tag.match(/\bwidth\s*=\s*['"]?(\d+)/i)?.[1] || 0);
      const height = Number(tag.match(/\bheight\s*=\s*['"]?(\d+)/i)?.[1] || 0);
      if (!(width > 0 && height > 0)) missingDimensions += 1;
    }
    const assetTags = html.match(/<(?:script|link|img|audio|video|source)\b[^>]*>/gi) || [];
    for (const tag of assetTags) {
      const integrity = tag.match(/\bintegrity\s*=\s*['"]([^'"]+)['"]/i)?.[1];
      const reference = tag.match(/\b(?:src|href)\s*=\s*['"]([^'"]+)['"]/i)?.[1];
      if (!integrity || !reference) continue;
      let url;
      try { url = new URL(reference.trim(), pageUrl); }
      catch { throw new Error('Invalid SRI asset URL in ' + pageRelative + ': ' + reference); }
      if (url.origin !== origin || !url.pathname) continue;
      let localPath;
      try {
        const assetPathname = process.argv.includes('--worker-policy') &&
          (url.pathname === '/curioid' || url.pathname.startsWith('/curioid/'))
          ? url.pathname.slice('/curioid'.length) || '/'
          : url.pathname;
        localPath = path.resolve(assetRoot, '.' + decodeURIComponent(assetPathname));
      } catch {
        throw new Error('Invalid encoded SRI asset URL in ' + pageRelative + ': ' + reference);
      }
      if (localPath !== assetRoot && !localPath.startsWith(rootPrefix)) continue;
      if (!fs.existsSync(localPath) || !fs.statSync(localPath).isFile()) {
        missingSriAssets += 1;
        missingSriAssetReferences.push(pageRelative + ' -> ' + reference + ' (' + path.relative(assetRoot, localPath).split(path.sep).join('/') + ')');
        continue;
      }
      localSriReferences += 1;
      const bytes = fs.readFileSync(localPath);
      const supported = integrity.trim().split(/\s+/).filter(token => /^(?:sha256|sha384|sha512)-[A-Za-z0-9+/]+={0,2}$/.test(token));
      const matches = supported.some(token => {
        const separator = token.indexOf('-');
        return token.slice(separator + 1) === createHash(token.slice(0, separator)).update(bytes).digest('base64');
      });
      if (!matches) invalidSri += 1;
    }
  }
  if (badClosingTags) throw new Error('Compiled HTML contains ' + badClosingTags + ' malformed script/style closing tag(s).');
  if (missingDimensions) throw new Error('Compiled HTML has ' + missingDimensions + ' image(s) without explicit intrinsic width and height.');
  if (imageDecodePolicyFailures) throw new Error('Compiled HTML has ' + imageDecodePolicyFailures + ' non-eager image(s) without decoding="async".');
  if (missingSriAssets) throw new Error('Compiled HTML references ' + missingSriAssets + ' missing local SRI asset(s): ' + missingSriAssetReferences.join(' | '));
  if (invalidSri) throw new Error('Compiled HTML contains ' + invalidSri + ' local SRI mismatch(es).');
  if (!localSriReferences) throw new Error('No local SRI references were checked in compiled HTML.');
  outputAudit = htmlFiles.length + ' HTML pages, ' + imageCount + ' images (' + asyncImages + '/' + nonEagerImageCount + ' non-eager async), ' +
    localSriReferences + ' local SRI references, 3 exact Stillwater inline styles allowed by CSP, 0 missing assets/mismatches, 0 malformed closing tags.';
}

console.log(
  'Diagnostics integrity verified (' + (distMode ? 'compiled output' : 'source') + '): ' +
  'health-check.js SHA-256=' + healthHash.slice(0, 16) +
  ', lazy-loader SRI=' + healthSri +
  ', URL cache key=' + healthVersion +
  ', homepage Control Panel SRI=' + panelSri +
  ', offline shell pre-cache verified; ' + manifestStatus + '; output audit: ' + outputAudit + '.'
);
