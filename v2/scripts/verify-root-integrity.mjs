import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';

const root = resolve(process.cwd(), '..');
const read = path => readFile(resolve(root, path), 'utf8');
const digest = (algorithm, value) => createHash(algorithm).update(value).digest();
const hex = value => value.toString('hex');
const sri = (algorithm, value) => algorithm + '-' + digest(algorithm, value).toString('base64');
const failures = [];
const runtime = await read('runtime/site-runtime-current.js');
const indexHtml = await read('index.html');
const categoryStart = runtime.indexOf('const PROJECT_CATEGORY_ASSETS = Object.freeze({');
assert.notEqual(categoryStart, -1, 'The shared runtime must declare the lazy category asset manifest.');
const categoryEnd = runtime.indexOf('\n      });', categoryStart);
assert.ok(categoryEnd > categoryStart, 'The lazy category asset manifest must be closed.');
const categoryManifest = runtime.slice(categoryStart, categoryEnd);
const categoryAssets = [...categoryManifest.matchAll(
  /^\s*"([^"]+)"\s*:\s*\{\s*file:\s*"([^"]+)",\s*hash:\s*"([a-f0-9]{64})",\s*integrity:\s*"(sha(?:256|384|512)-[^"]+)"\s*\},?$/gm
)].map(match => ({ id: match[1], path: match[2], hash: match[3], integrity: match[4] }));
assert.equal(categoryAssets.length, 7, 'All seven lazy-loaded category bundles must be covered by integrity verification.');
assert.equal(new Set(categoryAssets.map(item => item.id)).size, categoryAssets.length, 'Category asset IDs must be unique.');
assert.equal(new Set(categoryAssets.map(item => item.path)).size, categoryAssets.length, 'Category asset paths must be unique.');
for (const item of categoryAssets) {
  assert.ok(item.path.startsWith('runtime/projects/categories/'), item.id + ' must resolve to a category bundle.');
  const source = await read(item.path);
  const actualHash = hex(digest('sha256', source));
  const algorithm = item.integrity.slice(0, item.integrity.indexOf('-'));
  const actualIntegrity = sri(algorithm, source);
  console.log(item.id + ' SHA-256 actual: ' + actualHash);
  console.log(item.id + ' SRI actual: ' + actualIntegrity);
  if (item.hash !== actualHash || item.integrity !== actualIntegrity) {
    failures.push(item.id + ' manifest mismatch. Declared hash=' + item.hash + ', actual=' + actualHash +
      '; declared integrity=' + item.integrity + ', actual=' + actualIntegrity);
  }
}

async function verifyHtmlAssetPins(htmlPath) {
  const html = await read(htmlPath);
  const tags = html.match(/<(?:script|link)\b[^>]*>/gi) || [];
  let checked = 0;
  for (const tag of tags) {
    const tagName = tag.match(/^<([a-z]+)/i)?.[1]?.toLowerCase();
    const attribute = name => {
      const doubleQuoted = tag.match(new RegExp('\\b' + name + '=\"([^\"]*)\"', 'i'));
      const singleQuoted = tag.match(new RegExp(\"\\\\b\" + name + \"='([^']*)'\", 'i'));
      return doubleQuoted?.[1] || singleQuoted?.[1] || '';
    };
    const url = attribute(tagName === 'script' ? 'src' : 'href');
    const integrity = attribute('integrity');
    if (!url || !integrity || /^(?:[a-z]+:)?\/\//i.test(url) || /^(?:data|blob):/i.test(url)) continue;
    const clean = decodeURIComponent(url.split(/[?#]/, 1)[0]);
    const absolute = resolve(root, clean);
    const rel = relative(root, absolute);
    assert.ok(rel && rel !== '..' && !rel.startsWith('..' + sep),
      htmlPath + ' contains an unsafe local asset URL: ' + url);
    const source = await read(clean);
    const integrityTokens = integrity.trim().split(/\s+/);
    const declared = integrityTokens.map(token => {
      const match = token.match(/^(sha256|sha384|sha512)-([A-Za-z0-9+/=]+)$/);
      return match ? { algorithm: match[1], value: token } : null;
    }).filter(Boolean);
    assert.ok(declared.length, htmlPath + ' has malformed SRI for ' + url);
    if (!declared.some(item => sri(item.algorithm, source) === item.value)) {
      failures.push(htmlPath + ' SRI mismatch for ' + url + '. Declared=' + integrity);
    }
    checked++;
  }
  assert.ok(checked > 0, htmlPath + ' must contain locally pinned scripts/styles.');
  console.log(htmlPath + ': ' + checked + ' local SRI-pinned assets verified.');
}
await verifyHtmlAssetPins('index.html');
await verifyHtmlAssetPins('applications-tools-apps.html');

const runtimeHash = hex(digest('sha256', runtime));
const cacheTags = [...indexHtml.matchAll(/runtime\/site-runtime-current\.js\?v=sha256-([a-f0-9]{64})/g)];
const runtimeIntegrityTags = [...indexHtml.matchAll(/runtime\/site-runtime-current\.js\?v=sha256-[a-f0-9]{64}[^>]*integrity="(sha256-[^"]+)"/g)];
assert.equal(cacheTags.length, 2, 'index.html must use the current runtime cache version for both preload and execution.');
assert.equal(runtimeIntegrityTags.length, 2, 'Both runtime preload and execution must declare SHA-256 integrity.');
const actualRuntimeSRI = sri('sha256', runtime);
for (const [position, tag] of runtimeIntegrityTags.entries()) {
  if (tag[1] !== actualRuntimeSRI) failures.push('index.html runtime SRI ' + (position + 1) + ' mismatch. Declared=' + tag[1] + ', actual=' + actualRuntimeSRI);
}
console.log('site-runtime-current.js SHA-256 actual: ' + runtimeHash);
for (const [position, tag] of cacheTags.entries()) {
  if (tag[1] !== runtimeHash) failures.push('index.html runtime cache version ' + (position + 1) + ' mismatch. Declared=' + tag[1] + ', actual=' + runtimeHash);
}

const coreSource = await read('runtime/projects/projects-core.js');
const coreHash = hex(digest('sha256', coreSource));
const coreIntegrity = sri('sha384', coreSource);
const coreDeclaration = runtime.match(/file: "runtime\/projects\/projects-core\.js", hash: "([a-f0-9]{64})", integrity: "(sha384-[^"]+)"/);
const corePrefetchHash = runtime.match(/file: "runtime\/projects\/projects-core\.js", hash: "([a-f0-9]{64})", as: "script"/);
assert.ok(coreDeclaration && corePrefetchHash, 'Project core must have script and prefetch integrity declarations.');
if (coreDeclaration[1] !== coreHash || coreDeclaration[2] !== coreIntegrity || corePrefetchHash[1] !== coreHash) {
  failures.push('Project core manifest mismatch. Loader hash=' + coreDeclaration[1] + ', actual=' + coreHash +
    '; loader SRI=' + coreDeclaration[2] + ', actual=' + coreIntegrity + '; prefetch hash=' + corePrefetchHash[1]);
}
console.log('projects-core.js SHA-256 actual: ' + coreHash);
console.log('projects-core.js SRI actual: ' + coreIntegrity);

const styleSource = await read('runtime/projects/projects-styles.css');
const styleHash = hex(digest('sha256', styleSource));
const styleIntegrity = sri('sha384', styleSource);
const styleHashTag = runtime.match(/const PROJECT_STYLES_SHA256 = '([a-f0-9]{64})'/);
const styleSriTag = runtime.match(/const PROJECT_STYLES_SRI = '(sha384-[^']+)'/);
const stylePrefetchHash = runtime.match(/file: "runtime\/projects\/projects-styles\.css", hash: "([a-f0-9]{64})", as: "style"/);
assert.ok(styleHashTag && styleSriTag && stylePrefetchHash, 'The shared project stylesheet must have loader, SRI and prefetch digest declarations.');
if (styleHashTag[1] !== styleHash || styleSriTag[1] !== styleIntegrity || stylePrefetchHash[1] !== styleHash) {
  failures.push('Project stylesheet manifest mismatch. Declared hash=' + styleHashTag[1] + ', actual=' + styleHash +
    '; declared integrity=' + styleSriTag[1] + ', actual=' + styleIntegrity +
    '; prefetch hash=' + stylePrefetchHash[1] + ', actual=' + styleHash);
}
console.log('projects-styles.css SHA-256 actual: ' + styleHash);
console.log('projects-styles.css SRI actual: ' + styleIntegrity);

const toolsBootstrap = await read('apps/tools/applications-tools-bootstrap.js');
const bootstrapBundles = [...toolsBootstrap.matchAll(
  /['"]([^'"]+\.js)['"]\s*:\s*['"](sha(?:256|384|512)-[^'"]+)['"]/g
)].map(match => ({ path: match[1], integrity: match[2] }));
assert.ok(bootstrapBundles.length >= 2, 'Applications & Tools must declare its dynamic script bundles.');
for (const item of bootstrapBundles) {
  const source = await read(item.path);
  const algorithm = item.integrity.slice(0, item.integrity.indexOf('-'));
  const actualIntegrity = sri(algorithm, source);
  if (actualIntegrity !== item.integrity) {
    failures.push('Applications & Tools dynamic bundle SRI mismatch for ' + item.path +
      '. Declared=' + item.integrity + ', actual=' + actualIntegrity);
  }
  console.log(item.path + ' SRI actual: ' + actualIntegrity);
}

if (failures.length) {
  for (const failure of failures) console.error('INTEGRITY FAILURE: ' + failure);
  process.exitCode = 1;
} else {
  console.log('All seven category bundles, pinned page assets, shared services and dynamic tools bundles passed SRI/cache verification.');
}
