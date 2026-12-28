#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(process.argv[2] || 'website');
const emDash = String.fromCharCode(0x2014);
const textExtensions = new Set([
  '.astro', '.css', '.html', '.js', '.json', '.md', '.mjs', '.sh',
  '.map', '.svg', '.toml', '.ts', '.tsx', '.txt', '.webmanifest', '.xml', '.yaml', '.yml',
]);
const jsExtensions = new Set(['.js', '.mjs', '.cjs']);
const failures = [];
let textFiles = 0;
let javascriptFiles = 0;
let jsonFiles = 0;
let shellFiles = 0;
let protectedDuoEmDashCount = 0;

function packageType(directory) {
  let current = directory;
  while (current === root || current.startsWith(root + path.sep)) {
    const packageFile = path.join(current, 'package.json');
    if (fs.existsSync(packageFile)) {
      try { return JSON.parse(fs.readFileSync(packageFile, 'utf8')).type === 'module'; }
      catch (error) {
        failures.push(packageFile + ': invalid package.json: ' + String(error.message || error));
        return false;
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return false;
}

function checkJavaScript(file, source) {
  const extension = path.extname(file).toLowerCase();
  const modes = extension === '.mjs'
    ? ['module']
    : extension === '.cjs'
      ? ['script']
      : packageType(path.dirname(file)) ? ['module'] : ['script', 'module'];
  let lastError = '';
  for (const mode of modes) {
    const args = mode === 'module' ? ['--input-type=module', '--check'] : ['--check'];
    const result = spawnSync(process.execPath, args, {
      input: source,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    });
    if (result.status === 0) return;
    lastError = (result.stderr || result.stdout || 'Node syntax check failed').trim().split(String.fromCharCode(10)).slice(-14).join(String.fromCharCode(10));
  }
  failures.push(file + ': JavaScript syntax error\n' + lastError);
}

function checkShell(file) {
  const result = spawnSync('bash', ['-n', file], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) {
    const details = (result.stderr || result.stdout || 'Bash syntax check failed').trim().split('\\n').slice(-5).join('\\n');
    failures.push(file + ': shell syntax error\\n' + details);
  }
}

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['.git', 'node_modules', '.astro', 'dist', 'coverage'].includes(entry.name)) walk(file);
      continue;
    }
    if (!entry.isFile()) continue;
    const extension = path.extname(entry.name).toLowerCase();
    if (!textExtensions.has(extension)) continue;
    let source;
    try { source = fs.readFileSync(file, 'utf8'); }
    catch (error) {
      failures.push(file + ': could not read source: ' + String(error.message || error));
      continue;
    }
    if (source.includes('\0')) continue;
    textFiles += 1;
    if (source.includes(emDash)) {
      const normalizedPath = file.split(path.sep).join('/');
      if (normalizedPath.endsWith('/apps/duo/duo-property-rush.js')) {
        protectedDuoEmDashCount += source.split(emDash).length - 1;
      } else {
        failures.push(file + ': contains an em dash.');
      }
    }
    if (extension === '.json' || extension === '.webmanifest' || extension === '.map') {
      try { JSON.parse(source); jsonFiles += 1; }
      catch (error) { failures.push(file + ': invalid JSON: ' + String(error.message || error)); }
    }
    if (jsExtensions.has(extension)) {
      javascriptFiles += 1;
      checkJavaScript(file, source);
    }
    if (extension === '.sh') {
      shellFiles += 1;
      checkShell(file);
    }
  }
}

if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  throw new Error('Source directory does not exist: ' + root);
}
walk(root);
if (failures.length) {
  console.error('Source audit found ' + failures.length + ' issue(s):');
  for (const failure of failures.slice(0, 60)) console.error('\n' + failure);
  if (failures.length > 60) console.error('\nAdditional issues: ' + (failures.length - 60));
  process.exitCode = 1;
} else {
  console.log('Source audit passed: ' + textFiles + ' text files, ' + javascriptFiles + ' JavaScript files syntax-checked, ' + shellFiles + ' shell files checked, ' + jsonFiles + ' JSON/map files parsed, no em dashes outside protected DUO source (' + protectedDuoEmDashCount + ' retained until output normalization).');
}
