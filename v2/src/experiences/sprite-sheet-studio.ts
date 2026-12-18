import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';

export type SpriteBody = 'orb' | 'bot' | 'moth' | 'blob' | 'mask' | 'bird';
export type SpriteMotion = 'walk' | 'hover' | 'bounce' | 'glitch' | 'blink';
export type SpritePalette = 'mineral' | 'signal' | 'bruise' | 'dusk' | 'ultraviolet' | 'toxic' | 'infrared' | 'archive' | 'abyss' | 'candy' | 'oxidized' | 'lunar' | 'fever' | 'sediment';

export interface SpriteSettings {
  body: SpriteBody;
  motion: SpriteMotion;
  palette: SpritePalette;
  frames: number;
  speed: number;
  detail: number;
}

export const SPRITE_PALETTES: Readonly<Record<SpritePalette, readonly [string, string, string, string]>> = Object.freeze({
  mineral: ['#b8c5bd', '#e6d5aa', '#627c83', '#283a43'],
  signal: ['#e8e7c9', '#ff6f52', '#d6ff69', '#34493e'],
  bruise: ['#a78dba', '#e0b2a1', '#5c4a78', '#25243d'],
  dusk: ['#c5a18e', '#e5c4a0', '#7a708d', '#39435e'],
  ultraviolet: ['#c7a6ff', '#ed7bf4', '#78dded', '#42326e'],
  toxic: ['#b9ed62', '#e9e9a1', '#66a77c', '#243e35'],
  infrared: ['#ffb178', '#ff5d53', '#f4d36a', '#6a3148'],
  archive: ['#d3c7a8', '#ede2ca', '#9c967c', '#4b5148'],
  abyss: ['#8bb5c3', '#b6d8d1', '#4a718c', '#202f49'],
  candy: ['#f5b8d5', '#f4edab', '#9f9af4', '#4c4a75'],
  oxidized: ['#c2b18a', '#7bb7a6', '#b56e4d', '#354c4a'],
  lunar: ['#dfe5e7', '#a8bbce', '#73869c', '#303c51'],
  fever: ['#f2bd66', '#ee6e72', '#b7d36b', '#553b48'],
  sediment: ['#d0b38b', '#a77f68', '#879477', '#464c44'],
});

const BODIES: readonly SpriteBody[] = ['orb', 'bot', 'moth', 'blob', 'mask', 'bird'];
const MOTIONS: readonly SpriteMotion[] = ['walk', 'hover', 'bounce', 'glitch', 'blink'];
const PALETTE_NAMES = Object.keys(SPRITE_PALETTES) as SpritePalette[];

export const DEFAULT_SPRITE_SETTINGS: Readonly<SpriteSettings> = Object.freeze({
  body: 'orb', motion: 'walk', palette: 'mineral', frames: 8, speed: 8, detail: 65,
});

export function normalizeSpriteSettings(input: Partial<SpriteSettings> = {}): SpriteSettings {
  const numeric = (value: unknown, fallback: number, min: number, max: number) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback;
  };
  return {
    body: BODIES.includes(input.body as SpriteBody) ? input.body as SpriteBody : DEFAULT_SPRITE_SETTINGS.body,
    motion: MOTIONS.includes(input.motion as SpriteMotion) ? input.motion as SpriteMotion : DEFAULT_SPRITE_SETTINGS.motion,
    palette: PALETTE_NAMES.includes(input.palette as SpritePalette) ? input.palette as SpritePalette : DEFAULT_SPRITE_SETTINGS.palette,
    frames: numeric(input.frames, DEFAULT_SPRITE_SETTINGS.frames, 4, 12),
    speed: numeric(input.speed, DEFAULT_SPRITE_SETTINGS.speed, 2, 18),
    detail: numeric(input.detail, DEFAULT_SPRITE_SETTINGS.detail, 0, 100),
  };
}

export function spriteCssSnippet(settingsInput: Partial<SpriteSettings> = {}): string {
  const settings = normalizeSpriteSettings(settingsInput);
  const duration = (settings.frames / settings.speed).toFixed(2);
  return '.sprite {\n'
    + '  width: 128px;\n  height: 128px;\n'
    + '  background-image: url("sprite-sheet.png");\n'
    + '  background-size: ' + (settings.frames * 100) + '% 100%;\n'
    + '  animation: sprite-loop ' + duration + 's steps(' + settings.frames + ') infinite;\n'
    + '}\n\n@keyframes sprite-loop {\n  to { background-position: 100% 0; }\n}';
}

export function spriteFrameLabel(frame: number, frameCount: number): string {
  const count = normalizeSpriteSettings({ frames: frameCount }).frames;
  const index = Math.min(count - 1, Math.max(0, Math.floor(Number.isFinite(frame) ? frame : 0)));
  return 'FRAME ' + String(index + 1).padStart(2, '0') + ' / ' + String(count).padStart(2, '0');
}

export function drawSpriteFrame(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  settingsInput: Partial<SpriteSettings>,
  frame: number,
  transparent = false,
): void {
  const settings = normalizeSpriteSettings(settingsInput);
  const w = Math.max(1, width), h = Math.max(1, height);
  const index = ((Math.floor(frame) % settings.frames) + settings.frames) % settings.frames;
  const phase = (index / settings.frames) * Math.PI * 2;
  const colors = SPRITE_PALETTES[settings.palette];
  const size = Math.min(w, h) * 0.255;
  const walking = settings.motion === 'walk';
  const jitter = settings.motion === 'glitch' && index % 4 === 0 ? Math.sin(index * 19.7) * size * 0.045 : 0;
  const x = w / 2 + Math.sin(phase) * (walking ? w * 0.035 : settings.motion === 'glitch' ? jitter : w * 0.012);
  const y = h * 0.53 + (
    settings.motion === 'bounce' ? -Math.abs(Math.sin(phase)) * h * 0.12
      : settings.motion === 'hover' ? Math.sin(phase) * h * 0.045
        : walking ? -Math.abs(Math.sin(phase)) * h * 0.035 : 0
  );

  context.clearRect(0, 0, w, h);
  if (!transparent) {
    context.fillStyle = '#10141b';
    context.fillRect(0, 0, w, h);
    context.save();
    context.strokeStyle = '#ffffff0a';
    context.lineWidth = Math.max(1, w / 900);
    const step = Math.max(24, Math.round(Math.min(w, h) / 10));
    for (let gx = step; gx < w; gx += step) {
      context.beginPath(); context.moveTo(gx, 0); context.lineTo(gx, h); context.stroke();
    }
    for (let gy = step; gy < h; gy += step) {
      context.beginPath(); context.moveTo(0, gy); context.lineTo(w, gy); context.stroke();
    }
    context.restore();
    context.fillStyle = '#ffffff16';
    context.beginPath(); context.ellipse(w / 2, h * 0.84, size * 1.1, size * 0.13, 0, 0, Math.PI * 2); context.fill();
  }

  context.save();
  context.translate(x, y);
  context.fillStyle = colors[0];
  context.strokeStyle = colors[3];
  context.lineWidth = Math.max(1.5, size * 0.035);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.beginPath();
  if (settings.body === 'orb') {
    context.ellipse(0, 0, size * 0.62, size * 0.72, 0, 0, Math.PI * 2);
  } else if (settings.body === 'bot') {
    const left = -size * 0.62, top = -size * 0.62, right = size * 0.62, bottom = size * 0.58, radius = size * 0.16;
    context.moveTo(left + radius, top); context.lineTo(right - radius, top); context.quadraticCurveTo(right, top, right, top + radius);
    context.lineTo(right, bottom - radius); context.quadraticCurveTo(right, bottom, right - radius, bottom);
    context.lineTo(left + radius, bottom); context.quadraticCurveTo(left, bottom, left, bottom - radius);
    context.lineTo(left, top + radius); context.quadraticCurveTo(left, top, left + radius, top);
  } else if (settings.body === 'moth') {
    context.ellipse(-size * 0.55, 0, size * 0.5, size * 0.8, -0.45, 0, Math.PI * 2);
    context.ellipse(size * 0.55, 0, size * 0.5, size * 0.8, 0.45, 0, Math.PI * 2);
    context.ellipse(0, 0, size * 0.22, size * 0.65, 0, 0, Math.PI * 2);
  } else if (settings.body === 'bird') {
    context.ellipse(0, 0, size * 0.7, size * 0.48, -0.15, 0, Math.PI * 2);
    context.moveTo(size * 0.3, -size * 0.1); context.lineTo(size * 0.88, -size * 0.25); context.lineTo(size * 0.45, size * 0.15);
  } else if (settings.body === 'mask') {
    context.moveTo(0, -size * 0.75); context.quadraticCurveTo(size * 0.8, -size * 0.55, size * 0.62, size * 0.35);
    context.lineTo(0, size * 0.7); context.lineTo(-size * 0.62, size * 0.35);
    context.quadraticCurveTo(-size * 0.8, -size * 0.55, 0, -size * 0.75);
  } else {
    context.moveTo(-size * 0.7, -size * 0.15);
    context.bezierCurveTo(-size, -size, -size * 0.4, size, 0, size * 0.6);
    context.bezierCurveTo(size * 0.8, size * 0.8, size * 0.95, -size * 0.45, size * 0.2, -size * 0.55);
    context.closePath();
  }
  context.fill(); context.stroke();

  if (settings.body === 'moth') {
    context.strokeStyle = colors[1]; context.lineWidth = Math.max(1, size * 0.025);
    context.beginPath(); context.moveTo(0, -size * 0.48); context.lineTo(-size * 0.15, -size * 0.86);
    context.moveTo(0, -size * 0.48); context.lineTo(size * 0.15, -size * 0.86); context.stroke();
  }
  context.fillStyle = colors[2];
  const blink = settings.motion === 'blink' && (index === 0 || index === settings.frames - 1);
  for (const eyeX of [-size * 0.22, size * 0.22]) {
    context.beginPath(); context.ellipse(eyeX, -size * 0.1, size * 0.055, blink ? Math.max(0.7, size * 0.008) : size * 0.095, 0, 0, Math.PI * 2); context.fill();
  }
  context.strokeStyle = colors[1]; context.lineWidth = Math.max(1.5, size * 0.045);
  context.beginPath(); context.moveTo(-size * 0.18, size * 0.26);
  context.quadraticCurveTo(0, size * (0.25 + (walking ? Math.sin(phase) * 0.08 : 0)), size * 0.18, size * 0.26); context.stroke();

  const detailCount = Math.floor(settings.detail / 100 * 8);
  for (let i = 0; i < detailCount; i += 1) {
    const angle = i * 2.4 + index * 0.2;
    context.fillStyle = colors[(i + 1) % colors.length] ?? colors[0];
    context.beginPath(); context.arc(Math.cos(angle) * size * 0.42, Math.sin(angle) * size * 0.45, size * (0.02 + settings.detail / 100 * 0.018), 0, Math.PI * 2); context.fill();
  }
  if (walking) {
    context.strokeStyle = colors[3]; context.lineWidth = size * 0.11;
    context.beginPath(); context.moveTo(-size * 0.2, size * 0.5); context.lineTo(-size * 0.26 + Math.sin(phase) * size * 0.16, size * 0.95);
    context.moveTo(size * 0.2, size * 0.5); context.lineTo(size * 0.26 - Math.sin(phase) * size * 0.16, size * 0.95); context.stroke();
  }
  if (settings.motion === 'glitch' && index % 4 === 0) {
    context.fillStyle = colors[2]; context.globalAlpha = 0.8;
    context.fillRect(-size * 0.9, Math.sin(index * 9.1) * size * 0.42, size * 1.8, size * 0.07);
    context.globalAlpha = 1;
  }
  context.restore();
}

export const SPRITE_SHEET_STUDIO_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'sprite-sheet-studio',
  title: 'Sprite Sheet Studio',
  summary: 'Design a tiny character, preview its movement, and export a transparent sprite sheet plus a ready-to-use CSS loop.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'creative-workspaces',
  entry: 'sprite-sheet-studio',
  routeAliases: ['sprite-sheet-studio', 'original.html#curioid=sprite-sheet-studio'],
  capabilities: ['graphics', 'clipboard'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'sprite-sheet-studio',
    namespace: 'sprite-sheet-studio/session',
    schemaVersion: 1,
    migrationIds: [] as const,
  },
  nestedModeIds: [] as const,
});

export function createSpriteSheetStudioModule(): ExperienceModule {
  return {
    mount(context: ExperienceContext) {
      const root = context.root;
      const canvas = root.querySelector<HTMLCanvasElement>('[data-sprite-preview]');
      const frameOut = root.querySelector<HTMLElement>('[data-sprite-frame]');
      const status = root.querySelector<HTMLElement>('[data-sprite-status]');
      const cssOut = root.querySelector<HTMLTextAreaElement>('[data-sprite-css]');
      const bodySelect = root.querySelector<HTMLSelectElement>('[data-sprite-body]');
      const motionSelect = root.querySelector<HTMLSelectElement>('[data-sprite-motion]');
      const paletteSelect = root.querySelector<HTMLSelectElement>('[data-sprite-palette]');
      const framesInput = root.querySelector<HTMLInputElement>('[data-sprite-frames]');
      const speedInput = root.querySelector<HTMLInputElement>('[data-sprite-speed]');
      const detailInput = root.querySelector<HTMLInputElement>('[data-sprite-detail]');
      const framesValue = root.querySelector<HTMLOutputElement>('[data-sprite-frames-value]');
      const speedValue = root.querySelector<HTMLOutputElement>('[data-sprite-speed-value]');
      const detailValue = root.querySelector<HTMLOutputElement>('[data-sprite-detail-value]');
      const playButton = root.querySelector<HTMLButtonElement>('[data-sprite-play]');
      const previousButton = root.querySelector<HTMLButtonElement>('[data-sprite-previous]');
      const nextButton = root.querySelector<HTMLButtonElement>('[data-sprite-next]');
      const randomButton = root.querySelector<HTMLButtonElement>('[data-sprite-random]');
      const exportButton = root.querySelector<HTMLButtonElement>('[data-sprite-export]');
      const copyButton = root.querySelector<HTMLButtonElement>('[data-sprite-copy]');
      const settings = () => normalizeSpriteSettings({
        body: bodySelect?.value as SpriteBody,
        motion: motionSelect?.value as SpriteMotion,
        palette: paletteSelect?.value as SpritePalette,
        frames: Number(framesInput?.value),
        speed: Number(speedInput?.value),
        detail: Number(detailInput?.value),
      });
      if (!canvas || !frameOut || !status || !cssOut || !bodySelect || !motionSelect || !paletteSelect
        || !framesInput || !speedInput || !detailInput || !framesValue || !speedValue || !detailValue || !playButton || !previousButton || !nextButton
        || !randomButton || !exportButton || !copyButton) {
        throw new Error('Sprite Sheet Studio is missing a required interface element.');
      }
      const drawContext = canvas.getContext('2d');
      if (!drawContext) throw new Error('Sprite Sheet Studio could not create its preview canvas.');
      const listeners = new AbortController();
      let frame = 0, playing = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      let animationFrame = 0, lastTick = 0, disposed = false, lifecyclePaused = false;
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
      const setStatus = (message: string, tone: 'normal' | 'good' | 'bad' = 'normal') => {
        status.textContent = message; status.dataset.tone = tone;
      };
      const updatePlayButton = () => {
        playButton.textContent = playing ? 'Ⅱ Pause' : '▶ Play';
        playButton.setAttribute('aria-pressed', String(playing));
        playButton.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
      };
      const render = () => {
        if (disposed) return;
        const current = settings();
        framesValue.value = String(current.frames); speedValue.value = current.speed + ' FPS'; detailValue.value = current.detail + '%';
        frame %= current.frames;
        drawSpriteFrame(drawContext, canvas.width, canvas.height, current, frame, false);
        frameOut.textContent = spriteFrameLabel(frame, current.frames);
        canvas.dataset.frame = String(frame + 1);
        canvas.dataset.frameCount = String(current.frames);
        cssOut.value = spriteCssSnippet(current);
        previousButton.disabled = frame === 0;
        nextButton.disabled = frame === current.frames - 1;
      };
      const stopAnimation = () => {
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
      };
      const animate = (now: number) => {
        if (disposed || lifecyclePaused || !playing || document.hidden || reducedMotion) { animationFrame = 0; return; }
        const current = settings();
        if (now - lastTick >= 1000 / current.speed) {
          frame = (frame + 1) % current.frames;
          lastTick = now;
          render();
        }
        animationFrame = window.requestAnimationFrame(animate);
      };
      const startAnimation = () => {
        if (disposed || lifecyclePaused || !playing || document.hidden || reducedMotion || animationFrame) return;
        lastTick = performance.now();
        animationFrame = window.requestAnimationFrame(animate);
      };
      const downloadBlob = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = filename; link.hidden = true;
        document.body.append(link); link.click(); link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      };
      const exportSheet = async () => {
        exportButton.disabled = true;
        try {
          const current = settings(), size = 128;
          const sheet = document.createElement('canvas');
          sheet.width = size * current.frames; sheet.height = size;
          const sheetContext = sheet.getContext('2d');
          if (!sheetContext) throw new Error('The export canvas is unavailable.');
          for (let index = 0; index < current.frames; index += 1) {
            sheetContext.save(); sheetContext.translate(index * size, 0);
            drawSpriteFrame(sheetContext, size, size, current, index, true);
            sheetContext.restore();
          }
          const blob = await new Promise<Blob>((resolve, reject) => {
            sheet.toBlob((value) => value ? resolve(value) : reject(new Error('PNG encoding failed.')), 'image/png');
          });
          downloadBlob(blob, 'sprite-sheet.png');
          setStatus('Exported ' + current.frames + ' transparent frames as a PNG sprite sheet.', 'good');
        } catch (error) {
          setStatus('Export failed: ' + String(error instanceof Error ? error.message : error), 'bad');
        } finally {
          if (!disposed) exportButton.disabled = false;
        }
      };
      const copyCss = async () => {
        try {
          if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
          await navigator.clipboard.writeText(cssOut.value);
          setStatus('CSS animation snippet copied. Keep sprite-sheet.png beside your project file.', 'good');
        } catch {
          cssOut.focus(); cssOut.select();
          setStatus('The CSS is selected below. Copy it with Ctrl+C or Command+C.', 'normal');
        }
      };
      const applySettings = () => { frame = 0; render(); };
      const pick = <T,>(items: readonly T[]): T => {
        const selected = items[Math.floor(Math.random() * items.length)];
        if (selected === undefined) throw new Error('Cannot remix an empty choice list.');
        return selected;
      };
      const onSettingsChange = () => { applySettings(); };
      [bodySelect, motionSelect, paletteSelect].forEach((control) => control.addEventListener('change', onSettingsChange, { signal: listeners.signal }));
      [framesInput, speedInput, detailInput].forEach((control) => control.addEventListener('input', onSettingsChange, { signal: listeners.signal }));
      playButton.addEventListener('click', () => {
        if (reducedMotion) { setStatus('Reduced motion is enabled. Use the frame buttons to inspect the animation.', 'normal'); return; }
        playing = !playing; updatePlayButton();
        if (playing) startAnimation(); else stopAnimation();
      }, { signal: listeners.signal });
      previousButton.addEventListener('click', () => { playing = false; stopAnimation(); frame = (frame - 1 + settings().frames) % settings().frames; updatePlayButton(); render(); }, { signal: listeners.signal });
      nextButton.addEventListener('click', () => { playing = false; stopAnimation(); frame = (frame + 1) % settings().frames; updatePlayButton(); render(); }, { signal: listeners.signal });
      randomButton.addEventListener('click', () => {
        bodySelect.value = pick(BODIES);
        motionSelect.value = pick(MOTIONS);
        paletteSelect.value = pick(PALETTE_NAMES);
        detailInput.value = String(25 + Math.floor(Math.random() * 76));
        applySettings();
        setStatus('A new character has been remixed. Change its shape, movement or palette to refine it.', 'good');
      }, { signal: listeners.signal });
      exportButton.addEventListener('click', () => { void exportSheet(); }, { signal: listeners.signal });
      copyButton.addEventListener('click', () => { void copyCss(); }, { signal: listeners.signal });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopAnimation(); else startAnimation();
      }, { signal: listeners.signal });
      context.signal.addEventListener('abort', () => listeners.abort(), { once: true });
      context.registerCleanup(() => {
        disposed = true; playing = false; stopAnimation(); listeners.abort();
      }, 'sprite-sheet-animation-and-controls');
      root.dataset.spriteReady = 'true';
      render(); updatePlayButton();
      if (playing && !reducedMotion) startAnimation();
      return {
        pause() { lifecyclePaused = true; stopAnimation(); },
        resume() { lifecyclePaused = false; startAnimation(); },
        dispose() { disposed = true; playing = false; lifecyclePaused = true; stopAnimation(); listeners.abort(); delete root.dataset.spriteReady; },
      };
    },
  };
}
