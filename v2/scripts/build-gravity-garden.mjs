import { build } from 'vite';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = process.cwd();
const outputDirectory = path.resolve(projectRoot, 'public/generated');
const entry = path.resolve(projectRoot, 'src/scripts/gravity-garden-page.ts');
await stat(entry);
await mkdir(outputDirectory, { recursive: true });
const output = path.join(outputDirectory, 'gravity-garden.js');
await rm(output, { force: true });
await build({
  configFile: false, root: projectRoot, base: '/curioid/', publicDir: false, logLevel: 'info',
  build: {
    outDir: outputDirectory, emptyOutDir: false, target: 'es2022', minify: false, sourcemap: false,
    rollupOptions: {
      input: entry,
      output: {
        entryFileNames: 'gravity-garden.js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
const built = await stat(output);
if (built.size < 5000) throw new Error('Gravity Garden bundle is unexpectedly small.');
console.log('Gravity Garden 2.0 app entry built:', output, built.size + ' bytes');
