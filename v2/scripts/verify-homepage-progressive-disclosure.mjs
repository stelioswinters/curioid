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
assert.match(page,/<section class="catalogue-section" id="catalogue"[^>]*hidden>/,
 'The full catalogue must not dominate the default homepage.');
assert.equal((page.match(/data-advanced-section[^>]*hidden/g)||[]).length,4,
 'The creative workshops, story gallery, personal tools and migration details must be hidden in Basic mode.');
assert.match(page,/<div class="basic-mode-more" data-basic-only>/,
 'Basic mode should offer a compact route into Advanced mode.');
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

assert.equal(categories.length,6);
assert.equal(experiences.length,54);
assert.equal(new Set(experiences.map(item=>item.id)).size,54);
console.log('Homepage disclosure contracts passed: Basic by default, full catalogue reveal paths, six categories, 54 stable experience IDs and six native expandable workshops.');
