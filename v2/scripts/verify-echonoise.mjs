import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { validateExperienceManifest } from '../src/lib/app-host.ts';
import { validateStorageContract } from '../src/lib/storage/model.ts';
import { CURIOID_LEGACY_LOCAL_STORAGE_KEYS } from '../src/lib/storage/legacy-readers.ts';
import { ECHONoise_MANIFEST } from '../src/experiences/echonoise.ts';

validateExperienceManifest(ECHONoise_MANIFEST);
validateStorageContract({
  appId:ECHONoise_MANIFEST.storage.owner,
  namespace:ECHONoise_MANIFEST.storage.namespace,
  schemaVersion:ECHONoise_MANIFEST.storage.schemaVersion,
  legacySources:ECHONoise_MANIFEST.storage.legacySources,
});
assert.equal(ECHONoise_MANIFEST.id,'echonoise-os');
assert.equal(ECHONoise_MANIFEST.category,'listen');
assert.equal(ECHONoise_MANIFEST.storage.owner,'echonoise-os');
assert.equal(ECHONoise_MANIFEST.storage.namespace,'echonoise-os/workspace');
assert.equal(ECHONoise_MANIFEST.version,'2.1.0');
assert.deepEqual(ECHONoise_MANIFEST.presentations,['standalone']);
assert.ok(ECHONoise_MANIFEST.capabilities.includes('audio'));
assert.ok(ECHONoise_MANIFEST.storage.legacySources?.every(source=>source.access==='read-only'));
const requiredKeys=[
  'curioid-echonoise-state-v1','curioid-echonoise-songbook-v1','curioid-echonoise-lexicon-studies-v1',
  'curioid-echonoise-arcade-stats-v1','curioid-echonoise-imported-sound-palettes-v1',
  'curioid-echonoise-theme-v1','curioid-echonoise-master-muted-v1','curioid-echonoise-master-volume-v1',
  'curioid-echonoise-audio-preference-set-v1','curioid-echo-cabinet-pattern-v1','curioid-noise-choir-voices-v2'
];
for(const key of requiredKeys)assert.ok(CURIOID_LEGACY_LOCAL_STORAGE_KEYS.includes(key),'Missing exact legacy source allowlist entry: '+key);

const root=path.resolve('..');
const read=relative=>readFile(path.join(root,relative),'utf8');
const [listen,route,entry,app,throat,lexicon,worker,legacyStudio]=await Promise.all([
 read('v2/src/data/experiences/listen.json'),
 read('v2/src/pages/apps/echonoise/index.astro'),
 read('v2/src/scripts/echonoise-page.ts'),
 read('v2/src/experiences/echonoise.ts'),
 read('apps/audio/vocal-tract-app.js'),
 read('apps/audio/vocal-lexicon.js'),
 read('v2/public/service-worker-current.js'),
 read('runtime/projects/os/projects-os-echonoise.js')
]);
const catalogue=JSON.parse(listen);
const listing=catalogue.find(item=>item.id==='echonoise-os');
assert.equal(listing?.v2Path,'apps/echonoise/');
assert.equal(listing?.legacyPath,undefined,'The original homepage fallback is generated during release assembly, not stored as a source file.');
const registrySource=await read('v2/src/lib/registry.ts');
assert.match(registrySource,/const legacyHome = legacyBase \+ 'original\.html';/);
assert.match(registrySource,/return `\$\{legacyHome\}#curioid=\$\{experience\.id\}`;/,'The stable original-home fallback must remain available for the Echonoise legacy ID.');
assert.match(route,/data-experience-root/);
assert.match(route,/generated\/echonoise-page\.js/);
assert.match(entry,/ECHONoise_MANIFEST/);
assert.match(entry,/createAppStorage/);
assert.match(app,/curioid-echonoise-state-v1/);
assert.match(app,/curioid-echonoise-songbook-v1/);
assert.match(app,/curioid-echonoise-lexicon-studies-v1/);
assert.match(app,/compareAndPut/);
assert.match(app,/vocalPronunciationOverrides/);
assert.match(app,/data-echo-play/);
assert.match(app,/data-echo-arrangement-add/,'The 2.0 Studio must expose arrangement editing.');
assert.match(app,/normalizeArrangement/,'Arrangement data must be normalized before persistence.');
assert.match(app,/data-echo-piano-step/,'The 2.0 Studio must expose its note-level piano roll.');
assert.match(app,/normalizePianoNotes/,'Piano notes must be normalized before persistence.');
assert.match(app,/pianoNotes:safeJson\(state\.pianoNotes\)/,'Songbook entries must retain their piano-roll notes.');
assert.match(app,/state\.arrangement\[arrangementBar\]/,'Sequencer playback must follow the ordered arrangement.');
assert.match(app,/playMidi\(note\.midi/,'The local audio engine must play piano-roll MIDI notes.');
assert.match(legacyStudio,/function pianoGridMarkup\(/,'The original studio piano-roll source must remain preserved.');
assert.match(legacyStudio,/function arrangementMarkup\(/,'The original studio arrangement source must remain preserved.');

assert.match(app,/data-echo-save-song/);
assert.match(app,/data-echo-arcade-mode="six"/,'Music Arcade must expose the Rhythm Grid mode.');
assert.match(app,/data-echo-arcade-mode="center"/,'Music Arcade must expose the Center Guard mode.');
assert.match(app,/data-echo-arcade-mode="interval"/,'Music Arcade must expose the Interval Ear mode.');
assert.match(app,/data-echo-arcade-mode="chord"/,'Music Arcade must expose the Chord Ear mode.');
assert.match(app,/const makeArcadeChart/,'Rhythm games need a procedural note-chart generator.');
assert.match(app,/ARCADE_INTERVALS/,'Interval Ear must have source-backed interval definitions.');
assert.match(app,/ARCADE_CHORDS/,'Chord Ear must have source-backed chord definitions.');
assert.match(app,/writeRecord\('arcade'/,'Arcade scores must be persisted in the Echonoise-owned arcade record.');
assert.match(app,/data-echo-arcade-lane/,'Rhythm games must expose touch-friendly lane controls.');

assert.equal((app.match(/const aliasOverrides=/g)||[]).length,1,'The alias-map textarea must be synchronized only once.');
assert.match(app,/const importVoicebank=async/,'Echonoise must expose the bounded local UTAU/OpenUtau voicebank importer.');
assert.match(app,/allocateVoicebankPhonemeDurations/,'Recorded Vocal Synth must allocate duration by ARPABET phone class and stress.');
assert.match(app,/VOICEBANK_DIPHTHONG_TARGETS/,'Recorded and fallback vowels must preserve diphthong motion.');
assert.match(app,/playSyntheticVocalPhone/,'Missing aliases must use phonetic fallback instead of plain MIDI notes.');
assert.match(app,/phraseBreak/,'Generated vocal phrases must preserve punctuation and phrase boundaries.');
assert.match(app,/entry\.preutterance/,'Voicebank playback must honour oto.ini preutterance.');
assert.match(app,/entry\.overlap/,'Voicebank playback must honour oto.ini overlap.');

assert.match(app,/oto\.ini/i,'Voicebank import must identify oto.ini metadata.');
assert.match(app,/128\*1024\*1024/,'Decoded voicebank memory must remain bounded to 128 MB.');
assert.match(app,/512\*1024\*1024/,'Selected voicebank input must remain bounded to 512 MB.');
assert.match(app,/25000/,'Voicebank alias parsing must have an explicit entry limit.');
assert.match(app,/decodeAudioData\(await file\.arrayBuffer\(\)\)/,'Voicebank samples must decode locally on demand.');
assert.match(app,/voicebankSampleNodes/,'Recorded sample playback must have an explicit cleanup registry.');
assert.match(app,/target\.closest\('\[data-echo-voicebank-save\]'\)/,'Voicebank alias save action must be wired.');
assert.match(app,/target\.closest\('\[data-echo-voicebank-export\]'\)/,'Voicebank alias export action must be wired.');
assert.match(app,/target\.closest\('\[data-echo-voicebank-unload\]'\)/,'Voicebank unload action must be wired.');

assert.match(legacyStudio,/function parseVoicebankFiles/,'The original UTAU/OpenUtau import implementation must remain preserved.');
assert.match(legacyStudio,/function resolveVoiceAlias/,'The legacy contextual alias-resolution reference must remain available.');

assert.match(app,/data-echo-analyze/);
assert.match(app,/apps\/throat-lab\/\?phrase=/,'Echonoise 2.1 must hand phrases to the standalone THROAT route.');
assert.doesNotMatch(app,/localStorage\s*\.\s*(?:setItem|removeItem|clear)\s*\(/,'The new Echonoise experience must never write legacy localStorage keys directly.');
assert.match(throat,/curioid-v2-storage-v1[\s\S]*?echonoise-os\/workspace[\s\S]*?vocalPronunciationOverrides/,'THROAT must read the Echonoise 2.0 owner record by reference.');
assert.match(throat,/async function personalOverrides[\s\S]*?return map;/,'THROAT must resolve active 2.0 overrides before its legacy fallback.');
assert.doesNotMatch(throat,/localStorage\s*\.\s*(?:setItem|removeItem|clear)\s*\(/,'THROAT must remain a read-only consumer of Echonoise overrides.');

const lexiconIntegrity=/script\.integrity\s*=\s*['"]([^'"]+)['"]/.exec(throat)?.[1];
const actualLexiconIntegrity='sha384-'+createHash('sha384').update(lexicon).digest('base64');
assert.equal(lexiconIntegrity,actualLexiconIntegrity,'THROAT shared lexicon SHA-384 pin does not match the current file.');
const dataHash=/const\s+DATA_SHA256\s*=\s*['"]([a-f0-9]{64})['"]/.exec(lexicon)?.[1];
const dataSri=/const\s+DATA_SRI\s*=\s*['"]([^'"]+)['"]/.exec(lexicon)?.[1];
const dataPath=/const\s+DATA_FILE\s*=\s*['"]([^'"]+)['"]/.exec(lexicon)?.[1];
assert.equal(dataPath,'data/audio/vocal-lexicon-data.json');
const bytes=await readFile(path.join(root,dataPath));
assert.equal(createHash('sha256').update(bytes).digest('hex'),dataHash,'Shared pronunciation dataset SHA-256 mismatch.');
assert.equal('sha256-'+createHash('sha256').update(bytes).digest('base64'),dataSri,'Shared pronunciation dataset SRI mismatch.');
assert.match(worker,/apps\/echonoise\//);
assert.match(worker,/generated\/echonoise-page\.js/);

const bundle=await stat(path.resolve('public/generated/echonoise-page.js')).catch(()=>null);
assert.ok(bundle?.isFile()&&bundle.size>20000,'Echonoise 2.0 entry bundle is missing or unexpectedly small.');
const source=await readFile(new URL('../src/experiences/echonoise.ts',import.meta.url),'utf8');
assert.ok(source.includes('createEchonoiseMigrationPlan')&&source.includes('executeOwnerMigration')&&source.includes('previewOwnerMigration'),
  'Echonoise must use a single owner-approved migration transaction for its eleven legacy keys.');
assert.ok(source.includes('legacy-migration-bundle')&&source.includes('curioid-echonoise-legacy-bundle'),
  'The approved import must preserve the complete eleven-key source bundle.');
assert.ok(source.includes('persistMigrationSafetySnapshot'),
  'Echonoise import must persist and read back a same-owner rollback snapshot before writing the bundle.');
assert.ok(source.includes('migration-choice')&&source.includes("choice:'fresh'"),
  'Echonoise fresh choice must be a durable owner-scoped decision record, not a partial slot import.');
assert.ok(!source.includes('function readLegacy(key:string)'),
  'Echonoise must not read legacy localStorage opportunistically from individual slot migrations.');
assert.ok(source.includes("else if(validFreshChoice)")&&source.includes("else if(bundleRecord)"),
  'An explicit fresh choice must bypass an invalid preserved migration bundle on reload.');
assert.ok(source.includes("The Echonoise recovery bundle is invalid")&&source.includes("migrationFreshButton.disabled=false"),
  'An invalid recovery bundle must preserve a fresh-workspace escape path.');
assert.ok(source.includes('data-echo-migration-import')&&source.includes('data-echo-migration-fresh'),
  'Echonoise must present explicit import and start-fresh choices.');
console.log('Echonoise static contracts passed: read-only migration allowlist, owner isolation, 2.1 route, five-track audio UI, lazy shared lexicon, THROAT read-only reference, dataset SHA-256/SRI and worker shell.');
