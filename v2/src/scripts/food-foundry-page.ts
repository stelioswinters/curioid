import { ExperienceHost } from '../lib/app-host';
import { createAppStorage } from '../lib/storage/app-storage';
import { IndexedDbRecordStorageDriver } from '../lib/storage/driver';
import { createFoodFoundryModule } from '../experiences/food-foundry-module';
import { FOOD_FOUNDRY_MANIFEST } from '../experiences/food-foundry-core';

const root = document.querySelector<HTMLElement>('[data-experience-root]');
if (root) {
  const host = new ExperienceHost();
  const storage = createAppStorage({
    appId: FOOD_FOUNDRY_MANIFEST.storage.owner,
    namespace: FOOD_FOUNDRY_MANIFEST.storage.namespace,
    schemaVersion: FOOD_FOUNDRY_MANIFEST.storage.schemaVersion,
    ...(FOOD_FOUNDRY_MANIFEST.storage.legacySources ? { legacySources: FOOD_FOUNDRY_MANIFEST.storage.legacySources } : {}),
  }, new IndexedDbRecordStorageDriver());
  void host.mount(
    FOOD_FOUNDRY_MANIFEST,
    root,
    createFoodFoundryModule(storage),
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
    const status = root.querySelector<HTMLElement>('[data-food-status]');
    if (status) {
      status.dataset.tone = 'bad';
      status.textContent = 'Food Foundry 2.1 preview could not start. Original saved data was not changed.';
    }
    console.error('[CURIOID] Food Foundry preview could not mount:', error);
  });
}
