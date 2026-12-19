import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { deflateSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4335;
const baseUrl = `http://127.0.0.1:${port}/curioid/`;
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  return Buffer.concat([length, name, data, checksum]);
}
function createOnePixelPng() {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;  // 8-bit channels
  header[9] = 6;  // RGBA
  const pixels = deflateSync(Buffer.from([0, 255, 255, 255, 255]));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', pixels),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

async function readRecord(page, owner, namespace, id) {
  return page.evaluate(async ({ owner, namespace, id }) => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readonly');
    const record = await new Promise((resolve, reject) => {
      const get = transaction.objectStore('records').get(JSON.stringify([owner, namespace, id]));
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return record;
  }, { owner, namespace, id });
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Astro dev server exited early.\n${serverOutput}`);
    try {
      const response = await fetch(baseUrl + 'apps/doors98/?workspace=sandbox-os', { signal: AbortSignal.timeout(1000) });
      if (response.ok) { ready = true; break; }
    } catch { /* wait for dev server startup */ }
    await delay(500);
  }
  if (!ready) throw new Error(`Astro dev server did not become ready.\n${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
  await context.addInitScript(() => {
    // Seed a synthetic legacy Field Notes receipt once. The opaque preview
    // must not receive top-level local storage.
    if (window.top === window) {
      if (!localStorage.getItem('curioid-doors98-legacy-sentinel')) {
        localStorage.setItem('curioid-doors98-legacy-sentinel', 'must-remain-unchanged');
      }
      // Preserve best scores from the four legacy arcade storage keys during native migration.
      const legacyArcadeScores = [
        ['curioid-doors98-tetris-best-v1', '321'],
        ['curioid-doors98-flappy-best-v1', '42'],
        ['curioid-doors98-hop-best-v1', '87'],
        ['curioid-doors98-bubble-best-v1', '65'],
      ];
      for (const [key, value] of legacyArcadeScores) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
      }
      if (!localStorage.getItem('curioid-anomaly-state-v1')) {
        const now = Date.now();
        localStorage.setItem('curioid-anomaly-state-v1', JSON.stringify({
          version: 1, mode: 'curious', updatedAt: now,
          notes: [{ eventId: 'registry:unclaimed-receipt:001', sourceProjectId: 'spark-palace', status: 'discovered', discoveredAt: now - 1000, updatedAt: now - 500 }],
        }));
      }
    }
    window.__testDownloadsWrites = [];
    window.__testDownloadsListCalls = [];
    let connected = true;
    Object.defineProperty(window, 'curioidDownloads', { configurable: true, value: {
      version: 'test-bridge',
      supported: () => true,
      async status() {
        return { supported: true, connected, permission: connected ? 'granted' : 'disconnected', name: connected ? 'Downloads' : undefined, label: connected ? 'Downloads connected' : 'No Downloads folder connected.' };
      },
      async connect() { connected = true; return { name: 'Downloads', permission: 'granted' }; },
      async reconnect() { connected = true; return { name: 'Downloads', permission: 'granted' }; },
      async disconnect() { connected = false; return true; },
      async list(path = []) {
        window.__testDownloadsListCalls.push([...path]);
        const items = path.length
          ? [{ name: 'nested-note.txt', kind: 'file', size: 23, modified: 1700000000000, type: 'text/plain' }]
          : [
              { name: 'Samples', kind: 'directory', size: 0, modified: 0 },
              { name: 'downloads-room-source.txt', kind: 'file', size: 27, modified: 1700000000000, type: 'text/plain' },
            ];
        return { path: [...path], items, capped: false, directoryName: path.at(-1) || 'Downloads' };
      },
      async readFile(name, path = [], userGesture = false) {
        if (!userGesture) throw new Error('test expected an explicit file selection');
        return new File(['CURIOID Downloads Room source content'], name, { type: 'text/plain', lastModified: 1700000000000 });
      },
      async writeFile(blob, name, options = {}) {
        if (options.userGesture !== true) throw new Error('test expected an explicit write gesture');
        const entry = { name, size: blob.size, type: blob.type, path: [...(options.path || [])], content: blob.size <= 1024 * 1024 ? await blob.text() : null };
        window.__testDownloadsWrites.push(entry);
        return entry;
      },
      async removeFile(name) { return name.length > 0; },
    }});
    window.__legacyMigrationEnabled = false;
    const legacyRecords = new Map([
      ['legacy-active-001', {
        id: 'key-legacy-active-001', name: 'legacy-active.txt', folder: 'Documents',
        mime: 'text/plain', blob: new Blob(['legacy active C drive bytes'], { type: 'text/plain' }),
        size: 27, userCreated: true, source: 'Downloads/Doors98', _state: 'active',
      }],
      ['legacy-returned-001', {
        id: 'key-legacy-returned-001', name: 'legacy-returned.txt', folder: 'Desktop',
        mime: 'text/plain', blob: new Blob(['legacy returned C drive bytes'], { type: 'text/plain' }),
        size: 29, userCreated: true, source: 'Browser Vault/Doors98', _state: 'returned',
        deletedAt: '2026-12-01T12:00:00.000Z',
      }],
      [42, {
        id: 'key-legacy-number-42', name: 'legacy-number-42.txt', folder: 'Documents',
        mime: 'text/plain', blob: new Blob(['numeric primary key bytes'], { type: 'text/plain' }),
        userCreated: true, source: 'Downloads/Doors98', _state: 'active',
      }],
      ['42', {
        id: 'key-legacy-string-42', name: 'legacy-string-42.txt', folder: 'Pictures',
        mime: 'text/plain', blob: new Blob(['string primary key bytes'], { type: 'text/plain' }),
        userCreated: true, source: 'Downloads/Doors98', _state: 'active',
      }],
      ['starter-default-001', {
        id: 'starter-default-001', name: 'system-default.txt', folder: 'System',
        mime: 'text/plain', blob: new Blob(['system default'], { type: 'text/plain' }),
        size: 14, userCreated: false, _state: 'active',
      }],
    ]);
    window.__legacyMigrationRecords = legacyRecords;
    const makeRequest = () => ({ result: undefined, error: null, onsuccess: null, onerror: null });
    const legacyDatabase = {
      name: 'Doors98_C_Memory',
      version: 2,
      objectStoreNames: { contains: name => name === 'items' || name === 'restoreJournal' },
      close() {},
      transaction(storeName, mode) {
        if (mode !== 'readonly') throw new Error('Legacy C: transactions must stay read-only.');
        let completionScheduled = false;
        const transaction = {
          error: null,
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore(name) {
            if (name !== 'items' && name !== 'restoreJournal') throw new Error('Unapproved legacy store.');
            return {
              get(key) {
                const request = makeRequest();
                queueMicrotask(() => {
                  request.result = name === 'items' ? legacyRecords.get(key) : undefined;
                  request.onsuccess?.({ target: request });
                  if (!completionScheduled) {
                    completionScheduled = true;
                    setTimeout(() => transaction.oncomplete?.({ target: transaction }), 0);
                  }
                });
                return request;
              },
              openKeyCursor() {
                const request = makeRequest();
                const keys = name === 'items' ? Array.from(legacyRecords.keys()) : [];
                let index = 0;
                const emit = () => {
                  const key = keys[index];
                  request.result = key === undefined ? null : {
                    primaryKey: key,
                    continue() { index += 1; setTimeout(emit, 0); },
                  };
                  request.onsuccess?.({ target: request });
                  if (key === undefined && !completionScheduled) {
                    completionScheduled = true;
                    setTimeout(() => transaction.oncomplete?.({ target: transaction }), 0);
                  }
                };
                setTimeout(emit, 0);
                return request;
              },
            };
          },
        };
        return transaction;
      },
    };
    const nativeIndexedDB = window.indexedDB;
    const guardedIndexedDB = new Proxy(nativeIndexedDB, {
      get(target, property) {
        if (property === 'databases') {
          return async () => {
            const databases = await Reflect.apply(target.databases, target, []);
            return window.__legacyMigrationEnabled
              ? [...databases.filter(item => item.name !== 'Doors98_C_Memory'), { name: 'Doors98_C_Memory', version: 2 }]
              : databases.filter(item => item.name !== 'Doors98_C_Memory');
          };
        }
        if (property === 'open') {
          return (name, ...args) => {
            if (name === 'Doors98_C_Memory' && window.__legacyMigrationEnabled) {
              const request = makeRequest();
              setTimeout(() => {
                request.result = legacyDatabase;
                request.onsuccess?.({ target: request });
              }, 0);
              return request;
            }
            return Reflect.apply(target.open, target, [name, ...args]);
          };
        }
        return Reflect.get(target, property, target);
      },
    });
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: guardedIndexedDB });
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  let addressDeleteConfirmationSeen = false;
  const confirmedDialogs = [];
  page.on('dialog', dialog => {
    confirmedDialogs.push({ type: dialog.type(), message: dialog.message() });
    if (dialog.type() === 'confirm' &&
        dialog.message() === 'Delete Ada Lovelace from this browser? This cannot be undone.') {
      addressDeleteConfirmationSeen = true;
    }
    void dialog.accept();
  });

  const response = await page.goto(baseUrl + 'apps/doors98/?workspace=sandbox-os', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Doors98 2.0 route did not return HTTP 200.');
  await page.waitForFunction(() =>
    document.querySelector('[data-experience-root]')?.dataset.curioidAppActive === 'true' &&
    document.querySelector('[data-sandbox-root]')?.dataset.curioidAppActive === 'true'
  , null, { timeout: 10000 });
  await page.waitForFunction(() => (document.querySelector('[data-sandbox-status]')?.textContent || '').includes('READY'));

  const preview = page.locator('[data-sandbox-preview]');
  const frameSecurity = await preview.evaluate(element => ({
    hasSandbox: element.hasAttribute('sandbox'),
    sandboxTokens: element.sandbox.length,
    srcdoc: element.getAttribute('srcdoc') || '',
  }));
  assert.equal(frameSecurity.hasSandbox, true, 'Sandbox preview must carry the iframe sandbox attribute.');
  assert.equal(frameSecurity.sandboxTokens, 0, 'Sandbox preview must not grant script or same-origin permissions.');
  assert.match(frameSecurity.srcdoc, /script-src 'none'/);
  assert.match(frameSecurity.srcdoc, /connect-src 'none'/);
  assert.match(frameSecurity.srcdoc, /frame-src 'none'/);

  await page.locator('[data-sandbox-title]').fill('Doors98 browser test');
  await page.locator('[data-sandbox-html]').fill('<main><h1>Isolated Preview Works</h1><p>Saved in the Sandbox owner namespace.</p><script>window.__sandboxScriptRan = true</script></main>');
  await page.locator('[data-sandbox-css]').fill('body { background:#f7f3df; color:#234; } h1 { font-size:42px; }');
  await page.locator('[data-sandbox-render]').click();
  await page.waitForFunction(() => (document.querySelector('[data-sandbox-status]')?.textContent || '').includes('SCRIPTS AND NETWORK BLOCKED'));
  const renderedMarkup = await preview.getAttribute('srcdoc');
  assert.match(renderedMarkup || '', /Isolated Preview Works/);
  assert.match(renderedMarkup || '', /window\.__sandboxScriptRan/);

  await page.locator('[data-sandbox-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-sandbox-status]')?.textContent || '').includes('SAVED / Doors98 browser test'));
  const savedDocument = await readRecord(page, 'sandbox-os', 'sandbox-os/workspaces', 'workspace-starter');
  assert.equal(savedDocument?.ownerAppId, 'sandbox-os');
  assert.equal(savedDocument?.namespace, 'sandbox-os/workspaces');
  assert.equal(savedDocument?.payload?.html.includes('Isolated Preview Works'), true);

  const desktopRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'desktop-state');
  assert.equal(desktopRecord?.ownerAppId, 'dead-interface');
  assert.equal(desktopRecord?.payload?.lastWorkspace, 'sandbox-os');

  await page.locator('[data-doors98-action="minimize"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-window]')?.hidden === true);
  await page.locator('[data-doors98-action="restore"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-window]')?.hidden === false);
  assert.equal(await page.locator('[data-sandbox-html]').inputValue().then(value => value.includes('Isolated Preview Works')), true,
    'Minimize and restore must retain the current editor contents.');

  const downloadWait = page.waitForEvent('download');
  await page.locator('[data-sandbox-export]').click();
  const download = await downloadWait;
  assert.match(download.suggestedFilename(), /doors98-browser-test\.curioid-sandbox\.json/);

  await page.locator('[data-sandbox-new]').click();
  await page.locator('[data-sandbox-title]').fill('Second saved workspace');
  await page.locator('[data-sandbox-html]').fill('<main><h1>Second document</h1></main>');
  await page.locator('[data-sandbox-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-sandbox-status]')?.textContent || '').includes('SAVED / Second saved workspace'));
  const workspaceOptions = await page.locator('[data-sandbox-documents] option').allTextContents();
  assert.ok(workspaceOptions.some(label => label.includes('Doors98 browser test')));
  assert.ok(workspaceOptions.some(label => label.includes('Second saved workspace')));

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-sandbox-root]')?.dataset.curioidAppActive === 'true');
  await page.waitForFunction(() => document.querySelector('[data-sandbox-title]')?.value === 'Second saved workspace');
  assert.match(await page.locator('[data-sandbox-html]').inputValue(), /Second document/);

  // Field Notes is optional. Install explicitly, open lazily and remove only
  // the placement while preserving its existing owner record.
  await page.locator('[data-sandbox-modules-toggle]').click();
  assert.equal(await page.locator('[data-sandbox-module-shelf]').isVisible(), true);
  assert.match(await page.locator('[data-sandbox-module-placement]').textContent() || '', /NOT INSTALLED/);
  await page.locator('[data-sandbox-module-install]').click();
  await page.waitForFunction(() => document.querySelector('[data-sandbox-module-placement]')?.textContent?.includes('INSTALLED'));
  const placement = await readRecord(page, 'sandbox-os', 'sandbox-os/workspaces', 'module-shelf-state');
  assert.equal(placement?.ownerAppId, 'sandbox-os');
  assert.ok(placement?.payload?.installedModuleIds?.includes('field-notes'));
  await page.locator('[data-sandbox-module-open]').click();
  await page.waitForFunction(() => document.querySelector('[data-sandbox-module-mount]')?.dataset.curioidAppActive === 'true');
  await page.waitForFunction(() => document.querySelector('[data-field-notes-migration]')?.hidden === false);
  assert.equal(await page.locator('[data-field-notes-count]').textContent(), 'IMPORT PENDING',
    'Field Notes must wait for an explicit import decision when hosted in Doors98.');
  await page.locator('[data-field-notes-import]').click();
  await page.waitForFunction(() => document.querySelector('[data-field-notes-migration]')?.hidden === true
    && document.querySelector('[data-field-notes-count]')?.textContent?.includes('1'));

  const notesBeforeRemoval = await readRecord(page, 'field-notes', 'field-notes/notes', 'state');
  assert.equal(notesBeforeRemoval?.ownerAppId, 'field-notes');
  assert.equal(notesBeforeRemoval?.payload?.notes?.[0]?.eventId, 'registry:unclaimed-receipt:001');
  const notesExportWait = page.waitForEvent('download');
  await page.locator('[data-field-notes-export]').click();
  const notesExport = await notesExportWait;
  assert.match(notesExport.suggestedFilename(), /curioid-field-notes-/);
  await page.locator('[data-sandbox-module-back]').click();
  await page.waitForFunction(() => document.querySelector('[data-sandbox-module-shelf]')?.hidden === false);
  await page.locator('[data-sandbox-module-remove]').click();
  await page.waitForFunction(() => (document.querySelector('[data-sandbox-module-status]')?.textContent || '').includes('removed from this Sandbox'));
  const notesAfterRemoval = await readRecord(page, 'field-notes', 'field-notes/notes', 'state');
  assert.deepEqual(notesAfterRemoval?.payload, notesBeforeRemoval?.payload, 'Uninstall must preserve the Field Notes owner record.');
  const placementAfterRemoval = await readRecord(page, 'sandbox-os', 'sandbox-os/workspaces', 'module-shelf-state');
  assert.equal(placementAfterRemoval?.payload?.installedModuleIds?.includes('field-notes'), false);

  // The old Field Notes URL now opens the optional install view, not a second app.
  await page.goto(baseUrl + 'apps/field-notes/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => location.pathname.endsWith('/apps/doors98/') && new URL(location.href).searchParams.get('module') === 'field-notes');
  await page.waitForFunction(() => document.querySelector('[data-sandbox-module-shelf]')?.hidden === false);
  assert.match(await page.locator('[data-sandbox-module-placement]').textContent() || '', /NOT INSTALLED/);
  assert.notEqual(await page.locator('[data-sandbox-module-mount]').getAttribute('data-curioid-app-active'), 'true');

  const legacyState = await page.evaluate(async () => ({
    sentinel: localStorage.getItem('curioid-doors98-legacy-sentinel'),
    fieldNotes: localStorage.getItem('curioid-anomaly-state-v1'),
    databases: (await indexedDB.databases()).map(item => item.name),
  }));
  assert.equal(legacyState.sentinel, 'must-remain-unchanged');
  assert.ok(legacyState.fieldNotes?.includes('registry:unclaimed-receipt:001'), 'The original legacy Field Notes source remains unchanged after module removal.');
  const dbNames = legacyState.databases;
  for (const legacyName of ['Doors98_C_Memory', 'curioid-user-desktops-v1', 'curioid-user-worlds-v1', 'curioid-os-studio-drafts-v1']) {
    assert.equal(dbNames.includes(legacyName), false, `The pilot must not create/open legacy database ${legacyName}.`);
  }

  await page.locator('[data-doors98-action="close"]').click();
  await page.waitForFunction(() => document.querySelector('[data-sandbox-root]')?.dataset.curioidAppActive !== 'true');
  // Leave the optional Field Notes install URL so a later reload does not
  // intentionally reopen its hosted Sandbox workspace.
  await page.goto(baseUrl + 'apps/doors98/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (document.querySelector('[data-doors98-status]')?.textContent || '').includes('DESKTOP READY'));
  await page.locator('[data-doors98-action="start"]').click();
  assert.equal(await page.locator('[data-doors98-start-menu]').isVisible(), true);
  const programRows = page.locator('[data-doors98-program]');
  assert.equal(await programRows.count(), 186, 'The legacy program directory must contain all 186 source entries.');
  assert.match(await page.locator('[data-doors98-program-count]').textContent() || '', /186 \/ 186 PROGRAMS/);
  await page.locator('[data-doors98-program-search]').fill('Virtual PC');
  assert.equal(await programRows.count(), 186, 'Filtering must preserve the complete catalogue rather than deleting entries.');
  const virtualPc = page.locator('[data-doors98-program][data-program-id="virtual-pc"]');
  assert.equal(await virtualPc.isVisible(), true);
  assert.equal(await virtualPc.getAttribute('data-program-group'), 'system');
  assert.equal(await virtualPc.getAttribute('data-program-room'), 'service');
  assert.match(await virtualPc.textContent() || '', /OPEN PROGRAM/);
  assert.equal(await page.locator('[data-doors98-program-empty]').isVisible(), false);
  await page.locator('[data-doors98-program-search]').fill('KEY RING');
  const keyRingProgram = page.locator('[data-doors98-program][data-program-id="file-manager"]');
  assert.equal(await keyRingProgram.isVisible(), true);
  assert.match(await keyRingProgram.textContent() || '', /OPEN KEY RING/);
  await keyRingProgram.locator('[data-doors98-action="keyring"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === true);
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('');
  await page.locator('[data-doors98-program-group]').selectOption('games');
  const gamesVisible = await page.locator('[data-doors98-program]:visible').count();
  assert.ok(gamesVisible > 0);
  assert.equal(await page.locator('[data-doors98-program]:visible[data-program-group="system"]').count(), 0);
  await page.locator('[data-doors98-program-group]').selectOption('all');
  await page.locator('[data-doors98-program-room]').selectOption('records');
  const recordsVisible = await page.locator('[data-doors98-program]:visible').count();
  assert.ok(recordsVisible > 0);
  assert.equal(await page.locator('[data-doors98-program]:visible:not([data-program-room="records"])').count(), 0);
  await page.locator('[data-doors98-program-room]').selectOption('all');
  assert.equal(await page.locator('[data-doors98-program]:visible').count(), 186);

  // Native Doors98 programs must launch, work and retain their
  // state without leaving the single Doors98 desktop host.
  await page.locator('[data-doors98-program][data-program-id="sticky-notes"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="sticky-notes"]')?.hidden === false);
  await page.locator('[data-native-sticky-title]').fill('Release checklist');
  await page.locator('[data-native-sticky-color]').selectOption('blue');
  await page.locator('[data-native-sticky-text]').fill('Verify the candidate build.\nKeep main untouched.');
  await page.locator('[data-native-sticky-action="save"]').click();
  await page.waitForFunction(() => /SAVED AND VERIFIED/.test(document.querySelector('[data-native-sticky-status]')?.textContent || ''));
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program][data-program-id="sticky-notes"] [data-doors98-action="program"]').click();
  assert.equal(await page.locator('[data-native-sticky-title]').inputValue(), 'Release checklist');
  assert.equal(await page.locator('[data-native-sticky-color]').inputValue(), 'blue');
  assert.equal(await page.locator('[data-native-sticky-text]').inputValue(), 'Verify the candidate build.\nKeep main untouched.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="calculator"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-native-panel]')?.hidden === false);
  await page.locator('[data-native-calc-key="7"]').click();
  await page.locator('[data-native-calc-key="+"]').click();
  await page.locator('[data-native-calc-key="8"]').click();
  await page.locator('[data-native-calc-key="="]').click();
  assert.equal(await page.locator('[data-native-calc-display]').textContent(), '15',
    'Native calculator must perform arithmetic without evaluating input as code.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="clock"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => /^\d{1,2}:\d{2}:\d{2}/.test(document.querySelector('[data-native-clock-display]')?.textContent || ''));
  assert.ok((await page.locator('[data-native-clock-date]').textContent() || '').length > 8);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="world-clock"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-native-world-zone]')].every(item => item.textContent && item.textContent !== '--:--'));
  assert.equal(await page.locator('[data-native-world-zone]').count(), 5);
  assert.match(await page.locator('[data-native-world-zone="Europe/Athens"]').textContent() || '', /^\d{1,2}:\d{2}/);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="calendar"] [data-doors98-action="program"]').click();
  const originalMonth = await page.locator('[data-native-calendar-heading]').textContent();
  assert.ok(await page.locator('[data-native-calendar-day]').count() >= 28);
  await page.locator('[data-native-calendar-action="next"]').click();
  assert.notEqual(await page.locator('[data-native-calendar-heading]').textContent(), originalMonth);
  await page.locator('[data-native-calendar-action="previous"]').click();
  assert.equal(await page.locator('[data-native-calendar-heading]').textContent(), originalMonth);
  await page.locator('[data-native-calendar-action="today"]').click();
  await page.locator('[data-native-calendar-day]').nth(0).click();
  assert.match(await page.locator('[data-native-calendar-selected]').textContent() || '', /\d{4}/);
  assert.equal(await page.locator('[data-native-calendar-day][aria-pressed="true"]').count(), 1);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="unit-converter"] [data-doors98-action="program"]').click();
  await page.locator('[data-native-converter-kind]').selectOption('temperature');
  await page.locator('[data-native-converter-value]').fill('100');
  assert.match(await page.locator('[data-native-converter-result]').textContent() || '', /212 F/);
  await page.locator('[data-native-converter-kind]').selectOption('length');
  await page.locator('[data-native-converter-value]').fill('2');
  assert.match(await page.locator('[data-native-converter-result]').textContent() || '', /2 km = 2,000 m/);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="text-toolkit"] [data-doors98-action="program"]').click();
  await page.locator('[data-native-text-input]').fill('hello World\nsecond line');
  await page.locator('[data-native-text-action="uppercase"]').click();
  assert.equal(await page.locator('[data-native-text-input]').inputValue(), 'HELLO WORLD\nSECOND LINE');
  assert.match(await page.locator('[data-native-text-stats]').textContent() || '', /4 words/);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="json-workbench"] [data-doors98-action="program"]').click();
  await page.locator('[data-native-json-input]').fill('{"a":1,"b":[true,false]}');
  await page.locator('[data-native-json-action="format"]').click();
  assert.match(await page.locator('[data-native-json-input]').inputValue(), /\n  "a": 1/);
  await page.locator('[data-native-json-action="validate"]').click();
  assert.match(await page.locator('[data-native-json-status]').textContent() || '', /JSON VALID/);
  await page.locator('[data-native-json-input]').fill('{not valid');
  await page.locator('[data-native-json-action="validate"]').click();
  assert.match(await page.locator('[data-native-json-status]').textContent() || '', /INVALID JSON/);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="paint"] [data-doors98-action="program"]').click();
  const paintCanvas = page.locator('[data-native-paint-canvas]');
  await page.waitForFunction(() => document.querySelector('[data-native-paint-canvas]')?.closest('[data-native-program-view]')?.hidden === false);
  const paintBounds = await paintCanvas.boundingBox();
  assert.ok(paintBounds && paintBounds.width > 100 && paintBounds.height > 100, 'Paint canvas must have a usable pointer target.');
  await page.mouse.move(paintBounds.x + paintBounds.width * 0.25, paintBounds.y + paintBounds.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(paintBounds.x + paintBounds.width * 0.6, paintBounds.y + paintBounds.height * 0.45, { steps: 8 });
  await page.mouse.up();
  assert.match(await page.locator('[data-native-paint-status]').textContent() || '', /Drawing updated/);
  await page.locator('[data-native-paint-action="save"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-paint-status]')?.textContent === 'PAINT SAVED LOCALLY.');
  let paintRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-paint-document');
  assert.equal(paintRecord?.payload?.format, 'curioid-doors98-paint-document');
  assert.equal(paintRecord?.payload?.strokes?.length, 1, 'The vector drawing must be persisted as one stroke.');
  assert.ok(paintRecord?.payload?.strokes?.[0]?.points?.length >= 2, 'The saved stroke must retain its points.');

  await page.locator('[data-native-paint-action="undo"]').click();
  await page.locator('[data-native-paint-action="save"]').click();
  paintRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-paint-document');
  assert.equal(paintRecord?.payload?.strokes?.length, 0, 'Undo must be saved without deleting the document.');
  await page.locator('[data-native-paint-action="redo"]').click();
  await page.locator('[data-native-paint-action="save"]').click();
  paintRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-paint-document');
  assert.equal(paintRecord?.payload?.strokes?.length, 1, 'Redo must restore the exact saved stroke.');

  const paintExportWait = page.waitForEvent('download');
  await page.locator('[data-native-paint-action="export"]').click();
  const paintExport = await paintExportWait;
  assert.equal(paintExport.suggestedFilename(), 'doors98-paint.png');
  const paintExportPath = await paintExport.path();
  assert.ok(paintExportPath, 'The Paint PNG export must be materialized.');
  const paintExportBytes = await readFile(paintExportPath);
  assert.deepEqual([...paintExportBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10],
    'Paint export must be a real PNG image.');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program][data-program-id="paint"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-paint-status]')?.textContent === 'Saved Paint document loaded.');
  const restoredPaintPixel = await paintCanvas.evaluate(canvas => {
    const context = canvas.getContext('2d');
    return context ? [...context.getImageData(408, 189, 1, 1).data] : null;
  });
  assert.ok(restoredPaintPixel && restoredPaintPixel[0] < 100 && restoredPaintPixel[1] < 120 && restoredPaintPixel[2] < 100,
    'Closing and reopening Paint must render the saved drawing from the Doors98 owner record.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="timer-desk"] [data-doors98-action="program"]').click();
  await page.locator('[data-native-timer-input]').fill('2');
  await page.locator('[data-native-timer-action="start"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-timer-status]')?.textContent === 'TIME COMPLETE.', null, { timeout: 5000 });
  assert.equal(await page.locator('[data-native-timer-display]').textContent(), '00:00');
  await page.locator('[data-native-timer-input]').fill('7');
  await page.locator('[data-native-timer-action="start"]').click();
  await page.locator('[data-native-timer-action="pause"]').click();
  assert.match(await page.locator('[data-native-timer-status]').textContent() || '', /TIMER PAUSED/);
  await page.locator('[data-native-timer-action="reset"]').click();
  assert.equal(await page.locator('[data-native-timer-display]').textContent(), '00:07');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  await page.locator('[data-doors98-program][data-program-id="notes"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => ['No saved notes yet.', 'Saved notes loaded.'].includes(document.querySelector('[data-native-notes-status]')?.textContent || ''));
  assert.equal(await page.locator('[data-native-notes-text]').isEnabled(), true);
  await page.locator('[data-native-notes-text]').fill('CURIOID native Notes recovery check.');
  await page.locator('[data-native-notes-action="save"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-notes-status]')?.textContent === 'NOTES SAVED LOCALLY.');
  const nativeNotesRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-notes');
  assert.equal(nativeNotesRecord?.payload?.text, 'CURIOID native Notes recovery check.',
    'Notes must persist under the Doors98 owner namespace.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program][data-program-id="notes"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-notes-status]')?.textContent === 'Saved notes loaded.');
  assert.equal(await page.locator('[data-native-notes-text]').inputValue(), 'CURIOID native Notes recovery check.',
    'Saved Notes must survive closing and reopening the native program.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  // Address Book CRUD remains local to the original Doors98 storage owner.
  await page.locator('[data-doors98-program][data-program-id="address"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => /No contacts saved yet/.test(document.querySelector('[data-native-address-status]')?.textContent || ''));
  await page.locator('[data-native-address-name]').fill('Ada Lovelace');
  await page.locator('[data-native-address-email]').fill('ada@example.test');
  await page.locator('[data-native-address-phone]').fill('+44 20 0000 0000');
  await page.locator('[data-native-address-company]').fill('Analytical Engines');
  await page.locator('[data-native-address-notes]').fill('Mathematician and computing pioneer.');
  await page.locator('[data-native-address-save]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-address-status]')?.textContent?.includes('CONTACT SAVED LOCALLY.'));
  let addressRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-address-book');
  assert.equal(addressRecord?.payload?.format, 'curioid-doors98-address-book');
  assert.equal(addressRecord?.payload?.contacts?.length, 1);
  assert.equal(addressRecord?.payload?.contacts?.[0]?.name, 'Ada Lovelace');
  assert.equal(addressRecord?.payload?.contacts?.[0]?.email, 'ada@example.test');
  assert.equal(addressRecord?.ownerAppId, 'dead-interface');
  assert.equal(addressRecord?.namespace, 'dead-interface/desktop');

  await page.locator('[data-native-address-search]').fill('ANALYTICAL');
  assert.equal(await page.locator('[data-native-address-select]').count(), 1);
  await page.locator('[data-native-address-search]').fill('not-in-the-directory');
  assert.equal(await page.locator('[data-native-address-select]').count(), 0);
  await page.locator('[data-native-address-search]').fill('');
  await page.locator('[data-native-address-select]').click();
  await page.locator('[data-native-address-phone]').fill('+44 20 1234 5678');
  await page.locator('[data-native-address-save]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-address-status]')?.textContent?.includes('CONTACT SAVED LOCALLY.'));
  addressRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-address-book');
  assert.equal(addressRecord?.payload?.contacts?.[0]?.phone, '+44 20 1234 5678',
    'Editing a contact must replace only the selected entry.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program][data-program-id="address"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-address-status]')?.textContent?.includes('1 contact(s) loaded'));
  assert.equal(await page.locator('[data-native-address-name]').inputValue(), 'Ada Lovelace',
    'Address Book must restore a saved contact after closing and reopening.');
  await page.locator('[data-native-address-delete]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-address-status]')?.textContent === 'CONTACT DELETED FROM THIS BROWSER.');
  assert.equal(addressDeleteConfirmationSeen, true, 'Deleting a contact must require explicit confirmation.');
  addressRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-address-book');
  assert.equal(addressRecord?.payload?.contacts?.length, 0,
    'Deleting a contact must commit an empty valid address book, not erase or change another owner.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  // Session Monitor exposes only browser-provided session diagnostics.
  await page.locator('[data-doors98-program][data-program-id="system-monitor"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => /^\d{2}:\d{2}:\d{2}$/.test(document.querySelector('[data-monitor-uptime]')?.textContent || ''));
  assert.equal(await page.locator('[data-monitor-viewport]').textContent(), '1440 × 1000');
  assert.match(await page.locator('[data-monitor-network]').textContent() || '', /^(ONLINE|OFFLINE) \/ BROWSER HINT$/);
  assert.match(await page.locator('[data-monitor-heap]').textContent() || '', /^(NOT EXPOSED|\d+(?:\.\d+)? MB \/ \d+(?:\.\d+)? MB LIMIT)$/);
  assert.match(await page.locator('[data-monitor-scale]').textContent() || '', /\d+(?:\.\d+)?×/);
  assert.match(await page.locator('[data-monitor-active]').textContent() || '', /SESSION MONITOR/);
  assert.match(await page.locator('[data-native-program-view="system-monitor"]').textContent() || '', /does not expose CPU utilization, physical RAM/);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();

  // Run Virtual PC in a separate synthetic profile so guest files and VM
  // snapshots exercise the real owner-scoped Key Ring without affecting the
  // existing desktop acceptance fixture.
  const virtualPcContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true,
  });
  const virtualPcPage = await virtualPcContext.newPage();
  const virtualPcPageErrors = [];
  virtualPcPage.on('pageerror', error => virtualPcPageErrors.push(error.message));
  virtualPcPage.on('dialog', dialog => dialog.accept());
  const virtualPcResponse = await virtualPcPage.goto(baseUrl + 'apps/doors98/', { waitUntil: 'domcontentloaded' });
  assert.equal(virtualPcResponse?.status(), 200);
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-doors98-status]')?.textContent || '').includes('DESKTOP READY'));
  await virtualPcPage.locator('[data-doors98-action="start"]').click();
  await virtualPcPage.locator('[data-doors98-program][data-program-id="virtual-pc"] [data-doors98-action="program"]').click();
  await virtualPcPage.waitForFunction(() => document.querySelector('[data-doors98-v86-panel]')?.hidden === false);
  await virtualPcPage.locator('[data-v86-start]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-status]')?.textContent || '').includes('Select the v86 JavaScript engine'));
  assert.equal(await virtualPcPage.locator('[data-v86-frame-host] iframe').count(), 0,
    'Missing local engine inputs must not create a guest frame.');
  await virtualPcPage.locator('[data-v86-blank-disk-size]').selectOption('32');
  await virtualPcPage.locator('[data-v86-create-disk]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-disk-status]')?.textContent || '').includes('BLANK HDD READY'));
  assert.match(await virtualPcPage.locator('[data-v86-disk-status]').textContent() || '', /KEY RING/);
  const fakeV86 = `window.V86 = class FakeV86 {
    constructor(options) {
      this.listeners = new Map();
      window.parent.postMessage({
        type: 'CURIOID_V86_TEST_DEVICE_MAP',
        deviceMap: {
          bootOrder: options.boot_order,
          cdrom: Boolean(options.cdrom), hda: Boolean(options.hda),
          hdb: Boolean(options.hdb), fda: Boolean(options.fda),
          fdb: Boolean(options.fdb),
          network: Boolean(options.network || options.network_adapter || options.network_relay_url),
        },
      }, '*');
      const canvas = options.screen_container.querySelector('canvas');
      if (canvas) canvas.style.display = 'block';
      window.setTimeout(() => this.listeners.get('emulator-ready')?.(), 0);
    }
    add_listener(name, callback) { this.listeners.set(name, callback); }
    async run() {}
    async stop() {}
    async destroy() {}
    restart() {}
    async save_state() { return new Uint8Array([0x56, 0x38, 0x36]).buffer; }
    async restore_state(buffer) { if (!(buffer instanceof ArrayBuffer)) throw new Error('Bad test snapshot'); }
    keyboard_send_scancodes() {}
    screen_make_screenshot() {
      const canvas = document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 3;
      const context = canvas.getContext('2d');
      context.fillStyle = '#d8ff77';
      context.fillRect(0, 0, 4, 3);
      return canvas;
    }
  }; `;
  const v86Fixture = (name, mimeType, bytes) => ({ name, mimeType, buffer: Buffer.from(bytes) });
  await virtualPcPage.locator('[data-v86-engine]').setInputFiles(
    v86Fixture('libv86-test.js', 'text/javascript', fakeV86));
  await virtualPcPage.locator('[data-v86-wasm]').setInputFiles(
    v86Fixture('v86-test.wasm', 'application/wasm', [0, 97, 115, 109]));
  await virtualPcPage.locator('[data-v86-bios]').setInputFiles(
    v86Fixture('seabios.bin', 'application/octet-stream', [1, 2, 3, 4]));
  await virtualPcPage.locator('[data-v86-vga-bios]').setInputFiles(
    v86Fixture('vgabios.bin', 'application/octet-stream', [5, 6, 7, 8]));
  await virtualPcPage.locator('[data-v86-boot]').setInputFiles(
    v86Fixture('guest-installer.iso', 'application/octet-stream', [9, 10, 11, 12]));
  await virtualPcPage.locator('[data-v86-secondary]').setInputFiles(
    v86Fixture('guest-target.img', 'application/octet-stream', [13, 14, 15, 16]));
  await virtualPcPage.locator('[data-v86-extra-type]').selectOption('floppy');
  await virtualPcPage.locator('[data-v86-extra]').setInputFiles(
    v86Fixture('guest-tools.ima', 'application/octet-stream', [17, 18, 19, 20]));
  await virtualPcPage.locator('[data-v86-memory]').selectOption('64');
  await virtualPcPage.evaluate(() => {
    window.__v86DeviceMapPromise = new Promise(resolve => {
      const receive = event => {
        if (event.data?.type !== 'CURIOID_V86_TEST_DEVICE_MAP') return;
        window.removeEventListener('message', receive);
        resolve(event.data.deviceMap);
      };
      window.addEventListener('message', receive);
    });
  });
  await virtualPcPage.locator('[data-v86-start]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-status]')?.textContent || '').includes('GUEST RUNNING'), null, { timeout: 15000 });
  const guestFrame = virtualPcPage.locator('[data-v86-frame-host] iframe');
  assert.equal(await guestFrame.count(), 1);
  const mappedDevices = await virtualPcPage.evaluate(() => window.__v86DeviceMapPromise);
  assert.deepEqual(mappedDevices, {
    bootOrder: 0x213, cdrom: true, hda: true, hdb: false,
    fda: true, fdb: false, network: false,
  }, 'CD/DVD boot must map its installer, secondary HDD and extra floppy to distinct devices with networking disabled.');
  assert.equal(await guestFrame.getAttribute('sandbox'), 'allow-scripts',
    'The guest must keep its opaque origin; allow-same-origin is forbidden.');
  assert.equal(await guestFrame.getAttribute('referrerpolicy'), 'no-referrer');
  await virtualPcPage.locator('[data-v86-pause]').click();
  await virtualPcPage.waitForFunction(() => document.querySelector('[data-v86-status]')?.textContent === 'GUEST PAUSED');
  await virtualPcPage.locator('[data-v86-resume]').click();
  await virtualPcPage.waitForFunction(() => document.querySelector('[data-v86-status]')?.textContent === 'GUEST RESUMED');
  await virtualPcPage.locator('[data-v86-save]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-status]')?.textContent || '').includes('SHA-256 VERIFIED VM SNAPSHOT SAVED'));
  await virtualPcPage.locator('[data-v86-screenshot]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-status]')?.textContent || '').includes('GUEST SCREENSHOT SAVED'));
  const v86KeyRing = await readRecord(virtualPcPage, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.ok(v86KeyRing?.payload?.files?.some(item => item.name === 'doors98-blank-32mb.img'),
    'The blank HDD must be stored as an owner-scoped Key Ring asset.');
  assert.ok(v86KeyRing?.payload?.files?.some(item => item.name.endsWith('.v86state')),
    'The integrity-checked VM snapshot must be saved in the Key Ring.');
  assert.ok(v86KeyRing?.payload?.files?.some(item => item.name.endsWith('.png')),
    'The guest screenshot must be saved in the Key Ring.');
  const snapshotOption = virtualPcPage.locator('[data-v86-keyring-snapshot] option').filter({ hasText: '.v86state' });
  const snapshotId = await snapshotOption.getAttribute('value');
  assert.ok(snapshotId, 'The saved VM snapshot must appear in the Key Ring restore picker.');
  await virtualPcPage.locator('[data-v86-keyring-snapshot]').selectOption(snapshotId);
  await virtualPcPage.locator('[data-v86-stop]').click();
  await virtualPcPage.waitForFunction(() => document.querySelector('[data-v86-screen-shell]')?.hidden === true);
  await virtualPcPage.locator('[data-v86-restore-key]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-status]')?.textContent || '').includes('GUEST RUNNING'), null, { timeout: 15000 });
  await virtualPcPage.locator('[data-v86-ctrl-alt-del]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-status]')?.textContent || '').includes('CTRL+ALT+DELETE SENT TO THE GUEST KEYBOARD'));
  await virtualPcPage.locator('[data-v86-reset]').click();
  await virtualPcPage.waitForFunction(() =>
    (document.querySelector('[data-v86-status]')?.textContent || '').includes('GUEST RESET REQUESTED'));
  await virtualPcPage.locator('[data-v86-stop]').click();
  await virtualPcPage.waitForFunction(() => document.querySelector('[data-v86-screen-shell]')?.hidden === true);
  assert.equal(await guestFrame.count(), 0);

  // Exercise the alternate floppy-first and hard-disk-first device wiring.
  // Each mapping is observed through a test-only message from the opaque guest
  // frame; the production guest bridge remains a private MessageChannel.
  const verifyV86DeviceMap = async ({ label, bootType, bootName, extraType, extraName, expected }) => {
    await virtualPcPage.locator('[data-v86-boot-type]').selectOption(bootType);
    await virtualPcPage.locator('[data-v86-boot]').setInputFiles(
      v86Fixture(bootName, 'application/octet-stream', [0x31, 0x32, 0x33, 0x34]));
    await virtualPcPage.locator('[data-v86-extra-type]').selectOption(extraType);
    if (extraType !== 'none') {
      await virtualPcPage.locator('[data-v86-extra]').setInputFiles(
        v86Fixture(extraName, 'application/octet-stream', [0x41, 0x42, 0x43, 0x44]));
    }
    await virtualPcPage.evaluate(() => {
      window.__v86DeviceMapPromise = new Promise(resolve => {
        const receive = event => {
          if (event.data?.type !== 'CURIOID_V86_TEST_DEVICE_MAP') return;
          window.removeEventListener('message', receive);
          resolve(event.data.deviceMap);
        };
        window.addEventListener('message', receive);
      });
    });
    await virtualPcPage.locator('[data-v86-start]').click();
    await virtualPcPage.waitForFunction(() =>
      (document.querySelector('[data-v86-status]')?.textContent || '').includes('GUEST RUNNING'), null, { timeout: 15000 });
    const map = await virtualPcPage.evaluate(() => window.__v86DeviceMapPromise);
    assert.deepEqual(map, expected, label + ' must map each selected disk/media type to a distinct device without networking.');
    await virtualPcPage.locator('[data-v86-stop]').click();
    await virtualPcPage.waitForFunction(() => document.querySelector('[data-v86-screen-shell]')?.hidden === true);
    assert.equal(await virtualPcPage.locator('[data-v86-frame-host] iframe').count(), 0,
      label + ' must release the guest frame when stopped.');
  };

  await verifyV86DeviceMap({
    label: 'Floppy-first + installer CD + secondary HDD',
    bootType: 'floppy', bootName: 'guest-boot.ima',
    extraType: 'cdrom', extraName: 'guest-installer.iso',
    expected: { bootOrder: 0x231, cdrom: true, hda: true, hdb: false, fda: true, fdb: false, network: false },
  });
  await verifyV86DeviceMap({
    label: 'Hard-disk-first + tools floppy + secondary HDD',
    bootType: 'disk', bootName: 'guest-primary.img',
    extraType: 'floppy', extraName: 'guest-tools.ima',
    expected: { bootOrder: 0x132, cdrom: false, hda: true, hdb: true, fda: true, fdb: false, network: false },
  });
  await verifyV86DeviceMap({
    label: 'Hard-disk-first + installer CD + secondary HDD',
    bootType: 'disk', bootName: 'guest-primary-cd.img',
    extraType: 'cdrom', extraName: 'guest-install.iso',
    expected: { bootOrder: 0x132, cdrom: true, hda: true, hdb: true, fda: false, fdb: false, network: false },
  });

  assert.deepEqual(virtualPcPageErrors, [], 'Virtual PC/V86 raised uncaught browser errors.');
  await virtualPcContext.close();


  await page.locator('[data-doors98-action="start"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-start-menu]')?.hidden === true);
  await page.locator('[data-doors98-personal-room-name]').fill('Recovery Room');
  await page.locator('[data-doors98-personal-room-form] button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-personal-room-list]')?.textContent?.includes('Recovery Room'));
  const personalRoomRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'personal-rooms');
  assert.equal(personalRoomRecord?.ownerAppId, 'dead-interface');
  assert.equal(personalRoomRecord?.namespace, 'dead-interface/desktop');
  assert.equal(personalRoomRecord?.payload?.format, 'curioid-doors98-personal-rooms');
  assert.equal(personalRoomRecord?.payload?.rooms?.length, 1);
  assert.equal(personalRoomRecord?.payload?.rooms?.[0]?.name, 'Recovery Room');
  const personalRoomId = personalRoomRecord?.payload?.rooms?.[0]?.id;
  assert.match(personalRoomId || '', /^personal-room-/);
  const personalRoomShortcut = page.locator(`[data-doors98-personal-room-list] [data-room-id="${personalRoomId}"]`);
  assert.equal(await personalRoomShortcut.count(), 1);
  await personalRoomShortcut.click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-room-view]')?.hidden === false);
  assert.equal(await page.locator('[data-doors98-room-title]').textContent(), 'Recovery Room');
  assert.match(await page.locator('[data-doors98-room-description]').textContent() || '', /file-key migration is still pending/);
  assert.match(await page.locator('[data-doors98-room-program-count]').textContent() || '', /NO LEGACY PROGRAMS ASSIGNED/);
  await page.locator('[data-doors98-action="room-home"]').first().click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-room-view]')?.hidden === true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-doors98-personal-room-list]')?.textContent?.includes('Recovery Room'));
  await page.locator(`[data-doors98-personal-room-list] [data-room-id="${personalRoomId}"]`).click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-room-view]')?.hidden === false);
  await page.locator('[data-doors98-action="room-home"]').first().click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-room-view]')?.hidden === true);
  await page.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  await page.locator('[data-doors98-key-import]').setInputFiles({
    name: 'doors98-key-ring-test.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('CURIOID 2.1 key ring integrity test'),
  });
  await page.waitForFunction(() => document.querySelector('[data-doors98-key-active-list]')?.textContent?.includes('doors98-key-ring-test.txt'));
  const keyRingRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.equal(keyRingRecord?.ownerAppId, 'dead-interface');
  assert.equal(keyRingRecord?.namespace, 'dead-interface/desktop');
  assert.equal(keyRingRecord?.payload?.format, 'curioid-doors98-key-ring');
  assert.equal(keyRingRecord?.payload?.version, 1);
  assert.equal(keyRingRecord?.payload?.files?.length, 1);
  assert.equal(keyRingRecord?.payload?.returned?.length, 0);
  const keyEntry = keyRingRecord?.payload?.files?.[0];
  assert.equal(keyEntry?.name, 'doors98-key-ring-test.txt');
  assert.equal(keyEntry?.asset?.ownerAppId, 'dead-interface');
  assert.equal(keyEntry?.asset?.namespace, 'dead-interface/desktop');
  assert.equal(keyEntry?.asset?.storage, 'opfs');
  assert.match(keyEntry?.asset?.sha256 || '', /^[a-f0-9]{64}$/);
  // Universal File Desk inspects the verified Key Ring asset without executing it.
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('UNIVERSAL FILE DESK');
  const ufdProgram = page.locator('[data-doors98-program][data-program-id="universal-file-desk"]');
  assert.equal(await ufdProgram.isVisible(), true);
  await ufdProgram.locator('[data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-ufd-list]')?.textContent?.includes('doors98-key-ring-test.txt'));
  await page.locator('[data-native-ufd-select]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-ufd-status]')?.textContent?.includes('INSPECTION COMPLETE'));
  const ufdDetails = await page.locator('[data-native-ufd-details]').textContent() || '';
  assert.match(ufdDetails, /TXT source \/ document/);
  assert.match(ufdDetails, /SHA-256/);
  assert.match(await page.locator('[data-native-ufd-preview]').textContent() || '', /CURIOID 2\.1 key ring integrity test/,
    'Text preview must display file content as text, never as executable markup.');
  await page.locator('[data-native-ufd-filter]').selectOption('source');
  assert.equal(await page.locator('[data-native-ufd-select]').count(), 1);
  await page.locator('[data-native-ufd-search]').fill('not-in-the-key-ring');
  assert.equal(await page.locator('[data-native-ufd-select]').count(), 0);
  await page.locator('[data-native-ufd-search]').fill('');
  await page.locator('[data-native-ufd-filter]').selectOption('all');
  const ufdDownloadsBefore = await page.evaluate(() => window.__testDownloadsWrites?.filter(item => item.name === 'doors98-key-ring-test.txt').length || 0);
  await page.locator('[data-native-ufd-export]').click();
  await page.waitForFunction(before => (window.__testDownloadsWrites?.filter(item => item.name === 'doors98-key-ring-test.txt').length || 0) > before,
    ufdDownloadsBefore);
  const ufdDownload = await page.evaluate(() => window.__testDownloadsWrites.filter(item => item.name === 'doors98-key-ring-test.txt').at(-1));
  assert.equal(ufdDownload?.content, 'CURIOID 2.1 key ring integrity test',
    'Universal File Desk export must retrieve the original verified bytes.');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);

  await page.locator(`[data-key-id="${keyEntry.id}"] [data-doors98-key-action="download"]`).click();
  await page.waitForFunction(() => window.__testDownloadsWrites?.some(item => item.name === 'doors98-key-ring-test.txt'));
  const keyDownload = await page.evaluate(() => window.__testDownloadsWrites.find(item => item.name === 'doors98-key-ring-test.txt'));
  assert.equal(keyDownload?.content, 'CURIOID 2.1 key ring integrity test',
    'Key Ring export must copy the verified asset bytes to the explicitly connected Downloads bridge.');
  await page.locator(`[data-key-id="${keyEntry.id}"] [data-doors98-key-action="return"]`).click();
  await page.waitForFunction(() => !document.querySelector('[data-doors98-key-active-list] .d98-key-row'));
  await page.locator('[data-doors98-key-tab="returned"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-key-return-list]')?.textContent?.includes('doors98-key-ring-test.txt'));
  const returnedKeyRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.equal(returnedKeyRecord?.payload?.files?.length, 0);
  assert.equal(returnedKeyRecord?.payload?.returned?.[0]?.id, keyEntry.id);
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('UNIVERSAL FILE DESK');
  await page.locator('[data-doors98-program][data-program-id="universal-file-desk"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-ufd-list]')?.textContent?.includes('KEY RETURN'));
  const returnedUfdRow = page.locator('[data-native-ufd-select]');
  assert.equal(await returnedUfdRow.count(), 1, 'Universal File Desk must include returned Keys as well as active Keys.');
  assert.equal(await returnedUfdRow.getAttribute('data-native-ufd-returned'), 'true');
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();


  // The File Desk check already returned to the desktop, so open KEY RETURN
  // directly from the Start directory without assuming the Key Ring is open.
  // The original KEY RETURN entry must show the exact recoverable file.
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('KEY RETURN');
  const keyReturnProgram = page.locator('[data-doors98-program][data-program-id="trash"]');
  assert.equal(await keyReturnProgram.isVisible(), true);
  assert.match(await keyReturnProgram.textContent() || '', /OPEN KEY RETURN/);
  await keyReturnProgram.locator('[data-doors98-action="key-return"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  assert.equal(await page.locator('[data-doors98-key-tab="returned"]').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('[data-doors98-key-return-list]').textContent() || '', /doors98-key-ring-test\.txt/);
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === true);

  // C: System Memory, Backup Centre and Disk Manager route to their existing
  // controls, with keyboard focus moved to the selected workspace region.
  const launchCatalogueProgram = async (searchText, programId, action) => {
    await page.locator('[data-doors98-action="start"]').click();
    await page.locator('[data-doors98-program-search]').fill(searchText);
    const row = page.locator(`[data-doors98-program][data-program-id="${programId}"]`);
    assert.equal(await row.isVisible(), true);
    await row.locator(`[data-doors98-action="${action}"]`).click();
    await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  };
  await launchCatalogueProgram('C: SYSTEM MEMORY', 'computer', 'system-memory');
  assert.equal(await page.locator('[data-key-drive-meter]').evaluate(el => document.activeElement === el), true);
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await launchCatalogueProgram('BACKUP CENTRE', 'backup-center', 'backup-center');
  assert.equal(await page.locator('[data-key-backup-panel]').evaluate(el => document.activeElement === el), true);
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await launchCatalogueProgram('DISK MANAGER', 'disk-manager', 'disk-manager');
  assert.equal(await page.locator('[data-key-assets-collect]').evaluate(el => document.activeElement === el), true);
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);

  // The collector must treat a Key in the returned folder as live data.
  const returnedOrphanName = await page.evaluate(async () => {
    const bytes = new TextEncoder().encode('CURIOID returned-key cleanup fixture');
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    const namespaceDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dead-interface/desktop'));
    const namespaceFolder = Array.from(new Uint8Array(namespaceDigest), value => value.toString(16).padStart(2, '0')).join('');
    const root = await navigator.storage.getDirectory();
    const app = await root.getDirectoryHandle('curioid-v2-assets');
    const owner = await app.getDirectoryHandle('dead-interface');
    const namespace = await owner.getDirectoryHandle(namespaceFolder);
    const name = hash + '.blob';
    const handle = await namespace.getFileHandle(name, { create: true });
    const writer = await handle.createWritable({ keepExistingData: false });
    await writer.write(bytes);
    await writer.close();
    return name;
  });
  await page.locator('[data-key-assets-collect]').click();
  await page.waitForFunction(() => (document.querySelector('[data-key-assets-collect-status]')?.textContent || '').includes('CLEANUP COMPLETE'));
  const returnedAssetPreserved = await page.evaluate(async hash => {
    const namespaceDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dead-interface/desktop'));
    const folder = Array.from(new Uint8Array(namespaceDigest), value => value.toString(16).padStart(2, '0')).join('');
    const root = await navigator.storage.getDirectory();
    const namespace = await (await (await root.getDirectoryHandle('curioid-v2-assets')).getDirectoryHandle('dead-interface')).getDirectoryHandle(folder);
    const file = await (await namespace.getFileHandle(hash + '.blob')).getFile();
    return file.size > 0;
  }, returnedKeyRecord?.payload?.returned?.[0]?.asset?.sha256);
  assert.equal(returnedAssetPreserved, true, 'A Key in Key Return must remain referenced and survive cleanup.');
  const returnedOrphanExists = await page.evaluate(async name => {
    const namespaceDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dead-interface/desktop'));
    const folder = Array.from(new Uint8Array(namespaceDigest), value => value.toString(16).padStart(2, '0')).join('');
    const root = await navigator.storage.getDirectory();
    const namespace = await (await (await root.getDirectoryHandle('curioid-v2-assets')).getDirectoryHandle('dead-interface')).getDirectoryHandle(folder);
    try { await namespace.getFileHandle(name); return true; }
    catch (error) { if (error?.name === 'NotFoundError') return false; throw error; }
  }, returnedOrphanName);
  assert.equal(returnedOrphanExists, false, 'A verified orphan must be removed even while another Key is in Key Return.');

  await page.locator(`[data-key-id="${keyEntry.id}"] [data-doors98-key-action="restore"]`).click();
  await page.waitForFunction(() => !document.querySelector('[data-doors98-key-return-list] .d98-key-row'));
  await page.locator('[data-doors98-key-tab="active"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-key-active-list]')?.textContent?.includes('doors98-key-ring-test.txt'));
  const restoredKeyRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.equal(restoredKeyRecord?.payload?.files?.[0]?.id, keyEntry.id);
  assert.equal(restoredKeyRecord?.payload?.returned?.length, 0);

  // Create one verified orphan and one corrupted content-addressed file.
  // Cleanup must remove only the verified orphan and preserve every referenced
  // active/returned key plus any file whose bytes do not match its filename.
  const orphanFixtures = await page.evaluate(async () => {
    const bytes = new TextEncoder().encode('CURIOID safe garbage collection fixture');
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    const namespaceDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dead-interface/desktop'));
    const namespaceFolder = Array.from(new Uint8Array(namespaceDigest), value => value.toString(16).padStart(2, '0')).join('');
    const root = await navigator.storage.getDirectory();
    const app = await root.getDirectoryHandle('curioid-v2-assets');
    const owner = await app.getDirectoryHandle('dead-interface');
    const namespace = await owner.getDirectoryHandle(namespaceFolder);
    const orphanName = hash + '.blob';
    const orphanHandle = await namespace.getFileHandle(orphanName, { create: true });
    const orphanWriter = await orphanHandle.createWritable({ keepExistingData: false });
    await orphanWriter.write(bytes);
    await orphanWriter.close();
    const corruptName = '0'.repeat(64) + '.blob';
    const corruptHandle = await namespace.getFileHandle(corruptName, { create: true });
    const corruptWriter = await corruptHandle.createWritable({ keepExistingData: false });
    await corruptWriter.write(new TextEncoder().encode('not the content addressed by this filename'));
    await corruptWriter.close();
    return { orphanName, corruptName, hasLocks: typeof navigator.locks?.request === 'function' };
  });
  assert.equal(orphanFixtures.hasLocks, true, 'The cleanup acceptance test requires cross-tab Web Locks.');
  await page.locator('[data-key-assets-collect]').click();
  await page.waitForFunction(() => (document.querySelector('[data-key-assets-collect-status]')?.textContent || '').includes('CLEANUP COMPLETE'));
  const cleanupStatus = await page.locator('[data-key-assets-collect-status]').textContent() || '';
  assert.match(cleanupStatus, /1 FILE\(S\)/);
  assert.match(cleanupStatus, /1 INVALID FILE\(S\) PRESERVED/);
  const cleanupVerification = await page.evaluate(async ({ orphanName, corruptName, activeHash }) => {
    const namespaceDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dead-interface/desktop'));
    const namespaceFolder = Array.from(new Uint8Array(namespaceDigest), value => value.toString(16).padStart(2, '0')).join('');
    const root = await navigator.storage.getDirectory();
    const app = await root.getDirectoryHandle('curioid-v2-assets');
    const owner = await app.getDirectoryHandle('dead-interface');
    const namespace = await owner.getDirectoryHandle(namespaceFolder);
    const exists = async name => {
      try { await namespace.getFileHandle(name); return true; }
      catch (error) { if (error?.name === 'NotFoundError') return false; throw error; }
    };
    const active = await namespace.getFileHandle(activeHash + '.blob');
    const activeFile = await active.getFile();
    return {
      orphanExists: await exists(orphanName),
      corruptExists: await exists(corruptName),
      activeExists: activeFile.size > 0,
      activeBytes: await activeFile.text(),
    };
  }, { orphanName: orphanFixtures.orphanName, corruptName: orphanFixtures.corruptName, activeHash: keyEntry.asset.sha256 });
  assert.equal(cleanupVerification.orphanExists, false, 'A verified unreferenced OPFS blob should be reclaimed.');
  assert.equal(cleanupVerification.corruptExists, true, 'A corrupted or unverifiable blob must remain untouched.');
  assert.equal(cleanupVerification.activeExists, true, 'An active Key Ring reference must survive cleanup.');
  assert.equal(cleanupVerification.activeBytes, 'CURIOID 2.1 key ring integrity test',
    'The referenced asset bytes must remain intact after garbage collection.');
  // OPFS raw .blob Files do not carry the Key Ring MIME metadata. Verify the
  // public read path restores that declared type after collection.
  const downloadsBeforeCleanupRead = await page.evaluate(() =>
    window.__testDownloadsWrites.filter(item => item.name === 'doors98-key-ring-test.txt').length);
  await page.locator(`[data-key-id="${keyEntry.id}"] [data-doors98-key-action="download"]`).click();
  await page.waitForFunction(previousCount =>
    window.__testDownloadsWrites.filter(item => item.name === 'doors98-key-ring-test.txt').length > previousCount,
    downloadsBeforeCleanupRead);
  const cleanupDownload = await page.evaluate(() =>
    window.__testDownloadsWrites.find((item, index, entries) =>
      item.name === 'doors98-key-ring-test.txt' && index === entries.length - 1));
  assert.equal(cleanupDownload?.content, 'CURIOID 2.1 key ring integrity test');
  assert.equal(cleanupDownload?.type, 'text/plain',
    'Key Ring MIME metadata must be restored by its verified read path after cleanup.');

  // The legacy C: importer opens only after explicit inspection. Its fixture
  // rejects every non-readonly transaction and contains a system default that
  // must not be copied.
  await page.evaluate(() => { window.__legacyMigrationEnabled = true; });
  await page.locator('[data-legacy-inspect]').click();
  await page.waitForFunction(() => (document.querySelector('[data-legacy-status]')?.textContent || '').includes('READ-ONLY PREFLIGHT COMPLETE'));
  assert.equal(await page.locator('[data-legacy-list] .d98-legacy-row').count(), 4,
    'Only user-created legacy Keys should be offered for migration.');
  assert.match(await page.locator('[data-legacy-status]').textContent() || '',
    /5 SOURCE RECORDS \/ 4 ELIGIBLE USER KEYS \/ 1 EXCLUDED/,
    'The read-only preflight must identify both colliding typed primary keys.');
  assert.equal(await page.locator('[data-legacy-list]').textContent().then(text => text?.includes('system-default.txt')), false,
    'System defaults must not be copied from legacy C:.');
  await page.locator('[data-legacy-select-all]').check();
  const legacySelectionState = await page.evaluate(() => ({
    selectAllChecked: document.querySelector('[data-legacy-select-all]')?.checked ?? false,
    rowSelections: Array.from(document.querySelectorAll('[data-legacy-list] input[data-legacy-key]'))
      .map(input => input.checked),
    importDisabled: document.querySelector('[data-legacy-import]')?.disabled ?? null,
  }));
  assert.equal(legacySelectionState.selectAllChecked, true,
    'The legacy select-all control did not retain its checked state: ' + JSON.stringify(legacySelectionState));
  assert.deepEqual(legacySelectionState.rowSelections, [true, true, true, true],
    'Select-all did not select both eligible legacy Keys: ' + JSON.stringify(legacySelectionState));
  assert.equal(legacySelectionState.importDisabled, false,
    'The import button did not enable after selecting eligible legacy Keys: ' + JSON.stringify(legacySelectionState));

  const keyRingBeforeStaleLegacyImport = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  await page.evaluate(() => {
    const active = window.__legacyMigrationRecords.get('legacy-active-001');
    active.blob = new Blob(['X'.repeat(active.blob.size)], { type: active.blob.type });
  });
  await page.locator('[data-legacy-import]').click();
  await page.waitForFunction(() =>
    (document.querySelector('[data-legacy-status]')?.textContent || '').includes('changed since the read-only preflight'));
  const keyRingAfterStaleLegacyImport = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.deepEqual(keyRingAfterStaleLegacyImport, keyRingBeforeStaleLegacyImport,
    'A legacy source changed after preview must reject the entire batch without committing any Keys or assets.');

  await page.evaluate(() => {
    const active = window.__legacyMigrationRecords.get('legacy-active-001');
    active.blob = new Blob(['legacy active C drive bytes'], { type: 'text/plain' });
  });
  await page.locator('[data-legacy-inspect]').click();
  await page.waitForFunction(() =>
    (document.querySelector('[data-legacy-status]')?.textContent || '').includes('READ-ONLY PREFLIGHT COMPLETE'));
  await page.locator('[data-legacy-select-all]').check();
  const preMigrationRing = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  const preMigrationBackupWait = page.waitForEvent('download');
  await page.locator('[data-legacy-import]').click();
  const preMigrationBackup = await preMigrationBackupWait;
  assert.match(preMigrationBackup.suggestedFilename(), /^CURIOID-2\.1-KeyRing-.*\.json$/);
  const preMigrationBackupPath = await preMigrationBackup.path();
  assert.ok(preMigrationBackupPath, 'The pre-migration destination backup must be materialized before Key copying.');
  const preMigrationBackupJson = JSON.parse((await readFile(preMigrationBackupPath)).toString('utf8'));
  assert.equal(preMigrationBackupJson.format, 'curioid-2.0-backup');
  assert.equal(preMigrationBackupJson.records.length, 1);
  assert.deepEqual(preMigrationBackupJson.records[0].payload, preMigrationRing?.payload,
    'The portable backup must preserve the exact destination Key Ring snapshot taken before legacy import.');
  assert.equal(preMigrationBackupJson.assets.length,
    (preMigrationRing?.payload?.files?.length || 0) + (preMigrationRing?.payload?.returned?.length || 0),
    'Every destination Key must have a verified binary asset in the pre-migration backup.');
  await page.waitForFunction(() => (document.querySelector('[data-legacy-status]')?.textContent || '').includes('RECONCILED 4 SELECTED LEGACY KEY'));
  const migratedKeyRing = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.equal(migratedKeyRing?.payload?.files?.length, 4,
    'The active legacy Keys, both typed collision fixtures and the existing active Key should be stored in C:.');
  assert.equal(migratedKeyRing?.payload?.returned?.length, 1,
    'A legacy Key Return must remain returned after migration.');
  const migratedActive = migratedKeyRing?.payload?.files?.find(item => item.name === 'legacy-active.txt');
  const migratedReturned = migratedKeyRing?.payload?.returned?.find(item => item.name === 'legacy-returned.txt');
  assert.ok(migratedActive?.id && /^key-[a-f0-9]{32}$/.test(migratedActive.id));
  assert.equal(migratedActive?.roomId, 'workshop');
  assert.ok(migratedReturned?.id && /^key-[a-f0-9]{32}$/.test(migratedReturned.id));
  assert.equal(migratedReturned?.roomId, 'reception');
  assert.equal(migratedReturned?.asset?.sha256?.length, 64);
  const migratedNumericPrimaryKey = migratedKeyRing?.payload?.files?.find(item => item.name === 'legacy-number-42.txt');
  const migratedStringPrimaryKey = migratedKeyRing?.payload?.files?.find(item => item.name === 'legacy-string-42.txt');
  assert.ok(migratedNumericPrimaryKey?.id && migratedStringPrimaryKey?.id,
    'Numeric 42 and string "42" must each resolve to their own legacy source record.');
  assert.notEqual(migratedNumericPrimaryKey?.id, migratedStringPrimaryKey?.id,
    'Distinct typed IndexedDB primary keys must retain distinct stable Key IDs.');
  assert.equal(migratedNumericPrimaryKey?.roomId, 'workshop');
  assert.equal(migratedStringPrimaryKey?.roomId, 'image-studio');
  const legacySourceUnchanged = await page.evaluate(() => ({
    count: window.__legacyMigrationRecords.size,
    activeName: window.__legacyMigrationRecords.get('legacy-active-001')?.name,
    activeState: window.__legacyMigrationRecords.get('legacy-active-001')?._state,
    returnedName: window.__legacyMigrationRecords.get('legacy-returned-001')?.name,
    returnedState: window.__legacyMigrationRecords.get('legacy-returned-001')?._state,
    numericName: window.__legacyMigrationRecords.get(42)?.name,
    stringName: window.__legacyMigrationRecords.get('42')?.name,
  }));
  assert.deepEqual(legacySourceUnchanged, {
    count: 5, activeName: 'legacy-active.txt', activeState: 'active',
    returnedName: 'legacy-returned.txt', returnedState: 'returned',
    numericName: 'legacy-number-42.txt', stringName: 'legacy-string-42.txt',
  }, 'Legacy source records must remain unchanged after verified import.');
  await page.locator('[data-legacy-select-all]').check();
  await page.locator('[data-legacy-import]').click();
  await page.waitForFunction(() => (document.querySelector('[data-legacy-status]')?.textContent || '').includes('RECONCILED 4 SELECTED LEGACY KEY'));
  const duplicateSafeKeyRing = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.equal(duplicateSafeKeyRing?.payload?.files?.length, 4,
    'Re-running a migration must not duplicate active keys.');
  assert.equal(duplicateSafeKeyRing?.payload?.returned?.length, 1,
    'Re-running a migration must not duplicate returned keys.');
  // Export a complete portable backup after importing legacy C:. It must
  // contain active and returned Keys plus their actual binary assets.
  const keyBackupDownloadWait = page.waitForEvent('download');
  await page.locator('[data-key-backup-export]').click();
  const keyBackupDownload = await keyBackupDownloadWait;
  assert.match(keyBackupDownload.suggestedFilename(), /^CURIOID-2\.1-KeyRing-.*\.json$/);
  const keyBackupPath = await keyBackupDownload.path();
  assert.ok(keyBackupPath, 'The portable backup must be materialized for the restore test.');
  const keyBackupBytes = await readFile(keyBackupPath);
  const keyBackupJson = JSON.parse(keyBackupBytes.toString('utf8'));
  assert.equal(keyBackupJson.format, 'curioid-2.0-backup');
  assert.equal(keyBackupJson.records.length, 1);
  assert.equal(keyBackupJson.records[0].payload.files.length, 4);
  assert.equal(keyBackupJson.records[0].payload.returned.length, 1);
  assert.equal(keyBackupJson.assets.length, 5, 'Every active and returned Key must include its binary bytes.');

  const restoreContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  await restoreContext.addInitScript(() => {
    window.__testDownloadsWrites = [];
    Object.defineProperty(window, 'curioidDownloads', { configurable: true, value: {
      version: 'test-bridge',
      supported: () => true,
      async status() { return { supported: true, connected: true, permission: 'granted', name: 'Downloads', label: 'Downloads connected' }; },
      async writeFile(blob, name, options = {}) {
        if (options.userGesture !== true) throw new Error('restore export requires an explicit action');
        const entry = { name, size: blob.size, content: blob.size <= 1024 * 1024 ? await blob.text() : null };
        window.__testDownloadsWrites.push(entry);
        return entry;
      },
      async list() { return { path: [], items: [], capped: false, directoryName: 'Downloads' }; },
    }});
  });
  const restorePage = await restoreContext.newPage();
  const restorePageErrors = [];
  restorePage.on('pageerror', error => restorePageErrors.push(error.message));
  restorePage.on('dialog', dialog => dialog.accept());
  const restoreResponse = await restorePage.goto(baseUrl + 'apps/doors98/', { waitUntil: 'domcontentloaded' });
  assert.equal(restoreResponse?.status(), 200);
  const restoreReady = await restorePage.waitForFunction(
    () => (document.querySelector('[data-doors98-status]')?.textContent || '').includes('DESKTOP READY'),
    null,
    { timeout: 10000 },
  ).then(() => true).catch(() => false);
  if (!restoreReady) {
    const bootState = await restorePage.evaluate(() => ({
      title: document.title,
      status: document.querySelector('[data-doors98-status]')?.textContent || null,
      statusTone: document.querySelector('[data-doors98-status]')?.dataset.tone || null,
      desktopRootPresent: Boolean(document.querySelector('[data-doors98-root]')),
      bodyText: (document.body?.innerText || '').slice(0, 1200),
    }));
    throw new Error('Fresh-profile Doors98 did not finish booting: ' +
      JSON.stringify({ bootState, pageErrors: restorePageErrors }));
  }
  await restorePage.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await restorePage.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  await restorePage.locator('[data-key-backup-file]').setInputFiles({
    name: 'curioid-2.1-keyring-backup.json', mimeType: 'application/json', buffer: keyBackupBytes,
  });
  await restorePage.waitForFunction(() => (document.querySelector('[data-key-backup-status]')?.textContent || '').includes('RESTORE COMPLETE'));
  const restoredPortableKeyRing = await readRecord(restorePage, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.equal(restoredPortableKeyRing?.payload?.files?.length, 4);
  assert.equal(restoredPortableKeyRing?.payload?.returned?.length, 1);
  assert.equal(restoredPortableKeyRing?.payload?.files?.some(item => item.name === 'legacy-active.txt'), true);
  assert.equal(restoredPortableKeyRing?.payload?.returned?.some(item => item.name === 'legacy-returned.txt'), true);
  const backupRestoredKey = restoredPortableKeyRing?.payload?.files?.find(item => item.name === 'legacy-active.txt');
  assert.ok(backupRestoredKey?.id);
  await restorePage.locator(`[data-key-id="${backupRestoredKey.id}"] [data-doors98-key-action="download"]`).click();
  await restorePage.waitForFunction(() => window.__testDownloadsWrites?.some(item => item.name === 'legacy-active.txt'));
  const restoredKeyDownload = await restorePage.evaluate(() => window.__testDownloadsWrites.find(item => item.name === 'legacy-active.txt'));
  assert.equal(restoredKeyDownload?.content, 'legacy active C drive bytes',
    'Portable restore must preserve the exact binary payload when exporting a restored Key.');
  // Reimporting the same archive is idempotent and must not duplicate records.
  await restorePage.locator('[data-key-backup-file]').setInputFiles({
    name: 'curioid-2.1-keyring-backup-again.json', mimeType: 'application/json', buffer: keyBackupBytes,
  });
  await restorePage.waitForFunction(() => (document.querySelector('[data-key-backup-status]')?.textContent || '').includes('ALL BACKUP KEYS ARE ALREADY PRESENT'));
  const backupDuplicateFreeKeyRing = await readRecord(restorePage, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.equal(backupDuplicateFreeKeyRing?.payload?.files?.length, 4);
  assert.equal(backupDuplicateFreeKeyRing?.payload?.returned?.length, 1);

  // A changed binary payload must fail checksum validation before restore writes.
  const malformedBackup = structuredClone(keyBackupJson);
  const malformedAsset = malformedBackup.assets[0];
  assert.ok(malformedAsset?.dataBase64, 'The fixture must include binary attachment bytes.');
  malformedAsset.dataBase64 = (malformedAsset.dataBase64[0] === 'A' ? 'B' : 'A') + malformedAsset.dataBase64.slice(1);
  await restorePage.locator('[data-key-backup-file]').setInputFiles({
    name: 'curioid-2.1-keyring-corrupt-binary.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(malformedBackup)),
  });
  await restorePage.waitForFunction(() => (document.querySelector('[data-key-backup-status]')?.textContent || '').includes('BACKUP RESTORE STOPPED'));
  assert.match(await restorePage.locator('[data-key-backup-status]').textContent() || '', /SHA-256 verification/i);
  const afterMalformedBackup = await readRecord(restorePage, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.deepEqual(afterMalformedBackup, backupDuplicateFreeKeyRing,
    'A corrupted binary attachment must not change Key Ring metadata.');

  assert.deepEqual(restorePageErrors, [], 'Portable Key Ring restore raised uncaught browser errors.');
  await restoreContext.close();

  // Simulate another tab writing a newer Key Ring revision after this page
  // loaded its empty snapshot. The optimistic commit must reject the stale
  // restore, leaving the competing record untouched.
  const conflictContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  const conflictPage = await conflictContext.newPage();
  const conflictPageErrors = [];
  conflictPage.on('pageerror', error => conflictPageErrors.push(error.message));
  conflictPage.on('dialog', dialog => dialog.accept());
  const conflictResponse = await conflictPage.goto(baseUrl + 'apps/doors98/', { waitUntil: 'domcontentloaded' });
  assert.equal(conflictResponse?.status(), 200);
  await conflictPage.waitForFunction(() => (document.querySelector('[data-doors98-status]')?.textContent || '').includes('DESKTOP READY'));
  assert.equal(await readRecord(conflictPage, 'dead-interface', 'dead-interface/desktop', 'key-ring'), null,
    'The conflict test must begin with the empty Key Ring snapshot loaded by the app.');

  await conflictPage.evaluate(async record => {
    const request = indexedDB.open('curioid-v2-storage-v1');
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('records', 'readwrite');
    transaction.objectStore('records').put(record);
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('Conflict fixture write aborted.'));
    });
    db.close();
  }, backupDuplicateFreeKeyRing);

  await conflictPage.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await conflictPage.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  await conflictPage.locator('[data-key-backup-file]').setInputFiles({
    name: 'curioid-2.1-keyring-conflicting-revision.json',
    mimeType: 'application/json',
    buffer: keyBackupBytes,
  });
  await conflictPage.waitForFunction(() => (document.querySelector('[data-key-backup-status]')?.textContent || '').includes('BACKUP RESTORE STOPPED'));
  assert.match(await conflictPage.locator('[data-key-backup-status]').textContent() || '', /metadata commit was confirmed|changed in another tab/i);
  const afterConflictRestore = await readRecord(conflictPage, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  assert.deepEqual(afterConflictRestore, backupDuplicateFreeKeyRing,
    'A restore based on a stale revision must preserve the newer competing Key Ring record.');
  assert.deepEqual(conflictPageErrors, [], 'Interrupted portable Key Ring restore raised uncaught browser errors.');
  await conflictContext.close();

  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();

  // Native Downloads Room browse, preview, text copy/edit and the reverse
  // Key Ring-to-PC path use a deterministic permission-granted test bridge.
  const downloadsWritesBeforeRoom = await page.evaluate(() => window.__testDownloadsWrites.length);
  await page.locator('.d98-shortcut[data-doors98-action="downloads"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-downloads-panel]')?.hidden === false);
  assert.equal(await page.locator('[data-downloads-item="downloads-room-source.txt"]').count(), 1);
  assert.equal(await page.evaluate(() => window.__testDownloadsListCalls.length), 1,
    'The Downloads directory must be listed only after the user opens Downloads Room.');
  await page.locator('[data-downloads-item="Samples"]').click();
  await page.waitForFunction(() => document.querySelector('[data-downloads-path]')?.textContent?.includes('Samples'));
  assert.equal(await page.locator('[data-downloads-item="nested-note.txt"]').count(), 1);
  await page.locator('[data-downloads-up]').click();
  await page.waitForFunction(() => document.querySelector('[data-downloads-path]')?.textContent === 'Downloads');
  await page.locator('[data-downloads-item="downloads-room-source.txt"]').click();
  await page.waitForFunction(() => document.querySelector('[data-downloads-preview] textarea')?.value.includes('Downloads Room source content'));
  await page.locator('[data-downloads-preview] [data-downloads-action="save-edited"]').click();
  await page.waitForFunction(() => window.__testDownloadsWrites?.some(item => item.name === 'downloads-room-source.edited.txt'));
  await page.locator('[data-downloads-preview] [data-downloads-action="import-selected"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-key-active-list]')?.textContent?.includes('downloads-room-source.txt'));
  const downloadsKeyRing = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  const copiedDownloadsKey = downloadsKeyRing?.payload?.files?.find(item => item.name === 'downloads-room-source.txt');
  assert.ok(copiedDownloadsKey?.id, 'A selected PC Downloads file must be copied into the 2.1 Key Ring.');
  await page.locator('[data-doors98-downloads-panel] [data-doors98-action="room-home"]').click();
  await page.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  await page.locator(`[data-key-id="${copiedDownloadsKey.id}"] [data-doors98-key-action="send-downloads"]`).click();
  await page.waitForFunction(() => window.__testDownloadsWrites?.some(item => item.name === 'downloads-room-source.txt'));
  const downloadsRoomWrites = await page.evaluate(
    startIndex => window.__testDownloadsWrites.slice(startIndex),
    downloadsWritesBeforeRoom,
  );
  const downloadsRoomWriteCount = await page.evaluate(
    startIndex => window.__testDownloadsWrites.length - startIndex,
    downloadsWritesBeforeRoom,
  );
  assert.equal(downloadsRoomWriteCount, 2,
    'Downloads Room should add exactly one edited copy and one explicit Key Ring export.');
  assert.equal(downloadsRoomWrites.some(item => item.name === 'downloads-room-source.edited.txt'), true,
    'Downloads Room must preserve the edit as a separate PC file.');
  assert.equal(downloadsRoomWrites.some(item => item.name === 'downloads-room-source.txt'), true,
    'Key Ring must export the original selected file as an explicit copy.');
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-doors98-status]')?.textContent?.includes('DESKTOP READY'));
  await page.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-key-active-list]')?.textContent?.includes('doors98-key-ring-test.txt'));
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-start-menu] [data-doors98-action="sandbox"]').click();
  await page.waitForFunction(() => document.querySelector('[data-sandbox-root]')?.dataset.curioidAppActive === 'true');

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('#homepage-settings').locator('summary').click();
  await page.locator('#homepage-mode-advanced').click();
  await page.locator('#catalogue-search').fill('Sandbox');
  const hostedHref = await page.locator('[data-experience-card]').filter({ hasText: 'Sandbox' }).locator('.catalogue-card-main').getAttribute('href');
  assert.equal(hostedHref, '/curioid/apps/doors98/?workspace=sandbox-os',
    'The Sandbox catalogue entry must launch inside the Doors98 host rather than a second OS route.');

  // Image Viewer and Media Player are native launch paths over the verified Key Ring preview engine.
  await page.goto(baseUrl + 'apps/doors98/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('[data-doors98-status]')?.textContent?.includes('DESKTOP READY'));
  await page.locator('.d98-shortcut[data-doors98-action="keyring"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-keyring-panel]')?.hidden === false);
  const wavBytes = Buffer.alloc(44 + 800);
  wavBytes.write('RIFF', 0); wavBytes.writeUInt32LE(wavBytes.length - 8, 4);
  wavBytes.write('WAVEfmt ', 8); wavBytes.writeUInt32LE(16, 16);
  wavBytes.writeUInt16LE(1, 20); wavBytes.writeUInt16LE(1, 22);
  wavBytes.writeUInt32LE(8000, 24); wavBytes.writeUInt32LE(16000, 28);
  wavBytes.writeUInt16LE(2, 32); wavBytes.writeUInt16LE(16, 34);
  wavBytes.write('data', 36); wavBytes.writeUInt32LE(800, 40);
  await page.locator('[data-doors98-key-import]').setInputFiles([
    { name: 'doors98-viewer-test.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r9sAAAAASUVORK5CYII=', 'base64') },
    { name: 'doors98-player-test.wav', mimeType: 'audio/wav', buffer: wavBytes },
  ]);
  await page.waitForFunction(() => {
    const text = document.querySelector('[data-doors98-key-active-list]')?.textContent || '';
    return text.includes('doors98-viewer-test.png') && text.includes('doors98-player-test.wav');
  });
  await page.locator('[data-doors98-keyring-panel] [data-doors98-action="room-home"]').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('IMAGE VIEWER');
  await page.locator('[data-doors98-program][data-program-id="image-viewer"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="universal-file-desk"]')?.hidden === false);
  assert.equal(await page.locator('[data-native-program-title]').textContent(), 'IMAGE VIEWER');
  assert.equal(await page.locator('[data-native-ufd-filter]').inputValue(), 'image');
  assert.equal(await page.locator('[data-native-ufd-select]').count(), 1);
  assert.match(await page.locator('[data-native-ufd-list]').textContent() || '', /doors98-viewer-test\.png/);
  await page.locator('[data-native-ufd-select]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-ufd-status]')?.textContent || '').includes('INSPECTION COMPLETE'));
  const viewerImage = page.locator('[data-native-ufd-preview] img');
  assert.equal(await viewerImage.count(), 1);
  assert.equal(await viewerImage.getAttribute('alt'), 'Preview of doors98-viewer-test.png');
  assert.match(await viewerImage.getAttribute('src') || '', /^blob:/);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('MEDIA PLAYER');
  await page.locator('[data-doors98-program][data-program-id="audio-player"] [data-doors98-action="program"]').click();
  assert.equal(await page.locator('[data-native-program-title]').textContent(), 'MEDIA PLAYER');
  assert.equal(await page.locator('[data-native-ufd-filter]').inputValue(), 'audio');
  assert.equal(await page.locator('[data-native-ufd-select]').count(), 1);
  assert.match(await page.locator('[data-native-ufd-list]').textContent() || '', /doors98-player-test\.wav/);
  await page.locator('[data-native-ufd-select]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-ufd-status]')?.textContent || '').includes('INSPECTION COMPLETE'));
  const playerAudio = page.locator('[data-native-ufd-preview] audio');
  assert.equal(await playerAudio.count(), 1);
  assert.equal(await playerAudio.getAttribute('preload'), 'none');
  assert.equal(await playerAudio.evaluate(el => el.controls), true);
  assert.equal(await playerAudio.evaluate(el => el.paused), true,
    'Media Player must never start audio without an explicit user play action.');
  assert.match(await playerAudio.getAttribute('src') || '', /^blob:/);

  // Text Workshop reads hash-verified text Keys and saves a distinct new Key without replacing the source.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('TEXT WORKSHOP');
  await page.locator('[data-doors98-program][data-program-id="document-editor"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="document-editor"]')?.hidden === false);
  const textSourceOption = page.locator('[data-native-document-source] option').filter({ hasText: 'doors98-key-ring-test.txt' });
  assert.equal(await textSourceOption.count(), 1);
  const originalTextKeyId = await textSourceOption.getAttribute('value');
  assert.ok(originalTextKeyId);
  await page.locator('[data-native-document-source]').selectOption(originalTextKeyId);
  await page.locator('[data-native-document-action="open"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-document-text]')?.value === 'CURIOID 2.1 key ring integrity test');
  assert.equal(await page.locator('[data-native-document-name]').inputValue(), 'doors98-key-ring-test.txt');
  await page.locator('[data-native-document-name]').fill('text-workshop-copy.txt');
  await page.locator('[data-native-document-text]').fill('Text Workshop saved this separate copy.\nThe imported source remains intact.');
  await page.locator('[data-native-document-action="save-copy"]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-document-status]')?.textContent || '').includes('SAVED AS NEW KEY'));
  const textWorkshopRing = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'key-ring');
  const originalTextKey = textWorkshopRing?.payload?.files?.find(item => item.id === originalTextKeyId);
  const savedTextKey = textWorkshopRing?.payload?.files?.find(item => item.name === 'text-workshop-copy.txt');
  assert.ok(originalTextKey, 'Text Workshop must preserve the original source Key.');
  assert.ok(savedTextKey && savedTextKey.id !== originalTextKeyId, 'Saving must create a distinct Key ID.');
  const savedTextContent = await page.evaluate(async hash => {
    const namespaceDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dead-interface/desktop'));
    const folder = Array.from(new Uint8Array(namespaceDigest), value => value.toString(16).padStart(2, '0')).join('');
    const root = await navigator.storage.getDirectory();
    const namespace = await (await (await root.getDirectoryHandle('curioid-v2-assets')).getDirectoryHandle('dead-interface')).getDirectoryHandle(folder);
    const file = await (await namespace.getFileHandle(hash + '.blob')).getFile();
    return await file.text();
  }, savedTextKey?.asset?.sha256);
  assert.equal(savedTextContent, 'Text Workshop saved this separate copy.\nThe imported source remains intact.');
  await page.locator('[data-native-document-source]').selectOption(originalTextKeyId);
  await page.locator('[data-native-document-action="open"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-document-text]')?.value === 'CURIOID 2.1 key ring integrity test',
    null, { timeout: 5000 });

  // Inbox preserves the exact six legacy messages as a read-only offline archive.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('INBOX');
  await page.locator('[data-doors98-program][data-program-id="mail"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="mail"]')?.hidden === false);
  assert.match(await page.locator('[data-native-mail-count]').textContent() || '', /6 MESSAGES/);
  assert.match(await page.locator('[data-native-mail-status]').textContent() || '', /NO MAIL ACCOUNT CONNECTED/);
  assert.equal(await page.locator('[data-native-mail-message]').count(), 6);
  await page.locator('[data-native-mail-message="2"]').click();
  assert.equal(await page.locator('[data-native-mail-sender]').textContent(), 'unknown');
  assert.equal(await page.locator('[data-native-mail-subject]').textContent(), 'You left something open');
  assert.equal(await page.locator('[data-native-mail-body]').textContent(), 'You left the window open. I am not referring to the computer.');
  assert.equal(await page.locator('[data-native-mail-message][aria-pressed="true"]').count(), 1);

  // Task Board imports the old browser record only after explicit action and keeps its source bytes.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('TASK BOARD');
  await page.locator('[data-doors98-program][data-program-id="task-board"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="task-board"]')?.hidden === false);
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-task-status]')?.textContent || '').includes('Import a JSON export'));
  assert.equal(await page.locator('[data-native-task-count]').textContent(), '0 OPEN / 0 TOTAL');
  assert.equal(await page.locator('[data-native-task-action="import-legacy"]').isEnabled(), true,
    await page.locator('[data-native-task-status]').textContent());
  const legacyTaskBytes = JSON.stringify([
    { id: 'tlegacy01', text: 'Review the old workspace', due: '2026-12-20', done: false, created: '2026-12-10T09:00:00.000Z' },
    { id: 'tlegacy02', text: 'Archive the completed notes', due: '', done: true, created: '2026-12-11T09:00:00.000Z' },
  ]);
  await page.locator('[data-native-task-import-file]').setInputFiles({
    name: 'doors98-legacy-tasks.json', mimeType: 'application/json', buffer: Buffer.from(legacyTaskBytes),
  });
  await page.waitForFunction(() => document.querySelector('[data-native-task-count]')?.textContent === '1 OPEN / 2 TOTAL');
  assert.equal(await page.locator('[data-native-task-list] .d98-task-card').count(), 2);
  assert.equal(await page.locator('[data-native-task-import-file]').inputValue(), '',
    'The temporary import file input must be cleared after processing.');
  await page.locator('[data-native-task-done="tlegacy01"]').check();
  await page.waitForFunction(() => document.querySelector('[data-native-task-count]')?.textContent === '0 OPEN / 2 TOTAL');
  await page.locator('[data-native-task-text]').fill('Ship the 2.1 task board');
  await page.locator('[data-native-task-due]').fill('2026-12-19');
  await page.locator('[data-native-task-add]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-task-count]')?.textContent === '1 OPEN / 3 TOTAL');
  const nativeTaskRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'native-task-board');
  assert.equal(nativeTaskRecord?.payload?.format, 'curioid-doors98-task-board');
  assert.equal(nativeTaskRecord?.payload?.tasks?.length, 3);
  assert.equal(nativeTaskRecord?.payload?.tasks?.find(item => item.text === 'Ship the 2.1 task board')?.due, '2026-12-19');
  await page.locator('[data-native-task-filter]').selectOption('done');
  assert.equal(await page.locator('[data-native-task-list] .d98-task-card').count(), 2);
  await page.locator('[data-native-task-filter]').selectOption('all');
  const exportPromise = page.waitForEvent('download');
  await page.locator('[data-native-task-action="export"]').click();
  const taskExport = await exportPromise;
  assert.equal(taskExport.suggestedFilename(), 'doors98-task-board.json');
  const taskExportPath = await taskExport.path();
  assert.ok(taskExportPath, 'The native Task Board export must be available for round-trip verification.');
  const taskExportBytes = await readFile(taskExportPath);
  const exportedTaskBoard = JSON.parse(taskExportBytes.toString('utf8'));
  assert.equal(exportedTaskBoard.format, 'curioid-doors98-task-board');
  assert.equal(exportedTaskBoard.version, 1);
  assert.equal(exportedTaskBoard.tasks.length, 3);
  await page.locator('[data-native-task-search]').fill('Ship the 2.1');
  assert.equal(await page.locator('[data-native-task-list] .d98-task-card').count(), 1);
  await page.locator('[data-native-task-action="clear-completed"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-task-count]')?.textContent === '1 OPEN / 1 TOTAL');
  await page.locator('[data-native-task-import-file]').setInputFiles({
    name: 'doors98-native-roundtrip.json',
    mimeType: 'application/json',
    buffer: taskExportBytes,
  });
  await page.waitForFunction(() => document.querySelector('[data-native-task-count]')?.textContent === '1 OPEN / 3 TOTAL');
  await page.locator('[data-native-task-search]').fill('');
  assert.equal(await page.locator('[data-native-task-list] .d98-task-card').count(), 3,
    'The native JSON export must be importable without duplicating the already-present task ID.');
  // Snake restores the original 16 by 16 arcade board and supports keyboard and touch-pad controls.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('SNAKE');
  await page.locator('[data-doors98-program][data-program-id="snake"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="snake"]')?.hidden === false);
  await page.waitForFunction(() => (document.querySelector('[data-snake-status]')?.textContent || '').includes('RUNNING'));
  assert.equal(await page.locator('[data-snake-cell]').count(), 256);
  assert.equal(await page.locator('[data-snake-cell].is-snake-head').getAttribute('data-snake-cell'), '135');
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => document.querySelector('[data-snake-cell].is-snake-head')?.getAttribute('data-snake-cell') === '119');
  await page.locator('[data-snake-action="pause"]').click();
  assert.match(await page.locator('[data-snake-status]').textContent() || '', /PAUSED/);
  const pausedSnakeHead = await page.locator('[data-snake-cell].is-snake-head').getAttribute('data-snake-cell');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-snake-cell].is-snake-head').getAttribute('data-snake-cell'), pausedSnakeHead,
    'The Snake timer must stop while manually paused.');
  await page.locator('[data-snake-action="pause"]').click();
  await page.waitForFunction((previous) => {
    const head = document.querySelector('[data-snake-cell].is-snake-head')?.getAttribute('data-snake-cell');
    return head !== null && head !== undefined && head !== previous;
  }, pausedSnakeHead, { timeout: 5000 });
  await page.locator('[data-snake-action="start"]').click();
  assert.equal(await page.locator('[data-snake-cell].is-snake-head').getAttribute('data-snake-cell'), '135',
    'Restart must restore the original starting position.');
  await page.locator('[data-native-program-view="snake"] [data-snake-dir="up"]').click();
  await page.waitForFunction(() => document.querySelector('[data-snake-cell].is-snake-head')?.getAttribute('data-snake-cell') === '119',
    { timeout: 5000 });
  // Number Merge has a native 4 by 4 board and explicit mobile direction controls.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('NUMBER MERGE');
  await page.locator('[data-doors98-program][data-program-id="tile-2048"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="tile-2048"]')?.hidden === false);
  assert.equal(await page.locator('[data-merge-cell]').count(), 16);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-merge-cell]')].filter(cell => Number(cell.getAttribute('data-value')) > 0).length === 2);
  assert.equal(await page.locator('[data-merge-score]').textContent(), '0');
  await page.locator('[data-merge-dir="left"]').click();
  await page.locator('[data-merge-dir="up"]').click();
  await page.locator('[data-merge-dir="right"]').click();
  await page.locator('[data-merge-dir="down"]').click();
  assert.equal(await page.locator('[data-merge-cell]').count(), 16);
  await page.locator('[data-merge-new]').click();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-merge-cell]')].filter(cell => Number(cell.getAttribute('data-value')) > 0).length === 2);
  assert.equal(await page.locator('[data-merge-score]').textContent(), '0', 'New game resets the score but retains the saved best.');
  // Memory Match checks both matching and mismatch recovery plus its mobile-friendly 4 by 4 controls.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('MEMORY MATCH');
  await page.locator('[data-doors98-program][data-program-id="memory-match"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="memory-match"]')?.hidden === false);
  assert.equal(await page.locator('[data-native-program-view="memory-match"] [data-memory-card]').count(), 16);
  const memoryFaces = await page.locator('[data-native-program-view="memory-match"] [data-memory-card]').evaluateAll(cards => cards.map(card => card.getAttribute('data-memory-face')));
  const matchingFace = memoryFaces.find((face, index) => memoryFaces.indexOf(face) !== index);
  assert.ok(matchingFace);
  const matchingIndices = memoryFaces.map((face, index) => face === matchingFace ? index : -1).filter(index => index >= 0);
  await page.locator('[data-native-program-view="memory-match"] [data-memory-card="' + matchingIndices[0] + '"]').click();
  await page.locator('[data-native-program-view="memory-match"] [data-memory-card="' + matchingIndices[1] + '"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="memory-match"] [data-memory-pairs]')?.textContent === '1 / 8');
  assert.equal(await page.locator('[data-native-program-view="memory-match"] [data-memory-moves]').textContent(), '1');
  const unmatchedIndices = memoryFaces.map((face, index) => face !== matchingFace ? index : -1).filter(index => index >= 0);
  const firstMismatch = unmatchedIndices[0];
  const secondMismatch = unmatchedIndices.find(index => memoryFaces[index] !== memoryFaces[firstMismatch]);
  assert.ok(firstMismatch !== undefined && secondMismatch !== undefined);
  await page.locator('[data-native-program-view="memory-match"] [data-memory-card="' + firstMismatch + '"]').click();
  await page.locator('[data-native-program-view="memory-match"] [data-memory-card="' + secondMismatch + '"]').click();
  assert.match(await page.locator('[data-native-program-view="memory-match"] [data-memory-status]').textContent() || '', /NOT A PAIR/);
  await page.waitForTimeout(900);
  assert.equal(await page.locator('[data-native-program-view="memory-match"] [data-memory-card].is-revealed:not(.is-matched)').count(), 0);
  await page.locator('[data-native-program-view="memory-match"] [data-memory-new]').click();
  assert.equal(await page.locator('[data-native-program-view="memory-match"] [data-memory-moves]').textContent(), '0');
  assert.equal(await page.locator('[data-native-program-view="memory-match"] [data-memory-pairs]').textContent(), '0 / 8');
  // Lights Out preserves the original 5 by 5 cross-toggle puzzle and guarantees a solvable scramble.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('LIGHTS OUT');
  await page.locator('[data-doors98-program][data-program-id="lights-out"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="lights-out"]')?.hidden === false);
  assert.equal(await page.locator('[data-light-cell]').count(), 25);
  assert.equal(await page.locator('[data-lights-moves]').textContent(), '0');
  const lightsBefore = await page.locator('[data-light-cell]').evaluateAll(cells => cells.map(cell => cell.getAttribute('aria-pressed')));
  await page.locator('[data-light-cell="12"]').click();
  const lightsAfter = await page.locator('[data-light-cell]').evaluateAll(cells => cells.map(cell => cell.getAttribute('aria-pressed')));
  assert.equal(lightsAfter.filter((value, index) => value !== lightsBefore[index]).length, 5,
    'The centre switch must toggle itself and its four orthogonal neighbours.');
  assert.equal(await page.locator('[data-lights-moves]').textContent(), '1');
  await page.locator('[data-lights-new]').click();
  assert.equal(await page.locator('[data-lights-moves]').textContent(), '0');

  // Tic-Tac-Toe includes all winning lines, immediate win/block play and timer-safe pause/reopen.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('TIC-TAC-TOE');
  await page.locator('[data-doors98-program][data-program-id="tic-tac-toe"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="tic-tac-toe"]')?.hidden === false);
  assert.equal(await page.locator('[data-ttt-cell]').count(), 9);
  await page.locator('[data-ttt-cell="0"]').click();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-ttt-cell]')].some(cell => cell.textContent === 'O'));
  assert.equal(await page.locator('[data-ttt-cell]').count(), 9);
  await page.locator('[data-ttt-new]').click();
  assert.equal(await page.locator('[data-ttt-cell]').filter({ hasText: /^[XO]$/ }).count(), 0);
  assert.equal(await page.locator('[data-ttt-wins]').textContent(), '0');
  assert.equal(await page.locator('[data-ttt-losses]').textContent(), '0');
  // Eight-program arcade batch: launch, play and reset each native game in the hosted desktop.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('ROOM CODE');
  await page.locator('[data-doors98-program][data-program-id="room-code"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="room-code"]')?.hidden === false);
  await page.locator('[data-code-input]').fill('111');
  await page.locator('[data-code-form] button[type="submit"]').click();
  assert.match(await page.locator('[data-native-program-view="room-code"] [data-code-status]').textContent() || '', /THREE UNIQUE DIGITS/);
  await page.locator('[data-code-new]').click();
  assert.equal(await page.locator('[data-code-tries]').textContent(), '0 / 8');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('SIMON SEQUENCE');
  await page.locator('[data-doors98-program][data-program-id="simon-sequence"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="simon-sequence"]')?.hidden === false);
  await page.locator('[data-simon-start]').click();
  await page.waitForFunction(() => document.querySelector('[data-simon-round]')?.textContent === '1');
  assert.equal(await page.locator('[data-simon-pad]').count(), 4);
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();

  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('REACTION TEST');
  await page.locator('[data-doors98-program][data-program-id="reaction-test"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="reaction-test"]')?.hidden === false);
  await page.locator('[data-reaction-target]').click();
  await page.locator('[data-reaction-target]').click();
  assert.match(await page.locator('[data-reaction-status]').textContent() || '', /TOO EARLY/);
  await page.locator('[data-reaction-reset]').click();

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('WHACK-A-MOLE');
  await page.locator('[data-doors98-program][data-program-id="whack-a-mole"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="whack-a-mole"]')?.hidden === false);
  await page.locator('[data-whack-start]').click();
  assert.equal(await page.locator('[data-whack-hole]').count(), 9);
  await page.waitForFunction(() => document.querySelector('[data-whack-hole].mole-up') !== null, { timeout: 5000 });
  await page.locator('[data-whack-hole].mole-up').click();
  assert.equal(await page.locator('[data-whack-score]').textContent(), '1');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('CONNECT FOUR');
  await page.locator('[data-doors98-program][data-program-id="connect-four"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="connect-four"]')?.hidden === false);
  assert.equal(await page.locator('[data-connect-cell]').count(), 42);
  await page.locator('[data-connect-drop="3"]').click();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-connect-cell]')].some(cell => cell.getAttribute('data-connect-mark') === '2'));
  assert.equal(await page.locator('[data-connect-cell]').count(), 42);
  await page.locator('[data-connect-new]').click();
  assert.equal(await page.locator('[data-connect-cell][data-connect-mark="1"], [data-connect-cell][data-connect-mark="2"]').count(), 0);

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('WORD GUESS');
  await page.locator('[data-doors98-program][data-program-id="word-guess"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="word-guess"]')?.hidden === false);
  assert.equal(await page.locator('[data-word-row]').count(), 6);
  await page.locator('[data-word-input]').fill('zzzzz');
  await page.locator('[data-word-form] button[type="submit"]').click();
  assert.equal(await page.locator('[data-word-grid] .d98-word-row').first().locator('i').count(), 5);
  assert.equal(await page.locator('[data-word-grid] .d98-word-row').first().locator('i.absent, i.present, i.exact').count(), 5);

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('MATH RUSH');
  await page.locator('[data-doors98-program][data-program-id="math-rush"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="math-rush"]')?.hidden === false);
  await page.locator('[data-math-start]').click();
  assert.equal(await page.locator('[data-math-answers] button').count(), 4);
  await page.locator('[data-math-answers] button').first().click();
  assert.equal(await page.locator('[data-math-answers] button').count(), 4);
  await page.locator('[data-math-start]').click();
  assert.equal(await page.locator('[data-math-time]').textContent(), '45');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('WINDOW PAIRS');
  await page.locator('[data-doors98-program][data-program-id="window-pairs"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="window-pairs"]')?.hidden === false);
  assert.equal(await page.locator('[data-native-program-view="window-pairs"] [data-memory-card]').count(), 16);
  await page.locator('[data-native-program-view="window-pairs"] [data-memory-new]').click();
  assert.equal(await page.locator('[data-native-program-view="window-pairs"] [data-memory-pairs]').textContent(), '0 / 8');
  // Seven additional native arcade programs in one batch.
  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('ROOM SWEEP');
  await page.locator('[data-doors98-program][data-program-id="room-sweep"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="room-sweep"]')?.hidden === false);
  assert.equal(await page.locator('[data-sweep-cell]').count(), 64);
  await page.locator('[data-sweep-new]').click();

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('TWIN PADDLE');
  await page.locator('[data-doors98-program][data-program-id="pong"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="pong"]')?.hidden === false);
  await page.locator('[data-pong-start]').click();
  assert.match(await page.locator('[data-pong-status]').textContent() || '', /FIRST TO 5/);
  await page.locator('[data-pong-start]').click();
  assert.equal(await page.locator('[data-pong-player]').textContent(), '0');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('WALL SWEEP');
  await page.locator('[data-doors98-program][data-program-id="breakout"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="breakout"]')?.hidden === false);
  await page.locator('[data-breakout-start]').click();
  assert.equal(await page.locator('[data-breakout-lives]').textContent(), '3');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('MINEFIELD');
  await page.locator('[data-doors98-program][data-program-id="minefield"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="minefield"]')?.hidden === false);
  assert.equal(await page.locator('[data-mine-cell]').count(), 64);
  await page.locator('[data-mine-mode]').click();
  assert.equal(await page.locator('[data-mine-mode]').getAttribute('aria-pressed'), 'true');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('SLIDING PUZZLE');
  await page.locator('[data-doors98-program][data-program-id="sliding-puzzle"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="sliding-puzzle"]')?.hidden === false);
  assert.equal(await page.locator('[data-slide-tile]').count(), 16);
  const slideIndex = await page.locator('[data-slide-tile].empty').evaluate(empty => {
    const emptyIndex = Number(empty.getAttribute('data-slide-tile'));
    const row = Math.floor(emptyIndex / 4), column = emptyIndex % 4;
    const candidate = [...document.querySelectorAll('[data-slide-tile]')].find(tile => {
      const index = Number(tile.getAttribute('data-slide-tile'));
      return Math.abs(Math.floor(index / 4) - row) + Math.abs((index % 4) - column) === 1;
    });
    return candidate?.getAttribute('data-slide-tile') ?? '';
  });
  assert.notEqual(slideIndex, '');
  await page.locator('[data-slide-tile="' + slideIndex + '"]').click();
  assert.equal(await page.locator('[data-slide-moves]').textContent(), '1');

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('MAZE RUNNER');
  await page.locator('[data-doors98-program][data-program-id="maze-runner"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="maze-runner"]')?.hidden === false);
  assert.equal(await page.locator('[data-maze-board] .d98-maze-cell').count(), 187);
  assert.equal(await page.locator('[data-maze-dir]').count(), 4);

  await page.locator('[data-doors98-native-panel] [data-doors98-action="room-home"]:visible').click();
  await page.locator('[data-doors98-action="start"]').click();
  await page.locator('[data-doors98-program-search]').fill('PYRAMID SOLITAIRE');
  await page.locator('[data-doors98-program][data-program-id="pyramid-solitaire"] [data-doors98-action="program"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="pyramid-solitaire"]')?.hidden === false);
  assert.equal(await page.locator('[data-pyramid-card]').count(), 28);
  await page.locator('[data-pyramid-draw]').click();
  assert.equal(await page.locator('[data-pyramid-stock]').textContent(), '23');

  // Seven additional native games retain their original arcade controls and operate inside one Doors98 host.
  const enterDoorsGame = async (label, programId, nativeView) => {
    // A previous program can launch Downloads Room or Key Ring directly, not just another native panel.
    await page.locator('[data-doors98-action="room-home"]:visible').first().click();
    await page.locator('[data-doors98-action="start"]').click();
    await page.locator('[data-doors98-program-search]').fill(label);
    await page.locator('[data-doors98-program][data-program-id="' + programId + '"] [data-doors98-action="program"]').click();
    await page.waitForFunction(id => document.querySelector('[data-native-program-view="' + id + '"]')?.hidden === false, nativeView);
    return page.locator('[data-native-program-view="' + nativeView + '"]');
  };

  const chooseLegacyArcadeScore = async (view, {
    bestSelector, recordId, legacyKey, expected, decision = 'imported',
  }) => {
    const prompt = view.locator('[data-doors98-score-migration]');
    await prompt.waitFor({ state: 'visible' });
    assert.equal(await view.locator(bestSelector).textContent(), '0',
      'A legacy high score must not appear in the new save before the owner chooses.');
    assert.equal(await readRecord(page, 'dead-interface', 'dead-interface/desktop', recordId), null,
      'The new score record must remain empty before explicit consent.');
    assert.equal(await prompt.locator('[data-doors98-score-import]').isVisible(), true);
    assert.equal(await prompt.locator('[data-doors98-score-fresh]').isVisible(), true);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), String(expected));
    if (decision === 'imported') await prompt.locator('[data-doors98-score-import]').click();
    else await prompt.locator('[data-doors98-score-fresh]').click();
    await page.waitForFunction(choice => {
      const status = document.querySelector('[data-doors98-score-migration-status]')?.textContent || '';
      return choice === 'imported'
        ? status.includes('PREVIOUS BEST IMPORTED AND VERIFIED')
        : status.includes('STARTING FRESH');
    }, decision);
    const snapshot = await readRecord(page, 'dead-interface', 'dead-interface/desktop', recordId + '-legacy-snapshot-v1');
    const choice = await readRecord(page, 'dead-interface', 'dead-interface/desktop', recordId + '-legacy-choice-v1');
    assert.match(snapshot?.payload?.format || '', /-legacy-snapshot$/);
    assert.deepEqual(snapshot?.payload?.destinationBefore, null,
      'The snapshot must record that the target score was absent before the explicit import/choice.');
    assert.equal(snapshot?.payload?.sourceKey, legacyKey);
    assert.equal(snapshot?.payload?.sourceRaw, String(expected));
    assert.equal(snapshot?.payload?.sourceBest, expected);
    assert.equal(snapshot?.payload?.destinationRecordId, recordId);
    assert.equal(choice?.payload?.decision, decision);
    assert.equal(choice?.payload?.sourceKey, legacyKey);
    assert.equal(choice?.payload?.sourceRaw, String(expected));
    assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), String(expected),
      'The original legacy score must remain unchanged after the explicit choice.');
    const current = await readRecord(page, 'dead-interface', 'dead-interface/desktop', recordId);
    if (decision === 'imported') {
      assert.equal(current?.payload?.best, expected);
      assert.equal(current?.ownerAppId, 'dead-interface');
      assert.equal(current?.namespace, 'dead-interface/desktop');
      assert.equal(await view.locator(bestSelector).textContent(), String(expected));
    } else {
      assert.equal(current, null, 'Start Fresh must not create or overwrite a score record.');
      assert.equal(await view.locator(bestSelector).textContent(), '0');
    }
  };

  const tetris = await enterDoorsGame('BLOCK STACK', 'tetris', 'tetris');
  await chooseLegacyArcadeScore(tetris, {
    bestSelector: '[data-tetris-best]', recordId: 'native-tetris-best',
    legacyKey: 'curioid-doors98-tetris-best-v1', expected: 321,
  });
  assert.equal(await tetris.locator('[data-tetris-board] .d98-tetris-cell').count(), 180);
  await tetris.locator('[data-tetris-start]').click();
  assert.equal(await tetris.locator('[data-tetris-state]').textContent(), 'RUNNING');
  await tetris.locator('[data-tetris-move="left"]').click();
  await tetris.locator('[data-tetris-pause]').click();
  assert.equal(await tetris.locator('[data-tetris-state]').textContent(), 'PAUSED');
  await tetris.locator('[data-tetris-pause]').click();
  assert.equal(await tetris.locator('[data-tetris-state]').textContent(), 'RUNNING');

  const flappy = await enterDoorsGame('FLAPPY BELL', 'flappy-bell', 'flappy-bell');
  await chooseLegacyArcadeScore(flappy, {
    bestSelector: '[data-flappy-best]', recordId: 'native-flappy-bell-best',
    legacyKey: 'curioid-doors98-flappy-best-v1', expected: 42,
  });
  assert.equal(await flappy.locator('[data-flappy-canvas]').getAttribute('width'), '520');
  assert.equal(await flappy.locator('[data-flappy-score]').textContent(), '0');
  await flappy.locator('[data-flappy-start]').click();
  await flappy.locator('[data-flappy-canvas]').click({ position: { x: 110, y: 145 } });
  assert.equal(await flappy.locator('[data-flappy-score]').textContent(), '0');

  const matchThree = await enterDoorsGame('MATCH THREE', 'match-three', 'match-three');
  assert.equal(await matchThree.locator('[data-match-gem]').count(), 49);
  await matchThree.locator('[data-match-gem]').first().click();
  assert.equal(await matchThree.locator('[data-match-gem].selected').count(), 1);
  await matchThree.locator('[data-match-new]').click();
  assert.equal(await matchThree.locator('[data-match-gem]').count(), 49);

  const nightPatrol = await enterDoorsGame('NIGHT PATROL', 'space-invaders', 'space-invaders');
  assert.equal(await nightPatrol.locator('[data-invader-canvas]').getAttribute('height'), '320');
  await nightPatrol.locator('[data-invader-start]').click();
  await nightPatrol.locator('[data-invader-fire]').click();
  await nightPatrol.locator('[data-invader-left]').dispatchEvent('pointerdown');
  await nightPatrol.locator('[data-invader-left]').dispatchEvent('pointerup');

  const orbital = await enterDoorsGame('ORBITAL CLEANUP', 'asteroids-mini', 'asteroids-mini');
  await orbital.locator('[data-asteroid-start]').click();
  await orbital.locator('[data-asteroid-left]').dispatchEvent('pointerdown');
  await orbital.locator('[data-asteroid-thrust]').dispatchEvent('pointerdown');
  await orbital.locator('[data-asteroid-fire]').click();
  await orbital.locator('[data-asteroid-left]').dispatchEvent('pointerup');
  await orbital.locator('[data-asteroid-thrust]').dispatchEvent('pointerup');

  const doodle = await enterDoorsGame('DOODLE HOP', 'doodle-hop', 'doodle-hop');
  await chooseLegacyArcadeScore(doodle, {
    bestSelector: '[data-hop-best]', recordId: 'native-doodle-hop-best',
    legacyKey: 'curioid-doors98-hop-best-v1', expected: 87,
  });
  await doodle.locator('[data-hop-start]').click();
  await doodle.locator('[data-hop-left]').dispatchEvent('pointerdown');
  await doodle.locator('[data-hop-right]').dispatchEvent('pointerdown');
  await doodle.locator('[data-hop-left]').dispatchEvent('pointerup');
  await doodle.locator('[data-hop-right]').dispatchEvent('pointerup');

  const bubbles = await enterDoorsGame('BUBBLE POP', 'bubble-pop', 'bubble-pop');
  await chooseLegacyArcadeScore(bubbles, {
    bestSelector: '[data-bubble-best]', recordId: 'native-bubble-pop-best',
    legacyKey: 'curioid-doors98-bubble-best-v1', expected: 65, decision: 'fresh',
  });
  assert.equal(await bubbles.locator('[data-bubble-index]').count(), 81);
  await bubbles.locator('[data-bubble-index]').first().click();
  await bubbles.locator('[data-bubble-new]').click();
  assert.equal(await bubbles.locator('[data-bubble-index]').count(), 81);


  const matchThree = await enterDoorsGame('MATCH THREE', 'match-three', 'match-three');
  assert.equal(await matchThree.locator('[data-match-gem]').count(), 49);
  await matchThree.locator('[data-match-gem]').first().click();
  assert.equal(await matchThree.locator('[data-match-gem].selected').count(), 1);
  await matchThree.locator('[data-match-new]').click();
  assert.equal(await matchThree.locator('[data-match-gem]').count(), 49);

  const nightPatrol = await enterDoorsGame('NIGHT PATROL', 'space-invaders', 'space-invaders');
  assert.equal(await nightPatrol.locator('[data-invader-canvas]').getAttribute('height'), '320');
  await nightPatrol.locator('[data-invader-start]').click();
  await nightPatrol.locator('[data-invader-fire]').click();
  await nightPatrol.locator('[data-invader-left]').dispatchEvent('pointerdown');
  await nightPatrol.locator('[data-invader-left]').dispatchEvent('pointerup');

  const orbital = await enterDoorsGame('ORBITAL CLEANUP', 'asteroids-mini', 'asteroids-mini');
  await orbital.locator('[data-asteroid-start]').click();
  await orbital.locator('[data-asteroid-left]').dispatchEvent('pointerdown');
  await orbital.locator('[data-asteroid-thrust]').dispatchEvent('pointerdown');
  await orbital.locator('[data-asteroid-fire]').click();
  await orbital.locator('[data-asteroid-left]').dispatchEvent('pointerup');
  await orbital.locator('[data-asteroid-thrust]').dispatchEvent('pointerup');

  const doodle = await enterDoorsGame('DOODLE HOP', 'doodle-hop', 'doodle-hop');
  assert.equal(await doodle.locator('[data-hop-best]').textContent(), '87');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-doors98-hop-best-v1')), '87');
  await doodle.locator('[data-hop-start]').click();
  await doodle.locator('[data-hop-left]').dispatchEvent('pointerdown');
  await doodle.locator('[data-hop-right]').dispatchEvent('pointerdown');
  await doodle.locator('[data-hop-left]').dispatchEvent('pointerup');
  await doodle.locator('[data-hop-right]').dispatchEvent('pointerup');

  const bubbles = await enterDoorsGame('BUBBLE POP', 'bubble-pop', 'bubble-pop');
  assert.equal(await bubbles.locator('[data-bubble-best]').textContent(), '65');
  assert.equal(await page.evaluate(() => localStorage.getItem('curioid-doors98-bubble-best-v1')), '65');
  assert.equal(await bubbles.locator('[data-bubble-index]').count(), 81);
  await bubbles.locator('[data-bubble-index]').first().click();
  await bubbles.locator('[data-bubble-new]').click();
  assert.equal(await bubbles.locator('[data-bubble-index]').count(), 81);


  const base64Tool = await enterDoorsGame('BASE64 LAB', 'base64-lab', 'base64-lab');
  await base64Tool.locator('[data-b64-input]').fill('CURIOID');
  await base64Tool.locator('[data-b64-action="encode"]').click();
  assert.equal(await base64Tool.locator('[data-b64-output]').inputValue(), 'Q1VSSU9JRA==');
  await base64Tool.locator('[data-b64-input]').fill('4pyT');
  await base64Tool.locator('[data-b64-action="decode"]').click();
  assert.equal(await base64Tool.locator('[data-b64-output]').inputValue(), '✓');

  const urlTool = await enterDoorsGame('URL TOOLKIT', 'url-toolkit', 'url-toolkit');
  await urlTool.locator('[data-url-input]').fill('https://example.com/path?q=hello%20world');
  await urlTool.locator('[data-url-action="parse"]').click();
  assert.match(await urlTool.locator('[data-url-output]').textContent(), /HOSTNAME\s+example\.com/);
  await urlTool.locator('[data-url-input]').fill('a b');
  await urlTool.locator('[data-url-action="encode"]').click();
  assert.equal(await urlTool.locator('[data-url-output]').textContent(), 'a%20b');
  await urlTool.locator('[data-url-input]').fill('a%20b');
  await urlTool.locator('[data-url-action="decode"]').click();
  assert.equal(await urlTool.locator('[data-url-output]').textContent(), 'a b');

  const textAnalyzer = await enterDoorsGame('TEXT ANALYZER', 'text-analyzer', 'text-analyzer');
  await textAnalyzer.locator('[data-textan-input]').fill('Hello world.\nHello CURIOID!');
  assert.equal(await textAnalyzer.locator('[data-textan-metrics] > div').first().locator('strong').textContent(), '4');
  assert.match(await textAnalyzer.locator('[data-textan-words]').textContent(), /hello \(2\)/);

  const dateTool = await enterDoorsGame('DATE CALCULATOR', 'date-calculator', 'date-calculator');
  await dateTool.locator('[data-date-start]').fill('2024-02-28');
  await dateTool.locator('[data-date-end]').fill('2024-03-01');
  await dateTool.locator('[data-date-action="diff"]').click();
  assert.equal(await dateTool.locator('[data-date-result]').textContent(), '2 day(s) later');
  await dateTool.locator('[data-date-base]').fill('2024-02-28');
  await dateTool.locator('[data-date-offset]').fill('2');
  await dateTool.locator('[data-date-action="add"]').click();
  assert.equal(await dateTool.locator('[data-date-added]').textContent(), '2024-03-01');

  const entityTool = await enterDoorsGame('HTML ENTITY TOOL', 'html-entity-tool', 'html-entity-tool');
  await entityTool.locator('[data-entity-input]').fill('A & <B>');
  await entityTool.locator('[data-entity-action="encode"]').click();
  assert.equal(await entityTool.locator('[data-entity-output]').inputValue(), 'A &amp; &lt;B&gt;');
  await entityTool.locator('[data-entity-input]').fill('&copy; &#x1F680;');
  await entityTool.locator('[data-entity-action="decode"]').click();
  assert.equal(await entityTool.locator('[data-entity-output]').inputValue(), '© 🚀');

  const ascii = await enterDoorsGame('ASCII STUDIO', 'ascii-studio', 'ascii-studio');
  await ascii.locator('[data-ascii-source]').fill('curioid');
  await ascii.locator('[data-ascii-style]').selectOption('simple');
  await ascii.locator('[data-ascii-action="generate"]').click();
  assert.equal(await ascii.locator('[data-ascii-output]').textContent(), 'C U R I O I D');

  const password = await enterDoorsGame('PASSWORD GENERATOR', 'password-generator', 'password-generator');
  await password.locator('[data-pgen-size]').fill('24');
  await password.locator('[data-pgen-action="generate"]').click();
  const generated = await password.locator('[data-pgen-output]').textContent();
  assert.equal(generated.length, 24);
  assert.match(generated, /[A-Z]/);
  assert.match(generated, /[a-z]/);
  assert.match(generated, /[2-9]/);
  assert.ok([...generated].some(char => '!#$%&()*+,-./:;=?@[]^_{|}~'.includes(char)));

  const palette = await enterDoorsGame('COLOUR PALETTE', 'colour-palette', 'colour-palette');
  assert.equal(await palette.locator('[data-palette-swatches] [data-palette-colour]').count(), 5);
  await palette.locator('[data-palette-base]').evaluate(input => {
    input.value = '#2255aa';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await palette.locator('[data-palette-swatches] [data-palette-colour]').count(), 5);
  assert.equal(await palette.locator('[data-palette-swatches] [data-palette-colour]').first().getAttribute('data-palette-colour'), '#2255aa');

  const contrast = await enterDoorsGame('CONTRAST CHECKER', 'contrast-checker', 'contrast-checker');
  await contrast.locator('[data-contrast-fg]').evaluate(input => {
    input.value = '#000000';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await contrast.locator('[data-contrast-bg]').evaluate(input => {
    input.value = '#ffffff';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(await contrast.locator('[data-contrast-result]').textContent(), /21\.00:1/);
  assert.match(await contrast.locator('[data-contrast-status]').textContent(), /PASSES/);

  const csvCleaner = await enterDoorsGame('CSV CLEANER', 'csv-cleaner', 'csv-cleaner');
  await csvCleaner.locator('[data-csvclean-input]').fill('name,city\n"Alice, A",Athens\nBob,Paris\n"Alice, A",Athens\n,\n');
  await csvCleaner.locator('[data-csvclean-action="run"]').click();
  const cleanedCsv = await csvCleaner.locator('[data-csvclean-output]').inputValue();
  assert.equal(cleanedCsv.replace(/\r\n/g, '\n'), 'name,city\n"Alice, A",Athens\nBob,Paris');
  assert.match(await csvCleaner.locator('[data-csvclean-status]').textContent(), /1 EMPTY ROW\(S\) REMOVED.*1 DUPLICATE/);


  const tinyPng = createOnePixelPng();

  const imageMetadata = await enterDoorsGame('IMAGE METADATA', 'image-metadata', 'image-metadata');
  await imageMetadata.locator('[data-imgmeta-file]').setInputFiles({
    name: 'one-pixel.png', mimeType: 'image/png', buffer: tinyPng,
  });
  try {
    await page.waitForFunction(() => document.querySelector('[data-imgmeta-status]')?.textContent?.includes('INSPECTED LOCALLY') === true,
      null, { timeout: 10000 });
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      status: document.querySelector('[data-imgmeta-status]')?.textContent || '',
      report: document.querySelector('[data-imgmeta-result]')?.textContent || '',
      selectedFiles: document.querySelector('[data-imgmeta-file]')?.files?.length || 0,
    }));
    throw new Error('Image Metadata did not finish its local image inspection: ' + JSON.stringify(diagnostic)
      + '. ' + String(error instanceof Error ? error.message : error));
  }
  assert.match(await imageMetadata.locator('[data-imgmeta-result]').textContent(), /1 × 1 px/);
  assert.match(await imageMetadata.locator('[data-imgmeta-result]').textContent(), /ASPECT\s+1:1/);

  const splitter = await enterDoorsGame('FILE SPLITTER', 'file-splitter', 'file-splitter');
  await splitter.locator('[data-split-file]').setInputFiles({
    name: 'sample.bin', mimeType: 'application/octet-stream', buffer: Buffer.from('doors98-file-splitter-test'),
  });
  await splitter.locator('[data-split-run]').click();
  assert.equal(await splitter.locator('[data-split-parts] [data-split-action="download-part"]').count(), 1);
  assert.match(await splitter.locator('[data-split-status]').textContent(), /1 PART\(S\) READY/);
  await splitter.locator('[data-join-parts]').setInputFiles({
    name: 'sample.bin.part0001-of-0001', mimeType: 'application/octet-stream', buffer: Buffer.from('doors98-file-splitter-test'),
  });
  const joinedDownloadPromise = page.waitForEvent('download');
  await splitter.locator('[data-join-run]').click();
  const joinedDownload = await joinedDownloadPromise;
  assert.equal(joinedDownload.suggestedFilename(), 'joined-file.bin');
  assert.match(await splitter.locator('[data-join-status]').textContent(), /JOINED 1 PART/);

  const csvAnalyzer = await enterDoorsGame('CSV ANALYZER', 'csv-analyzer', 'csv-analyzer');
  await csvAnalyzer.locator('[data-csv-analysis-run]').click();
  assert.equal(await csvAnalyzer.locator('[data-csv-analysis-metrics] article').nth(0).locator('b').textContent(), '3');
  assert.equal(await csvAnalyzer.locator('[data-csv-analysis-metrics] article').nth(2).locator('b').textContent(), '1');
  assert.equal(await csvAnalyzer.locator('[data-csv-analysis-preview] tbody tr').count(), 3);

  const compressor = await enterDoorsGame('IMAGE COMPRESSOR', 'image-compressor', 'image-compressor');
  await compressor.locator('[data-imgcomp-file]').setInputFiles({
    name: 'one-pixel.png', mimeType: 'image/png', buffer: tinyPng,
  });
  assert.equal(await compressor.locator('[data-imgcomp-run]').isEnabled(), true);
  await compressor.locator('[data-imgcomp-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-imgcomp-download]')?.hasAttribute('disabled') === false);
  assert.match(await compressor.locator('[data-imgcomp-status]').textContent(), /1 × 1/);
  const compressedDownloadPromise = page.waitForEvent('download');
  await compressor.locator('[data-imgcomp-download]').click();
  const compressedDownload = await compressedDownloadPromise;
  assert.match(compressedDownload.suggestedFilename(), /one-pixel-compressed\.(webp|jpg|png)/);

  const fileConverter = await enterDoorsGame('FILE CONVERTER', 'file-converter', 'file-converter');
  await fileConverter.locator('[data-convert-mode]').selectOption('csv-json');
  await fileConverter.locator('[data-convert-source]').fill('name,value\nAda,12\nLin,18');
  await fileConverter.locator('[data-convert-run]').click();
  assert.deepEqual(JSON.parse(await fileConverter.locator('[data-convert-result]').inputValue()), [
    { name: 'Ada', value: '12' }, { name: 'Lin', value: '18' },
  ]);
  await fileConverter.locator('[data-convert-mode]').selectOption('json-csv');
  await fileConverter.locator('[data-convert-source]').fill('[{"name":"Ada"},{"name":"Lin"}]');
  await fileConverter.locator('[data-convert-run]').click();
  assert.match(await fileConverter.locator('[data-convert-result]').inputValue(), /Ada/);

  const scientific = await enterDoorsGame('SCIENTIFIC CALCULATOR', 'scientific-calculator', 'scientific-calculator');
  await scientific.locator('[data-sci-expression]').fill('sin(pi / 6) * 2 + sqrt(81)');
  await scientific.locator('[data-sci-action="run"]').click();
  assert.equal(await scientific.locator('[data-sci-result]').textContent(), 'RESULT / 10');
  await scientific.locator('[data-sci-expression]').fill('2 / 0');
  await scientific.locator('[data-sci-action="run"]').click();
  assert.match(await scientific.locator('[data-sci-result]').textContent(), /Division by zero/);

  const colourVision = await enterDoorsGame('COLOUR VISION LAB', 'colour-vision-lab', 'colour-vision-lab');
  assert.equal(await colourVision.locator('[data-cv-preview] .d98-cv-row').count(), 8);
  await colourVision.locator('[data-cv-mode]').selectOption('deutan');
  assert.match(await colourVision.locator('[data-cv-status]').textContent(), /DEUTAN APPROXIMATION/);

  const backup = await enterDoorsGame('BACKUP VERIFIER', 'backup-verifier', 'backup-verifier');
  await backup.locator('[data-bv-file]').setInputFiles({
    name: 'abc.txt', mimeType: 'text/plain', buffer: Buffer.from('abc'),
  });
  await backup.locator('[data-bv-expected]').fill('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  await backup.locator('[data-bv-hash]').click();
  await page.waitForFunction(() => document.querySelector('[data-bv-status]')?.textContent?.includes('FINGERPRINT MATCHES') === true);
  assert.match(await backup.locator('[data-bv-report]').textContent(), /SHA-256\s+ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad/);

  const clipboard = await enterDoorsGame('CLIPBOARD BRIDGE', 'clipboard-bridge', 'clipboard-bridge');
  await clipboard.locator('[data-clipbridge-text]').fill('Private note shared inside Doors98');
  await clipboard.locator('[data-clipbridge-write]').click();
  await page.waitForFunction(() => document.querySelector('[data-clipbridge-status]')?.textContent?.includes('SAVED AND VERIFIED') === true);
  const readStoredClipboard = async () => page.evaluate(() => new Promise(resolve => {
    const open = indexedDB.open('curioid-v2-storage-v1');
    open.onerror = () => resolve({ error: open.error?.message || 'IndexedDB open failed' });
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('records', 'readonly');
        const request = tx.objectStore('records').get(JSON.stringify(['dead-interface', 'dead-interface/desktop', 'internal-clipboard-text']));
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => resolve({ error: request.error?.message || 'Clipboard record read failed' });
        tx.oncomplete = () => db.close();
        tx.onerror = () => { const error = tx.error?.message || 'Clipboard transaction failed'; db.close(); resolve({ error }); };
      } catch (error) { db.close(); resolve({ error: String(error) }); }
    };
  }));
  const persistedClipboard = await readStoredClipboard();
  assert.equal(persistedClipboard?.payload?.text, 'Private note shared inside Doors98',
    'Clipboard was reported saved but the owner-scoped record did not contain the input: ' + JSON.stringify(persistedClipboard));
  await clipboard.locator('[data-clipbridge-text]').fill('');
  const persistedClipboardAfterClear = await readStoredClipboard();
  assert.equal(persistedClipboardAfterClear?.payload?.text, 'Private note shared inside Doors98',
    'Clearing the editor changed the saved clipboard record: ' + JSON.stringify(persistedClipboardAfterClear));
  await clipboard.locator('[data-clipbridge-read]').click();
  await page.waitForFunction(() => {
    const status = document.querySelector('[data-clipbridge-status]')?.textContent || '';
    return status !== 'CLIPBOARD SAVED AND VERIFIED / DOORS98 ONLY' &&
      status !== 'READING INTERNAL CLIPBOARD...';
  }, null, { timeout: 5000 });
  const clipboardReadStatus = await clipboard.locator('[data-clipbridge-status]').textContent();
  const clipboardReadValue = await clipboard.locator('[data-clipbridge-text]').inputValue();
  assert.equal(clipboardReadStatus, 'READ FROM THE DOORS98 INTERNAL CLIPBOARD',
    'Clipboard read did not complete successfully. Status: ' + clipboardReadStatus);
  assert.equal(clipboardReadValue, 'Private note shared inside Doors98',
    'Clipboard read returned the wrong value. Status: ' + clipboardReadStatus);

  const keyboardMap = await enterDoorsGame('KEYBOARD MAP', 'keyboard-map', 'keyboard-map');
  await keyboardMap.locator('[data-hotkey-search]').fill('Tab');
  assert.ok(await keyboardMap.locator('[data-hotkey-list] .d98-key-reference-row').count() >= 2);
  await keyboardMap.locator('[data-hotkey-current]').click();
  await page.keyboard.press('F4');
  assert.match(await keyboardMap.locator('[data-hotkey-current]').textContent(), /F4/);


  // Science Labs: 12 real native launch targets, with numerical and interaction coverage.
  const pendulum = await enterDoorsGame('PENDULUM LAB', 'pendulum-lab', 'pendulum-lab');
  assert.match(await pendulum.locator('[data-pendulum-period]').textContent(), /\d+\.\d{3} s/);
  // Freeze the live simulation before asserting the exact launch angle.
  await pendulum.locator('[data-pendulum-toggle]').click();
  assert.equal(await pendulum.locator('[data-pendulum-toggle]').textContent(), 'Resume motion');
  await pendulum.locator('[data-pendulum-start]').evaluate(input => { input.value = '40'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await pendulum.locator('[data-pendulum-angle-out]').textContent(), '40.0°');
  await pendulum.locator('[data-pendulum-toggle]').click();
  assert.equal(await pendulum.locator('[data-pendulum-toggle]').textContent(), 'Pause motion');
  await pendulum.locator('[data-pendulum-reset]').click();
  const orbit = await enterDoorsGame('ORBIT DESK', 'orbit-desk', 'orbit-desk');
  assert.equal(await orbit.locator('[data-orbit-state]').textContent(), 'BOUND ORBIT');
  await orbit.locator('[data-orbit-speed-factor]').evaluate(input => { input.value = '130'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.match(await orbit.locator('[data-orbit-state]').textContent(), /BOUND ORBIT|ESCAPE PATH/);
  await orbit.locator('[data-orbit-clear]').click();
  await orbit.locator('[data-orbit-reset]').click();

  const spectrum = await enterDoorsGame('SPECTRAL BENCH', 'spectral-lab', 'spectral-lab');
  await spectrum.locator('[data-spectrum-wavelength]').evaluate(input => { input.value = '500'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await spectrum.locator('[data-spectrum-wave]').textContent(), '500 nm');
  assert.match(await spectrum.locator('[data-spectrum-frequency]').textContent(), /599\.\d+ THz/);
  const spectrumDownloadPromise = page.waitForEvent('download');
  await spectrum.locator('[data-spectrum-export]').click();
  assert.equal((await spectrumDownloadPromise).suggestedFilename(), 'spectral-readings.csv');

  const molecule = await enterDoorsGame('MOLECULE REGISTRY', 'molecule-desk', 'molecule-desk');
  await molecule.locator('[data-molecule-preset="glucose"]').click();
  assert.equal(await molecule.locator('[data-molecule-formula]').textContent(), 'C₆H₁₂O₆');
  assert.equal(await molecule.locator('[data-molecule-mass]').textContent(), '180.156 g/mol');
  await molecule.locator('[data-molecule-add="Cl"]').click();
  assert.equal(await molecule.locator('[data-molecule-elements]').textContent(), '4');

  const cellular = await enterDoorsGame('CELLULAR DESK', 'cellular-desk', 'cellular-desk');
  assert.equal(await cellular.locator('[data-life-grid] [data-life-cell]').count(), 240);
  await cellular.locator('[data-life-cell="23"]').click();
  await cellular.locator('[data-life-cell="24"]').click();
  await cellular.locator('[data-life-cell="25"]').click();
  await cellular.locator('[data-life-step]').click();
  assert.equal(await cellular.locator('[data-life-generation]').textContent(), '1');
  await cellular.locator('[data-life-rule]').selectOption('highlife');
  await cellular.locator('[data-life-random]').click();

  const probability = await enterDoorsGame('PROBABILITY DESK', 'probability-desk', 'probability-desk');
  await probability.locator('[data-prob-trials]').evaluate(input => { input.value = '100'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  await probability.locator('[data-prob-mode]').selectOption('two-dice');
  await probability.locator('[data-prob-run]').click();
  assert.equal(await probability.locator('[data-prob-total]').textContent(), '100');
  assert.equal(await probability.locator('[data-prob-bars] .d98-prob-row').count(), 11);
  assert.equal(await probability.locator('[data-prob-expected]').textContent(), '16.67%');

  const signal = await enterDoorsGame('SIGNAL SCOPE', 'signal-scope', 'signal-scope');
  await signal.locator('[data-scope-wave]').selectOption('square');
  await signal.locator('[data-scope-frequency]').evaluate(input => { input.value = '440'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await signal.locator('[data-scope-frequency-out]').textContent(), '440 Hz');
  const samplesDownloadPromise = page.waitForEvent('download');
  await signal.locator('[data-scope-export]').click();
  assert.equal((await samplesDownloadPromise).suggestedFilename(), 'signal-samples.csv');

  const weather = await enterDoorsGame('ROOM WEATHER SIMULATOR', 'weather-station', 'weather-station');
  await weather.locator('[data-weather-room]').selectOption({ label: 'Outside' });
  await weather.locator('[data-weather-hour]').evaluate(input => { input.value = '5'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.match(await weather.locator('[data-weather-phase]').textContent(), /05:00/);
  assert.match(await weather.locator('[data-weather-pressure]').textContent(), /hPa/);

  const afterimage = await enterDoorsGame('AFTERIMAGE LAB', 'afterimage-lab', 'afterimage-lab');
  await afterimage.locator('[data-afterimage-structure]').selectOption('shards');
  await afterimage.locator('[data-afterimage-palette]').selectOption('signal');
  await afterimage.locator('[data-afterimage-generate]').click();
  assert.equal(await afterimage.locator('[data-afterimage-canvas]').evaluate(canvas => canvas.width), 760);
  await afterimage.locator('[data-afterimage-save]').click();
  await page.waitForFunction(() => document.querySelector('[data-afterimage-status]')?.textContent?.includes('PLATE SAVED AS A NEW VERIFIED KEY') === true,
    null, { timeout: 10000 });

  const dataForge = await enterDoorsGame('FORMAT BENCH', 'data-forge', 'data-forge');
  await dataForge.locator('[data-data-format]').click();
  assert.match(await dataForge.locator('[data-data-result]').textContent(), /"room": "observatory"/);
  await dataForge.locator('[data-data-mode]').selectOption('csv');
  await dataForge.locator('[data-data-source]').fill('name,value\n"Ada, A",12\nLin,18');
  await dataForge.locator('[data-data-format]').click();
  assert.match(await dataForge.locator('[data-data-result]').textContent(), /"Ada, A", 12/);
  await dataForge.locator('[data-data-minify]').click();
  assert.equal((await dataForge.locator('[data-data-result]').textContent()).split('\n').length, 3);

  const checksum = await enterDoorsGame('CHECKSUM LAB', 'checksum-lab', 'checksum-lab');
  await checksum.locator('[data-hash-file]').setInputFiles({ name: 'abc.txt', mimeType: 'text/plain', buffer: Buffer.from('abc') });
  await page.waitForFunction(() => document.querySelector('[data-hash-status]')?.textContent?.includes('SHA-256 COMPLETE') === true, null, { timeout: 5000 });
  assert.equal(await checksum.locator('[data-hash-result]').textContent(), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  await checksum.locator('[data-hash-copy]').click();

  const chart = await enterDoorsGame('CHART ROOM', 'chart-room', 'chart-room');
  await chart.locator('[data-chart-draw]').click();
  assert.match(await chart.locator('[data-chart-status]').textContent(), /CHART READY \/ 6 DATA POINTS/);
  await chart.locator('[data-chart-kind]').selectOption('line');
  await chart.locator('[data-chart-draw]').click();
  const chartDownloadPromise = page.waitForEvent('download');
  await chart.locator('[data-chart-svg]').click();
  const chartDownload = await chartDownloadPromise;
  assert.equal(chartDownload.suggestedFilename(), 'chart-room.svg');



  // Seven additional native Workbench programs.
  const textDiff = await enterDoorsGame('TEXT DIFF', 'diff-studio', 'diff-studio');
  await textDiff.locator('[data-diff-left]').fill('alpha\nremove\nshared');
  await textDiff.locator('[data-diff-right]').fill('alpha\nadded\nshared');
  await textDiff.locator('[data-diff-run]').click();
  assert.match(await textDiff.locator('[data-diff-status]').textContent(), /1 ADDED \/ 1 REMOVED \/ 2 UNCHANGED/);
  assert.equal(await textDiff.locator('.d98-diff-add').count(), 1);
  assert.equal(await textDiff.locator('.d98-diff-remove').count(), 1);
  const diffDownloadWait = page.waitForEvent('download');
  await textDiff.locator('[data-diff-export]').click();
  assert.equal((await diffDownloadWait).suggestedFilename(), 'doors98-text-diff.txt');

  const colourWorkshop = await enterDoorsGame('COLOUR WORKSHOP', 'colour-workshop', 'colour-workshop');
  await colourWorkshop.locator('[data-colour-input]').fill('#336699');
  assert.equal(await colourWorkshop.locator('[data-colour-palette] [data-colour-choice]').count(), 5);
  assert.match(await colourWorkshop.locator('[data-colour-status]').textContent(), /WCAG CONTRAST CALCULATED/);
  assert.equal(await colourWorkshop.locator('[data-colour-hex]').textContent(), '#336699');
  const paletteDownloadWait = page.waitForEvent('download');
  await colourWorkshop.locator('[data-colour-save]').click();
  assert.equal((await paletteDownloadWait).suggestedFilename(), 'doors98-colour-palette.css');

  const htmlWorkshop = await enterDoorsGame('HTML WORKSHOP', 'html-workshop', 'html-workshop');
  await htmlWorkshop.locator('[data-html-source]').fill('<main><h1>Local preview</h1><p>Scripts stay disabled.</p><script>document.body.dataset.ran = \'yes\'</script></main>');
  await htmlWorkshop.locator('[data-html-css]').fill('h1 { color: rgb(10, 20, 30); }');
  await htmlWorkshop.locator('[data-html-render]').click();
  const previewFrame = htmlWorkshop.locator('[data-html-preview]');
  assert.equal(await previewFrame.getAttribute('sandbox'), '');
  const isolatedPreview = page.frameLocator('[data-html-preview]');
  await isolatedPreview.locator('h1').waitFor();
  assert.equal(await isolatedPreview.locator('h1').textContent(), 'Local preview');
  assert.equal(await isolatedPreview.locator('body').getAttribute('data-ran'), null);
  const htmlDownloadWait = page.waitForEvent('download');
  await htmlWorkshop.locator('[data-html-export]').click();
  assert.equal((await htmlDownloadWait).suggestedFilename(), 'doors98-page.html');

  const csvWorkshop = await enterDoorsGame('CSV TABLE EDITOR', 'csv-workshop', 'csv-workshop');
  await csvWorkshop.locator('[data-csv-source]').fill('name,note\nAda,"A note, with a comma"\nLin,Second row');
  await csvWorkshop.locator('[data-csv-preview]').click();
  assert.match(await csvWorkshop.locator('[data-csv-status]').textContent(), /3 ROWS \/ 2 COLUMNS/);
  assert.equal(await csvWorkshop.locator('[data-csv-grid] tbody tr').count(), 3);
  assert.equal(await csvWorkshop.locator('[data-csv-grid] tbody tr:nth-child(2) td:nth-child(2)').textContent(), 'A note, with a comma');
  await csvWorkshop.locator('[data-csv-add-row]').click();
  assert.equal(await csvWorkshop.locator('[data-csv-grid] tbody tr').count(), 4);
  const csvDownloadWait = page.waitForEvent('download');
  await csvWorkshop.locator('[data-csv-export]').click();
  assert.equal((await csvDownloadWait).suggestedFilename(), 'doors98-table.csv');

  const regexBench = await enterDoorsGame('REGEX BENCH', 'regex-bench', 'regex-bench');
  await regexBench.locator('[data-regex-pattern]').fill('(?<word>[A-Z]+)');
  await regexBench.locator('[data-regex-flags]').fill('g');
  await regexBench.locator('[data-regex-source]').fill('ALPHA beta BETA');
  await regexBench.locator('[data-regex-run]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="regex-bench"] [data-regex-count]')?.textContent || '').includes('2 MATCHES'));
  assert.match(await regexBench.locator('[data-regex-results]').textContent(), /ALPHA/);
  assert.match(await regexBench.locator('[data-regex-results]').textContent(), /BETA/);
  await regexBench.locator('[data-regex-flags]').fill('gg');
  await regexBench.locator('[data-regex-run]').click();
  assert.equal(await regexBench.locator('[data-regex-count]').textContent(), 'INVALID FLAGS');

  const typeStudio = await enterDoorsGame('TYPE SPECIMEN STUDIO', 'type-studio', 'type-studio');
  await typeStudio.locator('[data-type-sample]').fill('CURIOID TYPE');
  await typeStudio.locator('[data-type-font]').selectOption('Georgia');
  await typeStudio.locator('[data-type-size]').evaluate(input => { input.value = '42'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  await typeStudio.locator('[data-type-weight]').selectOption('700');
  assert.equal(await typeStudio.locator('[data-type-preview]').textContent(), 'CURIOID TYPE');
  assert.match(await typeStudio.locator('[data-type-preview]').evaluate(el => getComputedStyle(el).fontFamily), /Georgia/);
  assert.match(await typeStudio.locator('[data-type-css]').textContent(), /font-size: 42px/);
  const typeDownloadWait = page.waitForEvent('download');
  await typeStudio.locator('[data-type-download]').click();
  assert.equal((await typeDownloadWait).suggestedFilename(), 'doors98-type-specimen.css');

  const receiptPress = await enterDoorsGame('RECEIPT PRESS', 'receipt-press', 'receipt-press');
  await receiptPress.locator('[data-receipt-merchant]').fill('Corner Shop');
  await receiptPress.locator('[data-receipt-items]').fill('Tea | 2 | 1.50\nBread | 1 | 2.20');
  await receiptPress.locator('[data-receipt-tax]').fill('24');
  await receiptPress.locator('[data-receipt-create]').click();
  assert.match(await receiptPress.locator('[data-receipt-report]').textContent(), /TOTAL  6\.45/);
  assert.match(await receiptPress.locator('[data-receipt-status]').textContent(), /RECEIPT READY/);
  const receiptDownloadWait = page.waitForEvent('download');
  await receiptPress.locator('[data-receipt-download]').click();
  assert.equal((await receiptDownloadWait).suggestedFilename(), 'doors98-receipt.txt');
  console.log('Doors98 Workbench acceptance passed: text diff, WCAG palette, isolated HTML preview, CSV editor, worker-bounded regex, type specimen and receipt formatter.');


  // Rooms & Signals: local orbit model, lifecycle-safe screensaver and offline modem.
  const observatory = await enterDoorsGame('OBSERVATORY', 'observatory', 'observatory');
  await observatory.locator('[data-observatory-body]').selectOption('mars');
  assert.match(await observatory.locator('[data-observatory-facts]').textContent(), /MARS/);
  await observatory.locator('[data-observatory-day]').evaluate(input => {
    input.value = '120';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(await observatory.locator('[data-observatory-day-value]').textContent(), /120/);
  assert.ok(await observatory.locator('[data-observatory-canvas]').evaluate(canvas => canvas.width > 0));

  const screensaver = await enterDoorsGame('SCREEN SAVER', 'screensaver', 'screensaver');
  await screensaver.locator('[data-screensaver-mode]').selectOption('constellation');
  await screensaver.locator('[data-screensaver-start]').click();
  await page.waitForFunction(() => /RUNNING|REDUCED MOTION/.test(
    document.querySelector('[data-native-program-view="screensaver"] [data-screensaver-status]')?.textContent || '',
  ));
  await screensaver.locator('[data-screensaver-stop]').click();
  assert.match(await screensaver.locator('[data-screensaver-status]').textContent(), /STOPPED|REDUCED MOTION/);

  const modem = await enterDoorsGame('MODEM DIALER', 'modem', 'modem');
  await modem.locator('[data-modem-number]').fill('555-0100');
  await modem.locator('[data-modem-dial]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="modem"] [data-modem-status]')?.textContent || '').includes('SIMULATION COMPLETE'), null, { timeout: 10000 });
  assert.match(await modem.locator('[data-modem-log]').textContent(), /HANDSHAKE NEGOTIATED/);

  const roomFinder = await enterDoorsGame('ROOM FINDER', 'room', 'room');
  await roomFinder.locator('[data-room-finder-search]').fill('DIFF');
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="room"] [data-room-finder-results]')?.textContent?.includes('TEXT DIFF'));
  assert.match(await roomFinder.locator('[data-room-finder-status]').textContent(), /PROGRAM MATCH/);
  await roomFinder.locator('[data-room-open-program="diff-studio"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="diff-studio"]')?.hidden === false);

  const tape = await enterDoorsGame('TAPE DECK', 'tape', 'tape');
  await tape.locator('[data-tape-file]').setInputFiles({
    name: 'local-sample.wav', mimeType: 'audio/wav', buffer: Buffer.alloc(64),
  });
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="tape"] [data-tape-status]')?.textContent || '').includes('LOCAL AUDIO LOADED'));
  assert.equal(await tape.locator('[data-tape-audio]').evaluate(audio => audio.paused), true,
    'Tape Deck must never start local audio automatically.');
  await tape.locator('[data-tape-unload]').click();
  assert.match(await tape.locator('[data-tape-status]').textContent(), /TAPE EJECTED/);

  const atlas = await enterDoorsGame('ROOM ATLAS', 'room-atlas', 'room-atlas');
  await atlas.locator('[data-atlas-room="SIGNAL EXCHANGE"]').click();
  assert.match(await atlas.locator('[data-room-atlas-detail]').textContent(), /SIGNAL EXCHANGE/);

  const roomDirectory = await enterDoorsGame('ROOM DIRECTORY', 'room-index', 'room-index');
  await roomDirectory.locator('[data-room-index-search]').fill('ROOM 00');
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="room-index"] [data-room-index-list]')?.textContent?.includes('ROOM 00'));
  assert.match(await roomDirectory.locator('[data-room-index-detail]').textContent(), /ROOM 00/);

  console.log('Doors98 Rooms & Signals acceptance passed: observatory, reduced-motion screensaver, offline modem, native room finder launch, local tape playback controls, room atlas and full room directory.');



  // Thirteen Work Tools and Records programs using Doors98-owned IndexedDB records.
  const budgetLedger = await enterDoorsGame('BUDGET LEDGER', 'budget-ledger', 'budget-ledger');
  await budgetLedger.locator('[data-productivity-field="description"]').fill('Groceries');
  await budgetLedger.locator('[data-productivity-field="amount"]').fill('12.50');
  await budgetLedger.locator('[data-productivity-field="kind"]').selectOption('Expense');
  await budgetLedger.locator('[data-productivity-field="date"]').fill('2026-12-17');
  await budgetLedger.locator('form[data-productivity-form] button[type="submit"]').click();
  await budgetLedger.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await budgetLedger.locator('[data-productivity-field="description"]').fill('Freelance work');
  await budgetLedger.locator('[data-productivity-field="amount"]').fill('50');
  await budgetLedger.locator('[data-productivity-field="kind"]').selectOption('Income');
  await budgetLedger.locator('form[data-productivity-form] button[type="submit"]').click();
  await budgetLedger.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await budgetLedger.locator('[data-productivity-total]').textContent(), /BALANCE 37\.50/);
  const budgetDownloadWait = page.waitForEvent('download');
  await budgetLedger.locator('[data-productivity-export]').click();
  assert.equal((await budgetDownloadWait).suggestedFilename(), 'doors98-budget-ledger.csv');

  const snippetVault = await enterDoorsGame('SNIPPET VAULT', 'snippet-vault', 'snippet-vault');
  await snippetVault.locator('[data-productivity-field="title"]').fill('Safe text helper');
  await snippetVault.locator('[data-productivity-field="language"]').selectOption('TypeScript');
  await snippetVault.locator('[data-productivity-field="content"]').fill('export const safeText = (value: unknown) => String(value ?? "");');
  await snippetVault.locator('[data-productivity-field="tags"]').fill('text, utility');
  await snippetVault.locator('form[data-productivity-form] button[type="submit"]').click();
  await snippetVault.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await snippetVault.locator('[data-productivity-list] article').filter({ hasText: "Safe text helper" }).waitFor();
  const snippetDownloadWait = page.waitForEvent('download');
  await snippetVault.locator('[data-productivity-export]').click();
  assert.equal((await snippetDownloadWait).suggestedFilename(), 'doors98-snippet-vault.csv');

  const readingList = await enterDoorsGame('READING LIST', 'reading-list', 'reading-list');
  await readingList.locator('[data-productivity-field="title"]').fill('A useful reference');
  await readingList.locator('[data-productivity-field="author"]').fill('CURIOID docs');
  await readingList.locator('[data-productivity-field="url"]').fill('https://example.com/reference');
  await readingList.locator('[data-productivity-field="status"]').selectOption('To read');
  await readingList.locator('form[data-productivity-form] button[type="submit"]').click();
  await readingList.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await readingList.locator('[data-productivity-list] article').filter({ hasText: "A useful reference" }).waitFor();
  assert.match(await readingList.locator('[data-productivity-total]').textContent(), /1 \/ 300 READING ITEM/);

  const batchRenamer = await enterDoorsGame('BATCH RENAMER', 'batch-renamer', 'batch-renamer');
  await batchRenamer.locator('[data-renamer-files]').setInputFiles([
    { name: 'draft-one.txt', mimeType: 'text/plain', buffer: Buffer.from('one') },
    { name: 'draft-two.txt', mimeType: 'text/plain', buffer: Buffer.from('two') },
  ]);
  await batchRenamer.locator('[data-renamer-prefix]').fill('archive-');
  assert.match(await batchRenamer.locator('[data-renamer-preview]').textContent(), /archive-draft-one\.txt/);
  assert.match(await batchRenamer.locator('[data-renamer-status]').textContent(), /2 RENAME PROPOSAL\(S\)/);
  const renameDownloadWait = page.waitForEvent('download');
  await batchRenamer.locator('[data-renamer-export]').click();
  assert.equal((await renameDownloadWait).suggestedFilename(), 'doors98-rename-plan.csv');

  const kanban = await enterDoorsGame('KANBAN BOARD', 'kanban-board', 'kanban-board');
  await kanban.locator('[data-productivity-field="title"]').fill('Ship the feature');
  await kanban.locator('[data-productivity-field="status"]').selectOption('To Do');
  await kanban.locator('form[data-productivity-form] button[type="submit"]').click();
  await kanban.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  const kanbanCard = kanban.locator('[data-productivity-list] article').filter({ hasText: 'Ship the feature' });
  await kanbanCard.waitFor();
  for (let index = 0; index < 3; index += 1) {
    await kanbanCard.locator('[data-productivity-advance]').click();
    await kanban.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  }
  assert.match(await kanbanCard.textContent(), /Done/);

  const dailyPlanner = await enterDoorsGame('DAILY PLANNER', 'daily-planner', 'daily-planner');
  await dailyPlanner.locator('[data-productivity-field="title"]').fill('Prepare release notes');
  await dailyPlanner.locator('[data-productivity-field="date"]').fill('2026-12-17');
  await dailyPlanner.locator('[data-productivity-field="time"]').fill('10:30');
  await dailyPlanner.locator('form[data-productivity-form] button[type="submit"]').click();
  await dailyPlanner.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  const dailyTask = dailyPlanner.locator('[data-productivity-list] article').filter({ hasText: 'Prepare release notes' });
  await dailyTask.waitFor();
  await dailyTask.locator('[data-productivity-advance]').click();
  await dailyPlanner.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await dailyTask.textContent(), /Done/);

  const goalTracker = await enterDoorsGame('GOAL TRACKER', 'goal-tracker', 'goal-tracker');
  await goalTracker.locator('[data-productivity-field="title"]').fill('Read 20 books');
  await goalTracker.locator('[data-productivity-field="current"]').fill('5');
  await goalTracker.locator('[data-productivity-field="target"]').fill('20');
  await goalTracker.locator('[data-productivity-field="unit"]').fill('books');
  assert.equal(await goalTracker.locator('[data-productivity-form]').evaluate(form => form.checkValidity()), true);
  await goalTracker.locator('form[data-productivity-form] button[type="submit"]').click();
  await goalTracker.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await goalTracker.locator('[data-productivity-list] article').filter({ hasText: "Read 20 books" }).waitFor();
  assert.match(await goalTracker.locator('[data-productivity-list]').textContent(), /25%/);

  const pomodoro = await enterDoorsGame('POMODORO DESK', 'pomodoro-desk', 'pomodoro-desk');
  await pomodoro.locator('[data-pomodoro-duration]').fill('1');
  await pomodoro.locator('[data-pomodoro-start]').click();
  assert.match(await pomodoro.locator('[data-pomodoro-status]').textContent(), /FOCUS SESSION RUNNING/);
  await pomodoro.locator('[data-pomodoro-pause]').click();
  assert.match(await pomodoro.locator('[data-pomodoro-status]').textContent(), /SESSION PAUSED/);
  await pomodoro.locator('[data-pomodoro-reset]').click();
  assert.equal(await pomodoro.locator('[data-pomodoro-display]').textContent(), '01:00');

  const meetingMinutes = await enterDoorsGame('MEETING MINUTES', 'meeting-minutes', 'meeting-minutes');
  await meetingMinutes.locator('[data-productivity-field="title"]').fill('Release review');
  await meetingMinutes.locator('[data-productivity-field="date"]').fill('2026-12-17');
  await meetingMinutes.locator('[data-productivity-field="attendees"]').fill('Product team');
  await meetingMinutes.locator('[data-productivity-field="decisions"]').fill('Keep the migration in the feature branch until verified.');
  await meetingMinutes.locator('[data-productivity-field="actions"]').fill('Complete Doors98 browser acceptance.');
  await meetingMinutes.locator('form[data-productivity-form] button[type="submit"]').click();
  await meetingMinutes.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await meetingMinutes.locator('[data-productivity-list] article').filter({ hasText: "Release review" }).waitFor();
  const minutesDownloadWait = page.waitForEvent('download');
  await meetingMinutes.locator('[data-productivity-export]').click();
  assert.equal((await minutesDownloadWait).suggestedFilename(), 'doors98-meeting-minutes.csv');

  const workLog = await enterDoorsGame('WORK LOG', 'work-log', 'work-log');
  await workLog.locator('[data-productivity-field="project"]').fill('Doors98');
  await workLog.locator('[data-productivity-field="activity"]').fill('Browser acceptance');
  await workLog.locator('[data-productivity-field="minutes"]').fill('45');
  await workLog.locator('[data-productivity-field="date"]').fill('2026-12-17');
  await workLog.locator('form[data-productivity-form] button[type="submit"]').click();
  await workLog.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await workLog.locator('[data-productivity-total]').textContent(), /45 MINUTES/);

  const windowLayouts = await enterDoorsGame('WINDOW LAYOUTS', 'window-layouts', 'window-layouts');
  await windowLayouts.locator('[data-productivity-field="title"]').fill('Research desk');
  await windowLayouts.locator('[data-productivity-field="layout"]').selectOption('Research / notes');
  await windowLayouts.locator('[data-productivity-field="windows"]').fill('Browser: left / Notes: right');
  await windowLayouts.locator('form[data-productivity-form] button[type="submit"]').click();
  await windowLayouts.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await windowLayouts.locator('[data-productivity-list] article').filter({ hasText: "Research desk" }).waitFor();

  const resumeStudio = await enterDoorsGame('RESUME STUDIO', 'resume-studio', 'resume-studio');
  await resumeStudio.locator('[data-productivity-field="name"]').fill('Ada Example');
  await resumeStudio.locator('[data-productivity-field="role"]').fill('Product Engineer');
  await resumeStudio.locator('[data-productivity-field="contact"]').fill('ada@example.com');
  await resumeStudio.locator('[data-productivity-field="summary"]').fill('Builds careful, accessible software.');
  await resumeStudio.locator('[data-productivity-field="experience"]').fill('CURIOID / Product Engineer / 2024-2026');
  await resumeStudio.locator('[data-productivity-field="education"]').fill('Computer Science');
  await resumeStudio.locator('[data-productivity-field="skills"]').fill('TypeScript, testing, accessibility');
  await resumeStudio.locator('form[data-productivity-form] button[type="submit"]').click();
  await resumeStudio.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await resumeStudio.locator('[data-productivity-list] article').filter({ hasText: "Ada Example" }).waitFor();
  const resumeDownloadWait = page.waitForEvent('download');
  await resumeStudio.locator('[data-productivity-export]').click();
  assert.equal((await resumeDownloadWait).suggestedFilename(), 'doors98-resume.txt');

  const keySearch = await enterDoorsGame('KEY SEARCH', 'key-search', 'key-search');
  await keySearch.locator('[data-key-search-query]').fill('workspace-budget-ledger');
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="key-search"] [data-key-search-list]')?.textContent?.includes('workspace-budget-ledger'));
  await keySearch.locator('[data-key-search-list] button').first().click();
  assert.match(await keySearch.locator('[data-key-search-detail]').textContent(), /OWNER:|RECORD:/);

  const budgetReload = await enterDoorsGame('BUDGET LEDGER', 'budget-ledger', 'budget-ledger');
  await budgetReload.locator('[data-productivity-list] article').filter({ hasText: "Groceries" }).waitFor();
  assert.match(await budgetReload.locator('[data-productivity-total]').textContent(), /BALANCE 37\.50/);

  console.log('Doors98 Productivity acceptance passed: 13 owner-scoped tools, CAS saves, safe rename-plan export, workflow updates, focus timer and resume export.');


  // Everyday Life: shared expenses, meal planning, itinerary, recipes, decisions and loan estimates.
  const expenseSplitter = await enterDoorsGame('EXPENSE SPLITTER', 'expense-splitter', 'expense-splitter');
  await expenseSplitter.locator('[data-productivity-field="description"]').fill('Cabin supplies');
  await expenseSplitter.locator('[data-productivity-field="amount"]').fill('90');
  await expenseSplitter.locator('[data-productivity-field="participants"]').fill('3');
  await expenseSplitter.locator('[data-productivity-field="paidBy"]').fill('Alex');
  await expenseSplitter.locator('form[data-productivity-form] button[type="submit"]').click();
  await expenseSplitter.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await expenseSplitter.locator('[data-productivity-list]').textContent(), /30\.00 EACH/);

  const mealPlanner = await enterDoorsGame('MEAL PLANNER', 'meal-planner', 'meal-planner');
  await mealPlanner.locator('[data-productivity-field="date"]').fill('2026-12-18');
  await mealPlanner.locator('[data-productivity-field="meal"]').selectOption('Dinner');
  await mealPlanner.locator('[data-productivity-field="dish"]').fill('Roasted vegetables');
  await mealPlanner.locator('[data-productivity-field="servings"]').fill('4');
  await mealPlanner.locator('[data-productivity-field="ingredients"]').fill('Potatoes, carrots, olive oil');
  await mealPlanner.locator('form[data-productivity-form] button[type="submit"]').click();
  await mealPlanner.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await mealPlanner.locator('[data-productivity-list] article').filter({ hasText: "Roasted vegetables" }).waitFor();

  const tripPlanner = await enterDoorsGame('TRIP PLANNER', 'trip-planner', 'trip-planner');
  await tripPlanner.locator('[data-productivity-field="destination"]').fill('Crete');
  await tripPlanner.locator('[data-productivity-field="startDate"]').fill('2027-05-01');
  await tripPlanner.locator('[data-productivity-field="endDate"]').fill('2027-05-07');
  await tripPlanner.locator('[data-productivity-field="budget"]').fill('800');
  await tripPlanner.locator('[data-productivity-field="notes"]').fill('Confirm transport and accommodation.');
  await tripPlanner.locator('form[data-productivity-form] button[type="submit"]').click();
  await tripPlanner.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await tripPlanner.locator('[data-productivity-list] article').filter({ hasText: "Crete" }).waitFor();

  const recipeNotebook = await enterDoorsGame('RECIPE NOTEBOOK', 'recipe-notebook', 'recipe-notebook');
  await recipeNotebook.locator('[data-productivity-field="title"]').fill('Lemon chickpeas');
  await recipeNotebook.locator('[data-productivity-field="servings"]').fill('2');
  await recipeNotebook.locator('[data-productivity-field="prepMinutes"]').fill('20');
  await recipeNotebook.locator('[data-productivity-field="ingredients"]').fill('Chickpeas, lemon, parsley');
  await recipeNotebook.locator('[data-productivity-field="method"]').fill('Warm, season and finish with lemon.');
  await recipeNotebook.locator('form[data-productivity-form] button[type="submit"]').click();
  await recipeNotebook.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await recipeNotebook.locator('[data-productivity-list] article').filter({ hasText: "Lemon chickpeas" }).waitFor();

  const decisionDesk = await enterDoorsGame('DECISION DESK', 'decision-desk', 'decision-desk');
  await decisionDesk.locator('[data-productivity-field="decision"]').fill('Choose the release cut');
  await decisionDesk.locator('[data-productivity-field="options"]').fill('A: all features / B: stable core');
  await decisionDesk.locator('[data-productivity-field="criteria"]').fill('Risk, testing time and user impact');
  await decisionDesk.locator('[data-productivity-field="chosen"]').fill('B: stable core');
  await decisionDesk.locator('[data-productivity-field="reviewDate"]').fill('2026-12-20');
  await decisionDesk.locator('form[data-productivity-form] button[type="submit"]').click();
  await decisionDesk.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await decisionDesk.locator('[data-productivity-list]').textContent(), /B: stable core/);

  const financeCalculator = await enterDoorsGame('FINANCE CALCULATOR', 'finance-calculator', 'finance-calculator');
  await financeCalculator.locator('[data-productivity-field="principal"]').fill('10000');
  await financeCalculator.locator('[data-productivity-field="annualRate"]').fill('0');
  await financeCalculator.locator('[data-productivity-field="months"]').fill('12');
  await financeCalculator.locator('[data-productivity-field="label"]').fill('Zero-rate test');
  await financeCalculator.locator('form[data-productivity-form] button[type="submit"]').click();
  await financeCalculator.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await financeCalculator.locator('[data-productivity-list]').textContent(), /833\.33 \/ MONTH/);
  const financeDownloadWait = page.waitForEvent('download');
  await financeCalculator.locator('[data-productivity-export]').click();
  assert.equal((await financeDownloadWait).suggestedFilename(), 'doors98-finance-calculator.csv');

  console.log('Doors98 Everyday Life acceptance passed: expense split, meal plan, trip plan, recipe card, decision record and payment estimate.');


  // Learning and Research: progress records, active-recall cards, typing metrics and research capture.
  const gradeBook = await enterDoorsGame('GRADE BOOK', 'grade-book', 'grade-book');
  await gradeBook.locator('[data-productivity-field="student"]').fill('Student A');
  await gradeBook.locator('[data-productivity-field="assessment"]').fill('Algebra test');
  await gradeBook.locator('[data-productivity-field="score"]').fill('18');
  await gradeBook.locator('[data-productivity-field="maximum"]').fill('20');
  await gradeBook.locator('[data-productivity-field="date"]').fill('2026-12-17');
  await gradeBook.locator('form[data-productivity-form] button[type="submit"]').click();
  await gradeBook.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await gradeBook.locator('[data-productivity-list]').textContent(), /90\.0%/);
  assert.match(await gradeBook.locator('[data-productivity-list]').textContent(), /Student A \/ Algebra test/);

  const flashcards = await enterDoorsGame('FLASHCARD STUDIO', 'flashcard-studio', 'flashcard-studio');
  await flashcards.locator('[data-flashcard-topic]').fill('Biology');
  await flashcards.locator('[data-flashcard-front]').fill('What is photosynthesis?');
  await flashcards.locator('[data-flashcard-back]').fill('Conversion of light energy into chemical energy.');
  await flashcards.locator('form[data-flashcard-form] button[type="submit"]').click();
  await flashcards.locator('[data-flashcard-status]').filter({ hasText: /^1 FLASHCARD\(S\) SAVED\./ }).waitFor();
  assert.match(await flashcards.locator('[data-flashcard-card]').textContent(), /What is photosynthesis/);
  await flashcards.locator('[data-flashcard-card]').click();
  assert.match(await flashcards.locator('[data-flashcard-card]').textContent(), /Conversion of light energy/);
  assert.match(await flashcards.locator('[data-flashcard-counter]').textContent(), /BACK/);
  const flashcardDownloadWait = page.waitForEvent('download');
  await flashcards.locator('[data-flashcard-export]').click();
  assert.equal((await flashcardDownloadWait).suggestedFilename(), 'doors98-flashcards.csv');

  const typingPractice = await enterDoorsGame('TYPE PRACTICE', 'typing-practice', 'typing-practice');
  const typingPassage = (await typingPractice.locator('[data-typing-passage]').textContent()).trim();
  await typingPractice.locator('[data-typing-start]').click();
  await typingPractice.locator('[data-typing-input]').fill(typingPassage);
  assert.match(await typingPractice.locator('[data-typing-status]').textContent(), /PASSAGE COMPLETE/);
  assert.match(await typingPractice.locator('[data-typing-stats]').textContent(), /ACCURACY 100%/);

  const sourceNotebook = await enterDoorsGame('SOURCE NOTEBOOK', 'source-notebook', 'source-notebook');
  await sourceNotebook.locator('[data-productivity-field="title"]').fill('Browser security notes');
  await sourceNotebook.locator('[data-productivity-field="author"]').fill('Security team');
  await sourceNotebook.locator('[data-productivity-field="url"]').fill('https://example.com/security');
  await sourceNotebook.locator('[data-productivity-field="published"]').fill('2026-12-01');
  await sourceNotebook.locator('[data-productivity-field="accessed"]').fill('2026-12-17');
  await sourceNotebook.locator('[data-productivity-field="notes"]').fill('Review the CSP guidance.');
  await sourceNotebook.locator('form[data-productivity-form] button[type="submit"]').click();
  await sourceNotebook.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await sourceNotebook.locator('[data-productivity-list] article').filter({ hasText: "Browser security notes" }).waitFor();

  const citationMaker = await enterDoorsGame('CITATION MAKER', 'citation-maker', 'citation-maker');
  await citationMaker.locator('[data-productivity-field="author"]').fill('Ada Example');
  await citationMaker.locator('[data-productivity-field="title"]').fill('Notes on useful interfaces');
  await citationMaker.locator('[data-productivity-field="year"]').fill('2026');
  await citationMaker.locator('[data-productivity-field="site"]').fill('CURIOID Journal');
  await citationMaker.locator('[data-productivity-field="url"]').fill('https://example.com/interfaces');
  await citationMaker.locator('[data-productivity-field="style"]').selectOption('MLA 9 draft');
  await citationMaker.locator('form[data-productivity-form] button[type="submit"]').click();
  await citationMaker.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  assert.match(await citationMaker.locator('[data-productivity-list]').textContent(), /Ada Example\. "Notes on useful interfaces\."/);

  const webClipper = await enterDoorsGame('WEB CLIPPER', 'web-clipper', 'web-clipper');
  await webClipper.locator('[data-productivity-field="title"]').fill('Offline article excerpt');
  await webClipper.locator('[data-productivity-field="url"]').fill('https://example.com/article');
  await webClipper.locator('[data-productivity-field="excerpt"]').fill('A pasted paragraph stored for later reading.');
  await webClipper.locator('[data-productivity-field="notes"]').fill('Check the original source.');
  await webClipper.locator('[data-productivity-field="captured"]').fill('2026-12-17');
  await webClipper.locator('form[data-productivity-form] button[type="submit"]').click();
  await webClipper.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await webClipper.locator('[data-productivity-list] article').filter({ hasText: "Offline article excerpt" }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/curioid/apps/doors98/');

  console.log('Doors98 Learning and Research acceptance passed: grade calculation, flashcard flip/export, typing metrics, source notebook, citation draft and offline clipper.');


  // Eight additional Work Tools: scheduling, font cataloguing, tables, source, Markdown, GZIP and focus.
  const appointmentBook = await enterDoorsGame('APPOINTMENT BOOK', 'appointment-book', 'appointment-book');
  await appointmentBook.locator('[data-productivity-field="title"]').fill('Design review');
  await appointmentBook.locator('[data-productivity-field="person"]').fill('Product team');
  await appointmentBook.locator('[data-productivity-field="date"]').fill('2026-12-19');
  await appointmentBook.locator('[data-productivity-field="time"]').fill('11:30');
  await appointmentBook.locator('[data-productivity-field="location"]').fill('Studio');
  await appointmentBook.locator('[data-productivity-field="status"]').selectOption('Confirmed');
  await appointmentBook.locator('form[data-productivity-form] button[type="submit"]').click();
  await appointmentBook.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await appointmentBook.locator('[data-productivity-list] article').filter({ hasText: "Design review" }).waitFor();
  assert.match(await appointmentBook.locator('[data-productivity-list]').textContent(), /Confirmed/);

  const fontCabinet = await enterDoorsGame('FONT CABINET', 'font-cabinet', 'font-cabinet');
  await fontCabinet.locator('[data-productivity-field="title"]').fill('Georgia, serif');
  await fontCabinet.locator('[data-productivity-field="category"]').selectOption('Serif');
  await fontCabinet.locator('[data-productivity-field="weights"]').fill('400, 700');
  await fontCabinet.locator('[data-productivity-field="foundry"]').fill('System font');
  await fontCabinet.locator('[data-productivity-field="sample"]').fill('A clear example');
  await fontCabinet.locator('form[data-productivity-form] button[type="submit"]').click();
  await fontCabinet.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await fontCabinet.locator('[data-productivity-list] article').filter({ hasText: "Georgia, serif" }).waitFor();

  const tableStudio = await enterDoorsGame('TABLE STUDIO', 'table-studio', 'table-studio');
  await tableStudio.locator('[data-table-name]').fill('Contact list');
  await tableStudio.locator('[data-table-source]').fill('name,note\nAda,"A note, with a comma"\nLin,Second row');
  await tableStudio.locator('[data-table-parse]').click();
  assert.equal(await tableStudio.locator('[data-table-preview] tbody tr').count(), 2);
  assert.equal(await tableStudio.locator('[data-table-preview] tbody tr:first-child td:nth-child(2)').textContent(), 'A note, with a comma');
  await tableStudio.locator('[data-table-save]').click();
  await tableStudio.locator('[data-table-status]').filter({ hasText: 'TABLE SAVED' }).waitFor();
  const tableDownloadWait = page.waitForEvent('download');
  await tableStudio.locator('[data-table-export]').click();
  assert.equal((await tableDownloadWait).suggestedFilename(), 'doors98-table-studio.csv');

  const codeWorkshop = await enterDoorsGame('CODE WORKSHOP', 'code-workshop', 'code-workshop');
  await codeWorkshop.locator('[data-code-name]').fill('safe-helper');
  await codeWorkshop.locator('[data-code-language]').selectOption('TypeScript');
  await codeWorkshop.locator('[data-code-source]').fill('export const add = (a: number, b: number) => a + b;');
  assert.match(await codeWorkshop.locator('[data-code-preview]').textContent(), /export const add/);
  await codeWorkshop.locator('[data-code-save]').click();
  await codeWorkshop.locator('[data-code-status]').filter({ hasText: 'SOURCE SAVED' }).waitFor();
  await codeWorkshop.locator('[data-code-list]').getByText('safe-helper').click();
  assert.match(await codeWorkshop.locator('[data-code-source]').inputValue(), /a \+ b/);
  const codeDownloadWait = page.waitForEvent('download');
  await codeWorkshop.locator('[data-code-export]').click();
  assert.equal((await codeDownloadWait).suggestedFilename(), 'safe-helper.ts');

  const markdownPress = await enterDoorsGame('MARKDOWN PRESS', 'markdown-press', 'markdown-press');
  await markdownPress.locator('[data-markdown-name]').fill('Safe document');
  await markdownPress.locator('[data-markdown-source]').fill('# Safe title\n\n- First item\n- Second item\n\n<script>alert(1)</script>');
  assert.match(await markdownPress.locator('[data-markdown-preview]').textContent(), /Safe title/);
  assert.ok((await markdownPress.locator('[data-markdown-preview]').textContent()).includes('<script>alert(1)</script>'));
  assert.equal(await markdownPress.locator('[data-markdown-preview] script').count(), 0);
  await markdownPress.locator('[data-markdown-save]').click();
  await markdownPress.locator('[data-markdown-status]').filter({ hasText: 'MARKDOWN SAVED' }).waitFor();
  await markdownPress.locator('[data-markdown-list]').getByText('Safe document').click();
  const markdownDownloadWait = page.waitForEvent('download');
  await markdownPress.locator('[data-markdown-export]').click();
  assert.equal((await markdownDownloadWait).suggestedFilename(), 'Safe-document.md');

  const gzipPress = await enterDoorsGame('GZIP PRESS', 'gzip-press', 'gzip-press');
  const gzipText = 'GZIP PRESS / local compression test / ' + 'CURIOID '.repeat(24);
  await gzipPress.locator('[data-gzip-source]').fill(gzipText);
  await gzipPress.locator('[data-gzip-compress]').click();
  await gzipPress.locator('[data-gzip-status]').filter({ hasText: 'COMPRESSED' }).waitFor();
  const gzipDownloadWait = page.waitForEvent('download');
  await gzipPress.locator('[data-gzip-download]').click();
  const gzipDownload = await gzipDownloadWait;
  assert.equal(gzipDownload.suggestedFilename(), 'doors98-output.gz');
  const gzipPath = await gzipDownload.path();
  await gzipPress.locator('[data-gzip-file]').setInputFiles(gzipPath);
  await gzipPress.locator('[data-gzip-decompress]').click();
  await gzipPress.locator('[data-gzip-status]').filter({ hasText: 'DECOMPRESSED' }).waitFor();
  assert.equal(await gzipPress.locator('[data-gzip-source]').inputValue(), gzipText);

  const focusRoom = await enterDoorsGame('FOCUS ROOM', 'focus-room', 'focus-room');
  await focusRoom.locator('[data-focus-minutes]').fill('1');
  await focusRoom.locator('[data-focus-break]').fill('1');
  await focusRoom.locator('[data-focus-start]').click();
  assert.match(await focusRoom.locator('[data-focus-status]').textContent(), /FOCUS CYCLE RUNNING/);
  await focusRoom.locator('[data-focus-skip]').click();
  assert.match(await focusRoom.locator('[data-focus-phase]').textContent(), /SHORT BREAK/);
  await focusRoom.locator('[data-focus-reset]').click();
  assert.match(await focusRoom.locator('[data-focus-phase]').textContent(), /FOCUS SESSION/);

  const quickCapture = await enterDoorsGame('QUICK CAPTURE', 'quick-capture', 'quick-capture');
  await quickCapture.locator('[data-productivity-field="title"]').fill('A quick thought');
  await quickCapture.locator('[data-productivity-field="content"]').fill('Remember to review the last Doors98 rooms.');
  await quickCapture.locator('[data-productivity-field="tag"]').fill('CURIOID');
  await quickCapture.locator('[data-productivity-field="captured"]').fill('2026-12-17');
  await quickCapture.locator('form[data-productivity-form] button[type="submit"]').click();
  await quickCapture.locator('[data-productivity-status]').filter({ hasText: /^SAVED \/ / }).waitFor();
  await quickCapture.locator('[data-productivity-list] article').filter({ hasText: "A quick thought" }).waitFor();

  console.log('Doors98 Work Tools acceptance passed: appointment book, font cabinet, table parser, safe code editor, Markdown safe preview, gzip round trip, focus cycle and quick capture.');



  // Media Desk: 13 programs, local data and explicit device permissions.
  const toneStudio = await enterDoorsGame('TONE STUDIO', 'voice-recorder', 'voice-recorder');
  assert.match(await toneStudio.locator('[data-tone-status]').textContent(), /NO AUDIO WILL PLAY UNTIL START IS PRESSED/);
  await toneStudio.locator('[data-tone-frequency]').evaluate(input => { input.value = '660'; input.dispatchEvent(new Event('input', { bubbles: true })); });
  await toneStudio.locator('[data-tone-start]').click();
  await page.waitForFunction(() => /TONE PLAYING|WEB AUDIO IS UNAVAILABLE|AUDIO START FAILED/.test(
    document.querySelector('[data-native-program-view="voice-recorder"] [data-tone-status]')?.textContent || '',
  ));
  if ((await toneStudio.locator('[data-tone-status]').textContent() || '').includes('TONE PLAYING')) {
    await toneStudio.locator('[data-tone-stop]').click();
    await page.waitForFunction(() => (document.querySelector('[data-native-program-view="voice-recorder"] [data-tone-status]')?.textContent || '').includes('TONE STOPPED'));
  }

  const audioWorkbench = await enterDoorsGame('AUDIO WORKBENCH', 'audio-workbench', 'audio-workbench');
  await audioWorkbench.locator('[data-audio-file]').setInputFiles({
    name: 'local-sample.wav', mimeType: 'audio/wav', buffer: Buffer.from('UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=', 'base64'),
  });
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="audio-workbench"] [data-audio-status]')?.textContent || '').includes('LOCAL AUDIO LOADED'));
  assert.equal(await audioWorkbench.locator('[data-audio-player]').evaluate(player => player.paused), true);
  await audioWorkbench.locator('[data-audio-eject]').click();
  assert.match(await audioWorkbench.locator('[data-audio-status]').textContent(), /EJECTED/);

  const mailComposer = await enterDoorsGame('MAIL COMPOSER', 'mail-composer', 'mail-composer');
  await mailComposer.locator('[data-mail-to]').fill('desk@example.invalid');
  await mailComposer.locator('[data-mail-subject]').fill('Workshop notes');
  await mailComposer.locator('[data-mail-body]').fill('The signal desk is ready.\\nNothing was sent.');
  await mailComposer.locator('[data-mail-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="mail-composer"] [data-mail-status]')?.textContent || '').includes('SAVED LOCALLY'));
  const mailDrafts = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'media-mail-composer');
  assert.equal(mailDrafts.payload.length, 1);
  const emlDownloadWait = page.waitForEvent('download');
  await mailComposer.locator('[data-mail-export]').click();
  assert.ok((await emlDownloadWait).suggestedFilename().endsWith('.eml'));

  const transcriptDesk = await enterDoorsGame('TRANSCRIPT DESK', 'dictation-desk', 'dictation-desk');
  await transcriptDesk.locator('[data-transcript-stamp]').click();
  const stampedTranscript = await transcriptDesk.locator('[data-transcript-text]').inputValue();
  assert.ok(stampedTranscript.includes('[') && stampedTranscript.includes(':') && stampedTranscript.includes(']'));
  await transcriptDesk.locator('[data-transcript-text]').fill('A manually prepared transcript.');
  await transcriptDesk.locator('[data-transcript-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="dictation-desk"] [data-transcript-status]')?.textContent || '').includes('SAVED'));
  const transcript = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'media-transcript-desk');
  assert.equal(transcript.payload.text, 'A manually prepared transcript.');
  const transcriptDownloadWait = page.waitForEvent('download');
  await transcriptDesk.locator('[data-transcript-export]').click();
  assert.equal((await transcriptDownloadWait).suggestedFilename(), 'doors98-transcript.txt');

  const metronome = await enterDoorsGame('METRONOME', 'metronome', 'metronome');
  await metronome.locator('[data-metronome-bpm]').evaluate(input => { input.value = '120'; input.dispatchEvent(new Event('change', { bubbles: true })); });
  await metronome.locator('[data-metronome-start]').click();
  await page.waitForFunction(() => /RUNNING|AUDIO IS UNAVAILABLE|AUDIO START FAILED/.test(
    document.querySelector('[data-native-program-view="metronome"] [data-metronome-status]')?.textContent || '',
  ));
  if ((await metronome.locator('[data-metronome-status]').textContent() || '').includes('RUNNING')) {
    await metronome.locator('[data-metronome-stop]').click();
  }

  const speechStudio = await enterDoorsGame('PRONUNCIATION SCRIPT STUDIO', 'speech-studio', 'speech-studio');
  await speechStudio.locator('[data-speech-text]').fill('A calm signal crosses the room.');
  assert.match(await speechStudio.locator('[data-speech-stats]').textContent(), /6 WORD/);
  assert.equal(await speechStudio.locator('[data-speech-stop]').isDisabled(), true);

  const pdfRoom = await enterDoorsGame('PDF ROOM', 'pdf-viewer', 'pdf-viewer');
  const pdfBytes = Buffer.from('%PDF-1.4\\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\\n2 0 obj<< /Type /Pages /Kids [] /Count 0 >>endobj\\ntrailer<< /Root 1 0 R >>\\n%%EOF', 'utf8');
  await pdfRoom.locator('[data-pdf-file]').setInputFiles({ name: 'local-document.pdf', mimeType: 'application/pdf', buffer: pdfBytes });
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="pdf-viewer"] [data-pdf-status]')?.textContent || '').includes('LOCAL PDF OPENED'));
  assert.equal(await pdfRoom.locator('[data-pdf-frame]').getAttribute('sandbox'), '');
  await pdfRoom.locator('[data-pdf-clear]').click();
  assert.match(await pdfRoom.locator('[data-pdf-status]').textContent(), /CLOSED/);

  const videoRoom = await enterDoorsGame('VIDEO ROOM', 'video-viewer', 'video-viewer');
  await videoRoom.locator('[data-video-file]').setInputFiles({ name: 'local-video.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(128) });
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="video-viewer"] [data-video-status]')?.textContent || '').includes('LOCAL VIDEO LOADED'));
  assert.equal(await videoRoom.locator('[data-video-player]').evaluate(player => player.paused), true,
    'Video Room must not autoplay a newly selected local clip.');
  await videoRoom.locator('[data-video-clear]').click();

  const pngSample = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
  const imageLab = await enterDoorsGame('IMAGE LAB', 'image-lab', 'image-lab');
  await imageLab.locator('[data-image-lab-file]').setInputFiles({ name: 'one-pixel.png', mimeType: 'image/png', buffer: pngSample });
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="image-lab"] [data-image-lab-status]')?.textContent || '').includes('IMAGE LOADED'));
  assert.equal(await imageLab.locator('[data-image-lab-canvas]').evaluate(canvas => canvas.width > 0), true);
  const imageDownloadWait = page.waitForEvent('download');
  await imageLab.locator('[data-image-lab-export]').click();
  assert.equal((await imageDownloadWait).suggestedFilename(), 'doors98-image-lab.png');

  const imageBoard = await enterDoorsGame('IMAGE BOARD', 'screen-capture', 'screen-capture');
  await imageBoard.locator('[data-board-files]').setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: pngSample },
    { name: 'two.png', mimeType: 'image/png', buffer: pngSample },
  ]);
  await page.waitForFunction(() => {
    const status = document.querySelector('[data-native-program-view="screen-capture"] [data-board-status]')?.textContent || '';
    return status.includes('PLACED ON THE BOARD') || status.includes('IMAGE IMPORT FAILED');
  });
  const imageBoardStatus = await imageBoard.locator('[data-board-status]').textContent();
  assert.match(imageBoardStatus || '', /PLACED ON THE BOARD/,
    'Image Board did not import its selected images: ' + (imageBoardStatus || 'missing status'));
  assert.equal(await imageBoard.locator('[data-board-canvas]').evaluate(canvas => canvas.width), 960);
  const boardDownloadWait = page.waitForEvent('download');
  await imageBoard.locator('[data-board-export]').click();
  assert.equal((await boardDownloadWait).suggestedFilename(), 'doors98-image-board.png');

  const portraitStudio = await enterDoorsGame('PORTRAIT STUDIO', 'camera-booth', 'camera-booth');
  assert.match(await portraitStudio.locator('[data-portrait-status]').textContent(), /NO PERMISSION REQUESTED/);
  assert.equal(await portraitStudio.locator('[data-portrait-start]').isEnabled(), true);
  assert.equal(await portraitStudio.locator('[data-portrait-stop]').isDisabled(), true);
  // Do not request CI runner camera permission; the explicit opt-in path remains user-controlled.

  const storyboard = await enterDoorsGame('STORYBOARD STUDIO', 'screen-recorder', 'screen-recorder');
  await storyboard.locator('[name="title"]').fill('Opening sequence');
  await storyboard.locator('[name="duration"]').fill('8');
  await storyboard.locator('[name="description"]').fill('A quiet establishing shot.');
  await storyboard.locator('form[data-storyboard-form] button[type="submit"]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="screen-recorder"] [data-storyboard-status]')?.textContent || '').includes('SAVED'));
  const storyboardRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'media-screen-recorder');
  assert.equal(storyboardRecord.payload.length, 1);
  const storyboardDownloadWait = page.waitForEvent('download');
  await storyboard.locator('[data-storyboard-export]').click();
  assert.equal((await storyboardDownloadWait).suggestedFilename(), 'doors98-storyboard.json');

  const mediaLibrary = await enterDoorsGame('MEDIA LIBRARY', 'media-library', 'media-library');
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="media-library"] [data-library-status]')?.textContent || '')
      .endsWith('SAVED FILE DESCRIPTION(S) / NO FILE CONTENTS STORED.'));
  assert.equal(await mediaLibrary.locator('[data-library-files]').isEnabled(), true,
    'Media Library file import must not become interactive until its existing inventory has loaded.');
  await mediaLibrary.locator('[data-library-files]').setInputFiles({ name: 'local-note.txt', mimeType: 'text/plain', buffer: Buffer.from('private bytes stay local') });
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="media-library"] [data-library-status]')?.textContent || '').includes('1 FILE DESCRIPTION(S) ADDED'));
  assert.ok((await mediaLibrary.locator('[data-library-status]').textContent())?.startsWith('1 FILE DESCRIPTION(S) ADDED'));
  await mediaLibrary.locator('[data-library-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="media-library"] [data-library-status]')?.textContent || '').includes('INVENTORY SAVED'));
  const inventory = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'media-media-library');
  assert.equal(inventory.payload.length, 1);
  assert.equal(inventory.payload[0].fields.bytes, Buffer.byteLength('private bytes stay local'));
  assert.equal(Object.prototype.hasOwnProperty.call(inventory.payload[0].fields, 'content'), false);
  console.log('Doors98 Media Desk acceptance passed: opt-in Tone Studio, manual local audio, offline .eml drafts, transcript save/export, manual metronome, device-local voice phrase, sandboxed local PDF, no-autoplay video, local image editing, image board export, no-permission camera default, storyboard persistence and metadata-only media library.');

  // Oddities & Other: ten distinct native programs.
  const oracle = await enterDoorsGame('WINDOW ORACLE', 'window-oracle', 'window-oracle');
  await oracle.locator('[data-oracle-mode]').selectOption('split');
  assert.equal(await oracle.locator('[data-oracle-preview] .d98-oracle-pane').count(), 2);
  assert.match(await oracle.locator('[data-oracle-detail]').textContent(), /50% WIDTH/);
  assert.match(await oracle.locator('[data-oracle-status]').textContent(), /PREVIEW ONLY/);

  const minuteBureau = await enterDoorsGame('MINUTE BUREAU', 'minute-bureau', 'minute-bureau');
  await minuteBureau.locator('[data-minute-start]').fill('23:30');
  await minuteBureau.locator('[data-minute-end]').fill('01:15');
  await minuteBureau.locator('[data-minute-calculate]').click();
  assert.match(await minuteBureau.locator('[data-minute-result]').textContent(), /1 h 45 min/);
  assert.match(await minuteBureau.locator('[data-minute-result]').textContent(), /105/);

  const dreamPrinter = await enterDoorsGame('DREAM PRINTER', 'dream-printer', 'dream-printer');
  await dreamPrinter.locator('[data-dream-generate]').click();
  assert.match(await dreamPrinter.locator('[data-dream-output]').inputValue(), /DREAM SEED/);
  await dreamPrinter.locator('[data-dream-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="dream-printer"] [data-dream-status]')?.textContent || '').includes('SAVED LOCALLY'));
  const dreamArchive = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'oddities-dream-printer');
  assert.equal(Array.isArray(dreamArchive?.payload), true);
  assert.equal(dreamArchive.payload.length, 1);

  const lostProperty = await enterDoorsGame('LOST PROPERTY', 'lost-property', 'lost-property');
  await lostProperty.locator('[name="name"]').fill('Blue umbrella');
  await lostProperty.locator('[name="location"]').fill('Workshop entrance');
  await lostProperty.locator('[name="detail"]').fill('Wooden handle, small silver mark');
  await lostProperty.locator('form[data-lost-form] button[type="submit"]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="lost-property"] [data-lost-status]')?.textContent || '').includes('RECORDED LOCALLY'));
  assert.match(await lostProperty.locator('[data-lost-list]').textContent(), /Blue umbrella/);
  const lostItems = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'oddities-lost-property');
  assert.equal(lostItems.payload.length, 1);
  await lostProperty.locator('[data-lost-toggle]').click();
  assert.match(await lostProperty.locator('[data-lost-list]').textContent(), /RETURNED/);

  const signalPost = await enterDoorsGame('SIGNAL POST', 'signal-post', 'signal-post');
  await signalPost.locator('[name="title"]').fill('Workshop reminder');
  await signalPost.locator('[name="priority"]').selectOption('IMPORTANT');
  await signalPost.locator('[name="message"]').fill('Bring the repaired tape deck.');
  await signalPost.locator('form[data-signal-form] button[type="submit"]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="signal-post"] [data-signal-status]')?.textContent || '').includes('NOT TRANSMITTED'));
  assert.match(await signalPost.locator('[data-signal-list]').textContent(), /Bring the repaired tape deck/);
  const posts = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'oddities-signal-post');
  assert.equal(posts.payload.length, 1);

  const weatherLedger = await enterDoorsGame('FICTIONAL WEATHER LEDGER', 'weather-ledger', 'weather-ledger');
  await weatherLedger.locator('[data-weather-sky]').selectOption('PAPER SNOW');
  await weatherLedger.locator('[data-weather-temp]').fill('-4');
  await weatherLedger.locator('[data-weather-wind]').selectOption('GENTLE WEST');
  await weatherLedger.locator('[data-weather-note]').fill('The station lights glow softly.');
  await weatherLedger.locator('[data-weather-generate]').click();
  assert.match(await weatherLedger.locator('[data-weather-report]').textContent(), /PAPER SNOW/);
  assert.match(await weatherLedger.locator('[data-weather-report]').textContent(), /FICTIONAL WEATHER/);
  await weatherLedger.locator('[data-weather-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="weather-ledger"] [data-weather-status]')?.textContent || '').includes('SAVED LOCALLY'));
  const weatherRecords = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'oddities-weather-ledger');
  assert.equal(weatherRecords.payload.length, 1);

  const paperclip = await enterDoorsGame('PAPERCLIP THEATRE', 'paperclip-theatre', 'paperclip-theatre');
  await paperclip.locator('[data-paperclip-mode]').selectOption('parade');
  await paperclip.locator('[data-paperclip-start]').click();
  await page.waitForFunction(() => /ON STAGE|REDUCED MOTION/.test(
    document.querySelector('[data-native-program-view="paperclip-theatre"] [data-paperclip-status]')?.textContent || '',
  ));
  await paperclip.locator('[data-paperclip-stop]').click();
  assert.match(await paperclip.locator('[data-paperclip-status]').textContent(), /STOPPED|REDUCED MOTION/);

  const census = await enterDoorsGame('DOOR CENSUS', 'door-census', 'door-census');
  const censusCards = census.locator('[data-census-overview] .d98-census-card');
  assert.equal(await censusCards.count(), 3, 'Door Census must show catalogue, native and pending totals.');
  assert.equal((await censusCards.nth(0).textContent())?.replaceAll(' ', '').trim(), '186CATALOGUE');
  assert.equal((await censusCards.nth(1).textContent())?.replaceAll(' ', '').trim(), '186NATIVE2.1');
  assert.equal((await censusCards.nth(2).textContent())?.replaceAll(' ', '').trim(), '0PENDING');
  assert.equal(await census.locator('[data-census-groups] .d98-census-group').count(), 14,
    'Door Census must retain every catalogue group.');
  const gamesGroup = census.locator('[data-census-groups] .d98-census-group').filter({ hasText: 'GAMES' });
  assert.ok((await gamesGroup.textContent())?.includes('27 / 27 NATIVE'));
  await census.locator('[data-census-search]').fill('MOTH LIBRARY');
  assert.match(await census.locator('[data-census-list]').textContent(), /MOTH LIBRARY/);

  const lostFrequency = await enterDoorsGame('LOST FREQUENCY', 'lost-frequency', 'lost-frequency');
  await lostFrequency.locator('[data-frequency-value]').evaluate(input => {
    input.value = '880'; input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(await lostFrequency.locator('[data-frequency-report]').textContent(), /880 HZ/);
  await lostFrequency.locator('[data-frequency-scan]').click();
  assert.match(await lostFrequency.locator('[data-frequency-status]').textContent(), /SYNTHETIC SWEEP/);

  const mothLibrary = await enterDoorsGame('MOTH LIBRARY', 'moth-library', 'moth-library');
  await mothLibrary.locator('[data-moth-id="glass-orbit"]').click();
  assert.match(await mothLibrary.locator('[data-moth-detail]').textContent(), /Glass Orbit/);
  await mothLibrary.locator('[data-moth-note]').fill('Silver circles for a night poster.');
  await mothLibrary.locator('[data-moth-save]').click();
  await page.waitForFunction(() => (document.querySelector('[data-native-program-view="moth-library"] [data-moth-status]')?.textContent || '').includes('SAVED LOCALLY'));
  const mothRecords = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'oddities-moth-library');
  assert.equal(mothRecords.payload.length, 1);
  assert.equal(mothRecords.payload[0].fields.mothId, 'glass-orbit');

  console.log('Doors98 Oddities & Other acceptance passed: window layout preview, midnight duration arithmetic, generated and saved dream seed, found-item register, local bulletin, fictional weather ledger, reduced-motion paperclip theatre, 186-entry catalogue census, synthetic signal scope and fictional moth library.');

  // The full 17-program SYSTEM group uses the same native Doors98 host and owner-scoped storage.
  const systemProgramIds = [
    'settings', 'task-manager', 'program-manager', 'network-console', 'terminal', 'help',
    'defrag', 'archive-cabinet', 'registry-editor', 'print-queue', 'device-manager',
    'system-restore', 'passphrase-lab', 'cipher-room', 'password-studio',
    'system-dashboard', 'startup-manager',
  ];
  for (const id of systemProgramIds) {
    const view = page.locator('[data-native-program-view="' + id + '"]');
    assert.equal(await view.evaluate(element => element.hidden), true, id + ' must retain its hidden state before launch.');
    assert.equal(await view.isVisible(), false, id + ' must not be visually displayed before launch.');
  }
  const settings = await enterDoorsGame('CONTROL PANEL', 'settings', 'settings');
  assert.equal(await settings.evaluate(view => view.hidden), false);
  assert.equal(await settings.isVisible(), true);
  for (const id of systemProgramIds.filter(id => id !== 'settings')) {
    const view = page.locator('[data-native-program-view="' + id + '"]');
    assert.equal(await view.evaluate(element => element.hidden), true, id + ' must retain its hidden state while another SYSTEM program is active.');
    assert.equal(await view.isVisible(), false, id + ' must not visually overlap the active SYSTEM program.');
  }
  await settings.locator('[data-sys-density]').selectOption('compact');
  await settings.locator('[data-sys-motion]').selectOption('reduced');
  await settings.locator('[data-sys-contrast]').selectOption('high');
  await settings.locator('[data-sys-action="save-settings"]').click();
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="settings"] [data-sys-status]')?.textContent || '').includes('PREFERENCES SAVED'));
  let systemSettings = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'system-settings');
  assert.equal(systemSettings?.payload?.density, 'compact');
  assert.equal(systemSettings?.payload?.motion, 'reduced');
  assert.equal(systemSettings?.payload?.contrast, 'high');
  const savedWorkspacePreferences = await page.locator('[data-experience-root]').evaluate(root => ({
    density: root.dataset.doors98Density, motion: root.dataset.doors98Motion, contrast: root.dataset.doors98Contrast,
  }));
  assert.deepEqual(savedWorkspacePreferences, { density: 'compact', motion: 'reduced', contrast: 'high' });
  await settings.locator('[data-sys-action="reset-settings"]').click();
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="settings"] [data-sys-status]')?.textContent || '').includes('PANEL PREFERENCES RESET'));
  systemSettings = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'system-settings');
  assert.equal(systemSettings?.payload?.density, 'comfortable');
  assert.equal(systemSettings?.payload?.motion, 'normal');
  const resetWorkspacePreferences = await page.locator('[data-experience-root]').evaluate(root => ({
    density: root.dataset.doors98Density, motion: root.dataset.doors98Motion, contrast: root.dataset.doors98Contrast,
  }));
  assert.deepEqual(resetWorkspacePreferences, { density: 'comfortable', motion: 'normal', contrast: 'normal' });

  const taskManager = await enterDoorsGame('DOORS98 TASK MANAGER', 'task-manager', 'task-manager');
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="task-manager"] [data-sys-task-stats]')?.children.length || 0) >= 4);
  assert.ok(await taskManager.locator('[data-sys-task-stats] .d98-sys-card').count() >= 4);
  assert.match(await taskManager.locator('[data-sys-task-stats]').textContent(), /TASK-MANAGER/);
  await taskManager.locator('[data-sys-action="refresh-task"]').click();

  const programManager = await enterDoorsGame('PROGRAM MANAGER', 'program-manager', 'program-manager');
  await programManager.locator('[data-sys-program-search]').fill('CALCULATOR');
  await programManager.locator('[data-sys-launch="calculator"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="calculator"]')?.hidden === false);
  assert.equal(await page.locator('[data-native-program-view="calculator"]').isVisible(), true);

  const networkConsole = await enterDoorsGame('NETWORK CONSOLE', 'network-console', 'network-console');
  assert.match(await networkConsole.locator('[data-sys-network-stats]').textContent(), /BROWSER ONLINE HINT/);
  assert.match(await networkConsole.locator('[data-sys-network-stats]').textContent(), /SECURE CONTEXT/);
  await networkConsole.locator('[data-sys-action="refresh-network"]').click();

  const terminal = await enterDoorsGame('INDOS', 'terminal', 'terminal');
  await terminal.locator('[data-sys-terminal-input]').fill('HELP');
  await terminal.locator('[data-sys-terminal-form]').evaluate(form => form.requestSubmit());
  assert.match(await terminal.locator('[data-sys-terminal-log]').textContent(), /OPEN <native-program-id>/);
  await terminal.locator('[data-sys-terminal-input]').fill('OPEN CALCULATOR');
  await terminal.locator('[data-sys-terminal-form]').evaluate(form => form.requestSubmit());
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="calculator"]')?.hidden === false);

  const help = await enterDoorsGame('HELP', 'help', 'help');
  await help.locator('[data-sys-help-search]').fill('Key Ring');
  assert.ok(await help.locator('[data-sys-help-list] .d98-sys-row').count() >= 1);
  assert.match(await help.locator('[data-sys-help-list]').textContent(), /Portable Backup/);

  const defrag = await enterDoorsGame('DESKTOP ORGANIZER', 'defrag', 'defrag');
  await defrag.locator('[data-sys-action="scan-records"]').click();
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="defrag"] [data-sys-status]')?.textContent || '').includes('INDEX READY'));
  assert.match(await defrag.locator('[data-sys-status]').textContent(), /INDEX READY/);
  assert.ok(await defrag.locator('[data-sys-record-list] .d98-sys-row').count() >= 1);

  const archive = await enterDoorsGame('ARCHIVE CABINET', 'archive-cabinet', 'archive-cabinet');
  const archiveDownloadWait = page.waitForEvent('download');
  await archive.locator('[data-sys-action="export-archive"]').click();
  const archiveDownload = await archiveDownloadWait;
  assert.equal(archiveDownload.suggestedFilename(), 'doors98-record-archive.json');
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="archive-cabinet"] [data-sys-status]')?.textContent || '').includes('EXPORTED'));
  assert.match(await archive.locator('[data-sys-status]').textContent(), /EXPORTED/);

  const registry = await enterDoorsGame('REGISTRY EDITOR', 'registry-editor', 'registry-editor');
  await registry.locator('[data-sys-registry-search]').fill('calculator');
  await registry.locator('[data-sys-program="calculator"]').click();
  assert.match(await registry.locator('[data-sys-registry-detail]').textContent(), /NATIVE LAUNCH: YES/);
  assert.match(await registry.locator('[data-sys-registry-detail]').textContent(), /CALCULATOR/);
  await registry.locator('[data-sys-record="desktop-state"]').click();
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="registry-editor"] [data-sys-registry-detail]')?.textContent || '').includes('OWNER: dead-interface'));
  assert.match(await registry.locator('[data-sys-registry-detail]').textContent(), /OWNER: dead-interface/);
  assert.match(await registry.locator('[data-sys-registry-detail]').textContent(), /NAMESPACE: dead-interface\/desktop/);

  const printQueue = await enterDoorsGame('PRINT QUEUE', 'print-queue', 'print-queue');
  await printQueue.locator('[data-sys-print-name]').fill('acceptance-note.txt');
  await printQueue.locator('[data-sys-print-text]').fill('Doors98 print queue acceptance record.');
  await printQueue.locator('[data-sys-action="add-print"]').click();
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="print-queue"] [data-sys-status]')?.textContent || '').includes('JOB ADDED'));
  assert.match(await printQueue.locator('[data-sys-status]').textContent(), /ADDED/);
  assert.equal(await printQueue.locator('[data-sys-print-list] .d98-sys-row').count(), 1);
  const printDownloadWait = page.waitForEvent('download');
  await printQueue.locator('[data-sys-action="export-print"]').click();
  assert.equal((await printDownloadWait).suggestedFilename(), 'acceptance-note.txt');
  await printQueue.locator('[data-sys-action="remove-print"]').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-native-program-view="print-queue"] [data-sys-print-list]')?.children.length === 0);
  assert.equal(await printQueue.locator('[data-sys-print-list] .d98-sys-row').count(), 0);

  const deviceManager = await enterDoorsGame('DEVICE MANAGER', 'device-manager', 'device-manager');
  assert.ok(await deviceManager.locator('[data-sys-device-stats] .d98-sys-card').count() >= 6);
  assert.match(await deviceManager.locator('[data-sys-device-stats]').textContent(), /VIEWPORT/);
  await deviceManager.locator('[data-sys-action="refresh-device"]').click();

  const systemRestore = await enterDoorsGame('SYSTEM RESTORE', 'system-restore', 'system-restore');
  const restoreDownloadWait = page.waitForEvent('download');
  await systemRestore.locator('[data-sys-action="create-restore"]').click();
  const restoreDownload = await restoreDownloadWait;
  assert.equal(restoreDownload.suggestedFilename(), 'doors98-system-restore.json');
  const restorePath = await restoreDownload.path();
  assert.ok(restorePath, 'System Restore should create a readable local JSON snapshot.');
  const desktopStateBeforeRestore = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'desktop-state');
  assert.ok(desktopStateBeforeRestore, 'The fixture should have an existing desktop state record.');
  const restoreFixture = JSON.parse((await readFile(restorePath)).toString('utf8'));
  const protectedDesktopRecord = restoreFixture.records.find(record => record.id === 'desktop-state');
  assert.ok(protectedDesktopRecord, 'The archive should include the existing desktop state.');
  protectedDesktopRecord.payload = { overwriteAttempt: true };
  restoreFixture.records.push({ id: 'system-restore-fixture', schemaVersion: 1, payload: { value: 'recovered-missing-record' } });
  await systemRestore.locator('[data-sys-restore-file]').setInputFiles({
    name: 'doors98-system-restore-fixture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(restoreFixture)),
  });
  await page.waitForFunction(() => document.querySelector('[data-sys-restore-preview]')?.textContent?.includes('VALIDATED RECORDS') === true);
  assert.equal(await systemRestore.locator('[data-sys-action="apply-restore"]').isDisabled(), false,
    'System Restore should enable the explicit action when a validated record is missing.');
  await systemRestore.locator('[data-sys-action="apply-restore"]').click();
  assert.ok(confirmedDialogs.some(dialog =>
    dialog.type === 'confirm' && dialog.message.startsWith('Restore missing records from ')),
    'System Restore must require an explicit confirmation before applying the snapshot.');
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="system-restore"] [data-sys-status]')?.textContent || '').includes('RESTORE FINISHED'));
  const restoredFixtureRecord = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'system-restore-fixture');
  assert.deepEqual(restoredFixtureRecord?.payload, { value: 'recovered-missing-record' });
  const desktopStateAfterRestore = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'desktop-state');
  assert.deepEqual(desktopStateAfterRestore?.payload, desktopStateBeforeRestore.payload,
    'System Restore must not overwrite an existing record even when the archive contains a conflicting value.');

  const passphrase = await enterDoorsGame('PASSPHRASE LAB', 'passphrase-lab', 'passphrase-lab');
  await passphrase.locator('[data-sys-action="passphrase"]').click();
  const phrase = (await passphrase.locator('[data-sys-passphrase]').textContent()) || '';
  assert.equal(phrase.trim().split('-').length, 6);
  assert.equal(await passphrase.locator('[data-sys-action="copy-result"]').isEnabled(), true);

  const cipher = await enterDoorsGame('CIPHER ROOM', 'cipher-room', 'cipher-room');
  await cipher.locator('[data-sys-cipher-text]').fill('Abc xyz!');
  await cipher.locator('[data-sys-cipher-shift]').fill('3');
  await cipher.locator('[data-sys-action="cipher"]').click();
  assert.equal(await cipher.locator('[data-sys-cipher-result]').textContent(), 'Def abc!');
  await cipher.locator('[data-sys-cipher-direction]').selectOption('decode');
  await cipher.locator('[data-sys-cipher-text]').fill('Def abc!');
  await cipher.locator('[data-sys-action="cipher"]').click();
  assert.equal(await cipher.locator('[data-sys-cipher-result]').textContent(), 'Abc xyz!');

  const passwordStudio = await enterDoorsGame('PASSWORD STUDIO', 'password-studio', 'password-studio');
  await passwordStudio.locator('[data-sys-password-length]').fill('32');
  await passwordStudio.locator('[data-sys-action="password"]').click();
  const generatedPassword = (await passwordStudio.locator('[data-sys-password-result]').textContent()) || '';
  assert.equal(generatedPassword.length, 32);
  assert.match(generatedPassword, /[A-Z]/);
  assert.match(generatedPassword, /[a-z]/);
  assert.match(generatedPassword, /[0-9]/);
  assert.match(generatedPassword, /[^A-Za-z0-9]/);

  const dashboard = await enterDoorsGame('SYSTEM DASHBOARD', 'system-dashboard', 'system-dashboard');
  await page.waitForFunction(() =>
    (document.querySelector('[data-native-program-view="system-dashboard"] [data-sys-dashboard-stats]')?.children.length || 0) >= 8);
  assert.ok(await dashboard.locator('[data-sys-dashboard-stats] .d98-sys-card').count() >= 8);
  assert.match(await dashboard.locator('[data-sys-dashboard-stats]').textContent(), /186/);
  await dashboard.locator('[data-sys-action="refresh-dashboard"]').click();

  const startup = await enterDoorsGame('STARTUP MANAGER', 'startup-manager', 'startup-manager');
  await startup.locator('[data-sys-startup-search]').fill('CALCULATOR');
  await startup.locator('[data-sys-favorite="calculator"]').click();
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-native-program-view="startup-manager"] [data-sys-favorite="calculator"]');
    return button?.closest('.d98-sys-row')?.textContent?.includes('PINNED QUICK-LAUNCH SHORTCUT') === true;
  });
  let startupProfile = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'system-startup-profile');
  assert.ok(startupProfile?.payload?.favorites?.includes('calculator'));
  await startup.locator('[data-sys-favorite="calculator"]').click();
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-native-program-view="startup-manager"] [data-sys-favorite="calculator"]');
    return button?.closest('.d98-sys-row')?.textContent?.includes('NOT PINNED') === true;
  });
  startupProfile = await readRecord(page, 'dead-interface', 'dead-interface/desktop', 'system-startup-profile');
  assert.equal(startupProfile?.payload?.favorites?.includes('calculator'), false);
  await startup.locator('[data-sys-launch="calculator"]').click();
  await page.waitForFunction(() => document.querySelector('[data-native-program-view="calculator"]')?.hidden === false);
  const startupForDownloads = await enterDoorsGame('STARTUP MANAGER', 'startup-manager', 'startup-manager');
  await startupForDownloads.locator('[data-sys-startup-search]').fill('DOWNLOADS ROOM');
  await startupForDownloads.locator('[data-sys-launch="downloads-room"]').click();
  await page.waitForFunction(() => document.querySelector('[data-doors98-downloads-panel]')?.hidden === false);

  console.log('Doors98 SYSTEM batch acceptance passed: all 17 native programs, settings persistence, catalogue-safe launch, browser-only diagnostics, allowlisted terminal, help search, record index, JSON archive, read-only registry, local print queue, device report, missing-only restore, cryptographic passphrases/passwords, educational cipher, dashboard and startup shortcuts.');


  const pasteboard = await enterDoorsGame('CURIOID PASTEBOARD', 'clipboard-vault', 'clipboard-vault');
  await pasteboard.locator('[data-final-field="title"]').fill('Signal note');
  await pasteboard.locator('[data-final-field="body"]').fill('A private local clipboard note.');
  await pasteboard.locator('[data-final-form] button[type="submit"]').click();
  await pasteboard.locator('[data-final-list] strong').filter({ hasText: 'Signal note' }).waitFor();

  const slideStudio = await enterDoorsGame('SLIDE STUDIO', 'slide-studio', 'slide-studio');
  await slideStudio.locator('[data-final-field="title"]').fill('First slide');
  await slideStudio.locator('[data-final-field="body"]').fill('One clear idea.');
  await slideStudio.locator('[data-final-form] button[type="submit"]').click();
  await slideStudio.locator('[data-final-slide-preview]').filter({ hasText: 'First slide' }).waitFor();

  const formStudio = await enterDoorsGame('FORM STUDIO', 'form-studio', 'form-studio');
  await formStudio.locator('[data-final-field="field-name"]').fill('email');
  await formStudio.locator('[data-final-field="required"]').check();
  await formStudio.locator('[data-final-form] button[type="submit"]').click();
  await formStudio.locator('[data-final-field="sample"]').fill('{}');
  await formStudio.locator('[data-final-action="validate"]').click();
  await formStudio.locator('[data-final-form-result]').filter({ hasText: 'MISSING REQUIRED FIELDS' }).waitFor();

  const webRoom = await enterDoorsGame('BROWSER ROOM', 'web-room', 'web-room');
  await webRoom.locator('[data-final-field="title"]').fill('CURIOID');
  await webRoom.locator('[data-final-field="url"]').fill('https://example.com/reference');
  await webRoom.locator('[data-final-form] button[type="submit"]').click();
  await webRoom.locator('[data-final-list] p').filter({ hasText: 'https://example.com/reference' }).waitFor();

  const languageStudio = await enterDoorsGame('LANGUAGE STUDIO', 'language-studio', 'language-studio');
  await languageStudio.locator('[data-final-field="language"]').fill('Spanish');
  await languageStudio.locator('[data-final-field="phrase"]').fill('Good morning');
  await languageStudio.locator('[data-final-field="answer"]').fill('Buenos días');
  await languageStudio.locator('[data-final-form] button[type="submit"]').click();
  await languageStudio.locator('[data-final-list] p').filter({ hasText: 'TRANSLATION HIDDEN' }).waitFor();
  await languageStudio.locator('[data-final-list] [data-final-item-action="reveal"]').click();
  await languageStudio.locator('[data-final-list] p').filter({ hasText: 'Buenos días' }).waitFor();

  const timeTracker = await enterDoorsGame('TIME TRACKER', 'time-tracker', 'time-tracker');
  await timeTracker.locator('[data-final-field="project"]').fill('Migration');
  await timeTracker.locator('[data-final-field="task"]').fill('Browser acceptance');
  await timeTracker.locator('[data-final-action="start"]').click();
  await timeTracker.locator('[data-final-action="stop"]').click();
  await timeTracker.locator('[data-final-list] strong').filter({ hasText: 'Migration' }).waitFor();

  const invoicePress = await enterDoorsGame('INVOICE PRESS', 'invoice-studio', 'invoice-studio');
  await invoicePress.locator('[data-final-field="merchant"]').fill('Workshop');
  await invoicePress.locator('[data-final-field="description"]').fill('Design service');
  await invoicePress.locator('[data-final-field="quantity"]').fill('2');
  await invoicePress.locator('[data-final-field="unit-price"]').fill('4.50');
  await invoicePress.locator('[data-final-field="tax"]').fill('20');
  await invoicePress.locator('[data-final-form] button[type="submit"]').click();
  await invoicePress.locator('[data-final-list] p').filter({ hasText: 'QTY 2' }).waitFor();

  const habitGrid = await enterDoorsGame('HABIT GRID', 'habit-grid', 'habit-grid');
  await habitGrid.locator('[data-final-field="habit"]').fill('Read');
  await habitGrid.locator('[data-final-form] button[type="submit"]').click();
  await habitGrid.locator('[data-final-list] [data-final-item-action="toggle"]').click();
  await habitGrid.locator('[data-final-list] button').filter({ hasText: 'MARK OPEN' }).waitFor();

  const journal = await enterDoorsGame('DAILY JOURNAL', 'daily-journal', 'daily-journal');
  await journal.locator('[data-final-field="title"]').fill('Today');
  await journal.locator('[data-final-field="body"]').fill('A journal entry saved locally.');
  await journal.locator('[data-final-form] button[type="submit"]').click();
  await journal.locator('[data-final-list] p').filter({ hasText: 'A journal entry saved locally.' }).waitFor();

  const shopping = await enterDoorsGame('SHOPPING LIST', 'shopping-list', 'shopping-list');
  await shopping.locator('[data-final-field="item"]').fill('Olive oil');
  await shopping.locator('[data-final-field="quantity"]').fill('1 bottle');
  await shopping.locator('[data-final-form] button[type="submit"]').click();
  await shopping.locator('[data-final-list] [data-final-item-action="toggle"]').click();
  await shopping.locator('[data-final-list] button').filter({ hasText: 'MARK OPEN' }).waitFor();

  const colourStudio = await enterDoorsGame('COLOUR STUDIO', 'colour-studio', 'colour-studio');
  await colourStudio.locator('[data-final-field="colour"]').evaluate(element => { element.value = '#2d7654'; element.dispatchEvent(new Event('input', { bubbles: true })); });
  await colourStudio.locator('[data-final-action="add-colour"]').click();
  await colourStudio.locator('[data-final-list] strong').filter({ hasText: '#2D7654' }).waitFor();
  assert.ok((await colourStudio.locator('[data-final-colour-output]').textContent()).includes('--palette-1'));
  const cssDownloadWait = page.waitForEvent('download');
  await colourStudio.locator('[data-final-action="export-css"]').click();
  assert.equal((await cssDownloadWait).suggestedFilename(), 'doors98-colour-palette.css');

  const pixelStudio = await enterDoorsGame('PIXEL STUDIO', 'pixel-studio', 'pixel-studio');
  await pixelStudio.locator('[data-final-field="colour"]').evaluate(element => { element.value = '#ff3366'; element.dispatchEvent(new Event('input', { bubbles: true })); });
  await pixelStudio.locator('[data-final-pixel="0"]').click();
  await pixelStudio.locator('[data-final-action="save-pixels"]').click();
  assert.equal(await pixelStudio.locator('[data-final-pixel="0"]').evaluate(element => element.style.backgroundColor), 'rgb(255, 51, 102)');

  const svgWorkshop = await enterDoorsGame('SVG WORKSHOP', 'svg-workshop', 'svg-workshop');
  await svgWorkshop.locator('[data-final-field="shape"]').selectOption('circle');
  await svgWorkshop.locator('[data-final-field="label"]').fill('Circle');
  await svgWorkshop.locator('[data-final-form] button[type="submit"]').click();
  assert.equal(await svgWorkshop.locator('[data-final-svg-preview] svg circle').count(), 1);
  const svgDownloadWait = page.waitForEvent('download');
  await svgWorkshop.locator('[data-final-action="export-svg"]').click();
  assert.equal((await svgDownloadWait).suggestedFilename(), 'doors98-svg-art.svg');

  const mindMap = await enterDoorsGame('MIND MAP', 'mind-map', 'mind-map');
  await mindMap.locator('[data-final-field="label"]').fill('Root idea');
  await mindMap.locator('[data-final-form] button[type="submit"]').click();
  await mindMap.locator('[data-final-field="parent"]').selectOption({ label: 'Root idea' });
  await mindMap.locator('[data-final-field="label"]').fill('Child idea');
  await mindMap.locator('[data-final-form] button[type="submit"]').click();
  assert.equal(await mindMap.locator('[data-final-map-preview] svg rect').count(), 2);

  console.log('Doors98 final batch acceptance passed: Pasteboard, Slide Studio, Form Studio, Browser Room, Language Studio, Time Tracker, Invoice Press, Habit Grid, Daily Journal, Shopping List, Colour Studio, Pixel Studio, SVG Workshop and Mind Map.');

  assert.deepEqual(pageErrors, [], 'Doors98/Sandbox acceptance raised uncaught browser errors.');

  console.log('Doors98/Sandbox browser acceptance passed: hosted mount, opaque preview, distinct owners, saved workspaces, optional Field Notes lifecycle, native Snake, Number Merge, Memory Match, Lights Out, Tic-Tac-Toe, Room Code, Simon Sequence, Reaction Test, Whack-a-Mole, Connect Four, Word Guess, Math Rush, Window Pairs, Room Sweep, Twin Paddle, Wall Sweep, Minefield, Sliding Puzzle, Maze Runner, Pyramid Solitaire, Block Stack, Flappy Bell, Match Three, Night Patrol, Orbital Cleanup, Doodle Hop, Bubble Pop, Base64 Lab, URL Toolkit, Text Analyzer, Date Calculator, HTML Entity Tool, ASCII Studio, Password Generator, Colour Palette, Contrast Checker and CSV Cleaner, Image Metadata, File Splitter, CSV Analyzer, Image Compressor, File Converter, Scientific Calculator, Colour Vision Lab, Backup Verifier, Clipboard Bridge and Keyboard Map round-trips. Pendulum Lab, Orbit Desk, Spectral Bench, Molecule Registry, Cellular Desk, Probability Desk, Signal Scope, Room Weather Simulator, Afterimage Lab, Format Bench, Checksum Lab, Chart Room and all 17 SYSTEM programs, seven Workbench tools, seven Rooms & Signals programs, ten Oddities & Other programs, thirteen Media Desk programs and all fourteen final Work Tools / Image Room / Creative Tools.');
  await context.close();
} catch (error) {
  console.error(`Doors98/Sandbox browser verification failed.\n${serverOutput}`);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    try {
      if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGTERM');
      else server.kill('SIGTERM');
    } catch { /* process may already be stopped */ }
    const exited = await Promise.race([
      new Promise(resolve => server.once('exit', () => resolve(true))),
      delay(5000).then(() => false),
    ]);
    if (!exited && server.exitCode === null) {
      try {
        if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGKILL');
        else server.kill('SIGKILL');
      } catch { /* best-effort cleanup */ }
    }
  }
}
