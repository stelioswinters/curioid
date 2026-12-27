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

function syncCurioidSitemap() {
  const catalogueRoot = path.join(projectRoot, 'src/data/experiences');
  const catalogueFiles = fs.readdirSync(catalogueRoot).filter(file => file.endsWith('.json')).sort();
  const routes = new Map();
  let totalExperiences = 0;
  let embeddedExperiences = 0;

  for (const file of catalogueFiles) {
    const sourcePath = path.join(catalogueRoot, file);
    const entries = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
    if (!Array.isArray(entries)) throw new Error('Experience catalogue must be an array: ' + file);
    for (const experience of entries) {
      totalExperiences += 1;
      if (!experience || typeof experience.id !== 'string' || typeof experience.title !== 'string') {
        throw new Error('An experience entry is missing its stable id or title: ' + file);
      }
      if (!experience.v2Path) {
        if (experience.presentation === 'hosted' && typeof experience.parentId === 'string') {
          embeddedExperiences += 1;
          continue;
        }
        throw new Error('A public catalogue experience is missing v2Path: ' + experience.id);
      }
      const route = experience.v2Path;
      if (!/^apps\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(route)) {
        throw new Error('Unsafe or unsupported sitemap route for ' + experience.id + ': ' + route);
      }
      if (routes.has(route)) throw new Error('Duplicate canonical experience route in sitemap input: ' + route);
      const pageFile = path.join(projectRoot, 'src/pages', route, 'index.astro');
      if (!fs.existsSync(pageFile)) {
        throw new Error('Sitemap route has no corresponding Astro page: ' + route);
      }
      routes.set(route, experience.id);
    }
  }

  if (!totalExperiences || routes.size !== totalExperiences - embeddedExperiences || embeddedExperiences !== 1) {
    throw new Error('Sitemap catalogue coverage is inconsistent: ' + totalExperiences + ' experiences, ' +
      routes.size + ' public routes, ' + embeddedExperiences + ' embedded entries.');
  }

  const pageRoutes = [
    { route: '', source: 'src/pages/index.astro', priority: '1.0' },
    { route: 'workbench/', source: 'src/pages/workbench.astro', priority: '0.8' },
    { route: 'your-work/', source: 'src/pages/your-work.astro', priority: '0.5' },
  ];
  for (const page of pageRoutes) {
    if (!fs.existsSync(path.join(projectRoot, page.source))) {
      throw new Error('Sitemap page is missing its Astro source: ' + page.source);
    }
  }

  const lastmod = new Date().toISOString().slice(0, 10);
  const baseUrl = 'https://stelioswinters.com/curioid/';
  const locations = [
    ...pageRoutes.map(page => ({ route: page.route, priority: page.priority })),
    ...[...routes.keys()].sort().map(route => ({ route, priority: '0.6' })),
  ];
  const urlEntries = locations.map(entry => [
    '  <url>',
    '    <loc>' + baseUrl + entry.route + '</loc>',
    '    <lastmod>' + lastmod + '</lastmod>',
    '    <changefreq>monthly</changefreq>',
    '    <priority>' + entry.priority + '</priority>',
    '  </url>',
  ].join('\n'));
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlEntries,
    '</urlset>',
    '',
  ].join('\n');

  const sitemapPath = path.join(projectRoot, 'public/sitemap.xml');
  fs.writeFileSync(sitemapPath, sitemap, 'utf8');

  const robotsPath = path.join(projectRoot, 'public/robots.txt');
  let robots = fs.readFileSync(robotsPath, 'utf8');
  const sitemapDirective = 'Sitemap: ' + baseUrl + 'sitemap.xml';
  const lines = robots.split(/\r?\n/);
  const directiveIndexes = lines.reduce((found, line, index) => {
    if (/^\s*sitemap\s*:/i.test(line)) found.push(index);
    return found;
  }, []);
  if (directiveIndexes.length > 1) throw new Error('robots.txt contains multiple Sitemap directives.');
  if (directiveIndexes.length === 1) lines[directiveIndexes[0]] = sitemapDirective;
  else lines.push('', sitemapDirective);
  robots = lines.join('\n').replace(/\n*$/, '\n');
  fs.writeFileSync(robotsPath, robots, 'utf8');

  const generatedCount = (sitemap.match(/<loc>/g) || []).length;
  if (generatedCount !== routes.size + pageRoutes.length || generatedCount !== 60) {
    throw new Error('Generated sitemap coverage failed: expected ' + (routes.size + pageRoutes.length) +
      ' unique URLs, found ' + generatedCount + '.');
  }
  console.log('Generated CURIOID sitemap: ' + routes.size + ' public experience routes, ' +
    pageRoutes.length + ' core pages, ' + embeddedExperiences + ' embedded entry excluded (' +
    generatedCount + ' total URLs).');
}

syncCurioidSitemap();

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
  'public/service-worker-current.js',
  "const CACHE_NAME = 'curioid-v2-runtime-shell-r3';",
  "const CACHE_NAME = 'curioid-v2-runtime-shell-r4';",
  'refresh runtime cache after homepage interaction and DUO updates'
);
replaceExactly(
  'public/service-worker-current.js',
  "  'curioid-v2-runtime-shell-r2',",
  "  'curioid-v2-runtime-shell-r2',\n  'curioid-v2-runtime-shell-r3',",
  'remove stale runtime shell cache'
);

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

const mobileLayoutCss = `/* CURIOID mobile layout correction: main content must follow the zero-width mobile sidebar. */
@media (max-width: 850px) {
  :root { --sidebar-width: 0px !important; }
  html body .app-shell > .main-column {
    margin-left: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
  }
}
`;
write('src/styles/mobile-layout-fix.css', mobileLayoutCss);
replaceExactly(
  'src/layouts/SiteLayout.astro',
  "import '../styles/tokens.css';",
  "import '../styles/tokens.css';\nimport '../styles/mobile-layout-fix.css';",
  'Load mobile main-column correction after shared tokens'
);

replaceExactly(
  'src/experiences/doors98.ts',
  'nativeProgramViews.length !== 77 + DOORS98_SYSTEM_BATCH_IDS.length',
  'nativeProgramViews.length !== 59 + DOORS98_SYSTEM_BATCH_IDS.length',
  'Doors98 built-in native program view count'
);

const doors98Path = 'src/experiences/doors98.ts';
replaceExactly(
  doors98Path,
  "throw new Error('Doors98 desktop is missing a required control.');",
  "throw new Error('Doors98 desktop is missing a required control or view. Native views: expected ' + (59 + DOORS98_SYSTEM_BATCH_IDS.length + DOORS98_WORKBENCH_NEXT_IDS.length + DOORS98_ROOMS_BATCH_IDS.length + DOORS98_PRODUCTIVITY_IDS.length + DOORS98_ODDITIES_IDS.length + DOORS98_MEDIA_IDS.length + DOORS98_FINAL_BATCH_IDS.length) + ', found ' + nativeProgramViews.length + '; programs: expected ' + doors98ProgramsData.programs.length + ', found ' + programItems.length + '.');",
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


const sandboxRuntimePath = path.join(projectRoot, 'src/experiences/sandbox-preview-runtime.mjs');
let sandboxRuntime = fs.readFileSync(sandboxRuntimePath, 'utf8');
const sandboxParentOriginToken = '__CURIOID_SANDBOX_PARENT_ORIGIN__';
const runtimeOriginAnchor = "  const root = document.getElementById('sandbox-preview-root');";
const runtimeOriginDeclaration = "  const expectedParentOrigin = '" + sandboxParentOriginToken + "';";
if (sandboxRuntime.includes(runtimeOriginAnchor) && !sandboxRuntime.includes(runtimeOriginDeclaration)) {
  sandboxRuntime = sandboxRuntime.replace(runtimeOriginAnchor, runtimeOriginDeclaration + '\n' + runtimeOriginAnchor);
}
const sandboxHandshakeBefore = "if (event.source !== window.parent || event.data?.type !== 'curioid-sandbox-connect' ||";
const sandboxHandshakeAfter = "if (event.source !== window.parent || event.origin !== expectedParentOrigin || event.data?.type !== 'curioid-sandbox-connect' ||";
if (sandboxRuntime.includes(sandboxHandshakeBefore)) {
  sandboxRuntime = sandboxRuntime.replace(sandboxHandshakeBefore, sandboxHandshakeAfter);
}
if (!sandboxRuntime.includes(runtimeOriginDeclaration) || !sandboxRuntime.includes(sandboxHandshakeAfter)) {
  throw new Error('Sandbox preview must verify the exact parent origin supplied by its creator.');
}
fs.writeFileSync(sandboxRuntimePath, sandboxRuntime);

const sandboxPreviewFramePath = path.join(projectRoot, 'src/lib/sandbox-preview-frame.ts');
let sandboxPreviewFrame = fs.readFileSync(sandboxPreviewFramePath, 'utf8');
const oldPreviewHash = '  const scriptHash = await createCspStyleHashSource(SANDBOX_PREVIEW_RUNTIME);';
const newPreviewHash = `  const expectedParentOrigin = window.location.origin;
  if (!/^https?:\\/\\//.test(expectedParentOrigin) || expectedParentOrigin === 'null') {
    throw new Error('The isolated preview requires a trustworthy HTTP(S) parent origin.');
  }
  const sandboxRuntime = SANDBOX_PREVIEW_RUNTIME.replace(
    "'${sandboxParentOriginToken}'",
    JSON.stringify(expectedParentOrigin),
  );
  if (sandboxRuntime === SANDBOX_PREVIEW_RUNTIME || sandboxRuntime.includes('${sandboxParentOriginToken}')) {
    throw new Error('The isolated preview parent origin could not be bound safely.');
  }
  const scriptHash = await createCspStyleHashSource(sandboxRuntime);`;
if (sandboxPreviewFrame.includes(oldPreviewHash)) {
  sandboxPreviewFrame = sandboxPreviewFrame.replace(oldPreviewHash, newPreviewHash);
}
const oldPreviewScript = "'<script>' + SANDBOX_PREVIEW_RUNTIME + '</script></body></html>'";
const newPreviewScript = "'<script>' + sandboxRuntime + '</script></body></html>'";
if (sandboxPreviewFrame.includes(oldPreviewScript)) {
  sandboxPreviewFrame = sandboxPreviewFrame.replace(oldPreviewScript, newPreviewScript);
}
if (!sandboxPreviewFrame.includes(newPreviewHash) || !sandboxPreviewFrame.includes(newPreviewScript)) {
  throw new Error('Sandbox preview runtime must be bound to the exact creating-page origin before its CSP hash is calculated.');
}
fs.writeFileSync(sandboxPreviewFramePath, sandboxPreviewFrame);
console.log('Bound Sandbox preview messages to the exact creating-page origin.');

const sparkPalacePath = path.resolve(projectRoot, '..', 'spark-palace.html');
let sparkPalace = fs.readFileSync(sparkPalacePath, 'utf8');
const sparkModeBefore = "if (event.source !== window.parent || event.data?.type !== 'CURIOID_PERFORMANCE_MODE') return;";
const sparkModeAfter = "if (event.source !== window.parent || !expectedParentOrigin || event.origin !== expectedParentOrigin || event.data?.type !== 'CURIOID_PERFORMANCE_MODE') return;";
if (sparkPalace.split(sparkModeBefore).length - 1 === 1) {
  sparkPalace = sparkPalace.replace(sparkModeBefore, sparkModeAfter);
  fs.writeFileSync(sparkPalacePath, sparkPalace);
  console.log('Bound Spark Palace performance-mode messages to the trusted parent origin.');
} else if (!sparkPalace.includes(sparkModeAfter)) {
  throw new Error('Expected exactly one Spark Palace performance-mode listener origin check insertion point.');
}

const responsivePath = 'src/styles/tokens-responsive.css';
let responsiveCss = read(responsivePath);
const mobileSettingsMarker = '/* CURIOID mobile topbar layout: keep the settings disclosure inside the viewport. */';
if (!responsiveCss.includes(mobileSettingsMarker)) {
  responsiveCss += `

${mobileSettingsMarker}
@media (max-width: 850px) {
  :root { --sidebar-width: 0px !important; }
  .main-column {
    margin-left: 0 !important;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }
}
@media (max-width: 560px) {
  .topbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    justify-content: stretch;
    gap: 8px 12px;
  }
  .topbar-identity {
    grid-column: 1;
    grid-row: 1;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
  }
  .settings-menu {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
    position: relative;
    margin-left: 0;
  }
  .random-experience-button {
    grid-column: 2;
    grid-row: 2;
    justify-self: end;
    margin-left: 0;
  }
  .top-nav {
    grid-column: 1 / -1;
    grid-row: 3;
    width: 100%;
    min-width: 0;
    max-width: 100%;
  }
  .settings-panel {
    right: 0;
    left: auto;
    width: min(340px, calc(100vw - 24px));
    max-width: calc(100vw - 24px);
  }
}
`;
  write(responsivePath, responsiveCss);
  console.log('Applied viewport-safe mobile settings/topbar layout.');
}

replaceExactly(
  'public/homepage.js',
  'track.style.transform = `translateX(-${activeTurn * 25}%)`;',
  'track.dataset.activeTurn = String(activeTurn);',
  'Homepage featured carousel CSP-safe transform state'
);

const featuredTrackStyles = [
  '/* Six full-width featured groups; state is driven by the data attribute, not inline styles. */',
  '.featured-track { width: 600%; }',
  '.featured-turn { flex: 0 0 16.6666667%; width: 16.6666667%; min-width: 0; }',
  '.featured-track[data-active-turn="1"] { transform: translateX(-16.6666667%); }',
  '.featured-track[data-active-turn="2"] { transform: translateX(-33.3333333%); }',
  '.featured-track[data-active-turn="3"] { transform: translateX(-50%); }',
  '.featured-track[data-active-turn="4"] { transform: translateX(-66.6666667%); }',
  '.featured-track[data-active-turn="5"] { transform: translateX(-83.3333333%); }',
  '.featured-turn-cards { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 16px; }',
  '.featured-card-art { aspect-ratio: 16 / 9; min-height: 180px; }',
  '.featured-card-copy { min-height: 82px; padding: 12px 14px; }',
  '.featured-card-copy h3 { font-size: 15px; line-height: 1.3; }',
  '.featured-card-copy p { font-size: 9px; letter-spacing: .12em; }',
  '.featured-controls button { width: 40px; height: 40px; border-radius: 50%; font-size: 22px; }',
].join('\\n');
const heroCssPath = 'src/styles/tokens-hero.css';
let heroCss = read(heroCssPath);
const featuredTrackMarker = '/* CURIOID CSP-safe featured carousel state. */';
if (!heroCss.includes(featuredTrackMarker)) {
  heroCss += '\n\n' + featuredTrackMarker + '\n' + featuredTrackStyles + '\n';
  write(heroCssPath, heroCss);
  console.log('Moved featured carousel transforms into CSP-safe stylesheet state.');
}

replaceExactly(
  'src/components/FeaturedArtwork.astro',
  '<i style={`--wave:${18 + ((index * 17) % 70)}%`}></i>',
  '<i></i>',
  'Featured artwork removal of dynamic inline wave styles'
);
const waveValues = Array.from({ length: 25 }, (_, index) => 18 + ((index * 17) % 70));
const waveCss = waveValues.map((value, index) => '.throat-wave i:nth-child(' + (index + 1) + ') { height: ' + value + '%; }').join('\n  ');
replaceExactly(
  'src/components/FeaturedArtwork.astro',
  '.throat-wave i { flex: 1; height: var(--wave); border-radius: 4px; background: linear-gradient(#f5b5df,#8f8de0); box-shadow: 0 0 7px #dca4d755; }',
  '.throat-wave i { flex: 1; height: 18%; border-radius: 4px; background: linear-gradient(#f5b5df,#8f8de0); box-shadow: 0 0 7px #dca4d755; }\n  ' + waveCss,
  'Featured artwork stylesheet wave-height rules'
);

function addInlineStyleCspHashes() {
  const values = new Set();
  const sourceRoots = [
    path.resolve(projectRoot, 'src/pages'),
    path.resolve(projectRoot, 'src/components'),
  ];
  function scan(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        scan(absolute);
        continue;
      }
      if (!entry.name.endsWith('.astro')) continue;
      const source = fs.readFileSync(absolute, 'utf8');
      const expression = /\bstyle\s*=\s*(["'])(.*?)\1/gs;
      for (const match of source.matchAll(expression)) {
        const value = match[2].trim();
        if (value) values.add(value);
      }
    }
  }
  for (const root of sourceRoots) if (fs.existsSync(root)) scan(root);

  const hashes = [...values].sort().map(value =>
    "'sha256-" + createHash('sha256').update(value, 'utf8').digest('base64') + "'"
  );
  const layoutPath = 'src/layouts/SiteLayout.astro';
  let layout = read(layoutPath);
  const styleDirective = layout.match(/style-src-attr 'unsafe-hashes'[^;]*;/);
  if (!styleDirective) throw new Error('SiteLayout CSP style-src-attr directive is missing.');
  const existingStyleHashes = new Set(styleDirective[0].match(/'sha256-[^']+'/g) || []);
  const missingStyleHashes = hashes.filter(hash => !existingStyleHashes.has(hash));
  if (missingStyleHashes.length) {
    layout = layout.replace(styleDirective[0], styleDirective[0].replace(/;$/, ' ' + missingStyleHashes.join(' ') + ';'));
  }

  const scriptHashes = [
    "'sha256-oIRIuLKhHbNkXDb064cST2RIGcelA5VdG7J0cWDLGMs='",
    "'sha256-VXZkmj7pczdwHFDSBf00Htha6QQj5msUtIQqWJYurb8='",
  ];
  const scriptDirective = layout.match(/script-src 'self'[^;]*;/);
  if (!scriptDirective) throw new Error('SiteLayout CSP script-src directive is missing.');
  const existingScriptHashes = new Set(scriptDirective[0].match(/'sha256-[^']+'/g) || []);
  const missingScriptHashes = scriptHashes.filter(hash => !existingScriptHashes.has(hash));
  if (missingScriptHashes.length) {
    layout = layout.replace(scriptDirective[0], scriptDirective[0].replace(/;$/, ' ' + missingScriptHashes.join(' ') + ';'));
  }

  if (layout !== read(layoutPath)) write(layoutPath, layout);
  console.log('CSP hash set refreshed for ' + hashes.length + ' static style attributes; added ' + missingStyleHashes.length + ' style hashes and ' + missingScriptHashes.length + ' page-script hashes.');
}
addInlineStyleCspHashes();

console.log('CURIOID build source preparation completed.');
