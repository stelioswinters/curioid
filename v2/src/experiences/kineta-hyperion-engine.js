const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const panel = (title, body) => `<section class="kineta-panel"><h3>${title}</h3><div>${body}</div></section>`;
const action = (label, key) => `<button type="button" data-kact="${key}">${label}</button>`;
function toast(api, message) {
  if (typeof api.toast === 'function') { api.toast(message); return; }
  const status = api.statusElement;
  if (status) { status.textContent = String(message); status.dataset.tone = 'notice'; }
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.hidden = true;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function kinetaMarkup() {
  const stage = `
    <style>
      .kineta-stage{position:relative;overflow:hidden;border-radius:16px;background:#07101d;min-height:270px;aspect-ratio:16/9;isolation:isolate}
      .kineta-stage .kineta-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
      .kineta-stage .canvas-overlay{z-index:2;pointer-events:none;display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap}
      .kineta-stage .canvas-overlay span{max-width:70%;overflow:hidden;text-overflow:ellipsis}
      .kineta-stage .canvas-overlay span:last-child{text-align:right}
      .kineta-toolbar{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
      .kineta-toolbar button,.kineta-mode-tabs button,.kineta-touch button{border:1px solid rgba(148,183,213,.24);background:rgba(12,25,43,.92);color:#e7f4ff;border-radius:9px;padding:8px 11px;font:700 11px/1.2 ui-monospace,monospace;cursor:pointer;transition:background .15s,border-color .15s,transform .1s}
      .kineta-toolbar button:hover,.kineta-mode-tabs button:hover,.kineta-touch button:hover{border-color:#57cef1;background:rgba(34,69,94,.9)}
      .kineta-toolbar button:active,.kineta-touch button:active{transform:translateY(1px)}
      .kineta-toolbar button:focus-visible,.kineta-mode-tabs button:focus-visible,.kineta-touch button:focus-visible,.kineta-matrix button:focus-visible,.kineta-control input:focus-visible,.kineta-control select:focus-visible,.kineta-canvas:focus-visible{outline:3px solid #fbbf24;outline-offset:3px;box-shadow:0 0 0 2px rgba(251,191,36,.18)}
      .kineta-toolbar button.is-active,.kineta-mode-tabs button.is-active{background:rgba(56,189,248,.2);border-color:rgba(56,189,248,.8);color:#c9f4ff}
      .kineta-toolbar button.is-primary{background:rgba(168,85,247,.2);border-color:rgba(192,132,252,.6)}
      .kineta-mode-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:0 0 10px}
      .kineta-mode-tabs button{padding:9px 5px;letter-spacing:.035em}
      .kineta-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:10px 0}
      .kineta-stat{min-width:0;padding:8px 9px;border:1px solid rgba(137,184,220,.16);border-radius:10px;background:rgba(7,16,29,.72)}
      .kineta-stat span{display:block;color:#8ea9c0;font:9px/1.3 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.09em}
      .kineta-stat strong{display:block;margin-top:3px;color:#f0f8ff;font:700 15px/1.1 ui-monospace,monospace;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis}
      .kineta-control{display:block;margin:8px 0 12px;color:#b4c9dc;font-size:11px}
      .kineta-control>span{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px}
      .kineta-control output{color:#eaf8ff;font:700 11px ui-monospace,monospace;font-variant-numeric:tabular-nums}
      .kineta-control input[type=range]{width:100%;accent-color:#38bdf8;cursor:pointer}
      .kineta-control select{width:100%;background:#101d30;color:#eaf5ff;border:1px solid rgba(148,183,213,.25);border-radius:8px;padding:8px;font-size:11px}
      .kineta-control small{display:block;color:#7892aa;font-size:10px;margin-top:4px;line-height:1.4}
      .kineta-stepper{display:grid;grid-template-columns:34px minmax(0,1fr) 34px;gap:7px;align-items:center}
      .kineta-stepper button{border:1px solid rgba(148,183,213,.25);border-radius:8px;background:#10243a;color:#dff7ff;font-weight:800;height:30px;cursor:pointer}
      .kineta-readout{display:flex;justify-content:space-between;gap:8px;color:#89a4bd;font:10px/1.5 ui-monospace,monospace;margin:8px 0}
      .kineta-readout strong{color:#def5ff}
      .kineta-help{color:#7892aa;font-size:10px;line-height:1.5;margin:8px 0 2px}
      .kineta-progress{height:5px;border-radius:99px;background:rgba(148,163,184,.16);overflow:hidden;margin:7px 0 2px}
      .kineta-progress>i{display:block;width:100%;height:100%;background:linear-gradient(90deg,#38bdf8,#a855f7);transform-origin:left center}
      .kineta-touch{display:none;gap:8px;margin-top:10px}
      .kineta-touch button{flex:1;min-height:42px;touch-action:none;background:#10233a}
      .kineta-gameover{position:absolute;inset:0;z-index:4;display:none;align-items:center;justify-content:center;background:rgba(4,10,19,.78);backdrop-filter:blur(7px);padding:18px;text-align:center}
      .kineta-gameover.is-visible{display:flex}
      .kineta-gameover-card{max-width:330px;width:100%;border:1px solid rgba(251,113,133,.45);background:rgba(13,24,40,.97);border-radius:16px;padding:19px;box-shadow:0 16px 50px #0009}
      .kineta-gameover-card h4{color:#fb9cae;margin:0 0 5px;font:800 16px ui-monospace,monospace}
      .kineta-gameover-card p{color:#a7bdd0;font-size:11px;line-height:1.5;margin:0 0 12px}
      .kineta-gameover-card button{border:1px solid #38bdf8;background:#12334b;color:#e6f8ff;padding:9px 16px;border-radius:9px;font-weight:800;cursor:pointer}
      .kineta-mode-note{color:#8fa9c0;font-size:10px;line-height:1.45;margin:7px 0 0}
      .kineta-only-stride[hidden],.kineta-only-evo[hidden],.kineta-only-sandbox[hidden],.kineta-only-life[hidden],.kineta-only-particles[hidden],.kineta-only-eco[hidden]{display:none!important}
      .kineta-matrix{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-top:8px}
      .kineta-matrix button{min-width:0;padding:6px 2px;border:1px solid rgba(148,183,213,.2);border-radius:6px;background:#0b1b2e;color:#dcefff;font:700 9px ui-monospace,monospace;cursor:pointer}
      .kineta-matrix button[data-sign="positive"]{color:#86efac;border-color:rgba(52,211,153,.35)}
      .kineta-matrix button[data-sign="negative"]{color:#fda4af;border-color:rgba(251,113,133,.35)}
      .kineta-preset-row{display:flex;gap:6px;flex-wrap:wrap}
      .kineta-preset-row button{flex:1;min-width:90px}
      .kineta-note-strong{color:#d9f5ff;font-weight:700}
      @media(max-width:640px){.kineta-stage{min-height:235px;aspect-ratio:4/3}.kineta-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.kineta-touch{display:flex}.kineta-mode-tabs button{font-size:9px}.kineta-toolbar button{padding:8px 9px}.kineta-stage .canvas-overlay{font-size:9px}}
      @media(prefers-reduced-motion:reduce){.kineta-toolbar button,.kineta-mode-tabs button{transition:none}}
    </style>
    <div class="tool-canvas-wrap kineta-stage">
      <canvas class="tool-canvas kineta-canvas" aria-label="KINETA interactive artificial-life simulation" aria-describedby="kineta-keyboard-help" aria-keyshortcuts="Space A D ArrowLeft ArrowRight Shift R E Period C" tabindex="0"></canvas>
      <div class="canvas-overlay"><span data-kstatus role="status" aria-live="polite" aria-atomic="true">INITIALIZING / ONE CREATURE</span><span data-khint aria-hidden="true">EVOLVE · EXPERIMENT · PLAY</span></div>
      <div class="kineta-gameover" data-kgameover><div class="kineta-gameover-card"><h4 data-kover-title>RUN ENDED</h4><p data-kover-copy>Your runner stumbled.</p><button type="button" data-kact="restart">RUN AGAIN</button></div></div>
    </div>
    <p class="kineta-help" id="kineta-keyboard-help">Keyboard: focus the simulation and press Space to pause or resume. In Stride Trial, use A / D or the arrow keys for each leg and hold Shift for focus. Press R to reset the current mode, E to evolve, and in Cellular Life use . to step or C to clear. Shortcuts depend on the active mode.</p>
    <div class="kineta-stats" role="group" aria-label="Current simulation statistics">
      <div class="kineta-stat"><span data-kstat-label="primary">Generation</span><strong data-kstat="primary">01</strong></div>
      <div class="kineta-stat"><span data-kstat-label="secondary">Best distance</span><strong data-kstat="secondary">0.0m</strong></div>
      <div class="kineta-stat"><span data-kstat-label="tertiary">Population</span><strong data-kstat="tertiary">1 / 32</strong></div>
      <div class="kineta-stat"><span data-kstat-label="quaternary">Timer</span><strong data-kstat="quaternary">12.0s</strong></div>
    </div>
    <div class="kineta-toolbar" role="toolbar" aria-label="KINETA simulation actions">
      <button type="button" data-kact="pause" class="is-active">Ⅱ Pause</button>
      <button type="button" data-kact="evolve" class="kineta-only-evo is-primary">✧ Evolve now</button>
      <button type="button" data-kact="add" class="kineta-only-sandbox">＋ Add creature</button>
      <button type="button" data-kact="remove" class="kineta-only-sandbox">− Remove one</button>
      <button type="button" data-kact="orb" class="kineta-only-lab">◉ Add energy orb</button>
      <button type="button" data-kact="restart" class="kineta-only-stride">↻ Restart run</button>
      <button type="button" data-kact="lifeStep" class="kineta-only-life" hidden>▸ Step one tick</button>
      <button type="button" data-kact="lifeSeed" class="kineta-only-life" hidden>✧ Seed pattern</button>
      <button type="button" data-kact="lifeClear" class="kineta-only-life" hidden>⌫ Clear cells</button>
      <button type="button" data-kact="lifeExport" class="kineta-only-life" hidden>⇩ Save PNG to Vault</button>
      <button type="button" data-kact="particleReroll" class="kineta-only-particles" hidden>⤨ New rules</button>
      <button type="button" data-kact="ecoPlant" class="kineta-only-eco" hidden>＋ Drop plants</button>
      <button type="button" data-kact="ecoHerb" class="kineta-only-eco" hidden>＋ Add grazer</button>
      <button type="button" data-kact="ecoPred" class="kineta-only-eco" hidden>＋ Add hunter</button>
      <button type="button" data-kact="reset">↺ Reset scene</button>
    </div>
    <div class="kineta-touch" aria-label="Touch controls for Stride Trial">
      <button type="button" data-kleg="left">◀ LEFT STEP</button>
      <button type="button" data-kleg="right">RIGHT STEP ▶</button>
      <button type="button" data-kfocus>◉ FOCUS</button>
    </div>`;

  const controls = `
    <div class="kineta-mode-tabs" role="group" aria-label="Choose a KINETA game mode">
      <button type="button" data-kmode="evolve" class="is-active" aria-pressed="true">EVOLUTION</button>
      <button type="button" data-kmode="sandbox" aria-pressed="false">SANDBOX</button>
      <button type="button" data-kmode="stride" aria-pressed="false">STRIDE TRIAL</button>
      <button type="button" data-kmode="life" aria-pressed="false">CELLULAR LIFE</button>
      <button type="button" data-kmode="particles" aria-pressed="false">PARTICLE LIFE</button>
      <button type="button" data-kmode="ecosystem" aria-pressed="false">MICRO BIOSPHERE</button>
    </div>
    <div data-ksection="population">
    ${panel('Creature population', `
      <label class="kineta-control"><span><b>Number of creatures</b><output data-kout="population">1 / 32</output></span>
        <div class="kineta-stepper"><button type="button" data-kdelta="-1" aria-label="Remove one creature">−</button><input id="kineta-population" type="range" data-ksetting="population" min="1" max="32" step="1" value="1"><button type="button" data-kdelta="1" aria-label="Add one creature">＋</button></div>
        <small>Starts with one. Increase gradually; the safe cap adapts to the device. Evolution keeps the strongest creatures when the pool changes.</small>
      </label>
      <div class="kineta-readout"><span>Active bodies</span><strong data-kbody-count>01</strong></div>
    `)}
    </div>
    <div class="kineta-only-evo" data-ksection="evolve">
      ${panel('Evolution settings', `
        <label class="kineta-control"><span>Generation timer <output data-kout="generation">12 s</output></span><input id="kineta-generation" type="range" data-ksetting="generation" min="5" max="60" step="1" value="12"><small>How long each generation learns before selection.</small></label>
        <label class="kineta-control"><span>Mutation rate <output data-kout="mutation">30%</output></span><input id="kineta-mutation" type="range" data-ksetting="mutation" min="5" max="85" step="5" value="30"></label>
        <label class="kineta-control"><span>Simulation speed <output data-kout="speed">1×</output></span><input id="kineta-speed" type="range" data-ksetting="speed" min="1" max="4" step="1" value="1"></label>
        <div class="kineta-progress"><i data-kgeneration-progress></i></div>
        <p class="kineta-help">Selection, crossover and controlled mutation create new gaits. Your interaction can still nudge the current population.</p>
      `)}
    </div>
    <div class="kineta-only-stride" data-ksection="stride" hidden>
      ${panel('Stride Trial', `
        <label class="kineta-control"><span>Run timer <output data-kout="runTime">45 s</output></span><input id="kineta-runtime" type="range" data-ksetting="runTime" min="10" max="120" step="5" value="45"></label>
        <label class="kineta-control"><span>Step reach <output data-kout="stride">44 px</output></span><input id="kineta-stride" type="range" data-ksetting="stride" min="24" max="78" step="2" value="44"></label>
        <label class="kineta-control"><span>Course <output data-kout="course">Mixed</output></span><select id="kineta-course" data-ksetting="course"><option value="mixed">Mixed hazards</option><option value="hurdles">Hurdles</option><option value="pendulums">Swinging hazards</option><option value="clear">Clear track</option></select></label>
        <p class="kineta-help">A / ← steps the left leg. D / → steps the right. Alternate your steps. Shift or Focus slows time while its energy lasts. The runner cannot be grabbed.</p>
      `)}
    </div>
    <div class="kineta-only-life" data-ksection="life" hidden>
      ${panel('Cellular Life / rule laboratory', `
        <label class="kineta-control"><span>Automaton rule <output data-kout="lifeRule">Conway B3/S23</output></span><select data-ksetting="lifeRule"><option value="life">Conway · B3/S23</option><option value="highlife">HighLife · B36/S23</option><option value="daynight">Day &amp; Night · B3678/S34678</option><option value="maze">Maze · B3/S12345</option><option value="seeds">Seeds · B2/S</option><option value="brain">Brian's Brain · 3 states</option><option value="crystal">Crystal growth · B236/S1234</option><option value="strange">Unstable field · B235/S234</option></select></label>
        <label class="kineta-control"><span>Evolution speed <output data-kout="lifeSpeed">8 ticks/s</output></span><input type="range" min="1" max="24" step="1" data-ksetting="lifeSpeed" value="8"></label>
        <label class="kineta-control"><span>Brush size <output data-kout="lifeBrush">2 cells</output></span><input type="range" min="1" max="6" step="1" data-ksetting="lifeBrush" value="2"></label>
        <label class="kineta-control"><span>Seed pattern <output data-kout="lifePattern">Glider soup</output></span><select data-ksetting="lifePattern"><option value="gliders">Glider soup</option><option value="random">Random soup</option><option value="pulsar">Pulsars</option><option value="rpentomino">R-pentomino</option><option value="gosper">Gosper-style stream</option></select></label>
        <label class="kineta-control"><span>Random soup density <output data-kout="lifeDensity">34%</output></span><input type="range" min="5" max="85" step="1" data-ksetting="lifeDensity" value="34"></label>
        <label class="kineta-control"><span>Mutation <output data-kout="lifeMutation">24%</output></span><input type="range" min="0" max="100" step="1" data-ksetting="lifeMutation" value="24"></label>
        <label class="kineta-control"><span>Cell palette</span><select data-ksetting="lifeInk"><option value="acid">Signal green</option><option value="mineral">Mineral</option><option value="heat">Heat map</option><option value="mono">Monochrome</option><option value="age">Age glow</option></select></label>
        <p class="kineta-help">Draw with left mouse / touch to add cells. Right-click erases. The grid wraps at its edges. Mutation introduces tiny rule disturbances; density applies when creating a random soup. Step manually or watch patterns emerge.</p>
      `)}
    </div>
    <div class="kineta-only-particles" data-ksection="particles" hidden>
      ${panel('Particle Life / interaction laws', `
        <label class="kineta-control"><span>Particle count <output data-kout="particleCount">140</output></span><input type="range" min="40" max="220" step="10" data-ksetting="particleCount" value="140"></label>
        <label class="kineta-control"><span>Species <output data-kout="particleSpecies">4 colours</output></span><input type="range" min="2" max="5" step="1" data-ksetting="particleSpecies" value="4"></label>
        <label class="kineta-control"><span>Interaction radius <output data-kout="particleRadius">84 px</output></span><input type="range" min="36" max="140" step="4" data-ksetting="particleRadius" value="84"></label>
        <label class="kineta-control"><span>Rule preset</span><select data-ksetting="particlePreset"><option value="orbit">Orbiting cells</option><option value="predator">Predator / prey</option><option value="membrane">Membranes</option><option value="swarm">Swarming chains</option><option value="random">Random soup</option></select></label>
        <div class="kineta-readout"><span>Interaction matrix</span><strong>Tap a cell to cycle its force</strong></div><div class="kineta-matrix" data-kmatrix aria-label="Particle species interaction matrix"></div>
        <p class="kineta-help">Rows are the moving species; columns are the species they react to. Positive forces attract, negative forces repel. Drag to stir; Shift-drag attracts, Alt-drag repels.</p>
      `)}
    </div>
    <div class="kineta-only-eco" data-ksection="ecosystem" hidden>
      ${panel('Micro Biosphere / living world', `
        <label class="kineta-control"><span>Population ceiling <output data-kout="ecoCapacity">64</output></span><input type="range" min="12" max="96" step="4" data-ksetting="ecoCapacity" value="64"></label>
        <label class="kineta-control"><span>Plant regrowth <output data-kout="plantRate">1.2×</output></span><input type="range" min="0.2" max="3" step="0.2" data-ksetting="plantRate" value="1.2"></label>
        <label class="kineta-control"><span>Season length <output data-kout="seasonLength">28 s</output></span><input type="range" min="12" max="60" step="4" data-ksetting="seasonLength" value="28"></label>
        <label class="kineta-control"><span>World interaction</span><select data-ksetting="ecoTool"><option value="food">Drop food</option><option value="grazer">Add grazer</option><option value="hunter">Add hunter</option><option value="meteor">Meteor pulse</option></select></label>
        <div class="kineta-readout"><span>Ecology</span><strong data-keco-lineage>Births 0 · Extinctions 0</strong></div>
        <p class="kineta-help">Grazers eat plants and flee hunters. Hunters chase grazers. Energy, inherited traits and seasonal food availability shape the population. Tap the world to intervene.</p>
      `)}
    </div>
    <div data-ksection="environment">
    ${panel('Environment', `
      <label class="kineta-control"><span>Gravity <output data-kout="gravity">0.70 g</output></span><input id="kineta-gravity" type="range" data-ksetting="gravity" min="0.10" max="2.20" step="0.05" value="0.70"></label>
      <label class="kineta-control"><span>Terrain</span><select id="kineta-biome" data-ksetting="biome"><option value="track">Flat track</option><option value="dunes">Rolling dunes</option><option value="steps">Terraced steps</option><option value="waves">Sine waves</option><option value="bounce">Bouncy field</option></select></label>
    `)}
    </div>
    <div class="kineta-only-evo kineta-only-sandbox" data-ksection="tools">
      ${panel('Physics tools', `
        <label class="kineta-control"><span>Interaction</span><select id="kineta-tool" data-ksetting="tool"><option value="grab">Grab &amp; fling</option><option value="vortex">Gravity vortex</option><option value="shock">Shockwave</option><option value="orb">Energy orb</option><option value="spawn">Creature spawner</option></select></label>
        <p class="kineta-help">Grab and throw a body, pull it into a vortex, blast it away, collect energy orbs, or tap empty space to spawn.</p>
      `)}
    </div>
    <div data-ksection="dna">
    ${panel('Champion vault', `
      <div class="tool-button-row">${action('Save champion','kineta-save')}${action('Load champion','kineta-load')}${action('Export DNA','kineta-export')}</div>
      <p class="kineta-help">Save a creature locally, reload it later or export its genome as a JSON file. Nothing is uploaded.</p>
    `)}
    </div>
    <p class="kineta-mode-note">KINETA is a local physics toy. It uses a bounded fixed-step solver and no external game engine, account, tracking or remote assets.</p>`;

  return `<section class="kineta-layout"><div class="kineta-main-panel">${stage}</div><aside class="kineta-settings-panel">${controls}</aside></section>`;
}


function bindKineta(root, api = {}) {
  const canvas = $('.kineta-canvas', root);
  if (!canvas) return { pause() {}, resume() {}, dispose() {} };
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  if (!ctx) throw new Error('KINETA could not create a 2D canvas context.');
  const $k = (selector) => $(selector, root);
  const $$k = (selector) => [...root.querySelectorAll(selector)];
  const statusEl = $('[data-kstatus]', root);
  const hintEl = $('[data-khint]', root);
  const gameOver = $('[data-kgameover]', root);
  const overTitle = $('[data-kover-title]', root);
  const overCopy = $('[data-kover-copy]', root);
  const bodyCountEl = $('[data-kbody-count]', root);
  const genProgress = $('[data-kgeneration-progress]', root);
  const statEls = {
    primary: $('[data-kstat="primary"]', root),
    secondary: $('[data-kstat="secondary"]', root),
    tertiary: $('[data-kstat="tertiary"]', root),
    quaternary: $('[data-kstat="quaternary"]', root)
  };
  const statLabels = {
    primary: $('[data-kstat-label="primary"]', root),
    secondary: $('[data-kstat-label="secondary"]', root),
    tertiary: $('[data-kstat-label="tertiary"]', root),
    quaternary: $('[data-kstat-label="quaternary"]', root)
  };
  const onAbort = new AbortController();
  const listen = (target, type, handler, options = {}) => target.addEventListener(type, handler, { ...options, signal: onAbort.signal });
  const clampK = (value, min, max) => Math.max(min, Math.min(max, value));
  const randK = (min, max) => min + Math.random() * (max - min);
  const rndSign = () => Math.random() * 2 - 1;
  const TAU = Math.PI * 2;
  const FIXED_DT = 1 / 60;
  const coarseDevice = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const cpuCores = Number(navigator.hardwareConcurrency || 0);
  const deviceMemoryGb = Number(navigator.deviceMemory || 0);
  const lowResourceDevice = coarseDevice || (cpuCores > 0 && cpuCores <= 4) || (deviceMemoryGb > 0 && deviceMemoryGb <= 4);
  const maxPopulation = lowResourceDevice ? (coarseDevice ? 12 : 18) : cpuCores > 0 && cpuCores <= 8 ? 24 : 32;
  const particleCap = lowResourceDevice ? 96 : cpuCores > 0 && cpuCores <= 8 ? 160 : 220;
  const ecoCap = lowResourceDevice ? 36 : cpuCores > 0 && cpuCores <= 8 ? 64 : 96;
  const maxOrbs = lowResourceDevice ? 36 : 60;
  const settings = {
    population: 1, generation: 12, mutation: 30, speed: 1,
    runTime: 45, stride: 44, course: 'mixed', gravity: 0.70,
    biome: 'track', tool: 'grab', lifeRule: 'life', lifeSpeed: 8,
    lifeBrush: 2, lifePattern: 'gliders', lifeDensity: 34, lifeMutation: 24, lifeInk: 'acid', particleCount: coarseDevice ? 90 : 140,
    particleSpecies: 4, particleRadius: 84, particlePreset: 'orbit',
    ecoCapacity: coarseDevice ? 40 : 64, plantRate: 1.2, seasonLength: 28, ecoTool: 'food'
  };
  const readSetting = (name, fallback) => {
    const input = $(`[data-ksetting="${name}"]`, root);
    const value = input ? (input.type === 'range' ? Number(input.value) : input.value) : fallback;
    return typeof fallback === 'number' ? (Number.isFinite(value) ? value : fallback) : String(value || fallback);
  };
  Object.keys(settings).forEach(key => {
    // Keep the deliberately lighter touch-device defaults instead of replacing
    // them with the desktop HTML defaults before applying the device caps.
    if (coarseDevice && (key === 'particleCount' || key === 'ecoCapacity')) return;
    settings[key] = readSetting(key, settings[key]);
  });
  settings.population = clampK(Math.round(settings.population), 1, maxPopulation);
  settings.ecoCapacity = clampK(Math.round(settings.ecoCapacity), 12, ecoCap);
  settings.particleCount = clampK(Math.round(settings.particleCount), 40, particleCap);
  const populationInput = $k('[data-ksetting="population"]');
  populationInput.max = String(maxPopulation);
  populationInput.value = String(settings.population);
  const particleCountInput = $k('[data-ksetting="particleCount"]'); if(particleCountInput) { particleCountInput.max=String(particleCap); particleCountInput.value=String(settings.particleCount); }
  const ecoCapacityInput = $k('[data-ksetting="ecoCapacity"]'); if(ecoCapacityInput) { ecoCapacityInput.max=String(ecoCap); ecoCapacityInput.value=String(settings.ecoCapacity); }

  let mode = 'none';
  let paused = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let disposed = false;
  let width = 1, height = 1, dpr = 1, adaptiveQualityScale = 1;
  let qualityWindowFrames = 0, slowQualityWindows = 0, fastQualityWindows = 0;
  let cameraX = 0, simulationTime = 0, accumulator = 0, lastFrame = 0, rafId = 0, lastRenderAt = 0, frameTimeEma = 16.7;
  let generation = 1, generationLeft = settings.generation;
  let bestDistance = 0, topFitness = 0;
  let creatures = [];
  let particles = [];
  let orbs = [];
  let pointer = { down: false, x: 0, y: 0, worldX: 0, worldY: 0, lastX: 0, lastY: 0, vx: 0, vy: 0 };
  let grabbed = null;
  let walker = null;
  let obstacles = [];
  let nextObstacleX = 520;
  let runLeft = settings.runTime;
  let runEnded = false;
  let runRecord = 0;
  let focusEnergy = 100;
  let focusHeld = false;
  let focusActive = false;
  let inputLeft = false, inputRight = false;
  let lastUi = '';
  let savedChampions = [];
  let championSaveInFlight = false;
  const lifeState = { cols: 0, rows: 0, a: new Uint8Array(0), b: new Uint8Array(0), age: new Uint8Array(0), accumulator: 0, ticks: 0, alive: 0, paint: 1 };
  const particleState = { items: [], matrix: [], species: 4, steps: 0 };
  const particleBuckets = new Map();
  let hudFrameCounter = 0;
  const ecoState = { agents: [], food: [], births: 0, extinctions: 0, grazers: 0, hunters: 0, season: 'SPRING', foodAccumulator: 0, populationPeak: 0, tick: 0 };
  // The ecosystem uses a reusable uniform grid. Its largest sensing radius is
  // 150 px, so a 3 x 3 cell neighbourhood contains every possible target.
  // Agent buckets are updated as each animal moves to preserve sequential
  // simulation semantics within a tick.
  const ECO_GRID_CELL_SIZE = 150;
  const ECO_GRID_FOOD_CAP = 220;
  const ECO_SEASONS = ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'];
  const ECO_CLIMATE = [1.55, 1.15, .72, .42];
  let ecoGridCols = 0, ecoGridRows = 0;
  let ecoFoodGrid = [], ecoAgentGrid = [];
  let ecoGridProbeMarks = new Uint32Array(0), ecoGridProbeToken = 0;
  const ecoAgentCellIndex = new Int32Array(ecoCap + 1);
  const ecoAgentCellOffset = new Int32Array(ecoCap + 1);
  const ecoRemovedAgents = new Uint8Array(ecoCap + 1);
  const ecoRemovedFood = new Uint8Array(ECO_GRID_FOOD_CAP);
  const ecoPendingBabies = [];
  const lifeRules = {
    life: { birth: [3], survive: [2,3], label: 'Conway B3/S23' },
    highlife: { birth: [3,6], survive: [2,3], label: 'HighLife B36/S23' },
    daynight: { birth: [3,6,7,8], survive: [3,4,6,7,8], label: 'Day & Night B3678/S34678' },
    maze: { birth: [3], survive: [1,2,3,4,5], label: 'Maze B3/S12345' },
    seeds: { birth: [2], survive: [], label: 'Seeds B2/S' },
    brain: { birth: [2], survive: [], brain: true, label: "Brian's Brain" },
    crystal: { birth: [2,3,6], survive: [1,2,3,4], label: 'Crystal growth B236/S1234' },
    strange: { birth: [2,3,5], survive: [2,3,4], label: 'Unstable field B235/S234' }
  };
  const storageKey = 'kineta-hyperion-champions-v1';
  const colors = ['#55d6ff','#a78bfa','#fb7185','#fbbf24','#34d399','#f472b6','#60a5fa','#c4b5fd','#bef264'];
  const offscreen = document.createElement('canvas');
  const bg = offscreen.getContext('2d');

  function safeReadChampions() {
    return Array.isArray(api.champions) ? api.champions.map(item => ({
      name: item.name, savedAt: item.savedAt,
      genome: cloneGenome(item.genome)
    })) : [];
  }
  savedChampions = safeReadChampions();

  function terrainY(worldX) {
    const base = height * 0.79;
    if (mode === 'stride' || settings.biome === 'track') return base;
    if (settings.biome === 'steps') return base - Math.floor(worldX / 175) % 2 * 28 - Math.sin(Math.floor(worldX / 175) * .35) * 12;
    if (settings.biome === 'waves') return base - Math.sin(worldX * .012) * 34 - Math.cos(worldX * .0036) * 18;
    if (settings.biome === 'bounce') return base - Math.sin(worldX * .008) * 14;
    return base - Math.sin(worldX * .0065) * 34 - Math.sin(worldX * .016 + .9) * 12;
  }

  function makeGenome() {
    const count = 4 + Math.floor(Math.random() * 3);
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / Math.max(1, count - 1)) * TAU + randK(-.34, .34);
      const radius = i === 0 ? 0 : randK(13, 34);
      nodes.push({
        ox: i === 0 ? 0 : Math.cos(angle) * radius,
        oy: i === 0 ? 0 : Math.sin(angle) * radius,
        mass: i === 0 ? 1.5 : randK(.65, 1.25),
        r: i === 0 ? 10 : randK(5.5, 9),
        grip: randK(.38, .94)
      });
    }
    const springs = [];
    for (let i = 1; i < count; i++) {
      const parent = i === 1 ? 0 : Math.random() < .52 ? i - 1 : 0;
      const dx = nodes[i].ox - nodes[parent].ox;
      const dy = nodes[i].oy - nodes[parent].oy;
      const muscle = i > 1 || Math.random() < .7;
      springs.push({ a: parent, b: i, rest: Math.max(15, Math.hypot(dx, dy)), stiffness: muscle ? randK(.18, .34) : .46, muscle, amp: muscle ? randK(.13, .44) : 0, freq: muscle ? randK(1.6, 5.4) : 0, phase: randK(0, TAU), bias: randK(-.12, .12) });
      if (i > 2 && Math.random() < .28 && springs.length < 12) {
        const q = Math.floor(Math.random() * (i - 1));
        springs.push({ a: q, b: i, rest: Math.max(16, Math.hypot(nodes[i].ox - nodes[q].ox, nodes[i].oy - nodes[q].oy)), stiffness: .22, muscle: true, amp: randK(.12, .34), freq: randK(1.5, 4.6), phase: randK(0, TAU), bias: 0 });
      }
    }
    return { hue: Math.floor(randK(0, 360)), nodes, springs };
  }

  function cloneGenome(genome) {
    return { hue: genome.hue, nodes: genome.nodes.map(node => ({ ...node })), springs: genome.springs.map(spring => ({ ...spring })) };
  }

  function validGenome(genome) {
    if (!genome || !Array.isArray(genome.nodes) || !Array.isArray(genome.springs) || genome.nodes.length < 3 || genome.nodes.length > 10 || genome.springs.length < 2 || genome.springs.length > 18) return false;
    if (!genome.nodes.every(node => node && ['ox','oy','mass','r','grip'].every(key => Number.isFinite(Number(node[key]))) && node.mass > 0 && node.r > 0)) return false;
    return genome.springs.every(spring => spring && Number.isInteger(spring.a) && Number.isInteger(spring.b) && spring.a >= 0 && spring.b >= 0 && spring.a < genome.nodes.length && spring.b < genome.nodes.length && spring.a !== spring.b && Number.isFinite(spring.rest) && spring.rest > 0);
  }

  function mutateGenome(parent, rate = settings.mutation / 100) {
    const genome = cloneGenome(parent);
    if (Math.random() < rate) genome.hue = (genome.hue + rndSign() * 34 + 360) % 360;
    genome.nodes.forEach(node => {
      if (Math.random() < rate) {
        node.ox = clampK(node.ox + rndSign() * 13, -64, 64);
        node.oy = clampK(node.oy + rndSign() * 12, -58, 58);
        node.mass = clampK(node.mass + rndSign() * .2, .4, 1.8);
        node.r = clampK(node.r + rndSign() * 1.4, 4.5, 12);
        node.grip = clampK(node.grip + rndSign() * .16, .1, .99);
      }
    });
    genome.springs.forEach(spring => {
      if (Math.random() < rate) {
        spring.rest = clampK(spring.rest + rndSign() * 8, 12, 90);
        spring.stiffness = clampK(spring.stiffness + rndSign() * .08, .1, .62);
        if (spring.muscle) {
          spring.amp = clampK(spring.amp + rndSign() * .12, 0, .6);
          spring.freq = clampK(spring.freq + rndSign() * 1.1, .5, 8);
          spring.phase += rndSign() * .75;
        }
      }
    });
    if (Math.random() < rate * .12 && genome.nodes.length < 8 && genome.springs.length < 14) {
      const anchor = Math.floor(Math.random() * genome.nodes.length);
      const node = genome.nodes[anchor];
      const ox = clampK(node.ox + rndSign() * 26, -64, 64);
      const oy = clampK(node.oy + rndSign() * 24, -58, 58);
      const index = genome.nodes.length;
      genome.nodes.push({ ox, oy, mass: randK(.65, 1.15), r: randK(5.5, 8.5), grip: randK(.48, .9) });
      genome.springs.push({ a: anchor, b: index, rest: Math.max(16, Math.hypot(ox - node.ox, oy - node.oy)), stiffness: .27, muscle: true, amp: randK(.2, .4), freq: randK(2, 5), phase: randK(0, TAU), bias: 0 });
    }
    return genome;
  }

  function crossoverGenome(a, b) {
    const base = cloneGenome(Math.random() < .5 ? a : b);
    for (let i = 0; i < base.nodes.length; i++) if (b.nodes[i] && Math.random() < .45) base.nodes[i] = { ...b.nodes[i] };
    for (let i = 0; i < base.springs.length; i++) if (b.springs[i] && Math.random() < .45) base.springs[i] = { ...b.springs[i] };
    return base;
  }

  class KCreature {
    constructor(genome, startX = 100) {
      this.genome = cloneGenome(genome);
      this.startX = startX;
      this.reset(startX);
    }
    reset(startX = this.startX) {
      this.startX = startX;
      this.maxX = startX;
      this.orbs = 0;
      this.novelty = 0;
      this.fitness = 0;
      this.points = this.genome.nodes.map((node, index) => {
        const x = startX + node.ox;
        const gy = terrainY(x);
        const y = Math.min(gy - 34 + node.oy, gy - node.r - 5);
        return { x, y, px: x, py: y, mass: node.mass, r: node.r, grip: node.grip, grounded: false, core: index === 0 };
      });
    }
    center() {
      let x = 0, y = 0, weight = 0;
      this.points.forEach(point => { x += point.x * point.mass; y += point.y * point.mass; weight += point.mass; });
      return { x: x / Math.max(.001, weight), y: y / Math.max(.001, weight) };
    }
    step(dt, time) {
      const gravity = 680 * settings.gravity;
      for (let index = 0; index < this.points.length; index++) {
        const point = this.points[index];
        point.grounded = false;
        if (grabbed && grabbed.creature === this && grabbed.point === point) continue;
        let vx = (point.x - point.px) * .992;
        let vy = (point.y - point.py) * .992;
        point.px = point.x; point.py = point.y;
        let ax = 0, ay = gravity;
        if (pointer.down && (mode === 'evolve' || mode === 'sandbox') && (settings.tool === 'vortex' || settings.tool === 'shock')) {
          const dx = pointer.worldX - point.x, dy = pointer.worldY - point.y;
          const distance = Math.max(24, Math.hypot(dx, dy));
          if (distance < 260) {
            const force = (1 - distance / 260) * (settings.tool === 'vortex' ? 1450 : 0);
            if (force) { ax += dx / distance * force; ay += dy / distance * force; }
          }
        }
        point.x += vx + ax * dt * dt;
        point.y += vy + ay * dt * dt;
        if (point.x < 12) { point.x = 12; point.px = point.x + vx * .25; }
        const gy = terrainY(point.x);
        if (point.y + point.r > gy) {
          const impact = Math.abs(point.y - point.py);
          point.y = gy - point.r;
          point.grounded = true;
          const friction = settings.biome === 'bounce' ? .22 : point.grip * .38;
          point.px = point.x - (point.x - point.px) * (1 - friction);
          point.py = point.y + (point.y - point.py) * (settings.biome === 'bounce' && impact > 5 ? -.22 : .12);
        }
      }
      for (let iteration = 0; iteration < 5; iteration++) {
        for (const spring of this.genome.springs) {
          const a = this.points[spring.a], b = this.points[spring.b];
          if (!a || !b) continue;
          let target = spring.rest;
          if (spring.muscle) {
            const contact = (a.grounded || b.grounded) ? .12 : 0;
            target *= 1 + (Math.sin(time * spring.freq + spring.phase) + spring.bias + contact) * spring.amp;
          }
          const dx = b.x - a.x, dy = b.y - a.y;
          const distance = Math.max(.001, Math.hypot(dx, dy));
          const difference = (distance - target) / distance;
          const ia = grabbed && grabbed.point === a ? 0 : 1 / a.mass;
          const ib = grabbed && grabbed.point === b ? 0 : 1 / b.mass;
          const total = ia + ib;
          if (total <= 0) continue;
          const correction = spring.stiffness * difference;
          const cx = dx * correction, cy = dy * correction;
          a.x += cx * ia / total; a.y += cy * ia / total;
          b.x -= cx * ib / total; b.y -= cy * ib / total;
        }
        for (const point of this.points) {
          const gy = terrainY(point.x);
          if (point.y + point.r > gy) { point.y = gy - point.r; point.grounded = true; }
        }
      }
      const center = this.center();
      this.maxX = Math.max(this.maxX, center.x);
      this.fitness = Math.max(0, center.x - this.startX) + Math.max(0, this.maxX - this.startX) * .34 + this.orbs * 55 + this.novelty;
    }
    draw(camX, champion = false) {
      const hue = this.genome.hue;
      ctx.lineCap = 'round';
      for (const spring of this.genome.springs) {
        const a = this.points[spring.a], b = this.points[spring.b];
        if (!a || !b) continue;
        ctx.beginPath(); ctx.moveTo(a.x - camX, a.y); ctx.lineTo(b.x - camX, b.y);
        ctx.lineWidth = spring.muscle ? 3 : 2;
        ctx.strokeStyle = champion ? 'rgba(251,191,36,.95)' : spring.muscle ? `hsla(${(hue + 35) % 360},90%,68%,.82)` : 'rgba(219,234,254,.34)';
        ctx.stroke();
      }
      this.points.forEach(point => {
        const x = point.x - camX;
        ctx.beginPath(); ctx.arc(x, point.y, point.r, 0, TAU);
        ctx.fillStyle = champion ? '#fde68a' : point.core ? `hsl(${hue},88%,65%)` : `hsl(${hue},70%,48%)`;
        ctx.fill(); ctx.lineWidth = champion ? 2 : 1.2;
        ctx.strokeStyle = champion ? '#f59e0b' : `hsla(${hue},90%,78%,.7)`; ctx.stroke();
      });
    }
  }

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = Math.max(260, rect.width || canvas.clientWidth || 640);
    const nextHeight = Math.max(190, rect.height || canvas.clientHeight || 360);
    const lowMemory = Number(navigator.deviceMemory || 0) > 0 && Number(navigator.deviceMemory) <= 4;
    const lowCpu = Number(navigator.hardwareConcurrency || 0) > 0 && Number(navigator.hardwareConcurrency) <= 4;
    const baseDpr = Math.min((coarseDevice || lowMemory || lowCpu) ? 1.0 : 1.15, window.devicePixelRatio || 1);
    const nextDpr = Math.max(.72, baseDpr * adaptiveQualityScale);
    const changed = Math.abs(nextWidth - width) > .5 || Math.abs(nextHeight - height) > .5 || nextDpr !== dpr;
    width = nextWidth; height = nextHeight; dpr = nextDpr;
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (changed) { buildBackground(); if (lifeState.cols) resizeLifeGrid(true); }
    return changed;
  }

  function buildBackground() {
    offscreen.width = Math.max(1, Math.floor(width * dpr));
    offscreen.height = Math.max(1, Math.floor(height * dpr));
    bg.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gradient = bg.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#07101d'); gradient.addColorStop(1, '#101d31');
    bg.fillStyle = gradient; bg.fillRect(0, 0, width, height);
    bg.fillStyle = 'rgba(186,230,253,.16)';
    const stars = Math.min(100, Math.floor(width * height / 8500));
    for (let i = 0; i < stars; i++) {
      const x = ((i * 197.3 + 41) % 100) * .01 * width;
      const y = ((i * 89.7 + 17) % 72) * .01 * height;
      bg.fillRect(x, y, i % 3 ? 1 : 1.5, i % 3 ? 1 : 1.5);
    }
  }

  function createParticles(x, y, color, count = 9, speed = 1) {
    for (let i = 0; i < count && particles.length < particleCap; i++) {
      const angle = randK(0, TAU), velocity = randK(40, 165) * speed;
      particles.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 25, life: randK(.32, .7), max: .7, color });
    }
  }
  function updateParticles(dt) {
    // Compact in-place instead of splicing the array once per expired particle.
    // This keeps transient bursts allocation-light on slower mobile browsers.
    let write = 0;
    for (let i = 0; i < particles.length; i++) {
      const particle = particles[i];
      particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.vy += 260 * dt; particle.life -= dt;
      if (particle.life > 0) particles[write++] = particle;
    }
    particles.length = write;
  }
  function addOrb(x, y) {
    if (orbs.length >= maxOrbs) { toast(api, 'The energy field is full. Collect a few orbs first.'); return; }
    const ox = Number.isFinite(x) ? x : 170 + Math.random() * 700;
    const oy = Number.isFinite(y) ? y : terrainY(ox) - randK(45, 130);
    orbs.push({ x: ox, y: oy, r: 7, phase: randK(0, TAU) });
  }
  function resetOrbs() {
    orbs = [];
    for (let i = 0; i < Math.min(14, maxOrbs); i++) addOrb(190 + i * 115 + randK(-20, 20));
  }
  function resizeLifeGrid(preserve = false) {
    const cols = clampK(Math.floor(width / 6), 48, 160);
    const rows = clampK(Math.floor(height / 6), 32, 90);
    if (cols === lifeState.cols && rows === lifeState.rows) return;
    const nextA = new Uint8Array(cols * rows), nextAge = new Uint8Array(cols * rows);
    if (preserve && lifeState.cols && lifeState.rows) {
      const copyW = Math.min(cols, lifeState.cols), copyH = Math.min(rows, lifeState.rows);
      const offsetX = Math.floor((cols - copyW) / 2), offsetY = Math.floor((rows - copyH) / 2);
      const oldX = Math.floor((lifeState.cols - copyW) / 2), oldY = Math.floor((lifeState.rows - copyH) / 2);
      for (let y = 0; y < copyH; y++) for (let x = 0; x < copyW; x++) {
        const src = (oldY + y) * lifeState.cols + oldX + x, dst = (offsetY + y) * cols + offsetX + x;
        nextA[dst] = lifeState.a[src]; nextAge[dst] = lifeState.age[src];
      }
    }
    lifeState.cols = cols; lifeState.rows = rows; lifeState.a = nextA; lifeState.b = new Uint8Array(cols * rows); lifeState.age = nextAge;
    countLifeCells();
  }
  function countLifeCells() {
    let alive = 0; for (let i = 0; i < lifeState.a.length; i++) if (lifeState.a[i] === 1) alive++;
    lifeState.alive = alive;
  }
  function lifeIndex(x,y) { return ((y + lifeState.rows) % lifeState.rows) * lifeState.cols + ((x + lifeState.cols) % lifeState.cols); }
  function paintLife(px,py,state = 1) {
    resizeLifeGrid(false);
    const rect = canvas.getBoundingClientRect();
    const gx = clampK(Math.floor(px / Math.max(1,rect.width) * lifeState.cols),0,lifeState.cols-1);
    const gy = clampK(Math.floor(py / Math.max(1,rect.height) * lifeState.rows),0,lifeState.rows-1);
    const radius = Math.max(1, Math.round(settings.lifeBrush));
    for (let oy=-radius;oy<=radius;oy++) for(let ox=-radius;ox<=radius;ox++) {
      if (ox*ox+oy*oy>radius*radius+1) continue;
      const idx=lifeIndex(gx+ox,gy+oy); lifeState.a[idx]=state; lifeState.age[idx]=state===1?1:0;
    }
    countLifeCells();
  }
  function seedLife(pattern = settings.lifePattern) {
    resizeLifeGrid(false); lifeState.a.fill(0); lifeState.age.fill(0);
    const cx=Math.floor(lifeState.cols/2), cy=Math.floor(lifeState.rows/2);
    const put=(x,y)=>{const i=lifeIndex(cx+x,cy+y);lifeState.a[i]=1;lifeState.age[i]=1;};
    if(pattern==='random') {
      for(let i=0;i<lifeState.a.length;i++) if(Math.random()<settings.lifeDensity/100){lifeState.a[i]=1;lifeState.age[i]=1;}
    } else if(pattern==='pulsar') {
      const points=[]; for(const sign of [-1,1]) for(const offset of [-6,-1,1,6]) for(const y of [-4,-3,-2,2,3,4]) points.push([sign*offset,y]);
      points.forEach(([x,y])=>put(x,y));
      points.forEach(([x,y])=>put(y,x));
    } else if(pattern==='rpentomino') {
      [[0,-1],[1,-1],[-1,0],[0,0],[0,1]].forEach(([x,y])=>put(x,y));
    } else if(pattern==='gosper') {
      // Compact glider-gun-inspired stream; deliberately small for the responsive canvas.
      [[-18,-4],[-17,-4],[-18,-3],[-17,-3],[-8,-4],[-8,-3],[-8,-2],[-7,-5],[-7,-1],[-6,-6],[-6,0],[-5,-6],[-5,0],[-4,-3],[-3,-5],[-3,-1],[-2,-4],[-2,-3],[-2,-2],[4,-6],[4,-5],[4,-4],[5,-6],[5,-5],[5,-4],[6,-7],[6,-3],[8,-8],[8,-7],[8,-3],[8,-2],[18,-6],[19,-6],[18,-5],[19,-5]].forEach(([x,y])=>put(x,y));
    } else {
      for(let i=0;i<14;i++) {
        const x=Math.floor(randK(-lifeState.cols*.42,lifeState.cols*.42)),y=Math.floor(randK(-lifeState.rows*.4,lifeState.rows*.4));
        [[0,0],[1,0],[2,0],[2,-1],[1,-2]].forEach(([dx,dy])=>{const idx=lifeIndex(cx+x+dx,cy+y+dy);lifeState.a[idx]=1;lifeState.age[idx]=1;});
      }
    }
    lifeState.ticks=0; lifeState.accumulator=0; countLifeCells(); updateHud();
  }
  function stepLife() {
    const rule=lifeRules[settings.lifeRule]||lifeRules.life, mutation=settings.lifeMutation/100, cols=lifeState.cols, rows=lifeState.rows;
    if(!cols||!rows) resizeLifeGrid(false);
    const a=lifeState.a,b=lifeState.b,age=lifeState.age; let alive=0;
    for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
      let neighbors=0;
      for(let oy=-1;oy<=1;oy++) for(let ox=-1;ox<=1;ox++) if(ox||oy) neighbors += a[lifeIndex(x+ox,y+oy)]===1?1:0;
      const idx=y*cols+x, current=a[idx]; let next=0;
      if(rule.brain) next=current===1?2:current===2?0:neighbors===2?1:0;
      else next=current===1?(rule.survive.includes(neighbors)?1:0):(rule.birth.includes(neighbors)?1:0);
      if(mutation>0 && Math.random()<mutation*.006) next=next?0:1;
      b[idx]=next;
      if(next===1){age[idx]=current===1?Math.min(255,age[idx]+1):1;alive++;} else age[idx]=0;
    }
    lifeState.a=b; lifeState.b=a; lifeState.alive=alive; lifeState.ticks++;
    // Canvas painting and HUD updates are batched by the main frame loop.
  }
  function renderLife() {
    ctx.fillStyle='#050d18';ctx.fillRect(0,0,width,height);
    const cw=width/lifeState.cols,ch=height/lifeState.rows,a=lifeState.a,age=lifeState.age;
    for(let y=0;y<lifeState.rows;y++) for(let x=0;x<lifeState.cols;x++) {
      const idx=y*lifeState.cols+x,v=a[idx]; if(!v) continue;
      const ink=settings.lifeInk;
      if(ink==='mono') ctx.fillStyle=v===1?'#e9e6df':'#777481';
      else if(ink==='heat') ctx.fillStyle=v===1?`hsl(${(115-lifeState.ticks%100+360)%360},88%,${48+((x+y)%5)*5}%)`:'#ff9cba';
      else if(ink==='mineral') ctx.fillStyle=v===1?['#d6ff69','#baa7ff','#85e6da','#f0d7a8'][(x*7+y*3+lifeState.ticks)%4]:'#ff9cba';
      else if(ink==='acid') ctx.fillStyle=v===1?'#d6ff69':(settings.lifeRule==='brain'?'#baa7ff':'#85e6da');
      else {const hue=(178+Math.min(100,age[idx]*2.3))%360;ctx.fillStyle=v===1?`hsla(${hue},88%,${54+Math.min(14,age[idx]*.2)}%,.95)`:'rgba(168,85,247,.36)';}
      ctx.fillRect(x*cw+.45,y*ch+.45,Math.max(1,cw-.8),Math.max(1,ch-.8));
    }
    ctx.fillStyle='rgba(148,163,184,.24)';ctx.font='10px ui-monospace,monospace';ctx.fillText(`${lifeState.cols}×${lifeState.rows} CELLS · TICK ${lifeState.ticks}`,12,height-12);
  }
  function makeParticleRules(preset, n) {
    const m=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?-.16:0));
    for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
      if(preset==='predator') m[i][j]=i===j?.12:(i-j+n)%n===1?.82:(i-j+n)%n===n-1?-.72:-.18;
      else if(preset==='membrane') m[i][j]=i===j?.18:Math.abs(i-j)===1?.64:-.46;
      else if(preset==='swarm') m[i][j]=i===j?.42:Math.abs(i-j)===1?.48:-.22;
      else if(preset==='orbit') m[i][j]=i===j?-.08:Math.sin((i+1)*(j+2)*1.7)*.62;
      else m[i][j]=i===j?randK(-.5,.5):randK(-.85,.85);
    }
    return m;
  }
  function resetParticles(count=settings.particleCount) {
    const n=clampK(Math.round(count),40,particleCap),species=clampK(Math.round(settings.particleSpecies),2,5);
    settings.particleCount=n;particleState.species=species;particleState.items=[];particleState.steps=0;
    particleState.matrix=makeParticleRules(settings.particlePreset,species);
    for(let i=0;i<n;i++) particleState.items.push({x:randK(10,width-10),y:randK(10,height-10),vx:randK(-18,18),vy:randK(-18,18),type:i%species});
    renderParticleMatrix();updateControls();
  }
  function renderParticleMatrix() {
    const box=$k('[data-kmatrix]'); if(!box) return;
    box.textContent=''; const n=particleState.species;
    for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
      const value=particleState.matrix[i]?.[j]||0,button=document.createElement('button');
      button.type='button';button.dataset.kmatrix=`${i},${j}`;button.dataset.sign=value>=0?'positive':'negative';
      button.title=`Species ${i+1} reacting to species ${j+1}. Click to change force.`;
      button.textContent=`${i+1}→${j+1} ${value>=0?'+':''}${value.toFixed(1)}`;box.appendChild(button);
    }
  }
  function particleStep(dt) {
    const items=particleState.items,n=particleState.species,radius=settings.particleRadius,cell=radius;
    const buckets=particleBuckets;for(const list of buckets.values())list.length=0;
    for(let i=0;i<items.length;i++){const p=items[i],cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell),key=cx*65536+cy;let list=buckets.get(key);if(!list)buckets.set(key,list=[]);list.push(i);}
    const matrix=particleState.matrix;
    for(let i=0;i<items.length;i++) {
      const p=items[i],cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell);let ax=0,ay=0;
      for(let oy=-1;oy<=1;oy++) for(let ox=-1;ox<=1;ox++) {
        const list=buckets.get((cx+ox)*65536+(cy+oy));if(!list)continue;
        for(let qidx=0;qidx<list.length;qidx++) {const j=list[qidx];if(i===j)continue;const q=items[j];let dx=q.x-p.x,dy=q.y-p.y;const d2=dx*dx+dy*dy;
          if(d2<.001||d2>radius*radius)continue;const d=Math.sqrt(d2),strength=matrix[p.type][q.type];
          const core=d<8?-1.35:strength*(1-d/radius);ax+=(dx/d)*core*118;ay+=(dy/d)*core*118;
        }
      }
      if(pointer.down&&mode==='particles') {let dx=pointer.x-p.x,dy=pointer.y-p.y,d=Math.max(8,Math.hypot(dx,dy));if(d<125){const polarity=pointer.fieldMode==='repel'?-1:pointer.fieldMode==='attract'?1:.22;const f=(1-d/125)*polarity*250;ax+=dx/d*f;ay+=dy/d*f;}}
      p.vx=(p.vx+ax*dt)*.985;p.vy=(p.vy+ay*dt)*.985;
    }
    for(const p of items){p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.x<0)p.x+=width;else if(p.x>=width)p.x-=width;if(p.y<0)p.y+=height;else if(p.y>=height)p.y-=height;}
    particleState.steps++;
  }
  function renderParticles() {
    ctx.fillStyle='#050d18';ctx.fillRect(0,0,width,height);
    const palette=['#5eead4','#f472b6','#fbbf24','#a78bfa','#60a5fa'];
    for(const p of particleState.items){ctx.fillStyle=palette[p.type%palette.length];ctx.globalAlpha=.88;ctx.beginPath();ctx.arc(p.x,p.y,2.6,0,TAU);ctx.fill();}
    ctx.globalAlpha=1;ctx.fillStyle='rgba(148,163,184,.3)';ctx.font='10px ui-monospace,monospace';ctx.fillText(`${particleState.items.length} PARTICLES · ${particleState.species} SPECIES · STEP ${particleState.steps}`,12,height-12);
  }
  function ecoGridHasUsefulSpread(food, agents) {
    let token = ++ecoGridProbeToken;
    if (token >= 0xffffffff) {
      ecoGridProbeMarks.fill(0);
      token = ecoGridProbeToken = 1;
    }
    let uniqueCells = 0;
    const sampleGroups = 2;
    for (let group = 0; group < sampleGroups; group++) {
      const items = group === 0 ? food : agents;
      const sampleCount = Math.min(12, items.length);
      for (let sample = 0; sample < sampleCount; sample++) {
        const itemIndex = sampleCount === 1 ? 0 : Math.round(sample * (items.length - 1) / (sampleCount - 1));
        const item = items[itemIndex];
        const cellX = clampK(Math.floor(item.x / ECO_GRID_CELL_SIZE), 0, ecoGridCols - 1);
        const cellY = clampK(Math.floor(item.y / ECO_GRID_CELL_SIZE), 0, ecoGridRows - 1);
        const cellIndex = cellY * ecoGridCols + cellX;
        if (ecoGridProbeMarks[cellIndex] !== token) {
          ecoGridProbeMarks[cellIndex] = token;
          uniqueCells++;
          if (uniqueCells >= 8) return true;
        }
      }
    }
    return false;
  }

  function prepareEcoSpatialGrid(food, agents) {
    const cols = Math.max(1, Math.ceil(width / ECO_GRID_CELL_SIZE));
    const rows = Math.max(1, Math.ceil(height / ECO_GRID_CELL_SIZE));
    const bucketCount = cols * rows;
    if (cols !== ecoGridCols || rows !== ecoGridRows) {
      ecoGridCols = cols;
      ecoGridRows = rows;
      ecoGridProbeMarks = new Uint32Array(bucketCount);
      ecoGridProbeToken = 0;
      ecoFoodGrid = [];
      ecoAgentGrid = [];
    }
    // A tiny sample rejects tightly clustered scenes before allocating or
    // clearing any per-cell arrays. Those scenes are faster with direct scans.
    if (!ecoGridHasUsefulSpread(food, agents)) return false;
    if (ecoFoodGrid.length !== bucketCount || ecoAgentGrid.length !== bucketCount) {
      ecoFoodGrid = Array.from({ length: bucketCount }, () => []);
      ecoAgentGrid = Array.from({ length: bucketCount }, () => []);
    } else {
      for (let i = 0; i < bucketCount; i++) {
        ecoFoodGrid[i].length = 0;
        ecoAgentGrid[i].length = 0;
      }
    }
    for (let i = 0; i < food.length; i++) {
      const item = food[i];
      const cellX = clampK(Math.floor(item.x / ECO_GRID_CELL_SIZE), 0, ecoGridCols - 1);
      const cellY = clampK(Math.floor(item.y / ECO_GRID_CELL_SIZE), 0, ecoGridRows - 1);
      const bucket = ecoFoodGrid[cellY * ecoGridCols + cellX];
      bucket.push(i);
      if (bucket.length > 40) return false;
    }
    for (let i = 0; i < agents.length; i++) {
      const agent = agents[i];
      const cellX = clampK(Math.floor(agent.x / ECO_GRID_CELL_SIZE), 0, ecoGridCols - 1);
      const cellY = clampK(Math.floor(agent.y / ECO_GRID_CELL_SIZE), 0, ecoGridRows - 1);
      const cellIndex = cellY * ecoGridCols + cellX;
      const bucket = ecoAgentGrid[cellIndex];
      ecoAgentCellIndex[i] = cellIndex;
      ecoAgentCellOffset[i] = bucket.length;
      bucket.push(i);
      if (bucket.length > 16) return false;
    }
    // Dense clusters are cheaper to scan directly. The grid is reserved for
    // large, spatially distributed populations where it actually cuts work.
    return true;
  }

  function moveEcoAgentBucket(index, x, y) {
    const cellX = clampK(Math.floor(x / ECO_GRID_CELL_SIZE), 0, ecoGridCols - 1);
    const cellY = clampK(Math.floor(y / ECO_GRID_CELL_SIZE), 0, ecoGridRows - 1);
    const nextCell = cellY * ecoGridCols + cellX;
    const currentCell = ecoAgentCellIndex[index];
    if (nextCell === currentCell) return;
    const currentBucket = ecoAgentGrid[currentCell];
    const offset = ecoAgentCellOffset[index];
    const movedIndex = currentBucket.pop();
    if (offset < currentBucket.length) {
      currentBucket[offset] = movedIndex;
      ecoAgentCellOffset[movedIndex] = offset;
    }
    const nextBucket = ecoAgentGrid[nextCell];
    ecoAgentCellIndex[index] = nextCell;
    ecoAgentCellOffset[index] = nextBucket.length;
    nextBucket.push(index);
  }

  function findKinetaLeader() {
    let leader = null;
    for (const creature of creatures) {
      if (!leader || creature.fitness > leader.fitness) leader = creature;
    }
    return leader;
  }

  function ecoSpawn(type,x=randK(20,width-20),y=randK(40,height-25),parent=null) {
    if(ecoState.agents.length>=Math.min(settings.ecoCapacity,ecoCap)){toast(api,'The biosphere reached its population ceiling. Increase capacity or wait for natural turnover.');return false;}
    const g=parent?{speed:clampK(parent.genes.speed+randK(-.08,.08),.35,1.6),sense:clampK(parent.genes.sense+randK(-9,9),45,150),metabolism:clampK(parent.genes.metabolism+randK(-.012,.012),.012,.065),color:(parent.genes.color+randK(-18,18)+360)%360}:{speed:randK(.65,1.25),sense:randK(60,125),metabolism:randK(.018,.045),color:type==='hunter'?randK(0,25):randK(95,155)};
    ecoState.agents.push({type,x,y,vx:randK(-12,12),vy:randK(-12,12),energy:parent?42:randK(45,76),age:0,genes:g,phase:randK(0,TAU),cooldown:randK(2,8)});if(type==='hunter')ecoState.hunters++;else ecoState.grazers++;return true;
  }
  function ecoDropFood(x=randK(15,width-15),y=randK(height*.25,height*.82)) {if(ecoState.food.length>=220)return;ecoState.food.push({x,y,r:randK(2.3,4.1),energy:22,phase:randK(0,TAU)});}
  function resetEco() {
    ecoState.agents.length=0;ecoState.food.length=0;ecoState.births=0;ecoState.extinctions=0;ecoState.grazers=0;ecoState.hunters=0;ecoState.foodAccumulator=0;ecoState.tick=0;
    for(let i=0;i<9;i++)ecoSpawn('grazer',randK(30,width-30),randK(height*.3,height*.78));
    for(let i=0;i<2;i++)ecoSpawn('hunter',randK(width*.25,width*.75),randK(height*.25,height*.65));
    for(let i=0;i<75;i++)ecoDropFood();ecoState.populationPeak=ecoState.agents.length;
  }
  function ecoStep(dt) {
    ecoState.tick++;
    const seasonIndex = Math.floor(simulationTime / settings.seasonLength) % 4;
    ecoState.season = ECO_SEASONS[seasonIndex];
    const foodRate = settings.plantRate * ECO_CLIMATE[seasonIndex];
    ecoState.foodAccumulator += dt * (.85 * foodRate);
    while (ecoState.foodAccumulator >= 1 && ecoState.food.length < ECO_GRID_FOOD_CAP) {
      ecoState.foodAccumulator -= 1;
      ecoDropFood();
    }

    const agents = ecoState.agents;
    const food = ecoState.food;
    const babies = ecoPendingBabies;
    babies.length = 0;
    ecoRemovedAgents.fill(0);
    ecoRemovedFood.fill(0);
    const useEcoSpatialGrid = agents.length >= 80 && food.length >= 180 && prepareEcoSpatialGrid(food, agents);

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      a.age += dt;
      a.cooldown = Math.max(0, a.cooldown - dt);
      let target = null;
      let targetIndex = -1;
      let targetD = a.genes.sense * a.genes.sense;
      let threat = null;
      let threatIndex = -1;
      let threatD = targetD;
      const cellX = clampK(Math.floor(a.x / ECO_GRID_CELL_SIZE), 0, ecoGridCols - 1);
      const cellY = clampK(Math.floor(a.y / ECO_GRID_CELL_SIZE), 0, ecoGridRows - 1);
      const minCellX = Math.max(0, cellX - 1);
      const maxCellX = Math.min(ecoGridCols - 1, cellX + 1);
      const minCellY = Math.max(0, cellY - 1);
      const maxCellY = Math.min(ecoGridRows - 1, cellY + 1);

      if (a.type === 'grazer') {
        if (useEcoSpatialGrid) {
        // Find the nearest uneaten food inside the maximum sensing radius.
        for (let gy = minCellY; gy <= maxCellY; gy++) {
          const rowOffset = gy * ecoGridCols;
          for (let gx = minCellX; gx <= maxCellX; gx++) {
            const bucket = ecoFoodGrid[rowOffset + gx];
            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (ecoRemovedFood[j]) continue;
              const f = food[j];
              const dx = f.x - a.x, dy = f.y - a.y;
              const distanceSquared = dx * dx + dy * dy;
              if (distanceSquared < targetD || (distanceSquared === targetD && targetIndex >= 0 && j < targetIndex)) {
                targetD = distanceSquared;
                target = f;
                targetIndex = j;
              }
            }
          }
        }
        // Threat selection uses the same live grid as prey selection.
        for (let gy = minCellY; gy <= maxCellY; gy++) {
          const rowOffset = gy * ecoGridCols;
          for (let gx = minCellX; gx <= maxCellX; gx++) {
            const bucket = ecoAgentGrid[rowOffset + gx];
            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              const h = agents[j];
              if (h.type !== 'hunter') continue;
              const dx = h.x - a.x, dy = h.y - a.y;
              const distanceSquared = dx * dx + dy * dy;
              if (distanceSquared < threatD || (distanceSquared === threatD && threatIndex >= 0 && j < threatIndex)) {
                threatD = distanceSquared;
                threat = h;
                threatIndex = j;
              }
            }
          }
        }
        } else {
          for (let j = 0; j < food.length; j++) {
            if (ecoRemovedFood[j]) continue;
            const f = food[j], dx = f.x - a.x, dy = f.y - a.y;
            const distanceSquared = dx * dx + dy * dy;
            if (distanceSquared < targetD) { targetD = distanceSquared; target = f; targetIndex = j; }
          }
          for (let j = 0; j < agents.length; j++) {
            const h = agents[j];
            if (h.type !== 'hunter') continue;
            const dx = h.x - a.x, dy = h.y - a.y;
            const distanceSquared = dx * dx + dy * dy;
            if (distanceSquared < threatD) { threatD = distanceSquared; threat = h; threatIndex = j; }
          }
        }
      } else if (useEcoSpatialGrid) {
        for (let gy = minCellY; gy <= maxCellY; gy++) {
          const rowOffset = gy * ecoGridCols;
          for (let gx = minCellX; gx <= maxCellX; gx++) {
            const bucket = ecoAgentGrid[rowOffset + gx];
            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (j === i || ecoRemovedAgents[j]) continue;
              const prey = agents[j];
              if (prey.type !== 'grazer') continue;
              const dx = prey.x - a.x, dy = prey.y - a.y;
              const distanceSquared = dx * dx + dy * dy;
              if (distanceSquared < targetD || (distanceSquared === targetD && targetIndex >= 0 && j < targetIndex)) {
                targetD = distanceSquared;
                target = prey;
                targetIndex = j;
              }
            }
          }
        }
      } else {
        for (let j = 0; j < agents.length; j++) {
          if (j === i || ecoRemovedAgents[j]) continue;
          const prey = agents[j];
          if (prey.type !== 'grazer') continue;
          const dx = prey.x - a.x, dy = prey.y - a.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared < targetD) { targetD = distanceSquared; target = prey; targetIndex = j; }
        }
      }

      let dx = target ? target.x - a.x : Math.sin(simulationTime * .7 + a.phase) * 22;
      let dy = target ? target.y - a.y : Math.cos(simulationTime * .63 + a.phase) * 22;
      if (threat) {
        const distance = Math.max(1, Math.sqrt(threatD));
        dx -= ((threat.x - a.x) / distance) * 120;
        dy -= ((threat.y - a.y) / distance) * 120;
      }
      const distance = Math.max(1, Math.hypot(dx, dy));
      const desiredX = dx / distance * a.genes.speed * 36;
      const desiredY = dy / distance * a.genes.speed * 36;
      a.vx += (desiredX - a.vx) * Math.min(1, dt * 2.7);
      a.vy += (desiredY - a.vy) * Math.min(1, dt * 2.7);
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.x = clampK(a.x, 8, width - 8);
      a.y = clampK(a.y, 18, height - 16);
      if (useEcoSpatialGrid) moveEcoAgentBucket(i, a.x, a.y);

      a.energy -= a.genes.metabolism * dt * (a.type === 'hunter' ? 1.45 : 1) * (seasonIndex === 3 ? 1.22 : 1);
      if (target && targetD <= (a.type === 'hunter' ? 14 * 14 : 12 * 12)) {
        if (a.type === 'grazer') {
          if (targetIndex >= 0 && !ecoRemovedFood[targetIndex]) {
            ecoRemovedFood[targetIndex] = 1;
            a.energy = Math.min(125, a.energy + target.energy);
          }
        } else if (targetIndex >= 0 && !ecoRemovedAgents[targetIndex]) {
          ecoRemovedAgents[targetIndex] = 1;
          a.energy = Math.min(140, a.energy + 55);
        }
      }
      if (a.energy > 92 && a.age > 5 && a.cooldown <= 0 && Math.random() < dt * .22 && agents.length + babies.length < Math.min(settings.ecoCapacity, ecoCap)) {
        babies.push({type:a.type,x:a.x+randK(-10,10),y:a.y+randK(-10,10),vx:-a.vx*.3,vy:-a.vy*.3,energy:43,age:0,genes:{speed:clampK(a.genes.speed+randK(-.07,.07),.35,1.6),sense:clampK(a.genes.sense+randK(-8,8),45,150),metabolism:clampK(a.genes.metabolism+randK(-.008,.008),.012,.065),color:(a.genes.color+randK(-16,16)+360)%360},phase:randK(0,TAU),cooldown:5});
        a.energy -= 42;
        a.cooldown = 7;
        ecoState.births++;
      }
      if (a.energy <= 0 || a.age > 90) {
        ecoRemovedAgents[i] = 1;
        ecoState.extinctions++;
      }
    }

    // Compact arrays in place to avoid allocating replacement arrays every tick.
    let foodWrite = 0;
    for (let i = 0; i < food.length; i++) {
      if (ecoRemovedFood[i]) continue;
      if (foodWrite !== i) food[foodWrite] = food[i];
      foodWrite++;
    }
    food.length = foodWrite;

    let agentWrite = 0;
    for (let i = 0; i < agents.length; i++) {
      const agent = agents[i];
      if (ecoRemovedAgents[i]) {
        if (agent.type === 'hunter') ecoState.hunters = Math.max(0, ecoState.hunters - 1);
        else ecoState.grazers = Math.max(0, ecoState.grazers - 1);
        continue;
      }
      if (agentWrite !== i) agents[agentWrite] = agent;
      agentWrite++;
    }
    agents.length = agentWrite;
    for (let i = 0; i < babies.length; i++) {
      const baby = babies[i];
      agents.push(baby);
      if (baby.type === 'hunter') ecoState.hunters++;
      else ecoState.grazers++;
    }
    ecoState.populationPeak = Math.max(ecoState.populationPeak, agents.length);
  }

  function renderEco() {
    ctx.fillStyle='#07131d';ctx.fillRect(0,0,width,height);
    // Faint habitat bands hint at a shallow, bounded biosphere.
    for(let i=0;i<5;i++){ctx.fillStyle=`rgba(45,212,191,${.018+i*.006})`;ctx.fillRect(0,height*(.18+i*.13),width,height*.12);}
    for(const f of ecoState.food){ctx.fillStyle='#86efac';ctx.beginPath();ctx.arc(f.x,f.y,f.r+Math.sin(simulationTime*2+f.phase)*.5,0,TAU);ctx.fill();}
    for(const a of ecoState.agents){const hue=a.genes.color;const hunter=a.type==='hunter';const radius=hunter?6.8:5.3;ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(a.vy,a.vx));ctx.fillStyle=`hsl(${hue},82%,${hunter?62:58}%)`;ctx.beginPath();ctx.ellipse(0,0,radius*1.45,radius,0,0,TAU);ctx.fill();ctx.fillStyle='#07111d';ctx.beginPath();ctx.arc(radius*.55,-2,1.3,0,TAU);ctx.fill();ctx.restore();}
    ctx.fillStyle='rgba(148,163,184,.36)';ctx.font='10px ui-monospace,monospace';ctx.fillText(`${ecoState.season} · ${ecoState.grazers} GRAZERS · ${ecoState.hunters} HUNTERS`,12,height-12);
  }

  function syncPopulation(count, fresh = false) {
    const desired = clampK(Math.round(count), 1, mode === 'sandbox' ? Math.min(12, maxPopulation) : maxPopulation);
    if (desired < creatures.length) {
      creatures.sort((a, b) => b.fitness - a.fitness);
      creatures = creatures.slice(0, desired);
    } else {
      while (creatures.length < desired) {
        const x = fresh ? 100 + creatures.length * 30 : 100 + creatures.length * 26 + randK(-8, 8);
        creatures.push(new KCreature(makeGenome(), x));
      }
    }
    settings.population = desired;
    populationInput.value = String(desired);
    updatePopulationUI();
  }
  function updatePopulationUI() {
    const cap = mode === 'sandbox' ? Math.min(12, maxPopulation) : maxPopulation;
    populationInput.max = String(cap);
    populationInput.value = String(clampK(settings.population, 1, cap));
    $('[data-kout="population"]', root).textContent = `${settings.population} / ${cap}`;
    bodyCountEl.textContent = String(creatures.length).padStart(2, '0');
  }
  function resetEvolution(fresh = true) {
    generation = 1; generationLeft = settings.generation; bestDistance = 0; topFitness = 0; cameraX = 0;
    creatures = [];
    syncPopulation(settings.population, fresh);
    creatures.forEach(creature => creature.reset(creature.startX));
    resetOrbs(); particles = [];
  }
  function evolveGeneration() {
    if (!creatures.length) syncPopulation(1, true);
    const ranked = [...creatures].sort((a, b) => b.fitness - a.fitness);
    const eliteCount = Math.min(ranked.length, Math.max(1, Math.ceil(ranked.length * .22)));
    const elites = ranked.slice(0, eliteCount).map(creature => cloneGenome(creature.genome));
    const next = elites.map(cloneGenome);
    while (next.length < settings.population) {
      if (ranked.length === 1) next.push(mutateGenome(ranked[0].genome, Math.max(.12, settings.mutation / 100)));
      else {
        const p1 = ranked[Math.floor(Math.random() * Math.min(ranked.length, Math.max(2, eliteCount + 2)))].genome;
        const p2 = ranked[Math.floor(Math.random() * Math.min(ranked.length, Math.max(2, eliteCount + 2)))].genome;
        const child = Math.random() < .66 ? crossoverGenome(p1, p2) : cloneGenome(p1);
        next.push(mutateGenome(child, settings.mutation / 100));
      }
    }
    generation++;
    generationLeft = settings.generation;
    creatures = next.slice(0, settings.population).map((genome, index) => new KCreature(genome, 100 + index * 26 + randK(-5, 5)));
    resetOrbs();
    createParticles(130, terrainY(130) - 30, '#fbbf24', 18, 1.2);
    updatePopulationUI();
  }

  function newWalker() {
    const startX = 130;
    const gy = terrainY(startX);
    const points = [
      { x: startX, y: gy - 182, px: startX, py: gy - 182, mass: 1.0, r: 13, head: true },
      { x: startX, y: gy - 127, px: startX, py: gy - 127, mass: 1.2, r: 10 },
      { x: startX, y: gy - 82, px: startX, py: gy - 82, mass: 1.5, r: 9 },
      { x: startX - 22, y: gy - 50, px: startX - 22, py: gy - 50, mass: .8, r: 6 },
      { x: startX - 22, y: gy - 7, px: startX - 22, py: gy - 7, mass: .65, r: 7, foot: 'left' },
      { x: startX + 22, y: gy - 50, px: startX + 22, py: gy - 50, mass: .8, r: 6 },
      { x: startX + 22, y: gy - 7, px: startX + 22, py: gy - 7, mass: .65, r: 7, foot: 'right' }
    ];
    const constraints = [
      { a: 0, b: 1, len: 55, stiffness: .84 }, { a: 1, b: 2, len: 45, stiffness: .88 },
      { a: 2, b: 3, len: 55, stiffness: .8 }, { a: 3, b: 4, len: 45, stiffness: .84 },
      { a: 2, b: 5, len: 55, stiffness: .8 }, { a: 5, b: 6, len: 45, stiffness: .84 },
      { a: 2, b: 4, len: 104, stiffness: .12 }, { a: 2, b: 6, len: 104, stiffness: .12 }
    ];
    return { startX, maxX: startX, points, constraints, steps: 0, swing: { left: null, right: null }, cooldown: { left: 0, right: 0 } };
  }

  function startStep(side) {
    if (!walker || runEnded || walker.swing[side] || walker.cooldown[side] > 0) return;
    const index = side === 'left' ? 4 : 6;
    const foot = walker.points[index], hip = walker.points[2];
    const ground = terrainY(foot.x);
    walker.swing[side] = { elapsed: 0, duration: .28, fromX: foot.x, fromY: foot.y, toX: hip.x + settings.stride, toY: ground - foot.r - 1 };
    walker.cooldown[side] = .26;
  }
  function walkerStep(dt) {
    if (!walker || runEnded) return;
    const points = walker.points;
    const head = points[0], torso = points[1], hip = points[2];
    walker.cooldown.left = Math.max(0, walker.cooldown.left - dt);
    walker.cooldown.right = Math.max(0, walker.cooldown.right - dt);
    if (inputLeft && !walker.swing.left && walker.cooldown.left <= 0) startStep('left');
    if (inputRight && !walker.swing.right && walker.cooldown.right <= 0) startStep('right');
    for (const side of ['left', 'right']) {
      const swing = walker.swing[side];
      if (!swing) continue;
      swing.elapsed += dt;
      const progress = clampK(swing.elapsed / swing.duration, 0, 1);
      const smooth = progress * progress * (3 - 2 * progress);
      const x = swing.fromX + (swing.toX - swing.fromX) * smooth;
      const y = swing.fromY + (swing.toY - swing.fromY) * smooth - Math.sin(progress * Math.PI) * 36;
      const foot = points[side === 'left' ? 4 : 6];
      const vx = (foot.x - foot.px) / dt, vy = (foot.y - foot.py) / dt;
      const ax = clampK((x - foot.x) * 34 - vx * 10, -1500, 1500);
      const ay = clampK((y - foot.y) * 34 - vy * 10, -1500, 1500);
      foot.x += ax * dt * dt; foot.y += ay * dt * dt;
      if (progress >= 1) {
        walker.swing[side] = null;
        foot.x = x; foot.y = terrainY(x) - foot.r;
        foot.px = foot.x - (side === 'left' ? 28 : 31) * dt;
        foot.py = foot.y;
        hip.px -= 38 * dt;
        torso.px -= 18 * dt;
        walker.steps++;
        createParticles(foot.x, foot.y, side === 'left' ? '#38bdf8' : '#a78bfa', 5, .5);
      }
    }
    const gravity = 740 * settings.gravity;
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const isSwingFoot = point.foot && walker.swing[point.foot];
      const vx = (point.x - point.px) * (point.foot ? .94 : .99);
      const vy = (point.y - point.py) * .99;
      point.px = point.x; point.py = point.y;
      let ax = 0, ay = gravity;
      if (i === 0) ax += clampK((hip.x - head.x) * 14 - vx * 2.4, -450, 450);
      if (i === 1) ax += clampK((hip.x - torso.x) * 7 - vx * 1.5, -300, 300);
      if (point.foot && isSwingFoot) { ax = 0; ay = 0; }
      point.x += vx + ax * dt * dt;
      point.y += vy + ay * dt * dt;
      if (point.x < 35) { point.x = 35; point.px = point.x + vx * .25; }
    }
    for (let iteration = 0; iteration < 7; iteration++) {
      for (const constraint of walker.constraints) {
        const a = points[constraint.a], b = points[constraint.b];
        const dx = b.x - a.x, dy = b.y - a.y;
        const distance = Math.max(.001, Math.hypot(dx, dy));
        const diff = (distance - constraint.len) / distance;
        const ia = 1 / a.mass, ib = 1 / b.mass, total = ia + ib;
        const correction = constraint.stiffness * diff;
        const cx = dx * correction, cy = dy * correction;
        a.x += cx * ia / total; a.y += cy * ia / total;
        b.x -= cx * ib / total; b.y -= cy * ib / total;
      }
      for (let i = 1; i < points.length; i++) {
        const point = points[i];
        if (point.foot && walker.swing[point.foot]) continue;
        const ground = terrainY(point.x);
        if (point.y + point.r > ground) {
          point.y = ground - point.r;
          const friction = point.foot ? .78 : .2;
          point.px = point.x - (point.x - point.px) * (1 - friction);
          point.py = point.y + (point.y - point.py) * .08;
        }
      }
    }
    for (const obstacle of obstacles) {
      const bob = obstacle.type === 'pendulum' ? { x: obstacle.x + Math.sin(obstacle.angle) * obstacle.arm, y: obstacle.pivotY + Math.cos(obstacle.angle) * obstacle.arm } : null;
      for (const point of points) {
        if (obstacle.type === 'hurdle') {
          if (point.x + point.r <= obstacle.x || point.x - point.r >= obstacle.x + obstacle.w) continue;
          const top = terrainY(obstacle.x + obstacle.w * .5) - obstacle.h;
          if (point.y + point.r > top) {
            if (point.head) { endRun('HEAD DOWN - hurdle collision'); return; }
            point.y = top - point.r;
            point.px += (point.x - point.px) * .35;
          }
        } else if (bob) {
          const dx = point.x - bob.x, dy = point.y - bob.y, distance = Math.max(.001, Math.hypot(dx, dy));
          if (distance < point.r + obstacle.r) {
            if (point.head) { endRun('HEAD DOWN - swinging hazard'); return; }
            const overlap = point.r + obstacle.r - distance;
            point.x += dx / distance * overlap; point.y += dy / distance * overlap;
            point.px -= dx / distance * 4;
          }
        }
      }
    }
    if (head.y + head.r > terrainY(head.x) - 1) { endRun('HEAD DOWN - the runner touched the track'); return; }
    walker.maxX = Math.max(walker.maxX, hip.x);
    runLeft = Math.max(0, runLeft - dt);
    if (runLeft <= 0) endRun('TIME UP - distance secured');
    const metres = Math.max(0, (walker.maxX - walker.startX) / 14);
    runRecord = Math.max(runRecord, metres);
  }

  function spawnObstacles(upTo) {
    if (mode !== 'stride' || settings.course === 'clear') return;
    let guard = 0;
    while (nextObstacleX < upTo && guard++ < 24) {
      const tier = 1 + Math.floor(Math.max(0, nextObstacleX - 130) / 3600);
      const usePendulum = settings.course === 'pendulums' || (settings.course === 'mixed' && nextObstacleX > 950 && Math.random() < .34);
      if (usePendulum) {
        obstacles.push({ type: 'pendulum', x: nextObstacleX, pivotY: height * .19, arm: height * .28, r: 14, angle: 0, speed: 1.4 + tier * .12, phase: randK(0, TAU) });
      } else {
        obstacles.push({ type: 'hurdle', x: nextObstacleX, w: randK(28, 42), h: clampK(randK(22, 36) + tier * 2, 22, 70) });
      }
      nextObstacleX += randK(310, 480);
    }
  }
  function updateObstacles(dt) {
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obstacle = obstacles[i];
      if (obstacle.type === 'pendulum') obstacle.angle = Math.sin(simulationTime * obstacle.speed + obstacle.phase) * .74;
      const x = obstacle.x;
      if (x < cameraX - 250) obstacles.splice(i, 1);
    }
  }
  async function endRun(reason) {
    if (runEnded) return;
    runEnded = true; focusActive = false; focusHeld = false; inputLeft = false; inputRight = false;
    const metres = walker ? Math.max(0, (walker.maxX - walker.startX) / 14) : 0;
    let record=null,recordError='';
    try{
      record=await api.updateStrideRecord(metres); if(record) bestDistance=record.best;
    }catch(error){recordError=String(error?.message||error);}
    if(disposed)return;
    overTitle.textContent=record?.isNewRecord&&metres>0?'NEW DISTANCE RECORD':'RUN ENDED';
    overCopy.textContent=record?`${reason}. You covered ${metres.toFixed(1)} m. Best: ${record.best.toFixed(1)} m.`:`${reason}. You covered ${metres.toFixed(1)} m. Your best record could not be verified: ${recordError.slice(0,150)}`;
    gameOver.classList.add('is-visible');
    if(walker?.points?.[0])createParticles(walker.points[0].x,walker.points[0].y,'#fb7185',24,1.2);
    statusEl.textContent=record?'RUN COMPLETE / RESTART TO TRY AGAIN':'RUN COMPLETE / RECORD NOT SAVED';
  }
  function resetStride() {
    walker = newWalker(); obstacles = []; nextObstacleX = 520; cameraX = 0; runLeft = settings.runTime; runEnded = false;
    focusEnergy = 100; focusActive = false; focusHeld = false; inputLeft = false; inputRight = false;
    gameOver.classList.remove('is-visible'); particles = [];
    spawnObstacles(1600);
  }

  function loadMode(nextMode) {
    if (!['evolve', 'sandbox', 'stride', 'life', 'particles', 'ecosystem'].includes(nextMode) || mode === nextMode) return;
    mode = nextMode; grabbed = null; pointer.down = false; focusActive = false; focusHeld = false;
    if(['life','particles','ecosystem'].includes(mode)){cameraX=0;particles.length=0;}
    $$('.kineta-only-evo', root).forEach(el => { if (!el.matches('[data-ksection]')) el.hidden = mode !== 'evolve'; });
    $$('.kineta-only-sandbox', root).forEach(el => { if (!el.matches('[data-ksection]')) el.hidden = mode !== 'sandbox'; });
    $$('.kineta-only-stride', root).forEach(el => { if (!el.matches('[data-ksection]')) el.hidden = mode !== 'stride'; });
    $$('.kineta-only-life', root).forEach(el => { if (!el.matches('[data-ksection]')) el.hidden = mode !== 'life'; });
    $$('.kineta-only-particles', root).forEach(el => { if (!el.matches('[data-ksection]')) el.hidden = mode !== 'particles'; });
    $$('.kineta-only-eco', root).forEach(el => { if (!el.matches('[data-ksection]')) el.hidden = mode !== 'ecosystem'; });
    $$('.kineta-only-lab', root).forEach(el => { el.hidden = mode === 'stride' || mode === 'life' || mode === 'particles' || mode === 'ecosystem'; });
    $$('[data-ksection]', root).forEach(el => {
      const key = el.getAttribute('data-ksection');
      if (key === 'population') el.hidden = !(mode === 'evolve' || mode === 'sandbox');
      if (key === 'environment') el.hidden = !(mode === 'evolve' || mode === 'sandbox' || mode === 'stride');
      if (key === 'dna') el.hidden = !(mode === 'evolve' || mode === 'sandbox');
      if (key === 'evolve') el.hidden = mode !== 'evolve';
      if (key === 'stride') el.hidden = mode !== 'stride';
      if (key === 'life') el.hidden = mode !== 'life';
      if (key === 'particles') el.hidden = mode !== 'particles';
      if (key === 'ecosystem') el.hidden = mode !== 'ecosystem';
      if (key === 'tools') el.hidden = !(mode === 'evolve' || mode === 'sandbox');
    });
    $$('[data-kmode]', root).forEach(button => {
      const active = button.getAttribute('data-kmode') === mode;
      button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active));
    });
    const legControls = $('[data-kleg="left"]', root)?.parentElement;
    if (legControls) legControls.style.display = mode === 'stride' ? '' : 'none';
    if (mode === 'evolve') {
      if (!creatures.length) resetEvolution(true);
      gameOver.classList.remove('is-visible');
      statusEl.textContent = 'EVOLUTION / ONE CREATURE'; hintEl.textContent = 'DRAG · VORTEX · SHOCKWAVE · COLLECT';
    } else if (mode === 'sandbox') {
      syncPopulation(Math.min(settings.population, 12));
      gameOver.classList.remove('is-visible');
      statusEl.textContent = 'SANDBOX / PHYSICS LIVE'; hintEl.textContent = 'GRAB · FLING · SPAWN · EXPERIMENT';
    } else if (mode === 'stride') {
      resetStride(); statusEl.textContent = 'STRIDE TRIAL / NO GRABBING'; hintEl.textContent = 'A / ← LEFT LEG · D / → RIGHT LEG · SHIFT FOCUS';
    } else if (mode === 'life') {
      resizeLifeGrid(false); if (!lifeState.ticks && !lifeState.alive) seedLife(settings.lifePattern);
      gameOver.classList.remove('is-visible'); statusEl.textContent = 'CELLULAR LIFE / DRAW YOUR RULES'; hintEl.textContent = 'DRAW · ERASE · STEP · WATCH PATTERNS EMERGE';
    } else if (mode === 'particles') {
      if (!particleState.items.length) resetParticles(); gameOver.classList.remove('is-visible');
      statusEl.textContent = 'PARTICLE LIFE / INTERACTIONS LIVE'; hintEl.textContent = 'STIR · EDIT THE MATRIX · DISCOVER STRUCTURES';
    } else if (mode === 'ecosystem') {
      if (!ecoState.agents.length) resetEco(); gameOver.classList.remove('is-visible');
      statusEl.textContent = 'MICRO BIOSPHERE / ECOSYSTEM LIVE'; hintEl.textContent = 'FEED · SPAWN · INTERFERE · WATCH NATURAL SELECTION';
    }
    updatePopulationUI(); updateHud();
  }

  function updateHud() {
    let primary = '', secondary = '', tertiary = '', quaternary = '';
    if (mode === 'evolve') {
      const leader = findKinetaLeader();
      const metres = leader ? Math.max(0, (leader.maxX - leader.startX) / 12) : 0;
      primary = `G${String(generation).padStart(2, '0')}`;
      secondary = `${Math.max(bestDistance, metres).toFixed(1)}m`;
      tertiary = `${creatures.length} / ${maxPopulation}`;
      quaternary = `${Math.max(0, generationLeft).toFixed(1)}s`;
      statLabels.primary.textContent = 'Generation'; statLabels.secondary.textContent = 'Best distance'; statLabels.tertiary.textContent = 'Population'; statLabels.quaternary.textContent = 'Gen timer';
      genProgress.style.transform = `scaleX(${clampK(generationLeft / Math.max(1, settings.generation), 0, 1)})`;
    } else if (mode === 'sandbox') {
      const leader = findKinetaLeader();
      primary = `${creatures.length}`; secondary = `${(leader ? Math.max(0, (leader.maxX - leader.startX) / 12) : 0).toFixed(1)}m`;
      tertiary = `${orbs.length} / 60`; quaternary = paused ? 'PAUSED' : 'LIVE';
      statLabels.primary.textContent = 'Creatures'; statLabels.secondary.textContent = 'Lead distance'; statLabels.tertiary.textContent = 'Energy orbs'; statLabels.quaternary.textContent = 'Physics';
      genProgress.style.transform = 'scaleX(1)';
    } else if (mode === 'stride') {
      const metres = walker ? Math.max(0, (walker.maxX - walker.startX) / 14) : 0;
      let best = Number(api.bestStrideRecord || 0);
      primary = `${metres.toFixed(1)}m`; secondary = `${best.toFixed(1)}m`; tertiary = `${Math.max(0, runLeft).toFixed(1)}s`; quaternary = `${focusEnergy.toFixed(0)}%`;
      statLabels.primary.textContent = 'Distance'; statLabels.secondary.textContent = 'Record'; statLabels.tertiary.textContent = 'Time left'; statLabels.quaternary.textContent = 'Focus energy';
      genProgress.style.transform = `scaleX(${clampK(focusEnergy / 100, 0, 1)})`;
    } else if (mode === 'life') {
      primary = lifeState.alive.toLocaleString(); secondary = String(lifeState.ticks); tertiary = `${lifeState.cols}×${lifeState.rows}`; quaternary = lifeRules[settings.lifeRule]?.label || settings.lifeRule;
      statLabels.primary.textContent='Living cells';statLabels.secondary.textContent='Ticks';statLabels.tertiary.textContent='Grid';statLabels.quaternary.textContent='Rule';genProgress.style.transform=`scaleX(${clampK(lifeState.alive/Math.max(1,lifeState.a.length),0,1)})`;
    } else if (mode === 'particles') {
      primary = String(particleState.items.length); secondary = `${particleState.species} species`; tertiary = String(particleState.steps); quaternary = `${settings.particleRadius}px`;
      statLabels.primary.textContent='Particles';statLabels.secondary.textContent='Species';statLabels.tertiary.textContent='Steps';statLabels.quaternary.textContent='Force radius';genProgress.style.transform='scaleX(1)';
    } else {
      primary = String(ecoState.agents.length);secondary = `${ecoState.grazers} / ${ecoState.hunters}`;tertiary = String(ecoState.food.length);quaternary = ecoState.season;
      statLabels.primary.textContent='Population';statLabels.secondary.textContent='Grazers / hunters';statLabels.tertiary.textContent='Food';statLabels.quaternary.textContent='Season';genProgress.style.transform=`scaleX(${clampK(ecoState.agents.length/Math.max(1,settings.ecoCapacity),0,1)})`;
      const lineage=$k('[data-keco-lineage]');if(lineage)lineage.textContent=`Births ${ecoState.births} · Extinctions ${ecoState.extinctions}`;
    }
    if (statEls.primary.textContent !== primary) statEls.primary.textContent = primary;
    if (statEls.secondary.textContent !== secondary) statEls.secondary.textContent = secondary;
    if (statEls.tertiary.textContent !== tertiary) statEls.tertiary.textContent = tertiary;
    if (statEls.quaternary.textContent !== quaternary) statEls.quaternary.textContent = quaternary;
    if (bodyCountEl.textContent !== String(creatures.length).padStart(2, '0')) bodyCountEl.textContent = String(creatures.length).padStart(2, '0');
  }

  function updateControls() {
    $$('[data-ksetting]', root).forEach(input => {
      const key = input.getAttribute('data-ksetting');
      if (input.type === 'range') {
        const output = $(`[data-kout="${key}"]`, root);
        if (!output) return;
        const value = Number(input.value);
        const format = {
          population: () => `${value} / ${mode === 'sandbox' ? Math.min(12, maxPopulation) : maxPopulation}`,
          generation: () => `${value} s`, mutation: () => `${value}%`, speed: () => `${value}×`, runTime: () => `${value} s`, stride: () => `${value} px`, gravity: () => `${value.toFixed(2)} g`, lifeSpeed: () => `${value} ticks/s`, lifeBrush: () => `${value} cells`, lifeDensity: () => `${value}%`, lifeMutation: () => `${value}%`, particleCount: () => String(value), particleSpecies: () => `${value} colours`, particleRadius: () => `${value} px`, ecoCapacity: () => String(value), plantRate: () => `${value.toFixed(1)}×`, seasonLength: () => `${value} s`
        }[key];
        output.textContent = format ? format() : String(value);
      } else if (input.tagName === 'SELECT') {
        const output = $(`[data-kout="${key}"]`, root);
        if (output) output.textContent = input.options[input.selectedIndex]?.textContent || input.value;
      }
    });
  }
  function refreshSetting(key, rawValue) {
    const numeric = ['population','generation','mutation','speed','runTime','stride','gravity','lifeSpeed','lifeBrush','lifeDensity','lifeMutation','particleCount','particleSpecies','particleRadius','ecoCapacity','plantRate','seasonLength'].includes(key);
    const value = numeric ? Number(rawValue) : String(rawValue);
    if (numeric && !Number.isFinite(value)) return;
    settings[key] = value;
    if (key === 'population') syncPopulation(value);
    if (key === 'generation') generationLeft = Math.min(generationLeft, value);
    if (key === 'runTime' && mode === 'stride') { runLeft = clampK(runLeft, 0, value); }
    if (key === 'course' && mode === 'stride') { obstacles = []; nextObstacleX = (walker?.maxX || 130) + 280; spawnObstacles((walker?.maxX || 130) + width * 1.8); }
    if (key === 'stride') { /* used by the next step target */ }
    if (key === 'lifeRule') { countLifeCells(); }
    if (key === 'lifePattern') { const out=$k('[data-kout="lifePattern"]');if(out)out.textContent=({gliders:'Glider soup',random:'Random soup',pulsar:'Pulsars',rpentomino:'R-pentomino',gosper:'Gosper-style stream'})[value]||value; }
    if (key === 'particleCount') { const desired=clampK(Math.round(value),40,particleCap);while(particleState.items.length<desired)particleState.items.push({x:randK(0,width),y:randK(0,height),vx:randK(-15,15),vy:randK(-15,15),type:Math.floor(randK(0,particleState.species))});if(particleState.items.length>desired)particleState.items.length=desired;settings.particleCount=desired; }
    if (key === 'particleSpecies') { particleState.species=clampK(Math.round(value),2,5);particleState.items.forEach(p=>p.type%=particleState.species);particleState.matrix=makeParticleRules(settings.particlePreset,particleState.species);renderParticleMatrix(); }
    if (key === 'particlePreset') { particleState.matrix=makeParticleRules(value,particleState.species);renderParticleMatrix(); }
    if (key === 'ecoCapacity') { settings.ecoCapacity=clampK(Math.round(value),12,ecoCap);if(ecoState.agents.length>settings.ecoCapacity)ecoState.agents.length=settings.ecoCapacity;ecoState.grazers=0;ecoState.hunters=0;for(const agent of ecoState.agents){if(agent.type==='hunter')ecoState.hunters++;else ecoState.grazers++;} }
    updateControls(); updateHud();
  }

  function spawnCreatureAt(worldX, worldY) {
    if (creatures.length >= (mode === 'sandbox' ? 12 : maxPopulation)) { toast(api, 'The creature limit for this mode has been reached.'); return; }
    const creature = new KCreature(makeGenome(), Math.max(50, worldX));
    creature.points.forEach((point, index) => { point.x += index === 0 ? 0 : (worldX - creature.startX) * .2; point.y = Math.min(worldY + randK(-18, 18), terrainY(point.x) - point.r - 5); point.px = point.x; point.py = point.y; });
    creatures.push(creature); settings.population = creatures.length; updatePopulationUI();
  }
  function worldPointFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const x = clampK(event.clientX - rect.left, 0, rect.width);
    const y = clampK(event.clientY - rect.top, 0, rect.height);
    return { x, y, worldX: x + cameraX, worldY: y };
  }
  function shockwave(worldX, worldY) {
    let affected = 0;
    creatures.forEach(creature => creature.points.forEach(point => {
      const dx = point.x - worldX, dy = point.y - worldY;
      const distance = Math.max(18, Math.hypot(dx, dy));
      if (distance < 245) {
        const power = (1 - distance / 245) * 12;
        point.px -= dx / distance * power; point.py -= dy / distance * power;
        affected++;
      }
    }));
    createParticles(worldX, worldY, '#fbbf24', 24, 1.15);
    if (affected) toast(api, `Shockwave moved ${affected} creature joints.`);
  }

  listen(canvas, 'pointerdown', event => {
    if (mode === 'stride' || paused || runEnded) return; // The runner is never draggable.
    if (event.button !== 0 && event.button !== 2) return;
    const point = worldPointFromEvent(event);
    if (mode === 'life') { pointer.down=true;pointer.x=point.x;pointer.y=point.y;pointer.worldX=point.worldX;pointer.worldY=point.worldY;lifeState.paint=event.button===2?0:1;paintLife(point.x,point.y,lifeState.paint);try{canvas.setPointerCapture(event.pointerId);}catch(_){}return; }
    if (mode === 'particles') { pointer.down=true;pointer.x=point.x;pointer.y=point.y;pointer.worldX=point.worldX;pointer.worldY=point.worldY;pointer.fieldMode=event.altKey?'repel':event.shiftKey?'attract':'stir';try{canvas.setPointerCapture(event.pointerId);}catch(_){}return; }
    if (mode === 'ecosystem') { pointer.down=true;pointer.x=point.x;pointer.y=point.y;pointer.worldX=point.worldX;pointer.worldY=point.worldY;if(settings.ecoTool==='food')ecoDropFood(point.x,point.y);else if(settings.ecoTool==='grazer')ecoSpawn('grazer',point.x,point.y);else if(settings.ecoTool==='hunter')ecoSpawn('hunter',point.x,point.y);else{ecoState.agents.forEach(a=>{const d=Math.hypot(a.x-point.x,a.y-point.y);if(d<150){const f=(1-d/150)*18;a.vx+=(a.x-point.x)/Math.max(1,d)*f;a.vy+=(a.y-point.y)/Math.max(1,d)*f;}});createParticles(point.x,point.y,'#fbbf24',28,1.3);}try{canvas.setPointerCapture(event.pointerId);}catch(_){}return; }
    pointer.down = true; pointer.x = point.x; pointer.y = point.y; pointer.worldX = point.worldX; pointer.worldY = point.worldY;
    pointer.lastX = point.worldX; pointer.lastY = point.worldY; pointer.vx = 0; pointer.vy = 0;
    unlockKAudio();
    try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
    if (event.button === 2 || settings.tool === 'orb') { addOrb(point.worldX, point.worldY); createParticles(point.worldX, point.worldY, '#34d399', 8, .8); return; }
    if (settings.tool === 'shock') { shockwave(point.worldX, point.worldY); return; }
    if (settings.tool === 'spawn') { spawnCreatureAt(point.worldX, point.worldY); return; }
    if (settings.tool === 'vortex') return;
    let closest = 42; grabbed = null;
    for (const creature of creatures) for (const joint of creature.points) {
      const distance = Math.hypot(joint.x - point.worldX, joint.y - point.worldY);
      if (distance < closest) { closest = distance; grabbed = { creature, point: joint }; }
    }
    if (grabbed) canvas.style.cursor = 'grabbing';
  });
  listen(canvas, 'pointermove', event => {
    const point = worldPointFromEvent(event);
    pointer.x = point.x; pointer.y = point.y; pointer.worldX = point.worldX; pointer.worldY = point.worldY;
    pointer.vx = point.worldX - pointer.lastX; pointer.vy = point.worldY - pointer.lastY;
    pointer.lastX = point.worldX; pointer.lastY = point.worldY;
    if(mode==='life'&&pointer.down){paintLife(point.x,point.y,lifeState.paint);return;}
    if(mode==='particles'&&pointer.down){pointer.fieldMode=event.altKey?'repel':event.shiftKey?'attract':'stir';}
    if (grabbed && mode !== 'stride') {
      grabbed.point.x = point.worldX; grabbed.point.y = point.worldY;
    }
  });
  const releasePointer = event => {
    if (grabbed) {
      grabbed.point.px = grabbed.point.x - clampK(pointer.vx * 1.3, -30, 30);
      grabbed.point.py = grabbed.point.y - clampK(pointer.vy * 1.3, -30, 30);
    }
    pointer.down = false; grabbed = null; canvas.style.cursor = 'crosshair';
    if (event && event.pointerId !== undefined) { try { canvas.releasePointerCapture(event.pointerId); } catch (_) {} }
  };
  listen(canvas, 'pointerup', releasePointer);
  listen(canvas, 'pointercancel', releasePointer);
  listen(canvas, 'contextmenu', event => event.preventDefault());

  function unlockKAudio() {
    // Intentionally silent by default; audio is optional and does not create a context until enabled.
  }
  function setLeg(side, down) {
    if (mode !== 'stride' || runEnded) return;
    if (side === 'left') inputLeft = down; else inputRight = down;
    if (down && walker) startStep(side);
    const button = $(`[data-kleg="${side}"]`, root);
    if (button) button.classList.toggle('is-active', down);
  }
  listen(window, 'keydown', event => {
    if (!root.isConnected) return;
    const target = event.target;
    if (target && (target.matches('input,select,textarea,button,[contenteditable="true"]') || target.closest('[contenteditable="true"]'))) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || event.code === 'Space') { event.preventDefault(); paused = !paused; updatePauseButton(); return; }
    if (mode === 'stride') {
      if (key === 'a' || key === 'arrowleft') { event.preventDefault(); setLeg('left', true); }
      if (key === 'd' || key === 'arrowright') { event.preventDefault(); setLeg('right', true); }
      if (key === 'shift') focusHeld = true;
    }
    if (key === 'r') { if (mode === 'stride') resetStride(); else if(mode==='life')seedLife(settings.lifePattern);else if(mode==='particles')resetParticles();else if(mode==='ecosystem')resetEco();else resetEvolution(true); }
    if(key==='.'&&mode==='life')stepLife();
    if(key==='c'&&mode==='life'){lifeState.a.fill(0);lifeState.age.fill(0);lifeState.ticks=0;countLifeCells();}
    if (key === 'e' && mode === 'evolve') evolveGeneration();
  });
  listen(window, 'keyup', event => {
    const key = event.key.toLowerCase();
    if (key === 'a' || key === 'arrowleft') setLeg('left', false);
    if (key === 'd' || key === 'arrowright') setLeg('right', false);
    if (key === 'shift') focusHeld = false;
  });
  $$('[data-kleg]', root).forEach(button => {
    const side = button.getAttribute('data-kleg');
    listen(button, 'pointerdown', event => { event.preventDefault(); unlockKAudio(); setLeg(side, true); try { button.setPointerCapture(event.pointerId); } catch (_) {} });
    ['pointerup','pointercancel','lostpointercapture','pointerleave'].forEach(type => listen(button, type, () => setLeg(side, false)));
  });
  const focusButton = $k('[data-kfocus]');
  listen(focusButton, 'pointerdown', event => { event.preventDefault(); focusHeld = true; focusButton.classList.add('is-active'); });
  ['pointerup','pointercancel','pointerleave','lostpointercapture'].forEach(type => listen(focusButton, type, () => { focusHeld = false; focusButton.classList.remove('is-active'); }));

  function updatePauseButton() {
    const button = $k('[data-kact="pause"]');
    button.textContent = paused ? '▶ Resume' : 'Ⅱ Pause'; button.classList.toggle('is-active', !paused);
  }
  listen(root, 'click', event => {
    const matrixButton=event.target.closest('[data-kmatrix]');
    if(matrixButton){const [i,j]=matrixButton.dataset.kmatrix.split(',').map(Number);const value=particleState.matrix[i][j];particleState.matrix[i][j]=value>0.3?-0.7:value<-.3?0.15:0.85;matrixButton.dataset.sign=particleState.matrix[i][j]>=0?'positive':'negative';matrixButton.textContent=`${i+1}→${j+1} ${particleState.matrix[i][j]>=0?'+':''}${particleState.matrix[i][j].toFixed(1)}`;return;}
    const modeButton = event.target.closest('[data-kmode]');
    if (modeButton) { loadMode(modeButton.getAttribute('data-kmode')); return; }
    const delta = event.target.closest('[data-kdelta]');
    if (delta) { refreshSetting('population', clampK(settings.population + Number(delta.getAttribute('data-kdelta')), 1, mode === 'sandbox' ? 12 : maxPopulation)); populationInput.value = String(settings.population); updateControls(); return; }
    const setting = event.target.closest('[data-ksetting]');
    if (setting && event.type === 'click') return;
    const button = event.target.closest('[data-kact]');
    if (!button) return;
    const actionName = button.getAttribute('data-kact');
    if (actionName === 'pause') { paused = !paused; updatePauseButton(); }
    else if (actionName === 'evolve' && mode === 'evolve') evolveGeneration();
    else if (actionName === 'reset') { if(mode==='stride')resetStride();else if(mode==='sandbox'){creatures=[];syncPopulation(1,true);resetOrbs();cameraX=0;}else if(mode==='life')seedLife(settings.lifePattern);else if(mode==='particles')resetParticles();else if(mode==='ecosystem')resetEco();else resetEvolution(true); }
    else if (actionName === 'restart') resetStride();
    else if (actionName === 'add') spawnCreatureAt(cameraX + width * .52, height * .35);
    else if (actionName === 'remove') { if (creatures.length > 1) syncPopulation(creatures.length - 1); }
    else if (actionName === 'orb') addOrb(cameraX + width * .55, height * .35);
    else if (actionName === 'lifeStep') stepLife();
    else if (actionName === 'lifeSeed') seedLife(settings.lifePattern);
    else if (actionName === 'lifeClear') {lifeState.a.fill(0);lifeState.age.fill(0);lifeState.ticks=0;countLifeCells();}
    else if (actionName === 'lifeExport' && mode === 'life') {
      if (typeof api.saveArtifact !== 'function' || typeof canvas.toBlob !== 'function') { toast(api, 'PNG export is unavailable in this browser.'); return; }
      try {
        canvas.toBlob(blob => {
          if (disposed) return;
          if (!blob) { toast(api, 'The cellular canvas could not be exported.'); return; }
          const date = new Date().toISOString().replace(/[:.]/g, '-');
          api.saveArtifact(blob, `kineta-cellular-life-${date}.png`);
          toast(api, 'Cellular Life PNG exported locally.');
        }, 'image/png');
      } catch (error) { toast(api, error?.message || 'The image could not be exported.'); }
    }
    else if (actionName === 'particleReroll') {particleState.matrix=makeParticleRules(settings.particlePreset,particleState.species);renderParticleMatrix();}
    else if (actionName === 'ecoPlant') {for(let i=0;i<14;i++)ecoDropFood(randK(20,width-20),randK(height*.2,height*.82));updateHud();render();}
    else if (actionName === 'ecoHerb') {ecoSpawn('grazer',width*.52,height*.5);updateHud();render();}
    else if (actionName === 'ecoPred') {ecoSpawn('hunter',width*.52,height*.5);updateHud();render();}
    else if (actionName === 'kineta-save') saveChampion();
    else if (actionName === 'kineta-load') loadChampion();
    else if (actionName === 'kineta-export') exportChampion();
  });
  listen(root, 'input', event => {
    const input = event.target.closest('[data-ksetting]');
    if (!input) return;
    refreshSetting(input.getAttribute('data-ksetting'), input.value);
  });
  listen(root, 'change', event => {
    const input = event.target.closest('[data-ksetting]');
    if (!input) return;
    refreshSetting(input.getAttribute('data-ksetting'), input.value);
  });

  function getChampion() {
    if (!creatures.length) return makeGenome();
    const champion = findKinetaLeader();
    return champion ? cloneGenome(champion.genome) : null;
  }
  async function saveChampion() {
    if(championSaveInFlight)return false;
    championSaveInFlight=true;
    try{
      if(api.isReadOnly?.())throw new Error('This KINETA workspace is read-only until its saved data is recovered.');
      const genome=getChampion();
      if(!genome||!validGenome(genome))throw new Error('The current champion did not pass DNA validation.');
      const addition={name:`Generation ${generation} · ${genome.nodes.length} joints`,savedAt:new Date().toISOString(),genome:cloneGenome(genome)};
      const next=[addition,...savedChampions].slice(0,8);
      if(JSON.stringify(next).length>256*1024)throw new Error('The champion list exceeds its 256 KB safety limit.');
      const ok=await api.saveChampions(next);
      if(!ok)throw new Error('The saved workspace changed or could not be verified. The newer record was preserved.');
      savedChampions=next;
      if(!disposed)toast(api,'Champion saved locally.');return true;
    }catch(error){if(!disposed)toast(api,`Champion was not saved: ${String(error?.message||error).slice(0,160)}`);return false;}
    finally{championSaveInFlight=false;}
  }
  function loadChampion() {
    savedChampions = safeReadChampions();
    if (!savedChampions.length) { toast(api, 'No saved champion yet. Save one first.'); return; }
    const genome = savedChampions[0].genome;
    if (!validGenome(genome)) { toast(api, 'Saved DNA did not pass validation.'); return; }
    creatures[0] = new KCreature(genome, 100);
    if (creatures.length > 1) creatures.splice(1);
    settings.population = 1; syncPopulation(1, true); generationLeft = settings.generation;
    toast(api, `Loaded ${savedChampions[0].name || 'saved champion'}.`);
  }
  function exportChampion() {
    try {
      const payload = { format: 'kineta-hyperion-dna', version: 1, exportedAt: new Date().toISOString(), genome: getChampion() };
      downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), 'kineta-hyperion-dna.json');
      toast(api, 'Champion DNA exported.');
    } catch (_) { toast(api, 'Could not export champion DNA in this browser.'); }
  }

  function drawGround() {
    ctx.beginPath(); ctx.moveTo(0, height);
    for (let x = 0; x <= width + 8; x += 8) ctx.lineTo(x, terrainY(x + cameraX));
    ctx.lineTo(width, height); ctx.closePath();
    ctx.fillStyle = 'rgba(10,20,36,.97)'; ctx.fill();
    ctx.beginPath();
    for (let x = 0; x <= width + 8; x += 8) {
      const y = terrainY(x + cameraX);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = mode === 'stride' ? '#fb7185' : '#38bdf8'; ctx.lineWidth = 2.3; ctx.stroke();
  }
  function drawOrbs() {
    for (const orb of orbs) {
      const x = orb.x - cameraX;
      if (x < -25 || x > width + 25) continue;
      const pulse = Math.sin(simulationTime * 4.2 + orb.phase) * 1.6;
      ctx.beginPath(); ctx.arc(x, orb.y, orb.r + pulse + 5, 0, TAU); ctx.fillStyle = 'rgba(52,211,153,.13)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, orb.y, orb.r + pulse, 0, TAU); ctx.fillStyle = '#34d399'; ctx.fill();
      ctx.strokeStyle = '#d1fae5'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  function drawObstacles() {
    for (const obstacle of obstacles) {
      if (obstacle.type === 'hurdle') {
        const x = obstacle.x - cameraX, y = terrainY(obstacle.x + obstacle.w * .5) - obstacle.h;
        if (x < -50 || x > width + 50) continue;
        ctx.fillStyle = 'rgba(251,113,133,.2)'; ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, obstacle.w, obstacle.h, 5) : ctx.rect(x, y, obstacle.w, obstacle.h); ctx.fill(); ctx.stroke();
      } else {
        const bx = obstacle.x + Math.sin(obstacle.angle) * obstacle.arm, by = obstacle.pivotY + Math.cos(obstacle.angle) * obstacle.arm;
        const sx = obstacle.x - cameraX;
        if (sx < -200 || sx > width + 200) continue;
        ctx.strokeStyle = 'rgba(178,199,221,.5)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx, obstacle.pivotY); ctx.lineTo(bx - cameraX, by); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx - cameraX, by, obstacle.r, 0, TAU); ctx.fillStyle = '#fb7185'; ctx.fill(); ctx.strokeStyle = '#ffe4e6'; ctx.stroke();
      }
    }
  }
  function drawWalker() {
    if (!walker) return;
    const p = walker.points, x = point => point.x - cameraX;
    const lines = [[2,3,'#38bdf8'],[3,4,'#38bdf8'],[2,5,'#a78bfa'],[5,6,'#a78bfa'],[1,2,'#e2e8f0'],[0,1,'#e2e8f0']];
    ctx.lineCap = 'round';
    for (const [a,b,color] of lines) {
      ctx.beginPath(); ctx.moveTo(x(p[a]),p[a].y); ctx.lineTo(x(p[b]),p[b].y);
      ctx.strokeStyle = color; ctx.lineWidth = a === 0 ? 7 : a === 1 ? 6 : 5; ctx.stroke();
    }
    for (const index of [3,4,5,6,2,1]) {
      const point = p[index]; ctx.beginPath(); ctx.arc(x(point),point.y,point.r,0,TAU);
      ctx.fillStyle = index === 4 ? '#38bdf8' : index === 6 ? '#a78bfa' : '#e5eef6'; ctx.fill();
    }
    const head = p[0];
    ctx.beginPath(); ctx.arc(x(head),head.y,head.r+5,0,TAU); ctx.fillStyle = 'rgba(251,113,133,.16)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x(head),head.y,head.r,0,TAU); ctx.fillStyle = '#fb7185'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#ffe4e6'; ctx.stroke();
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(x(head)+4,head.y-2,2.1,0,TAU); ctx.arc(x(head)+10,head.y-2,2.1,0,TAU); ctx.fill();
  }
  function drawParticles() {
    for (const particle of particles) {
      const x = particle.x - cameraX;
      if (x < -20 || x > width + 20) continue;
      ctx.globalAlpha = clampK(particle.life / particle.max, 0, 1); ctx.fillStyle = particle.color;
      ctx.fillRect(x - 2, particle.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
  }
  function render() {
    if (!width || !height) return;
    ctx.drawImage(offscreen, 0, 0, width, height);
    ctx.strokeStyle = 'rgba(148,163,184,.055)'; ctx.lineWidth = 1;
    const gridStart = Math.floor(cameraX / 80) * 80;
    for (let x = gridStart; x < cameraX + width + 80; x += 80) {
      const sx = x - cameraX; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, height); ctx.stroke();
      if (x > 0 && x % 320 === 0) { ctx.fillStyle = 'rgba(148,163,184,.3)'; ctx.font = '10px ui-monospace,monospace'; ctx.fillText(`${Math.round((x - (mode === 'stride' ? 130 : 100)) / (mode === 'stride' ? 14 : 12))}m`, sx + 4, height - 12); }
    }
    if(mode==='evolve'||mode==='sandbox'||mode==='stride') drawGround();
    if (mode === 'stride') {
      drawObstacles(); drawWalker();
      if (focusActive && walker) { ctx.strokeStyle = 'rgba(56,189,248,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(walker.points[2].x - cameraX, walker.points[2].y, 38, 0, TAU); ctx.stroke(); }
    } else if(mode==='life') { renderLife(); }
    else if(mode==='particles') { renderParticles(); }
    else if(mode==='ecosystem') { renderEco(); }
    else {
      drawOrbs();
      let leader = null;
      for (const creature of creatures) if (!leader || creature.fitness > leader.fitness) leader = creature;
      creatures.forEach(creature => creature.draw(cameraX, creature === leader));
      if (pointer.down && (settings.tool === 'vortex' || settings.tool === 'shock')) {
        ctx.beginPath(); ctx.arc(pointer.x, pointer.y, settings.tool === 'vortex' ? 68 : 58, 0, TAU);
        ctx.strokeStyle = settings.tool === 'vortex' ? 'rgba(168,85,247,.8)' : 'rgba(251,191,36,.8)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    drawParticles();
    if (paused) { ctx.fillStyle = 'rgba(4,10,19,.24)'; ctx.fillRect(0, 0, width, height); ctx.fillStyle = '#e8f7ff'; ctx.font = '800 18px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.fillText('SIMULATION PAUSED', width / 2, 42); ctx.textAlign = 'left'; }
  }

  function collectOrbs() {
    if (mode === 'stride') return;
    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      let collected = false;
      for (const creature of creatures) {
        for (const point of creature.points) {
          const dx = point.x - orb.x, dy = point.y - orb.y;
          const reach = point.r + orb.r + 4;
          if (dx * dx + dy * dy < reach * reach) {
            creature.orbs++; createParticles(orb.x, orb.y, '#34d399', 8, .75); collected = true; break;
          }
        }
        if (collected) break;
      }
      if (collected) { orbs.splice(i, 1); const x = Math.max(220, cameraX + width + 260) + randK(0, 450); addOrb(x, terrainY(x) - randK(44, 122)); }
    }
  }

  function simulationStep(dt) {
    simulationTime += dt;
    if (mode === 'evolve') {
      for (const creature of creatures) creature.step(dt, simulationTime);
      collectOrbs();
      generationLeft -= dt;
      if (generationLeft <= 0) evolveGeneration();
      const leader = findKinetaLeader();
      if (leader) {
        const metres = Math.max(0, (leader.maxX - leader.startX) / 12);
        bestDistance = Math.max(bestDistance, metres); topFitness = Math.max(topFitness, leader.fitness);
      }
      const target = leader ? Math.max(0, leader.center().x - width * .34) : 0;
      cameraX += (target - cameraX) * .06;
    } else if (mode === 'sandbox') {
      for (const creature of creatures) creature.step(dt, simulationTime);
      collectOrbs();
      const target = creatures.length ? Math.max(0, (creatures.reduce((sum, creature) => sum + creature.center().x, 0) / creatures.length) - width * .38) : 0;
      cameraX += (target - cameraX) * .045;
    } else if(mode==='stride') {
      if (focusHeld && focusEnergy > 1) { focusActive = true; focusEnergy = Math.max(0, focusEnergy - dt * 34); }
      else { focusActive = false; focusEnergy = Math.min(100, focusEnergy + dt * 20); }
      walkerStep(dt); updateObstacles(dt);
      if (walker) { const target = Math.max(0, walker.points[2].x - width * .34);cameraX += (target - cameraX) * .09;spawnObstacles(walker.maxX + width * 1.8); }
    } else if(mode==='life') { lifeState.accumulator+=dt;const interval=1/Math.max(1,settings.lifeSpeed);while(lifeState.accumulator>=interval){lifeState.accumulator-=interval;stepLife();} }
    else if(mode==='particles') { particleStep(dt); }
    else if(mode==='ecosystem') { ecoStep(dt); }
    updateParticles(dt);
  }

  function frame(now) {
    if (disposed || document.hidden || !kinetaInView || lifecyclePaused) { rafId = 0; accumulator = 0; lastFrame = 0; return; }
    const elapsedMs = lastFrame ? Math.max(0, now - lastFrame) : 16.7;
    const raw = clampK(elapsedMs / 1000, 0, .05);
    lastFrame = now;
    frameTimeEma = frameTimeEma * .92 + elapsedMs * .08;
    if (++qualityWindowFrames >= 120) {
      qualityWindowFrames = 0;
      if (frameTimeEma > 29) { slowQualityWindows++; fastQualityWindows = 0; }
      else if (frameTimeEma < 19.5) { fastQualityWindows++; slowQualityWindows = 0; }
      else { slowQualityWindows = 0; fastQualityWindows = 0; }
      if (slowQualityWindows >= 1 && adaptiveQualityScale > .72) { adaptiveQualityScale = Math.max(.72, adaptiveQualityScale - .10); slowQualityWindows = 0; fitCanvas(); lastRenderAt = 0; }
      else if (fastQualityWindows >= 4 && adaptiveQualityScale < 1) { adaptiveQualityScale = Math.min(1, adaptiveQualityScale + .05); fastQualityWindows = 0; fitCanvas(); lastRenderAt = 0; }
    }
    if (!width || !height) fitCanvas();
    if (!paused && !document.hidden) {
      let timeScale = mode === 'stride' && focusHeld && focusEnergy > 0 ? .42 : 1;
      if (mode === 'evolve' || mode === 'sandbox' || mode === 'particles' || mode === 'ecosystem') timeScale *= settings.speed;
      accumulator = Math.min(.16, accumulator + raw * timeScale);
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < 8) {
        accumulator -= FIXED_DT; simulationStep(FIXED_DT); steps++;
      }
      if (steps === 8) accumulator = Math.min(accumulator, FIXED_DT);
    } else {
      accumulator = 0;
      if (mode === 'stride' && focusHeld) { focusHeld = false; focusActive = false; }
    }
    if ((++hudFrameCounter % 4) === 0) updateHud();
    // Keep simulation fixed at 60 Hz, but avoid painting on every callback of
    // high-refresh displays. Reduce render pressure on weaker devices while
    // preserving the simulation timestep and input handling.
    const targetFps = Math.max(30, Math.min(60, Number(window.CurioidMotion?.frameRate) || 60));
    const renderInterval = 1000 / targetFps;
    if (!lastRenderAt || now - lastRenderAt >= renderInterval) {
      render();
      lastRenderAt = now;
    }
    rafId = requestAnimationFrame(frame);
  }

  function onResize() { fitCanvas(); render(); }
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
  resizeObserver?.observe(canvas);
  if (!resizeObserver) listen(window, 'resize', onResize);
  let kinetaInView=true;
  let lifecyclePaused=false;
  const kinetaVisibilityObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{const entry=entries[0];kinetaInView=Boolean(entry?.isIntersecting&&entry.intersectionRatio>0);lastFrame=0;lastRenderAt=0;accumulator=0;if(!kinetaInView){if(rafId)cancelAnimationFrame(rafId);rafId=0;}else if(!disposed&&!document.hidden&&!rafId&&!lifecyclePaused){rafId=requestAnimationFrame(frame);}} ,{threshold:0.01}):null;
  kinetaVisibilityObserver?.observe(root);
  listen(document, 'visibilitychange', () => { lastFrame = 0; lastRenderAt = 0; frameTimeEma = 16.7; accumulator = 0; if(document.hidden||!kinetaInView||lifecyclePaused){if(rafId)cancelAnimationFrame(rafId);rafId=0;}else if(!disposed&&!rafId&&!lifecyclePaused){rafId=requestAnimationFrame(frame);} });

  // Initialise one creature only. Population growth is always user-controlled.
  creatures = [new KCreature(makeGenome(), 100)];
  resetOrbs();
  settings.population = 1;
  if (populationInput) populationInput.value = '1';
  updateControls(); updatePopulationUI(); fitCanvas();
  resizeLifeGrid(false); seedLife('gliders'); resetParticles(); resetEco();
  loadMode('evolve');
  lastFrame = 0;
  rafId = requestAnimationFrame(frame);

  function cleanup() {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(rafId); resizeObserver?.disconnect(); kinetaVisibilityObserver?.disconnect(); onAbort.abort();
    grabbed = null; pointer.down = false; focusHeld = false; creatures.length = 0; particles.length = 0; orbs.length = 0;
  }
  function pauseRuntime() {
    lifecyclePaused = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0; lastFrame = 0; accumulator = 0;
  }
  function resumeRuntime() {
    if (disposed) return;
    lifecyclePaused = false; lastFrame = 0; accumulator = 0;
    if (!document.hidden && kinetaInView && !rafId) rafId = requestAnimationFrame(frame);
  }
  return { pause: pauseRuntime, resume: resumeRuntime, dispose: cleanup };
}

export { kinetaMarkup, bindKineta };