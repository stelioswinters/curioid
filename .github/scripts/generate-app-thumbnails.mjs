import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';

const projectRoot = path.resolve(process.argv[2] || '.');
const baseUrl = new URL(process.argv[3] || 'http://127.0.0.1:4322/curioid/');
const dataDir = path.join(projectRoot, 'src/data/experiences');
const outputDir = path.join(projectRoot, 'public/app-thumbnails');
const require = createRequire(path.join(projectRoot, 'package.json'));
const { chromium } = require('playwright');

const experienceFiles = (await readdir(dataDir)).filter((name) => name.endsWith('.json')).sort();
const experiences = [];
for (const filename of experienceFiles) {
  const data = JSON.parse(await readFile(path.join(dataDir, filename), 'utf8'));
  assert.ok(Array.isArray(data), `${filename} must contain an experience array`);
  experiences.push(...data);
}
assert.ok(experiences.length > 0, 'At least one canonical experience is required for thumbnail generation.');
assert.equal(new Set(experiences.map((item) => item.id)).size, experiences.length, 'Experience IDs must be unique');
const byId = new Map(experiences.map((item) => [item.id, item]));

console.log('[thumbnails] Starting bounded capture for ' + experiences.length + ' canonical experiences.');

function routeFor(experience) {
  if (experience.v2Path) return experience.v2Path.replace(/^\/+/, '');
  if (experience.presentation === 'hosted' && experience.parentId) {
    const parent = byId.get(experience.parentId);
    assert.ok(parent?.v2Path, `Hosted experience ${experience.id} needs a parent route`);
    return `${parent.v2Path.replace(/^\/+/, '')}?workspace=${encodeURIComponent(experience.id)}`;
  }
  throw new Error(`No app route available for thumbnail ${experience.id}`);
}

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const failures = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1024, height: 576 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(20000);
  page.on('pageerror', (error) => failures.push(`${page.url()}: ${error.message}`));

  for (let index = 0; index < experiences.length; index += 1) {
    const experience = experiences[index];
    const target = new URL(routeFor(experience), baseUrl);
    console.log(`[thumbnails] ${index + 1}/${experiences.length} loading ${experience.id}: ${target.pathname}`);
    const response = await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 20000 });
    assert.equal(response?.status(), 200, `${experience.id} returned HTTP ${response?.status() ?? 'no response'}`);

    // A font request must never be able to freeze the complete catalogue release.
    // Wait briefly for local/web fonts, then capture with the page's available fallback.
    const fontsReady = await Promise.race([
      page.evaluate(() => document.fonts?.ready ? document.fonts.ready.then(() => true) : true),
      delay(2500).then(() => false),
    ]);
    if (!fontsReady) console.log(`[thumbnails] ${experience.id}: font readiness exceeded 2.5s; continuing with available fallback fonts.`);
    // A few experiences assemble their canvas, font set or welcome state after the first paint.
    // Give those pages a little more time so catalogue cards do not capture half-initialized screens.
    const extendedSettle = new Set(['hypnograft', 'kineta-hyperion', 'contact-sheet', 'pale-canopy', 'resonance']);
    await page.waitForTimeout(extendedSettle.has(experience.id) ? 1800 : 850);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.waitForFunction(() => {
      const visible = element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 2 && rect.height > 2 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || 1) > 0.02;
      };
      return ![...document.querySelectorAll('[aria-busy="true"],[data-loading="true"],.loading-screen,.loading-overlay')].some(visible);
    }, null, { timeout: 1800 }).catch(() => {});
    // Remove only transient UI from this screenshot page. Do not inject inline
    // CSS: strict production CSP must remain enforced during thumbnail capture.
    await page.evaluate(() => {
      const transientSelectors = [
        '#toast', '#zt-toast', '[id*="toast" i]', '[class*="toast" i]',
        '[role="tooltip"]', '.tooltip', '.snackbar', '.notification-toast',
        '.coachmark', '[data-coachmark]', '[data-onboarding-popover]',
        '.welcome-modal', '.welcome-backdrop', '.onboarding-modal', '.onboarding-backdrop',
        '.modal-backdrop', '.dialog-backdrop', '[data-thumbnail-transient]',
        '[data-transient-notice]', '[aria-modal="true"]', 'dialog[open]',
      ].join(',');
      document.querySelectorAll(transientSelectors).forEach(element => element.remove());
    });
    await page.mouse.move(0, 0);
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    const pageState = await page.evaluate(() => ({
      title: document.title,
      textLength: (document.body?.innerText || '').trim().length,
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    assert.ok(pageState.textLength >= 18, `${experience.id} did not render useful visible content`);
    assert.ok(pageState.width >= 300 && pageState.height >= 240, `${experience.id} rendered an implausibly empty viewport`);
    const destination = path.join(outputDir, `${experience.id}.webp`);
    const screenshot = await page.screenshot({
      path: destination,
      type: 'webp',
      quality: 80,
      animations: 'disabled',
      caret: 'hide',
      fullPage: false,
      timeout: 15000,
    });
    assert.ok(screenshot.byteLength > 4000, `${experience.id} thumbnail is unexpectedly small (${screenshot.byteLength} bytes)`);
    console.log(`[thumbnails] ${index + 1}/${experiences.length} captured ${experience.id}: ${screenshot.byteLength} bytes`);
  }
  await context.close();
} finally {
  await browser.close();
}

assert.deepEqual(failures, [], `Unhandled app errors during thumbnail capture: ${failures.slice(0, 8).join('; ')}`);
const generated = (await readdir(outputDir)).filter((name) => name.endsWith('.webp'));
assert.equal(generated.length, experiences.length, `Generated ${generated.length}/${experiences.length} app screenshots`);
const manifest = experiences.map((experience) => ({
  id: experience.id,
  title: experience.title,
  route: routeFor(experience),
  thumbnail: `app-thumbnails/${experience.id}.webp`,
}));
await writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`Generated ${generated.length} genuine app screenshots in ${outputDir}.`);
