import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createFaceMachineModule, FACE_MACHINE_MANIFEST } from '../experiences/face-machine';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  const driver = new IndexedDbRecordStorageDriver();
  const storage = createAppStorage({
    appId: FACE_MACHINE_MANIFEST.storage.owner,
    namespace: FACE_MACHINE_MANIFEST.storage.namespace,
    schemaVersion: FACE_MACHINE_MANIFEST.storage.schemaVersion,
    ...(FACE_MACHINE_MANIFEST.storage.legacySources
      ? { legacySources: FACE_MACHINE_MANIFEST.storage.legacySources }
      : {}),
  }, driver);
  void host.mount(
    FACE_MACHINE_MANIFEST,
    root,
    createFaceMachineModule(storage),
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
    const status = root.querySelector<HTMLElement>('[data-face-status]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'Face Machine could not start. Original saved data was not changed.';
    }
    console.error('[CURIOID] Face Machine could not mount:', error);
  });
}
