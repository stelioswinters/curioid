import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createMuseumAlmostModule, MUSEUM_MANIFEST } from '../experiences/museum-almost';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  const driver = new IndexedDbRecordStorageDriver();
  const storage = createAppStorage({
    appId: MUSEUM_MANIFEST.storage.owner,
    namespace: MUSEUM_MANIFEST.storage.namespace,
    schemaVersion: MUSEUM_MANIFEST.storage.schemaVersion,
    ...(MUSEUM_MANIFEST.storage.legacySources ? { legacySources: MUSEUM_MANIFEST.storage.legacySources } : {}),
  }, driver);

  void host.mount(
    MUSEUM_MANIFEST,
    root,
    createMuseumAlmostModule(storage),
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
    window.addEventListener('pagehide', onPageHide, { once:true });
  }).catch((error: unknown) => {
    const status = root.querySelector<HTMLElement>('[data-museum-status]');
    if (status) {
      status.dataset.tone = 'warning';
      status.textContent = 'The Museum could not start. Your saved archive records have not been changed.';
    }
    console.error('[CURIOID] Museum of Almost Real Things could not mount:', error);
  });
}
