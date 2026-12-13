import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CURIOID_ROOT_URL || 'http://127.0.0.1:4311/').replace(/\/?$/, '/');
const browser = await chromium.launch({ headless: true });
const errors = [];
function watch(page, label) {
  page.on('pageerror', error => errors.push(label + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(label + ' console: ' + message.text());
  });
}
async function openProject(page, id, selector) {
  const response = await page.goto(base, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, id + ' must return HTTP 200.');
  try {
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 15000 });
  } catch (error) {
    const state = await page.evaluate(() => ({
      title: document.title,
      api: typeof window.CurioidNavigateToProject,
      projects: typeof window.CurioidProjects,
      scripts: [...document.scripts].map(item => ({ src: item.src, ready: item.readyState || 'loaded' })).filter(item => /site-runtime|projects-core|service/.test(item.src)),
      resources: performance.getEntriesByType('resource').map(item => item.name).filter(name => /site-runtime|projects-category|projects-core/.test(name)).slice(-20),
      body: (document.body?.innerText || '').slice(0, 900)
    }));
    throw new Error(id + ' homepage runtime did not expose its navigation API: ' + JSON.stringify({ state, browserErrors: errors.slice(-12), cause: error.message }));
  }
  await page.evaluate(projectId => window.CurioidNavigateToProject(projectId), id);
  try {
    await page.locator(selector).waitFor({ state: 'visible', timeout: 12000 });
    // First-visit onboarding notes are global to the site, not part of an app.
    // Close them in this isolated test profile so they cannot intercept app
    // controls after the app has mounted.
    await page.evaluate(() => {
      for (const dialog of document.querySelectorAll('dialog[open]')) {
        try { dialog.close?.(); } catch (_) {}
        dialog.removeAttribute('open');
      }
    });
  } catch (error) {
    const state = await page.evaluate(projectId => {
      const room = document.getElementById('room-' + projectId);
      const mount = room?.querySelector('.room-mount');
      return {
        roomExists: Boolean(room),
        roomClass: room?.className || null,
        roomLoaded: room?.dataset.loaded || null,
        roomLoading: room?.dataset.loading || null,
        roomBusy: room?.getAttribute('aria-busy'),
        bodyHidden: room?.querySelector('.room-body')?.hidden ?? null,
        mountText: (mount?.innerText || '').slice(0, 1000),
        mountHtml: (mount?.innerHTML || '').slice(0, 2500),
        registered: Boolean(window.CurioidProjects?.ids?.includes(projectId)),
        moduleIds: window.CurioidProjects?.ids?.slice?.(-25) || [],
        assetFailure: window.__CURIOID_LAST_ASSET_LOAD_FAILURE || null,
        loadedCategories: performance.getEntriesByType('resource').map(item => item.name).filter(name => /projects-category|projects-styles/.test(name)).slice(-12)
      };
    }, id);
    throw new Error(id + ' did not mount selector ' + selector + ': ' + JSON.stringify({ state, browserErrors: errors.slice(-20), cause: error.message }));
  }
}
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, serviceWorkers: 'block', acceptDownloads: true, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  watch(page, 'core-apps');

  // Moth Census: launch, mouse/touch-style click, keyboard aim, decoy aid and reset.
  await openProject(page, 'moth-census', '.moth-census-canvas');
  const mothCanvas = page.locator('.moth-census-canvas');
  await page.locator('[data-action="moth-start"]').click();
  await page.waitForFunction(() => (document.querySelector('[data-moth-status]')?.textContent || '').includes('SURVEY ACTIVE'));
  await mothCanvas.click();
  await page.waitForFunction(() => Number(document.querySelector('[data-moth-score]')?.textContent || 0)
    + Number(document.querySelector('[data-moth-misses]')?.textContent || 0) === 1);
  await mothCanvas.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => Number(document.querySelector('[data-moth-score]')?.textContent || 0)
    + Number(document.querySelector('[data-moth-misses]')?.textContent || 0) === 2);
  await page.locator('[data-action="moth-hint"]').click();
  assert.equal(await page.locator('[data-action="moth-hint"]').textContent(), 'Hide decoys');
  await page.locator('[data-action="moth-reset"]').click();
  assert.equal(await page.locator('[data-moth-score]').textContent(), '0');
  console.log('Moth Census browser checks passed: launch, pointer, keyboard, hint, reset.');

  // Idea Tumbler: all new ideation fields, remix, local save/load and export.
  await openProject(page, 'idea-tumbler', '[data-idea-title]');
  await page.locator('[data-select="idea-method"]').selectOption('scamper');
  await page.locator('[data-idea-anchor]').fill('a pocket-sized museum');
  await page.locator('[data-action="idea-tumble"]').click();
  assert.match((await page.locator('[data-idea-pitch]').textContent()) || '', /pocket-sized museum/i);
  assert.ok((await page.locator('[data-idea-first]').textContent())?.length > 8, 'A practical first prototype must be present.');
  assert.ok((await page.locator('[data-idea-test]').textContent())?.length > 8, 'A first-test question must be present.');
  await page.locator('[data-action="idea-remix"]').click();
  assert.match((await page.locator('[data-idea-method-label]').textContent()) || '', /REMIX/i);
  const extraMethods = [
    ['matrix','COMBINATION MATRIX'],
    ['analogy','SYSTEM ANALOGY'],
    ['constraint','IMPOSSIBLE RULE'],
    ['blossom','IDEA EXPANSION'],
    ['contradiction','CREATIVE TENSION'],
    ['perspective','POINT OF VIEW'],
    ['artifact','FOUND ARTIFACT']
  ];
  for (const [method,label] of extraMethods) {
    await page.locator('[data-select="idea-method"]').selectOption(method);
    await page.locator('[data-action="idea-tumble"]').click();
    assert.match((await page.locator('[data-idea-method-label]').textContent()) || '', new RegExp(label));
    assert.ok((await page.locator('[data-idea-bridge]').textContent())?.length > 12, method + ' must explain its creative connection.');
  }
  await page.locator('[data-action="idea-save"]').click();
  await page.waitForFunction(() => {
    try {
      const value = JSON.parse(localStorage.getItem('curioid-idea-seeds-v1') || '[]');
      return value.length === 1 && Boolean(value[0].bridge && value[0].test && value[0].twist && value[0].first);
    } catch { return false; }
  });
  const savedTitle = await page.locator('[data-idea-title]').textContent();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await openProject(page, 'idea-tumbler', '[data-idea-title]');
  await page.locator('[data-seed-load]').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('[data-seed-load]').first().click();
  assert.equal(await page.locator('[data-idea-title]').textContent(), savedTitle);
  assert.ok((await page.locator('[data-idea-bridge]').textContent())?.length > 8);
  await page.evaluate(() => {
    window.__curioidVaultNotices = [];
    window.addEventListener('curioid:vault-notice', event => {
      window.__curioidVaultNotices.push(String(event.detail?.message || ''));
    });
  });
  await page.locator('[data-action="idea-export"]').click();
  await page.waitForFunction(() => window.__curioidVaultNotices?.some(message =>
    /curioid-idea-seeds\.json/i.test(message) && /(saved in Browser Vault|saved for this tab only)/i.test(message)
  ), null, { timeout: 15000 });
  console.log('Idea Tumbler browser checks passed: SCAMPER, custom topic, remix, expanded save/load and JSON export.');

  // Contact Sheet: immediately selected batches must queue, preserve both batches and cap at 36.
  await openProject(page, 'contact-sheet', '.contact-sheet-canvas');
  const pngData = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = '#d6ff69'; context.fillRect(0, 0, 64, 64);
    context.fillStyle = '#252331'; context.fillRect(16, 16, 32, 32);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const png = Buffer.from(pngData, 'base64');
  const batchA = Array.from({ length: 25 }, (_, i) => ({ name: 'batch-a-' + String(i + 1).padStart(2, '0') + '.png', mimeType: 'image/png', buffer: png }));
  const batchB = Array.from({ length: 25 }, (_, i) => ({ name: 'batch-b-' + String(i + 1).padStart(2, '0') + '.png', mimeType: 'image/png', buffer: png }));
  const files = page.locator('[data-contact-files]');
  await files.setInputFiles(batchA);
  await files.setInputFiles(batchB);
  await page.waitForFunction(() => document.querySelectorAll('[data-contact-list] .contact-sheet-file-row').length === 36, null, { timeout: 20000 });
  const names = await page.locator('[data-contact-list]').textContent();
  assert.match(names || '', /batch-a-01\.png/);
  assert.match(names || '', /batch-b-11\.png/);
  assert.match((await page.locator('[data-contact-status]').textContent()) || '', /36 \/ 36 images/);
  await page.evaluate(() => {
    window.__curioidVaultNotices = [];
    window.addEventListener('curioid:vault-notice', event => {
      window.__curioidVaultNotices.push(String(event.detail?.message || ''));
    });
  });
  await page.locator('[data-action="contact-export"]').click();
  await page.waitForFunction(() => window.__curioidVaultNotices?.some(message =>
    /curioid-contact-sheet\.png/i.test(message) && /(saved in Browser Vault|saved for this tab only)/i.test(message)
  ), null, { timeout: 15000 });
  await page.locator('[data-contact-clear]').click();
  assert.equal(await page.locator('[data-contact-list] .contact-sheet-file-row').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.locator('.contact-sheet-canvas').evaluate(el => el.getBoundingClientRect().width <= window.innerWidth + 1));
  console.log('Contact Sheet browser checks passed: two back-to-back batches, stable order, 36-image cap, PNG export, clear and mobile width.');

  // VANTA DECK: actual SRI bootstrap, diagnostics run, input tester and report export.
  const vantaResponse = await page.goto(base + 'applications-tools-apps.html#vanta-deck', { waitUntil: 'domcontentloaded' });
  assert.equal(vantaResponse?.status(), 200, 'VANTA DECK page must return HTTP 200.');
  try {
    await page.locator('#zt-run-pc-btn').waitFor({ state: 'visible', timeout: 10000 });
  } catch (error) {
    const state = await page.evaluate(() => ({
      title: document.title,
      app: document.body?.dataset.app || null,
      studioHidden: document.querySelector('#studio-vanta')?.hidden ?? null,
      launcherScript: [...document.scripts].filter(item => /applications-tools-bootstrap/.test(item.src)).map(item => ({src:item.src,integrity:item.integrity,ready:item.readyState||'loaded'})),
      appScript: [...document.scripts].filter(item => /vanta-deck-app/.test(item.src)).map(item => ({src:item.src,integrity:item.integrity,ready:item.readyState||'loaded'})),
      appErrors: errors.slice(-20)
    }));
    throw new Error('VANTA DECK bootstrap did not reveal its app section: ' + JSON.stringify({state,cause:error.message}));
  }
  await page.locator('#zt-run-pc-btn').click();
  await page.waitForFunction(() => {
    const node = document.querySelector('#zt-pc-results');
    return node && !node.classList.contains('zt-hidden') && /^\d+\s*\/\s*100$/.test(document.querySelector('#zt-pc-score')?.textContent?.trim() || '');
  }, null, { timeout: 30000 });
  assert.ok(await page.locator('#zt-pc-metrics .zt-metric').count() >= 5, 'The scan must produce real capability metrics.');
  await page.locator('#zt-test-pad').click();
  await page.keyboard.press('A');
  assert.match((await page.locator('#zt-key-readout').textContent()) || '', /Key:/);
  await page.locator('[data-zt-bg="#000000"]').click();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#zt-test-pad')).backgroundColor === 'rgb(0, 0, 0)', null, { timeout: 3000 });
  assert.equal(await page.locator('#zt-test-pad').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(0, 0, 0)');
  const reportDownload = page.waitForEvent('download');
  await page.locator('[data-zt-action="dl-pc"]').click();
  assert.match((await reportDownload).suggestedFilename(), /system-security-report\.txt/);
  console.log('VANTA DECK browser checks passed: SRI launch, full diagnostic, keyboard/display test and report export.');

  assert.deepEqual(errors, [], 'Core app browser page errors: ' + errors.join(' | '));
  console.log('CURIOID four-app desktop acceptance: PASS.');
} finally {
  await browser.close();
}
