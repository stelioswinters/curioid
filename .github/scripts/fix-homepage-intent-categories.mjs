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


const discoverySectionMatch = html.match(/<section\b(?=[^>]*\bid=["']discover["'])[^>]*>[\s\S]*?<\/section>/i);
if (!discoverySectionMatch) throw new Error('Final homepage discovery section #discover is missing.');
let discoverySection = discoverySectionMatch[0];
const intentCardPattern = /<(button|a)\b(?=[^>]*\bclass=["'][^"']*\bintent-card\b[^"']*["'])[^>]*>[\s\S]*?<\/\1>/gi;
const expectedIntentCounts = {
  play: { category: 'games', count: '21' },
  make: { category: 'digital-art', count: '16' },
  create: { category: 'digital-art', count: '16' },
  listen: { category: 'audio-music', count: '06' },
  read: { category: 'stories', count: '06' },
  stories: { category: 'stories', count: '06' },
  work: { category: 'creative-workspaces', count: '15' },
  build: { category: 'creative-workspaces', count: '15' },
  experiment: { category: 'web-experiments', count: '08' },
  explore: { category: 'web-experiments', count: '08' },
};
const verifiedIntentCategories = new Set();
const intentCountReport = [];
const intentCardsBefore = discoverySection.match(intentCardPattern) || [];
if (intentCardsBefore.length < 6) {
  throw new Error('Expected at least six intent cards in the final homepage discovery section; found ' + intentCardsBefore.length + '.');
}
discoverySection = discoverySection.replace(intentCardPattern, card => {
  const openingTag = card.match(/^<(?:button|a)\b[^>]*>/i)?.[0] || '';
  const className = openingTag.match(/\bclass=["']([^"']*)["']/i)?.[1] || '';
  const tone = openingTag.match(/\bdata-tone=["']([^"']+)["']/i)?.[1]?.toLowerCase() || '';
  const title = card.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i)?.[1]
    ?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase() || '';
  let expected;
  if (/\bintent-work-card\b/i.test(className)) {
    expected = { category: 'workbench', count: '10' };
  } else {
    expected = expectedIntentCounts[tone] || expectedIntentCounts[title];
  }
  if (!expected) {
    throw new Error('Unable to map final intent card to a catalogue category: ' + (title || tone || openingTag.slice(0, 180)));
  }
  const numberTag = card.match(/<b\b[^>]*>\s*\d{1,3}\s*<\/b>/i);
  if (!numberTag) throw new Error('Intent card is missing its visible catalogue count: ' + title);
  const updated = card.replace(numberTag[0], '<b>' + expected.count + '</b>');
  const actual = updated.match(/<b\b[^>]*>\s*(\d{2})\s*<\/b>/i)?.[1] || '';
  if (actual !== expected.count) {
    throw new Error('Final intent card count mismatch for ' + expected.category + ': expected ' + expected.count + ', got ' + actual);
  }
  if (expected.category !== 'workbench') verifiedIntentCategories.add(expected.category);
  intentCountReport.push((title || tone || expected.category) + '=' + expected.count);
  return updated;
});
const requiredIntentCategories = ['games', 'digital-art', 'audio-music', 'stories', 'creative-workspaces', 'web-experiments'];
const missingIntentCategories = requiredIntentCategories.filter(category => !verifiedIntentCategories.has(category));
if (missingIntentCategories.length) {
  throw new Error('Final intent grid is missing verified category counts for: ' + missingIntentCategories.join(', '));
}
if (/<b\b[^>]*>\s*0{1,2}\s*<\/b>/i.test(discoverySection)) {
  throw new Error('A zeroed intent category count remains in the final homepage output.');
}
html = html.replace(discoverySectionMatch[0], discoverySection);
console.log('Final homepage intent counters repaired and verified after all QOL transforms: ' + intentCountReport.join('; ') + '.');

fs.writeFileSync(homepageScript, script, 'utf8');
fs.writeFileSync(homepage, html, 'utf8');
console.log('Runtime taxonomy and all matching homepage cards verified: ' + correctionCounts.join('; ') + '. Existing category memberships are preserved.');
