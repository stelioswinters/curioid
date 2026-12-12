import {build} from 'vite';
import {mkdir,rm,stat} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),out=path.resolve(root,'public/generated'),entry=path.resolve(root,'src/scripts/strange-archives-page.ts');
await stat(entry);await mkdir(out,{recursive:true});const target=path.join(out,'strange-archives.js');await rm(target,{force:true});
await build({configFile:false,root,base:'/curioid/',publicDir:false,logLevel:'info',build:{outDir:out,emptyOutDir:false,target:'es2022',minify:false,sourcemap:false,rollupOptions:{input:entry,output:{entryFileNames:'strange-archives.js',chunkFileNames:'chunks/[name]-[hash].js',assetFileNames:'assets/[name]-[hash][extname]'}}}});
const result=await stat(target);if(result.size<1000)throw new Error('Story archive bundle is unexpectedly small.');console.log('Four story archives built:',result.size+' bytes');
