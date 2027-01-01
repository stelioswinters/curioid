#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises';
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

const previousUpdatesTitle = '<h2 id="recently-improved-title">A few things have changed.</h2>';
assert.ok(homepage.includes(previousUpdatesTitle), 'The Recently Improved heading was not found.');
homepage = homepage.replace(previousUpdatesTitle, '<h2 id="recently-improved-title">Latest Updates</h2>');

// Replace the previous six-plus-one layout with exactly six final Intent categories.
const intentCardsMarkup = [
  '<button type="button" class="intent-card" data-intent-category="play" data-tone="play"><span class="intent-symbol" aria-hidden="true">▣</span><strong>PLAY</strong><small>Play games, puzzles, challenges and playful worlds.</small><span>GAMES <b class="intent-card-count">00</b></span></button>',
  '<button type="button" class="intent-card" data-intent-category="create" data-tone="make"><span class="intent-symbol" aria-hidden="true">✺</span><strong>CREATE</strong><small>Make art, music, images, videos and original things.</small><span>MAKE <b class="intent-card-count">00</b></span></button>',
  '<button type="button" class="intent-card" data-intent-category="listen" data-tone="listen"><span class="intent-symbol" aria-hidden="true">〰</span><strong>LISTEN</strong><small>Explore soundscapes, ambient worlds and audio experiences.</small><span>SOUND <b class="intent-card-count">00</b></span></button>',
  '<button type="button" class="intent-card" data-intent-category="read" data-tone="stories"><span class="intent-symbol" aria-hidden="true">◈</span><strong>READ</strong><small>Read interactive fiction, strange archives and mysteries.</small><span>STORIES <b class="intent-card-count">00</b></span></button>',
  '<button type="button" class="intent-card" data-intent-category="work" data-tone="work"><span class="intent-symbol" aria-hidden="true">▤</span><strong>WORK</strong><small>Plan projects, organise ideas and use practical tools.</small><span>WORKSPACES <b class="intent-card-count">00</b></span></button>',
  '<button type="button" class="intent-card" data-intent-category="experiment" data-tone="explore"><span class="intent-symbol" aria-hidden="true">◉</span><strong>EXPERIMENT</strong><small>Explore simulations, unusual systems and interactive ideas.</small><span>EXPERIMENTS <b class="intent-card-count">00</b></span></button>',
].join('\n');
homepage = replaceOne(
  homepage,
  /<div class="intent-grid"[^>]*>[\s\S]*?<\/div>/,
  '<div class="intent-grid" role="group" aria-label="Choose what you would like to do">' + intentCardsMarkup + '</div>',
  'six final Intent categories',
);

// Give the hero word Strange its deliberately uneven, hand-shifted letter treatment.
const heroMatch = homepage.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i);
assert.ok(heroMatch && /Strange/i.test(heroMatch[0]), 'The hero heading must contain the word Strange.');
const strangeLetters = Array.from('Strange').map((letter, index) =>
  '<span class="strange-letter strange-letter-' + (index + 1) + '" aria-hidden="true">' + letter + '</span>'
).join('');
const strangeWordMarkup = '<span class="hero-strange-word" role="img" aria-label="Strange">' + strangeLetters + '</span>';
const decoratedHero = heroMatch[0].replace(/(<[^>]+>|[^<]+)/g, part => {
  if (part.startsWith('<')) return part;
  return part.replace(/\bStrange\b/i, strangeWordMarkup);
});
assert.ok(decoratedHero.includes('class="hero-strange-word"'), 'The visible Strange text node was not decorated.');
homepage = homepage.replace(heroMatch[0], decoratedHero);

// Keep the clickable CURIOID home link, Random, the separate ALL shortcut and Settings.
homepage = replaceOne(
  homepage,
  /<div class="topbar-identity">([\s\S]*?)<\/div>/,
  '<a class="topbar-identity" href="/curioid/" aria-label="CURIOID home">$1</a>',
  'top-bar identity',
);
homepage = homepage.replace(/<nav class="top-nav"[^>]*>[\s\S]*?<\/nav>/, '');

const allShortcutMarkup = '<button type="button" class="random-experience-button all-experiences-button" id="all-experiences" aria-label="Show all experiences" title="Show all experiences">ALL</button>';
if (!homepage.includes('id="all-experiences"')) {
  const randomButton = homepage.match(/<button\b(?=[^>]*\bid="random-experience")[^>]*>[\s\S]*?<\/button>/i);
  assert.ok(randomButton, 'The Random control is required before adding the ALL shortcut.');
  homepage = homepage.replace(randomButton[0], randomButton[0] + '\n        ' + allShortcutMarkup);
}
assert.equal((homepage.match(/id="all-experiences"/g) || []).length, 1, 'The top bar must contain exactly one ALL shortcut.');
assert.ok(homepage.indexOf('id="random-experience"') < homepage.indexOf('id="all-experiences"'), 'The ALL shortcut must appear immediately after RANDOM in the top bar.');

// Restore the personal-site shortcut using the destination and label recovered
// from the pre-migration website source, not a guessed replacement.
const legacyLinkPath = path.resolve(scriptDirectory, '../../website/.curioid-legacy-sidebar-link.json');
const legacyLink = JSON.parse(await readFile(legacyLinkPath, 'utf8'));
const legacyHref = new URL(String(legacyLink.href || ''));
assert.equal(legacyHref.protocol, 'https:', 'Legacy personal-site link must use HTTPS.');
const legacyPathLower = legacyHref.pathname.toLowerCase();
assert.ok(
  legacyPathLower !== '/curioid' && !legacyPathLower.startsWith('/curioid/'),
  'Legacy personal-site link must not point back to the CURIOID application path.',
);
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[character]);
const legacyLabel = String(legacyLink.label || '').trim();
assert.ok(legacyLabel.length >= 3 && legacyLabel.length <= 64,
  'Recovered legacy sidebar-link label is missing or unreasonable.');
const sidebarPersonalLink = '<a class="sidebar-personal-link" href="' + escapeHtml(legacyHref.href) +
  '" target="_blank" rel="noopener noreferrer" aria-label="' + escapeHtml(legacyLabel + ', visit my personal website') +
  '">' + escapeHtml(legacyLabel) + ' <span aria-hidden="true">↗</span></a>';
const sidebarFooterPattern = /(<div class="sidebar-footer"[^>]*>[\s\S]*?<small>Made to explore, play and create\.<\/small>)[\s\S]*?<\/div>/;
homepage = homepage.replace(/<a\b(?=[^>]*class=["'][^"']*\bsidebar-personal-link\b)[^>]*>[\s\S]*?<\/a>/gi, '');
assert.match(homepage, sidebarFooterPattern, 'The sidebar footer personal-link insertion point is missing.');
homepage = homepage.replace(sidebarFooterPattern, (_, footerStart) =>
  footerStart + '\n        ' + sidebarPersonalLink + '\n      </div>'
);
const sidebarLinkMatches = [...homepage.matchAll(/<a\b[^>]*class="sidebar-personal-link"[^>]*>[\s\S]*?<\/a>/g)];
assert.equal(sidebarLinkMatches.length, 1, 'The sidebar must contain exactly one personal-site link.');
assert.ok(sidebarLinkMatches[0][0].includes('href="' + legacyHref.href.replace(/&/g, '&amp;') + '"'),
  'The sidebar personal-site link must match the recovered legacy destination.');
const sidebarFooterStart = homepage.indexOf('<div class="sidebar-footer"');
const sidebarFooterEnd = homepage.indexOf('</div>', sidebarFooterStart);
const sidebarLinkPosition = sidebarLinkMatches[0].index;
assert.ok(sidebarFooterStart >= 0 && sidebarLinkPosition > sidebarFooterStart && sidebarLinkPosition < sidebarFooterEnd,
  'The personal-site shortcut must be inside the sidebar footer, at the end of the navigation.');
assert.ok(homepage.indexOf('<small>Made to explore, play and create.</small>', sidebarFooterStart) < sidebarLinkPosition,
  'The personal-site shortcut must sit below the original sidebar footer caption.');
console.log('Restored legacy sidebar link from ' + legacyLink.source + ': ' + legacyLabel + ' -> ' + legacyHref.href);

homepage = homepage.replace(/<span class="topbar-slash">[\s\S]*?<\/span><span>58 EXPERIENCES<\/span>/, '');
homepage = homepage.replace('NO DOWNLOADS · NO ACCOUNT · JUST EXPLORE', 'NO DOWNLOADS · NO ACCOUNT · NO ADS');

const oldIntentGuide = 'PLAY, MAKE, LISTEN or EXPLORE narrows the collection to a useful starting point.';
const newIntentGuide = 'PLAY, CREATE, LISTEN, READ, WORK or EXPERIMENT opens the matching collection.';
if (homepage.includes(oldIntentGuide)) {
  homepage = homepage.replace(oldIntentGuide, newIntentGuide);
} else {
  assert.ok(homepage.includes(newIntentGuide), 'The first-visit guide must use the six current intent labels.');
}
assert.ok(!homepage.includes(oldIntentGuide), 'The first-visit guide contains obsolete category labels.');


// Derive the primary-experience count from the same source catalogue that
// generated the app routes. Keep the 15 studio modes as a separate count.
const catalogueDirectory = path.resolve(scriptDirectory, '../../website/v2/src/data/experiences');
const catalogueFiles = (await readdir(catalogueDirectory)).filter((name) => name.endsWith('.json')).sort();
const primaryIds = [];
for (const filename of catalogueFiles) {
  const records = JSON.parse(await readFile(path.join(catalogueDirectory, filename), 'utf8'));
  assert.ok(Array.isArray(records), 'Experience catalogue must be an array: ' + filename);
  primaryIds.push(...records.map((record) => record.id));
}
const primaryExperienceTotal = new Set(primaryIds).size;
assert.ok(primaryExperienceTotal > 0 && primaryExperienceTotal === primaryIds.length,
  'The primary experience catalogue must contain unique, non-empty IDs.');
const canonicalCollectionTotal = '<span>' + primaryExperienceTotal + ' PRIMARY EXPERIENCES / 15 STUDIO MODES</span>';
const incorrectCollectionTotal = '<span>57 STANDALONE APPS / 1 HOSTED WORKSPACE / 15 STUDIO MODES</span>';
homepage = homepage.replace(incorrectCollectionTotal, canonicalCollectionTotal);
assert.ok(homepage.includes(canonicalCollectionTotal),
  'The catalogue total must match ' + primaryExperienceTotal + ' primary experiences and 15 studio modes.');

const canonicalWorkspaceCount = '<span>14 EXPERIENCES</span>';
const incorrectWorkspaceCount = '<span>15 TOTAL · 10 CORE + 3 EXPERT + 2 HOSTED</span>';
homepage = homepage.replace(incorrectWorkspaceCount, canonicalWorkspaceCount);
assert.ok(homepage.includes(canonicalWorkspaceCount), 'Creative Workspaces must report its 14 unique experiences.');

// The top collection shortcut and expanded collection must agree.
const oldWorkspaceShortcut = homepage.match(/(Creative Workspaces[\s\S]{0,180}?<(?:span|strong|b|small)\b[^>]*>)15(<\/(?:span|strong|b|small)>)/i);
if (oldWorkspaceShortcut) {
  homepage = homepage.replace(oldWorkspaceShortcut[0], oldWorkspaceShortcut[1] + '14' + oldWorkspaceShortcut[2]);
}
assert.ok(/Creative Workspaces[\s\S]{0,180}?<(?:span|strong|b|small)\b[^>]*>14<\/(?:span|strong|b|small)>/i.test(homepage),
  'Creative Workspaces shortcut must agree with the 14-entry expanded collection.');
const oldWorkspaceDescription = 'Deeper tools for making, organising and moving projects forward. Creative studios shape assets, Production Workflows handle longer media tasks, Personal Workspaces hold project context, and developer tools solve technical jobs. Open Workbench for a guided home for these specialist experiences.';
const newWorkspaceDescription = 'Deeper tools for making, organising and moving projects forward. Creative studios shape assets, Production Workflows handle longer media tasks, and Personal Workspaces hold project context. Specialist Developer & Utilities are grouped in Workbench and appear in Expert mode. Hosted tools stay with their environment instead of appearing as duplicate standalone cards.';
if (homepage.includes(oldWorkspaceDescription)) {
  homepage = homepage.replace(oldWorkspaceDescription, newWorkspaceDescription);
} else {
  assert.ok(homepage.includes(newWorkspaceDescription), 'Creative Workspaces must explain its hosted entries and specialist-tool placement.');
}


// Move card descriptions out of screenshot overlays and below the app title.
// Internal app destinations stay in the current window; external links keep their explicit target behavior.
// During the legacy-source build phase links can still begin /curioid/apps/; the later
// canonical-root pass rewrites these to /apps/. Handle both forms before asserting.
let internalAppLinksSameTab = 0;
homepage = homepage.replace(/<a\b[^>]*>/gi, (openingTag) => {
  if (!/\bhref=["'](?:\/curioid)?\/apps\//i.test(openingTag)) return openingTag;
  const sameTabTag = openingTag.replace(/\s+target=(["'])_blank\1/i, '');
  if (sameTabTag !== openingTag) internalAppLinksSameTab += 1;
  return sameTabTag;
});
const finalAppLinkTags = homepage.match(/<a\b(?=[^>]*\bhref=["'](?:\/curioid)?\/apps\/)[^>]*>/gi) || [];
assert.ok(finalAppLinkTags.length >= 59, 'The homepage must retain its internal app links.');
assert.ok(finalAppLinkTags.every(tag => !/\btarget\s*=\s*["']_blank["']/i.test(tag)),
  'A same-origin app link still opens in a new browser tab.');
assert.ok(internalAppLinksSameTab >= 18, 'The same-tab navigation transform did not repair the expected app links.');
const finalFeaturedCardTags = homepage.match(/<a\b[^>]*class=["'][^"']*\bfeatured-card\b[^"']*["'][^>]*>/gi) || [];
assert.equal(finalFeaturedCardTags.length, 18, 'The homepage must retain all 18 featured app cards.');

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
let catalogueHeadingsUpgraded = 0;
homepage = homepage.replace(/(<div class="catalogue-card-copy"[^>]*>[\s\S]*?)<h5>([\s\S]*?)<\/h5>/g, (match, before, heading) => {
  catalogueHeadingsUpgraded++;
  return before + '<h4>' + heading + '</h4>';
});
assert.ok(catalogueHeadingsUpgraded >= 50, 'Expected the catalogue card headings to be promoted to h4; updated ' + catalogueHeadingsUpgraded + '.');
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
assert.equal((homepage.match(/data-intent-category="/g) || []).length, 6, 'The homepage must expose exactly six action categories.');
assert.ok(homepage.includes('class="hero-strange-word"') && (homepage.match(/class="strange-letter strange-letter-/g) || []).length === 7, 'The hero STRANGE word must use the uneven-letter treatment.');
assert.ok(homepage.includes('data-intent-category="work"'), "WORK category was not generated.");
const finalIntentOrder = [...homepage.matchAll(/data-intent-category="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(finalIntentOrder, ['play', 'create', 'listen', 'read', 'work', 'experiment'],
  'The six discovery categories must remain in their canonical order.');
assert.ok(homepage.includes('PLAY, CREATE, LISTEN, READ, WORK or EXPERIMENT opens the matching collection.'),
  'The first-visit guide must describe the six canonical discovery categories.');
assert.ok(homepage.includes('NO DOWNLOADS · NO ACCOUNT · NO ADS'), 'No Ads assurance is missing.');
assert.ok(homepage.includes('id="all-experiences"'), 'The top-bar ALL experiences shortcut is missing.');
assert.ok(homepage.includes(canonicalCollectionTotal),
  'The primary catalogue total must match the source catalogue count of ' + primaryExperienceTotal + ' experiences.');
assert.ok(homepage.includes('14 EXPERIENCES'), 'Creative Workspaces must retain the 14-entry total.');
assert.ok(/Creative Workspaces[\s\S]{0,180}?<(?:span|strong|b|small)\b[^>]*>14<\/(?:span|strong|b|small)>/i.test(homepage),
  'Creative Workspaces shortcut and expanded counts must agree.');
assert.ok(!homepage.includes('Three larger previews per turn.'), 'The redundant featured instruction is still present.');

// Merge the repeated five-story trail into its richer Expert-only spotlight.
// Keep the factual fiction/local-storage note from the shorter duplicate.
const duplicateStoryTrails = homepage.match(/<section\b(?=[^>]*class="[^"]*\bbasic-story-trail\b[^"]*")[^>]*>[\s\S]*?<\/section>/gi) || [];
if (duplicateStoryTrails.length === 1) {
  homepage = homepage.replace(duplicateStoryTrails[0], '');
} else if (duplicateStoryTrails.length > 1 || homepage.includes('basic-story-trail')) {
  throw new Error('Expected exactly one duplicate basic story trail to consolidate; found ' + duplicateStoryTrails.length + '.');
}
const storiesSpotlight = homepage.match(/<section\b(?=[^>]*class="[^"]*\bstories-spotlight\b[^"]*")[^>]*>[\s\S]*?<\/section>/i);
assert.ok(storiesSpotlight, 'The richer Expert-only story spotlight must remain available.');
if (!homepage.includes('stories-spotlight-note')) {
  const mergedSpotlight = storiesSpotlight[0].replace(
    /<\/section>\s*$/,
    '<p class="stories-spotlight-note">These are fictional experiences, not real records or news. Your saved notes and items stay in this browser.</p></section>'
  );
  assert.notEqual(mergedSpotlight, storiesSpotlight[0], 'Could not append the fiction and local-storage note to the retained story spotlight.');
  homepage = homepage.replace(storiesSpotlight[0], mergedSpotlight);
}

// Materials Workshop links directly to the Strata Loom mode, while Image
// Workshop owns the single general Image Lab link. Avoid presenting that same
// parent app twice in the connected-workshop collection.
const materialsHeadingIndex = homepage.indexOf('<h3>Materials Workshop</h3>');
if (materialsHeadingIndex >= 0) {
  const materialsEnd = homepage.indexOf('</details>', materialsHeadingIndex);
  if (materialsEnd < 0) throw new Error('Materials Workshop closing details element is missing.');
  const materialsCard = homepage.slice(materialsHeadingIndex, materialsEnd);
  const duplicateImageLabLink = materialsCard.match(/<a\b(?=[^>]*href="\/curioid\/apps\/texture-press\/")[^>]*>[\s\S]*?<\/a>/i);
  if (duplicateImageLabLink) {
    const cardStart = homepage.lastIndexOf('<details', materialsHeadingIndex);
    if (cardStart < 0) throw new Error('Materials Workshop details opening tag is missing.');
    const absoluteStart = materialsHeadingIndex + duplicateImageLabLink.index;
    homepage = homepage.slice(0, absoluteStart) + homepage.slice(absoluteStart + duplicateImageLabLink[0].length);
  }
  const updatedMaterialsEnd = homepage.indexOf('</details>', homepage.indexOf('<h3>Materials Workshop</h3>'));
  const updatedMaterials = homepage.slice(homepage.indexOf('<h3>Materials Workshop</h3>'), updatedMaterialsEnd);
  assert.ok(!updatedMaterials.includes('Image Lab'), 'Materials Workshop must not duplicate the general Image Lab link.');
  assert.ok(updatedMaterials.includes('strata-loom'), 'Materials Workshop must retain its focused Strata Loom mode.');
}
assert.ok(!homepage.includes('basic-story-trail'), 'The duplicate story trail was not removed.');
assert.ok(homepage.includes('stories-spotlight-note'), 'The story disclaimer and local-storage note must be retained.');
const developerUtilitiesSections = [...homepage.matchAll(
  /<section\b(?=[^>]*aria-labelledby="subgroup-developer-utilities")[^>]*>/gi
)];
assert.equal(developerUtilitiesSections.length, 1, 'Developer & Utilities must exist exactly once.');
let developerUtilitiesTag = developerUtilitiesSections[0][0];
if (!/\bdata-advanced-section\b/.test(developerUtilitiesTag)) {
  developerUtilitiesTag = developerUtilitiesTag.replace(/>$/, ' data-advanced-section hidden>');
} else if (!/\bhidden\b/.test(developerUtilitiesTag)) {
  developerUtilitiesTag = developerUtilitiesTag.replace(/>$/, ' hidden>');
}
homepage = homepage.replace(developerUtilitiesSections[0][0], developerUtilitiesTag);
assert.ok(/<section\b(?=[^>]*aria-labelledby="subgroup-developer-utilities")[^>]*data-advanced-section[^>]*hidden/i.test(homepage),
  'Developer & Utilities must stay hidden in Basic mode and reveal in Expert mode.');

await writeFile(homepagePath, homepage, 'utf8');

// Ship same-origin assets with content-hash URLs. Query versions bypass stale browser
// and service-worker caches when an installed site already has the previous script.
const assetDirectory = path.join(scriptDirectory, 'homepage-assets');
const cssSourcePath = path.join(assetDirectory, 'homepage-refinement.css');
const jsSourcePath = path.join(assetDirectory, 'homepage-refinement.js');
const cssOutputPath = path.join(dist, 'homepage-refinement.css');
const jsOutputPath = path.join(dist, 'homepage-refinement.js');
await copyFile(cssSourcePath, cssOutputPath);
await copyFile(jsSourcePath, jsOutputPath);
const cssVersion = createHash('sha256').update(await readFile(cssSourcePath)).digest('hex').slice(0, 16);
const jsVersion = createHash('sha256').update(await readFile(jsSourcePath)).digest('hex').slice(0, 16);
homepage = await readFile(homepagePath, 'utf8');
homepage = replaceOne(
  homepage,
  /<\/head>/,
  '<link rel="stylesheet" href="/curioid/homepage-refinement.css?v=' + cssVersion + '">' + String.fromCharCode(10) + '</head>',
  'versioned homepage stylesheet link',
);
homepage = replaceOne(
  homepage,
  /<\/body>/,
  '<script type="module" src="/curioid/homepage-refinement.js?v=' + jsVersion + '"></script>' + String.fromCharCode(10) + '</body>',
  'versioned homepage interaction module',
);
assert.ok(homepage.includes('Latest Updates'), 'The Latest Updates heading is missing.');
assert.match(homepage, /homepage-refinement\.js\?v=[a-f0-9]{16}/, 'Homepage interaction script must have a content-hash URL.');
await writeFile(homepagePath, homepage, 'utf8');

// Cloudflare Browser Insights/RUM is disabled at the zone. Its old CSP
// allowlist was also copied into per-app HTML meta policies, not just _headers.
// Remove only the known RUM inline-script hash and its two dedicated origins;
// retain every app hash, nonce, self-origin and unrelated security directive.
const retiredAnalyticsScriptHash = "'sha256-J6y3x5sLGOlW8cPRlboXoy1W18PRqJJThnvymemVq+Y='";
const retiredAnalyticsOrigins = [
  'https://static.cloudflareinsights.com',
  'https://cloudflareinsights.com',
];
async function findHtmlFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await findHtmlFiles(absolutePath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) files.push(absolutePath);
  }
  return files;
}
const generatedHtmlFiles = await findHtmlFiles(dist);
let removedAnalyticsMetaHashes = 0;
let removedAnalyticsMetaOrigins = 0;
let removedAnalyticsInlineScripts = 0;
for (const htmlPath of generatedHtmlFiles) {
  let html = await readFile(htmlPath, 'utf8');
  const before = html;
  const hashOccurrences = html.split(retiredAnalyticsScriptHash).length - 1;
  removedAnalyticsMetaHashes += hashOccurrences;
  html = html.replaceAll(retiredAnalyticsScriptHash, '');
  for (const origin of retiredAnalyticsOrigins) {
    const occurrences = html.split(origin).length - 1;
    removedAnalyticsMetaOrigins += occurrences;
    html = html.replaceAll(origin, '');
  }
  // Defense in depth: if the exact retired RUM inline script is present in
  // a static page, remove only that byte-identical block (never generic scripts).
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (whole, attributes, body) => {
    if (/\bsrc\s*=/i.test(attributes)) return whole;
    const hash = createHash('sha256').update(body, 'utf8').digest('base64');
    if (hash !== retiredAnalyticsScriptHash.slice(8, -1)) return whole;
    removedAnalyticsInlineScripts += 1;
    return '';
  });
  assert.ok(!html.includes(retiredAnalyticsScriptHash), htmlPath + ': retired RUM hash remains in generated HTML.');
  for (const origin of retiredAnalyticsOrigins) {
    assert.ok(!html.includes(origin), htmlPath + ': retired RUM origin remains in generated HTML: ' + origin);
  }
  if (html !== before) await writeFile(htmlPath, html, 'utf8');
}

const headersPath = path.join(dist, '_headers');
let responseHeaders = await readFile(headersPath, 'utf8');
responseHeaders = responseHeaders.replaceAll(retiredAnalyticsScriptHash, '');
for (const origin of retiredAnalyticsOrigins) responseHeaders = responseHeaders.replaceAll(origin, '');
assert.ok(!responseHeaders.includes(retiredAnalyticsScriptHash), 'Retired RUM hash remains in generated response headers.');
for (const origin of retiredAnalyticsOrigins) {
  assert.ok(!responseHeaders.includes(origin), 'Retired analytics origin remains in generated response headers: ' + origin);
}
const responseCspLines = responseHeaders.split(String.fromCharCode(10)).filter(line =>
  line.trimStart().startsWith('Content-Security-Policy:')
);
assert.ok(responseCspLines.length > 0, 'Generated response security headers must include CSP policies.');
assert.ok(!responseCspLines.some(line => line.includes("'unsafe-inline'")),
  'Generated response CSP must not introduce unsafe-inline.');
await writeFile(headersPath, responseHeaders, 'utf8');
console.log('Removed stale Cloudflare RUM policy from ' + generatedHtmlFiles.length +
  ' HTML pages: ' + removedAnalyticsMetaHashes + ' CSP hashes, ' +
  removedAnalyticsMetaOrigins + ' CSP origins, ' +
  removedAnalyticsInlineScripts + ' exact inline script blocks. Strict CSP preserved.');

const workbench = await readFile(workbenchPath, 'utf8');
assert.ok(workbench.includes('data-daily-spark'), 'Daily Spark was not relocated into Workbench.');

console.log('Refined homepage: clickable wordmark, featured cards, thumbnail search, looping carousel assets and Workbench Daily Spark.');

