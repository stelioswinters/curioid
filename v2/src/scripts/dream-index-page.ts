import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createDreamIndexModule, DREAM_INDEX_MANIFEST } from '../experiences/dream-index';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  const driver = new IndexedDbRecordStorageDriver();
  const storage = createAppStorage({
    appId: DREAM_INDEX_MANIFEST.storage.owner,
    namespace: DREAM_INDEX_MANIFEST.storage.namespace,
    schemaVersion: DREAM_INDEX_MANIFEST.storage.schemaVersion,
    ...(DREAM_INDEX_MANIFEST.storage.legacySources
      ? { legacySources: DREAM_INDEX_MANIFEST.storage.legacySources }
      : {}),
  }, driver);

  void host.mount(
    DREAM_INDEX_MANIFEST,
    root,
    createDreamIndexModule(storage),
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
  }).catch((error: unknown) => {
    const status = root.querySelector<HTMLElement>('[data-dream-state]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'Dream Index could not start. Existing notebook data was not changed.';
    }
    console.error('[CURIOID] Dream Index could not mount:', error);
  });
}
