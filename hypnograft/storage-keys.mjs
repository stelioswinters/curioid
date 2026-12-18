/** Canonical localStorage namespaces shared by all HYPNOGRAFT modules. */
const LEGACY_KEY_NAMES = Object.freeze({
  archive: 'dreamforge.archive.v1',
  studio: 'dreamforge.studio.v1',
  careerSuite: 'dreamforger.career-suite.v1',
  shellPreferences: 'dreamforge.shell-preferences.v1',
  epoch: 'dreamforge.storage-epoch'
});

const CURRENT_KEY_NAMES = Object.freeze({
  archive: 'hypnograft.archive.v1',
  studio: 'hypnograft.studio.v1',
  careerSuite: 'hypnograft.career-suite.v1',
  shellPreferences: 'hypnograft.shell-preferences.v1',
  epoch: 'hypnograft.storage-epoch'
});

/**
 * Move a legacy key by verified copy, never by move. The previous value is
 * deliberately retained as a recovery source. If storage is full or denied,
 * callers continue using the old key so the workspace remains writable.
 */
function resolveStorageKey(kind, storage) {
  const current = CURRENT_KEY_NAMES[kind];
  const legacy = LEGACY_KEY_NAMES[kind];
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') return current;
  try {
    const existing = storage.getItem(current);
    if (existing !== null) return current;
    const previous = storage.getItem(legacy);
    if (previous === null) return current;
    try {
      storage.setItem(current, previous);
      if (storage.getItem(current) === previous) return current;
    } catch { /* Quota/privacy failure: use the intact legacy record below. */ }
    return legacy;
  } catch {
    return legacy;
  }
}

let storage = null;
try { storage = globalThis.localStorage || null; } catch { storage = null; }

export const HYPNOGRAFT_STORAGE_KEYS = Object.freeze(Object.fromEntries(
  Object.keys(CURRENT_KEY_NAMES).map(kind => [kind, resolveStorageKey(kind, storage)])
));

/** User data only. The epoch is concurrency metadata, not migratable content. */
export const HYPNOGRAFT_USER_DATA_KEYS = Object.freeze([
  HYPNOGRAFT_STORAGE_KEYS.archive,
  HYPNOGRAFT_STORAGE_KEYS.studio,
  HYPNOGRAFT_STORAGE_KEYS.careerSuite,
  HYPNOGRAFT_STORAGE_KEYS.shellPreferences
]);

/** Exposed for deterministic migration tests; old keys are never deleted here. */
export function migrateHypnograftStorageKeys(storageLike) {
  const result = {};
  for (const kind of Object.keys(CURRENT_KEY_NAMES)) {
    const activeKey = resolveStorageKey(kind, storageLike);
    result[kind] = Object.freeze({ activeKey, migrated: activeKey === CURRENT_KEY_NAMES[kind] && activeKey !== LEGACY_KEY_NAMES[kind] });
  }
  return Object.freeze(result);
}
