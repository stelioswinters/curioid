import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import {
  CURIOID_LEGACY_DATABASES,
  CURIOID_LEGACY_LOCAL_STORAGE_KEYS,
  CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS,
} from '../src/lib/storage/legacy-readers.ts';

const repositoryRoot = resolve(process.cwd(), '..');
const sourceRoots = ['apps', 'assets', 'hypnograft', 'runtime'];
const sourceExtensions = new Set(['.html', '.js', '.mjs']);
const ignoredDirectories = new Set(['.git', 'node_modules', 'dist', 'coverage', '.astro']);
const files = new Set();

async function collectSourceFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') return;
    throw error;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await collectSourceFiles(join(directory, entry.name));
    } else if (entry.isFile() && sourceExtensions.has(extname(entry.name).toLowerCase())) {
      files.add(join(directory, entry.name));
    }
  }
}

for (const directory of sourceRoots) await collectSourceFiles(join(repositoryRoot, directory));
for (const entry of await readdir(repositoryRoot, { withFileTypes: true })) {
  if (entry.isFile() && sourceExtensions.has(extname(entry.name).toLowerCase())) {
    files.add(join(repositoryRoot, entry.name));
  }
}

const exactKeys = new Set(CURIOID_LEGACY_LOCAL_STORAGE_KEYS);
const excludedKeys = new Map([
  ['curioid-exchange-sync', 'Transient cross-tab invalidation signal; not user data.'],
  ['curioid.doors98.curioapp-trusted-publishers.v1', 'Publisher trust decisions are security capabilities and must never migrate as ordinary app data.'],
  ['curioid-system-restore-journal-v1', 'In-progress restore transaction marker; resolve it with the original backup recovery workflow and never import it as app data.'],
  ['curioid-app-package-connect-epochs-v1', 'App-sharing security epochs revoke old grants; users must re-authorize sharing after reinstall or restore.'],
  ['curioid-app-package-connect-enabled-v1', 'App-to-app Connect grants are security permissions and must be explicitly re-authorized, not restored as ordinary data.'],
  ['curioid-app-package-connect-fields-v1', 'Field-level Connect permissions control private data disclosure and must be explicitly re-authorized after restore.'],
  ['duo-qa-probe', 'Temporary DUO diagnostics probe written and removed in the same health check.'],
  ['df-test', 'Temporary HYPNOGRAFT diagnostics probe written and removed in the same health check.'],
  ['df-studio-test', 'Temporary HYPNOGRAFT diagnostics probe written and removed in the same health check.'],
]);
const dynamicPatterns = CURIOID_LEGACY_LOCAL_STORAGE_KEY_PATTERNS.map(item => ({
  owner: item.ownerAppId,
  pattern: item.pattern,
}));
const excludedPatterns = [
  {
    pattern: /^curioid:update-prompt:[a-z0-9._-]+:v2$/,
    reason: 'Cross-tab update-prompt lease; ephemeral release coordination, not user-owned app data.',
  },
  {
    pattern: /^curioid:active-release:[a-z0-9._-]+:v[12]$/,
    reason: 'Active-release epoch marker; operational compatibility state, not visitor content.',
  },
];
const observed = new Map();
const unresolvedArguments = [];
const uncovered = [];
const legacyDatabaseNames = new Set(CURIOID_LEGACY_DATABASES.map(item => item.databaseName));
// Current 2.1-owned database, intentionally separate from the legacy read-only inventory.
const currentDatabaseNames = new Set(['curioid-v2-storage-v1']);
const observedDatabaseOpens = new Map();
const excludedTemporaryDatabaseOpens = [];
const unresolvedDatabaseArguments = [];
const unclassifiedDatabaseOpens = [];
const dynamicDatabaseOpenClassifications = [
  {
    file: 'hypnograft/indexeddb-store.mjs',
    argument: 'databaseName',
    expectedOccurrences: 1,
    observedOccurrences: 0,
    owner: 'HYPNOGRAFT workspace databases',
    reason: 'The raw opener rejects every database name except the current and legacy HYPNOGRAFT constants before IndexedDB.open is called.',
    verify(source) {
      return source.includes('const HYPNOGRAFT_DATABASE_ALLOWLIST = new Set([HYPNOGRAFT_DB, HYPNOGRAFT_LEGACY_DB]);')
        && source.includes('if (!HYPNOGRAFT_DATABASE_ALLOWLIST.has(databaseName))');
    },
  },
  {
    file: 'runtime/diagnostics/health-check.js',
    argument: 'name',
    expectedOccurrences: 4,
    observedOccurrences: 0,
    owner: 'temporary Health Check probes',
    reason: 'Every dynamic name uses the private health-probe namespace and the disposable database is deleted during diagnostic cleanup.',
    verify(source) {
      const openCount = (source.match(/\bindexedDB\s*\.\s*open\s*\(\s*name\s*(?=,|\))/g) || []).length;
      const generatedNames = (source.match(/const name\s*=\s*\x60\$\{HEALTH_PROBE_PREFIX\}/g) || []).length;
      return source.includes("const HEALTH_PROBE_PREFIX = '__curioid_health_probe_';")
        && openCount === 4
        && generatedNames >= 3
        && source.includes('indexedDB.deleteDatabase(name)');
    },
  },
  {
    file: 'runtime/projects/projects-core.js',
    argument: 'name',
    expectedOccurrences: 2,
    observedOccurrences: 0,
    owner: 'full-system backup database allowlist',
    reason: 'The snapshot loop skips all discovered database names not present in OS_BACKUP_DATABASES before calling the snapshot opener.',
    matches(source, index) {
      const start = source.indexOf('function osOpenBackupDatabase');
      const end = source.indexOf('async function osSnapshotDatabase', start);
      return start >= 0 && end > start && index >= start && index < end && this.verify(source);
    },
    verify(source) {
      const start = source.indexOf('async function osCollectSystemBackup');
      const end = source.indexOf('async function osSaveVerifiedSystemSafetyBackupSnapshot', start);
      const section = start >= 0 && end > start ? source.slice(start, end) : '';
      return source.includes('const OS_BACKUP_DATABASES = new Set(')
        && /if\s*\(!database\.name\s*\|\|\s*!OS_BACKUP_DATABASES\.has\(database\.name\)\)\s*continue;/.test(section)
        && /osSnapshotDatabase\(database\.name,options\)/.test(section);
    },
  },
  {
    file: 'runtime/projects/projects-core.js',
    argument: 'name',
    expectedOccurrences: 1,
    observedOccurrences: 0,
    owner: 'read-only storage inventory',
    reason: 'The inspector opens only names returned by a browser inventory filtered through the fixed CURIOID_STORAGE_DATABASES map.',
    matches(source, index) {
      const start = source.indexOf('async function curioidInspectLocalStorage');
      const end = source.indexOf('async function curioidInspectBackupArtifacts', start);
      return start >= 0 && end > start && index >= start && index < end && this.verify(source);
    },
    verify(source) {
      const start = source.indexOf('async function curioidInspectLocalStorage');
      const end = source.indexOf('async function curioidInspectBackupArtifacts', start);
      const section = start >= 0 && end > start ? source.slice(start, end) : '';
      return /const known=databases\.filter\(item=>item\?\.name&&Object\.prototype\.hasOwnProperty\.call\(CURIOID_STORAGE_DATABASES,item\.name\)\)/.test(section)
        && /for \(const info of known\)/.test(section)
        && /openExisting\(info\.name,info\.version\)/.test(section);
    },
  },
];

function normalizeTemplate(value) {
  return value.replace(/\$\{[^}]+\}/g, 'sampleid');
}

function collectParameterNames(source) {
  const names = new Set();
  const patterns = [
    /\bfunction(?:\s+[\w$]+)?\s*\(([^)]*)\)/g,
    /\b(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/g,
    /\b(?:async\s*)?\(([^)]*)\)\s*=>/g,
    /\b(?:async\s+)?([A-Za-z_$][\w$]*)\s*=>/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const parameters = match[1] ?? '';
      for (const parameter of parameters.split(',')) {
        const name = parameter.trim().replace(/^\.\.\./, '').split(/[=?\s]/)[0];
        if (/^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
      }
    }
  }
  return names;
}

function resolveKeyArgument(argument, constants, parameterNames = new Set()) {
  const value = argument.trim();
  if (!value) return null;
  const quote = value[0];
  if (quote === "'" || quote === '"') {
    const end = value.indexOf(quote, 1);
    if (end < 0) return null;
    const suffix = value.slice(end + 1).trim();
    if (!suffix) return value.slice(1, end);
    if (suffix.startsWith('+')) return value.slice(1, end) + '${dynamic}';
    return null;
  }
  if (quote === '`') {
    const end = value.lastIndexOf('`');
    if (end <= 0) return null;
    const suffix = value.slice(end + 1).trim();
    if (!suffix) return value.slice(1, end);
    if (suffix.startsWith('+')) return value.slice(1, end) + '${dynamic}';
    return null;
  }
  if (value === 'key' || parameterNames.has(value)) return null;
  if (/^[A-Za-z_$][\w$]*$/.test(value)) return constants.get(value) ?? null;
  return null;
}

function sourceLine(source, index) {
  return source.slice(0, index).split('\n').length;
}

function recognized(key) {
  if (exactKeys.has(key) || excludedKeys.has(key)) return true;
  const sample = normalizeTemplate(key);
  return dynamicPatterns.some(({ pattern }) => pattern.test(sample))
    || excludedPatterns.some(({ pattern }) => pattern.test(sample));
}

for (const file of [...files].sort()) {
  const source = await readFile(file, 'utf8');
  const label = relative(repositoryRoot, file).replaceAll('\\', '/');
  const constants = new Map();
  const parameterNames = collectParameterNames(source);
  const declarationPattern = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(['"`])((?:\\.|[\s\S])*?)\2/g;
  for (const match of source.matchAll(declarationPattern)) constants.set(match[1], match[3]);

  const databaseOpenPattern = /\b(?:(?:window|self|globalThis)\s*\.\s*)?indexedDB\s*\.\s*open\s*\(\s*([^,\r\n)]+)/g;
  for (const match of source.matchAll(databaseOpenPattern)) {
    const databaseName = resolveKeyArgument(match[1], constants, parameterNames);
    if (databaseName === null || (typeof databaseName === 'string' && databaseName.includes('$' + '{dynamic}'))) {
      const argument = match[1].trim();
      const dynamicRule = dynamicDatabaseOpenClassifications.find(rule =>
        rule.file === label && rule.argument === argument && (rule.matches ? rule.matches(source, match.index) : rule.verify(source))
      );
      if (dynamicRule) {
        dynamicRule.observedOccurrences++;
        continue;
      }
      unresolvedDatabaseArguments.push({ file: label, line: sourceLine(source, match.index), argument: argument.slice(0, 100) });
      continue;
    }
    const normalizedDatabaseName = normalizeTemplate(databaseName).replace(/\$\{HEALTH_PROBE_PREFIX\}/g, '__curioid_health_probe_');
    if (/^__curioid_health_probe_[a-z0-9._-]+$/i.test(normalizedDatabaseName)) {
      excludedTemporaryDatabaseOpens.push({ file: label, line: sourceLine(source, match.index), reason: 'Explicitly temporary IndexedDB health-check probe; created and deleted inside the same diagnostic.' });
      continue;
    }
    const identity = label + ':' + normalizedDatabaseName;
    observedDatabaseOpens.set(identity, { file: label, line: sourceLine(source, match.index), databaseName: normalizedDatabaseName });
    if (!legacyDatabaseNames.has(normalizedDatabaseName) && !currentDatabaseNames.has(normalizedDatabaseName)) {
      unclassifiedDatabaseOpens.push({ file: label, line: sourceLine(source, match.index), databaseName: normalizedDatabaseName });
    }
  }
  const callPattern = /\b(?:window\s*\.\s*)?localStorage\s*\.\s*(?:getItem|setItem|removeItem)\s*\(\s*([^,\r\n)]+)/g;
  for (const match of source.matchAll(callPattern)) {
    const key = resolveKeyArgument(match[1], constants);
    if (key === null) {
      unresolvedArguments.push({ file: label, line: sourceLine(source, match.index), argument: match[1].trim().slice(0, 100) });
      continue;
    }
    const identity = label + ':' + key;
    observed.set(identity, { file: label, line: sourceLine(source, match.index), key });
    if (!recognized(key)) uncovered.push({ file: label, line: sourceLine(source, match.index), key });
  }
}

assert.deepEqual(uncovered, [], 'Legacy source contains persistent localStorage keys that are not in the exact-key inventory, a reviewed owner pattern, or the explicit non-portable exclusion list.');
for (const rule of dynamicDatabaseOpenClassifications) {
  assert.equal(
    rule.observedOccurrences,
    rule.expectedOccurrences,
    'Dynamic IndexedDB owner contract changed for ' + rule.file + ' (' + rule.owner + '). Reconcile the opener and its allowlist before updating this expected count.',
  );
}
assert.deepEqual(unresolvedDatabaseArguments, [], 'Legacy source contains an IndexedDB open argument without a verified owner and a bounded database-name guard.');
for (const rule of dynamicDatabaseOpenClassifications) {
  assert.equal(
    rule.observedOccurrences,
    rule.expectedOccurrences,
    'Dynamic IndexedDB owner contract changed for ' + rule.file + ' (' + rule.owner + '). Reconcile the opener and its allowlist before updating this expected count.',
  );
}
assert.deepEqual(unresolvedDatabaseArguments, [], 'Legacy source contains an IndexedDB open argument without a verified owner and a bounded database-name guard.');
assert.deepEqual(unclassifiedDatabaseOpens, [], 'Legacy source contains IndexedDB database names that are not classified in the legacy database descriptors. Add a source-backed descriptor or a clearly justified non-legacy exclusion.');
console.log('CURIOID legacy storage source audit passed:', JSON.stringify({
  sourceFiles: files.size,
  observedKeyUses: observed.size,
  distinctKeys: new Set([...observed.values()].map(item => item.key)).size,
  allowlistedExactKeys: exactKeys.size,
  boundedDynamicFamilies: dynamicPatterns.length,
  explicitNonPortableExclusions: [...excludedKeys.keys()],
  explicitNonPortablePatterns: excludedPatterns.map(item => item.reason),
  unresolvedComputedArguments: unresolvedArguments.length,
  legacyDatabaseDescriptors: CURIOID_LEGACY_DATABASES.length,
  currentOwnedIndexedDbNames: [...currentDatabaseNames],
  observedIndexedDbOpenSites: observedDatabaseOpens.size,
  distinctStaticIndexedDbNames: new Set([...observedDatabaseOpens.values()].map(item => item.databaseName)).size,
  excludedTemporaryIndexedDbOpenSites: excludedTemporaryDatabaseOpens.length,
  excludedTemporaryIndexedDbExamples: excludedTemporaryDatabaseOpens.slice(0, 8),
  unresolvedIndexedDbOpenArguments: unresolvedDatabaseArguments.length,
  guardedDynamicIndexedDbOpenSites: dynamicDatabaseOpenClassifications.map(({ file, owner, expectedOccurrences, observedOccurrences, reason }) => ({ file, owner, expectedOccurrences, observedOccurrences, reason })),
  guardedDynamicIndexedDbOpenSites: dynamicDatabaseOpenClassifications.map(({ file, owner, expectedOccurrences, observedOccurrences, reason }) => ({ file, owner, expectedOccurrences, observedOccurrences, reason })),
  unresolvedIndexedDbOpenExamples: unresolvedDatabaseArguments.slice(0, 12),
  descriptorsWithoutStaticOpen: CURIOID_LEGACY_DATABASES
    .filter(item => ![...observedDatabaseOpens.values()].some(entry => entry.databaseName === item.databaseName))
    .map(item => item.databaseName),
}));
 + '{dynamic}')) {
      const argument = match[1].trim();
      const dynamicRule = dynamicDatabaseOpenClassifications.find(rule =>
        rule.file === label && rule.argument === argument && (rule.matches ? rule.matches(source, match.index) : rule.verify(source))
      );
      if (dynamicRule) {
        dynamicRule.observedOccurrences++;
        continue;
      }
      unresolvedDatabaseArguments.push({ file: label, line: sourceLine(source, match.index), argument: argument.slice(0, 100) });
      continue;
    }
    const normalizedDatabaseName = normalizeTemplate(databaseName).replace(/\$\{HEALTH_PROBE_PREFIX\}/g, '__curioid_health_probe_');
    if (/^__curioid_health_probe_[a-z0-9._-]+$/i.test(normalizedDatabaseName)) {
      excludedTemporaryDatabaseOpens.push({ file: label, line: sourceLine(source, match.index), reason: 'Explicitly temporary IndexedDB health-check probe; created and deleted inside the same diagnostic.' });
      continue;
    }
    const identity = label + ':' + normalizedDatabaseName;
    observedDatabaseOpens.set(identity, { file: label, line: sourceLine(source, match.index), databaseName: normalizedDatabaseName });
    if (!legacyDatabaseNames.has(normalizedDatabaseName) && !currentDatabaseNames.has(normalizedDatabaseName)) {
      unclassifiedDatabaseOpens.push({ file: label, line: sourceLine(source, match.index), databaseName: normalizedDatabaseName });
    }
  }
  const callPattern = /\b(?:window\s*\.\s*)?localStorage\s*\.\s*(?:getItem|setItem|removeItem)\s*\(\s*([^,\r\n)]+)/g;
  for (const match of source.matchAll(callPattern)) {
    const key = resolveKeyArgument(match[1], constants);
    if (key === null) {
      unresolvedArguments.push({ file: label, line: sourceLine(source, match.index), argument: match[1].trim().slice(0, 100) });
      continue;
    }
    const identity = label + ':' + key;
    observed.set(identity, { file: label, line: sourceLine(source, match.index), key });
    if (!recognized(key)) uncovered.push({ file: label, line: sourceLine(source, match.index), key });
  }
}

assert.deepEqual(uncovered, [], 'Legacy source contains persistent localStorage keys that are not in the exact-key inventory, a reviewed owner pattern, or the explicit non-portable exclusion list.');
assert.deepEqual(unclassifiedDatabaseOpens, [], 'Legacy source contains IndexedDB database names that are not classified in the legacy database descriptors. Add a source-backed descriptor or a clearly justified non-legacy exclusion.');
console.log('CURIOID legacy storage source audit passed:', JSON.stringify({
  sourceFiles: files.size,
  observedKeyUses: observed.size,
  distinctKeys: new Set([...observed.values()].map(item => item.key)).size,
  allowlistedExactKeys: exactKeys.size,
  boundedDynamicFamilies: dynamicPatterns.length,
  explicitNonPortableExclusions: [...excludedKeys.keys()],
  explicitNonPortablePatterns: excludedPatterns.map(item => item.reason),
  unresolvedComputedArguments: unresolvedArguments.length,
  legacyDatabaseDescriptors: CURIOID_LEGACY_DATABASES.length,
  currentOwnedIndexedDbNames: [...currentDatabaseNames],
  observedIndexedDbOpenSites: observedDatabaseOpens.size,
  distinctStaticIndexedDbNames: new Set([...observedDatabaseOpens.values()].map(item => item.databaseName)).size,
  excludedTemporaryIndexedDbOpenSites: excludedTemporaryDatabaseOpens.length,
  excludedTemporaryIndexedDbExamples: excludedTemporaryDatabaseOpens.slice(0, 8),
  unresolvedIndexedDbOpenArguments: unresolvedDatabaseArguments.length,
  unresolvedIndexedDbOpenExamples: unresolvedDatabaseArguments.slice(0, 12),
  descriptorsWithoutStaticOpen: CURIOID_LEGACY_DATABASES
    .filter(item => ![...observedDatabaseOpens.values()].some(entry => entry.databaseName === item.databaseName))
    .map(item => item.databaseName),
}));
