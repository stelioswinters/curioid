import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const page=await readFile(new URL('../src/pages/index.astro',import.meta.url),'utf8');
const controller=await readFile(new URL('../public/homepage.js',import.meta.url),'utf8');
const categories=JSON.parse(await readFile(new URL('../src/data/categories.json',import.meta.url),'utf8'));
const files=['stories','web-experiments','games','digital-art','listen','creative-workspaces'];
const experiences=(await Promise.all(files.map(name=>readFile(new URL('../src/data/experiences/'+name+'.json',import.meta.url),'utf8').then(JSON.parse)))).flat();

assert.match(page,/data-homepage-mode="basic"/,'The homepage must start in Basic mode.');
assert.match(page,/id="homepage-mode-basic"[^>]*aria-pressed="true"/);
assert.match(page,/id="homepage-mode-advanced"[^>]*aria-pressed="false"/);
assert.match(page,/<details class="settings-menu" id="homepage-settings">/,
 'The level selector must live inside the Settings cog.');
assert.match(page,/id="homepage-mode-advanced"[^>]*>Expert</,
 'The advanced level is labelled Expert.');
const primaryNav = page.match(/<nav class="top-nav"[\s\S]*?<\/nav>/)?.[0] ?? '';
assert.ok(primaryNav, 'The main navigation should remain present.');
assert.doesNotMatch(primaryNav,/homepage-mode-switch/,
 'The experience-level selector must not remain in the main navigation.');
assert.ok(page.includes('id="homepage-settings-panel"'));
assert.match(page,/data-featured-id=\{experience\.id\}/);
const featuredBlock=page.match(/const featuredOrder = \[([\s\S]*?)\n\];/)?.[1] ?? '';
const featuredIds=[...featuredBlock.matchAll(/'([^']+)'/g)].map(match=>match[1]);
assert.equal(featuredIds.length,16,'Featured must contain four groups of four.');
assert.equal(new Set(featuredIds).size,16,'Featured experiences must not repeat across turns.');
assert.ok(featuredIds.includes('threshold'),'Threshold must be discoverable in the expanded featured pool.');
assert.equal(categories.find(category=>category.id==='listen')?.title,'Audio & Music',
 'Audio & Music is the catalogue taxonomy label.');
assert.ok(page.includes('>LISTEN</strong>'),'The existing LISTEN action must remain unchanged.');

assert.match(page,/<section class="catalogue-section" id="catalogue"[^>]*hidden>/,
 'The full catalogue must not dominate the default homepage.');
assert.equal((page.match(/data-advanced-section[^>]*hidden/g)||[]).length,4,
 'The creative workshops, story gallery, personal tools and migration details must be hidden in Basic mode.');
assert.match(page,/<div class="basic-mode-more" data-basic-only>/,
 'Basic mode should offer a compact route into Settings.');
assert.ok(page.includes('id="homepage-mode-advanced-more"'));
assert.ok(page.includes('href="/curioid/apps/field-notes/"'),
 'Field Notes must remain reachable without exposing the full advanced panels.');

assert.ok(page.includes('data-open-catalogue'),'Category shortcuts and the Catalogue link must reveal the full catalogue.');
assert.match(page,/<details class="workshop-card">/,'Connected workshops must use native expandable details.');
assert.doesNotMatch(page,/<details class="workshop-card" open>/,'Workshop details must start collapsed.');
assert.match(controller,/function setHomepageMode\(mode, options = \{\}\)/);
assert.match(controller,/setHomepageMode\('basic'\)/);
assert.match(controller,/setHomepageMode\('advanced'/);
assert.match(controller,/if \(input\.value\.trim\(\) && homepageMode === 'basic'\)/,
 'A non-empty search must reveal the filtered catalogue.');
assert.match(controller,/setHomepageMode\('advanced', \{ scrollToCatalogue: true \}\)/,
 'Intent cards must reveal and navigate to their matching catalogue results.');

assert.match(controller,/advancedSections\.forEach/);
assert.match(controller,/basicOnlyElements\.forEach/);
assert.match(controller,/advancedMoreButton\?\.addEventListener/);
assert.match(controller,/settingsMenu\.open = true/,'The Basic prompt opens Settings rather than changing the level directly.');
assert.match(controller,/settingsMenu\.open = false/,'Selecting a level closes the Settings panel.');

assert.equal(categories.length,6);
assert.equal(experiences.length,54);
assert.equal(new Set(experiences.map(item=>item.id)).size,54);
console.log('Homepage disclosure contracts passed: Basic by default, full catalogue reveal paths, six categories, 54 active experience IDs and six native expandable workshops.');
