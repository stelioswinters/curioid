import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  createEspenProProjectService,
  ESPEN_PRO_EFFECT_IDS,
  ESPEN_PRO_MANIFEST,
  ESPEN_PRO_MEDIA_CONTRACT,
  ESPEN_PRO_PROJECT_CONTRACT,
  ESPEN_PRO_PROJECT_FORMAT,
  importLegacyEspenProject,
  keyframeAt,
  validateEspenProProject,
} from '../src/experiences/espen-pro-project.ts';
import { validateExperienceManifest } from '../src/lib/app-host.ts';
import { createAppStorage } from '../src/lib/storage/app-storage.ts';
import { createStoredRecord } from '../src/lib/storage/model.ts';

const espenProHostSource = await readFile(new URL('../src/experiences/espen-pro.ts', import.meta.url), 'utf8');
const espenProPageSource = await readFile(new URL('../src/pages/apps/espen-pro/index.astro', import.meta.url), 'utf8');
const espenProStyles = await readFile(new URL('../public/espen-pro/espen-pro.css', import.meta.url), 'utf8');
const espenProEditorSource = await readFile(new URL('../public/espen-pro/espen-pro-app.js', import.meta.url), 'utf8');
const espenProCatalogue = JSON.parse(await readFile(new URL('../src/data/experiences/creative-workspaces.json', import.meta.url), 'utf8'));
const espenProEntry = espenProCatalogue.find(item => item.id === 'espen-pro');
assert.equal(espenProEntry?.v2Path, 'apps/espen-pro/', 'Espen Pro must launch from its dedicated top-level 2.1 route.');
assert.equal(espenProEntry?.legacyPath, 'espen-pro.html', 'The original Espen Pro URL must remain available as a compatibility route.');
for (const contract of [
  'function snapTime(candidate, ignoreClipId, minAllowed = 0, maxAllowed = 3600)',
  'const projectEnd = Math.min(3600, state.duration);',
  'const latestSnapStart = Math.max(0, Math.min(3600 - span, projectEnd - span));',
  'const snappedStart = snapTime(rawStart, d.clip.id, 0, latestSnapStart);',
  'const snappedEnd = snapTime(rawEnd, d.clip.id, span, projectEnd);',
  'const value = snappedTo == null',
  'if (Number.isFinite(startDistance) && startDistance <= endDistance)',
  'const targetLane = Math.round(Number(target.trackIndex) || 0);',
  'const clipLane = Math.round(Number(c.trackIndex) || 0);',
  'c.track === target.track && clipLane === targetLane && c.start >= target.end',
]) {
  assert.ok(espenProEditorSource.includes(contract),
    'Espen Pro timeline behavior contract is missing: ' + contract);
}
console.log('Espen Pro bounded magnetic snap and lane-scoped ripple contracts passed.');
assert.ok(espenProEditorSource.includes('async function repairWebmDuration(blob, durationSeconds)'), 
  'Espen Pro must repair missing WebM Duration metadata using a bounded EBML header update.');
assert.ok(espenProEditorSource.includes('const recordedDuration=clamp((performance.now()-captureStartedAt)/1000,.25,3600);'),
  'Screen recordings must use measured recorder elapsed time when WebM duration metadata is missing.');
assert.ok(espenProEditorSource.includes('await repairWebmDuration(rawBlob,recordedDuration)'),
  'Recorded screen captures must embed their measured duration before becoming editable clips.');
assert.ok(espenProEditorSource.includes('await repairWebmDuration(rawBlob,exportDuration)'),
  'Exported WebM files must embed the exact timeline duration for reliable re-import.');
console.log('Espen Pro WebM duration repair and recorder/export duration contracts passed.');
assert.doesNotMatch(espenProEditorSource, /drawRichText\([^\n]*,\s*c,\s*t\s*,/,
  'Overlay text rendering must not reference an undefined local playhead variable.');
for (const call of [
  "drawRichText(c.text||'Callout',ox+14,oy+oh/2,ow-28,c,state.currentTime,'left');",
  "drawRichText(c.text||c.title,ox+18,oy+oh/2,ow-34,c,state.currentTime,c.align||'left');",
]) {
  assert.ok(espenProEditorSource.includes(call), 'Overlay text renderer must receive state.currentTime explicitly: ' + call);
}
console.log('Espen Pro overlay text timing contract passed.');
assert.match(espenProPageSource, /espen-pro\/espen-pro\.css/,
  'The first-party Espen Pro route must load its original editor stylesheet.');
for (const selector of ['.lane {', '.clip {', '.trim-handle {', 'body.minimal-mode .advanced-only']) {
  assert.ok(espenProStyles.includes(selector), 'Espen Pro stylesheet is missing required timeline or Minimal View rule: ' + selector);
}
console.log('Espen Pro route stylesheet and timeline layout contracts passed.');
for (const target of [
  { name: 'engine', pin: 'ENGINE_SRI', path: '../public/espen-pro/espen-pro-engine.js' },
  { name: 'editor', pin: 'EDITOR_SRI', path: '../public/espen-pro/espen-pro-app.js' },
]) {
  const pinLine = espenProHostSource.split(/\r?\n/).find(line => line.includes('const ' + target.pin + ' ='));
  const match = pinLine?.match(/['"]([^'"]+)['"]/);
  assert.ok(match?.[1], 'Espen Pro ' + target.name + ' SHA-384 integrity pin is missing.');
  const hostUrl = new URL('../src/experiences/espen-pro.ts', import.meta.url);
  const assetUrl = new URL(target.path, import.meta.url);
  const bytes = await readFile(assetUrl);
  const actual = 'sha384-' + createHash('sha384').update(bytes).digest('base64');
  if (match[1] !== actual) {
    console.error('Espen Pro SRI diagnostic: ' + JSON.stringify({
      target: target.name,
      cwd: process.cwd(),
      script: import.meta.url,
      hostSource: hostUrl.href,
      asset: assetUrl.href,
      pinLine,
      pin: match[1],
      actual,
    }));
  }
  assert.equal(match[1], actual, 'Espen Pro ' + target.name + ' SHA-384 integrity pin does not match the exact committed asset bytes.');
}
console.log('Espen Pro asset integrity pins match the committed engine and editor bytes.');

class MemoryRecordDriver {
  records = new Map();
  async get(key) { return this.records.get(key) ?? null; }
  async put(record) {
    const previous = this.records.get(record.storageKey);
    const saved = previous ? { ...record, createdAt: previous.createdAt } : record;
    this.records.set(record.storageKey, structuredClone(saved));
    return structuredClone(saved);
  }
  async compareAndPut(record, expectedUpdatedAt) {
    const previous = this.records.get(record.storageKey) ?? null;
    if ((previous?.updatedAt ?? null) !== expectedUpdatedAt) return null;
    const updatedAt = previous && Date.parse(record.updatedAt) <= Date.parse(previous.updatedAt)
      ? new Date(Date.parse(previous.updatedAt) + 1).toISOString()
      : record.updatedAt;
    const saved = previous ? { ...record, createdAt: previous.createdAt, updatedAt } : record;
    this.records.set(record.storageKey, structuredClone(saved));
    return structuredClone(saved);
  }
  async delete(key) { return this.records.delete(key); }
  async list(scope) {
    return [...this.records.values()].filter(item =>
      item.ownerAppId === scope.ownerAppId && item.namespace === scope.namespace
    );
  }
  async listAll() { return [...this.records.values()]; }
  async applyRestore() { throw new Error('Restore is outside this focused project test.'); }
}

class MemoryAssetStore {
  supported = true;
  files = new Map();
  async put(contract, id, blob) {
    const bytes = Buffer.from(await blob.arrayBuffer());
    const digest = createHash('sha256').update(bytes).digest('hex');
    const reference = {
      id,
      ownerAppId: contract.appId,
      namespace: contract.namespace,
      mimeType: blob.type || 'application/octet-stream',
      sizeBytes: blob.size,
      sha256: digest,
      storage: 'opfs',
      createdAt: new Date().toISOString(),
    };
    this.files.set(digest, new Blob([bytes], { type: reference.mimeType }));
    return reference;
  }
  async get(contract, reference) {
    assert.equal(reference.ownerAppId, contract.appId);
    assert.equal(reference.namespace, contract.namespace);
    const blob = this.files.get(reference.sha256);
    if (!blob) throw new Error('Synthetic media asset failed its SHA-256 verification or is missing.');
    const bytes = Buffer.from(await blob.arrayBuffer());
    assert.equal(bytes.length, reference.sizeBytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), reference.sha256);
    return blob;
  }
}

function legacyProject(version = 4) {
  return {
    app: 'Espen Pro',
    version,
    duration: 30,
    canvasSize: { width: 1280, height: 720 },
    frame: { bg: 'slate', pad: 28, rad: 14, zoom: 1.15, panX: -4, panY: 7, audioOffset: 0.2 },
    color: { lut: 'teal-cinema', exp: 104, con: 112, sat: 106 },
    audio: { gain: 92, fade: 0.8, voiceEq: true },
    clips: [
      {
        id: 'screen-main',
        track: 'media',
        kind: 'video',
        title: 'Screen capture',
        start: 0,
        end: 12,
        sourceStart: 1.5,
        volume: 95,
        behavior: 'kenBurns',
        mediaName: 'screen-capture.webm',
        mediaSourceId: 'screen-capture',
        requiresMediaRelink: false,
        keyframes: [
          { time: 6, x: 90, y: 40, scale: 1.4, rotation: 8, opacity: 85, easing: 'easeOut' },
          { time: 2, x: 0, y: 0, scale: 1, rotation: 0, opacity: 100, easing: 'linear' },
        ],
      },
      {
        id: 'voice-main',
        track: 'audio',
        kind: 'audio',
        title: 'Voiceover',
        start: 0,
        end: 18,
        mediaName: 'voice.wav',
        mediaSourceId: 'voice-source',
        requiresMediaRelink: true,
      },
      {
        id: 'headline',
        track: 'caption',
        kind: 'title',
        title: 'Opening title',
        text: 'A new story, told in motion.',
        start: 1,
        end: 5,
        behavior: 'wordCascade',
        keyframes: [
          { time: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 0, easing: 'easeIn' },
          { time: 3, x: 80, y: -12, scale: 1.2, rotation: 0, opacity: 100, easing: 'easeInOut' },
        ],
      },
      {
        id: 'callout',
        track: 'overlay',
        kind: 'callout',
        title: 'A small detail',
        text: 'Keep looking.',
        start: 4,
        end: 9,
        behavior: 'bounceWobble',
      },
    ],
  };
}

validateExperienceManifest(ESPEN_PRO_MANIFEST);
assert.equal(ESPEN_PRO_MANIFEST.id, 'espen-pro');
assert.equal(ESPEN_PRO_MANIFEST.storage.owner, 'espen-pro');
assert.equal(ESPEN_PRO_MANIFEST.storage.namespace, 'espen-pro/projects');
assert.equal(ESPEN_PRO_MEDIA_CONTRACT.namespace, 'espen-pro/media');
assert.equal(ESPEN_PRO_PROJECT_FORMAT, 'curioid-espen-pro-project');
assert.equal(ESPEN_PRO_EFFECT_IDS.length, 61);
assert.equal(new Set(ESPEN_PRO_EFFECT_IDS).size, ESPEN_PRO_EFFECT_IDS.length);

const v3 = importLegacyEspenProject(legacyProject(3), {
  id: 'legacy-v3',
  title: 'Legacy V3 Edit',
  now: () => new Date('2026-12-01T10:00:00.000Z'),
});
const v4 = importLegacyEspenProject(legacyProject(4), {
  id: 'legacy-v4',
  title: 'Legacy V4 Edit',
  now: () => new Date('2026-12-02T10:00:00.000Z'),
});
for (const project of [v3, v4]) {
  assert.equal(validateEspenProProject(project), true);
  assert.equal(project.project.version, 4, 'Both legacy schemas normalize to the current compatible v4 interchange shape.');
  assert.equal(project.mediaAssets.length, 0, 'Legacy JSON contains no embedded binary media.');
  assert.ok(project.project.clips.filter(clip => ['media', 'audio'].includes(clip.track)).every(clip => clip.requiresMediaRelink),
    'Imported media stays explicitly marked for relinking until a local asset is attached.');
  assert.deepEqual(project.project.clips[0].keyframes.map(key => key.time), [2, 6]);
}
assert.equal(v3.sourceVersion, 3);
assert.equal(v4.sourceVersion, 4);
assert.equal(v4.project.frame.bg, 'slate');
assert.equal(v4.project.color.lut, 'teal-cinema');
assert.equal(v4.project.clips.find(clip => clip.id === 'headline')?.text, 'A new story, told in motion.');
assert.equal(v4.project.clips.find(clip => clip.id === 'headline')?.keyframes.length, 2);

const badInputs = [
  { ...legacyProject(), app: 'Another Editor' },
  { ...legacyProject(), version: 2 },
  { ...legacyProject(), duration: 0 },
  { ...legacyProject(), duration: 3601 },
  { ...legacyProject(), canvasSize: { width: 4096, height: 4096 } },
  { ...legacyProject(), clips: Array.from({ length: 257 }, (_, index) => ({ id: 'clip-' + index, track: 'overlay', kind: 'callout', start: 0, end: 1 })) },
  { ...legacyProject(), clips: [{ ...legacyProject().clips[0], id: 'bad-effect', behavior: 'made-up-effect' }] },
  { ...legacyProject(), clips: [{ ...legacyProject().clips[0], id: 'wrong-track', track: 'audio', kind: 'video' }] },
  { ...legacyProject(), clips: [{ ...legacyProject().clips[0], id: 'bad-keyframes', keyframes: Array.from({ length: 65 }, (_, index) => ({ time: index / 10 })) }] },
  { ...legacyProject(), clips: [{ ...legacyProject().clips[0], id: 'duplicate-keyframes', keyframes: [
    { time: 1, x: 0, y: 0, scale: 1, rotation: 0, opacity: 100 },
    { time: 1.0001, x: 1, y: 1, scale: 1, rotation: 0, opacity: 100 },
  ] }] },
  { ...legacyProject(), clips: [{ ...legacyProject().clips[0], id: 'bad-media-id', mediaSourceId: '../outside' }] },
];
for (const bad of badInputs) {
  assert.throws(() => importLegacyEspenProject(bad, { id: 'reject-me', title: 'Reject me' }));
}
assert.throws(
  () => importLegacyEspenProject('{not json', { id: 'bad-json', title: 'Bad JSON' }),
  /malformed/,
);
assert.throws(
  () => importLegacyEspenProject(' '.repeat(2 * 1024 * 1024 + 1), { id: 'too-large', title: 'Oversized' }),
  /2 MiB/,
);
assert.throws(
  () => importLegacyEspenProject(legacyProject(), { id: '../bad', title: 'Unsafe ID' }),
  /project ID/,
);

const keyframe = keyframeAt(v4.project.clips[0], 5);
assert.ok(Math.abs(keyframe.scale - 1.3) < 0.0001);
assert.ok(Math.abs(keyframe.opacity - 88.75) < 0.0001);

const driver = new MemoryRecordDriver();
const storage = createAppStorage(ESPEN_PRO_PROJECT_CONTRACT, driver);
const assets = new MemoryAssetStore();
const service = createEspenProProjectService(storage, assets);
const record = await service.createFromLegacy(legacyProject(4), { id: 'project-alpha', title: 'Alpha Project' });
assert.equal(record.ownerAppId, 'espen-pro');
assert.equal(record.namespace, 'espen-pro/projects');
assert.equal(record.schemaVersion, 1);
assert.equal((await service.load('project-alpha'))?.project.id, 'project-alpha');
await assert.rejects(
  () => service.createFromLegacy(legacyProject(4), { id: 'project-alpha', title: 'Duplicate Project' }),
  /already exists/,
);

const localVideo = new Blob([Buffer.from([0, 1, 2, 3, 4, 5, 6, 7])], { type: 'video/webm' });
const attached = await service.attachMedia('project-alpha', 'screen-capture', 'screen capture.webm', localVideo, record.updatedAt);
assert.ok(attached);
assert.equal(attached.ownerAppId, 'espen-pro');
const loaded = await service.load('project-alpha');
assert.ok(loaded);
assert.equal(loaded.project.mediaAssets.length, 1);
assert.equal(loaded.project.project.clips.find(clip => clip.id === 'screen-main')?.requiresMediaRelink, false);

// A persisted clip may claim it is linked only when a compatible OPFS reference exists.
const missingLinkedAsset = structuredClone(loaded.project);
missingLinkedAsset.mediaAssets = [];
assert.equal(validateEspenProProject(missingLinkedAsset), false,
  'A linked video clip must not validate after its only OPFS asset reference disappears.');

const wrongLinkedMimeType = structuredClone(loaded.project);
wrongLinkedMimeType.mediaAssets[0].reference.mimeType = 'image/png';
assert.equal(validateEspenProProject(wrongLinkedMimeType), false,
  'A video clip must not accept an image asset reference.');

const unsafeLinkedFileName = structuredClone(loaded.project);
unsafeLinkedFileName.mediaAssets[0].fileName = '../outside.webm';
assert.equal(validateEspenProProject(unsafeLinkedFileName), false,
  'Stored media metadata must not contain path-like filenames.');

const emptyLinkedAsset = structuredClone(loaded.project);
emptyLinkedAsset.mediaAssets[0].reference.sizeBytes = 0;
assert.equal(validateEspenProProject(emptyLinkedAsset), false,
  'A linked media reference must describe a non-empty source asset.');

const reopenedMedia = await service.readMedia('project-alpha', 'screen-capture');
assert.equal(reopenedMedia.type, 'video/webm');
assert.deepEqual(Buffer.from(await reopenedMedia.arrayBuffer()), Buffer.from(await localVideo.arrayBuffer()));

const legacyExport = await service.exportLegacy('project-alpha');
assert.equal(legacyExport.version, 4);
assert.equal(legacyExport.clips.find(clip => clip.id === 'screen-main')?.requiresMediaRelink, true,
  'Legacy JSON export must clearly request relinking because it does not embed binary media.');
assert.equal(legacyExport.clips.find(clip => clip.id === 'screen-main')?.mediaName, 'screen-capture.webm');
assert.equal(legacyExport.clips.find(clip => clip.id === 'headline')?.text, 'A new story, told in motion.');

await assert.rejects(
  () => service.attachMedia('project-alpha', 'screen-capture', 'wrong-image.png', new Blob([Buffer.from([1, 2])], { type: 'image/png' }), loaded.record.updatedAt),
  /does not match/,
);
await assert.rejects(
  () => service.attachMedia('project-alpha', 'unknown-source', 'unknown.webm', localVideo, loaded.record.updatedAt),
  /not referenced/,
);
assert.equal(await storage.list().then(records => records.length), 1);

const foreignStorage = createAppStorage({ appId: 'umbra-os', namespace: 'umbra-os/documents', schemaVersion: 1 }, driver);
await foreignStorage.put('same-id', { note: 'different owner, different key' });
assert.equal(await storage.list().then(records => records.length), 1,
  'An Espen Pro query must never include another app owner, even when record IDs are equal.');
assert.equal((await foreignStorage.list()).length, 1);
assert.equal(await driver.listAll().then(records => records.length), 2);

const stale = await service.save(loaded.project, record.updatedAt);
assert.equal(stale, null, 'A stale project revision must not overwrite an attached media update.');

const tampered = structuredClone(loaded.project);
tampered.mediaAssets[0].reference.sha256 = 'f'.repeat(64);
assert.equal(validateEspenProProject(tampered), true,
  'The record schema validates reference shape; the asset driver verifies actual bytes on read.');
await assert.rejects(
  () => assets.get(ESPEN_PRO_MEDIA_CONTRACT, tampered.mediaAssets[0].reference),
  /SHA-256/,
);
assert.equal(service ? true : false, true);

const sourceFixtureRecord = createStoredRecord(
  ESPEN_PRO_PROJECT_CONTRACT,
  'synthetic-only',
  { project: 'fixture' },
  { now: () => new Date('2026-12-01T00:00:00.000Z') },
);
assert.equal(sourceFixtureRecord.ownerAppId, 'espen-pro');

console.log('Espen Pro 2.0 project compatibility checks passed:');
console.log('- Legacy schema v3 and v4 import into one versioned 2.0 project envelope.');
console.log('- Project structure, clips, all 61 original effects, keyframes and relink metadata are validated.');
console.log('- Project limits, unsafe IDs, invalid motion effects, malformed JSON and duplicate/oversized keyframes fail closed.');
console.log('- App-owned IndexedDB record writes use compare-and-put revision protection.');
console.log('- Media attachments remain local, are content-addressed and are verified on read.');
console.log('- Legacy JSON export preserves project features while marking external media for explicit relinking.');
console.log('- Synthetic media only. No visitor data or production storage is read.');
