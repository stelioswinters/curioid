import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

const dist = path.resolve(process.argv[2] || 'dist');
const homepagePath = path.join(dist, 'index.html');
let homepage = await readFile(homepagePath, 'utf8');
const original = homepage;

// Keep the first-visit guide aligned with the actual six intent routes.
const outdatedGuide = 'PLAY, MAKE, LISTEN or EXPLORE narrows the collection to a useful starting point.';
const currentGuide = 'PLAY, CREATE, LISTEN, READ, WORK or EXPERIMENT opens the matching collection.';
homepage = homepage.replaceAll(outdatedGuide, currentGuide);
assert.ok(homepage.includes(currentGuide), 'The first-visit guide must use the six current intent labels.');
assert.ok(!homepage.includes(outdatedGuide), 'Obsolete first-visit intent labels remain.');

// The top collection shortcut was 15 while its own expanded section correctly
// contained 14 unique experiences. Fix only the shortcut count.
const links = [...homepage.matchAll(/<(a|button)\\b[^>]*>[\\s\\S]*?<\\/\\1>/gi)];
const workspaceLinks = links.filter((match) => {
  const visibleText = match[0].replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
  return /Creative Workspaces/i.test(visibleText);
});
assert.equal(workspaceLinks.length, 1, 'Expected exactly one Creative Workspaces shortcut.');
const workspaceLink = workspaceLinks[0][0];
const shortcutCount = workspaceLink.replace(/<[^>]*>/g, ' ').match(/\\b(\\d+)\\b/);
assert.ok(shortcutCount, 'Creative Workspaces shortcut count is missing.');
assert.ok(['14','15'].includes(shortcutCount[1]),
  'Creative Workspaces shortcut has an unexpected count: ' + shortcutCount[1]);
let correctedWorkspaceLink = workspaceLink;
if (shortcutCount[1] === '15') {
  correctedWorkspaceLink = workspaceLink.replace(
    /(<(?:span|small|strong|b|em)\\b[^>]*>\\s*)15(\\s*<\\/(?:span|small|strong|b|em)>)/i,
    (_match, prefix, suffix) => prefix + '14' + suffix
  );
  assert.notEqual(correctedWorkspaceLink, workspaceLink,
    'Could not isolate the incorrect Creative Workspaces shortcut count.');
  homepage = homepage.replace(workspaceLink, correctedWorkspaceLink);
}
assert.ok(!/Creative Workspaces[\\s\\S]{0,180}>\\s*15\\s*</i.test(homepage),
  'The Creative Workspaces shortcut still reports 15.');
assert.ok(homepage.includes('14 EXPERIENCES'),
  'Creative Workspaces must continue to report its 14 unique experiences.');
assert.ok(/Creative Workspaces[\\s\\S]{0,180}?<(?:span|strong|b|small)\\b[^>]*>14<\\/(?:span|strong|b|small)>/i.test(homepage),
  'Creative Workspaces shortcut must agree with the 14-entry expanded collection.');

// Remove the duplicate beginner story trail; retain the richer trail in Expert
// mode and preserve a short note explaining that the worlds are fictional.
const duplicateStoryTrails = homepage.match(
  /<section\b(?=[^>]*class="[^"]*\bbasic-story-trail\b[^"]*")[^>]*>[\s\S]*?<\/section>/gi
) || [];
if (duplicateStoryTrails.length > 1) {
  throw new Error('Expected at most one duplicate Basic story trail; found ' + duplicateStoryTrails.length + '.');
}
if (duplicateStoryTrails.length === 1) {
  homepage = homepage.replace(duplicateStoryTrails[0], '');
}
assert.ok(!homepage.includes('basic-story-trail'), 'The duplicate Basic story trail remains.');
const storiesSpotlight = homepage.match(
  /<section\b(?=[^>]*class="[^"]*\bstories-spotlight\b[^"]*")[^>]*>[\s\S]*?<\/section>/i
);
assert.ok(storiesSpotlight, 'The richer Stories spotlight must remain available.');
if (!homepage.includes('stories-spotlight-note')) {
  const retainedSpotlight = storiesSpotlight[0].replace(
    /<\/section>\s*$/,
    '<p class="stories-spotlight-note">These are fictional experiences, not real records or news. Your saved notes and items stay in this browser.</p></section>'
  );
  assert.notEqual(retainedSpotlight, storiesSpotlight[0], 'Could not preserve the Stories disclaimer.');
  homepage = homepage.replace(storiesSpotlight[0], retainedSpotlight);
}
assert.ok(homepage.includes('stories-spotlight-note'), 'The Stories fiction and local-storage note is missing.');

// Image Lab belongs in Image Workshop, not twice in the connected-workshop list.
// Keep Strata Loom in Materials Workshop.
const materialsHeading = homepage.indexOf('<h3>Materials Workshop</h3>');
if (materialsHeading >= 0) {
  const materialsEnd = homepage.indexOf('</details>', materialsHeading);
  assert.ok(materialsEnd > materialsHeading, 'Materials Workshop closing details element is missing.');
  const materialsCard = homepage.slice(materialsHeading, materialsEnd);
  const duplicateImageLab = materialsCard.match(
    /<a\b(?=[^>]*href="[^"]*\/apps\/texture-press\/")[^>]*>[\s\S]*?<\/a>/i
  );
  if (duplicateImageLab) {
    const absoluteStart = materialsHeading + duplicateImageLab.index;
    homepage = homepage.slice(0, absoluteStart) +
      homepage.slice(absoluteStart + duplicateImageLab[0].length);
  }
  const checkEnd = homepage.indexOf('</details>', homepage.indexOf('<h3>Materials Workshop</h3>'));
  const checkCard = homepage.slice(homepage.indexOf('<h3>Materials Workshop</h3>'), checkEnd);
  assert.ok(!checkCard.includes('Image Lab'), 'Materials Workshop still duplicates Image Lab.');
  assert.ok(checkCard.includes('strata-loom') || /Strata Loom/i.test(checkCard),
    'Materials Workshop lost its distinct Strata Loom entry.');
}

// Keep specialist developer utilities in the full catalogue, but out of Basic
// discovery. The Basic/Expert controller reveals this same section in Expert.
const developerUtilitiesHeadings = [...homepage.matchAll(
  /<section\b(?=[^>]*aria-labelledby="subgroup-developer-utilities")[^>]*>/gi
)];
assert.equal(developerUtilitiesHeadings.length, 1, 'Developer & Utilities must exist exactly once.');
let developerSectionTag = developerUtilitiesHeadings[0][0];
if (!/\bdata-advanced-section\b/.test(developerSectionTag)) {
  developerSectionTag = developerSectionTag.replace(/>$/, ' data-advanced-section hidden>');
} else if (!/\bhidden\b/.test(developerSectionTag)) {
  developerSectionTag = developerSectionTag.replace(/>$/, ' hidden>');
}
homepage = homepage.replace(developerUtilitiesHeadings[0][0], developerSectionTag);
assert.ok(
  /<section\b(?=[^>]*aria-labelledby="subgroup-developer-utilities")[^>]*data-advanced-section[^>]*hidden/i.test(homepage),
  'Developer & Utilities must be hidden in Basic mode.'
);

// Protect the canonical totals. The 58 primary experiences / 15 studio modes
// count includes the existing hosted experience; it must not be rewritten as
// 57 standalone apps or counted again as a duplicate workspace.
assert.ok(homepage.includes('58 PRIMARY EXPERIENCES / 15 STUDIO MODES'),
  'The canonical catalogue total must remain 58 primary experiences and 15 studio modes.');
assert.ok(homepage.includes('14 EXPERIENCES'),
  'Creative Workspaces must remain at 14 unique entries.');
assert.ok(!homepage.includes('57 STANDALONE APPS / 1 HOSTED WORKSPACE'),
  'An incorrect standalone/hosted catalogue total has reappeared.');
assert.ok(homepage.includes('NO DOWNLOADS · NO ACCOUNT · NO ADS'),
  'The primary no-download/no-account/no-ads promise is missing.');
if (homepage !== original) await writeFile(homepagePath, homepage, 'utf8');
console.log('Final homepage consistency: six intents aligned; 14-workspace count corrected; duplicate story and Image Lab links removed; Developer & Utilities Expert-gated; canonical 58/15 totals preserved.');
