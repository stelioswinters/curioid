import fs from 'node:fs';
import path from 'node:path';

const siteRoot = path.resolve(process.argv[2] || 'website');
const marker = 'CURIOID_CHROMATIC_FOSSILS_PERFORMANCE_V1';
const sourceCandidates = [
  path.join(siteRoot, 'v2', 'public', 'games', 'digital-art', 'legacy-category.js'),
  path.join(siteRoot, 'public', 'games', 'digital-art', 'legacy-category.js'),
  path.join(siteRoot, 'games', 'digital-art', 'legacy-category.js'),
];
const sourcePath = sourceCandidates.find(candidate => fs.existsSync(candidate));
if (!sourcePath) throw new Error('Chromatic Fossils source file is missing. Checked: ' + sourceCandidates.join(' | '));
let source = fs.readFileSync(sourcePath, 'utf8');
if (source.includes(marker)) { console.log('Chromatic Fossils performance patch already applied.'); process.exit(0); }

function replaceOnce(before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ' anchor must occur exactly once; found ' + count + '.');
  source = source.replace(before, after);
}

replaceOnce(
  "    const canvas=$('.chromatic-canvas',root);let seed=1;",
  "    /* " + marker + " */\n" +
  "    const canvas=$('.chromatic-canvas',root);let seed=Math.floor(Math.random()*1e7);\n" +
  "    const initialPlate=$('[data-plate-number]',root);if(initialPlate)initialPlate.textContent=String(seed%999+1).padStart(3,'0');",
  'Seed the first plate before initial canvas paint'
);

replaceOnce(
  "const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,p[0]);bg.addColorStop(.48,'#11121b');bg.addColorStop(1,p[p.length-1]);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);\n      // Strata are irregular folded ribbons, not evenly spaced horizontal lines.\n      const bands=[];for(let i=0;i<layers;i++){const base=(i+.4)/layers*h,amp=(9+pressure*68)*(1+fracture*.65),phase=r()*Math.PI*2,shift=(r()-.5)*h*.12,thick=h/layers*(.35+r()*.9);bands.push({base,amp,phase,shift,thick,col:p[Math.floor(r()*p.length)],op:.28+r()*.62});}\n      bands.sort((a,b)=>a.base-b.base);bands.forEach((b,i)=>{ctx.beginPath();for(let x=0;x<=w+4;x+=4){const wobble=Math.sin(x*(.004+r()*.018)+b.phase)*b.amp+Math.sin(x*.041+b.phase*3)*b.amp*.34+Math.sin(x*.0017+i)*b.amp*.45;const y=b.base+wobble+b.shift;if(!x)ctx.moveTo(x,y);else ctx.lineTo(x,y);}for(let x=w;x>=-4;x-=4){const wobble=Math.sin(x*.008+b.phase)*b.amp*.68+Math.sin(x*.037+i)*b.amp*.22;ctx.lineTo(x,b.base+b.thick+wobble+b.shift);}ctx.closePath();ctx.fillStyle=b.col;ctx.globalAlpha=b.op;ctx.fill();ctx.globalAlpha=1;ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=gloss*.5;ctx.strokeStyle='#fff2dc';ctx.lineWidth=1+gloss*4;ctx.stroke();ctx.restore();",
  "const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,p[0]);bg.addColorStop(.48,'#11121b');bg.addColorStop(1,p[p.length-1]);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);\n      // Preserve procedural wave variation while reducing strata path vertices.\n      const sampleStep=Math.max(4,Math.ceil(w/240));\n      const bands=[];for(let i=0;i<layers;i++){const base=(i+.4)/layers*h,amp=(9+pressure*68)*(1+fracture*.65),phase=r()*Math.PI*2,shift=(r()-.5)*h*.12,thick=h/layers*(.35+r()*.9);bands.push({base,amp,phase,shift,thick,col:p[Math.floor(r()*p.length)],op:.28+r()*.62});}\n      bands.sort((a,b)=>a.base-b.base);bands.forEach((b,i)=>{ctx.beginPath();for(let x=0;x<=w+4;x+=sampleStep){const wobble=Math.sin(x*(.004+r()*.018)+b.phase)*b.amp+Math.sin(x*.041+b.phase*3)*b.amp*.34+Math.sin(x*.0017+i)*b.amp*.45;const y=b.base+wobble+b.shift;if(!x)ctx.moveTo(x,y);else ctx.lineTo(x,y);}for(let x=w;x>=-4;x-=sampleStep){const wobble=Math.sin(x*.008+b.phase)*b.amp*.68+Math.sin(x*.037+i)*b.amp*.22;ctx.lineTo(x,b.base+b.thick+wobble+b.shift);}ctx.closePath();ctx.fillStyle=b.col;ctx.globalAlpha=b.op;ctx.fill();ctx.globalAlpha=1;ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=gloss*.5;ctx.strokeStyle='#fff2dc';ctx.lineWidth=1+gloss*4;ctx.stroke();ctx.restore();",
  'Reduce procedural strata vertices without removing wave variation'
);

replaceOnce(
  "if(grain){const count=Math.floor(w*h*grain*.012);for(let i=0;i<count;i++){const x=r()*w,y=r()*h;ctx.fillStyle=r()>.5?'#fff':'#06060b';ctx.globalAlpha=r()*.22;ctx.fillRect(x,y,.5+r()*2,.5+r()*2);}ctx.globalAlpha=1;}",
  "if(grain){\n        const count=Math.floor(w*h*grain*.012),bins=16;\n        if(typeof Path2D==='function'){\n          const paths=Array.from({length:bins*2},()=>new Path2D()),pathCounts=new Uint32Array(bins*2);\n          for(let i=0;i<count;i++){const x=r()*w,y=r()*h,bright=r()>.5,alpha=r()*.22,bin=Math.min(bins-1,Math.floor(alpha/.22*bins)),group=(bright?bins:0)+bin;paths[group].rect(x,y,.5+r()*2,.5+r()*2);pathCounts[group]++;}\n          ctx.save();for(let i=0;i<paths.length;i++){if(!pathCounts[i])continue;ctx.fillStyle=i<bins?'#06060b':'#fff';ctx.globalAlpha=((i%bins)+.5)/bins*.22;ctx.fill(paths[i]);}ctx.restore();\n        }else{for(let i=0;i<count;i++){const x=r()*w,y=r()*h;ctx.fillStyle=r()>.5?'#fff':'#06060b';ctx.globalAlpha=r()*.22;ctx.fillRect(x,y,.5+r()*2,.5+r()*2);}ctx.globalAlpha=1;}\n      }",
  'Batch thousands of grain rectangles into a small set of Path2D draws'
);

replaceOnce(
  "    const redraw=()=>sim.redraw(),reroll=()=>{const plate=$('[data-plate-number]',root),previous=plate.textContent;seed=Math.floor(Math.random()*1e7);let next=String(seed%999+1).padStart(3,'0');if(next===previous){seed=(seed+1)%1e7;next=String(seed%999+1).padStart(3,'0');}plate.textContent=next;redraw();};",
  "    let redrawFrame=0;const redraw=()=>{if(redrawFrame)return;redrawFrame=requestAnimationFrame(()=>{redrawFrame=0;sim.redraw();});},reroll=()=>{const plate=$('[data-plate-number]',root),previous=plate.textContent;seed=Math.floor(Math.random()*1e7);let next=String(seed%999+1).padStart(3,'0');if(next===previous){seed=(seed+1)%1e7;next=String(seed%999+1).padStart(3,'0');}plate.textContent=next;redraw();};",
  'Coalesce repeated control redraws into one animation frame'
);

replaceOnce("reroll();return()=>sim.stop();",
  "return()=>{if(redrawFrame)cancelAnimationFrame(redrawFrame);sim.stop();};",
  'Remove duplicate startup redraw and cancel pending animation frame on cleanup');

fs.writeFileSync(sourcePath, source);
console.log('Optimized Chromatic Fossils startup and canvas rendering: ' + sourcePath);
