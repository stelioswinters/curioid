#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const homepage = path.join(dist, 'index.html');
const homepageScript = path.join(dist, 'homepage-refinement.js');
for (const file of [homepage, homepageScript]) {
  if (!fs.existsSync(file)) throw new Error('Required built homepage asset is missing: ' + file);
}

let html = fs.readFileSync(homepage, 'utf8');
let script = fs.readFileSync(homepageScript, 'utf8');
const corrections = [
  { id: 'frequency-garden', category: 'listen' },
  { id: 'resonance', category: 'listen' },
  { id: 'stratum-v', category: 'listen' },
  { id: 'dark-looper', category: 'listen' },
  { id: 'echonoise-os', category: 'listen' },
  { id: 'throat-lab', category: 'listen' },
  { id: 'pendulum-choir', category: 'listen' },
  { id: 'espen-pro', category: 'work' },
  { id: 'gravity-garden', category: 'experiment' },
  { id: 'impossible-objects', category: 'experiment' },
  { id: 'kineta-hyperion', category: 'experiment' },
];

function findMembership(source, category) {
  const expression = new RegExp('(\\b' + category + '\\s*:\\s*new\\s+Set\\s*\\(\\s*\\[)([^\\]]*)(\\]\\s*\\))');
  return source.match(expression);
}

function includesQuotedId(body, id) {
  return body.includes("'" + id + "'") || body.includes('"' + id + '"');
}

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
  const cards = getCardTags(html).filter(tag => getCardId(tag) === correction.id);
  if (!cards.length) throw new Error('No homepage experience cards found for ' + correction.id);

  const membership = findMembership(script, correction.category);
  if (!membership) throw new Error('Could not locate the runtime ' + correction.category.toUpperCase() + ' membership set.');

  if (!includesQuotedId(membership[2], correction.id)) {
    const body = membership[2].trimEnd();
    const separator = body.trim() ? ', ' : '';
    const replacement = membership[1] + body + separator + "'" + correction.id + "'" + membership[3];
    script = script.replace(membership[0], replacement);
  }

  const verifiedMembership = findMembership(script, correction.category);
  if (!verifiedMembership || !includesQuotedId(verifiedMembership[2], correction.id)) {
    throw new Error('Runtime category correction did not persist for ' + correction.id + ': ' + correction.category);
  }

  for (const originalTag of cards) {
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

  const verifiedCards = getCardTags(html).filter(tag => getCardId(tag) === correction.id);
  if (verifiedCards.length !== cards.length || verifiedCards.some(tag => !getCategories(tag).includes(correction.category))) {
    throw new Error('HTML category correction did not persist across every card for ' + correction.id + ': ' + correction.category);
  }
  correctionCounts.push(correction.id + '=' + correction.category.toUpperCase() + ' (' + verifiedCards.length + ' card(s))');
}

fs.writeFileSync(homepageScript, script, 'utf8');
fs.writeFileSync(homepage, html, 'utf8');
console.log('Runtime taxonomy and all matching homepage cards verified: ' + correctionCounts.join('; ') + '. Existing category memberships are preserved.');
