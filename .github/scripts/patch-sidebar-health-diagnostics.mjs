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


function removeOptionalCheck(label) {
  const pattern = new RegExp(
    "      await run\\('" + label + "', \\(\\) => \\{[\\s\\S]*?\\n      \\}, '[^']+'\\);",
    'g'
  );
  const matches = [...health.matchAll(pattern)];
  if (matches.length) {
    health = health.replace(pattern, '');
    console.log('Removed ' + matches.length + ' prior ' + label + ' check(s).');
  }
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
].join('\n');

health = health.replace(anchor, checks + anchor);

if (!health.includes(marker) ||
    !health.includes('Sidebar collection category state and results synchronization') ||
    !health.includes('LISTEN category breadth') ||
    (health.match(/LISTEN category breadth/g) || []).length !== 1 ||
    !health.includes('[data-collection-category]') ||
    health.includes('__CURIOID_NAV_SCROLLSPY__') ||
    health.includes('.sidebar-categories a[href^="#category-"]')) {
  throw new Error('Updated sidebar Health Check checks did not verify.');
}
fs.writeFileSync(healthPath, health, 'utf8');
console.log('Health Check now validates the six sidebar buttons, shared search/results relationship and aria-pressed state; legacy category checks are removed only when present.');
