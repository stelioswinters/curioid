#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const relativePath = 'apps/espen-pro/index.html';
const filePath = path.join(dist, relativePath);

if (!fs.existsSync(filePath)) {
  throw new Error('Espen Pro startup-layout patch cannot find ' + relativePath);
}

const html = fs.readFileSync(filePath, 'utf8');
assert.equal((html.match(/<body\b/gi) || []).length, 1, 'Expected exactly one Espen Pro body element.');
assert.ok(html.includes('id="minimalToggleBtn"'), 'Espen Pro Minimal/Studio Panels control is missing.');
assert.ok(html.includes('id="rightInspector"'), 'Espen Pro inspector panel is missing.');

const bodyMatch = html.match(/<body\b[^>]*>/i);
assert.ok(bodyMatch, 'Espen Pro body start tag is missing.');

const bodyTag = bodyMatch[0];
const classMatch = bodyTag.match(/\bclass=(["'])(.*?)\1/i);
let updatedBodyTag = bodyTag;

if (classMatch) {
  const tokens = classMatch[2].split(/\s+/).filter(Boolean);
  if (!tokens.includes('minimal-mode')) {
    tokens.push('minimal-mode');
    updatedBodyTag = bodyTag.replace(classMatch[0], 'class=' + classMatch[1] + tokens.join(' ') + classMatch[1]);
  }
} else {
  updatedBodyTag = bodyTag.replace(/^<body\b/i, '<body class="minimal-mode"');
}

if (updatedBodyTag !== bodyTag) {
  const updatedHtml = html.replace(bodyTag, updatedBodyTag);
  assert.notEqual(updatedHtml, html, 'Espen Pro startup class insertion produced no HTML change.');
  fs.writeFileSync(filePath, updatedHtml, 'utf8');
}

const result = fs.readFileSync(filePath, 'utf8');
const finalBodyTag = result.match(/<body\b[^>]*>/i)?.[0] || '';
const finalClass = finalBodyTag.match(/\bclass=(["'])(.*?)\1/i)?.[2] || '';
assert.ok(finalClass.split(/\s+/).includes('minimal-mode'), 'Espen Pro Minimal View was not applied in initial HTML.');
assert.equal((result.match(/<body\b/gi) || []).length, 1, 'Espen Pro body element count changed.');

console.log('CURIOID_ESPEN_PRO_STARTUP_LAYOUT_V1: Minimal View is present before first paint; the host adapter can mount without causing a grid-width layout shift.');
