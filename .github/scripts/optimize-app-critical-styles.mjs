#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const websiteRoot = path.resolve(process.argv[2] || '.');
const sourceRoot = path.join(websiteRoot, 'v2');
const layoutPath = path.join(sourceRoot, 'src/layouts/SiteLayout.astro');

function readRequired(file) {
  if (!fs.existsSync(file)) throw new Error('Required app layout source is missing: ' + path.relative(websiteRoot, file));
  return fs.readFileSync(file, 'utf8');
}
function writeIfChanged(file, before, after) {
  if (before !== after) fs.writeFileSync(file, after, 'utf8');
}
function moveStylesheetIntoHead(file, label) {
  const before = readRequired(file);
  let count = 0;
  const after = before.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/\brel\s*=\s*(["'])stylesheet\1/i.test(tag)) return tag;
    count += 1;
    return /\bslot\s*=/.test(tag) ? tag : tag.replace(/<link\b/i, '<link slot="head"');
  });
  if (count !== 1) throw new Error(label + ' expected exactly one critical stylesheet link; found ' + count);
  writeIfChanged(file, before, after);
  const finalSource = fs.readFileSync(file, 'utf8');
  const hasHeadSlot = /<link\b[^>]*\bslot\s*=\s*(["'])head\1[^>]*\brel\s*=\s*(["'])stylesheet\2/i.test(finalSource) ||
    /<link\b[^>]*\brel\s*=\s*(["'])stylesheet\1[^>]*\bslot\s*=\s*(["'])head\2/i.test(finalSource);
  if (!hasHeadSlot) throw new Error(label + ' stylesheet did not receive the head slot.');
}
let layout = readRequired(layoutPath);
if (!/<slot\s+name\s*=\s*(["'])head\1\s*\/?\s*>/i.test(layout)) {
  const closingHead = layout.match(/\s*<\/head\s*>/i);
  if (!closingHead || closingHead.index === undefined) throw new Error('SiteLayout.astro has no document head to accept critical app styles.');
  layout = layout.slice(0, closingHead.index) + '\n    <slot name="head" />\n  ' + layout.slice(closingHead.index);
  fs.writeFileSync(layoutPath, layout, 'utf8');
}
moveStylesheetIntoHead(path.join(sourceRoot, 'src/pages/apps/espen-pro/index.astro'), 'Espen Pro');
moveStylesheetIntoHead(path.join(sourceRoot, 'src/pages/apps/aether/index.astro'), 'Aether');

const checkLayout = fs.readFileSync(layoutPath, 'utf8');
if (!/<slot\s+name\s*=\s*(["'])head\1\s*\/?\s*>/i.test(checkLayout)) throw new Error('The shared Astro layout does not expose a named head slot.');
console.log('App critical CSS placement: Espen Pro and Aether stylesheets now load in <head>; shared layout head slot verified.');
