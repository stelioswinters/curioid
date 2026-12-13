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
  for (const file of files) {
    const target = path.join(destination, file.target);
    const existing = await stat(target).catch(() => null);
    if (existing && existing.isFile() && !(await sameBytes(file.source, target))) conflicts.push(file.target);
    else if (existing && !existing.isFile()) conflicts.push(file.target + ' (target is not a file)');
  }
  if (conflicts.length) {
    throw new Error('Combined release file collisions require explicit reconciliation: ' + conflicts.join(', '));
  }

  let copied = 0, identical = 0;
  for (const file of files) {
    const target = path.join(destination, file.target);
    const existing = await stat(target).catch(() => null);
    if (existing && existing.isFile()) {
      identical++;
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