import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';

export const DARK_LOOPER_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'dark-looper',
  title: 'D4RK L00P3R',
  summary: 'A dark, browser-native 16-step groove box with twelve customizable sound pads, live synthesis, tempo control, overdubbing and local recording.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'listen',
  entry: 'dark-looper',
  routeAliases: ['music-audio-apps.html#studio-looper'],
  capabilities: ['audio'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'dark-looper',
    namespace: 'dark-looper/session',
    schemaVersion: 1,
    migrationIds: [] as const,
  },
  nestedModeIds: [] as const,
});

export function createDarkLooperModule(): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      if (!root.querySelector<HTMLElement>('#studio-looper')
        || !root.querySelector<HTMLElement>('#padsGrid')
        || !root.querySelector<HTMLButtonElement>('#loopToggle')) {
        throw new Error('D4RK L00P3R is missing part of its sequencer interface.');
      }
      const script = document.createElement('script');
      script.src = '/curioid/dark-looper-app.js';
      script.async = false;
      script.dataset.curioidExperience = 'dark-looper';
      let disposed = false;
      let settled = false;
      const dispose = () => {
        if (disposed) return;
        disposed = true;
        delete root.dataset.darkLooperReady;
        window.dispatchEvent(new Event('curioid-app-dispose'));
        script.remove();
      };
      context.registerCleanup(dispose, 'dark-looper-audio-engine-and-recording');

      await new Promise<void>((resolve, reject) => {
        const finish = () => {
          script.removeEventListener('load', onLoad);
          script.removeEventListener('error', onError);
          context.signal.removeEventListener('abort', onAbort);
        };
        const onLoad = () => {
          if (settled) return;
          settled = true;
          finish();
          if (disposed || context.signal.aborted) {
            reject(new Error('D4RK L00P3R was disposed while its audio engine was loading.'));
            return;
          }
          root.dataset.darkLooperReady = 'true';
          resolve();
        };
        const onError = () => {
          if (settled) return;
          settled = true;
          finish();
          reject(new Error('The local D4RK L00P3R audio engine could not be loaded.'));
        };
        const onAbort = () => {
          if (settled) return;
          settled = true;
          finish();
          dispose();
          reject(new Error('D4RK L00P3R was closed before its audio engine became ready.'));
        };
        script.addEventListener('load', onLoad, { once: true });
        script.addEventListener('error', onError, { once: true });
        context.signal.addEventListener('abort', onAbort, { once: true });
        if (context.signal.aborted) onAbort();
        else root.append(script);
      }).catch((error: unknown) => {
        dispose();
        throw error;
      });

      return {
        pause() {
          const context = (window as Window & { __curioidDarkLooperAudio?: AudioContext }).__curioidDarkLooperAudio;
          void context?.suspend().catch(() => {});
        },
        resume() {
          const context = (window as Window & { __curioidDarkLooperAudio?: AudioContext }).__curioidDarkLooperAudio;
          if (context?.state === 'suspended') void context.resume().catch(() => {});
        },
        dispose,
      };
    },
  };
}
