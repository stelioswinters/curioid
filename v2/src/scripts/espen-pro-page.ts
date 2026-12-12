import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { OpfsBinaryAssetStore } from '../lib/storage/opfs-assets';
import { createEspenProModule } from '../experiences/espen-pro';
import { ESPEN_PRO_MANIFEST, ESPEN_PRO_PROJECT_CONTRACT } from '../experiences/espen-pro-project';
const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  const storage = createAppStorage(ESPEN_PRO_PROJECT_CONTRACT, new IndexedDbRecordStorageDriver());
  const assets = new OpfsBinaryAssetStore();
  void host.mount(ESPEN_PRO_MANIFEST, root, createEspenProModule(storage, assets), 'standalone', href => window.location.assign(href)).then(session => {
    const onVisibilityChange = () => { if (document.hidden) void session.pause(); else void session.resume(); };
    const close = async () => { document.removeEventListener('visibilitychange', onVisibilityChange); await session.dispose(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', () => { void close().catch(error => console.error('[CURIOID] Espen Pro cleanup failed:', error)); }, { once:true });
  }).catch(error => {
    root.dataset.state='failed'; const node=root.querySelector<HTMLElement>('[data-espen-project-status]');
    if (node) { node.dataset.tone='bad'; node.textContent='Espen Pro could not open safely. Existing projects and media were not cleared. '+String(error?.message||error).slice(0,200); }
    console.error('[CURIOID] Espen Pro failed to mount:',error);
  });
}
