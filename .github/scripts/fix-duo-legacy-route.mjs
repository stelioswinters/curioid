#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const output = path.resolve(process.argv[2] || 'dist');
const duoRoute = '/apps/duo/';
const targets = [
  { path: 'apps/duo-side-room/index.html', expected: 1 },
  { path: 'apps/duo-online-pilot/index.html', expected: 2 },
];

if (!fs.existsSync(path.join(output, 'apps/duo/index.html'))) {
  throw new Error('The canonical DUO app route is missing from the production output.');
}

for (const target of targets) {
  const file = path.join(output, target.path);
  if (!fs.existsSync(file)) throw new Error('Required DUO companion page is missing: ' + target.path);
  const html = fs.readFileSync(file, 'utf8');
  let replacements = 0;
  const repaired = html.replace(/href=(["'])\/duo\.html\1/gi, () => {
    replacements += 1;
    return 'href="' + duoRoute + '"';
  });
  if (replacements !== target.expected) {
    throw new Error(target.path + ' expected ' + target.expected + ' legacy DUO links; found ' + replacements + '.');
  }
  fs.writeFileSync(file, repaired);
}

const redirectsFile = path.join(output, '_redirects');
if (!fs.existsSync(redirectsFile)) throw new Error('Cloudflare Pages _redirects file is missing.');
let redirects = fs.readFileSync(redirectsFile, 'utf8');
if (!/(?:^|\n)\/duo\.html\s+\/apps\/duo\/\s+301(?:\s|$)/m.test(redirects)) {
  redirects = '/duo.html /apps/duo/ 301\n' + redirects.replace(/^\uFEFF/, '');
  fs.writeFileSync(redirectsFile, redirects);
}

const htmlFiles = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(full);
  }
}
walk(output);
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  if (/href=(["'])\/duo\.html\1/i.test(html)) {
    throw new Error('A deployed HTML page still links to the missing /duo.html route: ' + path.relative(output, file));
  }
}
console.log('DUO route integrity passed: 3 companion links now target /apps/duo/, and /duo.html redirects to the canonical app.');
