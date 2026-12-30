#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const repo = path.resolve(dist, '../../..');
const healthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
const applicator = path.join(repo, '.github/scripts/apply-live-overrides.mjs');
for (const file of [healthPath, applicator]) {
  if (!fs.existsSync(file)) throw new Error('Required catalogue diagnostic asset is missing: ' + file);
}
let health = fs.readFileSync(healthPath, 'utf8');
const marker = "run('Unique catalogue app identity'";
if (!health.includes(marker)) throw new Error('Unique catalogue app identity diagnostic was not found.');
const correctedMarker = 'const additionalPlacements = Math.max(0, cards.length - unique.size);';
if (!health.includes(correctedMarker)) {
  const start = health.indexOf('        const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];', health.indexOf(marker));
  const end = health.indexOf("\n      }, 'Catalogue');", start);
  if (start < 0 || end < 0) throw new Error('Could not locate the duplicate-placement logic inside the identity diagnostic.');
  const previous = health.slice(start, end);
  if (!previous.includes('duplicateIds.length === 0') || !previous.includes('duplicateIds.length > 0')) {
    throw new Error('Catalogue identity diagnostic does not match the reviewed false-positive condition.');
  }
  const replacement = [
    "        const expected = Number(document.querySelector('[data-catalogue-count]')?.getAttribute('data-catalogue-count') || 59);",
    "        const virtualIds = Array.isArray(window.__CURIOID_VIRTUAL_CATALOGUE_IDS__) ? [...new Set(window.__CURIOID_VIRTUAL_CATALOGUE_IDS__.filter(id => typeof id === 'string' && id.trim()))] : [];",
    "        const effectiveUnique = new Set([...unique, ...virtualIds]);",
    "        const additionalPlacements = Math.max(0, cards.length - unique.size);",
    "        return { ok: effectiveUnique.size === expected, warning: effectiveUnique.size !== expected, detail: effectiveUnique.size + ' unique app ID(s) verified across ' + cards.length + ' catalogue card placement(s); ' + virtualIds.length + ' intentional virtual search result(s) included; expected ' + expected + '; ' + additionalPlacements + ' additional cross-category placement(s) counted once.' };",
  ].join('\n');
  health = health.slice(0, start) + replacement + health.slice(end);
}
const start = health.indexOf('const additionalPlacements', health.indexOf(marker));
const end = health.indexOf("\n      }, 'Catalogue');", start);
const corrected = health.slice(start, end);
if (!corrected.includes('warning: effectiveUnique.size !== expected') || !corrected.includes('window.__CURIOID_VIRTUAL_CATALOGUE_IDS__') || corrected.includes('duplicateIds')) {
  throw new Error('Unique catalogue identity diagnostic still flags expected cross-category placements.');
}
fs.writeFileSync(healthPath, health);

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'curioid-catalogue-identity-'));
try {
  const override = path.join(temporary, 'runtime/diagnostics/health-check.js');
  fs.mkdirSync(path.dirname(override), { recursive: true });
  fs.copyFileSync(healthPath, override);
  const apply = spawnSync(process.execPath, [applicator, dist, temporary], { cwd: repo, encoding: 'utf8' });
  if (apply.status !== 0) throw new Error('Health Check integrity and offline-cache refresh failed: ' + (apply.stderr || apply.stdout));
  process.stdout.write(apply.stdout || 'Health Check integrity and offline-cache refresh completed.\n');
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
console.log('Catalogue identity diagnostic now counts unique app IDs once and treats cross-category card placements as intentional.');
