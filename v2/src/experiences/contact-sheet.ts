import type {ExperienceContext,ExperienceManifest,ExperienceModule} from '../lib/app-contract.ts';
const LIMIT=36,MAX_BYTES=24*1024*1024,PREVIEW_EDGE=480,WIDTH=1200;
const MIME=new Set(['image/png','image/jpeg','image/webp','image/gif','image/bmp','image/avif','image/x-ms-bmp']);
const EXT=new Set(['png','jpg','jpeg','webp','gif','bmp','avif']);
export interface ContactSheetLayout{readonly count:number;readonly columns:number;readonly rows:number;readonly width:number;readonly height:number;readonly gap:number;readonly top:number;readonly bottom:number;readonly cellWidth:number;readonly cellHeight:number;}
interface Item{readonly id:number;readonly name:string;readonly canvas:HTMLCanvasElement;}
export function contactSheetGeometry(itemCount:number,columns:number,width=WIDTH,baseHeight=820,gap=16,top=72,bottom=34):ContactSheetLayout{
 const numeric=(value:number,fallback:number)=>Number.isFinite(value)?Math.floor(value):fallback;
 const count=Math.max(0,Math.min(LIMIT,numeric(itemCount,0))),cols=Math.max(2,Math.min(6,numeric(columns,4)));
 const w=Math.max(320,Math.min(4000,numeric(width,WIDTH))),base=Math.max(240,Math.min(10000,numeric(baseHeight,820)));
 const g=Math.max(4,Math.min(42,numeric(gap,16))),t=Math.max(40,Math.min(180,numeric(top,72))),b=Math.max(20,Math.min(100,numeric(bottom,34)));
 const rows=Math.max(1,Math.ceil(count/cols)),height=Math.max(base,t+rows*124+g*(rows-1)+b);
 const cellHeight=Math.max(124,Math.min(220,(height-t-b-g*(rows-1))/rows));
 return{count,columns:cols,rows,width:w,height,gap:g,top:t,bottom:b,cellWidth:(w-68-g*(cols-1))/cols,cellHeight};
}
export const CONTACT_SHEET_MANIFEST:ExperienceManifest=Object.freeze({
 id:'contact-sheet',title:'Contact Sheet',summary:'Turn local image batches into a labelled visual index, then export one clean PNG.',
 version:'2.1.0',coreApiVersion:'2.0',category:'creative-workspaces',entry:'contact-sheet',
 routeAliases:['contact-sheet','original.html#curioid=contact-sheet'],capabilities:['files','graphics'] as const,
 presentations:['standalone','mobile-compact'] as const,
 storage:{owner:'contact-sheet',namespace:'contact-sheet/session',schemaVersion:1,migrationIds:[] as const},nestedModeIds:[] as const,
});
function isSupported(file:File):boolean{return MIME.has(file.type.toLowerCase())||EXT.has(file.name.split('.').pop()?.toLowerCase()??'');}
function release(canvas:HTMLCanvasElement):void{canvas.width=0;canvas.height=0;}
function makePreview(source:CanvasImageSource,width:number,height:number):HTMLCanvasElement{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw new Error('The image has invalid dimensions.');
 const scale=Math.min(1,PREVIEW_EDGE/Math.max(width,height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('The browser could not prepare an image preview.');
 ctx.drawImage(source,0,0,canvas.width,canvas.height);return canvas;
}
function decodeWithImage(file:File):Promise<HTMLCanvasElement>{
 return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(file),image=new Image();image.decoding='async';
  image.onload=()=>{try{const preview=makePreview(image,image.naturalWidth,image.naturalHeight);URL.revokeObjectURL(url);resolve(preview);}catch(error){URL.revokeObjectURL(url);reject(error);}};
  image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('The browser could not decode this image.'));};image.src=url;
 });
}
async function decodeLocal(file:File):Promise<HTMLCanvasElement>{
 if(file.size>MAX_BYTES)throw new RangeError('This image is larger than the 24 MB per-image limit.');
 if(typeof createImageBitmap==='function'){
  try{const bitmap=await createImageBitmap(file);try{return makePreview(bitmap,bitmap.width,bitmap.height);}finally{bitmap.close();}}
  catch(error){if(typeof Image==='undefined')throw error;}
 }
 return decodeWithImage(file);
}
function fitLabel(ctx:CanvasRenderingContext2D,value:string,width:number):string{
 let label=value;if(ctx.measureText(label).width<=width)return label;
 while(label.length>2&&ctx.measureText(label+'…').width>width)label=label.slice(0,-1);
 return label+'…';
}
function exportPng(canvas:HTMLCanvasElement):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(typeof canvas.toBlob!=='function'){reject(new Error('PNG export is not supported in this browser.'));return;}
  canvas.toBlob(blob=>{
   if(!blob){reject(new Error('The browser could not create the PNG export.'));return;}
   const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='curioid-contact-sheet.png';link.hidden=true;
   document.body.append(link);try{link.click();resolve();}catch(error){reject(error);}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);}
  },'image/png');
 });
}
export function createContactSheetModule():ExperienceModule{
 return{async mount(context:ExperienceContext){
  const root=context.root,canvas=root.querySelector<HTMLCanvasElement>('[data-contact-canvas]'),input=root.querySelector<HTMLInputElement>('[data-contact-files]');
  const drop=root.querySelector<HTMLElement>('[data-contact-drop]'),list=root.querySelector<HTMLElement>('[data-contact-list]'),status=root.querySelector<HTMLElement>('[data-contact-status]');
  const count=root.querySelector<HTMLElement>('[data-contact-count]'),columns=root.querySelector<HTMLInputElement>('[data-contact-columns]'),gap=root.querySelector<HTMLInputElement>('[data-contact-gap]');
  const inset=root.querySelector<HTMLInputElement>('[data-contact-inset]'),labels=root.querySelector<HTMLInputElement>('[data-contact-labels]'),numbers=root.querySelector<HTMLInputElement>('[data-contact-number]');
  const buildButton=root.querySelector<HTMLButtonElement>('[data-contact-build]'),exportButton=root.querySelector<HTMLButtonElement>('[data-contact-export]'),clearButton=root.querySelector<HTMLButtonElement>('[data-contact-clear]');
  if(!canvas||!input||!drop||!list||!status||!count||!columns||!gap||!inset||!labels||!numbers||!buildButton||!exportButton||!clearButton)throw new Error('Contact Sheet is missing a required interface element.');
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Contact Sheet could not create its canvas context.');
  let items:Item[]=[],disposed=false,revision=0,nextId=1,queue:Promise<void>=Promise.resolve();
  const setStatus=(value:string,tone:'normal'|'good'|'bad'='normal')=>{status.textContent=value;status.dataset.tone=tone;};
  const updateControls=()=>{const empty=!items.length;buildButton.disabled=empty;exportButton.disabled=empty;clearButton.disabled=empty;count.textContent=items.length+' / '+LIMIT;canvas.dataset.imageCount=String(items.length);};
  const renderList=()=>{
   const fragment=document.createDocumentFragment();
   items.forEach((item,index)=>{
    const row=document.createElement('div');row.className='contact-file-row';
    const name=document.createElement('span');name.className='contact-file-name';name.textContent=String(index+1).padStart(2,'0')+'  '+item.name;name.title=item.name;
    const remove=document.createElement('button');remove.type='button';remove.className='contact-file-remove';remove.dataset.contactRemove=String(item.id);remove.textContent='Remove';
    remove.setAttribute('aria-label','Remove '+item.name+' from the contact sheet');row.append(name,remove);fragment.append(row);
   });
   list.replaceChildren(fragment);updateControls();
  };
  const draw=()=>{
   if(disposed)return;
   const layout=contactSheetGeometry(items.length,Number(columns.value),WIDTH,820,Number(gap.value));
   if(canvas.width!==layout.width)canvas.width=layout.width;if(canvas.height!==layout.height)canvas.height=layout.height;
   ctx.fillStyle='#ede9df';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#22252a';ctx.font='bold 24px ui-monospace, monospace';ctx.textAlign='left';
   ctx.fillText('CURIOID / CONTACT SHEET',34,38);ctx.font='12px ui-monospace, monospace';ctx.fillStyle='#77736c';ctx.textAlign='right';ctx.fillText(items.length+' / '+LIMIT+' ITEMS',canvas.width-34,38);
   ctx.textAlign='left';ctx.strokeStyle='#c3beb3';ctx.beginPath();ctx.moveTo(34,54);ctx.lineTo(canvas.width-34,54);ctx.stroke();
   if(!items.length){ctx.fillStyle='#88837a';ctx.textAlign='center';ctx.font='20px Georgia, serif';ctx.fillText('Add images to build your visual index.',canvas.width/2,canvas.height/2);
    ctx.textAlign='left';ctx.fillStyle='#817e77';ctx.font='9px ui-monospace, monospace';ctx.fillText('CONTACT SHEET / LOCAL FILES ONLY',34,canvas.height-14);
   }else{
    const pad=Math.max(0,Math.min(22,Number(inset.value)||0)),showLabels=labels.checked,showNumbers=numbers.checked;
    items.forEach((item,index)=>{
     const col=index%layout.columns,row=Math.floor(index/layout.columns),x=34+col*(layout.cellWidth+layout.gap),y=layout.top+row*(layout.cellHeight+layout.gap);
     const imageHeight=layout.cellHeight-(showLabels?30:8),imageWidth=Math.max(1,layout.cellWidth-pad*2),availableHeight=Math.max(1,imageHeight-pad*2);
     ctx.fillStyle='#fff';ctx.fillRect(x,y,layout.cellWidth,layout.cellHeight);ctx.fillStyle='#d8d2c7';ctx.fillRect(x+pad,y+pad,imageWidth,availableHeight);
     const scale=Math.min(imageWidth/item.canvas.width,availableHeight/item.canvas.height),w=item.canvas.width*scale,h=item.canvas.height*scale;
     ctx.drawImage(item.canvas,x+(layout.cellWidth-w)/2,y+pad+(availableHeight-h)/2,w,h);
     if(showNumbers){ctx.fillStyle='#222';ctx.fillRect(x+7,y+7,28,19);ctx.fillStyle='#d6ff69';ctx.font='11px ui-monospace, monospace';ctx.fillText(String(index+1).padStart(2,'0'),x+11,y+21);}
     if(showLabels){ctx.save();ctx.beginPath();ctx.rect(x+pad,y+imageHeight-2,imageWidth,28);ctx.clip();ctx.fillStyle='#282a2d';ctx.font='11px ui-monospace, monospace';ctx.fillText(fitLabel(ctx,item.name,Math.max(1,imageWidth-4)),x+pad,y+layout.cellHeight-9);ctx.restore();}
    });
    ctx.fillStyle='#817e77';ctx.font='9px ui-monospace, monospace';ctx.fillText('CONTACT SHEET / LOCAL FILES ONLY',34,canvas.height-14);
   }
   canvas.dataset.columns=String(layout.columns);canvas.dataset.labels=String(labels.checked);canvas.dataset.numbering=String(numbers.checked);updateControls();
  };
  const queueFiles=(selected:FileList|readonly File[])=>{
   const incoming=Array.from(selected),token=revision;
   const run=async()=>{
    if(disposed||token!==revision)return;
    const capacity=Math.max(0,LIMIT-items.length),valid=incoming.filter(isSupported),candidates=valid.slice(0,capacity);
    const unsupported= incoming.length-valid.length,overLimit=Math.max(0,valid.length-candidates.length),tooLarge=candidates.filter(file=>file.size>MAX_BYTES).length;
    const files=candidates.filter(file=>file.size<=MAX_BYTES);
    if(capacity===0){setStatus('The sheet is full. Remove an image or clear the sheet before adding more.','bad');return;}
    if(!files.length){const skipped=unsupported+overLimit+tooLarge;setStatus(skipped?'No images added. '+unsupported+' unsupported, '+tooLarge+' over 24 MB, and '+overLimit+' over the 36 image limit.':'No files selected.','bad');return;}
    setStatus('Preparing '+files.length+' image'+(files.length===1?'':'s')+'. Existing previews stay in the sheet.');
    const results:Array<Item|null>=new Array(files.length).fill(null);let cursor=0,failed=0,completed=0;
    const worker=async()=>{
     while(!disposed&&token===revision){
      const index=cursor++;if(index>=files.length)return;const file=files[index];if(!file)continue;const id=nextId++;
      try{const preview=await decodeLocal(file);if(disposed||token!==revision){release(preview);return;}results[index]={id,name:String(file.name||'Image').slice(0,240),canvas:preview};}
      catch{failed++;}
      completed++;if(!disposed&&token===revision)setStatus('Preparing '+completed+' / '+files.length+' images...');
     }
    };
    await Promise.all(Array.from({length:Math.min(3,files.length)},()=>worker()));
    if(disposed||token!==revision){results.forEach(item=>{if(item)release(item.canvas);});return;}
    const added=results.filter((item):item is Item=>item!==null);items.push(...added);renderList();draw();
    const detail=[unsupported?unsupported+' unsupported':'',tooLarge?tooLarge+' over 24 MB':'',overLimit?overLimit+' over the 36 image limit':'',failed?failed+' failed to decode':''].filter(Boolean);
    setStatus(items.length+' / '+LIMIT+' images in sheet. '+added.length+' added.'+(detail.length?' Skipped: '+detail.join(', ')+'.':' All selected images are ready.'),added.length?'good':'bad');
   };
   const task=queue.then(run,run);queue=task.catch(error=>{if(!disposed)setStatus('The image batch could not be completed. '+String(error),'bad');});return queue;
  };
  const onFiles=(event:Event)=>{const element=event.currentTarget as HTMLInputElement,files=Array.from(element.files??[]);element.value='';if(files.length)void queueFiles(files);};
  const onList=(event:Event)=>{
   const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-contact-remove]'):null;if(!button)return;
   const id=Number(button.dataset.contactRemove),index=items.findIndex(item=>item.id===id);if(index<0)return;
   const [removed]=items.splice(index,1);if(removed)release(removed.canvas);renderList();draw();setStatus('Image removed. '+items.length+' / '+LIMIT+' images remain in the sheet.','good');
  };
  const onOver=(event:DragEvent)=>{event.preventDefault();drop.classList.add('drag-over');},onLeave=()=>drop.classList.remove('drag-over');
  const onDrop=(event:DragEvent)=>{event.preventDefault();drop.classList.remove('drag-over');if(event.dataTransfer?.files.length)void queueFiles(event.dataTransfer.files);};
  const onClear=()=>{revision++;items.forEach(item=>release(item.canvas));items=[];renderList();draw();setStatus('Sheet cleared. Pending imports cancelled. Your source files were not changed.','good');};
  const onBuild=()=>{draw();setStatus(items.length+' images arranged into a '+columns.value+' column contact sheet.','good');};
  const onExport=()=>{if(!items.length)return;void exportPng(canvas).then(()=>{if(!disposed)setStatus('PNG export prepared locally. No image was uploaded.','good');})
   .catch(error=>{if(!disposed)setStatus(error instanceof Error?error.message:'PNG export could not be started.','bad');});};
  const onLayout=()=>draw();
  input.addEventListener('change',onFiles,{signal:context.signal});list.addEventListener('click',onList,{signal:context.signal});
  drop.addEventListener('dragover',onOver,{signal:context.signal});drop.addEventListener('dragleave',onLeave,{signal:context.signal});drop.addEventListener('drop',onDrop,{signal:context.signal});
  buildButton.addEventListener('click',onBuild,{signal:context.signal});exportButton.addEventListener('click',onExport,{signal:context.signal});clearButton.addEventListener('click',onClear,{signal:context.signal});
  columns.addEventListener('input',onLayout,{signal:context.signal});gap.addEventListener('input',onLayout,{signal:context.signal});inset.addEventListener('input',onLayout,{signal:context.signal});
  labels.addEventListener('change',onLayout,{signal:context.signal});numbers.addEventListener('change',onLayout,{signal:context.signal});
  const dispose=()=>{if(disposed)return;disposed=true;revision++;items.forEach(item=>release(item.canvas));items=[];canvas.width=0;canvas.height=0;drop.classList.remove('drag-over');};
  context.registerCleanup(dispose,'Contact Sheet local image previews and file processing');context.signal.addEventListener('abort',dispose,{once:true});
  renderList();draw();root.dataset.contactReady='true';
  return{pause(){},resume(){draw();},save:async()=>{await queue;},dispose};
 }};
}
