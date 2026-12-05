/**
 * Resolve Web Storage without allowing restricted-origin property access to
 * throw during application startup. Callers must still handle read/write
 * failures: obtaining the object does not guarantee quota or permission.
 */
export function getSafeLocalStorage(globalObject = globalThis) {
  try {
    const storage = globalObject?.localStorage;
    if (!storage
        || typeof storage.getItem !== 'function'
        || typeof storage.setItem !== 'function'
        || typeof storage.removeItem !== 'function') return null;
    return storage;
  } catch {
    return null;
  }
}
