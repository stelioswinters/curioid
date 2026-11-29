/** Canonical localStorage keys shared by all DREAMFORGER modules. */
export const DREAMFORGER_STORAGE_KEYS = Object.freeze({
  archive: 'dreamforge.archive.v1',
  studio: 'dreamforge.studio.v1',
  careerSuite: 'dreamforger.career-suite.v1',
  shellPreferences: 'dreamforge.shell-preferences.v1',
  epoch: 'dreamforge.storage-epoch'
});

/** User data only. The epoch is concurrency metadata, not migratable workspace content. */
export const DREAMFORGER_USER_DATA_KEYS = Object.freeze([
  DREAMFORGER_STORAGE_KEYS.archive,
  DREAMFORGER_STORAGE_KEYS.studio,
  DREAMFORGER_STORAGE_KEYS.careerSuite,
  DREAMFORGER_STORAGE_KEYS.shellPreferences
]);
