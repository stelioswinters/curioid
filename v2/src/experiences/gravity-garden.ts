import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';

type Point = { x: number; y: number };
type Burn = { x: number; y: number; age: number; duration: number; color: string; seed: number };
type Body = {
  x: number; y: number; vx: number; vy: number; m: number; r: number; c: string;
  fixed?: boolean; isBlackHole?: boolean; trail: Point[]; petals: number; phase: number; size: number; absorbed?: number;
};
type Sprite = { canvas: HTMLCanvasElement; pad: number };

const MAX_BODIES = 20;
const MINERAL_COLORS = ['#d6ff69', '#85e6da', '#baa7ff', '#f0a15c', '#d5a5bb', '#8ca7dc', '#c4d6a0'];

export const GRAVITY_GARDEN_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'gravity-garden',
  title: 'Gravity Garden',
  summary: 'A living field of flower-planets. Drag blooms into new orbits, tune the spin of the frame and watch a rare black-hole flower consume anything it touches.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'web-experiments',
  entry: 'gravity-garden',
  routeAliases: ['gravity-garden', 'original.html#curioid=gravity-garden'],
  capabilities: ['graphics'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'gravity-garden',
    namespace: 'gravity-garden/session',
    schemaVersion: 1,
    migrationIds: [] as const,
  },
  nestedModeIds: [] as const,
});

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
function pickGardenColor(): string {
  return MINERAL_COLORS[Math.floor(Math.random() * MINERAL_COLORS.length)] ?? '#d6ff69';
}
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
function omega(rotation: number): number {
  return (rotation / 100) * 0.055;
}

export function createGravityGardenModule(): ExperienceModule {
  return {
    mount(context: ExperienceContext) {
      const root = context.root;
      const need = <T extends HTMLElement>(selector: string): T => {
        const node = root.querySelector<T>(selector);
        if (!node) throw new Error('Gravity Garden is missing ' + selector + '.');
        return node;
      };
      const canvas = need<HTMLCanvasElement>('[data-gravity-canvas]');
      const countReadout = need<HTMLElement>('[data-gravity-count]');
      const fieldState = need<HTMLElement>('[data-gravity-field-state]');
      const message = need<HTMLElement>('[data-gravity-message]');
      const selectedReadout = need<HTMLElement>('[data-gravity-selected]');
      const pauseButton = need<HTMLButtonElement>('[data-gravity-action="pause"]');
      const addButton = need<HTMLButtonElement>('[data-gravity-action="add"]');
      const resetButton = need<HTMLButtonElement>('[data-gravity-action="reset"]');
      const clearButton = need<HTMLButtonElement>('[data-gravity-action="clear"]');
      const nextButton = need<HTMLButtonElement>('[data-gravity-action="next"]');
      const gravityInput = need<HTMLInputElement>('[data-gravity-range="gravity"]');
      const speedInput = need<HTMLInputElement>('[data-gravity-range="speed"]');
      const rotationInput = need<HTMLInputElement>('[data-gravity-range="rotation"]');
      const trailInput = need<HTMLInputElement>('[data-gravity-range="trail"]');
      const gravityValue = need<HTMLOutputElement>('[data-gravity-value="gravity"]');
      const speedValue = need<HTMLOutputElement>('[data-gravity-value="speed"]');
      const rotationValue = need<HTMLOutputElement>('[data-gravity-value="rotation"]');
      const trailValue = need<HTMLOutputElement>('[data-gravity-value="trail"]');
      const context2d = canvas.getContext('2d', { alpha: false });
      if (!context2d) throw new Error('Gravity Garden could not create its canvas context.');

      let bodies: Body[] = [];
      let burns: Burn[] = [];
      let selected: Body | null = null;
      let dragging: Body | null = null;
      let manualPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let hostPaused = false;
      let disposed = false;
      let frameId = 0;
      let lastFrameAt = 0;
      let lastPaintAt = 0;
      let width = 1;
      let height = 1;
      let pixelRatio = 1;
      let gravity = Number(gravityInput.value);
      let speed = Number(speedInput.value);
      let rotation = Number(rotationInput.value);
      let trail = Number(trailInput.value);
      let frameCount = 0;
      let gridCanvas: HTMLCanvasElement | null = null;
      let gridWidth = 0;
      let gridHeight = 0;
      const sprites = new WeakMap<Body, Sprite>();
      const abort = context.signal;

      const isPaused = () => manualPaused || hostPaused || document.hidden;

      const setMessage = (text: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        message.textContent = text;
        message.dataset.tone = tone;
      };

      const updateCount = () => {
        const hole = bodies.some(body => body.isBlackHole);
        countReadout.textContent = bodies.length + ' / ' + MAX_BODIES + (hole ? ' · SINGULARITY' : '');
        const state = isPaused() ? 'FIELD PAUSED' : (hole ? 'SINGULARITY IN FIELD' : 'FIELD ACTIVE');
        fieldState.textContent = state;
        pauseButton.textContent = manualPaused ? 'Resume field' : 'Pause field';
        pauseButton.setAttribute('aria-pressed', String(manualPaused));
        const selectedIndex = selected ? bodies.indexOf(selected) : -1;
        selectedReadout.textContent = selectedIndex > 0 ? 'Bloom ' + selectedIndex : 'No bloom selected';
        canvas.setAttribute('aria-label', selectedIndex > 0
          ? 'Gravity simulation. Bloom ' + selectedIndex + ' selected. Use arrow keys to nudge it, or drag with a pointer.'
          : 'Gravity simulation. ' + bodies.length + ' flower-planets. Tap empty space to plant a bloom, or drag an existing bloom.');
      };

      const paintGrid = () => {
        const w = Math.max(1, Math.ceil(width));
        const h = Math.max(1, Math.ceil(height));
        if (!gridCanvas || gridWidth !== w || gridHeight !== h) {
          const surface = document.createElement('canvas');
          surface.width = w;
          surface.height = h;
          const grid = surface.getContext('2d');
          if (grid) {
            grid.strokeStyle = 'rgba(214,255,105,.055)';
            grid.lineWidth = 1;
            for (let x = 0; x < w; x += 32) {
              grid.beginPath(); grid.moveTo(x, 0); grid.lineTo(x, h); grid.stroke();
            }
            for (let y = 0; y < h; y += 32) {
              grid.beginPath(); grid.moveTo(0, y); grid.lineTo(w, y); grid.stroke();
            }
            gridCanvas = surface;
            gridWidth = w;
            gridHeight = h;
          }
        }
        if (gridCanvas) context2d.drawImage(gridCanvas, 0, 0, width, height);
      };

      const getSprite = (body: Body, index: number): Sprite | null => {
        const existing = sprites.get(body);
        if (existing) return existing;
        const radius = Math.max(1, body.r);
        const size = body.size || 1;
        const pad = Math.ceil((body.isBlackHole ? 2.8 : index === 0 ? 4.2 : 2.8) * radius + 4);
        const surface = document.createElement('canvas');
        surface.width = surface.height = Math.max(16, pad * 2);
        const art = surface.getContext('2d');
        if (!art) return null;
        art.translate(pad, pad);
        if (!body.isBlackHole) {
          const glowRadius = radius * (index === 0 ? 4.2 : 2.8);
          const glow = art.createRadialGradient(0, 0, 1, 0, 0, glowRadius);
          glow.addColorStop(0, body.c + '99');
          glow.addColorStop(1, body.c + '00');
          art.fillStyle = glow;
          art.beginPath(); art.arc(0, 0, glowRadius, 0, Math.PI * 2); art.fill();
        }
        const count = body.petals || 7;
        const petalLength = radius * (body.isBlackHole ? 1.48 : index === 0 ? 1.22 : 1.24) * size;
        const petalWidth = radius * (body.isBlackHole ? 0.5 : index === 0 ? 0.52 : 0.54) * size;
        for (let p = 0; p < count; p++) {
          art.save();
          art.rotate(p * Math.PI * 2 / count);
          art.beginPath();
          art.ellipse(0, -radius * 0.82, petalWidth, petalLength, 0, 0, Math.PI * 2);
          art.fillStyle = body.isBlackHole ? (p % 2 ? '#4a334f' : '#746080') : body.c;
          art.globalAlpha = 0.84;
          art.fill();
          art.strokeStyle = body.isBlackHole ? '#b79acb88' : '#fff7';
          art.lineWidth = 0.75;
          art.stroke();
          art.restore();
        }
        art.globalAlpha = 1;
        if (body.isBlackHole) {
          art.fillStyle = '#030207';
          art.beginPath(); art.arc(0, 0, radius * 0.86, 0, Math.PI * 2); art.fill();
          art.strokeStyle = '#c9a1ed'; art.lineWidth = 1.2; art.stroke();
          art.fillStyle = '#d9c0f4'; art.globalAlpha = 0.8;
          art.beginPath(); art.arc(-radius * 0.28, -radius * 0.24, Math.max(1, radius * 0.12), 0, Math.PI * 2); art.fill();
          art.globalAlpha = 1;
        } else {
          const core = art.createRadialGradient(-radius * 0.28, -radius * 0.3, 1, 0, 0, radius * 1.1);
          core.addColorStop(0, '#fff4'); core.addColorStop(0.28, body.c); core.addColorStop(1, '#171923');
          art.fillStyle = core;
          art.beginPath(); art.arc(0, 0, radius * (index === 0 ? 1.02 : 0.78), 0, Math.PI * 2); art.fill();
          art.strokeStyle = '#fff9'; art.lineWidth = 1; art.stroke();
          art.fillStyle = '#fff7'; art.beginPath(); art.arc(-radius * 0.22, -radius * 0.2, Math.max(1.2, radius * 0.12), 0, Math.PI * 2); art.fill();
        }
        const sprite = { canvas: surface, pad };
        sprites.set(body, sprite);
        return sprite;
      };

      const updatePhysics = (dt: number) => {
        if (dt <= 0 || bodies.length < 2) return;
        const gravitationalConstant = 0.00062 * (gravity / 100);
        const softening = 0.018;
        const step = Math.min(0.028, dt) * (speed / 100);
        const aspect = Math.max(0.55, width / Math.max(1, height));
        const spin = omega(rotation);
        burns.forEach(burn => { burn.age += dt; });
        burns = burns.filter(burn => burn.age < burn.duration);
        for (let i = 1; i < bodies.length; i++) {
          const body = bodies[i];
          if (!body) continue;
          let ax = 0;
          let ay = 0;
          for (let j = 0; j < bodies.length; j++) {
            if (i === j) continue;
            const attractor = bodies[j];
            if (!attractor) continue;
            const dx = (attractor.x - body.x) * aspect;
            const dy = attractor.y - body.y;
            const d2 = dx * dx + dy * dy + softening * softening;
            const inv = 1 / (d2 * Math.sqrt(d2));
            ax += gravitationalConstant * attractor.m * dx * inv;
            ay += gravitationalConstant * attractor.m * dy * inv;
          }
          if (spin > 0) {
            const rx = (body.x - 0.5) * aspect;
            const ry = body.y - 0.5;
            ax += spin * spin * rx + 2 * spin * body.vy;
            ay += spin * spin * ry - 2 * spin * body.vx;
          }
          body.vx += ax * step;
          body.vy += ay * step;
        }
        for (let i = 1; i < bodies.length; i++) {
          const body = bodies[i];
          if (!body) continue;
          body.x += body.vx * step / aspect;
          body.y += body.vy * step;
          body.trail.push({ x: body.x * width, y: body.y * height });
          if (body.trail.length > Math.round(22 + trail * 1.7)) body.trail.shift();
          if (body.x < 0.035 || body.x > 0.965) body.vx *= -0.92;
          if (body.y < 0.055 || body.y > 0.945) body.vy *= -0.92;
          body.x = clamp(body.x, 0.035, 0.965);
          body.y = clamp(body.y, 0.055, 0.945);
        }
        const hole = bodies.find((body, index) => index > 0 && body.isBlackHole);
        if (hole) {
          for (let j = bodies.length - 1; j > 0; j--) {
            const other = bodies[j];
            if (!other || other === hole || other.isBlackHole) continue;
            const distance = Math.hypot((other.x - hole.x) * width, (other.y - hole.y) * height);
            if (distance < hole.r + other.r * 1.25 + 4) {
              hole.m = Math.min(22, hole.m + other.m * 0.22);
              hole.absorbed = (hole.absorbed || 0) + 1;
              burns.push({
                x: other.x, y: other.y, age: 0, duration: 0.58,
                color: other.c || '#f0a15c', seed: randomBetween(0, Math.PI * 2),
              });
              if (selected === other) selected = null;
              bodies.splice(j, 1);
            }
          }
        }
      };

      const draw = (time = performance.now()) => {
        context2d.fillStyle = '#10131a';
        context2d.fillRect(0, 0, width, height);
        paintGrid();
        bodies.forEach((body, index) => {
          if (body.trail.length > 1) {
            context2d.beginPath();
            body.trail.forEach((point, pointIndex) => {
              if (pointIndex === 0) context2d.moveTo(point.x, point.y);
              else context2d.lineTo(point.x, point.y);
            });
            context2d.strokeStyle = body.isBlackHole ? 'rgba(184,139,220,.7)' : body.c + '88';
            context2d.lineWidth = Math.max(1, body.r * 0.34);
            context2d.stroke();
          }
          const x = body.x * width;
          const y = body.y * height;
          if (body.isBlackHole) {
            const halo = context2d.createRadialGradient(x, y, 1, x, y, body.r * 5.8);
            halo.addColorStop(0, 'rgba(6,5,12,.98)');
            halo.addColorStop(0.28, 'rgba(24,14,35,.82)');
            halo.addColorStop(0.58, 'rgba(163,104,203,.22)');
            halo.addColorStop(1, 'rgba(120,80,180,0)');
            context2d.fillStyle = halo;
            context2d.beginPath(); context2d.arc(x, y, body.r * 5.8, 0, Math.PI * 2); context2d.fill();
            context2d.save();
            context2d.translate(x, y);
            context2d.rotate(time * 0.0007);
            context2d.strokeStyle = 'rgba(211,170,255,.8)';
            context2d.lineWidth = 1.6;
            context2d.beginPath(); context2d.ellipse(0, 0, body.r * 2.8, body.r * 1.05, 0.12, 0, Math.PI * 2); context2d.stroke();
            context2d.restore();
          }
          const sprite = getSprite(body, index);
          if (sprite) {
            context2d.save();
            context2d.translate(x, y);
            context2d.rotate((body.phase || 0) + time * 0.00024 * (index === 0 ? 0.19 : 1 + rotation * 0.008));
            context2d.drawImage(sprite.canvas, -sprite.pad, -sprite.pad);
            context2d.restore();
          }
          if (body === selected) {
            context2d.save();
            context2d.strokeStyle = '#f3f0d7';
            context2d.lineWidth = 1;
            context2d.setLineDash([3, 4]);
            context2d.beginPath(); context2d.arc(x, y, body.r * 2.2 + 8, 0, Math.PI * 2); context2d.stroke();
            context2d.restore();
          }
        });
        burns.forEach(burn => {
          const q = clamp(1 - burn.age / burn.duration, 0, 1);
          const x = burn.x * width;
          const y = burn.y * height;
          const radius = (5 + (1 - q) * 13) * q;
          context2d.save();
          context2d.globalAlpha = q;
          const fire = context2d.createRadialGradient(x, y, 1, x, y, Math.max(2, radius * 2.4));
          fire.addColorStop(0, '#fff4bd'); fire.addColorStop(0.26, '#ffb45f');
          fire.addColorStop(0.62, burn.color); fire.addColorStop(1, 'rgba(244,91,56,0)');
          context2d.fillStyle = fire;
          context2d.beginPath(); context2d.arc(x, y, radius * 2.4, 0, Math.PI * 2); context2d.fill();
          for (let k = 0; k < 5; k++) {
            const angle = burn.seed + k * Math.PI * 2 / 5 + burn.age * 3;
            const distance = 5 + burn.age * 28;
            context2d.fillStyle = k % 2 ? '#ffd27c' : '#fff3d2';
            context2d.beginPath();
            context2d.arc(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, Math.max(0.6, 1.8 * q), 0, Math.PI * 2);
            context2d.fill();
          }
          context2d.restore();
        });
        frameCount++;
        canvas.dataset.frameCount = String(frameCount);
        canvas.dataset.bodyCount = String(bodies.length);
        canvas.dataset.trailCount = String(bodies.reduce((sum, body) => sum + body.trail.length, 0));
        if (selected) {
          canvas.dataset.selectedX = selected.x.toFixed(3);
          canvas.dataset.selectedY = selected.y.toFixed(3);
        } else {
          canvas.dataset.selectedX = '';
          canvas.dataset.selectedY = '';
        }
        updateCount();
      };

      const schedule = () => {
        if (disposed || isPaused() || frameId) return;
        lastFrameAt = performance.now();
        frameId = requestAnimationFrame(tick);
      };
      const cancelFrame = () => {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
      };
      const tick = (now: number) => {
        frameId = 0;
        if (disposed || isPaused()) return;
        const dt = lastFrameAt ? Math.min(0.04, Math.max(0.001, (now - lastFrameAt) / 1000)) : 1 / 60;
        lastFrameAt = now;
        updatePhysics(dt);
        if (now - lastPaintAt >= 1000 / 30 || lastPaintAt === 0) {
          lastPaintAt = now;
          draw(now);
        }
        frameId = requestAnimationFrame(tick);
      };

      const syncAnimation = () => {
        updateCount();
        cancelFrame();
        if (isPaused()) draw();
        else schedule();
      };

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        context2d.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        gridCanvas = null;
        if (bodies.length) {
          const central = bodies[0];
          if (central) central.trail = [];
          for (let i = 1; i < bodies.length; i++) {
            const body = bodies[i];
            if (body) body.trail = [];
          }
        }
        draw();
      };

      const reset = () => {
        const aspect = Math.max(0.55, width / Math.max(1, height));
        const centralMass = 34;
        const gravitationalConstant = 0.00062 * (gravity / 100);
        burns = [];
        bodies = [{
          x: 0.5, y: 0.5, vx: 0, vy: 0, m: centralMass, r: 18, c: '#d6ff69',
          fixed: true, trail: [], petals: 13, phase: 0, size: 1.15,
        }];
        for (let i = 0; i < 6; i++) {
          const angle = i * (Math.PI * 2 / 6) + randomBetween(-0.12, 0.12);
          const radius = 0.17 + i * 0.038;
          const velocity = Math.sqrt(gravitationalConstant * centralMass / radius) * (speed / 100);
          const spin = omega(rotation);
          const x = 0.5 + Math.cos(angle) * radius / aspect;
          const y = 0.5 + Math.sin(angle) * radius;
          bodies.push({
            x, y,
            vx: -Math.sin(angle) * velocity + spin * (y - 0.5),
            vy: Math.cos(angle) * velocity - spin * ((x - 0.5) * aspect),
            m: randomBetween(2, 8), r: randomBetween(4.8, 7.1),
            c: pickGardenColor(),
            trail: [], petals: 6 + Math.floor(randomBetween(0, 7)),
            phase: randomBetween(0, Math.PI * 2), size: randomBetween(0.68, 0.9),
          });
        }
        selected = bodies[1] || null;
        setMessage('The garden has been replanted. Six blooms are settling into orbit.', 'good');
        draw();
      };

      const addBodyAt = (point: Point) => {
        if (bodies.length >= MAX_BODIES) {
          setMessage('The field is full. Reset the system to begin a new garden.', 'bad');
          return;
        }
        const aspect = Math.max(0.55, width / Math.max(1, height));
        const dx = (point.x - 0.5) * aspect;
        const dy = point.y - 0.5;
        const radius = Math.max(0.08, Math.hypot(dx, dy));
        const angle = Math.atan2(dy, dx);
        const spin = omega(rotation);
        const orbitalSpeed = Math.sqrt(0.00062 * (gravity / 100) * 34 / radius) * (speed / 100);
        const isBlackHole = !bodies.some(body => body.isBlackHole) && bodies.length >= 8
          && Math.random() < (0.035 + Math.max(0, bodies.length - 8) * 0.009);
        const body: Body = {
          x: clamp(point.x, 0.05, 0.95),
          y: clamp(point.y, 0.07, 0.93),
          vx: -Math.sin(angle) * orbitalSpeed + spin * dy,
          vy: Math.cos(angle) * orbitalSpeed - spin * dx,
          m: isBlackHole ? 12 : randomBetween(2, 8),
          r: isBlackHole ? 3.8 : randomBetween(4.8, 7.1),
          c: isBlackHole ? '#51405f' : pickGardenColor(),
          trail: [], petals: isBlackHole ? 7 : 6 + Math.floor(randomBetween(0, 7)),
          phase: randomBetween(0, Math.PI * 2), size: isBlackHole ? 0.78 : randomBetween(0.68, 0.9),
          isBlackHole,
        };
        bodies.push(body);
        selected = body;
        updateCount();
        draw();
        setMessage(isBlackHole
          ? 'A rare black-hole flower entered the garden. Keep it away from the central bloom.'
          : 'A new flower-planet entered the field.', 'good');
      };

      const selectNext = () => {
        if (bodies.length <= 1) {
          selected = null;
          updateCount();
          return;
        }
        const index = selected ? bodies.indexOf(selected) : 0;
        const orbitingCount = bodies.length - 1;
        const currentOrbitingIndex = index < 1 ? 0 : index - 1;
        const next = bodies[1 + ((currentOrbitingIndex + 1) % orbitingCount)];
        selected = next ?? bodies[1] ?? null;
        updateCount();
        draw();
        setMessage('Bloom selected. Drag it or use the arrow keys to nudge its orbit.', 'normal');
      };

      const position = (event: PointerEvent): Point => {
        const rect = canvas.getBoundingClientRect();
        return {
          x: clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
          y: clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
        };
      };

      const onPointerDown = (event: PointerEvent) => {
        if (isPaused()) {
          setMessage('Resume the field before moving its blooms.', 'normal');
          return;
        }
        const point = position(event);
        let nearest: Body | null = null;
        let nearestDistance = Number.POSITIVE_INFINITY;
        bodies.slice(1).forEach(body => {
          const distance = Math.hypot((body.x - point.x) * width, (body.y - point.y) * height);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = body;
          }
        });
        if (nearest && nearestDistance < 27) {
          dragging = nearest;
          selected = nearest;
          canvas.setPointerCapture(event.pointerId);
          updateCount();
          setMessage('Bloom selected. Drag to place it in a new orbit.', 'good');
        } else if (Math.hypot((0.5 - point.x) * width, (0.5 - point.y) * height) > 30) {
          addBodyAt(point);
        }
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!dragging || isPaused()) return;
        const point = position(event);
        dragging.x = clamp(point.x, 0.04, 0.96);
        dragging.y = clamp(point.y, 0.06, 0.94);
        dragging.vx = 0;
        dragging.vy = 0;
        dragging.trail = [];
      };
      const onPointerEnd = () => { dragging = null; };

      const onKeyDown = (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key.toLowerCase() === 'n') {
          event.preventDefault();
          addBodyAt({ x: 0.5 + randomBetween(-0.3, 0.3), y: 0.5 + randomBetween(-0.3, 0.3) });
          return;
        }
        if (!selected || isPaused()) return;
        const step = event.shiftKey ? 0.025 : 0.01;
        let handled = true;
        if (event.key === 'ArrowUp') selected.y = clamp(selected.y - step, 0.06, 0.94);
        else if (event.key === 'ArrowDown') selected.y = clamp(selected.y + step, 0.06, 0.94);
        else if (event.key === 'ArrowLeft') selected.x = clamp(selected.x - step, 0.04, 0.96);
        else if (event.key === 'ArrowRight') selected.x = clamp(selected.x + step, 0.04, 0.96);
        else handled = false;
        if (handled) {
          event.preventDefault();
          selected.vx = 0;
          selected.vy = 0;
          selected.trail = [];
          draw();
          setMessage('Selected bloom nudged into a new orbit.', 'good');
        }
      };

      const onRange = (input: HTMLInputElement, output: HTMLOutputElement, apply: (value: number) => void, suffix: string) => {
        const update = () => {
          const value = Number(input.value);
          output.value = String(value) + suffix;
          output.textContent = String(value) + suffix;
          apply(value);
        };
        input.addEventListener('input', update, { signal: abort });
        update();
      };

      onRange(gravityInput, gravityValue, value => { gravity = value; }, '%');
      onRange(speedInput, speedValue, value => { speed = value; }, '%');
      onRange(rotationInput, rotationValue, value => { rotation = value; }, '%');
      onRange(trailInput, trailValue, value => { trail = value; }, '%');
      pauseButton.addEventListener('click', () => {
        manualPaused = !manualPaused;
        syncAnimation();
        setMessage(manualPaused ? 'The field is paused. Your blooms will hold their current positions.' : 'The field is moving again.', 'good');
      }, { signal: abort });
      addButton.addEventListener('click', () => {
        const angle = randomBetween(0, Math.PI * 2);
        const radius = randomBetween(0.17, 0.43);
        addBodyAt({ x: 0.5 + Math.cos(angle) * radius, y: 0.5 + Math.sin(angle) * radius });
      }, { signal: abort });
      resetButton.addEventListener('click', reset, { signal: abort });
      clearButton.addEventListener('click', () => {
        bodies.forEach(body => { body.trail = []; });
        burns = [];
        draw();
        setMessage('Orbital trails cleared.', 'good');
      }, { signal: abort });
      nextButton.addEventListener('click', selectNext, { signal: abort });
      canvas.addEventListener('pointerdown', onPointerDown, { signal: abort });
      canvas.addEventListener('pointermove', onPointerMove, { signal: abort });
      canvas.addEventListener('pointerup', onPointerEnd, { signal: abort });
      canvas.addEventListener('pointercancel', onPointerEnd, { signal: abort });
      canvas.addEventListener('keydown', onKeyDown, { signal: abort });
      document.addEventListener('visibilitychange', syncAnimation, { signal: abort });

      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      context.registerCleanup(() => observer.disconnect(), 'Gravity Garden canvas resize observer');
      resize();
      reset();
      updateCount();
      syncAnimation();

      return {
        pause() {
          hostPaused = true;
          syncAnimation();
        },
        resume() {
          hostPaused = false;
          syncAnimation();
        },
        dispose() {
          disposed = true;
          cancelFrame();
          dragging = null;
          bodies = [];
          burns = [];
          gridCanvas = null;
        },
      };
    },
  };
}
