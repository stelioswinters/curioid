# Legacy storage inventory for CURIOID 2.1

**Source:** verified `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip`  
**SHA-256:** `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`  
**Purpose:** migration planning only. This file does not authorise a live profile scan or migration.  
**Cross-branch recovery map:** [`.github/MIGRATION-RECOVERY-INDEX.md`](../../../.github/MIGRATION-RECOVERY-INDEX.md)


**Live status - 19 December 2026:** Verified candidate source head `fe8a1ea8cccf7af74962d1b9748aadb2ca3d295c` passed exact-head push workflow [50532632225](https://github.com/stelioswinters/curioid/actions/runs/50532632225) and PR workflow [50532636203](https://github.com/stelioswinters/curioid/actions/runs/50532636203), both 76/76 with zero failures and zero skipped steps. The permanent v2 source-owner audit scans 172 source files, identifies six direct storage-owner files, and reports zero unclassified direct accesses and zero missing expected owner APIs. Image Lab's `curioid-creative-studios-v2` library has a portable JSON archive and additive restore with manifest/per-image SHA-256 verification; central record/OPFS backup is separate. Downloads directory handles and permissions are browser/device-bound and require reconnect. The legacy audit covers 90 source files and 12 IndexedDB descriptors; all eight dynamic IndexedDB open sites are classified and `unresolvedIndexedDbOpenArguments` is **0**. The latest scanner reports **189 distinct observed localStorage keys**, **199 observed key uses**, **186 exact allowlisted keys** and **12 bounded dynamic localStorage key families**. The TypeScript lexical resolver reports **112 unresolved localStorage argument expressions across seven non-zero modules**, grouped into **82** helper/callsite diagnostics; all 14 owner contracts remain retained and seven modules are at zero. This is migration planning only, not blanket migration authorization. No visitor data has been scanned or migrated.

## Rules

- Treat every existing database, object store, localStorage key and OPFS entry as user data until its owner is known.
- Open legacy sources read-only during inventory and migration preflight. Never upgrade their schema, clear them, rename them or delete keys from a new 2.0 route.
- Keep FileSystemDirectoryHandle, FileSystemFileHandle, permission grants, active session tokens and other browser-bound values out of portable backups. Ask users to reconnect non-portable capabilities after restore.
- Copy first, verify the destination by read-back, and leave the original intact. Do not switch an app's active write owner until a separate acceptance decision.
- Record app-level keys in owner modules, not a single guessed prefix allowlist. Preserve historical non-prefixed AURA/HYPNOGRAFT/Sandbox keys explicitly.

## 19 December automated source-audit checkpoint

- Verified on application-code head `fe8a1ea8cccf7af74962d1b9748aadb2ca3d295c`; push [50532632225](https://github.com/stelioswinters/curioid/actions/runs/50532632225) and PR [50532636203](https://github.com/stelioswinters/curioid/actions/runs/50532636203) both passed 76/76 with zero failures and zero skipped steps.
- The legacy-source scanner checks 90 protected source files, 183 allowlisted exact localStorage keys, 12 bounded dynamic localStorage key families and 12 legacy IndexedDB descriptors. The latest run reports 131 distinct observed keys and 141 observed key uses. All eight dynamic IndexedDB open sites are classified by source-backed guards and `unresolvedIndexedDbOpenArguments` is 0. The two HYPNOGRAFT descriptors without literal open calls are covered by the guarded generic opener; no database names are inferred.
- The current 2.1 scanner is a separate CI gate invoked by `npm run check:storage`. It scanned 172 v2 source files and found six direct storage-owner files, with zero unclassified direct accesses and zero missing expected owner APIs.

### Historical pre-AST computed localStorage helper trace - 19 December 2026

The 110 Doors98/shared-OS expressions split into 85 generic `key` helper arguments and 25 named arguments: restore points (8), Personal Rooms (7), Sticky Notes (5), publisher trust (2, security-only exclusion), desktop layout (2) and Recycle Bin (1). The six named arguments have literal source declarations, but they remain conservatively unresolved until lexical binding is proven. The 109 kernel expressions split into `key` (42), `tombstoneKey` (28), `fallbackKey` (16), `storageKey` (5), `change.tombstoneKey` (5), local-service prefix forms (5), and preference/workflow/package/journal forms (8). See [the full helper trace](computed-localstorage-owner-inventory.md).

### Current grouped localStorage callsite diagnostics - 19 December 2026

The green exact-head run emits **82 groups** for **112** unresolved computed/parameterized arguments across seven non-zero modules. Each group contains the storage method, argument form, containing helper/callback chain, bounded argument and callsite text, and exact source lines. The DUO inline-script probe is now source-classified, so no unresolved HTML-only DUO storage arguments remain. No user/visitor data was read or modified.

### Current lexical localStorage result - 19 December 2026

The TypeScript AST resolver now leaves **112 unresolved argument expressions across seven non-zero modules**; all 14 source-owner contracts remain asserted, including seven modules with zero unresolved calls. The remaining distribution is Visitor Toolbox (13), HYPNOGRAFT shell (21), HYPNOGRAFT Career Suite (4), shared OS/Doors98 (17), Echonoise (4), projects-core (43) and site runtime (10). The latest Doors98 batch proves the stored-list readers/mutator (16 and 14 callers), C: fallback writer (4), shared `safeGet` cache (79) and both icon-layout loops against their exact source-owned keys. Three missing exact Doors98 preferences are now inventoried. See [the full owner and resolver report](computed-localstorage-owner-inventory.md). This current AST result supersedes older regex-only groupings; historical helper counts must not be treated as current residual counts.

### Dynamic IndexedDB open-site classification

- `hypnograft/indexeddb-store.mjs`: 1 generic `databaseName` open. The raw opener rejects every name except `hypnograft.workspace` and `dreamforger.workspace` before `IndexedDB.open`.
- `runtime/diagnostics/health-check.js`: 4 dynamic `name` opens. Each uses the temporary Health Check prefix and is deleted as a disposable diagnostic probe.
- `runtime/projects/projects-core.js`: 2 dynamic `name` opens for full-system backup snapshots. The collection loop skips names outside `OS_BACKUP_DATABASES` before invoking the snapshot opener.
- `runtime/projects/projects-core.js`: 1 dynamic `name` open in read-only inventory. It receives only browser names filtered through the fixed `CURIOID_STORAGE_DATABASES` map.
- Result: `unresolvedIndexedDbOpenArguments: 0`. The current AST-derived `unresolvedComputedArguments` baseline is **112**, representing localStorage argument expressions rather than unresolved IndexedDB opens.
- Direct owners and backup boundaries:
  - `experiences/sound-garden.ts`: localStorage key `curioid-frequency-garden-v2`, current Sound Garden save; the app provides its JSON export/recovery action. Not part of central record/OPFS backup.
  - `experiences/doors98-arcade-next-batch.ts`: four old score keys `curioid-doors98-tetris-best-v1`, `curioid-doors98-flappy-best-v1`, `curioid-doors98-hop-best-v1` and `curioid-doors98-bubble-best-v1`; read-only source values, explicit import/start-fresh choices, verified same-owner snapshots and unchanged originals.
  - `experiences/creative-studios-runtime.js`: Image Lab database `curioid-creative-studios-v2`, legacy read-only fallback `curioid-kernel-v1), and active workspace-mode preferences. The full Image Lab library has a portable owner archive with SHA-256 integrity and additive restore. The private Blob DB is separate from the central backup.
  - `lib/storage/downloads-bridge.ts`: `curioid-downloads-connection-v1`, containing a browser `FileSystemDirectoryHandle` and connection metadata only. File contents stay in the actual Downloads folder. Handle and permission grants are not portable and require reconnect/re-authorization on another profile or device.
  - `lib/storage/driver.ts`: `curioid-v2-storage-v1`, owner/namespace-scoped structured records; included in central backup.
  - `lib/storage/opfs-assets.ts`: `curioid-v2-assets`, content-addressed blobs by app owner and namespace; included in central backup.
- Creative Studio localStorage stores only the selected workspace mode, not project or image content. Sound Garden's persistent save remains app-owned; export it through the app before clearing site data.
- The v2 direct-source audit covers localStorage/sessionStorage, IndexedDB opens, OPFS roots, file-system pickers, permission calls, handle lookups, writes and deletes. New direct API sites must be assigned an owner and backup/migration boundary before CI passes.

## Current 2.1 owner database and backup boundary

- Central backup covers `curioid-v2-storage-v1` records and `curioid-v2-assets` OPFS blobs.
- Image Lab's `curioid-creative-studios-v2` stores original Blobs in an owner-scoped IndexedDB object store. Complete JSON library export/restore is now available; the archive carries a SHA-256 manifest and per-image digest, validates all data before writes, skips identical assets, remaps conflicting IDs and does not overwrite existing images.
- The Image Lab archive is a portable owner archive, not an implicit addition to the central record/OPFS backup. Keep an external copy when moving profiles or clearing browser data.
- Downloads `curioid-downloads-connection-v1` is intentionally excluded from portable backup because it holds browser-bound directory handles and permission-dependent access. Reconnect and re-authorize on the destination profile/device.
- Sound Garden's `curioid-frequency-garden-v2` is a current app-owned save with app-level JSON export/recovery; Creative Studio mode keys are preferences only.
- Doors98 old score keys remain read-only migration sources. Import Previous Best / Start Fresh is explicit per game; original keys remain unchanged.
- No dynamic IndexedDB open arguments remain unresolved. The eight dynamic open sites have source-backed owner/guard classifications, and the two HYPNOGRAFT descriptors are protected by the exact generic-opener allowlist. Continue the separate review of computed localStorage expressions and portable/non-portable value classes.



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
| Visitor Toolbox | `curioid.toolbox.notes.v1`, `curioid.toolbox.tasks.v1`, `curioid.toolbox.tickets.v1`, `curioid.toolbox.drafts.v1`, `curioid.toolbox.bookmarks.v1` | `curioid:visitor-toolbox:storage:v1` is the Web Locks coordination name, not a storage key. The five exact values are app-owned and remain read-only in preflight. Backup export files are user-triggered downloads, not localStorage records. |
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

## Supplementary source findings  -  protected recovery tree, 14 December 2026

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


### DUO 2.1 profile sub-schema acceptance fixture  -  14 December 2026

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


### DUO 2.1 all-eligible saved-match reload/resume acceptance  -  15 December 2026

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


## Source-owner reconciliation batch  -  15 December 2026

This batch compares the legacy owner modules in the protected recovery tree
with the 2.1 read-only reader. It adds exact keys only where the owner source
declares the value, and it keeps app data separate from coordination names.

### Newly covered localStorage owners

| Owner | Added exact keys / families | Treatment |
|---|---|---|
| Shared Kernel / site | `curioid-internal-clipboard-v1`, `curioid-shared-os-sounds-v1`, `curioid-exchange-handoff-history-v1`, `curioid-site-expedition-v2`, `curioid-egg-collection-v1`, `curioid-universal-app-library-v1`, `curioid-app-packages-v1` | Owner-source keys are read only when explicitly requested. App library and package registry keep their own schemas and write owners. |
| Shared site runtime | `curioid-site-favorites-v1`, `curioid-site-recents-v1`, `curioid-site-window-session-v1`, `curioid-site-memory-enabled-v1`, `curioid-user-collections-v1`, `curioid-ui-sounds:v1` | Site memory preference and bounded session/favorites/recents stay separate from project payloads. |
| Doors98 | `curioid-doors98-notes-v1`, `curioid-doors98-expert-mode-v1`, `curioid-doors98-sound-preference-set-v1`, `curioid-doors98-sound-enabled-v1`, `curioid-doors98-sound-volume-v1`, `curioid-doors98-files-v1`, `curioid-doors98-recycle-v1`, `curioid-doors98-user-rooms-v1`, `curioid-doors98-restore-points-v1`, `curioid-doors98-startup-apps-v1`, `curioid-doors98-app-favorites-v1`, `curioid-doors98-app-recent-v1`, `curioid-doors98-window-bounds-v1`, `curioid-doors98-appointments-v1`, `curioid-doors98-sticky-v9`, `curioid-doors98-habits-v1` | User notes, files/recycle metadata, rooms, settings and small app records remain under the Doors98 owner. File bytes and browser capabilities are handled separately from these string keys. |
| Doors98 settings | Exact `curioid-doors98-*` settings keys for wallpaper, accent, scale, clock format, labels, confirmation, icon/font style, texture, window shape/titlebar, dock/taskbar geometry and tone, window alpha/shadow, motion, compact dock, contrast, large text and sound | Explicit finite list; no wildcard prefix reader. |
| Creative tools | `curioid-color-alchemist-palette-v1`, `curioid-idea-seeds-v1` | Separate owner records; preserve their original JSON schema. |
| Food Foundry | `curioid-food-foundry-v1`, `curioid-food-foundry-v2`, `curioid-nourish-os-theme-v1`, `curioid-nourish-icon-layout-v1` | Current and historical cookbook keys plus independent presentation settings; legacy bytes remain untouched. |
| Curioids | `curioids_save_v4`, `curioid-egg-collection-v1`, `curioids_audio_v1`, `curioids-egg-hunt-guide-seen-v1` | Arena, shared collection/audio preferences and guide acknowledgement retain the app owner. |
| Visitor Toolbox | `curioid.toolbox.notes.v1`, `curioid.toolbox.tasks.v1`, `curioid.toolbox.tickets.v1`, `curioid.toolbox.drafts.v1`, `curioid.toolbox.bookmarks.v1` | Five individual records replace the incorrect lock-name entry in the earlier matrix. |

### Bounded dynamic owner keys

- `curioid-user-desktop-v1:<experienceId>`: one exact, validated experience identifier.
- `curioid-local-service-v1:<owner>::<service>::<recordId>`: owner-scoped fallback record mirror; service is one of `personal-items`, `schedule`, `collections`, `asset-library`, `notifications` or `search-index`.
- `curioid-local-service-delete-v1:<owner>::<service>::<recordId>`: matching deletion/revision fence. The key must be requested explicitly; no prefix scan or enumeration is exposed.

The owner-specific import journal `curioid-local-data-import-journal-v1:<owner>`
is operational recovery metadata and is excluded from portable reads. The
system restore journal and Web Locks names are also excluded. In particular,
`curioid:visitor-toolbox:storage:v1` and
`curioid:user-collections-write-v1` are locks, not values.

### IndexedDB capability boundary: Doors98

The source schema `Doors98_C_Memory` version 2 historically includes
`items`, `restoreJournal` and `handles`. The current Doors98 upgrade code
explicitly clears the historical `handles` store. It contains browser-bound
filesystem handles, not portable user records. The 2.1 read-only descriptor now
records `handles` as a known but non-portable store and rejects a request for
it before opening a database. Only `items` and `restoreJournal` remain
approved preflight targets. This does not upgrade, clear or mutate a visitor's
existing database.

### Verification boundary

The source-contract suite now pins the above key names to their owning legacy
modules, tests representative exact and dynamic-key reads, and rejects lock
names, invalid owner/service boundaries and the Doors98 handle store. The
preflight still performs no writes, no key enumeration and no automatic
migration. This is a source inventory expansion, not completion of the full
binary/OPFS/app-transform matrix.

Remaining in this workstream: audit every dynamic database creator and app
extension, reconcile Aether's OPFS generations and all other OPFS roots,
confirm Blob/file-handle boundaries for Browser Vault, Desktop files,
Exchange, UMBRA and Doors98, and implement owner-approved bounded transforms
with destination read-back while preserving each original source.


## Shared Kernel and Doors98 storage reconciliation  -  batch 2

The second source pass adds three persistent Shared Kernel records:
`curioid-kernel-audit-history-v1` (metadata-only audit history),
`curioid-app-imported-manifests-v1` (user-imported component manifest
metadata), and `curioid-sandbox-arcade-recipes-v1` (local discovery
progress). It also includes the three retired shared desktop/clipboard
recovery keys `clipboard-board-v1`, `desktop-shell-v1` and
`desktop-window-session-v1`, which remain listed by the legacy system
backup owner for user-controlled recovery.

The Doors98 inventory now covers its previously missing notes, editor
drafts, companion history/memory/preferences, registry, clipboard, archive,
atlas visits, utility records, field observations, task lists, world clocks,
and game high scores. Both active desktop layout and legacy fallback
generations are retained: `layout-free-v9`, `layout-free-v8` and
`layout-grid-v7`. The app-owned strings are still requested one-by-one;
this is not a prefix-based localStorage export.

### New bounded records

- `curioid-app-package-data-v1:<appId>`: the installed declarative package
  ID follows the same 3–40 character validator as the source installer.
- `curioid-doors98-ide-draft-<language>`: only `javascript`, `html`,
  `css` and `json`.
- `curioid-doors98-ide-source-only-<extension>`: a bounded 1–10 character
  lowercase file extension; it stores a source-only draft, not an executable
  extension or installed code. The key must be supplied in full.

### Explicit exclusions: permissions and journals

The Connect package permission, field-grant and epoch keys are excluded:
`curioid-app-package-connect-enabled-v1`,
`curioid-app-package-connect-fields-v1` and
`curioid-app-package-connect-epochs-v1`. Provider grants are consent and
authorization, not portable app content. A destination profile must start
without inherited grants and require a fresh provider approval. The Doors98
publisher trust registry (`curioid.doors98.curioapp-trusted-publishers.v1`)
is likewise excluded. Web Locks coordination strings and
`curioid-system-restore-journal-v1` / owner-scoped import journals are also
operational state and must never be treated as user records.

## Binary and OPFS ownership reconciliation

| Owner | Legacy / current location | Format and boundary |
|---|---|---|
| Aether (legacy) | IndexedDB `aether-os-local-v1` stores `workspaces` and `assets`; OPFS root `aether-assets-v1` | Generated IDs are `a_<base36-time>_<random>`; OPFS file names are the same ID plus `.bin`. Metadata stays in the `assets` store. The existing backup contract accepts only the matching `.bin` filename convention, with 64 MiB per file, 120 MiB aggregate and 5,000-file bounds. When OPFS is unavailable, the source has an IndexedDB Blob fallback. No other legacy Aether filename generation was found in the audited source. |
| CURIOID 2.1 shared asset service | OPFS root `curioid-v2-assets/<appId>/<sha256(namespace)>/<sha256(blob)>.blob` | Per-app, per-namespace SHA-256 content addressing. New files are immutable; the service checks the existing and written byte size/hash and returns an owner/namespace-bound reference. Unreferenced blobs are intentionally retained; garbage collection is not enabled. |
| Espen Pro (2.1) | Shared asset service, contract-specific namespace | Media values are `File`/`Blob`; one media item is capped at 256 MiB. The project record references `media-<sourceId>`; retrieval verifies the content-addressed reference through the shared asset service. This is a new 2.1 owner, not a second legacy OPFS root. |
| Doors98 | IndexedDB `Doors98_C_Memory` | The historical `handles` store holds browser filesystem capabilities and is explicitly refused by the preflight. It is not flattened into a portable file or a path string. |
| Downloads connection | IndexedDB `curioid-downloads-connection-v1` | Entire database remains non-portable because it contains an origin/device-bound directory handle and requires a user-initiated reconnect on the destination profile. |
| Desktop files / Browser Vault / Exchange | Owner-specific IndexedDB records | Structured-cloned `Blob` and byte content must be retained as bytes with owner metadata and integrity read-back; any embedded FileSystemHandle is a separate capability that requires a reconnect/permission step. A descriptor being readable does not mean an embedded handle is transferable. |
| UMBRA / Hypnograft | Owner-specific document or workspace records | Their audited legacy paths are document/workspace metadata, not independent OPFS directories. UMBRA layer payloads remain inside the document representation; do not infer a separate binary-root migration. |

The old Aether `aether-assets-v1/*.bin` layout and the current 2.1
`curioid-v2-assets` content-addressed layout are separate formats. Do not
rename/copy one into the other blindly. Migration must preserve the workspace
or project metadata owner, calculate a verified content hash, write to the
destination namespace, read back and compare the bytes/hash, then retain the
original until the app-specific acceptance and rollback window are complete.

The source-contract suite now checks both Aether's historical filename
writer and the current 2.1 OPFS path, SHA-256 read-back and Espen Pro's
256 MiB boundary. Aether's browser recovery test and the broader push/PR
browser workflows exercise actual OPFS behavior. These inventory checks
do not authorize production migration.


## Binary inspection and reconnect gate  -  batch 3

The read-only reader now exports `inspectLegacyValuePortability()` for an
owner-selected structured-clone value. It recursively checks plain objects,
arrays, Maps and Sets without invoking getters or host permission APIs.

- Blob and File values are reported with their path, byte length and MIME type.
- ArrayBuffer, typed-array and DataView values are reported with the exact
  byte length (including byte offsets for views); their bytes are not flattened.
- Nested FileSystemFileHandle and FileSystemDirectoryHandle values make the
  inspection non-portable and identify their paths. The scanner never calls
  `getFile()`, `createWritable()`, `requestPermission()` or directory APIs.
- Accessors, inspection limits and other incomplete scans fail closed as
  `portable: false`; an incomplete scan is never a portability approval.

The 2.1 backup round-trip fixture now converts Blob/File/typed-array/DataView
sources to byte views at the owner boundary, uses the existing SHA-256 backup
manifest, restores them as Blob values through the owner-provided asset
writer, and verifies destination size/hash and exact byte equality. A File's
name/lastModified remain app metadata, not asset-store metadata; the owning
project record must preserve those fields separately.

This is still a safety primitive and a test contract, not an automatic migration
engine. All original source values remain untouched; capabilities must be
reconnected by the user on the destination profile.


## Binary inspection and reconnect gate  -  batch 3

The read-only reader now exports `inspectLegacyValuePortability()` for an
owner-selected structured-clone value. It recursively checks plain objects,
arrays, Maps and Sets without invoking getters or host permission APIs.

- Blob and File values are reported with their path, byte length and MIME type.
- ArrayBuffer, typed-array and DataView values are reported with the exact
  byte length (including byte offsets for views); their bytes are not flattened.
- Nested FileSystemFileHandle and FileSystemDirectoryHandle values make the
  inspection non-portable and identify their paths. The scanner never calls
  `getFile()`, `createWritable()`, `requestPermission()` or directory APIs.
- Accessors, inspection limits and other incomplete scans fail closed as
  `portable: false`; an incomplete scan is never a portability approval.

The 2.1 backup round-trip fixture converts Blob/File/typed-array/DataView
sources to byte views at the owner boundary, uses the existing SHA-256 backup
manifest, restores them as Blob values through the owner-provided asset
writer, and verifies destination size/hash and exact byte equality. A File's
name/lastModified remain app metadata, not asset-store metadata; the owning
project record must preserve those fields separately.

This is still a safety primitive and a test contract, not an automatic migration
engine. All original source values remain untouched; capabilities must be
reconnected by the user on the destination profile.


## Current 2.1 app-save and destination-store reconciliation  -  batch 4

The 2.1 application-bundle sweep adds these app-owned persistent values to
the exact-key read inventory:

| App | Exact current save values | Treatment |
|---|---|---|
| Sound Garden | `curioid-frequency-garden-v2` | Saved garden state. `curioid:frequency-garden:v2` is a Web Locks name and is excluded. |
| Liminal Vault | `liminal_vault_v3` | Existing local game save. |
| Pale Canopy | `pale_canopy_save_v10`, `pale_canopy_save_v10_backup` | Primary save and on-device pre-import/reset backup. Preserve both independently. |
| Quiet Wing | `quiet_wing_v2_save` | Per-device wing progress. |
| Resonance | `curioid_resonance_progress_v1` | Solved-room progress. |
| Stillwater | `stillwater_archive_v1` | Local best scores/archive. |
| Until 05:59 | `until_0559_save_v2` | Local persistent night-shift save. |

The Creative Studios runtime also defines `curioid-creative-studios-v2`
(version 1, `artifacts` store, indexes `bySource` and `byCreated`). This
is a **new 2.1 destination-owned database**, not a legacy source. It is
source-pinned in the verification suite and explicitly asserted absent from
the read-only legacy database descriptor list. Do not feed it into a legacy
preflight merely because its owner module uses IndexedDB.

Creative workspace tab selection is stored under the complete key
`curioid-workspace-mode-v1:<experienceId>`; this has a bounded stable-ID
pattern and still requires the caller to provide the whole key explicitly.
No browser-wide enumeration or prefix reads are introduced.


## Owner-authorized migration transaction boundary (15 December 2026)

The storage layer now exposes a reusable, opt-in migration transaction in
`src/lib/storage/migration-preflight.ts`. An owning app must supply one exact
read-only source snapshot, a stable transform ID, source schema version,
owner-scoped AppStorage destination, deterministic transform and validator.
The preview freezes and SHA-256 hashes the raw source snapshot and transformed
JSON. It is not a storage scan or an authorization to migrate.

Execution requires explicit user approval and re-reads the same source
snapshot before and after the write. It re-runs the transform, rejects a stale
source or changed transform, and requires the caller to durably persist a
safety snapshot containing the exact source snapshot and previous destination
record before any destination write. The destination uses revision-checked
compare-and-put and exact read-back. Failed verification rolls back through
compare-and-swap; newly inserted values can be removed only by the new
owner-scoped compare-and-delete operation. A concurrent edit is never
overwritten to force rollback.

The current primitive accepts bounded JSON values only (4 MiB each). Binary
Blob/File values must use the separately verified asset/OPFS transfer path;
filesystem handles, permission grants, publisher trust, locks and operational
journals remain non-portable/excluded. No legacy source key, database or
record is deleted or rewritten. Per-app transform, owner confirmation,
source fixtures, binary mapping and acceptance are still required before
any real app cutover. Automatic visitor migration remains disabled.


## Verification update  -  owner migration transaction foundation (15 December 2026)

The migration preflight and compare-and-delete implementation is now verified on
exact branch head `e3a83b4a6276ee20a4e1a54a1dfc0bd5b0a2bf89`:
- Push workflow: #49470802754  -  success, all 76 steps.
- Pull-request workflow: #49470810471  -  success, all 76 steps.
- Exact-head coverage includes strict TypeScript/build, source-contract migration tests,
  real Chromium/IndexedDB/OPFS/restore/restart, the complete responsive app matrix,
  accessibility checks, combined static release assembly and four-viewport visual
  artifacts.

Next owner-specific pilot: Borrowed Gravity's exact localStorage key
`curioid-borrowed-gravity-best` (schema v1) into its existing
`borrowed-gravity/workspace` profile (schema v1). The current app still performs
a silent first-run copy when its destination profile is absent. Replace that with
an explicit import-or-start-fresh choice and a durable same-owner safety record
before destination write; re-read and hash the exact source key, verify the
destination profile and safety record, and leave the legacy key unchanged. Keep
the migration disabled until the per-app browser acceptance passes. This is a
single-app pilot, not blanket rollout.


## Verified owner-specific migration pilot  -  Borrowed Gravity (15 December 2026)

The exact-key source `curioid-borrowed-gravity-best` now has an app-specific, explicit import-or-start-fresh path. The import preview hashes the exact v1 string value; commit re-reads the key, persists and reads back a same-owner safety record containing the exact source and prior destination before profile write, verifies destination owner/schema/payload and verifies the source remains unchanged afterward. A stale source or destination is rejected; concurrent profile creation is preserved. The fresh-profile path does not create a migration safety record. The original source key is never written or deleted.

Exact-head push #49474396600 and PR #49474402481 both passed all 76 workflow steps on `477d32887d1409cba42a21942c92cad0d6115ee6`. This is a one-app migration pilot, not blanket migration authorization.

The Room Remembers pilot is complete. Its exact source key `curioid-room-remembers-best` now has an explicit import-or-start-fresh path, same-owner rollback evidence, stale-source rejection, source preservation and live best-score read-back. Dream Index, Museum of Almost Real Things and all three Strange Archives owners now have explicit import-or-start-fresh flows in the current candidate. Exact-head CI is pending for this batch. The next code review should address Field Notes (`curioid-anomaly-state-v1`), Echonoise's eleven declared localStorage keys and UMBRA's legacy IndexedDB project plus appearance/arcade preference keys. These are bounded owners, not blanket migration permission. Moth Census was reviewed and remains read-only fallback only. Automatic visitor migration remains disabled.

## Verified owner-specific migration pilot - Room Remembers (17 December 2026)

The exact source key `curioid-room-remembers-best` uses the explicit import-or-start-fresh flow. Import re-reads the exact source, writes and verifies a same-owner recovery record before the destination profile, rejects stale source/destination changes, preserves the original key, and updates the game's live in-memory best score with read-back. The route and migration browser journey passed in the full 76-step application workflow on code head `34f8d601d2eeb31b2c85c5aed666b3de70b3e55e`; it also passed the One-Button/Doors98/Room Remembers browser checks in PR workflow [50310201980](https://github.com/stelioswinters/curioid/actions/runs/50310201980) on current candidate `cbbdd514e4f725ad25ed30d6df3f5f045728374a`.

## Verified owner-specific migration pilot - One-Button Ritual (18 December 2026)

The exact source key `curioid-ritual-best-chain-v4` now requires an explicit import-or-start-fresh choice. Import uses the owner migration preview/commit transaction, saves and reads back a durable same-owner rollback snapshot before writing the 2.1 best-chain record, verifies the live best-chain value, rejects source/destination changes after preview, and leaves the original source key byte-identical. Starting fresh creates a zero baseline without importing or altering the legacy key. Malformed or concurrently-created destination records are preserved read-only rather than overwritten.

The One-Button Ritual source contract and Chromium journey passed in the exact-head PR workflow [50310201980](https://github.com/stelioswinters/curioid/actions/runs/50310201980), 76/76 steps, on code head `cbbdd514e4f725ad25ed30d6df3f5f045728374a`. The matching push workflow [50310192358](https://github.com/stelioswinters/curioid/actions/runs/50310192358) is finishing its full rerun; its One-Button Ritual browser step passed and 68 steps had succeeded with no failures at the last update. This is an app-specific pilot, not blanket migration authorization.

## Remaining owner-specific migration review

The following modules still copy some read-only legacy state into their new owner store automatically on first use and need a deliberate review before the inventory can be marked complete:

- Dream Index: v3 current notebook and v2 fallback notebook.
- Museum of Almost Real Things: saved favorite indices.
- Strange Archives: owner-specific saved-record index keys.
- UMBRA: appearance and arcade preferences.

Continue with exact source-owner boundaries and small app-specific batches. Keep every legacy source read-only and preserve malformed or unknown records. No global migration sweep is authorized.

## Implemented owner-specific migration batch - Dream Index, Museum and Strange Archives (18 December 2026)

The current candidate replaces automatic first-use copies with explicit owner choices for:

- Dream Index: exact v3 current notebook and v2 fallback keys, preserving the original v3/v2 merge and raw-record recovery behavior.
- Museum of Almost Real Things: exact favorites key, stable artifact IDs and durable same-owner rollback evidence.
- Atlas of Unclaimed Names: `curioid-atlas-claims-v1`, owner `atlas-unclaimed`.
- The Office of Missing Minutes: `curioid-missing-minutes`, owner `missing-minutes`.
- The Registry of Unreturned Doors: `curioid-unreturned-doors`, owner `unreturned-doors`.

Each Strange Archives owner keeps its own storage namespace and versioned transform. Import re-reads the exact source, writes and verifies a same-owner safety record before the destination profile, leaves the original source unchanged and rejects stale previews. Start fresh does not import the source or create an import rollback record. The expanded Chromium tests cover import, start-fresh, stale-source rejection, malformed-source read-only behavior, reload and original-key preservation for each owner.

Historical candidate head `b819e5bed39ab254d2f4ded1e90433a813d517d5` is superseded by the verified combined migration checkpoint `d004c5a` recorded in the live status above.

## Owner-specific first-use migrations implemented

- Field Notes: explicit import/start-fresh for `curioid-anomaly-state-v1`, with owner-specific transform, rollback evidence, source re-read and source preservation.
- Echonoise: explicit import/start-fresh for its eleven exact legacy keys, grouped into app-owned session, songbook, lexicon, arcade and preference records with rollback and source-preservation checks.
- UMBRA: explicit import/start-fresh for its legacy IndexedDB project and appearance/arcade preference keys, using separate owner plans and rollback evidence.
- Moth Census: explicit import/start-fresh for its legacy best-score key, using a deterministic transform, same-owner rollback snapshot, destination read-back and source preservation.

## Remaining inventory and recovery work

- Reconcile all app-owned localStorage keys, including computed/template-string arguments and owner namespaces.
- Inventory dynamic IndexedDB database and store creation, schema versions, object-store indexes, binary Blob/File references and ownership boundaries.
- Complete OPFS path and key mapping, including references from app records to binary payloads.
- Classify browser-bound file/directory handles, permissions, active sessions, trust tokens and invite secrets as reconnect/re-authorize capabilities rather than portable records.
- Add bounded, owner-specific transforms only where the source owner and schema are proven. Test synthetic fixtures, destination read-back, idempotent restart, interrupted writes, source preservation and rollback.
- Keep blanket visitor migration disabled. No real visitor dataset exists or is needed for this new site.
