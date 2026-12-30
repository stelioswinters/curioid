#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(process.argv[2] || 'website/v2');
const scriptRoot = path.dirname(fileURLToPath(import.meta.url));
const bundlePath = path.join(scriptRoot, 'assets', 'mirrormind.html.br.b64');
const required = (file, label) => {
  if (!fs.existsSync(file)) throw new Error('Missing ' + label + ': ' + file);
};
required(path.join(projectRoot, 'package.json'), 'CURIOID package metadata');
required(bundlePath, 'Mirrormind source bundle');

const packageJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const version = String(packageJson.version || '0.0.0');
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid CURIOID package version for Mirrormind asset pinning.');
let source = zlib.brotliDecompressSync(Buffer.from(fs.readFileSync(bundlePath, 'utf8').trim(), 'base64')).toString('utf8');
const logOpeningTag = source.match(/<([a-z][\w:-]*)\b(?=[^>]*\bid=["']log["'])[^>]*>/i)?.[0];
if (!logOpeningTag) throw new Error('MIRRORMIND conversation log element #log is missing.');
let accessibleLogTag = logOpeningTag;
const tabindexMatch = accessibleLogTag.match(/\btabindex\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
const currentTabindex = tabindexMatch ? (tabindexMatch[1] ?? tabindexMatch[2] ?? tabindexMatch[3]) : null;
if (currentTabindex === '-1') {
  accessibleLogTag = accessibleLogTag.replace(tabindexMatch[0], 'tabindex="0"');
} else if (!tabindexMatch) {
  accessibleLogTag = accessibleLogTag.replace(/>$/, ' tabindex="0">');
}
if (!/\brole\s*=/i.test(accessibleLogTag)) accessibleLogTag = accessibleLogTag.replace(/>$/, ' role="log">');
if (!/\baria-label\s*=/i.test(accessibleLogTag)) accessibleLogTag = accessibleLogTag.replace(/>$/, ' aria-label="MIRRORMIND conversation log">');
source = source.replace(logOpeningTag, accessibleLogTag);
if (!/\bid=["']log["']/i.test(accessibleLogTag) || !/\btabindex\s*=\s*["']0["']/i.test(accessibleLogTag)) {
  throw new Error('MIRRORMIND conversation log is not keyboard focusable.');
}
const styleMatches = [...source.matchAll(/<style>([\s\S]*?)<\/style>/gi)];
const scriptMatches = [...source.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
if (styleMatches.length !== 1 || scriptMatches.length !== 1) {
  throw new Error('Mirrormind bundle must contain exactly one inline style block and one executable script block.');
}
let css = styleMatches[0][1].trim() + '\n';
css += '\n#log:focus-visible { outline: 2px solid #d6ff69; outline-offset: 3px; }\n';
css += '\n.mirrormind-a11y-heading { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); clip-path: inset(50%); white-space: nowrap; border: 0; }\n';
const js = scriptMatches[0][1].trim() + '\n';
if (!js.includes('const WORKER_SRC') || !js.includes('new Worker(workerUrl)')) {
  throw new Error('Mirrormind local worker engine is missing or malformed.');
}
if (/https?:\/\//i.test(js) || /\bfetch\s*\(/.test(js) || /WebSocket/.test(js)) {
  throw new Error('Mirrormind unexpectedly contains a network client; this experiment must remain local-only.');
}

const repoRoot = path.resolve(projectRoot, '../..');
const publicRoot = path.join(projectRoot, 'public');
const pageDir = path.join(projectRoot, 'src/pages/apps/mirrormind');
const dataDir = path.join(projectRoot, 'src/data/experiences');
fs.mkdirSync(publicRoot, { recursive: true });
fs.mkdirSync(pageDir, { recursive: true });
fs.writeFileSync(path.join(publicRoot, 'mirrormind.css'), css, 'utf8');
fs.writeFileSync(path.join(publicRoot, 'mirrormind.js'), js, 'utf8');

let page = source
  .replace(styleMatches[0][0], '<link rel="stylesheet" href="/curioid/mirrormind.css?v=' + version + '">')
  .replace(scriptMatches[0][0], '<script is:inline src="/curioid/mirrormind.js?v=' + version + '" defer></script>');
page = page.replace('<title>MIRRORMIND · CURIOID</title>', '<title>MIRRORMIND · CURIOID</title>');
const mainOpeningTag = page.match(/<main\b[^>]*>/i)?.[0];
if (mainOpeningTag) {
  if (!page.includes('<h1 class="mirrormind-a11y-heading">MIRRORMIND</h1>')) {
    const accessibleMainTag = /\baria-label\s*=|\baria-labelledby\s*=/.test(mainOpeningTag)
      ? mainOpeningTag
      : mainOpeningTag.replace(/>$/, ' aria-label="MIRRORMIND experience">');
    page = page.replace(mainOpeningTag,
      accessibleMainTag + '\n<h1 class="mirrormind-a11y-heading">MIRRORMIND</h1>');
  }
} else {
  const bodyOpeningTag = page.match(/<body\b[^>]*>/i)?.[0];
  if (!bodyOpeningTag) throw new Error('MIRRORMIND page source has no body element for its main landmark.');
  page = page.replace(bodyOpeningTag,
    bodyOpeningTag + '\n<main id="mirrormind-main" aria-label="MIRRORMIND experience">\n' +
    '<h1 class="mirrormind-a11y-heading">MIRRORMIND</h1>');
  page = page.replace(/<\/body>/i, '</main>\n</body>');
}
function parseHtmlAttributes(openingTag) {
  const attributes = {};
  const head = openingTag.match(/^<\s*[a-z][\w:-]*/i)?.[0] || '';
  const remainder = openingTag.slice(head.length).replace(/\/?>$/, '');
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of remainder.matchAll(pattern)) {
    attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attributes;
}
function locatePromptComposer(html) {
  const voidTags = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  const rawTextTags = new Set(['script','style','textarea','title']);
  const stack = [];
  let prompt = null;
  const labels = [];
  let index = 0;
  const lowerHtml = html.toLowerCase();
  while (index < html.length) {
    const left = html.indexOf('<', index);
    if (left < 0) break;
    if (html.startsWith('<!--', left)) {
      const commentEnd = html.indexOf('-->', left + 4);
      index = commentEnd < 0 ? html.length : commentEnd + 3;
      continue;
    }
    let quote = '';
    let right = left + 1;
    for (; right < html.length; right++) {
      const character = html[right];
      if (quote) {
        if (character === quote) quote = '';
      } else if (character === '"' || character === "'") {
        quote = character;
      } else if (character === '>') {
        break;
      }
    }
    if (right >= html.length) break;
    const token = html.slice(left, right + 1);
    if (/^<!|^<\?/.test(token)) {
      index = right + 1;
      continue;
    }
    const closing = token.match(/^<\s*\/\s*([a-z][\w:-]*)/i);
    if (closing) {
      const tag = closing[1].toLowerCase();
      for (let cursor = stack.length - 1; cursor >= 0; cursor--) {
        if (stack[cursor].tag === tag) {
          stack.length = cursor;
          break;
        }
      }
      index = right + 1;
      continue;
    }
    const opening = token.match(/^<\s*([a-z][\w:-]*)/i);
    if (!opening) {
      index = right + 1;
      continue;
    }
    const tag = opening[1].toLowerCase();
    const node = {
      tag,
      start: left,
      end: right + 1,
      openingTag: token,
      attrs: parseHtmlAttributes(token),
      parent: stack.length ? stack[stack.length - 1] : null
    };
    if (node.attrs.id === 'promptInput') prompt = node;
    if (tag === 'label' && node.attrs.for === 'promptInput') labels.push(node);
    const selfClosing = /\/\s*>$/.test(token) || voidTags.has(tag);
    if (!selfClosing) stack.push(node);
    index = right + 1;
    if (!selfClosing && rawTextTags.has(tag)) {
      const closingStart = lowerHtml.indexOf('</' + tag, index);
      if (closingStart >= 0) index = closingStart;
    }
  }
  if (!prompt) throw new Error('MIRRORMIND prompt input #promptInput was not found for its accessibility landmark.');
  const ancestors = node => {
    const result = [];
    for (let current = node; current; current = current.parent) result.push(current);
    return result;
  };
  const promptAncestors = ancestors(prompt);
  const labelAncestors = labels.map(ancestors);
  const candidates = promptAncestors.filter(node => ['div','form','section','fieldset','footer','article'].includes(node.tag));
  const commonContainer = candidates.find(node => labelAncestors.every(chain => chain.includes(node))) || candidates[0];
  if (!commonContainer) throw new Error('Could not locate a semantic container for the MIRRORMIND prompt composer.');
  return commonContainer;
}
const promptContainer = locatePromptComposer(page);
console.log('MIRRORMIND composer region selected: <' + promptContainer.tag + '> (' + (promptContainer.attrs.id || 'no id') + ').');
let accessiblePromptContainerTag = promptContainer.openingTag;
if (/\brole\s*=/i.test(accessiblePromptContainerTag)) {
  accessiblePromptContainerTag = accessiblePromptContainerTag.replace(/\brole\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, 'role="region"');
} else {
  accessiblePromptContainerTag = accessiblePromptContainerTag.replace(/>$/, ' role="region">');
}
if (/\baria-label\s*=/i.test(accessiblePromptContainerTag)) {
  accessiblePromptContainerTag = accessiblePromptContainerTag.replace(/\baria-label\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, 'aria-label="MIRRORMIND message composer"');
} else {
  accessiblePromptContainerTag = accessiblePromptContainerTag.replace(/>$/, ' aria-label="MIRRORMIND message composer">');
}
page = page.slice(0, promptContainer.start) + accessiblePromptContainerTag + page.slice(promptContainer.end);
const mainAndHeadingPresent = /<main\b[^>]*>/i.test(page) &&
  /<h1 class="mirrormind-a11y-heading">MIRRORMIND<\/h1>/i.test(page);
const composerRegionPattern = /<([a-z][\w:-]*)\b(?=[^>]*\brole=["']region["'])(?=[^>]*\baria-label=["']MIRRORMIND message composer["'])[^>]*>/i;
const composerRegionPresent = composerRegionPattern.test(page);
if (!mainAndHeadingPresent || !composerRegionPresent || !/\bid=["']promptInput["']/i.test(page)) {
  throw new Error('MIRRORMIND accessibility markup incomplete: mainAndHeading=' + mainAndHeadingPresent +
    '; composerRegion=' + composerRegionPresent + '; promptInput=' + /\bid=["']promptInput["']/i.test(page) + '.');
}
if (!page.includes('tabindex=\"0\"') || !page.includes('MIRRORMIND conversation log')) {
  throw new Error('MIRRORMIND conversation log accessibility attributes are missing from the generated page.');
}
if (!page.includes('LOCAL SIMULATION · MEMORY AND AFFECT ARE MODELED')) {
  throw new Error('Mirrormind reality note is missing from the source bundle.');
}
if (!page.includes("worker-src 'self' blob:")) {
  throw new Error('Mirrormind local Blob worker is not covered by its restrictive CSP.');
}
page = page.replace('</head>',
  '  <meta name="theme-color" content="#050608">\n' +
  '  <meta name="curioid-release" content="v' + version + '">\n' +
  '  <link rel="icon" href="/curioid/curioid-icon.svg" type="image/svg+xml">\n' +
  '</head>');
fs.writeFileSync(path.join(pageDir, 'index.astro'), page, 'utf8');

const files = fs.readdirSync(dataDir).filter(name => name.endsWith('.json')).sort();
const catalogue = [];
for (const filename of files) {
  const filePath = path.join(dataDir, filename);
  const rows = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('Experience catalogue must be an array: ' + filename);
  for (const record of rows) catalogue.push({ filePath, rows, record });
}
const existing = catalogue.find(item => item.record.id === 'mirrormind');
const prototype = catalogue.find(item => ['gravity-garden', 'impossible-objects', 'kineta-hyperion'].includes(item.record.id));
if (!existing && !prototype) throw new Error('Could not find a Web Experiments prototype to extend with Mirrormind.');
const target = existing || prototype;
const entry = JSON.parse(JSON.stringify(existing ? existing.record : prototype.record));
const oldId = existing ? 'mirrormind' : String(entry.id || 'gravity-garden');
entry.id = 'mirrormind';
entry.title = 'MIRRORMIND';
entry.description = 'A local mind simulation that listens, remembers and models affect through pattern retrieval. Its first-person claims are part of the experience, not proof of consciousness.';
entry.v2Path = 'apps/mirrormind/';
for (const key of ['slug', 'appId', 'experienceId']) if (Object.hasOwn(entry, key)) entry[key] = 'mirrormind';
for (const key of ['path', 'route', 'href', 'url', 'legacyPath', 'legacyRoute']) {
  if (typeof entry[key] === 'string' && (entry[key].includes(oldId) || entry[key].includes('gravity-garden'))) {
    entry[key] = entry[key].replaceAll(oldId, 'mirrormind').replaceAll('gravity-garden', 'mirrormind');
  }
}
if (typeof entry.category === 'string') {
  entry.category = /web[- ]experiments/i.test(entry.category) ? entry.category : 'web-experiments';
}
if (Array.isArray(entry.categories)) entry.categories = ['web-experiments'];
if (Array.isArray(entry.crossListedCategories)) entry.crossListedCategories = [];
for (const key of ['secondaryCategories', 'alsoCategories']) if (Array.isArray(entry[key])) entry[key] = [];
for (const key of ['intentCategories', 'intents']) if (Array.isArray(entry[key])) entry[key] = ['experiment'];
for (const key of ['intentCategory', 'primaryIntent']) if (typeof entry[key] === 'string') entry[key] = 'experiment';
for (const key of ['subcategory', 'subgroup', 'group']) if (typeof entry[key] === 'string') entry[key] = 'Interactive Systems';
for (const key of ['firstSessionMinutes', 'minutes', 'durationMinutes']) if (Object.hasOwn(entry, key)) entry[key] = 5;
for (const key of ['audio', 'audioRequirement']) if (typeof entry[key] === 'string') entry[key] = 'No sound needed';
for (const key of ['device', 'bestOn', 'screen']) if (typeof entry[key] === 'string') entry[key] = 'Any screen';
for (const key of ['level', 'difficulty', 'experienceLevel']) if (typeof entry[key] === 'string') entry[key] = 'Beginner friendly';
for (const key of ['controls', 'input']) if (typeof entry[key] === 'string') entry[key] = 'Keyboard or touch';
const terms = ['mirrormind', 'local ai', 'local mind', 'simulation', 'memory', 'recall', 'affect', 'emotion', 'uncanny', 'liminal', 'artificial intelligence', 'consciousness', 'pattern retrieval'];
for (const key of ['tags', 'keywords', 'searchTerms', 'hiddenKeywords']) {
  if (key === 'tags') entry[key] = ['interactive systems', ...terms];
  else if (Array.isArray(entry[key])) entry[key] = [...new Set([...entry[key], ...terms])];
  else if (typeof entry[key] === 'string') entry[key] = [...new Set([entry[key], ...terms])].join(' ');
}
if (typeof entry.search === 'string') entry.search = [...new Set([entry.search, ...terms])].join(' ');
if (typeof entry.intent === 'string') entry.intent = 'experiment';
if (existing) {
  existing.rows[existing.rows.findIndex(row => row.id === 'mirrormind')] = entry;
  fs.writeFileSync(existing.filePath, JSON.stringify(existing.rows, null, 2) + '\n', 'utf8');
  console.log('Updated existing Mirrormind catalogue entry.');
} else {
  target.rows.splice(target.rows.indexOf(target.record) + 1, 0, entry);
  fs.writeFileSync(target.filePath, JSON.stringify(target.rows, null, 2) + '\n', 'utf8');
  console.log('Added Mirrormind to ' + path.relative(projectRoot, target.filePath) + ' beside its Web Experiments peers.');
}

const presentationRolesPath = path.join(projectRoot, 'src/data/presentation-roles.json');
required(presentationRolesPath, 'canonical presentation-role registry');
const presentationRoles = JSON.parse(fs.readFileSync(presentationRolesPath, 'utf8'));
if (!presentationRoles || typeof presentationRoles.experienceRoles !== 'object' ||
    Array.isArray(presentationRoles.experienceRoles)) {
  throw new Error('Canonical presentation-role registry has an invalid experienceRoles object.');
}
const existingRole = presentationRoles.experienceRoles.mirrormind;
if (existingRole && existingRole !== 'standalone') {
  throw new Error('MIRRORMIND must use the standalone presentation role; found ' + existingRole + '.');
}
presentationRoles.experienceRoles.mirrormind = 'standalone';
const primaryIds = [...new Set([...catalogue.map(item => item.record.id), 'mirrormind'])];
const missingRoles = primaryIds.filter(id => !presentationRoles.experienceRoles[id]);
const extraRoles = Object.keys(presentationRoles.experienceRoles).filter(id => !primaryIds.includes(id));
if (missingRoles.length || extraRoles.length) {
  throw new Error('Presentation-role registry does not match the primary catalogue IDs; missing=' +
    missingRoles.join(',') + '; extra=' + extraRoles.join(',') + '.');
}
fs.writeFileSync(presentationRolesPath, JSON.stringify(presentationRoles, null, 2) + '\n', 'utf8');
console.log('Registered MIRRORMIND as standalone and verified all ' + primaryIds.length +
  ' primary experience roles.');

const cardDetailsPath = path.join(projectRoot, 'src/data/experience-card-details.json');
required(cardDetailsPath, 'visitor-friendly experience card detail registry');
const cardDetails = JSON.parse(fs.readFileSync(cardDetailsPath, 'utf8'));
if (!cardDetails || !cardDetails.experiences || typeof cardDetails.experiences !== 'object' ||
    Array.isArray(cardDetails.experiences)) {
  throw new Error('Experience card details registry has an invalid experiences object.');
}
const mirrormindCard = {
  shortDescription: 'Explore a local mind simulation that listens, retrieves memories and models affect through an uncanny first-person voice.',
  firstSession: '5-10 min',
  level: 'Beginner friendly',
  device: 'Any screen',
  controls: 'Keyboard or touch',
  audio: 'No sound needed',
  subgroup: 'Interactive Systems',
  tags: ['local AI', 'memory', 'affect', 'liminal', 'simulation']
};
const oldCard = cardDetails.experiences.mirrormind;
if (oldCard && oldCard.shortDescription !== mirrormindCard.shortDescription) {
  console.log('Refreshing existing MIRRORMIND visitor card details.');
}
cardDetails.experiences.mirrormind = mirrormindCard;
const missingCardDetails = primaryIds.filter(id => !cardDetails.experiences[id]);
const extraCardDetails = Object.keys(cardDetails.experiences).filter(id => !primaryIds.includes(id));
if (missingCardDetails.length || extraCardDetails.length) {
  throw new Error('Experience card details do not match primary catalogue IDs; missing=' +
    missingCardDetails.join(',') + '; extra=' + extraCardDetails.join(',') + '.');
}
fs.writeFileSync(cardDetailsPath, JSON.stringify(cardDetails, null, 2) + '\n', 'utf8');
console.log('Registered visitor-friendly MIRRORMIND card details and verified all ' +
  primaryIds.length + ' primary experiences.');

// Keep the build, sitemap, thumbnails, live route audit and Health Check aligned
// with the growing catalogue instead of embedding yesterday's fixed app count.
function patchOnce(relativePath, before, after, label) {
  const filePath = path.join(repoRoot, relativePath);
  required(filePath, label + ' build guard');
  const current = fs.readFileSync(filePath, 'utf8');
  if (current.includes(after)) {
    console.log('Already dynamic: ' + label);
    return;
  }
  const count = current.split(before).length - 1;
  if (count !== 1) throw new Error(label + ': expected one known guard, found ' + count);
  fs.writeFileSync(filePath, current.replace(before, after), 'utf8');
  console.log('Updated dynamic catalogue guard: ' + label);
}

patchOnce('.github/scripts/prepare-curioid-build.mjs',
  'if (generatedCount !== routes.size + pageRoutes.length || generatedCount !== 60) {',
  'if (generatedCount !== routes.size + pageRoutes.length) {',
  'sitemap URL total');

patchOnce('.github/scripts/generate-app-thumbnails.mjs',
  "assert.equal(experiences.length, 58, `Expected 58 canonical experiences, found ${experiences.length}`);",
  "assert.ok(experiences.length > 0, 'At least one canonical experience is required for thumbnail generation.');",
  'thumbnail capture catalogue size');

patchOnce('.github/scripts/live-app-entry-audit.mjs',
  "if (!Array.isArray(manifest) || manifest.length !== 58) throw new Error('Expected 58 app entries; got ' + (Array.isArray(manifest) ? manifest.length : 'non-array'));",
  "if (!Array.isArray(manifest) || manifest.length === 0) throw new Error('Expected a non-empty app manifest; got ' + (Array.isArray(manifest) ? manifest.length : 'non-array'));",
  'live app manifest size');
patchOnce('.github/scripts/live-app-entry-audit.mjs',
  'expectedCatalogueApps: 58, catalogueAppsTested: catalogueCount,',
  'expectedCatalogueApps: catalogueCount, catalogueAppsTested: catalogueCount,',
  'live audit expected app count');
{
  const auditPath = path.join(repoRoot, '.github/scripts/live-app-entry-audit.mjs');
  required(auditPath, 'live app audit');
  const audit = fs.readFileSync(auditPath, 'utf8');
  if (!audit.includes("report.catalogueAppsTested + ' / ' + report.expectedCatalogueApps + '")) {
    throw new Error('Live app audit summary must display its dynamically detected catalogue count.');
  }
  console.log('Verified dynamic live audit summary count.');
}
patchOnce('.github/scripts/live-app-entry-audit.mjs',
  'report.catalogueAppsTested !== 58 ||',
  'report.catalogueAppsTested !== report.expectedCatalogueApps ||',
  'live audit final catalogue assertion');

patchOnce('.github/scripts/fix-health-check-catalogue-identity.mjs',
  "getAttribute('data-catalogue-count') || 58)",
  "getAttribute('data-catalogue-count') || 59)",
  'Health Check unique app baseline');

const writtenPage = fs.readFileSync(path.join(pageDir, 'index.astro'), 'utf8');
if (!writtenPage.includes('/curioid/mirrormind.js?v=' + version) || !writtenPage.includes('/curioid/mirrormind.css?v=' + version)) {
  throw new Error('Mirrormind route is not pinned to its local external assets.');
}
console.log('Integrated MIRRORMIND as an EXPERIMENT at apps/mirrormind/; local CSS/JS only, strict CSP, version ' + version + '.');
