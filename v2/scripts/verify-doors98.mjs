import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { File } from 'node:buffer';
import { webcrypto } from 'node:crypto';
import { validateExperienceManifest } from '../src/lib/app-host.ts';
import { validateStorageContract, makeStorageKey } from '../src/lib/storage/model.ts';
import { CURIOID_LEGACY_DATABASES } from '../src/lib/storage/legacy-readers.ts';
import { DOORS98_MANIFEST } from '../src/experiences/doors98.ts';
import { DOORS98_SNAKE_SIZE, DOORS98_SNAKE_RECORD_FORMAT, createDoors98SnakeState, chooseDoors98SnakeFood, advanceDoors98Snake, parseDoors98SnakeBest } from '../src/experiences/doors98-snake.ts';
import { DOORS98_NUMBER_MERGE_SIZE, DOORS98_NUMBER_MERGE_RECORD_FORMAT, createDoors98NumberMergeBoard, spawnDoors98NumberMergeTile, moveDoors98NumberMergeBoard, hasDoors98NumberMergeMoves, parseDoors98NumberMergeBest } from '../src/experiences/doors98-number-merge.ts';
import { DOORS98_MEMORY_MATCH_FACES, DOORS98_MEMORY_MATCH_RECORD_FORMAT, shuffleDoors98MemoryMatchDeck, parseDoors98MemoryMatchBest } from '../src/experiences/doors98-memory-match.ts';
import { DOORS98_LIGHTS_OUT_SIZE, toggleDoors98LightsOutCell, countDoors98LightsOutOn, createDoors98LightsOutPuzzle, getDoors98TicTacToeWinner, isDoors98TicTacToeDraw, chooseDoors98TicTacToeComputerMove } from '../src/experiences/doors98-arcade-classics.ts';
import { DOORS98_ARCADE_BATCH_IDS, generateDoors98RoomCode, scoreDoors98RoomCode, scoreDoors98WordGuess, createDoors98ConnectFourBoard, dropDoors98ConnectFourDisc, getDoors98ConnectFourWinner, chooseDoors98ConnectFourColumn, createDoors98MathQuestion } from '../src/experiences/doors98-arcade-batch.ts';
import { DOORS98_MEMORY_MATCH_RECORD_ID, DOORS98_WINDOW_PAIRS_RECORD_ID } from '../src/experiences/doors98-memory-match.ts';
import { DOORS98_ARCADE_CLASSICS_BATCH_IDS, getDoors98MineNeighbors, generateDoors98MineBoard, revealDoors98MineArea, createDoors98SlidingPuzzle, getDoors98SlidingNeighbors, moveDoors98SlidingPuzzle, isDoors98SlidingPuzzleSolved, generateDoors98Maze, hasDoors98MazePath, createDoors98PyramidDeck, getDoors98PyramidFreeIndices, canDoors98PyramidPair } from '../src/experiences/doors98-arcade-classics-batch.ts';
import { DOORS98_ARCADE_NEXT_BATCH_IDS, collidesDoors98Tetris, rotateDoors98TetrisShape, findDoors98MatchThreeRuns, swapDoors98MatchThreeTiles, getDoors98BubbleGroup, compactDoors98BubbleColumns, wrapDoors98ArcadePosition, getDoors98InvaderHitIndex, getDoors98DoodleLandingIndex, advanceDoors98FlappyBird } from '../src/experiences/doors98-arcade-next-batch.ts';
import { DOORS98_TOOLS_BATCH_IDS, encodeDoors98Base64, decodeDoors98Base64, inspectDoors98Url, analyzeDoors98Text, differenceDoors98Dates, offsetDoors98Date, encodeDoors98HtmlEntities, decodeDoors98HtmlEntities, createDoors98AsciiArt, generateDoors98Password, createDoors98Palette, calculateDoors98Contrast, parseDoors98Csv, cleanDoors98Csv } from '../src/experiences/doors98-tools-batch.ts';
import { DOORS98_FILE_UTILITY_IDS, inspectDoors98ImageMetadata, parseDoors98AnalysisCsv, analyzeDoors98Csv, convertDoors98FileText, calculateDoors98ScientificExpression, simulateDoors98ColourVision, readDoors98InternalClipboard, writeDoors98InternalClipboard } from '../src/experiences/doors98-file-utility-batch.ts';
import { DOORS98_SCIENCE_LABS_IDS, calculateDoors98Pendulum, stepDoors98Orbit, doors98OrbitEnergy, calculateDoors98Spectrum, calculateDoors98Molecule, stepDoors98Life, simulateDoors98Probability, doors98WaveValue, parseDoors98ScienceCsv, transformDoors98Data, parseDoors98Chart, createDoors98ChartSvg } from '../src/experiences/doors98-science-labs-batch.ts';
import { DOORS98_SYSTEM_BATCH_IDS, transformDoors98Cipher, generateDoors98Password as generateSystemPassword, generateDoors98Passphrase, validateDoors98SystemSnapshot } from '../src/experiences/doors98-system-batch.ts';
import { DOORS98_WORKBENCH_NEXT_IDS, compareDoors98Text, getDoors98ContrastRatio, createDoors98ColourPalette, buildDoors98HtmlPreviewDocument, formatDoors98Receipt } from '../src/experiences/doors98-workbench-next-batch.ts';
import { DOORS98_ROOMS_BATCH_IDS } from '../src/experiences/doors98-rooms-batch.ts';
import { DOORS98_PRODUCTIVITY_IDS } from '../src/experiences/doors98-productivity-batch.ts';
import { DOORS98_ODDITIES_IDS, formatDoors98Duration, buildDoors98OracleLayout, createDoors98DreamPrompt, summarizeDoors98Census } from '../src/experiences/doors98-oddities-batch.ts';
import { DOORS98_MEDIA_IDS } from '../src/experiences/doors98-media-batch.ts';
import { DOORS98_FINAL_BATCH_IDS, calculateDoors98Invoice, normalizeDoors98BookmarkUrl, calculateDoors98HabitStreak, createDoors98PixelSvg, layoutDoors98MindMap } from '../src/experiences/doors98-final-batch.ts';
import { SANDBOX_MANIFEST } from '../src/experiences/sandbox-workspace.ts';
import { FIELD_NOTES_MANIFEST } from '../src/experiences/field-notes.ts';
import doors98ProgramsData from '../src/data/doors98-programs.json' with { type: 'json' };
import {
  DOORS98_V86_API_TARGET, DOORS98_V86_LIMITS,
  validateDoors98V86Selection, createDoors98V86BlankDisk,
  fingerprintDoors98V86Machine, createDoors98V86Snapshot, readDoors98V86Snapshot,
} from '../src/experiences/doors98-v86.ts';

validateExperienceManifest(DOORS98_MANIFEST);
validateExperienceManifest(SANDBOX_MANIFEST);
validateExperienceManifest(FIELD_NOTES_MANIFEST);

assert.equal(DOORS98_MANIFEST.id, 'dead-interface');
assert.deepEqual(DOORS98_MANIFEST.nestedModeIds, ['sandbox-os']);
assert.equal(DOORS98_MANIFEST.storage.owner, 'dead-interface');
assert.equal(DOORS98_MANIFEST.storage.namespace, 'dead-interface/desktop');
assert.ok(DOORS98_MANIFEST.storage.migrationIds.includes('doors98-arcade-score-import-choice-v1'));

assert.equal(doors98ProgramsData.programs.length, 186);
const nativeDoors98ProgramCount = doors98ProgramsData.programs.filter(program => program.migrationStatus === 'native-2.1').length;
const pendingDoors98ProgramCount = doors98ProgramsData.programs.filter(program => program.migrationStatus === 'legacy-only').length;
assert.equal(nativeDoors98ProgramCount, 186);
assert.equal(pendingDoors98ProgramCount, 0);
assert.equal(nativeDoors98ProgramCount + pendingDoors98ProgramCount, doors98ProgramsData.programs.length,
  'Every original Doors98 program must be explicitly classified as native or migration-pending.');

assert.deepEqual(DOORS98_FINAL_BATCH_IDS, [
  'clipboard-vault', 'slide-studio', 'form-studio', 'web-room', 'language-studio',
  'time-tracker', 'invoice-studio', 'habit-grid', 'daily-journal', 'shopping-list',
  'colour-studio', 'pixel-studio', 'svg-workshop', 'mind-map',
]);
for (const id of DOORS98_FINAL_BATCH_IDS) {
  const program = doors98ProgramsData.programs.find(item => item.id === id);
  assert.ok(program, 'Final Doors98 source program ' + id + ' must remain in the inventory.');
  assert.equal(program.migrationStatus, 'native-2.1', id + ' must have a native 2.1 launch path.');
}
assert.deepEqual(calculateDoors98Invoice([{ quantity: 2, unitPrice: 4.5 }], 20), {
  subtotalCents: 900, taxCents: 180, totalCents: 1080,
});
assert.throws(() => calculateDoors98Invoice([{ quantity: 0, unitPrice: 4.5 }], 20), /quantity or unit price/);
assert.throws(() => calculateDoors98Invoice([{ quantity: 1, unitPrice: 4.5 }], 101), /between zero and 100/);
assert.equal(normalizeDoors98BookmarkUrl('https://example.com/path'), 'https://example.com/path');
assert.throws(() => normalizeDoors98BookmarkUrl('javascript:alert(1)'), /HTTP and HTTPS/);
assert.throws(() => normalizeDoors98BookmarkUrl('https://user:pass@example.com/'), /without embedded credentials/);
assert.equal(calculateDoors98HabitStreak(['2026-12-15', '2026-12-16', '2026-12-17'], '2026-12-17'), 3);
assert.equal(calculateDoors98HabitStreak(['2026-12-15'], '2026-12-17'), 0);
const pixelSvg = createDoors98PixelSvg(Array(256).fill('#aabbcc'), 16);
assert.match(pixelSvg, /<svg/);
assert.match(pixelSvg, /fill="#aabbcc"/);
assert.throws(() => createDoors98PixelSvg(['url(javascript:1)'], 1), /six-digit HEX/);
const mapLayout = layoutDoors98MindMap([
  { id: 'root', label: 'Root', parentId: null },
  { id: 'branch', label: 'Branch', parentId: 'root' },
]);
assert.deepEqual(mapLayout.map(node => node.depth), [0, 1]);
assert.throws(() => layoutDoors98MindMap([
  { id: 'a', label: 'A', parentId: 'b' },
  { id: 'b', label: 'B', parentId: 'a' },
]), /cycle/);
assert.throws(() => layoutDoors98MindMap([
  { id: 'a', label: 'A', parentId: 'missing' },
]), /missing node/);

assert.deepEqual(DOORS98_SCIENCE_LABS_IDS, [
  'pendulum-lab', 'orbit-desk', 'spectral-lab', 'molecule-desk', 'cellular-desk',
  'probability-desk', 'signal-scope', 'weather-station', 'afterimage-lab',
  'data-forge', 'checksum-lab', 'chart-room',
]);
for (const id of DOORS98_SCIENCE_LABS_IDS) {
  const program = doors98ProgramsData.programs.find(item => item.id === id);
  assert.ok(program, 'Science Lab source program ' + id + ' must remain in the inventory.');
  assert.equal(program.migrationStatus, 'native-2.1', id + ' must be a native 2.1 program.');
}
const pendulumReading = calculateDoors98Pendulum(1.1, 9.81, 25);
assert.ok(pendulumReading.periodSeconds > 2 && pendulumReading.periodSeconds < 2.2);
assert.ok(pendulumReading.angularFrequency > 2.9 && pendulumReading.angularFrequency < 3.1);
assert.throws(() => calculateDoors98Pendulum(0, 9.81, 25), /outside the supported/);
const orbitInitial = { x: 104, y: 0, vx: 0, vy: Math.sqrt(18000 / 104) };
const orbitNext = stepDoors98Orbit(orbitInitial, 18000, 0.07);
assert.ok(Object.values(orbitNext).every(Number.isFinite));
assert.ok(doors98OrbitEnergy(orbitInitial, 18000) < 0);
const spectrum500 = calculateDoors98Spectrum(500);
assert.ok(Math.abs(spectrum500.frequencyThz - 599.584916) < 0.001);
assert.ok(Math.abs(spectrum500.photonEnergyEv - 2.479684) < 0.001);
assert.throws(() => calculateDoors98Spectrum(701), /between 380 and 700/);
const glucose = calculateDoors98Molecule({ C: 6, H: 12, O: 6 });
assert.equal(glucose.formula, 'C₆H₁₂O₆');
assert.equal(glucose.atomCount, 24);
assert.ok(Math.abs(glucose.mass - 180.156) < 1e-9);
assert.throws(() => calculateDoors98Molecule({ Xx: 1 }), /supported atoms/);
assert.throws(() => calculateDoors98Molecule({ H: -1 }), /supported atoms/);
assert.throws(() => calculateDoors98Molecule({ H: 1.5 }), /supported atoms/);
const blinker = new Uint8Array(25);
blinker[11] = 1; blinker[12] = 1; blinker[13] = 1;
const verticalBlinker = stepDoors98Life(blinker, 5, 5, 'conway');
assert.deepEqual([...verticalBlinker], [...new Uint8Array(25).map((_, index) => [7, 12, 17].includes(index) ? 1 : 0)]);
assert.equal(stepDoors98Life(blinker, 5, 5, 'highlife').length, 25);
const coinSample = simulateDoors98Probability('coin', 100, () => 0.1);
assert.equal(coinSample.counts.reduce((sum, item) => sum + item, 0), 100);
assert.equal(coinSample.observed, 1);
assert.equal(coinSample.expected, 0.5);
const diceSample = simulateDoors98Probability('two-dice', 100, () => 0);
assert.equal(diceSample.labels.length, 11);
assert.equal(diceSample.expected, 1 / 6);
assert.equal(doors98WaveValue('square', 0), 1);
assert.equal(doors98WaveValue('triangle', Math.PI / 2), 1);
const scienceCsv = parseDoors98ScienceCsv('name,value\r\n"Ada, A",12\r\nLin,18');
assert.deepEqual(scienceCsv, [['name', 'value'], ['Ada, A', '12'], ['Lin', '18']]);
assert.equal(transformDoors98Data('{"x":1}', 'json', 'format'), '{\n  "x": 1\n}');
assert.equal(transformDoors98Data('{"x":1}', 'json', 'minify'), '{"x":1}');
assert.throws(() => transformDoors98Data('{"x":', 'json', 'format'));
const scienceChart = parseDoors98Chart('Month,Value\nJan,12\nFeb,18');
assert.deepEqual(scienceChart.values, [12, 18]);
assert.match(createDoors98ChartSvg(scienceChart, '<Results>', 'line'), /&lt;Results&gt;/);
assert.throws(() => parseDoors98Chart('Month,Value\nJan,not-a-number'), /finite number/);


assert.deepEqual(DOORS98_ARCADE_NEXT_BATCH_IDS, [
  'tetris', 'flappy-bell', 'match-three', 'space-invaders', 'asteroids-mini', 'doodle-hop', 'bubble-pop',
]);
for (const id of DOORS98_ARCADE_NEXT_BATCH_IDS) {
  const program = doors98ProgramsData.programs.find(item => item.id === id);
  assert.ok(program, 'The next Doors98 arcade program ' + id + ' must remain in the original inventory.');
  assert.equal(program.migrationStatus, 'native-2.1', id + ' must be registered as a native 2.1 program.');
}

const emptyTetris = Array.from({ length: 18 }, () => Array(10).fill(0));
assert.equal(collidesDoors98Tetris(emptyTetris, [[0, 0], [9, 17]]), false);
assert.equal(collidesDoors98Tetris(emptyTetris, [[-1, 0]]), true);
assert.equal(collidesDoors98Tetris(emptyTetris, [[10, 0]]), true);
assert.equal(collidesDoors98Tetris(emptyTetris, [[0, 18]]), true);
emptyTetris[0][0] = 1;
assert.equal(collidesDoors98Tetris(emptyTetris, [[0, 0]]), true);
assert.deepEqual(rotateDoors98TetrisShape([[0, 0], [1, 0], [1, 1]]), [[3, 0], [3, 1], [2, 1]]);

assert.deepEqual(DOORS98_TOOLS_BATCH_IDS, [
  'base64-lab', 'url-toolkit', 'text-analyzer', 'date-calculator', 'html-entity-tool',
  'ascii-studio', 'password-generator', 'colour-palette', 'contrast-checker', 'csv-cleaner',
]);
for (const id of DOORS98_TOOLS_BATCH_IDS) {
  const program = doors98ProgramsData.programs.find(item => item.id === id);
  assert.ok(program, 'The Doors98 workbench program ' + id + ' must remain in the original inventory.');
  assert.equal(program.migrationStatus, 'native-2.1', id + ' must be registered as native 2.1.');
}
assert.equal(encodeDoors98Base64('CURIOID'), 'Q1VSSU9JRA==');
assert.equal(decodeDoors98Base64('Q1VSSU9JRA=='), 'CURIOID');
assert.equal(encodeDoors98Base64('✓'), '4pyT');
assert.equal(decodeDoors98Base64('4pyT'), '✓');
assert.throws(() => decodeDoors98Base64('not base64'), /valid padded Base64/);
assert.match(inspectDoors98Url('https://example.com/path?q=hello%20world'), /HOSTNAME\s+example\.com/);
assert.match(inspectDoors98Url('https://example.com/path?q=hello%20world'), /q = hello world/);
assert.throws(() => inspectDoors98Url('javascript:alert(1)'), /Only HTTP and HTTPS/);
const textReport = analyzeDoors98Text('Hello world.\nHello CURIOID!');
assert.equal(textReport.words, 4);
assert.equal(textReport.lines, 2);
assert.equal(textReport.paragraphs, 1);
assert.deepEqual(textReport.repeatedWords[0], { word: 'hello', count: 2 });
assert.equal(differenceDoors98Dates('2024-02-28', '2024-03-01'), 2);
assert.equal(offsetDoors98Date('2024-02-28', 2), '2024-03-01');
assert.throws(() => differenceDoors98Dates('2024-02-30', '2024-03-01'), /real calendar date/);
assert.equal(encodeDoors98HtmlEntities('A & <B>'), 'A &amp; &lt;B&gt;');
assert.equal(decodeDoors98HtmlEntities('&copy; &#x1F680; &unknown;'), '© 🚀 &unknown;');
assert.equal(createDoors98AsciiArt('curioid', 'simple'), 'C U R I O I D');
assert.match(createDoors98AsciiArt('curioid', 'outline'), /C U R I O I D/);
const generatedPassword = generateDoors98Password({ length: 24, upper: true, lower: true, numbers: true, symbols: true });
assert.equal(generatedPassword.length, 24);
assert.match(generatedPassword, /[A-Z]/);
assert.match(generatedPassword, /[a-z]/);
assert.match(generatedPassword, /[2-9]/);
assert.ok([...generatedPassword].some(char => '!#$%&()*+,-./:;=?@[]^_{|}~'.includes(char)));
assert.throws(() => generateDoors98Password({ length: 8, upper: false, lower: false, numbers: false, symbols: false }), /at least one/);
assert.equal(createDoors98Palette('#55a99f').length, 5);
assert.ok(createDoors98Palette('#55a99f').every(value => /^#[0-9a-f]{6}$/.test(value)));
assert.equal(calculateDoors98Contrast('#000000', '#ffffff'), 21);
assert.ok(calculateDoors98Contrast('#777777', '#ffffff') < 4.5);
const csvSample = 'name,city\r\n"Alice, A",Athens\r\nBob,Paris\r\n"Alice, A",Athens\r\n,\r\n';
const csvResult = cleanDoors98Csv(csvSample);
assert.equal(csvResult.removedEmpty, 1);
assert.equal(csvResult.removedDuplicates, 1);
assert.equal(csvResult.output, 'name,city\r\n"Alice, A",Athens\r\nBob,Paris');
assert.deepEqual(parseDoors98Csv('name,note\r\nAlice,"line one\nline two"')[1], ['Alice', 'line one\nline two']);
assert.throws(() => parseDoors98Csv('name,note\r\nAlice,"unfinished'), /not closed/);


const matchBoard = Array.from({ length: 49 }, (_, index) => (index % 7 + Math.floor(index / 7) * 2) % 5);
matchBoard.splice(0, 7, 0, 1, 0, 0, 2, 3, 4);
assert.deepEqual(findDoors98MatchThreeRuns(matchBoard).filter(index => index < 7), []);
const validMatchSwap = swapDoors98MatchThreeTiles(matchBoard, 0, 1);
assert.ok(validMatchSwap);
assert.deepEqual(findDoors98MatchThreeRuns(validMatchSwap).filter(index => index < 7), [1, 2, 3]);
assert.equal(swapDoors98MatchThreeTiles(matchBoard, 6, 7), null, 'A row-ending tile cannot wrap to the next row.');
assert.equal(swapDoors98MatchThreeTiles(matchBoard, 0, 2), null, 'Non-neighbouring tiles cannot be swapped.');

const bubbleBoard = Array(81).fill(-1);
bubbleBoard[0] = 2;
bubbleBoard[1] = 2;
bubbleBoard[9] = 2;
bubbleBoard[10] = 3;
assert.deepEqual(getDoors98BubbleGroup(bubbleBoard, 0), [0, 1, 9]);
assert.deepEqual(getDoors98BubbleGroup(bubbleBoard, 10), [10]);
assert.deepEqual(getDoors98BubbleGroup(bubbleBoard, 80), []);
const collapsed = compactDoors98BubbleColumns([0, -1, 1, 2, 1, -1, -1, 2, -1], 3, 4, () => 0);
assert.deepEqual([collapsed[3], collapsed[6]], [0, 2], 'Bubbles retain their vertical order while falling to the bottom.');
assert.equal(wrapDoors98ArcadePosition(-3, 10), 7);
assert.equal(wrapDoors98ArcadePosition(23, 10), 3);
assert.equal(wrapDoors98ArcadePosition(Number.NaN, 10), 0);
assert.equal(getDoors98InvaderHitIndex([
  { x: 10, y: 20, width: 18, height: 12, alive: true },
  { x: 40, y: 20, width: 18, height: 12, alive: false },
], 18, 26), 0);
assert.equal(getDoors98InvaderHitIndex([{ x: 10, y: 20, width: 18, height: 12, alive: false }], 18, 26), -1);
assert.equal(getDoors98DoodleLandingIndex(10, 20, 15, [{ x: 5, y: 30, width: 20 }]), 0);
assert.equal(getDoors98DoodleLandingIndex(31, 40, 15, [{ x: 5, y: 30, width: 20 }]), -1);
const flappyStep = advanceDoors98FlappyBird({ y: 100, velocity: -100 }, 0.05);
assert.ok(flappyStep.y < 100 && flappyStep.velocity > -100, 'Flappy Bell applies flap velocity and gravity over a bounded time step.');
assert.deepEqual(advanceDoors98FlappyBird({ y: 100, velocity: 0 }, -1), { y: 100, velocity: 0 });


assert.equal(SANDBOX_MANIFEST.id, 'sandbox-os');
assert.equal(SANDBOX_MANIFEST.parentId, DOORS98_MANIFEST.id);
assert.deepEqual(SANDBOX_MANIFEST.presentations, ['doors98-hosted']);
assert.equal(SANDBOX_MANIFEST.storage.owner, 'sandbox-os');
assert.equal(SANDBOX_MANIFEST.storage.namespace, 'sandbox-os/workspaces');
assert.equal(DOORS98_MANIFEST.presentationRole, 'standalone');
assert.equal(SANDBOX_MANIFEST.presentationRole, 'hosted');
assert.equal(FIELD_NOTES_MANIFEST.presentationRole, 'sandbox-module');
assert.equal(FIELD_NOTES_MANIFEST.parentId, SANDBOX_MANIFEST.id);
assert.deepEqual(FIELD_NOTES_MANIFEST.presentations, ['doors98-hosted']);
assert.equal(FIELD_NOTES_MANIFEST.storage.owner, 'field-notes');
assert.equal(FIELD_NOTES_MANIFEST.storage.namespace, 'field-notes/notes');

const desktopContract = {
  appId: DOORS98_MANIFEST.storage.owner,
  namespace: DOORS98_MANIFEST.storage.namespace,
  schemaVersion: DOORS98_MANIFEST.storage.schemaVersion,
};
const sandboxContract = {
  appId: SANDBOX_MANIFEST.storage.owner,
  namespace: SANDBOX_MANIFEST.storage.namespace,
  schemaVersion: SANDBOX_MANIFEST.storage.schemaVersion,
};
validateStorageContract(desktopContract);
validateStorageContract(sandboxContract);
assert.notEqual(
  makeStorageKey(desktopContract.appId, desktopContract.namespace, 'desktop-state'),
  makeStorageKey(sandboxContract.appId, sandboxContract.namespace, 'workspace-starter'),
  'Doors98 desktop settings and Sandbox documents must have different storage owners.',
);

for (const name of ['Doors98_C_Memory', 'curioid-user-desktops-v1']) {
  const descriptor = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === name);
  assert.ok(descriptor, `The existing Doors98 source ${name} must remain explicitly catalogued.`);
  assert.equal(descriptor.access, undefined, 'Legacy database inventory remains a descriptor, not a write migration.');
  assert.equal(descriptor.portable, true);
}
for (const name of ['curioid-user-worlds-v1', 'curioid-os-studio-drafts-v1']) {
  const descriptor = CURIOID_LEGACY_DATABASES.find(item => item.databaseName === name);
  assert.ok(descriptor, `The existing Sandbox source ${name} must remain explicitly catalogued.`);
  assert.equal(descriptor.portable, true);
}

const registry = await readFile(resolve('src/lib/registry.ts'), 'utf8');
const inventory = JSON.parse(await readFile(resolve('src/data/experiences/web-experiments.json'), 'utf8'));
const workspaces = JSON.parse(await readFile(resolve('src/data/experiences/creative-workspaces.json'), 'utf8'));
const doors = inventory.find(item => item.id === 'dead-interface');
const sandbox = workspaces.find(item => item.id === 'sandbox-os');
assert.equal(doors.v2Path, 'apps/doors98/');
assert.equal(sandbox.parentId, 'dead-interface');
assert.equal(sandbox.presentation, 'hosted');


const page = await readFile(resolve('src/pages/apps/doors98/index.astro'), 'utf8');
const moduleSource = await readFile(resolve('src/experiences/sandbox-workspace.ts'), 'utf8');
const doors98ModuleSource = await readFile(resolve('src/experiences/doors98.ts'), 'utf8');
const arcadeNextBatchSource = await readFile(resolve('src/experiences/doors98-arcade-next-batch.ts'), 'utf8');

assert.deepEqual(DOORS98_WORKBENCH_NEXT_IDS, [
  'diff-studio', 'colour-workshop', 'html-workshop', 'csv-workshop',
  'regex-bench', 'type-studio', 'receipt-press',
]);
assert.deepEqual(compareDoors98Text('alpha\nremove\nshared', 'alpha\nadded\nshared'), [
  { kind: 'same', text: 'alpha' }, { kind: 'remove', text: 'remove' },
  { kind: 'add', text: 'added' }, { kind: 'same', text: 'shared' },
]);
assert.throws(() => compareDoors98Text('a\n'.repeat(501), 'b'), /500 lines/);
assert.equal(getDoors98ContrastRatio('#000000', '#ffffff'), 21);
assert.equal(createDoors98ColourPalette('#336699').length, 5);
assert.match(buildDoors98HtmlPreviewDocument('<h1>Local</h1>', 'h1 { color: red; }'), /script-src 'none'/);
assert.match(formatDoors98Receipt('Corner Shop', [{ name: 'Tea', quantity: 2, price: 1.5 }], 24, '2026-12-17'), /TOTAL  3\.72/);

const systemBatchSource = await readFile(resolve('src/experiences/doors98-system-batch.ts'), 'utf8');
const v86Source = await readFile(resolve('src/experiences/doors98-v86.ts'), 'utf8');
const virtualPcFrameSource = await readFile(resolve('..', 'doors98-v86-frame.html'), 'utf8');
const doors98BuildSource = await readFile(resolve('scripts/build-doors98.mjs'), 'utf8');
const assetStoreSource = await readFile(resolve('src/lib/storage/opfs-assets.ts'), 'utf8');
const downloadsBridgeSource = await readFile(resolve('src/lib/storage/downloads-bridge.ts'), 'utf8');
const downloadsRoomSource = await readFile(resolve('src/experiences/doors98-downloads-room.ts'), 'utf8');
const legacyMigrationSource = await readFile(resolve('src/experiences/doors98-legacy-migration.ts'), 'utf8');
const legacyReadersSource = await readFile(resolve('src/lib/storage/legacy-readers.ts'), 'utf8');
const keyRingBackupSource = await readFile(resolve('src/experiences/doors98-keyring-backup.ts'), 'utf8');

const fileUtilitiesSource = await readFile(resolve('src/experiences/doors98-file-utility-batch.ts'), 'utf8');
const scienceLabsSource = await readFile(resolve('src/experiences/doors98-science-labs-batch.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98ScienceLabsBatch/);
assert.match(doors98ModuleSource, /scienceLabsBatch\.has\(programId\)/);
assert.match(doors98ModuleSource, /await scienceLabsBatch\.open\(programId\)/);
assert.match(doors98ModuleSource, /await scienceLabsBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /scienceLabsBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /scienceLabsBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await scienceLabsBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await scienceLabsBatch\.dispose\(\)/);
assert.match(scienceLabsSource, /stepDoors98Life/);
assert.match(scienceLabsSource, /crypto\.subtle\.digest\('SHA-256'/);
assert.match(scienceLabsSource, /createDoors98ChartSvg/);
for (const id of DOORS98_SCIENCE_LABS_IDS) assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
assert.match(doors98ModuleSource, /createDoors98FileUtilityBatch/);
assert.match(doors98ModuleSource, /fileUtilityBatch\.has\(programId\)/);
assert.match(doors98ModuleSource, /await fileUtilityBatch\.open\(programId\)/);
assert.match(doors98ModuleSource, /await fileUtilityBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /fileUtilityBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /fileUtilityBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await fileUtilityBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await fileUtilityBatch\.dispose\(\)/);
for (const id of DOORS98_FILE_UTILITY_IDS) assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
assert.match(fileUtilitiesSource, /createImageBitmap/);
assert.match(fileUtilitiesSource, /canvas\.toBlob/);
assert.match(fileUtilitiesSource, /crypto\.subtle\??\.digest/);
assert.match(fileUtilitiesSource, /compareAndPut\(DOORS98_INTERNAL_CLIPBOARD_ID/);
assert.match(fileUtilitiesSource, /original record was left untouched/);
assert.match(fileUtilitiesSource, /512 \* 1024 \* 1024/);
assert.match(fileUtilitiesSource, /150_000/);
assert.doesNotMatch(fileUtilitiesSource, /\blocalStorage\b|\bfetch\s*\(|XMLHttpRequest|\beval\s*\(/);
assert.match(page, /data-imgmeta-file/);
assert.match(page, /data-clipbridge-text/);
assert.match(page, /NOT THE COMPUTER'S OPERATING-SYSTEM CLIPBOARD/);
assert.match(page, /@media\(max-width:620px\)/);
assert.match(registry, /parent\.v2Path/);
assert.match(registry, /workspace=\$\{encodeURIComponent\(experience\.id\)\}/);


assert.equal(DOORS98_V86_API_TARGET, '0.5.476');
assert.equal(DOORS98_V86_LIMITS.state, 512 * 1024 * 1024);
const v86TestSelection = {
  engine: new File([new Uint8Array([0x56, 0x38, 0x36])], 'libv86.js', { type: 'text/javascript' }),
  wasm: new File([new Uint8Array([0, 97, 115, 109])], 'v86.wasm', { type: 'application/wasm' }),
  bios: new File([new Uint8Array([1, 2, 3, 4])], 'seabios.bin'),
  vgaBios: new File([new Uint8Array([5, 6, 7, 8])], 'vgabios.bin'),
  boot: new File([new Uint8Array([9, 10, 11, 12])], 'guest.iso'),
  secondary: null,
  extra: null,
};
const v86TestSettings = { bootType: 'cdrom', extraType: 'none', memoryMiB: 64 };
const v86Policy = validateDoors98V86Selection(v86TestSelection, v86TestSettings);
assert.equal(v86Policy.network, 'disabled');
assert.equal(v86Policy.totalBytes, 19);

// Exercise every supported boot-media family and optional secondary/extra
// device combination with synthetic local files. These are policy tests,
// not a claim that a real guest OS was booted.
const v86FixtureFile = (name, type = 'application/octet-stream') =>
  new File([new Uint8Array([0x56, 0x38, 0x36, 0x01])], name, { type });
const v86DeviceCases = [
  { bootType: 'cdrom', extraType: 'none', secondary: false },
  { bootType: 'cdrom', extraType: 'floppy', secondary: true },
  { bootType: 'floppy', extraType: 'cdrom', secondary: true },
  { bootType: 'disk', extraType: 'cdrom', secondary: false },
  { bootType: 'disk', extraType: 'floppy', secondary: true },
];
for (const [index, testCase] of v86DeviceCases.entries()) {
  const selection = {
    ...v86TestSelection,
    boot: v86FixtureFile('boot-' + index + (testCase.bootType === 'cdrom' ? '.iso' : testCase.bootType === 'floppy' ? '.ima' : '.img')),
    secondary: testCase.secondary ? v86FixtureFile('secondary-' + index + '.img') : null,
    extra: testCase.extraType === 'none' ? null : v86FixtureFile('extra-' + index + (testCase.extraType === 'floppy' ? '.ima' : '.iso')),
  };
  const settings = { bootType: testCase.bootType, extraType: testCase.extraType, memoryMiB: 64 };
  const policy = validateDoors98V86Selection(selection, settings);
  assert.equal(policy.bootType, testCase.bootType);
  assert.equal(policy.extraType, testCase.extraType);
  assert.equal(policy.network, 'disabled');
  const fingerprint = await fingerprintDoors98V86Machine(selection, settings, webcrypto.subtle);
  assert.equal(fingerprint.bootType, testCase.bootType);
  assert.equal(fingerprint.extraType, testCase.extraType);
  assert.equal(Boolean(fingerprint.assets.secondary), testCase.secondary);
  assert.equal(Boolean(fingerprint.assets.extra), testCase.extraType !== 'none');
}
assert.throws(() => validateDoors98V86Selection({
  ...v86TestSelection, extra: v86FixtureFile('duplicate.iso'),
}, { bootType: 'cdrom', extraType: 'cdrom', memoryMiB: 64 }), /distinct optional extra/i);
assert.throws(() => validateDoors98V86Selection({
  ...v86TestSelection, extra: v86FixtureFile('unexpected.ima'),
}, { bootType: 'cdrom', extraType: 'none', memoryMiB: 64 }), /extra installer media/i);
assert.throws(() => validateDoors98V86Selection({
  ...v86TestSelection, extra: null,
}, { bootType: 'cdrom', extraType: 'floppy', memoryMiB: 64 }), /extra installer media/i);
assert.throws(() => validateDoors98V86Selection({
  ...v86TestSelection, boot: new File([], 'empty.iso'),
}, { bootType: 'cdrom', extraType: 'none', memoryMiB: 64 }), /readable local file/i);
const oversizedFloppy = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'oversized.ima');
assert.throws(() => validateDoors98V86Selection({
  ...v86TestSelection, boot: oversizedFloppy,
}, { bootType: 'floppy', extraType: 'none', memoryMiB: 64 }), /8 MiB safety limit/i);

const v86Machine = await fingerprintDoors98V86Machine(v86TestSelection, v86TestSettings, webcrypto.subtle);
const v86State = new Uint8Array([0x56, 0x38, 0x36]).buffer;
const v86Snapshot = await createDoors98V86Snapshot(v86State, v86Machine, webcrypto.subtle);
const v86SnapshotBytes = await v86Snapshot.arrayBuffer();
const restoredV86State = await readDoors98V86Snapshot(v86SnapshotBytes, v86Machine, webcrypto.subtle);
assert.deepEqual([...new Uint8Array(restoredV86State)], [0x56, 0x38, 0x36]);
const corruptV86Snapshot = v86SnapshotBytes.slice(0);
new Uint8Array(corruptV86Snapshot)[corruptV86Snapshot.byteLength - 1] ^= 0xff;
await assert.rejects(() => readDoors98V86Snapshot(corruptV86Snapshot, v86Machine, webcrypto.subtle), /state hash does not match/i);
const differentV86Machine = await fingerprintDoors98V86Machine(
  v86TestSelection, { ...v86TestSettings, memoryMiB: 128 }, webcrypto.subtle,
);
await assert.rejects(() => readDoors98V86Snapshot(v86SnapshotBytes, differentV86Machine, webcrypto.subtle), /different engine/i);
assert.equal(createDoors98V86BlankDisk(32).size, 32 * 1024 * 1024);
assert.throws(() => createDoors98V86BlankDisk(48), /blank disk size/i);
assert.match(arcadeNextBatchSource, /dataset\.doors98ScoreImport/);
assert.match(arcadeNextBatchSource, /dataset\.doors98ScoreFresh/);
assert.match(arcadeNextBatchSource, /legacy-snapshot-v1/);
assert.match(arcadeNextBatchSource, /legacy-choice-v1/);
assert.match(arcadeNextBatchSource, /previousIsValid/);
assert.match(arcadeNextBatchSource, /\.createdAt/);
assert.match(arcadeNextBatchSource, /\.updatedAt/);
assert.match(arcadeNextBatchSource, /destinationBefore/);
assert.match(arcadeNextBatchSource, /PREVIOUS BEST IMPORTED AND VERIFIED/);
assert.doesNotMatch(arcadeNextBatchSource, /if \(!record && legacyBest > 0\)/,
  'A previous arcade score must never be copied without the owner choosing Import.');
assert.match(doors98ModuleSource, /new OpfsBinaryAssetStore\(\)/);
assert.match(doors98ModuleSource, /KEY_RING_RECORD_ID = 'key-ring'/);
assert.match(doors98ModuleSource, /MAX_CDRIVE_BYTES = 512 \* 1024 \* 1024/);
assert.match(doors98ModuleSource, /MAX_CDRIVE_ITEMS = 2000/);
assert.match(doors98ModuleSource, /MAX_KEY_BYTES = 250 \* 1024 \* 1024/);
assert.match(doors98ModuleSource, /MAX_TEXT_KEY_BYTES = 32 \* 1024 \* 1024/);
assert.match(doors98ModuleSource, /MAX_IMPORT_BATCH = 50/);
assert.match(doors98ModuleSource, /getDownloadsBridge/);
assert.match(doors98ModuleSource, /createDoors98DownloadsRoom/);
assert.match(doors98ModuleSource, /send-downloads/);
assert.match(downloadsBridgeSource, /curioid-downloads-connection-v1/);
assert.match(downloadsBridgeSource, /showDirectoryPicker/);
assert.match(downloadsBridgeSource, /navigator\.locks/);
assert.match(downloadsBridgeSource, /queryPermission/);
assert.match(downloadsBridgeSource, /requestPermission/);
assert.match(downloadsBridgeSource, /MAX_FILE_BYTES = 512 \* 1024 \* 1024/);
assert.match(downloadsBridgeSource, /removeEntry\(safeName/);
assert.match(downloadsRoomSource, /data-downloads-dropzone/);
assert.match(downloadsRoomSource, /data-downloads-item/);
assert.match(downloadsRoomSource, /COPY TO KEY RING/);
assert.match(downloadsRoomSource, /DELETE FROM PC DOWNLOADS/);
assert.match(doors98ModuleSource, /createDoors98LegacyMigration/);
assert.match(doors98ModuleSource, /LegacyKeyImportMetadata/);
assert.match(legacyMigrationSource, /Doors98_C_Memory/);
assert.match(legacyMigrationSource, /restoreJournal/);
assert.match(legacyMigrationSource, /listLegacyDatabasePrimaryKeys/);
assert.match(legacyMigrationSource, /readLegacyDatabaseRecords/);
assert.match(legacyMigrationSource, /userCreated/);
assert.match(legacyMigrationSource, /digestSourceKey/);
assert.match(legacyMigrationSource, /LEGACY_FINGERPRINT_CHUNK_BYTES = 4 \* 1024 \* 1024/);
assert.match(legacyMigrationSource, /fingerprintLegacyBlob/);
assert.match(legacyMigrationSource, /sourceFingerprint/);
assert.match(legacyMigrationSource, /changed since the read-only preflight/);
assert.match(legacyMigrationSource, /window\.confirm/);
assert.match(legacyMigrationSource, /SOURCE RECORDS WERE NOT CHANGED/);
assert.doesNotMatch(legacyMigrationSource, /transaction\([^)]*['"]readwrite|\.objectStore\([^)]*\)\.put\(|\.objectStore\([^)]*\)\.delete\(/,
  'Legacy C: migration must never write to the legacy source database.');
assert.match(legacyReadersSource, /listLegacyDatabasePrimaryKeys/);
assert.match(legacyReadersSource, /MAX_LEGACY_PRIMARY_KEYS = 2000/);
assert.match(doors98ModuleSource, /createDoors98KeyRingBackup/);
assert.match(keyRingBackupSource, /createBackup/);
assert.match(keyRingBackupSource, /parseAndValidateBackup/);
assert.match(keyRingBackupSource, /MAX_BACKUP_BYTES = 128 \* 1024 \* 1024/);
assert.match(keyRingBackupSource, /MAX_TOTAL_BYTES = 512 \* 1024 \* 1024/);
assert.match(keyRingBackupSource, /SHA-256 VERIFIED BINARY ASSETS/);
assert.match(keyRingBackupSource, /Existing Keys are never overwritten/);
assert.match(keyRingBackupSource, /Conflicting IDs stop the restore/);
assert.match(keyRingBackupSource, /context\.assetStore\.withExclusive/);
assert.match(keyRingBackupSource, /context\.commit\(nextState,\s*true\)/);
assert.match(page, /data-key-backup-export/);
assert.match(page, /data-key-backup-import/);
assert.match(page, /data-key-backup-status/);
assert.match(page, /data-doors98-downloads-panel/);
assert.match(page, /data-downloads-connect/);
assert.match(page, /data-downloads-list/);
assert.match(page, /data-downloads-preview/);
assert.match(doors98ModuleSource, /data-doors98-key-action/);
assert.match(page, /data-doors98-keyring-panel/);
assert.match(page, /data-doors98-key-import/);
assert.match(page, /C: SYSTEM MEMORY/);
assert.match(assetStoreSource, /sha256\(blob\)/);
assert.match(assetStoreSource, /Project asset .* failed its SHA-256 integrity check/);
assert.match(assetStoreSource, /withExclusive/);
assert.match(assetStoreSource, /collectUnreferenced/);
assert.match(assetStoreSource, /navigator.*locks|lockManager/);
assert.match(assetStoreSource, /lockHeld/);
assert.match(doors98ModuleSource, /collectAssetReferences/);
assert.match(doors98ModuleSource, /desktopStorage\.list\(\)/);
assert.match(doors98ModuleSource, /collectUnusedAssets/);
assert.match(doors98ModuleSource, /lease\.collectUnreferenced/);
assert.match(doors98ModuleSource, /CLEANUP DISABLED/);
assert.match(page, /data-key-assets-collect/);
assert.match(page, /data-key-assets-collect-status/);
assert.doesNotMatch(doors98ModuleSource, /\beval\s*\(/, 'Native calculator must not evaluate user input as code.');
assert.doesNotMatch(doors98ModuleSource, /localStorage\\.(?:getItem|setItem|removeItem)/,
  'The Doors98 2.1 file store must not read or write legacy localStorage.');
assert.match(doors98ModuleSource, /parsePersonalRoomsState/);
assert.match(doors98ModuleSource, /compareAndPut\(/);
assert.match(doors98ModuleSource, /PERSONAL_ROOMS_RECORD_ID/);
assert.match(page, /data-doors98-room-view/);
assert.match(page, /data-doors98-personal-room-form/);
assert.doesNotMatch(doors98ModuleSource, /localStorage\.(?:getItem|setItem|removeItem)/,
  'The 2.1 Personal Room directory must not touch the legacy localStorage source.');
const moduleRegistry=JSON.parse(await readFile(resolve('src/data/sandbox-modules.json'),'utf8'));
const moduleCandidates=JSON.parse(await readFile(resolve('src/data/sandbox-module-candidates.json'),'utf8'));
assert.equal(moduleRegistry.modules.length,1);
assert.equal(moduleRegistry.modules[0].id,'field-notes');
assert.equal(moduleRegistry.modules[0].ownerAppId,FIELD_NOTES_MANIFEST.storage.owner);
assert.equal(moduleRegistry.modules[0].ownerNamespace,FIELD_NOTES_MANIFEST.storage.namespace);
assert.ok(moduleCandidates.candidates.every(item=>item.status==='source-audit-pending'));

assert.match(page, /data-sandbox-preview[\s\S]*?sandbox=""/);
assert.match(moduleSource, /script-src 'none'/);
assert.match(moduleSource, /connect-src 'none'/);
assert.match(moduleSource, /frame-src 'none'/);
assert.match(moduleSource, /storage\.put\(activeId, payload\)/);
assert.match(moduleSource, /storage\.compareAndPut\(/);
assert.match(moduleSource, /await import\('\.\/field-notes\.ts'\)/);
assert.doesNotMatch(moduleSource, /storage\.delete\(/, 'Removing a Sandbox module must not delete its source owner data.');
assert.doesNotMatch(moduleSource, /readLegacyDatabase\(|readLegacyLocalStorageKeys\(/,
  'The pilot must not read or upgrade legacy storage automatically.');

const programIds = doors98ProgramsData.programs.map(item => item.id);
assert.equal(doors98ProgramsData.version, 1);
assert.equal(doors98ProgramsData.programs.length, 186, 'The original Doors98 program directory must be fully inventoried.');

assert.deepEqual(DOORS98_SYSTEM_BATCH_IDS, [
  'settings', 'task-manager', 'program-manager', 'network-console', 'terminal', 'help',
  'defrag', 'archive-cabinet', 'registry-editor', 'print-queue', 'device-manager',
  'system-restore', 'passphrase-lab', 'cipher-room', 'password-studio',
  'system-dashboard', 'startup-manager',
]);
assert.equal(doors98ProgramsData.programs.filter(item => DOORS98_SYSTEM_BATCH_IDS.includes(item.id)).every(item => item.migrationStatus === 'native-2.1'), true);
assert.equal(transformDoors98Cipher('Abc xyz!', 3), 'Def abc!');
assert.equal(transformDoors98Cipher('Def abc!', 3, 'decode'), 'Abc xyz!');
assert.equal(generateDoors98Passphrase(6).split('-').length, 6);
const systemPassword = generateSystemPassword(32, { upper: true, lower: true, digits: true, symbols: true });
assert.equal(systemPassword.length, 32);
assert.match(systemPassword, /[A-Z]/);
assert.match(systemPassword, /[a-z]/);
assert.match(systemPassword, /[0-9]/);
assert.match(systemPassword, /[^A-Za-z0-9]/);
const safeSystemSnapshot = validateDoors98SystemSnapshot({
  format: 'curioid-doors98-system-restore', version: 1, ownerAppId: 'dead-interface',
  namespace: 'dead-interface/desktop', createdAt: new Date().toISOString(),
  records: [{ id: 'notes', schemaVersion: 1, payload: { text: 'recovered' } }],
}, 'dead-interface', 'dead-interface/desktop', 1);
assert.equal(safeSystemSnapshot.records[0].id, 'notes');
assert.throws(() => validateDoors98SystemSnapshot({
  format: 'curioid-doors98-system-restore', version: 1, ownerAppId: 'other-owner',
  namespace: 'other-owner/desktop', createdAt: new Date().toISOString(), records: [],
}, 'dead-interface', 'dead-interface/desktop', 1), /does not match/);
assert.match(systemBatchSource, /crypto\.getRandomValues/);
assert.match(systemBatchSource, /compareAndPut/);
assert.match(systemBatchSource, /const mutate = async/);
assert.match(systemBatchSource, /data-sys-record/);
assert.match(systemBatchSource, /data-sys-launch/);
assert.doesNotMatch(systemBatchSource, /storage\.delete\(/, 'System tools must not delete owner records.');
assert.match(systemBatchSource, /Key Ring binary/);
assert.doesNotMatch(systemBatchSource, /\beval\s*\(/);
assert.match(doors98ModuleSource, /nativeProgramViews\.length !== 77 \+ DOORS98_SYSTEM_BATCH_IDS\.length \+ DOORS98_WORKBENCH_NEXT_IDS\.length \+ DOORS98_ROOMS_BATCH_IDS\.length \+ DOORS98_PRODUCTIVITY_IDS\.length \+ DOORS98_ODDITIES_IDS\.length \+ DOORS98_MEDIA_IDS\.length/);
assert.match(doors98ModuleSource, /const workbenchNextBatch = createDoors98WorkbenchNextBatch\(root\)/);
assert.match(doors98ModuleSource, /await workbenchNextBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /workbenchNextBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /workbenchNextBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await workbenchNextBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await workbenchNextBatch\.dispose\(\)/);
assert.match(doors98ModuleSource, /systemBatch\.has/);
assert.match(doors98ModuleSource, /workbenchNextBatch\.has/);
assert.match(doors98ModuleSource, /const roomsBatch = createDoors98RoomsBatch\(root, doors98ProgramsData\.programs\)/);
assert.match(doors98ModuleSource, /await roomsBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /roomsBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /roomsBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await roomsBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await roomsBatch\.dispose\(\)/);
assert.match(doors98ModuleSource, /const productivityBatch = createDoors98ProductivityBatch\(root, desktopStorage\)/);
assert.match(doors98ModuleSource, /await productivityBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /productivityBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /productivityBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await productivityBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await productivityBatch\.dispose\(\)/);
assert.match(doors98ModuleSource, /const odditiesBatch = createDoors98OdditiesBatch\(root, doors98ProgramsData\.programs, desktopStorage\)/);
assert.match(doors98ModuleSource, /await odditiesBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /odditiesBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /odditiesBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await odditiesBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await odditiesBatch\.dispose\(\)/);
assert.match(doors98ModuleSource, /const mediaBatch = createDoors98MediaBatch\(root, desktopStorage\)/);
assert.match(doors98ModuleSource, /await mediaBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /mediaBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /mediaBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await mediaBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await mediaBatch\.dispose\(\)/);
assert.match(doors98ModuleSource, /finalBatch\.has\(programId\)/);
assert.match(doors98ModuleSource, /await finalBatch\.open\(programId\)/);
assert.match(doors98ModuleSource, /await finalBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await finalBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await finalBatch\.dispose\(\)/);

assert.equal(new Set(programIds).size, programIds.length, 'Program IDs must remain unique.');
assert.equal(doors98ProgramsData.groups.length, 15);
assert.equal(doors98ProgramsData.rooms.length, 10);
const groupIds = new Set(doors98ProgramsData.groups.map(item => item.id));
const roomIds = new Set(doors98ProgramsData.rooms.map(item => item.id));
for (const program of doors98ProgramsData.programs) {
  assert.ok(groupIds.has(program.group), `Unknown Doors98 program group for ${program.id}.`);
  assert.ok(roomIds.has(program.room), `Unknown Doors98 room assignment for ${program.id}.`);
  const nativeProgramIds = new Set(['calculator', 'clock', 'world-clock', 'calendar', 'timer-desk', 'notes', 'address', 'universal-file-desk', 'unit-converter', 'text-toolkit', 'json-workbench', 'virtual-pc', 'downloads-room', 'file-manager', 'trash', 'computer', 'backup-center', 'disk-manager', 'system-monitor', 'paint', 'sticky-notes', 'image-viewer', 'audio-player', 'document-editor', 'mail', 'task-board', 'snake', 'tile-2048', 'memory-match', 'lights-out', 'tic-tac-toe', 'room-code', 'simon-sequence', 'reaction-test', 'whack-a-mole', 'connect-four', 'word-guess', 'math-rush', 'window-pairs', 'room-sweep', 'pong', 'breakout', 'minefield', 'sliding-puzzle', 'maze-runner', 'pyramid-solitaire', 'tetris', 'flappy-bell', 'match-three', 'space-invaders', 'asteroids-mini', 'doodle-hop', 'bubble-pop', 'base64-lab', 'url-toolkit', 'text-analyzer', 'date-calculator', 'html-entity-tool', 'ascii-studio', 'password-generator', 'colour-palette', 'contrast-checker', 'csv-cleaner', 'image-metadata', 'file-splitter', 'csv-analyzer', 'image-compressor', 'file-converter', 'scientific-calculator', 'colour-vision-lab', 'backup-verifier', 'clipboard-bridge', 'keyboard-map', 'pendulum-lab', 'orbit-desk', 'spectral-lab', 'molecule-desk', 'cellular-desk', 'probability-desk', 'signal-scope', 'weather-station', 'afterimage-lab', 'data-forge', 'checksum-lab', 'chart-room', ...DOORS98_SYSTEM_BATCH_IDS, ...DOORS98_WORKBENCH_NEXT_IDS, ...DOORS98_ROOMS_BATCH_IDS, ...DOORS98_PRODUCTIVITY_IDS, ...DOORS98_ODDITIES_IDS, ...DOORS98_MEDIA_IDS, ...DOORS98_FINAL_BATCH_IDS]);
  if (nativeProgramIds.has(program.id)) {
    assert.equal(program.migrationStatus, 'native-2.1', `${program.id} must have an implemented native 2.1 launch path.`);
  } else {
    assert.equal(program.migrationStatus, 'legacy-only', 'Unported programs must not pretend to have a 2.1 launch target.');
  }
}
assert.equal(doors98ProgramsData.programs.filter(item => item.migrationStatus === 'native-2.1').length, 186);
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'document-editor')?.migrationStatus, 'native-2.1');
assert.match(doors98ModuleSource, /openNativeTextDocument/);
assert.match(doors98ModuleSource, /saveNativeTextDocumentCopy/);
assert.match(doors98ModuleSource, /MAX_TEXT_WORKSHOP_BYTES = 1024 \* 1024/);
assert.match(doors98ModuleSource, /source Key will not be overwritten/);
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'mail')?.migrationStatus, 'native-2.1');
assert.match(doors98ModuleSource, /DOORS98_INBOX_MESSAGES/);
assert.match(doors98ModuleSource, /renderNativeInbox/);
assert.match(doors98ModuleSource, /NO MAIL ACCOUNT CONNECTED/);
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'task-board')?.migrationStatus, 'native-2.1');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'snake')?.migrationStatus, 'native-2.1');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'tile-2048')?.migrationStatus, 'native-2.1');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'memory-match')?.migrationStatus, 'native-2.1');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'lights-out')?.migrationStatus, 'native-2.1');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'tic-tac-toe')?.migrationStatus, 'native-2.1');
for (const id of DOORS98_ARCADE_BATCH_IDS) assert.equal(doors98ProgramsData.programs.find(item => item.id === id)?.migrationStatus, 'native-2.1');
assert.equal(DOORS98_ARCADE_BATCH_IDS.length, 8);
assert.equal(DOORS98_ARCADE_CLASSICS_BATCH_IDS.length, 7);
const mineBoard = generateDoors98MineBoard(8, 10, 0, () => 0);
assert.equal(mineBoard.mines.length, 10);
assert.equal(new Set(mineBoard.mines).size, 10);
assert.ok(!mineBoard.mines.includes(0));
assert.equal(getDoors98MineNeighbors(0, 8).length, 3);
assert.ok(revealDoors98MineArea(mineBoard, 0).includes(0));
const sliding = createDoors98SlidingPuzzle(() => 0, 100);
assert.equal(sliding.length, 16);
assert.equal(new Set(sliding).size, 16);
assert.ok(!isDoors98SlidingPuzzleSolved(sliding));
const emptySlide = sliding.indexOf(0);
const adjacentSlide = getDoors98SlidingNeighbors(emptySlide)[0];
assert.ok(adjacentSlide !== undefined);
assert.ok(moveDoors98SlidingPuzzle(sliding, adjacentSlide));
assert.equal(isDoors98SlidingPuzzleSolved([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0]), true);
const maze = generateDoors98Maze(() => 0.37);
assert.equal(maze.length, 11);
assert.ok(hasDoors98MazePath(maze));
const pyramidDeck = createDoors98PyramidDeck(() => 0.25);
assert.equal(pyramidDeck.length, 52);
assert.equal(new Set(pyramidDeck.map(card => card.rank + card.suit)).size, 52);
assert.deepEqual(getDoors98PyramidFreeIndices(Array(28).fill(false)), [21,22,23,24,25,26,27]);
assert.ok(canDoors98PyramidPair(1, 12));
assert.ok(!canDoors98PyramidPair(7, 7));
assert.notEqual(DOORS98_MEMORY_MATCH_RECORD_ID, DOORS98_WINDOW_PAIRS_RECORD_ID, 'Window Pairs must keep its own best result.');
assert.equal(generateDoors98RoomCode(() => 0.1), '102', 'A constant random source must not trap Room Code in a generation loop.');
const codeSamples = [0.1, 0.2, 0.3]; let codeSampleIndex = 0;
assert.equal(generateDoors98RoomCode(() => codeSamples[codeSampleIndex++] ?? 0), '123');
assert.deepEqual(scoreDoors98RoomCode('123', '132'), { exact: 1, near: 2 });
assert.equal(scoreDoors98RoomCode('123', '112'), null);
assert.deepEqual(scoreDoors98WordGuess('allee', 'apple'), ['exact', 'present', 'absent', 'absent', 'exact']);
let connectBoard = createDoors98ConnectFourBoard();
for (const column of [0, 1, 2, 3]) connectBoard = dropDoors98ConnectFourDisc(connectBoard, column, 1) ?? connectBoard;
assert.equal(getDoors98ConnectFourWinner(connectBoard), 1);
assert.equal(dropDoors98ConnectFourDisc(createDoors98ConnectFourBoard(), 7, 1), null);
let connectDeskWin = createDoors98ConnectFourBoard();
for (const column of [0, 1, 2]) connectDeskWin = dropDoors98ConnectFourDisc(connectDeskWin, column, 2) ?? connectDeskWin;
assert.equal(chooseDoors98ConnectFourColumn(connectDeskWin), 3, 'The desk should take an immediate Connect Four win.');
let connectBlock = createDoors98ConnectFourBoard();
for (const column of [0, 1, 2]) connectBlock = dropDoors98ConnectFourDisc(connectBlock, column, 1) ?? connectBlock;
assert.equal(chooseDoors98ConnectFourColumn(connectBlock), 3, 'The desk should block an immediate Connect Four win.');
let mathSeed = 17; const mathRandom = () => { mathSeed = (mathSeed * 48271) % 2147483647; return mathSeed / 2147483647; };
const mathQuestion = createDoors98MathQuestion(mathRandom);
assert.equal(mathQuestion.options.length, 4);
assert.ok(mathQuestion.options.includes(mathQuestion.answer));
assert.equal(new Set(mathQuestion.options).size, 4);
assert.equal(DOORS98_LIGHTS_OUT_SIZE, 5);
const blankLights = Array(25).fill(false);
assert.deepEqual(toggleDoors98LightsOutCell(blankLights, 12).flatMap((on, index) => on ? [index] : []), [7, 11, 12, 13, 17]);
assert.deepEqual(toggleDoors98LightsOutCell(blankLights, 0).flatMap((on, index) => on ? [index] : []), [0, 1, 5]);
const lightsPuzzle = createDoors98LightsOutPuzzle(() => 0.2, 14);
assert.equal(lightsPuzzle.length, 25);
assert.ok(countDoors98LightsOutOn(lightsPuzzle) > 0);
const emptyTicBoard = Array(9).fill(null);
assert.equal(chooseDoors98TicTacToeComputerMove(emptyTicBoard), 4, 'The desk should prefer the centre on an empty board.');
assert.equal(getDoors98TicTacToeWinner(['X', 'X', 'X', 'O', 'O', null, null, null, null]), 'X');
assert.equal(getDoors98TicTacToeWinner(['O', 'O', 'O', 'X', 'X', null, null, null, null]), 'O');
assert.equal(isDoors98TicTacToeDraw(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), true);
assert.equal(chooseDoors98TicTacToeComputerMove(['O', 'O', null, 'X', null, null, 'X', null, null]), 2, 'The desk must take a winning move.');
assert.equal(chooseDoors98TicTacToeComputerMove(['X', 'X', null, 'O', null, null, null, 'O', null]), 2, 'The desk must block an immediate player win.');
assert.equal(DOORS98_MEMORY_MATCH_FACES.length, 8);
const memoryDeck = shuffleDoors98MemoryMatchDeck(() => 0.25);
assert.equal(memoryDeck.length, 16);
assert.deepEqual([...new Set(memoryDeck)].sort(), [...DOORS98_MEMORY_MATCH_FACES].sort());
assert.ok(DOORS98_MEMORY_MATCH_FACES.every(face => memoryDeck.filter(value => value === face).length === 2));
assert.equal(parseDoors98MemoryMatchBest({ format: DOORS98_MEMORY_MATCH_RECORD_FORMAT, version: 1, bestMoves: 12 }), 12);
assert.equal(parseDoors98MemoryMatchBest({ format: DOORS98_MEMORY_MATCH_RECORD_FORMAT, version: 1, bestMoves: 0 }), null);
assert.equal(DOORS98_NUMBER_MERGE_SIZE, 4);
assert.equal(parseDoors98NumberMergeBest({ format: DOORS98_NUMBER_MERGE_RECORD_FORMAT, version: 1, best: 128 }), 128);
assert.equal(parseDoors98NumberMergeBest({ format: DOORS98_NUMBER_MERGE_RECORD_FORMAT, version: 1, best: -2 }), null);
const mergeBlank = createDoors98NumberMergeBoard();
assert.equal(mergeBlank.length, 16);
const mergeSpawned = spawnDoors98NumberMergeTile(mergeBlank, () => 0);
assert.equal(mergeSpawned.filter(value => value > 0).length, 1);
assert.ok(mergeSpawned.some(value => value === 2 || value === 4));
const mergeFour = [2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const mergeFourResult = moveDoors98NumberMergeBoard(mergeFour, 'left');
assert.deepEqual(mergeFourResult.board.slice(0, 4), [4, 4, 0, 0], "A tile can merge only once per move.");
assert.equal(mergeFourResult.gained, 8);
const mergeChain = [2, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
assert.deepEqual(moveDoors98NumberMergeBoard(mergeChain, 'left').board.slice(0, 4), [4, 4, 0, 0]);
const mergeNoop = moveDoors98NumberMergeBoard(mergeBlank, 'left');
assert.equal(mergeNoop.changed, false, 'An unchanged move must not spawn a tile.');
assert.equal(mergeNoop.gained, 0);
assert.equal(hasDoors98NumberMergeMoves([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536]), false);
assert.equal(hasDoors98NumberMergeMoves([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 32768]), true);
assert.equal(DOORS98_SNAKE_SIZE, 16);
assert.equal(parseDoors98SnakeBest({ format: DOORS98_SNAKE_RECORD_FORMAT, version: 1, best: 70 }), 70);
assert.equal(parseDoors98SnakeBest({ format: DOORS98_SNAKE_RECORD_FORMAT, version: 1, best: -1 }), null);
const snakeInitial = createDoors98SnakeState(10);
assert.deepEqual(snakeInitial.body, [135, 134, 133]);
const snakeRunning = { ...snakeInitial, status: 'running' };
assert.equal(advanceDoors98Snake(snakeRunning, 'up', 10).body[0], 119);
assert.equal(advanceDoors98Snake(snakeRunning, 'left', 10).body[0], 136, 'A direct reversal must be blocked.');
const snakeTailMove = advanceDoors98Snake({ ...snakeRunning, body: [119, 120, 136, 135] }, 'down', 10);
assert.equal(snakeTailMove.body[0], 135, 'Moving into the tail cell is safe when the tail moves away.');
const snakeTailCollision = advanceDoors98Snake({ ...snakeRunning, body: [119, 120, 136, 135], food: 135 }, 'down', 10);
assert.equal(snakeTailCollision.status, 'collision', 'Moving into the tail while eating must collide.');
const snakeFood = chooseDoors98SnakeFood([0, 1, 2], () => 0);
assert.ok(snakeFood !== null && ![0, 1, 2].includes(snakeFood));
assert.match(doors98ModuleSource, /parseNativeTaskBoard/);
const snakeSource = await readFile(resolve('src/experiences/doors98-snake.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98SnakeGame/);
const classicsSource = await readFile(resolve('src/experiences/doors98-arcade-classics.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98LightsOutGame/);
assert.match(doors98ModuleSource, /createDoors98TicTacToeGame/);
assert.match(classicsSource, /removeEventListener\('click', onGridClick\)/);
assert.match(classicsSource, /window.setTimeout/);
assert.match(page, /data-native-program-view="lights-out"/);
assert.match(page, /data-native-program-view="tic-tac-toe"/);
const arcadeBatchSource = await readFile(resolve('src/experiences/doors98-arcade-batch.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98ArcadeBatch/);
assert.match(doors98ModuleSource, /arcadeBatch.has\(programId\)/);
assert.match(arcadeBatchSource, /compareAndPut\(recordId/);
assert.match(arcadeBatchSource, /window.clearInterval/);
assert.match(arcadeBatchSource, /window.clearTimeout/);
for (const id of DOORS98_ARCADE_BATCH_IDS) assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
const arcadeClassicsSource = await readFile(resolve('src/experiences/doors98-arcade-classics-batch.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98ArcadeClassicsBatch/);
assert.ok(doors98ModuleSource.includes('arcadeClassicsBatch.has(programId)'));
assert.match(arcadeClassicsSource, /window.requestAnimationFrame/);
assert.match(arcadeClassicsSource, /window.cancelAnimationFrame/);
assert.ok(arcadeClassicsSource.includes("removeEventListener('keydown', onKeyDown)"));
assert.match(arcadeClassicsSource, /native-sliding-puzzle-best/);
assert.match(arcadeClassicsSource, /native-maze-runner-best/);
for (const id of DOORS98_ARCADE_CLASSICS_BATCH_IDS) assert.match(page, new RegExp('data-native-program-view="' + id + '"'));

const toolsBatchSource = await readFile(resolve('src/experiences/doors98-tools-batch.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98ToolsBatch/);
assert.match(doors98ModuleSource, /toolsBatch\.has\(programId\)/);
assert.match(doors98ModuleSource, /await toolsBatch\.open\(programId\)/);
assert.match(doors98ModuleSource, /await toolsBatch\.close\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /toolsBatch\.pause\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /toolsBatch\.resume\(activeNativeProgram\)/);
assert.match(doors98ModuleSource, /await toolsBatch\.save\(\)/);
assert.match(doors98ModuleSource, /await toolsBatch\.dispose\(\)/);
for (const id of DOORS98_TOOLS_BATCH_IDS) assert.match(page, new RegExp('data-native-program-view="' + id + '"'));

for (const id of DOORS98_WORKBENCH_NEXT_IDS) {
  assert.equal(doors98ProgramsData.programs.find(item => item.id === id)?.migrationStatus, 'native-2.1');
  assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
}
const workbenchSource = await readFile(resolve('src/experiences/doors98-workbench-next-batch.ts'), 'utf8');
assert.ok(workbenchSource.includes('new Worker(workerUrl)'));
assert.match(workbenchSource, /script-src 'none'/);
assert.match(workbenchSource, /500 lines per side/);
const roomsSource = await readFile(resolve('src/experiences/doors98-rooms-batch.ts'), 'utf8');
assert.deepEqual(DOORS98_ROOMS_BATCH_IDS, ['observatory', 'screensaver', 'modem', 'room', 'tape', 'room-atlas', 'room-index']);
for (const id of DOORS98_ROOMS_BATCH_IDS) {
  assert.equal(doors98ProgramsData.programs.find(item => item.id === id)?.migrationStatus, 'native-2.1');
  assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
}
assert.match(roomsSource, /prefers-reduced-motion/);
assert.ok(roomsSource.includes('audio/'));
assert.match(roomsSource, /SIMULATION COMPLETE/);
assert.match(roomsSource, /setLaunchHandler/);

const odditiesSource = await readFile(resolve('src/experiences/doors98-oddities-batch.ts'), 'utf8');
assert.deepEqual(DOORS98_ODDITIES_IDS, [
  'window-oracle', 'minute-bureau', 'dream-printer', 'lost-property', 'signal-post',
  'weather-ledger', 'paperclip-theatre', 'door-census', 'lost-frequency', 'moth-library',
]);
assert.deepEqual(formatDoors98Duration('23:30', '01:15'), { minutes: 105, hours: '1.75', label: '1 h 45 min' });
assert.throws(() => formatDoors98Duration('25:00', '01:00'), /valid 24-hour/);
assert.throws(() => formatDoors98Duration('09:00', '09:00'), /identical/);
assert.match(buildDoors98OracleLayout('split', 1200, 800), /50% WIDTH/);
assert.match(createDoors98DreamPrompt(() => 0), /DREAM SEED/);
assert.deepEqual(summarizeDoors98Census([
  { id: 'a', title: 'A', migrationStatus: 'native-2.1', groupTitle: 'A GROUP' },
  { id: 'b', title: 'B', migrationStatus: 'legacy-only', groupTitle: 'A GROUP' },
  { id: 'c', title: 'C', migrationStatus: 'native-2.1', groupTitle: 'B GROUP' },
]), {
  total: 3, native: 2, pending: 1,
  groups: [{ name: 'A GROUP', total: 2, native: 1 }, { name: 'B GROUP', total: 1, native: 1 }],
});
assert.match(odditiesSource, /storage\.compareAndPut/);
assert.match(odditiesSource, /prefers-reduced-motion/);
assert.match(odditiesSource, /SYNTHETIC TRACE ONLY/);
assert.match(odditiesSource, /FICTIONAL FIELD GUIDE SPECIMEN/);
assert.match(odditiesSource, /createDoors98OdditiesBatch/);

const mediaSource = await readFile(resolve('src/experiences/doors98-media-batch.ts'), 'utf8');
assert.deepEqual(DOORS98_MEDIA_IDS, [
  'voice-recorder', 'audio-workbench', 'mail-composer', 'dictation-desk', 'metronome', 'speech-studio',
  'pdf-viewer', 'video-viewer', 'image-lab', 'screen-capture', 'camera-booth', 'screen-recorder', 'media-library',
]);
for (const id of DOORS98_MEDIA_IDS) {
  assert.equal(doors98ProgramsData.programs.find(item => item.id === id)?.migrationStatus, 'native-2.1');
  assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
}
assert.match(mediaSource, /storage\.compareAndPut/);
assert.match(mediaSource, /getUserMedia/);
assert.match(mediaSource, /localService/);
assert.match(mediaSource, /application\/pdf/);
assert.match(mediaSource, /NOT SENT/);
assert.match(mediaSource, /FILE BYTES WERE NOT COPIED/);

for (const id of DOORS98_ODDITIES_IDS) {
  assert.equal(doors98ProgramsData.programs.find(item => item.id === id)?.migrationStatus, 'native-2.1');
  assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
}

const productivitySource = await readFile(resolve('src/experiences/doors98-productivity-batch.ts'), 'utf8');
assert.deepEqual(DOORS98_PRODUCTIVITY_IDS, [
  'key-search', 'budget-ledger', 'snippet-vault', 'reading-list', 'batch-renamer',
  'kanban-board', 'daily-planner', 'goal-tracker', 'pomodoro-desk',
  'meeting-minutes', 'work-log', 'window-layouts', 'resume-studio',
  'expense-splitter', 'meal-planner', 'trip-planner', 'recipe-notebook', 'decision-desk', 'finance-calculator',
  'grade-book', 'flashcard-studio', 'typing-practice', 'source-notebook', 'citation-maker', 'web-clipper',
  'appointment-book', 'font-cabinet', 'table-studio', 'code-workshop', 'markdown-press', 'gzip-press', 'focus-room', 'quick-capture',
]);
for (const id of DOORS98_PRODUCTIVITY_IDS) {
  assert.equal(doors98ProgramsData.programs.find(item => item.id === id)?.migrationStatus, 'native-2.1');
  assert.match(page, new RegExp('data-native-program-view="' + id + '"'));
}
assert.match(productivitySource, /storage\.compareAndPut/);
assert.match(productivitySource, /workspace-/);
assert.match(productivitySource, /FOCUS SESSION RUNNING/);
assert.ok(productivitySource.includes('doors98-rename-plan.csv'));
assert.match(productivitySource, /FAIR PER-PERSON SHARE/);
assert.match(productivitySource, /WEEKLY MENU NOTES/);
assert.match(productivitySource, /ITINERARY NOTES/);
assert.match(productivitySource, /PERSONAL RECIPE CARDS/);
assert.match(productivitySource, /OPTIONS AND CRITERIA/);
assert.match(productivitySource, /amortising monthly payment/);
assert.match(productivitySource, /ASSESSMENT RECORDS/);
assert.match(productivitySource, /function createFlashcardTool/);
assert.match(productivitySource, /function createTypingPractice/);
assert.match(productivitySource, /RESEARCH REFERENCES/);
assert.match(productivitySource, /FORMATTED REFERENCE DRAFTS/);
assert.match(productivitySource, /OFFLINE READING EXCERPTS/);
assert.match(productivitySource, /PERSONAL SCHEDULE/);
assert.match(productivitySource, /TYPEFACE REFERENCE SHELF/);
assert.match(productivitySource, /function createTableStudio/);
assert.match(productivitySource, /function createCodeWorkshop/);
assert.match(productivitySource, /function createMarkdownPress/);
assert.ok(productivitySource.includes("new CompressionStream('gzip')"));
assert.match(productivitySource, /function createFocusRoom/);
assert.match(productivitySource, /FAST LOCAL INBOX/);
assert.match(productivitySource, /TOGGLE DONE/);

assert.match(toolsBatchSource, /cryptoApi\.getRandomValues/);
assert.match(toolsBatchSource, /TextEncoder/);
assert.match(toolsBatchSource, /TextDecoder/);
assert.match(toolsBatchSource, /compareAndPut|navigator\.clipboard/);
assert.match(toolsBatchSource, /revokeObjectURL/);
assert.doesNotMatch(toolsBatchSource, /\blocalStorage\b|\bfetch\s*\(|XMLHttpRequest/);
assert.match(page, /data-pgen-action="generate"/);
assert.match(page, /data-csvclean-action="run"/);
assert.match(page, /@media\(max-width:620px\)/);

assert.deepEqual(DOORS98_FILE_UTILITY_IDS, [
  'image-metadata', 'file-splitter', 'csv-analyzer', 'image-compressor', 'file-converter',
  'scientific-calculator', 'colour-vision-lab', 'backup-verifier', 'clipboard-bridge', 'keyboard-map',
]);
for (const id of DOORS98_FILE_UTILITY_IDS) {
  const program = doors98ProgramsData.programs.find(item => item.id === id);
  assert.ok(program, 'The Doors98 file utility ' + id + ' must remain in the original inventory.');
  assert.equal(program.migrationStatus, 'native-2.1', id + ' must be registered as native 2.1.');
}
const imageInfo = inspectDoors98ImageMetadata('photo.png', 'image/png', 1920, 1080, 2048);
assert.equal(imageInfo.aspectRatio, '16:9');
assert.equal(imageInfo.megapixels, '2.07');
assert.throws(() => inspectDoors98ImageMetadata('broken.png', 'image/png', 0, 0, 20), /invalid/);
const analysisRows = parseDoors98AnalysisCsv('name,value\r\n"Alpha, A",12\r\nBeta,18\r\nGamma,9\r\n');
assert.equal(analysisRows.length, 4);
const csvAnalysis = analyzeDoors98Csv('name,value\nAlpha,12\nBeta,18\nGamma,9\n\n');
assert.equal(csvAnalysis.rows, 3);
assert.equal(csvAnalysis.columns, 2);
assert.equal(csvAnalysis.emptyRows, 1);
assert.deepEqual(csvAnalysis.numeric[0], { name: 'value', count: 3, min: 9, max: 18, mean: 13 });
assert.throws(() => parseDoors98AnalysisCsv('name,value\nAlpha,"unfinished'), /not closed/);
assert.equal(convertDoors98FileText('base64-encode', '✓'), '4pyT');
assert.equal(convertDoors98FileText('base64-decode', '4pyT'), '✓');
assert.equal(convertDoors98FileText('url-encode', 'a b'), 'a%20b');
assert.equal(convertDoors98FileText('json-format', '{"a":1}'), '{\n  "a": 1\n}');
assert.equal(JSON.parse(convertDoors98FileText('csv-json', 'name,value\nalpha,12\nbeta,18'))[1].value, '18');
assert.match(convertDoors98FileText('json-csv', '[{"name":"Ada"},{"name":"Lin"}]'), /Ada/);
assert.equal(calculateDoors98ScientificExpression('2 + 3 * 4'), 14);
assert.ok(Math.abs(calculateDoors98ScientificExpression('sin(pi / 6) * 2 + sqrt(81)') - 10) < 1e-10);
assert.equal(calculateDoors98ScientificExpression('-2^2'), -4);
assert.throws(() => calculateDoors98ScientificExpression('2 / 0'), /Division by zero/);
assert.ok(Math.abs(calculateDoors98ScientificExpression('exp(1)') - Math.E) < 1e-10);
assert.throws(() => calculateDoors98ScientificExpression('globalThis.process'), /valid mathematical expression|unsupported character|Unknown function/);
assert.equal(simulateDoors98ColourVision('#E45B53', 'normal'), '#e45b53');
assert.match(simulateDoors98ColourVision('#E45B53', 'deutan'), /^#[0-9a-f]{6}$/);
assert.throws(() => simulateDoors98ColourVision('#123', 'protan'), /six-digit/);
const mockClipboardStore = {
  record: null,
  revision: 0,
  async getRecord() { return this.record; },
  async compareAndPut(id, expectedUpdatedAt, payload) {
    if ((this.record?.updatedAt ?? null) !== expectedUpdatedAt) return null;
    this.revision += 1;
    this.record = { id, updatedAt: new Date(1_800_000_000_000 + this.revision).toISOString(), payload };
    return this.record;
  },
};
await writeDoors98InternalClipboard(mockClipboardStore, 'Doors98 private text');
assert.equal(await readDoors98InternalClipboard(mockClipboardStore), 'Doors98 private text');
assert.equal(mockClipboardStore.record.payload.format, 'curioid-doors98-internal-clipboard');
await assert.rejects(writeDoors98InternalClipboard(mockClipboardStore, 'x'.repeat(500_001)), /500,000/);
const corruptedClipboard = {
  async getRecord() { return { updatedAt: '2026-01-01T00:00:00.000Z', payload: { format: 'other-app-data', text: 'keep' } }; },
  async compareAndPut() { throw new Error('Invalid records must never be overwritten.'); },
};
await assert.rejects(writeDoors98InternalClipboard(corruptedClipboard, 'replacement'), /original record was left untouched/);

const memorySource = await readFile(resolve('src/experiences/doors98-memory-match.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98MemoryMatchGame/);
assert.match(memorySource, /recordId: string = DOORS98_MEMORY_MATCH_RECORD_ID/);
assert.match(memorySource, /storage\.compareAndPut\(\s*recordId/);
assert.match(memorySource, /storage\.getRecord\(recordId\)/);
assert.match(memorySource, /removeEventListener\('click', onGridClick\)/);
assert.doesNotMatch(memorySource, /localStorage/);
assert.match(page, /data-native-program-view="memory-match"/);
assert.match(page, /data-memory-pairs/);
const mergeSource = await readFile(resolve('src/experiences/doors98-number-merge.ts'), 'utf8');
assert.match(doors98ModuleSource, /createDoors98NumberMergeGame/);
assert.match(mergeSource, /compareAndPut\(\s*DOORS98_NUMBER_MERGE_RECORD_ID/);
assert.match(mergeSource, /window.addEventListener\('keydown', onKeyDown\)/);
assert.match(mergeSource, /removeEventListener\('keydown', onKeyDown\)/);
assert.doesNotMatch(mergeSource, /localStorage/);
assert.match(page, /data-native-program-view="tile-2048"/);
assert.match(page, /Each tile merges only once per move/);
assert.match(snakeSource, /compareAndPut\(\s*DOORS98_SNAKE_RECORD_ID/);
assert.match(snakeSource, /window.addEventListener\('keydown', onKeyDown\)/);
assert.match(snakeSource, /removeEventListener\('keydown', onKeyDown\)/);
assert.doesNotMatch(snakeSource, /localStorage/);
assert.match(page, /data-native-program-view="snake"/);
assert.match(doors98ModuleSource, /compareAndPut\(\s*TASK_BOARD_RECORD_ID/);
assert.match(doors98ModuleSource, /onNativeTaskImportFileChange/);
assert.match(doors98ModuleSource, /parseNativeTaskBoard\(decoded\)/);
assert.match(doors98ModuleSource, /MAX_NATIVE_TASKS = 200/);
assert.doesNotMatch(doors98ModuleSource, /localStorage/, 'Native Doors98 must not read or write legacy localStorage directly.');
assert.match(page, /data-native-program-view="task-board"/);
assert.match(page, /data-native-task-action="import-legacy"/);
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'image-viewer')?.migrationStatus, 'native-2.1');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'audio-player')?.migrationStatus, 'native-2.1');
assert.match(doors98ModuleSource, /nativeUfdIsImage/);
assert.match(doors98ModuleSource, /nativeUfdIsAudio/);
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'sticky-notes')?.migrationStatus, 'native-2.1');
assert.match(doors98ModuleSource, /loadNativeStickyNote/);
assert.match(doors98ModuleSource, /saveNativeStickyNote/);
assert.match(doors98ModuleSource, /STICKY_NOTE_FORMAT/);
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'address')?.migrationStatus, 'native-2.1');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'universal-file-desk')?.migrationStatus, 'native-2.1');
assert.match(doors98ModuleSource, /classifyNativeUfd/);
assert.match(doors98ModuleSource, /UFD_TEXT_PREVIEW_LIMIT = 256 \* 1024/);
assert.match(doors98ModuleSource, /UFD_MEDIA_PREVIEW_LIMIT = 40 \* 1024 \* 1024/);
assert.match(page, /data-native-program-view="universal-file-desk"/);
assert.match(page, /data-native-ufd-filter/);
assert.match(page, /data-native-ufd-preview/);
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'virtual-pc')?.room, 'service');
assert.equal(doors98ProgramsData.programs.find(item => item.id === 'downloads-room')?.room, 'records');
assert.equal(doors98ProgramsData.source.commit, '4fb229efa31144272f51c03135b5de3475507421');
assert.match(page, /data-doors98-program-list/);
assert.match(page, /data-doors98-program-search/);
assert.match(page, /data-doors98-native-panel/);
assert.match(page, /data-native-program-view="calculator"/);
assert.match(page, /data-native-program-view="paint"/);
assert.match(page, /data-native-paint-canvas/);
assert.match(doors98ModuleSource, /PAINT_RECORD_ID/);
assert.match(doors98ModuleSource, /parseNativePaintState/);
assert.match(doors98ModuleSource, /MAX_PAINT_STROKES = 120/);
assert.match(doors98ModuleSource, /MAX_PAINT_POINTS = 12_000/);
assert.match(doors98ModuleSource, /compareAndPut\(/);
assert.match(page, /data-doors98-action="keyring"/);
assert.match(doors98ModuleSource, /const openKeyRing = async/);
assert.match(doors98ModuleSource, /const openKeyReturn = async/);
assert.match(doors98ModuleSource, /case 'key-return':/);
assert.match(doors98ModuleSource, /const openSystemMemory = async/);
assert.match(doors98ModuleSource, /const openBackupCenter = async/);
assert.match(doors98ModuleSource, /const openDiskManager = async/);
assert.match(doors98ModuleSource, /focusKeyRingTarget\(/);
assert.match(page, /data-key-drive-meter/);
assert.match(page, /data-key-backup-panel/);
assert.match(page, /data-native-program-view="unit-converter"/);
assert.match(page, /data-native-program-view="text-toolkit"/);
assert.match(page, /data-native-program-view="json-workbench"/);
assert.match(page, /data-native-program-view="clock"/);
assert.match(page, /data-native-program-view="world-clock"/);
assert.match(page, /data-native-program-view="calendar"/);
assert.match(page, /data-native-program-view="timer-desk"/);
assert.match(page, /data-native-program-view="notes"/);
assert.match(page, /data-native-program-view="system-monitor"/);
assert.match(page, /Browser security does not expose CPU utilization, physical RAM/);
assert.match(doors98ModuleSource, /const startSystemMonitor = \(\) =>/);
assert.match(doors98ModuleSource, /navigator\.onLine/);
assert.match(doors98ModuleSource, /monitorInterval = window\.setInterval/);
assert.match(page, /data-native-program-view="virtual-pc"/);
assert.match(page, /data-v86-engine/);
assert.match(page, /data-v86-wasm/);
assert.match(page, /data-v86-boot/);
assert.match(page, /data-v86-blank-disk-size/);
assert.match(page, /data-v86-keyring-snapshot/);
assert.match(page, /opaque-origin sandbox/);
assert.match(keyRingBackupSource, /exportVerifiedBackup/);
assert.match(keyRingBackupSource, /parseAndValidateBackup\(json\)/);
assert.match(doors98ModuleSource, /keyRingBackup\.exportVerifiedBackup\(\)/);
assert.match(doors98ModuleSource, /LEGACY IMPORT STOPPED \/ A COMPLETE PORTABLE KEY RING BACKUP/);
assert.match(page, /complete portable backup of the current 2\.1 Key Ring/i);
assert.match(doors98ModuleSource, /createDoors98V86Room/);
assert.match(doors98ModuleSource, /v86Room\.pause\(\)/);
assert.match(doors98ModuleSource, /v86Room\.resume\(\)/);
assert.match(doors98ModuleSource, /v86Room\.dispose\(\)/);
assert.match(v86Source, /DOORS98_V86_LIMITS/);
assert.match(v86Source, /DOORS98_V86_LIMITS\.workingSet/);
assert.match(v86Source, /event\.origin !== 'null'/);
assert.match(v86Source, /event\.source !== frame\.contentWindow/);
assert.match(v86Source, /event\.ports\?\.length !== 1/);
assert.match(v86Source, /setAttribute\('sandbox', 'allow-scripts'\)/);
assert.match(v86Source, /postMessage\(startMessage, transfer\)/);
assert.match(v86Source, /event\.ports\?\.length !== 1/);
assert.match(v86Source, /event\.ports\?\.\[0\]/);
assert.match(v86Source, /if \(!port\) return;/);
assert.match(v86Source, /createDoors98V86BlankDisk/);
assert.match(v86Source, /fingerprintDoors98V86Machine/);
assert.match(v86Source, /createDoors98V86Snapshot/);
assert.match(v86Source, /readDoors98V86Snapshot/);
assert.match(v86Source, /preloadedBuffers/);
assert.match(v86Source, /onRestoreKeyClick/);
assert.match(v86Source, /onCreateDiskClick/);
assert.match(virtualPcFrameSource, /EXPECTED_PARENT_ORIGIN/);
assert.match(virtualPcFrameSource, /TOKEN_PATTERN/);
assert.match(virtualPcFrameSource, /No network device/);
assert.match(virtualPcFrameSource, /curioid-v86-ready/);
assert.match(doors98BuildSource, /copyFile/);
assert.match(doors98BuildSource, /doors98-v86-frame\.html/);
assert.match(page, /data-v86-restore-key/);
assert.match(v86Source, /restoreKey\.removeEventListener\('click', onRestoreKeyClick\)/);
assert.match(v86Source, /createDisk\.removeEventListener\('click', onCreateDiskClick\)/);
assert.match(page, /data-native-calc-key/);
assert.match(page, /data-native-timer-action/);
assert.match(page, /data-native-notes-action="save"/);
assert.match(page, /NOT YET MIGRATED/);
assert.match(page, /const nativeProgramCount = doors98Programs\.programs\.filter\(\(program\) => program\.migrationStatus === 'native-2\.1'\)\.length;/);
assert.match(page, /const pendingProgramCount = doors98Programs\.programs\.length - nativeProgramCount;/);
assert.match(page, /pendingProgramCount > 0/);
assert.match(page, /All original entries now have native 2\.1 launch paths/);
assert.match(page, /fabricated launch targets/);
assert.match(doors98ModuleSource, /openNativeProgram/);
assert.match(doors98ModuleSource, /pressCalculatorKey/);
assert.match(doors98ModuleSource, /renderWorldClock/);
assert.match(doors98ModuleSource, /timeZone: zone/);
assert.match(doors98ModuleSource, /const renderCalendar/);
assert.match(doors98ModuleSource, /daysInMonth/);
assert.match(doors98ModuleSource, /converterUnits/);
assert.match(doors98ModuleSource, /renderConverter/);
assert.match(doors98ModuleSource, /runTextAction/);
assert.match(doors98ModuleSource, /runJsonAction/);
assert.match(doors98ModuleSource, /JSON\.parse\(nativeJsonInput\.value\)/);
assert.match(doors98ModuleSource, /const calculate = \(left: number, right: number, operator: string\)/);
assert.match(doors98ModuleSource, /native-notes/);
assert.match(doors98ModuleSource, /parseNativeAddressBook/);
assert.match(doors98ModuleSource, /native-address-book/);
assert.match(doors98ModuleSource, /compareAndPut\(ADDRESS_BOOK_RECORD_ID/);
assert.match(doors98ModuleSource, /MAX_ADDRESS_BOOK_CONTACTS = 500/);
assert.match(page, /data-native-program-view="address"/);
assert.match(page, /data-native-address-search/);
assert.match(page, /data-native-address-save/);
assert.match(page, /No account, contact permission, upload or sync is used/);
assert.match(doors98ModuleSource, /startTimerTicker/);
assert.match(doors98ModuleSource, /Date\.now\(\) \+ timerRemaining \* 1000/);
assert.doesNotMatch(doors98ModuleSource, /\beval\s*\(/, 'Native calculator must not evaluate user input as code.');
assert.equal(doors98ProgramsData.programs.filter(item => item.migrationStatus === 'native-2.1').length, 186);
assert.match(registry, /parent\.v2Path/);
console.log('Doors98/Sandbox 2.0 contracts passed:');
console.log('- one desktop host, one explicitly parented Sandbox child');
console.log('- independent owner and namespace boundaries');
console.log('- legacy Doors98/Sandbox databases remain read-only migration sources');
console.log('- hosted catalogue route resolves back into the single Doors98 shell');
console.log('- static preview denies scripts, network, forms and nested frames');
