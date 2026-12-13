import { chromium } from 'playwright';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const outputDir = path.resolve('artifacts/visual-comparison');
const previewUrl = process.env.CURIOID_PREVIEW_URL ?? 'http://127.0.0.1:4321/curioid/';
const sourceUrl = process.env.CURIOID_SOURCE_URL ?? 'http://127.0.0.1:4310/curioid/';
const sourceReference = process.env.CURIOID_SOURCE_REFERENCE ?? 'unspecified source snapshot';
const liveSiteUrl = process.env.CURIOID_LIVE_SITE_URL ?? 'https://stelioswinters.com/curioid/';
const viewports = [
  { id: 'desktop', width: 1440, height: 900, expectedVisibleCards: 4 },
  { id: 'laptop', width: 1280, height: 800, expectedVisibleCards: 4 },
  { id: 'tablet', width: 820, height: 1180, expectedVisibleCards: 2 },
  { id: 'phone', width: 390, height: 844, expectedVisibleCards: 1 },
];

await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const summary = {
  capturedAt: new Date().toISOString(),
  browser: { name: 'Chromium', version: browser.version() },
  sourceUrl,
  sourceReference,
  liveSiteUrl,
  previewUrl,
  viewports,
  liveSiteProbe: null,
  source: { available: false, reference: sourceReference, error: null, captures: [] },
  preview: { available: false, captures: [], interactionChecks: {} },
  review: {
    pairedScreenshotsAvailable: false,
    pixelComparisonPerformed: false,
    note: 'The source side is the exact protected main snapshot named in sourceReference, served locally under /curioid/. The custom-domain URL is probed separately. Paired full-page captures and layout metrics are generated for human visual review; this workflow does not claim a pixel-perfect match.',
  },
};

async function capturePage(page, url, filePrefix, source = false) {
  let response;
  try {
    response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (response && !response.ok()) throw new Error(`HTTP ${response.status()} for ${url}`);
    await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.fonts?.ready ?? Promise.resolve()).catch(() => {});
    await page.waitForTimeout(1200);
    await page.addStyleTag({ content: `
      *, *::before, *::after { animation-play-state: paused !important; transition-duration: 0s !important; caret-color: transparent !important; }
    ` }).catch(() => {});
    const metrics = await page.evaluate(() => {
      const rect = (element) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return {
          x: Math.round(box.x), y: Math.round(box.y),
          width: Math.round(box.width), height: Math.round(box.height),
        };
      };
      const visible = (element, clip) => {
        const box = element.getBoundingClientRect();
        const clipping = clip?.getBoundingClientRect() ?? { left: 0, right: document.documentElement.clientWidth };
        const left = Math.max(box.left, clipping.left, 0);
        const right = Math.min(box.right, clipping.right, document.documentElement.clientWidth);
        const intersection = Math.max(0, right - left);
        return box.width > 0 && box.height > 0 && intersection / box.width >= 0.6;
      };
      const hero = document.querySelector('.hero, #hero, [class*="hero"]');
      const heroTitle = document.querySelector('#hero-title, h1');
      const sidebar = document.querySelector('.sidebar, aside[aria-label]');
      const featuredWindow = document.querySelector('#featured-window, #featuredCarousel, .featured-carousel');
      const activeTurn = document.querySelector('.featured-turn:not([aria-hidden="true"])');
      const featuredCards = activeTurn
        ? [...activeTurn.querySelectorAll('.featured-card')].filter((element) => visible(element, featuredWindow))
        : [...document.querySelectorAll('.featured-preview-grid .featured-project-card')].filter((element) => visible(element, featuredWindow));
      return {
        title: document.title,
        viewport: { width: innerWidth, height: innerHeight },
        document: {
          width: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
          horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        },
        heroTitle: heroTitle?.innerText?.trim() ?? null,
        hero: rect(hero),
        heroTitleBox: rect(heroTitle),
        sidebar: rect(sidebar),
        featuredWindow: rect(featuredWindow),
        visibleFeaturedCards: featuredCards.length,
        firstFeaturedCard: rect(featuredCards[0]),
        collectionLinks: document.querySelectorAll('.sidebar-categories a, .collection-nav a').length,
        homepageMode: document.querySelector('.app-shell')?.getAttribute('data-homepage-mode') ?? null,
        catalogueExpanded: document.querySelector('#catalogue') ? !document.querySelector('#catalogue').hidden : null,
        primaryCatalogueCards: document.querySelectorAll('[data-experience-card]').length,
        visibleCatalogueCards: [...document.querySelectorAll('[data-experience-card]')].filter(element => element.getClientRects().length > 0).length,
        expandedWorkshops: document.querySelectorAll('.workshop-card[open]').length,
        advancedSectionsVisible: document.querySelectorAll('[data-advanced-section]:not([hidden])').length,
        basicOnlyVisible: [...document.querySelectorAll('[data-basic-only]')].filter(element => element.getClientRects().length > 0).length,
      };
    });
    const screenshot = path.join(outputDir, `${filePrefix}.png`);
    await page.screenshot({ path: screenshot, fullPage: true, animations: 'disabled' });
    console.log(`${source ? 'Source' : 'Preview'} ${filePrefix}: HTTP ${response?.status() ?? 'no status'}, ${metrics.document.width}x${metrics.document.height}, horizontal overflow ${metrics.document.horizontalOverflow}`);
    return {
      screenshot: path.basename(screenshot),
      screenshotBytes: (await stat(screenshot)).size,
      httpStatus: response?.status() ?? null,
      ...metrics,
    };
  } catch (error) {
    const message = `${source ? 'Source' : 'Preview'} capture failed for ${url}: ${error?.message ?? error}`;
    if (source) summary.source.error = message;
    else throw new Error(message, { cause: error });
    return null;
  }
}

try {
  // Record whether the custom domain is directly accessible to the CI runner.
  try {
    const response = await fetch(liveSiteUrl, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
    summary.liveSiteProbe = { url: response.url, httpStatus: response.status, available: response.ok };
  } catch (error) {
    summary.liveSiteProbe = { url: liveSiteUrl, available: false, error: error?.message ?? String(error) };
  }

  // Capture the checked-out main source snapshot first. This is the reproducible
  // production source baseline; the custom domain is probed independently above.
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const capture = await capturePage(page, sourceUrl, `source-${viewport.id}`, true);
    if (capture) summary.source.captures.push({ viewport: viewport.id, ...capture });
    await context.close();
  }
  summary.source.available = summary.source.captures.length === viewports.length;
  if (!summary.source.available) throw new Error(`Protected main source snapshot capture incomplete: ${summary.source.captures.length}/${viewports.length} viewports. ${summary.source.error ?? ''}`);

  // Capture the exact 2.0 static preview with its responsive states.
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
      isMobile: viewport.width <= 560,
      hasTouch: viewport.width <= 850,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const capture = await capturePage(page, previewUrl, `preview-${viewport.id}`);
    summary.preview.captures.push({ viewport: viewport.id, ...capture });

    if (capture.document.horizontalOverflow) {
      throw new Error(`2.0 ${viewport.id} layout has horizontal page overflow (${capture.document.width}px > ${viewport.width}px).`);
    }
    if (capture.heroTitle !== 'Small experiments.\nStrange results.' && !capture.heroTitle?.includes('Small experiments.')) {
      throw new Error(`2.0 ${viewport.id} hero heading was not found or rendered incorrectly.`);
    }
    if (capture.visibleFeaturedCards !== viewport.expectedVisibleCards) {
      throw new Error(`2.0 ${viewport.id} should show ${viewport.expectedVisibleCards} featured cards, but ${capture.visibleFeaturedCards} intersect the carousel viewport.`);
    }

    // Exercise the new four-item group navigation and the real catalogue controls.
    if (viewport.id === 'desktop') {
      const catalogue = page.locator('#catalogue');
      if (!(await catalogue.isHidden())) throw new Error('The default homepage must capture in Basic mode with the full catalogue collapsed.');
      if ((await page.locator('[data-advanced-section]:not([hidden])').count()) !== 0) throw new Error('Advanced content panels must remain closed in Basic mode.');
      if ((await page.locator('[data-basic-only]').count()) !== 1) throw new Error('Basic mode must retain its compact Advanced prompt and personal shortcuts.');
      if ((await page.locator('.basic-mode-shortcuts a[href="/curioid/apps/field-notes/"]').count()) !== 1) throw new Error('Field Notes shortcut is missing from Basic mode.');
      if ((await page.locator('.workshop-card[open]').count()) !== 0) throw new Error('Connected workshops must start collapsed.');
      if ((await page.locator('[data-experience-card]').count()) !== 54) throw new Error('The collapsed catalogue must still retain all 54 primary experience cards.');
      const settings = page.locator('#homepage-settings');
      if (!(await settings.evaluate(element => element.open))) {
        await settings.locator('summary').click();
      }
      await page.locator('#homepage-mode-advanced').click();
      if (await settings.evaluate(element => element.open)) throw new Error('Selecting Expert mode through Settings should close the menu.');
      if (await catalogue.isHidden()) throw new Error('Advanced mode did not reveal the full catalogue.');
      if ((await page.locator('[data-advanced-section]:not([hidden])').count()) !== 4) throw new Error('Advanced mode did not reveal all four additional homepage panels.');
      const featuredGroups = await page.locator('.featured-turn').count();
      if (featuredGroups !== 4) throw new Error(`Featured carousel should contain four four-card groups, found ${featuredGroups}.`);
      await page.locator('#featured-next').click();
      const nextCount = await page.locator('#featured-count').textContent();
      if (nextCount?.trim() !== '02 / 04') throw new Error(`Featured next control did not advance to the second four-card group: ${nextCount}`);
      await page.locator('#featured-next').click();
      const thirdCount = await page.locator('#featured-count').textContent();
      if (thirdCount?.trim() !== '03 / 04') throw new Error(`Featured next control did not reach the third four-card group: ${thirdCount}`);
      const thirdTurnTitles = (await page.locator('#featured-turn-3 .featured-card-copy h3').allTextContents()).map(title => title.trim());
      const expectedThirdTurn = ['The Liminal Vault', 'Resonance', 'Until 05:59', 'The Quiet Wing'];
      if (JSON.stringify(thirdTurnTitles) !== JSON.stringify(expectedThirdTurn)) {
        throw new Error(`Third featured turn does not contain the four new games in order: ${thirdTurnTitles.join(', ')}`);
      }
      await page.locator('#featured-next').click();
      const fourthCount = await page.locator('#featured-count').textContent();
      if (fourthCount?.trim() !== '04 / 04') throw new Error(`Featured next control did not reach the fourth four-card group: ${fourthCount}`);
      const fourthTurnTitles = (await page.locator('#featured-turn-4 .featured-card-copy h3').allTextContents()).map(title => title.trim());
      const expectedFourthTurn = ['Tethered Void', 'Threshold', 'Gravity Garden', 'Impossible Objects'];
      if (JSON.stringify(fourthTurnTitles) !== JSON.stringify(expectedFourthTurn)) {
        throw new Error(`Fourth featured turn does not match the canonical game group: ${fourthTurnTitles.join(', ')}`);
      }
      await page.locator('#featured-prev').click();
      const backToThirdCount = await page.locator('#featured-count').textContent();
      if (backToThirdCount?.trim() !== '03 / 04') throw new Error(`Featured previous control did not return to the third group: ${backToThirdCount}`);
      await page.locator('#featured-prev').click();
      const middleCount = await page.locator('#featured-count').textContent();
      if (middleCount?.trim() !== '02 / 04') throw new Error(`Featured previous control did not return to the second group: ${middleCount}`);
      await page.locator('#featured-prev').click();
      const previousCount = await page.locator('#featured-count').textContent();
      if (previousCount?.trim() !== '01 / 04') throw new Error(`Featured previous control did not return to the first group: ${previousCount}`);

      await page.locator('[data-category-filter="games"]').click();
      const gamesStatus = await page.locator('#catalogue-status').textContent();
      if (!gamesStatus?.includes('17')) throw new Error(`Games category count/filter did not report 17 experiences: ${gamesStatus}`);
      const visibleGames = await page.locator('[data-experience-card]:visible').count();
      if (visibleGames !== 17) throw new Error(`Games category filter showed ${visibleGames} cards instead of 17.`);

      // Search is intentionally combined with the active category filter. Reset
      // the filter to All before asserting that a workspace outside Games appears.
      await page.locator('[data-category-filter="all"]').click();
      await page.locator('#catalogue-search').fill('Espen Pro');
      const visibleEspen = await page.locator('[data-experience-card]:visible').count();
      if (visibleEspen !== 1) throw new Error(`Search for Espen Pro showed ${visibleEspen} cards instead of one.`);

      const settings = page.locator('#homepage-settings');
      if (!(await settings.evaluate(element => element.open))) {
        await settings.locator('summary').click();
      }
      await page.locator('#homepage-mode-basic').click();
      if (!(await catalogue.isHidden())) throw new Error('Basic mode did not collapse the full catalogue after interaction checks.');
      if ((await page.locator('[data-advanced-section]:not([hidden])').count()) !== 0) throw new Error('Basic mode did not collapse the four advanced content panels.');
      if (!(await page.locator('[data-basic-only]').isVisible())) throw new Error('Basic-only prompt did not return after switching back.');
      summary.preview.interactionChecks = {
        basicModeDefault: 'passed',
        advancedCatalogueReveal: 'passed',
        advancedPanelsReveal: 'passed',
        basicPanelsCollapse: 'passed',
        fieldNotesBasicShortcut: 'passed',
        expandableWorkshopsStartClosed: 'passed',
        featuredFourCardTurns: 'passed',
        fourPreviousGamesOnThirdTurn: 'passed',
        tetheredVoidOnFourthTurn: 'passed',
        gamesFilter: 'passed',
        clearFilterAndEspenProSearch: 'passed',
        returnToBasicMode: 'passed',
      };
    }
    await context.close();
  }
  summary.preview.available = summary.preview.captures.length === viewports.length;
  summary.review.pairedScreenshotsAvailable = summary.source.available && summary.preview.available;
} finally {
  await browser.close();
  console.log('Visual capture summary:', JSON.stringify(summary, null, 2));
  await writeFile(path.join(outputDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
}

if (!summary.preview.available) throw new Error('One or more 2.0 preview viewport captures are missing.');
if (!summary.source.available) {
  console.warn('Visual comparison remains pending: the live source could not be captured at all four viewports. The 2.0 preview screenshots and metrics were still saved.');
}
