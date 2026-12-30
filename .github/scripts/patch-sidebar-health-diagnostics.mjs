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
  'Interactive target size candidates',
]) removeOptionalCheck(label);
health = health.replace('/* ' + marker + ' */', '');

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
    !health.includes('Sidebar intent state and results synchronization') ||
    health.includes('__CURIOID_NAV_SCROLLSPY__') ||
    health.includes('.sidebar-categories a[href^="#category-"]')) {
  throw new Error('Updated sidebar Health Check checks did not verify.');
}
fs.writeFileSync(healthPath, health, 'utf8');
console.log('Health Check now validates the six sidebar buttons, shared search/results relationship and aria-pressed state; legacy category checks are removed only when present.');
