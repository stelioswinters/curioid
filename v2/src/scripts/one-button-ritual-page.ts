import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createOneButtonRitualModule, ONE_BUTTON_RITUAL_MANIFEST } from '../experiences/one-button-ritual';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  const driver = new IndexedDbRecordStorageDriver();
  const storage = createAppStorage({
    appId: ONE_BUTTON_RITUAL_MANIFEST.storage.owner,
    namespace: ONE_BUTTON_RITUAL_MANIFEST.storage.namespace,
    schemaVersion: ONE_BUTTON_RITUAL_MANIFEST.storage.schemaVersion,
    ...(ONE_BUTTON_RITUAL_MANIFEST.storage.legacySources
      ? { legacySources: ONE_BUTTON_RITUAL_MANIFEST.storage.legacySources }
      : {}),
  }, driver);

  void host.mount(
    ONE_BUTTON_RITUAL_MANIFEST,
    root,
    createOneButtonRitualModule(storage),
    'standalone',
    (href) => { window.location.assign(href); },
  ).then((session) => {
    const onVisibilityChange = () => {
      if (document.hidden) void session.pause();
      else void session.resume();
    };
    const onPageHide = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void session.save().finally(() => session.dispose());
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide, { once:true });
  }).catch((error: unknown) => {
    const status = root.querySelector<HTMLElement>('[data-ritual-status]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'This experience could not start. Your saved records have not been changed.';
    }
    console.error('[CURIOID] One-Button Ritual could not mount:', error);
  });
}
