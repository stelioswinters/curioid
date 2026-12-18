import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';

type Point = { x: number; y: number };
type TraceColor = 'mineral' | 'signal' | 'violet' | 'mono';

const MAX_PENDULUMS = 36;
const PALETTES: Record<TraceColor, readonly string[]> = {
  mineral: ['#d6ff69', '#baa7ff', '#85e6da', '#f0d7a8'],
  signal: ['#d6ff69', '#ff9cba', '#65d4ff'],
  violet: ['#baa7ff', '#9f8dc7', '#e6b8d7'],
  mono: ['#e8e6df'],
};

export const PENDULUM_CHOIR_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'pendulum-choir',
  title: 'Pendulum Choir',
  summary: 'A field of pendulums that begins together, then slowly loses agreement. Shape the motion and export its trace.',
  version: '2.0.0',
  coreApiVersion: '2.0',
  category: 'web-experiments',
  entry: 'pendulum-choir',
  routeAliases: ['pendulum-choir', 'original.html#curioid=pendulum-choir'],
  capabilities: ['graphics'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'pendulum-choir',
    namespace: 'pendulum-choir/session',
    schemaVersion: 1,
    migrationIds: [] as const,
  },
  nestedModeIds: [] as const,
});

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createPendulumChoirModule(): ExperienceModule {
  return {
    mount(context: ExperienceContext) {
      const root = context.root;
      const need = <T extends HTMLElement>(selector: string): T => {
        const node = root.querySelector<T>(selector);
        if (!node) throw new Error('Pendulum Choir is missing ' + selector + '.');
        return node;
      };

      const canvas = need<HTMLCanvasElement>('[data-pendulum-canvas]');
      const fieldState = need<HTMLElement>('[data-pendulum-field-state]');
      const message = need<HTMLElement>('[data-pendulum-message]');
      const phaseReadout = need<HTMLElement>('[data-pendulum-phase]');
      const pauseButton = need<HTMLButtonElement>('[data-pendulum-action="pause"]');
      const resetButton = need<HTMLButtonElement>('[data-pendulum-action="reset"]');
      const exportButton = need<HTMLButtonElement>('[data-pendulum-action="export"]');
      const countInput = need<HTMLInputElement>('[data-pendulum-range="count"]');
      const tempoInput = need<HTMLInputElement>('[data-pendulum-range="tempo"]');
      const driftInput = need<HTMLInputElement>('[data-pendulum-range="drift"]');
      const couplingInput = need<HTMLInputElement>('[data-pendulum-range="coupling"]');
      const trailInput = need<HTMLInputElement>('[data-pendulum-range="trail"]');
      const colorInput = need<HTMLSelectElement>('[data-pendulum-color]');
      const countValue = need<HTMLOutputElement>('[data-pendulum-value="count"]');
      const tempoValue = need<HTMLOutputElement>('[data-pendulum-value="tempo"]');
      const driftValue = need<HTMLOutputElement>('[data-pendulum-value="drift"]');
      const couplingValue = need<HTMLOutputElement>('[data-pendulum-value="coupling"]');
      const trailValue = need<HTMLOutputElement>('[data-pendulum-value="trail"]');
      const context2d = canvas.getContext('2d', { alpha: false });
      if (!context2d) throw new Error('Pendulum Choir could not create its canvas context.');

      let manualPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let hostPaused = false;
      let disposed = false;
      let frameId = 0;
      let lastFrameAt = 0;
      let elapsed = 0;
      let frameCount = 0;
      let width = 1;
      let height = 1;
      let pixelRatio = 1;
      let count = clamp(Number(countInput.value), 5, MAX_PENDULUMS);
      let tempo = clamp(Number(tempoInput.value), 10, 100) / 100;
      let drift = clamp(Number(driftInput.value), 0, 100) / 100;
      let coupling = clamp(Number(couplingInput.value), 0, 100) / 100;
      let trail = clamp(Number(trailInput.value), 0, 100) / 100;
      let traceColor = colorInput.value as TraceColor;
      const traces: Point[][] = Array.from({ length: MAX_PENDULUMS }, () => []);
      const abort = context.signal;

      const isPaused = () => manualPaused || hostPaused || document.hidden;

      const updateState = () => {
        const paused = isPaused();
        fieldState.textContent = manualPaused ? 'FIELD HELD' : hostPaused || document.hidden ? 'FIELD SUSPENDED' : 'FIELD ACTIVE';
        pauseButton.textContent = manualPaused ? 'Resume field' : 'Pause field';
        pauseButton.setAttribute('aria-pressed', String(manualPaused));
        canvas.setAttribute('aria-label', `Pendulum field. ${count} pendulums. ${paused ? 'Motion is paused.' : 'Motion is active.'} Use the controls to shape the oscillation.`);
      };

      const paint = () => {
        context2d.fillStyle = '#10131a';
        context2d.fillRect(0, 0, width, height);
        const spacing = width / (count + 1);
        const length = Math.min(height * 0.67, 180);
        const colors = PALETTES[traceColor] ?? PALETTES.mineral;

        context2d.strokeStyle = 'rgba(255,255,255,.1)';
        context2d.lineWidth = 1;
        context2d.beginPath();
        context2d.moveTo(0, 30);
        context2d.lineTo(width, 30);
        context2d.stroke();

        let tracePoints = 0;
        for (let index = 0; index < count; index += 1) {
          const base = index * 0.29;
          const phaseDrift = Math.sin(index * 1.37) * drift * 1.4;
          const angle = Math.sin(
            elapsed * (0.55 + tempo * 2.8)
              + base
              + phaseDrift
              + Math.sin(elapsed * 0.21 + index * 0.17) * coupling,
          ) * (0.22 + drift * 0.58);
          const x = (index + 1) * spacing;
          const y = 42;
          const bobX = x + Math.sin(angle) * length;
          const bobY = y + Math.cos(angle) * length;
          const points = traces[index] ?? [];
          const color = colors[index % colors.length] ?? '#d6ff69';

          if (!isPaused() && trail > 0) {
            points.push({ x: bobX, y: bobY });
            const maxPoints = Math.round(8 + trail * 1.5);
            while (points.length > maxPoints) points.shift();
          } else if (trail === 0) {
            points.length = 0;
          }

          tracePoints += points.length;
          if (points.length > 1) {
            context2d.beginPath();
            points.forEach((point, pointIndex) => {
              if (pointIndex === 0) context2d.moveTo(point.x, point.y);
              else context2d.lineTo(point.x, point.y);
            });
            context2d.strokeStyle = color + '88';
            context2d.lineWidth = 1.4;
            context2d.stroke();
          }

          context2d.strokeStyle = '#8e8a9a';
          context2d.lineWidth = 1.3;
          context2d.beginPath();
          context2d.moveTo(x, y);
          context2d.lineTo(bobX, bobY);
          context2d.stroke();

          context2d.fillStyle = '#d6ff69';
          context2d.beginPath();
          context2d.arc(x, y, 2.2, 0, Math.PI * 2);
          context2d.fill();

          context2d.fillStyle = color;
          context2d.beginPath();
          context2d.arc(bobX, bobY, Math.max(3, 5 + (index % 4)), 0, Math.PI * 2);
          context2d.fill();
          context2d.strokeStyle = '#ffffff88';
          context2d.stroke();
        }

        frameCount += 1;
        canvas.dataset.frameCount = String(frameCount);
        canvas.dataset.pendulumCount = String(count);
        canvas.dataset.tracePoints = String(tracePoints);
        canvas.dataset.elapsed = elapsed.toFixed(3);
        const phaseStatus = drift > 0.7 ? 'PHASES DISAGREE' : 'IN AGREEMENT';
        phaseReadout.textContent = manualPaused ? 'FIELD HELD' : phaseStatus;
      };

      const draw = () => {
        if (disposed) return;
        paint();
        updateState();
      };

      const cancelFrame = () => {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
      };

      const schedule = () => {
        if (disposed || isPaused() || frameId) return;
        lastFrameAt = 0;
        frameId = requestAnimationFrame(tick);
      };

      const tick = (now: number) => {
        frameId = 0;
        if (disposed || isPaused()) return;
        const delta = lastFrameAt ? clamp((now - lastFrameAt) / 1000, 0, 0.05) : 1 / 60;
        lastFrameAt = now;
        elapsed += delta;
        draw();
        frameId = requestAnimationFrame(tick);
      };

      const syncAnimation = () => {
        cancelFrame();
        lastFrameAt = 0;
        draw();
        if (!isPaused()) schedule();
      };

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        context2d.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        draw();
      };

      const updateRange = (input: HTMLInputElement, output: HTMLOutputElement, value: number, suffix: string) => {
        input.value = String(value);
        output.value = `${value}${suffix}`;
        output.textContent = `${value}${suffix}`;
      };

      const onRange = (input: HTMLInputElement, output: HTMLOutputElement, apply: (value: number) => void, suffix: string) => {
        const update = () => {
          const value = Number(input.value);
          output.value = `${value}${suffix}`;
          output.textContent = `${value}${suffix}`;
          apply(value);
          draw();
        };
        input.addEventListener('input', update, { signal: abort });
        update();
      };

      const exportTrace = () => {
        const finish = (blob: Blob | null) => {
          if (!blob) {
            message.textContent = 'This browser could not export the trace image.';
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'curioid-pendulum-choir.png';
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          message.textContent = 'Trace exported as a PNG image.';
        };
        if (typeof canvas.toBlob === 'function') canvas.toBlob(finish, 'image/png');
        else {
          try {
            const data = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            link.href = data;
            link.download = 'curioid-pendulum-choir.png';
            link.click();
            message.textContent = 'Trace exported as a PNG image.';
          } catch {
            message.textContent = 'This browser could not export the trace image.';
          }
        }
      };

      onRange(countInput, countValue, value => {
        count = clamp(Math.round(value), 5, MAX_PENDULUMS);
        if (countInput.value !== String(count)) countInput.value = String(count);
      }, '');
      onRange(tempoInput, tempoValue, value => { tempo = clamp(value, 10, 100) / 100; }, '%');
      onRange(driftInput, driftValue, value => { drift = clamp(value, 0, 100) / 100; }, '%');
      onRange(couplingInput, couplingValue, value => { coupling = clamp(value, 0, 100) / 100; }, '%');
      onRange(trailInput, trailValue, value => { trail = clamp(value, 0, 100) / 100; }, '%');

      pauseButton.addEventListener('click', () => {
        manualPaused = !manualPaused;
        message.textContent = manualPaused ? 'The field is holding its current phase.' : 'The field is moving again.';
        syncAnimation();
      }, { signal: abort });
      resetButton.addEventListener('click', () => {
        elapsed = 0;
        traces.forEach(points => { points.length = 0; });
        message.textContent = 'The phase has been reset. All pendulums start together again.';
        syncAnimation();
      }, { signal: abort });
      exportButton.addEventListener('click', exportTrace, { signal: abort });
      colorInput.addEventListener('change', () => {
        traceColor = (colorInput.value in PALETTES ? colorInput.value : 'mineral') as TraceColor;
        draw();
      }, { signal: abort });

      canvas.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.code === 'Space') {
          event.preventDefault();
          manualPaused = !manualPaused;
          message.textContent = manualPaused ? 'The field is holding its current phase.' : 'The field is moving again.';
          syncAnimation();
        } else if (event.key.toLowerCase() === 'r') {
          event.preventDefault();
          elapsed = 0;
          traces.forEach(points => { points.length = 0; });
          message.textContent = 'The phase has been reset.';
          syncAnimation();
        }
      }, { signal: abort });

      document.addEventListener('visibilitychange', syncAnimation, { signal: abort });
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      context.registerCleanup(() => observer.disconnect(), 'Pendulum Choir canvas resize observer');
      context.registerCleanup(() => {
        disposed = true;
        cancelFrame();
        traces.forEach(points => { points.length = 0; });
      }, 'Pendulum Choir animation and trace cleanup');

      updateRange(countInput, countValue, count, '');
      updateRange(tempoInput, tempoValue, Math.round(tempo * 100), '%');
      updateRange(driftInput, driftValue, Math.round(drift * 100), '%');
      updateRange(couplingInput, couplingValue, Math.round(coupling * 100), '%');
      updateRange(trailInput, trailValue, Math.round(trail * 100), '%');
      resize();
      updateState();
      message.textContent = manualPaused
        ? 'Reduced motion is enabled, so the field starts paused. You can resume it at any time.'
        : 'Watch the row settle into its own rhythm. Small phase differences accumulate over time.';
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
          traces.forEach(points => { points.length = 0; });
        },
      };
    },
  };
}