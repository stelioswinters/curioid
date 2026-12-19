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

## What this batch closes

- All 354 expressions are accounted for by their source module and owner domain; 33 previously hidden behind file-wide name collisions are now conservatively unresolved.
- The storage verifier now asserts the 14-module distribution and the source guards/constant namespaces that define those boundaries.
- The temporary DUO QA key is distinguished from the persistent DUO profile key.
- HYPNOGRAFT current/legacy namespaces are anchored to its canonical storage-key module.
- The broad Doors98/shared-OS and kernel buckets are explicitly identified as the largest remaining caller-to-key tracing tasks.

## Still open before storage inventory can be called complete

1. Trace each parameterized Doors98/shared-OS helper to its call sites and record the exact key, bounded family or explicit non-portable exclusion. This module accounts for 110 expressions.
2. Trace the 109 kernel expressions to their owner-specific call sites. Prove each dynamic local-service, tombstone, package, restore and recovery key against the corresponding source validator and namespace.
3. Finish the smaller call-site maps for site runtime, Echonoise, HYPNOGRAFT, Tiny Games and the remaining modules. Do not widen a pattern merely to make a scan pass.
4. Reconcile all 11 dynamic localStorage key families against live call sites and exact owner IDs.
5. Complete separate inventories for IndexedDB stores/schema versions, OPFS paths, Blob/File references and browser-bound file/directory handles. The existing dynamic IndexedDB open classifications are complete and must not be repeated.
6. Only after a source owner and schema are demonstrated, add a bounded versioned migration with explicit owner consent, source re-read, same-owner rollback evidence, destination read-back, idempotent restart and interrupted-write recovery.

No user/visitor records were opened, copied, created, modified or deleted during this batch. The project is a new site and no visitor dataset is assumed.
