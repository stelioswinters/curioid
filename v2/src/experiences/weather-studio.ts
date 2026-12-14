/* CURIOID Weather Studio 2.1: Velvet Weather and Pixel Weather. */
import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract';

type Mode = 'velvet-weather' | 'pixel-weather';
type VelvetClimate = 'overcast' | 'electric' | 'dry' | 'snow' | 'eclipse' | 'glass';
type PixelClimate = 'glass' | 'ember' | 'violet' | 'quiet' | 'dust';

export const WEATHER_STUDIO_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'velvet-weather',
  title: 'Weather Studio',
  summary: 'Two local weather instruments: atmospheric landscapes and small pixel climates.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'digital-art',
  presentationRole: 'standalone',
  entry: 'weather-studio',
  routeAliases: ['original.html#curioid=velvet-weather', 'original.html#curioid=pixel-weather'],
  capabilities: ['graphics'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: { owner: 'velvet-weather', namespace: 'weather-studio/transient', schemaVersion: 1, migrationIds: [] },
  nestedModeIds: ['pixel-weather'] as const,
});

const MODES = [
  { id: 'velvet-weather' as const, label: 'Velvet Weather', detail: 'ATMOSPHERIC LANDSCAPES', symbol: '☁' },
  { id: 'pixel-weather' as const, label: 'Pixel Weather', detail: 'FICTIONAL FORECASTS', symbol: '▦' },
];

function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }
function noise(seed: number, index: number): number {
  const value = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return value - Math.floor(value);
}
function newSeed(): number { return Math.floor(Math.random() * 900000) + 100000; }

export function createWeatherStudioModule(): ExperienceModule {
  return {
    mount(context: ExperienceContext) {
      const root = context.root;
      const tabs = root.querySelector<HTMLElement>('[data-ws-tabs]');
      const panel = root.querySelector<HTMLElement>('[data-ws-panel]');
      const status = root.querySelector<HTMLElement>('[data-ws-status]');
      if (!tabs || !panel || !status) throw new Error('Weather Studio is missing its workspace navigation or panel.');

      // Static builds cannot evaluate query strings at request time. Read the
      // direct nested-mode link in the browser so ?mode=pixel-weather works
      // on the published static route as well as local development.
      const requestedMode = new URLSearchParams(window.location.search).get('mode');
      const initialMode = requestedMode || root.dataset.defaultMode || '';
      let mode: Mode = initialMode === 'pixel-weather' ? 'pixel-weather' : 'velvet-weather';
      let disposed = false;
      let suspended = false;
      let frame = 0;
      let lastFrame = 0;
      let canvas: HTMLCanvasElement | null = null;
      let drawing: CanvasRenderingContext2D | null = null;
      let observer: ResizeObserver | null = null;
      const lifetime = new AbortController();
      let modeLifetime = new AbortController();
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const velvet = { climate: 'overcast' as VelvetClimate, wind: 42, horizon: 54, pressure: 63, light: 46, seed: 1042 };
      const pixel = { climate: 'glass' as PixelClimate, wind: 48, cloud: 55, odd: 62, seed: 428106, paused: false };

      const setStatus = (message: string, tone: 'normal' | 'good' | 'warning' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      const isPaused = () => suspended || (mode === 'pixel-weather' && pixel.paused);

      const velvetMarkup = () => [
        '<div class="ws-mode-heading"><div><p>GENERATIVE ART / ATMOSPHERES</p><h2>Velvet Weather</h2>',
        '<span>A slow forecast for a sky that almost follows familiar rules. Change the pressure, the horizon and the weather system; the landscape keeps moving.</span></div>',
        '<span class="ws-local-pill">LOCAL CANVAS / NO UPLOADS</span></div>',
        '<div class="ws-workspace-grid"><section class="ws-visual-card"><div class="ws-visual-head"><span>THE SLOW FORECAST</span><span data-velvet-code>FORECAST / 001042</span></div>',
        '<canvas class="ws-canvas" data-ws-canvas tabindex="0" role="img" aria-label="Animated imaginary weather landscape"></canvas>',
        '<p class="ws-helper">A changing sky over a layered, imaginary horizon. Animation pauses when the workspace is not active.</p></section>',
        '<aside class="ws-control-card"><p class="ws-control-eyebrow">ATMOSPHERIC CONTROLS</p>',
        '<label class="ws-field" for="ws-velvet-climate">Weather system<select id="ws-velvet-climate" data-control="velvet-climate">',
        '<option value="overcast">Soft overcast</option><option value="electric">Electrical rain</option><option value="dry">Dry aurora</option><option value="snow">Warm snowfall</option><option value="eclipse">False eclipse</option><option value="glass">Glass mist</option></select></label>',
        '<label class="ws-field" for="ws-velvet-wind">Wind drift <output data-output="velvet-wind">42%</output><input id="ws-velvet-wind" data-control="velvet-wind" type="range" min="0" max="100" value="42"></label>',
        '<label class="ws-field" for="ws-velvet-horizon">Horizon height <output data-output="velvet-horizon">54%</output><input id="ws-velvet-horizon" data-control="velvet-horizon" type="range" min="20" max="80" value="54"></label>',
        '<label class="ws-field" for="ws-velvet-pressure">Atmospheric pressure <output data-output="velvet-pressure">63%</output><input id="ws-velvet-pressure" data-control="velvet-pressure" type="range" min="0" max="100" value="63"></label>',
        '<label class="ws-field" for="ws-velvet-light">Unnatural light <output data-output="velvet-light">46%</output><input id="ws-velvet-light" data-control="velvet-light" type="range" min="0" max="100" value="46"></label>',
        '<div class="ws-control-actions"><button type="button" class="ws-button ws-button-primary" data-action="velvet-new">New forecast</button><button type="button" class="ws-button" data-action="velvet-impossible">Make it impossible</button><button type="button" class="ws-button ws-button-wide" data-action="velvet-export">Export forecast PNG</button></div>',
        '<p class="ws-status-note" data-velvet-note role="status" aria-live="polite">A local landscape, made from a new seed each time.</p></aside></div>',
      ].join('');

      const pixelMarkup = () => [
        '<div class="ws-mode-heading"><div><p>GENERATIVE ART / PIXEL CLIMATES</p><h2>Pixel Weather</h2>',
        '<span>Forecasts from places that do not appear on maps. Change the atmosphere, wait for it to move, and watch the climate settle into its own habits.</span></div>',
        '<span class="ws-local-pill">LOCAL PIXEL WEATHER</span></div>',
        '<div class="ws-workspace-grid"><section class="ws-visual-card"><div class="ws-visual-head"><span data-weather-place>THE GLASS COAST</span><span data-weather-state>LOCAL CONDITIONS</span></div>',
        '<canvas class="ws-canvas ws-pixel-canvas" data-ws-canvas tabindex="0" role="img" aria-label="Animated pixel-art fictional weather forecast"></canvas>',
        '<div class="ws-forecast-readout"><strong data-weather-code>WX-428106</strong><p data-weather-brief aria-live="polite">A mild breeze moves across a strange sky.</p></div></section>',
        '<aside class="ws-control-card"><p class="ws-control-eyebrow">CLIMATE CONTROLS</p>',
        '<label class="ws-field" for="ws-pixel-climate">Climate<select id="ws-pixel-climate" data-control="pixel-climate"><option value="glass">Glass rain</option><option value="ember">Emberfall</option><option value="violet">Violet heat</option><option value="quiet">Quiet snow</option><option value="dust">Dust tide</option></select></label>',
        '<label class="ws-field" for="ws-pixel-wind">Wind <output data-output="pixel-wind">48%</output><input id="ws-pixel-wind" data-control="pixel-wind" type="range" min="0" max="100" value="48"></label>',
        '<label class="ws-field" for="ws-pixel-cloud">Cloud cover <output data-output="pixel-cloud">55%</output><input id="ws-pixel-cloud" data-control="pixel-cloud" type="range" min="0" max="100" value="55"></label>',
        '<label class="ws-field" for="ws-pixel-odd">Oddness <output data-output="pixel-odd">62%</output><input id="ws-pixel-odd" data-control="pixel-odd" type="range" min="0" max="100" value="62"></label>',
        '<div class="ws-control-actions"><button type="button" class="ws-button ws-button-primary" data-action="pixel-new">New forecast</button><button type="button" class="ws-button" data-action="pixel-pause" aria-pressed="false">Ⅱ Pause sky</button><button type="button" class="ws-button ws-button-wide" data-action="pixel-export">Save forecast PNG</button></div>',
        '<p class="ws-status-note" data-pixel-note role="status" aria-live="polite">Every forecast is generated locally. The climate may look calm, but it is not necessarily stable.</p></aside></div>',
      ].join('');

      const paint = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number, selected: Mode) => {
        if (selected === 'velvet-weather') {
          const palette: Record<VelvetClimate, [string, string, string]> = {
            overcast: ['#303a49', '#8b7d8c', '#d3aa92'], electric: ['#101a32', '#425b83', '#b2c9e7'],
            dry: ['#202a38', '#5b657b', '#e0ac74'], snow: ['#344353', '#9b9eaa', '#e6b9ad'],
            eclipse: ['#080d18', '#302945', '#b49bad'], glass: ['#263b43', '#8bb0a9', '#d6d5c1'],
          };
          const colors = palette[velvet.climate];
          const sky = ctx.createLinearGradient(0, 0, 0, height);
          sky.addColorStop(0, colors[0]); sky.addColorStop(.58, colors[1]); sky.addColorStop(1, colors[2]);
          ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
          const glow = ctx.createRadialGradient(width * (.25 + velvet.light / 200), height * .2, 2, width * .4, height * .22, width * .6);
          glow.addColorStop(0, velvet.climate === 'eclipse' ? 'rgba(18,13,25,.8)' : 'rgba(242,200,160,.25)');
          glow.addColorStop(1, 'rgba(10,13,24,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
          for (let i = 0; i < 15; i++) {
            const x = ((noise(velvet.seed, i) * (width + 240) + time * (velvet.wind / 100 * 12 + 1) * (1 + i % 3)) % (width + 240) + width + 240) % (width + 240) - 120;
            const y = (.08 + noise(velvet.seed, i + 21) * .44) * height;
            const size = .45 + noise(velvet.seed, i + 44) * .8;
            ctx.save(); ctx.translate(x, y); ctx.scale(size * 1.7, size * .65);
            ctx.fillStyle = velvet.climate === 'snow' ? 'rgba(230,238,240,.19)' : 'rgba(20,22,34,.2)';
            ctx.beginPath(); ctx.ellipse(-28, 0, 54, 22, 0, 0, Math.PI * 2); ctx.ellipse(8, -12, 48, 30, 0, 0, Math.PI * 2); ctx.ellipse(44, 2, 49, 20, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
          }
          const horizon = height * velvet.horizon / 100;
          for (let layer = 0; layer < 4; layer++) {
            ctx.beginPath(); ctx.moveTo(0, height);
            const base = horizon + layer * 31;
            for (let x = 0; x <= width + 8; x += 8) ctx.lineTo(x, base + Math.sin(x * .008 + layer * 1.9 + velvet.seed * .01) * 18 + Math.sin(x * .021 + layer * .8) * 7);
            ctx.lineTo(width, height); ctx.closePath();
            ctx.fillStyle = ['rgba(14,20,29,.22)', 'rgba(16,23,31,.38)', 'rgba(13,18,26,.62)', 'rgba(9,13,19,.88)'][layer] || '#101820'; ctx.fill();
          }
          if (velvet.climate === 'electric') {
            ctx.strokeStyle = 'rgba(175,211,255,.52)'; ctx.lineWidth = 1;
            for (let i = 0; i < 105; i++) {
              const x = (i * 83.7 + Math.sin(time * 1.7 + i * .4) * 22 + time * (velvet.wind + 18)) % (width + 35) - 15;
              const y = (i * 47.3 + time * (230 + i % 7 * 29)) % Math.max(80, horizon * .98);
              ctx.globalAlpha = .16 + (i % 6) * .075; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - velvet.wind * .12, y + 10 + i % 5 * 2); ctx.stroke();
            }
            ctx.globalAlpha = 1;
          } else if (velvet.climate === 'snow' || velvet.climate === 'glass') {
            for (let i = 0; i < 85; i++) {
              const x = (i * 137.5 + time * (velvet.wind * .3 + 4)) % width;
              const y = (i * 79.3 + time * (8 + i % 5 * 3)) % (height * .8);
              ctx.fillStyle = velvet.climate === 'snow' ? 'rgba(240,239,232,.55)' : 'rgba(194,235,232,.38)';
              ctx.beginPath(); ctx.arc(x, y, velvet.climate === 'snow' ? 1.5 : 2.1, 0, Math.PI * 2); ctx.fill();
            }
          } else if (velvet.climate === 'eclipse') {
            ctx.fillStyle = 'rgba(7,9,17,.92)'; ctx.beginPath(); ctx.arc(width * .74, height * .23, 54, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(182,153,168,.24)'; ctx.beginPath(); ctx.arc(width * .74 - 14, height * .23 - 6, 48, 0, Math.PI * 2); ctx.fill();
          } else if (velvet.climate === 'dry') {
            ctx.strokeStyle = 'rgba(214,255,176,.3)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, height * .28);
            ctx.bezierCurveTo(width * .27, height * .08, width * .55, height * .48, width, height * .18); ctx.stroke();
          }
          ctx.fillStyle = 'rgba(238,231,214,.72)'; ctx.font = '10px ui-monospace, monospace';
          ctx.fillText(velvet.climate.toUpperCase() + ' / PRESSURE ' + velvet.pressure + '%', 18, 24);
          return;
        }

        const palettes: Record<PixelClimate, [string, string, string, string]> = {
          glass: ['#172a38', '#87c8ca', '#e2efe2', '#426b70'], ember: ['#321725', '#f08c54', '#ffd18a', '#8f3340'],
          violet: ['#211b45', '#a28bd9', '#f2b1d1', '#584c9e'], quiet: ['#526b7a', '#d9e7e4', '#ffffff', '#829ba9'],
          dust: ['#66513b', '#c4a06a', '#eed7a1', '#a2764d'],
        };
        const colors = palettes[pixel.climate]; ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, width, height);
        const block = Math.max(5, Math.round(width / 90)); const cloudY = height * (.15 + pixel.cloud / 500);
        for (let i = 0; i < 16; i++) {
          const span = 3 + Math.round(noise(pixel.seed, i) * 9);
          const row = Math.round(noise(pixel.seed, i + 29) * 13);
          const drift = Math.round(time * (pixel.wind / 28 + .2) / block);
          const start = ((Math.round(noise(pixel.seed, i + 60) * 100) + drift * (i % 2 ? 1 : -1)) % 105 + 105) % 105;
          ctx.fillStyle = colors[2]; ctx.globalAlpha = .25 + pixel.cloud / 180;
          for (let j = 0; j < span; j++) ctx.fillRect((start + j) * block, cloudY + row * block * .5, block * 2, block * 1.2);
        }
        ctx.globalAlpha = 1; const horizon = height * (.56 + (pixel.odd - 50) * .001);
        ctx.fillStyle = colors[3]; ctx.fillRect(0, horizon, width, height - horizon);
        for (let i = 0; i < 14; i++) {
          const x = i * width / 11 - width * .1; const y = horizon + Math.sin(i * 1.8 + pixel.seed) * height * .035;
          ctx.fillStyle = i % 2 ? 'rgba(9,18,26,.28)' : 'rgba(9,18,26,.45)'; ctx.fillRect(x, y, width / 5, height - y);
        }
        ctx.fillStyle = colors[1]; const sunX = width * (.72 + Math.sin(pixel.seed) * .04); const sunY = height * (.25 + pixel.odd / 700);
        const sun = Math.max(18, block * 6); ctx.fillRect(sunX, sunY, sun * 2, sun * 2); ctx.fillRect(sunX + sun * .5, sunY - sun * .5, sun, sun * 3);
        if (pixel.climate === 'ember' || pixel.climate === 'glass' || pixel.climate === 'quiet') {
          ctx.fillStyle = pixel.climate === 'ember' ? '#ffd18a' : 'rgba(240,249,255,.82)';
          for (let i = 0; i < 96; i++) {
            const x = (i * 79.3 + time * (pixel.wind + 16) * .5) % width;
            const y = (i * 43.1 + time * (pixel.climate === 'ember' ? -18 : 32 + i % 4 * 4)) % height;
            ctx.fillRect(Math.floor(x / block) * block, Math.floor(y / block) * block, block, block);
          }
        }
        if (pixel.odd > 70) {
          ctx.fillStyle = colors[1];
          for (let i = 0; i < 12; i++) ctx.fillRect((noise(pixel.seed, i + 100) * width + time * (i % 2 ? 10 : -10)) % width, noise(pixel.seed, i + 200) * height * .55, block * (2 + i % 3), block);
        }
        ctx.fillStyle = 'rgba(5,10,16,.55)'; ctx.fillRect(0, height - 28, width, 28);
        ctx.fillStyle = '#f2efe4'; ctx.font = '10px ui-monospace, monospace';
        ctx.fillText(pixel.climate.toUpperCase() + ' / WX-' + String(pixel.seed).padStart(6, '0'), 14, height - 10);
      };

      const updatePixelReadout = () => {
        const places = ['THE GLASS COAST', 'NORTH OF THE LAST HOUR', 'THE QUIET EQUATOR', 'LOWER BLUE DISTRICT', 'THE WARMING ROOM', 'SALT ORCHARD'];
        const place = places[Math.floor(noise(pixel.seed, 1) * places.length)] || 'THE GLASS COAST';
        const wind = pixel.wind >= 70 ? 'strong gusts' : pixel.wind <= 20 ? 'almost no wind' : 'a mild breeze';
        const sky = pixel.cloud <= 25 ? 'clear sky' : pixel.cloud >= 75 ? 'heavy cloud' : 'broken cloud';
        const oddness = pixel.odd >= 70 ? 'an anomalous pattern' : pixel.odd <= 25 ? 'stable conditions' : 'unusual conditions';
        const temp = pixel.climate === 'ember' ? 34 + Math.round(pixel.odd / 16) : pixel.climate === 'quiet' ? -4 + Math.round(pixel.odd / 30) : pixel.climate === 'violet' ? 22 + Math.round(pixel.odd / 18) : pixel.climate === 'dust' ? 19 + Math.round(pixel.odd / 22) : 13 + Math.round(pixel.odd / 24);
        const placeNode = panel.querySelector<HTMLElement>('[data-weather-place]');
        const stateNode = panel.querySelector<HTMLElement>('[data-weather-state]');
        const codeNode = panel.querySelector<HTMLElement>('[data-weather-code]');
        const briefNode = panel.querySelector<HTMLElement>('[data-weather-brief]');
        if (placeNode) placeNode.textContent = place;
        if (stateNode) stateNode.textContent = pixel.climate === 'ember' ? 'EMBERFALL' : pixel.climate.toUpperCase() + ' CONDITIONS';
        if (codeNode) codeNode.textContent = 'WX-' + String(pixel.seed).padStart(6, '0');
        if (briefNode) briefNode.textContent = temp + '°C / ' + wind + ', ' + sky + ', ' + oddness + '.';
      };

      const updateOutputs = () => {
        const values: Record<string, number> = {
          'velvet-wind': velvet.wind, 'velvet-horizon': velvet.horizon, 'velvet-pressure': velvet.pressure, 'velvet-light': velvet.light,
          'pixel-wind': pixel.wind, 'pixel-cloud': pixel.cloud, 'pixel-odd': pixel.odd,
        };
        Object.entries(values).forEach(([key, value]) => {
          const output = panel.querySelector<HTMLOutputElement>('[data-output="' + key + '"]');
          const control = panel.querySelector<HTMLInputElement>('[data-control="' + key + '"]');
          if (output) output.value = value + '%';
          if (control) control.value = String(value);
        });
      };

      const stopFrame = () => { if (frame) window.cancelAnimationFrame(frame); frame = 0; lastFrame = 0; };
      const draw = (time = performance.now() / 1000) => {
        if (!canvas || !drawing || disposed) return;
        const rect = canvas.getBoundingClientRect();
        const width = Math.max(1, rect.width || 720); const height = Math.max(1, rect.height || 390);
        const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
        const lowPower = window.matchMedia('(pointer: coarse)').matches || (typeof memory === 'number' && memory <= 4);
        const dpr = Math.min(lowPower ? 1.25 : 1.65, window.devicePixelRatio || 1);
        const w = Math.max(1, Math.round(width * dpr)); const h = Math.max(1, Math.round(height * dpr));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        drawing.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawing.imageSmoothingEnabled = mode !== 'pixel-weather';
        drawing.clearRect(0, 0, width, height);
        paint(drawing, width, height, time, mode);
      };
      const tick = (now: number) => {
        if (disposed || isPaused() || reducedMotion.matches) { frame = 0; return; }
        if (!lastFrame || now - lastFrame >= 1000 / 30) { draw(now / 1000); lastFrame = now; }
        frame = window.requestAnimationFrame(tick);
      };
      const startFrame = () => {
        stopFrame(); draw();
        if (!isPaused() && !reducedMotion.matches && !disposed) frame = window.requestAnimationFrame(tick);
      };
      const exportForecast = (filename: string) => {
        const output = document.createElement('canvas'); output.width = 1800; output.height = 1040;
        const ctx = output.getContext('2d');
        if (!ctx) { setStatus('PNG EXPORT UNAVAILABLE / Canvas could not be created.', 'warning'); return; }
        paint(ctx, output.width, output.height, 0, mode);
        output.toBlob((blob) => {
          if (!blob || disposed) { setStatus('PNG EXPORT FAILED / The browser could not encode this forecast.', 'warning'); return; }
          const url = URL.createObjectURL(blob); const link = document.createElement('a');
          link.href = url; link.download = filename; link.rel = 'noopener';
          document.body.append(link); link.click(); link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1200);
          setStatus('FORECAST EXPORTED / A full-size PNG was created locally.', 'good');
        }, 'image/png');
      };

      const renderTabs = () => {
        tabs.replaceChildren();
        MODES.forEach((item, index) => {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'ws-tab'; button.dataset.modeTab = item.id;
          button.id = 'ws-tab-' + item.id; button.setAttribute('role', 'tab');
          button.setAttribute('aria-controls', 'ws-mode-panel');
          button.setAttribute('aria-selected', String(item.id === mode)); button.tabIndex = item.id === mode ? 0 : -1;
          const symbol = document.createElement('span'); symbol.className = 'ws-tab-symbol'; symbol.setAttribute('aria-hidden', 'true'); symbol.textContent = item.symbol;
          const copy = document.createElement('span'); copy.className = 'ws-tab-copy';
          const kicker = document.createElement('small'); kicker.textContent = item.detail;
          const label = document.createElement('strong'); label.textContent = item.label;
          copy.append(kicker, label); button.append(symbol, copy);
          button.addEventListener('click', () => switchMode(item.id), { signal: lifetime.signal });
          button.addEventListener('keydown', (event) => {
            let next = index;
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % MODES.length;
            else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + MODES.length) % MODES.length;
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = MODES.length - 1;
            else return;
            event.preventDefault();
            const itemToFocus = MODES[next]!;
            tabs.querySelector<HTMLButtonElement>('[data-mode-tab="' + itemToFocus.id + '"]')?.focus();
            switchMode(itemToFocus.id);
          }, { signal: lifetime.signal });
          tabs.append(button);
        });
      };

      const bindPanel = () => {
        panel.addEventListener('input', (event) => {
          const target = event.target;
          if (!(target instanceof HTMLInputElement)) return;
          const value = clamp(Number(target.value), 0, 100);
          const key = target.dataset.control;
          if (key === 'velvet-wind') velvet.wind = value;
          else if (key === 'velvet-horizon') velvet.horizon = clamp(value, 20, 80);
          else if (key === 'velvet-pressure') velvet.pressure = value;
          else if (key === 'velvet-light') velvet.light = value;
          else if (key === 'pixel-wind') pixel.wind = value;
          else if (key === 'pixel-cloud') pixel.cloud = value;
          else if (key === 'pixel-odd') pixel.odd = value;
          else return;
          updateOutputs(); if (mode === 'pixel-weather') updatePixelReadout(); draw();
        }, { signal: modeLifetime.signal });
        panel.addEventListener('change', (event) => {
          const target = event.target;
          if (!(target instanceof HTMLSelectElement)) return;
          if (target.dataset.control === 'velvet-climate') velvet.climate = target.value as VelvetClimate;
          else if (target.dataset.control === 'pixel-climate') { pixel.climate = target.value as PixelClimate; updatePixelReadout(); }
          else return;
          draw();
        }, { signal: modeLifetime.signal });
        panel.addEventListener('click', (event) => {
          const target = event.target;
          if (!(target instanceof Element)) return;
          const button = target.closest<HTMLButtonElement>('[data-action]');
          if (!button) return;
          switch (button.dataset.action) {
            case 'velvet-new':
              velvet.seed = newSeed();
              panel.querySelector<HTMLElement>('[data-velvet-code]')!.textContent = 'FORECAST / ' + String(velvet.seed).padStart(6, '0');
              panel.querySelector<HTMLElement>('[data-velvet-note]')!.textContent = 'New atmospheric conditions generated.';
              draw(); break;
            case 'velvet-impossible':
              velvet.climate = 'electric'; velvet.wind = 88; velvet.pressure = 100; velvet.light = 86;
              panel.querySelector<HTMLSelectElement>('[data-control="velvet-climate"]')!.value = 'electric';
              updateOutputs();
              panel.querySelector<HTMLElement>('[data-velvet-note]')!.textContent = 'Forecast destabilized. The sky is doing something it should not.';
              draw(); break;
            case 'velvet-export': exportForecast('curioid-velvet-weather.png'); break;
            case 'pixel-new':
              pixel.seed = newSeed(); updatePixelReadout(); draw();
              panel.querySelector<HTMLElement>('[data-pixel-note]')!.textContent = 'A new climate has arrived.'; break;
            case 'pixel-pause':
              pixel.paused = !pixel.paused; button.textContent = pixel.paused ? '▶ Resume sky' : 'Ⅱ Pause sky';
              button.setAttribute('aria-pressed', String(pixel.paused));
              panel.querySelector<HTMLElement>('[data-pixel-note]')!.textContent = pixel.paused ? 'The forecast is paused.' : 'The forecast is moving again.';
              startFrame(); break;
            case 'pixel-export':
              exportForecast('curioid-pixel-weather-wx-' + String(pixel.seed).padStart(6, '0') + '.png'); break;
          }
        }, { signal: modeLifetime.signal });
      };

      const switchMode = (next: Mode) => {
        if (disposed) return;
        mode = next;
        stopFrame(); observer?.disconnect(); observer = null; canvas = null; drawing = null;
        modeLifetime.abort(); modeLifetime = new AbortController();
        renderTabs();
        panel.id = 'ws-mode-panel'; panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', 'ws-tab-' + mode);
        panel.innerHTML = mode === 'velvet-weather' ? velvetMarkup() : pixelMarkup();
        bindPanel();
        canvas = panel.querySelector<HTMLCanvasElement>('[data-ws-canvas]');
        drawing = canvas?.getContext('2d', { alpha: false }) || null;
        if (canvas && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => draw());
          observer.observe(canvas);
        }
        if (mode === 'pixel-weather') updatePixelReadout();
        updateOutputs();
        const url = new URL(window.location.href);
        if (mode === 'velvet-weather') url.searchParams.delete('mode');
        else url.searchParams.set('mode', mode);
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        startFrame();
        setStatus(mode === 'velvet-weather' ? 'VELVET WEATHER / READY' : 'PIXEL WEATHER / READY');
      };

      const onMotionChange = () => startFrame();
      reducedMotion.addEventListener('change', onMotionChange, { signal: lifetime.signal });
      window.addEventListener('resize', () => draw(), { signal: lifetime.signal });
      switchMode(mode);

      const cleanup = () => {
        if (disposed) return;
        disposed = true; stopFrame(); observer?.disconnect(); observer = null;
        modeLifetime.abort(); lifetime.abort(); canvas = null; drawing = null;
      };
      context.signal.addEventListener('abort', cleanup, { once: true });
      context.registerCleanup(cleanup, 'Weather Studio animation and event lifecycle');
      return {
        pause() { suspended = true; stopFrame(); setStatus('WEATHER STUDIO / PAUSED'); },
        resume() { suspended = false; startFrame(); setStatus('WEATHER STUDIO / ACTIVE'); },
        dispose: cleanup,
      };
    },
  };
}
