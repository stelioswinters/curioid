#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const root = path.join(dist, 'hypnograft');
const required = [
  'index.html',
  'engine.mjs',
  'indexeddb-store.mjs',
  'storage-reconcile.mjs',
  'storage-epoch.mjs',
  'storage-keys.mjs',
];
for (const name of required) {
  const file = path.join(root, name);
  assert.ok(fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 0,
    'HYPNOGRAFT release is missing a required shell/module file: ' + name);
}
const modules = fs.readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.mjs'))
  .map(entry => path.join(root, entry.name))
  .sort();
assert.ok(modules.length >= 24,
  'Expected the complete HYPNOGRAFT module set (at least 24 .mjs files); found ' + modules.length);

const references = [];
const importPatterns = [
  /\b(?:import|export)\s+(?:[\s\S]*?\s+from\s*)?["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
];
for (const file of modules) {
  const checked = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(checked.status, 0,
    'HYPNOGRAFT module syntax check failed: ' + path.basename(file) + '\n' + (checked.stderr || checked.stdout || 'unknown error'));
  const source = fs.readFileSync(file, 'utf8');
  for (const pattern of importPatterns) {
    for (const match of source.matchAll(pattern)) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) continue;
      const clean = specifier.split(/[?#]/, 1)[0];
      const target = path.resolve(path.dirname(file), clean);
      const candidates = path.extname(target)
        ? [target]
        : [target, target + '.mjs', target + '.js', path.join(target, 'index.mjs'), path.join(target, 'index.js')];
      const found = candidates.find(candidate => {
        try { return fs.existsSync(candidate) && fs.statSync(candidate).isFile(); }
        catch { return false; }
      });
      assert.ok(found, 'HYPNOGRAFT local module import is missing: ' + path.basename(file) + ' -> ' + specifier);
      references.push({ from: path.basename(file), specifier, target: path.relative(root, found) });
    }
  }
}
const uniqueReferences = new Set(references.map(x => x.from + '|' + x.specifier));
console.log('HYPNOGRAFT release integrity passed: shell present, ' + modules.length +
  ' ES modules parsed, and ' + uniqueReferences.size + ' local module imports resolved.');
