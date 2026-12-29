#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const headersPath = path.join(dist, '_headers');
const styleHashes = [
  'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ=',
  'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo=',
  'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc=',
].map(value => "'" + value + "'");

const htmlTargets = [
  path.join(dist, 'games/stillwater.html'),
  path.join(dist, 'apps/stillwater/index.html'),
].filter(file => fs.existsSync(file));
if (!htmlTargets.length) throw new Error('No built Stillwater HTML route was found.');

function isHashableInlineScript(attributes) {
  if (/\bsrc\s*=/i.test(attributes)) return false;
  const type = (attributes.match(/\btype\s*=\s*(["'])(.*?)\1/i)?.[2] || '')
    .trim().toLowerCase().split(';', 1)[0].trim();
  return !type || type === 'module' || type === 'importmap' ||
    type === 'speculationrules' || /(?:java|ecma)script/i.test(type);
}

const scriptHashSet = new Set();
let inlineScriptCount = 0;
for (const file of htmlTargets) {
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attributes = match[1] || '';
    const source = match[2] || '';
    if (!isHashableInlineScript(attributes) || !source.trim()) continue;
    const digest = createHash('sha256').update(source, 'utf8').digest('base64');
    if (!/^[A-Za-z0-9+/]{43}=$/.test(digest)) {
      throw new Error('Could not derive a valid Stillwater inline-script CSP hash for ' + file);
    }
    scriptHashSet.add("'sha256-" + digest + "'");
    inlineScriptCount += 1;
  }
}
const scriptHashes = [...scriptHashSet].sort();
if (!scriptHashes.length) throw new Error('No hashable inline scripts were found in the built Stillwater routes.');

function effectiveScriptDirectiveName(policy) {
  for (const name of ['script-src-elem', 'script-src', 'default-src']) {
    if (new RegExp('(?:^|;)\\s*' + name + '\\s+', 'i').test(policy)) return name;
  }
  throw new Error('Stillwater CSP has no script-src-elem, script-src or default-src directive.');
}

function addExactHashes(policy, directiveName, hashTokens, { removeUnsafeInline = false } = {}) {
  const pattern = new RegExp('(^|;)\\s*' + directiveName + '\\s+([^;]*)', 'i');
  const match = policy.match(pattern);
  if (!match) throw new Error('The active CSP is missing ' + directiveName + '.');
  let sources = match[2].trim().split(/\\s+/).filter(Boolean);
  if (removeUnsafeInline) sources = sources.filter(source => source !== "'unsafe-inline'");
  if (directiveName.startsWith('script-') || directiveName === 'default-src') {
    if (sources.includes("'unsafe-inline'") || sources.includes("'unsafe-eval'")) {
      throw new Error('Stillwater script CSP must remain free of unsafe-inline and unsafe-eval in ' + directiveName + '.');
    }
  }
  let added = 0;
  for (const hash of hashTokens) {
    if (!sources.includes(hash)) {
      sources.push(hash);
      added += 1;
    }
  }
  return {
    policy: policy.replace(match[0], match[1] + directiveName + ' ' + sources.join(' ')),
    added,
  };
}

if (!fs.existsSync(headersPath)) throw new Error('Production Pages _headers file is missing.');
const lines = fs.readFileSync(headersPath, 'utf8').split(/\r?\n/);
let activePattern = '';
let headerMatches = 0;
let headerStyleAdditions = 0;
let headerScriptAdditions = 0;
const updatedLines = lines.map(line => {
  if (line.trim() && !/^\s/.test(line)) {
    activePattern = line.trim();
    return line;
  }
  if (activePattern !== '/*') return line;
  const match = line.match(/^(\s*Content-Security-Policy:\s*)(.*)$/i);
  if (!match) return line;

  const withStyles = addExactHashes(match[2], 'style-src-elem', styleHashes, { removeUnsafeInline: true });
  const scriptDirectiveName = effectiveScriptDirectiveName(withStyles.policy);
  const withScripts = addExactHashes(withStyles.policy, scriptDirectiveName, scriptHashes);
  headerMatches += 1;
  headerStyleAdditions += withStyles.added;
  headerScriptAdditions += withScripts.added;
  return match[1] + withScripts.policy;
});
if (headerMatches !== 1) {
  throw new Error('Expected exactly one global /* Content-Security-Policy header, found ' + headerMatches + '.');
}
const finalHeaderLine = updatedLines.find(line => /^\s*Content-Security-Policy:/i.test(line));
if (!finalHeaderLine || Buffer.byteLength(finalHeaderLine, 'utf8') > 2000) {
  throw new Error('Updated Pages CSP header exceeds Cloudflare Pages _headers line limit.');
}
const finalCsp = finalHeaderLine.replace(/^\s*Content-Security-Policy:\s*/i, '');
for (const hash of styleHashes) {
  if (!finalCsp.includes(hash)) throw new Error('Global response CSP is missing an observed Stillwater style hash: ' + hash);
}
const finalScriptName = effectiveScriptDirectiveName(finalCsp);
const finalScript = finalCsp.match(new RegExp('(?:^|;)\\s*' + finalScriptName + '\\s+([^;]*)', 'i'));
const finalScriptSources = finalScript?.[1].trim().split(/\\s+/) || [];
if (finalScriptSources.includes("'unsafe-inline'") || finalScriptSources.includes("'unsafe-eval'")) {
  throw new Error('Global Stillwater script CSP contains unsafe-inline or unsafe-eval.');
}
for (const hash of scriptHashes) {
  if (!finalScriptSources.includes(hash)) {
    throw new Error('Global response CSP is missing an observed Stillwater inline-script hash: ' + hash);
  }
}
if (!/object-src\s+'none'/i.test(finalCsp) ||
    !/base-uri\s+'self'/i.test(finalCsp) ||
    !/frame-ancestors\s+'self'/i.test(finalCsp) ||
    /style-src-elem[^;]*'unsafe-inline'/i.test(finalCsp)) {
  throw new Error('The updated global CSP did not preserve its restrictive security directives.');
}
fs.writeFileSync(headersPath, updatedLines.join('\n'), 'utf8');

let metaMatches = 0;
let metaStyleAdditions = 0;
let metaScriptAdditions = 0;
for (const file of htmlTargets) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<meta\b[^>]*>/gi, tag => {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) return tag;
    let foundContent = false;
    const updatedTag = tag.replace(/(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i, (whole, prefix, quote, value) => {
      foundContent = true;
      let policy = value;
      const styleDirectiveName = /(?:^|;)\s*style-src-elem\s+/i.test(policy)
        ? 'style-src-elem'
        : 'style-src';
      if (new RegExp('(?:^|;)\\s*' + styleDirectiveName + '\\s+', 'i').test(policy)) {
        const updatedStyle = addExactHashes(policy, styleDirectiveName, styleHashes, { removeUnsafeInline: true });
        policy = updatedStyle.policy;
        metaStyleAdditions += updatedStyle.added;
      }
      const scriptDirectiveName = effectiveScriptDirectiveName(policy);
      const updatedScript = addExactHashes(policy, scriptDirectiveName, scriptHashes);
      policy = updatedScript.policy;
      metaScriptAdditions += updatedScript.added;
      metaMatches += 1;
      return prefix + quote + policy + quote;
    });
    if (!foundContent) throw new Error('Stillwater CSP meta tag has no content attribute: ' + file);
    return updatedTag;
  });
  fs.writeFileSync(file, html, 'utf8');
}
if (metaMatches < 1) throw new Error('No enforced Stillwater CSP meta policies were updated.');

for (const file of htmlTargets) {
  const html = fs.readFileSync(file, 'utf8');
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) continue;
    const content = tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
    const policy = content?.[2] || '';
    const styleElement = policy.match(/(?:^|;)\s*style-src-elem\s+([^;]*)/i);
    const style = styleElement || policy.match(/(?:^|;)\s*style-src\s+([^;]*)/i);
    if (!style || style[1].includes("'unsafe-inline'")) {
      throw new Error('Stillwater meta CSP has no valid restrictive style directive in ' + file);
    }
    for (const hash of styleHashes) {
      if (!style[1].includes(hash)) throw new Error('Stillwater meta style directive is missing an approved hash in ' + file + ': ' + hash);
    }
    const scriptDirectiveName = effectiveScriptDirectiveName(policy);
    const script = policy.match(new RegExp('(?:^|;)\\s*' + scriptDirectiveName + '\\s+([^;]*)', 'i'));
    if (!script || script[1].includes("'unsafe-inline'") || script[1].includes("'unsafe-eval'")) {
      throw new Error('Stillwater meta CSP has no valid restrictive script directive in ' + file);
    }
    for (const hash of scriptHashes) {
      if (!script[1].split(/\\s+/).includes(hash)) {
        throw new Error('Stillwater meta script directive is missing an exact inline-script hash in ' + file + ': ' + hash);
      }
    }
  }
}

console.log(
  'Stillwater CSP repaired with exact hashes: ' +
  headerStyleAdditions + ' global style hash additions, ' +
  headerScriptAdditions + ' global inline-script hash additions, ' +
  metaStyleAdditions + ' meta style hash additions, ' +
  metaScriptAdditions + ' meta inline-script hash additions; ' +
  inlineScriptCount + ' inline script instance(s), ' + scriptHashes.length + ' unique script hash(es) across ' +
  htmlTargets.length + ' route file(s). No unsafe-inline/unsafe-eval was added.'
);
