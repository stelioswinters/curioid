'use strict';
const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const pages = [
  'index.html',
  'applications-tools-apps.html',
  'chroma-loom.html',
  'curioids.html',
  'doors98-v86-frame.html',
  'duo.html',
  'music-audio-apps.html',
  'spark-palace.html',
  'hypnograft/index.html'
];
function attrMap(tag) {
  const values = {};
  for (const match of tag.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g)) {
    values[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return values;
}
function hash(algo, bytes, encoding) {
  return createHash(algo).update(bytes).digest(encoding);
}
async function digest(file) {
  const bytes = await readFile(path.join(root, file));
  return {
    sha256: hash('sha256', bytes, 'hex'),
    sha256Sri: 'sha256-' + hash('sha256', bytes, 'base64'),
    sha384: hash('sha384', bytes, 'base64')
  };
}
async function inspectPage(file) {
  const source = await readFile(path.join(root, file), 'utf8');
  const cspMeta = [...source.matchAll(/<meta\b[^>]*>/gi)]
    .map(match => attrMap(match[0]))
    .find(attrs => (attrs['http-equiv'] || '').toLowerCase() === 'content-security-policy');
  const scriptSrc = (cspMeta?.content || '').split(';')
    .find(part => /^\s*script-src\b/i.test(part)) || '';
  const allowed = new Set([...scriptSrc.matchAll(/'sha256-([^']+)'/g)].map(match => 'sha256-' + match[1]));
  const scripts = [];
  for (const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = attrMap(match[1]);
    const type = (attrs.type || '').toLowerCase();
    if (attrs.src || type === 'application/json' || type === 'application/ld+json' || !match[2].trim()) continue;
    const digest = 'sha256-' + hash('sha256', match[2], 'base64');
    scripts.push({
      digest,
      allowed: allowed.has(digest),
      preview: match[2].trim().slice(0, 100).replace(/\s+/g, ' ')
    });
  }
  return {
    sha256: hash('sha256', Buffer.from(source, 'utf8'), 'hex'),
    inlineScriptCount: scripts.length,
    missingCspHashes: scripts.filter(script => !script.allowed)
  };
}
async function main() {
  const html = {};
  for (const file of pages) html[file] = await inspectPage(file);
  const css = await digest('visitor-toolbox.css');
  const projectStyles = await digest('projects-styles.css');
  const js = await digest('visitor-toolbox.js');
  const homeSource = await readFile(path.join(root, 'index.html'), 'utf8');
  const releaseTag = [...homeSource.matchAll(/<meta\b[^>]*>/gi)]
    .map(match => attrMap(match[0]))
    .find(attrs => attrs.name === 'curioid-release');
  if (!releaseTag?.content) throw new Error('Homepage curioid-release meta marker is missing.');
  const assets = {};
  for (const file of [
    'projects-category-operating-systems.js',
    'projects-os-echonoise.js',
    'projects-os-food-foundry.js',
    'projects-os-food-foundry-expedition-engine.js',
    'projects-core.js',
    'health-check.js',
    'site-runtime-current.js',
    'index.html',
    'duo-property-rush.js',
    'duo-game-rules.js',
    'duo-game-search-index.js',
    'duo-wave-a-games.js',
    'duo-word-games.js',
    'duo-peer-auth.js',
    'vocal-lexicon.js',
    'service-worker-current.js'
  ]) {
    const current = await digest(file);
    assets[file] = {
      sha256: current.sha256,
      sha256Sri: current.sha256Sri,
      sri: 'sha384-' + current.sha384
    };
  }
  const report = {
    websiteRelease: releaseTag.content,
    html,
    assets,
    projectsStyles: {
      sha256: projectStyles.sha256,
      sha256Sri: projectStyles.sha256Sri,
      sri: 'sha384-' + projectStyles.sha384
    },
    visitorToolbox: {
      cssSha256: css.sha256,
      cssSri: 'sha384-' + css.sha384,
      jsSha256: js.sha256,
      jsSri: 'sha384-' + js.sha384
    }
  };
  process.stdout.write('CURIOID_RELEASE_HASHES=' + JSON.stringify(report) + '\n');
}
main().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.stderr.write('\n');
  process.exitCode = 1;
});
