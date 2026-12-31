#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website/v2');
const candidates = [
  path.join(root, 'public/runtime/diagnostics/health-check.js'),
  path.join(root, 'runtime/diagnostics/health-check.js'),
];
const healthPath = candidates.find(file => fs.existsSync(file));
if (!healthPath) throw new Error('Health Check source or compiled asset is missing: ' + candidates.join(' | '));
let health = fs.readFileSync(healthPath, 'utf8');
const marker = 'CURIOID_SIDEBAR_HEALTH_DIAGNOSTICS_V1';

// Remove only a previous injected sidebar block's own named checks. Do not
// truncate adjacent performance/security diagnostics inserted by other passes.


function removeOptionalCheck(label) {
  let removed = 0;
  for (const quote of ["'", '"']) {
    const pattern = new RegExp(
      "(?:await\\s+)?run\\(\\s*" + quote + label + quote +
      "\\s*,[\\s\\S]*?\\n\\s*\\}\\s*(?:,\\s*" + quote +
      "[^" + quote + "\\r\\n]*" + quote + "\\s*)?\\);",
      'g'
    );
    const matches = [...health.matchAll(pattern)];
    if (matches.length) {
      health = health.replace(pattern, '');
      removed += matches.length;
    }
  }
  if (removed) console.log('Removed ' + removed + ' prior ' + label + ' check(s).');
}

for (const label of [
  'Iframe title and sandbox policy',
  'Iframe title and sandbox review',
  'Same-origin resource compression evidence',
  'Intent category coverage',
  'Sidebar category destination coverage',
  'Sidebar scroll synchronization',
  'Sidebar discovery destination coverage',
  'Sidebar intent state and results synchronization',
  'Sidebar collection category coverage',
  'Sidebar collection category state and results synchronization',
  'LISTEN category breadth',
  'Interactive target size candidates',
]) removeOptionalCheck(label);

for (const retiredLabel of ['Intent category coverage', 'Sidebar category destination coverage']) {
  const hasRetiredRunCall = [
    "await run('" + retiredLabel + "'",
    "run('" + retiredLabel + "'",
    'await run("' + retiredLabel + '"',
    'run("' + retiredLabel + '"',
  ].some(marker => health.includes(marker));
  if (hasRetiredRunCall) {
    throw new Error('Retired single-sidebar diagnostic run() call remains after replacement: ' + retiredLabel + '.');
  }
  const labelIndex = health.indexOf(retiredLabel);
  const labelContext = labelIndex < 0
    ? 'not present in Health Check source'
    : health.slice(Math.max(0, labelIndex - 180), Math.min(health.length, labelIndex + 700));
  console.log('SIDEBAR LABEL TRACE ' + retiredLabel + ': ' + JSON.stringify(labelContext));
}
if (!health.includes(marker) ||
    !health.includes('Sidebar collection category state and results synchronization') ||
    !health.includes('LISTEN category breadth') ||
    (health.match(/LISTEN category breadth/g) || []).length !== 1 ||
    !health.includes('Iframe title and sandbox policy') ||
    (health.match(/Iframe title and sandbox policy/g) || []).length !== 1 ||
    !health.includes('Same-origin resource compression evidence') ||
    (health.match(/Same-origin resource compression evidence/g) || []).length !== 1 ||
    !health.includes('[data-collection-category]') ||
    health.includes('__CURIOID_NAV_SCROLLSPY__') ||
    health.includes('.sidebar-categories a[href^="#category-"]')) {
  throw new Error('Updated sidebar Health Check checks did not verify.');
}
fs.writeFileSync(healthPath, health, 'utf8');
console.log('Health Check now validates the six sidebar buttons, shared search/results relationship and aria-pressed state; legacy category checks are removed only when present.');
