#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = path.resolve(process.argv[2] || 'website/v2/dist');
const failures = [];
const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'curioid-inline-syntax-'));
let pages = 0;
let executableScripts = 0;
let jsonScripts = 0;

function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file, files);
    else if (entry.isFile() && /\.html?$/i.test(entry.name)) files.push(file);
  }
  return files;
}
function scriptType(attributes) {
  return attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim().toLowerCase() || '';
}
function previewAtLine(source, lineNumber) {
  const lines = source.split(/\r?\n/);
  const target = Math.max(1, Math.min(lines.length, Number(lineNumber) || lines.length));
  const start = Math.max(1, target - 3);
  const end = Math.min(lines.length, target + 3);
  return lines.slice(start - 1, end).map((line, index) =>
    String(start + index).padStart(4, ' ') + ' | ' + line.slice(0, 360)
  ).join('\n');
}

try {
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error('Production output directory does not exist: ' + root);
  }
  for (const file of walk(root)) {
    pages += 1;
    const html = fs.readFileSync(file, 'utf8');
    let index = 0;
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      index += 1;
      const attributes = match[1] || '';
      const source = match[2] || '';
      if (/\bsrc\s*=/i.test(attributes) || !source.trim()) continue;
      const type = scriptType(attributes);
      if (/^(?:application\/(?:ld\+json|json)|importmap|speculationrules)$/.test(type)) {
        jsonScripts += 1;
        continue;
      }
      if (type && type !== 'module' && !/(?:java|ecma)script/i.test(type)) continue;
      executableScripts += 1;
      const module = type === 'module';
      const extension = module ? '.mjs' : '.cjs';
      const temporaryFile = path.join(temporaryRoot, 'inline-' + executableScripts + extension);
      fs.writeFileSync(temporaryFile, source, 'utf8');
      const checked = spawnSync(process.execPath, ['--check', temporaryFile], {
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
      });
      if (checked.status === 0) continue;
      const output = (checked.stderr || checked.stdout || 'Node syntax checker failed').trim();
      const locationLine = output.split('\n').find(line => line.startsWith(temporaryFile + ':')) || '';
      const lineText = locationLine.slice(temporaryFile.length + 1).split(':')[0];
      const lineNumber = /^\d+$/.test(lineText) ? Number(lineText) : 0;
      const hash = 'sha256-' + createHash('sha256').update(source, 'utf8').digest('base64');
      failures.push({
        file: path.relative(root, file).split(path.sep).join('/'),
        scriptIndex: index,
        type: module ? 'module' : 'classic',
        hash,
        characters: source.length,
        line: lineNumber || null,
        error: output.split('\n').slice(-12).join('\n'),
        sourceContext: previewAtLine(source, lineNumber || source.split(/\r?\n/).length),
        sourceStart: source.slice(0, 450),
        sourceEnd: source.slice(-1200),
      });
    }
  }
} finally {
  fs.rmSync(temporaryRoot, { recursive: true, force: true });
}

if (failures.length) {
  console.error('Inline script syntax audit found ' + failures.length + ' invalid inline script(s) across ' + pages + ' HTML page(s).');
  for (const failure of failures.slice(0, 40)) {
    console.error('\nFAIL ' + failure.file + ' script#' + failure.scriptIndex + ' ' + failure.type +
      ' ' + failure.characters + ' chars ' + failure.hash + (failure.line ? ' line ' + failure.line : '') +
      '\n' + failure.error + '\nContext:\n' + failure.sourceContext +
      '\nStart:\n' + failure.sourceStart + '\nEnd:\n' + failure.sourceEnd);
  }
  if (failures.length > 40) console.error('Additional inline-script syntax failures: ' + (failures.length - 40));
  process.exitCode = 1;
} else {
  console.log('Inline script syntax audit passed: ' + executableScripts + ' executable inline scripts checked across ' +
    pages + ' HTML pages; ' + jsonScripts + ' JSON/import-map scripts classified separately.');
}
