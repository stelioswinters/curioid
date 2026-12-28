#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const homepagePath = path.join(dist, 'index.html');
const healthPath = path.join(dist, 'runtime/diagnostics/health-check.js');
const panelPath = path.join(dist, 'site-control-panel.js');

for (const file of [homepagePath, healthPath, panelPath]) {
  try { await fs.access(file); } catch { throw new Error('Required production file is missing: ' + file); }
}
const sri = (bytes, algorithm='sha384') => algorithm + '-' + createHash(algorithm).update(bytes).digest('base64');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

let homepage = await fs.readFile(homepagePath, 'utf8');
const allButtonPattern = /<button\b(?=[^>]*\bid=["']all-experiences["'])[^>]*>/i;
const allButtonMatch = homepage.match(allButtonPattern);
if (!allButtonMatch) throw new Error('Static ALL shortcut is missing from the built homepage.');
if (!/id=["']catalogue["']/i.test(homepage)) throw new Error('The catalogue target #catalogue is missing from the built homepage.');
const currentButton = allButtonMatch[0];
const ariaMatch = currentButton.match(/\baria-controls\s*=\s*(["'])(.*?)\1/i);
let nextButton;
if (!ariaMatch) {
  nextButton = currentButton.replace(/>$/, ' aria-controls="catalogue">');
} else if (ariaMatch[2] !== 'catalogue') {
  nextButton = currentButton.replace(ariaMatch[0], 'aria-controls="catalogue"');
} else {
  nextButton = currentButton;
}
if (nextButton !== currentButton) {
  homepage = homepage.replace(currentButton, nextButton);
  await fs.writeFile(homepagePath, homepage, 'utf8');
}
const verifiedButton = homepage.match(allButtonPattern)?.[0] || '';
if (!/aria-controls=["']catalogue["']/i.test(verifiedButton)) throw new Error('ALL shortcut is not connected to the catalogue target after patching.');
console.log('ALL shortcut is connected to #catalogue with aria-controls.');

let health = await fs.readFile(healthPath, 'utf8');
const headerStart = health.indexOf("await run('Homepage response headers'");
const headerEndToken = "}, 'Security');";
const headerEnd = health.indexOf(headerEndToken, headerStart);
if (headerStart < 0 || headerEnd < 0) throw new Error('Health Check homepage-header diagnostic was not found.');
let headerBlock = health.slice(headerStart, headerEnd + headerEndToken.length);
const rangeHeader = "headers: { Range: 'bytes=0-0' },";
const rangeCount = headerBlock.split(rangeHeader).length - 1;
if (rangeCount === 1) {
  headerBlock = headerBlock.replace(rangeHeader, '');
} else if (rangeCount !== 0 || !headerBlock.includes('CURIOID_HEADER_PROBE_NO_RANGE_V1')) {
  throw new Error('Expected exactly one one-byte Range header in the homepage diagnostic; found ' + rangeCount + '.');
}
if (!headerBlock.includes('fetch(location.href,') || !headerBlock.includes("method: 'GET'") || headerBlock.includes("method: 'HEAD'")) {
  throw new Error('Homepage security-header probe must use a same-origin GET request.');
}
if (!headerBlock.includes('CURIOID_HEADER_PROBE_NO_RANGE_V1')) {
  headerBlock = headerBlock.replace("await run('Homepage response headers', async () => {",
    "await run('Homepage response headers', async () => {\n        // CURIOID_HEADER_PROBE_NO_RANGE_V1: avoid unreliable one-byte Range probes; read one streamed byte then cancel.");
}
health = health.slice(0, headerStart) + headerBlock + health.slice(headerEnd + headerEndToken.length);
await fs.writeFile(healthPath, health, 'utf8');

const healthBytes = await fs.readFile(healthPath);
const healthSri = sri(healthBytes, 'sha384');
const healthKey = sha256(healthBytes).slice(0, 16);
let panel = await fs.readFile(panelPath, 'utf8');
const integrityPattern = /script\.integrity\s*=\s*(["'])sha384-[A-Za-z0-9+/=]+\1/g;
const integrityMatches = [...panel.matchAll(integrityPattern)];
if (integrityMatches.length !== 1) throw new Error('Expected exactly one lazy Health Check SRI pin in site-control-panel.js; found ' + integrityMatches.length + '.');
const versionPattern = /url\.searchParams\.set\(\s*(["'])v\1\s*,\s*(["'])[a-f0-9]{16}\2\s*\)/g;
const versionMatches = [...panel.matchAll(versionPattern)];
if (versionMatches.length !== 1) throw new Error('Expected exactly one lazy Health Check cache key in site-control-panel.js; found ' + versionMatches.length + '.');
panel = panel.replace(integrityPattern, "script.integrity = '" + healthSri + "'");
panel = panel.replace(versionPattern, "url.searchParams.set('v', '" + healthKey + "')");
await fs.writeFile(panelPath, panel, 'utf8');
const panelSri = sri(await fs.readFile(panelPath), 'sha384');

let htmlCount = 0;
let panelPinCount = 0;
async function walk(directory) {
  for (const entry of await fs.readdir(directory, {withFileTypes:true})) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await walk(file); continue; }
    if (!entry.isFile() || !/\.html?$/i.test(entry.name)) continue;
    let html = await fs.readFile(file, 'utf8');
    const next = html.replace(/<script\b(?=[^>]*data-curioid-panel-bootstrap)[^>]*>/gi, tag => {
      const pin = tag.match(/\bdata-panel-sri\s*=\s*(["'])(.*?)\1/i);
      if (!pin) throw new Error('Lazy Control Panel metadata has no data-panel-sri attribute: ' + file);
      panelPinCount += 1;
      return tag.replace(pin[0], 'data-panel-sri="' + panelSri + '"');
    });
    if (next !== html) {
      await fs.writeFile(file, next, 'utf8');
      htmlCount += 1;
    }
  }
}
await walk(dist);
if (panelPinCount < 1) throw new Error('No HTML page declared the lazy Control Panel SRI pin.');
const finalPanel = await fs.readFile(panelPath, 'utf8');
if (!finalPanel.includes("script.integrity = '" + healthSri + "'")
  || !finalPanel.includes("url.searchParams.set('v', '" + healthKey + "')")) {
  throw new Error('Health Check SRI/cache key were not refreshed in the lazy loader.');
}
if (!health.includes('CURIOID_HEADER_PROBE_NO_RANGE_V1')) throw new Error('No-Range header probe marker was not written.');
if (headerBlock.includes("headers: { Range: 'bytes=0-0' }")) throw new Error('Homepage header probe still contains a one-byte Range request.');
console.log('Health Check header probe now uses an ordinary same-origin GET; the response body is cancelled after one byte.');
console.log('Refreshed lazy module pins: Health Check ' + healthSri + ' / ' + healthKey + '; Control Panel ' + panelSri + '; ' + panelPinCount + ' HTML pin(s), ' + htmlCount + ' HTML file(s) updated.');
