#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const htmlPath = path.join(dist, 'index.html');
const cssPath = path.join(dist, 'homepage-refinement.css');
for (const file of [htmlPath, cssPath]) {
  if (!fs.existsSync(file)) throw new Error('Required homepage asset is missing: ' + file);
}

const html = fs.readFileSync(htmlPath, 'utf8');
let css = fs.readFileSync(cssPath, 'utf8');
const targets = ['homepage-reduced-motion', 'homepage-quiet-visuals'];

for (const id of targets) {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = html.match(new RegExp('<input\\b[^>]*\\bid\\s*=\\s*([\\"\\'])' + escapedId + '\\1[^>]*>', 'gi')) || [];
  if (matches.length !== 1) {
    throw new Error('Expected exactly one homepage settings input #' + id + ', found ' + matches.length);
  }
  if (!/\\btype\\s*=\\s*([\\"\\'])checkbox\\1/i.test(matches[0])) {
    throw new Error('Homepage settings target #' + id + ' is not a checkbox input.');
  }
}

const marker = 'CURIOID_A11Y_POINTER_TARGETS_V1';
const rule = `
/* ${marker} */
#homepage-reduced-motion,
#homepage-quiet-visuals {
  width: 24px !important;
  height: 24px !important;
  min-width: 24px;
  min-height: 24px;
}
`;
if (!css.includes(marker)) css += '\\n' + rule;
for (const id of targets) {
  const selector = new RegExp('#' + id + '\\\\s*[,\\\\{]');
  if (!selector.test(css)) throw new Error('Pointer target CSS is missing selector #' + id);
}
if (!/width:\\s*24px\\s*!important/i.test(css) ||
    !/height:\\s*24px\\s*!important/i.test(css)) {
  throw new Error('Homepage checkbox target CSS does not enforce a 24px width and height.');
}

fs.writeFileSync(cssPath, css, 'utf8');
console.log('Homepage settings pointer targets verified at 24x24 CSS px: ' + targets.join(', ') + '.');
