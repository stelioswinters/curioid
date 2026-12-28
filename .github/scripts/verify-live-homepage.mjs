#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

const [htmlPath, markerPath, expectedCommit] = process.argv.slice(2);
if (!htmlPath || !markerPath || !expectedCommit) {
  throw new Error('Usage: verify-live-homepage.mjs <homepage.html> <release-marker.json> <expected-commit>');
}
const html = fs.readFileSync(htmlPath, 'utf8');
const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
assert.equal(marker.site, 'CURIOID', 'Release marker site name is invalid.');
assert.equal(marker.commit, expectedCommit, 'Release marker does not identify this exact commit.');
assert.equal(marker.branch, 'main', 'Release marker is not from main.');
assert.equal(marker.environment, 'production', 'Release marker is not stamped as production.');
assert.match(marker.version, /^\d+\.\d+\.\d+$/, 'Release marker version is invalid.');


const allShortcutMatch = html.match(/<button\b(?=[^>]*\bid=["']all-experiences["'])[^>]*>([\s\S]*?)<\/button>/i);
const allShortcutLabel = (allShortcutMatch?.[1] || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim();
const allButtonAttributes = allShortcutMatch?.[0] || '';
const allTargetId = allButtonAttributes.match(/\baria-controls=["']([^"']+)["']/i)?.[1] || '';
const catalogueTargetExists = /<[^>]*\bid=["']catalogue["'][^>]*>/i.test(html);
const allShortcutConnected = allTargetId === 'catalogue' && catalogueTargetExists;
const randomShortcutMatch = html.match(/<button\b(?=[^>]*\bid=["']random-experience["'])[^>]*>[\s\S]*?<\/button>/i);
const settingsShortcutMatch = html.match(/<[^>]*\bid=["']homepage-settings["'][^>]*>/i);
const shortcutOrderIsValid = Boolean(randomShortcutMatch && allShortcutMatch && settingsShortcutMatch
  && randomShortcutMatch.index < allShortcutMatch.index
  && /^\s*$/.test(html.slice(randomShortcutMatch.index + randomShortcutMatch[0].length, allShortcutMatch.index))
  && allShortcutMatch.index < settingsShortcutMatch.index);

const checks = [
  ['RANDOM control', /id=["']random-experience["']/.test(html)],
  ['ALL experiences shortcut', Boolean(allShortcutMatch)],
  ['ALL shortcut visible label is exactly ALL', /^ALL$/i.test(allShortcutLabel)],
  ['ALL shortcut is programmatically connected to the catalogue', allShortcutConnected],
  ['ALL shortcut ordered after RANDOM and before Settings', shortcutOrderIsValid],
  ['Basic/Expert switch', /id=["']homepage-settings-mode-toggle["']/.test(html)],
  ['Expert Site Control Panel entry', /id=["']open-site-control["']/.test(html)],
  ['lazy Control Panel bootstrap', html.includes('CURIOID_LAZY_CONTROL_PANEL_LOADER_V1')],
  ['personal website sidebar link', /class=["'][^"']*sidebar-personal-link/.test(html)],
  ['personal website destination', (() => {
    const tag = html.match(/<a\b[^>]*class=["'][^"']*sidebar-personal-link[^"']*["'][^>]*>/i)?.[0] || '';
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1] || '';
    try {
      const target = new URL(href);
      const path = target.pathname.toLowerCase();
      return target.protocol === 'https:' && target.origin !== new URL('https://stelioswinters.com/curioid/').origin ||
        (target.protocol === 'https:' && path !== '/curioid' && !path.startsWith('/curioid/'));
    } catch { return false; }
  })()],
  ['Latest Updates homepage section', html.includes('Latest Updates')],
  ['versioned homepage interaction script', /homepage-refinement\.js\?v=/.test(html)],

];
const linkCount = (html.match(/sidebar-personal-link/g) || []).length;
checks.push(['exactly one personal website link', linkCount === 1]);
for (const [label, passed] of checks) console.log((passed ? 'PASS ' : 'FAIL ') + label);
const failures = checks.filter(([, passed]) => !passed);
if (failures.length) {
  throw new Error('Homepage is missing required production items: ' + failures.map(([label]) => label).join(', '));
}
console.log('CURIOID homepage verified for commit ' + marker.commit + ' and version ' + marker.version + '.');
