import { createHash } from 'node:crypto';
import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = new URL('https://stelioswinters.com/curioid/');
const SHA = process.env.GITHUB_SHA || 'manual-run';
const HTML_PATHS = new Set([
  'index.html',
  'applications-tools-apps.html',
  'chroma-loom.html',
  'curioids.html',
  'doors98-v86-frame.html',
  'duo.html',
  'music-audio-apps.html',
  'spark-palace.html'
]);
let probeCounter = 0;

function attributes(tag) {
  const values = {};
  for (const match of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g)) {
    values[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return values;
}

function metaValue(html, name) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if ((attrs.name || '').toLowerCase() === name.toLowerCase()) return attrs.content || '';
  }
  return '';
}

function parseWorkerManifest(source, label) {
  const block = source.match(/const\s+EXPECTED_SHA256\s*=\s*Object\.freeze\(\s*\{([\s\S]*?)\}\s*\)\s*;/);
  if (!block) throw new Error(label + ': EXPECTED_SHA256 manifest is missing.');
  const result = {};
  for (const match of block[1].matchAll(/["']([^"']+)["']\s*:\s*["']([a-f0-9]{64})["']/gi)) {
    if (result[match[1]]) throw new Error(label + ': duplicate manifest path ' + match[1]);
    result[match[1]] = match[2].toLowerCase();
  }
  if (!Object.keys(result).length) throw new Error(label + ': no SHA-256 assets were parsed.');
  return result;
}

function inlineCspProblems(html, label) {
  const meta = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(match => attributes(match[0]))
    .find(attrs => (attrs['http-equiv'] || '').toLowerCase() === 'content-security-policy');
  if (!meta?.content) return [label + ': Content Security Policy meta element is missing.'];
  const policy = meta.content.replaceAll('&#x27;', "'").replaceAll('&#39;', "'");
  const scriptDirective = policy.split(';').map(part => part.trim()).find(part => /^script-src\b/i.test(part)) || '';
  if (!scriptDirective) return [label + ': CSP script-src directive is missing.'];
  const errors = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = attributes(match[1]);
    const type = (attrs.type || '').toLowerCase();
    const body = match[2];
    if (attrs.src || type === 'application/json' || type === 'application/ld+json' || !body.trim()) continue;
    const digest = 'sha256-' + createHash('sha256').update(body, 'utf8').digest('base64');
    if (!scriptDirective.includes("'" + digest + "'")) errors.push(label + ': published inline script CSP hash mismatch (' + digest + ').');
  }
  return errors;
}

function documentProblems(html, release, documentPath, label) {
  const errors = [];
  const actualRelease = metaValue(html, 'curioid-release');
  const actualDocument = metaValue(html, 'curioid-document');
  if (actualRelease !== release) errors.push(label + ': release marker ' + (actualRelease || '(missing)') + ', expected ' + release + '.');
  if (actualDocument !== documentPath) errors.push(label + ': document marker ' + (actualDocument || '(missing)') + ', expected ' + documentPath + '.');
  errors.push(...inlineCspProblems(html, label));
  return errors;
}

function probeUrl(relative, base = SITE) {
  const url = new URL(relative, base);
  url.searchParams.set('__curioid_ci_probe', SHA.slice(0, 16) + '-' + Date.now() + '-' + (++probeCounter));
  return url;
}

async function request(url) {
  const response = await fetch(url, {
    cache: 'no-store',
    redirect: 'follow',
    headers: {
      'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9'
    },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) {
    const body = (await response.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 180);
    const edge = ['server','cf-ray','cf-mitigated','x-cache'].map(name => name + '=' + (response.headers.get(name) || 'n/a')).join(', ');
    throw new Error(url.pathname + ': HTTP ' + response.status + '; ' + edge + '; body=' + body);
  }
  if (new URL(response.url).origin !== SITE.origin) throw new Error(url.pathname + ': redirected outside the CURIOID origin.');
  return response;
}

function parseRelease(source) {
  return (source.match(/const\s+RELEASE_ID\s*=\s*['"]([^'"]+)['"]/) || [])[1] || '';
}

function compareManifests(expected, actual, label) {
  const errors = [];
  const expectedPaths = Object.keys(expected);
  const actualPaths = Object.keys(actual);
  for (const file of expectedPaths) {
    if (actual[file] !== expected[file]) errors.push(label + ': published hash differs for ' + file + '.');
  }
  for (const file of actualPaths) {
    if (!(file in expected)) errors.push(label + ': unexpected published manifest entry ' + file + '.');
  }
  return errors;
}

async function mapConcurrent(items, concurrency, callback) {
  const failures = [];
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      const item = items[index];
      try { await callback(item); }
      catch (error) { failures.push(String(item[0]) + ': ' + String(error?.message || error)); }
    }
  }));
  return failures;
}

async function verifyAsset(pathname, expectedHash, base, htmlDocumentPath = '') {
  const url = probeUrl(pathname, base);
  const response = await request(url);
  if (htmlDocumentPath) {
    const html = await response.text();
    const errors = documentProblems(html, release, htmlDocumentPath, pathname);
    if (errors.length) throw new Error(errors.join(' '));
    return;
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expectedHash) throw new Error('SHA-256 mismatch; expected ' + expectedHash + ', received ' + actual);
}

const homeSource = await readFile(path.join(ROOT, 'index.html'), 'utf8');
const localWorker = await readFile(path.join(ROOT, 'service-worker-current.js'), 'utf8');
const localHypnograftWorker = await readFile(path.join(ROOT, 'hypnograft/sw.js'), 'utf8');
const release = metaValue(homeSource, 'curioid-release');
if (!/^v0\.1\.\d+$/.test(release)) throw new Error('Local homepage release marker is malformed.');
if (parseRelease(localWorker) !== release) throw new Error('Local homepage and root service-worker releases do not match.');

const localRootManifest = parseWorkerManifest(localWorker, 'Local root service worker');
const localHypnograftManifest = parseWorkerManifest(localHypnograftWorker, 'Local HYPNOGRAFT service worker');
const runtimeHash = localRootManifest['site-runtime-current.js'];
if (!runtimeHash) throw new Error('Root service-worker manifest does not pin site-runtime-current.js.');
const runtimeUrlHash = (homeSource.match(/site-runtime-current\.js\?v=sha256-([a-f0-9]{64})/) || [])[1];
if (runtimeUrlHash !== runtimeHash) throw new Error('Homepage runtime URL hash and service-worker hash manifest do not match.');
const expectedIntegrity = 'sha256-' + Buffer.from(runtimeHash, 'hex').toString('base64');
const runtimePreloadTag = [...homeSource.matchAll(/<link\b[^>]*>/gi)]
  .map(match => attributes(match[0]))
  .find(attrs => (attrs.href || '').includes('site-runtime-current.js'));
const runtimeScriptTag = [...homeSource.matchAll(/<script\b[^>]*>/gi)]
  .map(match => attributes(match[0]))
  .find(attrs => (attrs.src || '').includes('site-runtime-current.js'));
if (!runtimePreloadTag || !runtimeScriptTag ||
    ![runtimePreloadTag.integrity, runtimeScriptTag.integrity].every(value => value === expectedIntegrity)) {
  throw new Error('Homepage runtime preload/script SRI does not match the offline-shell manifest.');
}

let rootHtml = '';
let explicitHtml = '';
let rootWorkerSource = '';
let confirmed = false;
let lastPollError = 'The live host has not served the expected release yet.';
for (let attempt = 1; attempt <= 12; attempt++) {
  try {
    const [rootResponse, explicitResponse, workerResponse] = await Promise.all([
      request(probeUrl('./')),
      request(probeUrl('index.html')),
      request(probeUrl('service-worker-current.js?release=' + encodeURIComponent(release)))
    ]);
    rootHtml = await rootResponse.text();
    explicitHtml = await explicitResponse.text();
    rootWorkerSource = await workerResponse.text();
    const rootProblems = documentProblems(rootHtml, release, 'index.html', '/curioid/');
    const explicitProblems = documentProblems(explicitHtml, release, 'index.html', '/curioid/index.html');
    const remoteWorkerRelease = parseRelease(rootWorkerSource);
    if (!rootProblems.length && !explicitProblems.length && remoteWorkerRelease === release) {
      confirmed = true;
      const missingHeaders = ['x-content-type-options', 'referrer-policy', 'strict-transport-security', 'permissions-policy']
        .filter(name => !rootResponse.headers.get(name));
      if (missingHeaders.length) console.warn('Host response-header follow-up: missing ' + missingHeaders.join(', ') + '.');
      break;
    }
    lastPollError = [...rootProblems, ...explicitProblems, remoteWorkerRelease !== release ? 'Live worker release ' + (remoteWorkerRelease || '(unknown)') + ', expected ' + release + '.' : ''].filter(Boolean).join(' ');
    console.log('Deployment poll ' + attempt + '/12: ' + lastPollError);
  } catch (error) {
    lastPollError = String(error?.message || error);
    console.log('Deployment poll ' + attempt + '/12: ' + lastPollError);
    if (/\bHTTP 403\b/.test(lastPollError)) {
      if (/server=cloudflare/i.test(lastPollError) && /cf-mitigated=challenge/i.test(lastPollError)) {
        const message = 'CURIOID ' + release + ': LIVE DEPLOYMENT UNVERIFIED. Cloudflare challenged the GitHub Actions HTTP probe. Static release and real-browser acceptance have separate results; this runner did not verify production response headers or asset hashes.';
        console.warn('::warning title=Live deployment remains unverified::' + message);
        if (process.env.GITHUB_STEP_SUMMARY) {
          const summary = [
            '## Live deployment verification: UNVERIFIED',
            '',
            'Cloudflare returned HTTP 403 with `cf-mitigated: challenge` to the GitHub Actions HTTP probe.',
            'This is not recorded as a deployment pass. Static release checks and the independent Chromium browser suite are reported separately.',
            'Production response headers and live asset hashes still require an owner-browser or edge-approved verification path.',
            '',
            'Last probe: `' + lastPollError.replace(/`/g, "'") + '`'
          ].join('\n') + '\n';
          await appendFile(process.env.GITHUB_STEP_SUMMARY, summary, 'utf8');
        }
        process.exit(0);
      }
      throw new Error('CURIOID ' + release + ': LIVE DEPLOYMENT UNVERIFIED. The public host returned HTTP 403 to the GitHub Actions verifier; the host-side response is recorded above. Static release verification passed, but the live deployment and its assets could not be inspected from this runner.');
    }
  }
  if (attempt < 12) await new Promise(resolve => setTimeout(resolve, 10000));
}
if (!confirmed) throw new Error('Live deployment did not converge to ' + release + ' within the verification window. ' + lastPollError);

const liveRootManifest = parseWorkerManifest(rootWorkerSource, 'Live root service worker');
const liveHypnograftResponse = await request(probeUrl('hypnograft/sw.js?release=' + encodeURIComponent(release)));
const liveHypnograftSource = await liveHypnograftResponse.text();
const liveHypnograftManifest = parseWorkerManifest(liveHypnograftSource, 'Live HYPNOGRAFT service worker');
const errors = [
  ...compareManifests(localRootManifest, liveRootManifest, 'Root service worker'),
  ...compareManifests(localHypnograftManifest, liveHypnograftManifest, 'HYPNOGRAFT service worker')
];
if (Object.keys(liveRootManifest).length !== Object.keys(localRootManifest).length) errors.push('Root service worker asset count differs from the local release manifest.');
if (Object.keys(liveHypnograftManifest).length !== Object.keys(localHypnograftManifest).length) errors.push('HYPNOGRAFT service worker asset count differs from the local release manifest.');

const rootHtmlDocs = {
  'index.html': 'index.html',
  'applications-tools-apps.html': 'applications-tools-apps.html',
  'chroma-loom.html': 'chroma-loom.html',
  'curioids.html': 'curioids.html',
  'doors98-v86-frame.html': 'doors98-v86-frame.html',
  'duo.html': 'duo.html',
  'music-audio-apps.html': 'music-audio-apps.html',
  'spark-palace.html': 'spark-palace.html'
};
const rootTasks = Object.entries(liveRootManifest);
const rootFailures = await mapConcurrent(rootTasks, 8, async ([pathname, hash]) => {
  await verifyAsset(pathname, hash, SITE, rootHtmlDocs[pathname] || '');
});
const hypnograftTasks = Object.entries(liveHypnograftManifest);
const hypnograftFailures = await mapConcurrent(hypnograftTasks, 8, async ([pathname, hash]) => {
  const documentPath = pathname === 'index.html' ? 'hypnograft/index.html' : '';
  await verifyAsset(pathname, hash, new URL('hypnograft/', SITE), documentPath);
});
errors.push(...rootFailures, ...hypnograftFailures);
if (errors.length) throw new Error('Published release verification failed:\n' + errors.slice(0, 40).join('\n'));

// Verify the published shell alias and explicit index route stayed aligned and
// that both service-worker manifests match the local release before deployment is considered healthy.
console.log('CURIOID ' + release + ': LIVE DEPLOYMENT PASS (' +
  rootTasks.length + ' root assets, ' + hypnograftTasks.length +
  ' HYPNOGRAFT assets, 9 release-matched HTML documents, inline CSP hashes and runtime SRI).');
