#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const sourceRoot = path.resolve(process.argv[2] || 'website');
const skipped = new Set(['.git', 'node_modules', 'dist', '.astro']);
const files = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skipped.has(entry.name)) await walk(path.join(directory, entry.name));
    } else {
      files.push(path.join(directory, entry.name));
    }
  }
}

await walk(sourceRoot);

const cssFiles = files.filter((file) => ['curioid-ui-foundation.css', 'curioid-page-content-fit.css'].includes(path.basename(file)));
assert.ok(cssFiles.some((file) => path.basename(file) === 'curioid-ui-foundation.css'), 'Shared UI foundation stylesheet was not found.');
assert.ok(cssFiles.some((file) => path.basename(file) === 'curioid-page-content-fit.css'), 'Shared page-fit stylesheet was not found.');

const changedCss = new Map();
const oldBlobPins = new Map();

function gitBlobSha(bytes) {
  const header = Buffer.from('blob ' + bytes.length + String.fromCharCode(0));
  return createHash('sha1').update(header).update(bytes).digest('hex');
}
function sri(algorithm, bytes) {
  return algorithm + '-' + createHash(algorithm).update(bytes).digest('base64');
}
function registerCssChange(file, beforeText, afterText) {
  const beforeBytes = Buffer.from(beforeText, 'utf8');
  const afterBytes = Buffer.from(afterText, 'utf8');
  oldBlobPins.set(gitBlobSha(beforeBytes), gitBlobSha(afterBytes));
  changedCss.set(path.resolve(file), afterBytes);
}

for (const file of cssFiles) {
  const name = path.basename(file);
  const original = await readFile(file, 'utf8');
  let updated = original;

  if (name === 'curioid-ui-foundation.css') {
    const universal = /:where\(body\s*\*\)\s*\{\s*overflow-wrap\s*:\s*anywhere\s*!important\s*;\s*word-break\s*:\s*normal\s*!important\s*;\s*\}/g;
    const matches = [...updated.matchAll(universal)];
    if (matches.length) {
      const replacement = [
        ':where(body h1, body h2, body h3, body h4, body h5, body h6, body p, body li, body dt, body dd, body label, body legend, body summary, body figcaption, body blockquote, body a, body button, body [role="button"], body output, body .description, body .help, body .status, body .message, body .readout, body .notice, body .toast, body .eyebrow, body .meta) {',
        '  overflow-wrap: break-word !important;',
        '  word-break: normal !important;',
        '}',
        ':where(body .filename, body .url, body .path, body .identifier, body [data-allow-character-wrap]) {',
        '  overflow-wrap: anywhere !important;',
        '  word-break: normal !important;',
        '}',
      ].join(String.fromCharCode(10));
      updated = updated.replace(universal, replacement);
      assert.ok(!/:where\(body\s*\*\)\s*\{\s*overflow-wrap\s*:\s*anywhere/i.test(updated), 'Universal character wrapping still exists in ' + file);
    }
  }

  if (name === 'curioid-page-content-fit.css') {
    const sharedTextSelector = /:where\(([^{}]+)\)\s*\{\s*min-width\s*:\s*0\s*;\s*overflow-wrap\s*:\s*anywhere\s*;\s*word-break\s*:\s*normal\s*;\s*\}/g;
    let converted = 0;
    updated = updated.replace(sharedTextSelector, (_whole, selectorList) => {
      const selectors = selectorList.split(',').map((item) => item.trim()).filter(Boolean);
      const identifierSelectors = selectors.filter((item) => ['.filename', '.url', '.path', '.identifier'].includes(item));
      const readableSelectors = selectors.filter((item) => !['.filename', '.url', '.path', '.identifier'].includes(item));
      if (!readableSelectors.length) return _whole;
      converted += 1;
      const rules = [
        ':where(' + readableSelectors.join(',') + '){overflow-wrap:break-word;word-break:normal;}',
      ];
      if (identifierSelectors.length) {
        rules.push(':where(' + identifierSelectors.join(',') + '){min-width:0;overflow-wrap:anywhere;word-break:normal;}');
      }
      return rules.join(String.fromCharCode(10));
    });
    assert.ok(converted > 0, 'Shared text selector was not narrowed in ' + file);

    updated = updated
      .replace(':where(button,[role="button"]){min-inline-size:0;overflow-wrap:anywhere;}', ':where(button,[role="button"]){min-inline-size:min-content;overflow-wrap:break-word;}')
      .replace(':where(button,[role="button"]){min-inline-size:0;overflow-wrap:anywhere}', ':where(button,[role="button"]){min-inline-size:0;overflow-wrap:break-word}');
    if (!updated.includes(':where(.filename,.url,.path,.identifier)')) {
      updated += String.fromCharCode(10) + ':where(.filename,.url,.path,.identifier){min-width:0;overflow-wrap:anywhere;word-break:normal;}' + String.fromCharCode(10);
    }
  }

  if (updated !== original) {
    await writeFile(file, updated, 'utf8');
    registerCssChange(file, original, updated);
    console.log('Corrected shared text wrapping: ' + path.relative(sourceRoot, file));
  }
}

assert.ok([...changedCss.keys()].some((file) => path.basename(file) === 'curioid-ui-foundation.css'), 'Foundation stylesheet was not changed.');
assert.ok([...changedCss.keys()].some((file) => path.basename(file) === 'curioid-page-content-fit.css'), 'Page-fit stylesheet was not changed.');

// Narrow the second shared text-flow rule in the Astro site and the
// common copy styles used by Creative Workspaces and Visitor Toolbox.
const responsiveSource = path.join(sourceRoot, 'v2/src/styles/tokens-responsive.css');
let responsiveTextCss = await readFile(responsiveSource, 'utf8');
const beforeResponsive = responsiveTextCss;
responsiveTextCss = responsiveTextCss
  .replaceAll('overflow-wrap:anywhere;word-break:normal;', 'overflow-wrap:break-word;word-break:normal;')
  .replaceAll('overflow-wrap:anywhere;word-break:normal;text-wrap:pretty;', 'overflow-wrap:break-word;word-break:normal;text-wrap:pretty;');

const textSelectorRule = /:where\(([^{}]+)\)\{([^{}]*overflow-wrap:break-word;word-break:normal[^{}]*)\}/g;
responsiveTextCss = responsiveTextCss.replace(textSelectorRule, (whole, selectorList, declarations) => {
  const selectors = selectorList.split(',').map((item) => item.trim()).filter(Boolean);
  const identifierNames = new Set(['.filename', '.url', '.path', '.identifier']);
  const identifiers = selectors.filter((selector) => identifierNames.has(selector));
  const readable = selectors.filter((selector) => !identifierNames.has(selector));
  if (!readable.some((selector) => /^(h[1-6]|p|li|dt|dd|label|legend|summary|figcaption|blockquote|a|button|output)$/.test(selector))) return whole;
  const normalDeclarations = declarations
    .replace(/min-width:0;?/g, '')
    .replace(/min-inline-size:0;?/g, '')
    .replace('overflow-wrap:break-word;', 'min-inline-size:min-content;overflow-wrap:break-word;');
  const rules = [':where(' + readable.join(',') + '){' + normalDeclarations + '}'];
  if (identifiers.length) {
    const identifierDeclarations = declarations
      .replace(/min-width:0;?/g, 'min-inline-size:0;')
      .replace(/min-inline-size:0;?/g, '')
      .replace('overflow-wrap:break-word;', 'min-inline-size:0;overflow-wrap:anywhere;');
    rules.push(':where(' + identifiers.join(',') + '){' + identifierDeclarations + '}');
  }
  return rules.join(String.fromCharCode(10));
});
responsiveTextCss = responsiveTextCss.replace(
  ':where(button,[role="button"]){min-inline-size:0;max-inline-size:100%;white-space:normal;}',
  ':where(button,[role="button"]){min-inline-size:min-content;max-inline-size:100%;white-space:normal;overflow-wrap:break-word;}',
);
if (!responsiveTextCss.includes(':where(.filename,.url,.path,.identifier){')) {
  responsiveTextCss += String.fromCharCode(10) + ':where(.filename,.url,.path,.identifier){min-inline-size:0;max-inline-size:100%;overflow-wrap:anywhere;word-break:normal;}' + String.fromCharCode(10);
}
const readableSelector = ':where(h1,h2,h3,h4,h5,h6,p,li,dt,dd,label,legend,summary,figcaption,blockquote,a,button,[role="button"],output,.description,.help,.status,.message,.readout,.notice,.toast,.eyebrow,.meta){';
const readableRuleStart = responsiveTextCss.indexOf(readableSelector);
assert.ok(readableRuleStart >= 0, 'Readable responsive text selector is missing.');
const readableRuleEnd = responsiveTextCss.indexOf('}', readableRuleStart);
const readableDeclarations = responsiveTextCss.slice(readableRuleStart, readableRuleEnd);
assert.ok(!readableDeclarations.includes('overflow-wrap:anywhere') && !readableDeclarations.includes('min-inline-size:0') && !readableDeclarations.includes('min-width:0'), 'Ordinary responsive text still has character-level wrapping or zero minimum sizing.');
if (responsiveTextCss !== beforeResponsive) {
  await writeFile(responsiveSource, responsiveTextCss, 'utf8');
  registerCssChange(responsiveSource, beforeResponsive, responsiveTextCss);
}

const catalogueSource = path.join(sourceRoot, 'v2/src/styles/tokens-catalogue.css');
const beforeCatalogue = await readFile(catalogueSource, 'utf8');
const catalogueCss = beforeCatalogue.replace(
  '.basic-continue-card>strong { min-width:0; overflow-wrap:anywhere;',
  '.basic-continue-card>strong { min-width:min-content; overflow-wrap:break-word;',
);
if (catalogueCss !== beforeCatalogue) {
  await writeFile(catalogueSource, catalogueCss, 'utf8');
  registerCssChange(catalogueSource, beforeCatalogue, catalogueCss);
}

const glitchyardSource = path.join(sourceRoot, 'v2/src/styles/glitchyard.css');
const beforeGlitchyard = await readFile(glitchyardSource, 'utf8');
const glitchyardCss = beforeGlitchyard
  .replace('.dt-unit-help p{margin:6px 0 0;max-width:100%;overflow-wrap:anywhere}', '.dt-unit-help p{margin:6px 0 0;max-width:100%;overflow-wrap:break-word}')
  .replace('.glitchyard-app .dt-recipe-step-label{flex:1;min-width:0;color:#dfe7eb;font-size:10px;overflow-wrap:anywhere}', '.glitchyard-app .dt-recipe-step-label{flex:1;min-width:min-content;color:#dfe7eb;font-size:10px;overflow-wrap:break-word}')
  .replace('.glitchyard-app .dt-recipe-step-meta{color:#9eabb8;font:9px/1.45 ui-monospace,monospace;overflow-wrap:anywhere}', '.glitchyard-app .dt-recipe-step-meta{color:#9eabb8;font:9px/1.45 ui-monospace,monospace;overflow-wrap:break-word}');
if (glitchyardCss !== beforeGlitchyard) {
  await writeFile(glitchyardSource, glitchyardCss, 'utf8');
  registerCssChange(glitchyardSource, beforeGlitchyard, glitchyardCss);
}

const toolboxFiles = files.filter((file) => path.basename(file) === 'visitor-toolbox.css');
for (const file of toolboxFiles) {
  const before = await readFile(file, 'utf8');
  const after = before.replaceAll('overflow-wrap:anywhere', 'overflow-wrap:break-word');
  if (after !== before) {
    await writeFile(file, after, 'utf8');
    registerCssChange(file, before, after);
  }
}

const sourceFiles = files.filter((file) => /\.(?:js|mjs|cjs)$/.test(file));
let pinFiles = 0;
for (const file of sourceFiles) {
  let source = await readFile(file, 'utf8');
  const before = source;
  for (const [oldPin, newPin] of oldBlobPins) {
    if (oldPin !== newPin) source = source.replaceAll(oldPin, newPin);
  }
  if (source !== before) {
    await writeFile(file, source, 'utf8');
    pinFiles += 1;
  }
}

const htmlFiles = files.filter((file) => /\.html?$/i.test(file));
let integrityUpdates = 0;
for (const file of htmlFiles) {
  // DUO's protected source document is transformed and integrity-checked by
  // its dedicated builder later in the pipeline. Leave it byte-identical here.
  if (path.resolve(file) === path.resolve(sourceRoot, 'duo.html')) continue;
  let html = await readFile(file, 'utf8');
  const before = html;
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    const hrefMatch = tag.match(/\bhref=(["'])([^"']+\.css(?:\?[^"']*)?)\1/i);
    const integrityMatch = tag.match(/\bintegrity=(["'])(sha(?:256|384|512))-[^"']+\1/i);
    if (!hrefMatch || !integrityMatch) return tag;
    const hrefWithQuery = hrefMatch[2];
    const href = hrefWithQuery.split('?')[0];
    const relativeHref = href.startsWith('/curioid/')
      ? href.slice('/curioid/'.length)
      : href.startsWith('/')
        ? href.slice(1)
        : href;
    const target = href.startsWith('/')
      ? path.resolve(sourceRoot, relativeHref)
      : path.resolve(path.dirname(file), relativeHref);
    const bytes = changedCss.get(path.resolve(target));
    if (!bytes) return tag;
    const algorithm = integrityMatch[2];
    const nextIntegrity = sri(algorithm, bytes);
    const nextFileHash = createHash('sha256').update(bytes).digest('hex');
    const nextHref = hrefWithQuery.replace(/([?&]v=sha256-)[a-f0-9]{64}/i, (_match, prefix) => prefix + nextFileHash);
    let updatedTag = tag.replace(hrefMatch[0], 'href=' + hrefMatch[1] + nextHref + hrefMatch[1]);
    updatedTag = updatedTag.replace(integrityMatch[0], 'integrity="' + nextIntegrity + '"');
    if (updatedTag !== tag) integrityUpdates += 1;
    return updatedTag;
  });
  if (html !== before) await writeFile(file, html, 'utf8');
}

for (const file of cssFiles) {
  const css = await readFile(file, 'utf8');
  if (path.basename(file) === 'curioid-ui-foundation.css') {
    assert.ok(!/:where\(body\s*\*\)\s*\{\s*overflow-wrap\s*:\s*anywhere/i.test(css), 'The unsafe universal rule remains.');
  }
}
console.log('Text-wrap repair complete: ' + changedCss.size + ' shared CSS files updated, ' + pinFiles + ' build scripts refreshed, ' + integrityUpdates + ' SRI links refreshed.');
