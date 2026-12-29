#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'website');
const output = path.join(root, '.curioid-legacy-sidebar-link.json');
const ignored = new Set(['.git', 'node_modules', 'dist', '.astro', '.cache', 'coverage']);
const extensions = new Set(['.html', '.htm', '.astro', '.jsx', '.tsx', '.js', '.ts', '.md']);
const candidates = [];

function cleanText(value) {
  return value
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function collect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') && entry.name !== '.well-known') continue;
    if (entry.isDirectory()) {
      if (!ignored.has(entry.name)) collect(path.join(directory, entry.name));
      continue;
    }
    if (!entry.isFile() || !extensions.has(path.extname(entry.name).toLowerCase())) continue;
    const file = path.join(directory, entry.name);
    const relative = path.relative(root, file).split(path.sep).join('/');
    const source = fs.readFileSync(file, 'utf8');
    const lower = source.toLowerCase();
    const isLegacySource = !/(^|\/)v2(\/|$)/i.test(relative);
    const fileWeight = /(^|\/)(index|home|homepage|sidebar|layout)\.[^/]+$/i.test(relative) ? 18 : 0;
    const legacyWeight = isLegacySource ? 30 : -10;

    const anchor = /<a\b[^>]*>/gi;
    let match;
    while ((match = anchor.exec(source))) {
      const tag = match[0];
      const href = tag.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
      if (!href || !/^https:\/\//i.test(href)) continue;
      let url;
      try { url = new URL(href.replace(/&amp;/gi, '&')); } catch { continue; }
      const pathLower = url.pathname.toLowerCase();
      if (pathLower === '/curioid' || pathLower.startsWith('/curioid/')) continue;

      const close = source.indexOf('</a', anchor.lastIndex);
      if (close < 0) continue;
      const inner = source.slice(anchor.lastIndex, close);
      const ariaLabel = tag.match(/aria-label\s*=\s*(["'])(.*?)\1/i)?.[2] || '';
      const label = cleanText(inner) || ariaLabel;
      const before = source.slice(Math.max(0, match.index - 850), match.index).toLowerCase();
      const after = source.slice(close, Math.min(source.length, close + 350)).toLowerCase();
      const context = before + ' ' + tag.toLowerCase() + ' ' + after;
      const normalize = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const normalizedLabel = normalize(label + ' ' + ariaLabel);
      const normalizedContext = normalize(context);
      const personalLabelTerms = ['stelios winters', 'personal website', 'personal site', 'my website', 'my own website', 'my site', 'portfolio', 'visit my website', 'visit my site'];
      const personalContextTerms = ['personal website', 'personal site', 'my website', 'my own website', 'my site', 'owner website', 'owner personal site', 'portfolio', 'visit my website', 'visit my site'];
      const personalLabel = personalLabelTerms.some(term => normalizedLabel.includes(term));
      const personalContext = personalContextTerms.some(term => normalizedContext.includes(term));
      const sidebarContext = ['sidebar', 'side nav', 'navigation footer', 'sidebar footer'].some(term => normalizedContext.includes(term));
      const genericWebsiteLabel = ['website', 'my website', 'personal website', 'portfolio', 'visit website', 'visit my website'].includes(normalizedLabel);
      const ownerRootLink =
        (url.hostname === 'stelioswinters.com' || url.hostname === 'www.stelioswinters.com') &&
        (url.pathname === '/' || url.pathname === '') &&
        sidebarContext;
      if (!personalLabel && !personalContext && !ownerRootLink && !(sidebarContext && genericWebsiteLabel)) continue;

      const sidebarWeight = sidebarContext ? 70 : 0;
      const footerWeight = normalizedContext.includes('footer') ? 25 : 0;
      const personalWeight = personalContext || ownerRootLink ? 65 : 0;
      const labelWeight = personalLabel ? 70 : genericWebsiteLabel ? 35 : 0;
      const score = legacyWeight + fileWeight + sidebarWeight + footerWeight + personalWeight + labelWeight;
      candidates.push({
        href: url.origin + url.pathname + url.search + url.hash,
        label: label.replace(/[↗→➜]\s*$/, '').trim() || 'STELIOSWINTERS.COM',
        source: relative,
        score,
        legacy: isLegacySource,
        context: context.slice(-700),
      });
      anchor.lastIndex = close + 4;
    }
  }
}

if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  throw new Error('Extracted legacy website source directory is missing: ' + root);
}
collect(root);
const legacyCandidates = candidates.filter(item => item.legacy);
const pool = legacyCandidates.length ? legacyCandidates : candidates;
pool.sort((a, b) => b.score - a.score || a.source.localeCompare(b.source));
const best = pool[0];
if (!best) {
  throw new Error('No clearly labelled external personal-site link was found in the extracted legacy website sources (the /curioid/ application path is explicitly excluded). Refusing to invent or replace its destination.');
}
const selectedUrl = new URL(best.href);
const selectedPath = selectedUrl.pathname.toLowerCase();
if (selectedUrl.protocol !== 'https:' || selectedPath === '/curioid' || selectedPath.startsWith('/curioid/')) {
  throw new Error('The selected legacy personal-site link is not a valid external personal-site destination.');
}
const record = {
  schemaVersion: 1,
  href: best.href,
  label: 'Visit the Creator.',
  source: best.source,
  score: best.score,
  extractedFrom: path.basename(root),
};
fs.writeFileSync(output, JSON.stringify(record, null, 2) + '\n', 'utf8');
console.log('Recovered the legacy personal website shortcut from ' + best.source + ': ' + record.label + ' -> ' + record.href);
console.log('Candidate ranking: ' + pool.slice(0, 5).map(item => item.source + ' (' + item.score + ')').join('; '));
