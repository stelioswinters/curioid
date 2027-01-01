import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const scriptPath = path.join(dist, 'games', 'apps', 'curioids', 'curioids-app.js');
const htmlPath = path.join(dist, 'games', 'curioids.html');
const marker = 'CURIOID_CURIOIDS_REPLAY_NO_SYNC_LAYOUT_V1';
const anchor = '        void content.offsetWidth;';
let changed = false;

let script = fs.readFileSync(scriptPath, 'utf8');
if (script.includes(marker)) {
  if (script.includes(anchor)) {
    throw new Error('Curioids replay marker exists but forced layout read remains.');
  }
} else {
  const count = script.split(anchor).length - 1;
  if (count !== 1) {
    throw new Error('Expected exactly one forced Curioids battle-replay layout read; found ' + count + '.');
  }
  script = script.replace(
    anchor,
    '        // New replay nodes start their CSS animations on insertion; a synchronous width read only forces a full-document layout.\n' +
    '        /* ' + marker + ' */'
  );
  fs.writeFileSync(scriptPath, script, 'utf8');
  changed = true;
}

const finalScript = fs.readFileSync(scriptPath);
const finalSource = finalScript.toString('utf8');
if (!finalSource.includes(marker) || finalSource.includes(anchor)) {
  throw new Error('Curioids replay optimization did not remove the forced synchronous layout read.');
}

let html = fs.readFileSync(htmlPath, 'utf8');
const tags = html.match(/<script\b[^>]*\bid=["']curioid-curioids-app["'][^>]*>/gi) || [];
if (tags.length !== 1) throw new Error('Expected exactly one SRI-pinned Curioids application script tag; found ' + tags.length + '.');
const tag = tags[0];
if (!/\bsrc=["']apps\/curioids\/curioids-app\.js["']/i.test(tag)) {
  throw new Error('Curioids application script tag no longer points at the expected first-party runtime.');
}
const integrity = tag.match(/\bintegrity=["']([^"']+)["']/i);
if (!integrity || !/^sha384-[A-Za-z0-9+/=]+$/.test(integrity[1])) {
  throw new Error('Curioids application script is missing its expected SHA-384 SRI pin.');
}
const nextIntegrity = 'sha384-' + crypto.createHash('sha384').update(finalScript).digest('base64');
const nextTag = tag.replace(integrity[0], 'integrity="' + nextIntegrity + '"');
if (nextTag !== tag) {
  html = html.replace(tag, nextTag);
  fs.writeFileSync(htmlPath, html, 'utf8');
} else if (integrity[1] !== nextIntegrity) {
  throw new Error('Curioids SHA-384 SRI refresh did not update the script tag.');
}
const publishedTag = (fs.readFileSync(htmlPath, 'utf8').match(/<script\b[^>]*\bid=["']curioid-curioids-app["'][^>]*>/i) || [])[0] || '';
if (!publishedTag.includes('integrity="' + nextIntegrity + '"')) {
  throw new Error('Curioids script SRI does not match the optimized runtime bytes.');
}
console.log(changed
  ? 'Removed the battle-replay forced synchronous layout read and refreshed Curioids SHA-384 SRI.'
  : 'Verified Curioids battle-replay layout optimization and matching SHA-384 SRI.');
