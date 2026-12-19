import { ExperienceHost } from '../lib/app-host';
import { createPendulumChoirModule, PENDULUM_CHOIR_MANIFEST } from '../experiences/pendulum-choir';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  void host.mount(
    PENDULUM_CHOIR_MANIFEST,
    root,
    createPendulumChoirModule(),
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
    const status = root.querySelector<HTMLElement>('[data-pendulum-message]');
    if (status) status.textContent = 'Pendulum Choir could not start. No saved data was changed.';
    console.error('[CURIOID] Pendulum Choir could not mount:', error);
  });
}