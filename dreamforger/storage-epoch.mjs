/**
 * A monotonically replaced storage generation prevents queued writes from an
 * older workspace session from resurrecting data after a deliberate clear.
 */
import {DREAMFORGER_STORAGE_KEYS} from './storage-keys.mjs';
import {getSafeLocalStorage} from './storage-access.mjs';

export const STORAGE_EPOCH_KEY = DREAMFORGER_STORAGE_KEYS.epoch;

export function readStorageEpoch(storage, globalObject = globalThis) {
  const source = storage === undefined ? getSafeLocalStorage(globalObject) : storage;
  if (!source || typeof source.getItem !== 'function') return 'unavailable';
  try {
    return source.getItem(STORAGE_EPOCH_KEY) || '0';
  } catch {
    return 'unavailable';
  }
}

/** An interrupted clear leaves a tombstone that must block all subsequent writes. */
export function isStorageEpochWritable(epoch) {
  return typeof epoch === 'string'
    && epoch.length > 0
    && epoch !== 'unavailable'
    && !epoch.startsWith('clearing:');
}
