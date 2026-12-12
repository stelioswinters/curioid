import {build} from 'vite';
import {mkdir,rm,stat} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),out=path.resolve(root,'public/generated');
const archiveEntry=path.resolve(root,'src/scripts/strange-archives-page.ts');
const notesEntry=path.resolve(root,'src/scripts/field-notes-page.ts');
const sideRoomEntry=path.resolve(root,'src/scripts/duo-side-room-page.ts');
await Promise.all([stat(archiveEntry),stat(notesEntry),stat(sideRoomEntry)]);
await mkdir(out,{recursive:true});
const outputs=['strange-archives.js','field-notes.js','duo-side-room.js'];
await Promise.all(outputs.map(name=>rm(path.join(out,name),{force:true})));
await build({
 configFile:false,root,base:'/curioid/',publicDir:false,logLevel:'info',
 build:{outDir:out,emptyOutDir:false,target:'es2022',minify:false,sourcemap:false,
  rollupOptions:{input:{'strange-archives':archiveEntry,'field-notes':notesEntry,'duo-side-room':sideRoomEntry},
   output:{entryFileNames:'[name].js',chunkFileNames:'chunks/[name]-[hash].js',assetFileNames:'assets/[name]-[hash][extname]'}}},
});
const sizes=await Promise.all(outputs.map(async name=>(await stat(path.join(out,name))).size));
if(sizes[0]!<1000||sizes[1]!<1000||sizes[2]!<500)throw new Error('A story, Field Notes or DUO Side Room bundle is unexpectedly small.');
console.log('Story archives, Field Notes and DUO Side Room built:',outputs.map((name,index)=>name+' '+sizes[index]+' bytes').join(', '));
