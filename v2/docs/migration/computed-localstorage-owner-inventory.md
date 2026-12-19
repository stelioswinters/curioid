# Computed localStorage argument owner inventory

**Date:** 19 December 2026  
**Repository:** `stelioswinters/curioid`  
**Working branch:** `rebuild/curioid-2.0-foundation`  
**Verified source head:** `f67653eba60c701b4cff153fcf63a65e87741fc1`  
**Exact-head push:** [76/76 successful](https://github.com/stelioswinters/curioid/actions/runs/50504901844)  
**Exact-head PR:** [76/76 successful](https://github.com/stelioswinters/curioid/actions/runs/50504908651)  
**Verifier:** [`v2/scripts/verify-legacy-storage-surface.mjs`](../../scripts/verify-legacy-storage-surface.mjs)

## Current result

The legacy-source verifier scans 90 protected root-source files. The TypeScript lexical resolver now binds localStorage call arguments to actual `const` declarations and scopes in JavaScript/MJS files. HTML without separately extracted script files retains the conservative fallback.

The verified baseline is **173 unresolved computed or parameterized localStorage argument expressions across 11 modules**, organized by the green CI diagnostic into **125 groups**. Each group now carries the operation, argument form, containing helper/callback chain, bounded argument text, exact callsite snippets and source lines. The CI contract retains all 14 known owner modules, including three modules now at zero unresolved calls. The previous file-wide regex inventory of 354 candidates is historical only; lexical binding resolved source-declared constants and filtered non-call regex matches. It must not be reported as the current unresolved count.

The 173 expressions are argument expressions, not 173 distinct keys, missing records or database opens. All eight dynamic IndexedDB open sites remain source-classified, with `unresolvedIndexedDbOpenArguments: 0`. The current legacy inventory reports 69 distinct observed localStorage keys and 79 observed key uses. None of these source audits reads, invents or changes visitor records.

## Current per-module unresolved calls

| Source module | Unresolved calls | Current owner / boundary |
|---|---:|---|
| `apps/tools/visitor-toolbox.js` | 18 | Visitor Toolbox notes, tasks, tickets, drafts and bookmarks. The write API restricts keys to the five source-declared STORE values. |
| `duo.html` | 3 | Temporary DUO local QA probe calls. These remain in the conservative HTML fallback; the persistent profile key is separately fixed. |
| `hypnograft/app.js` | 21 | HYPNOGRAFT shell. The canonical storage-key module distinguishes current archive/Studio/epoch keys and retained legacy keys. |
| `hypnograft/career-suite.js` | 4 | Career Suite aliases from the canonical HYPNOGRAFT storage-key module. |
| `runtime/projects/categories/projects-category-creative-tools.js` | 0 | Creative Tools palette and Idea Seeds. Owner-boundary assertions remain active. |
| `runtime/projects/categories/projects-category-operating-systems.js` | 38 | Doors98 and shared operating-system helpers. Fixed source literal keys now resolve; remaining calls require caller-to-key mapping. |
| `runtime/projects/categories/projects-category-strange-archives.js` | 4 | Museum favorites and Strange Archives saved collections. Owner-specific collection boundaries remain enforced. |
| `runtime/projects/categories/projects-category-tiny-games.js` | 5 | Per-game best-score helper calls. Writes remain locked and read-back verified. |
| `runtime/projects/categories/projects-category-web-experiments.js` | 0 | Dream Index and KINETA champion records. Owner-boundary assertions remain active. |
| `runtime/projects/os/projects-os-aether.js` | 0 | Aether fixed recovery index; workspace content remains in its owned IndexedDB store. |
| `runtime/projects/os/projects-os-echonoise.js` | 12 | Echonoise current session, songbook, lexicon studies, prior Echo/Choir patterns and arcade statistics. |
| `runtime/projects/os/projects-os-food-foundry.js` | 3 | Food Foundry current profile, retained legacy profile and theme. |
| `runtime/projects/projects-core.js` | 47 | CURIOID kernel and cross-experience service helpers, tombstones, fallback records, workflow state, package data and recovery journal. |
| `runtime/site-runtime-current.js` | 18 | Site-level session, recents, memory preference, collections, audio/UI preferences and controlled recovery imports. |
| **Total** | **173** | **11 non-zero modules; all 14 owner contracts remain asserted.** |

The 14-module verifier contract also pins exact per-file counts and owner-specific source boundaries. A module reduced to zero is retained in the contract so later regressions cannot silently add unresolved calls.

## Lexical resolver and fail-closed key-family validation

The resolver uses the TypeScript compiler API to find actual storage call expressions and their lexical declarations. It ignores regex matches inside comments and string contents. It resolves supported literal, template, concatenation, parenthesized and type-wrapped forms, and only follows immutable `const` declarations through their actual checker symbols. It does not resolve parameters, mutable declarations, imports, reassigned bindings or unknown aliases by filename-wide name guessing.

Template normalization is fail-closed. Only a source-reviewed placeholder map receives sample values. Unknown identifiers become `!CURIOID_UNVERIFIED_DYNAMIC!`, which is deliberately incompatible with every accepted key regex. Tests cover known experience-scoped keys, finite Doors98 settings, owner/service/record placeholders, unknown identifiers and an unknown suffix appended to an otherwise valid local-service key.

Operational release coordination remains excluded from portable app data. The two update-prompt and active-release patterns accept only the current source-derived normalized pathname form: `/` or slash-delimited safe path segments. A source contract verifies the `new URL('.', window.location.href).pathname` builder. Unreviewed path placeholders do not match.

Source-backed fixed keys now resolved and asserted in CI include Doors98 restore points (`curioid-doors98-restore-points-v1`), Personal Rooms (`curioid-doors98-user-rooms-v1`), Sticky Notes (`curioid-doors98-sticky-v9`), desktop layout (`curioid-doors98-layout-free-v9`), Recycle Bin and C: files (`curioid-doors98-recycle-v1`, `curioid-doors98-files-v1`), publisher trust (`curioid.doors98.curioapp-trusted-publishers.v1`, security-only and never ordinary app data) and Last Corridor progress (`curioid-last-corridor-progress-v2`).

There are **12 bounded dynamic localStorage key families** with source builders and owner boundaries:
1. CURIOID per-experience project preferences.
2. CURIOID per-experience assistant mode.
3. CURIOID per-experience assistant voice.
4. Exchange per-experience/per-folder seen state.
5. CURIOID per-experience desktop layout.
6. Owner/service/record local-service mirror records, limited to six declared services.
7. Matching local-service deletion/tombstone records. These are visibility/revision fences, not ordinary app content.
8. Validated declarative app-package data records.
9. Doors98 Language Studio drafts for its four runnable built-in formats.
10. Doors98 source-only Language Studio drafts keyed by bounded filename extension.
11. Doors98 settings keys restricted to the finite 23 source-declared setting slugs.
12. CURIOID per-experience creative workspace-mode preferences.

The source builders, owner IDs, exact regular expressions and exclusion boundaries remain in `v2/src/lib/storage/legacy-readers.ts`. Patterns validate a complete caller-supplied key; they do not enumerate browser storage or prove that a visitor record exists.

## Historical pre-lexical helper counts

Before lexical binding, the file-wide regex scan counted 110 candidates in the Doors98/shared-OS module and 109 in `projects-core.js`. The former split into 85 generic `key` helper calls and 25 named-key calls; the latter included generic key, tombstone, fallback, workflow, preference, package and journal forms. Those are historical candidate counts, not current residual counts. The current AST-derived residual is 38 for shared OS and 47 for the kernel.

## Remaining storage work

1. **Completed:** Add grouped diagnostics for the 173 residual expressions. The green exact-head CI emits 125 groups by source file, method, argument form, helper/callback chain and argument text, with bounded callsite snippets and lines. The diagnostic is emitted in the `LEXICAL_STORAGE_DIAGNOSTIC` CI log. It does not infer a key, change the 173 unresolved count, or authorize migration.
2. Use these groups to resolve only cases where every relevant caller and immutable key argument are provably known.
3. Resolve the 38 remaining Doors98/shared-OS calls to an exact key, one of the 12 bounded families or an explicit non-portable exclusion. Never migrate publisher trust or recovery journals as ordinary app records.
4. Resolve the 47 remaining kernel calls while preserving owner/service/record identity. Tombstones and permission/connect state are not normal app records.
5. Close the smaller residual groups in Visitor Toolbox, DUO HTML fallback, HYPNOGRAFT, Strange Archives, Tiny Games, Echonoise, Food Foundry and site runtime. Retain the three zero-count owner contracts.
6. Complete separate inventories for IndexedDB schema/store versions, OPFS paths, Blob/File payloads and browser-bound file/directory handles. The eight dynamic IndexedDB open sites are already classified; do not repeat that audit.
7. Only implement owner-specific migration after proving source owner and schema, using explicit owner consent, bounded/versioned transformations, source preservation, destination read-back, idempotent restart, rollback and interrupted-write recovery.

No visitor records were inspected, created, modified, copied or deleted. The project is a new site and no visitor dataset is assumed.
