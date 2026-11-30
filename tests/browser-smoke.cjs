'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const BASE = 'http://127.0.0.1:4173';
const PROJECT_TIMEOUT = 25000;
const RUN_TIMEOUT = 20 * 60 * 1000;

(async () => {
  let browser = null;
  let activePage = null;
  let phase = 'starting Chromium';
  const startedAt = Date.now();
  const failures = [];
  const actionInventory = [];
  let allowOneIntentionalFoodModuleFailure = false;
  let intentionalFoodModuleFailureUrl = '';
  const watchdog = setTimeout(() => {
    const message = `Browser smoke exceeded ${Math.round(RUN_TIMEOUT / 60000)} minutes during: ${phase}`;
    console.error(message);
    try { fs.writeFileSync('/tmp/curioid-browser-smoke-failure.txt', `${message}\nElapsed: ${Math.round((Date.now() - startedAt) / 1000)} seconds\nPage: ${activePage?.url?.() || 'not created'}\n`, 'utf8'); } catch (_) {}
    process.exitCode = 1;
    if (browser) void browser.close().catch(() => {});
  }, RUN_TIMEOUT);
  watchdog.unref?.();

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
    phase = 'verifying optional homepage features wait for browser idle';
    phase = 'verifying optional homepage features wait for browser idle';
    const deferredPage = await context.newPage();
    await deferredPage.addInitScript(() => {
      const idleQueue = [];
      window.__curioidTestIdleQueue = idleQueue;
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback = (callback, options) => {
          idleQueue.push({ callback, options });
          return idleQueue.length;
        };
      }
    });
    await deferredPage.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await deferredPage.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 45000 });
    const optionalBeforeIdle = await deferredPage.evaluate(() => ({
      toolboxScript: Boolean(document.querySelector('script[data-curioid-optional-asset="visitor-toolbox.js"]')),
      sparkScript: Boolean(document.querySelector('script[data-curioid-optional-asset="daily-spark.js"]')),
      toolboxStylesheet: Boolean(document.querySelector('link[data-curioid-optional-asset="visitor-toolbox.css"]')),
      queuedIdleCallbacks: window.__curioidTestIdleQueue?.length || 0
    }));
    assert.equal(optionalBeforeIdle.toolboxScript, false, 'Visitor Toolbox JavaScript should not load during the initial page startup.');
    assert.equal(optionalBeforeIdle.sparkScript, false, 'Daily Spark JavaScript should not load during the initial page startup.');
    assert.equal(optionalBeforeIdle.toolboxStylesheet, false, 'Visitor Toolbox CSS should not block the initial page render.');
    assert.ok(optionalBeforeIdle.queuedIdleCallbacks >= 1, 'Optional homepage features should be scheduled for an idle callback.');
    await deferredPage.evaluate(() => {
      const queued = window.__curioidTestIdleQueue.splice(0);
      window.requestIdleCallback = undefined;
      for (const item of queued) item.callback({ didTimeout: false, timeRemaining: () => 50 });
    });
    const deferredToolbox = deferredPage.locator('#curioid-toolbox-root');
    await deferredToolbox.locator('.vt-launcher').waitFor({ state: 'visible', timeout: 8000 });
    const optionalAfterIdle = await deferredPage.evaluate(() => ({
      toolboxScript: document.querySelector('script[data-curioid-optional-asset="visitor-toolbox.js"]')?.integrity || '',
      sparkScript: document.querySelector('script[data-curioid-optional-asset="daily-spark.js"]')?.integrity || '',
      toolboxStylesheet: document.querySelector('link[data-curioid-optional-asset="visitor-toolbox.css"]')?.integrity || ''
    }));
    assert.match(optionalAfterIdle.toolboxScript, /^sha384-/);
    assert.match(optionalAfterIdle.sparkScript, /^sha384-/);
    assert.match(optionalAfterIdle.toolboxStylesheet, /^sha384-/);

    phase = 'checking Visitor Toolbox phone and tablet layouts';
    await deferredToolbox.locator('.vt-launcher').click();
    await deferredToolbox.locator('.vt-panel').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await deferredToolbox.locator('.vt-close').evaluate(node => document.activeElement === node),
      true, 'Opening the Toolbox should move keyboard focus to its close control.');
    await deferredPage.keyboard.press('Escape');
    await deferredToolbox.locator('.vt-panel').waitFor({ state: 'hidden', timeout: 3000 });
    assert.equal(await deferredToolbox.locator('.vt-launcher').evaluate(node => document.activeElement === node),
      true, 'Escape should close the Toolbox and return focus to its launcher.');
    await deferredPage.keyboard.press('Enter');
    await deferredToolbox.locator('.vt-panel').waitFor({ state: 'visible', timeout: 3000 });
    const inboxTab = deferredToolbox.locator('.vt-tab[data-tab="inbox"]');
    await inboxTab.focus();
    await deferredPage.keyboard.press('ArrowRight');
    assert.equal(await deferredToolbox.locator('.vt-tab[data-tab="notes"]').getAttribute('aria-selected'), 'true',
      'ArrowRight should move the selected Toolbox tab.');
    assert.equal(await deferredToolbox.locator('.vt-tab[data-tab="notes"]').evaluate(node => document.activeElement === node),
      true, 'Arrow-key tab navigation should move keyboard focus with selection.');

    // Exercise local-first Toolbox workflows in this fresh browser profile.
    // These are synthetic fixtures and never touch the visitor's real browser data.
    const noteTab = deferredToolbox.locator('.vt-tab[data-tab="notes"]');
    await noteTab.click();
    await deferredToolbox.locator('[data-action="new-note"]').click();
    const noteTitle = deferredToolbox.locator('[data-note-field="title"]');
    const noteBody = deferredToolbox.locator('[data-note-field="body"]');
    await noteTitle.fill('Audit fixture note');
    await noteBody.fill('Private local note survives reloads and exports.');
    await deferredPage.waitForFunction(() => {
      try {
        const notes = JSON.parse(localStorage.getItem('curioid.toolbox.notes.v1') || '[]');
        return notes.some(item => item.title === 'Audit fixture note' &&
          item.body === 'Private local note survives reloads and exports.');
      } catch (_) { return false; }
    }, null, { timeout: 5000 });

    const taskTab = deferredToolbox.locator('.vt-tab[data-tab="tasks"]');
    await taskTab.click();
    const taskForm = deferredToolbox.locator('form[data-form="add-task"]');
    await taskForm.locator('input[name="task"]').fill('Verify the CURIOID audit');
    await taskForm.locator('button[type="submit"]').click();
    const taskCheckbox = deferredToolbox.locator('.vt-task-item [data-action="toggle-task"]').first();
    await taskCheckbox.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await taskCheckbox.isChecked(), false, 'A newly added checklist item should start unchecked.');
    await taskCheckbox.check();
    await deferredPage.waitForFunction(() => {
      try {
        const tasks = JSON.parse(localStorage.getItem('curioid.toolbox.tasks.v1') || '[]');
        return tasks.some(item => item.text === 'Verify the CURIOID audit' && item.done === true);
      } catch (_) { return false; }
    }, null, { timeout: 5000 });

    await deferredToolbox.locator('.vt-tab[data-tab="text"]').click();
    const toolboxTextLab = deferredToolbox.locator('[data-text-lab]');
    await toolboxTextLab.fill('one local text lab fixture');
    await deferredToolbox.locator('[data-action="uppercase"]').click();
    assert.equal(await toolboxTextLab.inputValue(), 'ONE LOCAL TEXT LAB FIXTURE',
      'Text Lab uppercase must transform the editor content.');
    await deferredToolbox.locator('[data-action="save-text-note"]').click();
    await deferredToolbox.locator('.vt-tab[data-tab="notes"]').waitFor({ state: 'visible' });
    assert.equal(await deferredToolbox.locator('[data-note-field="title"]').inputValue(), 'Text Lab draft');
    assert.equal(await deferredToolbox.locator('[data-note-field="body"]').inputValue(), 'ONE LOCAL TEXT LAB FIXTURE',
      'Text Lab should save transformed content into Notepad.');

    await deferredToolbox.locator('.vt-tab[data-tab="bookmarks"]').click();
    const bookmarkForm = deferredToolbox.locator('form[data-form="add-bookmark"]');
    await bookmarkForm.locator('input[name="title"]').fill('CURIOID test link');
    await bookmarkForm.locator('input[name="url"]').fill('https://example.com/curioid-audit-fixture');
    await bookmarkForm.locator('button[type="submit"]').click();
    await deferredToolbox.locator('.vt-bookmark-item a').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await deferredToolbox.locator('.vt-bookmark-item').count(), 1);
    assert.equal(await deferredToolbox.locator('.vt-bookmark-item a').getAttribute('href'),
      'https://example.com/curioid-audit-fixture');
    await bookmarkForm.locator('input[name="title"]').fill('Duplicate CURIOID test link');
    await bookmarkForm.locator('input[name="url"]').fill('https://example.com/curioid-audit-fixture');
    await bookmarkForm.locator('button[type="submit"]').click();
    await deferredToolbox.locator('.vt-status').filter({ hasText: 'already on your shelf' }).waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await deferredToolbox.locator('.vt-bookmark-item').count(), 1,
      'Adding a duplicate bookmark must not create another entry.');
    await bookmarkForm.locator('input[name="title"]').fill('Unsupported scheme');
    await bookmarkForm.locator('input[name="url"]').fill('ftp://example.com/curioid-audit-fixture');
    await bookmarkForm.locator('button[type="submit"]').click();
    await deferredToolbox.locator('.vt-status').filter({ hasText: 'HTTP or HTTPS' }).waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await deferredToolbox.locator('.vt-bookmark-item').count(), 1,
      'An unsupported bookmark protocol must not be added.');

    await deferredToolbox.locator('.vt-tab[data-tab="about"]').click();
    let backupConfirmationSeen = false;
    deferredPage.once('dialog', dialog => {
      backupConfirmationSeen = dialog.type() === 'confirm';
      void dialog.accept();
    });
    const localToolboxBackupDownloadPromise = deferredPage.waitForEvent('download');
    await deferredToolbox.locator('[data-action="export-backup"]').click();
    const localToolboxBackupDownload = await localToolboxBackupDownloadPromise;
    assert.equal(backupConfirmationSeen, true, 'Full Toolbox export must disclose its private contents and ask first.');
    assert.match(localToolboxBackupDownload.suggestedFilename(), /^curioid-toolbox-backup-.*\.json$/);
    const localToolboxBackupPath = await localToolboxBackupDownload.path();
    assert.ok(localToolboxBackupPath, 'The Toolbox backup export did not create a file.');
    const localToolboxBackup = JSON.parse(fs.readFileSync(localToolboxBackupPath, 'utf8'));
    assert.equal(localToolboxBackup.format, 'CURIOID-TOOLBOX-BACKUP');
    assert.equal(localToolboxBackup.schemaVersion, 1);
    assert.ok(localToolboxBackup.data.notes.some(item => item.title === 'Audit fixture note'));
    assert.ok(localToolboxBackup.data.notes.some(item => item.title === 'Text Lab draft'));
    assert.ok(localToolboxBackup.data.tasks.some(item => item.text === 'Verify the CURIOID audit' && item.done === true));
    assert.ok(localToolboxBackup.data.bookmarks.some(item => item.title === 'CURIOID test link'));

    // Add a new item after export; restoring the verified backup must remove it.
    await taskTab.click();
    const extraTaskForm = deferredToolbox.locator('form[data-form="add-task"]');
    await extraTaskForm.locator('input[name="task"]').fill('This task should disappear after restore');
    await extraTaskForm.locator('button[type="submit"]').click();
    assert.equal(await deferredToolbox.locator('.vt-task-item').count(), 2);

    await deferredToolbox.locator('.vt-tab[data-tab="about"]').click();
    const [backupChooser] = await Promise.all([
      deferredPage.waitForEvent('filechooser'),
      deferredToolbox.locator('[data-action="import-backup"]').click()
    ]);
    const restoreDialogPromise = deferredPage.waitForEvent('dialog');
    await backupChooser.setFiles(localToolboxBackupPath);
    const restoreDialog = await restoreDialogPromise;
    assert.equal(restoreDialog.type(), 'confirm', 'Restoring a Toolbox backup must clearly confirm that current local data will be replaced.');
    await restoreDialog.accept();
    await deferredToolbox.locator('.vt-status').filter({ hasText: 'Backup restored on this device.' }).waitFor({ state: 'visible', timeout: 10000 });

    await taskTab.click();
    assert.equal(await deferredToolbox.locator('.vt-task-item').count(), 1,
      'Restoring the Toolbox backup must remove data created after the export.');
    assert.equal(await deferredToolbox.locator('.vt-task-label span').innerText(), 'Verify the CURIOID audit');
    assert.equal(await deferredToolbox.locator('.vt-task-item [data-action="toggle-task"]').first().isChecked(), true,
      'Restoring the Toolbox backup must preserve the checklist completion state.');
    await deferredToolbox.locator('.vt-tab[data-tab="bookmarks"]').click();
    assert.equal(await deferredToolbox.locator('.vt-bookmark-item').count(), 1);
    await deferredToolbox.locator('.vt-tab[data-tab="notes"]').click();
    assert.equal(await deferredToolbox.locator('[data-note-field="title"]').inputValue(), 'Text Lab draft');
    assert.equal(await deferredToolbox.locator('[data-note-field="body"]').inputValue(), 'ONE LOCAL TEXT LAB FIXTURE');

    // Confirm note deletion is reversible until the user accepts the prompt.
    await deferredToolbox.locator('[data-action="new-note"]').click();
    await deferredToolbox.locator('[data-note-field="title"]').fill('Temporary deletion fixture');
    await deferredPage.waitForFunction(() => {
      try { return JSON.parse(localStorage.getItem('curioid.toolbox.notes.v1') || '[]').some(item => item.title === 'Temporary deletion fixture'); }
      catch (_) { return false; }
    }, null, { timeout: 5000 });
    const deleteCandidate = deferredToolbox.locator('.vt-note-item').filter({ hasText: 'Temporary deletion fixture' });
    const deleteButton = deleteCandidate.locator('[data-action="delete-note"]');
    await deferredPage.waitForFunction(() => {
      const row = [...document.querySelectorAll('#curioid-toolbox-root .vt-note-item')]
        .find(item => item.textContent.includes('Temporary deletion fixture'));
      return row?.querySelector('[data-action="delete-note"]')?.getAttribute('aria-label') === 'Delete Temporary deletion fixture';
    }, null, { timeout: 5000 });
    let deleteCancelConfirmationSeen = false;
    deferredPage.once('dialog', dialog => {
      deleteCancelConfirmationSeen = dialog.type() === 'confirm';
      void dialog.dismiss();
    });
    await deleteButton.click();
    assert.equal(deleteCancelConfirmationSeen, true, 'Deleting a note must ask for confirmation.');
    assert.equal(await deleteCandidate.count(), 1, 'Cancelling note deletion must preserve the note.');
    let deleteAcceptConfirmationSeen = false;
    deferredPage.once('dialog', dialog => {
      deleteAcceptConfirmationSeen = dialog.type() === 'confirm';
      void dialog.accept();
    });
    await deleteButton.click();
    assert.equal(deleteAcceptConfirmationSeen, true, 'Deleting a note must ask for confirmation.');
    await deferredToolbox.locator('.vt-note-item').filter({ hasText: 'Temporary deletion fixture' }).waitFor({ state: 'detached', timeout: 5000 });

    // A malformed backup must be rejected before local storage is mutated.
    await deferredToolbox.locator('.vt-tab[data-tab="about"]').click();
    const beforeInvalidImport = await deferredPage.evaluate(() => ({
      notes: localStorage.getItem('curioid.toolbox.notes.v1'),
      tasks: localStorage.getItem('curioid.toolbox.tasks.v1'),
      bookmarks: localStorage.getItem('curioid.toolbox.bookmarks.v1')
    }));
    fs.writeFileSync('/tmp/curioid-invalid-toolbox-backup.json', '{"format":"not-a-curioid-toolbox-backup"}', 'utf8');
    const [invalidBackupChooser] = await Promise.all([
      deferredPage.waitForEvent('filechooser'),
      deferredToolbox.locator('[data-action="import-backup"]').click()
    ]);
    await invalidBackupChooser.setFiles('/tmp/curioid-invalid-toolbox-backup.json');
    await deferredToolbox.locator('.vt-status').filter({ hasText: 'not a supported CURIOID toolbox backup' }).waitFor({ state: 'visible', timeout: 5000 });
    const afterInvalidImport = await deferredPage.evaluate(() => ({
      notes: localStorage.getItem('curioid.toolbox.notes.v1'),
      tasks: localStorage.getItem('curioid.toolbox.tasks.v1'),
      bookmarks: localStorage.getItem('curioid.toolbox.bookmarks.v1')
    }));
    assert.deepEqual(afterInvalidImport, beforeInvalidImport,
      'An invalid Toolbox backup must be rejected without changing existing local data.');
    for (const viewport of [{ width:320, height:568 }, { width:360, height:640 }, { width:375, height:667 }, { width:520, height:800 }, { width:768, height:900 }]) {
      await deferredPage.setViewportSize(viewport);
      const geometry = await deferredToolbox.locator('.vt-panel').evaluate(panel => {
        const rect = panel.getBoundingClientRect();
        return {
          left:rect.left, top:rect.top, right:rect.right, bottom:rect.bottom,
          width:rect.width, height:rect.height,
          viewportWidth:window.innerWidth, viewportHeight:window.innerHeight,
          bodyWidth:document.documentElement.scrollWidth,
          panelOverflow:panel.scrollWidth > panel.clientWidth
        };
      });
      assert.ok(geometry.left >= -1, `Toolbox panel clips beyond the left edge at ${viewport.width}px: ${JSON.stringify(geometry)}`);
      assert.ok(geometry.right <= geometry.viewportWidth + 1, `Toolbox panel clips beyond the right edge at ${viewport.width}px: ${JSON.stringify(geometry)}`);
      assert.ok(geometry.top >= -1, `Toolbox panel clips above the viewport at ${viewport.height}px: ${JSON.stringify(geometry)}`);
      assert.ok(geometry.bottom <= geometry.viewportHeight + 1, `Toolbox panel clips below the viewport at ${viewport.height}px: ${JSON.stringify(geometry)}`);
      assert.equal(geometry.panelOverflow, false, `Toolbox panel has horizontal content spill at ${viewport.width}px.`);
    }
    await deferredPage.setViewportSize({ width:320, height:568 });
    await deferredToolbox.getByRole('tab', { name: 'Notepad' }).click();
    const notesLayout = await deferredToolbox.locator('.vt-notes-layout').evaluate(node => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return {
        columns:style.gridTemplateColumns.trim().split(/\s+/).length,
        left:rect.left, right:rect.right,
        editorRight:node.querySelector('.vt-note-editor')?.getBoundingClientRect().right || rect.right,
        viewportWidth:window.innerWidth
      };
    });
    assert.equal(notesLayout.columns, 1, 'At 320px the Notepad list and editor should stack into one column.');
    assert.ok(notesLayout.left >= 0 && notesLayout.editorRight <= notesLayout.viewportWidth + 1,
      'The phone-sized Notepad layout should keep both list and editor inside the viewport.');
    await deferredPage.emulateMedia({ reducedMotion:'reduce' });
    const reducedMotion = await deferredToolbox.locator('.vt-launcher').evaluate(node => getComputedStyle(node).transitionDuration);
    assert.ok(reducedMotion.split(',').every(value => parseFloat(value) === 0),
      'The Toolbox launcher should respect prefers-reduced-motion.');
    await deferredPage.close();

    const page = await context.newPage();
    activePage = page;
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    page.on('pageerror', error => failures.push(`pageerror: ${error.stack || error.message}`));
    page.on('console', message => {
      if (message.type() !== 'error') return;
      if (allowOneIntentionalFoodModuleFailure && message.text().includes('Failed to load resource: net::ERR_FAILED')) return;
      failures.push(`console: ${message.text().slice(0, 1200)}`);
    });
    page.on('requestfailed', request => {
      if (allowOneIntentionalFoodModuleFailure && request.url() === intentionalFoodModuleFailureUrl) return;
      failures.push(`request failed: ${request.url()} (${request.failure()?.errorText || 'unknown'})`);
    });

    phase = 'opening homepage';
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 45000 });
    assert.match(await page.title(), /CURIOID/i);

    phase = 'checking visitor toolbox local mini apps and asynchronous inbox';
    const toolbox = page.locator('#curioid-toolbox-root');
    await toolbox.locator('.vt-launcher').waitFor({ state: 'visible', timeout: 8000 });
    await toolbox.locator('.vt-launcher').click();
    await toolbox.locator('.vt-panel').waitFor({ state: 'visible', timeout: 5000 });

    await toolbox.getByRole('tab', { name: 'Notepad' }).click();
    await toolbox.locator('[data-action="new-note"]').click();
    await toolbox.locator('[data-note-field="title"]').fill('Smoke test note');
    await toolbox.locator('[data-note-field="body"]').fill('This note survives a page reload.');
    await page.waitForFunction(() => document.querySelector('#curioid-toolbox-root .vt-note-editor .vt-footnote')?.textContent?.includes('saved'), null, { timeout: 5000 });

    await toolbox.getByRole('tab', { name: 'Checklist' }).click();
    await toolbox.locator('[data-form="add-task"] input[name="task"]').fill('Check local persistence');
    await toolbox.locator('[data-form="add-task"] button[type="submit"]').click();
    const addedChecklistItem = toolbox.locator('.vt-task-item').filter({ hasText: 'Check local persistence' });
    assert.equal(await addedChecklistItem.count(), 1, 'Checklist did not add the requested item exactly once.');
    await addedChecklistItem.locator('input[type="checkbox"]').check();
    await addedChecklistItem.locator('.is-done').waitFor({ state: 'visible', timeout: 3000 });

    await toolbox.getByRole('tab', { name: 'Text lab' }).click();
    const textLab = toolbox.locator('[data-text-lab]');
    await textLab.fill('one two\nthree');
    assert.match(await toolbox.locator('.vt-text-stats').innerText(), /3 words/);
    await toolbox.locator('[data-action="uppercase"]').click();
    assert.equal(await textLab.inputValue(), 'ONE TWO\nTHREE');
    await toolbox.locator('[data-action="save-text-note"]').click();
    await toolbox.locator('[data-note-field="body"]').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await toolbox.locator('[data-note-field="body"]').inputValue(), 'ONE TWO\nTHREE', 'Text Lab could not save its contents directly to Notepad.');

    await toolbox.getByRole('tab', { name: 'Palette' }).click();
    assert.equal(await toolbox.locator('.vt-palette-swatch').count(), 5, 'Palette lab should show five colour swatches.');
    assert.match(await toolbox.locator('.vt-palette-heading h4').innerText(), /.+/, 'Palette must have a name.');
    await toolbox.locator('[data-action="save-palette-note"]').click();
    await toolbox.locator('[data-note-field="body"]').waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await toolbox.locator('[data-note-field="body"]').inputValue(), /#[0-9A-F]{6}/i, 'Saved palette note must contain HEX colours.');

    await toolbox.getByRole('tab', { name: 'Prompts' }).click();
    assert.ok((await toolbox.locator('.vt-prompt-card').innerText()).length > 20, 'Prompt generator must produce a usable prompt.');
    await toolbox.locator('[data-action="save-prompt-note"]').click();
    await toolbox.locator('[data-note-field="body"]').waitFor({ state: 'visible', timeout: 5000 });
    assert.ok((await toolbox.locator('[data-note-field="body"]').inputValue()).length > 20, 'Prompt should save into Notepad.');

    await toolbox.getByRole('tab', { name: 'Bookmarks' }).click();
    await toolbox.locator('[data-form="add-bookmark"] input[name="title"]').fill('CURIOID homepage smoke link');
    await toolbox.locator('[data-form="add-bookmark"] input[name="url"]').fill('https://example.com/');
    await toolbox.locator('[data-form="add-bookmark"] button[type="submit"]').click();
    const bookmark = toolbox.locator('.vt-bookmark-link').filter({ hasText: 'CURIOID homepage smoke link' });
    await bookmark.waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await bookmark.getAttribute('target'), '_blank');
    assert.match(await bookmark.getAttribute('rel'), /noopener/);
    await toolbox.locator('.vt-bookmark-item').filter({ hasText: 'CURIOID homepage smoke link' }).getByRole('button', { name: 'Remove' }).click();
    assert.equal(await toolbox.locator('.vt-bookmark-link').count(), 1, 'Removing the homepage fixture should preserve the earlier page’s bookmark.');
    assert.equal(await toolbox.locator('.vt-bookmark-link').first().getAttribute('href'), 'https://example.com/curioid-audit-fixture');
    await toolbox.locator('[data-form="add-bookmark"] input[name="title"]').fill('Backup restore link');
    await toolbox.locator('[data-form="add-bookmark"] input[name="url"]').fill('https://example.com/backup');
    await toolbox.locator('[data-form="add-bookmark"] button[type="submit"]').click();

    const testTicketId = '11111111-1111-4111-8111-111111111111';
    const testRecoveryCode = 'ci-recovery-code-0123456789-abcdefgh-ABCDEFGH';
    await page.evaluate(({ id, token }) => {
      const now = Date.now();
      const archive = [{
        id, token, type: 'bug', subject: 'Legacy inbox ticket',
        message: 'A previously submitted report retained for archive testing.',
        status: 'answered', createdAt: now, updatedAt: now,
        replies: [{ body: 'This reply was already saved before the email-only change.', createdAt: now }]
      }];
      localStorage.setItem('curioid.toolbox.tickets.v1', JSON.stringify(archive));
    }, { id: testTicketId, token: testRecoveryCode });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 45000 });
    await toolbox.locator('.vt-launcher').waitFor({ state: 'visible', timeout: 10000 });
    await toolbox.locator('.vt-launcher').click();
    await toolbox.getByRole('tab', { name: 'Message desk' }).click();

    phase = 'checking email Message Desk, copy fallback, local drafts and archived tickets';
    const emailForm = toolbox.locator('[data-form="prepare-email"]');
    await emailForm.locator('select[name="type"]').selectOption('bug');
    await emailForm.locator('input[name="subject"]').fill('Browser smoke issue');
    await emailForm.locator('textarea[name="message"]').fill('The browser smoke test is verifying the email-first Message Desk.');
    await emailForm.locator('button[type="submit"]').click();
    const emailLink = toolbox.locator('a[data-action="open-email"]');
    await emailLink.waitFor({ state: 'visible', timeout: 5000 });
    const emailUrl = new URL(await emailLink.getAttribute('href'));
    assert.equal(emailUrl.protocol, 'mailto:');
    assert.equal(emailUrl.pathname, 'info@stelioswinters.com');
    assert.equal(emailUrl.searchParams.get('subject'), '[CURIOID] Bug report: Browser smoke issue');
    const emailBody = emailUrl.searchParams.get('body') || '';
    assert.ok(emailBody.includes('email-first Message Desk'));
    assert.ok(emailBody.includes('Page URL: http://127.0.0.1:4173/'));

    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await toolbox.locator('[data-action="copy-email-draft"]').click();
    await page.waitForFunction(expected => navigator.clipboard.readText().then(value => value.includes(expected)),
      'The browser smoke test is verifying the email-first Message Desk.', { timeout: 5000 });
    const copiedEmail = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(copiedEmail.includes('To: info@stelioswinters.com'));
    assert.ok(copiedEmail.includes('Browser smoke issue'));
    assert.ok(copiedEmail.includes('email-first Message Desk'));

    const longMessage = 'Long message fallback test. '.repeat(100).trimEnd();
    const longMessageField = emailForm.locator('textarea[name="message"]');
    await longMessageField.fill(longMessage);
    const enteredLongMessage = await longMessageField.inputValue();
    assert.equal(enteredLongMessage, longMessage, 'The browser must accept the full long message before preparing it.');
    await emailForm.locator('button[type="submit"]').click();
    assert.equal(await emailLink.isHidden(), true, 'Long mailto drafts should use the copy path rather than an unreliable oversized URI.');
    const manualFallback = toolbox.locator('[data-email-ready] .vt-email-fallback');
    assert.equal(await manualFallback.isVisible(), true,
      'An oversized mailto draft must reveal the manual-copy text even when the clipboard is available.');
    const manualFallbackText = await manualFallback.inputValue();
    assert.ok(manualFallbackText.includes(longMessage),
      'The visible manual-copy fallback must preserve the complete long message. ' +
      JSON.stringify({ expectedLength: longMessage.length, enteredLength: enteredLongMessage.length,
        fallbackLength: manualFallbackText.length, fallbackPrefix: manualFallbackText.slice(-160) }));
    await toolbox.getByRole('tab', { name: 'Notepad' }).click();
    await toolbox.getByRole('tab', { name: 'Message desk' }).click();
    const restoredManualFallback = toolbox.locator('[data-email-ready] .vt-email-fallback');
    assert.equal(await restoredManualFallback.isVisible(), true,
      'Switching Toolbox tabs must preserve the prepared oversized-email fallback.');
    assert.ok((await restoredManualFallback.inputValue()).includes(longMessage));
    assert.equal(await emailForm.locator('input[name="subject"]').inputValue(), 'Browser smoke issue',
      'Switching tabs must preserve the typed email subject.');
    assert.equal(await emailForm.locator('textarea[name="message"]').inputValue(), longMessage,
      'Switching tabs must preserve the typed email body.');
    await toolbox.locator('[data-action="copy-email-draft"]').click();
    await page.waitForFunction(expected => navigator.clipboard.readText().then(value => value.includes(expected)),
      longMessage.slice(0, 100), { timeout: 5000 });
    await emailForm.locator('textarea[name="message"]').fill('Edited after preparation.');
    assert.equal(await toolbox.locator('[data-email-ready]').isHidden(), true,
      'Editing a prepared message must invalidate the old email draft.');
    await emailForm.locator('textarea[name="message"]').fill('The browser smoke test is verifying the email-first Message Desk.');

    await emailForm.locator('[data-action="save-email-draft"]').click();
    const draftRow = toolbox.locator('.vt-draft-row').filter({ hasText: 'Browser smoke issue' });
    await draftRow.waitFor({ state: 'visible', timeout: 3000 });
    await draftRow.locator('[data-action="load-email-draft"]').click();
    assert.equal(await emailForm.locator('input[name="subject"]').inputValue(), 'Browser smoke issue');
    await toolbox.locator('.vt-draft-row').filter({ hasText: 'Browser smoke issue' }).locator('[data-action="delete-email-draft"]').click();
    assert.equal(await toolbox.locator('.vt-draft-row').count(), 0, 'Deleting a saved email draft should remove only that local draft.');

    const archivedTicket = toolbox.locator('.vt-ticket').filter({ hasText: 'Legacy inbox ticket' });
    await archivedTicket.waitFor({ state: 'visible', timeout: 3000 });
    await archivedTicket.getByText('This reply was already saved before the email-only change.', { exact: true }).waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await archivedTicket.locator('[data-action="check-ticket"]').count(), 0, 'Archived tickets must not imply that replies can still be fetched.');
    const [ticketExport] = await Promise.all([
      page.waitForEvent('download'),
      archivedTicket.locator('[data-action="export-ticket"]').click()
    ]);
    assert.match(ticketExport.suggestedFilename(), /^curioid-ticket-.*\.txt$/);

    await toolbox.locator('.vt-close').click();
    await toolbox.locator('.vt-panel').waitFor({ state: 'hidden', timeout: 5000 });
    phase = 'checking full toolbox backup, validated restore and local reset';
    page.on('dialog', dialog => dialog.accept());
    await toolbox.locator('.vt-launcher').click();
    await toolbox.locator('.vt-panel').waitFor({ state: 'visible', timeout: 5000 });
    await toolbox.getByRole('tab', { name: 'About' }).click();
    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      toolbox.locator('[data-action="export-backup"]').click()
    ]);
    const backupPath = await backupDownload.path();
    const backupPayload = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    assert.equal(backupPayload.format, 'CURIOID-TOOLBOX-BACKUP');
    assert.equal(backupPayload.schemaVersion, 1);
    assert.ok(backupPayload.data.notes.some(item => item.title === 'Smoke test note'));
    assert.ok(backupPayload.data.tasks.some(item => item.text === 'Check local persistence'));
    assert.ok(backupPayload.data.tickets.some(item => item.id === testTicketId && item.token === testRecoveryCode));
    assert.ok(backupPayload.data.tickets.some(item => item.replies.some(reply => reply.body.includes('already saved before the email-only change'))));
    assert.ok(backupPayload.data.bookmarks.some(item => item.title === 'Backup restore link'));
    await page.evaluate(() => {
      for (const key of ['curioid.toolbox.notes.v1','curioid.toolbox.tasks.v1','curioid.toolbox.tickets.v1','curioid.toolbox.drafts.v1','curioid.toolbox.bookmarks.v1']) localStorage.removeItem(key);
    });
    await toolbox.locator('[data-action="import-file"]').setInputFiles({
      name: 'curioid-toolbox-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backupPayload))
    });
    await page.waitForFunction(() => document.querySelector('#curioid-toolbox-root .vt-status')?.textContent?.includes('Backup restored on this device.'), null, { timeout: 8000 });
    const invalidBackup = { ...backupPayload, schemaVersion: 999 };
    await toolbox.locator('[data-action="import-file"]').setInputFiles({
      name: 'unsupported-curioid-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(invalidBackup))
    });
    await page.waitForFunction(() => document.querySelector('#curioid-toolbox-root .vt-status')?.textContent?.includes('not a supported CURIOID toolbox backup'), null, { timeout: 5000 });
    const retainedAfterRejectedImport = await page.evaluate(() => ({
      notes: JSON.parse(localStorage.getItem('curioid.toolbox.notes.v1') || '[]').length,
      tickets: JSON.parse(localStorage.getItem('curioid.toolbox.tickets.v1') || '[]').length
    }));
    assert.ok(retainedAfterRejectedImport.notes > 0 && retainedAfterRejectedImport.tickets > 0, 'Rejected backup import changed existing user data.');
    await toolbox.getByRole('tab', { name: 'Message desk' }).click();
    const restoredArchive = toolbox.locator('.vt-ticket').filter({ hasText: 'Legacy inbox ticket' });
    await restoredArchive.waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await restoredArchive.locator('[data-action="check-ticket"]').count(), 0, 'Restored legacy tickets remain archives, not live inbox records.');
    await restoredArchive.getByText('This reply was already saved before the email-only change.', { exact: true }).waitFor({ state: 'visible', timeout: 3000 });
    await toolbox.getByRole('tab', { name: 'Bookmarks' }).click();
    await toolbox.getByText('Backup restore link', { exact: true }).waitFor({ state: 'visible', timeout: 3000 });

    await toolbox.locator('.vt-close').click();
    await toolbox.locator('.vt-panel').waitFor({ state: 'hidden', timeout: 5000 });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 45000 });
    const toolboxAfterReload = page.locator('#curioid-toolbox-root');
    await toolboxAfterReload.locator('.vt-launcher').click();
    await toolboxAfterReload.getByRole('tab', { name: 'Notepad' }).click();
    await toolboxAfterReload.locator('[data-note-field="body"]').waitFor({ state: 'visible', timeout: 5000 });
    assert.ok((await toolboxAfterReload.locator('.vt-note-item').count()) >= 3, 'Palette and prompt saves should be retained in Notepad.');
    const noteTitles = await toolboxAfterReload.locator('.vt-note-select').allTextContents();
    assert.ok(noteTitles.includes('Smoke test note'), 'Notepad title did not survive reload.');
    assert.ok(noteTitles.some(value => value.startsWith('Palette · ')), 'Generated palette did not survive reload.');
    assert.ok(noteTitles.includes('Creative prompt'), 'Generated prompt did not survive reload.');
    await toolboxAfterReload.locator('.vt-note-select').filter({ hasText: 'Smoke test note' }).click();
    assert.equal(await toolboxAfterReload.locator('[data-note-field="body"]').inputValue(), 'This note survives a page reload.', 'Original Notepad content did not survive mini-app transitions.');
    await toolboxAfterReload.getByRole('tab', { name: 'About' }).click();
    await toolboxAfterReload.locator('[data-action="clear-toolbox-data"]').click();
    await page.waitForFunction(() => document.querySelector('#curioid-toolbox-root .vt-status')?.textContent?.includes('deleted from this device.'), null, { timeout: 5000 });
    const remainingToolboxData = await page.evaluate(() => ['curioid.toolbox.notes.v1','curioid.toolbox.tasks.v1','curioid.toolbox.tickets.v1','curioid.toolbox.drafts.v1','curioid.toolbox.bookmarks.v1'].map(key => localStorage.getItem(key)));
    assert.deepEqual(remainingToolboxData, [null, null, null, null, null], 'The local data reset left toolbox data behind.');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('curioid.toolbox.session.v1')), null, 'The local data reset left the temporary inbox session identifier behind.');
    await toolboxAfterReload.locator('.vt-close').click();

    phase = 'validating release and runtime integrity';
    const release = await page.locator('meta[name="curioid-release"]').getAttribute('content');
    assert.match(release || '', /^v1\.\d+$/, 'The page release marker is missing or malformed.');
    const integrity = await page.evaluate(() => {
      const preload = document.querySelector('link[rel="preload"][href^="site-runtime-current.js"]');
      const script = document.querySelector('script[src^="site-runtime-current.js"]');
      return {
        preloadSri: preload?.getAttribute('integrity') || '',
        scriptSri: script?.getAttribute('integrity') || '',
        preloadUrl: preload?.getAttribute('href') || '',
        scriptUrl: script?.getAttribute('src') || '',
        healthHash: (document.documentElement.innerHTML.match(/const HEALTH_MODULE_HASH = '([a-f0-9]{64})'/) || [])[1] || ''
      };
    });
    assert.ok(integrity.preloadSri && integrity.preloadSri === integrity.scriptSri, 'Runtime preload/script SHA-384 differs.');
    assert.equal(integrity.preloadUrl, integrity.scriptUrl, 'Runtime preload/script URLs differ.');
    const workerSource = fs.readFileSync('service-worker-current.js', 'utf8');
    const runtimeSource = fs.readFileSync('site-runtime-current.js', 'utf8');
    assert.equal(workerSource.match(/const RELEASE_ID = '(v1\.\d+)'/)?.[1], release, 'Page and worker releases differ.');
    assert.ok(runtimeSource.includes("service-worker-current.js?release=' + readCurioidFooterRelease()"), 'Runtime worker registration must derive its release from the CURIOID footer.');
    assert.ok(runtimeSource.includes('function readCurioidFooterRelease()'), 'Runtime must expose the footer-owned release reader.');
    assert.doesNotMatch(runtimeSource, /v1\.\d{2,}/, 'Runtime must not embed a fixed CURIOID release number.');
    assert.equal(await page.locator('.site-version').innerText(), release, 'Footer version differs from page release.');
    for (const file of ['applications-tools-apps.html', 'music-audio-apps.html', 'chroma-loom.html', 'curioids.html']) {
      const source = fs.readFileSync(file, 'utf8');
      const marker = source.match(/<meta[^>]+name="curioid-release"[^>]+content="(v1\.\d+)"/);
      if (marker) assert.equal(marker[1], release, `${file} has a stale release marker.`);
    }

    phase = 'checking homepage collection controls';
    assert.equal(await page.locator('#discoveryChoices [data-browse-category]').count(), 7, 'Homepage must show all seven collections.');
    assert.equal(await page.locator('#categorySections [data-category-section]').count(), 0,
      'Homepage eagerly rendered the full catalogue before the visitor chose to browse.');
    const allButton = page.locator('#discoveryChoices [data-browse-all]');
    assert.equal((await allButton.innerText()).trim(), 'ALL', 'Homepage ALL control should be the compact one-word action.');
    assert.equal(await page.locator('#discoveryChoices .discovery-all-row').count(), 0, 'Legacy full-width ALL card is still present.');
    await allButton.click();
    await page.waitForFunction(() => !document.getElementById('categorySections')?.hidden, null, { timeout: 10000 });
    assert.equal(await page.locator('#categorySections [data-category-section]').count(), 7,
      'Choosing ALL did not render all seven catalogue sections.');

    phase = 'checking project artwork identity';
    const previewAudit = await page.locator('#categorySections .project-preview[data-preview-id]').evaluateAll(nodes => {
      const ids = nodes.map(node => node.dataset.previewId);
      const colors = nodes.map(node => node.style.getPropertyValue('--preview-accent').trim()).filter(Boolean);
      const themes = nodes.map(node => node.dataset.previewTheme).filter(Boolean);
      return { count: nodes.length, uniqueIds: new Set(ids).size, uniqueColors: new Set(colors).size, themes: new Set(themes).size };
    });
    assert.ok(previewAudit.count >= 59, `Expected at least 59 catalogue previews, found ${previewAudit.count}.`);
    assert.equal(previewAudit.uniqueIds, previewAudit.count, 'Project previews contain duplicate IDs.');
    assert.equal(previewAudit.uniqueColors, previewAudit.count, 'Project preview palettes must be unique.');
    assert.ok(previewAudit.themes >= 5, 'Project previews are not using enough semantic motif families.');
    console.log('Project preview identity audit:', JSON.stringify(previewAudit));

    phase = 'checking category switching';
    await page.locator('#browseCollections').evaluate(node => { node.open = true; });
    const categories = await page.locator('#categoryNav [data-category]').evaluateAll(nodes => nodes.map(node => node.dataset.category));
    assert.equal(categories.length, 7);
    for (const category of categories) {
      await page.locator(`#categoryNav [data-category="${category}"]`).click();
      const section = page.locator(`#categorySections [data-category-section="${category}"]`);
      await section.waitFor({ state: 'visible', timeout: 8000 });
      assert.ok(await section.locator('.room-window[data-room]').count() > 0, `${category} has no projects.`);
    }

    phase = 'mounting every catalogue project (safe load/close only)';
    const allProjects = await page.locator('#categorySections [data-category-section]').evaluateAll(sections =>
      sections.flatMap(section => Array.from(section.querySelectorAll('.room-window[data-room]'), room => ({
        category: section.dataset.categorySection,
        project: room.dataset.room
      })))
    );
    assert.ok(allProjects.length >= 59, `Expected at least 59 catalogue projects, found ${allProjects.length}.`);
    // Open and close every catalogue entry. This is intentionally a load/lifecycle pass;
    // controls with destructive, external, permission or file side effects are inventoried
    // and classified, never blindly activated.
    const projectsToOpen = allProjects.slice();
    assert.equal(projectsToOpen.length, allProjects.length, 'The project smoke run must cover the complete catalogue.');
    const layoutFindings = [];
    const loadFailures = [];
    for (let index = 0; index < projectsToOpen.length; index++) {
      const { category, project } = projectsToOpen[index];
      phase = `mount ${index + 1}/${projectsToOpen.length}: ${project}`;
      await page.locator(`#categoryNav [data-category="${category}"]`).click();
      const room = page.locator(`#room-${project}`);
      await room.scrollIntoViewIfNeeded();
      const heading = room.locator('.room-heading');
      let releaseFoodModuleResponse = null;
      let foodModuleResponseStarted = null;
      if (project === 'aether-os') {
        assert.equal(await page.locator('script[data-curioid-os-module="aether-os"]').count(), 0,
          'Aether must not request its binder module before the OS is opened.');
      }
      if (project === 'food-alchemy') {
        assert.equal(await page.locator('script[data-curioid-os-module="food-alchemy"]').count(), 0,
          'Food Foundry must not request its binder module before the OS is opened.');

        // First request fails, Retry is deliberately held in flight, then the
        // window closes before the response is released. This proves that a
        // late module registration cannot mount into a disposed window.
        let failFirstFoodModuleRequest = true;
        let signalFoodModuleRequestStarted;
        foodModuleResponseStarted = new Promise(resolve => { signalFoodModuleRequestStarted = resolve; });
        let releaseResponse;
        const heldResponse = new Promise(resolve => { releaseResponse = resolve; });
        releaseFoodModuleResponse = releaseResponse;
        await page.route('**/projects-os-food-foundry.js*', async route => {
          if (failFirstFoodModuleRequest) {
            failFirstFoodModuleRequest = false;
            allowOneIntentionalFoodModuleFailure = true;
            intentionalFoodModuleFailureUrl = route.request().url();
            await route.abort('failed');
            return;
          }
          signalFoodModuleRequestStarted();
          await heldResponse;
          await route.continue();
        });
      }
      await heading.click({ timeout: 8000 });
      await page.waitForFunction(id => {
        const node = document.getElementById(`room-${id}`);
        return node?.dataset.loaded === 'true' || Boolean(node?.querySelector('.project-load-error'));
      }, project, { timeout: PROJECT_TIMEOUT });
      const loadState = await room.evaluate(node => ({ loaded: node.dataset.loaded, error: node.querySelector('.project-load-error')?.textContent?.trim() || '' }));
      if (loadState.loaded !== 'true') {
        loadFailures.push({ project, error: loadState.error || 'project did not finish loading' });
        throw new Error(`${project} failed to mount: ${loadState.error || 'unknown load failure'}`);
      }
      if (project === 'aether-os') {
        phase = 'verifying Aether lazy module load and local workspace persistence';
        await page.waitForFunction(() => {
          const root = document.querySelector('#room-aether-os .room-mount');
          const script = document.querySelector('script[data-curioid-os-module="aether-os"]');
          return root?.dataset.curioidOsBinderReady === 'aether-os' &&
            script?.dataset.curioidReady === 'true' &&
            typeof window.CurioidOperatingSystemBinders?.['aether-os'] === 'function';
        }, null, { timeout: 15000 });
        const moduleState = await page.evaluate(() => {
          const script = document.querySelector('script[data-curioid-os-module="aether-os"]');
          return { integrity: script?.integrity || '', crossOrigin: script?.crossOrigin || '',
            scriptOrigin: script?.src ? new URL(script.src).origin : '', pageOrigin: location.origin };
        });
        assert.match(moduleState.integrity, /^sha384-/);
        assert.equal(moduleState.crossOrigin, 'anonymous');
        assert.equal(moduleState.scriptOrigin, moduleState.pageOrigin);

        // Wait for Aether's own IndexedDB upgrade/load transaction to finish
        // before opening the database from the test harness. Opening it first
        // can create an empty version-1 database and win the schema-creation race.
        await page.waitForFunction(() => {
          const root = document.querySelector('#room-aether-os .room-mount');
          return ['ready', 'error'].includes(root?.dataset.curioidAetherInitState);
        }, null, { timeout: 15000 });
        const aetherInitialization = await page.evaluate(() => {
          const root = document.querySelector('#room-aether-os .room-mount');
          return {
            state: root?.dataset.curioidAetherInitState || 'missing',
            error: root?.dataset.curioidAetherInitError || '',
            storage: root?.querySelector('[data-a-storage-label]')?.textContent || ''
          };
        });
        assert.equal(aetherInitialization.state, 'ready',
          `Aether initialization must complete before persistence checks: ${aetherInitialization.error || aetherInitialization.storage}`);
        assert.match(aetherInitialization.storage, /INDEXEDDB|FALLBACK/i,
          'Aether must report a usable storage backend before the browser test inspects its database.');

        const smokeTitle = 'Aether persistence check ' + Date.now();
        await room.locator('[data-a-add-note]').first().click();
        await room.locator('[data-a-node-dialog]').waitFor({ state: 'visible', timeout: 5000 });
        await room.locator('[data-a-new-title]').fill(smokeTitle);
        await room.locator('[data-a-new-content]').fill('A temporary browser regression note. This checks local save and reload.');
        await room.locator('[data-a-node-form] button[type="submit"]').click();
        await room.locator('.aether-node .aether-node-title').filter({ hasText: smokeTitle }).waitFor({ state: 'visible', timeout: 10000 });
        // The title appearing in the live DOM precedes Aether's 260 ms autosave.
        // Wait for the durable IndexedDB/local-fallback record before disposing
        // the room, otherwise this test races the intentionally debounced save.
        await page.waitForFunction(async title => {
          const contains = records => Array.isArray(records) &&
            records.some(record => Array.isArray(record?.nodes) &&
              record.nodes.some(node => node?.title === title));
          try {
            const raw = localStorage.getItem('aether-os-workspace-index-v1');
            if (raw) {
              const parsed = JSON.parse(raw);
              if (contains(Array.isArray(parsed) ? parsed : parsed?.workspaces)) return true;
            }
          } catch (_) {}
          try {
            const db = await (window.__curioidAetherSmokeDb ||= new Promise((resolve, reject) => {
              const request = indexedDB.open('aether-os-local-v1', 1);
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            }));
            return await new Promise(resolve => {
              const request = db.transaction('workspaces', 'readonly').objectStore('workspaces').getAll();
              request.onsuccess = () => resolve(contains(request.result));
              request.onerror = () => resolve(false);
            });
          } catch (_) {
            return false;
          }
        }, smokeTitle, { timeout: 10000 });
        await heading.click({ timeout: 8000 });
        await page.waitForFunction(() => document.getElementById('room-aether-os')?.dataset.loaded === 'false',
          null, { timeout: 8000 });
        await heading.click({ timeout: 8000 });
        await page.waitForFunction(() => document.getElementById('room-aether-os')?.dataset.loaded === 'true',
          null, { timeout: PROJECT_TIMEOUT });
        await room.locator('.aether-node .aether-node-title').filter({ hasText: smokeTitle }).waitFor({ state: 'visible', timeout: 12000 });
      }
      if (project === 'food-alchemy') {
        phase = 'verifying Food Foundry retry and close-during-load lifecycle';
        const retryButton = room.locator('.os-module-load-status[role="alert"] button');
        await retryButton.waitFor({ state: 'visible', timeout: 12000 });
        assert.match(await retryButton.innerText(), /retry loading nourish/i,
          'A failed Food Foundry module request should present an accessible retry action.');
        // The rejected script creates one expected requestfailed event and one
        // matching console message; every other browser error remains fatal.
        allowOneIntentionalFoodModuleFailure = false;
        intentionalFoodModuleFailureUrl = '';

        await retryButton.click();
        await foodModuleResponseStarted;
        await heading.click({ timeout: 8000 });
        await page.waitForFunction(id => document.getElementById('room-' + id)?.dataset.loaded === 'false',
          project, { timeout: 8000 });
        const disposedState = await page.evaluate(() => {
          const root = document.querySelector('#room-food-alchemy .room-mount');
          return {
            loading: root?.dataset.curioidOsBinderLoading || '',
            ready: root?.dataset.curioidOsBinderReady || ''
          };
        });
        assert.notEqual(disposedState.loading, 'food-alchemy',
          'Closing the Food Foundry window should clear its pending state.');
        assert.notEqual(disposedState.ready, 'food-alchemy',
          'Closing the Food Foundry window should clear its ready state.');

        releaseFoodModuleResponse();
        await page.waitForFunction(() =>
          document.querySelector('script[data-curioid-os-module="food-alchemy"]')?.dataset.curioidReady === 'true' &&
          typeof window.CurioidOperatingSystemBinders?.['food-alchemy'] === 'function',
        null, { timeout: 12000 });
        const lateLoadState = await page.evaluate(() => {
          const root = document.querySelector('#room-food-alchemy .room-mount');
          return {
            loading: root?.dataset.curioidOsBinderLoading || '',
            ready: root?.dataset.curioidOsBinderReady || ''
          };
        });
        assert.notEqual(lateLoadState.ready, 'food-alchemy',
          'A module that finishes loading after close must not bind into the disposed Food Foundry window.');
        assert.notEqual(lateLoadState.loading, 'food-alchemy',
          'A disposed Food Foundry window must not return to a loading state.');

        await page.unroute('**/projects-os-food-foundry.js*');
        await heading.click({ timeout: 8000 });
        await page.waitForFunction(id => document.getElementById('room-' + id)?.dataset.loaded === 'true',
          project, { timeout: PROJECT_TIMEOUT });
        phase = 'verifying Food Foundry cached on-demand OS binder';
        await page.waitForFunction(() => {
          const root = document.querySelector('#room-food-alchemy .room-mount');
          const script = document.querySelector('script[data-curioid-os-module="food-alchemy"]');
          return root?.dataset.curioidOsBinderReady === 'food-alchemy' &&
            script?.dataset.curioidReady === 'true';
        }, null, { timeout: 12000 });
        const binderState = await page.evaluate(() => {
          const root = document.querySelector('#room-food-alchemy .room-mount');
          const script = document.querySelector('script[data-curioid-os-module="food-alchemy"]');
          return {
            ready: root?.dataset.curioidOsBinderReady || '',
            loading: root?.dataset.curioidOsBinderLoading || '',
            scriptReady: script?.dataset.curioidReady || '',
            integrity: script?.integrity || '',
            crossOrigin: script?.crossOrigin || '',
            scriptOrigin: script?.src ? new URL(script.src).origin : '',
            pageOrigin: location.origin,
            binderRegistered: typeof window.CurioidOperatingSystemBinders?.['food-alchemy']
          };
        });
        assert.equal(binderState.ready, 'food-alchemy');
        assert.equal(binderState.loading, '');
        assert.equal(binderState.scriptReady, 'true');
        assert.match(binderState.integrity, /^sha384-/);
        assert.equal(binderState.integrity, 'sha384-A1pfXV8faryAQcu9DQJe/lKaKtAz1PZmki0P5a+gFZvBqQuNK4z6wsT9cbm/UGYb');
        assert.equal(binderState.crossOrigin, 'anonymous');
        assert.equal(binderState.scriptOrigin, binderState.pageOrigin);
        assert.equal(binderState.binderRegistered, 'function');
      }

      // Only acknowledge the non-destructive first-use information notice.
      const notesDialog = page.locator('#curioid-important-notes');
      if (await notesDialog.count() && await notesDialog.evaluate(node => node.open)) {
        const acknowledge = notesDialog.getByText(/got it/i).last();
        if (await acknowledge.count()) await acknowledge.click({ timeout: 3000 });
        else if (await notesDialog.locator('button').count()) await notesDialog.locator('button').last().click({ timeout: 3000 });
        await notesDialog.waitFor({ state: 'hidden', timeout: 5000 });
      }

      if (project === 'dreamforger') {
        phase = 'checking DREAMFORGER quote calculator';
        const studio = room.frameLocator('iframe[data-dreamforger-frame]');
        assert.match(await studio.locator('html').evaluate(node => node.ownerDocument.title), /VISIONS SHAPER DELUXE/i, 'The standalone studio tab title changed.');
        assert.equal(await studio.locator('a.brand').getAttribute('aria-label'), 'DREAMFORGER home', 'The visible operating-system brand was not restored.');
        await studio.locator('button.nav-item[data-view="studio"]').click({ timeout: 10000 });
        await studio.locator('#studioOpenCareer').click({ timeout: 10000 });
        await studio.locator('#careerTabQuote').click({ timeout: 10000 });
        const quoteOutput = studio.locator('#quoteOutput');
        await quoteOutput.waitFor({ state: 'visible', timeout: 10000 });
        const quoteText = await quoteOutput.innerText();
        assert.match(quoteText, /CORE LABOUR/i, 'Career Suite quote calculator did not render its cost breakdown.');
        assert.match(quoteText, /ESTIMATED TOTAL/i, 'Career Suite quote calculator did not render its total.');
        assert.match(quoteText, /€/u, 'Career Suite quote calculator did not format a currency total.');
      }

      // Inventory the rendered interactive surface of every project without activation.
      const inventory = await room.evaluate(root => {
        const mount = root.querySelector('.room-mount');
        if (!mount) return { project: root.dataset.room || '', controlCount: 0, controls: [], missingNames: 0, duplicateIds: [] };
        const candidates = [...mount.querySelectorAll('button,a[href],input:not([type="hidden"]),select,textarea,[role="button"],[role="tab"],[role="menuitem"],[contenteditable="true"],[tabindex]:not([tabindex="-1"])')];
        const idCounts = new Map();
        for (const node of mount.querySelectorAll('[id]')) idCounts.set(node.id, (idCounts.get(node.id) || 0) + 1);
        const duplicateIds = [...idCounts].filter(([, count]) => count > 1).map(([id]) => id);
        const controls = candidates.map((node, controlIndex) => {
          const labelledByIds = (node.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
          const labelledBy = labelledByIds.map(id => mount.querySelector('[id="' + CSS.escape(id) + '"]')?.textContent || '').join(' ');
          const nativeLabels = node.labels ? [...node.labels].map(label => label.textContent || '') : [];
          const explicitLabel = node.getAttribute('aria-label') || labelledBy || nativeLabels.join(' ') ||
            node.closest('label')?.textContent || node.getAttribute('title') || node.getAttribute('alt') || node.getAttribute('placeholder') || node.textContent || '';
          const name = String(explicitLabel || '').replace(/\s+/g, ' ').trim().slice(0, 180);
          const type = node.getAttribute('type') || node.tagName.toLowerCase();
          const signature = [node.tagName.toLowerCase(), type, node.id || '', node.getAttribute('data-action') || node.getAttribute('data-action-id') || '', name].join('|');
          const sensitive = /\b(delete|erase|wipe|reset|clear all|format|remove|uninstall|overwrite|restore|permission|grant|revoke|camera|microphone|filesystem|folder access|purchase|payment|send|submit|upload|download|import|export|backup|save)\b/i.test(name + ' ' + signature);
          const kind = sensitive ? 'manual-review-side-effect' : node.matches('a[href]') ? 'navigation' : node.matches('input,select,textarea,[contenteditable="true"]') ? 'input-or-state' : 'ordinary-control';
          const contextHost = node.closest('label,.tool-control,.kineta-control,.eno-field,.retro-field,.control-row,.setting-row') || node.parentElement;
          const contextText = String(contextHost?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220);
          const debug = !name && node.matches('input[type="range"]') ? {
            labelCount: nativeLabels.length,
            nearestLabel: String(node.closest('label')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220),
            contextText,
            outerHTML: node.outerHTML.slice(0, 500)
          } : undefined;
          return { ref: (root.dataset.room || 'project') + ':' + (controlIndex + 1), tag: node.tagName.toLowerCase(), type, id: node.id || '', authoredAction: node.getAttribute('data-action') || node.getAttribute('data-action-id') || '', name, named: Boolean(name), kind, disabled: Boolean(node.disabled), hidden: !node.getClientRects().length || node.hidden, ...(debug ? { debug } : {}) };
        });
        return { project: root.dataset.room || '', controlCount: controls.length, missingNames: controls.filter(item => !item.named).length, duplicateIds, controls };
      });
      actionInventory.push({ category, ...inventory });
      fs.writeFileSync('curioid-action-inventory.partial.json', JSON.stringify({
        generatedAt: new Date().toISOString(),
        release,
        catalogueCount: allProjects.length,
        mountedCount: actionInventory.length,
        totalControls: actionInventory.reduce((sum, item) => sum + (item.controlCount || 0), 0),
        controlsWithoutDetectedNames: actionInventory.reduce((sum, item) => sum + (item.missingNames || 0), 0),
        duplicateIds: actionInventory.flatMap(item => item.duplicateIds.map(id => ({ project: item.project, id }))),
        projects: actionInventory
      }, null, 2));

      // Measure every project's window at narrow phone and desktop widths.
      {
        for (const width of [320, 360, 375, 768, 1024, 1365]) {
          await page.setViewportSize({ width, height: 800 });
          const layout = await room.evaluate(root => {
            const mount = root.querySelector('.room-mount');
            if (!mount) return { mount: false };
            const rect = mount.getBoundingClientRect();
            const overflows = [...mount.querySelectorAll('button,input,select,textarea,[role="dialog"],.eno-window,.aether-node-layer')]
              .filter(node => node.getClientRects().length && !node.hidden && getComputedStyle(node).visibility !== 'hidden')
              .map(node => {
                const style = getComputedStyle(node);
                let ancestor = node.parentElement;
                let intentionallyContained = false;
                while (ancestor && ancestor !== mount) {
                  const overflowX = getComputedStyle(ancestor).overflowX;
                  if (['auto', 'scroll', 'hidden', 'clip'].includes(overflowX)) { intentionallyContained = true; break; }
                  ancestor = ancestor.parentElement;
                }
                return { node, rect: node.getBoundingClientRect(), style, intentionallyContained };
              })
              .filter(item => item.rect.width > 0 && ((!item.intentionallyContained &&
                (item.rect.left < rect.left - 4 || item.rect.right > rect.right + 4)) ||
                (!['INPUT', 'TEXTAREA'].includes(item.node.tagName) && item.node.scrollWidth > item.node.clientWidth + 8 && !['auto', 'scroll', 'visible'].includes(item.style.overflowX))))
              .slice(0, 8)
              .map(item => ({ tag: item.node.tagName.toLowerCase(), id: item.node.id || '', className: String(item.node.className || '').slice(0, 80), left: Math.round(item.rect.left), right: Math.round(item.rect.right), width: item.node.clientWidth, scrollWidth: item.node.scrollWidth }));
            return { mount: true, mountWidth: Math.round(rect.width), overflows };
          });
          if (!layout.mount || layout.overflows?.length) layoutFindings.push({ project, width, layout });
        }
      }
      await page.setViewportSize({ width: 1365, height: 900 });
      await heading.click({ timeout: 8000 });
      await page.waitForFunction(id => document.getElementById(`room-${id}`)?.dataset.loaded === 'false', project, { timeout: 8000 });
      if (project === 'food-alchemy') {
        await page.waitForFunction(() => {
          const root = document.querySelector('#room-food-alchemy .room-mount');
          return root && !root.dataset.curioidOsBinderLoading && !root.dataset.curioidOsBinderReady;
        }, null, { timeout: 5000 });
      }
    }
    assert.deepEqual(loadFailures, []);
    const unnamedControls = actionInventory.flatMap(item => item.controls
      .filter(control => !control.named)
      .map(control => ({ project: item.project, ref: control.ref, tag: control.tag, type: control.type, hidden: control.hidden })));
    assert.deepEqual(unnamedControls, [],
      'Every mounted catalogue control must have a detected accessible name. Add an aria-label or an associated visible label to intentionally hidden controls.');
    const duplicateProjectIds = actionInventory.flatMap(item => item.duplicateIds.map(id => ({ project: item.project, id })));
    assert.deepEqual(duplicateProjectIds, [], 'Project templates must not contain duplicate element IDs.');
    fs.writeFileSync('curioid-action-inventory.json', JSON.stringify({
      generatedAt: new Date().toISOString(),
      release,
      catalogueCount: allProjects.length,
      mountedCount: projectsToOpen.length,
      totalControls: actionInventory.reduce((sum, item) => sum + (item.controlCount || 0), 0),
      controlsWithoutDetectedNames: actionInventory.reduce((sum, item) => sum + (item.missingNames || 0), 0),
      duplicateIds: actionInventory.flatMap(item => item.duplicateIds.map(id => ({ project: item.project, id }))),
      projects: actionInventory
    }, null, 2));
    console.log('Mounted and closed all ' + projectsToOpen.length + ' catalogue project windows. Action inventory: ' +
      actionInventory.reduce((sum, item) => sum + (item.controlCount || 0), 0) + ' controls; ' +
      actionInventory.reduce((sum, item) => sum + (item.missingNames || 0), 0) +
      ' without a detected name. Controls were classified but not blindly activated.');
    if (layoutFindings.length) console.log('Responsive layout findings:', JSON.stringify(layoutFindings.slice(0, 30)));

    phase = 'testing catalogue search';
    await page.locator('#projectSearch').fill('music');
    await page.waitForTimeout(150);
    assert.ok(await page.locator('#categorySections .room-window:not([hidden])').count() > 0, 'Search returned no music matches.');
    await page.locator('#clearProjectSearch').click();
    await page.locator('#projectSearch').fill('');

    phase = 'checking standalone application boot contracts';
    const standaloneRoutes = [
      ['dark-looper', 'music-audio-apps.html', 'dark-looper', '#studio-looper'],
      ['vanta-deck', 'applications-tools-apps.html', 'vanta-deck', '#studio-vanta'],
      ['devtoys', 'applications-tools-apps.html', 'devtoys', '[data-glitchyard-app]']
    ];
    for (const [app, file, hash, selector] of standaloneRoutes) {
      const standalone = await context.newPage();
      standalone.setDefaultTimeout(8000);
      const errors = [];
      standalone.on('pageerror', error => errors.push(error.message));
      await standalone.goto(`${BASE}/${file}#${hash}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await standalone.waitForFunction(expected => document.body?.dataset.app === expected, app, { timeout: 12000 });
      await standalone.locator(selector).waitFor({ state: 'visible', timeout: 12000 });
      if (app === 'dark-looper') {
        assert.match(await standalone.title(), /D4RK L00P3R/i, 'D4RK L00P3R should identify itself in the browser tab.');
        const metadata = await standalone.evaluate(() => ({
          description: document.querySelector('meta[name="description"]')?.content || '',
          robots: document.querySelector('meta[name="robots"]')?.content || ''
        }));
        assert.ok(metadata.description.length >= 40, 'D4RK L00P3R should have a useful standalone description.');
        assert.match(metadata.robots, /noindex/i, 'D4RK L00P3R should retain its intentional noindex policy.');
        const pads = standalone.locator('#padsGrid .pad');
        assert.equal(await pads.count(), 12);
        const before = (await standalone.locator('#mpcStatus').innerText()).trim();
        await pads.first().click();
        await standalone.waitForFunction(() => /PAD HIT:|AUDIO READY REQUIRED/.test(document.querySelector('#mpcStatus')?.textContent || ''), null, { timeout: 10000 });
        assert.notEqual((await standalone.locator('#mpcStatus').innerText()).trim(), before, 'D4RK L00PER pad interaction did not update status.');
      }
      if (app === 'vanta-deck') {
        assert.match(await standalone.title(), /VANTA DECK/i, 'VANTA DECK should identify itself in the browser tab.');
        const metadata = await standalone.evaluate(() => ({
          description: document.querySelector('meta[name="description"]')?.content || '',
          robots: document.querySelector('meta[name="robots"]')?.content || ''
        }));
        assert.ok(metadata.description.length >= 40, 'VANTA DECK should have a useful standalone description.');
        assert.match(metadata.robots, /noindex/i, 'VANTA DECK should retain its intentional noindex policy.');
        assert.equal(await standalone.locator('[data-zt-tab]').count(), 3);
        for (const tab of ['life','tools','pc']) {
          await standalone.locator(`[data-zt-tab="${tab}"]`).click();
          assert.equal(await standalone.locator(`#zt-panel-${tab}`).evaluate(node => !node.classList.contains('zt-hidden')), true,
            `VANTA DECK ${tab} tab did not switch panels.`);
        }

        // Exercise the non-destructive path first, then confirm the explicit
        // session reset against disposable browser state.
        await standalone.locator('[data-zt-tab="tools"]').click();
        const textInput = standalone.locator('#zt-text-input');
        const textOutput = standalone.locator('#zt-text-output');
        await textInput.fill('curioid session reset regression');
        await standalone.locator('[data-zt-action="text-stats"]').click();
        await standalone.waitForFunction(() => /Words:\s*4/.test(document.querySelector('#zt-text-output')?.value || ''), null, { timeout: 5000 });
        const beforeCancelledReset = await textOutput.inputValue();
        assert.ok(beforeCancelledReset.includes('curioid session reset regression'));

        let cancelWipeConfirmationSeen = false;
        standalone.once('dialog', dialog => {
          cancelWipeConfirmationSeen = dialog.type() === 'confirm';
          void dialog.dismiss();
        });
        await standalone.locator('[data-zt-action="wipe"]').click();
        assert.equal(cancelWipeConfirmationSeen, true, 'VANTA DECK Clear Session must request confirmation.');
        assert.equal(await textInput.inputValue(), 'curioid session reset regression',
          'Cancelling VANTA DECK Clear Session must preserve the input.');
        assert.equal(await textOutput.inputValue(), beforeCancelledReset,
          'Cancelling VANTA DECK Clear Session must preserve generated results.');

        let acceptWipeConfirmationSeen = false;
        standalone.once('dialog', dialog => {
          acceptWipeConfirmationSeen = dialog.type() === 'confirm';
          void dialog.accept();
        });
        await standalone.locator('[data-zt-action="wipe"]').click();
        assert.equal(acceptWipeConfirmationSeen, true, 'VANTA DECK Clear Session must request confirmation.');
        assert.equal(await textInput.inputValue(), '', 'Confirming VANTA DECK Clear Session must clear its input.');
        assert.equal(await textOutput.inputValue(), '', 'Confirming VANTA DECK Clear Session must clear generated results.');
        await standalone.waitForFunction(() => /Session data wiped/i.test(document.body.textContent || ''), null, { timeout: 5000 });
      }
      if (app === 'devtoys') {
        assert.match(await standalone.title(), /DevToys.*CURIOID Developer Tools/i,
          'DevToys should identify itself in the browser tab when selected.');
        assert.ok(await standalone.locator('.dt-tool-link').count() >= 30);
        await standalone.locator('[data-dt-input]').fill('{"curioid":"smoke","items":[1,2,3]}');
        await standalone.locator('[data-dt-run]').click();
        await standalone.waitForFunction(() => (document.querySelector('[data-dt-output]')?.textContent || '').includes('"curioid"'), null, { timeout: 10000 });
        assert.equal(JSON.parse(await standalone.locator('[data-dt-output]').innerText()).curioid, 'smoke');
      }
      assert.deepEqual(errors, [], `${app} standalone launch generated page errors.`);
      await standalone.close();
    }

    phase = 'testing Chroma Loom standalone interactions and export';
    const standaloneContext = await browser.newContext({
      viewport: { width: 1365, height: 900 },
      acceptDownloads: true,
      serviceWorkers: 'block'
    });
    try {
      const chroma = await standaloneContext.newPage();
      const chromaErrors = [];
      chroma.on('pageerror', error => chromaErrors.push(error.message));
      await chroma.goto(`${BASE}/chroma-loom.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      assert.match(await chroma.title(), /CHROMA LOOM/i, 'Chroma Loom should identify itself in the browser tab.');
      const chromaMetadata = await chroma.evaluate(() => ({
        description: document.querySelector('meta[name="description"]')?.content || '',
        robots: document.querySelector('meta[name="robots"]')?.content || ''
      }));
      assert.ok(chromaMetadata.description.length >= 50, 'Chroma Loom should have a useful standalone description.');
      assert.match(chromaMetadata.robots, /noindex/i, 'Chroma Loom should retain its intentional noindex policy.');
      await chroma.locator('#uiSwatches button').first().waitFor({ state: 'visible', timeout: 12000 });
      const startingMoves = Number((await chroma.locator('#uiMoves').innerText()).trim());
      assert.equal(startingMoves, 13, 'Chroma Loom should start with its documented 13 moves.');
      await chroma.locator('#uiPalette').selectOption('bauhaus');
      await chroma.locator('#uiWeave').selectOption('rings');
      await chroma.locator('#uiHints').click();
      assert.equal(await chroma.locator('#uiHints').evaluate(node => node.classList.contains('on')), true);
      await chroma.locator('#uiGlyphs').click();
      assert.equal(await chroma.locator('#uiGlyphs').evaluate(node => node.classList.contains('on')), true);
      await chroma.locator('#uiSound').click();
      assert.equal(await chroma.locator('#uiSound').evaluate(node => node.classList.contains('on')), false);
      const playableSwatch = chroma.locator('#uiSwatches button:not(:disabled)').first();
      await playableSwatch.click();
      await chroma.waitForFunction(() => Number(document.querySelector('#uiMoves')?.textContent) === 12, null, { timeout: 5000 });
      assert.equal(await chroma.locator('#uiUndo').isEnabled(), true, 'A successful colour move should enable Undo.');
      await chroma.locator('#uiUndo').click();
      await chroma.waitForFunction(() => Number(document.querySelector('#uiMoves')?.textContent) === 13, null, { timeout: 5000 });
      const chromaDownloadPromise = chroma.waitForEvent('download');
      await chroma.locator('#uiSave').click();
      const chromaDownload = await chromaDownloadPromise;
      assert.match(chromaDownload.suggestedFilename(), /^chroma-loom-ring-\d+\.png$/);
      const chromaPath = await chromaDownload.path();
      assert.ok(chromaPath, 'Chroma Loom export did not create a downloadable file.');
      const pngHeader = fs.readFileSync(chromaPath).subarray(0, 8);
      assert.deepEqual([...pngHeader], [137, 80, 78, 71, 13, 10, 26, 10], 'Chroma Loom export is not a valid PNG.');
      await chroma.locator('#uiReset').click();
      await chroma.waitForFunction(() => Number(document.querySelector('#uiMoves')?.textContent) === 13, null, { timeout: 5000 });
      for (const width of [320, 375, 768, 1365]) {
        await chroma.setViewportSize({ width, height: 800 });
        const geometry = await chroma.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
          canvas: document.querySelector('#canvas')?.getBoundingClientRect().width || 0
        }));
        assert.ok(geometry.document <= geometry.viewport + 2, `Chroma Loom horizontal overflow at ${width}px: ${JSON.stringify(geometry)}`);
        assert.ok(geometry.canvas > 0, `Chroma Loom canvas disappeared at ${width}px.`);
      }
      assert.deepEqual(chromaErrors, [], 'Chroma Loom standalone generated browser errors.');
      await chroma.close();

      phase = 'testing Curioids standalone gameplay, local forms and backup recovery';
      const curioids = await standaloneContext.newPage();
      const curioidsErrors = [];
      curioids.on('pageerror', error => curioidsErrors.push(error.message));
      await curioids.goto(`${BASE}/curioids.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      assert.match(await curioids.title(), /Curioids.*Creature Arena/i, 'Curioids should identify itself in the browser tab.');
      // Curioids deliberately presents a first-visit, non-destructive egg-hunt
      // guide. Dismiss only that explanation; do not turn Egg Hunt on or alter
      // collection/save state as part of test setup.
      const eggGuide = curioids.locator('#egg-hunt-guide');
      const eggGuideClose = curioids.locator('#egg-hunt-guide-close');
      await eggGuideClose.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      if (await eggGuide.evaluate(node => Boolean(node?.open))) {
        await eggGuideClose.click({ timeout: 5000 });
        await eggGuide.waitFor({ state: 'hidden', timeout: 5000 });
      }
      await curioids.locator('.tab-btn[data-tab="world"]').click();
      assert.equal(await curioids.locator('.tab-btn[data-tab="world"]').evaluate(node => node.classList.contains('active')), true,
        'Curioids world tab should activate before its controls are exercised.');
      await curioids.locator('#btn-feed').waitFor({ state: 'visible', timeout: 12000 });
      const feedCount = async () => Number((await curioids.locator('#feed-count').innerText()).trim());
      const initialFeed = await feedCount();
      await curioids.locator('.tab-btn[data-tab="pool"]').click();
      assert.equal(await curioids.locator('.tab-btn[data-tab="pool"]').evaluate(node => node.classList.contains('active')), true);
      await curioids.locator('#btn-auto-pool').click();
      assert.match((await curioids.locator('#pool-count-label').innerText()).trim(), /\d+ \/ 20/);
      await curioids.locator('.tab-btn[data-tab="world"]').click();
      assert.equal(await curioids.locator('.tab-btn[data-tab="world"]').evaluate(node => node.classList.contains('active')), true);
      await curioids.locator('#btn-feed').click();
      assert.equal(await feedCount(), initialFeed + 1, 'Feed action did not update its local counter.');
      await curioids.locator('#btn-ping').click();
      assert.match(await curioids.locator('#toast-container').innerText(), /Ping sent/i);
      await curioids.locator('#calc-a').fill('12');
      await curioids.locator('#calc-b').fill('13');
      await curioids.locator('#calc-form button[type="submit"]').click();
      assert.match(await curioids.locator('#calc-result').innerText(), /156/);
      const notePayload = '<img src=x onerror=alert(1)> hello';
      await curioids.locator('#note-input').fill(notePayload);
      await curioids.locator('#note-form button[type="submit"]').click();
      assert.equal(await curioids.locator('#note-output').innerText(), 'Posted: "' + notePayload + '"');
      assert.equal(await curioids.locator('#note-output img').count(), 0, 'Curioids rendered note text as HTML instead of plain text.');
      await curioids.locator('#theme-toggle').click();
      assert.equal(await curioids.locator('body').evaluate(node => node.classList.contains('light-theme')), true);
      await curioids.locator('.tab-btn[data-tab="arena"]').click();
      assert.equal(await curioids.locator('.tab-btn[data-tab="arena"]').evaluate(node => node.classList.contains('active')), true);
      await curioids.waitForFunction(() => {
        try {
          const state = JSON.parse(localStorage.getItem('curioids_save_v4') || 'null');
          return Number.isFinite(state?.feedCount);
        } catch (_) { return false; }
      }, null, { timeout: 8000 });
      const savedFeedCount = await feedCount();
      const saveDownloadPromise = curioids.waitForEvent('download');
      await curioids.locator('#btn-export-save').click();
      const saveDownload = await saveDownloadPromise;
      assert.match(saveDownload.suggestedFilename(), /^curioids-arena-save-.*\.json$/);
      const savePath = await saveDownload.path();
      assert.ok(savePath, 'Curioids save export did not create a downloadable file.');
      const backup = JSON.parse(fs.readFileSync(savePath, 'utf8'));
      assert.equal(backup.format, 'curioids-arena-save');
      assert.equal(backup.version, 1);
      assert.equal(backup.state.feedCount, savedFeedCount, 'Curioids backup did not include the current feed state.');
      await curioids.locator('.tab-btn[data-tab="world"]').click();
      assert.equal(await curioids.locator('.tab-btn[data-tab="world"]').evaluate(node => node.classList.contains('active')), true,
        'Curioids world tab must be active before feeding again.');
      await curioids.locator('#btn-feed').click();
      assert.equal(await feedCount(), savedFeedCount + 1);
      await curioids.waitForFunction(expected => {
        try {
          const stored = JSON.parse(localStorage.getItem('curioids_save_v4') || 'null');
          return stored?.feedCount === expected;
        } catch (_) { return false; }
      }, savedFeedCount + 1, { timeout: 8000 });
      await curioids.locator('.tab-btn[data-tab="arena"]').click();
      assert.equal(await curioids.locator('.tab-btn[data-tab="arena"]').evaluate(node => node.classList.contains('active')), true,
        'Curioids arena tab must be active before importing a save.');
      const [saveChooser] = await Promise.all([
        curioids.waitForEvent('filechooser'),
        curioids.locator('#btn-import-save').click()
      ]);
      assert.equal(await saveChooser.element().getAttribute('id'), 'save-import-file',
        'Curioids import button must open its own arena-save file input.');
      await saveChooser.setFiles([]);
      await curioids.evaluate(() => {
        window.__curioidOriginalConfirm = window.confirm;
        window.__curioidConfirmMessages = [];
        window.confirm = message => {
          window.__curioidConfirmMessages.push(String(message));
          return true;
        };
      });
      const backupText = fs.readFileSync(savePath, 'utf8');
      await curioids.locator('#save-import-file').evaluate((input, text) => {
        const file = new File([text], 'curioids-arena-save-smoke.json', { type: 'application/json' });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, backupText);
      await curioids.waitForFunction(() => /Arena save restored and verified|Import failed:/i.test(document.querySelector('#toast-container')?.textContent || ''), null, { timeout: 12000 });
      const importToast = await curioids.locator('#toast-container').innerText();
      assert.match(importToast, /Arena save restored and verified/i, 'Curioids save restore failed: ' + importToast);
      const importConfirmation = await curioids.evaluate(() => window.__curioidConfirmMessages?.[0] || '');
      assert.match(importConfirmation, /Import this arena save/i, 'Curioids import must explicitly confirm replacing the arena save.');
      await curioids.evaluate(() => {
        if (window.__curioidOriginalConfirm) window.confirm = window.__curioidOriginalConfirm;
      });
      await curioids.waitForFunction(expected => {
        try {
          const stored = JSON.parse(localStorage.getItem('curioids_save_v4') || 'null');
          return stored?.feedCount === expected;
        } catch (_) { return false; }
      }, savedFeedCount, { timeout: 12000 });
      assert.equal(await feedCount(), savedFeedCount, 'Curioids did not restore the exported local save state.');
      const beforeCancelledReset = await feedCount();
      curioids.once('dialog', dialog => void dialog.dismiss());
      await curioids.locator('#reset-save').click();
      assert.equal(await feedCount(), beforeCancelledReset, 'Cancelling Curioids reset changed saved progress.');
      await curioids.evaluate(() => {
        window.__curioidConfirmMessages = [];
        window.confirm = message => {
          window.__curioidConfirmMessages.push(String(message));
          return true;
        };
      });
      await curioids.locator('#save-import-file').evaluate(input => {
        const file = new File(['{"format":"not-a-curioids-save"}'], 'invalid-curioids-save.json', { type: 'application/json' });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await curioids.waitForFunction(() => /Import failed/i.test(document.querySelector('#toast-container')?.textContent || ''), null, { timeout: 8000 });
      await curioids.evaluate(() => {
        if (window.__curioidOriginalConfirm) window.confirm = window.__curioidOriginalConfirm;
      });
      assert.equal(await feedCount(), beforeCancelledReset, 'Invalid Curioids import changed saved progress.');
      for (const width of [320, 360, 375, 768, 1365]) {
        await curioids.setViewportSize({ width, height: 800 });
        const geometry = await curioids.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth
        }));
        assert.ok(geometry.document <= geometry.viewport + 2, `Curioids horizontal overflow at ${width}px: ${JSON.stringify(geometry)}`);
      }
      assert.deepEqual(curioidsErrors, [], 'Curioids standalone generated browser errors.');
      await curioids.close();
    } finally {
      await standaloneContext.close();
    }

    phase = 'checking responsive homepage widths';
    const mobilePage = await context.newPage();
    mobilePage.setDefaultTimeout(8000);
    await mobilePage.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    for (const width of [320, 360, 375, 414, 560, 768, 900, 1024, 1365]) {
      await mobilePage.setViewportSize({ width, height: 800 });
      const dimensions = await mobilePage.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: document.documentElement.scrollWidth
      }));
      assert.ok(dimensions.document <= dimensions.viewport + 2, `Homepage horizontal overflow at ${width}px: ${JSON.stringify(dimensions)}`);
    }

    phase = 'running Health Check regression diagnostics';
    await page.setViewportSize({ width: 1056, height: 800 });
    await page.locator('#openControlCenter').click();
    const dialog = page.locator('#siteControlCenter');
    await dialog.waitFor({ state: 'visible', timeout: 8000 });
    const healthRun = dialog.locator('[data-health-run]');
    assert.equal(await healthRun.count(), 1, 'Expected exactly one Health Check run/download control.');
    await healthRun.click();
    await page.waitForFunction(() => {
      const button = document.querySelector('#siteControlCenter [data-health-run]');
      const state = document.querySelector('#siteControlCenter [data-health-state]')?.textContent?.trim();
      return button && button.getAttribute('data-running') !== 'true' && state && !['NOT RUN', 'CHECKING'].includes(state);
    }, null, { timeout: 150000 });
    const rows = await dialog.locator('[data-health-results] li').count();
    assert.ok(rows >= 20, `Health Check completed too few diagnostics (${rows}).`);
    const census = await page.evaluate(() => window.__CURIOID_HEALTH_WHOLE_SITE_CENSUS || null);
    if (census) assert.equal(census.hardIssues, 0, `Health Check found hard site security/render issues: ${JSON.stringify(census)}`);
    const reportHref = await healthRun.getAttribute('href');
    const reportName = await healthRun.getAttribute('download');
    assert.ok(reportHref?.startsWith('blob:'), 'Health Check did not prepare a local TXT report.');
    assert.ok(reportName, 'Health Check report has no download filename.');

    if (failures.length) throw new Error(`Browser errors:\n${failures.slice(0, 80).join('\n')}`);
    console.log(`CURIOID bounded browser smoke passed in ${Math.round((Date.now() - startedAt) / 1000)}s. Projects: ${projectsToOpen.length}; categories: ${categories.length}; unique preview colors: ${previewAudit.uniqueColors}; Health Check rows: ${rows}.`);
    console.log('No generic button sweep was run: destructive, upload, download, reset and save actions were not auto-activated.');
  } catch (error) {
    const diagnostic = [
      'CURIOID BROWSER SMOKE FAILURE',
      `Phase: ${phase}`,
      `Elapsed: ${Math.round((Date.now() - startedAt) / 1000)} seconds`,
      `Page: ${activePage?.url?.() || 'not created'}`,
      `Error: ${String(error?.stack || error).slice(0, 12000)}`,
      `Captured browser errors: ${JSON.stringify(failures.slice(-80), null, 2)}`
    ].join('\n\n');
    try { fs.writeFileSync('/tmp/curioid-browser-smoke-failure.txt', diagnostic, 'utf8'); } catch (_) {}
    if (activePage && !activePage.isClosed()) {
      try {
        await Promise.race([
          activePage.screenshot({path:'/tmp/curioid-browser-smoke-failure.png',fullPage:false,animations:'disabled'}),
          new Promise((_,reject)=>setTimeout(()=>reject(new Error('Failure screenshot timed out')),3500))
        ]);
      } catch (_) {}
    }
    throw error;
  } finally {
    clearTimeout(watchdog);
    if (browser) await browser.close().catch(() => {});
  }
})().catch(error => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
