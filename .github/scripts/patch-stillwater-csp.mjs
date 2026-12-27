#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const headersPath = path.join(dist, '_headers');
const hashes = [
  'sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ=',
  'sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo=',
  'sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc=',
].map(value => "'" + value + "'");

if (!fs.existsSync(headersPath)) throw new Error('Production Pages _headers file is missing.');

function addExactHashes(policy, preferredDirective, allowFallback = false) {
  const preferred = new RegExp('(^|;)\\s*' + preferredDirective + '\\s+([^;]*)', 'i');
  let directive = preferredDirective;
  let match = policy.match(preferred);
  if (!match && allowFallback && preferredDirective === 'style-src-elem') {
    const fallback = policy.match(/(^|;)\\s*style-src\\s+([^;]*)/i);
    if (fallback) {
      directive = 'style-src';
      match = fallback;
    }
  }
  if (!match && !allowFallback) {
    throw new Error('The active CSP is missing ' + preferredDirective + '.');
  }
  if (!match) {
    const addition = ' ' + hashes.join(' ');
    return {
      policy: policy.trimEnd() + '; ' + preferredDirective + " 'self' blob:" + addition,
      added: hashes.length,
    };
  }

  const sources = match[2].trim().split(/\s+/).filter(Boolean);
  if (sources.includes("'unsafe-inline'")) {
    throw new Error('Refusing to broaden a style policy that already uses unsafe-inline.');
  }
  let added = 0;
  for (const hash of hashes) {
    if (!sources.includes(hash)) {
      sources.push(hash);
      added += 1;
    }
  }
  return {
    policy: policy.replace(match[0], match[1] + directive + ' ' + sources.join(' ')),
    added,
  };
}

const lines = fs.readFileSync(headersPath, 'utf8').split(/\r?\n/);
let activePattern = '';
let headerMatches = 0;
let headerAdditions = 0;
const updatedLines = lines.map(line => {
  if (line.trim() && !/^\s/.test(line)) {
    activePattern = line.trim();
    return line;
  }
  if (activePattern !== '/*') return line;
  const match = line.match(/^(\s*Content-Security-Policy:\s*)(.*)$/i);
  if (!match) return line;
  const updated = addExactHashes(match[2], 'style-src-elem');
  headerMatches += 1;
  headerAdditions += updated.added;
  return match[1] + updated.policy;
});
if (headerMatches !== 1) {
  throw new Error('Expected exactly one global /* Content-Security-Policy header, found ' + headerMatches + '.');
}
const finalHeaderLine = updatedLines.find(line => /^\s*Content-Security-Policy:/i.test(line));
if (!finalHeaderLine || Buffer.byteLength(finalHeaderLine, 'utf8') > 2000) {
  throw new Error('Updated Pages CSP header exceeds Cloudflare Pages _headers line limit.');
}
const finalCsp = finalHeaderLine.replace(/^\s*Content-Security-Policy:\s*/i, '');
for (const hash of hashes) {
  if (!finalCsp.includes(hash)) throw new Error('Global response CSP is missing an observed Stillwater style hash: ' + hash);
}
if (!/object-src\s+'none'/i.test(finalCsp) ||
    !/base-uri\s+'self'/i.test(finalCsp) ||
    !/frame-ancestors\s+'self'/i.test(finalCsp) ||
    /style-src-elem[^;]*'unsafe-inline'/i.test(finalCsp)) {
  throw new Error('The updated global CSP did not preserve its restrictive security directives.');
}
fs.writeFileSync(headersPath, updatedLines.join('\n'), 'utf8');

const htmlTargets = [
  path.join(dist, 'games/stillwater.html'),
  path.join(dist, 'apps/stillwater/index.html'),
].filter(file => fs.existsSync(file));
if (!htmlTargets.length) throw new Error('No built Stillwater HTML route was found.');
let metaMatches = 0;
let metaAdditions = 0;
for (const file of htmlTargets) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<meta\b[^>]*>/gi, tag => {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) return tag;
    let foundContent = false;
    const updatedTag = tag.replace(/(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i, (whole, prefix, quote, value) => {
      foundContent = true;
      if (!/style-src(?:-elem)?\s+/i.test(value)) return whole;
      const updated = addExactHashes(value, 'style-src-elem', true);
      metaMatches += 1;
      metaAdditions += updated.added;
      return prefix + quote + updated.policy + quote;
    });
    if (!foundContent) throw new Error('Stillwater CSP meta tag has no content attribute: ' + file);
    return updatedTag;
  });
  fs.writeFileSync(file, html, 'utf8');
}
console.log('Stillwater CSP repaired with exact observed hashes: ' + headerAdditions + ' header additions; ' + metaAdditions + ' meta-policy additions across ' + htmlTargets.length + ' route file(s), ' + metaMatches + ' meta policy(s). No unsafe-inline was added.');
