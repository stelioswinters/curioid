import { build } from 'vite';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = process.cwd();
const outputDirectory = path.resolve(projectRoot, 'public/generated');
const entry = path.resolve(projectRoot, 'src/scripts/one-button-ritual-page.ts');

await stat(entry);
await rm(outputDirectory, { recursive:true, force:true });
await mkdir(outputDirectory, { recursive:true });

await build({
  configFile:false,
  root:projectRoot,
  base:'/curioid/',
  publicDir:false,
  logLevel:'info',
  build:{
    outDir:outputDirectory,
    emptyOutDir:true,
    target:'es2022',
    minify:'esbuild',
    sourcemap:false,
    rollupOptions:{
      input:entry,
      output:{
        entryFileNames:'one-button-ritual.js',
        chunkFileNames:'chunks/[name]-[hash].js',
        assetFileNames:'assets/[name]-[hash][extname]',
      },
    },
  },
});

const output = path.join(outputDirectory, 'one-button-ritual.js');
const built = await stat(output);
if (built.size < 1000) throw new Error('One-Button Ritual app bundle is unexpectedly small.');
console.log('One-Button Ritual app entry built:', output, built.size + ' bytes');
