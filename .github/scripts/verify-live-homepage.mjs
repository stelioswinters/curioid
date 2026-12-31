#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const [htmlPath, markerPath, expectedCommit, verificationMode = 'build'] = process.argv.slice(2);
if (!htmlPath || !markerPath || !expectedCommit || !['build', '--live'].includes(verificationMode)) {
  throw new Error('Usage: verify-live-homepage.mjs <homepage.html> <release-marker.json> <expected-commit> [--live]');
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
  ['personal website destination remains https://swinters.pages.dev/', (() => {
    const tag = html.match(/<a\b[^>]*class=["'][^"']*sidebar-personal-link[^"']*["'][^>]*>/i)?.[0] || '';
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1] || '';
    const target = tag.match(/\btarget=["']([^"']+)["']/i)?.[1] || '';
    const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1] || '';
    return href === 'https://swinters.pages.dev/' && target === '_blank' &&
      rel.split(/\s+/).includes('noopener') && rel.split(/\s+/).includes('noreferrer');
  })()],
  ['Latest Updates homepage section', html.includes('Latest Updates')],
  ['main-page INTENT section follows FEATURED', (() => {
    const featured = html.indexOf('id="featured-track"');
    const intent = html.indexOf('<section class="main-intent-section"');
    return featured >= 0 && intent > featured;
  })()],
  ['versioned homepage interaction script', /homepage-refinement\.js\?v=/.test(html)],

];
const personalLinkTag = html.match(/<a\b[^>]*class=["'][^"']*sidebar-personal-link[^"']*["'][^>]*>[\s\S]*?<\/a>/i)?.[0] || '';
const personalLinkLabel = personalLinkTag
  .replace(/<span\b[^>]*aria-hidden=["']true["'][^>]*>[\s\S]*?<\/span>/gi, '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim();
checks.push(['creator sidebar label is exactly Visit the Creator.', personalLinkLabel === 'Visit the Creator.']);

const wordmarkWrapper = html.match(/<div\b(?=[^>]*class=["'][^"']*\btopbar-identity\b[^"']*["'])[^>]*>[\s\S]*?<\/div>/i)?.[0] || '';
const wordmarkAnchor = wordmarkWrapper.match(/<a\b(?=[^>]*class=["'][^"']*\btopbar-identity-link\b[^"']*["'])[^>]*>[\s\S]*?<\/a>/i)?.[0] || '';
const wordmarkText = wordmarkAnchor.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const broadWordmarkAnchor = [...html.matchAll(/<a\b[^>]*\bclass=["']([^"']*)["'][^>]*>/gi)]
  .some(match => match[1].split(/\s+/).includes('topbar-identity'));
checks.push(['only the CURIOID word is inside the homepage link', Boolean(wordmarkWrapper && wordmarkAnchor && wordmarkText === 'CURIOID' && !broadWordmarkAnchor)]);

const sidebarBrandWrapper = html.match(/<div\b(?=[^>]*class=["'][^"']*\bsidebar-brand\b[^"']*["'])[^>]*>[\s\S]*?<\/div>/i)?.[0] || '';
const sidebarBrandAnchor = sidebarBrandWrapper.match(/<a\b(?=[^>]*class=["'][^"']*\bsidebar-brand-link\b[^"']*["'])[^>]*>[\s\S]*?<\/a>/i)?.[0] || '';
const sidebarBrandText = sidebarBrandAnchor
  .replace(/<[^>]*>/g, '')
  .replace(/&nbsp;|&#160;|&#xA0;/gi, '')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, '')
  .trim();
const sidebarBrandHref = sidebarBrandAnchor.match(/\bhref=["']([^"']+)["']/i)?.[1] || '';
let sidebarBrandPath = '';
try { sidebarBrandPath = new URL(sidebarBrandHref, 'https://stelioswinters.com').pathname.replace(/\/+$/, ''); } catch {}
const sidebarBroadAnchor = [...html.matchAll(/<a\b[^>]*\bclass=["']([^"']*)["'][^>]*>/gi)]
  .some(match => match[1].split(/\s+/).includes('sidebar-brand'));
const sidebarLogo = sidebarBrandWrapper.match(/<img\b[^>]*>/i)?.[0] || '';
const sidebarImageOutsideLink = Boolean(sidebarLogo && sidebarBrandAnchor && !/<img\b/i.test(sidebarBrandAnchor));
checks.push(['only the CURIOID. word is inside the sidebar homepage link', Boolean(
  sidebarBrandWrapper && sidebarBrandAnchor && sidebarBrandText === 'CURIOID.' &&
  ['', '/curioid'].includes(sidebarBrandPath) && !sidebarBroadAnchor && sidebarImageOutsideLink
)]);

if (verificationMode === 'build') {
  const outputDirectory = path.dirname(htmlPath);
  for (const asset of ['speculationrules.json', 'curioid/speculationrules.json']) {
    const assetPath = path.join(outputDirectory, asset);
    checks.push(['generated ' + asset, fs.existsSync(assetPath) && fs.statSync(assetPath).size > 0]);
  }
  const cssHref = html.match(/<link\b[^>]*href=["']([^"']*homepage-refinement\.css(?:\?[^"']*)?)["'][^>]*>/i)?.[1] || '';
  const cssFile = cssHref ? path.join(outputDirectory, cssHref.replace(/^\/+/, '').replace(/^curioid\//, '').split('?')[0]) : '';
  const targetCss = cssFile && fs.existsSync(cssFile) ? fs.readFileSync(cssFile, 'utf8') : '';
  checks.push(['content-sized CURIOID wordmark click target CSS', targetCss.includes('CURIOID_HEADER_WORDMARK_LINK_TARGET_V1') &&
    targetCss.includes('CURIOID_SIDEBAR_BRAND_WORD_ONLY_V1') &&
    targetCss.includes('.topbar-identity-link') && targetCss.includes('.sidebar-brand-link') &&
    targetCss.includes('flex:0 0 auto!important')]);
}

for (const [label, passed] of checks) console.log((passed ? 'PASS ' : 'FAIL ') + label);
const failures = checks.filter(([, passed]) => !passed);
if (failures.length) {
  throw new Error('Homepage is missing required production items: ' + failures.map(([label]) => label).join(', '));
}
console.log('CURIOID homepage verified for commit ' + marker.commit + ' and version ' + marker.version + '.');
