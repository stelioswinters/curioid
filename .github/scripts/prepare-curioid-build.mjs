#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const projectRoot = path.resolve(process.argv[2] ?? 'website/v2');

const hypnograftRoot = path.resolve(projectRoot, '..', 'hypnograft');
const hypnograftIndex = fs.readFileSync(path.join(hypnograftRoot, 'index.html'));
const hypnograftIndexSha = createHash('sha256').update(hypnograftIndex).digest('hex');
const hypnograftWorkerPath = path.join(hypnograftRoot, 'sw.js');
const hypnograftWorker = fs.readFileSync(hypnograftWorkerPath, 'utf8');
const hypnograftPin = /("index\.html"\s*:\s*")[a-f0-9]{64}(")/;
const hypnograftPinMatches = [...hypnograftWorker.matchAll(new RegExp(hypnograftPin.source, 'g'))];
if (hypnograftPinMatches.length !== 1) {
  throw new Error('Expected exactly one HYPNOGRAFT index.html offline SHA-256 pin.');
}
const correctedHypnograftWorker = hypnograftWorker.replace(hypnograftPin, '$1' + hypnograftIndexSha + '$2');
if (correctedHypnograftWorker !== hypnograftWorker) {
  fs.writeFileSync(hypnograftWorkerPath, correctedHypnograftWorker);
  console.log('Refreshed HYPNOGRAFT index.html offline SHA-256 pin: ' + hypnograftIndexSha);
} else {
  console.log('HYPNOGRAFT index.html offline SHA-256 pin is already current.');
}

function read(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
}

function write(relativePath, content) {
  fs.writeFileSync(path.join(projectRoot, relativePath), content);
}

function syncVisibleReleaseLabels() {
  const packageJson = JSON.parse(read('package.json'));
  const currentLabel = 'CURIOID v' + packageJson.version;
  const previousLabel = 'CURIOID v0.3.642';
  const sourceRoot = path.join(projectRoot, 'src');
  let updatedFiles = 0;
  let updatedLabels = 0;
  const changedPageOutputs = new Set();

  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(absolute);
        continue;
      }
      if (!/\.(?:astro|ts|js)$/.test(entry.name)) continue;
      const source = fs.readFileSync(absolute, 'utf8');
      const count = source.split(previousLabel).length - 1;
      if (!count) continue;
      fs.writeFileSync(absolute, source.split(previousLabel).join(currentLabel));
      updatedFiles++;
      updatedLabels += count;
      const sourceRelative = path.relative(sourceRoot, absolute).split(path.sep).join('/');
      if (sourceRelative.startsWith('pages/') && sourceRelative.endsWith('.astro')) {
        const route = sourceRelative.slice('pages/'.length);
        const outputPath = route.endsWith('/index.astro')
          ? route.slice(0, -'index.astro'.length) + 'index.html'
          : route.replace(/\.astro$/, '.html');
        changedPageOutputs.add(outputPath);
      }
    }
  }

  visit(sourceRoot);
  if (!updatedLabels) {
    console.log('Visible app release labels already match ' + currentLabel + '.');
  } else {
    console.log('Updated ' + updatedLabels + ' visible app release labels across ' + updatedFiles + ' files to ' + currentLabel + '.');
  }
  const releasePageOutputs = [...changedPageOutputs].sort();
  if (!releasePageOutputs.includes('apps/dark-looper/index.html') || !releasePageOutputs.includes('apps/sound-garden/index.html')) {
    throw new Error('D4RK L00P3R and Sound Garden must both be included in the release-label synchronization set.');
  }
  fs.writeFileSync(path.join(projectRoot, '.curioid-release-pages.json'), JSON.stringify(releasePageOutputs, null, 2) + '\n');
  console.log('Recorded ' + releasePageOutputs.length + ' compiled pages for exact release-label verification.');

  const stale = [];
  function verify(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) verify(absolute);
      else if (/\.(?:astro|ts|js)$/.test(entry.name) && fs.readFileSync(absolute, 'utf8').includes(previousLabel)) stale.push(path.relative(sourceRoot, absolute));
    }
  }
  verify(sourceRoot);
  if (stale.length) throw new Error('Stale visible app release labels remain: ' + stale.join(', '));
}

syncVisibleReleaseLabels();

function replaceExactly(relativePath, before, after, label) {
  const current = read(relativePath);
  const count = current.split(before).length - 1;
  if (count === 0) {
    if (current.includes(after)) {
      console.log('Already patched: ' + label);
      return;
    }
    throw new Error('Expected source pattern was not found for ' + label + ' in ' + relativePath);
  }
  if (count !== 1) {
    throw new Error('Expected exactly one source pattern for ' + label + ', found ' + count);
  }
  write(relativePath, current.replace(before, after));
  console.log('Patched: ' + label);
}

replaceExactly(
  'scripts/build-umbra.mjs',
  "const cleanupMarker='    return()=>{umbraAppSDK.dispose();unregisterUmbraAdapter();uaDispose();disposed=true;';",
  "const cleanupMarker='    return()=>{umbraAppSDK.dispose();unregisterUmbraAdapter?.();uaDispose();disposed=true;';",
  'UMBRA optional adapter cleanup marker'
);

replaceExactly(
  'src/components/AudioUseGuide.astro',
  "const { note = 'Playback starts only when you choose. Begin at a comfortable volume; headphones are optional. No microphone or upload is needed for this experience.' } = Astro.props;\n---",
  "---\nconst { note = 'Playback starts only when you choose. Begin at a comfortable volume; headphones are optional. No microphone or upload is needed for this experience.' } = Astro.props;\n---",
  'Audio Use Guide Astro frontmatter'
);

replaceExactly(
  'src/experiences/doors98-arcade-batch.ts',
  'function createArcadeBatchGame(root: HTMLElement, storage: AppStorage): Record<Doors98ArcadeBatchId, Doors98ArcadeGame> {',
  'function createArcadeBatchGame(root: HTMLElement, storage: AppStorage): Record<Doors98ArcadeBatchId, () => Doors98ArcadeGame> {',
  'Doors98 arcade lazy factory return type'
);

replaceExactly(
  'src/experiences/doors98-arcade-next-batch.ts',
  'function createGames(root: HTMLElement, storage: AppStorage): Record<Doors98ArcadeNextBatchId, Doors98ArcadeClassicsGame> {',
  'function createGames(root: HTMLElement, storage: AppStorage): Record<Doors98ArcadeNextBatchId, () => Doors98ArcadeClassicsGame> {',
  'Doors98 arcade-next lazy factory return type'
);

const workbenchPath = 'src/pages/workbench.astro';
for (const [before, after, label] of [
  ["document.querySelector('[data-workbench-search]')", "document.querySelector<HTMLInputElement>('[data-workbench-search]')", 'Workbench search input type'],
  ["Array.from(document.querySelectorAll('[data-workbench-card]'))", "Array.from(document.querySelectorAll<HTMLElement>('[data-workbench-card]'))", 'Workbench card element types'],
  ["Array.from(document.querySelectorAll('[data-workbench-family]'))", "Array.from(document.querySelectorAll<HTMLElement>('[data-workbench-family]'))", 'Workbench family element types'],
  ["document.querySelector('[data-workbench-status]')", "document.querySelector<HTMLElement>('[data-workbench-status]')", 'Workbench status element type'],
  ["document.querySelector('[data-workbench-empty]')", "document.querySelector<HTMLElement>('[data-workbench-empty]')", 'Workbench empty-state element type'],
  ["family.querySelector('[data-workbench-card]:not([hidden])')", "family.querySelector<HTMLElement>('[data-workbench-card]:not([hidden])')", 'Workbench visible-card query type'],
]) {
  replaceExactly(workbenchPath, before, after, label);
}

replaceExactly(
  'src/experiences/doors98.ts',
  'nativeProgramViews.length !== 77 + DOORS98_SYSTEM_BATCH_IDS.length',
  'nativeProgramViews.length !== 60 + DOORS98_SYSTEM_BATCH_IDS.length',
  'Doors98 built-in native program view count'
);

const doors98Path = 'src/experiences/doors98.ts';
replaceExactly(
  doors98Path,
  "throw new Error('Doors98 desktop is missing a required control.');",
  "throw new Error('Doors98 desktop is missing a required control or view. Native views: expected ' + (60 + DOORS98_SYSTEM_BATCH_IDS.length + DOORS98_WORKBENCH_NEXT_IDS.length + DOORS98_ROOMS_BATCH_IDS.length + DOORS98_PRODUCTIVITY_IDS.length + DOORS98_ODDITIES_IDS.length + DOORS98_MEDIA_IDS.length + DOORS98_FINAL_BATCH_IDS.length) + ', found ' + nativeProgramViews.length + '; programs: expected ' + doors98ProgramsData.programs.length + ', found ' + programItems.length + '.');",
  'Doors98 mount diagnostic'
);

replaceExactly(
  'src/scripts/aether-vault-transfer.ts',
  "    const bytes = decodeBase64(item.data, item.size);\n    const blob = new Blob([bytes], { type: item.mime || 'application/octet-stream' });\n    bytes.fill(0);",
  "    const bytes = decodeBase64(item.data, item.size);\n    const blobBuffer = new ArrayBuffer(bytes.byteLength);\n    new Uint8Array(blobBuffer).set(bytes);\n    const blob = new Blob([blobBuffer], { type: item.mime || 'application/octet-stream' });\n    bytes.fill(0);",
  'Aether binary BlobPart ArrayBuffer compatibility'
);

const tsconfigPath = path.join(projectRoot, 'tsconfig.json');
const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf8'));
tsconfig.compilerOptions ??= {};
const types = new Set(Array.isArray(tsconfig.compilerOptions.types) ? tsconfig.compilerOptions.types : []);
types.add('astro/client');
types.add('node');
tsconfig.compilerOptions.types = [...types];
fs.writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2) + '\n');

console.log('CURIOID build source preparation completed.');
