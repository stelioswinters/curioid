import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

const projectRoot = process.cwd();
const partPaths = Array.from({ length: 6 }, (_, index) =>
  path.join(projectRoot, 'source', `duo-online-pilot-source.part${String(index + 1).padStart(2, '0')}`),
);
const expectedSha256 = '2011fb38f5e17098099fe7d4a813785dd363c881dc56c8e5833c584119ec3ac4';
const encoded = (await Promise.all(partPaths.map(file => readFile(file, 'utf8')))).join('').replace(/\s+/g, '');
const compressed = Buffer.from(encoded, 'base64');
const actualSha256 = createHash('sha256').update(compressed).digest('hex');
if (actualSha256 !== expectedSha256) {
  throw new Error('The DUO Online Pilot source bundle failed its SHA-256 integrity check.');
}

const bundle = JSON.parse(gunzipSync(compressed).toString('utf8'));
if (bundle.format !== 'curioid-duo-online-pilot-source' || bundle.version !== 1 ||
    !bundle.files || typeof bundle.files !== 'object' || Array.isArray(bundle.files)) {
  throw new Error('The DUO Online Pilot source bundle has an unsupported manifest.');
}

let restored = 0;
for (const [sourcePath, contents] of Object.entries(bundle.files)) {
  if (!sourcePath.startsWith('v2/') || sourcePath.includes('..') || typeof contents !== 'string') {
    throw new Error(`The DUO Online Pilot source bundle contains an unsafe entry: ${sourcePath}`);
  }
  const relativePath = sourcePath.slice(3);
  const destination = path.resolve(projectRoot, relativePath);
  if (!destination.startsWith(`${projectRoot}${path.sep}`)) {
    throw new Error(`The DUO Online Pilot source entry escaped the project root: ${sourcePath}`);
  }
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, contents, 'utf8');
  restored += 1;
}

if (restored !== 9) throw new Error(`Expected 9 DUO Online Pilot source files, restored ${restored}.`);
console.log(`Restored ${restored} DUO Online Pilot source files from the verified source bundle.`);
