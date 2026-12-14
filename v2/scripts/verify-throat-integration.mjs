import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const repoRoot = path.resolve('..');
const read = relative => readFile(path.join(repoRoot, relative), 'utf8');
const requiredFiles = [
  'throat-lab.html',
  'apps/audio/vocal-tract-app.js',
  'apps/audio/vocal-tract-worklet.js',
  'apps/audio/vocal-tract-mp3-worker.js',
  'apps/audio/vocal-lexicon.js',
  'apps/audio/NOTICE-LAMEJS.txt',
  'data/audio/vocal-lexicon-data.json',
  'runtime/projects/os/projects-os-echonoise.js',
  'v2/src/data/experiences/listen.json'
];
for (const relative of requiredFiles) {
  const details = await stat(path.join(repoRoot, relative)).catch(() => null);
  assert.ok(details?.isFile(), 'Missing THROAT integration file: ' + relative);
}

const [page, app, worklet, mp3Worker, lexicon, echonoise, listen] = await Promise.all([
  read('throat-lab.html'),
  read('apps/audio/vocal-tract-app.js'),
  read('apps/audio/vocal-tract-worklet.js'),
  read('apps/audio/vocal-tract-mp3-worker.js'),
  read('apps/audio/vocal-lexicon.js'),
  read('runtime/projects/os/projects-os-echonoise.js'),
  read('v2/src/data/experiences/listen.json')
]);

const throatTwoOnePage = await read('v2/src/pages/apps/throat-lab/index.astro');
const throatTwoOneEcho = await read('v2/src/experiences/echonoise.ts');
const throatEntry = JSON.parse(listen).find(item => item.id === 'throat-lab');
assert.equal(throatEntry?.legacyPath, 'throat-lab.html', 'The original THROAT URL must remain available.');
assert.equal(throatEntry?.v2Path, 'apps/throat-lab/', 'THROAT must have a standalone 2.1 route.');
assert.match(throatTwoOnePage, /document\.head\.prepend\(throatBase\)/, 'The 2.1 route must resolve original assets from the shared site root.');
assert.match(throatTwoOnePage, /src="\/curioid\/apps\/audio\/vocal-tract-app\.js"/, 'The 2.1 route must load the protected original controller.');
assert.match(throatTwoOneEcho, /context\.navigate\(['"]\/curioid\/apps\/throat-lab\/\?phrase='/, 'Echonoise 2.1 must hand phrases to the new THROAT route.');
assert.match(page, /<meta\s+name="viewport"/i, 'THROAT page must declare a responsive viewport.');
assert.match(page, /<script\s+src="apps\/audio\/vocal-tract-app\.js"\s+defer><\/script>/i,
  'THROAT page must load its real standalone controller.');
for (const control of ['build-phrase','record-start','record-stop','export-wav','export-mp3']) {
  assert.ok(page.includes('id="' + control + '"'), 'Missing THROAT UI control: ' + control);
}
assert.match(listen, /"id"\s*:\s*"throat-lab"[\s\S]*?"legacyPath"\s*:\s*"throat-lab\.html"/,
  'The canonical catalogue must resolve THROAT to its real stable route.');

const appWorklet = /audioWorklet\.addModule\(['"]([^'"]+)['"]\)/.exec(app)?.[1];
const nodeName = /new AudioWorkletNode\([^,]+,\s*['"]([^'"]+)['"]/.exec(app)?.[1];
const registeredName = /registerProcessor\(['"]([^'"]+)['"]/.exec(worklet)?.[1];
assert.equal(appWorklet, 'apps/audio/vocal-tract-worklet.js', 'THROAT must load its committed AudioWorklet.');
assert.equal(nodeName, 'throat-lab-processor', 'THROAT must instantiate the expected processor.');
assert.equal(registeredName, nodeName, 'AudioWorklet processor name does not match the app.');
assert.match(worklet, /Number\.isFinite\(outputSum\)/, 'Worklet output must guard against non-finite samples.');

const lexiconPath = /script\.src\s*=\s*['"]([^'"]+)['"]/.exec(app)?.[1];
const actualLexiconIntegrity = /script\.integrity\s*=\s*['"]([^'"]+)['"]/.exec(app)?.[1];
assert.equal(lexiconPath, 'apps/audio/vocal-lexicon.js', 'THROAT must reuse the shared Echonoise lexicon module.');
const expectedLexiconIntegrity = 'sha384-' + createHash('sha384').update(lexicon).digest('base64');
assert.equal(actualLexiconIntegrity, expectedLexiconIntegrity, 'THROAT lexicon SHA-384 SRI pin does not match the committed bytes.');

const dataPath = /const\s+DATA_FILE\s*=\s*['"]([^'"]+)['"]/.exec(lexicon)?.[1];
const expectedDataHash = /const\s+DATA_SHA256\s*=\s*['"]([a-f0-9]{64})['"]/.exec(lexicon)?.[1];
const expectedDataSri = /const\s+DATA_SRI\s*=\s*['"]([^'"]+)['"]/.exec(lexicon)?.[1];
assert.equal(dataPath, 'data/audio/vocal-lexicon-data.json', 'The shared pronunciation data path changed unexpectedly.');
assert.ok(expectedDataHash && expectedDataSri, 'The shared pronunciation data must declare both SHA-256 pins.');
const dataPathOnDisk = path.join(repoRoot, dataPath);
const dataBytes = await readFile(dataPathOnDisk);
const dataStats = await stat(dataPathOnDisk);
assert.ok(dataStats.size > 1024 * 1024, 'The shared pronunciation dataset is unexpectedly small.');
assert.ok(dataStats.size <= 4 * 1024 * 1024, 'The pronunciation dataset exceeds the loader 4 MB safety limit.');
assert.equal(createHash('sha256').update(dataBytes).digest('hex'), expectedDataHash,
  'The shared Echonoise pronunciation dataset SHA-256 does not match.');
assert.equal('sha256-' + createHash('sha256').update(dataBytes).digest('base64'), expectedDataSri,
  'The shared Echonoise pronunciation dataset SRI does not match.');
assert.match(lexicon, /credentials:\s*['"]omit['"][\s\S]*redirect:\s*['"]error['"][\s\S]*integrity:\s*DATA_SRI/,
  'Pronunciation data fetch must keep anonymous credentials, redirect refusal and native SRI verification.');

assert.match(app, /localStorage\.getItem\(['"]curioid-echonoise-state-v1['"]\)/,
  'THROAT must read the Echonoise-owned pronunciation overrides.');
assert.ok(
  app.includes('curioid-v2-storage-v1') &&
  app.includes('echonoise-os/workspace') &&
  app.includes('vocalPronunciationOverrides'),
  'THROAT must read the active Echonoise 2.0 session record by reference.',
);
assert.ok(
  app.includes('async function personalOverrides') &&
  app.includes('readV2EchonoiseOverrides'),
  'THROAT must prefer the active 2.0 pronunciation owner before its legacy fallback.',
);
assert.doesNotMatch(app, /localStorage\s*\.\s*(?:setItem|removeItem|clear)\s*\(/,
  'THROAT must not write to or clear the Echonoise-owned storage key.');
assert.doesNotMatch(app, /getUserMedia\s*\(/, 'THROAT recording must stay on the local synth output, not the microphone.');
assert.match(app, /new URLSearchParams\(location\.search\)\.get\(['"]phrase['"]\)/,
  'THROAT must accept the phrase supplied by Echonoise.');
assert.match(app, /initialPhrase\.slice\(0,\s*240\)/,
  'The incoming phrase must remain bounded to the app input limit.');
assert.match(app, /function toWav\(buffer\)/, 'Native WAV export encoder is missing.');
assert.match(app, /write\(0,\s*['"]RIFF['"]\)[\s\S]*write\(8,\s*['"]WAVE['"]\)/,
  'WAV output must carry a valid RIFF/WAVE header.');
assert.match(app, /new Blob\(\[raw\],\s*\{\s*type:\s*['"]audio\/wav['"]\s*\}\)/,
  'WAV output MIME type must be audio/wav.');
assert.match(app, /\$\(['"]#export-wav['"]\)\.addEventListener\(['"]click['"],\s*exportWav\)/,
  'WAV export control must be connected to the exporter.');
assert.match(app, /\$\(['"]#export-mp3['"]\)\.addEventListener\(['"]click['"],\s*exportMp3\)/,
  'Optional MP3 must only be invoked through its explicit export action.');
assert.match(app, /new Worker\(['"]apps\/audio\/vocal-tract-mp3-worker\.js['"]\)/,
  'The optional MP3 worker path is missing.');
assert.match(mp3Worker, /importScripts\(['"]https:\/\/cdn\.jsdelivr\.net\/npm\/lamejs@1\.2\.1\/lame\.min\.js['"]\)/,
  'The optional MP3 worker dependency changed; review its notice and provenance.');

assert.match(echonoise, /function sendPhraseToThroat\(text\)/, 'Echonoise phrase handoff function is missing.');
assert.match(echonoise, /new URL\(['"]\/curioid\/throat-lab\.html['"],\s*window\.location\.origin\)/,
  'Echonoise must point to the stable THROAT path under /curioid/.');
assert.match(echonoise, /target\.searchParams\.set\(['"]phrase['"],\s*phrase\)/,
  'Echonoise must pass the phrase as an encoded URL parameter.');
for (const selector of ['data-eno-vocal-to-throat','data-eno-lex-to-throat','data-eno-lex-compare-throat']) {
  assert.ok(echonoise.includes(selector), 'Missing Echonoise THROAT handoff control: ' + selector);
}

const syntaxFiles = [
  'apps/audio/vocal-tract-app.js',
  'apps/audio/vocal-tract-worklet.js',
  'apps/audio/vocal-tract-mp3-worker.js',
  'apps/audio/vocal-lexicon.js',
  'runtime/projects/os/projects-os-echonoise.js'
];
for (const relative of syntaxFiles) {
  const result = spawnSync(process.execPath, ['--check', path.join(repoRoot, relative)], { encoding:'utf8' });
  assert.equal(result.status, 0, 'JavaScript syntax failed for ' + relative + ': ' + (result.stderr || result.stdout || 'unknown error'));
}

console.log('THROAT integration contracts passed: ' + JSON.stringify({
  requiredFiles:requiredFiles.length,
  syntaxChecked:syntaxFiles.length,
  lexiconSha384:'passed',
  pronunciationDataSha256AndSRI:'passed',
  catalogueRoute:'throat-lab.html',
  standaloneRoute:'apps/throat-lab/',
  echonoiseHandoff:'passed',
  readOnlyPronunciationOverrides:'passed',
  localSynthRecording:'passed',
  nativeWavAndOptionalMp3:'passed'
}));
