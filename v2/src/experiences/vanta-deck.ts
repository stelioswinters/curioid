import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';

export const VANTA_DECK_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'vanta-deck',
  title: 'VANTA DECK',
  summary: 'Private browser, device, graphics, security-context, display and keyboard diagnostics.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'creative-workspaces',
  entry: 'vanta-deck',
  routeAliases: ['applications-tools-apps.html#vanta-deck'],
  capabilities: ['graphics', 'clipboard'] as const,
  presentations: ['standalone', 'mobile-compact'] as const,
  storage: {
    owner: 'vanta-deck',
    namespace: 'vanta-deck/session',
    schemaVersion: 1,
    migrationIds: [] as const,
  },
  nestedModeIds: [] as const,
});

export function createVantaDeckModule(): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      if (!root.querySelector<HTMLElement>('#zt-app')) {
        throw new Error('VANTA DECK is missing its original diagnostic interface.');
      }
      const script = document.createElement('script');
      script.src = '/curioid/vanta-deck-app.js';
      script.async = true;
      script.dataset.curioidExperience = 'vanta-deck';
      let disposed = false;
      let settled = false;
      let rejectLoading: ((reason?: unknown) => void) | undefined;

      const dispose = () => {
        if (disposed) return;
        disposed = true;
        delete root.dataset.vantaDeckReady;
        window.dispatchEvent(new Event('curioid-app-dispose'));
        script.remove();
      };
      context.registerCleanup(dispose, 'vanta-deck-diagnostic-script-and-listeners');

      const loading = new Promise<void>((resolve, reject) => {
        rejectLoading = reject;
        const finish = () => {
          script.removeEventListener('load', onLoad);
          script.removeEventListener('error', onError);
          context.signal.removeEventListener('abort', onAbort);
        };
        const onLoad = () => {
          if (settled) return;
          settled = true;
          finish();
          if (context.signal.aborted || disposed) {
            reject(new Error('VANTA DECK was disposed while its diagnostic engine was loading.'));
          } else {
            root.dataset.vantaDeckReady = 'true';
            resolve();
          }
        };
        const onError = () => {
          if (settled) return;
          settled = true;
          finish();
          reject(new Error('The local VANTA DECK diagnostic engine could not be loaded.'));
        };
        const onAbort = () => {
          if (settled) return;
          settled = true;
          finish();
          dispose();
          reject(new Error('VANTA DECK was disposed before its diagnostic engine became ready.'));
        };
        script.addEventListener('load', onLoad, { once: true });
        script.addEventListener('error', onError, { once: true });
        context.signal.addEventListener('abort', onAbort, { once: true });
        if (context.signal.aborted) {
          onAbort();
          return;
        }
        root.append(script);
      });

      try {
        await loading;
      } catch (error) {
        dispose();
        throw error;
      }

      return {
        pause() {},
        resume() {},
        dispose() {
          if (!settled) rejectLoading?.(new Error('VANTA DECK was disposed before loading completed.'));
          dispose();
        },
      };
    },
  };
}
