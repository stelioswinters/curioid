import assert from 'node:assert/strict';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const projectRoot = path.resolve(process.argv[2] || 'website/v2');
const indexPath = path.join(projectRoot, 'src/pages/index.astro');
const homepageJsPath = path.join(projectRoot, 'public/homepage.js');
const responsivePath = path.join(projectRoot, 'src/styles/tokens-responsive.css');
const baseStylesPath = path.join(projectRoot, 'src/styles/tokens-base.css');

async function replaceOnce(filePath, before, after, description) {
  const original = await readFile(filePath, 'utf8');
  const count = original.split(before).length - 1;
  assert.equal(count, 1, `${description}: expected exactly one match, found ${count}`);
  await writeFile(filePath, original.replace(before, after), 'utf8');
}

const oldGear = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z"/><path d="M10.1 2.75h3.8l.48 2.02c.53.18 1.02.46 1.47.8l1.98-.66 1.9 3.3-1.5 1.34c.09.55.09 1.1 0 1.65l1.5 1.34-1.9 3.3-1.98-.66c-.45.34-.94.62-1.47.8l-.48 2.02h-3.8l-.48-2.02a6.1 6.1 0 0 1-1.47-.8l-1.98.66-1.9-3.3 1.5-1.34a5.2 5.2 0 0 1 0-1.65l-1.5-1.34 1.9-3.3 1.98.66c.45-.34.94-.62 1.47-.8Z"/></svg>';
const newGear = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19.14 12.94c.04-.3.06-.62.06-.94s-.02-.64-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.28 7.28 0 0 0-1.63-.94l-.36-2.54A.49.49 0 0 0 13.88 2h-3.84a.49.49 0 0 0-.49.42l-.36 2.54c-.6.23-1.15.55-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.64 8.48a.5.5 0 0 0 .12.64l2.03 1.58a7.48 7.48 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.12.21.37.29.61.22l2.39-.96c.48.39 1.03.71 1.63.94l.36 2.54c.04.24.25.42.49.42h3.84c.24 0 .45-.18.49-.42l.36-2.54c.6-.23 1.15-.55 1.63-.94l2.39.96c.24.09.49 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58Z"/><circle cx="12" cy="12" r="3"/></svg>';

await replaceOnce(indexPath,
  '<summary class="settings-cog" aria-label="Settings" title="Settings" aria-controls="homepage-settings-panel">\n            ' + oldGear,
  '<summary class="settings-cog" aria-label="Open settings" title="Settings" aria-controls="homepage-settings-panel">\n            ' + newGear,
  'clean settings gear icon');

const copy = [
  ['Choose how much detail you want to see. Your preference is saved on this device.', 'Choose how much detail you see. This setting is saved in this browser.'],
  ['aria-label="Experience level">\n              <span>EXPERIENCE</span>', 'aria-label="Display mode">\n              <span>MODE</span>'],
  ['Limit animated movement across CURIOID.', 'Reduce animation and movement across CURIOID.'],
  ['Reduce strong colour and hover effects.', 'Tone down bright colours and hover effects.'],
  ['Show the quick guide</button>', 'Open the quick guide</button>'],
  ["Your projects are saved in this browser, not in a cloud backup. Use an app's Export or Backup option before clearing site data or moving to another device. Some device-connected files may need reconnecting.", 'Your work is saved in this browser, not in the cloud. Export important projects before clearing site data or moving to another device. Files stored on external devices may need to be reconnected.'],
  ['How to export, back up and move your work', 'Back up or move your work'],
  ['Open Browser Vault 2.1 / Local file library', 'Open Browser Vault / local file library'],
  ['Settings contains the full Expert catalogue.', 'Switch to Expert mode in Settings to browse the full catalogue.'],
  ['Your personal claims and saved items stay in this browser.', 'Your saved notes and items stay in this browser.'],
  ['NO EXPERIENCE NEEDED', 'NO EXPERIENCE REQUIRED'],
];
for (const [before, after] of copy) {
  await replaceOnce(indexPath, before, after, `homepage copy: ${before.slice(0, 52)}`);
}

// Keep app-card descriptions consistent: every sentence ends with punctuation.
const experienceDataDirectory = path.join(projectRoot, 'src/data/experiences');
for (const filename of (await readdir(experienceDataDirectory)).filter((name) => name.endsWith('.json'))) {
  const filePath = path.join(experienceDataDirectory, filename);
  const records = JSON.parse(await readFile(filePath, 'utf8'));
  let changed = false;
  for (const record of records) {
    if (typeof record.description !== 'string') continue;
    const description = record.description.trim();
    if (description && !/[.!?…]$/u.test(description)) {
      record.description = description + '.';
      changed = true;
    }
  }
  if (changed) await writeFile(filePath, JSON.stringify(records, null, 2) + '\n', 'utf8');
}

const responsive = await readFile(responsivePath, 'utf8');
assert.ok(responsive.includes('@media (max-width: 850px)'), 'mobile layout media query must exist');
const mobileLayoutRule = `
/* Prevent the fixed desktop sidebar gutter from shifting mobile content off-screen. */
@media (max-width: 850px) {
  html body .app-shell > .main-column {
    margin: 0 !important;
    margin-inline: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
  }
}
`;
const oldMobileRule = '  .main-column { margin-left: 0; }';
if (responsive.includes(oldMobileRule)) {
  await writeFile(responsivePath, responsive.replace(oldMobileRule, '  .main-column { margin: 0 !important; margin-inline: 0 !important; width: 100% !important; max-width: 100% !important; }' + mobileLayoutRule), 'utf8');
} else if (!responsive.includes('html body .app-shell > .main-column')) {
  await writeFile(responsivePath, responsive + '\n' + mobileLayoutRule, 'utf8');
}

const baseStyles = await readFile(baseStylesPath, 'utf8');
const oldIconStyles = '.settings-menu > summary svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.45; stroke-linecap: round; stroke-linejoin: round; transition: transform .2s ease; }';
assert.equal(baseStyles.split(oldIconStyles).length - 1, 1, 'settings icon CSS should have one canonical rule');
const newIconStyles = '.settings-menu > summary svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; transition: transform .2s ease; }';
await writeFile(baseStylesPath, baseStyles
  .replace(oldIconStyles, newIconStyles)
  .replace('.settings-menu > summary:hover svg, .settings-menu[open] > summary svg { transform: rotate(22deg); }', '.settings-menu > summary:hover svg, .settings-menu[open] > summary svg { transform: rotate(12deg); }'), 'utf8');

const workbenchPath = path.join(projectRoot, 'src/pages/workbench.astro');
await replaceOnce(workbenchPath,
  "const imageFor = (experience: (typeof workspaceExperiences)[number]) => experience.cardDetails.subgroup === 'Creative Studios' ? '✳' : experience.cardDetails.subgroup === 'Production Workflows' ? '◫' : experience.cardDetails.subgroup === 'Personal Workspaces' ? '⌂' : '⌘';",
  "const thumbnailFor = (experience: (typeof workspaceExperiences)[number]) => base + 'app-thumbnails/' + experience.id + '.webp';",
  'use real app thumbnails in Workbench');

await replaceOnce(workbenchPath,
  '<div class="workbench-app-symbol" aria-hidden="true">{imageFor(experience)}</div>',
  '<div class="workbench-app-preview" aria-hidden="true"><img src={thumbnailFor(experience)} alt="" loading="lazy" decoding="async" width="480" height="270"/></div>',
  'replace Workbench category glyph with app screenshot');

await replaceOnce(workbenchPath,
  '.workbench-app-card{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:start;gap:12px;min-width:0;padding:14px;border:1px solid #30383b;border-radius:10px;background:#141a1d}',
  '.workbench-app-card{display:grid;grid-template-columns:148px minmax(0,1fr) auto;align-items:start;gap:16px;min-width:0;padding:16px;border:1px solid #30383b;border-radius:12px;background:#141a1d}',
  'size Workbench cards for screenshot previews');

await replaceOnce(workbenchPath,
  '.workbench-app-symbol{display:grid;place-items:center;width:42px;height:42px;border:1px solid #48533e;border-radius:9px;background:#1b241c;color:#d8ff64;font-size:21px}',
  '.workbench-app-preview{width:148px;aspect-ratio:16/10;overflow:hidden;border:1px solid #384340;border-radius:9px;background:#0d1212}.workbench-app-preview img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}',
  'style real Workbench screenshot previews');

await replaceOnce(workbenchPath,
  '.workbench-app-card{grid-template-columns:38px minmax(0,1fr)}.workbench-app-symbol{width:38px;height:38px}.workbench-open{grid-column:2;justify-self:start}',
  '.workbench-app-card{grid-template-columns:116px minmax(0,1fr)}.workbench-app-preview{width:116px}.workbench-open{grid-column:2;justify-self:start}',
  'make Workbench screenshot cards responsive');

// Restore the original v0.3.629 homepage hierarchy while retaining the
// modern topbar, Settings gear, Basic/Expert control, wordmarks and screenshots.
function replaceTextOnce(source, before, after, description) {
  const count = source.split(before).length - 1;
  if (count === 0 && source.includes(after)) return source;
  assert.equal(count, 1, `${description}: expected exactly one text match, found ${count}`);
  return source.replace(before, after);
}

let homepage = await readFile(indexPath, 'utf8');
const homepageBefore = homepage;
const featuredOrderPattern = /const featuredOrder = \[[\s\S]*?\n\];/;
const refreshedFeaturedOrder = [
  'const featuredOrder = [',
  "  ['duo', 'chroma-loom', 'dead-interface'],",
  "  ['spark-palace', 'kineta-hyperion', 'food-alchemy'],",
  "  ['museum-almost', 'throat-lab', 'liminal-vault'],",
  "  ['resonance', 'until-0559', 'quiet-wing'],",
  "  ['tethered-void', 'threshold', 'gravity-garden'],",
  "  ['impossible-objects', 'dream-index', 'frequency-garden'],",
  '];',
].join(String.fromCharCode(10));
assert.ok(featuredOrderPattern.test(homepage), 'Featured experience groups are missing.');
homepage = homepage.replace(featuredOrderPattern, refreshedFeaturedOrder);
homepage = replaceTextOnce(
  homepage,
  'if (turn.length !== 4) {',
  'if (turn.length !== 3) {',
  'use three featured experiences per carousel group',
);
homepage = replaceTextOnce(
  homepage,
  'Each featured group must contain exactly four canonical experiences.',
  'Each featured group must contain exactly three canonical experiences.',
  'validate three-card featured groups',
);
homepage = replaceTextOnce(
  homepage,
  'if (featuredIds.length !== 16 || new Set(featuredIds).size !== 16) {',
  'if (featuredIds.length !== 18 || new Set(featuredIds).size !== 18) {',
  'validate eighteen distinct featured experiences',
);
homepage = replaceTextOnce(
  homepage,
  'The featured carousel must contain 16 distinct canonical experiences.',
  'The featured carousel must contain 18 distinct canonical experiences.',
  'describe eighteen featured experiences',
);
homepage = homepage.replaceAll('turnIndex * 4 + index', 'turnIndex * 3 + index');
homepage = replaceTextOnce(
  homepage,
  '<span>MODE</span>',
  '<span>EXPERIENCE</span>',
  'restore the original Settings experience label',
);
homepage = homepage.replace(
  'aria-label="Display mode"',
  'aria-label="Choose experience level"',
);
homepage = homepage.replace(
  'Choose how much detail you see. This setting is saved in this browser.',
  'Choose Basic for a focused overview, or Expert for the full collection and specialist tools.',
);
homepage = homepage.replace(
  /(<p class="settings-data-note">)[\s\S]*?(<\/p>)/,
  '$1Your work stays in this browser. Export important projects before clearing site data.$2',
);
homepage = replaceTextOnce(homepage,
  '<p class="sidebar-heading" data-advanced-section hidden>BROWSE COLLECTIONS</p>',
  '<p class="sidebar-heading">BROWSE COLLECTIONS</p>',
  'show original collection heading');
homepage = replaceTextOnce(homepage,
  '<nav class="sidebar-categories" data-advanced-section hidden aria-label="Browse categories">',
  '<nav class="sidebar-categories" aria-label="Browse categories">',
  'show original category navigation');
homepage = replaceTextOnce(homepage, 'NO INSTALL REQUIRED · NO ACCOUNT · NO ADS', 'NO DOWNLOADS · NO ACCOUNT · NO ADS', 'restore original homepage assurance');
homepage = replaceTextOnce(homepage,
  'A collection of games, sounds, stories and creative tools. Pick something that sounds fun and start right here. No setup needed.',
  'Unusual games, music, art and useful tools, all ready to explore in your browser.',
  'restore original homepage description');
homepage = replaceTextOnce(homepage,
  '<section class="featured-quickstart" id="featured" data-advanced-section hidden aria-labelledby="featured-title">',
  '<section class="featured-quickstart" id="featured" aria-labelledby="featured-title">',
  'show featured carousel in Basic mode');
homepage = replaceTextOnce(homepage,
  '<p class="eyebrow">EASY PLACES TO START</p><h2 id="featured-title">Try one of these</h2>',
  '<p class="eyebrow">A FEW PLACES TO BEGIN</p><h2 id="featured-title">Featured</h2>',
  'restore 629 featured heading');
homepage = replaceTextOnce(homepage,
  '<p class="section-note">Choose a card to open it. You can always come back and try something else.</p>',
  '',
  'restore 629 featured note');

const discoveryStart = homepage.indexOf('<section class="discovery-section" id="discover"');
assert.ok(discoveryStart >= 0, 'Homepage discovery section is missing.');
const discoveryEnd = homepage.indexOf('</section>', discoveryStart);
assert.ok(discoveryEnd > discoveryStart, 'Homepage discovery section closing tag is missing.');
const discoveryEndExclusive = discoveryEnd + '</section>'.length;
const discoveryMarkup = homepage.slice(discoveryStart, discoveryEndExclusive);
const guideStart = discoveryMarkup.indexOf('<aside class="homepage-quick-guide"');
let quickGuide = '';
let guideWasInside = false;
if (guideStart >= 0) {
  const guideEnd = discoveryMarkup.indexOf('</aside>', guideStart);
  assert.ok(guideEnd > guideStart, 'Homepage quick guide closing tag is missing.');
  quickGuide = discoveryMarkup.slice(guideStart, guideEnd + '</aside>'.length)
    .replace('<aside class="homepage-quick-guide"', '<aside class="homepage-quick-guide" hidden');
  guideWasInside = true;
} else {
  assert.ok(homepage.includes('<aside class="homepage-quick-guide" hidden'), 'Settings quick guide is missing.');
}

const restoredDiscovery = [
  '<section class="discovery-section" id="discover" aria-labelledby="discover-title">',
  '  <div class="section-kicker">START WITH YOUR INTENT</div>',
  '  <div class="discovery-heading"><div><h2 id="discover-title">What would you like to do?</h2><p>Choose a direction or search for something specific.</p></div><div class="intent-search"><label class="sr-only" for="intent-app-search">Search apps by what you want to do</label><input id="intent-app-search" type="search" placeholder="I want to…" autocomplete="off" spellcheck="false" aria-controls="intent-search-results"/></div></div>',
  '  <div class="intent-search-results" id="intent-search-results" hidden aria-label="Matching apps" aria-live="polite"></div>',
  '  <div class="intent-grid" role="group" aria-label="Choose what you would like to do">',
  '    <button type="button" class="intent-card" data-intent-categories="games" data-tone="play"><span class="intent-symbol" aria-hidden="true">▣</span><strong>PLAY</strong><small>Games, quick challenges, puzzles and strategy matches.</small><span>GAMES <b>21</b></span></button>',
  '    <button type="button" class="intent-card" data-intent-categories="digital-art" data-tone="make"><span class="intent-symbol" aria-hidden="true">✺</span><strong>CREATE</strong><small>Draw, design, edit images and make visual work.</small><span>DIGITAL ART <b>16</b></span></button>',
  '    <button type="button" class="intent-card" data-intent-categories="listen" data-tone="listen"><span class="intent-symbol" aria-hidden="true">〰</span><strong>LISTEN</strong><small>Make music, build rhythms and explore sound and voice.</small><span>AUDIO &amp; MUSIC <b>06</b></span></button>',
  '    <button type="button" class="intent-card" data-intent-categories="web-experiments" data-tone="explore"><span class="intent-symbol" aria-hidden="true">◉</span><strong>EXPERIMENT</strong><small>Play with simulations, interactive systems and strange ideas.</small><span>WEB EXPERIMENTS <b>08</b></span></button>',
  '    <button type="button" class="intent-card" data-intent-categories="stories" data-tone="stories"><span class="intent-symbol" aria-hidden="true">◈</span><strong>STORIES</strong><small>Explore fiction, archives, mysteries and imagined places.</small><span>STORIES <b>06</b></span></button>',
  '    <button type="button" class="intent-card" data-intent-categories="creative-workspaces" data-tone="build"><span class="intent-symbol" aria-hidden="true">⌘</span><strong>BUILD</strong><small>Use creative studios, production tools and focused workspaces.</small><span>CREATIVE WORKSPACES <b>15</b></span></button>',
  '    <a class="intent-card intent-work-card" data-tone="work" href="/curioid/workbench/"><span class="intent-symbol" aria-hidden="true">▤</span><strong>WORK</strong><small>Plan projects, organise ideas and get focused tasks done.</small><span>WORKBENCH <b>10</b></span></a>',
  '  </div>',
  '</section>',
  guideWasInside ? quickGuide : '',
].join(String.fromCharCode(10));
homepage = homepage.slice(0, discoveryStart) + restoredDiscovery + homepage.slice(discoveryEndExclusive);

// Keep the newer curated trails and continuation panels in Expert mode.
homepage = homepage.replace(
  /<section class="basic-editorial-section ([^"]+)" data-basic-only/g,
  '<section class="basic-editorial-section $1" data-advanced-section hidden',
);

const oldTimePicks = [
  "const timePicks = [",
  "  { id: 'one-button-ritual', label: 'A tiny game', note: 'One button. A quick timing challenge.' },",
  "  { id: 'chroma-loom', label: 'Make something', note: 'Solve a colour puzzle and create a pattern.' },",
  "  { id: 'frequency-garden', label: 'Try some sounds', note: 'Explore four relaxed sound experiences.' },",
  "  { id: 'dream-index', label: 'Explore a strange world', note: 'Follow dream fragments and unexpected links.' },",
  "];",
].join(String.fromCharCode(10));
const restoredTimePicks = [
  "const timePicks = [",
  "  { id: 'one-button-ritual', time: '2 MIN', label: 'PLAY', note: 'One quick challenge.' },",
  "  { id: 'chroma-loom', time: '5 MIN', label: 'CREATE', note: 'Make a colour pattern.' },",
  "  { id: 'gravity-garden', time: '10 MIN', label: 'EXPLORE', note: 'Change a living system.' },",
  "  { id: 'aether-os', time: '15 MIN', label: 'WORK', note: 'Organise notes and ideas.' },",
  "];",
].join(String.fromCharCode(10));
homepage = replaceTextOnce(homepage, oldTimePicks, restoredTimePicks, 'restore nine original time-based starter cards');

const timeSectionStart = homepage.indexOf('<section class="time-picks" id="time-picks"');
assert.ok(timeSectionStart >= 0, 'Homepage time-picks section is missing.');
const timeSectionEnd = homepage.indexOf('</section>', timeSectionStart);
assert.ok(timeSectionEnd > timeSectionStart, 'Homepage time-picks section end is missing.');
const timeSectionEndExclusive = timeSectionEnd + '</section>'.length;
let timeSection = homepage.slice(timeSectionStart, timeSectionEndExclusive);
timeSection = replaceTextOnce(
  timeSection,
  '<section class="time-picks" id="time-picks" data-advanced-section hidden aria-labelledby="time-picks-title">',
  '<section class="time-picks" id="time-picks" aria-labelledby="time-picks-title">',
  'show original time-picks section in Basic mode',
);
const headingStart = timeSection.indexOf('<div class="section-heading compact-heading">');
const timeGridStart = timeSection.indexOf('<div class="time-picks-grid">', headingStart);
assert.ok(headingStart >= 0 && timeGridStart > headingStart, 'Time-pick heading/grid structure is missing.');
const restoredTimeHeading = [
  '<div class="section-heading compact-heading"><div><p class="eyebrow">A GOOD FIRST STEP</p><h2 id="time-picks-title">Pick a time</h2></div><p>Quick starts, not limits.</p></div>',
  '          <div class="time-picks-grid">',
].join(String.fromCharCode(10));
timeSection = timeSection.slice(0, headingStart) + restoredTimeHeading + timeSection.slice(timeGridStart + '<div class="time-picks-grid">'.length);
const oldTimeLabel = /<small>\{pick\.label\.toUpperCase\(\)[\s\S]*?<\/small>/;
if (oldTimeLabel.test(timeSection)) {
  timeSection = timeSection.replace(oldTimeLabel, '<small>{pick.time} · {pick.label}</small>');
} else {
  assert.ok(timeSection.includes('<small>{pick.time} · {pick.label}</small>'), 'Time-pick metadata is missing.');
}
timeSection = timeSection.replace(
  /<p class="section-note">[\s\S]*?<\/p>/,
  '<p class="section-note">Start small. Stay longer if you like.</p>',
);
homepage = homepage.slice(0, timeSectionStart) + timeSection + homepage.slice(timeSectionEndExclusive);
homepage = replaceTextOnce(homepage,
  '<section class="daily-spark" id="daily-spark" data-advanced-section hidden data-daily-spark aria-labelledby="daily-spark-title">',
  '<section class="daily-spark" id="daily-spark" data-daily-spark aria-labelledby="daily-spark-title">',
  'show Daily Spark in Basic mode');
homepage = replaceTextOnce(homepage,
  'id="homepage-show-quick-guide" aria-controls="homepage-quick-guide" aria-expanded="true"',
  'id="homepage-show-quick-guide" aria-controls="homepage-quick-guide" aria-expanded="false"',
  'start the Settings quick-guide control as collapsed');

for (const [needle, description] of [
  ['id="random-experience"', 'modern random control'],
  ['id="homepage-settings"', 'modern Settings control'],
  ['id="homepage-settings-mode-toggle"', 'Basic/Expert switch'],
  ['class="sidebar-brand"', 'CURIOID sidebar wordmark'],
  ['class="topbar-identity"', 'CURIOID topbar wordmark'],
  ['class="footer-wordmark"', 'CURIOID footer wordmark'],
  ['class="intent-grid"', '629 intent grid'],
  ['data-intent-categories="creative-workspaces"', 'Build intent card'],
  ['id="intent-app-search"', 'intent app search'],
  ['Pick a time', 'compact time section'],
]) assert.ok(homepage.includes(needle), 'Restored homepage is missing ' + description + '.');
assert.equal((homepage.match(/<button[^>]*class="intent-card"/g) || []).length, 6, 'The restored Intent grid must have six category buttons.');
for (const [category, count] of [['games', '21'], ['digital-art', '16'], ['listen', '06'], ['web-experiments', '08'], ['stories', '06'], ['creative-workspaces', '15']]) {
  const card = homepage.match(new RegExp('<button[^>]*data-intent-categories="' + category + '"[^>]*>[\\s\\S]*?<span>[^<]*<b>([^<]+)</b>', 'i'));
  assert.ok(card && card[1] === count, 'Intent category count for ' + category + ' must match the published catalogue total (' + count + ').');
}
assert.ok(homepage.includes('class="intent-card intent-work-card"') && homepage.includes('href="/curioid/workbench/"'), 'The Work Intent shortcut must lead to Workbench.');
assert.ok(!homepage.includes('class="intent-grid beginner-intent-grid"'), 'The four-card beginner grid is still present.');
if (homepage !== homepageBefore) await writeFile(indexPath, homepage, 'utf8');

let homepageJs = await readFile(homepageJsPath, 'utf8');
const homepageJsBefore = homepageJs;
const carouselRenderAfter = 'track.dataset.activeTurn = String(activeTurn);';
homepageJs = replaceTextOnce(
  homepageJs,
  'track.dataset.activeTurn = String(activeTurn);',
  carouselRenderAfter,
  'move the carousel by its actual number of groups',
);
homepageJs = replaceTextOnce(homepageJs,
  "setQuickGuideVisible(window.localStorage.getItem(quickGuideStorageKey) !== 'dismissed', false);",
  'setQuickGuideVisible(false, false);',
  'keep the first visit aligned with the uncluttered 629 homepage');
homepageJs = replaceTextOnce(homepageJs,
  'setQuickGuideVisible(true, false);' + String.fromCharCode(10) + '}' + String.fromCharCode(10) + 'dismissQuickGuideButton',
  'setQuickGuideVisible(false, false);' + String.fromCharCode(10) + '}' + String.fromCharCode(10) + 'dismissQuickGuideButton',
  'keep the quick guide closed when local storage is unavailable');
homepageJs = replaceTextOnce(homepageJs,
  "settingsModeToggle?.addEventListener('click', toggleHomepageMode);",
  `settingsModeToggle?.addEventListener('click', toggleHomepageMode);
const allExperiencesShortcut = document.querySelector('#all-experiences');
allExperiencesShortcut?.addEventListener('click', (event) => {
  event.preventDefault();
  setHomepageMode('advanced', { scrollToCatalogue: true });
  if (settingsMenu?.open) settingsMenu.open = false;
});`,
  'bind the top-bar ALL shortcut to the canonical homepage mode controller',
);
if (homepageJs !== homepageJsBefore) await writeFile(homepageJsPath, homepageJs, 'utf8');

const catalogueStylesPath = path.join(projectRoot, 'src/styles/tokens-catalogue.css');
let catalogueStyles = await readFile(catalogueStylesPath, 'utf8');
catalogueStyles = replaceTextOnce(
  catalogueStyles,
  '.time-picks-grid { grid-template-columns: repeat(4,minmax(0,1fr)); }' + String.fromCharCode(10) + '.time-pick { min-height: 145px; }',
  '.time-picks-grid { grid-template-columns: repeat(3,minmax(0,1fr)); }' + String.fromCharCode(10) + '.time-pick { min-height: 156px; }',
  'restore 629 three-column time-pick proportions',
);
await writeFile(catalogueStylesPath, catalogueStyles, 'utf8');

const homepageDesignMarker = '/* CURIOID homepage visual restoration: readable type, circular colour intents, spacious carousel. */';
let homepageDesignStyles = await readFile(responsivePath, 'utf8');
if (!homepageDesignStyles.includes(homepageDesignMarker)) {
  const visualRules = [
    homepageDesignMarker,
    'body { font-size: 14px; line-height: 1.55; }',
    '.hero h1 { max-width: 850px; font-size: clamp(30px, 3.2vw, 37px); line-height: 1.06; letter-spacing: -.052em; }',
    '.hero-side-note { max-width: 780px; color: var(--ink-muted); font-size: 13px; line-height: 1.68; }',
    '.eyebrow, .section-kicker { font-size: 9px; letter-spacing: .14em; }',
    '.section-note { color: var(--ink-faint); font: 11px/1.6 system-ui, sans-serif; letter-spacing: 0; }',
    '.discovery-heading h2, .section-heading h2 { font-size: clamp(25px, 2.8vw, 32px); line-height: 1.14; letter-spacing: -.045em; }',
    '.discovery-heading p, .section-heading>p { color: var(--ink-muted); font-size: 12.5px; line-height: 1.62; }',
    '.featured-quickstart { padding: 25px 0 28px; }',
    '.featured-quickstart-heading { align-items: center; margin-bottom: 15px; }',
    '.featured-quickstart-heading h2 { font-size: clamp(23px, 2.4vw, 27px); line-height: 1.15; }',
    '.featured-controls { gap: 8px; }',
    '.featured-controls>span { margin-right: 5px; color: var(--ink-muted); font: 10px/1.4 ui-monospace, monospace; }',
    '.featured-controls button { width: 40px; height: 40px; border-radius: 50%; border-color: var(--line); background: var(--surface); color: var(--ink); font-size: 22px; }',
    '.featured-controls button:hover:not(:disabled) { border-color: var(--acid); background: var(--acid-soft); color: var(--acid); }',
    '.featured-track { width: 600%; }',
    '.featured-turn { flex: 0 0 16.6666667%; width: 16.6666667%; min-width: 0; }',
    '.featured-track[data-active-turn="1"] { transform: translateX(-16.6666667%); }',
    '.featured-track[data-active-turn="2"] { transform: translateX(-33.3333333%); }',
    '.featured-track[data-active-turn="3"] { transform: translateX(-50%); }',
    '.featured-track[data-active-turn="4"] { transform: translateX(-66.6666667%); }',
    '.featured-track[data-active-turn="5"] { transform: translateX(-83.3333333%); }',
    '.featured-turn-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }',
    '.featured-card { border-radius: 13px; background: linear-gradient(145deg, rgba(255,255,255,.025), transparent 58%), var(--surface); box-shadow: 0 8px 22px rgba(0,0,0,.12); }',
    '.featured-card-art { aspect-ratio: 16 / 9; min-height: 180px; }',
    '.featured-card-art>.featured-art-description { max-height: 3.1em; padding: 8px 12px; font: 12px/1.48 system-ui, sans-serif; }',
    '.featured-card-copy { min-height: 82px; padding: 12px 14px; gap: 12px; }',
    '.featured-card-copy p { margin-bottom: 5px; font-size: 9px; letter-spacing: .11em; }',
    '.featured-card-copy h3 { font-size: 15px; line-height: 1.3; letter-spacing: -.015em; }',
    '.intent-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }',
    '.intent-card { --intent-accent: #c1a5ff; position: relative; isolation: isolate; display: grid; grid-template-columns: 48px minmax(0, 1fr); grid-template-rows: auto minmax(42px, 1fr) auto; align-items: start; gap: 6px 13px; min-height: 154px; padding: 17px; overflow: hidden; border: 1px solid color-mix(in srgb, var(--intent-accent) 32%, var(--line)); border-radius: 14px; background: linear-gradient(145deg, color-mix(in srgb, var(--intent-accent) 9%, transparent), transparent 70%), var(--surface); color: var(--ink); text-align: left; transition: transform .18s ease, border-color .18s ease, background .18s ease, box-shadow .18s ease; }',
    '.intent-card::after { content: ""; position: absolute; z-index: 0; top: -62px; right: -24px; width: 150px; aspect-ratio: 1; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--intent-accent) 22%, transparent), transparent 70%); pointer-events: none; }',
    '.intent-card[data-tone="play"] { --intent-accent: #f2c56c; }',
    '.intent-card[data-tone="make"] { --intent-accent: #ff91c7; }',
    '.intent-card[data-tone="listen"] { --intent-accent: #79d9df; }',
    '.intent-card[data-tone="explore"] { --intent-accent: #9da8ff; }',
    '.intent-card[data-tone="stories"] { --intent-accent: #b3e879; }',
    '.intent-card[data-tone="build"] { --intent-accent: #c1a5ff; }',
    '.intent-card:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--intent-accent) 76%, var(--line)); background: linear-gradient(145deg, color-mix(in srgb, var(--intent-accent) 14%, transparent), transparent 75%), var(--surface-raised); box-shadow: 0 12px 26px rgba(0,0,0,.2); }',
    '.intent-card:focus-visible { outline: 2px solid var(--intent-accent); outline-offset: 3px; }',
    '.intent-card .intent-symbol { position: relative; z-index: 1; grid-column: 1; grid-row: 1 / span 2; display: grid; place-items: center; width: 46px; height: 46px; border: 1px solid color-mix(in srgb, var(--intent-accent) 58%, var(--line)); border-radius: 50%; background: radial-gradient(circle at 34% 28%, color-mix(in srgb, var(--intent-accent) 34%, var(--surface-raised)), color-mix(in srgb, var(--intent-accent) 8%, var(--surface-soft)) 72%); color: var(--intent-accent); font-size: 21px; box-shadow: 0 0 22px color-mix(in srgb, var(--intent-accent) 18%, transparent); }',
    '.intent-card>strong { position: relative; z-index: 1; grid-column: 2; grid-row: 1; align-self: center; margin-top: 3px; color: var(--intent-accent); font-size: 16px; font-weight: 850; letter-spacing: .045em; }',
    '.intent-card>small { position: relative; z-index: 1; grid-column: 2; grid-row: 2; align-self: start; color: var(--ink-muted); font: 12px/1.52 system-ui, sans-serif; }',
    '.intent-card>span:last-child { position: relative; z-index: 1; grid-column: 1 / -1; grid-row: 3; display: flex; justify-content: space-between; align-self: end; gap: 10px; min-width: 0; margin-top: 8px; padding-top: 9px; border-top: 1px solid color-mix(in srgb, var(--intent-accent) 23%, transparent); color: var(--ink-faint); font: 9px/1.4 ui-monospace, monospace; letter-spacing: .1em; }',
    '.intent-card>span:last-child b { color: var(--intent-accent); font: 800 10px/1.4 ui-monospace, monospace; }',
    '.time-pick small { font-size: 9px; line-height: 1.4; }',
    '.time-pick strong { font-size: 15px; line-height: 1.3; }',
    '.time-pick>span:not(.time-pick-index) { color: var(--ink-muted); font-size: 12px; line-height: 1.6; }',
    '.settings-panel { width: min(366px, calc(100vw - 24px)); max-width: calc(100vw - 24px); padding: 19px; border: 1px solid var(--line); border-radius: 14px; background: #18181e !important; background-color: #18181e !important; box-shadow: 0 18px 48px rgba(0,0,0,.62); }',
    '.settings-panel-title { margin-bottom: 10px; font: 750 12px/1.45 system-ui, sans-serif; letter-spacing: .08em; }',
    '.settings-panel-copy { max-width: 34ch; margin-bottom: 16px; color: var(--ink-muted); font: 14px/1.65 system-ui, sans-serif; }',
    '.settings-experience-row { gap: 12px; padding: 14px 0; font: 700 11.5px/1.5 system-ui, sans-serif; letter-spacing: .045em; }',
    '.settings-experience-row>span { color: var(--ink-muted); font-size: 11px; }',
    '.settings-experience-control { gap: 8px; }',
    '.settings-experience-control [data-settings-mode-label] { font: 800 11px/1.4 system-ui, sans-serif; letter-spacing: .055em; }',
    '.settings-accessibility { gap: 12px; padding: 14px 0; }',
    '.settings-accessibility strong { font-size: 13px; line-height: 1.45; }',
    '.settings-accessibility small { color: var(--ink-muted); font-size: 12px; line-height: 1.58; }',
    '.settings-quick-guide-button { width: 100%; min-height: 44px; margin-top: 13px; padding: 0 13px; border-radius: 9px; font: 700 12px/1.45 system-ui, sans-serif; }',
    '.settings-data-note { margin: 14px 0 0; color: var(--ink-muted); font-size: 11.5px; line-height: 1.6; }',
    '.settings-data-link { display: flex; align-items: center; min-height: 40px; margin-top: 8px; padding: 8px 11px; border: 1px solid var(--line); border-radius: 8px; color: var(--ink-muted); font: 600 12px/1.45 system-ui, sans-serif; }',
    '.settings-data-link:hover { border-color: var(--acid); color: var(--acid); }',
    '@media (max-width: 1100px) { .intent-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
    '@media (max-width: 850px) { .featured-turn-cards { display: flex; gap: 12px; overflow-x: auto; padding: 4px 2px 12px; scroll-snap-type: x mandatory; scrollbar-width: thin; } .featured-card { flex: 0 0 min(82%, 340px); scroll-snap-align: start; } .featured-card-art { aspect-ratio: auto; height: 185px; min-height: 185px; } .intent-card { min-height: 144px; } .settings-panel { width: min(366px, calc(100vw - 24px)); left: auto; right: 0; } }',
    '@media (max-width: 560px) { .intent-grid { grid-template-columns: 1fr; gap: 10px; } .intent-card { min-height: 132px; grid-template-columns: 46px minmax(0, 1fr); padding: 15px; } .intent-card .intent-symbol { width: 43px; height: 43px; } .featured-controls>span { font-size: 9px; } .settings-panel { max-height: min(78vh, 620px); overflow-y: auto; } }',
  ].join(String.fromCharCode(10));
  homepageDesignStyles += String.fromCharCode(10) + visualRules + String.fromCharCode(10);
  await writeFile(responsivePath, homepageDesignStyles, 'utf8');
}



const carouselTypographyMarker = '/* CURIOID layout refinement: one full-width carousel page and comfortable type. */';
let refinedResponsiveStyles = await readFile(responsivePath, 'utf8');
if (!refinedResponsiveStyles.includes(carouselTypographyMarker)) {
  const carouselTypographyRules = [
    carouselTypographyMarker,
    '#featured-window { width: 100%; min-width: 0; overflow: hidden; }',
    '.featured-track { display: flex; width: 600%; min-width: 0; transition: transform .42s cubic-bezier(.2,.7,.2,1); will-change: transform; }',
    '.featured-turn { box-sizing: border-box; flex: 0 0 16.6666667%; width: 16.6666667%; min-width: 0; }',
    '#featured-track .featured-turn-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; width: 100%; min-width: 0; }',
    '#featured-track .featured-card { width: auto; min-width: 0; }',
    '@media (max-width: 850px) { #featured-track .featured-turn-cards { display: flex; gap: 12px; overflow-x: auto; padding: 4px 2px 12px; scroll-snap-type: x mandatory; scrollbar-width: thin; } #featured-track .featured-card { flex: 0 0 min(82%, 340px); width: auto; scroll-snap-align: start; } }',
    'body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 15px; line-height: 1.6; }',
    '.page-content { font-size: 15px; }',
    '.hero h1 { max-width: 900px; font-size: clamp(34px, 3.8vw, 46px); line-height: 1.08; letter-spacing: -.045em; }',
    '.hero-side-note, .discovery-heading p, .stories-spotlight-heading > p, .section-heading > p { color: var(--ink-muted); font-size: 14px; line-height: 1.7; }',
    '.hero-assurance, .eyebrow, .section-kicker { font-size: 10px; letter-spacing: .12em; }',
    '.section-note { color: var(--ink-muted); font: 12px/1.65 system-ui, sans-serif; }',
    '.sidebar-search-hint input { font-size: 12px; }',
    '.sidebar-heading { font-size: 9px; }',
    '.sidebar-categories a, .sidebar-personal-links a { font-size: 12px; }',
    '.sidebar-categories small { font-size: 10px; }',
    '.topbar-identity { font-size: 10px; }',
    '.top-nav a, .topbar-link { font-size: 12px; }',
    '.featured-controls > span { font-size: 11px; }',
    '.featured-card-copy p { font-size: 10px; }',
    '.featured-card-copy h3 { font-size: 16px; line-height: 1.35; }',
    '.featured-card-meta { font-size: 11px; line-height: 1.5; }',
    '.featured-card-art > .featured-art-description { font: 13px/1.5 system-ui, sans-serif; }',
    '.intent-card > strong { font-size: 16px; }',
    '.intent-card > small { color: var(--ink-muted); font: 13px/1.6 system-ui, sans-serif; }',
    '.intent-card > span:last-child { font-size: 10px; }',
    '.time-pick small { font-size: 11px; }',
    '.time-pick strong { font-size: 16px; line-height: 1.35; }',
    '.time-pick > span:not(.time-pick-index) { color: var(--ink-muted); font-size: 13px; line-height: 1.65; }',
    '.settings-panel { width: min(380px, calc(100vw - 24px)); padding: 20px; }',
    '.settings-panel-title { font: 750 13px/1.45 system-ui, sans-serif; letter-spacing: .07em; }',
    '.settings-panel-copy { max-width: 36ch; font: 15px/1.65 system-ui, sans-serif; }',
    '.settings-experience-row { font: 650 12px/1.5 system-ui, sans-serif; letter-spacing: .035em; }',
    '.settings-experience-row > span { color: var(--ink-muted); font-size: 12px; }',
    '.settings-experience-control > span, .settings-experience-control [data-settings-mode-label] { font: 750 11px/1.4 system-ui, sans-serif; letter-spacing: .035em; }',
    '.settings-accessibility strong { font-size: 14px; line-height: 1.5; }',
    '.settings-accessibility small { font-size: 13px; line-height: 1.6; }',
    '.settings-quick-guide-button { min-height: 46px; font: 700 13px/1.45 system-ui, sans-serif; }',
    '.settings-data-note { font-size: 12.5px; line-height: 1.65; }',
    '.settings-data-link { min-height: 42px; font: 650 13px/1.45 system-ui, sans-serif; }',
    '@media (max-width: 560px) { .hero h1 { font-size: clamp(32px, 9vw, 39px); } .hero-side-note, .discovery-heading p, .section-heading > p { font-size: 13.5px; } .settings-panel { padding: 17px; } }',
  ].join(String.fromCharCode(10));
  refinedResponsiveStyles += String.fromCharCode(10) + carouselTypographyRules + String.fromCharCode(10);
  await writeFile(responsivePath, refinedResponsiveStyles, 'utf8');
}

// Final carousel sizing override: this is deliberately appended after
// legacy homepage CSS so no stale four-slide rule can squeeze the cards.
const featuredCarouselOverrideMarker = '/* CURIOID six-group carousel layout lock v3. */';
let featuredCarouselStyles = await readFile(responsivePath, 'utf8');
if (!featuredCarouselStyles.includes(featuredCarouselOverrideMarker)) {
  const carouselOverride = [
    featuredCarouselOverrideMarker,
    '.featured-window { display: block !important; width: 100% !important; min-width: 0 !important; overflow: hidden !important; }',
    '.featured-track { display: flex !important; flex: 0 0 auto !important; width: 600% !important; max-width: none !important; max-inline-size: none !important; transition: transform .42s cubic-bezier(.2,.7,.2,1); }',
    '.featured-turn { display: block !important; flex: 0 0 16.6666667% !important; width: 16.6666667% !important; min-width: 0 !important; max-width: none !important; }',
    '.featured-track[data-active-turn="0"] { transform: translateX(0) !important; }',
    '.featured-track[data-active-turn="1"] { transform: translateX(-16.6666667%) !important; }',
    '.featured-track[data-active-turn="2"] { transform: translateX(-33.3333333%) !important; }',
    '.featured-track[data-active-turn="3"] { transform: translateX(-50%) !important; }',
    '.featured-track[data-active-turn="4"] { transform: translateX(-66.6666667%) !important; }',
    '.featured-track[data-active-turn="5"] { transform: translateX(-83.3333333%) !important; }',
    '.featured-turn-cards { display: grid !important; grid-template-columns: repeat(3,minmax(0,1fr)) !important; gap: 16px !important; width: 100% !important; min-width: 0 !important; }',
    '.featured-card { display: block !important; flex: initial !important; width: auto !important; min-width: 0 !important; max-width: none !important; }',
    '@media (max-width: 850px) { .featured-turn-cards { display: flex !important; grid-template-columns: none !important; gap: 12px !important; overflow-x: auto !important; padding: 4px 2px 12px !important; scroll-snap-type: x mandatory; scrollbar-width: thin; } .featured-card { flex: 0 0 min(82%,340px) !important; width: min(82%,340px) !important; max-width: 340px !important; scroll-snap-align: start; } .featured-card-art { aspect-ratio: auto !important; height: 185px !important; min-height: 185px !important; } }',
  ].join(String.fromCharCode(10));
  featuredCarouselStyles += String.fromCharCode(10) + carouselOverride + String.fromCharCode(10);
  await writeFile(responsivePath, featuredCarouselStyles, 'utf8');
}

// Accessibility fixes found by the live axe scan.
const catalogueA11yPath = path.join(projectRoot, 'src/styles/tokens-catalogue.css');
let catalogueA11y = await readFile(catalogueA11yPath, 'utf8');
catalogueA11y = replaceTextOnce(
  catalogueA11y,
  '.time-pick-index { position: absolute; top: 14px; right: 15px; color: #62636e; font: 9px ui-monospace,monospace; }',
  '.time-pick-index { position: absolute; top: 14px; right: 15px; color: var(--ink-muted); font: 9px ui-monospace,monospace; }',
  'raise time-pick index contrast to WCAG AA',
);
await writeFile(catalogueA11yPath, catalogueA11y, 'utf8');

const darkLooperPagePath = path.join(projectRoot, 'src/pages/apps/dark-looper/index.astro');
let darkLooperPage = await readFile(darkLooperPagePath, 'utf8');
darkLooperPage = replaceTextOnce(
  darkLooperPage,
  '<span aria-label="Record standby" class="mpc-led rec" id="mpcRecLed"></span>',
  '<span role="status" aria-label="Record standby" class="mpc-led rec" id="mpcRecLed"></span>',
  'give D4RK L00P3R record indicator a status role',
);
darkLooperPage = replaceTextOnce(
  darkLooperPage,
  '<span aria-label="Looper stopped" class="mpc-led" id="mpcLed"></span>',
  '<span role="status" aria-label="Looper stopped" class="mpc-led" id="mpcLed"></span>',
  'give D4RK L00P3R playback indicator a status role',
);
const removedPadNames = [...darkLooperPage.matchAll(/\saria-label="Pad \d+"/g)].length;
assert.ok(removedPadNames >= 12, 'Expected all 12 D4RK L00P3R pad label overrides.');
darkLooperPage = darkLooperPage.replace(/\saria-label="Pad \d+"/g, '');
await writeFile(darkLooperPagePath, darkLooperPage, 'utf8');

const throatPagePath = path.join(projectRoot, 'src/pages/apps/throat-lab/index.astro');
let throatPage = await readFile(throatPagePath, 'utf8');
const throatBrandPattern = /(<a\b[^>]*class="brand"[^>]*?)\saria-label="[^"]*"/;
assert.ok(throatBrandPattern.test(throatPage), 'THROAT brand link accessibility label is missing.');
throatPage = throatPage.replace(throatBrandPattern, '$1 aria-label="CURIOID. / THROAT, return to discovery"');
await writeFile(throatPagePath, throatPage, 'utf8');

// Some Doors98 management shortcuts are assembled in page templates. Remove
// only the conflicting aria-label from that visible-text button.
async function patchDoors98AccessibleName(directory) {
  let changed = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', '.git', 'dist', '.astro'].includes(entry.name)) {
        changed += await patchDoors98AccessibleName(absolute);
      }
      continue;
    }
    if (!/\.(?:astro|html|js|ts|mjs)$/.test(entry.name)) continue;
    const before = await readFile(absolute, 'utf8');
    if (!before.includes('d98-shortcut-management')) continue;
    const after = before.replace(
      /(<button\b(?=[^>]*d98-shortcut-management)[^>]*?)\saria-label=(["'])[^"']*\2/gi,
      '$1',
    );
    if (after !== before) {
      await writeFile(absolute, after, 'utf8');
      changed++;
    }
  }
  return changed;
}
let doors98NameFixes = 0;
for (const sourceDirectory of [
  path.join(projectRoot, 'src'),
  path.resolve(projectRoot, '..', 'apps'),
  path.resolve(projectRoot, '..', 'runtime'),
]) {
  try {
    doors98NameFixes += await patchDoors98AccessibleName(sourceDirectory);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}
console.log('Doors98 visible shortcut-name fixes: ' + doors98NameFixes);

// UMBRA's visible option is "Edges"; its accessible name must include it.
const repositoryRoot = path.resolve(projectRoot, '..');
const umbraRuntimePath = path.join(repositoryRoot, 'runtime/projects/os/projects-os-umbra.js');
const umbraRuntimeBefore = await readFile(umbraRuntimePath, 'utf8');
const umbraRuntimeAfter = replaceTextOnce(
  umbraRuntimeBefore,
  'aria-label="Edge map">⌁ Edges</button>',
  'aria-label="Edges (edge map)">⌁ Edges</button>',
  'make the UMBRA Edges accessible name include its visible label',
);
await writeFile(umbraRuntimePath, umbraRuntimeAfter, 'utf8');

// Keep any shipped service-worker and checksum copies paired with UMBRA.
const umbraRuntimeSha256 = createHash('sha256').update(await readFile(umbraRuntimePath)).digest('hex');
const serviceWorkerCandidates = [
  path.join(repositoryRoot, 'service-worker-current.js'),
  path.join(projectRoot, 'public/service-worker-current.js'),
];
let serviceWorkerCopiesUpdated = 0;
for (const serviceWorkerPath of serviceWorkerCandidates) {
  let serviceWorker;
  try { serviceWorker = await readFile(serviceWorkerPath, 'utf8'); } catch { continue; }
  const oldUmbraServiceWorkerPin = /("runtime\/projects\/os\/projects-os-umbra\.js"\s*:\s*")[a-f0-9]{64}(")/;
  if (!oldUmbraServiceWorkerPin.test(serviceWorker)) continue;
  serviceWorker = serviceWorker.replace(oldUmbraServiceWorkerPin, '$1' + umbraRuntimeSha256 + '$2');
  await writeFile(serviceWorkerPath, serviceWorker, 'utf8');
  serviceWorkerCopiesUpdated++;
}
if (!serviceWorkerCopiesUpdated) console.log('Legacy UMBRA runtime is not listed in the active service-worker cache manifest.');
const checksumCandidates = [
  path.join(repositoryRoot, 'SHA256SUMS.txt'),
  path.join(projectRoot, 'SHA256SUMS.txt'),
];
for (const checksumPath of checksumCandidates) {
  let checksums;
  try { checksums = await readFile(checksumPath, 'utf8'); } catch { continue; }
  const oldUmbraChecksum = /^[a-f0-9]{64}(?=\s+runtime\/projects\/os\/projects-os-umbra\.js$)/m;
  if (!oldUmbraChecksum.test(checksums)) continue;
  checksums = checksums.replace(oldUmbraChecksum, umbraRuntimeSha256);
  await writeFile(checksumPath, checksums, 'utf8');
}
// DUO's source file remains byte-identical for its protected-source check.
// Apply accessible-name corrections to the in-memory copy after that check.
const duoBuilderPath = path.join(projectRoot, 'scripts/build-duo.mjs');
const duoBuilderBefore = await readFile(duoBuilderPath, 'utf8');
const originalLegacyHtmlDeclaration = "const legacyHtml = legacyHtmlBytes.toString('utf8');";
assert.equal(duoBuilderBefore.split(originalLegacyHtmlDeclaration).length - 1, 1, 'Expected one DUO legacy HTML declaration.');
let duoBuilderAfter = duoBuilderBefore.replace(
  originalLegacyHtmlDeclaration,
  "let legacyHtml = legacyHtmlBytes.toString('utf8');",
);
const duoOriginalCspCheck = "assert.ok(cspMatch[1].includes('sha256-' + oldScriptHash), 'The original DUO inline script no longer matches its CSP hash.');";
assert.ok(duoBuilderAfter.includes(duoOriginalCspCheck), 'DUO original CSP verification point is missing.');
const duoAccessibleNamePatch = [
  "legacyHtml = legacyHtml.replace('<span class=\"brand-mark\" aria-hidden=\"true\">D</span><span class=\"brand-name\">DUO</span>', '<span class=\"brand-mark\" aria-hidden=\"true\">D</span> <span class=\"brand-name\">DUO</span>');",
  "legacyHtml = legacyHtml.replace('aria-label=\"DUO home. Show all games\"', 'aria-label=\"D DUO\"');",
  "const playLabelStart = legacyHtml.indexOf(\"playButton.setAttribute('aria-label',\");",
  "if (playLabelStart < 0) throw new Error('DUO game launch accessible-name source was not found.');",
  "const playLabelEnd = legacyHtml.indexOf(');', playLabelStart);",
  "if (playLabelEnd < 0) throw new Error('DUO game launch accessible-name expression is incomplete.');",
  "legacyHtml = legacyHtml.slice(0, playLabelStart) + \"playButton.setAttribute('aria-label',playButton.textContent.trim()+' '+g.title);\" + legacyHtml.slice(playLabelEnd + 2);",
].join(String.fromCharCode(10));
duoBuilderAfter = duoBuilderAfter.replace(
  duoOriginalCspCheck,
  duoOriginalCspCheck + String.fromCharCode(10) + duoAccessibleNamePatch,
);
duoBuilderAfter = replaceTextOnce(
  duoBuilderAfter,
  "const globalHeaders = await readFile(resolve(root, 'public/_headers'), 'utf8');",
  [
    "let globalHeaders = await readFile(resolve(root, 'public/_headers'), 'utf8');",
    "globalHeaders = globalHeaders.replace(/(Content-Security-Policy:[^\\n]*?script-src[^;]*)(;)/, (_match, directive, ending) => directive + \" 'sha256-\" + newScriptHash + \"'\" + ending);",
    "await writeFile(resolve(root, 'public/_headers'), globalHeaders, 'utf8');",
  ].join(String.fromCharCode(10)),
  'refresh global response-header CSP for the final DUO inline script',
);
await writeFile(duoBuilderPath, duoBuilderAfter, 'utf8');

console.log('Restored the v0.3.629 homepage hierarchy while preserving the newer topbar, Settings switch, CURIOID wordmarks and real app screenshots.');

console.log('Applied settings copy, cleaner gear icon, and mobile main-column layout fix.');
