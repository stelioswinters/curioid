import assert from 'node:assert/strict';
import ts from 'typescript';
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

// TypeScript's binder gives each identifier its real lexical declaration. This
// avoids the previous file-wide-name heuristic, which could mistake a function
// parameter or a shadowed declaration for an unrelated literal key.
const javascriptFiles = [...files].filter(file => ['.js', '.mjs'].includes(extname(file).toLowerCase()));
const lexicalProgram = ts.createProgram(javascriptFiles, {
  allowJs: true,
  checkJs: false,
  noEmit: true,
  noResolve: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.Latest,
  module: ts.ModuleKind.ESNext,
});
const lexicalChecker = lexicalProgram.getTypeChecker();
const parsedSourceByPath = new Map(
  lexicalProgram.getSourceFiles().map(sourceFile => [resolve(sourceFile.fileName), sourceFile]),
);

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
    pattern: /^curioid:update-prompt:\/(?:[a-z0-9._-]+\/)*:v2$/,
    reason: 'Cross-tab update-prompt lease; ephemeral release coordination, not user-owned app data.',
  },
  {
    pattern: /^curioid:active-release:\/(?:[a-z0-9._-]+\/)*:v[12]$/,
    reason: 'Active-release epoch marker; operational compatibility state, not visitor content.',
  },
];
const observed = new Map();
const unresolvedArguments = [];
const sourceByFile = new Map();
const verifiedHelperKeyProofsByFile = new Map();
const uncovered = [];
const legacyDatabaseNames = new Set(CURIOID_LEGACY_DATABASES.map(item => item.databaseName));
// Current 2.1-owned database, intentionally separate from the legacy read-only inventory.
const currentDatabaseNames = new Set(['curioid-v2-storage-v1']);
const observedDatabaseOpens = new Map();
const excludedTemporaryDatabaseOpens = [];
let observedDuoQaProbeCalls = 0;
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

const VERIFIED_TEMPLATE_SAMPLES = new Map([
  // Stable CURIOID experience, package and folder identifiers.
  ['experienceId', 'sampleid'],
  ['id', 'sampleid'],
  ['parentId', 'sampleid'],
  ['appId', 'sampleapp'],
  ['folderId', 'samplefolder'],
  ['folder.id', 'samplefolder'],
  ['activeFolder', 'samplefolder'],
  // Owner/service/record key components are validated by the kernel before use.
  ['owner', 'sampleowner'],
  ['service', 'personal-items'],
  ['record.key', 'sampleowner::personal-items::sampleid'],
  ['change.key', 'sampleowner::personal-items::sampleid'],
  ['key', 'sampleowner::personal-items::sampleid'],
  // Finite source-owned Doors98 builders.
  ['setting', 'wallpaper'],
  ['sourceOnlyExtension', 'txt'],
  ['language.value', 'javascript'],
  // Disposable diagnostic database prefix; separately verified at its call site.
  ['HEALTH_PROBE_PREFIX', '__curioid_health_probe_'],
  ['CURIOID_RELEASE_SCOPE', '/curioid/'],
]);
const UNVERIFIED_DYNAMIC_TEMPLATE_VALUE = '!CURIOID_UNVERIFIED_DYNAMIC!';

function normalizeTemplate(value) {
  return value.replace(/\$\{([^}]+)\}/g, (_match, expression) => {
    const name = String(expression).replace(/\s+/g, '');
    return VERIFIED_TEMPLATE_SAMPLES.get(name) ?? UNVERIFIED_DYNAMIC_TEMPLATE_VALUE;
  });
}

assert.equal(
  normalizeTemplate('curioid-assistant-mode-v1:${experienceId}'),
  'curioid-assistant-mode-v1:sampleid',
  'Known experience-scoped keys must use their exact source-confirmed placeholder.',
);
assert.equal(
  normalizeTemplate('curioid-doors98-${setting}'),
  'curioid-doors98-wallpaper',
  'Doors98 settings must normalize only through the finite setting builder.',
);
assert.equal(
  normalizeTemplate('curioid-project-preferences-v2:${unreviewedIdentifier}'),
  'curioid-project-preferences-v2:' + UNVERIFIED_DYNAMIC_TEMPLATE_VALUE,
  'Unknown template identifiers must fail closed instead of inheriting a generic slug.',
);
assert.equal(
  normalizeTemplate('curioid-local-service-v1:${record.key}'),
  'curioid-local-service-v1:sampleowner::personal-items::sampleid',
  'A validated local-service record key must retain its complete owner/service/record boundary.',
);
assert.equal(
  normalizeTemplate('curioid-local-service-v1:${owner}::${service}::${id}'),
  'curioid-local-service-v1:sampleowner::personal-items::sampleid',
  'Validated owner, service and ID placeholders must retain their exact ordered fields.',
);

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


function describeDynamicStorageExpression(expression) {
  if (ts.isIdentifier(expression)) return '${' + expression.text + '}';
  if (ts.isPropertyAccessExpression(expression)
    && ts.isIdentifier(expression.expression)
    && ts.isIdentifier(expression.name)) {
    return '${' + expression.expression.text + '.' + expression.name.text + '}';
  }
  return '${dynamic}';
}

function resolveLexicalStorageKey(argument, checker, resolving = new Set()) {
  if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) return argument.text;
  if (ts.isTemplateExpression(argument)) {
    let value = argument.head.text;
    for (const span of argument.templateSpans) value += describeDynamicStorageExpression(span.expression) + span.literal.text;
    return value;
  }
  if (ts.isParenthesizedExpression(argument)) {
    return resolveLexicalStorageKey(argument.expression, checker, resolving);
  }
  if (ts.isAsExpression(argument) || ts.isTypeAssertionExpression(argument) || ts.isSatisfiesExpression(argument)) {
    return resolveLexicalStorageKey(argument.expression, checker, resolving);
  }
  if (ts.isBinaryExpression(argument) && argument.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = resolveLexicalStorageKey(argument.left, checker, resolving);
    const right = resolveLexicalStorageKey(argument.right, checker, resolving);
    if (left !== null && right !== null) return left + right;
    if (left !== null) return left + describeDynamicStorageExpression(argument.right);
    return null;
  }
  if (!ts.isIdentifier(argument)) return null;

  const symbol = checker.getSymbolAtLocation(argument);
  if (!symbol || resolving.has(symbol) || (symbol.flags & ts.SymbolFlags.Alias)) return null;
  const declaration = symbol.valueDeclaration;
  if (!declaration || !ts.isVariableDeclaration(declaration)
    || !ts.isIdentifier(declaration.name) || !declaration.initializer) return null;
  const declarationList = declaration.parent;
  if (!ts.isVariableDeclarationList(declarationList)
    || !(declarationList.flags & ts.NodeFlags.Const)) return null;

  const nextResolving = new Set(resolving);
  nextResolving.add(symbol);
  return resolveLexicalStorageKey(declaration.initializer, checker, nextResolving);
}

const TINY_GAME_BEST_KEY_DOMAIN = Object.freeze([
  'curioid-pocket-universe-best-v2',
  'curioid-ritual-best-chain-v4',
  'curioid-borrowed-gravity-best',
  'curioid-room-remembers-best',
  'curioid-moth-census-best',
].sort());

const STRANGE_ARCHIVE_COLLECTION_KEY_DOMAIN = Object.freeze([
  'curioid-atlas-claims-v1',
  'curioid-missing-minutes',
  'curioid-unreturned-doors',
].sort());

const FOOD_FOUNDRY_THEME_KEY_DOMAIN = Object.freeze([
  'curioid-nourish-os-theme-v1',
]);

const ECHONOISE_GUARDED_WRITE_KEY_DOMAIN = Object.freeze([
  'curioid-echonoise-state-v1',
  'curioid-echonoise-songbook-v1',
  'curioid-echonoise-lexicon-studies-v1',
].sort());

const ECHONOISE_WRITE_KEY_DOMAIN = Object.freeze([
  ...ECHONOISE_GUARDED_WRITE_KEY_DOMAIN,
  'curioid-echonoise-imported-sound-palettes-v1',
].sort());

const ECHONOISE_PREFERENCE_KEY_DOMAIN = Object.freeze([
  'curioid-echonoise-audio-preference-set-v1',
  'curioid-echonoise-master-muted-v1',
  'curioid-echonoise-master-volume-v1',
  'curioid-echonoise-theme-v1',
].sort());

const ECHONOISE_SESSION_ROLLBACK_KEY_DOMAIN = Object.freeze([
  'curioid-echonoise-state-v1',
]);

const DOORS98_APP_ID_KEY_DOMAIN = Object.freeze([
  'curioid-doors98-app-favorites-v1',
  'curioid-doors98-app-recent-v1',
].sort());

const DOORS98_DRIVE_FALLBACK_KEY_DOMAIN = Object.freeze([
  'curioid-doors98-files-v1',
  'curioid-doors98-recycle-v1',
].sort());

const DOORS98_CDRIVE_FILE_KEY_DOMAIN = Object.freeze([
  'curioid-doors98-files-v1',
]);

const DOORS98_STORED_LIST_KEY_DOMAIN = Object.freeze([
  'curioid-doors98-census-v1',
  'curioid-doors98-frequency-locks-v1',
  'curioid-doors98-lost-property-v1',
  'curioid-doors98-oracle-v1',
  'curioid-doors98-signal-post-v1',
  'curioid-doors98-time-log-v1',
  'curioid-doors98-weather-ledger-v1',
  'curioid-doors98-world-clocks-v1',
].sort());

const VISITOR_TOOLBOX_STORE_KEY_DOMAIN = Object.freeze([
  'curioid.toolbox.bookmarks.v1',
  'curioid.toolbox.drafts.v1',
  'curioid.toolbox.notes.v1',
  'curioid.toolbox.tasks.v1',
  'curioid.toolbox.tickets.v1',
].sort());

const VISITOR_TOOLBOX_WRITABLE_STORE_KEY_DOMAIN = Object.freeze([
  'curioid.toolbox.bookmarks.v1',
  'curioid.toolbox.drafts.v1',
  'curioid.toolbox.notes.v1',
  'curioid.toolbox.tasks.v1',
].sort());

const CURIOID_LOCAL_PREFERENCE_KEY_DOMAIN = Object.freeze([
  'curioid-shared-os-sounds-v1',
  'curioid-user-desktop-v1:${experienceId}',
].sort());

const SITE_SHORTCUT_KEY_DOMAIN = Object.freeze([
  'curioid-site-favorites-v1',
  'curioid-site-recents-v1',
].sort());

function isDirectLocalStorageMethodCall(node, parameterReference) {
  if (!ts.isCallExpression(node) || node.arguments[0] !== parameterReference
    || !ts.isPropertyAccessExpression(node.expression)
    || !['getItem', 'setItem', 'removeItem'].includes(node.expression.name.text)) return false;
  const receiver = node.expression.expression;
  const isDirectStorage = ts.isIdentifier(receiver) && receiver.text === 'localStorage';
  const isWindowStorage = ts.isPropertyAccessExpression(receiver)
    && receiver.name.text === 'localStorage'
    && ts.isIdentifier(receiver.expression)
    && ['window', 'self', 'globalThis'].includes(receiver.expression.text);
  return isDirectStorage || isWindowStorage;
}

function describeAllowedStorageParameterUse(node, sourceFile) {
  const parent = node.parent;
  if (ts.isCallExpression(parent)) {
    const argumentIndex = parent.arguments.indexOf(node);
    if (argumentIndex >= 0) {
      if (ts.isPropertyAccessExpression(parent.expression)) {
        return 'method:' + parent.expression.expression.getText(sourceFile) + '.' + parent.expression.name.text + ':' + argumentIndex;
      }
      if (ts.isIdentifier(parent.expression)) {
        return 'call:' + parent.expression.text + ':' + argumentIndex;
      }
    }
  }
  if (ts.isBinaryExpression(parent) && parent.left === node) {
    return 'compare:' + ts.SyntaxKind[parent.operatorToken.kind] + ':' + parent.right.getText(sourceFile);
  }
  if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) {
    return 'index:' + parent.expression.getText(sourceFile);
  }

  // A key can be used as the fallback value inside a template interpolation,
  // for example `${rules.label || key}`. Walk only transparent OR/nullish
  // fallback expressions so this does not whitelist arbitrary computations.
  let expression = node;
  let ancestor = parent;
  while (ancestor) {
    if (ts.isTemplateSpan(ancestor) && ancestor.expression === expression) {
      return 'template-interpolation';
    }
    if (ts.isParenthesizedExpression(ancestor) && ancestor.expression === expression) {
      expression = ancestor;
      ancestor = ancestor.parent;
      continue;
    }
    if (ts.isBinaryExpression(ancestor)
      && (ancestor.operatorToken.kind === ts.SyntaxKind.BarBarToken
        || ancestor.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
      && (ancestor.left === expression || ancestor.right === expression)) {
      expression = ancestor;
      ancestor = ancestor.parent;
      continue;
    }
    break;
  }
  return null;
}

const templateFallbackSource = ts.createSourceFile(
  'storage-key-template-fallback-fixture.js',
  'const message = `${rules.label || key}`;',
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.JS,
);
let templateFallbackKey = null;
const findTemplateFallbackKey = node => {
  if (ts.isIdentifier(node) && node.text === 'key') templateFallbackKey = node;
  ts.forEachChild(node, findTemplateFallbackKey);
};
findTemplateFallbackKey(templateFallbackSource);
assert.ok(templateFallbackKey, 'The template fallback regression fixture must contain its key identifier.');
assert.equal(
  describeAllowedStorageParameterUse(templateFallbackKey, templateFallbackSource),
  'template-interpolation',
  'A key used as the fallback inside a template interpolation must be classified without permitting arbitrary expressions.',
);


function resolveVerifiedVisitorToolboxStoreProperty(argument, checker) {
  if (!ts.isPropertyAccessExpression(argument)
    || !ts.isIdentifier(argument.expression)
    || argument.expression.text !== 'STORE') return null;
  const storeSymbol = checker.getSymbolAtLocation(argument.expression);
  const declarations = (storeSymbol?.declarations || []).filter(ts.isVariableDeclaration);
  if (declarations.length !== 1) return null;
  const initializer = declarations[0].initializer;
  if (!initializer || !ts.isCallExpression(initializer)
    || !ts.isPropertyAccessExpression(initializer.expression)
    || !ts.isIdentifier(initializer.expression.expression)
    || initializer.expression.expression.text !== 'Object'
    || initializer.expression.name.text !== 'freeze'
    || initializer.arguments.length !== 1
    || !ts.isObjectLiteralExpression(initializer.arguments[0])) return null;
  const property = initializer.arguments[0].properties.find(item =>
    ts.isPropertyAssignment(item)
    && (ts.isIdentifier(item.name) || ts.isStringLiteral(item.name))
    && item.name.text === argument.name.text
  );
  if (!property || !ts.isPropertyAssignment(property) || !ts.isStringLiteral(property.initializer)) return null;
  return property.initializer.text;
}

const DOORS98_ICON_LAYOUT_STORAGE_KEY_DOMAIN = Object.freeze([
  'curioid-doors98-layout-free-v9',
  'curioid-doors98-layout-free-v8',
  'curioid-doors98-layout-grid-v7',
]);

function collectVerifiedDoors98IconLayoutLoopKeyDomains(sourceFile, checker) {
  const result = { parameterKeyDomains: new Map(), loopProofs: new Map() };
  const path = relative(repositoryRoot, sourceFile.fileName).replaceAll('\\\\', '/');
  if (path !== 'runtime/projects/categories/projects-category-operating-systems.js') return result;

  const walk = (node, visit) => {
    visit(node);
    ts.forEachChild(node, child => walk(child, visit));
  };
  const resolveConstString = (node, seen = new Set()) => {
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isParenthesizedExpression(node)) return resolveConstString(node.expression, seen);
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isSatisfiesExpression(node)) {
      return resolveConstString(node.expression, seen);
    }
    if (!ts.isIdentifier(node)) return null;
    const symbol = checker.getSymbolAtLocation(node);
    if (!symbol || seen.has(symbol)) return null;
    const declaration = symbol.valueDeclaration;
    if (!declaration || !ts.isVariableDeclaration(declaration) || !declaration.initializer
      || !ts.isVariableDeclarationList(declaration.parent)
      || !(declaration.parent.flags & ts.NodeFlags.Const)) return null;
    const nextSeen = new Set(seen);
    nextSeen.add(symbol);
    return resolveConstString(declaration.initializer, nextSeen);
  };
  const nearestFunctionName = node => {
    for (let current = node.parent; current; current = current.parent) {
      if (ts.isFunctionDeclaration(current) && current.name) return current.name.text;
      if ((ts.isFunctionExpression(current) || ts.isArrowFunction(current))
        && ts.isVariableDeclaration(current.parent) && ts.isIdentifier(current.parent.name)) {
        return current.parent.name.text;
      }
    }
    return '';
  };

  const declarations = [];
  walk(sourceFile, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)
      && node.name.text === 'iconLayoutStorageKeys') declarations.push(node);
  });
  assert.equal(declarations.length, 1, 'Doors98 must have one iconLayoutStorageKeys declaration.');
  const arrayDeclaration = declarations[0];
  assert.ok(ts.isVariableDeclarationList(arrayDeclaration.parent)
    && (arrayDeclaration.parent.flags & ts.NodeFlags.Const),
  'iconLayoutStorageKeys must remain an immutable const binding.');
  assert.ok(ts.isArrayLiteralExpression(arrayDeclaration.initializer),
    'iconLayoutStorageKeys must remain a literal array.');
  const resolvedKeys = arrayDeclaration.initializer.elements.map(element => resolveConstString(element));
  assert.deepEqual(resolvedKeys, [...DOORS98_ICON_LAYOUT_STORAGE_KEY_DOMAIN],
    'The icon-layout array must resolve to exactly the three reviewed layout keys, in source order.');
  const arraySymbol = checker.getSymbolAtLocation(arrayDeclaration.name);
  assert.ok(arraySymbol, 'The icon-layout key array must have a bound TypeScript symbol.');

  const loops = [];
  const snapshotArrayUses = [];
  walk(sourceFile, node => {
    if (!ts.isIdentifier(node) || node === arrayDeclaration.name
      || checker.getSymbolAtLocation(node) !== arraySymbol) return;
    const parent = node.parent;
    if (ts.isForOfStatement(parent) && parent.expression === node) {
      loops.push(parent);
      return;
    }
    const indexedArray = ts.isElementAccessExpression(parent) && parent.expression === node
      && ts.isNumericLiteral(parent.argumentExpression) && parent.argumentExpression.text === '2';
    const snapshotLookup = indexedArray && ts.isElementAccessExpression(parent.parent)
      && parent.parent.argumentExpression === parent
      && ts.isIdentifier(parent.parent.expression) && parent.parent.expression.text === 'snapshot';
    if (snapshotLookup) {
      snapshotArrayUses.push(parent.parent);
      return;
    }
    throw new Error('iconLayoutStorageKeys has an unreviewed alias or use outside its two loops and grid-key snapshot lookup.');
  });
  assert.equal(loops.length, 2, 'iconLayoutStorageKeys must feed exactly two for-of loops.');
  assert.equal(snapshotArrayUses.length, 1, 'The third icon-layout array use must remain snapshot[iconLayoutStorageKeys[2]].');
  assert.equal(nearestFunctionName(snapshotArrayUses[0]), 'readIconLayoutStorage',
    'The indexed grid-key lookup must remain in readIconLayoutStorage.');

  const expectedLoops = new Map([
    ['readIconLayoutStorage', {
      proofName: 'iconLayoutStorageReadLoop',
      parameterUses: { 'method:localStorage.getItem:0': 1, 'index:snapshot': 1 },
    }],
    ['saveIconLayout', {
      proofName: 'iconLayoutStorageSaveLoop',
      parameterUses: { 'method:localStorage.getItem:0': 1, 'index:iconLayoutStorageSnapshot': 1 },
    }],
  ]);
  const seenFunctions = new Set();
  for (const loop of loops) {
    const functionName = nearestFunctionName(loop);
    const spec = expectedLoops.get(functionName);
    assert.ok(spec, 'The icon-layout key loops must remain inside readIconLayoutStorage and saveIconLayout.');
    assert.ok(!seenFunctions.has(functionName), `Only one icon-layout loop is allowed in ${functionName}.`);
    seenFunctions.add(functionName);
    assert.ok(ts.isVariableDeclarationList(loop.initializer)
      && (loop.initializer.flags & ts.NodeFlags.Const)
      && loop.initializer.declarations.length === 1,
    `The ${functionName} loop key must remain one const binding.`);
    const keyDeclaration = loop.initializer.declarations[0];
    assert.ok(ts.isIdentifier(keyDeclaration.name) && keyDeclaration.name.text === 'key',
      `The ${functionName} loop must bind the reviewed key identifier.`);
    const keySymbol = checker.getSymbolAtLocation(keyDeclaration.name);
    assert.ok(keySymbol, `The ${functionName} loop key must have a bound TypeScript symbol.`);

    const parameterUses = {};
    let references = 0;
    walk(sourceFile, node => {
      if (!ts.isIdentifier(node) || node === keyDeclaration.name
        || checker.getSymbolAtLocation(node) !== keySymbol) return;
      references += 1;
      const use = describeAllowedStorageParameterUse(node, sourceFile);
      assert.ok(use, `Unexpected icon-layout loop-key use in ${functionName}: ${node.getText(sourceFile)}.`);
      parameterUses[use] = (parameterUses[use] || 0) + 1;
    });
    assert.equal(references, 2, `The ${functionName} loop key must have exactly two reviewed references.`);
    assert.deepEqual(parameterUses, spec.parameterUses,
      `The ${functionName} loop key may only read its declared localStorage key and index its verified snapshot.`);
    result.parameterKeyDomains.set(keySymbol, new Set(resolvedKeys));
    result.loopProofs.set(spec.proofName, {
      loopCount: 1,
      storageReferences: parameterUses['method:localStorage.getItem:0'],
      keys: resolvedKeys,
      parameterUses,
    });
  }
  assert.deepEqual([...seenFunctions].sort(), ['readIconLayoutStorage', 'saveIconLayout'],
    'Both reviewed icon-layout loops must remain present exactly once.');
  return result;
}

const DOORS98_LOCAL_WRITE_FAILURE_KEY_DOMAIN = Object.freeze([
  'curioid-doors98-appointments-v1',
  'curioid-doors98-archive-v1',
  'curioid-doors98-atlas-visited-v1',
  'curioid-doors98-budget-v1',
  'curioid-doors98-clipboard-v1',
  'curioid-doors98-registry-v1',
  'curioid-doors98-restore-points-v1',
  'curioid-doors98-task-board-v1',
].sort());

const DOORS98_SAFE_GET_KEY_DOMAIN = Object.freeze([
  ...CURIOID_LEGACY_LOCAL_STORAGE_KEYS.filter(key => key.startsWith('curioid-doors98-')),
  'curioid-doors98-ide-draft-javascript',
  'curioid-doors98-ide-source-only-text',
].sort());

function resolveVerifiedDoors98DraftKeyCall(argument, checker) {
  if (!ts.isCallExpression(argument)
    || !ts.isIdentifier(argument.expression)
    || argument.expression.text !== 'draftKey'
    || argument.arguments.length !== 0) return null;
  const symbol = checker.getSymbolAtLocation(argument.expression);
  const declaration = symbol?.valueDeclaration;
  assert.ok(declaration && ts.isVariableDeclaration(declaration)
    && ts.isIdentifier(declaration.name) && declaration.name.text === 'draftKey'
    && ts.isVariableDeclarationList(declaration.parent)
    && (declaration.parent.flags & ts.NodeFlags.Const)
    && declaration.initializer && ts.isArrowFunction(declaration.initializer),
  'Doors98 draftKey must remain a const, zero-argument arrow function.');
  const body = declaration.initializer.body;
  assert.ok(ts.isConditionalExpression(body)
    && ts.isIdentifier(body.condition) && body.condition.text === 'sourceOnly',
  'Doors98 draftKey must choose only between its source-only and built-in-language owners.');
  const sourceOnly = body.whenTrue;
  const builtIn = body.whenFalse;
  assert.ok(ts.isTemplateExpression(sourceOnly)
    && sourceOnly.head.text === 'curioid-doors98-ide-source-only-'
    && sourceOnly.templateSpans.length === 1
    && sourceOnly.templateSpans[0].expression.getText(argument.getSourceFile()).replace(/\\s+/g, '') === "sourceOnlyExtension||'text'",
  'The source-only draft key must retain its bounded extension placeholder and text fallback.');
  assert.ok(ts.isTemplateExpression(builtIn)
    && builtIn.head.text === 'curioid-doors98-ide-draft-'
    && builtIn.templateSpans.length === 1
    && ts.isPropertyAccessExpression(builtIn.templateSpans[0].expression)
    && builtIn.templateSpans[0].expression.getText(argument.getSourceFile()) === 'language.value',
  'The built-in draft key must remain scoped to the four supported language values.');
  return ['curioid-doors98-ide-draft-javascript', 'curioid-doors98-ide-source-only-text'];
}

function collectVerifiedDoors98PendingDraftKeyDomain(sourceFile, checker) {
  const result = new Map();
  const path = relative(repositoryRoot, sourceFile.fileName).replaceAll('\\\\', '/');
  if (path !== 'runtime/projects/categories/projects-category-operating-systems.js') return result;

  const walk = (node, visit) => {
    visit(node);
    ts.forEachChild(node, child => walk(child, visit));
  };
  const declarations = [];
  const draftCalls = [];
  walk(sourceFile, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)
      && node.name.text === 'pendingDraftKey') declarations.push(node);
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)
      && node.expression.text === 'draftKey') draftCalls.push(node);
  });
  assert.equal(declarations.length, 1, 'Doors98 must have one pendingDraftKey binding.');
  const declaration = declarations[0];
  assert.ok(ts.isVariableDeclarationList(declaration.parent)
    && (declaration.parent.flags & ts.NodeFlags.Let)
    && declaration.initializer?.kind === ts.SyntaxKind.NullKeyword,
  'pendingDraftKey must begin empty and remain a mutable, explicitly-cleared draft buffer.');
  const pendingSymbol = checker.getSymbolAtLocation(declaration.name);
  assert.ok(pendingSymbol, 'pendingDraftKey must have one bound lexical symbol.');
  assert.equal(draftCalls.length, 2, 'The Language Studio draft builder may be called only by initial draft loading and deferred draft saving.');
  const builderKeys = resolveVerifiedDoors98DraftKeyCall(draftCalls[0], checker);
  const builderKeysForOtherUse = resolveVerifiedDoors98DraftKeyCall(draftCalls[1], checker);
  assert.deepEqual(builderKeys, [
    'curioid-doors98-ide-draft-javascript',
    'curioid-doors98-ide-source-only-text',
  ], 'The deferred draft key may only use the two bounded Language Studio builder branches.');
  assert.deepEqual(builderKeysForOtherUse, builderKeys,
    'Both draftKey() callsites must resolve to the same finite Language Studio key domain.');

  let nullGuard = 0;
  let safeSetCall = 0;
  let clearAfterFlush = 0;
  let assignFromBuilder = 0;
  walk(sourceFile, node => {
    if (!ts.isIdentifier(node) || node === declaration.name
      || checker.getSymbolAtLocation(node) !== pendingSymbol) return;
    const parent = node.parent;
    if (ts.isBinaryExpression(parent) && parent.left === node
      && parent.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken
      && parent.right.kind === ts.SyntaxKind.NullKeyword) {
      nullGuard += 1;
      return;
    }
    if (ts.isCallExpression(parent) && ts.isIdentifier(parent.expression)
      && parent.expression.text === 'safeSet' && parent.arguments[0] === node) {
      safeSetCall += 1;
      return;
    }
    if (ts.isBinaryExpression(parent) && parent.left === node
      && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
      && parent.right.kind === ts.SyntaxKind.NullKeyword) {
      clearAfterFlush += 1;
      return;
    }
    if (ts.isBinaryExpression(parent) && parent.left === node
      && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
      && draftCalls.includes(parent.right)) {
      assignFromBuilder += 1;
      return;
    }
    throw new Error('pendingDraftKey has an unreviewed read or write outside its guarded flush and finite builder assignment.');
  });
  assert.deepEqual(
    { nullGuard, safeSetCall, clearAfterFlush, assignFromBuilder },
    { nullGuard: 1, safeSetCall: 1, clearAfterFlush: 1, assignFromBuilder: 1 },
    'pendingDraftKey must be guarded, flushed once, cleared after the flush, and assigned only from draftKey().',
  );
  let initialLoadBuilderUse = 0;
  let deferredFlushBuilderUse = 0;
  for (const call of draftCalls) {
    const parent = call.parent;
    if (ts.isCallExpression(parent) && ts.isIdentifier(parent.expression)
      && parent.expression.text === 'safeGet' && parent.arguments[0] === call) {
      initialLoadBuilderUse += 1;
      continue;
    }
    if (ts.isBinaryExpression(parent) && ts.isIdentifier(parent.left)
      && checker.getSymbolAtLocation(parent.left) === pendingSymbol
      && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken
      && parent.right === call) {
      deferredFlushBuilderUse += 1;
      continue;
    }
    throw new Error('draftKey() has an unreviewed callsite outside initial safeGet loading and the deferred pendingDraftKey assignment.');
  }
  assert.deepEqual(
    { initialLoadBuilderUse, deferredFlushBuilderUse },
    { initialLoadBuilderUse: 1, deferredFlushBuilderUse: 1 },
    'The finite draft builder must feed only the editor loader and the guarded deferred writer.',
  );
  result.set(pendingSymbol, builderKeys);
  return result;
}

function collectVerifiedStorageHelperKeyDomains(sourceFile, checker) {
  const empty = { parameterKeyDomains: new Map(), helperProofs: new Map() };
  const path = sourceFile.fileName.replaceAll('\\\\', '/');
  const helperSpecs = [];

  if (path.endsWith('/runtime/projects/categories/projects-category-tiny-games.js')) {
    helperSpecs.push(
      { name: 'commitTinyGameBest', parameter: 'key', expectedCallSites: 5, expectedStorageReferences: 4, keys: TINY_GAME_BEST_KEY_DOMAIN, owner: 'Tiny Games' },
      { name: 'readTinyGameBest', parameter: 'key', expectedCallSites: 5, expectedStorageReferences: 1, keys: TINY_GAME_BEST_KEY_DOMAIN, owner: 'Tiny Games' },
    );
  }
  if (path.endsWith('/runtime/projects/categories/projects-category-strange-archives.js')) {
    helperSpecs.push({
      name: 'mutateStrangeArchiveCollection',
      parameter: 'key',
      expectedCallSites: 3,
      expectedStorageReferences: 4,
      keys: STRANGE_ARCHIVE_COLLECTION_KEY_DOMAIN,
      owner: 'Strange Archives',
    });
  }
  if (path.endsWith('/runtime/projects/os/projects-os-food-foundry.js')) {
    helperSpecs.push(
      { name: 'safeGet', parameter: 'key', expectedCallSites: 1, expectedStorageReferences: 1, keys: FOOD_FOUNDRY_THEME_KEY_DOMAIN, owner: 'Food Foundry', declarationKind: 'const-function' },
      { name: 'safeSet', parameter: 'key', expectedCallSites: 1, expectedStorageReferences: 2, keys: FOOD_FOUNDRY_THEME_KEY_DOMAIN, owner: 'Food Foundry', declarationKind: 'const-function' },
    );
  }
  if (path.endsWith('/runtime/projects/os/projects-os-echonoise.js')) {
    helperSpecs.push(
      { name: 'safeGet', parameter: 'k', expectedCallSites: 4, expectedStorageReferences: 1, keys: ECHONOISE_PREFERENCE_KEY_DOMAIN, owner: 'Echonoise Studio', declarationKind: 'const-function' },
      { name: 'safeSet', parameter: 'k', expectedCallSites: 4, expectedStorageReferences: 2, keys: ECHONOISE_PREFERENCE_KEY_DOMAIN, owner: 'Echonoise Studio', declarationKind: 'const-function' },
      { name: 'guardedLocalWrite', parameter: 'key', expectedCallSites: 3, expectedStorageReferences: 0, keys: ECHONOISE_GUARDED_WRITE_KEY_DOMAIN, owner: 'Echonoise Studio serialized store writer', allowedParameterUses: { 'call:guardedLocalWriteUnlocked:0': 1 } },
      { name: 'guardedLocalWriteUnlocked', parameter: 'key', expectedCallSites: 4, expectedStorageReferences: 4, keys: ECHONOISE_WRITE_KEY_DOMAIN, owner: 'Echonoise Studio low-level verified writer' },
      { name: 'guardedLocalRestore', parameter: 'key', expectedCallSites: 1, expectedStorageReferences: 5, keys: ECHONOISE_SESSION_ROLLBACK_KEY_DOMAIN, owner: 'Echonoise Studio', declarationKind: 'const-function' },
    );
  }
  if (path.endsWith('/runtime/projects/categories/projects-category-operating-systems.js')) {
    helperSpecs.push(
      {
        name: 'safeGet',
        parameter: 'key',
        declarationKind: 'const-function',
        expectedCallSites: 79,
        expectedStorageReferences: 1,
        keys: DOORS98_SAFE_GET_KEY_DOMAIN,
        allowSubsetKeys: true,
        owner: 'Doors98 shared read-through storage cache',
        allowedParameterUses: {
          'method:doors98KnownRaw.has:0': 1,
          'method:doors98KnownRaw.set:0': 1,
        },
      },
      {
        name: 'safeSet',
        parameter: 'key',
        declarationKind: 'const-function',
        expectedCallSites: 46,
        expectedStorageReferences: 5,
        keys: DOORS98_SAFE_GET_KEY_DOMAIN,
        allowSubsetKeys: true,
        owner: 'Doors98 serialized preference and draft writer',
        allowedParameterUses: {
          'method:doors98PendingPreferenceWrites.get:0': 2,
          'method:doors98KnownRaw.has:0': 2,
          'method:doors98KnownRaw.get:0': 1,
          'method:doors98KnownRaw.set:0': 2,
          'method:doors98PendingPreferenceWrites.set:0': 1,
          'method:doors98PendingPreferenceWrites.delete:0': 1,
          'template-interpolation': 5,
        },
      },
      {
        name: 'curioidClassifyLocalWriteFailure',
        parameter: 'key',
        expectedCallSites: 8,
        expectedStorageReferences: 1,
        keys: DOORS98_LOCAL_WRITE_FAILURE_KEY_DOMAIN,
        owner: 'Doors98 local-write outcome classifier',
      },
      {
        name: 'readDoorAppIds',
        parameter: 'key',
        expectedCallSites: 2,
        expectedStorageReferences: 1,
        keys: DOORS98_APP_ID_KEY_DOMAIN,
        owner: 'Doors98 app favorites/recent',
        allowedParameterUses: { 'method:DOORS_APP_ID_STORAGE.set:0': 3 },
      },
      {
        name: 'writeDoorAppIds',
        parameter: 'key',
        expectedCallSites: 2,
        expectedStorageReferences: 3,
        keys: DOORS98_APP_ID_KEY_DOMAIN,
        owner: 'Doors98 app favorites/recent',
        allowedParameterUses: {
          'method:DOORS_APP_ID_STORAGE.get:0': 1,
          'method:doors98KnownRaw.set:0': 1,
          'method:doors98AppIdQueues.get:0': 2,
          'method:doors98AppIdQueues.set:0': 1,
          'method:doors98AppIdQueues.delete:0': 1,
          'call:classifyDoorsShortcutWriteOutcome:0': 1,
          'compare:EqualsEqualsEqualsToken:DOORS_APP_FAVORITES_KEY': 1,
        },
      },
      {
        name: 'classifyDoorsShortcutWriteOutcome',
        parameter: 'key',
        expectedCallSites: 1,
        expectedStorageReferences: 1,
        keys: DOORS98_APP_ID_KEY_DOMAIN,
        owner: 'Doors98 app favorites/recent',
      },
      {
        name: 'loadDriveFallback',
        parameter: 'key',
        expectedCallSites: 2,
        expectedStorageReferences: 1,
        keys: DOORS98_DRIVE_FALLBACK_KEY_DOMAIN,
        owner: 'Doors98 C: and Key Return fallback',
        allowedParameterUses: {
          'method:driveFallbackRaw.set:0': 2,
          'method:driveFallbackRaw.has:0': 1,
        },
      },
      {
        name: 'writeDriveFallback',
        parameter: 'key',
        expectedCallSites: 4,
        expectedStorageReferences: 4,
        keys: DOORS98_DRIVE_FALLBACK_KEY_DOMAIN,
        owner: 'Doors98 C: and Key Return fallback',
        allowedParameterUses: {
          'method:driveFallbackRaw.get:0': 1,
          'method:driveFallbackRaw.set:0': 2,
        },
      },
      {
        name: 'freezeDriveFallbackAfterPartialWrite',
        parameter: 'key',
        expectedCallSites: 1,
        expectedStorageReferences: 1,
        keys: DOORS98_CDRIVE_FILE_KEY_DOMAIN,
        owner: 'Doors98 paired C: fallback recovery',
      },
      {
        name: 'safeSetUnlocked',
        parameter: 'key',
        declarationKind: 'const-function',
        expectedCallSites: 4,
        expectedStorageReferences: 2,
        keys: DOORS98_DRIVE_FALLBACK_KEY_DOMAIN,
        owner: 'Doors98 C: and Key Return fallback writer',
        allowedParameterUses: { 'method:doors98KnownRaw.set:0': 1 },
      },
      {
        name: 'readDoors98StoredList',
        parameter: 'key',
        declarationKind: 'const-function',
        expectedCallSites: 16,
        expectedStorageReferences: 1,
        keys: DOORS98_STORED_LIST_KEY_DOMAIN,
        owner: 'Doors98 native program records',
        allowedParameterUses: {
          'call:parseDoors98StoredListRaw:1': 1,
          'method:doors98KnownRaw.set:0': 1,
          'template-interpolation': 1,
        },
      },
      {
        name: 'mutateDoors98StoredList',
        parameter: 'key',
        declarationKind: 'const-function',
        expectedCallSites: 14,
        expectedStorageReferences: 4,
        keys: DOORS98_STORED_LIST_KEY_DOMAIN,
        owner: 'Doors98 native program records',
        allowedParameterUses: {
          'call:parseDoors98StoredListRaw:1': 1,
          'method:doors98KnownRaw.set:0': 1,
          'template-interpolation': 7,
        },
      },
    );
  }
  if (path.endsWith('/apps/tools/visitor-toolbox.js')) {
    helperSpecs.push(
      {
        name: 'read',
        parameter: 'key',
        expectedCallSites: 5,
        expectedStorageReferences: 1,
        keys: VISITOR_TOOLBOX_STORE_KEY_DOMAIN,
        owner: 'Visitor Toolbox',
        declarationKind: 'const-function',
        allowedParameterUses: {
          'index:STORE_SNAPSHOTS': 2,
          'method:STORE_CONFLICTS.add:0': 1,
        },
      },
      {
        name: 'write',
        parameter: 'key',
        expectedCallSites: 12,
        expectedStorageReferences: 4,
        keys: VISITOR_TOOLBOX_WRITABLE_STORE_KEY_DOMAIN,
        owner: 'Visitor Toolbox',
        allowedParameterUses: {
          'index:STORE_SNAPSHOTS': 4,
          'method:STORE_CONFLICTS.has:0': 1,
          'method:STORE_CONFLICTS.add:0': 4,
          'method:Object.values(STORE).includes:0': 1,
        },
      },
    );
  }
  if (path.endsWith('/runtime/projects/projects-core.js')) {
    helperSpecs.push({
      name: 'curioidMutateLocalPreference',
      parameter: 'key',
      expectedCallSites: 2,
      expectedStorageReferences: 4,
      keys: CURIOID_LOCAL_PREFERENCE_KEY_DOMAIN,
      owner: 'CURIOID shared and per-experience preferences',
      allowedParameterUses: { 'template-interpolation': 6 },
    });
  }
  if (path.endsWith('/runtime/site-runtime-current.js')) {
    helperSpecs.push(
      {
        name: 'storeSiteIds',
        parameter: 'key',
        expectedCallSites: 4,
        expectedStorageReferences: 7,
        keys: SITE_SHORTCUT_KEY_DOMAIN,
        owner: 'Site favorites and recent shortcuts',
        allowedParameterUses: {
          'method:SITE_ID_STORAGE.get:0': 1,
          'compare:EqualsEqualsEqualsToken:SITE_FAVORITES_KEY': 1,
          'compare:EqualsEqualsEqualsToken:SITE_RECENTS_KEY': 1,
          'template-interpolation': 1,
          'call:readSiteIds:0': 1,
        },
      },
      {
        name: 'readSiteIds',
        parameter: 'key',
        expectedCallSites: 7,
        expectedStorageReferences: 1,
        keys: SITE_SHORTCUT_KEY_DOMAIN,
        owner: 'Site favorites and recent shortcuts',
        allowedParameterUses: { 'method:SITE_ID_STORAGE.set:0': 3 },
      },
    );
  }
  if (!helperSpecs.length) return empty;

  const result = empty;
  for (const [symbol, keys] of collectVerifiedDoors98PendingDraftKeyDomain(sourceFile, checker)) {
    result.parameterKeyDomains.set(symbol, keys);
  }
  for (const spec of helperSpecs) {
    const declarations = [];
    const collectDeclarations = node => {
      if (ts.isFunctionDeclaration(node) && node.name?.text === spec.name) {
        declarations.push({ callable: node, binding: node.name });
      } else if (spec.declarationKind === 'const-function'
        && ts.isVariableDeclaration(node)
        && ts.isIdentifier(node.name)
        && node.name.text === spec.name
        && node.initializer
        && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
        declarations.push({ callable: node.initializer, binding: node.name });
      }
      ts.forEachChild(node, collectDeclarations);
    };
    collectDeclarations(sourceFile);
    assert.equal(declarations.length, 1, spec.owner + ' storage helper must have one statically declared owner: ' + spec.name);

    const { callable, binding } = declarations[0];
    const parameter = callable.parameters.find(item => ts.isIdentifier(item.name) && item.name.text === spec.parameter);
    assert.ok(parameter, spec.owner + ' storage helper key parameter is missing: ' + spec.name);
    const functionSymbol = checker.getSymbolAtLocation(binding);
    const parameterSymbol = checker.getSymbolAtLocation(parameter.name);
    assert.ok(functionSymbol && parameterSymbol, 'TypeScript must bind ' + spec.owner + ' helper and key parameter symbols: ' + spec.name);

    const callSites = [];
    const invalidFunctionReferences = [];
    const invalidParameterReferences = [];
    const allowedParameterUseCounts = new Map();
    let storageReferenceCount = 0;
    const inspectReferences = node => {
      if (ts.isIdentifier(node) && node !== binding && node !== parameter.name) {
        const symbol = checker.getSymbolAtLocation(node);
        if (symbol === functionSymbol) {
          const parent = node.parent;
          if (ts.isCallExpression(parent) && parent.expression === node) callSites.push(parent);
          else invalidFunctionReferences.push(node.getText(sourceFile));
        }
        if (symbol === parameterSymbol) {
          const parent = node.parent;
          if (isDirectLocalStorageMethodCall(parent, node)) {
            storageReferenceCount++;
          } else {
            const allowedUse = describeAllowedStorageParameterUse(node, sourceFile);
            if (allowedUse) allowedParameterUseCounts.set(allowedUse, (allowedParameterUseCounts.get(allowedUse) || 0) + 1);
            else invalidParameterReferences.push(node.getText(sourceFile));
          }
        }
      }
      ts.forEachChild(node, inspectReferences);
    };
    inspectReferences(sourceFile);

    assert.deepEqual(invalidFunctionReferences, [], spec.owner + ' helper must not escape its statically enumerated callsites: ' + spec.name);
    assert.deepEqual(invalidParameterReferences, [], spec.owner + ' key parameter contains an unreviewed non-storage use: ' + spec.name);
    assert.equal(callSites.length, spec.expectedCallSites, spec.owner + ' helper caller set changed; review every caller before resolving its key parameter: ' + spec.name);
    assert.equal(storageReferenceCount, spec.expectedStorageReferences, spec.owner + ' helper localStorage call count changed: ' + spec.name);
    const observedAllowedParameterUses = Object.fromEntries([...allowedParameterUseCounts].sort(([a],[b]) => a.localeCompare(b)));
    const expectedAllowedParameterUses = Object.fromEntries(Object.entries(spec.allowedParameterUses || {}).sort(([a],[b]) => a.localeCompare(b)));
    assert.deepEqual(observedAllowedParameterUses, expectedAllowedParameterUses,
      spec.owner + ' helper non-storage key uses changed; review the explicit owner boundary: ' + spec.name);

    const callerKeys = callSites.map(call => {
      assert.ok(call.arguments.length > 0 && !ts.isSpreadElement(call.arguments[0]), spec.owner + ' helper call must pass an explicit key argument: ' + spec.name);
      const argument = call.arguments[0];
      if (ts.isIdentifier(argument)) {
        const forwardedDomain = result.parameterKeyDomains.get(checker.getSymbolAtLocation(argument));
        if (forwardedDomain) return [...forwardedDomain];
      }
      const verifiedDoors98DraftKeys = resolveVerifiedDoors98DraftKeyCall(argument, checker);
      if (verifiedDoors98DraftKeys) return verifiedDoors98DraftKeys;
      const key = resolveVerifiedVisitorToolboxStoreProperty(argument, checker)
        ?? resolveLexicalStorageKey(argument, checker);
      return typeof key === 'string' && key.length > 0 ? [key] : null;
    });
    assert.ok(callerKeys.every(keys => Array.isArray(keys) && keys.length > 0 && keys.every(key => typeof key === 'string' && key.length > 0)),
      'Every ' + spec.owner + ' helper callsite must resolve to a literal, immutable const, or previously proven helper parameter: ' + spec.name);
    if (spec.allowSubsetKeys) {
      assert.ok(callerKeys.flat().every(key => spec.keys.includes(key)),
        spec.owner + ' helper caller escaped its explicit source-owned key domain: ' + spec.name);
    } else {
      assert.deepEqual([...new Set(callerKeys.flat())].sort(), spec.keys,
        spec.owner + ' helper key domain must exactly match the reviewed owner inventory: ' + spec.name);
    }

    result.parameterKeyDomains.set(parameterSymbol, [...spec.keys]);
    result.helperProofs.set(spec.name, {
      keys: [...spec.keys],
      callSites: callSites.length,
      storageReferences: storageReferenceCount,
    });
  }
  const iconLayoutLoopDomains = collectVerifiedDoors98IconLayoutLoopKeyDomains(sourceFile, checker);
  for (const [symbol, keys] of iconLayoutLoopDomains.parameterKeyDomains) {
    result.parameterKeyDomains.set(symbol, keys);
  }
  for (const [proofName, proof] of iconLayoutLoopDomains.loopProofs) {
    result.helperProofs.set(proofName, proof);
  }
  return result;
}

function classifyLexicalStorageArgument(argument) {
  if (ts.isStringLiteral(argument)) return 'string-literal';
  if (ts.isNoSubstitutionTemplateLiteral(argument)) return 'template-literal';
  if (ts.isTemplateExpression(argument)) return 'template-expression';
  if (ts.isIdentifier(argument)) return 'identifier';
  if (ts.isPropertyAccessExpression(argument)) return 'property-access';
  if (ts.isElementAccessExpression(argument)) return 'element-access';
  if (ts.isBinaryExpression(argument) && argument.operatorToken.kind === ts.SyntaxKind.PlusToken) return 'concatenation';
  if (ts.isCallExpression(argument)) return 'call-expression';
  if (ts.isConditionalExpression(argument)) return 'conditional-expression';
  if (ts.isParenthesizedExpression(argument)) return classifyLexicalStorageArgument(argument.expression);
  return ts.SyntaxKind[argument.kind]?.toLowerCase().replace(/expression$/, '-expression') || 'other-expression';
}

function resolveVerifiedTemporaryHtmlStorageKey(label, source, argument) {
  if (label !== 'duo.html' || argument.trim() !== 'key') return null;
  const match = source.match(/function localEnvironmentChecks\(\)\s*\{([\s\S]*?)\n\s*\}/);
  if (!match) return null;
  const body = match[1];
  if (!body.includes("const key='duo-qa-probe';")) return null;
  const calls = [...body.matchAll(/\blocalStorage\s*\.\s*(getItem|setItem|removeItem)\s*\(\s*key\b/g)]
    .map(item => item[1]);
  if (calls.length !== 3 || calls.join(',') !== 'setItem,getItem,removeItem') return null;
  return 'duo-qa-probe';
}

function classifyRawStorageArgument(argument) {
  const value = argument.trim();
  if (/^['"]/.test(value)) return 'string-literal';
  if (/^`/.test(value)) return value.includes('${') ? 'template-expression' : 'template-literal';
  if (/^[A-Za-z_$][\w$]*$/.test(value)) return 'identifier';
  if (/^[A-Za-z_$][\w$]*\s*\./.test(value)) return 'property-access-or-method';
  if (/\+/.test(value)) return 'concatenation';
  if (/\(/.test(value)) return 'call-or-complex-expression';
  return 'other-expression';
}

function isStorageHelperBoundary(node) {
  return ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node)
    || ts.isMethodDeclaration(node)
    || ts.isGetAccessorDeclaration(node)
    || ts.isSetAccessorDeclaration(node)
    || ts.isConstructorDeclaration(node);
}

function describeStorageHelperBoundary(boundary, sourceFile) {
  if (boundary.name) return boundary.name.getText(sourceFile);
  const parent = boundary.parent;
  if (ts.isVariableDeclaration(parent) && parent.initializer === boundary) {
    return parent.name.getText(sourceFile);
  }
  if (ts.isPropertyAssignment(parent) && parent.initializer === boundary) {
    return parent.name.getText(sourceFile);
  }
  if (ts.isPropertyDeclaration(parent) && parent.initializer === boundary) {
    return parent.name.getText(sourceFile);
  }
  if (ts.isBinaryExpression(parent)
    && parent.right === boundary
    && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    return parent.left.getText(sourceFile);
  }
  if (ts.isCallExpression(parent) && parent.arguments.some(argument => argument === boundary)) {
    return 'callback:' + parent.expression.getText(sourceFile).replace(/\s+/g, ' ').slice(0, 80);
  }
  return '<anonymous-function>';
}

function describeContainingStorageHelper(node, sourceFile) {
  const helpers = [];
  for (let current = node.parent; current; current = current.parent) {
    if (isStorageHelperBoundary(current)) {
      helpers.push(describeStorageHelperBoundary(current, sourceFile));
    }
  }
  return helpers.reverse().join(' > ') || '<module>';
}

function collectLexicalLocalStorageArguments(sourceFile, checker, boundedParameterKeyDomains = new Map()) {
  const resolvedByCallStart = new Map();
  const visit = node => {
    if (ts.isCallExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
      && ['getItem', 'setItem', 'removeItem'].includes(node.expression.name.text)) {
      const receiver = node.expression.expression;
      const isDirectStorage = ts.isIdentifier(receiver) && receiver.text === 'localStorage';
      const isWindowStorage = ts.isPropertyAccessExpression(receiver)
        && receiver.name.text === 'localStorage'
        && ts.isIdentifier(receiver.expression)
        && ['window', 'self', 'globalThis'].includes(receiver.expression.text);
      if ((isDirectStorage || isWindowStorage) && node.arguments.length > 0) {
        const argument = node.arguments[0];
        const key = resolveLexicalStorageKey(argument, checker);
        const parameterKeys = ts.isIdentifier(argument)
          ? boundedParameterKeyDomains.get(checker.getSymbolAtLocation(argument))
          : null;
        const keys = parameterKeys ? [...parameterKeys] : key === null ? null : [key];
        resolvedByCallStart.set(node.getStart(sourceFile), {
          key,
          keys,
          argument: argument.getText(sourceFile).slice(0, 180),
          argumentForm: classifyLexicalStorageArgument(argument),
          helper: describeContainingStorageHelper(node, sourceFile),
          callsite: node.getText(sourceFile).replace(/\s+/g, ' ').slice(0, 240),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return resolvedByCallStart;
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
assert.equal(
  recognized('curioid-local-service-v1:${record.key}${unreviewedIdentifier}'),
  false,
  'An unknown suffix must not be accepted just because local-service IDs allow underscores.',
);
assert.equal(
  recognized('curioid-local-service-v1:${record.key}'),
  true,
  'A validated source-owned local-service key must still match its exact bounded family.',
);
assert.equal(
  recognized('curioid:update-prompt:${CURIOID_RELEASE_SCOPE}:v2'),
  true,
  'The source-derived release-scope update lease must remain a non-portable operational exclusion.',
);
assert.equal(
  recognized('curioid:active-release:${CURIOID_RELEASE_SCOPE}:v1'),
  true,
  'The source-derived active-release epoch must remain a non-portable operational exclusion.',
);
assert.equal(
  recognized('curioid:update-prompt:${untrustedPath}:v2'),
  false,
  'Unreviewed release paths must not be accepted as operational exclusions.',
);

const diagnosticFixture = ts.createSourceFile(
  'storage-diagnostic-fixture.js',
  'function persistRecord(key) { localStorage.setItem(key, "value"); } const clearRecord = () => localStorage.removeItem("value");',
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.JS,
);
const fixtureCalls = [];
const collectFixtureCalls = node => {
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
    && ['getItem', 'setItem', 'removeItem'].includes(node.expression.name.text)) fixtureCalls.push(node);
  ts.forEachChild(node, collectFixtureCalls);
};
collectFixtureCalls(diagnosticFixture);
assert.equal(fixtureCalls.length, 2, 'Storage diagnostics must identify both named-function and arrow-function callsites.');
assert.equal(describeContainingStorageHelper(fixtureCalls[0], diagnosticFixture), 'persistRecord');
assert.equal(classifyLexicalStorageArgument(fixtureCalls[0].arguments[0]), 'identifier');
assert.match(fixtureCalls[0].getText(diagnosticFixture), /localStorage\.setItem\(key, "value"\)/);
assert.equal(describeContainingStorageHelper(fixtureCalls[1], diagnosticFixture), 'clearRecord');
assert.equal(classifyLexicalStorageArgument(fixtureCalls[1].arguments[0]), 'string-literal');

for (const file of [...files].sort()) {
  const source = await readFile(file, 'utf8');
  const label = relative(repositoryRoot, file).replaceAll('\\', '/');
  sourceByFile.set(label, source);
  const constants = new Map();
  const parameterNames = collectParameterNames(source);
  const declarationCounts = new Map();
  const declarationPattern = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(['"`])((?:\.|[\s\S])*?)\2/g;
  for (const match of source.matchAll(declarationPattern)) {
    constants.set(match[1], match[3]);
    declarationCounts.set(match[1], (declarationCounts.get(match[1]) || 0) + 1);
  }
  // File-wide regex collection cannot prove JavaScript lexical scope. Never
  // resolve a storage argument as a fixed literal when its name is a function
  // parameter or has duplicate literal declarations in the same source file.
  const ambiguousKeyNames = new Set(parameterNames);
  for (const [name, count] of declarationCounts) {
    if (count > 1) ambiguousKeyNames.add(name);
  }

  const parsedSourceFile = parsedSourceByPath.get(resolve(file));
  const helperKeyDomains = parsedSourceFile
    ? collectVerifiedStorageHelperKeyDomains(parsedSourceFile, lexicalChecker)
    : { parameterKeyDomains: new Map(), helperProofs: new Map() };
  const lexicalLocalStorageArguments = parsedSourceFile
    ? collectLexicalLocalStorageArguments(parsedSourceFile, lexicalChecker, helperKeyDomains.parameterKeyDomains)
    : null;
  if (helperKeyDomains.helperProofs.size) verifiedHelperKeyProofsByFile.set(label, helperKeyDomains.helperProofs);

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
  const callPattern = /\b(?:window\s*\.\s*)?localStorage\s*\.\s*(getItem|setItem|removeItem)\s*\(\s*([^,\r\n)]+)/g;
  for (const match of source.matchAll(callPattern)) {
    let key;
    let diagnostic;
    if (lexicalLocalStorageArguments) {
      // Ignore regex matches that are comments or string contents; only AST
      // call expressions are eligible for classification in JS/MJS sources.
      if (!lexicalLocalStorageArguments.has(match.index)) continue;
      diagnostic = lexicalLocalStorageArguments.get(match.index);
      key = diagnostic.key;
    } else {
      // HTML has no standalone JavaScript source file here; keep its previous
      // conservative treatment until inline-script extraction is implemented.
      const argument = match[2].trim();
      key = resolveKeyArgument(argument, constants, ambiguousKeyNames);
      const verifiedTemporaryKey = key === null
        ? resolveVerifiedTemporaryHtmlStorageKey(label, source, argument)
        : null;
      if (verifiedTemporaryKey) {
        key = verifiedTemporaryKey;
        observedDuoQaProbeCalls++;
      }
      diagnostic = {
        argument: argument.slice(0, 180),
        argumentForm: classifyRawStorageArgument(argument),
        helper: verifiedTemporaryKey ? 'verified temporary DUO localEnvironmentChecks probe' : 'HTML inline-script fallback (not AST parsed)',
        callsite: match[0].replace(/\s+/g, ' ').slice(0, 240),
      };
    }
    const resolvedKeys = diagnostic.keys ?? (key === null ? null : [key]);
    if (!resolvedKeys?.length) {
      unresolvedArguments.push({
        file: label,
        line: sourceLine(source, match.index),
        method: match[1],
        argument: diagnostic.argument,
        argumentForm: diagnostic.argumentForm,
        helper: diagnostic.helper,
        callsite: diagnostic.callsite,
      });
      continue;
    }
    for (const resolvedKey of resolvedKeys) {
      const identity = label + ':' + resolvedKey;
      observed.set(identity, { file: label, line: sourceLine(source, match.index), key: resolvedKey });
      if (!recognized(resolvedKey)) uncovered.push({ file: label, line: sourceLine(source, match.index), key: resolvedKey });
    }
  }
}

const computedArgumentOwnerContracts = [
  {
    file: 'apps/tools/visitor-toolbox.js', expectedOccurrences: 13,
    owner: 'Visitor Toolbox',
    boundary: 'The read and write helpers have five and twelve complete symbol-bound caller sites respectively, all restricted to the five immutable STORE values. Snapshot indexing and conflict-set operations are explicitly counted; every localStorage access remains read-back or source-snapshot verified.',
    verify(source, allSources, helperProofsByFile) {
      const proofs = helperProofsByFile.get('apps/tools/visitor-toolbox.js');
      const read = proofs?.get('read');
      const write = proofs?.get('write');
      return source.includes('if (!Object.values(STORE).includes(key)) return false;')
        && ['curioid.toolbox.notes.v1', 'curioid.toolbox.tasks.v1', 'curioid.toolbox.tickets.v1', 'curioid.toolbox.drafts.v1', 'curioid.toolbox.bookmarks.v1'].every(key => source.includes(key))
        && read?.callSites === 5 && read.storageReferences === 1
        && write?.callSites === 12 && write.storageReferences === 4
        && JSON.stringify(read.keys) === JSON.stringify(VISITOR_TOOLBOX_STORE_KEY_DOMAIN)
        && JSON.stringify(write.keys) === JSON.stringify(VISITOR_TOOLBOX_WRITABLE_STORE_KEY_DOMAIN);
    },
  },
  {
    file: 'duo.html', expectedOccurrences: 0,
    owner: 'DUO local QA probe',
    boundary: 'The temporary duo-qa-probe is written, read and removed exactly once inside localEnvironmentChecks. It is an ephemeral diagnostic, explicitly excluded from user-data migration; the persistent profile has its own fixed key.',
    verify(source) {
      const match = source.match(/function localEnvironmentChecks\(\)\s*\{([\s\S]*?)\n\s*\}/);
      if (!match) return false;
      const body = match[1];
      const calls = [...body.matchAll(/\blocalStorage\s*\.\s*(getItem|setItem|removeItem)\s*\(\s*key\b/g)].map(item => item[1]);
      return source.includes("const STORE='curioid-duo-profile-v1'")
        && body.includes("const key='duo-qa-probe';")
        && calls.length === 3 && calls.join(',') === 'setItem,getItem,removeItem'
        && body.includes("localStorage.getItem(key)==='1'")
        && body.includes("localStorage.removeItem(key)");
    },
  },
  {
    file: 'hypnograft/app.js', expectedOccurrences: 21,
    owner: 'HYPNOGRAFT application shell',
    boundary: 'Archive, Studio and epoch namespaces are governed by the canonical storage-keys module.',
    verify(source, allSources) {
      const keys = allSources.get('hypnograft/storage-keys.mjs') || '';
      return source.includes('STORAGE_EPOCH_KEY') && source.includes('STUDIO_STORE') && source.includes('STORE')
        && keys.includes("'hypnograft.archive.v1'")
        && keys.includes("'hypnograft.studio.v1'")
        && keys.includes("'hypnograft.storage-epoch'");
    },
  },
  {
    file: 'hypnograft/career-suite.js', expectedOccurrences: 4,
    owner: 'HYPNOGRAFT Career Suite',
    boundary: 'Career and Studio storage aliases come from the canonical HYPNOGRAFT_STORAGE_KEYS map.',
    verify(source, allSources) {
      const keys = allSources.get('hypnograft/storage-keys.mjs') || '';
      return source.includes('HYPNOGRAFT_STORAGE_KEYS as STORAGE_KEYS')
        && source.includes('const KEY=STORAGE_KEYS.careerSuite,STUDIO_KEY=STORAGE_KEYS.studio')
        && keys.includes("'hypnograft.career-suite.v1'")
        && keys.includes("'dreamforger.career-suite.v1'");
    },
  },
  {
    file: 'runtime/projects/categories/projects-category-creative-tools.js', expectedOccurrences: 0,
    owner: 'Creative Tools palette and saved Idea Seeds',
    boundary: 'Color Alchemist palette state and saved Idea Seeds use separate fixed namespaces. Palette commits are guarded by the dedicated cross-tab lock, source re-read and read-back verification.',
    verify(source) {
      return source.includes("storageKey='curioid-color-alchemist-palette-v1'")
        && source.includes("storageKey='curioid-idea-seeds-v1'")
        && source.includes("locks.request('curioid:color-alchemist:palette:v1'");
    },
  },
  {
    file: 'runtime/projects/categories/projects-category-operating-systems.js', expectedOccurrences: 11,
    owner: 'Doors98 and shared operating-system binders',
    boundary: 'The shared safeSet preference writer is caller-proven across 46 sites and five localStorage operations; its deferred Language Studio key is bound to the finite draftKey() builder. The local-write failure classifier is proven across eight app-specific writers and eight exact keys. safeSetUnlocked C: fallback, stored-list readers/mutators, shared safeGet cache and icon-layout loops are also proven. Generic list restore and Personal Rooms helpers remain open. Favorites/Recent helpers have complete symbol-bound callers over two immutable keys; the C: and Key Return fallback helpers have complete caller sets over their two exact list keys, and paired-write freeze recovery is bounded to the C: files key. All non-storage parameter uses are separately counted and allowlisted.',
    verify(source, allSources, helperProofsByFile) {
      const settingNames = [
        'wallpaper', 'accent', 'scale', 'clock-format', 'labels', 'confirm-actions',
        'icon-scale', 'font-style', 'window-alpha', 'window-shadow', 'motion',
        'compact-dock', 'high-contrast', 'large-text', 'texture', 'window-shape',
        'titlebar', 'dock-scale', 'taskbar-tone', 'taskbar-size', 'expert-mode',
        'sound-enabled', 'sound-volume',
      ];
      const settingsStart = source.indexOf('const settings=[');
      const settingsEnd = source.indexOf('];const saved=await persistSettingsBatch(settings)', settingsStart);
      const settingsDefinition = settingsStart >= 0 && settingsEnd > settingsStart
        ? source.slice(settingsStart, settingsEnd)
        : '';
      const proofs = helperProofsByFile.get('runtime/projects/categories/projects-category-operating-systems.js');
      const read = proofs?.get('readDoorAppIds');
      const write = proofs?.get('writeDoorAppIds');
      const classify = proofs?.get('classifyDoorsShortcutWriteOutcome');
      const loadFallback = proofs?.get('loadDriveFallback');
      const writeFallback = proofs?.get('writeDriveFallback');
      const freezeFallback = proofs?.get('freezeDriveFallbackAfterPartialWrite');
      const safeSetUnlocked = proofs?.get('safeSetUnlocked');
      const safeGet = proofs?.get('safeGet');
      const safeSet = proofs?.get('safeSet');
      const writeFailure = proofs?.get('curioidClassifyLocalWriteFailure');
      return safeGet?.callSites === 79 && safeGet.storageReferences === 1
        && safeSet?.callSites === 46 && safeSet.storageReferences === 5
        && safeSet.keys.every(key => DOORS98_SAFE_GET_KEY_DOMAIN.includes(key))
        && writeFailure?.callSites === 8 && writeFailure.storageReferences === 1
        && JSON.stringify(writeFailure.keys) === JSON.stringify(DOORS98_LOCAL_WRITE_FAILURE_KEY_DOMAIN)
        && JSON.stringify(safeGet.keys) === JSON.stringify(DOORS98_SAFE_GET_KEY_DOMAIN)
        && safeSetUnlocked?.callSites === 4 && safeSetUnlocked.storageReferences === 2
        && JSON.stringify(safeSetUnlocked.keys) === JSON.stringify(DOORS98_DRIVE_FALLBACK_KEY_DOMAIN)
        && source.includes('safeGet=(key')
        && source.includes('readDoors98StoredList=(key')
        && source.includes('mutateDoors98StoredList=async(key,mutator')
        && source.includes('withDoors98SystemRestoreLock')
        && source.includes('curioid-doors98-${setting}')
        && source.includes("DOORS_APP_FAVORITES_KEY='curioid-doors98-app-favorites-v1'")
        && source.includes("DOORS_APP_RECENT_KEY='curioid-doors98-app-recent-v1'")
        && source.includes("const filesKey='curioid-doors98-files-v1',recycleKey='curioid-doors98-recycle-v1'")
        && read?.callSites === 2 && read.storageReferences === 1
        && write?.callSites === 2 && write.storageReferences === 3
        && classify?.callSites === 1 && classify.storageReferences === 1
        && loadFallback?.callSites === 2 && loadFallback.storageReferences === 1
        && writeFallback?.callSites === 4 && writeFallback.storageReferences === 4
        && freezeFallback?.callSites === 1 && freezeFallback.storageReferences === 1
        && safeSetUnlocked?.callSites === 4 && safeSetUnlocked.storageReferences === 2
        && JSON.stringify(safeSetUnlocked.keys) === JSON.stringify(DOORS98_DRIVE_FALLBACK_KEY_DOMAIN)
        && proofs?.get('readDoors98StoredList')?.callSites === 16
        && proofs?.get('mutateDoors98StoredList')?.callSites === 14
        && JSON.stringify(proofs?.get('readDoors98StoredList')?.keys) === JSON.stringify(DOORS98_STORED_LIST_KEY_DOMAIN)
        && JSON.stringify(proofs?.get('mutateDoors98StoredList')?.keys) === JSON.stringify(DOORS98_STORED_LIST_KEY_DOMAIN)
        && [read,write,classify].every(proof => JSON.stringify(proof.keys) === JSON.stringify(DOORS98_APP_ID_KEY_DOMAIN))
        && [loadFallback,writeFallback].every(proof => JSON.stringify(proof.keys) === JSON.stringify(DOORS98_DRIVE_FALLBACK_KEY_DOMAIN))
        && JSON.stringify(freezeFallback.keys) === JSON.stringify(DOORS98_CDRIVE_FILE_KEY_DOMAIN)
        && settingNames.every(name => settingsDefinition.includes("['" + name + "',")) 
        && proofs?.get('iconLayoutStorageReadLoop')?.loopCount === 1
        && proofs?.get('iconLayoutStorageReadLoop')?.storageReferences === 1
        && JSON.stringify(proofs?.get('iconLayoutStorageReadLoop')?.keys) === JSON.stringify(DOORS98_ICON_LAYOUT_STORAGE_KEY_DOMAIN)
        && proofs?.get('iconLayoutStorageReadLoop')?.parameterUses?.['index:snapshot'] === 1
        && proofs?.get('iconLayoutStorageSaveLoop')?.loopCount === 1
        && proofs?.get('iconLayoutStorageSaveLoop')?.storageReferences === 1
        && JSON.stringify(proofs?.get('iconLayoutStorageSaveLoop')?.keys) === JSON.stringify(DOORS98_ICON_LAYOUT_STORAGE_KEY_DOMAIN)
        && proofs?.get('iconLayoutStorageSaveLoop')?.parameterUses?.['index:iconLayoutStorageSnapshot'] === 1;
    },
  },
  {
    file: 'runtime/projects/categories/projects-category-strange-archives.js', expectedOccurrences: 0,
    owner: 'Strange Archives saved collections',
    boundary: 'The shared mutator has exactly three symbol-bound direct callers for Missing Minutes, Unreturned Doors and Atlas claims; the three key arguments are immutable exact-inventory constants and the key parameter is used only in four direct localStorage operations.',
    verify(source, allSources, helperProofsByFile) {
      const proof = helperProofsByFile.get('runtime/projects/categories/projects-category-strange-archives.js')?.get('mutateStrangeArchiveCollection');
      return source.includes('function mutateStrangeArchiveCollection(key')
        && source.includes("locks.request('curioid:strange-archives:collections:v1'")
        && source.includes("storageKey='curioid-museum-favorites-v2'")
        && source.includes("key='curioid-atlas-claims-v1'")
        && proof?.callSites === 3 && proof.storageReferences === 4
        && JSON.stringify(proof.keys) === JSON.stringify(STRANGE_ARCHIVE_COLLECTION_KEY_DOMAIN);
    },
  },
  {
    file: 'runtime/projects/categories/projects-category-tiny-games.js', expectedOccurrences: 0,
    owner: 'Tiny Games per-game best records',
    boundary: 'Both shared score helpers have complete, symbol-bound caller sets. Every call passes one of five exact owner keys; all parameter uses are direct localStorage key arguments.',
    verify(source, allSources, helperProofsByFile) {
      const proofs = helperProofsByFile.get('runtime/projects/categories/projects-category-tiny-games.js');
      const commit = proofs?.get('commitTinyGameBest');
      const read = proofs?.get('readTinyGameBest');
      return source.includes('function commitTinyGameBest(key, candidate')
        && source.includes('function readTinyGameBest(key')
        && source.includes("locks.request('curioid:tiny-games:best-scores:v1'")
        && commit?.callSites === 5 && commit.storageReferences === 4
        && read?.callSites === 5 && read.storageReferences === 1
        && JSON.stringify(commit.keys) === JSON.stringify(TINY_GAME_BEST_KEY_DOMAIN)
        && JSON.stringify(read.keys) === JSON.stringify(TINY_GAME_BEST_KEY_DOMAIN);
    },
  },
  {
    file: 'runtime/projects/categories/projects-category-web-experiments.js', expectedOccurrences: 0,
    owner: 'Web Experiments Dream Index and Kineta Hyperion champions',
    boundary: 'Dream Index fragments and Kineta Hyperion champion records retain separate fixed namespaces; the shared storageKey name is treated as ambiguous until each call site is resolved.',
    verify(source) {
      return source.includes("storageKey='curioid-dream-index-fragments-v3'")
        && source.includes("storageKey = 'kineta-hyperion-champions-v1'")
        && source.includes('localStorage.getItem(storageKey)')
        && source.includes('localStorage.setItem(storageKey,serialized)');
    },
  },
  {
    file: 'runtime/projects/os/projects-os-aether.js', expectedOccurrences: 0,
    owner: 'Aether workspace index',
    boundary: 'localStorage holds the fixed recovery index; workspace content is stored in the aether-os-local-v1 IndexedDB workspaces store.',
    verify(source) {
      return source.includes("WORKSPACE_KEY='aether-os-workspace-index-v1'")
        && source.includes("IDB_NAME='aether-os-local-v1'")
        && source.includes("transaction('workspaces'");
    },
  },
  {
    file: 'runtime/projects/os/projects-os-echonoise.js', expectedOccurrences: 0,
    owner: 'Echonoise Studio',
    boundary: 'Audio/theme safeGet and safeSet have four exact symbol-bound callers over four immutable preference keys; guardedLocalRestore has one exact caller using the immutable session key. guardedLocalWrite forwards exactly three state/Songbook/Lexicon store keys to guardedLocalWriteUnlocked, whose four direct callers add the separately bounded imported sound-palette archive key. All low-level write operations are source-bound to the four exact Echonoise store keys.',
    verify(source, allSources, helperProofsByFile) {
      const proofs = helperProofsByFile.get('runtime/projects/os/projects-os-echonoise.js');
      const read = proofs?.get('safeGet');
      const write = proofs?.get('safeSet');
      const restore = proofs?.get('guardedLocalRestore');
      const writeCoordinator = proofs?.get('guardedLocalWrite');
      const writeUnlocked = proofs?.get('guardedLocalWriteUnlocked');
      return source.includes("KEY='curioid-echonoise-state-v1'")
        && source.includes("BOOK='curioid-echonoise-songbook-v1'")
        && source.includes("LEXICON_BOOK='curioid-echonoise-lexicon-studies-v1'")
        && source.includes("const safeGet=(k")
        && source.includes("const safeSet=(k,v)")
        && source.includes("const guardedLocalRestore=(key")
        && source.includes('guardedLocalWriteUnlocked')
        && read?.callSites === 4 && read.storageReferences === 1
        && write?.callSites === 4 && write.storageReferences === 2
        && restore?.callSites === 1 && restore.storageReferences === 5
        && writeCoordinator?.callSites === 3 && writeCoordinator.storageReferences === 0
        && JSON.stringify(writeCoordinator.keys) === JSON.stringify(ECHONOISE_GUARDED_WRITE_KEY_DOMAIN)
        && writeUnlocked?.callSites === 4 && writeUnlocked.storageReferences === 4
        && JSON.stringify(writeUnlocked.keys) === JSON.stringify(ECHONOISE_WRITE_KEY_DOMAIN)
        && source.includes("const paletteKey='curioid-echonoise-imported-sound-palettes-v1'")
        && JSON.stringify(read.keys) === JSON.stringify(ECHONOISE_PREFERENCE_KEY_DOMAIN)
        && JSON.stringify(write.keys) === JSON.stringify(ECHONOISE_PREFERENCE_KEY_DOMAIN)
        && JSON.stringify(restore.keys) === JSON.stringify(ECHONOISE_SESSION_ROLLBACK_KEY_DOMAIN);
    },
  },
  {
    file: 'runtime/projects/os/projects-os-food-foundry.js', expectedOccurrences: 0,
    owner: 'Food Foundry',
    boundary: 'The safeGet and safeSet const-arrow helpers each have one direct, symbol-bound caller using the immutable THEME_KEY; safeGet uses its key parameter once and safeSet uses it twice, only in direct localStorage operations.',
    verify(source, allSources, helperProofsByFile) {
      const proofs = helperProofsByFile.get('runtime/projects/os/projects-os-food-foundry.js');
      const read = proofs?.get('safeGet');
      const write = proofs?.get('safeSet');
      return source.includes("KEY='curioid-food-foundry-v2'")
        && source.includes("OLD_KEY='curioid-food-foundry-v1'")
        && source.includes("THEME_KEY='curioid-nourish-os-theme-v1'")
        && source.includes("const safeGet=(key")
        && source.includes("const safeSet=(key,value)")
        && read?.callSites === 1 && read.storageReferences === 1
        && write?.callSites === 1 && write.storageReferences === 2
        && JSON.stringify(read.keys) === JSON.stringify(FOOD_FOUNDRY_THEME_KEY_DOMAIN)
        && JSON.stringify(write.keys) === JSON.stringify(FOOD_FOUNDRY_THEME_KEY_DOMAIN);
    },
  },
  {
    file: 'runtime/projects/projects-core.js', expectedOccurrences: 43,
    owner: 'CURIOID kernel and cross-experience storage services',
    boundary: 'Includes owner/service/record-scoped local-service fallback keys and tombstones, app-package keys, global preferences, workflow state and the restore journal. The shared local-preference mutator has exactly two symbol-bound callers: one fixed shared-sound key and one experience-scoped desktop key governed by the existing bounded dynamic family.',
    verify(source, allSources, helperProofsByFile) {
      const journalStart = source.indexOf('function kernelLocalImportJournalValidate(job, owner)');
      const journalEnd = source.indexOf('function kernelLocalImportJournalWrite', journalStart);
      const journalValidation = journalStart >= 0 && journalEnd > journalStart
        ? source.slice(journalStart, journalEnd)
        : '';
      const proof = helperProofsByFile.get('runtime/projects/projects-core.js')?.get('curioidMutateLocalPreference');
      return source.includes("CURIOID_LOCAL_SERVICE_PREFIX = 'curioid-local-service-v1:'")
        && source.includes("CURIOID_LOCAL_SERVICE_TOMBSTONE_PREFIX = 'curioid-local-service-delete-v1:'")
        && source.includes('function kernelLocalRecordKey(owner, service, id)')
        && source.includes('CURIOID_LOCAL_SERVICE_IDS')
        && source.includes('curioidAppPackageDataKey')
        && source.includes("const storageKey = 'curioid-shared-os-sounds-v1'")
        && source.includes("const prefKey=`curioid-user-desktop-v1:${experienceId}`")
        && proof?.callSites === 2 && proof.storageReferences === 4
        && JSON.stringify(proof.keys) === JSON.stringify(CURIOID_LOCAL_PREFERENCE_KEY_DOMAIN)
        && journalValidation.includes("change.key.startsWith(ownerPrefix)")
        && journalValidation.includes('CURIOID_LOCAL_SERVICE_IDS.has(service)')
        && journalValidation.includes('kernelLocalRecordKey(owner, service, id) !== change.key')
        && journalValidation.includes('markerChanges')
        && journalValidation.includes('fallbackChanges');
    },
  },
  {
    file: 'runtime/site-runtime-current.js', expectedOccurrences: 10,
    owner: 'CURIOID site-level state and recovery',
    boundary: 'Site session, recents, memory preference, user collections, global audio/UI preferences and controlled recovery imports. The favorites/recent list reader and writer have complete symbol-bound caller sets over the two source-declared list namespaces; payload-derived recovery keys remain unresolved pending their validated import/export contract.',
    verify(source, allSources, helperProofsByFile) {
      const proofs = helperProofsByFile.get('runtime/site-runtime-current.js');
      const read = proofs?.get('readSiteIds');
      const write = proofs?.get('storeSiteIds');
      return source.includes("const SITE_FAVORITES_KEY = 'curioid-site-favorites-v1'")
        && source.includes("const SITE_RECENTS_KEY = 'curioid-site-recents-v1'")
        && source.includes('function readSiteIds(key')
        && source.includes('async function storeSiteIds(key')
        && source.includes('SITE_SESSION_KEY')
        && source.includes('SITE_MEMORY_PREFERENCE_KEY')
        && source.includes('USER_COLLECTIONS_STORAGE_KEY')
        && source.includes('importSiteRecoveryCopy')
        && source.includes("const CURIOID_RELEASE_SCOPE = new URL('.', window.location.href).pathname")
        && source.includes('curioid:update-prompt:${CURIOID_RELEASE_SCOPE}:v2')
        && source.includes('curioid:active-release:${CURIOID_RELEASE_SCOPE}:v2')
        && write?.callSites === 4 && write.storageReferences === 7
        && read?.callSites === 7 && read.storageReferences === 1
        && [read,write].every(proof => JSON.stringify(proof.keys) === JSON.stringify(SITE_SHORTCUT_KEY_DOMAIN));
    },
  },
];
const computedArgumentCounts = new Map();
for (const item of unresolvedArguments) computedArgumentCounts.set(item.file, (computedArgumentCounts.get(item.file) || 0) + 1);
const expectedComputedArgumentCounts = computedArgumentOwnerContracts.filter(({expectedOccurrences})=>expectedOccurrences>0).map(({file,expectedOccurrences})=>[file,expectedOccurrences]).sort(([a],[b])=>a.localeCompare(b));
const observedComputedArgumentCounts = [...computedArgumentCounts].sort(([a],[b])=>a.localeCompare(b));
const unresolvedCallGroupMap = new Map();
for (const item of unresolvedArguments) {
  const identity = JSON.stringify([item.file, item.method, item.argumentForm, item.helper, item.argument]);
  let group = unresolvedCallGroupMap.get(identity);
  if (!group) {
    group = {
      file: item.file,
      method: item.method,
      argumentForm: item.argumentForm,
      helper: item.helper,
      argument: item.argument,
      lines: [],
      callSites: [],
    };
    unresolvedCallGroupMap.set(identity, group);
  }
  group.lines.push(item.line);
  group.callSites.push({ line: item.line, expression: item.callsite });
}
const unresolvedCallGroups = [...unresolvedCallGroupMap.values()]
  .map(group => ({
    ...group,
    count: group.lines.length,
    lines: [...group.lines].sort((a, b) => a - b),
    callSites: [...group.callSites].sort((a, b) => a.line - b.line || a.expression.localeCompare(b.expression)),
  }))
  .sort((a, b) => a.file.localeCompare(b.file)
    || a.helper.localeCompare(b.helper)
    || a.method.localeCompare(b.method)
    || a.argumentForm.localeCompare(b.argumentForm)
    || b.count - a.count
    || a.argument.localeCompare(b.argument));
assert.equal(
  unresolvedCallGroups.reduce((total, group) => total + group.count, 0),
  unresolvedArguments.length,
  'Every unresolved localStorage call must appear exactly once in the grouped diagnostic.',
);
for (const group of unresolvedCallGroups) {
  assert.ok(['getItem', 'setItem', 'removeItem'].includes(group.method),
    'Unexpected unresolved localStorage operation: ' + group.method);
  assert.equal(group.lines.length, group.count,
    'Unresolved localStorage diagnostic line count differs from its call count: ' + group.file);
  assert.ok(group.lines.every(line => Number.isInteger(line) && line > 0),
    'Unresolved localStorage diagnostic contains an invalid source line: ' + group.file);
  assert.ok(group.argumentForm && group.helper && group.callSites.length === group.count,
    'Every unresolved localStorage group must include argument form, helper and exact callsite diagnostics: ' + group.file);
  assert.ok(group.callSites.every(site => Number.isInteger(site.line) && site.expression.length > 0),
    'Unresolved localStorage diagnostic contains an invalid callsite: ' + group.file);
}
process.stdout.write('LEXICAL_STORAGE_DIAGNOSTIC ' + JSON.stringify({
  total: unresolvedArguments.length,
  perFile: observedComputedArgumentCounts,
  groups: unresolvedCallGroups,
}) + '\\n');
assert.equal(unresolvedArguments.length, 102, 'The computed localStorage argument baseline changed. Review every added, removed or newly classifiable expression.');
assert.deepEqual(observedComputedArgumentCounts, expectedComputedArgumentCounts, 'Computed localStorage expressions must remain inside the reviewed owner modules and per-file counts.');
for (const key of TINY_GAME_BEST_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Tiny Games best-score key must be explicitly inventoried: ' + key);
for (const key of STRANGE_ARCHIVE_COLLECTION_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Strange Archives collection key must be explicitly inventoried: ' + key);
for (const key of FOOD_FOUNDRY_THEME_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Food Foundry theme key must be explicitly inventoried: ' + key);
for (const key of ECHONOISE_PREFERENCE_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Echonoise preference key must be explicitly inventoried: ' + key);
for (const key of ECHONOISE_SESSION_ROLLBACK_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Echonoise rollback key must be explicitly inventoried: ' + key);
for (const key of DOORS98_APP_ID_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Doors98 app shortcut key must be explicitly inventoried: ' + key);
for (const key of DOORS98_DRIVE_FALLBACK_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Doors98 fallback list key must be explicitly inventoried: ' + key);
for (const key of DOORS98_CDRIVE_FILE_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Doors98 paired C: key must be explicitly inventoried: ' + key);
for (const key of VISITOR_TOOLBOX_STORE_KEY_DOMAIN) assert.ok(exactKeys.has(key), 'Visitor Toolbox storage key must be explicitly inventoried: ' + key);
for (const contract of computedArgumentOwnerContracts) {
  const source = sourceByFile.get(contract.file);
  assert.ok(source, 'Computed localStorage owner module is missing: ' + contract.file);
  assert.ok(contract.verify(source, sourceByFile, verifiedHelperKeyProofsByFile), 'Computed localStorage owner boundary changed for ' + contract.file + ' (' + contract.owner + '). Review the source and inventory before changing this contract.');
}

for (const key of ["curioid-doors98-restore-points-v1","curioid-doors98-user-rooms-v1","curioid-doors98-sticky-v9","curioid.doors98.curioapp-trusted-publishers.v1","curioid-doors98-layout-free-v9","curioid-doors98-recycle-v1","curioid-doors98-files-v1"]) {
  assert.ok([...observed.values()].some(item => item.key === key),
    'A source-declared Doors98 storage key was not resolved through its lexical binding: ' + key);
}
for (const key of ["curioid-doors98-restore-points-v1","curioid-doors98-user-rooms-v1","curioid-doors98-sticky-v9","curioid.doors98.curioapp-trusted-publishers.v1","curioid-doors98-layout-free-v9","curioid-doors98-recycle-v1","curioid-doors98-files-v1","curioid-last-corridor-progress-v2"]) {
  assert.ok([...observed.values()].some(item => item.key === key),
    'A source-declared storage key was not resolved through its lexical binding: ' + key);
}
assert.deepEqual(uncovered, [], 'Legacy source contains persistent localStorage keys that are not in the exact-key inventory, a reviewed owner pattern, or the explicit non-portable exclusion list.');
for (const rule of dynamicDatabaseOpenClassifications) {
  assert.equal(
    rule.observedOccurrences,
    rule.expectedOccurrences,
    'Dynamic IndexedDB owner contract changed for ' + rule.file + ' (' + rule.owner + '). Reconcile the opener and its allowlist before updating this expected count.',
  );
}
assert.equal(observedDuoQaProbeCalls, 3, 'DUO localEnvironmentChecks must contain exactly three verified temporary probe operations.');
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
  computedArgumentOwnerInventory: computedArgumentOwnerContracts.map(({ file, expectedOccurrences, owner, boundary }) => ({ file, expressions: expectedOccurrences, owner, boundary })),
  legacyDatabaseDescriptors: CURIOID_LEGACY_DATABASES.length,
  currentOwnedIndexedDbNames: [...currentDatabaseNames],
  observedIndexedDbOpenSites: observedDatabaseOpens.size,
  distinctStaticIndexedDbNames: new Set([...observedDatabaseOpens.values()].map(item => item.databaseName)).size,
  excludedTemporaryIndexedDbOpenSites: excludedTemporaryDatabaseOpens.length,
  excludedTemporaryIndexedDbExamples: excludedTemporaryDatabaseOpens.slice(0, 8),
  unresolvedIndexedDbOpenArguments: unresolvedDatabaseArguments.length,
  guardedDynamicIndexedDbOpenSites: dynamicDatabaseOpenClassifications.map(({ file, owner, expectedOccurrences, observedOccurrences, reason }) => ({ file, owner, expectedOccurrences, observedOccurrences, reason })),
  unresolvedIndexedDbOpenExamples: unresolvedDatabaseArguments.slice(0, 12),
  descriptorsWithoutStaticOpen: CURIOID_LEGACY_DATABASES
    .filter(item => ![...observedDatabaseOpens.values()].some(entry => entry.databaseName === item.databaseName))
    .map(item => item.databaseName),
}));
