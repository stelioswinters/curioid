#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const overlayRoot = path.resolve(process.argv[3] || '.github/live-overrides');
const allowedExtensions = new Set([
  '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.png',
  '.webp', '.txt', '.xml', '.ico', '.woff', '.woff2', '.ttf', '.otf',
]);
const maxAssetBytes = 10 * 1024 * 1024;
const maxBatchBytes = 20 * 1024 * 1024;

async function exists(file) {
  try { await fs.access(file); return true; } catch { return false; }
}

async function collect(directory, relative = '') {
  const found = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'README.md' || entry.name.startsWith('.')) continue;
    const rel = path.posix.join(relative, entry.name);
    const absolute = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Symlinks are not allowed in live overrides: ' + rel);
    if (entry.isDirectory()) found.push(...await collect(absolute, rel));
    else if (entry.isFile()) found.push({ absolute, relative: rel });
  }
  return found;
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}
function sri(bytes, algorithm = 'sha384') {
  return algorithm + '-' + crypto.createHash(algorithm).update(bytes).digest('base64');
}
function inside(root, file) {
  return file === root || file.startsWith(root + path.sep);
}

async function applyOverrides() {
  if (!(await exists(overlayRoot))) {
    console.log('No live override directory exists. Nothing to apply.');
    return;
  }
  const overlays = await collect(overlayRoot);
  if (!overlays.length) {
    console.log('No live override assets are present. Nothing to apply.');
    return;
  }
  const changed = new Set();
  let totalBytes = 0;
  for (const item of overlays) {
    const extension = path.extname(item.relative).toLowerCase();
    if (!allowedExtensions.has(extension)) {
      throw new Error('Unsupported live override type: ' + item.relative + '. HTML and hosting configuration require a full release.');
    }
    const parts = item.relative.split('/');
    const leaf = parts.at(-1).toLowerCase();
    if (leaf === '_headers' || leaf === '_redirects' || /^(?:service-worker(?:-[a-z0-9-]+)?|sw)\.(?:js|mjs)$/.test(leaf)) {
      throw new Error('Hosting headers, redirects and service-worker source require a full release: ' + item.relative);
    }
    if (parts.some(part => !part || part === '.' || part === '..')) {
      throw new Error('Unsafe live override path: ' + item.relative);
    }
    const destination = path.resolve(dist, ...parts);
    if (!inside(dist, destination) || destination === dist) {
      throw new Error('Live override escaped the Pages output directory: ' + item.relative);
    }
    const sourceStat = await fs.stat(item.absolute);
    if (!sourceStat.isFile() || sourceStat.size > maxAssetBytes) {
      throw new Error('Live override is not a regular file or exceeds 10 MiB: ' + item.relative);
    }
    if (!(await exists(destination))) {
      throw new Error('Live override target does not exist in the latest full-release artifact: ' + item.relative);
    }
    totalBytes += sourceStat.size;
    if (totalBytes > maxBatchBytes) throw new Error('Live override batch exceeds 20 MiB.');
    await fs.copyFile(item.absolute, destination);
    changed.add(item.relative);
    console.log('Applied live override: ' + item.relative + ' (' + sourceStat.size + ' bytes)');
  }

  // The Health Check is loaded lazily with both a SHA-384 pin and a content hash.
  // Refresh both declarations whenever its module is replaced.
  if (changed.has('runtime/diagnostics/health-check.js')) {
    const healthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
    const panelPath = path.join(dist, 'site-control-panel.js');
    const healthBytes = await fs.readFile(healthPath);
    let panel = await fs.readFile(panelPath, 'utf8');
    const integrityPattern = /script\.integrity\s*=\s*(['"])sha384-[A-Za-z0-9+/=]+\1/g;
    const integrityMatches = [...panel.matchAll(integrityPattern)];
    if (integrityMatches.length !== 1) {
      throw new Error('Expected exactly one Health Check SHA-384 pin in site-control-panel.js; found ' + integrityMatches.length + '.');
    }
    const versionPattern = /url\.searchParams\.set\(\s*(['"])v\1\s*,\s*(['"])[a-f0-9]{16}\2\s*\)/g;
    const versionMatches = [...panel.matchAll(versionPattern)];
    if (versionMatches.length !== 1) {
      throw new Error('Expected exactly one Health Check cache key in site-control-panel.js; found ' + versionMatches.length + '.');
    }
    const healthSri = sri(healthBytes, 'sha384');
    const healthVersion = sha256(healthBytes).slice(0, 16);
    panel = panel.replace(integrityPattern, "script.integrity = '" + healthSri + "'");
    panel = panel.replace(versionPattern, "url.searchParams.set('v', '" + healthVersion + "')");
    await fs.writeFile(panelPath, panel);
    changed.add('site-control-panel.js');
    console.log('Refreshed lazy Health Check SRI and cache key: ' + healthSri + ' / ' + healthVersion);
  }

  // Refresh the service-worker shell cache so installed clients do not retain
  // a pre-patch version of the homepage, Control Panel, or diagnostics module.
  const workerPath = path.join(dist, 'service-worker-current.js');
  let worker = await fs.readFile(workerPath, 'utf8');
  const cacheMatch = worker.match(/const CACHE_NAME\s*=\s*(['"])curioid-v2-runtime-shell-([^'"]+)\1;/);
  if (!cacheMatch) throw new Error('Could not identify the versioned CURIOID service-worker cache.');
  const oldCache = 'curioid-v2-runtime-shell-' + cacheMatch[2];
  const numericCacheVersion = /^r(\d+)$/.exec(cacheMatch[2]);
  const nextCache = 'curioid-v2-runtime-shell-' + (numericCacheVersion
    ? 'r' + (Number(numericCacheVersion[1]) + 1)
    : 'r1');
  worker = worker.replace(cacheMatch[0], "const CACHE_NAME = '" + nextCache + "';");
  const obsoletePattern = /const OBSOLETE_CACHE_NAMES\s*=\s*new Set\(\[([\s\S]*?)\]\);/;
  const obsoleteMatch = worker.match(obsoletePattern);
  if (!obsoleteMatch) throw new Error('Could not identify the service-worker obsolete-cache list.');
  if (!obsoleteMatch[1].includes("'" + oldCache + "'") && !obsoleteMatch[1].includes('"' + oldCache + '"')) {
    worker = worker.replace(obsoletePattern, (whole, entries) =>
      "const OBSOLETE_CACHE_NAMES = new Set([\n  '" + oldCache + "'," + entries + ']);'
    );
  }
  await fs.writeFile(workerPath, worker);
  changed.add('service-worker-current.js');
  console.log('Bumped offline shell cache to ' + nextCache + ' and scheduled ' + oldCache + ' for removal.');

  // Repair local Subresource Integrity values for every HTML page that links
  // to a changed asset (including the Control Panel loader when Health Check changes).
  const htmlFiles = [];
  async function findHtml(directory, relative = '') {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      const rel = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) await findHtml(absolute, rel);
      else if (entry.isFile() && /\.html?$/i.test(entry.name)) htmlFiles.push({ absolute, relative: rel });
    }
  }
  await findHtml(dist);
  const panelSri = changed.has('site-control-panel.js')
    ? sri(await fs.readFile(path.join(dist, 'site-control-panel.js')), 'sha384')
    : null;
  let integrityUpdates = 0;
  let lazyPanelPinUpdates = 0;
  for (const page of htmlFiles) {
    const original = await fs.readFile(page.absolute, 'utf8');
    const pageDirectory = path.posix.dirname('/' + page.relative) + '/';
    const tags = [...original.matchAll(/<(?:script|link|img|audio|video|source)\b[^>]*>/gi)];
    if (!tags.length) continue;
    let updated = '';
    let cursor = 0;
    for (const match of tags) {
      updated += original.slice(cursor, match.index);
      let tag = match[0];
      const integrity = tag.match(/\bintegrity\s*=\s*(["'])(.*?)\1/i);
      const source = tag.match(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/i);
      const panelPin = tag.match(/\bdata-panel-sri\s*=\s*(["'])(.*?)\1/i);
      if (panelSri && source && panelPin && /(?:^|\/)site-control-panel\.js(?:[?#]|$)/i.test(source[2].trim())) {
        const nextPanelPin = 'data-panel-sri=' + panelPin[1] + panelSri + panelPin[1];
        if (panelPin[0] !== nextPanelPin) {
          tag = tag.replace(panelPin[0], nextPanelPin);
          lazyPanelPinUpdates += 1;
        }
      }
      if (integrity && source) {
        try {
          const url = new URL(source[2].trim(), 'https://curioid.invalid' + pageDirectory);
          if (url.origin === 'https://curioid.invalid') {
            const assetPath = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
            if (inside(dist, assetPath) && await exists(assetPath)) {
              const bytes = await fs.readFile(assetPath);
              const algorithms = [...new Set(integrity[2].trim().split(/\s+/)
                .map(token => token.split('-', 1)[0])
                .filter(name => ['sha256', 'sha384', 'sha512'].includes(name)))];
              if (algorithms.length) {
                const nextIntegrity = algorithms.map(name => sri(bytes, name)).join(' ');
                if (nextIntegrity !== integrity[2]) {
                  tag = tag.replace(integrity[0], 'integrity=' + integrity[1] + nextIntegrity + integrity[1]);
                  integrityUpdates += 1;
                }
              }
            }
          }
        } catch (error) {
          throw new Error('Could not refresh SRI in ' + page.relative + ': ' + String(error?.message || error));
        }
      }
      updated += tag;
      cursor = match.index + match[0].length;
    }
    updated += original.slice(cursor);
    if (updated !== original) await fs.writeFile(page.absolute, updated);
  }

  // Validate that updated scripts still parse before the resulting artifact is deployed.
  for (const relative of changed) {
    const extension = path.extname(relative).toLowerCase();
    if (extension === '.js' || extension === '.mjs') {
      const file = path.resolve(dist, ...relative.split('/'));
      const { spawnSync } = await import('node:child_process');
      const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      if (check.status !== 0) throw new Error('JavaScript syntax check failed for ' + relative + ':\n' + (check.stderr || check.stdout));
    }
  }

  console.log('Live patch batch ready: ' + changed.size + ' output assets updated; ' + integrityUpdates + ' HTML SRI reference(s) and ' + lazyPanelPinUpdates + ' lazy Control Panel pin(s) refreshed.');
}

await applyOverrides().catch(error => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
