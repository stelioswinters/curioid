import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const projectRoot = process.cwd();
const server = spawn(process.execPath, ['../../.github/scripts/static-preview-server.mjs', 'dist', '4322'], {
  cwd: projectRoot,
  stdio: ['ignore', 'inherit', 'inherit'],
});
const baseUrl = 'http://127.0.0.1:4322/curioid/';

async function waitForPreview() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Thumbnail preview server exited with ${server.exitCode}`);
    try {
      const response = await fetch(baseUrl, { signal: AbortSignal.timeout(2500) });
      if (response.ok) return;
    } catch {}
    await delay(1000);
  }
  throw new Error('Production preview did not start for app thumbnail capture.');
}

function runNode(script, args = [], command = process.execPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, [script, ...args], { cwd: projectRoot, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${script} exited with ${code ?? signal}`));
    });
  });
}

try {
  await waitForPreview();
  await runNode('../../.github/scripts/generate-app-thumbnails.mjs', [projectRoot, baseUrl]);
} finally {
  server.kill('SIGTERM');
  await Promise.race([
    new Promise((resolve) => server.once('exit', resolve)),
    delay(5000),
  ]);
}

await runNode('astro', ['build'], 'npx');

const fs = await import('node:fs/promises');
const path = await import('node:path');
const ids = [];
for (const filename of await fs.readdir(path.join(projectRoot, 'src/data/experiences'))) {
  if (!filename.endsWith('.json')) continue;
  const records = JSON.parse(await fs.readFile(path.join(projectRoot, 'src/data/experiences', filename), 'utf8'));
  ids.push(...records.map((record) => record.id));
}
const missing = [];
for (const id of ids) {
  try {
    const info = await fs.stat(path.join(projectRoot, 'dist/app-thumbnails', `${id}.webp`));
    if (info.size < 4000) missing.push(`${id} (undersized)`);
  } catch {
    missing.push(id);
  }
}
assert.equal(missing.length, 0, `Production build is missing real app screenshots: ${missing.join(', ')}`);
const homepage = await fs.readFile(path.join(projectRoot, 'dist/index.html'), 'utf8');
assert.ok(homepage.includes('app-thumbnails/'), 'Homepage HTML does not reference the generated app screenshots.');
console.log(`Verified ${ids.length} real app screenshots in the final production output.`);
