#!/usr/bin/env node
import assert from 'node:assert/strict';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const homepagePath = path.join(dist, 'index.html');
const workbenchPath = path.join(dist, 'workbench/index.html');
let homepage = await readFile(homepagePath, 'utf8');

function replaceOne(source, pattern, replacement, label) {
  assert.match(source, pattern, label + ': required markup was not found.');
  return source.replace(pattern, replacement);
}

// Keep only the clickable CURIOID home link, Random and the Settings gear.
homepage = replaceOne(
  homepage,
  /<div class="topbar-identity">([\s\S]*?)<\/div>/,
  '<a class="topbar-identity" href="/curioid/" aria-label="CURIOID home">$1</a>',
  'top-bar identity',
);
homepage = homepage.replace(/<nav class="top-nav"[^>]*>[\s\S]*?<\/nav>/, '');
homepage = homepage.replace(/<span class="topbar-slash">[\s\S]*?<\/span><span>58 EXPERIENCES<\/span>/, '');
homepage = homepage.replace('NO DOWNLOADS · NO ACCOUNT · JUST EXPLORE', 'NO DOWNLOADS · NO ACCOUNT · NO ADS');

// Move card descriptions out of screenshot overlays and below the app title.
let featuredCardsUpdated = 0;
homepage = homepage.replace(/<a class="featured-card\b[^>]*>[\s\S]*?<\/a>/g, (card) => {
  const description = card.match(/<span class="featured-art-description">([\s\S]*?)<\/span>/);
  if (!description) return card;
  let updated = card
    .replace(description[0], '')
    .replace(/<span class="featured-art-index">[\s\S]*?<\/span>/, '')
    .replace(/<span class="featured-art-category">[\s\S]*?<\/span>/, '');
  const title = updated.match(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/i);
  const artOpening = updated.match(/<div\b[^>]*class="[^"]*\bfeatured-card-art\b[^"]*"[^>]*>/i);
  if (title && artOpening) {
    const titleTag = title[1].toLowerCase();
    updated = updated.replace(title[0], '<' + titleTag + ' class="featured-card-title-visually-hidden">' + title[2] + '</' + titleTag + '>');
    updated = updated.replace(artOpening[0], artOpening[0] + '<span class="featured-art-title-overlay" aria-hidden="true">' + title[2] + '</span>');
  } else {
    const featuredId = card.match(/data-featured-id="([^"]+)"/)?.[1] || 'unknown';
    console.warn('Featured card ' + featuredId + ' has non-standard title/art markup; keeping its available title treatment.');
  }
  const copyCategory = updated.match(/(<div class="featured-card-copy"[^>]*>\s*<div[^>]*>\s*<p[^>]*>[\s\S]*?<\/p>)/);
  if (copyCategory) {
    updated = updated.replace(copyCategory[0], copyCategory[0] + '<p class="featured-card-description">' + description[1] + '</p>');
  } else {
    updated = updated.replace(/(<div class="featured-card-copy"[^>]*>)/, '$1<p class="featured-card-description">' + description[1] + '</p>');
  }
  featuredCardsUpdated += 1;
  return updated;
});
assert.equal(featuredCardsUpdated, 18, 'Expected 18 featured descriptions to move below their thumbnails.');
homepage = homepage.replace(/<p class="section-note">Three larger previews per turn[\s\S]*?<\/p>/, '');

// Daily Spark belongs deeper inside Workbench, not in the discovery homepage.
const dailySparkMatch = homepage.match(/<section class="daily-spark"[^>]*>[\s\S]*?<\/section>/);
if (dailySparkMatch) {
  homepage = homepage.replace(dailySparkMatch[0], '');
  let workbench = await readFile(workbenchPath, 'utf8');
  assert.ok(workbench.includes('<footer class="workbench-footer"'), 'Workbench footer insertion point is missing.');
  assert.ok(!workbench.includes('data-daily-spark'), 'Daily Spark is already present in Workbench.');
  const relocatedSpark = dailySparkMatch[0].replace('class="daily-spark"', 'class="daily-spark workbench-daily-spark"');
  workbench = workbench.replace('<footer class="workbench-footer"', relocatedSpark + '<footer class="workbench-footer"');
  await writeFile(workbenchPath, workbench, 'utf8');
}

assert.ok(homepage.includes('id="intent-app-search"'), 'Intent search input was not generated.');
assert.ok(homepage.includes("intent-card intent-work-card"), "WORK intent shortcut was not generated.");
assert.ok(homepage.includes('NO DOWNLOADS · NO ACCOUNT · NO ADS'), 'No Ads assurance is missing.');
assert.ok(!homepage.includes('Three larger previews per turn.'), 'The redundant featured instruction is still present.');
await writeFile(homepagePath, homepage, 'utf8');

// Ship the CSP-safe same-origin assets alongside the generated static pages.
const assetDirectory = path.join(scriptDirectory, 'homepage-assets');
await copyFile(path.join(assetDirectory, 'homepage-refinement.css'), path.join(dist, 'homepage-refinement.css'));
await copyFile(path.join(assetDirectory, 'homepage-refinement.js'), path.join(dist, 'homepage-refinement.js'));
homepage = await readFile(homepagePath, 'utf8');
homepage = replaceOne(homepage, /<\/head>/, '<link rel="stylesheet" href="/curioid/homepage-refinement.css">\n</head>', 'homepage stylesheet link');
homepage = replaceOne(homepage, /<\/body>/, '<script type="module" src="/curioid/homepage-refinement.js"></script>\n</body>', 'homepage interaction module');
await writeFile(homepagePath, homepage, 'utf8');

const workbench = await readFile(workbenchPath, 'utf8');
assert.ok(workbench.includes('data-daily-spark'), 'Daily Spark was not relocated into Workbench.');
console.log('Refined homepage: clickable wordmark, featured cards, thumbnail search, looping carousel assets and Workbench Daily Spark.');
