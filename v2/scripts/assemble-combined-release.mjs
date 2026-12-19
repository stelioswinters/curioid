import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const repoRoot = path.resolve('..');
const outputDir = path.resolve('dist');
const inventoryDir = path.resolve('src/data/experiences');
const EXCLUDED_ROOT_ENTRIES = new Set([
  '.git', '.github', 'v2', 'node_modules', 'dist', 'coverage', 'artifacts',
  'README.md', '.gitignore', 'package.json', 'package-lock.json', 'release-audit.json', 'legacy-reference',
]);
const EXCLUDED_FILES = new Set(['service-worker-current.js']);

const EXPLICIT_FILE_RECONCILIATIONS = new Map([
  ['apps/duo/duo-word-games.js', {
    sourceGitBlobSha: '9762b72d27ecf62fc686389c932e1dd8f847d55c',
    replacements: [
      {
        from: "new URL('apps/audio/vocal-lexicon.js', global.document.baseURI).href",
        to: "new URL('../../apps/audio/vocal-lexicon.js', global.document.baseURI).href",
      },
      {
        from: "const script = global.document.createElement('script');",
        to: "const script = global.document.createElement('script');\n      global.CURIOID_PROJECT_ASSET_BASE_URL = new URL('../../', global.document.baseURI).href;",
      },
    ],
  }],
]);

function gitBlobSha(bytes) {
  return createHash('sha1')
    .update(Buffer.from('blob ' + bytes.length + '\0'))
    .update(bytes)
    .digest('hex');
}

async function matchesExplicitReconciliation(file, target, policies) {
  const policy = policies.get(file.target);
  if (!policy) return false;
  const sourceBytes = await readFile(file.source);
  if (gitBlobSha(sourceBytes) !== policy.sourceGitBlobSha) return false;
  let expected = sourceBytes.toString('utf8');
  for (const replacement of policy.replacements) {
    const occurrences = expected.split(replacement.from).length - 1;
    if (occurrences !== 1) return false;
    expected = expected.replace(replacement.from, replacement.to);
  }
  const actualBytes = await readFile(target);
  return actualBytes.equals(Buffer.from(expected, 'utf8'));
}

function assertSafeRelativePath(value, label) {
  if (typeof value !== 'string' || !value || path.isAbsolute(value)) {
    throw new Error(label + ' must be a non-empty relative path.');
  }
  const normalized = value.replaceAll('\\', '/');
  if (normalized.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error(label + ' contains an unsafe path segment: ' + value);
  }
  return normalized;
}

async function collectExperienceRoutes(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const routes = new Set();
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const records = JSON.parse(await readFile(path.join(directory, entry.name), 'utf8'));
    if (!Array.isArray(records)) throw new Error('Experience inventory ' + entry.name + ' is not an array.');
    for (const experience of records) {
      if (!experience || !experience.legacyPath) continue;
      routes.add(assertSafeRelativePath(experience.legacyPath, 'legacyPath for ' + experience.id));
    }
  }
  return [...routes].sort();
}

async function collectLegacyFiles(sourceRoot) {
  const files = [];
  async function walk(directory, relativeDirectory = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const relative = relativeDirectory ? relativeDirectory + '/' + entry.name : entry.name;
      if (!relativeDirectory && EXCLUDED_ROOT_ENTRIES.has(entry.name)) continue;
      if (entry.isDirectory()) {
        await walk(path.join(directory, entry.name), relative);
      } else if (entry.isFile() && !EXCLUDED_FILES.has(entry.name)) {
        if (relative === 'index.html') files.push({ source: path.join(sourceRoot, relative), target: 'original.html' });
        else files.push({ source: path.join(sourceRoot, relative), target: relative });
      }
    }
  }
  await walk(sourceRoot);
  return files.sort((a, b) => a.target.localeCompare(b.target));
}

async function sameBytes(first, second) {
  const pair = await Promise.all([readFile(first), readFile(second)]);
  return pair[0].equals(pair[1]);
}

export async function assembleCombinedRelease({
  legacyRoot = repoRoot,
  destination = outputDir,
  inventoryDirectory = inventoryDir,
  explicitReconciliations = EXPLICIT_FILE_RECONCILIATIONS,
} = {}) {
  const newIndex = path.join(destination, 'index.html');
  const newWorker = path.join(destination, 'service-worker-current.js');
  const previousIndex = path.join(legacyRoot, 'index.html');

  for (const pair of [[newIndex, 'new 2.0 homepage'], [newWorker, '2.0 service worker'], [previousIndex, 'legacy homepage']]) {
    const details = await stat(pair[0]).catch(() => null);
    if (!details || !details.isFile()) throw new Error('Combined release is missing ' + pair[1] + ': ' + pair[0]);
  }

  const routes = await collectExperienceRoutes(inventoryDirectory);
  const missingRoutes = [];
  for (const route of routes) {
    const details = await stat(path.join(legacyRoot, route)).catch(() => null);
    if (!details || !details.isFile()) missingRoutes.push(route);
  }
  if (missingRoutes.length) {
    throw new Error('Combined release is missing catalogue legacy route(s): ' + missingRoutes.join(', '));
  }

  const files = await collectLegacyFiles(legacyRoot);
  const conflicts = [];
  const reconciledPaths = new Set();
  for (const file of files) {
    const target = path.join(destination, file.target);
    const existing = await stat(target).catch(() => null);
    if (existing && existing.isFile() && !(await sameBytes(file.source, target))) {
      if (await matchesExplicitReconciliation(file, target, explicitReconciliations)) reconciledPaths.add(file.target);
      else conflicts.push(file.target);
    } else if (existing && !existing.isFile()) {
      conflicts.push(file.target + ' (target is not a file)');
    }
  }
  if (conflicts.length) {
    throw new Error('Combined release file collisions require explicit reconciliation: ' + conflicts.join(', '));
  }

  let copied = 0, identical = 0, reconciled = 0;
  for (const file of files) {
    const target = path.join(destination, file.target);
    const existing = await stat(target).catch(() => null);
    if (existing && existing.isFile()) {
      if (reconciledPaths.has(file.target)) reconciled++;
      else if (await sameBytes(file.source, target)) identical++;
      else throw new Error('A preflight-approved release file changed before assembly: ' + file.target);
      continue;
    }
    await mkdir(path.dirname(target), { recursive: true });
    await cp(file.source, target, { errorOnExist: true, force: false });
    copied++;
  }

  const newHomeBytes = await readFile(newIndex);
  const originalHomeBytes = await readFile(path.join(destination, 'original.html'));
  if (newHomeBytes.equals(originalHomeBytes)) {
    throw new Error('New index.html and preserved original.html are unexpectedly identical.');
  }
  for (const route of routes) {
    const routePath = await stat(path.join(destination, route));
    if (!routePath.isFile()) throw new Error('A catalogue route was not copied: ' + route);
  }

  const result = Object.freeze({
    output: destination,
    catalogueRoutes: routes.length,
    routes,
    copied,
    identical,
    reconciled,
    originalHomepage: 'original.html',
    newHomepage: 'index.html',
    serviceWorker: 'service-worker-current.js',
  });
  console.log('Combined CURIOID release assembly passed:', JSON.stringify(result, null, 2));
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  await assembleCombinedRelease();
}