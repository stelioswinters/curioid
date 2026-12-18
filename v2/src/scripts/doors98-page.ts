import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createDoors98Module, DOORS98_MANIFEST } from '../experiences/doors98';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const requestedUrl = new URL(window.location.href);
  root.dataset.requestedWorkspace = requestedUrl.searchParams.get('workspace') || '';
  root.dataset.requestedModule = requestedUrl.searchParams.get('module') || '';
  if (root.dataset.requestedModule === 'field-notes') {
    const fieldNotesSkip = root.querySelector<HTMLAnchorElement>('[data-field-notes-skip]');
    if (fieldNotesSkip) fieldNotesSkip.hidden = false;
  }
  const host = new ExperienceHost();
  const childHost = new ExperienceHost();
  const driver = new IndexedDbRecordStorageDriver();
  const desktopStorage = createAppStorage({
    appId: DOORS98_MANIFEST.storage.owner,
    namespace: DOORS98_MANIFEST.storage.namespace,
    schemaVersion: DOORS98_MANIFEST.storage.schemaVersion,
  }, driver);
  const sandboxStorage = createAppStorage({
    appId: 'sandbox-os',
    namespace: 'sandbox-os/workspaces',
    schemaVersion: 1,
  }, driver);

  void host.mount(
    DOORS98_MANIFEST,
    root,
    createDoors98Module(childHost, desktopStorage, sandboxStorage),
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
    const status = root.querySelector<HTMLElement>('[data-doors98-status]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'DOORS98 COULD NOT START. EXISTING WORKSPACE DATA WAS NOT CHANGED.';
    }
    console.error('[CURIOID] Doors98 failed to mount:', error);
  });
}
