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
      assert.ok(!universal.test(updated), 'Universal character wrapping still exists in ' + file);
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

    updated = updated.replace(
      ':where(button,[role="button"]){min-inline-size:0;overflow-wrap:anywhere;}',
      ':where(button,[role="button"]){min-inline-size:0;overflow-wrap:break-word;}',
    );
    updated = updated.replace(
      ':where(button,[role="button"]){min-inline-size:0;overflow-wrap:anywhere}',
      ':where(button,[role="button"]){min-inline-size:0;overflow-wrap:break-word}',
    );
    if (!updated.includes(':where(.filename,.url,.path,.identifier)')) {
      updated += String.fromCharCode(10) + ':where(.filename,.url,.path,.identifier){min-width:0;overflow-wrap:anywhere;word-break:normal;}' + String.fromCharCode(10);
    }
  }

  if (updated !== original) {
    const oldBytes = await readFile(file);
    oldBlobPins.set(gitBlobSha(oldBytes), gitBlobSha(Buffer.from(updated, 'utf8')));
    await writeFile(file, updated, 'utf8');
    changedCss.set(path.resolve(file), await readFile(file));
    console.log('Corrected shared text wrapping: ' + path.relative(sourceRoot, file));
  }
}

assert.ok([...changedCss.keys()].some((file) => path.basename(file) === 'curioid-ui-foundation.css'), 'Foundation stylesheet was not changed.');
assert.ok([...changedCss.keys()].some((file) => path.basename(file) === 'curioid-page-content-fit.css'), 'Page-fit stylesheet was not changed.');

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

const htmlFiles = files.filter((file) => /\\.html?$/.test(file));
let integrityUpdates = 0;
for (const file of htmlFiles) {
  let html = await readFile(file, 'utf8');
  const before = html;
  html = html.replace(/<link\\b[^>]*>/gi, (tag) => {
    const hrefMatch = tag.match(/\\bhref=(["'])([^"']+\\.css(?:\\?[^"']*)?)\\1/i);
    const integrityMatch = tag.match(/\\bintegrity=(["'])(sha(?:256|384|512))-[^"']+\\1/i);
    if (!hrefMatch || !integrityMatch) return tag;
    const href = hrefMatch[2].split('?')[0];
    const relativeHref = href.replace(/^\\/curioid\\//, '').replace(/^\\//, '');
    const target = href.startsWith('/curioid/')
      ? path.resolve(sourceRoot, relativeHref)
      : href.startsWith('/')
        ? path.resolve(sourceRoot, relativeHref)
        : path.resolve(path.dirname(file), href);
    const bytes = changedCss.get(path.resolve(target));
    if (!bytes) return tag;
    const algorithm = integrityMatch[2];
    const nextIntegrity = sri(algorithm, bytes);
    const updatedTag = tag.replace(integrityMatch[0], 'integrity="' + nextIntegrity + '"');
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
