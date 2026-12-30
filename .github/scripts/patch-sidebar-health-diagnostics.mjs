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

// Remove a prior injected block before rebuilding it. This makes the patch safe
// in both source and compiled-output stages, even when later QOL transforms
// have reintroduced legacy category checks.
const markerStart = health.indexOf('/* ' + marker + ' */');
if (markerStart >= 0) {
  const stableAnchor = health.indexOf("await run('Positive tabindex sequence', () => {", markerStart);
  if (stableAnchor < 0) throw new Error('Existing sidebar diagnostics block has no stable reinsertion anchor.');
  const lineStart = health.lastIndexOf('\\n', markerStart) + 1;
  health = health.slice(0, lineStart) + '      ' + health.slice(stableAnchor);
}

function removeOptionalCheck(label) {
  const pattern = new RegExp(
    "      await run\\('" + label + "', \\(\\) => \\{[\\s\\S]*?\\n      \\}, '(?:Catalogue|Navigation)'\\);",
    'g'
  );
  const matches = [...health.matchAll(pattern)];
  if (matches.length > 1) {
    throw new Error(label + ': expected at most one legacy check, found ' + matches.length);
  }
  if (matches.length === 1) health = health.replace(pattern, '');
}

for (const label of [
  'Intent category coverage',
  'Sidebar category destination coverage',
  'Sidebar scroll synchronization',
]) removeOptionalCheck(label);

// Older Health Check builds may still contain the retired selectors in
// secondary checks. Repoint those selectors to the current single-sidebar UI.
health = health
  .replaceAll('.intent-grid [data-intent-category="listen"]',
    '.sidebar-categories .sidebar-category-button[data-intent-category="listen"]')
  .replaceAll('.intent-grid [data-intent-category]',
    '.sidebar-categories .sidebar-category-button[data-intent-category]')
  .replaceAll('.sidebar-categories a[href^="#category-"]',
    '.sidebar-categories .sidebar-category-button[data-intent-category]');

// Inject current checks at a stable accessibility-check anchor. This anchor is
// inserted by enhance-health-check.mjs and does not depend on old category code.
const anchor = "      await run('Positive tabindex sequence', () => {";
if (health.split(anchor).length !== 2) {
  throw new Error('Stable Health Check insertion anchor must be unique; found ' + (health.split(anchor).length - 1));
}
const checks = [
  "      /* " + marker + " */",
  "      await run('Intent category coverage', () => {",
  "        const buttons = [...document.querySelectorAll('.sidebar-categories .sidebar-category-button[data-intent-category]')];",
  "        const expected = ['play','create','listen','read','work','experiment'];",
  "        const ids = buttons.map(button => button.dataset.intentCategory);",
  "        const missing = expected.filter(id => !ids.includes(id));",
  "        const empty = buttons.filter(button => Number(button.querySelector('.intent-card-count')?.textContent || 0) === 0).map(button => button.dataset.intentCategory);",
  "        const counts = buttons.map(button => button.dataset.intentCategory + ':' + (button.querySelector('.intent-card-count')?.textContent?.trim() || 'missing'));",
  "        const ok = buttons.length === 6 && missing.length === 0 && empty.length === 0 && new Set(ids).size === 6;",
  "        return { ok, warning: !ok, detail: buttons.length + ' sidebar intent button(s); ' + counts.join(' · ') + '; missing=' + (missing.join(', ') || 'none') + '; empty=' + (empty.join(', ') || 'none') + '. Cross-list placements are counted independently.' };",
  "      }, 'Catalogue');",
  "      await run('Sidebar discovery destination coverage', () => {",
  "        const nav = document.querySelector('.sidebar-categories');",
  "        const buttons = [...(nav?.querySelectorAll('.sidebar-category-button[data-intent-category]') || [])];",
  "        const search = document.querySelector('#intent-app-search');",
  "        const results = document.querySelector('#intent-search-results');",
  "        const expected = ['play','create','listen','read','work','experiment'];",
  "        const ids = buttons.map(button => button.dataset.intentCategory);",
  "        const ok = Boolean(nav && search instanceof HTMLInputElement && search.getAttribute('autocomplete') === 'off' && search.getAttribute('aria-controls') === 'intent-search-results' && !search.hasAttribute('aria-expanded') && results && results.id === search.getAttribute('aria-controls') && buttons.length === 6 && ids.every((id,index) => id === expected[index]));",
  "        return { ok, warning: !ok, detail: buttons.length + ' sidebar category button(s); search=' + Boolean(search) + '; autocomplete=' + (search?.getAttribute('autocomplete') || 'missing') + '; shared results host=' + Boolean(results) + '; valid six-category order=' + ok + '. Category buttons filter this one results surface; they do not navigate to removed anchor sections.' };",
  "      }, 'Navigation');",
  "      await run('Sidebar intent state and results synchronization', () => {",
  "        const nav = document.querySelector('.sidebar-categories');",
  "        const buttons = [...(nav?.querySelectorAll('.sidebar-category-button[data-intent-category]') || [])];",
  "        const results = document.querySelector('#intent-search-results');",
  "        const pressed = buttons.filter(button => button.getAttribute('aria-pressed') === 'true');",
  "        const malformed = buttons.filter(button => !['true','false'].includes(button.getAttribute('aria-pressed')));",
  "        const ok = Boolean(nav && results && buttons.length === 6 && pressed.length <= 1 && malformed.length === 0);",
  "        return { ok, warning: !ok, detail: buttons.length + ' sidebar intent control(s); ' + pressed.length + ' selected; ' + malformed.length + ' missing valid aria-pressed state; result panel=' + Boolean(results) + '. The current design filters one results panel and does not use anchor scrollspy.' };",
  "      }, 'Navigation');",
  ""
].join('\n');
health = health.replace(anchor, checks + anchor);

if (!health.includes(marker) ||
    !health.includes('Sidebar intent state and results synchronization') ||
    health.includes('__CURIOID_NAV_SCROLLSPY__') ||
    health.includes('.sidebar-categories a[href^="#category-"]')) {
  throw new Error('Updated sidebar Health Check checks did not verify.');
}
fs.writeFileSync(healthPath, health, 'utf8');
console.log('Health Check now validates the six sidebar buttons, shared search/results relationship and aria-pressed state; legacy category checks are removed only when present.');
