#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const pagePath = path.join(dist, 'apps/moth-census/index.html');
if (!fs.existsSync(pagePath)) throw new Error('Moth Census HTML output is missing: ' + pagePath);
const html = fs.readFileSync(pagePath, 'utf8');
const links = [...html.matchAll(/<link\b(?=[^>]*\brel=["'][^"']*stylesheet[^"']*["'])[^>]*>/gi)];
const hrefs = links.map(match => match[0].match(/\bhref=["']([^"']+)["']/i)?.[1]).filter(Boolean);
if (!hrefs.length) throw new Error('Moth Census output contains no stylesheet links.');

const origin = 'https://curioid-build.invalid';
const route = new URL('/curioid/apps/moth-census/', origin);
const files = [];
for (const href of hrefs) {
  const url = new URL(href, route);
  if (url.origin !== origin) continue;
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.startsWith('/curioid/')) pathname = pathname.slice('/curioid/'.length);
  else pathname = pathname.replace(/^\/+/, '');
  const target = path.resolve(dist, pathname);
  if (!target.startsWith(dist + path.sep)) throw new Error('Unsafe stylesheet path in Moth Census output: ' + href);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    throw new Error('Moth Census references a missing stylesheet asset: ' + href);
  }
  const bytes = fs.readFileSync(target);
  const prefix = bytes.toString('utf8', 0, Math.min(bytes.length, 256)).trimStart().toLowerCase();
  if (!bytes.length || prefix.startsWith('<!doctype html') || prefix.startsWith('<html')) {
    throw new Error('Moth Census stylesheet output is empty or contains HTML: ' + href);
  }
  files.push({href,bytes:bytes.length});
}
const appStylesheet = files.find(item =>
  /(?:^|\/)index\.[^/]+\.css(?:$|\?)/.test(item.href) && /\/_astro\//.test(item.href)
);
if (!appStylesheet) {
  throw new Error('Moth Census app-specific Astro stylesheet was not emitted. CSS links: ' + files.map(item => item.href).join(', '));
}
console.log('Moth Census stylesheet output verified: ' + files.length + ' local stylesheet(s); app CSS ' + appStylesheet.href + ' (' + appStylesheet.bytes + ' bytes).');
