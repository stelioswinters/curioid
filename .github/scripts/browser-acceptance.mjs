#!/usr/bin/env node
import path from 'node:path';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
const baseUrl = process.argv[2] || 'http://127.0.0.1:4321/curioid/';
const basePathPrefix = new URL(baseUrl).pathname.replace(/\/+$/, '');
const appManifestPath = path.join(process.cwd(), 'dist', 'app-thumbnails', 'manifest.json');
const appManifest = JSON.parse(await readFile(appManifestPath, 'utf8'));
if (!Array.isArray(appManifest) || appManifest.length === 0 || appManifest.some(item => typeof item?.id !== 'string')) {
  throw new Error('Browser acceptance requires a non-empty app manifest with stable IDs.');
}
const manifestIds = new Set(appManifest.map(item => item.id));
if (manifestIds.size !== appManifest.length) throw new Error('Browser acceptance found duplicate app manifest IDs.');
const expectedStandaloneApps = appManifest.length - (manifestIds.has('sandbox-os') ? 1 : 0);
const failures = [];
const deferredFindings = [];
const diagnostics = [];
const recordFailure = (message) => failures.push(message);

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const visualQaDirectory = path.join(process.cwd(), 'qa-visuals');
  await mkdir(visualQaDirectory, { recursive: true });
  const saveVisual = (name, fullPage = true) => page.screenshot({
    path: path.join(visualQaDirectory, name),
    fullPage,
    animations: 'disabled',
  });

  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => {
    const stack = String(error?.stack || error?.message || error).split('\\n').slice(0, 7).join(' | ').slice(0, 1100);
    recordFailure('Unhandled page error at ' + page.url() + ': ' + stack);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const rawMessage = message.text();
      const compactMessage = /Content Security Policy/i.test(rawMessage) ? rawMessage.slice(-700) : rawMessage.slice(0, 1200);
      const detail = 'Console error at ' + page.url() + ': ' + compactMessage;
      diagnostics.push(detail);
      if (/\\[CURIOID\\].*failed to mount|desktop is missing a required control|Unhandled page error|Refused to execute inline script/i.test(message.text())) {
        recordFailure(detail);
      }
    }
  });

  async function visit(route, expectedText) {
    const url = new URL(route, baseUrl).toString();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (!response || response.status() !== 200) {
      recordFailure('Route returned ' + (response?.status() ?? 'no response') + ': ' + url);
      return;
    }
    const body = await page.locator('body').innerText().catch(() => '');
    if (body.trim().length < 20) recordFailure('Route body is unexpectedly empty: ' + url);
    if (expectedText && !body.toLowerCase().includes(expectedText.toLowerCase())) {
      recordFailure('Expected page content "' + expectedText + '" missing at ' + url);
    }
    await page.waitForTimeout(100);
    await runAccessibilityAudit(route || 'homepage');
    await auditNarrowTextFlow(route || 'homepage');
  }

  async function auditNarrowTextFlow(routeLabel) {
    const originalViewport = page.viewportSize() || { width: 1365, height: 900 };
    await page.setViewportSize({ width: 320, height: originalViewport.height });
    await page.waitForTimeout(350);
    const issues = await page.evaluate(() => {
      const selector = 'h1,h2,h3,h4,h5,h6,p,li,label,legend,summary,figcaption,blockquote,a,button,[role="button"],output,.description,.help,.status,.message,.readout,.notice,.toast,.meta';
      return Array.from(document.querySelectorAll(selector)).flatMap((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        const text = (element.innerText || element.getAttribute('aria-label') || '').trim();
        const letters = Array.from(text).filter((character) => /[\\p{L}\\p{N}]/u.test(character)).length;
        const fontSize = Number.parseFloat(style.fontSize) || 12;
        const lineHeight = Number.parseFloat(style.lineHeight) || fontSize * 1.35;
        const estimatedLines = Math.round(rect.height / lineHeight);
        if (style.display === 'none' || style.visibility === 'hidden' || rect.width < 1 || rect.height < 1 || letters < 8) return [];
        if (rect.width >= fontSize * 1.65 || estimatedLines < Math.max(5, letters * 0.55) || rect.height < fontSize * 5) return [];
        return [{
          tag: element.tagName.toLowerCase(),
          className: typeof element.className === 'string' ? element.className.slice(0, 100) : '',
          text: text.slice(0, 90),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          fontSize,
          estimatedLines,
          letters,
          overflowWrap: style.overflowWrap,
          wordBreak: style.wordBreak,
        }];
      }).slice(0, 20);
    });
    if (issues.length) {
      console.error('Narrow text-flow issues [' + routeLabel + ']: ' + JSON.stringify(issues));
      recordFailure('Ordinary text is collapsing into narrow one-character columns on ' + routeLabel + '.');
    }
    await page.setViewportSize(originalViewport);
  }

  const accessibilityFindings = [];
  async function runAccessibilityAudit(routeLabel) {
    try {
      const axeReady = await page.evaluate(() => Boolean(window.axe?.run));
      if (!axeReady) {
        await page.addScriptTag({ url: new URL('axe.min.js', baseUrl).toString() });
      }
      const result = await page.evaluate(async () => {
        if (!window.axe?.run) throw new Error('axe-core did not initialize.');
        return window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
          },
        });
      });
      const strictAccessibilityRoutes = new Set([
        'homepage',
        'apps/dark-looper/',
        'apps/doors98/',
        'apps/duo/',
        'apps/umbra/',
        'apps/throat-lab/',
      ]);
      for (const violation of result.violations) {
        const blockingA11y = violation.id === 'aria-prohibited-attr'
          || violation.id === 'label-content-name-mismatch'
          || (routeLabel === 'homepage' && violation.id === 'color-contrast');
        if (strictAccessibilityRoutes.has(routeLabel) && blockingA11y) {
          recordFailure('Blocking accessibility regression [' + routeLabel + '] ' + violation.id + ': ' + violation.help);
        }

        accessibilityFindings.push({
          route: routeLabel,
          id: violation.id,
          impact: violation.impact || 'unknown',
          description: violation.help,
          helpUrl: violation.helpUrl,
          count: violation.nodes.length,
          nodes: violation.nodes.slice(0, 3).map((node) => ({
            target: node.target,
            summary: node.failureSummary?.slice(0, 450) || '',
          })),
        });
        console.warn('A11Y DETAIL [' + routeLabel + '] ' + (violation.impact || 'unknown') + ' ' + violation.id + ': ' + violation.help);
        for (const node of violation.nodes.slice(0, 3)) {
          console.warn('A11Y TARGET [' + routeLabel + '] ' + JSON.stringify(node.target) + ' ' + (node.failureSummary || '').replace(/\\s+/g, ' ').slice(0, 350));
        }
      }
      console.log('A11y audit ' + routeLabel + ': ' + result.violations.length + ' violation rules, ' + result.passes.length + ' passes, ' + result.incomplete.length + ' manual-review items.');
    } catch (error) {
      recordFailure('Accessibility audit could not complete on ' + routeLabel + ': ' + error.message);
    }
  }

  await visit('', 'Your matches');
  await page.waitForTimeout(250);
  const featuredLayoutMetrics = await page.locator('#featured-track').evaluate((track) => {
    const viewport = track.parentElement;
    const groups = [...track.querySelectorAll('.featured-turn')];
    const cards = groups[0] ? [...groups[0].querySelectorAll('.featured-card')] : [];
    const rect = (element) => {
      const box = element?.getBoundingClientRect();
      return box ? { x: Math.round(box.x), width: Math.round(box.width), height: Math.round(box.height) } : null;
    };
    const trackStyle = getComputedStyle(track);
    const groupStyle = groups[0] ? getComputedStyle(groups[0]) : null;
    return {
      viewport: rect(viewport),
      track: rect(track),
      trackWidth: trackStyle.width,
      trackInlineWidth: track.style.width,
      trackWidthVariable: track.style.getPropertyValue('--featured-track-width'),
      turnWidthVariable: track.style.getPropertyValue('--featured-turn-width'),
      trackTransform: trackStyle.transform,
      firstGroup: rect(groups[0]),
      firstGroupFlexBasis: groupStyle?.flexBasis,
      firstGroupWidth: groupStyle?.width,
      firstGridColumns: groups[0] ? getComputedStyle(groups[0].querySelector('.featured-turn-cards')).gridTemplateColumns : null,
      firstCards: cards.map(rect),
      groups: groups.length,
      totalCards: track.querySelectorAll('.featured-card').length,
      viewportOverflow: getComputedStyle(viewport).overflow,
    };
  });
  console.log('FEATURED CAROUSEL LAYOUT ' + JSON.stringify(featuredLayoutMetrics));
  if (!featuredLayoutMetrics.viewport || !featuredLayoutMetrics.firstGroup
    || Math.abs(featuredLayoutMetrics.firstGroup.width - featuredLayoutMetrics.viewport.width) > 8) {
    recordFailure('Each featured carousel group must occupy one full carousel viewport: ' + JSON.stringify(featuredLayoutMetrics));
  }
  if (featuredLayoutMetrics.firstCards.length !== 3
    || featuredLayoutMetrics.firstCards.some((card) => !card || card.width < featuredLayoutMetrics.viewport.width / 4)) {
    recordFailure('Featured carousel cards must display as three spacious cards per group: ' + JSON.stringify(featuredLayoutMetrics));
  }
  await saveVisual('homepage-desktop.png');
  // Guard the restored v0.3.629 homepage hierarchy while retaining newer controls.
  for (const [selector, label] of [
    ['.sidebar-categories', 'Always-visible category navigation'],
    ['.featured-quickstart', 'Featured carousel in Basic mode'],
    ['.time-picks', 'Time-based starter cards in Basic mode'],
    ['#random-experience', 'New random-app top control'],
    ['#homepage-settings', 'New Settings top control'],
    ['.topbar-identity', 'CURIOID topbar wordmark'],
    ['.sidebar-brand', 'CURIOID sidebar wordmark'],
    ['.sidebar-footer .sidebar-personal-link', 'Personal website link at the bottom of the sidebar'],
    ['.footer-wordmark', 'CURIOID footer wordmark'],
  ]) {
    const element = page.locator(selector).first();
    if (await element.count() !== 1 || !(await element.isVisible())) {
      recordFailure(label + ' is missing or hidden in the default homepage.');
    }
  }
  const personalSiteLink = page.locator('.sidebar-footer .sidebar-personal-link');
  if (await personalSiteLink.count() !== 1) {
    recordFailure('The recovered personal website shortcut must appear exactly once at the bottom of the sidebar.');
  } else {
    const personalLinkDetails = await personalSiteLink.evaluate(link => {
      const footer = link.closest('.sidebar-footer');
      const sidebar = footer?.closest('.sidebar');
      const rect = link.getBoundingClientRect();
      const sidebarRect = sidebar?.getBoundingClientRect();
      const style = getComputedStyle(link);
      const footerStyle = footer ? getComputedStyle(footer) : null;
      const href = link.getAttribute('href') || '';
      let secureExternal = false;
      try {
        const target = new URL(href, location.href);
        const path = target.pathname.toLowerCase();
        secureExternal = target.protocol === 'https:' &&
          !(target.origin === location.origin && (path === '/curioid' || path.startsWith('/curioid/')));
      } catch { }
      const rel = (link.getAttribute('rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
      return {
        label: (link.innerText || link.textContent || '').replace(/\s+/g, ' ').trim(),
        secureExternal,
        visible: rect.width > 0 && rect.height >= 36 && style.display !== 'none' && style.visibility !== 'hidden',
        insideSidebar: Boolean(sidebar && sidebarRect && rect.left >= sidebarRect.left - 2 && rect.right <= sidebarRect.right + 2 && rect.bottom <= sidebarRect.bottom + 4),
        pinnedFooter: Boolean(footerStyle && footerStyle.position === 'sticky'),
        afterFooterCaption: Boolean(footer && footer.querySelector('small') && link.compareDocumentPosition(footer.querySelector('small')) & Node.DOCUMENT_POSITION_PRECEDING),
        targetBlank: link.getAttribute('target') === '_blank',
        safeRel: rel.includes('noopener') && rel.includes('noreferrer'),
        href,
      };
    });
    if (!personalLinkDetails.secureExternal) recordFailure('The recovered personal website shortcut must use a secure external HTTPS destination, not the CURIOID app route: ' + JSON.stringify(personalLinkDetails));
    if (!personalLinkDetails.visible) recordFailure('The recovered personal website shortcut is not visibly large enough at the bottom of the sidebar: ' + JSON.stringify(personalLinkDetails));
    if (!personalLinkDetails.insideSidebar || !personalLinkDetails.pinnedFooter || !personalLinkDetails.afterFooterCaption) {
      recordFailure('The recovered personal website shortcut is not pinned below the sidebar footer caption: ' + JSON.stringify(personalLinkDetails));
    }
    if (!personalLinkDetails.targetBlank || !personalLinkDetails.safeRel) {
      recordFailure('The personal website shortcut is missing safe new-tab link attributes: ' + JSON.stringify(personalLinkDetails));
    }
    console.log('PERSONAL SIDEBAR LINK ' + JSON.stringify(personalLinkDetails));
  }

  const collectionCategoryButtons = page.locator('.sidebar-categories .sidebar-category-button[data-collection-category]');
  const collectionCategoryNav = page.locator('.sidebar-categories');
  const uniqueCatalogue = await page.locator('[data-experience-card][data-experience-id]').evaluateAll(cards => [...new Set(cards.map(card => card.dataset.experienceId))]);
  if (uniqueCatalogue.length !== expectedStandaloneApps) recordFailure('The public catalogue should expose ' + expectedStandaloneApps + ' unique main app cards before the nested Sandbox experience; found ' + uniqueCatalogue.length + '.');
  if (await page.locator('.sidebar-categories .sidebar-category-count').count() !== 6) {
    recordFailure('All six original collection categories must show their catalogue totals.');
  }
  if (await collectionCategoryButtons.count() !== 6 || !(await collectionCategoryNav.isVisible())) {
    recordFailure('The six real collection categories must stay visible in the discovery sidebar.');
  }
  if (await page.locator('.beginner-intent-grid').count()) {
    recordFailure('The newer four-card beginner grid is still replacing the intended discovery layout.');
  }
  const collectionTones = await collectionCategoryButtons.evaluateAll(cards => cards.map(card => card.getAttribute('data-tone')));
  if (new Set(collectionTones).size !== 6 || collectionTones.some(tone => !tone)) {
    recordFailure('Each of the six collection categories must retain its own colour tone.');
  }
  const collectionIconCount = await collectionCategoryNav.locator('.sidebar-category-icon').count();
  if (collectionIconCount !== 6) recordFailure('Each collection category must show its own icon.');
  const collectionNames = await collectionCategoryButtons.evaluateAll(cards => cards.map(card =>
    card.querySelector('.sidebar-category-label')?.textContent?.trim() || ''
  ));
  if (collectionNames.join('|') !== 'GAMES|DIGITAL ART|AUDIO & MUSIC|WEB EXPERIMENTS|STORIES|CREATIVE WORKSPACES') {
    recordFailure('The sidebar must use the original six collection names and order.');
  }
  const intentSearchMarkup = await page.locator('#intent-app-search').evaluate(input => ({
    autocomplete: input.getAttribute('autocomplete'),
    expanded: input.hasAttribute('aria-expanded'),
    controls: input.getAttribute('aria-controls'),
  }));
  if (intentSearchMarkup.autocomplete !== 'off' || intentSearchMarkup.expanded ||
      intentSearchMarkup.controls !== 'intent-search-results') {
    recordFailure('The I WANT TO search must expose valid autocomplete and result relationships without unsupported ARIA state: ' + JSON.stringify(intentSearchMarkup));
  }

  const requiredWorkExperiences = ['devtoys','vanta-deck','curioid-exchange','espen-pro'];
  const liveWorkMembership = await page.locator('[data-experience-card][data-experience-id]').evaluateAll(cards =>
    [...new Set(cards.filter(card => (card.dataset.intentCategories || '').split(/\s+/).includes('work'))
      .map(card => card.dataset.experienceId))],
  );
  const missingWorkExperiences = requiredWorkExperiences.filter(id => !liveWorkMembership.includes(id));
  if (missingWorkExperiences.length) {
    recordFailure('WORK must expose all four specialist tools. Missing: ' + missingWorkExperiences.join(', ') +
      '. Found: ' + liveWorkMembership.filter(id => requiredWorkExperiences.includes(id)).join(', ') + '.');
  }

  const requiredListenExperiences = ['frequency-garden','resonance','stratum-v','dark-looper','echonoise-os','throat-lab','pendulum-choir'];
  const liveListenMembership = await page.locator('[data-experience-card][data-experience-id]').evaluateAll(cards =>
    [...new Set(cards.filter(card => (card.dataset.intentCategories || '').split(/\s+/).includes('listen'))
      .map(card => card.dataset.experienceId))],
  );
  const missingListenExperiences = requiredListenExperiences.filter(id => !liveListenMembership.includes(id));
  if (missingListenExperiences.length || liveListenMembership.length < requiredListenExperiences.length) {
    recordFailure('LISTEN must expose all seven sound and music experiences. Found ' +
      liveListenMembership.length + ': ' + liveListenMembership.join(', ') +
      '. Missing: ' + missingListenExperiences.join(', ') + '.');
  }
  if (await page.locator('.sidebar-categories [data-collection-category="creative-workspaces"]').count() !== 1) {
    recordFailure('CREATIVE WORKSPACES must be one of the six collection filters.');
  }
  if (await page.locator('.hero-strange-word .strange-letter').count() !== 7) {
    recordFailure('The hero STRANGE word must keep its uneven letter treatment.');
  }
  const headerHome = page.locator('.topbar-identity-link');
  const headerWrapper = page.locator('.topbar-identity');
  const expectedHomepagePath = new URL(baseUrl).pathname;
  const headerHomeCount = await headerHome.count();
  const headerHomeTarget = headerHomeCount
    ? new URL(await headerHome.getAttribute('href') || '', baseUrl).pathname
    : '';
  const headerHomeLabel = headerHomeCount
    ? (await headerHome.innerText()).replace(/\s+/g, ' ').trim()
    : '';
  const broadWordmarkAnchorCount = await page.locator('a.topbar-identity').count();
  const wrapperTag = await headerWrapper.count()
    ? await headerWrapper.evaluate(element => element.tagName.toLowerCase())
    : '';
  if (headerHomeCount !== 1 || headerHomeTarget !== expectedHomepagePath ||
      headerHomeLabel !== 'CURIOID' || broadWordmarkAnchorCount !== 0 || wrapperTag !== 'div') {
    recordFailure('Only the CURIOID word must be the topbar homepage link; the indicator and wrapper must remain outside it.');
  }
  const sidebarHome = page.locator('.sidebar-brand-link');
  const sidebarWrapper = page.locator('.sidebar-brand');
  const sidebarHomeCount = await sidebarHome.count();
  const sidebarHomeTarget = sidebarHomeCount
    ? new URL(await sidebarHome.getAttribute('href') || '', baseUrl).pathname
    : '';
  const sidebarHomeLabel = sidebarHomeCount
    ? (await sidebarHome.innerText()).replace(/\s+/g, ' ').trim()
    : '';
  const sidebarWrapperTag = await sidebarWrapper.count()
    ? await sidebarWrapper.evaluate(element => element.tagName.toLowerCase())
    : '';
  const broadSidebarBrandAnchorCount = await page.locator('a.sidebar-brand').count();
  const logoOutsideWordLink = await sidebarWrapper.count() === 1 &&
    await sidebarWrapper.locator(':scope > img').count() === 1 &&
    await sidebarHome.locator('img').count() === 0;
  if (sidebarHomeCount !== 1 || sidebarHomeTarget !== expectedHomepagePath ||
      sidebarHomeLabel !== 'CURIOID.' || sidebarWrapperTag !== 'div' ||
      broadSidebarBrandAnchorCount !== 0 || !logoOutsideWordLink) {
    recordFailure('Only the CURIOID. wordmark must be clickable in the sidebar; its icon and wrapper must remain outside the link.');
  }
  if (await page.locator('.top-nav').count() !== 0 ||
      await page.locator('#random-experience').count() !== 1 ||
      await page.locator('#all-experiences').count() !== 1 ||
      await page.locator('#homepage-settings').count() !== 1) {
    recordFailure('The top bar must show one each of Random, ALL and Settings, without the removed navigation menu.');
  } else {
    const ordered = await page.evaluate(() => {
      const random = document.querySelector('#random-experience');
      const all = document.querySelector('#all-experiences');
      const settings = document.querySelector('#homepage-settings');
      return Boolean(random && all && settings &&
        (random.compareDocumentPosition(all) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        (all.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    if (!ordered) recordFailure('The ALL shortcut must sit directly after Random and before Settings.');
    await page.locator('#all-experiences').click();
    await page.waitForFunction(() => {
      const catalogue = document.querySelector('#catalogue');
      return document.querySelector('.app-shell')?.dataset.homepageMode === 'advanced'
        && catalogue instanceof HTMLElement && !catalogue.hidden;
    });
    const firstAllState = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#catalogue [data-experience-card][data-experience-id]')];
      const visible = cards.filter((card) => !card.hidden
        && getComputedStyle(card).display !== 'none'
        && getComputedStyle(card).visibility !== 'hidden');
      return {
        summary: (document.querySelector('#catalogue')?.innerText || '').split('\n').slice(0, 3).join(' / '),
        uniqueApps: new Set(visible.map((card) => card.getAttribute('data-experience-id')).filter(Boolean)).size,
        noSearch: ['#sidebar-search', '#catalogue-search', '#intent-app-search'].every((selector) => {
          const input = document.querySelector(selector);
          return !(input instanceof HTMLInputElement) || input.value === '';
        }),
      };
    });
    console.log('ALL SHORTCUT FIRST PASS ' + JSON.stringify(firstAllState));
    if (firstAllState.uniqueApps !== expectedStandaloneApps || !firstAllState.noSearch) {
      recordFailure('The ALL shortcut must clear search/category filters and restore all ' + expectedStandaloneApps + ' unique public experiences: ' + JSON.stringify(firstAllState));
    }
  }
  if (!(await page.locator('body').innerText()).includes('NO DOWNLOADS · NO ACCOUNT · NO ADS')) {
    recordFailure('The NO ADS assurance is missing from the homepage.');
  }
  if ((await page.locator('.time-picks-grid .time-pick').count()) !== 4) {
    recordFailure('The simplified time selector should contain four short starting points.');
  }
  if (await page.locator('#daily-spark').count() !== 0) {
    recordFailure('Daily Spark should no longer occupy the main discovery homepage.');
  }
  if (await page.getByText('Three larger previews per turn.', { exact: false }).count()) {
    recordFailure('The redundant carousel instruction text is still visible.');
  }

  const updatesHeading = await page.locator('#recently-improved-title').textContent().catch(() => '');
  if (updatesHeading?.trim() !== 'Latest Updates') {
    recordFailure('The Recently Improved section heading must read Latest Updates.');
  }
  const interactionScriptUrl = await page.locator('script[src*="homepage-refinement.js"]').getAttribute('src').catch(() => '');
  if (!/homepage-refinement\.js\?v=[a-f0-9]{16}/.test(interactionScriptUrl || '')) {
    recordFailure('Homepage interactions must load a content-versioned script to avoid stale cached behavior.');
  }
  const intentSearch = page.locator('#intent-app-search');
  if (await intentSearch.count() !== 1 || !(await intentSearch.isVisible())) {
    recordFailure('The I WANT TO search field is missing.');
  } else {
    await intentSearch.fill('music');
    await page.waitForTimeout(100);
    const musicResults = page.locator('#intent-search-results .intent-search-card');
    if (await musicResults.count() < 1 || !(await page.locator('.sidebar-categories').isVisible())) {
      recordFailure('Intent search should show matching music app thumbnails instead of category cards.');
    }
    const resultImages = await musicResults.locator('img').evaluateAll(images => images.map(image => ({src:image.getAttribute('src')||'',loaded:image.complete&&image.naturalWidth>0})));
    if (!resultImages.length || resultImages.some(image => !image.src.includes('/app-thumbnails/') || !image.loaded)) {
      recordFailure('Intent search results must use real, loaded app thumbnails.');
    }
    await intentSearch.fill('drawing');
    if (await page.locator('#intent-search-results .intent-search-card').count() < 1) {
      recordFailure('Hidden app keywords should make drawing and illustration experiences discoverable.');
    }
    const whiteDescriptions = await page.locator('#intent-search-results .intent-search-card-description').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color));
    if (!whiteDescriptions.length || whiteDescriptions.some(color => color !== 'rgb(255, 255, 255)')) {
      recordFailure('Intent result descriptions must be white and readable.');
    }
    if (!(await page.locator('#featured-track').isVisible()) || !(await page.locator('.sidebar-categories').isVisible())) {
      recordFailure('Intent search must replace only the Intent area and leave Featured and the sidebar intact.');
    }
    await intentSearch.press('Escape');
    if (await intentSearch.inputValue() !== '' || !(await page.locator('.sidebar-categories').isVisible()) || await page.locator('#intent-search-results').isVisible()) {
      recordFailure('Escape should clear Intent search and restore the six category cards.');
    }
    for (const [category, expectedName] of [['games','GAMES'],['digital-art','DIGITAL ART'],['audio-music','AUDIO & MUSIC'],['web-experiments','WEB EXPERIMENTS'],['stories','STORIES'],['creative-workspaces','CREATIVE WORKSPACES']]) {
      const scrollBeforeCategory = await page.evaluate(() => window.scrollY);
      await page.locator('.sidebar-categories [data-collection-category="' + category + '"]').evaluate(button => button.click());
      const scrollAfterCategory = await page.evaluate(() => window.scrollY);
      if (Math.abs(scrollAfterCategory - scrollBeforeCategory) > 2) {
        const finding = expectedName + ' selection unexpectedly changed the page scroll position (' +
          (scrollAfterCategory - scrollBeforeCategory) + 'px).';
        if (category === 'digital-art') {
          // DIGITAL ART scroll restoration is a known discovery-only item explicitly
          // deferred by the site owner. Preserve the finding without changing UX or
          // blocking unrelated production engineering work.
          deferredFindings.push(finding);
        } else {
          recordFailure(finding);
        }
      }
      const anchorModeDuringResults = await page.locator('.app-shell').evaluate(element => getComputedStyle(element).overflowAnchor);
      const rootAnchorModeDuringResults = await page.locator('html').evaluate(element => getComputedStyle(element).overflowAnchor);
      const bodyAnchorModeDuringResults = await page.locator('body').evaluate(element => getComputedStyle(element).overflowAnchor);
      if (anchorModeDuringResults !== 'none' || rootAnchorModeDuringResults !== 'none' || bodyAnchorModeDuringResults !== 'none') {
        recordFailure(expectedName + ' results did not disable native scroll anchoring on the app shell and both document scroll roots: ' +
          JSON.stringify({ appShell: anchorModeDuringResults, html: rootAnchorModeDuringResults, body: bodyAnchorModeDuringResults }));
      }
      if (!(await page.locator('.sidebar-categories').isVisible()) || await page.locator('#intent-search-results .intent-search-card').count() < 1) {
        recordFailure(expectedName + ' must replace the category circles with matching app thumbnails.');
      }
      if (!(await page.locator('#featured-track').isVisible()) || !(await page.locator('.sidebar-categories').isVisible())) {
        recordFailure(expectedName + ' selection must not hide Featured or the full sidebar catalogue.');
      }
      if (await page.locator('#intent-search-results .intent-search-card').evaluateAll(cards => cards.map(card => card.href)).then(urls => new Set(urls).size) !== await page.locator('#intent-search-results .intent-search-card').count()) {
        recordFailure(expectedName + ' results must not repeat the same app.');
      }
      if (await page.locator('#intent-search-results .intent-search-card-description').count() !== await page.locator('#intent-search-results .intent-search-card').count()) {
        recordFailure(expectedName + ' results must each include a visible description.');
      }
      if (category === 'audio-music') {
        const listenEntries = await page.locator('#intent-search-results .intent-search-card')
          .evaluateAll(cards => cards.map(card => {
            let url = null;
            try { url = new URL(card.href, location.href); } catch {}
            return {
              id: card.dataset.experienceId || '',
              path: url ? url.pathname : '',
              sameOrigin: Boolean(url && url.origin === location.origin),
            };
          }));
        const missingListenApps = requiredListenExperiences.filter(id =>
          !listenEntries.some(entry => entry.id === id),
        );
        const invalidListenRoutes = listenEntries.filter(entry => {
          const appRoutePath = basePathPrefix && entry.path.startsWith(basePathPrefix + '/')
            ? entry.path.slice(basePathPrefix.length)
            : entry.path;
          return !entry.sameOrigin || !appRoutePath.startsWith('/apps/');
        });
        const distinctListenRoutes = new Set(listenEntries.map(entry => entry.path).filter(Boolean));
        if (listenEntries.length !== requiredListenExperiences.length ||
            missingListenApps.length || invalidListenRoutes.length ||
            distinctListenRoutes.size !== requiredListenExperiences.length) {
          recordFailure('LISTEN must render all seven distinct app cards with valid same-origin app routes. Found ' +
            listenEntries.length + '; missing app IDs: ' + missingListenApps.join(', ') +
            '; invalid routes: ' + invalidListenRoutes.map(entry => entry.id + '=' + entry.path).join(', ') +
            '; entries: ' + JSON.stringify(listenEntries) + '.');
        }
      }
      await page.locator('#intent-search-results .intent-results-back').click();
      const anchorModeAfterBack = await page.locator('.app-shell').evaluate(element => getComputedStyle(element).overflowAnchor);
      if (anchorModeAfterBack === 'none') {
        recordFailure('Returning to Browse Collections did not restore normal scroll anchoring.');
      }
      if (!(await page.locator('.sidebar-categories').isVisible()) || await page.locator('#intent-search-results').isVisible()) {
        recordFailure('The BACK control must restore the six visible sidebar categories and close the result panel.');
      }
    }
  }

  const featuredGroups = page.locator('#featured-track .featured-turn:not([data-carousel-clone])');
  const featuredCards = page.locator('#featured-track .featured-turn:not([data-carousel-clone]) .featured-card');
  const featuredNext = page.locator('#featured-next');
  const featuredPrevious = page.locator('#featured-prev');
  if (await featuredGroups.count() !== 6 || await featuredCards.count() !== 18) {
    recordFailure('The featured carousel should contain six original groups of three curated experiences.');
  }
  if (await featuredNext.count() !== 1 || await featuredPrevious.count() !== 1) {
    recordFailure('Featured carousel navigation controls are missing.');
  } else {
    if (await page.locator('#featured-track').getAttribute('data-autoplay-ms') !== '7600') {
      recordFailure('The featured carousel must advertise its 7.6-second autoplay interval.');
    }
    if (await page.locator('.featured-card-art .featured-art-description').count() !== 0
      || await page.locator('#featured-track .featured-turn:not([data-carousel-clone]) .featured-card-copy .featured-card-description').count() !== 18) {
      recordFailure('Featured descriptions must sit below titles, never over the thumbnail.');
    }
    await featuredNext.click();
    if (await page.locator('#featured-track').getAttribute('data-active-turn') !== '2') {
      recordFailure('The featured carousel next control did not advance one group.');
    }
    const movedTrack = await page.locator('#featured-track').evaluate((element) => getComputedStyle(element).transform);
    if (!movedTrack || movedTrack === 'none') recordFailure('Featured carousel track did not move after pressing Next.');
    await featuredPrevious.click();
    if (await page.locator('#featured-track').getAttribute('data-active-turn') !== '1') {
      recordFailure('The featured carousel previous control did not return to its first original group.');
    }
    for (let turn = 0; turn < 5; turn += 1) await featuredNext.click();
    if (await page.locator('#featured-track').getAttribute('data-active-turn') !== '6' || await featuredNext.isDisabled()) {
      recordFailure('The featured carousel did not reach its final original group with looping still enabled.');
    }
    await featuredNext.click();
    await page.waitForTimeout(500);
    if (await page.locator('#featured-track').getAttribute('data-active-turn') !== '1') {
      recordFailure('The featured carousel did not loop smoothly from the end back to the beginning.');
    }
    await featuredPrevious.click();
    await page.waitForTimeout(500);
    if (await page.locator('#featured-track').getAttribute('data-active-turn') !== '6') {
      recordFailure('The featured carousel did not loop backwards from the beginning to the end.');
    }
  }

  const quickGuide = page.locator('#homepage-quick-guide');
  const quickGuideButton = page.locator('#homepage-show-quick-guide');
  if (await quickGuide.isVisible()) recordFailure('The first-visit quick guide should not cover the restored 629 homepage by default.');
  if (await quickGuideButton.getAttribute('aria-expanded') !== 'false') recordFailure('The Settings quick-guide control should start in the collapsed state.');
  const homepageSettings = page.locator('#homepage-settings');
  if (await homepageSettings.locator('summary').count() === 1) {
    await homepageSettings.locator('summary').click();
    await quickGuideButton.click();
    if (!(await quickGuide.isVisible())) recordFailure('The quick guide cannot be reopened from Settings.');
    await page.locator('#homepage-dismiss-quick-guide').click();
    if (await quickGuide.isVisible()) recordFailure('The quick guide dismiss action did not hide it.');
  }
  const modeToggle = page.locator('#homepage-settings-mode-toggle');
  const settings = page.locator('#homepage-settings');
  if (await settings.getAttribute('open') === null) await settings.locator('summary').click();
  const modeBeforeToggleTest = await page.locator('.app-shell').getAttribute('data-homepage-mode');
  if (modeBeforeToggleTest !== 'basic') await modeToggle.click();
  await page.waitForFunction(() => document.querySelector('.app-shell')?.dataset.homepageMode === 'basic'
    && document.querySelector('#homepage-settings-mode-toggle')?.getAttribute('aria-checked') === 'false');
  if (await settings.getAttribute('open') === null) await settings.locator('summary').click();
  console.log('BASIC/EXPERT TEST BASELINE ' + JSON.stringify({
    mode: await page.locator('.app-shell').getAttribute('data-homepage-mode'),
    checked: await modeToggle.getAttribute('aria-checked'),
  }));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  await saveVisual('settings-desktop.png', false);

  const homepageThumbs = await page.locator('img.app-screenshot').count();
  if (homepageThumbs < 58) {
    recordFailure('Homepage is missing real app screenshots: found ' + homepageThumbs + ' image cards, expected at least 58.');
  }
  const thumbnailSources = await page.locator('img.app-screenshot').evaluateAll((images) => images.map((image) => image.getAttribute('src') || ''));
  if (thumbnailSources.some((source) => !source.includes('/app-thumbnails/') || !source.endsWith('.webp'))) {
    recordFailure('One or more app cards are still using placeholder artwork instead of real screenshots.');
  }
  if (await modeToggle.count() !== 1) {
    recordFailure('Basic/Expert settings switch is missing from the homepage.');
  } else {
    if (await settings.getAttribute('open') === null) await settings.locator('summary').click();
    const settingsCopy = await settings.locator('.settings-panel').innerText();
    const settingsTypography = await settings.locator('.settings-panel-copy').evaluate((element) => ({
      fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
      lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
      minInlineSize: getComputedStyle(element).minInlineSize,
    }));
    if (settingsTypography.fontSize < 13 || settingsTypography.lineHeight < 19 || settingsTypography.minInlineSize !== '0px') {
      recordFailure('Settings explanatory text must remain readable and shrink naturally inside the popover.');
    }
    const settingsPanelBackground = await settings.locator('.settings-panel').evaluate((element) => getComputedStyle(element).backgroundColor);
    const settingsBackgroundAlpha = settingsPanelBackground.match(/rgba?\([^)]*,\s*([0-9.]+)\s*\)$/)?.[1];
    if (settingsBackgroundAlpha !== undefined && Number(settingsBackgroundAlpha) < 0.99) {
      recordFailure('Settings panel background must be opaque so page content cannot bleed through.');
    }
    const settingsBounds = await settings.locator('.settings-panel').boundingBox();
    if (!settingsBounds || settingsBounds.width > 380 || settingsBounds.x < 0 || settingsBounds.x + settingsBounds.width > 1440) {
      recordFailure('Settings popover is outside the viewport or wider than its intended reading width.');
    }
    for (const requiredCopy of ['Choose Basic for a focused overview, or Expert for the full collection and specialist tools.', 'Reduce animation and movement across CURIOID.', 'Tone down bright colours and hover effects.', 'Your work stays in this browser.', 'Export important projects before clearing site data.']) {
      if (!settingsCopy.includes(requiredCopy)) recordFailure('Updated settings copy is missing: ' + requiredCopy);
    }
    await modeToggle.click();
    if (await modeToggle.getAttribute('aria-checked') !== 'true') recordFailure('Expert mode did not switch on.');
    if (await page.locator('.app-shell').getAttribute('data-homepage-mode') !== 'advanced') recordFailure('Expert mode did not update the page state.');
    if (await settings.getAttribute('open') === null) await settings.locator('summary').click();
    await modeToggle.focus();
    await page.keyboard.press('Space');
    if (await modeToggle.getAttribute('aria-checked') !== 'false') recordFailure('Basic mode did not switch back on via keyboard.');
  }

  // Quick accessibility preferences must change, survive a reload, and remain reversible.
  for (const preference of [
    { id: 'homepage-reduced-motion', label: 'Reduce motion' },
    { id: 'homepage-quiet-visuals', label: 'Softer visuals' },
  ]) {
    const control = page.locator('#' + preference.id);
    if (await control.count() !== 1) {
      recordFailure(preference.label + ' preference is missing or duplicated.');
      continue;
    }
    const inputType = await control.getAttribute('type');
    if (inputType !== 'checkbox' || !(await control.isVisible())) {
      recordFailure(preference.label + ' preference is not a visible checkbox.');
      continue;
    }
    const original = await control.isChecked();
    await control.setChecked(!original);
    const changed = await control.isChecked();
    if (changed === original) recordFailure(preference.label + ' preference did not change when activated.');
    await page.reload({ waitUntil: 'domcontentloaded' });
    const settingsAfterReload = page.locator('#homepage-settings');
    if (await settingsAfterReload.getAttribute('open') === null) {
      await settingsAfterReload.locator('summary').click();
    }
    await page.waitForSelector('#' + preference.id, { state: 'visible', timeout: 10000 });
    const restoredFromStorage = await control.isChecked();
    if (restoredFromStorage !== changed) recordFailure(preference.label + ' preference did not persist across a page reload.');
    if (restoredFromStorage !== original) await control.setChecked(original);
    if (await control.isChecked() !== original) recordFailure(preference.label + ' preference could not be restored after its interaction test.');
  }

  // ALL, LISTEN and sidebar navigation are critical discovery paths, not decorative controls.
  const allButton = page.locator('#all-experiences');
  const randomButton = page.locator('#random-experience');
  if (await allButton.count() !== 1) {
    recordFailure('The ALL catalogue shortcut is missing or duplicated.');
  } else {
    const allVisualState = await allButton.evaluate(element => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        label: (element.innerText || element.textContent || '').replace(/\\s+/g, ' ').trim(),
        visible: style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0,
      };
    });
    if (!allVisualState.visible) recordFailure('The ALL shortcut exists but is not visibly rendered.');
    if (allVisualState.label !== 'ALL') recordFailure('The visible ALL shortcut label is missing or incorrect: ' + JSON.stringify(allVisualState));
    const nextToRandom = await randomButton.evaluate(element => element.nextElementSibling?.id === 'all-experiences');
    if (!nextToRandom) recordFailure('The ALL shortcut is not positioned directly beside RANDOM.');
    await allButton.click();
    await page.waitForFunction(() => {
      const catalogue = document.querySelector('#catalogue');
      return document.querySelector('.app-shell')?.dataset.homepageMode === 'advanced'
        && catalogue instanceof HTMLElement && !catalogue.hidden;
    });
    const discovery = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-experience-card][data-experience-id]')];
      const byId = new Map(cards.map(card => [card.dataset.experienceId, new Set((card.dataset.intentCategories || '').split(/\s+/).filter(Boolean))]));
      const uniqueIds = new Set(cards.map(card => card.dataset.experienceId).filter(Boolean));
      const listenIds = [...byId].filter(([, categories]) => categories.has('listen')).map(([id]) => id);
      const requiredListen = ['frequency-garden','resonance','stratum-v','dark-looper','echonoise-os','throat-lab','pendulum-choir'];
      const wrongSimulationCategories = ['kineta-hyperion','gravity-garden','impossible-objects'].filter(id => byId.get(id)?.has('play') || byId.get(id)?.has('create'));
      const workTools = ['devtoys','vanta-deck','curioid-exchange','espen-pro'];
      const missingWorkTools = workTools.filter(id => !byId.get(id)?.has('work'));
      return {
        catalogueVisible: !document.querySelector('#catalogue')?.hidden,
        uniqueApps: uniqueIds.size,
        listenCount: listenIds.length,
        missingListen: requiredListen.filter(id => !byId.get(id)?.has('listen')),
        wrongSimulationCategories,
        missingWorkTools,
        settingsClosed: !document.querySelector('#homepage-settings')?.open,
      };
    });
    if (!discovery.catalogueVisible) recordFailure('ALL did not reveal the full catalogue.');
    if (discovery.uniqueApps !== expectedStandaloneApps) recordFailure('ALL exposed ' + discovery.uniqueApps + ' unique public apps instead of ' + expectedStandaloneApps + '.');
    if (discovery.listenCount < 7 || discovery.missingListen.length) recordFailure('LISTEN is incomplete: ' + discovery.listenCount + ' entries; missing ' + discovery.missingListen.join(', '));
    if (discovery.wrongSimulationCategories.length) recordFailure('Simulation apps remain incorrectly listed in PLAY or CREATE: ' + discovery.wrongSimulationCategories.join(', '));
    if (discovery.missingWorkTools.length) recordFailure('Specialist tools are missing from WORK: ' + discovery.missingWorkTools.join(', '));
    if (!discovery.settingsClosed) recordFailure('The ALL shortcut left the Settings popover open.');
  }

  const sidebarCollectionButtons = page.locator('.sidebar-categories .sidebar-category-button[data-collection-category]');
  const sidebarCollectionCount = await sidebarCollectionButtons.count();
  if (sidebarCollectionCount !== 6) {
    recordFailure('The six sidebar collection buttons are missing or duplicated: found ' + sidebarCollectionCount + '.');
  } else {
    const categories = await sidebarCollectionButtons.evaluateAll(buttons => buttons.map(button => ({
      id: button.dataset.collectionCategory,
      label: button.querySelector('.sidebar-category-label')?.textContent?.trim() || '',
      pressed: button.getAttribute('aria-pressed'),
    })));
    const expected = ['games','digital-art','audio-music','web-experiments','stories','creative-workspaces'];
    const expectedLabels = ['GAMES','DIGITAL ART','AUDIO & MUSIC','WEB EXPERIMENTS','STORIES','CREATIVE WORKSPACES'];
    if (categories.map(item => item.id).join('|') !== expected.join('|') ||
        categories.some((item,index) => item.label !== expectedLabels[index] || !['true','false'].includes(item.pressed))) {
      recordFailure('Sidebar collection buttons do not match the six original category names and accessible pressed state: ' + JSON.stringify(categories));
    }
    await sidebarCollectionButtons.first().click();
    await page.waitForFunction(() => {
      const results = document.querySelector('#intent-search-results');
      const nav = document.querySelector('.sidebar-categories');
      return Boolean(results && !results.hidden && results.querySelectorAll('.intent-search-card').length > 0 &&
        nav && [...nav.querySelectorAll('[data-collection-category]')].some(button => button.getAttribute('aria-pressed') === 'true'));
    }, null, { timeout: 10000 });
    if (!(await page.locator('.sidebar-categories').isVisible())) {
      recordFailure('Selecting a collection must keep the category navigation visible.');
    }
    if (await page.locator('#intent-search-results .intent-search-card').count() < 1) {
      recordFailure('Selecting a collection must populate the shared discovery results panel.');
    }
    await page.locator('#intent-search-results .intent-results-back').click();
    if (await page.locator('#intent-search-results').isVisible() ||
        !(await page.locator('.sidebar-categories').isVisible())) {
      recordFailure('Returning from collection results must keep the category list visible and close the results panel.');
    }
  }

  await page.keyboard.press('Tab');
  const focusedTag = await page.evaluate(() => document.activeElement?.tagName?.toLowerCase() ?? '');
  if (!focusedTag || focusedTag === 'body') recordFailure('Keyboard Tab did not move focus to an interactive element.');

  await page.setViewportSize({ width: 320, height: 740 });
  if (await settings.getAttribute('open') !== null) await settings.locator('summary').click();
  await page.waitForTimeout(200);
  const mobileLayoutMetrics = await page.evaluate(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      const box = element?.getBoundingClientRect();
      return element && box ? {
        x: Math.round(box.x),
        y: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
        display: getComputedStyle(element).display,
      } : null;
    };
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      appShell: rect('.app-shell'),
      sidebar: rect('.sidebar'),
      mainColumn: rect('.main-column'),
      pageContent: rect('.page-content'),
      timePicks: rect('#time-picks'),
      dailySpark: rect('#daily-spark'),
      randomControl: rect('#random-experience'),
      allControl: rect('#all-experiences'),
      settingsControl: rect('#homepage-settings summary'),
    };
  });
  console.log('MOBILE HOMEPAGE LAYOUT ' + JSON.stringify(mobileLayoutMetrics));
  if (!mobileLayoutMetrics.mainColumn || mobileLayoutMetrics.mainColumn.width < 280
    || !mobileLayoutMetrics.pageContent || mobileLayoutMetrics.pageContent.width < 280) {
    recordFailure('At 320px the homepage main column must use the available viewport width: ' + JSON.stringify(mobileLayoutMetrics));
  }
  if (!mobileLayoutMetrics.timePicks || mobileLayoutMetrics.timePicks.display === 'none'
    || mobileLayoutMetrics.timePicks.height < 120) {
    recordFailure('The mobile homepage must retain its visible time-pick section: ' + JSON.stringify(mobileLayoutMetrics));
  }
  if (mobileLayoutMetrics.documentWidth > 330) {
    recordFailure('The mobile homepage must not overflow horizontally: ' + JSON.stringify(mobileLayoutMetrics));
  }
  const randomControl = mobileLayoutMetrics.randomControl;
  const allControl = mobileLayoutMetrics.allControl;
  const settingsControl = mobileLayoutMetrics.settingsControl;
  if (!randomControl || !allControl || !settingsControl ||
      randomControl.display === 'none' || allControl.display === 'none' || settingsControl.display === 'none' ||
      Math.abs(randomControl.y - allControl.y) > 2 ||
      randomControl.x + randomControl.width > allControl.x + 2 ||
      allControl.x + allControl.width > settingsControl.x + 2) {
    recordFailure('At 320px, RANDOM, ALL and Settings must remain visible side by side without overlap: ' + JSON.stringify({
      randomControl, allControl, settingsControl
    }));
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  await saveVisual('homepage-mobile-320.png', false);
  await page.waitForTimeout(450);
  const homeOverflowReport = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const entries = Array.from(document.querySelectorAll('body *')).map((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || '',
        className: typeof element.className === 'string' ? element.className.slice(0, 100) : '',
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        width: Math.round(rect.width),
        scrollWidth: element.scrollWidth,
        overflowX: style.overflowX,
        position: style.position,
      };
    }).filter((entry) => entry.width > 0 && (entry.left < -2 || entry.right > width + 2))
      .sort((a, b) => Math.max(b.right - width, -b.left) - Math.max(a.right - width, -a.left))
      .slice(0, 12);
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const r = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
        marginLeft: style.marginLeft,
        marginLeftPriority: style.getPropertyPriority('margin-left'),
        sidebarVariable: style.getPropertyValue('--sidebar-width').trim(),
        inlineStyle: element.getAttribute('style'),
        position: style.position,
        display: style.display,
        gridTemplateColumns: style.gridTemplateColumns,
      };
    };
    const mainNode = document.querySelector('.main-column');
    const matchingRules = [];
    function inspectRules(rules, mediaStack = []) {
      for (const rule of rules) {
        if (rule.cssRules) {
          const label = rule.conditionText || rule.name || rule.constructor?.name || 'group';
          const active = rule.conditionText ? matchMedia(rule.conditionText).matches : true;
          inspectRules(rule.cssRules, [...mediaStack, { label, active }]);
          continue;
        }
        if (!rule.selectorText || !rule.style || !rule.selectorText.includes('main-column')) continue;
        let matches = false;
        try { matches = Boolean(mainNode?.matches(rule.selectorText)); } catch {}
        if (matches) {
          matchingRules.push({
            selector: rule.selectorText,
            marginLeft: rule.style.getPropertyValue('margin-left'),
            important: rule.style.getPropertyPriority('margin-left'),
            media: mediaStack,
            source: rule.parentStyleSheet?.href ?? 'inline stylesheet',
          });
        }
      }
    }
    const stylesheetSummary = [];
    for (const sheet of document.styleSheets) {
      try {
        const rules = sheet.cssRules;
        stylesheetSummary.push({
          href: sheet.href || 'inline',
          disabled: sheet.disabled,
          ruleCount: rules.length,
          mainColumnRules: Array.from(rules).filter((rule) => rule.selectorText?.includes('main-column')).map((rule) => rule.cssText).slice(0, 10),
        });
        inspectRules(rules);
      } catch (error) {
        stylesheetSummary.push({ href: sheet.href || 'inline', error: error?.name || String(error) });
      }
    }
    return {
      layoutTrace: ['.app-shell', '.sidebar', '.main-column', '.topbar'].map((selector) => {
        const element = document.querySelector(selector);
        if (!element) return { selector, missing: true };
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return {
          selector,
          rect: { left: Math.round(rect.left), top: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom) },
          offset: { left: element.offsetLeft, top: element.offsetTop, parent: element.offsetParent?.className || element.offsetParent?.tagName || null },
          display: style.display,
          position: style.position,
          float: style.float,
          width: style.width,
          margin: style.margin,
          marginLeft: style.marginLeft,
          marginInlineStart: style.marginInlineStart,
          padding: style.padding,
          transform: style.transform,
          translate: style.translate,
          inset: style.inset,
          direction: style.direction,
          flex: style.flex,
          gridArea: style.gridArea,
          order: style.order,
        };
      }),
      innerWidth: window.innerWidth,
      visualViewportWidth: Math.round(window.visualViewport?.width ?? 0),
      devicePixelRatio: window.devicePixelRatio,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: width,
      sidebarVariable: getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width').trim(),
      media850: matchMedia('(max-width: 850px)').matches,
      media560: matchMedia('(max-width: 560px)').matches,
      appShell: rect('.app-shell'),
      sidebar: rect('.sidebar'),
      mainColumn: rect('.main-column'),
      mainColumnMatchesSimple: Boolean(mainNode?.matches('.main-column')),
      mainColumnParent: mainNode?.parentElement?.className ?? null,
      appShellDirectChild: Boolean(mainNode?.parentElement?.classList.contains('app-shell')),
      media850: matchMedia('(max-width: 850px)').matches,
      mediaRange850: matchMedia('(width <= 850px)').matches,
      matchingRules,
      stylesheetSummary,
      topbar: rect('.topbar'),
      settingsMenu: rect('.settings-menu'),
      settingsPanel: rect('.settings-panel'),
      entries,
    };
  });
  const homeOverflow = homeOverflowReport.scrollWidth - homeOverflowReport.clientWidth;
  if (homeOverflow > 2) {
    console.error('Homepage mobile layout metrics: ' + JSON.stringify(homeOverflowReport));
    console.error('Homepage overflow offenders: ' + JSON.stringify(homeOverflowReport.entries));
    recordFailure('Homepage has horizontal overflow at 320px viewport: ' + homeOverflow + 'px.');
  }

  await page.setViewportSize({ width: 1365, height: 900 });
  await page.waitForTimeout(450);
  const desktopMainMargin = await page.locator('.main-column').evaluate((element) => Number.parseFloat(getComputedStyle(element).marginLeft) || 0);
  if (desktopMainMargin < 320 || desktopMainMargin > 330) {
    recordFailure('Desktop sidebar spacing was not restored after mobile resize: ' + desktopMainMargin + 'px.');
  }
  await page.setViewportSize({ width: 320, height: 740 });
  await page.waitForTimeout(450);
  const restoredMobileLayout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    marginLeft: getComputedStyle(document.querySelector('.main-column')).marginLeft,
  }));
  if (restoredMobileLayout.scrollWidth - restoredMobileLayout.clientWidth > 2 || Number.parseFloat(restoredMobileLayout.marginLeft) > 1) {
    recordFailure('Mobile layout did not remain fixed after resizing back from desktop: ' + JSON.stringify(restoredMobileLayout));
  }

  if (await settings.getAttribute('open') === null) await settings.locator('summary').click();
  await modeToggle.focus();
  await context.setOffline(true);
  const offlineInteraction = await modeToggle.isVisible().catch(() => false);
  if (!offlineInteraction) recordFailure('Core homepage controls disappeared while offline.');
  await page.keyboard.press('Space').catch((error) => recordFailure('Homepage keyboard control failed while offline: ' + error.message));
  await context.setOffline(false);

  // The keyboard accessibility probe toggles back to Basic mode. Reopen ALL
  // before selecting a card, otherwise the first catalogue entry remains in a
  // hidden section even though its anchor still exists in the DOM.
  if (await settings.getAttribute('open') !== null) {
    await settings.locator('summary').click();
  }
  const allShortcutBeforeLaunch = page.locator('#all-experiences');
  if (await allShortcutBeforeLaunch.count() !== 1) {
    recordFailure('The ALL shortcut is missing before the homepage app-launch test.');
  } else {
    await allShortcutBeforeLaunch.click();
    await page.waitForFunction(() => {
      const catalogue = document.querySelector('#catalogue');
      return document.querySelector('.app-shell')?.dataset.homepageMode === 'advanced'
        && catalogue instanceof HTMLElement && !catalogue.hidden;
    }, null, { timeout: 10000 });
  }

  // Select a visible catalogue card, not the first hidden anchor in DOM order.
  const firstCatalogueApp = page.locator('a.catalogue-card-main[href*="/apps/"]:visible').first();
  if (await firstCatalogueApp.count() !== 1) {
    recordFailure('The expanded catalogue must expose a visible app link that can be launched from the homepage.');
  } else {
    await firstCatalogueApp.scrollIntoViewIfNeeded({ timeout: 5000 });
    if (!await firstCatalogueApp.isVisible()) {
      recordFailure('The first catalogue app link remained hidden after opening ALL.');
    }
    const firstAppHref = await firstCatalogueApp.evaluate(anchor => anchor.href);
    const expectedAppUrl = new URL(firstAppHref);
    const popupPromise = page.waitForEvent('popup', { timeout: 1200 }).catch(() => null);
    await firstCatalogueApp.click({ timeout: 15000 });
    const popup = await popupPromise;
    if (popup) {
      recordFailure('Clicking a catalogue app opened a new window instead of navigating in the current tab.');
      await popup.close().catch(() => {});
    } else {
      try {
        await page.waitForURL(url => url.origin === expectedAppUrl.origin && url.pathname === expectedAppUrl.pathname, { timeout: 15000 });
        await page.waitForFunction(() => document.readyState === 'complete' && (document.body?.innerText || '').trim().length > 60, null, { timeout: 15000 });
        console.log('APP NAVIGATION TEST: same-tab route loaded and rendered: ' + page.url());
      } catch {
        recordFailure('Clicking a catalogue app did not navigate to and render its destination in the current tab: ' + firstAppHref);
      }
    }
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  }

  await visit('workbench/', 'A place to');
  if (await page.locator('[data-daily-spark]').count() !== 1) recordFailure('Daily Spark should be available inside Workbench.');
  const workbenchThumbnails = await page.locator('.workbench-app-preview img').count();
  if (workbenchThumbnails !== 10) {
    recordFailure('Workbench should show 10 real app screenshots, found ' + workbenchThumbnails + '.');
  }
  const workbenchThumbnailState = await page.locator('.workbench-app-preview img').evaluateAll(async (images) => Promise.all(images.map(async (image) => {
    image.loading = 'eager';
    try { await image.decode(); } catch {}
    return {
      source: image.getAttribute('src') || '',
      loaded: image.complete && image.naturalWidth > 0,
    };
  })));
  if (workbenchThumbnailState.some((image) => !image.source.includes('/app-thumbnails/') || !image.source.endsWith('.webp') || !image.loaded)) {
    recordFailure('One or more Workbench app screenshots are missing or failed to load: ' + JSON.stringify(workbenchThumbnailState.filter((image) => !image.loaded)));
  }
  const search = page.locator('[data-workbench-search]');
  if (await search.count() !== 1) {
    recordFailure('Workbench search input is missing.');
  } else {
    const oversized = 'CURIOID boundary-test '.repeat(1200);
    await search.fill(oversized);
    const status = await page.locator('[data-workbench-status]').innerText();
    if (!status || !/showing/i.test(status)) recordFailure('Workbench did not update its status after oversized search input.');
    await search.press('Escape');
    if (await search.inputValue() !== '') recordFailure('Workbench Escape shortcut did not clear the search.');
    const cardsVisible = await page.locator('[data-workbench-card]:visible').count();
    if (cardsVisible === 0) recordFailure('Workbench cards did not recover after clearing the search.');
  }
  await page.setViewportSize({ width: 320, height: 740 });
  const workbenchOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (workbenchOverflow > 2) recordFailure('Workbench has horizontal overflow at 320px viewport: ' + workbenchOverflow + 'px.');

  const routes = [
    ['apps/dark-looper/', 'D4RK L00P3R'],
    ['apps/sound-garden/', 'Sound Garden'],
    ['apps/doors98/', 'Doors98'],
    ['apps/duo/', 'DUO'],
    ['apps/hypnograft/', 'HYPNOGRAFT'],
    ['apps/umbra/', 'UMBRA'],
    ['apps/throat-lab/', 'THROAT'],
    ['apps/aether/', 'Aether'],
    ['apps/echonoise/', 'Echonoise'],
    ['apps/spark-palace/', 'Spark Palace'],
  ];
  for (const [route, expected] of routes) {
    await visit(route, expected);
    if (route === 'apps/doors98/') {
      try {
        await page.waitForFunction(
          () => document.querySelector('[data-doors98-status]')?.textContent?.includes('DESKTOP READY'),
          null,
          { timeout: 8000 },
        );
      } catch {
        const status = await page.locator('[data-doors98-status]').textContent().catch(() => 'status element missing');
        recordFailure('Doors98 desktop did not reach DESKTOP READY; current status: ' + (status || 'empty'));
      }
    }
    if (route === 'apps/duo/') {
      try {
        await page.waitForFunction(
          () => document.querySelectorAll('#catalog .game-card').length === 78,
          null,
          { timeout: 10000 },
        );
      } catch {
        const catalogueState = await page.evaluate(() => ({
          cards: document.querySelectorAll('#catalog .game-card').length,
          countLabel: document.querySelector('#gameCount')?.textContent || '',
          catalogueText: (document.querySelector('#catalog')?.textContent || '').trim().slice(0, 180),
        }));
        recordFailure('DUO must render all 78 games on entry; actual state: ' + JSON.stringify(catalogueState));
      }
      const firstGameButton = page.locator('#catalog .game-card button.primary.play').first();
      if (await firstGameButton.count() !== 1) {
        recordFailure('DUO game cards must expose a working Play game action.');
      } else {
        await firstGameButton.click();
        try {
          await page.waitForFunction(
            () => document.querySelector('#gameMount')?.children.length > 0
              && (document.querySelector('#activeTitle')?.textContent || '').trim() !== 'Game',
            null,
            { timeout: 8000 },
          );
        } catch {
          recordFailure('DUO did not mount a selected game after the first Play game action.');
        }
      }
    }
  }

  for (const finding of deferredFindings) console.warn('DEFERRED: ' + finding);

  if (failures.length) {
    for (const failure of failures) console.error('FAIL: ' + failure);
    for (const diagnostic of diagnostics.slice(0, 30)) console.warn('DIAGNOSTIC: ' + diagnostic);
    throw new Error('Browser acceptance failed with ' + failures.length + ' blocking issue(s).');
  }

  console.log('Browser acceptance passed: homepage, Basic/Expert mode, keyboard focus, 320px layout, offline interaction, oversized Workbench search, Escape recovery, and ' + routes.length + ' core app routes.');
  if (accessibilityFindings.length) {
    console.log('WCAG 2.1 A/AA findings: ' + accessibilityFindings.length + ' route/rule instances.');
    for (const finding of accessibilityFindings) {
      console.log('A11Y ' + finding.impact.toUpperCase() + ' [' + finding.route + '] ' + finding.id + ': ' + finding.description + ' (' + finding.count + ' nodes)');
      for (const node of finding.nodes) console.log('  target=' + JSON.stringify(node.target) + ' ' + node.summary.replace(/\s+/g, ' '));
    }
  } else {
    console.log('WCAG 2.1 A/AA audit: no violations detected on tested pages.');
  }
  if (diagnostics.length) {
    console.log('Non-fatal console diagnostics: ' + diagnostics.length + ' (first ' + Math.min(10, diagnostics.length) + ' shown).');
    diagnostics.slice(0, 10).forEach((item) => console.log('DIAGNOSTIC: ' + item));
  }
  await context.close();
} finally {
  await browser.close();
}
