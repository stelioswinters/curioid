#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const project = path.resolve(process.argv[2] || 'website/v2');
const targetFile = path.resolve('.github/release-version.txt');
if (!fs.existsSync(targetFile)) throw new Error('The controlled CURIOID release-version.txt file is missing.');
const target = fs.readFileSync(targetFile, 'utf8').trim();
if (!/^\d+\.\d+\.\d+$/.test(target)) throw new Error('Invalid controlled release version: ' + target);
const packagePath = path.join(project, 'package.json');
const lockPath = path.join(project, 'package-lock.json');
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const compare = (a, b) => {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) if (left[i] !== right[i]) return left[i] - right[i];
  return 0;
};
if (compare(String(pkg.version || '0.0.0'), target) > 0) {
  throw new Error('Refusing to downgrade the source package from ' + pkg.version + ' to ' + target + '. Update .github/release-version.txt first.');
}
pkg.version = target;
lock.version = target;
if (lock.packages && lock.packages['']) lock.packages[''].version = target;
fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');
fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
console.log('CURIOID production release version set to ' + target + ' in package.json and package-lock.json.');
