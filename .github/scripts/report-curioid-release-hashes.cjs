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
async function digest(file) {
  const bytes = await readFile(path.join(root, file));
  return {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    sha384: createHash('sha384').update(bytes).digest('base64')
  };
}
async function main() {
  const html = {};
  for (const file of pages) html[file] = (await digest(file)).sha256;
  const css = await digest('visitor-toolbox.css');
  const js = await digest('visitor-toolbox.js');
  const report = {
    websiteRelease: 'v0.1.601',
    html,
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
