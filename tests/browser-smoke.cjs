'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const BASE = 'http://127.0.0.1:4173';
const PROJECT_TIMEOUT = 25000;
const RUN_TIMEOUT = 12 * 60 * 1000;

(async () => {
  let browser = null;
  let activePage = null;
  let phase = 'starting Chromium';
  const startedAt = Date.now();
  const failures = [];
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
    const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, acceptDownloads: true });
    // The production chat host is an external Cloudflare Worker. Keep browser
    // smoke tests deterministic and offline by emulating its WebSocket contract.
    await context.route('https://chat.stelioswinters.com/health', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: {
        'Access-Control-Allow-Origin': 'http://127.0.0.1:4173',
        'Cache-Control': 'no-store',
        'Vary': 'Origin'
      },
      body: JSON.stringify({ ok: true, service: 'curioid-community-chat', room: 'general' })
    }));
    let communityConnectionId = 0;
    await context.routeWebSocket('wss://chat.stelioswinters.com/ws', socket => {
      const id = 'ci-visitor-' + (++communityConnectionId);
      const guest = { id, nick: 'CI Visitor', state: 'browsing', joinedAt: Date.now() };
      socket.onMessage(raw => {
        let message;
        try { message = JSON.parse(String(raw)); } catch (_) { return; }
        if (message.type === 'hello') {
          guest.nick = 'CI Visitor';
          guest.state = ['browsing', 'chatting', 'away'].includes(message.state) ? message.state : 'browsing';
          socket.send(JSON.stringify({
            type: 'welcome',
            selfId: id,
            nick: guest.nick,
            users: [guest],
            history: [{ id: 'ci-history-1', senderId: 'ci-system', nick: 'CURIOID Bot', text: 'Welcome to the general room. Keep it curious and kind.', ts: Date.now() }]
          }));
        } else if (message.type === 'presence') {
          guest.state = ['browsing', 'chatting', 'away'].includes(message.state) ? message.state : 'browsing';
          socket.send(JSON.stringify({ type: 'presence', users: [guest] }));
        } else if (message.type === 'ping') {
          guest.state = ['browsing', 'chatting', 'away'].includes(message.state) ? message.state : 'browsing';
          socket.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        } else if (message.type === 'rename') {
          guest.nick = String(message.nick || guest.nick).slice(0, 18);
          socket.send(JSON.stringify({ type: 'renamed', nick: guest.nick }));
          socket.send(JSON.stringify({ type: 'presence', users: [guest] }));
        } else if (message.type === 'chat') {
          socket.send(JSON.stringify({
            type: 'message',
            id: 'ci-message-' + Date.now(),
            senderId: id,
            nick: guest.nick,
            text: String(message.text || '').slice(0, 400),
            ts: Date.now()
          }));
        }
      });
    });
    const page = await context.newPage();
    activePage = page;
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    page.on('pageerror', error => failures.push(`pageerror: ${error.stack || error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') failures.push(`console: ${message.text().slice(0, 1200)}`);
    });
    page.on('requestfailed', request => failures.push(`request failed: ${request.url()} (${request.failure()?.errorText || 'unknown'})`));

    phase = 'opening homepage';
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => typeof window.CurioidNavigateToProject === 'function', null, { timeout: 45000 });
    assert.match(await page.title(), /CURIOID/i);

    phase = 'checking live community widget and general chat';
    const community = page.locator('#curioid-community-root');
    await community.locator('.cc-launch').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('#curioid-community-root .cc-online-badge')?.textContent === '1', null, { timeout: 5000 });
    assert.equal(await community.locator('.cc-online-badge').innerText(), '1', 'Community presence did not show the connected visitor.');
    await community.locator('.cc-launch').click();
    await community.locator('.cc-panel').waitFor({ state: 'visible', timeout: 5000 });
    await community.getByText('CI Visitor', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    await community.locator('.cc-message-input').fill('Hello from the CURIOID browser smoke test');
    await community.locator('.cc-send-button').click();
    await community.getByText('Hello from the CURIOID browser smoke test', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    await community.locator('.cc-icon-button').click();
    await community.locator('.cc-panel').waitFor({ state: 'hidden', timeout: 5000 });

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
    // Load one representative from every category plus the complete OS family and
    // the high-risk standalone/app integrations. Loading every room serially made
    // this CI smoke test take many minutes without increasing category coverage.
    const selectedIds = new Set([
      ...allProjects.filter((item, index, list) => list.findIndex(candidate => candidate.category === item.category) === index).map(item => item.project),
      ...allProjects.filter(item => item.category === 'operating-systems').map(item => item.project),
      'dark-looper','vanta-deck','devtoys','echonoise-os','kineta-hyperion',
      'dreamforger','aura-synthesis','aether-os','umbra-os','sandbox-os','dead-interface'
    ]);
    const projectsToOpen = allProjects.filter(item => selectedIds.has(item.project));
    assert.ok(projectsToOpen.length >= 14, `Expected at least 14 targeted project smoke cases, found ${projectsToOpen.length}.`);
    const layoutFindings = [];
    const loadFailures = [];
    for (let index = 0; index < projectsToOpen.length; index++) {
      const { category, project } = projectsToOpen[index];
      phase = `mount ${index + 1}/${projectsToOpen.length}: ${project}`;
      await page.locator(`#categoryNav [data-category="${category}"]`).click();
      const room = page.locator(`#room-${project}`);
      await room.scrollIntoViewIfNeeded();
      const heading = room.locator('.room-heading');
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

      // Sample actual layout at compact and desktop widths; do not activate app controls.
      if (index % 8 === 0 || ['dead-interface', 'food-alchemy', 'echonoise-os', 'umbra-os', 'aether-os', 'aura-synthesis', 'dreamforger', 'sandbox-os'].includes(project)) {
        for (const width of [360, 1365]) {
          await page.setViewportSize({ width, height: 800 });
          const layout = await room.evaluate(root => {
            const mount = root.querySelector('.room-mount');
            if (!mount) return { mount: false };
            const rect = mount.getBoundingClientRect();
            const overflows = [...mount.querySelectorAll('button,input,select,textarea,[role="dialog"],.eno-window,.aether-node-layer')]
              .filter(node => node.getClientRects().length && !node.hidden)
              .map(node => ({ node, rect: node.getBoundingClientRect(), style: getComputedStyle(node) }))
              .filter(item => item.rect.width > 0 && (item.rect.left < rect.left - 4 || item.rect.right > rect.right + 4 ||
                (item.node.scrollWidth > item.node.clientWidth + 8 && !['auto', 'scroll', 'visible'].includes(item.style.overflowX))))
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
    }
    assert.deepEqual(loadFailures, []);
    console.log(`Mounted and closed ${projectsToOpen.length} targeted project windows (${allProjects.length} catalogue entries inventoried) without auto-activating app controls.`);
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
        const pads = standalone.locator('#padsGrid .pad');
        assert.equal(await pads.count(), 12);
        const before = (await standalone.locator('#mpcStatus').innerText()).trim();
        await pads.first().click();
        await standalone.waitForFunction(() => /PAD HIT:|AUDIO READY REQUIRED/.test(document.querySelector('#mpcStatus')?.textContent || ''), null, { timeout: 10000 });
        assert.notEqual((await standalone.locator('#mpcStatus').innerText()).trim(), before, 'D4RK L00PER pad interaction did not update status.');
      }
      if (app === 'vanta-deck') {
        assert.equal(await standalone.locator('[data-zt-tab]').count(), 3);
        for (const tab of ['life','tools','pc']) {
          await standalone.locator(`[data-zt-tab="${tab}"]`).click();
          assert.equal(await standalone.locator(`#zt-panel-${tab}`).evaluate(node => !node.classList.contains('zt-hidden')), true,
            `VANTA DECK ${tab} tab did not switch panels.`);
        }
      }
      if (app === 'devtoys') {
        assert.ok(await standalone.locator('.dt-tool-link').count() >= 30);
        await standalone.locator('[data-dt-input]').fill('{"curioid":"smoke","items":[1,2,3]}');
        await standalone.locator('[data-dt-run]').click();
        await standalone.waitForFunction(() => (document.querySelector('[data-dt-output]')?.textContent || '').includes('"curioid"'), null, { timeout: 10000 });
        assert.equal(JSON.parse(await standalone.locator('[data-dt-output]').innerText()).curioid, 'smoke');
      }
      assert.deepEqual(errors, [], `${app} standalone launch generated page errors.`);
      await standalone.close();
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
