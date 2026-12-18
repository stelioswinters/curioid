import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import postcss from 'postcss';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateExperienceManifest } from '../src/lib/app-host.ts';
import { validateStorageContract } from '../src/lib/storage/model.ts';
import { CURIOID_LEGACY_DATABASES, CURIOID_LEGACY_LOCAL_STORAGE_KEYS } from '../src/lib/storage/legacy-readers.ts';
import { UMBRA_MANIFEST, validateLegacyUmbraDocument } from '../src/experiences/umbra.ts';
import { UMBRA_RUNTIME_INTEGRITY, UMBRA_STYLES_INTEGRITY } from '../src/lib/generated/umbra-integrity.ts';

validateExperienceManifest(UMBRA_MANIFEST);
validateStorageContract({
  appId: UMBRA_MANIFEST.storage.owner,
  namespace: UMBRA_MANIFEST.storage.namespace,
  schemaVersion: UMBRA_MANIFEST.storage.schemaVersion,
  legacySources: [
    { kind: 'indexed-db', name: 'curioid-umbra-studio-v1', store: 'documents', access: 'read-only' },
    { kind: 'local-storage', name: 'curioid-umbra-appearance-v1', access: 'read-only' },
    { kind: 'local-storage', name: 'curioid-umbra-arcade-scores-v1', access: 'read-only' },
  ],
});

assert.equal(UMBRA_MANIFEST.id, 'umbra-os');
assert.equal(UMBRA_MANIFEST.category, 'digital-art');
assert.equal(UMBRA_MANIFEST.storage.owner, 'umbra-os');
assert.equal(UMBRA_MANIFEST.storage.namespace, 'umbra-os/workspace');
assert.equal(UMBRA_MANIFEST.storage.schemaVersion, 1);
assert.deepEqual(UMBRA_MANIFEST.presentations, ['standalone']);
assert.equal(UMBRA_MANIFEST.version, '2.1.0');
assert.ok(UMBRA_MANIFEST.storage.legacySources?.some(source => source.name === 'curioid-umbra-studio-v1' && source.access === 'read-only'));
assert.ok(UMBRA_MANIFEST.storage.legacySources?.some(source => source.name === 'curioid-umbra-appearance-v1' && source.access === 'read-only'));
assert.ok(UMBRA_MANIFEST.storage.legacySources?.some(source => source.name === 'curioid-umbra-arcade-scores-v1' && source.access === 'read-only'));


const umbraSource = await readFile(new URL('../src/experiences/umbra.ts', import.meta.url), 'utf8');
assert.ok(umbraSource.includes('previewOwnerMigration') && umbraSource.includes('executeOwnerMigration'),
  'UMBRA project and preference imports must require explicit owner approval.');
assert.ok(umbraSource.includes('persistUmbraMigrationSafetySnapshot'),
  'UMBRA import must persist and read back a same-owner rollback snapshot before each destination write.');
assert.ok(umbraSource.includes('showUmbraMigrationChoice'),
  'UMBRA must offer an explicit import-or-start-fresh choice before enabling the editor.');
assert.ok(!umbraSource.includes('async function migrateLegacyDocument') && !umbraSource.includes('async function loadAndMigratePreferences'),
  'UMBRA must not retain automatic first-use migration helpers.');

const legacyDatabase = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === 'curioid-umbra-studio-v1');
assert.ok(legacyDatabase, 'The previous UMBRA project database must remain an explicit legacy source.');
assert.equal(legacyDatabase.version, 1);
assert.deepEqual(legacyDatabase.stores, ['documents']);
assert.equal(legacyDatabase.ownerAppId, 'umbra-os');
for (const key of ['curioid-umbra-appearance-v1', 'curioid-umbra-arcade-scores-v1']) {
  assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key), `Missing read-only migration allowlist entry: ${key}`);
}

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  return crc >>> 0;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, payload) {
  const name = Buffer.from(type, 'ascii');
  const body = Buffer.concat([name, payload]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(payload.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}
function pngDataUrl(width, height) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = y * (1 + width * 4) + 1 + x * 4;
      raw[offset] = 48; raw[offset + 1] = 64; raw[offset + 2] = 96; raw[offset + 3] = 255;
    }
  }
  const bytes = Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${bytes.toString('base64')}`;
}
const layerPng = pngDataUrl(64, 64);
const validProject = {
  app: 'UMBRA_STUDIO',
  version: 1,
  doc: { width: 64, height: 64, name: 'Recovered study' },
  hasArtwork: true,
  layers: [{
    id: 'legacy-layer-1',
    name: 'Legacy layer',
    visible: true,
    opacity: 1,
    blend: 'source-over',
    locked: false,
    canvas: layerPng,
    mask: null,
  }],
};
assert.equal(validateLegacyUmbraDocument(validProject), true);
for (const invalid of [
  null,
  {},
  { ...validProject, app: 'OTHER_APP' },
  { ...validProject, version: 2 },
  { ...validProject, doc: { width: 0, height: 64 } },
  { ...validProject, doc: { width: 4096, height: 4096 } },
  { ...validProject, layers: [] },
  { ...validProject, layers: Array.from({ length: 17 }, () => validProject.layers[0]) },
  { ...validProject, layers: [{ ...validProject.layers[0], canvas: 'https://example.invalid/remote.png' }] },
  { ...validProject, layers: [{ ...validProject.layers[0], canvas: 'data:image/jpeg;base64,AAAA' }] },
  { ...validProject, layers: [{ ...validProject.layers[0], canvas: 'data:image/png;base64,AAAA' }] },
  { ...validProject, layers: [{ ...validProject.layers[0], canvas: pngDataUrl(32, 32) }] },
  { ...validProject, layers: [{ ...validProject.layers[0], mask: pngDataUrl(32, 32) }] },
]) {
  assert.equal(validateLegacyUmbraDocument(invalid), false, 'Malformed legacy UMBRA data must be rejected before migration.');
}

const projectRoot = process.cwd();
const runtimePath = resolve(projectRoot, 'public/generated/umbra-runtime.js');
const cssPath = resolve(projectRoot, 'public/generated/umbra-studio.css');
const pageBundlePath = resolve(projectRoot, 'public/generated/umbra-page.js');
const runtime = await readFile(runtimePath, 'utf8');
const css = await readFile(cssPath, 'utf8');
const pageBundleStat = await stat(pageBundlePath);
const runtimeStat = await stat(runtimePath);
const cssStat = await stat(cssPath);
const integrity = (value, algorithm = 'sha384') => `${algorithm}-${createHash(algorithm).update(value).digest('base64')}`;

assert.equal(UMBRA_RUNTIME_INTEGRITY, integrity(runtime), 'The generated UMBRA runtime integrity pin does not match the output bytes.');
assert.equal(UMBRA_STYLES_INTEGRITY, integrity(css), 'The generated UMBRA stylesheet integrity pin does not match the output bytes.');
assert.ok(pageBundleStat.size > 1000, 'The standalone UMBRA page bundle is missing or unexpectedly small.');
assert.ok(runtimeStat.size > 100_000 && runtimeStat.size < 240_000, 'The UMBRA editor runtime must stay an isolated, bounded app bundle.');
assert.ok(cssStat.size > 20_000 && cssStat.size < 120_000, 'Only the UMBRA-specific stylesheet should be emitted.');
assert.match(runtime, /curioid-umbra-appearance-v1/);
assert.match(runtime, /curioid-umbra-arcade-scores-v1/);
assert.match(runtime, /UMBRA 2\.0 storage and lifecycle bridge/);
assert.ok(
  runtime.includes("const reportSaveState=(state,extra={})=>{") &&
  runtime.includes("autosaveTimer=window.setTimeout(()=>{") &&
  runtime.includes("void saveAuto().catch(error=>{") &&
  runtime.includes("},1500);"),
  'Debounced autosave must retain its explicit timer callback and observable completion/error handling.',
);
assert.match(runtime,/curioid:umbra-save-state/,'Autosave transitions must be observable by the browser acceptance test.');
assert.match(runtime,/did not finish within 12 seconds/,'A stalled recovery wait must fail visibly instead of leaving edits pending forever.');
assert.doesNotMatch(runtime, /localStorage\./, 'The generated UMBRA runtime must not write through the legacy localStorage facade directly.');
assert.doesNotMatch(runtime, /indexedDB\.open\(['"]curioid-umbra-studio-v1/, 'The generated UMBRA runtime must not open the legacy project database.');
assert.doesNotMatch(runtime, /curioid-umbra-studio-v1/);
assert.match(runtime, /data-u-action="add-layer"/);
assert.match(runtime, /data-u-action="export-project"/);
assert.ok(runtime.includes('link.download=safeName'), 'UMBRA 2.0 must export files directly without the removed Browser Vault helper.');
assert.doesNotMatch(runtime, /downloadBlob\\(blob,name\\)/, 'The isolated UMBRA bundle must not retain its legacy Core download dependency.');
assert.match(runtime, /data-u-action="undo"/);
assert.match(runtime, /data-u-action="redo"/);
assert.match(runtime, /data-u-tool="brush"/);
assert.ok(runtime.includes("win('selection'"), 'The original selection window factory must remain in the standalone editor runtime.');
assert.ok(runtime.includes("win('filters'"), 'The original filters window factory must remain in the standalone editor runtime.');
assert.match(css, /\.umbra-os/);
const foreignSelectors = [];
postcss.parse(css).walkRules(rule => {
  for (const selector of rule.selectors) {
    if (/\.(?:aether-os|doors98-page|sandbox-workspace)(?:\b|[-_])/i.test(selector)) {
      foreignSelectors.push(selector);
    }
  }
});
assert.deepEqual(
  foreignSelectors,
  [],
  `The isolated UMBRA stylesheet contains selectors owned by another app: ${foreignSelectors.slice(0, 12).join(' | ')}`,
);

const route = await readFile(resolve(projectRoot, 'src/pages/apps/umbra/index.astro'), 'utf8');
const entry = await readFile(resolve(projectRoot, 'src/scripts/umbra-page.ts'), 'utf8');
const catalogue = JSON.parse(await readFile(resolve(projectRoot, 'src/data/experiences/digital-art.json'), 'utf8'));
const listing = catalogue.find(item => item.id === 'umbra-os');
assert.equal(listing?.v2Path, 'apps/umbra/');
assert.match(route, /generated\/umbra-page\.js/);
assert.match(entry, /UMBRA_MANIFEST/);
assert.match(entry, /createAppStorage/);
assert.match(route, /data-experience-root/);

const buildScript = await readFile(resolve(projectRoot, 'scripts/build-umbra.mjs'), 'utf8');
assert.match(buildScript, /projects-os-umbra\.js/);
assert.match(buildScript, /projects-styles\.css/);
assert.match(buildScript, /referencedKeyframes/);
assert.match(buildScript, /emptyOutDir:false/);

console.log('UMBRA 2.0 migration contracts passed:');
console.log('- standalone digital-art route and app-owned storage identity');
console.log('- read-only legacy IndexedDB and localStorage source allowlists');
console.log('- malformed/oversized legacy projects rejected before copying');
console.log('- original image editor features retained in the isolated runtime bundle');
console.log('- extracted UMBRA stylesheet and both SHA-384 SRI values match exact generated bytes');
console.log('- legacy document database/localStorage writes are removed from the generated runtime');
console.log(JSON.stringify({ runtimeBytes: runtimeStat.size, stylesheetBytes: cssStat.size, pageEntryBytes: pageBundleStat.size }));
