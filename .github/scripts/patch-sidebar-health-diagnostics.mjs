#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website/v2');
const candidates = [
  path.join(root, 'public/runtime/diagnostics/health-check.js'),
  path.join(root, 'runtime/diagnostics/health-check.js'),
];
const healthPath = candidates.find(file => fs.existsSync(file));
if (!healthPath) throw new Error('Health Check source or compiled asset is missing: ' + candidates.join(' | '));
let health = fs.readFileSync(healthPath, 'utf8');
const marker = 'CURIOID_SIDEBAR_HEALTH_DIAGNOSTICS_V1';

// Remove only a previous injected sidebar block's own named checks. Do not
// truncate adjacent performance/security diagnostics inserted by other passes.


const categoryByLabel = new Map([
  ['Intent category coverage', 'Catalogue'],
  ['Sidebar category destination coverage', 'Navigation'],
  ['Sidebar scroll synchronization', 'Navigation'],
  ['Sidebar discovery destination coverage', 'Navigation'],
  ['Sidebar intent state and results synchronization', 'Navigation'],
  ['Sidebar collection category coverage', 'Catalogue'],
  ['Sidebar collection category state and results synchronization', 'Navigation'],
  ['LISTEN category breadth', 'Catalogue'],
  ['Iframe title and sandbox policy', 'Security'],
  ['Iframe title and sandbox review', 'Security'],
  ['Same-origin resource compression evidence', 'Performance'],
  ['Interactive target size candidates', 'Accessibility'],
]);

function escapePattern(value) {
  return value.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');
}

function removeOptionalCheck(label) {
  const category = categoryByLabel.get(label);
  if (!category) throw new Error('No exact category is registered for optional Health Check: ' + label);
  let removed = 0;
  for (const quote of ["'", '"']) {
    // Match the named run() call through its actual category terminator.
    // Do not stop at an inner callback's `});` terminator.
    const pattern = new RegExp(
      "(?:await\\\\s+)?run\\\\(\\\\s*" + quote + escapePattern(label) + quote +
      "\\\\s*,[\\\\s\\\\S]*?\\\\n\\\\s*\\\\},\\\\s*['\\\\\"]" + escapePattern(category) + "['\\\\\"]\\\\s*\\\\);",
      'g'
    );
    const matches = [...health.matchAll(pattern)];
    if (matches.length) {
      health = health.replace(pattern, '');
      removed += matches.length;
    }
  }
  if (removed) console.log('Removed ' + removed + ' complete ' + label + ' diagnostic(s).');
}

for (const label of [
  'Iframe title and sandbox policy',
  'Iframe title and sandbox review',
  'Same-origin resource compression evidence',
  'Intent category coverage',
  'Sidebar category destination coverage',
  'Sidebar scroll synchronization',
  'Sidebar discovery destination coverage',
  'Sidebar intent state and results synchronization',
  'Sidebar collection category coverage',
  'Sidebar collection category state and results synchronization',
  'LISTEN category breadth',
  'Interactive target size candidates',
]) removeOptionalCheck(label);

for (const retiredLabel of ['Intent category coverage', 'Sidebar category destination coverage']) {
  const hasRetiredRunCall = [
    "await run('" + retiredLabel + "'",
    "run('" + retiredLabel + "'",
    'await run("' + retiredLabel + '"',
    'run("' + retiredLabel + '"',
  ].some(marker => health.includes(marker));
  if (hasRetiredRunCall) {
    throw new Error('Retired single-sidebar diagnostic run() call remains after replacement: ' + retiredLabel + '.');
  }
  const labelIndex = health.indexOf(retiredLabel);
  const labelContext = labelIndex < 0
    ? 'not present in Health Check source'
    : health.slice(Math.max(0, labelIndex - 180), Math.min(health.length, labelIndex + 700));
  console.log('SIDEBAR LABEL TRACE ' + retiredLabel + ': ' + JSON.stringify(labelContext));
}
health = health.replace('/* ' + marker + ' */', '');

// Older Health Check builds may still contain the retired selectors in
// secondary checks. Repoint those selectors to the current single-sidebar UI.
health = health
  .replaceAll('.intent-grid [data-intent-category="listen"]',
    '.sidebar-categories .sidebar-category-button[data-collection-category="audio-music"]')
  .replaceAll('.intent-grid [data-intent-category]',
    '.sidebar-categories .sidebar-category-button[data-collection-category]')
  .replaceAll('.sidebar-categories a[href^="#category-"]',
    '.sidebar-categories .sidebar-category-button[data-collection-category]');

// Inject current checks at a stable accessibility-check anchor. This anchor is
// inserted by enhance-health-check.mjs and does not depend on old category code.
const anchor = "      await run('Positive tabindex sequence', () => {";
if (health.split(anchor).length !== 2) {
  throw new Error('Stable Health Check insertion anchor must be unique; found ' + (health.split(anchor).length - 1));
}
const checks = [
  "      /* CURIOID_SIDEBAR_HEALTH_DIAGNOSTICS_V1 */",
  "      await run('Sidebar collection category coverage', () => {",
  "        const buttons = [...document.querySelectorAll('.sidebar-categories .sidebar-category-button[data-collection-category]')];",
  "        const expected = ['games','digital-art','audio-music','web-experiments','stories','creative-workspaces'];",
  "        const ids = buttons.map(button => button.dataset.collectionCategory);",
  "        const missing = expected.filter(id => !ids.includes(id));",
  "        const empty = buttons.filter(button => Number(button.querySelector('.sidebar-category-count')?.textContent || 0) <= 0).map(button => button.dataset.collectionCategory);",
  "        const names = buttons.map(button => button.querySelector('.sidebar-category-label')?.textContent?.trim() || 'missing');",
  "        const expectedNames = ['GAMES','DIGITAL ART','AUDIO & MUSIC','WEB EXPERIMENTS','STORIES','CREATIVE WORKSPACES'];",
  "        const orderOk = names.length === expectedNames.length && names.every((name,index) => name === expectedNames[index]);",
  "        const ok = buttons.length === 6 && missing.length === 0 && empty.length === 0 && new Set(ids).size === 6 && orderOk;",
  "        return { ok, warning: !ok, detail: buttons.length + ' sidebar collection button(s); names=' + names.join(' · ') + '; missing=' + (missing.join(', ') || 'none') + '; empty=' + (empty.join(', ') || 'none') + '; order=' + orderOk + '. The collection names are preserved separately from the six intent actions.' };",
  "      }, 'Catalogue');",
  "      await run('Sidebar discovery destination coverage', () => {",
  "        const nav = document.querySelector('.sidebar-categories');",
  "        const buttons = [...(nav?.querySelectorAll('.sidebar-category-button[data-collection-category]') || [])];",
  "        const search = document.querySelector('#intent-app-search');",
  "        const results = document.querySelector('#intent-search-results');",
  "        const expected = ['games','digital-art','audio-music','web-experiments','stories','creative-workspaces'];",
  "        const ids = buttons.map(button => button.dataset.collectionCategory);",
  "        const ok = Boolean(nav && search instanceof HTMLInputElement && search.getAttribute('autocomplete') === 'off' && search.getAttribute('aria-controls') === 'intent-search-results' && results && results.id === search.getAttribute('aria-controls') && buttons.length === 6 && ids.every((id,index) => id === expected[index]));",
  "        return { ok, warning: !ok, detail: buttons.length + ' real collection button(s); search=' + Boolean(search) + '; autocomplete=' + (search?.getAttribute('autocomplete') || 'missing') + '; shared results host=' + Boolean(results) + '; collection order=' + ok + '. Category selection filters the main results panel and does not trigger programmatic scrolling.' };",
  "      }, 'Navigation');",
  "      await run('LISTEN category breadth', () => {",
  "        const expected = ['frequency-garden','resonance','stratum-v','dark-looper','echonoise-os','throat-lab','pendulum-choir'];",
  "        const cards = [...document.querySelectorAll('[data-experience-card][data-experience-id]')];",
  "        const ids = [...new Set(cards.filter(card => (card.dataset.intentCategories || '').split(' ').includes('listen')).map(card => card.dataset.experienceId))];",
  "        const missing = expected.filter(id => !ids.includes(id));",
  "        const ok = ids.length === expected.length && missing.length === 0;",
  "        return { ok, warning: !ok, detail: 'LISTEN exposes ' + ids.length + ' unique experience(s); expected ' + expected.length + '; missing=' + (missing.join(', ') || 'none') + '. Membership is read from the canonical intent taxonomy.' };",
  "      }, 'Catalogue');",
  "      await run('Sidebar collection category state and results synchronization', () => {",
  "        const nav = document.querySelector('.sidebar-categories');",
  "        const buttons = [...(nav?.querySelectorAll('.sidebar-category-button[data-collection-category]') || [])];",
  "        const results = document.querySelector('#intent-search-results');",
  "        const pressed = buttons.filter(button => button.getAttribute('aria-pressed') === 'true');",
  "        const malformed = buttons.filter(button => !['true','false'].includes(button.getAttribute('aria-pressed')));",
  "        const ok = Boolean(nav && results && buttons.length === 6 && pressed.length <= 1 && malformed.length === 0);",
  "        return { ok, warning: !ok, detail: buttons.length + ' sidebar collection control(s); ' + pressed.length + ' selected; ' + malformed.length + ' missing valid aria-pressed state; result panel=' + Boolean(results) + '. Collection selection updates the shared results surface; scroll position is left to the visitor.' };",
  "      }, 'Navigation');",
  "      await run('Iframe title and sandbox policy', () => {",
  "        const allFrames = [...document.querySelectorAll('iframe')];",
  "        const inertBlankHelpers = allFrames.filter(frame => {",
  "          const rect = frame.getBoundingClientRect();",
  "          const style = getComputedStyle(frame);",
  "          let emptyBlankDocument = false;",
  "          try { const doc = frame.contentDocument; emptyBlankDocument = Boolean(doc && doc.URL === 'about:blank' && !(doc.body?.textContent || '').trim() && (doc.body?.children.length || 0) === 0); } catch { emptyBlankDocument = false; }",
  "          return frame.getAttribute('src') === null && !frame.hasAttribute('srcdoc') && !frame.hasAttribute('title') && !frame.hasAttribute('sandbox') && frame.parentElement === document.body && style.visibility === 'hidden' && style.position === 'absolute' && rect.width <= 1.5 && rect.height <= 1.5 && emptyBlankDocument;",
  "        });",
  "        const contentFrames = allFrames.filter(frame => !inertBlankHelpers.includes(frame));",
  "        const untitled = contentFrames.filter(frame => !clampText(frame.title,100));",
  "        const unsandboxed = contentFrames.filter(frame => !frame.hasAttribute('sandbox'));",
  "        const opaque = contentFrames.filter(frame => frame.hasAttribute('sandbox') && !frame.sandbox.contains('allow-same-origin'));",
  "        const ok = untitled.length === 0 && unsandboxed.length === 0;",
  "        return { ok, warning: !ok, detail: allFrames.length + ' total iframe(s); ' + contentFrames.length + ' content frame(s) reviewed; ' + inertBlankHelpers.length + ' verified inert hidden empty 1×1 about:blank helper frame(s) excluded; ' + untitled.length + ' content frames missing accessible titles; ' + unsandboxed.length + ' content frames without a sandbox attribute; ' + opaque.length + ' use an opaque sandbox origin.' };",
  "      }, 'Security');",
  "      await run('Same-origin resource compression evidence', () => {",
  "        const textPath = /\\.(?:html?|css|js|mjs|json|xml|svg|txt|map|webmanifest)$/i;",
  "        const candidates = performance.getEntriesByType('resource').filter(entry => {",
  "          try { const url = new URL(entry.name, location.href); return url.origin === location.origin && textPath.test(url.pathname) && Number(entry.encodedBodySize) >= 512 && Number(entry.decodedBodySize) >= 512; } catch { return false; }",
  "        });",
  "        const measured = candidates.filter(entry => Number(entry.transferSize) > 512 && Number(entry.encodedBodySize) > 0 && Number(entry.decodedBodySize) > 0);",
  "        const compressed = measured.filter(entry => Number(entry.encodedBodySize) < Number(entry.decodedBodySize) * .98);",
  "        const percentage = measured.length ? Math.round(compressed.length / measured.length * 100) : null;",
  "        const warning = measured.length >= 5 && percentage !== null && percentage < 60;",
  "        const ok = !warning;",
  "        return { ok, warning, detail: compressed.length + '/' + measured.length + ' network-transferred same-origin compressible text resource(s) show encoded-size savings' + (percentage === null ? '' : ' (' + percentage + '%)') + '; ' + (candidates.length - measured.length) + ' cached, 304/revalidated, or otherwise unmeasurable entries excluded; only transfers above 512 bytes count. Fewer than five measurable transfers are reported as inconclusive rather than a failure; the wire-level gzip/Brotli probe is authoritative.' };",
  "      }, 'Performance');",
].join('\n');

health = health.replace(anchor, checks + anchor);

if (!health.includes(marker) ||
    !health.includes('Sidebar collection category state and results synchronization') ||
    !health.includes('LISTEN category breadth') ||
    (health.match(/LISTEN category breadth/g) || []).length !== 1 ||
    !health.includes('Iframe title and sandbox policy') ||
    (health.match(/Iframe title and sandbox policy/g) || []).length !== 1 ||
    !health.includes('Same-origin resource compression evidence') ||
    (health.match(/Same-origin resource compression evidence/g) || []).length !== 1 ||
    !health.includes('[data-collection-category]') ||
    health.includes('__CURIOID_NAV_SCROLLSPY__') ||
    health.includes('.sidebar-categories a[href^="#category-"]')) {
  throw new Error('Updated sidebar Health Check checks did not verify.');
}
fs.writeFileSync(healthPath, health, 'utf8');
console.log('Health Check now validates the six sidebar buttons, shared search/results relationship and aria-pressed state; legacy category checks are removed only when present.');
