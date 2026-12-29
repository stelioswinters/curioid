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
  { id: 'devtoys', category: 'work' },
  { id: 'vanta-deck', category: 'work' },
  { id: 'curioid-exchange', category: 'work' },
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
const membershipMatch = script.match(/\bconst\s+intentMembership\s*=\s*\{([\s\S]*?)\};/);
if (!membershipMatch) throw new Error('Final homepage runtime intent membership map is missing.');
const intentCategories = ['play', 'create', 'listen', 'read', 'work', 'experiment'];
const membership = new Map();
for (const category of intentCategories) {
  const pattern = new RegExp('(?:^|[,\\n])\\s*' + category + '\\s*:\\s*new\\s+Set\\s*\\(\\s*\\[([^\\]]*)\\]', 'm');
  const match = membershipMatch[1].match(pattern);
  if (!match) throw new Error('Runtime intent membership set is missing: ' + category);
  const ids = new Set([...match[1].matchAll(/['"]([^'"]+)['"]/g)].map(value => value[1]));
  if (!ids.size) throw new Error('Runtime intent membership set is empty: ' + category);
  membership.set(category, ids);
}
const fallbackCategory = {
  games: 'play',
  'digital-art': 'create',
  stories: 'read',
  'web-experiments': 'experiment',
  'creative-workspaces': 'work',
  'audio-music': 'listen',
  listen: 'listen'
};
const experienceCardTags = html.match(/<[^>]*\bdata-experience-card\b[^>]*>/gi) || [];
const cardById = new Map();
for (const tag of experienceCardTags) {
  const id = tag.match(/\bdata-experience-id\s*=\s*(["'])(.*?)\1/i)?.[2] || '';
  if (id && !cardById.has(id)) cardById.set(id, tag);
}
const knownExperienceIds = new Set([
  ...cardById.keys(),
  ...[...html.matchAll(/\bdata-experience-id\s*=\s*(["'])(.*?)\1/gi)].map(value => value[2])
]);
const liveCounts = Object.fromEntries(intentCategories.map(category => [category, 0]));
for (const id of knownExperienceIds) {
  const included = intentCategories.filter(category => membership.get(category).has(id));
  if (included.length) {
    for (const category of included) liveCounts[category] += 1;
    continue;
  }
  const tag = cardById.get(id) || '';
  const legacyCategory = tag.match(/\bdata-category\s*=\s*(["'])(.*?)\1/i)?.[2]
    ?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || (id === 'sandbox-os' ? 'creative-workspaces' : '');
  const fallback = fallbackCategory[legacyCategory];
  if (fallback) liveCounts[fallback] += 1;
}
const expectedIntentTitles = ['play', 'create', 'listen', 'read', 'work', 'experiment'];
const verifiedIntentCategories = new Set();
const intentCountReport = [];
const intentCardsBefore = discoverySection.match(intentCardPattern) || [];
if (intentCardsBefore.length !== 6) {
  throw new Error('Expected exactly six intent cards in the final homepage discovery section; found ' + intentCardsBefore.length + '.');
}
discoverySection = discoverySection.replace(intentCardPattern, card => {
  const openingTag = card.match(/^<(?:button|a)\b[^>]*>/i)?.[0] || '';
  const title = card.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i)?.[1]
    ?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase() || '';
  const category = openingTag.match(/\bdata-intent-category\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase()
    || expectedIntentTitles.find(value => title === value) || '';
  if (!intentCategories.includes(category)) {
    throw new Error('Final intent card has no valid runtime category: ' + (title || openingTag.slice(0, 180)));
  }
  const count = liveCounts[category];
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('Final intent category has no live unique-app count: ' + category + '=' + count);
  }
  const numberTag = card.match(/<b\b([^>]*)>\s*\d{1,3}\s*<\/b>/i);
  if (!numberTag) throw new Error('Intent card is missing its visible catalogue count node: ' + title);
  const attributes = numberTag[1] || '';
  const classMatch = attributes.match(/\bclass\s*=\s*(["'])(.*?)\1/i);
  let updatedAttributes = attributes;
  if (classMatch) {
    const classes = new Set(classMatch[2].split(/\s+/).filter(Boolean));
    classes.add('intent-card-count');
    updatedAttributes = attributes.replace(classMatch[0], 'class=' + classMatch[1] + [...classes].join(' ') + classMatch[1]);
  } else {
    updatedAttributes += ' class="intent-card-count"';
  }
  const displayCount = String(count).padStart(2, '0');
  const updated = card.replace(numberTag[0], '<b' + updatedAttributes + '>' + displayCount + '</b>');
  const actualCount = updated.match(/<b\b[^>]*\bclass=["'][^"']*\bintent-card-count\b[^"']*["'][^>]*>\s*(\d{2})\s*<\/b>/i)?.[1] || '';
  if (actualCount !== displayCount) {
    throw new Error('Final intent card count mismatch for ' + category + ': expected ' + displayCount + ', got ' + actualCount);
  }
  verifiedIntentCategories.add(category);
  intentCountReport.push(category.toUpperCase() + '=' + displayCount);
  return updated;
});
const missingIntentCategories = intentCategories.filter(category => !verifiedIntentCategories.has(category));
if (missingIntentCategories.length) {
  throw new Error('Final intent grid is missing live category counts for: ' + missingIntentCategories.join(', '));
}
if ((discoverySection.match(/\bclass=["'][^"']*\bintent-card-count\b[^"']*["']/gi) || []).length !== 6) {
  throw new Error('Final homepage output must contain exactly six .intent-card-count nodes.');
}

html = html.replace(discoverySectionMatch[0], discoverySection);
console.log('Final homepage intent counters repaired and verified after all QOL transforms: ' + intentCountReport.join('; ') + '.');

fs.writeFileSync(homepageScript, script, 'utf8');
fs.writeFileSync(homepage, html, 'utf8');
console.log('Runtime taxonomy and all matching homepage cards verified: ' + correctionCounts.join('; ') + '. Existing category memberships are preserved.');
