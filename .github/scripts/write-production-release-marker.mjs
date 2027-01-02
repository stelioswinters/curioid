#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
if (!fs.existsSync(dist) || !fs.statSync(dist).isDirectory()) {
  throw new Error('Production output directory does not exist: ' + dist);
}
const commit = process.env.CURIOID_SOURCE_SHA || process.env.GITHUB_SHA || '';
const branch = process.env.CURIOID_SOURCE_BRANCH || process.env.GITHUB_REF_NAME || 'local';
const pagesUrl = process.env.CURIOID_DEPLOYMENT_URL || 'https://stelioswinters.github.io/';
const isPagesBuild = process.env.CURIOID_GITHUB_PAGES === '1';
if (isPagesBuild && !/^[a-f0-9]{40,64}$/i.test(commit)) {
  throw new Error('GitHub production build does not have a valid CURIOID_SOURCE_SHA.');
}
if (isPagesBuild && branch !== 'main') {
  throw new Error('Refusing to stamp a non-production branch as the canonical production build: ' + branch);
}
const packagePath = path.join(path.dirname(dist), 'package.json');
const packageData = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const record = {
  schemaVersion: 1,
  site: 'CURIOID',
  version: String(packageData.version || 'unknown'),
  branch,
  commit: commit || null,
  buildTimeUtc: new Date().toISOString(),
  environment: isPagesBuild && branch === 'main' ? 'production' : 'build',
  deploymentUrl: pagesUrl || null,
};
const serialized = JSON.stringify(record, null, 2) + '\n';
const outputs = [
  path.join(dist, 'curioid-release.json'),
  path.join(dist, '.well-known', 'curioid-release.json'),
];
for (const output of outputs) {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, serialized, 'utf8');
}
console.log('Production release marker written for ' + (record.commit || 'local build') + ' (' + record.environment + ').');
