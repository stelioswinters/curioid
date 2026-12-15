# Legacy storage inventory for CURIOID 2.0

**Source:** verified `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip`  
**SHA-256:** `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`  
**Purpose:** migration planning only. This file does not authorise a live profile scan or migration.

## Rules

- Treat every existing database, object store, localStorage key and OPFS entry as user data until its owner is known.
- Open legacy sources read-only during inventory and migration preflight. Never upgrade their schema, clear them, rename them or delete keys from a new 2.0 route.
- Keep FileSystemDirectoryHandle, FileSystemFileHandle, permission grants, active session tokens and other browser-bound values out of portable backups. Ask users to reconnect non-portable capabilities after restore.
- Copy first, verify the destination by read-back, and leave the original intact. Do not switch an app's active write owner until a separate acceptance decision.
- Record app-level keys in owner modules, not a single guessed prefix allowlist. Preserve historical non-prefixed AURA/HYPNOGRAFT/Sandbox keys explicitly.

## Confirmed IndexedDB databases

| Database | Version | Object stores | Source location |
|---|---:|---|---|
| `curioid-kernel-v1` | 6 | `artifacts`, `permissions`, `artifact-index`, `local-records`, `host-operations`, `local-data-transfers` | `runtime/projects/projects-core.js` |
| `curioid-user-desktops-v1` | 1 | `files` | `runtime/projects/projects-core.js` |
| `curioid-user-worlds-v1` | 1 | `packages`, `kv` | `runtime/projects/projects-core.js` |
| `curioid-os-studio-drafts-v1` | 1 | `drafts` | `runtime/projects/projects-core.js` |
| `curioid-browser-vault-v1` | 2 | `artifacts`, `quotas` | `runtime/projects/projects-core.js` |
| `curioid-downloads-connection-v1` | 1 | `connections` | `runtime/projects/projects-core.js` |
| `curioid-umbra-studio-v1` | 1 | `documents` | `runtime/projects/os/projects-os-umbra.js` |
| `aether-os-local-v1` | 1 | `workspaces`, `assets` | `runtime/projects/os/projects-os-aether.js` |
| `Doors98_C_Memory` | 2 | `items`, `restoreJournal` | `runtime/categories/projects-category-operating-systems.js` |
| `curioid-exchange-v1` | 3 | `items` | `runtime/projects/projects-core.js` |
| `hypnograft.workspace` | 1 | `records`, `meta` | `hypnograft/indexeddb-store.mjs` |
| `dreamforge.workspace` | 1 | `records`, `meta` | `hypnograft/indexeddb-store.mjs` (legacy fallback) |

The listed database versions/stores are verified from the 0.1.628 source. They are not a full inventory of every browser profile database because some stores are created dynamically or by app modules not enumerated above. A real migration preflight must use the browser's database enumeration where available, compare it with this list, and ask the user before reading any unfamiliar database.

## Important localStorage owners

| Owner | Current keys | Historical keys / notes |
|---|---|---|
| HYPNOGRAFT | `hypnograft.archive.v1`, `hypnograft.studio.v1`, `hypnograft.career-suite.v1`, `hypnograft.shell-preferences.v1` | `dreamforge.archive.v1`, `dreamforge.studio.v1`, `dreamforger.career-suite.v1`, `dreamforge.shell-preferences.v1`; current module copies but retains source |
| Aether | `aether-os-workspace-index-v1` | Separate IndexedDB payload owner |
| AURA | `aura-synthesis-standing-v2`, `aura-synthesis-palettes-v1`, `aura-synthesis-personas-v1`, `aura-synthesis-curioid-inbox-v1`, `aura-recreation-record-v1`, `aura-stratoladder-permanent-graveyard-v1` | Historical non-prefixed keys are explicitly included in current full backup |
| DUO | `curioid-duo-profile-v1` | Legacy `duo-ultra-v2` is copied into the current key only when the current key is absent; the legacy key is retained. `curioid:duo-profile-storage:v1` is the Web Locks lock name, not a storage key. Game modules use the shared profile owner. Invite secrets and `duo-turn-servers-v1` are session-only. |
| Visitor Toolbox | `curioid:visitor-toolbox:storage:v1`, app-generated `curioid-toolbox-backup-*` entries, which require an app-owned exact-key discovery/export flow and are not read by the initial static allowlist | User notes/tasks/bookmarks; preserve backup rotation |
| Echonoise / Listen | `curioid-echonoise-state-v1`, `curioid-echonoise-songbook-v1`, `curioid-echonoise-lexicon-studies-v1`, `curioid-echonoise-arcade-stats-v1`, imported palettes and exact theme/audio preference keys | 2.0 copies session, songbook, lexicon studies, arcade stats and preferences into `echonoise-os/echonoise-os/workspace`. The original keys remain read-only. THROAT prefers the 2.0 session record by reference, then reads the legacy state key as fallback. Echonoise is the sole pronunciation-override write owner |
| Shared site preferences | motion, sound, view, favorites, recents and update-state keys with explicit constants in `projects-core.js` | Keep non-project preferences distinct from app project payloads |



### DUO source-owned storage detail (verified 14 December 2026)

- Persistent profile owner: localStorage key `curioid-duo-profile-v1`. The top-level page reads and writes this key. An embedded DUO page uses the authenticated host profile bridge instead of accessing the iframe's storage.
- Legacy profile source: `duo-ultra-v2`. When the current key is absent, a top-level DUO page accepts a bounded JSON plain-object value and copies the original raw payload to `curioid-duo-profile-v1`. It does not remove or rewrite `duo-ultra-v2`.
- Concurrency lock: `curioid:duo-profile-storage:v1` is passed to the Web Locks API; it is not a localStorage key and must not be read, backed up or migrated as profile data.
- The 14 source-pinned DUO modules contain no direct localStorage, sessionStorage or IndexedDB calls. Game progress is persisted through the single shared DUO profile owner; any per-game sub-schema transform still needs its own fixture/read-back acceptance before automatic migration.
- Session-only peer state: `curioid-duo-invite-v1:<normalized-username>` in sessionStorage (with a tab-memory fallback when sessionStorage is unavailable) and `duo-turn-servers-v1` in sessionStorage. These are not portable profile data.
- The exact-key legacy reader allowlist includes the current DUO profile key and retained legacy source, but excludes the Web Locks name and session-only values. It remains read-only and does not run automatically on page load.

## Explicitly non-portable or excluded

- `curioid-downloads-connection-v1.connections`: stores a browser directory handle. It is not a transferable filesystem path. A restored profile must ask the user to reconnect.
- `curioid.doors98.curioapp-trusted-publishers.v1`: excluded from portable backup because it represents code-execution trust. Re-grant trust intentionally.
- `curioid-system-restore-journal-v1`: operational recovery metadata, not content to import from another profile.
- Service-worker caches and runtime update prompt/session keys: not project backups. Preserve the active cache and update protocol through versioned release migration instead.
- OPFS files need their own owner-aware asset inventory and verified byte export. Do not assume IndexedDB records contain all media bytes.

## Supplementary source findings — protected recovery tree, 14 December 2026

A focused source review of the protected recovery tree (commit
`4fb229efa31144272f51c03135b5de3475507421`, page metadata `v0.1.625`)
found additional direct localStorage owners beyond the initial migration
matrix. These are source names only; no visitor profile or browser storage was
opened.

### Additional exact localStorage keys

| Owner | Exact key | Meaning / treatment |
|---|---|---|
| Shared assistant | `curioid-sandbox-assistant-persona-v1` | Saved Sandbox assistant persona |
| Shared presentation | `curioid-motion-enabled` | User motion preference |
| Shared presentation | `curioid-motion-fps-v1` | Legacy frame-rate preference |
| Shared presentation | `curioid-motion-fps-choice-v2` | Current frame-rate choice |
| Shared presentation | `curioid-app-display-scale-v1` | User display scale |
| Shared audio | `curioid-master-volume` | Site-wide master gain |
| Curioids | `curioids_save_v4` | Legacy Curioids save namespace; retain its original format until its app-owned transform is accepted |
| Curioids | `curioid-egg-hunt-enabled-v1` | Egg Hunt enabled state |
| Curioids | `curioid-egghunt-unlocked-v1` | Egg Hunt unlock state |
| Curioids | `curioids-egg-hunt-guide-seen-v1` | Guide acknowledgement |
| Shared site | `curioid-important-notes-seen-v1` | Important-notes acknowledgement |

These exact names have been added to the bounded read-only preflight
allowlist. This does not enable automatic migration or change any source
write owner.

### Bounded dynamic key families

The source builds these keys with stable experience/folder identifiers:

- `curioid-project-preferences-v2:<experienceId>`
- `curioid-assistant-mode-v1:<experienceId>`
- `curioid-assistant-voice-v1:<experienceId>`
- `curioid-exchange-seen-<experienceId>-<folderId>`

The read-only adapter now accepts only a complete caller-supplied key matching
one of four anchored, bounded slug patterns. It still cannot enumerate keys,
read by prefix, write or remove data. App owners must supply the exact ID they
intend to inspect. This is intentionally narrower than a wildcard scan.

### Explicit exclusions confirmed from source

- `curioid.doors98.curioapp-trusted-publishers.v1` is a publisher-trust
  store. Trust does not transfer with a backup and must be granted again
  after review; it is deliberately absent from the portable reader allowlist.
- `curioid-exchange-sync` is a cross-tab change signal containing a timestamp,
  not Exchange content; it is deliberately excluded.
- `curioid-worker-recovery-<release>` lives in sessionStorage and is a
  one-time service-worker recovery marker, not durable user data.
- DUO invite secrets and TURN configuration remain session-only, as recorded
  above. Web Locks names are coordination identifiers, never storage keys.

### Binary and browser-owned asset boundary

Aether stores binary attachments in the OPFS root directory
`aether-assets-v1`; the authoritative references belong to
`aether-os-local-v1.assets`. Source validation constrains filenames to
`a_<id>_<suffix>.bin` and bounds an individual file to 64 MiB, total assets
to 120 MiB and the file count to 5,000. The file bytes must be read and
verified separately from IndexedDB metadata. Metadata-only backup is not a
complete Aether backup. UMBRA's `curioid-umbra-studio-v1` IndexedDB source is
also confirmed in its owning module and remains in the explicit DB inventory.

The new source-backed verifier checks these discovered names against their
actual legacy owner modules, tests positive reads through complete dynamic
keys, and rejects traversal-like identifiers and the trust/transient
exclusions. This improves the preflight inventory only; all app-specific
payload transforms, binary migrations and read-back acceptance remain open.

## Not yet audited

- Dynamic database creators inside extension packages.
- Legacy per-game sub-schema mapping inside DUO's single profile payload remains partial: the current browser suite now reloads/resumes every eligible game that exposes the post-action saved-match contract, but historic action-log aliases/formats and non-eligible games still need owner-specific mapping and read-back fixtures.
- Full OPFS directory/filename map for every app.
- Exact file-handle/Blob content boundaries for Browser Vault, Desktop files, Exchange and UMBRA.
- Full localStorage key migration matrix for every app.
- App-level schema downgrade/upgrade support in the new runtime.

These are blockers to enabling automatic visitor migration, not blockers to building the isolated 2.0 storage contracts.


## 2.0 read-only preflight policy

The current allowlist is implemented in `src/lib/storage/legacy-readers.ts`. Every database is paired with an exact owner label, expected schema version and allowed object-store list. The Downloads connection database is catalogued but not portable and is refused by the reader. The source module requires IndexedDB database enumeration before it opens any legacy DB. It does not open a nonexistent DB, does not request a version upgrade, and aborts an unexpected creation/upgrade event. Each store read requires exact string/number primary keys supplied by the owning app. The localStorage adapter similarly reads only exact source-verified keys and has read-size limits.

This is not yet a full migration runner. Per-app key discovery, bounded binary export, reference conversion, versioned transforms and read-back acceptance remain app-owned pilot work. The original databases and keys remain the only active legacy write owners.


### DUO 2.1 profile sub-schema acceptance fixture — 14 December 2026

The Chromium acceptance fixture in `v2/scripts/verify-duo-browser.mjs` now seeds a synthetic legacy `duo-ultra-v2` profile containing:
- Per-game statistics for both `memory-crew` and `memory-duel`, verifying canonical-ID merging and sum/max rules for played, wins, losses, draws, rating, rated games and peak rating.
- A metadata-only history result under the legacy alias, verifying it is retained as canonical `memory-duel` history with `variant: coop` and `replayUnavailable: true` rather than inventing replay actions.
- A bounded saved-match snapshot, an in-progress best-of series, an in-progress five-game Arcade Night and a daily-challenge record.
- Read-back assertions against `curioid-duo-profile-v1`, while checking that the exact original `duo-ultra-v2` serialized value is unchanged.
- Top-level preferences: name/friend, bot level, explicit sound preference, muted state, animation setting, volume and sort order; associated UI states are also read back.
- The full DUO backup JSON is exported through the browser UI, validated against the normalized profile, and restored after intentional preference mutations. The restored profile's identity, settings, favorites/recents, history, game statistics, saved match, best-of, Arcade Night and daily challenge are compared with the export.
- A separate synthetic malformed-profile fixture exercises invalid names, friend/bot/mode values, numeric bounds, duplicate/unknown IDs, malformed history, alias statistics, invalid saved match/series/Arcade Night, bad challenge dates/counts and invalid sound/motion/volume/sort values. Normalized results are checked in storage and the UI; the legacy raw source remains byte-for-byte unchanged.

The source contract verifier also requires the profile's history, statistics, saved-match, series, Arcade Night and challenge normalizers to remain in the startup path. This is a bounded fixture for the profile-level sub-schemas, not proof that all 78 game-specific snapshot/action formats have individual migration fixtures. Peer invitation/session state remains session-only and must not be copied as persistent profile data.

**Status:** implemented and exact-head CI-verified on `7f2dcc90842d0ce31f4298b75ddbf1063908c5f4`. Push workflow [49392086751](https://github.com/stelioswinters/curioid/actions/runs/49392086751) and pull-request workflow [49392101412](https://github.com/stelioswinters/curioid/actions/runs/49392101412) both passed 76/76 steps. This verifies the enumerated profile-level sub-schemas and real backup/restore path with synthetic data; it does not certify every per-game snapshot/action schema or the physical two-device network gate.


### DUO 2.1 all-eligible saved-match reload/resume acceptance — 15 December 2026

The 78-game audit captures the actual validated post-action saved-match envelope for each eligible game. The browser acceptance writes each envelope to `curioid-duo-profile-v1`, performs a real page reload, calls `resumeSavedMatch` and checks:
- The exact active game ID.
- The exact saved action count.
- Deep equality of the restored game-specific snapshot.
- The retained saved-match profile envelope.
- A unique fixture per eligible game and exact parity between the resumed fixture count and `postActionSaveEligible`.

This does not manufacture fixtures for games without the post-action saved-match contract, nor does it fully map historical replay/action-log formats.

The matrix exposed randomized-opening assumptions in the Tic-Tac-Toe, Connect Four, Gomoku, Domineering and Hex validators. The generated DUO 2.1 transforms now calculate valid player counts and next-turn parity using the opening player reconstructed from the persisted seed. The protected root `duo.html` and original source-pinned modules remain unchanged; the 2.1 builder and verifier assert the source strings and replacements.

The backup import route also now waits for the lock-protected profile save/read-back and refreshes the bot preference control before announcing success.

**Exact-head status:** source `315b969c67d3cf1fa03c1e934a53f04d780e7253`; push [49428263149](https://github.com/stelioswinters/curioid/actions/runs/49428263149) and PR [49428273308](https://github.com/stelioswinters/curioid/actions/runs/49428273308) both passed 76/76 steps. Physical two-device multiplayer and non-eligible/historical per-game formats remain open.
