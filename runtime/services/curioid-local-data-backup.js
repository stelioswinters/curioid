/* CURIOID Local Data Backup Format
 * Backward-compatible v1 backups plus paged, SHA-256-checked v2 bundles.
 * This provides corruption detection, not a cryptographic signature.
 */
(function installCurioidLocalDataBackup(root) {
  'use strict';

  const FORMAT = 'curioid-local-data';
  const LEGACY_VERSION = 1;
  const PAGED_VERSION = 2;
  const LEGACY_MAX_RECORDS = 500;
  const LEGACY_MAX_BYTES = 8 * 1024 * 1024;
  const MAX_RECORDS = 2000;
  const MAX_BYTES = 32 * 1024 * 1024;
  const PAGE_SIZE = 100;

  const byteLength = value => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value)).byteLength;
  const digest = async text => {
    const subtle = root?.crypto?.subtle || globalThis.crypto?.subtle;
    if (!subtle || typeof subtle.digest !== 'function') {
      throw new Error('Verified paged backups require Web Crypto SHA-256. No backup data was changed.');
    }
    const bytes = new TextEncoder().encode(text);
    const hash = await subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
  };
  const assertOwner = value => {
    if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._:-]{0,95}$/i.test(value)) {
      throw new Error('The local data backup owner ID is invalid.');
    }
    return value;
  };
  const makeManifest = pages => pages.map(page => ({
    index: page.index,
    recordCount: page.recordCount,
    sha256: page.sha256
  }));
  const throwIfAborted = signal => {
    if (!signal?.aborted) return;
    const error = new Error('The local data backup operation was cancelled. No additional data was processed.');
    error.name = 'AbortError';
    throw error;
  };
  const reportProgress = (callback, detail) => {
    if (typeof callback !== 'function') return;
    try { callback(Object.freeze({ ...detail })); } catch (_) { /* UI progress must never weaken backup integrity. */ }
  };

  function estimateByteLength(ownerExperienceId, records, options = {}) {
    const owner = assertOwner(ownerExperienceId);
    if (!Array.isArray(records) || records.length > MAX_RECORDS) {
      throw new Error(`Local data backups support at most ${MAX_RECORDS} records.`);
    }
    // ISO timestamps have a fixed-width representation. Hash placeholders are
    // exactly 64 hex characters, so this estimate equals the final JSON byte
    // length without doing asynchronous digest work.
    const exportedAt = String(options.exportedAt || '2000-01-01T00:00:00.000Z');
    const backupReason = options.reason ? String(options.reason).slice(0, 48) : '';
    const legacy = {
      format: FORMAT,
      schemaVersion: LEGACY_VERSION,
      ownerExperienceId: owner,
      exportedAt,
      ...(backupReason ? { backupReason } : {}),
      records
    };
    const legacyBytes = byteLength(legacy);
    if (records.length <= LEGACY_MAX_RECORDS && legacyBytes <= LEGACY_MAX_BYTES) return legacyBytes;
    const pages = [];
    for (let offset = 0; offset < records.length; offset += PAGE_SIZE) {
      const pageRecords = records.slice(offset, offset + PAGE_SIZE);
      pages.push({ index: pages.length, recordCount: pageRecords.length, sha256: '0'.repeat(64), records: pageRecords });
    }
    const bundle = {
      format: FORMAT,
      schemaVersion: PAGED_VERSION,
      ownerExperienceId: owner,
      exportedAt,
      ...(backupReason ? { backupReason } : {}),
      pageSize: PAGE_SIZE,
      recordCount: records.length,
      pages,
      integrity: { algorithm: 'SHA-256', manifestSha256: '0'.repeat(64) }
    };
    return byteLength(bundle);
  }

  async function create(ownerExperienceId, records, options = {}) {
    const owner = assertOwner(ownerExperienceId);
    if (!Array.isArray(records) || records.length > MAX_RECORDS) {
      throw new Error(`Local data backups support at most ${MAX_RECORDS} records.`);
    }
    const exportedAt = String(options.exportedAt || new Date().toISOString());
    throwIfAborted(options.signal);
    const backupReason = options.reason ? String(options.reason).slice(0, 48) : '';

    // Export from one detached JSON snapshot. Paged exports await Web Crypto
    // between pages, so retaining references to caller-owned records would let
    // another task or a progress callback mutate data after its page hash was
    // calculated. That could produce a backup that fails its own verification.
    // Legacy v1 exports are detached too, so the returned bundle is a stable
    // point-in-time snapshot rather than an alias of application state.
    let exportRecords;
    try {
      exportRecords = JSON.parse(JSON.stringify(records));
    } catch (_) {
      throw new Error('Local data backup records must be JSON-serializable. No data was changed.');
    }
    if (!Array.isArray(exportRecords) || exportRecords.length !== records.length) {
      throw new Error('Local data backup records could not be copied safely. No data was changed.');
    }

    const legacy = {
      format: FORMAT,
      schemaVersion: LEGACY_VERSION,
      ownerExperienceId: owner,
      exportedAt,
      ...(backupReason ? { backupReason } : {}),
      records: exportRecords
    };
    const legacyBytes = byteLength(legacy);
    if (exportRecords.length <= LEGACY_MAX_RECORDS && legacyBytes <= LEGACY_MAX_BYTES) return legacy;
    if (legacyBytes > MAX_BYTES) throw new Error('The local data backup exceeds the 32 MiB safety limit. No data was changed.');

    const pages = [];
    for (let offset = 0; offset < exportRecords.length; offset += PAGE_SIZE) {
      throwIfAborted(options.signal);
      const pageRecords = exportRecords.slice(offset, offset + PAGE_SIZE);
      const serializedRecords = JSON.stringify(pageRecords);
      pages.push({
        index: pages.length,
        recordCount: pageRecords.length,
        sha256: await digest(serializedRecords),
        records: pageRecords
      });
      reportProgress(options.onProgress, { phase: 'export', completed: Math.min(offset + pageRecords.length, exportRecords.length), total: exportRecords.length, pages: pages.length });
    }
    throwIfAborted(options.signal);
    const manifestSha256 = await digest(JSON.stringify(makeManifest(pages)));
    throwIfAborted(options.signal);
    const bundle = {
      format: FORMAT,
      schemaVersion: PAGED_VERSION,
      ownerExperienceId: owner,
      exportedAt,
      ...(backupReason ? { backupReason } : {}),
      pageSize: PAGE_SIZE,
      recordCount: records.length,
      pages,
      integrity: { algorithm: 'SHA-256', manifestSha256 }
    };
    if (byteLength(bundle) > MAX_BYTES) throw new Error('The paged local data backup exceeds the 32 MiB safety limit. No data was changed.');
    return bundle;
  }

  async function unpack(bundle, expectedOwner, options = {}) {
    const owner = assertOwner(expectedOwner);
    throwIfAborted(options.signal);
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle) || bundle.format !== FORMAT || bundle.ownerExperienceId !== owner) {
      throw new Error('This local data backup does not match the active OS. No records were changed.');
    }
    const bytes = byteLength(bundle);
    if (bytes > MAX_BYTES) throw new Error('This local data backup exceeds the 32 MiB safety limit. No records were changed.');

    if (bundle.schemaVersion === LEGACY_VERSION) {
      if (!Array.isArray(bundle.records) || bundle.records.length > LEGACY_MAX_RECORDS || bytes > LEGACY_MAX_BYTES) {
        throw new Error('This legacy local data backup exceeds its supported 500-record or 8 MiB limit. No records were changed.');
      }
      // Do not hand callers references into the parsed backup object. Apart from
      // preventing accidental aliasing, this gives the restore pipeline a
      // detached JSON snapshot that cannot be changed through the source bundle.
      try {
        return JSON.parse(JSON.stringify(bundle.records));
      } catch (_) {
        throw new Error('This legacy local data backup contains records that cannot be safely copied. No records were changed.');
      }
    }

    const recordCount = bundle.recordCount;
    const pages = Array.isArray(bundle.pages) ? bundle.pages.slice() : null;
    const expectedManifestSha256 = bundle.integrity?.manifestSha256;
    if (bundle.schemaVersion !== PAGED_VERSION || bundle.pageSize !== PAGE_SIZE ||
        !Number.isSafeInteger(recordCount) || recordCount < 0 || recordCount > MAX_RECORDS ||
        !pages || pages.length !== Math.ceil(recordCount / PAGE_SIZE) ||
        !bundle.integrity || bundle.integrity.algorithm !== 'SHA-256' ||
        typeof expectedManifestSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(expectedManifestSha256)) {
      throw new Error('The paged local data backup manifest is malformed or exceeds its supported limits. No records were changed.');
    }

    const records = [];
    const verifiedManifestRows = [];
    for (let i = 0; i < pages.length; i += 1) {
      throwIfAborted(options.signal);
      const page = pages[i];
      const expectedPageRecords = Math.min(PAGE_SIZE, recordCount - i * PAGE_SIZE);
      if (!page || typeof page !== 'object' || page.index !== i ||
          !Array.isArray(page.records) || page.records.length !== expectedPageRecords ||
          page.recordCount !== page.records.length || typeof page.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(page.sha256)) {
        throw new Error(`Local data backup page ${i + 1} has an invalid structure. No records were changed.`);
      }

      // Snapshot each page synchronously before awaiting Web Crypto. The digest
      // and the records later handed to the import journal must describe the
      // exact same bytes, even if a progress callback or another UI task mutates
      // the original parsed bundle while verification is in flight.
      let serializedRecords;
      let verifiedRecords;
      try {
        serializedRecords = JSON.stringify(page.records);
        verifiedRecords = JSON.parse(serializedRecords);
      } catch (_) {
        throw new Error(`Local data backup page ${i + 1} contains records that cannot be safely copied. No records were changed.`);
      }
      if (!Array.isArray(verifiedRecords) || verifiedRecords.length !== expectedPageRecords) {
        throw new Error(`Local data backup page ${i + 1} could not be copied safely. No records were changed.`);
      }
      const manifestRow = { index: i, recordCount: page.recordCount, sha256: page.sha256 };
      const actual = await digest(serializedRecords);
      if (actual !== manifestRow.sha256) throw new Error(`Local data backup page ${i + 1} failed SHA-256 verification. No records were changed.`);
      records.push(...verifiedRecords);
      verifiedManifestRows.push(manifestRow);
      reportProgress(options.onProgress, { phase: 'verify', completed: records.length, total: recordCount, pages: i + 1 });
    }
    throwIfAborted(options.signal);
    if (records.length !== recordCount) throw new Error('The local data backup page counts do not match its manifest. No records were changed.');
    const manifestSha256 = await digest(JSON.stringify(verifiedManifestRows));
    if (manifestSha256 !== expectedManifestSha256) throw new Error('The local data backup manifest failed SHA-256 verification. No records were changed.');
    throwIfAborted(options.signal);
    return records;
  }

  const api = Object.freeze({
    format: FORMAT,
    legacyVersion: LEGACY_VERSION,
    pagedVersion: PAGED_VERSION,
    legacyMaxRecords: LEGACY_MAX_RECORDS,
    legacyMaxBytes: LEGACY_MAX_BYTES,
    maxRecords: MAX_RECORDS,
    maxBytes: MAX_BYTES,
    pageSize: PAGE_SIZE,
    byteLength,
    estimateByteLength,
    create,
    unpack
  });
  if (root) root.CurioidLocalDataBackup = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
