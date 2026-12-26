import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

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
assert.equal(experiences.length, 58, `Expected 58 canonical experiences, found ${experiences.length}`);
assert.equal(new Set(experiences.map((item) => item.id)).size, experiences.length, 'Experience IDs must be unique');
const byId = new Map(experiences.map((item) => [item.id, item]));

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
    viewport: { width: 1120, height: 630 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => failures.push(`${page.url()}: ${error.message}`));

  for (const experience of experiences) {
    const target = new URL(routeFor(experience), baseUrl);
    const response = await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.equal(response?.status(), 200, `${experience.id} returned HTTP ${response?.status() ?? 'no response'}`);
    await page.evaluate(async () => {
      if (document.fonts?.ready) await document.fonts.ready;
    });
    await page.waitForTimeout(450);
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
      quality: 82,
      animations: 'disabled',
      caret: 'hide',
      fullPage: false,
    });
    assert.ok(screenshot.byteLength > 4000, `${experience.id} thumbnail is unexpectedly small (${screenshot.byteLength} bytes)`);
    console.log(`Captured ${experience.id}: ${screenshot.byteLength} bytes`);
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
