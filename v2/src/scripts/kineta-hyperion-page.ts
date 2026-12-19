import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createKinetaHyperionModule, KINETA_HYPERION_MANIFEST } from '../experiences/kineta-hyperion';
const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  const storage = createAppStorage({
    appId: KINETA_HYPERION_MANIFEST.storage.owner,
    namespace: KINETA_HYPERION_MANIFEST.storage.namespace,
    schemaVersion: KINETA_HYPERION_MANIFEST.storage.schemaVersion,
    ...(KINETA_HYPERION_MANIFEST.storage.legacySources ? { legacySources: KINETA_HYPERION_MANIFEST.storage.legacySources } : {}),
  }, new IndexedDbRecordStorageDriver());
  void host.mount(KINETA_HYPERION_MANIFEST, root, createKinetaHyperionModule(storage), 'standalone',
    href => { window.location.assign(href); }).then(session => {
    const onVisibilityChange = () => { if (document.hidden) void session.pause(); else void session.resume(); };
    const onPageHide = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void session.save().finally(() => session.dispose());
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide, { once: true });
  }).catch((error: unknown) => {
    const status = root.querySelector<HTMLElement>('[data-kstatus]');
    if (status) { status.dataset.tone = 'bad'; status.textContent = 'KINETA could not start. Original saved data was not changed.'; }
    console.error('[CURIOID] KINETA could not mount:', error);
  });
}
