# Computed localStorage argument owner inventory

**Date:** 19 December 2026  
**Repository:** `stelioswinters/curioid`  
**Working branch:** `rebuild/curioid-2.0-foundation`  
**Source snapshot audited:** `d6992f5e672ebf16200206acb964e8d3bde9c6e1`  
**Verifier:** [`v2/scripts/verify-legacy-storage-surface.mjs`](../../scripts/verify-legacy-storage-surface.mjs)

## Scope and result

The legacy source scanner covers 90 protected root-source files. Its first file-wide literal resolver reported **321 computed or parameterized localStorage argument expressions**, but a scope-conservative correction found 33 additional calls that could be falsely resolved through parameter-name or duplicate-declaration collisions. The verifier now refuses to resolve any identifier that is a function parameter or has duplicate literal declarations in that source file. A full recount across all 90 files also surfaced two additional owner modules missed by the provisional 344 estimate: Creative Tools (3 calls) and Web Experiments (7 calls). The current inventory is **354 expressions across 14 source modules**, with exact per-file counts and owner-boundary assertions in the storage CI verifier.

This is an owner-module inventory, not proof that every dynamic value has been resolved to one exact key. It does not authorize migration, does not scan a visitor profile and does not change stored data. Do not interpret 354 as 354 separate keys, 354 IndexedDB opens or 354 missing records. The earlier 321 count was an undercount caused by file-wide scope ambiguity; the first scope-only estimate of 344 was also incomplete because it omitted 10 calls in Creative Tools and Web Experiments. All 33 additional calls remain conservatively unresolved until their caller-to-key paths are proven. The eight dynamic IndexedDB open sites are separately classified; their unresolved-open count remains zero.

## Source owner map

| Source module | Expressions | Owner and verified boundary |
|---|---:|---|
| `apps/tools/visitor-toolbox.js` | 18 | Visitor Toolbox. Five fixed namespaces for notes, tasks, tickets, drafts and bookmarks. The write path rejects any key not in `Object.values(STORE)`; snapshots, cross-tab locks and restore read-back protect the lists. |
| `duo.html` | 3 | DUO local QA probe. The parameterized calls are the temporary `duo-qa-probe` write/read/remove in `localEnvironmentChecks`. The persistent profile uses `curioid-duo-profile-v1`; the retained legacy profile key is `duo-ultra-v2`. |
| `hypnograft/app.js` | 27 | HYPNOGRAFT shell. Archive, Studio and epoch namespaces are governed by `hypnograft/storage-keys.mjs`, including current and legacy names. That module copies verified legacy values and retains the original source. |
| `hypnograft/career-suite.js` | 4 | HYPNOGRAFT Career Suite. The career-draft and Studio keys are aliases of the canonical `HYPNOGRAFT_STORAGE_KEYS` map, not independent free-form namespaces. |
| `runtime/projects/categories/projects-category-creative-tools.js` | 3 | Creative Tools palette and saved Idea Seeds. Color Alchemist and Idea Seeds use separate fixed namespaces; palette commits use a dedicated lock, source re-read and read-back verification. |
| `runtime/projects/categories/projects-category-operating-systems.js` | 110 | Doors98 and shared operating-system binders. Parameterized safe read/write, list, restore, Personal Rooms, app-preference and icon-layout helpers. Calls must resolve to source-backed exact keys or one of the eleven bounded legacy key families. Exact caller-to-key reconciliation remains open. |
| `runtime/projects/categories/projects-category-strange-archives.js` | 8 | Strange Archives collections. Museum favorites, Missing Minutes claims, Unreturned Doors visits and Atlas claims use separate owner namespaces. Collection writes pass through a shared lock, validator and bounded serializer. |
| `runtime/projects/categories/projects-category-tiny-games.js` | 13 | Tiny Games per-game best records. The shared helper accepts a key parameter; writes use a cross-tab lock and read-back verification. The game-owned call-site key list still needs a complete enumeration. |
| `runtime/projects/categories/projects-category-web-experiments.js` | 7 | Web Experiments Dream Index fragments and Kineta Hyperion champion records use separate fixed namespaces; the shared `storageKey` identifier remains unresolved until each caller is explicitly traced. |
| `runtime/projects/os/projects-os-aether.js` | 6 | Aether workspace index. localStorage uses the fixed `aether-os-workspace-index-v1` recovery index; workspace records are held in the `aether-os-local-v1` IndexedDB `workspaces` store. |
| `runtime/projects/os/projects-os-echonoise.js` | 23 | Echonoise Studio. Current session, songbook, lexicon-study, prior Echo/Choir pattern and arcade-stat keys are separate app-owned namespaces; generic arguments flow through guarded write/restore helpers. |
| `runtime/projects/os/projects-os-food-foundry.js` | 4 | Food Foundry. Current `curioid-food-foundry-v2`, retained `curioid-food-foundry-v1` and theme `curioid-nourish-os-theme-v1` namespaces are distinct. |
| `runtime/projects/projects-core.js` | 109 | CURIOID kernel and cross-experience services. Includes owner/service/record-scoped local-service fallback keys and tombstones, app-package data keys, shared user preferences, workflow state and the system-restore journal. The source validates service IDs and record ownership; app-package and backup call sites still require explicit family reconciliation. |
| `runtime/site-runtime-current.js` | 19 | Site-level session, recents, memory preference, user collections, global audio/UI preferences and controlled recovery imports. Update-prompt leases and active-release epochs are operational exclusions, not visitor content. |

**Total:** 354 expressions across 14 modules (18, 3, 27, 4, 3, 110, 8, 13, 7, 6, 23, 4, 109, 19). The verifier fails when the total, per-module count or any source-boundary assertion changes, so new computed calls cannot silently fall outside this inventory. Ambiguous names now remain unresolved rather than inheriting an unrelated file-level literal.

## Largest-owner call-site trace - 19 December 2026

### Doors98/shared operating-system module: 110 expressions

The scope-conservative argument-name split is now source-backed:

| Argument name | Calls | Source evidence and treatment |
|---|---:|---|
| `key` | 85 | Generic helper parameter used by `safeGet`, `safeSet`, `safeSetUnlocked`, stored-list read/mutate helpers, C: fallback loading and per-program ID-list helpers. The helper is deliberately generic; the next proof is each call site's exact key or reviewed bounded family. |
| `restoreKey` | 8 | Fixed `curioid-doors98-restore-points-v1` restore-point list. It must remain distinct from the in-progress system-restore journal. |
| `userRoomsKey` | 7 | Fixed `curioid-doors98-user-rooms-v1` Personal Rooms directory. |
| `stickyKey` | 5 | Fixed `curioid-doors98-sticky-v9` Sticky Notes board. |
| `publisherTrustKey` | 2 | `curioid.doors98.curioapp-trusted-publishers.v1`, a security capability. Exclude from ordinary app-data migration; trust must be explicitly re-established. |
| `iconLayoutKey` | 2 | Fixed current `curioid-doors98-layout-free-v9` layout key, with the separate retained `v8` compatibility key. |
| `recycleKey` | 1 | Fixed `curioid-doors98-recycle-v1` Recycle Bin namespace, paired with the C: files key. |
| **Total** | **110** | **85 generic argument calls and 25 named-key calls.** |

The six named variables are declared with literal source values in the OS module, but the file-wide regex resolver cannot prove lexical binding. They remain conservatively unresolved until the scanner can bind the call to its actual declaration. The 85 generic-key calls still need caller-to-key reconciliation. This split is a work map, not a claim that 110 different keys exist.

### CURIOID kernel module: 109 expressions

| Argument form | Calls | Owner boundary |
|---|---:|---|
| `key` | 42 | Shared kernel preference and owner/service/record helper arguments. Resolve by the nearest function binding and its validated service/owner parameters. |
| `tombstoneKey` | 28 | Local-service deletion/visibility/quarantine markers, paired to the exact fallback record and revision. |
| `fallbackKey` | 16 | Local-service fallback mirror records under the dedicated prefix. |
| `storageKey` | 5 | Sound preferences and app-package operation snapshots; exact local variable/call-site binding required. |
| `change.tombstoneKey` | 5 | Import/restore marker changes; only clear the marker when the recorded expected bytes/revision match. |
| `CURIOID_LOCAL_SERVICE_PREFIX + key` | 3 | Exact local-service mirror namespace; the key is validated before use. |
| `CURIOID_LOCAL_SERVICE_TOMBSTONE_PREFIX + record.key` | 2 | Exact matching deletion/visibility marker for the validated local record. |
| `preferenceKey` | 2 | Per-experience workspace-mode preference. |
| `kernelLocalImportJournalStorageKey(owner)` | 1 | Owner-scoped local import journal. |
| `CURIOID_WORKFLOW_STORAGE` | 1 | Fixed workflow-library namespace. |
| `CURIOID_WORKFLOW_HISTORY_STORAGE` | 1 | Fixed workflow-history namespace. |
| `SMART_HANDOFF_HISTORY_KEY` | 1 | Fixed Smart Handoff history namespace. |
| `curioidAppPackageDataKey(id)` | 1 | Validated app-package data namespace. |
| `dataKey` | 1 | App-package data snapshot key already derived by the package-key builder. |
| **Total** | **109** | **Shared owner/service, tombstone, fallback, workflow, preference and package helpers.** |

The six local-service IDs remain constrained by `CURIOID_LOCAL_SERVICE_IDS`; owner, service and record identity are not interchangeable. The current source also validates record shape and uses tombstones as revision/visibility fences. This grouping must not be used to import deletion markers or permissions as ordinary app records.

## Bounded dynamic localStorage key-family source map - 19 December 2026

All **11** regex-bounded dynamic localStorage families in `v2/src/lib/storage/legacy-readers.ts` have now been cross-referenced to their source key builders in the current branch. This is a key-family/owner map, not a bulk list of actual user records. It confirms the builders and validation boundaries; it does not mean all 354 computed/parameterized calls are resolved or that any data should be migrated without owner/schema proof.

| # | Owner | Bounded key family (exact verifier pattern) | Source builder / boundary |
|---:|---|---|---|
| 1 | `curioid-core` | `^curioid-project-preferences-v2:[a-z0-9][a-z0-9-]{0,95}$` | `runtime/projects/projects-core.js`, `bindProjectUtilities(root, id)`: the complete stable experience `id` is appended to the fixed prefix. |
| 2 | `curioid-core` | `^curioid-assistant-mode-v1:[a-z0-9][a-z0-9-]{0,95}$` | `runtime/projects/projects-core.js`, shared assistant panel: `experienceId` selects the experience-specific mode. |
| 3 | `curioid-core` | `^curioid-assistant-voice-v1:[a-z0-9][a-z0-9-]{0,95}$` | Same assistant panel; automatic voice preference is isolated by the same validated `experienceId`. |
| 4 | `curioid-exchange` | `^curioid-exchange-seen-[a-z0-9][a-z0-9-]{0,63}-[a-z0-9][a-z0-9-]{0,63}$` | `runtime/projects/projects-core.js`, Exchange `refreshCounts` / `refresh`: combines the exact experience `id` and active/folder `id`; owner is Exchange, not a global preference. |
| 5 | `curioid-core` | `^curioid-user-desktop-v1:[a-z0-9][a-z0-9-]{0,95}$` | `runtime/projects/projects-core.js`, per-experience desktop preference binder: the full validated `experienceId` builds `prefKey`; saved shape is separately validated. |
| 6 | `curioid-core` | `^curioid-local-service-v1:[a-z0-9][a-z0-9._-]{0,95}::(?:personal-items|schedule|collections|asset-library|notifications|search-index)::[a-z0-9](?:(?!::)[a-z0-9._:-]){0,95}$` | `kernelLocalRecordKey(owner, service, id)` plus `CURIOID_LOCAL_SERVICE_PREFIX`. The service must be one of the six IDs in `CURIOID_LOCAL_SERVICE_IDS`; owner/service/record identity and record structure are validated before use. |
| 7 | `curioid-core` | `^curioid-local-service-delete-v1:[a-z0-9][a-z0-9._-]{0,95}::(?:personal-items|schedule|collections|asset-library|notifications|search-index)::[a-z0-9](?:(?!::)[a-z0-9._:-]){0,95}$` | `kernelLocalRecordIsDeleted` / `kernelLocalFallbackIsQuarantined` use `CURIOID_LOCAL_SERVICE_TOMBSTONE_PREFIX` with the exact same validated record key. These are deletion/visibility/revision fences, not ordinary app records; never import them as content. |
| 8 | `curioid-app-packages` | `^curioid-app-package-data-v1:[a-z][a-z0-9-]{2,39}$` | `curioidAppPackageDataKey(id)` in `runtime/projects/projects-core.js`: package ID must pass the app-package validator; the full generated key is supplied to the guarded package-data read/write path. |
| 9 | `doors98` | `^curioid-doors98-ide-draft-(?:javascript|html|css|json)$` | `runtime/projects/categories/projects-category-operating-systems.js`, Language Studio `draftKey()`: only the four supported runnable built-in formats are included. |
| 10 | `doors98` | `^curioid-doors98-ide-source-only-[a-z0-9]{1,10}$` | Same Language Studio `draftKey()`: key suffix is the bounded filename extension for source-only imports; it does not enumerate filenames or grant execution support to those formats. |
| 11 | `curioid-core` | `^curioid-workspace-mode-v1:[a-z0-9][a-z0-9-]{0,95}$` | `runtime/projects/projects-core.js`, creative workspace-mode tabs: `parentId` is read from the mounted experience root and becomes the full `preferenceKey`. |

**Reconciled result:** 11/11 registered families have a source builder, owner and explicit key boundary. The service mirror and tombstone are separate families but always refer to the same validated owner/service/record identity. No family has been widened, no key values have been enumerated from a visitor profile, and no records were read, created, modified or migrated.

### Scope correction still needed

The verifier currently errs on the safe side: it marks every storage identifier that appears as a parameter anywhere in a file, or has duplicate literal declarations, as unresolved. That prevents false resolutions but also leaves source-literal variables such as the six named Doors98 keys above unresolved. The next code task is a lexical binding-aware resolver (using the existing TypeScript parser dependency) so an identifier is resolved only to its declaration in the call's actual scope. Keep unbound parameters, reassigned variables, dynamic expressions and unknown aliases unresolved. Do not relax the current guard with a file-wide name exception.

## What this batch closes

- All 354 expressions are accounted for by their source module and owner domain; 33 previously hidden behind file-wide name collisions are now conservatively unresolved.
- The storage verifier now asserts the 14-module distribution and the source guards/constant namespaces that define those boundaries.
- The temporary DUO QA key is distinguished from the persistent DUO profile key.
- HYPNOGRAFT current/legacy namespaces are anchored to its canonical storage-key module.
- The broad Doors98/shared-OS and kernel buckets are explicitly identified as the largest remaining caller-to-key tracing tasks.

## Still open before storage inventory can be called complete

1. Replace the conservative file-wide ambiguity set with a lexical binding-aware resolver. First prove the six named Doors98 literal keys and the bounded current/legacy aliases without granting exceptions by identifier name.
2. Trace the 85 generic Doors98 `key` argument calls to their call sites and record the exact key, bounded family or explicit non-portable exclusion. Keep publisher trust explicitly excluded.
3. Trace the 109 kernel expressions by the argument groups above. Prove local-service, tombstone, fallback, package, workflow, preference and recovery key builders against their validators and exact owner IDs.
3. Finish the smaller call-site maps for site runtime, Echonoise, HYPNOGRAFT, Tiny Games and the remaining modules. Do not widen a pattern merely to make a scan pass.
4. The 11 bounded dynamic localStorage families now have source-builder/owner maps (above). Continue lexical binding and runtime caller validation; do not broaden their regexes or treat key patterns as actual user records.
5. Complete separate inventories for IndexedDB stores/schema versions, OPFS paths, Blob/File references and browser-bound file/directory handles. The existing eight dynamic IndexedDB open classifications are complete and must not be repeated.
6. Only after a source owner and schema are demonstrated, add a bounded versioned migration with explicit owner consent, source re-read, same-owner rollback evidence, destination read-back, idempotent restart and interrupted-write recovery.

No user/visitor records were opened, copied, created, modified or deleted during this batch. The project is a new site and no visitor dataset is assumed.
