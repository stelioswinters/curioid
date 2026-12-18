import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import postcss from 'postcss';

const read = relative => readFile(new URL(relative, import.meta.url), 'utf8');
const [binder, category, sourceStyles, wordSource, pageScript, page, packageData, workspaces] = await Promise.all([
  read('../../runtime/projects/os/projects-os-aether.js'),
  read('../../runtime/projects/categories/projects-category-operating-systems.js'),
  read('../../runtime/projects/projects-styles.css'),
  read('../../apps/audio/vocal-lexicon.js'),
  read('../src/scripts/aether-page.js'),
  read('../src/pages/apps/aether/index.astro'),
  read('../package.json').then(JSON.parse),
  read('../src/data/experiences/creative-workspaces.json').then(JSON.parse)
]);

// Preserve the original operating-system binder as the owner of Aether's data.
const manifest = category.match(/'aether-os': Object\.freeze\(\{\s*file: 'runtime\/projects\/os\/projects-os-aether\.js',\s*hash: '([a-f0-9]{64})',\s*integrity: '([^']+)'\s*\}\)/);
assert.ok(manifest, 'The original Aether SRI manifest entry is required.');
assert.equal(createHash('sha256').update(binder).digest('hex'), manifest[1], 'Aether binder SHA-256 must match the source manifest.');
const binderIntegrity = 'sha384-' + createHash('sha384').update(binder).digest('base64');
assert.equal(binderIntegrity, manifest[2], 'Aether binder SHA-384 must match the source manifest.');

const marker = 'function aetherMarkup(){return ';
const markerIndex = category.indexOf(marker);
assert.ok(markerIndex >= 0, 'The original Aether markup function is required.');
const templateStart = category.indexOf(String.fromCharCode(96), markerIndex + marker.length);
const templateEnd = category.indexOf(String.fromCharCode(96) + ';', templateStart + 1);
assert.ok(templateStart >= 0 && templateEnd > templateStart, 'The original Aether markup template could not be isolated.');
const markup = category.slice(templateStart + 1, templateEnd);
assert.ok(markup.includes('<section class="aether-os"'), 'Aether root markup is missing.');
for (const control of ['data-a-node-form', 'data-a-files', 'data-a-import', 'data-a-export-with-attachments', 'data-a-share-dialog']) {
  assert.ok(markup.includes(control), 'Aether markup is missing required control: ' + control);
}
assert.ok(markup.includes('data-a-relink-trigger')&&markup.includes('data-a-relink-file'),'Aether file nodes must expose a reconnect action.');


// Recreate the scoped CSS extraction and compare exact bytes with the generated asset.
const root = postcss.parse(sourceStyles);
function filteredClone(node) {
  if (node.type === 'rule') {
    const selectors = node.selectors.filter(selector => selector.includes('.aether') || [':root', 'html', 'body'].includes(selector.trim()));
    if (!selectors.length) return null;
    const clone = node.clone();
    clone.selector = selectors.join(', ');
    return clone;
  }
  if (node.type !== 'atrule' || !node.nodes) return null;
  const children = node.nodes.map(filteredClone).filter(Boolean);
  if (!children.length) return null;
  const clone = node.clone();
  clone.removeAll();
  for (const child of children) clone.append(child);
  return clone;
}
const extracted = postcss.root();
for (const node of root.nodes) {
  if (node.type === 'atrule' && /keyframes$/i.test(node.name)) {
    extracted.append(node.clone());
    continue;
  }
  const clone = filteredClone(node);
  if (clone) extracted.append(clone);
}
const extractedCss = extracted.toString();
let ruleCount = 0;
extracted.walkRules(rule => { if (rule.selector.includes('.aether')) ruleCount++; });
assert.ok(ruleCount >= 240, 'Too few Aether style rules were extracted: ' + ruleCount);
assert.ok(Buffer.byteLength(extractedCss) < 240000, 'Aether CSS exceeded its 240 KB budget.');

const wordIntegrity = 'sha384-' + createHash('sha384').update(wordSource).digest('base64');
const pageCode = pageScript
  .replaceAll('__AETHER_BINDER_SRI__', binderIntegrity)
  .replaceAll('__AETHER_WORD_SRI__', wordIntegrity);
assert.ok(!pageCode.includes('__AETHER_'), 'Aether runtime integrity placeholders were not resolved.');

const generatedDirectory = '../public/generated/';
const [builtBinder, builtMarkup, builtPage, builtCss] = await Promise.all([
  read(generatedDirectory + 'aether-binder.js'),
  read(generatedDirectory + 'aether-markup.js'),
  read(generatedDirectory + 'aether-page.js'),
  read(generatedDirectory + 'aether.css')
]);
assert.equal(builtBinder, binder, 'The generated standalone binder must be byte-identical to the original binder.');
assert.equal(builtMarkup, 'window.CurioidAetherMarkup = ' + JSON.stringify(markup) + ';\n', 'The generated markup must preserve the original Aether workspace.');
assert.equal(builtPage, pageCode, 'The generated route loader must contain the current binder and dictionary SRI hashes.');
assert.equal(builtCss, extractedCss, 'The generated Aether stylesheet must match the scoped source extraction.');
for (const name of ['aether-binder.js', 'aether-markup.js', 'aether-page.js', 'aether.css']) {
  const size = (await stat(new URL(generatedDirectory + name, import.meta.url))).size;
  assert.ok(size > 0, 'Generated Aether asset is empty: ' + name);
}

// Stable catalogue identity and standalone route.
const experience = workspaces.find(item => item.id === 'aether-os');
assert.ok(experience, 'The stable Aether catalogue ID must remain aether-os.');
assert.equal(experience.v2Path, 'apps/aether/', 'Aether must retain its dedicated 2.1 route.');
assert.ok(page.includes('data-aether-host'));
assert.ok(page.includes('data-aether-mount'));
assert.ok(page.includes('generated/aether-markup.js'));
assert.ok(page.includes('generated/aether-page.js'));
assert.ok(page.includes('generated/aether.css'));

// Local vault ownership, recovery safety and portable attachment transfer.
assert.ok(binder.includes("IDB_NAME='aether-os-local-v1'"));
assert.ok(binder.includes("WORKSPACE_KEY='aether-os-workspace-index-v1'"));
assert.ok(binder.includes("OPFS_ASSET_DIR='aether-assets-v1'"));
assert.match(binder, /indexedDB\.open\(IDB_NAME,DB_VERSION\)/);
assert.match(binder, /navigator\.storage\?\.getDirectory/);
assert.ok(binder.includes('const locks=window.navigator?.locks;'));
assert.ok(binder.includes("locks.request('curioid:aether-workspace-fallback:v1'"));
assert.ok(binder.includes('function validateStoredWorkspaceRecords'));
assert.ok(binder.includes('async function idbRestoreLegacyWorkspacesIfEmpty'),'Legacy Aether workspaces must be copied into an empty IndexedDB vault atomically.');
assert.ok(binder.includes('legacyWorkspaceMigrationCount'),'Aether must report successful legacy workspace migration.');
assert.ok(binder.includes('async function relinkSelectedAttachment(file)'),'Aether must reconnect missing attachments to existing file nodes.');

assert.ok(binder.includes('workspaceStorageReadOnly'));
assert.ok(binder.includes('workspaceConflict'));
assert.ok(binder.includes("format:'Aether Reality',version:1"));
assert.ok(binder.includes('async function exportReality()'));
assert.ok(binder.includes('async function restoreRealityPack('));
assert.ok(binder.includes('async function importReality(file)'));
assert.ok(binder.includes('embedded:true,data'));
assert.ok(binder.includes('CurioidKernel.registerAdapter'));
assert.ok(binder.includes("ownerExperienceId:'aether-os'"));
for (const [label, value] of [['standalone page', page], ['original markup', markup], ['original binder', binder], ['scoped styles', extractedCss]]) {
  assert.equal(value.includes(String.fromCharCode(8212)), false, 'Aether ' + label + ' contains an em dash.');
}
assert.equal(packageData.scripts['build:aether'], 'node scripts/build-aether.mjs');
assert.equal(packageData.scripts['check:aether'], 'node scripts/verify-aether.mjs');
assert.equal(packageData.scripts['check:aether-browser'], 'node scripts/verify-aether-browser.mjs');

console.log('Aether 2.1 source contracts passed: stable route and catalogue ID, updated binder SRI, exact generated assets, scoped CSS, IndexedDB/OPFS ownership, legacy workspace migration, in-place attachment reconnect, read-only recovery, cross-tab protection and portable .aether transfer.');
