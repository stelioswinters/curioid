#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
const digest = (algorithm, bytes, encoding) => createHash(algorithm).update(bytes).digest(encoding);
const names = ['projects-core.js','projects-category-operating-systems.js','projects-styles.css','duo.html','index.html','site-runtime-current.js','service-worker-current.js'];
const data = {};
for (const name of names) data[name] = await readFile(name);
const hex = name => digest('sha256', data[name], 'hex');
const sri = name => digest('sha384', data[name], 'base64');
function replaceRequired(source, oldValue, newValue, label, min = 1) {
  const count = source.split(oldValue).length - 1;
  if (count < min) throw new Error(label + ': expected at least ' + min + ' matches, got ' + count);
  return source.split(oldValue).join(newValue);
}
function getRuntimeDescriptor(source, file, includeIntegrity) {
  const marker = 'file: "' + file + '", hash: "';
  const at = source.indexOf(marker);
  if (at < 0) throw new Error('Runtime descriptor missing: ' + file);
  const start = at + marker.length;
  const end = source.indexOf('"', start);
  const result = { hash: source.slice(start, end) };
  if (includeIntegrity) {
    const integrityMarker = 'integrity: "sha384-';
    const integrityAt = source.indexOf(integrityMarker, end);
    if (integrityAt < 0) throw new Error('Runtime SRI missing: ' + file);
    const integrityStart = integrityAt + integrityMarker.length;
    const integrityEnd = source.indexOf('"', integrityStart);
    result.integrity = source.slice(integrityStart, integrityEnd);
  }
  return result;
}
let runtime = data['site-runtime-current.js'].toString('utf8');
const coreOld = getRuntimeDescriptor(runtime, 'projects-core.js', true);
const osOld = getRuntimeDescriptor(runtime, 'projects-category-operating-systems.js', true);
const cssOld = getRuntimeDescriptor(runtime, 'projects-styles.css', false);
runtime = replaceRequired(runtime, coreOld.hash, hex('projects-core.js'), 'core runtime hash', 2);
runtime = replaceRequired(runtime, 'sha384-' + coreOld.integrity, 'sha384-' + sri('projects-core.js'), 'core runtime SRI');
runtime = replaceRequired(runtime, osOld.hash, hex('projects-category-operating-systems.js'), 'OS runtime hash');
runtime = replaceRequired(runtime, 'sha384-' + osOld.integrity, 'sha384-' + sri('projects-category-operating-systems.js'), 'OS runtime SRI');
runtime = replaceRequired(runtime, cssOld.hash, hex('projects-styles.css'), 'stylesheet runtime hash');
const cssSriMarker = "const PROJECT_STYLES_SRI = '";
const cssSriAt = runtime.indexOf(cssSriMarker);
if (cssSriAt < 0) throw new Error('Project stylesheet SRI descriptor missing.');
const cssSriStart = cssSriAt + cssSriMarker.length;
const cssSriEnd = runtime.indexOf("'", cssSriStart);
const oldCssSRI = runtime.slice(cssSriStart, cssSriEnd);
runtime = replaceRequired(runtime, cssSriMarker + oldCssSRI + "'", cssSriMarker + 'sha384-' + sri('projects-styles.css') + "'", 'stylesheet runtime SRI');
const runtimeBytes = Buffer.from(runtime, 'utf8');
const runtimeHash = digest('sha256', runtimeBytes, 'hex');
const runtimeSRI = digest('sha384', runtimeBytes, 'base64');

let index = data['index.html'].toString('utf8');
const runtimeUrlMarker = 'site-runtime-current.js?v=sha256-';
const runtimeUrlAt = index.indexOf(runtimeUrlMarker);
if (runtimeUrlAt < 0) throw new Error('Homepage runtime preload URL missing.');
const hashStart = runtimeUrlAt + runtimeUrlMarker.length;
const hashEnd = index.indexOf('"', hashStart);
const oldRuntimeHash = index.slice(hashStart, hashEnd);
index = replaceRequired(index, runtimeUrlMarker + oldRuntimeHash, runtimeUrlMarker + runtimeHash, 'homepage runtime URL');
const runtimeTags = /<(?:link|script)\b[^>]*\b(?:href|src)=["']site-runtime-current\.js\?v=sha256-[^"']+["'][^>]*>/gi;
let runtimeTagCount = 0;
index = index.replace(runtimeTags, tag => {
  const match = tag.match(/\bintegrity=(["'])(sha256|sha384)-([^"']+)\1/i);
  if (!match) throw new Error('Homepage runtime tag is missing its SRI pin.');
  const algorithm = match[2].toLowerCase();
  const nextDigest = digest(algorithm, runtimeBytes, 'base64');
  runtimeTagCount++;
  return tag.replace(match[0], 'integrity=' + match[1] + algorithm + '-' + nextDigest + match[1]);
});
if (runtimeTagCount !== 2) throw new Error('Expected two pinned homepage runtime tags, found ' + runtimeTagCount);

let duo = data['duo.html'].toString('utf8');
const inlineHashes = [];
for (const match of duo.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
  const attrs = match[1], body = match[2];
  if (/\bsrc\s*=/i.test(attrs) || !body.trim()) continue;
  if (/\btype\s*=\s*["'](?:application\/json|application\/ld\+json)["']/i.test(attrs)) continue;
  inlineHashes.push("'sha256-" + digest('sha256', Buffer.from(body, 'utf8'), 'base64') + "'");
}
if (!inlineHashes.length) throw new Error('DUO inline script not found; CSP update refused.');
const meta = duo.match(/<meta\b[^>]*http-equiv=["']content-security-policy["'][^>]*>/i);
if (!meta) throw new Error('DUO CSP meta element missing.');
const content = meta[0].match(/content="([^"]*)"/i);
if (!content) throw new Error('DUO CSP content attribute missing.');
let csp = content[1].replace(/&#x27;/g, "'");
const directive = csp.match(/script-src\s+([^;]*)/i);
if (!directive) throw new Error('DUO script-src CSP directive missing.');
const trusted = directive[1].split(/\s+/).filter(Boolean).filter(item => !/^'sha256-/i.test(item));
csp = csp.replace(/script-src\s+[^;]*/i, 'script-src ' + trusted.concat(inlineHashes).join(' '));
duo = duo.replace(meta[0], meta[0].replace(content[0], 'content="' + csp + '"'));

let worker = data['service-worker-current.js'].toString('utf8');
function setWorkerHash(file, nextHash) {
  const marker = '"' + file + '": "';
  const at = worker.indexOf(marker);
  if (at < 0) throw new Error('Service-worker hash entry missing: ' + file);
  const start = at + marker.length;
  const end = worker.indexOf('"', start);
  const oldHash = worker.slice(start, end);
  worker = replaceRequired(worker, marker + oldHash + '"', marker + nextHash + '"', 'service-worker hash ' + file);
}
setWorkerHash('projects-core.js', hex('projects-core.js'));
setWorkerHash('projects-category-operating-systems.js', hex('projects-category-operating-systems.js'));
setWorkerHash('projects-styles.css', hex('projects-styles.css'));
setWorkerHash('duo.html', digest('sha256', Buffer.from(duo, 'utf8'), 'hex'));
setWorkerHash('site-runtime-current.js', runtimeHash);
setWorkerHash('index.html', digest('sha256', Buffer.from(index, 'utf8'), 'hex'));

await writeFile('site-runtime-current.js', runtime);
await writeFile('service-worker-current.js', worker);
await writeFile('index.html', index);
await writeFile('duo.html', duo);
console.log('CURIOID release hashes synchronized.');
