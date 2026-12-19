import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const repo = resolve(root, '..');
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const gitBlob = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
const source = await readFile(resolve(repo, 'runtime/projects/categories/projects-category-creative-tools.js'));
const styles = await readFile(resolve(repo, 'runtime/projects/projects-styles.css'));
assert.equal(gitBlob(source), 'f30dfce3b11d7975045de5f7015dc93a2fd6e4de', 'Protected creative source changed.');
assert.equal(gitBlob(styles), '49f15c387387512daa8e7a513b9944704a2cd30c', 'Protected shared stylesheet changed.');
const category = JSON.parse(await readFile(resolve(root, 'src/data/experiences/digital-art.json'), 'utf8'));
const parents = [
  ['color-alchemist','Color Lab','apps/color-alchemist/','palette-extractor','gradient-atlas'],
  ['layout-composer','Composition Studio','apps/layout-composer/','type-foundry','poster-press'],
  ['texture-press','Image Lab','apps/texture-press/','strata-loom','pattern-engine','afterimage-studio','pixel-sort-lab','print-room'],
  ['vector-mark-studio','Vector Workshop','apps/vector-mark-studio/','shape-composer','icon-set-studio']
];
for (const [id,title,path,...modes] of parents) {
  const entry = category.find(item => item.id === id);
  assert.ok(entry, 'Missing canonical studio ' + id);
  assert.equal(entry.title, title);
  assert.equal(entry.v2Path, path);
  assert.equal(category.filter(item => item.id === id).length, 1, 'Duplicate studio identity ' + id);
  const route = await readFile(resolve(root, 'src/pages', path, 'index.astro'), 'utf8');
  assert.match(route, /GameFrame/);
  assert.ok(route.includes('creative-studios/index.html?studio=' + id), 'Studio route does not launch its scoped package: ' + id);
  for (const mode of modes) assert.ok(source.toString('utf8').includes("id:'" + mode + "'"), 'Missing preserved nested mode ' + mode);
}
const roleData = JSON.parse(await readFile(resolve(root, 'src/data/presentation-roles.json'), 'utf8'));
for (const [id] of parents) assert.equal(roleData.experienceRoles[id], 'standalone');
const modes = JSON.parse(await readFile(resolve(root, 'src/data/workspace-modes.json'), 'utf8'));
for (const [id,_title,_path,...children] of parents) {
  for (const child of children) assert.ok(modes.some(mode => mode.id === child && mode.parentId === id), 'Nested mode ownership changed: ' + child);
}
for (const key of ['build:creative-studios','check:creative-studios','check:creative-studios-browser']) assert.ok(packageJson.scripts[key], 'Missing package script ' + key);
for (const key of ['dev','build']) assert.ok(packageJson.scripts[key].includes('build-creative-studios.mjs'), 'Creative studio build is not included in ' + key);
assert.ok(packageJson.scripts.check.includes('check:creative-studios'), 'Creative studio source verification is not part of npm run check.');
const runtime = await readFile(resolve(root, 'src/experiences/creative-studios-runtime.js'), 'utf8');
assert.ok(runtime.includes('function createSpeechQueue(report = () => {}) {'),
  'Standalone Creative Studios must define the local speech queue implementation.');
assert.ok(runtime.includes('CurioidSpeech:Object.freeze({createQueue:createSpeechQueue})'),
  'Standalone Creative Studios must export the local lifecycle-managed speech queue.');
assert.ok(runtime.includes('CurioidProjects:projects'));
for (const contract of [
  'IMAGE_LAB_ARCHIVE_FORMAT',
  'IMAGE_LAB_ARCHIVE_MAX_ASSETS=2000',
  'IMAGE_LAB_ARCHIVE_MAX_TOTAL_BYTES=80*1024*1024',
  'async exportImageLabArchive()',
  'async importImageLabArchive(archiveText)',
  'imageLabSha256',
  'manifestSha256',
  'store.add(record)',
  'Restored '
]) {
  assert.ok(runtime.includes(contract), 'Image Lab archive safety contract is missing: ' + contract);
}
assert.ok(runtime.includes('dataset.imageLibraryExport'));
assert.ok(runtime.includes('dataset.imageLibraryImport'));
assert.ok(runtime.includes('dataset.imageLibraryArchiveFile'));
assert.match(runtime, /archive integrity check failed/);
assert.match(runtime, /identical image/);

assert.match(runtime, /const palettes = \{/);
assert.ok(runtime.includes('standaloneCategoryModes'));
const imageHelpers = [
  'readJpegExifOrientation', 'inspectGifFrameCount', 'inspectPngAnimation',
  'inspectWebpAnimation', 'inspectImageImportMetadata', 'formatImageImportNote',
  'createOrientedImageBitmap', 'decodeLocalImage',
];
for (const helper of imageHelpers) {
  assert.ok(runtime.includes('function ' + helper + '('),
    'The isolated runtime must include the original image helper ' + helper + '.');
  assert.ok(runtime.includes(helper + ','),
    'The isolated runtime must expose image helper ' + helper + ' to protected category binders.');
}
assert.ok(runtime.includes('file.size > 32 * 1024 * 1024'),
  'Local image imports must retain the protected 32 MiB file limit.');
assert.ok(runtime.includes('sw * sh > 32_000_000'),
  'Local image imports must retain the protected 32-megapixel decoded-image limit.');
assert.ok(runtime.includes("imageOrientation: 'from-image'"),
  'Local image decoding must retain EXIF-aware orientation.');

assert.ok(runtime.includes('siteMotionEnabled, palettes, curioidWorkspaceMarkup'),
  'The standalone runtime must expose the original shared palette registry to the protected category bundle.');
for (const paletteName of ['mineral','bruise','dusk','sterile','signal','deep','ultraviolet','toxic','infrared','archive','abyss','candy','oxidized','lunar','fever','sediment']) {
  assert.ok(runtime.includes(paletteName + ': ['), 'Missing shared creative palette ' + paletteName);
}
assert.match(runtime, /const tabs\s*=\s*\$\$\s*\(/,
  'Workspace tabs must be collected as an array before iteration, lookup and keyboard navigation.');
assert.ok(runtime.includes('registerCategory(category,entries)'));
assert.match(runtime, /openExistingLegacyDatabase/);
assert.match(runtime, /curioid-kernel-v1/);
assert.match(runtime, /curioid-creative-studios-v2/);
assert.match(runtime, /createObjectStore\('artifacts'/);
assert.match(runtime, /palette-extractor|CurioidProjects/);
assert.match(runtime, /function bindImageLabOriginalExport/);
assert.match(runtime, /dataset\.imageAssetDownload/);
assert.match(runtime, /Export creates a complete, portable Image Lab library archive/);
assert.match(runtime, /curioid-creative-studios-v2/);
assert.match(runtime, /sourceExperienceId!=='texture-press'/);
assert.ok(!runtime.includes('\u2014'), 'Em dash found in studio runtime.');
const pkg = resolve(root, 'public/games/creative-studios');
for (const name of ['index.html','creative-studios.css','creative-studios-runtime.js','creative-studios-start.js','legacy-category.js','digital-art-category.js','web-experiments-category.js','vocal-lexicon.js','data/audio/vocal-lexicon-data.json']) assert.ok((await stat(resolve(pkg,name))).isFile(), 'Missing packaged asset ' + name);
const bundled = await readFile(resolve(pkg,'legacy-category.js'),'utf8');
const digitalArt = await readFile(resolve(pkg,'digital-art-category.js'),'utf8');
const webExperiments = await readFile(resolve(pkg,'web-experiments-category.js'),'utf8');
const lexicon = await readFile(resolve(pkg,'vocal-lexicon.js'),'utf8');
const css = await readFile(resolve(pkg,'creative-studios.css'),'utf8');
assert.ok(!bundled.includes('\u2014')&&!lexicon.includes('\u2014')&&!css.includes('\u2014'), 'Em dash found in packaged studio assets.');
assert.ok(!digitalArt.includes('\\u2014')&&!webExperiments.includes('\\u2014'), 'Em dash found in auxiliary packaged category assets.');
assert.match(bundled,/registerCategory\("creative-tools"/);
assert.match(digitalArt,/registerCategory\("digital-art"/);
assert.match(webExperiments,/registerCategory\("web-experiments"/);
assert.match(digitalArt,/"strata-loom"\s*:/);
assert.match(digitalArt,/"afterimage-studio"\s*:/);
assert.match(webExperiments,/"pattern-engine"\s*:/);
assert.ok(runtime.includes("'digital-art':new Set(['strata-loom','afterimage-studio'])"));
assert.ok(runtime.includes("'web-experiments':new Set(['pattern-engine'])"));
assert.match(bundled,/\bpalettes\[palKey\]/,'Poster Press must retain its shared palette dependency.');
assert.match(bundled,/imageLabAssetShelfMarkup/);
assert.match(runtime,/prefers-reduced-motion/);
console.log('Creative Studios source contracts passed: four stable standalone parents, fifteen nested mode IDs, original assets, read-only legacy library and isolated 2.1 writes.');
