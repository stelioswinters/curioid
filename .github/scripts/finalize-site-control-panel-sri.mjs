#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const panelPath = path.join(dist, 'site-control-panel.js');
const homepagePath = path.join(dist, 'index.html');

for (const file of [panelPath, homepagePath]) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error('Final Site Control Panel SRI input is missing: ' + file);
  }
}

const panelBytes = fs.readFileSync(panelPath);
const expectedSri = 'sha384-' + createHash('sha384').update(panelBytes).digest('base64');
let homepage = fs.readFileSync(homepagePath, 'utf8');
const tags = [...homepage.matchAll(/<script\b[^>]*data-curioid-panel-bootstrap[^>]*>/gi)];
if (tags.length !== 1) {
  throw new Error('Expected exactly one lazy Control Panel metadata tag; found ' + tags.length + '.');
}

const tag = tags[0][0];
if (!tag.includes('site-control-panel.js')) {
  throw new Error('Lazy Control Panel metadata does not identify site-control-panel.js.');
}
const sriMatches = [...tag.matchAll(/\bdata-panel-sri=(["'])(.*?)\1/gi)];
if (sriMatches.length !== 1) {
  throw new Error('Expected exactly one data-panel-sri attribute; found ' + sriMatches.length + '.');
}
if (sriMatches[0][2] !== expectedSri) {
  const updatedTag = tag.replace(sriMatches[0][0], 'data-panel-sri="' + expectedSri + '"');
  if (updatedTag === tag) throw new Error('Could not update the lazy Control Panel SRI attribute.');
  homepage = homepage.replace(tag, updatedTag);
  fs.writeFileSync(homepagePath, homepage, 'utf8');
}

const finalHomepage = fs.readFileSync(homepagePath, 'utf8');
const finalTags = [...finalHomepage.matchAll(/<script\b[^>]*data-curioid-panel-bootstrap[^>]*>/gi)];
if (finalTags.length !== 1 || !finalTags[0][0].includes('data-panel-sri="' + expectedSri + '"')) {
  throw new Error('Final homepage Control Panel SRI does not match the final site-control-panel.js bytes.');
}
console.log('Final lazy Control Panel SRI refreshed and verified against exact site-control-panel.js bytes: ' + expectedSri + '.');
