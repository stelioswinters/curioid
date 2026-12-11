'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const home = read('index.html');
const core = read('projects-core.js');
const tools = read('projects-category-creative-tools.js');
const operatingSystems = read('projects-category-operating-systems.js');
const umbraBinder = read('projects-os-umbra.js');
const echonoiseBinder = read('projects-os-echonoise.js');
const runtime = read('site-runtime-current.js');
const worker = read('service-worker-current.js');
const projectStyles = read('projects-styles.css');
const releaseVerifier = read('.github/scripts/verify-curioid-release.mjs');
const browserSuite = read('.github/scripts/test-curioid-browser.cjs');
const healthCheck = read('health-check.js');
const osInventory = JSON.parse(read('.github/docs/operating-systems-inventory.json'));
const foodExpedition = require(path.join(ROOT, 'projects-os-food-foundry-expedition-engine.js'));

function catalogueIds() {
  const match = core.match(/const CURIOID_ALL_MODULE_IDS = Object\.freeze\((\[[\s\S]*?\])\);/);
  assert.ok(match, 'The canonical project module ID registry must exist.');
  return new Set(JSON.parse(match[1]));
}

test('public New & Updated history starts fresh with one current entry', () => {
  const updatesStart = home.indexOf('id="notificationUpdatesView"');
  assert.notEqual(updatesStart, -1, 'The release-history panel must exist.');
  const updatesEnd = home.indexOf('</div>', updatesStart);
  assert.ok(updatesEnd > updatesStart, 'The update-history panel must close correctly.');
  const updatesMarkup = home.slice(updatesStart, updatesEnd);
  const entries = updatesMarkup.match(/<article>/g) || [];
  assert.equal(entries.length, 1, 'Only the new starting entry should be visible in the update history.');
  assert.ok(updatesMarkup.includes('<small>v0.1.622</small>'), 'The single current release entry must be present.');
  assert.ok(updatesMarkup.includes('Unified studios and Food Foundry Expeditions'), 'The current release entry must describe the launch and recovery test improvements.');
  for (const oldRelease of ['v0.1.617','v0.1.614','v0.1.613']) assert.ok(!updatesMarkup.includes(oldRelease), 'Prior release history should be cleared: ' + oldRelease);
  assert.ok(home.includes('New &amp; Updated <span>1</span>'), 'The notification badge must match the one-entry history.');
});

test('Doors98 restore journal is excluded only after recovery is complete', () => {
  assert.ok(core.includes("'Doors98_C_Memory': new Set(['items','handles','restoreJournal'])"),
    'The Doors98 restore journal must be recognized in the database schema.');
  assert.ok(core.includes("excluded: name === 'Doors98_C_Memory' && ['handles','restoreJournal'].includes(storeName)"),
    'Folder handles and the profile-local restore journal must both be marked as non-portable.');
  assert.ok(core.includes("storeName !== 'restoreJournal'"),
    'The restore journal must still be inspected during the consistent readonly snapshot.');
  assert.ok(core.includes("snapshot.name === 'restoreJournal' && snapshot.values.length"),
    'A pending Doors98 recovery journal must block portable backup creation.');
  assert.ok(core.includes("store.name === 'restoreJournal' && (!store.excluded || store.records.length)"),
    'Imported backups must never replay a Doors98 write-ahead journal.');
  assert.ok(core.includes('if (store.excluded) return false;'),
    'Excluded stores must not force unnecessary database schema upgrades during restore.');
  assert.ok(core.includes("['handles','restoreJournal'].includes(storeName)"),
    'Health diagnostics must disclose both Doors98 transient stores as excluded.');
});

test('full-system backup preserves every current Kernel store', () => {
  const requiredStart = core.indexOf('const CURIOID_KERNEL_REQUIRED_STORES = Object.freeze({');
  assert.notEqual(requiredStart, -1, 'The Kernel required-store schema must be defined.');
  const requiredEnd = core.indexOf('\n  });', requiredStart);
  assert.ok(requiredEnd > requiredStart, 'The Kernel required-store schema must close correctly.');
  const requiredBlock = core.slice(requiredStart, requiredEnd);
  const requiredStores = requiredBlock.split('\n').map(line => {
    const colon = line.indexOf(':');
    if (colon < 0) return null;
    const name = line.slice(0, colon).trim().replace(/^'|'$/g, '');
    return /^[a-z-]+$/.test(name) ? name : null;
  }).filter(Boolean).sort();
  const backupStart = core.indexOf("'curioid-kernel-v1': new Set([");
  assert.notEqual(backupStart, -1, 'The full-system backup must declare its Kernel store allowlist.');
  const backupEnd = core.indexOf('])', backupStart);
  assert.ok(backupEnd > backupStart, 'The Kernel backup store allowlist must close correctly.');
  const backupBlock = core.slice(backupStart, backupEnd);
  const backupArray = backupBlock.slice(backupBlock.indexOf('[') + 1);
  const backupStores = backupArray.split("'").filter((value, index) => index % 2 === 1).sort();
  assert.deepEqual(backupStores, requiredStores,
    'The backup schema must preserve artifacts, permissions, operation idempotency records and import-recovery journals.');
  assert.ok(core.includes("kernelTransaction('local-data-transfers'"),
    'Local-data transfer journals must remain available for post-restore recovery.');
  assert.ok(core.includes("kernelTransaction('host-operations'"),
    'Host-operation idempotency records must remain available for safe retry and reconciliation.');
});

test('full-system backup includes AURA and both HYPNOGRAFT storage generations', () => {
  for (const name of ['hypnograft.workspace', 'dreamforger.workspace']) {
    assert.ok(core.includes(`'${name}'`), `The full-system backup must allowlist ${name}.`);
  }
  assert.ok(core.includes("'hypnograft.workspace': new Set(['records','meta'])"),
    'The current HYPNOGRAFT workspace must preserve both record and metadata stores.');
  assert.ok(core.includes("'dreamforger.workspace': new Set(['records','meta'])"),
    'The legacy HYPNOGRAFT workspace must remain available for recovery.');
  for (const key of [
    'aura-recreation-record-v1',
    'aura-stratoladder-permanent-graveyard-v1',
    'hypnograft.archive.v1',
    'hypnograft.studio.v1',
    'hypnograft.career-suite.v1',
    'hypnograft.shell-preferences.v1',
    'dreamforge.archive.v1',
    'dreamforge.studio.v1',
    'dreamforger.career-suite.v1',
    'dreamforge.shell-preferences.v1',
    'curioids_save_v4',
    'clipboard-board-v1'
  ]) {
    assert.ok(core.includes(`'${key}'`), `Full-system backup must explicitly include ${key}.`);
  }
  assert.ok(core.includes("const OS_BACKUP_EXCLUDED_DATABASES = new Set(['curioid-downloads-connection-v1'])"),
    'Browser-bound Downloads directory handles must remain deliberately excluded.');
  assert.ok(core.includes("const OS_BACKUP_EXCLUDED_LOCALSTORAGE_KEYS = new Set(['curioid.doors98.curioapp-trusted-publishers.v1'])"),
    'Portable restore must never grant trusted-publisher decisions to imported backup data.');
  assert.ok(core.includes('!OS_BACKUP_EXCLUDED_LOCALSTORAGE_KEYS.has(key)'),
    'Explicit security-sensitive localStorage exclusions must be enforced before backup capture.');
  assert.ok(core.includes('const existing = await indexedDB.databases()'),
    'Backup capture must enumerate existing databases and never create missing databases.');
  assert.ok(core.includes('if (!database.name || !OS_BACKUP_DATABASES.has(database.name)) continue'),
    'Only allowlisted existing databases may enter a full-system backup.');
});


test('OS dependency inventory matches canonical routes, loaders, storage and backup contracts', () => {
  // Lazy-loaded source contracts must be audited against the file that owns
  // the implementation. A category bundle is only a loader after extraction.
  const singerContract = healthCheck.match(/const singerChecks=\{([^}]+)\};/);
  assert.ok(singerContract, 'The Health Check must retain the dedicated Phoneme Singer audit.');
  for (const token of ['dedicatedVowel:echonoiseSource.includes(', 'harmonicSource:echonoiseSource.includes(', 'modeRouting:echonoiseSource.includes(', 'consonantEnvelope:echonoiseSource.includes(', 'phonemeTiming:echonoiseSource.includes(']) {
    assert.ok(singerContract[1].includes(token), 'Phoneme Singer source audits must read the standalone Echonoise module: ' + token);
  }
  assert.ok(!singerContract[1].includes('osSource.includes('), 'The Phoneme Singer audit must not inspect the OS category loader.');
  assert.ok(healthCheck.includes('const echonoiseChecks={'), 'The Health Check must retain the Echonoise fullscreen/taskbar audit.');
  for (const token of ['fullscreenListener:echonoiseSource.includes(', 'mainRestore:echonoiseSource.includes(', 'mainVisibility:echonoiseSource.includes(', 'taskbarRestore:echonoiseSource.includes(']) {
    assert.ok(healthCheck.includes(token), 'Echonoise fullscreen/taskbar audits must read the standalone module: ' + token);
  }
  const echonoiseFullscreenStart = healthCheck.indexOf('const echonoiseChecks={');
  const echonoiseFullscreenEnd = healthCheck.indexOf('\n', echonoiseFullscreenStart);
  const echonoiseFullscreenSource = healthCheck.slice(echonoiseFullscreenStart, echonoiseFullscreenEnd);
  assert.ok(!echonoiseFullscreenSource.includes('osSource.includes('), 'Echonoise fullscreen audit must not inspect the OS category loader.');
  const echonoiseSource = read('projects-os-echonoise.js');
  const echonoiseStyles = read('projects-styles.css');
  assert.ok(echonoiseSource.includes('data-eno-navigator-toggle'), 'Echonoise must expose a Studio Navigator control.');
  assert.ok(echonoiseSource.includes('data-eno-studio-navigator'), 'Echonoise must expose its Studio Navigator panel.');
  assert.ok(echonoiseSource.includes('data-eno-dock-windows'), 'Echonoise must preserve its open-window dock.');
  assert.ok(echonoiseSource.includes('dataset.enoMainDock'), 'The main Sound Studio window must have a matching dock button data property.');
  assert.ok(echonoiseSource.includes('dataset.enoDockWindow'), 'Auxiliary studio windows must use the matching dock button data property.');
  assert.ok(echonoiseSource.includes('Open Studio Navigator'), 'The Navigator control must have a clear accessible name.');
  assert.ok(!echonoiseSource.includes('data-eno-start-toggle') && !echonoiseSource.includes('data-eno-start-menu'), 'Echonoise must not retain old Start-menu controls.');
  assert.ok(!echonoiseSource.includes('eno-desktop-icons') && !echonoiseSource.includes('eno-system-menu'), 'Echonoise must not render desktop shortcuts or an OS system menu.');
  assert.ok(!echonoiseStyles.includes('.eno-desktop-icons') && !echonoiseStyles.includes('.eno-start-menu') && !echonoiseStyles.includes('.eno-taskbar'), 'Echonoise CSS must not retain the retired desktop/start/taskbar shell.');
  assert.ok(echonoiseStyles.includes('.echonoise-os>.eno-topbar{display:flex!important;'), 'Echonoise topbar must explicitly override legacy OS chrome hiding rules.');
  assert.ok(echonoiseStyles.includes('.echonoise-os>.eno-topbar>.eno-studio-actions{display:flex!important;}'), 'Studio Navigator controls must remain visible after legacy and responsive CSS rules.');
  const inventory = osInventory;
  assert.equal(inventory.format, 'curioid-operating-system-inventory');
  assert.equal(inventory.schema_version, 1);

  const quotedStrings = source => [...source.matchAll(/'([^']+)'|"([^"]+)"/g)].map(item => item[1] || item[2]);
  const declaredSet = (source, name) => {
    const start = source.indexOf('const ' + name + ' = new Set([');
    assert.notEqual(start, -1, name + ' declaration must exist.');
    const end = source.indexOf(']);', start);
    assert.ok(end > start, name + ' declaration must close.');
    return quotedStrings(source.slice(start, end)).sort();
  };
  const expectedOsIds = [...inventory.product_structure.registered_operating_system_category_ids].sort();
  assert.deepEqual(declaredSet(core, 'OS_PROJECT_IDS'), expectedOsIds);

  const registrationStart = operatingSystems.indexOf('window.CurioidProjects.registerCategory("operating-systems", {');
  const registrationEnd = operatingSystems.indexOf('\n  });', registrationStart);
  assert.ok(registrationStart >= 0 && registrationEnd > registrationStart, 'OS category registration must exist.');
  const registeredIds = operatingSystems.slice(registrationStart, registrationEnd).split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('"') && line.includes('": ['))
    .map(line => line.slice(1, line.indexOf('"', 1)))
    .sort();
  assert.deepEqual(registeredIds, expectedOsIds);

  const categoryStart = runtime.indexOf('{ id: "operating-systems"');
  const roomsStart = runtime.indexOf('rooms: [', categoryStart);
  const roomsEnd = runtime.indexOf(']', roomsStart);
  assert.ok(categoryStart >= 0 && roomsStart > categoryStart && roomsEnd > roomsStart, 'Runtime OS category rooms must exist.');
  const roomIds = quotedStrings(runtime.slice(roomsStart, roomsEnd)).sort();
  assert.deepEqual(roomIds, [...inventory.product_structure.category_room_ids_including_hosted_sandbox].sort());
  assert.ok(roomIds.includes('sandbox-os') && !registeredIds.includes('sandbox-os'),
    'Sandbox must remain documented as a Doors98-hosted desktop.');

  const aliasStart = runtime.indexOf('const WORKSPACE_APP_ALIASES = Object.freeze({');
  const aliasEnd = runtime.indexOf('\n      });', aliasStart);
  assert.ok(aliasStart >= 0 && aliasEnd > aliasStart, 'Workspace alias table must exist.');
  const aliases = {};
  for (const line of runtime.slice(aliasStart, aliasEnd).split('\n')) {
    if (!line.includes('Object.freeze({ parentId:')) continue;
    const tokens = line.split('"');
    if (tokens.length < 6) continue;
    aliases[tokens[1]] = {parent_id:tokens[3],mode_id:tokens[5]};
  }
  assert.deepEqual(aliases, inventory.compatibility.workspace_aliases);
  assert.ok(runtime.includes("const LEGACY_ROOM_ID_ALIASES = Object.freeze({ dreamforger:'hypnograft' });"));
  assert.deepEqual(inventory.compatibility.legacy_room_id_aliases, {dreamforger:'hypnograft'});

  assert.deepEqual(declaredSet(core, 'OS_BACKUP_DATABASES'), [...inventory.storage.full_system_backup.indexeddb_databases].sort());
  assert.deepEqual(declaredSet(core, 'OS_BACKUP_EXCLUDED_DATABASES'), Object.keys(inventory.storage.full_system_backup.excluded_indexeddb).sort());

  const storeStart = core.indexOf('const OS_BACKUP_STORE_NAMES = {');
  const storeEnd = core.indexOf('\n  };', storeStart);
  assert.ok(storeStart >= 0 && storeEnd > storeStart, 'Backup store map must exist.');
  const storeMap = {};
  for (const line of core.slice(storeStart, storeEnd).split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("'") || !trimmed.includes("': new Set([")) continue;
    const keyEnd = trimmed.indexOf("':");
    const arrayStart = trimmed.indexOf('[');
    const arrayEnd = trimmed.indexOf(']', arrayStart);
    storeMap[trimmed.slice(1, keyEnd)] = quotedStrings(trimmed.slice(arrayStart, arrayEnd)).map(x=>x);
  }
  assert.deepEqual(storeMap, inventory.storage.full_system_backup.indexeddb_stores);
  assert.deepEqual(declaredSet(core, 'OS_BACKUP_EXTRA_LOCALSTORAGE_KEYS'), [...inventory.storage.full_system_backup.extra_localstorage_keys].sort());
  assert.deepEqual(declaredSet(core, 'OS_BACKUP_EXCLUDED_LOCALSTORAGE_KEYS'), Object.keys(inventory.storage.full_system_backup.excluded_localstorage).sort());
  assert.ok(core.includes("key.startsWith('curioid-')") && core.includes("key === 'aether-os-workspace-index-v1'"));
  assert.ok(core.includes("const OS_BACKUP_FORMAT = '" + inventory.storage.full_system_backup.format + "';"));
  assert.ok(core.includes('const OS_BACKUP_VERSION = ' + inventory.storage.full_system_backup.version + ';'));

  const kernelStart = core.indexOf('const CURIOID_KERNEL_REQUIRED_STORES = Object.freeze({');
  const kernelEnd = core.indexOf('\n  });', kernelStart);
  assert.ok(kernelStart >= 0 && kernelEnd > kernelStart, 'Kernel required store map must exist.');
  const kernelMap = {};
  for (const line of core.slice(kernelStart, kernelEnd).split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.includes(': [')) continue;
    const colon = trimmed.indexOf(':');
    let key = trimmed.slice(0, colon).trim();
    if (key.startsWith("'") && key.endsWith("'")) key = key.slice(1,-1);
    const open = trimmed.indexOf('['), close = trimmed.indexOf(']',open);
    kernelMap[key] = quotedStrings(trimmed.slice(open,close));
  }
  assert.deepEqual(kernelMap, inventory.storage.kernel_required_store_indexes);

  const categoryAssets = runtime.slice(runtime.indexOf('const PROJECT_CATEGORY_ASSETS = Object.freeze('));
  const osAssetLine = categoryAssets.split('\n').find(line=>line.includes('"operating-systems": { file:'));
  assert.ok(osAssetLine, 'OS category loader pin must exist.');
  const osAssetTokens = osAssetLine.split('"');
  assert.deepEqual({
    file:osAssetTokens[3],sha256:osAssetTokens[5],integrity:osAssetTokens[7]
  },{
    file:inventory.loading_architecture.category_bundle.file,
    sha256:inventory.loading_architecture.category_bundle.sha256,
    integrity:inventory.loading_architecture.category_bundle.integrity
  });
  assert.ok(worker.includes('"projects-category-operating-systems.js": "' + inventory.loading_architecture.category_bundle.sha256 + '"'));

  const binderStart = operatingSystems.indexOf('const OS_BINDER_ASSETS = Object.freeze(');
  const binderEnd = operatingSystems.indexOf('\n  });', binderStart);
  assert.ok(binderStart >= 0 && binderEnd > binderStart, 'OS binder manifest must exist.');
  const binderLines = operatingSystems.slice(binderStart, binderEnd).split('\n');
  const actualBinders = {};
  for (let i=0;i<binderLines.length;i++) {
    const line=binderLines[i].trim();
    if (!line.startsWith("'") || !line.includes("': Object.freeze({")) continue;
    const id=line.split("'")[1];
    const fileLine=binderLines[i+1]||'',hashLine=binderLines[i+2]||'',integrityLine=binderLines[i+3]||'';
    const getValue=value=>value.split("'")[1];
    actualBinders[id]={file:getValue(fileLine),sha256:getValue(hashLine),integrity:getValue(integrityLine)};
  }
  const expectedBinders = Object.fromEntries(inventory.loading_architecture.separate_lazy_binders.map(item=>[
    item.id,{file:item.file,sha256:item.sha256,integrity:item.integrity}
  ]));
  assert.deepEqual(actualBinders, expectedBinders);
  for (const binder of inventory.loading_architecture.separate_lazy_binders) {
    assert.ok(fs.existsSync(path.join(ROOT,binder.file)), binder.file + ' must exist.');
  }
  for (const lexiconFile of inventory.loading_architecture.optional_lexicon.files) {
    assert.ok(fs.existsSync(path.join(ROOT,lexiconFile)), lexiconFile + ' must remain available.');
  }

  for (const owner of inventory.storage.experience_data_owners) {
    for (const key of owner.localstorage || []) {
      const known=[operatingSystems,core,read('projects-os-food-foundry.js'),read('projects-os-aether.js'),umbraBinder,echonoiseBinder].some(source=>source.includes("'" + key + "'"));
      assert.ok(known, 'Documented localStorage key must remain traceable in source: ' + key);
    }
  }
});


test('ChromaForge neutral palette governance lives in Color Lab and retains the original AURA archive contract', () => {
  assert.ok(tools.includes('data-chromaforge-governance'), 'Color Lab must expose the integrated ChromaForge governance panel.');
  assert.ok(tools.includes("const chromaforgeArchiveKey='aura-synthesis-palettes-v1'"), 'The migration must reuse the exact original AURA palette storage key.');
  assert.ok(tools.includes("const chromaforgeArchiveLock='curioid:aura-synthesis:storage:v1'"), 'Color Lab and AURA must coordinate writes with the same cross-tab lock.');
  for (const token of ['#808080','#F5F5DC','#FFFFFF','--aura-neutral-01','--aura-neutral-02','--aura-neutral-03']) {
    assert.ok(tools.includes(token), 'Color Lab must preserve ChromaForge neutral palette output: ' + token);
  }
  assert.ok(tools.includes("format:'curioid-aura-creative-output',version:1"), 'Color Lab exports must retain the AURA creative-output v1 envelope.');
  assert.ok(tools.includes("window.addEventListener('curioid:aura-palette-archive-updated'"), 'Color Lab must refresh after an AURA adapter import or another app update.');
  assert.ok(tools.includes("window.addEventListener('storage',onChromaForgeStorage)"), 'Color Lab must refresh the archive when another browser tab changes it.');
  assert.ok(tools.includes('Another AURA or Color Lab session changed the archive'), 'Archive writes must reject stale cross-tab revisions rather than overwriting them.');
  assert.ok(!operatingSystems.includes("if(id==='chromaforge')return `<div class=\"aura-app-intro\""), 'AURA must not render a duplicate ChromaForge editor after the feature moves.');
  assert.ok(operatingSystems.includes("if(id==='chromaforge'){setStartMenuOpen(false);if(typeof window.CurioidNavigateToProject==='function'){const destination=document.getElementById('room-color-alchemist');if(destination)destination._curioidNextWorkspaceMode='color-alchemist';window.CurioidNavigateToProject('color-alchemist');"), 'The legacy AURA launcher must select Color Alchemist before opening Color Lab.');
   assert.ok(tools.includes('data-type-syntaxmuse') && tools.includes('function bindTypeSyntaxMuse'), 'Type Foundry must contain the migrated SyntaxMuse interface and binder.');
   assert.ok(tools.includes('tools.analyzeText(value)') && tools.includes('tools.rhymes(last.word,8)'), 'SyntaxMuse must preserve local phonetic, rhythm and rhyme analysis.');
   assert.ok(operatingSystems.includes("if(id==='syntaxmuse'){setStartMenuOpen(false);if(typeof window.CurioidNavigateToProject==='function'){window.CurioidNavigateToProject('type-foundry');"), 'The legacy AURA launcher must route SyntaxMuse into Type Foundry.');
   assert.ok(operatingSystems.includes("if(id==='aetherdaw'){setStartMenuOpen(false);if(typeof window.CurioidNavigateToProject==='function'){window.CurioidNavigateToProject('echonoise-os');"), 'The legacy AetherDAW launcher must redirect to the shared Echonoise engine.');
  assert.ok(operatingSystems.includes("const paletteKey = 'aura-synthesis-palettes-v1'"), 'AURA must retain the legacy archive identity.');
  assert.ok(operatingSystems.includes("exportArtifactTypes:['aura/creative-output', 'aura/release-dossier', 'aura/creator-workspace']") && operatingSystems.includes('palettes:savedPalettes.slice(-20)') && operatingSystems.includes("type:'aura/creator-workspace'"), 'The AURA palette/release contracts and non-destructive Creator Workbench artifact export must remain available.');
  assert.ok(operatingSystems.includes("window.dispatchEvent(new CustomEvent('curioid:aura-palette-archive-updated'))"), 'AURA imports must notify Color Lab after committing palette records.');
  const migration = osInventory.product_structure.rehomed_features?.find(item => item.id === 'chromaforge');
  assert.ok(migration, 'The operating-system inventory must record ChromaForge as rehomed.');
  assert.equal(migration.destination, 'Color Lab / Color Alchemist');
  assert.equal(migration.legacy_storage_key, 'aura-synthesis-palettes-v1');
  assert.ok(osInventory.kernel_adapters.find(item => item.owner === 'aura-synthesis')?.exports.includes('aura/creative-output'), 'The original AURA Exchange adapter must remain documented.');
});

test('Polyhedron Studio is rehomed into Vector Workshop with its own disposable 3D study', () => {
  assert.ok(tools.includes('data-polyhedron-study'), 'Shape Composer must expose the integrated Polyhedron study.');
  for (const token of ['data-polyhedron-cube','data-polyhedron-rotation','polyhedron-reframe','polyhedron-export','drawPolyhedronStudy']) {
    assert.ok(tools.includes(token), 'Vector Workshop must preserve the Polyhedron interaction: ' + token);
  }
  assert.ok(operatingSystems.includes("window.CurioidNavigateToProject('shape-composer')"), 'The AURA Polyhedron launcher must route to Vector Workshop.');
  assert.ok(!operatingSystems.includes("if(id==='polyhedron')return"), 'AURA must not render a duplicate Polyhedron window.');
  assert.ok(!operatingSystems.includes('function drawCube(canvas)'), 'The retired AURA cube renderer must not remain duplicated.');
  assert.ok(tools.includes("saveCanvas(output,'curioid-polyhedron-study.png')"), 'Polyhedron must retain exportable PNG output.');
});

test('Operating Systems category bundle is syntactically valid before browser load', () => {
  execFileSync(process.execPath, ['--check', path.join(ROOT, 'projects-category-operating-systems.js')], { stdio: 'pipe' });
});

test('Echonoise validates persisted and imported JSON with a local plain-object guard', () => {
  const start = echonoiseBinder.indexOf('function bindEchonoise(root, api = {})');
  const end = echonoiseBinder.indexOf('const registry =', start);
  assert.ok(start >= 0 && end > start, 'The Echonoise binder must remain a separately bounded module function.');
  const echonoiseSource = echonoiseBinder.slice(start, end);
  assert.ok(echonoiseSource.includes("const isPlainObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);"),
    'Echonoise must define its own plain-object predicate before validating saved JSON.');
  assert.ok(echonoiseSource.includes('if(!isPlainObject(saved)'),
    'Saved session restore must use the module-local plain-object predicate.');
  assert.ok(echonoiseSource.includes('!isPlainObject(data)'),
    'Imported Echonoise backups must use the same strict plain-object predicate.');
  assert.ok(echonoiseSource.includes('x=>!isPlainObject(x)'),
    'Saved Lexicon Lab records must reject non-record values.');
  const arcadeKeyPosition=echonoiseSource.indexOf("ARCADE_STATS_KEY='curioid-echonoise-arcade-stats-v1'");
  const storageListenerPosition=echonoiseSource.indexOf("window.addEventListener('storage',onEchonoiseStorageChange)");
  assert.ok(arcadeKeyPosition>=0 && storageListenerPosition>arcadeKeyPosition,
    'The cross-tab storage listener must not read the Arcade key before its lexical initialization.');
  assert.ok(echonoiseSource.includes('const createEchonoiseTextElement='),
    'The standalone Echonoise binder must own its text-only DOM helper.');
  assert.equal(echonoiseSource.includes('createDoorsTextElement('), false,
    'The standalone Echonoise binder must not depend on the shared category script private scope.');
  assert.ok(echonoiseSource.includes('node.textContent=String(text)'),
    'Echonoise helper must insert UI copy as text rather than HTML.');
});

test('Doors98 Bella panel and saved drag positions stay above the taskbar', () => {
  assert.match(operatingSystems, /bellaToggle\?\.closest\('\.retro-taskbar'\)\?\.getBoundingClientRect\(\)/,
    'Bella portal placement must locate the actual taskbar outside the desktop element.');
  assert.match(operatingSystems, /const safeBottom=toggleRect&&toggleRect\.height>0\?Math\.min\(desktopRect\.bottom,toggleRect\.top\)/,
    'The open Bella companion must anchor above its own real taskbar toggle.');
  assert.match(operatingSystems, /safeBottom-height-gap/,
    'The default Bella panel must sit above the taskbar with a measured clearance.');
  assert.match(operatingSystems, /bottomEdge-box\.top-height-10/,
    'A saved Bella position must be clamped above the taskbar after restoring its desktop parent.');
  assert.match(operatingSystems, /bottomEdge-bounds\.top-h-10/,
    'Dragging Bella must not allow the panel to cover the taskbar hit targets.');
  assert.match(operatingSystems, /bottomEdge=taskbar&&taskbar\.height>0\?Math\.min\(box\.bottom,taskbar\.top\):box\.bottom-43/,
    'Saved positions must account for the taskbar being a sibling of the desktop.');
  assert.match(operatingSystems, /function bellaPortalPanel\(\)\{if\(!bellaPanel\|\|!bellaDesktop\|\|bellaPanel\.hidden\)return;/,
    'An open Bella portal must be eligible for position recalculation after its first portal.');
  assert.match(operatingSystems, /new ResizeObserver\(\(\)=>requestAnimationFrame\(\(\)=>\{if\(!deadDesktopDisposed\)\{bellaPortalPanel\(\);/,
    'Desktop and OS-window resize observations must reposition Bella against the current taskbar.');
  assert.ok(operatingSystems.includes('maxBoundsObserver.observe(root)'),
    'The OS room container must be observed because expand/restore changes its geometry.');
  assert.match(operatingSystems, /requestAnimationFrame\(\(\)=>\{bellaPortalPanel\(\);anchorStartMenu\(\);updateMaximizedWindows\(\);\}\)/,
    'Viewport resize handling must also recalculate the body-level Bella panel position.');

});

test('Doors98 fills its native OS room without the generic project-tool sidebar', () => {
  assert.ok(operatingSystems.includes('doors98-native-os-frame'),
    'Doors98 must have a dedicated frame identity so its desktop is not treated as an ordinary tool canvas.');
  assert.ok(operatingSystems.includes('doors98-native-os-layout'),
    'Doors98 must opt out of the generic two-column project-tool layout.');
  assert.ok(operatingSystems.includes('doors98-native-os-main'),
    'The main Doors98 desktop area must occupy the native OS room.');
  assert.ok(operatingSystems.includes(`.replace('<div class="tool-layout">', '<div class="tool-layout doors98-native-os-layout"`),
    'The Doors98 frame must remove the generic tool controls column.');
  assert.ok(operatingSystems.includes(`.replace('<details class="tool-controls tool-controls-disclosure" open>', '<details class="tool-controls tool-controls-disclosure" open hidden style="display:none!important">'`),
    'The generic project-control disclosure must be hidden in the dedicated OS workspace.');
  assert.ok(operatingSystems.includes(`.replace('<div class="retro-desktop" data-retro-desktop', '<div class="retro-desktop" style="display:block!important;width:100%!important;height:clamp(540px,76vh,760px)!important;min-height:540px!important;max-height:none!important;" data-retro-desktop'`),
    'Doors98 must reserve a usable desktop height within its room.');
  assert.ok(runtime.includes("const nativeDesktop=root.matches?.('.doors98-native-os-frame');"),
    'The dedicated Doors98 desktop must be recognized by the shared adaptive-fit lifecycle.');
  assert.ok(runtime.includes('if(embeddedApp||nativeDesktop){'),
    'Doors98 must bypass shrink-to-fit while retaining the existing embedded-app exception.');
  assert.ok(projectStyles.includes('height:min(88vh,790px)!important;'),
    'The native OS window must provide enough physical height for the desktop and taskbar.');
  assert.ok(projectStyles.includes('.room-window.open[data-room="dead-interface"] .room-body{padding:10px!important;overflow:auto!important;'),
    'Doors98 must scroll its body instead of clipping the natural desktop.');
  assert.ok(projectStyles.includes('.room-window.open[data-room="dead-interface"] .room-mount{display:flex!important;flex:0 0 auto!important;'),
    'Doors98 mount height must follow its natural desktop size.');
});

test('native OS windows expose a compact default and accessible expand/restore control', () => {
  assert.match(runtime, /const PROJECT_STYLES_SRI = 'sha384-/, 'The project CSS SRI must use SHA-384 so the verified fallback accepts it.');
  assert.match(releaseVerifier, /const projectStylesSri='sha384-'\+b64\('sha384',projectStylesBytes\)/, 'The release verifier must enforce the same SHA-384 CSS integrity contract as the loader.');
  assert.ok(runtime.includes('dataset.curioidOsWindowExpand'), 'The native OS window toggle must be generated by the shared runtime.');
  assert.match(runtime, /curioid-os-window-expanded/, 'The native OS window toggle must switch a dedicated expanded state.');
  assert.match(runtime, /aria-expanded/, 'The native OS window toggle must expose its state to assistive technology.');
  assert.ok(home.includes('width:min(78vw,1080px)'), 'The native OS default view must be narrower than the full viewport.');
  assert.match(home, /curioid-os-window-expanded/, 'The homepage must retain the expanded viewport state.');
  assert.match(projectStyles, /\.room-window\.open:is\(\[data-room="dead-interface"\],\[data-room="aura-synthesis"\],\[data-room="aether-os"\]\)\{[^}]*width:min\(78vw,1080px\)!important;[^}]*height:min\(88vh,790px\)!important;/,
    'The later-loaded shared stylesheet must not override compact native OS popup dimensions.');
  assert.match(projectStyles, /\.room-window\.open\.curioid-os-window-expanded:is\(\[data-room="dead-interface"\],\[data-room="aura-synthesis"\],\[data-room="aether-os"\]\)\{[^}]*width:96vw!important;[^}]*height:94vh!important;/,
    'The shared stylesheet must preserve a deliberate viewport-sized expanded state.');
  assert.ok(runtime.includes("document.body.append(expand)"), 'The expanded native OS restore control must be portalled outside the blurred app overlay.');
  assert.ok(runtime.includes('curioid-os-restore-portal'), 'The shared runtime must add and remove the restore portal state.');
  assert.ok(projectStyles.includes('.room-os-expand-toggle.curioid-os-restore-portal{position:fixed!important;top:calc(3vh + 8px)!important;right:calc(2vw + 52px)!important;z-index:2147483647!important;align-self:auto!important}'),
    'The body-level restore portal must retain a viewport-fixed, top-layer hit target.');
  assert.doesNotMatch(projectStyles, /\.room-window\.open:is\(\[data-room="dead-interface"\],\[data-room="aura-synthesis"\],\[data-room="aether-os"\]\)\{[^}]*inset:2\.4vh 2vw!important;[^}]*height:auto!important;/,
    'The shared stylesheet must not force native OS launch windows to grow to content height.');
  assert.match(home, /room-os-expand-toggle/, 'The native OS toggle must have a visible, keyboard-focusable control style.');
  assert.ok(browserSuite.indexOf('compactOsRect') >= 0 && browserSuite.indexOf('expandedOsRect') > browserSuite.indexOf('compactOsRect'), 'The real-browser suite must measure both compact and expanded rendering.');
});

test('native OS roots escape catalogue stacking contexts in a body-level overlay', () => {
  assert.ok(runtime.includes("curioidOsLayer.id = 'curioid-os-layer'"),
    'A dedicated native OS overlay must exist outside the catalogue main element.');
  assert.ok(runtime.includes('document.body.appendChild(curioidOsLayer)'),
    'The native OS overlay must be a direct child of body.');
  assert.match(runtime, /curioidOsLayer\.style\.cssText = 'position:fixed;inset:0;z-index:2147482000;display:none;/,
    'The native OS overlay must sit above the page and start hidden.');
  assert.doesNotMatch(runtime, /curioidOsLayer\.style\.cssText[^\n]*(?:transform|filter|backdrop-filter)/,
    'The native OS overlay must not create a fixed-position containing block.');
  const portal = runtime.match(/function curioidPortalNativeOsRoom\(room\) \{([\s\S]*?)\n      \}/);
  assert.ok(portal, 'The native OS room portal function must exist.');
  assert.ok(portal[1].includes('curioidOsLayer.appendChild(room)'),
    'The actual native OS room, not only its restore button, must be portalled.');
  assert.ok(runtime.includes('curioidPortalNativeOsRoom(room);'),
    'Opening a native OS must move it to the top-level overlay.');
  assert.ok(runtime.includes("curioidOsLayer.style.display = 'none'"),
    'Closing the last native OS must hide the body-level overlay.');
  assert.ok(browserSuite.includes("room.parentElement?.id), 'curioid-os-layer'"),
    'The real-browser suite must assert that the native OS is in the top-level overlay.');
});

test('homepage tagline is consistent across visible and shared metadata', () => {
  const tagline = 'Experimental browser games, music, art, and creative tools.';
  assert.equal(home.split(tagline).length - 1, 5,
    'Use the exact new tagline for the visible hero and all four description metadata fields.');
  assert.doesNotMatch(home, /Explore browser games, music experiments, visual art/,
    'The retired long homepage description must not remain in metadata.');
});

test('sidebar descriptions can wrap and no longer inherit the old nowrap trap', () => {
  assert.match(home, /\.sidebar-tool small\{[^}]*white-space:normal/,
    'The final sidebar small-text rule must explicitly reset white-space.');
  assert.match(home, /\.sidebar-tool small\{[^}]*-webkit-line-clamp:2/,
    'Sidebar descriptions should remain capped at two readable lines.');
  assert.match(home, /\.category-nav \.nav-label\{[^}]*white-space:normal/,
    'Category labels must be allowed to wrap instead of being clipped.');
  assert.match(home, /\.sidebar-tools\{display:grid;grid-template-columns:minmax\(0,1fr\)/,
    'Sidebar utility cards must use a full-width readable layout.');
  assert.match(home, /\.intent-quicklinks-label\{[^}]*margin-left:clamp\(/,
    'The intent label must have a deliberate left inset.');
});

test('exactly six creative workshops are present and all workshop links are registered projects', () => {
  const cards = home.match(/<details class="creative-workshop">/g) || [];
  assert.equal(cards.length, 6, 'The homepage must expose six themed workshops.');
  const workshopMarkup = home.match(/<div class="creative-workshops-grid">([\s\S]*?)<\/div>\s*<button class="workshops-all-projects"/);
  assert.ok(workshopMarkup, 'The workshop grid must have a closed and identifiable markup region.');
  const ids = catalogueIds();
  const targets = [...workshopMarkup[1].matchAll(/data-workshop-project="([a-z0-9-]+)"/g)].map(match => match[1]);
  assert.ok(targets.length >= 15, 'Workshop pathways should contain a useful set of project links.');
  assert.equal(new Set(targets).size, targets.length, 'Workshop project links must not be duplicated.');
  for (const id of targets) assert.ok(ids.has(id), `Workshop link points to an unregistered project: ${id}`);
  for (const id of ['afterimage-studio', 'pixel-sort-lab', 'print-room', 'vector-mark-studio']) {
    assert.ok(targets.includes(id), `Image Workshop is missing ${id}.`);
  }
});

test('Print Room uses a lighter interactive preview without reducing export resolution', () => {
  assert.match(tools, /print-room-canvas" width="640" height="427"/,
    'Interactive Print Room preview should use the lower-cost 640×427 bitmap.');
  const match = tools.match(/function bindPrintRoom\(root\)\{([\s\S]*?)\n  \}\n\nfunction posterPressMarkup/);
  assert.ok(match, 'Print Room binder must be locatable for deterministic checks.');
  const binder = match[1];
  assert.match(binder, /output\.width=960;output\.height=640/,
    'Print Room export must retain its full 960×640 pixel dimensions.');
  assert.match(binder, /const sampleData=d/,
    'Halftone processing must reuse its existing pixel buffer.');
  assert.equal((binder.match(/\.getImageData\(/g) || []).length, 1,
    'Each Print Room render should perform only one full-canvas image-data readback.');
  assert.match(binder, /requestAnimationFrame\(\(\)=>\{drawRaf=0;draw\(\);\}\)/,
    'Control-driven redraws must remain frame-coalesced.');
});

test('offscreen workshop and story sections use progressive rendering hints', () => {
  assert.match(home, /@supports\(content-visibility:auto\)[\s\S]*?\.creative-workshops\{content-visibility:auto;contain-intrinsic-size:auto 420px\}/,
    'The workshop list should defer offscreen rendering where supported.');
  assert.match(home, /\.stories-spotlight\{content-visibility:auto;contain-intrinsic-size:auto 620px\}/,
    'The story spotlight should reserve space and defer offscreen rendering.');
});

test('real-browser responsive suite measures rendered layout at desktop and mobile widths', () => {
  assert.match(browserSuite, /scrollWidth/,
    'The browser suite must measure rendered document overflow.');
  assert.match(browserSuite, /clientWidth/,
    'The browser suite must compare overflow against the rendered client box.');
  assert.match(browserSuite, /getBoundingClientRect/,
    'The browser suite must collect rendered element bounds.');
  assert.match(browserSuite, /innerWidth/,
    'The browser suite must exercise multiple viewport widths.');
});


test('Health Check captures page performance before its own diagnostic workload', () => {
  const runStart = healthCheck.indexOf('async function runCurioidHealthCheck');
  const snapshot = healthCheck.indexOf('const performanceSnapshot = collectPerformanceSnapshot();', runStart);
  const firstAuditMutation = healthCheck.indexOf("paintHealthResults([], 'Running local checks.", runStart);
  assert.ok(runStart >= 0 && snapshot > runStart && snapshot < firstAuditMutation,
    'The page-session performance baseline must be captured before the Health Check starts changing the page or running scans.');
  assert.equal(healthCheck.split('const performanceSnapshot = collectPerformanceSnapshot();').length - 1, 1,
    'The Health Check must capture one stable page-session performance snapshot per run.');
  assert.match(healthCheck, /capturePoint:'before-health-check-run'/,
    'The exported performance data must state when the baseline was captured.');
  assert.match(healthCheck, /observed before this Health Check run/,
    'Long-task and long-animation-frame rows must clarify that the audit workload is excluded.');
});

test('Health Check verifies standalone documents with GET and inventories app launch routes', () => {
  const health = read('health-check.js');
  assert.match(health, /Chroma Loom document GET/, 'Chroma Loom must be checked using GET, not a HEAD-only probe.');
  assert.ok(health.includes("id=[\"']canvas"), 'Chroma Loom document validation must include its real canvas root.');
  assert.match(health, /DUO document GET/, 'The DUO standalone page needs its own route check.');
  assert.match(health, /Doors98 frame document GET/, 'The Doors98 frame needs its own route check.');
  assert.match(health, /Registered application launch routes/, 'Health Check must inventory the app launcher and workspace aliases.');
  assert.match(health, /Native OS compact and expand controls/, 'Health Check must test the new native OS window contract.');
  assert.ok(health.includes('projects-os-umbra.js'), 'Health Check must fetch the extracted UMBRA module instead of auditing its removed category-shell source.');
  assert.match(health, /UMBRA_PIXEL_EFFECTS=new Set/, 'Health Check must audit the UMBRA effect registry in its lazy module.');
  assert.ok(health.includes('expected five file/hash/SRI declarations'), 'Health Check must recognize all five OS lazy modules.');
  assert.ok(health.includes('const allFullscreenSources=[osSource,foodSource,aetherSource,umbraSource,echonoiseSource]'), 'Health Check must include the extracted Echonoise module in the six-world fullscreen and teardown census.');
  const healthBytes = fs.readFileSync(path.join(ROOT, 'health-check.js'));
  const healthHash = createHash('sha256').update(healthBytes).digest('hex');
  const healthSri = 'sha256-' + createHash('sha256').update(healthBytes).digest('base64');
  assert.ok(runtime.includes(`const HEALTH_MODULE_HASH = '${healthHash}'`), 'The lazy Health Check loader SHA-256 must match the current module.');
  assert.ok(runtime.includes(`const HEALTH_MODULE_SRI = '${healthSri}'`), 'The lazy Health Check loader SRI must match the current module.');
  const runtimeBytes = fs.readFileSync(path.join(ROOT, 'site-runtime-current.js'));
  const runtimeHash = createHash('sha256').update(runtimeBytes).digest('hex');
  const runtimeSri = 'sha256-' + createHash('sha256').update(runtimeBytes).digest('base64');
  assert.ok(home.includes(`site-runtime-current.js?v=sha256-${runtimeHash}`),
    `The homepage runtime URL cache key must match current runtime bytes. Expected sha256-${runtimeHash} (SRI ${runtimeSri}); homepage URL pins: ${home.match(/site-runtime-current\.js\?v=[^'"\s]+/g)?.join(' | ') || 'none'}`);
  assert.ok(home.includes(`integrity="${runtimeSri}"`),
    `The homepage runtime SRI must match current runtime bytes. Expected ${runtimeSri}.`);
  assert.ok(worker.includes(`"site-runtime-current.js": "${runtimeHash}"`),
    `The root offline worker must pin current runtime bytes. Expected ${runtimeHash}.`);
  const homepageHash = createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'index.html'))).digest('hex');
  assert.ok(worker.includes(`"index.html": "${homepageHash}"`),
    `The root offline worker must pin current homepage bytes. Expected ${homepageHash}.`);
});

test('real-browser suite covers every registered project ID and all workspace aliases', () => {
  assert.match(browserSuite, /projectModuleIds.length, 61/, 'The browser suite must assert the complete project catalogue size.');
  assert.match(browserSuite, /workspaceAliases.size, 15/, 'The browser suite must assert all direct-link workspace aliases.');
  assert.match(browserSuite, /projectLaunchesChecked, 61/, 'The browser suite must open each registered project ID.');
  assert.match(browserSuite, /main#app/, 'Chroma Loom must be checked inside its real isolated frame.');
  assert.match(browserSuite, /#gameCount/, 'DUO must be checked inside its real isolated frame.');
});

test('UMBRA editor code is an independently integrity-checked lazy application chunk', () => {
  const digest = value => createHash('sha256').update(value).digest('hex');
  const sri384 = value => 'sha384-' + createHash('sha384').update(value).digest('base64');
  const binderHash = digest(umbraBinder);
  assert.ok(operatingSystems.includes("function bindUmbraOS(root, api = {}) {\n  return bindLazyOsBinder(root, api, 'umbra-os', 'UMBRA Studio');"),
    'The operating-systems category must retain the canonical ID but delegate UMBRA through the shared lazy binder lifecycle.');
  assert.ok(!operatingSystems.includes('function drawTarget()') && !operatingSystems.includes('umbraRecoveryPromise'),
    'The large UMBRA editor implementation and state must no longer be present in the category bundle.');
  assert.ok(umbraBinder.includes("window.CurioidOperatingSystemBinders['umbra-os'] = function mountUmbraStudio(root)"),
    'The standalone UMBRA chunk must register the existing canonical binder ID.');
  assert.ok(umbraBinder.includes('window.CurioidOperatingSystemShared') && umbraBinder.includes('shared.bindOsFullscreen'),
    'The module must use the documented shared OS helper contract instead of duplicating its fullscreen controller.');
  for (const helper of ['const $ = (selector, root = document)', 'const clamp = (value, min, max)', 'const uid = () =>', 'const rand = (min, max)']) {
    assert.ok(umbraBinder.includes(helper), 'The independent UMBRA module must own its former category-scoped helper: ' + helper);
  }
  assert.ok(umbraBinder.includes("ownerExperienceId:'umbra-os'") && umbraBinder.includes("exportArtifactTypes:['umbra/project', 'umbra/palette']"),
    'The original Kernel adapter owner and UMBRA export contracts must be preserved.');
  assert.ok(umbraBinder.includes("curioid-umbra-appearance-v1"),
    'The existing UMBRA appearance preference key must remain unchanged.');
  for (const token of ['data-u-canvas','data-u-layer-list','data-u-preview','data-u-open-file','data-u-project-file','data-u-launch="filters"','data-u-action="export-project"']) {
    assert.ok(umbraBinder.includes(token), 'The extracted UMBRA editor is missing a retained tool hook: ' + token);
  }
  const binderAsset = operatingSystems.match(/'umbra-os': Object\.freeze\(\{\s*file: 'projects-os-umbra\.js',\s*hash: '([a-f0-9]{64})',\s*integrity: '(sha384-[^']+)'/);
  assert.ok(binderAsset, 'The UMBRA loader must pin the separate module by SHA-256 URL and SHA-384 SRI.');
  assert.equal(binderAsset[1], binderHash, 'The UMBRA category loader SHA-256 must match the standalone binder bytes.');
  assert.equal(binderAsset[2], sri384(umbraBinder), 'The UMBRA category loader SRI must match the standalone binder bytes.');
  const workerManifest = worker.match(/const EXPECTED_SHA256 = Object\.freeze\(\s*\{([\s\S]*?)\}\s*\);/);
  assert.ok(workerManifest?.[1].includes('"projects-os-umbra.js": "' + binderHash + '"'),
    'The offline worker must integrity-pin the lazy UMBRA module.');
  const onDemand = worker.match(/const ON_DEMAND_CACHEABLE = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(onDemand?.[1].includes("'projects-os-umbra.js'"), 'The worker must cache UMBRA after it is requested.');
  const shell = worker.match(/const SHELL_PATHS = \[([\s\S]*?)\];/);
  assert.ok(shell && !shell[1].includes('projects-os-umbra.js'),
    'The UMBRA code must not be downloaded as part of the initial offline shell.');
  assert.ok(osInventory.loading_architecture.separate_lazy_binders.some(item => item.id === 'umbra-os' && item.file === 'projects-os-umbra.js'),
    'The architecture inventory must record the separate UMBRA chunk.');
});

test('Echonoise Studio is independently integrity-checked and lazily loaded', () => {
  const digest = value => createHash('sha256').update(value).digest('hex');
  const sri384 = value => 'sha384-' + createHash('sha384').update(value).digest('base64');
  assert.ok(operatingSystems.includes("function bindEchonoise(root, api = {}) {\n  return bindLazyOsBinder(root, api, 'echonoise-os', 'Echonoise Studio');"),
    'The category must preserve the stable echonoise-os ID and delegate through the shared lazy lifecycle.');
  assert.ok(!operatingSystems.includes('const enoVoices = [') && !operatingSystems.includes('function ensurePronunciationDictionary()'),
    'The five-voice sequencer and its pronunciation logic must not remain in the initial category bundle.');
  assert.ok(echonoiseBinder.includes("enoShell.addEventListener('click',onEchonoiseActionClick)") &&
      echonoiseBinder.includes("enoShell.removeEventListener('click',onEchonoiseActionClick)"),
    'Studio actions must use a separate bubble-phase dispatcher and remove it during teardown.');
  assert.ok(echonoiseBinder.includes("enoNavigatorToggle?.addEventListener('click',onStudioNavigatorToggleClick)") &&
      echonoiseBinder.includes("enoNavigatorToggle?.removeEventListener('click',onStudioNavigatorToggleClick)"),
    'The Studio Navigator toggle must own a direct click listener and release it during teardown.');
  assert.ok(echonoiseBinder.includes("const menu=$e('[data-eno-studio-navigator]');") &&
      echonoiseBinder.includes("setStudioNavigatorOpen(menu.hidden);"),
    'The Studio Navigator toggle must update menu visibility and its accessible state.');
  const clickStart = echonoiseBinder.indexOf('const onEchonoiseClick = async e => {');
  const clickEnd = echonoiseBinder.indexOf("enoShell.addEventListener('click',onEchonoiseClick,true);", clickStart);
  assert.ok(clickStart >= 0 && clickEnd > clickStart, 'The parent studio capture router must remain bounded.');
  assert.ok(!echonoiseBinder.slice(clickStart, clickEnd).includes("e.target.closest('[data-eno-navigator-toggle]')"),
    'The parent capture router must not toggle the Start menu; the direct button handler is its single owner.');
  assert.ok(echonoiseBinder.includes("enoNavigatorToggle?.addEventListener('click',onStudioNavigatorToggleClick)"),
    'The direct Start button handler must remain registered.');
  const earlyActionBinding = echonoiseBinder.indexOf("enoShell.addEventListener('click',onEchonoiseActionClick)");
  const actionFunction = echonoiseBinder.indexOf('async function action(name)');
  const actionCleanup = echonoiseBinder.indexOf("enoShell.removeEventListener('click',onEchonoiseActionClick)");
  assert.ok(earlyActionBinding > 0 && actionFunction > earlyActionBinding && actionCleanup > actionFunction,
    'The action dispatcher must be bound before optional studio initialization; the hoisted action function is invoked only after mount.');
  assert.equal(echonoiseBinder.split("enoShell.addEventListener('click',onEchonoiseActionClick)").length - 1, 1,
    'The action dispatcher must be registered exactly once.');
  assert.ok(echonoiseBinder.includes("registry['echonoise-os'] = function mountEchonoiseStudio(root, api = {})"),
    'The independent module must register the existing canonical route ID.');
  assert.ok(echonoiseBinder.includes('window.CurioidOperatingSystemShared') && echonoiseBinder.includes('curioidPickHeadwords') && echonoiseBinder.includes('curioidCreatePronunciationCard'),
    'The extracted application must use shared fullscreen/lexicon helpers rather than duplicate them.');
  for (const key of ['curioid-echonoise-state-v1','curioid-echonoise-songbook-v1','curioid-echonoise-lexicon-studies-v1','curioid-echo-cabinet-pattern-v1','curioid-noise-choir-voices-v2','curioid-echonoise-arcade-stats-v1']) {
    assert.ok(echonoiseBinder.includes(key), 'The extraction must preserve existing storage identity ' + key + '.');
  }
  assert.ok(echonoiseBinder.includes("ownerExperienceId:'echonoise-os'") && echonoiseBinder.includes("exportArtifactTypes:['echonoise/session', 'echonoise/songbook', 'echonoise/lyric-study', 'echonoise/sound-palette']"),
    'The existing Echonoise Kernel/Exchange owner and artifact exports must remain unchanged.');
  assert.ok(echonoiseBinder.includes('function ensurePronunciationDictionary()') && echonoiseBinder.includes('pronunciationDictionaryPromise=ensureCurioidWordData()') && echonoiseBinder.includes("if(id==='lexicon'){renderLexiconStudies(win);ensurePronunciationDictionary()"),
    'The large pronunciation dictionary must only be requested when the Lexicon Lab is opened or an explicit vocal feature needs it.');
  for (const cleanup of ['pipSpeech.dispose()','hardStopAudio()','enoFullscreen.destroy()','clearInterval(clockTimer)','voicebank.buffers.clear()']) {
    assert.ok(echonoiseBinder.includes(cleanup), 'Closing Echonoise must retain cleanup: ' + cleanup + '.');
  }
  const binderAsset = operatingSystems.match(/'echonoise-os': Object\.freeze\(\{\s*file: 'projects-os-echonoise\.js',\s*hash: '([a-f0-9]{64})',\s*integrity: '(sha384-[^']+)'/);
  assert.ok(binderAsset, 'The category loader must declare Echonoise SHA-256 and SHA-384 SRI pins.');
  process.stdout.write('CURIOID_ECHONOISE_HASHES=' + JSON.stringify({sha256:digest(echonoiseBinder),sri384:sri384(echonoiseBinder)}) + '\n');
  assert.equal(binderAsset[1], digest(echonoiseBinder), 'The Echonoise loader hash must match exact module bytes.');
  assert.equal(binderAsset[2], sri384(echonoiseBinder), 'The Echonoise loader SHA-384 SRI must match exact module bytes.');
  const workerManifest = worker.match(/const EXPECTED_SHA256 = Object\.freeze\(\s*\{([\s\S]*?)\}\s*\);/);
  assert.ok(workerManifest?.[1].includes('"projects-os-echonoise.js": "' + binderAsset[1] + '"'), 'The root worker must pin the lazy Echonoise module.');
  const onDemand = worker.match(/const ON_DEMAND_CACHEABLE = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(onDemand?.[1].includes("'projects-os-echonoise.js'"), 'The worker must cache Echonoise only after it is requested.');
  const shell = worker.match(/const SHELL_PATHS = \[([\s\S]*?)\];/);
  assert.ok(shell && !shell[1].includes('projects-os-echonoise.js'), 'Echonoise must not be downloaded as part of the initial offline shell.');
  assert.ok(osInventory.loading_architecture.separate_lazy_binders.some(item => item.id === 'echonoise-os' && item.file === 'projects-os-echonoise.js'),
    'The architecture inventory must record the standalone Echonoise module.');
});

test('shared asset loaders, homepage SRI and offline hashes match their exact source bytes', () => {
  const digest = (algorithm, value, encoding = 'hex') => createHash(algorithm).update(value).digest(encoding);
  process.stdout.write('CURIOID_PROJECT_STYLES=' + JSON.stringify({sha256:digest('sha256',projectStyles),sri384:'sha384-' + digest('sha384',projectStyles,'base64')}) + '\\n');
  const sha256Sri = value => `sha256-${digest('sha256', value, 'base64')}`;
  const sha384Sri = value => `sha384-${digest('sha384', value, 'base64')}`;

  const prefetchBlock = runtime.match(/const SHARED_PREFETCH_ASSETS = Object\.freeze\(\[([\s\S]*?)\]\);/);
  assert.ok(prefetchBlock, 'The shared runtime prefetch manifest must exist.');
  const prefetchPins = new Map([...prefetchBlock[1].matchAll(/file:\s*["']([^"']+)["'][^}]*hash:\s*["']([a-f0-9]{64})["']/g)]
    .map(match => [match[1], match[2]]));

  const workerBlock = worker.match(/const EXPECTED_SHA256 = Object\.freeze\(\s*\{([\s\S]*?)\}\s*\);/);
  assert.ok(workerBlock, 'The root service-worker SHA-256 manifest must exist.');
  const workerPins = new Map([...workerBlock[1].matchAll(/["']([^"']+)["']\s*:\s*["']([a-f0-9]{64})["']/g)]
    .map(match => [match[1], match[2]]));

  const coreHash = digest('sha256', core);
  const coreLoader = runtime.match(/file:\s*["']projects-core\.js["']\s*,\s*hash:\s*["']([a-f0-9]{64})["']\s*,\s*integrity:\s*["'](sha384-[^"']+)["']/);
  assert.ok(coreLoader, 'The lazy shared-core loader must declare its SHA-256 and SHA-384 pins.');
  assert.equal(coreLoader[1], coreHash, 'The lazy core loader must match the actual projects-core.js bytes.');
  assert.equal(coreLoader[2], sha384Sri(core), 'The lazy core loader SHA-384 must match the actual projects-core.js bytes.');
  assert.equal(prefetchPins.get('projects-core.js'), coreHash, 'The shared-core prefetch must match actual core bytes.');
  assert.equal(workerPins.get('projects-core.js'), coreHash, 'The offline core manifest must match actual core bytes.');

  const osHash = digest('sha256', operatingSystems);
  process.stdout.write('CURIOID_OS_CATEGORY=' + JSON.stringify({sha256:osHash,sri384:sha384Sri(operatingSystems)}) + '\\n');
  const osLoader = runtime.match(/"operating-systems":\s*\{\s*file:\s*"projects-category-operating-systems\.js",\s*hash:\s*"([a-f0-9]{64})",\s*integrity:\s*"(sha(?:256|384)-[^"]+)"\s*\}/);
  assert.ok(osLoader, 'The Operating Systems category loader must declare its integrity metadata.');
  assert.equal(osLoader[1], osHash, 'The category loader must match the actual Operating Systems source bytes.');
  assert.ok(osLoader[2]===sha256Sri(operatingSystems)||osLoader[2]===sha384Sri(operatingSystems),
    'The category loader SRI must match the actual Operating Systems source bytes.');
  assert.equal(workerPins.get('projects-category-operating-systems.js'), osHash,
    'The offline OS-category manifest must match actual source bytes.');
  const creativeToolsHash=digest('sha256',tools);
  process.stdout.write('CURIOID_CREATIVE_TOOLS=' + JSON.stringify({sha256:creativeToolsHash,sri384:sha384Sri(tools)}) + '\\n');
  const creativeToolsLoader=runtime.match(/"creative-tools":\s*\{\s*file:\s*"projects-category-creative-tools\.js",\s*hash:\s*"([a-f0-9]{64})",\s*integrity:\s*"(sha(?:256|384)-[^"]+)"\s*\}/);
  assert.ok(creativeToolsLoader,'The Creative Tools category loader must declare its integrity metadata.');
  assert.equal(creativeToolsLoader[1],creativeToolsHash,'The category loader must match the actual Creative Tools source bytes.');
  assert.ok(creativeToolsLoader[2]===sha256Sri(tools)||creativeToolsLoader[2]===sha384Sri(tools),'The Creative Tools category SRI must match the actual source bytes.');
  assert.equal(workerPins.get('projects-category-creative-tools.js'),creativeToolsHash,'The offline Creative Tools manifest must match actual source bytes.');

  const foodBinder = read('projects-os-food-foundry.js');
  const foodEngine = read('projects-os-food-foundry-expedition-engine.js');
  assert.equal(workerPins.get('projects-os-food-foundry.js'), digest('sha256',foodBinder),
    'The offline Food Foundry binder manifest must match exact source bytes.');
  assert.equal(workerPins.get('projects-os-food-foundry-expedition-engine.js'), digest('sha256',foodEngine),
    'The offline Expedition engine manifest must match exact source bytes.');


  for (const file of ['projects-core.js', 'projects-styles.css']) {
    assert.ok(prefetchPins.has(file), `Shared prefetch is missing ${file}.`);
    assert.ok(workerPins.has(file), `Root offline manifest is missing ${file}.`);
    assert.equal(prefetchPins.get(file), workerPins.get(file),
      `Shared prefetch SHA-256 for ${file} must match the root service-worker manifest.`);
  }

  const runtimeHash = digest('sha256', runtime);
  process.stdout.write('CURIOID_RUNTIME=' + JSON.stringify({sha256:runtimeHash,sri:sha256Sri(runtime),indexSha256:digest('sha256',home)}) + '\\n');
  const runtimePins = [...home.matchAll(/site-runtime-current\.js\?v=sha256-([a-f0-9]{64})/g)].map(match => match[1]);
  assert.equal(runtimePins.length, 2, 'The homepage must pin the runtime in its preload and script tags.');
  assert.deepEqual(runtimePins, [runtimeHash, runtimeHash], 'Both homepage runtime URLs must match actual runtime bytes.');
  const runtimeTags = [...home.matchAll(/<(?:link|script)\b[^>]*(?:href|src)="site-runtime-current\.js\?v=sha256-[^"]+"[^>]*>/g)].map(match => match[0]);
  assert.equal(runtimeTags.length, 2, 'Both runtime references must retain their preload/script tags.');
  for (const tag of runtimeTags) {
    assert.equal(tag.match(/integrity="([^"]+)"/)?.[1], sha256Sri(runtime),
      'Each homepage runtime SRI value must match the actual runtime bytes.');
  }
  assert.equal(workerPins.get('site-runtime-current.js'), runtimeHash, 'The offline runtime manifest must match actual runtime bytes.');
  assert.equal(workerPins.get('index.html'), digest('sha256', home), 'The offline homepage manifest must match actual homepage bytes.');
});


test('browser launch-error detection ignores alerts hidden by any ancestor', () => {
  assert.match(browserSuite, /const visibleError = root =>/ ,
    'The browser-evaluated launch-error detector must be defined inside its page callback.');
  assert.match(browserSuite, /node\.hidden\s*\|\|\s*node\.getAttribute\('aria-hidden'\)\s*===\s*'true'/,
    'A hidden ancestor must suppress its descendant from launch-error detection.');
  assert.match(browserSuite, /getComputedStyle\(node\)/,
    'Computed display and visibility must be checked along the ancestor chain.');
  assert.match(browserSuite, /\[role="alert"\]:not\(\[data-retro-bsod\]\)/,
    'The intentional Doors98 shutdown screen must not be classified as an app launch failure.');
});

test('Doors98 browser acceptance exercises shutdown and full reboot recovery', () => {
  assert.match(browserSuite, /Doors98 intentional shutdown screen and timed reboot recovery return to READY/,
    'The browser suite must report a real shutdown/reboot lifecycle check.');
  assert.match(browserSuite, /\[data-retro-shutdown\]/,
    'The test must activate the actual Doors98 shutdown control.');
  assert.match(browserSuite, /\[data-retro-reboot\]/,
    'The test must activate the actual Doors98 reboot control.');
  assert.match(browserSuite, /state === 'READY'/,
    'Reboot acceptance must wait for the desktop to return to READY.');
});


test('Food Foundry stores Expedition in the existing v2 pantry and shares only meta progress', () => {
  const source=read('projects-os-food-foundry.js');
  assert.ok(source.includes("const KEY='curioid-food-foundry-v2'"));
  assert.ok(source.includes("OLD_KEY='curioid-food-foundry-v1'"));
  assert.ok(source.includes("state.expedition=saved.expedition"));
  assert.ok(source.includes("state.expedition=createEmptyExpeditionStore();initialPersistenceNeeded=true;"));
  assert.ok(source.includes("state.expedition=expeditionEngine.normalizeStore(state.expedition)"));
  assert.ok(source.includes("state:{...state,version:2}"));
  assert.ok(source.includes("expedition:importedExpedition"));
  assert.ok(source.includes("expeditionMeta:expeditionEngine.exportMeta(state.expedition)"));
  assert.ok(source.includes("expeditionEngine.mergeMeta(nextState.expedition,payload.state.expeditionMeta)"));
  assert.ok(source.includes("loadOsBinderModule('food-alchemy-expedition-engine')"));
  assert.ok(!source.includes('curioid-food-foundry-expedition-v1'));
});

test('Food Foundry presents a focused two-mode home and playable app contracts', () => {
  const binder=read('projects-os-food-foundry.js');
  assert.ok(operatingSystems.includes("projectFrame('Food Foundry / Discovery Kitchen','Food Foundry'"), 'The catalogue must present Food Foundry by its new public name.');
  assert.ok(operatingSystems.includes('data-food-home-start')&&operatingSystems.includes('data-food-home-continue'), 'The home must offer Start and Continue Expedition actions.');
  assert.ok(operatingSystems.includes('data-food-launch="discovery"'), 'The home must expose the open-ended Discovery Lab.');
  assert.ok(!operatingSystems.includes('data-food-start-toggle')&&!operatingSystems.includes('data-food-desktop-surface'), 'The old duplicate operating-system launcher and desktop surface must not remain in the Food Foundry markup.');
  assert.ok(binder.includes("const appDefs=[['expedition'"), 'Expedition must be registered as a real Food Foundry application.');
  assert.ok(binder.includes('function renderExpedition(win)'), 'Expedition must have a dedicated renderer.');
  assert.ok(binder.includes('function renderExpeditionHome()'), 'The focused home must reflect active run state.');
  assert.ok(binder.includes('addExpeditionRewardsToCookbook(state,nextStore.rewardLedger)'), 'Served Expedition rewards must become permanent Cookbook items in the same save transaction.');
  assert.ok(binder.includes('reward.cookbookAdded===true'), 'A reward must never be recreated after its Cookbook item has been deleted.');
  assert.ok(binder.includes('trashedIds.has(reward.itemId)'), 'Rewards moved to Trash must not silently return to the active Cookbook.');
  assert.ok(binder.includes('expeditionRewardKey:reward.key'), 'Cookbook reward logs must be linked to the idempotent run ledger.');
  assert.ok(binder.includes("origin:'food-foundry-expedition'"), 'Expedition dishes must be clearly identified as in-game discoveries.');
  assert.ok(binder.includes("item?.origin!=='food-foundry-expedition'"), 'Kernel transfers must avoid duplicate expedition dishes and use portable reward snapshots.');
  assert.ok(binder.includes('addExpeditionRewardsToCookbook(nextState,nextState.expedition.rewardLedger)'), 'Kernel meta imports must rebuild the recipient Cookbook from portable reward snapshots.');
  assert.ok(binder.includes('hasExpeditionRewardCapacity()'), 'A run must reserve safe space for six permanent Cookbook discoveries before starting.');
  assert.ok(binder.includes('USE IN DISCOVERY LAB'), 'Pantry items must be launchable into the current Discovery Lab instead of a removed desktop.');
  assert.ok(binder.includes('data-food-expedition-action')&&binder.includes('data-food-expedition-upgrade'), 'The UI must expose service actions and run upgrades.');
  assert.ok(binder.includes('data-food-lab-slot')&&binder.includes('data-food-lab-combine'), 'Discovery Lab must support touch/keyboard ingredient selection and combination.');
  assert.ok(binder.includes('await persist()'), 'Expedition changes must use the existing verified pantry save transaction.');
  const core=read('projects-core.js');
  assert.ok(core.includes("$('.food-os-clock-panel [data-food-open-settings]', shell)"), 'Food Foundry System Center must find and move its actual settings control.');
  assert.ok(!core.includes("'food-alchemy':{shell:'.food-os',surface:'.food-os-desktop-surface',taskbar:'.food-os-taskbar'"), 'Food Foundry must not be registered as a universal desktop surface.');
});

test('Food Foundry Expedition engine is deterministic, bounded and separate from Kitchen Market saves', () => {
  const ingredients = [
    {id:'tomato',name:'Tomato',family:'produce'},
    {id:'potato',name:'Potato',family:'produce'},
    {id:'spinach',name:'Spinach',family:'produce'},
    {id:'bacon',name:'Bacon',family:'protein'},
    {id:'apple',name:'Apple',family:'fruit'},
    {id:'rice',name:'Rice',family:'grain'}
  ];
  const base = foodExpedition.createStore();
  assert.equal(base.schemaVersion, 1);
  assert.equal(base.activeRun, null);
  const a = foodExpedition.startRun(base,{runId:'test-run-001',seed:'same-seed',ingredients,createdAt:100});
  const b = foodExpedition.startRun(base,{runId:'test-run-002',seed:'same-seed',ingredients,createdAt:100});
  assert.deepEqual(a.run.orders.map(o=>({title:o.title,required:o.required,event:o.event})),
    b.run.orders.map(o=>({title:o.title,required:o.required,event:o.event})),
    'The same seed and pantry must produce the same six orders and events.');
  assert.equal(a.run.orders.length,6);
  assert.ok(a.run.orders.every(order=>order.required.length>=2&&order.required.length<=3));
  assert.equal(a.run.actionsRemaining,6);
  assert.ok(a.run.stock[a.run.orders[0].required[0]]>=1);
  assert.notStrictEqual(a.store,a.run);

  let store=a.store;
  for(let day=1;day<=6;day++){
    const order=foodExpedition.currentOrder(store);
    for(const id of order.required){
      if(!(store.activeRun.stock[id]>0)) store=foodExpedition.applyAction(store,{type:'source',ingredientId:id},1000+day).store;
      store=foodExpedition.applyAction(store,{type:'prepare',ingredientId:id},1100+day).store;
    }
    const result=foodExpedition.applyAction(store,{type:'cook'},1200+day);
    store=result.store;
    assert.equal(result.receipt.reward.runId,'test-run-001');
    assert.equal(result.receipt.reward.orderId,'order-'+String(day).padStart(2,'0'));
    assert.equal(store.rewardLedger.length,day,'Each served order is rewarded exactly once.');
  }
  assert.equal(store.activeRun,null);
  assert.equal(store.lastResult.status,'completed');
  assert.equal(store.lastResult.plates,6);
  assert.equal(store.lifetime.runsCompleted,1);
  assert.equal(store.lifetime.platesServed,6);
  assert.equal(store.rewardLedger.length,6);
  assert.ok(store.rewardLedger.every(reward=>reward.ingredients.length===reward.ingredientIds.length&&reward.ingredients.every((item,index)=>item.id===reward.ingredientIds[index])),
    'Every permanent reward must retain a bounded ingredient-name snapshot for the Cookbook.');
  assert.throws(()=>foodExpedition.startRun(store,{runId:'test-run-001',seed:'same-seed',ingredients}),/already been used/);
  const malformedSnapshot=JSON.parse(JSON.stringify(store));
  malformedSnapshot.rewardLedger[0].ingredients[0].name='\u0000'.repeat(4);
  assert.throws(()=>foodExpedition.normalizeStore(malformedSnapshot),/reward ingredient snapshot or Cookbook status is malformed/);

  const invalid=JSON.parse(JSON.stringify(store));
  invalid.rewardLedger.push({...invalid.rewardLedger[0]});
  assert.throws(()=>foodExpedition.normalizeStore(invalid),/duplicate/);
  assert.throws(()=>foodExpedition.normalizeStore({...base,schemaVersion:9}),/unsupported/);
  assert.throws(()=>foodExpedition.startRun(base,{runId:'bad-run',seed:'x',ingredients:[{id:'a',name:'A'}, {id:'a',name:'A'}]}),/at least two valid/);

  const failedStart=foodExpedition.startRun(base,{runId:'test-run-failure',seed:'failure-seed',ingredients,createdAt:200});
  let failed=failedStart.store;
  for(let day=1;day<=3;day++) failed=foodExpedition.applyAction(failed,{type:'skip'},300+day).store;
  assert.equal(failed.activeRun,null);
  assert.equal(failed.lastResult.status,'failed');
  assert.equal(failed.lifetime.runsFailed,1);
  assert.equal(failed.rewardLedger.length,0,'A failed run never manufactures unserved permanent rewards.');
  const twoIngredientStart=foodExpedition.startRun(foodExpedition.createStore(),{runId:'two-item-run',seed:'two-ingredient-pool',ingredients:[{id:'oil',name:'Oil',family:'pantry'},{id:'salt',name:'Salt',family:'pantry'}],createdAt:400});
  assert.equal(twoIngredientStart.run.orders.length,6);
  assert.ok(twoIngredientStart.run.orders.every(order=>order.required.length===2),
    'A two-item starter pantry must create valid orders rather than entering an impossible ingredient-selection loop.');
  const malformedStatus=JSON.parse(JSON.stringify(a.store));
  malformedStatus.activeRun.status='unknown';
  assert.throws(()=>foodExpedition.normalizeStore(malformedStatus),/malformed/);
  assert.throws(()=>foodExpedition.normalizeStore({...base,rewardLedger:{}}),/reward ledger is malformed/);
  assert.throws(()=>foodExpedition.normalizeStore({...base,completedRuns:['not/a-valid-run']}),/completed-run history is malformed/);
  assert.throws(()=>foodExpedition.normalizeStore({...base,completedRuns:['duplicate-run','duplicate-run']}),/completed-run history is malformed/);
  const currentOrderReward=JSON.parse(JSON.stringify(a.store));
  currentOrderReward.rewardLedger=[{key:'test-run-001:order-01',runId:'test-run-001',orderId:'order-01',itemId:'expedition-test-run-001-order-01',name:'Already served',ingredientIds:currentOrderReward.activeRun.orders[0].required,coins:5,reputation:1,score:1,createdAt:500}];
  assert.throws(()=>foodExpedition.normalizeStore(currentOrderReward),/current or a future order/);

  const abandonedStart=foodExpedition.startRun(foodExpedition.createStore(),{runId:'abandon-run-001',seed:'abandon-seed',ingredients,createdAt:600});
  const abandoned=foodExpedition.abandonRun(abandonedStart.store,601).store;
  assert.equal(abandoned.lastResult.status,'abandoned');
  assert.equal(abandoned.lifetime.runsAbandoned,1);
  assert.equal(abandoned.lifetime.runsFailed,0,'An intentionally abandoned run is not recorded as a failed run.');
  const materializedStore=foodExpedition.normalizeStore({...store,rewardLedger:store.rewardLedger.map(reward=>({...reward,cookbookAdded:true}))});
  const exportedMeta=foodExpedition.exportMeta(materializedStore);
  assert.ok(exportedMeta.rewardLedger.every(reward=>reward.cookbookAdded===false),
    'Cookbook materialization status is local. Portable metadata must let each receiver rebuild its own dish entries.');
  assert.equal(Object.prototype.hasOwnProperty.call(exportedMeta,'activeRun'),false,
    'Kernel/Exchange meta exports must not carry or overwrite an in-progress local Expedition.');
  const freshMeta=foodExpedition.mergeMeta(foodExpedition.createStore(),exportedMeta);
  assert.deepEqual(freshMeta.completedRuns,store.completedRuns);
  assert.deepEqual(freshMeta.rewardLedger,store.rewardLedger);
  assert.deepEqual(freshMeta.rewardLedger[0].ingredients,store.rewardLedger[0].ingredients,
    'Completed Expedition meta export/import must preserve ingredient snapshots.');
  assert.ok(freshMeta.rewardLedger.every(reward=>reward.cookbookAdded===false),
    'A new receiver must begin with local Cookbook materialization pending.');
  const forgedCookbookStatus=JSON.parse(JSON.stringify(exportedMeta));
  forgedCookbookStatus.rewardLedger[0].cookbookAdded=true;
  const forgedMerge=foodExpedition.mergeMeta(foodExpedition.createStore(),forgedCookbookStatus);
  assert.equal(forgedMerge.rewardLedger[0].cookbookAdded,false,
    'An imported sender must not be able to mark the recipient Cookbook item as already created.');
  assert.deepEqual(freshMeta.lifetime,store.lifetime);
  assert.deepEqual(foodExpedition.mergeMeta(freshMeta,exportedMeta),freshMeta,
    'Importing the same Expedition progress repeatedly must be idempotent.');
  const alreadyMaterialized=foodExpedition.mergeMeta(materializedStore,exportedMeta);
  assert.ok(alreadyMaterialized.rewardLedger.every(reward=>reward.cookbookAdded===true),
    'Merging portable meta must never reset a local Cookbook item status to pending.');
  const localActive=foodExpedition.startRun(foodExpedition.createStore(),{runId:'local-active-001',seed:'local-active-seed',ingredients,createdAt:700}).store;
  const mergedActive=foodExpedition.mergeMeta(localActive,exportedMeta);
  assert.equal(mergedActive.activeRun.runId,'local-active-001',
    'Importing meta progression must preserve the visitor’s existing active run.');
  const conflictingMeta=JSON.parse(JSON.stringify(exportedMeta));
  conflictingMeta.rewardLedger[0].coins++;
  assert.throws(()=>foodExpedition.mergeMeta(store,conflictingMeta),/conflicting reward/);


});