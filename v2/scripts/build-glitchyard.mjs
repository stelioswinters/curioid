import assert from 'node:assert/strict';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = process.cwd();
const sourcePath = path.resolve(projectRoot, '../apps/creative/glitchyard-app.js');
const outputDirectory = path.resolve(projectRoot, 'public/generated');
const outputPath = path.join(outputDirectory, 'glitchyard-app.js');

const source = await readFile(sourcePath, 'utf8');
assert.ok(source.includes('window.CurioidGlitchyard'), 'The original GLITCHYARD global export is missing.');
assert.ok(source.includes('No remote APIs, telemetry, third-party CDNs, or persistence of entered content.'), 'The local-only source contract changed.');
const group = source.match(/const GLITCHYARD_TOOL_GROUPS = \[([\s\S]*?)\n  \];/);
assert.ok(group, 'The original GLITCHYARD tool registry is missing.');
const toolIds = [...group[1].matchAll(/^\s*\['([a-z0-9-]+)'/gm)].map(match => match[1]);
assert.equal(toolIds.length, 39, 'GLITCHYARD must ship all 39 original tools.');
assert.equal(new Set(toolIds).size, 39, 'GLITCHYARD tool IDs must remain unique.');

await mkdir(outputDirectory, { recursive: true });
await writeFile(outputPath, source, 'utf8');
const output = await stat(outputPath);
assert.equal(output.size, Buffer.byteLength(source), 'The packaged GLITCHYARD source must remain byte-for-byte identical.');
console.log('GLITCHYARD standalone source packaged:', output.size, 'bytes;', toolIds.length, 'tools.');
