import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';

export const IMPOSSIBLE_OBJECTS_OPTIONS = [
  ['triangle', 'Penrose triangle'], ['stairs', 'Returning staircase'], ['fork', 'Three-way fork'],
  ['cube', 'Impossible cube'], ['bridge', 'Bridge with no far side'], ['arch', 'Unfinished arch'],
  ['ladder', 'Looping ladder'], ['window', 'Window into itself'], ['pillar', 'Split pillar'],
  ['knot', 'Impossible knot'], ['helix', 'Staircase helix'], ['trident', 'Three-way trident'],
  ['frame', 'Broken perspective frame'], ['ring', 'Closed-end ring'], ['fold', 'Folded room'],
  ['hourglass', 'Inverted hourglass'], ['spiral', 'Unending spiral'], ['orbit', 'Orbiting platform'],
  ['nested', 'Nested room'], ['cantilever', 'Unsupported cantilever'], ['stairbridge', 'Staircase bridge'],
  ['levitate', 'Floating plinth'], ['tunnel', 'Tunnel with two exits'], ['openring', 'Open ring, closed path'],
  ['mobius', 'Möbius walkway'], ['infiniteframe', 'Frame with no inside'], ['splitbridge', 'Bridge crossing itself'],
  ['foldroom', 'Room folded through itself'], ['stairwell', 'Stairwell with two ground floors'],
  ['nesteddoors', 'Nested doorways'], ['suspendedcube', 'Suspended cube with a missing face'],
  ['torsion', 'Twisted load-bearing column'], ['impossiblegate', 'Gate that closes from both sides'],
  ['looparch', 'Arch returning to its keystone'], ['offsettower', 'Tower with a displaced centre'],
  ['crossing', 'Four-way crossing with three roads'],
] as const;

type ShapeId = typeof IMPOSSIBLE_OBJECTS_OPTIONS[number][0];
type Coordinate = number[];

export const IMPOSSIBLE_OBJECTS_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'impossible-objects',
  title: 'Impossible Objects',
  summary: 'Thirty-six impossible constructions. Rotate each one until its perspective stops making sense.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'web-experiments',
  entry: 'impossible-objects',
  routeAliases: ['impossible-objects', 'original.html#curioid=impossible-objects'],
  capabilities: ['graphics'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'impossible-objects',
    namespace: 'impossible-objects/session',
    schemaVersion: 1,
    migrationIds: [] as const,
  },
  nestedModeIds: [] as const,
});

export function createImpossibleObjectsModule(): ExperienceModule {
  return {
    mount(context: ExperienceContext) {
      const root = context.root;
      const need = <T extends HTMLElement>(selector: string): T => {
        const node = root.querySelector<T>(selector);
        if (!node) throw new Error('Impossible Objects is missing ' + selector + '.');
        return node;
      };
      const canvas = need<HTMLCanvasElement>('[data-io-canvas]');
      const shapeSelect = need<HTMLSelectElement>('[data-io-shape]');
      const perspectiveInput = need<HTMLInputElement>('[data-io-range="perspective"]');
      const edgeInput = need<HTMLInputElement>('[data-io-range="edge"]');
      const warpInput = need<HTMLInputElement>('[data-io-range="warp"]');
      const depthInput = need<HTMLInputElement>('[data-io-range="depth"]');
      const perspectiveValue = need<HTMLOutputElement>('[data-io-value="perspective"]');
      const edgeValue = need<HTMLOutputElement>('[data-io-value="edge"]');
      const warpValue = need<HTMLOutputElement>('[data-io-value="warp"]');
      const depthValue = need<HTMLOutputElement>('[data-io-value="depth"]');
      const seamsInput = need<HTMLInputElement>('[data-io-seams]');
      const label = need<HTMLElement>('[data-io-label]');
      const message = need<HTMLElement>('[data-io-message]');
      const viewButton = need<HTMLButtonElement>('[data-io-action="view"]');
      const nextButton = need<HTMLButtonElement>('[data-io-action="next"]');
      const extremeButton = need<HTMLButtonElement>('[data-io-action="extreme"]');
      const randomButton = need<HTMLButtonElement>('[data-io-action="random"]');
      const exportButton = need<HTMLButtonElement>('[data-io-action="export"]');
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Impossible Objects could not create its canvas context.');

      let angle = 0;
      let width = 1;
      let height = 1;
      let pixelRatio = 1;
      let dragX: number | null = null;
      let disposed = false;
      let hostPaused = false;
      let renderCount = 0;
      const abort = context.signal;
      const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
      const currentShape = () => shapeSelect.value as ShapeId;
      const selectedName = () => IMPOSSIBLE_OBJECTS_OPTIONS.find(([id]) => id === currentShape())?.[1] ?? 'Unknown construction';
      const setMessage = (text: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        message.textContent = text;
        message.dataset.tone = tone;
      };

      const paint = () => {
        if (disposed || hostPaused) return;
        const warp = Number(warpInput.value) / 100;
        const depth = Number(depthInput.value) / 100;
        const scale = Math.min(width, height) * (0.0037 + warp * 0.00125);
        const mode = currentShape();
        const per = Number(perspectiveInput.value) / 100;
        const seams = seamsInput.checked;
        const edge = Number(edgeInput.value);
        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        ctx.fillStyle = '#11131a';
        ctx.fillRect(0, 0, width, height);
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.rotate(angle * (1 + warp * 1.8));
        ctx.transform(1, (per - 0.5) * (0.55 + warp * 2.1), (per - 0.5) * (0.34 + warp * 1.65), 1, 0, 0);
        ctx.scale(scale * (1 + depth * 0.55), scale * (1 - depth * 0.42));
        ctx.lineJoin = warp > 0.65 ? 'bevel' : 'round';
        ctx.lineCap = 'round';
        ctx.shadowColor = depth > 0.52 ? '#baa7ff' : '#d6ff69';
        ctx.shadowBlur = warp * depth * 13;
        const poly = (points: Coordinate[], fill: string, stroke = '#101015', lineWidth = edge) => {
          ctx.beginPath();
          points.forEach((point, index) => index ? ctx.lineTo(point[0] ?? 0, point[1] ?? 0) : ctx.moveTo(point[0] ?? 0, point[1] ?? 0));
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lineWidth;
          ctx.stroke();
        };
        const line = (points: Coordinate[], color = '#e9e5d8', lineWidth = 5) => {
          ctx.beginPath();
          points.forEach((point, index) => index ? ctx.lineTo(point[0] ?? 0, point[1] ?? 0) : ctx.moveTo(point[0] ?? 0, point[1] ?? 0));
          ctx.strokeStyle = color;
          ctx.lineWidth = lineWidth;
          ctx.stroke();
        };
        const beam = (x1: number, y1: number, x2: number, y2: number, beamWidth: number, color: string, beamDepth = 17) => {
          const dx = x2 - x1;
          const dy = y2 - y1;
          const length = Math.hypot(dx, dy) || 1;
          const nx = -dy / length * beamWidth / 2;
          const ny = dx / length * beamWidth / 2;
          const ox = -dy / length * beamDepth;
          const oy = dx / length * beamDepth;
          poly([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 + nx + ox, y2 + ny + oy], [x1 + nx + ox, y1 + ny + oy]], color);
          poly([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], color === '#d6ff69' ? '#a6c84b' : color === '#baa7ff' ? '#8270c0' : '#7d9c49');
        };
        if(mode==='triangle'){
                poly([[-180,155],[0,-180],[-45,-98],[-135,155]],'#8aab4c');poly([[0,-180],[180,155],[85,155],[0,-15]],'#baa7ff');poly([[-180,155],[180,155],[100,75],[-100,75]],'#d6ff69');line([[-115,92],[-58,92],[0,-12],[61,92],[116,92]],'#e9e5d8',3);
              } else if(mode==='stairs'){
                for(let i=0;i<13;i++){const a=i*Math.PI*2/13,r=65+i*7,x=Math.cos(a)*r,y=Math.sin(a)*r;ctx.save();ctx.translate(x,y);ctx.rotate(a+Math.PI/2);poly([[-30,-12],[30,-12],[42,0],[-18,0]],i%2?'#baa7ff':'#d6ff69');poly([[-18,0],[42,0],[42,17],[-18,17]],i%2?'#77679f':'#879e45');ctx.restore();}ctx.strokeStyle='#d7d0bd';ctx.lineWidth=12;ctx.beginPath();ctx.arc(0,0,148,.12,Math.PI*1.85);ctx.stroke();
              } else if(mode==='fork'){
                beam(-160,135,-18,-15,45,'#d6ff69');beam(-18,-15,95,-150,45,'#baa7ff');beam(-18,-15,170,145,45,'#85e6da');beam(-18,-15,-145,-155,35,'#8aab4c');
              } else if(mode==='cube'){
                poly([[-115,-105],[0,-165],[120,-105],[0,-42]],'#d6ff69');poly([[-115,-105],[0,-42],[0,112],[-115,45]],'#78934a');poly([[0,-42],[120,-105],[120,45],[0,112]],'#baa7ff');poly([[-50,-85],[0,-112],[57,-82],[0,-50]],'#14151d','#e4e0d5',4);line([[-50,-85],[-50,20],[0,48],[57,18],[57,-82]],'#f5eedf',3);
              } else if(mode==='bridge'){
                beam(-190,-58,-22,-58,43,'#d6ff69');beam(22,-58,190,-58,43,'#baa7ff');beam(-165,110,-22,110,35,'#78934a');beam(22,110,165,110,35,'#85e6da');beam(-22,-58,-22,110,28,'#baa7ff',12);beam(22,-58,22,110,28,'#d6ff69',12);line([[-190,-58],[-190,110],[-165,110]],'#f1efe6',3);line([[190,-58],[190,110],[165,110]],'#f1efe6',3);
              } else if(mode==='arch'){
                poly([[-155,150],[-155,-38],[-104,-105],[-52,-38],[-52,150]],'#d6ff69');poly([[52,150],[52,-38],[104,-105],[155,-38],[155,150]],'#baa7ff');poly([[-155,-38],[-104,-105],[104,-105],[155,-38],[105,-6],[-104,-6]],'#85e6da');line([[-104,-105],[-104,-20],[104,-20],[104,-105]],'#f3eddf',5);line([[-155,150],[-52,150],[52,150],[155,150]],'#11131a',4);
              } else if(mode==='ladder'){
                const left=[],right=[];for(let i=0;i<7;i++){const y=-165+i*55,x=Math.sin(i/6*Math.PI*2)*90;left.push([x-38,y]);right.push([x+38,y]);}line(left,'#d6ff69',15);line(right,'#baa7ff',15);for(let i=0;i<7;i++){const y=-165+i*55,x=Math.sin(i/6*Math.PI*2)*90;beam(x-38,y,x+38,y,11,i%2?'#85e6da':'#d6ff69',7);}line([left[0] ?? [0, 0],right[6] ?? [0, 0],right[0] ?? [0, 0],left[6] ?? [0, 0]],'#e6e0d4',3);
              } else if(mode==='window'){
                poly([[-150,-135],[120,-135],[150,-102],[-120,-102]],'#b4ca72');poly([[-150,-135],[-120,-102],[-120,120],[-150,87]],'#879e45');poly([[-120,-102],[150,-102],[150,120],[-120,120]],'#baa7ff');poly([[-72,-54],[94,-54],[94,70],[-72,70]],'#171923','#e5e1d8',8);line([[-72,8],[94,8],[14,-54],[14,70]],'#d6ff69',5);line([[94,-54],[14,8],[-72,-54]],'#85e6da',4);
              } else if(mode==='pillar'){
                for(let i=0;i<7;i++){const y=-160+i*48,shift=(i%2?82:-82);poly([[-53+shift,y],[53+shift,y],[85+shift,y+24],[-21+shift,y+24]],i%2?'#baa7ff':'#d6ff69');poly([[-21+shift,y+24],[85+shift,y+24],[85+shift,y+49],[-21+shift,y+49]],i%2?'#8170b5':'#859e4a');}line([[-130,-160],[130,176]],'#f0ece0',4);
              } else if(mode==='knot'){
                ctx.lineWidth=38;ctx.strokeStyle='#d6ff69';ctx.beginPath();ctx.moveTo(-170,-90);ctx.bezierCurveTo(170,-220,170,220,-170,90);ctx.stroke();ctx.strokeStyle='#baa7ff';ctx.beginPath();ctx.moveTo(170,-90);ctx.bezierCurveTo(-170,-220,-170,220,170,90);ctx.stroke();ctx.lineWidth=4;ctx.strokeStyle='#13151b';ctx.beginPath();ctx.moveTo(-20,-120);ctx.lineTo(22,-82);ctx.moveTo(20,120);ctx.lineTo(-22,82);ctx.stroke();
              } else if(mode==='helix'){
                for(let i=0;i<12;i++){const a=i/12*Math.PI*2,r=65+i*8,x=Math.cos(a)*r,y=Math.sin(a)*r;beam(x-24,y-28,x+24,y+28,18,i%2?'#baa7ff':'#d6ff69',12);}ctx.strokeStyle='#e9e5d8';ctx.lineWidth=10;ctx.beginPath();ctx.ellipse(0,0,160,94,.45,0,Math.PI*2);ctx.stroke();
              } else if(mode==='trident'){
                beam(0,150,0,-35,54,'#d6ff69');beam(0,-35,-145,-165,40,'#baa7ff');beam(0,-35,0,-190,40,'#85e6da');beam(0,-35,145,-165,40,'#d6ff69');poly([[-65,-5],[0,-74],[65,-5],[0,65]],'#baa7ff');
              } else if(mode==='frame'){
                poly([[-165,-130],[95,-130],[165,-72],[-95,-72]],'#d6ff69');poly([[-165,-130],[-95,-72],[-95,155],[-165,90]],'#849f4a');poly([[-95,-72],[165,-72],[165,155],[-95,155]],'#baa7ff');poly([[-118,-45],[118,-45],[118,125],[-118,125]],'#11131a','#f0eadf',8);line([[-165,-130],[0,0],[165,-72]],'#85e6da',3);
              } else if(mode==='ring'){
                for(let i=0;i<8;i++){const a=i/8*Math.PI*2;const x=Math.cos(a)*125,y=Math.sin(a)*125;ctx.save();ctx.translate(x,y);ctx.rotate(a);poly([[-32,-13],[32,-13],[48,0],[-16,0]],i%2?'#baa7ff':'#d6ff69');poly([[-16,0],[48,0],[48,22],[-16,22]],i%2?'#77669e':'#829b45');ctx.restore();}ctx.strokeStyle='#e8e3d8';ctx.lineWidth=8;ctx.beginPath();ctx.arc(0,0,150,0,Math.PI*2);ctx.stroke();
              } else if(mode==='hourglass'){
                beam(-145,-150,145,150,34,'#d6ff69');beam(145,-150,-145,150,34,'#baa7ff');beam(-145,-150,-145,150,25,'#85e6da');beam(145,-150,145,150,25,'#859d4b');beam(-145,0,145,0,20,'#baa7ff');
              } else if(mode==='spiral'){
                for(let i=0;i<13;i++){const a=i*.54,r=25+i*11,x=Math.cos(a)*r,y=Math.sin(a)*r;beam(x,y,x+Math.cos(a+.8)*40,y+Math.sin(a+.8)*40,17,i%3===0?'#85e6da':i%2?'#baa7ff':'#d6ff69',10);}ctx.strokeStyle='#e9e5d8';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,158,.1,Math.PI*1.82);ctx.stroke();
              } else if(mode==='orbit'){
                poly([[-165,0],[0,-90],[165,0],[0,90]],'#d6ff69');poly([[-165,0],[0,90],[0,155],[-165,65]],'#819b49');poly([[0,90],[165,0],[165,65],[0,155]],'#baa7ff');ctx.strokeStyle='#e9e5d8';ctx.lineWidth=13;ctx.beginPath();ctx.ellipse(0,0,205,75,-.4,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#85e6da';ctx.beginPath();ctx.arc(0,-7,29,0,Math.PI*2);ctx.fill();
              } else if(mode==='nested'){
                for(let i=0;i<5;i++){const r=170-i*28;ctx.strokeStyle=i%2?'#baa7ff':'#d6ff69';ctx.lineWidth=15-i*1.5;ctx.strokeRect(-r*.72,-r*.55,r*1.44,r*1.1);}line([[-122,-92],[125,94]],'#85e6da',7);line([[125,-92],[-122,94]],'#e9e5d8',5);
              } else if(mode==='cantilever'){
                beam(-160,125,-160,-120,34,'#85e6da');beam(-160,-120,165,-120,38,'#d6ff69');beam(165,-120,165,120,30,'#baa7ff');beam(-160,0,165,0,18,'#baa7ff');line([[0,-120],[0,0]],'#e9e5d8',4);beam(-155,125,5,125,35,'#8aab4c');
              } else if(mode==='stairbridge'){
                for(let i=0;i<8;i++){const x=-170+i*44,y=100-i*28;beam(x,y,x+45,y,22,i%2?'#baa7ff':'#d6ff69',14);beam(x+45,y,x+45,y-28,17,'#85e6da',10);}line([[-170,100],[180,-96]],'#e9e5d8',5);line([[-170,125],[180,-71]],'#baa7ff',5);
              } else if(mode==='levitate'){
                poly([[-145,15],[-25,-58],[108,-12],[-22,63]],'#d6ff69');poly([[-22,63],[108,-12],[120,37],[-10,114]],'#8da64e');poly([[-145,15],[-22,63],[-10,114],[-155,65]],'#6a8341');ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(0,160,130,19,0,0,Math.PI*2);ctx.fill();line([[-15,115],[-3,150]],'#baa7ff',4);line([[35,102],[42,147]],'#85e6da',3);
              } else if(mode==='tunnel'){
                for(let i=0;i<8;i++){const f=i/8,r=20+f*180;ctx.strokeStyle=i%2?'#baa7ff':'#d6ff69';ctx.lineWidth=12;ctx.beginPath();ctx.ellipse(0,0,r,r*.62,0,0,Math.PI*2);ctx.stroke();}line([[-180,-110],[180,-110]],'#85e6da',4);line([[-180,110],[180,110]],'#85e6da',4);
              } else if(mode==='openring'){
                for(let i=0;i<9;i++){const a=i/8*Math.PI*1.72-.86,x=Math.cos(a)*135,y=Math.sin(a)*135;ctx.save();ctx.translate(x,y);ctx.rotate(a+Math.PI/2);beam(-26,0,26,0,26,i%2?'#baa7ff':'#d6ff69',13);ctx.restore();}line([[-50,-174],[30,-174],[95,-132]],'#85e6da',9);line([[50,174],[-30,174],[-95,132]],'#e9e5d8',6);
              } else if(mode==='mobius'){
                ctx.strokeStyle='#d6ff69';ctx.lineWidth=37;ctx.beginPath();ctx.ellipse(0,0,155,90,-.28,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#baa7ff';ctx.lineWidth=16;ctx.beginPath();ctx.ellipse(0,0,155,90,-.28,Math.PI*.1,Math.PI*1.05);ctx.stroke();line([[-160,-8],[-80,-45],[0,-5],[80,40],[160,4]],'#f0eadd',4);
              } else if(mode==='infiniteframe'){
                for(let i=0;i<4;i++){const d=i*24;poly([[-160+d,-120+d],[120-d,-120+d],[160-d,-80+d],[160-d,120-d],[-120+d,120-d],[-160+d,80-d]],i%2?'#baa7ff':'#d6ff69');line([[-160+d,-120+d],[160-d,120-d]],'#85e6da',3);}
              } else if(mode==='splitbridge'){
                beam(-175,105,-25,-20,35,'#d6ff69');beam(-25,-20,145,105,35,'#baa7ff');beam(-175,-105,-25,20,35,'#85e6da');beam(-25,20,145,-105,35,'#d6ff69');poly([[-45,-22],[0,-55],[45,-22],[0,11]],'#baa7ff');
              } else if(mode==='foldroom'){
                poly([[-165,-105],[0,-165],[165,-105],[0,-45]],'#d6ff69');poly([[-165,-105],[0,-45],[0,130],[-165,65]],'#819b49');poly([[0,-45],[165,-105],[165,65],[0,130]],'#baa7ff');poly([[-70,-10],[0,-60],[70,-10],[0,40]],'#85e6da');line([[0,-165],[0,-45],[0,130]],'#f0eadf',5);line([[-165,-105],[0,-10],[165,-105]],'#f0eadf',4);
              } else if(mode==='stairwell'){
                for(let i=0;i<9;i++){const x=-160+i*40,y=95-i*22;beam(x,y,x+48,y,19,i%2?'#baa7ff':'#d6ff69',12);beam(x+48,y,x+48,y-22,16,'#85e6da',10);}for(let i=0;i<8;i++){const x=160-i*40,y=-95+i*22;beam(x,y,x-48,y,19,i%2?'#d6ff69':'#baa7ff',12);beam(x-48,y,x-48,y+22,16,'#85e6da',10);}
              } else if(mode==='nesteddoors'){
                for(let i=0;i<5;i++){const x=-145+i*34,y=-140+i*27,w=290-i*68,h=280-i*54;ctx.strokeStyle=['#d6ff69','#baa7ff','#85e6da','#e9e5d8'][i%4] ?? '#d6ff69';ctx.lineWidth=13-i;ctx.strokeRect(x,y,w,h);ctx.fillStyle='#11131a';ctx.fillRect(x+w*.72,y+h*.48,5,5);}
              } else if(mode==='suspendedcube'){
                poly([[-115,-110],[0,-170],[120,-110],[0,-48]],'#d6ff69');poly([[-115,-110],[0,-48],[0,105],[-115,42]],'#819b49');line([[0,-48],[120,-110],[120,42],[0,105]],'#baa7ff',18);line([[-115,-110],[-115,42],[0,105]],'#e9e5d8',5);line([[0,-170],[0,-48]],'#85e6da',5);ctx.strokeStyle='#baa7ff';ctx.lineWidth=9;ctx.beginPath();ctx.arc(0,0,188,.1,Math.PI*1.9);ctx.stroke();
              } else if(mode==='torsion'){
                for(let i=0;i<10;i++){const y=-160+i*34,shift=Math.sin(i*.65)*54;poly([[-52+shift,y],[52+shift,y-8],[77+shift,y+13],[-27+shift,y+22]],i%2?'#baa7ff':'#d6ff69');line([[-52+shift,y],[-27+shift,y+22]],'#e9e5d8',3);}line([[-52,-160],[62,165]],'#85e6da',4);
              } else if(mode==='impossiblegate'){
                beam(-140,125,-140,-125,34,'#d6ff69');beam(-140,-125,140,-125,34,'#baa7ff');beam(140,-125,140,125,34,'#85e6da');beam(-140,125,140,125,34,'#d6ff69');beam(-95,90,-95,-90,13,'#e9e5d8');beam(95,-90,95,90,13,'#e9e5d8');line([[-140,125],[0,0],[140,125],[0,-125],[-140,125]],'#f0eadf',4);
              } else if(mode==='looparch'){
                for(let i=0;i<3;i++){ctx.strokeStyle=['#d6ff69','#baa7ff','#85e6da'][i] ?? '#d6ff69';ctx.lineWidth=23-i*5;ctx.beginPath();ctx.arc(0,15-i*19,130-i*22,Math.PI*.04,Math.PI*1.96);ctx.stroke();}beam(-130,15,0,-125,22,'#d6ff69');beam(0,-125,130,15,22,'#baa7ff');line([[-130,15],[0,15],[130,15]],'#e9e5d8',4);
              } else if(mode==='offsettower'){
                for(let i=0;i<8;i++){const y=-160+i*43,shift=Math.sin(i*.9)*75;poly([[-52+shift,y],[52+shift,y-12],[85+shift,y+12],[-20+shift,y+25]],i%2?'#baa7ff':'#d6ff69');poly([[-20+shift,y+25],[85+shift,y+12],[85+shift,y+43],[-20+shift,y+56]],'#7c8d50');}line([[-100,-160],[120,185]],'#85e6da',4);
              } else if(mode==='fold'){
                // A room that folds through itself: the back wall is drawn as the floor.
                poly([[-170,-135],[-25,-165],[148,-108],[20,-72]],'#baa7ff');
                poly([[-170,-135],[20,-72],[20,118],[-170,68]],'#839d4a');
                poly([[20,-72],[148,-108],[148,80],[20,118]],'#d6ff69');
                poly([[-170,68],[20,118],[148,80],[4,25]],'#85e6da');
                line([[-25,-165],[-25,25],[4,25],[4,-147],[148,-108]],'#f0ece1',5);
                line([[-170,-135],[4,25],[148,80]],'#171923',3);
              } else if(mode==='crossing'){
                beam(-170,-115,0,0,38,'#d6ff69');beam(0,0,170,115,38,'#baa7ff');beam(-170,115,0,0,38,'#85e6da');beam(0,0,170,-115,38,'#d6ff69');poly([[-42,-26],[0,-52],[42,-26],[0,2]],'#baa7ff');line([[-170,-115],[170,115]],'#f0eadf',4);line([[-170,115],[170,-115]],'#f0eadf',4);
              } else {
                poly([[-165,-115],[-45,-155],[20,-70],[-100,-28]],'#d6ff69');poly([[-100,-28],[20,-70],[145,-15],[25,28]],'#baa7ff');poly([[25,28],[145,-15],[165,105],[42,145]],'#85e6da');poly([[-100,-28],[25,28],[42,145],[-82,100]],'#819b49');line([[-165,-115],[-65,-58],[20,-70],[145,-15],[165,105]],'#f1ecdf',4);
              }
        if (warp > 0.45) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = (warp - 0.4) * 0.32;
          ctx.strokeStyle = depth > 0.5 ? '#ff9cba' : '#85e6da';
          ctx.lineWidth = 7 + warp * 13;
          ctx.beginPath();
          ctx.ellipse(Math.sin(angle * 2) * 24, Math.cos(angle) * 18, 190 + warp * 110, 70 + depth * 105, angle * 0.8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (seams) {
          ctx.strokeStyle = 'rgba(255,255,255,.6)';
          ctx.lineWidth = 2.5 + warp * 4;
          ctx.setLineDash([5 + warp * 12, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, 205 + warp * 85, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
        ctx.fillStyle = '#85828f';
        ctx.font = '9px ui-monospace,monospace';
        ctx.textAlign = 'left';
        ctx.fillText('VIEW / ' + Math.round(per * 100) + '%', 12, 18);
        ctx.textAlign = 'center';
        ctx.fillText('FOLLOW THE EDGE. IT MAY NOT RETURN.', width / 2, height - 17);
        renderCount++;
        canvas.dataset.renderCount = String(renderCount);
        canvas.dataset.shape = mode;
        canvas.dataset.angle = angle.toFixed(3);
      };

      const redraw = () => {
        const name = selectedName();
        label.textContent = name.toUpperCase();
        canvas.setAttribute('aria-label', 'Interactive drawing: ' + name + '. Drag to rotate the construction.');
        paint();
      };

      const syncOutputs = () => {
        perspectiveValue.value = perspectiveInput.value + '%';
        perspectiveValue.textContent = perspectiveInput.value + '%';
        edgeValue.value = edgeInput.value + ' px';
        edgeValue.textContent = edgeInput.value + ' px';
        warpValue.value = warpInput.value + '%';
        warpValue.textContent = warpInput.value + '%';
        depthValue.value = depthInput.value + '%';
        depthValue.textContent = depthInput.value + '%';
      };

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        width = Math.max(1, rect.width);
        height = Math.max(260, rect.height);
        pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        redraw();
      };

      const onPointerDown = (event: PointerEvent) => {
        if (hostPaused || disposed) return;
        dragX = event.clientX;
        canvas.setPointerCapture(event.pointerId);
        canvas.style.cursor = 'grabbing';
      };
      const onPointerMove = (event: PointerEvent) => {
        if (dragX === null || hostPaused || disposed) return;
        angle += (event.clientX - dragX) * 0.012;
        dragX = event.clientX;
        redraw();
      };
      const endDrag = () => { dragX = null; canvas.style.cursor = 'grab'; };

      const onKeyDown = (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey || hostPaused) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          angle += event.key === 'ArrowLeft' ? -0.12 : 0.12;
          redraw();
        } else if (event.key === 'Home') {
          event.preventDefault();
          angle = 0;
          redraw();
        }
      };

      const exportPng = () => {
        if (typeof canvas.toBlob !== 'function') {
          setMessage('PNG export is not available in this browser.', 'bad');
          return;
        }
        canvas.toBlob(blob => {
          if (!blob) {
            setMessage('The construction could not be exported. Try again.', 'bad');
            return;
          }
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = 'curioid-impossible-object-' + currentShape() + '.png';
          anchor.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          setMessage('PNG saved: ' + selectedName() + '.', 'good');
        }, 'image/png');
      };

      const onRange = (input: HTMLInputElement) => {
        input.addEventListener('input', () => { syncOutputs(); redraw(); }, { signal: abort });
      };
      [perspectiveInput, edgeInput, warpInput, depthInput].forEach(onRange);
      shapeSelect.addEventListener('change', () => { angle = 0; redraw(); setMessage('Construction changed. Drag the canvas to inspect its perspective.', 'good'); }, { signal: abort });
      seamsInput.addEventListener('change', redraw, { signal: abort });
      viewButton.addEventListener('click', () => { angle += Math.PI / 6; redraw(); setMessage('Viewpoint changed.', 'good'); }, { signal: abort });
      nextButton.addEventListener('click', () => {
        const index = IMPOSSIBLE_OBJECTS_OPTIONS.findIndex(([id]) => id === currentShape());
        shapeSelect.value = IMPOSSIBLE_OBJECTS_OPTIONS[(index + 1) % IMPOSSIBLE_OBJECTS_OPTIONS.length]?.[0] ?? 'triangle';
        angle = 0;
        redraw();
        setMessage('Next construction loaded.', 'good');
      }, { signal: abort });
      extremeButton.addEventListener('click', () => {
        perspectiveInput.value = '100';
        edgeInput.value = '30';
        warpInput.value = '100';
        depthInput.value = '100';
        angle += Math.PI * 0.71;
        syncOutputs();
        redraw();
        setMessage('Reality settings pushed to the extreme.', 'good');
      }, { signal: abort });
      randomButton.addEventListener('click', () => {
        const next = Math.floor(Math.random() * IMPOSSIBLE_OBJECTS_OPTIONS.length);
        shapeSelect.value = IMPOSSIBLE_OBJECTS_OPTIONS[next]?.[0] ?? 'triangle';
        angle = Math.random() * 2 - 1;
        redraw();
        setMessage('A new construction has been selected.', 'good');
      }, { signal: abort });
      exportButton.addEventListener('click', exportPng, { signal: abort });
      canvas.addEventListener('pointerdown', onPointerDown, { signal: abort });
      canvas.addEventListener('pointermove', onPointerMove, { signal: abort });
      canvas.addEventListener('pointerup', endDrag, { signal: abort });
      canvas.addEventListener('pointercancel', endDrag, { signal: abort });
      canvas.addEventListener('lostpointercapture', endDrag, { signal: abort });
      canvas.addEventListener('keydown', onKeyDown, { signal: abort });

      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      context.registerCleanup(() => observer.disconnect(), 'Impossible Objects canvas resize observer');
      context.registerCleanup(() => {
        disposed = true;
        dragX = null;
      }, 'Impossible Objects renderer cleanup');
      canvas.style.cursor = 'grab';
      canvas.style.touchAction = 'none';
      syncOutputs();
      resize();
      redraw();
      setMessage('Choose a construction, then drag to find the impossible angle.', 'normal');

      return {
        pause() { hostPaused = true; dragX = null; canvas.style.cursor = 'grab'; },
        resume() { hostPaused = false; redraw(); },
        dispose() { disposed = true; dragX = null; },
      };
    },
  };
}