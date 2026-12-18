import { copyFile, mkdir, stat, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const projectRoot = process.cwd();
const repositoryRoot = path.resolve(projectRoot, '..');
const sourceScript = path.resolve(repositoryRoot, 'apps/audio/vocal-lexicon.js');
const sourceData = path.resolve(repositoryRoot, 'data/audio/vocal-lexicon-data.json');
const scriptOutput = path.resolve(projectRoot, 'public/generated/audio/vocal-lexicon.js');
const dataOutput = path.resolve(projectRoot, 'public/generated/data/audio/vocal-lexicon-data.json');
const expectedDataSha256 = '0a9c758a0ca06a83ca318d8bb38e8703518a5a4b705a449be45be0914bfeb5ee';
const expectedSri = 'sha256-Cpx1igygaoPKMY2Ls46HA1GKWktwWkSb5FvgkUv+te4=';

const [script, data] = await Promise.all([
  readFile(sourceScript),
  readFile(sourceData),
]);
const digest = createHash('sha256').update(data).digest('hex');
if (digest !== expectedDataSha256) {
  throw new Error('The shared pronunciation data no longer matches its pinned SHA-256. Do not copy unverified dictionary bytes.');
}
const sourceText = script.toString('utf8');
if (!sourceText.includes(expectedDataSha256) || !sourceText.includes(expectedSri)) {
  throw new Error('The shared pronunciation loader no longer pins the expected data SHA-256 and SRI.');
}
if (sourceText.includes(String.fromCodePoint(0x2014))) {
  throw new Error('The shared pronunciation loader contains an em dash.');
}

await Promise.all([
  mkdir(path.dirname(scriptOutput), { recursive: true }),
  mkdir(path.dirname(dataOutput), { recursive: true }),
]);
await Promise.all([
  copyFile(sourceScript, scriptOutput),
  copyFile(sourceData, dataOutput),
]);
const [builtScript, builtData] = await Promise.all([stat(scriptOutput), stat(dataOutput)]);
console.log('Sound Garden shared pronunciation assets verified and staged:', builtScript.size + ' byte loader, ' + builtData.size + ' byte data.');
