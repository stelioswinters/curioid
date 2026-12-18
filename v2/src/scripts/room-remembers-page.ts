import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createRoomRemembersModule, ROOM_REMEMBERS_MANIFEST } from '../experiences/room-remembers';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const driver = new IndexedDbRecordStorageDriver();
  const storage = createAppStorage({
    appId: ROOM_REMEMBERS_MANIFEST.storage.owner,
    namespace: ROOM_REMEMBERS_MANIFEST.storage.namespace,
    schemaVersion: ROOM_REMEMBERS_MANIFEST.storage.schemaVersion,
    ...(ROOM_REMEMBERS_MANIFEST.storage.legacySources
      ? { legacySources: ROOM_REMEMBERS_MANIFEST.storage.legacySources }
      : {}),
  }, driver);
  const host = new ExperienceHost();
  void host.mount(
    ROOM_REMEMBERS_MANIFEST,
    root,
    createRoomRemembersModule(storage),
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
    const status = root.querySelector<HTMLElement>('[data-room-storage-status]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'The Room Remembers could not start. Existing saved data was not changed.';
    }
    console.error('[CURIOID] Room Remembers could not mount:', error);
  });
}
