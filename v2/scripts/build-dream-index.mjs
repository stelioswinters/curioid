import { build } from 'vite';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = process.cwd();
const outputDirectory = path.resolve(projectRoot, 'public/generated');
const entry = path.resolve(projectRoot, 'src/scripts/dream-index-page.ts');

await stat(entry);
await mkdir(outputDirectory, { recursive: true });
const output = path.join(outputDirectory, 'dream-index.js');
await rm(output, { force: true });

await build({
  configFile: false,
  root: projectRoot,
  base: '/curioid/',
  publicDir: false,
  logLevel: 'info',
  build: {
    outDir: outputDirectory,
    emptyOutDir: false,
    target: 'es2022',
    minify: false,
    sourcemap: false,
    rollupOptions: {
      input: entry,
      output: {
        entryFileNames: 'dream-index.js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});

const built = await stat(output);
if (built.size < 1000) throw new Error('Dream Index app bundle is unexpectedly small.');
console.log('Dream Index app entry built:', output, built.size + ' bytes');
