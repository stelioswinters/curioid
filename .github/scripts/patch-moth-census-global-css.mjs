#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const websiteRoot = path.resolve(process.argv[2] || 'website');
const pagePath = path.join(websiteRoot, 'v2/src/pages/apps/moth-census/index.astro');
if (!fs.existsSync(pagePath)) throw new Error('Moth Census Astro source is missing: ' + pagePath);
let source = fs.readFileSync(pagePath, 'utf8');
const marker = 'CURIOID_MOTH_GLOBAL_STYLES_V1';
if (source.includes(marker)) {
  console.log('Moth Census global styles already use Astro is:global syntax.');
  process.exit(0);
}
const styles = [...source.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi)];
if (styles.length !== 1 || (styles[0][1] || '').trim()) {
  throw new Error('Expected one plain Moth Census style block; found ' + styles.length + '.');
}
const originalStyle = styles[0][0];
const css = styles[0][2];
const globalRules = css.match(/:global\(html\),\s*:global\(body\)\s*\{([^{}]*)\}\s*:global\(body\)\s*\{([^{}]*)\}/);
if (!globalRules) throw new Error('Moth Census root/body reset rules did not match the known global selectors.');
if ((css.match(/:global\(/g) || []).length !== 3) {
  throw new Error('Unexpected :global selector count in Moth Census CSS; refusing a broad rewrite.');
}
const scopedCss = css.replace(globalRules[0], '').trim();
if (!scopedCss || /:global\(/.test(scopedCss)) throw new Error('Moth Census scoped styles still contain unsupported :global selectors.');
const replacement = [
  '<style is:global>',
  '/* ' + marker + ': document resets stay global without :global() pseudo-class syntax. */',
  'html,body{' + globalRules[1].trim() + '}',
  'body{' + globalRules[2].trim() + '}',
  '</style>',
  '<style>',
  scopedCss,
  '</style>',
].join('\n');
source = source.replace(originalStyle, replacement);
const styleBlocks = [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(match => match[1] || '');
const remainingGlobalSelectors = styleBlocks.filter(style => style.includes(':global('));
if (remainingGlobalSelectors.length || !source.includes('<style is:global>') || !source.includes(marker)) {
  throw new Error('Moth Census global stylesheet split did not verify inside style blocks.');
}
fs.writeFileSync(pagePath, source, 'utf8');
console.log('Moth Census document resets moved to an Astro global style block; component styles remain scoped; Lightning CSS :global pseudo-class warnings removed.');
