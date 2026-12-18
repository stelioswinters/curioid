import { ExperienceHost } from '../lib/app-host';
import { createGravityGardenModule, GRAVITY_GARDEN_MANIFEST } from '../experiences/gravity-garden';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  void host.mount(
    GRAVITY_GARDEN_MANIFEST,
    root,
    createGravityGardenModule(),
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
    const status = root.querySelector<HTMLElement>('[data-gravity-message]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'Gravity Garden could not start. No saved data was changed.';
    }
    console.error('[CURIOID] Gravity Garden could not mount:', error);
  });
}
