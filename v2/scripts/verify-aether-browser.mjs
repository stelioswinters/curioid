import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4359;
const baseUrl = 'http://127.0.0.1:' + port + '/curioid/apps/aether/';
const astroBin = process.platform === 'win32' ? 'node_modules/.bin/astro.cmd' : 'node_modules/.bin/astro';
const server = spawn(astroBin, ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: process.platform !== 'win32',
  shell: process.platform === 'win32',
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
let browser;

async function waitForAether(page) {
  await page.waitForFunction(() => {
    const host = document.querySelector('[data-aether-host]');
    return host?.dataset.aetherReady === 'true' || host?.dataset.aetherReady === 'false';
  }, null, { timeout: 30000 });
  return page.evaluate(() => ({
    hostState: document.querySelector('[data-aether-host]')?.dataset.aetherReady || 'unset',
    rootState: document.querySelector('[data-aether]')?.dataset.curioidAetherInitState || 'unset',
    rootError: document.querySelector('[data-aether]')?.dataset.curioidAetherInitError || '',
    status: document.querySelector('[data-aether-host-status]')?.textContent || '',
    adapterOwner: window.CurioidAetherLocalAdapter?.ownerExperienceId || '',
  }));
}

async function openVault(context, errors = []) {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Aether standalone route did not return HTTP 200.');
  const state = await waitForAether(page);
  assert.equal(state.hostState, 'true', 'Aether host did not report readiness: ' + JSON.stringify(state));
  assert.equal(state.rootState, 'ready', 'Original Aether binder did not finish initialization: ' + JSON.stringify(state));
  assert.equal(state.adapterOwner, 'aether-os', 'Aether did not register its stable Kernel adapter.');
  return page;
}

async function readDatabase(page, selectedWorkspaceId = '') {
  return page.evaluate(async selectedId => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('aether-os-local-v1');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open Aether IndexedDB.'));
    });
    try {
      const readStore = name => new Promise((resolve, reject) => {
        const transaction = db.transaction(name, 'readonly');
        const request = transaction.objectStore(name).getAll();
        let rows = [];
        request.onsuccess = () => { rows = request.result || []; };
        request.onerror = () => reject(request.error || new Error('Could not read Aether ' + name + '.'));
        transaction.oncomplete = () => resolve(rows);
        transaction.onerror = () => reject(transaction.error || new Error('Aether ' + name + ' read transaction failed.'));
        transaction.onabort = () => reject(transaction.error || new Error('Aether ' + name + ' read transaction was aborted.'));
      });
      const [workspaces, assets] = await Promise.all([readStore('workspaces'), readStore('assets')]);
      const workspace = selectedId
        ? workspaces.find(item => item.id === selectedId)
        : workspaces.find(item => item.nodes?.some(node => node.fileName === 'aether-acceptance.txt'));
      const note = workspace?.nodes?.find(node => node.title === 'Aether 2.1 recovery acceptance');
      const file = workspace?.nodes?.find(node => node.fileName === 'aether-acceptance.txt');
      const asset = file?.asset ? assets.find(item => item.id === file.asset.id) : null;
      let attachmentText = '';
      if (file?.asset?.storage === 'OPFS') {
        const root = await navigator.storage.getDirectory();
        const directory = await root.getDirectoryHandle('aether-assets-v1');
        const handle = await directory.getFileHandle(file.asset.id + '.bin');
        attachmentText = await (await handle.getFile()).text();
      } else if (asset?.blob instanceof Blob) {
        attachmentText = await asset.blob.text();
      }
      const fallbackRaw = localStorage.getItem('aether-os-workspace-index-v1');
      return {
        database: db.name,
        databaseVersion: db.version,
        knownDatabases: await indexedDB.databases().catch(() => []),
        fallbackRaw: fallbackRaw ? fallbackRaw.slice(0, 12000) : null,
        stores: [...db.objectStoreNames],
        workspaceCount: workspaces.length,
        allWorkspaces: workspaces.map(item => ({
          id: item.id, name: item.name, revision: item.revision,
          nodes: (item.nodes || []).map(node => ({
            id: node.id, type: node.type, title: node.title,
            content: node.content, fileName: node.fileName,
            asset: node.asset ? { id: node.asset.id, storage: node.asset.storage, size: node.asset.size } : null,
          })),
        })),
        workspaceId: workspace?.id || '',
        nodeCount: workspace?.nodes?.length || 0,
        noteContent: note?.content || '',
      noteRecord: note ? { id: note.id, type: note.type, title: note.title, content: note.content } : null,
      nodes: workspace?.nodes?.map(node => ({ type: node.type, title: node.title, content: node.content, fileName: node.fileName })) || [],
        fileName: file?.fileName || '',
        attachmentStorage: file?.asset?.storage || '',
        attachmentText,
        assetRecordFound: Boolean(asset),
      };
    } finally {
      db.close();
    }
  }, selectedWorkspaceId);
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Astro dev server exited early.\\n' + serverOutput);
    try {
      const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1000) });
      if (response.ok) { ready = true; break; }
    } catch { /* server is still starting */ }
    await delay(500);
  }
  if (!ready) throw new Error('Aether Astro dev server did not become ready.\\n' + serverOutput);

  browser = await chromium.launch({ headless: true });
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, acceptDownloads: true });
  const page = await openVault(context, errors);
  assert.equal(await page.locator('[data-a-stage]').count(), 1, 'Aether canvas stage is missing.');

  await page.locator('[data-a-add-note]').first().click();
  await page.locator('[data-a-new-title]').fill('Aether 2.1 recovery acceptance');
  await page.locator('[data-a-new-content]').fill('A private note must survive local save, export, import and browser restart.');
  await page.locator('[data-a-new-tags]').fill('aether, 2.1, recovery');
  await page.locator('[data-a-node-form] button[type="submit"]').click();
  await page.locator('.aether-node-note').waitFor({ state: 'visible' });
  assert.ok((await page.locator('[data-a-node-content]').inputValue()).includes('survive local save'), 'New note content was not reflected in the Aether inspector.');

  const attachmentText = 'CURIOID AETHER ATTACHMENT RECOVERY 2.1';
  await page.locator('[data-a-files]').setInputFiles({
    name: 'aether-acceptance.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(attachmentText),
  });
  await page.locator('.aether-node-file').waitFor({ state: 'visible' });
  const committedSnapshot = await page.evaluate(async () => {
    const deadline = Date.now() + 20000;
    let lastRows = [];
    while (Date.now() < deadline) {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('aether-os-local-v1', 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Could not open Aether IndexedDB.'));
      });
      try {
        lastRows = await new Promise((resolve, reject) => {
          const transaction = db.transaction('workspaces', 'readonly');
          const request = transaction.objectStore('workspaces').getAll();
          let rows = [];
          request.onsuccess = () => { rows = request.result || []; };
          request.onerror = () => reject(request.error || new Error('Could not read Aether workspaces.'));
          transaction.oncomplete = () => resolve(rows);
          transaction.onerror = () => reject(transaction.error || new Error('Aether workspace read failed.'));
          transaction.onabort = () => reject(transaction.error || new Error('Aether workspace read was aborted.'));
        });
        const matched = lastRows.find(workspace =>
          workspace.nodes?.some(node => node.title === 'Aether 2.1 recovery acceptance' && node.content?.includes('survive local save')) &&
          workspace.nodes?.some(node => node.fileName === 'aether-acceptance.txt'));
        if (matched) {
          return {
            databaseVersion: db.version,
            workspace: {
              id: matched.id, revision: matched.revision, name: matched.name,
              nodes: matched.nodes.map(node => ({
                id: node.id, type: node.type, title: node.title,
                content: node.content, fileName: node.fileName,
                asset: node.asset ? { id: node.asset.id, storage: node.asset.storage, size: node.asset.size } : null,
              })),
            },
            fallbackRaw: localStorage.getItem('aether-os-workspace-index-v1'),
            uiStatus: document.querySelector('[data-a-status]')?.textContent || '',
            rootState: document.querySelector('[data-aether]')?.dataset.curioidAetherInitState || '',
          };
        }
      } finally {
        db.close();
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return {
      timedOut: true,
      workspaces: lastRows.map(workspace => ({
        id: workspace.id, revision: workspace.revision, name: workspace.name,
        nodes: (workspace.nodes || []).map(node => ({
          type: node.type, title: node.title, content: node.content, fileName: node.fileName,
        })),
      })),
      fallbackRaw: localStorage.getItem('aether-os-workspace-index-v1'),
      uiStatus: document.querySelector('[data-a-status]')?.textContent || '',
      rootState: document.querySelector('[data-aether]')?.dataset.curioidAetherInitState || '',
    };
  });
  assert.equal(committedSnapshot.timedOut, undefined, 'Aether never committed the note and attachment into one workspace: ' + JSON.stringify(committedSnapshot));
  const original = await readDatabase(page);
  original.commitSnapshot = committedSnapshot;
  original.liveUi = await page.evaluate(() => ({
    status: document.querySelector('[data-a-status]')?.textContent || '',
    nodeTitles: [...document.querySelectorAll('.aether-node-title')].map(node => node.textContent),
    contentValue: document.querySelector('[data-a-node-content]')?.value || '',
    rootState: document.querySelector('[data-aether]')?.dataset.curioidAetherInitState || '',
  }));
  assert.equal(original.database, 'aether-os-local-v1');
  assert.ok(original.stores.includes('workspaces') && original.stores.includes('assets'));
  assert.ok(original.noteContent.includes('survive local save'), 'Saved note content is missing: ' + JSON.stringify(original));
  assert.equal(original.fileName, 'aether-acceptance.txt');
  assert.equal(original.attachmentText, attachmentText, 'Original attachment bytes did not round-trip through the local vault.');
  assert.ok(['OPFS', 'IndexedDB'].includes(original.attachmentStorage), 'Attachment has no recognized local storage owner.');
  if (await page.evaluate(() => Boolean(navigator.storage?.getDirectory))) {
    assert.equal(original.attachmentStorage, 'OPFS', 'Aether did not use OPFS when the browser exposed it.');
  }

  const adapter = await page.evaluate(() => window.CurioidAetherLocalAdapter?.exportData?.());
  assert.equal(adapter?.[0]?.type, 'aether/knowledge-collection', 'Aether Kernel adapter export contract is missing.');
  assert.equal(adapter?.[0]?.metadata?.attachmentsEmbedded, false, 'Kernel metadata-only export must not pretend local attachment bytes were transferred.');

  await page.locator('[data-a-share]').first().click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-a-export-with-attachments]').click(),
  ]);
  assert.match(download.suggestedFilename(), /\.aether$/i, 'Aether export did not create a portable .aether file.');
  const backupPath = await download.path();
  assert.ok(backupPath, 'Aether export did not produce a readable file.');
  const backupText = await readFile(backupPath, 'utf8');
  const backup = JSON.parse(backupText);
  assert.equal(backup.format, 'Aether Reality');
  assert.equal(backup.version, 1);
  const portableFile = backup.workspace.nodes.find(node => node.fileName === 'aether-acceptance.txt');
  assert.equal(portableFile?.asset?.embedded, true, 'Portable Aether export omitted its small attachment.');
  assert.equal(Buffer.from(portableFile.asset.data, 'base64').toString('utf8'), attachmentText);

  // The export dialog is modal; close it before interacting with the imported workspace.
  await page.locator('[data-a-share-close]').click();
  await page.locator('[data-a-share-dialog]').waitFor({ state: 'hidden' });

  await page.locator('[data-a-import]').setInputFiles({
    name: 'aether-recovery.aether',
    mimeType: 'application/json',
    buffer: Buffer.from(backupText),
  });
  await page.waitForFunction(() => {
    const select = document.querySelector('[data-a-workspace-select]');
    return Number(select?.options?.length) >= 2 &&
      document.querySelectorAll('.aether-node-note').length === 1 &&
      document.querySelectorAll('.aether-node-file').length === 1;
  }, null, { timeout: 15000 });

  const importedId = await page.locator('[data-a-workspace-select]').inputValue();
  const imported = await readDatabase(page, importedId);
  assert.notEqual(imported.workspaceId, '', 'Imported workspace was not stored.');
  assert.ok(imported.workspaceCount >= 2, 'Import did not create a separate workspace.');
  assert.ok(imported.noteContent.includes('survive local save'));
  assert.equal(imported.fileName, 'aether-acceptance.txt');
  assert.equal(imported.attachmentText, attachmentText, 'Imported attachment bytes could not be recovered from OPFS/IndexedDB.');
  assert.equal(imported.assetRecordFound, true, 'Imported attachment metadata was not persisted.');

  const detachedPack = JSON.parse(JSON.stringify(backup));
  const detachedFile = detachedPack.workspace.nodes.find(node => node.fileName === 'aether-acceptance.txt');
  assert.ok(detachedFile?.asset, 'The detached-copy test needs the original attachment metadata.');
  detachedFile.asset.embedded = false;
  delete detachedFile.asset.data;
  await page.locator('[data-a-import]').setInputFiles({
    name: 'aether-metadata-only.aether',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(detachedPack)),
  });
  await page.waitForFunction(() => Number(document.querySelector('[data-a-workspace-select]')?.options?.length) >= 3);
  await page.waitForFunction(() => (document.querySelector('[data-a-status]')?.textContent || '').toLowerCase().includes('workspace imported'));
  const detachedWorkspaceId = await page.locator('[data-a-workspace-select]').inputValue();
  const detachedBefore = await readDatabase(page, detachedWorkspaceId);
  const detachedRecord = detachedBefore.allWorkspaces.find(item => item.id === detachedWorkspaceId);
  const detachedNode = detachedRecord?.nodes.find(node => node.fileName === 'aether-acceptance.txt');
  assert.ok(detachedNode, 'The metadata-only import did not preserve its original file node.');
  assert.equal(detachedNode.asset, null, 'The metadata-only file node must not point to unavailable attachment bytes.');
  await page.locator('.aether-node[data-node-id="' + detachedNode.id + '"] .aether-node-title').click();
  await page.locator('[data-a-relink-trigger]').waitFor({ state: 'visible' });
  const replacementText = 'CURIOID AETHER ATTACHMENT RECONNECTED IN PLACE';
  await page.locator('[data-a-relink-file]').setInputFiles({
    name: 'aether-acceptance.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(replacementText),
  });
  await page.waitForFunction(() => (document.querySelector('[data-a-status]')?.textContent || '').toLowerCase().includes('reconnected'));
  const detachedAfter = await readDatabase(page, detachedWorkspaceId);
  const detachedAfterNode = detachedAfter.allWorkspaces.find(item => item.id === detachedWorkspaceId)?.nodes.find(node => node.fileName === 'aether-acceptance.txt');
  assert.equal(detachedAfterNode?.id, detachedNode.id, 'Reconnecting a file must preserve the existing node ID.');
  assert.ok(['OPFS', 'IndexedDB'].includes(detachedAfterNode?.asset?.storage), 'The reconnected file must have a recognized storage owner.');
  assert.equal(detachedAfter.attachmentText, replacementText, 'Replacement attachment bytes did not round-trip.');
  assert.equal(detachedAfter.assetRecordFound, true, 'Reconnected attachment metadata was not persisted.');
  assert.equal(detachedAfterNode.content.includes('[Attachment was not included in this transfer;'), false, 'The detached marker must clear after a successful reconnect.');
  const earlierImport = await readDatabase(page, importedId);
  assert.equal(earlierImport.attachmentText, attachmentText, 'Reconnecting a detached copy modified the earlier imported attachment.');

  await page.reload({ waitUntil: 'domcontentloaded' });
  const reloaded = await waitForAether(page);
  assert.equal(reloaded.hostState, 'true', 'Aether did not recover its vault after browser reload.');
  assert.ok(await page.locator('.aether-node-note').count() >= 1, 'Aether note did not survive reload.');
  assert.ok(await page.locator('.aether-node-file').count() >= 1, 'Aether file node did not survive reload.');
  const relinkAfterReload = await readDatabase(page, detachedWorkspaceId);
  assert.equal(relinkAfterReload.attachmentText, replacementText, 'The reconnected attachment did not survive browser reload.');
  await page.locator('.aether-node-title').first().click();
  await page.keyboard.press('Control+k');
  assert.equal(await page.locator('[data-a-search]').evaluate(element => element === document.activeElement),
    true, 'Aether keyboard search shortcut did not focus the search field.');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const mobile = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }));
  assert.ok(mobile.document <= mobile.viewport + 2, 'Aether page overflows horizontally on a phone: ' + JSON.stringify(mobile));
  assert.equal(mobile.reducedMotion, true, 'Aether reduced-motion test preference was not applied.');
  assert.deepEqual(errors, [], 'Aether browser errors: ' + errors.join('\\n'));
  await context.close();

  // Legacy localStorage arrays are copied only into an empty IndexedDB vault.
  const legacyContext = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const legacyRecord = {
    id: 'a_legacy_abcdef',
    revision: 3,
    name: 'Legacy Aether workspace',
    nodes: [{
      id: 'a_note_abcdef', type: 'note', title: 'Aether 2.1 recovery acceptance',
      content: 'This localStorage record must be migrated without replacement.',
      tags: ['legacy'], x: 140, y: 160, fileName: '', size: 0, mime: '',
      asset: null, done: false, created: Date.now(),
    }],
    edges: [], view: { x: 0, y: 0, scale: 1 }, updated: Date.now(),
  };
  await legacyContext.addInitScript(record => {
    const raw = JSON.stringify([record]);
    localStorage.setItem('aether-os-workspace-index-v1', raw);
    window.__aetherLegacyRaw = raw;
  }, legacyRecord);
  const legacyPage = await openVault(legacyContext, errors);
  const legacyRaw = await legacyPage.evaluate(() => window.__aetherLegacyRaw);
  const migratedLegacy = await readDatabase(legacyPage, 'a_legacy_abcdef');
  assert.equal(migratedLegacy.workspaceCount, 1, 'Legacy workspace migration must restore exactly one workspace.');
  assert.equal(migratedLegacy.workspaceId, 'a_legacy_abcdef');
  assert.equal(migratedLegacy.noteContent, 'This localStorage record must be migrated without replacement.');
  assert.equal(await legacyPage.evaluate(() => localStorage.getItem('aether-os-workspace-index-v1')), legacyRaw,
    'Legacy localStorage bytes must remain unchanged after the IndexedDB copy.');
  await legacyPage.reload({ waitUntil: 'domcontentloaded' });
  const legacyReloaded = await waitForAether(legacyPage);
  assert.equal(legacyReloaded.hostState, 'true', 'The migrated legacy vault did not reopen.');
  const migratedAgain = await readDatabase(legacyPage, 'a_legacy_abcdef');
  assert.equal(migratedAgain.workspaceCount, 1, 'Legacy migration must not duplicate records on reload.');
  assert.equal(migratedAgain.noteContent, 'This localStorage record must be migrated without replacement.');
  assert.equal(await legacyPage.evaluate(() => localStorage.getItem('aether-os-workspace-index-v1')), legacyRaw,
    'Reload must not rewrite the original legacy browser snapshot.');
  await legacyContext.close();
  assert.deepEqual(errors, [], 'Aether legacy recovery browser errors: ' + errors.join('\\n'));

  // A malformed pre-existing vault must fail closed instead of being replaced.
  const recoveryContext = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const recoveryPage = await openVault(recoveryContext);
  await recoveryPage.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('aether-os-local-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('workspaces', 'readwrite');
        const store = transaction.objectStore('workspaces');
        store.clear();
        store.put({ id: 'corrupt-workspace', nodes: 'not-an-array' });
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error || new Error('Could not seed corrupt Aether test record.'));
      });
    } finally { db.close(); }
  });
  await recoveryPage.reload({ waitUntil: 'domcontentloaded' });
  const recovery = await waitForAether(recoveryPage);
  assert.equal(recovery.hostState, 'false', 'Aether accepted an invalid pre-existing workspace vault.');
  assert.match(recovery.status, /could not open safely|recovery/i, 'Aether did not present a recovery state.');
  const preserved = await recoveryPage.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('aether-os-local-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction('workspaces', 'readonly').objectStore('workspaces').getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  });
  assert.deepEqual(preserved, [{ id: 'corrupt-workspace', nodes: 'not-an-array' }],
    'Aether silently replaced or modified a corrupt pre-existing vault.');
  await recoveryContext.close();

  console.log('Aether 2.1 Chromium acceptance passed: original vault owner, legacy localStorage migration without source mutation, IndexedDB persistence, OPFS attachment bytes, portable .aether export/import, in-place attachment reconnect with stable node identity, reload, keyboard search, mobile/reduced-motion rendering and fail-closed corrupt-vault recovery.');
} catch (error) {
  console.error('Aether browser verification failed.\\n' + serverOutput);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    try {
      if (process.platform !== 'win32' && server.pid) process.kill(-server.pid, 'SIGTERM');
      else server.kill('SIGTERM');
    } catch { /* process group may already have exited */ }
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
