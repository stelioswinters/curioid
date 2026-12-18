import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createBorrowedGravityModule, BORROWED_GRAVITY_MANIFEST } from '../experiences/borrowed-gravity';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const driver = new IndexedDbRecordStorageDriver();
  const storage = createAppStorage({
    appId: BORROWED_GRAVITY_MANIFEST.storage.owner,
    namespace: BORROWED_GRAVITY_MANIFEST.storage.namespace,
    schemaVersion: BORROWED_GRAVITY_MANIFEST.storage.schemaVersion,
    ...(BORROWED_GRAVITY_MANIFEST.storage.legacySources
      ? { legacySources: BORROWED_GRAVITY_MANIFEST.storage.legacySources }
      : {}),
  }, driver);
  const host = new ExperienceHost();
  void host.mount(
    BORROWED_GRAVITY_MANIFEST,
    root,
    createBorrowedGravityModule(storage),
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
    const status = root.querySelector<HTMLElement>('[data-borrowed-storage-status]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'Borrowed Gravity could not start. Existing saved data was not changed.';
    }
    console.error('[CURIOID] Borrowed Gravity could not mount:', error);
  });
}
