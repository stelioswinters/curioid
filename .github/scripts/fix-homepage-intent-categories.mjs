#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const homepage = path.join(dist, 'index.html');
if (!fs.existsSync(homepage)) {
  throw new Error('Built homepage is missing: ' + homepage);
}

let html = fs.readFileSync(homepage, 'utf8');
const corrections = [
  { id: 'pendulum-choir', category: 'listen' },
  { id: 'espen-pro', category: 'work' },
];
function getCardTags(source) {
  return source.match(/<[^>]*\bdata-experience-card\b[^>]*>/gi) || [];
}
function getCardId(tag) {
  return tag.match(/\bdata-experience-id\s*=\s*(["'])(.*?)\1/i)?.[2] || '';
}
function getCategories(tag) {
  return tag.match(/\bdata-intent-categories\s*=\s*(["'])(.*?)\1/i)?.[2]
    .split(/\s+/).filter(Boolean) || [];
}

const correctionCounts = [];
for (const correction of corrections) {
  const matches = getCardTags(html).filter(tag => getCardId(tag) === correction.id);
  if (!matches.length) {
    throw new Error('No homepage experience cards found for ' + correction.id);
  }

  for (const originalTag of matches) {
    const categoryAttribute = originalTag.match(/\bdata-intent-categories\s*=\s*(["'])(.*?)\1/i);
    const categories = getCategories(originalTag);
    if (!categories.includes(correction.category)) categories.push(correction.category);
    const categoryValue = categories.join(' ');
    const updatedTag = categoryAttribute
      ? originalTag.replace(
        categoryAttribute[0],
        'data-intent-categories=' + categoryAttribute[1] + categoryValue + categoryAttribute[1]
      )
      : originalTag.replace(/>$/, ' data-intent-categories="' + categoryValue + '">');

    html = html.replace(originalTag, updatedTag);
  }

  const verified = getCardTags(html).filter(tag => getCardId(tag) === correction.id);
  if (verified.length !== matches.length || verified.some(tag => !getCategories(tag).includes(correction.category))) {
    throw new Error('Homepage intent correction did not persist across every card for ' + correction.id + ': ' + correction.category);
  }
  correctionCounts.push(correction.id + '=' + correction.category.toUpperCase() + ' (' + verified.length + ' card(s))');
}
fs.writeFileSync(homepage, html, 'utf8');
console.log('Homepage intent categories corrected and verified across all matching cards: ' + correctionCounts.join('; ') + '.');
