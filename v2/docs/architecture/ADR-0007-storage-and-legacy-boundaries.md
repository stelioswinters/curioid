# ADR-0007: App-owned storage and legacy migration boundary

**Status:** Accepted for the 2.0 foundation  
**Date:** 11 December 2026  
**Scope:** CURIOID 2.0 storage primitives; no production cutover

## Decision

CURIOID 2.0 writes structured records to a new IndexedDB database named `curioid-v2-storage-v1`. Its only initial store is `records`, keyed by a deterministic tuple of owner app ID, namespace and record ID. The store indexes owner plus namespace, owner, and update time.

Each app receives a bound storage facade from its own manifest contract. The facade cannot choose another owner or namespace at call time. Payloads are JSON-compatible values only. Binary project files are placed in OPFS through a separate content-addressed asset store. Each binary reference records the owning app, namespace, MIME type, size and SHA-256.

The new adapter is isolated from every legacy database. Legacy sources are declared as read-only migration inputs. Migration must first take a verified shadow backup, validate the source schema, copy into the new owner namespace, verify a read-back, and retain the original legacy records until a later accepted release. There is no automatic migration on homepage load.

## Portable backup and restore

The initial backup format is `curioid-2.0-backup`, schema version 1. It contains owner-scoped records, optional binary attachments encoded as Base64, record/asset counts, and a SHA-256 manifest. SHA-256 provides corruption detection, not identity or authenticity.

Restore is an explicit operation. A caller must first obtain user approval, build a complete pre-restore backup through the owning apps (including their referenced OPFS binaries), and persist the validated backup before the first write. The runtime verifies that every current structured record appears in the safety bundle. The app-specific asset collector is responsible for resolving current content-addressed asset references into backup bytes. The restore preview separates new, replacement, unchanged and schema-conflicting records. Schema conflicts stop the restore. The default conflict policy preserves existing records. An optional replace-scope operation is limited to the exact app namespaces represented by the backup and is intended only after a complete safety backup has been saved.

The OPFS adapter stores binary blobs by content hash. It verifies an existing object before reuse and does not overwrite different content under the same hash. Restore does not delete OPFS objects, so the record-level safety backup can restore prior references while existing blobs remain. Orphan cleanup and reference counting are deliberately deferred until the project/reference lifecycle and binary-inclusive safety backup are implemented.

## Legacy sources recorded from v0.1.628

| Owner / subsystem | Existing source | Existing store(s) or key(s) | Migration posture |
|---|---|---|---|
| CURIOID Kernel | IndexedDB `curioid-kernel-v1`, schema 6 | `artifacts`, `permissions`, `artifact-index`, `local-records`, `host-operations`, `local-data-transfers` | Read-only adapter; preserve event and artifact identities |
| User desktops | IndexedDB `curioid-user-desktops-v1`, schema 1 | `files` | Inspect payload/FileSystemHandle portability before migration |
| User-created worlds / Sandbox | IndexedDB `curioid-user-worlds-v1`, schema 1 | `packages`, `kv` | Preserve package IDs and per-world key ownership |
| Sandbox drafts | IndexedDB `curioid-os-studio-drafts-v1`, schema 1 | `drafts` | App-owned migration; large code snapshots need size limits |
| Browser Vault | IndexedDB `curioid-browser-vault-v1`, schema 2 | `artifacts`, `quotas` | Preserve artifact metadata and binary content |
| Downloads connection | IndexedDB `curioid-downloads-connection-v1`, schema 1 | `connections` | Browser-bound directory handles are not portable; ask user to reconnect |
| UMBRA | IndexedDB `curioid-umbra-studio-v1`, schema 1 | `documents` | Preserve document and layer payloads |
| Aether | IndexedDB `aether-os-local-v1`, schema 1 | `workspaces`, `assets`; localStorage index `aether-os-workspace-index-v1` | Keep Aether as owner; preserve references |
| Doors98 | IndexedDB `Doors98_C_Memory`, schema 2 | `items`, `restoreJournal` (handle store is intentionally cleared by legacy upgrade) | Preserve virtual C: records; audit recovery journal |
| Exchange | IndexedDB `curioid-exchange-v1`, schema 3 | `items` | Preserve item, folder and delivery-key references |
| HYPNOGRAFT | IndexedDB `hypnograft.workspace`, schema 1; legacy DB `dreamforger.workspace` | `records`, `meta` | Keep the current/legacy read fallback; never delete `dreamforger` records in 2.0 |
| HYPNOGRAFT | localStorage | `hypnograft.archive.v1`, `hypnograft.studio.v1`, `hypnograft.career-suite.v1`, `hypnograft.shell-preferences.v1`; legacy `dreamforge.*` keys | Read-only copy and verified read-back; retain original keys |

The legacy source also has app-specific localStorage keys for DUO, Echonoise, Spark Palace, AURA, preferences and other experiences. These must be inventoried from their actual owner modules before a migration adapter is enabled. The site-wide backup allowlist and explicit exclusions remain the authoritative safety reference for visitor-owned preferences and records.

## Consequences

- 2.0 can introduce new persistence without opening or upgrading the live legacy databases.
- Cross-app access is reference-based; app ownership is not transferred by opening a reference.
- Binary files and structured metadata have separate lifecycle and quota behavior.
- SHA-256 verifies content integrity but does not authenticate a backup file or its author.
- The first implementation does not automatically migrate existing visitors. A later owner-controlled migration screen and per-app adapters must be tested with synthetic copies first.


## Read-only legacy preflight

The first legacy adapter release is intentionally narrow. It contains an explicit database allowlist and an exact-key localStorage reader. Before opening an IndexedDB source, it calls `IDBFactory.databases()` to prove the named database exists at the expected schema version. Browsers without database enumeration fail closed. It calls `open(name)` without a version, rejects and aborts any unexpected `upgradeneeded` event (including a database that disappeared between preflight and open), verifies the named stores, and reads only caller-selected primary keys in a `readonly` transaction. It does not expose a whole-store enumeration function.

The localStorage adapter accepts only the verified key allowlist, reads keys explicitly supplied by the owning app, and caps each value and the total read. It does not enumerate, set, or remove keys. Browser-bound Downloads directory handles are explicitly excluded. These adapters are migration primitives only; no code runs them on page load and no app has switched to the new storage driver.


## Exact-head browser acceptance - 11 December 2026

The storage adapter received a second hardening pass after the first real-browser run exposed a test-harness mismatch. App saves now preserve `createdAt` within the same IndexedDB read/write transaction, so concurrent tabs cannot race a separate get-then-put. Every app-facade read checks owner, namespace and schema version. Restore re-validates the exact archive immediately before it requests the safety backup, and the safety backup must preserve exactly the current structured records and their values. Incoming restore keys and scope sets are checked for duplicates and exact namespace coverage before writes.

A separate Chromium test now uses a real isolated browser origin and real IndexedDB/OPFS. It has passed concurrent saves, owner isolation, SHA-256 backup tamper detection, OPFS binary write/read, restore safety ordering, refusal to create a missing legacy database, and storage persistence after page reload. This supplements, but does not replace, the in-memory malformed-data and legacy-read-only contract tests.


## Combined root release and service-worker transition

The 2.0 shell must occupy root `index.html` under the established `/curioid/` URL, while the old home becomes `original.html`. Hash-based launches and personal tools use the preserved original page; direct legacy route paths remain unchanged. The assembly script works on the built Astro `dist/`, copies the legacy tree without clobbering conflicting files, requires every registry-declared legacy route to exist and skips the old root service worker so it cannot replace the new transition worker.

The transition worker deliberately stays on the existing root scope, uses the browser's normal waiting/activation lifecycle (no `skipWaiting()`), and preserves all caches it did not create. It only creates and reads the `curioid-v2-runtime-shell` cache. The first release assembly is gated by route completeness and collision checks. There is no production deployment or browser-storage migration implied by this preparation.
