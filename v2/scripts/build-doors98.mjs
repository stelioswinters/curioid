import { build } from 'vite';
import { copyFile, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const projectRoot = process.cwd();
const outputDirectory = path.resolve(projectRoot, 'public/generated');
const virtualPcFrameSource = path.resolve(projectRoot, '../doors98-v86-frame.html');
const virtualPcFrameOutput = path.resolve(projectRoot, 'public/doors98-v86-frame.html');
const entry = path.resolve(projectRoot, 'src/scripts/doors98-page.ts');

await stat(entry);
await stat(virtualPcFrameSource);
await mkdir(outputDirectory, { recursive: true });
await copyFile(virtualPcFrameSource, virtualPcFrameOutput);
const output = path.join(outputDirectory, 'doors98.js');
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
        entryFileNames: 'doors98.js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});

const built = await stat(output);
if (built.size < 1000) throw new Error('Doors98/Sandbox app bundle is unexpectedly small.');
console.log('Doors98/Sandbox app entry built:', output, built.size + ' bytes');
console.log('Doors98 Virtual PC isolated guest frame copied:', virtualPcFrameOutput);
