import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { brotliDecompressSync } from 'node:zlib';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'src/assets/stratum-v');
const chunks = ['chunk-01.b64', 'chunk-02.b64', 'chunk-03.b64', 'chunk-04.b64'];
const encoded = (await Promise.all(chunks.map(name => readFile(path.join(sourceDir, name), 'utf8')))).join('');
assert.equal(encoded.length, 16504, 'STRATUM V source archive length changed.');
const html = brotliDecompressSync(Buffer.from(encoded, 'base64')).toString('utf8');
const digest = createHash('sha256').update(html).digest('hex');
assert.equal(Buffer.byteLength(html, 'utf8'), 54270, 'STRATUM V UTF-8 output byte size changed unexpectedly.');
assert.equal(digest, '793dab57377ff2fe95a2f10ccedd45e21edd55115269e88b0b49b994441399a2',
  'STRATUM V source checksum does not match the reviewed 2.1 source.');
assert.ok(html.includes('STRATUM V'), 'STRATUM V source is incomplete.');
assert.ok(!html.includes('\u2014'), 'STRATUM V source must not contain em dashes.');
const outputDir = path.join(root, 'public/games');
await mkdir(outputDir, { recursive: true });
const output = path.join(outputDir, 'stratum-v.html');
await writeFile(output, html, 'utf8');
console.log('STRATUM V 2.1 asset generated: ' + path.relative(root, output) + ' (' + html.length + ' bytes, sha256 ' + digest + ').');
