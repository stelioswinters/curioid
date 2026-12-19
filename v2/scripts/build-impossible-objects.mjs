import { build } from 'vite';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = process.cwd();
const outputDirectory = path.resolve(projectRoot, 'public/generated');
const entry = path.resolve(projectRoot, 'src/scripts/impossible-objects-page.ts');
await stat(entry);
await mkdir(outputDirectory, { recursive: true });
const output = path.join(outputDirectory, 'impossible-objects.js');
await rm(output, { force: true });
await build({
  configFile: false, root: projectRoot, base: '/curioid/', publicDir: false, logLevel: 'info',
  build: {
    outDir: outputDirectory, emptyOutDir: false, target: 'es2022', minify: false, sourcemap: false,
    rollupOptions: {
      input: entry,
      output: {
        entryFileNames: 'impossible-objects.js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
const built = await stat(output);
if (built.size < 10000) throw new Error('Impossible Objects bundle is unexpectedly small.');
console.log('Impossible Objects 2.0 app entry built:', output, built.size + ' bytes');