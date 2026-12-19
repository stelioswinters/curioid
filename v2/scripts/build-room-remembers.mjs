import { build } from 'vite';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const outputDirectory = path.resolve(root, 'public/generated');
const entry = path.resolve(root, 'src/scripts/room-remembers-page.ts');
await stat(entry);
await mkdir(outputDirectory, { recursive: true });
const output = path.join(outputDirectory, 'room-remembers.js');
await rm(output, { force: true });
await build({
  configFile: false,
  root,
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
        entryFileNames: 'room-remembers.js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
const built = await stat(output);
if (built.size < 12000) throw new Error('The Room Remembers bundle is unexpectedly small.');
console.log('The Room Remembers app entry built:', output, built.size + ' bytes');
