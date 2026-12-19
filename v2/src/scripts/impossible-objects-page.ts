import { ExperienceHost } from '../lib/app-host';
import { createImpossibleObjectsModule, IMPOSSIBLE_OBJECTS_MANIFEST } from '../experiences/impossible-objects';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  void host.mount(
    IMPOSSIBLE_OBJECTS_MANIFEST,
    root,
    createImpossibleObjectsModule(),
    'standalone',
    href => { window.location.assign(href); },
  ).then(session => {
    const onVisibilityChange = () => {
      if (document.hidden) void session.pause();
      else void session.resume();
    };
    const onPageHide = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void session.save().finally(() => session.dispose());
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide, { once: true });
  }).catch(error => {
    const status = root.querySelector<HTMLElement>('[data-io-message]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'Impossible Objects could not start. No saved data was changed.';
    }
    console.error('[CURIOID] Impossible Objects could not mount:', error);
  });
}