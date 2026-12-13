import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '..');
const read = path => readFile(resolve(root, path), 'utf8');
const digest = (algorithm, value) => createHash(algorithm).update(value).digest();
const hex = value => value.toString('hex');
const sri = (algorithm, value) => algorithm + '-' + digest(algorithm, value).toString('base64');
const failures = [];
const runtime = await read('runtime/site-runtime-current.js');
const index = await read('index.html');
const bootstrap = await read('apps/tools/applications-tools-bootstrap.js');
const categoryAssets = [
  { id: 'tiny-games', path: 'runtime/projects/categories/projects-category-tiny-games.js', algorithm: 'sha384' },
  { id: 'creative-tools', path: 'runtime/projects/categories/projects-category-creative-tools.js', algorithm: 'sha256' },
];
for (const item of categoryAssets) {
  const declaration = runtime.split(/\r?\n/).find(line => line.includes('"' + item.id + '"') && line.includes(item.path));
  assert.ok(declaration, 'Missing ' + item.id + ' source integrity declaration in runtime manifest.');
  const match = declaration.match(/hash:\s*"([a-f0-9]+)"\s*,\s*integrity:\s*"(sha(?:256|384)-[^"]+)"/);
  assert.ok(match, 'Malformed ' + item.id + ' integrity declaration.');
  const source = await read(item.path);
  const actualHash = hex(digest('sha256', source));
  const actualIntegrity = sri(item.algorithm, source);
  console.log(item.id + ' SHA-256 actual: ' + actualHash);
  console.log(item.id + ' SRI actual: ' + actualIntegrity);
  if (match[1] !== actualHash || match[2] !== actualIntegrity) {
    failures.push(item.id + ' manifest mismatch. Declared hash=' + match[1] + ', actual=' + actualHash +
      '; declared integrity=' + match[2] + ', actual=' + actualIntegrity);
  }
}
const runtimeHash = hex(digest('sha256', runtime));
const cacheTags = [...index.matchAll(/runtime\/site-runtime-current\.js\?v=sha256-([a-f0-9]{64})/g)];
const runtimeIntegrityTags = [...index.matchAll(/runtime\/site-runtime-current\.js\?v=sha256-[a-f0-9]{64}[^>]*integrity=\"(sha256-[^\"]+)\"/g)];
assert.equal(cacheTags.length, 2, 'index.html must use the current runtime cache version for both preload and execution.');
assert.equal(runtimeIntegrityTags.length, 2, 'Both runtime preload and execution must declare SHA-256 integrity.');
const actualRuntimeSRI = 'sha256-' + digest('sha256', await read('runtime/site-runtime-current.js')).toString('base64');
for (const [index, tag] of runtimeIntegrityTags.entries()) if (tag[1] !== actualRuntimeSRI) failures.push('index.html runtime SRI ' + (index + 1) + ' mismatch. Declared=' + tag[1] + ', actual=' + actualRuntimeSRI);
console.log('site-runtime-current.js SHA-256 actual: ' + runtimeHash);
for (const [index, tag] of cacheTags.entries()) {
  if (tag[1] !== runtimeHash) failures.push('index.html runtime cache version ' + (index + 1) + ' mismatch. Declared=' + tag[1] + ', actual=' + runtimeHash);
}


const coreSource = await read('runtime/projects/projects-core.js');
const coreHash = hex(digest('sha256', coreSource));
const coreIntegrity = sri('sha384', coreSource);
const coreDeclaration = runtime.match(/file: "runtime\/projects\/projects-core\.js", hash: "([a-f0-9]{64})", integrity: "(sha384-[^"]+)"/);
const corePrefetchHash = runtime.match(/file: "runtime\/projects\/projects-core\.js", hash: "([a-f0-9]{64})", as: "script"/);
assert.ok(coreDeclaration && corePrefetchHash, 'Project core must have script and prefetch integrity declarations.');
console.log('projects-core.js SHA-256 actual: ' + coreHash);
console.log('projects-core.js SRI actual: ' + coreIntegrity);
if (coreDeclaration[1] !== coreHash || coreDeclaration[2] !== coreIntegrity || corePrefetchHash[1] !== coreHash) {
  failures.push('Project core manifest mismatch. Loader hash=' + coreDeclaration[1] + ', actual=' + coreHash +
    '; loader SRI=' + coreDeclaration[2] + ', actual=' + coreIntegrity + '; prefetch hash=' + corePrefetchHash[1]);
}


const toolsBootstrap = await read('apps/tools/applications-tools-bootstrap.js');
const toolsHtml = await read('applications-tools-apps.html');
const toolsBootstrapIntegrity = sri('sha384', toolsBootstrap);
const toolsBootstrapTag = toolsHtml.match(/<script[^>]+src="apps\/tools\/applications-tools-bootstrap\.js"[^>]+integrity="(sha384-[^"]+)"/);
assert.ok(toolsBootstrapTag, 'Applications & Tools page must pin its bootstrap script integrity.');
console.log('Applications & Tools bootstrap SRI actual: ' + toolsBootstrapIntegrity);
if (toolsBootstrapTag[1] !== toolsBootstrapIntegrity) {
  failures.push('Applications & Tools bootstrap SRI mismatch. Declared=' + toolsBootstrapTag[1] + ', actual=' + toolsBootstrapIntegrity);
}

const styleSource = await read('runtime/projects/projects-styles.css');
const styleHash = hex(digest('sha256', styleSource));
const styleIntegrity = sri('sha384', styleSource);
const styleHashTag = runtime.match(/const PROJECT_STYLES_SHA256 = '([a-f0-9]{64})'/);
const stylePrefetchHash = runtime.match(/file: "runtime\/projects\/projects-styles\.css", hash: "([a-f0-9]{64})", as: "style"/);
  assert.ok(stylePrefetchHash, 'The shared stylesheet prefetch hint must have an explicit SHA-256 digest.');
const styleSriTag = runtime.match(/const PROJECT_STYLES_SRI = '(sha384-[^']+)'/);
assert.ok(styleHashTag && styleSriTag, 'The shared project stylesheet must have SHA-256 and SHA-384 declarations.');
console.log('projects-styles.css SHA-256 actual: ' + styleHash);
console.log('projects-styles.css SRI actual: ' + styleIntegrity);
if (styleHashTag[1] !== styleHash || styleSriTag[1] !== styleIntegrity || stylePrefetchHash[1] !== styleHash) {
  failures.push('Project stylesheet manifest mismatch. Declared hash=' + styleHashTag[1] + ', actual=' + styleHash +
    '; declared integrity=' + styleSriTag[1] + ', actual=' + styleIntegrity +
    '; prefetch hash=' + stylePrefetchHash[1] + ', actual=' + styleHash);
}

const vantaSource = await read('apps/creative/vanta-deck-app.js');
const vantaHash = sri('sha384', vantaSource);
const vantaTag = bootstrap.match(/['"]apps\/creative\/vanta-deck-app\.js['"]\s*:\s*['"](sha384-[^'"]+)['"]/);
assert.ok(vantaTag, 'VANTA DECK must have an explicit SHA-384 source integrity declaration.');
console.log('VANTA DECK SRI actual: ' + vantaHash);
if (vantaTag[1] !== vantaHash) failures.push('VANTA DECK bootstrap integrity mismatch. Declared=' + vantaTag[1] + ', actual=' + vantaHash);

if (failures.length) {
  for (const failure of failures) console.error('INTEGRITY FAILURE: ' + failure);
  process.exitCode = 1;
} else {
  console.log('Legacy app source integrity and cache-version checks passed.');
}
