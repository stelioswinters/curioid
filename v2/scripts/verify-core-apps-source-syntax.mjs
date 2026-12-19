import { spawnSync } from 'node:child_process';
const files = [
  '../runtime/site-runtime-current.js',
  '../runtime/projects/projects-core.js',
  '../runtime/projects/categories/projects-category-tiny-games.js',
  '../runtime/projects/categories/projects-category-creative-tools.js',
  '../apps/creative/vanta-deck-app.js'
];
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    console.error('SYNTAX FAILURE: ' + file + '\n' + result.stderr);
    process.exitCode = 1;
  } else console.log('Syntax OK: ' + file);
}
